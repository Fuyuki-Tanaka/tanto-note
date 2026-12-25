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

final class TantoTabsController: UITabBarController, UITabBarControllerDelegate {
    private lazy var sharedBridge: TantoBridgeViewController = {
        let controller = TantoBridgeViewController()
        controller.tabsController = self
        return controller
    }()
    private var hosts: [UIViewController] = []
    private var navigationLocked = false
    private var reportedMargin: Int?
    private let paper = UIColor(red: 244/255, green: 247/255, blue: 246/255, alpha: 1)

    override func viewDidLoad() {
        super.viewDidLoad()
        // Let UIKit select the appropriate native Liquid Glass appearance
        // on iOS 26 and the standard appearance on older supported systems.
        view.backgroundColor = paper
        view.tintColor = UIColor(red: 16/255, green: 101/255, blue: 87/255, alpha: 1)
        tabBar.tintColor = view.tintColor
        let items: [(String, String, String)] = [
            ("ホーム", "house", "house.fill"),
            ("復習", "arrow.counterclockwise", "arrow.counterclockwise.circle.fill"),
            ("記録", "book", "book.fill"),
            ("カレンダー", "calendar", "calendar")
        ]
        hosts = items.enumerated().map { index, item in
            let host = UIViewController()
            host.view.backgroundColor = paper
            host.tabBarItem = UITabBarItem(title: item.0,
                image: UIImage(systemName: item.1),
                selectedImage: UIImage(systemName: item.2))
            host.tabBarItem.tag = index
            return host
        }
        delegate = self
        setViewControllers(hosts, animated: false)
        selectedIndex = 0
        attach(to: hosts[0])
    }

    private func attach(to host: UIViewController) {
        guard sharedBridge.parent !== host else { return }
        if sharedBridge.parent != nil {
            sharedBridge.willMove(toParent: nil)
            sharedBridge.view.removeFromSuperview()
            sharedBridge.removeFromParent()
        }
        host.addChild(sharedBridge)
        let content = sharedBridge.view!
        content.translatesAutoresizingMaskIntoConstraints = false
        host.view.addSubview(content)
        // Constrain the shared WKWebView to the platform-managed content
        // safe area, not the tab bar. Works in iPad and landscape as well.
        let guide = host.view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            content.leadingAnchor.constraint(equalTo: guide.leadingAnchor),
            content.trailingAnchor.constraint(equalTo: guide.trailingAnchor),
            content.topAnchor.constraint(equalTo: guide.topAnchor),
            content.bottomAnchor.constraint(equalTo: guide.bottomAnchor)
        ])
        sharedBridge.didMove(toParent: host)
        host.view.layoutIfNeeded()
    }

    func tabBarController(_ tabBarController: UITabBarController,
                          shouldSelect viewController: UIViewController) -> Bool {
        !navigationLocked && hosts.contains(where: { $0 === viewController })
    }

    func tabBarController(_ tabBarController: UITabBarController,
                          didSelect viewController: UIViewController) {
        guard let index = hosts.firstIndex(where: { $0 === viewController }) else { return }
        attach(to: viewController)
        sharedBridge.tabsPlugin?.selected(index)
        reportLayout()
    }

    func selectFromWeb(_ index: Int) {
        guard hosts.indices.contains(index) else { return }
        if selectedIndex != index {
            selectedIndex = index
        }
        attach(to: hosts[index])
        reportLayout()
    }

    func setNavigationLocked(_ locked: Bool) {
        guard locked != navigationLocked else { return }
        navigationLocked = locked
        if #available(iOS 18.0, *) {
            setTabBarHidden(locked, animated: false)
        } else {
            tabBar.isHidden = locked
        }
        view.setNeedsLayout()
        view.layoutIfNeeded()
        reportLayout()
    }

    // The AdMob plugin places its native banner relative to the root's
    // safe area. Calculate the safe gap from that anchor to the bottom
    // of the content view, so a banner cannot cover the system tab bar.
    func bannerMargin() -> Int? {
        guard sharedBridge.isViewLoaded, sharedBridge.view.window != nil,
              view.bounds.height > 0, sharedBridge.view.bounds.height > 0 else { return nil }
        let content = sharedBridge.view.convert(sharedBridge.view.bounds, to: view)
        let safeBottom = view.safeAreaLayoutGuide.layoutFrame.maxY
        let offset = max(0, Int(ceil(safeBottom - content.maxY)))
        return offset + 8
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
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
