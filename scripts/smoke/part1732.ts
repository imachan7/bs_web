// smoke パート1732（#1732：場の誘発が自身の召喚で発揮しない。BS30-029・BS31-CP06・BSC16-004・BSC18-007）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireFieldEventTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS30-029").name === "魔法剣士ケープペンタン" && getCard("BS30-029").type === "spirit", "BS30-029は魔法剣士ケープペンタン")
    assert(getCard("BS31-CP06").name === "家臣明王ルドラー" && getCard("BS31-CP06").family.includes("家臣"), "BS31-CP06は家臣を持つ")
    assert(getCard("BSC16-004").name === "［プリティーガール］ラビィ・ダーリン" && getCard("BSC16-004").team?.includes("シャイニーハーツ") === true, "BSC16-004はシャイニーハーツ")
    assert(getCard("BSC18-007").name === "［トライセーラー］デリス・ペルティオ" && getCard("BSC18-007").team?.includes("アブソリューツ") === true, "BSC18-007はアブソリューツ")
    assert(getCard("BS27-035").name === "ケープペンタン" && getCard("BS27-035").cost === 2, "BS27-035はコスト2のケープペンタン")
    assert(getCard("BS31-003").name === "ヒエンドラゴン" && getCard("BS31-003").family.includes("家臣"), "BS31-003は家臣を持つ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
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

console.log("=== 1. BS30-029 自身の召喚では引かない ===")
{
    const s = game("bs30-self")
    s.players.p1.hand = ["BS30-029"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    assert(s.players.p1.hand.length === 0, "自身の召喚ではドローしない")
}

console.log("=== 2. BS30-029 が場にいて別のペンタンを召喚したら引く ===")
{
    const s = game("bs30-other")
    put(s, "p1", "BS30-029", 1)
    s.players.p1.hand = ["BS27-035"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "別のペンタンを召喚できる")
    assert(s.players.p1.hand.length === 1, "別のペンタンの召喚で1枚引く")
}

console.log("=== 3. BS30-029 が場にいる状態で BS30-029 を召喚したら場にいた側で1枚だけ引く ===")
{
    const s = game("bs30-second")
    put(s, "p1", "BS30-029", 1)
    s.players.p1.hand = ["BS30-029"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "2体目を召喚できる")
    assert(s.players.p1.hand.length === 1, "場にいた側の効果で1枚だけ引く")
}

console.log("=== 4. BS31-CP06 自身の召喚ではコアが置かれない／別の家臣では置かれる ===")
{
    const s = game("cp06-self")
    const me = put(s, "p1", "BS31-CP06", 1)
    me.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    fireFieldEventTriggers(s, "p1", "ownSpiritSummoned", { pid: "p1", inst: me })
    assert(me.cores === 1, "自身の召喚ではボイドからコアが置かれない")
    const other = put(s, "p1", "BS31-003", 1)
    fireFieldEventTriggers(s, "p1", "ownSpiritSummoned", { pid: "p1", inst: other })
    assert(me.cores === 2, "別の家臣の召喚ではボイドからコア1個が置かれる")
}

console.log("=== 5. BSC16-004 自身のオンステージ召喚ではコアが置かれない／味方では置かれる ===")
{
    const s = game("bsc16-self")
    s.phase = "attack"
    const me = put(s, "p1", "BSC16-004", 1)
    me.summonedBy = "onstage"
    fireFieldEventTriggers(s, "p1", "ownSpiritSummoned", { pid: "p1", inst: me })
    assert(me.cores === 1, "自身のオンステージ召喚ではコアが置かれない")
    const other = put(s, "p1", "BSC16-003", 1)
    other.summonedBy = "onstage"
    fireFieldEventTriggers(s, "p1", "ownSpiritSummoned", { pid: "p1", inst: other })
    assert(other.cores === 2, "味方のオンステージ召喚ではそのスピリットにコア1個が置かれる")
}

console.log("=== 6. BSC18-007 自身のオンステージ召喚ではBP-5000しない／味方ではする ===")
{
    const s = game("bsc18-self")
    s.phase = "attack"
    const me = put(s, "p1", "BSC18-007", 1)
    me.summonedBy = "onstage"
    const opp = put(s, "p2", "BS30-029", 3)
    const before = effectiveBp(s, "p2", opp)
    fireFieldEventTriggers(s, "p1", "ownSpiritSummoned", { pid: "p1", inst: me })
    assert(effectiveBp(s, "p2", opp) === before, "自身のオンステージ召喚ではBPが下がらない")
    const other = put(s, "p1", "BSC18-010", 1)
    other.summonedBy = "onstage"
    fireFieldEventTriggers(s, "p1", "ownSpiritSummoned", { pid: "p1", inst: other })
    assert(effectiveBp(s, "p2", opp) === before - 5000, "味方のオンステージ召喚では相手1体がBP-5000される")
}

console.log("すべてのチェックに合格しました 🎉（part1732）")
