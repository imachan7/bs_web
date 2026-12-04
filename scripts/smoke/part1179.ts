// smoke パート1179（BS25 単位U06：009 アロケイン・010 ボーン・サーベルタイガー・016 ダークヴルム・ノヴァ・レムナント。
// 010 の「このターンの間、紫のアルティメットすべてのコスト+1」（costDelta の colorFilter/lentOnly）、
// 016 の分離→破壊の順番と destroyBrave side:"both"、009-2 の pay+remainOnFieldSelf を確かめる）
import { assert, createGame, createInstance, destroySpirit, endTurn, fireSummonTrigger, getCard, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instBaseCost } from "../../shared/rules/level"

const AROK = "BS25-009" // 冥騎獅アロケイン（紫・コスト1）
const TIGER = "BS25-010" // ボーン・サーベルタイガー（紫・コスト2）
const WORM = "BS25-016" // ダークヴルム・ノヴァ・レムナント（紫・コスト8）
const SHA = "BS24-061" // アルティメット・シャ・ズー（紫・アルティメット・コスト4）
const KARA = "BS25-056" // アルティメット・カラカロッサム（緑・アルティメット・コスト3）
const RAGIAN = "BS14-067" // ラギアン（赤・ブレイヴ）
const VAN = "BS01-002" // ロクケラトプス（赤・バニラ）
const BIG = "BS21-005" // ブレード・プテラス（赤・コスト4・バニラ。ラギアンの合体条件コスト4以上を満たす）
const PURPLE_MAGIC = "BS17-075" // ストラングルフォッグ（紫・マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AROK).name === "冥騎獅アロケイン" && getCard(AROK).colors[0] === "purple", "AROK は紫スピリット")
    assert(getCard(TIGER).name === "ボーン・サーベルタイガー" && getCard(TIGER).cost === 2, "TIGER はコスト2")
    assert(getCard(WORM).name === "ダークヴルム・ノヴァ・レムナント", "WORM はダークヴルム")
    assert(getCard(SHA).type === "ultimate" && getCard(SHA).colors[0] === "purple" && getCard(SHA).cost === 4, "SHA は紫コスト4のアルティメット")
    assert(getCard(KARA).type === "ultimate" && getCard(KARA).colors[0] === "green" && getCard(KARA).cost === 3, "KARA は緑コスト3のアルティメット")
    assert(getCard(RAGIAN).type === "brave", "RAGIAN はブレイヴ")
    assert(getCard(PURPLE_MAGIC).type === "magic" && getCard(PURPLE_MAGIC).colors[0] === "purple", "PURPLE_MAGIC は紫マジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = false
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.trashCards = []
        p.field.nexuses = []
        p.field.combinedBraves = []
        p.field.spirits = []
        p.field.ultimates = []
        p.turnVirtualInstances = []
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const p = s.players[pid]
    if (getCard(cardId).type === "ultimate") p.field.ultimates.push(inst)
    else p.field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 合体の条件判定は通さず状態を直接組む
function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. 010-1: 召喚時、このターンの間だけ紫のアルティメットすべてコスト+1 ===")
{
    const s = game("u06a")
    const sha = put(s, "p1", SHA, 3) // Lv3 コスト4
    const kara = put(s, "p2", KARA, 3) // 相手の緑アルティメット コスト3
    const tiger = put(s, "p1", TIGER, 1)
    fireSummonTrigger(s, "p1", tiger)
    refreshLevelAsOverrides(s)
    assert(instBaseCost(sha) === 5, "紫アルティメットはコスト4→5")
    assert(instBaseCost(kara) === 3, "緑のアルティメットは+1されない")
    // 解決より後に場に出た紫のアルティメットにも効く
    const sha2 = put(s, "p1", SHA, 3)
    assert(instBaseCost(sha2) === 5, "後から出た紫アルティメットもコスト5")
    // ターンが終われば戻る
    endTurn(s)
    refreshLevelAsOverrides(s)
    assert(instBaseCost(sha) === 4 && instBaseCost(sha2) === 4, "次のターンにはコスト4に戻る")
}

console.log("=== 2. 010-2: 破壊時も、そのターンの間は+1が残る ===")
{
    const s = game("u06b")
    const sha = put(s, "p1", SHA, 3)
    const tiger = put(s, "p1", TIGER, 1)
    destroySpirit(s, "p1", tiger.instanceId)
    refreshLevelAsOverrides(s)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === tiger.instanceId), "010は破壊されて場を離れた")
    assert(instBaseCost(sha) === 5, "破壊されてもこのターンの間はコスト5のまま")
    endTurn(s)
    refreshLevelAsOverrides(s)
    assert(instBaseCost(sha) === 4, "次のターンにはコスト4に戻る")
}

console.log("=== 3. 016-1/016-2: 召喚で既存の合体は先に分離し、ブレイヴは破壊されない ===")
{
    const s = game("u06c")
    const host = put(s, "p2", BIG, 1)
    const brave = combine(s, "p2", host, RAGIAN)
    const worm = put(s, "p1", WORM, 1)
    fireSummonTrigger(s, "p1", worm)
    refreshLevelAsOverrides(s)
    // スピリットの合体は分離して、ブレイヴは単体で場に残る（Q4754。破壊されない）
    assert((host.braveRefs ?? []).length === 0, "合体スピリットは分離した")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === brave.instanceId), "分離したブレイヴは場に残る")
    assert(!s.players.p2.trashCards.some((id) => id === RAGIAN), "分離したブレイヴは破壊されていない")
    // 合体アルティメットはこのエンジンでは成立しない（matchesBraveCondition がアルティメットのホストを拒む）ので、B13 の場面は作れない
}

console.log("=== 4. 016-1: 分離できない合体スピリットのブレイヴは、両陣営ぶん破壊される ===")
{
    const s = game("u06d")
    const host1 = put(s, "p1", BIG, 1)
    const brave1 = combine(s, "p1", host1, RAGIAN)
    const host2 = put(s, "p2", BIG, 1)
    const brave2 = combine(s, "p2", host2, RAGIAN)
    const worm = put(s, "p1", WORM, 1)
    // 召喚時の破壊（e2）だけを直接解決する（e1 の分離を通さない＝分離できない合体が残っている盤面）
    resolveAction(s, "p1", worm, { type: "destroyBrave", allHosts: true, allBraves: true, side: "both" })
    refreshLevelAsOverrides(s)
    assert((host1.braveRefs ?? []).length === 0 && (host2.braveRefs ?? []).length === 0, "両陣営のブレイヴが合体から外れた")
    assert(s.players.p1.trashCards.includes(RAGIAN) && s.players.p2.trashCards.includes(RAGIAN), "両陣営のブレイヴが破壊されてトラッシュへ置かれた")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === host1.instanceId) && s.players.p2.field.spirits.some((x) => x.instanceId === host2.instanceId), "ホストのスピリットは無傷")
}

console.log("=== 5. 009-2: 相手による破壊時、紫のスピリットカードを破棄して疲労状態で残る ===")
{
    const s = game("u06e")
    const arok = put(s, "p1", AROK, 2) // Lv2
    s.players.p1.hand = [AROK] // 手札に紫のスピリットカード
    destroySpirit(s, "p1", arok.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === arok.instanceId), "009は破壊されず場に残った")
    assert(arok.isRested === true, "疲労状態で残る")
    assert(!s.players.p1.hand.includes(AROK) && s.players.p1.trashCards.includes(AROK), "手札の紫スピリットカードを破棄した")
}

console.log("=== 6. 009-2: 紫のマジックしかなければ払えず破壊される ===")
{
    const s = game("u06f")
    const arok = put(s, "p1", AROK, 2)
    s.players.p1.hand = [PURPLE_MAGIC]
    destroySpirit(s, "p1", arok.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === arok.instanceId), "払えず破壊された")
    assert(s.players.p1.hand.includes(PURPLE_MAGIC), "紫マジックは破棄されていない")
}

console.log("すべてのチェックに合格しました 🎉（part1179）")
