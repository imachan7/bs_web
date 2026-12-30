// smoke パート2322（BS51-X09 創界神ディオニュソス・BS51-078 冥府神剣ディオス＝フリューゲル。設計：docs/design/REST_PARTS_gw11.md）
import { assert, createGame, getCard, handleAction, putOnField, resolveAction, runTurnStart, refreshLevelAsOverrides, viewFor } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { currentLevel, summonMinCores } from "../../server/src/logic/GameState"
import { summonMinCores as sharedSummonMinCores } from "../../shared/rules/summonLevelCost"
import { handGainDenial } from "../../shared/rules/handGate"
import { grantedSymbolColorsOf } from "../../shared/rules/symbols"

const DIO = "BS51-X09" // 創界神ディオニュソス
const BLADE = "BS51-078" // 冥府神剣ディオス＝フリューゲル
const MEIFU = "BS51-023" // 冥府烏人セギュール（コスト4・Lv1/2/3）
const ORPH = "CB06-039" // アークオルフェノク
const NEZARD = "BS15-X02" // 虚皇帝ネザード・バァラル（相手のLvコスト+1）
const SNAKE = "BS44-088" // スネークビジョン
const VANILLA = "BS01-002" // ロクケラトプス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DIO).name === "創界神ディオニュソス" && getCard(BLADE).name === "冥府神剣ディオス＝フリューゲル", "X09・078")
    assert(getCard(MEIFU).name.includes("冥府") && getCard(MEIFU).levels[0]!.cores === 1 && getCard(MEIFU).cost >= 4, "冥府スピリット")
    assert(getCard(NEZARD).name === "虚皇帝ネザード・バァラル" && getCard(ORPH).name === "アークオルフェノク", "ネザード・アークオルフェノク")
    assert(getCard(SNAKE).name === "スネークビジョン" && !getCard(SNAKE).name.includes("冥府"), "スネークビジョン")
}

function game(seed: string, turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = "attack"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].life = 5
        s.players[pid].reserve = 10
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = putOnField(s, pid, cardId, cores)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean => s.players[pid].field.spirits.some((x) => x.instanceId === inst.instanceId)
const toSummon = (s: GameState, cardId = MEIFU): [number, number] => [summonMinCores(s, "p1", getCard(cardId)), sharedSummonMinCores(viewFor(s, { kind: "player", pid: "p1" }), "p1", getCard(cardId))]

function passFlash(s: GameState): void {
    while (s.isFlashTiming && !s.pendingChoice) assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "パス")
}

function answerAll(s: GameState): void {
    for (let i = 0; s.pendingChoice && i < 10; i++) {
        const pc = s.pendingChoice
        const act = pc.options !== undefined ? { option: pc.options[0]! } : { instanceId: pc.candidates[0]! }
        const err = handleAction(s, pc.pid, { type: "resolveChoice", ...act })
        assert(err === null, `選択に答える: ${pc.prompt} ${err ?? ""}`)
        if (err) break
    }
}

console.log("=== 1. 神域（Q23046・Q23047）：冥府はコア0個で残り、召喚にコアが要らない ===")
{
    const s = game("zero")
    const dio = put(s, "p1", DIO, 0)
    assert(grantedSymbolColorsOf(dio).includes("purple"), "Lv1：シンボルは紫")
    const spirit = put(s, "p1", MEIFU, 0)
    assert(onField(s, "p1", spirit), "コア0個で残る")
    assert(toSummon(s).join() === "0,0", `召喚に置くコアは0（サーバー・画面）${toSummon(s)}`)
    s.phase = "main"
    s.players.p1.hand = [MEIFU]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 0 }) === null, "コア0個で召喚できる")
    answerAll(s)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === MEIFU).length === 2, "場に出る")
}

console.log("=== 2. Q23048：Lvコスト+1が後なら1、神域が後なら0（場・召喚するカード・画面） ===")
{
    const later = game("order-later")
    put(later, "p1", DIO, 0)
    const a = put(later, "p1", MEIFU, 1)
    put(later, "p2", NEZARD, 1)
    assert(currentLevel(a).level === 1 && onField(later, "p1", a), "コア1個は残る")
    assert(toSummon(later).join() === "1,1", `後から出た+1で1 ${toSummon(later)}`)
    const b = put(later, "p1", MEIFU, 0)
    handleAction(later, "p1", { type: "pass" })
    refreshLevelAsOverrides(later)
    assert(currentLevel(b).level === 0, "コア0個は Lv に届かない")

    const first = game("order-first")
    put(first, "p2", NEZARD, 1)
    put(first, "p1", DIO, 0)
    const c = put(first, "p1", MEIFU, 0)
    assert(onField(first, "p1", c) && currentLevel(c).level === 1, "神域が後なら0のまま")
    assert(toSummon(first).join() === "0,0", `召喚も0 ${toSummon(first)}`)

    // CB06-039（Lv1コストを0にする）も同じ並び
    const orph = game("order-orph")
    put(orph, "p1", ORPH, 3)
    const name = "BS01-002"
    assert(!getCard(name).name.includes("オルフェノク"), "前提")
    const o = getCard(ORPH).effects.find((e) => e.id === "CB06-039-e3")
    assert(o !== undefined, "CB06-039-e3")
    put(orph, "p2", NEZARD, 1)
    const other = "CB06-030" // ウルフオルフェノク
    assert(toSummon(orph, other).join() === "1,1", `CB06-039より後の+1は足される ${toSummon(orph, other)}`)
}

console.log("=== 3. 神域が消えるとコア0個は消滅（Q23049・Q23050） ===")
{
    const s = game("gone")
    put(s, "p1", DIO, 0)
    const a = put(s, "p1", MEIFU, 0)
    s.players.p1.field.grandwalkers = []
    resolveAction(s, "p1", null, { type: "draw", count: 1 })
    assert(!onField(s, "p1", a), "神域が無くなれば消滅する")

    const few = game("skill-few")
    const dio = put(few, "p1", DIO, 5)
    put(few, "p2", VANILLA).isRested = true
    const atk = put(few, "p1", VANILLA)
    assert(handleAction(few, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(few, "p2", { type: "pass" }) === null, "防御側パス")
    assert(!!handleAction(few, "p1", { type: "activateAbility", instanceId: dio.instanceId, effectId: "BS51-X09-e4" }) && dio.cores === 5, "コア5個では神技を使えない")
}

console.log("=== 4. 神域（Q23051）：冥府以外はトラッシュから手札に戻せない ===")
{
    const s = game("trash")
    put(s, "p1", DIO, 0)
    const q = { pid: "p1" as PlayerId, from: "trash" as const, cause: "effect" as const }
    assert(handGainDenial(viewFor(s, { kind: "player", pid: "p1" }), { ...q, cardId: SNAKE }) !== null, "スネークビジョンは戻せない")
    assert(handGainDenial(viewFor(s, { kind: "player", pid: "p1" }), { ...q, cardId: MEIFU }) === null, "冥府は戻せる")
    s.players.p1.trashCards = [SNAKE, MEIFU]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 2, pick: {} })
    answerAll(s)
    assert(s.players.p1.hand.includes(MEIFU) && !s.players.p1.hand.includes(SNAKE) && s.players.p1.trashCards.includes(SNAKE), "効果でも冥府だけ戻る")
}

// p1 のアタックを p2 の blocker がブロックし、フラッシュで神技を使う
function skill(seed: string, targetBlocker: boolean, blockerGone = false): { s: GameState; blocker: CardInstance; other: CardInstance; dio: CardInstance } {
    const s = game(seed)
    const dio = put(s, "p1", DIO, 6)
    const atk = put(s, "p1", VANILLA)
    const blocker = put(s, "p2", VANILLA)
    const other = put(s, "p2", VANILLA)
    other.isRested = true
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側パス")
    if (blockerGone) s.players.p2.field.spirits = s.players.p2.field.spirits.filter((x) => x !== blocker)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: dio.instanceId, effectId: "BS51-X09-e4" })
    assert(err === null, `神技 ${err ?? ""}`)
    for (let i = 0; s.pendingChoice && i < 5; i++) {
        const want = targetBlocker ? blocker.instanceId : other.instanceId
        const pc = s.pendingChoice
        const act = pc.candidates.includes(want) ? { instanceId: want } : { option: pc.options![0]! }
        assert(handleAction(s, pc.pid, { type: "resolveChoice", ...act }) === null, pc.prompt)
    }
    passFlash(s)
    answerAll(s)
    return { s, blocker, other, dio }
}

console.log("=== 5. 神技：ブロッカーを破壊するとライフに通る。ほかを破壊したら通常どおり ===")
{
    const hit = skill("skill-hit", true)
    assert(hit.dio.cores === 0 && !onField(hit.s, "p2", hit.blocker), "コア6個を払ってブロッカーを破壊")
    assert(hit.s.players.p2.life === 4, `ブロックされなかった扱い ${hit.s.players.p2.life}`)
    const miss = skill("skill-miss", false)
    assert(!onField(miss.s, "p2", miss.other), "ブロックしていない疲労スピリットを破壊")
    assert(miss.s.players.p2.life === 5, "ライフは減らない")
    const gone = skill("skill-gone", false, true)
    assert(gone.s.players.p2.life === 5, "先にブロッカーが離れていて、ほかを破壊してもライフは減らない")
}

console.log("=== 6. 078 神域：神域でコア0個の冥府を最高Lvにする（合体先のコア3個以上） ===")
{
    const s = game("blade")
    const dio = put(s, "p1", DIO, 3)
    const a = put(s, "p1", MEIFU, 0)
    const b = put(s, "p1", MEIFU, 1)
    s.phase = "main"
    s.players.p1.hand = [BLADE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 0, braveTargetInstanceId: dio.instanceId }) === null, "創界神に合体")
    answerAll(s)
    refreshLevelAsOverrides(s)
    assert(dio.cores >= 3, "前提：コア3個以上")
    assert(currentLevel(a).level === 3, `コア0個は最高Lv ${currentLevel(a).level}`)
    assert(currentLevel(b).level === 1, "コアがあるスピリットは対象外")
    dio.cores = 2
    refreshLevelAsOverrides(s)
    assert(currentLevel(a).level === 1, "コア2個では最高Lvにならない")
}

console.log("=== 6b. 078：神域でない効果でコア0個になっているスピリットは対象外 ===")
{
    const s = game("blade-orph")
    const dio = put(s, "p1", DIO, 3)
    dio.cores = 3
    const orph = put(s, "p1", ORPH, 3)
    const other = put(s, "p1", "CB06-030", 0)
    s.phase = "main"
    s.players.p1.hand = [BLADE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 0, braveTargetInstanceId: dio.instanceId }) === null, "創界神に合体")
    answerAll(s)
    refreshLevelAsOverrides(s)
    assert(orph.cores === 3 && currentLevel(other).level === 1, `アークオルフェノクの固定は対象外 ${currentLevel(other).level}`)
}

console.log("=== 7. 078 合体スピリット：アタック中にライフを減らしたら1枚ドロー ===")
{
    const s = game("blade-draw")
    const host = put(s, "p1", MEIFU, 1)
    s.phase = "main"
    s.players.p1.hand = [BLADE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 0, braveTargetInstanceId: host.instanceId }) === null, "スピリットに合体")
    answerAll(s)
    s.phase = "attack"
    const before = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック")
    passFlash(s)
    answerAll(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    answerAll(s)
    assert(s.players.p1.hand.length === before + 1, "1枚ドロー")
}

console.log("すべてのチェックに合格しました 🎉（partN）".replace("partN", "part2322"))
