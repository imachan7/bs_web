// smoke パート2046（#2180：手元からのブレイヴ召喚で直接合体を選べる）
import { readFileSync } from "node:fs"
import { join } from "node:path"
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

console.log("=== 3. 画面の入口が合体先選択を素通りしない（#2180の再発防止） ===")
{
    const play = readFileSync(join(__dirname, "../../public/src/ui/play.ts"), "utf8")
    const main = readFileSync(join(__dirname, "../../public/src/main.ts"), "utf8")
    const renderer = readFileSync(join(__dirname, "../../public/src/renderer.ts"), "utf8")
    // 共通口は手元でも proceedHandSummon（ブレイヴなら合体先選択）へ進む
    assert(play.includes("else proceedHandSummon(handIndex, card, useOptionalCost, opt.mode, fromTegamoto)"), "executeHandUsageOptionが手元でも合体先選択へ進む")
    assert(!play.includes("else if (fromTegamoto) tryPlay"), "手元だけtryPlay直呼びに戻っていない")
    // 確認欄の「召喚」も同じ共通口を通る
    assert(main.includes("proceedHandSummon(handIndex, card, undefined, undefined, fromTegamoto)"), "magicConfirmの召喚も合体先選択へ進む")
    // 選択状態が手元であることを運び、選択後に送信へ渡す
    assert(renderer.includes("fromTegamoto?: true } | null"), "braveSummonSelectにfromTegamoto欄がある")
    assert(main.includes("const { handIndex, cardId, mode, fromTegamoto } = ui.braveSummonSelect"), "選択後にfromTegamotoを受け取る")
}

console.log("すべてのチェックに合格しました 🎉（part2046）")
