// smoke パート1130（SD28 緑 008・009・010：処理順の表 SD28_PLAN_green.md の「テスト」欄。期待値役が効果文だけから書いた）
import {
    B010, BRAVE2, BX02, B3, B4, B5, B6, B7, C001, G3, LOWU, N008, N009, N010, NOISE, R3, U008, U009S, UG4, ULT2, ULT3, ULT4, VAN, assert,
    bpNow, combineScenes, cost1ConditionScenes, cardOfCost, drive, foe, foeName, foeUlt, gone, nm, pickLabel, scenario, settle, tired, top, tryAct, uScene, verifyParts, verifySD28,
} from "./sd28green"
import type { InstanceSpec, ScenarioCtx } from "./sd28green"
import { blueCost, costConditionScenes } from "./sd27red"

console.log("=== 前提: カードの機械確認 ===")
verifySD28()
verifyParts()

const ign = (...names: string[]) => new RegExp(`${NOISE.source}|^自分\\.(${names.join("|")})\\.(疲労|コア|Lv|BP)$`)

// ---- 008 剛の剣聖ルビート（アルティメット・コスト6・次代/剣使/殻人・Lv3＝1コア BP11000／Lv4＝3コア BP18000） ----
console.log("=== 008-1 動く／動かない：召喚条件「コスト1以上の自分のスピリット1体以上」 ===")
cost1ConditionScenes(U008, N008, 6)

// 008-2：Lv3･Lv4『このアルティメットのバトル時』コスト5以下の相手のスピリット1体を疲労させる
const low = { card: foe(1000, 2), label: "低" }
const high = { card: foe(2000, 6), label: "高" }
const b2 = (me: Record<string, unknown>, opp: Record<string, unknown>, turn: "me" | "opp" = "me") => ({ turn, phase: "attack" as const, interactive: true, me, opp })
const my008 = (cores = 1) => ({ ultimates: [{ card: U008, cores, label: N008 }] })
const atk8 = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(N008) })
    pickLabel(t, "低")
    settle(t, 3)
    t.closeFlash()
    tryAct(t, "opp", { type: "takeLife" })
}
console.log("=== 008-2 動く：Lv3 でアタックし（ブロックされなくても）、コスト5以下の相手のスピリット1体を疲労させる（コスト6のスピリットは選べない） ===")
scenario({ name: "sd28-008-2-attack", start: b2(my008(), { spirits: [low, high] }), steps: atk8, expect: [tired("自分", N008), tired("相手", "低"), "相手.ライフ: 5 → 4"], ignore: NOISE })
console.log("=== 008-2 動く：相手のアタックをブロックしたときも発揮する ===")
scenario({
    name: "sd28-008-2-block",
    start: b2(my008(), { spirits: [{ card: foe(1000), label: "攻撃役" }, low] }, "opp"),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id(N008) })
        pickLabel(t, "低")
        settle(t, 3)
        t.closeFlash()
    },
    expect: [tired("自分", N008), gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${foeName(1000)}`, tired("相手", "低")],
    ignore: NOISE,
})
console.log("=== 008-2 動かない：コスト6のスピリットだけなら不発 ===")
scenario({ name: "sd28-008-2-cost6", start: b2(my008(), { spirits: [high] }), steps: atk8, expect: [tired("自分", N008), "相手.ライフ: 5 → 4"], ignore: NOISE })
console.log("=== 008-2 動かない：相手のアルティメットは選べない ===")
scenario({ name: "sd28-008-2-ult", start: b2(my008(), { ultimates: [{ card: LOWU, label: "敵U" }] }), steps: atk8, expect: [tired("自分", N008), "相手.ライフ: 5 → 4"], ignore: NOISE })

// 008-3：【合体時】【Uトリガー】Lv4『このアルティメットの合体アタック時』Uトリガーがヒットしたとき、疲労状態の相手のスピリット1体をデッキの上に戻す
const RET = foe(1000, 6)
const RETN = foeName(1000, 6)
const BACK = foe(2000, 6)
const s3 = (cores: number, brave: string | null, deck: string[], spirits: InstanceSpec[]) => ({
    phase: "attack" as const, interactive: true,
    me: { ultimates: [{ card: U008, cores, label: N008, ...(brave ? { brave: { card: brave, label: "ブレイヴ" } } : {}) }] },
    opp: { deck: top(...deck), spirits },
})
const REST = { card: RET, label: "疲労中", rested: true }
const ACT = { card: BACK, label: "回復中" }
const atk83 = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(N008) })
    pickLabel(t, "疲労中")
    settle(t, 3)
    t.closeFlash()
    tryAct(t, "opp", { type: "takeLife" })
}
const ign83 = new RegExp(`${NOISE.source}|^自分\\.ブレイヴ\\.|^自分\\.${N008}\\.BP$`)
const milled = (card: string, n = 1): string[] => [`相手.デッキ枚数: 40 → ${40 - n}`, `相手.トラッシュ: なし → ${nm(card)}`]
console.log("=== 008-3 動く：グライド（コスト2）と合体し Lv4 でアタック。コスト7の札でヒット（合計8）し、疲労状態の相手のスピリット1体をデッキの上に戻す ===")
scenario({
    name: "sd28-008-3-hit",
    start: s3(3, B010, [B7], [REST, ACT]),
    steps(t) {
        atk83(t)
        assert(t.state.players[t.opp].deck[0] === RET, "戻したスピリットが相手のデッキの一番上にある")
    },
    expect: [tired("自分", N008), gone("相手", "疲労中"), `相手.トラッシュ: なし → ${nm(B7)}`, "相手.デッキ枚数: 40 → 40", "相手.ライフ: 5 → 4"].filter((l) => !l.includes("40 → 40")),
    ignore: ign83,
})
console.log("=== 008-3 動く：ガイアノホコと合体なら合計6（コスト5以下の札でヒット。Q21630） ===")
scenario({
    name: "sd28-008-3-x02-hit",
    start: s3(3, BX02, [B5], [REST, ACT]),
    steps: atk83,
    // X02 は緑のシンボルを持つので、合体したアルティメットのシンボルは2つ（相手のライフが2減る）
    expect: [tired("自分", N008), gone("相手", "疲労中"), `相手.トラッシュ: なし → ${nm(B5)}`, "相手.ライフ: 5 → 3"],
    ignore: ign83,
})
console.log("=== 008-3 動かない：ガイアノホコと合体でコスト6の札はヒットしない（同じはヒットしない） ===")
scenario({
    name: "sd28-008-3-x02-miss",
    start: s3(3, BX02, [B6], [REST, ACT]),
    steps: atk83,
    // X02 は緑のシンボルを持つので、合体したアルティメットのシンボルは2つ（相手のライフが2減る）
    expect: [tired("自分", N008), ...milled(B6), "相手.ライフ: 5 → 3"],
    ignore: ign83,
})
console.log("=== 008-3 動かない：合体していなければ行わない（相手のデッキは動かない） ===")
scenario({ name: "sd28-008-3-no-brave", start: s3(3, null, [B3], [REST, ACT]), steps: atk83, expect: [tired("自分", N008), "相手.ライフ: 5 → 4"], ignore: ign83 })
console.log("=== 008-3 動かない：Lv3 では行わない ===")
scenario({ name: "sd28-008-3-lv3", start: s3(1, B010, [B3], [REST, ACT]), steps: atk83, expect: [tired("自分", N008), "相手.ライフ: 5 → 4"], ignore: ign83 })
console.log("=== 008-3 動かない：コスト合計と同じ（コスト8）の札ではヒットしない ===")
scenario({ name: "sd28-008-3-equal", start: s3(3, B010, [cardOfCost(8)], [REST, ACT]), steps: atk83, expect: [tired("自分", N008), ...milled(cardOfCost(8)), "相手.ライフ: 5 → 4"], ignore: ign83 })
console.log("=== 008-3 動かない：相手のスピリットが全員回復状態なら不発 ===")
scenario({ name: "sd28-008-3-no-rested", start: s3(3, B010, [B7], [ACT]), steps: atk83, expect: [tired("自分", N008), ...milled(B7), "相手.ライフ: 5 → 4"], ignore: ign83 })

// ---- 009 終焉甲帝（アルティメット・コスト7・次代/殻人・Lv3＝1コア BP12000／Lv4＝3コア BP18000／Lv5＝5コア BP24000） ----
console.log("=== 009-1 動く／動かない：召喚条件「コスト3以上の自分のスピリット1体以上」 ===")
costConditionScenes(U009S, N009, 7, 3)
console.log("=== 009-1 動く：合体スピリット（コスト2＋コスト2＝合計4）でも満たす ===")
scenario({
    name: "sd28-009-1-combined-total",
    start: { me: { spirits: [{ card: foe(1000, 2), label: "ホスト", brave: { card: BRAVE2, label: "合体役" } }], hand: [U009S] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${N009} → なし`, `自分.${N009}.場所: なし → アルティメット`],
    ignore: ign(N009),
})

// 009-2：Lv3･Lv4･Lv5『このアルティメットの召喚時』ボイドからコア2個をこのアルティメットに置く
console.log("=== 009-2 動く：召喚してボイドからコア2個が自身に置かれ（1個＋2個＝3個で Lv4） ===")
scenario({
    name: "sd28-009-2-ok",
    start: { me: { spirits: [{ card: blueCost(3), label: "条件" }], hand: [U009S] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${N009} → なし`, `自分.${N009}.場所: なし → アルティメット`, `自分.${N009}.疲労: なし → false`, `自分.${N009}.コア: なし → 3`, `自分.${N009}.Lv: なし → 4`, `自分.${N009}.BP: なし → 18000`],
    ignore: NOISE,
})
console.log("=== 009-2 動かない：場にいる 009 は、別のアルティメットの召喚では発揮しない ===")
scenario({
    name: "sd28-009-2-other",
    start: { me: { ultimates: [{ card: U009S, cores: 1, label: N009 }], hand: [UG4], reserve: 10 } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: ["自分.手札: 緑コスト4のU → なし", "自分.緑コスト4のU.場所: なし → アルティメット"],
    ignore: ign("緑コスト4のU"),
})

// 009-3：【Uトリガー】Lv4･Lv5『このアルティメットのアタック時』Uトリガーがヒットしたとき、相手のスピリット2体を疲労させる（コスト7 のため、コスト6以下がヒット）
const A3 = [{ card: foe(1000), label: "a" }, { card: foe(2000), label: "b" }, { card: foe(3000), label: "c" }]
const pk = (...names: string[]) => (t: ScenarioCtx): void => {
    for (const n of names) pickLabel(t, n)
}
console.log("=== 009-3 動く：Lv4 でアタックし、コスト6の札でヒット、相手の回復状態のスピリット2体を疲労 ===")
uScene({ ult: U009S, name: N009, cores: 3, hitCost: 6, label: "hit", hit: true, interactive: true, opp: { spirits: A3 }, steps: pk("a", "b"), extra: [tired("相手", "a"), tired("相手", "b")] })
console.log("=== 009-3 動かない：コスト7の札ではヒットしない ===")
uScene({ ult: U009S, name: N009, cores: 3, hitCost: 6, label: "miss", hit: false, interactive: true, opp: { spirits: A3 }, steps: pk("a", "b"), extra: [] })
console.log("=== 009-3 動かない：Lv3 では行わない ===")
uScene({ ult: U009S, name: N009, cores: 1, hitCost: 6, label: "lv3", hit: true, interactive: true, noTrigger: true, opp: { spirits: A3 }, steps: pk("a", "b"), extra: [] })
console.log("=== 009-3 動かない：相手がアルティメットしかいなければ不発 ===")
uScene({ ult: U009S, name: N009, cores: 3, hitCost: 6, label: "ult-only", hit: true, interactive: true, opp: { ultimates: [{ card: LOWU, label: "敵U" }] }, steps: pk("敵U"), extra: [] })

// 009-4・009-5：Uトリガー後、自分のライフが3以下なら、さらに、XUトリガーを行う。XUトリガーがヒットしたとき、相手のライフのコア1個を相手のトラッシュに置く
const xu = (o: { life?: number; cores?: number; deck: string[]; oppLife?: number }) => ({
    phase: "attack" as const, interactive: true,
    me: { life: o.life ?? 3, ultimates: [{ card: U009S, cores: o.cores ?? 3, label: N009 }] },
    opp: { deck: top(...o.deck), life: o.oppLife ?? 5, spirits: [{ card: foe(1000), label: "a" }, { card: foe(2000), label: "b" }] },
})
const atkXU = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(N009) })
    pk("a", "b")(t)
    settle(t, 4)
    t.closeFlash()
    settle(t, 2)
    tryAct(t, "opp", { type: "takeLife" })
}
const xuIgn = /^相手\.リザーブ$/
const exhausted = [tired("相手", "a"), tired("相手", "b")]
console.log("=== 009-4・009-5 動く：ライフ3でUトリガー（ヒット）の後に XU を行い、XU もヒットして相手のライフのコア1個がトラッシュへ（相手ライフ 5→4、アタックで 4→3） ===")
scenario({
    name: "sd28-009-4-hit",
    start: xu({ deck: [B3, B4] }),
    steps: atkXU,
    expect: [tired("自分", N009), ...exhausted, "相手.デッキ枚数: 40 → 38", `相手.トラッシュ: なし → ${nm(B3, B4)}`, "相手.ライフ: 5 → 3", "相手.トラッシュのコア: 0 → 1"],
    ignore: xuIgn,
})
console.log("=== 009-4 動く：Uトリガーがヒットしなくても（ガード・不発でも）、ライフ3なら XU を行う ===")
scenario({
    name: "sd28-009-4-u-miss",
    start: xu({ deck: [B7, B3] }),
    steps: atkXU,
    expect: [tired("自分", N009), "相手.デッキ枚数: 40 → 38", `相手.トラッシュ: なし → ${nm(B7, B3)}`, "相手.ライフ: 5 → 3", "相手.トラッシュのコア: 0 → 1"],
    ignore: xuIgn,
})
console.log("=== 009-5 動かない：XU のコスト7の札はヒットしない（ライフのコアは置かれない） ===")
scenario({
    name: "sd28-009-5-xu-miss",
    start: xu({ deck: [B3, B7] }),
    steps: atkXU,
    expect: [tired("自分", N009), ...exhausted, "相手.デッキ枚数: 40 → 38", `相手.トラッシュ: なし → ${nm(B3, B7)}`, "相手.ライフ: 5 → 4"],
    ignore: xuIgn,
})
console.log("=== 009-4 動かない：ライフが4なら XU を行わない（札は1枚だけ） ===")
scenario({
    name: "sd28-009-4-life4",
    start: xu({ life: 4, deck: [B3, B4] }),
    steps: atkXU,
    expect: [tired("自分", N009), ...exhausted, "相手.デッキ枚数: 40 → 39", `相手.トラッシュ: なし → ${nm(B3)}`, "相手.ライフ: 5 → 4"],
    ignore: xuIgn,
})
console.log("=== 009-4 動かない：Lv3 ではそもそもUトリガーを行わないので XU も行わない ===")
scenario({
    name: "sd28-009-4-lv3",
    start: xu({ cores: 1, deck: [B3, B4] }),
    steps: atkXU,
    expect: [tired("自分", N009), "相手.ライフ: 5 → 4"],
    ignore: xuIgn,
})
console.log("=== 009-5 動く：XU のヒットで相手のライフが0になれば勝つ ===")
scenario({
    name: "sd28-009-5-win",
    start: xu({ deck: [B3, B4], oppLife: 1 }),
    steps: atkXU,
    expect: [tired("自分", N009), ...exhausted, "相手.デッキ枚数: 40 → 38", `相手.トラッシュ: なし → ${nm(B3, B4)}`, "相手.ライフ: 1 → 0", "相手.トラッシュのコア: 0 → 1", "勝者: なし → 自分"],
    ignore: xuIgn,
})

// ---- 010 翼刃グライド（ブレイヴ・コスト2・剣刃・シンボルなし。軽減：極） ----
const H = "host"
const fl = (me: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me, opp: { spirits: [{ card: R3, label: "攻撃役" }] } })
const hostU = { card: ULT4, label: H }
const src = { card: VAN, cores: 4, label: "場のコア" }
const ign10 = new RegExp(`${NOISE.source}|^自分\\.${N010}\\.(疲労|コア|Lv|BP)$`)
console.log("=== 010-1 動く：相手のアタックのフラッシュで、リザーブのコアだけでスピリット状態として召喚できる ===")
scenario({
    name: "sd28-010-1-spirit",
    start: fl({ hand: [B010], reserve: 4, ultimates: [hostU], spirits: [src] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
        drive(t, { braves: { [N010]: "spirit" } })
    },
    expect: [`自分.手札: ${N010} → なし`, `自分.${N010}.場所: なし → フィールド`, "相手.攻撃役.疲労: false → true"],
    ignore: ign10,
})
console.log("=== 010-1 動く：合体条件（コスト3以上のアルティメット）を満たす自分のアルティメットに、合体した状態でも召喚できる ===")
scenario({
    name: "sd28-010-1-combine",
    start: fl({ hand: [B010], reserve: 4, ultimates: [hostU], spirits: [src] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        // 手札から通常召喚するブレイヴの合体先は summon の braveTargetInstanceId で指定する（確定規則）
        t.act("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0, braveTargetInstanceId: t.id(H) })
        drive(t, { braves: { [N010]: "combine" }, hosts: [H] })
    },
    expect: [`自分.手札: ${N010} → なし`, `自分.${N010}.場所: なし → 合体`, "自分.host.BP: 5000 → 7000", "相手.攻撃役.疲労: false → true"],
    ignore: ign10,
})
console.log("=== 010-1 動かない：リザーブが足りなければ（場のコアがあっても）召喚できない ===")
scenario({
    name: "sd28-010-1-short",
    start: fl({ hand: [B010], reserve: 0, ultimates: [hostU], spirits: [src] }),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.actRejected("me", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    },
    expect: ["相手.攻撃役.疲労: false → true"],
    ignore: NOISE,
})
console.log("=== 010-1 動かない：シンボルを持たないので、場のスピリット状態のブレイヴは軽減シンボルに数えない（Q21625。コスト3・緑緑の役がリザーブ3個では召喚できない） ===")
scenario({
    name: "sd28-010-1-no-symbol",
    start: { me: { spirits: [{ card: B010, label: N010 }], hand: [foe(1000, 3)], reserve: 3 } },
    steps: (t) => t.actRejected("me", { type: "summon", handIndex: 0 }),
    expect: [],
})
console.log("=== 010-1 動かない：スピリット状態でアタックして、ブロックされなくても相手のライフは減らない（Q21626） ===")
scenario({
    name: "sd28-010-1-no-life",
    start: { phase: "attack", me: { spirits: [{ card: B010, label: N010 }] }, opp: {} },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(N010) })
        t.closeFlash()
        tryAct(t, "opp", { type: "takeLife" })
    },
    expect: [tired("自分", N010)],
    ignore: NOISE,
})

console.log("=== 010-2 動く／動かない：合体条件「コスト3以上のアルティメット」 ===")
combineScenes(B010, N010, [{ card: ULT3, name: "コスト3のU", kind: "ultimate" }], [{ card: ULT2, name: "コスト2のU", kind: "ultimate" }, { card: R3, name: "メタルバーン", kind: "spirit" }])

// 010-3：【合体時】『このアルティメットのバトル時』このアルティメットをBP+5000する
const m3 = (brave: boolean, blockerBp: number) => ({
    phase: "attack" as const,
    me: { ultimates: [{ card: ULT4, label: H, ...(brave ? { brave: { card: B010, label: "グライド" } } : {}) }] },
    opp: { spirits: [{ card: foe(blockerBp), label: "ブロッカー" }] },
})
const blockFlow = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(H) })
    t.closeFlash()
    t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
    t.closeFlash()
}
const ign103 = new RegExp(`${NOISE.source}|^自分\\.グライド\\.`)
console.log("=== 010-3 動く：合体したアルティメット（BP5000＋2000）がブロックされると BP+5000 で 12000 になり、BP8000 のブロッカーを破壊する ===")
scenario({
    name: "sd28-010-3-blocked",
    start: m3(true, 8000),
    steps: blockFlow,
    expect: [tired("自分", H), gone("相手", "ブロッカー"), `相手.トラッシュ: なし → ${foeName(8000)}`],
    ignore: ign103,
})
console.log("=== 010-3 動く：ブロックされなかったアタックでも +5000 される（バトルの間だけ。終われば元の BP） ===")
scenario({
    name: "sd28-010-3-unblocked",
    start: m3(true, 8000),
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id(H) })
        t.closeFlash()
        assert(bpNow(t, `自分.${H}`) === 12000, "ブロックされなくても、バトルの間は BP が 12000")
        t.act("opp", { type: "takeLife" })
        assert(bpNow(t, `自分.${H}`) === 7000, "バトルが終われば BP は 7000 に戻る")
    },
    expect: [tired("自分", H), "相手.ライフ: 5 → 4"],
    ignore: ign103,
})
console.log("=== 010-3 動かない：合体していなければ +5000 されず、BP5000 が BP8000 に負けて破壊される ===")
scenario({
    name: "sd28-010-3-no-brave",
    start: m3(false, 8000),
    steps: blockFlow,
    expect: [gone("自分", H, "アルティメット"), "自分.トラッシュ: なし → コスト4のU", tired("相手", "ブロッカー")],
    ignore: NOISE,
})
void [B3, B4, B5, B6, C001, G3, ULT2, foeUlt, U008, N010]

console.log("すべてのチェックに合格しました 🎉（part1130）")
