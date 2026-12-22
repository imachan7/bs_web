// SD22（緑）の期待値テストの共通部品。part1102〜1108 が使う。処理順の表は docs/design/SD22_PLAN_green.md（ult-plans ワークツリー）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B3, B4, B5, B6, B7, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes } from "./sd24blue"
import { DOUBLE, LOWU, MEGA, OPP_U, R3, RATA, WGUN, tryAns } from "./sd19red"
import { FLAME, pick } from "./sd20white"

export { B3, B4, B5, B6, B7, NOISE, VAN, ans, nm, pickOption, skip, top, verify, yes, DOUBLE, LOWU, MEGA, OPP_U, R3, RATA, WGUN, tryAns, FLAME, pick }
export const C001 = "SD22-001"
export const C002 = "SD22-002"
export const C003 = "SD22-003"
export const C004 = "SD22-004"
export const C005 = "SD22-005"
export const C006 = "SD22-006"
export const C007 = "SD22-007"
export const U008 = "SD22-008"
export const U009 = "SD22-009"
export const U010 = "SD22-010"
export const N011 = "SD22-011"
export const N012 = "SD22-012"
export const M013 = "SD22-013"
export const M014 = "SD22-014"
export const M015 = "SD22-015"
export const M016 = "SD22-016"
export const UX01 = "SD22-X01"
export const G1 = "BS01-051" // フライングミラージュ（緑・コスト1・Lv1 BP2000・軽減：緑）
export const G3 = "BS01-058" // ヘラクレス・ジオ（緑・コスト3・Lv1 BP4000）
export const SOKU = "BS21-019" // クイック・モスキー（緑・コスト1・【神速】・Lv1 BP1000／Lv2(コア2) 2000）
export const ARMOR_G = "BS06-037" // 双子妖精フギン＆ムニン（白・コスト1・Lv1･Lv2【装甲：緑】）
export const SHIELD = "SD06-016" // 絶甲氷盾（白マジック・コスト4・バースト：ライフ減少後にコア1個をライフへ置く）
export const KEY = "BS20-010" // キーリザード（紫・コスト1・軽減：紫・Lv1 BP2000）
export const PENDO = "SD17-005" // 羽竜ペドペンナー（赤・コスト3・軽減：赤赤緑）
export const HEIKE = "SJ12-04" // 最強武者グリーン・タウロス（緑・コスト4・軽減：緑白）
export const MISSILE = "SD20-001" // ミサイルモービル（白・コスト1・軽減：白）
export const VAN_NAME = "ロクケラトプス"

export const verifySD22 = (): void => {
    verify(C001, "スピアント", "spirit", 0, "green")
    verify(C002, "レディバド", "spirit", 1, "green")
    verify(C003, "クローフォックス", "spirit", 3, "green")
    verify(C004, "ノコギールクワガタ", "spirit", 3, "green")
    verify(C005, "ヴァルト・イエーガー", "spirit", 4, "green")
    verify(C006, "ムゲンドラゴン", "spirit", 4, "green")
    verify(C007, "グラディタイガー", "spirit", 5, "green")
    verify(U008, "アルティメット・ティガルド", "ultimate", 4, "green")
    verify(U009, "アルティメット・モノケイロス", "ultimate", 5, "green")
    verify(U010, "アルティメット・ジェン・フー", "ultimate", 6, "green")
    verify(N011, "クラウデッド高地", "nexus", 3, "green")
    verify(N012, "大地茂る大樹", "nexus", 4, "green")
    verify(M013, "トライアングルバースト", "magic", 3, "green")
    verify(M014, "ハイスタンピード", "magic", 4, "green")
    verify(M015, "ネオ・ハンドリバース", "magic", 5, "green")
    verify(M016, "ネオ・バインディングソーン", "magic", 7, "green")
    verify(UX01, "アルティメット・キングタウロス", "ultimate", 7, "green")
}
export const verifyParts = (): void => {
    verify(G1, "フライングミラージュ", "spirit", 1, "green")
    verify(G3, "ヘラクレス・ジオ", "spirit", 3, "green")
    verify(SOKU, "クイック・モスキー", "spirit", 1, "green")
    verify(ARMOR_G, "双子妖精フギン＆ムニン", "spirit", 1, "white")
    verify(SHIELD, "絶甲氷盾", "magic", 4, "white")
    verify(KEY, "キーリザード", "spirit", 1, "purple")
    verify(PENDO, "羽竜ペドペンナー", "spirit", 3, "red")
    verify(HEIKE, "最強武者グリーン・タウロス", "spirit", 4, "green")
    verify(MISSILE, "ミサイルモービル", "spirit", 1, "white")
    verify(DOUBLE, "雷帝エール・クレル", "spirit", 6, "red")
}

export const costCard = (c: number): string => ({ 3: B3, 4: B4, 5: B5, 6: B6, 7: B7 })[c as 3 | 4 | 5 | 6 | 7]
// 相手のデッキの上に card を置く（アルティメットのUトリガーで開くのは防御側のデッキ）
export const deckOf = (...cards: string[]): string[] => top(...cards)
export const deckLines = (card: string, extra: string[] = []): string[] => ["相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(card, ...extra)}`]

// 召喚条件「自分の緑スピリット1体以上」（008〜010・X01 共通）。ult＝cardId・name＝名前・cost＝印刷コスト
export function greenSpiritConditionScenes(ult: string, name: string, cost: number): void {
    // 緑のコスト1スピリット（緑シンボル1つで軽減1）のコア1個も支払いに使って召喚できる。リザーブは、軽減後のコスト−1個＋Lv3 の1個ぶん
    scenario({
        name: `sd22-${ult}-cond-ok`,
        start: { me: { spirits: [{ card: G1 }], hand: [ult], reserve: cost - 1 } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("フライングミラージュ"), count: 1 }] })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`, "自分.フライングミラージュ.場所: フィールド → なし", "自分.トラッシュ: なし → フライングミラージュ"],
        ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ|手札)$`),
    })
    // 赤のスピリットだけでは召喚できない
    scenario({
        name: `sd22-${ult}-cond-red`,
        start: { me: { spirits: [{ card: VAN }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
    // 緑のネクサスと自分の（赤の）アルティメットだけでは満たさない
    scenario({
        name: `sd22-${ult}-cond-nexus`,
        start: { me: { nexuses: [{ card: N011, cores: 0 }], ultimates: [{ card: OPP_U }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
}

// フラッシュ【神速】（手札のスピリット／アルティメットを、リザーブのコアだけで召喚する）。002・004・005・008 共通
// reduceN＝場の緑シンボルで軽減される数（アルティメットは緑スピリットが条件なので 1）。bp・level＝召喚直後の Lv と BP
export function sokuScenes(card: string, name: string, cost: number, o: { bp: number; ult?: boolean; level?: number }): void {
    const kind = o.ult ? "アルティメット" : "フィールド"
    const level = o.level ?? 1
    // 召喚条件の緑スピリット（アルティメットのときだけ）。軽減は緑1つぶん
    const cond = o.ult ? [{ card: G1, cores: 1, label: "条件の緑" }] : []
    const reduce = o.ult ? 1 : 0
    const attacker = { spirits: [{ card: R3, label: "攻撃役" }] }
    const src = { card: VAN, cores: 4, label: "場のコア" }
    const base = (me: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, me, opp: attacker })
    const born = [
        `自分.手札: ${name} → なし`, `自分.${name}.場所: なし → ${kind}`, `自分.${name}.疲労: なし → false`,
        `自分.${name}.コア: なし → 1`, `自分.${name}.Lv: なし → ${level}`, `自分.${name}.BP: なし → ${o.bp}`,
    ]
    // 動く：相手のアタックのフラッシュで、リザーブだけで召喚できる（場のコアには手を付けない）
    scenario({
        name: `sd22-${card}-soku-ok`,
        start: base({ hand: [card], reserve: cost - reduce + 1, spirits: [...cond, src] }),
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
        },
        expect: [...born, "相手.攻撃役.疲労: false → true"],
        ignore: NOISE,
    })
    // 動かない：リザーブが足りない（場のコアなら足りる）と召喚できない
    scenario({
        name: `sd22-${card}-soku-short`,
        start: base({ hand: [card], reserve: 0, spirits: [...cond, src] }),
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.actRejected("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
        },
        expect: ["相手.攻撃役.疲労: false → true"],
        ignore: NOISE,
    })
}
export type { ScenarioCtx }
