// 相手の手札・手元・フィールド（合体ブレイヴ個別可）から keep 枚を残すカードとして指定し、
// 指定されなかったカードを自分が決めた順でデッキの下へ戻す（BS43-X04・Q7042・Q7044〜Q7050）
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { zoneCardId } from "../../../../shared/rules/cardFace"
import type { ActionHandler, ActionRegistry } from "./types"
import { attemptOf } from "./filter"
import { emitEvent, flushBounces, isResisted, markBounce, refreshLevelAsOverrides } from "../EffectModules"
import { getCard, log, pushResumeFrames, pushSameEffectContinuation, suspend } from "../GameState"
import { continueZoneFreeSummonCandidates } from "../handFreeSummon"
import { markNexusBounce } from "../returnMoveOrder"
import { redirectedTargetId, settleTargets } from "../designation"
import { discardHandAndTegamotoAll } from "./drawDiscard"
import { askRedirectOrKagemusha, kourinOriginRedirectCandidates, tenmaKagemushaHandCandidates } from "../kagemusha"
import { bounceDenial } from "../bounceGate"
import { handCardSelfImmune, handImmuneFor } from "../../../../shared/rules/handImmunity"
import { tegamotoImmuneFor } from "../../../../shared/rules/tegamotoImmunity"
import { canBeTargeted, isWaiting } from "../../../../shared/rules/waiting"
import { isTokenCard } from "../../../../shared/cardDb"
import { hostsOf, nonGrandwalkerCombinedBraves } from "../../../../shared/rules"
import { targetableNexuses, targetableSpirits } from "../targeting"
import { faceDownSummonOnLeave, takeTegamotoFaceDownForDeckBottom } from "../zones/tegamotoLeave"
import type { CardInstance } from "../../type"
import type { InternalAction } from "../../types/internalAction"
import type { EffectAttempt } from "../../../../shared/rules"
import { takeManyFromHand } from "../zones/hand"

type ReturnItem =
    | { kind: "hand"; key: string; index: number; cardId: string }
    | { kind: "tegamoto"; key: string; index: number; cardId: string }
    | { kind: "tegamotoFaceDown"; key: string; index: number; cardId: string }
    | { kind: "kimera"; key: string; index: number; cardId: string }
    | { kind: "combinedBrave"; key: string; brave: CardInstance; cardId: string }
    | { kind: "battler"; key: string; inst: CardInstance; cardId: string }
    | { kind: "origin"; key: string; hostInstanceId: string; cardId: string }
    | { kind: "nexus"; key: string; inst: CardInstance; cardId: string }
    | { kind: "attachedBrave"; key: string; brave: CardInstance; cardId: string }

function fieldSelectableCards(
    state: Parameters<ActionHandler<"keepAndReturnRest">>[0]["state"],
    targetPid: "p1" | "p2",
    attempt: EffectAttempt,
): { battlerList: CardInstance[]; nexusList: CardInstance[]; combinedBraveList: CardInstance[] } {
    const player = state.players[targetPid]
    const battlerList = targetableSpirits(state, targetPid, (inst) => !isResisted(state, targetPid, inst, attempt), { kinds: ["spirit", "ultimate"] })
    const nexusList = targetableNexuses(state, targetPid, (inst) => !isResisted(state, targetPid, inst, attempt))
    // Q7048：効果を受けないスピリット/アルティメットに合体しているブレイヴも指定できず、デッキの下にも戻らない
    // Q1209：創界神ネクサスと合体中のブレイヴは対象外
    const combinedBraveList = nonGrandwalkerCombinedBraves(player).filter((brave) => {
        if (isWaiting(brave)) return false
        if (isResisted(state, targetPid, brave, attempt)) return false
        const hosts = hostsOf(player, brave)
        if (hosts.some((h) => isResisted(state, targetPid, h, attempt))) return false
        return true
    })
    return { battlerList, nexusList, combinedBraveList }
}

const keepAndReturnRestHandler: ActionHandler<"keepAndReturnRest"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcType, targetInstanceId, chosenOption, chosenOrder } = ctx
    const targetPid = opp
    const player = state.players[targetPid]
    const attempt = attemptOf(ctx, "bounce", "area")

    const zones: readonly ("hand" | "tegamoto" | "field" | "grandwalker")[] = action.zones
    const useHand = zones.includes("hand")
    const useTegamoto = zones.includes("tegamoto")
    const useField = zones.includes("field")
    const useGrandwalker = zones.includes("grandwalker")

    // Q7048：「自分の手札は相手の効果を受けない」なら手札は指定もできず戻りもしない
    const handImmune = useHand && targetPid !== owner && handImmuneFor(state, targetPid, srcType)
    const selectableHandIndices = useHand && !handImmune ? player.hand.map((_, i) => i) : []
    const selectableTegamotoIndices = useTegamoto ? player.tegamoto.map((_, i) => i) : []
    // 裏向きの手元も手元のカード（Q650）。指定・枚数・戻しのすべてに入れる（#2555）
    const selectableTegamotoFaceDownIndices = useTegamoto ? player.tegamotoFaceDown.map((_, i) => i) : []
    // オープンしてフィールドに置かれたスピリットカード（PLACED_SPIRIT_CARDS.md §2）。同名が2枚あっても番号で1枚ずつ選べる
    const selectableKimeraIndices = useField ? player.kimeraCards.map((_, i) => i) : []
    const { battlerList, nexusList, combinedBraveList } = useField
        ? fieldSelectableCards(state, targetPid, attempt)
        : { battlerList: [], nexusList: [], combinedBraveList: [] }
    const grandwalkerList = useGrandwalker
        ? player.field.grandwalkers.filter((gw) => canBeTargeted(state, gw) && !isResisted(state, targetPid, gw, attempt))
        : []
    const selectableFieldIds = [
        ...battlerList.map((i) => i.instanceId),
        ...nexusList.map((i) => i.instanceId),
        ...grandwalkerList.map((i) => i.instanceId),
        ...combinedBraveList.map((i) => i.instanceId),
    ]

    let keptFieldIds = [...(action.keptFieldIds ?? [])]
    let keptHandIndices = [...(action.keptHandIndices ?? [])]
    let keptTegamotoIndices = [...(action.keptTegamotoIndices ?? [])]
    let keptTegamotoFaceDownIndices = [...(action.keptTegamotoFaceDownIndices ?? [])]
    let keptKimeraIndices = [...(action.keptKimeraIndices ?? [])]

    // 裏向きの手元からの召喚を聞き終えた：召喚で増えたカードは指定の後に出たので戻さず、手元の位置はずれているので引き直す
    if (typeof action.faceDownSummon === "object") {
        const { fieldBefore, keptCards } = action.faceDownSummon
        keptFieldIds.push(...selectableFieldIds.filter((id) => !fieldBefore.includes(id)))
        const kept = [...keptCards]
        keptTegamotoFaceDownIndices = player.tegamotoFaceDown.flatMap((cardId, i) => {
            const at = kept.indexOf(cardId)
            if (at === -1) return []
            kept.splice(at, 1)
            return [i]
        })
        action = { ...action, faceDownSummon: "done" }
    }

    // 再入時：今回選んだ1枚を反映する（まだ指定段階のとき）
    if (action.kourinPhase === undefined && !action.restNonFieldDone) {
        if (targetInstanceId !== undefined && selectableFieldIds.includes(targetInstanceId) && !keptFieldIds.includes(targetInstanceId)) {
            keptFieldIds.push(targetInstanceId)
        } else if (chosenOption !== undefined) {
            if (chosenOption.startsWith("hand:")) {
                const idx = Number(chosenOption.slice(5))
                if (selectableHandIndices.includes(idx) && !keptHandIndices.includes(idx)) keptHandIndices.push(idx)
            } else if (chosenOption.startsWith("tegamotoFaceDown:")) {
                const idx = Number(chosenOption.slice(17))
                if (selectableTegamotoFaceDownIndices.includes(idx) && !keptTegamotoFaceDownIndices.includes(idx)) keptTegamotoFaceDownIndices.push(idx)
            } else if (chosenOption.startsWith("tegamoto:")) {
                const idx = Number(chosenOption.slice(9))
                if (selectableTegamotoIndices.includes(idx) && !keptTegamotoIndices.includes(idx)) keptTegamotoIndices.push(idx)
            } else if (chosenOption.startsWith("kimera:")) {
                const idx = Number(chosenOption.slice(7))
                if (selectableKimeraIndices.includes(idx) && !keptKimeraIndices.includes(idx)) keptKimeraIndices.push(idx)
            }
        }
    }

    const totalSelectable = selectableHandIndices.length + selectableTegamotoIndices.length + selectableTegamotoFaceDownIndices.length + selectableKimeraIndices.length + selectableFieldIds.length
    const alreadyPicking = keptFieldIds.length > 0 || keptHandIndices.length > 0 || keptTegamotoIndices.length > 0 || keptTegamotoFaceDownIndices.length > 0 || keptKimeraIndices.length > 0

    // 指定できるカードが keep 枚以下なら全部残る
    if (!alreadyPicking && action.kourinPhase === undefined && !action.restNonFieldDone && totalSelectable <= action.keep) {
        log(state, `${sourceName}：指定できるカードが${action.keep}枚以下のため、すべて残った。`)
        return
    }

    // Step 1: 残すカードを keep 枚になるまで指定する
    if (action.kourinPhase === undefined && !action.restNonFieldDone) {
        const keptCount = keptFieldIds.length + keptHandIndices.length + keptTegamotoIndices.length + keptTegamotoFaceDownIndices.length + keptKimeraIndices.length
        const remainingFieldIds = selectableFieldIds.filter((id) => !keptFieldIds.includes(id))
        const remainingHandIndices = selectableHandIndices.filter((i) => !keptHandIndices.includes(i))
        const remainingTegamotoIndices = selectableTegamotoIndices.filter((i) => !keptTegamotoIndices.includes(i))
        const remainingTegamotoFaceDownIndices = selectableTegamotoFaceDownIndices.filter((i) => !keptTegamotoFaceDownIndices.includes(i))
        const remainingKimeraIndices = selectableKimeraIndices.filter((i) => !keptKimeraIndices.includes(i))
        const remainingTotal = remainingFieldIds.length + remainingHandIndices.length + remainingTegamotoIndices.length + remainingTegamotoFaceDownIndices.length + remainingKimeraIndices.length

        if (keptCount < action.keep && remainingTotal > 0) {
            const need = action.keep - keptCount
            if (state.interactiveTargets) {
                const zoneOptions = [
                    ...remainingHandIndices.map((i) => `hand:${i}`),
                    ...remainingTegamotoIndices.map((i) => `tegamoto:${i}`),
                    ...remainingTegamotoFaceDownIndices.map((i) => `tegamotoFaceDown:${i}`),
                    ...remainingKimeraIndices.map((i) => `kimera:${i}`),
                ]
                suspend(state, {
                    pid: owner,
                    kind: "target",
                    prompt: `${sourceName}：残すカードを選んでください（あと ${need} 枚）`,
                    candidates: remainingFieldIds,
                    selectedIds: keptFieldIds,
                    ...(zoneOptions.length > 0 ? { options: zoneOptions } : {}),
                    keepZonePick: {
                        handIndices: selectableHandIndices,
                        selectedHandIndices: keptHandIndices,
                        tegamotoIndices: selectableTegamotoIndices,
                        selectedTegamotoIndices: keptTegamotoIndices,
                        tegamotoFaceDownIndices: selectableTegamotoFaceDownIndices,
                        selectedTegamotoFaceDownIndices: keptTegamotoFaceDownIndices,
                        kimeraIndices: selectableKimeraIndices,
                        selectedKimeraIndices: keptKimeraIndices,
                        ownerPid: targetPid,
                    },
                    optional: false,
                    action: {
                        ...action,
                        keptFieldIds,
                        keptHandIndices,
                        keptTegamotoIndices,
                        keptTegamotoFaceDownIndices,
                        keptKimeraIndices,
                    },
                    selfInstanceId: self ? self.instanceId : null,
                })
                return
            }
            // 非対話モード：フィールド → 手元 → 手札 の順で keep 枚まで自動指定する
            let left = need
            for (const id of remainingFieldIds) {
                if (left <= 0) break
                keptFieldIds.push(id)
                left--
            }
            for (const idx of remainingKimeraIndices) {
                if (left <= 0) break
                keptKimeraIndices.push(idx)
                left--
            }
            for (const idx of remainingTegamotoIndices) {
                if (left <= 0) break
                keptTegamotoIndices.push(idx)
                left--
            }
            for (const idx of remainingTegamotoFaceDownIndices) {
                if (left <= 0) break
                keptTegamotoFaceDownIndices.push(idx)
                left--
            }
            for (const idx of remainingHandIndices) {
                if (left <= 0) break
                keptHandIndices.push(idx)
                left--
            }
        }
    }

    if (action.to === "trash") {
        discardHandAndTegamotoAll(ctx, targetPid, { hand: keptHandIndices, tegamoto: keptTegamotoIndices, tegamotoFaceDown: keptTegamotoFaceDownIndices })
        return
    }

    // Step 2: フィールドの【煌空蝉】・【影武者】による対象の付け替え（Q7042・Q7049）
    let fieldLimitIds: string[] | undefined =
        (chosenOrder !== undefined || action.faceDownSummon !== undefined) && action.picked?.redirectedTo !== undefined ? action.picked.ids : undefined
    let redirectDone = false

    if (!action.restNonFieldDone && useField && chosenOrder === undefined && action.faceDownSummon === undefined) {
        // 2a: 指定された側（keptFieldIds）に【煌空蝉】・【天魔・影武者】があるか（Q7042 前段・Q17283）
        if (action.kourinPhase === undefined && targetPid !== owner) {
            const keptKourin = state.interactiveTargets
                ? kourinOriginRedirectCandidates(state, targetPid, srcType, keptFieldIds, ctx.srcExtraTypes)
                : []
            const keptTenma = state.interactiveTargets
                ? tenmaKagemushaHandCandidates(state, targetPid, srcType, keptFieldIds, [], ctx.srcExtraTypes)
                : []
            if (keptKourin.length > 0 || keptTenma.length > 0) {
                askRedirectOrKagemusha(
                    ctx,
                    { ...action, keptFieldIds, keptHandIndices, keptTegamotoIndices, keptTegamotoFaceDownIndices, keptKimeraIndices, kourinPhase: "kept" },
                    keptFieldIds,
                    [],
                    keptTenma,
                    keptKourin,
                    true,
                )
                return
            }
        } else if (action.kourinPhase === "kept" && action.picked?.settled === true) {
            const redirected = action.picked.redirectedTo
            if (redirected !== undefined) {
                // Q7042 前段：指定したカードが【煌空蝉】／【天魔・影武者】で召喚したスピリットのみになり、それ以外の効果を受けるカードを戻す
                keptFieldIds = [redirected]
                redirectDone = true
            }
        }

        // 2b: 指定されなかった側（restFieldIds）の【煌空蝉】・【影武者】・【天魔・影武者】（Q7042 後段・Q7049・Q17283）
        if (!redirectDone) {
            const latestField = fieldSelectableCards(state, targetPid, attempt)
            // Q17283：すでに「フィールドからデッキに戻らない」効果を受けていて指定されなかったスピリットは戻す対象に含まれない
            const restAllFieldIds = [
                ...latestField.battlerList.filter((i) => bounceDenial(state, targetPid, i, "deckBottom", true) === null).map((i) => i.instanceId),
                ...latestField.nexusList.map((i) => i.instanceId),
            ].filter((id) => !keptFieldIds.includes(id))

            const isRestReentry = action.kourinPhase === "rest" && action.picked !== undefined
            const { picked: _p, ...actionWithoutPicked } = action
            const actionForRest = isRestReentry
                ? action
                : { ...actionWithoutPicked, keptFieldIds, keptHandIndices, keptTegamotoIndices, keptTegamotoFaceDownIndices, keptKimeraIndices, kourinPhase: "rest" as const }
            const settled = settleTargets(ctx, actionForRest, restAllFieldIds, restAllFieldIds, attempt)
            if (settled === null) return
            const redirected = redirectedTargetId(ctx, actionForRest) !== undefined
            if (redirected) {
                // Q7042 後段・Q7049：フィールドからデッキの下に戻るカードは召喚したスピリットのみになる
                fieldLimitIds = settled
            }
        }
    }

    // 最新の盤面から、戻す対象を確定する
    const latestField = useField
        ? fieldSelectableCards(state, targetPid, attempt)
        : { battlerList: [], nexusList: [], combinedBraveList: [] }

    // Step 3: 戻る予定のカード全部（手札・手元・合体ブレイヴ・スピリット/アルティメット・煌臨元・ネクサス）の順番を1回で決める（Q7044）
    const restHandIndices = selectableHandIndices.filter((i) => !keptHandIndices.includes(i))
    // Q7050：指定されなかった手札のうち相手の効果を受けないカードは公開して手札に残す
    const immuneHandIds: string[] = []
    const movableHandIndices: number[] = []
    for (const i of restHandIndices) {
        const cardId = player.hand[i]!
        if (targetPid !== owner && handCardSelfImmune(state, targetPid, cardId)) {
            immuneHandIds.push(cardId)
        } else {
            movableHandIndices.push(i)
        }
    }
    if (immuneHandIds.length > 0 && chosenOrder === undefined && action.faceDownSummon === undefined) {
        log(state, `${sourceName}：${player.name}は相手の効果を受けない手札「${immuneHandIds.map((id) => getCard(id).name).join("、")}」を公開し、手札に残した。`)
    }
    const movableTegamotoIndices = selectableTegamotoIndices.filter(
        (i) => !keptTegamotoIndices.includes(i) && !tegamotoImmuneFor(state, targetPid, owner, { kind: "card", cardId: player.tegamoto[i]!, faceDown: false }),
    )
    const movableTegamotoFaceDownIndices = selectableTegamotoFaceDownIndices.filter(
        (i) => !keptTegamotoFaceDownIndices.includes(i) && !tegamotoImmuneFor(state, targetPid, owner, { kind: "card", faceDown: true }),
    )
    const movableKimeraIndices = fieldLimitIds !== undefined ? [] : selectableKimeraIndices.filter((i) => !keptKimeraIndices.includes(i))
    // フィールドが【煌空蝉】/【影武者】で別スピリット1体に付け替えられたときは、元の合体ブレイヴは戻さない
    const movableCombinedBraves =
        fieldLimitIds !== undefined
            ? []
            : latestField.combinedBraveList.filter((b) => !keptFieldIds.includes(b.instanceId))
    const returnBattlers = useField
        ? latestField.battlerList.filter((inst) =>
              fieldLimitIds !== undefined ? fieldLimitIds.includes(inst.instanceId) : !keptFieldIds.includes(inst.instanceId),
          )
        : []
    const returnNexuses = useField
        ? latestField.nexusList.filter((inst) =>
              fieldLimitIds !== undefined ? fieldLimitIds.includes(inst.instanceId) : !keptFieldIds.includes(inst.instanceId),
          )
        : []
    const returnGrandwalkers = useGrandwalker
        ? player.field.grandwalkers.filter(
              (gw) => canBeTargeted(state, gw) && !isResisted(state, targetPid, gw, attempt) && !keptFieldIds.includes(gw.instanceId),
          )
        : []

    const items: ReturnItem[] = [
        ...movableHandIndices.map((index) => ({ kind: "hand" as const, key: `hand:${index}`, index, cardId: player.hand[index]! })),
        ...movableTegamotoIndices.map((index) => ({ kind: "tegamoto" as const, key: `tegamoto:${index}`, index, cardId: player.tegamoto[index]! })),
        ...movableTegamotoFaceDownIndices.map((index) => ({ kind: "tegamotoFaceDown" as const, key: `tegamotoFaceDown:${index}`, index, cardId: player.tegamotoFaceDown[index]! })),
        ...movableKimeraIndices.map((index) => ({ kind: "kimera" as const, key: `kimera:${index}`, index, cardId: player.kimeraCards[index]! })),
        ...movableCombinedBraves.map((brave) => ({ kind: "combinedBrave" as const, key: `brave:${brave.instanceId}`, brave, cardId: zoneCardId(brave) })),
    ]
    const listedBraveIds = new Set(movableCombinedBraves.map((b) => b.instanceId))
    for (const inst of returnBattlers) {
        if (!isTokenCard(inst.cardId)) {
            items.push({ kind: "battler", key: `field:${inst.instanceId}`, inst, cardId: zoneCardId(inst) })
        }
        const origins = inst.kourinOrigins ?? []
        for (let oi = 0; oi < origins.length; oi++) {
            items.push({ kind: "origin", key: `origin:${inst.instanceId}:${oi}`, hostInstanceId: inst.instanceId, cardId: origins[oi]! })
        }
        // 付け替え先のスピリットに合体している未指定ブレイヴも一緒に戻る候補として並べる（残置を選べば並びから抜ける）
        if (fieldLimitIds !== undefined && inst.braveRefs) {
            for (const ref of inst.braveRefs) {
                if (listedBraveIds.has(ref.instanceId) || keptFieldIds.includes(ref.instanceId)) continue
                const brave = player.field.combinedBraves.find((b) => b.instanceId === ref.instanceId)
                if (brave && !isWaiting(brave)) {
                    listedBraveIds.add(brave.instanceId)
                    items.push({ kind: "attachedBrave", key: `brave:${brave.instanceId}`, brave, cardId: zoneCardId(brave) })
                }
            }
        }
    }
    for (const inst of returnNexuses) {
        items.push({ kind: "nexus", key: `field:${inst.instanceId}`, inst, cardId: zoneCardId(inst) })
    }
    for (const inst of returnGrandwalkers) {
        items.push({ kind: "nexus", key: `field:${inst.instanceId}`, inst, cardId: zoneCardId(inst) })
    }

    const settledAction = {
        ...action,
        keptFieldIds,
        keptHandIndices,
        keptTegamotoIndices,
        keptTegamotoFaceDownIndices,
        keptKimeraIndices,
        kourinPhase: "rest" as const,
        ...(fieldLimitIds !== undefined
            ? {
                  picked: {
                      ids: fieldLimitIds,
                      passed: [],
                      failed: [],
                      settled: true as const,
                      ...(fieldLimitIds[0] !== undefined ? { redirectedTo: fieldLimitIds[0] } : {}),
                  },
              }
            : {}),
    }

    // 「裏向きで手元にあるこのカードは、相手の効果でデッキに戻るとき、召喚できる」。戻る順番を決める前に持ち主へ聞く
    if (targetPid !== owner && action.faceDownSummon === undefined && chosenOrder === undefined) {
        const offers = movableTegamotoFaceDownIndices.map((i) => player.tegamotoFaceDown[i]!).filter((id) => faceDownSummonOnLeave(state, targetPid, id, "deck"))
        if (offers.length > 0) {
            const next = {
                ...settledAction,
                faceDownSummon: { fieldBefore: selectableFieldIds, keptCards: keptTegamotoFaceDownIndices.map((i) => player.tegamotoFaceDown[i]!) },
            }
            continueZoneFreeSummonCandidates(state, offers.map((cardId) => ({ pid: targetPid, cardId, zone: "tegamotoFaceDown" as const, pay: "free" as const, summonAllCandidates: true as const })))
            if (state.pendingChoice) pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self?.instanceId ?? null, actorPid: owner, action: next }])
            else ctx.resolve(next)
            return
        }
    }

    // Q7044：手札・手元・フィールドの戻る予定カード全部を1回の選択で好きな順番に並べる
    if (chosenOrder === undefined && state.interactiveTargets && items.length >= 2) {
        suspend(state, {
            pid: owner,
            kind: "option",
            prompt: `${sourceName}：デッキの下に戻す順番を選んでください（${items.length}枚）`,
            candidates: [],
            orderPick: {
                keys: items.map((x) => x.key),
                cardIds: items.map((x) => x.cardId),
            },
            optional: false,
            action: settledAction,
            selfInstanceId: self ? self.instanceId : null,
        })
        return
    }

    const orderedItems =
        chosenOrder !== undefined
            ? chosenOrder.map((k) => items.find((x) => x.key === k)).filter((x): x is ReturnItem => x !== undefined)
            : items

    // 移動開始前のデッキを控えておき、全移動完了後に「実際にデッキの下へ加わった分」だけを決めた順へ並べ直す
    const preDeck = [...player.deck]
    const nonFieldItems = orderedItems.filter(
        (x): x is Extract<ReturnItem, { kind: "hand" | "tegamoto" | "tegamotoFaceDown" | "kimera" | "combinedBrave" }> =>
            x.kind === "hand" || x.kind === "tegamoto" || x.kind === "tegamotoFaceDown" || x.kind === "kimera" || x.kind === "combinedBrave",
    )
    const nonFieldCardIds: string[] = []

    if (nonFieldItems.length > 0) {
        const handToRemove = nonFieldItems.filter((x): x is Extract<ReturnItem, { kind: "hand" }> => x.kind === "hand").map((x) => x.index)
        const tegamotoToRemove = nonFieldItems.filter((x): x is Extract<ReturnItem, { kind: "tegamoto" }> => x.kind === "tegamoto").map((x) => x.index)
        const tegamotoFaceDownToRemove = nonFieldItems.filter((x): x is Extract<ReturnItem, { kind: "tegamotoFaceDown" }> => x.kind === "tegamotoFaceDown").map((x) => x.index)
        const kimeraToRemove = nonFieldItems.filter((x): x is Extract<ReturnItem, { kind: "kimera" }> => x.kind === "kimera").map((x) => x.index)
        const bravesToRemove = nonFieldItems.filter((x): x is Extract<ReturnItem, { kind: "combinedBrave" }> => x.kind === "combinedBrave").map((x) => x.brave)

        takeManyFromHand(state, targetPid, handToRemove)
        for (const idx of [...tegamotoToRemove].sort((a, b) => b - a)) player.tegamoto.splice(idx, 1)
        takeTegamotoFaceDownForDeckBottom(state, targetPid, tegamotoFaceDownToRemove)
        for (const idx of [...kimeraToRemove].sort((a, b) => b - a)) player.kimeraCards.splice(idx, 1)
        for (const brave of bravesToRemove) {
            for (const host of hostsOf(player, brave)) {
                host.braveRefs = (host.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
                if (host.braveRefs.length === 0) delete host.braveRefs
            }
            const at = player.field.combinedBraves.findIndex((b) => b.instanceId === brave.instanceId)
            if (at !== -1) player.field.combinedBraves.splice(at, 1)
        }
        for (const item of nonFieldItems) {
            player.deck.push(item.cardId)
            nonFieldCardIds.push(item.cardId)
            if (item.kind === "combinedBrave") {
                const name = getCard(item.brave.cardId).name
                log(state, `${sourceName}：${player.name}の合体ブレイヴ「${name}」はデッキの一番下に戻った。`)
                emitEvent(state, { type: "returnToDeck", pid: targetPid, cardName: name, position: "bottom" })
            }
        }
        if (bravesToRemove.length > 0) refreshLevelAsOverrides(state)
        if (handToRemove.length > 0) log(state, `${sourceName}：${player.name}の手札${handToRemove.length}枚をデッキの下に戻した。`)
        if (tegamotoToRemove.length + tegamotoFaceDownToRemove.length > 0) log(state, `${sourceName}：${player.name}の手元${tegamotoToRemove.length + tegamotoFaceDownToRemove.length}枚をデッキの下に戻した。`)
        if (kimeraToRemove.length > 0) log(state, `${sourceName}：${player.name}のフィールドに置かれたカード${kimeraToRemove.length}枚をデッキの下に戻した。`)
    }

    // Step 4: フィールドのスピリット・アルティメット・ネクサスを共通の手順（待機・離れるときの効果・耐性）でデッキの下へ戻す。
    // 順番は Step 3 でまとめて決定済みなので、フィールド側や煌臨元側の個別順番選択は挟まない。
    // 合体ブレイヴだけ指定された場合は上の Step 3 でブレイヴが外されていないため、
    // ホストの離脱時に detachBravesOnLeave が走ってブレイヴはフィールドに残る（コアは持ち主が置く Q7047）
    const fieldScheduledCardIds: string[] = []
    if (useField || useGrandwalker) {
        const orderedFieldTargets = orderedItems.filter(
            (x): x is Extract<ReturnItem, { kind: "battler" | "nexus" }> => x.kind === "battler" || x.kind === "nexus",
        )
        const markedBattlerIds = new Set<string>()
        for (const item of orderedFieldTargets) {
            if (item.kind === "battler") {
                markedBattlerIds.add(item.inst.instanceId)
                if (markBounce(state, targetPid, item.inst, "deckBottom", sourceName, { skipDeckOrderPick: true })) {
                    if (!isTokenCard(item.inst.cardId)) fieldScheduledCardIds.push(zoneCardId(item.inst))
                    for (const oid of item.inst.kourinOrigins ?? []) fieldScheduledCardIds.push(oid)
                    if (fieldLimitIds !== undefined && item.inst.braveRefs) {
                        for (const ref of item.inst.braveRefs) {
                            if (keptFieldIds.includes(ref.instanceId)) continue
                            const brave = player.field.combinedBraves.find((b) => b.instanceId === ref.instanceId)
                            if (brave && !isWaiting(brave)) fieldScheduledCardIds.push(zoneCardId(brave))
                        }
                    }
                }
            } else {
                if (markNexusBounce(state, targetPid, item.inst, "deckBottom")) {
                    fieldScheduledCardIds.push(zoneCardId(item.inst))
                }
            }
        }
        // トークンなど orderPick に載せなかった battler も共通の戻し手順は通す
        for (const inst of returnBattlers) {
            if (markedBattlerIds.has(inst.instanceId)) continue
            markBounce(state, targetPid, inst, "deckBottom", sourceName, { skipDeckOrderPick: true })
        }

        const reorderAction: Extract<InternalAction, { type: "keepAndReturnReorderInternal" }> = {
            type: "keepAndReturnReorderInternal",
            targetPid,
            preDeck,
            nonFieldCardIds,
            fieldScheduledCardIds,
            desiredOrder: orderedItems.map((item) => ({
                cardId: item.cardId,
                kind: item.kind === "hand" || item.kind === "tegamoto" || item.kind === "tegamotoFaceDown" || item.kind === "kimera" || item.kind === "combinedBrave" ? "nonField" : "field",
            })),
        }

        if (state.currentEffectSource?.effectId !== undefined) {
            ctx.resolve({ type: "settleDerived" })
        } else {
            flushBounces(state)
        }
        if (fieldScheduledCardIds.length > 0) {
            if (state.pendingChoice) {
                pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: owner, action: reorderAction }])
            } else {
                applyKeepAndReturnReorder(state, reorderAction)
            }
        }
    }
}

function findAddedStart(preDeck: string[], deck: string[], nonFieldCardIds: string[]): number {
    if (preDeck.length === 0) return 0
    const maxK = Math.min(preDeck.length, deck.length - nonFieldCardIds.length)
    // 既定の経路：デッキ上からのドロー/破棄のみで、preDeck の末尾 k 枚が deck 先頭 k 枚と一致する
    for (let k = maxK; k >= 1; k--) {
        let ok = true
        for (let i = 0; i < k; i++) {
            if (preDeck[preDeck.length - k + i] !== deck[i]) {
                ok = false
                break
            }
        }
        if (!ok) continue
        if (nonFieldCardIds.length > 0) {
            let nfOk = true
            for (let j = 0; j < nonFieldCardIds.length; j++) {
                if (deck[k + j] !== nonFieldCardIds[j]) {
                    nfOk = false
                    break
                }
            }
            if (!nfOk) continue
        }
        return k
    }
    // 誘発でデッキの上に置かれた／preDeck が全部引かれたときの救済：nonFieldCardIds の先頭一致位置を探す
    if (nonFieldCardIds.length > 0) {
        for (let i = 0; i <= deck.length - nonFieldCardIds.length; i++) {
            let nfOk = true
            for (let j = 0; j < nonFieldCardIds.length; j++) {
                if (deck[i + j] !== nonFieldCardIds[j]) {
                    nfOk = false
                    break
                }
            }
            if (nfOk) return i
        }
        return -1
    }
    return 0
}

function applyKeepAndReturnReorder(
    state: Parameters<ActionHandler<"keepAndReturnReorderInternal">>[0]["state"],
    action: Extract<InternalAction, { type: "keepAndReturnReorderInternal" }>,
): void {
    const deck = state.players[action.targetPid].deck
    const addedStart = findAddedStart(action.preDeck, deck, action.nonFieldCardIds)
    if (addedStart < 0) return

    const removeIndices: number[] = []
    const nonFieldCounts = new Map<string, number>()
    for (let j = 0; j < action.nonFieldCardIds.length; j++) {
        const idx = addedStart + j
        if (idx < deck.length && deck[idx] === action.nonFieldCardIds[j]) {
            removeIndices.push(idx)
            const id = action.nonFieldCardIds[j]!
            nonFieldCounts.set(id, (nonFieldCounts.get(id) ?? 0) + 1)
        }
    }

    // nonField の後ろに加わったカードから、実際に戻ったフィールド分だけを末尾側から必要枚数ぶん拾う
    const fieldBudget = new Map<string, number>()
    for (const id of action.fieldScheduledCardIds) {
        fieldBudget.set(id, (fieldBudget.get(id) ?? 0) + 1)
    }
    const fieldCounts = new Map<string, number>()
    const afterStart = addedStart + action.nonFieldCardIds.length
    for (let i = deck.length - 1; i >= afterStart; i--) {
        const id = deck[i]!
        const left = fieldBudget.get(id) ?? 0
        if (left > 0) {
            fieldBudget.set(id, left - 1)
            fieldCounts.set(id, (fieldCounts.get(id) ?? 0) + 1)
            removeIndices.push(i)
        }
    }

    if (removeIndices.length === 0) return
    removeIndices.sort((a, b) => b - a)
    for (const idx of removeIndices) deck.splice(idx, 1)

    for (const entry of action.desiredOrder) {
        const map = entry.kind === "nonField" ? nonFieldCounts : fieldCounts
        const left = map.get(entry.cardId) ?? 0
        if (left > 0) {
            map.set(entry.cardId, left - 1)
            deck.push(entry.cardId)
        }
    }
}

const keepAndReturnReorderInternalHandler: ActionHandler<"keepAndReturnReorderInternal"> = (ctx, action) => {
    const { state, owner } = ctx
    // 念のため、まだ流れていない戻す待機があれば先に流してから並べ替える
    const hasUnflushed = (["p1", "p2"] as const).some((pid) => {
        const p = state.players[pid]
        return [...p.field.spirits, ...p.field.ultimates, ...nexusInstances(p)].some(
            (i) => i.waiting?.kind === "return" && i.waiting.resolving !== true,
        )
    })
    if (hasUnflushed) {
        const saved = state.currentEffectSource
        delete state.currentEffectSource
        try {
            flushBounces(state)
        } finally {
            if (saved !== undefined) state.currentEffectSource = saved
        }
        if (state.pendingChoice) {
            pushResumeFrames(state, [{ kind: "action", selfInstanceId: null, actorPid: owner, action }])
            return
        }
    }
    applyKeepAndReturnReorder(state, action)
}

const handlers = {
    keepAndReturnRest: keepAndReturnRestHandler,
    keepAndReturnReorderInternal: keepAndReturnReorderInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
