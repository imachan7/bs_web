// smoke パート1121（SD26 赤 005・006：処理順の表 SD26_PLAN_red.md の「テスト」欄。期待値役が効果文だけから書いた）
import { effectiveBp } from "./helpers"
import {
    C005, C006, ENHANCE, N005, N006, NOISE, RATA, SD19_U010, SD19_U010_NAME, VAN, X03,
    ans, foe, foeName, foeUlt, foeUltName, gone, nm, redSpiritConditionScenes, scenario, tired, uBlockScenes, verifyParts, verifySD26, yes,
} from "./sd26red"
import type { ScenarioCtx } from "./sd26red"
import { assert } from "./helpers"

console.log("=== 前提: カードの機械確認 ===")
verifySD26()
verifyParts()

// ---- 005 テスタロッサ・ドラゴン（バースト：自分のライフ減少後。Lv1＝1コア BP5000／Lv2＝2コア 6000／Lv3＝3コア 7000） ----
const burst5 = (me: Record<string, unknown>, opp: Record<string, unknown>) => ({ turn: "opp" as const, phase: "attack" as const, interactive: true, me: { burst: C005, ...me }, opp })
const attacker = (card: string) => ({ spirits: [{ card, label: "攻撃役" }] })
// 相手のアタックを受ける（blocker があればそのスピリットでブロック）→ バーストの確認に発動すると答える
const flow5 = (t: ScenarioCtx, blocker?: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
    t.closeFlash()
    if (blocker) {
        t.act("me", { type: "block", instanceId: t.id(blocker) })
        t.closeFlash()
    } else t.act("me", { type: "takeLife" })
    ans(t, yes)
    t.closeFlash()
}
const unit5 = new RegExp(`リザーブ|トラッシュのコア|^自分\\.${N005}\\.(疲労|コア|Lv)$`)
const summoned5 = [`自分.バースト: ${N005} → なし`, `自分.${N005}.場所: なし → フィールド`, `自分.${N005}.BP: なし → 15000`]
console.log("=== 005-1 動く：相手のスピリットのアタックで自分のライフが減った後に発動し、コストを払わず召喚される（005-2 の BP+10000 も出る） ===")
scenario({
    name: "sd26-005-1-spirit-attack",
    start: burst5({}, attacker(foe(1000))),
    steps: (t) => flow5(t),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", ...summoned5],
    ignore: unit5,
})
console.log("=== 005-1 動く：相手のアルティメットのアタックでライフが減った後にも発動する ===")
scenario({
    name: "sd26-005-1-ult-attack",
    start: burst5({}, { ultimates: [{ card: foeUlt(3000), label: "攻撃役" }] }),
    steps: (t) => flow5(t),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4", ...summoned5],
    ignore: unit5,
})
console.log("=== 005-1 動かない：ブロックしてライフが減らなければ発動しない ===")
scenario({
    name: "sd26-005-1-blocked",
    start: burst5({ spirits: [{ card: foe(5000), label: "防御役" }] }, attacker(foe(1000))),
    steps: (t) => flow5(t, "防御役"),
    expect: [gone("相手", "攻撃役"), `相手.トラッシュ: なし → ${foeName(1000)}`, tired("自分", "防御役")],
    ignore: NOISE,
})
console.log("=== 005-1 動かない：相手の「バーストを発動できない」効果（バトル時）があれば発動できない ===")
scenario({
    name: "sd26-005-1-cant-burst",
    start: burst5({}, attacker(X03)),
    steps: (t) => flow5(t),
    expect: [tired("相手", "攻撃役"), "自分.ライフ: 5 → 4"],
    ignore: NOISE,
})

console.log("=== 005-2 動く：手札から Lv1 で召喚した直後は BP+10000（5000 → 15000） ===")
scenario({
    name: "sd26-005-2-lv1",
    start: { me: { hand: [C005] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0 }),
    expect: [`自分.手札: ${N005} → なし`, `自分.${N005}.場所: なし → フィールド`, `自分.${N005}.BP: なし → 15000`],
    ignore: unit5,
})
console.log("=== 005-2 動く：Lv2 で召喚したら 6000+10000 ===")
scenario({
    name: "sd26-005-2-lv2",
    start: { me: { hand: [C005] } },
    steps: (t) => t.act("me", { type: "summon", handIndex: 0, level: 2 }),
    expect: [`自分.手札: ${N005} → なし`, `自分.${N005}.場所: なし → フィールド`, `自分.${N005}.BP: なし → 16000`],
    ignore: unit5,
})
console.log("=== 005-2 動かない：ターンが終われば BP+10000 は消える ===")
scenario({
    name: "sd26-005-2-turn-end",
    start: { me: { hand: [C005] } },
    steps(t) {
        t.act("me", { type: "summon", handIndex: 0 })
        const inst = t.state.players[t.me].field.spirits[0]!
        assert(effectiveBp(t.state, t.me, inst) === 15000, "召喚直後は BP15000")
        t.act("me", { type: "endTurn" })
    },
    expect: [`自分.手札: ${N005} → なし`, `自分.${N005}.場所: なし → フィールド`, `自分.${N005}.BP: なし → 5000`],
    ignore: new RegExp(`^(?!自分\\.手札$|自分\\.${N005}\\.(場所|BP)$)`),
})

// ---- 005-3 Lv2･Lv3【真・激突】『アタック時』相手のスピリット/アルティメットは、可能ならブロックする ----
const atk5 = (cores: number, opp: Record<string, unknown>) => ({ phase: "attack" as const, me: { spirits: [{ card: C005, cores }] }, opp })
const atkDecl = (t: ScenarioCtx): void => {
    t.act("me", { type: "attack", instanceId: t.id(N005) })
    t.closeFlash()
}
console.log("=== 005-3 動く：Lv2 のアタックで、回復状態のアルティメットしかいなくても必ずブロックしなければならない ===")
scenario({
    name: "sd26-005-3-ult",
    start: atk5(2, { ultimates: [{ card: foeUlt(2000), label: "相手のU" }] }),
    steps(t) {
        atkDecl(t)
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("相手のU") })
        t.closeFlash()
    },
    expect: [tired("自分", N005), gone("相手", "相手のU", "アルティメット"), `相手.トラッシュ: なし → ${foeUltName(2000)}`],
    ignore: NOISE,
})
console.log("=== 005-3 動く：スピリットとアルティメットがいれば、相手はどちらでもブロックでき、ライフでは受けられない ===")
scenario({
    name: "sd26-005-3-spirit-first",
    start: atk5(2, { spirits: [{ card: VAN, label: "ブロッカー" }], ultimates: [{ card: foeUlt(2000), label: "相手のU" }] }),
    steps(t) {
        atkDecl(t)
        // 【真・激突】はスピリット/アルティメットのどれでブロックするかを相手が選ぶ（表 005-3。2026-11-28 確認ページで ok）。ライフでは受けられない
        t.actRejected("opp", { type: "takeLife" })
        t.act("opp", { type: "block", instanceId: t.id("ブロッカー") })
        t.closeFlash()
    },
    expect: [tired("自分", N005), gone("相手", "ブロッカー"), `相手.トラッシュ: なし → ${nm(VAN)}`],
    ignore: NOISE,
})
console.log("=== 005-3 動かない：Lv1 では発揮せず、ブロックせずにライフを受けられる ===")
scenario({
    name: "sd26-005-3-lv1",
    start: atk5(1, { ultimates: [{ card: foeUlt(2000), label: "相手のU" }] }),
    steps(t) {
        atkDecl(t)
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", N005), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 005-3 動かない：疲労しているブロッカーしかいなければ何も起きない ===")
scenario({
    name: "sd26-005-3-rested",
    start: atk5(2, { spirits: [{ card: VAN, rested: true }] }),
    steps(t) {
        atkDecl(t)
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", N005), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})
console.log("=== 005-3 動かない：【装甲：赤】のスピリットには義務が課されない（赤のスピリットの効果を受けない） ===")
scenario({
    name: "sd26-005-3-armor",
    start: atk5(2, { spirits: [{ card: RATA }] }),
    steps(t) {
        atkDecl(t)
        t.act("opp", { type: "takeLife" })
    },
    expect: [tired("自分", N005), "相手.ライフ: 5 → 4"],
    ignore: NOISE,
})

// ---- 006 アルティメット・ブロンズ・ヴルム（コスト3・Lv3＝1コア BP5000／Lv4＝2コア 7000） ----
console.log("=== 006-1 召喚条件：自分の赤スピリット1体以上 ===")
redSpiritConditionScenes(C006, N006, 3)

console.log("=== 006-2 Uトリガー（Lv3 で行う。コスト2の札でヒット）：相手は可能ならブロックし、スピリットにブロックされたらライフのコア1個がリザーブへ ===")
uBlockScenes({ ult: C006, name: N006, hitCost: 2, cores: 1 })
console.log("=== 006-2 Lv4 でも同じ ===")
uBlockScenes({ ult: C006, name: N006, hitCost: 2, cores: 2, suffix: "-lv4" })

// 006-3：自分のアルティメットの「BP破壊効果」の上限+2000。アルティメット・マ・グー（召喚時：BP6000以下の相手のスピリット1体を破壊）を召喚して見る
const sum006 = (me: Record<string, unknown>, targetBp: number) => ({
    start: { me: { hand: [SD19_U010], spirits: [{ card: VAN }], ...me }, opp: { spirits: [{ card: foe(targetBp), label: "敵" }] } },
})
const mug = new RegExp(`リザーブ|トラッシュのコア|^自分\\.${SD19_U010_NAME}\\.(疲労|コア|Lv|BP)$|^自分\\.ロクケラトプス\\.`)
const mugLines = [`自分.手札: ${nm(SD19_U010)} → なし`, `自分.${SD19_U010_NAME}.場所: なし → アルティメット`]
const summonMug = (t: ScenarioCtx): void => t.act("me", { type: "summon", handIndex: 0 })
console.log("=== 006-3 動く：Lv4 の間、アルティメットの BP破壊効果の上限が 6000 → 8000。BP8000 を破壊できる ===")
scenario({
    name: "sd26-006-3-lv4",
    start: sum006({ ultimates: [{ card: C006, cores: 2 }] }, 8000).start,
    steps: summonMug,
    expect: [...mugLines, gone("相手", "敵"), `相手.トラッシュ: なし → ${foeName(8000)}`],
    ignore: mug,
})
console.log("=== 006-3 動かない：Lv4 でも BP9000 は破壊できない ===")
scenario({
    name: "sd26-006-3-lv4-over",
    start: sum006({ ultimates: [{ card: C006, cores: 2 }] }, 9000).start,
    steps: summonMug,
    expect: mugLines,
    ignore: mug,
})
console.log("=== 006-3 動かない：Lv3 では上限は上がらない（BP7000 は破壊できない） ===")
scenario({
    name: "sd26-006-3-lv3",
    start: sum006({ ultimates: [{ card: C006, cores: 1 }] }, 7000).start,
    steps: summonMug,
    expect: mugLines,
    ignore: mug,
})
console.log("=== 006-3 動かない：スピリットの【強化】（アルティメット以外）だけでは、アルティメットの上限は上がらない ===")
scenario({
    name: "sd26-006-3-spirit-kyoka",
    start: { me: { hand: [SD19_U010], spirits: [{ card: VAN }, { card: ENHANCE }] }, opp: { spirits: [{ card: foe(7000), label: "敵" }] } },
    steps: summonMug,
    expect: mugLines,
    ignore: mug,
})

console.log("すべてのチェックに合格しました 🎉（part1121）")
