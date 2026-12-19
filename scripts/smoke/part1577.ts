// smoke パート1577（BS36-X02 辰の十二神皇ウロヴォリアス：【封印】【呪縛】と③のライフボイド。STAGE4_KEYWORDS.md・BS36_QA.md Q5937-Q5941）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    endTurn,
    fireSummonTrigger,
    getCard,
    handleAction,
    hasKeyword,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { coreZoneChoiceId } from "../../shared/rules"

const TARGET = "BS36-X02" // 辰の十二神皇ウロヴォリアス（紫・スピリット・コスト7・神皇/死竜）
const SHINOU = "BS38-X05" // 子の十二神皇マウチュー（黄・スピリット・コスト2・神皇）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "辰の十二神皇ウロヴォリアス" && getCard(TARGET).type === "spirit", "TARGETは辰の十二神皇ウロヴォリアス")
    assert(getCard(SHINOU).name === "子の十二神皇マウチュー" && getCard(SHINOU).family.includes("神皇"), "SHINOUは系統：神皇")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(hasKeyword(TARGET, "fuuin"), "【封印】を持つ")
    assert(hasKeyword(TARGET, "jubaku"), "【呪縛】を持つ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function answerConfirm(s: GameState, accept: boolean): void {
    assert(s.pendingChoice?.kind === "option", `確認待ちが出ている（実際: ${s.pendingChoice?.kind}）`)
    const choice = s.pendingChoice!
    const opt = choice.options?.[0]
    handleAction(s, choice.pid, accept && opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
}

console.log("=== 1. ①【封印】召喚時：リザーブのソウルコアをライフへ置ける／断れる ===")
{
    const s = game("fuuin-yes", false)
    const me = put(s, "p1", TARGET, 1)
    s.players.p1.life = 5
    s.players.p1.reserve = 4
    s.players.p1.soulCore = { zone: "reserve" }
    fireSummonTrigger(s, "p1", me)
    assert((s.players.p1.soulCore as { zone: string }).zone === "life", "召喚時【封印】でソウルコアがライフへ移る")
    assert(s.players.p1.life === 6 && s.players.p1.reserve === 3, "ライフ+1・リザーブ-1")

    const s2 = game("fuuin-no", true)
    const me2 = put(s2, "p1", TARGET, 1)
    s2.players.p1.life = 5
    s2.players.p1.reserve = 4
    s2.players.p1.soulCore = { zone: "reserve" }
    fireSummonTrigger(s2, "p1", me2)
    answerConfirm(s2, false)
    assert(s2.players.p1.soulCore.zone === "reserve", "【封印】を断るとソウルコアはリザーブに残る")
    assert(s2.players.p1.life === 5 && s2.players.p1.reserve === 4, "ライフ・リザーブ変化なし")
}

console.log("=== 2. ②【封印中】【呪縛】相手の全7ステップで確認・コア前(Q5938)・リフレッシュ前(Q5939) ===")
{
    const s = game("jubaku-7steps", true)
    put(s, "p1", TARGET, 1)
    s.players.p1.soulCore = { zone: "life" }
    s.players.p2.reserve = 5
    s.players.p2.trashCores = 0
    const oppSp = put(s, "p2", VANILLA, 2)
    oppSp.isRested = true

    const seenPhases: string[] = []

    // p1 のターン終了 → p2 のターン開始（start / core / draw / refresh / main）
    endTurn(s)

    // 1) start
    assert(s.phase === "start" && s.pendingChoice?.kind === "option", "スタートステップ開始時に【呪縛】の確認が出る")
    seenPhases.push(s.phase)
    answerConfirm(s, false)

    // 2) core（ボイドからリザーブに置く前：Q5938）
    assert(s.phase === "core" && s.pendingChoice?.kind === "option", "コアステップ開始時（コア置き前）に【呪縛】の確認が出る")
    assert(s.players.p2.reserve === 5, "Q5938: ボイドからコアを置く前なので相手リザーブはまだ5個")
    seenPhases.push(s.phase)
    answerConfirm(s, true)
    assert(s.pendingChoice?.kind === "target", "取り元の選択待ち（リザーブ／スピリット）が出る")
    const reserveChoice = coreZoneChoiceId("reserve", "p2")
    assert(s.pendingChoice!.candidates.includes(reserveChoice), "候補に相手リザーブが含まれる")
    handleAction(s, s.pendingChoice!.pid, { type: "resolveChoice", instanceId: reserveChoice })
    // コアステップ本体で +1 されたあと、ドローステップの確認で止まる
    assert(s.players.p2.trashCores === 1, "相手リザーブから1個トラッシュへ置かれた")
    assert(s.players.p2.reserve === 5, "5→(呪縛で-1)4→(コアステップで+1)5になっている")

    // 3) draw
    assert(s.phase === "draw" && s.pendingChoice?.kind === "option", "ドローステップ開始時に【呪縛】の確認が出る")
    seenPhases.push(s.phase)
    answerConfirm(s, false)

    // 4) refresh（トラッシュのコアを戻す前：Q5939）
    assert(s.phase === "refresh" && s.pendingChoice?.kind === "option", "リフレッシュステップ開始時（コア戻し前）に【呪縛】の確認が出る")
    assert(s.players.p2.trashCores === 1, "Q5939: リフレッシュのコア戻し前なのでトラッシュにまだ1個残っている")
    assert(oppSp.isRested === true, "Q5939: まだ回復前なので相手スピリットは疲労状態")
    seenPhases.push(s.phase)
    answerConfirm(s, true)
    assert(s.pendingChoice?.kind === "target", "リフレッシュ前の【呪縛】で取り元選択が出る")
    assert(s.pendingChoice!.candidates.includes(oppSp.instanceId), "候補に相手スピリットが含まれる")
    handleAction(s, s.pendingChoice!.pid, { type: "resolveChoice", instanceId: oppSp.instanceId })
    // 選んだスピリットのコア1個がトラッシュへ置かれ、その直後のリフレッシュ本体で元の1個と合わせて2個ともリザーブへ戻る
    assert(oppSp.cores === 1, "相手スピリットのコアが2→1になった")
    assert(!oppSp.isRested, "リフレッシュ本体で相手スピリットは回復した")
    assert(s.players.p2.trashCores === 0, "Q5939: リフレッシュ前に置いたコアもそのリフレッシュで戻るのでトラッシュは0")
    assert(s.players.p2.reserve === 7, "Q5939: 5 + 元トラッシュ1 + 呪縛で置いた1 = 7個に増える")

    // 5) main
    assert(s.phase === "main" && s.pendingChoice?.kind === "option", "メインステップ開始時に【呪縛】の確認が出る")
    seenPhases.push(s.phase)
    answerConfirm(s, false)
    assert(s.pendingChoice === null, "メインステップの確認後、通常進行に戻る")

    // 6) attack
    handleAction(s, "p2", { type: "nextPhase" })
    assert(s.phase === "attack" && s.pendingChoice?.kind === "option", "アタックステップ開始時に【呪縛】の確認が出る")
    seenPhases.push(s.phase)
    answerConfirm(s, false)
    assert(s.pendingChoice === null, "アタックステップの確認後、通常進行に戻る")

    // 7) end
    handleAction(s, "p2", { type: "endTurn" })
    assert(s.phase === "end" && s.pendingChoice?.kind === "option", "エンドステップ開始時に【呪縛】の確認が出る")
    seenPhases.push(s.phase)
    answerConfirm(s, false)

    assert(
        seenPhases.join(",") === "start,core,draw,refresh,main,attack,end",
        `Q5937: 相手の全7ステップで確認が出た（実際: ${seenPhases.join(",")}）`,
    )
}

console.log("=== 3. ②【呪縛】不成立：自分のターンには出ない／封印していなければ出ない ===")
{
    // 自分のターン（p1 に封印中の BS36-X02 がいて、p1 のターン開始〜アタック〜エンドを通す）
    const s = game("jubaku-own-turn", true)
    put(s, "p1", TARGET, 1)
    s.players.p1.soulCore = { zone: "life" }
    runTurnStart(s)
    assert(s.turnPlayer === "p1" && s.phase === "main" && s.pendingChoice === null, "自分のターン開始〜メインで【呪縛】は出ない")
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack" && s.pendingChoice === null, "自分のアタックステップで【呪縛】は出ない")
    // 自分のエンドステップを通り抜けて相手ターンに入る（相手スタートステップではじめて確認が出る）
    handleAction(s, "p1", { type: "endTurn" })
    assert(s.turnPlayer === "p2" && s.phase === "start" && s.pendingChoice?.kind === "option", "自分のエンドステップでは出ず、相手のスタートステップで初めて確認が出る")

    // 封印していない（ソウルコアがリザーブにある）
    const s2 = game("jubaku-unsealed", true)
    put(s2, "p1", TARGET, 1)
    s2.players.p1.soulCore = { zone: "reserve" }
    endTurn(s2)
    assert(s2.turnPlayer === "p2" && s2.phase === "main" && s2.pendingChoice === null, "封印していなければ相手の開始〜メインで【呪縛】は出ない")
    handleAction(s2, "p2", { type: "nextPhase" })
    assert(s2.phase === "attack" && s2.pendingChoice === null, "封印していなければ相手のアタックステップでも出ない")
    handleAction(s2, "p2", { type: "endTurn" })
    assert(s2.turnPlayer === "p1" && s2.phase === "main" && s2.pendingChoice === null, "封印していなければ相手のエンドステップでも出ない")
}

console.log("=== 4. ③ Lv2･Lv3『自分のターン』神皇の破壊・消滅で相手ライフをボイドへ ===")
{
    // 同時破壊（2体 → ライフ2個ボイド）
    const s = game("e3-destroy-2", false)
    const me = put(s, "p1", TARGET, 2) // Lv2
    const ally = put(s, "p1", SHINOU, 1)
    s.players.p2.life = 5
    s.players.p2.reserve = 4
    s.players.p2.soulCore = { zone: "reserve" }
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: me.instanceId }, { pid: "p1", instanceId: ally.instanceId }], { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p2.life === 3, "神皇2体の同時破壊で相手ライフが5→3（2個減少）")
    assert(s.players.p2.reserve === 4, "ボイドへ置かれたので相手リザーブは増えない")

    // 相手による消滅でも発火する
    const s2 = game("e3-vanish", false)
    put(s2, "p1", TARGET, 2) // Lv2
    const ally2 = put(s2, "p1", SHINOU, 1)
    s2.players.p2.life = 5
    s2.players.p2.reserve = 4
    s2.players.p2.soulCore = { zone: "reserve" }
    resolveAction(s2, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, ally2.instanceId, undefined, undefined, "magic")
    assert(s2.players.p2.life === 4, "神皇1体の消滅で相手ライフが5→4")
    assert(s2.players.p2.reserve === 4, "ボイドへ置かれたので相手リザーブは増えない")
}

console.log("=== 5. ③ Q5940・Q5941：相手ライフのソウルコアはボイドに置けず選べない ===")
{
    // Q5940: 相手ライフがソウルコア1個だけ → 減らない
    const s = game("e3-soul-only", false)
    const me = put(s, "p1", TARGET, 2) // Lv2
    s.players.p2.life = 1
    s.players.p2.soulCore = { zone: "life" }
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p2.life === 1, "Q5940: 相手ライフがソウルコア1個だけなら減らない")
    assert(s.players.p2.soulCore.zone === "life", "Q5940: ソウルコアはライフに残る")

    // Q5941: 相手ライフに通常コア1個＋ソウルコア1個 → 選択確認なしで通常コアだけボイドへ
    const s2 = game("e3-soul-mixed", true)
    const me2 = put(s2, "p1", TARGET, 2) // Lv2
    s2.players.p2.life = 2
    s2.players.p2.reserve = 4
    s2.players.p2.soulCore = { zone: "life" }
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.pendingChoice === null, "Q5941: ソウルコアを含めるかの確認は出ない")
    assert(s2.players.p2.life === 1 && s2.players.p2.soulCore.zone === "life", "Q5941: 通常コア1個だけボイドへ置かれソウルコアが残る")
    assert(s2.players.p2.reserve === 4, "リザーブは増えない")
}

console.log("=== 6. ③ 不成立：Lv1／相手ターンでは発火しない ===")
{
    // Lv1
    const s = game("e3-lv1", false)
    const me = put(s, "p1", TARGET, 1) // Lv1
    s.players.p2.life = 5
    s.players.p2.soulCore = { zone: "reserve" }
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p2.life === 5, "Lv1では③は発火しない")

    // 相手ターン
    const s2 = game("e3-opp-turn", false)
    const me2 = put(s2, "p1", TARGET, 2) // Lv2
    s2.turnPlayer = "p2"
    s2.players.p2.life = 5
    s2.players.p2.soulCore = { zone: "reserve" }
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p2.life === 5, "相手ターンでは③は発火しない")
}

console.log("すべてのチェックに合格しました 🎉（part1577）")
