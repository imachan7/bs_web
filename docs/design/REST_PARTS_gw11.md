# BS50-010・BS50-X03 の部品（2026-12-31 設計。処理順は BS50_PLAN_gw.md の 010-1〜2・X03-1〜2）

## BS50-010 龍星皇メテオヴルムX
1. **【激突X】**：`shared/keywords.ts` に `gekitotsuX`（ラベル「激突X」。表示だけ。【激突】とは別。Q7901）。
   `effectGrant`（`target:"ownAll"`。スピリットだけ）を2つ書く。
   - ① `onAttack`：`timedEffect` の `opponentMustBlock`（`includeUltimate:true`・`duration:"battle"`・self）。CB07-006-e1 と同じ。
   - ② **足りない部品**：`TriggerEvent` に `onBlockerGone`（このスピリットのアタックをブロックしたスピリット/アルティメットが消滅/破壊されたとき、アタックしたスピリットが発揮する）を足す。action は `lifeCrush` 1個・`dest:"trash"`。
   - 発火する場所は、BS36-X06 の「ブロックしたスピリットが消滅/破壊されたとき」と同じ所にする。BP を比べた破壊・効果による破壊・消滅のどれでも発火する。手札やデッキに戻ったときは発火しない。
   - 同じ BP で両方が破壊されても発火する（Q7903）。アタックしたスピリットが場を離れた後でも、付与されていた効果を失わないようにする。どう運ぶかは引数か action に入れる（一時的な欄に書いて後で読む形にしない）。
   - 破壊されてもフィールドに残ったときは、ほかの「破壊されたとき」と同じ扱い（消滅・破壊が確定した後に集める。`finishDestroyBatch` の `collectLeftByOwnCause` と同じ時点）。
   - このカードが2枚あれば合計2個（Q7902）。`uniqueByName` は付けない。
2. **煌臨元の召喚と【煌臨中】**：`kourinOriginFreeSummon`（`levels:[2,3]`・`pay:"free"`・自分のアタックステップ）に `stackedCountsAsKourin?: { duration: "turn" }` を足す。
   - 召喚したときだけ、重ねた側のスピリットに `TimedContent` `{ type:"countsAsKourin" }`（ターンの間）を記録する。
   - `instIsKourin` がこれも読む（`timedEffectsDisabled` と同じく、写しを個体に持たせて読む）。【煌臨中】を見る所は全部 `instIsKourin` を通っているので、ほかは変えない。通っていない所を見つけたら報告する。
   - 煌臨元カードの枚数を数える効果（`selfKourinOrigins` など）は増えない（【煌臨中】として扱うだけ）。
   - 召喚するかは『煌臨時』より先に選ぶ（Q7904）。召喚後も『煌臨時』は発揮できる（Q7905）。[ソウルコア]を置いて Lv2 でなくなったら発揮できない（Q7907）。今の `kourinOriginFreeSummon` は「重ねる直前」のレベルで判定するので、Q7907 と合うかを最初に確かめ、合わなければ実装せずに報告する。

テスト（part2338・2339）
- 2338：ブロックした相手を効果で破壊／消滅／同じ BP で相打ち／2枚で2個／手札に戻すと減らない／【激突】持ちとは数えない／アルティメットのアタックには付かない。
- 2339：召喚した後も【煌臨中】の効果が働く／次のターンには働かない／召喚しなければ（煌臨元が残っていれば）今までどおり／Q7907。

## BS50-X03 歴戦騎士ドルク・エヴィデンス（次の依頼）
1. **手札からの無効化**：`magicNegate` に `fromHand?: { summonAfter: "free" }` を足す。`findMagicNegateSource` が自分の手札のカードも見る。
   - `handUseNegate` に `flashOnly?: true`（フラッシュ効果だけ）を足す。判定は `handUseNegateApplies` の1か所。`zones:"handOrTegamoto"`・`maxCardCost:null`。
   - `cost` に `{ exhaustOwnGrandwalker: { name } }` を足す（名前が合う回復状態の自分の創界神ネクサス1つ。複数なら自分が選ぶ）。
   - 無効にしたカードはトラッシュに置き、払ったコストは戻さない（Q7989・Q7992）。《煌臨》は[ソウルコア]も動かず「《煌臨》するとき」も発揮しない（Q7991）。【神速】と「1コスト支払って召喚できる」は召喚コストを払う前に無効になる（Q7994）。【Ｕハンド】は対象外（Q7990）。
   - 無効にしたら、このカードをコストを支払わずに召喚する（強制）。
2. **3枚同時アタック**：`globalConstraint` に `coAttackCountOverride`（`grandwalkerName`・`max:3`）を足し、`coAttackerInstanceId` を `coAttackerInstanceIds: string[]` に変える（読む所は ATTACK_SIDES.md の監査表の全部）。ブロックは1枚だけのまま。成立後は発生源が消えても続く（Q7995）。
