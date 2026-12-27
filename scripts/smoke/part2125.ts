// smoke パート2125（S1 耐性の貫通：Pierce 型と pierces の判定表）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { boardResistanceAgainst, pierces, type ArmorName, type Pierce } from "../../shared/rules"

const ARMOR_RED = "BS02-040" // 【装甲：赤】
const HEAVY_ARMOR_RED = "BS36-031" // 【重装甲：赤/黄】
const SUPER_ARMOR_RED = "BS25-033" // 【超装甲：赤/紫】
const SUPER_HEAVY_PURPLE = "BS36-X04" // Lv3【超重装甲：紫】
const FULL_IMMUNE = "BS04-043" // 相手のスピリット/マジックの効果を受けない
const UNTARGETABLE = "BS01-086" // クイーン・ワルキューレ（相手のスピリット/マジックの効果の対象にならない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ARMOR_RED).type === "spirit", "ARMOR_REDはスピリット")
    assert(getCard(HEAVY_ARMOR_RED).type === "spirit", "HEAVY_ARMOR_REDはスピリット")
    assert(getCard(SUPER_ARMOR_RED).type === "spirit", "SUPER_ARMOR_REDはスピリット")
    assert(getCard(SUPER_HEAVY_PURPLE).name === "己械合神マンモ・イージス", "SUPER_HEAVY_PURPLEはマンモ・イージス")
    assert(getCard(FULL_IMMUNE).type === "spirit", "FULL_IMMUNEはスピリット")
    assert(getCard(UNTARGETABLE).type === "spirit", "UNTARGETABLEはスピリット")
}

console.log("=== 1. pierces の判定表（2つの形 × 名前4つと null） ===")
{
    const targets: (ArmorName | null)[] = ["armor", "heavyArmor", "superArmor", "superHeavyArmor", null]
    const cases: { label: string; pierce: Pierce | null | undefined; expected: Record<string, boolean> }[] = [
        {
            label: "undefined",
            pierce: undefined,
            expected: { armor: false, heavyArmor: false, superArmor: false, superHeavyArmor: false, null: false },
        },
        {
            label: "null",
            pierce: null,
            expected: { armor: false, heavyArmor: false, superArmor: false, superHeavyArmor: false, null: false },
        },
        {
            label: "stoppedOnlyBy: []（何でも貫く）",
            pierce: { stoppedOnlyBy: [] },
            expected: { armor: true, heavyArmor: true, superArmor: true, superHeavyArmor: true, null: true },
        },
        {
            label: "stoppedOnlyBy: [heavyArmor, superArmor]",
            pierce: { stoppedOnlyBy: ["heavyArmor", "superArmor"] },
            expected: { armor: true, heavyArmor: false, superArmor: false, superHeavyArmor: true, null: true },
        },
        {
            label: "notStoppedBy: []（何も貫かない）",
            pierce: { notStoppedBy: [] },
            expected: { armor: false, heavyArmor: false, superArmor: false, superHeavyArmor: false, null: false },
        },
        {
            label: "notStoppedBy: [superArmor]",
            pierce: { notStoppedBy: ["superArmor"] },
            expected: { armor: false, heavyArmor: false, superArmor: true, superHeavyArmor: false, null: false },
        },
        {
            label: "notStoppedBy: 全4装甲",
            pierce: { notStoppedBy: ["armor", "heavyArmor", "superArmor", "superHeavyArmor"] },
            expected: { armor: true, heavyArmor: true, superArmor: true, superHeavyArmor: true, null: false },
        },
    ]

    for (const c of cases) {
        for (const by of targets) {
            const key = by === null ? "null" : by
            const actual = pierces(c.pierce, by)
            assert(actual === c.expected[key], `${c.label} × ${key} = ${c.expected[key]}（実際: ${actual}）`)
        }
    }
}

console.log("=== 2. boardResistanceAgainst との連動（stoppedOnlyBy / notStoppedBy / 対象にならない） ===")
{
    function put(seed: string, cardId: string, cores = 1): { s: GameState; t: ReturnType<typeof createInstance> } {
        const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
        runTurnStart(s)
        const t = createInstance(cardId, s.turn, cores)
        s.players.p2.field.spirits.push(t)
        refreshLevelAsOverrides(s)
        return { s, t }
    }
    const pid: PlayerId = "p2"
    const onlyHeavySuper: Pierce = { stoppedOnlyBy: ["heavyArmor", "superArmor"] }
    const notAllArmor: Pierce = { notStoppedBy: ["armor", "heavyArmor", "superArmor", "superHeavyArmor"] }

    // stoppedOnlyBy: [heavyArmor, superArmor] は【装甲】と名前の無い耐性を貫通し、【重装甲】【超装甲】には防がれる
    {
        const { s, t } = put("p2125-armor", ARMOR_RED, 1)
        assert(boardResistanceAgainst(s, pid, t, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceColors: ["red"], pierce: onlyHeavySuper }) === null, "stoppedOnlyBy:[heavy,super]は【装甲】を貫通")
    }
    {
        const { s, t } = put("p2125-heavy", HEAVY_ARMOR_RED, 1)
        assert(boardResistanceAgainst(s, pid, t, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceColors: ["red"], pierce: onlyHeavySuper }) !== null, "stoppedOnlyBy:[heavy,super]は【重装甲】に防がれる")
    }
    {
        const { s, t } = put("p2125-super", SUPER_ARMOR_RED, 1)
        assert(boardResistanceAgainst(s, pid, t, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceColors: ["red"], pierce: onlyHeavySuper }) !== null, "stoppedOnlyBy:[heavy,super]は【超装甲】に防がれる")
    }
    {
        const { s, t } = put("p2125-superheavy", SUPER_HEAVY_PURPLE, 4)
        assert(boardResistanceAgainst(s, pid, t, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceColors: ["purple"], pierce: onlyHeavySuper }) === null, "stoppedOnlyBy:[heavy,super]は【超重装甲】を貫通")
    }
    {
        const { s, t } = put("p2125-immune", FULL_IMMUNE, 1)
        assert(boardResistanceAgainst(s, pid, t, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceColors: ["red"], pierce: onlyHeavySuper }) === null, "stoppedOnlyBy:[heavy,super]は名前の無い耐性を貫通")
        assert(boardResistanceAgainst(s, pid, t, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceColors: ["red"], pierce: notAllArmor }) !== null, "notStoppedBy:[全装甲]は名前の無い耐性に防がれる")
    }
    {
        const { s, t } = put("p2125-untargetable", UNTARGETABLE, 1)
        assert(boardResistanceAgainst(s, pid, t, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceColors: ["red"], pierce: { stoppedOnlyBy: [] } })?.category === "untargetable", "「対象にならない」は貫通しない")
    }
}

console.log("すべてのチェックに合格しました 🎉（part2125）")
