// デッキ構築で使うカードプールのルール（時代・自作ルール）の状態と端末への保存。
// 判定は shared/rules/cardPool.ts に任せ、一覧・札・デッキ欄はすべてここ経由で読む
import type { CardData } from "../../../../server/src/type"
import { ERAS } from "../../../../shared/deckEra"
import { cardPoolMark, cardPoolProblems, type CardPoolRule } from "../../../../shared/rules/cardPool"
import { eraHasBanlist, NO_REGULATION, parseRegulation } from "../../../../shared/rules/regulation"
import { tr, trText } from "../../../../shared/i18n"
import { ERA_MARK_LABELS, type EraMark } from "../logic/cardInfo"
import { cardStore } from "./cards.svelte"
import { deckCards } from "./deck.svelte"

export { ERA_MARK_LABELS, type EraMark }

export interface SavedCardPoolRule {
    id: string
    name: string
    rule: CardPoolRule
}

export type PoolSelection =
    | { kind: "none" }
    | { kind: "era"; era: number }
    | { kind: "custom"; id: string }

const SELECTION_KEY = "bs_build_era"
const RULES_KEY = "bs_card_pool_rules"
const CUSTOM_PREFIX = "custom:"

function parseSavedRule(raw: unknown): SavedCardPoolRule | null {
    if (typeof raw !== "object" || raw === null) return null
    const v = raw as { id?: unknown; name?: unknown; rule?: unknown }
    if (typeof v.id !== "string" || v.id === "" || typeof v.name !== "string") return null
    if (typeof v.rule !== "object" || v.rule === null) return null
    const r = v.rule as { regulation?: unknown; sets?: unknown; banned?: unknown; limits?: unknown }
    const parsedReg = parseRegulation(r.regulation)
    const regulation = "regulation" in parsedReg ? parsedReg.regulation : NO_REGULATION
    const sets = r.sets === null ? null : Array.isArray(r.sets) ? r.sets.filter((s): s is string => typeof s === "string") : null
    const banned = Array.isArray(r.banned) ? r.banned.filter((s): s is string => typeof s === "string") : []
    const limits = Array.isArray(r.limits)
        ? r.limits.flatMap((x) => {
            if (typeof x !== "object" || x === null) return []
            const e = x as { name?: unknown; max?: unknown }
            return typeof e.name === "string" && (e.max === 1 || e.max === 2) ? [{ name: e.name, max: e.max as 1 | 2 }] : []
        })
        : []
    return {
        id: v.id,
        name: v.name.trim() || "自分のルール",
        rule: { regulation, sets, banned, limits },
    }
}

function loadCustomRules(): SavedCardPoolRule[] {
    try {
        const raw = localStorage.getItem(RULES_KEY)
        if (!raw) return []
        const list = JSON.parse(raw)
        if (!Array.isArray(list)) return []
        return list.map(parseSavedRule).filter((x): x is SavedCardPoolRule => x !== null)
    } catch {
        return []
    }
}

function persistCustomRules(list: readonly SavedCardPoolRule[]): void {
    try {
        localStorage.setItem(RULES_KEY, JSON.stringify(list))
    } catch {
        // 保存できない環境では、開いている間だけ覚える
    }
}

function loadSelection(rules: readonly SavedCardPoolRule[]): PoolSelection {
    try {
        const raw = localStorage.getItem(SELECTION_KEY)
        if (raw === null || raw === "") return { kind: "none" }
        if (raw.startsWith(CUSTOM_PREFIX)) {
            const id = raw.slice(CUSTOM_PREFIX.length)
            return rules.some((r) => r.id === id) ? { kind: "custom", id } : { kind: "none" }
        }
        const n = Number(raw)
        return Number.isInteger(n) && n >= 0 && n < ERAS.length ? { kind: "era", era: n } : { kind: "none" }
    } catch {
        return { kind: "none" }
    }
}

function persistSelection(sel: PoolSelection): void {
    try {
        if (sel.kind === "none") localStorage.removeItem(SELECTION_KEY)
        else if (sel.kind === "era") localStorage.setItem(SELECTION_KEY, String(sel.era))
        else localStorage.setItem(SELECTION_KEY, `${CUSTOM_PREFIX}${sel.id}`)
    } catch {
        // 保存できない環境では、開いている間だけ覚える
    }
}

const initialRules = loadCustomRules()
const initialSelection = loadSelection(initialRules)

export const customCardPoolRules = $state<{ list: SavedCardPoolRule[] }>({ list: initialRules })
export const buildEra = $state<{ era: number | null; selection: PoolSelection }>({
    era: initialSelection.kind === "era" ? initialSelection.era : null,
    selection: initialSelection,
})

export function setPoolSelection(sel: PoolSelection): void {
    buildEra.selection = sel
    buildEra.era = sel.kind === "era" ? sel.era : null
    persistSelection(sel)
}

export function setBuildEra(era: number | null): void {
    setPoolSelection(era === null ? { kind: "none" } : { kind: "era", era })
}

export function activeCustomRule(): SavedCardPoolRule | null {
    if (buildEra.selection.kind !== "custom") return null
    const id = buildEra.selection.id
    return customCardPoolRules.list.find((r) => r.id === id) ?? null
}

// 画面の選択から判定用の CardPoolRule を組み立てる（改定データ未読込中は banlist を落としてエラーを出さない）
export function activeCardPoolRule(): CardPoolRule | null {
    const sel = buildEra.selection
    if (sel.kind === "none") return null
    if (sel.kind === "era") {
        const banlist = eraHasBanlist(sel.era) && cardStore.banlistLoaded
        return { regulation: { from: null, to: sel.era, banlist }, sets: null, banned: [], limits: [] }
    }
    const found = activeCustomRule()
    if (!found) return null
    const reg = found.rule.regulation
    const regulation = reg.to !== null && reg.banlist && (!eraHasBanlist(reg.to) || !cardStore.banlistLoaded)
        ? { from: reg.from, to: reg.to, banlist: false }
        : reg
    return { ...found.rule, regulation }
}

export function activeRuleLabel(): string | null {
    const sel = buildEra.selection
    if (sel.kind === "none") return null
    if (sel.kind === "era") return tr`${trText(ERAS[sel.era]?.heading ?? "")}まで`
    return activeCustomRule()?.name ?? null
}

export function saveCustomRule(name: string, rule: CardPoolRule, editingId?: string): SavedCardPoolRule {
    const trimmed = name.trim() || tr`自分のルール`
    if (editingId) {
        const idx = customCardPoolRules.list.findIndex((r) => r.id === editingId)
        if (idx >= 0) {
            const updated: SavedCardPoolRule = { id: editingId, name: trimmed, rule }
            customCardPoolRules.list[idx] = updated
            persistCustomRules(customCardPoolRules.list)
            setPoolSelection({ kind: "custom", id: updated.id })
            return updated
        }
    }
    const id = `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
    const created: SavedCardPoolRule = { id, name: trimmed, rule }
    customCardPoolRules.list = [...customCardPoolRules.list, created]
    persistCustomRules(customCardPoolRules.list)
    setPoolSelection({ kind: "custom", id: created.id })
    return created
}

export function deleteCustomRule(id: string): void {
    customCardPoolRules.list = customCardPoolRules.list.filter((r) => r.id !== id)
    persistCustomRules(customCardPoolRules.list)
    if (buildEra.selection.kind === "custom" && buildEra.selection.id === id) {
        setPoolSelection({ kind: "none" })
    }
}

export function eraMarkOf(card: CardData): EraMark | null {
    const rule = activeCardPoolRule()
    if (!rule) return null
    return cardPoolMark(card.cardId, rule)
}

// いまのデッキのうち、選んだルールでは使えないもの
export function buildEraProblems(): string[] {
    const rule = activeCardPoolRule()
    if (!rule || !cardStore.loaded || deckCards.size === 0) return []
    return cardPoolProblems(Object.fromEntries(deckCards), rule)
}
