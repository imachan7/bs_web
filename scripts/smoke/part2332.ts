// smoke パート2332（BS51-10thX02 魔導双神ジェミナイズX：G51-22）
// - e1: 6色軽減シンボル（reductionAlsoColor）
// - e2: 召喚時任意で手札の光導スピリット/ブレイヴ1枚をノーコスト召喚（召喚時効果は発揮されない）
// - e3: 【星界放】Lv2-3 メインでターン1回、6色創界神コア2→自スピリットに置き、このターン中の自分のマジックを任意でもう1回発揮
//   - 支払った後に使ったマジックで再発揮確認が出る（使う＝2回発揮／使わない＝1回のみ）
//   - 同じターンに2枚目のマジックを使っても再発揮できる
//   - ジェミナイズXが2体とも【星界放】しても、1枚のマジックの再発揮は合計2回まで（Q8161）
//   - BS17-X05（【魔光芒】）と併用しても合計2回まで（Q8161）
//   - バースト効果には掛からない（Q8162）
//   - 【星界放】支払い前に使ったマジックには掛からない
//   - 支払い後にジェミナイズXが場を離れてもそのターン中は再発揮できる
//   - 次のターンには切れる
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { nexusKindRules } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { validateActivateAbility } from "../../server/src/logic/RuleValidator"

const GEMINI = "BS51-10thX02" // 魔導双神ジェミナイズX
const STEIN = "BS50-10thX02" // 魔羯邪神シュタイン・ボルグX（光導・召喚時トラッシュ回収あり）
const GW_6 = "BS47-10thX02" // 創界神ダン（6色）
const DRAW2 = "BS01-117" // ダブルドロー（メイン：2枚ドロー）
const BURST_SHIELD = "SD06-016" // 絶甲氷盾（バースト：ライフ+1）
const MAKOUKOU = "BS17-X05" // 【魔光芒】（magicRepeatGrant）
const VANILLA = "BS01-002" // ロクケラトプス
const LOW = "BS01-001" // ゴラドン

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GEMINI).name === "魔導双神ジェミナイズX", "BS51-10thX02")
    assert(getCard(DRAW2).name === "ダブルドロー", "BS01-117")
    assert(getCard(BURST_SHIELD).name === "絶甲氷盾", "SD06-016")
    assert(getCard(MAKOUKOU).effects.some((e) => e.kind === "keyword" && e.keyword === "makobo"), "BS17-X05は【魔光芒】持ち")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 25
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

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 6): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function activateE3(s: GameState, gem: CardInstance): void {
    handleAction(s, "p1", { type: "activateAbility", instanceId: gem.instanceId, effectId: "BS51-10thX02-e3" })
}

console.log("=== 1. e1: 6色軽減 & e2: 召喚時ノーコスト召喚（召喚時効果なし） ===")
{
    const s = game("gemini-e1-e2")
    putSpirit(s, "p1", VANILLA, 1)
    assert(effectiveCost(s, "p1", getCard(GEMINI)) === 5, `e1: 赤シンボルで軽減（cost=${effectiveCost(s, "p1", getCard(GEMINI))}）`)

    // トラッシュに光導カードを置いておく（STEINの召喚時効果がもし発揮したら手札に戻る）
    s.players.p1.trashCards = [GEMINI]
    s.players.p1.hand = [GEMINI, STEIN]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "GEMINI 召喚")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === STEIN), "e2: 手札の光導スピリットをノーコスト召喚")
    assert(s.players.p1.trashCards.includes(GEMINI), "e2: skipOnSummon により STEIN の召喚時効果は発揮されない")
}

console.log("=== 2. e3: 支払い前マジック不発 → 支払い後に任意で再発揮（する／しない）・2枚目も再発揮 ===")
{
    const s = game("gemini-e3-basic", true)
    const gem = putSpirit(s, "p1", GEMINI, 2) // Lv2
    const gw = putGw(s, "p1", GW_6, 6)

    // 2a. 支払い前に使ったマジックは再発揮しない
    s.players.p1.hand = [DRAW2]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "2a: ダブルドロー使用")
    assert(s.pendingChoice === null, "2a: 支払い前は再発揮の確認が出ない")
    assert(s.players.p1.hand.length === 2, `2a: 1回分（2枚）だけドロー（hand=${s.players.p1.hand.length}）`)

    // 2b. 【星界放】を起動（ターン1回）
    activateE3(s, gem)
    assert(gw.cores === 4 && gem.cores === 4, `2b: 創界神から2個移動（gw=${gw.cores}, gem=${gem.cores}）`)
    assert(validateActivateAbility(s, "p1", gem.instanceId, "BS51-10thX02-e3") !== null, "2b: ターン1回なので同ターン再起動不可")

    // 2c. 1枚目のマジック：再発揮する（options[0]）→ 計4枚ドロー
    s.players.p1.hand = [DRAW2]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "2c: ダブルドロー使用")
    assert(s.pendingChoice !== null && s.pendingChoice.magicRepeat !== undefined, "2c: 再発揮の確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice === null, "2c: 再発揮完了（3回目は出ない）")
    assert(s.players.p1.hand.length === 4, `2c: 2回発揮で4枚ドロー（hand=${s.players.p1.hand.length}）`)

    // 2d. 2枚目のマジック：再発揮しない（options[1]）→ 2枚ドローのみ
    s.players.p1.hand = [DRAW2]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "2d: ダブルドロー使用")
    assert(s.pendingChoice !== null && s.pendingChoice.magicRepeat !== undefined, "2d: 2枚目のマジックでも再発揮確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(s.pendingChoice === null, "2d: 見送りで完了")
    assert(s.players.p1.hand.length === 2, `2d: 見送り時は1回分（2枚）のみ（hand=${s.players.p1.hand.length}）`)

    // 2e. 支払い後にジェミナイズXが場を離れても、同じターン中は再発揮できる
    s.players.p1.field.spirits = []
    s.players.p1.hand = [DRAW2]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "2e: ダブルドロー使用")
    assert(s.pendingChoice !== null && s.pendingChoice.magicRepeat !== undefined, "2e: 場を離れた後でも再発揮確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.players.p1.hand.length === 4, `2e: 離脱後も2回発揮で4枚ドロー（hand=${s.players.p1.hand.length}）`)

    // 2f. 次のターンには切れる
    handleAction(s, "p1", { type: "endTurn" }) // -> p2 start
    handleAction(s, "p2", { type: "endTurn" }) // -> p1 start
    s.phase = "main"
    s.players.p1.hand = [DRAW2]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "2f: ダブルドロー使用")
    assert(s.pendingChoice === null && s.players.p1.hand.length === 2, "2f: 次ターンは切れて1回のみ")
}

console.log("=== 3. 重複上限: ジェミナイズX 2体／BS17-X05 併用でも合計2回まで（Q8161） ===")
{
    // 3a. ジェミナイズX 2体がどちらも【星界放】しても、1枚のマジックは計2回まで
    const s1 = game("gemini-e3-dup-two", true)
    const g1 = putSpirit(s1, "p1", GEMINI, 2)
    const g2 = putSpirit(s1, "p1", GEMINI, 2)
    putGw(s1, "p1", GW_6, 6)
    activateE3(s1, g1)
    if (s1.pendingChoice?.kind === "target") handleAction(s1, "p1", { type: "resolveChoice", instanceId: g1.instanceId })
    activateE3(s1, g2)
    if (s1.pendingChoice?.kind === "target") handleAction(s1, "p1", { type: "resolveChoice", instanceId: g2.instanceId })
    s1.players.p1.hand = [DRAW2]
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "3a: ダブルドロー使用")
    assert(s1.pendingChoice?.magicRepeat !== undefined, "3a (Q8161): 1回目の再発揮確認が出る")
    handleAction(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    assert(s1.pendingChoice === null, "3a (Q8161): 2体分あっても3回目は出ない")
    assert(s1.players.p1.hand.length === 4, `3a (Q8161): 合計2回（4枚ドロー）止まり（hand=${s1.players.p1.hand.length}）`)

    // 3b. BS17-X05（【魔光芒】）と併用しても合計2回まで
    const s2 = game("gemini-e3-dup-bs17x05", true)
    const gem = putSpirit(s2, "p1", GEMINI, 2)
    const mak = putSpirit(s2, "p1", MAKOUKOU, 4) // Lv2-3【魔光芒】
    putGw(s2, "p1", GW_6, 4)
    activateE3(s2, gem)
    if (s2.pendingChoice?.kind === "target") handleAction(s2, "p1", { type: "resolveChoice", instanceId: gem.instanceId })
    // BS17-X05 でアタック中のフラッシュでマジックを使用（【魔光芒】と BS51-10thX02 が両方有効）
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: mak.instanceId })
    handleAction(s2, "p2", { type: "pass" }) // p1 へ優先権
    s2.players.p1.hand = ["BS01-129"] // ポイズンシュート（フラッシュ：コア1除去）
    const opp = putSpirit(s2, "p2", VANILLA, 3)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "3b: ポイズンシュート使用")
    if (s2.pendingChoice?.kind === "target") {
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
    }
    assert(s2.pendingChoice?.magicRepeat !== undefined, "3b (Q8161): 再発揮確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! })
    if (s2.pendingChoice?.kind === "target") {
        handleAction(s2, "p1", { type: "resolveChoice", instanceId: opp.instanceId })
    }
    assert(s2.pendingChoice === null, "3b (Q8161): BS17-X05と併用しても3回目は出ない")
    assert(opp.cores === 1, `3b (Q8161): 合計2回（3→1）止まり（cores=${opp.cores}）`)
}

console.log("=== 4. バースト効果には掛からない（Q8162） ===")
{
    const s = game("gemini-e3-no-burst", true)
    const gem = putSpirit(s, "p1", GEMINI, 2)
    putGw(s, "p1", GW_6, 4)
    activateE3(s, gem)

    // 絶甲氷盾をバーストセットし、自分のライフ減少で発動
    s.players.p1.burst = BURST_SHIELD
    s.players.p1.reserve = 0 // 後ろのフラッシュ効果は払えないようにする
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    // バースト発動確認が出たら発動する
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(s.pendingChoice?.magicRepeat === undefined, "4 (Q8162): バースト効果に再発揮の確認は出ない")
    assert(s.players.p1.life === 5, `4 (Q8162): 絶甲氷盾のバースト効果（ライフ+1）は1回のみ（5→4→5。life=${s.players.p1.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2332）")
