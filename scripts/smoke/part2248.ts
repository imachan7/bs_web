// smoke パート2248（CB10-029・CB10-030・CB12-009：F1012-11 / F1012-12 / F1012-28）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { isBurstSetImmune } from "../../shared/rules/level"
import { applyDeclaredBursts, declareDiscardedBurst, fireEventBursts } from "../../server/src/logic/keywords/burst"

const NECROM = "CB10-029" // 仮面ライダーネクロム（紫・スピリット・コスト6）
const PISCES = "CB10-030" // ピスケス・ゾディアーツ（紫・スピリット・コスト6）
const ME_GINOGA = "CB12-009" // メ・ギノガ・デ（紫・スピリット・コスト4）
const FOURZE = "SD42-CP04" // 仮面ライダーフォーゼ ベースステイツ（赤・スピリット・コスト5）
const BURST_BAN = "BS44-034" // Lv2アタック時：相手はバーストを発動できない
const SET_BURST = "BS44-012" // 自分のライフ減少後バースト
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MAGIC_DESTROY = "BS01-121" // フレイムダンス（フラッシュ：BP4000以下破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(NECROM).name === "仮面ライダーネクロム" && getCard(NECROM).type === "spirit", "CB10-029")
    assert(getCard(PISCES).name === "ピスケス・ゾディアーツ" && getCard(PISCES).type === "spirit", "CB10-030")
    assert(getCard(ME_GINOGA).name === "メ・ギノガ・デ" && getCard(ME_GINOGA).type === "spirit", "CB12-009")
    assert(getCard(FOURZE).name.includes("フォーゼ") && getCard(FOURZE).type === "spirit", "SD42-CP04")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002")
    assert(getCard(MAGIC_DESTROY).type === "magic", "BS01-121")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "purple" })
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

function closeFlash(s: GameState): void {
    for (let i = 0; i < 4 && s.isFlashTiming && !s.pendingChoice; i++) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "pass")
    }
}

console.log("=== 1a. CB10-029 動く: トラッシュからライフ減少後バースト発動→コア2個分け除き→召喚 ===")
{
    const s = game("cb10-029-ok")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const atk = put(s, "p1", VANILLA, 3)
    const ally = put(s, "p1", VANILLA, 2)
    s.players.p2.trashCards.push(NECROM)
    const p1ResBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ減少")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === NECROM), "CB10-029がトラッシュからバースト発動し召喚された")
    assert(!s.players.p2.trashCards.includes(NECROM), "発動したCB10-029がトラッシュから移動した")
    assert(s.players.p1.reserve === p1ResBefore + 2, `相手スピリットからコア2個がリザーブへ（actual=${s.players.p1.reserve - p1ResBefore}）`)
    assert(atk.cores + ally.cores === 3, `相手スピリットの合計コアが5→3（actual=${atk.cores + ally.cores}）`)
    assert((s.players.p2.usedOncePerGameNames ?? []).includes("仮面ライダーネクロム"), "ゲーム中1回の記録が残った")

    // 1b. Q13877: 同名の2枚目はゲーム中2回目は発動できない
    s.players.p2.trashCards.push(NECROM)
    const atk2 = put(s, "p1", VANILLA, 2)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "2回目アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "2回目ライフ減少")
    assert(s.players.p2.field.spirits.filter((sp) => sp.cardId === NECROM).length === 1, "Q13877: 同名2枚目は発動しない")
    assert(s.players.p2.trashCards.includes(NECROM), "2枚目はトラッシュに残る")

    // 1c. Q13878: 相手が使った後でも自分は使える
    s.turnPlayer = "p2"
    s.phase = "attack"
    const p2Atk = put(s, "p2", VANILLA, 2)
    s.players.p1.trashCards.push(NECROM)
    assert(handleAction(s, "p2", { type: "attack", instanceId: p2Atk.instanceId }) === null, "p2アタック")
    closeFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "p1ライフ減少")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === NECROM), "Q13878: 相手が使用済みでも自分のCB10-029は発動できる")
}

console.log("=== 1c'. CB10-029: 別のカードの効果で発動しても、ゲーム中1回の権利は使わない ===")
{
    const s = game("cb10-029-by-other")
    s.players.p2.trashCards.push(NECROM)
    assert(declareDiscardedBurst(s, "p2", NECROM), "破棄されたバーストとして宣言できる")
    assert(!(s.players.p2.usedOncePerGameNames ?? []).includes("仮面ライダーネクロム"), "自身の効果の回数は減らない")
}

console.log("=== 1d. CB10-029 動かない: 条件違い・手札・デッキからは発動しない ===")
{
    const s = game("cb10-029-wrong", true)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.trashCards.push(NECROM)
    // アタック宣言時点（ライフ減少ではない）では聞かれない
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(s.pendingChoice === null, "条件違い（アタック時）では聞かれない")

    // 手札・デッキにあるだけではライフ減少でも発動しない
    const s2 = game("cb10-029-hand-deck", true)
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    const atk2 = put(s2, "p1", VANILLA, 1)
    s2.players.p2.hand.push(NECROM)
    s2.players.p2.deck.push(NECROM)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "アタック2")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフ減少2")
    assert(s2.pendingChoice === null, "手札・デッキからは発動しない")
}

console.log("=== 1e. CB10-029 Q13874: 相手の「バーストを発動できない」効果を受ける ===")
{
    const s = game("cb10-029-q13874", true)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const ban = put(s, "p1", BURST_BAN, 2) // Lv2: アタック中バースト発動不可
    s.players.p2.trashCards.push(NECROM)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ban.instanceId }) === null, "BS44-034アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ減少")
    assert(s.pendingChoice === null, "Q13874: 相手のバースト発動不可によりトラッシュからも発動できない")
    assert(s.players.p2.trashCards.includes(NECROM), "トラッシュに残る")
}

console.log("=== 1f. CB10-029 Q13876: セットバーストと同時成立時は宣言した順に解決 ===")
{
    const s = game("cb10-029-q13876", true)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const atk = put(s, "p1", VANILLA, 3)
    placeBurst(s, "p2", SET_BURST)
    s.players.p2.trashCards.push(NECROM)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフ減少")
    assert(
        s.pendingChoice?.kind === "option" &&
            s.pendingChoice.pid === "p2" &&
            s.pendingChoice.options?.some((o) => o.includes("セット済みのバースト")) === true &&
            s.pendingChoice.options?.some((o) => o.includes("トラッシュのバースト")) === true,
        `Q13876: 宣言順の選択が出る（options=${JSON.stringify(s.pendingChoice?.options)}）`,
    )
    // トラッシュのバーストを先に宣言する
    const trashOpt = s.pendingChoice?.options?.find((o) => o.includes("トラッシュのバースト")) ?? ""
    assert(handleAction(s, "p2", { type: "resolveChoice", option: trashOpt }) === null, "トラッシュ先を選択")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0] === "発動する", "トラッシュバーストの発動確認")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "トラッシュバーストを発動宣言")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0] === "発動する", "続いてセットバーストの発動確認")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "セットバーストを発動宣言")
    // 1つ目（CB10-029）の解決が先に始まる
    assert(s.pendingChoice !== null, "先に宣言したCB10-029の解決が開始する")
    assert(
        s.log.some((l) => l.includes("仮面ライダーネクロム") && l.includes("バースト")),
        "CB10-029の宣言ログがある",
    )
}

console.log("=== 1g. CB10-029-e2: Lv2・Lv3アタック時 疲労状態の相手スピリット1体破壊 ===")
{
    const s = game("cb10-029-e2-ok")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const necrom = put(s, "p1", NECROM, 3) // Lv2
    const rested = put(s, "p2", VANILLA, 1)
    rested.isRested = true
    const fresh = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: necrom.instanceId }) === null, "Lv2ネクロムアタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === rested.instanceId), "疲労状態の相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === fresh.instanceId), "回復状態の相手スピリットは破壊されない")

    // Lv1では破壊しない
    const sLv1 = game("cb10-029-e2-lv1")
    sLv1.turnPlayer = "p1"
    sLv1.phase = "attack"
    const necrom1 = put(sLv1, "p1", NECROM, 1) // Lv1
    const rested1 = put(sLv1, "p2", VANILLA, 1)
    rested1.isRested = true
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: necrom1.instanceId }) === null, "Lv1ネクロムアタック")
    assert(sLv1.players.p2.field.spirits.some((sp) => sp.instanceId === rested1.instanceId), "Lv1では疲労スピリットを破壊しない")
}

console.log("=== 2a. CB10-030 動く／動かない: フォーゼ/ゾディアーツがいる間だけ相手効果耐性（破棄されない） ===")
{
    const s = game("cb10-030-immune")
    placeBurst(s, "p2", PISCES)
    put(s, "p2", FOURZE, 1)
    assert(isBurstSetImmune(s, "p2", PISCES, "p1") === true, "フォーゼがいる間は相手の効果を受けない")
    assert(isBurstSetImmune(s, "p2", PISCES, "p2") === false, "from:opponentなので自分の効果は受ける")
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent" }, undefined, ["white"], "spirit")
    assert(s.players.p2.burst === PISCES, "フォーゼがいる間は相手の破棄効果で破棄されない")

    // ゾディアーツでも有効
    const sZod = game("cb10-030-zod")
    placeBurst(sZod, "p2", PISCES)
    put(sZod, "p2", PISCES, 1)
    assert(isBurstSetImmune(sZod, "p2", PISCES, "p1") === true, "ゾディアーツがいる間も相手の効果を受けない")

    // いないときは破棄される
    const sNo = game("cb10-030-no-immune")
    placeBurst(sNo, "p2", PISCES)
    put(sNo, "p2", VANILLA, 1)
    assert(isBurstSetImmune(sNo, "p2", PISCES, "p1") === false, "フォーゼ/ゾディアーツがいなければ耐性なし")
    resolveAction(sNo, "p1", null, { type: "discard", from: "burst", side: "opponent" }, undefined, ["white"], "spirit")
    assert(sNo.players.p2.burst === null && sNo.players.p2.trashCards.includes(PISCES), "いないときは相手の効果で破棄される")
}

console.log("=== 2b. CB10-030 動く／動かない: 相手アタック後発動の条件と、ライフ減少後の常時発動 ===")
{
    // フォーゼがいるとき：相手アタック後に発動して召喚
    const sAtkOk = game("cb10-030-atk-ok")
    sAtkOk.turnPlayer = "p1"
    sAtkOk.phase = "attack"
    const atk = put(sAtkOk, "p1", VANILLA, 1)
    put(sAtkOk, "p2", FOURZE, 1)
    placeBurst(sAtkOk, "p2", PISCES)
    assert(handleAction(sAtkOk, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "相手アタック")
    assert(sAtkOk.players.p2.field.spirits.some((sp) => sp.cardId === PISCES), "フォーゼがいれば相手アタック後に発動・召喚される")
    assert(sAtkOk.players.p2.burst === null, "バーストエリアが空になる")

    // フォーゼ/ゾディアーツがいないとき：アタック後には発動せず、ライフ減少後には発動する
    const sAtkNo = game("cb10-030-atk-no")
    sAtkNo.turnPlayer = "p1"
    sAtkNo.phase = "attack"
    const atkNo = put(sAtkNo, "p1", VANILLA, 1)
    put(sAtkNo, "p2", VANILLA, 1)
    placeBurst(sAtkNo, "p2", PISCES)
    assert(handleAction(sAtkNo, "p1", { type: "attack", instanceId: atkNo.instanceId }) === null, "相手アタック（条件なし）")
    assert(sAtkNo.players.p2.burst === PISCES, "フォーゼ/ゾディアーツがいなければアタック後には発動しない")
    closeFlash(sAtkNo)
    assert(handleAction(sAtkNo, "p2", { type: "takeLife" }) === null, "ライフ減少")
    assert(sAtkNo.players.p2.field.spirits.some((sp) => sp.cardId === PISCES), "ライフ減少後には条件なしでも発動・召喚される")
}

console.log("=== 2c. CB10-030 Q13880: アタック後に宣言したあと適用前に条件を失ったら元のセット状態に戻る ===")
{
    const s = game("cb10-030-q13880", false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const atk = put(s, "p1", VANILLA, 1)
    const fourze = put(s, "p2", FOURZE, 1)
    placeBurst(s, "p2", PISCES)
    // 宣言だけを行い（まだ applyDeclaredBursts を呼ばない）、解決前にフォーゼを破壊する（Q13880）
    fireEventBursts(s, [{ pid: "p2", event: "anySpiritAttacked", subject: { pid: "p1", cardId: atk.cardId }, colors: ["red"], targetInstanceId: atk.instanceId }])
    assert((s.declaredBursts ?? []).length === 1, "アタック後のバースト発動が宣言済み")
    assert(s.players.p2.burstRevealedCardId === PISCES, "宣言時点で公開されている")
    destroySpirit(s, "p2", fourze.instanceId)
    applyDeclaredBursts(s, true)
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === PISCES), "Q13880: 条件を失ったため召喚されない")
    assert(s.players.p2.burst === PISCES && s.players.p2.burstSet === true, "Q13880: セット状態に戻る")
    assert(s.players.p2.burstRevealedCardId === undefined, "Q13880: 非公開（未公開）に戻る")
    assert(s.log.some((l) => l.includes("セット状態に戻った")), "Q13880: セット状態に戻ったログがある")
}

console.log("=== 2d. CB10-030-e3: 召喚時 フォーゼ/ゾディアーツ1体につき1ドロー ===")
{
    const s = game("cb10-030-e3")
    s.turnPlayer = "p1"
    s.phase = "main"
    put(s, "p1", FOURZE, 1)
    put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [PISCES]
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "CB10-030を通常召喚")
    // 手札1枚減って、フォーゼ+自身（ピスケス・ゾディアーツ）の2体分で2枚ドロー → 1 - 1 + 2 = 2
    assert(s.players.p1.hand.length === handBefore - 1 + 2, `フォーゼ+自身で2枚ドロー（actual=${s.players.p1.hand.length}）`)
}

console.log("=== 3a. CB12-009 動く: 手札・トラッシュ両方から通常コスト（ソウルコア不要）でフラッシュ召喚＆ターン1回同名 ===")
{
    // 手札からフラッシュ召喚（ソウルコア無し）
    const sHand = game("cb12-009-hand")
    sHand.turnPlayer = "p1"
    sHand.phase = "attack"
    const atk = put(sHand, "p1", VANILLA, 1)
    sHand.players.p1.soulCore = null
    sHand.players.p1.reserve = 5 // コスト4 + 維持1 = 5
    sHand.players.p1.hand = [ME_GINOGA]
    sHand.players.p1.trashCards = [ME_GINOGA]
    assert(handleAction(sHand, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックでフラッシュ突入")
    assert(handleAction(sHand, "p2", { type: "pass" }) === null, "p2パス→p1優先権")
    assert(
        handleAction(sHand, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB12-009-e1" } }) === null,
        "手札から通常コストでフラッシュ召喚できる",
    )
    assert(sHand.players.p1.field.spirits.some((sp) => sp.cardId === ME_GINOGA), "手札から場に出た")
    assert(sHand.players.p1.hand.length === 1, "CB12-009-e2: 召喚時1ドローした")
    // Q14043: 同ターンにトラッシュの2枚目は出せない
    assert(!viewFor(sHand, { kind: "player", pid: "p1" }).trashSummonable?.includes(0), "Q14043: 同ターン2枚目はトラッシュ召喚ボタンが出ない")
    assert(handleAction(sHand, "p1", { type: "summonFromTrash", trashIndex: 0 }) !== null, "Q14043: 直接送信も断られる")

    // トラッシュからフラッシュ召喚（ソウルコア無し・通常コスト）
    const sTrash = game("cb12-009-trash")
    sTrash.turnPlayer = "p1"
    sTrash.phase = "attack"
    const atk2 = put(sTrash, "p1", VANILLA, 1)
    sTrash.players.p1.soulCore = null
    sTrash.players.p1.reserve = 5 // コスト4 + 維持1 = 5
    sTrash.players.p1.hand = []
    sTrash.players.p1.trashCards = [ME_GINOGA]
    assert(handleAction(sTrash, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "アタック2")
    assert(handleAction(sTrash, "p2", { type: "pass" }) === null, "p2パス2")
    assert(viewFor(sTrash, { kind: "player", pid: "p1" }).trashSummonable?.includes(0) === true, "トラッシュ召喚ボタンが出る")
    assert(handleAction(sTrash, "p1", { type: "summonFromTrash", trashIndex: 0 }) === null, "トラッシュから通常コストでフラッシュ召喚できる")
    assert(sTrash.players.p1.field.spirits.some((sp) => sp.cardId === ME_GINOGA), "トラッシュから場に出た")
    assert(sTrash.players.p1.reserve === 0, `通常コスト4+維持1=5を支払った（残=${sTrash.players.p1.reserve}）`)
    assert(sTrash.players.p1.hand.length === 1, "トラッシュからの召喚時にも1ドローした")
}

console.log("=== 3b. CB12-009 動かない: コスト不足・アタックステップ外はボタン非表示かつ直接送信拒否 ===")
{
    // コスト不足
    const sLow = game("cb12-009-low")
    sLow.turnPlayer = "p1"
    sLow.phase = "attack"
    const atk = put(sLow, "p1", VANILLA, 1)
    sLow.players.p1.soulCore = null
    sLow.players.p1.reserve = 4 // コスト4+維持1=5 に1足りない（場のスピリットはLv1で1コアのみ）
    sLow.players.p1.trashCards = [ME_GINOGA]
    assert(handleAction(sLow, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(sLow, "p2", { type: "pass" }) === null, "p2パス")
    assert(!viewFor(sLow, { kind: "player", pid: "p1" }).trashSummonable?.includes(0), "コア不足ならボタンが出ない")
    assert(handleAction(sLow, "p1", { type: "summonFromTrash", trashIndex: 0 }) !== null, "コア不足なら直接送信も断られる")

    // メインステップ（アタックステップ外）
    const sMain = game("cb12-009-main")
    sMain.turnPlayer = "p1"
    sMain.phase = "main"
    sMain.players.p1.reserve = 10
    sMain.players.p1.trashCards = [ME_GINOGA]
    assert(!viewFor(sMain, { kind: "player", pid: "p1" }).trashSummonable?.includes(0), "メインステップではボタンが出ない")
    assert(handleAction(sMain, "p1", { type: "summonFromTrash", trashIndex: 0 }) !== null, "メインステップでは直接送信も断られる")
}

console.log("=== 3c. CB12-009-e3: Lv2 相手スピリット効果で破壊されたとき破壊したスピリットを破壊（Lv1/マジックは不発） ===")
{
    // Lv2・相手スピリットの効果で破壊 → 破壊した相手スピリットを破壊
    const sOk = game("cb12-009-e3-ok")
    const ginoga = put(sOk, "p2", ME_GINOGA, 3) // Lv2
    const killer = put(sOk, "p1", VANILLA, 2)
    resolveAction(sOk, "p1", killer, { type: "destroy", count: 1 }, ginoga.instanceId, ["red"], "spirit")
    assert(!sOk.players.p2.field.spirits.some((sp) => sp.instanceId === ginoga.instanceId), "メ・ギノガ・デが破壊された")
    assert(!sOk.players.p1.field.spirits.some((sp) => sp.instanceId === killer.instanceId), "破壊した相手スピリットが道連れで破壊された")

    // Lv1では不発
    const sLv1 = game("cb12-009-e3-lv1")
    const ginoga1 = put(sLv1, "p2", ME_GINOGA, 1) // Lv1
    const killer1 = put(sLv1, "p1", VANILLA, 2)
    resolveAction(sLv1, "p1", killer1, { type: "destroy", count: 1 }, ginoga1.instanceId, ["red"], "spirit")
    assert(sLv1.players.p1.field.spirits.some((sp) => sp.instanceId === killer1.instanceId), "Lv1では道連れ破壊しない")

    // マジック効果での破壊では不発
    const sMagic = game("cb12-009-e3-magic")
    const ginogaM = put(sMagic, "p2", ME_GINOGA, 3) // Lv2
    const oppSp = put(sMagic, "p1", VANILLA, 2)
    resolveAction(sMagic, "p1", null, { type: "destroy", count: 1 }, ginogaM.instanceId, ["red"], "magic")
    assert(sMagic.players.p1.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "マジック効果の破壊では不発")
}

console.log("すべてのチェックに合格しました 🎉（part2248）")
