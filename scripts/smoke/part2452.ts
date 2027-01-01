// smoke パート2452（BS54 創界石関連10枚＋部品 F54A-1・F54A-2・F54A-6）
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
import { effectiveCost } from "../../shared/cost"
import { activeConstraints, boardResistanceAgainst, countSymbols, effectiveBp } from "../../shared/rules"
import { canBlock } from "../../shared/block"
import { ifCondMet } from "../../server/src/logic/ifCond"
import type { AuraCondition, CardData, Color, EffectAction, EffectDef, GameState } from "../../server/src/type"

const GREEN_STONE = "BS54-TX03" // 凶虎王の大創界石（緑・創界石・3個転醒）
const GREEN_STONE_B = "BS54-TX03_B"
const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

function canAttackNow(state: GameState, pid: "p1" | "p2", inst: ReturnType<typeof createInstance>): boolean {
    return !activeConstraints(state, pid, inst).some((c) => c.type === "cantAttack")
}
function canBlockNow(state: GameState, pid: "p1" | "p2", inst: ReturnType<typeof createInstance>): boolean {
    const cs = activeConstraints(state, pid, inst)
    if (cs.some((c) => c.type === "cantBlock")) return false
    if (inst.isRested && !cs.some((c) => c.type === "canBlockWhileRested")) return false
    return true
}
function hasOppImmunity(state: GameState, pid: "p1" | "p2", inst: ReturnType<typeof createInstance>, sourceType: "spirit" | "ultimate" | "brave" | "nexus" | "magic" | "burst"): boolean {
    const actorPid = pid === "p1" ? "p2" : "p1"
    return boardResistanceAgainst(state, pid, inst, {
        op: "destroy",
        scope: "targeted",
        actorPid,
        sourceType: sourceType === "burst" ? "spirit" : sourceType,
        ...(sourceType === "burst" ? { burst: true as const } : {}),
    }) !== null
}

function makeStone(cardId: string, cores = 0): ReturnType<typeof createInstance> {
    return createInstance(cardId, 0, cores)
}

function makeGame(id: string, interactive = false): GameState {
    const s = createGame(id, { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.interactiveTargets = interactive
    s.phase = "main"
    return s
}

function pickOption(state: GameState, pid: "p1" | "p2", substr: string): void {
    const pc = state.pendingChoice
    assert(pc !== null && pc.kind === "option", `option 選択待ちであるべき (${substr}, 実際=${pc?.kind})`)
    const opts = pc?.options ?? []
    const found = opts.find((o) => o.includes(substr))
    assert(found !== undefined, `選択肢「${substr}」が存在する: ${JSON.stringify(opts)}`)
    act(state, pid, { type: "resolveChoice", option: found! })
}

// ---- 1. 負の型テスト（@ts-expect-error：コンパイラで落ちるべき書き間違い） ----
function _typeErrorChecks(): void {
    // @ts-expect-error F54A-1: ownCreationStones に creationStoneFilter は必須
    const _e1: EffectDef = { id: "T-E1", kind: "symbolAddGrant", levels: [2], target: "ownCreationStones", color: "red" }
    const _e2: EffectDef = {
        id: "T-E2",
        kind: "symbolAddGrant",
        levels: [2],
        target: "self",
        color: "red",
        // @ts-expect-error F54A-1: self 枝に creationStoneFilter は書けない
        creationStoneFilter: { color: "red" },
    }
    const _e3: EffectDef = {
        id: "T-E3",
        kind: "symbolAddGrant",
        levels: [2],
        target: "ownCreationStones",
        creationStoneFilter: { color: "red" },
        color: "red",
        // @ts-expect-error F54A-1: ownCreationStones 枝に filter は書けない
        filter: { color: "red" },
    }
    // @ts-expect-error F54A-2: to:"creationStone" に creationStoneFilter は必須
    const _a1: EffectAction = { type: "placeCores", from: "void", to: "creationStone", count: 1 }
    // @ts-expect-error F54A-2: to:"creationStone" に from:"trash" は書けない（Q1396）
    const _a2: EffectAction = { type: "placeCores", from: "trash", to: "creationStone", creationStoneFilter: { color: "green" }, count: 1 }
    const _a3: EffectAction = {
        type: "placeCores",
        from: "void",
        to: "spirit",
        count: 1,
        // @ts-expect-error F54A-2: spirit 枝に creationStoneFilter は書けない
        creationStoneFilter: { color: "green" },
    }
    // @ts-expect-error F54A-6: ownCreationStone に color は必須
    const _c1: AuraCondition = { ownCreationStone: {} }
    void _e1
    void _e2
    void _e3
    void _a1
    void _a2
    void _a3
    void _c1
}
void _typeErrorChecks

// テスト用の創界石・通常ネクサス・スピリット・ブレイヴを登録
function registerTestStone(cardId: string, name: string, colors: Color[], reduction: Color[], withRebirth = false): void {
    const backId = `${cardId}_B`
    if (withRebirth) {
        CARD_DB.set(backId, {
            cardId: backId,
            name: `${name}・裏`,
            type: "spirit",
            colors,
            cost: 6,
            reduction: [],
            family: ["起幻"],
            levels: [{ level: 1, cores: 1, bp: 5000 }],
            symbol: [colors[0]!],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
            face: "back",
            frontFace: cardId,
            countOnFlip: 1,
        } as unknown as CardData)
    }
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "nexus",
        nexusKind: "creationStone",
        colors,
        cost: 4,
        reduction,
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        unseal: { on: "lifeReduced", side: "both" },
        ...(withRebirth
            ? {
                  face: "front",
                  backFace: backId,
                  rebirth: [
                      {
                          name: "転醒",
                          levels: [1],
                          countMax: 5,
                          when: [{ on: "ownCoresReached", count: 3 }],
                          cores: { type: "allButOneToVoid" },
                          pay: null,
                      },
                  ],
              }
            : {}),
    } as unknown as CardData)
}

registerTestStone("TEST-2452-CS-RED", "テスト赤の大創界石", ["red"], ["red", "blue", "blue"])
registerTestStone("TEST-2452-CS-REDWHITE", "テスト赤白の創界石", ["red", "white"], ["red", "white"])
registerTestStone("TEST-2452-CS-PURPLE", "テスト紫の大創界石", ["purple"], ["purple", "yellow", "yellow"])
registerTestStone("TEST-2452-CS-GREEN", "テスト緑の大創界石", ["green"], ["green", "white", "white"])
registerTestStone("TEST-2452-CS-WHITE", "テスト白の大創界石", ["white"], ["white", "green", "green"])
registerTestStone("TEST-2452-CS-YELLOW1", "テスト黄の大創界石A", ["yellow"], ["yellow", "purple", "purple"], true)
registerTestStone("TEST-2452-CS-YELLOW2", "テスト黄の大創界石B", ["yellow"], ["yellow", "purple", "purple"])
registerTestStone("TEST-2452-CS-BLUE1", "テスト青単色の創界石A", ["blue"], ["blue"], true)
registerTestStone("TEST-2452-CS-BLUE2", "テスト青単色の創界石B", ["blue"], ["blue"])
registerTestStone("TEST-2452-CS-BLUERED", "テスト青赤2色の創界石", ["blue", "red"], ["blue", "red"])

CARD_DB.set("TEST-2452-NORM-NEXUS", {
    cardId: "TEST-2452-NORM-NEXUS",
    name: "テスト通常赤ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 4,
    reduction: ["red", "blue", "blue"],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-GW-RED", {
    cardId: "TEST-2452-GW-RED",
    name: "テスト赤の創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [], limit: null },
    coreLimit: null,
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["god"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-RYUKISHI", {
    cardId: "TEST-2452-RYUKISHI",
    name: "テスト竜騎士スピリット",
    type: "spirit",
    colors: ["purple"],
    cost: 3,
    reduction: [],
    family: ["魔影"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-VOID-BLOCK", {
    cardId: "TEST-2452-VOID-BLOCK",
    name: "テストボイド増加阻害",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "TEST-2452-VOID-BLOCK-e1",
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "noVoidCoreGainByEffect", side: "opponent" },
        },
    ],
} as unknown as CardData)

CARD_DB.set("TEST-2452-VOID-TRIGGER", {
    cardId: "TEST-2452-VOID-TRIGGER",
    name: "テストボイド増加反応",
    type: "spirit",
    colors: ["green"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "TEST-2452-VOID-TRIGGER-e1",
            kind: "fieldEvent",
            event: "coresGainedFromVoid",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
} as unknown as CardData)

CARD_DB.set("TEST-2452-KIGEN-BRAVE", {
    cardId: "TEST-2452-KIGEN-BRAVE",
    name: "テスト起幻ブレイヴ",
    type: "brave",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["起幻", "剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    braveBp: 3000,
    braveCondition: { minCost: 1 },
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-NONKIGEN-BRAVE", {
    cardId: "TEST-2452-NONKIGEN-BRAVE",
    name: "テスト非起幻ブレイヴ",
    type: "brave",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "C",
    limited: false,
    braveBp: 3000,
    braveCondition: { minCost: 1 },
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-COST9", {
    cardId: "TEST-2452-COST9",
    name: "テストコスト9スピリット",
    type: "spirit",
    colors: ["blue"],
    cost: 9,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 10000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-COST10", {
    cardId: "TEST-2452-COST10",
    name: "テストコスト10スピリット",
    type: "spirit",
    colors: ["blue"],
    cost: 10,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 10000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-WBS-DISCARD", {
    cardId: "TEST-2452-WBS-DISCARD",
    name: "WBSテスト破棄役",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["闘神"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "TEST-2452-WBS-DISCARD-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "discard", from: "hand", side: "own", count: 1 },
        },
    ],
} as unknown as CardData)

CARD_DB.set("TEST-2452-ULT", {
    cardId: "TEST-2452-ULT",
    name: "テストアルティメット",
    type: "ultimate",
    colors: ["yellow"],
    cost: 6,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 5000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-LOWBP-A", {
    cardId: "TEST-2452-LOWBP-A",
    name: "テストBP8000A",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
} as unknown as CardData)

CARD_DB.set("TEST-2452-HIGHBP-B", {
    cardId: "TEST-2452-HIGHBP-B",
    name: "テストBP15000B",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 1, bp: 15000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
} as unknown as CardData)

console.log("=== 1. F54A-1＋配置時シンボル追加（BS54-001・011・022・031・043） ===")
{
    const cases: { cardId: string; ownColor: Color; deployExtra: Color; stoneId: string; lv2Cores: number }[] = [
        { cardId: "BS54-001", ownColor: "red", deployExtra: "blue", stoneId: "TEST-2452-CS-RED", lv2Cores: 2 },
        { cardId: "BS54-011", ownColor: "purple", deployExtra: "yellow", stoneId: "TEST-2452-CS-PURPLE", lv2Cores: 3 },
        { cardId: "BS54-022", ownColor: "green", deployExtra: "white", stoneId: "TEST-2452-CS-GREEN", lv2Cores: 3 },
        { cardId: "BS54-031", ownColor: "white", deployExtra: "green", stoneId: "TEST-2452-CS-WHITE", lv2Cores: 2 },
        { cardId: "BS54-043", ownColor: "yellow", deployExtra: "purple", stoneId: "TEST-2452-CS-YELLOW1", lv2Cores: 3 },
    ]
    for (const c of cases) {
        const s = makeGame(`f54a1-${c.cardId}`)
        const sp = putOnField(s, "p1", c.cardId, 1)
        const stone = makeStone(c.stoneId, 0)
        s.players.p1.field.creationStones.push(stone)
        refreshLevelAsOverrides(s)

        // e1（Lv1-2）：「大創界石」ネクサス配置時の軽減に deployExtra シンボルが1つ追加（元1＋追加1＝2軽減→コスト4-2=2）
        const deployCost = effectiveCost(s, "p1", getCard(c.stoneId))
        assert(deployCost === 2, `${c.cardId} e1: 大創界石配置時に${c.deployExtra}シンボル+1でコスト2（実際=${deployCost}）`)
        // 通常シンボル数には deployExtra が増えない
        assert(countSymbols(s.players.p1, [c.deployExtra]) === 0, `${c.cardId} e1: 通常参照では${c.deployExtra}シンボル0`)
        // Lv1 では F54A-1 は働かない（創界石にシンボルなし）
        assert((stone.symbolsAddedContinuous?.length ?? 0) === 0, `${c.cardId} e2: Lv1では創界石にシンボル追加されない`)

        // Lv2 に上げると F54A-1 が発動し、同色創界石に ownColor シンボル+1
        sp.cores = c.lv2Cores
        refreshLevelAsOverrides(s)
        assert(stone.symbolsAddedContinuous?.length === 1 && stone.symbolsAddedContinuous[0] === c.ownColor, `${c.cardId} e2: Lv2で創界石に${c.ownColor}シンボル+1`)
        // シンボル数参照にも合算（自身1＋創界石1＝2）
        assert(countSymbols(s.players.p1, [c.ownColor]) === 2, `${c.cardId} e2: countSymbolsに創界石の追加シンボルが合算`)
    }

    // BS54-001 の詳細境界テスト：通常ネクサス配置時・赤白多色創界石・通常ネクサス/創界神・相手創界石
    const s = makeGame("f54a1-detail")
    const sp = putOnField(s, "p1", "BS54-001", 2)
    const normRed = makeStone("TEST-2452-NORM-NEXUS", 0)
    const gwRed = makeStone("TEST-2452-GW-RED", 0)
    const multiStone = makeStone("TEST-2452-CS-REDWHITE", 0)
    const diffStone = makeStone("TEST-2452-CS-PURPLE", 0)
    const oppStone = makeStone("TEST-2452-CS-RED", 0)
    s.players.p1.field.nexuses.push(normRed)
    s.players.p1.field.grandwalkers.push(gwRed)
    s.players.p1.field.creationStones.push(multiStone, diffStone)
    s.players.p2.field.creationStones.push(oppStone)
    refreshLevelAsOverrides(s)

    // 通常ネクサス配置時には青シンボルが追加されない（赤軽減1のみ、4-1=3）
    assert(effectiveCost(s, "p1", getCard("TEST-2452-NORM-NEXUS")) === 3, "BS54-001 e1: 通常ネクサス配置時には青シンボル追加されない")
    // 多色（赤白）創界石にも赤シンボル+1
    assert(multiStone.symbolsAddedContinuous?.length === 1 && multiStone.symbolsAddedContinuous[0] === "red", "BS54-001 e2: 赤白多色創界石にも赤シンボル+1")
    // 異色創界石・通常ネクサス・創界神・相手創界石には追加されない
    assert((diffStone.symbolsAddedContinuous?.length ?? 0) === 0, "BS54-001 e2: 紫創界石には追加されない")
    assert((normRed.symbolsAddedContinuous?.length ?? 0) === 0, "BS54-001 e2: 通常ネクサスには追加されない")
    assert((gwRed.symbolsAddedContinuous?.length ?? 0) === 0, "BS54-001 e2: 創界神には追加されない")
    assert((oppStone.symbolsAddedContinuous?.length ?? 0) === 0, "BS54-001 e2: 相手創界石には追加されない")
    // 軽減計算にも創界石の追加シンボルが効く（赤スピリット1＋通常赤ネクサス1＋多色創界石1＝赤3）
    assert(countSymbols(s.players.p1, ["red"]) === 3, "BS54-001 e2: 赤シンボル合計3")
    void sp
}

console.log("=== 2. BS54-013 魔石の竜騎士ザクソン（召喚時3枚オープン＋F54A-6 紫創界石がある間） ===")
{
    // e1: デッキ上3枚（紫創界石・同名BS54-013・別名竜騎士）→紫創界石と別名竜騎士は選べ、同名は選べない
    const s1 = makeGame("bs54-013-e1", true)
    s1.players.p1.hand = ["BS54-013"]
    s1.players.p1.reserve = 5
    s1.players.p1.deck = ["TEST-2452-CS-PURPLE", "TEST-2452-RYUKISHI", "BS54-013", RED_VANILLA, RED_VANILLA]
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    pickOption(s1, "p1", "発動")
    assert(s1.pendingChoice?.kind === "card", `BS54-013 e1: 対象2枚でカード選択待ち（実際=${s1.pendingChoice?.kind}）`)
    const revCards = s1.revealedCards?.cardIds ?? []
    const choosable = s1.pendingChoice!.cardIndices ?? []
    const pickIds = choosable.map((i) => revCards[i]!)
    assert(pickIds.includes("TEST-2452-CS-PURPLE"), "BS54-013 e1: 紫の創界石ネクサスが候補に入る")
    assert(pickIds.includes("TEST-2452-RYUKISHI"), "BS54-013 e1: 別名の「竜騎士」スピリットが候補に入る")
    assert(!pickIds.includes("BS54-013"), "BS54-013 e1: 同名の「魔石の竜騎士ザクソン」は候補に入らない")
    const stoneIdx = choosable.find((i) => revCards[i] === "TEST-2452-CS-PURPLE")!
    act(s1, "p1", { type: "resolveChoice", cardIndex: stoneIdx })
    assert(s1.players.p1.hand.includes("TEST-2452-CS-PURPLE"), "BS54-013 e1: 選んだ紫創界石が手札に加わる")
    assert(s1.players.p1.trashCards.includes("BS54-013") && s1.players.p1.trashCards.includes("TEST-2452-RYUKISHI"), "BS54-013 e1: 残った2枚はトラッシュ")

    // e2a/e2b/e2c（F54A-6 AuraCondition）：紫創界石の有無でアタック/ブロック不可・相手効果耐性が切り替わる
    const s2 = makeGame("bs54-013-e2")
    const zakson = putOnField(s2, "p1", "BS54-013", 2)
    refreshLevelAsOverrides(s2)
    assert(canAttackNow(s2, "p1", zakson), "BS54-013 e2: 紫創界石なしならアタックできる")
    assert(canBlockNow(s2, "p1", zakson), "BS54-013 e2: 紫創界石なしならブロックできる")
    assert(!hasOppImmunity(s2, "p1", zakson, "spirit"), "BS54-013 e2: 紫創界石なしなら耐性なし")

    // 紫以外の創界石だけでは動かない
    const redStone = makeStone("TEST-2452-CS-RED", 0)
    s2.players.p1.field.creationStones.push(redStone)
    refreshLevelAsOverrides(s2)
    assert(canAttackNow(s2, "p1", zakson), "BS54-013 e2: 赤創界石だけではアタック不可にならない")
    assert(!hasOppImmunity(s2, "p1", zakson, "magic"), "BS54-013 e2: 赤創界石だけでは耐性なし")

    // 紫の創界石があると Lv2-3 でアタック/ブロック不可＋相手の効果すべてを受けない
    const purpleStone = makeStone("TEST-2452-CS-PURPLE", 0)
    s2.players.p1.field.creationStones.push(purpleStone)
    refreshLevelAsOverrides(s2)
    assert(!canAttackNow(s2, "p1", zakson), "BS54-013 e2a: 紫創界石ありでアタックできない")
    assert(!canBlockNow(s2, "p1", zakson), "BS54-013 e2b: 紫創界石ありでブロックできない")
    for (const src of ["spirit", "ultimate", "brave", "nexus", "magic", "burst"] as const) {
        assert(hasOppImmunity(s2, "p1", zakson, src), `BS54-013 e2c: 紫創界石ありで相手${src}効果を受けない`)
    }
    // Lv1 では発揮しない
    zakson.cores = 1
    refreshLevelAsOverrides(s2)
    assert(canAttackNow(s2, "p1", zakson), "BS54-013 e2: Lv1ではアタックできる")
    assert(!hasOppImmunity(s2, "p1", zakson, "spirit"), "BS54-013 e2: Lv1では耐性なし")

    // F54A-6 IfCond 側の検証（color指定・any両方、有無両方）
    const ctx = { state: s2, owner: "p1" as const, opp: "p2" as const, self: zakson, sourceName: "test", srcColors: [] as Color[] }
    assert(ifCondMet(ctx as unknown as Parameters<typeof ifCondMet>[0], { ownCreationStone: { color: "purple" } }) === true, "F54A-6 IfCond: 紫創界石ありで真")
    assert(ifCondMet(ctx as unknown as Parameters<typeof ifCondMet>[0], { ownCreationStone: { color: "green" } }) === false, "F54A-6 IfCond: 緑創界石なしで偽")
    assert(ifCondMet(ctx as unknown as Parameters<typeof ifCondMet>[0], { ownCreationStone: { color: "any" } }) === true, "F54A-6 IfCond: any で創界石ありなら真")
    s2.players.p1.field.creationStones = []
    assert(ifCondMet(ctx as unknown as Parameters<typeof ifCondMet>[0], { ownCreationStone: { color: "any" } }) === false, "F54A-6 IfCond: 創界石なしで any が偽")
}

console.log("=== 3. BS54-027 守護樹ボタニカイザー（召喚時コア置き＋F54A-2緑創界石＋旋風1＋Lv2ターン1回復） ===")
{
    // e1: 前半を断っても後半「その後」で緑創界石に1個置ける＋ボイド増加阻害(Q1384)・増加誘発なし(Q1385)・3個転醒
    const s1 = makeGame("bs54-027-e1", true)
    putOnField(s1, "p2", "TEST-2452-VOID-BLOCK", 1)
    putOnField(s1, "p1", "TEST-2452-VOID-TRIGGER", 1)
    const gStone = makeStone(GREEN_STONE, 2)
    const rStone = makeStone("TEST-2452-CS-RED", 0)
    s1.players.p1.field.creationStones.push(gStone, rStone)
    s1.players.p1.hand = ["BS54-027"]
    s1.players.p1.reserve = 6
    const handBefore = s1.players.p1.hand.length - 1
    refreshLevelAsOverrides(s1)

    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.pendingChoice?.kind === "option", "BS54-027 e1: 前半の任意確認が出る"); act(s1, "p1", { type: "resolveChoice" })
    pickOption(s1, "p1", "する")
    assert(gStone.cores === 3, `BS54-027 e1: ボイド阻害下でも緑創界石に1個置けて3個（実際=${gStone.cores}）`)
    assert(rStone.cores === 0, "BS54-027 e1: 赤創界石には置かれない")
    assert(s1.players.p1.hand.length === handBefore, "BS54-027 e1: 創界石への配置では coresGainedFromVoid が発火しない（Q1385）")
    pickOption(s1, "p1", "を転醒")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === GREEN_STONE_B), "BS54-027 e1: 転醒して裏面スピリットになる")

    // e1 前半：スピリット2体へ1個ずつ分けて置ける
    const s1b = makeGame("bs54-027-e1-split", true)
    const ally = putOnField(s1b, "p1", RED_VANILLA, 1)
    s1b.players.p1.hand = ["BS54-027"]
    s1b.players.p1.reserve = 6
    act(s1b, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const bota = s1b.players.p1.field.spirits.find((sp) => sp.cardId === "BS54-027")!
    pickOption(s1b, "p1", "する")
    assert(s1b.pendingChoice?.kind === "target", "BS54-027 e1前半: 1個目の置き先選択")
    act(s1b, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    assert(s1b.pendingChoice?.kind === "target", "BS54-027 e1前半: 2個目の置き先選択")
    act(s1b, "p1", { type: "resolveChoice", instanceId: bota.instanceId })
    assert(ally.cores === 2 && bota.cores === 2, "BS54-027 e1前半: 2体のスピリットに1個ずつ分けて置ける")

    // e2（【旋風：1】重疲労）＋ e3（Lv2 ターン1回回復）
    const s2 = makeGame("bs54-027-atk", false)
    s2.turn = 2
    s2.phase = "attack"
    const bota2 = putOnField(s2, "p1", "BS54-027", 3) // Lv2
    const oppUlt = putOnField(s2, "p2", "TEST-2452-ULT", 1)
    act(s2, "p1", { type: "attack", instanceId: bota2.instanceId })
    assert(oppUlt.heavyRested === true, "BS54-027 e2: 【旋風：1】で相手アルティメットを重疲労させる（Q8503）")
    assert(bota2.isRested === false, "BS54-027 e3: Lv2アタック時1回目は回復する")
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    act(s2, "p1", { type: "attack", instanceId: bota2.instanceId })
    assert(bota2.isRested === true, "BS54-027 e3: 同一ターン2回目のアタックでは回復しない")
}

console.log("=== 4. BS54-034 スパイクテールリザード（疲労ブロック＋F54A-6耐性＋Lv2ブロック時コア+1） ===")
{
    const s = makeGame("bs54-034", false)
    s.turn = 2
    s.turnPlayer = "p2"
    s.phase = "attack"
    const lizard = putOnField(s, "p1", "BS54-034", 2) // Lv2
    lizard.isRested = true
    const oppAtk = putOnField(s, "p2", RED_VANILLA, 1)
    refreshLevelAsOverrides(s)

    assert(canBlockNow(s, "p1", lizard), "BS54-034 e1a: 相手アタックステップは疲労状態でもブロックできる")
    lizard.heavyRested = true
    assert(canBlock(s, "p1", lizard, "p2", oppAtk) === null, "BS54-034 e1a(Q596): 重疲労状態でもブロックできる")
    delete lizard.heavyRested
    assert(!hasOppImmunity(s, "p1", lizard, "spirit"), "BS54-034 e1b: 創界石なしなら耐性なし")

    const blueStone = makeStone("TEST-2452-CS-BLUE1", 0)
    s.players.p1.field.creationStones.push(blueStone)
    refreshLevelAsOverrides(s)
    assert(hasOppImmunity(s, "p1", lizard, "spirit"), "BS54-034 e1b: 創界石ありで相手スピリット耐性")
    assert(hasOppImmunity(s, "p1", lizard, "ultimate"), "BS54-034 e1b: 創界石ありで相手アルティメット耐性")
    assert(hasOppImmunity(s, "p1", lizard, "nexus"), "BS54-034 e1b: 創界石ありで相手ネクサス耐性")
    assert(!hasOppImmunity(s, "p1", lizard, "magic"), "BS54-034 e1b: 相手マジックには耐性なし")
    assert(!hasOppImmunity(s, "p1", lizard, "brave"), "BS54-034 e1b: 相手ブレイヴには耐性なし")

    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(!hasOppImmunity(s, "p1", lizard, "spirit"), "BS54-034 e1b: 自分のアタックステップでは耐性なし")

    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    const coresBefore = lizard.cores
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "block", instanceId: lizard.instanceId })
    assert(lizard.cores === coresBefore + 1, `BS54-034 e2: Lv2ブロック時にコア+1（実際=${lizard.cores}）`)
}

console.log("=== 5. BS54-050 堕天使モノクレール（BP-10000破壊＋F54A-2黄創界石2個分け置き＋デッキ下ドロー＋起幻ブレイヴ合体中ブロックされない） ===")
{
    const s1 = makeGame("bs54-050-e1", true)
    const oppLow = putOnField(s1, "p2", "TEST-2452-LOWBP-A", 1)
    const oppHigh = putOnField(s1, "p2", "TEST-2452-HIGHBP-B", 1)
    putOnField(s1, "p2", "TEST-2452-ULT", 1)
    const yStone1 = makeStone("TEST-2452-CS-YELLOW1", 1)
    const yStone2 = makeStone("TEST-2452-CS-YELLOW2", 0)
    s1.players.p1.field.creationStones.push(yStone1, yStone2)
    s1.players.p1.hand = ["BS54-050"]
    s1.players.p1.reserve = 10

    act(s1, "p1", { type: "summon", handIndex: 0, cores: 2 })
    pickOption(s1, "p1", "する")
    assert(s1.pendingChoice?.kind === "target", "BS54-050 e1: BP-10000対象1体目（残り1体は自動選択）")
    act(s1, "p1", { type: "resolveChoice", instanceId: oppLow.instanceId })
    assert(s1.players.p2.field.spirits.includes(oppHigh) && effectiveBp(s1, "p2", oppHigh) === 5000, "BS54-050 e1: BP15000はBP5000で生存")
    assert(s1.players.p2.field.ultimates.length === 1, "BS54-050 e1: アルティメットは対象外")

    pickOption(s1, "p1", "する")
    assert(s1.pendingChoice?.kind === "target", "BS54-050 e1後半: 1個目の創界石選択")
    act(s1, "p1", { type: "resolveChoice", instanceId: yStone1.instanceId })
    assert(s1.pendingChoice?.kind === "target", "BS54-050 e1後半: 2個目の創界石選択")
    act(s1, "p1", { type: "resolveChoice", instanceId: yStone2.instanceId })
    assert(!s1.players.p2.field.spirits.includes(oppLow) && s1.players.p2.trashCards.includes("TEST-2452-LOWBP-A"), "BS54-050 e1: BP8000はBP-10000でBP0になり破壊されてトラッシュへ")
    assert(yStone1.cores === 2 && yStone2.cores === 1, `BS54-050 e1後半: 黄創界石2つに1個ずつ分けて置ける（${yStone1.cores}, ${yStone2.cores}）`)

    const s2 = makeGame("bs54-050-e2", false)
    s2.turn = 2
    s2.phase = "attack"
    s2.players.p1.deck = [RED_VANILLA, RED_VANILLA, "BS54-001"]
    const mono = putOnField(s2, "p1", "BS54-050", 2)
    const kigenBrave = makeStone("TEST-2452-KIGEN-BRAVE", 0)
    mono.braveRefs = [{ slot: "single", instanceId: kigenBrave.instanceId }]
    s2.players.p1.field.combinedBraves.push(kigenBrave)
    const oppBlocker = putOnField(s2, "p2", RED_VANILLA, 1)
    refreshLevelAsOverrides(s2)

    act(s2, "p1", { type: "attack", instanceId: mono.instanceId })
    assert(s2.players.p1.hand.includes("BS54-001"), "BS54-050 e2a: デッキの下から1枚ドローする")
    assert(canBlock(s2, "p2", oppBlocker, "p1", mono) !== null, "BS54-050 e2b: 起幻ブレイヴ合体中はブロックされない")

    const s3 = makeGame("bs54-050-e2-nonkigen", false)
    s3.turn = 2
    s3.phase = "attack"
    const mono3 = putOnField(s3, "p1", "BS54-050", 2)
    const nonKigenBrave = makeStone("TEST-2452-NONKIGEN-BRAVE", 0)
    mono3.braveRefs = [{ slot: "single", instanceId: nonKigenBrave.instanceId }]
    s3.players.p1.field.combinedBraves.push(nonKigenBrave)
    const oppBlocker3 = putOnField(s3, "p2", RED_VANILLA, 1)
    refreshLevelAsOverrides(s3)
    act(s3, "p1", { type: "attack", instanceId: mono3.instanceId })
    assert(canBlock(s3, "p2", oppBlocker3, "p1", mono3) === null, "BS54-050 e2b: 非起幻ブレイヴ合体中ならブロックできる")
}

console.log("=== 6. BS54-060 WBSレスラー クトゥルー・ザ・ベイダー（手札破棄→手元＋F54A-2自身/青1色創界石4個＋コスト9以下無視破壊） ===")
{
    const s1 = makeGame("bs54-060-e1", true)
    s1.players.p1.hand = ["TEST-2452-WBS-DISCARD", "BS54-060"]
    s1.players.p1.reserve = 5
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    pickOption(s1, "p1", "手元")
    assert(s1.players.p1.tegamoto.includes("BS54-060"), "BS54-060 e1: トラッシュのかわりに手元に置かれる")

    const s2 = makeGame("bs54-060-e2-split", true)
    const blueStone = makeStone("TEST-2452-CS-BLUE1", 1)
    const blueRedStone = makeStone("TEST-2452-CS-BLUERED", 0)
    s2.players.p1.field.creationStones.push(blueStone, blueRedStone)
    s2.players.p1.hand = ["BS54-060"]
    s2.players.p1.reserve = 10
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const vader = s2.players.p1.field.spirits.find((sp) => sp.cardId === "BS54-060")!
    assert(s2.pendingChoice?.kind === "target", "BS54-060 e2: 1個目の対象選択")
    const optIds = s2.pendingChoice!.candidates
    assert(optIds.includes(vader.instanceId) && optIds.includes(blueStone.instanceId), "BS54-060 e2: 自身と青1色創界石が候補")
    assert(!optIds.includes(blueRedStone.instanceId), "BS54-060 e2: 青赤2色創界石は候補に入らない")
    act(s2, "p1", { type: "resolveChoice", instanceId: vader.instanceId })
    act(s2, "p1", { type: "resolveChoice", instanceId: vader.instanceId })
    act(s2, "p1", { type: "resolveChoice", instanceId: blueStone.instanceId })
    act(s2, "p1", { type: "resolveChoice", instanceId: blueStone.instanceId })
    assert(vader.cores === 3, `BS54-060 e2: 自身に2個置かれて計3個（実際=${vader.cores}）`)
    assert(blueStone.cores === 3, `BS54-060 e2: 青1色創界石に2個置かれて計3個（実際=${blueStone.cores}）`)
    pickOption(s2, "p1", "しない")

    const s2b = makeGame("bs54-060-e2-blocked", false)
    putOnField(s2b, "p2", "TEST-2452-VOID-BLOCK", 1)
    putOnField(s2b, "p1", "TEST-2452-VOID-TRIGGER", 1)
    const blueStone2 = makeStone("TEST-2452-CS-BLUE2", 0)
    s2b.players.p1.field.creationStones.push(blueStone2)
    s2b.players.p1.hand = ["BS54-060"]
    s2b.players.p1.reserve = 10
    const handBefore2b = s2b.players.p1.hand.length - 1
    refreshLevelAsOverrides(s2b)
    act(s2b, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const vader2b = s2b.players.p1.field.spirits.find((sp) => sp.cardId === "BS54-060")!
    assert(vader2b.cores === 1, "BS54-060 e2(Q1384): ボイド増加阻害下では自身には置かれない")
    assert(blueStone2.cores === 4, `BS54-060 e2(Q1384): ボイド増加阻害下でも青1色創界石に4個置ける（実際=${blueStone2.cores}）`)
    assert(s2b.players.p1.hand.length === handBefore2b, "BS54-060 e2(Q1385): 創界石のみ配置では coresGainedFromVoid 不発")

    const s2c = makeGame("bs54-060-e2-nonmain", false)
    s2c.phase = "attack"
    const vader2c = putOnField(s2c, "p1", "BS54-060", 1)
    const blueStone3 = makeStone("TEST-2452-CS-BLUE2", 0)
    s2c.players.p1.field.creationStones.push(blueStone3)
    const e2Def = getCard("BS54-060").effects.find((e) => e.id === "BS54-060-e2")!
    if (e2Def.kind !== "triggered") throw new Error("BS54-060-e2 is triggered")
    resolveAction(s2c, "p1", vader2c, e2Def.action)
    assert(vader2c.cores === 1 && blueStone3.cores === 0, "BS54-060 e2: メインステップ外ではコアを置かない")

    const s3 = makeGame("bs54-060-e3", false)
    s3.turn = 2
    s3.phase = "attack"
    const vader3 = putOnField(s3, "p1", "BS54-060", 4) // Lv2
    const opp9 = putOnField(s3, "p2", "TEST-2452-COST9", 1)
    const oppBrave = makeStone("TEST-2452-KIGEN-BRAVE", 0)
    opp9.braveRefs = [{ slot: "single", instanceId: oppBrave.instanceId }]
    s3.players.p2.field.combinedBraves.push(oppBrave)
    const opp10 = putOnField(s3, "p2", "TEST-2452-COST10", 1)
    refreshLevelAsOverrides(s3)
    act(s3, "p1", { type: "attack", instanceId: vader3.instanceId })
    assert(!s3.players.p2.field.spirits.includes(opp9), "BS54-060 e3: ブレイヴ込みコスト13のコスト9スピリットを破壊できる")
    assert(s3.players.p2.field.spirits.includes(opp10), "BS54-060 e3: 本来のコスト10スピリットは破壊できない")
}

console.log("part2452: ALL PASSED ✅")
