// デッキ破棄からトラッシュ回収・召喚へつなぐアクションのハンドラ
import { takeFromTrash } from "../zones/trash"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import { handGainDenial } from "../handGate"
import type { ActionHandler, ActionRegistry } from "./types"
import { getCard, log, requestTrashReturn, returnTrashCardToHand, suspend } from "../GameState"
import { noteCoverage } from "../../../../shared/coverage"
import { isOnceNameUsed, markOnceNameUsed } from "../oncePerTurn"
import { summonFreeFromTrashIndex, payCost, requestCardChoice, resolveMagic } from "../EffectModules"
import { resolveTrashSummonNameTrigger } from "../trashOnNameSummoned"
import { cardHasColor, isTrashCardProtected, timedMagicLocked } from "../../../../shared/rules"
import { effectiveCost, trashCardCostAs } from "../../../../shared/cost"
import { lastMovedOf, recordMagicUsed } from "../record"
import { matchesPick } from "./revealAction"
import { addToHand } from "../zones/hand"

// BS08冥将アマイモン：自分のデッキを上から、指定系統を持つスピリットカードが出るまで（上限maxCount枚）破棄し、
// 出ればそのカード1枚を手札に戻す。デッキ切れ・上限到達まで出なければ手札には戻らない
// デッキを上から、指定コストのスピリットカードが出るまで破棄し（上限あり）、
// 出たらトラッシュからコストを支払わずに召喚する（BS11-038 天星馬ペガシーダ）
// kind:"trashSummonOnNameSummoned" の確認に「召喚する」と答えたとき／複数枚目の確認の解決（内部専用）
const summonFreeFromTrashIndexInternalHandler: ActionHandler<"summonFreeFromTrashIndexInternal"> = (ctx, action) => {
    resolveTrashSummonNameTrigger(ctx.state, ctx.owner, action)
}

// 「手札に戻せる」の確認（ask）に「戻す」と答えたとき／再開スタックから確認を出すときの解決（内部専用）
const trashReturnToHandInternalHandler: ActionHandler<"trashReturnToHandInternal"> = (ctx, action) => {
    const { state, owner } = ctx
    // 使用済みなら確認も出さない（同名2枚が同じステップに集まったときの2枚目。Q13885・Q25560）
    if (action.onceEffectId !== undefined && isOnceNameUsed(state, owner, action.cardId, action.onceEffectId)) return
    const covEff = action.onceEffectId !== undefined
        ? getCard(action.cardId).effects.find((e) => e.kind === "trashReturnOnEvent" && e.id === action.onceEffectId)
        : undefined
    if (covEff) noteCoverage(covEff, "trashReturnOnEvent")
    // 「手札に戻せる」（optional）の確認。matchByName / includeFieldMagics の分岐でも聞く（BS50-071）。
    // 承諾後の解決は ask を外した同じ action で行うので、同名の選択はそのまま続く
    if (action.ask && state.interactiveTargets && ctx.chosenCardIndex === undefined) {
        const { ask: _ask, ...rest } = action
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `トラッシュの${getCard(action.cardId).name}を手札に戻しますか？`,
            candidates: [],
            options: ["戻す"],
            optional: true,
            confirm: true,
            action: rest,
            selfInstanceId: null,
            sourceCardId: action.cardId,
        })
        return
    }
    if (action.includeFieldMagics) {
        const card = getCard(action.cardId)
        const player = state.players[owner]
        const matches = (id: string): boolean => (action.matchByName ? getCard(id).name === card.name : id === action.cardId)
        const fieldIndices = player.field.magics.map((m, i) => (matches(m.cardId) ? i : -1)).filter((i) => i !== -1)
        const trashIndices = player.trashCards.map((id, i) => (matches(id) ? i : -1)).filter((i) => i !== -1)
        const fieldDenied = fieldIndices.length > 0 && handGainDenial(state, { pid: owner, from: "fieldMagic", cause: "effect" }) !== null
        const trashDenied = trashIndices.length > 0 && handGainDenial(state, { pid: owner, from: "trash", cause: "effect", cardId: action.cardId }) !== null
        const usableField = fieldDenied ? [] : fieldIndices
        const usableTrash = trashDenied ? [] : trashIndices
        if (usableField.length === 0 && usableTrash.length === 0) {
            if (fieldDenied || trashDenied) log(state, `${card.name}は、効果によって手札が増やせないため戻らなかった。`)
            return
        }
        let zone: "field" | "trash"
        if (ctx.chosenOption === "フィールドから戻す" && usableField.length > 0) {
            zone = "field"
        } else if (ctx.chosenOption === "トラッシュから戻す" && usableTrash.length > 0) {
            zone = "trash"
        } else if (state.interactiveTargets && usableField.length > 0 && usableTrash.length > 0) {
            suspend(state, {
                pid: owner,
                kind: "option",
                prompt: `手札に戻す「${card.name}」の場所を選んでください`,
                candidates: [],
                options: ["フィールドから戻す", "トラッシュから戻す"],
                optional: false,
                action,
                selfInstanceId: null,
                sourceCardId: action.cardId,
            })
            return
        } else if (usableField.some((i) => player.field.magics[i]?.cardId === action.cardId)) {
            zone = "field"
        } else if (usableTrash.some((i) => player.trashCards[i] === action.cardId)) {
            zone = "trash"
        } else {
            zone = usableField.length > 0 ? "field" : "trash"
        }
        if (zone === "field") {
            const pickIdx = usableField.find((i) => player.field.magics[i]?.cardId === action.cardId) ?? usableField[0]!
            const picked = player.field.magics.splice(pickIdx, 1)[0]!
            if (action.onceEffectId !== undefined) markOnceNameUsed(state, owner, action.cardId, action.onceEffectId)
            addToHand(state, owner, [zoneCardId(picked)], { gate: "checked", beforeNotify: () => log(state, `${getCard(picked.cardId).name}はフィールドから手札に戻った。`) })
            return
        }
        const pickIdx = usableTrash.find((i) => player.trashCards[i] === action.cardId) ?? usableTrash[0]!
        const pickedId = player.trashCards[pickIdx]!
        if (action.onceEffectId !== undefined) markOnceNameUsed(state, owner, action.cardId, action.onceEffectId)
        if (takeFromTrash(state, owner, pickIdx, { effectOf: owner, sourceCardId: action.cardId }) === null) return
        addToHand(state, owner, [pickedId], { gate: "checked", beforeNotify: () => log(state, `${getCard(pickedId).name}はトラッシュから手札に戻った。`) })
        return
    }
    if (action.matchByName) {
        const card = getCard(action.cardId)
        if (handGainDenial(state, { pid: owner, from: "trash", cause: "effect", cardId: action.cardId })) {
            log(state, `${card.name}は、効果によって手札が増やせないためトラッシュに残った。`)
            return
        }
        const player = state.players[owner]
        const indices = player.trashCards.map((id, i) => (getCard(id).name === card.name ? i : -1)).filter((i) => i !== -1)
        if (indices.length === 0) return
        let pickIdx: number
        if (ctx.chosenCardIndex !== undefined && indices.includes(ctx.chosenCardIndex)) {
            pickIdx = ctx.chosenCardIndex
        } else if (state.interactiveTargets && indices.length >= 2) {
            suspend(state, {
                pid: owner,
                kind: "card",
                prompt: `トラッシュから手札に戻す「${card.name}」を選んでください`,
                candidates: [],
                cardZone: "trash",
                cardOwner: owner,
                cardIndices: indices,
                optional: false,
                action,
                selfInstanceId: null,
                sourceCardId: action.cardId,
            })
            return
        } else {
            // 非対話は効果の発生源と同じ cardId（例：BSC22-123）を優先する
            pickIdx = indices.find((i) => player.trashCards[i] === action.cardId) ?? indices[0]!
        }
        const pickedId = player.trashCards[pickIdx]!
        if (action.onceEffectId !== undefined) markOnceNameUsed(state, owner, action.cardId, action.onceEffectId)
        if (takeFromTrash(state, owner, pickIdx, { effectOf: owner, sourceCardId: action.cardId }) === null) return
        addToHand(state, owner, [pickedId], { gate: "checked", beforeNotify: () => log(state, `${getCard(pickedId).name}はトラッシュから手札に戻った。`) })
        return
    }
    if (action.ask) requestTrashReturn(state, owner, action.cardId, action.onceEffectId)
    else returnTrashCardToHand(state, owner, action.cardId, action.onceEffectId)
}

// 「その後、トラッシュにあるそのカードを〜」：直前に動いたカードのうち pick に合う最後の1枚。
// 誘発などでトラッシュを離れていたら何もしない（2026-09-27 ユーザー確認）
const takeLastHandler: ActionHandler<"takeLast"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const player = state.players[owner]
    const cardId = [...lastMovedOf(state)].reverse().find((id) => matchesPick(id, action.pick, player.trashCards.includes(id) ? trashCardCostAs(state, owner, getCard(id)) : undefined))
    const idx = cardId === undefined ? -1 : player.trashCards.lastIndexOf(cardId)
    if (cardId === undefined || idx === -1) {
        log(state, `${sourceName}：対象のカードがトラッシュになかった。`)
        return
    }
    if (action.to === "summon") {
        const srcColors = ctx.srcColors ?? (ctx.self ? getCard(ctx.self.cardId).colors : ctx.sourceCardId !== undefined ? getCard(ctx.sourceCardId).colors : [])
        summonFreeFromTrashIndex(state, owner, sourceName, idx, { ...(action.skipOnSummon ? { skipOnSummon: true as const } : {}), effectSourceColors: srcColors })
        return
    }
    if (handGainDenial(state, { pid: owner, from: "trash", cause: "effect", cardId })) {
        log(state, `${sourceName}：効果によって手札が増やせないため、${getCard(cardId).name}はトラッシュに残った。`)
        return
    }
    if (takeFromTrash(state, owner, idx, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? ctx.self?.cardId ?? null }) === null) return
    addToHand(state, owner, [cardId], { gate: "checked", beforeNotify: () => log(state, `${player.name}は${sourceName}の効果で${getCard(cardId).name}を手札に戻した。`) })
}

const handlers = {
    takeLast: takeLastHandler,
    summonFreeFromTrashIndexInternal: summonFreeFromTrashIndexInternalHandler,
    trashReturnToHandInternal: trashReturnToHandInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
