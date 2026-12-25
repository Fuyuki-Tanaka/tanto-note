#!/usr/bin/env bash
set -euo pipefail
# This is a separate internal beta path. Do not weaken the production upload guard.
[[ "${GITHUB_REF:-}" == "refs/heads/prepare/monetization-v1.1" ]] || { echo "Internal beta branch required" >&2; exit 1; }
node -e 'const c=require("./monetization-config.json"); if(c.mode!=="test" || c.appId!=="ca-app-pub-3940256099942544~1458002511" || c.bannerId!=="ca-app-pub-3940256099942544/2435281174" || c.interstitialId!=="ca-app-pub-3940256099942544/4411468910") throw Error("Official demo ads required for internal beta");'
: "${TEAM_ID:?Missing APPLE_TEAM_ID}" "${KEY_ID:?Missing ASC_KEY_ID}"
: "${ISSUER_ID:?Missing ASC_ISSUER_ID}" "${PRIVATE_KEY:?Missing ASC_PRIVATE_KEY}"
[[ "$TEAM_ID" =~ ^[A-Z0-9]{10}$ && "$KEY_ID" =~ ^[A-Z0-9]{10}$ ]]
# A runner without the actual internal-only export option must never upload.
help="$(xcodebuild -help 2>&1 || true)"
grep -Fq 'testFlightInternalTestingOnly' <<<"$help" || { echo "Xcode internal-only export option unavailable" >&2; exit 1; }
umask 077
temp=$(mktemp -d "${RUNNER_TEMP}/tanto-internal.XXXXXX")
trap 'rm -rf "$temp"' EXIT
key="$temp/AuthKey_$KEY_ID.p8"
printf '%s\n' "$PRIVATE_KEY" > "$key"
unset PRIVATE_KEY
auth=(-allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$KEY_ID" -authenticationKeyIssuerID "$ISSUER_ID")
archive="$temp/Tanto.xcarchive"
xcodebuild archive -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  DEVELOPMENT_TEAM="$TEAM_ID" CURRENT_PROJECT_VERSION="2.$GITHUB_RUN_NUMBER.$GITHUB_RUN_ATTEMPT" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=""
app="$archive/Products/Applications/App.app"
test -s "$app/public/privacy.html"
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
             testFlightInternalTestingOnly=True)
pathlib.Path(sys.argv[2]).write_bytes(plistlib.dumps(options))
assert plistlib.loads(pathlib.Path(sys.argv[2]).read_bytes())["testFlightInternalTestingOnly"] is True
PY
# Export the same internal-only package locally first and verify the signed
# embedded frameworks and app before attempting upload. Keep the internal-only
# option on both export requests; never upload a manually signed package.
preflight="$temp/PreflightOptions.plist"
python3 - "$options" "$preflight" <<'PY'
import pathlib, plistlib, sys
options=plistlib.loads(pathlib.Path(sys.argv[1]).read_bytes())
assert options["testFlightInternalTestingOnly"] is True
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
