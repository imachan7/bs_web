// smoke パート1098（SD20 白 013・014 マジック：処理順の表 SD20_PLAN_white.md の「テスト」欄。期待値役が効果文だけから書いた）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { skip, yes } from "./sd24blue"
import { LOWU, MEGA, OPP_U, R3, tryAns } from "./sd19red"
import { C001, FRES, HOLY, M013, M014, NOISE, U008, VAN, WGUN, nm, pick, verify, verifyParts, verifySD20, B4 } from "./sd20white"

const BREAK = "BS12-076" // ブレイヴブレイク（紫マジック・コスト5・フラッシュ：相手の合体スピリット1体のブレイヴ1つを破壊）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤ブレイヴ・コスト3・合体条件なし）
console.log("=== 前提: カードの機械確認 ===")
{
    verifySD20()
    verifyParts()
    verify(BREAK, "ブレイヴブレイク", "magic", 5, "purple")
    verify(BRAVE, "剣鎧竜バスター・ドラゴン", "brave", 3, "red")
    verify(MEGA, "城塞龍メガロン", "spirit", 5, "red")
    verify(R3, "メタルバーン", "spirit", 3, "red")
    verify(OPP_U, "アルティメット・ゴラドン", "ultimate", 4, "red")
    verify(B4, "ディープ・アーノルド", "spirit", 4, "blue")
}

// 優先権が相手にあれば先にパスさせてから、自分がフラッシュでマジックを使う
const castFlash = (t: ScenarioCtx, handIndex: number, target?: string): void => {
    if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
    t.act("me", { type: "castMagic", handIndex, timing: "flash", ...(target ? { targetInstanceId: t.id(target) } : {}) })
}

// ---- 013 ----
const C13 = "アルティメットパワー"
const HAND13 = [`自分.手札: ${C13} → なし`, `自分.トラッシュ: なし → ${C13}`]
console.log("=== 013-1 動く：自分のアルティメット（BP7000）を選び、バトル中に BP+3000 でBP8000のブロッカーに勝つ ===")
scenario({
    name: "sd20-013-own-ultimate",
    start: { phase: "attack", me: { hand: [M013], ultimates: [{ card: U008, cores: 1 }] }, opp: { spirits: [{ card: MEGA, cores: 3, label: "ブロッカー" }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("アルティメットキャノン・ベル") })
        t.closeFlash()
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        castFlash(t, 0, "アルティメットキャノン・ベル")
        t.closeFlash()
    },
    expect: [...HAND13, "自分.アルティメットキャノン・ベル.疲労: false → true", "自分.アルティメットキャノン・ベル.BP: 7000 → 10000", "相手.ブロッカー.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(MEGA)}`],
    ignore: NOISE,
})
console.log("=== 013-1 動く：相手のスピリットも選べる（BP+3000） ===")
scenario({
    name: "sd20-013-opp-spirit",
    start: { me: { hand: [M013] }, opp: { spirits: [{ card: VAN, label: "相手" }] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("相手") })
    },
    expect: [...HAND13, "相手.相手.BP: 1000 → 4000"],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：場にスピリットもアルティメットもいなければ使用できない ===")
scenario({
    name: "sd20-013-no-target",
    start: { me: { hand: [M013] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [],
})
console.log("=== 013-1 動かない：【装甲：白】の相手のスピリットしかいなければ選べない ===")
scenario({
    name: "sd20-013-armor",
    start: { me: { hand: [M013] }, opp: { spirits: [{ card: FRES, rested: true, label: "装甲" }] } },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("装甲") })
    },
    expect: [],
})
console.log("=== 013-1 動かない：ターンが変われば BP+3000 は消える ===")
scenario({
    name: "sd20-013-turn-end",
    start: { me: { hand: [M013], spirits: [{ card: VAN }] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("ロクケラトプス") })
        t.act("me", { type: "endTurn" })
    },
    expect: HAND13,
    ignore: new RegExp(`${NOISE.source}|^相手\\.|^自分\\.ロクケラトプス\\.(疲労|コア)$`),
})
console.log("=== 013-1 動かない：解決した後に出たスピリットには付かない ===")
scenario({
    name: "sd20-013-later-spirit",
    start: { me: { hand: [M013, WGUN], spirits: [{ card: VAN }] } },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id("ロクケラトプス") })
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${C13}、${nm(WGUN)} → なし`, HAND13[1]!, "自分.ロクケラトプス.BP: 1000 → 4000", "自分.バーサーカー・ガン.場所: なし → フィールド", "自分.バーサーカー・ガン.BP: なし → 1000"],
    ignore: new RegExp(`${NOISE.source}|^自分\\.バーサーカー・ガン\\.(疲労|コア|Lv)$`),
})

// ---- 014 ----
const BURST = { turn: "opp" as const, phase: "attack" as const, interactive: true }
const oppAttackTakeLife = (t: ScenarioCtx, attacker: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id(attacker) })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
// バーストの確認に答え（白のスピリットが1体ならコアの置き先は自動）、コストを払うかに答え、払うなら支払いを確定する
const burstFlow = (t: ScenarioCtx, pay: boolean): void => {
    tryAns(t, yes)
    tryAns(t, pay ? yes : skip)
    if (pay) tryAns(t, { type: "resolveChoice", option: "支払う" })
}
const OPP2 = { spirits: [{ card: MEGA, label: "攻撃役" }, { card: MEGA, label: "二体目" }] }
const BURST_LINES = ["自分.バースト: バーストシールド → なし", `自分.トラッシュ: なし → ${nm(M014)}`]
const TIRED2 = ["相手.攻撃役.疲労: false → true", "相手.二体目.疲労: false → true"]
const W = "自分.白.コア: 1 → 2"
const ignW = new RegExp(`${NOISE.source}|^自分\\.白\\.(Lv|BP)$`)

console.log("=== 014-1・014-2 動く：ライフ減少後、白のスピリットにコアを置き、コストを払って、このターンのコスト4以上のスピリットの2回目のアタックではライフが減らない ===")
scenario({
    name: "sd20-014-burst-pay",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: WGUN, label: "白" }] }, opp: OPP2 },
    steps(t) {
        oppAttackTakeLife(t, "攻撃役")
        burstFlow(t, true)
        oppAttackTakeLife(t, "二体目")
    },
    expect: ["自分.ライフ: 5 → 4", ...BURST_LINES, W, ...TIRED2],
    ignore: ignW,
})
console.log("=== 014-1 動かない：コストを払わなければ（コアは置かれるが）フラッシュ効果は発揮されず、2回目のアタックで減る ===")
scenario({
    name: "sd20-014-burst-no-pay",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: WGUN, label: "白" }] }, opp: OPP2 },
    steps(t) {
        oppAttackTakeLife(t, "攻撃役")
        burstFlow(t, false)
        oppAttackTakeLife(t, "二体目")
    },
    expect: ["自分.ライフ: 5 → 3", ...BURST_LINES, W, ...TIRED2],
    ignore: ignW,
})
console.log("=== 014-1 動く：白のスピリットがいなくてもコア置きが不発になるだけで、「その後」以降（コスト払い）は行える ===")
scenario({
    name: "sd20-014-burst-no-white",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: VAN, label: "赤" }] }, opp: OPP2 },
    steps(t) {
        oppAttackTakeLife(t, "攻撃役")
        burstFlow(t, true)
        oppAttackTakeLife(t, "二体目")
    },
    expect: ["自分.ライフ: 5 → 4", ...BURST_LINES, ...TIRED2],
    ignore: NOISE,
})
// 減ったライフのコア1個はリザーブへ行くので、白のスピリット（置かれたコアを含む）がいると3を払えてしまう。払えない盤面は白のスピリットなしで組む
console.log("=== 014-1 動かない：払えない（リザーブ0・場のコアも足りない）なら、発動はできるが、フラッシュ効果は発揮されない ===")
scenario({
    name: "sd20-014-burst-cannot-pay",
    start: { ...BURST, me: { reserve: 0, burst: M014, spirits: [{ card: VAN, cores: 1, label: "赤" }] }, opp: OPP2 },
    steps(t) {
        oppAttackTakeLife(t, "攻撃役")
        burstFlow(t, true)
        oppAttackTakeLife(t, "二体目")
    },
    expect: ["自分.ライフ: 5 → 3", ...BURST_LINES, ...TIRED2],
    ignore: NOISE,
})
console.log("=== 014-1 動く：相手のアルティメットのアタックによるライフ減少でも発動する ===")
scenario({
    name: "sd20-014-burst-ult-attack",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: WGUN, label: "白" }] }, opp: { ultimates: [{ card: OPP_U, label: "攻撃役" }] } },
    steps(t) {
        oppAttackTakeLife(t, "攻撃役")
        burstFlow(t, false)
    },
    expect: ["自分.ライフ: 5 → 4", ...BURST_LINES, W, "相手.攻撃役.疲労: false → true"],
    ignore: ignW,
})
console.log("=== 014-1 動かない：ライフが減っていなければ（ブロックしたので）発動しない ===")
scenario({
    name: "sd20-014-burst-no-life-loss",
    start: { ...BURST, me: { burst: M014, spirits: [{ card: WGUN, label: "白" }] }, opp: { spirits: [{ card: MEGA, label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("白") })
        t.closeFlash()
    },
    expect: ["自分.白.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(WGUN)}`, "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})

// 014-2：手札から使うフラッシュ
const FL = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ ...BURST, me: { hand: [M014], ...me }, opp })
const H14 = ["自分.手札: バーストシールド → なし", `自分.トラッシュ: なし → ${nm(M014)}`]
const flashThenTake = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
console.log("=== 014-2 動く：コスト5のスピリットのアタックでライフが減らない ===")
scenario({
    name: "sd20-014-flash-cost5",
    start: FL({}, { spirits: [{ card: MEGA, label: "攻撃役" }] }),
    steps: flashThenTake,
    expect: [...H14, "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 014-2 動かない：コスト3のスピリットのアタックでは減る ===")
scenario({
    name: "sd20-014-flash-cost3",
    start: FL({}, { spirits: [{ card: R3, label: "攻撃役" }] }),
    steps: flashThenTake,
    expect: [...H14, "自分.ライフ: 5 → 4", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 014-2 動かない：コスト4のアルティメットのアタックでは減る（Q26567） ===")
scenario({
    name: "sd20-014-flash-ultimate",
    start: FL({}, { ultimates: [{ card: OPP_U, label: "攻撃役" }] }),
    steps: flashThenTake,
    expect: [...H14, "自分.ライフ: 5 → 4", "相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 014-2 動かない：アルティメットの効果による減少は止まらない（コスト4のアルティメットがヒットし、ブロックして効果でライフ1減る） ===")
scenario({
    name: "sd20-014-flash-ult-effect",
    start: FL({ spirits: [{ card: VAN, label: "ブロック役" }] }, { ultimates: [{ card: OPP_U, cores: 3, label: "攻撃役" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
        tryAns(t, pick(t, "ブロック役"))
        t.act("me", { type: "block", instanceId: t.id("ブロック役") })
        t.closeFlash()
    },
    expect: [H14[0]!, "自分.ライフ: 5 → 4", "自分.ブロック役.場所: フィールド → なし", `自分.トラッシュ: なし → ${nm(M014, VAN, VAN)}`, "相手.攻撃役.疲労: false → true", "自分.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})
console.log("=== 014-2 動く：合体スピリットは、スピリットとブレイヴのコストの合計（3＋3＝6）で見る ===")
const COMB = { spirits: [{ card: R3, label: "攻撃役", brave: { card: BRAVE, label: "ブレイヴ" } }] }
const ignComb = new RegExp(`${NOISE.source}|^相手\\.攻撃役\\.(BP|Lv)$`)
scenario({
    name: "sd20-014-flash-combined",
    start: FL({}, COMB),
    steps: flashThenTake,
    expect: [...H14, "相手.攻撃役.疲労: false → true"],
    ignore: ignComb,
})
console.log("=== 014-2 動く：コストはライフが減る時点の値で見る。アタックの途中でブレイヴが外れてコスト3になれば、ライフは減る ===")
scenario({
    name: "sd20-014-flash-brave-removed",
    start: { ...BURST, me: { hand: [M014, BREAK] }, opp: COMB },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        castFlash(t, 0)
        castFlash(t, 0, "攻撃役")
        tryAns(t, pick(t, "ブレイヴ"))
        t.closeFlash()
        t.act("me", { type: "takeLife" })
    },
    expect: [`自分.手札: ${nm(M014, BREAK)} → なし`, `自分.トラッシュ: なし → ${nm(M014, BREAK)}`, "自分.ライフ: 5 → 4", "相手.ブレイヴ.場所: 合体 → なし", `相手.トラッシュ: なし → ${nm(BRAVE)}`, "相手.攻撃役.疲労: false → true"],
    ignore: ignComb,
})
void HOLY
void LOWU
void C001
console.log("すべてのチェックに合格しました 🎉（part1098）")
