# システム構成と開発資料

利用方法・公開方法は [README](../README.md)、機能の詳細は [specification.md](specification.md)、作業上のルールは [AGENTS.md](../AGENTS.md) を参照する。

## 実行環境

TypeScript・React・Vinextで画面を構成し、ChatGPT Sitesを通してCloudflare Workersへ公開する。D1がデータ、非公開R2が画像を保持する。Node.jsは22.13以上。

```mermaid
flowchart LR
  Browser[ブラウザー] --> Sites[ChatGPT Sites・ログイン]
  Sites --> Worker[Cloudflare Worker・画面とAPI]
  Worker --> D1[(D1)]
  Worker --> R2[(非公開R2)]
```

| 場所 | 役割 |
| --- | --- |
| `app/advent-app.tsx` | カレンダー、招待、設定、写真管理 |
| `components/photo-calendar.tsx` | カード、開封、詳細、反応 |
| `components/own-photo-editor.tsx`・`photo-drawing.tsx` | 写真編集とタッチ描画 |
| `lib/advent.ts` | 共通の型、リアクション、開封条件 |
| `lib/time-zone.ts` | IANA検証、Temporalによる日時変換、作成年 |
| `lib/calendar-layout.ts` | 曜日・六曜の配置と旧暦表示 |
| `app/api/[...path]/route.ts`・`lib/server.ts` | API、認可、D1/R2アクセス |
| `lib/calendar-deletion.ts` | カレンダー削除後の画像掃除 |
| `db/schema.ts`・`drizzle/` | スキーマと適用順のSQL |
| `worker/`・`vite.config.ts`・`scripts/` | Sitesでの実行、認証、プレビュー、ビルド |
| `app/test/`・`public/samples/` | 本番から独立したモック |
| `tests/` | 日付・配置・ローカルAPIの検証 |

旧暦計算には [himekuri](https://github.com/kenjiyoshidahome2026-bit/himekuri) の計算モジュールを使用する。UIウィジェットは使わず、六曜・旧暦表示に必要な月日を取得する。

## 認証と公開範囲

Sitesがログインを処理し、Workerは `app/chatgpt-auth.ts` でプラットフォームの認証ヘッダーを読む。これらのヘッダーを一般利用者が偽装できる独立した公開サーバーとして配置しない。別のホスティングへ移す場合は、認証とヘッダーの信頼境界を実装し直す必要がある。

API・画像取得の両方でカレンダー所属を確認する。相手の写真の初回開封では公開日時を確認し、内容の取得では本人の開封記録を確認する。開封済みは再ロックせず、未開封の内容をJSONやサムネイル用URLから返さない。画像はWorker経由で返し、R2の公開URLは発行しない。

認証済みレスポンスは `private, no-store`。変更APIはOriginを照合する。サイト入口の一般公開と、カレンダー内の閲覧権限は別に管理する。

## 保存データ

| テーブル | 内容 |
| --- | --- |
| `people` | ChatGPTの利用者ID、メール、表示名 |
| `groups`・`members` | 主催者、所属、参加順、ニックネーム |
| `calendars` | グループ、年度、任意の名前 |
| `entries` | 写真のメタデータ、R2キー、2人の落書き、反応の版 |
| `openings` | 閲覧者ごとの開封記録 |
| `invitations` | 招待先、トークンのハッシュ、期限、使用・失効状態 |
| `photo_reactions`・`photo_comments` | 現在の反応・単一コメント |
| `hearts`・`comments` | 既存データを読むための旧形式 |
| `calendar_deletion_jobs` | 削除済みカレンダーのR2画像を掃除する永続ジョブ |

1人・1カレンダー・1日につき写真1件。リアクションは写真・利用者・種類で一意、コメントは写真・利用者で一意になる。

旧ハートを現在のハートとして読み、コメントは旧・新テーブルから相手の最新1件を表示する。新規投稿・編集は `photo_comments` の同じ枠を更新する。コメント削除では空の最新レコードを残し、古いコメントが再表示されるのを防ぐ。旧データを整理目的で削除しない。

時刻の記録はepochミリ秒を使う。現行のカレンダーは `year` と写真の `day` を持ち、タイムゾーンは利用者ごとにDBへ保存せず、ブラウザーがリクエストごとにIANA名を送信する。異なる端末間で設定を上書きし合わない。公開境界と新規カレンダーの作成年はその地域で計算し、既存の年度は保持する。決定した方針と実装は [ADR 0001](decisions/0001-local-time.md) に記録する。

## 時刻の受け渡し

ブラウザーは `Intl.DateTimeFormat().resolvedOptions().timeZone` から地域を取得し、APIへ `X-Advent-Time-Zone` ヘッダーで送る。フォーカス・画面復帰・定期確認で設定変更を検出する。サーバーは名前付きIANAゾーンを検証する。地域の別名表記は保持し、ブラウザーとWorkerのICUの差による再解釈を避ける。不正値・単なるUTCオフセットは400にする。ヘッダー未指定や端末で取得できない場合はUTCを使う。`state` は判定に使った地域とサーバーの現在時刻を返す。

日付境界・作成年・モックの変換には [Temporal polyfill](https://github.com/js-temporal/temporal-polyfill) を使用する。公開日はそのローカル日付の最初の瞬間からとし、夏時間で0時が存在しない場合にも対応する。画面の進行時刻はサーバーの時刻と `performance.now()` の差分から計算し、端末の時計変更に依存させない。

画像・反応・落書きの取得や編集は所属と開封記録で認可する。開封後は時差で再ロックしないため、画像リクエストへの地域の付与や共有Cookie・タイムゾーン用DBは不要。未開封の画像は、公開日時を過ぎても開封前には返さない。時刻設定は利用者が変更でき、端末の実際の所在地を証明するものではない。

## 画像・落書き・未確認の反応

- 選択画像はブラウザーで長辺2048px以下のWebPへ変換する。サーバーでもサイズとファイルの実体を検証する。
- 落書きは元画像へ焼き込まず、画像寸法と正規化座標をJSONで保存する。投稿者の `drawing` と受け取った人の `recipient_drawing` を分け、更新先をログインした本人から決める。
- 最大100ストローク・6000点とデータ量上限を検証する。生のSVGや実行可能な描画コードを受け取らない。
- 元写真を識別する `photoVersion` を照合し、差し替えとの競合で古い線を適用しない。差し替え時は両方の線をリセットする。
- 相手からの新しい反応・コメント・落書きで `feedback_version` を進め、作者が確認した版だけを `feedback_seen_version` に記録する。確認中の新着を既読にしない。
- カレンダー削除はDBの対象データを削除し、R2は削除ジョブで掃除する。一時的な失敗は主催者の次のアクセスで再試行する。

## マイグレーション

`db/schema.ts` と `drizzle.config.ts` を元に `npm run db:generate` でSQLを追加し、内容を確認する。適用済みSQL・スナップショット・ジャーナルは変更しない。既存のSQLは `0000`〜`0008` で、名称変更・削除ジョブ・未確認の反応・2人の落書きへの変更を含む。

ローカルD1と本番D1は別。ローカルの検証では未適用SQLだけを順番に適用する。ビルド後、空のローカルDBへ最初のSQLを適用する例:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_keen_mojo.sql
```

以後も未適用のファイルだけを同じ方法で適用する。本番はSitesへの公開時に、Workerのアップロード前にプラットフォームがマイグレーションを適用する。アプリのリクエスト処理ではテーブルを作り直さない。公開失敗時でもSQLだけ適用されている可能性を考慮する。

## 検証

```sh
node node_modules/typescript/bin/tsc --noEmit
node --experimental-strip-types tests/core.mjs
node --experimental-strip-types tests/calendar-layout.mjs
```

APIの検証はビルドとローカルDB準備後に行う。

```sh
npm start -- --port 8789
```

別ターミナルで:

```sh
node tests/api.mjs
```

APIテストはloopbackだけを対象に、専用データを作成・削除する。認可、2人制限、開封、画像、反応、旧データ、削除、未確認の反応、落書きと競合を検証する。公開前・公開後のテスト用年度は実行年の前後に置き、実行日へ依存させない。

画面の確認には `/test` を使い、320px・390px程度の幅と広い画面で、写真登録・開封・反応・描画・表示切り替えを確認する。本番データで代用しない。

## ソースと公開物

GitHubは共同開発用のソース保存先。Sitesにも公開用のソースリポジトリと保存バージョンがある。GitHubへのpushと本番デプロイは別操作。

本番へ反映する際はSitesスキルの現行手順に従い、既存Siteを開き、チェック・ビルド・ソース同期・アーカイブ作成・バージョン保存・公開を行う。ソース同期ヘルパーへ渡す前に、変更内容を説明するメッセージでコミットする。既存SiteのID・D1/R2のバインディング・公開範囲を保持する。

文書だけの更新はGitHubへ保存し、アプリやDBの再デプロイを必要としない。実装の変更では、公開したソースとGitHubのコミットが一致することを確認する。
