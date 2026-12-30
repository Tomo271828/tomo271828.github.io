# 年賀状2027ランキング

GitHub Pagesの表示から、専用Cloudflare WorkerとD1へ接続する。既存のTier表APIとは別リソース。

- Worker: `new-year-quiz-2027-api`
- API: `https://new-year-quiz-2027-api.shinchoku-kanri-bot.workers.dev`
- D1: `new-year-quiz-2027`
- Turnstile: `new-year-quiz-2027`（managed、許可ホストは `tomo271828.github.io` のみ）
- 有料プランへの切り替え・決済設定の変更は行わない。Workers/D1/Turnstileの無料枠を利用する。使用枠はアカウント内の既存機能とも共有するため管理画面で確認する。

## 動作と保存データ

6項目をサーバーで判定し、初回正解をD1の1トランザクションで順位確定する。順位は受理・保存順。名前の登録時刻によらない。
ブラウザーにランダムな参加用トークンを保存し、D1にはそのSHA-256値だけを保存する。再送・同時送信でも初回順位を返す。
保存済みトークンがある場合だけ `/api/me` で正解記録を確認し、記録があれば「回答を送信！」の下に「ランキングを見る」リンクを表示する。不正解の送信やトークンがあるだけの場合は表示しない。リンクから正解画面を再表示でき、再読み込み後も利用できる。
保存するのはトークンのハッシュ、順位、正解時刻、任意の公開名、管理者の匿名化フラグ。
IPアドレスはレート制限キーとしてだけ使い、独自のデータベースやリクエスト本文ログには保存しない。プラットフォーム側の処理は各サービスの規約に従う。

ログインがないため、別ブラウザー・保存データ削除による再参加は完全には防げない。公開リポジトリと既存履歴から回答が分かる点も残る。
「名を刻む」から名前の登録を送信した場合のみ1回公開する。登録後も正解画面は閉じない。
公開ランキングは名前登録済み・未匿名化の参加者に限定する。名前未設定の本人だけを、その人の正解画面に一時的に「あなた」と表示し、他人の一覧には含めない。
重複防止と初回正解順の維持に必要な非公開の正解記録は保持するため、公開ランキングの順位には欠番があり得る。上位100人だけ取得し、本人は表示範囲外でも自身の行を表示する。常時ポーリングしない。
外部公開APIは順位・公開名だけを返す。自身の登録状態は参加用トークンが必要。トークンを他人と共有しない。

## 管理者による匿名化

`node scripts/moderate-new-year-ranking.js <順位>` をリポジトリルートで実行する。
ローカルの `.env.new-year-secrets.json` にある `ADMIN_TOKEN` を使用する。匿名化後は公開ランキングから除外し、名前の再登録を禁止する。非公開の初回正解順位は保持する。
このファイルにはTurnstile秘密鍵も含む。Git対象外であることを維持し、安全に保管する。公開ファイル、チャット、シェル引数に秘密鍵を貼らない。
紛失時は管理用キーを新しく生成し、Worker Secretを更新する。公開フロントへ管理用キーを埋め込まない。
公開名の削除依頼は管理者が順位を確認して上記コマンドで対応する。運用終了後のデータ保持・削除時期は管理者が決める。

## テスト・更新

```
node --test tests/new-year-quiz-2027.test.js tests/new-year-ranking.test.js
node scripts/preview-new-year-ranking.js
npm run check
npx wrangler d1 migrations apply new-year-quiz-2027 --remote --config worker/new-year-quiz-api/wrangler.toml
npx wrangler deploy --config worker/new-year-quiz-api/wrangler.toml
```

プレビューは `http://127.0.0.1:8766/new-year-quiz-2027/`。D1は一時的なローカルDB、Turnstileはテストキー・検証スタブ。本番への書き込みは行わない。
本番は実際のSiteverify検証が必須で、テスト用の迂回設定はない。10回/分の書き込み・120回/分の読取制限はCloudflareの拠点単位の概算制限。
無料枠を超えた際はエラーを表示し、成功したふりやローカル順位への切り替えはしない。再試行しても登録は重複しない。
更新時はHTMLから参照するCSS/JSとJS内部のimportのバージョンも更新し、古いキャッシュとの混在を防ぐ。

## 公式資料

- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/worker-api/d1-database/
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
