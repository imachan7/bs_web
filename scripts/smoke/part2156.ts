// smoke パート2156（BS49 u05：F49-3/F48-4 手元の耐性・数えられない、F49-12 effectDrawCap の色絞り込み、4枚13エントリの網羅テスト）
import {
    act,
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countEffectCounter } from "../../server/src/logic/effectCounters"
import { countZoneCards } from "../../server/src/logic/zoneCardCount"
import { tegamotoCardsBanned } from "../../shared/rules/tegamotoBan"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { tegamotoReturnToDeckBottomCandidates } from "../../shared/rules/targetCandidates"
import type { CardData, CardInstance } from "../../server/src/type"

const C004 = "BS49-004" // 障壁の仙龍ティッラーナ（赤・3・天渡/古竜・Lv2:2コア）
const C018 = "BS49-018" // 障壁の舞踏龍ナーティヤドラゴン（紫・3・天渡/死竜・Lv2:2コア）
const C030 = "BS49-030" // 障壁の兵騎士隊オオズアント（緑・3・天渡/殻人・Lv2:2コア）
const C086 = "BS48-086" // シヴァの破壊神殿（紫ネクサス・4・Lv2:1コア）

const VANILLA = "BS01-002" // ロクケラトプス（赤・1）
const PURPLE_VANILLA = "BS01-034" // バイ・パイソン（紫・3・妖蛇）
const GREEN_VANILLA = "BS01-053" // リーヴォルフ（緑・2・剣獣）
const SHIRYU = "BS48-016" // ベビーエイリゴン（紫・3・死竜）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）

// 系統：「創造」を持つカードが未収録のためテスト用ダミーを CARD_DB に一時登録する
const TEST_SOZO = "TEST-BS49-U05-SOZO"
const sozoDummy: CardData = {
    cardId: TEST_SOZO,
    name: "テスト創造スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: ["red"],
    family: ["創造"],
    levels: [
        { level: 1, cores: 1, bp: 2000 },
        { level: 2, cores: 3, bp: 5000 },
    ],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}

// 【重装甲：緑】を持つ赤スピリット（Q7793 確認用）
const TEST_RED_GREEN_ARMOR = "TEST-BS49-U05-RED-ARMOR"
const redGreenArmorDummy: CardData = {
    cardId: TEST_RED_GREEN_ARMOR,
    name: "テスト重装甲緑赤スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: ["red"],
    family: ["古竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${TEST_RED_GREEN_ARMOR}-e1`,
            kind: "keyword",
            keyword: "heavyArmor",
            colors: ["green"],
            levels: [1],
        },
    ],
}

CARD_DB.set(TEST_SOZO, sozoDummy)
CARD_DB.set(TEST_RED_GREEN_ARMOR, redGreenArmorDummy)

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.trashCards = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.excludedCards = []
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function addOppTegamotoBan(s: GameState, targetPid: PlayerId, ownerPid: PlayerId): void {
    resolveAction(s, ownerPid, null, {
        type: "timedEffect",
        duration: "turn",
        side: targetPid === ownerPid ? "own" : "opponent",
        content: [{ type: "playerRule", rule: { type: "cantUseTegamotoCardsForPid" } }],
    })
}

try {
    console.log("=== 前提: カードの機械確認 ===")
    {
        assert(getCard(C004).name === "障壁の仙龍ティッラーナ" && getCard(C004).effects.length === 3, "BS49-004 3エントリ")
        assert(getCard(C018).name === "障壁の舞踏龍ナーティヤドラゴン" && getCard(C018).effects.length === 3, "BS49-018 3エントリ")
        assert(getCard(C030).name === "障壁の兵騎士隊オオズアント" && getCard(C030).effects.length === 3, "BS49-030 3エントリ")
        assert(getCard(C086).name === "シヴァの破壊神殿" && getCard(C086).effects.length === 4, "BS48-086 4エントリ")
        assert(getCard(SHIRYU).family.includes("死竜"), "BS48-016 死竜")
        assert(getCard(APOLLON).nexusKind === "grandwalker", "BS44-X07 創界神")
    }

    console.log("=== 1. BS49-004（e1: 疲労残存 / e2: 効果回復ライフ制限 / e3: 創造の手元耐性） ===")
    {
        // e1: 相手効果破壊・バウンスで疲労残存。消滅・自分効果破壊では残らない（Q7758）
        const s = game("004-e1")
        const me = putSpirit(s, "p1", C004, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "004-e1: 相手効果破壊で疲労残存")
        me.isRested = false
        resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1 })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "004-e1: 相手効果バウンスで疲労残存")
        me.isRested = false
        // 消滅（コア0）は離れる
        resolveAction(s, "p2", opp, { type: "removeCores", from: ["field"], count: 1, to: "trash" })
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "004-e1: 消滅では残らない（Q7758）")
    }
    {
        // e1: 自分効果破壊では残らない
        const s = game("004-e1-own")
        const me = putSpirit(s, "p1", C004, 1)
        resolveAction(s, "p1", me, { type: "destroy", side: "own", count: 1 })
        assert(s.players.p1.field.spirits.length === 0, "004-e1: 自分効果破壊では残らない")
    }
    {
        // e2: アタック済み個体の効果回復で発揮（Q7759：発揮前のライフ減少は数えない）
        const s = game("004-e2")
        s.turnPlayer = "p2"
        s.phase = "attack"
        putSpirit(s, "p1", C004, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        opp.isRested = true
        // 未アタック個体の回復では発火しない
        refreshSpirit(s, "p2", opp, "spirit")
        assert(s.timedEffects.length === 0, "004-e2: 未アタック個体の効果回復は不発")
        // 発揮前にライフを1減らす
        resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(s.players.p1.life === 4, "004-e2: 発揮前 5→4")
        // アタック済み個体が効果で回復
        opp.attackedThisTurn = true
        opp.isRested = true
        refreshSpirit(s, "p2", opp, "spirit")
        assert(s.timedEffects.length >= 2, "004-e2: アタック済み個体の効果回復でライフ制限付与")
        resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(s.players.p1.life === 3, "Q7759: 発揮後1点減る（4→3）")
        resolveAction(s, "p2", opp, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(s.players.p1.life === 3, "Q7759: 発揮後2点目は減らない")
    }
    {
        // e3: Lv2 自分の手元の表向き「創造」カードだけが相手の効果を受けない
        const s = game("004-e3-lv2")
        putSpirit(s, "p1", C004, 2) // Lv2
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.tegamoto = [TEST_SOZO, VANILLA]
        // 相手の手元破棄：VANILLA は破棄され、TEST_SOZO は残る
        resolveAction(s, "p2", opp, { type: "discard", from: "tegamoto", side: "opponent", count: 2 })
        assert(s.players.p1.tegamoto.length === 1 && s.players.p1.tegamoto[0] === TEST_SOZO, "004-e3: 破棄から創造のみ守る")

        // 合わないカード（VANILLA）だけの場面：普通に破棄される
        s.players.p1.tegamoto = [VANILLA]
        resolveAction(s, "p2", opp, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
        assert(s.players.p1.tegamoto.length === 0, "004-e3: 非創造のみなら破棄される")

        // 合うカード（創造）だけの場面：moveCards（除外・手札戻し・破棄）・デッキ下戻し候補から全部守る
        s.players.p1.tegamoto = [TEST_SOZO]
        resolveAction(s, "p2", opp, { type: "moveCards", from: "tegamoto", side: "opponent", dest: "excluded", count: 1 })
        assert(s.players.p1.tegamoto.length === 1 && s.players.p1.excludedCards.length === 0, "004-e3: 除外から守る")
        resolveAction(s, "p2", opp, { type: "moveCards", from: "tegamoto", side: "opponent", dest: "hand", count: 1 })
        assert(s.players.p1.tegamoto.length === 1 && s.players.p1.hand.length === 0, "004-e3: 手札戻しから守る")
        assert(tegamotoReturnToDeckBottomCandidates(s, "p2", { type: "return", to: "deckBottom", alsoFrom: "tegamoto", count: 1 }).length === 0, "004-e3: デッキ下戻し候補から除外")

        // 手元使用禁止：創造は許可、非創造は禁止、裏向きは禁止（表向き創造のみ保護）
        addOppTegamotoBan(s, "p1", "p2")
        assert(tegamotoCardsBanned(s, "p1", TEST_SOZO, false) === null, "004-e3: 表向き創造は使用禁止を受けない")
        assert(tegamotoCardsBanned(s, "p1", VANILLA, false) !== null, "004-e3: 非創造は使用禁止を受ける")
        assert(tegamotoCardsBanned(s, "p1", undefined, true) !== null, "004-e3: 裏向き手元は使用禁止を受ける")

        // 裏向きに置かれた創造は保護されない（表向きのみ）
        s.players.p1.tegamoto = []
        s.players.p1.tegamotoFaceDown = [TEST_SOZO]
        resolveAction(s, "p2", opp, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
        assert(s.players.p1.tegamotoFaceDown.length === 0, "004-e3: 裏向き手元は守らない")

        // 相手の効果から枚数は数えられる（uncountableByOpponent: false）
        s.players.p1.tegamoto = [TEST_SOZO]
        assert(countEffectCounter(s, "p2", "p1", opp, "opponentTegamoto") === 1, "004-e3: 相手の効果で数えられる")

        // 自分の効果では破棄できる
        resolveAction(s, "p1", null, { type: "discard", from: "tegamoto", side: "own", count: 1 })
        assert(s.players.p1.tegamoto.length === 0, "004-e3: 自分の効果では破棄できる")
    }
    {
        // e3: Lv1 では創造も守らない
        const s = game("004-e3-lv1")
        putSpirit(s, "p1", C004, 1) // Lv1
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.tegamoto = [TEST_SOZO]
        resolveAction(s, "p2", opp, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
        assert(s.players.p1.tegamoto.length === 0, "004-e3: Lv1では創造も破棄される")
    }

    console.log("=== 2. BS49-018（e1: 疲労残存 / e2: 効果回復ライフ制限 / e3: 裏向き手元耐性） ===")
    {
        // e1 + e2
        const s = game("018-e1-e2")
        s.turnPlayer = "p2"
        s.phase = "attack"
        const me = putSpirit(s, "p1", C018, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "destroy", count: 1 })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "018-e1: 相手効果破壊で疲労残存")
        opp.attackedThisTurn = true
        opp.isRested = true
        refreshSpirit(s, "p2", opp, "spirit")
        assert(s.timedEffects.length >= 2, "018-e2: アタック済み個体の効果回復でライフ制限付与")
    }
    {
        // e3: Lv2 自分の手元の裏向きカードすべては相手の効果を受けない
        const s = game("018-e3-lv2")
        putSpirit(s, "p1", C018, 2) // Lv2
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.tegamoto = [VANILLA]
        s.players.p1.tegamotoFaceDown = [PURPLE_VANILLA, SHIRYU]

        // 相手の手元破棄：表向きは破棄され、裏向き2枚は守られる
        resolveAction(s, "p2", opp, { type: "discard", from: "tegamoto", side: "opponent", count: 3 })
        assert(s.players.p1.tegamoto.length === 0, "018-e3: 表向き手元は破棄される")
        assert(s.players.p1.tegamotoFaceDown.length === 2, "018-e3: 裏向き手元は破棄されない")

        // 手元使用禁止：裏向きは守られ、表向きは禁止される
        addOppTegamotoBan(s, "p1", "p2")
        assert(tegamotoCardsBanned(s, "p1", undefined, true) === null, "018-e3: 裏向き手元は使用禁止を受けない")
        assert(tegamotoCardsBanned(s, "p1", VANILLA, false) !== null, "018-e3: 表向き手元は使用禁止を受ける")

        // 枚数は数えられる（uncountableByOpponent: false）
        assert(countEffectCounter(s, "p2", "p1", opp, "opponentTegamoto") === 2, "018-e3: 裏向き手元の枚数は相手の効果で数えられる")

        // 自分の効果では裏向き手元も破棄できる
        resolveAction(s, "p1", null, { type: "discard", from: "tegamoto", side: "own", count: 1 })
        assert(s.players.p1.tegamotoFaceDown.length === 1, "018-e3: 自分の効果では裏向き手元を破棄できる")
    }
    {
        // e3: Lv1 では裏向き手元も破棄・禁止される
        const s = game("018-e3-lv1")
        putSpirit(s, "p1", C018, 1) // Lv1
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.tegamotoFaceDown = [PURPLE_VANILLA]
        addOppTegamotoBan(s, "p1", "p2")
        assert(tegamotoCardsBanned(s, "p1", undefined, true) !== null, "018-e3: Lv1では裏向き手元も使用禁止を受ける")
        resolveAction(s, "p2", opp, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
        assert(s.players.p1.tegamotoFaceDown.length === 0, "018-e3: Lv1では裏向き手元も破棄される")
    }

    console.log("=== 3. BS49-030（e1: 疲労残存 / e2: 効果回復ライフ制限 / e3: 赤/紫/青の相手ドロー上限1） ===")
    {
        // e1 + e2
        const s = game("030-e1-e2")
        s.turnPlayer = "p2"
        s.phase = "attack"
        const me = putSpirit(s, "p1", C030, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1 })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId) && me.isRested, "030-e1: 相手効果バウンスで疲労残存")
        opp.attackedThisTurn = true
        opp.isRested = true
        refreshSpirit(s, "p2", opp, "spirit")
        assert(s.timedEffects.length >= 2, "030-e2: アタック済み個体の効果回復でライフ制限付与")
    }
    {
        // e3: Lv2 相手が赤/紫/青の効果でドローするとき1枚まで
        const s = game("030-e3-lv2")
        putSpirit(s, "p1", C030, 2) // Lv2
        const oppRed = putSpirit(s, "p2", VANILLA, 1)
        const oppPurple = putSpirit(s, "p2", PURPLE_VANILLA, 1)
        const oppGreen = putSpirit(s, "p2", GREEN_VANILLA, 1)
        const oppRedArmor = putSpirit(s, "p2", TEST_RED_GREEN_ARMOR, 1) // 【重装甲：緑】持ち赤（Q7793）
        const oppGw = putNexus(s, "p2", APOLLON, 3) // 赤創界神（Q7793）

        // 赤：3枚ドロー → 1枚
        s.players.p2.hand = []
        resolveAction(s, "p2", oppRed, { type: "draw", count: 3 }, undefined, ["red"], "spirit")
        assert(s.players.p2.hand.length === 1, "030-e3: 相手の赤効果ドローは1枚に制限")

        // 紫：3枚ドロー → 1枚
        s.players.p2.hand = []
        resolveAction(s, "p2", oppPurple, { type: "draw", count: 3 }, undefined, ["purple"], "spirit")
        assert(s.players.p2.hand.length === 1, "030-e3: 相手の紫効果ドローは1枚に制限")

        // 青：3枚ドロー → 1枚
        s.players.p2.hand = []
        resolveAction(s, "p2", null, { type: "draw", count: 3 }, undefined, ["blue"], "magic")
        assert(s.players.p2.hand.length === 1, "030-e3: 相手の青効果ドローは1枚に制限")

        // Q7793: 【重装甲：緑】を持つ赤スピリット・創界神・バーストでも1枚に制限
        s.players.p2.hand = []
        resolveAction(s, "p2", oppRedArmor, { type: "draw", count: 3 }, undefined, ["red"], "spirit")
        assert(s.players.p2.hand.length === 1, "Q7793: 重装甲：緑を持つ赤スピリットの効果ドローも1枚に制限")

        s.players.p2.hand = []
        resolveAction(s, "p2", oppGw, { type: "draw", count: 2 }, undefined, ["red"], "nexus")
        assert(s.players.p2.hand.length === 1, "Q7793: 創界神（赤）の効果ドローも1枚に制限")

        // 緑・白・黄の効果ドローは制限されない
        s.players.p2.hand = []
        resolveAction(s, "p2", oppGreen, { type: "draw", count: 3 }, undefined, ["green"], "spirit")
        assert(s.players.p2.hand.length === 3, "030-e3: 相手の緑効果ドローは制限されない")

        s.players.p2.hand = []
        resolveAction(s, "p2", null, { type: "draw", count: 3 }, undefined, ["white"], "magic")
        assert(s.players.p2.hand.length === 3, "030-e3: 相手の白効果ドローは制限されない")

        s.players.p2.hand = []
        resolveAction(s, "p2", null, { type: "draw", count: 3 }, undefined, ["yellow"], "magic")
        assert(s.players.p2.hand.length === 3, "030-e3: 相手の黄効果ドローは制限されない")

        // 自分（p1）の赤効果ドローは制限されない
        s.players.p1.hand = []
        resolveAction(s, "p1", null, { type: "draw", count: 3 }, undefined, ["red"], "magic")
        assert(s.players.p1.hand.length === 3, "030-e3: 自分の赤効果ドローは制限されない")
    }
    {
        // e3: Lv1 では相手の赤効果ドローも制限されない
        const s = game("030-e3-lv1")
        putSpirit(s, "p1", C030, 1) // Lv1
        const oppRed = putSpirit(s, "p2", VANILLA, 1)
        s.players.p2.hand = []
        resolveAction(s, "p2", oppRed, { type: "draw", count: 3 }, undefined, ["red"], "spirit")
        assert(s.players.p2.hand.length === 3, "030-e3: Lv1では相手の赤効果ドローは制限されない")
    }

    console.log("=== 4. BS48-086（e1: 天渡付与 / e2: ドローステップ裏向き置き+1 / e3: 手元全耐性＆数えられない / e4: 死竜バウンス耐性） ===")
    {
        // e1: 場でも場外でも系統：「天渡」を持つ
        const s = game("086-e1")
        assert(cardHasFamily(s, "p1", getCard(C086), "天渡"), "086-e1: 場外でも天渡を持つ")
    }
    {
        // e2: ドローステップに手札1枚を裏向きで手元に置き、ドロー枚数+1（計2枚）
        const s = game("086-e2-one", false)
        putNexus(s, "p1", C086, 0)
        s.players.p1.hand = [PURPLE_VANILLA]
        // p2 のターン終了 → p1 のドローステップへ
        s.turnPlayer = "p2"
        s.phase = "main"
        endTurn(s)
        assert((s.turnPlayer as PlayerId) === "p1", "086-e2: p1のターン開始")
        assert(s.players.p1.tegamotoFaceDown.length === 1 && s.players.p1.tegamotoFaceDown[0] === PURPLE_VANILLA, "086-e2: 手札1枚が裏向き手元へ")
        assert(s.players.p1.hand.length === 2, `086-e2: 通常1枚+追加1枚=2枚ドロー（実際=${s.players.p1.hand.length}）`)
    }
    {
        // e2: 2枚配置で2枚裏向き手元＋計3枚ドロー（Q22970）
        const s = game("086-e2-two", false)
        putNexus(s, "p1", C086, 0)
        putNexus(s, "p1", C086, 0)
        s.players.p1.hand = [PURPLE_VANILLA, SHIRYU]
        s.turnPlayer = "p2"
        s.phase = "main"
        endTurn(s)
        assert(s.players.p1.tegamotoFaceDown.length === 2, "Q22970: 2枚で手札2枚が裏向き手元へ")
        assert(s.players.p1.hand.length === 3, `Q22970: 通常1枚+追加2枚=3枚ドロー（実際=${s.players.p1.hand.length}）`)
    }
    {
        // e2: 任意を断る場面（interactive: true）
        const s = game("086-e2-decline", true)
        putNexus(s, "p1", C086, 0)
        s.players.p1.hand = [PURPLE_VANILLA]
        s.turnPlayer = "p2"
        s.phase = "main"
        endTurn(s)
        assert(s.pendingChoice !== null && s.pendingChoice.optional === true, "086-e2: 任意の選択待ちが出る")
        act(s, "p1", { type: "resolveChoice" })
        assert(s.players.p1.tegamotoFaceDown.length === 0, "086-e2: 断ったので裏向き手元に置かない")
        assert(s.players.p1.hand.length === 2, `086-e2: 元手札1枚+通常ドロー1枚=2枚（実際=${s.players.p1.hand.length}）`)
    }
    {
        // e2: 手札0枚では不発（通常1枚ドローのみ）
        const s = game("086-e2-empty", false)
        putNexus(s, "p1", C086, 0)
        s.players.p1.hand = []
        s.turnPlayer = "p2"
        s.phase = "main"
        endTurn(s)
        assert(s.players.p1.tegamotoFaceDown.length === 0, "086-e2: 手札0枚なら置かない")
        assert(s.players.p1.hand.length === 1, "086-e2: 通常ドロー1枚のみ")
    }
    {
        // e3: Lv2（コア1）自分の手元は表裏とも相手の効果を受けず、相手の効果で数えられない
        const s = game("086-e3-lv2")
        putNexus(s, "p1", C086, 1) // Lv2
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.hand = [VANILLA, VANILLA]
        s.players.p1.tegamoto = [VANILLA, PURPLE_VANILLA]
        s.players.p1.tegamotoFaceDown = [SHIRYU, GREEN_VANILLA]

        // 破棄・除外・手札戻し・デッキ下戻し・使用禁止すべて防ぐ
        resolveAction(s, "p2", opp, { type: "discard", from: "tegamoto", side: "opponent", count: 4 })
        assert(s.players.p1.tegamoto.length === 2 && s.players.p1.tegamotoFaceDown.length === 2, "086-e3: 表裏とも破棄されない")
        resolveAction(s, "p2", opp, { type: "moveCards", from: "tegamoto", side: "opponent", dest: "excluded", count: 2 })
        assert(s.players.p1.tegamoto.length === 2 && s.players.p1.excludedCards.length === 0, "086-e3: 除外されない")
        assert(tegamotoReturnToDeckBottomCandidates(s, "p2", { type: "return", to: "deckBottom", alsoFrom: "tegamoto", count: 1 }).length === 0, "086-e3: デッキ下戻し候補が空")
        addOppTegamotoBan(s, "p1", "p2")
        assert(tegamotoCardsBanned(s, "p1", VANILLA, false) === null, "086-e3: 表向き使用禁止を受けない")
        assert(tegamotoCardsBanned(s, "p1", undefined, true) === null, "086-e3: 裏向き使用禁止を受けない")

        // 相手の効果から手元の枚数が 0 として数えられる
        assert(countEffectCounter(s, "p2", "p1", opp, "opponentTegamoto") === 0, "086-e3: opponentTegamoto=0")
        assert(countEffectCounter(s, "p2", "p1", opp, "opponentHandPlusTegamoto") === 2, "086-e3: opponentHandPlusTegamoto は手札分(2)のみ")
        assert(countZoneCards(s, "p2", "p1", opp, { opponentTegamotoCards: {} }) === 0, "086-e3: opponentTegamotoCards=0")

        // 自分の効果からは普通に数えられる
        assert(countEffectCounter(s, "p1", "p2", null, "ownTegamotoFaceDown") === 2, "086-e3: 自分の効果からは裏向き2枚と数えられる")

        // handAndTegamoto downTo 1：手元は数えず手札2枚→1枚だけ破棄し、手元は触れない
        resolveAction(s, "p2", opp, { type: "discard", from: "handAndTegamoto", side: "opponent", downTo: 1 })
        assert(s.players.p1.hand.length === 1, "086-e3: handAndTegamoto downTo は手札分だけ 2→1")
        assert(s.players.p1.tegamoto.length === 2 && s.players.p1.tegamotoFaceDown.length === 2, "086-e3: handAndTegamoto downTo で手元は破棄されない")
    }
    {
        // e3: Lv1（コア0）では耐性も数えられないも働かない
        const s = game("086-e3-lv1")
        putNexus(s, "p1", C086, 0) // Lv1
        const opp = putSpirit(s, "p2", VANILLA, 1)
        s.players.p1.tegamoto = [VANILLA]
        s.players.p1.tegamotoFaceDown = [SHIRYU]
        assert(countEffectCounter(s, "p2", "p1", opp, "opponentTegamoto") === 2, "086-e3: Lv1では相手から2枚と数えられる")
        resolveAction(s, "p2", opp, { type: "discard", from: "tegamoto", side: "opponent", count: 2 })
        assert(s.players.p1.tegamoto.length === 0 && s.players.p1.tegamotoFaceDown.length === 0, "086-e3: Lv1では表裏とも破棄される")
    }
    {
        // e4: Lv2 かつ 裏向き手元3枚以上 → 死竜スピリットが手札/デッキバウンス耐性（2条件の片方ずつ外す場面も確認）
        const s = game("086-e4-ok")
        putNexus(s, "p1", C086, 1) // Lv2
        s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA] // 3枚
        const shiryu = putSpirit(s, "p1", SHIRYU, 1)
        const nonShiryu = putSpirit(s, "p1", VANILLA, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 2 })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === shiryu.instanceId), "086-e4: 死竜は手札バウンスされない")
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === nonShiryu.instanceId), "086-e4: 非死竜は手札バウンスされる")
        resolveAction(s, "p2", opp, { type: "return", to: "deckBottom", count: 1 })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === shiryu.instanceId), "086-e4: 死竜はデッキ下バウンスもされない")
    }
    {
        // e4 片方外し1: Lv2 だが裏向き手元2枚 → バウンスされる
        const s = game("086-e4-only2")
        putNexus(s, "p1", C086, 1) // Lv2
        s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA] // 2枚
        putSpirit(s, "p1", SHIRYU, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1 })
        assert(s.players.p1.field.spirits.length === 0, "086-e4: 裏向き2枚では死竜もバウンスされる")
    }
    {
        // e4 片方外し2: 裏向き手元3枚だが Lv1 → バウンスされる
        const s = game("086-e4-lv1")
        putNexus(s, "p1", C086, 0) // Lv1
        s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA] // 3枚
        putSpirit(s, "p1", SHIRYU, 1)
        const opp = putSpirit(s, "p2", VANILLA, 1)
        resolveAction(s, "p2", opp, { type: "return", to: "hand", count: 1 })
        assert(s.players.p1.field.spirits.length === 0, "086-e4: Lv1では裏向き3枚でも死竜がバウンスされる")
    }

    console.log("=== 5. discard from:tegamoto の裏向き扱い（faceUpOnly・混在対話・BS42-035・BS24-112・both all） ===")
    {
        // BS03-016・BS12-011：faceUpOnly: true により裏向き手元は残る（Q651）
        const s1 = game("bs03-016-faceUpOnly")
        s1.players.p2.tegamoto = [VANILLA]
        s1.players.p2.tegamotoFaceDown = [SHIRYU]
        const e03 = getCard("BS03-016").effects.find((e) => e.id === "BS03-016-e1")!
        assert("action" in e03, "BS03-016-e1 に action がある")
        resolveAction(s1, "p1", null, (e03 as { action: Parameters<typeof resolveAction>[3] }).action)
        assert(s1.players.p2.tegamoto.length === 0, "BS03-016: 表向き手元は破棄される")
        assert(s1.players.p2.tegamotoFaceDown.length === 1 && s1.players.p2.tegamotoFaceDown[0] === SHIRYU, "BS03-016: 裏向き手元は残る（Q651）")

        const s2 = game("bs12-011-faceUpOnly")
        s2.players.p2.tegamoto = [VANILLA]
        s2.players.p2.tegamotoFaceDown = [SHIRYU]
        const e12 = getCard("BS12-011").effects.find((e) => e.id === "BS12-011-e1")!
        assert("action" in e12, "BS12-011-e1 に action がある")
        resolveAction(s2, "p1", null, (e12 as { action: Parameters<typeof resolveAction>[3] }).action)
        assert(s2.players.p2.tegamoto.length === 0, "BS12-011: 表向き手元は破棄される")
        assert(s2.players.p2.tegamotoFaceDown.length === 1 && s2.players.p2.tegamotoFaceDown[0] === SHIRYU, "BS12-011: 裏向き手元は残る（Q651）")
    }
    {
        // 混在対話（discardTegamotoCount）：表向き＋裏向きがあるとき option に「裏向きのカード」が出て、中身を見せない（Q657）
        const s = game("mixed-tegamoto-interactive", true)
        const src = putSpirit(s, "p1", "BS43-RV007", 1)
        s.players.p2.tegamoto = [VANILLA]
        s.players.p2.tegamotoFaceDown = [SHIRYU]
        resolveAction(s, "p1", src, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "混在対話: option 選択が出る")
        const opts = s.pendingChoice!.options ?? []
        const optCards = s.pendingChoice!.optionCards ?? []
        assert(opts.includes(getCard(VANILLA).name) && opts.includes("裏向きのカード"), "混在対話: 表向き名と「裏向きのカード」が並ぶ")
        assert(!opts.some((o) => o.includes(getCard(SHIRYU).name) || o.includes(SHIRYU)), "混在対話: 裏向きの名前・cardIdが選択肢に出ない")
        const fdIdx = opts.indexOf("裏向きのカード")
        assert(optCards.length === opts.length && optCards[fdIdx] === null, "混在対話: 裏向きの optionCards は null")
        act(s, "p1", { type: "resolveChoice", option: "裏向きのカード" })
        assert(s.pendingChoice === null, "混在対話: 選択完了")
        assert(s.players.p2.tegamotoFaceDown.length === 0 && s.players.p2.trashCards.includes(SHIRYU), "混在対話: 裏向きが破棄された")
        assert(s.players.p2.tegamoto.length === 1 && s.players.p2.tegamoto[0] === VANILLA, "混在対話: 表向きは残る")
    }
    {
        // 裏向きが無いときの対話選択は今までどおり target 選択（cardId 配列）
        const s = game("faceup-only-interactive", true)
        const src = putSpirit(s, "p1", "BS24-012", 1)
        s.players.p2.tegamoto = [VANILLA, PURPLE_VANILLA]
        s.players.p2.tegamotoFaceDown = []
        resolveAction(s, "p1", src, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "裏向き無し: 従来どおり target 選択")
        assert(s.pendingChoice!.candidates.includes(VANILLA) && s.pendingChoice!.candidates.includes(PURPLE_VANILLA), "裏向き無し: 表向き候補が並ぶ")
        act(s, "p1", { type: "resolveChoice", instanceId: VANILLA })
        assert(s.players.p2.tegamoto.length === 1 && s.players.p2.tegamoto[0] === PURPLE_VANILLA, "裏向き無し: 選んだ表向きのみ破棄")
    }
    {
        // BS42-035（discardTegamotoEither）：相手の裏向きは隠してランダム、自分の裏向きは中身を見て選べる
        const s = game("bs42-035-either", true)
        const src = putSpirit(s, "p1", "BS42-035", 3)
        s.players.p2.tegamoto = [VANILLA]
        s.players.p2.tegamotoFaceDown = [SHIRYU]
        s.players.p1.tegamotoFaceDown = [GREEN_VANILLA]
        resolveAction(s, "p1", src, { type: "discard", from: "tegamoto", side: "either", count: 1 })
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "BS42-035: option 選択が出る")
        const opts = s.pendingChoice!.options ?? []
        const optCards = s.pendingChoice!.optionCards ?? []
        const ownFdLabel = `自分(裏)：${getCard(GREEN_VANILLA).name}`
        assert(opts.includes("相手：裏向きのカード") && opts.includes(ownFdLabel), "BS42-035: 相手は隠した選択肢・自分は名前つき裏向き選択肢が出る")
        assert(!opts.some((o) => o.includes(getCard(SHIRYU).name)), "BS42-035: 相手の裏向き名が出ない")
        assert(optCards[opts.indexOf("相手：裏向きのカード")] === null, "BS42-035: 相手の裏向き optionCards は null")
        assert(optCards[opts.indexOf(ownFdLabel)]?.zone === "tegamotoFaceDown", "BS42-035: 自分の裏向きは裏向きの手元として出る")
        act(s, "p1", { type: "resolveChoice", option: "相手：裏向きのカード" })
        assert(s.players.p2.tegamotoFaceDown.length === 0 && s.players.p2.trashCards.includes(SHIRYU), "BS42-035: 相手の裏向きを破棄")
        assert(s.players.p2.tegamoto.length === 1 && s.players.p1.tegamotoFaceDown.length === 1, "BS42-035: ほかは残る")
    }
    {
        // BS48-046：自分の裏向き2枚だけ（表向き無し）でも中身を見て2枚目を選んで破棄できる
        const s = game("bs48-046-own-facedown-pick2", true)
        const src = putSpirit(s, "p1", "BS48-046", 3)
        s.players.p1.tegamoto = []
        s.players.p1.tegamotoFaceDown = [VANILLA, SHIRYU]
        resolveAction(s, "p1", src, { type: "discard", from: "tegamoto", side: "own", count: 1 })
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "BS48-046: 自分の裏向きだけでも option 選択が出る")
        const opts = s.pendingChoice!.options ?? []
        const optCards = s.pendingChoice!.optionCards ?? []
        const secondLabel = `手元(裏)：${getCard(SHIRYU).name}`
        assert(opts.includes(`手元(裏)：${getCard(VANILLA).name}`) && opts.includes(secondLabel), "BS48-046: 自分の裏向き2枚が中身つきで並ぶ")
        assert(optCards[opts.indexOf(secondLabel)]?.zone === "tegamotoFaceDown", "BS48-046: 裏向きの手元として出る")
        act(s, "p1", { type: "resolveChoice", option: secondLabel })
        assert(s.players.p1.tegamotoFaceDown.length === 1 && s.players.p1.tegamotoFaceDown[0] === VANILLA, "BS48-046: 選んだ2枚目が破棄され1枚目が残る")
        assert(s.players.p1.trashCards.includes(SHIRYU), "BS48-046: 2枚目がトラッシュへ")
    }
    {
        // BS42-035：自分の裏向き2枚から2枚目を選んで破棄できる
        const s = game("bs42-035-own-facedown-pick2", true)
        const src = putSpirit(s, "p1", "BS42-035", 3)
        s.players.p1.tegamotoFaceDown = [VANILLA, SHIRYU]
        resolveAction(s, "p1", src, { type: "discard", from: "tegamoto", side: "either", count: 1 })
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "BS42-035(自裏2枚): option 選択が出る")
        const secondLabel = `自分(裏)：${getCard(SHIRYU).name}`
        act(s, "p1", { type: "resolveChoice", option: secondLabel })
        assert(s.players.p1.tegamotoFaceDown.length === 1 && s.players.p1.tegamotoFaceDown[0] === VANILLA, "BS42-035(自裏2枚): 2枚目が破棄され1枚目が残る")
        assert(s.players.p1.trashCards.includes(SHIRYU), "BS42-035(自裏2枚): 2枚目がトラッシュへ")
    }
    {
        // 相手の裏向き2枚のとき、選択肢に名前が出ず、乱数を変えると2枚目も破棄される
        const origRandom = Math.random
        try {
            // 混在対話：乱数 0.9 → 2枚目（SHIRYU）が破棄される
            Math.random = () => 0.9
            const sMix = game("opp-facedown-random-mix", true)
            const src = putSpirit(sMix, "p1", "BS43-RV007", 1)
            sMix.players.p2.tegamoto = [VANILLA]
            sMix.players.p2.tegamotoFaceDown = [PURPLE_VANILLA, SHIRYU]
            resolveAction(sMix, "p1", src, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
            const opts = sMix.pendingChoice!.options ?? []
            assert(!opts.some((o) => o.includes(getCard(PURPLE_VANILLA).name) || o.includes(getCard(SHIRYU).name)), "相手裏2枚: 選択肢に裏向きの名前が出ない")
            act(sMix, "p1", { type: "resolveChoice", option: "裏向きのカード" })
            assert(sMix.players.p2.tegamotoFaceDown.length === 1 && sMix.players.p2.tegamotoFaceDown[0] === PURPLE_VANILLA && sMix.players.p2.trashCards.includes(SHIRYU), "相手裏2枚(混在・乱数0.9): 2枚目が破棄される")

            // 裏向きのみ：乱数 0.9 → 2枚目、乱数 0.0 → 1枚目
            const sOnly2 = game("opp-facedown-random-only-2")
            sOnly2.players.p2.tegamotoFaceDown = [PURPLE_VANILLA, SHIRYU]
            resolveAction(sOnly2, "p1", null, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
            assert(sOnly2.players.p2.tegamotoFaceDown[0] === PURPLE_VANILLA && sOnly2.players.p2.trashCards.includes(SHIRYU), "相手裏2枚(裏のみ・乱数0.9): 2枚目が破棄される")

            Math.random = () => 0.0
            const sOnly1 = game("opp-facedown-random-only-1")
            sOnly1.players.p2.tegamotoFaceDown = [PURPLE_VANILLA, SHIRYU]
            resolveAction(sOnly1, "p1", null, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
            assert(sOnly1.players.p2.tegamotoFaceDown[0] === SHIRYU && sOnly1.players.p2.trashCards.includes(PURPLE_VANILLA), "相手裏2枚(裏のみ・乱数0.0): 1枚目が破棄される")
        } finally {
            Math.random = origRandom
        }
    }
    {
        // BS24-112（discardHandAndTegamotoDownTo）：持ち主が選ぶので裏向きも中身つきで選べ、枚数にも含む
        const s = game("bs24-112-downTo", true)
        s.players.p2.hand = [VANILLA]
        s.players.p2.tegamoto = [PURPLE_VANILLA]
        s.players.p2.tegamotoFaceDown = [SHIRYU]
        resolveAction(s, "p1", null, { type: "discard", from: "handAndTegamoto", side: "opponent", downTo: 2 })
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.pid === "p2", "BS24-112: 持ち主 p2 に option 選択が出る")
        const opts = s.pendingChoice!.options ?? []
        const fdLabel = `手元(裏)：${getCard(SHIRYU).name}`
        assert(opts.includes(fdLabel), "BS24-112: 持ち主には裏向きの中身名が見える")
        act(s, "p2", { type: "resolveChoice", option: fdLabel })
        assert(s.pendingChoice === null, "BS24-112: 合計2枚になり選択終了")
        assert(s.players.p2.tegamotoFaceDown.length === 0 && s.players.p2.trashCards.includes(SHIRYU), "BS24-112: 裏向き手元を破棄")
        assert(s.players.p2.hand.length === 1 && s.players.p2.tegamoto.length === 1, "BS24-112: 手札・表向き手元は残る")
    }
    {
        // side: "both" + count: "all"（BS43-RVXX01 / BSC33-X02）：お互いの裏向き手元も破棄する（BS49-018 Lv2 があれば相手の裏向きは残る）
        const s = game("both-all-facedown")
        s.players.p1.tegamoto = [VANILLA]
        s.players.p1.tegamotoFaceDown = [PURPLE_VANILLA]
        s.players.p2.tegamoto = [GREEN_VANILLA]
        s.players.p2.tegamotoFaceDown = [SHIRYU]
        resolveAction(s, "p1", null, { type: "discard", from: "tegamoto", side: "both", count: "all" })
        assert(s.players.p1.tegamoto.length === 0 && s.players.p1.tegamotoFaceDown.length === 0, "both all: 自分の表裏とも破棄")
        assert(s.players.p2.tegamoto.length === 0 && s.players.p2.tegamotoFaceDown.length === 0, "both all: 相手の表裏とも破棄")

        const sImm = game("both-all-facedown-immune")
        putSpirit(sImm, "p2", C018, 2) // p2 の裏向き手元に耐性
        sImm.players.p1.tegamotoFaceDown = [PURPLE_VANILLA]
        sImm.players.p2.tegamoto = [GREEN_VANILLA]
        sImm.players.p2.tegamotoFaceDown = [SHIRYU]
        resolveAction(sImm, "p1", null, { type: "discard", from: "tegamoto", side: "both", count: "all" })
        assert(sImm.players.p1.tegamotoFaceDown.length === 0, "both all(耐性あり): 自分の裏向きは破棄")
        assert(sImm.players.p2.tegamoto.length === 0, "both all(耐性あり): 相手の表向きは破棄")
        assert(sImm.players.p2.tegamotoFaceDown.length === 1 && sImm.players.p2.tegamotoFaceDown[0] === SHIRYU, "both all(耐性あり): 相手の裏向きは守られる")
    }

    console.log("part2156 OK")
} finally {
    CARD_DB.delete(TEST_SOZO)
    CARD_DB.delete(TEST_RED_GREEN_ARMOR)
}
