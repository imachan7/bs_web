// smoke パート1523（BSC20_24 u38：F51 unblockableBy の filter と fromMaxBpSelf の AND 判定。
// BSC24-029-2「このスピリットのBP以下の相手のスピリットからブロックされない」は
// filter kinds [spirit] と fromMaxBpSelf の併記で書き、BP条件と種別条件の両方に合う
// ブロッカーだけを止める。issue #1414）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    takeLifeAndResolve,
    effectiveBp,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"

const GOMORA = "BSC24-029" // 電脳怪獣サイバーゴモラ（白・コスト5・Lv1 BP3000／Lv2 BP6000）
const SAME_BP = "BS16-025" // タランドーズ（Lv1 BP6000・効果なし）
const ULTIMATE = "BS29-041" // 龍剣聖リューマン・マスターエッジ（アルティメット・Lv3 BP5000）
const WINDAM = "BSC24-026" // カプセル怪獣ウインダム（白・コスト3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GOMORA).name === "電脳怪獣サイバーゴモラ" && getCard(GOMORA).type === "spirit", "GOMORAは電脳怪獣サイバーゴモラ")
    assert(getCard(SAME_BP).name === "タランドーズ" && getCard(SAME_BP).type === "spirit", "SAME_BPはタランドーズ")
    assert(getCard(ULTIMATE).name === "龍剣聖リューマン・マスターエッジ" && getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F51 動く: Lv2（BP6000）は同じBPの相手スピリットにブロックされない ===")
{
    const s = game("f51-same-bp-spirit")
    const gomora = put(s, "p1", GOMORA, 2)
    const blocker = put(s, "p2", SAME_BP, 1)
    assert(effectiveBp(s, "p1", gomora) === 6000 && effectiveBp(s, "p2", blocker) === 6000, "前提: どちらもBP6000")
    assert(act(s, "p1", { type: "attack", instanceId: gomora.instanceId }) === null, "ゴモラがアタックする")
    assert(canBlock(s, "p2", blocker, "p1", gomora) !== null, "同じBPの相手スピリットはブロックできない")
    assert(declareBlock(s, "p2", blocker.instanceId) !== null, "ブロック宣言も拒否される")
}

console.log("=== F51 動かない: BP以下の相手アルティメットはブロックできる（種別で絞る） ===")
{
    const s = game("f51-ultimate-can-block")
    const gomora = put(s, "p1", GOMORA, 2)
    const blocker = put(s, "p2", ULTIMATE, 1)
    assert(effectiveBp(s, "p2", blocker) === 5000, "前提: アルティメットはBP5000（ゴモラ以下）")
    assert(act(s, "p1", { type: "attack", instanceId: gomora.instanceId }) === null, "ゴモラがアタックする")
    assert(canBlock(s, "p2", blocker, "p1", gomora) === null, "BP以下の相手アルティメットはブロックできる")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言が通る")
}

console.log("=== F51 動かない: BPが上の相手スピリットはブロックできる ===")
{
    const s = game("f51-higher-bp-spirit")
    const gomora = put(s, "p1", GOMORA, 2)
    const blocker = put(s, "p2", SAME_BP, 3) // Lv2 BP8000
    assert(effectiveBp(s, "p2", blocker) === 8000, "前提: ブロッカーはBP8000（ゴモラより上）")
    assert(canBlock(s, "p2", blocker, "p1", gomora) === null, "BPが上の相手スピリットはブロックできる")
}

console.log("=== F51 動かない: Lv1では制限が付かない ===")
{
    const s = game("f51-level1-no-restriction")
    const gomora = put(s, "p1", GOMORA, 1) // Lv1 BP3000
    const blocker = put(s, "p2", VANILLA, 1)
    assert(effectiveBp(s, "p2", blocker) <= effectiveBp(s, "p1", gomora), "前提: ブロッカーのBPはゴモラ以下")
    assert(canBlock(s, "p2", blocker, "p1", gomora) === null, "Lv1のゴモラはBP以下の相手スピリットにもブロックされる")
}

console.log("=== 24-026-1: 相手のアタックステップにライフが減り、手札の3枚を順に無償召喚する（F49 の再利用） ===")
{
    const s = game("f49-windam-three-copies")
    s.interactiveTargets = true
    s.turnPlayer = "p2"
    const attacker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [WINDAM, WINDAM, WINDAM]
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    let prompts = 0
    for (let guard = 0; guard < 15 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.handFreeSummon) {
            prompts++
            assert(act(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, `${prompts}枚目を召喚する`)
        } else if (pc.kind === "option" && (pc.options ?? [])[0]?.startsWith("コア")) {
            assert(act(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "置くコアを選ぶ")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(prompts === 3, `3枚とも順に提示された（${prompts}回）`)
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === WINDAM).length === 3, "3枚とも召喚された")
}

console.log("すべてのチェックに合格しました 🎉（part1523）")
