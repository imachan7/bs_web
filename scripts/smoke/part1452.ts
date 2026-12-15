// smoke パート1452（SD31-009 風魔上忍ハイウインド Lv2 バトル終了時バウンス＋手札バーストセット。bounce.ts returnOwnAsCost の戻せたときだけ recordMoved）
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

const HIWIND = "SD31-009" // 風魔上忍ハイウインド（緑・スピリット・コスト6・Lv2 コア3 BP6000）
const BURST_CARD = "SD31-014" // 千枚手裏剣（緑・マジック・コスト4・Sバースト持ち）
const BIG_VANILLA = "BS01-008" // メタルバーン（赤・スピリット・コスト3・Lv3 コア8 BP8000）
const NO_BOUNCE = "BS16-012" // 金狐角（紫・スピリット・コスト3・自アタックステップ中スピリットすべて手札に戻らない）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HIWIND).name === "風魔上忍ハイウインド" && getCard(HIWIND).type === "spirit", "HIWINDは風魔上忍ハイウインド")
    assert(getCard(BURST_CARD).name === "千枚手裏剣" && getCard(BURST_CARD).type === "magic", "BURST_CARDは千枚手裏剣")
    assert(getCard(BIG_VANILLA).name === "メタルバーン" && getCard(BIG_VANILLA).cost === 3, "BIG_VANILLAはメタルバーン")
    assert(getCard(NO_BOUNCE).name === "金狐角" && getCard(NO_BOUNCE).type === "spirit", "NO_BOUNCEは金狐角")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [BURST_CARD]
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle && !s.pendingChoice) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. 動く場面：Lv2 でアタック→バトル終了時に手札へ戻し、手札のバースト持ち（戻した自身も含む）をセットできる ===")
{
    const s = game("sd31-009-ok")
    const hiwind = put(s, "p1", HIWIND, 3) // Lv2
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: hiwind.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    // バトル終了時：手札に戻すかの任意確認
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "手札に戻す確認が出る")
    const confirmOpt = s.pendingChoice?.options?.[0]
    assert(confirmOpt !== undefined, "承認の選択肢がある")
    handleAction(s, "p1", { type: "resolveChoice", option: confirmOpt! })

    // 自身が手札に戻り、手札にあるバースト持ち（自身も含む）をセットする選択が出る
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === hiwind.instanceId), "ハイウインドが場から離れている")
    assert(s.players.p1.hand.includes(HIWIND), "ハイウインドが手札に戻っている")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "バーストセットのカード選択が出る")
    const selfIdx = s.players.p1.hand.indexOf(HIWIND)
    assert(s.pendingChoice?.cardIndices?.includes(selfIdx) === true, "戻したハイウインド自身もセット候補に含まれる")

    handleAction(s, "p1", { type: "resolveChoice", cardIndex: selfIdx })
    assert(s.players.p1.burst === HIWIND, "戻したハイウインド自身をバーストにセットできた")
    assert(s.pendingChoice === null, "選択待ちが残っていない")
}

console.log("=== 2. 動かない場面：バトルで破壊されて場にいない→戻せないのでセットの選択が出ない ===")
{
    const s = game("sd31-009-destroyed")
    const hiwind = put(s, "p1", HIWIND, 3) // Lv2 BP6000
    const blocker = put(s, "p2", BIG_VANILLA, 8) // Lv3 BP8000
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: hiwind.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    closeFlash(s)

    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === hiwind.instanceId), "ハイウインドはBP比べで破壊された")
    assert(s.players.p1.trashCards.includes(HIWIND), "ハイウインドはトラッシュにある")
    assert(s.pendingChoice === null, "破壊されて場にいないため、戻す確認もバーストセット選択も出ない")
    assert(s.players.p1.burst === null, "バーストはセットされていない")
}

console.log("=== 3. 動かない場面：バウンス禁止で手札に戻せなかった→戻っていないのでセットの選択が出ない ===")
{
    const s = game("sd31-009-bounce-denied")
    const hiwind = put(s, "p1", HIWIND, 3) // Lv2
    put(s, "p1", NO_BOUNCE, 1) // 自分のアタックステップ中、スピリットすべて手札に戻らない
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: hiwind.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "手札に戻す確認が出る")
    const confirmOpt = s.pendingChoice?.options?.[0]
    assert(confirmOpt !== undefined, "承認の選択肢がある")
    handleAction(s, "p1", { type: "resolveChoice", option: confirmOpt! })

    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === hiwind.instanceId), "バウンス禁止でハイウインドは場に残る")
    assert(!s.players.p1.hand.includes(HIWIND), "ハイウインドは手札に戻っていない")
    assert(s.pendingChoice === null, "戻せなかったのでバーストセットの選択が出ない")
    assert(s.players.p1.burst === null, "バーストはセットされていない")
}

console.log("すべてのチェックに合格しました 🎉（part1452）")
