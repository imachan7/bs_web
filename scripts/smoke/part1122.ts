// smoke パート1122（SD26 赤 007・008・X01：処理順の表 SD26_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert } from "./helpers"
import {
    B3, B4, B6, B7, BRAVE3, C002, C006, C007, C008, C009, C010, CX01, N002, N007, N008, NX01, NOISE, RYU, SJ13, SWORD_SP, VAN,
    ans, bpNow, cardPick, cost1SpiritConditionScenes, deckLines, foe, foeName, foeUlt, foeUltName, gone, newUnit, nm, pick, redSpiritConditionScenes, scenario, tired, verifyParts, verifySD26,
} from "./sd26red"
import type { InstanceSpec, ScenarioCtx } from "./sd26red"

console.log("=== 前提: カードの機械確認 ===")
verifySD26()
verifyParts()

const atkU = (t: ScenarioCtx, name: string): void => t.act("me", { type: "attack", instanceId: t.id(name) })

// ---- 007 リューマン・スカイハイ（コスト4・Lv3＝1コア BP5000／Lv4＝3コア 9000） ----
console.log("=== 007-1 召喚条件：自分のコスト1以上のスピリット1体以上 ===")
cost1SpiritConditionScenes(C007, N007, 4)

const u7 = (cores: number, opp: Record<string, unknown>, interactive = false) => ({ phase: "attack" as const, interactive, me: { ultimates: [{ card: C007, cores }] }, opp })
const T7 = tired("自分", N007)
const blockFlow = (t: ScenarioCtx): void => {
    atkU(t, N007)
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
    t.closeFlash()
}
console.log("=== 007-2 動く：Lv3 のアタック時、コスト3の札でヒットし BP+10000（5000 → 15000）。BP12000 のブロッカーに勝つ ===")
scenario({
    name: "sd26-007-2-hit-win",
    start: u7(1, { deck: [B3, ...Array(39).fill(VAN)], spirits: [{ card: foe(12000), label: "ブロッカー" }] }),
    steps: blockFlow,
    expect: [T7, ...deckLines(B3, [foe(12000)]), gone("相手", "ブロッカー")],
    ignore: NOISE,
})
console.log("=== 007-2 動かない：コスト4の札ではヒットせず BP5000 のまま、BP12000 のブロッカーに負けて破壊される ===")
scenario({
    name: "sd26-007-2-miss-lose",
    start: u7(1, { deck: [B4, ...Array(39).fill(VAN)], spirits: [{ card: foe(12000), label: "ブロッカー" }] }),
    steps: blockFlow,
    expect: [gone("自分", N007, "アルティメット"), `自分.トラッシュ: なし → ${N007}`, "相手.ブロッカー.疲労: false → true", ...deckLines(B4)],
    ignore: NOISE,
})
console.log("=== 007-2 動く：ブロックされなかったアタックでもヒットすれば BP+10000（バトルが終われば戻る） ===")
scenario({
    name: "sd26-007-2-unblocked",
    start: u7(1, { deck: [B3, ...Array(39).fill(VAN)] }),
    steps(t) {
        atkU(t, N007)
        t.closeFlash()
        assert(bpNow(t, `自分.${N007}`) === 15000, "ブロック宣言の時点で BP15000")
        t.act("opp", { type: "takeLife" })
    },
    expect: [T7, ...deckLines(B3), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 007-2 動かない：相手のデッキが0枚ならヒットせず、BP12000 のブロッカーに負ける ===")
scenario({
    name: "sd26-007-2-empty",
    start: u7(1, { deck: [], spirits: [{ card: foe(12000), label: "ブロッカー" }] }),
    steps: blockFlow,
    expect: [gone("自分", N007, "アルティメット"), `自分.トラッシュ: なし → ${N007}`, "相手.ブロッカー.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 007-2 動く：Lv4（BP9000）でもヒットで +10000。BP18000 のブロッカーに勝つ ===")
scenario({
    name: "sd26-007-2-lv4",
    start: u7(3, { deck: [B3, ...Array(39).fill(VAN)], spirits: [{ card: foe(18000), label: "ブロッカー" }] }),
    steps: blockFlow,
    expect: [T7, ...deckLines(B3, [foe(18000)]), gone("相手", "ブロッカー"), "自分.デッキ枚数: 40 → 39", "自分.手札: なし → ロクケラトプス"],
    ignore: NOISE,
})
console.log("=== 007-2 動く：相手のアタックをブロックしたときにも行い、ヒットなら BP+10000 で攻撃側に勝つ ===")
scenario({
    name: "sd26-007-2-on-block",
    start: { turn: "opp", phase: "attack", me: { ultimates: [{ card: C007, cores: 1 }] }, opp: { deck: [B3, ...Array(39).fill(VAN)], spirits: [{ card: foe(12000), label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(N007) })
        t.closeFlash()
    },
    expect: [T7, ...deckLines(B3, [foe(12000)]), gone("相手", "攻撃役")],
    ignore: NOISE,
})

// 007-3：Lv4『自分のアタックステップ』名前に「リューマン」の自分のスピリット/アルティメットがアタックしたとき1枚引く。重複しない
const draw1 = [`自分.手札: なし → ${nm(VAN)}`, "自分.デッキ枚数: 40 → 39"]
const mk3 = (me: Record<string, unknown>, opp: Record<string, unknown> = { deck: [] }) => ({ phase: "attack" as const, me, opp })
console.log("=== 007-3 動く：Lv4 で名前に「リューマン」のスピリットがアタックすると1枚引く ===")
scenario({
    name: "sd26-007-3-spirit",
    start: mk3({ spirits: [{ card: RYU, label: "リューマン" }], ultimates: [{ card: C007, cores: 3 }] }),
    steps: (t) => atkU(t, "リューマン"),
    expect: [tired("自分", "リューマン"), ...draw1],
    ignore: NOISE,
})
console.log("=== 007-3 動く：このアルティメット自身のアタックでも1枚引く ===")
scenario({
    name: "sd26-007-3-self",
    start: mk3({ ultimates: [{ card: C007, cores: 3 }] }),
    steps: (t) => atkU(t, N007),
    expect: [T7, ...draw1],
    ignore: NOISE,
})
console.log("=== 007-3 動かない：Lv3 では引かない ===")
scenario({
    name: "sd26-007-3-lv3",
    start: mk3({ spirits: [{ card: RYU, label: "リューマン" }], ultimates: [{ card: C007, cores: 1 }] }),
    steps: (t) => atkU(t, "リューマン"),
    expect: [tired("自分", "リューマン")],
    ignore: NOISE,
})
console.log("=== 007-3 動かない：名前に「リューマン」が無いアタッカーでは引かない ===")
scenario({
    name: "sd26-007-3-other",
    start: mk3({ spirits: [{ card: VAN, label: "他" }], ultimates: [{ card: C007, cores: 3 }] }),
    steps: (t) => atkU(t, "他"),
    expect: [tired("自分", "他")],
    ignore: NOISE,
})
console.log("=== 007-3 動かない：相手の「リューマン」のアタックでは引かない ===")
scenario({
    name: "sd26-007-3-opp",
    start: { turn: "opp", phase: "attack", me: { ultimates: [{ card: C007, cores: 3 }] }, opp: { spirits: [{ card: RYU, label: "敵リューマン" }] } },
    steps: (t) => t.act("opp", { type: "attack", instanceId: t.id("敵リューマン") }),
    expect: [tired("相手", "敵リューマン")],
    ignore: NOISE,
})
console.log("=== 007-3 動かない：Lv4 の効果が2つあっても、1回のアタックで引くのは1枚（重複しない） ===")
scenario({
    name: "sd26-007-3-stack",
    start: mk3({ spirits: [{ card: RYU, label: "リューマン" }], ultimates: [{ card: C007, cores: 3, label: "U1" }, { card: C007, cores: 3, label: "U2" }] }),
    steps: (t) => atkU(t, "リューマン"),
    expect: [tired("自分", "リューマン"), ...draw1],
    ignore: NOISE,
})

// ---- 008 アルティメット・ドラコレックス（コスト5・Lv3＝1コア BP7000／Lv4＝3コア 11000／Lv5＝5コア 15000） ----
console.log("=== 008-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(C008, N008, 5)

const sum8 = (trash: string[]) => ({ interactive: true, me: { hand: [C008], spirits: [{ card: VAN }], trash } })
const ign8 = new RegExp(`リザーブ|トラッシュのコア|^自分\\.${N008}\\.(疲労|コア|Lv|BP)$|^自分\\.ロクケラトプス\\.(疲労|コア)$`)
const summonU = (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0 })
console.log("=== 008-2 動く：召喚時、トラッシュの剣刃のブレイヴ1枚を手札に戻す ===")
scenario({
    name: "sd26-008-2-one",
    start: sum8([C009]),
    steps: summonU,
    expect: [`自分.手札: ${nm(C008)} → ${nm(C009)}`, `自分.トラッシュ: ${nm(C009)} → なし`, `自分.${N008}.場所: なし → アルティメット`],
    ignore: ign8,
})
console.log("=== 008-2 動く：2枚あれば自分が選ぶ（2枚目を選ぶ） ===")
scenario({
    name: "sd26-008-2-choose",
    start: sum8([SJ13, C009]),
    steps(t) {
        summonU(t)
        ans(t, cardPick(1))
    },
    expect: [`自分.手札: ${nm(C008)} → ${nm(C009)}`, `自分.トラッシュ: ${nm(SJ13, C009)} → ${nm(SJ13)}`, `自分.${N008}.場所: なし → アルティメット`],
    ignore: ign8,
})
console.log("=== 008-2 動かない：剣刃のスピリットや別系統のブレイヴしか無ければ不発 ===")
scenario({
    name: "sd26-008-2-none",
    start: sum8([SWORD_SP, BRAVE3]),
    steps: summonU,
    expect: [`自分.手札: ${nm(C008)} → なし`, `自分.${N008}.場所: なし → アルティメット`],
    ignore: ign8,
})
console.log("=== 008-2 動かない：トラッシュが空なら不発 ===")
scenario({
    name: "sd26-008-2-empty",
    start: sum8([]),
    steps: summonU,
    expect: [`自分.手札: ${nm(C008)} → なし`, `自分.${N008}.場所: なし → アルティメット`],
    ignore: ign8,
})

// 008-3：【合体時】Lv4･Lv5『このアルティメットの合体アタック時』Uトリガーがヒットしたとき、BP10000以下の相手のスピリット/アルティメット1体を破壊する
// ブレイヴ（火槍アルタイル・コスト2）が合体していると合計コスト7。コスト6の札でヒット・コスト7の札はヒットしない
const u8 = (opp: Record<string, unknown>, o: { cores?: number; brave?: boolean; extra?: InstanceSpec[] } = {}) => ({
    phase: "attack" as const,
    interactive: true,
    me: { ultimates: [{ card: C008, cores: o.cores ?? 3, ...(o.brave === false ? {} : { brave: { card: C009 } }) }, ...(o.extra ?? [])] },
    opp,
})
const T8 = tired("自分", N008)
const top8 = (c: string) => [c, ...Array(39).fill(VAN)]
console.log("=== 008-3 動く：合体アタックでヒットし、BP10000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd26-008-3-spirit",
    start: u8({ deck: top8(B6), spirits: [{ card: foe(10000), label: "対象" }] }),
    steps: (t) => atkU(t, N008),
    expect: [T8, ...deckLines(B6, [foe(10000)]), gone("相手", "対象")],
    ignore: NOISE,
})
console.log("=== 008-3 動く：相手のアルティメット（BP10000）も選べる。スピリットと両方いれば選んだほうだけ ===")
scenario({
    name: "sd26-008-3-ult",
    start: u8({ deck: top8(B6), spirits: [{ card: foe(10000), label: "対象" }], ultimates: [{ card: foeUlt(10000), label: "相手のU" }] }),
    steps(t) {
        atkU(t, N008)
        ans(t, pick(t, "相手のU"))
    },
    expect: [T8, ...deckLines(B6, [foeUlt(10000)]), gone("相手", "相手のU", "アルティメット")],
    ignore: NOISE,
})
console.log("=== 008-3 動かない：BP11000 の相手しかいなければ不発 ===")
scenario({
    name: "sd26-008-3-high",
    start: u8({ deck: top8(B6), spirits: [{ card: foe(11000), label: "対象" }] }),
    steps: (t) => atkU(t, N008),
    expect: [T8, ...deckLines(B6)],
    ignore: NOISE,
})
console.log("=== 008-3 動かない：合計コスト7 なのでコスト7の札ではヒットしない ===")
scenario({
    name: "sd26-008-3-miss",
    start: u8({ deck: top8(B7), spirits: [{ card: foe(10000), label: "対象" }] }),
    steps: (t) => atkU(t, N008),
    expect: [T8, ...deckLines(B7)],
    ignore: NOISE,
})
console.log("=== 008-3 動かない：合体していないアタックでは行わない（デッキの上は置かれない） ===")
scenario({
    name: "sd26-008-3-no-brave",
    start: u8({ deck: top8(B3), spirits: [{ card: foe(10000), label: "対象" }] }, { brave: false }),
    steps: (t) => atkU(t, N008),
    expect: [T8],
    ignore: NOISE,
})
console.log("=== 008-3 動かない：Lv3 では行わない ===")
scenario({
    name: "sd26-008-3-lv3",
    start: u8({ deck: top8(B3), spirits: [{ card: foe(10000), label: "対象" }] }, { cores: 1 }),
    steps: (t) => atkU(t, N008),
    expect: [T8],
    ignore: NOISE,
})
console.log("=== 008-3 動く：自分の 006 が Lv4 なら破壊の上限が +2000 で、BP12000 まで破壊できる ===")
scenario({
    name: "sd26-008-3-006",
    start: u8({ deck: top8(B6), spirits: [{ card: foe(12000), label: "対象" }] }, { extra: [{ card: C006, cores: 2, label: "ヴルム" }] }),
    steps: (t) => atkU(t, N008),
    expect: [T8, ...deckLines(B6, [foe(12000)]), gone("相手", "対象")],
    ignore: NOISE,
})

// ---- X01 アルティメット・アーク（コスト7・Lv3＝1コア BP11000／Lv4＝3コア 15000／Lv5＝4コア 21000） ----
console.log("=== X01-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(CX01, NX01, 7)

const uX = (cores: number, opp: Record<string, unknown>, o: { brave?: string; extra?: InstanceSpec[]; me?: Record<string, unknown> } = {}) => ({
    phase: "attack" as const,
    interactive: true,
    me: { ultimates: [{ card: CX01, cores, ...(o.brave ? { brave: { card: o.brave } } : {}) }, ...(o.extra ?? [])], ...(o.me ?? {}) },
    opp,
})
const TX = tired("自分", NX01)
console.log("=== X01-2 動く：合体している間は赤のシンボル1つが加わり、ライフを2減らす（極と赤） ===")
scenario({
    name: "sd26-X01-2-life2",
    start: uX(1, {}, { brave: C010 }),
    steps(t) {
        atkU(t, NX01)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [TX, "相手.ライフ: 5 → 3"],
    ignore: NOISE,
})
console.log("=== X01-2 動かない：合体していなければライフは1しか減らない ===")
scenario({
    name: "sd26-X01-2-life1",
    start: uX(1, {}),
    steps(t) {
        atkU(t, NX01)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [TX, "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== X01-2 動く：合体中の赤シンボルは召喚の軽減に使える（コスト3の赤スピリットがリザーブ3で召喚できる） ===")
scenario({
    name: "sd26-X01-2-reduce",
    start: { me: { ultimates: [{ card: CX01, cores: 1, brave: { card: C010 } }], hand: [C002], reserve: 3 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${nm(C002)} → なし`, `自分.${N002}.場所: なし → フィールド`],
    ignore: newUnit(N002, `^自分\\.${N002}\\.BP$|^自分\\.${NX01}\\.`),
})
console.log("=== X01-2 動かない：合体していなければ軽減できず、同じリザーブ3では召喚できない ===")
scenario({
    name: "sd26-X01-2-no-reduce",
    start: { me: { ultimates: [{ card: CX01, cores: 1 }], hand: [C002], reserve: 3 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})

// X01-3：Lv4･Lv5 アタック時 Uトリガーがヒット → BP7000以下の相手のスピリット1体を破壊。合体時はかわりに BP15000以下の相手のスピリット/アルティメット1体
console.log("=== X01-3 動く：合体していないとき、コスト6の札でヒットし BP7000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd26-X01-3-spirit",
    start: uX(3, { deck: top8(B6), spirits: [{ card: foe(7000), label: "対象" }] }),
    steps: (t) => atkU(t, NX01),
    expect: [TX, ...deckLines(B6, [foe(7000)]), gone("相手", "対象")],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：BP8000 しかいなければ不発 ===")
scenario({
    name: "sd26-X01-3-high",
    start: uX(3, { deck: top8(B6), spirits: [{ card: foe(8000), label: "対象" }] }),
    steps: (t) => atkU(t, NX01),
    expect: [TX, ...deckLines(B6)],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：合体していなければ相手のアルティメットは選べない ===")
scenario({
    name: "sd26-X01-3-ult",
    start: uX(3, { deck: top8(B6), ultimates: [{ card: foeUlt(3000), label: "相手のU" }] }),
    steps: (t) => atkU(t, NX01),
    expect: [TX, ...deckLines(B6)],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：コスト7の札ではヒットしない ===")
scenario({
    name: "sd26-X01-3-miss",
    start: uX(3, { deck: top8(B7), spirits: [{ card: foe(7000), label: "対象" }] }),
    steps: (t) => atkU(t, NX01),
    expect: [TX, ...deckLines(B7)],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：Lv3 では行わない ===")
scenario({
    name: "sd26-X01-3-lv3",
    start: uX(1, { deck: top8(B3), spirits: [{ card: foe(7000), label: "対象" }] }),
    steps: (t) => atkU(t, NX01),
    expect: [TX],
    ignore: NOISE,
})
console.log("=== X01-3 動く：合体時は「かわりに」BP15000以下のスピリット1体を破壊する（合計コスト9なのでコスト7の札でもヒット） ===")
scenario({
    name: "sd26-X01-3-combined-spirit",
    start: uX(3, { deck: top8(B7), spirits: [{ card: foe(15000), label: "対象" }] }, { brave: C009 }),
    steps: (t) => atkU(t, NX01),
    expect: [TX, ...deckLines(B7, [foe(15000)]), gone("相手", "対象")],
    ignore: NOISE,
})
console.log("=== X01-3 動く：合体時は相手のアルティメット（BP15000）も選べる ===")
scenario({
    name: "sd26-X01-3-combined-ult",
    start: uX(3, { deck: top8(B7), ultimates: [{ card: foeUlt(15000), label: "相手のU" }] }, { brave: C009 }),
    steps: (t) => atkU(t, NX01),
    expect: [TX, ...deckLines(B7, [foeUlt(15000)]), gone("相手", "相手のU", "アルティメット")],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：合体時は BP7000 と BP15000 の両方は破壊しない（かわりに。1体だけ） ===")
scenario({
    name: "sd26-X01-3-combined-one",
    start: uX(3, { deck: top8(B7), spirits: [{ card: foe(7000), label: "小" }, { card: foe(15000), label: "大" }] }, { brave: C009 }),
    steps(t) {
        atkU(t, NX01)
        ans(t, pick(t, "大"))
    },
    expect: [TX, ...deckLines(B7, [foe(15000)]), gone("相手", "大")],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：合体時でも BP16000 は破壊できない ===")
scenario({
    name: "sd26-X01-3-combined-high",
    start: uX(3, { deck: top8(B7), spirits: [{ card: foe(16000), label: "対象" }] }, { brave: C009 }),
    steps: (t) => atkU(t, NX01),
    expect: [TX, ...deckLines(B7)],
    ignore: NOISE,
})
console.log("=== X01-3 動く：自分の 006 が Lv4 なら上限が +2000（BP9000 まで） ===")
scenario({
    name: "sd26-X01-3-006",
    start: uX(3, { deck: top8(B6), spirits: [{ card: foe(9000), label: "対象" }] }, { extra: [{ card: C006, cores: 2, label: "ヴルム" }] }),
    steps: (t) => atkU(t, NX01),
    expect: [TX, ...deckLines(B6, [foe(9000)]), gone("相手", "対象")],
    ignore: NOISE,
})

void [B4, foeName, foeUltName]
console.log("すべてのチェックに合格しました 🎉（part1122）")
