// ライフのコアの出入り（#1498。十二神皇編【封印】の準備）
// ライフからコアを外す入口はここ1つ。ライフに[ソウルコア]があるときの扱いは
// 公式 Q988（【封印】で自分の[ソウルコア]を自分のライフに置く）・Q990・Q991・Q22727・Q22728 で決まる。
import { noteCoverage } from "../../../shared/coverage"
import { nexusInstances } from "../../../shared/rules/grandwalker"
import type { CardInstance, CardType, EffectAction, GameState, PlayerId } from "../type"
import { activeConstraints, coresToOpponentReserveGoToTrash, hasGlobalConstraint, hostsOf, isAttacking, timedContentsFor, timedPlayerRules } from "../../../shared/rules"
import { unknownCondition } from "../../../shared/unknownCondition"
import { stampSoulCorePlaced } from "./soulCore"
import { requestChoice } from "./targeting"

// F-R8（BS42-CP01-3）：このターンの間、自分のスピリットの効果で相手のライフのコアが減るとき、減らすコアを +N 個する
export function spiritEffectLifeLossBonus(state: GameState, actorPid: PlayerId, srcType: CardType | undefined): number {
    if (srcType !== "spirit") return 0
    return timedPlayerRules(state, actorPid).reduce((sum, rule) => sum + (rule.type === "spiritEffectLifeLossBonusForPid" ? rule.amount : 0), 0)
}

// 継続効果（BS35-073・SD42-011 等）：相手のライフが減るとき、リザーブではなくボイド（redirectedVoid）またはトラッシュ（trash）へ振り替える（Q22727・Q22728）
export function opponentLifeDamageRedirectDest(state: GameState, victimPid: PlayerId): "redirectedVoid" | "trash" | null {
    let dest: "redirectedVoid" | "trash" | null = null
    hasGlobalConstraint(state, "opponentLifeDamageToVoid", (effect, pid, source) => {
        if (pid === victimPid) return false
        if (effect.phase !== undefined && state.phase !== effect.phase) return false
        if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (state.turnPlayer === pid)) return false
        if (effect.constraint.type !== "opponentLifeDamageToVoid") return false
        if (effect.constraint.whileAttacking) {
            const isAtk = isAttacking(state, source.instanceId) || hostsOf(state.players[pid], source).some((h) => isAttacking(state, h.instanceId))
            if (!isAtk) return false
        }
        if (effect.constraint.dest === "void") {
            dest = "redirectedVoid"
            return true
        }
        if (effect.constraint.dest === "trash") {
            dest = "trash"
            noteCoverage(effect, "globalConstraint") // 真を返さない（ボイド行きが優先）ので、共通の記録に乗らない
            return false
        }
        unknownCondition("opponentLifeDamageToVoid.dest", effect.constraint.dest)
        return false
    })
    return dest
}

type LifeEffectSource = { pid: PlayerId; type: CardType | undefined; inst: CardInstance | null; cardId?: string }

// 相手のライフのコアを「リザーブ／トラッシュへ」置く場面で、行き先がボイドまたはトラッシュに変わるか（アタック・効果の全経路の入口。Q17984・Q17985・Q8119）。
// source＝ライフを減らしたスピリット（持ち主つき）。lifeDamageToVoid の付与はそのスピリットのアタックにも効果にも効く。
// originalDest:"trash" は includeEffect:true の lifeDamageToVoid だけ反応し、excludeSoulCore:true のときは
// redirectedVoidOrTrash を返して[ソウルコア]を元のトラッシュへ残す（BS51-RV001）
// effectSource＝効果でライフを減らす経路だけが渡す発生源。渡されたときだけ、
// 「相手のリザーブに置かれるコアすべてはトラッシュに置かれる」（BS12-X02・BS42-018）も見る。
// アタックで減ったライフは効果ではないので、battleResolve は渡さない。
// ソウルコアは takeLifeCores の redirectedVoid でリザーブへ回る（trash はトラッシュへ置ける）
export function lifeCoresRedirectDest(
    state: GameState,
    victimPid: PlayerId,
    source: { pid: PlayerId; inst: CardInstance } | null,
    originalDest?: "reserve",
    effectSource?: LifeEffectSource,
): "redirectedVoid" | "trash" | null
export function lifeCoresRedirectDest(
    state: GameState,
    victimPid: PlayerId,
    source: { pid: PlayerId; inst: CardInstance } | null,
    originalDest: "reserve" | "trash",
    effectSource?: LifeEffectSource,
): "redirectedVoid" | "redirectedVoidOrTrash" | "trash" | null
export function lifeCoresRedirectDest(
    state: GameState,
    victimPid: PlayerId,
    source: { pid: PlayerId; inst: CardInstance } | null,
    originalDest: "reserve" | "trash" = "reserve",
    effectSource?: LifeEffectSource,
): "redirectedVoid" | "redirectedVoidOrTrash" | "trash" | null {
    if (originalDest === "trash") {
        if (source === null || source.pid === victimPid) return null
        const matched = activeConstraints(state, source.pid, source.inst).find(
            (c): c is Extract<typeof c, { type: "lifeDamageToVoid" }> => c.type === "lifeDamageToVoid" && c.includeEffect === true,
        )
        if (!matched) return null
        return matched.excludeSoulCore === true ? "redirectedVoidOrTrash" : "redirectedVoid"
    }
    const globalDest = opponentLifeDamageRedirectDest(state, victimPid)
    if (globalDest === "redirectedVoid") return "redirectedVoid"
    if (source !== null && source.pid !== victimPid && activeConstraints(state, source.pid, source.inst).some((c) => c.type === "lifeDamageToVoid")) {
        return "redirectedVoid"
    }
    if (effectSource !== undefined) {
        const timedTo = timedContentsFor(state, victimPid).flatMap((c) => (c.type === "lifeDamageCoresTo" && c.alsoByEffect === true ? [c.to] : [])).at(-1)
        if (timedTo === "void") return "redirectedVoid"
        if (timedTo === "trash") return "trash"
    }
    if (
        effectSource !== undefined &&
        coresToOpponentReserveGoToTrash(state, victimPid, effectSource.type, {
            pid: effectSource.pid,
            inst: effectSource.inst,
            ...(effectSource.cardId !== undefined ? { cardId: effectSource.cardId } : {}),
            ...(effectSource.inst ? { instanceId: effectSource.inst.instanceId } : {}),
        })
    ) {
        return "trash"
    }
    return globalDest
}

// 効果の発生源がスピリットのときだけ、lifeCoresRedirectToVoid の source にする
export function spiritLifeSource(pid: PlayerId, srcType: CardType | undefined, self: CardInstance | null): { pid: PlayerId; inst: CardInstance } | null {
    return srcType === "spirit" && self ? { pid, inst: self } : null
}

// void＝元からボイドに置く効果（Q991：[ソウルコア]は置けない）。
// redirectedVoid＝行き先を変える効果でボイドになった場合（Q22727・Q22728：[ソウルコア]はリザーブへ）
// redirectedVoidOrTrash＝トラッシュ行きのライフ減少をボイドに変える効果で[ソウルコア]が対象外のとき（[ソウルコア]はトラッシュへ。BS51-RV001）
export type LifeCoreDest = "reserve" | "trash" | "void" | "redirectedVoid" | "redirectedVoidOrTrash" | "instance"

// ライフにある通常のコアの数（[ソウルコア]がライフにあれば1個引く）
export function normalLifeOf(state: GameState, pid: PlayerId): number {
    const player = state.players[pid]
    return player.soulCore?.zone === "life" ? Math.max(0, player.life - 1) : player.life
}

// ライフから n 個外すとき、持ち主に「[ソウルコア]を含めるか」を聞く必要があるか（Q990・Q991・Q22728）。
// 対話ありで、ライフに通常コアと[ソウルコア]の両方があり、通常コアだけで n 個足りるときだけ聞く
export function needsLifeSoulChoice(
    state: GameState,
    pid: PlayerId,
    n: number,
    dest: LifeCoreDest,
): boolean {
    if (!state.interactiveTargets) return false
    if (dest === "void" || n <= 0) return false
    const player = state.players[pid]
    if (player.soulCore?.zone !== "life") return false
    return player.life - 1 >= n
}

// 効果アクションでライフからコアを外すときの[ソウルコア]選択（soulCoreInclusionDecision のライフ版）。
// 答えは action.soulChoiceTarget:"life" の再入（chosenOption）で戻る。
// 戻り値: true=含める / false=含めない / "asked"=聞いて中断した（呼び出し側はただちに抜ける）
export function lifeSoulInclusionDecision(
    state: GameState,
    actorPid: PlayerId,
    targetPid: PlayerId,
    n: number,
    dest: LifeCoreDest,
    action: Extract<EffectAction, { soulChoiceTarget?: string }>,
    self: CardInstance | null,
    sourceName: string,
    chosenOption: string | undefined,
): boolean | "asked" {
    if (action.soulChoiceTarget === "life" && chosenOption !== undefined) {
        return chosenOption.includes("[ソウルコア]を含める")
    }
    if (!needsLifeSoulChoice(state, targetPid, n, dest)) return false
    const options =
        dest === "redirectedVoid"
            ? ["[ソウルコア]は残す（通常コアをボイドへ）", "[ソウルコア]を含める（リザーブへ）"]
            : dest === "redirectedVoidOrTrash"
              ? ["[ソウルコア]は残す（通常コアをボイドへ）", "[ソウルコア]を含める（トラッシュへ）"]
              : ["[ソウルコア]は残す", "[ソウルコア]を含める"]
    requestChoice(
        state,
        actorPid,
        `${sourceName}：ライフからコアを外す際、[ソウルコア]を含めますか？`,
        [],
        false,
        { ...action, soulChoiceTarget: "life" },
        self,
        "option",
        options,
        targetPid,
    )
    return "asked"
}

// ライフからコアを n 個外す。数（life）を減らし、[ソウルコア]を外したときはその所在を dest へ動かす。
// 行き先の数（reserve・trashCores・個体の cores）を増やすのは呼び出し側。増やす数は戻り値の taken を使う。
// redirectedVoid で soulTaken が true のときは、[ソウルコア]1個だけリザーブへ置き、残りの taken-1 個がボイド行き。
// 数は呼び出し側が動かす分担なので、所在はポインタだけを移す（moveSoulCore を通すと数が二重に動く）
export function takeLifeCores(
    state: GameState,
    pid: PlayerId,
    n: number,
    dest: LifeCoreDest,
    opts?: { soulFromLife?: boolean; toInstanceId?: string },
): { taken: number; soulTaken: boolean; soulToReserve: boolean } {
    if (dest === "instance" && opts?.toInstanceId === undefined) {
        throw new Error('takeLifeCores: dest:"instance" には toInstanceId が必須')
    }
    const player = state.players[pid]
    const soulInLife = player.soulCore?.zone === "life"
    const normal = soulInLife ? player.life - 1 : player.life
    let taken: number
    let soulTaken = false
    if (dest === "void") {
        // [ソウルコア]はボイドに置けないので外さない（Q991）
        taken = Math.min(n, normal)
    } else if (normal < n) {
        // 通常のコアで足りなければ[ソウルコア]も外す（redirectedVoid も Q22727 で外してリザーブへ）
        taken = Math.min(n, player.life)
        soulTaken = soulInLife && taken > normal
    } else {
        taken = n
        // 通常のコアで足りるときは、持ち主が選んだときだけ[ソウルコア]を外す（Q990・Q22728）
        soulTaken = soulInLife && opts?.soulFromLife === true && taken >= 1
    }
    if (taken < 0) taken = 0
    player.life -= taken
    if (soulTaken) {
        if (dest === "instance") {
            const toInstanceId = opts!.toInstanceId!
            player.soulCore = { zone: "instance", instanceId: toInstanceId }
            const inst = findFieldInstance(state, toInstanceId)
            if (inst) {
                inst.soulCoreOn = true
                stampSoulCorePlaced(inst)
            }
        } else if (dest === "redirectedVoid") {
            // 行き先を変える効果でも[ソウルコア]はボイドに置けずリザーブへ（Q22727）
            player.soulCore = { zone: "reserve" }
        } else if (dest === "redirectedVoidOrTrash") {
            // トラッシュ行きのライフ減少で[ソウルコア]がボイド振り替えの対象外（BS51-RV001）
            player.soulCore = { zone: "trash" }
        } else if (dest === "reserve" || dest === "trash") {
            player.soulCore = { zone: dest }
        }
    }
    const soulToReserve = soulTaken && (dest === "reserve" || dest === "redirectedVoid")
    return { taken, soulTaken, soulToReserve }
}

// 置き先の個体を場から探す（soulCoreOn の写し用。場にいない個体へ置く経路では写しは付けられない）
function findFieldInstance(state: GameState, instanceId: string): CardInstance | undefined {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const f = state.players[pid].field
        const hit =
            f.spirits.find((x) => x.instanceId === instanceId) ??
            f.ultimates.find((x) => x.instanceId === instanceId) ??
            nexusInstances(state.players[pid]).find((x) => x.instanceId === instanceId) ??
            f.combinedBraves.find((x) => x.instanceId === instanceId)
        if (hit) return hit
    }
    return undefined
}
