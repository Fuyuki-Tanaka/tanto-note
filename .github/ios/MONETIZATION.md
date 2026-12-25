# 短答ノート iOS 2.0 収益化（未公開の準備版）

## 商品設定（提案）
- サブスクリプショングループ: 短答ノート 広告非表示
- Product ID: net.xdcyw.tanto.adfree.monthly
- 表示名: 広告非表示プラン
- 期間: 1か月、自動更新
- 日本のみ、月額150円（App Store Connectの実際の価格選択で確認）。
- 無料体験・導入オファーは今回設けない。学習記録・復習・学習カレンダーは無料のまま。
- 審査用説明: ホーム画面下部のバナーを有効な購読期間中に非表示にする。設定画面に購入、購入復元、購読管理、価格（StoreKitのローカライズ済み価格）、プライバシー、利用規約を掲載。

## 1.0公開後に必要な作業（このブランチはテスト専用）
1. Google AdMobでアカウント／iOSアプリを登録し、正規のApp ID・バナー広告ユニットIDを取得。広告コンテンツ上限 General、行動ターゲティングなしでプライバシー設定・UMP同意確認・広告適合性を確認する。
2. .github/ios/monetization-config.json の App ID、Banner ID を実際の値にし、モードを production にする。公式ドキュメントのSKAdNetwork ID一覧・SDKプライバシーマニフェスト・データ収集説明を確認して configure.py と公開プライバシーポリシー、AppleのApp Privacy申告を整合させる。非パーソナライズ広告でも通信データ等を扱い得る。現状の宣言をそのまま再使用しない。
3. 独自ドメイン xdcyw.net のルートに、AdMobアカウントから取得した正しい app-ads.txt を公開する。既存の ads.txt は削除しない。App StoreのマーケティングURLを設定し、AdMob側の所有確認とアプリの配信審査を完了する。
4. App Store ConnectでPaid Apps Agreement、銀行・税務情報の状況を確認（契約同意や支払情報入力はアカウント所有者が行う）。日本の150円価格ポイントを確認。商品を作成し、審査用スクリーンショットや表示情報を用意。2.0の審査と最初のサブスク審査を関連付ける。Appleは継続的な価値の提供を求めるため、広告非表示のみで承認されるとは保証できない。審査指摘があれば仕様を再検討。
5. Sandbox / TestFlight: 正常購入、購入キャンセル、承認待ち、復元、再インストール、更新、解約後も期限まで利用可、失効、返金、オフライン、iPad・回転、広告なし端末での表示を確認。広告クリックはテスト広告のみで実施し、本番広告を自分でクリックしない。
6. 初回版の審査・配信を終え、2.0の審査準備に移るまで main にマージしない。テストIDのままTestFlight/App Store Connectへのアーカイブアップロードはガードで失敗する。実運用広告が承認されるまでは収益発生を前提にしない。

## 実装上の配慮
- Capacitor 8互換のコミュニティAdMobプラグインとStoreKit 2ベースのNative Purchasesプラグイン。
- バナーはホームのみ、学習記録・復習・設定などには表示しない。サイズ分だけ画面に余白を確保。
- 購入権利はStoreKitの検証済み currentEntitlements に基づき、学習機能をロックしない。問い合わせ失敗時も広告を表示しない。購読権利をローカルストレージに永続化しない。取引更新とフォアグラウンド復帰時、長時間利用時に再確認。
- 広告SDK初期化前に同意情報を確認し、広告リクエストが許可された場合のみ初期化。非パーソナライズを要求し、ATT/IDFAアクセスは要求しない。プライバシー情報の公開前には実SDKのデータフローを確認する。
- iOSのタブはSwift/UIKitの標準 UITabBarController（iOS 26のLiquid Glass、旧OSは標準タブ）を使用し、単一のCapacitor WebViewを固定して、タブ切替時には中身だけ更新する。設定のプレミアムカードから専用購入画面を開く。無料ユーザーがホームで3回学習記録を保存した場合、広告が実際に表示され、購入情報も利用できるときに限り、任意のプラン案内を出す（14日間の再表示制限、復習中は出さない）。ネイティブのセーフエリアを測定し、バナーをタブバーの上に配置する。iOS実機でタブ切替、モーダル、広告余白、iPadの適応表示を検証する。
- 科目管理機能はWeb版にも共通。広告や課金はiOSビルド時のみ課金・広告UIとプライバシー説明を注入する。

## 参照資料
- https://developers.google.com/admob/ios/quick-start
- https://support.google.com/admob/answer/9363762
- https://developer.apple.com/app-store/review/guidelines/
- https://developer.apple.com/help/app-store-connect/manage-subscriptions/
