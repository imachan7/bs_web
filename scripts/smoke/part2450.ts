// smoke パート2450（BS54 u09：BS54-055 表/裏・BS54-056・BS54-057／F54B-15 同時コア配置・既存7枚移行／F54C-1／F54C-2）
import {
    act,
    assert,
    createGame as rawCreateGame,
    getCard,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countOf, addCount } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { handleAction } from "../../server/src/logic/GameEngine"
import { instanceSymbolCount } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { summonModesFor } from "../../shared/rules/summonModes"
import type { CardData } from "../../server/src/type"

const C055 = "BS54-055"
const C055_B = "BS54-055_B"
const C056 = "BS54-056"
const C057 = "BS54-057"
const WBS_SUB = "BS53-057" // WBS新人レスラー アールシュ（青・コスト3・WBSスピリット）
const BLUE_TENSEI_NX = "BS52-065" // 大海門（青1色・転醒ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const DECK: Record<string, number> = { [VANILLA]: 40 }

function createGame(opts: {
    interactiveTargets: boolean
    phase: GameState["phase"]
    turnPlayer: PlayerId
}): GameState {
    const s = rawCreateGame(
        "p2450",
        { p1: "P1", p2: "P2" },
        { p1: DECK, p2: DECK },
        opts.turnPlayer,
    )
    s.interactiveTargets = opts.interactiveTargets
    s.phase = opts.phase
    s.turnPlayer = opts.turnPlayer
    s.turn = 2
    return s
}

// テスト用合成カード（必須欄を本物どおり揃える）
const SPY_VOID = "TEST-P2450-VOID-SPY"
const H_BLUE_NX = "TEST-P2450-BLUE-NX"
const H_RED_NX = "TEST-P2450-RED-NX"
const H_GW_NX = "TEST-P2450-GW-NX"
const H_MULTI_TENSEI_NX = "TEST-P2450-MULTI-TNX"
const H_MULTI_TENSEI_NX_B = "TEST-P2450-MULTI-TNX_B"
const H_MULTI_BACK = "TEST-P2450-MULTI-BACK"
const H_MULTI_BACK_B = "TEST-P2450-MULTI-BACK_B"
const H_MAGIC = "TEST-P2450-MAGIC"
const H_COST3_SP = "TEST-P2450-C3-SP"
const H_COST4_SP = "TEST-P2450-C4-SP"
const H_COST5_ULT = "TEST-P2450-C5-ULT"
const H_COST6_SP = "TEST-P2450-C6-SP"
const H_COST7_SP = "TEST-P2450-C7-SP"
const H_BRAVE4 = "TEST-P2450-BRAVE4"
const H_BLUE_SP = "TEST-P2450-BLUE-SP"
const H_ULT = "TEST-P2450-ULT"
const H_KIZOKU = "TEST-P2450-KIZOKU"
const H_KOUDOU = "TEST-P2450-KOUDOU"
const H_KIJIN = "TEST-P2450-KIJIN"

function registerTestCards(): void {
    CARD_DB.set(SPY_VOID, {
        cardId: SPY_VOID,
        name: "ボイド増加監視",
        type: "spirit",
        colors: ["green"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${SPY_VOID}-e1`,
                kind: "fieldEvent",
                event: "coresGainedFromVoid",
                levels: [1],
                subjectSide: "own",
                action: { type: "draw", count: 1 },
            },
        ],
    })
    CARD_DB.set(H_BLUE_NX, {
        cardId: H_BLUE_NX,
        name: "テスト青ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_RED_NX, {
        cardId: H_RED_NX,
        name: "テスト赤ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_GW_NX, {
        cardId: H_GW_NX,
        name: "テスト創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
        oracle: { targets: [], limit: null },
        coreLimit: null,
    })
    CARD_DB.set(H_MULTI_TENSEI_NX, {
        cardId: H_MULTI_TENSEI_NX,
        name: "テスト混色転醒ネクサス",
        type: "nexus",
        nexusKind: "normal",
        face: "front",
        backFace: H_MULTI_TENSEI_NX_B,
        rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks", condition: null }], cores: { type: "none" }, pay: null }],
        colors: ["blue", "red"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_MULTI_TENSEI_NX_B, {
        cardId: H_MULTI_TENSEI_NX_B,
        name: "テスト混色転醒ネクサス裏",
        type: "spirit",
        face: "back",
        frontFace: H_MULTI_TENSEI_NX,
        countOnFlip: 1,
        colors: ["blue", "red"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_MULTI_BACK, {
        cardId: H_MULTI_BACK,
        name: "テスト混色転醒前",
        type: "spirit",
        face: "front",
        backFace: H_MULTI_BACK_B,
        rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "selfAttacks", condition: null }], cores: { type: "none" }, pay: null }],
        colors: ["blue", "red"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_MULTI_BACK_B, {
        cardId: H_MULTI_BACK_B,
        name: "テスト混色転醒後",
        type: "spirit",
        face: "back",
        frontFace: H_MULTI_BACK,
        countOnFlip: 1,
        colors: ["blue", "red"],
        cost: 6,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_MAGIC, {
        cardId: H_MAGIC,
        name: "テストマジック",
        type: "magic",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    const makeSp = (cardId: string, name: string, cost: number, colors: CardData["colors"], family: string[] = []): CardData => ({
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_COST3_SP, makeSp(H_COST3_SP, "コスト3スピリット", 3, ["red"]))
    CARD_DB.set(H_COST4_SP, makeSp(H_COST4_SP, "コスト4スピリット", 4, ["red"]))
    CARD_DB.set(H_COST6_SP, makeSp(H_COST6_SP, "コスト6スピリット", 6, ["red"]))
    CARD_DB.set(H_COST7_SP, makeSp(H_COST7_SP, "コスト7スピリット", 7, ["red"]))
    CARD_DB.set(H_BLUE_SP, makeSp(H_BLUE_SP, "青スピリット", 2, ["blue"]))
    CARD_DB.set(H_KIZOKU, makeSp(H_KIZOKU, "テスト輝属", 2, ["green"], ["輝属"]))
    CARD_DB.set(H_KOUDOU, makeSp(H_KOUDOU, "テスト光導", 2, ["green"], ["光導"]))
    CARD_DB.set(H_KIJIN, makeSp(H_KIJIN, "テスト機人", 2, ["white"], ["機人"]))
    CARD_DB.set(H_COST5_ULT, {
        cardId: H_COST5_ULT,
        name: "コスト5アルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 8000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_ULT, {
        cardId: H_ULT,
        name: "テストアルティメット",
        type: "ultimate",
        colors: ["green"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 8000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(H_BRAVE4, {
        cardId: H_BRAVE4,
        name: "テストコスト4ブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 0 },
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}

registerTestCards()

console.log("=== 前提: 対象カードの機械確認 ===")
{
    assert(getCard(C055).name === "異海人シーホース", "BS54-055確認")
    assert(getCard(C055_B).name === "異海超人シードラゴン", "BS54-055_B確認")
    assert(getCard(C056).name === "WBSレジェンドレスラー オーガン", "BS54-056確認")
    assert(getCard(C057).name === "大空の剣士ジャスティ・イーグル", "BS54-057確認")
    assert(getCard(WBS_SUB).name.includes("WBS") && getCard(WBS_SUB).type === "spirit", "WBS_SUB確認")
    assert(getCard(BLUE_TENSEI_NX).type === "nexus" && getCard(BLUE_TENSEI_NX).face === "front", "BLUE_TENSEI_NX確認")
}

// ============================================================
console.log("=== 1. BS54-055(A) 異海人シーホース（同時コア配置・条件つき転醒） ===")
// ============================================================
{
    // 1-1. 動く：アタック時、自身と自分の通常ネクサス1つにボイドから1個ずつ同時に置き、coresGainedFromVoid は1回だけ
    const s = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const sp = putOnField(s, "p1", C055, 1) // Lv1（転醒はLv2なので起きない）
    const nx = putOnField(s, "p1", H_BLUE_NX, 0)
    putOnField(s, "p1", SPY_VOID, 1)
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(sp.cores === 2 && nx.cores === 1, "055-1: 自身+1・自ネクサス+1が同時に置かれる")
    assert(s.players.p1.hand.length === handBefore + 1, "055-1: coresGainedFromVoidは1回だけ発火する")
    assert(sp.cardId === C055, "055-2不動: Lv1では転醒しない")

    // 1-2. 動く（対話）：自分のネクサスが2つあれば選び、選んだ方と自身に同時配置
    const sInt = createGame({ interactiveTargets: true, phase: "attack", turnPlayer: "p1" })
    const spInt = putOnField(sInt, "p1", C055, 1)
    const nxA = putOnField(sInt, "p1", H_BLUE_NX, 0)
    const nxB = putOnField(sInt, "p1", H_RED_NX, 0)
    putOnField(sInt, "p1", SPY_VOID, 1)
    const handIntBefore = sInt.players.p1.hand.length
    act(sInt, "p1", { type: "attack", instanceId: spInt.instanceId })
    assert(sInt.pendingChoice !== null, "055-1対話: ネクサス2つで対象選択待ち")
    act(sInt, "p1", { type: "resolveChoice", instanceId: nxB.instanceId })
    assert(spInt.cores === 2 && nxA.cores === 0 && nxB.cores === 1, "055-1対話: 選んだネクサスBと自身に1個ずつ配置")
    assert(sInt.players.p1.hand.length === handIntBefore + 1, "055-1対話: coresGainedFromVoidは1回だけ")

    // 1-3. 動く：自ネクサス無し（相手のネクサス・自創界神のみ）でも自身には+1、創界神や相手ネクサスには置かない
    const sSolo = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const spSolo = putOnField(sSolo, "p1", C055, 1)
    const gwSolo = putOnField(sSolo, "p1", H_GW_NX, 0)
    const oppNxSolo = putOnField(sSolo, "p2", H_BLUE_NX, 0)
    act(sSolo, "p1", { type: "attack", instanceId: spSolo.instanceId })
    assert(spSolo.cores === 2 && gwSolo.cores === 0 && oppNxSolo.cores === 0, "055-1: 自通常ネクサス無しでも自身に+1、創界神・相手ネクサスには置かない")

    // 1-4. 転醒 動かない：自分も相手もネクサス0ならLv2・カウント0でも転醒しない
    const sNoNx = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const spNoNx = putOnField(sNoNx, "p1", C055, 3) // Lv2
    act(sNoNx, "p1", { type: "attack", instanceId: spNoNx.instanceId })
    assert(spNoNx.cardId === C055 && countOf(sNoNx, "p1") === 0, "055-2不動: ネクサス0では転醒しない")

    // 1-5. 転醒 動かない：カウント4以上ならネクサスがあっても転醒しない
    const sC4 = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    addCount(sC4, "p1", 4)
    putOnField(sC4, "p1", H_BLUE_NX, 0)
    const spC4 = putOnField(sC4, "p1", C055, 3)
    act(sC4, "p1", { type: "attack", instanceId: spC4.instanceId })
    assert(spC4.cardId === C055 && countOf(sC4, "p1") === 4, "055-2不動: カウント4以上では転醒しない")

    // 1-6. 転醒 動く：相手のネクサスだけでもLv2・カウント3以下で転醒し、カウント+1
    const sOppNx = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    putOnField(sOppNx, "p2", H_RED_NX, 0)
    const spOppNx = putOnField(sOppNx, "p1", C055, 3)
    act(sOppNx, "p1", { type: "attack", instanceId: spOppNx.instanceId })
    assert(spOppNx.cardId === C055_B && countOf(sOppNx, "p1") === 1, "055-2動: 相手のネクサスのみでも転醒する")

    // 1-7. 転醒 動く：自分の創界神ネクサスだけでも転醒する
    const sGw = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    putOnField(sGw, "p1", H_GW_NX, 0)
    const spGw = putOnField(sGw, "p1", C055, 3)
    act(sGw, "p1", { type: "attack", instanceId: spGw.instanceId })
    assert(spGw.cardId === C055_B && countOf(sGw, "p1") === 1, "055-2動: 創界神ネクサスでも転醒条件を満たす")
}

// ============================================================
console.log("=== 2. BS54-055(B) 異海超人シードラゴン（転醒時手札破棄・アタック時フラッシュ破壊） ===")
// ============================================================
{
    // 2-1. 転醒時 動く：相手手札を見て、マジックまたはコスト3/5/7のスピリット/アルティメットを破棄
    const s1 = createGame({ interactiveTargets: true, phase: "attack", turnPlayer: "p1" })
    putOnField(s1, "p2", H_RED_NX, 0)
    const sp1 = putOnField(s1, "p1", C055, 3)
    s1.players.p2.hand = [H_COST4_SP, H_MAGIC, H_COST5_ULT]
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    // 転醒とアタック時の同時誘発・転醒確認を解決
    while (s1.pendingChoice !== null) {
        if (s1.pendingChoice.kind === "card") {
            // H_COST4_SP(idx 0)は候補外、H_MAGIC(idx 1)とH_COST5_ULT(idx 2)が候補
            const cands = s1.pendingChoice.cardIndices ?? []
            assert(!cands.includes(0) && cands.includes(1) && cands.includes(2), `055B-1: コスト4は候補外・マジックとコスト5Uが候補（実=${JSON.stringify(cands)}）`)
            act(s1, "p1", { type: "resolveChoice", cardIndex: 2 })
        } else if (s1.pendingChoice.options) {
            const pick = s1.pendingChoice.options.find((o) => o.includes("転醒")) ?? s1.pendingChoice.options[0]!
            act(s1, "p1", { type: "resolveChoice", option: pick })
        } else {
            break
        }
    }
    assert(sp1.cardId === C055_B, "055B-1: 転醒完了")
    assert(s1.players.p2.trashCards.includes(H_COST5_ULT) && s1.players.p2.hand.length === 2, "055B-1: 選んだコスト5アルティメットが破棄された")

    // 2-2. 転醒時 動かない：相手手札に対象無し（コスト4スピリット・ネクサスのみ）なら破棄しない
    const s2 = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    putOnField(s2, "p2", H_RED_NX, 0)
    const sp2 = putOnField(s2, "p1", C055, 3)
    s2.players.p2.hand = [H_COST4_SP, H_BLUE_NX]
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(sp2.cardId === C055_B && s2.players.p2.hand.length === 2 && s2.players.p2.trashCards.length === 0, "055B-1不動: 対象外カードのみなら破棄しない")

    // 2-3. フラッシュ破壊 動く：Lv2アタック中、1コスト支払いでブレイヴ合体（合計10）の元コスト6相手スピリットを破壊、2回目はターン1で不可
    const s3 = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const sp3 = putOnField(s3, "p1", C055_B, 3) // Lv2
    const opp6 = putOnField(s3, "p2", H_COST6_SP, 1)
    const oppBr = putOnField(s3, "p2", H_BRAVE4, 1)
    attachBrave(s3, "p2", opp6, oppBr) // 合計コスト10、ブレイヴ無視コスト6
    const opp7 = putOnField(s3, "p2", H_COST7_SP, 1)
    s3.players.p1.reserve = 5
    act(s3, "p1", { type: "attack", instanceId: sp3.instanceId })
    act(s3, "p2", { type: "pass" }) // p1へフラッシュ優先権
    const errAct = handleAction(s3, "p1", { type: "activateAbility", instanceId: sp3.instanceId, effectId: "BS54-055_B-e2" })
    assert(errAct === null, `055B-2動: フラッシュ破壊起動成功（${errAct ?? ""}）`)
    assert(!s3.players.p2.field.spirits.includes(opp6), "055B-2動: 元コスト6（ブレイヴ込10）が破壊された")
    assert(s3.players.p2.field.spirits.includes(opp7), "055B-2不動: 元コスト7は破壊されない")
    assert(s3.players.p1.reserve === 4, "055B-2動: 1コスト支払われた")
    // 2回目はターン1制限で不可
    act(s3, "p2", { type: "pass" })
    const errAgain = handleAction(s3, "p1", { type: "activateAbility", instanceId: sp3.instanceId, effectId: "BS54-055_B-e2" })
    assert(errAgain !== null, "055B-2不動: 同一ターン2回目は不可")

    // 2-4. フラッシュ破壊 動かない：Lv1／アタック中でない
    const s4 = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const sp4 = putOnField(s4, "p1", C055_B, 1) // Lv1
    putOnField(s4, "p2", H_COST3_SP, 1)
    s4.players.p1.reserve = 5
    act(s4, "p1", { type: "attack", instanceId: sp4.instanceId })
    act(s4, "p2", { type: "pass" })
    assert(handleAction(s4, "p1", { type: "activateAbility", instanceId: sp4.instanceId, effectId: "BS54-055_B-e2" }) !== null, "055B-2不動: Lv1では起動不可")

    const s5 = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const sp5 = putOnField(s5, "p1", C055_B, 3) // Lv2だが非アタック
    const otherAtk = putOnField(s5, "p1", VANILLA, 1)
    putOnField(s5, "p2", H_COST3_SP, 1)
    s5.players.p1.reserve = 5
    act(s5, "p1", { type: "attack", instanceId: otherAtk.instanceId })
    act(s5, "p2", { type: "pass" })
    assert(handleAction(s5, "p1", { type: "activateAbility", instanceId: sp5.instanceId, effectId: "BS54-055_B-e2" }) !== null, "055B-2不動: 自身がアタック中でなければ起動不可")
}

// ============================================================
console.log("=== 3. BS54-056 WBSレジェンドレスラー オーガン（F54C-1・Q8535・アタック時1ドロー1破棄） ===")
// ============================================================
{
    // 3-1. 動く（破壊）：相手効果で自分のWBSスピリットが破壊→手元のWBSスピリットを1コスト支払って召喚
    const s1 = createGame({ interactiveTargets: false, phase: "main", turnPlayer: "p2" })
    putOnField(s1, "p1", C056, 1)
    const wbs = putOnField(s1, "p1", WBS_SUB, 1)
    const opp1 = putOnField(s1, "p2", VANILLA, 1)
    s1.players.p1.tegamoto = [WBS_SUB]
    s1.players.p1.reserve = 3 // 1コスト + 維持コア1
    resolveAction(s1, "p2", opp1, { type: "destroy", count: 1, filter: { instanceIn: [wbs.instanceId] } })
    assert(s1.players.p1.tegamoto.length === 0 && s1.players.p1.field.spirits.some((x) => x.cardId === WBS_SUB), "056-1動(破壊): 手元のWBSスピリットを1コストで召喚")
    assert(s1.players.p1.trashCores === 1, "056-1動(破壊): 1コストがトラッシュへ支払われた")

    // 3-2. 動く（消滅）：相手効果でコア除去→消滅でも手元から1コスト召喚
    const s2 = createGame({ interactiveTargets: false, phase: "main", turnPlayer: "p2" })
    putOnField(s2, "p1", C056, 1)
    const wbs2 = putOnField(s2, "p1", WBS_SUB, 1)
    const opp2 = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.tegamoto = [WBS_SUB]
    s2.players.p1.reserve = 3
    resolveAction(s2, "p2", opp2, { type: "removeCores", from: ["spirit"], to: "reserve", count: 1, filter: { instanceIn: [wbs2.instanceId] } })
    assert(s2.players.p1.tegamoto.length === 0 && s2.players.p1.field.spirits.some((x) => x.cardId === WBS_SUB), "056-1動(消滅): 相手効果の消滅でも手元から1コスト召喚")

    // 3-3. 動く（バウンス）：相手効果で手札戻しでも手元から1コスト召喚
    const s3 = createGame({ interactiveTargets: false, phase: "main", turnPlayer: "p2" })
    putOnField(s3, "p1", C056, 1)
    const wbs3 = putOnField(s3, "p1", WBS_SUB, 1)
    const opp3 = putOnField(s3, "p2", VANILLA, 1)
    s3.players.p1.tegamoto = [WBS_SUB]
    s3.players.p1.reserve = 3
    resolveAction(s3, "p2", opp3, { type: "return", to: "hand", count: 1, filter: { instanceIn: [wbs3.instanceId] } })
    assert(s3.players.p1.tegamoto.length === 0 && s3.players.p1.field.spirits.some((x) => x.cardId === WBS_SUB), "056-1動(戻し): 相手効果のバウンスでも手元から1コスト召喚")

    // 3-4. 動かない：自分の効果での破壊・WBS以外の破壊・手元にWBSなし・コスト不足
    const sOwn = createGame({ interactiveTargets: false, phase: "main", turnPlayer: "p1" })
    const orgOwn = putOnField(sOwn, "p1", C056, 1)
    const wbsOwn = putOnField(sOwn, "p1", WBS_SUB, 1)
    sOwn.players.p1.tegamoto = [WBS_SUB]
    sOwn.players.p1.reserve = 3
    resolveAction(sOwn, "p1", orgOwn, { type: "destroy", side: "own", count: 1, filter: { instanceIn: [wbsOwn.instanceId] } })
    assert(sOwn.players.p1.tegamoto.length === 1, "056-1不動: 自分の効果の破壊では召喚しない")

    const sNonWbs = createGame({ interactiveTargets: false, phase: "main", turnPlayer: "p2" })
    putOnField(sNonWbs, "p1", C056, 1)
    const nonWbs = putOnField(sNonWbs, "p1", VANILLA, 1)
    const oppNonWbs = putOnField(sNonWbs, "p2", VANILLA, 1)
    sNonWbs.players.p1.tegamoto = [WBS_SUB]
    sNonWbs.players.p1.reserve = 3
    resolveAction(sNonWbs, "p2", oppNonWbs, { type: "destroy", count: 1, filter: { instanceIn: [nonWbs.instanceId] } })
    assert(sNonWbs.players.p1.tegamoto.length === 1, "056-1不動: WBS以外のスピリット破壊では召喚しない")

    const sNoCost = createGame({ interactiveTargets: false, phase: "main", turnPlayer: "p2" })
    const orgNoCost = putOnField(sNoCost, "p1", C056, 1) // 場の総コア1個のみ（破壊でリザーブ1になっても1コスト+維持1が払えない）
    const oppNoCost = putOnField(sNoCost, "p2", VANILLA, 1)
    sNoCost.players.p1.tegamoto = [WBS_SUB]
    sNoCost.players.p1.reserve = 0
    resolveAction(sNoCost, "p2", oppNoCost, { type: "destroy", count: 1, filter: { instanceIn: [orgNoCost.instanceId] } })
    assert(sNoCost.players.p1.tegamoto.length === 1, "056-1不動: 1コスト+維持コアを払えないなら召喚しない")

    // 3-5. 動かない：バトル破壊では発揮しない
    const sBat = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    putOnField(sBat, "p1", C056, 1)
    const wbsBat = putOnField(sBat, "p1", WBS_SUB, 1)
    const bigOpp = putOnField(sBat, "p2", C055_B, 3) // BP12000
    sBat.players.p1.tegamoto = [WBS_SUB]
    sBat.players.p1.reserve = 5
    act(sBat, "p1", { type: "attack", instanceId: wbsBat.instanceId })
    act(sBat, "p2", { type: "pass" })
    act(sBat, "p1", { type: "pass" })
    act(sBat, "p2", { type: "block", instanceId: bigOpp.instanceId })
    act(sBat, "p2", { type: "pass" })
    act(sBat, "p1", { type: "pass" })
    assert(sBat.players.p1.tegamoto.length === 1, "056-1不動: バトル破壊では発揮しない")

    // 3-6. アタック時 1ドロー1破棄（Lv2動く / Lv1動かない）
    const sAtk2 = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const spAtk2 = putOnField(sAtk2, "p1", C056, 2) // Lv2
    sAtk2.players.p1.hand = [VANILLA]
    const deckBefore = sAtk2.players.p1.deck.length
    act(sAtk2, "p1", { type: "attack", instanceId: spAtk2.instanceId })
    assert(sAtk2.players.p1.deck.length === deckBefore - 1 && sAtk2.players.p1.hand.length === 1 && sAtk2.players.p1.trashCards.length === 1, "056-2動: Lv2アタック時1ドロー1破棄")

    const sAtk1 = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const spAtk1 = putOnField(sAtk1, "p1", C056, 1) // Lv1
    sAtk1.players.p1.hand = [VANILLA]
    const deckBefore1 = sAtk1.players.p1.deck.length
    act(sAtk1, "p1", { type: "attack", instanceId: spAtk1.instanceId })
    assert(sAtk1.players.p1.deck.length === deckBefore1 && sAtk1.players.p1.trashCards.length === 0, "056-2不動: Lv1では発揮しない")
}

// ============================================================
console.log("=== 4. BS54-057 大空の剣士ジャスティ・イーグル（F54C-2・Q8536・Q8537・転醒ネクサス配置・青シンボル追加） ===")
// ============================================================
{
    // 4-1. 動く & Q8537 & Q8536：相手アタックステップのフラッシュで青1色の転醒後スピリットを手札戻し待機にして召喚
    // 戻す待機スピリットのシンボルは軽減に使えず（コスト5）、そのスピリットのコアを全部使って消滅しても手札に戻る（表向きで戻る）
    const s = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p2" })
    const oppAtk = putOnField(s, "p2", VANILLA, 1)
    const backBlue = putOnField(s, "p1", C055_B, 6) // コア6個（コスト5+維持1をすべてこの個体から取る）
    s.players.p1.reserve = 0
    s.players.p1.hand = [C057]
    act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(s.isFlashTiming && s.priorityPlayer === "p1", "057-1前提: 相手アタックステップのフラッシュ")

    // summonModesFor / handUsageOptions に戻す候補が出る
    const modes = summonModesFor(s, "p1", C057, "hand")
    assert(modes.length === 1 && modes[0]!.mode.kind === "flashSummon" && modes[0]!.mode.returnSpiritInstanceId === backBlue.instanceId, "057-1: 青1色転醒後スピリットの戻し召喚モードが出る")
    const opts = handUsageOptions(s, "p1", 0)
    const opt = opts.find((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.mode.returnSpiritInstanceId === backBlue.instanceId)
    assert(opt !== undefined && (opt.usable || opt.usableField) && opt.denial === null && opt.cost === 5, "057-1: handUsageOptions でコスト5・召喚可能と判定")

    // Q8537: 戻すスピリットのシンボルを軽減に使おうとして4コアしか払わないと弾かれる
    const badErr = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS54-057-e1", returnSpiritInstanceId: backBlue.instanceId },
        paySources: [{ instanceId: backBlue.instanceId, count: 4 }],
    })
    assert(badErr !== null, "057-1(Q8537): 戻す待機スピリットのシンボルは軽減に使えずコスト4払いは不可")

    // Q8536: コスト5+維持1=6コアすべてを戻す待機スピリットから移動して召喚→消滅しつつも手札に表向き(BS54-055)で戻る
    const okErr = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS54-057-e1", returnSpiritInstanceId: backBlue.instanceId },
        paySources: [{ instanceId: backBlue.instanceId, count: 6 }],
    })
    assert(okErr === null, `057-1(Q8536): 待機スピリットの全コア移動で召喚成功（${okErr ?? ""}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C057), "057-1: ジャスティ・イーグルが場に出た")
    assert(!s.players.p1.field.spirits.includes(backBlue), "057-1: 戻したスピリットは場を離れた")
    assert(s.players.p1.hand.includes(C055) && !s.players.p1.trashCards.includes(C055), "057-1(Q8536): 消滅してもトラッシュへ行かず表向きで手札に戻った")

    // 4-2. 動く：別の青スピリットがいればそのシンボルは軽減に使える（コスト4で召喚）＆自分のアタックステップでも使える
    const sOwn = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const ownAtk = putOnField(sOwn, "p1", H_BLUE_SP, 1) // 青シンボル1つ（こちらは戻さないので軽減に使える）
    const backBlue2 = putOnField(sOwn, "p1", C055_B, 1)
    sOwn.players.p1.reserve = 5 // コスト4 + 維持1
    sOwn.players.p1.hand = [C057]
    act(sOwn, "p1", { type: "attack", instanceId: ownAtk.instanceId })
    act(sOwn, "p2", { type: "pass" })
    const errOwn = handleAction(sOwn, "p1", {
        type: "summon",
        handIndex: 0,
        mode: { kind: "flashSummon", effectId: "BS54-057-e1", returnSpiritInstanceId: backBlue2.instanceId },
    })
    assert(errOwn === null && sOwn.players.p1.trashCores === 4 && sOwn.players.p1.reserve === 1 && sOwn.players.p1.hand.includes(C055), "057-1: 自分のアタックステップでも使え、別の青スピリットのシンボルで軽減(コスト4)できる")

    // 4-3. 動かない：転醒前（A面）・青を含む多色転醒後・メインステップ
    const sBad = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p2" })
    const oppAtkBad = putOnField(sBad, "p2", VANILLA, 1)
    putOnField(sBad, "p1", C055, 1) // 転醒前
    putOnField(sBad, "p1", H_MULTI_BACK_B, 1) // 青+赤の多色転醒後
    sBad.players.p1.hand = [C057]
    sBad.players.p1.reserve = 10
    act(sBad, "p2", { type: "attack", instanceId: oppAtkBad.instanceId })
    assert(summonModesFor(sBad, "p1", C057, "hand").length === 0, "057-1不動: 転醒前・多色転醒後は戻し候補にならない")

    const sMain = createGame({ interactiveTargets: false, phase: "main", turnPlayer: "p1" })
    putOnField(sMain, "p1", C055_B, 1)
    sMain.players.p1.hand = [C057]
    assert(!summonModesFor(sMain, "p1", C057, "hand").some((m) => m.mode.kind === "flashSummon"), "057-1不動: メインステップではフラッシュ召喚モードが出ない")

    // 4-4. アタック時：青1色の転醒ネクサス無償配置（動く／動かない）＆Lv2青シンボル+1（動く／動かない／バトル終了で戻る）
    const sAtk = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const eagle2 = putOnField(sAtk, "p1", C057, 3) // Lv2
    sAtk.players.p1.hand = [BLUE_TENSEI_NX, H_BLUE_NX, H_MULTI_TENSEI_NX]
    act(sAtk, "p1", { type: "attack", instanceId: eagle2.instanceId })
    assert(sAtk.players.p1.field.nexuses.some((n) => n.cardId === BLUE_TENSEI_NX), "057-2動: 青1色の転醒ネクサスを無償配置")
    assert(!sAtk.players.p1.field.nexuses.some((n) => n.cardId === H_BLUE_NX || n.cardId === H_MULTI_TENSEI_NX), "057-2不動: 通常青ネクサス・混色転醒ネクサスは配置しない")
    assert(instanceSymbolCount(eagle2) === 2, "057-3動: Lv2アタック中は青シンボルが2に増える")
    act(sAtk, "p2", { type: "pass" })
    act(sAtk, "p1", { type: "pass" })
    act(sAtk, "p2", { type: "takeLife" })
    assert(instanceSymbolCount(eagle2) === 1, "057-3動: バトル終了後は青シンボル1に戻る")

    const sAtkLv1 = createGame({ interactiveTargets: false, phase: "attack", turnPlayer: "p1" })
    const eagle1 = putOnField(sAtkLv1, "p1", C057, 1) // Lv1
    sAtkLv1.players.p1.hand = [H_BLUE_NX, H_MULTI_TENSEI_NX]
    act(sAtkLv1, "p1", { type: "attack", instanceId: eagle1.instanceId })
    assert(sAtkLv1.players.p1.field.nexuses.length === 0, "057-2不動: 対象外のネクサスのみなら配置しない")
    assert(instanceSymbolCount(eagle1) === 1, "057-3不動: Lv1ではシンボルが増えない")
}

// ============================================================
console.log("=== 5. F54B-15 既存7枚の同時コア配置移行確認（coresGainedFromVoid が各1回だけ発火） ===")
// ============================================================
{
    const checkOnce = (label: string, setup: (s: ReturnType<typeof createGame>) => { a: { cores: number }; b: { cores: number }; beforeA: number; beforeB: number }) => {
        const s = createGame({ interactiveTargets: false, phase: "main", turnPlayer: "p1" })
        putOnField(s, "p1", SPY_VOID, 1)
        const deckBefore = s.players.p1.deck.length
        const { a, b, beforeA, beforeB } = setup(s)
        const drawn = deckBefore - s.players.p1.deck.length
        assert(a.cores === beforeA + 1 && b.cores === beforeB + 1, `${label}: 両方にコア+1`)
        assert(drawn === 1, `${label}: coresGainedFromVoidが1回だけ発火（実=${drawn}）`)
    }

    // 1. BS38-021（召喚時：自身と自分のアルティメット1体）
    checkOnce("BS38-021", (s) => {
        const ult = putOnField(s, "p1", H_ULT, 1)
        s.players.p1.hand = ["BS38-021"]
        s.players.p1.reserve = 10
        act(s, "p1", { type: "summon", handIndex: 0 })
        const self = s.players.p1.field.spirits.find((x) => x.cardId === "BS38-021")!
        return { a: self, b: ult, beforeA: 1, beforeB: 1 }
    })

    // 2. BS40-027（アタック時：自身と他の輝属スピリット1体）
    checkOnce("BS40-027", (s) => {
        s.phase = "attack"
        const self = putOnField(s, "p1", "BS40-027", 1)
        const other = putOnField(s, "p1", H_KIZOKU, 1)
        act(s, "p1", { type: "attack", instanceId: self.instanceId })
        return { a: self, b: other, beforeA: 1, beforeB: 1 }
    })

    // 3. BS47-027（召喚時：自身と他の光導スピリット1体）
    checkOnce("BS47-027", (s) => {
        const other = putOnField(s, "p1", H_KOUDOU, 1)
        s.players.p1.hand = ["BS47-027"]
        s.players.p1.reserve = 10
        act(s, "p1", { type: "summon", handIndex: 0 })
        const self = s.players.p1.field.spirits.find((x) => x.cardId === "BS47-027")!
        return { a: self, b: other, beforeA: 1, beforeB: 1 }
    })

    // 4. BS52-057（アタック時：自身と自分の青のネクサス1つ）
    checkOnce("BS52-057", (s) => {
        s.phase = "attack"
        addCount(s, "p1", 4) // 転醒を止めてアタック時だけ見る
        const self = putOnField(s, "p1", "BS52-057", 1)
        const nx = putOnField(s, "p1", H_BLUE_NX, 0)
        act(s, "p1", { type: "attack", instanceId: self.instanceId })
        return { a: self, b: nx, beforeA: 1, beforeB: 0 }
    })

    // 5. BS52-TCP02（召喚時：自身と他の転醒スピリット1体）
    checkOnce("BS52-TCP02", (s) => {
        const other = putOnField(s, "p1", C055, 1)
        s.players.p1.hand = ["BS52-TCP02"]
        s.players.p1.reserve = 10
        act(s, "p1", { type: "summon", handIndex: 0 })
        const self = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-TCP02")!
        return { a: self, b: other, beforeA: 1, beforeB: 1 }
    })

    // 6. BS53-004_B（アタック時：自身と自分のネクサス1つ）
    checkOnce("BS53-004_B", (s) => {
        s.phase = "attack"
        const self = putOnField(s, "p1", "BS53-004_B", 1)
        const nx = putOnField(s, "p1", H_RED_NX, 0)
        act(s, "p1", { type: "attack", instanceId: self.instanceId })
        return { a: self, b: nx, beforeA: 1, beforeB: 0 }
    })

    // 7. BS54-036（召喚時：自身と他の機人/氷姫スピリット1体）
    checkOnce("BS54-036", (s) => {
        const other = putOnField(s, "p1", H_KIJIN, 1)
        s.players.p1.hand = ["BS54-036"]
        s.players.p1.reserve = 10
        act(s, "p1", { type: "summon", handIndex: 0 })
        const self = s.players.p1.field.spirits.find((x) => x.cardId === "BS54-036")!
        return { a: self, b: other, beforeA: 1, beforeB: 1 }
    })
}

console.log("✅ part2450 全検証通過")
