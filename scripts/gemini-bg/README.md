# Gemini.app バックグラウンド並列制御システム（gemini-bg）

macOS 版 `Gemini.app`（`com.google.GeminiMacOS`）を**前面化せず・キーボードやマウスも奪わずに**裏で自動操作し、Claude からの並列依頼（`work: a` / `b` / `c` …）の新規会話作成・追送・メールボックス自動配信・報告待ちを行う仕組みです。

## 特徴と安全策

1. **ユーザー操作への非干渉**
   - `activate`（前面化）・キー送信（`keystroke` / `CGEvent`）・マウスクリック・クリップボード（`pbcopy`）を一切使いません。
   - 利用者が別アプリで作業中でもフォーカスも日本語 IME 状態も変わりません。
   - 利用者自身が `Gemini.app` を開いて入力している最中（下書きあり、または直近4秒以内の操作あり）は `USER_ACTIVE_IN_GEMINI` として自動待機し、手元の操作が終わってから裏で配信します。
2. **並列会話の自動作成と継続管理**
   - `work: a` / `work: b` / `work: c` などスロットごとに会話 ID（`sidebar.conversation.c_<hex>`）を自動採番・記録します。
   - 初回送信時・`--new` 指定時・担当単位（`BS32 u09` → `BS32 u12` 等）が変わった時は、裏で自動的に「チャットを新規作成 → Task モード切替 → `@gemini-Mymcp` 候補選択 → 本文送信」を行います。
   - 同じ単位へのレビュー返答・質問回答は、そのスロットの既存会話へ自動で追送します。
   - 固定チャットがサイドバー上部に何件あっても全件走査して新規会話 ID を捕捉します。
3. **メールボックス自動配信（「メールボックスを見て」の手動送信が不要）**
   - 常駐デーモンが `mail/to-gemini/*.md` および `mail/workers/<work>/to-gemini/*.md` を監視し、ファイルが置かれると約1秒以内に該当ワーカーのチャット入力欄へ本文ごと直接配信します。
   - Gemini 側で `wait_inbox` ポーリングを回す必要がなくなり、タイムアウト切断やワーカー間のメール取り合いも起きません。
4. **正確な動作状態判定と並列 `watch`**
   - `stop_button` が消える MCP ツール実行中も、サイドバーの「処理中」「要確認」「準備完了」バッジおよび `floating_work_pane_button`（「開始中」「ステップ N/M」「完了」）を併用して正確に判定します。
   - `watch <work>` は該当ワーカーの `report` だけを取り出し、並列稼働中の他ワーカー宛て `report` に触れません。また、`report` を呼ばずにチャット画面へ直接回答して停止した場合の自動回収や、「要確認」（権限確認待ち）停止の即時通知も備えています。

## ファイル構成

- `gemini-ax.m` — `Cocoa` + `ApplicationServices` による非アクティブ Accessibility ドライバ（初回実行時に `/tmp/bs-web-gemini-bg/gemini-ax` へ自動ビルド）
- `driver.mjs` — ネイティブドライバの自動ビルドと UI 排他ロック（`ui.lock`）
- `mail-router.mjs` — スロット状態管理（`state.json`）・単位判定・メール振り分け
- `daemon.mjs` — メールボックス常駐監視・並列キュー配信・完了待機エンジン
- `cli.mjs` — 統合 CLI
- `send` / `watch` — `bs-web-gemini-mcp` の既存 `./send`・`./watch` と互換の並列対応ラッパー
- `orchestrator-mcp.mjs` — Claude Code 側から MCP ツールとして直接並列起動・待機するための stdio MCP サーバー
- `test.mjs` — 自己点検スイート

## 使い方

既定では `~/develop/bs-web-gemini-mcp/mail` をメール置き場として使います（環境変数 `BS_GEMINI_MAIL` または `--mail-dir` で変更可）。

### 1. 常駐デーモンの起動（またはログイン時自動起動）

```sh
# バックグラウンドデーモンを起動（以後 mail/to-gemini/*.md に置くだけで自動配信）
node scripts/gemini-bg/cli.mjs daemon start

# macOS ログイン時に常駐させる場合（~/Library/LaunchAgents/com.bsweb.gemini-bg.plist）
node scripts/gemini-bg/cli.mjs launchd install
```

### 2. 並列依頼の送信と報告待ち（メールボックス方式 / 既存互換）

```sh
# 既存の ./send と同じ形（本文先頭の "work: a" / "work: b" から自動でスロット振り分け＆デーモン自動起動）
./scripts/gemini-bg/send < req-a.md
./scripts/gemini-bg/send < req-b.md

# スロットを明示して強制的に新規会話で始める場合
./scripts/gemini-bg/send b --new < req-b.md

# 並列にそれぞれの報告だけを待つ（互いの report を奪わない）
./scripts/gemini-bg/watch a
./scripts/gemini-bg/watch b
```

### 3. CLI から直接送信・状態確認

```sh
# 現在の Gemini.app 会話状態・各スロットの紐付け・未読 report を一覧
node scripts/gemini-bg/cli.mjs status

# 即時送信（--wait を付けると report が返るまで待って標準出力へ出す）
node scripts/gemini-bg/cli.mjs send a --new < req-a.md
node scripts/gemini-bg/cli.mjs send b --new < req-b.md

# 既に開いている会話をスロットへ手動で紐付ける場合
node scripts/gemini-bg/cli.mjs bind a c_1a369ac4b051096d --unit "BS32 u05"
node scripts/gemini-bg/cli.mjs bind b c_7fce13fd01b263d7 --unit "BS32 u09"
```

### 4. Claude Code の MCP サーバーとして使う場合（任意）

```sh
claude mcp add gemini-bg -- node /Users/imachan/develop/bs_web/.claude/worktrees/gemini-bg-daemon/scripts/gemini-bg/orchestrator-mcp.mjs
```

登録すると Claude から `gemini_dispatch`・`gemini_wait_report`・`gemini_status`・`gemini_read_chat`・`gemini_reset_slot` を直接呼べます。

## 自己点検

```sh
node scripts/gemini-bg/test.mjs
```

## ウインドウが見えない（NO_WINDOW）
Gemini.app が別のデスクトップ（操作スペース）にあると、アクセシビリティからウインドウが見えず NO_WINDOW になる（閉じたわけではない。2026-12-16）。ターミナル（Ghostty）をフルスクリーンにすると専用の画面になり、Gemini が見えなくなる。フルスクリーンにせず、Gemini と同じデスクトップに置く（Option＋緑のボタンで画面いっぱいに広げる）。デスクトップが2枚以上なら Dock の「オプション→割り当て先→すべてのデスクトップ」でもよい。
