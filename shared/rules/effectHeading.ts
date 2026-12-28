// 効果の見出し（『このスピリットのアタック時』『ブロック時』）と、その書き換え（アタックシフト等）。
// 見出しは2つの読み方をする（2026-11-13 ユーザー確定。HANDOFF §1。#505）:
//   printedSides … 印刷された見出し。「『〜時』効果は発揮されない」（月光姫マーニ等）が見る（Q20010／Q24529／Q24751）
//   firesAs      … 書き換えを足した見出し。いつ発揮するか・借用・付与・再発揮が見る
// アタック／ブロック間の書き換えはすべて「追加」で、元の見出しでも発揮する（Q24527 アタックシフト・Q1953 ドラグノ近衛兵・Q24677 ブレイブチャージ）。
// 『召喚時』→『アタック時』（summonTriggersAsAttackGrant。SD36-004）だけは置き換えで、召喚時は不発・
// 召喚時効果を持たない扱いになる（Q19756〜Q19759）。印刷の側そのものは変えない
import { noteCoverage } from "../coverage"
import type { CardInstance, EffectDef, PlayerId, TriggerEvent, WhileCombined } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { instKind, effectSources, currentLevel, instColors, instIsCombined } from "./level"
import { cardNameContains } from "./targetFilter"
import { entryActive } from "./effectStop"
import { matchesFamilyFilter, spiritHasKeyword } from "./keywordState"
import { timedRecordsOn } from "./constraints"
import { ownColorSymbolsMet } from "./rensa"

export type HeadingSide = "attack" | "block"
type Headed = { trigger: TriggerEvent; heading?: "attack" | "block" | "attackOrBlock"; id?: string; whileCombined?: WhileCombined }
export type HeadingRewrites = { blockToAttack: boolean; attackToBlock: boolean; combinedAttackToBlock: boolean; summonToAttack: boolean }

// 見出しが『合体アタック時』か。データ上は『アタック時』の【合体時】と同じ形なので、印刷文で見分ける（両方の見出しを持つカードは無い）
export function isCombinedAttackEntry(e: { id?: string; whileCombined?: WhileCombined }): boolean {
    return e.whileCombined !== undefined && e.id !== undefined && card(e.id.slice(0, e.id.lastIndexOf("-e"))).effect.includes("合体アタック時")
}

export function printedSides(e: Headed): HeadingSide[] {
    if (e.trigger === "onAttack") return ["attack"]
    if (e.trigger === "onBlock") return ["block"]
    if (e.heading === "attackOrBlock") return ["attack", "block"]
    return e.heading !== undefined ? [e.heading] : []
}

// 効果エントリ1件の印刷された見出し。誘発のほか、見出しつきの常時効果（aura.heading）も持つ
export function entryPrintedSides(e: EffectDef): HeadingSide[] {
    if (e.kind === "triggered") return printedSides(e)
    return e.kind === "aura" && e.aura.heading !== undefined && e.aura.heading !== "battle" ? [e.aura.heading] : []
}

export function firesAs(e: Headed, rw: HeadingRewrites): HeadingSide[] {
    const sides = printedSides(e)
    const out = new Set(sides)
    if (rw.blockToAttack && sides.includes("block")) out.add("attack")
    if (sides.includes("attack") && (rw.attackToBlock || (rw.combinedAttackToBlock && isCombinedAttackEntry(e)))) out.add("block")
    return [...out]
}

// 誘発 event が起きたとき、e がその側（side）の効果として発揮するか。
// アタック宣言・ブロック宣言は onAttack／onBlock のどちらの見出しのエントリも候補にし、書き換え後の側で絞る。
// 結果連動型（onBattleWin 等）は trigger が一致し、見出しがあれば発揮した側（side）で絞る（旧 battleRole）
export function firesAt(e: Headed, event: TriggerEvent, side: HeadingSide | undefined, rw: HeadingRewrites): boolean {
    // 『召喚時』→『アタック時』は置き換え：召喚時には発揮せず、アタック宣言でだけ発揮する（Q19756）
    if (e.trigger === "onSummon") return rw.summonToAttack ? event === "onAttack" : event === "onSummon"
    const declaration = event === "onAttack" || event === "onBlock"
    if (declaration ? e.trigger !== "onAttack" && e.trigger !== "onBlock" : e.trigger !== event) return false
    if (side === undefined || printedSides(e).length === 0) return true
    return firesAs(e, rw).includes(side)
}

// 「『〜時』効果は発揮されない」の照合に使う、印刷された見出しの誘発名。見出しの無いものは trigger のまま。
// 『アタック時／ブロック時』の両方を持つ見出しは、いま発揮している側で読む
export function printedTrigger(e: Headed, side: HeadingSide | undefined, rw?: HeadingRewrites): TriggerEvent {
    // 『召喚時』が『アタック時』に変更されている間は『アタック時』効果として扱う。
    // 『召喚時』効果は発揮されない、という封じには掛からない（Q19757・Q19758）
    if (e.trigger === "onSummon" && rw?.summonToAttack) return "onAttack"
    const sides = printedSides(e)
    if (sides.length === 0) return e.trigger
    const s = sides.length === 1 || side === undefined ? sides[0]! : side
    return s === "attack" ? "onAttack" : "onBlock"
}

export function sideOf(event: TriggerEvent, battleRole: "attacker" | "blocker" | undefined): HeadingSide | undefined {
    if (event === "onAttack") return "attack"
    if (event === "onBlock") return "block"
    return battleRole === "attacker" ? "attack" : battleRole === "blocker" ? "block" : undefined
}

export function headingRewritesOn(board: Board, ownerPid: PlayerId, inst: CardInstance): HeadingRewrites {
    // BP計算（eachBpAura → headingActiveOn）からも呼ばれるため、triggerSwap を含まない記録は matchesTarget（maxBp 等）を走らせずに弾く
    const timed = timedRecordsOn(board, inst, true, (r) => r.content.some((c) => c.type === "triggerSwap")).flatMap((r) => r.content)
    return {
        blockToAttack: timed.some((c) => c.type === "triggerSwap" && c.from === "onBlock") || blockTriggersAsAttack(board, ownerPid, inst),
        attackToBlock: timed.some((c) => c.type === "triggerSwap" && c.from === "onAttack") || attackTriggersAsBlock(board, ownerPid, inst, false),
        combinedAttackToBlock: attackTriggersAsBlock(board, ownerPid, inst, true),
        summonToAttack: summonTriggersAsAttack(board, ownerPid, inst),
    }
}

// kind:"summonTriggersAsAttackGrant"（発生源の持ち主の、指定色のスピリットに効く。SD36-004）
function summonTriggersAsAttack(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    if (instKind(inst) !== "spirit") return false
    const colors = instColors(inst)
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "summonTriggersAsAttackGrant") continue
            if (!entryActive(board, ownerPid, source, effect, level)) continue
            if (effect.turn === "own" && ownerPid !== board.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === board.turnPlayer) continue
            if (!effect.colors.some((c) => colors.includes(c))) continue
            noteCoverage(effect, "summonTriggersAsAttackGrant")
            return true
        }
    }
    return false
}

// kind:"blockTriggersAsAttackGrant"（発生源の持ち主のスピリットに効く。kinds に "ultimate" を含む発生源があるときだけアルティメットにも効く。BS29-069）
function blockTriggersAsAttack(board: Board, ownerPid: PlayerId, inst: CardInstance): boolean {
    const kind = instKind(inst) === "ultimate" ? "ultimate" : "spirit"
    for (const source of effectSources(board, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "blockTriggersAsAttackGrant") continue
            if (!entryActive(board, ownerPid, source, effect, level)) continue
            if (effect.whileOwnBurstSet === true && !board.players[ownerPid].burstSet) continue
            if (effect.condition && !ownColorSymbolsMet(board, ownerPid, source, effect, effect.condition.ownColorSymbolsAtLeast)) continue
            if (effect.phaseTurn) {
                const { phase, turn } = effect.phaseTurn
                if (board.phase !== phase) continue
                if (turn === "own" && ownerPid !== board.turnPlayer) continue
                if (turn === "opponent" && ownerPid === board.turnPlayer) continue
            }
            if (effect.familyFilter && !matchesFamilyFilter(board, ownerPid, inst, effect.familyFilter)) continue
            // kinds 省略時はスピリットだけ（現行どおり。「スピリット」の効果なのでアルティメットの『ブロック時』は書き換えない。ULTIMATE_PLAN B1。BS25-X01-2）
            if (effect.kinds !== undefined ? !effect.kinds.includes(kind) : kind === "ultimate") continue
            noteCoverage(effect, "blockTriggersAsAttackGrant")
            return true
        }
    }
    return false
}

// kind:"attackTriggersAsBlockGrant"。target:"anyAll" は両陣営のスピリットに効くので両プレイヤーの発生源を見る。
// phaseTurn は発生源の持ち主基準（『相手のアタックステップ』＝発生源の持ち主が非ターンプレイヤー）
function attackTriggersAsBlock(board: Board, ownerPid: PlayerId, inst: CardInstance, combinedOnly: boolean): boolean {
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(board, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "attackTriggersAsBlockGrant" || (effect.combinedOnly === true) !== combinedOnly) continue
                if (combinedOnly && (instKind(inst) !== "spirit" || !instIsCombined(inst))) continue
                if (effect.nameContains !== undefined && !cardNameContains(inst, effect.nameContains)) continue
                if (!entryActive(board, sourcePid, source, effect, level)) continue
                if (effect.target === "ownAll" && sourcePid !== ownerPid) continue
                if (effect.target === "self" && source.instanceId !== inst.instanceId) continue
                if (effect.phaseTurn) {
                    const { phase, turn } = effect.phaseTurn
                    if (board.phase !== phase) continue
                    if (turn === "own" && sourcePid !== board.turnPlayer) continue
                    if (turn === "opponent" && sourcePid === board.turnPlayer) continue
                }
                if (effect.familyFilter && !matchesFamilyFilter(board, ownerPid, inst, effect.familyFilter)) continue
                noteCoverage(effect, "attackTriggersAsBlockGrant")
                if (effect.keywordFilter && !spiritHasKeyword(board, ownerPid, inst, effect.keywordFilter)) continue
                return true
            }
        }
    }
    return false
}
