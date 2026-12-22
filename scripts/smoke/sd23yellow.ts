// SD23（黄）の期待値テストの共通部品。part1109〜1115 が使う。処理順の表は docs/design/SD23_PLAN_yellow.md（ult-plans ワークツリー）
import { getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B0, B1, B2, B3, B4, B5, B6, B7, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes } from "./sd24blue"
import { LOWU, OPP_U, tryAns } from "./sd19red"
import { FLAME, pick } from "./sd20white"
import { deckLines } from "./sd22green"

export { B0, B1, B2, B3, B4, B5, B6, B7, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes, LOWU, OPP_U, tryAns, FLAME, pick, deckLines }
export const C001 = "SD23-001"
export const C002 = "SD23-002"
export const C003 = "SD23-003"
export const C004 = "SD23-004"
export const C005 = "SD23-005"
export const C006 = "SD23-006"
export const C007 = "SD23-007"
export const U008 = "SD23-008"
export const U009 = "SD23-009"
export const U010 = "SD23-010"
export const N011 = "SD23-011"
export const M012 = "SD23-012"
export const M013 = "SD23-013"
export const M014 = "SD23-014"
export const M015 = "SD23-015"
export const M016 = "SD23-016"
export const UX01 = "SD23-X01"
export const ANGEL = "BS19-109" // エンジェリックプレッシャー（黄マジック・コスト3・フラッシュ：相手のスピリット1体をこのターンの間 BP-3000）
export const RIBBON = "BS01-146" // ドリームリボン（白マジック・コスト4・フラッシュ：相手のスピリット1体を手札に戻す）
export const CHEST = "BS01-147" // ドリームチェスト（白マジック・コスト5・フラッシュ：スピリット1体をデッキの上に戻す）
export const VALG = "BS06-046" // 鍵鎚のヴァルグリンド（白・コスト5・召喚時：相手のスピリット1体を手札に戻す）
export const ARMOR_Y = "BS05-028" // アーメットクラブ（白・コスト1・Lv1･Lv2【装甲：黄】）
export const GREEN3 = "BS01-058" // ヘラクレス・ジオ（緑・コスト3・Lv1 BP4000）。黄でも赤でもないスピリット役
export const VAN_NAME = "ロクケラトプス"

export const verifySD23 = (): void => {
    verify(C001, "ハネッポ", "spirit", 0, "yellow")
    verify(C002, "妖精モナ", "spirit", 1, "yellow")
    verify(C003, "天使イヴェール", "spirit", 2, "yellow")
    verify(C004, "天使アエスタ", "spirit", 3, "yellow")
    verify(C005, "天使グレット", "spirit", 3, "yellow")
    verify(C006, "妖精アクティア", "spirit", 4, "yellow")
    verify(C007, "天使ライエル", "spirit", 5, "yellow")
    verify(U008, "アルティメット・クレイオ", "ultimate", 2, "yellow")
    verify(U009, "アルティメット・バーチュ", "ultimate", 5, "yellow")
    verify(U010, "アルティメット・エクスシア", "ultimate", 6, "yellow")
    verify(N011, "エイレインの雲上要塞", "nexus", 3, "yellow")
    verify(M012, "イエローアラート", "magic", 2, "yellow")
    verify(M013, "シンフォニックバースト", "magic", 3, "yellow")
    verify(M014, "バーストスナップ", "magic", 4, "yellow")
    verify(M015, "エンジェルストライク", "magic", 5, "yellow")
    verify(M016, "リバーサルフォース", "magic", 7, "yellow")
    verify(UX01, "アルティメット・ヴァリエル", "ultimate", 7, "yellow")
}
export const verifyParts = (): void => {
    verify(ANGEL, "エンジェリックプレッシャー", "magic", 3, "yellow")
    verify(RIBBON, "ドリームリボン", "magic", 4, "white")
    verify(CHEST, "ドリームチェスト", "magic", 5, "white")
    verify(VALG, "鍵鎚のヴァルグリンド", "spirit", 5, "white")
    verify(ARMOR_Y, "アーメットクラブ", "spirit", 1, "white")
    verify(FLAME, "フレイムサイクロン", "magic", 5, "red")
    verify(B1, "槍兵のジェフリー", "spirit", 1, "blue")
    verify(B2, "暴れトロル", "spirit", 2, "blue")
    verify(B3, "人馬巨兵ダンストン", "spirit", 3, "blue")
    verify(B4, "ディープ・アーノルド", "spirit", 4, "blue")
    verify(B5, "戦闘獣バン・ファロー", "spirit", 5, "blue")
    verify(B6, "ミスリル・ゴレム", "spirit", 6, "blue")
    verify(B7, "虎拳士タイガ", "spirit", 7, "blue")
}

// ---- テスト用の偽カード（BP とコストを指定した、効果の無いバニラ） ----
// 相手役のスピリット。Lv1（1コア）で bp、コスト cost。名前は「敵BP{bp}」（コストが1でなければ「敵BP{bp}コスト{cost}」）
export function foe(bp: number, cost = 1): string {
    const id = `TEST-FOE-${bp}-${cost}`
    CARD_DB.set(id, { ...getCard(VAN), cardId: id, name: foeName(bp, cost), cost, levels: [{ level: 1, cores: 1, bp }], effects: [] } as never)
    return id
}
export const foeName = (bp: number, cost = 1): string => (cost === 1 ? `敵BP${bp}` : `敵BP${bp}コスト${cost}`)
// 相手役のアルティメット（Lv3＝1コアで bp）
export function foeUlt(bp: number): string {
    const id = `TEST-FOEU-${bp}`
    CARD_DB.set(id, { ...getCard(OPP_U), cardId: id, name: `敵アルティメットBP${bp}`, cost: 2, levels: [{ level: 3, cores: 1, bp }], effects: [] } as never)
    return id
}
export const foeUltName = (bp: number): string => `敵アルティメットBP${bp}`
// アタック時、そのバトルを BP を比べずブロックされなかったものとして扱うスピリット（プールに無いので偽。006-1 用。ブロック宣言の時点で減るライフは 006 で止まらないので、バトル解決でライフが減る形にした。2026-11-29 ユーザー確認）。BP は引数
export function piercer(bp: number): string {
    const id = `TEST-PIERCER-${bp}`
    CARD_DB.set(id, {
        ...getCard(VAN),
        cardId: id,
        name: `貫通役BP${bp}`,
        cost: 1,
        levels: [{ level: 1, cores: 1, bp }],
        effects: [{ id: `${id}-e1`, kind: "triggered", trigger: "onAttack", levels: null, optional: false, action: { type: "treatAsUnblocked" } }],
    } as never)
    return id
}
export const piercerName = (bp: number): string => `貫通役BP${bp}`
// アタックがブロックされたとき相手のライフのコア1個をリザーブへ置くスピリット（偽。006-1 の「ブロック宣言の時点の減少は止まらない」用。2026-11-29 ユーザー確認）
export function blockCrusher(bp: number): string {
    const id = `TEST-BLOCKCRUSH-${bp}`
    CARD_DB.set(id, {
        ...getCard(VAN),
        cardId: id,
        name: `ブロック時減らし役BP${bp}`,
        cost: 1,
        levels: [{ level: 1, cores: 1, bp }],
        effects: [{ id: `${id}-e1`, kind: "triggered", trigger: "onBlocked", heading: "attack", eventTarget: "ignore", levels: null, action: { type: "lifeCrush", dest: "reserve", count: 1 } }],
    } as never)
    return id
}
// 貫通役に加え、バトル終了時に相手のライフのコア1個をリザーブへ置くスピリット（偽。006-1 の「このバトルの間は相手のスピリットの効果による減少も止める」用）
export function endCrusher(bp: number): string {
    const id = `TEST-ENDCRUSH-${bp}`
    CARD_DB.set(id, {
        ...getCard(VAN),
        cardId: id,
        name: `終了時減らし役BP${bp}`,
        cost: 1,
        levels: [{ level: 1, cores: 1, bp }],
        effects: [
            { id: `${id}-e1`, kind: "triggered", trigger: "onAttack", levels: null, optional: false, action: { type: "treatAsUnblocked" } },
            { id: `${id}-e2`, kind: "triggered", trigger: "onBattleEnd", heading: "attack", eventTarget: "ignore", levels: null, optional: false, action: { type: "lifeCrush", dest: "reserve", count: 1 } },
        ],
    } as never)
    return id
}
// 相手の山の上にカードを置く（アルティメットのUトリガーで開くのは防御側のデッキ）
export const deckOf = (...cards: string[]): string[] => top(...cards)
// 印刷コスト c の札
export const costCard = (c: number): string => ({ 0: B0, 1: B1, 2: B2, 3: B3, 4: B4, 5: B5, 6: B6, 7: B7 })[c as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7]

// 召喚条件「自分の黄スピリット1体以上」（008〜010・X01 共通）。ult＝cardId・name＝名前・cost＝印刷コスト
// 召喚時効果は無い。相手の場は空
export function yellowSpiritConditionScenes(ult: string, name: string, cost: number): void {
    // 黄のコスト0スピリット（黄シンボル1つで軽減1）のコア1個も支払いに使って召喚できる。リザーブは、軽減後のコスト−1個＋Lv3 の1個ぶん
    scenario({
        name: `sd23-${ult}-cond-ok`,
        start: { me: { spirits: [{ card: C001 }], hand: [ult], reserve: cost - 1 } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("ハネッポ"), count: 1 }] })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`, "自分.ハネッポ.場所: フィールド → なし", "自分.トラッシュ: なし → ハネッポ"],
        ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ|手札)$`),
    })
    // 黄でないスピリット（赤）だけでは召喚できない
    scenario({
        name: `sd23-${ult}-cond-red`,
        start: { me: { spirits: [{ card: VAN }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
    // 黄のネクサスと自分の（赤の）アルティメットだけでは満たさない
    scenario({
        name: `sd23-${ult}-cond-nexus`,
        start: { me: { nexuses: [{ card: N011, cores: 0 }], ultimates: [{ card: OPP_U }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
}

export interface UBp {
    ult: string
    name: string
    cores: number // Uトリガーを行うレベルのコア数
    hitCost: number // この印刷コストの札を置けばヒット（コスト＜アルティメットの今のコスト）
    minus: number // ヒット効果の BP-（正の数）
    life: boolean // 「ブロックされたら相手のライフのコア1個をリザーブへ」を持つか（008・009）
    suffix?: string
}
const T = (name: string): string => `自分.${name}.疲労: false → true`

// 008・009 の「Uトリガーがヒットしたとき、このバトルの間、相手のスピリット1体を BP-minus する。ブロックされたら相手のライフのコア1個をリザーブへ」
export function uBpLifeScenes(o: UBp): void {
    const { ult, name, cores, minus } = o
    const hitCard = costCard(o.hitCost)
    const missCard = costCard(o.hitCost + 1)
    const sfx = o.suffix ?? ""
    const big = foe(minus + 2000) // BP-minus で 2000 になる
    const base = (opp: Record<string, unknown>, interactive = false) => ({ phase: "attack" as const, interactive, me: { ultimates: [{ card: ult, cores }] }, opp })
    const atk = (t: ScenarioCtx): void => t.act("me", { type: "attack", instanceId: t.id(name) })
    // 動く：ヒットして、相手のスピリット1体がこのバトルの間 BP-minus（アタック宣言の直後で見る）
    scenario({
        name: `sd23-${ult}${sfx}-hit-bp`,
        start: base({ deck: deckOf(hitCard), spirits: [{ card: big, label: "対象" }] }),
        steps(t) {
            atk(t)
        },
        expect: [T(name), ...deckLines(hitCard), "相手.対象.BP: " + `${minus + 2000} → 2000`],
        ignore: NOISE,
    })
    // 動く：対象に選んだスピリットがブロックしなくても、別のスピリットのブロックでライフのコア1個がリザーブへ（ライフ1減＋ブロッカーの死のコア1個）
    scenario({
        name: `sd23-${ult}${sfx}-hit-other-blocks`,
        start: base({ deck: deckOf(hitCard), spirits: [{ card: big, label: "対象" }, { card: VAN, label: "ブロッカー" }] }, true),
        steps(t) {
            atk(t)
            ans(t, pick(t, "対象"))
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
            t.closeFlash()
        },
        expect: [T(name), ...deckLines(hitCard, [VAN]), "相手.ブロッカー.場所: フィールド → なし", "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 12"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：コストが足りない札ではヒットせず、ブロックされてもライフは減らない
    scenario({
        name: `sd23-${ult}${sfx}-miss`,
        start: base({ deck: deckOf(missCard), spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
            t.closeFlash()
        },
        expect: [T(name), ...deckLines(missCard, [VAN]), "相手.ブロッカー.場所: フィールド → なし", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：相手のアルティメットがブロックしたらライフは減らない
    scenario({
        name: `sd23-${ult}${sfx}-ult-blocks`,
        start: base({ deck: deckOf(hitCard), ultimates: [{ card: LOWU, label: "相手のU" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("相手のU") })
            t.closeFlash()
        },
        expect: [T(name), ...deckLines(hitCard, [LOWU]), "相手.相手のU.場所: アルティメット → なし", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：ブロックされなければライフは（通常の1以外）減らない。BP-minus の対象がいなくても（相手のスピリットがいない）不発で、アタックは通る
    scenario({
        name: `sd23-${ult}${sfx}-unblocked-no-spirit`,
        start: base({ deck: deckOf(hitCard) }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [T(name), ...deckLines(hitCard), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：スピリットがいてもブロックしなければ、ライフは通常の1だけ減る
    scenario({
        name: `sd23-${ult}${sfx}-unblocked`,
        start: base({ deck: deckOf(hitCard), spirits: [{ card: big, label: "対象" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [T(name), ...deckLines(hitCard), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
        ignore: /トラッシュのコア/,
    })
    // 動かない：相手のデッキが0枚ならヒットしない（ブロックされてもライフは減らない）
    scenario({
        name: `sd23-${ult}${sfx}-empty-deck`,
        start: base({ deck: [], spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
            t.closeFlash()
        },
        expect: [T(name), "相手.ブロッカー.場所: フィールド → なし", "相手.リザーブ: 10 → 11", `相手.トラッシュ: なし → ${nm(VAN)}`],
        ignore: /トラッシュのコア/,
    })
}
export { T }
export type { ScenarioCtx }
