// 回復の禁止（globalConstraint・playerRule・timedEffect の内容で共通）。判定は shared/rules/cantRefresh.ts の1か所
import type { CardType, ResolvedTargetFilter } from "../type"
import type { Pierce } from "../../../shared/rules/pierce"

export type CantRefreshDef = {
    type: "cantRefresh"
    side?: "own" | "opponent" // globalConstraint のときだけ読む。発生源の持ち主から見た陣営。省略＝両陣営（playerRule は timedEffect の side）
    cardType?: "spirit" | "nexus" | "grandwalker" // 省略＝スピリット。ネクサスの回復をスピリット限定の効果文で止めないため。grandwalker は創界神ネクサス専用（W49-18。BS49-10thX03-3）
    target?: ResolvedTargetFilter
    by?: "step" | "effect" // 省略＝リフレッシュステップと効果の両方。効果文が「リフレッシュステップ以外で」「リフレッシュステップで」と言い分ける
    effectSource?: { types?: CardType[] } // 効果による回復のときの発生源の種別。省略＝すべての効果
    pierce?: Pierce // 耐性の貫通（S1。BS49-RV005・Q7841）
}
