// smoke パート1105（SD22 緑 008・009：処理順の表 SD22_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B3, B4, B5, G1, MEGA, NOISE, OPP_U, SOKU, U008, U009, VAN, deckLines, deckOf, greenSpiritConditionScenes, nm, skip, sokuScenes, tryAns, verify, verifyParts, verifySD22, yes } from "./sd22green"
import { pickOption } from "./sd24blue"

console.log("=== 前提: カードの機械確認 ===")
verifySD22()
verifyParts()
verify(MEGA, "城塞龍メガロン", "spirit", 5, "red")
verify(B3, "人馬巨兵ダンストン", "spirit", 3, "blue")

// ---- 008 ----
const N8 = "アルティメット・ティガルド"
console.log("=== 008-1 召喚条件：自分の緑スピリット1体以上 ===")
greenSpiritConditionScenes(U008, N8, 4)
console.log("=== 008-2 フラッシュ【神速】：リザーブだけで召喚（緑スピリットが条件） ===")
sokuScenes(U008, N8, 4, { bp: 5000, ult: true, level: 3 })
console.log("=== 008-2 動かない：緑スピリットがいなければ召喚できない ===")
scenario({
    name: "sd22-008-soku-no-green",
    start: { turn: "opp", phase: "attack", me: { hand: [U008], reserve: 10, spirits: [{ card: VAN, cores: 4 }] }, opp: { spirits: [{ card: MEGA, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    },
    expect: ["相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

// 008-3：Lv4（コア3・BP8000）。アタックして、相手が blocker でブロックし、バトルが終わるまで進める
const T8 = `自分.${N8}.疲労: false → true`
const atk = (t: ScenarioCtx, name: string): void => {
    t.act("me", { type: "attack", instanceId: t.id(name) })
    t.closeFlash()
}
const blockEnd = (t: ScenarioCtx, label: string): void => {
    t.act("opp", { type: "block", instanceId: t.id(label) })
    t.closeFlash()
}
const lv4 = (opp: Record<string, unknown>, cores = 3) => ({ phase: "attack" as const, me: { ultimates: [{ card: U008, cores }] }, opp })
console.log("=== 008-3 動く：コスト3の札でヒット、相手のスピリットだけを破壊したら回復する（疲労の行が残らない） ===")
scenario({
    name: "sd22-008-hit-recover",
    start: lv4({ deck: deckOf(B3), spirits: [{ card: VAN, label: "ブロッカー" }] }),
    steps(t) {
        atk(t, N8)
        blockEnd(t, "ブロッカー")
    },
    expect: [...deckLines(B3, [VAN]), "相手.ブロッカー.場所: フィールド → なし", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 008-3 動かない：コスト4の札ではヒットせず回復しない ===")
scenario({
    name: "sd22-008-miss",
    start: lv4({ deck: deckOf(B4), spirits: [{ card: VAN, label: "ブロッカー" }] }),
    steps(t) {
        atk(t, N8)
        blockEnd(t, "ブロッカー")
    },
    expect: [T8, ...deckLines(B4, [VAN]), "相手.ブロッカー.場所: フィールド → なし", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 008-3 動かない：相手がアルティメットなら（ヒットしても）回復しない ===")
scenario({
    name: "sd22-008-hit-ult-blocker",
    start: lv4({ deck: deckOf(B3), ultimates: [{ card: OPP_U, label: "相手のU" }] }),
    steps(t) {
        atk(t, N8)
        blockEnd(t, "相手のU")
    },
    expect: [T8, ...deckLines(B3, [OPP_U]), "相手.相手のU.場所: アルティメット → なし", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 008-3 動かない：ブロックされなかったアタックでは BP 比較が無いので回復しない ===")
scenario({
    name: "sd22-008-hit-unblocked",
    start: lv4({ deck: deckOf(B3) }),
    steps(t) {
        atk(t, N8)
        t.act("opp", { type: "takeLife" })
    },
    expect: [T8, ...deckLines(B3), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== 008-3 動かない：Lv3（コア1）では行わない ===")
scenario({
    name: "sd22-008-lv3",
    start: lv4({ deck: deckOf(B3), spirits: [{ card: VAN, label: "ブロッカー" }] }, 1),
    steps(t) {
        atk(t, N8)
        blockEnd(t, "ブロッカー")
    },
    expect: [T8, "相手.ブロッカー.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(VAN)}`, "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
// 相打ち（BP8000 のメガロンがブロック → 双方破壊）は、このアルティメットが破壊されるので回復の有無が写像に出ない。別の場面は作らない

// ---- 009 ----
const N9 = "アルティメット・モノケイロス"
const T9 = `自分.${N9}.疲労: false → true`
console.log("=== 009-1 召喚条件：自分の緑スピリット1体以上 ===")
greenSpiritConditionScenes(U009, N9, 5)
const MOSQ = "クイック・モスキー"
const bornMosq = [`自分.手札: ${MOSQ} → なし`, `自分.${MOSQ}.場所: なし → フィールド`, `自分.${MOSQ}.疲労: なし → false`, `自分.${MOSQ}.コア: なし → 1`, `自分.${MOSQ}.Lv: なし → 1`, `自分.${MOSQ}.BP: なし → 1000`]
const lv3 = (me: Record<string, unknown>, deck: string[]) => ({ phase: "attack" as const, interactive: true, me: { ultimates: [{ card: U009, cores: 1 }], ...me }, opp: { deck, spirits: [{ card: VAN, label: "控え" }] } })
const go9 = (t: ScenarioCtx, answer: typeof yes = { type: "resolveChoice", option: "召喚する" }): void => {
    atk(t, N9)
    tryAns(t, answer)
    tryAns(t, answer) // 候補が2枚以上で選ぶ待ちが出たときのため（出なければ何もしない）
    if (t.state.pendingChoice?.options?.[0]?.startsWith("コア")) pickOption(t, 0) // 召喚する置くコアの数（Lv）
}
console.log("=== 009-2 動く：コスト4の札でヒットし、手札の【神速】持ちのスピリットを無償で召喚できる ===")
scenario({
    name: "sd22-009-hit-spirit",
    start: lv3({ hand: [SOKU] }, deckOf(B4)),
    steps: (t) => go9(t),
    expect: [T9, ...bornMosq, ...deckLines(B4)],
    ignore: NOISE,
})
console.log("=== 009-2 動く：手札の【神速】持ちのアルティメット（召喚条件を満たす）も召喚できる ===")
scenario({
    name: "sd22-009-hit-ult",
    start: lv3({ hand: [U008], spirits: [{ card: G1 }] }, deckOf(B4)),
    steps: (t) => go9(t),
    expect: [T9, `自分.手札: ${N8} → なし`, `自分.${N8}.場所: なし → アルティメット`, ...deckLines(B4)],
    ignore: new RegExp(`${NOISE.source}|^自分\\.${N8}\\.(疲労|コア|Lv|BP)$`),
})
console.log("=== 009-2 動かない：コスト5の札ではヒットせず召喚しない ===")
scenario({
    name: "sd22-009-miss",
    start: lv3({ hand: [SOKU] }, deckOf(B5)),
    steps: (t) => go9(t),
    expect: [T9, ...deckLines(B5)],
    ignore: NOISE,
})
console.log("=== 009-2 動かない：手札に【神速】持ちがいなければ何も起きない ===")
scenario({
    name: "sd22-009-no-candidate",
    start: lv3({ hand: [VAN] }, deckOf(B4)),
    steps: (t) => go9(t),
    expect: [T9, ...deckLines(B4)],
    ignore: NOISE,
})
console.log("=== 009-2 動かない：召喚条件を満たさないアルティメットは召喚できず手札に残る ===")
scenario({
    name: "sd22-009-cond-fail",
    start: lv3({ hand: [U008], spirits: [{ card: VAN }] }, deckOf(B4)),
    steps: (t) => go9(t),
    expect: [T9, ...deckLines(B4)],
    ignore: NOISE,
})
console.log("=== 009-2 動かない：召喚を断れば手札に残る ===")
scenario({
    name: "sd22-009-decline",
    start: lv3({ hand: [SOKU] }, deckOf(B4)),
    steps: (t) => go9(t, skip as never),
    expect: [T9, ...deckLines(B4)],
    ignore: NOISE,
})
console.log("すべてのチェックに合格しました 🎉（part1105）")
