// smoke パート2336（BS51-10thX04：『煌臨/アタック時』ターンに1回・REST_PARTS_gw10.md）
import {
    assert,
    createGame,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const GRAN_SAGITT = "BS51-10thX04" // 超龍騎神グラン・サジット・ノヴァ
const SAGITT_X = "BS50-10thX01" // 光龍騎神サジット・アポロドラゴンX
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GRAN_SAGITT).name === "超龍騎神グラン・サジット・ノヴァ", "GRAN_SAGITTはBS51-10thX04")
    assert(getCard(SAGITT_X).name.includes("サジット"), "SAGITT_Xは名前に「サジット」を含む")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 5
    s.players.p2.reserve = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. 回復だけ使っても、同じターンにアタック時で2回目を発揮できない ===")
{
    const s = game("e2-refresh-only", true)
    const me = putOnField(s, "p1", GRAN_SAGITT, 1) // Lv1
    me.isRested = true
    me.kourinOrigins = [SAGITT_X]

    fireTrigger(s, "p1", me, "onKourin")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.confirm === true, "任意発動の確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.confirm === true, "回復するかの確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(!me.isRested, "回復した")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "ライフをボイドに置く個数選択が出る")
    const zeroOpt = s.pendingChoice!.options?.find((o) => o.includes("0") || o.includes("置かない"))
    assert(zeroOpt !== undefined, "0個の選択肢がある")
    handleAction(s, "p1", { type: "resolveChoice", option: zeroOpt! })
    assert(s.pendingChoice === null, "ライフ選択が閉じた")
    assert(s.players.p2.life === 5, "ライフは減らさなかった")

    // 同じターンにアタック時を発火しても2回目は発揮できない
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.pendingChoice === null, "ターンに1回を使い切ったため2回目の確認は出ない")
    assert(me.isRested && s.players.p2.life === 5, "回復もライフ減少も起きない")
}

console.log("=== 2. ライフだけ使っても、同じターンにアタック時で2回目を発揮できない ===")
{
    const s = game("e2-life-only", true)
    const me = putOnField(s, "p1", GRAN_SAGITT, 1)
    me.isRested = true
    me.kourinOrigins = [SAGITT_X]

    fireTrigger(s, "p1", me, "onKourin")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.confirm === true, "任意発動の確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.confirm === true, "回復するかの確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" }) // 回復は断る
    assert(me.isRested, "回復しなかった")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "ライフ個数選択が出る")
    const twoOpt = s.pendingChoice!.options?.find((o) => o.includes("2"))
    assert(twoOpt !== undefined, "2個の選択肢がある")
    handleAction(s, "p1", { type: "resolveChoice", option: twoOpt! })
    assert(s.players.p2.life === 3, "相手のライフが2個ボイドに置かれた")

    // 同じターンにアタック時を発火しても2回目は発揮できない
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.pendingChoice === null, "ターンに1回を使い切ったため2回目の確認は出ない")
    assert(me.isRested && s.players.p2.life === 3, "回復も追加ライフ減少も起きない")
}

console.log("=== 3. 煌臨元に「サジット」が無いとライフは減らない ===")
{
    const s = game("e2-no-sagitt", false)
    const me = putOnField(s, "p1", GRAN_SAGITT, 1)
    me.isRested = true
    me.kourinOrigins = [VANILLA]

    fireTrigger(s, "p1", me, "onKourin")
    assert(!me.isRested, "回復はできる")
    assert(s.players.p2.life === 5, "「サジット」が無いので相手のライフは減らない")
}

console.log("=== 4. 相手のアタックステップでは「サジット」があっても回復だけ ===")
{
    const s = game("e2-opp-attack", false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const me = putOnField(s, "p1", GRAN_SAGITT, 1)
    me.isRested = true
    me.kourinOrigins = [SAGITT_X]

    fireTrigger(s, "p1", me, "onKourin")
    assert(!me.isRested, "相手のアタックステップでも回復はできる")
    assert(s.players.p2.life === 5, "相手のアタックステップなのでライフは減らない")
}

console.log("=== 5. 『煌臨時』に使っていなければ、アタック時に回復してライフもボイドに置ける ===")
{
    const s = game("e2-attack", false)
    const me = putOnField(s, "p1", GRAN_SAGITT, 1)
    me.kourinOrigins = [SAGITT_X]
    const life = s.players.p2.life
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack")
    assert(!me.isRested && s.players.p2.life === life - 2, `回復し、ライフのコア2個をボイドに置いた（ライフ${s.players.p2.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2336）")
