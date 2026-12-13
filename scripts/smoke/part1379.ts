// smoke パート1379（BS31 u17：F17 selfSummonCost の場のカード名条件、F18 bpMinus の countCounter と onlyRecordNewlyZero・【分散】との両立。docs/design/BS31_UNITS.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const WALL = "BS31-110" // とうせんぼウォール（黄・マジック・コスト4・軽減黄3）
const FIREBALL = "BS31-111" // 火球アタック（黄・マジック・コスト5・軽減黄3）
const KOPPA = "BS31-CP05" // 家臣天狗コッパ（黄・スピリット・系統：家臣・妖戒）
const RECOVER = "BS31-109" // イエローリカバー（黄・マジック・コスト3）
const BUNSAN2 = "BS29-031" // 【分散：2】持ち（Lv2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const HIGH_BP = "BS01-X01" // 龍皇ジークフリード（赤・Lv1 BP4000 / Lv3 BP9000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RECOVER).name === "イエローリカバー" && getCard(RECOVER).type === "magic", "RECOVERはイエローリカバー")
    assert(getCard(WALL).name === "とうせんぼウォール" && getCard(WALL).cost === 4 && getCard(WALL).reduction.length === 3, "WALLはとうせんぼウォール（コスト4・軽減3）")
    assert(getCard(FIREBALL).name === "火球アタック" && getCard(FIREBALL).cost === 5, "FIREBALLは火球アタック")
    assert(getCard(KOPPA).name === "家臣天狗コッパ" && getCard(KOPPA).family.includes("妖戒"), "KOPPAは系統「妖戒」持ち")
    assert(getCard(BUNSAN2).type === "spirit", "BUNSAN2はスピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F17 動く：自分の[ヌリカベ]がいる間、黄シンボル0でもコスト1で使用できる ===")
{
    const s = game("f17-ok")
    const nurikabe = put(s, "p1", VANILLA, 1)
    nurikabe.namesAsContinuous = ["ヌリカベ"]
    s.players.p1.hand = [WALL]
    s.players.p1.reserve = 1
    assert(effectiveCost(s, "p1", getCard(WALL), true) === 1, "自分の[ヌリカベ]がいれば軽減すべて満たしコスト1")
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `コスト1でとうせんぼウォールを使用できる（${err ?? "ok"}）`)
    assert(s.players.p1.reserve === 0, "リザーブ1個だけ消費して使用された")
}

console.log("=== 2. F17 動かない：[ヌリカベ]不在・相手の[ヌリカベ]のみでは通常の軽減 ===")
{
    const s = game("f17-ng")
    put(s, "p1", VANILLA, 1)
    const oppNurikabe = put(s, "p2", VANILLA, 1)
    oppNurikabe.namesAsContinuous = ["ヌリカベ"]
    s.players.p1.hand = [WALL]
    assert(effectiveCost(s, "p1", getCard(WALL), true) === 4, "自分の[ヌリカベ]がいなければ（相手側のみでは）通常コスト4")
}

console.log("=== 3. F18 動く：ソウルコア支払いで系統「妖戒」3体→相手3体をBP-6000しBP0のみ破壊 ===")
{
    const s = game("f18-ok")
    put(s, "p1", KOPPA, 1)
    put(s, "p1", KOPPA, 1)
    put(s, "p1", KOPPA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.reserve = 5
    put(s, "p2", VANILLA, 1) // BP1000 → BP0で破壊
    put(s, "p2", VANILLA, 1) // BP1000 → BP0で破壊
    const t3 = put(s, "p2", HIGH_BP, 6) // Lv3 BP10000 → BP4000で生存
    s.players.p1.hand = [FIREBALL]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア支払いで火球アタックを使用できる（${err ?? "ok"}）`)
    const aliveIds = s.players.p2.field.spirits.map((sp) => sp.instanceId)
    assert(aliveIds.length === 1, `3体のうちBP0になった2体だけが破壊され1体残る（残=${aliveIds.length}）`)
    assert(aliveIds.includes(t3.instanceId), "BP10000の個体は破壊されずに残る")
    assert(effectiveBp(s, "p2", t3) === 4000, `BP10000の個体はBP-6000されBP4000（実測=${effectiveBp(s, "p2", t3)}）`)
}

console.log("=== 4. F18 動かない：ソウルコア支払いで系統「妖戒」0体なら何も起きない／元からBP0は破壊されない ===")
{
    const s = game("f18-zero")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.reserve = 5
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [FIREBALL]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `妖戒0体でも使用はできる（${err ?? "ok"}）`)
    assert(s.players.p2.field.spirits.length === 1 && effectiveBp(s, "p2", oppSp) === 1000, "妖戒0体なので対象0体でBPも変わらず破壊も起きない")

    // 元からBP0の個体は onlyRecordNewlyZero で破壊されない
    const s2 = game("f18-already-zero")
    put(s2, "p1", KOPPA, 1)
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.reserve = 5
    const alreadyZero = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p1", null, { type: "bpMinus", amount: 1000, count: 1 })
    assert(effectiveBp(s2, "p2", alreadyZero) === 0, "前提：相手スピリットは元からBP0")
    s2.players.p1.hand = [FIREBALL]
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err2 === null, `元からBP0の相手に対しても使用できる（${err2 ?? "ok"}）`)
    assert(s2.players.p2.field.spirits.length === 1, "元からBP0の個体は破壊されない")
}

console.log("=== 5. F18×【分散】動く：ソウルコア支払い＋妖戒1体なら対象1体なので【分散：2】で2体になる ===")
{
    const s = game("f18-bunsan-1")
    const atk = put(s, "p1", BUNSAN2, 3) // Lv2 で【分散：2】
    put(s, "p1", KOPPA, 1) // 妖戒1体
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.reserve = 5
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    s.players.p1.hand = [FIREBALL]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `【分散：2】バトル中に使用できる（${err ?? "ok"}）`)
    assert(s.players.p2.field.spirits.length === 1, `妖戒1体→【分散：2】で2体破壊され1体残る（残=${s.players.p2.field.spirits.length}）`)
}

console.log("=== 6. F18×【分散】動かない：ソウルコア支払い＋妖戒2体なら対象2体なので【分散：2】は発揮しない（Q914・Q25423） ===")
{
    const s = game("f18-bunsan-2")
    const atk = put(s, "p1", BUNSAN2, 3) // Lv2 で【分散：2】
    put(s, "p1", KOPPA, 1)
    put(s, "p1", KOPPA, 1) // 妖戒2体
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.reserve = 5
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    s.players.p1.hand = [FIREBALL]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `【分散：2】バトル中に使用できる（${err ?? "ok"}）`)
    assert(s.players.p2.field.spirits.length === 2, `妖戒2体→【分散】不発で2体だけ破壊され2体残る（残=${s.players.p2.field.spirits.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1379）")
