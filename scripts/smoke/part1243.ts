// smoke パート1243（BS27 u14：costMod mode:"set" condition.ownFamilyCountAtLeast（BS27-016-1））
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"

const SNAKE = "BS27-016"
const VAN = "BS01-002"
const YOJA = "TEST-U14-YOJA"
const SEIKON = "TEST-U14-SEIKON"
const ULT_YOJA = "TEST-U14-ULT-YOJA"

CARD_DB.set(YOJA, {
    ...getCard(VAN),
    cardId: YOJA,
    name: "妖蛇テスト",
    colors: ["green"],
    family: ["妖蛇"],
    symbol: ["green"],
    effects: [],
} as never)
CARD_DB.set(SEIKON, {
    ...getCard(VAN),
    cardId: SEIKON,
    name: "星魂テスト",
    colors: ["green"],
    family: ["星魂"],
    symbol: ["green"],
    effects: [],
} as never)
CARD_DB.set(ULT_YOJA, {
    ...getCard("SD28-008"),
    cardId: ULT_YOJA,
    name: "妖蛇Uテスト",
    colors: ["green"],
    family: ["妖蛇"],
    symbol: ["green"],
    effects: [],
    levels: [{ level: 3, cores: 1, bp: 1000 }],
} as never)

assert(getCard(SNAKE).name === "デス・キングスネーク", "カードの確認")

const ignore = /.*/

for (const [label, cardId] of [
    ["妖蛇スピリットあり", YOJA],
    ["星魂スピリットあり", SEIKON],
] as const) {
    console.log(`=== 016-1（動く）：${label} → コスト4で召喚できる ===`)
    scenario({
        name: `u14-016-1-ok-${cardId}`,
        start: {
            turn: "me",
            phase: "main",
            me: {
                hand: [SNAKE],
                reserve: 5,
                spirits: [{ card: cardId, label: "系統役", cores: 1 }],
            },
        },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0, cores: 1 })
            assert(t.state.players[t.me].field.spirits.some((s) => s.cardId === SNAKE), `${label}で召喚できる`)
            assert(t.state.players[t.me].reserve === 0, "コスト4＋配置1で5コア支払われる")
        },
        expect: [],
        ignore,
    })
}

for (const [label, setup] of [
    ["妖蛇・星魂なし", { spirits: [{ card: VAN, label: "無関係", cores: 1 }] }],
    ["妖蛇アルティメットのみ", { ultimates: [{ card: ULT_YOJA, label: "妖蛇U", cores: 1 }] }],
] as Array<[string, { spirits?: { card: string; label: string; cores: number }[]; ultimates?: { card: string; label: string; cores: number }[] }]>) {
    console.log(`=== 016-1（動かない）：${label} → コスト7のまま（4コアでは召喚不可） ===`)
    scenario({
        name: `u14-016-1-ng-${label}`,
        start: {
            turn: "me",
            phase: "main",
            me: {
                hand: [SNAKE],
                reserve: 5,
                ...setup,
            },
        },
        steps(t) {
            t.actRejected("me", { type: "summon", handIndex: 0, cores: 1 })
            assert(!t.state.players[t.me].field.spirits.some((s) => s.cardId === SNAKE), `${label}では召喚できない`)
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1243）")
