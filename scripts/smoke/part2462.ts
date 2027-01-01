// smoke パート2462（BS55 u07: 6枚8面＋部品 F55A-9・F55A-10・F55A-17・F55A-19・F55A-20・F55A-21・F55A-22）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    putOnField,
    resolveAction,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { countSymbols } from "../../shared/rules"
import { countOwnColorPairs } from "../../shared/rules/bp"
import { grandwalkerDomainBlockedFor } from "../../shared/rules/grandwalker"
import { attackStepEndBlockedByEffect } from "../../shared/rules/attackStepGate"
import { effectiveCost } from "../../shared/cost"
import { entryActive } from "../../shared/rules/effectStop"
import { boardResistanceAgainst } from "../../shared/rules"
import { fireLifeLostTriggers } from "../../server/src/logic/lifeReducedTriggers"
import type { CardData, GameState } from "../../server/src/type"

const C012 = "BS55-012"
const C012B = "BS55-012_B"
const C027 = "BS55-027"
const C027B = "BS55-027_B"
const C033 = "BS55-033"
const C037 = "BS55-037"
const C038 = "BS55-038"
const C039 = "BS55-039"

const RED_VANILLA = "BS01-002"
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

// ---- テスト用ダミーカード ----
const D_6C_NEX_C3 = "TEST-P2462-6CNEX3"
const D_6C_NEX_C4 = "TEST-P2462-6CNEX4"
const D_5C_NEX_C3 = "TEST-P2462-5CNEX3"
const D_6C_GW = "TEST-P2462-6CGW"
const D_5C_GW = "TEST-P2462-5CGW"
const D_GW_A = "TEST-P2462-GWA"
const D_GW_B = "TEST-P2462-GWB"
const D_GW_C = "TEST-P2462-GWC"
const D_REIJUU = "TEST-P2462-REIJUU"
const D_REIJUU_C4 = "TEST-P2462-REIJUU4"
const D_PURPLE_SP = "TEST-P2462-PSP"
const D_PG_SP = "TEST-P2462-PGSP"
const D_OPP_LEAVE_SP = "TEST-P2462-OLSP"
const D_OPP_ULT = "TEST-P2462-OULT"
const D_OPP_DISCARD_MAGIC = "TEST-P2462-ODISC"
const D_OPP_LIFE_MAGIC = "TEST-P2462-OLIFE"
const D_TRASH_SUMMON_C5 = "TEST-P2462-TSUM5"

const DUMMY_CARDS: CardData[] = [
    {
        cardId: D_6C_NEX_C3,
        name: "テスト6色コスト3ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_6C_NEX_C4,
        name: "テスト6色コスト4ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_5C_NEX_C3,
        name: "テスト5色コスト3ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red", "purple", "green", "white", "yellow"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_6C_GW,
        name: "テスト6色創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 3, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_6C_GW}-dom`,
                kind: "aura",
                ability: "domain",
                levels: [1],
                aura: { type: "bp", target: "ownAll", amount: 1000 },
            },
            {
                id: `${D_6C_GW}-sk`,
                kind: "activated",
                ability: "skill",
                levels: [1],
                timing: "flash",
                oncePerTurn: true,
                action: {
                    type: "pay",
                    cost: {
                        type: "takeGrandwalkerCores",
                        pick: { side: "own" },
                        count: 1,
                        share: "one",
                        to: "void",
                    },
                    then: { type: "draw", count: 1 },
                },
            },
        ] as any,
    },
    {
        cardId: D_5C_GW,
        name: "テスト5色創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["red", "purple", "green", "white", "yellow"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_5C_GW}-dom`,
                kind: "aura",
                ability: "domain",
                levels: [1],
                aura: { type: "bp", target: "ownAll", amount: 1000 },
            },
        ] as any,
    },
    {
        cardId: D_GW_A,
        name: "テスト創界神A",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_GW_B,
        name: "テスト創界神B",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_GW_C,
        name: "テスト創界神C",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit" }], limit: null },
        coreLimit: null,
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_REIJUU,
        name: "テスト霊獣コスト3",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["霊獣"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_REIJUU_C4,
        name: "テスト霊獣コスト4",
        type: "spirit",
        colors: ["green"],
        cost: 4,
        reduction: [],
        family: ["霊獣"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_PURPLE_SP,
        name: "テスト紫単色",
        type: "spirit",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["妖蛇"],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_PG_SP,
        name: "テスト紫緑多色",
        type: "spirit",
        colors: ["purple", "green"],
        cost: 3,
        reduction: [],
        family: ["霊獣"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_OPP_LEAVE_SP,
        name: "テスト離脱時ドロー相手",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_OPP_LEAVE_SP}-leave`,
                kind: "triggered",
                trigger: "onLeaveField",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
            {
                id: `${D_OPP_LEAVE_SP}-des`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: D_OPP_ULT,
        name: "テスト相手アルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_OPP_DISCARD_MAGIC,
        name: "テストハンデスマジック",
        type: "magic",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_OPP_DISCARD_MAGIC}-e1`,
                kind: "magic",
                timing: "main",
                action: { type: "discard", from: "hand", side: "opponent", count: 1 },
            },
        ],
    },
    {
        cardId: D_OPP_LIFE_MAGIC,
        name: "テストライフ減少マジック",
        type: "magic",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_OPP_LIFE_MAGIC}-e1`,
                kind: "magic",
                timing: "main",
                action: { type: "lifeCrush", count: 1, dest: "reserve" },
            },
        ],
    },
    {
        cardId: D_TRASH_SUMMON_C5,
        name: "テストトラッシュC5召喚",
        type: "magic",
        colors: ["purple"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_TRASH_SUMMON_C5}-e1`,
                kind: "magic",
                timing: "main",
                action: {
                    type: "moveCards",
                    from: "trash",
                    dest: "summon",
                    count: 1,
                    pay: "free",
                    pick: { cardType: "spirit", cost: { max: 5 } },
                },
            },
        ],
    },
]

for (const d of DUMMY_CARDS) {
    if (!CARD_DB.has(d.cardId)) CARD_DB.set(d.cardId, d)
}

let seq = 0
function makeBase(interactive = true): GameState {
    const g = createGame(`p2462-${++seq}`, { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    g.interactiveTargets = interactive
    g.turn = 3
    g.phase = "main"
    g.turnPlayer = "p1"
    g.players.p1.deck = Array(20).fill(RED_VANILLA)
    g.players.p2.deck = Array(20).fill(RED_VANILLA)
    g.players.p1.reserve = 10
    g.players.p2.reserve = 10
    g.players.p1.hand = []
    g.players.p2.hand = []
    return g
}

function putGw(g: GameState, pid: "p1" | "p2", cardId: string, cores = 2) {
    const inst = createInstance(cardId, g.turn, cores)
    g.players[pid].field.grandwalkers.push(inst)
    return inst
}

function resolveAll(g: GameState, preferInstanceId?: string, maxSteps = 12) {
    let guard = 0
    while (g.pendingChoice && guard++ < maxSteps) {
        const pc = g.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            const yes = opts.find((o) => !o.includes("しない") && !o.includes("キャンセル") && !o.includes("選ばない")) ?? opts[0]!
            act(g, pc.pid, { type: "resolveChoice", option: yes })
        } else if (pc.kind === "card") {
            const idx = (pc as any).cardIndices?.[0] ?? 0
            act(g, pc.pid, { type: "resolveChoice", cardIndex: idx })
        } else if (pc.kind === "target") {
            const ids = pc.candidates ?? []
            const pick = preferInstanceId && ids.includes(preferInstanceId) ? preferInstanceId : ids[0]!
            act(g, pc.pid, { type: "resolveChoice", instanceId: pick })
        } else {
            break
        }
    }
}

function testBS55_012() {
    // 1. 召喚時：1ドロー＋相手コスト3以下6色ネクサス1つにつき相手コア2個ボイドへ（5色以下・コスト4以上は数えない）
    {
        const g = makeBase(false)
        putOnField(g, "p2", D_6C_NEX_C3, 0) // 数える（1）
        putOnField(g, "p2", D_6C_NEX_C4, 0) // 数えない（コスト4）
        putOnField(g, "p2", D_5C_NEX_C3, 0) // 数えない（5色）
        putGw(g, "p2", D_6C_GW, 2) // 数える（2：創界神コスト2・6色）
        g.players.p2.reserve = 3
        g.players.p2.trashCores = 2
        g.players.p2.soulCore = { zone: "reserve" } // ソウルコアはボイド不可
        const beforeHand = g.players.p1.hand.length
        const beforeTotal = g.players.p2.reserve + g.players.p2.trashCores
        const sp = putOnField(g, "p1", C012, 1)
        const e1 = getCard(C012).effects.find((e) => e.id === "BS55-012-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", sp, e1.action, C012)
        resolveAll(g)
        assert(g.players.p1.hand.length === beforeHand + 1, "BS55-012 召喚時1ドロー")
        const afterTotal = g.players.p2.reserve + g.players.p2.trashCores
        assert(beforeTotal - afterTotal === 4, `BS55-012 相手コスト3以下6色ネクサス2つ→4個ボイド（実際:${beforeTotal - afterTotal}）`)
        assert(g.players.p2.soulCore?.zone === "reserve", "BS55-012 ソウルコアはボイドに置かれない")
    }

    // 2. 裏面 BS55-012_B：転醒時2ドロー＋2個×Nボイド、および6色創界神の【神域】抑止（F55A-10）
    {
        const g = makeBase(false)
        const b = putOnField(g, "p1", C012B, 1)
        const gw6 = putGw(g, "p2", D_6C_GW, 2)
        const gw5 = putGw(g, "p2", D_5C_GW, 2)
        putOnField(g, "p2", D_6C_NEX_C3, 0)
        g.players.p2.reserve = 5
        refreshLevelAsOverrides(g)

        assert(grandwalkerDomainBlockedFor(g, "p2", gw6) === true, "BS55-012_B 6色創界神の【神域】が抑止される")
        assert(grandwalkerDomainBlockedFor(g, "p2", gw5) === false, "BS55-012_B 5色創界神の【神域】は抑止されない")
        const dom6 = getCard(D_6C_GW).effects.find((e) => e.id === `${D_6C_GW}-dom`)!
        const sk6 = getCard(D_6C_GW).effects.find((e) => e.id === `${D_6C_GW}-sk`)!
        assert(!entryActive(g, "p2", gw6, { ...dom6, ability: "domain" } as any, 1, gw6), "BS55-012_B entryActive で6色【神域】が false")
        assert(entryActive(g, "p2", gw6, sk6 as any, 1, gw6), "BS55-012_B 6色創界神の【神技】は止めない")

        const e1 = getCard(C012B).effects.find((e) => e.id === "BS55-012_B-e1")!
        const beforeHand = g.players.p1.hand.length
        const beforeRes = g.players.p2.reserve
        if (e1.kind === "triggered") resolveAction(g, "p1", b, e1.action, C012B)
        resolveAll(g)
        assert(g.players.p1.hand.length === beforeHand + 2, "BS55-012_B 転醒時2ドロー")
        assert(beforeRes - g.players.p2.reserve === 4, `BS55-012_B 転醒時4個ボイド（実際:${beforeRes - g.players.p2.reserve}）`)
    }
}

function testBS55_027() {
    // 1. 召喚時：ボイド1個＋相手コスト3以下6色ネクサス1つにつき相手手札2枚破棄
    {
        const g = makeBase(false)
        putOnField(g, "p2", D_6C_NEX_C3, 0)
        putOnField(g, "p2", D_5C_NEX_C3, 0) // 数えない
        g.players.p2.hand = [RED_VANILLA, RED_VANILLA, RED_VANILLA]
        const sp = putOnField(g, "p1", C027, 1)
        const e1 = getCard(C027).effects.find((e) => e.id === "BS55-027-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", sp, e1.action, C027)
        resolveAll(g)
        assert(sp.cores === 2, `BS55-027 召喚時ボイド+1（実際:${sp.cores}）`)
        assert(g.players.p2.hand.length === 1, `BS55-027 相手手札2枚破棄（残り:${g.players.p2.hand.length}）`)
    }

    // 2. 裏面 BS55-027_B：転醒時（自身ネクサスと霊獣1体に同時コア1個ずつ）＋Lv2 離脱効果抑止（F55A-17）
    {
        const g = makeBase(false)
        const b = putOnField(g, "p1", C027B, 2) // Lv2
        const reijuu = putOnField(g, "p1", D_REIJUU, 1)
        putOnField(g, "p2", D_6C_NEX_C3, 0)
        g.players.p2.hand = [RED_VANILLA, RED_VANILLA]
        refreshLevelAsOverrides(g)

        const e1 = getCard(C027B).effects.find((e) => e.id === "BS55-027_B-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", b, e1.action, C027B)
        resolveAll(g)
        assert(b.cores === 3, `BS55-027_B 転醒時自身にボイド+1（実際:${b.cores}）`)
        assert(reijuu.cores === 2, `BS55-027_B 転醒時霊獣にボイド+1（実際:${reijuu.cores}）`)
        assert(g.players.p2.hand.length === 0, "BS55-027_B 転醒時相手手札2枚破棄")

        // F55A-17: 自分の霊獣スピリットによるバウンスで相手スピリットの onLeaveField が抑止される
        const oppSp = putOnField(g, "p2", D_OPP_LEAVE_SP, 1)
        const beforeOppHand = g.players.p2.hand.length
        resolveAction(g, "p1", reijuu, { type: "return", to: "hand", count: 1 }, oppSp.instanceId, ["green"], "spirit")
        assert(g.players.p2.field.spirits.length === 0, "BS55-027_B バウンスで場から離れた")
        assert(g.players.p2.hand.length === beforeOppHand + 1, `BS55-027_B 離脱時ドローが抑止される（手札増:${g.players.p2.hand.length - beforeOppHand}）`)
    }
}

function testBS55_033() {
    // 1. 召喚時／アタック時：相手スピリット/アルティメット1体疲労→ボイド1個
    {
        const g = makeBase(false)
        const sp = putOnField(g, "p1", C033, 1)
        const oppUlt = putOnField(g, "p2", D_OPP_ULT, 1)
        const e1 = getCard(C033).effects.find((e) => e.id === "BS55-033-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", sp, e1.action, C033)
        resolveAll(g)
        assert(oppUlt.isRested === true, "BS55-033 召喚時：相手アルティメットが疲労")
        assert(sp.cores === 2, `BS55-033 召喚時：疲労成功でボイド+1（実際:${sp.cores}）`)

        oppUlt.isRested = false
        const e2 = getCard(C033).effects.find((e) => e.id === "BS55-033-e2")!
        if (e2.kind === "triggered") resolveAction(g, "p1", sp, e2.action, C033)
        resolveAll(g)
        assert((oppUlt.isRested as boolean) === true, "BS55-033 アタック時：相手アルティメットが疲労")
        assert(sp.cores === 3, `BS55-033 アタック時：疲労成功でボイド+1（実際:${sp.cores}）`)
    }

    // 2. Lv2 アタックステップ開始時：自己疲労→相手創界神3つから残す1つを選び2つ破壊→ボイド+1（F55A-19）
    {
        const g = makeBase(true)
        const sp = putOnField(g, "p1", C033, 2) // Lv2
        const gwA = putGw(g, "p2", D_GW_A, 1)
        const gwB = putGw(g, "p2", D_GW_B, 1)
        putGw(g, "p2", D_GW_C, 1)
        g.phase = "attack"
        const e3 = getCard(C033).effects.find((e) => e.id === "BS55-033-e3")!
        if (e3.kind === "step") resolveAction(g, "p1", sp, e3.action, C033)
        resolveAll(g, gwB.instanceId)
        assert(sp.isRested === true, "BS55-033 自己疲労した")
        assert(g.players.p2.field.grandwalkers.length === 1, `BS55-033 相手創界神が1つだけになった（実際:${g.players.p2.field.grandwalkers.length}）`)
        assert(g.players.p2.field.grandwalkers[0]!.instanceId === gwB.instanceId, "BS55-033 使用者が選んだ創界神Bが残った")
        assert(g.players.p2.field.grandwalkers[0]!.instanceId !== gwA.instanceId, "BS55-033 創界神Aは破壊された")
        assert(sp.cores === 3, `BS55-033 破壊成立でボイド+1（実際:${sp.cores}）`)
    }

    // 3. 相手創界神が1つ以下のときは破壊されずコアも増えない
    {
        const g = makeBase(false)
        const sp = putOnField(g, "p1", C033, 2)
        putGw(g, "p2", D_GW_A, 1)
        g.phase = "attack"
        const e3 = getCard(C033).effects.find((e) => e.id === "BS55-033-e3")!
        if (e3.kind === "step") resolveAction(g, "p1", sp, e3.action, C033)
        resolveAll(g)
        assert(g.players.p2.field.grandwalkers.length === 1, "BS55-033 創界神1つ以下は破壊なし")
        assert(sp.cores === 2, `BS55-033 破壊不成立でコア増加なし（実際:${sp.cores}）`)
    }
}

function testBS55_037() {
    // 1. 召喚時：ボイド2個→手札コスト3/5/7/8霊獣/樹魔を有償召喚（コスト4は不可）
    {
        const g = makeBase(true)
        const sp = putOnField(g, "p1", C037, 1)
        g.players.p1.hand = [D_REIJUU, D_REIJUU_C4]
        const e1 = getCard(C037).effects.find((e) => e.id === "BS55-037-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", sp, e1.action, C037)
        let sawHand = false
        let guard = 0
        while (g.pendingChoice && guard++ < 10) {
            const pc = g.pendingChoice
            if (pc.kind === "card") {
                sawHand = true
                assert(pc.cardIndices?.length === 1 && pc.cardIndices[0] === 0, "BS55-037 コスト3のみ候補（コスト4除外）")
                act(g, pc.pid, { type: "resolveChoice", cardIndex: 0 })
            } else if (pc.kind === "option") {
                const opts = pc.options ?? []
                const yes = opts.find((o) => !o.includes("しない") && !o.includes("キャンセル")) ?? opts[0]!
                act(g, pc.pid, { type: "resolveChoice", option: yes })
            } else if (pc.kind === "target") {
                act(g, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
            } else break
        }
        assert(sawHand, "BS55-037 手札候補が開かれた")
        assert(g.players.p1.field.spirits.some((s) => s.cardId === D_REIJUU), "BS55-037 手札のコスト3霊獣を召喚できた")
    }

    // 2. Lv2 シンボル追加（F55A-20・Q8647）
    {
        const g = makeBase(false)
        const sp = putOnField(g, "p1", C037, 3) // Lv2（緑）
        putOnField(g, "p1", D_PURPLE_SP, 1) // 紫1
        putOnField(g, "p1", D_PG_SP, 1) // 紫緑1
        refreshLevelAsOverrides(g)
        assert(countOwnColorPairs(g, "p1", "purple", "green") === 1, "Q8647 緑1+紫1+紫緑1は1組")
        assert(countSymbols(g.players.p1, ["green"]) >= 2, "BS55-037 緑シンボルが+1される")

        sp.cores = 1
        refreshLevelAsOverrides(g)
        assert(countSymbols(g.players.p1, ["green"]) === 1, "BS55-037 Lv1では緑シンボル追加なし")

        const g2 = makeBase(false)
        putOnField(g2, "p1", D_PG_SP, 1)
        assert(countOwnColorPairs(g2, "p1", "purple", "green") === 0, "多色1体だけなら0組")
    }
}

function testBS55_038() {
    // 1. 手札耐性（Q8648）
    {
        const g = makeBase(false)
        g.players.p1.hand = [C038]
        g.players.p2.hand = [D_OPP_DISCARD_MAGIC]
        g.turnPlayer = "p2"
        g.currentEffectSource = { pid: "p2", type: "magic", colors: ["purple"], cardId: D_OPP_DISCARD_MAGIC }
        resolveAction(g, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, D_OPP_DISCARD_MAGIC)
        delete g.currentEffectSource
        assert(g.players.p1.hand.includes(C038), "BS55-038 手札で相手効果による破棄を受けない")
    }

    // 2. F55A-21: 相手効果によるライフ減少時召喚 → ライフ保護が付く
    {
        const g = makeBase(false)
        g.players.p1.hand = [C038]
        g.players.p1.reserve = 8
        g.players.p1.life = 4
        fireLifeLostTriggers(g, "p1", { lifeReduced: 1, lifeLossCause: { pid: "p2", kind: "effect", sourceType: "magic", sourceInst: null } }, "opponentFirst")
        resolveAll(g)
        assert(g.players.p1.field.spirits.some((s) => s.cardId === C038), "BS55-038 相手効果ライフ減少時に手札から召喚できた")
        const hasLifeGuard = g.timedEffects.some((r) => r.ownerPid === "p1" && r.content.some((c) => c.type === "playerRule" && c.rule.type === "lifeGuard" && c.rule.max === 0))
        assert(hasLifeGuard, "BS55-038 相手効果ライフ減少ならターン中ライフ保護が付く")
    }

    // 3. F55A-21: 相手アタックによるライフ減少時召喚 → ライフ保護は付かない
    {
        const g = makeBase(false)
        g.players.p1.hand = [C038]
        g.players.p1.reserve = 8
        g.players.p1.life = 4
        fireLifeLostTriggers(g, "p1", { lifeReduced: 1, lifeLossCause: { pid: "p2", kind: "attack", sourceType: "spirit" } }, "ownFirst")
        resolveAll(g)
        assert(g.players.p1.field.spirits.some((s) => s.cardId === C038), "BS55-038 アタックライフ減少時にも召喚できた")
        const hasLifeGuard = g.timedEffects.some((r) => r.ownerPid === "p1" && r.content.some((c) => c.type === "playerRule" && c.rule.type === "lifeGuard"))
        assert(!hasLifeGuard, "BS55-038 アタックライフ減少ではライフ保護は付かない")
    }

    // 4. Lv2 自分アタックステップ：自身アタック中に相手のアタックステップ終了効果を止める
    {
        const g = makeBase(false)
        const sp = putOnField(g, "p1", C038, 3) // Lv2
        g.phase = "attack"
        g.turnPlayer = "p1"
        g.battle = { attackerInstanceId: sp.instanceId, attackerPid: "p1", phase: "flash" } as any
        refreshLevelAsOverrides(g)
        assert(attackStepEndBlockedByEffect(g, "p2") === true, "BS55-038 Lv2 自身アタック中は相手のアタックステップ終了を止める")
        sp.cores = 1
        refreshLevelAsOverrides(g)
        assert(attackStepEndBlockedByEffect(g, "p2") === false, "BS55-038 Lv1 では止めない")
    }
}

function testBS55_039() {
    // 1. F55A-22: optionalEffectSummonCost（効果召喚でコスト5として選べるが、通常召喚はコスト8のまま）
    {
        const g = makeBase(true)
        const c39 = getCard(C039)
        assert(effectiveCost(g, "p1", c39) === 8, "BS55-039 通常メインステップ召喚のコストは8のまま")

        const sp37 = putOnField(g, "p1", C037, 1)
        g.players.p1.hand = [C039]
        g.players.p1.reserve = 6
        const e1 = getCard(C037).effects.find((e) => e.id === "BS55-037-e1")!
        if (e1.kind === "triggered") resolveAction(g, "p1", sp37, e1.action, C037)
        let sawHand = false
        let guard = 0
        while (g.pendingChoice && guard++ < 10) {
            const pc = g.pendingChoice
            if (pc.kind === "card") {
                sawHand = true
                act(g, pc.pid, { type: "resolveChoice", cardIndex: 0 })
            } else if (pc.kind === "option") {
                const opts = pc.options ?? []
                const yes = opts.find((o) => !o.includes("しない") && !o.includes("キャンセル")) ?? opts[0]!
                act(g, pc.pid, { type: "resolveChoice", option: yes })
            } else if (pc.kind === "target") {
                act(g, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
            } else break
        }
        assert(sawHand, "BS55-039 BS55-037の手札コスト3/5/7/8召喚候補にコスト5として入った")
        assert(g.players.p1.field.spirits.some((s) => s.cardId === C039), "BS55-039 コスト5として手札から召喚できた")

        // コスト5なら払えるが8では払えないコアの数でも選べて、払う数も5で数える（山神は場の緑シンボルで軽減されるので、差は3のまま）
        for (const [reserve, ok] of [[20, true], [-1, true], [-2, false]] as const) {
            const gT = makeBase(true)
            const t37 = putOnField(gT, "p1", C037, 1)
            gT.players.p1.hand = [C039]
            const full = effectiveCost(gT, "p1", c39)
            const start = reserve > 0 ? reserve : full - 3 + 1 + reserve // 払う数＋維持1 から、場の樹神のコア1個でも払える分を引いた数（ちょうど・1個足りない）
            gT.players.p1.reserve = start
            if (e1.kind === "triggered" && e1.action.type === "sequence") resolveAction(gT, "p1", t37, e1.action.actions[1]!, C037)
            let guard2 = 0
            while (gT.pendingChoice && guard2++ < 10) {
                const pc = gT.pendingChoice
                if (pc.kind === "card") act(gT, pc.pid, { type: "resolveChoice", cardIndex: 0 })
                else if (pc.kind === "option") act(gT, pc.pid, { type: "resolveChoice", option: pc.options?.find((o) => !o.includes("しない")) ?? pc.options![0]! })
                else if (pc.kind === "target") act(gT, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
                else break
            }
            const on = gT.players.p1.field.spirits.some((s) => s.cardId === C039)
            assert(on === ok, `BS55-039 コスト5での支払い（リザーブ${start}個）：${ok ? "召喚できる" : "召喚できない"}`)
        }

        const g2 = makeBase(false)
        g2.players.p1.trashCards = [C039]
        const tm = getCard(D_TRASH_SUMMON_C5).effects[0]!
        if (tm.kind === "magic") resolveAction(g2, "p1", null, tm.action, D_TRASH_SUMMON_C5)
        resolveAll(g2)
        assert(g2.players.p1.field.spirits.some((s) => s.cardId === C039), "BS55-039 トラッシュのコスト5以下召喚でも召喚できた")
    }

    // 2. Lv1-2 自分ターン：霊獣/樹魔は相手スピリット/ネクサスの効果を受けない
    {
        const g = makeBase(false)
        const sp = putOnField(g, "p1", C039, 1)
        const rSp = boardResistanceAgainst(g, "p1", sp, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" })
        const rNx = boardResistanceAgainst(g, "p1", sp, { actorPid: "p2", sourceType: "nexus", sourceColors: ["red"], op: "destroy", scope: "targeted" })
        const rMg = boardResistanceAgainst(g, "p1", sp, { actorPid: "p2", sourceType: "magic", sourceColors: ["red"], op: "destroy", scope: "targeted" })
        assert(rSp !== null && rNx !== null, "BS55-039 自ターンに相手スピリット/ネクサス効果を受けない")
        assert(rMg === null, "BS55-039 相手マジック効果は防がない")
        g.turnPlayer = "p2"
        const rOpp = boardResistanceAgainst(g, "p1", sp, { actorPid: "p2", sourceType: "spirit", sourceColors: ["red"], op: "destroy", scope: "targeted" })
        assert(rOpp === null, "BS55-039 相手ターンは防がない")
    }

    // 3. Lv2 アタック時：2コスト払って自分の霊獣/樹魔1体を回復
    {
        const g = makeBase(false)
        const sp = putOnField(g, "p1", C039, 3) // Lv2
        const ally = putOnField(g, "p1", D_REIJUU, 1)
        ally.isRested = true
        const e3 = getCard(C039).effects.find((e) => e.id === "BS55-039-e3")!
        if (e3.kind === "triggered") resolveAction(g, "p1", sp, e3.action, C039)
        resolveAll(g, ally.instanceId)
        assert((ally.isRested as boolean) === false, "BS55-039 2コスト支払いで自分の霊獣を回復")
    }
}

testBS55_012()
testBS55_027()
testBS55_033()
testBS55_037()
testBS55_038()
testBS55_039()
console.log("✅ part2462 完了")
