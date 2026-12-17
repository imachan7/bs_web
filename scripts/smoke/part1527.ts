// smoke パート1527（BS32-024 甲蛾忍ルニヘル／BS27-053 シュバリアン・ハスキー：ボイドから自身にコアを置く）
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

const RUNIHERU = "BS32-024" // 甲蛾忍ルニヘル（緑・スピリット・コスト5）
const HUSKY = "BS27-053" // シュバリアン・ハスキー（緑・アルティメット・コスト4）
const TRAIN = "BS26-049" // 電神皇トレイン（白・アルティメット・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RUNIHERU).name === "甲蛾忍ルニヘル" && getCard(RUNIHERU).type === "spirit" && getCard(RUNIHERU).cost === 5, "BS32-024は甲蛾忍ルニヘル")
    assert(getCard(HUSKY).name === "シュバリアン・ハスキー" && getCard(HUSKY).type === "ultimate" && getCard(HUSKY).cost === 4, "BS27-053はシュバリアン・ハスキー")
    assert(getCard(TRAIN).name === "電神皇トレイン" && getCard(TRAIN).type === "ultimate" && getCard(TRAIN).cost === 5, "BS26-049は電神皇トレイン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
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
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. ルニヘル Lv1 アタック時：ボイドからコア1個を自身に置く（非対話） ===")
{
    const s = game("runiheru_attack")
    const me = put(s, "p1", RUNIHERU, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.cores === 2, `ルニヘル: アタック時でコアが2個になる（実際${me.cores}個）`)
}

console.log("=== 2. ルニヘル Lv2 アタック時：対話ありでもコア1個を自身に置く ===")
{
    const s = game("runiheru_attack_interactive", true)
    const me = put(s, "p1", RUNIHERU, 2)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    // 起導（任意）の発動確認が出たら断る。順序の質問が出たら先頭を選ぶ
    for (let i = 0; i < 5 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.optional) handleAction(s, pc.pid, { type: "resolveChoice" })
        else if (pc.kind === "option") handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else break
    }
    assert(me.cores === 3, `ルニヘル対話: アタック時でコアが3個になる（実際${me.cores}個）`)
}

console.log("=== 3. ハスキー Lv4 アタック時 Uトリガーヒット：ボイドからコア2個を自身に置く ===")
{
    const s = game("husky_utrigger")
    // Lv4 はコア3個（levels を機械確認せず実データに合わせる前提は下の assert で担保）
    const lv4 = getCard(HUSKY).levels.find((l) => l.level === 4)
    assert(lv4 !== undefined, "ハスキーにLv4がある")
    const me = put(s, "p1", HUSKY, lv4!.cores)
    const before = me.cores
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(me.cores === before + 2, `ハスキー: Uトリガーヒットでコアが2個増える（実際${me.cores}個）`)
}

console.log("=== 4. トレイン Lv4 ブロック時 Uトリガーヒット：ボイドからコア1個を自身に置く ===")
{
    const s = game("train_utrigger")
    const lv4 = getCard(TRAIN).levels.find((l) => l.level === 4)
    assert(lv4 !== undefined, "トレインにLv4がある")
    const me = put(s, "p2", TRAIN, lv4!.cores)
    const atk = put(s, "p1", VANILLA, 1)
    const before = me.cores
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: me.instanceId })
    assert(me.cores === before + 1, `トレイン: Uトリガーヒットでコアが1個増える（実際${me.cores}個）`)
}

console.log("すべてのチェックに合格しました 🎉（part1527）")
