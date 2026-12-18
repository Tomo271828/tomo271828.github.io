# Game Difficulty Tier List

専用の静的ページ。既存ページにはリンクを追加しない。設定・API運用・復旧は [設定手順](../docs/game-tier-setup.md) を参照。

URLを知っていれば誰でも閲覧可能。URL秘匿はアクセス制御ではない。robots指定による検索非掲載は保証されず、公開リポジトリではソースも公開される。

フロントは依存ライブラリなしのES modules。`config.js` のTier定義をフロントとWorkerで共有し、`model.js` で入力検証・並び順・変更ルールを共有する。認証パスワードはメモリ以外には保存しない。Workerの秘密は公開設定と分離する。

検証済み: 自動テスト7件（認証・制限、入力検証、revision、重複、論理削除、シート変換、Google API模擬連携、RAW保存、履歴、障害応答、PNG画像フォールバック）、TypeScriptチェック、静的配信ファイル確認、Wrangler dry-runビルド。既存の追跡対象ファイルには変更なし。

本番のGoogle Sheets/Cloudflare接続試験で認証、追加、Tier変更、古いrevisionの409、論理削除、誤パスワードの401を確認済み。公開PagesのChrome表示と空のTier表のPNGダウンロードも確認済み。スマホ実機、実ブラウザでのドラッグ・編集フォーム、外部画像を含むPNGの確認は未実施。自動テストの画像失敗確認はローダー単体。接続情報の設定記録は `docs/game-tier-deployment.md` を参照。
