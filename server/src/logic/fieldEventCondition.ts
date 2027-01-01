// 盤面の出来事（kind:"fieldEvent"）の条件判定。fieldEventTriggers.ts から切り出した（#1523 PR2）。
// 末尾の網羅検査で、型に軸を足して判定を書き忘れると型検査が落ちる
import { matchingGrandwalkers, referencedNexuses } from "../../../shared/rules/grandwalker"
import type { CardInstance, CardType, Color, EffectDef, GameState, PlayerId, WhileCombined } from "../type"
import { battleBlockerIds } from "../type"
import { getCard, opponentOf } from "./GameState"
import { unknownCondition } from "../../../shared/unknownCondition"
import {
    braveBothSlotsMet,
    countSpiritsWeighted,
    hostsForWhileCombined,
    instHasColor,
    isAttacking,
    isMagicCard,
    matchesFamilyFilter,
    ownCoresTotal,
    ownFieldNameIncludes,
} from "../../../shared/rules"
import { selfHasSoulCore, soulCoreInZone } from "../../../shared/rules/soulCore"

// 出来事の事実のうち条件判定が読むもの。渡されない出来事では undefined＝その事実は無い。
// 欄自体は必須にして、呼び出し側が渡し忘れたら型検査で止める
export interface FieldEventConditionCtx {
    burstColors: Color[] | undefined // 発動したバーストのカードの色
    burstActivatedVia: "kido" | undefined // バーストの発動経路
    burstActivatedByType: CardType | undefined // バーストを発揮した個体の種別
    burstCost: number | undefined // 発動したバーストのカードのコスト
    lifeReduced: number | undefined // その出来事で減ったライフの数
    whileCombined: WhileCombined | undefined // 異魔神ブレイヴの左右どちらの合体先を見るか（BS35-071-2）
}

// inst＝発生源（合体中のブレイヴのこともある）
export function fieldEventConditionMet(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    cond: NonNullable<Extract<EffectDef, { kind: "fieldEvent"}>["condition"]>,
    ctx: FieldEventConditionCtx,
): boolean {
    const player = state.players[pid]
    if (cond === "selfInBattle") {
        const selfHosts = inst.braveCombined === true ? hostsForWhileCombined(player, inst, ctx.whileCombined) : [inst]
        return state.battle != null && selfHosts.some((h) => isAttacking(state, h.instanceId) || battleBlockerIds(state.battle!).includes(h.instanceId))
    } else if (cond === "selfIsAttacking") {
        // キノコノコ：発生源自身が現在のバトルのアタッカーであるときのみ
        // 合体中のブレイヴが発生源なら、アタッカーはホスト（異魔神ブレイヴは whileCombined の側だけを見る）
        const selfAttackers = inst.braveCombined === true ? hostsForWhileCombined(player, inst, ctx.whileCombined) : [inst]
        return selfAttackers.some((h) => isAttacking(state, h.instanceId))
    } else if ("attacksThisTurnAtLeast" in cond) {
        return state.attacksThisTurn >= cond.attacksThisTurnAtLeast
    } else if ("firstAttackOfTurn" in cond) {
        // 神鳴る霊峰Lv2：そのターンの最初のアタックのときのみ（triggered.conditionの同名軸と同じ判定）
        return state.attacksThisTurn === 1
    } else if ("ownColorTotalAtLeast" in cond) {
        // 花の子リップ：発生源の持ち主のスピリット+ネクサス合計が指定色でcount以上
        const { color, count} = cond.ownColorTotalAtLeast
        const sources = [...player.field.spirits,...referencedNexuses(player)]
        return sources.filter((s) => instHasColor(s, color)).length >= count
    } else if ("ownFamilyCountAtLeast" in cond) {
        // 魔力満ちる泉：発生源の持ち主のフィールドに指定系統のスピリットがcount体以上
        const { family, count} = cond.ownFamilyCountAtLeast
        const total = countSpiritsWeighted(
            state,
            pid,
            pid,
            (s) => matchesFamilyFilter(state, pid, s, family),
            getCard(inst.cardId).type,
        )
        return total >= count
    } else if ("ownHandAtLeast" in cond) {
        return player.hand.length >= cond.ownHandAtLeast
    } else if ("ownFieldHasColorNexus" in cond) {
        // 修理屋バラン・バラン：発生源の持ち主のフィールドに指定色のネクサスがある
        return referencedNexuses(player).some((n) => instHasColor(n, cond.ownFieldHasColorNexus))
    } else if ("allOwnNexusesHaveColor" in cond) {
        // BS53-TX02（紫の世界）：自分のネクサスすべてがこの色（創界神ネクサスも含む。6色ネクサスも可。Q23121）
        return referencedNexuses(player).every((n) => instHasColor(n, cond.allOwnNexusesHaveColor))
    } else if ("ownFieldNameIncludes" in cond) {
        return ownFieldNameIncludes(state, pid, cond.ownFieldNameIncludes)
    } else if ("grandwalkers" in cond) {
        const host = inst.braveCombined === true ? (hostsForWhileCombined(player, inst, ctx.whileCombined)[0] ?? inst) : inst
        return matchingGrandwalkers(state, pid, cond.grandwalkers, host).length > 0
    } else if ("lastMilledHasEx" in cond) {
        // ownChimeiMilled 限定（state.lastDeckMill を見る。#1532 C-6 で型を triggered 側から移した）
        return (state.lastDeckMill?.cardIds?? []).some((id) => getCard(id).symbolEx === true)
    } else if ("lastMilledHasMagic" in cond) {
        // PX10 導魔神姫ジェラルディー：破棄されたカードにマジックが含まれるときのみ（state.lastDeckMill）
        return (state.lastDeckMill?.cardIds?? []).some((id) => isMagicCard(getCard(id), "trash", state, state.lastDeckMill?.pid))
    } else if ("lastMilledHasSpirit" in cond) {
        // BS35-080 城壁都市ウォールシープス：破棄されたカードにスピリットカードが含まれるときのみ（state.lastDeckMill）
        return (state.lastDeckMill?.cardIds?? []).some((id) => getCard(id).type === "spirit")
    } else if ("lastMilledHasUltimate" in cond) {
        // BS25-054：破棄されたカードにアルティメットカードが含まれるときのみ（state.lastDeckMill）
        return (state.lastDeckMill?.cardIds?? []).some((id) => getCard(id).type === "ultimate")
    } else if ("lastFunsaiHasSpirit" in cond) {
        // BS11-042 海賊ラッコルセア：直前ので破棄したカードの中にスピリットカードがあったときのみ
        // （triggered.conditionの同名軸と同じ判定。GameState.lastFunsai）
        return (state.lastFunsai?.spirits?? 0) > 0
    } else if ("lastFunsaiHasCostAtLeast4" in cond) {
        // BS15共通器：BS15-053コジロンド・ゴレムLv2-3「コスト4以上のカードを破棄したとき」
        return (state.lastFunsai?.costAtLeast4?? 0) > 0
    } else if ("lastFunsaiHasBurst" in cond) {
        return (state.lastFunsai?.bursts?? 0) > 0
    } else if ("burstSummonedSpirit" in cond) {
        return state.lastBurstActivated?.summoned === true
    } else if ("burstEvent" in cond) {
        const last = state.lastBurstActivated
        const wanted = cond.burstEvent
        return last !== undefined && getCard(last.cardId).effects.some((e) => e.kind === "burst" && e.event === wanted)
    } else if ("burstIsSBurst" in cond) {
        const last = state.lastBurstActivated
        return last !== undefined && getCard(last.cardId).effects.some((e) => e.kind === "burst" && e.sBurst === true)
    } else if ("opponentHandAtLeastOwnHand" in cond) {
        // BS13-042ナイト・ゴーンLv2：相手の手札枚数が自分の手札枚数以上のときのみ
        return state.players[opponentOf(pid)].hand.length >= player.hand.length
    } else if ("opponentMagicUsedAtLeast" in cond) {
        // BS13-071巨人港Lv2：このターンに相手がマジックの効果を使用した回数がこれ以上のときのみ
        // （state.magicUsedThisTurnはresolveMagicの解決前に加算済み＝この誘発の時点で最新値）
        return (state.magicUsedThisTurn[opponentOf(pid)]?? 0) >= cond.opponentMagicUsedAtLeast
    } else if ("burstColor" in cond) {
        // event: "ownBurstActivated"／"opponentBurstActivated" 限定：発動したバーストがその色のカードだったときのみ（BS33-002-2）
        return (ctx.burstColors?? []).includes(cond.burstColor)
    } else if ("burstActivatedVia" in cond) {
        // event: "ownBurstActivated" 限定：指定経路（起導）かつ発揮個体の種別が一致したときのみ（BS34-065-1）
        if (ctx.burstActivatedVia !== cond.burstActivatedVia) return false
        if (cond.sourceType !== undefined && ctx.burstActivatedByType !== cond.sourceType) return false
        return true
    } else if ("burstCostAtMost" in cond) {
        // event: "ownBurstActivated" 限定：発動したバーストのカードのコストがこれ以下のときのみ
        // （SD06-007英雄龍ロード・ドラゴン：「発動したカードがコスト5以下のとき」）
        return ctx.burstCost !== undefined && ctx.burstCost <= cond.burstCostAtMost
    } else if ("ownBurstSet" in cond) {
        // BS14-X04氷の覇王ミブロック・バラガン：「自分のバーストをセットしていないとき」
        // （triggered.conditionの同名軸と同じ判定。falseなら未セットの間だけ発火）
        return player.burstSet === cond.ownBurstSet
    } else if ("lifeReducedAtLeast" in cond) {
        return (ctx.lifeReduced?? 0) >= cond.lifeReducedAtLeast
    } else if ("selfHasSoulCore" in cond) {
        // BS31-CP01-1：発生源自身に[ソウルコア]が置かれている間だけ。集める時点で判定する
        return selfHasSoulCore(state, inst)
    } else if ("soulCoreIn" in cond) {
        return soulCoreInZone(state, pid, cond.soulCoreIn)
    } else if ("selfLinedUp" in cond) {
        // N9（BSC23-032-2）：発生源自身がマイユニットで並べられている間だけ
        return inst.linedUpUntilAttackEnd === true
    } else if ("ownCoresTotalAtLeast" in cond) {
        return ownCoresTotal(state, pid) >= cond.ownCoresTotalAtLeast
    } else if ("braveBothSlots" in cond) {
        return braveBothSlotsMet(state, pid, inst, cond.braveBothSlots)
    }
    const _exhaustive: never = cond
    return unknownCondition("fieldEvent", _exhaustive)
}
