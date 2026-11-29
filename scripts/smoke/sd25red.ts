// SD25（赤）の期待値テストの共通部品。part1116〜1119 が使う。処理順の表は docs/design/SD25_PLAN_red.md（ult-plans ワークツリー）
import { getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B1, B2, B3, B4, B5, B6, B7, BRAVE3, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes } from "./sd24blue"
import { LOWU, OPP_U, tryAns, redSpiritConditionScenes } from "./sd19red"
import { DINO, FLAME, MYOL, RATA, pick } from "./sd20white"
import { costCard, deckLines, foe, foeName, foeUlt, foeUltName } from "./sd23yellow"

export { B1, B2, B3, B4, B5, B6, B7, BRAVE3, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes, LOWU, OPP_U, tryAns, redSpiritConditionScenes, DINO, FLAME, MYOL, RATA, pick, costCard, deckLines, foe, foeName, foeUlt, foeUltName, scenario }
export type { ScenarioCtx }
export const C001 = "SD25-001"
export const C002 = "SD25-002"
export const C003 = "SD25-003"
export const C004 = "SD25-004"
export const U005 = "SD25-005"
export const M006 = "SD25-006"
export const M007 = "SD25-007"
export const CX01 = "SD25-X01"
export const UX02 = "SD25-X02"
export const RIBBON = "BS01-146" // ドリームリボン（白マジック・コスト4・フラッシュ：相手のスピリット1体を手札に戻す）

export const N001 = "ルクバート・ドラゴン"
export const N002 = "アスケラ・ドラゴン"
export const N003 = "星弓竜カウス・ワイバーン"
export const N004 = "メテオドライアン"
export const N005 = "アルティメット・シュリケラプトル"
export const NX01 = "南斗六星ブレイジング・ドラゴン"
export const NX02 = "アルティメット・サジット・アポロドラゴン"

export const verifySD25 = (): void => {
    verify(C001, "ルクバート・ドラゴン", "spirit", 1, "red")
    verify(C002, "アスケラ・ドラゴン", "spirit", 3, "red")
    verify(C003, "星弓竜カウス・ワイバーン", "spirit", 4, "red")
    verify(C004, "メテオドライアン", "spirit", 5, "blue")
    verify(U005, "アルティメット・シュリケラプトル", "ultimate", 5, "red")
    verify(M006, "フレイムブラスト", "magic", 4, "red")
    verify(M007, "エナジーバースト", "magic", 5, "red")
    verify(CX01, "南斗六星ブレイジング・ドラゴン", "spirit", 8, "red")
    verify(UX02, "アルティメット・サジット・アポロドラゴン", "ultimate", 7, "red")
}
export const verifyParts = (): void => {
    verify(RIBBON, "ドリームリボン", "magic", 4, "white")
    verify(FLAME, "フレイムサイクロン", "magic", 5, "red")
    verify(MYOL, "神機ミョルニール", "spirit", 2, "white")
    verify(DINO, "ディノハウンド", "spirit", 2, "red")
    verify(RATA, "ラタトスカ", "spirit", 1, "white")
    verify(BRAVE3, "剣鎧竜バスター・ドラゴン", "brave", 3, "red")
    verify(B1, "槍兵のジェフリー", "spirit", 1, "blue")
    verify(B3, "人馬巨兵ダンストン", "spirit", 3, "blue")
    verify(B4, "ディープ・アーノルド", "spirit", 4, "blue")
    verify(B5, "戦闘獣バン・ファロー", "spirit", 5, "blue")
    verify(B6, "ミスリル・ゴレム", "spirit", 6, "blue")
    verify(B7, "虎拳士タイガ", "spirit", 7, "blue")
}

// ---- テスト用の偽カード ----
// 系統「星竜」を持つアルティメット（Lv3＝1コアで BP2000）
export const STAR_U = "TEST-STAR-ULT"
CARD_DB.set(STAR_U, { ...getCard(OPP_U), cardId: STAR_U, name: "星竜のU", family: ["星竜"], cost: 2, levels: [{ level: 3, cores: 1, bp: 2000 }], effects: [] } as never)
// 系統「星竜」を持つバニラ（Lv1 BP1000）。相手役
export const STAR_FOE = "TEST-STAR-FOE"
CARD_DB.set(STAR_FOE, { ...getCard(VAN), cardId: STAR_FOE, name: "敵星竜", family: ["星竜"], effects: [] } as never)
// 軽減シンボルが赤・白の1つずつのスピリット（コスト3）
export const RW = "TEST-RW"
CARD_DB.set(RW, { ...getCard(VAN), cardId: RW, name: "赤白軽減役", colors: ["white"], cost: 3, reduction: ["red", "white"], effects: [] } as never)
// 赤/白のアルティメット（コスト6・軽減：赤白赤白）。召喚条件は赤スピリット1体以上
export const RWU = "TEST-RW-ULT"
CARD_DB.set(RWU, { ...getCard(U005), cardId: RWU, name: "赤白のU", colors: ["red", "white"], cost: 6, reduction: ["red", "white", "red", "white"], effects: [] } as never)

export const tired = (side: "自分" | "相手", name: string): string => `${side}.${name}.疲労: false → true`
export const gone = (side: "自分" | "相手", name: string, where = "フィールド"): string => `${side}.${name}.場所: ${where} → なし`
// 召喚した個体の付随（疲労・コア・Lv・BP）とリザーブは本題でないので外す。トラッシュのコア（支払った数）は見る
export const summoned = (name: string, extra = ""): RegExp => new RegExp(`リザーブ|^自分\\.${name}\\.(疲労|コア|Lv|BP)$${extra ? "|" + extra : ""}`)
// 手札から召喚した場面の期待値。paid は トラッシュのコア の増え方（支払ったコアの数）
export const summonLines = (id: string, paid: number, where = "フィールド", handBefore: string[] = [id], handAfter: string[] = []): string[] => [
    `自分.手札: ${nm(...handBefore)} → ${nm(...handAfter)}`,
    `自分.${getCard(id).name}.場所: なし → ${where}`,
    ...(paid > 0 ? [`自分.トラッシュのコア: 0 → ${paid}`] : []),
]
// 効果の解決順を選ぶ待ちで、keyword を含む選択肢があればそれ（無ければ先頭）で答える。待ちが無ければ何もしない
export function orderFirst(t: ScenarioCtx, keyword: string): void {
    const pc = t.state.pendingChoice
    if (!pc || !pc.options) return
    const option = pc.options.find((o) => o.includes(keyword)) ?? pc.options[0]
    if (option === undefined) return
    t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", option })
}
export const PAY = { type: "resolveChoice" as const, option: "支払う" }
// アルティメットにも合体できるブレイヴ（偽。BRAVE3 は合体条件が無くスピリットにしか合体できないので、005-2 の「合体アルティメットのブレイヴ」に使う）
export const ULT_BRAVE = "TEST-ULT-BRAVE"
CARD_DB.set(ULT_BRAVE, { ...getCard(BRAVE3), cardId: ULT_BRAVE, name: "アルティメット合体役", braveCondition: { kind: ["spirit", "ultimate"] } } as never)
