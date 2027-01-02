// smoke パート2239（「カード名：「X」としても扱う」カードは、X の一部を「含む」という条件にも当たる）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { cardNameContains, cardNameIs, trashCardNameMatches } from "../../shared/rules/targetFilter"
import { matchesPick } from "../../server/src/logic/actions/revealAction"
import { matchesPick as matchesPickShared } from "../../shared/rules/cardPick"
import { magicConditionFailure } from "../../shared/magicCondition"

const FAIZ2 = "CB06-003"
const JOKER = "CB06-018"
const ARK = "CB06-039"
const PENPRESS = "BS43-RV024"

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(FAIZ2).deckName === "仮面ライダーファイズ ［2］", "CB06-003＝仮面ライダーファイズ［2］（ウルフオルフェノクとしても扱う）")
assert(getCard(JOKER).name === "仮面ライダージョーカー", "CB06-018＝仮面ライダージョーカー（仮面ライダーWとしても扱う）")
assert(getCard(ARK).name === "アークオルフェノク", "CB06-039＝アークオルフェノク")
assert(getCard(PENPRESS).name === "女帝ペンプレス", "BS43-RV024＝女帝ペンプレス（ペンタンとしても扱う）")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function toAttack(s: GameState): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
}

function passOppFlash(s: GameState): void {
    if (s.isFlashTiming && s.priorityPlayer === "p2" && s.pendingChoice === null) {
        assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    }
}

console.log("=== 1. 場 ===")
{
    const s = game("n1")
    const faiz = put(s, "p1", FAIZ2)
    const joker = put(s, "p1", JOKER)
    assert(cardNameContains(faiz, "オルフェノク"), "「ウルフオルフェノク」としても扱うので「オルフェノク」を含む")
    assert(!cardNameContains(joker, "オルフェノク"), "別の名前が付いたカードは「オルフェノク」を含まない")
    assert(!cardNameIs(faiz, "オルフェノク") && cardNameIs(faiz, "ウルフオルフェノク"), "カード名の指定は今までどおり完全一致")
}

console.log("=== 2. アークオルフェノクの《煌臨：「オルフェノク」》 ===")
for (const [base, ok] of [[FAIZ2, true], [JOKER, false]] as const) {
    const s = game(`n2-${base}`)
    const inst = put(s, "p1", base, 2)
    s.players.p1.hand = [ARK]
    s.players.p1.soulCore = { zone: "reserve" }
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: inst.instanceId }) === null, "アタックする")
    passOppFlash(s)
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: inst.instanceId })
    assert((err === null) === ok, `${getCard(base).name}には煌臨${ok ? "できる" : "できない"}（${err ?? "成立"}）`)
}

console.log("=== 3. 手札・オープン・トラッシュ ===")
{
    const s = game("n3")
    for (const pick of [matchesPick, matchesPickShared]) {
        const m = (id: string, p: Parameters<typeof matchesPick>[1]) => pick(id, p, undefined, undefined, s, "p1")
        assert(m(FAIZ2, { nameIncludes: "オルフェノク" }) && !m(JOKER, { nameIncludes: "オルフェノク" }), "含む：当たるカードだけ選べる")
        assert(!m(FAIZ2, { nameNotContains: "オルフェノク" }) && m(JOKER, { nameNotContains: "オルフェノク" }), "含まない：付いた名前も見る")
    }
    assert(trashCardNameMatches(FAIZ2, "オルフェノク") && !trashCardNameMatches(JOKER, "オルフェノク"), "トラッシュ：含む")
    assert(!trashCardNameMatches(FAIZ2, "オルフェノク", undefined, true), "トラッシュ：カード名の指定は完全一致のまま")
}

console.log("=== 4. 「カード名に〜を含む自分のスピリットがN体以上」 ===")
{
    const s = game("n4")
    put(s, "p1", PENPRESS)
    const cond = { ownNameIncludesCountAtLeast: { names: ["ペンタン"], count: 1 } }
    assert(magicConditionFailure(s, "p1", cond) === null, "「ペンタン」としても扱うスピリットを数える")
    s.players.p1.field.spirits = []
    put(s, "p1", JOKER)
    assert(magicConditionFailure(s, "p1", cond) !== null, "名前の付いていないスピリットは数えない")
}

console.log("すべてのチェックに合格しました 🎉（part2239）")
