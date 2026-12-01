// smoke パート1147（BS24 紫 P1：012・013・014・016。新しく足した部品の節と、処理順が結果を変える節）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    effectiveCost,
    fireSummonTrigger,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RABBIT = "BS24-012" // ガスウサギ（紫・コスト1）
const SNAKE = "BS24-013" // サードアイズ・スネーク（紫・コスト2）
const TSUCHI = "BS24-014" // ツチグデーモン（紫・コスト2）
const MEZ = "BS24-016" // メズデーモン（紫・コスト3）
const ONEEYE = "BS24-011" // ワンアイドデーモン（紫・コスト0。手札の紫カード用）
const JUMETSU = "BS14-X02" // 魔龍帝ジークフリード（紫・コスト8・【呪滅撃】）
const ULT = "CP14-X02R" // 魔龍帝アルティメット・ジークフリード（赤・アルティメット・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const FIELD = "BS24-086" // 燃え尽きた戦場（赤・ネクサス・Lv1コア0）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RABBIT).name === "ガスウサギ" && getCard(RABBIT).cost === 1, "RABBITはガスウサギ")
    assert(getCard(SNAKE).name === "サードアイズ・スネーク" && getCard(SNAKE).cost === 2, "SNAKEはサードアイズ・スネーク")
    assert(getCard(TSUCHI).name === "ツチグデーモン" && getCard(TSUCHI).cost === 2, "TSUCHIはツチグデーモン")
    assert(getCard(MEZ).name === "メズデーモン" && getCard(MEZ).cost === 3, "MEZはメズデーモン")
    assert(getCard(JUMETSU).cost === 8 && getCard(JUMETSU).colors.includes("purple"), "JUMETSUはコスト8の紫スピリット")
    assert(getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(FIELD).type === "nexus", "FIELDはネクサス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 013-1: 相手がボイドからコアを置くとき、置き先がこのスピリットに変わる ===")
{
    const s = game("case1")
    const snake = put(s, "p1", SNAKE, 1)
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "spirit", count: 1 })
    assert(snake.cores === 2, "相手のボイドからのコアはサードアイズ・スネークに置かれた")
    assert(foe.cores === 1, "相手のスピリットのコアは増えない")
    assert(s.players.p2.reserve === 10, "相手のリザーブは変わらない")
    // ライフに置く効果でも置き先が変わる
    const lifeBefore = s.players.p2.life
    resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(snake.cores === 3, "ライフに置くはずだったコアもサードアイズ・スネークに置かれた")
    assert(s.players.p2.life === lifeBefore, "相手のライフは増えない")
}
{
    // 対照：自分がボイドからコアを置くときは変更されない
    const s = game("case1b")
    const snake = put(s, "p1", SNAKE, 1)
    const mine = put(s, "p1", MEZ, 1) // 実効BPがスネークより高い置き先
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "spirit", count: 1 })
    assert(snake.cores === 1, "自分のコア増加ではサードアイズ・スネークは対象にならない")
    assert(mine.cores === 2, "自分のスピリット（BP最大）にコアが置かれた")
}

console.log("=== 2. 012-1: 自分のスピリット/アルティメットの体数だけ、相手の手元を破棄する ===")
{
    const s = game("case2")
    const rabbit = put(s, "p1", RABBIT, 1)
    put(s, "p1", VANILLA, 1)
    putUlt(s, "p1", ULT, 1)
    s.players.p2.tegamoto = [JUMETSU, "BS01-031", "BS14-091", "BS21-073"]
    const trashBefore = s.players.p2.trashCards.length
    fireSummonTrigger(s, "p1", rabbit)
    assert(s.players.p2.tegamoto.length === 1, "手元4枚のうち3枚（スピリット2体＋アルティメット1体）だけ破棄")
    assert(s.players.p2.trashCards.length === trashBefore + 3, "破棄した3枚はトラッシュへ")
}
{
    // 対照：自分がガスウサギ1体だけなら1枚だけ破棄
    const s = game("case2b")
    const rabbit = put(s, "p1", RABBIT, 1)
    s.players.p2.tegamoto = [JUMETSU, "BS01-031", "BS14-091", "BS21-073"]
    const trashBefore = s.players.p2.trashCards.length
    fireSummonTrigger(s, "p1", rabbit)
    assert(s.players.p2.tegamoto.length === 3, "1体なら1枚だけ破棄され、3枚残る")
    assert(s.players.p2.trashCards.length === trashBefore + 1, "破棄されたのは1枚")
}

console.log("=== 3. 014-2: 自分のメインステップ中、手札の【呪滅撃】持ちの召喚コストを-1する ===")
{
    const s = game("case3")
    s.phase = "main"
    put(s, "p1", TSUCHI, 1)
    put(s, "p1", TSUCHI, 1)
    // 手札の紫シンボル2つで軽減2、ツチグデーモン2体でさらに-2
    assert(effectiveCost(s, "p1", getCard(JUMETSU)) === 4, "コスト8の【呪滅撃】持ちが軽減2＋コスト修正-2で4")
    assert(effectiveCost(s, "p1", getCard(VANILLA)) === 1, "【呪滅撃】を持たないカードは軽減されない")
}
{
    // 対照：相手のターンでは軽減されない
    const s = game("case3b")
    s.phase = "main"
    s.turnPlayer = "p2"
    put(s, "p1", TSUCHI, 1)
    put(s, "p1", TSUCHI, 1)
    assert(effectiveCost(s, "p1", getCard(JUMETSU)) === 6, "相手のターンは軽減2のみで6")
}

console.log("=== 4. 016-1: 紫のカードを破棄してコアを置き、連鎖でネクサスを破壊する ===")
{
    const s = game("case4")
    const mez = put(s, "p1", MEZ, 2)
    put(s, "p1", VANILLA, 1) // 赤シンボル1つ
    s.players.p1.hand.push(ONEEYE)
    const foe = put(s, "p2", VANILLA, 2)
    foe.isRested = true
    const nexus = putNexus(s, "p2", FIELD, 0)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: mez.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.trashCards.includes(ONEEYE), "手札の紫のカード1枚を破棄した")
    assert(foe.cores === 1, "相手のスピリットのコア1個がリザーブへ置かれた")
    assert(s.players.p2.reserve === 12, "置かれたコアとライフで減ったコアが相手のリザーブへ")
    assert(!s.players.p2.field.nexuses.includes(nexus), "赤シンボル1つで連鎖し相手のネクサスを破壊した")
    assert(s.players.p2.trashCards.includes(FIELD), "破壊されたネクサスはトラッシュへ")
}
{
    // 対照：紫の手札が無く前半を払えなくても、連鎖は続けて解決する（Q773）
    const s = game("case4b")
    const mez = put(s, "p1", MEZ, 2)
    put(s, "p1", VANILLA, 1)
    put(s, "p1", VANILLA, 1) // 赤シンボル2つ
    const foe = put(s, "p2", VANILLA, 2)
    foe.isRested = true
    const nexus = putNexus(s, "p2", FIELD, 0)
    s.players.p1.hand = [] // 紫の手札を無くして前半を払えなくする
    const trashBefore = s.players.p1.trashCards.length
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: mez.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.trashCards.length === trashBefore, "紫の手札が無いので破棄もコア除去も起きない")
    assert(foe.cores === 2, "コアは動かない")
    assert(!s.players.p2.field.nexuses.includes(nexus), "払わなくても連鎖は解決しネクサスを破壊する")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "赤シンボル2つでドローも連鎖した")
}

console.log("すべてのチェックに合格しました 🎉（part1147）")
