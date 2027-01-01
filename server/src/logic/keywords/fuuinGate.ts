// 《封印》の共通手順と禁止判定（docs/design/KOURIN.md §6。F33・F5）。
// 【封印】（moveSoulCore to:"life"）も【煌封印】（《煌臨》でトラッシュに置くかわりに
// ライフに置く。Q992「効果名に「封印」を含む効果は《封印》としても扱います」）も、
// [ソウルコア]をライフへ移す所は applyFuuin 1つを通る。
// 「ゲーム中、相手は《封印》できない」（BS40-XX02）はプレイヤーへの記録
// noFuuinForPid で持ち、入口の fuuinDenial 1か所で見る。今ライフにある
// [ソウルコア]はそのまま（Q6462）。
import type { CardInstance, CardType, EffectAction, GameState, PlayerId } from "../../type"
import { timedPlayerRules } from "../../../../shared/rules/constraints"
import { coreRemovalAllowed } from "../../../../shared/rules/coreGate"
import { findBattler, log } from "../GameState"
import { checkNexusDeplete, destroySpirit } from "../removal"
import { wouldDeplete } from "../soulCore"
import { moveSoulCoreWithTrigger } from "../soulCorePlaced"
import { checkExhaustOnCoreChange } from "../state/exhaust"
import { resolveAction } from "../EffectModules"
import { tryReplaceOwnLifeGain } from "../replaceOwnLifeGain"

// このプレイヤーが《封印》できない理由。できるなら null。
// 置くかどうかを聞く前に呼ぶ（禁止されていたら聞かずに理由をログに出して置かない）
export function fuuinDenial(state: GameState, pid: PlayerId): string | null {
    if (timedPlayerRules(state, pid).some((r) => r.type === "noFuuinForPid")) {
        return "《封印》できないため、[ソウルコア]をライフに置かなかった"
    }
    const player = state.players[pid]
    if (player.soulCore?.zone === "instance") {
        const fromInst = findBattler(player, player.soulCore.instanceId)
        if (
            fromInst !== undefined &&
            coreRemovalAllowed(state, {
                ownerPid: pid,
                target: fromInst,
                amount: 1,
                cause: "effect",
                actorPid: pid,
                soulMode: "soulOnly",
            }) < 1
        ) {
            return "コアを取り除けないため、[ソウルコア]をライフに置かなかった"
        }
    }
    return null
}

// [ソウルコア]をライフへ移し、元の個体の消滅を通し、「《封印》したとき」を起こす。
// subject は封印した個体（主体。無ければ出来事は起こさない）。
// resolve は fuuinActivated を積むための解決入口（呼び出し側の ctx.resolve 等）
export function applyFuuin(
    state: GameState,
    owner: PlayerId,
    subject: CardInstance | null,
    sourceName: string,
    resolve: (action: EffectAction) => void,
    cause?: { srcType?: CardType; srcInstanceId?: string },
    // 【煌封印】で重ねる先自身から払うとき：消滅判定は重ねた後のカードで見るので、
    // ここでは元の個体を消滅させない（通常の《煌臨》のトラッシュ払いと同じ）
    keepInstanceId?: string,
    lifeGainReplaceDeclinedIds?: readonly string[],
): boolean {
    const denial = fuuinDenial(state, owner)
    if (denial !== null) {
        log(state, `${sourceName}：${denial}。`)
        return false
    }
    const player = state.players[owner]
    const soul = player.soulCore
    if (soul !== null && soul.zone !== "life") {
        const rep = tryReplaceOwnLifeGain(state, owner, {
            source: { actorPid: owner, inst: subject, srcType: cause?.srcType },
            ...(lifeGainReplaceDeclinedIds !== undefined ? { declinedIds: lifeGainReplaceDeclinedIds } : {}),
            makeDeclineAction: (nextDeclinedIds) => ({
                type: "completeLifeGainInternal",
                kind: "fuuin",
                lifePid: owner,
                subjectInstanceId: subject ? subject.instanceId : null,
                sourceName,
                srcType: cause?.srcType ?? null,
                srcInstanceId: cause?.srcInstanceId ?? null,
                keepInstanceId: keepInstanceId ?? null,
                lifeGainReplaceDeclinedIds: nextDeclinedIds,
            }),
            runReplacement: (repAction, repSource) => resolveAction(state, owner, repSource, repAction),
        })
        if (rep !== "notReplaced") return false
    }
    const fromInst =
        soul !== null && soul.zone === "instance"
            ? (findBattler(player, soul.instanceId) ?? player.field.nexuses.find((n) => n.instanceId === soul.instanceId))
            : undefined
    const moved = moveSoulCoreWithTrigger(state, owner, { zone: "life" }, {
        by: "effect",
        effectPid: owner,
        ...(cause?.srcType !== undefined ? { effectType: cause.srcType } : {}),
        ...(cause?.srcInstanceId !== undefined ? { effectInstanceId: cause.srcInstanceId } : {}),
    })
    log(state, `${sourceName}：[ソウルコア]をライフに置いた。`)
    // 元の個体の消滅（【封印】の出来事は、移す→元の個体の消滅→そのあと。#1503）
    if (fromInst && fromInst.instanceId !== keepInstanceId) {
        checkExhaustOnCoreChange(state, owner, fromInst, { viaEffect: true, isRemoval: true })
        if (findBattler(player, fromInst.instanceId) && wouldDeplete(state, owner, fromInst)) {
            destroySpirit(state, owner, fromInst.instanceId, "deplete")
        } else {
            checkNexusDeplete(state, owner, fromInst, owner)
        }
    }
    if (moved && subject) resolve({ type: "fuuinActivated", source: structuredClone(subject) })
    return moved
}

// 【謎封印】（SD47-002）：自分のリザーブの[ソウルコア]と自分のライフのコア1個を入れ替える。
// 《封印》として扱うため fuuinDenial と fuuinActivated を通し（Q17030）、
// ライフ増減の誘発・バーストを起こさない同時交換として行う（Q17031）
export function applyNazoFuuin(
    state: GameState,
    owner: PlayerId,
    subject: CardInstance | null,
    sourceName: string,
    resolve: (action: EffectAction) => void,
    cause?: { srcType?: CardType; srcInstanceId?: string },
): boolean {
    const denial = fuuinDenial(state, owner)
    if (denial !== null) {
        log(state, `${sourceName}：${denial}。`)
        return false
    }
    const player = state.players[owner]
    if (player.soulCore === null || player.soulCore.zone !== "reserve" || player.life < 1) {
        log(state, `${sourceName}：リザーブの[ソウルコア]と入れ替えられるライフのコアがなかった。`)
        return false
    }
    player.life -= 1
    player.reserve += 1
    const moved = moveSoulCoreWithTrigger(state, owner, { zone: "life" }, {
        by: "effect",
        effectPid: owner,
        ...(cause?.srcType !== undefined ? { effectType: cause.srcType } : {}),
        ...(cause?.srcInstanceId !== undefined ? { effectInstanceId: cause.srcInstanceId } : {}),
    })
    log(state, `${sourceName}：自分のリザーブの[ソウルコア]と自分のライフのコア1個を入れ替えた。`)
    if (moved && subject) resolve({ type: "fuuinActivated", source: structuredClone(subject) })
    return moved
}
