// smoke パート1332（BSC16-u03：F10 placeCores の上限 countMax。issue #1061）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const DANCER = "BSC16-017" // ［情熱ダンサー］フォンニーナ（アブソリューツ）
const ABSOLUTES = ["BSC16-010", "BSC16-011", "BSC16-013", "BSC16-015"] // アブソリューツ
const VANILLA = "BS01-002" // ロクケラトプス

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [DANCER]
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DANCER).team?.includes("アブソリューツ") === true, "017はアブソリューツ")
    assert(ABSOLUTES.every((id) => getCard(id).team?.includes("アブソリューツ") === true), "4枚ともアブソリューツ")
}

console.log("=== F10 上限超過: アブソリューツ5体（自身含む）でも置くのは最大3個 ===")
{
    const s = game("f10-over-max")
    for (const id of ABSOLUTES) put(s, "p1", id, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "017を召喚する")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === DANCER)
    assert(summoned !== undefined && summoned.cores === 4, "維持コア1個＋上限3個でコア4個（5個にはならない）")
}

console.log("=== F10 上限未満: アブソリューツ2体（自身含む）なら数えたとおり2個 ===")
{
    const s = game("f10-under-max")
    put(s, "p1", ABSOLUTES[0]!, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "017を召喚する")
    const summoned = s.players.p1.field.spirits.find((i) => i.cardId === DANCER)
    assert(summoned !== undefined && summoned.cores === 3, "維持コア1個＋2個でコア3個")
}



console.log("すべてのチェックに合格しました 🎉（part1332）")
