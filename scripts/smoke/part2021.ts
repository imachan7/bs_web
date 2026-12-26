// smoke パート2021（BS47-021・060・RV001・RV006＋BS44-RV008 と部品 F47-3/F47-21/F44-9。#2118）
import {
    act,
    assert,
    destroyTargetsBatch,
    placeBurst,
    resolveMagic,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function testCard(id: string, base: string, patch: Record<string, unknown>): string {
    CARD_DB.set(id, { ...getCard(base), cardId: id, effects: [], ...patch } as never)
    return id
}
function game2(seed: string): GameState {
    const s = game(seed, true)
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].trashCards = []
        s.players[pid].excludedCards = []
    }
    return s
}
function put2(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].some((i) => i.cardId === cardId)
}
function answerAll(s: GameState, prefer: string[] = ["発動する"]): void {
    for (let i = 0; i < 60 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = prefer.map((p) => pc.options?.find((o) => o.includes(p))).find((o) => o !== undefined)
            if (opt === undefined && prefer.some((p) => p.includes("発動しない"))) {
                act(s, pc.pid, { type: "resolveChoice" })
            } else {
                act(s, pc.pid, { type: "resolveChoice", option: opt ?? pc.options?.[0]! })
            }
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
    assert(s.pendingChoice === null, "選択待ちが解消された")
}
function attack(s: GameState, pid: PlayerId, inst: CardInstance, prefer: string[] = ["発動する"]): void {
    s.phase = "attack"
    s.turnPlayer = pid
    s.priorityPlayer = pid
    handleAction(s, pid, { type: "attack", instanceId: inst.instanceId })
    answerAll(s, prefer)
}
const SOUJU2 = testCard("TEST-BS47U05-SOUJU", VANILLA, { name: "テスト想獣", family: ["想獣"], cost: 2 })
const COST7 = testCard("TEST-BS47U05-C7", VANILLA, { name: "テストコスト7", cost: 7 })
const ULT7 = testCard("TEST-BS47U05-U7", VANILLA, { name: "テストアルティメット7", type: "ultimate", cost: 7 })
const COST3 = testCard("TEST-BS47U05-C3", VANILLA, { name: "テストコスト3", cost: 3 })
const BP4000 = testCard("TEST-BS47U05-BP4", VANILLA, { name: "テストBP4000", levels: [{ level: 1, cores: 1, bp: 4000 }] })
const BP9000 = testCard("TEST-BS47U05-BP9", VANILLA, { name: "テストBP9000", levels: [{ level: 1, cores: 1, bp: 9000 }] })
const DESU = testCard("TEST-BS47U05-DESU", VANILLA, { name: "魔界神デスフェルミオン", cost: 9 })
const NEXUS2 = testCard("TEST-BS47U05-NEX", VANILLA, { name: "テストネクサス", type: "nexus" })
const YELLOW2 = testCard("TEST-BS47U05-YEL", VANILLA, { name: "テスト黄", colors: ["yellow"], symbol: ["yellow"] })

console.log("=== BS47-021: 召喚時 オープン→1コスト召喚・残り除外／アタック時 手札から1コストずつ ===")
{
    const s = game2("021a")
    s.players.p1.deck = [VANILLA, DESU, ...Array.from({ length: 38 }, () => VANILLA)]
    s.players.p1.hand = ["BS47-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", DESU), "021-e1: オープンした魔界神デスフェルミオンを1コストで召喚する")
    assert(s.players.p1.excludedCards.filter((c) => c === VANILLA).length === 1, "021-e1: 残り1枚はゲームから除外される")
}
{
    const s = game2("021b")
    s.players.p1.deck = [DESU, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p1.hand = ["BS47-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動しない"])
    assert(!onField(s, "p1", DESU) && s.players.p1.excludedCards.length === 0 && s.players.p1.deck.length === 40, "021-e1: オープンしなければ何も起きない")
}
{
    const s = game2("021c")
    s.players.p1.hand = ["BS47-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.excludedCards.length === 13, `021-e1: 見つからなければ13枚全部除外（${s.players.p1.excludedCards.length}）`)
}
{
    const s = game2("021d")
    s.players.p1.reserve = 7
    s.players.p1.deck = [DESU, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p1.hand = ["BS47-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(!onField(s, "p1", DESU) && s.players.p1.excludedCards.includes(DESU), "021-e1: 支払えなければ召喚できずそのカードも除外される")
}
{
    const s = game2("021e")
    const me = put2(s, "p1", "BS47-021", 3)
    s.players.p1.hand = [DESU]
    const before = s.players.p1.reserve
    attack(s, "p1", me)
    assert(onField(s, "p1", DESU), "021-e2: Lv2アタック時 手札の魔界神デスフェルミオンを召喚する")
    assert(before - s.players.p1.reserve === 2, `021-e2: 1コスト+維持コア1（支払い${before - s.players.p1.reserve}）`)
}

console.log("=== BS47-060: 効果召喚時だけコスト2／召喚時 戻して想獣召喚／アタック時 BP-5000×2→0破壊 ===")
{
    const s = game2("060a")
    put2(s, "p1", YELLOW2, 1)
    s.players.p1.hand = ["BS47-060"]
    const before = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "cost", pick: { name: "女将神タウレト" } } as never)
    answerAll(s)
    assert(onField(s, "p1", "BS47-060"), "060-e1: 効果で召喚できる")
    assert(before - s.players.p1.reserve === 2, `060-e1: コスト2-軽減1+維持1（支払い${before - s.players.p1.reserve}）`)
}
{
    const s = game2("060b")
    s.players.p1.hand = ["BS47-060"]
    const before = s.players.p1.reserve
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動しない"])
    assert(before - s.players.p1.reserve === 9, `060-e1: 通常召喚はコスト8+維持1（支払い${before - s.players.p1.reserve}）`)
}
{
    const s = game2("060c")
    s.players.p1.hand = ["BS47-060"]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "cost", pick: { cardType: "spirit", cost: { max: 4 } } } as never)
    answerAll(s)
    assert(!onField(s, "p1", "BS47-060") && s.players.p1.hand.includes("BS47-060"), "060-e1: コスト4以下の対象には選べない")
}
{
    const s = game2("060d")
    put2(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BS47-060", SOUJU2]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA), "060-e2: 相手スピリット1体を手札に戻す")
    assert(onField(s, "p1", SOUJU2), "060-e2: そうしたとき手札の想獣を召喚できる")
}
{
    const s = game2("060e")
    const me = put2(s, "p1", "BS47-060", 2)
    put2(s, "p2", BP4000, 1)
    put2(s, "p2", BP4000, 1)
    const big = put2(s, "p2", BP9000, 1)
    attack(s, "p1", me)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0] === big, "060-e3: BP-5000で0になった2体を破壊し、BP9000は残る")
}

console.log("=== F44-9: セット中のバーストを自分で破棄するとき手札に戻せる（RV001・RV006・RV008）===")
{
    const s = game2("f449a")
    placeBurst(s, "p1", "BS47-RV001")
    s.players.p1.hand = ["BS47-RV006"]
    act(s, "p1", { type: "setBurst", handIndex: 0 } as never)
    answerAll(s, ["手札に戻す"])
    assert(s.players.p1.hand.includes("BS47-RV001"), "F44-9: 上書きセットで破棄するときオープンして手札に戻せる")
    assert(s.players.p1.burst === "BS47-RV006", "F44-9: 新しいバーストがセットされる")
}
{
    const s = game2("f449b")
    placeBurst(s, "p1", "BS47-RV006")
    s.players.p1.hand = ["BS47-RV001"]
    act(s, "p1", { type: "setBurst", handIndex: 0 } as never)
    answerAll(s, ["発動しない"])
    assert(!s.players.p1.hand.includes("BS47-RV006") && s.players.p1.trashCards.includes("BS47-RV006"), "F44-9: 戻さなければトラッシュへ行く")
}
{
    const s = game2("f449c")
    placeBurst(s, "p1", "BS44-RV008")
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 } as never)
    answerAll(s, ["手札に戻す"])
    assert(!s.players.p1.hand.includes("BS44-RV008") && s.players.p1.trashCards.includes("BS44-RV008"), "F44-9: 相手の効果で破棄されたときは戻せない")
}
{
    const s = game2("f449d")
    placeBurst(s, "p1", "BS44-RV008")
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "own", count: 1 } as never)
    answerAll(s, ["手札に戻す"])
    assert(s.players.p1.hand.includes("BS44-RV008"), "F44-9: 自分の効果で破棄するときは戻せる")
}
{
    // 復活 toBurst の押し出し（BSC24-037 Lv2-3 破壊時バーストとしてセット）も「自分でセットするときに破棄」（Q25570）
    const s = game2("f449e")
    const bakishimu = put2(s, "p1", "BSC24-037", 2)
    placeBurst(s, "p1", "BS47-RV001")
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: bakishimu.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
    answerAll(s, ["戻す", "発動する", "セットする"])
    assert(s.players.p1.burst === "BSC24-037", "F44-9: 復活したスピリットがバーストとしてセットされる")
    assert(s.players.p1.hand.includes("BS47-RV001"), "F44-9: 押し出された旧バーストを手札に戻せる")
}
{
    // オープンした自分のバーストを効果文どおり「破棄する」形（BS14-053 召喚時）も含める
    const s = game2("f449f")
    placeBurst(s, "p1", "BS47-RV001")
    s.players.p1.hand = ["BS14-053"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, ["戻す", "発動する"])
    assert(s.players.p1.burst === null, "F44-9: オープンしたバーストはエリアから外れる")
    assert(s.players.p1.hand.includes("BS47-RV001"), "F44-9: 破棄する形ならオープンしたバーストを手札に戻せる")
}

console.log("=== BS47-RV001: バースト 相手召喚時発揮後 BP20000以下+ネクサス破壊／フラッシュ ===")
{
    const s = game2("rv001a")
    const foe = put2(s, "p2", BP9000, 1)
    const nexus = put2(s, "p2", NEXUS2, 1)
    placeBurst(s, "p1", "BS47-RV001")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = ["BS47-065"]
    act(s, "p2", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動する", "発動しない"])
    assert(!s.players.p2.field.spirits.includes(foe), "RV001-e2: BP20000以下の相手スピリットを破壊する")
    assert(!s.players.p2.field.nexuses.includes(nexus), "RV001-e2: 相手ネクサス1つを同時に破壊する")
}
{
    const s = game2("rv001b")
    const foe = put2(s, "p2", BP9000, 1)
    resolveMagic(s, "p1", "BS47-RV001", "flash")
    answerAll(s)
    assert(!s.players.p2.field.spirits.includes(foe), "RV001-e3: フラッシュでBP20000以下を破壊する")
}

console.log("=== BS47-RV006: バースト 同時消滅/破壊のコスト合計ぶんデッキ破棄／フラッシュ 回復+Lv+1 ===")
{
    const s = game2("rv006a")
    const a = put2(s, "p1", COST7, 1)
    const b = put2(s, "p1", COST3, 1)
    placeBurst(s, "p1", "BS47-RV006")
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: a.instanceId }, { pid: "p1", instanceId: b.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
    answerAll(s, ["発動する", "発動しない"])
    assert(s.players.p2.deck.length === 30, `RV006-e2: コスト7+3=10枚破棄（相手デッキ${s.players.p2.deck.length}）`)
}
{
    const s = game2("rv006b")
    const a = put2(s, "p1", COST3, 1)
    placeBurst(s, "p1", "BS47-RV006")
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: a.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
    answerAll(s, ["発動する", "発動しない"])
    assert(s.players.p2.deck.length === 37, `RV006-e2: 1体だけならそのコストぶん（相手デッキ${s.players.p2.deck.length}）`)
}
{
    const s = game2("rv006d")
    const a = put2(s, "p1", COST3, 1)
    const u = put2(s, "p1", ULT7, 1)
    placeBurst(s, "p1", "BS47-RV006")
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: a.instanceId }, { pid: "p1", instanceId: u.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
    answerAll(s, ["発動する", "発動しない"])
    assert(s.players.p2.deck.length === 37, `RV006-e2: 同時に破壊されたアルティメットは合計に入れない（相手デッキ${s.players.p2.deck.length}）`)
}
{
    const s = game2("rv006c")
    const me = put2(s, "p1", VANILLA, 1)
    me.isRested = true
    resolveMagic(s, "p1", "BS47-RV006", "flash")
    answerAll(s)
    assert(!me.isRested, "RV006-e3: フラッシュで回復させる")
}

console.log("=== BS44-RV008: バースト ドロー+コア2個トラッシュ／フラッシュ コスト5以下すべて1個ずつ ===")
{
    const s = game2("rv008a")
    const mine = put2(s, "p1", VANILLA, 1)
    const foe = put2(s, "p2", VANILLA, 3)
    placeBurst(s, "p1", "BS44-RV008")
    const handBefore = s.players.p1.hand.length
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: mine.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
    answerAll(s, ["発動する", "発動しない"])
    assert(s.players.p1.hand.length === handBefore + 1, "RV008-e2: 1枚ドローする")
    assert(foe.cores === 0, `RV008-e2: コア2個をトラッシュへ、thenPayフラッシュでさらに1個（残り${foe.cores}）`)
}
{
    const s = game2("rv008b")
    const low = put2(s, "p2", COST3, 2)
    const high = put2(s, "p2", COST7, 2)
    resolveMagic(s, "p1", "BS44-RV008", "flash")
    answerAll(s)
    assert(low.cores === 1 && high.cores === 2, "RV008-e3: コスト5以下すべてのコア1個ずつをリザーブへ")
}

console.log("すべてのチェックに合格しました 🎉（part2021）")
