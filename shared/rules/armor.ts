// 装甲・重装甲・超装甲・ブレイヴ耐性の判定（constraints.ts から分割。効果が届くかは resistance の boardResistanceAgainst を通す）
import type { CardInstance, Color, EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { ownFieldSymbolColors } from "../cost"
import { noteCoverage, noteGrantedFrom } from "../coverage"
import { timedKeywords, timedRecordsOn } from "./constraints"
import { hasSourceTypePierce, pierces, type ArmorName, type Pierce } from "./pierce"
import { effectActiveOnBoard, entryActive } from "./effectStop"
import { keywordGrantTargetMatches } from "./keywordState"
import { battlerOwnerOf, bravesOf, currentLevel, effectActiveOn, effectSources, instEffectsSuppressed } from "./level"

// untargetableByOpponentと異なり範囲効果（destroy{all}/exhaust{all}等）にも効く「効果を受けない」判定。
// srcType が spirit/magic のときのみ判定する（ネクサスの効果・自分自身の効果は通す。BS04ワルキューレ・ヒルド）
// ⚠️ **これは boardResistanceAgainst の内部実装**。個別に呼ぶと他の耐性軸が抜けるので、
// 効果が届くかを判定したい箇所は resistanceAgainst（サーバー）か boardResistanceAgainst を通すこと。
// ⚠️ 原則 boardResistanceAgainst の内部実装。**直接呼んでよいのはバトル文脈だけ**
// （【呪撃】を装甲で防ぐ判定と、reviveOnDestroy の byBattleVsArmorColor＝「装甲の色の相手に
// バトルで破壊されたとき」。どちらも『効果が届くか』ではなく装甲の色そのものを問う判定）
// 期間つきキーワードの装甲判定（F53A-8：ignoreSourceTypes があるときは付与元種別で貫通する）
function timedArmorMatches(board: Board, inst: CardInstance, keyword: ArmorName, sourceColors: Color[], pierce?: Pierce): boolean {
    if (!hasSourceTypePierce(pierce)) {
        return timedKeywords(board, inst).some((k) => k.keyword === keyword && (k.colors?.some((c) => sourceColors.includes(c)) ?? false))
    }
    return timedRecordsOn(board, inst, false, (r) => r.content.some((c) => c.type === "keyword")).some(
        (r) =>
            !pierces(pierce, keyword, r.sourceType) &&
            r.content.some((c) => c.type === "keyword" && c.keyword === keyword && (c.colors?.some((col) => sourceColors.includes(col)) ?? false)),
    )
}

function grantedArmorMatchesWithPierce(board: Board, inst: CardInstance, keyword: "armor" | "heavyArmor" | "superArmor", sourceColors: Color[], pierce: Pierce): boolean {
    const instPid = battlerOwnerOf(board, inst)
    const instIsUlt = board.players[instPid].field.ultimates.includes(inst)
    for (const source of effectSources(board, instPid)) {
        if (pierces(pierce, keyword, card(source.cardId).type)) continue
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "keywordGrant" || effect.keyword !== keyword) continue
            if (instIsUlt && !effect.filter?.kinds?.includes("ultimate")) continue
            if (!instIsUlt && effect.filter?.kinds !== undefined && !effect.filter.kinds.includes("spirit")) continue
            if (!entryActive(board, instPid, source, effect, sourceLevel)) continue
            if (!keywordGrantTargetMatches(board, instPid, source, effect, inst)) continue
            if (!(effect.colors ?? []).some((c) => sourceColors.includes(c))) continue
            noteCoverage(effect, "keywordGrant")
            return true
        }
    }
    return false
}

export function hasArmorAgainst(board: Board, inst: CardInstance, sourceColors: Color[] | undefined, pierce?: Pierce): boolean {
    if (sourceColors === undefined || sourceColors.length === 0) return false
    // 「効果すべてを失い、新たに得ることもない」（BS12-081 メロディアスハープ）は、付与された装甲も持たない
    if (instEffectsSuppressed(inst)) return false
    const level = currentLevel(inst).level
    if (!pierces(pierce, "armor", card(inst.cardId).type)) {
        const staticArmor = card(inst.cardId).effects.find(
            (e) =>
                e.kind === "keyword" &&
                e.keyword === "armor" &&
                effectActiveOnBoard(board, battlerOwnerOf(board, inst), inst, e, level) &&
                (e.colors?.some((c) => sourceColors.includes(c)) ?? false),
        )
        if (staticArmor) {
            noteCoverage(staticArmor, "keyword")
            return true
        }
    }
    // 一時付与の装甲（インビンシブルシールド）
    if (timedArmorMatches(board, inst, "armor", sourceColors, pierce)) {
        return true
    }
    // 継続付与の装甲（kind:"keywordGrant"のkeyword:"armor"。refreshLevelAsOverridesが
    // armorColorsGrantedへ毎回再計算する。BS05白夜の虚空Lv2：転召持ちに装甲：赤/紫/緑/白）
    if (!(inst.armorColorsGranted ?? []).some((c) => sourceColors.includes(c))) return false
    if (hasSourceTypePierce(pierce) && pierces(pierce, "armor", card(inst.cardId).type)) {
        return grantedArmorMatchesWithPierce(board, inst, "armor", sourceColors, pierce!)
    }
    noteGrantedFrom(inst, "keyword")
    return true
}

// 【重装甲】。装甲との差は**ブレイヴの効果も防ぐ**ことだけ（アルティメットの効果はどちらも防げない。
// 発生源種別の除外は呼び出し側＝resistance.ts の判定表が持つ）。判定の形は hasArmorAgainst と同じ。
// ⚠️ 装甲とは別枠（KEYWORD_INCLUDES に入れない。2026-09-03 ユーザー確認。docs/design/BS12_PLAN.md §1）。
// 一時付与の重装甲は BS12 に無いので tempKeywords は見ない（必要になったら足す）
export function hasHeavyArmorAgainst(inst: CardInstance, sourceColors: Color[] | undefined, board?: Board, pierce?: Pierce): boolean {
    if (sourceColors === undefined || sourceColors.length === 0) return false
    // 「効果すべてを失い、新たに得ることもない」（BS12-081 メロディアスハープ）は、付与された装甲も持たない
    if (instEffectsSuppressed(inst)) return false
    const level = currentLevel(inst).level
    if (!pierces(pierce, "heavyArmor", card(inst.cardId).type)) {
        const staticHeavyArmor = card(inst.cardId).effects.find(
            (e) =>
                e.kind === "keyword" &&
                e.keyword === "heavyArmor" &&
                (board !== undefined ? effectActiveOnBoard(board, battlerOwnerOf(board, inst), inst, e, level) : effectActiveOn(inst, e, level)) &&
                (e.colors?.some((c) => sourceColors.includes(c)) ?? false),
        )
        if (staticHeavyArmor) {
            noteCoverage(staticHeavyArmor, "keyword")
            return true
        }
    }
    // 毎回算出ぶん（合体中のブレイヴが持つ静的【重装甲】のホストへの反映と、【重装甲：可変】＝colorsFrom:"selfColors"）。
    // refreshLevelAsOverrides が heavyArmorColorsGranted へ都度再構築する
    if (!(inst.heavyArmorColorsGranted ?? []).some((c) => sourceColors.includes(c))) return false
    if (board !== undefined && hasSourceTypePierce(pierce) && pierces(pierce, "heavyArmor", card(inst.cardId).type)) {
        return grantedArmorMatchesWithPierce(board, inst, "heavyArmor", sourceColors, pierce!)
    }
    noteGrantedFrom(inst, "keyword")
    return true
}

// スピリット inst の【重装甲】（付与された色も含む）の色と相手スピリットの色が一致するか。
// reviveOnDestroy の byBattleVsHeavyArmorColor（BS13-067）と fieldEvent の blockerMatchesOwnHeavyArmor（F51-19・BS51-054）で共用する
export function matchesOwnHeavyArmorColor(board: Board, inst: CardInstance, opponentColors: Color[] | undefined): boolean {
    return hasHeavyArmorAgainst(inst, opponentColors, board)
}

// 【超装甲】（BS25）。装甲との差は**アルティメットの効果も防ぐ**ことだけ（shared/rules/resistance.ts）。
// ブレイヴの効果は装甲と同じく防がない。付与（keywordGrant）は hasArmorAgainst の armorColorsGranted と違い
// ここで直接走査する（BS25-067 の付与先にアルティメットがいるため、field.spirits だけの再構築経路に載せられない）
export function hasSuperArmorAgainst(board: Board, inst: CardInstance, sourceColors: Color[] | undefined, pierce?: Pierce): boolean {
    if (sourceColors === undefined || sourceColors.length === 0) return false
    // 「効果すべてを失い、新たに得ることもない」（BS12-081 メロディアスハープ）は、付与された装甲も持たない
    if (instEffectsSuppressed(inst)) return false
    const level = currentLevel(inst).level
    if (!pierces(pierce, "superArmor", card(inst.cardId).type)) {
        const staticSuper = card(inst.cardId).effects.find(
            (e) =>
                e.kind === "keyword" &&
                e.keyword === "superArmor" &&
                effectActiveOnBoard(board, battlerOwnerOf(board, inst), inst, e, level) &&
                (e.colors?.some((c) => sourceColors.includes(c)) ?? false),
        )
        if (staticSuper) {
            noteCoverage(staticSuper, "keyword")
            return true
        }
    }
    if (timedArmorMatches(board, inst, "superArmor", sourceColors, pierce)) {
        return true
    }
    // 毎回算出ぶん（合体中のブレイヴが持つ静的【超装甲】のホストへの反映・【超装甲：可変】＝colorsFrom:"selfColors"・
    // armorEffectiveGrant の写し）。refreshLevelAsOverrides が superArmorColorsGranted へ都度再構築する
    if (!pierces(pierce, "superArmor", card(inst.cardId).type) && (inst.superArmorColorsGranted ?? []).some((c) => sourceColors.includes(c))) {
        noteGrantedFrom(inst, "keyword")
        return true
    }
    // 継続付与の【超装甲】（kind:"keywordGrant"のkeyword:"superArmor"。BS25-067）
    const instPid = battlerOwnerOf(board, inst)
    const instIsUlt = board.players[instPid].field.ultimates.includes(inst)
    // 発生源自身にも掛かる（P14-35：合体しているこのスピリット自身も含む。Q19862）
    for (const source of effectSources(board, instPid)) {
        if (pierces(pierce, "superArmor", card(source.cardId).type)) continue
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "keywordGrant" || effect.keyword !== "superArmor") continue
            if (instIsUlt && !effect.filter?.kinds?.includes("ultimate")) continue
            if (!instIsUlt && effect.filter?.kinds !== undefined && !effect.filter.kinds.includes("spirit")) continue
            if (!entryActive(board, instPid, source, effect, sourceLevel)) continue
            if (!keywordGrantTargetMatches(board, instPid, source, effect, inst)) continue
            if (!(effect.colors ?? []).some((c) => sourceColors.includes(c))) continue
            noteCoverage(effect, "keywordGrant")
            return true
        }
    }
    return false
}

// 【超重装甲】（BS36・Q5950）。相手の指定色の全カード種別（スピリット/アルティメット/ブレイヴ/ネクサス/マジック）の
// 効果を受けない。発生源種別の除外は呼び出し側＝resistance.ts の判定表が持つ（全種別を防ぐため除外なし）。
// 静的・一時付与・合体中ブレイヴ・継続付与（keywordGrant）をすべて board から直接走査する
function superHeavyMatchesColors(
    board: Board,
    instPid: PlayerId,
    effect: Extract<EffectDef, { kind: "keyword" }>,
    sourceColors: Color[],
): boolean {
    if (effect.colorsFrom === "opponentFieldSymbols") {
        const opp: PlayerId = instPid === "p1" ? "p2" : "p1"
        const oppColors = ownFieldSymbolColors(board, opp)
        return sourceColors.some((c) => oppColors.has(c))
    }
    return effect.colors?.some((c) => sourceColors.includes(c)) ?? false
}

export function hasSuperHeavyArmorAgainst(board: Board, inst: CardInstance, sourceColors: Color[] | undefined, pierce?: Pierce): boolean {
    if (sourceColors === undefined || sourceColors.length === 0) return false
    if (instEffectsSuppressed(inst)) return false
    const instPid = battlerOwnerOf(board, inst)
    const level = currentLevel(inst).level
    if (!pierces(pierce, "superHeavyArmor", card(inst.cardId).type)) {
        const staticSuperHeavy = card(inst.cardId).effects.find(
            (e) =>
                e.kind === "keyword" &&
                e.keyword === "superHeavyArmor" &&
                effectActiveOnBoard(board, instPid, inst, e, level) &&
                superHeavyMatchesColors(board, instPid, e, sourceColors),
        )
        if (staticSuperHeavy) {
            noteCoverage(staticSuperHeavy, "keyword")
            return true
        }
    }
    if (timedArmorMatches(board, inst, "superHeavyArmor", sourceColors, pierce)) {
        return true
    }
    // 合体中のブレイヴが持つ静的【超重装甲】のホストへの反映（合体アルティメットの効果扱い）
    if (!pierces(pierce, "superHeavyArmor", card(inst.cardId).type)) {
        for (const brave of bravesOf(board.players[instPid], inst)) {
            const braveLevel = currentLevel(brave).level
            for (const effect of card(brave.cardId).effects) {
                if (effect.kind !== "keyword" || effect.keyword !== "superHeavyArmor") continue
                if (!entryActive(board, instPid, brave, effect, braveLevel, inst)) continue
                if (!superHeavyMatchesColors(board, instPid, effect, sourceColors)) continue
                noteCoverage(effect, "keyword")
                return true
            }
        }
    }
    // 継続付与の【超重装甲】（kind:"keywordGrant" の keyword:"superHeavyArmor"）
    const instIsUlt = board.players[instPid].field.ultimates.includes(inst)
    for (const source of effectSources(board, instPid)) {
        if (pierces(pierce, "superHeavyArmor", card(source.cardId).type)) continue
        const sourceLevel = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "keywordGrant" || effect.keyword !== "superHeavyArmor") continue
            if (instIsUlt && !effect.filter?.kinds?.includes("ultimate")) continue
            if (!instIsUlt && effect.filter?.kinds !== undefined && !effect.filter.kinds.includes("spirit")) continue
            if (!entryActive(board, instPid, source, effect, sourceLevel)) continue
            if (!keywordGrantTargetMatches(board, instPid, source, effect, inst)) continue
            if (!(effect.colors ?? []).some((c) => sourceColors.includes(c))) continue
            noteCoverage(effect, "keywordGrant")
            return true
        }
    }
    return false
}

// 【PS装甲】【弾幕】（SD52・SD54。Q1213〜Q1218・Q1232〜Q1234）。指定コスト以下の相手の効果すべて（全種別・バースト含む）を受けない。
// 静的・一時付与・合体中ブレイヴ・継続付与（keywordGrant）をすべて board から直接走査する
export function hasCostArmorAgainst(
    board: Board,
    instPid: PlayerId,
    inst: CardInstance,
    keyword: "psArmor" | "vpsArmor" | "danmaku",
    sourceCosts: number[] | undefined,
    pierce?: Pierce,
): boolean {
    if (sourceCosts === undefined || sourceCosts.length === 0) return false
    if (instEffectsSuppressed(inst)) return false
    const level = currentLevel(inst).level
    const matchesMax = (max: number | undefined): boolean => max !== undefined && sourceCosts.some((c) => c <= max)
    if (!pierces(pierce, keyword, card(inst.cardId).type)) {
        const staticEntry = card(inst.cardId).effects.find(
            (e) =>
                e.kind === "keyword" &&
                e.keyword === keyword &&
                effectActiveOnBoard(board, instPid, inst, e, level) &&
                matchesMax(e.sourceMaxCost),
        )
        if (staticEntry) {
            noteCoverage(staticEntry, "keyword")
            return true
        }
    }
    if (
        hasSourceTypePierce(pierce)
            ? timedRecordsOn(board, inst, false, (r) => r.content.some((c) => c.type === "keyword")).some(
                  (r) => !pierces(pierce, keyword, r.sourceType) && r.content.some((c) => c.type === "keyword" && c.keyword === keyword && matchesMax(c.sourceMaxCost)),
              )
            : timedKeywords(board, inst).some((k) => k.keyword === keyword && matchesMax(k.sourceMaxCost))
    ) {
        return true
    }
    if (!pierces(pierce, keyword, card(inst.cardId).type)) {
        for (const brave of bravesOf(board.players[instPid], inst)) {
            const braveLevel = currentLevel(brave).level
            for (const effect of card(brave.cardId).effects) {
                if (effect.kind !== "keyword" || effect.keyword !== keyword) continue
                if (!entryActive(board, instPid, brave, effect, braveLevel, inst)) continue
                if (!matchesMax(effect.sourceMaxCost)) continue
                noteCoverage(effect, "keyword")
                return true
            }
        }
    }
    const instIsNexus = card(inst.cardId).type === "nexus"
    if (!instIsNexus) {
        const instIsUlt = board.players[instPid].field.ultimates.includes(inst)
        for (const source of effectSources(board, instPid)) {
            if (pierces(pierce, keyword, card(source.cardId).type)) continue
            const sourceLevel = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "keywordGrant" || effect.keyword !== keyword) continue
                if (instIsUlt && !effect.filter?.kinds?.includes("ultimate")) continue
                if (!instIsUlt && effect.filter?.kinds !== undefined && !effect.filter.kinds.includes("spirit")) continue
                if (!entryActive(board, instPid, source, effect, sourceLevel)) continue
                if (!keywordGrantTargetMatches(board, instPid, source, effect, inst)) continue
                if (!matchesMax(effect.sourceMaxCost)) continue
                noteCoverage(effect, "keywordGrant")
                return true
            }
        }
    }
    return false
}

// 器AJ：instがその時点で実際に持つ【重装甲】の色を列挙する（静的keyword＋heavyArmorColorsGranted。
// hasHeavyArmorAgainstと同じ元データを「含むか」ではなく「一覧」で返す版。BS13-030リーサルウェポンドラゴン：
// 「このスピリットが持つ【重装甲】と同じ色」を色ごとに1体ずつ選ぶために使う。重複除去して返す）
export function heavyArmorColorsOf(inst: CardInstance, board?: Board): Color[] {
    if (instEffectsSuppressed(inst)) return []
    const level = currentLevel(inst).level
    const colors: Color[] = []
    for (const e of card(inst.cardId).effects) {
        if (e.kind !== "keyword" || e.keyword !== "heavyArmor") continue
        if (!(board !== undefined ? effectActiveOnBoard(board, battlerOwnerOf(board, inst), inst, e, level) : effectActiveOn(inst, e, level))) continue
        for (const c of e.colors ?? []) if (!colors.includes(c)) colors.push(c)
    }
    for (const c of inst.heavyArmorColorsGranted ?? []) if (!colors.includes(c)) colors.push(c)
    if (board !== undefined) {
        for (const k of timedKeywords(board, inst)) {
            if (k.keyword !== "heavyArmor") continue
            for (const c of k.colors ?? []) if (!colors.includes(c)) colors.push(c)
        }
    }
    return colors
}

// 第3の耐性軸：相手のブレイヴの効果を受けない（kind:"braveImmuneGrant"）。装甲/重装甲とは別枠
// （BS12_PLAN.md §1 の1と同じ線引き）。scope:"all"は色不問、scope:"matchArmorColors"は
// **対象自身が持つ【装甲】の色**と一致するときだけ防ぐ（このスピリット自身の装甲色を都度参照する）。
// scope:"matchArmorFamilyColors"は効果名に「装甲」と入っている効果（【装甲】【重装甲】【超装甲】）
// で指定された色すべて（BS39-RV033）。静的・付与・一時付与のどれで持っていても数える
export function hasBraveImmuneAgainst(inst: CardInstance, sourceColors: Color[] | undefined, board?: Board): boolean {
    if (inst.braveImmuneAll) return true
    const family = inst.braveImmuneMatchArmorFamilyColors === true
    if (inst.braveImmuneMatchArmorColors || family) {
        if (sourceColors === undefined || sourceColors.length === 0) return false
        if (instEffectsSuppressed(inst)) return false
        const keywords = family ? ["armor", "heavyArmor", "superArmor"] : ["armor"]
        const level = currentLevel(inst).level
        const ownArmorColors: Color[] = []
        const add = (colors: readonly Color[] | undefined): void => {
            for (const c of colors ?? []) if (!ownArmorColors.includes(c)) ownArmorColors.push(c)
        }
        for (const e of card(inst.cardId).effects) {
            if (e.kind !== "keyword" || !keywords.includes(e.keyword)) continue
            if (!(board !== undefined ? effectActiveOnBoard(board, battlerOwnerOf(board, inst), inst, e, level) : effectActiveOn(inst, e, level))) continue
            add(e.colors)
        }
        add(inst.armorColorsGranted)
        if (family) {
            add(inst.heavyArmorColorsGranted)
            add(inst.superArmorColorsGranted)
            if (board !== undefined) for (const k of timedKeywords(board, inst)) if (keywords.includes(k.keyword)) add(k.colors)
        }
        return ownArmorColors.some((c) => sourceColors.includes(c))
    }
    return false
}

// 【TP装甲：Lv＊】（CB13。Q1362〜Q1364）。指定Lvの相手のスピリットの効果だけを受けない。
// 呼び出し側（boardResistanceAgainstOne）で発生源の現在Lv（resolveSourceSpiritLevel）を渡す
export function hasTpArmorAgainst(
    board: Board,
    instPid: PlayerId,
    inst: CardInstance,
    sourceLevel: number | undefined,
    pierce?: Pierce,
): boolean {
    if (sourceLevel === undefined) return false
    if (instEffectsSuppressed(inst)) return false
    const level = currentLevel(inst).level
    const matchesLv = (levels: readonly number[] | undefined): boolean => levels !== undefined && levels.includes(sourceLevel)
    if (!pierces(pierce, "tpArmor", card(inst.cardId).type)) {
        const staticEntry = card(inst.cardId).effects.find(
            (e) =>
                e.kind === "keyword" &&
                e.keyword === "tpArmor" &&
                effectActiveOnBoard(board, instPid, inst, e, level) &&
                matchesLv(e.sourceLevels),
        )
        if (staticEntry) {
            noteCoverage(staticEntry, "keyword")
            return true
        }
    }
    if (
        hasSourceTypePierce(pierce)
            ? timedRecordsOn(board, inst, false, (r) => r.content.some((c) => c.type === "keyword")).some(
                  (r) => !pierces(pierce, "tpArmor", r.sourceType) && r.content.some((c) => c.type === "keyword" && c.keyword === "tpArmor" && matchesLv(c.sourceLevels)),
              )
            : timedKeywords(board, inst).some((k) => k.keyword === "tpArmor" && matchesLv(k.sourceLevels))
    ) {
        return true
    }
    if (!pierces(pierce, "tpArmor", card(inst.cardId).type)) {
        for (const brave of bravesOf(board.players[instPid], inst)) {
            const braveLevel = currentLevel(brave).level
            for (const effect of card(brave.cardId).effects) {
                if (effect.kind !== "keyword" || effect.keyword !== "tpArmor") continue
                if (!entryActive(board, instPid, brave, effect, braveLevel, inst)) continue
                if (!matchesLv(effect.sourceLevels)) continue
                noteCoverage(effect, "keyword")
                return true
            }
        }
    }
    const instIsNexus = card(inst.cardId).type === "nexus"
    if (!instIsNexus) {
        const instIsUlt = board.players[instPid].field.ultimates.includes(inst)
        for (const source of effectSources(board, instPid)) {
            if (pierces(pierce, "tpArmor", card(source.cardId).type)) continue
            const sLevel = currentLevel(source).level
            for (const effect of card(source.cardId).effects) {
                if (effect.kind !== "keywordGrant" || effect.keyword !== "tpArmor") continue
                if (instIsUlt && !effect.filter?.kinds?.includes("ultimate")) continue
                if (!instIsUlt && effect.filter?.kinds !== undefined && !effect.filter.kinds.includes("spirit")) continue
                if (!entryActive(board, instPid, source, effect, sLevel)) continue
                if (!keywordGrantTargetMatches(board, instPid, source, effect, inst)) continue
                if (!matchesLv(effect.sourceLevels)) continue
                noteCoverage(effect, "keywordGrant")
                return true
            }
        }
    }
    return false
}

const ALL_ARMOR_CHECK_COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]
const ALL_TP_ARMOR_CHECK_LEVELS: readonly number[] = [1, 2, 3, 4, 5]

// 効果名に「装甲」を含む効果（【装甲】【重装甲】【超装甲】【超重装甲】【PS装甲】【VPS装甲】【TP装甲】）を持っているか（G45-4・BS45-027）
export function hasArmorNamedEffect(board: Board, inst: CardInstance): boolean {
    const pid = battlerOwnerOf(board, inst)
    return (
        hasArmorAgainst(board, inst, ALL_ARMOR_CHECK_COLORS) ||
        hasHeavyArmorAgainst(inst, ALL_ARMOR_CHECK_COLORS, board) ||
        hasSuperArmorAgainst(board, inst, ALL_ARMOR_CHECK_COLORS) ||
        hasSuperHeavyArmorAgainst(board, inst, ALL_ARMOR_CHECK_COLORS) ||
        hasCostArmorAgainst(board, pid, inst, "psArmor", [0]) ||
        hasCostArmorAgainst(board, pid, inst, "vpsArmor", [0]) ||
        ALL_TP_ARMOR_CHECK_LEVELS.some((lv) => hasTpArmorAgainst(board, pid, inst, lv))
    )
}
