// 召喚の方式の一覧（#1756）。方式を足すときはここに1つ足すだけで、
// 画面の選択肢（handUsageOptions）とサーバーの分岐（mode の switch）がついてくる。
// 支払いから方式を推し量らない：方式は操作（GameAction.mode）に明示する。
import type { EffectDef, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { KEYWORD_REGISTRY } from "../keywords"
import { checkMainTimingError } from "../magicTiming"
import { ownHandKeyword, zoneSpiritEffectsDisabled } from "./constraints"
import { activeSummonTrashCoreToFieldGrant, flashHandSummonKind, flashSummonGrandwalkerPaySources } from "./flashSummon"
import { summonExhaustChoice } from "./summonExhaustChoice"
import { activeFlashSummonFromHand, derivedKeywordLabel, flashSummonExhaustNexusCandidates, flashSummonFromHandConditionMet, flashSummonReturnSpiritCandidates } from "./keywordState"
import { activeMainStepSelfSummon } from "./mainStepSelfSummon"
import type { SummonMode, SummonModeDef } from "./summonMode"

export type { SummonMode, SummonModeDef, SummonModePayment } from "./summonMode"

// ラベルは効果文の見出しではなく、エントリ自身の keyword から決める（#2530）。
// keyword の無いフラッシュ召喚は【神速】ではないので、汎用の言い方にする
export function flashSummonLabel(entry: Extract<EffectDef, { kind: "flashSummonFromHand" }>): string {
    if (entry.keyword === undefined) return "フラッシュで召喚する"
    return `${derivedKeywordLabel(entry) ?? KEYWORD_REGISTRY[entry.keyword].label}で召喚する`
}

// いまこのカードで使える召喚の方式（タイミングと持ち物だけを見る。払えるかは呼び出し側）
export function summonModesFor(
    board: Board,
    pid: PlayerId,
    cardId: string,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): SummonModeDef[] {
    const c = card(cardId)
    if (c.type !== "spirit" && c.type !== "brave" && c.type !== "ultimate") return []
    const defs: SummonModeDef[] = []
    if (board.isFlashTiming) {
        const kind = flashHandSummonKind(board, pid, cardId, zone)
        if (kind === "soku") defs.push({ mode: { kind: "soku" }, label: "神速で召喚する", payment: "reserveOnly" })
        if (kind === "soulSoku") defs.push({ mode: { kind: "soulSoku" }, label: "ソウル神速で召喚する", payment: "soulCoreReserve" })
        if (kind === "flashEffect") {
            const entry = activeFlashSummonFromHand(board, pid, cardId, zone)
            if (entry !== undefined) {
                if ("orGrandwalkerCost" in entry) {
                    defs.push({
                        mode: { kind: "flashSummon", effectId: entry.id },
                        label: `フラッシュ召喚する（${entry.fixedCost}コスト）`,
                        payment: "normal",
                    })
                    const gwPay = flashSummonGrandwalkerPaySources(board, pid, cardId, zone)
                    for (const gw of gwPay?.sources ?? []) {
                        defs.push({
                            mode: { kind: "flashSummon", effectId: entry.id, grandwalkerPaySourceId: gw.instanceId },
                            label: `${card(gw.cardId).name}のコア${entry.orGrandwalkerCost.count}個をボイドに置いて召喚する`,
                            payment: "normal",
                        })
                    }
                } else if (entry.payment === "returnOwnSpiritToHand") {
                    for (const sp of flashSummonReturnSpiritCandidates(board, pid, entry.returnOwnSpiritFilter)) {
                        defs.push({
                            mode: { kind: "flashSummon", effectId: entry.id, returnSpiritInstanceId: sp.instanceId },
                            label: `${card(sp.cardId).name}を手札に戻して召喚する`,
                            payment: "normal",
                        })
                    }
                } else if (entry.payment === "freeExhaustOwnNexus") {
                    for (const nx of flashSummonExhaustNexusCandidates(board, pid, entry.exhaustOwnNexusFilter)) {
                        defs.push({
                            mode: { kind: "flashSummon", effectId: entry.id, exhaustNexusInstanceId: nx.instanceId },
                            label: `${card(nx.cardId).name}を疲労させて無償召喚する`,
                            payment: "normal",
                        })
                    }
                } else {
                    defs.push({
                        mode: { kind: "flashSummon", effectId: entry.id },
                        label: flashSummonLabel(entry),
                        payment:
                            entry.payment === "reserveOnly"
                                ? "reserveOnly"
                                : entry.payment === "reserveOrGrandwalker"
                                  ? "reserveOrGrandwalker"
                                  : entry.payment === "normalWithSoulCore"
                                    ? "normalWithSoulCore"
                                    : "normal",
                    })
                    if (activeSummonTrashCoreToFieldGrant(board, pid, cardId) !== undefined) {
                        defs.push({
                            mode: { kind: "flashSummon", effectId: entry.id, trashCoreToFieldPay: true },
                            label: `${flashSummonLabel(entry)}（トラッシュのコアを置いて払う）`,
                            payment: "trashCoreToField",
                        })
                    }
                }
            }
        }
        if (zone === "hand" && board.phase === "attack" && ownHandKeyword(board, cardId, "resshinsoku") && board.players[pid].trashCores >= 5) {
            defs.push({ mode: { kind: "resshinsoku" }, label: "烈神速で召喚する", payment: "trashCores" })
        }
        return defs
    }
    if (checkMainTimingError(board, pid) !== null) return defs
    defs.push({ mode: { kind: "normal" }, label: "召喚する", payment: "normal" })
    if (zone === "tegamotoFaceDown") return defs
    if (summonExhaustChoice(board, pid, cardId) !== null) {
        defs.push({ mode: { kind: "normal", exhausted: true }, label: "疲労状態で召喚する", payment: "normal" })
    }
    if (
        !zoneSpiritEffectsDisabled(board, cardId) &&
        c.effects.some((e) => e.kind === "selfSummonCost" && e.mode === "soulCoreToTrash" && (e.from === undefined || e.from === zone))
    ) {
        defs.push({ mode: { kind: "soulCoreToTrash" }, label: "[ソウルコア]をトラッシュに置いて召喚する", payment: "soulCoreToTrash" })
    }
    if (zone !== "hand" || zoneSpiritEffectsDisabled(board, cardId)) return defs
    const mainSelf = activeMainStepSelfSummon(board, pid, cardId, "hand")
    if (mainSelf !== null) {
        defs.push({
            mode: { kind: "mainStepSelfSummon", effectId: mainSelf.id },
            label: `${mainSelf.fixedCost}コスト支払って召喚する`,
            payment: "normal",
        })
    }
    if (ownHandKeyword(board, cardId, "soku")) {
        defs.push({ mode: { kind: "soku" }, label: "神速で召喚する（リザーブから払う）", payment: "reserveOnly" })
    }
    const entry = c.effects.find(
        (e): e is Extract<EffectDef, { kind: "flashSummonFromHand" }> =>
            e.kind === "flashSummonFromHand" &&
            e.payment === "reserveOnly" &&
            e.alsoInMainReserveOnly === true &&
            flashSummonFromHandConditionMet(board, pid, cardId, e),
    )
    if (entry !== undefined) {
        defs.push({
            mode: { kind: "flashSummon", effectId: entry.id },
            label: `${flashSummonLabel(entry)}（リザーブから払う）`,
            payment: "reserveOnly",
        })
    }
    // 【トップガン】（CB16・Q1415）：ステップ指定のないフラッシュ効果のため、メインステップでも通常支払い（フィールド/リザーブ）で使える
    if (zone === "hand" && !zoneSpiritEffectsDisabled(board, cardId)) {
        const topGun = c.effects.find(
            (e): e is Extract<EffectDef, { kind: "flashSummonFromHand" }> =>
                e.kind === "flashSummonFromHand" &&
                e.keyword === "topGun" &&
                flashSummonFromHandConditionMet(board, pid, cardId, e, zone),
        )
        if (topGun !== undefined) {
            defs.push({
                mode: { kind: "flashSummon", effectId: topGun.id },
                label: flashSummonLabel(topGun),
                payment: "normal",
            })
        }
    }
    return defs
}

export function summonModeAvailable(
    board: Board,
    pid: PlayerId,
    cardId: string,
    mode: SummonMode,
    zone: "hand" | "tegamoto" | "tegamotoFaceDown" = "hand",
): boolean {
    return summonModesFor(board, pid, cardId, zone).some(
        (d) =>
            d.mode.kind === mode.kind &&
            (d.mode.kind !== "flashSummon" ||
                (mode.kind === "flashSummon" &&
                    d.mode.effectId === mode.effectId &&
                    d.mode.grandwalkerPaySourceId === mode.grandwalkerPaySourceId &&
                    d.mode.trashCoreToFieldPay === mode.trashCoreToFieldPay &&
                    d.mode.returnSpiritInstanceId === mode.returnSpiritInstanceId &&
                    d.mode.exhaustNexusInstanceId === mode.exhaustNexusInstanceId)) &&
            (d.mode.kind !== "normal" || (mode.kind === "normal" && d.mode.exhausted === mode.exhausted)) &&
            (d.mode.kind !== "mainStepSelfSummon" || (mode.kind === "mainStepSelfSummon" && d.mode.effectId === mode.effectId)),
    )
}
