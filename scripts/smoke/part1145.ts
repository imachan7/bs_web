// smoke パート1145（BS24 R3：BS24-099・BS24-X01・CP14-X01R。新しく足した部品の節と、処理順が結果を変える節）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
    destroySpirit,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FLAME = "BS24-099" // フレイムブリーズ（赤・マジック・コスト4）
const JUDGE = "BS24-X01" // 断罪の滅龍ジャッジメント・ドラゴニス（赤・コスト10）
const ETERNAL = "CP14-X01R" // 不滅龍エターナル・ドラゴニス（赤・コスト7）
const SIEG = "CP14-X02R" // 魔龍帝アルティメット・ジークフリード（赤・アルティメット・コスト7）
const BURST_DRAW = "BS14-091" // 双光気弾（バースト：相手による自分のスピリット破壊後・2枚ドロー）
const BURNING = "BS21-073" // バーニングフォース（フラッシュ：BP4000以下の相手のスピリット1体を破壊。禁止のない破壊）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const FIELD = "BS24-086" // 燃え尽きた戦場（赤・ネクサス・Lv1コア0）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FLAME).name === "フレイムブリーズ" && getCard(FLAME).type === "magic" && getCard(FLAME).cost === 4, "FLAMEはフレイムブリーズ")
    assert(getCard(JUDGE).name === "断罪の滅龍ジャッジメント・ドラゴニス" && getCard(JUDGE).cost === 10, "JUDGEはジャッジメント・ドラゴニス")
    assert(getCard(ETERNAL).name === "不滅龍エターナル・ドラゴニス" && getCard(ETERNAL).cost === 7, "ETERNALはエターナル・ドラゴニス")
    assert(getCard(SIEG).type === "ultimate" && getCard(SIEG).cost === 7, "SIEGはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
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

function toHand(s: GameState, pid: PlayerId, cardId: string): number {
    s.players[pid].hand.push(cardId)
    return s.players[pid].hand.length - 1
}

console.log("=== 1. 099-1: 相手のスピリットを破壊しても、相手は破壊後バーストを発動できない ===")
{
    const s = game("case1")
    put(s, "p2", VANILLA)
    placeBurst(s, "p2", BURST_DRAW)
    const handBefore = s.players.p2.hand.length
    const idx = toHand(s, "p1", FLAME)
    act(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットは破壊された")
    assert(s.players.p2.trashCards.includes(VANILLA), "破壊されたスピリットはトラッシュへ")
    assert(s.players.p2.hand.length === handBefore, "バーストは発動せず手札は増えない")
    assert(s.players.p2.burst === BURST_DRAW, "バーストはセットされたまま残る")
}
{
    // 対照：禁止のない破壊（BS21-073）なら同じ破壊でバーストが発動する
    const s = game("case1b")
    put(s, "p2", VANILLA)
    placeBurst(s, "p2", BURST_DRAW)
    const handBefore = s.players.p2.hand.length
    const idx = toHand(s, "p1", BURNING)
    act(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(s.players.p2.field.spirits.length === 0, "対照：相手のスピリットは破壊された")
    assert(s.players.p2.hand.length === handBefore + 2, "対照：禁止のない破壊ではバーストが発動して2枚ドロー")
    assert(s.players.p2.burst === null, "対照：バーストカードは消費された")
}

console.log("=== 2. 099-1: 自分のスピリットを破壊しても「相手による」ではないのでバーストは出ない ===")
{
    const s = game("case2")
    put(s, "p1", VANILLA)
    placeBurst(s, "p1", BURST_DRAW)
    const handBefore = s.players.p1.hand.length
    const idx = toHand(s, "p1", FLAME)
    act(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(s.players.p1.field.spirits.length === 0, "自分のスピリットも破壊できる")
    assert(s.players.p1.hand.length === handBefore, "自分の破壊では自分のバーストは発動しない")
    assert(s.players.p1.burst === BURST_DRAW, "バーストはセットされたまま残る")
}

console.log("=== 3. X01-3: Lv3のアタックで追加ターンが確定し、その後破壊されても行われる ===")
{
    const s = game("case3")
    const judge = put(s, "p1", JUDGE, 4)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: judge.instanceId })
    takeLifeAndResolve(s, "p2")
    assert((s.extraTurns ?? []).filter((t) => t.pid === "p1").length === 1, "アタック時効果で追加ターンが積まれた")
    destroySpirit(s, "p1", judge.instanceId, "destroy")
    assert(s.players.p1.field.spirits.length === 0, "ジャッジメント・ドラゴニスは破壊された")
    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p1" && s.phase === "main", "破壊された後でも追加ターンが行われる")
    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p2", "追加ターンの後は相手のターン")
}

console.log("=== 4. X01-3: 同名の2体目でも2回目は発揮できない ===")
{
    const s = game("case4")
    const a = put(s, "p1", JUDGE, 4)
    const b = put(s, "p1", JUDGE, 4)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: a.instanceId })
    takeLifeAndResolve(s, "p2")
    assert((s.extraTurns ?? []).filter((t) => t.pid === "p1").length === 1, "1体目のアタックで追加ターンが積まれた")
    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p1", "追加ターンが始まった")
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: b.instanceId })
    takeLifeAndResolve(s, "p2")
    assert((s.extraTurns ?? []).filter((t) => t.pid === "p1").length === 0, "同名の2体目では2回目は発揮できない")
    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p2", "追加ターンの後は相手のターン")
}

console.log("=== 5. CP14X01R-1: 相手のUトリガーで置かれたらコストを支払わずに召喚される ===")
{
    const s = game("case5")
    putUlt(s, "p1", SIEG, 1)
    s.players.p2.deck.unshift(ETERNAL)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: s.players.p1.field.ultimates[0]!.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === ETERNAL), "置かれたエターナル・ドラゴニスは無償で召喚された")
    assert(!s.players.p2.trashCards.includes(ETERNAL), "トラッシュには残っていない")
}

console.log("=== 6. CP14X01R-1: 自分の効果でデッキから置かれても召喚されない ===")
{
    const s = game("case6")
    s.players.p2.deck.unshift(ETERNAL)
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(s.players.p2.trashCards.includes(ETERNAL), "自分の効果でトラッシュに置かれた")
    assert(s.players.p2.field.spirits.length === 0, "自分の効果では召喚されない")
}

console.log("=== 7. CP14X01R-2: 相手のアルティメットがいる間、アタック時に赤シンボルが1つ追加される ===")
{
    const s = game("case7")
    const eternal = put(s, "p1", ETERNAL, 4)
    putUlt(s, "p2", SIEG, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: eternal.instanceId })
    takeLifeAndResolve(s, "p2")
    assert((eternal.timedSymbolsAdded ?? []).filter((c) => c === "red").length === 1, "赤のシンボルが1つ追加された")
}

console.log("=== 8. CP14X01R-2: どちらにもアルティメットがいなければ追加されない ===")
{
    const s = game("case8")
    const eternal = put(s, "p1", ETERNAL, 4)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: eternal.instanceId })
    takeLifeAndResolve(s, "p2")
    assert((eternal.timedSymbolsAdded ?? []).length === 0, "アルティメットがいなければシンボルは追加されない")
}

console.log("=== 9. BS24-086-e1: 自分のアルティメットが召喚されたら1枚ドロー、2体目では引かない ===")
{
    const s = game("case9")
    s.players.p1.reserve = 20
    const nexus = createInstance(FIELD, s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    put(s, "p1", VANILLA) // CP14-X02R の召喚条件（自分の赤スピリット1体以上）
    refreshLevelAsOverrides(s)
    const before1 = s.players.p1.hand.length
    const idx1 = toHand(s, "p1", SIEG)
    act(s, "p1", { type: "summon", handIndex: idx1 })
    assert(s.players.p1.field.ultimates.length === 1, "アルティメットが召喚された")
    assert(s.players.p1.hand.length === before1 + 1, "1体目の召喚で1枚ドローした")
    const before2 = s.players.p1.hand.length
    const idx2 = toHand(s, "p1", SIEG)
    act(s, "p1", { type: "summon", handIndex: idx2 })
    assert(s.players.p1.field.ultimates.length === 2, "2体目のアルティメットも召喚された")
    assert(s.players.p1.hand.length === before2, "ターンに1回なので2体目では引かない")
}

function endTurnOf(s: GameState, pid: PlayerId): void {
    const error = act(s, pid, { type: "endTurn" })
    assert(error === null, `ターン終了は成功する（${error}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1145）")
