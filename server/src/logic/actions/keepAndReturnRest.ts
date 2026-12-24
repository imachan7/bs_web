// 相手の手札・手元・フィールド（合体ブレイヴ個別可）から keep 枚を残すカードとして指定し、
// 指定されなかったカードを自分が決めた順でデッキの下へ戻す（BS43-X04・Q7042・Q7044〜Q7050）
import type { ActionHandler, ActionRegistry } from "./types"
import { attemptOf } from "./filter"
import { emitEvent, flushBounces, isResisted, markBounce, refreshLevelAsOverrides } from "../EffectModules"
import { getCard, log, suspend } from "../GameState"
import { markNexusBounce } from "../returnMoveOrder"
import { redirectedTargetId, settleTargets } from "../designation"
import { askRedirectOrKagemusha, kourinOriginRedirectCandidates } from "../kagemusha"
import { handCardSelfImmune, handImmuneFor } from "../../../../shared/rules/handImmunity"
import { isWaiting } from "../../../../shared/rules/waiting"
import { hostsOf } from "../../../../shared/rules"
import { targetableNexuses, targetableSpirits } from "../targeting"
import type { CardInstance } from "../../type"
import type { EffectAttempt } from "../../../../shared/rules"

type NonFieldReturnItem =
    | { kind: "hand"; key: string; index: number; cardId: string }
    | { kind: "tegamoto"; key: string; index: number; cardId: string }
    | { kind: "combinedBrave"; key: string; brave: CardInstance; cardId: string }

function fieldSelectableCards(
    state: Parameters<ActionHandler<"keepAndReturnRest">>[0]["state"],
    targetPid: "p1" | "p2",
    attempt: EffectAttempt,
): { battlerList: CardInstance[]; nexusList: CardInstance[]; combinedBraveList: CardInstance[] } {
    const player = state.players[targetPid]
    const battlerList = targetableSpirits(state, targetPid, (inst) => !isResisted(state, targetPid, inst, attempt), { kinds: ["spirit", "ultimate"] })
    const nexusList = targetableNexuses(state, targetPid, (inst) => !isResisted(state, targetPid, inst, attempt))
    // Q7048：効果を受けないスピリット/アルティメットに合体しているブレイヴも指定できず、デッキの下にも戻らない
    const combinedBraveList = player.field.combinedBraves.filter((brave) => {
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

    const useHand = action.zones.includes("hand")
    const useTegamoto = action.zones.includes("tegamoto")
    const useField = action.zones.includes("field")

    // Q7048：「自分の手札は相手の効果を受けない」なら手札は指定もできず戻りもしない
    const handImmune = useHand && targetPid !== owner && handImmuneFor(state, targetPid, srcType)
    const selectableHandIndices = useHand && !handImmune ? player.hand.map((_, i) => i) : []
    const selectableTegamotoIndices = useTegamoto ? player.tegamoto.map((_, i) => i) : []
    const { battlerList, nexusList, combinedBraveList } = useField
        ? fieldSelectableCards(state, targetPid, attempt)
        : { battlerList: [], nexusList: [], combinedBraveList: [] }
    const selectableFieldIds = [
        ...battlerList.map((i) => i.instanceId),
        ...nexusList.map((i) => i.instanceId),
        ...combinedBraveList.map((i) => i.instanceId),
    ]

    let keptFieldIds = [...(action.keptFieldIds ?? [])]
    let keptHandIndices = [...(action.keptHandIndices ?? [])]
    let keptTegamotoIndices = [...(action.keptTegamotoIndices ?? [])]

    // 再入時：今回選んだ1枚を反映する（まだ指定段階のとき）
    if (action.kourinPhase === undefined && !action.restNonFieldDone) {
        if (targetInstanceId !== undefined && selectableFieldIds.includes(targetInstanceId) && !keptFieldIds.includes(targetInstanceId)) {
            keptFieldIds.push(targetInstanceId)
        } else if (chosenOption !== undefined) {
            if (chosenOption.startsWith("hand:")) {
                const idx = Number(chosenOption.slice(5))
                if (selectableHandIndices.includes(idx) && !keptHandIndices.includes(idx)) keptHandIndices.push(idx)
            } else if (chosenOption.startsWith("tegamoto:")) {
                const idx = Number(chosenOption.slice(9))
                if (selectableTegamotoIndices.includes(idx) && !keptTegamotoIndices.includes(idx)) keptTegamotoIndices.push(idx)
            }
        }
    }

    const totalSelectable = selectableHandIndices.length + selectableTegamotoIndices.length + selectableFieldIds.length
    const alreadyPicking = keptFieldIds.length > 0 || keptHandIndices.length > 0 || keptTegamotoIndices.length > 0

    // 指定できるカードが keep 枚以下なら全部残る
    if (!alreadyPicking && action.kourinPhase === undefined && !action.restNonFieldDone && totalSelectable <= action.keep) {
        log(state, `${sourceName}：指定できるカードが${action.keep}枚以下のため、すべて残った。`)
        return
    }

    // Step 1: 残すカードを keep 枚になるまで指定する
    if (action.kourinPhase === undefined && !action.restNonFieldDone) {
        const keptCount = keptFieldIds.length + keptHandIndices.length + keptTegamotoIndices.length
        const remainingFieldIds = selectableFieldIds.filter((id) => !keptFieldIds.includes(id))
        const remainingHandIndices = selectableHandIndices.filter((i) => !keptHandIndices.includes(i))
        const remainingTegamotoIndices = selectableTegamotoIndices.filter((i) => !keptTegamotoIndices.includes(i))
        const remainingTotal = remainingFieldIds.length + remainingHandIndices.length + remainingTegamotoIndices.length

        if (keptCount < action.keep && remainingTotal > 0) {
            const need = action.keep - keptCount
            if (state.interactiveTargets) {
                const zoneOptions = [
                    ...remainingHandIndices.map((i) => `hand:${i}`),
                    ...remainingTegamotoIndices.map((i) => `tegamoto:${i}`),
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
                        ownerPid: targetPid,
                    },
                    optional: false,
                    action: {
                        ...action,
                        keptFieldIds,
                        keptHandIndices,
                        keptTegamotoIndices,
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
            for (const idx of remainingTegamotoIndices) {
                if (left <= 0) break
                keptTegamotoIndices.push(idx)
                left--
            }
            for (const idx of remainingHandIndices) {
                if (left <= 0) break
                keptHandIndices.push(idx)
                left--
            }
        }
    }

    // Step 2: フィールドの【煌空蝉】・【影武者】による対象の付け替え（Q7042・Q7049）
    let fieldLimitIds: string[] | undefined =
        chosenOrder !== undefined && action.picked?.redirectedTo !== undefined ? action.picked.ids : undefined
    let redirectDone = false

    if (!action.restNonFieldDone && useField && chosenOrder === undefined) {
        // 2a: 指定された側（keptFieldIds）に【煌空蝉】があるか（Q7042 前段）
        if (action.kourinPhase === undefined) {
            const keptKourin = state.interactiveTargets
                ? kourinOriginRedirectCandidates(state, targetPid, srcType, keptFieldIds, ctx.srcExtraTypes)
                : []
            if (keptKourin.length > 0) {
                askRedirectOrKagemusha(
                    ctx,
                    { ...action, keptFieldIds, keptHandIndices, keptTegamotoIndices, kourinPhase: "kept" },
                    keptFieldIds,
                    [],
                    [],
                    keptKourin,
                )
                return
            }
        } else if (action.kourinPhase === "kept" && action.picked?.settled === true) {
            const redirected = action.picked.redirectedTo
            if (redirected !== undefined) {
                // Q7042 前段：指定したカードが【煌空蝉】で召喚したスピリットのみになり、それ以外の効果を受けるカードを戻す
                keptFieldIds = [redirected]
                redirectDone = true
            }
        }

        // 2b: 指定されなかった側（restFieldIds）の【煌空蝉】・【影武者】（Q7042 後段・Q7049）
        if (!redirectDone) {
            const latestField = fieldSelectableCards(state, targetPid, attempt)
            const restAllFieldIds = [
                ...latestField.battlerList.map((i) => i.instanceId),
                ...latestField.nexusList.map((i) => i.instanceId),
            ].filter((id) => !keptFieldIds.includes(id))

            const isRestReentry = action.kourinPhase === "rest" && action.picked !== undefined
            const { picked: _p, ...actionWithoutPicked } = action
            const actionForRest = isRestReentry
                ? action
                : { ...actionWithoutPicked, keptFieldIds, keptHandIndices, keptTegamotoIndices, kourinPhase: "rest" as const }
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

    // Step 3: 待機を持たないカード（手札・手元・指定されなかった合体ブレイヴ）を自分が決めた順でデッキの下へ戻す
    if (!action.restNonFieldDone) {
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
        if (immuneHandIds.length > 0 && chosenOrder === undefined) {
            log(state, `${sourceName}：${player.name}は相手の効果を受けない手札「${immuneHandIds.map((id) => getCard(id).name).join("、")}」を公開し、手札に残した。`)
        }
        const movableTegamotoIndices = selectableTegamotoIndices.filter((i) => !keptTegamotoIndices.includes(i))
        // フィールドが【煌空蝉】/【影武者】で別スピリット1体に付け替えられたときは、元の合体ブレイヴは戻さない
        const movableCombinedBraves =
            fieldLimitIds !== undefined
                ? []
                : latestField.combinedBraveList.filter((b) => !keptFieldIds.includes(b.instanceId))

        const items: NonFieldReturnItem[] = [
            ...movableHandIndices.map((index) => ({ kind: "hand" as const, key: `hand:${index}`, index, cardId: player.hand[index]! })),
            ...movableTegamotoIndices.map((index) => ({ kind: "tegamoto" as const, key: `tegamoto:${index}`, index, cardId: player.tegamoto[index]! })),
            ...movableCombinedBraves.map((brave) => ({ kind: "combinedBrave" as const, key: `brave:${brave.instanceId}`, brave, cardId: brave.cardId })),
        ]

        // Q7044：デッキの下に戻すとき、手札の内容を確認して自分が好きな順番で戻す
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
                action: {
                    ...action,
                    keptFieldIds,
                    keptHandIndices,
                    keptTegamotoIndices,
                    kourinPhase: "rest",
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
                },
                selfInstanceId: self ? self.instanceId : null,
            })
            return
        }

        const orderedItems =
            chosenOrder !== undefined
                ? chosenOrder.map((k) => items.find((x) => x.key === k)).filter((x): x is NonFieldReturnItem => x !== undefined)
                : items

        if (orderedItems.length > 0) {
            const handToRemove = orderedItems.filter((x): x is Extract<NonFieldReturnItem, { kind: "hand" }> => x.kind === "hand").map((x) => x.index)
            const tegamotoToRemove = orderedItems.filter((x): x is Extract<NonFieldReturnItem, { kind: "tegamoto" }> => x.kind === "tegamoto").map((x) => x.index)
            const bravesToRemove = orderedItems.filter((x): x is Extract<NonFieldReturnItem, { kind: "combinedBrave" }> => x.kind === "combinedBrave").map((x) => x.brave)

            for (const idx of [...handToRemove].sort((a, b) => b - a)) player.hand.splice(idx, 1)
            for (const idx of [...tegamotoToRemove].sort((a, b) => b - a)) player.tegamoto.splice(idx, 1)
            for (const brave of bravesToRemove) {
                for (const host of hostsOf(player, brave)) {
                    host.braveRefs = (host.braveRefs ?? []).filter((r) => r.instanceId !== brave.instanceId)
                    if (host.braveRefs.length === 0) delete host.braveRefs
                }
                const at = player.field.combinedBraves.findIndex((b) => b.instanceId === brave.instanceId)
                if (at !== -1) player.field.combinedBraves.splice(at, 1)
            }
            for (const item of orderedItems) {
                player.deck.push(item.cardId)
                if (item.kind === "combinedBrave") {
                    const name = getCard(item.cardId).name
                    log(state, `${sourceName}：${player.name}の合体ブレイヴ「${name}」はデッキの一番下に戻った。`)
                    emitEvent(state, { type: "returnToDeck", pid: targetPid, cardName: name, position: "bottom" })
                }
            }
            if (bravesToRemove.length > 0) refreshLevelAsOverrides(state)
            if (handToRemove.length > 0) log(state, `${sourceName}：${player.name}の手札${handToRemove.length}枚をデッキの下に戻した。`)
            if (tegamotoToRemove.length > 0) log(state, `${sourceName}：${player.name}の手元${tegamotoToRemove.length}枚をデッキの下に戻した。`)
        }
    }

    // Step 4: フィールドのスピリット・アルティメット・ネクサスを共通の手順（待機・破棄・耐性・順番選択）でデッキの下へ戻す
    // 合体ブレイヴだけ指定された場合は上の Step 3 でブレイヴが外されていないため、
    // ホストの離脱時に detachBravesOnLeave が走ってブレイヴはフィールドに残る（コアは持ち主が置く Q7047）
    if (useField) {
        for (const inst of latestField.battlerList) {
            if (fieldLimitIds !== undefined ? !fieldLimitIds.includes(inst.instanceId) : keptFieldIds.includes(inst.instanceId)) continue
            markBounce(state, targetPid, inst, "deckBottom", sourceName, { orderAfterTriggers: true, orderChooser: owner })
        }
        for (const inst of latestField.nexusList) {
            if (fieldLimitIds !== undefined ? !fieldLimitIds.includes(inst.instanceId) : keptFieldIds.includes(inst.instanceId)) continue
            markNexusBounce(state, targetPid, inst, "deckBottom", { orderAfterTriggers: true, orderChooser: owner })
        }
        flushBounces(state)
    }
}

const handlers = {
    keepAndReturnRest: keepAndReturnRestHandler,
} satisfies Partial<ActionRegistry>

export default handlers
