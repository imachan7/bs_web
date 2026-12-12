// smoke パート1345（BSC19-u03：F29 名前条件の新しい形（完全一致名・ネクサス配置コスト）と
// F32 名前扱いの新しい形（場の魏怒羅を「キングギドラ」名で回復）、040-2／X02-3 の Lv 扱いの循環、
// 051-2 の対象置き換え。issue #1027。Lv 扱いの連鎖と 051 の使用可否は issue #1037 で追加）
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
const MIST_BARRAGE = "BS28-078" // ミストバラッジ（白マジック・コスト2。バーストセット中だけアルティメットも指定できる）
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

console.log("=== BSC19-040-2／X02-3 Lv1のスペースゴジラでも連鎖して結晶地帯がLv2扱い・ドロー+1（#1037） ===")
{
    const s = game("levelas-chain")
    const crystal = putNexus(s, "p1", CRYSTAL, 0) // コア0個は本来Lv1
    const space = put(s, "p1", SPACE_GODZILLA, 1) // コア1個は本来Lv1
    assert(currentLevel(space).level === 3, `結晶地帯でスペースゴジラは最高Lv（Lv3）扱い（実際: Lv${currentLevel(space).level}）`)
    assert(currentLevel(crystal).level === 2, `Lv3扱いのスペースゴジラで結晶地帯はLv2扱い（実際: Lv${currentLevel(crystal).level}）`)
    s.players.p1.hand = []
    s.players.p2.hand = []
    endTurn(s) // p2 のターン開始（ドロー1枚）
    assert(s.players.p2.hand.length === 1, `相手のドローは増えない（実際: ${s.players.p2.hand.length}枚）`)
    endTurn(s) // p1 のターン開始（結晶地帯Lv2扱いでドロー2枚）
    assert(s.players.p1.hand.length === 2, `連鎖でLv2扱いになった結晶地帯でドローが2枚（実際: ${s.players.p1.hand.length}枚）`)
}
console.log("=== BSC19-X02-3 スペースゴジラが場にいなければ結晶地帯はLv1のまま（#1037） ===")
{
    const s = game("levelas-chain-stay")
    const crystal = putNexus(s, "p1", CRYSTAL, 0)
    put(s, "p1", VANILLA, 1)
    assert(currentLevel(crystal).level === 1, `スペースゴジラがいなければ結晶地帯はLv1（実際: Lv${currentLevel(crystal).level}）`)
    const s2 = game("levelas-chain-stay2")
    const crystal2 = putNexus(s2, "p1", CRYSTAL, 0)
    s2.players.p1.trashCards.push(SPACE_GODZILLA)
    put(s2, "p1", VANILLA, 1)
    assert(currentLevel(crystal2).level === 1, "トラッシュのスペースゴジラでは結晶地帯はLv2扱いにならない")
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

console.log("=== BSC19-051-2 メカゴジラ名がおらず相手にアルティメットしかいなければ使用できない（#1037） ===")
{
    const s = game("zero-cannon-stay")
    s.players.p1.hand = [ZERO_CANNON]
    const ult = createInstance(ULTIMATE, s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    // 条件を満たさない側の対象は「相手のスピリット1体」なので、対象が無く使用できない
    const err = act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err !== null, `対象がいないので使用できない（実際: ${err}）`)
    assert(s.players.p1.hand.includes(ZERO_CANNON), "使用できなかったので手札に残る")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === ult.instanceId), "アルティメットは戻らない")
}
console.log("=== BSC19-051-1 相手にスピリットがいれば使用できて手札に戻る（#1037） ===")
{
    const s = game("zero-cannon-move")
    s.players.p1.hand = [ZERO_CANNON]
    const vanilla = put(s, "p2", VANILLA, 1)
    const err = act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err === null, `相手にスピリットがいれば使用できる（実際: ${err}）`)
    assert(!s.players.p2.field.spirits.some((u) => u.instanceId === vanilla.instanceId), "相手のスピリットが場を離れた")
    assert(s.players.p2.hand.includes(VANILLA), "相手のスピリットが手札に戻った")
}
console.log("=== BS28-078 ミストバラッジも、バースト未セットで相手にアルティメットしかいなければ使用できない（#1037） ===")
{
    const s = game("mist-barrage-stay")
    s.players.p1.hand = [MIST_BARRAGE]
    const ult = createInstance(ULTIMATE, s.turn, 1)
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err !== null, `バースト未セットでは指定できる相手のスピリットがいないので使用できない（実際: ${err}）`)
    assert(s.players.p1.hand.includes(MIST_BARRAGE), "使用できなかったので手札に残る")
    // バーストをセットしていればアルティメットも指定できるので使用できる
    placeBurst(s, "p1", VANILLA)
    const err2 = act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(err2 === null, `バーストセット中はアルティメットを指定できるので使用できる（実際: ${err2}）`)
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
