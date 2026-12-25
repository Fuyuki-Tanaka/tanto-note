from pathlib import Path
import plistlib, shutil, json, re
root = Path('ios/App/App')
info = root / 'Info.plist'
settings = plistlib.loads(info.read_bytes())
settings['CFBundleDevelopmentRegion'] = 'ja'
settings['CFBundleLocalizations'] = ['ja']
config = json.loads(Path('monetization-config.json').read_text())
settings['GADApplicationIdentifier'] = config['appId']
settings['GADDelayAppMeasurementInit'] = True
settings['SKAdNetworkItems'] = [{'SKAdNetworkIdentifier': 'cstr6suwn9.skadnetwork'}]
# No ATT prompt: this draft does not request personalized ads or IDFA access.
settings.pop('NSUserTrackingUsageDescription', None)
settings['ITSAppUsesNonExemptEncryption'] = False
info.write_bytes(plistlib.dumps(settings))
assets = root / 'Assets.xcassets'
shutil.copyfile('icon-1024.png', assets/'AppIcon.appiconset/AppIcon-512@2x.png')
for path in (assets/'Splash.imageset').glob('*.png'):
    shutil.copyfile('icon-1024.png', path)
launch = root / 'Base.lproj/LaunchScreen.storyboard'
launch.write_text(launch.read_text().replace('scaleAspectFill','scaleAspectFit'))
privacy = dict(NSPrivacyTracking=False, NSPrivacyCollectedDataTypes=[], NSPrivacyAccessedAPITypes=[
    dict(NSPrivacyAccessedAPIType='NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons=['C617.1'])])
(root/'PrivacyInfo.xcprivacy').write_bytes(plistlib.dumps(privacy))
project = root.parent/'App.xcodeproj/project.pbxproj'
text = project.read_text()
# Duplicate the config.xml resource references in the pinned Capacitor template.
if 'PrivacyInfo.xcprivacy' not in text:
    lines = []
    for line in text.splitlines(True):
        lines.append(line)
        if '/* config.xml' in line:
            lines.append(line.replace('config.xml','PrivacyInfo.xcprivacy')
                .replace('2FAD9763','ABCD9763').replace('2FAD9762','ABCD9762')
                )
    text = ''.join(lines)
assert text.count('PrivacyInfo.xcprivacy in Resources') == 2
project.write_text(re.sub(r'MARKETING_VERSION = [^;]+;', 'MARKETING_VERSION = 2.0;', text.replace('developmentRegion = en;', 'developmentRegion = ja;')))
