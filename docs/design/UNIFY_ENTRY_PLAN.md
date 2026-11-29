# 入口の一本化 設計メモ（A 使用／B 召喚／C 破棄／D 手札誘発）

調査役が書いた設計メモ。**実装はユーザーが「## 質問」を読んで答えた後**。根拠は docs/design/ENTRY_POINTS.md と、下に書いた file:line（作業ツリー sd24 の時点）。
設計の3原則：①部品の組み合わせ ②ファイルは概念ごと ③情報は action か引数で明示的に渡し、`state` の一時フィールドに書かない。

## 0. 先に結論

| 対象 | 今の呼び出し元 | まとめ方 | 順番が変わる所 | 出せる順 |
| :-- | --: | :-- | --: | :-- |
| A マジック使用 | 本体2本＋入口に寄る効果側5経路 | 「使用を確定して解決する」1関数 `commitMagicUse` | 0（確認1） | 1番目（独立・小） |
| D 手札誘発 kind | 5 kind・8 枚・発火点 4 か所 | 1 kind `freeSummonFromHand`＋`on` と、集める関数1本 | 1 | 2番目（データ移行あり） |
| C 手札破棄ほか | `trashCards.push` 60 か所・7 分類 | 手札の破棄 `discardFromHand`＋バースト領域の `discardBurst`、デッキは既存 `millDeck` | 3 | 3番目（D の後） |
| B 召喚 | 召喚の出口 9 経路・`placeSummonedOnField` 直呼び 5＋直 push 3 | 「場に出す」`placeSummoned`→「召喚を完了する」`finishSummon` の2段 | 4 | 4番目（最大。3 PR に割る） |

## A. マジックの使用

### 今の呼び出し元と差
手札から：`magic/cast.ts` doCastMagic（183行〜）。コストと軽減と余分を払い（`payCost`）、手札（`player.hand.splice`・`consumeHandCostDelta`）か手元から抜き、**327行**で `beginMagicUse`、**331行**で `recordMagicUse`、**340〜368行**で `resolveMagic`→`lastMagicCast`→`finishMagicUseOrDefer`。バトル中は timing を flash に固定して `passFlashPriority`（353行付近）、最後に `state.winner` なら `battle=null`。
効果で：`magic/effectUse.ts` useMagicByEffect（23〜34行）。同じ 5 手を別に書いている。呼び出し元（file:line）：

| 呼び出し元 | 抜く場所 | 払い方 |
| :-- | :-- | :-- |
| actions/moveCards.ts:327（トラッシュから） | `zone.splice` | 先払い（paySources 指定）。未指定は 311 で `beginMagicUse` し `payMagicCostThenResolve`→action `useMagicCard`（inUse:true） |
| actions/tegamoto.ts:68（手札・手元から無償） | 呼ぶ前に抜き済み | `payMagicFreeUseSurcharge`（freeUseSurcharge.ts:29 が待ちのとき `beginMagicUse`） |
| actions/revealAction.ts:214（公開して使う） | 同上 | 同上 |
| uTriggerCounter.ts:50（トリガーカウンター） | `hand.splice`→`beginMagicUse` | `payMagicCostThenResolve`→`useMagicCard`（inUse:true） |
| magic/cast.ts applyProvocationUse（プロボケイション） | `hand.splice` | 同上 |

**ENTRY_POINTS の指摘のとおり、begin→record→resolve→lastMagicCast→finish は2か所に複製**。ただし SD26 の件は直っており、トリガーカウンターは今は `useMagicCard`→`useMagicByEffect` を通る。残る危険は「順序を変えるとき両方」と、`beginMagicUse` を呼び出し元が自前で呼ぶこと（inUse の3か所）。
入口を通らない（正しい）もの：デッキ破棄で発揮（zones/mill.ts:521・actions/mill.ts:84 は `resolveMagicEffects` 直）、バースト（keywords/burst.ts:184）、マジックミラー（magic/resolve.ts:281 は `resolveMagic` 直）。いずれも「使用ではない／コピー」なので入口に載せない（質問 A1）。
未使用 import：actions/tegamoto.ts の `recordMagicUse`・`resolveMagic`、actions/trashRecover.ts の `resolveMagic`（同時に掃除してよい）。

差（呼び出し側に残す）：使用の検証（validateCastMagic／effectMagicUseDenial）、コストの払い方、手札からの抜き方、対象 `usableMagicTarget`、バトル中の flash 固定と `passFlashPriority`、`winner` 後始末。

### まとめた後の形
新ファイル `server/src/logic/magic/use.ts`（概念＝「使用の確定」。`inUse.ts` は印、`cast.ts` は手札の入口、`effectUse.ts` は効果の入口のまま）。

```
interface MagicUseCommit {
    pid: PlayerId; cardId: string
    timing: "main" | "flash" | "triggerCounter"
    targetInstanceId?: string        // 手札の使用だけが持つ。lastMagicCast に載る
    paidCost: boolean
    usedVia?: "majutsu"
    inUse?: boolean                  // 支払い待ちの間から使用中に置いてある（true なら begin しない）
    keishoExcluded?: string[]        // 《継召》で除外した札。省略は []（keishoExcludedCardIds を明示的に運ぶ）
}
export function commitMagicUse(state, c: MagicUseCommit): void
```
中身は今の useMagicByEffect と同じ順：`!inUse なら beginMagicUse`→`recordMagicUse`→`keishoExcludedCardIds = c.keishoExcluded ?? []`→`resolveMagic`→`lastMagicCast`（解決中に書き換わっていなければ）→`finishMagicUseOrDefer`。timing の `triggerCounter→flash` 変換もここ1か所。
- doCastMagic は 327〜368 を `commitMagicUse` の呼び出しに置き換える（コスト・抜き・log は前、`passFlashPriority`・`winner` は後ろに残す）。
- useMagicByEffect は `commitMagicUse` を呼ぶだけの薄い関数にし、`useMagicCardHandler` も同じ。
- `keishoExcludedCardIds` の書き込みは cast.ts:279・287（コスト軽減の時点）にも残る。287 から resolveMagic までの間に誰も読み書きしないことは grep で確認済み（読む所は summon.ts:188・soulCore.ts:50・EffectModules.ts:1016/1019・triggers.ts:470・revealAction.ts:396・control.ts:234 で、いずれも解決中）。`keishoExcluded` 引数で cast.ts 側の値を渡せば二重に代入しない。

### 変わりうるカード・smoke
挙動は変わらない設計（順序は今の effectUse と同じで、doCastMagic とは `recordMagicUse` が log の後ろにあるだけの差）。確かめる part：`grep -l "トリガーカウンター"` → part1124・part1131・sd27red、余分 `grep -l 余分` 16 本（part188・242・330・479・59・590・593・594 ほか）、`lastMagicCast`／マジックミラー part148、再発揮 7 本（part138・192・445・5・621・653・714）、無効化 23 本（part128・121・138・149・156・185・195・236 ほか）、使用中 part781・947・1108。手札からの通常使用は part1 など 339 本が間接的に通る。

## D. 手札から誘発する kind

### 今
5 kind・**8 枚**（JSON で確認）：

| kind | カード | 発火点 | 確認の出し方 |
| :-- | :-- | :-- | :-- |
| …OnLifeDamaged | BS08-038・BS09-035・BS12-056 | removal.ts:924 tryHandFreeSummonOnLifeDamaged（手札を走査） | `handFreeSummon` 待ち（先頭1枚だけで `return`） |
| …OnDiscardedByOpponent | BS09-025・BS14-040 | removal.ts:883 tryFreeSummonOnHandDiscard（破棄の直後に呼ぶ） | `trashFreeSummon` 待ち（トラッシュから召喚） |
| …OnOwnNexusDeployed | BS14-060 | fieldEventTriggers.ts:838 tryHandFreeSummonOnOwnNexusDeployed（走査） | `handFreeSummon` 待ち（先頭1枚だけで `return`） |
| …OnOwnSpiritDestroyed | BS20-X04 | removal.ts:403〜425（待機の列に項目を足す） | 列の項目→`resolveHandFreeSummon` |
| …OnOwnUltimateSummoned | SD28-X02 | removal.ts:988 ultimateSummonedHandItems（列の項目） | 列の項目→`resolveHandFreeSummon` |

重複：`canPayFreeSummonSurcharge`＋「召喚しますか」確認＋`summonFreeFromHandIndex` の組が removal.ts（924〜960・resolveHandFreeSummon）と fieldEventTriggers.ts に3回書いてある。`zoneSpiritEffectsDisabled` の除外も5か所。

### まとめた後の形
新 kind 1本 `freeSummonFromHand`（`effectDefTrigger.ts`）。
```
{ id; kind: "freeSummonFromHand"; levels: null
  on: "lifeDamaged" | "discardedByOpponent" | "ownNexusDeployed" | "ownSpiritDestroyed" | "ownUltimateSummoned"
  phaseTurn?; condition?        // on:"lifeDamaged" だけ
  filter?; byOpponent?: true    // on:"ownSpiritDestroyed" だけ
}
```
- 型は `on` ごとの判別共用体にして、使えない欄を型で禁じる（`validate:cards` の未知軸検査にも載る）。
- 新ファイル `server/src/logic/handFreeSummon.ts`（概念＝手札のカード自身が持つ無償召喚）：`collectHandFreeSummons(state, pid, event: HandSummonEvent): CollectedTrigger[]`。`HandSummonEvent` は出来事を引数で運ぶ（`{on:"ownSpiritDestroyed", destroyed: inst, byOpponent}`、`{on:"discardedByOpponent", cardId}` など）。項目は「手札の1枚につき1項目」で、`zoneSpiritEffectsDisabled`・条件・`canPayFreeSummonSurcharge` はここ1か所。解決 `resolveHandFreeSummon` と確認 `applyHandFreeSummon` もここへ移す。
- 発火点（removal.ts と fieldEventTriggers.ts の4か所）は `collectHandFreeSummons` を呼び、既存の列（`resolveInOrder`／extraItems）へ積むだけ。ライフとネクサスは今「手札を走査して先頭1枚だけ」なので、列に載せる形に揃うと**2枚あれば両方が確認対象になる**（質問 D1）。
- `noteCoverage(effect, "freeSummonFromHand")`（kind 名と一致させる：scripts/coverage-effects.ts:161 が食い違いで落とす）。
- 破棄由来（discardedByOpponent）の確認は今 `trashFreeSummon`（トラッシュ側）で、他4つは `handFreeSummon`（手札側）。破棄の瞬間は既にトラッシュにあるので、`HandSummonEvent` に `zone:"trash"` を持たせ、確認の待ちは `handFreeSummon` に統合せず2種のまま（`PendingChoice` の形を変えない＝クライアントを触らない）。統合は別作業。

### データ移行・検査への影響
- カード JSON：8 枚の効果 1 件ずつ（BS08.json・BS09.json 3枚・BS12.json・BS14.json 2枚・BS20.json・SD28.json）。`kind` と `on` に書き換え、他の欄はそのまま。機械的（Haiku 向き）。
- `data/coverage-baseline.json` は効果 id（`BS09-025-e?`）キーなので**kind 名変更では変わらない**。`data/fieldevent-fire-baseline.json` も該当なし（fieldEvent kind ではない）。
- scripts/smoke/part190（fireAll.ts）は kind 名を直接読まない（確認待ちには先頭の選択肢で自動応答）。part197 は `fieldEvent` だけを走査するので影響なし。ただし**`coverage:check` を移行の前後で回す**（CLAUDE.md の規定）。
- 文字列で kind 名を持つ所：scripts/validate-cards.ts:93・98・105（既知 kind の一覧）、scripts/check-effect-semantics.ts:264・288・300（BS09-025・BS12-056・BS14-060 の除外理由の文面）、smoke part152・185・187・236・318 の `findByEffect`（`kind` 比較を `kind + on` に直す。part152:126・146・181・204 ほか）、docs/design の BS09_PLAN・BS20_SURVEY_white・SD28_IMPL（履歴なので直さない）。
- 型の置き場：`effectDefTrigger.ts`（kind を5→1にするので縮む）。`npm run codemap` を回す。

### 変わりうるカード・smoke
BS08-038・BS09-025・BS09-035・BS12-056・BS14-040・BS14-060・BS20-X04・SD28-X02 の8枚。part152・185・187・236・318 と、BS20-X04 の part373・423・787、SD28-X02 の part1130・1132・sd28green。

## C. 手札の破棄・トラッシュへ置く

### 分類（`trashCards.push` 60 か所）

| 分類 | か所 | 内訳（file:line） |
| :-- | --: | :-- |
| ① 手札から破棄（効果） | 約15 | actions/drawDiscard.ts:109（手元）・193・214・227・260・307・358・400、actions/mill.ts:108・134、actions/moveCards.ts:199・759、actions/control.ts:589、EffectModules.ts:335、revivePickMany.ts:65 |
| ② 手札から破棄（コスト・使用に伴う） | 約11 | GameEngine.ts:698・706・1068・1572・1680・1695・1717・1735、revive.ts:1008（手元）・1039・1049、handBurstEffect.ts:37 |
| ③ デッキから破棄 | 約6 | zones/mill.ts:203・520、uTrigger.ts:40、revive.ts:1063・1123、EffectModules.ts:590 |
| ④ 公開領域・めくったカードの行き先 | 8 | actions/revealAction.ts:96・138・148・167・172・182・330・333 |
| ⑤ 場から離れた札 | 9 | removal.ts:753・758・1358・1588、brave.ts:215・480、braveConditionGate.ts:104、zones/fieldMagic.ts:15、EffectModules.ts:613、zones/underCards.ts:12 |
| ⑥ バースト領域から | 8 | burstNegate.ts:65、keywords/burst.ts:35・113・525、drawDiscard.ts:96、control.ts:400、revive.ts:1148・1272 |
| ⑦ 使用後のマジック | 1 | magic/inUse.ts:35（`finishMagicUse`。A の出口で、触らない） |

既に入口があるもの：トラッシュから取る側は zones/trash.ts:19 `takeFromTrash`。デッキ破棄は zones/mill.ts `millDeck`（`millAllowed`・無効化・粉砕強化）だが③の uTrigger・revive・EffectModules は迂回している。①の**効果の手札破棄は drawDiscard.ts の `discardHand` の中だけ**が耐性・`canDiscardHand`・`recordMoved`・`tryFreeSummonOnHandDiscard` を揃えており、同じファイル内で 7 回複製、他ファイル（mill.ts・moveCards.ts・control.ts・EffectModules.ts・revivePickMany.ts）は自前で一部しか掛けない（revivePickMany は `canDiscardHand` だけで recordMoved も無い）。

### まとめた後の形
①②：新ファイル `server/src/logic/zones/discard.ts`（zones/trash.ts の対。概念＝手札の破棄）。
```
type DiscardCause =
  | { kind: "effect"; sourcePid: PlayerId; sourceType?: CardType }   // 効果による（耐性と「破棄されたとき」が掛かる）
  | { kind: "cost" }                                                 // コストとして自分で払う
export function discardFromHand(state, pid, handIndices: number[], cause: DiscardCause): string[]
```
中身：効果なら `handImmuneFor`（相手の効果のみ）→ `canDiscardHand` →（hand.splice→trashCards.push を1か所）→ `recordMoved`（質問 C1）→（効果かつ相手のスピリット効果なら）D の `collectHandFreeSummons({on:"discardedByOpponent"})`。返り値は破棄できた cardId（呼び出し側のログと「その後」用）。選ぶ・確認・ログ文は呼び出し側に残す（誰が選ぶかは効果ごとに違う）。
- drawDiscard.ts の7回複製は `discardFromHand` に置き換え、①の他ファイルも同様。②はコストの経路（`cause:"cost"`）。コストの手札破棄 AI（GameEngine.ts:1680〜1735 の「決定的簡略化」）は選び方だけ残す。
- ③：uTrigger.ts:40・revive.ts:1063/1123・EffectModules.ts:590 を `millDeck` の入口へ寄せるかは、コストか効果かで `millAllowed`（`noDeckMill`・`millCap`）の掛かり方が違う。`millDeck` に `cause`（cost／effect）を足す形で寄せる（質問 C3）。
- ⑤：新関数は作らず、既存 `removeFromField` の出口（removal.ts:753 の bunshin・token・下のカード・BP0 の行き先の分岐）を `settleLeftFieldCard(state,pid,inst,dest)` に1本化し、753・1588 の `bunshinOf` 分岐の複製をなくす。brave.ts・braveConditionGate・fieldMagic・underCards・EffectModules:613 は分岐が単純で抜けるものが無いので触らない。
- ⑥：新ファイル `server/src/logic/zones/burstZone.ts` に `discardBurst(state, pid)`（`burst=null`＋`burstSet=false`＋push を1か所。`burstSet = false` は現在 9 か所）。
- ④：revealAction.ts 内部の関数にまとめるだけ（公開ゾーンの破棄はデッキ破棄ではない＝Q256。2026-11-29）。入口は作らない。
- 再発防止の機械検査：`trashCards.push` は zones/ と許可リストの外で増えたら落ちる検査を `scripts/` に足す（`validate:size` と同じ形。許可リストは①〜⑥の入口ファイルと⑤の4か所）。

### 変わりうるカード・smoke
手札破棄の効果を持つカード全般（`手札を破棄` を含む part が 29 本：part1・118・122・157・159・2・214・217・236・278・295・290・300・315 ほか）。「破棄されたとき」BS09-025・BS14-040（part187・236）。`handImmuneForPid`（BS12-067 月光集める塔）の part（`grep -l handImmuneFor`）。コスト破棄は「破棄」コストを持つ起動・召喚の part。`trashCards` を検査する part は 356 本あるが、積み順が変わらなければ影響しない。

## B. 召喚

### 出口の一覧（今）
手順は2系統ある。

| 系統 | 経路（file:line） | 順番 |
| :-- | :-- | :-- |
| 手札から（プレイヤー操作） | GameEngine.ts doSummon（550〜770）／doBattleSwapSummon（450〜506）／finishResshinsokuSummon（942〜968） | **コスト→`resolveTensho`（場に出す前）→`placeSummonedSpirit`（維持コア・ソウルコア・`placeSummonedOnField`／`attachBrave`・`delete summoningInstanceId`・log・emitEvent "summon"・`flushPendingTenshoEvent`）→`fireSummonSequence`**。転召で中断したら `placeSummon` フレームで再開（choice.ts:902）。※ swap は場に出してから `resolveTensho`（485行付近）で例外 |
| 効果で | summon.ts summonFreeFromHandIndex（345〜417）／summonFreeFromTrashIndex（429〜500）、actions/revealAction.ts:259（めくって召喚）、actions/summonRepeat.ts:80（複数）、actions/control.ts:458（バースト召喚）、revive.ts:568・652（【不死】・デッキ破棄の無償召喚。`field.spirits.push` で直接） | **コスト→`placeSummonedOnField`／`attachBrave`→log→`resolveTensho`→`fireSummonSequence`**。転召で中断したら `summonSequence` フレームで再開。`summoningInstanceId`・emitEvent は無し |

`placeSummonedOnField` 直呼び：summon.ts:386・479、revealAction.ts:259、summonRepeat.ts:80、control.ts:458（＋GameEngine.ts:534 は `placeSummonedSpirit` の中）。アルティメットの置き場判定を飛ばして `field.spirits.push` するのは revive.ts:568・652 と swap（GameEngine.ts:482 付近）の3か所。`braveHost`→`attachBrave` or `placeSummonedOnField` の二択は summon.ts:386・479、revealAction.ts:259、control.ts:458、GameEngine.ts:534 の5か所に複製。
召喚中の一時フィールド：`state.summoningInstanceId`（転召の保留）・`summoningFromHand`・`summoningPaid`・`summoningBySoku`。書く側 GameEngine.ts:750〜758・957〜958、summon.ts:372・373・474、読む側 summon.ts:186〜191・218〜221 と tensho.ts:193。→ **原則3に反する**（書いてから後で読む）。

### まとめた後の形（2段・3つの PR）
新ファイル `server/src/logic/summonFinish.ts`（概念＝召喚の後処理）：
1. `placeSummoned(state, pid, inst, how: { braveHostId?: string; maintainCores?: number; placeSoul?: true })`：維持コアの確定・`attachBrave`／`placeSummonedOnField` の二択を1か所に（上の5か所を置換）。`summonPlacement.ts` はこれに吸収するか、このファイルの内部に降ろす。
2. `finishSummon(state, pid, inst, origin: SummonOrigin)`：転召→（転召の中断）→「召喚されたとき」の保留発火→`summonSequence`。
```
interface SummonOrigin {
    from: "hand" | "trash" | "revealed" | "burst" | "fushi" | "mill"
    paid: boolean; bySoku?: true; byFushi?: true; byBurst?: true
    skipTensho?: true; skipOnSummon?: true   // 既存の指定をそのまま運ぶ
    tenshoBeforePlace?: true                  // 質問 B1 の答えで決まる
}
```
`SummonOrigin` は action（フレーム `summonSequence`／`placeSummon`）に載せて中断・再開をまたぐ。`summoningFromHand`／`summoningPaid`／`summoningBySoku` は `fireSummonSequence` の引数（summon.ts:186〜191 が読む `SummonTail`）に変えて消す。`summoningInstanceId` は「転召の最中に場に出ていない」を表すので、`tenshoBeforePlace` を持つ経路だけで `finishSummon` の内部変数にする。
- doSummon 系は `placeSummonedSpirit` を `placeSummoned`＋`finishSummon` に分解して呼ぶ。効果系は各経路で `placeSummoned`→log→`finishSummon` を呼ぶだけ。
- `startSummonBatch`／`flushSummonBatch`（summon.ts:103〜）は `fireSummonSequence` の中で効くので、`finishSummon` が最後に `fireSummonSequence` を呼ぶ限り変更不要。

### PR の割り方（B）
- B1（挙動不変）：`placeSummoned` の導入と二択の複製除去、`field.spirits.push` の3か所（revive.ts:568・652、swap）を `placeSummonedOnField` に。
- B2（質問 B1・B2・B3 の答え次第）：`finishSummon` の導入で転召の位置・emitEvent・`noSummonEffects` の扱いを揃える。
- B3（挙動不変）：一時フィールド4つを引数に置換。

### 変わりうるカード・smoke
転召持ち 65 枚（keyword tensho）が最大の影響。`ownTensho` を読む part1021・144・146・145・179・200・596、転召の中断 part175・179・221・222、【不死】36 本、【烈神速】part351・440・491・490・597・604・663・697、入れ替え 14 本、バースト召喚 66 本、「召喚されたとき」34 本（part197・200・215・283 ほか）、めくって召喚・複数召喚 part113・144・543、`fireSummonSequence`／`summonBatch` の part215・283・286・300・452・914、`doSummon`／`summonFree…` の part179・215・283・293・324・396・860、転召の言及 79 本。

## 質問（処理順が変わる）
「今は／まとめるとこう／影響」の形。**答えを待たずに決めない**。

### A
- **A1. マジックミラーの再現を入口に載せるか**：今は `resolveMagic` 直呼び（magic/resolve.ts:281）。使用回数（`magicUsedThisTurn`）・`lastMagicUsed`・`magicIdsUsedThisTurn` を記録せず、使用中の印も付けない（コピーなので手札にもトラッシュにも動かない）。→ **載せない（現状維持）**なら、記録の読み手（`oncePerTurnAll`＝RuleValidator.ts:660、fieldEventTriggers.ts:520 の `opponentMagicUsedAtLeast`、`returnLastUsedMagicToHand`）はミラーの再現を数えないまま。→ 載せるなら「再現も使用1回に数える」に変わる。影響：BS08-080 マジックミラー、上の3つの読み手を持つカード。**聞くこと：ミラーの再現は使用回数に数えるか**。

### D
- **D1. 手札誘発が2枚以上あるとき**：今は `tryHandFreeSummonOnLifeDamaged`（removal.ts:924）と `tryHandFreeSummonOnOwnNexusDeployed`（fieldEventTriggers.ts:838）が手札を前から走査し、**最初の1枚で確認を出して `return`**（残りは確認されない）。破壊時・アルティメット召喚時は1枚ずつ列に並ぶ（ターンプレイヤーが順を決める）。→ まとめるとライフ・ネクサスも「1枚につき1項目の列」になり、**2枚とも確認対象**になる。影響：同じ出来事で手札に2枚以上（BS08-038・BS09-035・BS12-056 の組み合わせ、BS14-060 の2枚）。**聞くこと：2枚あれば両方出せる（列に並べる）でよいか**。

### C
- **C1. コストで破棄した手札を `recordMoved` に載せるか**：今は GameEngine.ts の②（698・706・1068・1572・1680〜1735）・revive.ts:1039・1049 で `recordMoved` を呼ばない（「直前に移動したカード」を読む効果から見えない）。効果の破棄（drawDiscard.ts）は載せる。→ 入口にまとめると `cause:"cost"` でも載せるか載せないかを1か所で決める。**聞くこと：コストの破棄は「直前に移動したカード」に入れるか**。影響：`lastMovedOf` を読む効果（実装役が読み手を一覧にする）。
- **C2. 複数枚を一度に破棄したときの「破棄されたとき」**：今は `tryFreeSummonOnHandDiscard`（removal.ts:883）が `state.pendingChoice` が立っていると即 `return false`。実対戦で1枚目が確認待ちを立てると、**同時に破棄された2枚目以降の確認は出ない**（非対話では全部召喚する）。→ 入口にまとめるなら「破棄した全員を1本の列に積む」（D の `collectHandFreeSummons` が列を返すので自然に揃う）。影響：BS09-025 忍者サルトベ・BS14-040 勇機リュードロイドを2枚以上同時に（`count:"all"`・複数枚・ランダム複数破棄で）。**聞くこと：同時に破棄された2枚とも確認してよいか**。
- **C3. コストでのデッキ破棄を `millDeck` に寄せるとき**：revive.ts:1123（`millSelfCount`）は `millAllowed`（noDeckMill・millCap）で枚数を絞るが、revive.ts:1063・EffectModules.ts:590・uTrigger.ts:40 は `millAllowed` を通らない。→ 寄せるなら「コスト／効果／ルール」の `cause` ごとに `millAllowed` を掛けるかを決める。**聞くこと：uTrigger.ts:40（【トリガーカウンター】のヒット時に相手のデッキを破棄する処理）は「効果によるデッキ破棄」として `noDeckMill`（BS13-034 ミノガメンなど）に止められるか**。今は止まらない。

### B
- **B1. 効果による召喚の【転召】の位置**：今は手札からの通常召喚が「コスト→**転召**→維持コアを置く→場に出る→召喚時」（RESUME_STACK §6。2026-08-13 ユーザー確認）、効果召喚は「コスト→**場に出る**→転召→召喚時」。差は、転召の最中に召喚するスピリットが場に出ているか（転召の対象選択で中断したとき盤面にいる／『転召したとき』の保留が無く即発火／維持コアをリザーブから先に引いた状態）。候補の列挙は `tenshoCandidates(…, spirit.instanceId)` が自分を除くので候補は変わらない。→ まとめると効果召喚も「転召→場に出る」に揃う（`tenshoBeforePlace`）。影響：転召持ち 65 枚のうち効果で召喚されうるもの（実装役が `summon` 系 action の対象で絞る）、BS08-009 関将龍皇ドラグロンなど『転召したとき』を持つ6枚。**聞くこと：効果召喚の転召も「場に出す前」に揃えるか**。
- **B2. 効果召喚で「召喚した」通知（emitEvent "summon"）を出すか**：今は手札の通常召喚（GameEngine.ts:487・538）だけ。効果召喚は出さない。→ まとめると出る。処理順への影響は無く、クライアントの演出・通知だけが増える。**聞くこと：効果召喚にも通知を出してよいか**（連続して画面が揺れる懸念があり、UI の原則「画面が揺れない」に当たるので確認）。
- **B3. `noSummonEffects` の範囲**：revealAction.ts:268 付近は `noSummonEffects`（BS08-X29・BS11-007・X011・BS16-044）で **`fireSummonSequence` 自体を呼ばず**「『召喚時』効果は発揮されない」とログに出す。するとほかのカードの「召喚されたとき」の誘発も出ない。一方 `skipOnSummon`（49 枚）は召喚された本体の召喚時だけ止め、ほかの「召喚されたとき」は出す（summon.ts:407。2026-11-08 ユーザー確認）。`asIfDone`（BS05-069）は `fireSummonTrigger` だけで fieldEvent を出さない（revealAction.ts:285〜289）。→ `SummonOrigin` に載せるなら `noSummonEffects`／`asIfDone` も `skipOnSummon` と同じ規則（本体だけ止める）に揃うか、現状の例外を残すかを決める。**聞くこと：`noSummonEffects` の4枚と `asIfDone` の1枚（BS05-069）も「自分の召喚時だけ止めて、ほかのカードの『召喚されたとき』は出す」に揃えてよいか**。
- **B4（質問ではない）. 維持コアを引く時点**：今は手札召喚が「場に出す時点」（`reserveDelta`）、効果召喚は「生成の前」。B1 で転召を前に寄せたときに限り、転召で中断した間のリザーブが違う（転召で置かれたコアの行き先がボイド・トラッシュなので結果は変わらないと読んでいる）。B1 の答えの後で実装役が具体的な盤面で確かめる。

## 作業の分け方（PR）

| 順 | PR | 内容 | 前提 |
| --: | :-- | :-- | :-- |
| 1 | A | `commitMagicUse` 導入・2か所の置換・未使用 import 掃除 | A1 の答え |
| 2 | D | kind 5→1 の型・`handFreeSummon.ts`・JSON 8 枚・検査文字列・smoke の `findByEffect` | D1 の答え。**A と独立**（ファイルが重ならない） |
| 3 | C | `zones/discard.ts`・`zones/burstZone.ts`・`settleLeftFieldCard`・`trashCards.push` の許可リスト検査 | C1・C2・C3 の答え。**D の後**（`discardedByOpponent` が D の関数を呼ぶ） |
| 4 | B1〜B3 | 召喚の2段化（3 PR） | B1〜B3 の答え。**C と独立**だが `summon.ts`・`GameEngine.ts` を触るので A〜C が main に入ってから |

PR ごとに CLAUDE.md の定型検証と `coverage:check`（D は必須）、`npm run codemap`、`validate:size`。挙動を変える PR（C2・B1〜B3）は「変えた条件を読む場所」の表と「戻すと落ちるか」を本文に書く。
