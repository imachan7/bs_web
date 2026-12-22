// smoke パート1783（#35 BS01-098-e1 / #93 BS24-042-e1 / #100 BS35-039-e3：データ修正の確認）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BATTLEFIELD = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const AHSIA = "BS24-042" // 歌姫アーシア（黄・スピリット・コスト3・詩姫）
const IBERI_BEAST = "BS35-039" // 己械人アイベリクセン -機獣モード-（白・スピリット・コスト4）
const IBERI = "BS35-038" // 己械人アイベリクセン（白・スピリット・コスト4）
const POISON_SHOOT = "BS01-129" // ポイズンシュート（紫・マジック・コスト5・コア1個除去）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BATTLEFIELD).name === "燃えさかる戦場" && getCard(BATTLEFIELD).type === "nexus", "BS01-098 は燃えさかる戦場")
    assert(getCard(AHSIA).name === "歌姫アーシア" && getCard(AHSIA).family.includes("詩姫"), "BS24-042 は歌姫アーシア")
    assert(getCard(IBERI_BEAST).name === "己械人アイベリクセン -機獣モード-" && getCard(IBERI_BEAST).cost === 4, "BS35-039 は機獣モード")
    assert(getCard(IBERI).name === "己械人アイベリクセン" && getCard(IBERI).cost === 4, "BS35-038 は己械人アイベリクセン")
    assert(getCard(POISON_SHOOT).name === "ポイズンシュート" && getCard(POISON_SHOOT).type === "magic", "BS01-129 はポイズンシュート")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002 はロクケラトプス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. #35 BS01-098-e1 動く場面：自分のアタックステップにアタック中の自分のスピリットが BP+1000 ===")
{
    const s = game("bf-ok")
    putNexus(s, "p1", BATTLEFIELD, 0)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", atk) === 1000, "アタック前は BP1000")
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(effectiveBp(s, "p1", atk) === 2000, "自分のアタックステップのアタック中は BP+1000 で 2000")
}

console.log("=== 2. #35 BS01-098-e1 動かない場面：相手のアタックステップにブロックしても BP+1000 されない ===")
{
    const s = game("bf-ng")
    putNexus(s, "p1", BATTLEFIELD, 0)
    const blocker = putSpirit(s, "p1", VANILLA, 1)
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    declareBlock(s, "p1", blocker.instanceId)
    assert(s.battle?.blockerInstanceId === blocker.instanceId, "ブロック宣言してバトル中")
    assert(effectiveBp(s, "p1", blocker) === 1000, `相手のアタックステップのブロック中は BP+1000 されない (actual=${effectiveBp(s, "p1", blocker)})`)
}

console.log("=== 3. #93 BS24-042-e1 動く場面：相手の効果で系統「詩姫」が消滅すると1枚ドロー ===")
{
    const s = game("ahsia-ok")
    const victim = putSpirit(s, "p1", AHSIA, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [POISON_SHOOT]
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: victim.instanceId })
    assert(s.players.p1.field.spirits.length === 0, "コア1個の歌姫アーシアが相手の効果で消滅")
    assert(s.players.p1.hand.length === handBefore + 1, `相手による詩姫の消滅で1枚ドローする (before=${handBefore}, after=${s.players.p1.hand.length})`)
}

console.log("=== 4. #93 BS24-042-e1 動かない場面：系統「詩姫」以外が相手の効果で消滅してもドローしない ===")
{
    const s = game("ahsia-ng")
    const victim = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", AHSIA, 2)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [POISON_SHOOT]
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: victim.instanceId })
    assert(s.players.p1.field.spirits.length === 1, "コア1個のロクケラトプスが消滅")
    assert(s.players.p1.hand.length === handBefore, "詩姫以外の消滅ではドローしない")
}

console.log("=== 5. #100 BS35-039-e3 動く場面：Lv2 相手破壊時にコストを支払って[己械人アイベリクセン]を召喚 ===")
{
    const s = game("iberi-ok")
    const beast = putSpirit(s, "p1", IBERI_BEAST, 2)
    s.players.p1.hand = [IBERI]
    s.players.p1.reserve = 5
    destroySpirit(s, "p1", beast.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === IBERI),
        "十分なコアがあれば手札の[己械人アイベリクセン]を召喚できる",
    )
    assert(s.players.p1.reserve < 5, `召喚コストを支払っている (actual=${s.players.p1.reserve})`)
}

console.log("=== 6. #100 BS35-039-e3 動かない場面：召喚コスト分のコアが足りなければ召喚できない ===")
{
    const s = game("iberi-ng")
    const beast = putSpirit(s, "p1", IBERI_BEAST, 2)
    s.players.p1.hand = [IBERI]
    s.players.p1.reserve = 1
    destroySpirit(s, "p1", beast.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(
        !s.players.p1.field.spirits.some((sp) => sp.cardId === IBERI),
        "コスト4を払えないときは無償召喚されず手札に残る",
    )
    assert(s.players.p1.hand.includes(IBERI), "召喚できなかったカードは手札に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1786）")
