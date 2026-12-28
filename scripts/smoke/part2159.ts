// smoke パート2159（神話ブレイヴ 1段目：種類の型・合体/分離/交換・合体中の値・hostKinds・combinedBraves 仕分け・validate-cards。docs/design/SAGA_BRAVE.md §6の1・Q1202〜Q1212・Q29236・Q577）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardDataSource } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { leaveGrandwalkerToTrash } from "../../server/src/logic/grandwalker/cores"
import { setCardLookup } from "../../shared/cardDb"
import {
    braveBpBonus,
    braveKindRules,
    instBaseCost,
    instColors,
    instanceSymbolCount,
    isSagaBrave,
    nonGrandwalkerCombinedBraves,
} from "../../shared/rules"
import { braveCombineCandidates, combineOwnBraveCandidates, braveExchangeTargets, canDetachBrave } from "../../shared/summon"
import { validateCards } from "../validate-cards"

// 全体の smoke では先に読まれる画面側のコードがカードの引き先を差し替えるので、テスト用カードを足したサーバー側に戻す（part1553 と同じ）
setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス・コスト2）
const GW_OSIRIS = "BS44-X08" // 創界神オシリス（紫・創界神ネクサス・コスト2）
const ULT_C4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const IMAJIN = "BS35-067" // 炎魔神（赤・異魔神ブレイヴ・左右コスト4以上）
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・通常ブレイヴ・合体条件：バニラ）
const NO_SUMMON_C3 = "BS12-043" // コスト3以下の召喚時効果封じ（Lv2・相手メイン）

const TEST_SPIRIT_C4 = "TEST-SAGA-SPIRIT-C4"
const TEST_SPIRIT_C4_B = "TEST-SAGA-SPIRIT-C4-B"
const TEST_SAGA_APOLLO = "TEST-SAGA-APOLLO"
const TEST_SAGA_ALL = "TEST-SAGA-ALL"

const TEST_IDS = [TEST_SPIRIT_C4, TEST_SPIRIT_C4_B, TEST_SAGA_APOLLO, TEST_SAGA_ALL]

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_SPIRIT_C4, {
        ...base,
        cardId: TEST_SPIRIT_C4,
        name: "テスト合体先スピリットA",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_SPIRIT_C4_B, {
        ...base,
        cardId: TEST_SPIRIT_C4_B,
        name: "テスト合体先スピリットB",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        effect: "",
        effects: [],
    })
    const sagaApollo: CardDataSource = {
        cardId: TEST_SAGA_APOLLO,
        name: "テスト神話ブレイヴ・アポローン専用",
        type: "brave",
        braveKind: "saga",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["神話", "星竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "X",
        limited: false,
        braveConditionText: "コスト4以上",
        braveCondition: { minCost: 4 },
        nexusBraveConditionText: "「アポローン」＆創界神ネクサス",
        nexusBraveCondition: { side: "own", nameIncludes: "アポローン" },
        effect:
            "Lv1『このブレイヴの召喚時』\n自分はデッキから1枚ドローする。\n" +
            "合体条件：コスト4以上\n" +
            "【スピリット合体中】\nこのスピリットをBP+3000する。\n" +
            "【ネクサス合体中】\nフラッシュ『自分のメインステップ』\nターンに1回、自分はデッキから1枚ドローする。",
        effects: [
            {
                id: `${TEST_SAGA_APOLLO}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                action: { type: "draw", count: 1 },
                optional: false,
            },
            {
                id: `${TEST_SAGA_APOLLO}-e2`,
                kind: "aura",
                levels: null,
                whileCombined: true,
                hostKinds: ["spirit"],
                aura: { type: "bp", target: "self", amount: 3000 },
            },
            {
                id: `${TEST_SAGA_APOLLO}-e3`,
                kind: "activated",
                levels: [1],
                timing: "main",
                whileCombined: true,
                hostKinds: ["grandwalker"],
                ability: null,
                oncePerTurn: true,
                action: { type: "draw", count: 1 },
            },
        ],
    }
    const sagaAll: CardData = {
        cardId: TEST_SAGA_ALL,
        name: "テスト神話ブレイヴ・汎用",
        type: "brave",
        braveKind: "saga",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["神話"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "M",
        limited: false,
        braveConditionText: "コスト4以上のスピリット/アルティメット",
        braveCondition: [{ minCost: 4 }, { minCost: 4, kind: "ultimate" }],
        nexusBraveConditionText: "創界神ネクサス",
        nexusBraveCondition: { side: "own" },
        effect: "合体条件：コスト4以上",
        effects: [],
    }
    CARD_DB.set(TEST_SAGA_APOLLO, sagaApollo)
    CARD_DB.set(TEST_SAGA_ALL, sagaAll)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 2): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

registerTestCards()
try {
    console.log("=== 前提: カードと種類の表の機械確認 ===")
    {
        assert(getCard(GW_APOLLO).nexusKind === "grandwalker" && getCard(GW_APOLLO).name.includes("アポローン"), "GW_APOLLOは創界神アポローン")
        assert(getCard(GW_OSIRIS).nexusKind === "grandwalker" && getCard(GW_OSIRIS).name.includes("オシリス"), "GW_OSIRISは創界神オシリス")
        assert(getCard(ULT_C4).type === "ultimate" && getCard(ULT_C4).cost === 4, "ULT_C4はコスト4アルティメット")
        assert(getCard(IMAJIN).braveKind === "imajin", "IMAJINは異魔神ブレイヴ")
        assert(getCard(NORMAL_BRAVE).braveKind === "normal", "NORMAL_BRAVEは通常ブレイヴ")
        assert(braveKindRules(TEST_SAGA_APOLLO).combinesGrandwalker === true && isSagaBrave(TEST_SAGA_APOLLO), "神話ブレイヴは創界神合体可")
        assert(braveKindRules(NORMAL_BRAVE).combinesGrandwalker === false && !isSagaBrave(NORMAL_BRAVE), "通常ブレイヴは創界神合体不可")
        assert(braveKindRules(IMAJIN).combinesGrandwalker === false && !isSagaBrave(IMAJIN), "異魔神ブレイヴは創界神合体不可")
    }

    console.log("=== 1. 合体条件（Q1202・Q1203・Q29236） ===")
    {
        const s = game("q1202")
        const apollo = putGrandwalker(s, "p1", GW_APOLLO, 2)
        const osiris = putGrandwalker(s, "p1", GW_OSIRIS, 2)
        const saga = putSpirit(s, "p1", TEST_SAGA_APOLLO, 1)
        const normal = putSpirit(s, "p1", NORMAL_BRAVE, 1)
        const candsSaga = braveCombineCandidates(s, "p1", TEST_SAGA_APOLLO, { braveInstanceId: saga.instanceId })
        assert(candsSaga.includes(apollo.instanceId), "条件を満たす創界神アポローンが候補に入る")
        assert(!candsSaga.includes(osiris.instanceId), "条件を満たさない創界神オシリスは候補に入らない")
        const candsNormal = braveCombineCandidates(s, "p1", NORMAL_BRAVE, { braveInstanceId: normal.instanceId })
        assert(!candsNormal.includes(apollo.instanceId), "通常ブレイヴは創界神ネクサスを候補にしない")
        assert(
            handleAction(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: osiris.instanceId }) !== null,
            "条件不適合の創界神ネクサスへの合体は弾かれる",
        )
        assert(
            handleAction(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null,
            "条件適合の創界神ネクサスへの合体は通る",
        )
    }

    console.log("=== 2. 合体中の値（Q1204：色・コスト・シンボル加算、BP+は足さない） ===")
    {
        const s = game("q1204")
        const apollo = putGrandwalker(s, "p1", GW_APOLLO, 2)
        const baseCost = instBaseCost(apollo)
        const baseSymbols = instanceSymbolCount(apollo)
        const saga = putSpirit(s, "p1", TEST_SAGA_APOLLO, 1)
        assert(
            handleAction(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null,
            "合体成功",
        )
        assert(instColors(apollo).includes("blue"), "ブレイヴの色（青）が創界神ネクサスに足される")
        assert(instBaseCost(apollo) === baseCost + 3, `コストがブレイヴ分+3される（${instBaseCost(apollo)}）`)
        assert(instanceSymbolCount(apollo) === baseSymbols + 1, `シンボルがブレイヴ分+1される（${instanceSymbolCount(apollo)}）`)
        assert(braveBpBonus(s, s.players.p1, apollo) === 0, "創界神ネクサスにはBP+を足さない（Q1204）")
    }

    console.log("=== 3. 直接合体の召喚ではコアを置けない（Q1206） ===")
    {
        const s = game("q1206-fail")
        const apollo = putGrandwalker(s, "p1", GW_APOLLO, 2)
        s.players.p1.hand = [TEST_SAGA_APOLLO]
        const errCores = handleAction(s, "p1", {
            type: "summon",
            handIndex: 0,
            braveTargetInstanceId: apollo.instanceId,
            cores: 1,
        })
        assert(errCores !== null, "直接合体の召喚で cores:1 指定は弾かれる（Q1206）")
        const errSoul = handleAction(s, "p1", {
            type: "summon",
            handIndex: 0,
            braveTargetInstanceId: apollo.instanceId,
            placeSoulCoreFromReserve: true,
        })
        assert(errSoul !== null, "直接合体の召喚でソウルコア維持置き指定は弾かれる（Q1206）")

        const reserveBefore = s.players.p1.reserve
        const errOk = handleAction(s, "p1", {
            type: "summon",
            handIndex: 0,
            braveTargetInstanceId: apollo.instanceId,
        })
        assert(errOk === null, "コアを置かない直接合体召喚は通る")
        assert(s.players.p1.field.combinedBraves.length === 1, "combinedBraves に入っている")
        assert(s.players.p1.field.combinedBraves[0]!.cores === 0, "ブレイヴ上のコアは0")
        assert(apollo.cores === 2, "創界神ネクサスのコアは増えない")
        assert(s.players.p1.reserve === reserveBefore - 3, "召喚コスト3だけ支払われた")
    }

    console.log("=== 4. スピリット状態からの合体ではコアは全部リザーブへ（Q1207） ===")
    {
        const s = game("q1207-gw")
        const apollo = putGrandwalker(s, "p1", GW_APOLLO, 2)
        const saga = putSpirit(s, "p1", TEST_SAGA_APOLLO, 3)
        s.players.p1.soulCore = { zone: "instance", instanceId: saga.instanceId }
        const reserveBefore = s.players.p1.reserve
        assert(
            handleAction(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null,
            "創界神への合体成功",
        )
        assert(apollo.cores === 2, "創界神ネクサスにはコアが移動しない（Q1207）")
        assert(saga.cores === 0, "ブレイヴ上のコアは0")
        assert(s.players.p1.reserve === reserveBefore + 3, "ブレイヴ上のコア3個すべてリザーブへ（Q1207）")
        const soulZoneAfter: string | undefined = s.players.p1.soulCore?.zone
        assert(soulZoneAfter === "reserve", "ソウルコアもリザーブへ（Q1207）")

        // 対照：スピリットへの合体では従来どおりホストへコアが移動する
        const sSp = game("q1207-sp")
        const host = putSpirit(sSp, "p1", TEST_SPIRIT_C4, 1)
        const saga2 = putSpirit(sSp, "p1", TEST_SAGA_APOLLO, 3)
        sSp.players.p1.soulCore = { zone: "instance", instanceId: saga2.instanceId }
        const reserveBeforeSp = sSp.players.p1.reserve
        assert(
            handleAction(sSp, "p1", { type: "combineBrave", braveInstanceId: saga2.instanceId, hostInstanceId: host.instanceId }) === null,
            "スピリットへの合体成功",
        )
        assert(host.cores === 4, "スピリット合体ではコアがホストへ移動する")
        assert(sSp.players.p1.reserve === reserveBeforeSp, "スピリット合体ではリザーブは増えない")
        assert(sSp.players.p1.soulCore?.zone === "instance" && sSp.players.p1.soulCore.instanceId === host.instanceId, "ソウルコアもスピリットへ移動する")
    }

    console.log("=== 5. 分離のコアは創界神ネクサス以外から（Q1208） ===")
    {
        const s = game("q1208-fail")
        const apollo = putGrandwalker(s, "p1", GW_APOLLO, 5)
        const saga = putSpirit(s, "p1", TEST_SAGA_APOLLO, 1)
        assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null, "合体成功")
        s.players.p1.reserve = 0
        s.players.p1.soulCore = null
        assert(
            handleAction(s, "p1", { type: "detachBrave", braveInstanceId: saga.instanceId }) !== null,
            "創界神の上に5コアあっても他が無ければ分離不可（Q1208）",
        )
        assert(
            handleAction(s, "p1", {
                type: "detachBrave",
                braveInstanceId: saga.instanceId,
                paySources: [{ instanceId: apollo.instanceId, count: 1 }],
            }) !== null,
            "創界神ネクサスを支払い元にした分離は弾かれる（Q1208）",
        )

        s.players.p1.reserve = 1
        assert(canDetachBrave(s, "p1", saga.instanceId), "リザーブに1コアあれば分離可")
        assert(handleAction(s, "p1", { type: "detachBrave", braveInstanceId: saga.instanceId }) === null, "リザーブから分離成功")
        assert(apollo.cores === 5, "分離後も創界神ネクサスのコアは5のまま")
        assert(s.players.p1.reserve === 0, "リザーブから1コア払った")
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === saga.instanceId && sp.cores === 1), "分離したブレイヴが1コアでスピリット状態になる")
    }

    console.log("=== 6. 相手のブレイヴを対象にする効果の対象外（Q1209） ===")
    {
        const s = game("q1209")
        const apollo = putGrandwalker(s, "p2", GW_APOLLO, 2)
        const saga = putSpirit(s, "p2", TEST_SAGA_APOLLO, 1)
        s.turnPlayer = "p2"
        assert(handleAction(s, "p2", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null, "相手側で合体")
        s.turnPlayer = "p1"
        assert(nonGrandwalkerCombinedBraves(s.players.p2).length === 0, "nonGrandwalkerCombinedBraves は創界神合体ブレイヴを含まない")
        resolveAction(s, "p1", null, { type: "removeOneOfAnyType", mode: "destroy", types: ["brave"], count: 1 })
        assert(s.players.p2.field.combinedBraves.some((b) => b.instanceId === saga.instanceId), "創界神合体中のブレイヴは相手のブレイヴ破壊を受けない（Q1209）")

        // 対照：スピリット合体中のブレイヴは破壊される
        const s2 = game("q1209-sp")
        const sp = putSpirit(s2, "p2", TEST_SPIRIT_C4, 1)
        const saga2 = putSpirit(s2, "p2", TEST_SAGA_APOLLO, 1)
        s2.turnPlayer = "p2"
        assert(handleAction(s2, "p2", { type: "combineBrave", braveInstanceId: saga2.instanceId, hostInstanceId: sp.instanceId }) === null, "相手スピリットと合体")
        s2.turnPlayer = "p1"
        assert(nonGrandwalkerCombinedBraves(s2.players.p2).length === 1, "スピリット合体ブレイヴは対象に含まれる")
        resolveAction(s2, "p1", null, { type: "removeOneOfAnyType", mode: "destroy", types: ["brave"], count: 1 })
        assert(s2.players.p2.field.combinedBraves.length === 0, "スピリット合体中のブレイヴは相手のブレイヴ破壊で破壊される")
    }

    console.log("=== 6b. 効果による付け替えの候補に、創界神ネクサスと合体中のブレイヴは出ない（Q1209 と同じ見方） ===")
    {
        const s = game("saga-relink")
        const apollo = putGrandwalker(s, "p1", GW_APOLLO, 2)
        const sp = putSpirit(s, "p1", TEST_SPIRIT_C4, 1)
        const saga = putSpirit(s, "p1", TEST_SAGA_APOLLO, 1)
        const move = { braveFamily: "神話", alsoCombinedBraves: true as const }
        assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null, "創界神ネクサスへ合体")
        assert(combineOwnBraveCandidates(s, "p1", move).length === 0, "創界神ネクサスと合体中は候補に出ない")
        assert(handleAction(s, "p1", { type: "exchangeBrave", braveInstanceId: saga.instanceId, toInstanceId: sp.instanceId }) === null, "スピリットへ交換")
        assert(combineOwnBraveCandidates(s, "p1", move).length === 1, "スピリットと合体中なら候補に出る")
    }

    console.log("=== 7. 直接合体の召喚時効果（Q1210） ===")
    {
        // 相手の場に BS12-043（Lv2・相手メイン：コスト3以下の召喚時効果は発揮しない）
        const sGw = game("q1210-gw")
        putSpirit(sGw, "p2", NO_SUMMON_C3, 4) // Lv2
        const apollo = putGrandwalker(sGw, "p1", GW_APOLLO, 2)
        sGw.players.p1.hand = [TEST_SAGA_APOLLO]
        const handAfterSummonBeforeDraw = 0
        assert(
            handleAction(sGw, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: apollo.instanceId }) === null,
            "創界神へ直接合体召喚成功",
        )
        assert(
            sGw.players.p1.hand.length === handAfterSummonBeforeDraw + 1,
            "創界神への直接合体召喚では、スピリット/ブレイヴ召喚時効果封じを受けず『召喚時』が発揮する（Q1210）",
        )

        // 対照：同じ盤面でスピリットへ直接合体召喚すると召喚時効果は封じられる
        const sSp = game("q1210-sp")
        putSpirit(sSp, "p2", NO_SUMMON_C3, 4) // Lv2
        const sp = putSpirit(sSp, "p1", TEST_SPIRIT_C4, 1)
        sSp.players.p1.hand = [TEST_SAGA_APOLLO]
        assert(
            handleAction(sSp, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: sp.instanceId }) === null,
            "スピリットへ直接合体召喚成功",
        )
        assert(
            sSp.players.p1.hand.length === 0,
            "スピリットへの直接合体召喚では、コスト3以下召喚時効果封じで『召喚時』が発揮しない",
        )
    }

    console.log("=== 8. 疲労状態の引き継ぎ（Q1211） ===")
    {
        // ブレイヴ疲労＋創界神回復 → 疲労
        const s1 = game("q1211-a")
        const apollo1 = putGrandwalker(s1, "p1", GW_APOLLO, 2)
        const saga1 = putSpirit(s1, "p1", TEST_SAGA_APOLLO, 1)
        saga1.isRested = true
        assert(handleAction(s1, "p1", { type: "combineBrave", braveInstanceId: saga1.instanceId, hostInstanceId: apollo1.instanceId }) === null, "合体成功")
        assert(apollo1.isRested === true, "疲労ブレイヴを合体させると創界神ネクサスは疲労状態になる（Q1211）")

        // ブレイヴ回復＋創界神疲労 → 疲労
        const s2 = game("q1211-b")
        const apollo2 = putGrandwalker(s2, "p1", GW_APOLLO, 2)
        apollo2.isRested = true
        const saga2 = putSpirit(s2, "p1", TEST_SAGA_APOLLO, 1)
        assert(handleAction(s2, "p1", { type: "combineBrave", braveInstanceId: saga2.instanceId, hostInstanceId: apollo2.instanceId }) === null, "合体成功")
        assert(apollo2.isRested === true, "疲労創界神に回復ブレイヴを合体させても疲労状態のまま（Q1211）")

        // 両方回復 → 回復
        const s3 = game("q1211-c")
        const apollo3 = putGrandwalker(s3, "p1", GW_APOLLO, 2)
        const saga3 = putSpirit(s3, "p1", TEST_SAGA_APOLLO, 1)
        assert(handleAction(s3, "p1", { type: "combineBrave", braveInstanceId: saga3.instanceId, hostInstanceId: apollo3.instanceId }) === null, "合体成功")
        assert(apollo3.isRested === false, "両方回復なら回復状態のまま")
    }

    console.log("=== 9. スピリット・アルティメット・創界神ネクサス間の直接交換（Q1212） ===")
    {
        const s = game("q1212")
        const apollo = putGrandwalker(s, "p1", GW_APOLLO, 2)
        const osiris = putGrandwalker(s, "p1", GW_OSIRIS, 2)
        const ult = putUltimate(s, "p1", ULT_C4, 1)
        const sp = putSpirit(s, "p1", TEST_SPIRIT_C4, 1)
        const saga = putSpirit(s, "p1", TEST_SAGA_ALL, 1)
        assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null, "初期合体")

        const targetsFromGw = braveExchangeTargets(s, "p1", saga.instanceId)
        assert(targetsFromGw.includes(ult.instanceId) && targetsFromGw.includes(sp.instanceId) && targetsFromGw.includes(osiris.instanceId), "交換候補にアルティメット・スピリット・他創界神がすべて入る")
        assert(handleAction(s, "p1", { type: "exchangeBrave", braveInstanceId: saga.instanceId, toInstanceId: ult.instanceId }) === null, "創界神→アルティメット直接交換（Q1212）")
        assert((apollo.braveRefs ?? []).length === 0 && (ult.braveRefs ?? []).some((r) => r.instanceId === saga.instanceId), "参照がアルティメットへ移った")
        assert(handleAction(s, "p1", { type: "exchangeBrave", braveInstanceId: saga.instanceId, toInstanceId: sp.instanceId }) === null, "アルティメット→スピリット直接交換")
        assert(handleAction(s, "p1", { type: "exchangeBrave", braveInstanceId: saga.instanceId, toInstanceId: osiris.instanceId }) === null, "スピリット→創界神直接交換（Q1212）")
        assert((osiris.braveRefs ?? []).some((r) => r.instanceId === saga.instanceId), "参照がオシリスへ移った")

        // 条件不適合の交換は不可
        const sFail = game("q1212-fail")
        const apollo2 = putGrandwalker(sFail, "p1", GW_APOLLO, 2)
        const osiris2 = putGrandwalker(sFail, "p1", GW_OSIRIS, 2)
        const sagaAp = putSpirit(sFail, "p1", TEST_SAGA_APOLLO, 1)
        assert(handleAction(sFail, "p1", { type: "combineBrave", braveInstanceId: sagaAp.instanceId, hostInstanceId: apollo2.instanceId }) === null, "アポローンへ合体")
        assert(!braveExchangeTargets(sFail, "p1", sagaAp.instanceId).includes(osiris2.instanceId), "条件を満たさないオシリスは交換候補に入らない")
        assert(handleAction(sFail, "p1", { type: "exchangeBrave", braveInstanceId: sagaAp.instanceId, toInstanceId: osiris2.instanceId }) !== null, "条件不適合の交換は弾かれる")
    }

    console.log("=== 10. 異魔神ブレイヴと同時に合体できない（Q577） ===")
    {
        const s = game("q577")
        const sp = putSpirit(s, "p1", TEST_SPIRIT_C4, 1)
        const imajin = putSpirit(s, "p1", IMAJIN, 1)
        const saga = putSpirit(s, "p1", TEST_SAGA_ALL, 1)
        assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: imajin.instanceId, hostInstanceId: sp.instanceId }) === null, "異魔神を先に合体")
        assert(
            !braveCombineCandidates(s, "p1", TEST_SAGA_ALL, { braveInstanceId: saga.instanceId }).includes(sp.instanceId),
            "異魔神と合体済みのスピリットは神話ブレイヴの候補に入らない（Q577）",
        )
        assert(
            handleAction(s, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: sp.instanceId }) !== null,
            "異魔神と合体済みのスピリットへ神話ブレイヴは合体できない（Q577）",
        )

        // 逆順：神話ブレイヴが先でも異魔神は合体できない
        const sRev = game("q577-rev")
        const sp2 = putSpirit(sRev, "p1", TEST_SPIRIT_C4, 1)
        const imajin2 = putSpirit(sRev, "p1", IMAJIN, 1)
        const saga2 = putSpirit(sRev, "p1", TEST_SAGA_ALL, 1)
        assert(handleAction(sRev, "p1", { type: "combineBrave", braveInstanceId: saga2.instanceId, hostInstanceId: sp2.instanceId }) === null, "神話ブレイヴを先に合体")
        assert(
            handleAction(sRev, "p1", { type: "combineBrave", braveInstanceId: imajin2.instanceId, hostInstanceId: sp2.instanceId }) !== null,
            "神話ブレイヴと合体済みのスピリットへ異魔神は合体できない（Q577）",
        )
    }

    console.log("=== 11. 合体先の創界神ネクサスが離れるとき（§2 最終行） ===")
    {
        // リザーブにコアあり → 残す選択でスピリット状態に残る
        const sKeep = game("gw-leave-keep", true)
        const apollo = putGrandwalker(sKeep, "p1", GW_APOLLO, 3)
        const saga = putSpirit(sKeep, "p1", TEST_SAGA_APOLLO, 1)
        assert(handleAction(sKeep, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null, "合体成功")
        sKeep.players.p1.reserve = 2
        assert(leaveGrandwalkerToTrash(sKeep, "p1", apollo, "テスト破壊"), "創界神ネクサス破壊")
        assert(sKeep.pendingChoice?.braveKeep !== undefined, "ブレイヴを残すかの選択待ちが出る")
        assert(handleAction(sKeep, "p1", { type: "resolveChoice", option: "残す" }) === null, "残すを選択")
        assert(sKeep.players.p1.trashCards.includes(GW_APOLLO), "創界神ネクサスはトラッシュへ")
        assert(sKeep.players.p1.field.spirits.some((sp) => sp.instanceId === saga.instanceId && sp.cores === 1), "ブレイヴはリザーブのコアで場に残る")
        assert(sKeep.players.p1.reserve === 1, "リザーブから1コア消費")

        // リザーブ0・他フィールド0（創界神にコアがあっても）→ 残せずトラッシュへ
        const sTrash = game("gw-leave-trash", true)
        const apollo2 = putGrandwalker(sTrash, "p1", GW_APOLLO, 5)
        const saga2 = putSpirit(sTrash, "p1", TEST_SAGA_APOLLO, 1)
        assert(handleAction(sTrash, "p1", { type: "combineBrave", braveInstanceId: saga2.instanceId, hostInstanceId: apollo2.instanceId }) === null, "合体成功")
        sTrash.players.p1.reserve = 0
        sTrash.players.p1.soulCore = null
        assert(leaveGrandwalkerToTrash(sTrash, "p1", apollo2, "テスト破壊"), "創界神ネクサス破壊")
        assert(sTrash.pendingChoice === null, "払えるコアが無いので選択待ちは出ない")
        assert(sTrash.players.p1.trashCards.includes(GW_APOLLO) && sTrash.players.p1.trashCards.includes(TEST_SAGA_APOLLO), "ブレイヴもトラッシュへ置かれる")
    }

    console.log("=== 12. hostKinds による【スピリット合体中】／【ネクサス合体中】の出し分け ===")
    {
        // 創界神合体中：hostKinds:["grandwalker"] は起動でき、hostKinds:["spirit"] は効かない
        const sGw = game("hostkinds-gw")
        const apollo = putGrandwalker(sGw, "p1", GW_APOLLO, 2)
        const saga = putSpirit(sGw, "p1", TEST_SAGA_APOLLO, 1)
        assert(handleAction(sGw, "p1", { type: "combineBrave", braveInstanceId: saga.instanceId, hostInstanceId: apollo.instanceId }) === null, "創界神へ合体")
        const handBefore = sGw.players.p1.hand.length
        assert(
            handleAction(sGw, "p1", { type: "activateAbility", instanceId: saga.instanceId, effectId: `${TEST_SAGA_APOLLO}-e3` }) === null,
            "創界神合体中は hostKinds:[\"grandwalker\"] の起動効果が使える",
        )
        assert(sGw.players.p1.hand.length === handBefore + 1, "1枚ドローした")

        // スピリット合体中：hostKinds:["spirit"] のBP+3000が効き、hostKinds:["grandwalker"] の起動効果は使えない
        const sSp = game("hostkinds-sp")
        const sp = putSpirit(sSp, "p1", TEST_SPIRIT_C4, 1) // 素BP4000
        const saga2 = putSpirit(sSp, "p1", TEST_SAGA_APOLLO, 1) // 合体時BP+4000 + スピリット合体中BP+3000
        assert(handleAction(sSp, "p1", { type: "combineBrave", braveInstanceId: saga2.instanceId, hostInstanceId: sp.instanceId }) === null, "スピリットへ合体")
        assert(effectiveBp(sSp, "p1", sp) === 4000 + 4000 + 3000, `スピリット合体中は hostKinds:[\"spirit\"] のBP+3000が効く（${effectiveBp(sSp, "p1", sp)}）`)
        assert(
            handleAction(sSp, "p1", { type: "activateAbility", instanceId: saga2.instanceId, effectId: `${TEST_SAGA_APOLLO}-e3` }) !== null,
            "スピリット合体中は hostKinds:[\"grandwalker\"] の起動効果は使えない",
        )
    }

    console.log("=== 13. validateCards の神話ブレイヴ検査（§5 の2） ===")
    {
        const validCard = getCard(TEST_SAGA_APOLLO)
        const validIssues = validateCards([validCard])
        assert(validIssues.length === 0, `正しい神話ブレイヴは検査を通る（${JSON.stringify(validIssues)}）`)

        // whileCombined に hostKinds が無い
        const missingHostKinds = JSON.parse(JSON.stringify(validCard)) as CardData
        delete (missingHostKinds.effects[1] as unknown as Record<string, unknown>)["hostKinds"]
        assert(validateCards([missingHostKinds]).some((i) => i.message.includes("hostKinds")), "hostKinds 欠落を落とす")

        // 見出しと hostKinds の食い違い
        const headingMismatch = JSON.parse(JSON.stringify(validCard)) as CardData
        headingMismatch.effect = "合体条件：コスト4以上\n【スピリット合体中】\nこのスピリットをBP+3000する。"
        assert(validateCards([headingMismatch]).some((i) => i.message.includes("grandwalker")), "見出し【ネクサス合体中】欠落を落とす")

        // 系統「神話」なのに braveKind が normal
        const wrongKind = JSON.parse(JSON.stringify(validCard)) as unknown as Record<string, unknown>
        wrongKind["braveKind"] = "normal"
        assert(validateCards([wrongKind as unknown as CardData]).some((i) => i.message.includes("braveKind")), "系統「神話」と braveKind の食い違いを落とす")
    }

    console.log("=== 14. 既存のスピリット合体の非退行確認 ===")
    {
        const s = game("spirit-regression")
        const spA = putSpirit(s, "p1", TEST_SPIRIT_C4, 1)
        const spB = putSpirit(s, "p1", TEST_SPIRIT_C4_B, 1)
        const br = putSpirit(s, "p1", NORMAL_BRAVE, 2)
        assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: br.instanceId, hostInstanceId: spA.instanceId }) === null, "通常ブレイヴの合体成功")
        assert(spA.cores === 3, "通常ブレイヴ合体でコアがスピリットへ移動")
        assert(handleAction(s, "p1", { type: "exchangeBrave", braveInstanceId: br.instanceId, toInstanceId: spB.instanceId }) === null, "スピリット間の交換成功")
        assert((spB.braveRefs ?? []).some((r) => r.instanceId === br.instanceId), "スピリットBへ移った")
        assert(handleAction(s, "p1", { type: "detachBrave", braveInstanceId: br.instanceId }) === null, "通常ブレイヴの分離成功")
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === br.instanceId), "スピリット状態に戻った")
    }
} finally {
    for (const id of TEST_IDS) CARD_DB.delete(id)
}

console.log("すべてのチェックに合格しました 🎉（part2159）")
