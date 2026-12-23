// smoke パート1850（#1886：ライフが減っても「ライフが減ったとき」の誘発が発火しない経路）
// 直接の removeCores（相手ライフ）と voidGainedCores のライフ置きで、
// ownLifeDamaged／ownLifeLost・バースト・手札の「ライフが減ったとき召喚」が聞かれる。
// lifeDamageReplace の置き換え経由では二重に発火しない。
import {
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FRUIT = "BS01-107" // 命の果実（ネクサス。相手によってライフが減らされたとき1枚ドロー）
const DETECTOR = "SD28-012" // 翡翠の剣刃探知機（ネクサス。相手のアタックステップ、ライフが減ったとき1枚ドロー）
const ANNIE = "BS08-038" // 猫娘アニー（手札：自分のライフが減ったときコストを支払わずに召喚できる）
const BURST_SPIRIT = "BS14-X04" // 氷の覇王ミブロック・バラガン（バースト：自分のライフ減少後、このスピリットを召喚する）
const ALIBABA = "BS17-051" // 豹人アリババ（lifeDamageReplace）
const DIEGO = "BS18-013" // ドン・ディエゴッド（voidGainedCores）
const ODDSEY = "BS04-036" // オッドセイ（自分のライフが減ったとき回復する）
const VAN = "BS01-002" // ロクケラトプス（赤・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FRUIT).name === "命の果実" && getCard(FRUIT).type === "nexus", "FRUITは命の果実")
    assert(getCard(DETECTOR).name === "翡翠の剣刃探知機", "DETECTORは翡翠の剣刃探知機")
    assert(getCard(ANNIE).name === "猫娘アニー", "ANNIEは猫娘アニー")
    assert(getCard(ALIBABA).name === "豹人アリババ", "ALIBABAは豹人アリババ")
    assert(getCard(DIEGO).name === "ドン・ディエゴッド", "DIEGOはドン・ディエゴッド")
    assert(getCard(ODDSEY).name === "オッドセイ", "ODDSEYはオッドセイ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 10
        p.life = 5
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.burst = null
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = getCard(cardId).type === "nexus" ? s.players[pid].field.nexuses : s.players[pid].field.spirits
    field.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 直接の removeCores（相手ライフ）で ownLifeDamaged と ownLifeLost が発火する ===")
{
    const s = game("p1850-direct")
    const src = put(s, "p1", VAN, 1)
    put(s, "p2", FRUIT, 0)
    put(s, "p2", DETECTOR, 0)
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1 })
    assert(s.players.p2.life === 4, `相手のライフが1減る（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.hand.length === 2, `命の果実と探知機で2枚ドローする（実際: ${s.players.p2.hand.length}）`)
}

console.log("=== 2. 直接の removeCores で手札の「ライフが減ったとき召喚」が聞かれる ===")
{
    const s = game("p1850-hand", true)
    const src = put(s, "p1", VAN, 1)
    s.players.p2.hand = [ANNIE]
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1 })
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.options?.includes("召喚する") === true, "持ち主に召喚するかが出る")
    handleAction(s, "p2", { type: "resolveChoice", option: "召喚する" })
    answerCoreLevel(s, "p2")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === ANNIE), "アニーが召喚される")
}

console.log("=== 3. 直接の removeCores でバーストが聞かれる ===")
{
    const s = game("p1850-burst", true)
    const src = put(s, "p1", VAN, 1)
    placeBurst(s, "p2", BURST_SPIRIT)
    resolveAction(s, "p1", src, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1 })
    const pc = s.pendingChoice
    assert(pc !== null && pc.pid === "p2", `バーストの確認が出る（実際: ${JSON.stringify(pc?.options ?? pc?.prompt ?? null)}）`)
    if (pc?.options?.[0] !== undefined) handleAction(s, "p2", { type: "resolveChoice", option: pc.options[0] })
    answerCoreLevel(s, "p2")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === BURST_SPIRIT), "バーストで召喚される")
}

console.log("=== 4. lifeDamageReplace の置き換え経由では二重に発火しない ===")
{
    const s = game("p1850-replace", true)
    const alibaba = put(s, "p1", ALIBABA, 2) // Lv2
    put(s, "p2", FRUIT, 0)
    put(s, "p2", DETECTOR, 0)
    assert(handleAction(s, "p1", { type: "attack", instanceId: alibaba.instanceId }) === null, "アリババでアタック")
    for (let i = 0; i < 12 && s.players.p2.life === 5; i++) {
        const pc = s.pendingChoice
        if (pc) {
            const who = pc.pid ?? "p1"
            const err = pc.options?.[0] !== undefined
                ? handleAction(s, who, { type: "resolveChoice", option: pc.options[0] })
                : handleAction(s, who, { type: "resolveChoice" })
            if (err) break
            continue
        }
        if (s.priorityPlayer !== null && s.priorityPlayer !== undefined && handleAction(s, s.priorityPlayer, { type: "pass" }) === null) continue
        handleAction(s, "p2", { type: "takeLife" })
    }
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const who = pc.pid ?? "p1"
        const err = pc.options?.[0] !== undefined
            ? handleAction(s, who, { type: "resolveChoice", option: pc.options[0] })
            : handleAction(s, who, { type: "resolveChoice" })
        if (err) break
    }
    assert(s.players.p2.life === 3, `置き換えでライフ5→3（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.hand.length === 2, `誘発は1回ぶんだけ（命の果実＋探知機で2枚。実際: ${s.players.p2.hand.length}）`)
}

console.log("=== 5. voidGainedCores のライフ置き（相手が増やした分）で誘発が発火する ===")
{
    const s = game("p1850-void-opp")
    s.phase = "main"
    put(s, "p1", DIEGO, 1)
    const gainer = put(s, "p2", VAN, 1)
    put(s, "p2", FRUIT, 0)
    // 相手のスピリットの効果でボイドから相手のライフへコア1個（5→6）。ドン・ディエゴッドがボイドへ戻す（6→5）
    resolveAction(s, "p2", gainer, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s.players.p2.life === 5, `増えた分がボイドへ戻る（実際: ${s.players.p2.life}）`)
    assert(s.players.p2.hand.length === 1, `命の果実で1枚ドローする（実際: ${s.players.p2.hand.length}）`)
}

console.log("=== 6. voidGainedCores のライフ置き（自分が増やした分）でも ownLifeLost が発火する ===")
{
    const s = game("p1850-void-own")
    s.phase = "main"
    put(s, "p1", DIEGO, 1)
    const gainer = put(s, "p1", VAN, 1)
    const oddsey = put(s, "p1", ODDSEY, 1)
    oddsey.isRested = true
    resolveAction(s, "p1", gainer, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s.players.p1.life === 5, `増えた分がボイドへ戻る（実際: ${s.players.p1.life}）`)
    assert(!oddsey.isRested, "自分のライフが減ったのでオッドセイが回復する")
}

console.log("すべてのチェックに合格しました 🎉（part1850）")
