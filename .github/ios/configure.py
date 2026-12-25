from pathlib import Path
import plistlib, shutil, json, re
import xml.etree.ElementTree as ET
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
# iOS requires a launch storyboard. Use the app's paper color instead of a
# branded splash image so the WebView transition feels like opening the app.
launch = root / 'Base.lproj/LaunchScreen.storyboard'
tree = ET.parse(launch)
document = tree.getroot()
controller = document.find('.//viewController')
old_view = controller.find("./imageView[@key='view']")
if old_view is None:
    raise RuntimeError('Unexpected Capacitor launch storyboard template')
view = ET.Element('view', {'key': 'view', 'id': old_view.attrib['id'], 'contentMode': 'scaleToFill'})
for tag in ('rect', 'autoresizingMask'):
    child = old_view.find(tag)
    if child is not None:
        view.append(child)
ET.SubElement(view, 'color', {
    'key': 'backgroundColor', 'red': str(244/255), 'green': str(247/255), 'blue': str(246/255),
    'alpha': '1', 'colorSpace': 'custom', 'customColorSpace': 'sRGB',
})
controller.remove(old_view)
controller.append(view)
resources = document.find('resources')
if resources is not None:
    document.remove(resources)
tree.write(launch, encoding='UTF-8', xml_declaration=True)
assert 'imageView' not in launch.read_text() and 'image="Splash"' not in launch.read_text()
privacy = dict(NSPrivacyTracking=False, NSPrivacyCollectedDataTypes=[], NSPrivacyAccessedAPITypes=[
    dict(NSPrivacyAccessedAPIType='NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons=['C617.1'])])
(root/'PrivacyInfo.xcprivacy').write_bytes(plistlib.dumps(privacy))
# Install dedicated Swift tab navigation into the generated Capacitor app.
shutil.copyfile('TantoTabs.swift', root/'TantoTabs.swift')
scene = root/'SceneDelegate.swift'
scene_text = scene.read_text()
assert 'window?.rootViewController = CAPBridgeViewController()' in scene_text
scene.write_text(scene_text.replace('window?.rootViewController = CAPBridgeViewController()',
                                    'window?.rootViewController = TantoTabsController()'))
project = root.parent/'App.xcodeproj/project.pbxproj'
text = project.read_text()
# Register the source using the pinned AppDelegate references as a template.
if 'TantoTabs.swift' not in text:
    lines = []
    for line in text.splitlines(True):
        lines.append(line)
        if '/* AppDelegate.swift' in line:
            lines.append(line.replace('AppDelegate.swift','TantoTabs.swift')
                .replace('504EC308','ABCD1308').replace('504EC307','ABCD1307'))
    text = ''.join(lines)
assert text.count('TantoTabs.swift in Sources') == 2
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
