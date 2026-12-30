// smoke パート2349（CB09-043 ガメル（完全体）。docs/design/REST_PARTS_gw15.md・CB0911_PLAN_basic.md）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { effectiveBp } from "../../shared/rules"

const GAMEL_FULL = "CB09-043" // ガメル（完全体）（紫・コスト8・Lv1:1/6000, Lv2:3/10000, Lv3:5/15000）
const GAMEL = "CB08-023" // ガメル（紫・コスト5）
const CELL_MEDAL = "CB08-077" // セルメダル（紫・マジック：メイン＝フィールドに置き1コアで1ドロー／フラッシュ＝フィールドに置きBP+2000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const DESTROY_FLASH = "BS01-122" // フレイムテンペスト（フラッシュ：BP3000以下すべて破壊）

function game(name: string, interactive = false): GameState {
    const s = createGame(`part2349-${name}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard++ < 10) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `passFlash: ${err}`)
    }
}

function totalCards(s: GameState, pid: PlayerId): number {
    const p = s.players[pid]
    return (
        p.deck.length +
        p.hand.length +
        p.trashCards.length +
        p.field.spirits.length +
        p.field.ultimates.length +
        p.field.nexuses.length +
        p.field.grandwalkers.length +
        p.field.magics.length +
        p.field.combinedBraves.length +
        p.excludedCards.length +
        p.tegamoto.length +
        (p.burst !== null ? 1 : 0)
    )
}

console.log("=== 0. カードデータ機械確認 ===")
{
    const c = getCard(GAMEL_FULL)
    assert(c.name === "ガメル（完全体）" && c.type === "spirit" && c.cost === 8, "CB09-043基本項目")
    assert(c.effects.length === 3, "CB09-043は効果3本")
}

console.log("=== 1. Q13738・Q13740：「ガメル」アタック時に戻して無償召喚（コアを戻すガメルから払って消滅扱いにならず手札へ・アタック引き継がない） ===")
{
    const s = game("return-gamel-free-summon")
    const gamel = putSpirit(s, "p1", GAMEL, 1)
    s.players.p1.reserve = 0 // リザーブ0・ガメルのコア1を載せて召喚（Q13738）
    s.players.p1.hand = [GAMEL_FULL]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: gamel.instanceId }) === null, "ガメルでアタック")
    const full = s.players.p1.field.spirits.find((sp) => sp.cardId === GAMEL_FULL)
    assert(full !== undefined && full.cores === 1, "ガメル（完全体）がガメルのコア1で無償召喚された")
    assert(s.players.p1.hand.includes(GAMEL), "Q13738: コア0になっても消滅せず手札に戻った")
    assert(s.battle !== null && s.battle.attackerInstanceId !== full?.instanceId, "Q13740: アタックを引き継がない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === s.battle?.attackerInstanceId), "アタック中のスピリット不在のままバトル継続")

    // 不一致名：「ガメル（完全体）」のアタックでは2枚目は出ない
    const s2 = game("wrong-name")
    const atkFull = putSpirit(s2, "p1", GAMEL_FULL, 1)
    s2.players.p1.hand = [GAMEL_FULL]
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atkFull.instanceId }) === null, "ガメル（完全体）アタック")
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.hand.includes(GAMEL_FULL), "名前不一致では召喚されない")
}

console.log("=== 2. アタック時（BP比べで相手スピリット破壊）→ 対話でトラッシュの「セルメダル」フラッシュ効果を無償発揮＆枚数保存 ===")
{
    const s = game("bp-destroy-cell-medal-flash", true)
    const full = putSpirit(s, "p1", GAMEL_FULL, 3) // Lv2（BP10000）
    const blocker = putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.trashCards = [CELL_MEDAL]
    const beforeTotal = totalCards(s, "p1")
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: full.instanceId }) === null, "ガメル（完全体）アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "p2ブロック")
    passFlash(s)
    // BP比べで相手スピリット破壊 → CB09-043-e2 の発動確認
    assert(s.pendingChoice?.pid === "p1", `セルメダル発揮確認: ${s.pendingChoice?.prompt}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    // メイン／フラッシュ選択が出る
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.options?.length ?? 0) === 2, `メイン/フラッシュ選択: ${s.pendingChoice?.options?.join(" / ")}`)
    const flashOpt = s.pendingChoice!.options!.find((o) => o.includes("フラッシュ"))
    assert(flashOpt !== undefined, "フラッシュの選択肢がある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: flashOpt! }) === null, "フラッシュを選ぶ")
    // 残りの対象選択等があれば答える
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        if (s.pendingChoice.candidates[0]) {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0] }) === null, "対象選択")
        } else if (s.pendingChoice.options?.[0]) {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, "オプション選択")
        } else break
    }
    assert(!s.players.p1.trashCards.includes(CELL_MEDAL), "セルメダルがトラッシュから移動した")
    assert(s.players.p1.field.magics.some((m) => m.cardId === CELL_MEDAL), "セルメダルがフィールドに置かれた")
    assert(totalCards(s, "p1") === beforeTotal, `総カード枚数が保存されている（before=${beforeTotal}, after=${totalCards(s, "p1")}）`)
}

console.log("=== 3. アタック中に別カードの効果で相手スピリットを破壊 → メイン効果発揮＆Lv2アタック中BP+3000/枚 ===")
{
    const s = game("effect-destroy-cell-medal-main-and-bp", true)
    const full = putSpirit(s, "p1", GAMEL_FULL, 4) // Lv2（セルメダルメインのコア1個除去後もLv2を維持する）
    const opp = putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.trashCards = [CELL_MEDAL, CELL_MEDAL]
    s.players.p1.hand = [DESTROY_FLASH]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: full.instanceId }) === null, "ガメル（完全体）Lv2アタック")
    // セルメダル0枚なのでBP10000
    assert(effectiveBp(s, "p1", full) === 10000, `セルメダル0枚でBP10000（実際=${effectiveBp(s, "p1", full)}）`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    // フラッシュで相手スピリットを破壊
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p1フレイムテンペストで相手破壊")
    // 相手スピリットが破壊され、ガメル（完全体）のアタック中なので CB09-043-e2 が発火
    let resolvedMain = false
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        if (s.pendingChoice.options?.includes("発動する")) {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: "発動する" }) === null, "発動する")
        } else if (s.pendingChoice.options?.some((o) => o.includes("メイン"))) {
            const mainOpt = s.pendingChoice.options.find((o) => o.includes("メイン"))!
            resolvedMain = true
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: mainOpt }) === null, "メイン効果を選ぶ")
        } else if (s.pendingChoice.options?.[0]) {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, "選択応答")
        } else if (s.pendingChoice.candidates[0]) {
            assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0] }) === null, "対象選択")
        } else break
    }
    assert(resolvedMain, "トラッシュ同名2枚でも対象選択を挟まずメイン効果を選べた")
    assert(s.players.p1.field.magics.filter((m) => m.cardId === CELL_MEDAL).length === 1, "セルメダル1枚がフィールドに置かれた")
    assert(s.players.p1.trashCards.filter((id) => id === CELL_MEDAL).length === 1, "もう1枚はトラッシュに残る")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "相手スピリットが破壊された")
    // アタック中かつフィールドにセルメダル1枚 → BP 10000 + 3000 = 13000
    assert(effectiveBp(s, "p1", full) === 13000, `セルメダル1枚でBP13000（実際=${effectiveBp(s, "p1", full)}）`)

    // もう1枚フィールドに置くとBP 10000 + 6000 = 16000
    s.players.p1.field.magics.push(createInstance(CELL_MEDAL, s.turn, 0))
    assert(effectiveBp(s, "p1", full) === 16000, `セルメダル2枚でBP16000（実際=${effectiveBp(s, "p1", full)}）`)

    // Lv1に下がるとBP+3000は消える（Lv1素BP6000）
    full.cores = 1
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", full) === 6000, `Lv1ではBP+3000しない（実際=${effectiveBp(s, "p1", full)}）`)
}

console.log("=== 4. アタック中でないとき（別スピリットのアタック中）は CB09-043-e2 も e3 も発火しない ===")
{
    const s = game("not-self-attack", true)
    const full = putSpirit(s, "p1", GAMEL_FULL, 3) // Lv2
    const other = putSpirit(s, "p1", GAMEL, 1) // BP4000（フレイムテンペストで破壊されない別スピリット）
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.field.magics.push(createInstance(CELL_MEDAL, s.turn, 0))
    s.players.p1.trashCards = [CELL_MEDAL]
    s.players.p1.hand = [DESTROY_FLASH]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: other.instanceId }) === null, "別スピリットがアタック")
    // ガメル（完全体）はアタックしていないのでBP+3000しない
    assert(effectiveBp(s, "p1", full) === 10000, `自身アタック中でなければBP10000（実際=${effectiveBp(s, "p1", full)}）`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p1フラッシュで相手破壊")
    assert(s.pendingChoice === null, "別スピリットのアタック中なのでCB09-043-e2は発火しない")
    assert(s.players.p1.trashCards.includes(CELL_MEDAL), "セルメダルはトラッシュのまま")
}

console.log("すべてのチェックに合格しました 🎉（part2349）")
