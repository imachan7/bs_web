// smoke パート1345（BSC19-u03：F29 名前条件の新しい形（完全一致名・ネクサス配置コスト）と
// F32 名前扱いの新しい形（場の魏怒羅を「キングギドラ」名で回復）、040-2／X02-3 の Lv 扱いの循環、
// 051-2 の対象置き換え。issue #1027）
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    effectiveCost,
    getCard,
    endTurn,
    fireBurstOnEvent,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const CRYSTAL = "BSC19-040" // 結晶地帯（赤ネクサス・コスト3・軽減赤1）
const SPACE_GODZILLA = "BSC19-X02" // スペースゴジラ（赤・コスト8）
const LITTLE_GODZILLA = "BSC19-005" // リトルゴジラ（赤・コスト3）
const SHINTOSHIN = "BSC19-050" // 新都心崩壊（白マジック・コスト4）
const GHIDORAH = "BSC19-014" // 千年竜王・魏怒羅（赤・コスト8。「キングギドラ」名として扱う）
const KAISER_GHIDORAH = "BSC19-015" // カイザーギドラ（赤・コスト8。名前に「キングギドラ」は入っていない）
const ZERO_CANNON = "BSC19-051" // 3式絶対零度砲（白マジック・コスト4）
const ULTIMATE = "BSC17-001" // アルティメット・ブレイドラ
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CRYSTAL).name === "結晶地帯" && getCard(CRYSTAL).type === "nexus" && getCard(CRYSTAL).cost === 3, "CRYSTALは結晶地帯コスト3のネクサス")
    assert(getCard(SPACE_GODZILLA).name === "スペースゴジラ", "SPACE_GODZILLAはスペースゴジラ")
    assert(getCard(GHIDORAH).name === "千年竜王・魏怒羅", "GHIDORAHは千年竜王・魏怒羅")
    assert(getCard(KAISER_GHIDORAH).name === "カイザーギドラ", "KAISER_GHIDORAHはカイザーギドラ")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F29 BSC19-040-1 スペースゴジラがいれば結晶地帯はコスト1扱い（赤軽減も効く） ===")
{
    const s = game("f29-nexus-move")
    put(s, "p1", SPACE_GODZILLA)
    // 総コスト1に置き換わり、スペースゴジラの赤シンボルで軽減1が効いて0
    assert(effectiveCost(s, "p1", getCard(CRYSTAL)) === 0, `スペースゴジラがいれば結晶地帯はコスト1扱い→軽減後0（実際: ${effectiveCost(s, "p1", getCard(CRYSTAL))}）`)
}
console.log("=== F29 BSC19-040-1 スペースゴジラがいない／別名（リトルゴジラ）だけでは効かない ===")
{
    const s = game("f29-nexus-stay")
    put(s, "p1", VANILLA)
    assert(effectiveCost(s, "p1", getCard(CRYSTAL)) === 2, `スペースゴジラがいなければ総コスト3のまま軽減後2（実際: ${effectiveCost(s, "p1", getCard(CRYSTAL))}）`)
    const s2 = game("f29-nexus-stay2")
    put(s2, "p1", LITTLE_GODZILLA)
    assert(effectiveCost(s2, "p1", getCard(CRYSTAL)) === 2, "リトルゴジラ（完全一致でない）では条件を満たさない")
    const s3 = game("f29-nexus-stay3")
    s3.players.p1.trashCards.push(SPACE_GODZILLA)
    put(s3, "p1", VANILLA)
    assert(effectiveCost(s3, "p1", getCard(CRYSTAL)) === 2, "トラッシュのスペースゴジラは数えない")
}

console.log("=== BSC19-040-2 結晶地帯Lv1でリトルゴジラが最高Lv扱い／X02-3 Lv3のスペースゴジラで結晶地帯がLv2扱い ===")
{
    const s = game("levelas-move")
    putNexus(s, "p1", CRYSTAL, 0) // Lv1
    const little = put(s, "p1", LITTLE_GODZILLA, 1) // コア1個は本来Lv1
    assert(currentLevel(little).level === 3, `「ゴジラ」名は最高Lv（Lv3）扱い（実際: Lv${currentLevel(little).level}）`)
    const vanilla = put(s, "p1", VANILLA, 1)
    assert(currentLevel(vanilla).level === 1, "「ゴジラ」名でないスピリットには効かない")
    const oppLittle = put(s, "p2", LITTLE_GODZILLA, 1)
    assert(currentLevel(oppLittle).level === 1, "相手の「ゴジラ」名には効かない")
}
{
    const s = game("levelas-cycle")
    const crystal = putNexus(s, "p1", CRYSTAL, 0) // コア0個は本来Lv1
    const space = put(s, "p1", SPACE_GODZILLA, 4) // コア4個でLv3
    assert(currentLevel(space).level === 3, `スペースゴジラはLv3（実際: Lv${currentLevel(space).level}）`)
    assert(currentLevel(crystal).level === 2, `Lv3のスペースゴジラで結晶地帯はLv2扱い（実際: Lv${currentLevel(crystal).level}）`)
}

console.log("=== F32 BSC19-050-1 ライフ減少後バーストで疲労状態の魏怒羅を回復させる ===")
{
    const s = game("f32-refresh-move")
    const ghidorah = put(s, "p2", GHIDORAH, 1)
    ghidorah.isRested = true
    const kaiser = put(s, "p2", KAISER_GHIDORAH, 1)
    kaiser.isRested = true
    placeBurst(s, "p2", SHINTOSHIN)
    fireBurstOnEvent(s, "p2", "ownLifeDamaged", undefined, undefined, undefined)
    assert(!ghidorah.isRested, "魏怒羅は「キングギドラ」名として回復した")
    assert(kaiser.isRested, "カイザーギドラは名前が違うので回復しない")
}

console.log("=== BSC19-040-3 結晶地帯Lv2でドローステップのドローが+1枚 ===")
{
    const s = game("draw-bonus")
    putNexus(s, "p1", CRYSTAL, 3) // コア3個でLv2
    s.players.p1.hand = []
    s.players.p2.hand = []
    endTurn(s) // p2 のターン開始（ドロー1枚）
    assert(s.players.p2.hand.length === 1, `相手のドローは増えない（実際: ${s.players.p2.hand.length}枚）`)
    endTurn(s) // p1 のターン開始（ドロー2枚）
    assert(s.players.p1.hand.length === 2, `結晶地帯Lv2でドローが2枚（実際: ${s.players.p1.hand.length}枚）`)
}

console.log("=== BSC19-051-2 メカゴジラ名がいないとアルティメットは戻らない ===")
{
    const s = game("zero-cannon-stay")
    s.players.p1.hand = [ZERO_CANNON]
    const ult = createInstance(ULTIMATE, s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    // 使用可否の判定は if の cond を見ないため、この盤面でも使用できてしまう（何も起きずトラッシュへ）。
    // 対象の置き換え自体は効き、アルティメットは戻らない。PR 本文に簡略化として明記
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === ult.instanceId), "条件を満たさなければアルティメットは戻らない")
}

console.log("=== BSC19-X02-2 アタック時ドローの後、手札1枚につきBP+2000（手札が減れば追従） ===")
{
    const s = game("space-hand-bp")
    const space = put(s, "p1", SPACE_GODZILLA, 3) // Lv2・BP12000
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: space.instanceId }) === null, "アタック宣言")
    // X02-1 と X02-2 で2枚引いて手札4枚 → BP12000+8000
    assert(s.players.p1.hand.length === 4, `アタック時効果で2枚引いた（手札: ${s.players.p1.hand.length}枚）`)
    assert(effectiveBp(s, "p1", space) === 20000, `手札4枚でBP+8000（実際: ${effectiveBp(s, "p1", space)}）`)
    s.players.p1.hand.pop()
    assert(effectiveBp(s, "p1", space) === 18000, `手札が3枚に減るとBP+6000に追従（実際: ${effectiveBp(s, "p1", space)}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1345）")
