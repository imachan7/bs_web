// smoke パート1407（BS32-X05-1 の続き：雪ガール・琵琶剣士ぼくぼくの自身の効果と
// 妖戒大将カシャネコ・イクサが与える効果のどちらで使うかを選ぶ。issue #1213）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { useMagicByEffect } from "../../server/src/logic/magic/effectUse"
import { payMagicCostThenResolve } from "../../server/src/logic/magic/payThenResolve"
import { beginMagicUse } from "../../server/src/logic/magic/inUse"

const X05 = "BS32-X05" // 妖戒大将カシャネコ・イクサ（黄・コスト5・主君/妖戒）
const YUKIGIRL = "BS32-040" // 雪ガール（黄・コスト3・家臣/妖戒・自前 magicAs）
const BOKUBOKU = "BS32-042" // 琵琶剣士ぼくぼく（黄・コスト4・剣使/妖戒・自前 magicAs）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

console.log("=== 前提: カード定義確認 ===")
{
    assert(getCard(X05).name === "妖戒大将カシャネコ・イクサ" && getCard(X05).cost === 5, "X05確認")
    assert(getCard(YUKIGIRL).name === "雪ガール" && getCard(YUKIGIRL).cost === 3 && getCard(YUKIGIRL).family.includes("妖戒"), "雪ガール確認")
    assert(getCard(BOKUBOKU).name === "琵琶剣士ぼくぼく" && getCard(BOKUBOKU).cost === 4 && getCard(BOKUBOKU).family.includes("妖戒"), "ぼくぼく確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackAndAttack(s: GameState, attackerId: string): void {
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
}

function hasCantAttackBlock(s: GameState, inst: CardInstance): boolean {
    return s.timedEffects.some(
        (r) => r.target.kind === "instance" && r.target.instanceId === inst.instanceId && r.content.some((c) => c.type === "cantAttack" || c.type === "cantBlock"),
    )
}

function answerEntryChoice(s: GameState, index: 0 | 1): void {
    const c = s.pendingChoice
    assert(c !== null && c.kind === "option" && c.magicEntryChoice !== undefined, `効果の選択待ちが出ている（実際=${c?.kind}）`)
    assert((c?.options?.length ?? 0) === 2, "選択肢は自身と付与の2つ")
    assert(c?.options?.[0]?.startsWith("自身の効果：") === true, "1つ目は自身の効果")
    assert(c?.options?.[1]?.startsWith("妖戒大将カシャネコ・イクサが与える効果：") === true, "2つ目は付与の効果")
    if (!c?.options) return
    assert(act(s, c.pid, { type: "resolveChoice", option: c.options[index]! }) === null, index === 0 ? "自身の効果を選ぶ" : "付与の効果を選ぶ")
}

console.log("=== 1. X05あり＋雪ガール：自身を選ぶと自身の効果だけが発揮する ===")
{
    const s = game("x05-choice-yuki-own")
    const x05 = put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [YUKIGIRL]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "雪ガールをマジックとして使用")
    // 支払いの前に聞く（手札に残っている）
    assert(s.players.p1.hand.includes(YUKIGIRL), "選択待ちの間はまだ支払っていない")
    assert(s.pendingChoice?.options?.[0]?.includes("アタックステップを終了する") === true, "自身の効果文が出る")
    assert(s.pendingChoice?.options?.[1]?.includes("アタック/ブロックできない") === true, "付与の効果文が出る")
    // 相手の画面には選択肢も使うカードも漏れない
    const oppView = viewFor(s, { kind: "player", pid: "p2" })
    assert(oppView.pendingChoice?.options === undefined, "相手画面に選択肢は出ない")
    assert(oppView.pendingChoice?.magicEntryChoice === undefined, "相手画面に継続情報は出ない")
    answerEntryChoice(s, 0)
    assert(s.endAttackStepAfterBattle === true, "自身の効果（バトル後にアタックステップ終了）が発揮する")
    assert(!hasCantAttackBlock(s, target), "付与の効果は発揮しない")
    assert(s.pendingChoice === null, "対象選択は出ない")
}

console.log("=== 2. X05あり＋雪ガール：付与を選ぶと付与の効果だけが発揮する ===")
{
    const s = game("x05-choice-yuki-granted")
    const x05 = put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [YUKIGIRL]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "雪ガールをマジックとして使用")
    answerEntryChoice(s, 1)
    assert(s.pendingChoice?.kind === "target", "付与の効果の対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    assert(hasCantAttackBlock(s, target), "付与の効果（アタック/ブロックできない）が発揮する")
    assert(s.endAttackStepAfterBattle === false, "自身の効果は発揮しない")
}

console.log("=== 3. X05なし：選択は出ず、自身の効果が発揮する ===")
{
    const s = game("x05-choice-none")
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [YUKIGIRL]
    enterAttackAndAttack(s, attacker.instanceId)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "雪ガールをマジックとして使用")
    assert(s.pendingChoice === null, "効果の選択は出ない")
    assert(s.endAttackStepAfterBattle === true, "自身の効果が発揮する")
}

console.log("=== 4. 付与を選んだ後、支払いでX05が場を離れても付与の効果で解決する ===")
{
    const s = game("x05-choice-pay-leaves")
    const x05 = put(s, "p1", X05, 1) // Lv1・1コア
    const target = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [YUKIGIRL] // コスト3・黄軽減1、X05の黄シンボルで実質2
    s.players.p1.reserve = 1 // 不足1をX05のコアで払う
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, paySources: [{ instanceId: x05.instanceId, count: 1 }] }) === null, "雪ガールをマジックとして使用（X05のコアで支払い）")
    answerEntryChoice(s, 1)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === x05.instanceId), "X05はコア0で消滅している")
    assert(s.pendingChoice?.kind === "target", "対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    assert(hasCantAttackBlock(s, target), "X05消滅後も付与の効果で解決する")
    assert(s.endAttackStepAfterBattle === false, "自身の効果は発揮しない")
}

console.log("=== 5. X05あり＋ぼくぼく：自身を選ぶとBP-4000だけ、付与を選ぶとアタック/ブロック不可だけ ===")
{
    const s = game("x05-choice-boku-own")
    const x05 = put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1) // BP1000
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BOKUBOKU]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ぼくぼくをマジックとして使用")
    assert(s.pendingChoice?.options?.[0]?.includes("BP-4000") === true, "自身の効果文が出る")
    answerEntryChoice(s, 0)
    assert(s.pendingChoice?.kind === "target", "自身の効果の対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "BP0になって破壊された（自身の効果）")
    assert(!hasCantAttackBlock(s, target), "付与の効果は発揮しない")
}
{
    const s = game("x05-choice-boku-granted")
    const x05 = put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BOKUBOKU]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ぼくぼくをマジックとして使用")
    answerEntryChoice(s, 1)
    assert(s.pendingChoice?.kind === "target", "付与の効果の対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "破壊されない（自身の効果は発揮しない）")
    assert(hasCantAttackBlock(s, target), "付与の効果が発揮する")
}

console.log("=== 6. 対話でないときは自身の効果 ===")
{
    const s = game("x05-choice-noninteractive", false)
    const x05 = put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [YUKIGIRL]
    enterAttackAndAttack(s, x05.instanceId)
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "雪ガールをマジックとして使用")
    assert(s.pendingChoice === null, "選択待ちは出ない")
    assert(s.endAttackStepAfterBattle === true, "自身の効果が発揮する")
    assert(!hasCantAttackBlock(s, target), "付与の効果は発揮しない")
}

console.log("=== 7. 効果で使う経路（effectUse）でも聞く ===")
{
    const s = game("x05-choice-effect-use")
    put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.players.p1.trashCards = [YUKIGIRL]
    s.players.p1.trashCards.splice(0, 1) // 呼び出し側がゾーンから抜いて使用中に置いた状態
    beginMagicUse(s, "p1", YUKIGIRL)
    useMagicByEffect(s, "p1", YUKIGIRL, "flash", false, undefined, true)
    answerEntryChoice(s, 1)
    assert(s.pendingChoice?.kind === "target", "付与の効果の対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    assert(hasCantAttackBlock(s, target), "付与の効果が発揮する")
    assert(s.endAttackStepAfterBattle === false, "自身の効果は発揮しない")
}

console.log("=== 8. 支払って使う経路（payThenResolve）でも支払いの前に聞く ===")
{
    const s = game("x05-choice-pay-then-resolve")
    put(s, "p1", X05, 1)
    const target = put(s, "p2", VANILLA, 1) // BP1000
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.players.p1.reserve = 5
    s.players.p1.trashCards = [BOKUBOKU]
    s.players.p1.trashCards.splice(0, 1) // 呼び出し側がゾーンから抜いて使用中に置いた状態
    beginMagicUse(s, "p1", BOKUBOKU)
    payMagicCostThenResolve(s, "p1", BOKUBOKU, 2, { type: "useMagicCard", cardId: BOKUBOKU, timing: "flash", paidCost: true, inUse: true })
    assert(s.players.p1.reserve === 5, "選択待ちの間はまだ支払っていない")
    answerEntryChoice(s, 0)
    assert(s.players.p1.reserve === 3, "答えた後にコストを支払う")
    assert(s.pendingChoice?.kind === "target", "自身の効果の対象選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "対象を選択")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === target.instanceId), "BP0になって破壊された（自身の効果）")
    assert(!hasCantAttackBlock(s, target), "付与の効果は発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1407）")
