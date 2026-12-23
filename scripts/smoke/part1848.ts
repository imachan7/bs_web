// smoke パート1848（手札の「自分のライフが減ったとき、コストを支払わずに召喚できる」#1868。
// 効果によるライフ減少でも聞く／場の「ライフが減ったとき」の誘発と同じ列に並び順をターンプレイヤーが選ぶ／
// 「相手のスピリットによって」は相手のスピリットの減少だけ。2026-12-23 ユーザー確認）
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const ANNIE = "BS08-038" // 猫娘アニー（黄・コスト2。原因を問わない）
const SUMI = "BS09-035" // 巨獣皇スミドロード（白・コスト7。相手のスピリットによって・ライフ3以下）
const DETECTOR = "SD28-012" // 翡翠の剣刃探知機（緑・ネクサス。ライフが減ったとき1枚ドロー）
const ATT = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const CONFIRM = "召喚する"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ANNIE).name === "猫娘アニー" && getCard(ANNIE).type === "spirit", "ANNIEは猫娘アニー")
    assert(getCard(SUMI).name === "巨獣皇スミドロード" && getCard(SUMI).type === "spirit", "SUMIは巨獣皇スミドロード")
    assert(getCard(DETECTOR).name === "翡翠の剣刃探知機" && getCard(DETECTOR).type === "nexus", "DETECTORは翡翠の剣刃探知機")
    assert(getCard(ATT).colors.join() === "red", "ATTは赤")
}

// 相手（p2）のアタックステップ。p1 の手札に hand を置く
function game(seed: string, hand: string[], withDetector: boolean) {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => ATT)
    s.players.p2.deck = Array.from({ length: 40 }, () => ATT)
    s.players.p1.hand = hand
    s.players.p2.hand = []
    s.players.p1.life = 5
    const nexus = withDetector ? createInstance(DETECTOR, s.turn, 1) : null
    if (nexus) s.players.p1.field.nexuses.push(nexus)
    const att = createInstance(ATT, s.turn, 1)
    s.players.p2.field.spirits.push(att)
    refreshLevelAsOverrides(s)
    return { s, att }
}

const lifeCrush = (s: GameState, att: ReturnType<typeof createInstance>, type: "spirit" | "ultimate" | "magic") =>
    resolveAction(s, "p2", att, { type: "lifeCrush", dest: "reserve", count: 1 }, undefined, undefined, type)
const summonedOf = (s: GameState, cardId: string): boolean => s.players.p1.field.spirits.some((x) => x.cardId === cardId)
const asksSummon = (s: GameState, pid: PlayerId): boolean => s.pendingChoice?.pid === pid && s.pendingChoice.options?.includes(CONFIRM) === true

console.log("=== 1. 相手の効果でライフが減ったとき（原因を問わない）聞く。場の誘発と同じ列で順番を選べる ===")
{
    const { s, att } = game("p1848-order", [ANNIE], true)
    lifeCrush(s, att, "spirit")
    const order = s.pendingChoice
    assert(order !== null && order.triggerOrder !== undefined && order.pid === "p2", "場の誘発と手札の召喚が同じ列に並び、順番を選ぶのはターンプレイヤー")
    assert(order?.options?.some((o) => o.includes("手札の効果")) === true && order?.options?.some((o) => o.includes("翡翠の剣刃探知機")) === true, "選択肢に場の誘発と手札の召喚の両方が並ぶ")
    const opt = order!.options!.find((o) => o.includes("手札の効果"))!
    assert(handleAction(s, "p2", { type: "resolveChoice", option: opt }) === null, "手札の召喚を先にする")
    assert(asksSummon(s, "p1"), "持ち主に召喚するかが出る")
    handleAction(s, "p1", { type: "resolveChoice", option: CONFIRM })
    answerCoreLevel(s, "p1")
    assert(summonedOf(s, ANNIE), "先に選んだ手札の召喚が済む")
    assert(s.players.p1.hand.length === 1 && s.pendingChoice === null, "そのあと場のドローが解決する（手札は召喚で0→ドローで1）")
}
{
    const { s, att } = game("p1848-order-detector-first", [ANNIE], true)
    lifeCrush(s, att, "spirit")
    const opt = s.pendingChoice!.options!.find((o) => o.includes("翡翠の剣刃探知機"))!
    handleAction(s, "p2", { type: "resolveChoice", option: opt })
    assert(asksSummon(s, "p1") && s.players.p1.hand.length === 2, "場のドローを先にすると、ドローが済んでから召喚を聞く（アニー＋1枚）")
}

console.log("=== 2. 自分の効果でライフが減ったときも聞く（1回の減少につき1回） ===")
{
    const { s } = game("p1848-own", [ANNIE], false)
    const host = createInstance(ATT, s.turn, 1)
    s.players.p1.field.spirits.push(host)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", host, { type: "placeCores", from: "life", to: "self", count: 1 })
    assert(asksSummon(s, "p1"), "自分の効果で自分のライフが減ったときも聞く")
    handleAction(s, "p1", { type: "resolveChoice", option: CONFIRM })
    answerCoreLevel(s, "p1")
    assert(summonedOf(s, ANNIE) && s.pendingChoice === null, "召喚されて、1回で終わる")
}

console.log("=== 3. 相手のスピリットによって：効果でも聞く／アルティメット・マジックでは聞かない／ライフ4以上では聞かない ===")
{
    const a = game("p1848-sumi-spirit", [SUMI], false)
    a.s.players.p1.life = 4
    lifeCrush(a.s, a.att, "spirit")
    assert(asksSummon(a.s, "p1"), "相手のスピリットの効果で減って、ライフ3以下なら聞く")
    const b = game("p1848-sumi-ultimate", [SUMI], false)
    b.s.players.p1.life = 4
    lifeCrush(b.s, b.att, "ultimate")
    assert(b.s.pendingChoice === null && b.s.players.p1.hand.includes(SUMI), "相手のアルティメットの効果では聞かない")
    const c = game("p1848-sumi-magic", [SUMI], false)
    c.s.players.p1.life = 4
    lifeCrush(c.s, c.att, "magic")
    assert(c.s.pendingChoice === null, "相手のマジックの効果では聞かない")
    const d = game("p1848-sumi-high", [SUMI], false)
    lifeCrush(d.s, d.att, "spirit")
    assert(d.s.pendingChoice === null && d.s.players.p1.life === 4, "ライフが4以上のままなら聞かない")
}

console.log("=== 4. 同じカードが2枚あれば2枚とも聞く ===")
{
    const { s, att } = game("p1848-two", [ANNIE, ANNIE], false)
    lifeCrush(s, att, "spirit")
    assert(asksSummon(s, "p1"), "1枚目を聞く")
    handleAction(s, "p1", { type: "resolveChoice", option: CONFIRM })
    answerCoreLevel(s, "p1")
    assert(asksSummon(s, "p1"), "2枚目も聞く")
    handleAction(s, "p1", { type: "resolveChoice", option: CONFIRM })
    answerCoreLevel(s, "p1")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === ANNIE).length === 2, "2枚とも召喚できる")
}
console.log("すべてのチェックに合格しました 🎉（part1848）")
