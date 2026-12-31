// 選択待ち（PendingChoice）を「カードから選ぶ欄」の形（CardPickView）に直す。viewFor から1か所だけで呼ぶ（docs/design/CARD_PICK.md §4）
import type { CardPickAudience, CardPickView, CardPickZone, GameState, PendingChoice, PlayerId } from "../type"
import { declineLabelOf } from "../../../shared/rules/declineLabel"
import { findInstanceAnywhere, getCard } from "./GameState"

// 誰に見えているかは置き場だけで決まる（§2.1）。置き場を足したら、ここに書くまで型検査が通らない
const ZONE_AUDIENCE: Record<CardPickZone, CardPickAudience> = {
    reveal: "both",
    trash: "both",
    tegamoto: "both",
    kourinOrigin: "both",
    field: "both",
    hand: "you",
    tegamotoFaceDown: "you",
    deck: "you",
    burst: "you",
    oppHandSeen: "you",
    handOpen: "both",
    oppHandHidden: "none",
    oppTegamotoFaceDownHidden: "none",
    oppTegamotoFaceDownSeen: "you",
}

type Cards = CardPickView["cards"]

const TAKEN_NOTE = { hand: "手札へ", summon: "召喚した", place: "配置した", cast: "使用した", other: "選んだ" } as const

// オープンした中から動かし終えたカード。残りだけを並べると、何がオープンされて何を加えたのかが分からない（2026-12-27 ユーザー指摘）
function takenCards(state: GameState): Cards {
    return (state.revealedCards?.taken ?? []).map((t, i) => ({ key: `taken:${i}`, cardId: t.cardId, zone: "reveal" as const, enabled: false, note: TAKEN_NOTE[t.to] }))
}

// 欄の印は、混ざっているときは見えている人が一番少ない置き場に合わせる
function audienceOf(cards: Cards): CardPickAudience {
    const seen = cards.map((c) => ZONE_AUDIENCE[c.zone])
    return seen.includes("none") ? "none" : seen.includes("you") ? "you" : "both"
}

function pickSource(state: GameState, pc: PendingChoice): CardPickView["source"] {
    // 【煌空蝉】だけを聞く待ちの sourceCardId は、付け替えられる側（相手）の効果のカードを指している
    const kourin = pc.kagemusha?.kourinOptions
    const own = kourin?.length === pc.options?.length ? kourin?.[0] : undefined
    const cardId = (own ? findInstanceAnywhere(state, own.sourceInstanceId)?.cardId : undefined) ?? pc.sourceCardId ?? pc.burst?.cardId
    if (cardId === undefined) return null
    const effectId = own?.effectId ?? (cardId === pc.sourceCardId ? pc.effectDefId : undefined)
    return { cardId, ...(effectId !== undefined ? { effectId } : {}) }
}

// 何の効果かは欄の頭に、あと何枚かは決定ボタンに必ず出るので、案内には重ねない
function askOf(pc: PendingChoice, source: CardPickView["source"]): string {
    const head = source ? `${getCard(source.cardId).name}：` : ""
    const text = pc.prompt.startsWith(head) ? pc.prompt.slice(head.length) : pc.prompt.replace(/^効果：/, "")
    return pc.keepZonePick ? text.replace(/（あと \d+ 枚）$/, "") : text
}

// keepAndReturnRest の順番の key は「置き場:番号」の形
// 裏向きの手元も順番を決める段階では手札と同じく選ぶ人に見せる（Q7044）。指定段階では裏面（Q7046）
const ORDER_KEY_ZONE: Record<string, CardPickZone> = { hand: "oppHandSeen", tegamoto: "tegamoto", tegamotoFaceDown: "oppTegamotoFaceDownSeen", field: "field", brave: "field", origin: "kourinOrigin", kimera: "field" }

function pickCards(state: GameState, pc: PendingChoice): { cards: Cards; mode: CardPickView["mode"]; others?: string[] } | null {
    if (pc.orderPick && pc.action.type === "keepAndReturnRest") {
        const { keys, cardIds } = pc.orderPick
        return { cards: keys.map((key, i) => ({ key, cardId: cardIds[i]!, zone: ORDER_KEY_ZONE[key.split(":")[0]!]!, enabled: true })), mode: { kind: "order" } }
    }
    if (pc.orderPick) {
        // 場・手札のカードの順番は、画面に出ているカードをそのまま押す（④。ui/orderPick.ts）
        const zone = pc.cardZone
        if (zone !== "reveal" && zone !== "deck") return null
        const { keys, cardIds } = pc.orderPick
        return { cards: [...keys.map((key, i) => ({ key, cardId: cardIds[i]!, zone, enabled: true })), ...(zone === "reveal" ? takenCards(state) : [])], mode: { kind: "order" } }
    }
    if (pc.keepZonePick && pc.action.type === "keepAndReturnRest") {
        const kz = pc.keepZonePick
        const keptIds = pc.selectedIds ?? []
        const cards: Cards = [
            ...[...keptIds, ...pc.candidates].map((id) => ({ key: id, cardId: findInstanceAnywhere(state, id)!.cardId, zone: "field" as const, enabled: !keptIds.includes(id) })),
            ...kz.handIndices.map((i) => ({ key: `hand:${i}`, cardId: null, zone: "oppHandHidden" as const, enabled: !kz.selectedHandIndices.includes(i) })),
            ...kz.tegamotoIndices.map((i) => ({ key: `tegamoto:${i}`, cardId: state.players[kz.ownerPid].tegamoto[i]!, zone: "tegamoto" as const, enabled: !kz.selectedTegamotoIndices.includes(i) })),
            ...kz.tegamotoFaceDownIndices.map((i) => ({ key: `tegamotoFaceDown:${i}`, cardId: null, zone: "oppTegamotoFaceDownHidden" as const, enabled: !kz.selectedTegamotoFaceDownIndices.includes(i) })),
            ...kz.kimeraIndices.map((i) => ({ key: `kimera:${i}`, cardId: state.players[kz.ownerPid].kimeraCards[i]!, zone: "field" as const, enabled: !kz.selectedKimeraIndices.includes(i) })),
        ]
        const open = cards.filter((c) => c.enabled).length
        const need = Math.min(open, pc.action.keep - (cards.length - open))
        return { cards, mode: { kind: "many", min: need, max: need } }
    }
    if (pc.kind === "option") {
        const options = pc.options ?? []
        const shown = pc.optionCards ?? []
        if (shown.every((c) => c === null)) return null
        const cards = shown.flatMap((c, i) => (c === null ? [] : [{ key: options[i]!, cardId: c.cardId, zone: c.zone, enabled: true, ...(c.note !== undefined ? { note: c.note } : {}), ...(c.effectNote !== undefined ? { effectNote: c.effectNote } : {}), ...(c.rebirth !== undefined ? { rebirth: c.rebirth } : {}) }]))
        return { cards, mode: { kind: "one" }, others: options.filter((_, i) => shown[i] === null) }
    }
    // 相手の手元から選ぶ待ちは、候補にカードの番号が入っている（actions/drawDiscard.ts）
    const tegamoto = [...state.players.p1.tegamoto, ...state.players.p2.tegamoto]
    if (pc.kind === "target" && pc.candidates.length > 0 && pc.candidates.every((id) => tegamoto.includes(id))) {
        return { cards: pc.candidates.map((id) => ({ key: id, cardId: id, zone: "tegamoto" as const, enabled: true })), mode: { kind: "one" } }
    }
    // 押すたびにサーバーが印を付け外しする待ち（selectedCardIndices）は、自分の手札をそのまま押すもの（④）だけ
    if (pc.kind !== "card" || pc.cardZone === undefined || pc.selectedCardIndices !== undefined) return null
    const indices = pc.cardIndices ?? []
    if (pc.cardZone === "reveal") {
        const zone = state.revealedCards?.fromHand ? ("handOpen" as const) : ("reveal" as const)
        const cards = (state.revealedCards?.cardIds ?? []).map((cardId, i) => ({ key: String(i), cardId, zone, enabled: indices.includes(i) }))
        return { cards: [...cards, ...takenCards(state)], mode: { kind: "one" } }
    }
    const owner = state.players[pc.cardOwner ?? pc.pid]
    if (pc.cardZone === "hand" && owner === state.players[pc.pid]) return null // ④ 自分の手札はそのまま押す
    const zoneCards = { trash: owner.trashCards, tegamoto: owner.tegamoto, deck: owner.deck, hand: owner.hand, burst: owner.burst === null ? [] : [owner.burst] }[pc.cardZone]
    const zone = pc.cardZone === "hand" ? ("oppHandSeen" as const) : pc.cardZone
    return { cards: indices.map((i) => ({ key: String(i), cardId: zoneCards[i]!, zone, enabled: true })), mode: { kind: "one" } }
}

// viewer＝null は観戦者。pc は発生源を補ったもの（withChoiceSourceCard）。null＝この欄では出さない（はい・いいえ、数、場や手札をそのまま押す選択など）
export function cardPickViewFor(state: GameState, viewer: PlayerId | null, pc: PendingChoice, isPublic: (cardId: string) => boolean): CardPickView | null {
    const picked = pickCards(state, pc)
    if (picked === null || picked.cards.length === 0) return null
    const source = pickSource(state, pc)
    const { cards, mode, others = [] } = picked
    const audience = audienceOf(cards)
    if (viewer === pc.pid) {
        return { source, ask: askOf(pc, source), audience, cards, others, mode, decline: pc.optional ? pc.skipLabel ?? declineLabelOf(pc) : null }
    }
    // 見ているだけの人には、全部が二人に見えているときだけ送る。案内の文は選ぶ人だけの情報を含みうるので差し替える
    if (audience !== "both" || cards.every((c) => c.zone === "field") || source === null) return null
    // 使っている途中の【アクセル】などは、発生源がまだ公開の場所に無い。カードは二人に見えているので、発生源だけ伏せて送る
    return { source: isPublic(source.cardId) ? source : null, ask: `${state.players[pc.pid].name}がカードを選んでいます`, audience, cards, others: [], mode, decline: null }
}
