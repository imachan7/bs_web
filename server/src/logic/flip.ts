// 両面カードを裏返す手順（転醒編。docs/design/TENSEI.md §3）と「裏返す」効果（{ type: "flip" }）。
// 《転醒》・裏返す効果のどちらもこの flipCard 1か所を通す（Q1278）。
// コアの移動（§3 手順1）は呼び出し側（次の段の《転醒》）が行う。裏返す効果はコアを動かさない（Q1283）。
// 召喚・配置・煌臨ではないので、それらの誘発・禁止・他神《神託》・ターン内記録は動かさない（Q1294）。
import type { CardData, CardInstance, EffectAction, EventBurstCheck, FlipCause, GameState, PlayerId } from "../type"
import type { CollectedTrigger } from "./blockDeclared"
import type { ActionHandler } from "./actions/types"
import { effectiveBp, instColors, instKind, instLevels } from "../../../shared/rules"
import { isNexusFlipBlocked } from "../../../shared/rules/rebirthBan"
import { currentLevel, getCard, log, pushResumeFrames } from "./GameState"
import { emitEvent } from "./EffectModules"
import { addCount, countOf } from "./count"
import { battleRoleOf, clearAttacker, clearBlockers } from "./battler"
import { refreshLevelAsOverrides } from "./state/continuous"
import { separateBravesLostCondition, separateBravesOfFlippedNexus, separateBravesOverLimit } from "./braveConditionGate"
import { destroySpirit } from "./removal"
import { vanishNexus } from "./nexusVanish"
import { wouldDeplete } from "./soulCore"
import { fireTrigger } from "./triggers"
import { fireFieldEventTriggers, resolveCollected } from "./fieldEventTriggers"
import { collectOracle, oracleSelfDeployItems } from "./grandwalker/oracle"
import { collectUnseal, unsealFlipItems } from "./creationStone/unseal"
import { eventBurstsFrame, fireEventBursts } from "./keywords/burst"
import { pickTargets } from "./pickTargets"
import { flippedHandItems } from "./tenseiHandSummon"
import { beginFlipToBrave, previewFlipToBrave } from "./flipBrave"

export function findFieldZone(state: GameState, pid: PlayerId, inst: CardInstance): CardInstance[] | null {
    const f = state.players[pid].field
    for (const zone of [f.spirits, f.ultimates, f.nexuses, f.grandwalkers, f.creationStones, f.combinedBraves]) {
        if (zone.includes(inst)) return zone
    }
    return null
}

// §3 手順3 の残り（分離の選択待ちが立ったら、手順4〜6 を再開フレームへ積んで止める）
export function runSeparateAndFinish(state: GameState, pid: PlayerId, inst: CardInstance, flippedFrom: CardInstance, cause: FlipCause): boolean {
    refreshLevelAsOverrides(state)
    separateBravesOfFlippedNexus(state, pid, inst)
    if (!state.pendingChoice && !state.winner) separateBravesLostCondition(state)
    if (!state.pendingChoice && !state.winner) separateBravesOverLimit(state)
    if (state.winner) return false
    if (state.pendingChoice) {
        pushResumeFrames(state, [
            { kind: "action", selfInstanceId: inst.instanceId, actorPid: pid, action: { type: "flipAfterSeparateInternal", flippedFrom, cause } },
        ])
        return true
    }
    return finishFlipAfterSeparate(state, pid, inst, flippedFrom, cause)
}

// §3 手順4〜6：ブレイヴ分離（残す／残さない・コア支払い）がすべて終わってから、最低Lv消滅・カウント・誘発を行う
function finishFlipAfterSeparate(state: GameState, pid: PlayerId, inst: CardInstance, flippedFrom: CardInstance, cause: FlipCause): boolean {
    if (state.winner) return false
    refreshLevelAsOverrides(state)
    const frontCard = getCard(flippedFrom.cardId)
    const backCard = getCard(inst.cardId)
    if (backCard.face !== "back") return false
    const emitFlip = (result: "stayed" | "vanished"): void => {
        emitEvent(state, {
            type: "flip",
            pid,
            cause,
            fromCardId: flippedFrom.cardId,
            toCardId: backCard.cardId,
            cardName: backCard.name,
            instanceId: inst.instanceId,
            result,
        })
    }

    // 分離のコア支払い等で既に場から消滅・離脱していたら、カウントは増えず転醒時も出ない（Q1315）
    if (findFieldZone(state, pid, inst) === null) {
        emitFlip("vanished")
        return false
    }

    // 4. 最低 Lv に足りなければ自分の効果で消滅。カウントは増えず、転醒時も出ない（Q1285・Q1315）
    const kind = instKind(inst)
    if (kind === "spirit" || kind === "ultimate" || (kind === "brave" && state.players[pid].field.spirits.includes(inst))) {
        const minCores = Math.min(...instLevels(inst).map((lv) => lv.cores))
        if (inst.cores < minCores) {
            emitFlip("vanished")
            destroySpirit(state, pid, inst.instanceId, "deplete", {
                sourcePid: pid,
                sourceType: frontCard.type,
            })
            return false
        }
    }
    // 裏がネクサスでも、Lvコストを上げられていて足りなければ同じ（BS15-015 など。Q1315・Q29459）
    if (state.players[pid].field.nexuses.includes(inst) && wouldDeplete(state, pid, inst)) {
        emitFlip("vanished")
        vanishNexus(state, pid, inst.instanceId, pid)
        return false
    }

    // 5. countOnFlip のぶんカウントを増やす（効果ではないので効果無効で止まらない。Q1287）
    // 6. 『転醒時』・（創界神ネクサス自身のデッキ3枚《神託》）・「転醒したとき」・「カウントが増えたとき」を同じ誘発の列に並べる（Q8266・Q8272・Q8279）
    emitFlip("stayed")
    const items: CollectedTrigger[] = []
    const addedCount = addCount(state, pid, backCard.countOnFlip, undefined, { collect: items, skipBurst: true, sourceInstanceId: inst.instanceId })
    fireTrigger(state, pid, inst, "onFlip", undefined, undefined, undefined, undefined, undefined, undefined, items)
    if (backCard.type === "nexus" && backCard.nexusKind === "grandwalker") {
        items.push(...collectOracle(state, oracleSelfDeployItems(state, pid, inst)))
    }
    // 「転醒前カードを裏返す」効果で裏返ったときも転醒として扱うので、原因は見ない（Q1278）
    items.push(...collectUnseal(state, unsealFlipItems(state, pid, flippedFrom)))
    fireFieldEventTriggers(
        state,
        pid,
        "ownFlipped",
        { pid, inst: flippedFrom },
        instColors(flippedFrom),
        inst.instanceId,
        undefined,
        { eventTargetIds: [inst.instanceId] },
        undefined,
        flippedHandItems(state, pid, flippedFrom),
        undefined,
        true,
        items,
    )
    resolveCollected(state, items)

    // カウントが増えたときのバースト宣言（効果の適用は場の効果をすべて解決した後の applyDeclaredBursts。Q8181）
    if (addedCount > 0 && !state.winner) {
        const check: EventBurstCheck = { pid, event: "ownCountIncreased", info: { countAfter: countOf(state, pid) } }
        if (state.pendingChoice) {
            pushResumeFrames(state, [eventBurstsFrame(state, [check])])
        } else {
            fireEventBursts(state, [check])
        }
    }

    return true
}

// 裏の番号に替え、種類が変われば置き場を移す。instanceId・疲労/回復はそのまま（Q1276）
function turnToBack(state: GameState, pid: PlayerId, inst: CardInstance, backCard: CardData): boolean {
    const fromZone = findFieldZone(state, pid, inst)
    if (fromZone === null) return false
    const f = state.players[pid].field
    let toZone: CardInstance[]
    if (backCard.type === "spirit") {
        toZone = f.spirits
    } else if (backCard.type === "ultimate") {
        toZone = f.ultimates
    } else if (backCard.type === "nexus") {
        toZone = backCard.nexusKind === "grandwalker" ? f.grandwalkers : backCard.nexusKind === "creationStone" ? f.creationStones : f.nexuses
    } else if (backCard.type === "brave") {
        // ブレイヴへ裏返る形は転醒編後半で実装する（黙って素通りさせない）
        throw new Error(`転醒でブレイヴ（${backCard.cardId}）に裏返る処理は未実装です`)
    } else {
        throw new Error(`転醒先のカード種別が不正です: ${backCard.cardId} (${backCard.type})`)
    }
    inst.cardId = backCard.cardId
    if (fromZone !== toZone) {
        const idx = fromZone.indexOf(inst)
        if (idx !== -1) fromZone.splice(idx, 1)
        toZone.push(inst)
    }
    return true
}

// 裏返した後の Lv・BP・消滅するかの予告。Lvコストの増減と、付いたままのブレイヴも数えるため、盤面の写しで裏返して求める
export function previewFlip(state: GameState, pid: PlayerId, instanceId: string, backCard: CardData, afterCores: number): { level: number; bp: number | null; willDeplete: boolean } {
    const sim = structuredClone(state)
    sim.interactiveTargets = false
    sim.pendingChoice = null
    const player = sim.players[pid]
    const f = player.field
    const inst = [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers, ...f.creationStones, ...f.combinedBraves].find((i) => i.instanceId === instanceId)
    if (inst === undefined) throw new Error(`転醒の候補が場にいない: ${instanceId}`)
    delete inst.waiting
    inst.cores = afterCores
    if (backCard.type === "brave") return previewFlipToBrave(sim, pid, inst, backCard)
    turnToBack(sim, pid, inst, backCard)
    refreshLevelAsOverrides(sim)
    // 分離したブレイヴを残すコアは持ち主が選ぶので、予告では裏返したカードのコアを減らさない
    const reserve = player.reserve
    player.reserve += 100
    separateBravesOfFlippedNexus(sim, pid, inst)
    separateBravesLostCondition(sim)
    player.reserve = reserve
    refreshLevelAsOverrides(sim)
    const isNexus = instKind(inst) === "nexus"
    if (inst.cores < Math.min(...instLevels(inst).map((lv) => lv.cores))) return { level: 0, bp: isNexus ? null : 0, willDeplete: true }
    return { level: currentLevel(inst).level, bp: isNexus ? null : effectiveBp(sim, pid, inst), willDeplete: false }
}

// 場の転醒前カード inst を裏返す（docs/design/TENSEI.md §3 の2〜6。コア移動は呼び出し側）。
// 消滅して裏返しが完結しなかったとき・裏返せないときは false を返す
export function flipCard(state: GameState, pid: PlayerId, inst: CardInstance, cause: FlipCause = { kind: "effect" }, opts?: { forceSpiritState?: true }): boolean {
    if (state.winner) return false
    const frontCard = getCard(inst.cardId)
    if (frontCard.face !== "front") return false
    if (isNexusFlipBlocked(state, pid, inst)) return false
    const backCardId = frontCard.backFace
    const backCard = getCard(backCardId)
    if (backCard.face !== "back") {
        throw new Error(`転醒先のカード ${backCardId} が裏面データ（face: "back"）ではない`)
    }
    if (backCard.type === "brave") {
        return beginFlipToBrave(state, pid, inst, frontCard, backCard, cause, opts)
    }

    // 2. 「〜が転醒したとき」（ownFlipped）の絞り込みは裏返る前の面で見るため、切替前の写しを残す（Q8267・Q8417・Q8436）
    const flippedFrom: CardInstance = { ...inst }
    if (!turnToBack(state, pid, inst, backCard)) return false
    log(state, `${state.players[pid].name}の${frontCard.name}が${backCard.name}に転醒した！`)

    // アタック中・ブロック中にネクサスへ裏返ったら、バトルは続けたままバトル中のスピリットだけを外す
    if (backCard.type === "nexus" && state.battle) {
        const role = battleRoleOf(state, inst.instanceId)
        if (role === "attacker" || role === "coAttacker") clearAttacker(state.battle, inst.instanceId)
        else if (role === "blocker" || role === "coBlocker") clearBlockers(state.battle)
    }

    // 3〜6. 合体ブレイヴの再確認（選択待ちが出たら手順4〜6を再開フレームへ積む）→ 消滅判定 → カウント → 誘発
    return runSeparateAndFinish(state, pid, inst, flippedFrom, cause)
}

const flipAfterSeparateInternalHandler: ActionHandler<"flipAfterSeparateInternal"> = (ctx, action) => {
    if (ctx.self === null) return
    runSeparateAndFinish(ctx.state, ctx.owner, ctx.self, action.flippedFrom, action.cause)
}

type FlipAction = Extract<EffectAction, { type: "flip" }>

function flipCandidates(state: GameState, owner: PlayerId, action: FlipAction): CardInstance[] {
    const { nexuses, spirits } = state.players[owner].field
    const colors = action.color === undefined ? undefined : Array.isArray(action.color) ? action.color : [action.color]
    return (action.targetType === "nexus" ? nexuses : spirits).filter((inst) => {
        if (getCard(inst.cardId).face !== action.face) return false
        if (isNexusFlipBlocked(state, owner, inst)) return false
        return colors === undefined || colors.some((c) => instColors(inst).includes(c))
    })
}

// 裏返す効果はコアを動かせない（Q1283・Q24282）ので、乗っているコアが足りない候補は裏返すと消滅する。
// 知らずに選ばないよう、選ぶ画面の文に名前を出す（2027-01-02 ユーザー要望）。該当が無ければ空
export function flipVanishNote(state: GameState, owner: PlayerId, action: FlipAction): string {
    return vanishNoteOf(state, owner, flipCandidates(state, owner, action))
}

export function vanishNoteOf(state: GameState, owner: PlayerId, candidates: readonly CardInstance[]): string {
    const vanishing = candidates.filter((inst) => {
        const front = getCard(inst.cardId)
        return front.face === "front" && previewFlip(state, owner, inst.instanceId, getCard(front.backFace), inst.cores).willDeplete
    })
    if (vanishing.length === 0) return ""
    return `（コアが足りず、裏返すと消滅します：${vanishing.map((i) => `${getCard(i.cardId).name}［コア${i.cores}個］`).join("、")}）`
}

// 「自分の転醒前ネクサス/スピリット1つを裏返す」効果（SD55-X01・BS52-RV006）。
// コアの移動は行わない（Q1283）。創界神ネクサスは通常ネクサス対象に含めない（Q30229）
const flipHandler: ActionHandler<"flip"> = (ctx, action) => {
    const { state, owner } = ctx
    const candidates = flipCandidates(state, owner, action)
    if (candidates.length === 0) return

    let chosenId: string | undefined
    if (state.interactiveTargets) {
        const picked = pickTargets(ctx, action, {
            candidates: candidates.map((c) => c.instanceId),
            count: 1,
            upTo: false,
            prompt: `裏返すカードを選んでください${flipVanishNote(state, owner, action)}`,
            verb: "裏返す",
        })
        if (picked === null) return
        chosenId = picked[0]
    } else {
        chosenId = candidates[0]?.instanceId
    }
    if (chosenId === undefined) return

    const target = candidates.find((c) => c.instanceId === chosenId)
    if (!target) return
    flipCard(state, owner, target, { kind: "effect" })
}

export default {
    flip: flipHandler,
    flipAfterSeparateInternal: flipAfterSeparateInternalHandler,
}
