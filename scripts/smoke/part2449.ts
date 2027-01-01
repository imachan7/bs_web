// smoke パート2449（転醒編 BS54 u07：BS54-075・076・RV004・X07・X09 ＋ F54C-5・6・7・8・11・12・13）
import {
    act,
    assert,
    createGame,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    summary,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { addCount } from "../../server/src/logic/count"
import { effectiveCost } from "../../shared/cost"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { zeroCounterCandidates } from "../../server/src/logic/zeroCounter"
import { effectMagicUseDenial } from "../../server/src/logic/magic/effectUse"
import type { CardData, Color } from "../../server/src/type"

const C075 = "BS54-075" // トゥインクルベール
const C076 = "BS54-076" // リセットスフィア
const RV004 = "BS54-RV004" // 六花の司書長サーガ
const X07 = "BS54-X07" // WBS初代王者ザ・ビースト
const X09 = "BS54-X09" // 零ノ障壁

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・起幻なし）
const LAKSHMI = "BS53-X09" // 創界神ラクシュミー（青・創界神ネクサス・起幻あり・《神託》持ち）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス・起幻なし）
const GW_DEST_SUMMON = "BS52-018" // 紫の創界神ネクサス破壊時に裏向き手元から召喚するスピリット
const Z085 = "BS44-085" // シャーマニックドロー（旧【ゼロカウンター】：スピリット/ブレイヴのみ）
const WHITE_KIGEN = "BS54-039" // 氷騎士グラフィーラ（白1色・起幻）

// テスト用補助カード登録（ネクサスは nexusKind、ブレイヴは braveKind/braveLevels/braveCondition を必須で補う）
function regCard(card: Partial<CardData> & { cardId: string; name: string; type: CardData["type"]; colors: Color[]; nexusKind?: "normal" | "grandwalker"; coreLimit?: number | null }): string {
    const isNexus = card.type === "nexus"
    const isBrave = card.type === "brave"
    const base = {
        cardId: card.cardId,
        name: card.name,
        type: card.type,
        colors: card.colors,
        cost: card.cost ?? 3,
        reduction: card.reduction ?? [],
        family: card.family ?? [],
        levels:
            card.levels ??
            (card.type === "ultimate"
                ? [{ level: 3, cores: 1, bp: 12000 }]
                : isNexus
                    ? [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }]
                    : card.type === "magic"
                        ? []
                        : [{ level: 1, cores: 1, bp: 4000 }, { level: 2, cores: 3, bp: 8000 }]),
        symbol: card.symbol ?? (card.type === "magic" ? [] : [card.colors[0]]),
        flash: card.flash ?? card.type === "magic",
        rarity: "C",
        limited: false,
        effect: "",
        effects: card.effects ?? [],
        ...(isNexus ? { nexusKind: card.nexusKind ?? "normal" } : {}),
        ...(card.nexusKind === "grandwalker" ? { coreLimit: card.coreLimit ?? null } : {}),
        ...(isBrave
            ? {
                  braveKind: "normal",
                  braveLevels: card.levels ?? [{ level: 1, cores: 1, bp: 4000 }],
                  braveCondition: card.braveCondition ?? { minCost: 1 },
              }
            : {}),
    } as CardData
    CARD_DB.set(card.cardId, base)
    return card.cardId
}

// BS54-075 用：重装甲：黄を持つボイドコア増加スピリット（Q25722）
const T_ARMOR_CORE_GAIN = regCard({
    cardId: "TEST-P2449-ARMOR-GAIN",
    name: "テスト重装甲黄コア増加",
    type: "spirit",
    colors: ["green"],
    effects: [
        { id: "TEST-P2449-ARMOR-GAIN-e1", kind: "keyword", keyword: "heavyArmor", levels: [1, 2], colors: ["yellow"] },
        { id: "TEST-P2449-ARMOR-GAIN-e2", kind: "triggered", trigger: "onAttack", levels: [1, 2], optional: false, action: { type: "placeCores", from: "void", to: "reserve", count: 2 } },
    ],
})
// ラクシュミーの《神託》対象（闘神/起幻＆コスト3以上）
const T_KIGEN_SPIRIT = regCard({
    cardId: "TEST-P2449-KIGEN-SP",
    name: "テスト起幻スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    family: ["起幻", "闘神"],
})
const T_WHITE_BLUE_KIGEN = regCard({
    cardId: "TEST-P2449-WB-KIGEN",
    name: "テスト白青起幻",
    type: "spirit",
    colors: ["white", "blue"],
    cost: 3,
    family: ["起幻"],
})
const T_WHITE_NON_KIGEN = regCard({
    cardId: "TEST-P2449-W-NONKIGEN",
    name: "テスト白起幻なし",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    family: ["氷姫"],
})

// BS54-076 用
const T_YELLOW_COST0_HELPER = regCard({
    cardId: "TEST-P2449-COST-MINUS",
    name: "テストコスト下げ",
    type: "spirit",
    colors: ["yellow"],
    effects: [
        { id: "TEST-P2449-COST-MINUS-e1", kind: "costMod", levels: [1, 2], amount: -12, cardType: "magic", side: "own" },
    ],
})
const T_YELLOW_SPIRIT = regCard({
    cardId: "TEST-P2449-YELLOW-SP",
    name: "テスト黄単スピリット",
    type: "spirit",
    colors: ["yellow"],
    cost: 3,
})
const T_YELLOW_RED_SPIRIT = regCard({
    cardId: "TEST-P2449-YR-SP",
    name: "テスト黄赤スピリット",
    type: "spirit",
    colors: ["yellow", "red"],
    cost: 3,
})
const T_ULT_RED = regCard({
    cardId: "TEST-P2449-ULT-RED",
    name: "テスト赤アルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
})
const T_BRAVE_GREEN = regCard({
    cardId: "TEST-P2449-BRAVE",
    name: "テストブレイヴ",
    type: "brave",
    colors: ["green"],
    cost: 4,
    braveCondition: { minCost: 1 },
    levels: [{ level: 1, cores: 1, bp: 4000 }],
})
const T_DESTROY_DRAW_SPIRIT = regCard({
    cardId: "TEST-P2449-ON-DESTROY-SP",
    name: "テスト破壊時ドロー",
    type: "spirit",
    colors: ["purple"],
    cost: 3,
    effects: [
        { id: "TEST-P2449-ON-DESTROY-SP-e1", kind: "triggered", trigger: "onDestroy", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } },
    ],
})
const T_DESTROY_DRAW_NEXUS = regCard({
    cardId: "TEST-P2449-ON-DESTROY-NX",
    name: "テスト破壊時ドローネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["blue"],
    cost: 3,
    effects: [
        { id: "TEST-P2449-ON-DESTROY-NX-e1", kind: "triggered", trigger: "onDestroy", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } },
    ],
})
const T_GW_PURPLE = regCard({
    cardId: "TEST-P2449-GW-PURPLE",
    name: "テスト紫創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    colors: ["purple"],
    cost: 2,
    family: ["創界神"],
    symbol: ["god"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    coreLimit: null,
})
const T_IMMUNE_SPIRIT = regCard({
    cardId: "TEST-P2449-IMMUNE-SP",
    name: "テスト完全耐性スピリット",
    type: "spirit",
    colors: ["white"],
    cost: 5,
    effects: [
        { id: "TEST-P2449-IMMUNE-SP-e1", kind: "keyword", keyword: "heavyArmor", levels: [1, 2], colors: ["red", "purple", "green", "white", "yellow", "blue"] },
    ],
})
const T_INDESTRUCTIBLE_NEXUS = regCard({
    cardId: "TEST-P2449-INDEST-NX",
    name: "テスト破壊耐性ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["green"],
    cost: 3,
    effects: [
        { id: "TEST-P2449-INDEST-NX-e1", kind: "globalConstraint", levels: [1, 2], constraint: { type: "nexusIndestructible" } },
    ],
})

// BS54-X07 用
const T_WBS_DISCARDER = regCard({
    cardId: "TEST-P2449-WBS-DISC",
    name: "テストWBS破棄役",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
    effects: [
        { id: "TEST-P2449-WBS-DISC-e1", kind: "fieldEvent", event: "ownHandDiscardedByEffect", levels: [1, 2], action: { type: "draw", count: 1 } },
    ],
})
const T_NON_WBS_DISCARDER = regCard({
    cardId: "TEST-P2449-NONWBS-DISC",
    name: "テスト通常破棄役",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
})
const T_COST9_ARMOR_BLUE = regCard({
    cardId: "TEST-P2449-C9-ARMOR",
    name: "テストコスト9重装甲青",
    type: "spirit",
    colors: ["white"],
    cost: 9,
    effects: [
        { id: "TEST-P2449-C9-ARMOR-e1", kind: "keyword", keyword: "heavyArmor", levels: [1, 2], colors: ["blue"] },
    ],
})
const T_COST7_ULT = regCard({
    cardId: "TEST-P2449-C7-ULT",
    name: "テストコスト7アルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 7,
})
const T_COST5_SPIRIT = regCard({
    cardId: "TEST-P2449-C5-SP",
    name: "テストコスト5スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 5,
})
const T_FLASH_MAGIC = regCard({
    cardId: "TEST-P2449-FLASH-M",
    name: "テストフラッシュマジック",
    type: "magic",
    colors: ["red"],
    cost: 2,
    effects: [
        { id: "TEST-P2449-FLASH-M-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } },
    ],
})
const T_MAIN_MAGIC = regCard({
    cardId: "TEST-P2449-MAIN-M",
    name: "テストメインマジック",
    type: "magic",
    colors: ["red"],
    cost: 2,
    flash: false,
    effects: [
        { id: "TEST-P2449-MAIN-M-e1", kind: "magic", timing: "main", action: { type: "draw", count: 1 } },
    ],
})
const T_HAND_PROTECT = regCard({
    cardId: "TEST-P2449-HAND-PROT",
    name: "テスト手札保護",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    effects: [
        { id: "TEST-P2449-HAND-PROT-e1", kind: "globalConstraint", levels: [1, 2], constraint: { type: "handImmuneForPid" } },
    ],
})
const T_FREE_SUMMON_ULT = regCard({
    cardId: "TEST-P2449-FREE-ULT",
    name: "テスト無償アルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    effects: [
        { id: "TEST-P2449-FREE-ULT-e1", kind: "triggered", trigger: "onSummon", levels: [3], optional: false, action: { type: "draw", count: 1 } },
    ],
})
const T_FREE_SUMMON_BRAVE = regCard({
    cardId: "TEST-P2449-FREE-BRAVE",
    name: "テスト無償ブレイヴ",
    type: "brave",
    colors: ["green"],
    cost: 4,
    braveCondition: { minCost: 1 },
    levels: [{ level: 1, cores: 1, bp: 4000 }],
})

function newGame(name: string, interactive = false): GameState {
    const s = createGame(name, { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 25 }, p2: { [VANILLA]: 25 } })
    s.turn = 2
    s.interactiveTargets = interactive
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function startBattleFlash(s: GameState, attackerPid: PlayerId, attacker: CardInstance): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    act(s, attackerPid, { type: "attack", instanceId: attacker.instanceId })
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 2): CardInstance {
    const inst = putOnField(s, pid, cardId, cores)
    s.players[pid].field.nexuses = s.players[pid].field.nexuses.filter((n) => n.instanceId !== inst.instanceId)
    if (!s.players[pid].field.grandwalkers.some((g) => g.instanceId === inst.instanceId)) {
        s.players[pid].field.grandwalkers.push(inst)
    }
    return inst
}

function answer(s: GameState, response: GameAction): void {
    const pc = s.pendingChoice
    assert(pc !== null, "選択待ちがある")
    const err = handleAction(s, pc!.pid, response)
    assert(err === null, `選択への応答が通る（${pc!.prompt} / ${err ?? ""}）`)
}

function answerFirst(s: GameState): void {
    const pc = s.pendingChoice
    if (!pc) return
    const response: GameAction = { type: "resolveChoice" }
    if (pc.orderPick) response.order = [...pc.orderPick.keys]
    else if (pc.kind === "target") response.instanceId = pc.candidates[0]!
    else if (pc.kind === "option") response.option = pc.options![0]!
    else response.cardIndex = pc.cardIndices![0]!
    answer(s, response)
}

function driveZeroCounter(
    s: GameState,
    opts: { zero?: string[]; payReturn?: boolean } = {},
): { zeroPrompts: number } {
    let zeroPrompts = 0
    const zeroQueue = [...(opts.zero ?? [])]
    for (let i = 0; i < 60 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.zeroCounter?.stage === "present" || pc.zeroCounter?.stage === "addMore") {
            if (pc.zeroCounter.stage === "present") zeroPrompts++
            const next = zeroQueue.shift()
            if (next === undefined) answer(s, { type: "resolveChoice" })
            else {
                const label = pc.options?.find((o) => o.includes(getCard(next).name))
                assert(label !== undefined, `${getCard(next).name}を提示できる`)
                answer(s, { type: "resolveChoice", option: label! })
            }
        } else if (pc.prompt.includes("コスト支払って手札に戻しますか")) {
            if (opts.payReturn === false) answer(s, { type: "resolveChoice" })
            else answer(s, { type: "resolveChoice", option: pc.options?.find((o) => o.includes("発動")) ?? pc.options![0]! })
        } else if (pc.effectCostPay) {
            answer(s, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay.suggestByOption?.[0] ?? [] } as GameAction)
        } else {
            answerFirst(s)
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return { zeroPrompts }
}

// =============================================================================
// 1. BS54-075 トゥインクルベール（F54C-5・Q25722）
// =============================================================================
console.log("=== 1. BS54-075 トゥインクルベール ===")
{
    const s = newGame("p2449-075-family-and-lock")
    assert(cardHasFamily(s, "p1", getCard(C075), "起幻"), "BS54-075 はすべての領域で系統「起幻」を持つ")
    assert(cardHasFamily(s, "p1", getCard(C076), "起幻"), "BS54-076 はすべての領域で系統「起幻」を持つ")

    // 効果発揮前：p2 のボイドコア増加は通常どおり動く（期間外）
    const p2Armor = putOnField(s, "p2", T_ARMOR_CORE_GAIN, 1)
    const p2ReserveBefore = s.players.p2.reserve
    resolveAction(s, "p2", p2Armor, { type: "placeCores", from: "void", to: "reserve", count: 2 })
    assert(s.players.p2.reserve === p2ReserveBefore + 2, "075 発揮前は相手のボイドコア増加が通る")

    // p1 がフラッシュで BS54-075 を使用
    const p1Atk = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C075]
    startBattleFlash(s, "p1", p1Atk)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })

    // 期間中：p2 は【重装甲：黄】持ちスピリットの効果でもボイドからコアを増やせない（Q25722）
    const p2ResLocked = s.players.p2.reserve
    resolveAction(s, "p2", p2Armor, { type: "placeCores", from: "void", to: "reserve", count: 2 })
    assert(s.players.p2.reserve === p2ResLocked, "075 効果中は【重装甲：黄】持ちの効果でもボイドからコアを増やせない（Q25722）")

    // 期間中：p1 自身のボイドコア増加は止まらない
    const p1ResBefore = s.players.p1.reserve
    resolveAction(s, "p1", p1Atk, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p1.reserve === p1ResBefore + 1, "075 効果中でも自分（使用者）のボイドコア増加は止まらない")

    // 期間中：p2 は《神託》を発揮できない（配置時・着地時）
    const p2DeckBefore = s.players.p2.deck.length
    s.players.p2.hand = [LAKSHMI, T_KIGEN_SPIRIT]
    s.turnPlayer = "p2"
    s.phase = "main"
    s.battle = null
    s.isFlashTiming = false
    act(s, "p2", { type: "setNexus", handIndex: 0 })
    const p2Gw = s.players.p2.field.grandwalkers.find((g) => g.cardId === LAKSHMI)!
    assert(p2Gw !== undefined, "相手の創界神ネクサス配置自体はできる")
    assert(s.players.p2.deck.length === p2DeckBefore && p2Gw.cores === 0, "075 効果中は配置時《神託》が発揮できない（デッキ破棄もコア増加もなし）")

    act(s, "p2", { type: "summon", handIndex: 0 })
    assert(p2Gw.cores === 0, "075 効果中は対象スピリット召喚時の《神託》も発揮できない")

    // 期間中：相手のコアステップの通常コア増加は止まらない（リフレッシュ分が混ざらないようトラッシュのコアを0にする）
    s.players.p2.trashCores = 0
    s.turnPlayer = "p1"
    s.phase = "attack"
    const p2ResBeforeCoreStep = s.players.p2.reserve
    act(s, "p1", { type: "endTurn" }) // p1 end -> p2 start -> core（コア+1）-> draw -> refresh -> main
    assert(s.players.p2.reserve === p2ResBeforeCoreStep + 1, `075 効果中でも相手のコアステップの通常コア増加は止まらない（増分=${s.players.p2.reserve - p2ResBeforeCoreStep}）`)

    // 次の自分のスタートステップ開始で解除される
    s.phase = "attack"
    act(s, "p2", { type: "endTurn" }) // p2 end -> p1 start（解除）-> core -> draw -> refresh -> main
    assert((s.turnPlayer as PlayerId) === "p1", "p1 のターンに到達")

    const p2ResAfterUnlock = s.players.p2.reserve
    resolveAction(s, "p2", p2Armor, { type: "placeCores", from: "void", to: "reserve", count: 2 })
    assert(s.players.p2.reserve === p2ResAfterUnlock + 2, "次の自分のスタートステップ開始後はボイドコア増加が解除される")

    // 解除後は《神託》も再開する（T_KIGEN_SPIRIT はコスト3・起幻/闘神）
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [T_KIGEN_SPIRIT]
    act(s, "p2", { type: "summon", handIndex: 0 })
    assert(p2Gw.cores === 1, `次の自分のスタートステップ開始後は《神託》も発揮できる（コア=${p2Gw.cores}）`)
}

// =============================================================================
// 2. BS54-076 リセットスフィア（F54C-6・F54C-7・Q27323・Q25723）
// =============================================================================
console.log("=== 2. BS54-076 リセットスフィア（F54C-6：1コスト以上支払い必須） ===")
{
    const s = newGame("p2449-076-minpay")
    const p1Atk = putOnField(s, "p1", T_YELLOW_COST0_HELPER, 1) // マジックコスト-12 で 0コストになる
    s.players.p1.hand = [C076]
    startBattleFlash(s, "p1", p1Atk)
    act(s, "p2", { type: "pass" })

    // 支払いコストが 0 になる状態では使用できない
    const errZero = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errZero !== null && errZero.includes("1コスト以上"), `0コストになる状態では使用不可（${errZero}）`)

    // 効果による無償「使用」も不可
    const denial = effectMagicUseDenial(s, "p1", getCard(C076), "flash", undefined, true, false)
    assert(denial !== null && denial.includes("1コスト以上"), `効果による無償「使用」では 076 を使用できない（${denial}）`)

    // 効果でマジックの効果を「発揮する」（fireMagicFlashFromTegamoto）場合は 0コストでも発揮できる（Q27323）
    const p2Red = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [C076]
    resolveAction(s, "p1", p1Atk, { type: "fireMagicFlashFromTegamoto", cost: 12 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === p2Red.instanceId), "「効果を発揮する」効果ではコスト0でも 076 の効果を発揮できる（Q27323）")

    // 1コスト以上支払えば通常使用できる（軽減6あっても 12-6=6 >= 1）
    const s2 = newGame("p2449-076-paid")
    const atk2 = putOnField(s2, "p1", T_YELLOW_SPIRIT, 1)
    putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.reserve = 12
    s2.players.p1.hand = [C076]
    startBattleFlash(s2, "p1", atk2)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.field.spirits.length === 0, "1コスト以上支払えば 076 を通常使用できる")
}

console.log("=== 3. BS54-076 リセットスフィア（F54C-7：同時破壊・ブレイヴ残せず・カウント2/4・Q25723） ===")
{
    // カウント0：基本の同時破壊（起幻なし＆赤/紫/緑/白/青の4種別を両陣営同時破壊、黄単・起幻は残る、ブレイヴ残せず、破壊時効果は発揮）
    const s = newGame("p2449-076-c0")
    s.players.p1.reserve = 12
    const p1Yellow = putOnField(s, "p1", T_YELLOW_SPIRIT, 1) // 黄単 → 残る
    const p1Kigen = putOnField(s, "p1", T_KIGEN_SPIRIT, 1) // 赤・起幻 → 残る
    const p1OwnRed = putOnField(s, "p1", VANILLA, 1) // 自分の赤・起幻なし → 破壊
    const p2YR = putOnField(s, "p2", T_YELLOW_RED_SPIRIT, 1) // 黄赤・起幻なし → 破壊
    const p2Brave = putOnField(s, "p2", T_BRAVE_GREEN, 1)
    // メインステップで p2YR にブレイヴ合体（ブレイヴ上のコア1個は合体時にリザーブへ戻る）
    s.turnPlayer = "p2"
    s.phase = "main"
    act(s, "p2", { type: "combineBrave", braveInstanceId: p2Brave.instanceId, hostInstanceId: p2YR.instanceId })
    const p2Ult = putOnField(s, "p2", T_ULT_RED, 1) // 赤アルティメット → 破壊
    const p2OnDestSp = putOnField(s, "p2", T_DESTROY_DRAW_SPIRIT, 1) // 紫・破壊時1ドロー
    const p2OnDestNx = putOnField(s, "p2", T_DESTROY_DRAW_NEXUS, 1) // 青ネクサス・破壊時1ドロー
    const p2Gw = putGrandwalker(s, "p2", APOLLON, 3) // 赤創界神（起幻なし・コア3個）→ 破壊＆コア3個はボイドへ
    const p2KigenGw = putGrandwalker(s, "p2", LAKSHMI, 2) // 青創界神（起幻あり）→ 残る
    const p2Immune = putOnField(s, "p2", T_IMMUNE_SPIRIT, 1) // 白・全色重装甲 → C0 では残る
    const p2TenshinGw = putGrandwalker(s, "p2", APOLLON, 2)
    p2TenshinGw.tenshin = { bp: 5000, until: "turn" } // 【転神】中 → C0 では残る

    const p2HandBefore = s.players.p2.hand.length
    const p2ReserveBefore = s.players.p2.reserve
    s.players.p1.hand = [C076]
    startBattleFlash(s, "p1", p1Yellow)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })

    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === p1Yellow.instanceId), "黄1色のスピリットは破壊されない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === p1Kigen.instanceId), "系統「起幻」持ちは破壊されない")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === p2KigenGw.instanceId), "系統「起幻」を持つ創界神ネクサスは破壊されない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === p1OwnRed.instanceId), "自分の起幻なし赤スピリットも同時に破壊される")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === p2YR.instanceId), "黄を含む赤多色（起幻なし）は破壊される")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === p2Ult.instanceId), "起幻なし赤アルティメットは破壊される")
    assert(s.players.p2.trashCards.includes(T_BRAVE_GREEN) && !s.players.p2.field.spirits.some((sp) => sp.cardId === T_BRAVE_GREEN), "合体ブレイヴはフィールドに残せず破壊される")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === p2OnDestSp.instanceId), "紫スピリットは破壊される")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === p2OnDestNx.instanceId), "青ネクサスは破壊される")
    assert(!s.players.p2.field.grandwalkers.some((g) => g.instanceId === p2Gw.instanceId), "起幻なし赤創界神ネクサスも破壊される")
    // 創界神のコア3個はボイドへ（p2YR(合体後2) + p2Ult(1) + p2OnDestSp(1) + p2OnDestNx(1) = 5個だけリザーブへ。創界神分が入れば8個になる）
    assert(s.players.p2.reserve === p2ReserveBefore + 5, `創界神のコア3個はボイドへ行き、他の破壊コア5個だけリザーブへ（実際=${s.players.p2.reserve - p2ReserveBefore}）`)
    assert(s.players.p2.hand.length === p2HandBefore + 2, `カウント0では破壊したスピリット・ネクサスの破壊時効果が発揮する（手札増=${s.players.p2.hand.length - p2HandBefore}）`)
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === p2Immune.instanceId), "カウント0では重装甲スピリットは残る")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === p2TenshinGw.instanceId), "カウント0では【転神】創界神は残る")

    // カウント0：破壊耐性ネクサス（全体制約 nexusIndestructible 持ちは別盤面で検証）
    const sInd = newGame("p2449-076-c0-indest")
    sInd.players.p1.reserve = 12
    const p1YInd = putOnField(sInd, "p1", T_YELLOW_SPIRIT, 1)
    const p2IndestNx = putOnField(sInd, "p2", T_INDESTRUCTIBLE_NEXUS, 1)
    sInd.players.p1.hand = [C076]
    startBattleFlash(sInd, "p1", p1YInd)
    act(sInd, "p2", { type: "pass" })
    act(sInd, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sInd.players.p2.field.nexuses.some((n) => n.instanceId === p2IndestNx.instanceId), "カウント0では破壊耐性ネクサスは残る")

    // カウント2：破壊したスピリット/アルティメット/ネクサスの効果を発揮させない（創界神ネクサスの破壊時誘発は止めない）
    const s2 = newGame("p2449-076-c2")
    s2.players.p1.reserve = 12
    addCount(s2, "p1", 2)
    const p1Y2 = putOnField(s2, "p1", T_YELLOW_SPIRIT, 1)
    putOnField(s2, "p2", T_DESTROY_DRAW_SPIRIT, 1)
    putOnField(s2, "p2", T_DESTROY_DRAW_NEXUS, 1)
    const p2PurpleGw = putGrandwalker(s2, "p2", T_GW_PURPLE, 2)
    s2.players.p2.tegamotoFaceDown = [GW_DEST_SUMMON] // 紫の創界神ネクサスが破壊されたとき無償召喚
    const p2HandC2 = s2.players.p2.hand.length
    s2.players.p1.hand = [C076]
    startBattleFlash(s2, "p1", p1Y2)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.hand.length === p2HandC2, "カウント2以上では破壊したスピリット/ネクサスの破壊時効果が発揮されない")
    assert(!s2.players.p2.field.grandwalkers.some((g) => g.instanceId === p2PurpleGw.instanceId), "カウント2でも起幻なし紫創界神ネクサスは破壊される")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === GW_DEST_SUMMON), "カウント2以上でも創界神ネクサス破壊に伴う効果（BS52-018）は止めない")

    // カウント4：お互いの効果で防げない（全色重装甲・破壊耐性ネクサス・【転神】創界神も両陣営とも破壊：Q25723）
    const s4 = newGame("p2449-076-c4")
    s4.players.p1.reserve = 12
    addCount(s4, "p1", 4)
    const p1Y4 = putOnField(s4, "p1", T_YELLOW_SPIRIT, 1)
    const p1OwnImmune = putOnField(s4, "p1", T_IMMUNE_SPIRIT, 1)
    const p2Immune4 = putOnField(s4, "p2", T_IMMUNE_SPIRIT, 1)
    const p2IndestNx4 = putOnField(s4, "p2", T_INDESTRUCTIBLE_NEXUS, 1)
    const p2Tenshin4 = putGrandwalker(s4, "p2", APOLLON, 2)
    p2Tenshin4.tenshin = { bp: 5000, until: "turn" }
    s4.players.p1.hand = [C076]
    startBattleFlash(s4, "p1", p1Y4)
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s4.players.p1.field.spirits.some((sp) => sp.instanceId === p1OwnImmune.instanceId), "カウント4以上では自分の重装甲スピリットも防げず破壊される")
    assert(!s4.players.p2.field.spirits.some((sp) => sp.instanceId === p2Immune4.instanceId), "カウント4以上では相手の重装甲スピリットも防げず破壊される（Q25723）")
    assert(!s4.players.p2.field.nexuses.some((n) => n.instanceId === p2IndestNx4.instanceId), "カウント4以上では相手の破壊耐性ネクサスも防げず破壊される")
    assert(!s4.players.p2.field.grandwalkers.some((g) => g.instanceId === p2Tenshin4.instanceId), "カウント4以上では【転神】している創界神ネクサスも防げず破壊される（Q25723）")
}

// =============================================================================
// 4. BS54-RV004 六花の司書長サーガ（F54C-8・Q8544・openedExtraToHand）
// =============================================================================
console.log("=== 4. BS54-RV004 六花の司書長サーガ ===")
{
    // (a) 相手のアタックステップ・Lv2：5枚オープンでマジックあり → ライフ減らず、白1色起幻1枚を手札へ、残り4枚除外
    const s = newGame("p2449-rv004-hit-and-add", true)
    putOnField(s, "p2", RV004, 3) // Lv2
    const p1Atk = putOnField(s, "p1", VANILLA, 1)
    s.players.p2.deck = [T_FLASH_MAGIC, WHITE_KIGEN, T_WHITE_BLUE_KIGEN, T_WHITE_NON_KIGEN, VANILLA, VANILLA, VANILLA]
    const p2LifeBefore = s.players.p2.life
    startBattleFlash(s, "p1", p1Atk)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "RV004 の任意オープン選択が出る")
    const guardOpt = s.pendingChoice!.options!.find((o) => o.includes("六花の司書長サーガ"))!
    assert(guardOpt !== undefined, "サーガの選択肢がある")
    answer(s, { type: "resolveChoice", option: guardOpt })
    while (s.pendingChoice) answerFirst(s)

    assert(s.players.p2.life === p2LifeBefore, "5枚の中にマジックがあればライフは減らない")
    assert(s.players.p2.hand.includes(WHITE_KIGEN), "Lv2 で白1色の起幻カード1枚を手札に加えられる")
    assert(!s.players.p2.hand.includes(T_WHITE_BLUE_KIGEN), "白青多色の起幻カードは手札に加えられない")
    assert(!s.players.p2.hand.includes(T_WHITE_NON_KIGEN), "起幻を持たない白単カードは手札に加えられない")
    assert(s.players.p2.excludedCards.length === 4, `手札に加えた1枚以外の残り4枚がゲームから除外される（実際=${s.players.p2.excludedCards.length}）`)

    // (b) Lv1 では手札に加えられず 5枚すべて除外
    const sLv1 = newGame("p2449-rv004-lv1", true)
    putOnField(sLv1, "p2", RV004, 1) // Lv1
    const p1AtkLv1 = putOnField(sLv1, "p1", VANILLA, 1)
    sLv1.players.p2.deck = [T_FLASH_MAGIC, WHITE_KIGEN, VANILLA, VANILLA, VANILLA, VANILLA]
    startBattleFlash(sLv1, "p1", p1AtkLv1)
    act(sLv1, "p2", { type: "pass" })
    act(sLv1, "p1", { type: "pass" })
    act(sLv1, "p2", { type: "takeLife" })
    const optLv1 = sLv1.pendingChoice!.options!.find((o) => o.includes("六花の司書長サーガ"))!
    answer(sLv1, { type: "resolveChoice", option: optLv1 })
    assert(sLv1.pendingChoice === null, "Lv1 では追加の手札選択なし")
    assert(!sLv1.players.p2.hand.includes(WHITE_KIGEN) && sLv1.players.p2.excludedCards.length === 5, "Lv1 では手札に加えられず 5枚すべて除外される")

    // (c) 2体並んでいるとき：1体目外れ → 2体目発動で成功（Q8544）
    const s2 = newGame("p2449-rv004-two-chain", true)
    putOnField(s2, "p2", RV004, 1)
    putOnField(s2, "p2", RV004, 1)
    const p1Atk2 = putOnField(s2, "p1", VANILLA, 1)
    s2.players.p2.deck = [
        VANILLA, VANILLA, VANILLA, VANILLA, VANILLA,
        T_FLASH_MAGIC, VANILLA, VANILLA, VANILLA, VANILLA,
        VANILLA,
    ]
    const p2Life2 = s2.players.p2.life
    startBattleFlash(s2, "p1", p1Atk2)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    const opt1 = s2.pendingChoice!.options!.find((o) => o.includes("（1体目）"))!
    assert(opt1 !== undefined, "2体並んでいると （1体目）/（2体目） で区別される")
    answer(s2, { type: "resolveChoice", option: opt1 })
    assert(s2.pendingChoice !== null && s2.pendingChoice.options!.some((o) => o.includes("六花の司書長サーガ")), "1体目でマジックがなければ2体目の効果も発揮できる（Q8544）")
    const opt2 = s2.pendingChoice!.options!.find((o) => o.includes("六花の司書長サーガ"))!
    answer(s2, { type: "resolveChoice", option: opt2 })
    assert(s2.pendingChoice === null, "2体目でマジックが出てライフ減少無効化・終了")
    assert(s2.players.p2.life === p2Life2, "2体目でマジックが出てライフが減らない")
    assert(s2.players.p2.excludedCards.length === 10, "1体目5枚＋2体目5枚の計10枚が除外される")

    // (d) 2体並んでいるとき：1体目でマジックが出たら2体目は発揮できない（Q8544）
    const s2hit = newGame("p2449-rv004-two-stop", true)
    putOnField(s2hit, "p2", RV004, 1)
    putOnField(s2hit, "p2", RV004, 1)
    const p1Atk2h = putOnField(s2hit, "p1", VANILLA, 1)
    s2hit.players.p2.deck = [T_FLASH_MAGIC, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    startBattleFlash(s2hit, "p1", p1Atk2h)
    act(s2hit, "p2", { type: "pass" })
    act(s2hit, "p1", { type: "pass" })
    act(s2hit, "p2", { type: "takeLife" })
    const opt1h = s2hit.pendingChoice!.options!.find((o) => o.includes("（1体目）"))!
    answer(s2hit, { type: "resolveChoice", option: opt1h })
    assert(s2hit.pendingChoice === null && s2hit.players.p2.excludedCards.length === 5, "1体目でマジックが出たら2体目は発揮できない（Q8544）")

    // (e) 自分のアタックステップ／自分の効果によるライフ減少では発揮しない
    const sOwn = newGame("p2449-rv004-own-turn", true)
    putOnField(sOwn, "p1", RV004, 1)
    sOwn.turnPlayer = "p1"
    sOwn.phase = "attack"
    sOwn.players.p1.deck = [T_FLASH_MAGIC, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const p1LifeBefore = sOwn.players.p1.life
    resolveAction(sOwn, "p2", null, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1 })
    assert(sOwn.pendingChoice === null && sOwn.players.p1.life === p1LifeBefore - 1, "自分のアタックステップでは RV004 は発揮しない")

    const sSelf = newGame("p2449-rv004-self-loss", true)
    putOnField(sSelf, "p2", RV004, 1)
    sSelf.turnPlayer = "p1"
    sSelf.phase = "attack"
    sSelf.players.p2.deck = [T_FLASH_MAGIC, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const p2LifeSelf = sSelf.players.p2.life
    resolveAction(sSelf, "p2", null, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(sSelf.pendingChoice === null && sSelf.players.p2.life === p2LifeSelf - 1, "自分の効果によるライフ減少では RV004 は発揮しない")
}

// =============================================================================
// 5. BS54-X07 WBS初代王者ザ・ビースト（F54C-11・F54C-12・コスト4・Q8557〜Q8561）
// =============================================================================
console.log("=== 5. BS54-X07 WBS初代王者ザ・ビースト（F54C-11：手元置き＋最高コスト破壊・Q8557/Q8558） ===")
{
    // (a) WBS スピリットの効果で破棄 → 手元に置き、手札破棄誘発（Q8557）も発火、耐性持ち最高コストを除いた中の最高コストを破壊（Q8558）
    const s = newGame("p2449-x07-wbs-discard")
    const wbs = putOnField(s, "p1", T_WBS_DISCARDER, 1)
    const oppArmor9 = putOnField(s, "p2", T_COST9_ARMOR_BLUE, 1) // コスト9・重装甲青（対象外）
    const oppUlt7 = putOnField(s, "p2", T_COST7_ULT, 1) // コスト7・アルティメット（対象の中で最高）
    const oppSp5 = putOnField(s, "p2", T_COST5_SPIRIT, 1) // コスト5（残る）
    s.players.p1.hand = [X07]
    const p1DeckBefore = s.players.p1.deck.length

    resolveAction(s, "p1", wbs, { type: "discard", from: "hand", side: "own", count: 1 })

    assert(s.players.p1.tegamoto.includes(X07) && !s.players.p1.trashCards.includes(X07), "WBS スピリットの効果で破棄されるときトラッシュのかわりに手元に置ける")
    assert(s.players.p1.deck.length === p1DeckBefore - 1, "手元に置かれても「手札から破棄された」誘発が発揮する（Q8557）")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppArmor9.instanceId), "重装甲青のコスト9は残る（Q8558）")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt7.instanceId), "効果を受ける中で最もコストの高いアルティメット（コスト7）が破壊される（Q8558）")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp5.instanceId), "コスト5のスピリットは残る")

    // (b) 創界神ラクシュミーの効果で破棄 → 同様に手元に置き＋破壊できる（対話モードでも確認）
    const sLak = newGame("p2449-x07-lakshmi", true)
    const lak = putGrandwalker(sLak, "p1", LAKSHMI, 2)
    const oppSpLak = putOnField(sLak, "p2", T_COST5_SPIRIT, 1)
    sLak.players.p1.hand = [X07]
    resolveAction(sLak, "p1", lak, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(sLak.pendingChoice !== null, "対話モードで手元に置くかの選択が出る")
    const toTegamotoOpt = sLak.pendingChoice!.options!.find((o) => o.includes("手元に置く"))!
    answer(sLak, { type: "resolveChoice", option: toTegamotoOpt })
    while (sLak.pendingChoice) answerFirst(sLak)
    assert(sLak.players.p1.tegamoto.includes(X07), "創界神ラクシュミーの効果で破棄されるとき手元に置ける")
    assert(!sLak.players.p2.field.spirits.some((sp) => sp.instanceId === oppSpLak.instanceId), "対話モードでも手元に置いた後に相手の最高コスト1体を破壊できる")

    // (c) 非WBS スピリットの破棄では手元に置けない
    const sNon = newGame("p2449-x07-non-wbs")
    const nonWbs = putOnField(sNon, "p1", T_NON_WBS_DISCARDER, 1)
    const oppSpNon = putOnField(sNon, "p2", T_COST5_SPIRIT, 1)
    sNon.players.p1.hand = [X07]
    resolveAction(sNon, "p1", nonWbs, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(!sNon.players.p1.tegamoto.includes(X07) && sNon.players.p1.trashCards.includes(X07), "WBS でも創界神ラクシュミーでもないスピリットの効果では手元に置けない")
    assert(sNon.players.p2.field.spirits.some((sp) => sp.instanceId === oppSpNon.instanceId), "手元に置いていないので破壊も起きない")
}

console.log("=== 6. BS54-X07 WBS初代王者ザ・ビースト（手元から召喚時コスト4→軽減） ===")
{
    const s = newGame("p2449-x07-cost4")
    // 青シンボル2個を置く（軽減青×3 のうち 2軽減）
    putOnField(s, "p1", T_NON_WBS_DISCARDER, 1)
    putOnField(s, "p1", T_WBS_DISCARDER, 1)
    const x07Data = getCard(X07)
    // 手札から召喚するときはコスト8 - 2軽減 = 6
    const handCost = effectiveCost(s, "p1", x07Data, false, [], false, true)
    assert(handCost === 6, `手札からの召喚コストは 8-2=6（実際=${handCost}）`)
    // 手元から召喚するときはコスト4 - 2軽減 = 2
    const tegamotoCost = effectiveCost(s, "p1", x07Data, false, [], false, false, false, "tegamoto")
    assert(tegamotoCost === 2, `手元からの召喚コストは 4-2=2（実際=${tegamotoCost}）`)

    // 実際に手元から召喚して 2コストだけ支払われる
    s.players.p1.tegamoto = [X07]
    s.players.p1.reserve = 5
    s.turnPlayer = "p1"
    s.phase = "main"
    act(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    // 召喚コスト2 + 場に出す維持コア1 = 3コア消費 → リザーブ 2
    assert(s.players.p1.reserve === 2 && s.players.p1.field.spirits.some((sp) => sp.cardId === X07), `手元から2コストで召喚できる（残リザーブ=${s.players.p1.reserve}）`)
}

console.log("=== 7. BS54-X07 WBS初代王者ザ・ビースト（F54C-12：フラッシュ使用時リザーブ3コア要求・Q8559〜Q8561） ===")
{
    // (a) 自分のアタックステップ・Lv2：相手のフラッシュ手札使用にリザーブ3コア要求（足りなければ不可・Q8560）
    const s = newGame("p2449-x07-tax")
    const x07 = putOnField(s, "p1", X07, 3) // Lv2
    s.players.p2.hand = [T_FLASH_MAGIC] // コスト2
    s.players.p2.reserve = 4 // 代価3 + コスト2 = 5必要 → 不足（Q8560）
    startBattleFlash(s, "p1", x07)
    const errShort = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(errShort !== null, "リザーブ3コア＋使用コスト2コアが足りないと使用不可（Q8560）")
    assert(s.players.p2.hand.includes(T_FLASH_MAGIC) && s.players.p2.reserve === 4, "使用不可時は手札・リザーブが巻き戻る（Q8560）")

    // リザーブ5コア（代価3 + コスト2 = 5）なら使用でき、リザーブ0になる
    s.players.p2.reserve = 5
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.reserve === 0, `フラッシュ使用で代価3コア＋使用コスト2コアがトラッシュに置かれる（残=${s.players.p2.reserve}）`)

    // (b) 手元のカード使用にも掛かる
    const sTeg = newGame("p2449-x07-tax-tegamoto")
    const x07Teg = putOnField(sTeg, "p1", X07, 3)
    sTeg.players.p2.tegamoto = [T_FLASH_MAGIC]
    sTeg.players.p2.reserve = 4
    startBattleFlash(sTeg, "p1", x07Teg)
    const errTeg = handleAction(sTeg, "p2", { type: "castMagic", handIndex: 0, timing: "flash", fromTegamoto: true })
    assert(errTeg !== null, "手元からのフラッシュ使用でもリザーブ3コア不足なら使用不可")
    sTeg.players.p2.reserve = 5
    act(sTeg, "p2", { type: "castMagic", handIndex: 0, timing: "flash", fromTegamoto: true })
    assert(sTeg.players.p2.reserve === 0, "手元からのフラッシュ使用でも代価3コア＋コスト2コアを支払う")

    // (c) 手札保護（自分の手札は相手の効果を受けない）があれば代価不要（Q8559）
    const sProt = newGame("p2449-x07-tax-prot")
    const x07Prot = putOnField(sProt, "p1", X07, 3)
    putOnField(sProt, "p2", T_HAND_PROTECT, 1)
    sProt.players.p2.hand = [T_FLASH_MAGIC]
    sProt.players.p2.reserve = 2
    startBattleFlash(sProt, "p1", x07Prot)
    act(sProt, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sProt.players.p2.reserve === 0, "手札保護があればリザーブ3コアを置かずに使用できる（Q8559）")

    // (d) 割り込み使用（【ゼロカウンター】等）には掛からない（Q8561）
    const sInt = newGame("p2449-x07-tax-interrupt", true)
    const x07Int = putOnField(sInt, "p1", X07, 3)
    sInt.players.p2.hand = [X09]
    sInt.players.p2.reserve = 0 // リザーブ0コアでも割り込み使用できる
    startBattleFlash(sInt, "p1", x07Int)
    sInt.players.p1.hand = [VANILLA]
    resolveAction(sInt, "p1", null, { type: "sequence", actions: [{ type: "summon", from: "hand" }] } as never)
    const zRes = driveZeroCounter(sInt, { zero: [X09], payReturn: false })
    assert(zRes.zeroPrompts === 1, "フラッシュ中の割り込み使用（ゼロカウンター）にはリザーブ3コア代価が掛からない（Q8561）")

    // (e) Lv1・相手のアタックステップ・メインステップでは掛からない（期間外）
    const sLv1 = newGame("p2449-x07-tax-lv1")
    const x07Lv1 = putOnField(sLv1, "p1", X07, 1) // Lv1
    sLv1.players.p2.hand = [T_FLASH_MAGIC]
    sLv1.players.p2.reserve = 2
    startBattleFlash(sLv1, "p1", x07Lv1)
    act(sLv1, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sLv1.players.p2.reserve === 0, "Lv1 では代価が掛からない")

    const sOppTurn = newGame("p2449-x07-tax-opp-turn")
    putOnField(sOppTurn, "p1", X07, 3)
    const p2Atk = putOnField(sOppTurn, "p2", VANILLA, 1)
    sOppTurn.players.p2.hand = [T_FLASH_MAGIC]
    sOppTurn.players.p2.reserve = 2
    startBattleFlash(sOppTurn, "p2", p2Atk) // 相手のアタックステップ
    act(sOppTurn, "p1", { type: "pass" })
    act(sOppTurn, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sOppTurn.players.p2.reserve === 0, "相手のアタックステップでは代価が掛からない")

    const sMain = newGame("p2449-x07-tax-main")
    putOnField(sMain, "p1", X07, 3)
    sMain.turnPlayer = "p2"
    sMain.phase = "main"
    sMain.players.p2.hand = [T_MAIN_MAGIC]
    sMain.players.p2.reserve = 2
    act(sMain, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(sMain.players.p2.reserve === 0, "メインステップの使用では代価が掛からない")
}

// =============================================================================
// 6. BS54-X09 零ノ障壁（F54C-13・Q25726・フラッシュアタックステップ終了）
// =============================================================================
console.log("=== 8. BS54-X09 零ノ障壁（F54C-13：【ゼロカウンター】アルティメット対応・旧カード非対応） ===")
{
    // (a) 相手がバースト以外でアルティメットを無償召喚 → 零ノ障壁が召喚時効果より先に発動して破壊し、1コストで手札へ戻る（Q25726）
    const s = newGame("p2449-x09-zero-ult", true)
    s.players.p2.hand = [X09]
    s.players.p2.reserve = 2
    s.players.p1.hand = [T_FREE_SUMMON_ULT]
    const p1DeckBefore = s.players.p1.deck.length
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: { cardType: "ultimate" } } as never)
    for (let i = 0; i < 10 && s.pendingChoice?.effectCostPay; i++) {
        const pc = s.pendingChoice
        answer(s, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay!.suggestByOption?.[0] ?? [] } as GameAction)
    }
    const res = driveZeroCounter(s, { zero: [X09], payReturn: true })
    assert(res.zeroPrompts === 1, "アルティメット無償召喚で零ノ障壁の【ゼロカウンター】が提示される")
    assert(s.players.p1.field.ultimates.length === 0, "無償召喚されたアルティメットを破壊できる")
    assert(s.players.p1.deck.length === p1DeckBefore, "召喚時効果より先に破壊されるので召喚時1ドローは発揮しない（Q25726）")
    assert(s.players.p2.hand.includes(X09) && s.players.p2.reserve === 1, "1コスト支払って零ノ障壁が手札に戻る")

    // (b) 旧【ゼロカウンター】（BS44-085）はアルティメット無償召喚では候補にならない（前からの範囲を変えない）
    const sOld = newGame("p2449-x09-old-no-ult", true)
    sOld.players.p2.hand = [Z085]
    const ultInst = putOnField(sOld, "p1", T_FREE_SUMMON_ULT, 1)
    const oldCands = zeroCounterCandidates(sOld, "p2", [{ instanceId: ultInst.instanceId, ownerPid: "p1", cardType: "ultimate" }])
    assert(oldCands.length === 0, "旧【ゼロカウンター】（BS44-085）はアルティメット無償召喚の候補にならない")
    sOld.players.p2.hand = [X09]
    const newCands = zeroCounterCandidates(sOld, "p2", [{ instanceId: ultInst.instanceId, ownerPid: "p1", cardType: "ultimate" }])
    assert(newCands.length === 1, "零ノ障壁（BS54-X09）はアルティメット無償召喚の候補になる")

    // (c) ブレイヴ無償召喚でも零ノ障壁が反応する
    const sBrv = newGame("p2449-x09-zero-brave", true)
    sBrv.players.p2.hand = [X09]
    const p1Sp = putOnField(sBrv, "p1", VANILLA, 1)
    sBrv.players.p1.hand = [T_FREE_SUMMON_BRAVE]
    resolveAction(sBrv, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: { cardType: "brave" } } as never)
    for (let i = 0; i < 10 && sBrv.pendingChoice?.effectCostPay; i++) {
        const pc = sBrv.pendingChoice
        answer(sBrv, { type: "resolveChoice", option: pc.options![0]!, paySources: pc.effectCostPay!.suggestByOption?.[0] ?? [] } as GameAction)
    }
    const brvRes = driveZeroCounter(sBrv, { zero: [X09], payReturn: false })
    assert(brvRes.zeroPrompts === 1, "ブレイヴ無償召喚でも零ノ障壁が提示される")
    assert(!sBrv.players.p1.field.spirits.some((sp) => sp.instanceId === p1Sp.instanceId) || sBrv.players.p1.field.spirits.length <= 1, "ブレイヴ無償召喚時に破壊できる")

    // (d) 通常コスト支払い召喚では【ゼロカウンター】は提示されない
    const sPaid = newGame("p2449-x09-paid-no-zero", true)
    sPaid.players.p2.hand = [X09]
    sPaid.players.p1.hand = [VANILLA]
    sPaid.turnPlayer = "p1"
    sPaid.phase = "main"
    act(sPaid, "p1", { type: "summon", handIndex: 0 })
    assert(sPaid.pendingChoice === null, "コストを支払った通常召喚では【ゼロカウンター】は提示されない")

    // (e) フラッシュ：このバトルが終了したとき、アタックステップを終了する
    const sFlash = newGame("p2449-x09-flash")
    const atk1 = putOnField(sFlash, "p1", VANILLA, 1)
    putOnField(sFlash, "p1", VANILLA, 1)
    sFlash.players.p2.hand = [X09]
    startBattleFlash(sFlash, "p1", atk1)
    act(sFlash, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    act(sFlash, "p1", { type: "pass" })
    act(sFlash, "p2", { type: "pass" })
    act(sFlash, "p2", { type: "takeLife" })
    assert((sFlash.turnPlayer as PlayerId) === "p2" && sFlash.phase === "main", `フラッシュ効果でバトル終了時にアタックステップが終了し相手ターンへ移る（turn=${sFlash.turnPlayer}, phase=${sFlash.phase}）`)
}

summary()
