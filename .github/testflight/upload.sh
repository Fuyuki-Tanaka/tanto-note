#!/usr/bin/env bash
set -euo pipefail
# Release exports are separate from internal-only demo builds. Verify the selected profile.
node verify-production.mjs www
: "${TEAM_ID:?Missing APPLE_TEAM_ID}" "${KEY_ID:?Missing ASC_KEY_ID}"
: "${ISSUER_ID:?Missing ASC_ISSUER_ID}" "${PRIVATE_KEY:?Missing ASC_PRIVATE_KEY}"
[[ "$TEAM_ID" =~ ^[A-Z0-9]{10}$ && "$KEY_ID" =~ ^[A-Z0-9]{10}$ ]]
umask 077
temp=$(mktemp -d "${RUNNER_TEMP}/tanto-release.XXXXXX")
trap 'rm -rf "$temp"' EXIT
key="$temp/AuthKey_$KEY_ID.p8"
printf '%s\n' "$PRIVATE_KEY" > "$key"
unset PRIVATE_KEY
auth=(-allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$KEY_ID" -authenticationKeyIssuerID "$ISSUER_ID")
archive="$temp/Tanto.xcarchive"
build_number="${TANTO_BUILD_NUMBER:?Missing release build number}"
[[ "$build_number" =~ ^[0-9]{1,4}\.[0-9]{1,2}\.[0-9]{1,2}$ ]] || { echo "Invalid release build number"; exit 1; }
xcodebuild archive -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  DEVELOPMENT_TEAM="$TEAM_ID" CURRENT_PROJECT_VERSION="$build_number" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=""
app="$archive/Products/Applications/App.app"
test -s "$app/public/privacy.html"
node verify-production.mjs "$app/public"
expected_app_id=$(node -p 'require("./monetization-config.production.json").appId')
actual_app_id=$(plutil -extract GADApplicationIdentifier raw -o - "$app/Info.plist")
[[ "$expected_app_id" == "$actual_app_id" ]] || { echo "Native application ID mismatch"; exit 1; }
# The unsigned archive copied binary SDK frameworks without signing on copy.
# Seal only the embedded archive copies (never mutate the original XCFramework).
# Intermediate ad-hoc signatures are NOT a distribution identity. Xcode must
# replace them during cloud distribution signing; the local preflight below
# rejects any package in which the real distribution signatures are missing.
for name in GoogleMobileAds UserMessagingPlatform; do
  framework="$app/Frameworks/$name.framework"
  test -d "$framework"
  codesign --force --sign - --timestamp=none "$framework"
  codesign --verify --strict "$framework"
done
codesign --force --sign - --timestamp=none "$app"
codesign --verify --deep --strict "$app"
options="$temp/ExportOptions.plist"
python3 - "$app/Info.plist" "$options" "$TEAM_ID" <<'PY'
import pathlib, plistlib, sys
info=plistlib.loads(pathlib.Path(sys.argv[1]).read_bytes())
assert info["CFBundleIdentifier"] == "net.xdcyw.tanto", "Unexpected bundle"
assert info["CFBundleShortVersionString"] == "2.0", "Unexpected version"
options=dict(method="app-store-connect", destination="upload", teamID=sys.argv[3],
             signingStyle="automatic", manageAppVersionAndBuildNumber=False,
             testFlightInternalTestingOnly=False)
pathlib.Path(sys.argv[2]).write_bytes(plistlib.dumps(options))
assert plistlib.loads(pathlib.Path(sys.argv[2]).read_bytes())["testFlightInternalTestingOnly"] is False
PY
# Export the App Store package locally first and verify the actual distribution
# signatures, product identifiers and ad profile before uploading. Do not use an
# internal-only build or manually signed package for App Store submission.
preflight="$temp/PreflightOptions.plist"
python3 - "$options" "$preflight" <<'PY'
import pathlib, plistlib, sys
options=plistlib.loads(pathlib.Path(sys.argv[1]).read_bytes())
assert options["testFlightInternalTestingOnly"] is False
options["destination"]="export"
pathlib.Path(sys.argv[2]).write_bytes(plistlib.dumps(options))
PY
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$temp/preflight" \
  -exportOptionsPlist "$preflight" "${auth[@]}"
shopt -s nullglob
ipas=("$temp/preflight/"*.ipa)
[[ ${#ipas[@]} == 1 ]]
unzip -q "${ipas[0]}" -d "$temp/check"
apps=("$temp/check/Payload/"*.app)
[[ ${#apps[@]} == 1 ]]
signed="${apps[0]}"
node verify-production.mjs "$signed/public"
[[ "$(plutil -extract GADApplicationIdentifier raw -o - "$signed/Info.plist")" == "$expected_app_id" ]]
[[ "$(plutil -extract CFBundleShortVersionString raw -o - "$signed/Info.plist")" == "2.0" ]]
[[ "$(plutil -extract CFBundleVersion raw -o - "$signed/Info.plist")" == "$build_number" ]]
for target in "$signed" "$signed/Frameworks/GoogleMobileAds.framework" "$signed/Frameworks/UserMessagingPlatform.framework"; do
  codesign --verify --strict "$target"
  details="$(codesign -d --verbose=4 "$target" 2>&1)"
  grep -Fxq "TeamIdentifier=$TEAM_ID" <<<"$details" || { echo "Distribution team signature missing: $(basename "$target")" >&2; exit 1; }
  grep -Eq '^Authority=(Apple Distribution|iPhone Distribution):' <<<"$details" || { echo "Apple Distribution identity missing: $(basename "$target")" >&2; exit 1; }
done
codesign --verify --deep --strict "$signed"
echo 'Preflight: app and SDK frameworks carry distribution signatures.'
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$temp/upload" \
  -exportOptionsPlist "$options" "${auth[@]}"
