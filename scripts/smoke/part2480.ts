// smoke パート2480（CB13 u07：C13A-10 手札召喚3誘発［opponentLifeLost / opponentHandAddedBySource / ownSpiritOrNexusDestroyedByOpponent］・C13A-11 手札召喚＋他1体付け替え［chosenOwnOtherThanSummoned］・RebirthWhen selfBlocks、および CB13-035/036/037/038(A)(B)/039(A)(B)/046(A)(B)/047(A)(B) の7枚11面全効果。docs/design/TENSEI_PLAN_CB13A.md・TENSEI_PLAN_CB13B.md・TENSEI_PARTS_CB13A.md・CB13_QA.md）
import {
    assert,
    createGame,
    destroyNexus,
    destroySpirit,
    handleAction,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"

const CB13_035 = "CB13-035" // レイダーガンダム
const CB13_036 = "CB13-036" // フォビドゥンガンダム
const CB13_037 = "CB13-037" // カラミティガンダム
const CB13_038 = "CB13-038" // ジャスティスガンダム (A)
const CB13_038_B = "CB13-038_B" // ジャスティスガンダム［ミーティア装備］ (B)
const CB13_039 = "CB13-039" // フリーダムガンダム (A)
const CB13_039_B = "CB13-039_B" // フリーダムガンダム［ミーティア装備］ (B)
const CB13_046 = "CB13-046" // アリオスガンダム (A)
const CB13_046_B = "CB13-046_B" // アリオスガンダム［トランザム］ (B)
const CB13_047 = "CB13-047" // ケルディムガンダム (A)
const CB13_047_B = "CB13-047_B" // ケルディムガンダム［トランザム］ (B)

const VANILLA = "BS01-002" // ロクケラトプス（コスト1・BP1000）
const GW_PLAIN = "BS44-CP02" // 創界神ネクサス（起幻なし）

// テスト用の架空カード（本物と同じ必須欄をすべて備える）
const T_GW_KIGEN = "T2480-GW-KIGEN"
const T_LV_DESTROY = "T2480-LV-DESTROY"
const T_COST4_MAGIC = "T2480-COST4-MAGIC"
const T_COST5_MAGIC = "T2480-COST5-MAGIC"
const T_COST5_SIMUL_MAGIC = "T2480-COST5-SIMUL"
const T_COST7_MAGIC = "T2480-COST7-MAGIC"
const T_COST8_MAGIC = "T2480-COST8-MAGIC"
const T_NX_DRAW = "T2480-NX-DRAW"
const T_BR_DRAW = "T2480-BR-DRAW"
const T_SP_DRAW = "T2480-SP-DRAW"
const T_MAGIC_DRAW = "T2480-MAGIC-DRAW"
const T_ORB_SP = "T2480-ORB-SP"
const T_ZAFT_NX = "T2480-ZAFT-NX"
const T_PLAIN_NX = "T2480-PLAIN-NX"
const T_PTOLEMY = "T2480-PTOLEMY"
const T_COST4_SP = "T2480-COST4-SP"
const T_COST5_SP = "T2480-COST5-SP"
const T_COST6_SP = "T2480-COST6-SP"
const T_COST8_SP = "T2480-COST8-SP"
const T_BRAVE3 = "T2480-BRAVE3"
const T_IMMUNE_COST4_SP = "T2480-IMMUNE-C4"
const T_IMMUNE_COST5_SP = "T2480-IMMUNE-C5"
const T_CB_DESTROY_SP = "T2480-CB-DESTROY"
const T_NONCB_DESTROY_SP = "T2480-NONCB-DESTROY"

const fixtures: CardData[] = [
    {
        cardId: T_GW_KIGEN,
        name: "テスト起幻創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ family: "起幻" }], limit: null },
        coreLimit: null,
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: ["創界神", "起幻"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 3, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_LV_DESTROY,
        name: "テストLv破壊スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 6000 },
        ],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST4_MAGIC,
        name: "テストコスト4破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を破壊する。",
        effects: [
            {
                id: "T2480-COST4-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    {
        cardId: T_COST5_MAGIC,
        name: "テストコスト5破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を破壊する。",
        effects: [
            {
                id: "T2480-COST5-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    {
        cardId: T_COST5_SIMUL_MAGIC,
        name: "テストコスト5同時破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリットすべてとネクサスすべてを破壊する。",
        effects: [
            {
                id: "T2480-COST5-SIMUL-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", all: true, alsoNexus: true },
            },
        ],
    },
    {
        cardId: T_COST7_MAGIC,
        name: "テストコスト7破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を破壊する。",
        effects: [
            {
                id: "T2480-COST7-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    {
        cardId: T_COST8_MAGIC,
        name: "テストコスト8破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 8,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を破壊する。",
        effects: [
            {
                id: "T2480-COST8-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    },
    {
        cardId: T_NX_DRAW,
        name: "テストドローネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BR_DRAW,
        name: "テストドローブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["星魂"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 1 },
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_SP_DRAW,
        name: "テストドロースピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_MAGIC_DRAW,
        name: "テストドローマジック",
        type: "magic",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：自分はデッキから1枚ドローする。",
        effects: [
            {
                id: "T2480-MAGIC-DRAW-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_ORB_SP,
        name: "テストオーブスピリット",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["MS", "オーブ"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_ZAFT_NX,
        name: "テストザフトネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["ザフト"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PLAIN_NX,
        name: "テスト無関係ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PTOLEMY,
        name: "プトレマイオス2",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["母艦", "CB"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST4_SP,
        name: "テストコスト4スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST5_SP,
        name: "テストコスト5スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST6_SP,
        name: "テストコスト6スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST8_SP,
        name: "テストコスト8スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 8,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BRAVE3,
        name: "テストコスト3ブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["星魂"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveCondition: { minCost: 1 },
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_IMMUNE_COST4_SP,
        name: "テスト白耐性コスト4",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1：白の相手の効果を受けない。",
        effects: [
            {
                id: "T2480-IMMUNE-C4-e1",
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent", against: ["magic"] },
            },
        ],
    },
    {
        cardId: T_IMMUNE_COST5_SP,
        name: "テスト白耐性コスト5",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1：白の相手の効果を受けない。",
        effects: [
            {
                id: "T2480-IMMUNE-C5-e1",
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent", against: ["magic"] },
            },
        ],
    },
    {
        cardId: T_CB_DESTROY_SP,
        name: "テストCB破壊スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["MS", "CB"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_NONCB_DESTROY_SP,
        name: "テスト非CB破壊スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of fixtures) CARD_DB.set(c.cardId, c)

function makeGame(interactive = true): GameState {
    const s = createGame("part2480", { p1: "P1", p2: "P2" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array(15).fill(VANILLA)
    s.players.p2.deck = Array(15).fill(VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function drainChoices(
    s: GameState,
    decide?: (s: GameState) => { option?: string; instanceId?: string; cardIndex?: number } | null,
    maxSteps = 20,
): number {
    let steps = 0
    while (s.pendingChoice && steps < maxSteps) {
        const ch = s.pendingChoice
        const custom = decide ? decide(s) : null
        let ans: Record<string, unknown>
        if (custom !== null) {
            ans = custom
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            ans = { option: ch.options[0]! }
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            ans = { cardIndex: ch.cardIndices[0]! }
        } else if (ch.kind === "target" && ch.orderPick && ch.candidates) {
            ans = { order: [...ch.candidates] }
        } else if (ch.kind === "target" && ch.candidates && ch.candidates.length > 0) {
            ans = { instanceId: ch.candidates[0]! }
        } else {
            ans = {}
        }
        const err = handleAction(s, ch.pid, { type: "resolveChoice", ...ans } as never)
        assert(err === null, `resolveChoice 失敗 (${ch.kind} / ${ch.prompt}): ${err ?? ""}`)
        steps++
    }
    assert(!s.pendingChoice, `pendingChoice が上限 ${maxSteps} 回以内に終わらなかった: ${s.pendingChoice?.kind ?? ""}`)
    return steps
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.battle; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

// =========================================================================
// 1. CB13-035 レイダーガンダム
// =========================================================================

// 1-a: C13A-10 opponentLifeLost — 相手ライフが4→3になったとき1コスト召喚＋起幻なし創界神1つ破壊
{
    const s = makeGame(true)
    s.players.p2.life = 4
    s.players.p1.hand.push(CB13_035, CB13_035) // 同名2枚（重複しない検証も兼ねる）
    const gwPlain = putOnField(s, "p2", GW_PLAIN, 2)
    const gwKigen = putOnField(s, "p2", T_GW_KIGEN, 2)
    const reserveBefore = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "CB13-035: 相手ライフ3以下で召喚確認が出る")
    let summonsOffered = 0
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("召喚"))) {
            summonsOffered++
            return { option: ch.options.find((o) => o.includes("召喚"))! }
        }
        return null
    })
    assert(summonsOffered === 1, `CB13-035 uniqueByName: 同名2枚あっても召喚確認は1回だけ (${summonsOffered})`)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === CB13_035).length === 1, "CB13-035: 1体だけ召喚された")
    assert(s.players.p1.reserve === reserveBefore - 2, `CB13-035: 1コスト支払い＋召喚コア1個 (${reserveBefore} -> ${s.players.p1.reserve})`)
    assert(!s.players.p2.field.grandwalkers.some((g) => g.instanceId === gwPlain.instanceId), "CB13-035: 起幻なしの相手創界神が破壊された")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === gwKigen.instanceId), "CB13-035: 起幻持ちの相手創界神は破壊されない")
}

// 1-b: C13A-10 opponentLifeLost — 相手ライフが5→4（4以上）なら発火しない
{
    const s = makeGame(true)
    s.players.p2.life = 5
    s.players.p1.hand.push(CB13_035)
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.pendingChoice === null, "CB13-035: 相手ライフ4では発火しない")
    assert(s.players.p1.field.spirits.length === 0, "CB13-035: 召喚されない")
}

// 1-c: CB13-035-e2 【TP装甲：Lv1】（Q14168）— Lv1相手スピリット効果を受けず、Lv2なら受ける
{
    const s = makeGame(false)
    const raider = putOnField(s, "p1", CB13_035, 1)
    const oppSp = putOnField(s, "p2", T_LV_DESTROY, 1) // Lv1
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 }, raider.instanceId, ["red"], "spirit", undefined, undefined, T_LV_DESTROY)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === raider.instanceId), "CB13-035 TP装甲Lv1: Lv1相手スピリットの効果を受けない")
    oppSp.cores = 3 // Lv2
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 }, raider.instanceId, ["red"], "spirit", undefined, undefined, T_LV_DESTROY)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === raider.instanceId), "CB13-035 TP装甲Lv1: Lv2相手スピリットの効果は受ける")
}

// 1-d: CB13-035-e3 アタック時オープン3枚→連合・レイダー含まない・コスト6をノーコスト召喚、残りは破棄
{
    const s = makeGame(true)
    const raider = putOnField(s, "p1", CB13_035, 1)
    // デッキ上から CB13-035（レイダー含む＝不可）、CB13-036（連合コスト6＝可）、VANILLA（非連合＝不可）
    s.players.p1.deck = [CB13_035, CB13_036, VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: raider.instanceId })
    assert(err === null, `CB13-035 attack 失敗: ${err ?? ""}`)
    drainChoices(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CB13_036), "CB13-035-e3: CB13-036 をノーコスト召喚")
    assert(s.players.p1.trashCards.includes(CB13_035) && s.players.p1.trashCards.includes(VANILLA), "CB13-035-e3: 残った2枚は破棄された")
}

// =========================================================================
// 2. CB13-036 フォビドゥンガンダム
// =========================================================================

// 2-a: C13A-11 targetRedirect（Q14169・Q14171・Q14173）— コスト5以上の相手効果対象時に1コスト召喚→自身以外の自スピリット1体のみに付け替え
{
    const s = makeGame(true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    const spA = putOnField(s, "p1", VANILLA, 1)
    const spB = putOnField(s, "p1", T_ORB_SP, 1)
    s.players.p1.hand.push(CB13_036, CB13_036) // 同名2枚（重複しない検証）
    s.players.p2.hand.push(T_COST5_MAGIC)
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(err === null, `CB13-036 castMagic5 失敗: ${err ?? ""}`)
    let pickCardPrompts = 0
    let redirectTargetPrompted = false
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "target" && ch.pid === "p2") return { instanceId: spA.instanceId }
        if (ch.kind === "option" && ch.pid === "p1" && ch.options?.some((o) => o.includes("フォビドゥン"))) {
            pickCardPrompts++
            return { option: ch.options.find((o) => o.includes("フォビドゥン"))! }
        }
        if (ch.kind === "target" && ch.pid === "p1") {
            redirectTargetPrompted = true
            const forbidden = st.players.p1.field.spirits.find((x) => x.cardId === CB13_036)
            assert(forbidden !== undefined, "CB13-036: 対象選びの時点でフォビドゥンは召喚済み")
            assert(!ch.candidates!.includes(forbidden!.instanceId), "CB13-036 Q14171: 召喚したフォビドゥン自身は付け替え先に選べない")
            assert(ch.candidates!.includes(spA.instanceId) && ch.candidates!.includes(spB.instanceId), "CB13-036: 他の自スピリット2体が候補")
            return { instanceId: spB.instanceId }
        }
        return null
    })
    assert(redirectTargetPrompted, "CB13-036: 付け替え先の選択が出た")
    assert(pickCardPrompts === 1, `CB13-036 Q14173: 重複しないため召喚確認は1回だけ (${pickCardPrompts})`)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === CB13_036).length === 1, "CB13-036: 1体だけ召喚された")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === spA.instanceId), "CB13-036: 元対象 spA は破壊されない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === spB.instanceId), "CB13-036: 付け替え先 spB が破壊された")
}

// 2-b: C13A-11 コスト4以下の相手効果には発火しない
{
    const s = makeGame(true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    const spA = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand.push(CB13_036)
    s.players.p2.hand.push(T_COST4_MAGIC)
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(err === null, `CB13-036 castMagic4 失敗: ${err ?? ""}`)
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        assert(ch.pid === "p2", `コスト4マジックで p1 に聞いてはいけない: ${ch.kind} / ${ch.prompt}`)
        return null
    })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === spA.instanceId), "CB13-036: コスト4では発火せず spA が破壊された")
    assert(s.players.p1.hand.includes(CB13_036), "CB13-036: 手札に残っている")
}

// 2-c: C13A-11 Q14170 — スピリット＋ネクサス同時破壊を1体のみに付け替えると、ネクサスは破壊されない
{
    const s = makeGame(true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    const spA = putOnField(s, "p1", VANILLA, 1)
    const spB = putOnField(s, "p1", T_ORB_SP, 1)
    const nx = putOnField(s, "p1", T_PLAIN_NX, 1)
    s.players.p1.hand.push(CB13_036)
    s.players.p2.hand.push(T_COST5_SIMUL_MAGIC)
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(err === null, `CB13-036 castSimulMagic 失敗: ${err ?? ""}`)
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.pid === "p1" && ch.options?.some((o) => o.includes("フォビドゥン"))) {
            return { option: ch.options.find((o) => o.includes("フォビドゥン"))! }
        }
        if (ch.kind === "target" && ch.pid === "p1") return { instanceId: spB.instanceId }
        return null
    })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === spB.instanceId), "CB13-036 Q14170: 選んだ spB のみ破壊")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === spA.instanceId), "CB13-036 Q14170: spA は残る")
    assert(s.players.p1.field.nexuses.some((x) => x.instanceId === nx.instanceId), "CB13-036 Q14170: ネクサスは破壊されない")
}

// 2-d: CB13-036-e2 【TP装甲：Lv1】（Q14174）
{
    const s = makeGame(false)
    const forb = putOnField(s, "p1", CB13_036, 1)
    const oppSp = putOnField(s, "p2", T_LV_DESTROY, 1)
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 }, forb.instanceId, ["red"], "spirit", undefined, undefined, T_LV_DESTROY)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === forb.instanceId), "CB13-036 TP装甲Lv1: Lv1無効")
    oppSp.cores = 3
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 }, forb.instanceId, ["red"], "spirit", undefined, undefined, T_LV_DESTROY)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === forb.instanceId), "CB13-036 TP装甲Lv1: Lv2有効")
}

// 2-e: CB13-036-e3a（アタック時：モード1 コスト5以下から1個リザーブ）＆ CB13-036-e3b（ブロック時：モード2 創界神から3個ボイド）
{
    const s = makeGame(true)
    const forb = putOnField(s, "p1", CB13_036, 1)
    const oppC5 = putOnField(s, "p2", T_COST5_SP, 2)
    const oppC6 = putOnField(s, "p2", T_COST6_SP, 2)
    putOnField(s, "p2", GW_PLAIN, 4)
    s.phase = "attack"
    let err = handleAction(s, "p1", { type: "attack", instanceId: forb.instanceId })
    assert(err === null, `CB13-036 attack 失敗: ${err ?? ""}`)
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("コスト5以下"))) {
            return { option: ch.options.find((o) => o.includes("コスト5以下"))! }
        }
        if (ch.kind === "target") {
            assert(!ch.candidates!.includes(oppC6.instanceId), "CB13-036-e3a: コスト6は対象外")
            return { instanceId: oppC5.instanceId }
        }
        return null
    })
    assert(oppC5.cores === 1 && oppC6.cores === 2, "CB13-036-e3a: コスト5以下からコア1個をリザーブへ")

    // ブロック時：モード2（創界神コア3個をボイドへ）
    const s2 = makeGame(true)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "attack"
    const forb2 = putOnField(s2, "p1", CB13_036, 1)
    const atk = putOnField(s2, "p2", VANILLA, 1)
    const gw1 = putOnField(s2, "p2", GW_PLAIN, 2)
    const gw2 = putOnField(s2, "p2", T_GW_KIGEN, 2)
    err = handleAction(s2, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `CB13-036 block-setup attack 失敗: ${err ?? ""}`)
    passBothFlash(s2)
    err = handleAction(s2, "p1", { type: "block", instanceId: forb2.instanceId })
    assert(err === null, `CB13-036 block 失敗: ${err ?? ""}`)
    drainChoices(s2, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("創界神"))) {
            return { option: ch.options.find((o) => o.includes("創界神"))! }
        }
        return null
    })
    assert(gw1.cores + gw2.cores === 1, `CB13-036-e3b: 創界神から合計3個をボイドへ (残り ${gw1.cores + gw2.cores})`)
}

// =========================================================================
// 3. CB13-037 カラミティガンダム
// =========================================================================

// 3-a: C13A-10 opponentHandAddedBySource — ネクサス/ブレイヴ効果で相手手札増加時に召喚、スピリット/マジックでは不発、重複しない
{
    // ネクサス効果（重複しない確認も含む）
    const s = makeGame(true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    const oppNx = putOnField(s, "p2", T_NX_DRAW, 1)
    s.players.p1.hand.push(CB13_037, CB13_037)
    resolveAction(s, "p2", oppNx, { type: "draw", count: 1 }, undefined, ["red"], "nexus", undefined, undefined, T_NX_DRAW)
    let confirms = 0
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("召喚"))) {
            confirms++
            return { option: ch.options.find((o) => o.includes("召喚"))! }
        }
        return null
    })
    assert(confirms === 1, `CB13-037 uniqueByName: 確認は1回のみ (${confirms})`)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === CB13_037).length === 1, "CB13-037: ネクサス効果ドローで召喚")

    // ブレイヴ効果
    const sBr = makeGame(true)
    const oppBr = putOnField(sBr, "p2", T_BR_DRAW, 1)
    sBr.players.p1.hand.push(CB13_037)
    resolveAction(sBr, "p2", oppBr, { type: "draw", count: 1 }, undefined, ["red"], "brave", undefined, undefined, T_BR_DRAW)
    drainChoices(sBr, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("召喚"))) {
            return { option: ch.options.find((o) => o.includes("召喚"))! }
        }
        return null
    })
    assert(sBr.players.p1.field.spirits.some((x) => x.cardId === CB13_037), "CB13-037: ブレイヴ効果ドローで召喚")

    // スピリット効果・マジック効果では発火しない
    const sSp = makeGame(true)
    const oppSp = putOnField(sSp, "p2", T_SP_DRAW, 1)
    sSp.players.p1.hand.push(CB13_037)
    resolveAction(sSp, "p2", oppSp, { type: "draw", count: 1 }, undefined, ["red"], "spirit", undefined, undefined, T_SP_DRAW)
    assert(sSp.pendingChoice === null && sSp.players.p1.field.spirits.length === 0, "CB13-037: スピリット効果ドローでは発火しない")

    const sMg = makeGame(true)
    sMg.turnPlayer = "p2"
    sMg.priorityPlayer = "p2"
    sMg.players.p1.hand.push(CB13_037)
    sMg.players.p2.hand.push(T_MAGIC_DRAW)
    const err = handleAction(sMg, "p2", { type: "castMagic", handIndex: 0 })
    assert(err === null, `CB13-037 magicDraw 失敗: ${err ?? ""}`)
    drainChoices(sMg)
    assert(sMg.players.p1.field.spirits.length === 0, "CB13-037: マジック効果ドローでは発火しない")
}

// 3-b: CB13-037-e2 【TP装甲：Lv1】（Q14175）
{
    const s = makeGame(false)
    const cal = putOnField(s, "p1", CB13_037, 1)
    const oppSp = putOnField(s, "p2", T_LV_DESTROY, 1)
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 }, cal.instanceId, ["red"], "spirit", undefined, undefined, T_LV_DESTROY)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === cal.instanceId), "CB13-037 TP装甲Lv1: Lv1無効")
}

// 3-c: CB13-037-e3 アタック時：2体バウンス→相手手札1枚ランダム破棄／1体だけなら破棄なし
{
    const s = makeGame(false)
    const cal = putOnField(s, "p1", CB13_037, 1)
    putOnField(s, "p2", T_COST4_SP, 1)
    putOnField(s, "p2", T_COST5_SP, 1)
    s.players.p2.hand.push(VANILLA)
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: cal.instanceId })
    assert(err === null, `CB13-037 attack 2体 失敗: ${err ?? ""}`)
    assert(s.players.p2.field.spirits.length === 0, "CB13-037-e3: 2体手札に戻した")
    assert(s.players.p2.trashCards.length === 1 && s.players.p2.hand.length === 2, "CB13-037-e3: 2体戻したので相手手札1枚をランダム破棄")

    const s1 = makeGame(false)
    const cal1 = putOnField(s1, "p1", CB13_037, 1)
    putOnField(s1, "p2", T_COST5_SP, 1)
    putOnField(s1, "p2", T_COST6_SP, 1) // 対象外
    s1.players.p2.hand.push(VANILLA)
    s1.phase = "attack"
    const err1 = handleAction(s1, "p1", { type: "attack", instanceId: cal1.instanceId })
    assert(err1 === null, `CB13-037 attack 1体 失敗: ${err1 ?? ""}`)
    assert(s1.players.p2.field.spirits.length === 1, "CB13-037-e3: コスト6は戻らない")
    assert(s1.players.p2.trashCards.length === 0, "CB13-037-e3: 1体しか戻さなかったので手札破棄しない")
}

// =========================================================================
// 4. CB13-038 ジャスティスガンダム (A)(B)
// =========================================================================

// 4-a: C13A-10 ownSpiritOrNexusDestroyedByOpponent（オーブ/連合/ザフトのスピリット・ネクサス破壊で召喚、重複可、対象外系統は不発）
{
    const s = makeGame(true)
    const orb = putOnField(s, "p1", T_ORB_SP, 1)
    s.players.p1.hand.push(CB13_038, CB13_038) // 重複可
    destroySpirit(s, "p1", orb.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
    let confirms = 0
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && !ch.prompt.includes("どれから") && ch.options?.some((o) => o.includes("召喚"))) {
            confirms++
            return { option: ch.options.find((o) => o.includes("召喚"))! }
        }
        return null
    })
    assert(confirms === 2, `CB13-038-e1: 重複可なので2枚とも召喚確認 (${confirms})`)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === CB13_038).length === 2, "CB13-038-e1: 2体召喚された")

    // ネクサス（ザフト）が相手によって破壊されたときも召喚
    const sNx = makeGame(true)
    const zaftNx = putOnField(sNx, "p1", T_ZAFT_NX, 1)
    sNx.players.p1.hand.push(CB13_038)
    destroyNexus(sNx, "p1", zaftNx.instanceId, { sourceType: "magic", sourcePid: "p2" })
    drainChoices(sNx, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("召喚"))) {
            return { option: ch.options.find((o) => o.includes("召喚"))! }
        }
        return null
    })
    assert(sNx.players.p1.field.spirits.some((x) => x.cardId === CB13_038), "CB13-038-e1: ザフトのネクサス破壊でも召喚")

    // 対象外系統では発火しない
    const sNo = makeGame(true)
    const other = putOnField(sNo, "p1", VANILLA, 1)
    sNo.players.p1.hand.push(CB13_038)
    destroySpirit(sNo, "p1", other.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
    assert(sNo.pendingChoice === null && sNo.players.p1.field.spirits.length === 0, "CB13-038-e1: 対象外系統では発火しない")
}

// 4-b: CB13-038(A) PS装甲7以下・《零転醒》フラッシュ1コスト（Q14176〜Q14179）→ CB13-038(B) 転醒時＆アタック時（Q14180）・PS装甲・アンブロッカブル
{
    const s = makeGame(true)
    const just = putOnField(s, "p1", CB13_038, 2) // Lv2
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, just.instanceId, ["red"], "magic", undefined, undefined, T_COST7_MAGIC)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === just.instanceId), "CB13-038(A) PS装甲7以下: コスト7無効")

    // 相手場：白耐性持ちコスト4（効果無効化＋コスト4なのでデッキ下へ）、コスト4+ブレイヴ3（ブレイヴ無視でコスト4→デッキ下へ）、コスト5（奇数→残る）
    const oppImm4 = putOnField(s, "p2", T_IMMUNE_COST4_SP, 1)
    const oppBr4 = putOnField(s, "p2", T_COST4_SP, 1)
    const br = putOnField(s, "p2", T_BRAVE3, 1)
    attachBrave(s, "p2", oppBr4, br)
    const oppC5 = putOnField(s, "p2", T_COST5_SP, 1)

    // アタック→フラッシュタイミングで《零転醒》
    s.phase = "attack"
    let err = handleAction(s, "p1", { type: "attack", instanceId: just.instanceId })
    assert(err === null, `CB13-038 attack 失敗: ${err ?? ""}`)
    err = handleAction(s, "p2", { type: "pass" }) // p1 へフラッシュ優先権
    assert(err === null, `CB13-038 flash pass 失敗: ${err ?? ""}`)
    const resBefore = s.players.p1.reserve
    err = handleAction(s, "p1", { type: "rebirthFlash", instanceId: just.instanceId })
    assert(err === null, `CB13-038 零転醒 失敗: ${err ?? ""}`)
    drainChoices(s)
    assert(just.cardId === CB13_038_B, "CB13-038: 裏面へ転醒した")
    assert(s.players.p1.count === 0, "CB13-038_B: 零転醒はカウントしない（countOnFlip: 0）")
    assert(s.players.p1.reserve === resBefore - 1, "CB13-038: 零転醒の1コスト支払い")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppImm4.instanceId), "CB13-038_B-e1a: 効果発揮無効化により白耐性コスト4もデッキ下へ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBr4.instanceId), "CB13-038_B-e1a: ブレイヴ無視コスト4がデッキ下へ")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppC5.instanceId), "CB13-038_B-e1a: コスト5は残る")

    // CB13-038_B-e3: Lv2なのでブロックされない
    passBothFlash(s)
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: oppC5.instanceId })
    assert(blockErr !== null, "CB13-038_B-e3: Lv2はブロックされない")

    // CB13-038_B-e1b（アタック時）＆ PS装甲（B面）＆ Lv1はブロック可
    const sB = makeGame(false)
    const justB = putOnField(sB, "p1", CB13_038_B, 1) // Lv1
    const oppC6 = putOnField(sB, "p2", T_COST6_SP, 1)
    const oppC5b = putOnField(sB, "p2", T_COST5_SP, 1)
    resolveAction(sB, "p2", null, { type: "destroy", count: 1 }, justB.instanceId, ["red"], "magic", undefined, undefined, T_COST7_MAGIC)
    assert(sB.players.p1.field.spirits.some((x) => x.instanceId === justB.instanceId), "CB13-038_B-e2 PS装甲7以下: コスト7無効")
    sB.phase = "attack"
    err = handleAction(sB, "p1", { type: "attack", instanceId: justB.instanceId })
    assert(err === null, `CB13-038_B attack 失敗: ${err ?? ""}`)
    assert(!sB.players.p2.field.spirits.some((x) => x.instanceId === oppC6.instanceId), "CB13-038_B-e1b: アタック時でコスト6をデッキ下へ")
    passBothFlash(sB)
    err = handleAction(sB, "p2", { type: "block", instanceId: oppC5b.instanceId })
    assert(err === null, `CB13-038_B Lv1はブロック可能: ${err ?? ""}`)

    // カウント1またはLv1では《零転醒》不可
    const sNoR = makeGame(true)
    const justLv1 = putOnField(sNoR, "p1", CB13_038, 1) // Lv1
    sNoR.phase = "attack"
    handleAction(sNoR, "p1", { type: "attack", instanceId: justLv1.instanceId })
    handleAction(sNoR, "p2", { type: "pass" })
    assert(handleAction(sNoR, "p1", { type: "rebirthFlash", instanceId: justLv1.instanceId }) !== null, "CB13-038: Lv1は零転醒不可")
    justLv1.cores = 2
    sNoR.players.p1.count = 1
    assert(handleAction(sNoR, "p1", { type: "rebirthFlash", instanceId: justLv1.instanceId }) !== null, "CB13-038: カウント1は零転醒不可")
}

// =========================================================================
// 5. CB13-039 フリーダムガンダム (A)(B)
// =========================================================================

{
    const s = makeGame(true)
    s.players.p1.hand.push(CB13_039)
    let err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `CB13-039 summon 失敗: ${err ?? ""}`)
    drainChoices(s)
    const free = s.players.p1.field.spirits.find((x) => x.cardId === CB13_039)!
    assert(free !== undefined && free.cores === 3, `CB13-039-e1: 召喚コア1＋ボイドから2個＝3個 (${free?.cores})`)

    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, free.instanceId, ["red"], "magic", undefined, undefined, T_COST7_MAGIC)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === free.instanceId), "CB13-039(A) PS装甲7以下: コスト7無効")

    const oppImm5 = putOnField(s, "p2", T_IMMUNE_COST5_SP, 1)
    const oppBr5 = putOnField(s, "p2", T_COST5_SP, 1)
    const br = putOnField(s, "p2", T_BRAVE3, 1)
    attachBrave(s, "p2", oppBr5, br)
    const oppC4 = putOnField(s, "p2", T_COST4_SP, 1)

    s.phase = "attack"
    err = handleAction(s, "p1", { type: "attack", instanceId: free.instanceId })
    assert(err === null, `CB13-039 attack 失敗: ${err ?? ""}`)
    handleAction(s, "p2", { type: "pass" })
    err = handleAction(s, "p1", { type: "rebirthFlash", instanceId: free.instanceId })
    assert(err === null, `CB13-039 零転醒 失敗: ${err ?? ""}`)
    drainChoices(s)
    assert(free.cardId === CB13_039_B && s.players.p1.count === 0, "CB13-039: 裏面へ転醒しカウント0")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppImm5.instanceId), "CB13-039_B-e1a: 白耐性コスト5がデッキ下へ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppBr5.instanceId), "CB13-039_B-e1a: ブレイヴ無視コスト5がデッキ下へ")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppC4.instanceId), "CB13-039_B-e1a: コスト4は残る")
    passBothFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppC4.instanceId }) !== null, "CB13-039_B-e3: Lv2はブロックされない")

    // B面アタック時＆PS装甲（B面）
    const sB = makeGame(false)
    const freeB = putOnField(sB, "p1", CB13_039_B, 2)
    const oppC5 = putOnField(sB, "p2", T_COST5_SP, 1)
    resolveAction(sB, "p2", null, { type: "destroy", count: 1 }, freeB.instanceId, ["red"], "magic", undefined, undefined, T_COST7_MAGIC)
    assert(sB.players.p1.field.spirits.some((x) => x.instanceId === freeB.instanceId), "CB13-039_B-e2 PS装甲7以下")
    sB.phase = "attack"
    handleAction(sB, "p1", { type: "attack", instanceId: freeB.instanceId })
    assert(!sB.players.p2.field.spirits.some((x) => x.instanceId === oppC5.instanceId), "CB13-039_B-e1b: アタック時でコスト5をデッキ下へ")
    resolveAction(sB, "p2", null, { type: "destroy", count: 1 }, freeB.instanceId, ["red"], "magic", undefined, undefined, T_COST8_MAGIC)
    assert(!sB.players.p1.field.spirits.some((x) => x.instanceId === freeB.instanceId), "CB13-039_B-e2: コスト8は通る")
}

// =========================================================================
// 6. CB13-046 アリオスガンダム (A)(B)
// =========================================================================

// 6-a: 武力介入（相手アタックステップフラッシュ召喚）・アタック時プトレマイオス2にコア+1・アタック時零転醒→回復＋CBコア+1→エンドステップ表に戻す
{
    const sF = makeGame(true)
    sF.turnPlayer = "p2"
    sF.priorityPlayer = "p2"
    sF.phase = "attack"
    const atk = putOnField(sF, "p2", VANILLA, 1)
    putOnField(sF, "p1", T_PTOLEMY, 1) // 青シンボル1
    sF.players.p1.hand.push(CB13_046)
    const resBefore = sF.players.p1.reserve
    let err = handleAction(sF, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `CB13-046 武力介入 attack 失敗: ${err ?? ""}`)
    err = handleAction(sF, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB13-046-e1" } })
    assert(err === null, `CB13-046 武力介入 summon 失敗: ${err ?? ""}`)
    drainChoices(sF)
    assert(sF.players.p1.field.spirits.some((x) => x.cardId === CB13_046), "CB13-046-e1: 武力介入で召喚")
    assert(sF.players.p1.reserve === resBefore - 5, `CB13-046-e1: 5(3)の1軽減=4コスト＋召喚コア1=5 (${resBefore} -> ${sF.players.p1.reserve})`)

    const s = makeGame(true)
    const arios = putOnField(s, "p1", CB13_046, 2) // Lv2
    const ptol = putOnField(s, "p1", T_PTOLEMY, 1)
    const otherNx = putOnField(s, "p1", T_PLAIN_NX, 1)
    s.phase = "attack"
    err = handleAction(s, "p1", { type: "attack", instanceId: arios.instanceId })
    assert(err === null, `CB13-046 attack 失敗: ${err ?? ""}`)
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("転醒") && !o.includes("しない"))) {
            return { option: ch.options.find((o) => o.includes("転醒") && !o.includes("しない"))! }
        }
        if (ch.kind === "target") return { instanceId: arios.instanceId }
        return null
    })
    assert(ptol.cores === 2 && otherNx.cores === 1, "CB13-046-e2: プトレマイオス2にのみコア+1")
    assert(arios.cardId === CB13_046_B && s.players.p1.count === 0, "CB13-046: アタック時零転醒（カウント0）")
    assert(!arios.isRested, "CB13-046_B-e1: 転醒時効果で回復した")
    assert(arios.cores === 3, `CB13-046_B-e1: CBスピリットにコア+1 (${arios.cores})`)

    passBothFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    handleAction(s, "p1", { type: "endTurn" })
    drainChoices(s)
    assert(arios.cardId === CB13_046 && arios.cores === 3, `CB13-046_B-e2 Q14200: 自分のエンドステップで表に戻りコア保持 (${arios.cardId}, ${arios.cores})`)
}

// 6-b: selfBlocks での《零転醒》（CB13-046）＆ B面Lv3アンブロッカブル（本来のコスト6以上）
{
    const s = makeGame(true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const arios = putOnField(s, "p1", CB13_046, 2) // Lv2
    const atk = putOnField(s, "p2", VANILLA, 1)
    let err = handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `CB13-046 selfBlocks attack 失敗: ${err ?? ""}`)
    passBothFlash(s)
    err = handleAction(s, "p1", { type: "block", instanceId: arios.instanceId })
    assert(err === null, `CB13-046 selfBlocks block 失敗: ${err ?? ""}`)
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("転醒") && !o.includes("しない"))) {
            return { option: ch.options.find((o) => o.includes("転醒") && !o.includes("しない"))! }
        }
        if (ch.kind === "target") return { instanceId: arios.instanceId }
        return null
    })
    assert(arios.cardId === CB13_046_B && s.players.p1.count === 0, "CB13-046 selfBlocks: ブロック時に零転醒した")

    const sU = makeGame(false)
    const ariosB = putOnField(sU, "p1", CB13_046_B, 4) // Lv3
    const oppC6 = putOnField(sU, "p2", T_COST6_SP, 1)
    const oppC5 = putOnField(sU, "p2", T_COST5_SP, 1)
    sU.phase = "attack"
    handleAction(sU, "p1", { type: "attack", instanceId: ariosB.instanceId })
    passBothFlash(sU)
    assert(handleAction(sU, "p2", { type: "block", instanceId: oppC6.instanceId }) !== null, "CB13-046_B-e3: Lv3は本来コスト6からブロックされない")
    assert(handleAction(sU, "p2", { type: "block", instanceId: oppC5.instanceId }) === null, "CB13-046_B-e3: 本来コスト5はブロックできる")
}

// =========================================================================
// 7. CB13-047 ケルディムガンダム (A)(B)
// =========================================================================

// 7-a: 武力介入（Q14203）・召喚時破壊（コスト4以下ブレイヴ無視）・アタック時破壊＋零転醒→転醒時コスト5/6/7破壊（ブレイヴ無視）・Lv3ライフバーン・エンドステップ表戻り（Q14204）
{
    const sF = makeGame(true)
    sF.turnPlayer = "p2"
    sF.priorityPlayer = "p2"
    sF.phase = "attack"
    const atk = putOnField(sF, "p2", T_COST5_SP, 1)
    const oppC4Br = putOnField(sF, "p2", T_COST4_SP, 1)
    const br = putOnField(sF, "p2", T_BRAVE3, 1)
    attachBrave(sF, "p2", oppC4Br, br)
    sF.players.p1.hand.push(CB13_047)
    handleAction(sF, "p2", { type: "attack", instanceId: atk.instanceId })
    let err = handleAction(sF, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB13-047-e1" } })
    assert(err === null, `CB13-047 武力介入 失敗: ${err ?? ""}`)
    drainChoices(sF)
    assert(sF.players.p1.field.spirits.some((x) => x.cardId === CB13_047), "CB13-047-e1: 武力介入で召喚")
    assert(!sF.players.p2.field.spirits.some((x) => x.instanceId === oppC4Br.instanceId), "CB13-047-e2a: 召喚時でブレイヴ無視コスト4を破壊")
    assert(sF.players.p2.field.spirits.some((x) => x.instanceId === atk.instanceId), "CB13-047-e2a: コスト5は破壊されない")

    const s = makeGame(true)
    const cher = putOnField(s, "p1", CB13_047, 5) // Lv3（裏も5コアでLv3）
    const oppC4 = putOnField(s, "p2", T_COST4_SP, 1)
    const oppC6Br = putOnField(s, "p2", T_COST6_SP, 1)
    const br6 = putOnField(s, "p2", T_BRAVE3, 1)
    attachBrave(s, "p2", oppC6Br, br6)
    const oppC8 = putOnField(s, "p2", T_COST8_SP, 1)
    const lifeBefore = s.players.p2.life
    s.phase = "attack"
    err = handleAction(s, "p1", { type: "attack", instanceId: cher.instanceId })
    assert(err === null, `CB13-047 attack 失敗: ${err ?? ""}`)
    drainChoices(s, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("転醒") && !o.includes("しない"))) {
            return { option: ch.options.find((o) => o.includes("転醒") && !o.includes("しない"))! }
        }
        return null
    })
    assert(cher.cardId === CB13_047_B && s.players.p1.count === 0, "CB13-047: アタック時零転醒（カウント0）")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppC4.instanceId), "CB13-047-e2b: アタック時でコスト4破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppC6Br.instanceId), "CB13-047_B-e1: 転醒時でブレイヴ無視コスト6破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppC8.instanceId), "CB13-047_B-e1: コスト8は破壊されない")
    assert(s.players.p2.life < lifeBefore, `CB13-047_B-e3: CBスピリット効果破壊で相手ライフ1点減少 (${lifeBefore} -> ${s.players.p2.life})`)

    passBothFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    handleAction(s, "p1", { type: "endTurn" })
    drainChoices(s)
    assert(cher.cardId === CB13_047 && cher.cores === 5, `CB13-047_B-e2 Q14204: 自分のエンドステップで表に戻りコア保持 (${cher.cardId}, ${cher.cores})`)
}

// 7-b: CB13-047_B-e3 の負の境界（非CBスピリット効果破壊・Lv2では発火しない）＆ selfBlocks での零転醒
{
    const s = makeGame(false)
    const cherB = putOnField(s, "p1", CB13_047_B, 5) // Lv3
    const nonCb = putOnField(s, "p1", T_NONCB_DESTROY_SP, 1)
    const cbSp = putOnField(s, "p1", T_CB_DESTROY_SP, 1)
    const opp1 = putOnField(s, "p2", VANILLA, 1)
    const opp2 = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    resolveAction(s, "p1", nonCb, { type: "destroy", count: 1 }, opp1.instanceId, ["red"], "spirit", undefined, undefined, T_NONCB_DESTROY_SP)
    assert(s.players.p2.life === 5, "CB13-047_B-e3: 非CBスピリット効果破壊では発火しない")
    cherB.cores = 2
    resolveAction(s, "p1", cbSp, { type: "destroy", count: 1 }, opp2.instanceId, ["blue"], "spirit", undefined, undefined, T_CB_DESTROY_SP)
    assert(s.players.p2.life === 5, "CB13-047_B-e3: Lv2では発火しない")

    const sBlk = makeGame(true)
    sBlk.turnPlayer = "p2"
    sBlk.priorityPlayer = "p2"
    sBlk.phase = "attack"
    const cherBlk = putOnField(sBlk, "p1", CB13_047, 2)
    const atk = putOnField(sBlk, "p2", VANILLA, 1)
    handleAction(sBlk, "p2", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(sBlk)
    const err = handleAction(sBlk, "p1", { type: "block", instanceId: cherBlk.instanceId })
    assert(err === null, `CB13-047 selfBlocks block 失敗: ${err ?? ""}`)
    drainChoices(sBlk, (st) => {
        const ch = st.pendingChoice!
        if (ch.kind === "option" && ch.options?.some((o) => o.includes("転醒") && !o.includes("しない"))) {
            return { option: ch.options.find((o) => o.includes("転醒") && !o.includes("しない"))! }
        }
        return null
    })
    assert(cherBlk.cardId === CB13_047_B && sBlk.players.p1.count === 0, "CB13-047 selfBlocks: ブロック時に零転醒した")
}

console.log("✅ part2480 すべて通過（CB13 u07 7枚11面＋C13A-10・C13A-11・selfBlocks）")
