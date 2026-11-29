// SD20（白）の期待値テストの共通部品。part1094〜1100 が使う。処理順の表は docs/design/SD20_PLAN_white.md（ult-plans ワークツリー）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B3, B4, B5, B6, NOISE, VAN, nm, verify } from "./sd24blue"
import { OPP_U, AIBAAN, MYOL, R3, R4, MEGA, TORN, WGUN, RATA, N011 as RED_NEXUS, U009 as RED_U009 } from "./sd19red"

export { VAN, B3, B4, B5, B6, NOISE, nm, verify, OPP_U, AIBAAN, MYOL, R3, R4, MEGA, TORN, WGUN, RATA, RED_NEXUS, RED_U009 }
export const C001 = "SD20-001"
export const C002 = "SD20-002"
export const C003 = "SD20-003"
export const C004 = "SD20-004"
export const C005 = "SD20-005"
export const C006 = "SD20-006"
export const C007 = "SD20-007"
export const U008 = "SD20-008"
export const U009 = "SD20-009"
export const U010 = "SD20-010"
export const N011 = "SD20-011"
export const N012 = "SD20-012"
export const M013 = "SD20-013"
export const M014 = "SD20-014"
export const M015 = "SD20-015"
export const M016 = "SD20-016"
export const UX01 = "SD20-X01"
export const HOLY = "BS06-105" // ホーリーエリクサー（白マジック・コスト4・フラッシュ：リザーブから自分のライフにコア1個）

export const verifySD20 = (): void => {
    verify(C001, "ミサイルモービル", "spirit", 1, "white")
    verify(C002, "ムゲンドラ", "spirit", 1, "white")
    verify(C003, "ディフェンザード", "spirit", 2, "white")
    verify(C004, "シールドモービル", "spirit", 3, "white")
    verify(C005, "トルーパーモービル", "spirit", 3, "white")
    verify(C006, "ウィングソルジャー", "spirit", 4, "white")
    verify(C007, "ホワイトジェットドラグーン", "spirit", 5, "white")
    verify(U008, "アルティメットキャノン・ベル", "ultimate", 4, "white")
    verify(U009, "アルティメット・アスク", "ultimate", 5, "white")
    verify(U010, "アルティメット・スルト", "ultimate", 6, "white")
    verify(N011, "ローガルド北方指令部", "nexus", 4, "white")
    verify(N012, "落ちゆく世界", "nexus", 4, "white")
    verify(M013, "アルティメットパワー", "magic", 2, "white")
    verify(M014, "バーストシールド", "magic", 4, "white")
    verify(M015, "ラストリベリオン", "magic", 6, "white")
    verify(M016, "ブリッツオーダー", "magic", 7, "white")
    verify(UX01, "アルティメット・オーディーン", "ultimate", 6, "white")
}

// 召喚条件「自分の白スピリット1体以上」（008〜010・X01 共通）。ult＝cardId・name＝名前・cost＝印刷コスト
// 召喚時効果（X01 の手札に戻す）で動く盤面は、この場面では見ない（相手の場は空）
export function whiteSpiritConditionScenes(ult: string, name: string, cost: number): void {
    const other = ult === U009 ? U008 : U009 // 場に置く「別の白のアルティメット」
    // 白のコスト1スピリット（白シンボル1つで軽減1）のコア1個も支払いに使って召喚できる
    scenario({
        name: `sd20-${ult}-cond-ok`,
        start: { me: { spirits: [{ card: C001 }], hand: [ult], reserve: cost - 1 } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("ミサイルモービル"), count: 1 }] })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`, "自分.ミサイルモービル.場所: フィールド → なし", "自分.トラッシュ: なし → ミサイルモービル"],
        ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ|手札)$`),
    })
    // 白＋赤のスピリット（ムゲンドラ）でも満たす
    scenario({
        name: `sd20-${ult}-cond-multi`,
        start: { me: { spirits: [{ card: C002 }], hand: [ult] } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0 })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`],
        ignore: new RegExp(`${NOISE.source}|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^自分\\.ムゲンドラ\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ|手札)$`),
    })
    // 白のスピリット0体（赤のスピリットだけ）では召喚できない
    scenario({
        name: `sd20-${ult}-cond-red`,
        start: { me: { spirits: [{ card: VAN }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
    // 白のネクサスと自分の白のアルティメットだけでは満たさない
    scenario({
        name: `sd20-${ult}-cond-nexus`,
        start: { me: { nexuses: [{ card: N011, cores: 0 }], ultimates: [{ card: other }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
}

export interface UTrigNoBlock {
    ult: string
    name: string
    hitCost: number // この印刷コストの札を置けばヒット
    cores: number // Uトリガーを行うレベルのコア数
    noTriggerCores?: number // 行わないレベルのコア数（あれば動かない場面を作る）
    suffix?: string
}
const costCard = (c: number): string => ({ 3: B3, 4: B4, 5: B5, 6: B6 })[c as 3 | 4 | 5 | 6]

// 「Uトリガーがヒットしたとき、このアルティメットは相手のスピリットからブロックされない」（008・009・010・X01 共通）
export function uTriggerNoBlockScenes(o: UTrigNoBlock): void {
    const { ult, name, cores } = o
    const hitCard = costCard(o.hitCost)
    const missCard = costCard(o.hitCost + 1)
    const sfx = o.suffix ?? ""
    const atk = (t: ScenarioCtx): void => {
        t.act("me", { type: "attack", instanceId: t.id(name) })
        t.closeFlash()
    }
    const deck = (top: string[]) => [...top, ...Array.from({ length: 40 - top.length }, () => VAN)]
    const base = (opp: Record<string, unknown>) => ({ phase: "attack" as const, me: { ultimates: [{ card: ult, cores }] }, opp })
    const tired = `自分.${name}.疲労: false → true`
    const deckLines = (card: string, extra: string[] = []) => ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(card, ...extra)}`]
    const blockerDies = (t: ScenarioCtx): void => {
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    }
    const BLOCKED = ["相手.ブロッカー.場所: フィールド → なし", "相手.リザーブ: 10 → 11"]

    // 動く：ヒットすれば相手のスピリットはブロックできず、ライフで受けるしかない
    scenario({
        name: `sd20-${ult}${sfx}-hit`,
        start: base({ deck: deck([hitCard]), spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            t.actRejected("opp", { type: "block", instanceId: t.id("ブロッカー") })
            t.act("opp", { type: "takeLife" })
        },
        expect: [tired, ...deckLines(hitCard), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動く：【装甲：赤】のスピリットでもブロックできない（「ブロックされない」は装甲で防げない）
    scenario({
        name: `sd20-${ult}${sfx}-hit-armor`,
        start: base({ deck: deck([hitCard]), spirits: [{ card: RATA, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            t.actRejected("opp", { type: "block", instanceId: t.id("ブロッカー") })
            t.act("opp", { type: "takeLife" })
        },
        expect: [tired, ...deckLines(hitCard), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：相手のアルティメットはブロックできる
    scenario({
        name: `sd20-${ult}${sfx}-ult-block`,
        start: base({ deck: deck([hitCard]), ultimates: [{ card: OPP_U, label: "相手のU" }] }),
        steps(t) {
            atk(t)
            t.act("opp", { type: "block", instanceId: t.id("相手のU") })
            t.closeFlash()
        },
        expect: [tired, ...deckLines(hitCard, [OPP_U]), "相手.相手のU.場所: アルティメット → なし", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：コストが足りない札ではヒットせず、相手のスピリットがブロックできる
    scenario({
        name: `sd20-${ult}${sfx}-miss`,
        start: base({ deck: deck([missCard]), spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            blockerDies(t)
        },
        expect: [tired, ...deckLines(missCard, [VAN]), ...BLOCKED],
        ignore: /トラッシュのコア/,
    })
    // 動かない：Uトリガーを行わないレベル（デッキ上のカードは置かれず、ブロックできる）
    if (o.noTriggerCores !== undefined) {
        scenario({
            name: `sd20-${ult}${sfx}-no-trigger-level`,
            start: { phase: "attack", me: { ultimates: [{ card: ult, cores: o.noTriggerCores }] }, opp: { deck: deck([hitCard]), spirits: [{ card: VAN, label: "ブロッカー" }] } },
            steps(t) {
                atk(t)
                blockerDies(t)
            },
            expect: [tired, `相手.トラッシュ: なし → ${nm(VAN)}`, ...BLOCKED],
            ignore: /トラッシュのコア/,
        })
    }
    // 動かない：相手のデッキが0枚なら何も置かずヒットしない（ブロックできる）
    scenario({
        name: `sd20-${ult}${sfx}-empty-deck`,
        start: base({ deck: [], spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            blockerDies(t)
        },
        expect: [tired, `相手.トラッシュ: なし → ${nm(VAN)}`, ...BLOCKED],
        ignore: /トラッシュのコア/,
    })
}

// ---- part1094 以降の共通部品 ----
export const FLAME = "BS03-120" // フレイムサイクロン（赤マジック・コスト5・フラッシュ：BP5000以下のスピリット1体を破壊）
export const GOBLET = "BS12-084" // マーキュリーゴブレット（青マジック・コスト5・フラッシュ：相手のフィールドで最もコストが低いスピリット1体を破壊）
export const NEXUS_GATE = "BS16-062" // 天下眺める絶景門（赤ネクサス・コスト5・配置時：手札から配置したとき BP5000以下の相手のスピリット1体を破壊）
export const QSAND = "BS20-005" // クイックサンド・ドラゴン（赤・コスト4・召喚時：BP4000以下の相手のスピリット1体を破壊）
export const DINO = "BS02-003" // ディノハウンド（赤・コスト2・軽減：赤赤・Lv1 は2コア）
export const FRES = "BS11-028" // 鳥人機フレスヴェルガー（白・コスト3・【装甲：白】。【氷壁：白】があるので、白マジックの場面では rested にして使う）

export const verifyParts = (): void => {
    verify(FLAME, "フレイムサイクロン", "magic", 5, "red")
    verify(GOBLET, "マーキュリーゴブレット", "magic", 5, "blue")
    verify(NEXUS_GATE, "天下眺める絶景門", "nexus", 5, "red")
    verify(QSAND, "クイックサンド・ドラゴン", "spirit", 4, "red")
    verify(DINO, "ディノハウンド", "spirit", 2, "red")
    verify(FRES, "鳥人機フレスヴェルガー", "spirit", 3, "white")
    verify(HOLY, "ホーリーエリクサー", "magic", 4, "white")
}

// 選択待ちの答え（場の個体をラベルで引く。待ちが出たときに初めて引く）
export const pick = (t: ScenarioCtx, label: string) => () => ({ type: "resolveChoice" as const, instanceId: t.id(label) })

// ブロック宣言の後のフラッシュで「自分」がマジックを使う（優先権が相手にあれば、相手が先にパスする）
export function castAfterBlock(t: ScenarioCtx, handIndex = 0): void {
    if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
    t.act("me", { type: "castMagic", handIndex, timing: "flash" })
}
