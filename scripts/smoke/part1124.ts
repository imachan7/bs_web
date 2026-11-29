// smoke パート1124（SD26 赤 012〜015：処理順の表 SD26_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { assert } from "./helpers"
import { getCard } from "../../server/src/logic/GameState"
import {
    B3, BRAVE0, C012, C013, C014, C015, DOUBLE, N012, N013, N014, N015, NBRAVE0, NOISE, R3, RATA, SD19_U009, VAN, WGUN, B4,
    ans, bpNow, cardPick, castAfterBlock, deckLines, drain, foe, foeName, foeUlt, foeUltName, gone, nm, pick, scenario, skip, tired, top, tryAns, verifyParts, verifySD26, yes, PAY,
} from "./sd26red"
import type { ScenarioCtx } from "./sd26red"

console.log("=== 前提: カードの機械確認 ===")
verifySD26()
verifyParts()

const atkU = (t: ScenarioCtx, name: string): void => t.act("me", { type: "attack", instanceId: t.id(name) })

// ---- 012 大旗艦ドラグニック（ネクサス・コスト4・Lv1＝0コア／Lv2＝3コア） ----
// 012-1：Lv1･Lv2『相手のアタックステップ』相手によって自分のライフが減ったとき、BP5000以下の相手のスピリット1体を破壊する
const n12 = (cores: number, opp: Record<string, unknown>, me: Record<string, unknown> = {}) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    interactive: true,
    me: { nexuses: [{ card: C012, cores }], ...me },
    opp,
})
const take12 = (t: ScenarioCtx, target?: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
    if (target) ans(t, pick(t, target))
    t.closeFlash()
}
console.log("=== 012-1 動く：相手のアタックで自分のライフが減ったとき、BP5000 の相手のスピリットを破壊する（Lv1） ===")
scenario({
    name: "sd26-012-1-lv1",
    start: n12(0, { spirits: [{ card: foe(6000), label: "攻撃役" }, { card: foe(5000), label: "対象" }] }),
    steps: (t) => take12(t, "対象"),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", gone("相手", "対象"), `相手.トラッシュ: なし → ${foeName(5000)}`],
    ignore: NOISE,
})
console.log("=== 012-1 動く：Lv2 でも同じ ===")
scenario({
    name: "sd26-012-1-lv2",
    start: n12(3, { spirits: [{ card: foe(6000), label: "攻撃役" }, { card: foe(5000), label: "対象" }] }),
    steps: (t) => take12(t, "対象"),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", gone("相手", "対象"), `相手.トラッシュ: なし → ${foeName(5000)}`],
    ignore: NOISE,
})
console.log("=== 012-1 動く：ライフが同時に2減っても破壊は1回（シンボル2つの攻撃役 BP4000 も BP5000 以下だが、選んだ1体だけ） ===")
scenario({
    name: "sd26-012-1-double",
    start: n12(0, { spirits: [{ card: DOUBLE, label: "攻撃役" }, { card: foe(5000), label: "対象" }] }),
    steps: (t) => take12(t, "対象"),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 3", gone("相手", "対象"), `相手.トラッシュ: なし → ${foeName(5000)}`],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：BP6000 しかいなければ不発 ===")
scenario({
    name: "sd26-012-1-high",
    start: n12(0, { spirits: [{ card: foe(6000), label: "攻撃役" }] }),
    steps: (t) => take12(t),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：相手のアルティメット（BP3000）は選べない ===")
scenario({
    name: "sd26-012-1-ult",
    start: n12(0, { spirits: [{ card: foe(6000), label: "攻撃役" }], ultimates: [{ card: foeUlt(3000), label: "相手のU" }] }),
    steps: (t) => take12(t),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：ブロックしてライフが減らなければ発揮しない ===")
scenario({
    name: "sd26-012-1-blocked",
    start: n12(0, { spirits: [{ card: foe(6000), label: "攻撃役" }, { card: foe(5000), label: "対象" }] }, { spirits: [{ card: foe(9000), label: "防御役" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("防御役") })
        t.closeFlash()
    },
    expect: [tired("自分", "防御役"), gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${foeName(6000)}`],
    ignore: NOISE,
})
console.log("=== 012-1 動かない：自分のアタックステップ（相手のライフが減る）では発揮しない ===")
scenario({
    name: "sd26-012-1-own-attack",
    start: { phase: "attack", me: { nexuses: [{ card: C012, cores: 0 }], spirits: [{ card: foe(1000), label: "自分役" }] }, opp: { spirits: [{ card: foe(5000), label: "対象" }] } },
    steps(t) {
        atkU(t, "自分役")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", "自分役"), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// 012-2：Lv2『自分のドローステップ』ドローの枚数を+1枚する（Lv2 のこのネクサスが2つなら +2）
// ターンを渡して引く枚数だけを見る（ほかの変化は本題でないので外す）
const onlyCards = /^(?!(自分|相手)\.(手札|デッキ枚数)$)/
const drew = (side: "自分" | "相手", n: number): string[] => [`${side}.手札: なし → ${nm(...Array(n).fill(VAN))}`, `${side}.デッキ枚数: 40 → ${40 - n}`]
console.log("=== 012-2 動く：Lv2 のドローステップは2枚引く ===")
scenario({
    name: "sd26-012-2-lv2",
    start: { turn: "opp", me: { nexuses: [{ card: C012, cores: 3 }] } },
    steps: (t) => t.act("opp", { type: "endTurn" }),
    expect: drew("自分", 2),
    ignore: onlyCards,
})
console.log("=== 012-2 動く：Lv2 のネクサスが2つなら3枚引く ===")
scenario({
    name: "sd26-012-2-two",
    start: { turn: "opp", me: { nexuses: [{ card: C012, cores: 3, label: "A" }, { card: C012, cores: 3, label: "B" }] } },
    steps: (t) => t.act("opp", { type: "endTurn" }),
    expect: drew("自分", 3),
    ignore: onlyCards,
})
console.log("=== 012-2 動かない：Lv1 では増えない（1枚） ===")
scenario({
    name: "sd26-012-2-lv1",
    start: { turn: "opp", me: { nexuses: [{ card: C012, cores: 0 }] } },
    steps: (t) => t.act("opp", { type: "endTurn" }),
    expect: drew("自分", 1),
    ignore: onlyCards,
})
console.log("=== 012-2 動かない：相手のドローステップには効かない（相手は1枚） ===")
scenario({
    name: "sd26-012-2-opp",
    start: { me: { nexuses: [{ card: C012, cores: 3 }] } },
    steps: (t) => t.act("me", { type: "endTurn" }),
    expect: drew("相手", 1),
    ignore: onlyCards,
})
console.log("=== 012-2 動く：デッキが1枚しか無ければ引ける分だけ（負けない） ===")
scenario({
    name: "sd26-012-2-short",
    start: { turn: "opp", me: { nexuses: [{ card: C012, cores: 3 }], deck: [VAN] } },
    steps: (t) => t.act("opp", { type: "endTurn" }),
    expect: [`自分.手札: なし → ${nm(VAN)}`, "自分.デッキ枚数: 1 → 0"],
    ignore: onlyCards,
})

// ---- 013 フェイタルドロー（マジック・コスト4） ----
const cast13 = (t: ScenarioCtx): void => t.act("me", { type: "castMagic", handIndex: 0, timing: "main" })
const magic13 = (life: number, deck?: string[]) => ({ me: { life, hand: [C013], ...(deck ? { deck } : {}) } })
const used13 = [`自分.トラッシュ: なし → ${N013}`]
console.log("=== 013-1 動く：ライフ2で3枚引く（2枚＋さらに1枚） ===")
scenario({
    name: "sd26-013-1-life2",
    start: { ...magic13(2) },
    steps: cast13,
    expect: [`自分.手札: ${N013} → ${nm(VAN, VAN, VAN)}`, "自分.デッキ枚数: 40 → 37", ...used13],
    ignore: NOISE,
})
console.log("=== 013-1 動く：ライフ1でも3枚引く ===")
scenario({
    name: "sd26-013-1-life1",
    start: { ...magic13(1) },
    steps: cast13,
    expect: [`自分.手札: ${N013} → ${nm(VAN, VAN, VAN)}`, "自分.デッキ枚数: 40 → 37", ...used13],
    ignore: NOISE,
})
console.log("=== 013-1 動かない：ライフ3では2枚だけ ===")
scenario({
    name: "sd26-013-1-life3",
    start: { ...magic13(3) },
    steps: cast13,
    expect: [`自分.手札: ${N013} → ${nm(VAN, VAN)}`, "自分.デッキ枚数: 40 → 38", ...used13],
    ignore: NOISE,
})
console.log("=== 013-1 動く：デッキが1枚しか無ければ引ける分だけ引き、負けない ===")
scenario({
    name: "sd26-013-1-short",
    start: { ...magic13(2, [VAN]) },
    steps: cast13,
    expect: [`自分.手札: ${N013} → ${nm(VAN)}`, "自分.デッキ枚数: 1 → 0", ...used13],
    ignore: NOISE,
})

// 013-2：フラッシュ：このターンの間、スピリット/アルティメット1体をBP+2000する（自分・相手どちらからも選べる）
const fl13 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ phase: "attack" as const, me: { hand: [C013], ...me }, opp })
const cast13f = (t: ScenarioCtx, target: string): void => {
    atkU(t, "攻撃役")
    if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
    t.act("me", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: t.id(target) })
}
const used13f = [tired("自分", "攻撃役"), `自分.手札: ${N013} → なし`, ...used13]
console.log("=== 013-2 動く：バトル中のフラッシュで相手のアルティメット1体を BP+2000 ===")
scenario({
    name: "sd26-013-2-opp-ult",
    start: fl13({ spirits: [{ card: foe(3000), label: "攻撃役" }] }, { ultimates: [{ card: foeUlt(2000), label: "相手のU" }] }),
    steps: (t) => cast13f(t, "相手のU"),
    expect: [...used13f, "相手.相手のU.BP: 2000 → 4000"],
    ignore: NOISE,
})
console.log("=== 013-2 動く：自分のスピリットも選べる ===")
scenario({
    name: "sd26-013-2-own",
    start: fl13({ spirits: [{ card: foe(3000), label: "攻撃役" }] }, {}),
    steps: (t) => cast13f(t, "攻撃役"),
    expect: [...used13f, "自分.攻撃役.BP: 3000 → 5000"],
    ignore: NOISE,
})
console.log("=== 013-2 動く：このターンの間 +2000。ターンが終われば戻る ===")
scenario({
    name: "sd26-013-2-turn-end",
    start: fl13({ spirits: [{ card: foe(3000), label: "攻撃役" }] }, {}),
    steps(t) {
        cast13f(t, "攻撃役")
        assert(bpNow(t, "自分.攻撃役") === 5000, "使った直後は BP5000")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        t.act("me", { type: "endTurn" })
    },
    expect: [],
    ignore: /^(?!自分\.攻撃役\.BP$)/,
})
console.log("=== 013-2 動かない：場にスピリットもアルティメットもいなければ使用できない ===")
scenario({
    name: "sd26-013-2-no-target",
    start: { me: { hand: [C013] } },
    steps: (t) => t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" }),
    expect: [],
})
console.log("=== 013-2 動かない：【装甲：赤】のスピリットしかいなければ対象にできず、使用できない ===")
scenario({
    name: "sd26-013-2-armor",
    start: { me: { hand: [C013] }, opp: { spirits: [{ card: RATA }] } },
    steps: (t) => t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" }),
    expect: [],
})

// ---- 014 ドラゴニックウォール（マジック・コスト4） ----
// 014-1：バースト：相手のスピリット/アルティメットのアタック後、このターンの間、自分のスピリット/アルティメット1体を BP+5000
const b14 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { burst: C014, spirits: [{ card: foe(1000), label: "味方" }], ...me }, opp })
const oppAtk = { spirits: [{ card: foe(3000), label: "攻撃役" }] }
// 相手のアタックを受ける → バーストの発動 →（対象）→ 続けて払うか。pay: true＝払う／false＝断る／null＝確認なし
const flow14 = (t: ScenarioCtx, pay: boolean | null, target?: string): void => {
    // バーストの発動の確認はアタック宣言の直後（part1085 と同じ）
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    tryAns(t, yes)
    if (target) tryAns(t, pick(t, target))
    if (pay !== null) tryAns(t, pay ? yes : skip)
    if (pay) tryAns(t, PAY)
    t.closeFlash()
    t.act("me", { type: "takeLife" })
    t.closeFlash()
}
const used14 = [`自分.バースト: ${N014} → なし`]
console.log("=== 014-1 動く：相手のスピリットのアタック後に発動し、自分のスピリット1体を BP+5000（払わない） ===")
scenario({
    name: "sd26-014-1-spirit",
    start: b14({}, oppAtk),
    steps: (t) => flow14(t, false),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", ...used14, "自分.味方.BP: 1000 → 6000", `自分.トラッシュ: なし → ${N014}`],
    ignore: NOISE,
})
console.log("=== 014-1 動く：相手のアルティメットのアタック後にも発動する ===")
scenario({
    name: "sd26-014-1-ult",
    start: b14({}, { ultimates: [{ card: foeUlt(3000), label: "攻撃役" }] }),
    steps: (t) => flow14(t, false),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", ...used14, "自分.味方.BP: 1000 → 6000", `自分.トラッシュ: なし → ${N014}`],
    ignore: NOISE,
})
console.log("=== 014-1 動く：自分の場に1体もいなくても発動はでき、不発でトラッシュへ行く ===")
scenario({
    name: "sd26-014-1-no-own",
    start: b14({ spirits: [] }, oppAtk),
    steps: (t) => flow14(t, false),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", ...used14, `自分.トラッシュ: なし → ${N014}`],
    ignore: NOISE,
})
console.log("=== 014-1 動かない：自分のアタックでは発動しない（相手のアタックではない） ===")
scenario({
    name: "sd26-014-1-own-attack",
    start: { phase: "attack", me: { burst: C014, spirits: [{ card: foe(1000), label: "味方" }] } },
    steps(t) {
        atkU(t, "味方")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", "味方"), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// 014-2：その後コストを支払うことで、このカードのフラッシュ効果（014-3）を発揮する
console.log("=== 014-2 動く：コスト4を払い、フラッシュ効果の「自分の赤のスピリット1体を破壊する」が発揮される ===")
scenario({
    name: "sd26-014-2-pay",
    start: b14({}, oppAtk),
    steps: (t) => flow14(t, true),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", ...used14, gone("自分", "味方"), `自分.トラッシュ: なし → ${nm(C014, foe(1000))}`, "自分.デッキ枚数: 40 → 39", "自分.手札: なし → ロクケラトプス"],
    ignore: NOISE,
})
console.log("=== 014-2 動かない：払えなければ発揮せずトラッシュへ（リザーブ0・場のコア1個では4個に足りない） ===")
scenario({
    name: "sd26-014-2-cannot-pay",
    start: b14({ reserve: 0 }, oppAtk),
    steps: (t) => flow14(t, null),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", ...used14, "自分.味方.BP: 1000 → 6000", `自分.トラッシュ: なし → ${N014}`],
    ignore: NOISE,
})

// 014-3：フラッシュ：自分の赤のスピリット1体を破壊することで、このバトルが終了したとき、アタックステップを終了する（『相手のアタックステップ』でしか使えない）
const f14 = (me: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { hand: [C014], ...me }, opp: { spirits: [{ card: foe(3000), label: "攻撃役1" }, { card: foe(3000), label: "攻撃役2" }] } })
console.log("=== 014-3 動く：相手のアタックのフラッシュで自分の赤のスピリットを破壊し、このバトルが終わるとアタックステップが終わる（2体目はアタックできない） ===")
scenario({
    name: "sd26-014-3-use",
    start: f14({ spirits: [{ card: foe(1000), label: "犠牲" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役1") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        ans(t, pick(t, "犠牲"))
        t.closeFlash()
        t.act("me", { type: "takeLife" })
        t.actRejected("opp", { type: "attack", instanceId: t.id("攻撃役2") })
    },
    expect: [tired("相手", "攻撃役1"), "自分.ライフ: 5 → 4", "自分.デッキ枚数: 40 → 39", `自分.手札: ${N014} → ロクケラトプス`, gone("自分", "犠牲"), `自分.トラッシュ: なし → ${nm(C014, foe(1000))}`],
    ignore: NOISE,
})
console.log("=== 014-3 動かない：赤のスピリットがいなければ（白だけでも）使えない ===")
scenario({
    name: "sd26-014-3-no-red",
    start: f14({ spirits: [{ card: WGUN, label: "白" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役1") })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [tired("相手", "攻撃役1")],
    ignore: NOISE,
})
console.log("=== 014-3 動かない：自分のアタックステップのフラッシュでは使えない ===")
scenario({
    name: "sd26-014-3-own-attack",
    start: { phase: "attack", me: { hand: [C014], spirits: [{ card: foe(1000), label: "犠牲" }, { card: foe(2000), label: "攻撃役" }] } },
    steps(t) {
        atkU(t, "攻撃役")
        if (t.state.priorityPlayer !== t.me) t.act("opp", { type: "pass" })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [tired("自分", "攻撃役")],
    ignore: NOISE,
})
console.log("=== 014-3 動かない：メインステップでは使えない ===")
scenario({
    name: "sd26-014-3-main",
    start: { me: { hand: [C014], spirits: [{ card: foe(1000), label: "犠牲" }] } },
    steps: (t) => t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" }),
    expect: [],
})

// ---- 015 サンブレイカー（マジック・コスト5） ----
// 015-1：【トリガーカウンター】相手のUトリガーがヒットしたとき、ヒット効果発揮前に使用できる。2枚引き、ヒットしたカードが赤ならガードとする
// 相手のアルティメット＝ドラグノ究極兵（Lv3 で Uトリガー：ヒットで「相手は可能ならブロックする」。コスト5＝コスト4以下の札でヒット）。ヒットされるのは自分のデッキ
const tc = (me: Record<string, unknown>, opp: Record<string, unknown> = {}) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    interactive: true,
    me: { hand: [C015], spirits: [{ card: foe(1000), label: "ブロッカー" }], ...me },
    opp: { ultimates: [{ card: SD19_U009, cores: 1, label: "相手のU" }], ...opp },
})
const tcAttack = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
    drain(t, 4, yes, cardPick(0), PAY)
    t.closeFlash()
}
const drew2 = (n = 2): string[] => [`自分.手札: ${N015} → ${nm(...Array(n).fill(VAN))}`, `自分.デッキ枚数: 40 → ${40 - 1 - n}`]
const TU = tired("相手", "ドラグノ究極兵").replace("ドラグノ究極兵", "相手のU")
console.log("=== 015-1 動く：ヒットした札が赤なら2枚引いてガード。ヒット効果（必ずブロック）は発揮せず、ブロックせずにライフを受けられる ===")
scenario({
    name: "sd26-015-1-guard",
    start: tc({ deck: top(R3) }),
    steps(t) {
        tcAttack(t)
        t.act("me", { type: "takeLife" })
    },
    expect: [TU, "自分.ライフ: 5 → 4", ...drew2(), `自分.トラッシュ: なし → ${nm(R3, C015)}`],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：ヒットした札が赤でなければガードにならず、2枚引くだけ（ヒット効果で必ずブロックする） ===")
scenario({
    name: "sd26-015-1-not-red",
    start: tc({ deck: top(B3) }),
    steps(t) {
        tcAttack(t)
        t.actRejected("me", { type: "takeLife" })
        t.act("me", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [TU, "自分.ライフ: 5 → 4", ...drew2(), `自分.トラッシュ: なし → ${nm(B3, C015, foe(1000))}`, gone("自分", "ブロッカー")],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：コストを払えなければ使うかを聞かれず、ヒット効果が発揮される（リザーブ0） ===")
scenario({
    name: "sd26-015-1-cannot-pay",
    start: tc({ deck: top(R3), reserve: 0 }),
    steps(t) {
        tcAttack(t)
        t.actRejected("me", { type: "takeLife" })
        t.act("me", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [TU, "自分.ライフ: 5 → 4", `自分.デッキ枚数: 40 → 39`, `自分.トラッシュ: なし → ${nm(R3, foe(1000))}`, gone("自分", "ブロッカー")],
    ignore: NOISE,
})
console.log("=== 015-1 動かない：自分のUトリガーがヒットしても（相手のUトリガーではないので）使えない ===")
scenario({
    name: "sd26-015-1-own-u",
    start: { phase: "attack", me: { hand: [C015], ultimates: [{ card: SD19_U009, cores: 1 }] }, opp: { deck: top(B3) } },
    steps(t) {
        atkU(t, "ドラグノ究極兵")
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", "ドラグノ究極兵"), ...deckLines(B3), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 015-1 動く：デッキ0枚なら引けないが、赤ならガードにはなる ===")
scenario({
    name: "sd26-015-1-empty",
    start: tc({ deck: [R3] }),
    steps(t) {
        tcAttack(t)
        t.act("me", { type: "takeLife" })
    },
    expect: [TU, "自分.ライフ: 5 → 4", `自分.手札: ${N015} → なし`, "自分.デッキ枚数: 1 → 0", `自分.トラッシュ: なし → ${nm(R3, C015)}`],
    ignore: NOISE,
})

// 015-2：フラッシュ：このターンの間、自分の合体スピリット/合体アルティメットが BP を比べ相手のスピリット/アルティメットだけを破壊したとき、相手のライフのコア1個を相手のリザーブに置く
const m15 = (host: Record<string, unknown>, blocker: number) => ({
    phase: "attack" as const,
    me: { hand: [C015], spirits: [{ card: R3, label: "合体役", ...host }] },
    opp: { spirits: [{ card: foe(blocker), label: "ブロッカー" }] },
})
const flow15 = (t: ScenarioCtx): void => {
    atkU(t, "合体役")
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
    castAfterBlock(t)
    t.closeFlash()
}
const cast15 = [`自分.手札: ${N015} → なし`, `自分.トラッシュ: なし → ${N015}`]
console.log("=== 015-2 動く：合体スピリットが BP を比べて相手のスピリットだけを破壊したら、相手のライフのコア1個がリザーブへ ===")
scenario({
    name: "sd26-015-2-win",
    start: m15({ brave: { card: BRAVE0 } }, 1000),
    steps: flow15,
    expect: [tired("自分", "合体役"), ...cast15, gone("相手", "ブロッカー"), `相手.トラッシュ: なし → ${foeName(1000)}`, "相手.ライフ: 5 → 4"],
    ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.${NBRAVE0}\\.`),
})
console.log("=== 015-2 動かない：合体していないスピリットでは誘発しない ===")
scenario({
    name: "sd26-015-2-no-brave",
    start: m15({}, 1000),
    steps: flow15,
    expect: [tired("自分", "合体役"), ...cast15, gone("相手", "ブロッカー"), `相手.トラッシュ: なし → ${foeName(1000)}`],
    ignore: NOISE,
})
console.log("=== 015-2 動かない：相打ち（自分の合体スピリットも破壊される）では誘発しない ===")
scenario({
    name: "sd26-015-2-draw",
    start: m15({ brave: { card: BRAVE0 } }, 3000),
    steps: flow15,
    expect: [gone("自分", "合体役"), ...cast15.slice(0, 1), gone("相手", "ブロッカー"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: new RegExp(`リザーブ|トラッシュのコア|^自分\\.(トラッシュ|${NBRAVE0}\\.)`),
})

// 015-1：【トリガーカウンター】の使用もマジックの使用（使用時の誘発と使用回数。effectUse.ts 冒頭・2026-11-14 ユーザー確認）
const MIKA = "BS08-X33" // 堕天使ミカファール（Lv3 のとき相手がマジックを使用したらアタックステップ中に1枚引く）
assert(getCard(MIKA).name === "堕天使ミカファール", "ミカファールの cardId")
console.log("=== 015-1 相手が使うマジック使用時の誘発：相手が【トリガーカウンター】を使ったら、こちらの opponentMagicUsed が起きる ===")
scenario({
    name: "sd26-015-1-used-trigger",
    start: tc({ deck: top(R3) }, { spirits: [{ card: MIKA, cores: 5, label: "ミカ" }] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
        drain(t, 4, yes, cardPick(0), PAY)
        t.closeFlash()
    },
    expect: [TU, ...drew2(), `自分.トラッシュ: なし → ${nm(R3, C015)}`, `相手.手札: なし → ${nm(VAN)}`, "相手.デッキ枚数: 40 → 39"],
    ignore: NOISE,
})
console.log("=== 015-1 使用回数：【トリガーカウンター】を使うと magicUsedThisTurn が1増える ===")
scenario({
    name: "sd26-015-1-used-count",
    start: tc({ deck: top(R3) }),
    steps(t) {
        const before = t.state.magicUsedThisTurn.p1 + t.state.magicUsedThisTurn.p2
        t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
        drain(t, 4, yes, cardPick(0), PAY)
        assert(t.state.magicUsedThisTurn.p1 + t.state.magicUsedThisTurn.p2 === before + 1, "使用回数が1増える")
    },
    expect: [],
    ignore: /.*/,
})

console.log("すべてのチェックに合格しました 🎉（part1124）")
