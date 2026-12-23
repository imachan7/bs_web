// smoke パート1847（#1868：手札の「自分のライフが減ったとき召喚できる」は効果で減ったときも聞かれ、
// 場の誘発と同じ列に並んでターンプレイヤーが順番を選べる。Q6216）
import { act, answerCoreLevel, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ANNIE = "BS08-038" // 猫娘アニー（相手のアタックステップ・原因を問わない）
const SUMIDORODO = "BS09-035" // 巨獣皇スミドロード（相手のスピリットによって・ライフ3以下）
const JETRAY = "BS12-056" // ジェット・レイ（ブレイヴ・相手のスピリットによって・ライフ3以下）
const ODDSEY = "BS04-036" // オッドセイ（場：自分のライフが減ったとき回復する）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4）
const PILLAR = "BS08-059" // 聖なる柱状彫刻（ネクサス・相手のアタックステップにライフが減らされたとき）
const TENSHO = "X003A" // 極帝龍騎ジーク・クリムゾン（【転召】持ち・コスト6） // アルティメット・ドラグサウルス（赤・コスト4）

assert(getCard(ANNIE).name === "猫娘アニー" && getCard(ANNIE).type === "spirit", "BS08-038は猫娘アニー")
assert(getCard(SUMIDORODO).name === "巨獣皇スミドロード" && getCard(SUMIDORODO).type === "spirit", "BS09-035は巨獣皇スミドロード")
assert(getCard(JETRAY).name === "ジェット・レイ" && getCard(JETRAY).type === "brave", "BS12-056はジェット・レイ")
assert(getCard(ODDSEY).name === "オッドセイ", "BS04-036はオッドセイ")
assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "BS24-058はアルティメット・ドラグサウルス")
for (const [id, cause] of [[ANNIE, "any"], [SUMIDORODO, "opponentSpirit"], [JETRAY, "opponentSpirit"]] as const) {
    const e = getCard(id).effects.find((x) => x.kind === "freeSummonFromHand")
    assert(e?.kind === "freeSummonFromHand" && e.event === "ownLifeLost" && e.cause === cause, `${id} は ownLifeLost・cause:${cause}`)
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 効果でライフが減ったとき（相手のアタックステップ）も聞かれる ===")
{
    const s = game("p1847-effect")
    const src = put(s, "p2", VANILLA)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.hand = [ANNIE]
    resolveAction(s, "p2", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p1.life === 4, "効果でライフが1減る")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.prompt ?? "").includes("猫娘アニー"), `召喚するか聞かれる（${s.pendingChoice?.prompt ?? "なし"}）`)
    assert(act(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚する")
    answerCoreLevel(s, "p1")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ANNIE), "手札から場に出る")
}

console.log("=== 2. 自分の効果で自分のライフが減ったときも聞かれる（Q6216） ===")
{
    const s = game("p1847-own-effect")
    const src = put(s, "p1", VANILLA)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.hand = [ANNIE]
    resolveAction(s, "p1", src, { type: "removeCores", from: ["life"], side: "own", to: "reserve", count: 1 })
    assert(s.players.p1.life === 4, "自分の効果でライフが1減る")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.prompt ?? "").includes("猫娘アニー"), "召喚するか聞かれる")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "断る")
    assert(s.players.p1.hand.includes(ANNIE), "断れば手札に残る")
}

console.log("=== 3. バトルで減ったときは今までどおり聞かれる ===")
{
    const s = game("p1847-battle")
    const attacker = put(s, "p2", VANILLA)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.hand = [ANNIE]
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2がアタック")
    assert(takeLifeAndResolve(s, "p1") === null, "p1がライフで受ける")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.prompt ?? "").includes("猫娘アニー"), "召喚するか聞かれる")
}

console.log("=== 4. 相手のスピリットの効果で減れば、ステップを問わず聞かれる（BS09-035） ===")
{
    const s = game("p1847-opp-spirit-effect")
    const src = put(s, "p2", VANILLA)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.life = 4
    s.players.p1.hand = [SUMIDORODO]
    resolveAction(s, "p2", src, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p1.life === 3, "ライフが3になる")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.prompt ?? "").includes("巨獣皇スミドロード"), "召喚するか聞かれる")
}

console.log("=== 5. アルティメットのアタックでは聞かれない（BS09-035・BS12-056） ===")
for (const cardId of [SUMIDORODO, JETRAY]) {
    const s = game(`p1847-ult-${cardId}`)
    const attacker = createInstance(ULTIMATE, s.turn, 1)
    s.players.p2.field.ultimates.push(attacker)
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.life = 4
    s.players.p1.hand = [cardId]
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アルティメットがアタック")
    assert(takeLifeAndResolve(s, "p1") === null, "p1がライフで受ける")
    assert(s.players.p1.life === 3, "ライフが3になる")
    assert(s.pendingChoice === null, `${getCard(cardId).name}は聞かれない（${s.pendingChoice?.prompt ?? ""}）`)
    assert(s.players.p1.hand.includes(cardId), "手札に残る")
}

console.log("=== 6. 相手のマジックの効果では聞かれない（BS09-035） ===")
{
    const s = game("p1847-magic")
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.life = 4
    s.players.p1.hand = [SUMIDORODO]
    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, ["red"], "magic")
    assert(s.players.p1.life === 3, "ライフが3になる")
    assert(s.pendingChoice === null, "聞かれない")
    assert(s.players.p1.hand.includes(SUMIDORODO), "手札に残る")
}

console.log("=== 7. 場の誘発と同じ列に並び、ターンプレイヤーが順番を選べる ===")
for (const handFirst of [true, false]) {
    const s = game(`p1847-order-${handFirst}`)
    const oddsey = put(s, "p1", ODDSEY)
    oddsey.isRested = true
    const attacker = put(s, "p2", VANILLA)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.hand = [ANNIE]
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2がアタック")
    assert(takeLifeAndResolve(s, "p1") === null, "p1がライフで受ける")
    const pc = s.pendingChoice
    assert(pc?.pid === "p2" && (pc.prompt ?? "").includes("同時に発揮する効果"), `順番はターンプレイヤーが選ぶ（${pc?.pid} ${pc?.prompt ?? "なし"}）`)
    const options = pc?.options ?? []
    const handOption = options.find((o) => o.includes("手札の効果"))
    const fieldOption = options.find((o) => o.includes("オッドセイ"))
    assert(handOption !== undefined && fieldOption !== undefined && !options.some((o) => o.includes("猫娘アニー")), `両方が候補に出て、手札のカード名は伏せられる（${options.join(" / ")}）`)
    assert(act(s, "p2", { type: "resolveChoice", option: (handFirst ? handOption : fieldOption)! }) === null, handFirst ? "手札を先に選ぶ" : "場を先に選ぶ")
    if (handFirst) {
        assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.prompt ?? "").includes("猫娘アニー"), "先に手札の確認が出る")
        assert(oddsey.isRested, "場の回復はまだ")
        assert(act(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚する")
        answerCoreLevel(s, "p1")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === ANNIE), "召喚される")
        assert(!oddsey.isRested, "その後で場の回復も解決する")
    } else {
        assert(!oddsey.isRested, "先に場の回復が解決する")
        assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.prompt ?? "").includes("猫娘アニー"), "その後で手札の確認が出る")
        assert(act(s, "p1", { type: "resolveChoice" }) === null, "断る")
        assert(s.players.p1.hand.includes(ANNIE), "断れば手札に残る")
    }
}

console.log("=== 8. 同型：BS08-059も自分の効果で減ったとき働く（相手のアタックステップ） ===")
{
    const s = game("p1847-pillar", false)
    const pillar = createInstance(PILLAR, s.turn, 2)
    s.players.p1.field.nexuses.push(pillar)
    const src = put(s, "p1", VANILLA)
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.hand = [TENSHO]
    resolveAction(s, "p1", src, { type: "removeCores", from: ["life"], side: "own", to: "reserve", count: 1 })
    assert(s.players.p1.life === 4, "自分の効果でライフが1減る")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === TENSHO), "手札の【転召】持ちを召喚できる")
}

console.log("すべてのチェックに合格しました 🎉（part1849）")
