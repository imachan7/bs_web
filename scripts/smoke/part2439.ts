// smoke パート2439（創界石ネクサス土台＋《解封》＋コア数転醒＋F54A-14＋BS54-TX03／Q1373〜Q1403）
import {
    act,
    assert,
    createGame,
    createInstance,
    draw,
    effectSources,
    getCard,
    giveTimed,
    putOnField,
    resolveAction,
    summary,
    viewFor,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { unsealSummonItems } from "../../server/src/logic/creationStone/unseal"
import { fireOwnLifeLost, fireOpponentLifeLost } from "../../server/src/logic/lifeReducedTriggers"
import { flipCard } from "../../server/src/logic/flip"
import { takeNexusOffField } from "../../server/src/logic/nexusZone"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { nexusKindRules, referencedNexuses } from "../../shared/rules"
import type { CardData, CardDataSource, EffectAction, GameState, RebirthCores, RebirthWhen } from "../../server/src/type"

const STONE = "BS54-TX03" // 凶虎王の大創界石（緑・創界石・voidCoreBySpirit 起幻・3個転醒 allButOneToVoid）
const STONE_B = "BS54-TX03_B" // 凶虎王ジェイ・ガゥル（緑・起幻/殻人/剣獣・onFlip F54A-14 + draw 2・Lv2 onAttack デッキ下＋ターン1回復）
const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

function makeGame(id: string, interactive = false): GameState {
    const s = createGame(id, { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.interactiveTargets = interactive
    s.phase = "main"
    return s
}

// ---- 1. 負の型テスト（@ts-expect-error：コンパイラで落ちるべき書き間違い） ----
function _typeErrorChecks(): void {
    const _normalNexusWithUnseal: CardDataSource = {
        cardId: "TEST-ERR-STONE-1",
        name: "通常ネクサス誤記",
        type: "nexus",
        nexusKind: "normal",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        // @ts-expect-error 通常ネクサスに unseal は書けない
        unseal: { on: "lifeReduced", side: "both" },
    }

    const _gwWithUnseal: CardDataSource = {
        cardId: "TEST-ERR-STONE-2",
        name: "創界神誤記",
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
        // @ts-expect-error 創界神ネクサスに unseal は書けない
        unseal: { on: "lifeReduced", side: "both" },
    }

    const _spiritWithUnseal: CardDataSource = {
        cardId: "TEST-ERR-STONE-3",
        name: "スピリット誤記",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
        // @ts-expect-error スピリットに unseal は書けない
        unseal: { on: "lifeReduced", side: "both" },
    }

    // @ts-expect-error 創界石ネクサスは unseal が必須
    const _stoneMissingUnseal: CardDataSource = {
        cardId: "TEST-ERR-STONE-4",
        name: "解封なし創界石",
        type: "nexus",
        nexusKind: "creationStone",
        face: "front",
        backFace: "TEST-ERR-STONE-4_B",
        rebirth: [{ name: "転醒", levels: [1], countMax: 5, when: [{ on: "ownCoresReached", count: 3 }], cores: { type: "allToVoid" }, pay: null }],
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [],
    }

    // @ts-expect-error 創界石ネクサスに oracle は書けない
    const _stoneWithOracle: CardDataSource = {
        cardId: "TEST-ERR-STONE-5",
        name: "神託持ち創界石",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "lifeReduced", side: "both" },
        oracle: { targets: [], limit: null },
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [],
    }

    // @ts-expect-error ownCoresReached の count は 3 | 4 のみ
    const _badRebirthWhen: RebirthWhen = { on: "ownCoresReached", count: 5 }

    // @ts-expect-error RebirthCores に未定義の種類は書けない
    const _badRebirthCores: RebirthCores = { type: "allToHand" }

    void [_normalNexusWithUnseal, _gwWithUnseal, _spiritWithUnseal, _stoneMissingUnseal, _stoneWithOracle, _badRebirthWhen, _badRebirthCores]
}
void _typeErrorChecks

// ---- テスト用カード登録（5種の UnsealWhen・allToVoid・起幻スピリット・阻害／監視ネクサス） ----
const T_STONE_SUMMON = "TEST-P2439-STONE-SUMMON"
const T_STONE_SUMMON_B = "TEST-P2439-STONE-SUMMON_B"
const T_STONE_NAME = "TEST-P2439-STONE-NAME"
const T_STONE_ATTACK = "TEST-P2439-STONE-ATK"
const T_STONE_DRAW = "TEST-P2439-STONE-DRAW"
const T_STONE_LIFE = "TEST-P2439-STONE-LIFE"
const T_SPIRIT_KIGEN_G = "TEST-P2439-KIGEN-G"
const T_SPIRIT_KIGEN_R = "TEST-P2439-KIGEN-R"
const T_SPIRIT_COST2_FLIP = "TEST-P2439-FLIP2"
const T_SPIRIT_COST2_FLIP_B = "TEST-P2439-FLIP2_B"
const T_SPIRIT_COST3_FLIP = "TEST-P2439-FLIP3"
const T_SPIRIT_COST3_FLIP_B = "TEST-P2439-FLIP3_B"
const T_SPIRIT_RYUKISHI = "TEST-P2439-RYUKISHI"
const T_GW = "TEST-P2439-GW"
const T_NEXUS = "TEST-P2439-NEXUS"
const T_NEXUS_VOID_BLOCK = "TEST-P2439-VOID-BLOCK"
const T_NEXUS_VOID_WATCH = "TEST-P2439-VOID-WATCH"

function register(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

function registerTestCards(): void {
    register({
        cardId: T_STONE_SUMMON,
        name: "テスト召喚創界石",
        type: "nexus",
        nexusKind: "creationStone",
        face: "front",
        backFace: T_STONE_SUMMON_B,
        unseal: { on: "summonOrFlip", filter: { family: "起幻" }, minCost: 3 },
        rebirth: [{ name: "転醒", levels: [1], countMax: 5, when: [{ on: "ownCoresReached", count: 4 }], cores: { type: "allToVoid" }, pay: null }],
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_STONE_SUMMON_B,
        name: "テスト召喚創界石裏",
        type: "spirit",
        face: "back",
        frontFace: T_STONE_SUMMON,
        countOnFlip: 1,
        colors: ["green"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 4000 }],
        symbol: ["green"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_STONE_NAME,
        name: "テスト竜騎士創界石",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "summonOrFlip", filter: { nameIncludes: "竜騎士" }, minCost: 3 },
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_STONE_ATTACK,
        name: "テストアタック創界石",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "attack", filter: { family: "起幻" }, minCost: 3 },
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_STONE_DRAW,
        name: "テストドロー創界石",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "drawBySpirit", family: "起幻" },
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_STONE_LIFE,
        name: "テストライフ創界石",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "lifeReduced", side: "both" },
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: [],
        flash: false,
        rarity: "TX",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_SPIRIT_KIGEN_G,
        name: "テスト緑起幻獣",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻", "剣獣"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_SPIRIT_KIGEN_R,
        name: "テスト赤起幻竜",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["起幻", "古竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_SPIRIT_COST2_FLIP,
        name: "テスト2コスト起幻表",
        type: "spirit",
        face: "front",
        backFace: T_SPIRIT_COST2_FLIP_B,
        rebirth: [{ name: "転醒", levels: [1], countMax: 5, when: [{ on: "selfAttacks", requireOwnBurstSet: false }], cores: { type: "none" }, pay: null }],
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_SPIRIT_COST2_FLIP_B,
        name: "テスト2コスト起幻裏",
        type: "spirit",
        face: "back",
        frontFace: T_SPIRIT_COST2_FLIP,
        countOnFlip: 1,
        colors: ["green"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_SPIRIT_COST3_FLIP,
        name: "テスト3コスト起幻表",
        type: "spirit",
        face: "front",
        backFace: T_SPIRIT_COST3_FLIP_B,
        rebirth: [{ name: "転醒", levels: [1], countMax: 5, when: [{ on: "selfAttacks", requireOwnBurstSet: false }], cores: { type: "none" }, pay: null }],
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_SPIRIT_COST3_FLIP_B,
        name: "テスト3コスト起幻裏",
        type: "spirit",
        face: "back",
        frontFace: T_SPIRIT_COST3_FLIP,
        countOnFlip: 1,
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_SPIRIT_RYUKISHI,
        name: "テスト竜騎士ソーディアス",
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
    })
    register({
        cardId: T_GW,
        name: "テスト創界神",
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
    })
    register({
        cardId: T_NEXUS,
        name: "テスト通常ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    register({
        cardId: T_NEXUS_VOID_BLOCK,
        name: "テストボイド阻害ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["white"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "vb-1", kind: "globalConstraint", levels: [1], constraint: { type: "voidCoreBlockedOutsideCoreStep" } }],
    })
    register({
        cardId: T_NEXUS_VOID_WATCH,
        name: "テストボイド増加監視ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "vw-1", kind: "fieldEvent", event: "coresGainedFromVoid", levels: [1], action: { type: "draw", count: 1 } }],
    })
}

registerTestCards()

function pickOptionMatching(state: GameState, pid: "p1" | "p2", substr: string): void {
    const pc = state.pendingChoice
    assert(pc !== null && pc.kind === "option", `option 選択待ちであるべき (${substr})`)
    const opts = pc?.options ?? []
    const found = opts.find((o) => o.includes(substr))
    assert(found !== undefined, `選択肢「${substr}」が存在する: ${JSON.stringify(opts)}`)
    act(state, pid, { type: "resolveChoice", option: found! })
}

// ---- 2. カード登録・置き場・共通ルール（Q1373〜Q1383, Q1391, Q1395, Q1398, Q1399） ----
console.log("=== 1. 置き場・共通ルール（Q1373〜Q1383, Q1391, Q1395, Q1398, Q1399） ===")
{
    const tx03 = getCard(STONE)
    assert(tx03.type === "nexus" && tx03.nexusKind === "creationStone", "BS54-TX03 は創界石ネクサス")
    assert(tx03.symbol.length === 0, "Q1373: 創界石ネクサスはシンボルを持たない")

    const state = makeGame("p2439-1")
    state.players.p1.reserve = 10
    state.players.p1.hand.push(STONE)
    const handIdx = state.players.p1.hand.length - 1
    act(state, "p1", { type: "setNexus", handIndex: handIdx })

    assert(state.players.p1.field.creationStones.length === 1, "Q1374: field.creationStones に配置される")
    assert(state.players.p1.field.nexuses.length === 0, "Q1374: field.nexuses には入らない")
    assert(state.players.p1.field.grandwalkers.length === 0, "Q1374: field.grandwalkers には入らない")
    assert(viewFor(state, { kind: "player", pid: "p1" }).players.p1.field.creationStones.length === 1, "PlayerView に creationStones が載る")

    const stone = state.players.p1.field.creationStones[0]!
    stone.cores = 2

    // Q1380・Q1382: コア移動不可
    const rules = nexusKindRules(STONE)
    assert(!rules.coresMovable && !rules.takesNexusEffects && rules.coresOnLeave === "void", "Q1376/Q1380/Q1382/Q1395: creationStone の共通ルールが正しい")
    const beforeReserve = state.players.p1.reserve
    act(state, "p1", { type: "moveCore", instanceId: stone.instanceId, direction: "add" })
    assert(stone.cores === 2 && state.players.p1.reserve === beforeReserve, "Q1380: moveCore でも創界石へ置けない")
    act(state, "p1", { type: "moveCore", instanceId: stone.instanceId, direction: "remove" })
    assert(stone.cores === 2 && state.players.p1.reserve === beforeReserve, "Q1382: moveCore でも創界石から動かせない")

    // Q1391: 「ネクサスがあるとき」「ネクサス枚数」には数える
    assert(referencedNexuses(state.players.p1).includes(stone), "Q1391: referencedNexuses に創界石が含まれる")

    // Q1374・Q1376: 通常ネクサス破壊・創界神コア除去の対象にならない
    resolveAction(state, "p2", null, { type: "destroy", nexus: "only", count: 1 })
    assert(state.players.p1.field.creationStones.length === 1, "Q1376: 通常ネクサス破壊で創界石は破壊されない")
    resolveAction(state, "p2", null, { type: "takeGrandwalkerCores", pick: { side: "opponent" }, count: 2, share: "one", to: "void" })
    assert(stone.cores === 2, "Q1374: 創界神コア除去の対象にならない")

    // Q1378: 創界石の効果発生源は effectSources に含まれる
    assert(effectSources(state, "p1").some((inst) => inst.instanceId === stone.instanceId), "Q1378: 創界石が effectSources に含まれる")

    // Q1398・Q1399: 効果発揮不可で創界石の効果は止まるが、共通ルール（コア移動不可）は止まらない
    giveTimed(state, stone, { type: "effectsDisabled" }, "turn", "p2")
    assert(!effectSources(state, "p1").some((inst) => inst.instanceId === stone.instanceId), "Q1399: 効果発揮不可中は創界石の効果が止まる")
    act(state, "p1", { type: "moveCore", instanceId: stone.instanceId, direction: "remove" })
    assert(stone.cores === 2, "Q1398: 効果発揮不可でも共通ルール（コア不可）は止まらない")

    // Q1395: 場を離れるとき上のコアはボイドへ
    const resBeforeLeave = state.players.p1.reserve
    const trashBeforeLeave = state.players.p1.trashCores
    takeNexusOffField(state, "p1", stone.instanceId, () => {})
    assert(state.players.p1.field.creationStones.length === 0, "Q1395: 場から離れた")
    assert(state.players.p1.reserve === resBeforeLeave && state.players.p1.trashCores === trashBeforeLeave, "Q1395: 離脱時コアはリザーブにもトラッシュにも行かずボイドへ")
}

// ---- 3. 《解封》5種＋Q1313/Q1384/Q1385/Q1388/Q1393/Q1394/Q1397/Q1400〜Q1403/Q23208 ----
console.log("=== 2. 《解封》全5種・Q&A各種 ===")
{
    // 2a. summonOrFlip (family + nameIncludes) / Q1388 / Q1393 / Q1394 / Q1313 / Q1400
    const state = makeGame("p2439-2a")
    state.players.p1.reserve = 20
    const stoneA = putOnField(state, "p1", T_STONE_SUMMON, 0)
    const stoneB = putOnField(state, "p1", T_STONE_SUMMON, 0)
    const stoneName = putOnField(state, "p1", T_STONE_NAME, 0)

    // 召喚（コスト3起幻）→ Q1388: 2つの創界石それぞれに1個
    state.players.p1.hand.push(T_SPIRIT_KIGEN_G)
    act(state, "p1", { type: "summon", handIndex: state.players.p1.hand.length - 1 })
    assert(stoneA.cores === 1 && stoneB.cores === 1, "Q1388: 2つの創界石が同時に《解封》し各1個")
    assert(stoneName.cores === 0, "名前不一致の創界石には置かれない")

    // nameIncludes（竜騎士・コスト3）
    state.players.p1.hand.push(T_SPIRIT_RYUKISHI)
    act(state, "p1", { type: "summon", handIndex: state.players.p1.hand.length - 1 })
    assert(stoneName.cores === 1, "nameIncludes 竜騎士で《解封》+1")

    // コスト2は置かれない
    state.players.p1.hand.push(T_SPIRIT_COST2_FLIP)
    act(state, "p1", { type: "summon", handIndex: state.players.p1.hand.length - 1 })
    assert(stoneA.cores === 1, "minCost 未満のコスト2召喚では《解封》しない")

    // Q1394: 2体同時召喚でも創界石1つにつき1個
    const sp1 = createInstance(T_SPIRIT_KIGEN_G, 1, 1)
    const sp2 = createInstance(T_SPIRIT_KIGEN_R, 1, 1)
    const itemsSimul = unsealSummonItems(state, "p1", [sp1, sp2], [])
    assert(itemsSimul.filter((i) => i.selfInstanceId === stoneA.instanceId).length === 1, "Q1394: 2体同時召喚でも1つの創界石につき1個")

    // Q1393: 創界石とスピリットを同時に出した場合は置けない
    const itemsTogether = unsealSummonItems(state, "p1", [sp1], [stoneA.instanceId])
    assert(!itemsTogether.some((i) => i.selfInstanceId === stoneA.instanceId), "Q1393: 創界石と同時召喚では置けない")

    // Q1313・Q1400: 転醒は「裏返る前の面」で判定
    const flip2 = putOnField(state, "p1", T_SPIRIT_COST2_FLIP, 1)
    flipCard(state, "p1", flip2, { kind: "rebirth", name: "転醒" })
    assert(stoneA.cores === 1, "Q1313/Q1400: 表コスト2（裏コスト5）の転醒では《解封》しない")

    const flip3 = putOnField(state, "p1", T_SPIRIT_COST3_FLIP, 1)
    flipCard(state, "p1", flip3, { kind: "rebirth", name: "転醒" })
    assert(stoneA.cores === 2, "Q1313/Q1400: 表コスト3起幻（裏コスト2非起幻）の転醒で《解封》+1")
}
{
    // 2b. attack + Q1384（ボイド増加阻害で止まらない） + Q1385（ボイド増加誘発を起こさない） + Q1399（効果発揮不可で止まる）
    const state = makeGame("p2439-2b")
    state.turn = 2
    state.turnPlayer = "p1"
    state.phase = "attack"
    const stoneAtk = putOnField(state, "p1", T_STONE_ATTACK, 0)
    const spG = putOnField(state, "p1", T_SPIRIT_KIGEN_G, 1)
    const spLow = putOnField(state, "p1", RED_VANILLA, 1)
    putOnField(state, "p2", T_NEXUS_VOID_BLOCK, 0) // Q1384: ボイド増加阻害
    putOnField(state, "p2", T_NEXUS_VOID_WATCH, 0) // Q1385: ボイド増加監視
    const p2HandBefore = state.players.p2.hand.length

    act(state, "p1", { type: "attack", instanceId: spG.instanceId })
    assert(stoneAtk.cores === 1, "attack《解封》+1（Q1384: ボイド増加阻害でも止まらない）")
    assert(state.players.p2.hand.length === p2HandBefore, "Q1385: 《解封》で置いたコアはボイド増加誘発を起こさない")

    // コスト1（非起幻）のアタックでは増えない
    state.battle = null
    act(state, "p1", { type: "attack", instanceId: spLow.instanceId })
    assert(stoneAtk.cores === 1, "条件外のスピリットのアタックでは《解封》しない")

    // Q1399: 効果発揮不可中は《解封》も止まる
    state.battle = null
    spG.isRested = false
    giveTimed(state, stoneAtk, { type: "effectsDisabled" }, "turn", "p2")
    act(state, "p1", { type: "attack", instanceId: spG.instanceId })
    assert(stoneAtk.cores === 1, "Q1399: 効果発揮不可中は《解封》が止まる")
}
{
    // 2c. drawBySpirit + Q1401/Q1402/Q1403
    const state = makeGame("p2439-2c")
    const stoneDraw = putOnField(state, "p1", T_STONE_DRAW, 0)
    const spG = putOnField(state, "p1", T_SPIRIT_KIGEN_G, 1)

    // 場の起幻スピリットの効果で自分がドロー → +1
    resolveAction(state, "p1", spG, { type: "draw", count: 1 })
    assert(stoneDraw.cores === 1, "drawBySpirit: 場の起幻スピリットのドローで《解封》+1")

    // Q1403: 場の起幻スピリットの効果で相手がドロー → +1
    resolveAction(state, "p1", spG, { type: "draw", count: 1, side: "opponent" })
    assert(stoneDraw.cores === 2, "Q1403: 場の起幻スピリットの効果で相手がドローしても《解封》+1")

    // Q1401/Q1402: スピリット以外（ネクサス・マジック）の効果でのドローは満たさない
    const nx = putOnField(state, "p1", T_NEXUS, 0)
    resolveAction(state, "p1", nx, { type: "draw", count: 1 })
    assert(stoneDraw.cores === 2, "Q1402: ネクサス効果のドローでは《解封》しない")
    resolveAction(state, "p1", null, { type: "draw", count: 1 })
    assert(stoneDraw.cores === 2, "Q1402: マジック等の非スピリットドローでは《解封》しない")
    draw(state, "p1", 1, true)
    assert(stoneDraw.cores === 2, "ドローステップのドローでは《解封》しない")
}
{
    // 2d. voidCoreBySpirit (BS54-TX03) + Q1397 + Q1403 + Q23208
    const state = makeGame("p2439-2d")
    const tx03 = putOnField(state, "p1", STONE, 0)
    const spG = putOnField(state, "p1", T_SPIRIT_KIGEN_G, 1)
    const gw = putOnField(state, "p1", T_GW, 0)

    // 場の起幻スピリットがボイドからリザーブにコアを置く → +1
    resolveAction(state, "p1", spG, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(tx03.cores === 1, "voidCoreBySpirit: 場の起幻スピリットのボイド増加で BS54-TX03 に+1")

    // Q1397: 創界神ネクサスにボイドからコアを置いた場合は満たさない
    resolveAction(state, "p1", spG, { type: "placeGrandwalkerCores", pick: { side: "own" }, from: "void", count: 1, share: "one" })
    assert(gw.cores === 1 && tx03.cores === 1, "Q1397: 創界神に置かれたコアでは《解封》しない")

    // Q23208: 1つの効果の中で時間差に2回ボイドからコアが増えても《解封》は1個だけ
    resolveAction(state, "p1", spG, {
        type: "sequence",
        actions: [
            { type: "placeCores", from: "void", to: "reserve", count: 1 },
            { type: "placeCores", from: "void", to: "spirit", count: 1 },
        ],
    })
    assert(tx03.cores === 2, "Q23208: 1つの効果で時間差2回コアが増えても《解封》は1個だけ")

    // Q1403: 場の起幻スピリットの効果で相手のボイドからコアが増えた場合も満たす
    resolveAction(state, "p1", spG, { type: "placeCores", from: "void", to: "reserve", count: 1, side: "opponent" })
    const flipped = state.players.p1.field.spirits.find((s) => s.cardId === STONE_B)
    assert(flipped !== undefined || tx03.cores === 3, "Q1403: 場の起幻スピリットの効果で相手のコアが増えた場合も《解封》する")
}
{
    // 2e. lifeReduced (side: "both") + oracleMode: "ask" vs "auto"
    const state = makeGame("p2439-2e", true)
    state.players.p1.oracleMode = "ask"
    const stoneLife = putOnField(state, "p1", T_STONE_LIFE, 0)
    const lifeCause = { pid: "p2" as const, kind: "effect" as const, sourceType: "magic" as const, sourceInst: null }

    // 自分のライフ減少 → ask で確認が出る → 置かない（decline）
    fireOwnLifeLost(state, "p1", { lifeReduced: 1, lifeLossCause: lifeCause }, { skipBurst: true })
    assert(state.pendingChoice?.kind === "option", "oracleMode=ask で《解封》の確認が出る")
    act(state, "p1", { type: "resolveChoice" })
    assert(stoneLife.cores === 0, "《解封》を見送ると0個のまま")

    // 相手のライフ減少 → ask で確認が出る → 置く（accept）
    fireOpponentLifeLost(state, "p2", { lifeReduced: 1, lifeLossCause: lifeCause })
    assert(state.pendingChoice?.kind === "option", "相手ライフ減少でも lifeReduced(both) が発火する")
    pickOptionMatching(state, "p1", "置く")
    assert(stoneLife.cores === 1, "《解封》を承諾して+1個")

    // oracleMode = "auto" → 確認なしで即座に+1
    state.players.p1.oracleMode = "auto"
    fireOpponentLifeLost(state, "p2", { lifeReduced: 1, lifeLossCause: lifeCause })
    assert(state.pendingChoice === null && stoneLife.cores === 2, "oracleMode=auto で確認なく即+1個")
}

// ---- 4. コア数転醒（allButOneToVoid / allToVoid / 見送り後再トリガー / Q1389 / カウント上限） ----
console.log("=== 3. コア数転醒（allButOneToVoid・allToVoid・見送り再発火・Q1389） ===")
{
    // 3a. BS54-TX03: 3個で見送り → 4個目で再トリガー → 転醒（allButOneToVoid で1個残し・カウント+1）
    const state = makeGame("p2439-3a", true)
    const tx03 = putOnField(state, "p1", STONE, 2)
    const spG = putOnField(state, "p1", T_SPIRIT_KIGEN_G, 1)

    // 2→3個で転醒確認が出る → 見送る
    resolveAction(state, "p1", spG, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(tx03.cores === 3 && state.pendingChoice?.kind === "option", "3個到達で転醒確認が出る")
    pickOptionMatching(state, "p1", "しない")
    assert(state.players.p1.field.creationStones.includes(tx03) && tx03.cores === 3, "転醒を見送ると表のまま3個")

    // 3→4個で再度転醒確認が出る → 実行する
    resolveAction(state, "p1", spG, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(tx03.cores === 4 && state.pendingChoice?.kind === "option", "見送り後さらに1個増えて再トリガーする")
    pickOptionMatching(state, "p1", "転醒")
    // 転醒時効果（F54A-14）の移動0個で完了
    while (state.pendingChoice !== null) {
        if (state.pendingChoice.kind === "option") {
            const opts = state.pendingChoice.options ?? []
            const done = opts.find((o) => o.includes("やめる") || o.includes("終える") || o.includes("動かさない"))
            if (done !== undefined) act(state, "p1", { type: "resolveChoice", option: done })
            else if (state.pendingChoice.optional) act(state, "p1", { type: "resolveChoice" })
            else act(state, "p1", { type: "resolveChoice", option: opts[0]! })
        } else {
            break
        }
    }

    const tx03B = state.players.p1.field.spirits.find((s) => s.cardId === STONE_B)
    assert(tx03B !== undefined, "BS54-TX03 が裏返り BS54-TX03_B がスピリット欄に出た")
    assert(tx03B!.cores === 1, "allButOneToVoid: 4個のうち3個をボイドへ送り1個だけ残った")
    assert(state.players.p1.count === 1, "転醒でカウント+1")
    assert(state.players.p1.field.creationStones.length === 0, "創界石欄から離れた")
}
{
    // 3b. allToVoid（4個到達で全コアをボイドへ）
    const state = makeGame("p2439-3b")
    state.players.p1.reserve = 10
    putOnField(state, "p1", T_STONE_SUMMON, 3)
    state.players.p1.hand.push(T_SPIRIT_KIGEN_G)
    act(state, "p1", { type: "summon", handIndex: state.players.p1.hand.length - 1 })

    const back = state.players.p1.field.spirits.find((s) => s.cardId === T_STONE_SUMMON_B)
    assert(back !== undefined, "allToVoid: 4個到達で転醒した")
    assert(back!.cores === 0, "allToVoid: 全コアがボイドへ送られ0個になった")
    assert(state.players.p1.count === 1, "allToVoid: カウント+1")
}
{
    // 3c. Q1389: 2つの創界石が同じ召喚で必要数に達したとき両方とも転醒できる
    const state = makeGame("p2439-3c")
    state.players.p1.reserve = 10
    putOnField(state, "p1", T_STONE_SUMMON, 3)
    putOnField(state, "p1", T_STONE_SUMMON, 3)
    state.players.p1.hand.push(T_SPIRIT_KIGEN_G)
    act(state, "p1", { type: "summon", handIndex: state.players.p1.hand.length - 1 })

    const backs = state.players.p1.field.spirits.filter((s) => s.cardId === T_STONE_SUMMON_B)
    assert(backs.length === 2, "Q1389: 同じ召喚で必要数に達した2つの創界石が両方とも転醒した")
    assert(state.players.p1.count === 2, "Q1389: 2枚分のカウント+2")
}
{
    // 3d. カウント上限（countMax: 5）を超えていると転醒できない
    const state = makeGame("p2439-3d")
    state.players.p1.count = 6
    const tx03 = putOnField(state, "p1", STONE, 2)
    const spG = putOnField(state, "p1", T_SPIRIT_KIGEN_G, 1)
    resolveAction(state, "p1", spG, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(state.players.p1.field.creationStones.includes(tx03) && tx03.cores === 3, "カウント6のときは countMax:5 の転醒が起きない")
}

// ---- 5. BS54-TX03 表面・裏面効果 ＋ F54A-14（placeCores ownField -> selfOrOwnNexus） ----
console.log("=== 4. BS54-TX03 表・裏効果 ＋ F54A-14 ===")
{
    // 4a. BS54-TX03-e1（緑/白の起幻スピリットアタック時：相手創界神のコア2個をボイドへ）＋ e2（ブロック時）
    const state = makeGame("p2439-4a")
    state.turn = 2
    state.turnPlayer = "p1"
    state.phase = "attack"
    putOnField(state, "p1", STONE, 0)
    const spG = putOnField(state, "p1", T_SPIRIT_KIGEN_G, 1)
    const spR = putOnField(state, "p1", T_SPIRIT_KIGEN_R, 1)
    const oppGw = putOnField(state, "p2", T_GW, 5)

    // 赤の起幻スピリットアタック → 不発
    act(state, "p1", { type: "attack", instanceId: spR.instanceId })
    assert(oppGw.cores === 5, "BS54-TX03-e1: 赤の起幻スピリットでは発動しない")

    // 緑の起幻スピリットアタック → 相手創界神から2個ボイドへ
    state.battle = null
    act(state, "p1", { type: "attack", instanceId: spG.instanceId })
    assert(oppGw.cores === 3, "BS54-TX03-e1: 緑の起幻スピリットアタックで相手創界神のコア2個をボイドへ")

    // BS54-TX03-e2: 自分の緑の起幻スピリットがブロックしたとき → 相手創界神から2個ボイドへ
    const state2 = makeGame("p2439-4a2")
    state2.turn = 2
    state2.turnPlayer = "p2"
    state2.phase = "attack"
    putOnField(state2, "p1", STONE, 0)
    const blockerG = putOnField(state2, "p1", T_SPIRIT_KIGEN_G, 1)
    const attacker = putOnField(state2, "p2", RED_VANILLA, 1)
    const oppGw2 = putOnField(state2, "p2", T_GW, 4)
    act(state2, "p2", { type: "attack", instanceId: attacker.instanceId })
    act(state2, "p1", { type: "pass" })
    act(state2, "p2", { type: "pass" })
    act(state2, "p1", { type: "block", instanceId: blockerG.instanceId })
    assert(oppGw2.cores === 2, "BS54-TX03-e2: 緑の起幻スピリットブロックで相手創界神のコア2個をボイドへ")
}
{
    // 4b. F54A-14（BS54-TX03_B-e1）：from="ownField"（創界神/創界石は除外 Q1382）・to="selfOrOwnNexus"（創界神/創界石は除外 Q1380）・ソウルコア移動＋消滅＋2ドロー
    const state = makeGame("p2439-4b", true)
    const tx03B = putOnField(state, "p1", STONE_B, 1)
    const ownNexus = putOnField(state, "p1", T_NEXUS, 0)
    const ownGw = putOnField(state, "p1", T_GW, 3)
    const ownStone = putOnField(state, "p1", T_STONE_LIFE, 2)
    const spDonate = putOnField(state, "p1", T_SPIRIT_KIGEN_G, 0) // ソウルコア1個だけ載せて消滅させる
    moveSoulCore(state.players.p1, { zone: "instance", instanceId: spDonate.instanceId })
    const handBefore = state.players.p1.hand.length

    const e1 = getCard(STONE_B).effects.find((e) => e.id === "BS54-TX03_B-e1")
    if (e1 === undefined || e1.kind !== "triggered") throw new Error("BS54-TX03_B-e1 が見つからない")
    resolveAction(state, "p1", tx03B, e1.action as EffectAction)

    // 送り先選択：自身と通常ネクサスのみ候補（創界神・創界石は含まれない Q1380）
    const pc1 = state.pendingChoice
    assert(pc1 !== null && pc1.kind === "option", "F54A-14: 送り先の選択が出る")
    const destOpts = pc1?.options ?? []
    assert(destOpts.some((o) => o.includes("凶虎王ジェイ・ガゥル")) && destOpts.some((o) => o.includes("テスト通常ネクサス")), "F54A-14: 自身と通常ネクサスが送り先候補")
    assert(!destOpts.some((o) => o.includes("テスト創界神")) && !destOpts.some((o) => o.includes("テストライフ創界石")), "Q1380: 創界神・創界石は送り先候補に入らない")
    pickOptionMatching(state, "p1", "テスト通常ネクサス")

    // 送り元選択：スピリットのみ（創界神・創界石は含まれない Q1382）
    const pc2 = state.pendingChoice
    assert(pc2 !== null && pc2.kind === "option", "F54A-14: コア元の選択が出る")
    const srcOpts = pc2?.options ?? []
    assert(srcOpts.some((o) => o.includes("ソウルコア")), "F54A-14: スピリット上のソウルコアが候補に出る")
    assert(!srcOpts.some((o) => o.includes("テスト創界神")) && !srcOpts.some((o) => o.includes("テストライフ創界石")), "Q1382: 創界神・創界石のコアは送り元に出ない")

    // ソウルコア1個を通常ネクサスへ移す → spDonate は0個で消滅、移動完了で2ドロー
    pickOptionMatching(state, "p1", "ソウルコア")
    while (state.pendingChoice?.kind === "option") {
        const opts = state.pendingChoice.options ?? []
        const done = opts.find((o) => o.includes("やめる") || o.includes("終える") || o.includes("動かさない"))
        if (done !== undefined) act(state, "p1", { type: "resolveChoice", option: done })
        else if (state.pendingChoice.optional) act(state, "p1", { type: "resolveChoice" })
        else break
    }

    assert(ownNexus.cores === 1, "F54A-14: 通常ネクサスにコアが1個移った")
    assert(state.players.p1.soulCore?.zone === "instance" && state.players.p1.soulCore.instanceId === ownNexus.instanceId, "F54A-14: ソウルコアが通常ネクサスへ移った")
    assert(!state.players.p1.field.spirits.includes(spDonate), "F54A-14: 0個になった送り元スピリットが消滅した")
    assert(state.players.p1.hand.length === handBefore + 2, "BS54-TX03_B-e1: コア移動後に2枚ドローした")
    void [ownGw, ownStone]
}
{
    // 4b2. F54A-14：置き先は1つに決めなくてよい。自身とネクサスへ分けて置ける（CONFIRMED_RULES）。同じ置き先は2度聞かない
    const state = makeGame("p2439-4b2", true)
    const tx03B = putOnField(state, "p1", STONE_B, 1)
    const ownNexus = putOnField(state, "p1", T_NEXUS, 0)
    const donor = putOnField(state, "p1", T_SPIRIT_KIGEN_G, 3)
    const handBefore = state.players.p1.hand.length
    const e1 = getCard(STONE_B).effects.find((e) => e.id === "BS54-TX03_B-e1")
    if (e1 === undefined || e1.kind !== "triggered") throw new Error("BS54-TX03_B-e1 が見つからない")
    resolveAction(state, "p1", tx03B, e1.action as EffectAction)
    const moveOne = (dest: string): void => {
        if (state.pendingChoice?.options?.some((o) => o.includes(dest)) && state.pendingChoice.prompt.includes("置く先")) pickOptionMatching(state, "p1", dest)
        const from = state.pendingChoice?.options?.find((o) => o.includes(getCard(T_SPIRIT_KIGEN_G).name))
        if (from !== undefined) act(state, "p1", { type: "resolveChoice", option: from })
        act(state, "p1", { type: "resolveChoice", option: "1" })
        const stop = state.pendingChoice?.options?.includes("やめる") === true && !state.pendingChoice.prompt.includes("置く先")
        if (stop) act(state, "p1", { type: "resolveChoice", option: "やめる" })
    }
    moveOne("テスト通常ネクサス")
    assert(ownNexus.cores === 1 && donor.cores === 2, `分けて置く：まずネクサスへ1個（${ownNexus.cores}/${donor.cores}）`)
    assert(state.pendingChoice !== null, "分けて置く：続けて、残りの置き先（自身）にも置ける")
    moveOne("凶虎王ジェイ・ガゥル")
    assert(tx03B.cores === 2 && donor.cores === 1, `分けて置く：自身へも1個（${tx03B.cores}/${donor.cores}）`)
    assert(state.pendingChoice === null && state.players.p1.hand.length === handBefore + 2, "分けて置く：置き先を使い切ったら終わり、その後2枚ドロー")
}
{
    // 4b3. 「転醒前カードを裏返す」効果で裏返ったときも、《解封》の条件「転醒」を満たす（Q1278）
    const state = makeGame("p2439-4b3")
    const stone = putOnField(state, "p1", T_STONE_SUMMON, 0)
    const front = putOnField(state, "p1", T_SPIRIT_COST3_FLIP, 1)
    flipCard(state, "p1", front, { kind: "effect" })
    assert(stone.cores === 1, `効果で裏返しても《解封》する（${stone.cores}）`)
}
{
    // 4c. BS54-TX03_B-e2（Lv2 アタック時：相手スピリット/アルティメット1体をデッキ下へ＋ターン1回復）
    const state = makeGame("p2439-4c")
    state.turn = 2
    state.turnPlayer = "p1"
    state.phase = "attack"
    const tx03B = putOnField(state, "p1", STONE_B, 4) // Lv2 (4コア)
    const opp1 = putOnField(state, "p2", RED_VANILLA, 1)
    const opp2 = putOnField(state, "p2", RED_VANILLA, 1)

    act(state, "p1", { type: "attack", instanceId: tx03B.instanceId })
    assert(state.players.p2.field.spirits.length === 1, "BS54-TX03_B-e2: 1回目アタックで相手スピリット1体をデッキ下へ")
    assert(!tx03B.isRested, "BS54-TX03_B-e2: 1回目アタックで回復した")
    void [opp1, opp2]

    // 同一ターン2回目のアタック：デッキ下へは戻るが、ターン1制限で回復しない
    state.battle = null
    act(state, "p1", { type: "attack", instanceId: tx03B.instanceId })
    assert(state.players.p2.field.spirits.length === 0, "BS54-TX03_B-e2: 2回目アタックでもデッキ下へ戻す")
    assert(tx03B.isRested, "BS54-TX03_B-e2: ターン1回復は2回目では働かない")
}

summary()
