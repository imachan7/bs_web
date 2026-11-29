// smoke パート1106（SD22 緑 010・X01：処理順の表 SD22_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { ARMOR_G, B3, B4, B5, B6, B7, OPP_U, SHIELD, U010, UX01, VAN, ans, deckLines, deckOf, greenSpiritConditionScenes, pick, skip, tryAns, verify, verifyParts, verifySD22, yes } from "./sd22green"

console.log("=== 前提: カードの機械確認 ===")
verifySD22()
verifyParts()
verify(B7, "虎拳士タイガ", "spirit", 7, "blue")

const atk = (t: ScenarioCtx, name: string): void => {
    t.act("me", { type: "attack", instanceId: t.id(name) })
    t.closeFlash()
}
const tired = (l: string) => `相手.${l}.疲労: false → true`
const three = [{ card: VAN, label: "a" }, { card: VAN, label: "b" }, { card: VAN, label: "c" }]

// 010-2 と X01-2 は同文（疲労させる2体は相手が選ぶ）。ult・name・Uトリガーを行うコア数・ヒットする最大コスト
function twoTired(ult: string, name: string, cores: number, hitCost: number, tag: string): void {
    const T = `自分.${name}.疲労: false → true`
    const hit = hitCost === 5 ? B5 : B6
    const miss = hitCost === 5 ? B6 : B7
    const base = (opp: Record<string, unknown>) => ({ phase: "attack" as const, interactive: true, me: { ultimates: [{ card: ult, cores }] }, opp })
    console.log(`=== ${tag}-2 動く：コスト${hitCost}以下の札でヒットし、相手が自分の回復状態のスピリット2体を選んで疲労させる ===`)
    scenario({
        name: `sd22-${tag}-two`,
        start: base({ deck: deckOf(hit), spirits: three }),
        steps(t) {
            atk(t, name)
            ans(t, pick(t, "a"))
            ans(t, pick(t, "b"))
        },
        expect: [T, ...deckLines(hit), tired("a"), tired("b")],
    })
    console.log(`=== ${tag}-2 動かない：コスト${hitCost + 1}の札ではヒットしない ===`)
    scenario({
        name: `sd22-${tag}-miss`,
        start: base({ deck: deckOf(miss), spirits: three }),
        steps(t) {
            atk(t, name)
            ans(t, pick(t, "a"))
        },
        expect: [T, ...deckLines(miss)],
    })
    console.log(`=== ${tag}-2 動かない：回復状態のスピリットが1体なら1体だけ（疲労済みは数えない） ===`)
    scenario({
        name: `sd22-${tag}-one`,
        start: base({ deck: deckOf(hit), spirits: [{ card: VAN, label: "a" }, { card: VAN, label: "疲労済み", rested: true }] }),
        steps(t) {
            atk(t, name)
            ans(t, pick(t, "a"))
        },
        expect: [T, ...deckLines(hit), tired("a")],
    })
    console.log(`=== ${tag}-2 動かない：相手がアルティメットしかいなければ不発 ===`)
    scenario({
        name: `sd22-${tag}-only-ult`,
        start: base({ deck: deckOf(hit), ultimates: [{ card: OPP_U, label: "相手のU" }] }),
        steps(t) {
            atk(t, name)
            ans(t, pick(t, "相手のU"))
        },
        expect: [T, ...deckLines(hit)],
    })
    // アルティメットの効果は【装甲】で防げない（ULTIMATE_PLAN B10）。表の「装甲は選ばれない」とは食い違うので、規則（B10）に従って書く
    console.log(`=== ${tag}-2 動く：【装甲：緑】の相手も疲労する（B10） ===`)
    scenario({
        name: `sd22-${tag}-armor`,
        start: base({ deck: deckOf(hit), spirits: [{ card: ARMOR_G, label: "装甲" }, { card: VAN, label: "a" }] }),
        steps(t) {
            atk(t, name)
            ans(t, pick(t, "装甲"))
            ans(t, pick(t, "a"))
        },
        expect: [T, ...deckLines(hit), tired("装甲"), tired("a")],
    })
}

// ---- 010 ----
const N10 = "アルティメット・ジェン・フー"
console.log("=== 010-1 召喚条件：自分の緑スピリット1体以上 ===")
greenSpiritConditionScenes(U010, N10, 6)
twoTired(U010, N10, 1, 5, "010")
// 010-3 Lv4・Lv5：バトル時、相手はバーストを発動できない
const T10 = `自分.${N10}.疲労: false → true`
const burstOpp = (cores: number) => ({ phase: "attack" as const, interactive: true, me: { ultimates: [{ card: U010, cores }] }, opp: { deck: deckOf(B6), burst: SHIELD } })
const lifeLoss = (t: ScenarioCtx): void => {
    atk(t, N10)
    t.act("opp", { type: "takeLife" })
    tryAns(t, yes)
    tryAns(t, skip)
}
console.log("=== 010-3 動く：Lv4 で、ブロックされなくても（ライフ減少後の）相手のバーストが発動できない ===")
scenario({
    name: "sd22-010-no-burst-lv4",
    start: burstOpp(2),
    steps: lifeLoss,
    expect: [T10, ...deckLines(B6), "相手.ライフ: 5 → 4"],
    ignore: /リザーブ|トラッシュのコア/,
})
console.log("=== 010-3 動く：Lv5 でも ===")
scenario({
    name: "sd22-010-no-burst-lv5",
    start: burstOpp(4),
    steps: lifeLoss,
    expect: [T10, ...deckLines(B6), "相手.ライフ: 5 → 4"],
    ignore: /リザーブ|トラッシュのコア/,
})
console.log("=== 010-3 動かない：Lv3 では発動できる（バーストがトラッシュへ行き、コアがライフへ戻る） ===")
scenario({
    name: "sd22-010-burst-lv3",
    start: burstOpp(1),
    steps: lifeLoss,
    expect: [T10, ...deckLines(B6, [SHIELD]), "相手.バースト: 絶甲氷盾 → なし"],
    ignore: /リザーブ|トラッシュのコア/,
})
// 動かない（バトルが終わった後は発動できる・自分のバーストは発動できる）は、1回のアタックの中で作れないので書いていない

// ---- X01 ----
const NX = "アルティメット・キングタウロス"
console.log("=== X01-1 召喚条件：自分の緑スピリット1体以上 ===")
greenSpiritConditionScenes(UX01, NX, 7)
twoTired(UX01, NX, 1, 6, "X01")
const TX = `自分.${NX}.疲労: false → true`
const baseX = (opp: Record<string, unknown>, cores = 1) => ({ phase: "attack" as const, interactive: true, me: { ultimates: [{ card: UX01, cores }] }, opp })
console.log("=== X01-3 動く：コスト3の札でヒットし、2体疲労と同時に相手のライフのコア1個がリザーブへ ===")
scenario({
    name: "sd22-X01-crit",
    start: baseX({ deck: deckOf(B3), spirits: three }),
    steps(t) {
        atk(t, NX)
        ans(t, pick(t, "a"))
        ans(t, pick(t, "b"))
    },
    expect: [TX, ...deckLines(B3), tired("a"), tired("b"), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== X01-3 動く：相手のスピリットがいなくてもライフのコア1個がリザーブへ ===")
scenario({
    name: "sd22-X01-crit-no-spirit",
    start: baseX({ deck: deckOf(B3) }),
    steps: (t) => atk(t, NX),
    expect: [TX, ...deckLines(B3), "相手.ライフ: 5 → 4", "相手.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("=== X01-3 動かない：コスト4の札ではヒットしても（疲労だけで）ライフは減らない ===")
scenario({
    name: "sd22-X01-crit-cost4",
    start: baseX({ deck: deckOf(B4), spirits: three }),
    steps(t) {
        atk(t, NX)
        ans(t, pick(t, "a"))
        ans(t, pick(t, "b"))
    },
    expect: [TX, ...deckLines(B4), tired("a"), tired("b")],
})
console.log("=== X01-3 動かない：コスト7の札（ヒットしない）では発揮しない ===")
scenario({
    name: "sd22-X01-crit-miss",
    start: baseX({ deck: deckOf(B7), spirits: three }),
    steps: (t) => atk(t, NX),
    expect: [TX, ...deckLines(B7)],
})
// X01-4：アタック宣言時の解決でコアの数を数えて BP+1000 ずつ。デッキの上は外れる札（コスト7）にして Uトリガーの副作用を除く
const bpOf = (cores: number, before: number, add: number) => [TX, ...deckLines(B7), `自分.${NX}.BP: ${before} → ${before + add}`]
console.log("=== X01-4 動く：Lv4（コア3）で BP+3000 ===")
scenario({ name: "sd22-X01-bp-lv4", start: baseX({ deck: deckOf(B7) }, 3), steps: (t) => atk(t, NX), expect: bpOf(3, 14000, 3000) })
console.log("=== X01-4 動く：Lv5（コア4）で BP+4000 ===")
scenario({ name: "sd22-X01-bp-lv5", start: baseX({ deck: deckOf(B7) }, 4), steps: (t) => atk(t, NX), expect: bpOf(4, 18000, 4000) })
console.log("=== X01-4 動かない：Lv3 では BP は変わらない ===")
scenario({ name: "sd22-X01-bp-lv3", start: baseX({ deck: deckOf(B7) }, 1), steps: (t) => atk(t, NX), expect: [TX, ...deckLines(B7)] })
console.log("すべてのチェックに合格しました 🎉（part1106）")
