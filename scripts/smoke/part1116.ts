// smoke パート1116（SD25 赤 001・002・003：処理順の表 SD25_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import {
    B1, C001, C002, C003, FLAME, MYOL, N001, N002, N003, N005, NOISE, RIBBON, RW, STAR_U, U005, VAN,
    foe, foeName, foeUlt, nm, pick, scenario, summonLines, summoned, tired, gone, verifyParts, verifySD25,
} from "./sd25red"
import type { ScenarioCtx } from "./sd25red"

const FLAME_NAME = "フレイムサイクロン"
console.log("=== 前提: カードの機械確認 ===")
verifySD25()
verifyParts()

// ---- 001 ルクバート・ドラゴン（コスト1・Lv1 BP1000／Lv2＝2コア BP3000／Lv3＝4コア BP4000） ----
console.log("=== 001-1 動く：アルティメットの召喚で赤シンボル1つが足され、軽減が2になる（コスト5のうち3を払う） ===")
scenario({
    name: "sd25-001-1-one",
    start: { me: { spirits: [{ card: C001 }], hand: [U005] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(U005, 3, "アルティメット"),
    ignore: summoned(N005),
})
console.log("=== 001-1 動く：2体いれば2つ足せる（軽減は赤の軽減シンボルの数3が上限なので2を払う） ===")
scenario({
    name: "sd25-001-1-two",
    start: { me: { spirits: [{ card: C001 }, { card: C001, label: "ルクバートB" }], hand: [U005] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(U005, 2, "アルティメット"),
    ignore: summoned(N005),
})
console.log("=== 001-1 動かない：スピリットカードの召喚では足されない（赤シンボル1つで軽減1。コスト4のうち3を払う） ===")
scenario({
    name: "sd25-001-1-spirit",
    start: { me: { spirits: [{ card: C001 }], hand: [C003] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C003, 3),
    ignore: summoned(N003),
})
console.log("=== 001-1 動かない：ルクバートが場にいなければ足されない（別の赤スピリットの軽減1だけ。4を払う） ===")
scenario({
    name: "sd25-001-1-none",
    start: { me: { spirits: [{ card: VAN }], hand: [U005] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(U005, 4, "アルティメット"),
    ignore: summoned(N005),
})
console.log("=== 001-1 動かない：召喚後は元のシンボル数に戻る（続けて召喚する星弓竜は軽減1だけ。3を払う） ===")
scenario({
    name: "sd25-001-1-after",
    start: { me: { spirits: [{ card: C001 }], hand: [U005, C003] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        t.act("me", { type: "summon", handIndex: 0 })
    },
    expect: [
        `自分.手札: ${nm(U005, C003)} → なし`,
        `自分.${N005}.場所: なし → アルティメット`,
        `自分.${N003}.場所: なし → フィールド`,
        "自分.トラッシュのコア: 0 → 6",
    ],
    ignore: summoned(`(${N005}|${N003})`),
})

console.log("=== 001-2 動く：Lv2 で自分のアタックステップ、自分のスピリットすべてが BP+1000（このスピリット自身を含む） ===")
const lvl = (name: string) => `自分.${name}.BP`
scenario({
    name: "sd25-001-2-ok",
    start: { me: { spirits: [{ card: C001, cores: 2 }, { card: foe(2000), label: "味方" }], ultimates: [{ card: "SD19-008", label: "自分のU" }] }, opp: { spirits: [{ card: foe(3000), label: "敵" }] } },
    steps: (t) => t.act("me", { type: "nextPhase" }),
    expect: [`${lvl(N001)}: 3000 → 4000`, `${lvl("味方")}: 2000 → 3000`],
})
console.log("=== 001-2 動かない：Lv1 では働かない ===")
scenario({
    name: "sd25-001-2-lv1",
    start: { me: { spirits: [{ card: C001, cores: 1 }, { card: foe(2000), label: "味方" }] } },
    steps: (t) => t.act("me", { type: "nextPhase" }),
    expect: [],
})
console.log("=== 001-2 動かない：相手のアタックステップでは働かない ===")
scenario({
    name: "sd25-001-2-opp-turn",
    start: { turn: "opp", me: { spirits: [{ card: C001, cores: 2 }, { card: foe(2000), label: "味方" }] } },
    steps: (t) => t.act("opp", { type: "nextPhase" }),
    expect: [],
})

// ---- 002 アスケラ・ドラゴン（コスト3・Lv1 BP2000／Lv2＝2コア BP3000／Lv3＝4コア BP5000） ----
console.log("=== 002-1 動く：白としても数えられ、白の軽減シンボルに使える（ミョルニール 白白 コスト2 のうち1を払う） ===")
scenario({
    name: "sd25-002-1-white",
    start: { me: { spirits: [{ card: C002 }], hand: [MYOL] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(MYOL, 1),
    ignore: summoned("神機ミョルニール"),
})
console.log("=== 002-1 動かない：手札のアスケラには効かない（軽減なしで2を払う） ===")
scenario({
    name: "sd25-002-1-hand",
    start: { me: { hand: [C002, MYOL] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 1 }),
    expect: summonLines(MYOL, 2, "フィールド", [C002, MYOL], [C002]),
    ignore: summoned("神機ミョルニール"),
})
console.log("=== 002-1 動かない：1つのシンボルで赤と白を同時には軽減できない（赤白軽減のコスト3のうち2を払う） ===")
scenario({
    name: "sd25-002-1-one-symbol",
    start: { me: { spirits: [{ card: C002 }], hand: [RW] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(RW, 2),
    ignore: summoned("赤白軽減役"),
})
console.log("=== 002-1 動かない：シンボルは増えない（アタックが通ると相手のライフは1だけ減る） ===")
scenario({
    name: "sd25-002-1-life",
    start: { phase: "attack", me: { spirits: [{ card: C002 }] } },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(N002) })
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", N002), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// 相手のアタックを、疲労している自分のスピリットがブロックする場面
const blockSetup = (me: Record<string, unknown>, atk = foe(1000)) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me, opp: { spirits: [{ card: atk, label: "攻撃役" }] } })
const oppAttack = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
}
console.log("=== 002-2 動く：疲労したアスケラ自身（系統「星竜」）が相手のアタックをブロックできる（BP2000 が BP1000 に勝つ） ===")
scenario({
    name: "sd25-002-2-self",
    start: blockSetup({ spirits: [{ card: C002, rested: true }] }),
    steps(t) {
        oppAttack(t)
        t.act("me", { type: "block", instanceId: t.id(N002) })
        t.closeFlash()
    },
    expect: [gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${foeName(1000)}`],
    ignore: NOISE,
})
console.log("=== 002-2 動く：疲労した別の「星竜」のスピリットもブロックできる ===")
scenario({
    name: "sd25-002-2-other",
    start: blockSetup({ spirits: [{ card: C002 }, { card: C001, rested: true }] }, foe(500)),
    steps(t) {
        oppAttack(t)
        t.act("me", { type: "block", instanceId: t.id(N001) })
        t.closeFlash()
    },
    expect: [gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${foeName(500)}`],
    ignore: NOISE,
})
console.log("=== 002-2 動かない：系統「星竜」でない疲労したスピリットはブロックできない ===")
scenario({
    name: "sd25-002-2-not-star",
    start: blockSetup({ spirits: [{ card: C002 }, { card: B1, rested: true }] }),
    steps(t) {
        oppAttack(t)
        t.actRejected("me", { type: "block", instanceId: t.id("槍兵のジェフリー") })
        t.act("me", { type: "takeLife" })
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 002-2 動かない：アスケラが手札にあるだけでは付与されない ===")
scenario({
    name: "sd25-002-2-hand",
    start: blockSetup({ spirits: [{ card: C001, rested: true }], hand: [C002] }),
    steps(t) {
        oppAttack(t)
        t.actRejected("me", { type: "block", instanceId: t.id(N001) })
        t.act("me", { type: "takeLife" })
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 002-2 動かない：系統「星竜」を持つアルティメットには付与されない ===")
scenario({
    name: "sd25-002-2-ult",
    start: blockSetup({ spirits: [{ card: C002 }], ultimates: [{ card: STAR_U, label: "自分のU", rested: true }] }),
    steps(t) {
        oppAttack(t)
        t.actRejected("me", { type: "block", instanceId: t.id("自分のU") })
        t.act("me", { type: "takeLife" })
    },
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4"],
    ignore: NOISE,
})

// 相手が自分のターンにマジックでアスケラを狙う場面（アタック宣言の後のフラッシュ）
const magicSetup = (cores: number, hand: string[]) => ({
    turn: "opp" as const, phase: "attack" as const, interactive: true,
    me: { spirits: [{ card: C002, cores }] },
    opp: { hand, spirits: [{ card: foe(1000), label: "攻撃役" }, { card: foe(1000), label: "標的" }] },
})
console.log("=== 002-3 動く：Lv2 のアスケラは相手のマジックの破壊の対象には選べるが、破壊されない ===")
scenario({
    name: "sd25-002-3-lv2",
    start: magicSetup(2, [FLAME]),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
        // 「破壊されない」は対象に取られることを防がない（Q1711・EFFECT_GATE。2026-10-30 ユーザー確認）。選べるが破壊されない
        t.act("opp", pick(t, N002)())
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), `相手.手札: ${FLAME_NAME} → なし`, `相手.トラッシュ: なし → ${FLAME_NAME}`],
    ignore: NOISE,
})
console.log("=== 002-3 動かない：Lv1 のアスケラは相手のマジックで破壊される ===")
scenario({
    name: "sd25-002-3-lv1",
    start: magicSetup(1, [FLAME]),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.act("opp", pick(t, N002)())
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), gone("自分", N002), `自分.トラッシュ: なし → ${N002}`, `相手.手札: ${FLAME_NAME} → なし`, `相手.トラッシュ: なし → ${FLAME_NAME}`],
    ignore: NOISE,
})
console.log("=== 002-3 動かない：BP が負けるバトルでは破壊される（Lv2 BP3000 が BP4000 にブロックして負ける） ===")
scenario({
    name: "sd25-002-3-battle",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: C002, cores: 2 }] }, opp: { spirits: [{ card: foe(4000), label: "攻撃役" }] } },
    steps(t) {
        oppAttack(t)
        t.act("me", { type: "block", instanceId: t.id(N002) })
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), gone("自分", N002), `自分.トラッシュ: なし → ${N002}`],
    ignore: NOISE,
})
console.log("=== 002-3 動かない：相手の「手札に戻す」効果は受ける（破壊されないだけ） ===")
scenario({
    name: "sd25-002-3-bounce",
    start: { turn: "opp", phase: "attack", interactive: true, me: { spirits: [{ card: C002, cores: 2 }] }, opp: { hand: [RIBBON], spirits: [{ card: foe(1000), label: "攻撃役" }] } },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "pass" })
        t.act("opp", { type: "castMagic", handIndex: 0, timing: "flash" })
        t.closeFlash()
    },
    expect: [tired("相手", "攻撃役"), gone("自分", N002), `自分.手札: なし → ${N002}`, "相手.手札: ドリームリボン → なし", "相手.トラッシュ: なし → ドリームリボン"],
    ignore: NOISE,
})

// ---- 003 星弓竜カウス・ワイバーン（コスト4・Lv1 BP3000／Lv2＝2コア BP4000／Lv3＝4コア BP5000） ----
console.log("=== 003-1 動く：召喚時に BP3000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd25-003-1-ok",
    start: { me: { hand: [C003] }, opp: { spirits: [{ card: foe(3000), label: "敵" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [...summonLines(C003, 4), gone("相手", "敵"), `相手.トラッシュ: なし → ${foeName(3000)}`],
    ignore: summoned(N003),
})
console.log("=== 003-1 動かない：BP3001 しかいなければ不発 ===")
scenario({
    name: "sd25-003-1-bp3001",
    start: { me: { hand: [C003] }, opp: { spirits: [{ card: foe(3001), label: "敵" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C003, 4),
    ignore: summoned(N003),
})
console.log("=== 003-1 動かない：相手のアルティメット（BP3000以下でも）は選べない ===")
scenario({
    name: "sd25-003-1-ult",
    start: { me: { hand: [C003] }, opp: { ultimates: [{ card: foeUlt(3000), label: "相手のU" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C003, 4),
    ignore: summoned(N003),
})
console.log("=== 003-1 動かない：【装甲：赤】のスピリットは破壊されない（スピリットの効果なので装甲が効く） ===")
scenario({
    name: "sd25-003-1-armor",
    start: { me: { hand: [C003] }, opp: { spirits: [{ card: "BS03-037", label: "装甲役" }] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: summonLines(C003, 4),
    ignore: summoned(N003),
})

const atk003 = (cores: number, me: Record<string, unknown>, opp: Record<string, unknown>, interactive = false) => ({ phase: "attack" as const, interactive, me: { spirits: [{ card: C003, cores }], ...me }, opp })
const attack003 = (t: ScenarioCtx): void => t.act("me", { type: "attack", instanceId: t.id(N003) })
console.log("=== 003-2 動く：Lv2 で自分のアルティメットがいるとき、アタックで BP5000 の相手のスピリットを破壊する ===")
scenario({
    name: "sd25-003-2-ok",
    start: atk003(2, { ultimates: [{ card: "SD19-008", label: "自分のU" }] }, { spirits: [{ card: foe(5000), label: "敵" }] }),
    steps: attack003,
    expect: [tired("自分", N003), gone("相手", "敵"), `相手.トラッシュ: なし → ${foeName(5000)}`],
    ignore: NOISE,
})
console.log("=== 003-2 動かない：Lv1 のアタックでは発揮しない ===")
scenario({
    name: "sd25-003-2-lv1",
    start: atk003(1, { ultimates: [{ card: "SD19-008", label: "自分のU" }] }, { spirits: [{ card: foe(5000), label: "敵" }] }),
    steps: attack003,
    expect: [tired("自分", N003)],
    ignore: NOISE,
})
console.log("=== 003-2 動かない：自分のアルティメットがいなければ不発 ===")
scenario({
    name: "sd25-003-2-no-ult",
    start: atk003(2, {}, { spirits: [{ card: foe(5000), label: "敵" }] }),
    steps: attack003,
    expect: [tired("自分", N003)],
    ignore: NOISE,
})
console.log("=== 003-2 動かない：相手のアルティメットだけがいても不発 ===")
scenario({
    name: "sd25-003-2-opp-ult",
    start: atk003(2, {}, { spirits: [{ card: foe(5000), label: "敵" }], ultimates: [{ card: foeUlt(3000), label: "相手のU" }] }),
    steps: attack003,
    expect: [tired("自分", N003)],
    ignore: NOISE,
})
console.log("=== 003-2 動かない：BP5001 しかいなければ不発 ===")
scenario({
    name: "sd25-003-2-bp5001",
    start: atk003(2, { ultimates: [{ card: "SD19-008", label: "自分のU" }] }, { spirits: [{ card: foe(5001), label: "敵" }] }),
    steps: attack003,
    expect: [tired("自分", N003)],
    ignore: NOISE,
})
console.log("=== 003-2 動かない：相手のアルティメット（BP5000以下）は選べない ===")
scenario({
    name: "sd25-003-2-target-ult",
    start: atk003(2, { ultimates: [{ card: "SD19-008", label: "自分のU" }] }, { ultimates: [{ card: foeUlt(3000), label: "相手のU" }] }),
    steps: attack003,
    expect: [tired("自分", N003)],
    ignore: NOISE,
})

console.log("すべてのチェックに合格しました 🎉（part1116）")
