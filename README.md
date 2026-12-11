# AIいま

日本の一般ユーザー（30〜50代中心）向けの AI ニュースサイト。aihot.news の日本版として、AI が日本語で要約・選別したニュース、話題ランキング、毎朝の日報、時短AI図鑑などを提供し、無料会員（LINE / Google / メール）が記事の保存やトピックのフォローを使えます。

## 構成（一人で運用できる最小構成）

| 役割 | 使うもの | 理由 |
|---|---|---|
| サーバー | Cloudflare Workers | 東京を含む世界中の拠点から配信、自動スケール、DDoS 防御込み |
| データベース | Cloudflare D1（SQLite） | サーバー管理不要、バックアップ（Time Travel）付き |
| 認証 | Better Auth | LINE・Google・メール+パスワード、メール確認、パスワード再設定、退会 |
| ボット対策 | Cloudflare Turnstile | 登録・ログイン・再設定・ご意見箱に適用（無料） |
| メール送信 | Resend | 確認メールと再設定メール |
| フレームワーク | Astro（SSR） | ほぼ JS なしで速い。ページは `src/pages` |
| 自動更新 | Cron Trigger（10分ごと）+ Workers AI | `src/lib/jobs`。RSS 巡回、日本語要約、ランキング更新。AI は無料枠（1日1万 neurons）内で自動停止 |

月額の目安：アクセスが少ないうちは無料枠内。伸びてきたら Workers Paid（$5/月）。Resend は月3,000通まで無料。

## セキュリティ対策（実装済み）

- パスワードは Better Auth が scrypt でハッシュ化。10文字以上、ログイン試行は1分5回まで（D1 に記録するレート制限）
- メールアドレス確認が済むまでログイン不可、パスワード再設定で全セッション失効
- Cookie は HttpOnly / Secure / SameSite=Lax、セッション30日
- CSP（スクリプトはハッシュ固定）、HSTS、X-Frame-Options DENY、nosniff、Referrer-Policy、Permissions-Policy
- 自前 API はログイン必須＋Origin チェック、入力値は検証してから D1 にプレースホルダ付きで渡す
- ご意見箱・障害報告の IP はソルト付きハッシュのみ保存
- 退会で会員データを外部キー連鎖で完全削除
- 匿名アクセスの公開ページは 120 秒エッジキャッシュ（ビルドごとにキー更新）→ アクセス集中でも D1 に負荷が集まらない

## 初回デプロイ手順

準備するもの：Cloudflare アカウント、独自ドメイン（メール送信に必須。Cloudflare Registrar で `.com` などを取得すると DNS 設定が楽）、Resend アカウント、LINE Developers アカウント、Google Cloud アカウント。

### 1. D1 データベースを作る（パソコンで1回だけ）
```bash
npm install
npx wrangler login
npx wrangler d1 create aiima-db --location apac
```
表示された `database_id` を `wrangler.jsonc` の `REPLACE_WITH_YOUR_D1_ID` に貼り付けて commit。
```bash
npx wrangler d1 migrations apply aiima-db --remote   # テーブル作成と初期データ投入
```

### 2. Turnstile（ボット対策）
Cloudflare ダッシュボード → Turnstile → ウィジェット追加。ドメインに本番ドメインを登録し、**サイトキー**を `wrangler.jsonc` の `PUBLIC_TURNSTILE_SITE_KEY` に、**シークレットキー**は後の手順でシークレットに設定。

### 3. Resend（メール送信）
Resend でドメインを追加し、表示される DNS レコード（SPF・DKIM）を Cloudflare DNS に登録して認証。API キーを発行。`wrangler.jsonc` の `MAIL_FROM` を `AIいま <no-reply@あなたのドメイン>` に変更。

### 4. LINE ログイン
LINE Developers → プロバイダー作成 → 「LINEログイン」チャネル作成（ウェブアプリ）。
- コールバック URL：`https://あなたのドメイン/api/auth/callback/line`
- 「OpenID Connect」→ メールアドレス取得権限を申請（承認前でも LINE ログインは使えます。その間はメール未登録のアカウントになります）
- チャネルを「公開」にする
- チャネル ID / チャネルシークレットを控える

### 5. Google ログイン
Google Cloud Console → API とサービス → OAuth 同意画面を作成（アプリ名「AIいま」）→ 認証情報 → OAuth クライアント ID（ウェブ）。
- 承認済みリダイレクト URI：`https://あなたのドメイン/api/auth/callback/google`

### 6. Workers を GitHub につなぐ
Cloudflare ダッシュボード → Workers & Pages → 作成 → 「Git リポジトリをインポート」→ `CUI-Saisou/aiima`。
- ビルドコマンド：`npm run build`
- デプロイコマンド：`npx wrangler d1 migrations apply aiima-db --remote && npx wrangler deploy`

### 7. シークレットを設定
Worker の「設定 → 変数とシークレット」で以下を**シークレット**として追加（または `npx wrangler secret put 名前`）。

| 名前 | 中身 |
|---|---|
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` で作ったランダム文字列 |
| `IP_SALT` | 同じく別のランダム文字列 |
| `TURNSTILE_SECRET_KEY` | 手順2のシークレットキー |
| `RESEND_API_KEY` | 手順3の API キー |
| `LINE_CLIENT_ID` / `LINE_CLIENT_SECRET` | 手順4 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | 手順5 |

`wrangler.jsonc` の `BETTER_AUTH_URL` を `https://あなたのドメイン` に変更して push すると自動デプロイされます。LINE / Google のキーが未設定のボタンは表示されません。

### 8. ドメインと防御設定
- Worker の「設定 → ドメインとルート」でカスタムドメインを追加
- SSL/TLS：フル（厳密）、「常に HTTPS を使用」をオン
- セキュリティ → WAF → レート制限ルール：`/api/` へのリクエストを IP ごとに 10 秒 30 回までに（無料プランは1ルール）
- セキュリティ → ボット：Bot Fight Mode をオン

以降は `main` に push するたびに自動でデプロイされます。

## 公開前チェック
- [ ] `src/pages/privacy.astro` と `src/pages/terms.astro` の【 】部分（運営者名・連絡先）を記入
- [ ] `src/lib/static.ts` の料金（「目安」）を各社公式で確認
- [ ] 本番ドメインで、メール登録 → 確認メール → ログイン → 保存 → 退会を一通り試す
- [ ] LINE・Google ログインを実機で試す

## ローカル開発
```bash
cp .dev.vars.example .dev.vars        # 値を編集
npm install
npm run db:migrate:local
npm run build && npx wrangler dev      # http://localhost:8787
```
ローカルでは確認メールはターミナルに表示されます。Turnstile のシークレットを空にすると無効になります。

## 自動更新のしくみ（`src/lib/jobs`）

10分ごとの Cron で次を実行します。無料プランは1回あたり CPU 10ms なので、1回に1つの重い処理だけを行います。

| 内容 | 頻度 | ファイル |
|---|---|---|
| RSS・公式ブログ・Googleニュース（国内の検索）を巡回 → `inbox` | 各フィード30〜180分ごと（深夜は倍） | `feeds.ts` `news.ts` |
| 6件ずつ Workers AI で日本語見出し・要約・採点 → `articles`。同じ出来事は `mentions` にまとめる | 10分ごと | `news.ts` |
| 話題ランキング | 新着があった時・30分ごと | `hot.ts` |
| 日報・週報・月報の編集長コメント | 毎朝7:30以降 | `issues.ts` |
| AIモデル番付（LMArena 公開データ） | 1日1回 | `models.ts` |
| 公式の稼働状況 | 10分ごと | `status.ts` |
| 時短AI図鑑の新ツール / 料金 / 日本のAIサービス | 6時間ごと / 週1回 | `catalog.ts` |

情報源の追加・停止は `feeds.ts` を編集して push するだけです。各情報源の取得状況は /about に表示されます。

## 次にやること
- 毎朝8時の日報メール / LINE 配信
- 管理画面（記事の非表示・修正）
