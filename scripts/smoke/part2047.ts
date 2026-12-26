// smoke パート2047（#2180：手元からのブレイヴ召喚で直接合体を選べる）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { tegamotoUsageOptions } from "../../shared/rules/handUsage"

const SWORD = "SD44-RV003" // 輝きの聖剣シャイニング・ソード（赤・ブレイヴ・コスト5・合体条件コスト5以上）
const HOST = "BS13-X01" // 光龍騎神サジット・アポロドラゴン（赤・コスト8）

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(SWORD).name === "輝きの聖剣シャイニング・ソード" && getCard(SWORD).type === "brave" && getCard(SWORD).cost === 5, "SWORDはコスト5のブレイヴ")
assert(getCard(HOST).name === "光龍騎神サジット・アポロドラゴン" && getCard(HOST).cost === 8, "HOSTはコスト8")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p1.tegamoto = [SWORD]
    s.players.p1.reserve = 10
    return s
}

console.log("=== 1. 手元のブレイヴは召喚の選択肢に出て、合体先を指定して召喚できる ===")
{
    const s = game("tegamoto-brave-direct")
    const host = createInstance(HOST, s.turn, 1)
    s.players.p1.field.spirits.push(host)
    const opts = tegamotoUsageOptions(s, "p1", 0).filter((o) => o.usable || o.usableField)
    assert(opts.some((o) => o.kind === "summon"), "手元のブレイヴに召喚の選択肢がある")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, braveTargetInstanceId: host.instanceId })
    assert(err === null, `手元から直接合体で召喚できる（${err}）`)
    assert(s.players.p1.tegamoto.length === 0, "手元から無くなる")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === SWORD), "合体した状態で場に出る")
    assert((host.braveRefs ?? []).length === 1, "ホストに合体の参照が付く")
}

console.log("=== 2. 合体先を選ばなければスピリット状態で召喚できる ===")
{
    const s = game("tegamoto-brave-single")
    const host = createInstance(HOST, s.turn, 1)
    s.players.p1.field.spirits.push(host)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(err === null, `手元から単体で召喚できる（${err}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SWORD), "スピリット状態で場に出る")
    assert((host.braveRefs ?? []).length === 0, "合体していない")
}

console.log("すべてのチェックに合格しました 🎉（part2047）")
