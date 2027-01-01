// 「〜を指定する。指定した〜」（DECLARE_UNIFY.md）。指定した値で then の中の declared を置き換えてから解決する
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import type { ActionHandler, ActionRegistry } from "./types"
import { uniquePids } from "./types"
import type { CardInstance, CardType, Color, EffectAction, GameState, PlayerId } from "../../type"
import { getCard, log } from "../GameState"
import { unknownCondition } from "../../../../shared/unknownCondition"
import { getAllFamilies, requestChoice } from "../EffectModules"
import { cardNameIs, instBaseCost, instColors } from "../../../../shared/rules"
import { COLOR_LABELS } from "../../../../data/constants"
import { matchesPick } from "./revealAction"
import { trashCardCostAs } from "../../../../shared/cost"
import { countedAmount } from "../counted"

type DeclareAction = Extract<EffectAction, { type: "declare" }>
type Value = string | number

const ALL_COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]
// Q5945・Q5949：カード種類の指定は5種（契約カード等は不可）
const ALL_CARD_TYPES: CardType[] = ["spirit", "ultimate", "brave", "nexus", "magic"]
const CARD_TYPE_LABELS: Record<CardType, string> = {
    spirit: "スピリット",
    ultimate: "アルティメット",
    brave: "ブレイヴ",
    nexus: "ネクサス",
    magic: "マジック",
}

// ponytail: 系統は印刷された系統だけを見る（付与された系統は候補に出ない）。付与系統を指定したいカードが出たら spiritHasFamily 側の一覧を使う
function valuesOf(what: DeclareAction["what"], inst: CardInstance): Value[] {
    if (what === "color") return instColors(inst)
    if (what === "family") return getCard(inst.cardId).family
    if (what === "name") return [...new Set([inst.nameReplacedContinuous ?? getCard(inst.cardId).name, ...(inst.namesAsContinuous ?? [])])]
    return [instBaseCost(inst)]
}

function labelOf(what: DeclareAction["what"], v: Value, countUnit: "枚" | "個" = "枚"): string {
    if (what === "color") return COLOR_LABELS[v as Color]
    if (what === "cardType") return CARD_TYPE_LABELS[v as CardType]
    if (what === "cost") return `コスト${String(v)}`
    if (what === "count") return `${String(v)}${countUnit}`
    return String(v)
}

function cardValuesOf(what: DeclareAction["what"], cardId: string): Value[] {
    const card = getCard(cardId)
    if (what === "color") return card.colors
    if (what === "cardType") return [card.type]
    if (what === "family") return card.family
    if (what === "name") return [card.name]
    return [card.cost]
}

// 系統の自由指定（from/options なし）：action.lead の指定に従い、自分の場のスピリットの系統または
// 自分の全カードに含まれるブレイヴの系統を多い順に先頭へ並べ、先頭最大8個を leadOptions として渡す
// （ownBraves はどの場所にあるかを混ぜて数えるため非公開情報は漏れない）
function orderFamiliesForChoice(state: GameState, pid: PlayerId, all: string[], lead: "ownSpirits" | "ownBraves"): { ordered: string[]; leadOptions: number } {
    const p = state.players[pid]
    const counts = new Map<string, number>()
    if (lead === "ownSpirits") {
        for (const inst of p.field.spirits) {
            for (const f of getCard(inst.cardId).family) counts.set(f, (counts.get(f) ?? 0) + 1)
        }
    } else if (lead === "ownBraves") {
        const ownCardIds: string[] = [
            ...p.deck,
            ...p.hand,
            ...p.tegamoto,
            ...p.tegamotoFaceDown,
            ...p.trashCards,
            ...p.field.spirits.flatMap((i) => [i.cardId, ...(i.kourinOrigins ?? [])]),
            ...p.field.ultimates.flatMap((i) => [i.cardId, ...(i.kourinOrigins ?? [])]),
            ...nexusInstances(p).flatMap((i) => [i.cardId, ...(i.kourinOrigins ?? [])]),
            ...p.field.combinedBraves.map((i) => i.cardId),
            ...p.field.magics.map((i) => i.cardId),
            ...(p.burst !== null ? [p.burst] : []),
            ...(state.revealedCards?.pid === pid ? state.revealedCards.cardIds : []),
        ]
        for (const id of ownCardIds) {
            const card = getCard(id)
            if (card.type !== "brave") continue
            for (const f of card.family) counts.set(f, (counts.get(f) ?? 0) + 1)
        }
    } else {
        unknownCondition("declare.lead", lead)
    }
    const leadFamilies = all
        .filter((f) => (counts.get(f) ?? 0) > 0)
        .sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0))
    const rest = all.filter((f) => (counts.get(f) ?? 0) === 0)
    return { ordered: [...leadFamilies, ...rest], leadOptions: Math.min(leadFamilies.length, 8) }
}

// 候補の中で pool に最も多く現れる値（同数は候補の並び順で先）。非対話（テスト・AI）の自動選択
function mostFrequent(candidates: Value[], valuesPerItem: Value[][]): Value {
    const count = (v: Value): number => valuesPerItem.filter((vs) => vs.includes(v)).length
    return candidates.reduce((best, v) => (count(v) > count(best) ? v : best))
}

// then の中の declared を実際の値に置き換える（入れ子の declare の中は触らない）
function substitute(node: unknown, what: DeclareAction["what"], values: Value[]): unknown {
    if (Array.isArray(node)) return node.map((x) => substitute(x, what, values))
    if (node === null || typeof node !== "object") return node
    const obj = node as Record<string, unknown>
    if (obj["type"] === "declare") return obj
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) if (k !== "declared") out[k] = substitute(v, what, values)
    if (obj["type"] === "cantUseMagicForPid" && obj["declared"] === "match") {
        out["costs"] = values
    } else if (obj["declared"] === "except") out["colorNotIn"] = values
    else if (obj["declared"] === "match") {
        const v = values[0]!
        if (what === "color") out["color"] = v
        else if (what === "cardType") out["cardType"] = v
        else if (what === "family") out["family"] = v
        else if (what === "level") out["level"] = [v]
        else if (what === "count") out["count"] = v
        else if (what === "name") out["nameIs"] = v
        else out["cost"] = { min: v, max: v }
    }
    return out
}

const declareHandler: ActionHandler<"declare"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, chosenOption, srcColors, srcType } = ctx
    const src = { sourceColors: srcColors, sourceType: srcType }
    const choosers: PlayerId[] = action.chooser === "opponent" ? [opp] : action.chooser === "each" ? uniquePids(owner, opp) : [owner]
    const zoneOf = (pid: PlayerId): CardInstance[] => {
        const side = action.fromSide === "opponent" ? (pid === "p1" ? "p2" : "p1") : pid
        return action.from === "nexuses" ? state.players[side].field.nexuses : state.players[side].field.spirits
    }
    const candidatesFor = (pid: PlayerId): Value[] => {
        // range あり：1〜min(countCounter, max) を宣言（0なら候補なし＝不発）。options の形はデッキ枚数まで（0枚なら0だけ）
        if (action.what === "count") {
            if (action.range !== undefined) {
                const upper = Math.min(action.range.max, countedAmount(state, pid, pid === owner ? opp : (pid === "p1" ? "p2" : "p1"), self, 1, action.range.countCounter, srcType))
                return upper > 0 ? Array.from({ length: upper }, (_, i) => i + 1) : []
            }
            const opts = action.options.filter((v) => v <= state.players[pid].deck.length)
            return opts.length > 0 ? opts : [0]
        }
        if (action.options) return action.options
        if (action.from) {
            const zone = zoneOf(pid)
            const seen = zone
                .flatMap((i) => valuesOf(action.what, i))
                .filter((v) => action.minSameName === undefined || zone.filter((i) => valuesOf(action.what, i).includes(v)).length >= action.minSameName)
            const order: Value[] = action.what === "color" ? ALL_COLORS : [...new Set(seen)]
            return order.filter((v) => seen.includes(v))
        }
        if (action.what === "cardType") return ALL_CARD_TYPES
        // 系統を自由に1つ指定する形（SD39-X01【煌転装】。from/options なし）は全系統が候補
        if (action.what === "family") return getAllFamilies()
        return action.what === "color" ? ALL_COLORS : []
    }

    const countUnit: "枚" | "個" = action.what === "count" && action.range !== undefined ? "個" : "枚"
    const picked = { ...(action.picked ?? {}) }
    const next = choosers.find((pid) => picked[pid] === undefined)
    if (next !== undefined) {
        const candidates = candidatesFor(next)
        const fromOption = chosenOption !== undefined ? candidates.find((v) => labelOf(action.what, v, countUnit) === chosenOption) : undefined
        if (fromOption !== undefined) {
            picked[next] = fromOption
        } else if (candidates.length === 0) {
            picked[next] = "" // 指定できる値がない側は指定なし
        } else if (candidates.length === 1 || !state.interactiveTargets) {
            // 自動選択：autoFrom があればその基準、from があれば選ぶ人の場で最多、系統は自分の場、色・コストは相手の場で最多
            if (action.what === "count") {
                picked[next] = Math.max(...(candidates as number[]))
            } else if (action.autoFrom) {
                const pick = action.autoFrom.ownTrash
                const ids = state.players[next].trashCards.filter((id) => matchesPick(id, pick, trashCardCostAs(state, next, getCard(id))))
                picked[next] = mostFrequent(candidates, ids.map((id) => cardValuesOf(action.what, id)))
            } else if (action.what === "cardType") {
                const ids = state.players[opp].trashCards
                picked[next] = mostFrequent(candidates, ids.map((id) => cardValuesOf("cardType", id)))
            } else {
                const pool = action.from
                    ? zoneOf(next)
                    : action.what === "family"
                      ? state.players[owner].field.spirits
                      : [...state.players[opp].field.spirits, ...state.players[opp].field.nexuses]
                picked[next] = mostFrequent(candidates, pool.map((i) => valuesOf(action.what, i)))
            }
        } else {
            const what = { color: "色", cardType: "カード種類", family: "系統", name: "カード名", level: "Lv", count: action.what === "count" && action.range !== undefined ? "個数" : "枚数" }[action.what as string] ?? "コスト"
            const familyOrder =
                action.what === "family" && !action.from && !action.options
                    ? orderFamiliesForChoice(state, next, candidates as string[], action.lead)
                    : null
            requestChoice(
                state,
                owner,
                `${sourceName}：${what}を1つ指定してください`,
                [],
                action.optional === true, // 「指定できる」は指定しなくてよい（指定しなければ続きの効果は発揮しない）
                { ...action, picked },
                self,
                "option",
                familyOrder ? familyOrder.ordered : candidates.map((v) => labelOf(action.what, v, countUnit)),
                next !== owner ? next : undefined,
                undefined,
                familyOrder ? { leadOptions: familyOrder.leadOptions } : undefined,
            )
            return
        }
        ctx.resolve({ ...action, picked }, src)
        return
    }

    const values = choosers.map((pid) => picked[pid]!).filter((v) => v !== "")
    if (values.length === 0) {
        log(state, `${sourceName}：指定できるものがなかった。`)
        return
    }
    log(state, `${sourceName}：${values.map((v) => labelOf(action.what, v, countUnit)).join("・")}を指定した。`)
    ctx.resolve(substitute(action.then, action.what, values) as EffectAction, src)
}

const handlers = {
    declare: declareHandler,
} satisfies Partial<ActionRegistry>

export default handlers
