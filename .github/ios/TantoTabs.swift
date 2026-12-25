import UIKit
import Capacitor

// One shared Capacitor bridge retains the existing learning UI, storage, and
// transaction listeners as the platform's standard tab controller changes tabs.
final class TantoBridgeViewController: CAPBridgeViewController {
    weak var tabsController: TantoTabsController?
    private(set) var tabsPlugin: TantoTabsPlugin?

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        let plugin = TantoTabsPlugin()
        plugin.owner = tabsController
        tabsPlugin = plugin
        bridge?.registerPluginInstance(plugin)
    }
}

// The native tab controller draws just the system navigation. A separate,
// persistent Capacitor child owns all study content, including the fixed header.
// It is never removed or reparented when the native selection changes.
final class TantoTabsController: UIViewController, UITabBarControllerDelegate {
    private let tabs = UITabBarController()
    private lazy var sharedBridge: TantoBridgeViewController = {
        let controller = TantoBridgeViewController()
        controller.tabsController = self
        return controller
    }()
    private var hosts: [UIViewController] = []
    private var navigationLocked = false
    private var reportedMargin: Int?
    private var oldTabBottom: NSLayoutConstraint?
    private var oldTabTop: NSLayoutConstraint?
    private var oldSafeTop: NSLayoutConstraint?
    private var oldSafeBottom: NSLayoutConstraint?
    private var legacyMode = -1
    private let paper = UIColor(red: 244/255, green: 247/255, blue: 246/255, alpha: 1)

    var selectedIndex: Int { tabs.selectedIndex }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = paper
        view.tintColor = UIColor(red: 16/255, green: 101/255, blue: 87/255, alpha: 1)
        tabs.view.backgroundColor = paper
        tabs.view.tintColor = view.tintColor
        tabs.tabBar.tintColor = view.tintColor

        let items: [(String, String, String)] = [
            ("ホーム", "house", "house.fill"),
            ("復習", "arrow.counterclockwise", "arrow.counterclockwise.circle.fill"),
            ("記録", "book", "book.fill"),
            ("カレンダー", "calendar", "calendar")
        ]
        hosts = items.enumerated().map { index, item in
            let host = UIViewController()
            host.view.backgroundColor = paper
            host.view.accessibilityElementsHidden = true
            host.tabBarItem = UITabBarItem(title: item.0,
                image: UIImage(systemName: item.1),
                selectedImage: UIImage(systemName: item.2))
            host.tabBarItem.tag = index
            return host
        }
        tabs.delegate = self
        tabs.setViewControllers(hosts, animated: false)
        tabs.selectedIndex = 0

        addChild(tabs)
        let navigation = tabs.view!
        navigation.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(navigation)
        NSLayoutConstraint.activate([
            navigation.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            navigation.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            navigation.topAnchor.constraint(equalTo: view.topAnchor),
            navigation.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        tabs.didMove(toParent: self)

        addChild(sharedBridge)
        let content = sharedBridge.view!
        content.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(content)
        let safe = view.safeAreaLayoutGuide
        if #available(iOS 26.0, *) {
            // UIKit's guide accounts for the iPhone tab bar and the iPad
            // tabs/sidebar. Intersect with window safe area for status bar/notch.
            let guide = tabs.contentLayoutGuide
            let edges = [
                content.leadingAnchor.constraint(equalTo: guide.leadingAnchor),
                content.trailingAnchor.constraint(equalTo: guide.trailingAnchor),
                content.topAnchor.constraint(equalTo: guide.topAnchor),
                content.bottomAnchor.constraint(equalTo: guide.bottomAnchor)
            ]
            edges.forEach { $0.priority = .defaultHigh }
            NSLayoutConstraint.activate(edges + [
                content.leadingAnchor.constraint(greaterThanOrEqualTo: safe.leadingAnchor),
                content.trailingAnchor.constraint(lessThanOrEqualTo: safe.trailingAnchor),
                content.topAnchor.constraint(greaterThanOrEqualTo: safe.topAnchor),
                content.bottomAnchor.constraint(lessThanOrEqualTo: safe.bottomAnchor)
            ])
        } else {
            oldTabBottom = content.bottomAnchor.constraint(equalTo: tabs.tabBar.topAnchor)
            oldTabTop = content.topAnchor.constraint(equalTo: tabs.tabBar.bottomAnchor)
            oldSafeTop = content.topAnchor.constraint(equalTo: safe.topAnchor)
            oldSafeBottom = content.bottomAnchor.constraint(equalTo: safe.bottomAnchor)
            NSLayoutConstraint.activate([
                content.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
                content.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
            ])
            updateLegacyLayout()
        }
        sharedBridge.didMove(toParent: self)
    }

    func tabBarController(_ tabBarController: UITabBarController,
                          shouldSelect viewController: UIViewController) -> Bool {
        !navigationLocked && hosts.contains(where: { $0 === viewController })
    }

    func tabBarController(_ tabBarController: UITabBarController,
                          didSelect viewController: UIViewController) {
        guard let index = hosts.firstIndex(where: { $0 === viewController }) else { return }
        // Only tell the persistent WebView which page to render. UIKit's
        // selected-tab highlight can animate, but the content never slides.
        sharedBridge.tabsPlugin?.selected(index)
        reportLayout()
    }

    func selectFromWeb(_ index: Int) {
        guard hosts.indices.contains(index), tabs.selectedIndex != index else { return }
        UIView.performWithoutAnimation {
            tabs.selectedIndex = index
            tabs.view.layoutIfNeeded()
        }
        reportLayout()
    }

    func setNavigationLocked(_ locked: Bool) {
        guard locked != navigationLocked else { return }
        navigationLocked = locked
        UIView.performWithoutAnimation {
            tabs.tabBar.isUserInteractionEnabled = !locked
            if #available(iOS 18.0, *) {
                tabs.setTabBarHidden(locked, animated: false)
            } else {
                tabs.tabBar.isHidden = locked
            }
            updateLegacyLayout()
            view.setNeedsLayout()
            view.layoutIfNeeded()
        }
        reportLayout()
    }

    func bannerMargin() -> Int? {
        guard sharedBridge.isViewLoaded, sharedBridge.view.window != nil,
              view.bounds.height > 0, sharedBridge.view.bounds.height > 0 else { return nil }
        let content = sharedBridge.view.convert(sharedBridge.view.bounds, to: view)
        let safeBottom = view.safeAreaLayoutGuide.layoutFrame.maxY
        let offset = max(0, Int(ceil(safeBottom - content.maxY)))
        return offset + 8
    }

    // Older UIKit lacks contentLayoutGuide. Its tab bar is at the bottom
    // on iPhone and can be at the top on iPad. Use the actual geometry,
    // rebuilding constraints only when the placement or visibility changes.
    private func updateLegacyLayout() {
        guard oldSafeTop != nil else { return }
        let rect = tabs.tabBar.convert(tabs.tabBar.bounds, to: view)
        let valid = rect.height > 0 && view.bounds.height > 0
        let mode = navigationLocked || tabs.tabBar.isHidden ? 0 : (valid && rect.midY < view.bounds.midY ? 1 : 2)
        guard mode != legacyMode else { return }
        legacyMode = mode
        let all = [oldTabBottom, oldTabTop, oldSafeTop, oldSafeBottom].compactMap { $0 }
        NSLayoutConstraint.deactivate(all)
        if mode == 0 {
            NSLayoutConstraint.activate([oldSafeTop, oldSafeBottom].compactMap { $0 })
        } else if mode == 1 {
            NSLayoutConstraint.activate([oldTabTop, oldSafeBottom].compactMap { $0 })
        } else {
            NSLayoutConstraint.activate([oldSafeTop, oldTabBottom].compactMap { $0 })
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        updateLegacyLayout()
        reportLayout()
    }
    private func reportLayout() {
        guard let margin = bannerMargin(), margin != reportedMargin else { return }
        reportedMargin = margin
        sharedBridge.tabsPlugin?.layoutChanged(margin)
    }
}

@objc(TantoTabsPlugin)
public class TantoTabsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TantoTabsPlugin"
    public let jsName = "TantoTabs"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setup", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setSelected", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setLocked", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getBannerMargin", returnType: CAPPluginReturnPromise)
    ]
    weak var owner: TantoTabsController?

    @objc func setup(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let owner = self.owner else { call.reject("Native tab controller unavailable"); return }
            call.resolve(["index": owner.selectedIndex])
        }
    }

    @objc func setSelected(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let owner = self.owner, let index = call.getInt("index"), (0..<4).contains(index)
            else { call.reject("Invalid tab"); return }
            owner.selectFromWeb(index)
            call.resolve()
        }
    }

    @objc func setLocked(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let owner = self.owner else { call.reject("Native tabs unavailable"); return }
            owner.setNavigationLocked(call.getBool("locked") ?? false)
            call.resolve()
        }
    }

    @objc func getBannerMargin(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let margin = self.owner?.bannerMargin() else {
                call.reject("Native tab layout not ready"); return
            }
            call.resolve(["margin": margin])
        }
    }

    func selected(_ index: Int) {
        notifyListeners("tabSelected", data: ["index": index])
    }

    func layoutChanged(_ margin: Int) {
        notifyListeners("layoutChanged", data: ["margin": margin])
    }
}
