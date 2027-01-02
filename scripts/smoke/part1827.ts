// smoke パート1827（BSC26 u01：BSC26-001〜010 の全15効果エントリの発火・挙動検証）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instColors } from "../../shared/rules"
import { matchesPick } from "../../server/src/logic/actions/revealAction"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const GREEN_SP = "BS01-051" // フライングミラージュ（緑・スピリット）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BSC26-001").name === "海竜マンダ" && getCard("BSC26-001").effects.length === 0, "001はバニラ")
    assert(getCard("BSC26-002").name === "シン・ゴジラ（第1形態）", "002はシン・ゴジラ（第1形態）")
    assert(getCard("BSC26-003").deckName === "ゴジラ［1954］", "003はゴジラ［1954］")
    assert(getCard("BSC26-004").deckName === "ゴジラ［1965］", "004はゴジラ［1965］")
    assert(getCard("BSC26-005").name === "シン・ゴジラ（第2形態）", "005はシン・ゴジラ（第2形態）")
    assert(getCard("BSC26-006").name === "破壊神スペースゴジラ", "006は破壊神スペースゴジラ")
    assert(getCard("BSC26-007").deckName === "ゴジラ［1971］", "007はゴジラ［1971］")
    assert(getCard("BSC26-008").name === "空の大怪獣ラドン", "008は空の大怪獣ラドン")
    assert(getCard("BSC26-009").name === "宇宙超怪獣キングギドラ", "009は宇宙超怪獣キングギドラ")
    assert(getCard("BSC26-010").deckName === "怪獣王ゴジラ［2000］", "010は怪獣王ゴジラ［2000］")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
    assert(getCard(GREEN_SP).name === "フライングミラージュ" && getCard(GREEN_SP).colors.includes("green"), "GREEN_SPは緑スピリット")
    assert(getCard(RED_NEXUS).name === "燃えさかる戦場" && getCard(RED_NEXUS).type === "nexus", "RED_NEXUSはネクサス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, hasSoulCore = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (hasSoulCore) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BSC26-002 シン・ゴジラ（第1形態）召喚時＆メイン起動 ===")
{
    const s = game("bsc26-002-e1")
    s.players.p1.deck = [VANILLA, "BSC26-005", VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = []
    const g1 = put(s, "p1", "BSC26-002", 1)
    fireSummonTrigger(s, "p1", g1)
    assert(s.players.p1.hand.includes("BSC26-005"), "002-e1: シン・ゴジラ（第2形態）を手札に加えた")
    assert(s.players.p1.trashCards.length === 3, "002-e1: 残り3枚を破棄した")

    // メイン起動：手札の[シン・ゴジラ（第2形態）]を無償召喚（自壊コスト）
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: g1.instanceId, effectId: "BSC26-002-e2" })
    assert(err === null, "002-e2: メイン起動が通る")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === g1.instanceId), "002-e2: 第1形態は破壊された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BSC26-005"), "002-e2: 第2形態が無償召喚された")
}
{
    // 手札に[シン・ゴジラ（第2形態）]が無いと自壊せず不発
    const s = game("bsc26-002-e2-nohand")
    s.players.p1.hand = [VANILLA]
    const g1 = put(s, "p1", "BSC26-002", 1)
    handleAction(s, "p1", { type: "activateAbility", instanceId: g1.instanceId, effectId: "BSC26-002-e2" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === g1.instanceId), "002-e2: 候補無しなら自壊しない")
}

console.log("=== 2. BSC26-003 ゴジラ［1954］＆ BSC26-004 ゴジラ［1965］ ===")
{
    const s = game("bsc26-003-004")
    const g54 = put(s, "p1", "BSC26-003", 1)
    const g65 = put(s, "p1", "BSC26-004", 2)
    assert(instColors(g54).includes("red") && instColors(g54).includes("green"), "003-e1: 赤と緑として扱う")
    assert(instColors(g65).includes("red") && instColors(g65).includes("green"), "004-e1: 赤と緑として扱う")

    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: g65.instanceId })
    assert(s.players.p1.hand.length === handBefore + 1, "004-e2: Lv2アタック時1ドロー")
}
{
    const s = game("bsc26-004-lv1")
    const g65 = put(s, "p1", "BSC26-004", 1)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: g65.instanceId })
    assert(s.players.p1.hand.length === handBefore, "004-e2: Lv1ではドローしない")
}

console.log("=== 3. BSC26-005 シン・ゴジラ（第2形態）召喚時＆メイン起動 ===")
{
    const s = game("bsc26-005")
    putNexus(s, "p2", RED_NEXUS)
    const g2 = put(s, "p1", "BSC26-005", 1)
    fireSummonTrigger(s, "p1", g2)
    assert(s.players.p2.field.nexuses.length === 0, "005-e1: 相手のネクサス1つを破壊")

    // 手札に[シン・ゴジラ（第3形態）]が無いので自壊せず不発
    s.players.p1.hand = [VANILLA]
    handleAction(s, "p1", { type: "activateAbility", instanceId: g2.instanceId, effectId: "BSC26-005-e2" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === g2.instanceId), "005-e2: 候補無しなら自壊しない")

    // 仮の[シン・ゴジラ（第3形態）]（u02 未収録）を手札に置いて無償召喚を検証
    const FAKE_G3 = "TEST-BSC26-G3"
    CARD_DB.set(FAKE_G3, { ...getCard(VANILLA), cardId: FAKE_G3, name: "シン・ゴジラ（第3形態）", cost: 6, effects: [] })
    try {
        s.players.p1.hand = [FAKE_G3]
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: g2.instanceId, effectId: "BSC26-005-e2" })
        assert(err === null, "005-e2: メイン起動が通る")
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === g2.instanceId), "005-e2: 第2形態は破壊された")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === FAKE_G3), "005-e2: 第3形態が無償召喚された")
    } finally {
        CARD_DB.delete(FAKE_G3)
    }
}

console.log("=== 4. BSC26-006 破壊神スペースゴジラ ===")
{
    const s = game("bsc26-006")
    // ゾーン常在の名称扱い（カード名「スペースゴジラ」としても扱う）
    assert(matchesPick("BSC26-006", { cardType: "spirit", name: "スペースゴジラ" }, undefined, undefined, s, "p1"), "006-e1: ゾーンでスペースゴジラ扱い")

    s.players.p1.deck = [VANILLA, RED_NEXUS, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = []
    const sg = put(s, "p1", "BSC26-006", 3) // Lv2
    fireSummonTrigger(s, "p1", sg)
    assert(s.players.p1.hand.includes(RED_NEXUS), "006-e2: ネクサス1枚を手札に加えた")
    assert(s.players.p1.trashCards.length === 3, "006-e2: 残り3枚を破棄した")

    putNexus(s, "p1", RED_NEXUS)
    putNexus(s, "p1", RED_NEXUS)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: sg.instanceId })
    assert(s.players.p2.field.spirits.length === 1, "006-e3: 自ネクサス2つでBP5000以下を2体破壊")
}

console.log("=== 5. BSC26-007 ゴジラ［1971］ ===")
{
    const s = game("bsc26-007-soul")
    s.players.p1.trashCards = [VANILLA]
    s.players.p1.hand = []
    put(s, "p1", GREEN_SP, 1, true) // 緑スピリットにソウルコア
    const opp = put(s, "p2", VANILLA, 1)
    const g71 = put(s, "p1", "BSC26-007", 1)
    fireSummonTrigger(s, "p1", g71)
    assert(s.players.p1.hand.includes(VANILLA), "007-e1: トラッシュのスピリットを手札に戻した")
    assert(opp.isRested === true, "007-e1: 緑スピリットにソウルコアありで相手1体疲労")
}
{
    const s = game("bsc26-007-nosoul")
    s.players.p1.trashCards = [VANILLA]
    s.players.p1.hand = []
    put(s, "p1", GREEN_SP, 1, false) // ソウルコアなし
    const opp = put(s, "p2", VANILLA, 1)
    const g71 = put(s, "p1", "BSC26-007", 1)
    fireSummonTrigger(s, "p1", g71)
    assert(s.players.p1.hand.includes(VANILLA), "007-e1: トラッシュ回収は常に解決")
    assert(opp.isRested === false, "007-e1: ソウルコアなしなら疲労させない")
}

console.log("=== 6. BSC26-008 空の大怪獣ラドン ===")
{
    const s = game("bsc26-008")
    const radon = put(s, "p1", "BSC26-008", 1) // Lv1 BP3000
    assert(effectiveBp(s, "p1", radon) === 3000, "008-e1: 非アタック時はBP3000")
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: radon.instanceId })
    assert(effectiveBp(s, "p1", radon) === 8000, "008-e1: アタック中はBP+5000で8000")
}

console.log("=== 7. BSC26-009 宇宙超怪獣キングギドラ ===")
{
    const s = game("bsc26-009-soul")
    const kg = put(s, "p1", "BSC26-009", 1, true)
    put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kg.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "009-e1: BP4000以下の相手スピリット破壊")
    assert(s.players.p1.hand.length === handBefore + 1, "009-e1: ソウルコアありで1ドロー")
}
{
    const s = game("bsc26-009-nosoul")
    const kg = put(s, "p1", "BSC26-009", 1, false)
    put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: kg.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "009-e1: 破壊は解決")
    assert(s.players.p1.hand.length === handBefore, "009-e1: ソウルコアなしならドローしない")
}

console.log("=== 8. BSC26-010 怪獣王ゴジラ［2000］ ===")
{
    const s = game("bsc26-010-revive")
    const g2k = put(s, "p1", "BSC26-010", 2) // Lv2
    destroySpirit(s, "p1", g2k.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === g2k.instanceId && sp.isRested), "010-e1: 相手効果破壊で疲労して残る")
}
{
    const s = game("bsc26-010-owndestroy")
    const g2k = put(s, "p1", "BSC26-010", 2)
    destroySpirit(s, "p1", g2k.instanceId, "destroy", { sourcePid: "p1" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === g2k.instanceId), "010-e1: 自分の効果破壊では残らない")
}
{
    const s = game("bsc26-010-attack")
    const g2k = put(s, "p1", "BSC26-010", 2) // Lv2
    put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: g2k.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "010-e2: BP6000以下を破壊")
    assert(s.players.p1.hand.length === handBefore + 1, "010-e2: 1ドロー")
}

console.log("すべてのチェックに合格しました 🎉（part1827）")
