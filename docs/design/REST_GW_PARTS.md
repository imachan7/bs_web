# 残り41枚 足りない部品の一覧（BSC34・CB09〜CB12）

- `docs/design/REST_GW_PLAN.md` で出てきた足りない部品 **14件**（`F-RG-1`〜`F-RG-14`）。既存部品の組み合わせで書けない理由と設計の案をまとめた（設計の確定は実装単位の担当で決める）
- BS48〜BS51・CB09〜CB12 で追加済みの部品（`server/src/types/` に実在するもの）は数えていない

| 番号 | 使うカード | 今ある部品で書けない理由 | 案 |
|:--|:--|:--|:--|
| F-RG-1 | BSC34-001 | `ActivatedCondition` に自分の神話ブレイヴがある条件が無い（`ownFamilyCountAtLeast` 等はスピリット/ネクサス向けで神話ブレイヴを見ない）。 | `ActivatedCondition` に `{ ownSagaBrave: true }`（または汎用 `{ count: EffectCounter; atLeast: number }`）を足す案。 |
| F-RG-2 | BSC34-005 | `onMilledFromDeck` はターン中保護（`thenProtectDeckThisTurn`）しか無く、ゲーム中ずっと相手のデッキ破棄効果を防ぐ枝が無い（`BSC3435_PARTS.md` の `F3435-1` と同種だが `effectDefMilled.ts` に未実装）。 | `onMilledFromDeck` に `thenProtectDeckGame?: true` を足し、破棄された瞬間に残りの破棄も止めて `duration:"game"` の `noDeckMill`（`by:"opponent"`）を積む案（Q12322〜Q12324）。 |
| F-RG-3 | BSC34-008 | `costMod`（`mode:"replace"`）にカード名部分一致（`nameContains`）が無く、`accelCostMod`（`mode:"replace"`）にカード名部分一致と手元対象（`zones`）が無い。 | `costMod` と `accelCostMod` に `nameContains?: string` を足し、`accelCostMod` にも `zones?: ("hand" | "tegamoto")[]` を足す案。 |
| F-RG-4 | BSC34-008・BSC34-009 | `battleWon` の `condition` は `{ ownFieldOnlyColor }` しか無く、自分の神話ブレイヴがある条件を書けない。 | `battleWon.condition` に `{ ownSagaBrave: true }`（または `AuraCondition` 共通の軸）を足す案。 |
| F-RG-5 | BSC34-011 | `selfCostAs` の `condition` は `{ anyBraveOnField: true }` と `{ ownLifeAtMost: number }` しか無く、「自分の指定1色の神話ブレイヴがある間（手札のみ）」を書けない（Q12330・Q12331）。 | `selfCostAs.condition` に `{ ownSagaBrave: { onlyColor?: Color }; handOnly?: true }` を足す案。 |
| F-RG-6 | BSC34-013 | `freeSummonFromHandOnDiscarded` の `by` は `"ownEffect"` や `{ ownGrandwalkerSkill }` のみで、「カード名に指定語を含む自分のスピリットの効果で破棄されるとき」の絞り込みが無い。 | `freeSummonFromHandOnDiscarded.by` に `{ ownSpiritNameContains: string }` を足す案。 |
| F-RG-7 | BSC34-013 | `timedEffect` の `unblockable`（`fromMaxCostSelf:true`）には `whileOpponentSpiritsNone` しか持続条件が無く、「自分の神話ブレイヴがある間」の動的チェックが無い（フラッシュで神話ブレイヴが離れたら解除される）。 | `unblockable` に `whileOwnSagaBrave?: true` を足し、ブロック宣言時に毎回判定する案。 |
| F-RG-8 | BSC34-019 | `onBattleDestroy` は合体スピリット自身が破壊したときしか拾えずBP上限絞り込みも無いため、アタック中のバトルで他の自分の効果やBP比べによってBP6000以下の相手スピリット/アルティメットが破壊されたケース（Q20975・Q20976）を書けない。 | `triggered`（`onAttack`）から張るバトル中監視アクション（条件に合う相手スピリット/アルティメットが破壊されたらバトル終了時に `action` を実行・ターン1回）を足す案。 |
| F-RG-9 | BSC34-X06 | `fieldEvent` に `ownSpiritBlocked` や `ownSpiritDeclaredBlock` はあるが、「自分のスピリットがブロックされなかったとき」のイベントが無い（`onUnblocked` はアタックしているスピリット自身の誘発のみ）。 | `fieldEvent` に `"ownSpiritUnblocked"` を足し、ブロック不成立の確定箇所から発火する案。 |
| F-RG-10 | CB12-019 | `onLeaveField` の条件には `selfLeftByOpponentEffect`（相手の効果のみ・バトル破壊除外）しか無く、バトル破壊も含む「相手によってフィールドを離れるとき」（Q14064）を書けない。 | `triggered.condition`（`onLeaveField` 用）に `{ selfLeftByOpponent: true }` を足す案。 |
| F-RG-11 | CB12-CP03 | `globalConstraint` の `coresProtected` で `side:"opponent"` の枝は `armorChecked` を書けず、`armorChecked:true` の枝は `side:"both"`＋`onlyOpponentOfSource:true` 固定のため、「疲労状態の相手のスピリット/アルティメットすべて（【重装甲：緑】で防げる）」（Q23833〜Q23837）を正確に書けない。 | `coresProtected` の `armorChecked:true` 枝で `side:"opponent"`（`onlyOpponentOfSource` 任意）を許す案。 |
| F-RG-12 | CB11-019 | `destroyBpThresholdBonus` は場の常時効果のみで、期間つき効果（`PlayerRuleDef`）に「このターンの間、自分の【アクセル】やバースト効果も含む数値BP破壊効果の上限を+Nする」（Q23817）が無い。 | `PlayerRuleDef` に `{ type: "destroyBpThresholdBonusForPid"; amount: number }` を足し、BP破壊上限の計算で合算する案。 |
| F-RG-13 | CB10-053 | `freeSummonFromHandOnOwnSummoned`（`when:"spiritSummoned"`）は `spiritName` の完全一致しか無く、「カード名に『フォーゼ』を含む自分のスピリットが召喚されたとき」を書けない。 | `freeSummonFromHandOnOwnSummoned`（`when:"spiritSummoned"`）に `nameIncludes?: string`（`spiritName` と排他）を足す案。 |
| F-RG-14 | CB10-XX01 | 相手の創界神ネクサス・フィールド・リザーブ・トラッシュの4領域を横断して、相手が合計4個残るようにコアを選んでボイドに置き、お互いの効果で防げない処理（【タイムベント】、Q13965〜Q13967）を書けるアクションが無い。 | `EffectAction` に `{ type: "reduceOpponentCoresToTotal"; keepTotal: number; zones: ("grandwalker" | "field" | "reserve" | "trash")[]; unpreventable: true }` のような専用アクションを足し、ソウルコアはボイド対象外・【影武者】/【煌空蝉】による対象変更で合計4個にできなければ「することで」全体不発として扱う案。 |
