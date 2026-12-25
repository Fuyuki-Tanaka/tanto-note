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
# Disable publisher first-party ID before SDK initialization, including in demo builds.
# Google iOS privacy strategies: https://developers.google.com/admob/ios/privacy/strategies
admob_source = Path('node_modules/@capacitor-community/admob/ios/Sources/AdMobPlugin/AdMobPlugin.swift')
admob_text = admob_source.read_text()
admob_start = '        MobileAds.shared.start { _ in'
admob_privacy = '        MobileAds.shared.requestConfiguration.setPublisherFirstPartyIDEnabled(false)\n'
assert admob_text.count(admob_start) == 1, 'AdMob initialization anchor changed'
if admob_privacy not in admob_text:
    admob_source.write_text(admob_text.replace(admob_start, admob_privacy + admob_start))
# Google Mobile Ads iOS quick start, checked 2026-12-26.
# https://developers.google.com/admob/ios/quick-start
skad_ids = [
    "cstr6suwn9.skadnetwork",
    "4fzdc2evr5.skadnetwork",
    "2fnua5tdw4.skadnetwork",
    "ydx93a7ass.skadnetwork",
    "p78axxw29g.skadnetwork",
    "v72qych5uu.skadnetwork",
    "ludvb6z3bs.skadnetwork",
    "cp8zw746q7.skadnetwork",
    "3sh42y64q3.skadnetwork",
    "c6k4g5qg8m.skadnetwork",
    "s39g8k73mm.skadnetwork",
    "wg4vff78zm.skadnetwork",
    "3qy4746246.skadnetwork",
    "f38h382jlk.skadnetwork",
    "hs6bdukanm.skadnetwork",
    "mlmmfzh3r3.skadnetwork",
    "v4nxqhlyqp.skadnetwork",
    "wzmmz9fp6w.skadnetwork",
    "su67r6k2v3.skadnetwork",
    "yclnxrl5pm.skadnetwork",
    "t38b2kh725.skadnetwork",
    "7ug5zh24hu.skadnetwork",
    "gta9lk7p23.skadnetwork",
    "vutu7akeur.skadnetwork",
    "y5ghdn5j9k.skadnetwork",
    "v9wttpbfk9.skadnetwork",
    "n38lu8286q.skadnetwork",
    "47vhws6wlr.skadnetwork",
    "kbd757ywx3.skadnetwork",
    "9t245vhmpl.skadnetwork",
    "a2p9lx4jpn.skadnetwork",
    "22mmun2rn5.skadnetwork",
    "44jx6755aq.skadnetwork",
    "k674qkevps.skadnetwork",
    "4468km3ulz.skadnetwork",
    "2u9pt9hc89.skadnetwork",
    "8s468mfl3y.skadnetwork",
    "klf5c3l5u5.skadnetwork",
    "ppxm28t8ap.skadnetwork",
    "kbmxgpxpgc.skadnetwork",
    "uw77j35x4d.skadnetwork",
    "578prtvx9j.skadnetwork",
    "4dzt52r2t5.skadnetwork",
    "tl55sbb4fm.skadnetwork",
    "c3frkrj4fj.skadnetwork",
    "e5fvkxwrpn.skadnetwork",
    "8c4e2ghe7u.skadnetwork",
    "3rd42ekr43.skadnetwork",
    "97r2b46745.skadnetwork",
    "3qcr597p9d.skadnetwork"
]
settings['SKAdNetworkItems'] = [{'SKAdNetworkIdentifier': name} for name in skad_ids]
# Ask for explicit ATT permission before any UMP or ad request. Free learning is independent of permission.
settings['NSUserTrackingUsageDescription'] = '広告配信や広告効果の測定のため、他社のアプリやWebサイトをまたいで端末識別子が使用される場合があります。学習機能は許可しなくても利用できます。'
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
