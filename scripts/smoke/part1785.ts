// smoke パート1785（BS39-RV030 偶像の館：removeCores のアルティメット対象漏れ）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RV030 = "BS39-RV030" // 偶像の館（紫・ネクサス・コスト4・Lv1:0/Lv2:3）
const MAUCHU = "BS38-X05" // 子の十二神皇マウチュー（黄・スピリット・コスト2・神皇・召喚時【封印】）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3:1/Lv4:3）
const NEXUS = "BS38-RV028" // 血塗られた魔具（紫・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RV030).name === "偶像の館" && getCard(RV030).type === "nexus", "RV030は偶像の館")
    assert(getCard(MAUCHU).name === "子の十二神皇マウチュー" && getCard(MAUCHU).family.includes("神皇"), "MAUCHUは神皇")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(NEXUS).name === "血塗られた魔具" && getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS39-RV030-e1: 自分が《封印》したとき相手のアルティメットのコア1個をリザーブに置く（ネクサスは対象外） ===")
{
    const s = game("rv030-e1-ult")
    enableSoulCore(s)
    putNexus(s, "p1", RV030, 1) // Lv1（e2 は Lv2 のみなので e1 だけ発火）
    const ult = putUltimate(s, "p2", ULT, 3)
    const nx = putNexus(s, "p2", NEXUS, 1)
    s.players.p1.hand = [MAUCHU]
    const beforeReserve = s.players.p2.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
    assert(s.players.p1.soulCore?.zone === "life", "RV030-e1: 封印が実行されてソウルコアがライフへ移る")
    assert(ult.cores === 2, `RV030-e1: 相手のアルティメットのコアが1個減る（実際=${ult.cores}）`)
    assert(s.players.p2.reserve === beforeReserve + 1, "RV030-e1: 相手のリザーブが1増える")
    assert(nx.cores === 1, "RV030-e1: ネクサスのコアは減らない")
}

console.log("=== 2. BS39-RV030-e2: Lv2 で神皇を召喚したとき相手のアルティメットのコアを1個になるようにリザーブに置く ===")
{
    const s = game("rv030-e2-ult")
    // ソウルコアなしなので【封印】は発火せず e2 だけ発火する
    putNexus(s, "p1", RV030, 3) // Lv2
    const ult = putUltimate(s, "p2", ULT, 4)
    const nx = putNexus(s, "p2", NEXUS, 2)
    s.players.p1.hand = [MAUCHU]
    const beforeReserve = s.players.p2.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(ult.cores === 1, `RV030-e2: 相手のアルティメットのコアが1個になる（実際=${ult.cores}）`)
    assert(s.players.p2.reserve === beforeReserve + 3, "RV030-e2: 相手のリザーブが3増える")
    assert(nx.cores === 2, "RV030-e2: ネクサスのコアは減らない")
}

console.log("=== 3. 動かない場面: RV030 が Lv1 のときは神皇を召喚しても e2 は発火しない ===")
{
    const s = game("rv030-e2-lv1-nofire")
    putNexus(s, "p1", RV030, 1) // Lv1
    const ult = putUltimate(s, "p2", ULT, 4)
    s.players.p1.hand = [MAUCHU]
    const beforeReserve = s.players.p2.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(ult.cores === 4, `RV030-e2(Lv1): アルティメットのコアは減らない（実際=${ult.cores}）`)
    assert(s.players.p2.reserve === beforeReserve, "RV030-e2(Lv1): 相手のリザーブも増えない")
}

console.log("すべてのチェックに合格しました 🎉（part1785）")
