# TrainLCD System Status

`status.trainlcd.app` は Next.js App Router を vinext で Cloudflare Workers にビルドする。
`DB`（D1）にサービスと障害の全履歴を保存する。公開ページ、RSS、Atom とスナップショット API は `STATUS_SNAPSHOTS`（Workers KV）を先に読み、キャッシュミス時は D1 を読む。管理画面は D1 の最新値を読む。

## ローカル開発

リポジトリのルートから実行する。Node.js 24.22 以降の 24.x を使用できる。

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run dev -w status
```

サービスは `http://localhost:3000`。D1 と KV は `.cloudflare/state/` に保存される。開発用の更新 API キー、管理パスワード、セッション署名鍵は `apps/status/.dev.vars` に設定する。変数名はルートの `.env.example` を参照。`db:seed` はローカル開発専用のサンプルを投入する。

```sh
npm test -w status
npm run build -w status
npm exec -w status -- cf deploy --prebuilt --mode production --dry-run
```

本番ビルドをローカル D1 のデータでプレビューする場合は、`STATUS_D1_DATABASE_ID=00000000-0000-4000-8000-000000000001 npm run build -w status` の後に `npm run start -w status` を実行する。

## PostgreSQL の履歴を D1 に移す

以下の本番コマンドは `apps/status` で実行する。Cloudflare CLI が対象アカウントにログインしていることを確認する。本番 D1 `trainlcd-status` と KV `trainlcd-status-snapshots` は作成済みで、Worker のバインディングは `cloudflare.config.ts` に定義している。以降のコマンドにはこの D1 の UUID を使用する。

```sh
export STATUS_D1_DATABASE_ID='4706563c-fb0a-4036-b3c8-c09934f78f8e'
npx cf d1 migrations apply "$STATUS_D1_DATABASE_ID"
```

切り替え前に旧ステータスの更新 API・管理画面からの書き込みを一時停止し、移行元の PostgreSQL に読み取り可能な接続文字列を `DATABASE_URL` として移行用シェルに渡す。**本番移行先にはサンプルデータを投入しない。**

```sh
npm run db:import -- --remote "$STATUS_D1_DATABASE_ID"
```

移行コマンドは PostgreSQL の読み取り専用トランザクションで5テーブルを取得し、主キー・日時・関連・更新本文を保持する。D1 にある行を最初に照合し、不足行だけを追加する。最後に移行元と全行の全カラムが一致した件数をテーブルごとに表示する。中断時は同じ移行元で再実行できる。既存行に差異がある場合は停止する。空のローカル D1 での予行には `npm run db:import -- --local` を使う。

## Workers と独自ドメインの切り替え

初回切り替え用に LP とステータスのビルドをアップロード済み。使用するバージョンは移行 PR に記録する。準備済みバージョンを使う場合は、D1 の照合後に Cloudflare の各 Worker の Deployments で該当バージョンを選んで公開し、Domains & Routes で対応する独自ドメインを接続する。ステータスの確認後に LP を切り替える。更新 API キーは既存の値を引き継ぐ。初回切り替えで新たに発行したパスワードを使用する場合、管理者は再ログインする。

再ビルドして切り替える場合の手順を以下に示す。

1. 既存の API キー・管理パスワード・署名鍵を、リポジトリ外の秘密ファイル（JSON）に用意する。キー名は `STATUS_UPDATE_API_KEY`、`STATUS_ADMIN_PASSWORD`、`STATUS_ADMIN_SESSION_SECRET`。既存の呼び出し元やログインセッションを引き継ぐには同じ値を使う。任意の `NEXT_PUBLIC_GA_MEASUREMENT_ID` はビルド環境に設定する。
2. D1 の照合完了後、`npm run deploy -- --secrets-file /path/to/status-secrets.json` でステータス Worker を公開する。`cloudflare.config.ts` が D1・KV と `status.trainlcd.app` を指定する。ドメインに旧ホストの CNAME がある場合は、旧 DNS の値を控え、切替時に該当レコードを Workers のカスタムドメインへ変更する。
3. 公開スナップショット、障害詳細、フィード、管理画面ログインを確認する。初回の読み取りは D1 から KV を補充する。`STATUS_UPDATE_API_KEY` を設定したシェルから `npm run sync-snapshots` でも再同期できる。
4. リポジトリのルートで `npm run deploy -w lp` を実行し、`trainlcd.app` の4ページと `/.well-known/apple-app-site-association`、ステータス API への接続を確認する。その後、更新を再開する。

旧環境は切替確認まで保持する。切替後に D1 へ書き込みが入る前なら、控えた DNS と旧環境へ戻せる。書き込み再開後に戻す場合は、D1 側の追加・変更履歴を先に移行元と照合する。

## スナップショット

`GET /api/status/snapshot?locale=ja|en` がサービスと直近20件の障害を返す。件数はビルド環境の `STATUS_RECENT_INCIDENTS_LIMIT` で変更できる。LP 以外にも CORS を許可する場合は `ALLOWED_SNAPSHOT_ORIGINS` に LP を含むオリジンをカンマ区切りで設定する。古い障害詳細は slug で D1 から取得する。

`POST /api/status/events` は関連する変更を一つの D1 バッチで確定し、その後に両言語の KV を更新する。KV は結果整合で、地域や同一キーへの連続更新により反映が遅れることがある。更新失敗時も履歴は D1 に残る。キャッシュの有効期限は5分で、期限後の最初の読み取りが D1 から補充する。ブラウザは API を30秒間隔でポーリングする。

[更新 API](app/api/status/events/README.md) · [管理画面](app/admin/README.md)
