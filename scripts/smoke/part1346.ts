// smoke パート1346（BSC19-u04：F32 自己の名前扱いをゾーンでも読む（BSC19-023-1「モスラ」名）／
// 疲労済みも「疲労させる」の対象に選べること（BSC19-021-2・024-2。単位表 §3 の確認）。issue #1028）
import {
    act,
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { cardNameContains, trashCardNameMatches } from "../../shared/rules"
import { matchesPick } from "../../server/src/logic/actions/revealAction"

const MEGAGIRAS = "BSC19-021" // メガギラス（緑・コスト4）
const SAISHURA = "BSC19-023" // 最珠羅（緑・コスト5）
const BIOLLANTE = "BSC19-024" // ビオランテ（植獣形態）（緑・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MEGAGIRAS).name === "メガギラス" && getCard(MEGAGIRAS).cost === 4, "MEGAGIRASはメガギラス・コスト4")
    assert(getCard(SAISHURA).name === "最珠羅" && getCard(SAISHURA).cost === 5, "SAISHURAは最珠羅・コスト5")
    assert(getCard(BIOLLANTE).name === "ビオランテ（植獣形態）" && getCard(BIOLLANTE).cost === 7, "BIOLLANTEはビオランテ（植獣形態）・コスト7")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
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

console.log("=== F32 BSC19-023-1 最珠羅は場・手札/デッキ・トラッシュで「モスラ」名として扱う ===")
{
    const s = game("f32-mothra")
    const inst = put(s, "p1", SAISHURA)
    assert(cardNameContains(inst, "モスラ"), "場の最珠羅は「モスラ」名として扱う")
    assert(matchesPick(SAISHURA, { nameIncludes: "モスラ" }, undefined, undefined, s, "p1"), "手札・デッキの最珠羅も「モスラ」名のピックに一致する")
    assert(trashCardNameMatches(SAISHURA, "モスラ", s), "トラッシュの最珠羅も「モスラ」名に一致する")
    assert(cardNameContains(inst, "最珠羅"), "名前そのものは変わらない")
}
console.log("=== F32 BSC19-023-1 「モスラ」名でないスピリットは一致しない ===")
{
    const s = game("f32-mothra-stay")
    const inst = put(s, "p1", VANILLA)
    assert(!cardNameContains(inst, "モスラ"), "場のロクケラトプスは「モスラ」名ではない")
    assert(!matchesPick(VANILLA, { nameIncludes: "モスラ" }, undefined, undefined, s, "p1"), "手札・デッキのロクケラトプスは一致しない")
    assert(!trashCardNameMatches(VANILLA, "モスラ", s), "トラッシュのロクケラトプスは一致しない")
}

console.log("=== BSC19-021-2 召喚時、疲労済みの相手スピリットも選べる（回復状態を残せる） ===")
{
    const s = game("megagiras-rested", true)
    const rested = put(s, "p2", VANILLA)
    rested.isRested = true
    const refreshed = put(s, "p2", VANILLA)
    s.players.p1.hand = [MEGAGIRAS]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "メガギラスを召喚")
    const pc = s.pendingChoice
    assert(pc !== null && pc.candidates.includes(rested.instanceId), "疲労済みも候補に入る")
    assert(pc !== null && pc.candidates.includes(refreshed.instanceId), "回復状態も候補に入る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: rested.instanceId }) === null, "疲労済みを選ぶ")
    assert(rested.isRested, "選んだ疲労済みは疲労のまま")
    assert(!refreshed.isRested, "選ばなかった回復状態は回復のまま")
}
console.log("=== BSC19-021-2 相手のスピリットがいなければ不発（召喚はできる） ===")
{
    const s = game("megagiras-none")
    s.players.p1.hand = [MEGAGIRAS]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "メガギラスを召喚")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MEGAGIRAS), "メガギラスが場にいる")
    assert(s.pendingChoice === null, "選択は出ない")
}

console.log("=== BSC19-024-2 Lv2アタック時、疲労済みを選ぶと次の相手のリフレッシュで回復しない ===")
{
    const s = game("biollante-rested", true)
    const attacker = put(s, "p1", BIOLLANTE, 4) // Lv2
    const target = put(s, "p2", VANILLA)
    target.isRested = true
    const other = put(s, "p2", VANILLA)
    other.isRested = true
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "ビオランテでアタック")
    const pc = s.pendingChoice
    assert(pc !== null && pc.candidates.includes(target.instanceId), "疲労済みも候補に入る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "疲労済みを選ぶ")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p2", { type: "takeLife" }) === null, "ブロックせずライフで受ける")
    endTurn(s) // p2 のリフレッシュステップ
    assert(target.isRested, "選んだ体は次の相手のリフレッシュで回復しない")
    assert(!other.isRested, "選ばなかった体は通常どおり回復する")
    endTurn(s) // p1 のターン
    endTurn(s) // 次の p2 のリフレッシュステップ
    assert(!target.isRested, "次の次のリフレッシュでは回復できる")
}
console.log("=== BSC19-024-2 Lv1では誘発しない ===")
{
    const s = game("biollante-lv1", true)
    const attacker = put(s, "p1", BIOLLANTE, 1) // Lv1
    const target = put(s, "p2", VANILLA)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "ビオランテでアタック")
    assert(s.pendingChoice === null, "Lv1では対象選択が出ない")
    assert(!target.isRested, "相手は疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part1346）")
