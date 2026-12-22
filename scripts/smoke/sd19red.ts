// SD19（赤）の期待値テストの共通部品。part1088〜1093 が使う。処理順の表は docs/design/SD19_PLAN_red.md（ult-plans ワークツリー）
import { act, getCard } from "./helpers"
import type { GameAction } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B3, B4, B5, B6, NOISE, VAN, nm, verify } from "./sd24blue"

export { VAN, B3, B4, B5, B6 }
// 赤のバニラスピリット（相手役・BP は cores で決める）
export const AIBAAN = "BS01-005" // アイバーン（コスト2・Lv1 BP2000）
export const R3 = "BS01-008" // メタルバーン（コスト3・Lv1 BP3000）
export const R4 = "BS05-005" // ワイアーム（コスト4・2コアで BP4000・3コアで6000・5コアで8000）
export const MEGA = "BS05-006" // 城塞龍メガロン（コスト5・1コアで BP5000・3コアで8000）
export const ESPA = "BS06-008" // 刀剣魚エスパーダ（コスト4・1コアで BP4000・3コアで7000）
export const TORN = "BS10-009" // トルネードラ（コスト6・3コアで BP9000）
// 白
export const RATA = "BS03-037" // ラタトスカ（白・コスト1・Lv1 BP1000・Lv1･Lv2【装甲：赤】）
export const WGUN = "BS01-074" // バーサーカー・ガン（白・コスト1・バニラ）
export const MYOL = "BS02-039" // 神機ミョルニール（白・コスト2・軽減：白白・Lv1 は2コア）
// SD19
export const C002 = "SD19-002"
export const C003 = "SD19-003"
export const C004 = "SD19-004"
export const C005 = "SD19-005"
export const C006 = "SD19-006"
export const C007 = "SD19-007"
export const U008 = "SD19-008"
export const U009 = "SD19-009"
export const U010 = "SD19-010"
export const N011 = "SD19-011"
export const N012 = "SD19-012"
export const M013 = "SD19-013"
export const M014 = "SD19-014"
export const M015 = "SD19-015"
export const M016 = "SD19-016"
export const UX01 = "SD19-X01"

// 相手のアルティメット役（SD19-008 は Lv3＝1コアで BP6000・Uトリガーなし）。名前は「アルティメット・ゴラドン」
export const OPP_U = U008
// BP の低いアルティメット（「アルティメットは破壊の対象にならない」を、BP 条件を満たす形で確かめる用）
export const LOWU = "TEST-LOW-ULT"
CARD_DB.set(LOWU, { ...getCard(U008), cardId: LOWU, name: "低BPのU", cost: 2, levels: [{ level: 3, cores: 1, bp: 2000 }], effects: [] } as never)

export const verifySD19 = (): void => {
    verify(C002, "ムゲンドラ", "spirit", 1, "red")
    verify(C003, "ルーキー・リューマン", "spirit", 2, "red")
    verify(C004, "バズ・リューマン", "spirit", 2, "red")
    verify(C005, "エッジ・ウルフ", "spirit", 3, "red")
    verify(C006, "ドラゴナイト", "spirit", 4, "red")
    verify(C007, "アイゼンドラゴン", "spirit", 5, "red")
    verify(U008, "アルティメット・ゴラドン", "ultimate", 4, "red")
    verify(U009, "ドラグノ究極兵", "ultimate", 5, "red")
    verify(U010, "アルティメット・マ・グー", "ultimate", 6, "red")
    verify(UX01, "アルティメット・ジークフリード", "ultimate", 6, "red")
    verify(N011, "狩る者の集落", "nexus", 3, "red")
    verify(N012, "赤き黎明の空", "nexus", 4, "red")
    verify(M013, "ネオ・ダブルドロー", "magic", 4, "red")
    verify(M014, "ブレイジングバースト", "magic", 4, "red")
    verify(M015, "フレイムスパーク", "magic", 5, "red")
    verify(M016, "ネオ・フレイムテンペスト", "magic", 7, "red")
}

// 召喚条件「自分の赤スピリット1体以上」（008〜010・X01 共通）。ult＝cardId・name＝名前・cost＝印刷コスト
// 召喚時効果（010 の破壊）で動く盤面は、この場面では見ない（相手の場は空）
export function redSpiritConditionScenes(ult: string, name: string, cost: number): void {
    // 赤のコスト1スピリット（赤シンボル1つで軽減1）のコア1個も支払いに使って召喚できる。リザーブは、軽減後のコスト＋Lv3 の1個ぶん
    scenario({
        name: `sd19-${ult}-cond-ok`,
        start: { me: { spirits: [{ card: VAN }], hand: [ult], reserve: cost - 1 } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("ロクケラトプス"), count: 1 }] })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`, "自分.ロクケラトプス.場所: フィールド → なし", "自分.トラッシュ: なし → ロクケラトプス"],
        ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ)$`),
    })
    // 赤スピリット0体（白スピリットだけ）では召喚できない
    scenario({
        name: `sd19-${ult}-cond-white`,
        start: { me: { spirits: [{ card: WGUN }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
    // 赤のネクサスと自分のアルティメットだけでは満たさない
    scenario({
        name: `sd19-${ult}-cond-nexus`,
        start: { me: { nexuses: [{ card: N011, cores: 0 }], ultimates: [{ card: OPP_U }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
}

type Side = "me" | "opp"
export interface UTrig {
    ult: string
    name: string
    hitCost: number // この印刷コストの札を置けばヒット（コスト＜アルティメットの今のコスト）
    cores: number // Uトリガーを行うレベル（コア数）
    // 動かない場面の既定：Uトリガーを行わないレベル（コア数）。無ければ作らない
    noTriggerCores?: number
    suffix?: string // 同じアルティメットを別のレベルで流すときの場面名の区別
}
const costCard = (c: number): string => ({ 3: B3, 4: B4, 5: B5, 6: B6 })[c as 3 | 4 | 5 | 6]

// 「Uトリガーがヒットしたとき、相手のスピリットは可能ならブロックする。ブロックされたら相手のライフのコア1個をリザーブへ」（008・009・010・X01 共通）
// 010・X01 は文面が「相手は」で「ただし、アルティメットはブロックしなくてもよい」。結果は同じ
export function uTriggerScenes(o: UTrig): void {
    const { ult, name, cores } = o
    const hitCard = costCard(o.hitCost)
    const missCard = costCard(o.hitCost + 1)
    const atk = (t: ScenarioCtx): void => {
        t.act("me", { type: "attack", instanceId: t.id(name) })
    }
    const base = (opp: Record<string, unknown>) => ({ phase: "attack" as const, me: { ultimates: [{ card: ult, cores }] }, opp })
    const tired = `自分.${name}.疲労: false → true`
    const deckLines = (card: string, extra: string[] = []) => ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(card, ...extra)}`]

    // 動く：ヒット。相手のスピリット1体が必ずブロックし、ライフのコア1個がリザーブへ
    scenario({
        name: `sd19-${ult}${o.suffix ?? ""}-hit`,
        start: base({ deck: [hitCard, ...Array.from({ length: 39 }, () => VAN)], spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.actRejected("opp", { type: "takeLife" })
            t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
            t.closeFlash()
        },
        expect: [tired, ...deckLines(hitCard, [VAN]), "相手.ブロッカー.場所: フィールド → なし", "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 12"],
        ignore: /トラッシュのコア/,
    })
    // 動く：【装甲：赤】のスピリットでも義務を負う
    scenario({
        name: `sd19-${ult}${o.suffix ?? ""}-hit-armor`,
        start: base({ deck: [hitCard, ...Array.from({ length: 39 }, () => VAN)], spirits: [{ card: RATA }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.actRejected("opp", { type: "takeLife" })
            t.act("opp", { type: "block", instanceId: t.id("ラタトスカ") })
            t.closeFlash()
        },
        expect: [tired, ...deckLines(hitCard, [RATA]), "相手.ラタトスカ.場所: フィールド → なし", "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 12"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：コストが足りない札ではヒットせず、義務なし（ブロックせずにライフを受けられる）
    scenario({
        name: `sd19-${ult}${o.suffix ?? ""}-miss`,
        start: base({ deck: [missCard, ...Array.from({ length: 39 }, () => VAN)], spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [tired, ...deckLines(missCard), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：相手のアルティメットがブロックしたらライフは減らない（アルティメットはブロックしなくてもよい）
    scenario({
        name: `sd19-${ult}${o.suffix ?? ""}-ult-block`,
        start: base({ deck: [hitCard, ...Array.from({ length: 39 }, () => VAN)], ultimates: [{ card: OPP_U, label: "相手のU" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("相手のU") })
            t.closeFlash()
        },
        expect: [tired, ...deckLines(hitCard, [OPP_U]), "相手.相手のU.場所: アルティメット → なし", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：ブロックできるスピリットがいない（アルティメットだけ）なら義務なし
    scenario({
        name: `sd19-${ult}${o.suffix ?? ""}-ult-only-no-duty`,
        start: base({ deck: [hitCard, ...Array.from({ length: 39 }, () => VAN)], ultimates: [{ card: OPP_U, label: "相手のU" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [tired, ...deckLines(hitCard), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：疲労しているスピリットしかいなければブロックできないので義務なし
    scenario({
        name: `sd19-${ult}${o.suffix ?? ""}-rested-no-duty`,
        start: base({ deck: [hitCard, ...Array.from({ length: 39 }, () => VAN)], spirits: [{ card: VAN, rested: true }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [tired, ...deckLines(hitCard), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：Uトリガーを行わないレベル（デッキ上のカードは置かれず、義務もない）
    if (o.noTriggerCores !== undefined) {
        scenario({
            name: `sd19-${ult}${o.suffix ?? ""}-no-trigger-level`,
            start: { phase: "attack", me: { ultimates: [{ card: ult, cores: o.noTriggerCores }] }, opp: { deck: [hitCard, ...Array.from({ length: 39 }, () => VAN)], spirits: [{ card: VAN }] } },
            steps(t) {
                atk(t)
                t.closeFlash()
                t.act("opp", { type: "takeLife" })
            },
            expect: [tired, "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
            ignore: /トラッシュのコア/,
        })
    }
    // 動かない：相手のデッキが0枚なら何も置かずヒットしない（義務なし）
    scenario({
        name: `sd19-${ult}${o.suffix ?? ""}-empty-deck`,
        start: base({ deck: [], spirits: [{ card: VAN }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [tired, "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
}
export { NOISE, nm, verify }
export type { Side }

export const DOUBLE = "BS04-010" // 雷帝エール・クレル（赤・コスト6・シンボル2つ・Lv1 BP4000。転召だけで、アタックには効果が無い）

// 選択待ちがあれば、持ち主として actions を先頭から試し、最初に通った1つで止める（待ちの形が実装で決まる場面用）。待ちが無ければ何もしない
export function tryAns(t: ScenarioCtx, ...actions: (GameAction | (() => GameAction))[]): void {
    const pc = t.state.pendingChoice
    if (!pc) return
    if (pc.orderPick) {
        // 順番選択（#1784）は order で1回に全部返す。actions が指すカードをその順に先へ、残りは今の順
        const keys = pc.orderPick.keys
        const head: string[] = []
        for (const a of actions) {
            let action: GameAction
            try {
                action = typeof a === "function" ? a() : a
            } catch {
                continue
            }
            if (action.type !== "resolveChoice") continue
            const key = action.instanceId !== undefined && keys.includes(action.instanceId) ? action.instanceId : action.cardIndex !== undefined && keys.includes(String(action.cardIndex)) ? String(action.cardIndex) : undefined
            if (key !== undefined && !head.includes(key)) head.push(key)
        }
        t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", order: [...head, ...keys.filter((k) => !head.includes(k))] })
        return
    }
    for (const a of actions) {
        // 答えを関数で渡したもの（場の個体を名前で引く）は、その個体がもう場にいなければ飛ばす（候補が1体だけで自動で解決した後など）
        let action: GameAction
        try {
            action = typeof a === "function" ? a() : a
        } catch {
            continue
        }
        if (act(t.state, pc.pid, action) === null) return
    }
}

// 選択肢の最後で答える（「または」の後者。前者が選べないときは選択肢が1つだけになっていても後者になる）
export function pickLast(t: ScenarioCtx): void {
    const pc = t.state.pendingChoice
    const option = pc?.options?.[pc.options.length - 1]
    if (!pc || option === undefined) return
    t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", option })
}
