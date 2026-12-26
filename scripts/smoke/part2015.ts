// smoke パート2015（#2124：「ドローし、〜する」の順と「相手のブレイヴ1つを破壊」の対象）
// 「Aし、Bする」は同時解決で対象を先に全部決める（CONFIRMED_RULES）。
// 対象を選ぶ処理が draw より後にあると、引いたカードを見て対象を選べてしまう。
// 対話（interactiveTargets）で、対象選択の時点でまだドローしていないことを見る
import { assert, autoPickTarget, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameAction, GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-100" // ルビーの太陽（ネクサス）

function makeState(): GameState {
    const s = createGame("smoke2015", { p1: "p1", p2: "p2" }, { p1: {}, p2: {} })
    s.interactiveTargets = true
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = ["BS23-056", "BS23-056", VANILLA]
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 相手側に対象候補を一通り置く（候補が1つだと自動で決まって選択が出ないので、どれも2つ以上）
function putTargets(s: GameState): void {
    for (let i = 0; i < 2; i++) {
        const rested = put(s, "p2", VANILLA, 2)
        rested.isRested = true
        put(s, "p2", VANILLA, 2)
        const host = put(s, "p2", VANILLA, 2)
        const brave = createInstance("SD03-010", s.turn, 0)
        brave.braveCombined = true
        s.players.p2.field.combinedBraves.push(brave)
        host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
        s.players.p2.field.nexuses.push(createInstance(NEXUS, s.turn, 0))
    }
    refreshLevelAsOverrides(s)
}

// 立っている選択に候補の先頭で答え続け、選択が出た時点の手札枚数を並べて返す
function drain(s: GameState): number[] {
    const handAtChoice: number[] = []
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        handAtChoice.push(s.players.p1.hand.length)
        const pending = s.pendingChoice
        const response: GameAction = { type: "resolveChoice" }
        if (pending.kind === "target") {
            const first = autoPickTarget(pending)
            if (first !== undefined) response.instanceId = first
        } else if (pending.kind === "option") {
            const first = pending.options?.[0]
            if (first !== undefined) response.option = first
        } else {
            const first = pending.cardIndices?.[0]
            if (first !== undefined) response.cardIndex = first
        }
        const err = handleAction(s, pending.pid, response)
        assert(err === null, `選択への応答が通る (err=${err})`)
    }
    assert(s.pendingChoice === null, "選択待ちが解消された")
    return handAtChoice
}

function entryAction(cardId: string, entryId: string): never {
    const entry = getCard(cardId).effects.find((e) => e.id === entryId) as { action: never } | undefined
    assert(entry !== undefined, `${entryId} がある`)
    return entry!.action
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLA はロクケラトプス")
    assert(getCard("BS23-056").name === "炎月剣スカーレット・ムーン", "BS23-056 は炎月剣スカーレット・ムーン")
    assert(getCard("BS39-049").name === "赤魔神" && getCard("BSC31-X03").name === "［学園制服］ディアナ・フルール", "合体している相手のブレイヴの2枚")
    assert(getCard("BS41-086").name === "ブレイヴサクリファイス", "BS41-086 はブレイヴサクリファイス")
}

// 対象選択 → ドローの順になっているはずのエントリ（引く枚数つき）
const CASES: [string, string, number, number?][] = [
    ["SD03-010", "SD03-010-e1", 1],
    ["P13-17", "P13-17-e1", 1],
    ["SD42-008", "SD42-008-e2", 1],
    ["BS16-074", "BS16-074-e1", 1],
    ["BS23-055", "BS23-055-e2", 1, 2],
    ["BSC31-049", "BSC31-049-e3", 1],
    ["BS19-067", "BS19-067-e1", 1],
    ["BS41-003", "BS41-003-e1", 1],
    ["CB04-007", "CB04-007-e2", 1],
    ["BS12-039", "BS12-039-e1", 1, 2],
    ["BS12-050", "BS12-050-e1", 1],
    ["BS18-075", "BS18-075-e1", 1],
    ["BS26-034", "BS26-034-e1", 1],
    ["CB02-060", "CB02-060-e5", 2],
    ["P030", "P030-e1", 1],
    ["SD25-004", "SD25-004-e4", 1],
]

for (const [cardId, entryId, draws, finalHand] of CASES) {
    console.log(`=== ${entryId}（${getCard(cardId).name}）：対象を選ぶ時点でまだドローしていない ===`)
    const s = makeState()
    const self = put(s, "p1", cardId, 3)
    put(s, "p1", VANILLA, 3)
    putTargets(s)
    resolveAction(s, "p1", self, entryAction(cardId, entryId), undefined, getCard(cardId).colors, getCard(cardId).type)
    assert(s.pendingChoice !== null, `${entryId} 対象選択が出る`)
    const handAtChoice = drain(s)
    assert(handAtChoice[0] === 0, `${entryId} 最初の対象選択の時点で手札0枚（ドロー前）(手札=${handAtChoice[0]})`)
    assert(s.players.p1.hand.length === (finalHand ?? draws), `${entryId} 対象を決めたあとに${draws}枚ドローする (手札=${s.players.p1.hand.length})`)
}

console.log("=== BSC30-004-e2/e3（魔界刃鬼アゴン）：「さらに」も同時なので、1枚も引かないうちに破壊対象を決める ===")
for (const entryId of ["BSC30-004-e2", "BSC30-004-e3"]) {
    const s = makeState()
    const self = put(s, "p1", "BSC30-004", 3)
    self.kourinOrigins = [VANILLA]
    putTargets(s)
    resolveAction(s, "p1", self, entryAction("BSC30-004", entryId), undefined, getCard("BSC30-004").colors, "spirit")
    assert(s.pendingChoice !== null, `${entryId} 破壊対象の選択が出る`)
    const handAtChoice = drain(s)
    assert(handAtChoice[0] === 0, `${entryId} 破壊対象を選ぶ時点で手札0枚 (手札=${handAtChoice[0]})`)
    assert(s.players.p1.hand.length === 2, `${entryId} 合計2枚ドローする (手札=${s.players.p1.hand.length})`)
}

console.log("=== CB01-058・SD36-006：「ドローする。さらに、[ソウルコア]を使用していたら〜」は、対象を決めたあと2枚ドロー ===")
for (const cardId of ["CB01-058", "SD36-006"]) {
    const maou = cardId === "CB01-058" ? ["CB01-003", "CB01-006"] : []
    for (const soul of [true, false]) {
        const s = makeState()
        put(s, "p2", VANILLA)
        put(s, "p2", VANILLA)
        s.players.p1.trashCards = [...maou]
        resolveAction(s, "p1", null, entryAction(cardId, `${cardId}-e1`), undefined, getCard(cardId).colors, "magic", undefined, undefined, cardId, undefined, undefined, undefined, undefined, soul)
        const handAtChoice = drain(s)
        assert(soul ? handAtChoice[0] === 0 : handAtChoice.length === 0, `${cardId} ソウルコア${soul}：対象を選ぶ時点で手札0枚（不使用なら選択は出ない）(手札=${handAtChoice.join(",")})`)
        const back = soul && cardId === "CB01-058" ? 1 : 0
        assert(s.players.p1.hand.length === 2 + back, `${cardId} ソウルコア${soul}：2枚ドロー${back ? "＋1枚回収" : ""} (手札=${s.players.p1.hand.length})`)
    }
}

console.log("=== BSC31-018-e1（［水晶の歌姫］アメディス・ソーニャック）：コアを置く対象を決めたあと2枚ドロー ===")
{
    const s = makeState()
    const self = put(s, "p1", "BSC31-018", 3)
    s.players.p1.hand = ["BSC31-043"]
    putTargets(s)
    resolveAction(s, "p1", self, entryAction("BSC31-018", "BSC31-018-e1"), undefined, getCard("BSC31-018").colors, "spirit")
    const handAtChoice = drain(s)
    // 手札の召喚→コアを置く対象の選択、の間ドローしていない（手札は召喚で0枚のまま）
    assert(handAtChoice.includes(0), `コアを置く対象を選ぶ時点で手札0枚（ドロー前）(手札の推移=${handAtChoice.join(",")})`)
    assert(s.players.p1.hand.length === 2, `最後に2枚ドローする (手札=${s.players.p1.hand.length})`)
}

console.log("=== 「合体している相手のブレイヴ」はスピリット状態のブレイヴを選べない（BS39-049・BSC31-X03） ===")
for (const [cardId, entryId] of [["BS39-049", "BS39-049-e1"], ["BSC31-X03", "BSC31-X03-e2"]] as const) {
    const s = makeState()
    const self = put(s, "p1", cardId, 3)
    const spiritStateBrave = put(s, "p2", "SD03-010", 1)
        const hostList: ReturnType<typeof createInstance>[] = []
    for (let i = 0; i < 2; i++) {
        const host = put(s, "p2", VANILLA, 2)
        const combined = createInstance("P13-17", s.turn, 0)
        combined.braveCombined = true
        s.players.p2.field.combinedBraves.push(combined)
        host.braveRefs = [{ slot: "single", instanceId: combined.instanceId }]
        hostList.push(host)
    }
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", self, entryAction(cardId, entryId), undefined, getCard(cardId).colors, getCard(cardId).type)
    assert(s.pendingChoice !== null, `${entryId} 破壊対象の選択が出る`)
    const candidates = s.pendingChoice?.candidates ?? []
    assert(candidates.includes(hostList[0]!.instanceId), `${entryId} 合体中のブレイヴのホストは候補に入る`)
    assert(!candidates.includes(spiritStateBrave.instanceId), `${entryId} スピリット状態のブレイヴは候補に入らない`)
    drain(s)
}

console.log("=== 「相手のブレイヴ1つを破壊」はスピリット状態のブレイヴも選べる（BS41-086） ===")
{
    const s = makeState()
    const spiritStateBrave = put(s, "p2", "SD03-010", 1)
    put(s, "p2", "P13-17", 1)
    resolveAction(s, "p1", null, entryAction("BS41-086", "BS41-086-e1"), undefined, getCard("BS41-086").colors, "magic")
    assert(s.pendingChoice !== null, "BS41-086-e1 破壊対象の選択が出る")
    assert((s.pendingChoice?.candidates ?? []).includes(spiritStateBrave.instanceId), "スピリット状態のブレイヴが候補に入る")
    drain(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === spiritStateBrave.instanceId), "スピリット状態のブレイヴが破壊された")
    assert(s.players.p1.hand.length === 1, "破壊できたので1枚ドローする")
}

console.log("すべてのチェックに合格しました 🎉（part2015）")
