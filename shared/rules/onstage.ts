// 【オンステージ】のように「アタックのかわりに使う」起動能力（timing:"attackInstead"）の使用枠。
// サーバー（validateActivateAbility）とクライアント（activatableAbilitiesOf）で同じ判定を共有する。
import type { CardInstance, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { cantActByTimed, hasGlobalConstraint, instCantAttackByCost, instCantAttackByFewOwnSpirits, instCantAttackByOpponentCost, instCostCantAct, instSingleCoreCantAct, timedCantAttackByCost } from "./constraints"
import { attackHandDiscardRequirement, instCantAttack } from "./attack"
import { currentLevel, effectSources } from "./level"
import { entryActive } from "./effectStop"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"

// 公式にこの枠の条件を定めた記録は無い。アタック宣言のかわりに使うので、アタックを宣言できない個体には使わせない読み（2026-12-04 実装役。要確認）。
// アタックの通行料（リザーブのコア）は払わないので見ない。手札破棄（F31-9）だけは Q26951 で要る
export function attackInsteadDenial(board: Board, pid: PlayerId, inst: CardInstance): string | null {
    if (board.turnPlayer !== pid || board.phase !== "attack") return "自分のアタックステップではありません"
    if (board.battle) return "バトルの解決中です"
    if (board.turn === 1) return "先攻1ターン目はアタックできません"
    if (inst.isRested) return "疲労しているためアタックできません"
    if (cantActByTimed(board, inst)) return "このターンの間、このスピリットはアタックできません"
    if (instCantAttack(board, pid, inst)) return "このスピリットはアタックできません"
    if (currentLevel(inst).level < 1) return "レベル1未満のためアタックできません"
    if (instSingleCoreCantAct(board, pid, inst) || (inst.cores === 1 && hasGlobalConstraint(board, "singleCoreCantAttack"))) return "コア1個しか置いていないスピリットはアタックできません"
    if (instCostCantAct(board, inst) || instCantAttackByOpponentCost(board, pid, inst) || instCantAttackByCost(board, inst) || timedCantAttackByCost(board, pid, inst)) return "コストによりアタックできません"
    if (instCantAttackByFewOwnSpirits(board, pid, inst)) return "自分のフィールドのスピリットが少ないためアタックできません"
    // F31-9：アタックするかわりの効果にも手札破棄が要る（Q26951）。破棄できる手札が足りなければ使えない
    const discard = attackHandDiscardRequirement(board, pid, inst)
    if (discard.eligibleHandIndices.length < discard.count) return "手札を破棄できないためアタックできません"
    return null
}

// 【オンステージ】の戻しを疲労で代えられる発生源（globalConstraint "onstageReturnSubstitute"。BSC18-039-1・BSC23-X02-2）。
// 使える候補をすべて返す（発生源を疲労させる側とオンステージ主体を疲労させる側が両方あるときは両方返す）。
// 同じ restTarget（かつ同じカード名）の重複は先頭の1つにまとめる。
// Lv・condition（selfHasSoulCore など）は entryActive、時間帯はエントリの phase／turn をここで見る
export function onstageSubstituteOptions(
    board: Board,
    pid: PlayerId,
    host: CardInstance,
): { source: CardInstance; restTarget: "self" | "subject" }[] {
    const out: { source: CardInstance; restTarget: "self" | "subject" }[] = []
    const seen = new Set<string>()
    for (const inst of effectSources(board, pid)) {
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "onstageReturnSubstitute") continue
            const restTarget = effect.constraint.restTarget ?? "self"
            if (restTarget === "self" && inst.isRested) continue
            if (restTarget === "subject" && host.isRested) continue
            if (!entryActive(board, pid, inst, effect, level)) continue
            // globalConstraint の phase／turn は entryActive が見ないので読み側で見る（lifeGuard と同じ）
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (pid === board.turnPlayer)) continue
            noteCoverage(effect, "globalConstraint")
            const key = restTarget === "subject" ? "subject" : `self:${card(inst.cardId).type}:${card(inst.cardId).name}`
            if (seen.has(key)) continue
            seen.add(key)
            out.push({ source: inst, restTarget })
        }
    }
    return out
}

// 【アーマー進化】の「自分のスピリット1体を手札に戻す」を疲労で代えられる発生源（globalConstraint "armorShinkaReturnSubstitute"。CB05-056-e3 Q23761）。
// 自分のスピリットが0体でも使える。同じカード名の重複は先頭の1つにまとめる
export function armorShinkaSubstituteSources(board: Board, pid: PlayerId): CardInstance[] {
    const out: CardInstance[] = []
    const seen = new Set<string>()
    for (const inst of effectSources(board, pid)) {
        if (inst.isRested) continue
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "armorShinkaReturnSubstitute") continue
            if (!entryActive(board, pid, inst, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (pid === board.turnPlayer)) continue
            noteCoverage(effect, "globalConstraint")
            const key = `${card(inst.cardId).type}:${card(inst.cardId).name}`
            if (seen.has(key)) continue
            seen.add(key)
            out.push(inst)
        }
    }
    return out
}

export function onstageSubstituteSource(board: Board, pid: PlayerId): CardInstance | undefined {
    for (const inst of effectSources(board, pid)) {
        if (inst.isRested) continue
        const level = currentLevel(inst).level
        for (const effect of card(inst.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "onstageReturnSubstitute") continue
            if ((effect.constraint.restTarget ?? "self") !== "self") continue
            if (!entryActive(board, pid, inst, effect, level)) continue
            if (effect.phase !== undefined && board.phase !== effect.phase) continue
            if (effect.turn !== undefined && effect.turn !== "both" && (effect.turn === "own") !== (pid === board.turnPlayer)) continue
            noteCoverage(effect, "globalConstraint")
            return inst
        }
    }
    return undefined
}
