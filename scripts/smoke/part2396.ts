// smoke パート2396（転醒編 u10：BS52-012・BS52-021・BS52-042・BS52-054・BS52-055 と F5253-12・13・14）
// 設計: docs/design/BS5253_PLAN_basic.md / docs/design/BS5253_PARTS.md / docs/design/BS52_QA.md（Q8223・Q29238・Q8236）
import {
    assert,
    createGame,
    effectiveBp,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { exhaustNexus } from "../../server/src/logic/EffectModules"
import { instanceSymbolCount } from "../../shared/rules"

const C012 = "BS52-012" // 冥府の守護騎士（紫・コスト1・スピリット）
const C021 = "BS52-021" // 音獣ノーツヤマアラシ（緑・コスト1・スピリット）
const C042 = "BS52-042" // ドルイドの少女マリン（黄・コスト3・スピリット・導魔）
const C054 = "BS52-054" // 異海人ティブロ（青・コスト5・スピリット）
const C055 = "BS52-055" // ソーダライト・ゴレム（青・コスト5・スピリット）

const GW_DIONYSUS = "BS51-X09" // 創界神ディオニュソス（紫・創界神ネクサス）
const GW_SARASVATI = "BS51-X10" // 創界神サラスヴァティー（緑・創界神ネクサス）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const DOMA_ALLY = "BS52-041" // ドルイドの少女ブリジット（黄・導魔スピリット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_NX = "BS01-098" // 燃えさかる戦場（赤・ネクサス）

// 合成テストカード（創界神デメテールは未実装のためテスト用に登録し、末尾の finally で片付ける）
const GW_DEMETER = "TEST-U10-DEMETER"
const BLUE_NX = "TEST-U10-BLUE-NX"
const MULTI_NX = "TEST-U10-MULTI-NX"
const KOURIN_SP = "TEST-U10-KOURIN-SP"
const OPP_DESTROY_SP_MAG = "TEST-U10-DESTROY-SP-MAG"
const OPP_BOUNCE_SP_MAG = "TEST-U10-BOUNCE-SP-MAG"
const OPP_VANISH_SP_MAG = "TEST-U10-VANISH-SP-MAG"
const OPP_GW_DESTROY_SP = "TEST-U10-GW-DESTROY-SP"
const OPP_GW_EXHAUST_MAG = "TEST-U10-GW-EXHAUST-MAG"
const OPP_GW_DESTROY_RED_MAG = "TEST-U10-GW-DESTROY-RED-MAG"
const OPP_GW_CORES_RED_MAG = "TEST-U10-GW-CORES-RED-MAG"
const OPP_GW_DESTROY_BLUE_SP = "TEST-U10-GW-DESTROY-BLUE-SP"
const OPP_GW_CORES_BLUE_MAG = "TEST-U10-GW-CORES-BLUE-MAG"
const LIFE_BURST = "TEST-U10-LIFE-BURST"
const UNBLOCKABLE_SP = "TEST-U10-UNBLOCKABLE-SP"
const LIFE_DMG_MAG = "TEST-U10-LIFE-DMG-MAG"

const SYNTHETIC_IDS = [
    GW_DEMETER,
    BLUE_NX,
    MULTI_NX,
    KOURIN_SP,
    OPP_DESTROY_SP_MAG,
    OPP_BOUNCE_SP_MAG,
    OPP_VANISH_SP_MAG,
    OPP_GW_DESTROY_SP,
    OPP_GW_EXHAUST_MAG,
    OPP_GW_DESTROY_RED_MAG,
    OPP_GW_CORES_RED_MAG,
    OPP_GW_DESTROY_BLUE_SP,
    OPP_GW_CORES_BLUE_MAG,
    LIFE_BURST,
    UNBLOCKABLE_SP,
    LIFE_DMG_MAG,
]

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C012).name === "冥府の守護騎士" && getCard(C012).type === "spirit" && getCard(C012).cost === 1, "C012確認")
    assert(getCard(C021).name === "音獣ノーツヤマアラシ" && getCard(C021).type === "spirit" && getCard(C021).cost === 1, "C021確認")
    assert(getCard(C042).name === "ドルイドの少女マリン" && getCard(C042).type === "spirit" && getCard(C042).family.includes("導魔"), "C042確認")
    assert(getCard(C054).name === "異海人ティブロ" && getCard(C054).type === "spirit" && getCard(C054).cost === 5, "C054確認")
    assert(getCard(C055).name === "ソーダライト・ゴレム" && getCard(C055).type === "spirit" && getCard(C055).cost === 5, "C055確認")
    assert(getCard(GW_DIONYSUS).name === "創界神ディオニュソス" && getCard(GW_DIONYSUS).nexusKind === "grandwalker", "ディオニュソス確認")
    assert(getCard(GW_SARASVATI).name === "創界神サラスヴァティー" && getCard(GW_SARASVATI).nexusKind === "grandwalker", "サラスヴァティー確認")
    assert(getCard(GW_APOLLO).name === "創界神アポローン" && getCard(GW_APOLLO).nexusKind === "grandwalker", "アポローン確認")
    assert(getCard(DOMA_ALLY).name === "ドルイドの少女ブリジット" && getCard(DOMA_ALLY).family.includes("導魔"), "導魔確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "バニラ確認")
    assert(getCard(RED_NX).name === "燃えさかる戦場" && getCard(RED_NX).type === "nexus" && getCard(RED_NX).colors.includes("red"), "赤ネクサス確認")
}

function registerSyntheticCards(): void {
    CARD_DB.set(GW_DEMETER, {
        ...getCard(GW_DIONYSUS),
        cardId: GW_DEMETER,
        name: "創界神デメテール",
        colors: ["yellow"],
        reduction: ["yellow"],
        symbol: ["god"],
        effects: [],
    } as never)
    CARD_DB.set(BLUE_NX, {
        ...getCard(RED_NX),
        cardId: BLUE_NX,
        name: "テスト青単ネクサス",
        colors: ["blue"],
        reduction: ["blue"],
        symbol: ["blue"],
        effects: [],
    } as never)
    CARD_DB.set(MULTI_NX, {
        ...getCard(RED_NX),
        cardId: MULTI_NX,
        name: "テスト青赤ネクサス",
        colors: ["blue", "red"],
        reduction: ["blue"],
        symbol: ["blue"],
        effects: [],
    } as never)
    CARD_DB.set(KOURIN_SP, {
        ...getCard(VANILLA),
        cardId: KOURIN_SP,
        name: "テスト煌臨スピリット",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["blue"],
        effects: [
            {
                id: `${KOURIN_SP}-e1`,
                kind: "kourin",
                kourinKind: "normal",
                from: ["hand"],
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { cost: { min: 5 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
        ],
    } as never)
    CARD_DB.set(OPP_DESTROY_SP_MAG, {
        ...getCard("BS01-114"),
        cardId: OPP_DESTROY_SP_MAG,
        name: "テストスピリット破壊マジック",
        colors: ["red"],
        cost: 0,
        reduction: [],
        effects: [{ id: `${OPP_DESTROY_SP_MAG}-e1`, kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
    } as never)
    CARD_DB.set(OPP_BOUNCE_SP_MAG, {
        ...getCard("BS01-114"),
        cardId: OPP_BOUNCE_SP_MAG,
        name: "テストスピリットバウンスマジック",
        colors: ["white"],
        cost: 0,
        reduction: [],
        effects: [{ id: `${OPP_BOUNCE_SP_MAG}-e1`, kind: "magic", timing: "flash", action: { type: "return", to: "hand", count: 1 } }],
    } as never)
    CARD_DB.set(OPP_VANISH_SP_MAG, {
        ...getCard("BS01-114"),
        cardId: OPP_VANISH_SP_MAG,
        name: "テストスピリット消滅マジック",
        colors: ["purple"],
        cost: 0,
        reduction: [],
        effects: [{ id: `${OPP_VANISH_SP_MAG}-e1`, kind: "magic", timing: "flash", action: { type: "removeCores", from: ["spirit"], count: 3, to: "reserve" } }],
    } as never)
    CARD_DB.set(OPP_GW_DESTROY_SP, {
        ...getCard(VANILLA),
        cardId: OPP_GW_DESTROY_SP,
        name: "テスト創界神破壊赤スピリット",
        colors: ["red"],
        cost: 0,
        reduction: [],
        effects: [
            {
                id: `${OPP_GW_DESTROY_SP}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } },
            },
        ],
    } as never)
    CARD_DB.set(OPP_GW_EXHAUST_MAG, {
        ...getCard("BS01-114"),
        cardId: OPP_GW_EXHAUST_MAG,
        name: "テストネクサス全疲労マジック",
        colors: ["green"],
        cost: 0,
        reduction: [],
        effects: [
            {
                id: `${OPP_GW_EXHAUST_MAG}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "heavyExhaust", alsoGrandwalkers: true, count: 2 },
            },
        ],
    } as never)
    CARD_DB.set(OPP_GW_DESTROY_RED_MAG, {
        ...getCard("BS01-114"),
        cardId: OPP_GW_DESTROY_RED_MAG,
        name: "テスト創界神破壊赤マジック",
        colors: ["red"],
        cost: 0,
        reduction: [],
        effects: [
            {
                id: `${OPP_GW_DESTROY_RED_MAG}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } },
            },
        ],
    } as never)
    CARD_DB.set(OPP_GW_CORES_RED_MAG, {
        ...getCard("BS01-114"),
        cardId: OPP_GW_CORES_RED_MAG,
        name: "テスト創界神コア除去赤マジック",
        colors: ["red"],
        cost: 0,
        reduction: [],
        effects: [
            {
                id: `${OPP_GW_CORES_RED_MAG}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "takeGrandwalkerCores", pick: { side: "opponent" }, count: 2, to: "void" },
            },
        ],
    } as never)
    CARD_DB.set(OPP_GW_DESTROY_BLUE_SP, {
        ...getCard(VANILLA),
        cardId: OPP_GW_DESTROY_BLUE_SP,
        name: "テスト創界神破壊青スピリット",
        colors: ["blue"],
        cost: 0,
        reduction: [],
        effects: [
            {
                id: `${OPP_GW_DESTROY_BLUE_SP}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } },
            },
        ],
    } as never)
    CARD_DB.set(OPP_GW_CORES_BLUE_MAG, {
        ...getCard("BS01-114"),
        cardId: OPP_GW_CORES_BLUE_MAG,
        name: "テスト創界神コア除去青マジック",
        colors: ["blue"],
        cost: 0,
        reduction: [],
        effects: [
            {
                id: `${OPP_GW_CORES_BLUE_MAG}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "takeGrandwalkerCores", pick: { side: "opponent" }, count: 2, to: "void" },
            },
        ],
    } as never)
    CARD_DB.set(LIFE_BURST, {
        ...getCard("BS01-114"),
        cardId: LIFE_BURST,
        name: "テストライフ減少後バースト",
        colors: ["blue"],
        cost: 1,
        reduction: [],
        effects: [
            {
                id: `${LIFE_BURST}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "draw", count: 1 },
            },
        ],
    } as never)
    CARD_DB.set(UNBLOCKABLE_SP, {
        ...getCard(VANILLA),
        cardId: UNBLOCKABLE_SP,
        name: "テストブロック不可スピリット",
        colors: ["red"],
        cost: 3,
        reduction: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        effects: [
            {
                id: `${UNBLOCKABLE_SP}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "unblockableBy" },
            },
        ],
    } as never)
    CARD_DB.set(LIFE_DMG_MAG, {
        ...getCard("BS01-114"),
        cardId: LIFE_DMG_MAG,
        name: "テストライフダメージマジック",
        colors: ["red"],
        cost: 0,
        reduction: [],
        effects: [
            {
                id: `${LIFE_DMG_MAG}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "removeCores", side: "opponent", from: ["life"], count: 1, to: "reserve" },
            },
        ],
    } as never)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function advanceToP2Main(s: GameState): void {
    if (s.turnPlayer === "p1") endTurn(s)
    assert(s.turnPlayer === "p2" && s.phase === "main", `p2メインへ移動できず: ${s.turnPlayer}/${s.phase}`)
    s.players.p2.reserve = 10
}

function useFlashMagicAsP2(s: GameState, magicCardId: string): void {
    advanceToP2Main(s)
    const atk = putOnField(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "nextPhase" }) // attack
    s.players.p2.hand.push(magicCardId)
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    // p1がフラッシュパス → p2がフラッシュ使用
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1, timing: "flash" })
}

registerSyntheticCards()
try {
    console.log("=== 1. BS52-012 冥府の守護騎士（耐性・シンボル0・ディオニュソス破壊/疲労耐性） ===")
    {
        // 1a: 創界神ディオニュソスあり → 相手の効果を受けずシンボル0
        const s = game("u10-012-1a")
        const me = putOnField(s, "p1", C012, 1)
        putOnField(s, "p1", GW_DIONYSUS, 3)
        assert(instanceSymbolCount(me) === 0, "012-1: 創界神ディオニュソスがある間シンボル0")
        useFlashMagicAsP2(s, OPP_DESTROY_SP_MAG)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "012-1: 創界神ディオニュソスがある間は相手の効果を受けない")

        // 1b: 創界神ディオニュソスなし → シンボル1・相手の効果で破壊される
        const s2 = game("u10-012-1b")
        const me2 = putOnField(s2, "p1", C012, 1)
        assert(instanceSymbolCount(me2) === 1, "012-1: 創界神ディオニュソスが無ければシンボル1")
        useFlashMagicAsP2(s2, OPP_DESTROY_SP_MAG)
        assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === me2.instanceId), "012-1: 創界神ディオニュソスが無ければ相手の効果で破壊される")
    }
    {
        // 1c: 相手の破壊効果でディオニュソスは破壊されない／別名創界神（アポローン）は破壊される
        const s = game("u10-012-1c")
        putOnField(s, "p1", C012, 1)
        const dio = putOnField(s, "p1", GW_DIONYSUS, 3)
        advanceToP2Main(s)
        s.players.p2.hand.push(OPP_GW_DESTROY_SP)
        handleAction(s, "p2", { type: "summon", handIndex: s.players.p2.hand.length - 1, cores: 1 })
        assert(s.players.p1.field.grandwalkers.some((n) => n.instanceId === dio.instanceId), "012-2: 相手の効果でディオニュソスは破壊されない")

        const sOther = game("u10-012-1c-other")
        putOnField(sOther, "p1", C012, 1)
        const apo = putOnField(sOther, "p1", GW_APOLLO, 3)
        advanceToP2Main(sOther)
        sOther.players.p2.hand.push(OPP_GW_DESTROY_SP)
        handleAction(sOther, "p2", { type: "summon", handIndex: sOther.players.p2.hand.length - 1, cores: 1 })
        assert(!sOther.players.p1.field.grandwalkers.some((n) => n.instanceId === apo.instanceId), "012-2: ディオニュソス以外の創界神は相手の効果で破壊される")
    }
    {
        // 1d: 相手の疲労効果でディオニュソスは疲労しない／別名創界神は疲労する
        const s = game("u10-012-1d")
        putOnField(s, "p1", C012, 1)
        const dio = putOnField(s, "p1", GW_DIONYSUS, 3)
        const apo = putOnField(s, "p1", GW_APOLLO, 3)
        useFlashMagicAsP2(s, OPP_GW_EXHAUST_MAG)
        assert(!dio.isRested, "012-2: 相手の疲労効果でディオニュソスは疲労しない")
        assert(apo.isRested, "012-2: ディオニュソス以外の創界神は相手の疲労効果で疲労する")

        // 1e: 自分の効果・コストでの疲労は妨げない
        const ownCostOk = exhaustNexus(s, "p1", dio, { kind: "cost", actorPid: "p1", sourceType: "spirit" })
        assert(ownCostOk && dio.isRested, "012-2: 自分のコストでの疲労は妨げない")

        const sOwnEff = game("u10-012-1e")
        putOnField(sOwnEff, "p1", C012, 1)
        const dio2 = putOnField(sOwnEff, "p1", GW_DIONYSUS, 3)
        const ownEffOk = exhaustNexus(sOwnEff, "p1", dio2, {
            kind: "effect",
            source: {
                actorPid: "p1",
                sourceType: "spirit",
                scope: "targeted",
                sourceColors: undefined,
                sourceInstanceId: undefined,
                sourceCardId: undefined,
                extraSourceTypes: undefined,
                pierce: null,
            },
        })
        assert(ownEffOk && dio2.isRested, "012-2: 自分の効果での疲労は妨げない")
    }

    console.log("=== 2. BS52-021 音獣ノーツヤマアラシ（耐性・シンボル0・サラスヴァティー相手マジック耐性） ===")
    {
        // 2a: 創界神サラスヴァティーあり → 相手の効果を受けずシンボル0
        const s = game("u10-021-2a")
        const me = putOnField(s, "p1", C021, 1)
        putOnField(s, "p1", GW_SARASVATI, 3)
        assert(instanceSymbolCount(me) === 0, "021-1: 創界神サラスヴァティーがある間シンボル0")
        useFlashMagicAsP2(s, OPP_DESTROY_SP_MAG)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "021-1: 創界神サラスヴァティーがある間は相手の効果を受けない")

        // 2b: 創界神サラスヴァティーなし → シンボル1・相手の効果で破壊される
        const s2 = game("u10-021-2b")
        const me2 = putOnField(s2, "p1", C021, 1)
        assert(instanceSymbolCount(me2) === 1, "021-1: 創界神サラスヴァティーが無ければシンボル1")
        useFlashMagicAsP2(s2, OPP_DESTROY_SP_MAG)
        assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === me2.instanceId), "021-1: 創界神サラスヴァティーが無ければ相手の効果で破壊される")
    }
    {
        // 2c: 相手のマジックによる破壊・コア除去（ボイドへ）の両方をサラスヴァティーは受けない
        const s1 = game("u10-021-2c-destroy")
        putOnField(s1, "p1", C021, 1)
        const sara1 = putOnField(s1, "p1", GW_SARASVATI, 3)
        useFlashMagicAsP2(s1, OPP_GW_DESTROY_RED_MAG)
        assert(s1.players.p1.field.grandwalkers.some((n) => n.instanceId === sara1.instanceId), "021-2: 相手のマジックでサラスヴァティーは破壊されない")

        const s2 = game("u10-021-2c-cores")
        advanceToP2Main(s2)
        putOnField(s2, "p1", C021, 1)
        const sara2 = putOnField(s2, "p1", GW_SARASVATI, 3)
        useFlashMagicAsP2(s2, OPP_GW_CORES_RED_MAG)
        assert(sara2.cores === 3, `021-2: 相手のマジックでサラスヴァティーのコアは減らない（実測: ${sara2.cores}, log: ${s2.log.slice(-4).join(" | ")}）`)

        // 2d: 相手のスピリット効果では破壊される／別名創界神は相手のマジックで破壊される
        const sSp = game("u10-021-2d-sp")
        putOnField(sSp, "p1", C021, 1)
        const sara3 = putOnField(sSp, "p1", GW_SARASVATI, 3)
        advanceToP2Main(sSp)
        sSp.players.p2.hand.push(OPP_GW_DESTROY_SP)
        handleAction(sSp, "p2", { type: "summon", handIndex: sSp.players.p2.hand.length - 1, cores: 1 })
        assert(!sSp.players.p1.field.grandwalkers.some((n) => n.instanceId === sara3.instanceId), "021-2: 相手のスピリット効果は受けて破壊される")

        const sOther = game("u10-021-2d-other")
        putOnField(sOther, "p1", C021, 1)
        const apo = putOnField(sOther, "p1", GW_APOLLO, 3)
        useFlashMagicAsP2(sOther, OPP_GW_DESTROY_RED_MAG)
        assert(!sOther.players.p1.field.grandwalkers.some((n) => n.instanceId === apo.instanceId), "021-2: サラスヴァティー以外の創界神は相手のマジックで破壊される")
    }

    console.log("=== 3. BS52-042 ドルイドの少女マリン（導魔残存・デメテール相手青耐性） ===")
    {
        // 3a: 導魔スピリットが相手の破壊・バウンスで手札1枚破棄して疲労状態で残る
        const s1 = game("u10-042-3a-destroy")
        putOnField(s1, "p1", C042, 1)
        const ally1 = putOnField(s1, "p1", DOMA_ALLY, 1)
        s1.players.p1.hand = [VANILLA]
        useFlashMagicAsP2(s1, OPP_DESTROY_SP_MAG)
        // C042自身かally1が選ばれるが、どちらも導魔なので手札1枚破棄して疲労状態で残る
        assert(s1.players.p1.field.spirits.length === 2, "042-1: 破壊されても手札1枚破棄で残る")
        assert(s1.players.p1.hand.length === 0, "042-1: 手札1枚が破棄された")
        assert(s1.players.p1.field.spirits.some((x) => x.isRested), "042-1: 疲労状態で残る")
        void ally1

        const s2 = game("u10-042-3a-bounce")
        putOnField(s2, "p1", C042, 1)
        s2.players.p1.hand = [VANILLA]
        useFlashMagicAsP2(s2, OPP_BOUNCE_SP_MAG)
        assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.field.spirits[0]!.isRested, "042-1: バウンスでも手札1枚破棄で疲労状態で残る")
        assert(s2.players.p1.hand.length === 0, "042-1: バウンス残存で手札1枚が破棄された")

        // 3b: 消滅では残れず手札も破棄されない（Q8223）／手札0枚では残れない
        const sVanish = game("u10-042-3b-vanish")
        putOnField(sVanish, "p1", C042, 1)
        sVanish.players.p1.hand = [VANILLA]
        useFlashMagicAsP2(sVanish, OPP_VANISH_SP_MAG)
        assert(sVanish.players.p1.field.spirits.length === 0, "042-1(Q8223): 消滅では残れない")
        assert(sVanish.players.p1.hand.length === 1, "042-1(Q8223): 消滅では手札1枚も破棄されない")

        const sNoHand = game("u10-042-3b-nohand")
        putOnField(sNoHand, "p1", C042, 1)
        sNoHand.players.p1.hand = []
        useFlashMagicAsP2(sNoHand, OPP_DESTROY_SP_MAG)
        assert(sNoHand.players.p1.field.spirits.length === 0, "042-1: 手札が無い場合は残れない")
    }
    {
        // 3c: Lv2でデメテールが相手の青のスピリット破壊・青のマジックコア除去を受けない
        const sBlueSp = game("u10-042-3c-bluesp")
        putOnField(sBlueSp, "p1", C042, 2) // Lv2
        const dem1 = putOnField(sBlueSp, "p1", GW_DEMETER, 3)
        advanceToP2Main(sBlueSp)
        sBlueSp.players.p2.hand.push(OPP_GW_DESTROY_BLUE_SP)
        handleAction(sBlueSp, "p2", { type: "summon", handIndex: sBlueSp.players.p2.hand.length - 1, cores: 1 })
        assert(sBlueSp.players.p1.field.grandwalkers.some((n) => n.instanceId === dem1.instanceId), "042-2: Lv2でデメテールは相手の青スピリットの効果で破壊されない")

        const sBlueCore = game("u10-042-3c-bluecore")
        putOnField(sBlueCore, "p1", C042, 2) // Lv2
        const dem2 = putOnField(sBlueCore, "p1", GW_DEMETER, 3)
        useFlashMagicAsP2(sBlueCore, OPP_GW_CORES_BLUE_MAG)
        assert(dem2.cores === 3, `042-2: Lv2でデメテールは相手の青マジックのコア除去を受けない（実測: ${dem2.cores}）`)

        // 3d: 相手の青でない効果（赤マジック）は受ける／Lv1のときは青の効果を受ける
        const sRed = game("u10-042-3d-red")
        putOnField(sRed, "p1", C042, 2)
        const dem3 = putOnField(sRed, "p1", GW_DEMETER, 3)
        useFlashMagicAsP2(sRed, OPP_GW_DESTROY_RED_MAG)
        assert(!sRed.players.p1.field.grandwalkers.some((n) => n.instanceId === dem3.instanceId), "042-2: 相手の青でない効果（赤）は受けて破壊される")

        const sLv1 = game("u10-042-3d-lv1")
        putOnField(sLv1, "p1", C042, 1) // Lv1
        const dem4 = putOnField(sLv1, "p1", GW_DEMETER, 3)
        advanceToP2Main(sLv1)
        sLv1.players.p2.hand.push(OPP_GW_DESTROY_BLUE_SP)
        handleAction(sLv1, "p2", { type: "summon", handIndex: sLv1.players.p2.hand.length - 1, cores: 1 })
        assert(!sLv1.players.p1.field.grandwalkers.some((n) => n.instanceId === dem4.instanceId), "042-2: Lv1では耐性が付かず相手の青の効果を受ける")
    }

    console.log("=== 4. BS52-054 異海人ティブロ（青1色ネクサス配置+回復・青ネクサス破棄で発揮中BP+5000） ===")
    {
        // 4a: アタック時（e1）トラッシュの青1色ネクサスを配置して回復（ターン1回）
        const s = game("u10-054-4a")
        const me = putOnField(s, "p1", C054, 1) // Lv1（e2は発火しない）
        s.players.p1.trashCards = [BLUE_NX, BLUE_NX]
        handleAction(s, "p1", { type: "nextPhase" }) // attack
        handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
        assert(s.players.p1.field.nexuses.length === 1 && s.players.p1.field.nexuses[0]!.cardId === BLUE_NX, "054-1: 青1色ネクサスがトラッシュから配置された")
        assert(!me.isRested, "054-1: 配置したので回復した")
        // バトル終了後、2回目のアタックではターンに1回なので配置しない
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
        assert(s.players.p1.field.nexuses.length === 1, "054-1: ターンに1回なので2回目アタックでは配置されない")
        assert(me.isRested, "054-1: 2回目アタックでは回復しない")

        // 4b: 青赤混色・赤ネクサスは配置対象外
        const s2 = game("u10-054-4b")
        const me2 = putOnField(s2, "p1", C054, 1)
        s2.players.p1.trashCards = [MULTI_NX, RED_NX]
        handleAction(s2, "p1", { type: "nextPhase" }) // attack
        handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
        assert(s2.players.p1.field.nexuses.length === 0, "054-1: 青1色でないネクサス（混色・赤）は配置されない")
        assert(me2.isRested, "054-1: 配置しなかったので回復しない")
    }
    {
        // 4c: Lv2アタック時（e2）青ネクサス破棄でBP+5000、Lv1になると消える（Q29238）
        const s = game("u10-054-4c", true)
        const me = putOnField(s, "p1", C054, 3) // Lv2 (BP 6000)
        s.players.p1.hand = [BLUE_NX]
        s.players.p1.deck = [VANILLA, VANILLA, ...s.players.p1.deck]
        handleAction(s, "p1", { type: "nextPhase" }) // attack
        handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
        if (s.pendingChoice?.kind === "option") {
            handleAction(s, "p1", { type: "resolveChoice" }) // e1をスキップしてe2へ
        }
        assert(s.pendingChoice?.kind === "card", `054-2: 破棄する手札の選択が出る（実測: ${s.pendingChoice?.kind}）`)
        // 手札のBLUE_NXを破棄
        const blueIdx = s.players.p1.hand.indexOf(BLUE_NX)
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: blueIdx })
        assert(effectiveBp(s, "p1", me) === 11000, `054-2: 青ネクサス破棄でBP+5000（6000+5000=11000、実測: ${effectiveBp(s, "p1", me)}）`)
        // コアを減らしてLv1にする（Q29238）
        me.cores = 1
        assert(effectiveBp(s, "p1", me) === 5000, `054-2(Q29238): Lv1になるとBP+5000が消えてLv1BP5000になる（実測: ${effectiveBp(s, "p1", me)}）`)
    }
    {
        // 4d: Lv2アタック時（e2）青ネクサス破棄でBP+5000、フラッシュで《煌臨》するとBP+5000が消える（Q29238）
        const s = game("u10-054-4d", true)
        const me = putOnField(s, "p1", C054, 3) // Lv2 (BP 6000)
        s.players.p1.hand = [BLUE_NX, KOURIN_SP]
        s.players.p1.deck = [VANILLA, VANILLA, ...s.players.p1.deck]
        s.players.p1.soulCore = { zone: "reserve" }
        handleAction(s, "p1", { type: "nextPhase" }) // attack
        handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
        if (s.pendingChoice?.kind === "option") {
            handleAction(s, "p1", { type: "resolveChoice" }) // e1をスキップしてe2へ
        }
        const blueIdx = s.players.p1.hand.indexOf(BLUE_NX)
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: blueIdx })
        assert(effectiveBp(s, "p1", me) === 11000, "054-2: 煌臨前はBP11000")
        // p2フラッシュパス → p1がフラッシュで《煌臨》
        handleAction(s, "p2", { type: "pass" })
        const kourinIdx = s.players.p1.hand.indexOf(KOURIN_SP)
        handleAction(s, "p1", { type: "kourin", handIndex: kourinIdx, targetInstanceId: me.instanceId })
        assert(me.cardId === KOURIN_SP, "054-2(Q29238): 煌臨が成立した")
        assert(effectiveBp(s, "p1", me) === 7000, `054-2(Q29238): 煌臨するとBP+5000が消えて煌臨後BP7000になる（実測: ${effectiveBp(s, "p1", me)}）`)
    }
    {
        // 4e: 青でないカード（赤ネクサス）・ネクサスでないカード（青スピリット）破棄ではBP+されない
        const s1 = game("u10-054-4e-rednx", true)
        const me1 = putOnField(s1, "p1", C054, 3)
        s1.players.p1.hand = [RED_NX]
        handleAction(s1, "p1", { type: "nextPhase" })
        handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
        if (s1.pendingChoice?.kind === "option") {
            handleAction(s1, "p1", { type: "resolveChoice" })
        }
        handleAction(s1, "p1", { type: "resolveChoice", cardIndex: s1.players.p1.hand.indexOf(RED_NX) })
        assert(effectiveBp(s1, "p1", me1) === 6000, "054-2: 赤ネクサス破棄ではBP+5000されない")

        const s2 = game("u10-054-4e-bluesp", true)
        const me2 = putOnField(s2, "p1", C054, 3)
        s2.players.p1.hand = [C055]
        handleAction(s2, "p1", { type: "nextPhase" })
        handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
        if (s2.pendingChoice?.kind === "option") {
            handleAction(s2, "p1", { type: "resolveChoice" })
        }
        handleAction(s2, "p1", { type: "resolveChoice", cardIndex: s2.players.p1.hand.indexOf(C055) })
        assert(effectiveBp(s2, "p1", me2) === 6000, "054-2: 青スピリット破棄ではBP+5000されない")
    }

    console.log("=== 5. BS52-055 ソーダライト・ゴレム（ライフ→トラッシュ同じ状態残存・バースト不可・ブロック不可ライフガード） ===")
    {
        // 5a: 相手の効果で破壊・バウンス時、ライフ1個をトラッシュに置いて同じ状態（回復／疲労）で残る。自分のバーストは発動できない
        const s1 = game("u10-055-5a-destroy")
        const me1 = putOnField(s1, "p1", C055, 1) // 回復状態
        placeBurst(s1, "p1", LIFE_BURST)
        const lifeBefore1 = s1.players.p1.life
        const trashCoresBefore1 = s1.players.p1.trashCores
        const handBefore1 = s1.players.p1.hand.length
        useFlashMagicAsP2(s1, OPP_DESTROY_SP_MAG)
        assert(s1.players.p1.field.spirits.some((x) => x.instanceId === me1.instanceId), "055-1: 破壊されてもライフ1個をトラッシュに置いて残る")
        assert(!me1.isRested, "055-1: 回復状態のまま（同じ状態）で残る")
        assert(s1.players.p1.life === lifeBefore1 - 1, "055-1: ライフが1減った")
        assert(s1.players.p1.trashCores === trashCoresBefore1 + 1, "055-1: ライフのコア1個がトラッシュに置かれた")
        assert(s1.players.p1.burst !== null && s1.players.p1.hand.length === handBefore1, "055-1: このライフ減少で自分のバーストは発動できない")

        const s2 = game("u10-055-5a-bounce")
        const me2 = putOnField(s2, "p1", C055, 1)
        me2.isRested = true // 疲労状態
        placeBurst(s2, "p1", LIFE_BURST)
        const lifeBefore2 = s2.players.p1.life
        const trashCoresBefore2 = s2.players.p1.trashCores
        const handBefore2 = s2.players.p1.hand.length
        useFlashMagicAsP2(s2, OPP_BOUNCE_SP_MAG)
        assert(s2.players.p1.field.spirits.some((x) => x.instanceId === me2.instanceId), "055-1: バウンスされてもライフ1個をトラッシュに置いて残る")
        assert(me2.isRested, "055-1: 疲労状態のまま（同じ状態）で残る")
        assert(s2.players.p1.life === lifeBefore2 - 1, "055-1: バウンス残存でライフが1減った")
        assert(s2.players.p1.trashCores === trashCoresBefore2 + 1, "055-1: バウンス残存でライフのコア1個がトラッシュに置かれた")
        assert(s2.players.p1.burst !== null && s2.players.p1.hand.length === handBefore2, "055-1: バウンス残存のライフ減少でも自分のバーストは発動できない")
    }
    {
        // 5b: 任意確認（interactiveTargets=true）で断れば破壊される／承諾してライフにソウルコアがあれば選択が出る
        const sDecline = game("u10-055-5b-decline", true)
        const meD = putOnField(sDecline, "p1", C055, 1)
        useFlashMagicAsP2(sDecline, OPP_DESTROY_SP_MAG)
        if (sDecline.pendingChoice?.pid === "p2") {
            handleAction(sDecline, "p2", { type: "resolveChoice", instanceId: meD.instanceId })
        }
        assert(sDecline.pendingChoice?.pid === "p1", `055-1: 任意残存の確認がp1に出る（実測: ${sDecline.pendingChoice?.pid}）`)
        handleAction(sDecline, "p1", { type: "resolveChoice" })
        assert(sDecline.players.p1.field.spirits.length === 0, "055-1: 断ったときは破壊される")
        assert(sDecline.players.p1.life === 5, "055-1: 断ったときはライフは減らない")

        const sSoul = game("u10-055-5b-soul", true)
        const meS = putOnField(sSoul, "p1", C055, 1)
        sSoul.players.p1.soulCore = { zone: "life" }
        useFlashMagicAsP2(sSoul, OPP_DESTROY_SP_MAG)
        if (sSoul.pendingChoice?.pid === "p2") {
            handleAction(sSoul, "p2", { type: "resolveChoice", instanceId: meS.instanceId })
        }
        assert(sSoul.pendingChoice?.pid === "p1", `055-1: 任意残存の確認がp1に出る（実測: ${sSoul.pendingChoice?.pid}）`)
        const yesOpt = sSoul.pendingChoice?.kind === "option" ? sSoul.pendingChoice.options?.[0] : undefined
        handleAction(sSoul, "p1", { type: "resolveChoice", ...(yesOpt !== undefined ? { option: yesOpt } : {}) })
        assert(sSoul.pendingChoice?.pid === "p1", `055-1: ライフにソウルコアがあるとき選択が出る（実測: ${sSoul.pendingChoice?.pid}）`)
        const soulOpt = sSoul.pendingChoice?.kind === "option" ? sSoul.pendingChoice.options?.find((o) => o.includes("含める")) : undefined
        handleAction(sSoul, "p1", { type: "resolveChoice", ...(soulOpt !== undefined ? { option: soulOpt } : {}) })
        assert(sSoul.players.p1.field.spirits.some((x) => x.instanceId === meS.instanceId), "055-1: ソウルコアをトラッシュに置いて残った")
        const soulZoneAfter = (sSoul.players.p1.soulCore as { zone: string } | null)?.zone
        assert(soulZoneAfter === "trash", "055-1: ソウルコアがトラッシュに移動した")
    }
    {
        // 5c: 消滅では残れずライフも減らない（Q8236）／ライフ0では残れない
        const sVanish = game("u10-055-5c-vanish")
        putOnField(sVanish, "p1", C055, 1)
        useFlashMagicAsP2(sVanish, OPP_VANISH_SP_MAG)
        assert(sVanish.players.p1.field.spirits.length === 0, "055-1(Q8236): 消滅では残れない")
        assert(sVanish.players.p1.life === 5, "055-1(Q8236): 消滅ではライフのコアも置けない")

        const sZeroLife = game("u10-055-5c-zerolife")
        putOnField(sZeroLife, "p1", C055, 1)
        advanceToP2Main(sZeroLife)
        const atkZ = putOnField(sZeroLife, "p2", VANILLA, 1)
        handleAction(sZeroLife, "p2", { type: "nextPhase" })
        sZeroLife.players.p2.hand.push(OPP_DESTROY_SP_MAG)
        handleAction(sZeroLife, "p2", { type: "attack", instanceId: atkZ.instanceId })
        handleAction(sZeroLife, "p1", { type: "pass" })
        sZeroLife.players.p1.life = 0
        handleAction(sZeroLife, "p2", { type: "castMagic", handIndex: sZeroLife.players.p2.hand.length - 1, timing: "flash" })
        assert(sZeroLife.players.p1.field.spirits.length === 0, "055-1: ライフ0では残れない")
    }
    {
        // 5d: Lv2『相手のアタックステップ』：「ブロックされない」相手のスピリットのアタックではライフが減らない
        const s = game("u10-055-5d-unblockable")
        putOnField(s, "p1", C055, 2) // Lv2
        advanceToP2Main(s)
        const unblk = putOnField(s, "p2", UNBLOCKABLE_SP, 1)
        handleAction(s, "p2", { type: "nextPhase" }) // attack
        handleAction(s, "p2", { type: "attack", instanceId: unblk.instanceId })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "takeLife" })
        assert(s.players.p1.life === 5, `055-2: Lv2でブロックされない相手スピリットのアタックではライフが減らない（実測: ${s.players.p1.life}）`)

        // 5e: 通常の相手スピリットのアタックではライフが減る／相手の効果ではライフが減る／Lv1ではブロックされないアタックでもライフが減る
        const sNormal = game("u10-055-5e-normal")
        putOnField(sNormal, "p1", C055, 2) // Lv2
        advanceToP2Main(sNormal)
        const norm = putOnField(sNormal, "p2", VANILLA, 1)
        handleAction(sNormal, "p2", { type: "nextPhase" }) // attack
        handleAction(sNormal, "p2", { type: "attack", instanceId: norm.instanceId })
        handleAction(sNormal, "p1", { type: "pass" })
        handleAction(sNormal, "p2", { type: "pass" })
        handleAction(sNormal, "p1", { type: "takeLife" })
        assert(sNormal.players.p1.life === 4, "055-2: 通常の相手スピリットのアタックではライフが減る")

        const sEffect = game("u10-055-5e-effect")
        putOnField(sEffect, "p1", C055, 2) // Lv2
        useFlashMagicAsP2(sEffect, LIFE_DMG_MAG)
        assert(sEffect.players.p1.life === 4, "055-2: 相手の効果によるライフ減少は防がない")

        const sLv1 = game("u10-055-5e-lv1")
        putOnField(sLv1, "p1", C055, 1) // Lv1
        advanceToP2Main(sLv1)
        const unblk1 = putOnField(sLv1, "p2", UNBLOCKABLE_SP, 1)
        handleAction(sLv1, "p2", { type: "nextPhase" }) // attack
        handleAction(sLv1, "p2", { type: "attack", instanceId: unblk1.instanceId })
        handleAction(sLv1, "p1", { type: "pass" })
        handleAction(sLv1, "p2", { type: "pass" })
        handleAction(sLv1, "p1", { type: "takeLife" })
        assert(sLv1.players.p1.life === 4, "055-2: Lv1ではブロックされないアタックでもライフが減る")
    }

    console.log("すべてのチェックに合格しました 🎉（part2396）")
} finally {
    for (const id of SYNTHETIC_IDS) CARD_DB.delete(id)
}
