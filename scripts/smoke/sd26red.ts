// SD26（赤）の期待値テストの共通部品。part1120〜1124 が使う。処理順の表は docs/design/SD26_PLAN_red.md（ult-plans ワークツリー）
import { effectiveBp, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { InstanceSpec, ScenarioCtx } from "./scenario"
import { B1, B2, B3, B4, B5, B6, B7, BRAVE3, NOISE, VAN, ans, costCard, deckLines, foe, foeName, foeUlt, foeUltName, gone, nm, pick, pickOption, skip, tired, top, tryAns, verify, yes, PAY, LOWU, OPP_U, FLAME, RATA, redSpiritConditionScenes } from "./sd25red"
import { castAfterBlock } from "./sd20white"
import { DOUBLE, N011 as RED_NEXUS } from "./sd19red"

export { B1, B2, B3, B4, B5, B6, B7, BRAVE3, NOISE, VAN, ans, costCard, deckLines, foe, foeName, foeUlt, foeUltName, gone, nm, pick, pickOption, skip, tired, top, tryAns, verify, yes, PAY, LOWU, OPP_U, FLAME, RATA, redSpiritConditionScenes, castAfterBlock, DOUBLE, RED_NEXUS, scenario }
export type { InstanceSpec, ScenarioCtx }

export const C001 = "SD26-001"
export const C002 = "SD26-002"
export const C003 = "SD26-003"
export const C004 = "SD26-004"
export const C005 = "SD26-005"
export const C006 = "SD26-006"
export const C007 = "SD26-007"
export const C008 = "SD26-008"
export const C009 = "SD26-009"
export const C010 = "SD26-010"
export const C011 = "SD26-011"
export const C012 = "SD26-012"
export const C013 = "SD26-013"
export const C014 = "SD26-014"
export const C015 = "SD26-015"
export const CX01 = "SD26-X01"
export const CX02 = "SD26-X02"

export const N001 = "スラスト・シェパード"
export const N002 = "リューマン・チャージャー"
export const N003 = "リューマン・ウィソード"
export const N004 = "リューマン・リベリオン"
export const N005 = "テスタロッサ・ドラゴン"
export const N006 = "アルティメット・ブロンズ・ヴルム"
export const N007 = "リューマン・スカイハイ"
export const N008 = "アルティメット・ドラコレックス"
export const N009 = "火槍アルタイル"
export const N010 = "炎星斧エルナト"
export const N011 = "燃える竜人の聖地"
export const N012 = "大旗艦ドラグニック"
export const N013 = "フェイタルドロー"
export const N014 = "ドラゴニックウォール"
export const N015 = "サンブレイカー"
export const NX01 = "アルティメット・アーク"
export const NX02 = "太陽神剣ソルキャリバー"

// 実在の部品カード
export const RYU = "SD19-003" // ルーキー・リューマン（赤・コスト2・Lv1 BP2000・Lv2 3000）。名前に「リューマン」
export const SD19_U009 = "SD19-009" // ドラグノ究極兵（赤アルティメット・コスト5・Lv3 BP8000・Uトリガー：ヒットで「相手は可能ならブロックする」）
export const SD19_U010 = "SD19-010" // アルティメット・マ・グー（赤アルティメット・コスト6・召喚時：BP6000以下の相手のスピリット1体を破壊）
export const SD19_U008 = "SD19-008" // アルティメット・ゴラドン（赤アルティメット・コスト4）
export const SD25_U005 = "SD25-005" // アルティメット・シュリケラプトル（赤アルティメット・コスト5）
export const SD23_U008 = "SD23-008" // アルティメット・クレイオ（黄アルティメット・コスト2）
export const SD19_U010_NAME = "アルティメット・マ・グー"
export const ENHANCE = "SD10-001" // ライト・ブレイドラ（赤・コスト0・Lv1〜Lv3【強化】：アルティメット以外の「BP破壊効果」の上限+1000）
export const SJ13 = "SJ13-01" // 双炎剣ブレイズ・エッジ（赤ブレイヴ・コスト4・系統：剣刃）
export const X03 = "BS15-X03" // 鳥武帝スザクロス・ソウソー（緑・コスト8・Lv1 BP6000・『バトル時』相手はバーストを発動できない）
export const R0 = "BS01-001" // ゴラドン（赤・コスト0）
export const WGUN = "BS01-074" // バーサーカー・ガン（白・コスト1）
export const R3 = "BS01-008" // メタルバーン（赤・コスト3・Lv1 BP3000・効果なし）。合体条件「コスト3以上」を満たす効果なしの赤スピリット役

export const verifySD26 = (): void => {
    verify(C001, N001, "spirit", 1, "red")
    verify(C002, N002, "spirit", 3, "red")
    verify(C003, N003, "spirit", 4, "red")
    verify(C004, N004, "spirit", 5, "red")
    verify(C005, N005, "spirit", 6, "red")
    verify(C006, N006, "ultimate", 3, "red")
    verify(C007, N007, "ultimate", 4, "red")
    verify(C008, N008, "ultimate", 5, "red")
    verify(C009, N009, "brave", 2, "red")
    verify(C010, N010, "brave", 4, "red")
    verify(C011, N011, "nexus", 3, "red")
    verify(C012, N012, "nexus", 4, "red")
    verify(C013, N013, "magic", 4, "red")
    verify(C014, N014, "magic", 4, "red")
    verify(C015, N015, "magic", 5, "red")
    verify(CX01, NX01, "ultimate", 7, "red")
    verify(CX02, NX02, "brave", 5, "red")
}
export const verifyParts = (): void => {
    verify(RYU, "ルーキー・リューマン", "spirit", 2, "red")
    verify(SD19_U009, "ドラグノ究極兵", "ultimate", 5, "red")
    verify(SD19_U010, SD19_U010_NAME, "ultimate", 6, "red")
    verify(SD19_U008, "アルティメット・ゴラドン", "ultimate", 4, "red")
    verify(SD25_U005, "アルティメット・シュリケラプトル", "ultimate", 5, "red")
    verify(SD23_U008, "アルティメット・クレイオ", "ultimate", 2, "yellow")
    verify(ENHANCE, "ライト・ブレイドラ", "spirit", 0, "red")
    verify(SJ13, "双炎剣ブレイズ・エッジ", "brave", 4, "red")
    verify(X03, "鳥武帝スザクロス・ソウソー", "spirit", 8, "green")
    verify(R0, "ゴラドン", "spirit", 0, "red")
    verify(WGUN, "バーサーカー・ガン", "spirit", 1, "white")
    verify(R3, "メタルバーン", "spirit", 3, "red")
    verify(DOUBLE, "雷帝エール・クレル", "spirit", 6, "red")
    verify(RED_NEXUS, "狩る者の集落", "nexus", 3, "red")
    verify(FLAME, "フレイムサイクロン", "magic", 5, "red")
    verify(BRAVE3, "剣鎧竜バスター・ドラゴン", "brave", 3, "red")
    verify(B2, "暴れトロル", "spirit", 2, "blue")
    verify(B3, "人馬巨兵ダンストン", "spirit", 3, "blue")
    verify(B4, "ディープ・アーノルド", "spirit", 4, "blue")
    verify(B5, "戦闘獣バン・ファロー", "spirit", 5, "blue")
    verify(B6, "ミスリル・ゴレム", "spirit", 6, "blue")
    verify(B7, "虎拳士タイガ", "spirit", 7, "blue")
}

// ---- テスト用の偽カード ----
// 系統「剣刃」のスピリット（「剣刃のブレイヴカード」に当たらないことの確認用）
export const SWORD_SP = "TEST-SWORD-SPIRIT"
CARD_DB.set(SWORD_SP, { ...getCard(VAN), cardId: SWORD_SP, name: "剣刃のスピリット", family: ["剣刃"], effects: [] } as never)
// BP0・効果なしのブレイヴ（合体で BP を動かさず、効果だけを見る）
export const BRAVE0 = "TEST-BRAVE-BP0"
CARD_DB.set(BRAVE0, { ...getCard(BRAVE3), cardId: BRAVE0, name: "無BPブレイヴ", cost: 0, levels: [{ level: 1, cores: 1, bp: 0 }], braveLevels: [{ level: 1, cores: 0, bp: 0 }], braveCondition: { kind: ["spirit", "ultimate"] }, effects: [] } as never)
export const NBRAVE0 = "無BPブレイヴ"

// 場の個体の今の BP（場面の途中で見る）
export const bpNow = (t: ScenarioCtx, label: string): number => effectiveBp(t.state, label.startsWith("相手.") ? t.opp : t.me, t.inst(label))
// 召喚した個体の付随（疲労・コア・Lv）は本題でないので外す
export const newUnit = (name: string, extra = ""): RegExp => new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv)$${extra ? "|" + extra : ""}`)
// 選択待ちが残っている間、持ち主として list を順に試して答える（待ちの形が実装で決まる場面用。最大 n 回）
export function drain(t: ScenarioCtx, n: number, ...list: Parameters<typeof tryAns>[1][]): void {
    for (let i = 0; i < n && t.state.pendingChoice; i++) tryAns(t, ...list)
}
export const cardPick = (index: number) => ({ type: "resolveChoice" as const, cardIndex: index })

// 召喚条件「自分のコスト1以上のスピリット1体以上」（007）。赤のコスト1スピリットのコア1個も支払いに使って召喚できる
export function cost1SpiritConditionScenes(ult: string, name: string, cost: number): void {
    scenario({
        name: `sd26-${ult}-cond-ok`,
        start: { me: { spirits: [{ card: VAN }], hand: [ult], reserve: cost - 1 } },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("ロクケラトプス"), count: 1 }] })
        },
        expect: [`自分.手札: ${name} → なし`, `自分.${name}.場所: なし → アルティメット`, "自分.ロクケラトプス.場所: フィールド → なし", "自分.トラッシュ: なし → ロクケラトプス"],
        ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${name}\\.(疲労|コア|Lv|BP)$|^相手\\.(デッキ枚数|トラッシュ)$`),
    })
    scenario({
        name: `sd26-${ult}-cond-cost0`,
        start: { me: { spirits: [{ card: R0 }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
    scenario({
        name: `sd26-${ult}-cond-ult-only`,
        start: { me: { ultimates: [{ card: OPP_U }], hand: [ult] } },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0 })
        },
        expect: [],
    })
}

export interface UBlock {
    ult: string
    name: string
    hitCost: number // この印刷コストの札を置けばヒット（コスト＜アルティメットの今のコスト）
    cores: number // Uトリガーを行うレベルのコア数
    suffix?: string
}
// 「Uトリガーがヒットしたとき、相手は可能ならブロックする。ただし、アルティメットはブロックしなくてもよい。相手のスピリットにブロックされたら、相手のライフのコア1個を相手のリザーブに置く」（006-2）
// SD19 の uTriggerScenes と同じ場面。hitCost が 3 未満でも使えるよう、コスト別の札は sd23yellow の costCard（0〜7）を使う
export function uBlockScenes(o: UBlock): void {
    const { ult, name, cores } = o
    const sfx = o.suffix ?? ""
    const hitCard = costCard(o.hitCost)
    const missCard = costCard(o.hitCost + 1)
    const atk = (t: ScenarioCtx): void => {
        t.act("me", { type: "attack", instanceId: t.id(name) })
    }
    const base = (opp: Record<string, unknown>) => ({ phase: "attack" as const, me: { ultimates: [{ card: ult, cores }] }, opp })
    const T = `自分.${name}.疲労: false → true`
    scenario({
        name: `sd26-${ult}${sfx}-hit`,
        start: base({ deck: top(hitCard), spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.actRejected("opp", { type: "takeLife" })
            t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
            t.closeFlash()
        },
        expect: [T, ...deckLines(hitCard, [VAN]), "相手.ブロッカー.場所: フィールド → なし", "相手.ライフ: 5 → 4"],
        ignore: NOISE,
    })
    scenario({
        name: `sd26-${ult}${sfx}-hit-armor`,
        start: base({ deck: top(hitCard), spirits: [{ card: RATA }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.actRejected("opp", { type: "takeLife" })
            t.act("opp", { type: "block", instanceId: t.id("ラタトスカ") })
            t.closeFlash()
        },
        expect: [T, ...deckLines(hitCard, [RATA]), "相手.ラタトスカ.場所: フィールド → なし", "相手.ライフ: 5 → 4"],
        ignore: NOISE,
    })
    scenario({
        name: `sd26-${ult}${sfx}-miss`,
        start: base({ deck: top(missCard), spirits: [{ card: VAN, label: "ブロッカー" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [T, ...deckLines(missCard), "相手.ライフ: 5 → 4"],
        ignore: NOISE,
    })
    scenario({
        name: `sd26-${ult}${sfx}-ult-block`,
        start: base({ deck: top(hitCard), ultimates: [{ card: LOWU, label: "相手のU" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("相手のU") })
            t.closeFlash()
        },
        expect: [T, ...deckLines(hitCard, [LOWU]), "相手.相手のU.場所: アルティメット → なし"],
        ignore: NOISE,
    })
    scenario({
        name: `sd26-${ult}${sfx}-ult-only-no-duty`,
        start: base({ deck: top(hitCard), ultimates: [{ card: LOWU, label: "相手のU" }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [T, ...deckLines(hitCard), "相手.ライフ: 5 → 4"],
        ignore: NOISE,
    })
    scenario({
        name: `sd26-${ult}${sfx}-rested-no-duty`,
        start: base({ deck: top(hitCard), spirits: [{ card: VAN, rested: true }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [T, ...deckLines(hitCard), "相手.ライフ: 5 → 4"],
        ignore: NOISE,
    })
    scenario({
        name: `sd26-${ult}${sfx}-empty-deck`,
        start: base({ deck: [], spirits: [{ card: VAN }] }),
        steps(t) {
            atk(t)
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
        },
        expect: [T, "相手.ライフ: 5 → 4"],
        ignore: NOISE,
    })
}

// ブレイヴの合体条件の場面。brave＝スピリット状態で場にいるブレイヴ（cardId・名前）。ok の host に合体できる／ng の host には合体できない
export interface Host {
    card: string
    name: string
    kind: "spirit" | "ultimate"
    cores?: number
}
export function combineScenes(brave: string, braveName: string, ok: Host[], ng: Host[]): void {
    const side = (h: Host) => ({ spirits: [{ card: brave, label: braveName }, ...(h.kind === "spirit" ? [{ card: h.card, label: "host", cores: h.cores ?? 1 }] : [])], ultimates: h.kind === "ultimate" ? [{ card: h.card, label: "host", cores: h.cores ?? 1 }] : [] })
    const ign = new RegExp(`リザーブ|トラッシュのコア|^自分\\.(${braveName}|host)\\.(疲労|コア|Lv|BP)$`)
    for (const h of ok) {
        scenario({
            name: `sd26-${brave}-combine-ok-${h.card}`,
            start: { me: side(h) },
            steps(t) {
                t.act("me", { type: "combineBrave", braveInstanceId: t.id(braveName), hostInstanceId: t.id("host") })
            },
            expect: [`自分.${braveName}.場所: フィールド → 合体`],
            ignore: ign,
        })
    }
    for (const h of ng) {
        scenario({
            name: `sd26-${brave}-combine-ng-${h.card}`,
            start: { me: side(h) },
            steps(t) {
                t.actRejected("me", { type: "combineBrave", braveInstanceId: t.id(braveName), hostInstanceId: t.id("host") })
            },
            expect: [],
        })
    }
}
