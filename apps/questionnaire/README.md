# TrainLCD フィードバックフォーム

本文を入力して確認画面から送信します。画像や端末診断情報は収集しません。

## 受付と蓄積

フォームの Worker は同一オリジンから JSON を受け付け、接続元ごとに60秒あたり10回を目安に制限します。サービスバインディングを通じて本番の `trainlcd-worker` から短期セッションを取得し、認証付きで `/postFeedback` に本文を送信します。ブラウザにはセッショントークンを渡しません。

受付後はアプリと共通のキューで処理します。Workers AI が分類し、運営用の TrainLCD/Issues に本文を記録して Discord に通知します。分類結果によっては関連する公開リポジトリにも Issue を作成します。受付完了はキューへの投入を確認した時点で表示します。

アプリと同様に、前後の空白を除いた本文が1文字以上あれば送信できます。Web の受付では従来どおり JSON リクエスト全体を32 KiBまでに制限します。本文を途中で切り捨てる処理はありません。

## 開発と検証

モノレポのルートで依存関係をインストールし、フォームのディレクトリで検証します。

```bash
npm ci
cd apps/questionnaire
npm run lint
npm test
npm run build
```

`npm run dev` でフォーム画面を開けます。単体テストではサービスバインディングをモックし、外部への起票や通知を発生させずに送信を検証します。

## ヘッダーとフッターの更新

公式サイトのヘッダーとフッターは手動で取り込んでいます。更新時はフォーム用の `public/logo.svg` を保持してください。ヘッダーのホームリンク内の画像は `src="/logo.svg"` でこの素材を直接参照します。採用した素材は移行元 TrainLCD/QuestionnaireForm のコミット `0226461` のフィルターなしの公式 SVG です。

取り込み後は `npm test` を実行してください。ホームリンク内の画像の参照先と SVG の SHA-256 を検査します。Wrangler のビルドでも同じテストを実行し、失敗した場合は配信を中止します。

## 本番配信

`trainlcd.app` を管理する Cloudflare アカウントで Wrangler にログインします。Cloudflare の Git 連携を切り替える場合は TrainLCD/Website の `apps/questionnaire` をプロジェクトのルートに指定します。本番 Worker は `trainlcd-questionnaire`、連携先は `trainlcd-worker` です。レート制限の名前空間は同じアカウントで別用途と共有しないでください。

```bash
npx wrangler deploy
```
