// smoke パート2327（CB10-077 オメガドライブ オレ：F1012-25・Q26305）
// - 系統：「仮面」を持つ自分のスピリットがいる間、トラッシュからフラッシュタイミングでコストを支払って使用できる（軽減も効く・Q26305）
// - コア3個以下の相手スピリット/アルティメット1体を破壊する（コア4個は不可）
// - トラッシュから使用したとき、解決後はデッキの下に戻る（トラッシュには行かない）
// - 名称：「ゴースト」を含む自分のスピリットがアタック中なら、解決後に「手札に戻す」「デッキの下に戻す」を選べる
// - 手札から使用したときは、名称：「ゴースト」がアタック中でも通常どおりトラッシュへ置かれる
// - 不許可条件（仮面なし／フラッシュ使用禁止／トラッシュ効果無効）がサーバー・UI（trashMagicOptions）・AI（getLegalMoves）で一致する
// - 手札の使用税（handCardUseTax）はトラッシュからの使用には掛からない
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { trashMagicOptions } from "../../shared/rules/handUsage"
import { handCardUseTax } from "../../shared/rules/handCardTax"

const OMEGA = "CB10-077" // オメガドライブ オレ（紫・コスト6・軽減紫4・フラッシュ）
const KIVA = "CB06-022" // 仮面ライダーキバ ドッガフォーム（紫・系統：仮面/夜族・シンボル紫1）
const GHOST = "SD42-CP01" // 仮面ライダーゴースト オレ魂（赤・系統：仮面/魔影・名称にゴースト）
const VANILLA = "BS01-002" // ロクケラトプス（コスト1赤）
const LOW = "BS01-001" // ゴラドン
const ULT = "BS24-058" // アルティメット・ドラグサウルス（アルティメット）
const TRASH_FREEZE = "BS34-055" // トラッシュ効果無効（trashFrozen）
const NO_FLASH_NEXUS = "BS06-089" // Lv2: 相手メインステップのフラッシュ使用禁止（noFlashOpponent）
const HAND_TAX = "PB18-U06" // Lv2 アタック時: 相手の手札使用税（リザーブ2個→トラッシュ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(OMEGA).name === "オメガドライブ オレ", "CB10-077")
    assert(getCard(KIVA).family.includes("仮面"), "CB06-022 は仮面を持つ")
    assert(getCard(GHOST).name.includes("ゴースト") && getCard(GHOST).family.includes("仮面"), "SD42-CP01 はゴースト＆仮面")
    assert(getCard(ULT).type === "ultimate", "BS24-058 はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.trashCores = 0
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => LOW)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 2): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 2): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. トラッシュからフラッシュ使用（軽減あり・Q26305）・コア3個以下破壊・解決後デッキ下 ===")
{
    const s = game("cb10-077-trash-basic")
    putSpirit(s, "p1", KIVA, 1) // 紫シンボル1 → コスト6・軽減1で支払い5
    const opp3 = putSpirit(s, "p2", VANILLA, 3)
    const opp4 = putSpirit(s, "p2", VANILLA, 4)
    s.players.p1.trashCards = [OMEGA]

    const uiOpts = trashMagicOptions(s, "p1", 0)
    assert(uiOpts.some((o) => o.kind === "magic" && o.timing === "flash"), "1: UI の trashMagicOptions にフラッシュ使用が出る")
    const aiMoves = enumerateLegalMoves(s, "p1")
    assert(aiMoves.some((m) => m.action.type === "castMagic" && m.action.fromTrash === true && m.action.handIndex === 0), "1: AI の legalMoves にトラッシュ使用が出る")

    const resBefore = s.players.p1.reserve
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTrash: true })

    assert(s.players.p1.reserve === resBefore - 5, `1: 軽減込みで5コスト支払う（before=${resBefore}, after=${s.players.p1.reserve}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp3.instanceId), "1: コア3個の相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp4.instanceId), "1: コア4個の相手スピリットは残る")
    assert(!s.players.p1.trashCards.includes(OMEGA), "1: トラッシュに戻らない")
    assert(!s.players.p1.hand.includes(OMEGA), "1: ゴーストアタック中でないので手札には戻らない")
    assert(s.players.p1.deck.length === deckBefore + 1 && s.players.p1.deck[s.players.p1.deck.length - 1] === OMEGA, "1: デッキの下に戻った")
}

console.log("=== 2. アルティメット（コア3個以下）も破壊できる ===")
{
    const s = game("cb10-077-ultimate")
    putSpirit(s, "p1", KIVA, 1)
    const oppUlt = putUltimate(s, "p2", ULT, 3)
    s.players.p1.trashCards = [OMEGA]

    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTrash: true })
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "2: コア3個の相手アルティメットが破壊された")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === OMEGA, "2: デッキの下に戻った")
}

console.log("=== 3. 対話: 名称「ゴースト」アタック中にトラッシュ使用 → 手札／デッキ下を選べる ===")
{
    for (const pick of ["hand", "deckBottom"] as const) {
        const s = game(`cb10-077-ghost-${pick}`, true)
        const ghost = putSpirit(s, "p1", GHOST, 1)
        const opp = putSpirit(s, "p2", VANILLA, 2)
        s.players.p1.trashCards = [OMEGA]
        s.phase = "attack"

        handleAction(s, "p1", { type: "attack", instanceId: ghost.instanceId })
        assert(s.isFlashTiming, `3(${pick}): フラッシュタイミングに入っている`)
        // 防御側（p2）パス → 攻撃側（p1）にフラッシュ優先権
        if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
        assert(s.priorityPlayer === "p1", `3(${pick}): p1 にフラッシュ優先権`)

        handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTrash: true })
        // 破壊対象（opp）を選択
        if (s.pendingChoice?.kind === "target") {
            handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
        }
        // 解決後の行き先選択（手札に戻す／デッキの下に戻す）
        assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", `3(${pick}): 解決後の行き先選択が出る`)
        const opts = s.pendingChoice!.options!
        const label = pick === "hand" ? "手札に戻す" : "デッキの下に戻す"
        assert(opts.includes(label), `3(${pick}): 選択肢に「${label}」がある（opts=${opts.join(",")})`)
        handleAction(s, "p1", { type: "resolveChoice", option: label })

        if (pick === "hand") {
            assert(s.players.p1.hand.includes(OMEGA), "3(hand): 手札に戻った")
            assert(!s.players.p1.trashCards.includes(OMEGA), "3(hand): トラッシュにはない")
        } else {
            assert(!s.players.p1.hand.includes(OMEGA), "3(deckBottom): 手札にはない")
            assert(s.players.p1.deck[s.players.p1.deck.length - 1] === OMEGA, "3(deckBottom): デッキの下に戻った")
        }
    }
}

console.log("=== 4. 手札から使用したときはゴーストアタック中でもトラッシュへ置かれる ===")
{
    const s = game("cb10-077-from-hand", true)
    const ghost = putSpirit(s, "p1", GHOST, 1)
    const opp = putSpirit(s, "p2", VANILLA, 2)
    s.players.p1.hand = [OMEGA]
    s.phase = "attack"

    handleAction(s, "p1", { type: "attack", instanceId: ghost.instanceId })
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
    }
    assert(s.pendingChoice === null, "4: 手札使用では行き先選択が出ない")
    assert(s.players.p1.trashCards.includes(OMEGA), "4: 手札から使用したので通常どおりトラッシュへ置かれた")
    assert(!s.players.p1.hand.includes(OMEGA), "4: 手札には戻らない")
}

console.log("=== 5. 不許可条件の一致（仮面なし／フラッシュ禁止／トラッシュ効果無効） ===")
{
    // 5a: 仮面なし
    const s1 = game("cb10-077-no-kamen")
    putSpirit(s1, "p1", VANILLA, 1)
    s1.players.p1.trashCards = [OMEGA]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTrash: true }) !== null, "5a: サーバー拒否（仮面なし）")
    assert(!trashMagicOptions(s1, "p1", 0).some((o) => o.usable || o.usableField), "5a: UI 拒否（仮面なし）")
    assert(!enumerateLegalMoves(s1, "p1").some((m) => m.action.type === "castMagic" && m.action.fromTrash === true), "5a: AI 拒否（仮面なし）")

    // 5b: フラッシュ使用禁止（相手メインステップでの相手フラッシュ禁止ネクサス BS06-089 Lv2）
    const s2 = game("cb10-077-no-flash")
    putSpirit(s2, "p1", KIVA, 1)
    putNexus(s2, "p2", NO_FLASH_NEXUS, 3) // Lv2
    s2.players.p1.trashCards = [OMEGA]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTrash: true }) !== null, "5b: サーバー拒否（フラッシュ禁止）")
    assert(!trashMagicOptions(s2, "p1", 0).some((o) => o.usable || o.usableField), "5b: UI 拒否（フラッシュ禁止）")
    assert(!enumerateLegalMoves(s2, "p1").some((m) => m.action.type === "castMagic" && m.action.fromTrash === true), "5b: AI 拒否（フラッシュ禁止）")

    // 5c: トラッシュ効果無効（BS34-055）
    const s3 = game("cb10-077-trash-frozen")
    putSpirit(s3, "p1", KIVA, 1)
    putSpirit(s3, "p2", TRASH_FREEZE, 1)
    s3.players.p1.trashCards = [OMEGA]
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTrash: true }) !== null, "5c: サーバー拒否（トラッシュ効果無効）")
    assert(!trashMagicOptions(s3, "p1", 0).some((o) => o.usable || o.usableField), "5c: UI 拒否（トラッシュ効果無効）")
    assert(!enumerateLegalMoves(s3, "p1").some((m) => m.action.type === "castMagic" && m.action.fromTrash === true), "5c: AI 拒否（トラッシュ効果無効）")
}

console.log("=== 6. 手札使用税（handCardTax）はトラッシュからの使用には掛からない ===")
{
    const s = game("cb10-077-no-hand-tax")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const tiga = putSpirit(s, "p2", HAND_TAX, 4) // Lv3（コア4なので破壊対象外）: アタック中、相手は手札使用時にリザーブ2個→トラッシュ
    putSpirit(s, "p1", GHOST, 1) // 1体はティガのアタック時破壊の身代わり
    putSpirit(s, "p1", GHOST, 1) // 残る1体で系統：仮面＆紫シンボル1（軽減後コスト5）
    const oppTarget = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [OMEGA]
    s.players.p1.hand = [OMEGA]
    s.players.p1.reserve = 5 // コスト5ちょうど（手札税2個は払えない）

    const atkErr = handleAction(s, "p2", { type: "attack", instanceId: tiga.instanceId })
    assert(atkErr === null, `6: ティガのアタックが通る（error=${atkErr ?? ""}）`)
    assert(s.isFlashTiming && (s.priorityPlayer as PlayerId) === "p1", "6: 相手アタック時のフラッシュ優先権が p1 にある")
    assert(handCardUseTax(s, "p1", { zone: "hand" }, "normal").total === 2, "6: 手札からの使用には2コア税が掛かる")
    assert(handCardUseTax(s, "p1", { zone: "trash" }, "normal").total === 0, "6: トラッシュからの使用には手札税が掛からない")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "6: リザーブ5では手札使用は不可（コスト5＋税2）")

    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTrash: true })
    assert(err === null, `6: リザーブ5でトラッシュ使用は可能（error=${err ?? ""}）`)
    assert(s.players.p1.reserve === 0, `6: コスト5のみ支払い（reserve=${s.players.p1.reserve}）`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "6: 相手スピリットが破壊された")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === OMEGA, "6: デッキの下に戻った")
}

console.log("=== 7. 自分のトラッシュが一切の効果を受けない（BS51-XX01）間は、トラッシュから使えない ===")
for (const immune of [false, true]) {
    const s = game(`cb10-077-trash-immune-${immune}`)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p1", KIVA, 1)
    s.players.p1.trashCards = [OMEGA]
    if (immune) {
        s.timedEffects.push({ content: [{ type: "playerRule", rule: { type: "trashCardsImmuneForPid", exceptOwnCardName: getCard("BS51-XX01").name } }], target: { kind: "player", pid: "p1" }, until: "game", ownerPid: "p1" })
    }
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "7: アタックが通る")
    const uiShows = trashMagicOptions(s, "p1", 0).some((o) => o.usable)
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", fromTrash: true })
    assert((err === null) === !immune, `7: 耐性${immune ? "あり＝断る" : "なし＝使える"}（error=${err ?? ""}）`)
    assert(uiShows === !immune, `7: 画面の表示も同じ（耐性${immune ? "あり" : "なし"}）`)
    if (immune) assert(s.players.p1.trashCards.includes(OMEGA) && s.players.p1.reserve === 10, "7: カードもコアも動かない")
}

console.log("✅ part2327: 全テスト通過")
