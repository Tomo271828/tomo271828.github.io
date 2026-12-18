# ゲーム難易度Tier表 設定・運用

## 既存サイトと公開

このリポジトリは `Tomo271828/tomo271828.github.io` のユーザーサイト。静的HTML/CSS/JSで、`.github/workflows/pages.yml` が main のリポジトリ全体をPages artifactとして公開する。既存のビルド・ページ・リンクは変更していない。追加ページは `https://tomo271828.github.io/kcs_puzzle_tierlist`（Pagesにより末尾 `/` へリダイレクト）。すべてのアセットは相対パスなのでプロジェクトサイトのサブパスにも配置可能。ディレクトリ名を変更すれば公開パスを変更できる。PagesのSourceは引き続きGitHub Actionsにする。

`noindex,nofollow,noarchive` を付け、既存ページ・ナビ・一覧へのリンクは追加していない。ただしURL秘匿はアクセス制御ではなく、検索非掲載も保証されない。公開リポジトリではソースとドキュメントも公開される。個人情報を書かない。編集者名は自己申告の公開名。

## ローカル確認

フロントのJS/CSS変更後は `npm run build` を実行する。`kcs_puzzle_tierlist/assets/<内容ハッシュ>/` に依存モジュール一式を生成し、index.htmlをそのURLへ更新する。生成ファイルとindex.htmlもコミットする。HTMLとJSの更新タイミングが違っても古い設定と混ざらないよう、古いリリースフォルダは残す。Workerとテストは引き続き元の共有モジュールを使用する。

ルートで `npm ci`、`npm test`、`npm run build`。既存サイトにはコンパイル工程がないため、buildは型チェックと静的配信ファイル確認。`python -m http.server 8000` を起動して `http://localhost:8000/kcs_puzzle_tierlist/` を開く。

`kcs_puzzle_tierlist/config.js` は本番接続へ設定済み。ローカルで `mock: true` に変更するとモックを利用できる。画面にモックと表示され、任意の空でないパスワードで編集可能。データだけをlocalStorageの `tier-mock-games` に保存する。他のブラウザとは共有しない。編集パスワードは常にメモリのみ。モックを消すにはブラウザの開発者ツールでこのキーを削除。本番API失敗時にモックへ切り替える処理はない。

## Google側（手動設定）

1. Google Cloudプロジェクトを作成しGoogle Sheets APIを有効にする。課金機能は有効にしなくてよい。
2. サービスアカウントを作成しJSON鍵を取得する。プロジェクト全体の編集者権限は不要。鍵ファイルをリポジトリ内に保存しない。
3. 非公開スプレッドシートを作成。サービスアカウントの `client_email` だけを編集者として共有する。リンク公開はしない。
4. `Games`、`History` シートを作り、1行目に以下をタブ区切りで貼り付ける。列の順序・名前は厳密一致。ヘッダを固定する。

Games A1:

```text
id	name	tier	sortOrder	imageUrl	note	editorName	createdAt	updatedAt	revision	deletedAt	imageText
```

History A1:

```text
timestamp	action	gameId	gameName	editorName	beforeJson	afterJson
```

Gamesの間に空行を挿入しない。IDやrevisionを手編集しない。APIはヘッダと読み取り型を検証し、RAWで書き込むため `=` から始まる入力も数式にしない。外部CSVへエクスポートして表計算ソフトで開く場合は、そのソフト側で数式評価を無効にする。

## Cloudflare側（手動設定）

ルートで `npm ci` 後、`cd worker/game-tier-api`。Freeプランを利用する。`npx wrangler login` でログインし、次をそれぞれ実行して値を対話入力する。

```sh
npx wrangler secret put GOOGLE_CLIENT_EMAIL
npx wrangler secret put GOOGLE_PRIVATE_KEY
npx wrangler secret put GOOGLE_SPREADSHEET_ID
npx wrangler secret put EDIT_PASSWORD
npx wrangler secret put ALLOWED_ORIGIN
npx wrangler deploy
```

- EMAIL: JSON鍵の `client_email`。
- PRIVATE_KEY: JSON鍵の `private_key`。PEM全体を入力。実改行でも文字列 `\n` でも対応する。シェルの引数やコミットに鍵を含めない。
- SPREADSHEET_ID: Sheets URLの `/d/` と `/edit` の間のID。
- EDIT_PASSWORD: パスワードマネージャーで生成した20文字以上の長いランダム文字列。編集者へ安全な経路で共有する。
- ALLOWED_ORIGIN: `https://tomo271828.github.io`（パス、末尾スラッシュなし）。CORSは追加防御であり認証ではない。

ローカルWorkerでは `.dev.vars.example` を `.dev.vars` にコピーして実値を入力し `npx wrangler dev`。ALLOWED_ORIGINは `http://localhost:8000`。実値ファイルはgitignore対象。Pagesの公開artifactにも秘密を入れてはいけないので、ローカル設定を強制追加しない。

デプロイ後のWorkers HTTPS URLを `config.js` の `apiBaseUrl`（例 `https://kcs-game-tier-api.YOUR-SUBDOMAIN.workers.dev`、末尾 `/api` 不要）へ設定し `mock: false` にする。GitHubへ反映して既存Actionsで公開する。Tier定義は同ファイルで変更可能だが、Workerも同じ定義を参照するため再デプロイ必須。既存データに存在するTierを削除する前に移行する。

## 本番の確認

未認証で一覧取得とPNG保存ができること、誤ったパスワードと直接の書き込みが401になることを確認。正しいパスワードで追加、編集、ドラッグ移動、フォームでTier変更、削除を試す。別ブラウザで更新して共有を確認。古いrevisionで409になること、GamesにdeletedAtが残りHistoryが増えることを確認。スマホ、キーボード、検索中の全件PNG、CORS非対応画像のフォールバックも確認する。Google認証・ネットワーク切断時はエラーと再読み込みになり、空の成功扱いにはならない。

## 運用・制約

- Tier内の120×180px画像は画面幅で折り返し、行の高さは枚数に応じて180px単位で伸びる。説明文の下の「ゲームの画像一覧」は初期状態で折り畳み。登録中の画像を重複なしで表示し、編集モードでTierへドラッグ、または移動先選択＋追加で同じ名前・画像のカードを新規作成する。元カードは移動しない。文字・備考・担当者は空欄から始まり個別に編集可能。画像の最後の登録を削除するとその画像は一覧からも消える。
- 編集認証必須の `POST /api/games/:id/copy`（本文 `{ "tier": "A" }`）で画像一覧から追加する。名前と画像はサーバーで元ゲームから取得し、UUID・revision・日時・sortOrderを新規作成。同名の複製が許可されるのはこの操作のみ。通常の追加・別名への変更では重複名を拒否する。複製済みカードは名前を変えずに個別編集できる。

- TierはSSS / SS / S / A / B / C / 未攻略の7段階。旧Dは未攻略へ移行。GamesのL列は `imageText`（画像上に表示する任意の文字、80文字以下）。文字は画像に焼き込まず独立保存し、カード・詳細・編集プレビュー・PNGで重ねて表示する。画像なしでも表示可能。移行スクリプト `node scripts/migrate-tier-sheet.js` はローカル秘密設定を利用して元データをgitignore対象のバックアップへ保存し、ヘッダ末尾への列追加とDの変換のみを行う。実行時は編集を停止する。

- 編集フォームでPNG/JPG（10MB以下）を選択できる。ブラウザで長辺900px以下（容量に応じて縮小）・データURL33,000文字以下のJPEGへ圧縮し、GamesのimageUrlセルに保存する。透過部分は白。元画像・ファイル名・メタデータは保持しない。既存のHTTPS画像URLも利用可能。画像は閲覧者全員へ配信されるため公開可能な画像のみ使う。大量の画像はSheetsの保存容量とAPI転送量を増やす。必要なら将来画像ストレージへ移行する。

- 共有パスワードは本人確認ができず、漏えいした人は編集可能。漏えい時は直ちに `npx wrangler secret put EDIT_PASSWORD` でローテーションし編集者へ再共有する。サービスアカウント鍵も漏えいした場合はGoogle側で失効し再発行。
- 認証失敗はIPごとに1分8回まで。インスタンス内メモリでの抑止であり、再起動・複数拠点でリセットされる。永続的・分散的な攻撃防止保証はない。規模が増えたら別途認証基盤を検討する。
- Sheetsのrevision確認は原子的CASではない。近接する同時更新の上書きや重複名競合を完全には防げない。5〜20人程度の低頻度利用が前提。強い整合性が必要なら将来単一書き込み処理を設ける。
- ゲーム保存と履歴追加は別リクエストで、完全なトランザクションではない。履歴だけ失敗した場合はHISTORY_PARTIALを返す。書き込み通信切断時も成功した可能性があるため再取得してから判断し、追加を連打しない。読み取り429/5xxは最大3回、書き込みは重複防止のため自動再試行しない。
- 最大約500ゲームを想定。PNGは幅1400px、高さ16000pxを上限とし超過は明示エラー。外部画像は5秒で諦め、CORS失敗時は名前のみ出力。画像プロキシはない。PNG生成中は枚数に応じて時間がかかる。
- 無料枠は保証されない。CloudflareとGoogleの使用量を管理画面で確認する。有料機能や課金への自動移行は実装していない。
- バックアップは定期的に管理者が非公開Spreadsheet全体のコピーを作成し、必要に応じてxlsxを安全な場所へ保存。復元時は編集を停止し、コピーのヘッダ・ID・数値型を確認してスプレッドシートを復元するか、新コピーのIDをWorker Secretへ設定。再取得して確認してから編集再開する。Historyも一緒にバックアップする。

## 参照（実装時に現行公式資料を確認）

- [Workers Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
- [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Google OAuth サービスアカウント](https://developers.google.com/identity/protocols/oauth2/service-account)
- [Sheets ValueInputOption RAW](https://developers.google.com/workspace/sheets/api/reference/rest/v4/ValueInputOption)
- [Sheets Usage Limits](https://developers.google.com/workspace/sheets/api/limits)

表示レイアウトは各Tier高さ180px、画像120×180px（600×900の20%）の余白なし。収まらない画像は次の行へ折り返す。文字は画像高さ60%の位置に白塗り・黒縁取りで配置し、指定文字が空欄なら画像上に文字を表示しない。PNGは同じ縦横比を1/5に縮小し、全件出力のため10枚ごとに折り返す。既存の圧縮画像の元解像度は復元できないため、高画質が必要なら元画像を再選択する。
