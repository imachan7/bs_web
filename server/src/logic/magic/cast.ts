// マジックの使用（コスト支払いから解決まで）
import { FROM_HAND, tegamotoUseFrom, type UseFrom } from "../../../../shared/rules/handCardTax"
import { nexusInstances } from "../../../../shared/rules/grandwalker"
import { takeFromTrash } from "../zones/trash"
import type { CardData, Color, GameState, MagicEntryDef, PlayerId, EffectAction, PaySource, PendingChoice, EffectDef } from "../../type"
import { getCard, opponentOf, suspend, findInstanceAnywhere, log, findBattler, pushResumeFrames } from "../GameState"
import { findMagicFreeGrant, hasMagicRestriction, effectiveCost, exSymbolsOfTrashCard, magicEffectiveColors, magicSurcharge } from "../../../../shared/cost"
import { moveSoulCore, normalReserveOf, wouldDepleteOf } from "../soulCore"
import { recordMagicUse } from "../record"
import { emitEvent, queueHandReduced, payCostWithSoul, resolveAction } from "../EffectModules"
import { destroySpirit } from "../removal"
import { canPayMagicCost, payMagicCostThenResolve } from "./payThenResolve"
import { canPayEffectFlashTax, chargeEffectFlashUse } from "../flashUseTax"
import { effectMagicUseDenial } from "./effectUse"
import { askBothSidesRedirect } from "./redirect"
import { afterHandNegateSummon, findHandAccelMagicNegate, findHandKourinMagicNegate, findMagicNegateSource, executeHandAccelMagicNegate, executeHandKourinMagicNegate, magicNegateChoiceSource, magicNegateOptions, magicNegateSourceName, payMagicNegate } from "./negate"
import { resolveMagicEffects } from "./resolve"
import { markOnceNameUsed } from "../oncePerTurn"
import { askMagicEntryChoice } from "./entryChoice"
import { decideMagicUsedTriggers, runMagicUsedTriggers } from "./usedTriggers"
import { beginMagicUse, finishMagicUseOrDefer } from "./inUse"
import { magicEntryCaptureOf, handCardBanned, matchesTarget, magicPayAssistCandidates, battlers } from "../../../../shared/rules"
import { noteCoverage } from "../../../../shared/coverage"
import { validateCastMagic } from "../RuleValidator"
import { magicTargetMissing } from "./targetRequirement"
import { consumeHandCostDelta } from "../summonCostRules"
import { magicUseTiming } from "../../../../shared/magicTiming"
import { passFlashPriority, MAGIC_FREE_OPTIONS, COUNT_IS_BODIES } from "../GameEngine"

// 無効化の途中で選択待ちになったとき、「マジックを使用したとき」の誘発を後へ積む
function pushResumeFramesAfterNegate(
    state: GameState,
    owner: PlayerId,
    cardId: string,
    timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter",
    paidCost: boolean,
    triggers: ReturnType<typeof decideMagicUsedTriggers>,
    hitCardId: string | undefined,
    magicEntries: MagicEntryDef[] | undefined,
    paidWithSoulCore: boolean | undefined,
    soulCoreTrashed: boolean | undefined,
): void {
    pushResumeFrames(state, [
        {
            kind: "action",
            actorPid: owner,
            selfInstanceId: null,
            action: {
                type: "resumeMagicAfterEffects",
                cardId,
                timing,
                paidCost,
                triggers,
                ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                ...(hitCardId !== undefined ? { hitCardId } : {}),
                ...(magicEntries !== undefined ? { magicEntries } : {}),
            },
        },
    ])
}

export function resolveMagic(
    state: GameState,
    ...rest: Parameters<typeof resolveMagicInner> extends [GameState, ...infer R] ? R : never
): void {
    delete state.flashTaxSettled
    const prev = state.flashEffect
    if (rest[2] === "flash") state.flashEffect = true
    try {
        resolveMagicInner(state, ...rest)
    } finally {
        if (prev) state.flashEffect = true
        else delete state.flashEffect
    }
}

function resolveMagicInner(
    state: GameState,
    owner: PlayerId,
    cardId: string,
    timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter",
    targetInstanceId?: string,
    // 「コストを支払って」使用されたか（BS11-X05 魔導双神ジェミナイズ用。既定はtrue＝通常の使用手続き。
    // 軽減で実質0コストでも支払った扱い。「コストを支払わずに使用」の経路だけがfalseを渡す）
    paidCost = true,
    // 使用経路（26系。【魔述】による無償使用は"majutsu"。action "if" の magicUsedVia 条件が読む。
    // 通常の使用はundefinedを渡し、前の使用の記録を上書きして消す）
    usedVia?: string,
    hitCardId?: string, // 【トリガーカウンター】が参照するヒットしたカード
    // この解決が「マジックカードの使用」である印（【分散】用）。doCastMagic と useMagicByEffect だけが true を渡す。
    // ミラーリピート等の「発揮」は使用ではないので渡さない
    isUse = false,
    // 【トリガーカウンター】で使われたとき、そのUトリガーをヒットさせたアルティメット（BS29-080-1）。
    // targetInstanceId には混ぜない：混ぜると全カウンターマジックの解決に「既に選ばれた対象」として
    // 入り、対象を選ぶ効果が聞かずに空振りする（BS29-076）。target:"event" だけが withEventTarget
    // 経由で読む（resolve.ts の runMagicEntryAction）
    eventTargetInstanceId?: string,
    paidWithSoulCore?: boolean, // 使用コストの支払いに[ソウルコア]を使った（部品 C。doCastMagic が引数で運ぶ）
    fromTegamoto = false,
    fromHand?: boolean,
    magicUseId?: string,
    magicEntries?: MagicEntryDef[], // 使用決定時点で捕捉した効果エントリの一覧（選んだ側だけ。BS32-X05-1・#1213）
    soulCoreTrashed?: boolean, // 使用コストの支払いで[ソウルコア]がトラッシュに置かれた（BS34-X03-1）
    taxFrom?: UseFrom, // 使うカードの場所（手元からの使用税の判定。省略時は fromHand から決める）
    flashTimingUse = false, // F54C-12（BS54-X07・Q8561）：フラッシュタイミングの通常使用である印
): void {
    taxFrom ??= fromHand ? FROM_HAND : undefined
    // 解決中のマジック効果（action "if" の magicUsedVia）から読めるように、いまの使用経路を記録する
    if (usedVia !== undefined) state.magicUsedVia = usedVia
    else delete state.magicUsedVia
    // 【光芒】用: バトル中の使用ならアタッカー側の usedMagicCardIds に記録する
    // （バトル終了時にこの中からトラッシュ→手札へ戻す）
    if (state.battle) {
        if (!state.battle.usedMagicCardIds) {
            state.battle.usedMagicCardIds = { p1: [], p2: [] }
        }
        state.battle.usedMagicCardIds[owner].push(cardId)
    }
    // 対象の絞り込み・通知・使用時の誘発は main/flash の2値なので、【トリガーカウンター】等は flash 扱い。効果を選ぶ timing は元のまま運ぶ
    const flashTiming = timing === "triggerCounter" || timing === "zeroCounter" || timing === "paidZeroCounter" ? "flash" : timing
    const card = getCard(cardId)
    // oncePerBattle の無償化（BS07大天使イスフィール＝「マジックカード1枚を」）は、ここで使い切る。
    // 再発揮（magicRepeatGrant）の消費は resolveMagicEffects 側で別に記録するので、
    // この記録によって**同じ1枚目の再発揮まで消えることはない**
    // 「あえてコストを払って使う」を選んでいたら、1枚きりの無償枠は消費しない（2026-08-15 ユーザー確認）。
    // doCastMagic が直前に立てるフラグなので、読んだらすぐ消す
    const declinedFree = state.magicFreeDeclined === true
    delete state.magicFreeDeclined
    if (!declinedFree) consumeOncePerBattleMagicFree(state, owner, card, fromTegamoto)
    emitEvent(state, { type: "magic", pid: owner, cardName: card.name, cardId, timing, logAt: state.log.length })
    // 「マジックを使用したとき」に反応するものは、コストを払い終えた今ここで決める（効果の解決中に出たものは入らない）
    const triggers = decideMagicUsedTriggers(state, owner, card, flashTiming, paidCost, paidWithSoulCore, fromHand, magicUseId, isUse)

    // マジックの無効化（鏡の回廊Lv2／今後の【氷壁】）。効果を1つも解決する前に判定する。
    // 実対戦（interactiveTargets）では防御側に「無効にするか」を確認し、
    // 自動解決（テスト・非interactive）ではコストを払える限り無効にする
    const negate = findMagicNegateSource(state, owner, card, { useZone: fromHand ? "hand" : fromTegamoto ? "tegamoto" : undefined, isFlash: timing === "flash" })
    if (negate) {
        if (state.interactiveTargets) {
            suspend(state, {
                pid: negate.pid,
                kind: "option",
                prompt: `${magicNegateSourceName(negate)}：${card.name}の効果を無効にしますか？`,
                candidates: [],
                options: magicNegateOptions(negate),
                optional: true,
                confirm: true,
                magicNegate: {
                    casterPid: owner,
                    cardId,
                    timing,
                    targetInstanceId,
                    ...(eventTargetInstanceId !== undefined ? { eventTargetInstanceId } : {}),
                    source: magicNegateChoiceSource(negate),
                    paidCost,
                    ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                    ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                    triggers,
                    ...(hitCardId !== undefined ? { hitCardId } : {}),
                    ...(isUse ? { isUse: true as const } : {}),
                    ...(magicEntries !== undefined ? { magicEntries } : {}),
                    ...(fromHand || fromTegamoto ? { useZone: fromHand ? ("hand" as const) : ("tegamoto" as const) } : {}),
                    ...(taxFrom !== undefined ? { taxFrom } : {}),
                },
                action: { type: "noop" },
                selfInstanceId: negate.from === "field" ? negate.inst.instanceId : null,
            })
            return
        }
        payMagicNegate(state, negate, card)
        afterHandNegateSummon(state, negate)
        runMagicUsedTriggers(state, owner, card, triggers, undefined, soulCoreTrashed, undefined, fromHand)
        return
    }

    // 手札の割り込み【アクセル】によるマジック無効化（BS37-X03）。場の magicNegate と同じ割り込み口を使う
    const handNegate = findHandAccelMagicNegate(state, owner)
    if (handNegate) {
        if (state.interactiveTargets) {
            suspend(state, {
                pid: handNegate.pid,
                kind: "option",
                prompt: `${handNegate.card.name}：【アクセル】（コスト${handNegate.cost}）で${card.name}の効果を無効にしますか？`,
                candidates: [],
                options: ["無効にする"],
                optional: true,
                confirm: true,
                magicNegate: {
                    casterPid: owner,
                    cardId,
                    timing,
                    targetInstanceId,
                    ...(eventTargetInstanceId !== undefined ? { eventTargetInstanceId } : {}),
                    source: { from: "hand", handIndex: handNegate.handIndex, cardId: handNegate.cardId, effectId: handNegate.effect.id },
                    paidCost,
                    ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                    ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                    triggers,
                    ...(hitCardId !== undefined ? { hitCardId } : {}),
                    ...(isUse ? { isUse: true as const } : {}),
                    ...(magicEntries !== undefined ? { magicEntries } : {}),
                    ...(taxFrom !== undefined ? { taxFrom } : {}),
                },
                action: { type: "noop" },
                selfInstanceId: null,
            })
            return
        }
        executeHandAccelMagicNegate(state, handNegate, card)
        runMagicUsedTriggers(state, owner, card, triggers, undefined, soulCoreTrashed, undefined, fromHand)
        return
    }

    // 手札から《煌臨》して無効にする割り込み（BS43-RVX06-2）。場・手札【アクセル】の無効化と同じ割り込み口を使う
    const handKourinNegate = findHandKourinMagicNegate(state, owner)
    if (handKourinNegate) {
        if (state.interactiveTargets) {
            suspend(state, {
                pid: handKourinNegate.pid,
                kind: "option",
                prompt: `${handKourinNegate.card.name}：どのスピリットに《煌臨》して${card.name}の効果を無効にしますか？`,
                candidates: [],
                options: handKourinNegate.candidates.map((c, i) => `${i + 1}. ${getCard(c.cardId).name}に煌臨して無効にする`),
                optionCards: handKourinNegate.candidates.map((c) => ({ cardId: c.cardId, zone: "field" as const })),
                sourceCardId: handKourinNegate.card.cardId,
                optional: true,
                confirm: true,
                magicNegate: {
                    casterPid: owner,
                    cardId,
                    timing,
                    targetInstanceId,
                    ...(eventTargetInstanceId !== undefined ? { eventTargetInstanceId } : {}),
                    source: { from: "handKourin", cardId: handKourinNegate.cardId, effectId: handKourinNegate.effect.id },
                    paidCost,
                    ...(paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}),
                    ...(soulCoreTrashed === true ? { soulCoreTrashed: true as const } : {}),
                    triggers,
                    ...(hitCardId !== undefined ? { hitCardId } : {}),
                    ...(isUse ? { isUse: true as const } : {}),
                    ...(magicEntries !== undefined ? { magicEntries } : {}),
                    ...(taxFrom !== undefined ? { taxFrom } : {}),
                },
                action: { type: "noop" },
                selfInstanceId: null,
            })
            return
        }
        const target = handKourinNegate.candidates[0]
        if (target && executeHandKourinMagicNegate(state, handKourinNegate, target.instanceId, card)) {
            if (state.pendingChoice !== null) {
                pushResumeFramesAfterNegate(state, owner, cardId, timing, paidCost, triggers, hitCardId, magicEntries, paidWithSoulCore, soulCoreTrashed)
                return
            }
            runMagicUsedTriggers(state, owner, card, triggers, undefined, soulCoreTrashed, undefined, fromHand)
            return
        }
    }

    if (askBothSidesRedirect(state, owner, card, flashTiming, targetInstanceId, paidCost, triggers, hitCardId, isUse, eventTargetInstanceId, paidWithSoulCore, magicEntries, soulCoreTrashed, taxFrom)) return
    resolveMagicEffects(state, owner, cardId, timing, targetInstanceId, paidCost, triggers, hitCardId, isUse, eventTargetInstanceId, paidWithSoulCore, magicEntries, soulCoreTrashed, fromHand, taxFrom, flashTimingUse)
}

// oncePerBattle の magicFreeGrant を「このバトルで1枚使った」として記録し、
// その権利の続き（onUse。BS43-CP03-e4）を解決する。
// resolveMagic の冒頭（＝マジックの使用が確定した時点）で呼ぶ。コスト0の判定自体は
// その手前の支払い経路（shared/cost.ts effectiveCost）で済んでいる。
// あえてコストを払って使ったときは resolveMagic 側が magicFreeDeclined でここを呼ばないため、
// onUse は払わずに使ったときだけ動く
export function consumeOncePerBattleMagicFree(state: GameState, pid: PlayerId, cardData: CardData, fromTegamoto = false): void {
    if (hasMagicRestriction(state, pid, "noFreeCastOpponent")) return // 無償化が封じられていたなら消費しない
    const grant = findMagicFreeGrant(state, pid, cardData, fromTegamoto)
    if (!grant) return
    const { source, effect } = grant
    if (state.battle && effect.oncePerBattle) {
        ;(state.battle.oncePerBattleMagicFreeUsed ??= []).push(source.instanceId)
    }
    if (effect.oncePerStep) {
        ;(state.oncePerStepMagicFreeUsed ??= []).push(source.instanceId)
    }
    if (effect.onUse !== undefined) {
        log(state, `${getCard(source.cardId).name}：コストを支払わずに使用したため、続きの効果を発揮する。`)
        resolveAction(state, pid, source, effect.onUse)
    }
}

// クライアントが**先に選んだ対象**をそのまま使ってよいかを見る（2026-08-21 利用者確定）。
//
// マジックだけは「クライアントが対象を選んでから castMagic を送る」作りになっており、
// 送られる対象が効果の条件を満たしているとは限らない。対象選択はサーバー側（pendingChoice）へ
// 一本化するのが本筋だが、クライアントが追いつくまでの間、ここで受け口を絞って壊れないようにする:
//
//   - 効果の filter を満たさない対象 → 捨てる（従来は「対象条件を満たさない」でマジックだけ消費されていた）
//   - count が2以上＝**複数体が対象** → 捨てる（1体だけ渡されると残りの体数ぶんが失われる）
//   - chooserIsTarget＝**選ぶのは相手** → 捨てる（使用者が選ぶと相手の選択権を奪う）
//
// 捨てたときは「対象未指定」として解決へ進むので、サーバー側が正しい候補を出して選ばせる。
// なお anySide（自分か相手のどちらでも選べる）は、片側しか選べないのがクライアント側の制限で、
// サーバーには届かないため、ここでは救済できない（UI側の修正が要る）
const OPPONENT_DEFAULT_TYPES = new Set<EffectAction["type"]>(["destroy", "exhaust", "return", "removeCores", "heavyExhaust", "timedEffect"])

export function usableMagicTarget(
    state: GameState,
    pid: PlayerId,
    cardId: string,
    timing: "main" | "flash",
    targetInstanceId: string | undefined,
): string | undefined {
    if (targetInstanceId === undefined) return undefined
    const effect = getCard(cardId).effects.find((e) => e.kind === "magic" && e.timing === timing)
    if (!effect || effect.kind !== "magic") return targetInstanceId
    const action = effect.action as EffectAction & {
        count?: number
        chooserIsTarget?: true
        filter?: Record<string, unknown>
    }
    if (action.chooserIsTarget) return undefined
    if (typeof action.count === "number" && action.count > 1 && COUNT_IS_BODIES.has(action.type)) {
        return undefined
    }
    const found = findInstanceAnywhere(state, targetInstanceId)
    if (!found) return targetInstanceId // 見つからない対象は validateCastMagic 側の判定に任せる
    const p1 = state.players.p1.field
    const ownerPid = [...p1.spirits, ...p1.ultimates, ...nexusInstances(state.players.p1), ...p1.combinedBraves].includes(found) ? "p1" : "p2"
    // 陣営違い（相手限定の効果に自分のスピリット）も捨てる。渡したままだと解決時に「対象にできない」で不発になる
    const sided = action as { side?: string; anySide?: true }
    const side = sided.anySide || sided.side === "both" || sided.side === "any" ? undefined
        : sided.side === "own" ? pid
        : OPPONENT_DEFAULT_TYPES.has(action.type) ? opponentOf(pid) : undefined
    if (side !== undefined && ownerPid !== side) return undefined
    if (action.filter === undefined) return targetInstanceId
    // filter は self 相対の軸（"selfBp" 等）を持たない前提（マジックには発生源スピリットがいない）。
    // 判定できない軸が来た場合も matchesTarget が false を返すので、捨てる側に倒れる
    return matchesTarget(state, ownerPid, found, action.filter as never) ? targetInstanceId : undefined
}

export function doCastMagic(
    state: GameState,
    pid: PlayerId,
    handIndex: number,
    targetInstanceId?: string,
    paySources?: PaySource[],
    fromTegamoto?: boolean,
    // undefined＝まだ聞いていない / true＝無償で使う / false＝あえてコストを払う。
    // 確認から戻ってきたときだけ true/false が入る
    freeChoice?: boolean,
    // 《継召》(kind:"exTrashReduction")：除外して使用コストを軽減するトラッシュ内インデックス（summonと同じ仕様）
    exReductionTrashIndices?: number[],
    // リザーブの[ソウルコア]を使用コスト支払い1個ぶんとして使う（トラッシュへ）
    paySoulCoreFromReserve?: boolean,
    // 「自分の◯シンボルがあれば[ソウルコア]だけで使用できる」で使用する（コスト全額を[ソウルコア]1個で支払う）
    useSoulCoreOnly?: boolean,
    // メインステップでメイン効果／フラッシュ効果のどちらを使うか（省略時はメイン効果を優先）
    requestedTiming?: "main" | "flash",
    // 自身の効果と付与の効果のどちらで使うかを選び終えたときの、解決するエントリの一覧（#1213）。
    // 省略時は使用を決めた時点で捕捉し、両方あるときは選択待ちを立てる
    magicEntries?: MagicEntryDef[],
    fromTegamotoFaceDown?: boolean,
    fromTrash?: boolean,
): string | null {
    const error = validateCastMagic(state, pid, handIndex, targetInstanceId, paySources, fromTegamoto, exReductionTrashIndices, paySoulCoreFromReserve, useSoulCoreOnly, requestedTiming, fromTegamotoFaceDown, fromTrash)
    if (error) return error

    const player = state.players[pid]
    const anyTegamoto = fromTegamoto === true || fromTegamotoFaceDown === true
    const cardId = fromTrash ? player.trashCards[handIndex] : fromTegamotoFaceDown ? player.tegamotoFaceDown[handIndex] : fromTegamoto ? player.tegamoto[handIndex] : player.hand[handIndex]
    if (cardId === undefined) return fromTrash ? "トラッシュにカードがありません" : anyTegamoto ? "手元にカードがありません" : "手札にカードがありません"
    const card = getCard(cardId)

    // 《継召》：除外するトラッシュカードのシンボル列（除外の実移動は payCost の直前。validate済み）
    let exReductionSymbols: Color[] = []
    if (exReductionTrashIndices !== undefined && exReductionTrashIndices.length > 0) {
        exReductionSymbols = exReductionTrashIndices.flatMap((idx) => exSymbolsOfTrashCard(state, pid, idx))
    }

    // マジック無償化（kind:"magicFreeGrant"）の使用時確認（2026-08-15 ユーザー確認）。
    // 無償化を持つカードすべてで毎回聞く。**あえてコストを払う**道を残すのは、
    // 無償化の枠が1枚きりのカード（大天使イスフィール）で枠を温存できるようにするため。
    // **払える見込みがあるときだけ**聞く（払えないなら無償で使う以外に道がなく、聞いても意味がない）。
    // 見込みはリザーブだけで見る簡略化（フィールドのコアで払う場合は確認が出ないが、
    // その場合も無償で使えることに変わりはないので不利益にならない）
    const castOrigin = fromTrash ? ("trash" as const) : fromTegamotoFaceDown ? ("tegamotoFaceDown" as const) : undefined
    const paidCost = effectiveCost(state, pid, card, true, exReductionSymbols, false, !anyTegamoto && !fromTrash, false, castOrigin)
    const isFree = paidCost > 0 && effectiveCost(state, pid, card, false, exReductionSymbols, false, !anyTegamoto && !fromTrash, false, castOrigin) === 0
    if (freeChoice === undefined && !useSoulCoreOnly && state.interactiveTargets && isFree && player.reserve >= paidCost) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${card.name}：コストを支払わずに使用しますか？（支払う場合のコストは${paidCost}）`,
            candidates: [],
            options: MAGIC_FREE_OPTIONS,
            optional: false,
            sourceCardId: card.cardId,
            magicFreeChoice: {
                handIndex,
                ...(targetInstanceId !== undefined ? { targetInstanceId } : {}),
                ...(paySources !== undefined ? { paySources } : {}),
                ...(fromTegamoto !== undefined ? { fromTegamoto } : {}),
                ...(fromTegamotoFaceDown === true ? { fromTegamotoFaceDown: true as const } : {}),
                ...(fromTrash === true ? { fromTrash: true as const } : {}),
                ...(exReductionTrashIndices !== undefined && exReductionTrashIndices.length > 0
                    ? { exReductionTrashIndices }
                    : {}),
                ...(paySoulCoreFromReserve !== undefined && paySoulCoreFromReserve
                    ? { paySoulCoreFromReserve }
                    : {}),
                ...(requestedTiming !== undefined ? { timing: requestedTiming } : {}),
            },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return null
    }
    // 使用を決めた時点の効果エントリを捕捉する（BS32-X05-1）。
    // コスト支払いで付与元のコアが減って Lv 消失・消滅しても、使った時点の効果で解決する。
    // 同じタイミングに自身と付与の両方があるときは、支払いの前にどちらで使うかを聞く（#1213）
    if (magicEntries === undefined) {
        const captureTiming = state.battle ? "flash" : magicUseTiming(card, false, requestedTiming, state, pid) ?? "flash"
        const capture = magicEntryCaptureOf(card, state, pid, captureTiming)
        if (askMagicEntryChoice(state, pid, card, capture, {
            kind: "cast",
            handIndex,
            ...(targetInstanceId !== undefined ? { targetInstanceId } : {}),
            ...(paySources !== undefined ? { paySources } : {}),
            ...(fromTegamoto !== undefined ? { fromTegamoto } : {}),
            ...(fromTegamotoFaceDown === true ? { fromTegamotoFaceDown: true as const } : {}),
            ...(fromTrash === true ? { fromTrash: true as const } : {}),
            ...(freeChoice !== undefined ? { freeChoice } : {}),
            ...(exReductionTrashIndices !== undefined && exReductionTrashIndices.length > 0 ? { exReductionTrashIndices } : {}),
            ...(paySoulCoreFromReserve !== undefined ? { paySoulCoreFromReserve } : {}),
            ...(useSoulCoreOnly !== undefined ? { useSoulCoreOnly } : {}),
            ...(requestedTiming !== undefined ? { timing: requestedTiming } : {}),
        })) return null
        magicEntries = capture.entries
    }
    // あえて払うことを選んだ場合だけ無償化を無視する。
    // resolveMagic は magicFreeDeclined を見て oncePerBattle の枠を消費しない
    const declinedFree = isFree && freeChoice === false
    if (declinedFree) state.magicFreeDeclined = true
    // [ソウルコア]で払ったかは resolveMagic へ引数で運ぶ（部品 C。state には書かない）
    const paidWithSoulCore = useSoulCoreOnly || paySoulCoreFromReserve === true || paySources?.some((src) => src.includeSoulCore === true)
    let soulCoreTrashed = false
    if (useSoulCoreOnly) {
        // [ソウルコア]だけで使用: コスト全額を[ソウルコア]1個で支払う（validate済み＝該当色シンボル＋[ソウルコア]の存在）。
        // 案B-inside: moveSoulCore がリザーブ・個体のどちらからでも数値ごとトラッシュへ動かす。
        // 個体から払って維持コア（Lv1）を割ったら消滅させる（2026-10-06 ユーザー確認: 所在不問で使用可）
        const soulFrom = player.soulCore
        const carrier = soulFrom !== null && soulFrom.zone === "instance"
            ? findBattler(player, soulFrom.instanceId) ?? player.field.nexuses.find((n) => n.instanceId === soulFrom.instanceId)
            : undefined
        soulCoreTrashed = moveSoulCore(player, { zone: "trash" }, carrier)
        const whereNote = carrier !== undefined ? `${getCard(carrier.cardId).name}の` : "リザーブの"
        log(state, `${player.name}は${whereNote}[ソウルコア]だけで${card.name}を使用した。`)
        if (carrier !== undefined && wouldDepleteOf(player, carrier)) {
            log(state, `${player.name}の${getCard(carrier.cardId).name}は維持コアを下回ったため消滅した。`)
            destroySpirit(state, pid, carrier.instanceId, "deplete", { ownerAction: true })
        }
        // 無償化の枠は消費しない（[ソウルコア]で払ったため。「あえて払う」のと同じ扱い）
        state.magicFreeDeclined = true
    }

    // 《継召》：指定されたトラッシュのEXシンボル持ちカードを除外し、そのシンボル列で使用コストを軽減する
    // （検証は validateCastMagic 済み＝候補・重複チェック込み）
    // 条件{keishoUsedForSummon}が直近の使用の《継召》だけを見るよう、毎回の使用で上書きする
    state.keishoExcludedCardIds = []
    if (exReductionTrashIndices !== undefined && exReductionTrashIndices.length > 0) {
        const excluded: string[] = []
        for (const idx of [...exReductionTrashIndices].sort((a, b) => b - a)) {
            const id = takeFromTrash(state, pid, idx, "rule")
            if (id !== null) excluded.unshift(id)
        }
        player.excludedCards.push(...excluded)
        state.keishoExcludedCardIds = excluded
        log(
            state,
            `${player.name}はトラッシュのEXシンボル${excluded.length}枚を除外し、《継召》でマジックのコストを軽減した。`,
        )
    }
    // [ソウルコア]だけで使用するときは通常の支払い（payCost）を行わない。余分コストだけ別に払う（2026-12-16 確認）
    const surcharge = useSoulCoreOnly ? magicSurcharge(state, pid, card) : 0
    const cost = useSoulCoreOnly ? surcharge : effectiveCost(state, pid, card, declinedFree, exReductionSymbols, false, !anyTegamoto && !fromTrash, false, castOrigin, undefined, true)

    // kind:"payAssistByExhaust" via:"magic"（BS19-054）：回復状態の発生源を疲労させ、使用コストの一部を肩代わりする。
    // 無償化（declinedFree）や[ソウルコア]だけで使用するときは疲労させない
    let magicAssistDiscount = 0
    if (!useSoulCoreOnly && cost > 0) {
        const assist = magicPayAssistCandidates(state, pid)[0]
        if (assist) {
            const src = [...battlers(player), ...nexusInstances(player)].find((s) => s.instanceId === assist.instanceId)
            if (src) {
                src.isRested = true // コスト肩代わり。効果による疲労ではないので入口を通さない（#1641 棚卸し）
                noteCoverage(getCard(src.cardId).effects.find((e) => e.kind === "payAssistByExhaust"), "payAssistByExhaust")
                if (assist.oncePerTurn) {
                    if (assist.onceScope === "name" && assist.effectId !== undefined) markOnceNameUsed(state, pid, src.cardId, assist.effectId)
                    else player.payAssistUsedThisTurn = [...(player.payAssistUsedThisTurn ?? []), assist.instanceId]
                }
                magicAssistDiscount = Math.min(cost, assist.discount)
                log(state, `${player.name}は${getCard(src.cardId).name}を疲労させ、使用コストのうち${magicAssistDiscount}を支払ったものとして扱った。`)
            }
        }
    }

    if (!useSoulCoreOnly) {
        soulCoreTrashed = payCostWithSoul(state, pid, cost - magicAssistDiscount, paySources, 0, paySoulCoreFromReserve).soulTrashed
    } else if (surcharge > 0) {
        payCostWithSoul(state, pid, surcharge, paySources, 0, false)
    }
    if (fromTrash) {
        const shifted = (exReductionTrashIndices ?? []).filter((idx) => idx < handIndex).length
        takeFromTrash(state, pid, handIndex - shifted, { effectOf: pid, sourceCardId: cardId })
    } else if (fromTegamotoFaceDown) {
        player.tegamotoFaceDown.splice(handIndex, 1)
    } else if (fromTegamoto) {
        player.tegamoto.splice(handIndex, 1)
    } else {
        player.hand.splice(handIndex, 1)
        queueHandReduced(state, pid, 1)
        consumeHandCostDelta(state, pid, cardId)
    }
    // 解決し終えるまでは使用中（トラッシュへは最後に置く。magic/inUse.ts）
    const magicUseId = beginMagicUse(state, pid, cardId, fromTrash ? { fromTrash: true } : undefined)
    log(state, `${player.name}は${card.name}を使用した。（コスト${cost - magicAssistDiscount}）`)
    // validate 済みなので null にはならない
    const usedTiming = fromTrash ? "flash" : (magicUseTiming(card, !!state.battle, requestedTiming, state, pid) ?? "flash")
    recordMagicUse(state, pid, card, usedTiming)

    // 使用タイミングに応じた効果を実行する。
    // マジックミラー用：このフラッシュタイミングで直前に使用したマジックとして記録する
    // （clearBattleでバトルごとにクリアされる。BS08マジックミラー）。
    // **resolveMagicの後で、かつ解決中に書き換わっていなければ**記録すること：
    // この使用自体がマジックミラーだった場合、マジックミラー自身の解決（action:"magicMirrorRepeat"）が
    // 「直前に使用されたマジック」を読んでからここと同じ場所を書き換える。先に（resolveMagicの前に）
    // 記録すると自分自身を読んでしまい、後で（無条件に）書き換えるとマジックミラー側の記録を潰してしまう
    const beforeLastMagicCast = state.lastMagicCast
    const fromHand = !anyTegamoto && !fromTrash
    const taxFrom: UseFrom = fromTrash ? { zone: "trash" } : fromTegamotoFaceDown === true ? tegamotoUseFrom(true, cardId) : fromTegamoto === true ? tegamotoUseFrom(false, cardId) : FROM_HAND
    if (state.battle) {
        // クライアントが先に選んだ対象は、効果の条件に合うものだけ採用する（usableMagicTarget）
        const target = usableMagicTarget(state, pid, cardId, "flash", targetInstanceId)
        resolveMagic(state, pid, cardId, "flash", target, true, undefined, undefined, true, undefined, paidWithSoulCore, anyTegamoto, fromHand, magicUseId, magicEntries, soulCoreTrashed, taxFrom, Boolean(state.battle && state.isFlashTiming))
        if (state.lastMagicCast === beforeLastMagicCast) {
            state.lastMagicCast = {
                pid,
                cardId,
                timing: "flash",
                ...(target !== undefined ? { targetInstanceId: target } : {}),
            }
        }
        finishMagicUseOrDefer(state, magicUseId)
        // フラッシュで使用したら優先権を相手へ移し、再応答の機会を与える
        passFlashPriority(state, pid)
    } else {
        const timing = usedTiming
        const target = usableMagicTarget(state, pid, cardId, timing, targetInstanceId)
        resolveMagic(state, pid, cardId, timing, target, true, undefined, undefined, true, undefined, paidWithSoulCore, anyTegamoto, fromHand, magicUseId, magicEntries, soulCoreTrashed, taxFrom)
        if (state.lastMagicCast === beforeLastMagicCast) {
            state.lastMagicCast = {
                pid,
                cardId,
                timing,
                ...(target !== undefined ? { targetInstanceId: target } : {}),
            }
        }
        finishMagicUseOrDefer(state, magicUseId)
    }
    if (state.winner) state.battle = null
    return null
}

// kind:"magic" usableAtOpponentMainEnd（BS15-079プロボケイション）：相手（＝これからアタックステップに
// 入ろうとしているプレイヤー）から見た相手の手札に、この特殊タイミングで使えるマジックがあり、
// かつコストを払えるときだけ確認を出す。出した（＝アタックステップへの遷移を保留した）なら true。
// 非対話（smoke）では確認を出さず、払えるなら自動で使用する。
// 戻り値：確認を出した＝"suspended"／自動で使用した＝"used"／何もしなかった＝null。
// endTurnIfDeclined はメインから直接ターン終了した経路（使わなければそのままターン終了を続ける）
export function offerOpponentMainEndMagic(
    state: GameState,
    attackingPid: PlayerId,
    endTurnIfDeclined?: true,
): "suspended" | "used" | null {
    const holderPid = opponentOf(attackingPid)
    const player = state.players[holderPid]
    const cardId = player.hand.find((id) => {
        const card = getCard(id)
        return card.effects.some((e) => e.kind === "magic" && e.timing === "flash" && e.usableAtOpponentMainEnd)
    })
    if (cardId === undefined) return null
    const cost = effectiveCost(state, holderPid, getCard(cardId))
    // 断りのない「コストを支払う」はフィールドのコアからも払える（COST_MODEL §12。#513）
    if (!canPayMagicCost(state, holderPid, cost) || !canPayEffectFlashTax(state, holderPid, cost)) return null
    // 手札からの「使用」なので、手札の使用禁止と使用の制限を受ける（#525）
    if (handCardBanned(state, holderPid, cardId) !== null || effectMagicUseDenial(state, holderPid, getCard(cardId), "flash", undefined, true) !== null) return null
    if (!state.interactiveTargets) {
        applyProvocationUse(state, { pid: holderPid, cardId })
        return "used"
    }
    suspend(state, {
        pid: holderPid,
        kind: "option",
        prompt: `${getCard(cardId).name}：コスト${cost}を支払って使用しますか？`,
        candidates: [],
        options: ["使用する"],
        optional: true,
        confirm: true,
        provocationUse: { pid: holderPid, cardId, ...(endTurnIfDeclined ? { endTurnIfDeclined } : {}) },
        action: { type: "noop" },
        selfInstanceId: null,
    })
    return "suspended"
}

// プロボケイション／マジックロープの使用確定：コストを払い、手札から取り除いてフラッシュ効果を解決する
export function applyProvocationUse(state: GameState, entry: NonNullable<PendingChoice["provocationUse"]>, flashTaxPaid = false): void {
    const player = state.players[entry.pid]
    const handIndex = player.hand.indexOf(entry.cardId)
    if (handIndex === -1) return
    const card = getCard(entry.cardId)
    const cost = effectiveCost(state, entry.pid, card, false, [], false, true, false, undefined, undefined, true)
    if (!canPayMagicCost(state, entry.pid, cost)) return
    const res = chargeEffectFlashUse(state, entry.pid, {
        paid: flashTaxPaid,
        again: {
            type: "applyProvocationUseInternal",
            pid: entry.pid,
            cardId: entry.cardId,
            ...(entry.atAttackStart ? { atAttackStart: true as const } : {}),
            ...(entry.endTurnIfDeclined ? { endTurnIfDeclined: true as const } : {}),
            flashTaxPaid: true,
        },
        selfInstanceId: null,
        sourceCardId: card.cardId,
        needAfterCores: cost,
    })
    if (res !== "go") return
    player.hand.splice(handIndex, 1)
    log(state, `${player.name}は${card.name}を使用した。（コスト${cost}）`)
    // 支払い（対話ではどのコアから払うかを聞く）の後、通常の使用と同じ手続き（使用回数の記録・無効化・使用時の誘発・使用中の扱い）で解決する（#525）
    payMagicCostThenResolve(state, entry.pid, card.cardId, cost, { type: "useMagicCard", cardId: card.cardId, timing: "flash", paidCost: true, fromHand: true }, { decline: { magicReturn: { cardId: card.cardId, to: "hand" } } })
}

export const applyProvocationUseInternalHandler: import("../actions/types").ActionHandler<"applyProvocationUseInternal"> = (ctx, action) => {
    applyProvocationUse(
        ctx.state,
        {
            pid: action.pid,
            cardId: action.cardId,
            ...(action.atAttackStart ? { atAttackStart: true as const } : {}),
            ...(action.endTurnIfDeclined ? { endTurnIfDeclined: true as const } : {}),
        },
        action.flashTaxPaid === true,
    )
}

// kind:"magic" usableAtOpponentAttackStart（BS35-094 マジックロープ）：相手のアタックステップ開始時に
// 手札から使用できる条件（コスト・使用禁止・対象有無）を満たしているか
export function canUseOpponentAttackStartMagic(state: GameState, holderPid: PlayerId, cardId: string): boolean {
    const card = getCard(cardId)
    if (!card.effects.some((e) => e.kind === "magic" && e.timing === "flash" && e.usableAtOpponentAttackStart === true)) return false
    const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
    if (!canPayMagicCost(state, holderPid, cost) || !canPayEffectFlashTax(state, holderPid, cost)) return false
    if (handCardBanned(state, holderPid, cardId) !== null || effectMagicUseDenial(state, holderPid, card, "flash", undefined, true) !== null) return false
    if (magicTargetMissing(state, holderPid, card, "flash")) return false
    return true
}

// 相手のアタックステップ開始時に手札から使用できるマジックの確認（非対話は自動使用）
export function offerOpponentAttackStartMagic(state: GameState, holderPid: PlayerId, cardId: string): void {
    if (!state.players[holderPid].hand.includes(cardId)) return
    if (!canUseOpponentAttackStartMagic(state, holderPid, cardId)) return
    const card = getCard(cardId)
    const cost = effectiveCost(state, holderPid, card, false, [], false, true, false, undefined, undefined, true)
    if (!state.interactiveTargets) {
        applyProvocationUse(state, { pid: holderPid, cardId, atAttackStart: true })
        return
    }
    suspend(state, {
        pid: holderPid,
        kind: "option",
        prompt: `${card.name}：コスト${cost}を支払って使用しますか？`,
        candidates: [],
        options: ["使用する"],
        optional: true,
        confirm: true,
        provocationUse: { pid: holderPid, cardId, atAttackStart: true },
        action: { type: "noop" },
        selfInstanceId: null,
    })
}
