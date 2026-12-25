# 短答ノートのiOS配信

アプリ内課金・広告なし。App Store Connectの「価格および配信状況」で無料を選ぶ。価格はGitHubから変更しない。

## 動作確認

「Tanto Note iOS」はMacのシミュレーター向け。成果物を実機にはインストールできない。初回起動、機内モードでの解答と復習、再起動後の記録、ファイルへの保存、Web版のJSONの読み込みを確認する。読み込みは既存データを置き換えるため、テスト用データを使う。

## TestFlightの初期設定

1. Apple Developerで明示的なApp ID「net.xdcyw.tanto」を登録し、App Store Connectで同じBundle IDのiOSアプリを作成する。主言語は日本語。既に使用されている場合は登録前にCapacitorの設定を修正する。
2. App Store Connectの「ユーザとアクセス」でチームAPIキーの利用を設定する。署名・プロビジョニング・アップロードに必要な権限を確認する。このワークフローはIssuer IDを持つチームキーを使う。
3. GitHubのEnvironment「testflight」のデプロイ元をmainに制限し、承認者を設定する。次の4つをEnvironment secretsに登録する。秘密鍵はチャット、Issue、リポジトリには貼り付けない。

| 名前 | 値 |
| --- | --- |
| APPLE_TEAM_ID | DeveloperアカウントのチームID |
| ASC_KEY_ID | APIキーID |
| ASC_ISSUER_ID | 発行者ID |
| ASC_PRIVATE_KEY | .p8ファイルの内容を改行ごと登録 |

4. Actionsの「Tanto Note TestFlight」をmainから手動実行する。署名にはXcodeの自動署名を使う。Apple側の証明書、デバイス登録、契約状況によっては追加設定が必要になる。
5. App Store Connectで処理結果と輸出コンプライアンスを確認し、内部テスターを設定する。一般公開の申請は別に行う。

## ストア掲載文の案

短答ノート

司法試験・予備試験の短答対策に。手元の問題集を解いたら、科目と問題番号を選んで結果を記録。復習する問題を一覧で確認できます。カレンダーで勉強した日を振り返ったり、間違えた理由をメモしたりできます。

問題文・解説は収録していません。アカウント登録は不要です。記録は端末内に保存され、設定からバックアップを書き出せます。Web版との自動同期はありません。

## プライバシーポリシー

App Store Connect のプライバシーポリシー URL： https://github.com/Fuyuki-Tanaka/tanto-note/blob/main/PRIVACY.md （ログイン不要の公開文書）。設定 → アプリについて → プライバシーポリシーから端末同梱のページを閲覧できます。Web版の公開先が確定している場合は、同内容の privacy.html も使用できます。実機で閲覧・復帰と、最終ビルドのデータ取り扱いを確認してください。
