// smoke パート1127（SD27 赤 X01・X02：処理順の表 SD27_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { getCard, assert } from "./helpers"
import {
    LOWU, N011, N012, NX01, NX02, UX01, UX02, VAN,
    blueCost, cardOfCost, costConditionScenes, drive, foe, foeUlt, light, light3, nm, scenario, uScene, verifyParts, verifySD27,
} from "./sd27red"
import type { ScenarioCtx } from "./sd27red"

console.log("=== 前提: カードの機械確認 ===")
verifySD27()
verifyParts()

const NZ = /リザーブ|トラッシュのコア/

// ---- X01-1 【召喚条件：コスト3以上の自分のスピリット1体以上】 ----
console.log("=== X01-1 召喚条件 ===")
costConditionScenes(UX01, NX01, 7, 3)

// ---- X01-2 【バースト：自分のライフ減少後】コストを支払わずに召喚する。その後、自分のライフが3以下のとき、BP12000以下の相手のスピリット/アルティメット1体を破壊する ----
const T3 = blueCost(3)
const T2 = blueCost(2)
const nmT3 = getCard(T3).name
const f12 = foe(12000)
const f13 = foe(13000)
const x01Ignore = new RegExp(`${NZ.source}|^自分\\.${NX01}\\.(疲労|コア|Lv|BP)$`)
const burstBoard = (o: { life: number; spirit?: string; oppSpirits?: { card: string; label?: string }[]; oppUlt?: { card: string; label?: string }[] }) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    interactive: true,
    me: { life: o.life, burst: UX01, spirits: [{ card: o.spirit ?? T3 }] },
    opp: { spirits: o.oppSpirits ?? [{ card: VAN, label: "攻撃" }, { card: f12, label: "敵12000" }], ...(o.oppUlt ? { ultimates: o.oppUlt } : {}) },
})
const attacked = (t: ScenarioCtx, attacker = "攻撃"): void => {
    t.act("opp", { type: "attack", instanceId: t.id(attacker) })
    t.closeFlash()
    t.act("me", { type: "takeLife" })
}
const summonedLines = (life: number): string[] => [`自分.ライフ: ${life} → ${life - 1}`, `自分.バースト: ${NX01} → なし`, `自分.${NX01}.場所: なし → アルティメット`]
console.log("=== X01-2 動く：ライフ4→3。無償で召喚し、ライフが3以下なので BP12000の相手のスピリットを破壊する ===")
scenario({
    name: "sd27-X01-2-ok",
    start: burstBoard({ life: 4 }),
    steps(t) {
        attacked(t)
        drive(t, { hosts: ["敵12000"] })
    },
    expect: [...summonedLines(4), "相手.攻撃.疲労: false → true", "相手.敵12000.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(f12)}`],
    ignore: x01Ignore,
})
console.log("=== X01-2 動く：アルティメットのアタックでライフが減っても発動する。相手のアルティメット（BP12000）も破壊の対象に選べる ===")
const u12 = foeUlt(12000)
scenario({
    name: "sd27-X01-2-ult-attack-ult-target",
    start: burstBoard({ life: 4, oppSpirits: [], oppUlt: [{ card: LOWU, label: "攻撃U" }, { card: u12, label: "敵U12000" }] }),
    steps(t) {
        attacked(t, "攻撃U")
        drive(t, { hosts: ["敵U12000"] })
    },
    expect: [...summonedLines(4), "相手.攻撃U.疲労: false → true", "相手.敵U12000.場所: アルティメット → なし", `相手.トラッシュ: なし → ${nm(u12)}`],
    ignore: x01Ignore,
})
console.log("=== X01-2 動かない：ライフ5→4（4以上）なら召喚するだけで破壊しない ===")
scenario({
    name: "sd27-X01-2-life4",
    start: burstBoard({ life: 5 }),
    steps(t) {
        attacked(t)
        drive(t, { hosts: ["敵12000"] })
    },
    expect: [...summonedLines(5), "相手.攻撃.疲労: false → true"],
    ignore: x01Ignore,
})
console.log("=== X01-2 動かない：召喚条件（コスト3以上のスピリット）を満たさなければ召喚されずトラッシュへ行くが、ライフ3以下なら破壊は行う ===")
scenario({
    name: "sd27-X01-2-no-condition",
    start: burstBoard({ life: 4, spirit: T2 }),
    steps(t) {
        attacked(t)
        drive(t, { hosts: ["敵12000"] })
    },
    expect: ["自分.ライフ: 4 → 3", `自分.バースト: ${NX01} → なし`, `自分.トラッシュ: なし → ${nm(UX01)}`, "相手.攻撃.疲労: false → true", "相手.敵12000.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(f12)}`],
    ignore: x01Ignore,
})
// アタックしてきたスピリットも候補になるので、攻撃役も BP13000 にする
console.log("=== X01-2 動かない：BP13000の相手しかいなければ破壊は不発（召喚はする） ===")
scenario({
    name: "sd27-X01-2-bp13000",
    start: burstBoard({ life: 4, oppSpirits: [{ card: f13, label: "攻撃" }, { card: f13, label: "敵13000" }] }),
    steps(t) {
        attacked(t)
        drive(t, { hosts: ["敵13000"] })
    },
    expect: [...summonedLines(4), "相手.攻撃.疲労: false → true"],
    ignore: x01Ignore,
})
console.log("=== X01-2 動かない：ライフが減っていなければ（ブロックして受けなければ）発動しない ===")
scenario({
    name: "sd27-X01-2-no-damage",
    start: {
        turn: "opp",
        phase: "attack",
        interactive: true,
        me: { life: 4, burst: UX01, spirits: [{ card: foe(5000), label: "防ぐ" }] },
        opp: { spirits: [{ card: foe(100), label: "攻撃" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("防ぐ") })
        t.closeFlash()
        assert(t.state.pendingChoice === null, "ライフが減っていないのでバーストの確認は出ない")
    },
    expect: ["自分.防ぐ.疲労: false → true", "相手.攻撃.場所: フィールド → なし", `相手.トラッシュ: なし → ${nm(foe(100))}`],
    ignore: x01Ignore,
})

// ---- X01-3 【Uトリガー】Lv4･Lv5 ヒットしたとき、相手のネクサスすべてを破壊し、自分はデッキから2枚ドローする ----
const u01 = { ult: UX01, name: NX01, cores: 3, hitCost: 6 }
const nmN011 = getCard(N011).name
const nmN012 = getCard(N012).name
const hit6 = cardOfCost(6)
const bothNexus = [{ card: N011, cores: 0 }, { card: N012, cores: 0 }]
const nexusGone = [`相手.${nmN011}.場所: ネクサス → なし`, `相手.${nmN012}.場所: ネクサス → なし`]
const draw2 = ["自分.デッキ枚数: 40 → 38", `自分.手札: なし → ${nm(VAN, VAN)}`]
console.log("=== X01-3 動く：ヒットして、相手のネクサス2つを同時に破壊し、2枚引く ===")
uScene({ ...u01, label: "hit", hit: true, opp: { nexuses: bothNexus }, oppTrash: [hit6, N011, N012], extra: [...nexusGone, ...draw2] })
console.log("=== X01-3 動く：相手のスピリットは破壊しない（ネクサスだけ） ===")
uScene({ ...u01, label: "spirit-stays", hit: true, opp: { nexuses: [{ card: N011, cores: 0 }], spirits: [{ card: VAN, label: "残るスピリット" }] }, oppTrash: [hit6, N011], extra: [`相手.${nmN011}.場所: ネクサス → なし`, ...draw2] })
console.log("=== X01-3 動く：相手にネクサスがいなくても2枚引く（破壊とドローは同時の別の動作） ===")
uScene({ ...u01, label: "no-nexus", hit: true, extra: draw2 })
console.log("=== X01-3 動く：デッキが1枚なら引けるぶん（1枚）だけ引く ===")
uScene({ ...u01, label: "deck1", hit: true, me: { deck: [VAN] }, extra: ["自分.デッキ枚数: 1 → 0", `自分.手札: なし → ${nm(VAN)}`] })
console.log("=== X01-3 動かない：コスト7の札ではヒットしない（破壊もドローもしない） ===")
uScene({ ...u01, label: "miss", hit: false, opp: { nexuses: bothNexus }, oppTrash: [cardOfCost(7)], extra: [] })
console.log("=== X01-3 動かない：Lv3 では Uトリガーを行わない ===")
uScene({ ...u01, cores: 1, label: "lv3", hit: true, noTrigger: true, opp: { nexuses: bothNexus }, extra: [] })

// ---- X02-1 【召喚条件：自分の赤スピリット/アルティメット1体以上】 ----
// コスト9・軽減 赤4つ＋アルティメット2つ。赤1つ（ロクケラトプス）または アルティメットのシンボル1つで軽減1＝コスト8。そのコア1個も支払いに使う：リザーブ＝（8−1）＋Lv3の1＝8
const x02Ignore = new RegExp(`${NZ.source}|^自分\\.${NX02}\\.(疲労|コア|Lv|BP)$|^相手\\.`)
console.log("=== X02-1 動く：赤スピリット1体（そのコアも支払いに使う）で召喚できる ===")
scenario({
    name: "sd27-X02-1-red-spirit",
    start: { me: { spirits: [{ card: VAN }], hand: [UX02], reserve: 8 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id(getCard(VAN).name), count: 1 }] })
    },
    expect: [`自分.手札: ${nm(UX02)} → なし`, `自分.${NX02}.場所: なし → アルティメット`, `自分.${getCard(VAN).name}.場所: フィールド → なし`, `自分.トラッシュ: なし → ${nm(VAN)}`],
    ignore: x02Ignore,
})
console.log("=== X02-1 動く：赤のアルティメットだけがいても召喚できる（アルティメットも数える） ===")
scenario({
    name: "sd27-X02-1-red-ultimate",
    // アルティメットのシンボル1つで軽減1（コスト8）。そのアルティメットのコア1個も支払いに使う（COST_MODEL §12）：リザーブ＝（8−1）＋Lv3の1＝8
    start: { me: { ultimates: [{ card: LOWU, label: "赤のU" }], hand: [UX02], reserve: 8 } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0, paySources: [{ instanceId: t.id("赤のU"), count: 1 }] })
    },
    expect: [`自分.手札: ${nm(UX02)} → なし`, `自分.${NX02}.場所: なし → アルティメット`, "自分.赤のU.場所: アルティメット → なし", `自分.トラッシュ: なし → ${nm(LOWU)}`],
    ignore: x02Ignore,
})
console.log("=== X02-1 動かない：赤でないスピリットだけ（白）では召喚できない ===")
scenario({
    name: "sd27-X02-1-white",
    start: { me: { spirits: [{ card: "BS01-074" }], hand: [UX02] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== X02-1 動かない：赤のネクサスだけ（スピリット・アルティメットがいない）では召喚できない ===")
scenario({
    name: "sd27-X02-1-nexus",
    start: { me: { nexuses: [{ card: N011, cores: 0 }], hand: [UX02] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})
console.log("=== X02-1 動かない：赤でないアルティメットだけ（青）では召喚できない ===")
scenario({
    name: "sd27-X02-1-blue-ultimate",
    start: { me: { ultimates: [{ card: "SD24-X01" }], hand: [UX02] } },
    steps(t) {
        t.actRejected("me", { type: "summon", handIndex: 0 })
    },
    expect: [],
})

// ---- X02-2 【Uトリガー】Lv3以上 ヒットしたとき、デッキを上から12枚まで好きなだけオープンし、光導スピリットを好きなだけ無償召喚、残りは破棄 ----
const LA = light(6, "光導AA")
const LBb = light(6, "光導BB")
const LC = light(6, "光導CC")
const nmLA = getCard(LA).name
const nmLB = getCard(LBb).name
const nmLC = getCard(LC).name
const u02 = { ult: UX02, name: NX02, cores: 1, hitCost: 8 }
const vans = (n: number): string[] => Array.from({ length: n }, () => VAN)
const deck12 = [LA, LBb, LC, ...vans(37)]
const lightLines = [nmLA, nmLB, nmLC].map((n) => `自分.${n}.場所: なし → フィールド`)
const lightIgnore = new RegExp(`${NZ.source}|^相手\\.ライフ$|^自分\\.(${nmLA}|${nmLB}|${nmLC})\\.(疲労|コア|Lv|BP)$`)
console.log("=== X02-2 動く：コスト8の札でヒット。12枚オープンして光導スピリット3枚を無償召喚し、残り9枚を破棄する ===")
uScene({
    ...u02,
    label: "hit",
    hit: true,
    interactive: true,
    me: { deck: deck12 },
    steps: (t) => drive(t, { declare: 12, cards: [nmLA, nmLB, nmLC] }),
    extra: ["自分.デッキ枚数: 40 → 28", `自分.トラッシュ: なし → ${nm(...vans(9))}`, ...lightLines],
    ignore: lightIgnore,
})
console.log("=== X02-2 動く：召喚しなかった光導スピリットも、残ったカードとして破棄する ===")
uScene({
    ...u02,
    label: "summon-none",
    hit: true,
    interactive: true,
    me: { deck: deck12 },
    steps: (t) => drive(t, { declare: 12, cards: [] }),
    extra: ["自分.デッキ枚数: 40 → 28", `自分.トラッシュ: なし → ${nm(LA, LBb, LC, ...vans(9))}`],
    ignore: lightIgnore,
})
console.log("=== X02-2 動く：オープンした中に光導スピリットが無ければ、全部破棄する ===")
uScene({
    ...u02,
    label: "no-light",
    hit: true,
    interactive: true,
    me: { deck: vans(40) },
    steps: (t) => drive(t, { declare: 12 }),
    extra: ["自分.デッキ枚数: 40 → 28", `自分.トラッシュ: なし → ${nm(...vans(12))}`],
    ignore: lightIgnore,
})
console.log("=== X02-2 動く：デッキが5枚なら5枚までしか宣言できない（光導スピリット1枚を召喚し、残り4枚を破棄） ===")
uScene({
    ...u02,
    label: "deck5",
    hit: true,
    interactive: true,
    me: { deck: [LA, ...vans(4)] },
    steps: (t) => drive(t, { declare: 12, cards: [nmLA] }),
    extra: ["自分.デッキ枚数: 5 → 0", `自分.トラッシュ: なし → ${nm(...vans(4))}`, `自分.${nmLA}.場所: なし → フィールド`],
    ignore: lightIgnore,
})
console.log("=== X02-2 動く：0枚を宣言すれば何もオープンしない ===")
uScene({
    ...u02,
    label: "declare0",
    hit: true,
    interactive: true,
    me: { deck: deck12 },
    steps: (t) => drive(t, { declare: 0 }),
    extra: [],
    ignore: lightIgnore,
})
console.log("=== X02-2 動かない：コスト9の札ではヒットせず、オープンしない ===")
uScene({ ...u02, label: "miss", hit: false, interactive: true, me: { deck: deck12 }, steps: (t) => drive(t, { declare: 12, cards: [nmLA] }), extra: [], ignore: lightIgnore })

// ---- X02-3 Lv4･Lv5 光導の自分のスピリットすべてを、最高Lvとして扱い、BP+5000する ----
const L3 = light3("光導Lv3役")
const nmL3 = getCard(L3).name
const P3 = light3("非光導Lv3役", "地竜")
const x03Board = (cores: number, mine: { card: string; cores?: number; label?: string }[], hand: string[] = []) => ({
    me: { ultimates: [{ card: UX02, cores }], spirits: mine, hand },
    opp: { spirits: [{ card: L3, label: "敵の光導" }] },
})
const addCore = (t: ScenarioCtx, n: number): void => {
    for (let i = 0; i < n; i++) t.act("me", { type: "moveCore", instanceId: t.id(NX02), direction: "add" })
}
const toLv4 = [`自分.${NX02}.コア: 1 → 3`, `自分.${NX02}.Lv: 3 → 4`, `自分.${NX02}.BP: 16000 → 26000`, "自分.リザーブ: 10 → 8"]
console.log("=== X02-3 動く：Lv4 になると、Lv1 の光導スピリットが最高Lv（Lv3）として扱われ BP4000＋5000。光導でないスピリット・相手の光導スピリットは変わらない ===")
scenario({
    name: "sd27-X02-3-lv4",
    start: x03Board(1, [{ card: L3 }, { card: P3 }]),
    steps: (t) => addCore(t, 2),
    expect: [...toLv4, `自分.${nmL3}.Lv: 1 → 3`, `自分.${nmL3}.BP: 2000 → 9000`],
    ignore: /トラッシュのコア/,
})
console.log("=== X02-3 動く：Lv2 の光導スピリットも最高Lv（Lv3）になる ===")
scenario({
    name: "sd27-X02-3-lv2",
    start: x03Board(1, [{ card: L3, cores: 2 }]),
    steps: (t) => addCore(t, 2),
    expect: [...toLv4, `自分.${nmL3}.Lv: 2 → 3`, `自分.${nmL3}.BP: 3000 → 9000`],
    ignore: /トラッシュのコア/,
})
console.log("=== X02-3 動かない：Lv3 のままでは効かない（コア2個では Lv3） ===")
scenario({
    name: "sd27-X02-3-still-lv3",
    start: x03Board(1, [{ card: L3 }]),
    steps: (t) => addCore(t, 1),
    expect: [`自分.${NX02}.コア: 1 → 2`, "自分.リザーブ: 10 → 9"],
    ignore: /トラッシュのコア/,
})
console.log("=== X02-3 動く：Lv4 の間に後から召喚した光導スピリットも最高Lv（Lv3）・BP+5000になる ===")
scenario({
    name: "sd27-X02-3-later",
    start: x03Board(3, [], [L3]),
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [`自分.手札: ${nm(L3)} → なし`, `自分.${nmL3}.場所: なし → フィールド`, `自分.${nmL3}.Lv: なし → 3`, `自分.${nmL3}.BP: なし → 9000`],
    ignore: new RegExp(`${NZ.source}|^自分\\.${nmL3}\\.(疲労|コア)$`),
})
console.log("すべてのチェックに合格しました 🎉（part1127）")
