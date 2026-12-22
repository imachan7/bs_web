// smoke パート1365（BS31 u03：F1 の続き fieldEvent selfHasSoulCore ＋ N1【連刃】。issue #1141）
// 【連刃】の義務は Q939〜Q943、破壊判定は Q934〜Q936、相打ちの X01-3 は Q5330。
// 【呪撃】は2体とも対象（確定規則94行・155行）。アタッカー側「ブロックされたとき」は1回だけ（仮）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { attachBrave } from "../../server/src/logic/brave"

const SOUL_AURA = "BS31-097" // ソウルオーラ（赤・マジック・コスト3）
const KAREN = "BS31-098" // 火炎烈破斬（赤・マジック・コスト4）
const SOUL_DRAW = "BS31-099" // ソウルドロー（赤・マジック・コスト5）
const CP01 = "BS31-CP01" // 筆頭家臣アカツキドラゴン（赤・家臣/武竜・Lv1 BP5000 Lv2 BP7000）
const X01 = "BS31-X01" // 戦国龍ソウルドラゴン（赤・主君/武竜・Lv1 BP7000 Lv2 BP10000）
const SD001 = "SD29-001" // イクサトカゲ（Lv3 BP4000）
const SD002 = "SD29-002" // ムシャダリュー（バニラ）
const SD003 = "SD29-003" // オオソデプテラ（Lv1 BP1000 Lv2 BP2000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000）
const BIG = "BS31-009" // ヨロイステゴ（赤・Lv1 BP10000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const ARMOR_RED = "BS02-040" // ロブスターク（【装甲：赤】Lv1 BP1000）
const JUGEKI = "BS02-015" // ハンプダンプ（【呪撃】Lv2 BP4000）
const BRAVE = "BS31-074" // 鎧飛竜オーソデルガー（赤・ブレイヴ・合体時BP+3000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SOUL_AURA).name === "ソウルオーラ" && getCard(SOUL_AURA).type === "magic", "SOUL_AURAはソウルオーラ")
    assert(getCard(KAREN).name === "火炎烈破斬" && getCard(KAREN).type === "magic", "KARENは火炎烈破斬")
    assert(getCard(SOUL_DRAW).name === "ソウルドロー" && getCard(SOUL_DRAW).type === "magic", "SOUL_DRAWはソウルドロー")
    assert(getCard(CP01).name === "筆頭家臣アカツキドラゴン" && getCard(CP01).family.includes("家臣"), "CP01は筆頭家臣アカツキドラゴン")
    assert(getCard(X01).name === "戦国龍ソウルドラゴン" && getCard(X01).family.includes("主君"), "X01は戦国龍ソウルドラゴン")
    assert(getCard(SD001).name === "イクサトカゲ" && getCard(SD002).name === "ムシャダリュー" && getCard(SD003).name === "オオソデプテラ", "SD29-001〜003")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(BIG).name === "ヨロイステゴ" && getCard(ULT).type === "ultimate", "BIG/ULT")
    assert(getCard(ARMOR_RED).name === "ロブスターク" && getCard(JUGEKI).name === "ハンプダンプ", "ARMOR_RED/JUGEKI")
    assert(getCard(BRAVE).name === "鎧飛竜オーソデルガー" && getCard(BRAVE).type === "brave", "BRAVEは鎧飛竜オーソデルガー")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

// cores は通常コア数。soul=true ならソウルコアも載せる（合計 cores+1）
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    return inst
}

function attack(s: GameState, attackerId: string): void {
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
}

function closeFlash(s: GameState): void {
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === inst.instanceId)

console.log("=== 1. 1体ブロックは現行どおり（勝ち／相打ち／ブロッカーが離れる） ===")
{
    const s = game("one-win")
    const atk = put(s, "p1", BIG, 1) // BP10000
    const blk = put(s, "p2", VANILLA, 1) // BP1000
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    closeFlash(s)
    assert(!onField(s, "p2", blk) && onField(s, "p1", atk), "勝ち：ブロッカーだけ破壊される")
    assert(s.players.p2.life === 5, "勝ち：ライフは減らない")
}
{
    const s = game("one-mutual")
    const atk = put(s, "p1", VANILLA, 1)
    const blk = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    closeFlash(s)
    assert(!onField(s, "p1", atk) && !onField(s, "p2", blk), "相打ち：両方破壊される")
    assert(s.players.p2.life === 5, "相打ち：ライフは減らない")
}
{
    const s = game("one-leave")
    const atk = put(s, "p1", BIG, 1)
    const blk = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    destroySpirit(s, "p2", blk.instanceId)
    closeFlash(s)
    assert(onField(s, "p1", atk), "ブロッカーが離れる：アタッカーは残る")
    assert(s.players.p2.life === 5, "ブロッカーが離れる：ブロック成立のままライフは減らない")
}

console.log("=== 2. 【連刃】2体とも破壊＋X01-3 でライフ-2 ===")
{
    const s = game("renjin-two")
    const atk = put(s, "p1", X01, 3, true) // 合計4コア、支払い後3コア Lv2 BP10000
    const b1 = put(s, "p2", VANILLA, 1)
    const b2 = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    assert(s.battle?.renjin !== undefined, "【連刃】が立っている")
    declareBlock(s, "p2", b1.instanceId)
    assert(s.pendingChoice?.renjinSecondBlocker !== undefined, "2体目を選ぶ待ちが立つ")
    assert(s.pendingChoice?.optional === false, "義務を受ける個体が残るので1体では確定できない")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId })
    assert(s.battle?.coBlockerInstanceId === b2.instanceId, "2体目が coBlocker になる")
    closeFlash(s)
    assert(!onField(s, "p2", b1) && !onField(s, "p2", b2), "2体とも破壊される")
    assert(onField(s, "p1", atk), "アタッカーは残る")
    assert(s.players.p2.life === 3, "X01-3：破壊した2体ぶんライフ-2")
}

console.log("=== 3. 【連刃】片方に負けてアタッカー破壊（Q935） ===")
{
    const s = game("renjin-lose-one")
    const atk = put(s, "p1", X01, 1, true) // 合計2コア Lv1 BP7000
    const small = put(s, "p2", VANILLA, 1) // BP1000
    const big = put(s, "p2", BIG, 1) // BP10000
    attack(s, atk.instanceId)
    declareBlock(s, "p2", small.instanceId)
    handleAction(s, "p2", { type: "resolveChoice", instanceId: big.instanceId })
    closeFlash(s)
    assert(!onField(s, "p1", atk), "アタッカーは破壊される")
    assert(!onField(s, "p2", small) && onField(s, "p2", big), "小さい方は破壊され、大きい方は残る")
    assert(s.players.p2.life === 5, "Lv1なのでX01-3は発揮せずライフは減らない")
}

console.log("=== 4. 【連刃】相打ちでも X01-3 が数える（Q5330） ===")
{
    const s = game("renjin-mutual")
    const atk = put(s, "p1", X01, 3, true) // 支払い後 Lv2 BP10000
    const b1 = put(s, "p2", BIG, 1) // BP10000 相打ち
    const b2 = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", b1.instanceId)
    handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId })
    closeFlash(s)
    assert(!onField(s, "p1", atk) && !onField(s, "p2", b1) && !onField(s, "p2", b2), "3体とも破壊される")
    assert(s.players.p2.life === 3, "相打ちでも破壊した2体ぶんライフ-2")
}

console.log("=== 5. 【連刃】ブロックできるのが1体だけならその1体で確定（Q939） ===")
{
    const s = game("renjin-only-one")
    const atk = put(s, "p1", X01, 3, true)
    const b1 = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    const err = handleAction(s, "p2", { type: "takeLife" })
    // フラッシュ①中は takeLife 自体が不可。閉じてから確かめる
    closeFlash(s)
    const err2 = handleAction(s, "p2", { type: "takeLife" })
    assert(err !== null && err2 !== null, "義務があるのでライフでは受けられない")
    handleAction(s, "p2", { type: "block", instanceId: b1.instanceId })
    assert(s.pendingChoice === null, "2体目がいないので選択待ちは立たない")
    closeFlash(s)
    assert(!onField(s, "p2", b1), "1体が破壊される")
    assert(s.players.p2.life === 4, "X01-3：1体ぶんライフ-1")
}

console.log("=== 6. 【連刃】義務を受けない個体だけなら自由（Q940） ===")
{
    const s = game("renjin-unaffected")
    const atk = put(s, "p1", X01, 3, true)
    const a1 = put(s, "p2", ARMOR_RED, 1) // 【装甲：赤】
    const a2 = put(s, "p2", ARMOR_RED, 1)
    attack(s, atk.instanceId)
    closeFlash(s)
    const err = handleAction(s, "p2", { type: "takeLife" })
    assert(err === null, "誰も義務を受けないのでライフで受けられる")
    assert(s.players.p2.life === 4, "ライフ-1（シンボル1つ）")
    assert(onField(s, "p2", a1) && onField(s, "p2", a2), "装甲持ちは場に残る")
}

console.log("=== 7. 【連刃】成立後に1体／全員が離れる ===")
{
    const s = game("renjin-one-leaves")
    const atk = put(s, "p1", X01, 3, true)
    const b1 = put(s, "p2", VANILLA, 1)
    const b2 = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", b1.instanceId)
    handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId })
    destroySpirit(s, "p2", b1.instanceId)
    closeFlash(s)
    assert(!onField(s, "p2", b2) && onField(s, "p1", atk), "残った1体だけが比べられて破壊される")
    assert(s.players.p2.life === 4, "X01-3：比べた1体ぶんだけライフ-1")
}
{
    const s = game("renjin-all-leave")
    const atk = put(s, "p1", X01, 3, true)
    const b1 = put(s, "p2", VANILLA, 1)
    const b2 = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", b1.instanceId)
    handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId })
    destroySpirit(s, "p2", b1.instanceId)
    destroySpirit(s, "p2", b2.instanceId)
    closeFlash(s)
    assert(onField(s, "p1", atk), "全員離れてもアタッカーは残る")
    assert(s.players.p2.life === 5, "ブロック成立のままライフは減らない")
}

console.log("=== 8. 【呪撃】は【連刃】でバトルした2体とも対象 ===")
{
    const s = game("jugeki-both")
    const atk = put(s, "p1", JUGEKI, 3) // Lv2 BP4000【呪撃】
    const b1 = put(s, "p2", BIG, 1) // BP10000（BP比較では残る）
    const b2 = put(s, "p2", BIG, 1)
    attack(s, atk.instanceId)
    // 【連刃】の義務だけを立てる（X01 以外のアタッカーで【呪撃】との重なりを見る）
    s.battle!.renjin = { sourceInstanceId: atk.instanceId, seq: 1, sourceColors: ["red"] }
    declareBlock(s, "p2", b1.instanceId)
    handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId })
    closeFlash(s)
    assert(!onField(s, "p1", atk), "アタッカーはBP比較で破壊される")
    assert(!onField(s, "p2", b1) && !onField(s, "p2", b2), "【呪撃】で2体とも破壊される")
}

console.log("=== 9. CP01-1：ソウルコアがある間だけ、ブロックされたときにライフを減らす ===")
{
    const s = game("cp01-soul")
    put(s, "p1", CP01, 1, true) // ソウルコア載せ
    const atk = put(s, "p1", X01, 1) // 主君。ソウルコア無しなので【連刃】は立たない
    const blk = put(s, "p2", VANILLA, 1) // BP1000 スピリット
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    assert(s.players.p2.life === 4, "ブロックされた時点で相手ライフ-1")
    closeFlash(s)
}
{
    const s = game("cp01-no-soul")
    put(s, "p1", CP01, 1) // ソウルコア無し
    const atk = put(s, "p1", X01, 1)
    const blk = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    assert(s.players.p2.life === 5, "ソウルコアが無ければ発揮しない")
    closeFlash(s)
}
{
    const s = game("cp01-ultimate")
    const cp = put(s, "p1", CP01, 1, true) // 家臣自身がアタック
    const blk = put(s, "p2", ULT, 1) // BP6000 アルティメット（15000以下）
    attack(s, cp.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    assert(s.players.p2.life === 4, "アルティメットにブロックされてもライフ-1")
    closeFlash(s)
}
{
    const s = game("cp01-too-big")
    const cp = put(s, "p1", CP01, 1, true)
    const blk = put(s, "p2", BIG, 1) // BP10000 スピリット（5000超）
    attack(s, cp.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    assert(s.players.p2.life === 5, "BP5000超のスピリットでは発揮しない")
    closeFlash(s)
}

console.log("=== 10. CP01-2：Lv2【真・激突】はアルティメットでもブロック義務 ===")
{
    const s = game("cp01-must-block")
    const cp = put(s, "p1", CP01, 3) // Lv2
    const blk = put(s, "p2", ULT, 1)
    attack(s, cp.instanceId)
    closeFlash(s)
    const err = handleAction(s, "p2", { type: "takeLife" })
    assert(err !== null, "アルティメットがいてもライフでは受けられない")
    handleAction(s, "p2", { type: "block", instanceId: blk.instanceId })
    closeFlash(s)
    assert(!onField(s, "p2", blk) && onField(s, "p1", cp), "CP01 Lv2 BP7000がアルティメットBP6000に勝つ")
}

console.log("=== 11. X01-1：召喚時 BP20000以下の相手アルティメットすべて破壊 ===")
{
    const s = game("x01-summon")
    const ult = put(s, "p2", ULT, 1) // BP6000
    const van = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [X01]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `X01を召喚できる（${err}）`)
    assert(!onField(s, "p2", ult), "相手アルティメットが破壊される")
    assert(onField(s, "p2", van), "相手スピリットは破壊されない")
}

console.log("=== 12. SD29-001/003：ソウルコアの間のBP+と、ブロックされたときドロー ===")
{
    const s = game("sd29-aura")
    const a = put(s, "p1", SD001, 5, true) // Lv3 BP4000 +6000
    assert(effectiveBp(s, "p1", a) === 10000, "SD29-001：ソウルコアがある間BP+6000")
    const b = put(s, "p1", SD003, 2) // Lv2 BP2000（ソウルコアは a の上）
    assert(effectiveBp(s, "p1", b) === 2000, "SD29-003：ソウルコアが無ければBP+しない")
    const van = put(s, "p1", SD002, 1)
    assert(effectiveBp(s, "p1", van) === 3000, "SD29-002：バニラは素のBP")
}
{
    const s = game("sd29-blocked-draw")
    const atk = put(s, "p1", SD003, 1)
    const blk = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    assert(s.players.p1.hand.length === handBefore + 1, "SD29-003：ブロックされたとき1枚ドロー")
    closeFlash(s)
}

console.log("=== 13. BS31-097/099：ソウルオーラとソウルドロー ===")
{
    const s = game("soul-aura")
    const a = put(s, "p1", VANILLA, 0, true) // ソウルコア載せ Lv1 BP1000
    const b = put(s, "p1", SD002, 1) // BP3000
    s.players.p1.hand = [SOUL_AURA]
    handleAction(s, "p1", { type: "nextPhase" })
    // フラッシュマジックはバトル中のフラッシュで使う。アタックしてフラッシュ①で使用
    handleAction(s, "p1", { type: "attack", instanceId: b.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `ソウルオーラを使用できる（${err}）`)
    assert(effectiveBp(s, "p1", a) === 7000, "ソウルコア持ちは+6000")
    assert(effectiveBp(s, "p1", b) === 6000, "ほかの自分のスピリットは+3000")
}
{
    const s = game("soul-draw-main")
    s.players.p1.hand = [SOUL_DRAW]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルドローを使用できる（${err}）`)
    assert(s.players.p1.hand.length === 3, "メイン：2枚＋ソウルコア使用で1枚ドロー")
}
{
    const s = game("soul-draw-no-soul")
    s.players.p1.hand = [SOUL_DRAW]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `ソウルドローを使用できる（${err}）`)
    assert(s.players.p1.hand.length === 2, "メイン：ソウルコア未使用なら2枚ドロー")
}

console.log("=== 14. BS31-098：合体ブレイヴ破壊後、ソウルコア使用ならBP7000以下も破壊 ===")
{
    const s = game("karen-soul")
    const host = put(s, "p2", BIG, 1) // BP10000
    const brave = createInstance(BRAVE, s.turn, 0)
    s.players.p2.field.spirits.push(brave)
    attachBrave(s, "p2", host, brave)
    refreshLevelAsOverrides(s)
    const small = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [KAREN]
    const atk = put(s, "p1", SD002, 1)
    attack(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `火炎烈破斬を使用できる（${err}）`)
    assert(s.players.p2.trashCards.includes(BRAVE), "合体ブレイヴが破壊される")
    assert(!onField(s, "p2", small), "ソウルコア使用でBP7000以下も破壊される")
    assert(onField(s, "p2", host), "BP10000のホストは残る")
}
{
    const s = game("karen-no-soul")
    const host = put(s, "p2", BIG, 1)
    const brave = createInstance(BRAVE, s.turn, 0)
    s.players.p2.field.spirits.push(brave)
    attachBrave(s, "p2", host, brave)
    refreshLevelAsOverrides(s)
    const small = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [KAREN]
    const atk = put(s, "p1", SD002, 1)
    attack(s, atk.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `火炎烈破斬を使用できる（${err}）`)
    assert(s.players.p2.trashCards.includes(BRAVE), "合体ブレイヴが破壊される")
    assert(onField(s, "p2", small), "ソウルコア未使用なら追加破壊は無い")
}

console.log("すべてのチェックに合格しました 🎉（part1365）")
