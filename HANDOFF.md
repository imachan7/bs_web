# 引き継ぎ

**この文書は「次のセッションが知らないと困ること」だけを書く。目安は80行で、超えたら削る。**
**ただし削ると必要な情報（手順書へのポインタなど）が落ちるなら、超過してよい**（2026-09-08 ユーザー指示）。
2026-09-08 に80行へ収めようとして、BS12_PLAN §1/§5〜§8 と COST_MODEL §8 への参照を落とした。
**行数はポインタを削る理由にならない。** 削ってよいのは「何をやったか」の記録（`git log` で足りる）だけ。
**ただし §1 の「進行中バッチの設計」は一時的に超えてよい**（バッチ完了時に手順書へ移して消すため）。

| 書くもの | 書かないもの（＝どこにあるか） |
| :-- | :-- |
| 未決の論点、合意待ちの変更、まだ文書化していない罠 | 何をやったか → `git log` |
| 進行中の作業の**次の一手**（1行＋リンク） | なぜそう決めたか → `docs/design/` の手順書 |
| 確定したがまだ手順書に移していないスキーマ | 検証コマンド・手順書の地図 → `CLAUDE.md` |

**書くのは設計を確定した時点で、実装より先にコミットする**（詳細は CLAUDE.md）。実装が終わったら手順書へ移して消す。

**手順書へ1行として移したら、ここからは消す。** 二重に持つと必ず片方が古くなる
（2026-08-27 に、この文書が10日ぶんの実装とズレて「本線」を間違って指していた事故があった）。

---

## 1. いまの本線と次の一手

### 進行中：烈火伝の残り（BS34・SD31・SD32）と「書けない欄を書けなくする」（#1268。2026-12-15）

- カードデータは `npm run typecheck` で型検査される（#1289。既存の食い違いは `data/card-types-baseline.json`）。**ベースラインは並行 PR で必ず衝突する**：衝突したら main の版を取って `npm run card-types:update` で作り直す
- 型の正規化の方針（ユーザー了承の #1268 に沿って Claude が決めた）：count を省略できるのは all:true・target:"self" などの欄があるときだけ（count を省略可にする案は書き忘れを通すので採らない）／triggered の optional は省略せず明示する（「〜することで」は pay が確認を出すので false）／side は既定と同じ値の明示形を消す（destroy・exhaust は `side === undefined` のときだけ付与の kindSwitch の確認を出すため、明示形でその確認が消えていた）
- **型の optional を減らす（12-17 決定・[ACTION_DATA_VS_RUNNING.md](./docs/design/ACTION_DATA_VS_RUNNING.md)）**：未使用の欄の大半はエンジンが再開で運ぶ進行状態。欄に `Runtime<T>`（グローバルの印 `ActionMode` で切り替え。印はエンジン側の `runtimeMode.ts` だけ）を付け、カードの検査のときだけ `never` にする。交差型で分ける案は、入れ子にも印を貼るので採らない（Neon の指摘、triggers.ts:971 で確認）
- 進め方：①進行状態の欄に `Runtime` を付け、死んだ6欄を消す（cast の件数を増やさない）→ ②内部専用の種別をカードの検査から外す → ③書ける欄を取り元・行き先で割る。①②は Muse で済んだ。③は moveCards を `to:"summon"` とそれ以外に割るのから（Muse。欄の置き場はエンジンが読むかで決める）
- 計画：BS34 は Muse（#1293）、SD31・SD32 は `docs/design/SD31_32_UNITS.md`（#1301）。【六天連鎖】と「自分のシンボルの色数」は BS34 と SD32 で共通の部品として1回だけ作る
- Gemini は gemini-bg のデーモン経由（work a〜e）。Gemini の道具はコミット・push・ブランチの切り替えができないので、Claude が差分を読んでコミットし PR にして、次のブランチに切り替える。smoke の part 番号は並行の作業で重なるので、依頼のたびに Claude が番号を割り当てる

### 進行中：時代ごとの禁止・制限（#1292。2026-12-17）

- 設計は [BANLIST_ERA.md](./docs/design/BANLIST_ERA.md)。「制限なし」＋6時代、部屋を作る人が選び両者（AI・おまかせ含む）に掛ける。一覧の画面も作る
- 仕組みは Muse、画面は Gemini。改定のデータは Wiki が 403 を返すので、ユーザーが保存した HTML から Claude が作る
- 12-18：条件を from（から）・to（まで）・banlist（あり／なし）の組に広げる（設計文書の「対戦の条件」）。公開ルームの一覧に条件を出し、入るときも確かめる。共有層・サーバーは Muse、画面は Gemini。済んだら十二神皇編の計画と実装へ

### 進行中：十二神皇編（2026-12-18）

- 計画は [TWELVE_GODS.md](./docs/design/TWELVE_GODS.md)（段：封印 → アクセル → 異魔神 → 小さいキーワード → 残り）。根拠の Q&A は `docs/design/<弾>_QA.md` と `TWELVE_GODS_GENERIC_QA.md`
- 段1 の1本目（Muse #1501、済み）：ライフからコアを外す処理を `server/src/logic/lifeCores.ts` の `takeLifeCores(state, pid, n, dest, opts?: { soulFromLife?: boolean; toInstanceId?: string }): { taken; soulTaken }` に寄せる（今は14ファイル18か所）。`SoulCoreLocation` に `{ zone: "life" }` を足す。行き先 void はソウルコアを除く（Q991）、通常のコアが足りなければソウルコアも外す、両方あれば `soulFromLife` で決める（既定は残す）。ソウルコアがライフに来る経路はまだ無いので挙動は変わらない
- 段1 の2本目：2a【封印】の部品（Muse #1503。`moveSoulCore to:"life"`・【封印時】は既存の条件 `soulCoreIn` の zone に `"life"` を足して書く（新しい門・条件は作らない）・既存の出来事 `ownKeywordActivated` にキーワード `fuuin`）。2b 持ち主に選ばせる（Q990。アタックは `startLifeDamageReplace` と同じ止め方、効果は答えを action に載せて再開）

- 段2 の器（Gemini b。段1 と並行）：`handActivated` の `cost` に `{ pay: number; reduction: Color[] }`（【アクセル：コストN(軽減)】。場のシンボルで軽減できる Q1001、手札のカードのコストを変える効果は効かない Q1005）、`timing` に `"main"` を足す。使っている間は `beginMagicUse`／`finishMagicUseOrDefer` の使用中の置き場に乗せ、`doUseHandAbility` が作った id を、データの `redirectUsedMagic { to: "tegamoto" }` の `magicUseId` に入れて解決する（マジックの使用にはしない。Q999）。`useHandAbility` に支払いの欄を足し、手札のボタンから支払いのシート（①だけ）を開く
- 段2 の残り（12-18・Muse #1514、#1503 の後）：絞り込みの軸 `hasAccel?: true`（handActivated で cost に pay）・「【アクセル】の効果発揮後」は `ownKeywordActivated` の keyword `"accel"`（手元に置かれたときに起こす。断ってトラッシュなら起こさない Q1006）。今の器で書ける24枚のデータは Muse #1513（分類は ACCEL_CARDS.md。画像はマージ後に Claude）
- 段1 2b（12-18・Gemini a）：ライフを減らすとき両方あれば持ち主に聞く（`lifeCores.ts` の `needsLifeSoulChoice`／`lifeSoulInclusionDecision`。`takeLifeCores` の dest に `"redirectedVoid"`＝行き先変更のボイドはソウルコアをリザーブへ Q22727、元からボイドは通常のコアだけ Q991）。**今回はアタックと効果のアクションだけ**。revive.ts（【呪滅撃】含む）・ブロックのコスト・mill.ts・vanishSave.ts・voidCoreReplace.ts は次の PR（それまでは通常のコアから外す今の挙動）
- 段3 異魔神ブレイヴ（12-18 決定・TWELVE_GODS.md §3.1）：`CardData.braveSlots:{left,right}`（有無で異魔神を決める）・`whileCombined` に `"left"|"right"`・条件の軸 `braveBothSlots: TargetFilter`。3a（合体と門と条件）を Gemini b、3b（離れるとき・疲労・コア）はその後

### 進行中：スマホの対戦画面（ブランチ `feat/mobile-battle-layout`。ユーザーに見せてから PR）

- 状態（11-25 夜）：ユーザーが実機（Android 412×830 相当）で触りながら直している。点検ページ `/dev/ui-gallery.html`（場面×大きさ5、崩れを自動点検）で各回確かめている
- 召喚の流れ（11-25 決定）：Lv の画面はやめ、支払いのシート（①コスト→②置くコア）に統一。②は取ったコアの数がそのまま置く数。「おまかせで割り当てる」はやめた。PC は選ぶものが無くてもシートを1回挟む。スマホは手元の欄の「召喚」が1手目
- 決まった形：カードは画面の幅で決め体数では変えない（412px 幅で66px）／場の高さは svh（アドレスバーの出入りで揺れない）／選べるカードは外に離した水色の輪を明滅、選んだものは白い輪／手元の欄は欄の外を押しても閉じ、× はボタンの行の隣／対戦中は長押しで文字・絵を選択させない（ログは除く）
- 残り：PC の縦はみ出し（スピリットが多いと場の行が折れる。133〜321px）は別の PR（ユーザー了承）／アタックできるスピリットのオレンジの光が黄のスピリットと近い（ユーザーに提案済み・未回答）／Sonnet が効果召喚の「フィールドにコアがあれば自動でも画面」特例をやめた件はユーザー未確認／点検ページ（開発の道具）を別の PR に分けるか相談する
- 版の印：手で付けた `?v=` はやめた。本番はサーバーが中身のハッシュを付け（#548）、開発中は no-cache
- UI の原則は CLAUDE.md「UI の原則」（スマホと PC は別 UI、スマホは片手、画面を揺らさない）
- PR の前に：版の印（`?v=mbNN`）をビルドで自動化する。点検ページ（開発の道具）は別の PR に分けるか相談する

### 弾の取り込み：BS28 まで済み

- 単位ごとに Muse（issue）へ割り振り、差分を Claude がレビューする進め方で BS28 を入れた（単位表は [BS28_UNITS.md](./docs/design/BS28_UNITS.md)）。BS28 の PR は base が main でないので CI が走らない：統合前に validate:size などを手元で回す
- 実行時カバレッジの基準（coverage-baseline.json）は BS24 以降の未実行を含んでおらず、coverage:check は main でも落ちる（BS24〜BS28 で約400件。火入れで発火しない効果）
- 1ターンにアタックできる回数に上限は無い（CONFIRMED_RULES §6）。調査役・実装役に毎回伝える

- 弾の進め方：`npx tsx scripts/unit-packet.ts <弾> uNN` の資料1枚だけを渡す（文の書き方は docs/design/PATTERNS.md）。Mistral の12月分は使い切り（402）

### 次にやること（2026-11-22 時点。上から順に）

1. **一度も実行されていない効果24件に場面テストを足し、`data/coverage-baseline.json` から消す**
   - SJ（#633）16件：EX007-e2 EX008-e1 EX008-e2 EX012-e2 EX019-e1 SJ12-02-e1 SJ12-03-e3 SJ13-05-e1 SJ13-05-e2 SJ13-09-e1 SJ13-12-e1 SJ13-20-e1 SJ13-21-e1 SJ13-22-e1 SJ13-22-e2 SJ13-24-e2
   - P13（#635）8件：P13-05-e1 P13-06-e3 P13-07-e1 P13-21-e2 P13-22-e1 P13-23-e2 P13-25-e2 P13-26-e2
   - 期待値役が書けなかった場面：EX014 の転召・EX014 のバトル中の効果破壊・SJ13-03 と【重装甲】・SJ13-02 で剣刃でないブレイヴ・単体召喚を選ぶ場面（scenario の start に手元・分身・合体状態を置く欄が無い）／P14-09 の「ムゲン」がいるとき（プールに該当なし）・P13-15 の効果の前から BP0 の場面
2. **前例検索の道具**（下の節。2026-11-18 合意・未着手）
3. **アルティメット**：効果の処理順は全節を表にしてユーザーと確認してから実装する（2026-11-22。CLAUDE.md の3役の節）。まずルールの段（ULTIMATE.md §1・§11 の召喚条件・【Uトリガー】など）の表、次に BS24 の取り込みとカードごとの表。設計は [ULTIMATE.md](./docs/design/ULTIMATE.md)
4. 小さい残り：同名の【不死】が解決順の一覧で1行にまとまる（動きは正しい）／validate:gaps は見出しの無い効果行を数えない（costMod の欠落が出ない。#437 の検出の穴）


保留・先送り：
- **#661 鬼ヶ島**（2026-11-22 ユーザー判断で保留）
- **#640 AI**：2026-11-21 に一区切り。再開するなら、点数の微調整ではなく、効果の分類（除去を破壊・戻す・BP マイナス・疲労に分け、使う時期と的を決める）とデッキの方針から設計する（AI_OPPONENT §9.aa）
- **#631**：保留は SD19・SD20・P14-07・CP14-01（アルティメット）
- **#431（Web Push＋外部ストア）**：先送り（2026-11-14）。待ちの接続は3秒おきの問い合わせで解消済み（DEPLOY_CLOUDRUN §5.2）。掲示板は `feat/seek-board-phase1`（PR 無し。出すなら問い合わせ方式に合わせ直す）
- **#443 spec 照合の復活**（draft）：道具と結果は [EFFECT_SPEC_RULES.md](./docs/design/EFFECT_SPEC_RULES.md)・`npm run audit:spec`。次は色・コスト・系統の突き合わせと、イベント名の対応不足（偽陽性）を減らすこと

### 積んである作業（2026-11-29 ユーザー「やることに積んどこ」）

- **入口の統一**（設計メモ `docs/design/UNIFY_ENTRY_PLAN.md`）：処理順の質問 A1・D1・C2・B1・B2・B3 の答え待ち（C1・C3 は確定規則で決まる）
- **SD20・SD22・SD23 の「回復状態のものだけ疲労」の読み**：実装も同じ読みなら直す（lint の ng で6か所）
- スマホのカード名の重なり（直し方の決定待ち）・効果の解決中に割り込まれたとき元の効果の通知を出し直すか

### 進行中：カード画像をバケットから直接配る（#638）

- クライアントと手順書は PR 済み。**デプロイの前にユーザーが手順 1・2（公開の IAM・キャッシュの付け直し）を実行する**。手順は DEPLOY_CLOUDRUN.md「旧カードの画像」の 3
- 本番で表示とキャッシュの応答ヘッダーを確かめてから、Cloud Run のバケットのマウントと `server/src/index.ts` の画像配信を外す（同じ節の 4。切り戻せるよう別の PR）

### 未着手：「既存の部品の組み合わせで書けるか」を検索で決める道具（2026-11-18 ユーザーと合意）

背景：P13 で調査役が新しい部品を3つ提案し、2つは既存で書けた。どれも「同じ文面の既存カードの書き方を写せば済む」もの。今の索引は kind/type の名前だけで欄（`lentOnly`・`bySelfEffectOnly` など）が載っていない
1. **前例検索**（最優先）：`scripts/find-precedent.ts "効果文の1節"`。効果文を節に分け、数値→`{N}`・カード名/系統/色/キーワードの括弧内→記号に正規化した「型」で索引を作り、同じ型・近い型の既存カードの effects エントリを出す。調査役・データ役は各節に出力を添え、**新しい部品の提案は「前例なし」の節だけ**にする
2. **欄の索引**：types/*.ts から「kind/type ごとの欄名＋行末コメント1行」を書き出す（`npm run fields` → `docs/FIELD_INDEX.md`。CI で古さを検査）
3. **反証の手順**：調査役の新しい部品の候補は、別の役に「既存の部品だけで書いてみる」をさせ、書けなかったものだけをユーザー確認に回す
- PR は「開発の道具」として 1 と 2 を1本、3 は CLAUDE.md の3役の手順に1行

### 弾の取り込み

- 取り込み済み：BS01〜BS25・CP13-01・CP14・X13・プロモ P14・SJ14・EX13・PB15（#799）・SD01〜SD18・プロモ P001〜P084・PX01〜PX19・SJ・P13・配布カード（#657）。構築済みデッキの専用カードと BSC05・EX・X009・BS01-125/141 は `STARTER.json`。**BS20-074 は SD18 のために `STARTER.json` へ先に入れた**
- **ソウルコアは烈火伝（BS31〜）から**。それまでの約束は [SOULCORE.md](./docs/design/SOULCORE.md) §2
- 進め方（BS25 から）：`npx tsx scripts/notation-groups.ts <弾>` で同じ表記を1回で書く単位にまとめ、単位表 → 実装役（同時2体）→ `merge-set.ts <弾>`。以前の進め方は [BS18_PLAN.md](./docs/design/BS18_PLAN.md) §1。3役は [TEST_STRATEGY.md](./docs/design/TEST_STRATEGY.md) §5・§6。**実装役の「❌ 0」は自分で実行し直して確かめる**
- サブ：Mistral の枠（vibe）は月初に戻る。使い方は BS19_PLAN §4。尽きたら Claude のサブ（Sonnet／Haiku）
- 新しい禁止・耐性は [EFFECT_GATE.md](./docs/design/EFFECT_GATE.md) へ。**新しい一般則を設計する前に、主役のカードの batspi.com の公式Q&Aを読む**
- 取り込み時に足すもの：待機状態の改訂の残り（[PENDING_STATE.md](./docs/design/PENDING_STATE.md) §2）、発生源の属性で絞る貫通。『消滅時』を持つカードが来たら、消滅を直前の Lv で解決する段取り6を解釈を確認してから入れる（2026-11-16 見送り）
- データの移行をしたら `npm run coverage:check`

### 絞り込みの付録の統一（2026-11-09 着手）

- [FILTER_UNIFY_APPENDIX.md](./docs/design/FILTER_UNIFY_APPENDIX.md) §12。fix 3本（#412〜#414）と AuraDef bp は済み。**残り**：keywordGrant・effectGrant・immunityGrant を `filter` へ（§3・§4・§6）→ 手札の器（summon from:"hand"・costMod・reductionGrant）を `CardPick` へ（§8・§9）。挙動を変えないことは、移行前後の smoke の ✅ の文言を python で突き合わせて確かめる（macOS の sed は日本語の行も潰す）

### 既知の残り（触るときに読む）

- 見えない経路で情報を運ぶ state の一時フィールド（`payNegateDecision`・`meisaiPaidFor`・`magicRedirectDecision`・`magicSideDecision`・`magicFreeDeclined`・`destroyOrderPick`・`triggerOrderPick`・`summoningFromHand`・`effectFizzled`・`bpMinusSourceBy`、派生の `holdDerivedFor`・`resumeEffectId`・`derivedItems`）は原則3に反する。触るときに action・引数へ移す
- 効果の中の出来事を効果の後に回す一覧は `derivedSettle.ts` の `HELD_EVENTS`。**出来事（fieldEvent）を足したら入れる**（2026-11-22 ユーザー確認。DERIVED_AFTER_EFFECT §11）。戻す待機の `rank` 衝突は既知の限界
- 保留：`returnLastUsedMagicToHand`（26RBS01-X14 だけ）にトラッシュ回収の禁止を効かせるか。プールに無い
- 専用 type の統一は一区切り（[ACTION_UNIFY_PLAN.md](./docs/design/ACTION_UNIFY_PLAN.md) §4）。分かれている理由がルール上の処理の違いかを先に確かめる
- 「〜することで」の確認関門は [COST_MODEL.md](./docs/design/COST_MODEL.md) §10。`if` の器は [IF_UNIFY.md](./docs/design/IF_UNIFY.md) §3・§5
- 必須の `reviveOnDestroy` がコスト不足で不発になったとき、同時破壊グループの消費を戻していない。今のプールでは結果が変わらない（2026-11-09 確認）
- coverage の「一度も適用されていない効果」の【大粉砕】BS15-X06-e2・【呪滅撃】BS14-X02-e2 は宣言だけのキーワード（挙動は別エントリ）
- 期間つき効果：破壊直前の発生源を控える（ユーザー決定 a）が未着手。旧 action 19種は入口として残し、周りを触るときに書き直す（[TIMED_EFFECTS.md](./docs/design/TIMED_EFFECTS.md) §3.2、REFACTOR_PLAN §2.2）
- BS15 の簡略化（card-notes 無し）：X01 Lv2-3 はスピリット状態のブレイヴも破壊候補に含む／016・X02 のコア除去は1体からまとめて取る／004 の Q3469 は未実装／X04 の追加メインステップではプロボケイションの確認を出さない／082 の「好きな順番でデッキの下」は1枚ずつ選ぶ器（2026-09-18 ユーザー確認）

### standard 版エンジンの持ち込み（2026-10-15）— 残したもの

索引は `git -C ~/develop/bs_web_standard show docs/legacy-port:docs/design/LEGACY_PORT.md`。
- **ソウルコアは 2026-12-13 ユーザー決定により、どちらかのデッキに効果文に「ソウルコア」を含むカードがあるときだけ有効**（「[ソウルコア]以外」とだけ書くカードは数えない。`matchSetup.ts` が `decksUseSoulCore` で判定して `createGame` の `options.soulCore` に渡す。`createGame` 既定および既存 smoke は無効のまま）
- **第2メインステップは入口だけ閉じた**（`PhaseManager.ts` の `SECOND_MAIN_STEP = false`）
- 26系カードの smoke 76パートは持ち込んでいない。26系だけの action 16種は `validate:cards` の `STANDARD_POOL_ONLY`
- **standard 側のエンジン修正は自動では入らない**。旧カードにも効く直しは、そのつど持ち込む

### ファイルの分割

- 分割1つごとに [WHERE_TO_ADD.md](./docs/design/WHERE_TO_ADD.md) に行を足す
- 手順：関数名でブロックに分けて移す → 型検査の「名前が見つからない」から import を足す → `tsc --noUnusedLocals` で不要な import を消す → **元の関数本体が1文字も変わらず残っているかをスクリプトで確かめる** → `npm run codemap`・据え置き一覧の更新。罠：import 元が2つに分かれると行が増えて `validate:size` に掛かる
- 「N まで」＝0〜N は軸 `upTo: true`。placeCores の「その数になるまで置く」は `fillTo`。`toTegamoto.upTo`・`lifeCharge.upTo`（数値）は別の意味のまま

### 済んでいること（参照先を消さないこと）

各弾の確定した解釈と器は `BSnn_PLAN.md`（BS12 は §1・§5〜§8、BS13 は §1・§6〜§12）。「支払った」の判定は [COST_MODEL.md](./docs/design/COST_MODEL.md) §8。ブレイヴは [BRAVE.md](./docs/design/BRAVE.md) §9・§12.5。宣言に追加コストが要る効果は [INTERRUPTION_POINTS.md](./docs/design/INTERRUPTION_POINTS.md) パターンE。残課題は [REMAINING_WORK.md](./docs/design/REMAINING_WORK.md)。

## 2. 未決（答えが出たら手順書へ1行移して、ここから消す）

- `coverage:check` の基準（`data/coverage-baseline.json`）が #739 から更新されておらず、未実行が基準より189件多い（BS24 62・BS25 58・CP14 6・プロモ 63）。CI には入っていない。smoke を足して減らすか、基準を今の値で取り直すか
- 対象がいないマジックのボタンはクライアントでは消えない（押すとサーバーが理由つきで拒否する）
- バトル終了時の効果は固定の順番（アタッカー→ブロッカー→BS24-103 の予約→印の破壊→【光芒】）。同時の列にしてターンプレイヤーが選ぶ形は未対応（2026-12-02 ユーザー確認で A を採用、B は別の作業）
- BS24-X07-2・094-2 の「自分のマジックの効果」に、マジックカードのバースト効果を含めるか（今は含めない。Q&A 未確認）





（なし。「破壊されたときは1回」は 2026-09-18 に決着・実装 → TIMING_CHART.md。コスト固定が複数あるときは「使う側が好きな方を選ぶ」（Q3570・Q3597）で、最小値の実装と結果は同じ）

## 3. 決着済み（蒸し返さないこと）

- **再開スタック方式を採る**（ジェネレータ化はしない）。理由は [RESUME_STACK.md](./docs/design/RESUME_STACK.md) §8
- **`allowSuspend` と `pendingReviveConfirms` は消さない。** この2つは「その場で聞く」と
  「恩恵の後に聞く」の使い分けそのもの（RESUME_STACK.md §7）
- **「〜することで」は聞く前に成立しないなら確認を出さない**（2026-10-02 ユーザー決定で、以前の「確認の抑止はやらない」を改めた）。理由はログに出す。COST_MODEL §10
- **破壊待機状態の導入で挙動が変わった既存16枚は、そのまま受け入れる**（2026-09-09 ユーザー合意）。
  多くが強くなる方向だが仕様の帰結。中身は [TIMING_CHART.md](./docs/design/TIMING_CHART.md) §1.5 とテストにある

---

## 4. 間欠的に踏む罠（文書化先が無いのでここに置く）

- **`createGame(seed, …)` の seed は名前だけで、シャッフルは `Math.random()`**（`GameState.ts` の `shuffle`）。
  **デッキの中身に依存するテストは間欠的に落ちる。** 必要なカードは自分で山札の先頭へ置くこと。
  smoke が1〜2件落ちたら、まず**同じコマンドを再実行**して再現するか見る
- **smoke パートが例外で止まると `❌` は0件のまま**（2026-09-28 に踏んだ）。単独で回すときは `grep -c "❌"` に加えて末尾の「合格しました」が出たかも見る
- **`assert` は失敗しても例外を投げず、smoke パートの末尾の成功バナーはそのまま出る。**
  合否は必ず `npx tsx scripts/smoke/partN.ts 2>&1 | grep -c "❌"` が0であることで見ること。
  `tail -3` でバナーを見て「通った」と判断すると、実際の失敗を見落とす（2026-09-12 に実際に踏んだ）
- **再開スタックは `act()` の解決ループでしか消化されない。** 束を積むだけでは `pendingChoice` が立たず、
  呼び出し元からは「何も起きなかった」ように見えて誘発が放置される
