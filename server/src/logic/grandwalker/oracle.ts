// 《神託》（docs/design/GRANDWALKER.md §4）。条件はカードの oracle に書き、いつ・何個置くかはここだけに書く。
// 誘発は『召喚時』『煌臨時』『配置時』と同じ列に並べ、順番はターンプレイヤーが決める（Q24312）
import { ORACLE_EFFECT_ID } from "../../../../shared/rules/effectSectionMatch"
import { currentLevel, effectSources, instAllCosts, instEffectsSuppressed, instNonContinuousEffectsSuppressed, nexusEffectsStopped } from "../../../../shared/rules"
import { grandwalkerCorePlacementBlocked, hasGlobalConstraint, timedPlayerRules } from "../../../../shared/rules/constraints"
import { entryActive, effectStoppedFor } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import { grandwalkerCoreCapacity, grandwalkerCoreGainAllowance, grandwalkerVoidCoreGainBlocked, matchesGrandwalker } from "../../../../shared/rules/grandwalker"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CollectedTrigger } from "../blockDeclared"
import type { CardInstance, CardPick, EffectDef, GameState, Oracle, PlayerId } from "../../type"
import type { OracleArrivalKind } from "../../types/grandwalkerAction"
import { matchesPick } from "../actions/revealAction"
import { emitEvent, resolveAction, spiritHasFamily } from "../EffectModules"
import { fireFieldEventTriggers, type FieldEventExtraItem } from "../fieldEventTriggers"
import { coresGainedFromVoidHandItems } from "../handFreeSummon"
import { findInstanceAnywhere, getCard, log } from "../GameState"
import { claimOnce, isOnceUsed } from "../oncePerTurn"
import { requestActivationConfirm, requestChoice } from "../targeting"
import { finishReplacedLifeLoss, hasOracleVoidCoreFromLife, takeReplacedOracleCores } from "../voidCoreReplace"
import { offerMilledSourceToHand, placeDeckTopToTrash } from "../zones/mill"
import { createOfferDeployInsteadHandler, startOracleDeployInstead } from "../deployInsteadOnTrashed"

const DEPLOY_CARDS = 3

function oracleOf(gw: CardInstance): Oracle {
    const oracle = getCard(gw.cardId).oracle
    if (oracle === undefined) throw new Error(`《神託》を持たないカードが創界神ネクサスの置き場にある: ${gw.cardId}`)
    return oracle
}

// 効果を無効にされている間、またはプレイヤーの《神託》禁止中は《神託》も止まる（Q632・Q633・Q25722）
function oracleActive(state: GameState, pid: PlayerId, gw: CardInstance): boolean {
    return (
        gw.waiting === undefined &&
        !instEffectsSuppressed(gw) &&
        !instNonContinuousEffectsSuppressed(gw) &&
        !nexusEffectsStopped(state, pid, gw) &&
        !effectStoppedFor(state, pid, getCard(gw.cardId), gw) &&
        !timedPlayerRules(state, pid).some((r) => r.type === "noOracleForPid")
    )
}

function coreRoom(gw: CardInstance): number {
    const limit = getCard(gw.cardId).coreLimit
    return typeof limit === "number" ? Math.max(0, limit - gw.cores) : Infinity
}

// 創界神ネクサスの上のコアを増やす所は、《神託》でもほかの効果でも必ずここを通す。実際に増えた数を返す。
// 上限は《神託》以外にも効く（Q22925）。「ボイドからコアを増やした」ことにはならないので（Q609・Q610・Q623）、増加の記録も誘発も起こさない
export function addGrandwalkerCores(state: GameState, gw: CardInstance, count: number, sourceName: string, fromVoidBy: PlayerId | null): number {
    if (grandwalkerCorePlacementBlocked(state)) return 0
    const gwOwner: PlayerId = state.players.p1.field.grandwalkers.includes(gw) ? "p1" : "p2"
    if (fromVoidBy !== null && grandwalkerVoidCoreGainBlocked(state, gwOwner, gw, fromVoidBy)) return 0
    const capAllowance = grandwalkerCoreGainAllowance(state, gwOwner, gw)
    const added = Math.min(count, coreRoom(gw), capAllowance)
    if (added <= 0) return 0
    gw.cores += added
    if (capAllowance !== Infinity) {
        state.grandwalkerCoreGainThisTurn[gw.instanceId] = (state.grandwalkerCoreGainThisTurn[gw.instanceId] ?? 0) + added
    }
    log(state, `${sourceName}：${getCard(gw.cardId).name}にコア${added}個を置いた。（${gw.cores}個）`)
    return added
}

// FW1-7（BS48-069）：familyGrant の oracleAsSpirit を持つカードは、その系統を持つスピリットを
// 対象とする《神託》の判定でだけスピリットとしても扱う（配置時のデッキ3枚・召喚時。Q19561）。
// 対象の系統がその印の系統に当たらない《神託》（界渡など）や、《神託》以外の判定は変えない
function oraclePickFor(cardId: string, pick: CardPick): CardPick {
    const wanted = pick.cardType === undefined ? [] : [pick.cardType].flat()
    if (!wanted.includes("spirit") || getCard(cardId).type === "spirit") return pick
    const families = pick.family === undefined ? [] : [pick.family].flat()
    if (families.length === 0) return pick
    const marked = getCard(cardId).effects.some(
        (e) => e.kind === "familyGrant" && e.oracleAsSpirit === true && e.family !== undefined && families.includes(e.family),
    )
    if (!marked) return pick
    for (const e of getCard(cardId).effects) {
        if (e.kind === "familyGrant" && e.oracleAsSpirit === true) noteCoverage(e, "familyGrant")
    }
    const rest = wanted.filter((t) => t !== "spirit")
    const { cardType: _cardType, ...others } = pick
    return rest.length === 0 ? others : { ...others, cardType: rest }
}

// 系統とコストは場で変わるので、カードではなく個体の今の値で見る
function instanceMatches(state: GameState, pid: PlayerId, inst: CardInstance, pick: CardPick): boolean {
    const { family, ...rest } = oraclePickFor(inst.cardId, pick)
    if (family !== undefined && ![family].flat().some((f) => spiritHasFamily(state, pid, inst, f))) return false
    return matchesPick(inst.cardId, rest, instAllCosts(inst), undefined, state, pid, inst)
}

// shortcut: 「ステップに1回」はステップの種類で数えるので、同じターンに同じステップが2回あると2回目は使えない。追加のステップと組み合わせるカードを入れるとき、ステップの通し番号に変える
function onceKey(state: GameState, oracle: Oracle, kind: OracleArrivalKind): string | null {
    if (oracle.limit === null || !oracle.limit.on.includes(kind)) return null
    return oracle.limit.per === "turn" ? "oracle" : `oracle:${state.phase}`
}

// 《神託》をしたら、制約の有無によらずこの記録を付ける（BS51-049・Q8086。制約が後から出ても、そのターンに済んでいれば数える）
const ORACLE_ANY = { id: "oracleAny" }

// 相手の《神託》はターンに1回（BS51-049-e2）。制約の持ち主が gw の持ち主の相手で、このネクサスが今ターン既に《神託》していれば不可
function oracleTurnLimitReached(state: GameState, pid: PlayerId, gw: CardInstance): boolean {
    return isOnceUsed(state, pid, gw, ORACLE_ANY, "triggeredUsedTurn") && hasGlobalConstraint(state, "opponentOracleOncePerTurn", (_e, sourcePid) => sourcePid !== pid)
}

function canReceive(state: GameState, pid: PlayerId, gw: CardInstance, kind: OracleArrivalKind): boolean {
    if (!oracleActive(state, pid, gw) || grandwalkerCoreCapacity(state, pid, gw) <= 0 || grandwalkerCorePlacementBlocked(state) || grandwalkerVoidCoreGainBlocked(state, pid, gw, pid) || oracleTurnLimitReached(state, pid, gw)) return false
    const once = onceKey(state, oracleOf(gw), kind)
    return once === null || !isOnceUsed(state, pid, gw, { id: once }, "triggeredUsedTurn")
}

function itemOf(state: GameState, pid: PlayerId, gw: CardInstance, action: FieldEventExtraItem["action"]): FieldEventExtraItem {
    return {
        key: `oracle:${action.type}:${pid}:${gw.cardId}`,
        label: `${state.players[pid].name}の${getCard(gw.cardId).name}《神託》`,
        action,
        selfInstanceId: gw.instanceId,
        actorPid: pid,
    }
}

// 同時に出た arrived をまとめて渡す。何体いても創界神ネクサス1つにつき1個（Q615・Q627）。
// placedTogether は arrived と同時に配置されたカードで、置けない（Q626）
export function oracleArrivalItems(state: GameState, pid: PlayerId, arrived: CardInstance[], kind: OracleArrivalKind, placedTogether: string[]): FieldEventExtraItem[] {
    const out: FieldEventExtraItem[] = []
    for (const gw of state.players[pid].field.grandwalkers) {
        if (placedTogether.includes(gw.instanceId) || !canReceive(state, pid, gw, kind)) continue
        const fromInstanceIds = arrived
            .filter((inst) => inst.instanceId !== gw.instanceId && inst.noOracle !== true && oracleOf(gw).targets.some((pick) => instanceMatches(state, pid, inst, pick)))
            .map((inst) => inst.instanceId)
        if (fromInstanceIds.length === 0) continue
        out.push(itemOf(state, pid, gw, { type: "oracleArrival", kind, fromInstanceIds }))
    }
    return out
}

// FW1-16（BS48-X10）：マジックを使用したときの《神託》。カード種別が magic のものだけを数える（【アクセル】や再発揮は入らない。Q22976）
export function oracleMagicUseItems(state: GameState, pid: PlayerId, cardId: string): FieldEventExtraItem[] {
    if (getCard(cardId).type !== "magic") return []
    const out: FieldEventExtraItem[] = []
    for (const gw of state.players[pid].field.grandwalkers) {
        if (!canReceive(state, pid, gw, "magicUse")) continue
        const hit = oracleOf(gw).targets.some((pick) => {
            const types = pick.cardType === undefined ? [] : [pick.cardType].flat()
            return types.includes("magic") && matchesPick(cardId, pick, undefined, undefined, state, pid)
        })
        if (!hit) continue
        out.push(itemOf(state, pid, gw, { type: "oracleArrival", kind: "magicUse", fromInstanceIds: [] }))
    }
    return out
}

// 創界神ネクサス自身の「配置時／裏返ったとき」のデッキ3枚《神託》だけを集める（転醒で裏返った創界神ネクサスは他神の arrival《神託》を誘発しない。Q1294・Q8279）
export function oracleSelfDeployItems(state: GameState, pid: PlayerId, placed: CardInstance): FieldEventExtraItem[] {
    const { grandwalkers } = state.players[pid].field
    const name = getCard(placed.cardId).name
    const self =
        grandwalkers.includes(placed) &&
        oracleActive(state, pid, placed) &&
        state.players[pid].deck.length > 0 &&
        !oracleTurnLimitReached(state, pid, placed) &&
        !grandwalkers.some((gw) => gw !== placed && getCard(gw.cardId).name === name)
    return self ? [itemOf(state, pid, placed, { type: "oracleDeploy" })] : []
}

// ネクサスを配置したとき：配置した創界神ネクサス自身の「3枚」と、〔ネクサス〕を条件に持つほかの創界神ネクサスの分
export function oracleDeployItems(state: GameState, pid: PlayerId, placed: CardInstance, placedTogether: string[]): FieldEventExtraItem[] {
    return [...oracleSelfDeployItems(state, pid, placed), ...oracleArrivalItems(state, pid, [placed], "deploy", placedTogether)]
}

// fireFieldEventTriggers を通さない列（召喚・配置）へ積む形
export function collectOracle(state: GameState, items: FieldEventExtraItem[]): CollectedTrigger[] {
    return items.map((item) => ({
        key: item.key,
        label: item.label,
        frame: { kind: "action", selfInstanceId: item.selfInstanceId, actorPid: item.actorPid, action: item.action },
        // 1つの効果の中で1枚ずつ召喚していく処理（手札から「3枚まで」など）も、ルールでは同時の召喚なので1個にまとめる（Q627）。
        // shortcut: 「召喚する。その後、召喚する」と書かれた1つの効果でも1個になる。その形のカードを《神託》と組み合わせるとき、召喚の段ごとに分ける
        mergeKey: `${item.key}:${item.selfInstanceId}`,
        run: () => resolveAction(state, item.actorPid, item.selfInstanceId === null ? null : (findInstanceAnywhere(state, item.selfInstanceId) ?? null), item.action),
    }))
}

// 《神託》で創界神ネクサスにコアを置く共通入口。F5253-19（BS52-RV002）の置換対象ならライフから置く（Q28733・Q8248）
function placeOracleCores(
    state: GameState,
    owner: PlayerId,
    gw: CardInstance,
    count: number,
    sourceName: string,
    flowFrom: string[] | "trash",
): number {
    if (count <= 0) return 0
    if (hasOracleVoidCoreFromLife(state, owner, gw)) {
        if (grandwalkerCorePlacementBlocked(state)) return 0
        const cap = Math.min(grandwalkerCoreCapacity(state, owner, gw), grandwalkerCoreGainAllowance(state, owner, gw))
        const want = Math.min(count, cap)
        const taken = want > 0 ? takeReplacedOracleCores(state, owner, gw, want) : 0
        if (taken <= 0) {
            log(state, `${sourceName}：ライフからコアを置けなかった。`)
            return 0
        }
        const added = addGrandwalkerCores(state, gw, taken, sourceName, null)
        if (added > 0) {
            emitEvent(state, { type: "coreFlow", pid: owner, reason: "oracle", fromInstanceIds: flowFrom, toInstanceId: gw.instanceId, count: added })
        }
        finishReplacedLifeLoss(state, owner, taken, gw, "nexus", "cantResolveEffect")
        return added
    }
    const added = addGrandwalkerCores(state, gw, count, sourceName, owner)
    if (added > 0) {
        emitEvent(state, { type: "coreFlow", pid: owner, reason: "oracle", fromInstanceIds: flowFrom, toInstanceId: gw.instanceId, count: added })
        for (const w of ["p1", "p2"] as PlayerId[]) {
            const extra = w === owner ? coresGainedFromVoidHandItems(state, w, added, "own", true) : undefined
            fireFieldEventTriggers(state, w, "coresGainedFromVoid", undefined, undefined, undefined, added, { gainerPid: owner, causePid: owner, byOracle: true }, undefined, extra)
        }
    }
    return added
}

const oracleArrivalHandler: ActionHandler<"oracleArrival"> = (ctx, action) => {
    const { state, owner, self } = ctx
    // 同じ列で先に解決した効果により、場を離れた・無効になった・上限まで増えた・回数を使ったことがある
    if (self === null || !state.players[owner].field.grandwalkers.includes(self) || !canReceive(state, owner, self, action.kind)) return
    const name = getCard(self.cardId).name
    if (state.interactiveTargets && state.players[owner].oracleMode === "ask" && action.confirmed !== true) {
        requestActivationConfirm(state, owner, `${name}《神託》：コアを置きますか？`, { ...action, confirmed: true }, self, undefined, { effectDefId: ORACLE_EFFECT_ID }, "置く")
        return
    }
    const once = onceKey(state, oracleOf(self), action.kind)
    if (once !== null) claimOnce(state, owner, self, { id: once }, "triggeredUsedTurn")
    claimOnce(state, owner, self, ORACLE_ANY, "triggeredUsedTurn")
    placeOracleCores(state, owner, self, 1, `${name}《神託》`, [...action.fromInstanceIds])
}

type OracleDeployReplaceEffect = Extract<EffectDef, { kind: "oracleDeployReplace" }>

// G45-19（BS45-088）：配置時《神託》のトラッシュ置きをコア配置に置き換えられる自場の効果（重複不可：先頭1件だけ返す）
function activeOracleDeployReplacer(
    state: GameState,
    pid: PlayerId,
    gw: CardInstance,
): { inst: CardInstance; effect: OracleDeployReplaceEffect } | null {
    for (const src of effectSources(state, pid)) {
        const level = currentLevel(src).level
        for (const e of getCard(src.cardId).effects) {
            if (e.kind !== "oracleDeployReplace") continue
            if (!entryActive(state, pid, src, e, level)) continue
            if (!matchesGrandwalker(state, pid, gw, e.pick)) continue
            return { inst: src, effect: e }
        }
    }
    return null
}

const oracleDeployHandler: ActionHandler<"oracleDeploy"> = (ctx, action) => {
    const { state, owner, self } = ctx
    const player = state.players[owner]
    if (self === null || !player.field.grandwalkers.includes(self) || !oracleActive(state, owner, self) || player.deck.length === 0 || oracleTurnLimitReached(state, owner, self)) return
    const name = getCard(self.cardId).name
    // 解決時点で同名の創界神ネクサスが既にあるときも、トラッシュ置き・置き換えのどちらもできない
    if (player.field.grandwalkers.some((gw) => gw !== self && getCard(gw.cardId).name === name)) return
    const count = Math.min(DEPLOY_CARDS, player.deck.length)
    const replacer = activeOracleDeployReplacer(state, owner, self)
    if (replacer !== null && action.confirmed !== true) {
        const optReplace = `トラッシュに置かず、コア${replacer.effect.count}個を置く`
        const optMill = "トラッシュに置く"
        const optDecline = "置かない"
        if (ctx.chosenOption === optDecline) {
            log(state, `${name}《神託》：置かなかった。`)
            return
        }
        if (ctx.chosenOption === optReplace || (!state.interactiveTargets && ctx.chosenOption === undefined)) {
            noteCoverage(replacer.effect, "oracleDeployReplace")
            claimOnce(state, owner, self, ORACLE_ANY, "triggeredUsedTurn")
            const srcName = getCard(replacer.inst.cardId).name
            // 置き換えて置くコアはアルテミスの泉の効果で置くもの（Q623：coresGainedFromVoid は出さない）
            const added = addGrandwalkerCores(state, self, replacer.effect.count, srcName, owner)
            if (added > 0) {
                emitEvent(state, { type: "coreFlow", pid: owner, reason: "oracle", fromInstanceIds: [replacer.inst.instanceId], toInstanceId: self.instanceId, count: added })
            }
            return
        }
        if (ctx.chosenOption === undefined) {
            requestChoice(
                state,
                owner,
                `${name}《神託》：${getCard(replacer.inst.cardId).name}の効果で置き換えますか？`,
                [],
                false,
                action,
                self,
                "option",
                [optReplace, optMill, optDecline],
                undefined,
                undefined,
                { sourceCardId: replacer.inst.cardId, effectDefId: replacer.effect.id },
            )
            return
        }
    } else if (state.interactiveTargets && action.confirmed !== true) {
        requestActivationConfirm(state, owner, `${name}《神託》：デッキの上から${count}枚をトラッシュに置きますか？`, { ...action, confirmed: true }, self, undefined, { effectDefId: ORACLE_EFFECT_ID }, "置く")
        return
    }
    claimOnce(state, owner, self, ORACLE_ANY, "triggeredUsedTurn")
    // デッキの破棄ではないので millDeck を通さない（Q614）
    const placed = placeDeckTopToTrash(state, owner, count)
    log(state, `${player.name}は${name}の《神託》で、デッキの上から${placed.map((id) => getCard(id).name).join("、")}をトラッシュに置いた。`)
    if (startOracleDeployInstead(state, owner, self, placed, (remaining) => finishOracleDeploy(state, owner, self, remaining))) return
    finishOracleDeploy(state, owner, self, placed)
}

function finishOracleDeploy(state: GameState, owner: PlayerId, self: CardInstance, remaining: string[]): void {
    const name = getCard(self.cardId).name
    const hits = remaining.filter((id) => oracleOf(self).targets.some((pick) => matchesPick(id, oraclePickFor(id, pick), undefined, undefined, state, owner))).length
    placeOracleCores(state, owner, self, hits, `${name}《神託》`, "trash")
    if (state.winner) return
    fireFieldEventTriggers(state, owner, "ownOraclePlaced", { pid: owner, inst: self }, undefined, undefined, undefined, { oraclePlacedCardIds: remaining })
    offerMilledSourceToHand(state, owner, remaining, { actorPid: owner, instance: self, cardId: self.cardId, type: "nexus" }, true, "deck")
}

const offerDeployInsteadOnTrashedHandler = createOfferDeployInsteadHandler(finishOracleDeploy)

const handlers = {
    oracleArrival: oracleArrivalHandler,
    oracleDeploy: oracleDeployHandler,
    offerDeployInsteadOnTrashed: offerDeployInsteadOnTrashedHandler,
} satisfies Partial<ActionRegistry>

// G47-11（BS47-052 フーリンX・Q7610）：自分の創界神ネクサスのいずれかの《神託》対象条件にこの個体が合うか
export function isOwnOracleTarget(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    return state.players[pid].field.grandwalkers.some((gw) =>
        oracleOf(gw).targets.some((pick) => instanceMatches(state, pid, inst, pick)),
    )
}

export default handlers
