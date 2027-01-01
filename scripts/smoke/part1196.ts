// smoke パート1196（PROMO14 u07: SJ14-09-3「相手はターンに1回しかマジックカードを使用できない」の使用回数制限。docs/design/PROMO14_PLAN_SJ.md）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { magicUseRestriction } from "../../server/src/logic/magicUseRestriction"

const MERAK = "SJ14-09" // 究極北斗アポロドラゴン・メラク（青・アルティメット・コスト6）
const TOUSHIN = "BS03-072" // 槍兵のジェフリー（闘神・コスト1・バニラ）
const MAGIC = "BS01-123" // リターンドロー（マジック・コスト2）
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MERAK).name === "究極北斗アポロドラゴン・メラク" && getCard(MERAK).type === "ultimate", "MERAKはメラク（アルティメット）")
    assert(getCard(TOUSHIN).name === "槍兵のジェフリー" && (getCard(TOUSHIN).family ?? []).includes("闘神"), "TOUSHINは闘神")
    assert(getCard(MAGIC).name === "リターンドロー" && getCard(MAGIC).type === "magic", "MAGICはマジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.turnPlayer = "p1"
    return s
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function restricted(s: GameState, usedThisTurn: number): string | null {
    s.magicUsedThisTurn.p1 = usedThisTurn
    return magicUseRestriction(s, "p1", getCard(MAGIC), "main")
}

console.log("=== 1. 闘神がいる相手ターン、1回使った後は2回目を使えない ===")
{
    const s = game("p1196-1")
    putUltimate(s, "p2", MERAK, 2) // Lv4
    putSpirit(s, "p2", TOUSHIN, 1)
    assert(restricted(s, 0) === null, "1回目は使える")
    assert(restricted(s, 1) !== null, "1回使った後は2回目を使えない")
}

console.log("=== 2. 闘神/獣頭がいなければ制限が掛からない ===")
{
    const s = game("p1196-2")
    putUltimate(s, "p2", MERAK, 2) // Lv4。メラク自身は「スピリット」に数えない
    assert(restricted(s, 1) === null, "系統を持つスピリットがいなければ2回目も使える")
}

console.log("=== 3. Lv3 では制限が掛からない ===")
{
    const s = game("p1196-3")
    putUltimate(s, "p2", MERAK, 1) // Lv3
    putSpirit(s, "p2", TOUSHIN, 1)
    assert(restricted(s, 1) === null, "Lv3 では2回目も使える")
}

console.log("=== 4. 相手のターンでなければ制限が掛からない ===")
{
    const s = game("p1196-4")
    putUltimate(s, "p2", MERAK, 2) // Lv4
    putSpirit(s, "p2", TOUSHIN, 1)
    s.turnPlayer = "p2"
    assert(restricted(s, 1) === null, "持ち主のターンには制限が掛からない")
}

console.log("すべてのチェックに合格しました 🎉（part1196）")
