// smoke パート1637（コアとデッキ破棄の3枚：BS38-RV006 戦車皇ディルガン・BS39-031 新星己獣エアロ・シープ・BS39-034 ロボロフ）
// Q6169・Q6252・Q6253 の検証
import { millDeck } from "../../server/src/logic/zones/mill"
import { soulCoreOnInstance } from "../../server/src/logic/soulCore"
import { assert, createGame, createInstance, handleAction, resolveAction } from "./helpers"

function makeState(interactive = false) {
    const s = createGame("smoke", { p1: "p1", p2: "p2" }, { p1: {}, p2: {} })
    s.interactiveTargets = interactive
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "life" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    s.players.p2.deck = ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    s.turn = 2
    s.turnPlayer = "p2"
    s.phase = "main"
    return s
}

console.log("=== 1. BS38-RV006 戦車皇ディルガン（destroy.highestCores・Q6169・疲労耐性） ===")
{
    // 動く場面（非対話）：相手アタックステップ開始時、最もコアの置かれている相手1体だけを破壊
    const s = makeState(false)
    const dilgan = createInstance("BS38-RV006", 1, 3) // Lv2
    const low = createInstance("BS01-001", 1, 2)
    const high = createInstance("BS01-001", 1, 5)
    const mid = createInstance("BS01-001", 1, 4)
    s.players.p1.field.spirits = [dilgan]
    s.players.p2.field.spirits = [low, high, mid]

    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2 アタックステップ開始へ進む")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === high.instanceId), "最多コア(5個)のスピリットが破壊される")
    assert(s.players.p2.field.spirits.length === 2, "他の2体は残る")
}
{
    // 動く場面（対話・同数 Q6169）：最多コア同数の2体だけが候補になり、自分がどちらか1体を選んで破壊
    const s = makeState(true)
    const dilgan = createInstance("BS38-RV006", 1, 3) // Lv2
    const low = createInstance("BS01-001", 1, 2)
    const tieA = createInstance("BS01-001", 1, 4)
    const tieB = createInstance("BS01-001", 1, 4)
    s.players.p1.field.spirits = [dilgan]
    s.players.p2.field.spirits = [low, tieA, tieB]

    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2 アタックステップ開始で任意確認が立つ")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option", "BS38-RV006 の任意発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動するを選ぶ")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "target", "同数最多コアの2体から選ぶ対象選択が出る（Q6169）")
    const cands = s.pendingChoice!.candidates
    assert(cands.length === 2 && cands.includes(tieA.instanceId) && cands.includes(tieB.instanceId), "候補は最多コア(4個)の2体のみ（2個は除外）")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: tieB.instanceId }) === null, "選んだ1体（tieB）を破壊する")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === tieB.instanceId), "tieB が破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === tieA.instanceId), "同数のもう1体（tieA）は残る（Q6169）")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === low.instanceId), "低コアの1体も残る")
}
{
    // 動かない場面（未封印時は発揮しない）＆①相手の効果で疲労しない
    const s = makeState(false)
    s.players.p1.soulCore = { zone: "reserve" }
    const dilgan = createInstance("BS38-RV006", 1, 3)
    const foe = createInstance("BS01-001", 1, 5)
    s.players.p1.field.spirits = [dilgan]
    s.players.p2.field.spirits = [foe]

    resolveAction(s, "p2", null, { type: "exhaust", count: 1 }, undefined, ["green"], "magic")
    assert(!dilgan.isRested, "①BS38-RV006 は相手の効果では疲労しない")

    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "未封印で相手アタックステップ開始")
    assert(s.players.p2.field.spirits.length === 1, "未封印のため BS38-RV006 の破壊効果は発揮しない")
}

console.log("=== 2. BS39-031 新星己獣エアロ・シープ（onMilledFromDeck by:ownEffect + sourceName） ===")
{
    // 動く場面（非対話）：自分の［未の十二神皇グロリアス・シープ］の効果でデッキから破棄されたとき無償召喚
    const s = makeState(false)
    s.phase = "attack"
    s.turnPlayer = "p2"
    const sheep = createInstance("BS35-X04", 1, 1) // 未の十二神皇グロリアス・シープ
    s.players.p1.field.spirits = [sheep]
    s.players.p1.deck = ["BS01-001", "BS39-031", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    const foe = createInstance("BS01-001", 1, 2)
    s.players.p2.field.spirits = [foe]

    // p2 のライフ減少効果に対し、p1 のグロリアス・シープがデッキ6枚破棄でライフを守る
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s.players.p1.life === 5, "グロリアス・シープの効果でライフは減らない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS39-031"), "BS39-031 がコストを支払わず召喚される")
    assert(!s.players.p1.trashCards.includes("BS39-031"), "召喚された BS39-031 はトラッシュに残らない")
}
{
    // 動く場面（対話あり）：グロリアス・シープの破棄選択→BS39-031 の無償召喚確認に答えて召喚
    const s = makeState(true)
    s.phase = "attack"
    s.turnPlayer = "p2"
    const sheep = createInstance("BS35-X04", 1, 1)
    s.players.p1.field.spirits = [sheep]
    s.players.p1.deck = ["BS01-001", "BS39-031", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]

    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["red"], "spirit")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option", "グロリアス・シープのライフ保護確認が出る")
    const guardOpt = s.pendingChoice!.options!.find((o) => o.includes("未の十二神皇グロリアス・シープ"))
    assert(guardOpt !== undefined, "グロリアス・シープの選択肢がある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: guardOpt! }) === null, "デッキ6枚破棄でライフを守る")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option", "BS39-031 の無償召喚確認が出る")
    const summonOpt = s.pendingChoice!.options!.find((o) => o.includes("召喚する"))
    assert(summonOpt !== undefined, "召喚する選択肢がある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: summonOpt! }) === null, "召喚を選ぶ")
    while (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option") {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "置くコア数を選ぶ")
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS39-031"), "対話経由でも BS39-031 が無償召喚される")
}
{
    // 動かない場面1：自分の別カードの効果でデッキ破棄されても召喚できない
    const s = makeState(false)
    const other = createInstance("BS01-001", 1, 1)
    s.players.p1.field.spirits = [other]
    s.players.p1.deck = ["BS39-031", "BS01-001"]
    resolveAction(s, "p1", other, { type: "discard", from: "deck", side: "own", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS39-031"), "別カードの効果による破棄では召喚されない")
    assert(s.players.p1.trashCards.includes("BS39-031"), "トラッシュに残る")
}
{
    // 動かない場面2：相手の効果で破棄されたとき（発生源名がグロリアス・シープでも）召喚できない
    const s = makeState(false)
    s.players.p1.deck = ["BS39-031", "BS01-001"]
    millDeck(s, "p1", 1, "p2", { sourceType: "spirit", sourceCardId: "BS35-X04" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS39-031"), "相手の効果（byOpponent）では召喚されない")
    assert(s.players.p1.trashCards.includes("BS39-031"), "トラッシュに残る")
}
{
    // ③【封印時】Lv2 相手アタックステップに自デッキからスピリット4枚破棄→2枚につき1体＝2体バウンス
    const s = makeState(false)
    s.phase = "attack"
    s.turnPlayer = "p2"
    const aero = createInstance("BS39-031", 1, 3) // Lv2
    s.players.p1.field.spirits = [aero]
    s.players.p1.deck = ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    s.players.p2.field.spirits = [createInstance("BS01-001", 1, 1), createInstance("BS01-001", 1, 1), createInstance("BS01-001", 1, 1)]
    millDeck(s, "p1", 4, "p2", { sourceType: "spirit" })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.hand.length === 2, "スピリット4枚破棄で相手2体を手札に戻す")
}

console.log("=== 3. BS39-034 ロボロフ（swapLifeSoulCoreWithSelfCore・Q6252・Q6253） ===")
{
    // 動く場面（Q6252・Q6253）：ライフ1（ソウルコアのみ）・自身コア1でも消滅・敗北・バースト発動せず1ドロー
    const s = makeState(false)
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.life = 1
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.burst = "X012R" // ライフ減少後バースト
    s.players.p1.hand = ["BS39-034"]
    s.players.p1.reserve = 5

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ロボロフをコア1で召喚")
    const robo = s.players.p1.field.spirits.find((sp) => sp.cardId === "BS39-034")
    assert(robo !== undefined, "ロボロフは消滅せず場に残る（Q6252）")
    assert(robo!.cores === 1 && robo!.soulCoreOn === true, "ロボロフのコア数は1のままでソウルコアが載っている")
    assert(s.players.p1.life === 1, "ライフは1のまま（増減なし）")
    assert(soulCoreOnInstance(s.players.p1, robo!.instanceId), "ソウルコアの所在がロボロフへ移っている")
    assert(s.winner === null, "敗北しない（Q6252）")
    assert(s.players.p1.burst === "X012R", "ライフ減少後バーストが発動しない（Q6253）")
    assert(s.players.p1.hand.length === 1, "入れ替えコストで1ドローした")
}
{
    // 動かない場面（Q6253）：ライフに通常コアしかなくソウルコアが無いとき代用不可
    const s = makeState(false)
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.life = 3
    s.players.p1.soulCore = { zone: "reserve" }
    const robo = createInstance("BS39-034", 1, 1)
    s.players.p1.field.spirits = [robo]
    const handBefore = s.players.p1.hand.length

    resolveAction(
        s,
        "p1",
        robo,
        { type: "pay", cost: { type: "swapLifeSoulCoreWithSelfCore" }, then: { type: "draw", count: 1 } },
        undefined,
        ["yellow"],
        "spirit",
    )
    assert(s.players.p1.hand.length === handBefore, "ソウルコアがライフに無いときは通常コアで代用できずドローしない（Q6253）")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブのまま")
    assert(robo.soulCoreOn !== true, "ロボロフにソウルコアは移らない")
}

console.log("✅ part1637 全チェック通過")
