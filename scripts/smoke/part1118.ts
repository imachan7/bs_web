// smoke パート1118（SD25 赤 005・X02：処理順の表 SD25_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
// 005-3 は「相手は可能ならスピリット/アルティメットでブロックする」なので、アルティメットも義務を負う（表の読み。SD19 の uTriggerScenes とは違う）
import {
    B3, B4, B5, B6, B7, BRAVE3, LOWU, N005, NOISE, NX02, RATA, U005, UX02, VAN,
    ans, deckLines, foe, foeName, foeUlt, nm, orderFirst, pick, redSpiritConditionScenes, scenario, summonLines, summoned, tired, gone, top, tryAns, verifyParts, verifySD25, yes,
} from "./sd25red"
import type { ScenarioCtx } from "./sd25red"

console.log("=== 前提: カードの機械確認 ===")
verifySD25()
verifyParts()

// ---- 005 アルティメット・シュリケラプトル（コスト5・Lv3＝1コア BP9000／Lv4＝3コア BP10000／Lv5＝5コア BP15000） ----
console.log("=== 005-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(U005, N005, 5)

console.log("=== 005-2 動く：召喚時に相手の合体スピリットのブレイヴ1つだけを破壊する（ホストは場に残る） ===")
const sum005 = (opp: Record<string, unknown>, extraIgnore = "") => ({
    start: { me: { spirits: [{ card: VAN }], hand: [U005] }, opp },
    steps: (t: ScenarioCtx) => t.act("me", { type: "summon", handIndex: 0 }),
    ignore: summoned(N005, `トラッシュのコア${extraIgnore ? "|" + extraIgnore : ""}`),
})
const handLines = ["自分.手札: アルティメット・シュリケラプトル → なし", `自分.${N005}.場所: なし → アルティメット`]
scenario({
    name: "sd25-005-2-ok",
    ...sum005({ spirits: [{ card: VAN, label: "ホスト", brave: { card: BRAVE3, label: "ブレイヴ" } }] }, "^相手\\.ホスト\\.BP$"),
    expect: [...handLines, "相手.ブレイヴ.場所: 合体 → なし", "相手.トラッシュ: なし → 剣鎧竜バスター・ドラゴン"],
})
console.log("=== 005-2 動く：ホストが【装甲：赤】でも破壊される（アルティメットの効果は装甲で防げない） ===")
scenario({
    name: "sd25-005-2-armor",
    ...sum005({ spirits: [{ card: RATA, label: "ホスト", brave: { card: BRAVE3, label: "ブレイヴ" } }] }, "^相手\\.ホスト\\.BP$"),
    expect: [...handLines, "相手.ブレイヴ.場所: 合体 → なし", "相手.トラッシュ: なし → 剣鎧竜バスター・ドラゴン"],
})
console.log("=== 005-2 動かない：相手に合体スピリットがいなければ不発 ===")
scenario({
    name: "sd25-005-2-none",
    ...sum005({ spirits: [{ card: VAN, label: "ホスト" }] }),
    expect: handLines,
})
console.log("=== 005-2 動かない：合体していない（スピリット状態の）ブレイヴは選べない ===")
scenario({
    name: "sd25-005-2-spirit-brave",
    ...sum005({ spirits: [{ card: BRAVE3, label: "単独ブレイヴ" }] }),
    expect: handLines,
})
console.log("=== 005-2 動かない：合体アルティメットのブレイヴは「合体スピリットのブレイヴ」に当たらない ===")
scenario({
    name: "sd25-005-2-ult-brave",
    ...sum005({ ultimates: [{ card: LOWU, label: "相手のU", brave: { card: BRAVE3, label: "ブレイヴ" } }] }, "^相手\\.相手のU\\.BP$"),
    expect: handLines,
})

// 005-3：Lv3 以上のアタック時の Uトリガー（相手のデッキの上1枚。ヒットは印刷コスト4以下）
const base5 = (opp: Record<string, unknown>, cores = 1) => ({ phase: "attack" as const, me: { ultimates: [{ card: U005, cores }] }, opp })
const atk5 = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(N005) })
    t.closeFlash()
}
const T5 = tired("自分", N005)
const hitDeck = top(B4)
const missDeck = top(B5)
console.log("=== 005-3 動く：ヒットすると相手は可能ならブロックしなければならず、スピリットのブロックでライフのコア1個がリザーブへ ===")
scenario({
    name: "sd25-005-3-hit",
    start: base5({ deck: hitDeck, spirits: [{ card: VAN, label: "ブロッカー" }] }),
    steps(t) {
        atk5(t)
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [T5, ...deckLines(B4, [VAN]), gone("相手", "ブロッカー"), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 12"],
    ignore: /トラッシュのコア/,
})
console.log("=== 005-3 動く：【装甲：赤】のスピリットでも義務を負う（アルティメットの効果は装甲で防げない） ===")
scenario({
    name: "sd25-005-3-armor",
    start: base5({ deck: hitDeck, spirits: [{ card: RATA }] }),
    steps(t) {
        atk5(t)
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("ラタトスカ") })
        t.closeFlash()
    },
    expect: [T5, ...deckLines(B4, [RATA]), gone("相手", "ラタトスカ"), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 12"],
    ignore: /トラッシュのコア/,
})
console.log("=== 005-3 動かない：ブロックできるのがアルティメットだけでも義務を負い、そのブロックではライフは減らない ===")
scenario({
    name: "sd25-005-3-ult-only",
    start: base5({ deck: hitDeck, ultimates: [{ card: LOWU, label: "相手のU" }] }),
    steps(t) {
        atk5(t)
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("相手のU") })
        t.closeFlash()
    },
    expect: [T5, ...deckLines(B4, [LOWU]), gone("相手", "相手のU", "アルティメット"), "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 005-3 動かない：スピリットがいてもアルティメットでブロックすれば（義務は果たされ）ライフは減らない ===")
scenario({
    name: "sd25-005-3-ult-chosen",
    start: base5({ deck: hitDeck, spirits: [{ card: VAN, label: "ブロッカー" }], ultimates: [{ card: LOWU, label: "相手のU" }] }),
    steps(t) {
        atk5(t)
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("相手のU") })
        t.closeFlash()
    },
    expect: [T5, ...deckLines(B4, [LOWU]), gone("相手", "相手のU", "アルティメット"), "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 005-3 動かない：コスト5の札ではヒットせず、義務なし（ブロックせずにライフを受けられる） ===")
scenario({
    name: "sd25-005-3-miss",
    start: base5({ deck: missDeck, spirits: [{ card: VAN, label: "ブロッカー" }] }),
    steps(t) {
        atk5(t)
        t.act("opp", { type: "takeLife" })
    },
    expect: [T5, ...deckLines(B5), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 005-3 動かない：ブロックできる相手がいなければ何も起きない（ライフは通常の1） ===")
scenario({
    name: "sd25-005-3-nobody",
    start: base5({ deck: hitDeck }),
    steps(t) {
        atk5(t)
        t.act("opp", { type: "takeLife" })
    },
    expect: [T5, ...deckLines(B4), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 005-3 動かない：疲労しているスピリットしかいなければ義務なし ===")
scenario({
    name: "sd25-005-3-rested",
    start: base5({ deck: hitDeck, spirits: [{ card: VAN, rested: true }] }),
    steps(t) {
        atk5(t)
        t.act("opp", { type: "takeLife" })
    },
    expect: [T5, ...deckLines(B4), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})

// ---- X02 アルティメット・サジット・アポロドラゴン（コスト7・Lv3＝1コア BP12000／Lv4＝3コア BP20000／Lv5＝5コア BP23000） ----
console.log("=== X02-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(UX02, NX02, 7)

// X02-2：WU トリガー（相手のデッキの上2枚。ヒットは印刷コスト6以下の札ごと）。ヒットした数だけ BP15000以下の相手のスピリットを破壊する
const baseX = (opp: Record<string, unknown>, cores = 1, interactive = false) => ({ phase: "attack" as const, interactive, me: { ultimates: [{ card: UX02, cores }] }, opp })
const atkX = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(NX02) })
}
const TX = tired("自分", NX02)
const wuLines = (...cards: string[]): string[] => ["相手.デッキ枚数: 40 → 38", `相手.トラッシュ: なし → ${nm(...cards)}`]
const f15 = foe(15000)
console.log("=== X02-2 動く：2枚ともヒット（コスト5と3）→ BP15000以下の相手のスピリット2体を同時に破壊する ===")
scenario({
    name: "sd25-X02-2-two",
    start: baseX({ deck: top(B5, B3), spirits: [{ card: f15, label: "A" }, { card: f15, label: "B" }] }),
    steps: atkX,
    expect: [TX, ...wuLines(B5, B3, f15, f15), gone("相手", "A"), gone("相手", "B")],
    ignore: NOISE,
})
console.log("=== X02-2 動かない：ヒットは1枚だけ（コスト6と7）なら1体だけ破壊する（選ぶのは自分） ===")
scenario({
    name: "sd25-X02-2-one",
    start: baseX({ deck: top(B6, B7), spirits: [{ card: f15, label: "A" }, { card: f15, label: "B" }] }, 1, true),
    steps(t) {
        atkX(t)
        ans(t, pick(t, "A"))
    },
    expect: [TX, ...wuLines(B6, B7, f15), gone("相手", "A")],
    ignore: NOISE,
})
console.log("=== X02-2 動かない：2枚ともコスト7以上ならヒットせず何も起きない ===")
scenario({
    name: "sd25-X02-2-zero",
    start: baseX({ deck: top(B7, B7), spirits: [{ card: f15, label: "A" }] }),
    steps: atkX,
    expect: [TX, ...wuLines(B7, B7)],
    ignore: NOISE,
})
console.log("=== X02-2 動かない：BP15001 は選べない ===")
scenario({
    name: "sd25-X02-2-bp15001",
    start: baseX({ deck: top(B5, B3), spirits: [{ card: foe(15001), label: "A" }] }),
    steps: atkX,
    expect: [TX, ...wuLines(B5, B3)],
    ignore: NOISE,
})
console.log("=== X02-2 動かない：相手のアルティメットは選べない ===")
scenario({
    name: "sd25-X02-2-ult",
    start: baseX({ deck: top(B5, B3), ultimates: [{ card: foeUlt(3000), label: "相手のU" }] }),
    steps: atkX,
    expect: [TX, ...wuLines(B5, B3)],
    ignore: NOISE,
})
console.log("=== X02-2 動く：ヒットが候補より多ければいる分だけ破壊する（2枚ヒット・候補1体） ===")
scenario({
    name: "sd25-X02-2-few",
    start: baseX({ deck: top(B5, B3), spirits: [{ card: f15, label: "A" }] }),
    steps: atkX,
    expect: [TX, ...wuLines(B5, B3, f15), gone("相手", "A")],
    ignore: NOISE,
})

// X02-3：ダブルヒット（2枚ともヒットしたとき究極シンボル1つを追加。ブロックされなければライフを2減らす）
console.log("=== X02-3 動く：2枚ともヒットすると究極シンボルが増え、ブロックされなければ相手のライフを2減らす ===")
scenario({
    name: "sd25-X02-3-double",
    start: baseX({ deck: top(B5, B3), spirits: [{ card: f15, label: "A" }, { card: f15, label: "B" }] }),
    steps(t) {
        atkX(t)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [TX, ...wuLines(B5, B3, f15, f15), gone("相手", "A"), gone("相手", "B"), "相手.ライフ: 5 → 3"],
    ignore: NOISE,
})
console.log("=== X02-3 動かない：ヒットが1枚だけならシンボルは増えず、ライフは1だけ減る ===")
scenario({
    name: "sd25-X02-3-single",
    start: baseX({ deck: top(B6, B7), spirits: [{ card: f15, label: "A" }] }),
    steps(t) {
        atkX(t)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [TX, ...wuLines(B6, B7, f15), gone("相手", "A"), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== X02-3 動かない：どちらもヒットしなければ何も起きない（ライフは1だけ減る） ===")
scenario({
    name: "sd25-X02-3-zero",
    start: baseX({ deck: top(B7, B7) }),
    steps(t) {
        atkX(t)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [TX, ...wuLines(B7, B7), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// X02-4：Lv4 以上のアタック時、相手のスピリット1体を指定してアタックできる。指定の時点で Uトリガーがヒットしていて、指定したスピリットを破壊したら、相手のライフのコア1個をリザーブへ
const target16 = foe(16000)
const designated = (deck: string[], order: "WU" | "指定", cores = 4) => ({
    name: "",
    start: baseX({ deck, spirits: [{ card: target16, label: "指定先", rested: true }] }, cores === 4 ? 3 : 1, true),
    steps(t: ScenarioCtx) {
        atkX(t)
        orderFirst(t, order === "WU" ? "Uトリガー" : "指定")
        ans(t, pick(t, "指定先"))
        tryAns(t, yes)
        t.closeFlash()
    },
})
console.log("=== X02-4 動く：先にWUがヒット→疲労した相手のスピリットを指定→BP が勝って破壊し、相手のライフのコア1個がリザーブへ ===")
scenario({
    ...designated(top(B6, B7), "WU"),
    name: "sd25-X02-4-hit",
    expect: [TX, ...wuLines(B6, B7, target16), gone("相手", "指定先"), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== X02-4 動かない：ヒットしていなければ（指定アタックで破壊しても）ライフのコアは置かない ===")
scenario({
    ...designated(top(B7, B7), "WU"),
    name: "sd25-X02-4-miss",
    expect: [TX, ...wuLines(B7, B7, target16), gone("相手", "指定先")],
    ignore: NOISE,
})
console.log("=== X02-4 動かない：指定をWUより先に解決すると指定の時点ではヒットしていないので、あとでヒットしても置かない ===")
scenario({
    ...designated(top(B6, B7), "指定"),
    name: "sd25-X02-4-designate-first",
    expect: [TX, ...wuLines(B6, B7, target16), gone("相手", "指定先")],
    ignore: NOISE,
})
console.log("=== X02-4 動かない：相手のアルティメットは指定できない（指定の選択が出ず、通常のアタック） ===")
scenario({
    name: "sd25-X02-4-ult",
    start: baseX({ deck: top(B6, B7), ultimates: [{ card: foeUlt(16000), label: "相手のU" }] }, 3, true),
    steps(t) {
        atkX(t)
        orderFirst(t, "Uトリガー")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [TX, ...wuLines(B6, B7), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== X02-4 動かない：Lv3 では発揮しない（指定されず、通常のアタックでライフを受ける） ===")
scenario({
    name: "sd25-X02-4-lv3",
    start: baseX({ deck: top(B6, B7), spirits: [{ card: target16, label: "指定先", rested: true }] }, 1, true),
    steps(t) {
        atkX(t)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [TX, ...wuLines(B6, B7), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1118）")
