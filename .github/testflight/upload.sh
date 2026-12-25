#!/usr/bin/env bash
set -euo pipefail
# Never submit the Google test-ad setup to App Store Connect by mistake.
node -e 'const c=require("./monetization-config.json"); if(c.mode!=="production" || [c.appId,c.bannerId,c.interstitialId].some(x=>x.includes("3940256099942544"))) { console.error("Production AdMob configuration and completed privacy review required"); process.exit(1); }'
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
xcodebuild archive -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$archive" \
  DEVELOPMENT_TEAM="$TEAM_ID" CURRENT_PROJECT_VERSION="$GITHUB_RUN_NUMBER.$GITHUB_RUN_ATTEMPT" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=""
# Distribution signing is performed by Xcode at App Store export, not at archive.
# This avoids requiring a development provisioning profile or a registered device.
test -s "$archive/Products/Applications/App.app/public/privacy.html"
options="$temp/ExportOptions.plist"
plutil -create xml1 "$options"
plutil -insert method -string app-store-connect "$options"
plutil -insert destination -string upload "$options"
plutil -insert teamID -string "$TEAM_ID" "$options"
plutil -insert signingStyle -string automatic "$options"
plutil -insert manageAppVersionAndBuildNumber -bool NO "$options"
xcodebuild -exportArchive -archivePath "$archive" -exportPath "$temp/upload" \
  -exportOptionsPlist "$options" "${auth[@]}"
