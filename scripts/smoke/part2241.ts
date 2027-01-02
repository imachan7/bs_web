// smoke パート2241（CB10・CB12 u07：CB10-011・016・019、F1012-4・F1012-5・F1012-6）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    enableSoulCore,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { effectiveCost, handAbilityEffectiveCost } from "../../shared/cost"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { instanceSymbolMarks } from "../../shared/rules/symbols"

setCardLookup(getCard)

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

const KABUTO = "CB10-011" // 仮面ライダーカブト ハイパーフォーム ［2］（赤・コスト8・Lv1:1/Lv2:3/Lv3:5）
const GHOST = "CB10-016" // 仮面ライダーゴースト オレ魂 ［2］（紫・コスト3・軽減紫紫・Lv1:1/Lv2:3）
const SPECTER = "CB10-019" // 仮面ライダースペクター（紫・コスト4・Lv1:1/Lv2:3）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const PURPLE_VANILLA = "BS01-027" // スカルピオーネ（紫・コスト1・バニラ）
const GHOST_BASE = "SD42-CP01" // 仮面ライダーゴースト オレ魂（コスト3）
const ATK_START_TRIG = "CB04-051" // 自分のアタックステップ開始時誘発持ち

// テスト用カード登録
const D_KABUTO_C6 = "TEST-U07-KABUTO-C6" // コスト6「仮面ライダーカブト」（煌臨元OK）
const D_KABUTO_C5 = "TEST-U07-KABUTO-C5" // コスト5「仮面ライダーカブト」（煌臨元NG）
const D_OTHER_C6 = "TEST-U07-OTHER-C6" // コスト6「別名」（煌臨元NG）
const D_BP20K = "TEST-U07-BP20K" // BP20000（破壊対象OK）
const D_BP21K = "TEST-U07-BP21K" // BP21000（破壊対象NG）
const D_CORE_TRIG = "TEST-U07-CORE-TRIG" // 自分のコアステップ開始時に1ドロー
const D_GHOST_ATK_DRAW = "TEST-U07-GHOST-ATK" // カード名に「ゴースト」・コスト5・アタック時1ドロー（Q13851確認用）
const D_GHOST_C7 = "TEST-U07-GHOST-C7" // カード名に「ゴースト」・コスト7（コスト超過NG）
const D_CHANGE_BOTH = "TEST-U07-CHG-BOTH" // 仮面＋魔影【チェンジ：コスト5 紫紫紫】（flash）
const D_CHANGE_MAIN = "TEST-U07-CHG-MAIN" // 仮面＋魔影【チェンジ：コスト5 紫紫紫】（both＝メインでも使える）
const D_CHANGE_KAMEN = "TEST-U07-CHG-KAMEN" // 仮面のみ【チェンジ：コスト5 紫紫紫】
const D_CHANGE_MAEI = "TEST-U07-CHG-MAEI" // 魔影のみ【チェンジ：コスト5 紫紫紫】

function makeSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp: number,
    effects: CardData["effects"] = [],
    reduction: CardData["reduction"] = [],
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction,
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol: [colors[0]!],
        flash: effects.some((e) => e.kind === "handActivated" && e.timing === "flash"),
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

registerCard(makeSpirit(D_KABUTO_C6, "仮面ライダーカブト ライダーフォーム(仮)", ["red"], 6, ["仮面"], 6000))
registerCard(makeSpirit(D_KABUTO_C5, "仮面ライダーカブト マスクド(仮)", ["red"], 5, ["仮面"], 5000))
registerCard(makeSpirit(D_OTHER_C6, "別ライダー(仮)", ["red"], 6, ["仮面"], 6000))
registerCard(makeSpirit(D_BP20K, "標的20000", ["white"], 6, ["武装"], 20000))
registerCard(makeSpirit(D_BP21K, "標的21000", ["white"], 7, ["武装"], 21000))
registerCard(
    makeSpirit(D_CORE_TRIG, "コアステップ誘発テスト", ["red"], 3, ["地竜"], 3000, [
        {
            id: `${D_CORE_TRIG}-e1`,
            kind: "step",
            step: "core",
            turn: "own",
            levels: [1],
            action: { type: "draw", count: 1 },
        },
    ]),
)
registerCard(
    makeSpirit(D_GHOST_ATK_DRAW, "仮面ライダーゴースト 闘魂(仮)", ["purple"], 5, ["仮面", "魔影"], 5000, [
        {
            id: `${D_GHOST_ATK_DRAW}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ]),
)
registerCard(makeSpirit(D_GHOST_C7, "仮面ライダーゴースト コスト7(仮)", ["purple"], 7, ["仮面", "魔影"], 7000))

function makeChangeCard(cardId: string, name: string, family: string[], timing: "flash" | "main"): CardData {
    return makeSpirit(cardId, name, ["purple"], 5, family, 5000, [
        {
            id: `${cardId}-e1`,
            kind: "handActivated",
            keyword: "change",
            timing,
            cost: { pay: 5, reduction: ["purple", "purple", "purple"] },
            asSpiritEffect: true,
            action: {
                type: "change",
                then: { type: "draw", count: 1 },
                swap: { filter: { family: "仮面", cost: { max: 3 } }, state: "refreshed" },
            },
        },
    ])
}

registerCard(makeChangeCard(D_CHANGE_BOTH, "仮面魔影チェンジ", ["仮面", "魔影"], "flash"))
registerCard(makeChangeCard(D_CHANGE_MAIN, "仮面魔影メインチェンジ", ["仮面", "魔影"], "main"))
registerCard(makeChangeCard(D_CHANGE_KAMEN, "仮面のみチェンジ", ["仮面"], "flash"))
registerCard(makeChangeCard(D_CHANGE_MAEI, "魔影のみチェンジ", ["魔影"], "flash"))

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KABUTO).deckName === "仮面ライダーカブト ハイパーフォーム ［2］" && getCard(KABUTO).cost === 8, "CB10-011 確認")
    assert(getCard(GHOST).deckName === "仮面ライダーゴースト オレ魂 ［2］" && getCard(GHOST).cost === 3, "CB10-016 確認")
    assert(getCard(SPECTER).name === "仮面ライダースペクター" && getCard(SPECTER).cost === 4, "CB10-019 確認")
    assert(getCard(PURPLE_VANILLA).colors.includes("purple"), "紫バニラ確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function ok(err: string | null, label: string): void {
    assert(err === null, `${label}: ${err ?? ""}`)
}

function resolveSimpleBattle(s: GameState, defender: PlayerId): void {
    const attacker: PlayerId = defender === "p1" ? "p2" : "p1"
    ok(handleAction(s, defender, { type: "pass" }), "防御側フラッシュパス")
    ok(handleAction(s, attacker, { type: "pass" }), "攻撃側フラッシュパス")
    ok(handleAction(s, defender, { type: "takeLife" }), "ライフで受ける")
}

console.log("=== 1. CB10-011 仮面ライダーカブト ハイパーフォーム ［2］ & F1012-4 ===")
{
    // 1a: 召喚時（e2a）BP20000以下破壊／BP21000は破壊されない
    const s = game("u07-011-summon")
    const t20 = putSpirit(s, "p2", D_BP20K, 1)
    const t21 = putSpirit(s, "p2", D_BP21K, 1)
    s.players.p1.hand = [KABUTO]
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0 }), "1a: CB10-011 通常召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === t20.instanceId), "1a: BP20000以下を破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === t21.instanceId), "1a: BP21000は破壊されない")

    // 1b: 煌臨（e1）・煌臨時破壊（e2b）・煌臨中Lv2アタック時追加ターン（e3: skipSteps core+main）
    const s2 = game("u07-011-kourin-extra")
    enableSoulCore(s2, { zone: "reserve" })
    const hostOk = putSpirit(s2, "p1", D_KABUTO_C6, 3)
    const hostLow = putSpirit(s2, "p1", D_KABUTO_C5, 1)
    const hostOther = putSpirit(s2, "p1", D_OTHER_C6, 1)
    const coreTrig = putSpirit(s2, "p1", D_CORE_TRIG, 1)
    const opp20 = putSpirit(s2, "p2", D_BP20K, 1)
    const opp21 = putSpirit(s2, "p2", D_BP21K, 1)
    s2.players.p1.hand = [KABUTO]

    ok(handleAction(s2, "p1", { type: "nextPhase" }), "1b: アタックステップへ")
    ok(handleAction(s2, "p1", { type: "attack", instanceId: hostOther.instanceId }), "1b: フラッシュを作るためアタック")
    ok(handleAction(s2, "p2", { type: "pass" }), "1b: p2パスでp1フラッシュ")

    // コスト5カブト・別名コスト6には煌臨できない
    assert(
        handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostLow.instanceId }) !== null,
        "1b: コスト5カブトには煌臨できない",
    )
    assert(
        handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOther.instanceId }) !== null,
        "1b: 名前不一致コスト6には煌臨できない",
    )

    // コスト6カブトに煌臨（e1）→ 煌臨時破壊（e2b）
    ok(
        handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostOk.instanceId }),
        "1b: コスト6カブトに煌臨",
    )
    const kabuto = s2.players.p1.field.spirits.find((sp) => sp.cardId === KABUTO)!
    assert(kabuto !== undefined && (kabuto.kourinOrigins?.length ?? 0) === 1, "1b: 煌臨元が入っている")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp20.instanceId), "1b: 煌臨時でBP20000を破壊")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp21.instanceId), "1b: 煌臨時でBP21000は残る")

    // 今のバトルを終わらせる（p1 がフラッシュを使った直後なので優先権は p2）
    resolveSimpleBattle(s2, "p2")

    // 煌臨中Lv2（コア3）の CB10-011 でアタック → e3 発揮
    ok(handleAction(s2, "p1", { type: "attack", instanceId: kabuto.instanceId }), "1b: 煌臨中CB10-011アタック")
    assert((s2.extraTurns ?? []).length === 1, "1b: 追加ターンが積まれた")
    assert(
        s2.extraTurns![0]!.pid === "p1" &&
            s2.extraTurns![0]!.skipSteps?.includes("core") === true &&
            s2.extraTurns![0]!.skipSteps?.includes("main") === true,
        "1b: extraTurns に skipSteps: [core, main] が記録された",
    )
    resolveSimpleBattle(s2, "p2")

    // 追加ターン突入前のコア・手札・疲労状態を記録
    const resBeforeExtra = s2.players.p1.reserve
    const trashCoreBeforeExtra = s2.players.p1.trashCores
    const handBeforeExtra = s2.players.p1.hand.length
    assert(kabuto.isRested === true, "1b: ターン終了前カブトは疲労")

    // ターン終了 → p1 の追加ターンへ
    ok(handleAction(s2, "p1", { type: "endTurn" }), "1b: 追加ターンへ移行")
    assert(s2.turnPlayer === "p1" && s2.isExtraTurn === true, "1b: p1 の追加ターンに入った")
    assert(s2.phase === "attack", `1b: コア・メインを飛ばしてアタックステップから開始（phase=${s2.phase}）`)
    assert(kabuto.isRested === false, "1b: リフレッシュステップは行われ回復した")
    assert(
        s2.players.p1.reserve === resBeforeExtra + trashCoreBeforeExtra,
        `1b: コアステップが飛ばされコアが増えていない（期待${resBeforeExtra + trashCoreBeforeExtra}・実測${s2.players.p1.reserve}）`,
    )
    assert(
        s2.players.p1.hand.length === handBeforeExtra + 1,
        `1b: ドロー1枚のみ行われ、コアステップ誘発（+1ドロー）は起きていない（期待${handBeforeExtra + 1}・実測${s2.players.p1.hand.length}）`,
    )
    // メインステップの操作（通常召喚）は行えない
    s2.players.p1.hand.push(VANILLA)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: s2.players.p1.hand.length - 1 }) !== null, "1b: メインステップが無いため通常召喚は不可")
    // アタックはできる
    ok(handleAction(s2, "p1", { type: "attack", instanceId: coreTrig.instanceId }), "1b: 追加ターンでもアタックはできる")
    resolveSimpleBattle(s2, "p2")

    // 1c: Q13843 同名の2体目ではゲーム中2回目は発揮しない
    const kabuto2 = putSpirit(s2, "p1", KABUTO, 3)
    kabuto2.kourinOrigins = [D_KABUTO_C6]
    refreshLevelAsOverrides(s2)
    ok(handleAction(s2, "p1", { type: "attack", instanceId: kabuto2.instanceId }), "1c: 2体目CB10-011アタック")
    assert((s2.extraTurns ?? []).length === 0, "1c (Q13843): 同名の2体目ではゲーム中2回目は発揮しない")
    resolveSimpleBattle(s2, "p2")

    // 追加ターン終了 → p2 の通常ターンへ
    ok(handleAction(s2, "p1", { type: "endTurn" }), "1b: 追加ターン終了→p2通常ターン")
    assert(s2.turnPlayer === "p2" && s2.phase === "main", "1b: p2の通常ターンはメインステップに入る")

    // 1d: Q13844 相手（p1）が発揮していても自分（p2）は発揮できる
    const p2Kabuto = putSpirit(s2, "p2", KABUTO, 3)
    p2Kabuto.kourinOrigins = [D_KABUTO_C6]
    refreshLevelAsOverrides(s2)
    ok(handleAction(s2, "p2", { type: "nextPhase" }), "1d: p2アタックステップへ")
    ok(handleAction(s2, "p2", { type: "attack", instanceId: p2Kabuto.instanceId }), "1d: p2のCB10-011アタック")
    assert((s2.extraTurns ?? []).length === 1 && s2.extraTurns![0]!.pid === "p2", "1d (Q13844): 相手が発揮済みでも自分は発揮できる")
    resolveSimpleBattle(s2, "p1")

    // 1e: 通常ターンではコアステップ誘発がちゃんと起きる（1b の対照）
    const sNorm = game("u07-011-core-normal")
    putSpirit(sNorm, "p1", D_CORE_TRIG, 1)
    const p1HandBefore = sNorm.players.p1.hand.length
    endTurn(sNorm) // p2ターン
    endTurn(sNorm) // p1通常ターン（ドロー1 + コアステップ誘発1 = +2枚）
    assert(sNorm.turnPlayer === "p1" && sNorm.phase === "main", "1e: p1の通常ターン")
    assert(
        sNorm.players.p1.hand.length === p1HandBefore + 2,
        `1e: 通常ターンではコアステップ誘発も起きる（期待${p1HandBefore + 2}・実測${sNorm.players.p1.hand.length}）`,
    )

    // 1f: 煌臨していないとき・Lv1のときは e3 が発揮しない
    const sNoK = game("u07-011-no-kourin")
    const plain = putSpirit(sNoK, "p1", KABUTO, 3) // Lv2・非煌臨
    const lv1K = putSpirit(sNoK, "p1", KABUTO, 1) // Lv1・煌臨
    lv1K.kourinOrigins = [D_KABUTO_C6]
    refreshLevelAsOverrides(sNoK)
    ok(handleAction(sNoK, "p1", { type: "nextPhase" }), "1f: アタックステップへ")
    ok(handleAction(sNoK, "p1", { type: "attack", instanceId: plain.instanceId }), "1f: 非煌臨Lv2アタック")
    assert((sNoK.extraTurns ?? []).length === 0, "1f: 煌臨していないときは発揮しない")
    resolveSimpleBattle(sNoK, "p2")
    ok(handleAction(sNoK, "p1", { type: "attack", instanceId: lv1K.instanceId }), "1f: 煌臨Lv1アタック")
    assert((sNoK.extraTurns ?? []).length === 0, "1f: Lv1では発揮しない")
}

console.log("=== 2. CB10-016 仮面ライダーゴースト オレ魂 ［2］ & F1012-5 ===")
{
    // 2a: 自分のアタックステップ開始時にトラッシュから通常コストで召喚（対話あり＋2枚あってもターン1回）
    const s = game("u07-016-own-atk", true)
    s.players.p1.trashCards = [GHOST, GHOST]
    s.players.p1.reserve = 10
    ok(handleAction(s, "p1", { type: "nextPhase" }), "2a: 自分のアタックステップへ")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "2a: 対話ありで召喚確認が提示された")
    // 1枚目を召喚（option[0] = 召喚する）
    assert(s.pendingChoice!.kind === "option" && (s.pendingChoice!.options?.length ?? 0) >= 1, "2a: 召喚確認は option 選択")
    ok(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }), "2a: 1枚目を召喚選択")
    // コア維持数などの選択があれば進める
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        if (s.pendingChoice.kind === "option" && s.pendingChoice.options && s.pendingChoice.options.length > 0) {
            ok(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options[0]! }), "2a: 続きの選択")
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, "2a: 2枚目はターン1回制限のため聞かれず選択完了")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === GHOST).length === 1, "2a: 2枚あっても1ターンに1枚しか召喚できない")
    assert(s.players.p1.trashCards.length === 1, "2a: 2枚目はトラッシュに残る")
    assert(s.players.p1.reserve === 6, `2a: コスト3＋維持1＝4コア消費でリザーブ10→6（実測${s.players.p1.reserve}）`)

    // 2b: 相手のアタックステップ開始時にも、持ち主（p1）が召喚できる
    const sOpp = game("u07-016-opp-atk", true)
    endTurn(sOpp) // p2 のターンへ
    assert(sOpp.turnPlayer === "p2" && sOpp.phase === "main", "2b: p2 のメインステップ")
    sOpp.players.p1.trashCards = [GHOST]
    sOpp.players.p1.reserve = 10
    ok(handleAction(sOpp, "p2", { type: "nextPhase" }), "2b: p2 がアタックステップへ")
    assert(sOpp.pendingChoice !== null && sOpp.pendingChoice.pid === "p1", "2b: 持ち主 p1 に召喚確認が提示された")
    ok(handleAction(sOpp, "p1", { type: "resolveChoice", option: sOpp.pendingChoice!.options![0]! }), "2b: p1 が召喚を選択")
    for (let i = 0; i < 6 && sOpp.pendingChoice; i++) {
        if (sOpp.pendingChoice.kind === "option" && sOpp.pendingChoice.options && sOpp.pendingChoice.options.length > 0) {
            ok(handleAction(sOpp, sOpp.pendingChoice.pid, { type: "resolveChoice", option: sOpp.pendingChoice.options[0]! }), "2b: 続きの選択")
        } else {
            break
        }
    }
    assert(sOpp.pendingChoice === null, "2b: 選択完了")
    assert(sOpp.players.p1.field.spirits.some((sp) => sp.cardId === GHOST), "2b: p1 の場に召喚された")
    assert(sOpp.players.p1.reserve === 6, `2b: p1 のリザーブから4コア消費（実測${sOpp.players.p1.reserve}）`)

    // 2c: コストが足りないときは聞かれない
    const sLow = game("u07-016-low-core", true)
    sLow.players.p1.trashCards = [GHOST]
    sLow.players.p1.reserve = 3 // コスト3＋維持1＝4コア必要なので不足
    ok(handleAction(sLow, "p1", { type: "nextPhase" }), "2c: コア不足でアタックステップへ")
    assert(sLow.pendingChoice === null, "2c: コスト不足のときは聞かれない")
    assert(sLow.players.p1.field.spirits.length === 0, "2c: 召喚されていない")

    // 2d: アタックステップ開始時の通常誘発と両方あるとき、ターンプレイヤーが解決順を選べる
    const sOrd = game("u07-016-order", true)
    putSpirit(sOrd, "p1", ATK_START_TRIG, 1)
    sOrd.players.p1.trashCores = 2
    sOrd.players.p1.trashCards = [GHOST]
    sOrd.players.p1.reserve = 10
    ok(handleAction(sOrd, "p1", { type: "nextPhase" }), "2d: 開始時誘発と同時発生")
    assert(
        sOrd.pendingChoice !== null && sOrd.pendingChoice.pid === "p1" && sOrd.pendingChoice.kind === "option" && (sOrd.pendingChoice.options?.length ?? 0) >= 2,
        `2d: 開始時誘発と解決順を選べる（kind=${sOrd.pendingChoice?.kind}, opts=${sOrd.pendingChoice?.options?.length}）`,
    )

    // 2e: Lv2アタック時（e2a）入れ替え＋Q13851（入れ替わった側の『アタック時』瞬間効果は出ない）
    const sSwap = game("u07-016-swap-atk")
    const gLv2 = putSpirit(sSwap, "p1", GHOST, 3) // Lv2
    sSwap.players.p1.hand = [D_GHOST_ATK_DRAW]
    const handBeforeSwap = sSwap.players.p1.hand.length
    const deckBeforeSwap = sSwap.players.p1.deck.length
    ok(handleAction(sSwap, "p1", { type: "nextPhase" }), "2e: アタックステップへ")
    ok(handleAction(sSwap, "p1", { type: "attack", instanceId: gLv2.instanceId }), "2e: Lv2ゴーストアタック→入れ替え")
    assert(
        sSwap.players.p1.field.spirits.some((sp) => sp.cardId === D_GHOST_ATK_DRAW && sp.isRested === true),
        "2e: 手札のコスト6以下ゴーストと同じ状態（疲労）で入れ替わった",
    )
    assert(sSwap.players.p1.hand.includes(GHOST), "2e: 元のゴーストは手札に戻った")
    assert(
        sSwap.players.p1.deck.length === deckBeforeSwap && sSwap.players.p1.hand.length === handBeforeSwap,
        `2e (Q13851): 入れ替わった側のアタック時ドローは発揮しない（deck ${deckBeforeSwap}→${sSwap.players.p1.deck.length}）`,
    )

    // 2f: Lv2アタック時 トラッシュのゴーストとも入れ替えられる／入れ替え先が無いとき・Lv1のときは動かない
    const sTr = game("u07-016-swap-trash")
    const gTr = putSpirit(sTr, "p1", GHOST, 3)
    sTr.players.p1.trashCards = [GHOST_BASE]
    ok(handleAction(sTr, "p1", { type: "nextPhase" }), "2f: アタックステップへ")
    ok(handleAction(sTr, "p1", { type: "attack", instanceId: gTr.instanceId }), "2f: トラッシュのゴーストと入れ替え")
    assert(sTr.players.p1.field.spirits.some((sp) => sp.cardId === GHOST_BASE), "2f: トラッシュのコスト3ゴーストと入れ替わった")
    assert(sTr.players.p1.trashCards.includes(GHOST), "2f: 元のゴーストがトラッシュに置かれた")

    const sNoTgt = game("u07-016-no-target")
    const gNo = putSpirit(sNoTgt, "p1", GHOST, 3) // Lv2
    const gLv1 = putSpirit(sNoTgt, "p1", GHOST, 1) // Lv1
    sNoTgt.players.p1.hand = [D_GHOST_C7, VANILLA] // コスト7ゴーストと別名のみ → 対象なし
    ok(handleAction(sNoTgt, "p1", { type: "nextPhase" }), "2f-ng: アタックステップへ")
    ok(handleAction(sNoTgt, "p1", { type: "attack", instanceId: gNo.instanceId }), "2f-ng: 対象なしでアタック")
    assert(sNoTgt.players.p1.field.spirits.some((sp) => sp.instanceId === gNo.instanceId && sp.cardId === GHOST), "2f-ng: 入れ替え先が無いのでそのまま")
    resolveSimpleBattle(sNoTgt, "p2")
    sNoTgt.players.p1.hand = [GHOST_BASE]
    ok(handleAction(sNoTgt, "p1", { type: "attack", instanceId: gLv1.instanceId }), "2f-lv1: Lv1アタック")
    assert(sNoTgt.players.p1.field.spirits.some((sp) => sp.instanceId === gLv1.instanceId && sp.cardId === GHOST), "2f-lv1: Lv1では入れ替えない")

    // 2g: Lv2ブロック時（e2b）入れ替え
    const sBlk = game("u07-016-swap-block")
    const p1Atk = putSpirit(sBlk, "p1", VANILLA, 1)
    const p2Ghost = putSpirit(sBlk, "p2", GHOST, 3) // Lv2
    sBlk.players.p2.hand = [GHOST_BASE]
    ok(handleAction(sBlk, "p1", { type: "nextPhase" }), "2g: p1アタックステップ")
    ok(handleAction(sBlk, "p1", { type: "attack", instanceId: p1Atk.instanceId }), "2g: p1アタック")
    ok(handleAction(sBlk, "p2", { type: "pass" }), "2g: p2フラッシュパス")
    ok(handleAction(sBlk, "p1", { type: "pass" }), "2g: p1フラッシュパス")
    ok(handleAction(sBlk, "p2", { type: "block", instanceId: p2Ghost.instanceId }), "2g: p2 Lv2ゴーストでブロック")
    assert(sBlk.players.p2.field.spirits.some((sp) => sp.cardId === GHOST_BASE && sp.isRested === true), "2g: ブロック時に手札のゴーストと入れ替わった")
    assert(sBlk.players.p2.hand.includes(GHOST), "2g: 元のゴーストは手札に戻った")
}

console.log("=== 3. CB10-019 仮面ライダースペクター & F1012-6 ===")
{
    // 3a: 召喚時（e1）紫1枚破棄→2ドロー／紫が無いときは破棄もドローもしない
    const s = game("u07-019-summon-ok")
    s.players.p1.hand = [SPECTER, PURPLE_VANILLA]
    const deckBefore = s.players.p1.deck.length
    ok(handleAction(s, "p1", { type: "summon", handIndex: 0 }), "3a: スペクター召喚（紫あり）")
    assert(s.players.p1.trashCards.includes(PURPLE_VANILLA), "3a: 紫カード1枚を破棄した")
    assert(s.players.p1.deck.length === deckBefore - 2 && s.players.p1.hand.length === 2, "3a: 2枚ドローした")

    const sNg = game("u07-019-summon-ng")
    sNg.players.p1.hand = [SPECTER, VANILLA] // 赤のみ
    const deckBeforeNg = sNg.players.p1.deck.length
    ok(handleAction(sNg, "p1", { type: "summon", handIndex: 0 }), "3a-ng: スペクター召喚（紫なし）")
    assert(sNg.players.p1.trashCards.length === 0, "3a-ng: 紫が無いので破棄しない")
    assert(sNg.players.p1.deck.length === deckBeforeNg && sNg.players.p1.hand.length === 1, "3a-ng: 紫が無いのでドローしない")

    // 3b: アタックステップの【チェンジ】軽減（自分・相手両方）と、メインステップ／片方系統では増えない＋ボタン出し分け一致
    const sChg = game("u07-019-change-cost")
    const sp = putSpirit(sChg, "p1", SPECTER, 1) // 素シンボル紫1
    const changeCost = (state: GameState, cardId: string) =>
        handAbilityEffectiveCost(state, "p1", 5, ["purple", "purple", "purple"], getCard(cardId), "hand", "change")

    // メインステップ：メイン使用可能な【チェンジ】でも e2 は増えない（素の紫1軽減のみ → 5-1=4）
    assert(sChg.phase === "main" && sChg.turnPlayer === "p1", "3b: 自分メインステップ")
    assert(
        changeCost(sChg, D_CHANGE_MAIN) === 4,
        `3b: メインステップの【チェンジ】では紫シンボルは増えない（期待4・実測${changeCost(sChg, D_CHANGE_MAIN)}）`,
    )
    sChg.players.p1.hand = [D_CHANGE_MAIN]
    sChg.players.p1.reserve = 2
    const mainOpts = handUsageOptions(sChg, "p1", 0)
    const mainChgOpt = mainOpts.find((o) => o.kind === "handAbility")
    assert(mainChgOpt !== undefined && mainChgOpt.usable === false && mainChgOpt.cost === 4, `3b: メインステップではリザーブ2でチェンジボタン無効（usable=${mainChgOpt?.usable}, cost=${mainChgOpt?.cost}）`)

    // 自分のアタックステップ：紫2つ追加＋素1＝3軽減 → 5-3=2
    const atkSp = putSpirit(sChg, "p1", VANILLA, 1)
    ok(handleAction(sChg, "p1", { type: "nextPhase" }), "3b: 自分アタックステップへ")
    ok(handleAction(sChg, "p1", { type: "attack", instanceId: atkSp.instanceId }), "3b: フラッシュ作成")
    ok(handleAction(sChg, "p2", { type: "pass" }), "3b: p1フラッシュ")

    assert(
        changeCost(sChg, D_CHANGE_BOTH) === 2,
        `3b: 自分アタックステップでは仮面＋魔影チェンジが紫3軽減でコスト2（実測${changeCost(sChg, D_CHANGE_BOTH)}）`,
    )
    assert(
        changeCost(sChg, D_CHANGE_KAMEN) === 4,
        "3b: 仮面のみのチェンジでは増えない（コスト4）",
    )
    assert(
        changeCost(sChg, D_CHANGE_MAEI) === 4,
        "3b: 魔影のみのチェンジでは増えない（コスト4）",
    )

    // 画面ボタン（handUsageOptions）も同じ shared/cost.ts でリザーブ2のとき有効になる
    sChg.players.p1.hand = [D_CHANGE_BOTH]
    sChg.players.p1.reserve = 2
    const atkOpts = handUsageOptions(sChg, "p1", 0)
    const atkChgOpt = atkOpts.find((o) => o.kind === "handAbility")
    assert(atkChgOpt !== undefined && atkChgOpt.usable === true && atkChgOpt.cost === 2, `3b: アタックステップではリザーブ2でチェンジボタン有効（usable=${atkChgOpt?.usable}, cost=${atkChgOpt?.cost}, denial=${atkChgOpt?.denial}）`)

    // 3c: 実際に【チェンジ】をコスト2で使用し、Q13854（使用後はシンボルが元に戻る）を確かめる
    ok(
        handleAction(sChg, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${D_CHANGE_BOTH}-e1` }),
        "3c: 2コア支払いでチェンジ実行",
    )
    assert(sChg.players.p1.reserve === 0, `3c: 2コア支払いでリザーブ2→0（実測${sChg.players.p1.reserve}）`)
    // チェンジ後：スペクターのシンボルは素の紫1つのまま（Q13854）
    const spAfter = sChg.players.p1.field.spirits.find((x) => x.instanceId === sp.instanceId)
    assert(spAfter !== undefined && spAfter.cardId === SPECTER, "3c: スペクターが場に残っている")
    const marks = instanceSymbolMarks(spAfter!)
    assert(marks.length === 1 && marks[0] === "purple", `3c (Q13854): チェンジ後は素の紫シンボル1つに戻る（実測${marks.join(",")}）`)
    // 通常召喚コストでもスペクターによる追加2軽減は付いていない（GHOST コスト3 紫紫 → 素1軽減のみ＝2）
    assert(effectiveCost(sChg, "p1", getCard(GHOST)) === 2, `3c (Q13854): チェンジ後の通常召喚コストに+2軽減は残らない（実測${effectiveCost(sChg, "p1", getCard(GHOST))}）`)

    // 3d: 相手のアタックステップでも紫2つぶん軽減される
    const sOppChg = game("u07-019-opp-atk-chg")
    putSpirit(sOppChg, "p1", SPECTER, 1)
    const p2Atk = putSpirit(sOppChg, "p2", VANILLA, 1)
    endTurn(sOppChg) // p2 のターンへ
    ok(handleAction(sOppChg, "p2", { type: "nextPhase" }), "3d: p2 アタックステップへ")
    ok(handleAction(sOppChg, "p2", { type: "attack", instanceId: p2Atk.instanceId }), "3d: p2 アタック→p1フラッシュ")
    assert(
        changeCost(sOppChg, D_CHANGE_BOTH) === 2,
        `3d: 相手のアタックステップでも仮面＋魔影チェンジがコスト2（実測${changeCost(sOppChg, D_CHANGE_BOTH)}）`,
    )
    sOppChg.players.p1.hand = [D_CHANGE_BOTH]
    sOppChg.players.p1.reserve = 2
    const oppAtkOpts = handUsageOptions(sOppChg, "p1", 0)
    const oppAtkChgOpt = oppAtkOpts.find((o) => o.kind === "handAbility")
    assert(oppAtkChgOpt !== undefined && oppAtkChgOpt.usable === true && oppAtkChgOpt.cost === 2, "3d: 相手のアタックステップでもリザーブ2でチェンジボタン有効")
}

console.log("✅ part2241 すべて通過")
