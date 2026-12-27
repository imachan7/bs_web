// ソウルコアの居場所の判定（docs/design/SOULCORE.md §8.1 部品 A・B・E）。
// 継続効果の条件（AuraCondition）・if の条件（IfCond）・誘発の条件・filter の軸は
// すべてここの判定関数1つを通す。居場所の正は PlayerState.soulCore のポインタで、
// 個体の soulCoreOn はその写し（moveSoulCore だけが両方を書く）。
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { SoulCoreZoneCond } from "../../server/src/types/soulCoreCond"
import type { Board } from "../board"
import { card } from "../cardDb"
import { cardHasTeam, hostsOf } from "./level"
import { activeConstraints, soulCoreToTrashBlocked } from "./constraints"
import { unknownCondition } from "../unknownCondition"

// この個体（合体中のブレイヴならホスト）に実物の[ソウルコア]が置かれているか（支払い・コア除去の計算用。F46-27 の「置かれているものとして扱う」は含めない）
export function instanceHasPhysicalSoulCore(board: Board, inst: CardInstance): boolean {
    // 写し（soulCoreOn）が立っていればそれで足りる。ポインタは合体中のブレイヴ→ホストの解決に使う
    if (inst.soulCoreOn === true) return true
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const soul = board.players[pid].soulCore
        if (soul?.zone !== "instance") continue
        if (soul.instanceId === inst.instanceId) return true
        if (hostsOf(board.players[pid], inst).some((h) => h.instanceId === soul.instanceId || h.soulCoreOn === true)) return true
    }
    return false
}

let checkingTreatedSoulCore = false

// この個体（合体中のブレイヴならホスト）に[ソウルコア]が置かれているか（部品 A・B 共通＋F46-27 の「置かれているものとして扱う」）
export function instanceHasSoulCore(board: Board, inst: CardInstance): boolean {
    if (instanceHasPhysicalSoulCore(board, inst)) return true
    if (checkingTreatedSoulCore) return false
    checkingTreatedSoulCore = true
    try {
        for (const pid of ["p1", "p2"] as PlayerId[]) {
            const p = board.players[pid]
            if (p.field.spirits.some((s) => s.instanceId === inst.instanceId) || p.field.ultimates.some((u) => u.instanceId === inst.instanceId)) {
                if (activeConstraints(board, pid, inst, false).some((c) => c.type === "treatedAsHavingSoulCore")) return true
                break
            }
        }
    } finally {
        checkingTreatedSoulCore = false
    }
    return false
}

// 直近の《継召》（exTrashReduction）で除外したカードのうち、指定チーム（CardData.team）所属が
// count枚以上か（26系「この継召で【X】を持つカードをN枚以上除外していたなら」）。
// 除外したカードは公開情報なので Board で判定できる（#1529。材料は Board.keishoExcludedCardIds）
export function keishoExcludedTeamAtLeast(board: Board, spec: { team: string; count: number }): boolean {
    const n = (board.keishoExcludedCardIds ?? []).filter((id) => cardHasTeam(card(id), spec.team)).length
    return n >= spec.count
}

// 発生源自身に[ソウルコア]が置かれているか（部品 A。発生源が無い解決では不成立）
export function selfHasSoulCore(board: Board, inst: CardInstance | null | undefined): boolean {
    return inst !== null && inst !== undefined && instanceHasSoulCore(board, inst)
}

// 自分／相手の[ソウルコア]が指定の場所にあるか（部品 E）。
// zone:"field" はスピリット・アルティメット・ネクサスの上（ポインタの instance）、"life" はライフ（【封印中】）、"removed" はゲームから除外（F9）
export function soulCoreInZone(
    board: Board,
    pid: PlayerId,
    spec: SoulCoreZoneCond,
): boolean {
    // whose／zone は文字列 union なので switch で列挙し、値を足して判定を書き忘れたら
    // 型検査で落とす（#1523 PR5）
    let targetPid: PlayerId
    switch (spec.whose) {
        case "own":
            targetPid = pid
            break
        case "opponent":
            targetPid = pid === "p1" ? "p2" : "p1"
            break
        default: {
            const _exhaustive: never = spec.whose
            return unknownCondition("SoulCoreZoneCond.whose", _exhaustive)
        }
    }
    const soul = board.players[targetPid].soulCore
    if (soul === null || soul === undefined) return false
    switch (spec.zone) {
        case "field":
            return soul.zone === "instance"
        case "reserve":
        case "trash":
        case "life":
        case "removed":
            return soul.zone === spec.zone
        default: {
            const _exhaustive: never = spec.zone
            return unknownCondition("SoulCoreZoneCond.zone", _exhaustive)
        }
    }
}

// 行き先 to に応じて、指定の場所（リザーブ／トラッシュ／場の個体）から取り除けるコアの総数を返す。
// ボイド／ライフ行きは[ソウルコア]を動かせないため1引く（SOULCORE.md §1・§4）
export function removableCoresAt(
    board: Board,
    pid: PlayerId,
    source: { kind: "reserve" } | { kind: "trash" } | { kind: "instance"; inst: CardInstance },
    to: "reserve" | "trash" | "void" | "life",
): number {
    const player = board.players[pid]
    // opponentNoSoulCoreToTrash（BS49-073・BS51-075）：トラッシュ行きでも[ソウルコア]は数えない
    const toVoidOrLife = to === "void" || to === "life" || (to === "trash" && soulCoreToTrashBlocked(board, pid))
    if (source.kind === "reserve") {
        const hasSoul = player.soulCore?.zone === "reserve"
        return Math.max(0, player.reserve - (toVoidOrLife && hasSoul ? 1 : 0))
    }
    if (source.kind === "trash") {
        const hasSoul = player.soulCore?.zone === "trash"
        return Math.max(0, player.trashCores - (toVoidOrLife && hasSoul ? 1 : 0))
    }
    const hasSoul = instanceHasPhysicalSoulCore(board, source.inst)
    return Math.max(0, source.inst.cores - (toVoidOrLife && hasSoul ? 1 : 0))
}
