// smoke パート1197（PROMO14 u08: SJ14-12 手札/トラッシュから名前指定で1枚ずつ無償召喚・SJ14-13 アルティメットへのシンボル追加と2体同時破壊・SJ14-14 自分自身のアタック・SJ14-16 名前指定の合体上限・SJ14-15 合体時BP+を0。docs/design/PROMO14_PLAN_SJ.md）
import { assert, createGame, createInstance, effectiveBp, fireFieldEventTriggers, fireSummonTrigger, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { canCombineBraveCount } from "../../shared/summon"
import { instanceSymbolColors } from "../../shared/rules/symbols"

const DOOM = "SJ14-12" // 邪神龍ドゥーム・ドラゴン（赤・アルティメット・コスト7）
const ALDOOM = "SJ14-13" // 獣竜アルドゥーム（赤・コスト4）
const ELDOOM = "SJ14-14" // 鳥竜エルドゥーム（赤・コスト4）
const CARNAGE = "SJ14-15" // カルネージテンペスト（赤・マジック）
const BLADER = "SJ14-16" // 聖騎士セイクリッド・ブレイダー（白・コスト7）
const SWORD = "SJ14-17" // 聖剣セイクリッドソード
const SHIELD = "SJ14-18" // 聖盾セイクリッドシールド
const OTHER_BRAVE = "BS11-049" // ジャンビ・オレピス（赤）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [[DOOM, "邪神龍ドゥーム・ドラゴン"], [ALDOOM, "獣竜アルドゥーム"], [ELDOOM, "鳥竜エルドゥーム"], [CARNAGE, "カルネージテンペスト"], [BLADER, "聖騎士セイクリッド・ブレイダー"], [SWORD, "聖剣セイクリッドソード"], [SHIELD, "聖盾セイクリッドシールド"]]
    for (const [id, n] of names) assert(getCard(id).name === n, `${id} は ${n}`)
    assert(getCard(DOOM).type === "ultimate" && getCard(SWORD).type === "brave", "ドゥームはアルティメット・ソードはブレイヴ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.interactiveTargets = false
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.field.spirits = []
        p.field.ultimates = []
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const fieldCount = (s: GameState, cardId: string): number => s.players.p1.field.spirits.filter((x) => x.cardId === cardId).length

console.log("=== SJ14-12-2 動く：手札のアルドゥームとトラッシュのエルドゥームを1枚ずつ召喚し、アルドゥームの召喚時が2体同時に破壊する ===")
{
    const s = game("u08-a")
    const doom = put(s, "p1", DOOM, 3)
    s.players.p1.hand = [ALDOOM]
    s.players.p1.trashCards = [ELDOOM]
    const low = put(s, "p2", VAN, 1)
    const mid = put(s, "p2", "BS21-005", 1) // コスト4バニラ。BP10000以下・3000超
    const midBp = effectiveBp(s, "p2", mid)
    assert(midBp > 3000 && midBp <= 10000, "対照用スピリットのBPは3000超10000以下")
    fireSummonTrigger(s, "p1", doom)
    assert(fieldCount(s, ALDOOM) === 1 && fieldCount(s, ELDOOM) === 1, "アルドゥームとエルドゥームが1体ずつ場に出る")
    assert(s.players.p1.hand.length === 0 && !s.players.p1.trashCards.includes(ELDOOM), "手札とトラッシュから出ている")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId) && !s.players.p2.field.spirits.some((x) => x.instanceId === mid.instanceId), "ドゥームがいるので、BP3000以下とBP10000以下の相手スピリットが両方破壊される")
}

console.log("=== SJ14-12-2 動かない：同じ名前は1枚まで・片方しか無ければその1体だけ ===")
{
    const s = game("u08-b")
    const doom = put(s, "p1", DOOM, 3)
    s.players.p1.hand = [ALDOOM, ALDOOM]
    s.players.p1.trashCards = []
    fireSummonTrigger(s, "p1", doom)
    assert(fieldCount(s, ALDOOM) === 1, "アルドゥームが2枚あっても1体だけ召喚する")
    assert(s.players.p1.hand.length === 1, "もう1枚は手札に残る")
    assert(fieldCount(s, ELDOOM) === 0, "エルドゥームが無ければ出ない")
}
{
    const s = game("u08-c")
    const doom = put(s, "p1", DOOM, 3)
    s.players.p1.hand = [VAN]
    fireSummonTrigger(s, "p1", doom)
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.hand.length === 1, "どちらも無ければ何も召喚しない")
}

console.log("=== SJ14-13-1 動かない：ドゥームがいなければ2体目は破壊しない ===")
{
    const s = game("u08-d")
    const ald = put(s, "p1", ALDOOM, 1)
    const low = put(s, "p2", VAN, 1)
    const mid = put(s, "p2", "BS21-005", 1)
    fireSummonTrigger(s, "p1", ald)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "BP3000以下は破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === mid.instanceId), "ドゥームがいなければBP10000以下の2体目は破壊されない")
}

console.log("=== SJ14-13-3 アルドゥームはアタックステップにドゥーム（アルティメット）へ赤のシンボルを追加する ===")
{
    const s = game("u08-e")
    const doom = put(s, "p1", DOOM, 3)
    put(s, "p1", ALDOOM, 3)
    s.turnPlayer = "p1"
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const before = instanceSymbolColors(createInstance(DOOM, s.turn, 3)).length
    assert(instanceSymbolColors(doom).length === before + 1 && instanceSymbolColors(doom).includes("red"), "アタックステップ中、ドゥームのシンボルに赤が1つ増える")
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolColors(doom).length === before, "メインステップでは増えない")
}

console.log("=== SJ14-14-1 エルドゥームのアタックで1枚引く。同名の別個体のアタックでは引かない ===")
{
    const s = game("u08-f")
    const a = put(s, "p1", ELDOOM, 1)
    const b = put(s, "p1", ELDOOM, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: a }, ["red"])
    assert(s.players.p1.hand.length === handBefore + 1, "アタックしたのはaだけなので、引くのは1枚（bの効果では引かない）")
    void b
}

console.log("=== SJ14-16-2 ブレイダーはソードとシールドを1つずつ合体できる ===")
{
    const host = (s: GameState, braves: string[]) => {
        const inst = createInstance(BLADER, s.turn, 3)
        s.players.p1.field.spirits.push(inst)
        for (const b of braves) attachBrave(s, "p1", inst, createInstance(b, s.turn, 0))
        refreshLevelAsOverrides(s)
        return inst
    }
    const s1 = game("u08-g1")
    assert(canCombineBraveCount(s1, "p1", host(s1, [SWORD]), SHIELD), "ソードの上にシールドを合体できる")
    const s2 = game("u08-g2")
    assert(!canCombineBraveCount(s2, "p1", host(s2, [SWORD]), SWORD), "ソードをもう1つは合体できない（1つずつ）")
    const s3 = game("u08-g3")
    assert(!canCombineBraveCount(s3, "p1", host(s3, [SWORD]), OTHER_BRAVE), "別のブレイヴは2つ目にできない")
    const s4 = game("u08-g4")
    assert(!canCombineBraveCount(s4, "p1", host(s4, [OTHER_BRAVE]), SHIELD), "別のブレイヴと合体済みなら2つ目にシールドを足せない")
    const s5 = game("u08-g5")
    assert(!canCombineBraveCount(s5, "p1", host(s5, [SWORD, SHIELD]), SHIELD), "3つ目は合体できない")
    const s6 = game("u08-g6")
    assert(canCombineBraveCount(s6, "p1", host(s6, []), OTHER_BRAVE), "1つ目は何でも合体できる")
}

console.log("=== SJ14-15-1 カルネージテンペスト：合体時BP+を0にしてBP5000以下を破壊する。解決後は戻る ===")
{
    const s = game("u08-h")
    const a = put(s, "p2", "BS21-005", 1) // BP4000＋ブレイヴ2000＝6000
    const b = put(s, "p2", ALDOOM, 5) // BP7000＋ブレイヴ2000＝9000
    attachBrave(s, "p2", a, createInstance(OTHER_BRAVE, s.turn, 0))
    attachBrave(s, "p2", b, createInstance(OTHER_BRAVE, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", a) === 6000 && effectiveBp(s, "p2", b) === 9000, "合体時BP+込みでは5000を超えている")
    resolveAction(s, "p1", null, (getCard(CARNAGE).effects[0] as unknown as { action: never }).action)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === a.instanceId), "合体時BP+を0にするとBP4000なので破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === b.instanceId), "BP7000のほうは0扱いでも5000を超えるので破壊されない")
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", b) === 9000, "解決後は合体時BP+が元に戻る")
}
{
    const s = game("u08-i")
    const b = put(s, "p2", ALDOOM, 5)
    resolveAction(s, "p1", null, (getCard(CARNAGE).effects[0] as unknown as { action: never }).action)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === b.instanceId), "BP5000以下がいなければ何も破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part1197）")
