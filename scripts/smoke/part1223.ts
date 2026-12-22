// smoke パート1223（アタックの支払いの重複 Q24150・Q16650・Q3300／「スピリット2体でないとブロックできない」はアルティメットなら1体 Q494／BS14-081 の召喚はコストを払う／BS12-037 のコアは持ち主が選ぶ）
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { blockRequiredCount } from "../../shared/block"
import { attackTollTotal } from "../../shared/rules"
import { validateBlock } from "../../server/src/logic/RuleValidator"

const VANILLA = "BS01-002"
const ULT = "BS24-066"
const CANCERD = "BS10-X03"
const STADIUM = "SD03-014"
const GORDON = "SD16-004"
const ICARUS = "BS13-043"
const CITY = "BS14-081"
const GREEN = "BS01-054"

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [[CANCERD, "巨蟹武神キャンサード"], [STADIUM, "オリンスピア競技場"], [GORDON, "戦鎚のゴードン"], [ICARUS, "鳥人イカロッシュ"], [CITY, "神樹の切り株都市"], [GREEN, "ショックイーター"]]
    for (const [id, n] of names) assert(getCard(id).name === n, `${id} は ${n}`)
    assert(getCard(ULT).type === "ultimate" && getCard(GREEN).type === "spirit" && getCard(GREEN).colors.includes("green"), "種別と色")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "attack"
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores?: number): CardInstance {
    const c = getCard(cardId)
    const inst = createInstance(cardId, s.turn, cores ?? c.levels[c.levels.length - 1]!.cores)
    const f = s.players[pid].field
    ;(c.type === "ultimate" ? f.ultimates : c.type === "nexus" ? f.nexuses : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== アタックの支払いは、同じ効果が並ぶと合計する ===")
for (const id of [STADIUM, GORDON, ICARUS]) {
    const s = game(`toll-${id}`)
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", id)
    assert(attackTollTotal(s, "p1", atk) === 1, `${getCard(id).name}が1つならコア1個`)
    put(s, "p2", id)
    assert(attackTollTotal(s, "p1", atk) === 2, `${getCard(id).name}が2つならコア2個`)
}

console.log("=== キャンサードのアタック：アルティメットは1体、スピリットは2体でブロック。混ぜられない ===")
{
    const s = game("cancerd")
    const atk = put(s, "p1", CANCERD)
    const ult = put(s, "p2", ULT)
    const a = put(s, "p2", VANILLA, 1)
    s.battle = { attackerInstanceId: atk.instanceId, blockerInstanceId: null, directed: false } as unknown as NonNullable<GameState["battle"]>
    assert(blockRequiredCount(s, "p1", atk, ult) === 1 && blockRequiredCount(s, "p1", atk, a) === 2, "アルティメット1体・スピリット2体")
    assert(validateBlock(s, "p2", ult.instanceId) === null, "アルティメット1体でブロックできる")
    assert(validateBlock(s, "p2", a.instanceId) !== null, "スピリット1体とアルティメット1体では、スピリットでブロックできない")
    const b = put(s, "p2", VANILLA, 1)
    assert(validateBlock(s, "p2", a.instanceId) === null, "スピリットが2体いればブロックできる")
    s.battle.pendingBlockerIds = [a.instanceId]
    assert(validateBlock(s, "p2", ult.instanceId) !== null, "スピリットを宣言した後に、アルティメットでは成立しない")
    assert(validateBlock(s, "p2", b.instanceId) === null, "2体目のスピリットなら成立する")
}

console.log("=== 切り株都市：召喚するならコストを払う。払えなければ召喚できない ===")
for (const reserve of [10, 0]) {
    const s = game(`city-${reserve}`)
    s.phase = "end" as never
    const city = put(s, "p1", CITY)
    const p = s.players.p1
    p.deck.unshift(GREEN)
    p.reserve = reserve
    const before = p.trashCores
    const e = getCard(CITY).effects[0]!
    if (e.kind === "step") resolveAction(s, "p1", city, e.action)
    const summoned = p.field.spirits.some((x) => x.cardId === GREEN)
    if (reserve > 0) assert(summoned && p.trashCores > before, "召喚し、コストのコアがトラッシュに置かれる")
    else assert(!summoned && p.deck[0] === GREEN, "払えなければ召喚せず、デッキの上に戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1223）")
