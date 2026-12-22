// smoke パート1210（BS26 u03：手札コスト置換貸与（065-1）・召喚条件の数え方変更（065-2・068-1）・ブレイヴ破棄停止（068-2）・ライフ2以上減少でのステップ終了（069-2））
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveCost } from "../../shared/cost"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const SHINY = "BS26-065"
const A01 = "BS26-068"
const NORANDY = "BS26-069"
const VAN = "BS01-002"
const BRAVE = "BS10-061"

const SANRYU_ULT = "TEST-U03-SANRYU"
const RED_ULT = "TEST-U03-REDULT"
const WHITE_ULT = "TEST-U03-WHITEULT"
const WHITE_S1 = "TEST-U03-WS1"
const WHITE_S3 = "TEST-U03-WS3"
const MILL5_MAG = "TEST-U03-MILL5"
const CRUSH2_STEP = "TEST-U03-CRUSH2STEP"
const DBL_ATK = "TEST-U03-DBLATK"

CARD_DB.set(SANRYU_ULT, {
    ...getCard("SD28-008"),
    cardId: SANRYU_ULT,
    name: "三龍神テストU",
    colors: ["red"],
    cost: 8,
    reduction: ["red"],
    family: ["三龍神"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    effects: [],
    summonCondition: { count: { ownSpirits: { color: "red" } }, atLeast: 3 },
} as never)
CARD_DB.set(RED_ULT, {
    ...getCard("SD28-008"),
    cardId: RED_ULT,
    name: "赤テストU",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["戦竜"],
    levels: [{ level: 3, cores: 1, bp: 8000 }],
    symbol: ["ultimate"],
    effects: [],
    summonCondition: { count: { ownSpirits: { color: "red" } }, atLeast: 1 },
} as never)
CARD_DB.set(WHITE_ULT, {
    ...getCard("SD28-008"),
    cardId: WHITE_ULT,
    name: "白テストU",
    colors: ["white"],
    cost: 4,
    reduction: [],
    family: ["機獣"],
    levels: [{ level: 3, cores: 1, bp: 7000 }],
    symbol: ["ultimate"],
    effects: [],
    summonCondition: { count: { ownSpirits: { color: "white" } }, atLeast: 1 },
} as never)
CARD_DB.set(WHITE_S1, { ...getCard(VAN), cardId: WHITE_S1, name: "白コスト1", colors: ["white"], cost: 1, reduction: [], symbol: ["white"], effects: [] } as never)
CARD_DB.set(WHITE_S3, { ...getCard(VAN), cardId: WHITE_S3, name: "白コスト3", colors: ["white"], cost: 3, reduction: [], symbol: ["white"], effects: [] } as never)
CARD_DB.set(MILL5_MAG, {
    ...getCard("BS01-115"),
    cardId: MILL5_MAG,
    name: "5枚破棄マジック",
    colors: ["blue"],
    cost: 0,
    reduction: [],
    flash: true,
    effects: [{ id: "MILL5-e1", kind: "magic", timing: "main", action: { type: "discard", from: "deck", side: "opponent", count: 5 } }],
} as never)
CARD_DB.set(CRUSH2_STEP, {
    ...getCard(VAN),
    cardId: CRUSH2_STEP,
    name: "アタック開始時ライフ2減少",
    effects: [{ id: "CRUSH2S-e1", kind: "step", step: "attack", turn: "own", levels: [1], action: { type: "lifeCrush", dest: "reserve", count: 2 } }],
} as never)
CARD_DB.set(DBL_ATK, {
    ...getCard(VAN),
    cardId: DBL_ATK,
    name: "ダブルシンボル攻撃役",
    cost: 6,
    symbol: ["red", "red"],
    effects: [],
} as never)

assert(getCard(SHINY).name === "超新星の輝き" && getCard(A01).name === "時空結合点A-01" && getCard(NORANDY).name === "ノーランディ絶対防衛線", "カードの確認")

function answers(t: ScenarioCtx): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const ignore = /.*/

console.log("=== 065-1：配置したターンは三龍神アルティメットのコストがライフと同じになり、次ターンには戻る（Q22599） ===")
scenario({
    name: "u03-065-1",
    start: {
        turn: "me",
        phase: "main",
        interactive: true,
        me: {
            life: 3,
            reserve: 10,
            hand: [SHINY, SANRYU_ULT, RED_ULT],
            spirits: [{ card: VAN, label: "赤1" }, { card: VAN, label: "赤2" }, { card: VAN, label: "赤3" }],
        },
    },
    steps(t) {
        t.act("me", { type: "setNexus", handIndex: 0, cores: 0 })
        answers(t)
        // 元コスト8→ライフ3に置換され、赤シンボル4つで赤軽減1を満たして実コスト2。三龍神でないRED_ULTは元コスト6のまま
        assert(effectiveCost(t.state, t.me, getCard(SANRYU_ULT)) === 2, "配置ターンはライフ3−軽減1＝コスト2")
        assert(effectiveCost(t.state, t.me, getCard(RED_ULT)) === 6, "三龍神以外はコスト6のまま")
        t.act("me", { type: "endTurn" })
        answers(t)
        assert(effectiveCost(t.state, t.me, getCard(SANRYU_ULT)) === 7, "ターン終了後は元コスト8−軽減1＝7に戻る")
    },
    expect: [],
    ignore,
})

for (const lv2 of [true, false]) {
    console.log(`=== 065-2：${lv2 ? "Lv2なら赤スピリット1＋赤アルティメット2で三龍神の赤スピリット3体条件を満たせる（Q22600）" : "Lv1ではアルティメットをスピリットに数えず召喚できない"} ===`)
    scenario({
        name: `u03-065-2-${lv2}`,
        start: {
            turn: "me",
            phase: "main",
            interactive: true,
            me: {
                reserve: 10,
                hand: [SANRYU_ULT],
                spirits: [{ card: VAN, label: "赤ス1" }],
                ultimates: [{ card: RED_ULT, label: "赤U1" }, { card: RED_ULT, label: "赤U2" }],
                nexuses: [{ card: SHINY, label: "超新星", cores: lv2 ? 1 : 0 }],
            },
        },
        steps(t) {
            if (lv2) {
                t.act("me", { type: "summon", handIndex: 0 })
                answers(t)
                assert(t.state.players[t.me].field.ultimates.length === 3, "三龍神アルティメットを召喚できた")
            } else {
                t.actRejected("me", { type: "summon", handIndex: 0 })
            }
        },
        expect: [],
        ignore,
    })
}

for (const cost3 of [false, true]) {
    console.log(`=== 068-1：${cost3 ? "コスト3の白スピリットなら召喚条件を満たせる" : "コスト2以下の白スピリットではアルティメットの召喚条件を満たせない（Q22604）"} ===`)
    scenario({
        name: `u03-068-1-${cost3}`,
        start: {
            turn: "me",
            phase: "main",
            interactive: true,
            me: {
                reserve: 10,
                hand: [WHITE_ULT],
                spirits: [{ card: cost3 ? WHITE_S3 : WHITE_S1, label: "白ス" }],
                nexuses: [{ card: A01, label: "A01", cores: 0 }],
            },
        },
        steps(t) {
            if (cost3) {
                t.act("me", { type: "summon", handIndex: 0 })
                answers(t)
                assert(t.state.players[t.me].field.ultimates.length === 1, "コスト3白スピリットで召喚できた")
            } else {
                t.actRejected("me", { type: "summon", handIndex: 0 })
            }
        },
        expect: [],
        ignore,
    })
}

for (const lv2 of [true, false]) {
    console.log(`=== 068-2：${lv2 ? "Lv2で3枚目にブレイヴが破棄されたら残りを止め、このターン破棄されない（Q22605）" : "Lv1ではブレイヴが破棄されても止まらない"} ===`)
    scenario({
        name: `u03-068-2-${lv2}`,
        start: {
            turn: "opp",
            phase: "main",
            interactive: true,
            me: {
                deck: [VAN, VAN, BRAVE, VAN, VAN, VAN, VAN],
                nexuses: [{ card: A01, label: "A01", cores: lv2 ? 1 : 0 }],
            },
            opp: {
                hand: [MILL5_MAG, MILL5_MAG],
            },
        },
        steps(t) {
            t.act("opp", { type: "castMagic", handIndex: 0, timing: "main" })
            answers(t)
            if (lv2) {
                assert(t.state.players[t.me].trashCards.length === 3, "3枚目のブレイヴで破棄が止まる")
                assert(t.state.players[t.me].deck.length === 4, "残り4枚がデッキに残る")
                t.act("opp", { type: "castMagic", handIndex: 0, timing: "main" })
                answers(t)
                assert(t.state.players[t.me].deck.length === 4, "このターンの間さらに破棄されない")
            } else {
                assert(t.state.players[t.me].trashCards.length === 5, "Lv1では5枚すべて破棄される")
            }
        },
        expect: [],
        ignore,
    })
}

for (const mode of ["doubleAttack", "outsideBattleEffect", "singleAttack"] as const) {
    console.log(`=== 069-2：${mode} ===`)
    scenario({
        name: `u03-069-2-${mode}`,
        start: {
            turn: "opp",
            phase: mode === "outsideBattleEffect" ? "main" : "attack",
            interactive: true,
            me: {
                life: 5,
                nexuses: [{ card: NORANDY, label: "防衛線", cores: 1 }],
            },
            opp: {
                spirits: [{ card: mode === "doubleAttack" ? DBL_ATK : mode === "outsideBattleEffect" ? CRUSH2_STEP : VAN, label: "攻撃役" }],
            },
        },
        steps(t) {
            if (mode === "outsideBattleEffect") {
                t.state.turn = 2
                t.act("opp", { type: "nextPhase" })
                answers(t)
                assert(t.state.players[t.me].life === 3, "ライフが2減った")
                assert(t.state.turnPlayer === t.me, "バトル外のライフ2減少でもアタックステップが終了してターン交代")
            } else {
                t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
                t.closeFlash()
                t.act("me", { type: "takeLife" })
                answers(t)
                if (mode === "doubleAttack") {
                    assert(t.state.turnPlayer === t.me, "ライフ2減少のバトル終了後にアタックステップが終了してターン交代")
                } else {
                    assert(t.state.turnPlayer === t.opp && t.state.phase === "attack", "ライフ1減少ではアタックステップは終了しない")
                }
            }
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1210）")
