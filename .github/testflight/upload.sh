#!/usr/bin/env bash
set -euo pipefail
# Never submit a test or unverified advertising profile.
node verify-production.mjs www
: "${TEAM_ID:?Missing APPLE_TEAM_ID}" "${KEY_ID:?Missing ASC_KEY_ID}"
: "${ISSUER_ID:?Missing ASC_ISSUER_ID}" "${PRIVATE_KEY:?Missing ASC_PRIVATE_KEY}"
[[ "$TEAM_ID" =~ ^[A-Z0-9]{10}$ && "$KEY_ID" =~ ^[A-Z0-9]{10}$ ]]
umask 077
temp=$(mktemp -d "${RUNNER_TEMP}/tanto.XXXXXX")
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
# Distribution signing is performed by Xcode at App Store export, not at archive.
# This avoids requiring a development provisioning profile or a registered device.
test -s "$archive/Products/Applications/App.app/public/privacy.html"
node verify-production.mjs "$archive/Products/Applications/App.app/public"
expected_app_id=$(node -p 'require("./monetization-config.production.json").appId')
actual_app_id=$(plutil -extract GADApplicationIdentifier raw -o - "$archive/Products/Applications/App.app/Info.plist")
[[ "$expected_app_id" == "$actual_app_id" ]] || { echo "Native application ID mismatch"; exit 1; }
options="$temp/ExportOptions.plist"
plutil -create xml1 "$options"
plutil -insert method -string app-store-connect "$options"
plutil -insert destination -string upload "$options"
plutil -insert teamID -string "$TEAM_ID" "$options"
plutil -insert signingStyle -string automatic "$options"
plutil -insert manageAppVersionAndBuildNumber -bool NO "$options"
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$temp/upload" \
  -exportOptionsPlist "$options" "${auth[@]}"
