// カードが手札に入ってよいかの問い合わせ。行き先が手札なら効く禁止と、トラッシュから戻すときだけ効く禁止を集める（EFFECT_GATE §4 の 5a）
import type { Color, GameState, PlayerId } from "../type"
import { hasGlobalConstraint, opponentCantReturnFromTrashToHand, trashFrozen } from "../../../shared/rules"

export type HandGainFrom = "deck" | "trash" | "revealed" | "field" | "other"

// 手札にカードを加えてよいか。止めるなら理由、よいなら null。
// cause:"rule"（ドロー等のルール処理）は効果ではないので noHandGainByEffect を見ない。
// 止められたカードは「選ばれなかった」扱いで、各経路が自分の残りの行き先へ送る。
// 破壊時に手札へ戻るスピリットは破壊待機でトラッシュに行っていないので from:"field"（2026-10-30 ユーザー確認）
export function handGainDenial(
    state: GameState,
    q: { pid: PlayerId; from: HandGainFrom; cause: "effect" | "rule"; srcColors?: Color[] | undefined },
): string | null {
    if (q.cause === "effect") {
        const srcColors = q.srcColors ?? state.currentEffectSource?.colors
        if (hasGlobalConstraint(state, "noHandGainByEffect", (effect) => {
            const c = effect.constraint
            if (c.type !== "noHandGainByEffect") return false
            if (c.from !== undefined && !c.from.includes(q.from)) return false
            const except = c.exceptSourceColors
            if (except !== undefined && srcColors?.some((col) => except.includes(col))) return false
            return true
        })) return "効果によって手札が増やせない"
    }
    // handGainOnlyInDrawStep（BS19-103）：ドローステップ以外では手札を増やせない。
    // ドローステップのドローはこの関数を通らず draw(fromDrawStep) から来るので、ここを通る経路はすべて止めてよい
    if (hasGlobalConstraint(state, "handGainOnlyInDrawStep")) return "ドローステップ以外で手札を増やせない"
    if (q.from === "trash" && (hasGlobalConstraint(state, "noTrashRecovery") || opponentCantReturnFromTrashToHand(state, q.pid))) {
        return "トラッシュからカードを手札に戻せない"
    }
    if (q.from === "trash" && q.cause === "effect" && trashFrozen(state)) return "トラッシュのカードは効果を受けない"
    return null
}
