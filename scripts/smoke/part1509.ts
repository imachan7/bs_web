// smoke パート1509（BSC20_24 u16：F23 主無き古城・N7 リターンドロー・F24 魔帝の墓標＋BS27-013。docs/design/BSC20_24_PLAN_BSC22_purple.md）
import {
    assert,
    createGame,
    createInstance,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { validateAttack, validateBlock } from "../../server/src/logic/RuleValidator"

const CASTLE = "BSC22-102" // 主無き古城（紫・ネクサス・コスト4）
const GRAVE = "BSC22-105" // 魔帝の墓標（紫・ネクサス・コスト6）
const RETURN_DRAW = "BSC22-123" // リターンドロー（紫・マジック・コスト2・リバイバル）
const OLD_RETURN = "BS01-123" // リターンドロー（紫・マジック・コスト2・旧版）
const TRASH_COST2 = "BS32-013" // 式鬼神シュウカイ（紫・スピリット・コスト4、トラッシュでコスト2扱い）
const ARMOR_PURPLE = "BS04-034" // ヴィゾフニル（白・スピリット・コスト1・装甲：紫）
const ARIOK = "BS27-013" // 堕天騎士アリオク（紫・スピリット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TEST_ULT = "TEST-1509-ULT"

CARD_DB.set(TEST_ULT, {
    ...getCard("SD28-008"),
    cardId: TEST_ULT,
    name: "効果の無いU",
    effects: [],
    levels: [{ level: 3, cores: 1, bp: 5000 }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CASTLE).name === "主無き古城" && getCard(CASTLE).type === "nexus", "CASTLEは主無き古城")
    assert(getCard(GRAVE).name === "魔帝の墓標" && getCard(GRAVE).type === "nexus", "GRAVEは魔帝の墓標")
    assert(getCard(RETURN_DRAW).name === "リターンドロー" && getCard(RETURN_DRAW).type === "magic", "RETURN_DRAWはリターンドロー")
    assert(getCard(OLD_RETURN).name === "リターンドロー" && getCard(OLD_RETURN).type === "magic", "OLD_RETURNは旧リターンドロー")
    assert(getCard(TRASH_COST2).name === "式鬼神シュウカイ" && getCard(TRASH_COST2).cost === 4, "TRASH_COST2は式鬼神シュウカイ")
    assert(getCard(ARMOR_PURPLE).name === "ヴィゾフニル" && getCard(ARMOR_PURPLE).colors.includes("white"), "ARMOR_PURPLEはヴィゾフニル")
    assert(getCard(ARIOK).name === "堕天騎士アリオク", "ARIOKは堕天騎士アリオク")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "white" })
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F23 主無き古城（22-102-2）：トラッシュのコスト2扱いスピリットを有償召喚できる ===")
{
    const s = game("f23-ok")
    putNexus(s, "p1", CASTLE, 2) // Lv2
    s.players.p1.hand = [VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA] // 相手の手札が多い
    s.players.p1.trashCards = [TRASH_COST2, VANILLA]
    s.players.p1.reserve = 10
    s.turnPlayer = "p1"
    s.phase = "start"
    fireStepTriggers(s, "start")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TRASH_COST2), "トラッシュでコスト2扱いの式鬼神シュウカイを有償召喚できる")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA), "コスト1スピリットも召喚できる")
    assert(s.players.p1.trashCards.length === 0, "両方トラッシュから場に出た")
}
{
    const s = game("f23-ng-hand")
    putNexus(s, "p1", CASTLE, 2) // Lv2
    s.players.p1.hand = [VANILLA, VANILLA]
    s.players.p2.hand = [VANILLA] // 自分の手札が多い
    s.players.p1.trashCards = [TRASH_COST2]
    s.turnPlayer = "p1"
    s.phase = "start"
    fireStepTriggers(s, "start")
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.trashCards.length === 1, "手札が相手より多いと召喚できない")
}

console.log("=== 2. N7 リターンドロー（22-123-1）：アタックステップ開始時に1枚戻る・対話選択・カード名ターン1回 ===")
{
    // 非対話：トラッシュに2枚あっても1枚だけ戻る（Q26143）
    const s = game("n7-two")
    s.players.p1.hand = []
    s.players.p1.trashCards = [RETURN_DRAW, RETURN_DRAW]
    s.turnPlayer = "p1"
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === RETURN_DRAW, "2枚あっても1枚だけ手札に戻る")
    assert(s.players.p1.trashCards.length === 1, "もう1枚はトラッシュに残る")
    // 同じターンにもう一度アタックステップ開始が来ても戻らない
    fireStepTriggers(s, "attack")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "同一ターン2回目は戻らない")
}
{
    // 対話あり：BSC22-123 と旧 BS01-123 の両方があるとき、持ち主が旧 BS01-123 を選んで戻せる
    const s = game("n7-interactive", true)
    s.players.p1.hand = []
    s.players.p1.trashCards = [OLD_RETURN, RETURN_DRAW]
    s.turnPlayer = "p1"
    s.phase = "attack"
    fireStepTriggers(s, "attack")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card", "複数枚あるときは選択待ちで中断する")
    assert(s.pendingChoice!.cardIndices?.length === 2, "旧版BS01-123も含めて2枚が候補に出る")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) // index 0 = OLD_RETURN
    assert(s.pendingChoice === null, "選択後に再開して完了する")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === OLD_RETURN, "選んだ旧版BS01-123が手札に戻る")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === RETURN_DRAW, "BSC22-123はトラッシュに残る")
    // 同一ターン2回目は戻らない（カード名ターン1回）
    fireStepTriggers(s, "attack")
    assert(s.pendingChoice === null && s.players.p1.hand.length === 1, "旧版を戻したあとも同一ターン2回目は戻らない")
}
{
    // 動かない：旧 BS01-123 だけでは戻らない／相手のアタックステップ開始時には戻らない
    const s1 = game("n7-old-only")
    s1.players.p1.hand = []
    s1.players.p1.trashCards = [OLD_RETURN]
    s1.turnPlayer = "p1"
    s1.phase = "attack"
    fireStepTriggers(s1, "attack")
    assert(s1.players.p1.hand.length === 0 && s1.players.p1.trashCards.length === 1, "旧版BS01-123だけでは戻らない")

    const s2 = game("n7-opp-turn")
    s2.players.p1.hand = []
    s2.players.p1.trashCards = [RETURN_DRAW]
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    fireStepTriggers(s2, "attack")
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.trashCards.length === 1, "相手のアタックステップ開始時には戻らない")
}

console.log("=== 3. F24 魔帝の墓標（22-105-1）：singleCoreCantAct の装甲判定とスピリット/アルティメット ===")
{
    const s = game("f24-lv1")
    putNexus(s, "p1", GRAVE, 0) // Lv1
    const mySp1 = putSpirit(s, "p1", VANILLA, 1)
    const mySp2 = putSpirit(s, "p1", VANILLA, 2)
    const oppUlt1 = putUltimate(s, "p2", TEST_ULT, 1)
    const oppArmor1 = putSpirit(s, "p2", ARMOR_PURPLE, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(validateAttack(s, "p1", mySp1.instanceId) !== null, "コア1個の自分スピリットはアタック不可")
    assert(validateAttack(s, "p1", mySp2.instanceId) === null, "コア2個の自分スピリットはアタック可")
    // ブロック判定（p1 の mySp2 がアタック中）
    s.battle = { attackerInstanceId: mySp2.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = false
    assert(validateBlock(s, "p2", oppUlt1.instanceId) !== null, "コア1個の相手アルティメットはブロック不可（Q23612）")
    assert(validateBlock(s, "p2", oppArmor1.instanceId) === null, "装甲：紫のコア1個スピリットはブロック可")
    // 相手ターンのアタック判定
    s.battle = null
    s.turnPlayer = "p2"
    assert(validateAttack(s, "p2", oppUlt1.instanceId) !== null, "コア1個の相手アルティメットはアタック不可")
    assert(validateAttack(s, "p2", oppArmor1.instanceId) === null, "装甲：紫のコア1個スピリットはアタック可")
}

console.log("=== 4. F24 魔帝の墓標（22-105-2）：装甲持ちは宣言不可・支払い後コア1/0は宣言不可・コア4から2個支払い ===")
{
    const s = game("f24-lv2")
    putNexus(s, "p1", GRAVE, 3) // Lv2
    const oppArmor4 = putSpirit(s, "p2", ARMOR_PURPLE, 4)
    const opp3 = putSpirit(s, "p2", VANILLA, 3)
    const opp2 = putSpirit(s, "p2", VANILLA, 2)
    const opp4 = putSpirit(s, "p2", VANILLA, 4)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(validateAttack(s, "p2", oppArmor4.instanceId) !== null, "装甲：紫の相手スピリットはコアを置けないためアタック不可（Q23613）")
    assert(validateAttack(s, "p2", opp3.instanceId) !== null, "コア3個は2個置くとコア1個になりLv1効果でアタック不可（Q23614）")
    assert(validateAttack(s, "p2", opp2.instanceId) !== null, "コア2個は2個置くと0個になるためアタック不可（Q23615）")
    assert(validateAttack(s, "p2", opp4.instanceId) === null, "コア4個の相手スピリットはアタック可")
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p2", { type: "attack", instanceId: opp4.instanceId })
    assert(opp4.cores === 2 && s.players.p2.trashCores === trashBefore + 2, "アタックでコア2個がトラッシュに置かれる")
}
{
    // 魔帝の墓標が2枚あると合計4個置く（コア6個から4個置く。コア5個は残り1個で不可）
    const s = game("f24-lv2-double")
    putNexus(s, "p1", GRAVE, 3)
    putNexus(s, "p1", GRAVE, 3)
    const opp5 = putSpirit(s, "p2", VANILLA, 5)
    const opp6 = putSpirit(s, "p2", VANILLA, 6)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(validateAttack(s, "p2", opp5.instanceId) !== null, "2枚あるときコア5個は残り1個になるため不可")
    assert(validateAttack(s, "p2", opp6.instanceId) === null, "2枚あるときコア6個はアタック可")
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p2", { type: "attack", instanceId: opp6.instanceId })
    assert(opp6.cores === 2 && s.players.p2.trashCores === trashBefore + 4, "2枚で合計4個トラッシュに置かれる")
}
{
    // Lv1 や自分のアタックには税が掛からない
    const s = game("f24-own-attack")
    putNexus(s, "p1", GRAVE, 3) // Lv2
    const mySp2 = putSpirit(s, "p1", VANILLA, 2)
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(validateAttack(s, "p1", mySp2.instanceId) === null, "自分のアタックにはLv2税は掛からない")
    const trashBefore = s.players.p1.trashCores
    handleAction(s, "p1", { type: "attack", instanceId: mySp2.instanceId })
    assert(mySp2.cores === 2 && s.players.p1.trashCores === trashBefore, "自分のアタックではコアを置かない")
}

console.log("=== 5. F24 既存カード（BS27-013 アリオク）：払ってコア0になる個体はアタック不可 ===")
{
    const s = game("f24-ariok")
    putSpirit(s, "p1", ARIOK, 3) // Lv2
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 2)
    opp1.underCards = [VANILLA]
    opp2.underCards = [VANILLA]
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(validateAttack(s, "p2", opp1.instanceId) !== null, "コア1個は1個払うと0個になるためアタック宣言不可")
    assert(validateAttack(s, "p2", opp2.instanceId) === null, "コア2個は1個払ってアタック宣言可")
}

console.log("=== すべて合格 ===")
