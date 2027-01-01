// ライフを減らす処理への制限。GlobalConstraintDef（場にいる発生源）と PlayerRuleDef（timedEffect の playerRule）の両方に
// type:"lifeGuard" で入る。判定は shared/rules/lifeGuard.ts
import type { CardType, ResolvedTargetFilter } from "../type"

type LifeGuardCommon = {
    type: "lifeGuard"
    side?: "own" | "opponent" // globalConstraint のときだけ読む。発生源の持ち主から見て守られる側（省略＝両陣営）。playerRule は積まれた側が守られる
    from?: "attack" | "effect" // 止める原因（省略＝アタック・効果・コスト支払いすべて）。effect はコスト支払いを含まない
    sourceSelf?: true // ライフを減らすのが発生源自身のときだけ（BS48-10thX03。置くときに sourceInstanceId へ結ぶ）
    sourceGrandwalker?: true // ライフを減らすのが創界神ネクサス（nexusKind:"grandwalker"）のときだけ（BS50-061。【転神】中も種別は創界神ネクサス）
    sourceInstanceId?: string // sourceSelf の結び付け先（内部用。カードデータには書かない）
    source?: ResolvedTargetFilter // ライフを減らすスピリット（アタッカー、または効果の発生源のスピリット）の絞り込み。発生源がスピリットでない減少には当たらない
    byOpponentOnly?: true // 減らす側が守られる側の相手のときだけ
    effectSource?: { sourceTypes?: CardType[] } // from:"effect" のとき、効果の発生源のカード種別
}

// 軸はすべて AND。「A または B」は lifeGuard を2つ並べて書く（1つにすると AND になる）。
// 0にならない（floor:1）・減らない／上限（max）・相対減算（reduce）は別物なので判別共用体で混ぜられない形にしてある
export type LifeGuardDef =
    | (LifeGuardCommon & {
          max?: number // 減らせる量の上限。0＝減らない
          per?: "attack" | "spirit" | "spiritOrNexus" | "spiritPerAttack" | "sourceWhileActive" | "turnTotal" // max の数え方。attack（既定）＝1回の減少ごと。spirit＝減らすスピリット1体のそのターンの累計（CardInstance.lifeDealtThisTurn）。spiritOrNexus＝減らすスピリット1体・ネクサス1つごとのそのターンの累計（F47-13・BS47-080・Q19536〜Q19538）。spiritPerAttack＝1回のアタック（バトル）ごとに、スピリット1体から効果分も含めた合計（BattleState.lifeDealtByInstance。回復して再アタックすれば新しいバトルで数え直す。Q7072・Q7073。アルティメットは対象外）。sourceWhileActive＝発生源（スピリット・アルティメット）ごとに、この制限が効いている間に当たった減少だけのそのターンの累計（lifeDealtGuardedThisTurn。globalConstraint のときだけ）。turnTotal＝効果ごとに、この制限が効いている間に当たった全発生源の合計（PlayerState.lifeGuardTurnTotalUsed。globalConstraint のときだけ。BS39-063）
          total?: true // max を、記録してから（期間つき効果として積まれてから）の合計の上限にする。playerRule だけで意味を持つ（2026-11-11 ユーザー確認：SD01-039）
          used?: number // total のとき、記録に持つ消費量。ターン終了で記録ごと消える
          floor?: number // この値を下回らない（0にならない＝1）
          reduce?: never
      })
    | (LifeGuardCommon & {
          reduce: number // F5253-42（BS53-CP03）：減るコアの数を相対的に -reduce 個する（複数あれば加算）
          max?: never
          per?: never
          total?: never
          used?: never
          floor?: never
      })
