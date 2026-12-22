// SD28（緑）の期待値テストの共通部品。part1128〜1132 が使う。処理順の表は docs/design/SD28_PLAN_green.md（ult-plans ワークツリー）
import { act, assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { InstanceSpec, ScenarioCtx } from "./scenario"
import { B1, B2, B3, B4, B5, B6, B7, BRAVE3, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes } from "./sd24blue"
import { LOWU, N011, N012, OPP_U, U009, U010, R4, tryAns } from "./sd19red"
import { FLAME, castAfterBlock, pick } from "./sd20white"
import { RIBBON, costCard, deckLines, foe, foeName, foeUlt, foeUltName } from "./sd23yellow"
import { ULT_BRAVE, gone, tired } from "./sd25red"
import { BRAVE0, NBRAVE0, SJ13, bpNow, cardPick, combineScenes, drain, PAY } from "./sd26red"
import { cardOfCost, drive, pickCards, uScene } from "./sd27red"

export { B1, B2, B3, B4, B5, B6, B7, BRAVE3, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes, LOWU, N011, N012, OPP_U, U009, U010, R4, tryAns }
export { FLAME, castAfterBlock, pick, RIBBON, costCard, deckLines, foe, foeName, foeUlt, foeUltName, ULT_BRAVE, gone, tired, BRAVE0, NBRAVE0, SJ13, bpNow, cardPick, combineScenes, drain, PAY }
export { cardOfCost, drive, pickCards, uScene, scenario, act, assert, getCard }
export type { InstanceSpec, ScenarioCtx }

export const C001 = "SD28-001"
export const C002 = "SD28-002"
export const C003 = "SD28-003"
export const C004 = "SD28-004"
export const C005 = "SD28-005"
export const C006 = "SD28-006"
export const U007 = "SD28-007"
export const U008 = "SD28-008"
export const U009S = "SD28-009"
export const B010 = "SD28-010"
export const B011 = "SD28-011"
export const N012S = "SD28-012"
export const M013 = "SD28-013"
export const M014 = "SD28-014"
export const M015 = "SD28-015"
export const UX01 = "SD28-X01"
export const BX02 = "SD28-X02"

export const N001 = "ギガンティア・カミキリー"
export const N002 = "コクワン"
export const N003 = "ウスバアゲハ"
export const N004 = "アカガネ"
export const N005 = "ゴロンゴロー"
export const N006 = "閃の剣聖ドルサリス"
export const N007 = "コガネヒメ"
export const N008 = "剛の剣聖ルビート"
export const N009 = "終焉甲帝"
export const N010 = "翼刃グライド"
export const N011S = "星獣刃プロキオン"
export const N012N = "翡翠の剣刃探知機"
export const N013 = "カウンターバインド"
export const N014 = "エグゾーストエンド"
export const N015 = "アルティメットゲイン"
export const NX01 = "アルティメット・ウシワカ"
export const NX02 = "地球神剣ガイアノホコ"

// 実在の部品カード
export const G1 = "BS01-051" // フライングミラージュ（緑・コスト1・Lv1 BP2000・シンボル緑）
export const G3 = "BS01-058" // ヘラクレス・ジオ（緑・コスト3・Lv1 BP4000）
export const R3 = "BS01-008" // メタルバーン（赤・コスト3・Lv1 BP3000）
export const R0 = "BS01-001" // ゴラドン（赤・コスト0）
export const DOUBLE = "BS04-010" // 雷帝エール・クレル（赤・コスト6・シンボル2つ。アタックでライフが2つ減る）
export const MIKA = "BS08-X33" // 堕天使ミカファール（Lv3 のとき相手がマジックを使用したらアタックステップ中に1枚引く）
export const BEAM = "BS10-068" // ビーム・ビートル（緑ブレイヴ。【合体時】『このスピリットの合体アタック時』相手のスピリット1体を疲労）
export const GREEN_NEXUS = "SD22-011" // クラウデッド高地（緑ネクサス・コスト3）
export const LIFECHAIN = "BS02-099" // ライフチェイン（緑マジック・コスト5）

export const verifySD28 = (): void => {
    verify(C001, N001, "spirit", 1, "green")
    verify(C002, N002, "spirit", 1, "green")
    verify(C003, N003, "spirit", 3, "green")
    verify(C004, N004, "spirit", 3, "green")
    verify(C005, N005, "spirit", 4, "green")
    verify(C006, N006, "spirit", 5, "green")
    verify(U007, N007, "ultimate", 3, "green")
    verify(U008, N008, "ultimate", 6, "green")
    verify(U009S, N009, "ultimate", 7, "green")
    verify(B010, N010, "brave", 2, "green")
    verify(B011, N011S, "brave", 3, "green")
    verify(N012S, N012N, "nexus", 4, "green")
    verify(M013, N013, "magic", 2, "green")
    verify(M014, N014, "magic", 3, "green")
    verify(M015, N015, "magic", 5, "green")
    verify(UX01, NX01, "ultimate", 5, "green")
    verify(BX02, NX02, "brave", 5, "green")
    const fam = (id: string): string[] => getCard(id).family as string[]
    assert(fam(C001).includes("殻人") && fam(C002).includes("刃虫") && fam(C003).includes("刃虫") && fam(C004).includes("殻人") && fam(C005).includes("殻人"), "001・004・005 は殻人、002・003 は刃虫")
    assert(fam(U007).includes("殻人") && fam(U008).includes("殻人") && fam(U009S).includes("殻人") && fam(UX01).includes("殻人"), "007〜009・X01 は殻人のアルティメット")
    assert(fam(B010).includes("剣刃") && fam(B011).includes("剣刃") && fam(BX02).includes("剣刃"), "010・011・X02 は剣刃のブレイヴ")
}
export const verifyParts = (): void => {
    verify(G1, "フライングミラージュ", "spirit", 1, "green")
    verify(G3, "ヘラクレス・ジオ", "spirit", 3, "green")
    verify(R3, "メタルバーン", "spirit", 3, "red")
    verify(R0, "ゴラドン", "spirit", 0, "red")
    verify(DOUBLE, "雷帝エール・クレル", "spirit", 6, "red")
    verify(MIKA, "堕天使ミカファール", "spirit", 7, "yellow")
    verify(BEAM, "ビーム・ビートル", "brave", 4, "green")
    verify(GREEN_NEXUS, "クラウデッド高地", "nexus", 3, "green")
    verify(LIFECHAIN, "ライフチェイン", "magic", 5, "green")
    verify(FLAME, "フレイムサイクロン", "magic", 5, "red")
    verify(RIBBON, "ドリームリボン", "magic", 4, "white")
    verify(SJ13, "双炎剣ブレイズ・エッジ", "brave", 4, "red")
    verify(U009, "ドラグノ究極兵", "ultimate", 5, "red")
    verify(OPP_U, "アルティメット・ゴラドン", "ultimate", 4, "red")
    verify(B3, "人馬巨兵ダンストン", "spirit", 3, "blue")
    verify(B4, "ディープ・アーノルド", "spirit", 4, "blue")
    verify(B5, "戦闘獣バン・ファロー", "spirit", 5, "blue")
    verify(B6, "ミスリル・ゴレム", "spirit", 6, "blue")
    verify(B7, "虎拳士タイガ", "spirit", 7, "blue")
}

// ---- テスト用の偽カード（効果の無いもの。召喚条件は付けない。名前は場面の表示にそのまま出る） ----
function mk(id: string, from: string, o: Record<string, unknown>): string {
    CARD_DB.set(id, { ...getCard(from), cardId: id, effects: [], summonCondition: undefined, ...o } as never)
    return id
}
const lv3 = (bp: number) => [{ level: 3, cores: 1, bp }]
// 緑のアルティメット（系統なし）。cost・軽減の緑の数を指定
export function greenU(id: string, name: string, cost: number, greens: number, bp = 5000): string {
    return mk(id, OPP_U, { name, colors: ["green"], cost, reduction: Array.from({ length: greens }, () => "green"), family: [], levels: lv3(bp) })
}
export const UG4 = greenU("TEST-UG4", "緑コスト4のU", 4, 2) // 軽減：緑緑
export const UG5 = greenU("TEST-UG5", "緑コスト5のU", 5, 3) // 軽減：緑緑緑。ガイアノホコ（コスト5以上）の合体先
export const UG6 = greenU("TEST-UG6", "緑コスト6のU", 6, 4) // 軽減：緑4つ
// 召喚条件「自分の赤スピリット1体以上」を持つ緑のアルティメット（007-2 の「召喚条件を無視する」用。OPP_U の条件をそのまま残す）
export const UCOND = "TEST-UCOND"
CARD_DB.set(UCOND, { ...getCard(OPP_U), cardId: UCOND, name: "条件つき緑のU", colors: ["green"], cost: 4, reduction: ["green", "green"], family: [], levels: lv3(5000), effects: [] } as never)
// 系統「殻人」のアルティメット（Lv3＝1コア BP8000。緑）
export const KARA_U = mk("TEST-KARA-U", OPP_U, { name: "殻人のU", colors: ["green"], cost: 2, reduction: [], family: ["殻人"], levels: lv3(8000) })
// コスト5の殻人のアルティメット（X02 の合体先。Lv3＝1コア BP8000。緑）
export const KARA_U5 = mk("TEST-KARA-U5", OPP_U, { name: "殻人のコスト5U", colors: ["green"], cost: 5, reduction: [], family: ["殻人"], levels: lv3(8000) })
// 系統「殻人」でない緑のアルティメット（Lv3＝1コア BP8000）
export const OTHER_U = mk("TEST-OTHER-U", OPP_U, { name: "殻人でないU", colors: ["green"], cost: 2, reduction: [], family: ["次代"], levels: lv3(8000) })
// コスト別の効果の無いアルティメット（合体条件の場面用。緑・Lv3＝1コア BP5000）
export const ULT2 = greenU("TEST-ULT2", "コスト2のU", 2, 0)
export const ULT3 = greenU("TEST-ULT3", "コスト3のU", 3, 0)
export const ULT4 = greenU("TEST-ULT4", "コスト4のU", 4, 0)
export const ULT5 = greenU("TEST-ULT5", "コスト5のU", 5, 0)
// 系統「殻人」のスピリット・系統「刃虫」のスピリット（Lv1＝1コア BP2000。緑）
export const KARA_SP = mk("TEST-KARA-SP", G1, { name: "殻人のスピリット", family: ["殻人"], cost: 1, reduction: [], levels: [{ level: 1, cores: 1, bp: 2000 }] })
export const HAMU_SP = mk("TEST-HAMU-SP", G1, { name: "刃虫のスピリット", family: ["刃虫"], cost: 1, reduction: [], levels: [{ level: 1, cores: 1, bp: 2000 }] })
export const OTHER_SP = mk("TEST-OTHER-SP", G1, { name: "系統違いのスピリット", family: ["巨獣"], cost: 1, reduction: [], levels: [{ level: 1, cores: 1, bp: 2000 }] })
// 軽減つきの緑のスピリット（Lv1＝1コア）
export function greenSp(id: string, name: string, cost: number, reduction: string[]): string {
    return mk(id, G1, { name, cost, reduction, family: [], levels: [{ level: 1, cores: 1, bp: 2000 }] })
}
export const GSP4 = greenSp("TEST-GSP4", "緑コスト4役", 4, ["green", "green", "green", "green"])
export const GSP3 = greenSp("TEST-GSP3", "緑コスト3役", 3, ["green", "green"])
export const GDUAL = greenSp("TEST-GDUAL", "緑と極の軽減役", 3, ["green", "ultimate"])
// コスト2の効果の無いブレイヴ（合体条件なし。合体スピリットのコスト合計の場面用）
export const BRAVE2 = mk("TEST-BRAVE2", BRAVE3, { name: "コスト2のブレイヴ", cost: 2, reduction: [], braveCondition: { kind: ["spirit", "ultimate"] } })
// 系統「剣刃」でない緑のブレイヴ（合体条件なし）。006-1 の「剣刃でない」用
export const PLAIN_GBRAVE = mk("TEST-PLAIN-GBRAVE", BRAVE3, { name: "剣刃でない緑ブレイヴ", colors: ["green"], family: ["機竜"], cost: 3, reduction: [], braveCondition: { kind: ["spirit", "ultimate"] } })
// 相手のバースト：自分のスピリットが破壊された後に1枚引く（003-2・X02-4 の「バーストを発動できない」確認用。マジックのバースト）
export const BURST_D = "TEST-BURST-D"
CARD_DB.set(BURST_D, { ...getCard("SD06-016"), cardId: BURST_D, name: "破壊後ドロー", cost: 1, reduction: [], effects: [{ id: "TB-e1", kind: "burst", event: "ownSpiritDestroyed", subjectSide: "own", action: { type: "draw", count: 1 } }] } as never)
export const BURST_D_NAME = "破壊後ドロー"
// マジックの偽カード（コスト1・メインで使う）
function magic(id: string, name: string, action: unknown): string {
    CARD_DB.set(id, { ...getCard("SD06-016"), cardId: id, name, cost: 1, reduction: [], flash: false, effects: [{ id: `${id}-e1`, kind: "magic", timing: "main", action }] } as never)
    return id
}
export const DRAW3D2 = magic("TEST-DRAW3D2", "3枚引いて2枚破棄", { type: "sequence", actions: [{ type: "draw", count: 3 }, { type: "moveCards", from: "hand", dest: "trash", count: 2 }] })
export const DRAW22 = magic("TEST-DRAW22", "2枚引いてさらに2枚引く", { type: "sequence", actions: [{ type: "draw", count: 2 }, { type: "draw", count: 2 }] })
export const BOUNCE_OWN = magic("TEST-BOUNCE-OWN", "自分のスピリットを手札に戻す", { type: "return", to: "hand", side: "own", count: 1 })
// アタック時に自分でUトリガーを行うアルティメット（偽。Lv3＝1コア BP6000・コスト7。ヒット効果なし。count 枚。extra＝アタック時に別に発揮する効果）
export function uTrigU(id: string, name: string, count: number, o: { cost?: number; extra?: unknown[]; family?: string[]; hit?: unknown[] } = {}): string {
    const effects: unknown[] = [{ id: `${id}-e1`, kind: "triggered", trigger: "onAttack", levels: [3], optional: false, action: { type: "uTrigger", count, hit: o.hit ?? [] } }]
    for (const [i, a] of (o.extra ?? []).entries()) effects.push({ id: `${id}-x${i}`, kind: "triggered", trigger: "onAttack", levels: [3], optional: false, action: a })
    return mk(id, OPP_U, { name, colors: ["green"], cost: o.cost ?? 7, reduction: [], family: o.family ?? [], levels: lv3(6000), effects })
}
export const U_ONE = uTrigU("TEST-U-ONE", "Uトリガー1枚のU", 1)
export const U_TWO = uTrigU("TEST-U-TWO", "WUトリガーのU", 2)
// Uトリガー（ヒットで相手のスピリット1体を疲労）を持つコスト5のアルティメット。XUトリガーを持たない合体先の役（X02-3 用）
export const U_HIT5 = uTrigU("TEST-U-HIT5", "疲労Uのコスト5", 1, { cost: 5, hit: [{ type: "exhaust", count: 1 }] })
// アタック時にUトリガー（ヒット効果なし）と1枚ドローを行うアルティメット（015-2 用）
export const U_DRAW = uTrigU("TEST-U-DRAW", "Uと引くU", 1, { extra: [{ type: "draw", count: 1 }] })

// ---- 選択待ちの答え方 ----
// 待ちが無くなるまで（最大 n 回）、プレイヤーの方針 policy で答える。policy が undefined を返したら既定（確認は「発動する」、カードは先頭、選択肢は先頭、対象は先頭）で答える
export function settle(t: ScenarioCtx, n = 14, policy?: (t: ScenarioCtx) => Parameters<ScenarioCtx["act"]>[1] | undefined): void {
    for (let i = 0; i < n; i++) {
        const pc = t.state.pendingChoice
        if (!pc) return
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.orderPick) {
            // 順番選択（#1784）は order で1回に全部返す（今の順のまま）
            t.act(who, { type: "resolveChoice", order: [...pc.orderPick.keys] })
            continue
        }
        const custom = policy?.(t)
        if (custom) {
            t.act(who, custom)
            continue
        }
        if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            t.act(who, idx === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", cardIndex: idx })
            continue
        }
        if (pc.kind === "target") {
            const c = pc.candidates?.[0]
            t.act(who, c === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", instanceId: c })
            continue
        }
        const o = pc.options?.includes("発動する") ? "発動する" : pc.options?.[0]
        t.act(who, o === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: o })
    }
}
// act の結果を見ずに試す（その時点で通るかが実装で決まる操作用）
export function tryAct(t: ScenarioCtx, side: "me" | "opp", action: Parameters<typeof act>[2]): void {
    act(t.state, side === "me" ? t.me : t.opp, action)
}
// 選択待ちが対象を選ぶ待ちなら、候補の中でラベルの個体を選ぶ（候補に無ければ先頭）。待ちが無ければ何もしない
export function pickLabel(t: ScenarioCtx, label: string): void {
    const pc = t.state.pendingChoice
    if (!pc) return
    if (pc.orderPick) {
        // 順番選択（#1784）はラベルの個体を先頭に、残りは今の順で1回に返す
        let first: string | undefined
        try {
            const id = t.id(label)
            if (pc.orderPick.keys.includes(id)) first = id
        } catch {
            /* その個体は場にいない */
        }
        const keys = pc.orderPick.keys
        t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", order: first === undefined ? [...keys] : [first, ...keys.filter((k) => k !== first)] })
        return
    }
    if (pc.kind !== "target") return
    let id: string | undefined
    try {
        id = t.id(label)
    } catch {
        id = undefined
    }
    const c = id !== undefined && pc.candidates.includes(id) ? id : pc.candidates[0]
    t.act(pc.pid === t.me ? "me" : "opp", c === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", instanceId: c })
}

// ---- 共通の場面 ----
// フラッシュ【神速】（手札のスピリットを、リザーブのコアだけで召喚する）。001 用。reserveNeed＝コア＋Lv1 の1個
export function sokuSpiritScenes(card: string, name: string, cost: number, bp: number): void {
    const attacker = { spirits: [{ card: R3, label: "攻撃役" }] }
    const src = { card: VAN, cores: 4, label: "場のコア" }
    const base = (me: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, me, opp: attacker })
    scenario({
        name: `sd28-${card}-soku-ok`,
        start: base({ hand: [card], reserve: cost + 1, spirits: [src] }),
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
        },
        expect: [
            `自分.手札: ${name} → なし`, `自分.${name}.場所: なし → フィールド`, `自分.${name}.疲労: なし → false`,
            `自分.${name}.コア: なし → 1`, `自分.${name}.Lv: なし → 1`, `自分.${name}.BP: なし → ${bp}`, "相手.攻撃役.疲労: false → true",
        ],
        ignore: NOISE,
    })
    scenario({
        name: `sd28-${card}-soku-short`,
        start: base({ hand: [card], reserve: 0, spirits: [src] }),
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.actRejected("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
        },
        expect: ["相手.攻撃役.疲労: false → true"],
        ignore: NOISE,
    })
}

// 召喚条件「自分のコスト1以上のスピリット1体以上」（007・008）。赤のコスト1スピリット（VAN）のコア1個も支払いに使って召喚できる
export function cost1ConditionScenes(ult: string, name: string, cost: number): void {
    scenario({
        name: `sd28-${ult}-cond-ok`,
        start: { me: { spirits: [{ card: G1 }], hand: [ult], reserve: cost - 1 } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("フライングミラージュ"), count: 1 }] })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`, "自分.フライングミラージュ.場所: フィールド → なし", "自分.トラッシュ: なし → フライングミラージュ"],
        ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^相手\\.`),
    })
    scenario({
        name: `sd28-${ult}-cond-cost0`,
        start: { me: { spirits: [{ card: R0 }], hand: [ult] } },
        steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
        expect: [],
    })
    scenario({
        name: `sd28-${ult}-cond-nospirit`,
        start: { me: { nexuses: [{ card: GREEN_NEXUS, cores: 0 }], ultimates: [{ card: LOWU }], hand: [ult] } },
        steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
        expect: [],
    })
}
