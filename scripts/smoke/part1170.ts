// smoke パート1170（BS14-011 焔竜魔皇マ・グー：アタックステップ開始時、トラッシュのコアを「好きなだけ」置く。全部に簡略化されていた）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const MAGU = "BS14-011"
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(MAGU).name === "焔竜魔皇マ・グー" && getCard(MAGU).type === "spirit", "MAGUは焔竜魔皇マ・グー")
assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")

function game(interactive: boolean): { s: GameState; magu: ReturnType<typeof createInstance> } {
    const s = createGame("magu", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    const magu = createInstance(MAGU, 1, 1)
    s.players.p1.field.spirits.push(magu)
    s.players.p1.trashCores = 4
    refreshLevelAsOverrides(s)
    s.phase = "main"
    s.turnPlayer = "p1"
    return { s, magu }
}

const answer = (s: GameState, option: string): void => {
    assert(s.pendingChoice?.options?.includes(option) === true, `選択肢に「${option}」がある（${s.pendingChoice?.prompt}）`)
    act(s, "p1", { type: "resolveChoice", option } as never)
}

console.log("=== 1. 対話：発動の後はすぐ置く数（2個を選ぶと2個だけ置き、聞き直さない） ===")
{
    const { s, magu } = game(true)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    answer(s, "発動する")
    assert(s.pendingChoice?.options?.join(",") === "1,2,3,4" && s.pendingChoice?.optional === true && s.pendingChoice?.skipLabel === "やめる", `取る場所を聞かず個数を聞く（${s.pendingChoice?.options?.join(",")}）`)
    answer(s, "2")
    assert(s.pendingChoice === null, "個数を選んだら終わる")
    assert(magu.cores === 3 && s.players.p1.trashCores === 2, `2個だけ置ける（コア${magu.cores}・トラッシュ${s.players.p1.trashCores}）`)
}

console.log("=== 2. 発動しても置かずにやめられる（0個） ===")
{
    const { s, magu } = game(true)
    act(s, "p1", { type: "nextPhase" })
    answer(s, "発動する")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "やめる（スキップ）が通る")
    assert(magu.cores === 1 && s.players.p1.trashCores === 4, `置かなければ動かない（コア${magu.cores}・トラッシュ${s.players.p1.trashCores}）`)
}

console.log("=== 3. トラッシュにコアが無ければ何も起きない ===")
{
    const { s, magu } = game(true)
    s.players.p1.trashCores = 0
    act(s, "p1", { type: "nextPhase" })
    for (let i = 0; i < 3 && s.pendingChoice; i++) act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! } as never)
    assert(magu.cores === 1 && s.pendingChoice === null, `置けるコアが無い（コア${magu.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1170）")
