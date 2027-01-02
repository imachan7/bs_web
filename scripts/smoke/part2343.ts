// smoke パート2343（CB09-061 仮面ライダーブレイド キングフォーム ［2］：accelCostMod scope:"self" perOwnTegamoto・【チェンジ】。REST_PARTS_gw13.md）
import { handAbilityEffectiveCost } from "../../shared/cost"
import {
    assert,
    createGame,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState } from "./helpers"

const BLADE_KING = "CB09-061" // 仮面ライダーブレイド キングフォーム ［2］（黄・コスト8・仮面/四道）
const BLADE_2 = "CB08-051" // 仮面ライダーブレイド ［2］（黄・コスト4・仮面/四道）
const OTHER_CHANGE = "CB04-X01" // 仮面ライダービルド ラビットタンクハザードフォーム（赤・チェンジ7軽減赤4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BLADE_KING).deckName === "仮面ライダーブレイド キングフォーム ［2］" && getCard(BLADE_KING).type === "spirit", "BLADE_KINGはCB09-061")
    assert(getCard(BLADE_2).family.includes("仮面") && getCard(BLADE_2).family.includes("四道"), "BLADE_2は仮面＆四道")
    assert(getCard(OTHER_CHANGE).effects.some((e) => e.kind === "handActivated" && e.keyword === "change"), "OTHER_CHANGEは別チェンジ持ち")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function changeCost(s: GameState, cardId: string): number {
    const c = getCard(cardId)
    const e = c.effects.find((ef) => ef.kind === "handActivated" && ef.keyword === "change")
    if (e === undefined || e.kind !== "handActivated" || !("pay" in e.cost)) {
        throw new Error(`${cardId}にチェンジ効果がありません`)
    }
    const serverCost = handAbilityEffectiveCost(s, "p1", e.cost.pay, e.cost.reduction, c, "hand", "change")
    const viewCost = handAbilityEffectiveCost(viewFor(s, { kind: "player", pid: "p1" }), "p1", e.cost.pay, e.cost.reduction, c, "hand", "change")
    assert(serverCost === viewCost, `サーバー(${serverCost})と画面ビュー(${viewCost})のコストが一致すること`)
    return serverCost
}

console.log("=== 1. アタックステップで手元0枚・3枚（表2+裏1）・7枚 → 13・7・1（最大-12） ===")
{
    const s = game("061-cost-attack")
    s.phase = "attack"
    s.players.p1.hand = [BLADE_KING]
    s.players.p1.tegamoto = []
    s.players.p1.tegamotoFaceDown = []
    assert(changeCost(s, BLADE_KING) === 13, `手元0枚は13 (got=${changeCost(s, BLADE_KING)})`)

    s.players.p1.tegamoto = [VANILLA, VANILLA]
    s.players.p1.tegamotoFaceDown = [VANILLA]
    assert(changeCost(s, BLADE_KING) === 7, `手元3枚（表2＋裏1）は7 (got=${changeCost(s, BLADE_KING)})`)

    s.players.p1.tegamoto = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA]
    assert(changeCost(s, BLADE_KING) === 1, `手元7枚は最大-12で1 (got=${changeCost(s, BLADE_KING)})`)

    // 相手のアタックステップでも同じ
    s.turnPlayer = "p2"
    s.players.p1.tegamoto = [VANILLA, VANILLA, VANILLA]
    s.players.p1.tegamotoFaceDown = []
    assert(changeCost(s, BLADE_KING) === 7, `相手のアタックステップでも手元3枚は7 (got=${changeCost(s, BLADE_KING)})`)
}

console.log("=== 2. メインステップでは13のまま ===")
{
    const s = game("061-cost-main")
    s.phase = "main"
    s.players.p1.hand = [BLADE_KING]
    s.players.p1.tegamoto = [VANILLA, VANILLA, VANILLA]
    assert(changeCost(s, BLADE_KING) === 13, `メインステップでは13 (got=${changeCost(s, BLADE_KING)})`)
}

console.log("=== 3. 手札のほかの【チェンジ】は変わらない（手札・場のどちらにCB09-061があっても） ===")
{
    const s = game("061-other-change")
    s.phase = "attack"
    s.players.p1.hand = [BLADE_KING, OTHER_CHANGE]
    s.players.p1.tegamoto = [VANILLA, VANILLA, VANILLA]
    assert(changeCost(s, OTHER_CHANGE) === 7, `手札のCB09-061は他のチェンジに影響しない (got=${changeCost(s, OTHER_CHANGE)})`)

    putOnField(s, "p1", BLADE_KING, 1)
    assert(changeCost(s, OTHER_CHANGE) === 7, `場のCB09-061も他のチェンジに影響しない (got=${changeCost(s, OTHER_CHANGE)})`)
}

console.log("=== 4. e2 実際に手元6枚（実コスト1）で【チェンジ】を使用し、BP0デッキ下戻し＋回復入れ替え ===")
{
    const s = game("061-use-change")
    const ally = putOnField(s, "p1", BLADE_2, 1)
    ally.isRested = true
    const atk = putOnField(s, "p1", VANILLA, 1)
    const opp = putOnField(s, "p2", VANILLA, 1) // BP1000 → BP-20000で0 → デッキ下
    s.players.p1.hand = [BLADE_KING]
    s.players.p1.tegamoto = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.reserve = 1 // コスト1しか無い状態で使用できること
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "フラッシュを開くためのアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パスでp1フラッシュへ")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-061-e2" })
    assert(err === null, `e2: 実コスト1で【チェンジ】が使用できること (err=${err})`)
    assert(s.players.p1.reserve === 0, `1コスト支払われていること (reserve=${s.players.p1.reserve})`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp.instanceId), "BP0になった相手スピリットがデッキ下に戻ること")
    const swapped = s.players.p1.field.spirits.find((sp) => sp.cardId === BLADE_KING)
    assert(swapped !== undefined && !swapped.isRested, "仮面＆四道の味方スピリットと回復状態で入れ替わること")
}

console.log("すべてのチェックに合格しました 🎉（part2343）")
