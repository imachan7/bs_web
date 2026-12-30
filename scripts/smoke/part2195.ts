// smoke パート2195（WS-1 CardPick.sagaOnly ＆ BS48-gw05 5枚・SD48-gw04 3枚）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import type { CardDataSource } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { matchesPick as sharedMatchesPick } from "../../shared/rules/cardPick"
import { matchesPick as serverMatchesPick } from "../../server/src/logic/actions/revealAction"
import { effectiveCost } from "../../shared/cost"
import { instHasColor } from "../../shared/rules/level"

setCardLookup(getCard)

const BS48_012 = "BS48-012" // 無双龍マ・ブゥ -人態-（赤・コスト6・スピリット）
const BS48_023 = "BS48-023" // 魔界騎士ベルドゴーン（紫・コスト5・スピリット）
const BS48_029 = "BS48-029" // カタカリドラゴン（紫・コスト6・スピリット）
const BS48_055 = "BS48-055" // 神華の妖精ガーベラ（黄・コスト6・スピリット）
const BS48_RV007 = "BS48-RV007" // ブレイヴドロー（赤・コスト4・マジック）
const SD48_002 = "SD48-002" // 仙龍シュローカ（赤・コスト3・スピリット）
const SD48_005 = "SD48-005" // 四拳龍ムドラー（赤・コスト4・スピリット）
const SD48_008 = "SD48-008" // 古龍隊長ソルカットゥ（赤・コスト5・スピリット）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・通常ブレイヴ）
const IMAJIN_BRAVE = "BS35-067" // 炎魔神（赤・異魔神ブレイヴ）
const GW_RED = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫・創界神ネクサス）
const ULT_C4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット）
const MAKAI_SPIRIT = "BS02-022" // 魔界侯爵コキュートス（紫・コスト5・「魔界」含む）
const GAKUZOKU = "BS02-053" // 妖精ターニャ（黄・系統：楽族）
const ON_DESTROY_DRAW = "BS01-042" // 破壊時3ドローのスピリット

// テスト用カード（神話ブレイヴ本体・ブラフマーネクサス・重複枠・耐性持ち等）
const TEST_SAGA = "TEST-P2195-SAGA" // 神話ブレイヴ（系統：神話・古竜、コスト4以上＆創界神合体可）
const TEST_SAGA_NO_FAM = "TEST-P2195-SAGA-NOFAM" // 神話ブレイヴだが系統「神話」を持たない（Q29236確認用）
const TEST_FAM_ONLY_SPIRIT = "TEST-P2195-FAM-SPIRIT" // 系統「神話」を持つだけのスピリット（Q29236確認用）
const TEST_FAM_ONLY_BRAVE = "TEST-P2195-FAM-BRAVE" // 系統「神話」を持つだけの通常ブレイヴ（Q29236確認用）
const TEST_BRAHMA_NEXUS = "TEST-P2195-BRAHMA-NEX" // ネクサスカードの「ブラフマー」
const TEST_BRAHMA_SPIRIT = "TEST-P2195-BRAHMA-SP" // スピリットカードの「ブラフマー」（ネクサス枠不一致）
const TEST_GEN_CARD = "TEST-P2195-GEN" // 「ジェネレイター」を含む通常カード
const TEST_GEN_SAGA = "TEST-P2195-GEN-SAGA" // 「ジェネレイター」かつ神話ブレイヴ（1枚を2枠に使わない確認用）
const TEST_BIG_BP = "TEST-P2195-BIGBP" // BP15000・バニラ（BP10000/12000超過確認用）
const TEST_PURPLE_ARMOR = "TEST-P2195-PARMOR" // 【装甲：紫】持ちスピリット（BS48-029無色破壊確認用）

const TEST_IDS = [
    TEST_SAGA,
    TEST_SAGA_NO_FAM,
    TEST_FAM_ONLY_SPIRIT,
    TEST_FAM_ONLY_BRAVE,
    TEST_BRAHMA_NEXUS,
    TEST_BRAHMA_SPIRIT,
    TEST_GEN_CARD,
    TEST_GEN_SAGA,
    TEST_BIG_BP,
    TEST_PURPLE_ARMOR,
]

function registerTestCards(): void {
    const base = getCard(VANILLA)
    const sagaBase: CardDataSource = {
        cardId: TEST_SAGA,
        name: "テスト神話ブレイヴ",
        type: "brave",
        braveKind: "saga",
        colors: ["red"],
        cost: 4,
        reduction: ["red"],
        family: ["神話", "古竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        braveConditionText: "コスト4以上",
        braveCondition: { minCost: 4 },
        nexusBraveConditionText: "創界神ネクサス",
        nexusBraveCondition: { side: "own" },
        effect: "合体条件：コスト4以上\n合体条件：創界神ネクサス",
        effects: [],
    }
    CARD_DB.set(TEST_SAGA, sagaBase)
    CARD_DB.set(TEST_SAGA_NO_FAM, {
        ...sagaBase,
        cardId: TEST_SAGA_NO_FAM,
        name: "テスト神話ブレイヴ・系統なし",
        family: ["古竜"],
    })
    CARD_DB.set(TEST_FAM_ONLY_SPIRIT, {
        ...base,
        cardId: TEST_FAM_ONLY_SPIRIT,
        name: "テスト神話系統スピリット",
        family: ["神話"],
    })
    const normalBraveBase = getCard(NORMAL_BRAVE)
    CARD_DB.set(TEST_FAM_ONLY_BRAVE, {
        ...normalBraveBase,
        cardId: TEST_FAM_ONLY_BRAVE,
        name: "テスト神話系統通常ブレイヴ",
        family: ["神話"],
    })
    CARD_DB.set(TEST_BRAHMA_NEXUS, {
        cardId: TEST_BRAHMA_NEXUS,
        name: "創界神ブラフマー・テスト",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_BRAHMA_SPIRIT, {
        ...base,
        cardId: TEST_BRAHMA_SPIRIT,
        name: "ブラフマーの使い・テスト",
    })
    CARD_DB.set(TEST_GEN_CARD, {
        ...base,
        cardId: TEST_GEN_CARD,
        name: "テスト・ジェネレイター",
    })
    CARD_DB.set(TEST_GEN_SAGA, {
        ...sagaBase,
        cardId: TEST_GEN_SAGA,
        name: "神話ジェネレイター・テスト",
    })
    CARD_DB.set(TEST_BIG_BP, {
        ...base,
        cardId: TEST_BIG_BP,
        name: "テスト高BPスピリット",
        cost: 6,
        levels: [{ level: 1, cores: 1, bp: 15000 }],
    })
    CARD_DB.set(TEST_PURPLE_ARMOR, {
        ...base,
        cardId: TEST_PURPLE_ARMOR,
        name: "テスト紫装甲スピリット",
        colors: ["white"],
        cost: 4,
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        effect: "Lv1【装甲：紫】",
        effects: [
            {
                id: `${TEST_PURPLE_ARMOR}-e1`,
                kind: "keyword",
                keyword: "armor",
                levels: [1],
                colors: ["purple"],
            },
        ],
    })
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 2): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId = TEST_SAGA): void {
    const br = putSpirit(s, pid, braveCardId, 1)
    const err = handleAction(s, pid, { type: "combineBrave", braveInstanceId: br.instanceId, hostInstanceId: host.instanceId })
    assert(err === null, `事前合体が成立する: ${err}`)
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle; i++) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス成立")
    }
}

try {
    registerTestCards()

    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(BS48_012).name === "無双龍マ・ブゥ -人態-" && getCard(BS48_012).type === "spirit", "BS48-012 確認")
        assert(getCard(BS48_023).name === "魔界騎士ベルドゴーン" && getCard(BS48_023).type === "spirit", "BS48-023 確認")
        assert(getCard(BS48_029).name === "カタカリドラゴン" && getCard(BS48_029).type === "spirit", "BS48-029 確認")
        assert(getCard(BS48_055).name === "神華の妖精ガーベラ" && getCard(BS48_055).type === "spirit", "BS48-055 確認")
        assert(getCard(BS48_RV007).name === "ブレイヴドロー" && getCard(BS48_RV007).type === "magic", "BS48-RV007 確認")
        assert(getCard(SD48_002).name === "仙龍シュローカ" && getCard(SD48_002).type === "spirit", "SD48-002 確認")
        assert(getCard(SD48_005).name === "四拳龍ムドラー" && getCard(SD48_005).type === "spirit", "SD48-005 確認")
        assert(getCard(SD48_008).name === "古龍隊長ソルカットゥ" && getCard(SD48_008).type === "spirit", "SD48-008 確認")
        assert(getCard(MAKAI_SPIRIT).name.includes("魔界"), "MAKAI_SPIRIT 確認")
        assert(getCard(GAKUZOKU).family.includes("楽族"), "GAKUZOKU 確認")
        assert(getCard(ON_DESTROY_DRAW).effect.includes("破壊時") && getCard(ON_DESTROY_DRAW).effect.includes("3枚ドロー"), "ON_DESTROY_DRAW 確認")
    }

    console.log("=== 1. WS-1: CardPick.sagaOnly（shared / server 両方の matchesPick） ===")
    {
        const pick = { cardType: "brave" as const, sagaOnly: true as const }
        const pickOnly = { sagaOnly: true as const }
        for (const [label, fn] of [
            ["shared", sharedMatchesPick],
            ["server", serverMatchesPick],
        ] as const) {
            assert(fn(TEST_SAGA, pick) === true, `${label}: 神話ブレイヴは sagaOnly に一致`)
            assert(fn(TEST_SAGA_NO_FAM, pick) === true, `${label}: 系統「神話」が無くても braveKind:saga なら一致（Q29236）`)
            assert(fn(NORMAL_BRAVE, pick) === false, `${label}: 通常ブレイヴは不一致`)
            assert(fn(IMAJIN_BRAVE, pick) === false, `${label}: 異魔神ブレイヴは不一致`)
            assert(fn(TEST_FAM_ONLY_BRAVE, pick) === false, `${label}: 系統「神話」を持つだけの通常ブレイヴは不一致（Q29236）`)
            assert(fn(TEST_FAM_ONLY_SPIRIT, pickOnly) === false, `${label}: 系統「神話」を持つだけのスピリットは不一致（Q29236）`)
        }
    }

    console.log("=== 2. BS48-012 無双龍マ・ブゥ -人態-（e1・e2） ===")
    {
        // 2-1. e1 動く（スピリット状態で神話ブレイヴ召喚→BP10000以下すべて同時破壊＋破壊数ドロー）
        const s = game("012-e1-spirit", true)
        s.players.p1.hand = [BS48_012, TEST_SAGA]
        const opp1 = putSpirit(s, "p2", VANILLA, 1) // BP1000
        const opp2 = putSpirit(s, "p2", VANILLA, 1) // BP1000
        const oppBig = putSpirit(s, "p2", TEST_BIG_BP, 1) // BP15000（残る）
        const deckBefore = s.players.p1.deck.length
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "012召喚成立")
        assert(s.pendingChoice?.kind === "card", `012-e1: 手札の神話ブレイヴ選択待ち（実際=${s.pendingChoice?.kind}）`)
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! }) === null, "神話ブレイヴ選択")
        // スピリット状態／直接合体の選択（スキップ＝合体せずスピリット状態で召喚）
        if (s.pendingChoice?.kind === "target") {
            assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "スピリット状態で召喚")
        }
        if (s.pendingChoice?.kind === "option") {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "神話ブレイヴ配置コア決定")
        }
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "012-e1: BP10000以下1体目を破壊")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "012-e1: BP10000以下2体目を破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "012-e1: BP15000は残る")
        assert(s.players.p1.deck.length === deckBefore - 2, "012-e1: 破壊した2体ぶん2枚ドロー")

        // 2-2. e1 動く（創界神ネクサスへ直接合体召喚）
        const sGw = game("012-e1-gw", true)
        const gw = putGw(sGw, "p1", GW_RED, 2)
        sGw.players.p1.hand = [BS48_012, TEST_SAGA]
        putSpirit(sGw, "p2", VANILLA, 1)
        assert(handleAction(sGw, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "012召喚（創界神合体）")
        assert(sGw.pendingChoice?.kind === "card", "神話ブレイヴ選択待ち")
        assert(handleAction(sGw, "p1", { type: "resolveChoice", cardIndex: sGw.pendingChoice!.cardIndices![0]! }) === null, "神話ブレイヴ選択")
        assert(sGw.pendingChoice?.kind === "target" && sGw.pendingChoice.candidates.includes(gw.instanceId), "創界神が直接合体候補に含まれる")
        assert(handleAction(sGw, "p1", { type: "resolveChoice", instanceId: gw.instanceId }) === null, "創界神へ直接合体")
        if (sGw.pendingChoice?.kind === "option") {
            assert(handleAction(sGw, "p1", { type: "resolveChoice", option: sGw.pendingChoice.options![0]! }) === null, "創界神合体時の配置コア決定")
        }
        assert((gw.braveRefs ?? []).length === 1, "012-e1: 創界神ネクサスに直接合体した")
        assert(sGw.players.p2.field.spirits.length === 0, "012-e1: 創界神合体召喚後も破壊が続く")

        // 2-3. e1 動く（スピリットへ直接合体召喚）
        const sComb = game("012-e1-comb", true)
        sComb.players.p1.hand = [BS48_012, TEST_SAGA]
        putSpirit(sComb, "p2", VANILLA, 1)
        assert(handleAction(sComb, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "012召喚（直接合体）")
        const mabu = sComb.players.p1.field.spirits.find((x) => x.cardId === BS48_012)!
        assert(handleAction(sComb, "p1", { type: "resolveChoice", cardIndex: sComb.pendingChoice!.cardIndices![0]! }) === null, "神話ブレイヴ選択")
        assert(sComb.pendingChoice?.kind === "target" && sComb.pendingChoice.candidates.includes(mabu.instanceId), "マ・ブゥが直接合体候補に含まれる")
        assert(handleAction(sComb, "p1", { type: "resolveChoice", instanceId: mabu.instanceId }) === null, "マ・ブゥへ直接合体")
        if (sComb.pendingChoice?.kind === "option") {
            assert(handleAction(sComb, "p1", { type: "resolveChoice", option: sComb.pendingChoice.options![0]! }) === null, "直接合体時の配置コア決定")
        }
        assert((mabu.braveRefs ?? []).length === 1, "012-e1: スピリットに直接合体した")
        assert(sComb.players.p2.field.spirits.length === 0, "012-e1: 直接合体召喚後も破壊が続く")

        // 2-4. e1 動かない（通常ブレイヴのみ／召喚辞退時は破壊もドローもしない）
        const sNo = game("012-e1-no", true)
        sNo.players.p1.hand = [BS48_012, NORMAL_BRAVE]
        putSpirit(sNo, "p2", VANILLA, 1)
        const dNo = sNo.players.p1.deck.length
        assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "通常ブレイヴのみ時の召喚")
        assert(sNo.pendingChoice === null, "通常ブレイヴしか無ければ候補なしでスキップ")
        assert(sNo.players.p2.field.spirits.length === 1 && sNo.players.p1.deck.length === dNo, "召喚できなければ破壊もドローもしない")

        const sDecl = game("012-e1-decline", true)
        sDecl.players.p1.hand = [BS48_012, TEST_SAGA]
        putSpirit(sDecl, "p2", VANILLA, 1)
        const dDecl = sDecl.players.p1.deck.length
        assert(handleAction(sDecl, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "辞退テスト召喚")
        assert(sDecl.pendingChoice?.kind === "card", "選択待ち")
        assert(handleAction(sDecl, "p1", { type: "resolveChoice" }) === null, "神話ブレイヴ召喚を辞退")
        assert(sDecl.players.p2.field.spirits.length === 1 && sDecl.players.p1.deck.length === dDecl, "辞退時は破壊もドローもしない")

        // 2-5. e2 動く（【合体中】Lv2アタック→バトル終了時に相手ライフ1減）
        const s2 = game("012-e2-ok")
        const sp2 = putSpirit(s2, "p1", BS48_012, 3) // Lv2 (3コア)
        combineBrave(s2, "p1", sp2)
        const oppBlocker = putSpirit(s2, "p2", VANILLA, 1) // ブロックされてもバトル勝利し、バトル終了時効果でライフ1減
        s2.players.p2.life = 5
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "012アタック")
        passFlash(s2)
        assert(handleAction(s2, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null, "ブロック")
        passFlash(s2)
        assert(s2.players.p2.life === 4, "012-e2: 合体中Lv2アタックのバトル終了時に相手ライフが1減る")

        // 2-6. e2 動かない（非合体時・合体中Lv1）
        const s2NoComb = game("012-e2-nocomb")
        const sp2nc = putSpirit(s2NoComb, "p1", BS48_012, 3) // 非合体Lv2
        const oppBl2 = putSpirit(s2NoComb, "p2", VANILLA, 1)
        s2NoComb.players.p2.life = 5
        assert(handleAction(s2NoComb, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2NoComb, "p1", { type: "attack", instanceId: sp2nc.instanceId }) === null, "非合体アタック")
        passFlash(s2NoComb)
        assert(handleAction(s2NoComb, "p2", { type: "block", instanceId: oppBl2.instanceId }) === null, "ブロック")
        passFlash(s2NoComb)
        assert(s2NoComb.players.p2.life === 5, "012-e2: 非合体ではライフが減らない")

        const s2Lv1 = game("012-e2-lv1")
        const sp2lv1 = putSpirit(s2Lv1, "p1", BS48_012, 1) // Lv1 (1コア)
        combineBrave(s2Lv1, "p1", sp2lv1)
        sp2lv1.cores = 2 // Lv1 (3コア未満)
        refreshLevelAsOverrides(s2Lv1)
        const oppBl3 = putSpirit(s2Lv1, "p2", VANILLA, 1)
        s2Lv1.players.p2.life = 5
        assert(handleAction(s2Lv1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2Lv1, "p1", { type: "attack", instanceId: sp2lv1.instanceId }) === null, "Lv1アタック")
        passFlash(s2Lv1)
        assert(handleAction(s2Lv1, "p2", { type: "block", instanceId: oppBl3.instanceId }) === null, "ブロック")
        passFlash(s2Lv1)
        assert(s2Lv1.players.p2.life === 5, "012-e2: 合体中Lv1ではライフが減らない")
    }

    console.log("=== 3. BS48-023 魔界騎士ベルドゴーン（e1・e2・e3） ===")
    {
        // 3-1. e1 動く（自分の効果で「魔界」破壊時もトラッシュからコスト支払いで召喚可）
        const s = game("023-e1-own", true)
        s.players.p1.trashCards = [BS48_023]
        const makai = putSpirit(s, "p1", MAKAI_SPIRIT, 1)
        const resBefore = s.players.p1.reserve
        // 自分の効果で破壊
        destroySpirit(s, "p1", makai.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
        assert(s.pendingChoice?.kind === "option", `023-e1: 魔界破壊時にトラッシュからの召喚確認が出る（実際=${s.pendingChoice?.kind}）`)
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "023-e1 召喚承諾")
        if (s.pendingChoice?.kind === "option") {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "023-e1 維持コア選択")
        }
        assert(s.players.p1.field.spirits.some((x) => x.cardId === BS48_023), "023-e1: トラッシュから召喚された")
        assert(s.players.p1.reserve < resBefore, "023-e1: コストを支払って召喚された")

        // 3-2. e1 動かない（魔界を含まないスピリット破壊／コア不足）
        const sNoName = game("023-e1-noname", true)
        sNoName.players.p1.trashCards = [BS48_023]
        const van = putSpirit(sNoName, "p1", VANILLA, 1)
        destroySpirit(sNoName, "p1", van.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(sNoName.pendingChoice === null && !sNoName.players.p1.field.spirits.some((x) => x.cardId === BS48_023), "023-e1: 非魔界スピリット破壊では誘発しない")

        const sNoCore = game("023-e1-nocore")
        sNoCore.players.p1.trashCards = [BS48_023]
        sNoCore.players.p1.reserve = 0
        const makai2 = putSpirit(sNoCore, "p1", MAKAI_SPIRIT, 1)
        destroySpirit(sNoCore, "p1", makai2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(!sNoCore.players.p1.field.spirits.some((x) => x.cardId === BS48_023), "023-e1: コストを払えないときは召喚できない")

        // 3-3. e2 動く（疲労相手破壊→手札の神話ブレイヴ無償召喚）＆ 動かない（回復相手のみ／通常ブレイヴのみ）
        const s2 = game("023-e2-ok")
        s2.players.p1.hand = [BS48_023, TEST_SAGA]
        const oppRested = putSpirit(s2, "p2", VANILLA, 1, true)
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "023召喚")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "023-e2: 疲労相手を破壊")
        assert(s2.players.p1.hand.length === 0, "023-e2: 破壊できたので手札の神話ブレイヴを召喚した")

        const s2NoTarget = game("023-e2-notarget")
        s2NoTarget.players.p1.hand = [BS48_023, TEST_SAGA]
        putSpirit(s2NoTarget, "p2", VANILLA, 1, false) // 回復状態
        assert(handleAction(s2NoTarget, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "023召喚（疲労相手なし）")
        assert(s2NoTarget.players.p1.hand.includes(TEST_SAGA), "023-e2: 破壊できなければ神話ブレイヴは召喚できない")

        const s2Normal = game("023-e2-normal")
        s2Normal.players.p1.hand = [BS48_023, NORMAL_BRAVE]
        putSpirit(s2Normal, "p2", VANILLA, 1, true)
        assert(handleAction(s2Normal, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "023召喚（通常ブレイヴのみ）")
        assert(s2Normal.players.p1.hand.includes(NORMAL_BRAVE), "023-e2: 通常ブレイヴは召喚できない")

        // 3-4. e3 動く（Lv2破壊時に相手創界神2つからコア合計2個ボイドへ）＆ 動かない（Lv1）
        const s3 = game("023-e3-ok")
        const b23 = putSpirit(s3, "p1", BS48_023, 2) // Lv2 (2コア)
        const ogw1 = putGw(s3, "p2", GW_RED, 1)
        const ogw2 = putGw(s3, "p2", GW_PURPLE, 1)
        destroySpirit(s3, "p1", b23.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(ogw1.cores === 0 && ogw2.cores === 0, "023-e3: Lv2破壊時、相手創界神2つから計2個をボイドへ")

        const s3Lv1 = game("023-e3-lv1")
        const b23Lv1 = putSpirit(s3Lv1, "p1", BS48_023, 1) // Lv1
        const ogw3 = putGw(s3Lv1, "p2", GW_RED, 2)
        destroySpirit(s3Lv1, "p1", b23Lv1.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
        assert(ogw3.cores === 2, "023-e3: Lv1破壊時は不発")
    }

    console.log("=== 4. BS48-029 カタカリドラゴン（e1・e2） ===")
    {
        // 4-1. e1 動く（神話ブレイヴ召喚→無色化→紫装甲持ちコア3個以上を破壊、無色シンボル軽減不可 Q7708）
        const s = game("029-e1-ok")
        s.players.p1.hand = [BS48_029, TEST_SAGA]
        const oppArmor = putSpirit(s, "p2", TEST_PURPLE_ARMOR, 3) // 紫装甲・コア3個
        const opp2Cores = putSpirit(s, "p2", VANILLA, 2) // コア2個（対象外）
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "029召喚")
        const katakari = s.players.p1.field.spirits.find((x) => x.cardId === BS48_029)!
        assert(!instHasColor(katakari, "purple"), "029-e1: このターンの間、無色として扱う")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppArmor.instanceId), "029-e1: 無色効果なので紫装甲持ちのコア3個以上を破壊できる")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp2Cores.instanceId), "029-e1: コア2個以下は破壊されない")
        // Q7708: 無色シンボルは紫の軽減に使えない
        // カタカリのみ（ブレイヴは赤なので紫軽減は0のはず）
        const costPurple = effectiveCost(s, "p1", getCard(MAKAI_SPIRIT)) // コスト5(紫3)
        assert(costPurple === 5, `029-e1 Q7708: 無色化したシンボルは紫軽減に使えない（実際=${costPurple}）`)

        // 4-2. e1 動かない（召喚辞退時は無色化も破壊もしない）
        const sDecl = game("029-e1-decl", true)
        sDecl.players.p1.hand = [BS48_029, TEST_SAGA]
        const opp3 = putSpirit(sDecl, "p2", VANILLA, 3)
        assert(handleAction(sDecl, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "029召喚（辞退）")
        assert(handleAction(sDecl, "p1", { type: "resolveChoice" }) === null, "召喚辞退")
        const kDecl = sDecl.players.p1.field.spirits.find((x) => x.cardId === BS48_029)!
        assert(instHasColor(kDecl, "purple"), "029-e1: 辞退時は紫のまま")
        assert(sDecl.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "029-e1: 辞退時は破壊しない")

        // 4-3. e2 動く（合体中Lv2アタック時、手札2枚裏向き手元置きで4ドロー）
        const s2 = game("029-e2-ok")
        const k2 = putSpirit(s2, "p1", BS48_029, 2) // Lv2
        combineBrave(s2, "p1", k2)
        s2.players.p1.hand = [VANILLA, VANILLA]
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: k2.instanceId }) === null, "029アタック")
        assert((s2.players.p1.tegamotoFaceDown ?? []).length === 2, "029-e2: 手札2枚を裏向きで手元に置いた")
        assert(s2.players.p1.hand.length === 4, "029-e2: 4枚ドローした")

        // 4-4. e2 動かない（手札1枚以下・非合体時）
        const s2Short = game("029-e2-short")
        const k2s = putSpirit(s2Short, "p1", BS48_029, 2)
        combineBrave(s2Short, "p1", k2s)
        s2Short.players.p1.hand = [VANILLA] // 1枚のみ
        assert(handleAction(s2Short, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2Short, "p1", { type: "attack", instanceId: k2s.instanceId }) === null, "手札1枚でアタック")
        assert((s2Short.players.p1.tegamotoFaceDown ?? []).length === 0 && s2Short.players.p1.hand.length === 1, "029-e2: 手札1枚以下では使えない")
    }

    console.log("=== 5. BS48-055 神華の妖精ガーベラ（e1・e2） ===")
    {
        // 5-1. e1 動く（神話ブレイヴ召喚→デッキ上2枚オープン→楽族を手札へ、残りはデッキの「上」へ）
        const s = game("055-e1-ok")
        s.players.p1.hand = [BS48_055, TEST_SAGA]
        s.players.p1.deck = [GAKUZOKU, TEST_BIG_BP, VANILLA, VANILLA]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "055召喚")
        assert(s.players.p1.hand.includes(GAKUZOKU), "055-e1: 系統「楽族」を手札に加えた")
        assert(s.players.p1.deck[0] === TEST_BIG_BP, "055-e1: 残ったカードはデッキの上に戻した")

        // 5-2. e1 動かない（召喚辞退時はオープンしない）
        const sDecl = game("055-e1-decl", true)
        sDecl.players.p1.hand = [BS48_055, TEST_SAGA]
        sDecl.players.p1.deck = [GAKUZOKU, TEST_BIG_BP, VANILLA]
        assert(handleAction(sDecl, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "055召喚（辞退）")
        assert(handleAction(sDecl, "p1", { type: "resolveChoice" }) === null, "召喚辞退")
        assert(!sDecl.players.p1.hand.includes(GAKUZOKU) && sDecl.players.p1.deck[0] === GAKUZOKU, "055-e1: 辞退時はオープンしない")

        // 5-3. e2 動く（合体中Lv2アタック時BP-12000→BP0破壊）＆ 動かない（BP15000は破壊されない／非合体不発）
        const s2 = game("055-e2-ok")
        const g2 = putSpirit(s2, "p1", BS48_055, 2) // Lv2
        combineBrave(s2, "p1", g2)
        const oppWeak = putSpirit(s2, "p2", VANILLA, 1) // BP1000 → BP0で破壊
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: g2.instanceId }) === null, "055アタック")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppWeak.instanceId), "055-e2: BP-12000でBP0になり破壊")

        const s2Big = game("055-e2-big")
        const g2b = putSpirit(s2Big, "p1", BS48_055, 2)
        combineBrave(s2Big, "p1", g2b)
        const oppBig = putSpirit(s2Big, "p2", TEST_BIG_BP, 1) // BP15000 → BP3000（破壊されない）
        assert(handleAction(s2Big, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2Big, "p1", { type: "attack", instanceId: g2b.instanceId }) === null, "055アタック（高BP相手）")
        assert(s2Big.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "055-e2: BP0にならなければ破壊されない")
        assert(effectiveBp(s2Big, "p2", oppBig) === 3000, "055-e2: BPが12000下がり3000になっている")

        const s2NoComb = game("055-e2-nocomb")
        const g2nc = putSpirit(s2NoComb, "p1", BS48_055, 2)
        const opp3 = putSpirit(s2NoComb, "p2", VANILLA, 1)
        assert(handleAction(s2NoComb, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2NoComb, "p1", { type: "attack", instanceId: g2nc.instanceId }) === null, "非合体アタック")
        assert(s2NoComb.players.p2.field.spirits.some((x) => x.instanceId === opp3.instanceId), "055-e2: 非合体では不発")
    }

    console.log("=== 6. BS48-RV007 ブレイヴドロー（e1・e2） ===")
    {
        // 6-1. e1 動く（2ドロー→必ず3枚オープン→神話ブレイヴ1枚手札・残りはデッキの上か下1か所）
        const s = game("rv007-e1-ok", true)
        s.players.p1.hand = [BS48_RV007]
        s.players.p1.deck = [VANILLA, VANILLA, NORMAL_BRAVE, TEST_SAGA, TEST_BIG_BP, VANILLA]
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ブレイヴドローメイン使用")
        // オープンは強制なので確認は出ず、残りの上/下選択まで進む（神話ブレイヴ1枚は自動回収）
        assert(s.players.p1.hand.includes(TEST_SAGA), "RV007-e1: 神話ブレイヴ1枚を手札に加えた")
        assert(!s.players.p1.hand.includes(NORMAL_BRAVE), "RV007-e1: 通常ブレイヴは手札に加えない")
        assert(s.pendingChoice?.kind === "option", `RV007-e1: 残りをデッキの上か下か選ぶ（実際=${s.pendingChoice?.kind}）`)
        const bottomOpt = s.pendingChoice!.options!.find((o) => o.includes("下")) ?? s.pendingChoice!.options![1]!
        assert(handleAction(s, "p1", { type: "resolveChoice", option: bottomOpt }) === null, "デッキの下を選ぶ")
        if (s.pendingChoice?.orderPick) {
            assert(handleAction(s, "p1", { type: "resolveChoice", order: s.pendingChoice.orderPick.keys }) === null, "戻す順番決定")
        }
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === TEST_BIG_BP || s.players.p1.deck[s.players.p1.deck.length - 2] === TEST_BIG_BP, "RV007-e1: 残りをデッキ下に戻した")

        // 6-2. e1 動かない（オープンに通常ブレイヴ・系統「神話」のみ→回収せず3枚とも戻す）
        const sNo = game("rv007-e1-no")
        sNo.players.p1.hand = [BS48_RV007]
        sNo.players.p1.deck = [VANILLA, VANILLA, NORMAL_BRAVE, TEST_FAM_ONLY_BRAVE, TEST_FAM_ONLY_SPIRIT, VANILLA]
        assert(handleAction(sNo, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ブレイヴドロー（対象なし）")
        assert(sNo.players.p1.hand.length === 2, "RV007-e1: 2ドローのみで神話ブレイヴ以外は回収しない")

        // 6-3. e2 動く（フラッシュ：スピリット1体BP+2000）＆ 動かない（アルティメット対象外）
        const s2 = game("rv007-e2-ok")
        const mySp = putSpirit(s2, "p1", VANILLA, 1) // BP1000
        s2.players.p1.hand = [BS48_RV007]
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: mySp.instanceId }) === null, "アタック")
        assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
        assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ブレイヴドローフラッシュ使用")
        assert(effectiveBp(s2, "p1", mySp) === 3000, "RV007-e2: スピリットがBP+2000された")

        const s2Ult = game("rv007-e2-ult")
        const myUlt = putSpirit(s2Ult, "p1", ULT_C4, 1)
        const bpBefore = effectiveBp(s2Ult, "p1", myUlt)
        s2Ult.players.p1.hand = [BS48_RV007]
        assert(handleAction(s2Ult, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2Ult, "p1", { type: "attack", instanceId: myUlt.instanceId }) === null, "アルティメットアタック")
        assert(handleAction(s2Ult, "p2", { type: "pass" }) === null, "p2パス")
        const ultCastErr = handleAction(s2Ult, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(ultCastErr !== null, "RV007-e2: アルティメットしかいないときは対象不在でフラッシュ使用できない")
        assert(effectiveBp(s2Ult, "p1", myUlt) === bpBefore, "RV007-e2: アルティメットはBP+2000の対象外")
    }

    console.log("=== 7. SD48-002 仙龍シュローカ（e1・e2） ===")
    {
        // 7-1. e1 動く（3枠から1枚ずつ回収、残りデッキ下）
        const s = game("sd002-e1-ok")
        s.players.p1.hand = [SD48_002]
        s.players.p1.deck = [TEST_BRAHMA_NEXUS, TEST_GEN_CARD, TEST_SAGA, TEST_BIG_BP, VANILLA]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "SD48-002召喚")
        assert(s.players.p1.hand.includes(TEST_BRAHMA_NEXUS), "SD48-002-e1: ネクサス「ブラフマー」を回収")
        assert(s.players.p1.hand.includes(TEST_GEN_CARD), "SD48-002-e1: 「ジェネレイター」を回収")
        assert(s.players.p1.hand.includes(TEST_SAGA), "SD48-002-e1: 神話ブレイヴを回収")
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === TEST_BIG_BP, "SD48-002-e1: 残りはデッキの下に戻した")

        // 7-2. e1 動かない／1枚を2枠に使わない＆非該当除外
        const sDup = game("sd002-e1-dup")
        sDup.players.p1.hand = [SD48_002]
        sDup.players.p1.deck = [TEST_BRAHMA_SPIRIT, TEST_GEN_SAGA, NORMAL_BRAVE, VANILLA, VANILLA]
        assert(handleAction(sDup, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "SD48-002召喚（重複枠・非該当）")
        assert(sDup.players.p1.hand.length === 1 && sDup.players.p1.hand[0] === TEST_GEN_SAGA, "SD48-002-e1: スピリット「ブラフマー」と通常ブレイヴは対象外、複合1枚は1枚だけ回収")

        // 7-3. e2 動く（Lv2相手効果の破壊・手札戻し・デッキ戻し・手元戻しで手札1枚破棄し同じ状態で残る）
        for (const [label, action] of [
            ["破壊", { type: "destroy" as const, count: 1 }],
            ["手札戻し", { type: "return" as const, to: "hand" as const, count: 1 }],
            ["デッキ下戻し", { type: "return" as const, to: "deckBottom" as const, count: 1 }],
            ["手元戻し", { type: "return" as const, to: "tegamoto" as const, count: 1 }],
        ] as const) {
            const s2 = game(`sd002-e2-${label}`)
            const shloka = putSpirit(s2, "p1", SD48_002, 2, true) // Lv2・疲労状態
            s2.players.p1.hand = [VANILLA]
            resolveAction(s2, "p2", null, action, undefined, undefined, "magic")
            assert(s2.players.p1.field.spirits.some((x) => x.instanceId === shloka.instanceId), `SD48-002-e2(${label}): 手札1枚破棄でフィールドに残る`)
            assert(shloka.isRested === true, `SD48-002-e2(${label}): 疲労状態が維持される（同じ状態）`)
            assert(s2.players.p1.hand.length === 0, `SD48-002-e2(${label}): 手札1枚が破棄された`)
        }

        // 7-4. e2 動かない（消滅・手札0枚・Lv1）
        const sVanish = game("sd002-e2-vanish")
        const shVan = putSpirit(sVanish, "p1", SD48_002, 2) // Lv2
        sVanish.players.p1.hand = [VANILLA]
        resolveAction(
            sVanish,
            "p2",
            null,
            { type: "removeCores", side: "opponent", from: ["field"], filter: { kinds: ["spirit"] }, to: "reserve", target: "one", count: 2 },
            undefined,
            undefined,
            "magic",
        )
        assert(!sVanish.players.p1.field.spirits.some((x) => x.instanceId === shVan.instanceId), "SD48-002-e2 Q17045: 消滅時は残れない")
        assert(sVanish.players.p1.hand.length === 1, "SD48-002-e2 Q17045: 消滅時は手札も破棄できない")

        const sNoHand = game("sd002-e2-nohand")
        const shNh = putSpirit(sNoHand, "p1", SD48_002, 2)
        sNoHand.players.p1.hand = []
        resolveAction(sNoHand, "p2", null, { type: "destroy", count: 1 }, undefined, undefined, "magic")
        assert(!sNoHand.players.p1.field.spirits.some((x) => x.instanceId === shNh.instanceId), "SD48-002-e2: 手札0枚では残れない")

        const sLv1 = game("sd002-e2-lv1")
        const shLv1 = putSpirit(sLv1, "p1", SD48_002, 1) // Lv1
        sLv1.players.p1.hand = [VANILLA]
        resolveAction(sLv1, "p2", null, { type: "destroy", count: 1 }, undefined, undefined, "magic")
        assert(!sLv1.players.p1.field.spirits.some((x) => x.instanceId === shLv1.instanceId), "SD48-002-e2: Lv1では残れない")
    }

    console.log("=== 8. SD48-005 四拳龍ムドラー（e1・e2） ===")
    {
        // 8-1. e1 動く（神話ブレイヴをオープン→BP10000以下破壊＋手札へ）
        const s = game("sd005-e1-ok")
        const mudra = putSpirit(s, "p1", SD48_005, 1) // Lv1
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.deck = [TEST_SAGA, VANILLA]
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s, "p1", { type: "attack", instanceId: mudra.instanceId }) === null, "ムドラーアタック")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "SD48-005-e1: 神話ブレイヴオープンでBP10000以下破壊")
        assert(s.players.p1.hand.includes(TEST_SAGA), "SD48-005-e1: オープンした神話ブレイヴを手札に加えた")

        // 8-2. e1 動かない（通常ブレイヴをオープン→破壊しないが、手札には加える）
        const sNo = game("sd005-e1-no")
        const mudra2 = putSpirit(sNo, "p1", SD48_005, 1)
        const opp2 = putSpirit(sNo, "p2", VANILLA, 1)
        sNo.players.p1.deck = [NORMAL_BRAVE, VANILLA]
        assert(handleAction(sNo, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(sNo, "p1", { type: "attack", instanceId: mudra2.instanceId }) === null, "ムドラーアタック（通常ブレイヴ）")
        assert(sNo.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "SD48-005-e1: 通常ブレイヴでは破壊しない")
        assert(sNo.players.p1.hand.includes(NORMAL_BRAVE), "SD48-005-e1: 神話ブレイヴでなくても手札に加える")

        // 8-3. e2 動く（Lv2アタック時、自分の赤の創界神にコア+1）＆ 動かない（Lv1・紫の創界神のみ）
        const s2 = game("sd005-e2-ok")
        const mudraLv2 = putSpirit(s2, "p1", SD48_005, 3) // Lv2 (3コア)
        const redGw = putGw(s2, "p1", GW_RED, 1)
        const purpleGw = putGw(s2, "p1", GW_PURPLE, 1)
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: mudraLv2.instanceId }) === null, "ムドラーLv2アタック")
        assert(redGw.cores === 2 && purpleGw.cores === 1, "SD48-005-e2: 赤の創界神にだけコア+1")

        const s2Lv1 = game("sd005-e2-lv1")
        const mudraLv1 = putSpirit(s2Lv1, "p1", SD48_005, 1) // Lv1
        const redGw2 = putGw(s2Lv1, "p1", GW_RED, 1)
        assert(handleAction(s2Lv1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2Lv1, "p1", { type: "attack", instanceId: mudraLv1.instanceId }) === null, "ムドラーLv1アタック")
        assert(redGw2.cores === 1, "SD48-005-e2: Lv1ではコアを置かない")
    }

    console.log("=== 9. SD48-008 古龍隊長ソルカットゥ（e1・e2） ===")
    {
        // 9-1. e1 動く（3枚オープン→神話ブレイヴを1コスト支払って召喚し、残り2枚破棄）
        const s = game("sd008-e1-ok")
        s.players.p1.hand = [SD48_008]
        s.players.p1.deck = [TEST_SAGA, NORMAL_BRAVE, VANILLA, VANILLA]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "SD48-008召喚")
        const hasSaga =
            s.players.p1.field.spirits.some((x) => x.cardId === TEST_SAGA) ||
            s.players.p1.field.combinedBraves.some((x) => x.cardId === TEST_SAGA)
        assert(hasSaga, "SD48-008-e1: オープンした神話ブレイヴを1コスト召喚した")
        assert(s.players.p1.trashCards.includes(NORMAL_BRAVE) && s.players.p1.trashCards.includes(VANILLA), "SD48-008-e1: 残った2枚は破棄された")

        // 9-2. e1 動かない（召喚辞退時は神話ブレイヴも破棄／通常ブレイヴのみでは召喚不可）
        const sDecl = game("sd008-e1-decl", true)
        sDecl.players.p1.hand = [SD48_008]
        sDecl.players.p1.deck = [TEST_SAGA, NORMAL_BRAVE, VANILLA, VANILLA]
        assert(handleAction(sDecl, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "SD48-008召喚（辞退）")
        if (sDecl.pendingChoice?.kind === "option") {
            assert(handleAction(sDecl, "p1", { type: "resolveChoice", option: sDecl.pendingChoice.options![0]! }) === null, "オープンを承諾")
        }
        assert(sDecl.pendingChoice?.kind === "card", `神話ブレイヴ召喚選択待ち（実際=${sDecl.pendingChoice?.kind}）`)
        assert(handleAction(sDecl, "p1", { type: "resolveChoice" }) === null, "神話ブレイヴ召喚を辞退")
        assert(sDecl.players.p1.trashCards.includes(TEST_SAGA) && sDecl.players.p1.trashCards.length === 3, "SD48-008-e1: 召喚しなかった神話ブレイヴも残りと一緒に破棄される")

        const sNo = game("sd008-e1-no")
        sNo.players.p1.hand = [SD48_008]
        sNo.players.p1.deck = [NORMAL_BRAVE, TEST_FAM_ONLY_BRAVE, VANILLA, VANILLA]
        assert(handleAction(sNo, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "SD48-008召喚（通常ブレイヴのみ）")
        assert(sNo.players.p1.trashCards.length === 3, "SD48-008-e1: 通常ブレイヴは召喚できず3枚とも破棄される")

        // 9-3. e2 動く（Lv2アタック時BP10000以下破壊＆破壊時効果不発）＆ 動かない（Lv1・アルティメット）
        const s2 = game("sd008-e2-ok")
        const sol = putSpirit(s2, "p1", SD48_008, 2) // Lv2
        const oppDraw = putSpirit(s2, "p2", ON_DESTROY_DRAW, 1) // 破壊時3ドロー
        const oppDeckBefore = s2.players.p2.deck.length
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: sol.instanceId }) === null, "ソルカットゥアタック")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppDraw.instanceId), "SD48-008-e2: BP10000以下の相手スピリット破壊")
        assert(s2.players.p2.deck.length === oppDeckBefore, "SD48-008-e2: 破壊されたスピリットの破壊時効果は発揮されない")

        const s2Ult = game("sd008-e2-ult")
        const sol2 = putSpirit(s2Ult, "p1", SD48_008, 2)
        const oppUlt = putSpirit(s2Ult, "p2", ULT_C4, 1)
        assert(handleAction(s2Ult, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2Ult, "p1", { type: "attack", instanceId: sol2.instanceId }) === null, "ソルカットゥアタック（相手アルティメット）")
        assert(s2Ult.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "SD48-008-e2: アルティメットは破壊対象外")
    }
} finally {
    for (const id of TEST_IDS) CARD_DB.delete(id)
}

console.log("すべてのチェックに合格しました 🎉（part2195）")
