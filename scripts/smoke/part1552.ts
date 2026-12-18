// smoke パート1552（【アクセル】の器：kind:"handActivated" の cost.pay / timing:"main" / redirectUsedMagic(tegamoto)。TWELVE_GODS_GENERIC_QA Q998・Q999・Q1001・Q1005・Q1006）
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
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"

// 全体の smoke では先に読まれる画面側のコードがカードの引き先を差し替えるので、テスト用カードを足したサーバー側に戻す（part1450 と同じ）
setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・赤シンボル1・バニラ）
const FLASH_MAGIC = "BS01-121" // フレイムダンス（赤・マジック・フラッシュ）

const TEST_ACCEL_DRAW = "TEST-ACCEL-FLASH-DRAW"
const TEST_ACCEL_DRAW_EID = "TEST-ACCEL-FLASH-DRAW-e1"
const TEST_ACCEL_PAY = "TEST-ACCEL-FLASH-PAY"
const TEST_ACCEL_PAY_EID = "TEST-ACCEL-FLASH-PAY-e1"
const TEST_ACCEL_MAIN = "TEST-ACCEL-MAIN-DRAW"
const TEST_ACCEL_MAIN_EID = "TEST-ACCEL-MAIN-DRAW-e1"

function registerTestCards(): void {
    const redBase = getCard(VANILLA)
    CARD_DB.set(TEST_ACCEL_DRAW, {
        ...redBase,
        cardId: TEST_ACCEL_DRAW,
        name: "テスト用フラッシュアクセル・ドロー",
        cost: 6,
        reduction: ["red", "red", "red"],
        effects: [
            {
                id: TEST_ACCEL_DRAW_EID,
                kind: "handActivated",
                timing: "flash",
                cost: { pay: 4, reduction: ["red", "red"] },
                asSpiritEffect: true,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "draw", count: 1 },
                        { type: "settleDerived" },
                        { type: "redirectUsedMagic", to: "tegamoto" },
                    ],
                },
            },
        ],
    })
    CARD_DB.set(TEST_ACCEL_PAY, {
        ...redBase,
        cardId: TEST_ACCEL_PAY,
        name: "テスト用フラッシュアクセル・破壊ドロー",
        cost: 5,
        reduction: ["red", "red"],
        effects: [
            {
                id: TEST_ACCEL_PAY_EID,
                kind: "handActivated",
                timing: "flash",
                cost: { pay: 3, reduction: ["red"] },
                asSpiritEffect: true,
                action: {
                    type: "pay",
                    cost: { type: "destroy", count: 1 },
                    then: {
                        type: "sequence",
                        actions: [
                            { type: "draw", count: 1 },
                            { type: "settleDerived" },
                            { type: "redirectUsedMagic", to: "tegamoto" },
                        ],
                    },
                },
            },
        ],
    })
    CARD_DB.set(TEST_ACCEL_MAIN, {
        ...redBase,
        cardId: TEST_ACCEL_MAIN,
        name: "テスト用メインアクセル・ドロー",
        cost: 5,
        reduction: ["red", "red"],
        effects: [
            {
                id: TEST_ACCEL_MAIN_EID,
                kind: "handActivated",
                timing: "main",
                cost: { pay: 3, reduction: ["red"] },
                asSpiritEffect: true,
                action: {
                    type: "sequence",
                    actions: [
                        { type: "draw", count: 1 },
                        { type: "settleDerived" },
                        { type: "redirectUsedMagic", to: "tegamoto" },
                    ],
                },
            },
        ],
    })
}

registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(FLASH_MAGIC).name === "フレイムダンス" && getCard(FLASH_MAGIC).type === "magic", "FLASH_MAGICはマジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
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

function enterBattleFlash(s: GameState): void {
    const attacker = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    // アタック直後は防御側（p2）のフラッシュ優先権なので、p2 がパスして p1 に回す
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2がフラッシュをパスしてp1へ")
    assert(s.isFlashTiming && s.priorityPlayer === "p1", "p1のフラッシュタイミングに入っている")
}

console.log("=== 1. フラッシュ【アクセル：コスト4(2)】で1枚ドロー＆軽減＆手元置き＆コスト不足＆Q1005 ===")
{
    // 1a: 軽減シンボル1（アタック中のロクケラトプス1体）→ 4-1=3コスト支払う
    const s = game("accel-1a")
    enterBattleFlash(s)
    s.players.p1.hand = [TEST_ACCEL_DRAW]
    const reserveBefore = s.players.p1.reserve
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_DRAW_EID })
    assert(err === null, `1a: 使用成功（err=${err}）`)
    assert(s.players.p1.reserve === reserveBefore - 3, `1a: 赤シンボル1つでコスト3支払い（残=${s.players.p1.reserve}）`)
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.hand.length === 1, "1a: 1枚ドローしている")
    assert(s.players.p1.tegamoto.includes(TEST_ACCEL_DRAW), "1a: 使ったカードが手元にある（Q998）")
    assert(!s.players.p1.trashCards.includes(TEST_ACCEL_DRAW), "1a: トラッシュには置かれない（Q998）")
    assert(s.priorityPlayer === "p2", "1a: フラッシュ優先権が相手へ移る")

    // 1b: 赤シンボル2つ（ロクケラトプス2体）→ 最大軽減2で 4-2=2コスト支払い
    const s2 = game("accel-1b")
    put(s2, "p1", VANILLA, 1)
    enterBattleFlash(s2)
    s2.players.p1.hand = [TEST_ACCEL_DRAW]
    const r2 = s2.players.p1.reserve
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_DRAW_EID }) === null, "1b: 使用成功")
    assert(s2.players.p1.reserve === r2 - 2, `1b: 赤シンボル2つでコスト2支払い（残=${s2.players.p1.reserve}）`)
    assert(s2.players.p1.tegamoto.includes(TEST_ACCEL_DRAW), "1b: 手元に置かれている")

    // 1c: コスト不足で使えない（赤シンボル2で実効コスト2だがリザーブ1）
    const s3 = game("accel-1c")
    put(s3, "p1", VANILLA, 1)
    enterBattleFlash(s3)
    s3.players.p1.reserve = 1
    s3.players.p1.hand = [TEST_ACCEL_DRAW]
    const errShort = handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_DRAW_EID })
    assert(errShort !== null, "1c: コア不足では使用できない")
    assert(s3.players.p1.hand.includes(TEST_ACCEL_DRAW) && s3.players.p1.tegamoto.length === 0, "1c: 手札に残ったまま")

    // 1d: 手札のスピリットカードのコストを変える効果（handCostDeltaForPid +3）が掛かっていても【アクセル】のコストは変わらない（Q1005）
    const s4 = game("accel-1d")
    put(s4, "p1", VANILLA, 1)
    enterBattleFlash(s4)
    s4.players.p1.hand = [TEST_ACCEL_DRAW]
    s4.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "handCostDeltaForPid", amount: 3, cardType: "spirit" } }],
        sourceCardId: VANILLA,
    })
    const r4 = s4.players.p1.reserve
    assert(handleAction(s4, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_DRAW_EID }) === null, "1d: 使用成功")
    assert(s4.players.p1.reserve === r4 - 2, `1d: Q1005 手札コスト+3の影響を受けずコスト2（残=${s4.players.p1.reserve}）`)
}

console.log("=== 2. 「相手のスピリット1体を破壊することで、1枚ドロー」（Q1006・対話あり含む） ===")
{
    // 2a: 対話ありで破壊を断る → ドローも手元も無く、カードはトラッシュ
    const s = game("accel-2a", true)
    enterBattleFlash(s)
    const oppSp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TEST_ACCEL_PAY]
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_PAY_EID }) === null, "2a: 使用宣言は通る")
    assert(s.pendingChoice !== null && s.pendingChoice.confirm === true, "2a: 対話ありで「〜することで」の発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "2a: 確認を断る（スキップ）")
    assert(s.pendingChoice === null, "2a: 選択待ち解消")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "2a: 相手のスピリットは破壊されていない")
    assert(s.players.p1.deck.length === deckBefore && s.players.p1.hand.length === 0, "2a: ドローしていない")
    assert(!s.players.p1.tegamoto.includes(TEST_ACCEL_PAY), "2a: 手元に置かれない（Q1006）")
    assert(s.players.p1.trashCards.includes(TEST_ACCEL_PAY), "2a: トラッシュに置かれる（Q1006）")

    // 2b: 対話ありで破壊を承認して再開 → 破壊・1枚ドロー・カードは手元（トラッシュに無い）
    const s2 = game("accel-2b", true)
    enterBattleFlash(s2)
    const oppSp1 = put(s2, "p2", VANILLA, 1)
    put(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [TEST_ACCEL_PAY]
    const deckBefore2 = s2.players.p1.deck.length
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_PAY_EID }) === null, "2b: 使用宣言は通る")
    assert(s2.pendingChoice !== null && s2.pendingChoice.confirm === true, "2b: 発動確認が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" }) === null, "2b: 発動を承認")
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "target", "2b: 破壊対象を選ぶ選択待ちが出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppSp1.instanceId }) === null, "2b: 対象を選んで再開")
    assert(s2.pendingChoice === null, "2b: 選択待ち解消")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp1.instanceId), "2b: 選んだ相手スピリットが破壊されている")
    assert(s2.players.p1.deck.length === deckBefore2 - 1 && s2.players.p1.hand.length === 1, "2b: 1枚ドローしている")
    assert(s2.players.p1.tegamoto.includes(TEST_ACCEL_PAY), "2b: 手元に置かれている")
    assert(!s2.players.p1.trashCards.includes(TEST_ACCEL_PAY), "2b: トラッシュには無い")

    // 2c: 対象がいない → ドローも手元も無く、カードはトラッシュ
    const s3 = game("accel-2c", false)
    enterBattleFlash(s3)
    s3.players.p1.hand = [TEST_ACCEL_PAY]
    const deckBefore3 = s3.players.p1.deck.length
    assert(handleAction(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_PAY_EID }) === null, "2c: 使用宣言は通る")
    assert(s3.players.p1.deck.length === deckBefore3 && s3.players.p1.hand.length === 0, "2c: ドローしていない")
    assert(!s3.players.p1.tegamoto.includes(TEST_ACCEL_PAY), "2c: 手元に置かれない（Q1006）")
    assert(s3.players.p1.trashCards.includes(TEST_ACCEL_PAY), "2c: トラッシュに置かれる（Q1006）")
}

console.log("=== 3. メイン【アクセル】はメインステップに使え、バトル中は使えない ===")
{
    // 3a: 自分のメインステップ（バトル外）に使える
    const s = game("accel-3a")
    s.players.p1.hand = [TEST_ACCEL_MAIN]
    const reserveBefore = s.players.p1.reserve
    const deckBefore = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_MAIN_EID }) === null, "3a: メインステップで使用成功")
    assert(s.players.p1.reserve === reserveBefore - 3, "3a: 軽減なしでコスト3支払い")
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.hand.length === 1, "3a: 1枚ドロー")
    assert(s.players.p1.tegamoto.includes(TEST_ACCEL_MAIN) && !s.players.p1.trashCards.includes(TEST_ACCEL_MAIN), "3a: 手元に置かれている")

    // 3b: バトル中のフラッシュでは使えない
    const s2 = game("accel-3b")
    enterBattleFlash(s2)
    s2.players.p1.hand = [TEST_ACCEL_MAIN]
    const errBattle = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: TEST_ACCEL_MAIN_EID })
    assert(errBattle !== null, "3b: バトル中はメイン【アクセル】を使えない")
    assert(s2.players.p1.hand.includes(TEST_ACCEL_MAIN), "3b: 手札に残ったまま")
}

console.log("=== 4. マジックを使えない効果が掛かっていても使える（Q999） ===")
{
    const s = game("accel-4")
    enterBattleFlash(s)
    s.players.p1.hand = [FLASH_MAGIC, TEST_ACCEL_DRAW]
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        until: "battle",
        content: [{ type: "battleLock", lock: "magic" }],
        sourceCardId: VANILLA,
    })
    // 同じ盤面で通常マジックは使えない
    const magicErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(magicErr !== null, "4: battleLock(magic) 中は通常のマジックを使えない")

    // スピリットカードの【アクセル】は使える＆マジック使用回数を増やさない
    const magicCountBefore = s.magicUsedThisTurn.p1 ?? 0
    const accelErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 1, effectId: TEST_ACCEL_DRAW_EID })
    assert(accelErr === null, `4: Q999 マジック使用不可でも【アクセル】は使える（err=${accelErr}）`)
    assert(s.players.p1.tegamoto.includes(TEST_ACCEL_DRAW), "4: 手元に置かれている")
    assert((s.magicUsedThisTurn.p1 ?? 0) === magicCountBefore, "4: マジック使用回数は増えない（Q999）")
}

console.log("すべてのチェックに合格しました 🎉（part1552）")
