// smoke パート2324（CB11-009 カブテリモン［2］：【超進化】で召喚したアトラーカブテリモンに与える代価。Q13986・Q13987）
import { assert, endTurn, getCard, handleAction, putOnField } from "./helpers"
import type { GameState } from "./helpers"
import { flashUseTaxDue } from "../../shared/rules/flashUseTax"
import { flashUseDenial } from "../../shared/rules"
import { clearCardSwapTimedEffects } from "../../server/src/logic/state/timedCardSwap"
import { DRAW, VAN, game } from "./flashActions"

const KABUTERI = "CB11-009"
const ATLUR = "CB02-X04"

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(KABUTERI).deckName === "カブテリモン ［2］" && getCard(ATLUR).name === "アトラーカブテリモン" && getCard(ATLUR).family.includes("完全体"), "カード名")

// p1 の Lv2 カブテリモンがアタックして【超進化】し、p2 の foes 体のうち2体は召喚時効果で疲労する
function evolve(seed: string, foes: number, level = 4): GameState {
    const s = game(seed)
    const me = putOnField(s, "p1", KABUTERI, level)
    for (let i = 0; i < foes; i++) putOnField(s, "p2", VAN, 1)
    s.players.p1.hand = [ATLUR]
    s.players.p2.hand = [DRAW]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ATLUR), "【超進化】で召喚した")
    return s
}
const atlur = (s: GameState) => s.players.p1.field.spirits.find((x) => x.cardId === ATLUR)!
const cast = { type: "castMagic" as const, handIndex: 0, timing: "flash" as const }

console.log("=== 1. 払う側が自分のスピリット1体を疲労させて使う ===")
{
    const s = evolve("pay", 3)
    assert(flashUseTaxDue(s, "p2")?.exhaust === 1 && flashUseTaxDue(s, "p1") === null, "相手にだけ掛かる")
    const free = s.players.p2.field.spirits.find((x) => !x.isRested)!
    assert(handleAction(s, "p2", cast) === null && free.isRested, "1体疲労して使えた")
}

console.log("=== 2. 疲労できるスピリットがいなければ使えない（Q13986） ===")
{
    const s = evolve("none", 2)
    assert(s.players.p2.field.spirits.every((x) => x.isRested), "全て疲労している")
    assert(flashUseDenial(s, "p2") !== null && handleAction(s, "p2", cast) !== null && s.players.p2.hand.includes(DRAW), "使えない")
}

console.log("=== 3. 対話：疲労させるスピリットを選ぶ／やめられる ===")
{
    const s = evolve("ask", 4)
    s.interactiveTargets = true
    assert(handleAction(s, "p2", cast) === null && s.pendingChoice?.kind === "target", "選ぶ")
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null && s.pendingChoice === null, "やめる")
    assert(s.players.p2.field.spirits.filter((x) => x.isRested).length === 2 && s.players.p2.hand.includes(DRAW), "何も起きない")
    assert(handleAction(s, "p2", cast) === null, "再宣言")
    const pick = s.pendingChoice!.candidates[1]!
    assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: pick }) === null, "選ぶ")
    assert(s.players.p2.field.spirits.find((x) => x.instanceId === pick)!.isRested && !s.players.p2.hand.includes(DRAW), "選んだ1体が疲労して使えた")
}

console.log("=== 4. Lv1の【超進化】では与えない。入れ替わったら無くなる（Q13987）。自分のアタックステップだけ ===")
{
    assert(flashUseTaxDue(evolve("lv1", 3, 1), "p2") === null, "Lv1")
    const swapped = evolve("swap", 3)
    clearCardSwapTimedEffects(swapped, atlur(swapped).instanceId)
    assert(flashUseTaxDue(swapped, "p2") === null, "入れ替わり")
    const next = evolve("turn", 3)
    endTurn(next)
    assert(next.turnPlayer === "p2" && flashUseTaxDue(next, "p1") === null && flashUseTaxDue(next, "p2") === null, "相手のターン")
}

console.log("すべてのチェックに合格しました 🎉（part2324）")
