// smoke パート2340（BS50-X03 歴戦騎士ドルク・エヴィデンス：e1 手札からのフラッシュ効果無効化＆無償召喚。REST_PARTS_gw12.md・BS50_QA.md Q7989〜Q7994）
import {
    assert,
    createGame,
    effectiveBp,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { handUseNegateApplies } from "../../server/src/logic/magic/negate"

const DORCUS = "BS50-X03" // 歴戦騎士ドルク・エヴィデンス（緑・コスト5・殻人）
const ARES = "BS49-X08" // 創界神アレス（緑・創界神ネクサス）
const KAKUJIN = "BS01-070" // 月甲モノケイロス（緑・コスト5・殻人）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・コスト4・メイン2ドロー／フラッシュBP+2000）
const FLASH_ACCEL = "BS37-004" // フラッシュ【アクセル：コスト4(2)】BP+5000
const KOURIN_CARD = "BS40-008" // フラッシュ《煌臨：コスト3以上》
const SHINSOKU = "BS02-026" // フラッシュ【神速】
const AMENBORG = "BS49-025" // アメンボーグX（フラッシュ：1コスト支払って召喚できる）
const UHAND_ULT = "BS28-054" // 【Uハンド：赤】Lv3〜5
const RED_LIFE_BURST = "BS14-092" // 烈光閃刃（赤・バースト：自分のライフ減少後）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DORCUS).name === "歴戦騎士ドルク・エヴィデンス" && getCard(DORCUS).type === "spirit", "DORCUS確認")
    assert(getCard(ARES).name === "創界神アレス" && getCard(ARES).type === "nexus", "ARES確認")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "DOUBLE_DRAW確認")
    assert(getCard(FLASH_ACCEL).effects.some((e) => e.kind === "handActivated" && e.timing === "flash"), "FLASH_ACCEL確認")
    assert(getCard(KOURIN_CARD).effects.some((e) => e.kind === "kourin"), "KOURIN_CARD確認")
    assert(getCard(SHINSOKU).effects.some((e) => e.kind === "keyword" && e.keyword === "soku"), "SHINSOKU確認")
    assert(getCard(AMENBORG).name === "アメンボーグX" && getCard(AMENBORG).effects.some((e) => e.kind === "flashSummonFromHand"), "AMENBORG確認")
    assert(getCard(UHAND_ULT).effects.some((e) => e.kind === "keyword" && e.keyword === "uHand"), "UHAND_ULT確認")
    assert(getCard(RED_LIFE_BURST).colors.includes("red"), "RED_LIFE_BURST確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function startAttackFlash(s: GameState, atkId: string): void {
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atkId }) === null, "アタック宣言")
    assert(s.isFlashTiming && s.priorityPlayer === "p2", "相手（p2）にフラッシュ優先権")
}

console.log("=== 1. Q7989・Q7992: 相手フラッシュマジックを創界神アレス疲労で無効化→トラッシュ・コスト戻らず・ドルク無償召喚 ===")
{
    const s = game("flash_magic_negate")
    const ares = putOnField(s, "p1", ARES, 0)
    const atk = putOnField(s, "p1", KAKUJIN, 1)
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DORCUS]
    s.players.p2.hand = [DOUBLE_DRAW]
    const bpBefore = effectiveBp(s, "p2", opp)
    const p2ReserveBefore = s.players.p2.reserve

    startAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp.instanceId }) === null, "相手がフラッシュマジックを使用")

    assert(ares.isRested === true, "創界神アレスが疲労していること")
    assert(effectiveBp(s, "p2", opp) === bpBefore, "ダブルドローのフラッシュBP+2000が無効になっていること")
    assert(s.players.p2.trashCards.includes(DOUBLE_DRAW), "Q7989: 無効にされたマジックはトラッシュに置かれること")
    assert(s.players.p2.reserve < p2ReserveBefore, "Q7992: 支払ったコストは戻らないこと")
    assert(!s.players.p1.hand.includes(DORCUS), "ドルクが手札から離れていること")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DORCUS), "無効化後にドルクがコストを支払わずに召喚されていること")
}

console.log("=== 2. フラッシュ【アクセル】を無効化→手元ではなくトラッシュ・コスト戻らず・ドルク召喚 ===")
{
    const s = game("flash_accel_negate")
    const ares = putOnField(s, "p1", ARES, 0)
    const atk = putOnField(s, "p1", KAKUJIN, 1)
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DORCUS]
    s.players.p2.hand = [FLASH_ACCEL]
    const bpBefore = effectiveBp(s, "p2", opp)
    const p2ReserveBefore = s.players.p2.reserve

    startAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) === null, "相手がフラッシュ【アクセル】を使用")

    assert(ares.isRested === true, "アレスが疲労していること")
    assert(effectiveBp(s, "p2", opp) === bpBefore, "【アクセル】のBP+5000が無効になっていること")
    assert(!s.players.p2.tegamoto.includes(FLASH_ACCEL), "無効にされた【アクセル】は手元に置かれないこと")
    assert(s.players.p2.trashCards.includes(FLASH_ACCEL), "無効にされた【アクセル】はトラッシュに置かれること")
    assert(s.players.p2.reserve < p2ReserveBefore, "Q7992: 支払ったコストは戻らないこと")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DORCUS), "ドルクが召喚されていること")
}

console.log("=== 3. Q7990・Q7991: 《煌臨》を無効化→ソウルコアは移動せず・カードはトラッシュ・ドルク召喚 ===")
{
    const s = game("kourin_negate")
    const ares = putOnField(s, "p1", ARES, 0)
    const atk = putOnField(s, "p1", KAKUJIN, 1)
    const host = putOnField(s, "p2", KAKUJIN, 1) // コスト5（コスト3以上の煌臨対象）
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = [DORCUS]
    s.players.p2.hand = [KOURIN_CARD]

    startAttackFlash(s, atk.instanceId)
    assert(handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "相手が《煌臨》を宣言")

    assert(ares.isRested === true, "アレスが疲労していること")
    assert(s.players.p2.soulCore?.zone === "reserve", "Q7991: ソウルコアはトラッシュに移動していないこと")
    assert(host.cardId === KAKUJIN && (host.kourinOrigins?.length ?? 0) === 0, "《煌臨》が成立していないこと")
    assert(s.players.p2.trashCards.includes(KOURIN_CARD), "Q7991: 《煌臨》カードは破棄されていること")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DORCUS), "ドルクが召喚されていること")
}

console.log("=== 4. Q7994: 【神速】および「1コスト支払って召喚できる」は召喚コスト支払い前に無効化 ===")
{
    // 4a. 【神速】
    const s1 = game("shinsoku_negate")
    const ares1 = putOnField(s1, "p1", ARES, 0)
    const atk1 = putOnField(s1, "p1", KAKUJIN, 1)
    s1.players.p1.hand = [DORCUS]
    s1.players.p2.hand = [SHINSOKU]
    const p2ReserveBefore = s1.players.p2.reserve

    startAttackFlash(s1, atk1.instanceId)
    assert(handleAction(s1, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "相手が【神速】を宣言")

    assert(ares1.isRested === true, "アレスが疲労していること")
    assert(s1.players.p2.reserve === p2ReserveBefore, "Q7994: 【神速】の召喚コストを支払っていないこと")
    assert(s1.players.p2.trashCards.includes(SHINSOKU), "【神速】カードはトラッシュに置かれること")
    assert(!s1.players.p2.field.spirits.some((sp) => sp.cardId === SHINSOKU), "【神速】スピリットは召喚されていないこと")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === DORCUS), "ドルクが召喚されていること")

    // 4b. 「1コスト支払って召喚できる」（アメンボーグX）
    const s2 = game("flash_summon_negate")
    const ares2 = putOnField(s2, "p1", ARES, 0)
    const atk2 = putOnField(s2, "p1", KAKUJIN, 1)
    s2.players.p1.hand = [DORCUS]
    s2.players.p2.hand = [AMENBORG]
    const p2ResBefore2 = s2.players.p2.reserve

    startAttackFlash(s2, atk2.instanceId)
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS49-025-e1" } }) === null, "相手が1コストフラッシュ召喚を宣言")

    assert(ares2.isRested === true, "アレスが疲労していること")
    assert(s2.players.p2.reserve === p2ResBefore2, "Q7994: 1コスト召喚のコストを支払っていないこと")
    assert(s2.players.p2.trashCards.includes(AMENBORG), "アメンボーグXはトラッシュに置かれること")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.cardId === AMENBORG), "アメンボーグXは召喚されていないこと")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DORCUS), "ドルクが召喚されていること")
}

console.log("=== 5. 対話モード：確認の断り（通常解決）＆創界神アレス2枚時の選択 ===")
{
    // 5a. 断る → マジックは通常解決し、ドルクは手札に残る
    const s1 = game("interactive_decline", true)
    const ares1 = putOnField(s1, "p1", ARES, 0)
    const atk1 = putOnField(s1, "p1", KAKUJIN, 1)
    const opp1 = putOnField(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = [DORCUS]
    s1.players.p2.hand = [DOUBLE_DRAW]
    const bpBefore = effectiveBp(s1, "p2", opp1)

    startAttackFlash(s1, atk1.instanceId)
    assert(handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp1.instanceId }) === null, "相手がフラッシュマジック使用")
    assert(s1.pendingChoice?.pid === "p1" && s1.pendingChoice.magicNegate !== undefined, "p1に無効化の確認が出ること")
    assert(handleAction(s1, "p1", { type: "resolveChoice" }) === null, "p1が無効化を断る")
    assert(!ares1.isRested, "断ったのでアレスは疲労しない")
    assert(s1.players.p1.hand.includes(DORCUS), "断ったのでドルクは手札に残る")
    assert(effectiveBp(s1, "p2", opp1) === bpBefore + 2000, "断ったのでダブルドローのBP+2000が通ること")

    // 5b. 創界神アレスが2枚あるとき、どちらを疲労させるか選択肢が2つ出て選んだ方が疲労する
    const s2 = game("interactive_two_ares", true)
    const aresA = putOnField(s2, "p1", ARES, 0)
    const aresB = putOnField(s2, "p1", ARES, 2)
    const atk2 = putOnField(s2, "p1", KAKUJIN, 1)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [DORCUS]
    s2.players.p2.hand = [DOUBLE_DRAW]

    startAttackFlash(s2, atk2.instanceId)
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp2.instanceId }) === null, "フラッシュマジック使用")
    assert((s2.pendingChoice?.options?.length ?? 0) === 2, `アレス2枚で選択肢が2つ出ること (got=${s2.pendingChoice?.options?.length})`)
    const opt2 = s2.pendingChoice!.options![1]!
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: opt2 }) === null, "2枚目のアレスを選んで無効化")
    if (s2.pendingChoice?.effectCostPay) {
        assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options![0]! }) === null, "ドルクに置くコアを選ぶ")
    }
    assert(!aresA.isRested && aresB.isRested, "選んだ2枚目のアレスだけが疲労していること")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === DORCUS), "ドルクが召喚されていること")
}

console.log("=== 6. 動かない場面（条件外）：メイン効果・相手ターン・アレス疲労済み・アレス無し・【Uハンド】(Q7990) ===")
{
    // 6a. 相手ターン（turn:"own" の条件外）
    const s1 = game("neg_opp_turn")
    const ares1 = putOnField(s1, "p1", ARES, 0)
    const oppAtk = putOnField(s1, "p2", VANILLA, 1)
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    s1.players.p1.hand = [DORCUS]
    s1.players.p2.hand = [DOUBLE_DRAW]
    const bp1 = effectiveBp(s1, "p2", oppAtk)
    assert(handleAction(s1, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2アタック")
    assert(handleAction(s1, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s1, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppAtk.instanceId }) === null, "p2フラッシュマジック")
    assert(!ares1.isRested && s1.players.p1.hand.includes(DORCUS), "相手ターンでは無効化できない")
    assert(effectiveBp(s1, "p2", oppAtk) === bp1 + 2000, "マジックが通常解決すること")

    // 6b. メイン効果（flashOnly:true の条件外）
    assert(handUseNegateApplies({ zones: "handOrTegamoto", maxCardCost: null, flashOnly: true }, "hand", getCard(DOUBLE_DRAW), false) === false, "flashOnly:true は非フラッシュ（メイン効果）を弾くこと")
    const s2 = game("neg_main_magic")
    const ares2 = putOnField(s2, "p1", ARES, 0)
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p1.hand = [DORCUS]
    s2.players.p2.hand = [DOUBLE_DRAW]
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メインマジック使用")
    assert(!ares2.isRested && s2.players.p1.hand.includes(DORCUS), "メイン効果は無効化できない")
    assert(s2.players.p2.hand.length === 2, "メイン効果の2ドローが通ること")

    // 6c. 創界神アレスがすでに疲労している
    const s3 = game("neg_ares_rested")
    const ares3 = putOnField(s3, "p1", ARES, 0)
    ares3.isRested = true
    const atk3 = putOnField(s3, "p1", KAKUJIN, 1)
    const opp3 = putOnField(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = [DORCUS]
    s3.players.p2.hand = [DOUBLE_DRAW]
    const bp3 = effectiveBp(s3, "p2", opp3)
    startAttackFlash(s3, atk3.instanceId)
    assert(handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp3.instanceId }) === null, "フラッシュマジック使用")
    assert(s3.players.p1.hand.includes(DORCUS), "アレス疲労済みでは無効化できない")
    assert(effectiveBp(s3, "p2", opp3) === bp3 + 2000, "マジックが通常解決すること")

    // 6d. Q7990: 【Uハンド】で手札からバースト発動は無効にできない
    const s4 = game("neg_uhand_q7990")
    const ares4 = putOnField(s4, "p1", ARES, 0)
    const atk4 = putOnField(s4, "p1", KAKUJIN, 1)
    putOnField(s4, "p2", UHAND_ULT, 1) // Lv3: 【Uハンド：赤】
    s4.players.p1.hand = [DORCUS]
    s4.players.p2.hand = [RED_LIFE_BURST]
    startAttackFlash(s4, atk4.instanceId)
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s4, "p2", { type: "takeLife" }) === null, "p2ライフで受けてUハンド発動")
    assert(!ares4.isRested && s4.players.p1.hand.includes(DORCUS), "Q7990: 【Uハンド】は無効化できないこと")
}

console.log("すべてのチェックに合格しました 🎉（part2340）")
