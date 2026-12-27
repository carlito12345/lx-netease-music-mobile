#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

out=dist/lx-open-release
[[ ! -e "$out" ]] || { echo "Release output already exists; use a new staging workspace" >&2; exit 1; }
archs=${LX_ARCHITECTURES:-arm64-v8a}
[[ "$archs" =~ ^(arm64-v8a|x86_64|arm64-v8a,x86_64)$ ]] || { echo "Unsupported architecture selection" >&2; exit 1; }
[[ -n "${ANDROID_HOME:-}" ]] || { echo "Set ANDROID_HOME to the Android SDK directory" >&2; exit 1; }
tools="$ANDROID_HOME/build-tools/36.0.0"
for name in aapt2 zipalign apksigner; do
  [[ -x "$tools/$name" ]] || { echo "Android SDK Build-Tools 36.0.0 is missing $name" >&2; exit 1; }
done
for name in node java keytool openssl sha256sum; do
  command -v "$name" >/dev/null || { echo "Missing release build command: $name" >&2; exit 1; }
done
[[ -d node_modules/@react-native/gradle-plugin ]] || { echo "Run npm ci in this staging checkout first" >&2; exit 1; }

# The official key stays in the existing restricted signing environment.
# No key or credential is copied from elsewhere or printed by this helper.
for name in MYAPP_UPLOAD_STORE_FILE MYAPP_UPLOAD_KEY_ALIAS MYAPP_UPLOAD_STORE_PASSWORD MYAPP_UPLOAD_KEY_PASSWORD; do
  if [[ -z "${!name:-}" ]]; then echo "Missing local signing configuration: $name" >&2; exit 1; fi
done
[[ -f "$MYAPP_UPLOAD_STORE_FILE" ]] || { echo "Local signing store unavailable" >&2; exit 1; }
export ORG_GRADLE_PROJECT_MYAPP_UPLOAD_STORE_FILE="$MYAPP_UPLOAD_STORE_FILE"
export ORG_GRADLE_PROJECT_MYAPP_UPLOAD_KEY_ALIAS="$MYAPP_UPLOAD_KEY_ALIAS"
export ORG_GRADLE_PROJECT_MYAPP_UPLOAD_STORE_PASSWORD="$MYAPP_UPLOAD_STORE_PASSWORD"
export ORG_GRADLE_PROJECT_MYAPP_UPLOAD_KEY_PASSWORD="$MYAPP_UPLOAD_KEY_PASSWORD"
fingerprint=fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c
cert=docs/signing/LX-Music-signing-certificate.pem
actual=$(openssl x509 -in "$cert" -outform DER | sha256sum | cut -d' ' -f1)
[[ "$actual" == "$fingerprint" ]] || { echo "Public signing certificate mismatch" >&2; exit 1; }
actual=$(keytool -exportcert -keystore "$MYAPP_UPLOAD_STORE_FILE" -alias "$MYAPP_UPLOAD_KEY_ALIAS" -storepass:env MYAPP_UPLOAD_STORE_PASSWORD | sha256sum | cut -d' ' -f1)
[[ "$actual" == "$fingerprint" ]] || { echo "The local signing key does not match the official certificate" >&2; exit 1; }
node patchTrackPlayerFfmpeg.js
(
  cd android
  bash gradlew :app:assembleRelease --init-script ../scripts/android/build-compat.init.gradle \
    --daemon --max-workers=2 --no-parallel \
    '-Dorg.gradle.jvmargs=-Xmx2560m -XX:MaxMetaspaceSize=900m -XX:TieredStopAtLevel=1' \
    -Pkotlin.compiler.execution.strategy=in-process -PndkVersion=26.3.11579264 \
    -PreactNativeArchitectures="$archs" -PlxShieldReleaseDex=false -PlxAndroid9=false
)
version=$(node -p "require('./package.json').version")
version_code=$(node -p "require('./package.json').versionCode")
name=$(node -p "require('./package.json').name")
IFS=',' read -r -a target_archs <<< "$archs"
apks=()
for arch in "${target_archs[@]}"; do
  apk="android/app/build/outputs/apk/release/$name-v$version-$arch.apk"
  [[ -f "$apk" ]] || { echo "Missing APK for $arch" >&2; exit 1; }
  badging=$("$tools/aapt2" dump badging "$apk")
  grep -F "package: name='com.lxmusic.car' versionCode='$version_code' versionName='$version'" <<< "$badging"
  grep -E "^native-code:[[:space:]]+'$arch'[[:space:]]*$" <<< "$badging"
  min_sdk=$(sed -nE "s/^[[:space:]]*(minSdkVersion|sdkVersion):'([0-9]+)'[[:space:]]*$/\2/p" <<< "$badging")
  [[ "$min_sdk" =~ ^[0-9]+$ ]] || { echo "Could not read the minimum Android API for $arch" >&2; exit 1; }
  [[ "$min_sdk" -le 28 ]] || { echo "APK for $arch requires Android API $min_sdk, above Android 9" >&2; exit 1; }
  printf 'APK ABI %s declares minimum Android API %s\n' "$arch" "$min_sdk"
  grep -E '^targetSdkVersion:' <<< "$badging"
  "$tools/zipalign" -c -P 16 4 "$apk"
  actual=$("$tools/apksigner" verify --print-certs "$apk" | awk '/certificate SHA-256 digest:/{print $NF}')
  [[ "$actual" == "$fingerprint" ]] || { echo "APK signer mismatch" >&2; exit 1; }
  apks+=("$apk")
done
mkdir -p "$(dirname "$out")"
mkdir "$out"
for index in "${!target_archs[@]}"; do
  cp "${apks[$index]}" "$out/LX-Music-$version-$version_code-${target_archs[$index]}-release.apk"
done
cp "$cert" "$out/"
(cd "$out"; sha256sum -- *.apk LX-Music-signing-certificate.pem > SHA256SUMS.txt)
echo "Local Release artifact(s) verified for signature/package/ABI/alignment; runtime test required."
