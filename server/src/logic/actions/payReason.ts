// 「〜することで〜する」を発揮できなかったときの理由の文言
import type { EffectAction } from "../../type"
import { summonZones } from "../summon"

// 成立しなかった cost／then の種類ごとの理由（不発ログ用。表に無い type は汎用文）。revive.ts・burst.ts からも使う
export const UNPAYABLE_REASONS: Partial<Record<EffectAction["type"], string>> = {
    toTegamoto: "手札に手元へ置けるカードがない",
    lineUp: "並べられる回復状態のスピリットが足りない",
    draw: "ドローできるデッキの枚数がない",
    discard: "破棄できるカードが足りない",
    setBurstFromHand: "手札にセットできるバーストがない",
    resetSelfBurst: "コストを支払えない",
    peekOpponentHand: "相手の手札がない",
    peekOpponentBurst: "相手がバーストをセットしていない",
    timedEffect: "指定できるスピリットがいない",
    destroy: "破壊するスピリットがいない",
    simultaneous: "破壊するスピリットがいない",
    moveSoulCore: "移せる[ソウルコア]がない",
    swapLifeSoulCoreWithSelfCore: "ライフの[ソウルコア]と入れ替えられるコアがない",
    discardUnder: "このスピリットの下のカードが足りない",
    moveKourinOrigin: "このスピリットの煌臨元カードが足りない",
    excludeDeckAndTrash: "デッキの枚数が足りない",
    destroyBlockerAfterBattle: "破壊できるブロックしたスピリットがいない",
    return: "デッキに戻すカードがない",
    returnToBurst: "バーストとしてセットできない",
    removeCores: "移せるコアが足りない",
    moveCoresFromSpirit: "コアを移動できる相手のスピリットがいない",
    placeCores: "置けるコアが足りない",
    refresh: "回復させる対象がいない",
    refreshGrandwalkers: "回復させる創界神ネクサスがない",
    heavyExhaust: "重疲労させる対象がいない",
    summon: "バーストのカードを召喚できない",
    lifeCrush: "相手のライフを減らせない",
    treatAsUnblocked: "ブロックしたスピリットがいない",
    skipBpCompare: "バトル中ではない",
    skipDrawStep: "ドローをやめられない",
    renjin: "【連刃】を発揮できるアタック中ではない",
    directAttack: "指定アタックできる相手がいない",
    destroyBrave: "破壊できる合体中のブレイヴがない",
    removeOneOfAnyType: "破壊できる相手のブレイヴがいない",
    skipHostUTrigger: "待機中のUトリガーがない",
    repeatBurstEffect: "もう1度発揮できるバースト効果がない",
    revealOpen: "デッキにオープンできるカードがない",
    peekOwnDeckTop: "デッキに見るカードがない",
    openBothSummon: "お互いのデッキにオープンできるカードがない",
    magicFreeUseFromHandOrTegamoto: "コストを支払わずに使用できるマジックカードがない",
    magicFreeUseFromTrash: "トラッシュにコストを支払わずに使用できるマジックカードがない",
    useMagicFromHand: "コストを支払って使用できる手札のマジックカードがない",
    kourinByEffect: "《煌臨》できるカード・対象がいない",
    useAccel: "発揮できる【アクセル】がない",
    useChangeFree: "使用できる【チェンジ】がない",
    negateOneSymbol: "シンボルを持つ相手のスピリット/創界神ネクサスがいない",
}

export function destroyUnpayableReason(a: Extract<EffectAction, { type: "destroy" }>): string {
    if (a.target === "self") return "このスピリットがフィールドにいない"
    return a.nexus === "only" ? "破壊するネクサスがない" : "破壊するスピリットがいない"
}

export function summonUnpayableReason(action: Extract<EffectAction, { type: "summon"; from: "hand" }>): string {
    const zones = summonZones(action).map((z) => (z === "hand" ? "手札" : z === "tegamoto" ? "手元" : "トラッシュ")).join("/")
    return `${zones}に召喚できるカードがない`
}

export function costReasonOf(action: EffectAction): string {
    if (action.type === "moveCards") return moveCardsUnpayableReason(action)
    if (action.type === "destroy") return destroyUnpayableReason(action)
    if (action.type === "return" && action.to === "hand") return "手札に戻すスピリットがいない"
    if (action.type === "summon" && action.from === "hand") return summonUnpayableReason(action)
    return UNPAYABLE_REASONS[action.type]!
}

// 旧 type ごとの理由の文言を、どこから・どこへで引き継ぐ
export function moveCardsUnpayableReason(a: Extract<EffectAction, { type: "moveCards" }>): string {
    const zone = a.from === "hand" ? "手札" : a.from === "trash" ? "トラッシュ" : a.from === "deck" ? "デッキ" : a.from === "tegamoto" || a.from === "tegamotoFaceDown" ? "手元" : "オープンしたカード"
    if (a.dest === "trash") return `${zone}に破棄できるカードがない`
    if (a.dest === "summon") return `${zone}に召喚できるカードがない`
    if (a.dest === "hand") return `${zone}に回収できるカードがない`
    if (a.dest === "deckTop" || a.dest === "deckBottom") return `${zone}にデッキへ戻せるカードがない`
    if (a.dest === "fieldMagic" || a.dest === "kimeraCards") return `${zone}にフィールドへ置けるカードがない`
    if (a.dest === "tegamotoFaceDown") return `${zone}に裏向きで手元へ置けるカードがない`
    return `${zone}に動かせるカードがない`
}

export const unpayableLine = (sourceName: string, reason: string): string => `${sourceName}：${reason}ため発動しなかった。`
