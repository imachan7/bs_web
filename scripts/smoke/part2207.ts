// smoke パート2207（BS49-063・072・078・RV007 と部品 WSB-6・WSB-7。Q19566・Q7845・Q7846・Q7847）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { bravesOf, instanceSymbolCount } from "../../shared/rules"
import { activatableAbilities } from "../../shared/rules/activation"
import { summonDenial } from "../../server/src/logic/summonGate"

setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const VANILLA_2 = "BS01-004" // ゴラドン（赤・コスト2・バニラ・BP2000）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const NORMAL_BRAVE = "BS10-061" // 通常ブレイヴ

const C063 = "BS49-063" // 神海獣リュウグライド
const C072 = "BS49-072" // 天空勇士ケン・フェザント
const C078 = "BS49-078" // 砂海剣士アキテフティ
const CRV007 = "BS49-RV007" // 虚海獣エメヒドラル

// テスト用カード（実在カードをベースに最小限の差分で作る）
const T_GW_BLUE = "TEST-2207-GW-BLUE"
const T_GW_GREEN = "TEST-2207-GW-GREEN"
const T_GW_RED_2SYM = "TEST-2207-GW-RED-2SYM"
const T_SAGA_SPEAR = "TEST-2207-SAGA-SPEAR" // 「槍」を含む神話ブレイヴ
const T_SAGA_SWORD = "TEST-2207-SAGA-SWORD" // 「剣」を含む神話ブレイヴ
const T_SAGA_OTHER = "TEST-2207-SAGA-OTHER" // 「槍」「剣」を含まない神話ブレイヴ
const T_NORMAL_SPEAR = "TEST-2207-NORMAL-SPEAR" // 「槍」を含む通常ブレイヴ（神話ブレイヴではない）
const T_SPIRIT_2SYM = "TEST-2207-SPIRIT-2SYM" // シンボル2つの通常スピリット
const T_UNBLOCKABLE_ALWAYS = "TEST-2207-UNBLOCKABLE-ALWAYS" // 常時「ブロックされない」スピリット
const T_UNBLOCKABLE_ON_ATTACK = "TEST-2207-UNBLOCKABLE-ON-ATTACK" // アタック時のみ「ブロックされない」スピリット（Q7845）
const T_UNBLOCKABLE_IMMUNE = "TEST-2207-UNBLOCKABLE-IMMUNE" // 効果を受けない＋破壊されない＋ブロックされない（Q7846）
const T_UNBLOCKABLE_ARMOR = "TEST-2207-UNBLOCKABLE-ARMOR" // 【重装甲：青】＋ブロックされない（Q7846）

function registerTestCards(): void {
    const baseGw = getCard(GW_APOLLO)
    const baseBrave = getCard(NORMAL_BRAVE)
    const { braveSlots: _unused, ...braveNoSlots } = baseBrave as typeof baseBrave & { braveSlots?: unknown }
    void _unused
    const baseSpirit = getCard(VANILLA)

    CARD_DB.set(T_GW_BLUE, { ...baseGw, cardId: T_GW_BLUE, name: "テスト青創界神", colors: ["blue"], symbol: ["god"], effects: [] })
    CARD_DB.set(T_GW_GREEN, { ...baseGw, cardId: T_GW_GREEN, name: "テスト緑創界神", colors: ["green"], symbol: ["god"], effects: [] })
    CARD_DB.set(T_GW_RED_2SYM, { ...baseGw, cardId: T_GW_RED_2SYM, name: "テスト赤2シンボル創界神", colors: ["red"], symbol: ["red", "red"], effects: [] })

    CARD_DB.set(T_SAGA_SPEAR, {
        ...braveNoSlots,
        cardId: T_SAGA_SPEAR,
        name: "テスト神話槍ブレイヴ",
        colors: ["blue"],
        cost: 4,
        family: ["神話"],
        braveKind: "saga",
        braveCondition: { minCost: 0 },
        nexusBraveCondition: { side: "own" },
        effects: [],
    } as CardData)
    CARD_DB.set(T_SAGA_SWORD, {
        ...braveNoSlots,
        cardId: T_SAGA_SWORD,
        name: "テスト神話剣ブレイヴ",
        colors: ["green"],
        cost: 4,
        family: ["神話"],
        braveKind: "saga",
        braveCondition: { minCost: 0 },
        nexusBraveCondition: { side: "own" },
        effects: [],
    } as CardData)
    CARD_DB.set(T_SAGA_OTHER, {
        ...braveNoSlots,
        cardId: T_SAGA_OTHER,
        name: "テスト神話盾ブレイヴ",
        colors: ["blue"],
        cost: 4,
        family: ["神話"],
        braveKind: "saga",
        braveCondition: { minCost: 0 },
        nexusBraveCondition: { side: "own" },
        effects: [],
    } as CardData)
    CARD_DB.set(T_NORMAL_SPEAR, {
        ...braveNoSlots,
        cardId: T_NORMAL_SPEAR,
        name: "テスト通常槍ブレイヴ",
        colors: ["blue"],
        cost: 4,
        family: ["神話"],
        braveKind: "normal",
        braveCondition: { minCost: 0 },
        effects: [],
    } as CardData)

    CARD_DB.set(T_SPIRIT_2SYM, { ...baseSpirit, cardId: T_SPIRIT_2SYM, name: "テスト2シンボルスピリット", symbol: ["red", "red"], effects: [] })
    CARD_DB.set(T_UNBLOCKABLE_ALWAYS, {
        ...baseSpirit,
        cardId: T_UNBLOCKABLE_ALWAYS,
        name: "テスト常時アンブロ",
        effects: [{ id: "T2207-UA-1", kind: "constraint", levels: [1], constraint: { type: "unblockableBy" } }],
    })
    CARD_DB.set(T_UNBLOCKABLE_ON_ATTACK, {
        ...baseSpirit,
        cardId: T_UNBLOCKABLE_ON_ATTACK,
        name: "テストアタック時アンブロ",
        effects: [
            {
                id: "T2207-UOA-1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "timedEffect", duration: "battle", target: "self", content: [{ type: "unblockable" }] },
            },
        ],
    })
    CARD_DB.set(T_UNBLOCKABLE_IMMUNE, {
        ...baseSpirit,
        cardId: T_UNBLOCKABLE_IMMUNE,
        name: "テスト耐性アンブロ",
        effects: [{ id: "T2207-UI-1", kind: "constraint", levels: [1], constraint: { type: "unblockableBy" } }],
    })
    CARD_DB.set(T_UNBLOCKABLE_ARMOR, {
        ...baseSpirit,
        cardId: T_UNBLOCKABLE_ARMOR,
        name: "テスト重装甲青アンブロ",
        effects: [
            { id: "T2207-UARM-1", kind: "constraint", levels: [1], constraint: { type: "unblockableBy" } },
            { id: "T2207-UARM-2", kind: "keyword", levels: [1], keyword: "heavyArmor", colors: ["blue"] },
        ],
    })
}

registerTestCards()

function makeGame(seed: string, phase: GameState["phase"] = "main", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = phase
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function placeGw(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const gw = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(gw)
    refreshLevelAsOverrides(s)
    return gw
}

function placeSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const sp = createInstance(cardId, s.turn, cores)
    if (CARD_DB.get(cardId)?.type === "ultimate") {
        s.players[pid].field.ultimates.push(sp)
    } else {
        s.players[pid].field.spirits.push(sp)
    }
    refreshLevelAsOverrides(s)
    return sp
}

function attachTestBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function openOwnDeck(s: GameState, pid: PlayerId, count: number): void {
    resolveAction(s, pid, null, {
        type: "sequence",
        actions: [
            { type: "revealOpen", from: "ownDeck", count },
            { type: "revealRest", destPid: pid, rest: "deckBottom" },
        ],
    })
}

// ============================================================
// 1. BS49-063 神海獣リュウグライド（e1: WSB-6 / e2: アタック時）
// ============================================================
{
    // 1a. 働く場面：自分のデッキが効果でオープンされ、「槍」神話ブレイヴ1枚を青創界神へ直接合体召喚。残ったカードに入らない
    const s = makeGame("063-1a")
    placeSpirit(s, "p1", C063, 1)
    const gw = placeGw(s, "p1", T_GW_BLUE, 2)
    s.players.p1.deck = [T_SAGA_SPEAR, VANILLA, VANILLA_2, VANILLA, VANILLA]
    const deckBefore = s.players.p1.deck.length
    openOwnDeck(s, "p1", 3)
    const braves = bravesOf(s.players.p1, gw)
    assert(braves.length === 1 && braves[0]!.cardId === T_SAGA_SPEAR, "063-e1: 槍神話ブレイヴが青創界神へ直接合体召喚された")
    assert(s.players.p1.deck.length === deckBefore - 1, "063-e1: 召喚したブレイヴは残りのデッキ下に入らない")
    assert(!s.players.p1.deck.includes(T_SAGA_SPEAR), "063-e1: 召喚した槍神話ブレイヴはデッキに残っていない")
}
{
    // 1b. 1枚制限と2枚並べ：場1枚なら2枚開いても1枚だけ、場2枚＋青創界神2つなら2枚とも召喚
    const s1 = makeGame("063-1b-one")
    placeSpirit(s1, "p1", C063, 1)
    const gw1 = placeGw(s1, "p1", T_GW_BLUE, 2)
    const gw2 = placeGw(s1, "p1", T_GW_BLUE, 2)
    s1.players.p1.deck = [T_SAGA_SPEAR, T_SAGA_SPEAR, VANILLA, VANILLA]
    openOwnDeck(s1, "p1", 3)
    assert(bravesOf(s1.players.p1, gw1).length + bravesOf(s1.players.p1, gw2).length === 1, "063-e1: 場に1体なら2枚開いても1枚だけ召喚")

    const s2 = makeGame("063-1b-two")
    placeSpirit(s2, "p1", C063, 1)
    placeSpirit(s2, "p1", C063, 1)
    const gwa = placeGw(s2, "p1", T_GW_BLUE, 2)
    const gwb = placeGw(s2, "p1", T_GW_BLUE, 2)
    s2.players.p1.deck = [T_SAGA_SPEAR, T_SAGA_SPEAR, VANILLA, VANILLA]
    openOwnDeck(s2, "p1", 3)
    assert(bravesOf(s2.players.p1, gwa).length === 1 && bravesOf(s2.players.p1, gwb).length === 1, "063-e1: 場に2体あればそれぞれ1枚ずつ召喚")
}
{
    // 1c. 対話選択：カード選択・合体先創界神選択・辞退（handleAction が null を返す）
    const s = makeGame("063-1c-pick", "main", true)
    placeSpirit(s, "p1", C063, 1)
    const gw1 = placeGw(s, "p1", T_GW_BLUE, 2)
    const gw2 = placeGw(s, "p1", T_GW_BLUE, 2)
    s.players.p1.deck = [VANILLA, T_SAGA_SPEAR, VANILLA_2]
    openOwnDeck(s, "p1", 3)
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", "063-e1 対話: カード選択待ちが立つ")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 }) === null, "063-e1 対話: カード選択が成立")
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.length === 2, "063-e1 対話: 合体先創界神の選択待ちが立つ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gw2.instanceId }) === null, "063-e1 対話: 2つ目の青創界神を選択")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options !== undefined && s.pendingChoice.options.length > 0) {
        assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options[0]! }) === null, "063-e1 対話: 置くコア数を選択")
    }
    assert(bravesOf(s.players.p1, gw1).length === 0 && bravesOf(s.players.p1, gw2).length === 1, "063-e1 対話: 選んだ創界神に直接合体")

    // 辞退すると召喚されない
    const sSkip = makeGame("063-1c-skip", "main", true)
    placeSpirit(sSkip, "p1", C063, 1)
    const gwSkip = placeGw(sSkip, "p1", T_GW_BLUE, 2)
    sSkip.players.p1.deck = [T_SAGA_SPEAR, VANILLA]
    openOwnDeck(sSkip, "p1", 2)
    assert(sSkip.pendingChoice?.kind === "card", "063-e1 辞退: 選択待ちが立つ")
    assert(handleAction(sSkip, "p1", { type: "resolveChoice" }) === null, "063-e1 辞退: スキップが成立")
    assert(bravesOf(sSkip.players.p1, gwSkip).length === 0, "063-e1 辞退: 召喚されない")
}
{
    // 1d. 動かない場面：色違い創界神のみ／合体枠なし／通常ブレイヴ／名称違い／相手デッキオープン
    const sColor = makeGame("063-1d-color")
    placeSpirit(sColor, "p1", C063, 1)
    const redGw = placeGw(sColor, "p1", GW_APOLLO, 2)
    sColor.players.p1.deck = [T_SAGA_SPEAR, VANILLA]
    openOwnDeck(sColor, "p1", 2)
    assert(bravesOf(sColor.players.p1, redGw).length === 0, "063-e1 否定: 赤創界神には合体召喚できない")

    // 青創界神にすでにブレイヴが合体済み（空きなし）
    const sFull = makeGame("063-1d-full")
    placeSpirit(sFull, "p1", C063, 1)
    const fullGw = placeGw(sFull, "p1", T_GW_BLUE, 2)
    attachTestBrave(sFull, "p1", fullGw, T_SAGA_OTHER)
    sFull.players.p1.deck = [T_SAGA_SPEAR, VANILLA]
    openOwnDeck(sFull, "p1", 2)
    assert(bravesOf(sFull.players.p1, fullGw).length === 1 && bravesOf(sFull.players.p1, fullGw)[0]!.cardId === T_SAGA_OTHER, "063-e1 否定: 合体空きが無い創界神には召喚できない")

    // 通常ブレイヴ（名称に槍あり）・名称に槍なし神話ブレイヴ
    const sKind = makeGame("063-1d-kind")
    placeSpirit(sKind, "p1", C063, 1)
    const gwKind = placeGw(sKind, "p1", T_GW_BLUE, 2)
    sKind.players.p1.deck = [T_NORMAL_SPEAR, T_SAGA_OTHER, VANILLA]
    openOwnDeck(sKind, "p1", 3)
    assert(bravesOf(sKind.players.p1, gwKind).length === 0, "063-e1 否定: 通常ブレイヴや槍を含まない神話ブレイヴは召喚できない")

    // 相手のデッキを自分の効果でオープンしても、自分の BS49-063 は働かない
    const sOpp = makeGame("063-1d-opp")
    placeSpirit(sOpp, "p1", C063, 1)
    const gwOpp = placeGw(sOpp, "p1", T_GW_BLUE, 2)
    sOpp.players.p2.deck = [T_SAGA_SPEAR, VANILLA]
    resolveAction(sOpp, "p1", null, {
        type: "sequence",
        actions: [
            { type: "revealOpen", from: "opponentDeck", count: 2 },
            { type: "revealRest", destPid: "p2", rest: "deckBottom" },
        ],
    })
    assert(bravesOf(sOpp.players.p1, gwOpp).length === 0, "063-e1 否定: 相手のデッキがオープンされても働かない")
}
{
    // 1e. BS49-063-e2: Lv2 アタック時に相手デッキ2枚破棄＋自身のシンボル0（Lv1では不発）
    const s = makeGame("063-1e-lv2", "attack")
    const sp = placeSpirit(s, "p1", C063, 3) // Lv2
    const deckBefore = s.players.p2.deck.length
    assert(instanceSymbolCount(sp) === 1, "063-e2: アタック前はシンボル1")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "063-e2: アタック成立")
    assert(s.players.p2.deck.length === deckBefore - 2, "063-e2: 相手デッキが2枚破棄された")
    assert(instanceSymbolCount(sp) === 0, "063-e2: バトル中シンボルが0になった")

    const sLv1 = makeGame("063-1e-lv1", "attack")
    const sp1 = placeSpirit(sLv1, "p1", C063, 1) // Lv1
    const deckBefore1 = sLv1.players.p2.deck.length
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: sp1.instanceId }) === null, "063-e2 Lv1: アタック成立")
    assert(sLv1.players.p2.deck.length === deckBefore1 && instanceSymbolCount(sp1) === 1, "063-e2 Lv1: Lv1では発揮しない")
}

// ============================================================
// 2. BS49-072 天空勇士ケン・フェザント（e1: Q19566 / e2: WSB-6 / e3・e4: アタック・ブロック時）
// ============================================================
{
    // 2a. BS49-072-e1（Q19566）：ライフ1でもデッキオープンからの召喚は召喚条件を無視できるが、手元・手札からは無視できない
    const sRev = makeGame("072-2a-rev")
    sRev.players.p1.life = 1
    sRev.players.p1.deck = [C072, VANILLA]
    resolveAction(sRev, "p1", null, {
        type: "sequence",
        actions: [
            { type: "revealOpen", from: "ownDeck", count: 1 },
            { type: "revealApplyOne", cardId: C072, srcPid: "p1", fromRevealed: true, dest: "summon" },
        ],
    })
    assert(sRev.players.p1.field.ultimates.some((u) => u.cardId === C072), "072-e1: ライフ1でもデッキオープンから召喚条件無視で召喚できた")

    // Q19566：手元・手札からはライフ1で召喚条件を無視できない
    const sTeg = makeGame("072-2a-q19566")
    sTeg.players.p1.life = 1
    sTeg.players.p1.tegamoto.push(C072)
    assert(summonDenial(sTeg, { pid: "p1", cardId: C072, from: "tegamoto", cause: "normal" }) !== null, "072-e1 Q19566: 手元からはライフ1で召喚条件を無視できない")
    sTeg.players.p1.hand.push(C072)
    assert(summonDenial(sTeg, { pid: "p1", cardId: C072, from: "hand", cause: "normal" }) !== null, "072-e1 Q19566: 手札からもライフ1で召喚条件を無視できない")
}
{
    // 2b. BS49-072-e2：Lv3・Lv4 で「剣」神話ブレイヴ1枚を緑創界神へ直接合体召喚（槍は不可）
    const s = makeGame("072-2b")
    placeSpirit(s, "p1", C072, 1) // Lv3
    const greenGw = placeGw(s, "p1", T_GW_GREEN, 2)
    s.players.p1.deck = [T_SAGA_SPEAR, T_SAGA_SWORD, VANILLA]
    openOwnDeck(s, "p1", 3)
    const braves = bravesOf(s.players.p1, greenGw)
    assert(braves.length === 1 && braves[0]!.cardId === T_SAGA_SWORD, "072-e2: 剣神話ブレイヴが緑創界神へ直接合体召喚された")
}
{
    // 2c. BS49-072-e3・e4：Lv4 アタック時・ブロック時で相手のトラッシュ/手元から合計3枚を除外
    const sAtk = makeGame("072-2c-atk", "attack")
    const u = placeSpirit(sAtk, "p1", C072, 3) // Lv4
    sAtk.players.p2.trashCards = [VANILLA, VANILLA_2]
    sAtk.players.p2.tegamoto = [VANILLA, VANILLA_2]
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: u.instanceId }) === null, "072-e3: アタック成立")
    assert(sAtk.players.p2.excludedCards.length === 3, "072-e3: アタック時に相手トラッシュ/手元から合計3枚除外")

    const sBlk = makeGame("072-2c-blk", "attack")
    sBlk.turnPlayer = "p2"
    const oppAtk = placeSpirit(sBlk, "p2", VANILLA, 1)
    const uBlk = placeSpirit(sBlk, "p1", C072, 3) // Lv4
    sBlk.players.p2.trashCards = [VANILLA]
    sBlk.players.p2.tegamoto = [VANILLA_2, VANILLA]
    assert(handleAction(sBlk, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "072-e4: 相手アタック成立")
    assert(handleAction(sBlk, "p1", { type: "pass" }) === null, "072-e4: p1フラッシュパス")
    assert(handleAction(sBlk, "p2", { type: "pass" }) === null, "072-e4: p2フラッシュパス")
    assert(handleAction(sBlk, "p1", { type: "block", instanceId: uBlk.instanceId }) === null, "072-e4: ブロック成立")
    assert(sBlk.players.p2.excludedCards.length === 3, "072-e4: ブロック時に相手トラッシュ/手元から合計3枚除外")
}

// ============================================================
// 3. BS49-078 砂海剣士アキテフティ（WSB-7：e1 転神アタック召喚 / e2 転神ブロック回復 / e3 相手破壊時残存）
// ============================================================
{
    // 3a. BS49-078-e1 働く場面：【転神】している相手創界神のアタック時、召喚条件を無視しコストを支払って手札から召喚
    const s = makeGame("078-3a", "attack")
    s.turnPlayer = "p2"
    const oppGw = placeGw(s, "p2", T_GW_BLUE, 3)
    oppGw.tenshin = { bp: 5000, until: "turn" }
    s.players.p1.hand = [C078]
    s.players.p1.reserve = 6 // コスト4＋維持1＝5で足りる（獣頭アルティメットは場に0体）
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw.instanceId }) === null, "078-e1: 転神創界神のアタック成立")
    const summoned = s.players.p1.field.ultimates.find((u) => u.cardId === C078)
    assert(summoned !== undefined, "078-e1: 召喚条件を無視して手札から召喚された")
    assert(s.players.p1.reserve === reserveBefore - 5, "078-e1: コスト4を支払って（維持1込みで5個）召喚した")

    // 対話版でも確認（confirm 待ち → 承認で召喚成立）
    const sInt = makeGame("078-3a-int", "attack", true)
    sInt.turnPlayer = "p2"
    const oppGwInt = placeGw(sInt, "p2", T_GW_BLUE, 3)
    oppGwInt.tenshin = { bp: 5000, until: "turn" }
    sInt.players.p1.hand = [C078]
    sInt.players.p1.reserve = 6
    assert(handleAction(sInt, "p2", { type: "attack", instanceId: oppGwInt.instanceId }) === null, "078-e1 対話: アタック成立")
    assert(sInt.pendingChoice?.kind === "option" && sInt.pendingChoice.sourceCardId === C078, "078-e1 対話: 召喚確認待ちが立つ")
    assert(handleAction(sInt, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "078-e1 対話: 召喚承認が成立")
    for (let step = 0; step < 5 && sInt.pendingChoice !== null; step++) {
        const pc = sInt.pendingChoice
        if (pc.kind === "option" && pc.options !== undefined && pc.options.length > 0) {
            const err = handleAction(sInt, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
            assert(err === null, `078-e1 対話: 後続option選択成立 (${err ?? "ok"} / ${pc.prompt})`)
        } else {
            assert(false, `078-e1 対話: 想定外の選択待ち ${pc.kind} (${pc.prompt})`)
            break
        }
    }
    assert(sInt.players.p1.field.ultimates.some((u) => u.cardId === C078), "078-e1 対話: 場に出た")

    // 動かない場面1：コストが払えない（リザーブ3ではコスト4＋維持1を払えない）
    const sPoor = makeGame("078-3a-poor", "attack")
    sPoor.turnPlayer = "p2"
    const oppGwPoor = placeGw(sPoor, "p2", T_GW_BLUE, 3)
    oppGwPoor.tenshin = { bp: 5000, until: "turn" }
    sPoor.players.p1.hand = [C078]
    sPoor.players.p1.reserve = 3
    assert(handleAction(sPoor, "p2", { type: "attack", instanceId: oppGwPoor.instanceId }) === null, "078-e1 コスト不足: アタック成立")
    assert(!sPoor.players.p1.field.ultimates.some((u) => u.cardId === C078), "078-e1 コスト不足: コストを払えないので召喚できない")

    // 動かない場面2：相手の通常スピリットのアタックでは出せない
    const sSp = makeGame("078-3a-sp", "attack")
    sSp.turnPlayer = "p2"
    const oppSp = placeSpirit(sSp, "p2", VANILLA, 1)
    sSp.players.p1.hand = [C078]
    sSp.players.p1.reserve = 6
    assert(handleAction(sSp, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "078-e1 通常スピリット: アタック成立")
    assert(!sSp.players.p1.field.ultimates.some((u) => u.cardId === C078), "078-e1 通常スピリット: 通常スピリットのアタックでは召喚できない")

    // 通常召喚時は召喚条件（獣頭アルティメット1体以上）が必要
    const sNorm = makeGame("078-3a-cond", "main")
    sNorm.players.p1.hand = [C078]
    assert(summonDenial(sNorm, { pid: "p1", cardId: C078, from: "hand", cause: "normal" }) !== null, "078 召喚条件: 獣頭アルティメット無しでは通常召喚できない")
}
{
    // 3b. BS49-078-e2：【転神】創界神をブロックしたときターン1回（個体ごと）回復。通常スピリットブロックでは回復せず回数も消費しない
    const s = makeGame("078-3b", "attack")
    s.turnPlayer = "p2"
    const oppSp = placeSpirit(s, "p2", VANILLA, 1) // BP1000
    const oppGw1 = placeGw(s, "p2", T_GW_BLUE, 3)
    oppGw1.tenshin = { bp: 4000, until: "turn" }
    const oppGw2 = placeGw(s, "p2", T_GW_BLUE, 3)
    oppGw2.tenshin = { bp: 4000, until: "turn" }
    const u1 = placeSpirit(s, "p1", C078, 1) // Lv3 BP5000
    const u2 = placeSpirit(s, "p1", C078, 1) // 2体目（個体ごと確認用）

    // まず通常スピリットを u1 でブロック → 回復しないがターン1回を消費しない
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "078-e2: 通常スピリットアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "078-e2: pass1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "078-e2: pass2")
    assert(handleAction(s, "p1", { type: "block", instanceId: u1.instanceId }) === null, "078-e2: 通常スピリットをブロック")
    assert(u1.isRested === true, "078-e2 否定: 通常スピリットをブロックしても回復しない")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "078-e2: pass3")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "078-e2: pass4")
    u1.isRested = false

    // 次に転神創界神1を u1 でブロック → 回復する！
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw1.instanceId }) === null, "078-e2: 転神1アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "078-e2: pass5")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "078-e2: pass6")
    assert(handleAction(s, "p1", { type: "block", instanceId: u1.instanceId }) === null, "078-e2: 転神1をブロック")
    assert(u1.isRested === false, "078-e2: 転神創界神をブロックして回復した（先の通常ブロックで回数消費していない）")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "078-e2: pass7")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "078-e2: pass8")

    // 同じターンにもう一度 u1 で転神創界神2をブロック → 2回目なので回復しない
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw2.instanceId }) === null, "078-e2: 転神2アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "078-e2: pass9")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "078-e2: pass10")
    assert(handleAction(s, "p1", { type: "block", instanceId: u1.instanceId }) === null, "078-e2: 2回目ブロック")
    assert(u1.isRested, "078-e2 ターン1回: 同じ個体の2回目ブロックでは回復しない")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "078-e2: pass11")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "078-e2: pass12")

    // 別個体 u2 が転神創界神をブロック → 個体ごとなので回復する
    oppGw2.isRested = false
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw2.instanceId }) === null, "078-e2: 転神2再アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "078-e2: pass13")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "078-e2: pass14")
    assert(handleAction(s, "p1", { type: "block", instanceId: u2.instanceId }) === null, "078-e2: 別個体u2がブロック")
    assert(u2.isRested === false, "078-e2 個体ごと: 別個体なら同ターンでも回復できる")
}
{
    // 3c. BS49-078-e3：Lv4・Lv5 相手による破壊時、ターンに1回（個体ごと）同じ状態で残る
    const s = makeGame("078-3c")
    const u1 = placeSpirit(s, "p1", C078, 2) // Lv4
    u1.isRested = true
    const u2 = placeSpirit(s, "p1", C078, 2) // Lv4（2体目）
    const uLv3 = placeSpirit(s, "p1", C078, 1) // Lv3（発揮しない）

    // 1回目：相手効果で u1 破壊 → 疲労のまま残る
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"], instanceIds: [u1.instanceId] } })
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === u1.instanceId && u.isRested === true), "078-e3: 1回目は疲労のままフィールドに残る")

    // 2回目：同じターンに再度 u1 を破壊 → 破壊される
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"], instanceIds: [u1.instanceId] } })
    assert(!s.players.p1.field.ultimates.some((u) => u.instanceId === u1.instanceId), "078-e3: 2回目は破壊される")

    // 別個体 u2 はまだ残れる
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"], instanceIds: [u2.instanceId] } })
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === u2.instanceId), "078-e3: 別個体は同ターンでも残れる")

    // Lv3 は残れない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"], instanceIds: [uLv3.instanceId] } })
    assert(!s.players.p1.field.ultimates.some((u) => u.instanceId === uLv3.instanceId), "078-e3 Lv3: Lv3では残らない")
}

// ============================================================
// 4. BS49-RV007 虚海獣エメヒドラル（WSB-7：e1 ライフ制限 / e2 フラッシュ破壊 Q7845・Q7846・Q7847）
// ============================================================
{
    // 4a. BS49-RV007-e1：赤シンボルがある間、お互いのライフは転神創界神1つにつきターン1まで。通常スピリットや赤シンボル無しは制限しない
    const s = makeGame("rv007-4a", "attack")
    s.turnPlayer = "p2"
    placeSpirit(s, "p1", CRV007, 1)
    const redSym = placeSpirit(s, "p1", VANILLA, 1) // 自分の赤シンボル
    const oppGw1 = placeGw(s, "p2", T_GW_RED_2SYM, 3)
    oppGw1.tenshin = { bp: 5000, until: "turn" }
    const oppGw2 = placeGw(s, "p2", T_GW_RED_2SYM, 3)
    oppGw2.tenshin = { bp: 5000, until: "turn" }
    const oppSp2 = placeSpirit(s, "p2", T_SPIRIT_2SYM, 1)

    // 2シンボル転神創界神1のアタックを通す → ライフは1しか減らない
    const life0 = s.players.p1.life
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw1.instanceId }) === null, "RV007-e1: 転神1アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "RV007-e1: pass1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "RV007-e1: pass2")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "RV007-e1: takeLife1")
    assert(s.players.p1.life === life0 - 1, `RV007-e1: 2シンボル転神でもライフは1しか減らない（実測 ${life0 - s.players.p1.life}）`)

    // 同じ転神創界神1が同ターンにもう一度アタック → 0しか減らない
    oppGw1.isRested = false
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw1.instanceId }) === null, "RV007-e1: 転神1再アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "RV007-e1: pass3")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "RV007-e1: pass4")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "RV007-e1: takeLife2")
    assert(s.players.p1.life === life0 - 1, "RV007-e1: 同じ転神創界神の2回目アタックではライフが減らない")

    // 別の転神創界神2なら1減らせる
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw2.instanceId }) === null, "RV007-e1: 転神2アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "RV007-e1: pass5")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "RV007-e1: pass6")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "RV007-e1: takeLife3")
    assert(s.players.p1.life === life0 - 2, "RV007-e1: 別の転神創界神からは1減る")

    // 2シンボル通常スピリットは制限されない（2減る）
    s.players.p1.life = 5
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppSp2.instanceId }) === null, "RV007-e1: 通常2シンボルアタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "RV007-e1: pass7")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "RV007-e1: pass8")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "RV007-e1: takeLife4")
    assert(s.players.p1.life === 3, "RV007-e1 否定: 通常スピリットのアタックは制限されない（2減る）")

    // 赤シンボルが無くなると制限が消える（2減る）
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== redSym.instanceId)
    const oppGw3 = placeGw(s, "p2", T_GW_RED_2SYM, 3)
    oppGw3.tenshin = { bp: 5000, until: "turn" }
    s.players.p1.life = 5
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw3.instanceId }) === null, "RV007-e1 赤無し: 転神アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "RV007-e1: pass9")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "RV007-e1: pass10")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "RV007-e1: takeLife5")
    assert(s.players.p1.life === 3, "RV007-e1 否定: 自分の赤シンボルが無ければ制限されない（2減る）")

    // お互いのライフに働く：p1 自身の転神創界神が p2 へアタックしても1しか減らない
    const sSym = makeGame("rv007-4a-sym", "attack")
    sSym.turnPlayer = "p1"
    placeSpirit(sSym, "p1", CRV007, 1)
    placeSpirit(sSym, "p1", VANILLA, 1) // 赤シンボル
    const ownGw = placeGw(sSym, "p1", T_GW_RED_2SYM, 3)
    ownGw.tenshin = { bp: 5000, until: "turn" }
    const p2Life0 = sSym.players.p2.life
    assert(handleAction(sSym, "p1", { type: "attack", instanceId: ownGw.instanceId }) === null, "RV007-e1 お互い: 自分転神アタック")
    assert(handleAction(sSym, "p2", { type: "pass" }) === null, "RV007-e1 お互い: pass1")
    assert(handleAction(sSym, "p1", { type: "pass" }) === null, "RV007-e1 お互い: pass2")
    assert(handleAction(sSym, "p2", { type: "takeLife" }) === null, "RV007-e1 お互い: takeLife")
    assert(sSym.players.p2.life === p2Life0 - 1, "RV007-e1 お互い: 相手のライフも1しか減らない")
}
{
    // 4b. BS49-RV007-e2：相手アタックステップのフラッシュでコア1個をトラッシュに置いて「ブロックされない」持ちを破壊
    // Q7845・Q7846・Q7847 をすべて検証
    const setupFlash = (seed: string) => {
        const s = makeGame(seed, "attack")
        s.turnPlayer = "p2"
        const rv = placeSpirit(s, "p1", CRV007, 2) // Lv2
        const costSp = placeSpirit(s, "p1", VANILLA, 2)
        const attacker = placeSpirit(s, "p2", VANILLA_2, 1)
        return { s, rv, costSp, attacker }
    }

    // 働く場面：常時アンブロを破壊し、コア1個がトラッシュへ移る
    {
        const { s, rv, attacker } = setupFlash("rv007-4b-ok")
        const target = placeSpirit(s, "p2", T_UNBLOCKABLE_ALWAYS, 1)
        assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "RV007-e2: アタック成立")
        const trashBefore = s.players.p1.trashCores
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: rv.instanceId, effectId: "BS49-RV007-e2" }) === null, "RV007-e2: フラッシュ起動成立")
        assert(s.players.p1.trashCores === trashBefore + 1, "RV007-e2: コア1個がトラッシュに置かれた")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === target.instanceId), "RV007-e2: 常時アンブロを破壊した")
    }

    // Q7845：アタック時のみ「ブロックされない」効果を持つ相手スピリットがアタックしていないときは破壊できない
    {
        const { s, rv, attacker } = setupFlash("rv007-4b-q7845")
        const nonAttacking = placeSpirit(s, "p2", T_UNBLOCKABLE_ON_ATTACK, 1)
        assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "RV007-e2 Q7845: 別スピリットでアタック")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: rv.instanceId, effectId: "BS49-RV007-e2" }) !== null, "RV007-e2 Q7845: 対象不在のため起動できない")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === nonAttacking.instanceId), "RV007-e2 Q7845: アタックしていないアタック時アンブロは破壊できない")
    }

    // Q7846：一般の「効果を受けない」「破壊されない」は貫通して破壊できるが、【重装甲：青】は防げる
    {
        const { s, rv, attacker } = setupFlash("rv007-4b-q7846-pierce")
        const immuneSp = placeSpirit(s, "p2", T_UNBLOCKABLE_IMMUNE, 1)
        resolveAction(s, "p2", immuneSp, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "immune" }] })
        assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "RV007-e2 Q7846貫通: アタック")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: rv.instanceId, effectId: "BS49-RV007-e2" }) === null, "RV007-e2 Q7846貫通: 起動")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === immuneSp.instanceId), "RV007-e2 Q7846: 効果を受けない/破壊されないを貫通して破壊した")

        const { s: sArm, rv: rvArm, attacker: atkArm } = setupFlash("rv007-4b-q7846-armor")
        const armorSp = placeSpirit(sArm, "p2", T_UNBLOCKABLE_ARMOR, 1)
        assert(handleAction(sArm, "p2", { type: "attack", instanceId: atkArm.instanceId }) === null, "RV007-e2 Q7846重装甲: アタック")
        assert(handleAction(sArm, "p1", { type: "activateAbility", instanceId: rvArm.instanceId, effectId: "BS49-RV007-e2" }) !== null, "RV007-e2 Q7846重装甲: 重装甲持ちのみで対象不在のため起動できない")
        assert(sArm.players.p2.field.spirits.some((sp) => sp.instanceId === armorSp.instanceId), "RV007-e2 Q7846: 【重装甲：青】では防げる")
    }

    // Q7847：【転神】した創界神ネクサスは「ブロックされない」を持っていても破壊できない
    {
        const { s, rv } = setupFlash("rv007-4b-q7847")
        const oppGw = placeGw(s, "p2", T_GW_BLUE, 3)
        oppGw.tenshin = { bp: 5000, until: "turn" }
        resolveAction(s, "p2", oppGw, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "unblockable" }] })
        assert(handleAction(s, "p2", { type: "attack", instanceId: oppGw.instanceId }) === null, "RV007-e2 Q7847: 転神創界神アタック")
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: rv.instanceId, effectId: "BS49-RV007-e2" }) !== null, "RV007-e2 Q7847: 対象不在のため起動できない")
        assert(s.players.p2.field.grandwalkers.some((gw) => gw.instanceId === oppGw.instanceId), "RV007-e2 Q7847: 転神した創界神ネクサスは破壊できない")
    }

    // 動かない場面：自分のアタックステップでは起動できない
    {
        const sOwn = makeGame("rv007-4b-own", "attack")
        sOwn.turnPlayer = "p1"
        const rvOwn = placeSpirit(sOwn, "p1", CRV007, 2)
        placeSpirit(sOwn, "p2", T_UNBLOCKABLE_ALWAYS, 1)
        assert(handleAction(sOwn, "p1", { type: "attack", instanceId: rvOwn.instanceId }) === null, "RV007-e2 自ターン: アタック")
        const acts = activatableAbilities(sOwn, "p1", rvOwn)
        assert(!acts.some((a) => a.effectId === "BS49-RV007-e2"), "RV007-e2 否定: 自分のアタックステップでは起動できない")
    }
}

console.log("すべてのチェックに合格しました 🎉（part2207）")
