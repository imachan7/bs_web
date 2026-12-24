// smoke パート1944（BS43 u14a：BS43-071/086/094/X05/XX01/RVX01 の6枚）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { ownSymbolColorUnits } from "../../shared/rules/symbols"
import { attachBrave } from "../../server/src/logic/brave"

const C071 = "BS43-071" // 選ばれし探索者アレックス
const C086 = "BS43-086" // 黄の聖遺物
const C094 = "BS43-094" // フルハウス
const CX05 = "BS43-X05" // 土の熾天使ラムディエル
const CXX01 = "BS43-XX01" // 道化神トリックスター
const CRVX01 = "BS43-RVX01" // 凶龍爆神ガンディノス

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000）
const SHIDO_C2 = "BS43-049" // 不思議王国キングユニコーン（黄・コスト2・四道）
const SHIDO_C5 = "BS43-056" // 不思議王国モックタートル（黄・コスト5・四道）
const ULTIMATE = "BS40-XX02" // アルティメット
const NEXUS = "BS40-077" // 青の聖遺物（ネクサス）
const BRAVE_C5 = "BS43-074" // 死骸銃ドラグヘッド（ブレイヴ）
const NO_BURST_ACT_SPIRIT = "BS15-X03" // バトル時：相手はバーストを発動できない
const NO_BURST_EFF_MAGIC = "BS18-078" // フラッシュ：相手手札6枚以上の間、相手のバースト効果は発揮されない
const BURST_FEE_SPIRIT = "BS23-X06" // 自分のアタックステップ：相手のバースト発動にコスト支払い要求
const HAND_ADD_BURST = "BS43-RVX02" // Sバースト：相手の効果によって相手の手札が増えた後

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C071).name === "選ばれし探索者アレックス", "071")
    assert(getCard(C086).name === "黄の聖遺物", "086")
    assert(getCard(C094).name === "フルハウス", "094")
    assert(getCard(CX05).name === "土の熾天使ラムディエル", "X05")
    assert(getCard(CXX01).name === "道化神トリックスター", "XX01")
    assert(getCard(CRVX01).name === "凶龍爆神ガンディノス", "RVX01")
    assert(getCard(SHIDO_C2).cost === 2 && getCard(SHIDO_C2).family.includes("四道"), "SHIDO_C2はコスト2四道")
    assert(getCard(SHIDO_C5).cost === 5 && getCard(SHIDO_C5).family.includes("四道"), "SHIDO_C5はコスト5四道")
    assert(getCard(BRAVE_C5).type === "brave", "BRAVE_C5はブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function attackUnblocked(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    const defenderPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    s.turnPlayer = attackerPid
    s.priorityPlayer = attackerPid
    s.phase = "attack"
    handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    passBothFlash(s)
    if (s.battle && !s.pendingChoice && !s.isFlashTiming) {
        handleAction(s, defenderPid, { type: "takeLife" })
    }
    passBothFlash(s)
}

function attackBlocked(s: GameState, attackerPid: PlayerId, attackerId: string, blockerId: string): void {
    const defenderPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    s.turnPlayer = attackerPid
    s.priorityPlayer = attackerPid
    s.phase = "attack"
    handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    passBothFlash(s)
    if (s.battle && !s.pendingChoice && !s.isFlashTiming) {
        handleAction(s, defenderPid, { type: "block", instanceId: blockerId })
    }
    passBothFlash(s)
}

function resolveOption(s: GameState, optionIndex: number): void {
    assert(s.pendingChoice !== null, "選択待ちが発生していること")
    const opt = s.pendingChoice!.options?.[optionIndex]
    assert(opt !== undefined, `選択肢[${optionIndex}]が存在すること（options=${JSON.stringify(s.pendingChoice!.options)}）`)
    handleAction(s, s.pendingChoice!.pid, { type: "resolveChoice", option: opt! })
}

// ============================================================
// 1. BS43-071 選ばれし探索者アレックス
// ============================================================
console.log("=== BS43-071: セット/トラッシュ耐性・バースト（Q7012/Q7015/Q7016）・6色シンボル ===")
{
    // 1-a. セット中のバースト破棄・内容確認・公開への耐性 & トラッシュ耐性
    const s = game("bs43-071-immune")
    s.players.p2.burst = C071
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p2.burst === C071, "071: 相手のバースト破棄効果を受けずセットのまま")
    resolveAction(s, "p1", null, { type: "peekOpponentBurst" })
    assert(s.players.p2.burst === C071, "071: peekOpponentBurst後もセットのまま")
    resolveAction(s, "p1", null, { type: "revealOpponentBurst" })
    assert(s.players.p2.burst === C071, "071: revealOpponentBurst後もセットのまま")

    s.players.p1.trashCards.push(C071)
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", side: "opponent", count: "all", dest: "excluded" })
    assert(s.players.p1.trashCards.includes(C071), "071: トラッシュにあるとき除外効果を受けない")
}
{
    // 1-b. 対話モード：ライフ減少後バースト発動 → 召喚＋1ドロー選択 / コア+1選択 ＋ アタックステップ終了
    for (const modeIdx of [0, 1]) {
        const s = game(`bs43-071-burst-mode-${modeIdx}`, true)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        s.players.p2.burst = C071
        s.players.p2.reserve = 5
        const handBefore = s.players.p2.hand.length
        const resBefore = s.players.p2.reserve

        attackUnblocked(s, "p1", atk.instanceId)
        assert(s.pendingChoice?.kind === "option", "071: ライフ減少後にバースト発動確認が出る")
        resolveOption(s, 0) // バースト発動する
        assert(s.pendingChoice?.kind === "option", "071: バースト召喚時のコア数選択が出る")
        resolveOption(s, 0) // コア1個（Lv1）
        assert(s.pendingChoice?.kind === "option", "071: ドローかコア+1の選択が出る")
        resolveOption(s, modeIdx)
        // バトル終了後にアタックステップが終了し、p2のターン（ドローステップ+1・コアステップ+1）へ進んでいる
        assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C071), "071: バーストから召喚された")
        assert(s.turn === 4 && s.turnPlayer === "p2", `071: バトル終了後にアタックステップが終了する（turn=${s.turn}, turnPlayer=${s.turnPlayer}, phase=${s.phase}）`)
        if (modeIdx === 0) {
            // アレックスで+1ドロー、p2ドローステップで+1ドロー
            assert(s.players.p2.hand.length === handBefore + 2, `071: モード0で1枚ドロー（hand=${s.players.p2.hand.length}）`)
        } else {
            // ライフ減少+1、召喚-1、アレックスで+1、p2コアステップ+1 → 差し引き+2
            assert(s.players.p2.reserve === resBefore + 2, `071: モード1でボイドからリザーブにコア+1（reserve=${s.players.p2.reserve}）`)
        }
        // Lv1・Lv2で6色シンボル扱い
        const units = ownSymbolColorUnits(s.players.p2)
        for (const c of ["red", "purple", "green", "white", "yellow", "blue"] as const) {
            assert(units.some((u) => u.includes(c)), `071: シンボルが${c}としても扱われる`)
        }
    }
}
{
    // 1-c. Q7012：「バーストを発動できない」効果中でも発動できる
    const s = game("bs43-071-q7012")
    const atk = putSpirit(s, "p1", NO_BURST_ACT_SPIRIT, 1)
    s.players.p2.burst = C071
    attackUnblocked(s, "p1", atk.instanceId)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C071), "071(Q7012): バースト発動不可中でも発動して召喚される")
    assert(s.turn === 4 && s.turnPlayer === "p2", "071(Q7012): アタックステップも終了する")
}
{
    // 1-d. Q7015：「バースト効果を発揮できない」効果中は発動できるが効果は発揮されない
    const s = game("bs43-071-q7015")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [NO_BURST_EFF_MAGIC]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 6枚以上
    s.players.p2.burst = C071
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    passBothFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    passBothFlash(s)
    assert(s.players.p2.burst === null, "071(Q7015): バースト自体は発動してバーストエリアから離れる")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === C071), "071(Q7015): バースト効果は発揮されず召喚されない")
    assert(s.players.p2.trashCards.includes(C071), "071(Q7015): 効果不発でトラッシュへ置かれる")
    assert(s.phase === "attack" && s.turn === 3, "071(Q7015): アタックステップ終了効果も発揮されない")
}
{
    // 1-e. Q7016：プレイヤー対象のバースト発動コスト要求（払えなければ発動不可、払えればコスト消費して発動）
    const sFail = game("bs43-071-q7016-fail")
    const atkFail = putSpirit(sFail, "p1", BURST_FEE_SPIRIT, 1)
    sFail.players.p2.burst = C071
    sFail.players.p2.reserve = 2 // ライフ+1で3コア、コスト6を払えない
    attackUnblocked(sFail, "p1", atkFail.instanceId)
    assert(sFail.players.p2.burst === C071, "071(Q7016): コア不足で発動コストを払えずセットのまま")

    const sOk = game("bs43-071-q7016-ok")
    const atkOk = putSpirit(sOk, "p1", BURST_FEE_SPIRIT, 1)
    sOk.players.p2.burst = C071
    sOk.players.p2.reserve = 7 // 6コア支払い＋召喚1コア
    attackUnblocked(sOk, "p1", atkOk.instanceId)
    assert(sOk.players.p2.field.spirits.some((sp) => sp.cardId === C071), "071(Q7016): コストを払って発動・召喚できる")
    assert(sOk.log.some((l) => l.includes("コスト") || l.includes("バースト")), "071(Q7016): 発動コストを支払って発動した")
}

// ============================================================
// 2. BS43-086 黄の聖遺物
// ============================================================
console.log("=== BS43-086: アタックステップ中マジック使用ドロー・Lv2ライフ減少時オープン防御（Q22840） ===")
{
    // 2-a. Lv1・Lv2『自分のアタックステップ』マジック使用で1ドロー（メインでは不発）
    const s = game("bs43-086-e1")
    putNexus(s, "p1", C086, 0) // Lv1
    const sp = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C094, C094]
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    const handBeforeMain = s.players.p1.hand.length
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sp.instanceId })
    assert(s.players.p1.hand.length === handBeforeMain - 1, "086-e1: メインステップではドローしない")

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const handBeforeAtk = s.players.p1.hand.length
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sp.instanceId })
    assert(s.players.p1.hand.length === handBeforeAtk, "086-e1: 自分のアタックステップにマジック使用で1枚消費＋1枚ドロー")
}
{
    // 2-b. Lv1ではライフ減少時オープン不発
    const s = game("bs43-086-lv1-no-guard")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putNexus(s, "p2", C086, 0) // Lv1
    s.players.p2.deck.unshift(C094)
    const lifeBefore = s.players.p2.life
    attackUnblocked(s, "p1", atk.instanceId)
    assert(s.players.p2.life === lifeBefore - 1, "086-e2: Lv1ではライフ減少を防がない")
    assert(s.players.p2.hand.length === 0, "086-e2: Lv1ではオープンもしない")
}
{
    // 2-c. Lv2：黄のマジックオープンでライフ減らず＆手札に加わり、相手の手札増加後バーストも誘発
    const s = game("bs43-086-yellow-magic")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.burst = HAND_ADD_BURST
    putNexus(s, "p2", C086, 2) // Lv2
    s.players.p2.deck.unshift(C094) // 黄のマジック
    const lifeBefore = s.players.p2.life
    attackUnblocked(s, "p1", atk.instanceId)
    assert(s.players.p2.life === lifeBefore, "086-e2: 黄のマジックがオープンされたのでライフが減らない")
    assert(s.players.p2.hand.includes(C094), "086-e2: オープンした黄のマジックは手札に加わる")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === HAND_ADD_BURST), "086-e2: 手札に加えたことで手札増加イベントが発火する")
}
{
    // 2-d. Lv2：黄のマジック以外ならライフが減り、オープンしたカードは手札に加わる
    const s = game("bs43-086-non-yellow-magic")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putNexus(s, "p2", C086, 2)
    s.players.p2.deck.unshift(VANILLA) // 赤スピリット
    const lifeBefore = s.players.p2.life
    attackUnblocked(s, "p1", atk.instanceId)
    assert(s.players.p2.life === lifeBefore - 1, "086-e2: 黄のマジック以外なのでライフが減る")
    assert(s.players.p2.hand.includes(VANILLA), "086-e2: 外れてもオープンしたカードは手札に加わる")
}
{
    // 2-e. Q22840：2枚配置しても重複せず1枚だけオープン
    const s = game("bs43-086-no-stack")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putNexus(s, "p2", C086, 2)
    putNexus(s, "p2", C086, 2)
    s.players.p2.deck.unshift(VANILLA, C094) // 1枚目外れ、2枚目黄マジック
    const deckBefore = s.players.p2.deck.length
    const lifeBefore = s.players.p2.life
    attackUnblocked(s, "p1", atk.instanceId)
    assert(s.players.p2.deck.length === deckBefore - 1, "086(Q22840): 2枚あっても1枚しかオープンしない")
    assert(s.players.p2.hand.length === 1, "086(Q22840): 手札に加わるのも1枚だけ")
    assert(s.players.p2.life === lifeBefore - 1, "086(Q22840): 2枚目はめくられないのでライフが減る")
}
{
    // 2-f. 自分の効果・コストによるライフ減少では誘発しない
    const s = game("bs43-086-own-loss")
    putNexus(s, "p1", C086, 2)
    s.players.p1.deck.unshift(C094)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", null, { type: "removeCores", from: ["life"], side: "own", to: "reserve", count: 1 })
    assert(s.players.p1.life === lifeBefore - 1, "086-e2: 自分の効果のライフ減少は防がない")
    assert(s.players.p1.hand.length === 0, "086-e2: 自分の効果のライフ減少ではオープンしない")
}

// ============================================================
// 3. BS43-094 フルハウス
// ============================================================
console.log("=== BS43-094: トラッシュ耐性・メイン（四道コスト3+2）・フラッシュ（BP+4000） ===")
{
    const s = game("bs43-094")
    // トラッシュ耐性
    s.players.p1.trashCards.push(C094)
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", side: "opponent", count: "all", dest: "excluded" })
    assert(s.players.p1.trashCards.includes(C094), "094-e1: トラッシュ耐性で除外されない")

    // メイン：同コスト5枚（コスト2×5）は条件不成立
    putSpirit(s, "p2", VANILLA, 1)
    putUltimate(s, "p2", ULTIMATE, 3)
    putNexus(s, "p2", NEXUS, 0)
    s.players.p1.tegamoto = [SHIDO_C2, SHIDO_C2, SHIDO_C2, SHIDO_C2, SHIDO_C2]
    s.players.p1.hand = [C094, C094]
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.ultimates.length === 1 && s.players.p2.field.nexuses.length === 1, "094-e2: 同コスト5枚では条件不成立")

    // メイン：コスト2×3＋コスト5×2 で条件成立 → スピリット/アルティメット/ネクサスすべて手札戻し
    s.players.p1.tegamoto = [SHIDO_C2, SHIDO_C2, SHIDO_C2, SHIDO_C5, SHIDO_C5]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p2.field.spirits.length === 0, "094-e2: 相手スピリットが手札に戻った")
    assert(s.players.p2.field.ultimates.length === 0, "094-e2: 相手アルティメットが手札に戻った")
    assert(s.players.p2.field.nexuses.length === 0, "094-e2: 相手ネクサスが手札に戻った")

    // フラッシュ：BP+4000
    const sp = putSpirit(s, "p1", VANILLA, 1)
    const bpBefore = effectiveBp(s, "p1", sp)
    s.players.p1.hand = [C094]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sp.instanceId })
    assert(effectiveBp(s, "p1", sp) === bpBefore + 4000, "094-e3: フラッシュでBP+4000")
}
{
    // 3-b. スピリット1体＋ネクサス1つを同時に戻す → 「手札が増えた」は2枚で1回だけ出る
    const s = game("bs43-094-simultaneous")
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    putNexus(s, "p1", "BS18-066", 2) // Lv2: opponentHandAdded 1回につき相手手札1枚破棄（repeatPerCountなし）
    putSpirit(s, "p1", "BS03-075", 1) // Lv1: opponentHandAdded 増えた1枚につき相手コア1個トラッシュ（repeatPerCountあり）
    putSpirit(s, "p2", VANILLA, 1)
    putNexus(s, "p2", NEXUS, 0)
    s.players.p2.hand = []
    s.players.p2.reserve = 5
    s.players.p2.trashCores = 0
    s.players.p1.tegamoto = [SHIDO_C2, SHIDO_C2, SHIDO_C2, SHIDO_C5, SHIDO_C5]
    s.players.p1.hand = [C094]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.nexuses.length === 0, "094-e2(同時): スピリットとネクサス両方が戻った")
    assert(s.players.p2.hand.length === 1, `094-e2(同時): 手札増加は1回のみ→1枚破棄で残り1枚（hand=${s.players.p2.hand.length}）`)
    assert(s.players.p2.trashCores === 2, `094-e2(同時): 合わせた2枚分でコア2個トラッシュ（trashCores=${s.players.p2.trashCores}）`)
}
{
    // 3-c. 「手札に戻らない」スピリットは場に残り、ほかのスピリット/アルティメット/ネクサスは戻る
    const s = game("bs43-094-bounce-immune")
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    putSpirit(s, "p2", "BS06-005", 1) // 系統：「地竜」は相手のマジック等の効果で手札に戻らない
    putSpirit(s, "p2", SHIDO_C2, 1) // 非「地竜」のスピリット（手札に戻る）
    putUltimate(s, "p2", ULTIMATE, 3)
    putNexus(s, "p2", NEXUS, 0)
    s.players.p2.hand = []
    s.players.p1.tegamoto = [SHIDO_C2, SHIDO_C2, SHIDO_C2, SHIDO_C5, SHIDO_C5]
    s.players.p1.hand = [C094]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.cardId === "BS06-005", "094-e2(耐性): 手札に戻らないスピリットだけ場に残る")
    assert(s.players.p2.field.ultimates.length === 0 && s.players.p2.field.nexuses.length === 0, "094-e2(耐性): ほかのアルティメットとネクサスは戻る")
    assert(s.players.p2.hand.length === 3, `094-e2(耐性): 戻った3枚が手札に入る（hand=${s.players.p2.hand.length}）`)
}
{
    // 3-d. ネクサスだけのとき／スピリットだけのとき
    for (const kind of ["nexusOnly", "spiritOnly"] as const) {
        const s = game(`bs43-094-${kind}`)
        s.turnPlayer = "p1"
        s.priorityPlayer = "p1"
        s.phase = "main"
        putSpirit(s, "p1", "BS03-075", 1)
        if (kind === "nexusOnly") putNexus(s, "p2", NEXUS, 0)
        else putSpirit(s, "p2", VANILLA, 1)
        s.players.p2.hand = []
        s.players.p2.reserve = 5
        s.players.p2.trashCores = 0
        s.players.p1.tegamoto = [SHIDO_C2, SHIDO_C2, SHIDO_C2, SHIDO_C5, SHIDO_C5]
        s.players.p1.hand = [C094]
        handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
        assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.nexuses.length === 0, `094-e2(${kind}): 対象が手札に戻った`)
        assert(s.players.p2.hand.length === 1, `094-e2(${kind}): 手札が1枚増えた`)
        assert(s.players.p2.trashCores === 1, `094-e2(${kind}): 手札増加1枚分で誘発した（trashCores=${s.players.p2.trashCores}）`)
    }
}

// ============================================================
// 4. BS43-X05 土の熾天使ラムディエル
// ============================================================
console.log("=== BS43-X05: マジック扱いフラッシュ（召喚する／しない）・消滅/破壊時手札戻し（Q7062） ===")
{
    // 4-a. 対話モード：フラッシュでBP-10000破壊後、召喚する／しないの両方
    for (const doSummon of [true, false]) {
        const s = game(`bs43-x05-flash-${doSummon}`, true)
        const opp = putSpirit(s, "p2", VANILLA, 1) // BP1000 → BP0破壊
        s.players.p1.hand = [CX05]
        s.turnPlayer = "p1"
        s.priorityPlayer = "p1"
        s.phase = "main"
        handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: opp.instanceId })
        assert(s.pendingChoice?.kind === "option", "X05-e2: 召喚するかトラッシュに置くかの選択が出る")
        resolveOption(s, doSummon ? 0 : 1)
        if (doSummon) {
            if (s.pendingChoice?.kind === "option") resolveOption(s, 0) // コア1個（Lv1）
            assert(s.players.p2.field.spirits.length === 0, "X05-e2: BP-10000でBP0になり破壊された")
            assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CX05), "X05-e2: 召喚するを選んで無償召喚された")
            assert(!s.players.p1.trashCards.includes(CX05), "X05-e2: トラッシュには置かれない")
        } else {
            assert(s.players.p2.field.spirits.length === 0, "X05-e2: BP-10000でBP0になり破壊された")
            assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === CX05), "X05-e2: 断ったので召喚されない")
            assert(s.players.p1.trashCards.includes(CX05), "X05-e2: 断ったのでトラッシュに置かれた")
        }
    }
}
{
    // 4-b. Q7062：相手による破壊で手札に戻る／同一ターンの別個体は戻れない／別ターンの消滅では戻る
    const s = game("bs43-x05-revive")
    const x1 = putSpirit(s, "p1", CX05, 1)
    const x2 = putSpirit(s, "p1", CX05, 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, x1.instanceId)
    assert(s.players.p1.hand.includes(CX05), "X05-e3: 1体目は破壊時に手札に戻る")
    assert(s.players.p1.field.spirits.length === 1, "X05-e3: 2体目は場に残っている")

    // 同じターンに2体目が相手の効果で破壊される → 同名ターン1回のため戻らない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, x2.instanceId)
    assert(s.players.p1.hand.length === 1, "X05(Q7062): 同一ターンの別個体は手札に戻れない")
    assert(s.players.p1.trashCards.includes(CX05), "X05(Q7062): 2体目はそのままトラッシュへ")

    // 次のターン：相手の効果による消滅で手札に戻る
    s.turn += 1
    const x3 = putSpirit(s, "p1", CX05, 1)
    resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], side: "opponent", to: "reserve", count: 1 }, x3.instanceId)
    assert(s.players.p1.hand.filter((id) => id === CX05).length === 2, "X05-e3: 相手の効果による消滅でも手札に戻る")
}

// ============================================================
// 5. BS43-XX01 道化神トリックスター
// ============================================================
console.log("=== BS43-XX01: トラッシュ耐性・召喚時除外＆4ドロー（Q7066）・Lv2バトル終了 ===")
{
    const s = game("bs43-xx01-summon")
    s.players.p1.reserve = 25
    // トラッシュ耐性
    s.players.p1.trashCards.push(CXX01)
    resolveAction(s, "p2", null, { type: "moveCards", from: "trash", side: "opponent", count: "all", dest: "excluded" })
    assert(s.players.p1.trashCards.includes(CXX01), "XX01-e1: トラッシュ耐性で除外されない")

    // 召喚時：手札・手元すべて除外＋4ドロー
    s.players.p1.hand = [CXX01, VANILLA]
    s.players.p1.tegamoto = [SHIDO_C2, SHIDO_C5]
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.excludedCards.includes(VANILLA), "XX01-e2: 残りの手札が除外された")
    assert(s.players.p1.excludedCards.includes(SHIDO_C2) && s.players.p1.excludedCards.includes(SHIDO_C5), "XX01-e2: 手元もすべて除外された")
    assert(s.players.p1.tegamoto.length === 0, "XX01-e2: 手元は0枚")
    assert(s.players.p1.hand.length === 4, `XX01-e2: 除外後に4枚ドロー（hand=${s.players.p1.hand.length}）`)

    // 同一ターン2体目の召喚：ターン1回制限で不発
    s.players.p1.hand = [CXX01, VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "XX01-e2: 同名ターン1回で2回目は不発")

    // Q7066：別ターン、手札0・手元0で召喚しても4枚ドローする
    s.turn += 1
    s.players.p1.reserve = 12
    s.players.p1.hand = [CXX01]
    s.players.p1.tegamoto = []
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === 4, "XX01(Q7066): 手札0・手元0でも4枚ドローする")
}
{
    // 5-b. Lv1では不発、Lv2で自分／相手のアタックステップどちらでも手札1枚破棄でBPを比べず終了
    const sLv1 = game("bs43-xx01-lv1")
    const xxLv1 = putSpirit(sLv1, "p1", CXX01, 1) // Lv1 (BP6000)
    const big = putSpirit(sLv1, "p2", C071, 2) // Lv2 (BP8000)
    sLv1.players.p1.hand = [VANILLA]
    attackBlocked(sLv1, "p1", xxLv1.instanceId, big.instanceId)
    assert(sLv1.players.p1.field.spirits.length === 0, "XX01-e3: Lv1では発揮せずBP負けで破壊される")

    // Lv2・自分のアタックステップ（対話モード）
    const sOwn = game("bs43-xx01-lv2-own", true)
    const xxOwn = putSpirit(sOwn, "p1", CXX01, 3) // Lv2 (BP10000)
    const bigOwn = putSpirit(sOwn, "p2", C071, 2) // BP8000+BRAVE=12000
    attachBrave(sOwn, "p2", bigOwn, createInstance(BRAVE_C5, sOwn.turn, 0))
    sOwn.players.p1.hand = [VANILLA]
    attackBlocked(sOwn, "p1", xxOwn.instanceId, bigOwn.instanceId)
    assert(sOwn.pendingChoice !== null, "XX01-e3: BP比較前に発動確認が出る")
    resolveOption(sOwn, 0) // 発動する（手札1枚自動破棄）
    assert(sOwn.players.p1.field.spirits.some((sp) => sp.instanceId === xxOwn.instanceId), "XX01-e3: BPを比べずバトル終了し生き残る")
    assert(sOwn.players.p1.hand.length === 0, "XX01-e3: コストで手札1枚破棄された")

    // Lv2・相手のアタックステップ
    const sOpp = game("bs43-xx01-lv2-opp")
    const xxOpp = putSpirit(sOpp, "p2", CXX01, 3) // Lv2 (BP10000)
    const bigOpp = putSpirit(sOpp, "p1", C071, 2) // BP8000+BRAVE=12000（アタック時破壊なし）
    attachBrave(sOpp, "p1", bigOpp, createInstance(BRAVE_C5, sOpp.turn, 0))
    sOpp.players.p2.hand = [VANILLA]
    attackBlocked(sOpp, "p1", bigOpp.instanceId, xxOpp.instanceId)
    assert(sOpp.players.p2.field.spirits.some((sp) => sp.instanceId === xxOpp.instanceId), "XX01-e3: 相手のアタックステップでもBPを比べず終了し生き残る")
    assert(sOpp.players.p2.hand.length === 0, "XX01-e3: 手札1枚破棄された")
}

// ============================================================
// 6. BS43-RVX01 凶龍爆神ガンディノス
// ============================================================
console.log("=== BS43-RVX01: ブレイヴBP+無視破壊＆1ドロー・【超強襲】2回連続使用＆疲労時不発 ===")
{
    // 6-a. アタック時：ブレイヴのBP+を無視してBP10000以下を破壊＋1ドロー
    const s = game("bs43-rvx01-attack")
    const gandi = putSpirit(s, "p1", CRVX01, 1) // Lv1
    const host = putSpirit(s, "p2", C071, 2) // 素のBP8000
    const brave = createInstance(BRAVE_C5, s.turn, 0)
    attachBrave(s, "p2", host, brave)
    assert(effectiveBp(s, "p2", host) > 10000, `RVX01: 合体後BPは10000超（${effectiveBp(s, "p2", host)}）`)
    const handBefore = s.players.p1.hand.length
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: gandi.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === host.instanceId), "RVX01-e1: ブレイヴBP+を無視して破壊した")
    assert(s.players.p1.hand.length === handBefore + 1, "RVX01-e1: 1枚ドローした")
}
{
    // 6-b. 【超強襲】：2回アタックして2回ともネクサス疲労→回復＆相手ライフ-1（回数上限なし）、3回目は全ネクサス疲労で不発
    const s = game("bs43-rvx01-chokyoshu", true)
    const gandi = putSpirit(s, "p1", CRVX01, 1)
    const nx1 = putNexus(s, "p1", NEXUS, 0)
    const nx2 = putNexus(s, "p1", NEXUS, 0)
    s.players.p2.life = 5

    // 1回目のアタック
    attackUnblocked(s, "p1", gandi.instanceId)
    assert(s.players.p2.life === 4, "RVX01: 1回目アタックでライフ5→4")
    assert(s.pendingChoice?.kind === "option", "RVX01-e2: 1回目バトル終了時に超強襲の確認が出る")
    resolveOption(s, 0) // 発揮する
    assert(s.pendingChoice?.kind === "target", "RVX01-e2: 疲労させるネクサス選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: nx1.instanceId })
    assert(!gandi.isRested, "RVX01-e2: 1回目超強襲で回復")
    assert(nx1.isRested && !nx2.isRested, "RVX01-e2: ネクサス1が疲労")
    assert(s.players.p2.life === 3, "RVX01-e2: 1回目超強襲で相手ライフ4→3")

    // 2回目のアタック（同一ターン・回数上限なし）
    attackUnblocked(s, "p1", gandi.instanceId)
    assert(s.players.p2.life === 2, "RVX01: 2回目アタックでライフ3→2")
    assert(s.pendingChoice?.kind === "option", "RVX01-e2: 2回目バトル終了時にも超強襲の確認が出る")
    resolveOption(s, 0) // 発揮する（残りネクサス1つなので自動疲労）
    assert(!gandi.isRested, "RVX01-e2: 2回目超強襲でも回復")
    assert(nx2.isRested, "RVX01-e2: ネクサス2が疲労")
    assert(s.players.p2.life === 1, "RVX01-e2: 2回目超強襲で相手ライフ2→1")

    // 3回目のアタック（自分のネクサスがすべて疲労済み → 不発）
    attackUnblocked(s, "p1", gandi.instanceId)
    assert(s.players.p2.life === 0 || s.pendingChoice === null, "RVX01-e2: 疲労ネクサスのみなら確認は出ない")
    assert(gandi.isRested, "RVX01-e2: 回復できないので疲労のまま")
}

console.log("✅ smoke part1944 完了")
