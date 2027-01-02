// 【分身：N】（BS22。batspi Q782〜Q793）。個体は仮のカード BUNSHIN_CARD_ID で、元のカードは bunshinOf に持つ。
// BUNSHIN_CARD_ID を `-T\d+` 形にしてあるのは、デッキビルダーと deckPolicy からトークン同様に外すため。
// 場を離れるときの扱いはトークンと違う（破壊後バーストは発動でき、元のカードが表向きでトラッシュへ行く）ので、
// removal.ts は isTokenCard でなく leavesNothingBehind / bunshinOf で分けている
import { targetableSpirits } from "../targeting"
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { CardInstance, GameState, PlayerId, TimedRecord } from "../../type"
import { createInstance, currentLevel, findInstanceAnywhere, getCard, log } from "../GameState"
import { effectSources } from "../../../../shared/rules/level"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import { recordTimed, requestChoice, resolveAction } from "../EffectModules"
import { destroySpirit } from "../removal"
import { moveSoulCore, normalReserveOf, soulCoreInReserve, wouldDeplete } from "../soulCore"
import { fireFieldEventTriggers } from "../fieldEventTriggers"
import { notifyTrashGained } from "../rebirth"
import { resolveOwnSoulCoreToReserveHandItems } from "../soulCoreReserveSummon"
import { leaveField, removeFromField } from "../leaveField"
import { onDeckRemoveTop } from "../zones/deckFaceUp"
import { isTokenCard } from "../../../../shared/cardDb"
import { canBunshinFromVoid } from "../../../../shared/rules/activation"
import { needsLifeSoulChoice } from "../lifeCores"
import { availableReplacedLifeCores, finishReplacedLifeLoss, hasVoidCoreFromLife, takeReplacedVoidCores } from "../voidCoreReplace"
import { matchesPick } from "../actions/revealAction"

export const BUNSHIN_CARD_ID = "BS22-T001"

// 場を離れたとき手札・デッキ・トラッシュのどこにも自分自身を残さない個体（トークン。分身は元のカードを別に残す）
export function leavesNothingBehind(inst: CardInstance): boolean {
    return isTokenCard(inst.cardId) && inst.bunshinOf === undefined && inst.faceDownCardId === undefined
}

// 召喚ではないので召喚時効果・召喚制限は関わらない（Q789）。
// 枚数は 0〜N を出す側が選び、コアは1体ずつ1個以上（後ろの個体にも1個ずつ残せる範囲）をリザーブから置く（2026-11-07 ユーザー確認）
const bunshinHandler: ActionHandler<"bunshin"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenOption } = ctx
    const player = state.players[owner]
    let left = action.left
    // BS24-089（bunshinCoreFromVoid）：コアの出所をリザーブのかわりにボイドに置き換えるか。1体につき1個で
    // 重複しない（Q22569・Q22571）。置き換えのときは1体に置くコアは常に1個で、リザーブの残りを配る選択は出ない
    let fromVoid = action.fromVoid
    let pendingOption = chosenOption
    if (action.fromVoid === undefined && canBunshinFromVoid(state, owner)) {
        if (action.voidAsked === true && pendingOption !== undefined) {
            fromVoid = pendingOption === "ボイドから置く"
            pendingOption = undefined
        } else if (state.interactiveTargets) {
            requestChoice(state, owner, `${sourceName}：【分身】のコアをボイドから置きますか？（断ればリザーブから置きます）`, [], false, { ...action, voidAsked: true }, self, "option", ["ボイドから置く", "リザーブから置く"])
            return
        } else {
            fromVoid = true
        }
    }
    const replaced = fromVoid === true && hasVoidCoreFromLife(state)
    let cores = pendingOption
    if (left === undefined) {
        const cap = fromVoid
            ? replaced
                ? Math.min(action.max, player.deck.length, availableReplacedLifeCores(state, owner, self, ctx.srcType))
                : Math.min(action.max, player.deck.length)
            : Math.min(action.max, player.deck.length, player.reserve) // [ソウルコア]もスピリットに置けるコア（行けないのはボイドとライフだけ）
        if (cap <= 0) {
            log(state, `${sourceName}：【分身】で置けるカードがなかった。`)
            return
        }
        if (pendingOption === undefined && state.interactiveTargets) {
            requestChoice(state, owner, `${sourceName}：【分身】で置く枚数を選んでください（最大${cap}枚）`, [], false, { ...action, ...(fromVoid !== undefined ? { fromVoid } : {}) }, self, "option", Array.from({ length: cap + 1 }, (_, i) => String(i)), undefined, true)
            return
        }
        left = pendingOption !== undefined ? Math.max(0, Math.min(cap, Number(pendingOption) || 0)) : cap
        cores = undefined
    }
    let placed = 0
    let lifeTaken = action.lifeTaken ?? 0
    let soulAnswered = action.soulChoiceTarget === "life" && pendingOption !== undefined
    let soulFromLifeOnce = soulAnswered && pendingOption!.includes("[ソウルコア]を含める")
    if (soulAnswered) pendingOption = undefined
    const cleanBunshin = { ...action }
    delete cleanBunshin.soulChoiceTarget
    // 置いた個体ごとに誘発する。選択待ちで抜ける前に、ここまでに置いた分を済ませる
    const placedInsts: CardInstance[] = []
    const announce = (): void => {
        for (const p of placedInsts.splice(0)) fireFieldEventTriggers(state, owner, "ownBunshinPlaced", { pid: owner, inst: p })
    }
    while (left > 0 && player.deck.length > 0 && (fromVoid || player.reserve > 0)) {
        const maxHere = fromVoid ? 1 : player.reserve - (left - 1)
        if (maxHere < 1) break
        let n = 1
        if (cores !== undefined) n = Math.max(1, Math.min(maxHere, Number(cores) || 1))
        else if (maxHere > 1 && state.interactiveTargets) {
            announce()
            requestChoice(state, owner, `${sourceName}：分身スピリットに置くコアの数を選んでください`, [], false, { ...cleanBunshin, left, ...(fromVoid !== undefined ? { fromVoid } : {}), ...(lifeTaken > 0 ? { lifeTaken } : {}) }, self, "option", Array.from({ length: maxHere }, (_, i) => String(i + 1)), undefined, true)
            return
        }
        cores = undefined
        // 置き先の個体が決まってからライフのコアを外す（#1498）。取れないときは個体を作らずに終わる
        if (replaced && availableReplacedLifeCores(state, owner, self, ctx.srcType, n) < n) break
        let includeSoulThis = false
        if (replaced) {
            if (soulAnswered) {
                includeSoulThis = soulFromLifeOnce
                soulAnswered = false
                soulFromLifeOnce = false
            } else if (needsLifeSoulChoice(state, owner, Math.min(left, availableReplacedLifeCores(state, owner, self, ctx.srcType, left)), "instance")) {
                announce()
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：ライフからコアを外す際、[ソウルコア]を含めますか？`,
                    [],
                    false,
                    { ...cleanBunshin, left, ...(fromVoid !== undefined ? { fromVoid } : {}), ...(lifeTaken > 0 ? { lifeTaken } : {}), soulChoiceTarget: "life" },
                    self,
                    "option",
                    ["[ソウルコア]は残す", "[ソウルコア]を含める"],
                )
                return
            }
        }
        const original = player.deck.shift()!
        onDeckRemoveTop(player, 1)
        const inst = createInstance(BUNSHIN_CARD_ID, state.turn, n)
        inst.bunshinOf = original
        player.field.spirits.push(inst)
        if (replaced) {
            const taken = takeReplacedVoidCores(state, owner, self, ctx.srcType, n, "instance", inst.instanceId, includeSoulThis)
            lifeTaken += taken
        } else if (!fromVoid) {
            // 通常コアを先に置き、足りない分だけ[ソウルコア]をその分身へ（数値だけ引くと所在が残り、後の移動でリザーブが負になる #2399）
            const normal = Math.min(n, normalReserveOf(player))
            player.reserve -= normal
            inst.cores = normal
            if (n > normal && soulCoreInReserve(player)) moveSoulCore(player, { zone: "instance", instanceId: inst.instanceId })
        }
        placedInsts.push(inst)
        left--
        placed++
    }
    announce()
    if (placed > 0) log(state, `${sourceName}：${player.name}は【分身】で山札の上から${placed}枚を分身スピリットにした。`)
    if (lifeTaken > 0) finishReplacedLifeLoss(state, owner, lifeTaken, self, ctx.srcType)
}

// BS25-023 ナイトアイビス：分身スピリットの上に分身スピリットを重ねる（Q4771〜Q4777）。
// 重ねられた分身はフィールドから外れて体数・シンボル・効果の対象に入らず（Q4772）、コアは下の分身へ移る（Q4773）。
// 下の分身は“コスト6/BP20000/[緑][緑]”として扱う。分身はコスト0・BP3000・[緑]1つなので、
// bpAs・cost+6・symbolSet の既存の期間つき効果の組み合わせでその値になる
const bunshinStackHandler: ActionHandler<"bunshinStack"> = (ctx, action) => {
    const { state, owner, sourceName, chosenOption } = ctx
    const host = action.hostInstanceId !== undefined ? findInstanceAnywhere(state, action.hostInstanceId) : ctx.self
    if (host === null || host === undefined || host.bunshinOf === undefined || host.stackedBunshin !== undefined) return
    const player = state.players[owner]
    const candidates = targetableSpirits(state, owner, (s) => s.bunshinOf !== undefined && !s.isRested && s.instanceId !== host.instanceId)
    if (candidates.length === 0) {
        log(state, `${sourceName}：重ねる回復状態の分身スピリットがいなかった。`)
        return
    }
    let picked: CardInstance | undefined
    if (picked === undefined && state.interactiveTargets && chosenOption === undefined) {
        const labels = candidates.map((_, i) => `分身スピリット（${i + 1}体目）`)
        requestChoice(state, owner, `${sourceName}：分身スピリットを重ねますか？`, [], false, { ...action, hostInstanceId: host.instanceId }, host, "option", [...labels, "重ねない"])
        return
    }
    if (picked === undefined && chosenOption !== undefined && chosenOption !== "重ねない") {
        const index = candidates.map((_, i) => `分身スピリット（${i + 1}体目）`).indexOf(chosenOption)
        picked = index === -1 ? undefined : candidates[index]
    }
    if (picked === undefined && chosenOption === undefined) picked = candidates[0]
    if (picked === undefined) return
    removeFromField(state, owner, picked)
    host.cores += picked.cores
    picked.cores = 0
    host.stackedBunshin = picked
    log(state, `${sourceName}：分身スピリットを、バトル中の分身スピリットの上に重ねた。`)
    const record: TimedRecord = {
        content: [
            { type: "bpAs", levels: [1], amount: 20000 },
            { type: "cost", amount: 6 },
            { type: "symbolSet", scope: "all", color: "green", count: 2 },
        ],
        target: { kind: "instance", instanceId: host.instanceId },
        until: "battle",
        ownerPid: owner,
    }
    recordTimed(state, record)
    log(state, `${getCard(host.cardId).name}は、このバトルの間“コスト6/BP20000/[緑][緑]”の分身スピリット1体として扱う。`)
    // 分離は2つの時点：バトル終了時（この予約）と、下の分身がフィールドを離れるとき（leaveField から separateStackedBunshin）
    ctx.resolve({ type: "atBattleEnd", requireSelfEntryActive: false, action: { type: "bunshinSeparate", hostInstanceId: host.instanceId } })
}

// 上に重ねた分身を疲労状態で分離する。コアはQ4775「はい、その通りです。」：リザーブと自分のフィールド
// （スピリット/アルティメット/ネクサス）から持ち主が選んで置ける。placeCores の「どこから取るか持ち主が選ぶ」
// 選択をそのまま使う。個数は1個固定（Q4775はコアの出所だけを定めている）。置けるコアがなければコア0で出る
export function separateStackedBunshin(state: GameState, pid: PlayerId, host: CardInstance): CardInstance | null {
    const stacked = host.stackedBunshin
    if (stacked === undefined) return null
    delete host.stackedBunshin
    const player = state.players[pid]
    stacked.isRested = true // 疲労状態で分離する召喚相当。効果による疲労ではないので入口を通さない（#1641 棚卸し）
    stacked.cores = 0
    player.field.spirits.push(stacked)
    log(state, `${player.name}の分身スピリットは、疲労状態で分離した。`)
    resolveAction(state, pid, stacked, { type: "placeCores", from: ["reserve", "field"], to: "self", count: 1 })
    // 置くコアの選択で中断したときは、置き終わった後の消滅判定は走らない（中断中に取り元が消えてコア0のまま残る）
    if (!state.pendingChoice && wouldDeplete(state, pid, stacked)) destroySpirit(state, pid, stacked.instanceId, "deplete")
    return stacked
}

const bunshinSeparateHandler: ActionHandler<"bunshinSeparate"> = (ctx, action) => {
    const host = findInstanceAnywhere(ctx.state, action.hostInstanceId)
    if (host === undefined) return
    const pid = (["p1", "p2"] as PlayerId[]).find((p) => ctx.state.players[p].field.spirits.includes(host))
    if (pid === undefined) return
    separateStackedBunshin(ctx.state, pid, host)
}

// globalConstraint "ownDestroyedBunshinToHand"。発生源は破壊された分身の持ち主のフィールドにあり、
// Lv・条件（[ソウルコア]が置かれている間など）は entryActive が見る。
// 戻り値は有効な発生源の個体（手札が増えた出来事の原因として運ぶため）。無ければ undefined
export function destroyedBunshinGoesToHand(state: GameState, ownerPid: PlayerId): CardInstance | undefined {
    for (const source of effectSources(state, ownerPid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "ownDestroyedBunshinToHand") continue
            if (!entryActive(state, ownerPid, source, effect, level)) continue
            if (effect.phase !== undefined && state.phase !== effect.phase) continue
            if (effect.turn === "own" && ownerPid !== state.turnPlayer) continue
            if (effect.turn === "opponent" && ownerPid === state.turnPlayer) continue
            noteCoverage(effect, "globalConstraint")
            return source
        }
    }
    return undefined
}

// 自分の分身スピリット1体を表にする（BS33-076。2026-12-14 ユーザー確認）：
// 表にした時点で個体は場を離れてコア（[ソウルコア]含む）はリザーブに戻り、
// スピリットカードなら通常の無償召喚と同じく維持コアを選んで回復状態で召喚され、他種別は破棄する。
// 召喚は公開ゾーン経由（revealApplyOne）の既存経路を使う。表にすること自体が公開なので相手にも見えてよい。
// ただし召喚元はデッキではない（フィールドの分身を表にした）ので summonedFrom:"field" を明示し、
// selfSummonedFrom:"deck"（デッキからオープンして召喚されていたら）が誤って成り立たないようにする
const flipBunshinHandler: ActionHandler<"flipBunshin"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const player = state.players[owner]
    const candidates = targetableSpirits(state, owner, (sp) => sp.bunshinOf !== undefined)
    const pickedId = targetInstanceId
    let picked = pickedId !== undefined ? candidates.find((s) => s.instanceId === pickedId) : undefined
    if (picked === undefined) {
        if (candidates.length === 0) {
            log(state, `${sourceName}：表にできる自分の分身スピリットがいなかった。`)
            return
        }
        if (state.interactiveTargets && candidates.length >= 2) {
            requestChoice(state, owner, `${sourceName}：表にする自分の分身スピリットを選んでください`, candidates.map((s) => s.instanceId), false, action, self)
            return
        }
        picked = candidates[0]!
    }
    const original = picked.bunshinOf!
    const card = getCard(original)
    let soulToReserve = false
    leaveField(state, owner, picked, () => { soulToReserve = true })
    log(state, `${sourceName}：${player.name}は分身スピリットを表にした（${card.name}）。`)
    if (card.type !== "spirit" || !matchesPick(original, action.pick, undefined, ctx.sourceCardId ?? self?.cardId, state, owner, self)) {
        player.trashCards.push(original)
        notifyTrashGained(state, owner, [original])
        log(state, `${sourceName}：${card.name}は条件に合わないため破棄された。`)
        if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [owner])
        return
    }
    // 別の公開が進行中でも公開ゾーンを上書きせず末尾へ積む（revealApplyOne の fromRevealed は末尾から抜く）
    if (state.revealedCards) state.revealedCards.cardIds.push(original)
    else state.revealedCards = { pid: owner, cardIds: [original] }
    ctx.resolve({ type: "revealApplyOne", cardId: original, srcPid: owner, fromRevealed: true, dest: "summon", summonedFrom: "field" })
    if (soulToReserve) resolveOwnSoulCoreToReserveHandItems(state, [owner])
}

const handlers = { bunshin: bunshinHandler, bunshinStack: bunshinStackHandler, bunshinSeparate: bunshinSeparateHandler, flipBunshin: flipBunshinHandler } satisfies Partial<ActionRegistry>

export default handlers
