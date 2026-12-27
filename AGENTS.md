# 開発ガイドライン

このドキュメントは、このリポジトリで作業する際に従うべきルールとガイドラインを定義します。

## 基本原則

### 1. 応答言語
- **すべての応答は基本的に日本語を使用してください**
- コード内のコメントも日本語で記述してください
- ただし、変数名、関数名、型名などは英語を使用してください（コーディング規約に準拠）

### 2. コード品質の保証

作業完了後、以下のチェックを**必ず**実行してください：

#### ESLintチェック
```bash
npm run lint
```
- **ESLintエラーは0件であること**
- 警告も可能な限り解消してください
- 既存のコードに新たなlintエラーを追加しないでください

#### ユニットテストの実行
```bash
# status アプリのテスト実行
cd apps/status && npm run test
```
- **すべてのユニットテストが成功すること**
- 既存のテストを壊さないでください
- 新しい機能には適切なテストを追加してください

## ユニットテストのガイドライン

### テストの作成が必要な場合

以下の変更を行う場合、ユニットテストの作成または拡充が必要です：

1. **新しい関数やメソッドの追加**
   - ビジネスロジックを含む関数
   - ユーティリティ関数
   - データ変換関数

2. **既存の機能の変更**
   - ロジックの変更
   - エッジケースの追加
   - バグ修正

3. **APIエンドポイントの追加・変更**
   - リクエスト/レスポンスの検証
   - エラーハンドリング

### テストファイルの配置

- テストファイルは `__tests__` ディレクトリに配置してください
- ファイル名は `*.test.ts` または `*.test.tsx` としてください
- テスト対象のファイルと同じディレクトリ内の `__tests__` ディレクトリに配置してください

例：
```
apps/status/app/server/lib/locale.ts
→ apps/status/app/server/lib/__tests__/locale.test.ts
```

### テストの書き方

このプロジェクトでは **Vitest** を使用しています（現在はstatusアプリのみ）：

```typescript
import { describe, it, expect } from 'vitest';
import { functionToTest } from '../targetFile';

describe('関数名またはモジュール名', () => {
  it('正常系: 期待される動作の説明', () => {
    const result = functionToTest(input);
    expect(result).toBe(expectedOutput);
  });

  it('異常系: エラーケースの説明', () => {
    expect(() => functionToTest(invalidInput)).toThrow();
  });

  it('境界値: エッジケースの説明', () => {
    const result = functionToTest(edgeCaseInput);
    expect(result).toBe(expectedOutput);
  });
});
```

### テストカバレッジの目標

- 新しいコードのカバレッジは80%以上を目指してください
- 重要なビジネスロジックは100%カバーしてください
- テストが困難な部分は、依存性の注入やモックを活用してください

## 開発ワークフロー

### 1. 変更前の確認

```bash
# 依存関係のインストール
npm install

# 現在の状態を確認
npm run lint
cd apps/status && npm run test
```

### 2. 開発中

```bash
# 開発サーバーの起動
npm run dev
```

### 3. 変更後の検証

```bash
# リントチェック
npm run lint

# テストの実行（statusアプリ）
cd apps/status && npm run test

# ビルドの確認
npm run build
```

### 4. コミット前の最終確認

- [ ] ESLintエラー: 0件
- [ ] テスト失敗: 0件
- [ ] 新しい機能に対するテストを追加済み
- [ ] コードレビューの準備完了

## プロジェクト構造

```
Website/
├── apps/
│   ├── lp/          # ランディングページ (Astro)
│   └── status/      # ステータスページ (Next.js)
│       └── app/     # Next.js App Router
│           ├── api/ # APIルート
│           │   └── status/
│           │       └── snapshot/
│           │           └── __tests__/ # APIテスト
│           └── server/ # サーバーサイドコード
│               └── lib/
│                   └── __tests__/ # ユニットテスト
├── packages/
│   ├── eslint-config/
│   └── typescript-config/
└── prisma/          # D1 移行元の PostgreSQL スキーマ
```

## コーディング規約

### TypeScript

- 型は明示的に定義してください
- `any` の使用は避けてください
- インターフェースより型エイリアスを優先してください（Next.jsの慣例に従う）

### React/Next.js

- Server Componentsを優先的に使用してください
- Client Componentsは `'use client'` ディレクティブを明示してください
- 非同期処理にはasync/awaitを使用してください

### 命名規則

- **コンポーネントファイル名**: PascalCase (例: `StatusContent.tsx`, `ServicesTable.tsx`)
- **ユーティリティファイル名**: camelCase (例: `locale.ts`, `redis.ts`)
- **コンポーネント名**: PascalCase (例: `StatusContent`, `ServicesTable`)
- **関数名**: camelCase (例: `detectLocale`, `getStatusLabel`)
- **定数**: UPPER_SNAKE_CASE (例: `DEFAULT_LOCALE`)

## トラブルシューティング

### ESLintエラーが解消できない場合

1. ESLintの設定を確認してください：`.eslintrc.js`
2. 自動修正を試してください：`npm run lint -- --fix`
3. それでも解消できない場合は、エラーの詳細を確認し、適切に対処してください

### テストが失敗する場合

1. テストを単独で実行して詳細を確認してください
2. 依存関係が正しくインストールされているか確認してください
3. ローカル D1 のテーブルを確認するには `npm run db:migrate` を実行してください。

## 参考ドキュメント

- [Next.js Documentation](https://nextjs.org/docs)
- [Vitest Documentation](https://vitest.dev/)
- [ESLint Documentation](https://eslint.org/docs/latest/)
- [Cloudflare D1 Documentation](https://developers.cloudflare.com/d1/)

## まとめ

このガイドラインに従うことで、コードの品質を維持し、チーム全体で一貫した開発を進めることができます。質問や提案がある場合は、イシューまたはPRでお知らせください。

## PR用ブランチの命名

- 通常の変更（機能追加・文書更新・依存更新など）には `feature/<description>` を使ってください。不具合修正には `fix/<description>`、リリースには `release/<version>`、本番の緊急修正には `hotfix/<description>` を使ってください。
- 説明部分は変更内容が分かる短い英語のケバブケースにしてください（例: `feature/align-branch-naming`）。ブランチ名の先頭にユーザー名やツール名を付けないでください。

## PRとIssueの紐づけ（必須）

- すべてのPRで、同じ件のIssueを「関連Issue」節に記載してください。文書・依存更新・リリース・同期のPRも対象です。
- PR用ブランチを公開する前に、問題・変更目的・対象機能で既存Issueを検索し、候補の本文と実在を確認してください。open・closedや他リポジトリも含め、同じ件のIssueがあれば再利用してください。
- 該当Issueがない場合だけ、目的・対応範囲・完了条件を記載して起票してください。PR作成依頼に伴う起票は追加確認なしで進めてください。検索・取得・起票に失敗した場合は「該当なし」とみなさず、PR公開前に停止してください。
- PRで対応が完了する場合は `Closes #123`、部分対応や閉じない参照には `Refs #123` を使ってください。他リポジトリは `Closes TrainLCD/Repository#123` または `Refs TrainLCD/Repository#123` としてください。番号だけの入力に無条件でClosesを補わないでください。
- PRのベースがデフォルトブランチ以外の場合、PR本文の `Closes` ではIssueが自動クローズされません。本文の参照を維持し、マージ後に対象Issueの完了条件を確認して、完了したIssueだけを手動でクローズしてください。部分対応・未完了のIssueは閉じないでください。
- 「なし」・空欄・テンプレートコメントのみのPRは認めません。チャットからの依頼でも同じです。リリース・同期PRは含まれる変更のIssueを再利用できますが、未完了のIssueを閉じないでください。
- 既存PRの更新時も不足する参照を補い、有効な参照と説明を維持してください。重複はリポジトリ名とIssue番号の組で確認してください。作成・更新後はPR本文を再取得して紐づけを確認してください。
- PRは`.github/pull_request_template.md`に従ってください。PR作成手順やスキルを追加・更新する場合も、この必須手順と整合させてください。

## PR 提出前のローカルレビュー

すべての PR で、提出前にコーディングエージェントがローカルの作業ツリーでベースブランチとの全差分をレビューする。人・Bot・エージェントによる提出、ドラフト、依存更新、リリース・カナリアも対象とする。自動作成元で実行できない場合は、担当者がローカルレビューを手配する。

要修正の指摘を解消し、最終差分を再レビューしてから提出する。新しいコミットを push した場合やベースブランチを変更した場合は再レビューし、本文の記録を更新する。テストや GitHub 上のレビューは別途、既存の要件に従う。

PR 本文には確認内容と指摘への対応を記載し、次の形式の行を1つ添える。SHA は `git rev-parse HEAD` の完全な値を使い、プレースホルダーは実際の値に置き換える。

```text
Local-Agent-Review: PASS <head SHA> <base branch> by <agent name>
```

<!-- startsida:begin -->
<!-- startsida:sha256 677b4b965a29eb0144ce4e5ad627f2b7fb9fd28e28da826220f37f8aefecb069 -->
## TrainLCD 共通の調査方針

要望に直結する箇所だけを調べ、既存の構造や設計意図を把握せずに設計・実装することを禁止します。Issue の下書き・改訂にも適用します。

案を書く前に以下を調べ、コミット・コード・テストを根拠に作業スレッドに記録します。

- 入出力、各層の責務、状態の更新、他リポジトリを含む直接・間接の利用先
- 仕様と実装の差、導入時の Issue・PR、例外処理の理由、仮説に反する事例
- 既存値・算出可能な値・不足する情報の区別、新設時は再利用や拡張で足りない理由
- 変更・維持する動作と、正常時・境界・欠損・失敗時の検証方法

検索結果だけで機能の有無を決めません。前提が不明な場合や崩れた場合は、依存する提案・起票・実装を止めて再調査します。

## Issue と PR の担当者

Issue や PR の Assignee は、利用者や対象リポジトリから別の指定がない限り、`@TinyKitten` とします。
<!-- startsida:end -->
