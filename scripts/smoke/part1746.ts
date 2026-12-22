// smoke パート1746（BS37-003 甲獣キャノン・ピューマ：でオープンするカードを3枚にする。
// 「3枚にする」は置き換えで体数分積み上がらず、『自分のアタックステップ』限定。#1749）
import { act, assert, createGame, createInstance, enableSoulCore, getCard, refreshLevelAsOverrides} from "./helpers"
import type { GameState, PlayerId} from "./helpers"
import { keywordRevealCount} from "../../server/src/logic/keywords/keywordReveal"

const PUMA = "BS37-003" // 甲獣キャノン・ピューマ（赤・コスト3）
const TIGER = "BS37-X01" // 寅の十二神皇リボル・ティーガ（赤・コスト7・2枚オープン）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PUMA).name === "甲獣キャノン・ピューマ" && getCard(PUMA).cost === 3, "PUMAは甲獣キャノン・ピューマ")
    assert(getCard(TIGER).name === "寅の十二神皇リボル・ティーガ" && getCard(TIGER).cost === 7, "TIGERはリボル・ティーガ")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
}

function game(seed: string, pumas: number): { s: GameState; tiger: ReturnType<typeof createInstance>} {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "red", p2: "red"})
    enableSoulCore(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    // ：ソウルコアがライフにある
    s.players.p1.soulCore = { zone: "life" }
    const put = (cardId: string, cores: number) => {
        const inst = createInstance(cardId, s.turn, cores)
        s.players.p1.field.spirits.push(inst)
        return inst
    }
    const tiger = put(TIGER, 1)
    for (let i = 0; i < pumas; i++) put(PUMA, 2) // Lv2
    refreshLevelAsOverrides(s)
    return { s, tiger }
}

function attackAndCountHand(seed: string, pumas: number): number {
    const { s, tiger } = game(seed, pumas)
    act(s, "p1", { type: "nextPhase"}) // メイン → アタック
    const err = act(s, "p1", { type: "attack", instanceId: tiger.instanceId})
    assert(err === null, `アタック宣言が通る: ${String(err)}`)
    return s.players.p1.hand.length
}

console.log("=== 1. ピューマ1体：は3枚オープンする ===")
{
    assert(attackAndCountHand("puma1", 1) === 3, "手札に3枚加わる")
}

console.log("=== 2. ピューマ2体でも3枚（体数分積み上がらない） ===")
{
    assert(attackAndCountHand("puma2", 2) === 3, "手札に3枚だけ加わる")
}

console.log("=== 3. ピューマなし：印刷どおり2枚 ===")
{
    assert(attackAndCountHand("puma0", 0) === 2, "手札に2枚加わる")
}

console.log("=== 4. 『自分のアタックステップ』外では効かない ===")
{
    const { s} = game("puma-phase", 2)
    s.phase = "attack"
    s.turnPlayer = "p1"
    assert(keywordRevealCount(s, "p1", "hogeki", 2) === 3, "自分のアタックステップでは3枚")
    s.turnPlayer = "p2"
    assert(keywordRevealCount(s, "p1", "hogeki", 2) === 2, "相手のアタックステップ（ブロック時）では2枚のまま")
    s.turnPlayer = "p1"
    s.phase = "main"
    assert(keywordRevealCount(s, "p1", "hogeki", 2) === 2, "自分のメインステップでは2枚のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1746）")
