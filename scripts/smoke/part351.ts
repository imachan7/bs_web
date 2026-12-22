// smoke パート351（BS16-X03 烈の覇王セイリュービ：【烈神速】。Q19299 の新手順：
// トラッシュのコアをすべて自分のフィールド/リザーブに置いてから、通常の召喚と同じ手順で
// 置くコアを選んで召喚する。召喚するカード自身は置き先に含まない。docs/design/INTERRUPTION_POINTS.md パターンA）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TARGET = "BS16-X03"
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "烈の覇王セイリュービ" && getCard(TARGET).type === "spirit", "TARGETは烈の覇王セイリュービ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 0
    s.players.p2.reserve = 0
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 回答: pending.options から部分一致で選び、resolveChoice を送る
function answer(s: GameState, pid: PlayerId, includes: string): string | null {
    const pending = s.pendingChoice
    if (!pending) return "選択待ちがありません"
    const option = (pending.options ?? []).find((o) => o.includes(includes))
    if (option === undefined) return `候補が見つかりません（${includes}）`
    return handleAction(s, pid, { type: "resolveChoice", option })
}

console.log("=== 1. 成立する場面：コア5個、置き先を分けて召喚（弱制フェイズも1回踏む） ===")
{
    const s = game("case1", true)
    s.players.p1.hand[0] = TARGET
    s.players.p1.trashCores = 5
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const other = put(s, "p1", VANILLA, 1)
    const beforeCount = s.players.p1.field.spirits.length

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } })
    assert(err === null, `resshinsokuSummon が通る（実際: ${String(err)}）`)
    assert(s.pendingChoice !== null && s.pendingChoice.distributeCores !== undefined, "コアの置き先の選択待ちが立つ")
    assert(
        (s.pendingChoice!.options ?? []).length === 3,
        `残り5個・置き先はリザーブと既存スピリットと一括で選択肢3つ（実際: ${String((s.pendingChoice!.options ?? []).length)}）`,
    )
    assert(!(s.pendingChoice!.options ?? []).some((o) => o.includes("このスピリット")), "置き先に『このスピリット』は出ない")

    assert(answer(s, "p1", "リザーブに置く") === null, "1個目：リザーブへ")
    assert(answer(s, "p1", other.cardId === VANILLA ? "ロクケラトプス" : "") === null, "2個目：既存スピリットへ")
    assert(answer(s, "p1", "リザーブに置く") === null, "3個目：リザーブへ")
    assert(answer(s, "p1", "ロクケラトプス") === null, "4個目：既存スピリットへ")
    // 残り1個・一括は残り2個以上でしか出ない
    assert(
        (s.pendingChoice!.options ?? []).length === 2 && !(s.pendingChoice!.options ?? []).some((o) => o.includes("残り全部")),
        "最後の1個は一括が出ず、リザーブか既存スピリットだけ",
    )
    assert(answer(s, "p1", "リザーブに置く") === null, "5個目：リザーブへ")
    // ステップ2：置くコアの数の選択待ち（通常の召喚と同じ）
    assert((s.pendingChoice?.options ?? []).some((o) => o.startsWith("コア")), "置くコアの数の選択待ちが立つ（ステップ2）")
    assert(answer(s, "p1", "コア1個（Lv1）") === null, "置くコアは1個（Lv1の維持コア）")

    assert(s.pendingChoice === null, "選択がすべて解消した")
    assert(s.players.p1.field.spirits.length === beforeCount + 1, "セイリュービが場に出た")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === TARGET)
    assert(summoned !== undefined && summoned.cores === 1, `召喚されたセイリュービのコアは1個（実際: ${String(summoned?.cores)}）`)
    assert(s.players.p1.reserve === 2, `リザーブに2個置かれた（実際: ${String(s.players.p1.reserve)}）`)
    assert(other.cores === 3, `既存スピリットに2個乗って計3個（実際: ${String(other.cores)}）`)
    assert(s.players.p1.trashCores === 0, "トラッシュのコアは使い切った")
    assert(!s.players.p1.hand.includes(TARGET), "手札からセイリュービが無くなった")
}

console.log("=== 2. トラッシュのコアが4個では使えない ===")
{
    const s = game("case2", false)
    s.players.p1.hand[0] = TARGET
    s.players.p1.trashCores = 4
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } })
    assert(err !== null, "コア4個では【烈神速】を使えない")
}

console.log("=== 3. アタックステップのフラッシュタイミング外では使えない ===")
{
    const s = game("case3", false)
    s.players.p1.hand[0] = TARGET
    s.players.p1.trashCores = 5
    s.phase = "main"
    s.isFlashTiming = false
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } })
    assert(err !== null, "メインステップでは【烈神速】を使えない")
}

console.log("=== 4. 【神速】参照の効果には反応しない（keywordの別枠確認） ===")
{
    assert(!getCard(TARGET).effects.some((e) => e.kind === "keyword" && e.keyword === "soku"), "セイリュービは【神速】を持たない")
    assert(getCard(TARGET).effects.some((e) => e.kind === "keyword" && e.keyword === "resshinsoku"), "セイリュービは【烈神速】を持つ")
}

console.log("=== 5. 非対話（AI・自動応答）は全部リザーブに置き、維持コアだけで召喚する ===")
{
    const s = game("case5", false)
    s.players.p1.hand[0] = TARGET
    s.players.p1.trashCores = 5
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } })
    assert(err === null, `非対話でも resshinsokuSummon が通る（実際: ${String(err)}）`)
    assert(s.pendingChoice === null, "非対話では選択待ちを立てない")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === TARGET)
    assert(summoned !== undefined && summoned.cores === 1, `維持コア1個で出る（実際: ${String(summoned?.cores)}）`)
    assert(s.players.p1.reserve === 4, "残りの4個はリザーブに残る")
    assert(s.players.p1.trashCores === 0, "トラッシュのコアは使い切った")
}

console.log("=== 5. 「残り全部をリザーブに置く」は残り2個以上なら出る ===")
{
    const s = game("case5", false)
    s.interactiveTargets = true
    s.players.p1.hand[0] = TARGET
    s.players.p1.trashCores = 5
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }) === null, "resshinsokuSummon が通る")
    const opts = () => s.pendingChoice?.options ?? []
    assert(opts().some((o) => o.includes("残り全部をリザーブ")), "最初から「残り全部をリザーブに置く」が出る")
    assert(answer(s, "p1", "残り全部をリザーブ") === null, "5個まとめてリザーブへ")
    assert((s.pendingChoice?.options ?? []).some((o) => o.startsWith("コア")), "置くコアの数の選択待ちが立つ（ステップ2）")
    assert(answer(s, "p1", "コア1個（Lv1）") === null, "置くコアは1個（Lv1の維持コア）")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === TARGET)
    assert(summoned !== undefined && summoned.cores === 1, `セイリュービはコア1個で出る（実際: ${String(summoned?.cores)}）`)
    assert(s.players.p1.reserve === 4, `リザーブに4個（実際: ${String(s.players.p1.reserve)}）`)
}

console.log("=== 6. 配分画面：置き先ごとの数をまとめて送る（#740） ===")
{
    const s = game("case6", false)
    s.interactiveTargets = true
    s.players.p1.hand[0] = TARGET
    s.players.p1.trashCores = 5
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const other = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }) === null, "resshinsokuSummon が通る")
    assert(!(s.pendingChoice?.distributeCores?.destinations ?? []).includes("self"), "配分の置き先に『このスピリット』は無い")
    const send = (allocation: Record<string, number>) => handleAction(s, "p1", { type: "resolveChoice", allocation })
    assert(send({ self: 0, reserve: 5 }) !== null, "『このスピリット』への配分は受け付けない")
    assert(send({ reserve: 4 }) !== null, "合計が5個に足りない配分は受け付けない")
    assert(send({ reserve: 5, nowhere: 1 }) !== null, "置き先にない場所は受け付けない")
    assert(s.pendingChoice?.distributeCores !== undefined, "拒否された後も配分待ちのまま")
    assert(send({ reserve: 3, [other.instanceId]: 2 }) === null, "正しい配分は通る")
    assert((s.pendingChoice?.options ?? []).some((o) => o.startsWith("コア")), "置くコアの数の選択待ちが立つ（ステップ2）")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "コア2個（Lv1）" }) === null, "置くコアは2個")
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === TARGET)
    assert(summoned !== undefined && summoned.cores === 2, `セイリュービはコア2個（実際: ${String(summoned?.cores)}）`)
    assert(s.players.p1.reserve === 1 && other.cores === 3, `リザーブ1・既存スピリット+2（実際: ${String(s.players.p1.reserve)}・${String(other.cores)}）`)
    assert(s.players.p1.trashCores === 0, "トラッシュのコアは使い切った")
}

console.log("すべてのチェックに合格しました 🎉（part351）")
