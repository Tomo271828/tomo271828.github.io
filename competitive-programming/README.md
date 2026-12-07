# AtCoder Rating

TomoLibraryのタイトル下に、mainブランチの最新100件のコミットメッセージと日時（日本時間）を新しい順で表示します。履歴はスクロールでき、メッセージからGitHubの該当コミットを開けます。`python scripts/update-library-history.py` で `library-history.json` を更新します。既存の公開ワークフローで、毎週日曜01:00・mainへのpush・手動実行時にも更新します。取得失敗時は保存済み履歴を維持します。

「TomoLibrary」ではLibrary CheckerのAC済み問題数を表示します。対象ユーザーは `atcoder-config.json` の `libraryCheckerUserId` で指定します。公開APIの `/users/{name}/statistics` が返す `solved_map` の件数（`AC` と `LATEST_AC`、同じ問題は1問）を保存します。これも既存の毎週日曜01:00（日本時間）の更新処理で取得し、いずれかの履歴・AC数の取得に失敗した場合は保存済みデータを維持します。

グラフの上端は現在のRating + 400を基本とし、過去最高値も収まる高さにします。「上位%」はAlgorithmの公開プロフィールから取得した割合を表示します。週次更新時にRatingと一緒に取得し、取得できない場合は「—」を表示します。

`atcoder-config.json` の `userId` を変更すると取得対象を変更できます。Algorithm / Heuristicのタブで、各部門のRated履歴・Rating・上位割合を切り替えます。初期表示はAlgorithmです。更新処理は両部門を取得し、両方の履歴の取得成功後にまとめて保存します。未参加の部門は参加履歴がない旨を表示します。

総AC数はAtCoder Problemsの `https://kenkoooo.com/atcoder/atcoder-api/v3/user/ac_rank?user={userId}` から取得するAC済み問題数です。同じ問題へのAC提出を重複して数えません。Algorithm / Heuristicのどちらのタブでもユーザー全体の総AC数を表示します。

手元で更新するには、プロジェクトのルートで `python scripts/update-atcoder.py` を実行します。両部門の履歴と総AC数の取得成功時のみ `atcoder-rating.json` を置き換え、失敗時は以前のデータを残します。総AC数も毎週日曜01:00（日本時間）にRatingと一緒に更新します。ページはHTTPサーバー経由で開いてください。

ページ最下部の「競技プログラミング 累計AC数」は、「内訳」に表示する各サイトの解答済み問題数を合計します。AtCoder、Library Checker、Codeforces、yukicoderの件数は `atcoder-rating.json` を参照し、対象アカウントは `atcoder-config.json` で指定します。LeetCode、Project Euler、Aizu Online Judge、MojaCoder、Kagamiz Contest Systemの件数は `ac-total.js` で手動更新します。全サイトの対象ユーザーは `Tomo271828` です。MojaCoderはサービス終了後も保存した件数を表示します。

Codeforcesは公式APIの `user.status` から公開のAC提出を取得し、問題ごとに重複を除きます。複数ページの取得時は2秒以上空けます。yukicoderは `Tomo271828` の数値ID `24153` を指定し、公式API `/api/v1/solved/id/24153` が返すAC済み問題を問題IDごとに数えます。いずれも既存の更新処理で取得し、個別に取得に失敗した場合は同じアカウントの保存済み件数を使います。

ICPC国内予選、模擬国内予選、Asia Yokohama RegionalとそのRehearsalはチームの解答済み問題数を大会ごとに記録し、累計に加えます。

対象サイトを追加するときは、AC数の自動取得を実装する前に、取得元の利用規約、公開APIの利用条件、アクセス頻度の制限を確認します。

## 自動更新の有効化

1. 変更をGitHubのmainブランチへpushします。
2. リポジトリのSettings → Pages → Build and deployment → Sourceを「GitHub Actions」にします。
3. Actionsの「Update rating and deploy Pages」からRun workflowを実行すると、初回公開できます。

毎週日曜01:00（日本時間、UTCでは土曜16:00）に取得・データのコミット・サイト公開を行います。mainへのpush時と手動実行時にも取得・公開します。取得失敗時はワークフローが失敗し、公開済みサイトは維持されます。ブランチ保護でbotのpushを制限している場合は設定の調整が必要です。

GitHub Actionsのスケジュールは混雑で遅れることがあります。また公開リポジトリで60日間活動がないと定期実行が無効になる場合があり、その場合はActionsで再度有効化してください。PCの起動は不要です。

データ取得元：https://atcoder.jp/users/chokudai/history/json
AtCoderの内部JSONは将来仕様変更される可能性があります。閲覧時にはAtCoderへアクセスせず、保存したJSONを利用します。
