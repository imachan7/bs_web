# CB02・CB03（デジモン、81枚）足りない部品の設計案

`docs/design/CB02_PLAN.md` から抽出した、既存部品の組み合わせ（`pay`・`if`・`sequence`・既存欄）だけでは書けない部品を 1 つずつまとめる。
型やファイルの置き場所は既存の器（`shared/keywords.ts`・`server/src/types/`・`server/src/logic/`）に揃える。

## 目次

| 番号 | 部品名 | 使うカード | 規模 |
|---|---|---|---|
| `FC2-1a` | 【進化】【超進化】のキーワード登録・`ownKeywordResolved` 発火・【超進化】後の残り同時誘発スキップ | 【進化】【超進化】持ち 36 枚＋`CB02-062`・`064`（計 38 枚） | 小 |
| `FC2-1b` | 【進化】【超進化】発揮直前の割り込みトリガー（手札に戻す前のコア除去） | `CB02-057`（1 枚） | 中 |
| `FC2-1c` | 【超進化】時の合体ブレイヴ直接追従合体＋回復 | `CB03-CP01`（1 枚） | 中 |
| `FC2-3` | 手札にあるカード自身の無色扱い継続効果 | `CB02-053`・`056`・`057`（3 枚） | 小 |
| `FC2-4` | `blockCost` にスピリット限定コア→トラッシュ種別（`spiritCoreToTrash`）を追加 | `CB02-018`・`019`（2 枚） | 小 |
| `FC2-5a` | `reviveOnDestroy.cost` に両陣営スピリット 1 体疲労（`exhaustAnyOne`）を追加 | `CB02-025`（1 枚） | 小 |
| `FC2-5b` | `reviveOnDestroy.cost` にライフから離れるスピリットへの任意数配分（`ownLifeAnyToLeaving`）を追加 | `CB02-X06`（1 枚） | 中 |
| `FC2-6a` | `return`（`to: "hand"`）に条件別 1 体ずつ選ぶ `eachFilter` を追加 | `CB02-034`（1 枚） | 小 |
| `FC2-6b` | `TargetFilter` にコア数最大（`highestCores`）を追加 | `CB02-036`（1 枚） | 小 |
| `FC2-6c` | `TargetFilter` にブレイヴコスト無視の自身コスト以下（`maxCostAsSelfIgnoringBraves`）を追加 | `CB02-052`（1 枚） | 小 |
| `FC2-7` | `bpMinus` に固定回数繰り返し（`repeatCount`）を追加 | `CB02-043`（1 枚） | 小 |
| `FC2-8a` | `globalConstraint` `noFreeSummonByEffect` に相手限定（`opponentOnly`）を追加 | `CB02-044`（1 枚） | 小 |
| `FC2-8b` | `magicRestriction` `banAll`（`CB01_PARTS.md` `FC1-5c`）を両陣営・【アクセル】単独禁止へ拡張 | `CB02-046`・`051`（2 枚） | 小 |
| `FC2-8c` | `globalConstraint` `destroyedByOwnEffectSuppressed` に発生源の系統絞り込み（`sourceFilter`）を追加 | `CB02-X08`（1 枚） | 小 |
| `FC2-9` | `onMilledFromDeck` に破棄途中即時停止＋トラッシュ行き前置換回収を追加 | `CB02-069`（1 枚） | 中 |
| `FC2-10` | `lifeCrush` に上限任意指定（`upTo: true`）を追加 | `CB02-XX01`（1 枚） | 小 |

※ 初期案の `FC2-2`（`CB02-016-2`）は既存の `fieldEvent`（`ownSpiritDestroyed`＋`byOpponentEffectOnly: true`＋`alsoOnVanishByOpponent: true`＋`alsoOnReturnByOpponent: true`）で、`FC2-12`（`CB02-058-2`）は既存の `moveCards`（`side: "opponent"`＋`chooserIsTarget: true`＋`from: "hand"`＋`dest: "summon"`＋`pay: "cost"`＋`optional: true`＋`skipOnSummon: true`）でそのまま書けるため除外した。
※ 他セットとの重なり：`FC2-5a`・`FC2-5b` は `docs/design/BSC31_PARTS.md` の `F31-8`・`F31-10` と同じ `reviveOnDestroy` 系の拡張、`FC2-8b` は `docs/design/CB01_PARTS.md` の `FC1-5c`（まとめ用ブランチ実装済み）の直接拡張であり、`BSC31_PARTS.md` の `F31-12`（`opponentCantUseHandCards`）とは別軸（手札のカード全般禁止 vs マジック／【アクセル】限定禁止）で並立する。

## FC2-1a 【進化】【超進化】のキーワード登録・`ownKeywordResolved` 発火・【超進化】後の残り同時誘発スキップ

使うカード：【進化】【超進化】持ち全 36 枚（`CB02-001`〜`006`・`010`〜`014`・`020`〜`024`・`027`〜`030`・`037`〜`042`・`044`〜`048`・`053`〜`056`・`CB03-CP01`）＋`CB02-062`・`064`（計 38 枚）。

### 決まり
- 【進化】【超進化】本体は専用の kind/action を作らず、既存の `pay`（`cost: { type: "return", to: "hand", target: "self" }`, `then: { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { ... }, summonedBy: "shinka" | "choshinka" }`）とキーワードのラベル（`keyword: "shinka" | "choshinka"`）の組み合わせで書く。
- 待機状態・コア移動・自己選択不可・バトル継続（Q1120・Q1121・Q1123・Q1125・Q1126・Q12926）は現行の `bounce.ts`・`payCost.ts`・`removal.ts`・`GameEngine.ts` でそのまま決まりどおり動く。
- 一方、Q1124「はい、その通りです。【超進化】を先に解決したら、同時に発揮する他の効果は解決できません。」について、現行の `triggers.ts:601` の `skip` が呼ぶ `levelStillMet`（`levelRecheck.ts:17-19`）は場にいない発生源に対して `true` を返すため、【超進化】解決後に `flushBounces` で手札へ戻ったスピリットの残り `onAttack`／`onBlock` 効果がスキップされずに発揮してしまう。
- `CB02-062-2`（「自分のスピリットが【超進化】したとき」）と `CB02-064-1`（「自分の紫のスピリットが【進化】したとき」）は `fieldEvent` の `ownKeywordResolved` で書く。現行の `isResolvedKeyword`（`keywords/keywordResolved.ts:23-25`）は `"friend" | "zoushoku" | "hogeki"` のみであり、`step` 誘発（【進化】）は `wrapKeywordResolution` を通っていない。

### 既存の組み合わせで書けない理由
1. `shared/keywords.ts` の `KEYWORD_REGISTRY` に `"shinka"`・`"choshinka"` が未登録のため、`keyword` ラベルが書けない。
2. `levelStillMet` が場離れした発生源を見直さないため、同一スピリットが持つ【超進化】と他の『アタック時』効果を【超進化】先解決したときに Q1124 が守れない。
3. `ownKeywordResolved` が `"shinka"`・`"choshinka"` および `step` 誘発（【進化】）から発火しないため、`CB02-062-2`・`064-1` が反応しない。

### 足す形
1. `shared/keywords.ts` の `KEYWORD_REGISTRY` に 2 行追加：
```ts
shinka:    { label: "進化",   labeled: true, grant: "labelOnly" },
choshinka: { label: "超進化", labeled: true, grant: "labelOnly" },
```
2. `server/src/logic/keywords/keywordResolved.ts` の `isResolvedKeyword` に `"shinka" | "choshinka"` を追加し、`pay` 成立時（`then` の召喚完了後）に `ownKeywordResolved` を発火させる。`step` 誘発（`stepTriggers.ts`）にも `effect.keyword` があるとき `wrapKeywordResolution` を掛ける。
3. `server/src/logic/triggers.ts`（`collect` の `skip` と `entryFrame`）で、同一発生源の `onAttack`／`onBlock` 残フレームが「発生源がすでに場を離れた（または `return` 待機に入った）」ときにスキップする判定を足す（`onDestroy`・`onVanish` など場離れ前提のトリガーには掛けない）。

### 変える場所
- `shared/keywords.ts`：`"shinka"`・`"choshinka"` を `KEYWORD_REGISTRY` に追加
- `server/src/logic/keywords/keywordResolved.ts`：`isResolvedKeyword` へ `"shinka" | "choshinka"` を追加（コスト未払い・不発時は発火しない）
- `server/src/logic/stepTriggers.ts`：`effect.keyword` 付き `step` エントリの解決を `wrapKeywordResolution` で包む
- `server/src/logic/triggers.ts`・`server/src/logic/choice.ts`：`onAttack`／`onBlock` の残りフレーム解決前に発生源がまだ場にいるかを確認し、離れていればスキップする

### テスト
- 動く：`CB02-001`【進化】で `CB02-022` を召喚すると `summonedBy: "shinka"` が付き、`022-1` が発揮する（待機中の `001` はまだ手札にないため手札 0 枚ならドロー不可）／`CB02-062`・`064` がそれぞれ【超進化】・紫の【進化】成立後に発火する／`CB02-003` で【超進化】を先に解決すると同カードの `003-2`（1 ドロー）が解決されない（Q1124）
- 動かない：他の『アタック時』効果を先に解決してから【超進化】すれば両方解決する（Q1124）／【進化】を断るか手札に対象が無く不発なら `CB02-064-1` は発火しない／`CB02-062` は【進化】では発火しない

### 確かめたいこと
- 【進化】【超進化】の待機中スピリットのコアをすべて召喚先へ移動してコア 0 個になった場合（Q1120・Q1123）、現行 `removal.ts:255-256` は `return` 待機を維持して手札へ戻すが、「消滅したとき」の誘発（`anySpiritVanished` 等）を同時に起こすべきかどうか。Q1120・Q1123 原文は「消滅します。ただし、手札に戻す待機状態のスピリットが消滅した場合は、効果で参照でき、消滅に関しない他のカードの効果で対象にできなくなりますが、手札に戻ります。」としており、「消滅」イベントを発火させた上で手札へ戻す仕様にするか確認したい。
- Q1124 の「同時に発揮する他の効果は解決できません」は、発生源のスピリット自身が持つ他の『アタック時』効果だけでなく、同じアタック宣言で同時待機した自他ネクサス等の `fieldEvent`（`anySpiritAttacked`）は残る（発生源が場にいるため）前提でよいか。

## FC2-1b 【進化】【超進化】発揮直前の割り込みトリガー（手札に戻す前のコア除去）

使うカード：`CB02-057` インフェルモン（1 枚）。

### 決まり
- `CB02-057-4`：「お互いのアタックステップ」「相手のスピリットが【進化】/【超進化】するとき、相手は、そのスピリットのコア1個を相手のトラッシュに置かなければならない。」
- Q12996：「自分のスピリットが手札に戻る前に消滅するので、手札に戻せず、手札からスピリットカードを召喚できません。」
- Q12997：「はい、できます。」（コア除去で Lv が下がって【進化】/【超進化】の発揮 Lv 未満になっても、すでに発揮した【進化】/【超進化】はそのまま解決できる）。

### 既存の組み合わせで書けない理由
- `ownKeywordActivated`・`ownKeywordResolved` は効果の解決後・または `pay` 成立後の通知であり、`pay` のコスト（`return` `to: "hand"` `target: "self"`）が実行される**直前**に割り込んで戻すスピリットのコアを除去し、消滅したらコスト未成立で `then`（召喚）を止める仕組みが既存にない。

### 足す形
`server/src/types/fieldEvent.ts` に `FieldEvent` 1 種追加：
```ts
| "beforeKeywordPay" // キーワード付き pay 効果のコスト実行直前に割り込む（相手陣営の発生源も拾う。self は発揮したスピリット）。CB02-057-4
```
`EffectDefTrigger` の `fieldEvent` 側で既存 `keywordActivatedFilter`（配列化または `keywordFilter: Keyword[]`）・`subjectSide: "opponent"`・`phase: "attack"`・`turn: "both"` と組み合わせ、`action` に `removeCores`（`target: "event"`, `to: "trash"`, `count: 1`）を書く。割り込み解決後に `settleDerived` 相当で消滅を確定し、発生源が場から離れていれば（消滅していれば）`pay` の `return self` を不成立にする（Lv 低下のみなら続行＝Q12997）。

### 変える場所
- `server/src/types/fieldEvent.ts`：`FieldEvent` に `"beforeKeywordPay"` を追加
- `server/src/types/effectDefTrigger.ts`：`fieldEvent` の `keywordActivatedFilter` を `Keyword | Keyword[]` に拡張（または配列許容）
- `server/src/logic/actions/pay.ts`：キーワード付き `pay` のコスト実行直前に `"beforeKeywordPay"` を発火し、割り込み完了後に `self` が生存（非消滅）しているときだけコスト＋`then` へ進む

### テスト
- 動く：コア 1 個の相手スピリットが【進化】/【超進化】を発揮すると、手札に戻る前にコア 1 個がトラッシュへ置かれて消滅し、手札に戻せず召喚も不成立になる（Q12996）／コア 3 個の相手スピリットがコア 1 個をトラッシュへ置かれて Lv が下がっても、そのまま手札に戻して召喚できる（Q12997）
- 動かない：`CB02-057` が Lv1 のとき、またはメインステップ中は割り込まない

### 確かめたいこと
- 相手が【進化】/【超進化】を「発揮する」と選んだ直後（コストの実行直前）に割り込むため、割り込みで消滅しても（手札に戻せなくても）その【進化】/【超進化】自体は発揮済み扱いでよいか（ターン 1 回等はないが、ログ・通知の扱い）。

## FC2-1c 【超進化】時の合体ブレイヴ直接追従合体＋回復

使うカード：`CB03-CP01` ズバモン（1 枚）。

### 決まり
- `CB03-CP01-2`：【合体時】「このブレイヴは、合体しているスピリットが【超進化】するとき、回復状態にし、召喚されたスピリットに合体できる。」（合体条件：コスト 4 以上）。
- Q20986：「いいえ、スピリット状態にせず、【超進化】で召喚されたスピリットに合体させます。」
- Q20987：「はい、その通りです。」（合体条件を満たしている必要がある）。
- Q20988：「はい、その通りです。」（召喚されたスピリットの『召喚時』効果より先に合体する）。

### 既存の組み合わせで書けない理由
- 通常の `return`（`to: "hand"`, `target: "self"`）では合体中のブレイヴは分離してスピリット状態になるかトラッシュへ置かれるため、スピリット状態を経由せずに【超進化】の `then`（`moveCards` 無償召喚）で出てきた新スピリットへ直接合体し、しかも召喚時効果の解決より前に回復状態で合体を完了させる仕組みが既存にない。

### 足す形
`server/src/types/effectDefContinuous.ts` に継続効果 1 種追加：
```ts
| {
      id: string
      kind: "followBraveOnKeywordSummon"
      levels: null
      whileCombined: "only"
      keyword: "choshinka"
      refreshOnFollow?: true
      optional: true
  }
```
合体中のホストが `keyword: "choshinka"` の `pay`（`return self` → `moveCards` 召喚）を実行するとき：
1. `return self` 時点で、合体中のブレイヴが `followBraveOnKeywordSummon` を持つ場合は分離処理を保留する。
2. `moveCards` で召喚された新スピリットが生成された直後（`onSummon` 発火より前＝Q20988）、そのブレイヴの合体条件を満たすか判定し（Q20987）、任意確認の上で直接 `attachBrave`＋回復状態（`refreshOnFollow`）にする。
3. 断った場合または合体条件を満たさない場合は、通常の合体分離（スピリット状態で残すかトラッシュ）へフォールバックする。

### 変える場所
- `server/src/types/effectDefContinuous.ts`：`followBraveOnKeywordSummon` を追加
- `server/src/logic/bounce.ts`：`markBounce` 時に `followBraveOnKeywordSummon` を持つ合体ブレイヴの即座分離を保留する印を運ぶ
- `server/src/logic/actions/moveCards.ts`（または `GameEngine.ts` の召喚生成直後）：`summonedBy === "choshinka"` の新スピリット生成直後、`onSummon` 発火前に追従合体確認と直接合体・回復を行う

### テスト
- 動く：疲労状態の合体スピリットが【超進化】でコスト 4 以上の完全体を召喚したとき、`CB03-CP01` がスピリット状態にならず直接合体し、召喚先が回復状態になってから召喚時効果が解決する（Q20986・Q20988）
- 動かない：召喚先がコスト 3 以下（合体条件未達）なら直接合体できない（Q20987）／任意確認を断れば通常の分離処理になる

### 確かめたいこと
- 「回復状態にし、召喚されたスピリットに合体できる」で回復状態になるのは、合体後の合体スピリット（ホスト＋ブレイヴ）として回復状態にする理解でよいか（召喚されたスピリット自体は通常回復状態で召喚されるため、ブレイヴ側が疲労していても合体後は回復状態になる）。

## FC2-3 手札にあるカード自身の無色扱い継続効果

使うカード：`CB02-053` ケラモン・`CB02-056` クリサリモン・`CB02-057` インフェルモン（3 枚）。

### 決まり
- 「手札にあるこのカードの色を無色として扱う。」
- Q12978・Q12990・Q12994：「手札では、効果により色はありませんが、トラッシュにあるときは6色のスピリットカードになります。」
- 手札にある間は色指定のサーチ・【進化】・【超進化】・破棄条件などの対象にならないが、フィールドやトラッシュに出た後は印刷どおり 6 色として扱う。

### 既存の組み合わせで書けない理由
- 既存の `colorlessGrant`（`server/src/types/effectDefContinuous.ts`）はフィールド上の個体専用であり、マジック用の `colorless` はマジック使用時専用。手札ゾーンにあるカード自身の色参照（`cardColorsInZone` / `matchesPick` 等）を無色にする継続効果の器がない。

### 足す形
`server/src/types/effectDefContinuous.ts` に 1 種追加：
```ts
| {
      id: string
      kind: "handSelfColorless" // 手札にある間、このカード自身の色を無色（[]）として扱う（CB02-053・056・057）
      levels: null
  }
```
手札ゾーンのカードの色を参照する箇所（`cardPick` 判定、手札からの召喚・破棄・公開の色条件など）で、対象カードが `handSelfColorless` を持つ場合は色配列を `[]` として扱う。

### 変える場所
- `server/src/types/effectDefContinuous.ts`：`handSelfColorless` を追加
- `shared/rules/` または `server/src/logic/cardPick.ts`：手札ゾーンのカード色判定で `handSelfColorless` を持つカードを無色（`[]`）扱いにする

### テスト
- 動く：手札の `CB02-053` は赤/紫/緑/白/黄/青の色指定【進化】【超進化】や色指定手札破棄の対象に選べない／場やトラッシュでは 6 色として扱われる（Q12978）
- 動かない：無色であってもカード名指定（`CB02-053-3` の【超進化：「インフェルモン」】）やコスト指定の【超進化】では手札から召喚できる

### 確かめたいこと
- 手札から通常召喚するときの軽減シンボル計算には影響しない（コスト軽減はカードの軽減シンボルを見るため色とは独立）前提でよいか。

## FC2-4 `blockCost` にスピリット限定コア→トラッシュ種別（`spiritCoreToTrash`）を追加

使うカード：`CB02-018` ヴァンデモン・`CB02-019` ヴェノムヴァンデモン（2 枚）。

### 決まり
- `CB02-018-1`：「系統：「完全体」を持つ自分のスピリットがアタックしたとき、相手は、相手のスピリットのコア1個を相手のトラッシュに置かなければブロックできない。」
- `CB02-019-3`：「自分の紫のスピリットがアタックしたとき、相手は、相手のスピリットのコア1個を相手のトラッシュに置かなければブロックできない。」
- Q12917・Q12921：「いいえ、【重装甲：紫】を持たないスピリットのコア1個をトラッシュに置かなければブロックできません。」
- Q12918・Q12922：「相手のスピリットすべては、このスピリットの……効果でスピリットのコア1個をトラッシュに置くことができないため、紫のスピリットをブロックすることができません。」

### 既存の組み合わせで書けない理由
- 既存の `blockCost`（`server/src/types/timedContent.ts:72`）の `cost` には `fieldCoreToTrash`（ネクサス上のコアも含む）と `spiritCoreToVoid`（ボイド行き）しかなく、「相手スピリットのコア限定でトラッシュへ置く」種別がない。

### 足す形
`server/src/types/timedContent.ts` の `blockCost.cost` 共用体に 1 値追加：
```ts
| "spiritCoreToTrash" // ブロック側が自身のスピリット上のコアをトラッシュに置く（ネクサスは不可。発生源の色への耐性・コア保護を持つスピリットからは取れない。CB02-018・019）
```

### 変える場所
- `server/src/types/timedContent.ts`：`blockCost.cost` に `"spiritCoreToTrash"` を追加
- `server/src/logic/blockDeclared.ts`・`server/src/logic/GameEngine.ts`・`server/src/types/choice.ts`：`spiritCoreToVoid` の経路に揃えて、対象をスピリット限定・移動先をトラッシュ・発生源の色に対する耐性／コア保護を尊重して支払い可否と支払い処理を行う

### テスト
- 動く：相手がネクサスとスピリットを持つとき、スピリットからのみ 1 コアをトラッシュへ置いてブロックできる／一部スピリットが【重装甲：紫】を持つ場合は耐性のない別スピリットから払えばブロックできる（Q12917）
- 動かない：相手スピリット全員が【重装甲：紫】を持つ場合、ネクサスにコアがあってもブロックできない（Q12918）

### 確かめたいこと
- ブロックするスピリット自身のコア 1 個（最後の 1 個）をトラッシュに置いて消滅しながらブロック宣言することは可能か（バトスピ公式のブロック時追加コストの一般規則に従い、既存の `spiritCoreToVoid`／`fieldCoreToTrash` と同じ扱いにする）。

## FC2-5a `reviveOnDestroy.cost` に両陣営スピリット 1 体疲労（`exhaustAnyOne`）を追加

使うカード：`CB02-025` ジュレイモン（1 枚）。
※ `docs/design/BSC31_PARTS.md` の `F31-8`・`F31-10` と同じ `reviveOnDestroy` 系の拡張。

### 決まり
- `CB02-025-2`：「このスピリット以外のスピリット1体を疲労させることで、このスピリットは同じ状態でフィールドに残る。」
- Q12930：「はい、その通りです。」（自分・相手どちらのスピリットでもよい。自身以外）。

### 既存の組み合わせで書けない理由
- 既存の `reviveOnDestroy.cost`（`server/src/types/effectDefTrigger.ts:902-903`）は自分側専用の `exhaustOwnOne` と相手側専用の `exhaustOpponentOne` に分かれており、1 回のコスト選択で自分・相手両方のフィールドから自身以外 1 体を選ぶ指定がない。

### 足す形
`server/src/types/effectDefTrigger.ts` の `reviveOnDestroy.cost` に 1 欄追加：
```ts
exhaustAnyOne?: ResolvedTargetFilter // 自分・相手どちらかのフィールドから（自身以外）回復状態のスピリット1体を疲労させることがコスト（CB02-025-2 Q12930）
```

### 変える場所
- `server/src/types/effectDefTrigger.ts`：`reviveOnDestroy.cost` に `exhaustAnyOne` を追加
- `server/src/logic/reviveOnDestroy.ts`：自分・相手両フィールドの回復状態スピリット（`excludeSelf` 適用、相手側は耐性判定あり）を合算して候補提示・疲労処理する

### テスト
- 動く：破壊時に自分の別スピリットでも相手のスピリットでも 1 体疲労させて同じ状態で場に残る（Q12930）
- 動かない：自身以外の回復状態スピリットが両陣営に 1 体もいない（または相手側が耐性で疲労できない）場合は残れない

### 確かめたいこと
- なし（`exhaustOwnOne` と `exhaustOpponentOne` の合算で挙動が一意に決まる）。

## FC2-5b `reviveOnDestroy.cost` にライフから離れるスピリットへの任意数配分（`ownLifeAnyToLeaving`）を追加

使うカード：`CB02-X06` エンジェウーモン（1 枚）。
※ `docs/design/BSC31_PARTS.md` の `F31-8`・`F31-10` と同じ `reviveOnDestroy` 系の拡張。

### 決まり
- `CB02-X06-2`：「系統：「天霊」を持つ自分のスピリットが相手の効果でフィールドを離れるとき、自分のライフのコアを好きなだけ、それらのスピリットに置ける。この効果でコアを置いたスピリットは同じ状態でフィールドに残る。」
- Q13022：「対象のスピリットが、相手の効果で、破壊や消滅してトラッシュに置かれるときと、手札やデッキに戻るときです。」

### 既存の組み合わせで書けない理由
- 既存の `reviveOnDestroy`（`scope: "ownAll"`, `alsoOnReturn: true`, `alsoOnVanishByOpponent: true`）のライフ移動コストは `ownLifeOneToSelf`（発生源自身へ 1 個固定）しかなく、同時に場を離れる複数の「天霊」スピリットに対し、自分のライフから好きな個数を任意の配分で置き、コアを置かれた個体だけを残す処理が書けない。

### 足す形
`server/src/types/effectDefTrigger.ts` の `reviveOnDestroy.cost` に 1 欄追加：
```ts
ownLifeAnyToLeaving?: true // 自分のライフから任意の個数を、今回フィールドを離れる対象スピリット群へ自由に配分し、1個以上置いた個体すべてを revived 状態で残す（CB02-X06-2）
```
`reviveOnDestroy` 本体は既存の `scope: "ownAll"`・`filter: { family: "天霊" }`・`when: { byOpponentEffect: true }`・`alsoOnVanishByOpponent: true`・`alsoOnReturn: true`・`revived: { keepState: true }` を組み合わせる。

### 変える場所
- `server/src/types/effectDefTrigger.ts`：`reviveOnDestroy.cost` に `ownLifeAnyToLeaving` を追加
- `server/src/logic/reviveOnDestroy.ts`・`server/src/types/choice.ts`：対象グループに対してライフから 1 個ずつ置き先を選ぶ（または終了する）配分選択を行い、コアが 1 個以上置かれた個体のみ離脱待機を解除して場に残す（ライフ 0 になった場合はそのまま勝敗判定へ）

### テスト
- 動く：相手効果で「天霊」2 体が同時に破壊・消滅・バウンスされるとき、ライフから 2 個を 1 個ずつ置いて 2 体とも同状態で残る／1 個だけ置いて 1 体だけ残すこともできる
- 動かない：バトル破壊・自分の効果・系統「天霊」以外のスピリットには使えない／ライフ 0 なら使えない

### 確かめたいこと
- ライフからコアを移動したことでライフが減ったとき、自分のライフ減少後バーストを発動できるか（テキストに「この効果でライフが減ってもバーストは発動できない」等の但し書きが無いため、通常どおり発動可能としてよいか）。

## FC2-6a `return`（`to: "hand"`）に条件別 1 体ずつ選ぶ `eachFilter` を追加

使うカード：`CB02-034` もんざえモン（1 枚）。

### 決まり
- `CB02-034-1`：「系統：「成長期」/「成熟期」/「完全体」を持つ相手のスピリット1体ずつを手札に戻す。」

### 既存の組み合わせで書けない理由
- `destroy` アクションには条件ごとに 1 体ずつ選んで同時に処理する `eachFilter?: ResolvedTargetFilter[]`（`server/src/types/effectAction.ts:154`）があるが、`return`（`to: "hand"`）アクションには `eachFilter` がない。`sequence` で 3 回 `return` を並べると同時バウンスにならず、また 2 系統を併せ持つスピリットを二重に選んでしまう恐れがある。

### 足す形
`server/src/types/effectAction.ts` の `return`（`to: "hand"`）枝に `destroy` と同型の 2 欄を追加：
```ts
eachFilter?: ResolvedTargetFilter[] // 条件ごとに1体ずつ（重複不可）選んで同時に手札に戻す（CB02-034-1）
eachChosen?: Runtime<string[]>      // 対話選択の途中経過を運ぶ内部欄
```

### 変える場所
- `server/src/types/effectAction.ts`：`return`（`to: "hand"`）に `eachFilter`・`eachChosen` を追加
- `server/src/logic/actions/bounce.ts`：`destroy.ts` の `eachFilter` と同じ手順で各枠の候補（既選択を除く）を順に選び、最後にまとめて `markBounce` する

### テスト
- 動く：相手場に成長期・成熟期・完全体がいるとき各 1 体（計 3 体）を同時に手札へ戻す／1 系統しかいなければその 1 体だけ戻す
- 動かない：究極体は対象外／2 系統を持つ 1 体を 2 枠分で重複選択しない

### 確かめたいこと
- なし（既存の `destroy.eachFilter` と完全同型）。

## FC2-6b `TargetFilter` にコア数最大（`highestCores`）を追加

使うカード：`CB02-036` メタルエテモン（1 枚）。

### 決まり
- `CB02-036-2`：「最もコアの多いスピリット1体をデッキの下に戻す。」
- Q12947：「はい、デッキの下に戻します。」（自分のスピリットが最多なら自分のスピリットを戻す）。
- Q12948：「いいえ、どちらか1体だけをデッキの下に戻します。」（同数最多が複数いるときは 1 体選ぶ）。

### 既存の組み合わせで書けない理由
- `TargetFilter` には `highestBp`・`highestCost`・`highestLevel` があるが、コア数最大で絞る軸がない。

### 足す形
`server/src/types/targetFilter.ts` の `TargetFilter`（および `ResolvedTargetFilter`）に 1 欄追加：
```ts
highestCores?: true // 対象候補の中でコア数が最も多い個体だけに絞る（anySide:true と併用時は両陣営合算の最大。CB02-036-2 Q12947・Q12948）
```

### 変える場所
- `server/src/types/targetFilter.ts`：`highestCores?: true` を追加
- `server/src/logic/actions/filter.ts`：`highestBp`／`highestCost` と同じ後段絞り込みで、候補群の `inst.cores` 最大値と一致する個体だけを残す

### テスト
- 動く：両陣営でコア最多が自分のスピリットなら自分のスピリットをデッキ下へ戻す（Q12947）／同数最多が 2 体いれば 1 体だけ選んで戻す（Q12948）
- 動かない：最多未満のスピリットは選べない

### 確かめたいこと
- なし（`highestBp` 等と同じ絞り込み規則）。

## FC2-6c `TargetFilter` にブレイヴコスト無視の自身コスト以下（`maxCostAsSelfIgnoringBraves`）を追加

使うカード：`CB02-052` メタルシードラモン（1 枚）。

### 決まり
- `CB02-052-2`：「ブレイヴのコストを無視して、このスピリットのコスト以下の相手のスピリット/アルティメット1体を破壊する。」

### 既存の組み合わせで書けない理由
- 既存の `maxCostAsSelf: true`（`server/src/logic/actions/filter.ts:238`）は `resolved.cost = { max: Math.max(...instAllCosts(ctx.self)) }` へ解決するため、対象側の合体ブレイヴコストを含んだコストで比較してしまう。一方、`costIgnoringBraves` は固定数値（`number | { max?: number; min?: number }`）しか受け取れない。

### 足す形
`server/src/types/targetFilter.ts` の `TargetFilter` に 1 欄追加：
```ts
maxCostAsSelfIgnoringBraves?: true // ブレイヴのコストを無視して self のコスト以下（normalizeFilter が costIgnoringBraves: { max } へ解決。CB02-052-2）
```

### 変える場所
- `server/src/types/targetFilter.ts`：`maxCostAsSelfIgnoringBraves?: true` を追加
- `server/src/logic/actions/filter.ts`：`normalizeFilter` で `resolved.costIgnoringBraves = { max: Math.max(...instCostWithoutBraves(ctx.self)) }` へ解決する

### テスト
- 動く：`CB02-052`（コスト 8）が合体ブレイヴ込みコスト 11・素コスト 8 の相手スピリットを破壊できる
- 動かない：素コスト 9 以上の相手は破壊できない

### 確かめたいこと
- 「ブレイヴのコストを無視して、このスピリットのコスト以下の」で、`CB02-052` 自身にブレイヴが合体しているとき、基準となる「このスピリットのコスト」側もブレイヴのコストを無視する（`instCostWithoutBraves(ctx.self)`）か、自身側はブレイヴ込み（`instAllCosts(ctx.self)`）かを確認したい（バトスピ公式では「ブレイヴのコストを無視して」は対象・参照元の両方のブレイヴコストを 0 扱いするのが通例のため、仮に `instCostWithoutBraves` とした）。

## FC2-7 `bpMinus` に固定回数繰り返し（`repeatCount`）を追加

使うカード：`CB02-043` ピエモン（1 枚）。

### 決まり
- `CB02-043-2`：「このターンの間、相手のスピリット1体をBP-5000する。この効果を4回発揮し、BP0になったスピリットすべてを好きな順番でデッキの下に戻す。」
- Q12963：「はい、できます。」（同じスピリットを複数回選んで BP-5000 を重ねられる）。

### 既存の組み合わせで書けない理由
- `sequence` で `bpMinus` を 4 回並べると、各回の `recordTargets` が前回の記録を上書きしてしまい、1〜3 回目で BP0 になったスピリットを最後の `return`（`to: "deckBottom"`, `filter: { lastTarget: true, maxBp: 0 }`）でまとめて戻せない。また途中で 1 体ずつ戻すと「4 回発揮した後に BP0 になったすべてを好きな順番でデッキの下に戻す」処理順と食い違う。
- 既存の `bpMinus`（`server/src/types/effectAction.ts:199`）には 2 回目任意の `repeatOptional` と累計記録用の内部欄 `newlyZeroSoFar` はあるが、固定回数繰り返す欄がない。

### 足す形
`server/src/types/effectAction.ts` の `bpMinus` に 1 欄（＋内部進捗 1 欄）を追加：
```ts
repeatCount?: number             // 固定回数繰り返す（同一対象の再選択可。累計で BP0 になった全個体を newlyZeroSoFar に集め、最後にまとめて recordTargets へ渡す。CB02-043-2）
repeatLeft?: Runtime<number>     // 残り回数（内部用）
```
カードデータ側では `sequence`：`bpMinus`（`amount: 5000`, `onlyRecordNewlyZero: true`, `repeatCount: 4`）→ `return`（`to: "deckBottom"`, `all: true`, `filter: { lastTarget: true, maxBp: 0 }`）で書ける。

### 変える場所
- `server/src/types/effectAction.ts`：`bpMinus` に `repeatCount`・`repeatLeft` を追加
- `server/src/logic/actions/bpMinus.ts`：`repeatOptional` の `newlyZeroSoFar` 合流経路を汎用化し、`repeatLeft > 0` の間は対象選択（同一対象可）を繰り返して最後に全 BP0 個体を `recordTargets` へ書き出す

### テスト
- 動く：BP20000 の相手 1 体に 4 回重ねて BP0 にしデッキ下へ戻す（Q12963）／BP5000×2 体と BP10000×1 体を 4 回で全員 BP0 にし好きな順でデッキ下へ戻す
- 動かない：4 回終了時点で BP1000 以上残っているスピリットはデッキ下に戻らない

### 確かめたいこと
- 4 回の途中で相手スピリットがすべて BP0 になった場合、残りの回数でも既に BP0 のスピリットを選んで BP-5000 を発揮できるか（既存の BP0 スピリット選択可否ルールと同じ扱いとする）。

## FC2-8a `globalConstraint` `noFreeSummonByEffect` に相手限定（`opponentOnly`）を追加

使うカード：`CB02-044` オタマモン（1 枚）。

### 決まり
- `CB02-044-2`：Lv2「相手のメインステップ」「相手は、コストを支払わずにスピリットカードを召喚できない。」

### 既存の組み合わせで書けない理由
- 既存の `globalConstraint` `noFreeSummonByEffect`（`server/src/types/globalConstraint.ts:123`）は「お互い」固定で、相手プレイヤーだけに効かせるフラグがない。

### 足す形
`server/src/types/globalConstraint.ts` の `noFreeSummonByEffect` に 1 欄追加：
```ts
opponentOnly?: true // 発生源の持ち主の相手だけに効かせる（CB02-044-2）
```

### 変える場所
- `server/src/types/globalConstraint.ts`：`noFreeSummonByEffect` に `opponentOnly?: true` を追加
- `server/src/logic/summonGate.ts`（`noFreeSummonByEffect` の検査箇所）：`opponentOnly === true` のとき発生源の持ち主自身への無償召喚は止めないように分岐を追加

### テスト
- 動く：Lv2 で相手メインステップ中、相手のバーストや効果による無償スピリット召喚を止める
- 動かない：自分の無償召喚、アタックステップ中の無償召喚、軽減でコスト 0 になった通常召喚、Lv1 のときは止めない

### 確かめたいこと
- なし（`globalConstraint` 内の他の `opponentOnly` 欄と同型）。

## FC2-8b `magicRestriction` `banAll`（`CB01_PARTS.md` `FC1-5c`）を両陣営・【アクセル】単独禁止へ拡張

使うカード：`CB02-046` ゲコモン・`CB02-051` トノサマゲコモン（2 枚）。
※ `docs/design/CB01_PARTS.md` の `FC1-5c`（まとめ用ブランチ実装済み）の拡張。`docs/design/BSC31_PARTS.md` の `F31-12`（`opponentCantUseHandCards`：手札のカード全般禁止）とは別軸。

### 決まり
- `CB02-046-1`・`CB02-051-2`：「お互いのアタックステップ」「お互い、手札の【アクセル】を使用できない。」
- `CB02-051-3`：「お互いのアタックステップ」「お互い、手札のマジックカードを使用できない。」

### 既存の組み合わせで書けない理由
- `CB01_PARTS.md` の `FC1-5c` で追加された `magicRestriction` `restriction: "banAll"` は `opponentOnly: true` 固定かつ「マジックのみ」または「マジック＋【アクセル】」の 2 択（`alsoAccel: boolean`）であり、①両陣営（「お互い」）への適用と、②「【アクセル】単独禁止（通常マジックは止めない）」が書けない。

### 足す形
`server/src/types/effectDefContinuous.ts` の `magicRestriction` `banAll` 分岐を拡張：
```ts
| {
      restriction: "banAll"
      alsoAccel: boolean
      accelOnly?: true      // true＝【アクセル】のみ禁止し、通常マジックは止めない（alsoAccel: true と併用。CB02-046-1・051-2）
      opponentOnly?: true   // 省略時は両陣営（「お互い」）（CB02-046-1・051-2・051-3）。CB01-046 は従来どおり opponentOnly: true
      fromHandOnly: true
  }
```

### 変える場所
- `server/src/types/effectDefContinuous.ts`：`magicRestriction` の `banAll` 分岐で `opponentOnly` を任意化し `accelOnly?: true` を追加
- `shared/rules/magicUse.ts`・`shared/rules/handUsage.ts`：`banAll` 検査時に `opponentOnly` が省略されていれば両陣営へ適用し、`accelOnly: true` のときはマジック使用判定を素通りさせて【アクセル】使用判定だけ止める

### テスト
- 動く：`CB02-046` 展開中はお互いのアタックステップ中、両者とも手札の【アクセル】を使用不可（通常マジックは使用可）／`CB02-051` Lv3 展開中はお互いのアタックステップ中、両者とも手札の【アクセル】とマジックを使用不可
- 動かない：メインステップ中、またはトラッシュ／バーストからのマジック発動は止めない／`CB01-046`（`opponentOnly: true`）の既存挙動を壊さない

### 確かめたいこと
- なし（`FC1-5c` の素直な一般化）。

## FC2-8c `globalConstraint` `destroyedByOwnEffectSuppressed` に発生源の系統絞り込み（`sourceFilter`）を追加

使うカード：`CB02-X08` ズドモン（1 枚）。

### 決まり
- `CB02-X08-2`：Lv2・Lv3「自分のアタックステップ」「系統：「完全体」/「究極体」を持つ自分のスピリットの効果で破壊したスピリットの効果は発揮されない。」

### 既存の組み合わせで書けない理由
- 既存の `globalConstraint` `destroyedByOwnEffectSuppressed`（`server/src/types/globalConstraint.ts:161`）は発生源を絞る欄がなく、自分の効果全般（マジックや他系統のスピリットを含む）による破壊すべてを抑止してしまう。

### 足す形
`server/src/types/globalConstraint.ts` の `destroyedByOwnEffectSuppressed` に 1 欄追加：
```ts
| {
      type: "destroyedByOwnEffectSuppressed"
      sourceFilter?: { kinds?: ("spirit" | "ultimate")[]; family?: FamilyFilter } // 省略時は自分の全効果（BS41-072-1）。指定時は条件に合う自分の場個体の効果で破壊したときのみ抑止（CB02-X08-2）
  }
```

### 変える場所
- `server/src/types/globalConstraint.ts`：`destroyedByOwnEffectSuppressed` に `sourceFilter` を追加
- `server/src/logic/removal.ts`（`enterDestroyWaiting` の抑止判定箇所）：破壊原因の発生源インスタンス（`sourceInstanceId`）が `sourceFilter` を満たすか判定する

### テスト
- 動く：`CB02-X08` Lv2 以上の自アタックステップ中、自分の「完全体」/「究極体」スピリットの効果で破壊した相手スピリットの破壊時効果・復活効果が発揮しない
- 動かない：自分の「成熟期」スピリットの効果やマジックの効果で破壊した場合、または相手ターン・Lv1 のときは抑止しない

### 確かめたいこと
- 破壊した瞬間に発生源の「完全体」/「究極体」スピリットがすでに場を離れていた場合でも、破壊イベントに渡された発生源カード情報（系統）で判定すればよいか。

## FC2-9 `onMilledFromDeck` に破棄途中即時停止＋トラッシュ行き前置換回収を追加

使うカード：`CB02-069` グレイソード（1 枚）。

### 決まり
- `CB02-069-1`：「このマジックカードが相手の「デッキ破棄効果」で破棄されるとき、このターンの間、自分のデッキは破棄されず、このマジックカードは、トラッシュに置くかわりに、手札に加える。」
- Q26256：「このカードのデッキを破棄されない効果は即時に発揮されるので、それ以降、デッキは破棄されなくなります。」
- Q26257：「はい、その通りです。トラッシュに置かれる前にこのカードの効果は発揮しています。」（トラッシュ凍結中でも手札に加わる）。

### 既存の組み合わせで書けない理由
- 既存の `discard`（`from: "deck"`）は指定枚数をまとめてトラッシュへ置いた後に `onMilledFromDeck` を発火するため、①複数枚破棄の途中で残り枚数の破棄を即座に止める挙動（Q26256）と、②トラッシュに置かれる前に手札へ置換回収しトラッシュ凍結を受けない挙動（Q26257）の両方が表現できない。

### 足す形
`server/src/types/effectDefTrigger.ts` の `onMilledFromDeck` 共用体に 1 枝追加：
```ts
| {
      id: string
      kind: "onMilledFromDeck"
      byOpponentOnly: true
      interceptBeforeTrash: true // 1枚ずつ破棄するループ内でトラッシュへ置く直前に即時発揮し、このカードを直接手札へ加え、残りの破棄を即座に打ち切る（CB02-069-1 Q26256・Q26257）
      preventFurtherMillThisTurn: true // このターンの間、持ち主のデッキは破棄されない（PlayerState.deckProtectedThisTurn 等を立てる）
      toHand: true
  }
```

### 変える場所
- `server/src/types/effectDefTrigger.ts`：`onMilledFromDeck` に `interceptBeforeTrash` 枝を追加
- `server/src/logic/actions/drawDiscard.ts`（デッキ破棄ループ）：相手のデッキ破棄効果で 1 枚ずつめくるとき、トラッシュへ積む前に `interceptBeforeTrash` を持つカードか確認し、該当すればトラッシュに入れず手札へ加え、即座にそのターンのデッキ破棄保護を立てて残り枚数の破棄を中断する

### テスト
- 動く：相手の 12 枚デッキ破棄の 5 枚目で `CB02-069` が出たとき、1〜4 枚目はトラッシュへ、5 枚目の `CB02-069` はトラッシュを経由せず手札へ加わり、6〜12 枚目は破棄されず、同ターン中の後続デッキ破棄もすべて止まる（Q26256）／トラッシュのカードが効果を受けない状態でも手札に加わる（Q26257）
- 動かない：自分のデッキ破棄効果で破棄されたとき、または【Uトリガー】等の「デッキ破棄効果」でないトラッシュ送りでは発動しない

### 確かめたいこと
- 12 枚破棄の途中で止まったとき、「この効果で破棄されたカード」を参照する後続条件（例：破棄された中にスピリットがあれば〜）は実際にトラッシュへ置かれた 1〜4 枚目だけを見る（手札へ置換された `CB02-069` 自体は破棄されていない）扱いでよいか。

## FC2-10 `lifeCrush` に上限任意指定（`upTo: true`）を追加

使うカード：`CB02-XX01` オメガモン（1 枚）。

### 決まり
- `CB02-XX01-3`：「このスピリットの《煌臨》を持つコスト9の煌臨元カード1枚を破棄することで、相手のライフのコア2個までを相手のトラッシュに置く。」

### 既存の組み合わせで書けない理由
- 既存の `lifeCrush`（`server/src/types/effectAction.ts:222`）は固定個数（`count`）のみで、「N 個まで」の 0〜`count` 個（または 1〜`count` 個）を選ぶ `upTo` 欄がない。

### 足す形
`server/src/types/effectAction.ts` の `lifeCrush` に 1 欄追加：
```ts
upTo?: true // count は上限。対話では 0〜min(count, 相手ライフ) 個から選ぶ（非対話・AI は上限個数。CB02-XX01-3）
```

### 変える場所
- `server/src/types/effectAction.ts`：`lifeCrush` に `upTo?: true` を追加
- `server/src/logic/actions/life.ts`：`upTo: true` かつ `interactiveTargets` のとき、個数選択（`0`〜`Math.min(n, opp.life)`、または 1〜上限）の選択肢を提示してからライフコアを移動する

### テスト
- 動く：相手ライフ 3 のとき 2 個を選んでトラッシュへ置ける／相手のライフ減少後バーストを避けるために 0 個や 1 個を選ぶこともできる
- 動かない：相手ライフ 1 のとき 2 個は選べない（上限 1 個）

### 確かめたいこと
- 「相手のライフのコア2個までを相手のトラッシュに置く」で 0 個を選べるか（`upTo: true` の他アクションと同じく 0〜2 個を選べる設計でよいか）。

---

## 決まったこと（2026-12-25。「確かめたいこと」への答え）

1. **待機中にコアが0個になったとき**：消滅する（Q1120・Q1123）。行き先は手札のまま。「消滅したとき」の誘発も起きる（PENDING_STATE §1「新たな待機状態で誘発する効果が発揮します」）。手札に戻る処理（`flushBounces`）は変えない
2. **Q1124**：解決できなくなるのは、【超進化】したスピリット自身の残りの『アタック時』『ブロック時』効果だけ。ネクサスやほかのスピリットの「アタックしたとき」は残る。まず【超進化】のときだけに効かせる（ほかの「自分を戻すことで〜」のカードにも広げるかは、ユーザーに確認中）
3. **CB02-052-2（読み。ユーザーに確認中）**：「ブレイヴのコストを無視して」は、比べる相手のスピリットのコストに掛かる。自分（052）のコストは、合体しているブレイヴも含めた今のコスト。違っていれば1か所で変えられる形にする
4. **CB02-X06-2**：ライフからコアを動かしてライフが減ったら、自分のライフ減少後のバーストは通常どおり発動できる
5. **CB02-069-1**：後の「この効果で破棄されたカード」は、止まる前にトラッシュに置かれた分だけを見る
6. **CB02-XX01-3**：「2個まで」は0個も選べる
7. **FC2-6a は足さない**：034 の「1体ずつを手札に戻す」は、今ある `simultaneous`（`return to:"hand"` を系統ごとに3つ）で書けた
8. **FC2-4**：ボイドに置く版（BS43-X02）と1つの処理にまとめた（`blockSpiritCoreMoveTolls`。行き先は `to: "void" | "trash"`）
9. **053-2**：「ターンに1回」は「フィールドに残る」だけに掛かる。同じターンの2回目の破壊でもドローはできる（`remainOnFieldSelf` と `if` の `oncePerTurn` で書く）
10. **FC2-3**：手札で無色として扱うカードは、選ぶときだけでなく、手札のカードの色で変わるコスト・軽減・破棄の条件にも当たらない（Q12978）。色を見るときは `cardHasColor(…, "hand")` を通す
