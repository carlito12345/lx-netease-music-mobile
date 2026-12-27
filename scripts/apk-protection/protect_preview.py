"""Seal the DEX files of a signed, shield-enabled LX APK."""

import argparse
import base64
from copy import copy
import gzip
import hashlib
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import tempfile
from zipfile import ZipFile, ZIP_STORED

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


ROOT = Path(__file__).resolve().parents[2]
FACTORY = "com.lxnetease.music.mobile.protection.BootstrapFactory"
PAYLOAD = "assets/lx-protected/payload.bin"
MAGIC = b"LXDEX001"
LIMIT = 128 * 1024 * 1024
DEX = re.compile(r"classes(?:[0-9]+)?\.dex")
SIGNATURE = re.compile(r"META-INF/[^/]+\.(?:MF|SF|RSA|DSA|EC)", re.IGNORECASE)


def run(*args):
    return subprocess.run([str(arg) for arg in args], check=True, capture_output=True, text=True).stdout


def signers(java, tools, apk):
    result = run(java, "-jar", tools / "lib/apksigner.jar", "verify", "--print-certs", apk)
    hashes = re.findall(r"certificate SHA-256 digest: ([0-9a-f]+)", result)
    if not hashes:
        raise ValueError("No APK signing certificate found")
    return hashes


def dex_number(name):
    return int(name[7:-4] or "1")


def retained(name):
    return not (DEX.fullmatch(name) or SIGNATURE.fullmatch(name) or name.startswith("assets/dexopt/"))


def write_outer(original, raw, dex, payload):
    with ZipFile(raw, "w") as output:
        for entry in original.infolist():
            name = entry.filename
            if not retained(name):
                continue
            with original.open(entry) as source, output.open(copy(entry), "w") as dest:
                shutil.copyfileobj(source, dest)
        output.write(dex, "classes.dex", compress_type=ZIP_STORED)
        output.writestr(PAYLOAD, payload, compress_type=ZIP_STORED)


def protect(source, output, sdk, java_home, keystore=None, key_alias=None, allow_debug=False):
    suffix = ".exe" if os.name == "nt" else ""
    java = java_home / "bin" / ("java" + suffix)
    javac = java_home / "bin" / ("javac" + suffix)
    tools = max((item for item in (sdk / "build-tools").iterdir()
                 if re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", item.name)),
                key=lambda item: tuple(map(int, item.name.split("."))))
    platform = max((item for item in (sdk / "platforms").glob("android-*")
                    if item.name[8:].isdigit() and (item / "android.jar").is_file()),
                   key=lambda item: int(item.name[8:])) / "android.jar"
    aapt = tools / ("aapt2" + suffix)
    zipalign = tools / ("zipalign" + suffix)
    if output.exists() or not output.parent.is_dir():
        raise ValueError("Choose a new APK path in an existing directory")
    tree = run(aapt, "dump", "xmltree", "--file", "AndroidManifest.xml", source)
    badging = run(aapt, "dump", "badging", source)
    if (FACTORY not in tree or not re.search(r"(?m)^(?:minSdkVersion|sdkVersion):'29'$", badging)
            or "application-debuggable" in badging and not allow_debug):
        raise ValueError("Build with -PlxShieldReleaseDex=true or -PlxShieldPreviewDex=true; Debug also requires --allow-debug")
    before_signers = signers(java, tools, source)

    with ZipFile(source) as original, tempfile.TemporaryDirectory(dir=output.parent) as work:
        directory = Path(work)
        names = original.namelist()
        if PAYLOAD in names or len(names) != len(set(names)):
            raise ValueError("Already protected or ambiguous input APK")
        if "assets/index.android.bundle" in names or "assets/index.android.bundle.lxenc" not in names:
            raise ValueError("Expected the encrypted Hermes bundle")
        dex_entries = sorted((name for name in names if DEX.fullmatch(name)), key=dex_number)
        size = sum(original.getinfo(name).file_size + 4 for name in dex_entries)
        if not 0 < size <= LIMIT or [dex_number(name) for name in dex_entries] != list(range(1, len(dex_entries) + 1)):
            raise ValueError("Invalid input DEX inventory")
        packed = bytearray()
        for name in dex_entries:
            dex = original.read(name)
            if len(dex) < 112 or not dex.startswith(b"dex\n"):
                raise ValueError("Invalid input DEX")
            packed.extend(struct.pack(">I", len(dex)))
            packed.extend(dex)
        compressed = gzip.compress(packed, mtime=0)
        digest = hashlib.sha256(packed).digest()
        aad = f"{MAGIC.decode()}\n{PAYLOAD}\n{len(packed)}\n{digest.hex()}"
        key, nonce = AESGCM.generate_key(bit_length=256), os.urandom(12)
        cipher = AESGCM(key)
        sealed = cipher.encrypt(nonce, compressed, aad.encode())
        if gzip.decompress(cipher.decrypt(nonce, sealed, aad.encode())) != packed:
            raise ValueError("Business DEX did not round trip")
        try:
            cipher.decrypt(nonce, sealed[:-1] + bytes([sealed[-1] ^ 1]), aad.encode())
        except InvalidTag:
            pass
        else:
            raise ValueError("Altered payload authenticated")

        def b64(data):
            return base64.b64encode(data).decode()

        config = directory / "PayloadConfig.java"
        aad_literal = aad.replace("\n", "\\n")
        config.write_text(
            "package com.lxnetease.music.mobile.protection;\nfinal class PayloadConfig {\n"
            f'    static final String KEY = "{b64(key)}";\n'
            f'    static final String DIGEST = "{b64(digest)}";\n'
            f'    static final String AAD = "{aad_literal}";\n'
            f"    static final int PLAIN_BYTES = {len(packed)};\n"
            f"    static final int CIPHER_BYTES = {len(sealed)};\n"
            "}\n", encoding="ascii")
        run(javac, "-source", "8", "-target", "8", "-classpath", platform, "-g:none", "-d", directory,
            Path(__file__).with_name("BootstrapFactory.java"), config)
        run(java, "-cp", tools / "lib/d8.jar", "com.android.tools.r8.D8", "--release",
            "--min-api", "29", "--lib", platform, "--output", directory,
            *sorted(directory.rglob("*.class")))
        raw, aligned, signed = (directory / f"{name}.apk" for name in ("raw", "aligned", "signed"))
        write_outer(original, raw, directory / "classes.dex", MAGIC + nonce + sealed)
        run(zipalign, "-P", "16", "-f", "4", raw, aligned)
        credentials = (keystore, key_alias, "env:MYAPP_UPLOAD_STORE_PASSWORD", "env:MYAPP_UPLOAD_KEY_PASSWORD") if keystore else (
            ROOT / "android/app/debug.keystore", "androiddebugkey", "pass:android", "pass:android")
        store, alias, store_pass, key_pass = credentials
        run(java, "-jar", tools / "lib/apksigner.jar", "sign", "--ks", store,
            "--ks-key-alias", alias, "--ks-pass", store_pass, "--key-pass", key_pass,
            "--v4-signing-enabled", "false", "--out", signed, aligned)
        run(zipalign, "-c", "-P", "16", "4", signed)
        if signers(java, tools, signed) != before_signers:
            raise ValueError("APK signing certificate changed")
        with ZipFile(signed) as final:
            if [name for name in final.namelist() if DEX.fullmatch(name)] != ["classes.dex"]:
                raise ValueError("Unexpected plaintext DEX")
            retained_names = {name for name in names if retained(name)}
            if {name for name in final.namelist() if retained(name)} != retained_names | {PAYLOAD}:
                raise ValueError("APK entry inventory changed")
            for name in retained_names:
                if original.getinfo(name).CRC != final.getinfo(name).CRC:
                    raise ValueError(f"APK entry changed: {name}")
            data = final.read(PAYLOAD)
            if data[:8] != MAGIC or cipher.decrypt(data[8:20], data[20:], aad.encode()) != compressed:
                raise ValueError("Packaged payload did not authenticate")
        # The signed, verified result becomes visible only after every packaging check succeeds.
        os.replace(signed, output)
    print(f"Protected {len(dex_entries)} business DEX files ({size:,} bytes). APK signature and alignment verified.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sdk", type=Path, default=os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT"))
    parser.add_argument("--java-home", type=Path, default=os.environ.get("JAVA_HOME"))
    parser.add_argument("--keystore", type=Path, help="Release signing keystore. Passwords are read from MYAPP_UPLOAD_STORE_PASSWORD and MYAPP_UPLOAD_KEY_PASSWORD.")
    parser.add_argument("--key-alias", help="Alias of the release signing key.")
    parser.add_argument("--allow-debug", action="store_true", help="Protect an explicitly requested Debug APK.")
    args = parser.parse_args()
    if not args.sdk or not args.java_home:
        parser.error("Set ANDROID_HOME and JAVA_HOME or pass their paths")
    if bool(args.keystore) != bool(args.key_alias):
        parser.error("Pass --keystore and --key-alias together")
    try:
        protect(args.source.resolve(), args.output.resolve(), args.sdk.resolve(), args.java_home.resolve(), args.keystore, args.key_alias, args.allow_debug)
    except subprocess.CalledProcessError as error:
        parser.exit(1, f"{Path(error.cmd[0]).name} failed: {error.stderr or error.stdout}")
