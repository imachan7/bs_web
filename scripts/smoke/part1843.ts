// smoke パート1843（PROMO16 u05：millOneMatching の deck／levelCostMod.setLevel＋8枚の発火）
import { assert, createGame, createInstance, destroySpirit, getCard, handleAction, refreshLevelAsOverrides, currentLevel } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { kyoshuLimitOf } from "../../server/src/logic/keywords/kyoshu"
import { instMinLevelCores } from "../../shared/rules"
import { summonLevels } from "../../shared/rules/summonLevelCost"

const SUMMER = "P16-06" // 夏はみんなで海水浴（青・ネクサス）
const ZEMU = "P16-09A" // 無幻の神皇ゼムリアス
const BLUE = "BS04-062" // 猿人モンゴクウ（青・効果なし・Lv2コスト4）
const RED = "BS01-002" // ロクケラトプス（赤）
const HOST = "BS03-099" // 虎拳士タイガ（青・コスト7・効果なし・合体のホスト）
const MAGIC = "BS01-116" // マジック

function game(date: { month: number; day: number }, nexusCores: number): GameState {
    const s = createGame("p1843", { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = false
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.matchDate = date
    s.players.p1.field.nexuses.push(createInstance(SUMMER, 1, nexusCores))
    refreshLevelAsOverrides(s)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const lv2Of = (id: string): number => getCard(id).levels.find((l) => l.level === 2)!.cores
const nexusLv2 = lv2Of(SUMMER)

console.log("=== 前提 ===")
assert(getCard(BLUE).colors.join() === "blue" && getCard(BLUE).type === "spirit" && getCard(BLUE).effects.length === 0 && lv2Of(BLUE) > 2, `BLUEは青・効果なし・Lv2コストが3以上（${getCard(BLUE).name}・${lv2Of(BLUE)}）`)
assert(getCard(RED).type === "spirit" && getCard(MAGIC).type === "magic", "REDはスピリット・MAGICはマジック")

console.log("=== 1. P16-06-e1：相手のデッキの1枚目がスピリットカードなら、疲労状態で残る ===")
for (const [label, date, top, color, stays, milled] of [
    ["期間内・スピリット", { month: 7, day: 1 }, RED, BLUE, true, 1],
    ["期間内・マジック", { month: 7, day: 1 }, MAGIC, BLUE, false, 1],
    ["期間外", { month: 9, day: 1 }, RED, BLUE, false, 0],
    ["青でない", { month: 7, day: 1 }, RED, RED, false, 0],
] as const) {
    const s = game(date, 0)
    const sp = put(s, "p1", color, 1)
    s.players.p2.deck.unshift(top)
    const before = s.players.p2.deck.length
    const ownDeck = s.players.p1.deck.length
    destroySpirit(s, "p1", sp.instanceId)
    const here = s.players.p1.field.spirits.find((x) => x.instanceId === sp.instanceId)
    assert((here !== undefined) === stays && (!stays || here!.isRested), `${label}：${stays ? "疲労状態で残る" : "残らない"}`)
    assert(before - s.players.p2.deck.length === milled && s.players.p1.deck.length === ownDeck, `${label}：相手のデッキだけ${milled}枚減る`)
}
{
    const s = game({ month: 7, day: 1 }, 0)
    const sp = put(s, "p1", BLUE, 1)
    s.players.p2.deck = []
    destroySpirit(s, "p1", sp.instanceId)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "相手のデッキが0枚なら残らない")
}

console.log("=== 2. P16-06-e2：青のスピリットのLv2コストを2にする ===")
{
    const s = game({ month: 1, day: 1 }, nexusLv2)
    const two = put(s, "p1", BLUE, 2)
    const enemy = put(s, "p2", BLUE, 2)
    assert(currentLevel(two).level === 2, `コア2個でLv2（期間外でも効く。実際: ${currentLevel(two).level}）`)
    assert(currentLevel(enemy).level === 1, "相手の青には効かない")
    assert(summonLevels(s, "p1", getCard(BLUE)).find((l) => l.level === 2)!.cores === 2, "これから召喚する青のLv2コストも2")
    // Q24386：相手の効果でLv1コストが3になったとき、コア2個なら消滅、3個ならLv2
    two.levelCostBonusContinuous = 2
    assert(instMinLevelCores(two) === 3, `Lv1コスト3：コア2個では足りない（最小: ${instMinLevelCores(two)}）`)
    two.cores = 3
    assert(currentLevel(two).level === 2, "コア3個ならLv2")
}
{
    const s = game({ month: 7, day: 1 }, 0)
    const two = put(s, "p1", BLUE, 2)
    assert(currentLevel(two).level === 1, "ネクサスがLv1なら効かない")
}

console.log("=== 3. P16-09：封印と、封印時のコア・BP ===")
{
    const s = game({ month: 1, day: 1 }, 0)
    const z = put(s, "p1", ZEMU, 1)
    s.players.p1.soulCore = { zone: "life" }
    handleAction(s, "p1", { type: "nextPhase" })
    const err = handleAction(s, "p1", { type: "attack", instanceId: z.instanceId })
    assert(err === null && z.cores === 2, `封印時：アタックするとコア+1（実際: ${z.cores}）`)
    const n = game({ month: 1, day: 1 }, 0)
    const y = put(n, "p1", ZEMU, 1)
    handleAction(n, "p1", { type: "nextPhase" })
    handleAction(n, "p1", { type: "attack", instanceId: y.instanceId })
    assert(y.cores === 1, "封印時でなければコアは増えない")
}

console.log("=== 4. SJ16-12：右合体時の【強襲：1】と、左合体時のネクサス配置 ===")
for (const slot of ["right", "left"] as const) {
    const s = game({ month: 1, day: 1 }, 0)
    const host = put(s, "p1", HOST, 1)
    const target = put(s, "p2", RED, 3)
    const brave = createInstance("SJ16-12", 1, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ instanceId: brave.instanceId, slot }]
    s.players.p1.trashCards.push("BS01-099")
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "nextPhase" })
    const err = handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(err === null, `${slot}：アタックできる（${String(err)}）`)
    if (slot === "right") {
        assert(!host.isRested && s.players.p1.field.nexuses[0]!.isRested, "右：ネクサス1つを疲労させて回復する")
        assert(target.cores === 3, "右：左の効果は働かない")
    } else {
        assert(target.cores === 2 && s.players.p1.field.nexuses.some((n) => n.cardId === "BS01-099"), `左：相手のコア1個を置いて、トラッシュのネクサスを配置する（コア${target.cores}）`)
        assert(host.isRested, "左：右の【強襲】は働かない")
        assert(kyoshuLimitOf(s, "p1", host) === 0, "左：【強襲】の回数は0（右合体時だけのキーワード）")
    }
}

console.log("すべてのチェックに合格しました 🎉（part1843）")
