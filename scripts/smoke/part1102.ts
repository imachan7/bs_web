// smoke パート1102（SD22 緑 001〜004：処理順の表 SD22_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import { C001, C002, C003, C004, FLAME, MEGA, NOISE, OPP_U, VAN, ans, nm, pick, sokuScenes, verify, verifyParts, verifySD22 } from "./sd22green"

console.log("=== 前提: カードの機械確認 ===")
verifySD22()
verifyParts()
verify(MEGA, "城塞龍メガロン", "spirit", 5, "red")
verify(OPP_U, "アルティメット・ゴラドン", "ultimate", 4, "red")
verify(FLAME, "フレイムサイクロン", "magic", 5, "red")

console.log("=== 001 効果なし（確認のみ。Lv1 BP1000・Lv2 BP3000） ===")
verify(C001, "スピアント", "spirit", 0, "green")

console.log("=== 002-1 フラッシュ【神速】 ===")
sokuScenes(C002, "レディバド", 1, { bp: 2000 })

// ---- 003 ----
const NAME3 = "クローフォックス"
const S3 = [`自分.手札: ${NAME3} → なし`, `自分.${NAME3}.場所: なし → フィールド`]
const ign3 = new RegExp(`${NOISE.source}|^自分\\.${NAME3}\\.(疲労|コア|Lv|BP)$`)
console.log("=== 003-1 動く：刃虫のスピリットと新生のアルティメットがいて、刃虫のスピリットを選んでコア1個 ===")
scenario({
    name: "sd22-003-summon-spirit",
    start: { interactive: true, me: { hand: [C003], spirits: [{ card: C001, label: "刃虫" }], ultimates: [{ card: OPP_U, label: "新生U" }] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "刃虫"))
    },
    expect: [...S3, "自分.刃虫.コア: 1 → 2"],
    ignore: ign3,
})
console.log("=== 003-1 動く：新生のアルティメットを選んでコア1個 ===")
scenario({
    name: "sd22-003-summon-ult",
    start: { interactive: true, me: { hand: [C003], spirits: [{ card: C001, label: "刃虫" }], ultimates: [{ card: OPP_U, label: "新生U" }] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "新生U"))
    },
    expect: [...S3, "自分.新生U.コア: 1 → 2"],
    ignore: ign3,
})
console.log("=== 003-1 動かない：刃虫・新生が自分の場に1体もいない（剣獣と地竜だけ。相手の刃虫には置けない） ===")
scenario({
    name: "sd22-003-summon-none",
    start: { interactive: true, me: { hand: [C003], spirits: [{ card: VAN, label: "地竜" }] }, opp: { spirits: [{ card: C001, label: "相手の刃虫" }] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        ans(t, pick(t, "地竜"))
    },
    expect: S3,
    ignore: ign3,
})
console.log("=== 003-2 動く：Lv2 のアタック時にリザーブが1個増える ===")
scenario({
    name: "sd22-003-attack-lv2",
    start: { phase: "attack", me: { spirits: [{ card: C003, cores: 3 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(NAME3) })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [`自分.${NAME3}.疲労: false → true`, "自分.リザーブ: 10 → 11", "相手.ライフ: 5 → 4"],
    ignore: /^相手\.(リザーブ|トラッシュのコア)$|^自分\.トラッシュのコア$/,
})
console.log("=== 003-2 動かない：Lv1 のアタックでは増えない ===")
scenario({
    name: "sd22-003-attack-lv1",
    start: { phase: "attack", me: { spirits: [{ card: C003, cores: 1 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(NAME3) })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [`自分.${NAME3}.疲労: false → true`, "相手.ライフ: 5 → 4"],
    ignore: /^相手\.(リザーブ|トラッシュのコア)$/,
})

// ---- 004 ----
const NAME4 = "ノコギールクワガタ"
console.log("=== 004-1 フラッシュ【神速】 ===")
sokuScenes(C004, NAME4, 3, { bp: 2000 })
const mine4 = (cores: number, ult: boolean) => ({
    spirits: [{ card: C004, cores, label: NAME4 }],
    ...(ult ? { ultimates: [{ card: OPP_U, label: "自分のU" }] } : {}),
})
const battleKill = (t: import("./scenario").ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "block", instanceId: t.id(NAME4) })
    t.closeFlash()
}
const OPPATK = { spirits: [{ card: MEGA, cores: 1, label: "攻撃役" }] }
const gone4 = [`自分.${NAME4}.場所: フィールド → なし`, `自分.トラッシュ: なし → ${nm(C004)}`, "相手.攻撃役.疲労: false → true"]
console.log("=== 004-2 動く：Lv2 のバトルでの破壊で、自分のアルティメットがいればリザーブが増える（コア2個が戻る分＋1） ===")
scenario({
    name: "sd22-004-destroy-battle",
    start: { turn: "opp", phase: "attack", me: mine4(2, true), opp: OPPATK },
    steps: battleKill,
    expect: [...gone4, "自分.リザーブ: 10 → 13"],
    ignore: /トラッシュのコア/,
})
console.log("=== 004-2 動く：効果での破壊でも ===")
scenario({
    name: "sd22-004-destroy-effect",
    start: { turn: "opp", phase: "main", me: mine4(2, true), opp: { hand: [FLAME] } },
    steps(t) {
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(NAME4) })
    },
    expect: [`自分.${NAME4}.場所: フィールド → なし`, `自分.トラッシュ: なし → ${nm(C004)}`, "自分.リザーブ: 10 → 13", "相手.手札: フレイムサイクロン → なし", "相手.トラッシュ: なし → フレイムサイクロン"],
    ignore: /トラッシュのコア|^相手\.リザーブ$/,
})
console.log("=== 004-2 動かない：自分のアルティメットがいない（相手のアルティメットだけ）なら増えない（コア2個が戻るだけ） ===")
scenario({
    name: "sd22-004-destroy-no-own-ult",
    start: { turn: "opp", phase: "attack", me: mine4(2, false), opp: { ...OPPATK, ultimates: [{ card: OPP_U, label: "相手のU" }] } },
    steps: battleKill,
    expect: [...gone4, "自分.リザーブ: 10 → 12"],
    ignore: /トラッシュのコア/,
})
console.log("=== 004-2 動かない：Lv1 で破壊されたら発揮しない ===")
scenario({
    name: "sd22-004-destroy-lv1",
    start: { turn: "opp", phase: "attack", me: mine4(1, true), opp: OPPATK },
    steps: battleKill,
    expect: [...gone4, "自分.リザーブ: 10 → 11"],
    ignore: /トラッシュのコア/,
})
console.log("すべてのチェックに合格しました 🎉（part1102）")
