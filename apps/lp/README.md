# TrainLCD Landing Page

`trainlcd.app` は Astro と Preact で生成する静的サイト。リポジトリのルートで `npm ci` を実行してから以下を利用する。

```sh
npm run dev -w lp
npm run build -w lp
npm exec -w lp -- cf deploy dist --dry-run
npm run deploy -w lp
```

`deploy` は Astro をビルドし、`apps/lp/dist` を `trainlcd-lp` Worker の静的アセットとして公開する。ドメインは `cloudflare.config.ts` に定義している。公開バッジの取得先は既定で `https://status.trainlcd.app/api/status/snapshot`。開発時は `PUBLIC_STATUS_API_URL`、アクセス解析には `PUBLIC_GA_MEASUREMENT_ID` をビルド時に設定する。

`/.well-known/apple-app-site-association` の JSON ヘッダーは `public/_headers` で指定する。

`www.trainlcd.app` は別の Worker `trainlcd-www` で受け、全パスを同じパス・クエリの `https://trainlcd.app` へ 308 で転送する。転送ルールは `www/assets/_redirects` に定義し、リポジトリのルートから `npm run deploy:www -w lp` で公開する。
