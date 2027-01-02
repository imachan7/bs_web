// 継続効果（シンボル追加・シンボル固定・Lv 変更）の「〜の間」の条件の判定
import { grandwalkersCondMet } from "../../../../shared/rules/grandwalker"
import { battleSides, isAttacking } from "../../../../shared/rules/battleSides"
import { ownColorSymbolsMet, rensaIgnoresCondition } from "../../../../shared/rules/rensa"
import { selfHasSoulCore, soulCoreInZone } from "../../../../shared/rules/soulCore"
import { countEffectCounter } from "../EffectModules"
import type { CardInstance, EffectAction, EffectDef, GameState, PlayerId } from "../../type"
import { unknownCondition } from "../../../../shared/unknownCondition"
import { currentLevel, getCard, log, opponentOf } from "../GameState"
import { entryActive, entryConditionMet } from "../../../../shared/rules/effectStop"
import { continuousEffectReaches } from "../../../../shared/rules/resistance"
import { noteCoverage } from "../../../../shared/coverage"
import { matchesPick } from "../actions/revealAction"
import { bravesOf, checkAuraCondition, effectSources, instColors, instHasColor, cardNameContains, cardNameIs, isCombinedWithSymbollessBrave, matchesFamilyFilter, matchesTarget, fieldCandidates, spiritHasFamily, opponentFieldColorCount, ownAllSpiritsHaveFamily, ownAllUltimatesHaveFamily, ownFieldOnlySelfAndNamed, ownSymbolColorCount, ownTeamAtLeast, rokutenSymbolColorCount } from "../../../../shared/rules"

// kind:"symbolAddGrant" の condition 判定（#1523 PR4）。末尾の網羅検査で、型に軸を足して
// 判定を書き忘れると型検査が落ちる。effect は【連鎖】の条件無視（count 軸）を見るために渡す。
// selfHasSoulCore は entryActive を通らないため、ここで読む（SD30-X01-3）
export function symbolAddGrantConditionMet(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "symbolAddGrant" }>,
    cond: NonNullable<Extract<EffectDef, { kind: "symbolAddGrant" }>["condition"]>,
): boolean {
    const player = state.players[pid]
    if ("ownFieldHasBraveInSpiritState" in cond) {
        // BS13-006炎獣ファイオリックLv2-3：持ち主のフィールドにスピリット状態のブレイヴがいる間だけ有効
        return player.field.spirits.some((sp) => getCard(sp.cardId).type === "brave")
    } else if ("ownBurstSet" in cond) {
        // BS16-063釣魂台：発生源の持ち主が自分のバーストエリアにカードをセットしている間だけ有効
        return player.burstSet
    } else if ("selfHasSoulCore" in cond) {
        return selfHasSoulCore(state, source)
    } else if ("soulCoreIn" in cond) {
        return soulCoreInZone(state, pid, cond.soulCoreIn)
    } else if ("ownHandAtMost" in cond) {
        return player.hand.length <= cond.ownHandAtMost
    } else if ("ownMagicUsedThisTurn" in cond) {
        const pick = cond.ownMagicUsedThisTurn
        return (state.magicIdsUsedThisTurn?.[pid] ?? []).some((id) => matchesPick(id, pick))
    } else if ("combinedWithSymbollessBrave" in cond) {
        // BS19-040【合体時】Lv3：発生源自身がシンボルを持たないブレイヴと合体している間だけ有効
        return isCombinedWithSymbollessBrave(state, pid, source)
    } else if ("keywordSpirit" in cond) {
        return checkAuraCondition(state, pid, cond)
    } else if ("grandwalkers" in cond) {
        return checkAuraCondition(state, pid, cond, source)
    } else if ("count" in cond) {
        if (effect.keyword === "rensa" && rensaIgnoresCondition(state, pid, source)) return true
        const v = countEffectCounter(state, pid, opponentOf(pid), source, cond.count, undefined)
        if (cond.atLeast !== undefined && v < cond.atLeast) return false
        if (cond.atMost !== undefined && v > cond.atMost) return false
        return true
    }
    const _exhaustive: never = cond
    return unknownCondition("symbolAddGrant", _exhaustive)
}

// kind:"symbolFix" の condition 判定（BS35 F12）。末尾の網羅検査で、型に軸を足して判定を書き忘れると型検査が落ちる
export function symbolFixConditionMet(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    cond: NonNullable<Extract<EffectDef, { kind: "symbolFix" }>["condition"]>,
    keyword?: string,
): boolean {
    const player = state.players[pid]
    if ("ownBurstSet" in cond) {
        return player.burstSet
    } else if ("selfHasSoulCore" in cond) {
        return selfHasSoulCore(state, source)
    } else if ("soulCoreIn" in cond) {
        return soulCoreInZone(state, pid, cond.soulCoreIn)
    } else if ("ownSymbolColorsAtLeast" in cond) {
        const colors = keyword === "rokutenRensha" ? rokutenSymbolColorCount(state, pid) : ownSymbolColorCount(player)
        return colors >= cond.ownSymbolColorsAtLeast
    } else if ("ownFieldOnlySelfAndNamed" in cond) {
        return ownFieldOnlySelfAndNamed(state, pid, source, cond.ownFieldOnlySelfAndNamed.nameContains)
    } else if ("ownSpiritNameCountAtLeast" in cond) {
        const { nameContains, count } = cond.ownSpiritNameCountAtLeast
        let n = 0
        for (const s of player.field.spirits) if (cardNameContains(s, nameContains)) n += 1
        return n >= count
    } else if ("ownSpiritNameAttacking" in cond) {
        if (!state.battle || battleSides(state).attackerPid !== pid) return false
        return player.field.spirits.some((s) => isAttacking(state, s.instanceId) && cardNameIs(s, cond.ownSpiritNameAttacking))
    } else if ("grandwalkers" in cond) {
        return grandwalkersCondMet(state, pid, source, cond.grandwalkers)
    } else if ("combinedWithName" in cond) {
        return bravesOf(player, source).some((b) => cardNameIs(b, cond.combinedWithName))
    } else if ("count" in cond || "opponentCardMatches" in cond) {
        return checkAuraCondition(state, pid, cond, source)
    }
    const _exhaustive: never = cond
    return unknownCondition("symbolFix", _exhaustive)
}

// kind:"levelAs" の condition 判定（#1523 PR4）。末尾の網羅検査で、型に軸を足して判定を
// 書き忘れると型検査が落ちる。effect は【連鎖】の条件無視（ownColorSymbolsAtLeast 軸）を
// 見るために渡す。selfHasSoulCore は entryActive と同じ読み（entryConditionMet）でここでも
// 判定する。sourceMinLevel／sourceLevels 指定時は entryActive を通らないため、ここで判定
// しないとこの軸が黙って素通りする（現行データにその組み合わせは0枚。#1523 PR5 で塞いだ）
export function levelAsConditionMet(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "levelAs" }>,
    cond: NonNullable<Extract<EffectDef, { kind: "levelAs" }>["condition"]>,
): boolean {
    const player = state.players[pid]
    if ("maxOwnSpirits" in cond) {
        return player.field.spirits.length <= cond.maxOwnSpirits
    } else if ("ownFieldHasFamily" in cond) {
        // 鼠人チューリヒ：発生源の持ち主のフィールドに指定系統を持つスピリットがいる間有効
        const family = cond.ownFieldHasFamily
        return player.field.spirits.some((s) => spiritHasFamily(state, pid, s, family))
    } else if ("ownSpiritCountBelowOpponent" in cond) {
        // BS08ダークチュンポポLv2：自分のスピリットの体数が相手より少ない間だけ有効
        return player.field.spirits.length < state.players[opponentOf(pid)].field.spirits.length
    } else if ("ownSpiritMatches" in cond) {
        const filter = cond.ownSpiritMatches
        return fieldCandidates(player, filter).some((s) => matchesTarget(state, pid, s, filter, source.instanceId))
    } else if ("ownBurstSet" in cond) {
        // SD06-003ワン・ケンゴー：自分がバーストをセットしている間だけ有効
        return player.burstSet
    } else if ("ownLifeAtLeast" in cond) {
        // BS15-016闇騎士ガウェイン：自分のライフが3以上の間だけ有効
        return player.life >= cond.ownLifeAtLeast
    } else if ("opponentTrashAtLeast" in cond) {
        return state.players[opponentOf(pid)].trashCards.length >= cond.opponentTrashAtLeast
    } else if ("ownAllSpiritsHaveFamily" in cond) {
        return ownAllSpiritsHaveFamily(state, pid, cond.ownAllSpiritsHaveFamily)
    } else if ("ownAllUltimatesHaveFamily" in cond) {
        return ownAllUltimatesHaveFamily(state, pid, cond.ownAllUltimatesHaveFamily)
    } else if ("ownTeamAtLeast" in cond) {
        return ownTeamAtLeast(state, pid, cond.ownTeamAtLeast, getCard(source.cardId).type)
    } else if ("opponentFieldColorsAtLeast" in cond) {
        // BS15共通器：BS15-047パンクマウス
        return opponentFieldColorCount(state, pid, cond.spiritsOnly === true) >= cond.opponentFieldColorsAtLeast
    } else if ("ownColorSymbolsAtLeast" in cond) {
        // 【連鎖：条件《青シンボル》】[青][青]：自分のフィールドの指定色のシンボルがN個以上の間だけ（BS25-X01-2）
        return ownColorSymbolsMet(state, pid, source, effect, cond.ownColorSymbolsAtLeast)
    } else if ("selfHasSoulCore" in cond) {
        return entryConditionMet(state, pid, source, cond)
    } else if ("grandwalkers" in cond) {
        return grandwalkersCondMet(state, pid, source, cond.grandwalkers)
    } else if ("anyFieldHasColorSpirit" in cond) {
        // 斬竜刀のガイ：自分か相手のどちらかのフィールドに指定色のスピリットがいる間有効
        const color = cond.anyFieldHasColorSpirit
        const anySpirits = [...state.players.p1.field.spirits, ...state.players.p2.field.spirits]
        return anySpirits.some((s) => instHasColor(s, color))
    } else if ("count" in cond) {
        return checkAuraCondition(state, pid, cond, source)
    }
    const _exhaustive: never = cond
    return unknownCondition("levelAs", _exhaustive)
}

// C13B-3（CB13-078）：effectStop の symbolsZero:true 分を symbolsZeroContinuous に書き戻す
export function applyEffectStopSymbolsZero(state: GameState): void {
    for (const sourcePid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, sourcePid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "effectStop") continue
                if (effect.stop.side !== "both" || !("printedCostIn" in effect.stop) || effect.stop.symbolsZero !== true) continue
                if (!entryActive(state, sourcePid, source, effect, level)) continue
                const src = {
                    pid: sourcePid,
                    type: getCard(source.cardId).type,
                    colors: instColors(source),
                    instanceId: source.instanceId,
                    cardId: source.cardId,
                }
                for (const pid of ["p1", "p2"] as PlayerId[]) {
                    const field = state.players[pid].field
                    for (const inst of [...field.spirits, ...field.combinedBraves, ...field.nexuses]) {
                        const c = getCard(inst.cardId)
                        const kind: "spirit" | "brave" | "nexus" | null =
                            c.type === "spirit" ? "spirit" : c.type === "brave" ? "brave" : c.type === "nexus" ? "nexus" : null
                        if (kind === null || !effect.stop.kinds.includes(kind)) continue
                        if (!effect.stop.printedCostIn.includes(c.cost)) continue
                        if (!matchesFamilyFilter(state, pid, inst, effect.stop.family)) continue
                        if (pid !== sourcePid && !continuousEffectReaches(state, pid, inst, src)) continue
                        inst.symbolsZeroContinuous = true
                        noteCoverage(effect, "effectStop")
                    }
                }
            }
        }
    }
}

// C13B-14（CB13-079）：期間つき「カード名に nameContains を含むものとして扱う」をプレイヤー対象で登録する
export function placeNameContainsAs(
    state: GameState,
    owner: PlayerId,
    opp: PlayerId,
    sourceName: string,
    action: Extract<EffectAction, { type: "timedEffect" }>,
    record: (entry: { content: Extract<EffectAction, { type: "timedEffect" }>["content"]; target: { kind: "player"; pid: PlayerId }; until: Extract<EffectAction, { type: "timedEffect" }>["duration"]; ownerPid: PlayerId }) => void,
): void {
    const content = action.content.filter((c) => c.type === "nameContainsAs")
    if (content.length === 0) return
    const pids: PlayerId[] = action.side === "both" ? ["p1", "p2"] : [action.side === "own" ? owner : opp]
    for (const pid of pids) {
        record({ content, target: { kind: "player", pid }, until: action.duration, ownerPid: owner })
    }
    const first = content[0]!
    if (first.type === "nameContainsAs") {
        log(state, `${sourceName}：このターンの間、対象のカードはカード名に「${first.nameContains}」を含むものとして扱う。`)
    }
}

// C13B-14（CB13-079）：プレイヤー対象の期間つき nameContainsAs（zones に "field" を含む）を場のスピリットの namesAsContinuous へ書き戻す
export function applyTimedNameContainsAs(state: GameState): void {
    for (const rec of state.timedEffects) {
        if (rec.target.kind !== "player") continue
        const pid = rec.target.pid
        const player = state.players[pid]
        for (const c of rec.content) {
            if (c.type !== "nameContainsAs" || !c.zones.includes("field")) continue
            for (const spirit of player.field.spirits) {
                if (!matchesFamilyFilter(state, pid, spirit, c.family)) continue
                if (!spirit.namesAsContinuous) spirit.namesAsContinuous = []
                if (!spirit.namesAsContinuous.includes(c.nameContains)) {
                    spirit.namesAsContinuous.push(c.nameContains)
                }
            }
        }
    }
}
