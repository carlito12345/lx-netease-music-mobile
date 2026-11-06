import argparse
import base64
import os
import secrets
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

def write_private(path, data):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as output:
        output.write(data)


def init(directory):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    for name in ("wrap", "sign"):
        path = directory / (name + ".pem")
        if not path.exists():
            key = rsa.generate_private_key(public_exponent=65537, key_size=3072)
            write_private(path, key.private_bytes(serialization.Encoding.PEM,
                          serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        key = serialization.load_pem_private_key(path.read_bytes(), password=None)
        public = key.public_key().public_bytes(
            serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
        print(f"lxActivation{name.title()}Key={base64.b64encode(public).decode('ascii')}")
    for name in ("vin.key", "admin.key"):
        path = directory / name
        if not path.exists():
            write_private(path, secrets.token_bytes(32))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Initialize private LX activation keys.")
    parser.add_argument("directory", type=Path)
    init(parser.parse_args().directory)
