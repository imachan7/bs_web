// smoke パート1112（SD23 黄 010・X01：処理順の表 SD23_PLAN_yellow.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { CARD_DB } from "../../server/src/logic/GameState"
import { getCard } from "./helpers"
import { ANGEL, ARMOR_Y, B5, B6, B7, FLAME, LOWU, NOISE, T, U010, UX01, VAN, ans, costCard, deckLines, deckOf, foe, foeName, nm, pick, verifyParts, verifySD23, yellowSpiritConditionScenes } from "./sd23yellow"
import { M013, M014, M015, M016 } from "./sd22green"

console.log("=== 前提: カードの機械確認 ===")
verifySD23()
verifyParts()

// ---- 010 アルティメット・エクスシア（コスト6。Lv3＝1コア BP9000／Lv4＝2コア BP11000／Lv5＝4コア BP16000） ----
const UN10 = "アルティメット・エクスシア"
console.log("=== 010-1 召喚条件：自分の黄スピリット1体以上 ===")
yellowSpiritConditionScenes(U010, UN10, 6)
const u10 = (opp: Record<string, unknown>, me: Record<string, unknown> = {}, cores = 1) => ({
    phase: "attack" as const, interactive: true,
    me: { ultimates: [{ card: U010, cores }], ...me }, opp,
})
const atk10 = (t: ScenarioCtx): void => t.act("me", { type: "attack", instanceId: t.id(UN10) })
console.log("=== 010-2 動く：コスト5の札でヒット、BP9000 の相手のスピリットが BP-10000 で BP0 になって破壊される ===")
scenario({
    name: "sd23-010-destroy",
    start: u10({ deck: deckOf(B5), spirits: [{ card: foe(9000), label: "対象" }] }),
    steps: atk10,
    expect: [T(UN10), ...deckLines(B5, [foe(9000)]), "相手.対象.場所: フィールド → なし"],
    ignore: NOISE,
})
console.log("=== 010-2 動かない：コスト6の札ではヒットしない ===")
scenario({
    name: "sd23-010-miss",
    start: u10({ deck: deckOf(B6), spirits: [{ card: foe(9000), label: "対象" }] }),
    steps: atk10,
    expect: [T(UN10), ...deckLines(B6)],
    ignore: NOISE,
})
console.log("=== 010-2 動かない：BP11000 のスピリットを選ぶと BP1000 で破壊されない ===")
scenario({
    name: "sd23-010-bp11000",
    start: u10({ deck: deckOf(B5), spirits: [{ card: foe(11000), label: "対象" }] }),
    steps: atk10,
    expect: [T(UN10), ...deckLines(B5), "相手.対象.BP: 11000 → 1000"],
    ignore: NOISE,
})
console.log("=== 010-2 動かない：ヒット後に別の効果で BP0 にしても破壊されない ===")
scenario({
    name: "sd23-010-other-zero",
    start: u10({ deck: deckOf(B5), spirits: [{ card: foe(13000), label: "対象" }] }, { hand: [ANGEL] }),
    steps(t) {
        atk10(t)
        if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("対象") })
    },
    expect: [T(UN10), ...deckLines(B5), "自分.手札: エンジェリックプレッシャー → なし", "自分.トラッシュ: なし → エンジェリックプレッシャー", "相手.対象.BP: 13000 → 0"],
    ignore: NOISE,
})
console.log("=== 010-2 動かない：相手のアルティメットしかいなければ何も起きない ===")
scenario({
    name: "sd23-010-ult-only",
    start: u10({ deck: deckOf(B5), ultimates: [{ card: LOWU, label: "相手のU" }] }),
    steps: atk10,
    expect: [T(UN10), ...deckLines(B5)],
    ignore: NOISE,
})

// 010-3 光芒：Lv5（4コア）。相手のデッキは空（Uトリガーはヒットしない）。マジックはフレイムサイクロン（コスト5・軽減は赤赤で黄のアルティメットでは軽減されない）
const castFlame = (t: ScenarioCtx, target: string): void => {
    if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(target) })
}
const two = { deck: [], spirits: [{ card: foe(2000), label: "敵A" }, { card: foe(3000), label: "敵B" }] }
console.log("=== 010-3 動く：Lv5 でアタックしブロックされ、フラッシュ①で使ったマジック2枚がバトル終了時に手札に戻る ===")
scenario({
    name: "sd23-010-3-blocked",
    start: u10(two, { hand: [FLAME, FLAME] }, 4),
    steps(t) {
        atk10(t)
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("敵A") })
        castFlame(t, "敵B")
        castFlame(t, "敵A")
        t.closeFlash()
    },
    expect: [T(UN10), "自分.リザーブ: 10 → 0", "相手.敵A.場所: フィールド → なし", "相手.敵B.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(foe(2000), foe(3000))}`, "相手.リザーブ: 10 → 12"],
    ignore: /トラッシュのコア/,
})
console.log("=== 010-3 動く：ブロックされなかったアタックでも戻る ===")
scenario({
    name: "sd23-010-3-unblocked",
    start: u10(two, { hand: [FLAME, FLAME] }, 4),
    steps(t) {
        atk10(t)
        castFlame(t, "敵B")
        castFlame(t, "敵A")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [T(UN10), "自分.リザーブ: 10 → 0", "相手.敵A.場所: フィールド → なし", "相手.敵B.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(foe(2000), foe(3000))}`, "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 13"],
    ignore: /トラッシュのコア/,
})
console.log("=== 010-3 動かない：Lv4（2コア）では戻らない ===")
scenario({
    name: "sd23-010-3-lv4",
    start: u10({ deck: [], spirits: [{ card: foe(2000), label: "敵A" }] }, { hand: [FLAME] }, 2),
    steps(t) {
        atk10(t)
        castFlame(t, "敵A")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [T(UN10), "自分.手札: フレイムサイクロン → なし", "自分.トラッシュ: なし → フレイムサイクロン", "自分.リザーブ: 10 → 5", "相手.敵A.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(2000)}`, "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 12"],
    ignore: /トラッシュのコア/,
})
console.log("=== 010-3 動かない：相手が使ったマジックは戻らない ===")
scenario({
    name: "sd23-010-3-opp-magic",
    start: u10({ deck: [], hand: [ANGEL] }, { spirits: [{ card: VAN, label: "味方" }] }, 4),
    steps(t) {
        atk10(t)
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("味方") })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [T(UN10), "相手.手札: エンジェリックプレッシャー → なし", "相手.トラッシュ: なし → エンジェリックプレッシャー", "自分.味方.BP: 1000 → 0", "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 010-3 動かない：このバトルの前に使ったマジックは戻らない（先に別のスピリットのアタックで使う） ===")
scenario({
    name: "sd23-010-3-before",
    start: { phase: "attack", interactive: true, me: { ultimates: [{ card: U010, cores: 4 }], spirits: [{ card: VAN, label: "先鋒" }], hand: [FLAME] }, opp: { deck: [], spirits: [{ card: foe(500), label: "敵A" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("先鋒") })
        castFlame(t, "敵A")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        atk10(t)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: ["自分.先鋒.疲労: false → true", T(UN10), "自分.手札: フレイムサイクロン → なし", "自分.トラッシュ: なし → フレイムサイクロン", "自分.リザーブ: 10 → 6", "相手.敵A.場所: フィールド → なし", `相手.トラッシュ: なし → ${foeName(500)}`, "相手.ライフ: 5 → 3", "相手.リザーブ: 10 → 13"],
    ignore: /トラッシュのコア/,
})

// ---- X01 アルティメット・ヴァリエル（コスト7。Lv3＝1コア BP10000／Lv4＝2コア BP14000／Lv5＝3コア BP17000） ----
const UX = "アルティメット・ヴァリエル"
console.log("=== X01-1 召喚条件：自分の黄スピリット1体以上 ===")
yellowSpiritConditionScenes(UX01, UX, 7)
const ux = (opp: Record<string, unknown>, me: Record<string, unknown> = {}, cores = 2) => ({
    phase: "attack" as const, interactive: true,
    me: { ultimates: [{ card: UX01, cores }], ...me }, opp,
})
const atkX = (t: ScenarioCtx): void => t.act("me", { type: "attack", instanceId: t.id(UX) })
// Lv を決められる相手役。スピリット（コアの数＝Lv）／アルティメット（Lv3＝1コア・Lv4＝2コア・Lv5＝3コア）。BP は 1000
const LVS = "TEST-LV-SPIRIT"
CARD_DB.set(LVS, { ...getCard(VAN), cardId: LVS, name: "Lv役スピリット", cost: 1, levels: [1, 2, 3, 4].map((n) => ({ level: n, cores: n, bp: 1000 })), effects: [] } as never)
const LVU = "TEST-LV-ULT"
CARD_DB.set(LVU, { ...getCard(LOWU), cardId: LVU, name: "Lv役アルティメット", cost: 2, levels: [3, 4, 5].map((n) => ({ level: n, cores: n - 2, bp: 1000 })), effects: [] } as never)
const tryBlock = (t: ScenarioCtx, label: string): void => t.actRejected("opp", { type: "block", instanceId: t.id(label) })
console.log("=== X01-2 動く：Lv4 でヒット（コスト6の札）、Lv1〜3 のスピリットと Lv3 のアルティメットはブロックできない ===")
scenario({
    name: "sd23-x01-2-cannot-block",
    start: ux({ deck: deckOf(B6), spirits: [{ card: LVS, cores: 1, label: "Lv1" }, { card: LVS, cores: 3, label: "Lv3" }], ultimates: [{ card: LVU, cores: 1, label: "U3" }] }),
    steps(t) {
        atkX(t)
        t.act("me", pick(t, "Lv1")()) // Lv4 の X01-4（バトル時 BP-3000）の対象。BP0 でも破壊されない
        t.closeFlash()
        tryBlock(t, "Lv1")
        tryBlock(t, "Lv3")
        tryBlock(t, "U3")
        t.act("opp", { type: "takeLife" })
    },
    expect: [T(UX), ...deckLines(B6), "相手.Lv1.BP: 1000 → 0", "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== X01-2 動く：Lv4 のスピリットはブロックできる（同じ Lv 以上） ===")
scenario({
    name: "sd23-x01-2-lv4-spirit-blocks",
    start: ux({ deck: deckOf(B6), spirits: [{ card: LVS, cores: 4, label: "Lv4" }] }),
    steps(t) {
        atkX(t)
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("Lv4") })
        t.closeFlash()
    },
    expect: [T(UX), ...deckLines(B6, [LVS]), "相手.Lv4.場所: フィールド → なし", "相手.リザーブ: 10 → 14"],
    ignore: /トラッシュのコア/,
})
console.log("=== X01-2 動く：Lv5 のアルティメットはブロックできる ===")
scenario({
    name: "sd23-x01-2-lv5-ult-blocks",
    start: ux({ deck: deckOf(B6), ultimates: [{ card: LVU, cores: 3, label: "U5" }] }),
    steps(t) {
        atkX(t)
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("U5") })
        t.closeFlash()
    },
    expect: [T(UX), ...deckLines(B6, [LVU]), "相手.U5.場所: アルティメット → なし", "相手.リザーブ: 10 → 13"],
    ignore: /トラッシュのコア/,
})
console.log("=== X01-2 動かない：ヒットしなければ Lv1 のスピリットもブロックできる ===")
scenario({
    name: "sd23-x01-2-miss",
    start: ux({ deck: deckOf(B7), spirits: [{ card: LVS, cores: 1, label: "Lv1" }] }),
    steps(t) {
        atkX(t)
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("Lv1") })
        t.closeFlash()
    },
    expect: [T(UX), ...deckLines(B7, [LVS]), "相手.Lv1.場所: フィールド → なし", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== X01-2 動く：【装甲：黄】のスピリットでもブロックできない（制限は装甲で防げない） ===")
scenario({
    name: "sd23-x01-2-armor",
    start: ux({ deck: deckOf(B6), spirits: [{ card: ARMOR_Y, label: "装甲持ち" }] }),
    steps(t) {
        atkX(t)
        t.closeFlash()
        tryBlock(t, "装甲持ち")
        t.act("opp", { type: "takeLife" })
    },
    expect: [T(UX), ...deckLines(B6), "相手.装甲持ち.BP: 1000 → 0", "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})

// X01-3 クリティカルヒット：ヒットした札がマジックなら、自分のトラッシュのマジック1色すべてを手札に戻す
const GREENS = [M013, M014, M015]
const pickColor = (t: ScenarioCtx, word: string): void => {
    const pc = t.state.pendingChoice
    if (!pc) return
    const option = pc.options?.find((o) => o.includes(word)) ?? pc.options?.[0]
    t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", ...(option !== undefined ? { option } : {}) })
}
console.log("=== X01-3 動く：ヒットした札がマジックなら、緑3枚と黄1枚から緑を選んで3枚とも手札に戻る ===")
scenario({
    name: "sd23-x01-3-critical",
    start: ux({ deck: deckOf(FLAME) }, { trash: [...GREENS, ANGEL] }),
    steps(t) {
        atkX(t)
        pickColor(t, "緑")
    },
    expect: [T(UX), ...deckLines(FLAME), `自分.手札: なし → ${nm(...GREENS)}`, `自分.トラッシュ: ${nm(...GREENS, ANGEL)} → ${nm(ANGEL)}`],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：置いた札がスピリットなら戻さない（ヒットだけ） ===")
scenario({
    name: "sd23-x01-3-spirit",
    start: ux({ deck: deckOf(B6) }, { trash: [...GREENS, ANGEL] }),
    steps(t) {
        atkX(t)
        pickColor(t, "緑")
    },
    expect: [T(UX), ...deckLines(B6)],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：ヒットしなければ戻さない（コスト7のマジック） ===")
scenario({
    name: "sd23-x01-3-miss",
    start: ux({ deck: deckOf(M016) }, { trash: [...GREENS, ANGEL] }),
    steps(t) {
        atkX(t)
        pickColor(t, "緑")
    },
    expect: [T(UX), ...deckLines(M016)],
    ignore: NOISE,
})
console.log("=== X01-3 動かない：トラッシュにマジックが無ければ何も起きない ===")
scenario({
    name: "sd23-x01-3-no-magic",
    start: ux({ deck: deckOf(FLAME) }, { trash: [B6] }),
    steps(t) {
        atkX(t)
        pickColor(t, "緑")
    },
    expect: [T(UX), ...deckLines(FLAME)],
    ignore: NOISE,
})

// X01-4 Lv4 以上の『バトル時』：このターンの間、相手のスピリット/アルティメット1体を BP-3000
console.log("=== X01-4 動く：Lv4 でアタックし、相手のアルティメットを選んで BP-3000（BP0 になっても破壊されない） ===")
scenario({
    name: "sd23-x01-4-ult",
    start: ux({ deck: [], ultimates: [{ card: LOWU, label: "相手のU" }] }),
    steps: atkX,
    expect: [T(UX), "相手.相手のU.BP: 2000 → 0"],
    ignore: NOISE,
})
console.log("=== X01-4 動く：相手のスピリットを選んでも BP-3000 ===")
scenario({
    name: "sd23-x01-4-spirit",
    start: ux({ deck: [], spirits: [{ card: foe(5000), label: "敵" }] }),
    steps: atkX,
    expect: [T(UX), "相手.敵.BP: 5000 → 2000"],
    ignore: NOISE,
})
console.log("=== X01-4 動く：ブロックしたときも発揮する（相手のアタックをブロックして、アタッカーが BP-3000） ===")
scenario({
    name: "sd23-x01-4-block",
    start: { turn: "opp", phase: "attack", interactive: true, me: { ultimates: [{ card: UX01, cores: 2 }] }, opp: { deck: [], spirits: [{ card: foe(5000), label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(UX) })
    },
    expect: ["相手.攻撃役.疲労: false → true", "相手.攻撃役.BP: 5000 → 2000", T(UX)],
    ignore: NOISE,
})
console.log("=== X01-4 動かない：Lv3（1コア）では発揮しない ===")
scenario({
    name: "sd23-x01-4-lv3",
    start: ux({ deck: [], spirits: [{ card: foe(5000), label: "敵" }] }, {}, 1),
    steps: atkX,
    expect: [T(UX)],
    ignore: NOISE,
})
console.log("=== X01-4 動かない：相手のスピリットもアルティメットもいなければ不発 ===")
scenario({
    name: "sd23-x01-4-nobody",
    start: ux({ deck: [] }),
    steps: atkX,
    expect: [T(UX)],
    ignore: NOISE,
})
void pick
void ans
void costCard
console.log("すべてのチェックに合格しました 🎉（part1112）")
