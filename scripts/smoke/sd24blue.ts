// SD24（青）の期待値テストの共通部品。part1080〜1086 が使う。処理順の表は docs/design/SD24_PLAN_blue.md（ult-plans ワークツリー）
import { assert, getCard } from "./helpers"
import type { GameAction } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

export const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）。scenario の既定デッキと同じ
// 青のバニラスピリット（コスト別）
export const B0 = "BS03-071" // 戦闘獣ブルトップ（コスト0・Lv1 BP1000）
export const B1 = "BS03-072" // 槍兵のジェフリー（コスト1・系統：闘神・Lv1 BP2000）
export const B2 = "BS03-078" // 暴れトロル（コスト2・Lv1 BP3000）
export const B3 = "BS03-081" // 人馬巨兵ダンストン（コスト3・Lv1 は2コア）
export const B4 = "BS03-089" // ディープ・アーノルド（コスト4・Lv1 BP4000）
export const B5 = "BS03-091" // 戦闘獣バン・ファロー（コスト5・Lv1 BP4000）
export const B6 = "BS05-052" // ミスリル・ゴレム（コスト6・Lv1 BP5000）
export const B7 = "BS03-099" // 虎拳士タイガ（コスト7）
// 赤のバニラスピリット（相手役）
export const R0 = "BS01-001" // ゴラドン（コスト0）
export const R3 = "BS01-008" // メタルバーン（コスト3・Lv1 BP3000）
export const R4 = "BS05-005" // ワイアーム（コスト4・Lv1 は2コア BP4000）
export const NEXUS = "BS06-089" // 鎖縛の武舞台（青ネクサス・コスト3）
export const BRAVE3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤ブレイヴ・コスト3・合体条件なし）
export const ARMOR = "BS07-028" // 機人ヴェルンド（白・コスト1・Lv1【装甲：青】）
export const MAGIC_BURST = "BS14-113" // 退魔絶刀角（青マジック・コスト5・バーストを持つ）
export const MAGIC_FLASH_DESTROY = "BS03-120" // フレイムサイクロン（赤マジック・コスト5・フラッシュ：BP5000以下のスピリット1体を破壊）
export const SELF_DESTROY = "BS02-099" // ライフチェイン（緑マジック・コスト5・フラッシュ：自分のスピリット1体を破壊）

// 上から card を並べ、残りはバニラで40枚にしたデッキ（先頭が1枚目）
export const top = (...cards: string[]): string[] => [...cards, ...Array.from({ length: 40 - cards.length }, () => VAN)]

// scenario の手札・トラッシュの欄の表示（名前を文字コード順に並べて「、」で結ぶ）と同じ並べ方
export const nm = (...ids: string[]): string => ids.map((c) => getCard(c).name).sort().join("、") || "なし"

// 選択待ちがあれば、その持ち主として答える。無ければ何もしない（効果が未実装でも例外にしない）
// action は関数でも渡せる（場面の途中で現れた個体の id を、待ちが出たときだけ引くため）
export function ans(t: ScenarioCtx, action: GameAction | (() => GameAction)): void {
    const pc = t.state.pendingChoice
    if (!pc) return
    const a = typeof action === "function" ? action() : action
    if (pc.orderPick && a.type === "resolveChoice" && a.order === undefined) {
        // 順番選択（#1784）は1枚ずつでなく order で1回に全部返す。指した1枚を先頭に、残りは今の順
        const keys = pc.orderPick.keys
        const first = a.instanceId !== undefined && keys.includes(a.instanceId) ? a.instanceId : a.cardIndex !== undefined && keys.includes(String(a.cardIndex)) ? String(a.cardIndex) : undefined
        t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", order: first === undefined ? [...keys] : [first, ...keys.filter((k) => k !== first)] })
        return
    }
    t.act(pc.pid === t.me ? "me" : "opp", a)
}

// 場面の途中で現れた個体（setNexus・召喚など）の instanceId を、カード名で引く（自分の場から）
export function liveId(t: ScenarioCtx, name: string): string {
    const f = t.state.players[t.me].field
    const hit = [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.combinedBraves].find((x) => getCard(x.cardId).name === name)
    if (!hit) throw new Error(`自分の場に「${name}」がいない`)
    return hit.instanceId
}
export const yes: GameAction = { type: "resolveChoice", option: "発動する" }
export const skip: GameAction = { type: "resolveChoice" } // 「できる」を断る（選ばない）

// コア・リザーブ・疲労などの付随する変化は場面の本題でないので、写像から外すときに使う
export const NOISE = /リザーブ|トラッシュのコア/

export function verify(id: string, name: string, type: string, cost: number, color?: string): void {
    const c = getCard(id)
    assert(c.name === name && c.type === type && c.cost === cost && (color === undefined || c.colors.includes(color as never)), `${id}は${name}（${type}・コスト${cost}）`)
}

// 召喚条件「自分のコスト1以上のスピリット1体以上」（008〜010 共通）の場面。ult＝アルティメットの cardId・name＝その名前・cost＝その印刷コスト
export function costSpiritConditionScenes(ult: string, name: string, cost: number): void {
    // 青のコスト1スピリット（青シンボル1つで軽減1）のコア1個も支払いに使って召喚できる。リザーブは、軽減後のコスト−1個＋Lv3 の1個ぶんだけ
    scenario({
        name: `sd24-${ult}-cond-ok`,
        start: { me: { spirits: [{ card: "BS03-072" }], hand: [ult], reserve: cost - 1 } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("槍兵のジェフリー"), count: 1 }] })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`, "自分.槍兵のジェフリー.場所: フィールド → なし", "自分.トラッシュ: なし → 槍兵のジェフリー"],
        // 召喚時効果（009 の相手のデッキのオープンと破棄など）で動く相手のデッキとトラッシュは、この場面（召喚条件）では見ない
        ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ)$`),
    })
    // コスト0のスピリットだけでは召喚できない
    scenario({
        name: `sd24-${ult}-cond-cost0`,
        start: { me: { spirits: [{ card: "BS03-071" }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
    // スピリット0体（ネクサスと自分のアルティメットだけ）では召喚できない
    scenario({
        name: `sd24-${ult}-cond-nospirit`,
        start: { me: { nexuses: [{ card: NEXUS, cores: 0 }], ultimates: [{ card: "SD24-X01" }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
}

// 選択待ちの選択肢の index 番目（0＝先に書かれたほう）で答える。選択肢の文言を決め打ちしないため。待ちが無ければ何もしない
export function pickOption(t: ScenarioCtx, index: number): void {
    const pc = t.state.pendingChoice
    if (!pc) return
    const option = pc.options?.[index]
    if (option === undefined) return
    t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", option })
}
