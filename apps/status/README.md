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

初回用の LP とステータスはアップロード済み。移行 PR に記録した本番用のバージョン UUID を使う。

1. ステータスの公開候補を作成した際に、既存クライアントの `STATUS_UPDATE_API_KEY` と、切り替えに使う `STATUS_ADMIN_PASSWORD`・`STATUS_ADMIN_SESSION_SECRET` を設定した記録を確認する。既存セッションを引き継ぐ場合は元の署名鍵が必要。新しく発行した場合、管理者は切り替え後に再ログインする。
2. 公開候補の UUID を指定して、3件ともそのバージョンの Secret として登録されていることを確認する。以下を `apps/status` で実行し、`true` が返ることを確認する。

   ```bash
   set -o pipefail
   STATUS_VERSION_ID='<移行 PR に記録した本番ステータスの UUID>'
   npx cf workers versions get "$STATUS_VERSION_ID" --worker trainlcd-status |
     jq -e --arg id "$STATUS_VERSION_ID" '
       .id == $id and
       ((["STATUS_UPDATE_API_KEY", "STATUS_ADMIN_PASSWORD", "STATUS_ADMIN_SESSION_SECRET"]
         - [.bindings[] | select(.type == "secret_text") | .name]) | length == 0)'
   ```

   この確認で分かるのは Secret の登録名と種類まで。登録が不足している、投入した値の出所を確認できない、または再ビルドする場合は、正しい3件をリポジトリ外の JSON ファイルに用意する。`npm run build`（計測を使う場合は `NEXT_PUBLIC_GA_MEASUREMENT_ID` を設定）の後、`npx cf workers versions create --prebuilt --mode production --secrets-file /path/to/status-secrets.json` で新しいバージョンをアップロードする。返された UUID を移行 PR と `STATUS_VERSION_ID` に反映し、手順2を再実行する。
3. D1 の履歴照合後、Cloudflare の `trainlcd-status` の **Deployments** で手順2を通過した同じ UUID を公開し、**Domains & Routes** で `status.trainlcd.app` を接続する。旧ホストの DNS レコードがある場合は切り戻し用に値を控える。公開スナップショット、障害詳細、フィード、管理画面ログインを確認する。既存の更新 API キーを `STATUS_UPDATE_API_KEY` に設定し、`apps/status` で次を実行する。

   ```sh
   STATUS_API_URL=https://status.trainlcd.app/api/status/events npm run sync-snapshots
   ```

   最終行の応答 JSON に `"success":true` と `"message":"Workers KV を再同期しました"` があることを確認する。これで障害履歴を追加せずに新しい Worker の認証と KV 再同期を確認できる。`Edge Config を再同期しました` は旧 Vercel の応答なので、DNS の反映後に再実行する。
4. `trainlcd-lp` の **Deployments** で PR に記録した LP のバージョンを公開し、**Domains & Routes** で `trainlcd.app` を接続する。LP の4ページ、`/.well-known/apple-app-site-association`、ステータス API への接続を確認する。
5. `www.trainlcd.app` の旧 DNS レコードを切り戻し用に控え、リポジトリのルートで `npm run deploy:www -w lp` を実行して転送用 Worker `trainlcd-www` を公開する。この Worker の **Domains & Routes** で `www.trainlcd.app` が接続されていることを確認する。次の例で HTTP 308 と `Location: https://trainlcd.app/faq/?ref=cutover` が返り、転送先の FAQ が開くことを確認する。

   ```sh
   curl -sSI 'https://www.trainlcd.app/faq/?ref=cutover'
   ```

旧ホストは手順5の確認が終わるまで保持し、確認後にステータスの更新を再開する。切替後に D1 へ書き込みが入る前なら、控えた DNS と旧環境へ戻せる。書き込み再開後に戻す場合は、D1 側の追加・変更履歴を先に移行元と照合する。

## スナップショット

`GET /api/status/snapshot?locale=ja|en` がサービスと直近20件の障害を返す。件数はビルド環境の `STATUS_RECENT_INCIDENTS_LIMIT` で変更できる。LP 以外にも CORS を許可する場合は `ALLOWED_SNAPSHOT_ORIGINS` に LP を含むオリジンをカンマ区切りで設定する。古い障害詳細は slug で D1 から取得する。

`POST /api/status/events` は関連する変更を一つの D1 バッチで確定し、その後に両言語の KV を更新する。KV は結果整合で、地域や同一キーへの連続更新により反映が遅れることがある。更新失敗時も履歴は D1 に残る。キャッシュの有効期限は5分で、期限後の最初の読み取りが D1 から補充する。ブラウザは API を30秒間隔でポーリングする。

[更新 API](app/api/status/events/README.md) · [管理画面](app/admin/README.md)
