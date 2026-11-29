// smoke パート1113（SD23 黄 011・012：処理順の表 SD23_PLAN_yellow.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { CARD_DB } from "../../server/src/logic/GameState"
import { getCard } from "./helpers"
import { ANGEL, C002, C003, C004, CHEST, FLAME, LOWU, M012, N011, NOISE, RIBBON, VALG, VAN, foe, foeName, nm, verifyParts, verifySD23 } from "./sd23yellow"

console.log("=== 前提: カードの機械確認 ===")
verifySD23()
verifyParts()

// 「相手のスピリット2体を手札に戻す」マジック（偽。同時に2体戻る場面用。ドリームリボンの count を2にしたもの）
const BOUNCE2 = "TEST-BOUNCE2"
CARD_DB.set(BOUNCE2, { ...getCard(RIBBON), cardId: BOUNCE2, name: "二体戻し", cost: 4, effects: [{ id: "TEST-BOUNCE2-e1", kind: "magic", timing: "flash", action: { type: "return", to: "hand", count: 2 } }] } as never)

// ---- 011 エイレインの雲上要塞（Lv1＝0コア。Lv2＝1コア） ----
const IV = "天使イヴェール"
const AE = "天使アエスタ"
const nex = (cores = 0) => ({ card: N011, cores })
const oppAttackThenCast = (t: ScenarioCtx, handIndex: number, target?: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("me", { type: "pass" })
    t.act("opp", { type: "castMagic", handIndex, timing: "flash", ...(target ? { targetInstanceId: t.id(target) } : {}) })
}
const oppSide = (magic: string, extra: Record<string, unknown> = {}) => ({ hand: [magic], spirits: [{ card: foe(1000), label: "攻撃役" }], ...extra })
const T_OPP = "相手.攻撃役.疲労: false → true"
const OPP_MAGIC = (magic: string): string[] => [`相手.手札: ${nm(magic)} → なし`, `相手.トラッシュ: なし → ${nm(magic)}`]
console.log("=== 011-1 動く：天霊のスピリットが相手のマジックで手札に戻り、ボイドからコア1個が自分のライフに置かれる ===")
scenario({
    name: "sd23-011-1-hand",
    start: { turn: "opp", phase: "attack", me: { nexuses: [nex()], spirits: [{ card: C003 }] }, opp: oppSide(RIBBON) },
    steps: (t) => oppAttackThenCast(t, 0, IV),
    expect: [T_OPP, ...OPP_MAGIC(RIBBON), `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, "自分.ライフ: 5 → 6"],
    ignore: NOISE,
})
console.log("=== 011-1 動く：天霊のスピリット2体が同時に戻れば2個（1体につき1個） ===")
scenario({
    name: "sd23-011-1-two",
    start: { turn: "opp", phase: "attack", me: { nexuses: [nex()], spirits: [{ card: C003 }, { card: C004 }] }, opp: oppSide(BOUNCE2) },
    steps: (t) => oppAttackThenCast(t, 0),
    expect: [T_OPP, ...OPP_MAGIC(BOUNCE2), `自分.${IV}.場所: フィールド → なし`, `自分.${AE}.場所: フィールド → なし`, `自分.手札: なし → ${nm(C003, C004)}`, "自分.ライフ: 5 → 7"],
    ignore: NOISE,
})
console.log("=== 011-1 動く：マジックの効果でデッキの上に戻ってもライフに1個 ===")
scenario({
    name: "sd23-011-1-deck",
    start: { turn: "opp", phase: "attack", me: { nexuses: [nex()], spirits: [{ card: C003 }] }, opp: oppSide(CHEST) },
    steps: (t) => oppAttackThenCast(t, 0, IV),
    expect: [T_OPP, ...OPP_MAGIC(CHEST), `自分.${IV}.場所: フィールド → なし`, "自分.デッキ枚数: 40 → 41", "自分.ライフ: 5 → 6"],
    ignore: NOISE,
})
console.log("=== 011-1 動く：相手のスピリットの効果（召喚時）で戻ったときも置く ===")
scenario({
    name: "sd23-011-1-spirit",
    start: { turn: "opp", phase: "main", me: { nexuses: [nex()], spirits: [{ card: C003 }] }, opp: { hand: [VALG] } },
    steps: (t) => t.act("opp", { type: "summon", handIndex: 0 }),
    expect: ["相手.手札: 鍵鎚のヴァルグリンド → なし", "相手.鍵鎚のヴァルグリンド.場所: なし → フィールド", `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`, "自分.ライフ: 5 → 6"],
    ignore: new RegExp(`${NOISE.source}|^相手\\.鍵鎚のヴァルグリンド\\.(疲労|コア|Lv|BP)$`),
})
console.log("=== 011-1 動かない：自分の効果で戻ったときは置かない（自分のドリームチェストで自分の天霊をデッキへ） ===")
scenario({
    name: "sd23-011-1-own",
    start: { phase: "attack", me: { nexuses: [nex()], spirits: [{ card: C003 }, { card: VAN, label: "攻撃役" }], hand: [CHEST] }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(IV) })
    },
    expect: ["自分.攻撃役.疲労: false → true", ...OPP_MAGIC(CHEST).map((l) => l.replace("相手", "自分")), `自分.${IV}.場所: フィールド → なし`, "自分.デッキ枚数: 40 → 41"],
    ignore: NOISE,
})
console.log("=== 011-1 動かない：天霊でないスピリットが戻っても置かない ===")
scenario({
    name: "sd23-011-1-not-tenrei",
    start: { turn: "opp", phase: "attack", me: { nexuses: [nex()], spirits: [{ card: VAN, label: "味方" }] }, opp: oppSide(RIBBON) },
    steps: (t) => oppAttackThenCast(t, 0, "味方"),
    expect: [T_OPP, ...OPP_MAGIC(RIBBON), "自分.味方.場所: フィールド → なし", `自分.手札: なし → ${nm(VAN)}`],
    ignore: NOISE,
})
console.log("=== 011-1 動かない：トラッシュへ行ったら置かない（相手の破壊） ===")
scenario({
    name: "sd23-011-1-destroyed",
    start: { turn: "opp", phase: "attack", me: { nexuses: [nex()], spirits: [{ card: C003 }] }, opp: oppSide(FLAME) },
    steps: (t) => oppAttackThenCast(t, 0, IV),
    expect: [T_OPP, ...OPP_MAGIC(FLAME), `自分.${IV}.場所: フィールド → なし`, `自分.トラッシュ: なし → ${IV}`],
    ignore: NOISE,
})
console.log("=== 011-1 動かない：ネクサスが配置されていなければ置かない ===")
scenario({
    name: "sd23-011-1-no-nexus",
    start: { turn: "opp", phase: "attack", me: { spirits: [{ card: C003 }] }, opp: oppSide(RIBBON) },
    steps: (t) => oppAttackThenCast(t, 0, IV),
    expect: [T_OPP, ...OPP_MAGIC(RIBBON), `自分.${IV}.場所: フィールド → なし`, `自分.手札: なし → ${IV}`],
    ignore: NOISE,
})

// 011-2：Lv2（1コア）。自分のスピリットとバトルしている相手のスピリットが、ターンで初めて BP0 になったとき1枚引く
const bpZero = (t: ScenarioCtx, target: string): void => {
    if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(target) })
}
const battle = (t: ScenarioCtx, attacker = "攻撃役", blocker = "ブロッカー"): void => {
    t.act("me", { type: "attack", instanceId: t.id(attacker) })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id(blocker) })
}
const MAG = ["自分.トラッシュ: なし → エンジェリックプレッシャー"]
const me2 = (cores: number, hand = [ANGEL]) => ({ nexuses: [nex(cores)], spirits: [{ card: VAN, label: "攻撃役" }], hand })
console.log("=== 011-2 動く：バトルしている相手のスピリットをフラッシュのマジックで BP0 にして1枚引く ===")
scenario({
    name: "sd23-011-2-draw",
    start: { phase: "attack", me: me2(1), opp: { spirits: [{ card: foe(3000), label: "ブロッカー" }] } },
    steps(t) {
        battle(t)
        bpZero(t, "ブロッカー")
    },
    expect: ["自分.攻撃役.疲労: false → true", "相手.ブロッカー.疲労: false → true", "相手.ブロッカー.BP: 3000 → 0", "自分.手札: エンジェリックプレッシャー → ロクケラトプス", ...MAG, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})
console.log("=== 011-2 動く：相手のアタックステップでも、アタックしている相手のスピリットを BP0 にして1枚引く ===")
scenario({
    name: "sd23-011-2-opp-turn",
    start: { turn: "opp", phase: "attack", me: { nexuses: [nex(1)], hand: [ANGEL] }, opp: { spirits: [{ card: foe(3000), label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        bpZero(t, "攻撃役")
    },
    expect: ["相手.攻撃役.疲労: false → true", "相手.攻撃役.BP: 3000 → 0", "自分.手札: エンジェリックプレッシャー → ロクケラトプス", ...MAG, "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})
console.log("=== 011-2 動く：別のバトルで別の相手のスピリットが初めて BP0 になれば再度引く ===")
scenario({
    name: "sd23-011-2-twice",
    start: { phase: "attack", me: { nexuses: [nex(1)], spirits: [{ card: VAN, label: "攻撃役" }, { card: VAN, label: "攻撃役B" }], hand: [ANGEL, ANGEL] }, opp: { spirits: [{ card: foe(3000), label: "ブロッカー" }, { card: foe(3000), label: "ブロッカーB" }] } },
    steps(t) {
        battle(t)
        bpZero(t, "ブロッカー")
        t.closeFlash()
        battle(t, "攻撃役B", "ブロッカーB")
        bpZero(t, "ブロッカーB")
        t.closeFlash()
    },
    expect: ["自分.攻撃役.疲労: false → true", "自分.攻撃役B.疲労: false → true", "相手.ブロッカー.場所: フィールド → なし", "相手.ブロッカーB.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(foe(3000), foe(3000))}`, `自分.手札: ${nm(ANGEL, ANGEL)} → ${nm(VAN, VAN)}`, `自分.トラッシュ: なし → ${nm(ANGEL, ANGEL)}`, "自分.デッキ枚数: 40 → 38", "相手.リザーブ: 10 → 12"],
    ignore: /トラッシュのコア|^自分\.リザーブ$/,
})
console.log("=== 011-2 動かない：Lv1（コア0）では引かない ===")
scenario({
    name: "sd23-011-2-lv1",
    start: { phase: "attack", me: me2(0), opp: { spirits: [{ card: foe(3000), label: "ブロッカー" }] } },
    steps(t) {
        battle(t)
        bpZero(t, "ブロッカー")
    },
    expect: ["自分.攻撃役.疲労: false → true", "相手.ブロッカー.疲労: false → true", "相手.ブロッカー.BP: 3000 → 0", "自分.手札: エンジェリックプレッシャー → なし", ...MAG],
    ignore: NOISE,
})
console.log("=== 011-2 動かない：バトルしていない相手のスピリットが BP0 になっても引かない ===")
scenario({
    name: "sd23-011-2-not-battling",
    start: { phase: "attack", me: me2(1), opp: { spirits: [{ card: foe(3000), label: "ブロッカー" }, { card: foe(3000), label: "傍観" }] } },
    steps(t) {
        battle(t)
        bpZero(t, "傍観")
    },
    expect: ["自分.攻撃役.疲労: false → true", "相手.ブロッカー.疲労: false → true", "相手.傍観.BP: 3000 → 0", "自分.手札: エンジェリックプレッシャー → なし", ...MAG],
    ignore: NOISE,
})
console.log("=== 011-2 動かない：すでに BP0 のスピリットは新しく BP0 になっていないので引かない ===")
scenario({
    name: "sd23-011-2-already",
    start: { phase: "attack", me: me2(1), opp: { spirits: [{ card: foe(0), label: "ブロッカー" }] } },
    steps(t) {
        battle(t)
        bpZero(t, "ブロッカー")
    },
    expect: ["自分.攻撃役.疲労: false → true", "相手.ブロッカー.疲労: false → true", "自分.手札: エンジェリックプレッシャー → なし", ...MAG],
    ignore: NOISE,
})

// ---- 012 イエローアラート（フラッシュ。コスト2） ----
const ALERT = "イエローアラート"
const castAlert = (t: ScenarioCtx, target: string): void => t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(target) })
const H12 = [`自分.手札: ${ALERT} → なし`, `自分.トラッシュ: なし → ${ALERT}`]
const oppTurn = (me: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, me: { hand: [M012], ...me }, opp: { spirits: [{ card: foe(5000), label: "攻撃役" }] } })
console.log("=== 012-1 動く：相手のターンのフラッシュで使い、相手のスピリットが BP-2000、疲労した自分の黄のスピリットが回復する ===")
scenario({
    name: "sd23-012-opp-turn",
    start: oppTurn({ spirits: [{ card: C002, label: "疲れた黄", rested: true }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        castAlert(t, "攻撃役")
    },
    expect: ["相手.攻撃役.疲労: false → true", "相手.攻撃役.BP: 5000 → 3000", ...H12, "自分.疲れた黄.疲労: true → false"],
    ignore: NOISE,
})
console.log("=== 012-1 動く：自分のターンで使えば BP-2000 だけ（回復しない） ===")
scenario({
    name: "sd23-012-own-turn",
    start: { phase: "attack", me: { hand: [M012], spirits: [{ card: C002, label: "疲れた黄", rested: true }, { card: VAN, label: "攻撃役" }] }, opp: { spirits: [{ card: foe(5000), label: "敵" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        castAlert(t, "敵")
    },
    expect: ["自分.攻撃役.疲労: false → true", "相手.敵.BP: 5000 → 3000", ...H12],
    ignore: NOISE,
})
console.log("=== 012-1 動く：黄のスピリットが回復状態のものしかいなくても使用できる（回復は何も起きない） ===")
scenario({
    name: "sd23-012-active-yellow",
    start: oppTurn({ spirits: [{ card: C002, label: "元気な黄" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        castAlert(t, "攻撃役")
    },
    expect: ["相手.攻撃役.疲労: false → true", "相手.攻撃役.BP: 5000 → 3000", ...H12],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：黄でない（赤）のスピリットは回復の対象にならない ===")
scenario({
    name: "sd23-012-red-not-recovered",
    start: oppTurn({ spirits: [{ card: VAN, label: "疲れた赤", rested: true }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        castAlert(t, "攻撃役")
    },
    expect: ["相手.攻撃役.疲労: false → true", "相手.攻撃役.BP: 5000 → 3000", ...H12],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：相手のスピリットがいなければ使用できない ===")
scenario({
    name: "sd23-012-no-foe",
    start: { phase: "attack", me: { hand: [M012], spirits: [{ card: VAN, label: "攻撃役" }] }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：相手のアルティメットしかいなければ使用できない ===")
scenario({
    name: "sd23-012-ult-only",
    start: { phase: "attack", me: { hand: [M012], spirits: [{ card: VAN, label: "攻撃役" }] }, opp: { ultimates: [{ card: LOWU, label: "相手のU" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("opp", { type: "pass" })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: ["自分.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：メインステップでは使えない（メイン効果が無い） ===")
scenario({
    name: "sd23-012-main",
    start: { me: { hand: [M012] }, opp: { spirits: [{ card: foe(5000), label: "敵" }] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "main", targetInstanceId: t.id("敵") })
    },
    expect: [],
    ignore: NOISE,
})
void foeName
console.log("すべてのチェックに合格しました 🎉（part1113）")
