# CB01（コラボブースター ウルトラヒーロー大集結）足りない部品の設計案

CB01 全68枚のうち、既存部品だけで書けるのは **49枚**、足りない部品が必要なのは **19枚**。足りない部品を **14部品（`FC1-1`〜`FC1-3`・`FC1-4a`〜`FC1-4d`・`FC1-5a`〜`FC1-5e`・`FC1-6`・`FC1-7`）** に分ける。

- **【分身】について**：CB01 の【分身】関連4枚（`CB01-026`・`CB01-054`・`CB01-060`・`CB01-X03`）は、既存の `bunshin`（`server/src/logic/keywords/bunshin.ts`）・`bunshinCoreFromVoid`・`filter.bunshin`・`fireEffect`（`bunshinOnly: true`）で全部表現できる。CB01 向けの不足部品はない。
- **旧 `FC1-8`（`CB01-045-2` ウルトラマンゼロ）について**：既存 `peekOpponentBurstHandler`（`server/src/logic/actions/peekHand.ts`）が `recordMoved(state, [target.burst])` を記録するため、既存の `triggered`（`optional: true`）＋`sequence`（`peekOpponentBurst` → `if { last: {} }` → `destroy { maxCostAsLast: true }` → `if { count: "lastDestroyedCount", atLeast: 1 }` → `discard { from: "burst", side: "opponent", count: 1 }`）の組み合わせで表現できる。部品から外した。

## 一覧

| 番号 | 部品 | 使うカード（計19枚） | 規模 |
|---|---|---|---|
| `FC1-1` | 手札の複数グループから各最大1枚を任意で見せるアクション | `CB01-040`, `041`, `043`, `049`, `X06`（5枚） | 中 |
| `FC1-2` | 破棄直後のカードの『アタック時』発揮／トラッシュの『アタック時』常時取得 | `CB01-051`, `X01`（2枚） | 大 |
| `FC1-3` | 消滅/破壊の原因個体・原因マジックの効果エントリを参照して解決 | `CB01-008`（1枚） | 大 |
| `FC1-4a` | `fieldEvent` `anyNexusDestroyed` に `byOwnEffectOnly` を許可 | `CB01-005`（1枚） | 小 |
| `FC1-4b` | `freeSummonFromHand` に相手スピリット/アルティメット召喚・煌臨（手札/トラッシュ）を追加 | `CB01-028`（1枚） | 中 |
| `FC1-4c` | `freeSummonFromHand`（`ownSpiritDestroyed`）に破壊待機中の自スピリット全残し後続を追加 | `CB01-038`（1枚） | 小 |
| `FC1-4d` | `trashReturnOnNameSummoned` に同名ターン1回制限を追加 | `CB01-060`（1枚） | 小 |
| `FC1-5a` | `spiritEffectsDisabledGrant` に自ブロック相手限定（`blockingSelfOnly`）を追加 | `CB01-011`（1枚） | 小 |
| `FC1-5b` | `cantUseMagicForPid` に破壊対象コスト以下禁止（場に残った場合も含む）を追加 | `CB01-042`（1枚） | 小 |
| `FC1-5c` | `magicRestriction` に相手の手札マジック・【アクセル】全面禁止を追加 | `CB01-046`（1枚） | 小 |
| `FC1-5d` | `summonPrelude`（`scope: "field"`）にターン1回と破壊対象のコスト参照を追加 | `CB01-052`（1枚） | 小 |
| `FC1-5e` | `levelCostMod` に `nameContains` を追加 | `CB01-054`（1枚） | 小 |
| `FC1-6` | 『煌臨時』効果の発揮前割り込みオープン＋その煌臨時が指定するカード各1枚回収 | `CB01-055`（1枚） | 大 |
| `FC1-7` | `CardInstance` 個体別のデッキ横コア（召喚時配置・エンド移動・0個到達誘発・場離れ時ボイド戻し） | `CB01-X04`（1枚） | 中 |

---

## FC1-1 手札の複数グループから各最大1枚を任意で見せるアクション

使うカード：`CB01-040-2`・`CB01-041-2`・`CB01-043-2`・`CB01-049-2`・`CB01-X06-2`（5枚）

### 決まり
- `CB01-040-2` 効果文：「自分の手札にあるカード名に「セブン」/「ゼロ」を含むカード1枚ずつを相手に見せることができる。見せたカード1枚につき、ボイドからコア1個をこのスピリットに置く。」（他4枚も同型で、見せた枚数ぶん破壊・コア除去・手札破棄枚数減算を行う）
- Q12851 / Q12854 / Q12858 / Q12872 / Q12889：「いいえ、見せ続ける必要はありません。手札に戻してください。」
- Q12852 / Q12855 / Q12859 / Q12873 / Q12890：「いいえ、できません。「セブン」と「ゼロ」それぞれ1枚ずつまでを見せることができます。」

### 組み合わせで書けない理由
既存の `revealHandCard`（`server/src/types/effectAction.ts`）は単一 `CardPick` 1枚を `pay` コストで見せる専用であり、`sequence` で2〜3回並べても「各グループ0〜1枚を任意で選び、合計見せた枚数を後続の `placeCores`・`destroy`・`removeCores`・`discard`（`minus: [{ const: 2 }, "lastMoved"]`）へ渡す」ことができない（`sequence` の中で `recordMoved` が各ステップで上書きされるため）。

### 足す形
`server/src/types/effectAction.ts`（`EffectAction` 共用体に1行追加）：
```ts
| { type: "revealHandGroups"; groups: CardPick[]; perGroupMax: 1 } // groups・perGroupMax 必須。各グループから最大1枚（同一手札カードの二重選択不可）を任意で相手に見せて確認後手札に戻し、見せたカードID列を recordMoved へ記録する（後続は既存 EffectCounter "lastMoved" で読む）
```
- 必須欄：`groups`（空配列不可）・`perGroupMax: 1`。省略すると無制限公開に倒れるため必須にする。
- 情報の受け渡し：`state` に一時欄は足さず、既存の `recordMoved` で見せたカードID配列を記録し、後続アクションは既存の `EffectCounter`（`"lastMoved"`、`{ plus: ["lastMoved", "lastMoved"] }`、`{ minus: [{ const: 2 }, "lastMoved"] }`）で枚数を読む。

### 変える場所
- `server/src/types/effectAction.ts`：`EffectAction` に `revealHandGroups` を追加
- `server/src/logic/actions/peekHand.ts`：`revealHandGroupsHandler` を追加（グループごとに選択UIまたは一括選択で最大1枚ずつ選び、確認ログ＋`recordMoved(state, revealedIds)`）
- `server/src/logic/actions/index.ts`：ハンドラ登録

### テスト
- 動く：手札に「セブン」「ゼロ」が各1枚以上あるとき両方見せて2コア置く／片方だけ見せて1コア置く／どちらも見せず0コアにする／確認後もカードは手札に残る。
- 動かない：手札の「セブン」2枚を見せて2コア置くことはできない／グループに一致しない手札は選べない。

---

## FC1-2 破棄直後のカードの『アタック時』発揮／トラッシュの『アタック時』常時取得

使うカード：`CB01-051-1`（タワーに集まる邪悪）・`CB01-X01-2`（超大魔王獣マガタノオロチ）（2枚）

### 決まり
- `CB01-051-1` 効果文：「フラッシュ『お互いのアタックステップ』自分の手札にあるカード名に「魔王獣」を含むスピリットカード1枚を破棄できる。この効果で破棄したカードの持つ『このスピリットのアタック時』効果1つを発揮する。」
  - Q23704：「はい、このネクサスではなく、青のスピリットの効果として発揮するので、防がれます。」
  - Q23705：「そのバトルでは、相手は、相手の手札1枚を破棄しなければブロックできなくなります。」
  - Q23706：「いいえ、発揮できません。この効果で発揮する『このスピリットのアタック時』効果は、トラッシュで発揮するスピリットの効果になります。」
- `CB01-X01-2` 効果文：「Lv2･Lv3『自分のアタックステップ』自分のトラッシュにあるカード名に「魔王獣」を含む自分のスピリットカードが持つ『このスピリットのアタック時』効果すべてを、このスピリットが得る。」
  - Q12877：「いいえ、このスピリットの効果として発揮するので、防がれません。」
  - Q12878：「はい、発揮できます。」（同名複数枚なら回数分すべて発揮）
  - Q12879：「はい、発揮できます。この効果は、トラッシュのカードを参照しているだけで対象にはしていません。」

### 組み合わせで書けない理由（既存 `borrowTrashSummonEffect` の検討を含む）
既存の `borrowTrashSummonEffect`（`server/src/logic/actions/fireEffect.ts` の `borrowTrashSummonEffectHandler`）は、`trash` から選んだカードの `onSummon` を `fireTrigger(state, owner, self, "onSummon", ..., { cardId, level })` で **`self`（場のスピリット）自身の効果・`self` の Lv** として発揮する仕組み。
1. `CB01-051-1` は発生源 `self` が赤のネクサスであるにもかかわらず、破棄したスピリットカード自身の**元の色・スピリット種別・トラッシュで発揮する効果**として解決する必要がある（Q23704・Q23706）。そのため `borrowTrashSummonEffect` の `trigger` を広げるだけでは色・種別・トラッシュ効果不可の判定が合わない。
2. `CB01-X01-2` はアクションではなく継続的な効果取得であり、トラッシュの条件一致カード**すべて**（同名複数枚を別個にカウント）の『アタック時』効果を、赤スピリットである `self` 自身の効果として `onAttack` 発火時に動的に収集する必要がある（Q12877〜Q12879）。

### 足す形
1. `CB01-051-1` 用（`server/src/types/effectAction.ts`）：
```ts
| { type: "fireLastMovedTrigger"; trigger: "onAttack"; sourceZone: "trash"; useCardColorAndType: true; chooseOne: true } // すべて必須。直前に手札破棄し recordMoved された1枚のカードが持つ trigger 効果を1つ選び、トラッシュのそのカード自身（元の色・種別）の効果として解決する
```
2. `CB01-X01-2` 用（`server/src/types/effectDefContinuous.ts`）：
```ts
| { id: string; kind: "gainTrashTriggers"; levels: number[] | null; phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }; pick: CardPick; trigger: "onAttack"; duplicatePerCopy: true } // phaseTurn・pick・trigger・duplicatePerCopy 必須。自分トラッシュの pick 一致カードすべて（同名複数枚は枚数分）の trigger 効果を発生源自身の効果として得る
```

### 変える場所
- `server/src/types/effectAction.ts`：`fireLastMovedTrigger` を追加
- `server/src/logic/actions/fireEffect.ts`：`fireLastMovedTriggerHandler` を追加（`trashEffectDenied` を確認し、破棄カードの `onAttack` エントリから1つ選んで `currentEffectSource` をそのカードの色・種別で設定して解決）
- `server/src/types/effectDefContinuous.ts`：`gainTrashTriggers` を追加
- `server/src/logic/triggers.ts`：`fireTrigger`・`hasGrantedTrigger` で `selfInstance` が持つ `gainTrashTriggers` を読み、自分トラッシュの `pick` 一致カードごとに `onAttack` 効果を発火列へ積む

### テスト
- 動く（`051-1`）：フラッシュで手札の青「魔王獣」を破棄し、その『アタック時』効果を青のスピリット効果として発揮（バトル中制約は現バトルへ適用）。
- 動かない（`051-1`）：青耐性（【超装甲：青】等）を持つ相手スピリットには効かない／トラッシュの効果発揮が禁止されている間は発揮しない。
- 動く（`X01-2`）：Lv2以上で自分トラッシュに同名「魔王獣」が2枚あるときアタック時に2回とも赤のスピリット効果として発揮／トラッシュ対象不可中でも発揮する。
- 動かない（`X01-2`）：Lv1のとき・相手ターンには発揮しない。

### 確かめたいこと
- `CB01-051-1` で破棄したスピリットカードが `Lv2･Lv3『このスピリットのアタック時』` のように Lv2 以上限定の効果を持つ場合（例：`CB01-006`、`CB01-009`）、トラッシュのカードは Lv1 扱いで発揮不可か、Lv 不問で発揮できるか（CB01 の Q&A に記載なし）。

---

## FC1-3 消滅/破壊の原因個体・原因マジックの効果エントリを参照して解決

使うカード：`CB01-008-1`・`CB01-008-2`（完全生命体イフ（第4型））（1枚・2節）

### 決まり
- `CB01-008-1` 効果文：「Lv1･Lv2 このスピリットが相手のスピリット/アルティメットに消滅/破壊されたとき、このスピリットを消滅/破壊した相手のスピリット/アルティメット1体を破壊する。」
- `CB01-008-2` 効果文：「Lv2 このスピリットが相手のマジックの効果で消滅/破壊されたとき、そのマジックの同じ効果を自分が発揮できる。」
  - Q12805：「いいえ、紫のマジックの効果です。」（元の色・マジック種別）
  - Q12806：「いいえ、コストは支払わずに効果を発揮できます。」
  - Q12807：「いいえ、自分のフィールドを参照します。」
  - Q12808：「はい、発揮できます。」（バースト効果による破壊でも可）
  - Q12809：「いいえ、発揮できません。この場合、発揮できるのは、そのフラッシュ効果だけです。」（バーストとフラッシュの区別）
  - Q12810：「「相手のスピリット1体を手札に戻す」効果と、【連鎖：緑】の「このバトルの間、相手はバーストを発動できない」効果が発揮します。」（自分の場のシンボルで【連鎖】も判定）
  - Q12811：「自分はソウルコアを使用していないので、「BP4000以下のスピリット/アルティメット1体を破壊する」効果が発揮します。」（[ソウルコア]未使用扱い）

### 処理の順番（いつ・誰が・何を選ぶか）
1. **消滅/破壊の発生時（原因の確定）**：
   - バトル破壊：`battleResolve` が勝者（相手スピリット/アルティメット）の `instanceId` を `DestroyContext` に載せて破壊待機へ入れる。
   - 効果破壊・コア除去による消滅：解決中の `currentEffectSource`（発生源の `instanceId`・種別・カードID・マジックの解決枠 `"burst" | "main" | "flash"`）を `inst.waiting` および `resolveOwnDestroyTriggers`／`resolveOwnVanishTriggers` の `action` 引数に載せる（`state` に一時欄は持たせない）。
2. **誘発列の積み上げ（`removal.ts`）**：
   - `CB01-008` が破壊/消滅待機に入った時点で、`selfOnDestroy`／`selfOnVanish` の項目を列へ積む。
3. **解決順の選択**：
   - 同時誘発がある場合はターンプレイヤーが解決順を選ぶ（通常ルール通り）。
4. **`008-1` の解決（イフの持ち主）**：
   - `action` 引数の原因が相手スピリットまたは相手アルティメットであり、その個体がまだ場にあれば、その1体を破壊する（対象選択なし・強制）。
5. **`008-2` の解決（イフの持ち主、Lv2 のみ）**：
   - `action` 引数の原因が相手マジックの効果であれば、イフの持ち主が「そのマジックの同じ効果を発揮するか」を任意で選ぶ。
   - 発揮する場合、相手マジックの該当枠（`"burst"`／`"main"`／`"flash"` のみ）を、コスト不払い・`paidWithSoulCore: false`・実行者＝イフの持ち主・`currentEffectSource`＝そのマジックカードの色と `"magic"` 種別で解決する（対象選択・モード選択があればイフの持ち主が選ぶ）。

### 組み合わせで書けない理由
現在の `resolveOwnDestroyTriggers`／`resolveOwnVanishTriggers`（`server/src/logic/removal.ts`）は `byOpponent: boolean` しか運ばず、原因個体の `instanceId` や原因マジックの `cardId`・解決枠（`"burst" | "main" | "flash"`）が失われる。またマジックの特定枠だけを元の色・種別のまま無償・自分視点・ソウルコア未使用で再生するアクションが存在しない。

### 足す形
1. `server/src/types/effectAction.ts`（`EffectAction` に2アクション追加）：
```ts
| { type: "destroyCauseBattler"; kinds: ("spirit" | "ultimate")[] } // kinds 必須。onDestroy/onVanish の trigger 引数で渡された原因個体が相手かつ kinds 一致なら破壊
| { type: "copyCauseMagicEffect"; optional: true } // optional 必須。onDestroy/onVanish の trigger 引数で渡された原因が相手マジックなら、その同一枠（burst/main/flash）を元の色・magic種別・無償・ソウルコア未使用で自分が解決
```
2. 原因情報の運搬：`server/src/logic/EffectModules.ts` の `DestroyContext`・`CardInstance.waiting`・`resolveOwnDestroyTriggers`／`resolveOwnVanishTriggers` の action 引数に `cause?: { kind: "battler"; instanceId: string; cardType: "spirit" | "ultimate" } | { kind: "magic"; cardId: string; slot: "burst" | "main" | "flash" }` を載せる（`GameState` の一時欄は使わない）。

### 変える場所
- `server/src/types/effectAction.ts`：`destroyCauseBattler`・`copyCauseMagicEffect` を追加
- `server/src/logic/EffectModules.ts`：`DestroyContext` に原因情報を追加
- `server/src/logic/battleResolve.ts`：バトル破壊時に勝者 `instanceId`・種別を `DestroyContext` へ渡す
- `server/src/logic/removal.ts`：`inst.waiting` と `resolveOwnDestroyTriggers`／`resolveOwnVanishTriggers` の action 引数に `cause` を引き継ぐ
- `server/src/logic/triggers.ts`：`fireTrigger` の引数で `cause` を `ActionContext` へ渡す
- `server/src/logic/actions/destroy.ts`：`destroyCauseBattlerHandler` を追加
- `server/src/logic/actions/fireEffect.ts`：`copyCauseMagicEffectHandler` を追加（`slot` 一致のマジック効果のみ抽出し、`paidWithSoulCore: false`・元カード色/magic種別で実行）

### テスト
- 動く：相手スピリット/アルティメットとのバトル破壊・効果破壊・効果消滅で原因の1体を破壊／Lv2が相手マジックのフラッシュ効果で破壊されたときフラッシュ効果だけを元の色・マジック種別・自分場参照・ソウルコア未使用で発揮／バースト効果で破壊されたときはバースト効果を発揮。
- 動かない：ネクサス効果や自壊では `008-1`・`008-2` とも不発／Lv1では `008-2` 不発／フラッシュ効果で破壊されたときにバースト効果やメイン効果は発揮しない。

### 確かめたいこと
- `008-1`：相手の合体スピリット（ブレイヴの【合体時】効果を含む）によって消滅/破壊されたとき、破壊する対象はその合体スピリット1体（ホスト＋合体ブレイヴ）でよいか。
- `008-2`：相手のマジックが「【バースト】発揮後、コストを支払ってフラッシュ効果を発揮する」流れのフラッシュ側でイフを破壊した場合、Q12809 通りフラッシュ効果のみをコピーする解釈でよいか（バースト側で破壊された場合はバースト側のみコピー）。
- `008-2`：原因マジックが `008-2` の解決時点で既にトラッシュから除外・手札回収等で移動していた場合も、破壊原因となったそのマジックの効果を問題なく発揮できるか。

---

## FC1-4a `fieldEvent` `anyNexusDestroyed` に `byOwnEffectOnly` を許可

使うカード：`CB01-005-2`（古代怪獣ゴモラ）（1枚）

### 決まり
- `CB01-005-2` 効果文：「Lv2･Lv3 このスピリットに[ソウルコア]が置かれている間、自分の効果でネクサスを破壊したとき、自分はデッキから2枚ドローする。」
- Q12804：「はい、できます。」（自分のネクサスを自分の効果で破壊した場合も2枚ドローする）

### 組み合わせで書けない理由
既存の `fieldEvent` `anyNexusDestroyed` は自分・相手どちらのネクサス破壊でも発火するが、`byOwnEffectOnly?: true`（`server/src/types/effectDefTrigger.ts:544`）は現状 `event: "opponentDeckMilled"` 限定の注釈・実装になっており、ネクサス破壊が「自分の効果によるものか」を判定していない。

### 足す形
`server/src/types/effectDefTrigger.ts` の `fieldEvent` 既存欄 `byOwnEffectOnly?: true` を `event: "anyNexusDestroyed"` でも有効化（既存欄名・意味をそのまま合わせる）。

### 変える場所
- `server/src/types/effectDefTrigger.ts`：`byOwnEffectOnly` のコメント・型適用対象に `anyNexusDestroyed` を追加
- `server/src/logic/removal.ts`：`anyNexusDestroyed` 発火時に `eventInfo` へ原因が自分の効果か（`actorPid`）を渡す
- `server/src/logic/fieldEventTriggers.ts`：`anyNexusDestroyed` のフィルタで `byOwnEffectOnly` を判定

### テスト
- 動く：Lv2以上で[ソウルコア]があり、自分の効果で相手ネクサスまたは自分ネクサスを破壊したとき2枚ドロー。
- 動かない：相手の効果でネクサスが破壊されたとき・[ソウルコア]が無いとき・Lv1のときはドローしない。

---

## FC1-4b `freeSummonFromHand` に相手スピリット/アルティメット召喚・《煌臨》（手札/トラッシュ）を追加

使うカード：`CB01-028-1`（奇機械宇宙人ガピヤ星人サデス）（1枚）

### 決まり
- `CB01-028-1` 効果文：「自分の手札/トラッシュにあるこのスピリットカードは、『お互いのアタックステップ』に相手のスピリット/アルティメットが召喚された/《煌臨》したとき、コストを支払わずに召喚できる。」
- Q12836〜Q12838：「はい、召喚できます。」（同名複数枚が手札・トラッシュにあればそれぞれ召喚できる）

### 組み合わせで書けない理由
既存の `freeSummonFromHand`（`server/src/types/effectDefTrigger.ts:433-480`）は `opponentBraveSummoned`・`opponentSpiritFreeSummoned`・`ownKourinStacked` 等はあるが、「相手のスピリット/アルティメットの通常・効果召喚および《煌臨》」を `zones: ["hand", "trash"]`・`phaseTurn: { phase: "attack", turn: "both" }` で拾う分岐がない。

### 足す形
`server/src/types/effectDefTrigger.ts`（`freeSummonFromHand` 共用体に1分岐追加）：
```ts
| { id: string; kind: "freeSummonFromHand"; levels: null; event: "opponentBattlerSummonedOrKourined"; kinds: ("spirit" | "ultimate")[]; zones: ("hand" | "trash")[]; phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" } } // kinds・zones・phaseTurn すべて必須
```

### 変える場所
- `server/src/types/effectDefTrigger.ts`：`freeSummonFromHand` に分岐を追加
- `server/src/logic/handFreeSummon.ts`：`opponentBattlerSummonedOrKourinedHandItems` を追加（手札・トラッシュ双方を走査し、1枚につき1項目を積む）
- `server/src/logic/summon.ts`：スピリット/アルティメット召喚時の誘発列に相手側の上記項目を合流
- `server/src/logic/keywords/kourin.ts`：`finishKourinTriggers` の誘発列に相手側の上記項目を合流

### テスト
- 動く：お互いのアタックステップに相手がスピリット/アルティメットを召喚または《煌臨》したとき、手札・トラッシュの複数枚をそれぞれ無償召喚できる。
- 動かない：メインステップの召喚・相手ブレイヴ召喚・相手ネクサス配置では誘発しない。

---

## FC1-4c `freeSummonFromHand`（`ownSpiritDestroyed`）に破壊待機中の自スピリット全残し後続を追加

使うカード：`CB01-038-2`（ゾフィー）（1枚）

### 決まり
- `CB01-038-2` 効果文：「手札にあるこのカードは、カード名に「ウルトラマン」を含む自分のスピリットが相手の効果で破壊されたとき、コストを支払わずに召喚できる。そうしたとき、破壊された自分のスピリットすべてを疲労状態でフィールドに残すことができる。」

### 組み合わせで書けない理由
既存の `freeSummonFromHand`（`ownSpiritDestroyed`）には `reviveDestroyedIfName`（`server/src/logic/removal.ts:541`）があるが、完全一致カード名1体のみを残す仕様であり、「そのとき破壊待機中の自分のスピリット**すべて**（『ウルトラマン』以外の同時破壊された自スピリットも含む）を任意で疲労状態で残す」ことが書けない。

### 足す形
`server/src/types/effectDefTrigger.ts`（`freeSummonFromHand` の `ownSpiritDestroyed` 分岐に任意欄を追加。書く場合は中身2欄必須）：
```ts
reviveAllDestroyedOwn?: { rested: boolean; optional: boolean } // 召喚成功後、破壊待機中の自分のスピリットすべてを rested 状態で残す（optional:true なら任意確認）
```

### 変える場所
- `server/src/types/effectDefTrigger.ts`：`ownSpiritDestroyed` 分岐に `reviveAllDestroyedOwn` を追加
- `server/src/logic/removal.ts`：`scanLeaveFreeSummon` で `reviveAllDestroyedOwn` がある場合に `then` へ破壊待機中自スピリット全残しアクションを積む
- `server/src/logic/handFreeSummon.ts`：`resolveHandFreeSummon` 完了後の `then` で破壊待機中の自スピリットすべて（`waiting.kind === "destroy"`）の破壊を取り消し疲労状態にする処理を追加

### テスト
- 動く：相手効果で「ウルトラマン」を含む自スピリットと他スピリットが同時破壊されたとき、手札から無償召喚し、任意で両方とも疲労状態で場に残せる／残さないことも選べる。
- 動かない：バトル破壊・自分の効果による破壊では誘発しない／ゾフィーを召喚しなかった場合は残せない。

---

## FC1-4d `trashReturnOnNameSummoned` に同名ターン1回制限を追加

使うカード：`CB01-060-1`（ヒートブラスター）（1枚）

### 決まり
- `CB01-060-1` 効果文：「自分のトラッシュにあるカード名：「ヒートブラスター」1枚は、カード名に「バルタン星人」を含む自分のスピリットが召喚されたとき、手札に戻すことができる。この効果はターンに1回しか使えない。」

### 組み合わせで書けない理由
既存の `trashReturnOnNameSummoned`（`server/src/types/effectDefTrigger.ts:960`）は `optional?: true` には対応しているが、ターン1回（同名カード共有）の制限欄を持たないため、同ターンに2回召喚すると2枚目が戻ってしまう。

### 足す形
`server/src/types/effectDefTrigger.ts`（`trashReturnOnNameSummoned` に追加。既存 `oncePerTurn`・`onceScope: "name"` と命名を合わせる）：
```ts
oncePerTurn?: true
onceScope?: "name" // oncePerTurn: true と併用し、同名カード全体でターンに1回に制限
```

### 変える場所
- `server/src/types/effectDefTrigger.ts`：`trashReturnOnNameSummoned` に `oncePerTurn`・`onceScope` を追加
- `server/src/logic/summon.ts`：`returnTrashOnNameSummoned` で既存の同名ターン1回記録を確認・更新し、1枚戻したら同ターン中は再発火しないようにする

### テスト
- 動く：「バルタン星人」召喚時にトラッシュから1枚手札に戻せる／戻さない選択をした場合は同ターンの次の召喚でまだ戻せる。
- 動かない：1枚戻した同一ターンに別の「バルタン星人」を召喚しても2枚目は戻せない。

---

## FC1-5a `spiritEffectsDisabledGrant` に自ブロック相手限定を追加

使うカード：`CB01-011-2`（どくろ怪獣レッドキング（二代目））（1枚）

### 決まり
- `CB01-011-2` 効果文：「Lv2･Lv3『このスピリットのアタック時』このスピリットをブロックしている相手のスピリットの効果すべては発揮されない。」
- Q12814：「はい、その通りです。」（『ブロック時』『破壊時』効果も発揮されない）

### 組み合わせで書けない理由
既存の `spiritEffectsDisabledGrant`（`server/src/types/effectDefContinuous.ts:1073`）には `blockingOnly?: true` があるが、発生源がアタックしているバトルで**発生源自身をブロックしている相手スピリット**だけに絞る欄がない（`blockingOnly` だけだと他スピリットのバトル中にも効いてしまう）。

### 足す形
`server/src/types/effectDefContinuous.ts`（`spiritEffectsDisabledGrant` に追加）：
```ts
blockingSelfOnly?: true // 発生源自身がアタッカーであるバトルで、発生源をブロックしている相手スピリットのみ対象（target: "opponentAll" と併用）
```

### 変える場所
- `server/src/types/effectDefContinuous.ts`：`spiritEffectsDisabledGrant` に `blockingSelfOnly` を追加
- `server/src/logic/state/continuous.ts`：`effectsDisabledContinuous` の再計算で `blockingSelfOnly` 時に `state.battle?.attackerInstanceId === source.instanceId && state.battle?.blockerInstanceId === target.instanceId` を判定
- `shared/rules/level.ts`：`instEffectsSuppressed` 経由で `effectSources`・`fireTrigger` が自動で止まることを確認

### テスト
- 動く：Lv2以上でアタックし相手スピリットがブロックしたとき、そのブロッカーの常時・ブロック時・破壊時効果がすべて発揮されない。
- 動かない：Lv1のとき・別のスピリットがアタックしているバトルでは相手のブロッカーの効果は止まらない。

---

## FC1-5b `cantUseMagicForPid` に破壊対象コスト以下禁止（場に残った場合も含む）を追加

使うカード：`CB01-042-2`（ウルトラセブン）（1枚）

### 決まり
- `CB01-042-2` 効果文：「Lv1･Lv2･Lv3『このスピリットの召喚時』最もコストの低い相手のスピリット1体を破壊する。このターンの間、相手は、この効果で破壊したスピリットのコスト以下のマジックカードを使用できない。」
- Q12856：「いいえ、使用できません。」（破壊対象が効果でフィールドに残った場合でも、そのコスト以下のマジックは使用できない）

### 組み合わせで書けない理由
既存の `PlayerRuleDef.cantUseMagicForPid`（`shared/rules/constraints.ts:1619`）は `costs: number[]`（完全一致コストの配列）しか扱えず、「コスト N **以下**」の判定を持たない。また破壊対象が `reviveOnDestroy` で場に残った場合でも破壊対象に選ばれたコストを参照する必要がある（Q12856）。

### 足す形
1. `server/src/type.ts`（`PlayerRuleDef` の `cantUseMagicForPid` に追加）：
```ts
maxCost?: number // このコスト以下のマジックカードを使用禁止（印刷コストで判定）
```
2. `server/src/types/effectAction.ts`（`addPlayerRule` の `cantUseMagicForPid` 作成に、直前破壊対象のコスト参照を追加）：
```ts
maxCostFromLastDestroyedTarget?: true // 破壊で場に残った対象（reviveOnDestroy 等）も含め、直前 destroy で破壊対象にした個体のコストを maxCost に設定。対象0体ならルールを積まない
```

### 変える場所
- `server/src/type.ts`：`cantUseMagicForPid` に `maxCost?: number` を追加
- `shared/rules/constraints.ts`：`magicUseBanKind`（1619行付近）で `r.maxCost !== undefined && cost <= r.maxCost` を `"cost"` として禁止
- `server/src/logic/actions/destroy.ts`：破壊対象に選んだ個体のコスト（場に残っても）を直前結果として保持し、後続の `addPlayerRule` から読めるようにする

### テスト
- 動く：コスト4の相手スピリットを破壊したら、そのターン相手はコスト4以下のマジックを使用できない／そのスピリットが効果で場に残ってもコスト4以下は使用できない。
- 動かない：コスト5以上のマジックは使用できる／破壊対象が0体だった場合は制限がかからない。

---

## FC1-5c `magicRestriction` に相手の手札マジック・【アクセル】全面禁止を追加

使うカード：`CB01-046-3`（闇黒魔超獣デモンゾーア）（1枚）

### 決まり
- `CB01-046-3` 効果文：「Lv2･Lv3 相手の[ソウルコア]がトラッシュ以外にある間、相手は手札の【アクセル】/マジックカードを使用できない。」
- Q12863：「いいえ、違います。この効果は、相手のソウルコアが除外されておらず、トラッシュ以外にある間、発揮する効果です。」

### 組み合わせで書けない理由
既存の `magicRestriction`（`server/src/types/effectDefContinuous.ts:1318`）には `costLimitAll`・`colorBanAll`・`oncePerTurnAll`（`alsoAccel` 付き）があるが、コストや色を問わず手札のマジックと【アクセル】を全面禁止する `restriction` がない。なお条件側の「除外されておらずトラッシュ以外」は既存の `anyOf: [{ soulCoreIn: { whose: "opponent", zone: "reserve" } }, { soulCoreIn: { whose: "opponent", zone: "field" } }, { soulCoreIn: { whose: "opponent", zone: "life" } }]` で書ける。

### 足す形
`server/src/types/effectDefContinuous.ts`（`magicRestriction` の共用体に1分岐追加）：
```ts
| { restriction: "banAll"; alsoAccel: boolean; opponentOnly: true; fromHandOnly: true } // すべて必須。相手の手札からのマジック（alsoAccel:true なら【アクセル】も）使用を全面禁止
```

### 変える場所
- `server/src/types/effectDefContinuous.ts`：`magicRestriction` に `banAll` 分岐を追加
- `shared/rules/magicUse.ts`・`shared/rules/handUsage.ts`：`magicRestriction` の `banAll` を確認し、手札からのマジック使用・【アクセル】使用を禁止

### テスト
- 動く：Lv2以上で相手[ソウルコア]がリザーブ・フィールド・ライフにある間、相手は手札のマジックも【アクセル】も使用できない。
- 動かない：相手[ソウルコア]がトラッシュまたは除外ゾーンにある間・Lv1のとき・バースト発動やトラッシュ/手元からの使用は止めない。

---

## FC1-5d `summonPrelude`（`scope: "field"`）にターン1回と破壊対象のコスト参照を追加

使うカード：`CB01-052-1`（フューチャーアース）（1枚）

### 決まり
- `CB01-052-1` 効果文：「Lv1･Lv2『自分のメインステップ』自分がカード名に「ゼットン」を含むスピリットカードを召喚するとき、自分の合体していないスピリット1体を破壊できる。この効果で破壊したスピリットのコスト1につき、召喚するスピリットカードのコストを-1する。この効果はターンに1回しか使えない。」

### 組み合わせで書けない理由
既存の `summonPrelude`（`server/src/types/effectDefCost.ts:81`）は `scope: "field"`＋`pick`＋`phaseTurn` を備えているが、`oncePerTurn` 制限がなく、また `reduceBy: { kind: "targetCost"; perCost: number }` は現状「疲労させた対象」専用実装になっているため、破壊した対象のコストを参照できない。

### 足す形
`server/src/types/effectDefCost.ts`（`summonPrelude` の `reduceBy` と `scope: "field"` に追加）：
```ts
// reduceBy の targetCost 分岐：
| { kind: "targetCost"; perCost: number; source: "exhausted" | "destroyed" } // source 必須（省略で広くしない）
// scope: "field" 分岐に追加：
oncePerTurn?: true
```

### 変える場所
- `server/src/types/effectDefCost.ts`：`summonPrelude` に `source`・`oncePerTurn` を追加
- `shared/rules/summonPrelude.ts`：`activeSummonPreludes`（ターン1回使用済み除外）・`summonPreludeReduction`（`source: "destroyed"` 時に破壊対象のコストを参照）
- `server/src/logic/summonPrelude.ts`：解決時に `oncePerTurn` の使用記録を刻む

### テスト
- 動く：自分メインステップで「ゼットン」召喚時に自分の非合体スピリット（コスト4）を破壊してコスト-4できる。
- 動かない：合体スピリットは破壊対象に選べない／同ターン2回目の「ゼットン」召喚では再使用できない／相手ターンは使えない。

---

## FC1-5e `levelCostMod` に `nameContains` を追加

使うカード：`CB01-054-2`（バルタン星人の宇宙船）（1枚）

### 決まり
- `CB01-054-2` 効果文：「Lv2 カード名に「バルタン星人」を含む自分のスピリットすべてのLv2コストを-1する。ただし、Lvコストは0にならない。」

### 組み合わせで書けない理由
既存の `levelCostMod`（`server/src/types/effectDefCost.ts:233`）は `target: "ownAll"`・`targetLevels: [2]`・`amount: -1`・`minCost: 1` をすべて持つが、対象絞り込みが `familyFilter`・`color`・`costIn` のみで `nameContains` がない。

### 足す形
`server/src/types/effectDefCost.ts`（`levelCostMod` に1行追加。既存の `aura`・`constraintGrant` と欄名を合わせる）：
```ts
nameContains?: string // 指定時はこの文字列をカード名に含む（nameAsGrant 込み）スピリットのみ対象
```

### 変える場所
- `server/src/types/effectDefCost.ts`：`levelCostMod` に `nameContains?: string` を追加
- `shared/rules/summonLevelCost.ts`：`summonLevelCostBonus`・`summonLevels` で `nameContains` を判定（`cardNameIncludes` 相当）
- `server/src/logic/state/continuous.ts`：場の個体の Lv コスト再計算で `nameContains` を判定

### テスト
- 動く：Lv2の間、自分の「バルタン星人」および「バルタン星人」として扱うスピリット（`CB01-X03`）の Lv2 維持コアが -1 される（下限1）。
- 動かない：Lv1のとき・名前に「バルタン星人」を含まないスピリット・Lv1/Lv3コストには効かない。

---

## FC1-6 『煌臨時』効果の発揮前割り込みオープン＋指定カード回収

使うカード：`CB01-055-1`（絆の力、おかりします！）（1枚）

### 決まり
- `CB01-055-1` 効果文：「Lv1『お互いのアタックステップ』カード名に「ウルトラマンオーブ」を含む自分のスピリットが『このスピリットの煌臨時』効果を発揮するとき、その効果発揮前に次の効果を使用できる。自分のデッキを上から3枚オープンする。その中の『このスピリットの煌臨時』効果で指定されたカード1枚ずつを自分の手札に加える。残ったカードは破棄する。」
- Q23717：「はい、相手にもカードを見せてください。」
- Q23718：「はい、できます。」（回収したカードを直後の『このスピリットの煌臨時』効果で見せられる）

### 処理の順番（いつ・誰が・何を選ぶか）
1. **《煌臨》の重ね完了後（`finishKourinTriggers` → `resolveKourinTriggers`）**：
   - 対象スピリット（例：「ウルトラマンオーブ」）が維持コア不足で消滅せず、『このスピリットの煌臨時』効果を発揮する直前のタイミングに入る。
2. **割り込みの検出（`beforeOnKourin`）**：
   - `phaseTurn`（お互いのアタックステップ）を満たし、煌臨したスピリットが `subjectFilter`（`nameContains: "ウルトラマンオーブ"`）に一致し、かつそのスピリットが発揮しようとしている `onKourin` 効果に `revealHandGroups`（`FC1-1`）が含まれるとき、持ち主の場の `CB01-055` を候補として拾う。
3. **使用可否の選択（持ち主）**：
   - 持ち主が「デッキ上3枚をオープンする効果を使用するか」を任意で選ぶ。
4. **オープンと回収の解決（持ち主）**：
   - 使用する場合、デッキ上から3枚をオープン（相手にも公開）。
   - その `onKourin` 効果内の `revealHandGroups.groups` を参照し、各グループに一致するカードを最大1枚ずつ選んで手札に加える（残ったカードはすべて破棄）。
5. **本来の『このスピリットの煌臨時』効果の解決**：
   - 続けて本来の `onKourin` 効果（`FC1-1`）を解決する。手順4で手札に加えたカードも手札にあるため、そのまま見せられる（Q23718）。

### 組み合わせで書けない理由
既存の `ownKourinStacking` は《煌臨》で[ソウルコア]を置く前の割り込みであり、`onKourin` 効果の発揮直前ではない。またオープンした3枚から「直後に解決する `onKourin` 効果が指定している各グループごとに1枚ずつ回収する」動的な参照仕組みが存在しない。

### 足す形
`server/src/types/effectDefTrigger.ts`（新しい継続/割り込み効果エントリを追加）：
```ts
| { id: string; kind: "beforeOnKourinOpen"; levels: number[] | null; phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" }; subjectFilter: TargetFilter; openCount: number; optional: true } // phaseTurn・subjectFilter・openCount・optional すべて必須。直後に解決する onKourin 効果内の revealHandGroups.groups を引数で受け取り、各グループ最大1枚ずつ手札に加え残りを破棄
```

### 変える場所
- `server/src/types/effectDefTrigger.ts`：`beforeOnKourinOpen` を追加
- `server/src/logic/keywords/kourin.ts`：`resolveKourinTriggers` で `fireTrigger(..., "onKourin", ...)` の直前に、対象スピリットの `onKourin` から `revealHandGroups.groups` を抽出して `beforeOnKourinOpen` を解決し、完了後に `onKourin` を再開する
- `server/src/logic/actions/revealAction.ts`（または `peekHand.ts`）：グループ別最大1枚ずつ回収＋残り破棄の選択ハンドラを追加

### テスト
- 動く：お互いのアタックステップに「ウルトラマンオーブ」が『煌臨時』を発揮する直前に3枚オープンし、指定グループに合うカードを各1枚ずつ回収して直後の『煌臨時』で見せられる／残りは破棄される／使わない選択もできる。
- 動かない：「ウルトラマンオーブ」以外の『煌臨時』や、メインステップの『煌臨時』では誘発しない／同じグループに該当するカード2枚を両方回収することはできない。

### 確かめたいこと
- `CB01-055` が自分のフィールドに2枚以上あるとき、1回の『このスピリットの煌臨時』に対して2枚ぶん連続で使用（計6枚オープン）できるか。
- 3枚オープンした中に、2つのグループの両方に当てはまるカード（例：カード名に「セブン」と「ゼロ」の両方を含むカード等）がある場合、1枚で1グループ分として選ぶか。
- 『このスピリットの煌臨時』を持つがカード指定（`revealHandGroups`）を持たない「ウルトラマンオーブ」が将来出た場合、オープンして3枚とも破棄するだけの使用ができるか。

---

## FC1-7 `CardInstance` 個体別のデッキ横コア

使うカード：`CB01-X04-1`・`CB01-X04-2`（初代ウルトラマン）（1枚・2節）

### 決まり
- `CB01-X04-1` 効果文：「このカードを召喚するとき、自分はボイドからコア3個をデッキの横に置く。デッキの横に置かれているコアは、このスピリットの効果以外に使用できない。」
- `CB01-X04-2` 効果文：「Lv1･Lv2『お互いのエンドステップ』デッキの横にあるコア1個をボイドか自分のネクサスに置く。コアが0個になったとき、相手のスピリット/アルティメット1体を破壊し、このスピリットを手札に戻す。」
- Q12883：「デッキの横に置いたコアは、このスピリットカードの効果を発揮してから『お互いのエンドステップ』が何回行われたかを数えるために使用します。それ以外には使用できませんが、『お互いのエンドステップ』に自分のネクサスに移動したものは、その後、通常のコアと同様に使用できます。」
- Q12884：「いいえ、まとめません。それぞれのスピリットが置いたものとして別々に扱います。」
- Q12885：「このコアを使う効果がなくなったので、ボイドに戻します。」（場を離れたらボイドに戻す）

### 組み合わせで書けない理由
既存の `PlayerState.deckSideCores` はプレイヤー単位の単一カウンタであり、2体目の「初代ウルトラマン」を出したときに別々で管理できず（Q12884）、片方が場を離れたときにその個体の分だけをボイドへ戻す（Q12885）こともできない。個体（`CardInstance`）に持たせる必要がある。

### 足す形
1. `server/src/types/cardInstance.ts`（`CardInstance` に1欄追加）：
```ts
deckSideCores?: number // この個体専用にデッキの横に置かれたコア数（他効果からは使用不可。leaveField で 0 に戻しボイドへ返却）
```
2. `server/src/types/effectDefTrigger.ts`（召喚時配置は既存 `onSummon` ではなく「召喚するとき」＝召喚成立時に初期値を置くため、カード定義に宣言）：
```ts
| { id: string; kind: "initSelfDeckSideCores"; levels: null; count: number } // count 必須。このカードが場に出たときに self.deckSideCores = count を設定
```
3. `server/src/types/effectAction.ts`（エンドステップの1個移動＋0個到達後続）：
```ts
| { type: "spendSelfDeckSideCore"; destOptions: ("void" | "ownNexus")[]; onZero: EffectAction } // destOptions・onZero 必須。self.deckSideCores >= 1 なら1個減らして選択先（void または自分ネクサス1つ）へ置き、結果が 0 なら onZero を解決
```

### 変える場所
- `server/src/types/cardInstance.ts`：`CardInstance` に `deckSideCores?: number` を追加
- `server/src/logic/leaveField.ts`：`leaveField`（`trashUnderCards`・`soulCoreLeavesField` の並び）に `if (inst.deckSideCores) { delete inst.deckSideCores }` を追加（1枚専用の特例にせず、どの個体でも場を離れたら自動でボイドへ戻る入口に乗せる）
- `server/src/logic/summon.ts`：召喚完了時に `initSelfDeckSideCores` を読んで `inst.deckSideCores = count` を初期化
- `server/src/logic/actions/placeCores.ts`：`spendSelfDeckSideCoreHandler` を追加（`self.deckSideCores` を1減らし、ボイドまたは自分のネクサス1つへコア+1。`self.deckSideCores === 0` なら `onZero` を解決）

### テスト
- 動く：召喚時に個体へ3個置かれ、お互いのエンドステップごとに1個をボイドか自分のネクサス（置いた後は通常コアとして使用可）へ移し、3回目（0個）で相手スピリット/アルティメット1体破壊と自身の手札戻しを同時に行う／2体並んだときはそれぞれ別カウントで進む／途中で破壊・消滅・バウンスされた個体の分だけボイドに戻る。
- 動かない：デッキ横のコアはコスト支払いや他効果のコア移動に使えない／自分のネクサスが無いときはボイドのみ選べる。

---

## 決まったこと（2026-12-25。上の「確かめたいこと」への答え）

- **CB01-051-1**：破棄したカードの『アタック時』効果は、Lv の指定に関係なく発揮できる。**カードの効果として発揮するなら Lv は関係なく、スピリットの効果として発揮するなら関係ある**（2026-12-25 ユーザー確認）
- **CB01-X01-2**：トラッシュのカードの『アタック時』効果を**スピリットが得る**ので、書いてある Lv は CB01-X01 自身の Lv で見る（同じ確認から。発揮するのはこのスピリット：Q12877）
- **CB01-008-1**：原因が合体スピリットなら、その合体スピリット1体を破壊する（ブレイヴの効果が原因でも同じ。合体スピリットは1体）
- **CB01-008-2**：フラッシュ効果で破壊されたらフラッシュ効果だけ（Q12809）。原因のマジックカードがどこへ動いていても発揮できる（カードを使うのではなく、同じ効果を発揮する）
- **CB01-055-1**：2枚あれば1枚ずつ使える（ネクサスごとの別の効果。使うかは1枚ごとに選ぶ）。1枚のカードは1つの指定の分にだけ数える（手札で見せるときの Q12852 と同じ数え方）。指定の無い『煌臨時』でも使え、そのときは3枚とも破棄する（`revealHandGroups` の有無で使えるかを変えない）
- **FC1-1**：`perGroupMax: 1` は値が1つしかないので作らない（`groups` だけ）

