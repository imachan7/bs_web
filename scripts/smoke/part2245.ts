// smoke パート2245（CB10・CB12 p3：CB10-X01・CB12-025）
import assert from "node:assert/strict"
import { assert as countPass } from "./helpers"
import { createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { instanceSymbolCount, matchesBraveCondition } from "../../shared/rules"
import { hasDestroyImmunity } from "../../shared/rules/immunity"
import type { CardData, CardInstance, GameState, PlayerId } from "../../server/src/type"

const RYUKI = "CB10-X01" // 仮面ライダー龍騎サバイブ（赤・コスト7・仮面/戦騎・シンボル赤1）
const RYUTA = "CB12-025" // リュウタロス ［2］（白・コスト4・ブレイヴ・呪鬼/道化・シンボル白1）

// テスト専用ダミーカード
const D_KAMEN_SYM2 = "ZTEST2245-KAMEN2" // 系統：「仮面」・シンボル2つ
const D_NON_KAMEN_SYM2 = "ZTEST2245-NONKAMEN2" // 非仮面・シンボル2つ
const D_BRAVE_SYM1 = "ZTEST2245-BRAVE1" // 合体でシンボル+1するテスト用ブレイヴ
const D_BP15K = "ZTEST2245-BP15K" // BP15000（X01-1破壊対象）
const D_BP16K = "ZTEST2245-BP16K" // BP16000（X01-1破壊対象外）
const D_BP5K = "ZTEST2245-BP5K" // BP5000（バトル破壊用）
const D_DENO_C4_KOURIN = "ZTEST2245-DENO-C4" // 電王・コスト4・《煌臨：コスト6以上》・煌臨時1ドロー＋【煌臨中】煌臨時2ドロー
const D_DENO_C3_KOURIN = "ZTEST2245-DENO-C3" // 電王・コスト3・《煌臨：コスト6以上》（合体条件コスト4以上に合わない）
const D_OTHER_KOURIN = "ZTEST2245-OTHER-KOURIN" // 電王なし・《煌臨：コスト4以上》（白4ブレイヴに条件を満たしても煌臨不可 Q21078）
const D_DENO_HOST = "ZTEST2245-DENO-HOST" // 電王・コスト4（合体条件一致）
const D_NON_DENO_HOST = "ZTEST2245-NONDENO-HOST" // 電王なし・コスト5（合体条件不一致）
const D_DESTROYER = "ZTEST2245-DESTROYER" // 破壊効果の発生源

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

function makeSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp: number,
    symbol: CardData["symbol"] = [colors[0]!],
    effects: CardData["effects"] = [],
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol,
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

registerCard(makeSpirit(D_KAMEN_SYM2, "仮面シンボル2(仮)", ["red"], 5, ["仮面"], 6000, ["red", "red"]))
registerCard(makeSpirit(D_NON_KAMEN_SYM2, "非仮面シンボル2(仮)", ["red"], 5, ["地竜"], 6000, ["red", "red"]))
registerCard({
    cardId: D_BRAVE_SYM1,
    name: "テスト合体ブレイヴ(仮)",
    type: "brave",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveKind: "normal",
    braveCondition: { minCost: 1 },
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
registerCard(makeSpirit(D_BP15K, "標的15000", ["white"], 6, ["武装"], 15000))
registerCard(makeSpirit(D_BP16K, "標的16000", ["white"], 7, ["武装"], 16000))
registerCard(makeSpirit(D_BP5K, "バトル用5000", ["white"], 4, ["武装"], 5000))
registerCard(makeSpirit(D_DENO_HOST, "仮面ライダー電王 ソード(仮)", ["white"], 4, ["仮面"], 4000))
registerCard(makeSpirit(D_NON_DENO_HOST, "別ライダー5(仮)", ["white"], 5, ["仮面"], 5000))
registerCard(makeSpirit(D_DESTROYER, "破壊発生源(仮)", ["red"], 4, ["星竜"], 4000))

registerCard(
    makeSpirit(D_DENO_C4_KOURIN, "仮面ライダー電王 ライナー(仮)", ["white"], 4, ["仮面"], 6000, ["white"], [
        {
            id: `${D_DENO_C4_KOURIN}-e1`,
            kind: "kourin",
            from: ["hand"],
            kourinKind: "normal",
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 6 } },
            window: { phase: "any", turn: "own", timing: "flash" },
        },
        {
            id: `${D_DENO_C4_KOURIN}-e2`,
            kind: "triggered",
            trigger: "onKourin",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
        {
            id: `${D_DENO_C4_KOURIN}-e3`,
            kind: "triggered",
            trigger: "onKourin",
            levels: [1],
            whileKourin: true,
            optional: false,
            action: { type: "draw", count: 2 },
        },
    ]),
)
registerCard(
    makeSpirit(D_DENO_C3_KOURIN, "仮面ライダー電王 プラットフォーム(仮)", ["white"], 3, ["仮面"], 3000, ["white"], [
        {
            id: `${D_DENO_C3_KOURIN}-e1`,
            kind: "kourin",
            from: ["hand"],
            kourinKind: "normal",
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 6 } },
            window: { phase: "any", turn: "own", timing: "flash" },
        },
    ]),
)
registerCard(
    makeSpirit(D_OTHER_KOURIN, "別ライダー煌臨(仮)", ["white"], 6, ["仮面"], 6000, ["white"], [
        {
            id: `${D_OTHER_KOURIN}-e1`,
            kind: "kourin",
            from: ["hand"],
            kourinKind: "normal",
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 4 } },
            window: { phase: "any", turn: "own", timing: "flash" },
        },
    ]),
)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RYUKI).name === "仮面ライダー龍騎サバイブ" && getCard(RYUKI).cost === 7, "CB10-X01 確認")
    assert(getCard(RYUTA).deckName === "リュウタロス ［2］" && getCard(RYUTA).type === "brave", "CB12-025 確認")
    assert(getCard(RYUTA).braveCondition !== undefined, "CB12-025 合体条件が構造化されている")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.deck = Array.from({ length: 30 }, () => D_BP5K)
    s.players.p2.deck = Array.from({ length: 30 }, () => D_BP5K)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function finishUnblockedBattle(s: GameState, atkPid: PlayerId): void {
    const defPid: PlayerId = atkPid === "p1" ? "p2" : "p1"
    const r1 = handleAction(s, defPid, { type: "pass" })
    assert(r1 === null, `防御側フラッシュパス: ${r1}`)
    const r2 = handleAction(s, atkPid, { type: "pass" })
    assert(r2 === null, `攻撃側フラッシュパス: ${r2}`)
    const r3 = handleAction(s, defPid, { type: "takeLife" })
    assert(r3 === null, `ライフで受ける: ${r3}`)
}

countPass(true, "前提: カードの機械確認")
console.log("=== 1. CB10-X01 仮面ライダー龍騎サバイブ & F1012-26 ===")
{
    // 1a: X01-1（BP15000以下破壊→赤シンボル+1）＆ X01-2（追加された赤シンボルも含めてバトル終了時ライフ-2）
    const s = game("p2245-x01-1a")
    s.players.p2.life = 10
    const x01 = put(s, "p1", RYUKI, 2) // Lv2 (BP11000, シンボル1)
    const foe15 = put(s, "p2", D_BP15K, 1)
    const foe16 = put(s, "p2", D_BP16K, 1)
    const rPhase = handleAction(s, "p1", { type: "nextPhase" })
    assert(rPhase === null, `1a: アタックステップへ: ${rPhase}`)

    const lifeBefore = s.players.p2.life
    const resBefore = s.players.p2.reserve
    const rAtk = handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId })
    assert(rAtk === null, `1a: X01アタック: ${rAtk}`)
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== foe15.instanceId), "1a: BP15000以下を破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === foe16.instanceId), "1a: BP16000は破壊されない")
    assert(instanceSymbolCount(x01) === 2, `1a: 破壊成功でバトル中シンボル+1（期待2・実測${instanceSymbolCount(x01)}）`)

    // ブロックしてバトル終了（BP比べでX01が破壊されないようBP5000でブロック）
    const blocker = put(s, "p2", D_BP5K, 1)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "1a: 防御パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "1a: 攻撃パス")
    const rBlk = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(rBlk === null, `1a: ブロック: ${rBlk}`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "1a: ブロック後防御パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "1a: ブロック後攻撃パス")
    // バトル終了時に追加シンボル込みの2つぶんライフ→リザーブ（破壊されたfoe15とblockerのコア計2個もリザーブへ）
    assert(s.players.p2.life === lifeBefore - 2, `1a: 追加シンボル込み2個ぶんライフ減少（期待${lifeBefore - 2}・実測${s.players.p2.life}）`)
    assert(s.players.p2.reserve === resBefore + 4, `1a: 減った2コアは相手リザーブへ（期待${resBefore + 4}・実測${s.players.p2.reserve}）`)
    assert(s.players.p2.trashCores === 0, `1a: トラッシュへは行かない（実測${s.players.p2.trashCores}）`)
    assert(instanceSymbolCount(x01) === 1, `1a: バトル終了後は素のシンボル1に戻る（実測${instanceSymbolCount(x01)}）`)

    // 1b: BP15000以下がいない→破壊できずシンボル増えない→バトル終了時は1個のみ
    const s2 = game("p2245-x01-1b")
    s2.players.p2.life = 10
    const x01b = put(s2, "p1", RYUKI, 2) // Lv2
    put(s2, "p2", D_BP16K, 1)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "1b: アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: x01b.instanceId }) === null, "1b: アタック")
    assert(instanceSymbolCount(x01b) === 1, `1b: 破壊できなかったのでシンボルは増えない（実測${instanceSymbolCount(x01b)}）`)
    // ライフ受けで1減り、さらにバトル終了時に1減る（合計2減）
    finishUnblockedBattle(s2, "p1")
    assert(s2.players.p2.life === 8, `1b: 通常ダメ1＋X01-2の1＝2減少（期待8・実測${s2.players.p2.life}）`)

    // 1c: 自分以外の「仮面」スピリット（シンボル3＝X01の1と違う数）のバトル終了時、そのスピリットのシンボル数で減る
    const s3 = game("p2245-x01-1c")
    s3.players.p2.life = 10
    const x01c = put(s3, "p1", RYUKI, 2) // Lv2・シンボル1
    const kamen = put(s3, "p1", D_KAMEN_SYM2, 1) // 仮面・素シンボル2
    const br = createInstance(D_BRAVE_SYM1, s3.turn, 0) // +1で計3
    attachBrave(s3, "p1", kamen, br)
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(x01c) === 1 && instanceSymbolCount(kamen) === 3, "1c: X01はシンボル1、仮面スピリットは合体込み3")
    const blk3 = put(s3, "p2", D_BP5K, 1) // BP5000 < 合体BP9000 なので仮面は生存
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "1c: アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: kamen.instanceId }) === null, "1c: 仮面スピリットアタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "1c: 防御パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "1c: 攻撃パス")
    assert(handleAction(s3, "p2", { type: "block", instanceId: blk3.instanceId }) === null, "1c: ブロック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "1c: ブロック後防御パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "1c: ブロック後攻撃パス")
    assert(s3.players.p2.life === 7, `1c: X01(1)でなく主語の仮面スピリット(3)ぶん減少（期待7・実測${s3.players.p2.life}）`)

    // 1d (Q13941): 仮面スピリットがバトル終了前にBP比べで破壊されて場を離れたら発揮しない
    const s4 = game("p2245-x01-1d")
    s4.players.p2.life = 10
    put(s4, "p1", RYUKI, 2) // Lv2
    const kamenLose = put(s4, "p1", D_KAMEN_SYM2, 1) // BP6000
    const strongBlk = put(s4, "p2", D_BP16K, 1) // BP16000
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "1d: アタックステップへ")
    assert(handleAction(s4, "p1", { type: "attack", instanceId: kamenLose.instanceId }) === null, "1d: アタック")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "1d: 防御パス")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "1d: 攻撃パス")
    assert(handleAction(s4, "p2", { type: "block", instanceId: strongBlk.instanceId }) === null, "1d: BP16000でブロック")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "1d: ブロック後防御パス")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "1d: ブロック後攻撃パス")
    assert(s4.players.p1.field.spirits.every((sp) => sp.instanceId !== kamenLose.instanceId), "1d: 仮面スピリットはBP負けで破壊")
    assert(s4.players.p2.life === 10, `1d (Q13941): バトル終了前に場を離れたので発揮しない（実測${s4.players.p2.life}）`)

    // 1e: 非仮面・Lv1・相手ターンでは発揮しない
    // 非仮面
    const s5 = game("p2245-x01-1e-nonkamen")
    s5.players.p2.life = 10
    put(s5, "p1", RYUKI, 2) // Lv2
    const nonKamen = put(s5, "p1", D_NON_KAMEN_SYM2, 1)
    const blk5 = put(s5, "p2", D_BP5K, 1)
    assert(handleAction(s5, "p1", { type: "nextPhase" }) === null, "1e-nonkamen: アタックステップへ")
    assert(handleAction(s5, "p1", { type: "attack", instanceId: nonKamen.instanceId }) === null, "1e-nonkamen: アタック")
    assert(handleAction(s5, "p2", { type: "pass" }) === null, "1e-nonkamen: 防御パス")
    assert(handleAction(s5, "p1", { type: "pass" }) === null, "1e-nonkamen: 攻撃パス")
    assert(handleAction(s5, "p2", { type: "block", instanceId: blk5.instanceId }) === null, "1e-nonkamen: ブロック")
    assert(handleAction(s5, "p2", { type: "pass" }) === null, "1e-nonkamen: ブロック後防御パス")
    assert(handleAction(s5, "p1", { type: "pass" }) === null, "1e-nonkamen: ブロック後攻撃パス")
    assert(s5.players.p2.life === 10, "1e-nonkamen: 非仮面では発揮しない")

    // Lv1
    const s6 = game("p2245-x01-1e-lv1")
    s6.players.p2.life = 10
    put(s6, "p1", RYUKI, 1) // Lv1
    const kamen6 = put(s6, "p1", D_KAMEN_SYM2, 1)
    const blk6 = put(s6, "p2", D_BP5K, 1)
    assert(handleAction(s6, "p1", { type: "nextPhase" }) === null, "1e-lv1: アタックステップへ")
    assert(handleAction(s6, "p1", { type: "attack", instanceId: kamen6.instanceId }) === null, "1e-lv1: アタック")
    assert(handleAction(s6, "p2", { type: "pass" }) === null, "1e-lv1: 防御パス")
    assert(handleAction(s6, "p1", { type: "pass" }) === null, "1e-lv1: 攻撃パス")
    assert(handleAction(s6, "p2", { type: "block", instanceId: blk6.instanceId }) === null, "1e-lv1: ブロック")
    assert(handleAction(s6, "p2", { type: "pass" }) === null, "1e-lv1: ブロック後防御パス")
    assert(handleAction(s6, "p1", { type: "pass" }) === null, "1e-lv1: ブロック後攻撃パス")
    assert(s6.players.p2.life === 10, "1e-lv1: X01がLv1では発揮しない")

    // 相手ターン
    const s7 = game("p2245-x01-1e-opp")
    s7.players.p2.life = 10
    put(s7, "p1", RYUKI, 2) // Lv2
    const kamenBlk = put(s7, "p1", D_KAMEN_SYM2, 1) // BP6000
    const oppAtk = put(s7, "p2", D_BP5K, 1) // BP5000
    assert(handleAction(s7, "p1", { type: "endTurn" }) === null, "1e-opp: p2ターンへ")
    assert(s7.turnPlayer === "p2", "1e-opp: p2のターン")
    assert(handleAction(s7, "p2", { type: "nextPhase" }) === null, "1e-opp: p2アタックステップへ")
    assert(handleAction(s7, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "1e-opp: p2アタック")
    assert(handleAction(s7, "p1", { type: "pass" }) === null, "1e-opp: p1パス")
    assert(handleAction(s7, "p2", { type: "pass" }) === null, "1e-opp: p2パス")
    assert(handleAction(s7, "p1", { type: "block", instanceId: kamenBlk.instanceId }) === null, "1e-opp: p1仮面でブロック")
    assert(handleAction(s7, "p1", { type: "pass" }) === null, "1e-opp: ブロック後p1パス")
    assert(handleAction(s7, "p2", { type: "pass" }) === null, "1e-opp: ブロック後p2パス")
    assert(s7.players.p2.life === 10, "1e-opp: 相手のターンでは発揮しない")
}

countPass(true, "1. CB10-X01 仮面ライダー龍騎サバイブ & F1012-26")
console.log("=== 2. CB12-025 リュウタロス ［2］ & F1012-31 ===")
{
    // 2a: スピリット状態で相手の効果では破壊されず、自分の効果とバトルでは破壊される
    const s = game("p2245-025-2a")
    const br = put(s, "p1", RYUTA, 1) // スピリット状態 (BP4000)
    const oppSrc = put(s, "p2", D_DESTROYER, 1)
    assert(hasDestroyImmunity(s, "p1", br, "spirit", "p2") === true, "2a: スピリット状態で相手効果破壊耐性あり")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === br.instanceId), "2a: 相手の効果で破壊されない")

    // 自分の効果では破壊される
    const ownSrc = put(s, "p1", D_DESTROYER, 1)
    resolveAction(s, "p1", ownSrc, { type: "destroy", side: "own", count: 1, filter: { braveInSpiritState: true } })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== br.instanceId), "2a: 自分の効果では破壊される")

    // バトル（BP比べ）では破壊される
    const sBat = game("p2245-025-2a-battle")
    const brBat = put(sBat, "p1", RYUTA, 1) // BP4000
    const opp5k = put(sBat, "p2", D_BP5K, 1) // BP5000
    assert(handleAction(sBat, "p1", { type: "nextPhase" }) === null, "2a-battle: アタックステップへ")
    assert(handleAction(sBat, "p1", { type: "attack", instanceId: brBat.instanceId }) === null, "2a-battle: ブレイヴでアタック")
    assert(handleAction(sBat, "p2", { type: "pass" }) === null, "2a-battle: 防御パス")
    assert(handleAction(sBat, "p1", { type: "pass" }) === null, "2a-battle: 攻撃パス")
    assert(handleAction(sBat, "p2", { type: "block", instanceId: opp5k.instanceId }) === null, "2a-battle: BP5000でブロック")
    assert(handleAction(sBat, "p2", { type: "pass" }) === null, "2a-battle: ブロック後防御パス")
    assert(handleAction(sBat, "p1", { type: "pass" }) === null, "2a-battle: ブロック後攻撃パス")
    assert(sBat.players.p1.field.spirits.every((sp) => sp.instanceId !== brBat.instanceId), "2a-battle: バトルでは破壊される")

    // 2b: 合体しているときはこの耐性が働かない
    const sComb = game("p2245-025-2b")
    const host = put(sComb, "p1", D_DENO_HOST, 1) // 電王・コスト4
    const brComb = createInstance(RYUTA, sComb.turn, 0)
    attachBrave(sComb, "p1", host, brComb)
    refreshLevelAsOverrides(sComb)
    assert(hasDestroyImmunity(sComb, "p1", brComb, "spirit", "p2") === false, "2b: 合体中のブレイヴ自身に破壊耐性は働かない")
    assert(hasDestroyImmunity(sComb, "p1", host, "spirit", "p2") === false, "2b: 合体先スピリットにも破壊耐性は働かない")
    const oppSrc2 = put(sComb, "p2", D_DESTROYER, 1)
    resolveAction(sComb, "p2", oppSrc2, { type: "destroy", count: 1 })
    assert(sComb.players.p1.field.spirits.every((sp) => sp.instanceId !== host.instanceId), "2b: 合体中は相手の破壊効果で破壊される")

    // 2c (Q21078): 「電王」の無いカードは条件を満たしても《煌臨》できない／「電王」があれば条件無視で《煌臨》できる
    const sK = game("p2245-025-2c")
    const brK = put(sK, "p1", RYUTA, 1)
    const atkDummy = put(sK, "p1", D_BP5K, 1)
    sK.players.p1.hand = [D_OTHER_KOURIN, D_DENO_C4_KOURIN]
    assert(handleAction(sK, "p1", { type: "nextPhase" }) === null, "2c: アタックステップへ")
    assert(handleAction(sK, "p1", { type: "attack", instanceId: atkDummy.instanceId }) === null, "2c: フラッシュ作成")
    assert(handleAction(sK, "p2", { type: "pass" }) === null, "2c: p1フラッシュ")
    const errOther = handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brK.instanceId })
    assert(errOther !== null, "2c (Q21078): 電王の無いカードはコスト4以上を満たしてもスピリット状態のこのブレイヴに煌臨できない")

    // 2d (Q21079/Q21080/Q21081/Q21082/Q21083): 対話ありで合体選択が『煌臨時』より先＆合体後は【煌臨中】が出ない
    const sInt = game("p2245-025-2d-combine", true)
    const brInt = put(sInt, "p1", RYUTA, 1)
    const atkInt = put(sInt, "p1", D_BP5K, 1)
    sInt.players.p1.hand = [D_DENO_C4_KOURIN]
    assert(handleAction(sInt, "p1", { type: "nextPhase" }) === null, "2d: アタックステップへ")
    assert(handleAction(sInt, "p1", { type: "attack", instanceId: atkInt.instanceId }) === null, "2d: アタック")
    assert(handleAction(sInt, "p2", { type: "pass" }) === null, "2d: p1フラッシュ")
    const deckBeforeCombine = sInt.players.p1.deck.length
    const rKourin = handleAction(sInt, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brInt.instanceId })
    assert(rKourin === null, `2d: 電王で条件無視煌臨: ${rKourin}`)
    // Q21081: 『煌臨時』効果（1ドロー）より先に合体選択が出る
    assert(sInt.pendingChoice !== null && sInt.pendingChoice.kind === "option", "2d (Q21081): 煌臨時効果より先に合体選択が出る")
    assert(sInt.players.p1.deck.length === deckBeforeCombine, "2d (Q21081): 合体選択の時点ではまだ煌臨時ドローは解決していない")
    const combineOpt = sInt.pendingChoice.options!.find((o) => o.includes("合体"))
    assert(combineOpt !== undefined, `2d: 合体する選択肢がある（opts=${sInt.pendingChoice.options?.join("/")}）`)
    const rChooseCombine = handleAction(sInt, "p1", { type: "resolveChoice", option: combineOpt })
    assert(rChooseCombine === null, `2d: 合体を選択: ${rChooseCombine}`)
    assert(sInt.pendingChoice === null, "2d: 選択待ち完了")
    const denoInst = sInt.players.p1.field.spirits.find((sp) => sp.cardId === D_DENO_C4_KOURIN)
    assert(denoInst !== undefined, "2d: 電王が場にいる")
    assert((denoInst.kourinOrigins ?? []).length === 0, "2d (Q21079): 合体したので煌臨元カードではなくなった")
    assert(
        (denoInst.braveRefs?.length ?? 0) === 1 &&
            sInt.players.p1.field.combinedBraves.some(
                (b) => (denoInst.braveRefs ?? []).some((r) => r.instanceId === b.instanceId) && b.cardId === RYUTA,
            ),
        "2d: リュウタロスが合体ブレイヴになった",
    )
    // Q21082 + Q21083: 通常の『煌臨時』1ドローのみ発揮し、【煌臨中】2ドローは発揮しない
    assert(
        sInt.players.p1.deck.length === deckBeforeCombine - 1,
        `2d (Q21082/Q21083): 通常煌臨時1ドローのみ発揮し【煌臨中】2ドローは出ない（期待${deckBeforeCombine - 1}・実測${sInt.players.p1.deck.length}）`,
    )

    // 対照（Q21080）：合体せず煌臨元のまま残すと【煌臨中】も発揮する（1+2=3ドロー）
    const sKeep = game("p2245-025-2d-keep", true)
    const brKeep = put(sKeep, "p1", RYUTA, 1)
    const atkKeep = put(sKeep, "p1", D_BP5K, 1)
    sKeep.players.p1.hand = [D_DENO_C4_KOURIN]
    assert(handleAction(sKeep, "p1", { type: "nextPhase" }) === null, "2d-keep: アタックステップへ")
    assert(handleAction(sKeep, "p1", { type: "attack", instanceId: atkKeep.instanceId }) === null, "2d-keep: アタック")
    assert(handleAction(sKeep, "p2", { type: "pass" }) === null, "2d-keep: p1フラッシュ")
    const deckBeforeKeep = sKeep.players.p1.deck.length
    assert(handleAction(sKeep, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brKeep.instanceId }) === null, "2d-keep: 煌臨")
    assert(sKeep.pendingChoice !== null && sKeep.pendingChoice.kind === "option", "2d-keep: 合体選択が出る")
    const keepOpt = sKeep.pendingChoice.options!.find((o) => !o.includes("合体する"))
    assert(keepOpt !== undefined, "2d-keep: 合体しない選択肢がある")
    assert(handleAction(sKeep, "p1", { type: "resolveChoice", option: keepOpt }) === null, "2d-keep: 合体しないを選択")
    // 2つの煌臨時効果（通常＋煌臨中）が同時誘発するので解決順選択があれば答える
    while (sKeep.pendingChoice !== null) {
        const opt = sKeep.pendingChoice.options?.[0]
        assert(opt !== undefined, "2d-keep: 解決順選択")
        assert(handleAction(sKeep, "p1", { type: "resolveChoice", option: opt }) === null, "2d-keep: 解決順応答")
    }
    const denoKeep = sKeep.players.p1.field.spirits.find((sp) => sp.cardId === D_DENO_C4_KOURIN)
    assert(denoKeep !== undefined && (denoKeep.kourinOrigins ?? []).length === 1, "2d-keep (Q21080): 煌臨元のまま残った")
    assert(
        sKeep.players.p1.deck.length === deckBeforeKeep - 3,
        `2d-keep: 煌臨元が残ったので通常1+【煌臨中】2=3ドロー（期待${deckBeforeKeep - 3}・実測${sKeep.players.p1.deck.length}）`,
    )

    // 2e (Q21084): 合体条件に合わなければ合体できない
    const sCond = game("p2245-025-2e")
    const denoHost4 = put(sCond, "p1", D_DENO_HOST, 1) // 電王・コスト4
    const nonDenoHost5 = put(sCond, "p1", D_NON_DENO_HOST, 1) // 電王なし・コスト5
    const denoHost3 = put(sCond, "p1", D_DENO_C3_KOURIN, 1) // 電王・コスト3
    assert(matchesBraveCondition(sCond, "p1", denoHost4, RYUTA) === true, "2e: 電王＆コスト4は合体条件一致")
    assert(matchesBraveCondition(sCond, "p1", nonDenoHost5, RYUTA) === false, "2e: 電王なしコスト5は合体条件不一致")
    assert(matchesBraveCondition(sCond, "p1", denoHost3, RYUTA) === false, "2e: 電王コスト3は合体条件不一致")

    // コスト3の電王で煌臨したときは合体条件を満たさないため合体できず煌臨元のまま（Q21084）
    const sC3 = game("p2245-025-2e-c3", true)
    const brC3 = put(sC3, "p1", RYUTA, 1)
    const atkC3 = put(sC3, "p1", D_BP5K, 1)
    sC3.players.p1.hand = [D_DENO_C3_KOURIN]
    assert(handleAction(sC3, "p1", { type: "nextPhase" }) === null, "2e-c3: アタックステップへ")
    assert(handleAction(sC3, "p1", { type: "attack", instanceId: atkC3.instanceId }) === null, "2e-c3: アタック")
    assert(handleAction(sC3, "p2", { type: "pass" }) === null, "2e-c3: p1フラッシュ")
    assert(handleAction(sC3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: brC3.instanceId }) === null, "2e-c3: コスト3電王で煌臨")
    assert(sC3.pendingChoice === null, "2e-c3 (Q21084): 合体条件を満たさないため合体選択は出ない")
    const c3Inst = sC3.players.p1.field.spirits.find((sp) => sp.cardId === D_DENO_C3_KOURIN)
    assert(c3Inst !== undefined && (c3Inst.kourinOrigins ?? []).length === 1 && (c3Inst.braveRefs ?? []).length === 0, "2e-c3 (Q21084): 合体せず煌臨元のまま")
}

console.log("✅ part2245 すべて通過")
