// ネクサスの種類（普通・創界神）が共通して持つ決まり。カードの効果ではなくルールなので、効果を無効にされても変わらない（Q632）。
// 種類を足すときはここに1行足す。カードの effects や個別の処理には書かない
import type { CardInstance, EffectAction, NexusKind } from "../../server/src/type"
import type { BoardPlayer } from "../board"
import { card } from "../cardDb"
import { normalCoresOn } from "./coreGate"

export interface NexusKindRules {
    // 場の置き場。「ネクサス」を対象にする効果・【強襲】・コアの支払いは field.nexuses だけを見るので、
    // 別の置き場にあるカードには何も書かなくても届かない（Q599・Q602・Q607）
    zone: "nexuses" | "grandwalkers"
    // 配置のときとメインステップにコアを置け、上のコアを移動・支払いに使え、「コア」を置く効果で置ける（Q605・Q607・Q630）
    coresMovable: boolean
    // 「ネクサス」「ネクサスのLv1コスト」と書いた効果を受ける（受けない種類は、いつでもコアを置かずに配置できる。Q599・Q601・Q606）
    takesNexusEffects: boolean
    // フィールドを離れるときの上のコアの行き先（Q629）
    coresOnLeave: "reserve" | "void"
}

const RULES: Record<NexusKind, NexusKindRules> = {
    normal: { zone: "nexuses", coresMovable: true, takesNexusEffects: true, coresOnLeave: "reserve" },
    grandwalker: { zone: "grandwalkers", coresMovable: false, takesNexusEffects: false, coresOnLeave: "void" },
}

// ネクサス以外（種類の欄が無い）には、種類による制限が無い
export function nexusKindRules(cardId: string): NexusKindRules {
    return RULES[card(cardId).nexusKind ?? "normal"]
}

type NexusZones<T> = { field: { nexuses: T[]; grandwalkers: T[] } }

// 「自分のネクサスが3つ以上」「自分の白のネクサスがいる間」のように、数える・いる・あるで参照するときのネクサス（Q618・Q635）。
// 効果の対象を選ぶときは使わない（創界神ネクサスは「ネクサス」を対象にした効果を受けない）
export function referencedNexuses<T = CardInstance>(player: NexusZones<T>): T[] {
    return player.field.grandwalkers.length === 0 ? player.field.nexuses : [...player.field.nexuses, ...player.field.grandwalkers]
}

// 場にいるネクサスの個体すべて。効果の発生源を回すとき・instanceId で個体を探すときに使う。
// 数えるときは referencedNexuses、対象を選ぶときは field.nexuses
export function nexusInstances<T = CardInstance>(player: NexusZones<T>): T[] {
    return referencedNexuses(player)
}

// 【神技：N】でボイドに置く数。printed は印刷された N。N を変える効果（BS44-075・BS45-090・BS46-X08）はここで足す
export function grandwalkerSkillCost(printed: number): number {
    return printed
}

// 支払いに「このネクサスのコアN個をボイドに置く」を含む効果の、印刷された N。【神技】でなければ null
export function printedSkillCount(action: EffectAction): number | null {
    if (action.type === "pay") return printedSkillCount(action.cost)
    if (action.type === "grandwalkerCores") return action.count
    if (action.type !== "sequence") return null
    return action.actions.map(printedSkillCount).find((n) => n !== null) ?? null
}

// [ソウルコア]はボイドに置けないので数えない（Q22727）
export function canPayGrandwalkerSkill(player: BoardPlayer, self: CardInstance, printed: number): boolean {
    return player.field.grandwalkers.some((gw) => gw.instanceId === self.instanceId) && normalCoresOn(player, self) >= grandwalkerSkillCost(printed)
}
