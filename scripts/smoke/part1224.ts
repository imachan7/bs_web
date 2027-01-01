// smoke パート1224（「自分の手札は相手の効果を受けない」は、相手による使用禁止も手札のカードに効かなくする。Q4942・Q20062・Q22264。フラッシュとターン1回は 2026-12-04 ユーザー確認）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handCardBanned, isFlashLockedFor } from "../../shared/rules"
import { magicUseRestriction } from "../../server/src/logic/magicUseRestriction"
import { validateCastMagic } from "../../server/src/logic/RuleValidator"

const JAKO = "BS22-033" // 相手の効果すべて
const TOWER = "BS12-067" // ネクサスの効果は防がない
const COLOSSEUM = "BS10-095" // ネクサス：自分の場のシンボルと同じ色のマジックしか使えない
const SEAL = "BS14-112"
const WIG = "BS11-082"
const CHAIN = "BS01-143"
const MERAK = "SJ14-09"
const MAGIC = "BS01-114" // 赤のマジック
const VANILLA = "BS01-002"
const FIGHTER = "BS03-072" // 系統「闘神」か「獣頭」

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [[JAKO, "ジャコウ・キャット"], [TOWER, "月光集める塔"], [COLOSSEUM, "俊星流れるコロッセオ"], [SEAL, "封渦斬"], [WIG, "ウィッグバインド"], [CHAIN, "ディバインチェイン"], [MERAK, "究極北斗アポロドラゴン・メラク"], [MAGIC, "バスタースピア"], [FIGHTER, "槍兵のジェフリー"]]
    for (const [id, n] of names) assert(getCard(id).name === n, `${id} は ${n}`)
}

function game(seed: string, immune: string | null): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "main"
    if (immune) put(s, "p1", immune)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string): void {
    const c = getCard(cardId)
    const inst = createInstance(cardId, s.turn, c.levels[c.levels.length - 1]!.cores)
    const f = s.players[pid].field
    ;(c.type === "ultimate" ? f.ultimates : c.type === "nexus" ? f.nexuses : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
}
// 相手（p2）がそのカードの制約を掛ける
function ban(s: GameState, cardId: string, type: string): void {
    const e = getCard(cardId).effects.find((x) => "action" in x && JSON.stringify(x.action).includes(type))
    if (e && "action" in e) resolveAction(s, "p2", null, e.action as never)
}
const restricted = (s: GameState, fromHand: boolean): boolean => magicUseRestriction(s, "p1", getCard(MAGIC), "flash", undefined, fromHand) !== null

console.log("=== マジックの使用禁止：耐性があれば手札からは使える。手元などからは使えない ===")
for (const immune of [null, JAKO]) {
    const s = game(`seal-${immune}`, immune)
    ban(s, SEAL, "battleLock")
    assert(restricted(s, true) === (immune === null), immune ? "耐性があれば手札のマジックは使える" : "耐性が無ければ使えない")
    assert(restricted(s, false), "手札以外から使うマジックは使えない")
}

console.log("=== 手札のカードの色の禁止・フラッシュの禁止 ===")
for (const immune of [null, JAKO]) {
    const s = game(`wig-${immune}`, immune)
    put(s, "p2", VANILLA)
    s.battle = { attackerInstanceId: s.players.p2.field.spirits[0]!.instanceId, blockerInstanceId: null, directed: false } as never
    ban(s, WIG, "cantUseHandCardsForPid")
    ban(s, CHAIN, "battleLock")
    assert((handCardBanned(s, "p1", MAGIC) !== null) === (immune === null), `黄以外の手札のカードの禁止（耐性${immune ? "あり" : "なし"}）`)
    assert(isFlashLockedFor(s, "p1", "magic") === (immune === null), `フラッシュの禁止（耐性${immune ? "あり" : "なし"}）`)
}

console.log("=== ターンに1回の制限 ===")
for (const immune of [null, JAKO]) {
    const s = game(`merak-${immune}`, immune)
    put(s, "p2", MERAK)
    put(s, "p2", FIGHTER) // 闘神／獣頭のスピリットがいる間だけ効く
    s.magicUsedThisTurn.p1 = 1
    assert(restricted(s, true) === (immune === null), `2枚目のマジック（耐性${immune ? "あり" : "なし"}）`)
}

console.log("=== ネクサスの効果を防がない耐性（月光集める塔）は、ネクサスによる禁止を防がない ===")
for (const immune of [TOWER, JAKO]) {
    const s = game(`nexus-${immune}`, immune)
    put(s, "p2", COLOSSEUM)
    assert(restricted(s, true) === (immune === TOWER), `俊星流れるコロッセオの禁止（${getCard(immune).name}）`)
}

console.log("=== 使用の入口（validateCastMagic）も同じ判定を通る ===")
for (const immune of [null, JAKO]) {
    const s = game(`cast-${immune}`, immune)
    put(s, "p2", "BS01-098")
    s.players.p1.hand = [MAGIC]
    s.players.p1.reserve = 10
    ban(s, SEAL, "battleLock")
    assert((validateCastMagic(s, "p1", 0) === null) === (immune !== null), `手札のマジックを使う（耐性${immune ? "あり" : "なし"}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1224）")
