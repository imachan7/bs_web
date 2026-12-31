// smoke パート2329（BS50-10thX02 魔羯邪神シュタイン・ボルグX：G50-30）
// - e1: 6色軽減シンボル（reductionAlsoColor）
// - e2: 召喚時に自分のトラッシュの光導カード1枚を手札に戻す
// - e3: 【星界放】前半（相手スピリットコア1→リザーブ）は強制、後半（6色創界神コア2→自分のスピリット）は任意で前半解決前に決める
//   - 支払ったとき、前半のコアもトラッシュへ置かれる
//   - 同じターン中の2回目のアタック（支払わない）でも、この効果で減るコアはトラッシュへ置かれる
//   - 支払ったターン、アタックによるライフ減少も効果によるライフ減少（lifeCrush dest:"reserve"）もトラッシュへ置かれる
//   - 別のカードの効果によるコア除去はリザーブのまま（巻き込まない）
//   - 既存の lifeDamageCoresTo（alsoByEffect なし：SJ13-03）は効果によるライフ減少を巻き込まない
//   - 次のターンには効果切れでリザーブに戻る
//   - 支払わないとき、前半のコアもライフ減少もリザーブのまま
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { nexusKindRules } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"

function passAllFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

const STEIN = "BS50-10thX02" // 魔羯邪神シュタイン・ボルグX
const LEO = "BS50-10thX03" // 獅機龍神ストライクヴルム・レオX（光導・アタック要員兼トラッシュ回収対象）
const GW_6 = "BS47-10thX02" // 創界神ダン（6色）
const VANILLA = "BS01-002" // ロクケラトプス（コスト1赤）
const POISON = "BS01-129" // ポイズンシュート（スピリット上のコア1→リザーブ）
const SCISSOR = "SJ13-03" // 大魔鋏デス・シザー（alsoByEffect なしの lifeDamageCoresTo）
const LOW = "BS01-001" // ゴラドン

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(STEIN).name === "魔羯邪神シュタイン・ボルグX", "BS50-10thX02")
    assert(getCard(GW_6).colors.length === 6, "創界神ダンは6色")
    assert(getCard(SCISSOR).name === "大魔鋏デス・シザー", "SJ13-03")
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

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 4): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. e1: 6色軽減シンボル & e2: 召喚時トラッシュの光導カード回収 ===")
{
    const s = game("stein-e1-e2")
    // 赤のスピリットがいても紫の軽減として数えられる（コスト6・軽減3 → 1軽減で5）
    putSpirit(s, "p1", VANILLA, 1)
    const cost = effectiveCost(s, "p1", getCard(STEIN))
    assert(cost === 5, `e1: 赤シンボルで軽減が効く（cost=${cost}）`)

    s.players.p1.hand = [STEIN]
    s.players.p1.trashCards = [LEO, LOW]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(s.players.p1.hand.includes(LEO), "e2: トラッシュの光導カードを手札に戻す")
    assert(!s.players.p1.trashCards.includes(LEO), "e2: トラッシュから消えている")
    assert(s.players.p1.trashCards.includes(LOW), "e2: 光導以外は残る")
}

console.log("=== 2. e3 対話: 支払うか前半より先に決め、払うと前半のコアもトラッシュへ ===")
{
    const s = game("stein-e3-pay-order", true)
    const stein = putSpirit(s, "p1", STEIN, 2) // Lv2
    const gw = putGw(s, "p1", GW_6, 4)
    const opp1 = putSpirit(s, "p2", VANILLA, 3)
    const opp2 = putSpirit(s, "p2", VANILLA, 3)
    s.phase = "attack"

    handleAction(s, "p1", { type: "attack", instanceId: stein.instanceId })
    // 先に【星界放】の支払い確認が出る（まだ相手スピリットのコアは減っていない）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "e3: 前半解決前に支払うかの選択が出る")
    assert(opp1.cores === 3 && opp2.cores === 3, "e3: 支払い選択の時点ではまだ相手スピリットのコアが減っていない")

    // 「支払う」（options[0]）を選ぶ
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 次に前半 removeCores の対象選択が出る
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "e3: 支払い後に前半コア除去の対象選択が出る")
    assert(gw.cores === 2 && stein.cores === 4, `e3: 創界神から2個を自スピリットへ移動（gw=${gw.cores}, stein=${stein.cores}）`)

    const resBefore = s.players.p2.reserve
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(opp1.cores === 2, `e3: 相手スピリットのコアが1個減る（cores=${opp1.cores}）`)
    assert(s.players.p2.trashCores === trashBefore + 1 && s.players.p2.reserve === resBefore, `e3: 前半のコアもリザーブではなくトラッシュへ（trash=${s.players.p2.trashCores}, res=${s.players.p2.reserve}）`)

    // フラッシュをパスしてライフを通す → アタックによるライフ減少もトラッシュへ
    passAllFlash(s)
    handleAction(s, "p2", { type: "takeLife" }) // ブロックせずライフで受ける
    passAllFlash(s)
    assert(s.players.p2.life === 4, `e3: アタックでライフが減る（life=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 2 && s.players.p2.reserve === resBefore, `e3: アタックによるライフ減少もトラッシュへ（trash=${s.players.p2.trashCores}, res=${s.players.p2.reserve}）`)

    // 同じターン中、効果によるライフ減少（lifeCrush dest:"reserve"）もトラッシュへ
    resolveAction(s, "p1", stein, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === 3, `e3: lifeCrush でライフが減る（life=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 3 && s.players.p2.reserve === resBefore, `e3: 効果によるライフ減少もトラッシュへ（trash=${s.players.p2.trashCores}, res=${s.players.p2.reserve}）`)

    // 別のカード（ポイズンシュート）のコア除去はトラッシュではなくリザーブのまま
    const resBeforeOther = s.players.p2.reserve
    const trashBeforeOther = s.players.p2.trashCores
    resolveAction(s, "p1", null, { type: "removeCores", count: 1, from: ["spirit"], to: "reserve", target: "one", side: "opponent" })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId })
    }
    assert(s.players.p2.reserve === resBeforeOther + 1 && s.players.p2.trashCores === trashBeforeOther, `e3: 他カードのコア除去はリザーブのまま（res=${s.players.p2.reserve}, trash=${s.players.p2.trashCores}）`)

    // 同じターン中の2回目の光導アタック（星界放を支払わない）でも、この効果で減るコアはトラッシュへ
    const leo = putSpirit(s, "p1", LEO, 1)
    const resBefore2nd = s.players.p2.reserve
    const trashBefore2nd = s.players.p2.trashCores
    handleAction(s, "p1", { type: "attack", instanceId: leo.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "e3 2回目: 支払い確認が出る")
    // 支払わない（options[1]）を選ぶ
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "e3 2回目: 前半コア除去の対象選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(s.players.p2.trashCores === trashBefore2nd + 1 && s.players.p2.reserve === resBefore2nd, `e3 2回目: 支払わなくても同じターン中はこの効果のコア除去がトラッシュへ（trash=${s.players.p2.trashCores}, res=${s.players.p2.reserve}）`)
    passAllFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    passAllFlash(s)

    // 次のターン（ターン終了→相手ターン開始）には効果切れでリザーブに戻る
    handleAction(s, "p1", { type: "endTurn" }) // -> p2 start
    const resNext = s.players.p2.reserve
    const trashNext = s.players.p2.trashCores
    resolveAction(s, "p1", stein, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.reserve === resNext + 1 && s.players.p2.trashCores === trashNext, `e3 次ターン: 効果切れでリザーブへ戻る（res=${s.players.p2.reserve}, trash=${s.players.p2.trashCores}）`)
}

console.log("=== 3. e3 支払わないとき: 前半のコア除去もライフ減少もリザーブ ===")
{
    const s = game("stein-e3-decline", true)
    const stein = putSpirit(s, "p1", STEIN, 2)
    putGw(s, "p1", GW_6, 4)
    const opp = putSpirit(s, "p2", VANILLA, 3)
    s.phase = "attack"

    const resBefore = s.players.p2.reserve
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "attack", instanceId: stein.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "支払わない: 選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(s.pendingChoice === null, "支払わない: 対象1体なので前半は自動解決")
    assert(opp.cores === 2 && s.players.p2.reserve === resBefore + 1 && s.players.p2.trashCores === trashBefore, `支払わない: 前半のコアはリザーブへ（res=${s.players.p2.reserve}, trash=${s.players.p2.trashCores}）`)

    passAllFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    passAllFlash(s)
    assert(s.players.p2.life === 4 && s.players.p2.reserve === resBefore + 2 && s.players.p2.trashCores === trashBefore, `支払わない: ライフ減少もリザーブへ（res=${s.players.p2.reserve}, trash=${s.players.p2.trashCores}）`)
}

console.log("=== 4. 既存 lifeDamageCoresTo（alsoByEffect なし：SJ13-03）は効果によるライフ減少を巻き込まない ===")
{
    const s = game("sj13-03-no-also-by-effect")
    const sp = putSpirit(s, "p1", LEO, 2)
    // SJ13-03 の timedEffect（alsoByEffect なし）を付与
    s.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p2" },
        until: "battle",
        content: [{ type: "lifeDamageCoresTo", to: "trash" }],
    })
    const resBefore = s.players.p2.reserve
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p1", sp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.reserve === resBefore + 1 && s.players.p2.trashCores === trashBefore, `SJ13-03: alsoByEffect なしは lifeCrush をトラッシュへ送らない（res=${s.players.p2.reserve}, trash=${s.players.p2.trashCores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2329）")
