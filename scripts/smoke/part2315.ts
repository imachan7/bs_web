// smoke パート2315（超煌臨編の残り：BS50-026。docs/design/REST_PARTS_gw5.md の F50-2 残り）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart, viewFor } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const DRAGON = "BS50-026" // 破壊魔龍ムカリンガ
const VANILLA = "BS01-002" // ロクケラトプス
const MUSIC = "BS36-042" // 美食の妖精サンデー（楽族）
const MAGIC = "SD06-013" // 双翼乱舞

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DRAGON).name === "破壊魔龍ムカリンガ", "対象カード")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function answer(s: GameState, choose: "yes" | "no" | string): boolean {
    const pc = s.pendingChoice
    if (!pc) return false
    const err = handleAction(s, pc.pid, choose === "no" ? { type: "resolveChoice" }
        : pc.kind === "option" ? { type: "resolveChoice", option: choose === "yes" ? pc.options![0]! : choose }
        : pc.kind === "card" ? { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }
        : { type: "resolveChoice", instanceId: choose === "yes" ? pc.candidates[0]! : choose })
    if (err !== null) console.log("❌ 回答が拒否された:", err, pc.prompt)
    return err === null
}
function answerAll(s: GameState): string[] {
    const prompts: string[] = []
    while (s.pendingChoice && prompts.length < 12) {
        prompts.push(s.pendingChoice.prompt)
        if (!answer(s, "yes")) break
    }
    return prompts
}
const onField = (s: GameState, pid: PlayerId, id: string) => s.players[pid].field.spirits.find((x) => x.instanceId === id)

console.log("=== 026-1: 裏向きの手元が相手の効果で破棄されるとき ===")
const discardOpp: EffectAction = { type: "discard", from: "tegamoto", side: "opponent", count: 1 }
for (const take of ["yes", "no"] as const) {
    const s = game(`2309-026-1-${take}`)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.tegamotoFaceDown = [DRAGON]
    resolveAction(s, "p2", opp, discardOpp)
    assert(s.pendingChoice?.pid === "p1" && !s.players.p1.trashCards.includes(DRAGON), "トラッシュに置く前に持ち主へ聞く")
    assert(!JSON.stringify(viewFor(s, { kind: "player", pid: "p2" }).pendingChoice ?? null).includes(DRAGON), "相手の画面に裏向きのカードが見えない")
    answer(s, take)
    answerAll(s)
    assert(s.players.p1.tegamotoFaceDown.length === 0, "裏向きの手元からは無くなる")
    if (take === "yes") assert(s.players.p1.field.spirits.some((x) => x.cardId === DRAGON) && !s.players.p1.trashCards.includes(DRAGON), "召喚できる")
    else assert(s.players.p1.trashCards.filter((x) => x === DRAGON).length === 1 && s.players.p1.field.spirits.length === 0, "断れば元どおり破棄される")
}
{
    // 2枚同時（すべて破棄）。1枚目を召喚し、2枚目は断る
    const s = game("2309-026-1-two")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.tegamotoFaceDown = [DRAGON, DRAGON]
    resolveAction(s, "p2", opp, { ...discardOpp, count: "all" })
    let asked = 0
    while (s.pendingChoice && asked < 12) {
        const p = s.pendingChoice.prompt
        // 1枚目は召喚し、2枚目の召喚の確認だけ断る（置くコア数などはそのまま答える）
        answer(s, p.includes("召喚しますか") && asked++ > 0 ? "no" : "yes")
    }
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.trashCards.filter((x) => x === DRAGON).length === 1 && s.players.p1.tegamotoFaceDown.length === 0, "2枚は1枚ずつ聞く")
}
{
    // 1枚ずつ数えて破棄する途中：確認が次の選択に上書きされず、同じカードを2回選ばない
    const s = game("2309-026-1-count")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [VANILLA, VANILLA]
    s.players.p1.tegamotoFaceDown = [DRAGON]
    resolveAction(s, "p2", opp, { ...discardOpp, count: 2 })
    answer(s, "裏向きのカード")
    assert(s.pendingChoice?.pid === "p1", "召喚の確認が先に出る")
    answer(s, "no")
    assert(s.pendingChoice?.pid === "p2", "続けて残り1枚を相手が選ぶ")
    answerAll(s)
    assert(s.players.p1.trashCards.length === 2 && s.players.p1.tegamoto.length === 1, "合計2枚だけ破棄される")
}
{
    const own = game("2309-026-1-own")
    const me = put(own, "p1", VANILLA, 1)
    own.players.p1.tegamotoFaceDown = [DRAGON]
    resolveAction(own, "p1", me, { type: "discard", from: "tegamoto", side: "own", count: "all" })
    assert(!own.pendingChoice && own.players.p1.trashCards.includes(DRAGON), "自分の効果では聞かない")
    const up = game("2309-026-1-faceup")
    const opp = put(up, "p2", VANILLA, 1)
    up.players.p1.tegamoto = [DRAGON]
    resolveAction(up, "p2", opp, discardOpp)
    assert(!up.pendingChoice && up.players.p1.trashCards.includes(DRAGON), "表向きの手元では聞かない")
    const ex = game("2309-026-1-exclude")
    const opp2 = put(ex, "p2", VANILLA, 1)
    ex.players.p1.tegamotoFaceDown = [DRAGON]
    resolveAction(ex, "p2", opp2, { type: "moveCards", from: "tegamotoFaceDown", dest: "excluded", side: "opponent", count: 1 })
    answerAll(ex)
    assert(ex.players.p1.excludedCards.includes(DRAGON) && ex.players.p1.field.spirits.length === 0, "除外では召喚できない")
}

for (const take of ["yes", "no"] as const) {
    // 召喚しても断っても「破棄した」に数え、続きの「そうしたとき」が働く
    const ECLIPSE = "BS43-RV007" // 透明人間エクリア
    const s = game(`2309-count-${take}`)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p1.tegamotoFaceDown = [DRAGON]
    put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [ECLIPSE]
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "エクリアを召喚する")
    while (s.pendingChoice) answer(s, s.pendingChoice.pid === "p1" ? take : "yes")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === DRAGON) === (take === "yes"), "召喚の可否どおりに進む")
    assert(s.players.p1.trashCards.filter((x) => x === VANILLA || x === DRAGON).length === (take === "yes" ? 1 : 2), `${take}: 破棄した後の「1体を破壊する」が働く (${s.players.p1.trashCards.join(",")})`)
}
{
    // 裏向きを含めて全部破棄したと数える（BS49-064 大砲の神海賊スジーパー）
    const SUJIPER = "BS49-064"
    const s = game("2309-all")
    s.players.p1.tegamotoFaceDown = [DRAGON]
    s.players.p1.hand = [VANILLA, VANILLA]
    const src = put(s, "p2", SUJIPER, 1)
    resolveAction(s, "p2", src, { type: "sequence", actions: [
        { type: "discard", from: "handAndTegamoto", side: "opponent", count: "all" },
        { type: "if", cond: { lastAllTargetedDiscarded: true }, then: { type: "draw", side: "own", count: 1 } },
    ] })
    while (s.pendingChoice) answer(s, "no")
    assert(s.players.p1.trashCards.length === 3 && s.players.p2.hand.length === 1, `断って破棄した分も「すべて破棄した」に入る (${s.players.p1.trashCards.length}・${s.players.p2.hand.length})`)
}

console.log("=== 026-1: 裏向きの手元が相手の効果でデッキに戻るとき（BS43-X04） ===")
for (const take of ["yes", "no"] as const) {
    const s = game(`deck-${take}`)
    const p = s.players.p1
    const keep = put(s, "p1", VANILLA, 1)
    const leave = put(s, "p1", VANILLA, 1)
    p.tegamotoFaceDown = [VANILLA, DRAGON]
    const rest: EffectAction = { type: "keepAndReturnRest", side: "opponent", keep: 2, zones: ["hand", "tegamoto", "field"], to: "deckBottom" }
    resolveAction(s, "p2", null, rest, undefined, ["white"], "spirit")
    assert(answer(s, keep.instanceId), "残す1枚目：スピリット")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "tegamotoFaceDown:0" }) === null, "残す2枚目：裏向きの手元")
    assert(s.pendingChoice?.pid === "p1" && p.tegamotoFaceDown.includes(DRAGON), `${take}：戻る前に持ち主へ聞く (${s.pendingChoice?.prompt})`)
    answer(s, take)
    for (let n = 0; s.pendingChoice && n < 12; n++) {
        const pc = s.pendingChoice
        if (pc.orderPick) assert(handleAction(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys }) === null, "戻す順番")
        else if (pc.optional) answer(s, "no")
        else answer(s, "yes")
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    assert(p.field.spirits.some((x) => x.cardId === DRAGON) === (take === "yes"), `${take}：召喚したスピリットは場に残る`)
    assert(p.deck.slice(-2).includes(DRAGON) === (take === "no"), `${take}：断ればデッキの下に戻る`)
    assert(onField(s, "p1", keep.instanceId) !== undefined && onField(s, "p1", leave.instanceId) === undefined, "指定した1体は残り、指定外は戻る")
    assert(p.tegamotoFaceDown.join() === VANILLA, `残すと指定した裏向きの手元は残る (${p.tegamotoFaceDown.join()})`)
    assert(p.deck.length === (take === "yes" ? 41 : 42), `デッキの枚数 (${p.deck.length})`)
}
{
    // 実際のバースト（フェンリグ）で：召喚時効果は、戻す処理が終わってから解決する
    const s = game("deck-burst")
    const p = s.players.p1
    s.players.p2.burst = "BS43-X04"
    s.players.p2.burstSet = true
    const keep = put(s, "p1", VANILLA, 1)
    p.hand = ["SD01-030", ...Array.from({ length: 6 }, () => VANILLA)]
    p.tegamotoFaceDown = [DRAGON]
    resolveAction(s, "p1", null, { type: "draw", count: 2 }, undefined, ["purple"], "magic")
    const prompts: string[] = []
    let handAtSummonEffect = -1
    for (let n = 0; s.pendingChoice && n < 30; n++) {
        const pc = s.pendingChoice
        prompts.push(`${pc.pid}:${pc.prompt}`)
        if (pc.prompt.includes("除外")) handAtSummonEffect = Math.max(handAtSummonEffect, p.hand.length)
        if (pc.orderPick) handleAction(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        else if (pc.prompt.includes("残すカード") && pc.candidates.includes(keep.instanceId) && !(pc.selectedIds ?? []).includes(keep.instanceId)) answer(s, keep.instanceId)
        else if (pc.prompt.includes("残すカード")) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options!.find((o) => o.startsWith("hand:") && !(pc.keepZonePick?.selectedHandIndices ?? []).includes(Number(o.slice(5))))! })
        else answer(s, "yes")
    }
    assert(p.field.spirits.some((x) => x.cardId === DRAGON), "バーストの解決中に召喚できる")
    assert(handAtSummonEffect === 3, `召喚時効果の時点で、指定外の手札はもう戻っている（${handAtSummonEffect}枚）`)
}
{
    const s = game("deck-auto", false)
    const p = s.players.p1
    p.tegamotoFaceDown = [DRAGON]
    const a = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p2", null, { type: "keepAndReturnRest", side: "opponent", keep: 1, zones: ["tegamoto", "field"], to: "deckBottom" }, undefined, ["white"], "spirit")
    assert(p.field.spirits.some((x) => x.cardId === DRAGON) && onField(s, "p1", a.instanceId) !== undefined, "自動のときも召喚される")
}

console.log("=== 026-2: 召喚時に2枚除外して3枚置く ===")
{
    const s = game("2309-026-2")
    s.players.p1.hand = [DRAGON, MUSIC]
    s.players.p1.tegamotoFaceDown = [MAGIC]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    answerAll(s)
    assert(s.players.p1.excludedCards.includes(MUSIC) && s.players.p1.excludedCards.includes(MAGIC) && s.players.p1.tegamotoFaceDown.length === 3 && s.players.p1.deck.length === 37, "手札と裏向きの手元を1枚ずつ除外して3枚置く")
}
{
    const s = game("2309-026-2-one")
    s.players.p1.hand = [DRAGON, MUSIC]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    const prompts = answerAll(s)
    assert(prompts.length === 0 && s.players.p1.hand.includes(MUSIC) && s.players.p1.tegamotoFaceDown.length === 0, `合わせて1枚なら払えない (${prompts.join("|")})`)
}
{
    // 1枚除外した後はやめられない
    const s = game("2309-026-2-stop")
    s.players.p1.hand = [DRAGON, MUSIC, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    while (s.pendingChoice && s.players.p1.excludedCards.length === 0) answer(s, "yes")
    assert(s.pendingChoice !== null && handleAction(s, "p1", { type: "resolveChoice" }) !== null, "2枚目の除外はやめられない")
    answerAll(s)
    assert(s.players.p1.excludedCards.length === 2 && s.players.p1.tegamotoFaceDown.length === 3, "2枚除外して3枚置く")
}

console.log("=== 026-3: アタック時 ===")
function attack(seed: string, faceDown: string[], oppCores: number) {
    const s = game(seed)
    const me = put(s, "p1", DRAGON, 2)
    const opp = put(s, "p2", VANILLA, oppCores)
    s.players.p1.tegamotoFaceDown = faceDown
    s.phase = "attack"
    const err = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(err === null, `アタックできる (${err})`)
    return { s, opp }
}
{
    const a = attack("2309-026-3-yes", [MUSIC], 2)
    answerAll(a.s)
    assert(a.s.players.p1.hand.includes(MUSIC) && !onField(a.s, "p2", a.opp.instanceId), "戻して破壊する")
    const b = attack("2309-026-3-no", [MUSIC], 2)
    answer(b.s, "no")
    assert(b.s.players.p1.tegamotoFaceDown.length === 1 && onField(b.s, "p2", b.opp.instanceId) !== undefined, "断れば戻さず破壊しない")
    const c = attack("2309-026-3-none", [], 2)
    assert(onField(c.s, "p2", c.opp.instanceId) !== undefined, "裏向きが無ければ破壊しない")
    const d = attack("2309-026-3-three", [MUSIC], 3)
    answerAll(d.s)
    assert(d.s.players.p1.hand.includes(MUSIC) && onField(d.s, "p2", d.opp.instanceId) !== undefined, "コア3個は破壊できない")
}

console.log("すべてのチェックに合格しました 🎉（part2315）")
