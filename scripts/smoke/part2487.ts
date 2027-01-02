// smoke パート2487：CB15 u04 両面カード8枚（16面）と部品（C15A-2・3・4・12・17）の検証
import { act as rawAct, assert, createGame, getCard, putOnField, type GameState, type PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { attachBrave } from "../../server/src/logic/brave"
import { addCount, countOf } from "../../server/src/logic/count"
import { validateRebirthFlash } from "../../server/src/logic/rebirth"
import { fireSummonSequence } from "../../server/src/logic/summon"
import {
    boardResistanceAgainst,
    cantActByTimed,
    cantBlockReason,
    flashTimingBlocked,
    instColors,
    matchesTarget,
    symbolUnitsForInstance,
} from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { summonModesFor } from "../../shared/rules/summonModes"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import type { CardData, GameAction } from "../../server/src/type"

const VANILLA = "BS01-001" // 赤コスト0 バニラ（BP1000・シンボル1）

const TEST_CARDS: CardData[] = [
    {
        cardId: "T2487-NEXUS",
        name: "テストネクサス",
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
        cardId: "T2487-BRAVE",
        name: "テストブレイヴ",
        type: "brave",
        braveKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveCondition: { minCost: 0 },
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-SP-2SYM",
        name: "テスト2シンボル",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 1, bp: 4000 },
            { level: 2, cores: 3, bp: 8000 },
            { level: 3, cores: 5, bp: 12000 },
        ],
        symbol: ["red", "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-SP-IMMUNE",
        name: "テスト耐性低BP",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 500 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2487-SP-IMMUNE-e1",
                kind: "constraint",
                levels: [1],
                constraint: {
                    type: "immuneToEffects",
                    from: "opponent",
                    against: ["spirit", "brave", "magic", "nexus", "burst", "ultimate"],
                },
            },
        ],
    },
    {
        cardId: "T2487-SP-KAMEN-SENKI",
        name: "テスト仮面戦騎",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["仮面", "戦騎"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-SP-KAMEN-ONLY",
        name: "テスト仮面のみ",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-VENT-MAGIC",
        name: "ファイナルベント［テスト］",
        type: "magic",
        colors: ["purple"],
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
                id: "T2487-VENT-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: "T2487-OTHER-MAGIC",
        name: "テスト通常マジック",
        type: "magic",
        colors: ["purple"],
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
                id: "T2487-OTHER-MAGIC-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: "T2487-VENT-SPIRIT",
        name: "ベントドラゴン［テスト］",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-DESTROY-BOTH",
        name: "テスト同時破壊マジック",
        type: "magic",
        colors: ["purple"],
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
                id: "T2487-DESTROY-BOTH-e1",
                kind: "magic",
                timing: "flash",
                action: {
                    type: "simultaneous",
                    actions: [
                        { type: "destroy", all: true, side: "own" },
                        { type: "destroy", all: true },
                    ],
                },
            },
        ],
    },
    {
        cardId: "T2487-DESTROY-SP",
        name: "テスト破壊マジック",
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
                id: "T2487-DESTROY-SP-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1, filter: { maxBp: 1000 } },
            },
        ],
    },
    {
        cardId: "T2487-EXHAUST-SP",
        name: "テスト疲労マジック",
        type: "magic",
        colors: ["green"],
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
                id: "T2487-EXHAUST-SP-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "exhaust", count: 1 },
            },
        ],
    },
    {
        cardId: "T2487-CHANGE-KAMEN",
        name: "テスト仮面チェンジ",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2487-CHANGE-KAMEN-e1",
                kind: "handActivated",
                timing: "flash",
                keyword: "change",
                cost: { pay: 1, reduction: [] },
                action: {
                    type: "change",
                    then: { type: "draw", count: 1 },
                    swap: { filter: { family: "古竜" }, state: "refreshed" },
                },
            },
        ],
    },
    {
        cardId: "T2487-CHANGE-OTHER",
        name: "テスト非仮面チェンジ",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2487-CHANGE-OTHER-e1",
                kind: "handActivated",
                timing: "flash",
                keyword: "change",
                cost: { pay: 1, reduction: [] },
                action: {
                    type: "change",
                    then: { type: "draw", count: 1 },
                    swap: { filter: { family: "古竜" }, state: "refreshed" },
                },
            },
        ],
    },
    {
        cardId: "T2487-ULT",
        name: "テストアルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-EXTREME",
        name: "仮面ライダーW エクストリーム［テスト］",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: ["green"],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-SKULL",
        name: "仮面ライダースカル［テスト］",
        type: "spirit",
        colors: ["purple"],
        cost: 4,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-W-NORMAL",
        name: "仮面ライダーW 単面［テスト］",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-BP7000",
        name: "テストBP7000",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: "T2487-BP8000",
        name: "テストBP8000",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of TEST_CARDS) CARD_DB.set(c.cardId, c)

function act(s: GameState, pid: PlayerId, a: GameAction): string | null {
    return rawAct(s, pid, a)
}

function makeGame(seed: string, interactive = false): GameState {
    const s = createGame(
        seed,
        { p1: "P1", p2: "P2" },
        {
            p1: { [VANILLA]: 40 },
            p2: { [VANILLA]: 40 },
        },
    )
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function passBoth(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice && !s.winner; i += 1) {
        const err = act(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

function drainChoices(s: GameState, opts?: { pickRebirth?: boolean; pickFirst?: boolean }): void {
    for (let guard = 0; guard < 30 && s.pendingChoice !== null; guard += 1) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            if (pc.prompt.includes("転醒") && opts?.pickRebirth === false) {
                const no = pc.options.find((o) => o.includes("しない") || o.includes("裏返さない"))
                if (no !== undefined) {
                    act(s, pc.pid, { type: "resolveChoice", option: no })
                    continue
                }
                if (pc.optional) {
                    act(s, pc.pid, { type: "resolveChoice" })
                    continue
                }
            }
            act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.optional) {
            act(s, pc.pid, { type: "resolveChoice" })
        } else {
            break
        }
    }
}

// ============================================================
console.log("=== 1. CB15-004 仮面ライダー龍騎 / 仮面ライダー龍騎サバイブ（C15A-2 opponentDestroyed） ===")
// ============================================================
{
    // 1a. 相手スピリット破壊で零転醒（C15A-2）・カウント0のまま・裏面の転醒時 e1a で最もBPの低い相手を破壊（Q14394 耐性持ち除外）
    const s = makeGame("cb15-004-flip-spirit")
    const ryuki = putOnField(s, "p1", "CB15-004", 1)
    const oppLow = putOnField(s, "p2", VANILLA, 1) // BP1000
    putOnField(s, "p2", "T2487-SP-IMMUNE", 1) // BP500 耐性あり
    const oppMid = putOnField(s, "p2", "T2487-BP7000", 1) // BP7000
    const oppHigh = putOnField(s, "p2", "T2487-BP8000", 1) // BP8000
    s.phase = "main"
    s.players.p1.hand = ["T2487-DESTROY-SP"]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB15-004: 破壊マジック使用")
    drainChoices(s)
    // oppLow 破壊→零転醒→裏面の e1a で耐性持ち BP500 を飛ばして BP7000(oppMid) を破壊、BP8000 は残る
    assert(ryuki.cardId === "CB15-004_B", `CB15-004: 相手スピリット破壊で零転醒した（実際: ${ryuki.cardId}）`)
    assert(countOf(s, "p1") === 0, "CB15-004_B: 零転醒はカウントしない")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "CB15-004: 1体目が破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppMid.instanceId), "CB15-004_B e1a: 耐性BP500を除き最安BP7000を破壊（Q14394）")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "CB15-004_B e1a: BP8000は残る")
}
{
    // 1b. 同時破壊でも零転醒で場に残る（Q14393）
    const s = makeGame("cb15-004-simul-destroy")
    const ryuki = putOnField(s, "p1", "CB15-004", 1)
    putOnField(s, "p2", VANILLA, 1)
    s.phase = "main"
    s.players.p1.hand = ["T2487-DESTROY-BOTH"]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "CB15-004: 同時破壊マジック使用")
    drainChoices(s)
    assert(ryuki.cardId === "CB15-004_B" && s.players.p1.field.spirits.some((x) => x.instanceId === ryuki.instanceId), "CB15-004: 同時破壊でも零転醒して場に残る（Q14393）")
}
{
    // 1c. カウント1以上では零転醒不可、消滅（コア0）でも零転醒しない
    const s1 = makeGame("cb15-004-count1")
    const ryuki1 = putOnField(s1, "p1", "CB15-004", 1)
    addCount(s1, "p1", 1)
    putOnField(s1, "p2", VANILLA, 1)
    s1.phase = "main"
    s1.players.p1.hand = ["T2487-DESTROY-SP"]
    act(s1, "p1", { type: "castMagic", handIndex: 0 })
    drainChoices(s1)
    assert(ryuki1.cardId === "CB15-004", "CB15-004: カウント1以上では零転醒しない")

    const s2 = makeGame("cb15-004-vanish")
    const ryuki2 = putOnField(s2, "p1", "CB15-004", 1)
    putOnField(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p1", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    drainChoices(s2)
    assert(ryuki2.cardId === "CB15-004", "CB15-004: 消滅では零転醒しない")
}
{
    // 1d. CB15-004(A) e1（相手ネクサス破壊→回復＋相手ネクサス破壊による零転醒）＆ e2（合体中Lv2 シンボル1つ破壊→2ドロー）
    const s = makeGame("cb15-004-e1-e2", true)
    const ryuki = putOnField(s, "p1", "CB15-004", 3) // Lv2
    const br = putOnField(s, "p1", "T2487-BRAVE", 1)
    attachBrave(s, "p1", ryuki, br)
    const nx = putOnField(s, "p2", "T2487-NEXUS", 1)
    const sp1 = putOnField(s, "p2", VANILLA, 1) // シンボル1
    const sp2 = putOnField(s, "p2", "T2487-SP-2SYM", 1) // シンボル2
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: ryuki.instanceId }) === null, "CB15-004: アタック宣言")
    drainChoices(s, { pickRebirth: false }) // 零転醒は見送って e1・e2 を両方確認
    assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === nx.instanceId), "CB15-004 e1: 相手ネクサスを破壊")
    assert(ryuki.isRested === false, "CB15-004 e1: ネクサス破壊の代価で回復")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === sp1.instanceId), "CB15-004 e2: シンボル1つの相手を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === sp2.instanceId), "CB15-004 e2: シンボル2つの相手は破壊しない")
    assert(s.players.p1.hand.length === handBefore + 2, "CB15-004 e2: 破壊で2ドロー")

    // ネクサス破壊単独でも零転醒できる（C15A-2 nexus）
    const sNx = makeGame("cb15-004-nx-rebirth")
    const rNx = putOnField(sNx, "p1", "CB15-004", 1)
    putOnField(sNx, "p2", "T2487-NEXUS", 1)
    resolveAction(sNx, "p1", null, { type: "destroy", nexus: "only", count: 1 })
    drainChoices(sNx)
    assert(rNx.cardId === "CB15-004_B", "CB15-004: 相手ネクサス破壊でも零転醒できる（C15A-2）")
}
{
    // 1e. CB15-004(B) e1b（アタック時最安BP破壊）＆ e2（Lv2-3 仮面＋戦騎がブロックされたら相手ライフ-1）
    const s = makeGame("cb15-004b-e1b-e2")
    const surv = putOnField(s, "p1", "CB15-004_B", 3) // Lv2
    const allyBoth = putOnField(s, "p1", "T2487-SP-KAMEN-SENKI", 1)
    const allyOne = putOnField(s, "p1", "T2487-SP-KAMEN-ONLY", 1)
    const oppBlocker = putOnField(s, "p2", "T2487-BP8000", 1)
    const oppLow = putOnField(s, "p2", VANILLA, 1)
    // まずサバイブ自身のアタックで e1b 確認
    assert(act(s, "p1", { type: "attack", instanceId: surv.instanceId }) === null, "CB15-004_B: アタック宣言")
    drainChoices(s)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "CB15-004_B e1b: アタック時最安BP破壊")
    passBoth(s)
    const lifeBefore1 = s.players.p2.life
    assert(act(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null, "CB15-004_B: ブロック宣言")
    drainChoices(s)
    assert(s.players.p2.life === lifeBefore1 - 1, "CB15-004_B e2: 仮面＋戦騎がブロックされて相手ライフ-1")
    passBoth(s)

    // 仮面のみ（戦騎なし）がブロックされても e2 は発火しない
    const oppBlocker2 = putOnField(s, "p2", "T2487-BP8000", 1)
    const lifeBefore2 = s.players.p2.life
    assert(act(s, "p1", { type: "attack", instanceId: allyOne.instanceId }) === null, "仮面のみアタック")
    passBoth(s)
    assert(act(s, "p2", { type: "block", instanceId: oppBlocker2.instanceId }) === null, "ブロック")
    drainChoices(s)
    assert(s.players.p2.life === lifeBefore2, "CB15-004_B e2 非動作: 仮面のみではライフが減らない")
    passBoth(s)

    // 別の仮面＋戦騎がブロックされたら発火する
    const blk2 = putOnField(s, "p2", "T2487-BP8000", 1)
    const lifeBefore3 = s.players.p2.life
    assert(act(s, "p1", { type: "attack", instanceId: allyBoth.instanceId }) === null, "別仮面＋戦騎アタック")
    passBoth(s)
    assert(act(s, "p2", { type: "block", instanceId: blk2.instanceId }) === null, "ブロック")
    drainChoices(s)
    assert(s.players.p2.life === lifeBefore3 - 1, "CB15-004_B e2: 他の仮面＋戦騎スピリットでも発火")
}

// ============================================================
console.log("=== 2. CB15-019 仮面ライダーナイト / 仮面ライダーナイトサバイブ（C15A-3・C15A-12） ===")
// ============================================================
{
    // 2a. e1a/e1b（シンボルと軽減は赤扱い・色は紫1色のまま Q14410）＆ e2（召喚時2ドロー）
    const s = makeGame("cb15-019-e1-e2")
    const knight = putOnField(s, "p1", "CB15-019", 1)
    refreshLevelAsOverrides(s)
    assert(instColors(knight).length === 1 && instColors(knight)[0] === "purple", "CB15-019: 色は紫1色のまま（Q14410）")
    const knightSym = symbolUnitsForInstance(knight)[0] ?? []
    assert(knightSym.includes("red") && knightSym.includes("purple"), "CB15-019 e1b: シンボルは赤としても扱う")
    // 赤シンボル持ちがいると軽減が効く
    const sCost = makeGame("cb15-019-red-red")
    putOnField(sCost, "p1", VANILLA, 1) // 赤1
    assert(effectiveCost(sCost, "p1", getCard("CB15-019")) === 5, "CB15-019 e1a: 軽減シンボルは赤としても扱う（6-1=5）")

    const handBefore = s.players.p1.hand.length
    fireSummonSequence(s, "p1", knight, false)
    assert(s.players.p1.hand.length === handBefore + 2, "CB15-019 e2: 召喚時2ドロー")
}
{
    // 2b. C15A-3（手札「ベント」マジック破棄で零転醒）＋ C15A-12（相手が1体指定、それと自身以外の全スピリット破壊）
    const s = makeGame("cb15-019-rebirth-c15a12", true)
    const knight = putOnField(s, "p1", "CB15-019", 2) // Lv2
    const ownOther = putOnField(s, "p1", VANILLA, 1)
    const oppKeep = putOnField(s, "p2", "T2487-BP7000", 1)
    const oppDie = putOnField(s, "p2", "T2487-BP8000", 1)
    s.players.p1.hand = ["T2487-VENT-MAGIC", "T2487-VENT-SPIRIT"]
    assert(act(s, "p1", { type: "attack", instanceId: knight.instanceId }) === null, "CB15-019: アタック宣言")
    // 零転醒を選ぶ→手札のベントマジック破棄→裏面 e1 で相手(p2)が oppKeep を指定→ownOther と oppDie が破壊
    let oppChose = false
    for (let guard = 0; guard < 20 && s.pendingChoice !== null; guard += 1) {
        const pc = s.pendingChoice
        if (pc.pid === "p2" && pc.kind === "target") {
            oppChose = true
            assert(act(s, "p2", { type: "resolveChoice", instanceId: oppKeep.instanceId }) === null, "C15A-12: 相手が1体指定")
        } else if (pc.kind === "option" && pc.options) {
            act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIndices) {
            // ベントマジック（index 0）のみ候補のはず（ベントスピリットは候補外）
            assert(pc.cardIndices.length === 1 && pc.cardIndices[0] === 0, "C15A-3: ベントを含むマジックのみ候補")
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else {
            break
        }
    }
    assert(oppChose, "C15A-12: 相手に対象選択が出た")
    assert(knight.cardId === "CB15-019_B", "CB15-019: ベントマジック破棄で零転醒")
    assert(s.players.p1.trashCards.includes("T2487-VENT-MAGIC"), "C15A-3: ベントマジックがトラッシュへ")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === knight.instanceId), "C15A-12: 自身は残る")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownOther.instanceId), "C15A-12: 自分の他スピリットは破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppKeep.instanceId), "C15A-12: 相手が指定した1体は残る")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppDie.instanceId), "C15A-12: 相手の他スピリットは破壊")

    // 2c. CB15-019(B) e2（アタック中に「ベント」マジック使用で回復）＆ 非動作（別マジックでは回復しない）
    knight.isRested = true
    s.players.p1.hand = ["T2487-OTHER-MAGIC", "T2487-VENT-MAGIC"]
    s.priorityPlayer = "p1"
    s.isFlashTiming = true
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "通常マジック使用")
    assert(knight.isRested === true, "CB15-019_B e2 非動作: ベント以外では回復しない")
    s.priorityPlayer = "p1"
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ベントマジック使用")
    assert(!knight.isRested, "CB15-019_B e2: アタック中のベントマジック使用で回復")
}
{
    // 2d. C15A-12 Q14411：相手スピリット0体でも自分の他スピリットすべて破壊
    const s = makeGame("cb15-019b-zero-opp")
    const surv = putOnField(s, "p1", "CB15-019_B", 2)
    const ownOther = putOnField(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", surv, { type: "destroyAllExceptOpponentChosenAndSelf" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === surv.instanceId), "Q14411: 自身は残る")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === ownOther.instanceId), "Q14411: 相手0体でも自分の他スピリットを破壊")
}
{
    // 2e. CB15-019(B) e3（Lv2-3 他に自スピリット/アルティメットがいない間、相手効果6種を受けない）
    const s = makeGame("cb15-019b-e3")
    const surv = putOnField(s, "p1", "CB15-019_B", 2) // Lv2
    for (const src of ["spirit", "brave", "magic", "nexus", "burst", "ultimate"] as const) {
        const res = boardResistanceAgainst(
            s,
            "p1",
            surv,
            src === "burst"
                ? { actorPid: "p2", sourceType: "spirit", burst: true, sourceColors: ["red"], op: "destroy", scope: "targeted" }
                : { actorPid: "p2", sourceType: src, sourceColors: ["red"], op: "destroy", scope: "targeted" },
        )
        assert(res !== null, `CB15-019_B e3: 単独時 ${src} 耐性あり`)
    }
    const ult = putOnField(s, "p1", "T2487-ULT", 1)
    assert(boardResistanceAgainst(s, "p1", surv, { actorPid: "p2", sourceType: "magic", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null, "CB15-019_B e3 非動作: 他に自アルティメットがいると耐性なし")
    s.players.p1.field.ultimates = s.players.p1.field.ultimates.filter((x) => x.instanceId !== ult.instanceId)
    surv.cores = 1 // Lv1
    assert(boardResistanceAgainst(s, "p1", surv, { actorPid: "p2", sourceType: "magic", sourceColors: ["red"], op: "destroy", scope: "targeted" }) === null, "CB15-019_B e3 非動作: Lv1では耐性なし")
}
{
    // 2f. CB15-019(A) e3（合体中Lv2-3 アタック時 相手スピリットのコア2個リザーブで回復）
    const s = makeGame("cb15-019-e3")
    const knight = putOnField(s, "p1", "CB15-019", 2) // Lv2
    const br = putOnField(s, "p1", "T2487-BRAVE", 1)
    attachBrave(s, "p1", knight, br)
    const opp = putOnField(s, "p2", "T2487-BP7000", 3)
    assert(act(s, "p1", { type: "attack", instanceId: knight.instanceId }) === null, "CB15-019: アタック宣言")
    drainChoices(s)
    assert(opp.cores === 1 && knight.isRested === false, "CB15-019 e3: 相手コア2個リザーブで回復")
}

// ============================================================
const VANILLA_033B = "BS01-002"
console.log("=== 3. CB15-033 仮面ライダーゼロワン ライジングホッパー / シャイニングホッパー（C15A-4） ===")
// ============================================================
{
    // 3a. e1（召喚時+1コア）＆ e2a/e2b（Lv2 アタック/ブロック時疲労）
    const s = makeGame("cb15-033-e1-e2")
    const z1 = putOnField(s, "p1", "CB15-033", 2)
    fireSummonSequence(s, "p1", z1, false)
    assert(z1.cores === 3, "CB15-033 e1: 召喚時ボイドから+1コア（Lv2到達）")
    const opp = putOnField(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: z1.instanceId }) === null, "CB15-033: アタック宣言")
    assert(opp.isRested === true, "CB15-033 e2a: Lv2アタック時疲労")
    passBoth(s)
    act(s, "p2", { type: "takeLife" })
    // ブロック時 e2b
    const sBlk = makeGame("cb15-033-e2b")
    const zBlk = putOnField(sBlk, "p1", "CB15-033", 3)
    const oppAtk = putOnField(sBlk, "p2", "T2487-BP7000", 1)
    const oppIdle = putOnField(sBlk, "p2", VANILLA, 1)
    sBlk.turnPlayer = "p2"
    sBlk.priorityPlayer = "p2"
    act(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    passBoth(sBlk)
    assert(act(sBlk, "p1", { type: "block", instanceId: zBlk.instanceId }) === null, "CB15-033: ブロック宣言")
    assert(oppIdle.isRested === true, "CB15-033 e2b: Lv2ブロック時疲労")
}
{
    // 3b. C15A-4（自分の「仮面」【チェンジ】効果発揮後に零転醒；非仮面では不可；入れ替えで新しく出た個体には不可 Q14442）
    const s = makeGame("cb15-033-c15a4")
    const z1 = putOnField(s, "p1", "CB15-033", 1)
    s.phase = "main"
    s.isFlashTiming = false
    s.players.p1.hand = ["T2487-CHANGE-OTHER", "T2487-CHANGE-KAMEN"]
    // まず非仮面チェンジ → 零転醒しない
    assert(act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "T2487-CHANGE-OTHER-e1" }) === null, "非仮面チェンジ使用")
    drainChoices(s)
    assert(z1.cardId === "CB15-033", "C15A-4 非動作: 非仮面チェンジでは零転醒しない")
    // 次に仮面チェンジ → 零転醒する
    s.priorityPlayer = "p1"
    const idxKamen = s.players.p1.hand.indexOf("T2487-CHANGE-KAMEN")
    assert(act(s, "p1", { type: "useHandAbility", handIndex: idxKamen, effectId: "T2487-CHANGE-KAMEN-e1" }) === null, "仮面チェンジ使用")
    drainChoices(s)
    assert(z1.cardId === "CB15-033_B", "C15A-4: 自分の仮面チェンジ発揮後に零転醒した")
}
{
    // 3c-0. 転醒時に使っていないターンは、アタック時に疲労状態の相手1体をデッキの下に戻す（回復状態だけなら戻さない）
    for (const rested of [true, false]) {
        const s = makeGame(`cb15-033b-e1b-${rested}`)
        const z = putOnField(s, "p1", "CB15-033_B", 1)
        const foe = putOnField(s, "p2", VANILLA_033B, 1)
        foe.isRested = rested
        assert(act(s, "p1", { type: "attack", instanceId: z.instanceId }) === null, "CB15-033_B: アタック宣言")
        for (let i = 0; i < 10 && s.pendingChoice; i++) {
            const c = s.pendingChoice
            act(s, c.pid, c.options?.length ? { type: "resolveChoice", option: c.options[0]! } : { type: "resolveChoice", instanceId: c.candidates[0]! })
        }
        const gone = !s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId)
        assert(gone === rested, `CB15-033_B e1b: アタック時、${rested ? "疲労状態の相手はデッキの下に戻る" : "回復状態の相手は戻らない"}`)
        if (rested) assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA_033B, "CB15-033_B e1b: デッキの一番下に置かれる")
    }

    // 3c. CB15-033(B) e1a/e1b（ターン1回共有で疲労相手をデッキ下）＆ e2（Lv2-3 アタック時バトル終了時に回復）
    const s = makeGame("cb15-033b-e1-e2")
    const z1 = putOnField(s, "p1", "CB15-033", 3) // Lv2
    const oppR1 = putOnField(s, "p2", VANILLA, 1)
    const oppR2 = putOnField(s, "p2", "T2487-BP7000", 1)
    oppR1.isRested = true
    oppR2.isRested = true
    s.phase = "main"
    s.isFlashTiming = false
    s.players.p1.hand = ["T2487-CHANGE-KAMEN"]
    assert(act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "T2487-CHANGE-KAMEN-e1" }) === null, "チェンジで転醒")
    drainChoices(s)
    assert(z1.cardId === "CB15-033_B", "転醒済み")
    assert(s.players.p2.field.spirits.length === 1, "CB15-033_B e1a: 転醒時で1体デッキ下")
    // 同ターンにアタック → e1b はターン1回共有なので2体目は戻らない、バトル終了時 e2 で回復する
    s.phase = "attack"
    s.isFlashTiming = false
    assert(act(s, "p1", { type: "attack", instanceId: z1.instanceId }) === null, "CB15-033_B: アタック宣言")
    drainChoices(s)
    assert(s.players.p2.field.spirits.length === 1, "CB15-033_B e1b: 転醒時とターン1回共有で2回目は戻らない")
    passBoth(s)
    act(s, "p2", { type: "takeLife" })
    drainChoices(s)
    assert(z1.isRested === false, "CB15-033_B e2: Lv2アタック時バトル終了時に回復")
}

// ============================================================
console.log("=== 4. CB15-034 仮面ライダーW サイクロントリガー / サイクロンジョーカー ===")
// ============================================================
{
    // 4a. e1（召喚時3枚オープン→W/アクセル/スカル1枚＋W転醒カード1枚手札→残り破棄）
    const s = makeGame("cb15-034-e1")
    const ct = putOnField(s, "p1", "CB15-034", 1)
    s.players.p1.deck = ["T2487-SKULL", "CB15-039", VANILLA, VANILLA]
    fireSummonSequence(s, "p1", ct, false)
    drainChoices(s)
    assert(s.players.p1.hand.includes("T2487-SKULL") && s.players.p1.hand.includes("CB15-039"), "CB15-034 e1: スカルとW転醒カードを手札へ")
    assert(s.players.p1.trashCards.includes(VANILLA), "CB15-034 e1: 残りは破棄")
}
{
    // 4b. 零転醒（Lv2限定・相手スピリット疲労時）＆ 裏面 e1a/e1b（コア1個リザーブ）＆ e2（Lv2フラッシュ手札戻し→エクストリーム召喚）
    const sLv1 = makeGame("cb15-034-lv1")
    const ct1 = putOnField(sLv1, "p1", "CB15-034", 1) // Lv1
    putOnField(sLv1, "p2", VANILLA, 1)
    sLv1.phase = "main"
    sLv1.players.p1.hand = ["T2487-EXHAUST-SP"]
    act(sLv1, "p1", { type: "castMagic", handIndex: 0 })
    drainChoices(sLv1)
    assert(ct1.cardId === "CB15-034", "CB15-034: Lv1では零転醒しない")

    const s = makeGame("cb15-034-lv2")
    const ct = putOnField(s, "p1", "CB15-034", 3) // Lv2
    const opp = putOnField(s, "p2", "T2487-BP7000", 3)
    s.phase = "main"
    s.isFlashTiming = false
    s.players.p1.hand = ["T2487-EXHAUST-SP", "T2487-EXTREME"]
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    drainChoices(s)
    assert(ct.cardId === "CB15-034_B", "CB15-034: Lv2相手疲労で零転醒")
    assert(opp.cores === 2, "CB15-034_B e1a: 転醒時コア1個リザーブ")
    // アタック時 e1b
    s.phase = "attack"
    s.isFlashTiming = false
    assert(act(s, "p1", { type: "attack", instanceId: ct.instanceId }) === null, "CB15-034_B: アタック宣言")
    assert(opp.cores === 1, "CB15-034_B e1b: アタック時コア1個リザーブ")
    // フラッシュ e2：自身を手札に戻してエクストリーム召喚
    s.priorityPlayer = "p1"
    assert(act(s, "p1", { type: "activateAbility", instanceId: ct.instanceId, effectId: "CB15-034_B-e2" }) === null, "CB15-034_B e2: フラッシュ発動")
    drainChoices(s)
    assert(s.players.p1.hand.includes("CB15-034"), "CB15-034_B e2: 自身が手札に戻る（表向き）")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "T2487-EXTREME"), "CB15-034_B e2: エクストリームを召喚")
}

// ============================================================
console.log("=== 5. CB15-039 仮面ライダーW ヒートジョーカー / ヒートメタル ===")
// ============================================================
{
    // 5a. e1（アタック時相手疲労→+1コア）→ 相手疲労で零転醒 → 裏面 e1a（BP7000以下破壊→回復、ターン1回共有）＆ e1b（2回目破壊は回復なし）＆ e2a/e2b（合計2以上で1ドロー）
    const s = makeGame("cb15-039-full")
    const hj = putOnField(s, "p1", "CB15-039", 2) // 2コア（+1で3コア＝裏面Lv2）
    const opp1 = putOnField(s, "p2", "T2487-BP7000", 1)
    const opp2 = putOnField(s, "p2", "T2487-BP7000", 1)
    putOnField(s, "p2", "T2487-BP8000", 1) // 破壊不可だが合計2体以上用
    putOnField(s, "p2", "T2487-NEXUS", 1)
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: hj.instanceId }) === null, "CB15-039: アタック宣言")
    drainChoices(s)
    assert(hj.cardId === "CB15-039_B", "CB15-039: e1の疲労で零転醒")
    assert(hj.cores === 3, "CB15-039 e1: ボイドから+1コア")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "CB15-039_B e1a: BP7000以下を破壊")
    assert(hj.isRested === false, "CB15-039_B e1a: 破壊して回復")
    passBoth(s)
    act(s, "p2", { type: "takeLife" })
    assert(s.players.p1.hand.length === handBefore + 1, "CB15-039_B e2a: アタック時バトル終了時・合計2以上で1ドロー")

    // 2回目のアタック：e1b で2体目の BP7000 以下を破壊できるが、回復はターン1回共有なので疲労のまま
    assert(act(s, "p1", { type: "attack", instanceId: hj.instanceId }) === null, "CB15-039_B: 2回目アタック")
    drainChoices(s)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "CB15-039_B e1b: 2体目のBP7000以下も破壊できる")
    assert(hj.isRested === true, "CB15-039_B e1b: 回復はターン1回共有なので2回目は回復しない")
    passBoth(s)
    act(s, "p2", { type: "takeLife" })

    // e2b（ブロック時バトル終了時）
    const sBlk = makeGame("cb15-039b-e2b")
    const hm = putOnField(sBlk, "p1", "CB15-039_B", 2) // Lv2
    const oppAtk = putOnField(sBlk, "p2", VANILLA, 1)
    putOnField(sBlk, "p2", "T2487-NEXUS", 1)
    sBlk.turnPlayer = "p2"
    sBlk.priorityPlayer = "p2"
    const hb = sBlk.players.p1.hand.length
    act(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    passBoth(sBlk)
    act(sBlk, "p1", { type: "block", instanceId: hm.instanceId })
    passBoth(sBlk)
    // バトル破壊で相手スピリットは消えるので合計1になりドローしない → もう1体置いた盤面で確認
    assert(sBlk.players.p1.hand.length === hb, "CB15-039_B e2b 非動作: バトル終了時点で合計1ならドローしない")

    const sBlk2 = makeGame("cb15-039b-e2b-ok")
    const hm2 = putOnField(sBlk2, "p1", "CB15-039_B", 2)
    const oppAtk2 = putOnField(sBlk2, "p2", VANILLA, 1)
    putOnField(sBlk2, "p2", "T2487-NEXUS", 1)
    putOnField(sBlk2, "p2", "T2487-NEXUS", 1)
    sBlk2.turnPlayer = "p2"
    sBlk2.priorityPlayer = "p2"
    const hb2 = sBlk2.players.p1.hand.length
    act(sBlk2, "p2", { type: "attack", instanceId: oppAtk2.instanceId })
    passBoth(sBlk2)
    act(sBlk2, "p1", { type: "block", instanceId: hm2.instanceId })
    passBoth(sBlk2)
    assert(sBlk2.players.p1.hand.length === hb2 + 1, "CB15-039_B e2b: ブロック時バトル終了時・合計2以上で1ドロー")
}

// ============================================================
console.log("=== 6. CB15-040 仮面ライダーW ルナジョーカー / ルナトリガー ===")
// ============================================================
{
    // 6a. e1（召喚時+1コア＆相手手札4枚以上なら3枚オープンWすべて手札、同名ターン1回 Q14460）
    const s = makeGame("cb15-040-e1")
    const lj1 = putOnField(s, "p1", "CB15-040", 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    s.players.p1.deck = ["T2487-W-NORMAL", "CB15-039", VANILLA, VANILLA]
    fireSummonSequence(s, "p1", lj1, false)
    drainChoices(s)
    assert(lj1.cores === 2, "CB15-040 e1: +1コア")
    assert(s.players.p1.hand.includes("T2487-W-NORMAL") && s.players.p1.hand.includes("CB15-039"), "CB15-040 e1: Wをすべて手札へ")
    assert(s.players.p1.trashCards.includes(VANILLA), "CB15-040 e1: 残りは破棄")
    // 同ターン2体目（Q14460）
    const lj2 = putOnField(s, "p1", "CB15-040", 1)
    const h2 = s.players.p1.hand.length
    fireSummonSequence(s, "p1", lj2, false)
    drainChoices(s)
    assert(lj2.cores === 1 && s.players.p1.hand.length === h2, "CB15-040 e1: 同名ターン1回で2体目は発揮しない（Q14460）")
}
{
    // 6b. フラッシュ零転醒（Lv2・1コスト）→ 裏面 e1（Lv1/Lv2相手アタック/ブロック不可、Lv3は可）＆ e2（相手手札+手元5枚以上で1枚破棄）
    const s = makeGame("cb15-040-rebirth-b")
    const lj = putOnField(s, "p1", "CB15-040", 2) // Lv2
    const helperAtk = putOnField(s, "p1", VANILLA, 1)
    const oppLv1 = putOnField(s, "p2", "T2487-SP-2SYM", 1) // Lv1
    const oppLv2 = putOnField(s, "p2", "T2487-SP-2SYM", 3) // Lv2
    const oppLv3 = putOnField(s, "p2", "T2487-SP-2SYM", 5) // Lv3
    act(s, "p1", { type: "attack", instanceId: helperAtk.instanceId })
    s.priorityPlayer = "p1"
    assert(validateRebirthFlash(s, "p1", lj.instanceId) === null, "CB15-040: Lv2フラッシュ零転醒可")
    const resBefore = s.players.p1.reserve
    assert(act(s, "p1", { type: "rebirthFlash", instanceId: lj.instanceId }) === null, "CB15-040: 1コスト零転醒")
    drainChoices(s)
    assert(lj.cardId === "CB15-040_B", "CB15-040: 零転醒成功")
    assert(s.players.p1.reserve === resBefore - 1, "CB15-040: 1コスト支払った")
    assert(cantActByTimed(s, oppLv1, "attack") && cantBlockReason(s, "p2", oppLv1, "p1", lj) !== null, "CB15-040_B e1: Lv1相手アタック/ブロック不可")
    assert(cantActByTimed(s, oppLv2, "attack") && cantBlockReason(s, "p2", oppLv2, "p1", lj) !== null, "CB15-040_B e1: Lv2相手アタック/ブロック不可")
    assert(!cantActByTimed(s, oppLv3, "attack") && cantBlockReason(s, "p2", oppLv3, "p1", lj) === null, "CB15-040_B e1: Lv3相手はアタック/ブロック可")

    // helper バトルを終わらせてから e2：手札3枚＋手元2枚＝合計5枚で相手手札1枚破棄
    passBoth(s)
    act(s, "p2", { type: "takeLife" })
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.tegamoto = [VANILLA, VANILLA]
    assert(act(s, "p1", { type: "attack", instanceId: lj.instanceId }) === null, "CB15-040_B: アタック宣言")
    passBoth(s)
    act(s, "p2", { type: "takeLife" })
    drainChoices(s)
    assert(s.players.p2.hand.length === 2, "CB15-040_B e2: 手札+手元5枚以上で相手手札1枚破棄")
}

// ============================================================
console.log("=== 7. CB15-042 仮面ライダーアクセル / バイクフォーム（C15A-17 noFlashTiming） ===")
// ============================================================
{
    // 7a. e1（召喚時+2コア・同名ターン1回 Q14466）
    const s = makeGame("cb15-042-e1")
    const acc1 = putOnField(s, "p1", "CB15-042", 1)
    fireSummonSequence(s, "p1", acc1, false)
    assert(acc1.cores === 3, "CB15-042 e1: 召喚時+2コア")
    const acc2 = putOnField(s, "p1", "CB15-042", 1)
    fireSummonSequence(s, "p1", acc2, false)
    assert(acc2.cores === 1, "CB15-042 e1: 同名ターン1回で2体目は発揮しない（Q14466）")
}
{
    // 7b. C15A-17（CB15-042(A) Lv2ブロック時：フラッシュ②を飛ばしてバトル解決 Q14467）
    const s = makeGame("cb15-042-e2-noflash")
    addCount(s, "p1", 1) // 相手疲労による零転醒を抑えて表面(A)のまま検証
    const acc = putOnField(s, "p1", "CB15-042", 3) // Lv2 BP7000
    const oppAtk = putOnField(s, "p2", VANILLA, 1) // BP1000
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = ["T2487-OTHER-MAGIC"]
    assert(act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(s.isFlashTiming === true, "アタック後のフラッシュ①は開く")
    passBoth(s)
    assert(act(s, "p1", { type: "block", instanceId: acc.instanceId }) === null, "CB15-042 Lv2: ブロック宣言")
    // フラッシュ②は開かず即バトル解決して oppAtk が破壊・battle=null
    assert(s.isFlashTiming === false && s.battle === null, "C15A-17 (CB15-042 e2): ブロック後フラッシュ②を飛ばしてバトル解決")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppAtk.instanceId), "C15A-17: BP勝ちで相手破壊")

    // 非動作：Lv1ブロックではフラッシュ②が開く
    const sLv1 = makeGame("cb15-042-lv1-flash")
    addCount(sLv1, "p1", 1)
    const accLv1 = putOnField(sLv1, "p1", "CB15-042", 1) // Lv1
    const oppAtk2 = putOnField(sLv1, "p2", VANILLA, 1)
    sLv1.turnPlayer = "p2"
    sLv1.priorityPlayer = "p2"
    act(sLv1, "p2", { type: "attack", instanceId: oppAtk2.instanceId })
    passBoth(sLv1)
    act(sLv1, "p1", { type: "block", instanceId: accLv1.instanceId })
    assert(sLv1.isFlashTiming === true, "C15A-17 非動作: Lv1ブロックではフラッシュ②が開く")
}
{
    // 7c. C15A-17（CB15-042(B) Lv1-2 相手のアタックステップ：お互いフラッシュタイミング不可）＋ e2a/e2b（相手トラッシュ1枚除外で転醒前に戻す Q14468）
    const s = makeGame("cb15-042b-e1-e2")
    const bike = putOnField(s, "p1", "CB15-042_B", 3) // Lv2
    const oppAtk = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.trashCards = [VANILLA]
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    assert(flashTimingBlocked(s) === true, "C15A-17 (CB15-042_B e1): 相手アタックステップ中は flashTimingBlocked=true")
    assert(act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック宣言")
    assert(s.isFlashTiming === false && s.battle?.flashOneClosed === true, "C15A-17: 相手アタック時のフラッシュ①が即座に閉じる")
    // ブロック宣言 → フラッシュ②も開かず解決 → バトル終了時 e2b で相手トラッシュ1枚除外し転醒前へ戻る
    assert(act(s, "p1", { type: "block", instanceId: bike.instanceId }) === null, "CB15-042_B: ブロック宣言")
    drainChoices(s)
    assert(bike.cardId === "CB15-042" && bike.cores === 3, "CB15-042_B e2b: 相手トラッシュ1枚除外でコア保持のまま転醒前に戻る（Q14468）")
    assert(s.players.p2.excludedCards.includes(VANILLA), "CB15-042_B e2b: 相手トラッシュのカードが除外された")

    // 自分のアタックステップでは flashTimingBlocked=false、アタック時バトル終了時 e2a でも戻せる
    const sOwn = makeGame("cb15-042b-own-attack")
    const bike2 = putOnField(sOwn, "p1", "CB15-042_B", 3)
    sOwn.players.p2.trashCards = [VANILLA]
    assert(flashTimingBlocked(sOwn) === false, "C15A-17 非動作: 自分のアタックステップではフラッシュ可")
    assert(act(sOwn, "p1", { type: "attack", instanceId: bike2.instanceId }) === null, "CB15-042_B: 自分アタック宣言")
    assert(sOwn.isFlashTiming === true, "C15A-17 非動作: 自分のアタックではフラッシュ①が開く")
    passBoth(sOwn)
    act(sOwn, "p2", { type: "takeLife" })
    drainChoices(sOwn)
    assert(bike2.cardId === "CB15-042" && sOwn.players.p2.excludedCards.includes(VANILLA), "CB15-042_B e2a: アタック時バトル終了時でも転醒前に戻る")
}

// ============================================================
console.log("=== 8. CB15-044 仮面ライダーW サイクロンジョーカー / エクストリーム ===")
// ============================================================
{
    // 8a. e1（フラッシュ手札召喚：トラッシュにWがあるときのみ）＆ e2（召喚時+1コア＆相手1体疲労）
    const s = makeGame("cb15-044-e1-e2")
    const helperAtk = putOnField(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: helperAtk.instanceId })
    s.priorityPlayer = "p1"
    s.players.p1.hand = ["CB15-044"]
    assert(summonModesFor(s, "p1", "CB15-044", "hand").length === 0, "CB15-044 e1 非動作: トラッシュにWが無ければフラッシュ召喚不可")
    s.players.p1.trashCards = ["T2487-W-NORMAL"]
    const modes = summonModesFor(s, "p1", "CB15-044", "hand")
    assert(modes.length > 0, "CB15-044 e1: トラッシュにWがあればフラッシュ召喚可")
    const opp = putOnField(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: modes[0]!.mode }) === null, "CB15-044: フラッシュ召喚実行")
    const cj = s.players.p1.field.spirits.find((x) => x.cardId === "CB15-044")!
    assert(cj.cores === 2 && opp.isRested === true, "CB15-044 e2: 召喚時+1コア＆相手1体疲労")
}
{
    // 8b. 零転醒（selfAttacks / selfBlocks 両方）＆ 裏面 e1a/e1b（疲労デッキ下＋相手合計3以上で回復ターン1回共有）＆ e2（Lv2-3 疲労相手がいる間、自身アタックでライフ減少時に相手ライフ-1）
    const sBlk = makeGame("cb15-044-selfBlocks")
    const cjBlk = putOnField(sBlk, "p1", "CB15-044", 1)
    const oppA = putOnField(sBlk, "p2", VANILLA, 1)
    sBlk.turnPlayer = "p2"
    sBlk.priorityPlayer = "p2"
    act(sBlk, "p2", { type: "attack", instanceId: oppA.instanceId })
    passBoth(sBlk)
    assert(act(sBlk, "p1", { type: "block", instanceId: cjBlk.instanceId }) === null, "CB15-044: ブロック宣言")
    drainChoices(sBlk)
    assert(cjBlk.cardId === "CB15-044_B", "CB15-044: selfBlocks で零転醒")

    const sAtk = makeGame("cb15-044-selfAttacks-e1-e2")
    const cj = putOnField(sAtk, "p1", "CB15-044", 3) // 裏面Lv2
    const oppR1 = putOnField(sAtk, "p2", VANILLA, 1)
    const oppR2 = putOnField(sAtk, "p2", "T2487-BP7000", 1)
    putOnField(sAtk, "p2", "T2487-NEXUS", 1)
    putOnField(sAtk, "p2", "T2487-NEXUS", 1)
    oppR1.isRested = true
    oppR2.isRested = true
    const lifeBefore = sAtk.players.p2.life
    assert(act(sAtk, "p1", { type: "attack", instanceId: cj.instanceId }) === null, "CB15-044: アタック宣言")
    drainChoices(sAtk)
    assert(cj.cardId === "CB15-044_B", "CB15-044: selfAttacks で零転醒")
    assert(sAtk.players.p2.field.spirits.length === 1, "CB15-044_B e1a: 疲労相手1体デッキ下")
    assert(cj.isRested === false, "CB15-044_B e1a: 相手スピリット/ネクサス合計3以上で回復")
    passBoth(sAtk)
    assert(act(sAtk, "p2", { type: "takeLife" }) === null, "ライフ受け")
    drainChoices(sAtk)
    assert(sAtk.players.p2.life === lifeBefore - 2, "CB15-044_B e2: 疲労相手がいる間、自身のアタックによるライフ減少で追加-1")

    // 2回目アタック：e1b 発火（残りの疲労相手をデッキ下へ → 回復はターン1回共有なので疲労のまま）
    assert(act(sAtk, "p1", { type: "attack", instanceId: cj.instanceId }) === null, "CB15-044_B: 2回目アタック")
    drainChoices(sAtk)
    assert(sAtk.players.p2.field.spirits.length === 0, "CB15-044_B e1b: アタック時で残り疲労相手をデッキ下")
    assert(cj.isRested === true, "CB15-044_B e1b: 回復はターン1回共有で2回目は回復しない")
    const lifeBefore2 = sAtk.players.p2.life
    passBoth(sAtk)
    act(sAtk, "p2", { type: "takeLife" })
    drainChoices(sAtk)
    assert(sAtk.players.p2.life === lifeBefore2 - 1, "CB15-044_B e2 非動作: 疲労状態の相手スピリットが0体なら追加ライフ減少なし")
}

// ============================================================
console.log("=== 9. ミューテーション検証（5部品の要所） ===")
// ============================================================
{
    // matchesTarget / refreshLevelAsOverrides sanity
    const s = makeGame("cb15-mut")
    const sp = putOnField(s, "p1", "CB15-004_B", 3)
    refreshLevelAsOverrides(s)
    assert(matchesTarget(s, "p1", sp, { familyAll: ["仮面", "戦騎"] }), "CB15-004_B は仮面＋戦騎を持つ")
}

console.log("すべてのチェックに合格しました 🎉（part2487）")
