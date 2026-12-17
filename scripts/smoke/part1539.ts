// smoke パート1539（BSC20_24 u24：BSC22-094 グラン・ドルバルカン。pay の endBattle・activatedPayResolvable の placeCores 残量判定・ifSoulCorePlaced による回復）
import {
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbilities } from "../../shared/rules/activation"
import { soulCoreInReserve, soulCoreInTrash } from "../../server/src/logic/soulCore"

const DORU = "BSC22-094" // グラン・ドルバルカン（白・スピリット・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const HELIOS = "BS11-007" // 輝龍皇ヘリオスドラゴン（赤・スピリット・コスト6・バトル終了時任意誘発）

console.log("=== 前提: カードの機械確認 ===")
{
    const doru = getCard(DORU)
    assert(doru.name === "グラン・ドルバルカン" && doru.type === "spirit" && doru.colors.includes("white") && doru.cost === 5, "DORUは白コスト5スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(HELIOS).name === "輝龍皇ヘリオスドラゴン" && getCard(HELIOS).cost === 6, "HELIOSは赤コスト6・バトル終了時効果持ち")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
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

// p2 がアタックし、p1 のグラン・ドルバルカンでブロックした直後のフラッシュ②（優先権 p1）を作る
function setupBlockedFlash(seed: string, interactive: boolean, p1Reserve: number, soulZone: "reserve" | "trash"): {
    s: GameState
    doru: ReturnType<typeof createInstance>
    attacker: ReturnType<typeof createInstance>
} {
    const s = game(seed, interactive)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const attacker = put(s, "p2", VANILLA, 1) // Lv1 BP1000（BP比較すると破壊される側）
    const doru = put(s, "p1", DORU, 1) // Lv1 BP4000
    s.players.p1.reserve = p1Reserve
    s.players.p1.trashCores = 0
    enableSoulCore(s, { zone: soulZone })
    // enableSoulCore は指定ゾーンのコアを +1 しない（既存コアのうち1個をソウルコア扱い）ため、整合を確かめておく
    assert(assertSoulCoreConsistent(s) === null, "初期配置のソウルコア整合性OK")

    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "p2がアタック宣言")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ① p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ① p2パス")
    assert(handleAction(s, "p1", { type: "block", instanceId: doru.instanceId }) === null, "p1がグラン・ドルバルカンでブロック")
    assert(doru.isRested, "ブロックしたグラン・ドルバルカンは疲労状態")
    assert(s.battle !== null && s.isFlashTiming && s.priorityPlayer === "p1", "ブロック後のフラッシュ②（p1優先権）")
    return { s, doru, attacker }
}

console.log("=== 1. 動く：対話あり・通常1＋ソウル1でソウルコアを含める → 自身回復＋破壊されずバトル終了 ===")
{
    const { s, doru, attacker } = setupBlockedFlash("bsc22-094-case1", true, 2, "reserve")
    const abilities = activatableAbilities(s, "p1", doru)
    assert(abilities.some((a) => a.effectId === "BSC22-094-e1"), "共有層でも起動可能と判定される")

    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: doru.instanceId, effectId: "BSC22-094-e1" }) === null, "起動受理")
    assert(
        s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("[ソウルコア]を含める")),
        "通常コアとソウルコアが両方あるため選択待ちが出る",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "ソウルコアを含めるを選択")

    assert(s.pendingChoice === null, "選択が完了した")
    assert(s.battle === null, "ただちにバトルが終了した")
    assert(s.players.p1.field.spirits.includes(doru) && s.players.p2.field.spirits.includes(attacker), "BP比較を飛ばしどちらも破壊されない（Q11763）")
    assert(soulCoreInTrash(s.players.p1), "ソウルコアがトラッシュへ置かれた")
    assert(s.players.p1.reserve === 1 && s.players.p1.trashCores === 1, `リザーブ1・トラッシュ1（実測: r=${s.players.p1.reserve}, t=${s.players.p1.trashCores}）`)
    assert(!doru.isRested, "ソウルコアをトラッシュへ置いたのでグラン・ドルバルカンが回復した")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")
}

console.log("=== 2. 動く：リザーブがソウルコア1個のみ → 聞かずに移動＋自身回復＋バトル終了 ===")
{
    const { s, doru, attacker } = setupBlockedFlash("bsc22-094-case2", true, 1, "reserve")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: doru.instanceId, effectId: "BSC22-094-e1" }) === null, "起動受理")
    assert(s.pendingChoice === null, "通常コア0なので聞かずにソウルコアを含める")
    assert(s.battle === null, "ただちにバトルが終了した")
    assert(s.players.p1.field.spirits.includes(doru) && s.players.p2.field.spirits.includes(attacker), "どちらも破壊されない")
    assert(soulCoreInTrash(s.players.p1), "ソウルコアがトラッシュへ置かれた")
    assert(s.players.p1.reserve === 0 && s.players.p1.trashCores === 1, "リザーブ0・トラッシュ1")
    assert(!doru.isRested, "グラン・ドルバルカンが回復した")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")
}

console.log("=== 3. 動かない：対話ありでソウルコアを残す → バトル終了するが回復しない ===")
{
    const { s, doru, attacker } = setupBlockedFlash("bsc22-094-case3", true, 2, "reserve")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: doru.instanceId, effectId: "BSC22-094-e1" }) === null, "起動受理")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]は残す" }) === null, "ソウルコアを残すを選択")
    assert(s.battle === null, "バトルは終了した")
    assert(s.players.p1.field.spirits.includes(doru) && s.players.p2.field.spirits.includes(attacker), "どちらも破壊されない")
    assert(soulCoreInReserve(s.players.p1), "ソウルコアはリザーブに残っている")
    assert(doru.isRested, "通常コアを置いただけなので回復しない")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")
}

console.log("=== 4. 動かない：ソウルコアが元からトラッシュにあり通常コア1個を置く → 回復しない ===")
{
    const s = game("bsc22-094-case4", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const attacker = put(s, "p2", VANILLA, 1)
    const doru = put(s, "p1", DORU, 1)
    s.players.p1.reserve = 2
    s.players.p1.trashCores = 0
    enableSoulCore(s, { zone: "trash" })
    assert(s.players.p1.reserve === 1 && s.players.p1.trashCores === 1 && soulCoreInTrash(s.players.p1), "初期状態：リザーブ通常1・トラッシュにソウルコア1")
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p1", { type: "block", instanceId: doru.instanceId }) === null, "ブロック")

    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: doru.instanceId, effectId: "BSC22-094-e1" }) === null, "起動受理")
    assert(s.pendingChoice === null, "リザーブにソウルコアが無いので選択待ちは出ない")
    assert(s.battle === null, "バトルは終了した")
    assert(doru.isRested, "ソウルコアは元からトラッシュにあったため回復しない")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")
}

console.log("=== 5. 動かない：リザーブ0／バトル外／バトル非参加（サーバー拒否と共有層の一致） ===")
{
    // 5a: リザーブ0個（バトル中・フラッシュ②）
    const { s: s0, doru: doru0 } = setupBlockedFlash("bsc22-094-case5a", false, 1, "reserve")
    s0.players.p1.reserve = 0
    s0.players.p1.trashCores = 1
    s0.players.p1.soulCore = { zone: "trash" }
    assert(activatableAbilities(s0, "p1", doru0).length === 0, "リザーブ0なら共有層でも起動不可")
    assert(handleAction(s0, "p1", { type: "activateAbility", instanceId: doru0.instanceId, effectId: "BSC22-094-e1" }) !== null, "リザーブ0ならサーバーも拒否")

    // 5b: バトル外（自分のメインステップ）
    const sMain = game("bsc22-094-case5b", false)
    sMain.turnPlayer = "p1"
    sMain.phase = "main"
    const doruMain = put(sMain, "p1", DORU, 1)
    assert(activatableAbilities(sMain, "p1", doruMain).length === 0, "メインステップ（バトル外）では共有層でも起動不可")
    assert(handleAction(sMain, "p1", { type: "activateAbility", instanceId: doruMain.instanceId, effectId: "BSC22-094-e1" }) !== null, "メインステップではサーバーも拒否")

    // 5c: バトル非参加（別の自分のスピリットがアタック中）
    const sOther = game("bsc22-094-case5c", false)
    sOther.turnPlayer = "p1"
    sOther.phase = "attack"
    const otherAttacker = put(sOther, "p1", VANILLA, 1)
    const doruBench = put(sOther, "p1", DORU, 1)
    assert(handleAction(sOther, "p1", { type: "attack", instanceId: otherAttacker.instanceId }) === null, "別スピリットでアタック")
    assert(handleAction(sOther, "p2", { type: "pass" }) === null, "p2パスでp1にフラッシュ優先権")
    assert(sOther.priorityPlayer === "p1", "p1がフラッシュ優先権を持つ")
    assert(activatableAbilities(sOther, "p1", doruBench).length === 0, "バトル非参加なら共有層でも起動不可")
    assert(handleAction(sOther, "p1", { type: "activateAbility", instanceId: doruBench.instanceId, effectId: "BSC22-094-e1" }) !== null, "バトル非参加ならサーバーも拒否")
}

console.log("=== 6. 処理順（中断またぎ）：バトル終了時の効果確認時点ではまだ疲労状態、再開後に回復 ===")
{
    const s = game("bsc22-094-case6", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const helios = put(s, "p2", HELIOS, 1)
    const doru = put(s, "p1", DORU, 1)
    s.players.p1.reserve = 2
    s.players.p1.trashCores = 0
    enableSoulCore(s, { zone: "reserve" })
    assert(handleAction(s, "p2", { type: "attack", instanceId: helios.instanceId }) === null, "ヘリオスドラゴンでアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ① p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ① p2パス")
    assert(handleAction(s, "p1", { type: "block", instanceId: doru.instanceId }) === null, "グラン・ドルバルカンでブロック（疲労）")
    assert(doru.isRested, "ブロック直後は疲労状態")

    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: doru.instanceId, effectId: "BSC22-094-e1" }) === null, "フラッシュ②で起動受理")
    assert(
        s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.includes("[ソウルコア]を含める")),
        "ソウルコアを含めるか選択待ち",
    )
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "ソウルコアを含めてトラッシュへ置く")

    // バトル終了時の効果（BS11-007）の確認で中断した時点では、まだバトル終了しておらず、ドルバルカンも疲労のまま
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "バトル終了時の効果（ヘリオスドラゴン）の確認で中断している")
    assert(s.battle !== null, "中断時点ではまだバトル中")
    assert(soulCoreInTrash(s.players.p1), "ソウルコアは既にトラッシュに置かれている")
    assert(doru.isRested, "バトル終了時の効果を見た時点ではまだ疲労状態（先に回復していない）")

    // バトル終了時の効果の確認をスキップして再開 → バトル終了が完了し、その後で回復する
    const declineOpt = s.pendingChoice?.options?.find((o) => o.includes("しない") || o.includes("いいえ"))
    assert(
        handleAction(s, "p2", declineOpt !== undefined ? { type: "resolveChoice", option: declineOpt } : { type: "resolveChoice" }) === null,
        "バトル終了時の効果の確認に返答して再開",
    )
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(s.battle === null, "バトル終了が完了した")
    assert(!doru.isRested, "バトル終了の後にグラン・ドルバルカンが回復した")
    assert(s.players.p1.field.spirits.includes(doru), "グラン・ドルバルカンは破壊されていない")
    assert(s.players.p2.field.spirits.includes(helios), "ヘリオスドラゴンも破壊されていない")
    assert(assertSoulCoreConsistent(s) === null, "ソウルコア整合性OK")
}

summary()
