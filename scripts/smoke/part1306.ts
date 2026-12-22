// smoke パート1306（#910：マジックの条件「自分のバーストをセットしているとき」）
// BS28-073・075・076 の後半の効果は condition:{ ownBurstSet: true } を持つが、
// magicConditionFailure に ownBurstSet の分岐がなく、末尾の ownFieldSymbolColorsAtLeast へ
// 落ちて size >= undefined で必ず不成立になっていた。MagicCondition にも ownBurstSet が無く、
// validate:cards もマジックの condition／useCondition の未知の欄を落としていなかった。
// BS28-073 アルティメットフレイムで2場面：バーストあり（後半も発揮）／なし（後半は発揮しない）。
import { assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FLAME = "BS28-073" // アルティメットフレイム（フラッシュ：合体スピリットすべてを破壊する。自分のバーストをセットしているとき、さらに、シンボル1つの相手のスピリット1体を破壊する）
const KENGO = "BS20-020" // ケンゴーキジ（コスト2・Lv2=3コア・Lv2のみ【強化】。合体コストは 2+3=5）
const FESKINA = "BS19-077" // フェスキーナ・アームズ（ブレイヴ・コスト3・合体条件を持つ）
const GORADON = "BS01-001" // ゴラドン（シンボル1つ）
const VAN = "BS01-002" // ロクケラトプス（コスト1・効果なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FLAME).name === "アルティメットフレイム" && getCard(FLAME).cost === 6, "FLAME はアルティメットフレイム（コスト6）")
    assert(JSON.stringify(getCard(FLAME).effects).includes("ownBurstSet"), "FLAME の e2 は ownBurstSet の条件を持つ")
    assert(getCard(GORADON).name === "ゴラドン" && getCard(GORADON).symbol.length === 1, "GORADON はゴラドン（シンボル1つ）")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = false
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 20
        p.trashCores = 0
        p.life = 5
        p.burst = null
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

// 合体スピリット（p1）とシンボル1つの相手スピリット（p2）を置き、p1 がアルティメットフレイムを使う。
// 戻り値は [合体ホストが破壊されたか, ゴラドンが破壊されたか]
function castFlame(burstSet: boolean): [boolean, boolean] {
    const s = game(`flame-${burstSet}`)
    const host = put(s, "p1", KENGO, 3) // Lv2 で【強化】を持つ
    combine(s, "p1", host, FESKINA)
    put(s, "p2", GORADON, 1)
    s.players.p1.burstSet = burstSet
    resolveAction(s, "p1", host, { type: "useMagicCard", cardId: FLAME, timing: "flash", paidCost: true })
    assert(s.pendingChoice == null, "選択待ちは残らない")
    const hostDestroyed = s.players.p1.trashCards.includes(KENGO)
    const goradonDestroyed = s.players.p2.trashCards.includes(GORADON)
    return [hostDestroyed, goradonDestroyed]
}

console.log("=== BS28-073 アルティメットフレイム：バーストをセットしているとき、後半の効果も発揮する ===")
{
    const [hostDestroyed, goradonDestroyed] = castFlame(true)
    assert(hostDestroyed, "バーストあり：合体スピリット（ケンゴーキジ）が破壊される（e1）")
    assert(goradonDestroyed, "バーストあり：シンボル1つのゴラドンが破壊される（e2。直しを戻すとここが落ちる）")
}

console.log("=== BS28-073 アルティメットフレイム：バースト無しでは後半は発揮しない ===")
{
    const [hostDestroyed, goradonDestroyed] = castFlame(false)
    assert(hostDestroyed, "バーストなし：合体スピリット（ケンゴーキジ）が破壊される（e1）")
    assert(!goradonDestroyed, "バーストなし：ゴラドンは破壊されない（e2 は発揮しない）")
}

console.log("すべてのチェックに合格しました 🎉（part1306）")
