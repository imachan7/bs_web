// smoke パート1186（BS25 単位U02：050-1 levelAs の kinds・062-2 deployNexus alsoFrom・063-2 招雷での手札無償召喚・X02-2 shoraiSummonOnly・083-1 見た手札のコスト以下破壊。docs/design/BS25_PLAN_blue.md・green.md）
import {
    assert,
    act,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const ADAMANT = "BS25-050" // アダマント・ゴレム（青・コスト6・Lv1-3）
const GARUDORG = "BS25-062" // アルティメット・ガラドルグ（青・コスト4・Lv3-5）
const RAVEN = "BS25-063" // アルティメット・レーヴェン（青・コスト7・Lv3-5）
const MINE = "BS25-071" // レアメタル採掘場（青・ネクサス・コスト4）
const BOMB = "BS25-083" // ランダムボム（青・マジック・コスト8）
const DURAN = "BS25-X02" // 海皇巨神デュラン・キッド（青・コスト8・Lv1-3）
const IRON = "BS24-077" // アルティメット・アイアンゴレム（【粉砕】持ち・Lv3-5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PARAKEET = "BS25-048" // 戦鳥パラキート（青・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ADAMANT).name === "アダマント・ゴレム" && getCard(ADAMANT).cost === 6, "ADAMANTはアダマント・ゴレム")
    assert(getCard(IRON).name === "アルティメット・アイアンゴレム" && getCard(IRON).type === "ultimate", "IRONは【粉砕】持ちアルティメット")
    assert(getCard(RAVEN).name === "アルティメット・レーヴェン" && getCard(RAVEN).type === "ultimate", "RAVENはアルティメット・レーヴェン")
    assert(getCard(BOMB).name === "ランダムボム" && getCard(BOMB).type === "magic", "BOMBはマジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(PARAKEET).cost === 4, "PARAKEETはコスト4")
    assert(getCard(MINE).type === "nexus", "MINEはネクサス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

console.log("=== 1. 050-1 動く：自分のアタックステップ、【粉砕】持ちアルティメットを最高Lv扱い ===")
{
    const s = game("u02-050a")
    put(s, "p1", ADAMANT, 1)
    const ult = createInstance(IRON, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    assert(currentLevel(ult).level === 3, "効果の前はLv3")
    s.phase = "attack"
    resolveAction(s, "p1", null, { type: "noop" })
    assert(currentLevel(ult).level === 5, "自分のアタックステップは最高Lv5として扱う")
}

console.log("=== 2. 050-1 動かない：メインステップでは扱わない ===")
{
    const s = game("u02-050b")
    put(s, "p1", ADAMANT, 1)
    const ult = createInstance(IRON, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    s.phase = "main"
    resolveAction(s, "p1", null, { type: "noop" })
    assert(currentLevel(ult).level === 3, "メインステップはLv3のまま")
}

console.log("=== 3. 062-2 動く：トラッシュのネクサスを無償配置（手札にネクサスが無い） ===")
{
    const s = game("u02-062a")
    const ult = createInstance(GARUDORG, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    s.players.p1.hand = []
    s.players.p1.trashCards = [MINE]
    resolveAction(s, "p1", ult, { type: "deployNexus", from: "hand", alsoFrom: "trash", colors: ["red", "purple", "green", "white", "yellow", "blue"], optional: true })
    assert(s.players.p1.field.nexuses.length === 1 && s.players.p1.trashCards.length === 0, "トラッシュから配置されトラッシュは空")
}

console.log("=== 4. 062-2 動く：手札のネクサスも選べる（手札を優先） ===")
{
    const s = game("u02-062b")
    const ult = createInstance(GARUDORG, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    s.players.p1.hand = [MINE]
    s.players.p1.trashCards = [MINE]
    resolveAction(s, "p1", ult, { type: "deployNexus", from: "hand", alsoFrom: "trash", colors: ["red", "purple", "green", "white", "yellow", "blue"], optional: true })
    assert(s.players.p1.field.nexuses.length === 1 && s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 1, "手札から配置しトラッシュは残る")
}

console.log("=== 5. 062-2 動かない：手札にもトラッシュにもネクサスが無い ===")
{
    const s = game("u02-062c")
    const ult = createInstance(GARUDORG, s.turn, 1)
    s.players.p1.field.ultimates.push(ult)
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", ult, { type: "deployNexus", from: "hand", alsoFrom: "trash", colors: ["red", "purple", "green", "white", "yellow", "blue"], optional: true })
    assert(s.players.p1.field.nexuses.length === 0, "配置されない")
}

console.log("=== 6. 063-2 動く：【招雷】でスピリットが召喚されたら手札のレーヴェンを無償召喚 ===")
{
    const s = game("u02-063a")
    put(s, "p1", PARAKEET, 1) // 召喚条件（青スピリット1体以上）を満たす
    s.players.p1.hand = [RAVEN, PARAKEET]
    s.phase = "attack"
    resolveAction(s, "p1", null, { type: "summon", from: "hand", summonedBy: "shorai", count: 1, nameIncludes: "パラキート" })
    assert(s.players.p1.field.ultimates.some((i) => i.cardId === RAVEN), "手札のレーヴェンが無償召喚された")
    assert(s.players.p1.hand.includes(PARAKEET) === false || s.players.p1.field.spirits.length >= 2, "招雷で召喚したスピリットは場にいる")
}

console.log("=== 7. 063-2 動かない：通常の効果召喚では手札から出ない ===")
{
    const s = game("u02-063b")
    put(s, "p1", PARAKEET, 1)
    s.players.p1.hand = [RAVEN, PARAKEET]
    s.phase = "attack"
    resolveAction(s, "p1", null, { type: "summon", from: "hand", count: 1, nameIncludes: "パラキート" })
    assert(s.players.p1.field.ultimates.length === 0 && s.players.p1.hand.includes(RAVEN), "レーヴェンは手札に残る")
}

console.log("=== 8. X02-2 動く：【招雷】でスピリットが召喚されたらLv2のデュラン・キッドは回復する ===")
{
    const s = game("u02-x02a")
    const duran = put(s, "p1", DURAN, 2)
    duran.isRested = true
    s.players.p1.hand = [PARAKEET]
    s.phase = "attack"
    resolveAction(s, "p1", null, { type: "summon", from: "hand", summonedBy: "shorai", count: 1, nameIncludes: "パラキート" })
    assert(duran.isRested !== true, "デュラン・キッドは回復した")
}

console.log("=== 9. X02-2 動かない：通常の効果召喚では回復しない ===")
{
    const s = game("u02-x02b")
    const duran = put(s, "p1", DURAN, 2)
    duran.isRested = true
    s.players.p1.hand = [PARAKEET]
    s.phase = "attack"
    resolveAction(s, "p1", null, { type: "summon", from: "hand", count: 1, nameIncludes: "パラキート" })
    assert(duran.isRested === true, "回復しない")
}

console.log("=== 10. 083-1 動く：見た手札のコスト以下の相手を破壊（高いコストは残る） ===")
{
    const s = game("u02-083a")
    s.players.p1.hand = [BOMB]
    s.players.p2.hand = [ADAMANT] // コスト6
    const small = put(s, "p2", VANILLA, 1) // コスト1
    const big = createInstance(RAVEN, s.turn, 1) // コスト7：見たコスト6より高いので残る
    s.players.p2.field.ultimates.push(big) // コスト8
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `ランダムボムは使用できる（${err}）`)
    assert(s.players.p2.field.spirits.every((i) => i.instanceId !== small.instanceId), "コスト1のスピリットは破壊された")
    assert(s.players.p2.field.ultimates.some((i) => i.instanceId === big.instanceId), "コスト8のアルティメットは残る")
}

console.log("=== 11. 083-1 動かない：相手の手札が0枚なら使用できない ===")
{
    const s = game("u02-083b")
    s.players.p1.hand = [BOMB]
    s.players.p2.hand = []
    put(s, "p2", VANILLA, 1)
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null && err.includes("使用できません"), `使用が断られる（${err}）`)
}

console.log("=== 12. 083-1 動かない：破壊できる相手がいなければ使用できない ===")
{
    const s = game("u02-083c")
    s.players.p1.hand = [BOMB]
    s.players.p2.hand = [ADAMANT]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null && err.includes("使用できません"), `使用が断られる（${err}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1186）")
