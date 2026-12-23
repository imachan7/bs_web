// smoke パート1101（SD20-011 Lv2 の「相手のアルティメットの効果では、自分のライフは1しか減らない」。表 SD20_PLAN_white.md 011-2。偽のアルティメットで場面を組む）
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { N011, NOISE, VAN, verify, verifySD20 } from "./sd20white"

console.log("=== 前提: カードの機械確認 ===")
verifySD20()
verify(N011, "ローガルド北方指令部", "nexus", 4, "white")

const lv = [{ level: 3, cores: 1, bp: 5000 }, { level: 4, cores: 3, bp: 7000 }]
const crush = (id: string, trigger: string, n: number): object[] =>
    Array.from({ length: n }, (_, i) => ({ id: `${id}-e${i + 1}`, kind: "triggered", trigger, levels: null, action: { type: "lifeCrush", dest: "reserve", count: 1 } }))
// 偽のアルティメット／スピリット。trigger のとき相手のライフを1減らす効果を n 件持つ（1回の発揮で同じ発生源が n 回減らす）
const fake = (id: string, name: string, type: "ultimate" | "spirit", trigger: string, n: number): string => {
    CARD_DB.set(id, { ...getCard(VAN), cardId: id, name, type, cost: type === "ultimate" ? 4 : 1, ...(type === "ultimate" ? { levels: lv } : {}), effects: crush(id, trigger, n) as never } as never)
    return id
}
const UA = fake("TEST-1101-A", "偽U甲", "ultimate", "onAttack", 2)
const UB = fake("TEST-1101-B", "偽U乙", "ultimate", "onAttack", 2)
const U0 = fake("TEST-1101-0", "偽U無", "ultimate", "onAttack", 0)
const US = fake("TEST-1101-S", "偽U召喚", "ultimate", "onSummon", 2)
const SP = fake("TEST-1101-P", "偽スピリット", "spirit", "onAttack", 2)

const NX = "ローガルド北方指令部"
const me = (life: number, nexusCores = 1, blockers = 1) => ({
    life,
    nexuses: [{ card: N011, cores: nexusCores }],
    spirits: Array.from({ length: blockers }, (_, i) => ({ card: VAN, label: `防御${i + 1}` })),
})
const ignA = new RegExp(`${NOISE.source}|^自分\\.${NX}\\.|^相手\\.[^.]*\\.(疲労|コア|Lv|BP)$`)
const attack = (t: ScenarioCtx, label: string, block?: string): void => {
    t.act("opp", { type: "attack", instanceId: t.id(label) })
    t.closeFlash()
    if (block) {
        t.act("me", { type: "block", instanceId: t.id(block) })
        t.closeFlash()
    } else t.act("me", { type: "takeLife" })
}
const dies = (...ls: string[]): string[] => ls.flatMap((l) => [`自分.${l}.場所: フィールド → なし`])
const trashV = (n: number): string => `自分.トラッシュ: なし → ${Array(n).fill("ロクケラトプス").join("、")}`
const U = (c: string, label: string) => ({ ultimates: [{ card: c, cores: 1, label }] })
const ATK = (life: number, opp: Record<string, unknown>, nexusCores = 1, blockers = 1) => ({ turn: "opp" as const, phase: "attack" as const, me: me(life, nexusCores, blockers), opp })

console.log("=== 011-2 動く：ライフ3で甲がアタック。1回目の減少は通り、2回目は0（3→2）。ブロックしたのでアタック自体では減らない ===")
scenario({
    name: "sd20-011-2-first-only",
    start: ATK(3, U(UA, "甲")),
    steps(t) {
        attack(t, "甲", "防御1")
    },
    expect: ["自分.ライフ: 3 → 2", ...dies("防御1"), trashV(1), "相手.甲.疲労: false → true"],
    ignore: ignA,
})
console.log("=== 011-2 動く：甲のあとの乙は別のアルティメットなので別に数える（3→2→1） ===")
scenario({
    name: "sd20-011-2-per-ultimate",
    start: ATK(3, { ultimates: [{ card: UA, cores: 1, label: "甲" }, { card: UB, cores: 1, label: "乙" }] }, 1, 2),
    steps(t) {
        attack(t, "甲", "防御1")
        attack(t, "乙", "防御2")
    },
    expect: ["自分.ライフ: 3 → 1", ...dies("防御1", "防御2"), trashV(2), "相手.甲.疲労: false → true", "相手.乙.疲労: false → true"],
    ignore: ignA,
})
console.log("=== 011-2 動く：ライフ4で甲がアタック。1回目で3になり、3になった後の2回目の1は通る（Q24180。4→2） ===")
scenario({
    name: "sd20-011-2-q24180",
    start: ATK(4, U(UA, "甲")),
    steps(t) {
        attack(t, "甲", "防御1")
    },
    expect: ["自分.ライフ: 4 → 2", ...dies("防御1"), trashV(1), "相手.甲.疲労: false → true"],
    ignore: ignA,
})
console.log("=== 011-2 動かない：ライフ5なら2回とも減る（5→3） ===")
scenario({
    name: "sd20-011-2-life5",
    start: ATK(5, U(UA, "甲")),
    steps(t) {
        attack(t, "甲", "防御1")
    },
    expect: ["自分.ライフ: 5 → 3", ...dies("防御1"), trashV(1), "相手.甲.疲労: false → true"],
    ignore: ignA,
})
console.log("=== 011-2 動かない：アルティメットのアタックそのもの（ブロックしない）ではライフが減る（効果なしの偽U。3→2） ===")
scenario({
    name: "sd20-011-2-attack-itself",
    start: ATK(3, U(U0, "無")),
    steps(t) {
        attack(t, "無")
    },
    expect: ["自分.ライフ: 3 → 2", "相手.無.疲労: false → true"],
    ignore: ignA,
})
console.log("=== 011-2 動かない：相手のスピリットの効果では2回とも減る（3→1） ===")
scenario({
    name: "sd20-011-2-spirit-effect",
    start: ATK(3, { spirits: [{ card: SP, label: "偽" }] }),
    steps(t) {
        attack(t, "偽", "防御1")
    },
    expect: ["自分.ライフ: 3 → 1", ...dies("防御1"), trashV(1), "相手.偽.場所: フィールド → なし", "相手.トラッシュ: なし → 偽スピリット"],
    ignore: ignA,
})
console.log("=== 011-2 動かない：相手のアタックステップ以外（メインステップの召喚時）では2回とも減る（3→1） ===")
scenario({
    name: "sd20-011-2-main-step",
    start: { turn: "opp", me: me(3), opp: { hand: [US] } },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0 })
    },
    expect: ["自分.ライフ: 3 → 1", "相手.手札: 偽U召喚 → なし", "相手.偽U召喚.場所: なし → アルティメット"],
    ignore: new RegExp(`${ignA.source}|^相手\\.偽U召喚\\.`),
})
console.log("=== 011-2 動かない：Lv1（コア0）では効かず2回とも減る（3→1） ===")
scenario({
    name: "sd20-011-2-lv1",
    start: ATK(3, U(UA, "甲"), 0),
    steps(t) {
        attack(t, "甲", "防御1")
    },
    expect: ["自分.ライフ: 3 → 1", ...dies("防御1"), trashV(1), "相手.甲.疲労: false → true"],
    ignore: ignA,
})
console.log("すべてのチェックに合格しました 🎉（part1101）")
