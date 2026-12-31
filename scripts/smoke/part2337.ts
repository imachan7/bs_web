// smoke パート2337（BS51-X01：【天照界放：1】・withArea + timedEffect.pierce・REST_PARTS_gw10.md）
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
import { clearBattle } from "../../server/src/logic/GameState"

const GRAN_TERRACE = "BS51-X01" // 天照龍神グラン・テラス
const AMATERASU = "BS51-X08" // 創界神アマテラス
const ARMOR_RED = "BS17-035" // 金剛戦艦ドレッドノーグ（Lv1-2【重装甲：赤/紫】）
const KAGEMUSHA = "BS32-031" // 機巧武者S23（【影武者】）
const SUMMON_DRAW = "BS01-038" // 召喚時1ドローのスピリット
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GRAN_TERRACE).name === "天照龍神グラン・テラス", "GRAN_TERRACEはBS51-X01")
    assert(getCard(AMATERASU).name === "創界神アマテラス" && getCard(AMATERASU).nexusKind === "grandwalker", "AMATERASUは創界神アマテラス")
    assert(getCard(ARMOR_RED).name === "金剛戦艦ドレッドノーグ", "ARMOR_REDは重装甲：赤/紫持ち")
    assert(getCard(KAGEMUSHA).name === "機巧武者S23", "KAGEMUSHAは【影武者】持ち")
    assert(getCard(SUMMON_DRAW).type === "spirit", "SUMMON_DRAWは召喚時1ドロー")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 6
    s.players.p2.reserve = 6
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. コアを置くと【重装甲：赤】持ちをデッキの下に戻し、別の【重装甲：赤】持ちにも効果無効が掛かり、自身は回復する ===")
{
    const s = game("x01-pierce", false)
    const me = putOnField(s, "p1", GRAN_TERRACE, 1)
    const gw = putOnField(s, "p1", AMATERASU, 2)
    const oppArmor = putOnField(s, "p2", ARMOR_RED, 1)
    const oppArmor2 = putOnField(s, "p2", ARMOR_RED, 1)
    const deckBefore = s.players.p2.deck.length
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppArmor.instanceId), "前提：重装甲持ちが場にいる")

    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    const bouncedOne = !s.players.p2.field.spirits.some((x) => x.instanceId === oppArmor.instanceId) || !s.players.p2.field.spirits.some((x) => x.instanceId === oppArmor2.instanceId)
    const remained = s.players.p2.field.spirits.find((x) => x.instanceId === oppArmor.instanceId || x.instanceId === oppArmor2.instanceId)
    assert(bouncedOne && remained !== undefined, "【重装甲：赤】持ち1体をデッキの下に戻せた")
    assert(remained!.timedEffectsDisabled === true, "残った【重装甲：赤】持ちにも効果無効が貫通して掛かる（Q8134）")
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === ARMOR_RED, "デッキの一番下に戻っている")
    assert(gw.cores === 1, "創界神アマテラスのコアが1個減った")
    assert(me.cores === 2, "グラン・テラスにコアが1個置かれた")
    assert(!me.isRested, "グラン・テラスが回復した")
}

console.log("=== 2. 【影武者】で付け替えると付け替え先だけが効果無効とデッキの下戻しの両方を受ける（Q8140） ===")
{
    const s = game("x01-kagemusha", true)
    const me = putOnField(s, "p1", GRAN_TERRACE, 1)
    putOnField(s, "p1", AMATERASU, 2)
    const oppSoul = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSoul.instanceId }
    const oppOther = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.hand = [KAGEMUSHA]
    s.players.p2.reserve = 10

    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    // 1) コアを置くか確認
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.confirm === true, "【天照界放：1】のコア置き確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 2) デッキの下に戻す1体を選ぶ（oppSoul を選ぶ）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "戻す対象の選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSoul.instanceId })
    // 3) 【影武者】の確認が1回だけ出る
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "相手に【影武者】の付け替え確認が出る")
    const optIdx = s.pendingChoice!.options?.findIndex((o) => o.includes("機巧武者S23")) ?? -1
    assert(optIdx >= 0, "選択肢に【影武者】の機巧武者S23がある")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![optIdx]! })
    // 召喚時の支払い・コア配置の確認を完了させる（付け替え確認が2回目に出ていないことも確認）
    let extraRedirect = 0
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const p = s.pendingChoice
        if (p.prompt.includes("付け替え") || p.prompt.includes("影武者")) extraRedirect++
        if (p.options && p.options.length > 0) {
            handleAction(s, p.pid, { type: "resolveChoice", option: p.options[0]! })
        } else if (p.candidates.length > 0) {
            handleAction(s, p.pid, { type: "resolveChoice", instanceId: p.candidates[0]! })
        } else {
            handleAction(s, p.pid, { type: "resolveChoice" })
        }
    }
    assert(extraRedirect === 0 && s.pendingChoice === null, "【影武者】解決後に追加の付け替え確認は出ない（1回だけ）")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSoul.instanceId), "元の対象（ソウルコア持ち）は場に残る")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppOther.instanceId), "他の相手スピリットも場に残る")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === KAGEMUSHA), "付け替え先の【影武者】だけがデッキの下に戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === KAGEMUSHA, "デッキの一番下が機巧武者S23")
    assert(!oppSoul.timedEffectsDisabled && !oppOther.timedEffectsDisabled, "元の相手スピリットたちは効果を失っていない")
}

console.log("=== 3. あとから召喚した相手の『召喚時』が止まり、バトルが終わると戻る（Q8138） ===")
{
    const s = game("x01-after-summon", false)
    const me = putOnField(s, "p1", GRAN_TERRACE, 1)
    putOnField(s, "p1", AMATERASU, 2)
    putOnField(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    // バトル中に相手が召喚時1ドローのスピリットを場に出しても発揮しない
    const handBefore = s.players.p2.hand.length
    const late = putOnField(s, "p2", SUMMON_DRAW, 1)
    assert(late.timedEffectsDisabled === true, "バトル中に後から出た相手スピリットも効果無効が掛かる")
    fireTrigger(s, "p2", late, "onSummon")
    assert(s.players.p2.hand.length === handBefore, "バトル中は『召喚時』1ドローが発揮しない")

    // バトル終了後は戻る
    clearBattle(s)
    const afterBattle = putOnField(s, "p2", SUMMON_DRAW, 1)
    assert(!afterBattle.timedEffectsDisabled, "バトル終了後は効果無効が消える")
    fireTrigger(s, "p2", afterBattle, "onSummon")
    assert(s.players.p2.hand.length === handBefore + 1, "バトル終了後は『召喚時』1ドローが発揮する")
}

console.log("=== 4. コアを置かなければBP20000以下破壊だけで回復せず、【重装甲：赤】も貫通しない（Q8133） ===")
{
    const s = game("x01-no-pay", false)
    const me = putOnField(s, "p1", GRAN_TERRACE, 1)
    // 創界神アマテラスを置かない → else 側だけ
    const oppArmor = putOnField(s, "p2", ARMOR_RED, 1)
    const oppSmall = putOnField(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppArmor.instanceId), "コアを置かない破壊は【重装甲：赤】を貫通しない")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "BP20000以下の相手スピリットは破壊された")
    assert(me.isRested, "コアを置かなかったので回復しない")
}

console.log("=== 5. 相手のスピリット/アルティメットがいなければ、コアを置いて回復だけすることはできない ===")
{
    const s = game("x01-no-target", false)
    const me = putOnField(s, "p1", GRAN_TERRACE, 1)
    const gw = putOnField(s, "p1", AMATERASU, 2)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(gw.cores === 2 && me.cores === 1, "コアは動かない")
    assert(me.isRested, "回復しない")
}

console.log("=== 6. 回復状態のままでも、コアを置いてデッキの下に戻せる（回復は「ことで」の外） ===")
{
    const s = game("x01-not-rested", false)
    const me = putOnField(s, "p1", GRAN_TERRACE, 1)
    const gw = putOnField(s, "p1", AMATERASU, 2)
    putOnField(s, "p2", ARMOR_RED, 1)
    fireTrigger(s, "p1", me, "onAttack")
    assert(gw.cores === 1 && s.players.p2.field.spirits.length === 0, "コアを置いて戻せた")
}

console.log("=== 7. 《神煌臨》：コスト6以上の「主君」に、創界神ネクサスのコアで重ねられる ===")
{
    const s = game("x01-kourin", false)
    const base = putOnField(s, "p1", GRAN_TERRACE, 1)
    const gw = putOnField(s, "p1", AMATERASU, 2)
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [GRAN_TERRACE]
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(err === null, `重ねられる（${err ?? ""}）`)
    assert(s.players.p1.field.spirits[0]!.kourinOrigins?.length === 1 && s.players.p1.field.spirits[0]!.cores === 2, `創界神ネクサスのコア1個をスピリットに置いて重ねた（スピリット${s.players.p1.field.spirits[0]!.cores}・ネクサス${gw.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2337）")
