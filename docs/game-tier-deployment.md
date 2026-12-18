# 本番接続の設定記録

- Google Cloudプロジェクト: `kcs-game-tierlist`
- サービスアカウント: `game-tier-api@kcs-game-tierlist.iam.gserviceaccount.com`
- Cloudflare Worker: `kcs-game-tier-api`
- API: `https://kcs-game-tier-api.shinchoku-kanri-bot.workers.dev`
- Pages: `https://tomo271828.github.io/kcs_puzzle_tierlist/`
- 許可Origin: `https://tomo271828.github.io`

フロントのconfig.jsは本番接続（mock: false）に設定済み。モックを試す場合はローカルでのみ `mock: true` に変更し、公開前に戻す。

Googleの認証情報・対象シートID・編集パスワードはWorker Secretへ登録済み。編集パスワードはチャットや公開ファイルには記載しない。このPCのリポジトリ直下にある `.env.tier-secrets.json`（gitignore対象）の `EDIT_PASSWORD` で確認できる。このファイルにはGoogle秘密鍵も含むため外部共有・Gitへの強制追加をしない。安全な保管先へ移した後はローカルの不要なコピーを削除する。

本番APIで認証確認、ゲーム追加、Tier移動、古いrevisionへの409、論理削除、誤パスワードへの401を確認。接続確認データは論理削除し、通常一覧は0件。Gamesの削除済み行とHistoryには接続テストが残る。Sheets読取はUNFORMATTED_VALUEを指定して数値列を保持する。

GitHub mainへ実装を反映し、既存Pagesワークフローの成功を確認。公開URLからChromeで本番データを取得できること、モック表示でないこと、PNGダウンロードの完了を確認済み。

Google/Cloudflareの設定変更・バックアップ・鍵のローテーション方法は game-tier-setup.md を参照。

編集パスワードは管理者指定の値へ変更済み。Workerは未設定時のみ503を返し、長さ制約は設けない。長いランダム文字列の利用は引き続き推奨する。
