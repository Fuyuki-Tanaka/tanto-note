# Version 2.0 本番広告への切替メモ（未公開・未適用）

## 準備済み
- 開発者から受領したiOSアプリIDとバナー広告ユニットIDを `monetization-config.production.json` に保存。テスト用の `monetization-config.json` はそのまま。
- 2.0の内部TestFlightではGoogle公式テスト広告を使用する。下記の確認を終えるまで本番広告を有効化しない。

## 公開前の確認
1. AdMobのアプリ設定で「短答ノート」、iOS、該当バナーIDであることを確認。
2. ユーザーメトリクス、メディエーション、広告の同意設定、データ収集とSDKのプライバシーマニフェストを実際の設定と照合。アプリは非パーソナライズ広告を要求しATT/IDFAを要求しないが、非パーソナライズだけで収集・追跡がないと断定しない。Publisher first-party ID等のSDKデフォルトも確認。
3. 本番の `SKAdNetworkItems` をGoogleの最新のiOS SDK導入資料と照合。AdMobプラグインの同意・広告動作をテスト端末で確認。
4. 本番SDKのデータ取扱いに合わせ、端末内と公開版のプライバシーポリシー、App Store ConnectのApp Privacyを整合させる。Google公式のデータ開示に基づき、IPアドレス（概略位置の推定に使用され得る）、端末識別子、広告データ、製品操作、クラッシュ・パフォーマンス情報等の収集の可能性および各利用目的を確認。学習記録・メモを広告SDKに送信する機能はない。
5. AdMobで指定された app-ads.txt の個別認証行を取得し、App StoreのマーケティングURLに対応する管理下のドメインのルートへ公開。既存の行を消さない。公開済みストアページと紐付け、所有権確認・アプリ準備状況審査を行う。
6. 全項目確認後、内部テスト用とは別のリリースビルドで正式なconfigへ切り替える。初回1.0の公開を妨げない。実際の広告を自分でクリックしない。

## 参照
- Google Mobile Ads SDK のデータ開示: https://developers.google.com/admob/ios/privacy/data-disclosure
- Google iOS のプライバシー方針: https://developers.google.com/admob/ios/privacy/strategies
- app-ads.txt: https://support.google.com/admob/answer/9363762
- アプリの準備状況: https://support.google.com/admob/answer/10564477
