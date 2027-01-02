// smoke パート2481（CB13 u08 4枚：CB13-078, CB13-079, CB13-X01, CB13-X03）
import {
    act,
    assert,
    createGame,
    putOnField,
    resolveAction,
} from "./helpers"
import { CARD_DB, getCard } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import {
    cardNameContains,
    countSymbols,
    instanceSymbolCount,
    trashCardNameMatches,
} from "../../shared/rules"
import { effectStoppedFor } from "../../shared/rules/effectStop"
import { matchesPick } from "../../shared/rules/cardPick"
import { attackStepEndBlockedByEffect } from "../../shared/rules/attackStepGate"
import { findMagicNegateSource } from "../../server/src/logic/magic/negate"
import { resistanceAgainst } from "../../server/src/logic/EffectModules"
import type { CardData, GameState, PlayerId } from "../../server/src/type"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RED_COST2 = "BS01-004" // ライト・ブレイドラ（赤・コスト2・BP2000）
const RED_COST5 = "BS01-016" // 鎧竜ディノ・グランド（赤・コスト5・BP5000）
const RED_COST8 = "BS01-025" // 龍皇ジークフリード等代替用（下で仮カードも用意）
const FLASH_END_STEP = "BS01-144" // サイレントウォール（フラッシュ：アタックステップ終了）
const MAGIC_COST3 = "BS01-118" // ダブルドロー（コスト4）ではなく低コストマジック
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

const TEMP_CARD_IDS: string[] = []
function reg(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        TEMP_CARD_IDS.push(card.cardId)
    }
    return card.cardId
}

// ---- テスト用仮カード ----
const T_GW = reg({
    cardId: "T2481-GW",
    name: "仮創界神",
    type: "nexus",
    nexusKind: "grandwalker",
    oracle: { targets: [], limit: null },
    coreLimit: 0,
    colors: ["blue"],
    cost: 2,
    reduction: [],
    family: ["創界神"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["blue"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    effects: [],
})

const T_CB_COST3 = reg({
    cardId: "T2481-CB-COST3",
    name: "仮CBコスト3",
    type: "spirit",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["MS", "CB"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2481-CB-COST3-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

const T_CB_COST6 = reg({
    cardId: "T2481-CB-COST6",
    name: "仮CBコスト6",
    type: "spirit",
    colors: ["blue"],
    cost: 6,
    reduction: [],
    family: ["MS", "CB"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_GM_BRAVE3 = reg({
    cardId: "T2481-GM-BRAVE3",
    name: "仮マイスターブレイヴ3",
    type: "brave",
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["パイロット", "ガンダムマイスター"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "R",
    limited: false,
    braveCondition: { minCost: 3 },
    effect: "",
    effects: [
        {
            id: "T2481-GM-BRAVE3-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
        {
            id: "T2481-GM-BRAVE3-e2",
            kind: "triggered",
            trigger: "onAttack",
            levels: null,
            whileCombined: true,
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

const T_CB_NEXUS2 = reg({
    cardId: "T2481-CB-NEXUS2",
    name: "仮CBネクサス2",
    type: "nexus",
    nexusKind: "normal",
    colors: ["blue"],
    cost: 2,
    reduction: [],
    family: ["CB"],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_BRAVE_COST4 = reg({
    cardId: "T2481-BRAVE4",
    name: "仮ブレイヴ4",
    type: "brave",
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["パイロット"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    braveCondition: { minCost: 1 },
    effect: "",
    effects: [],
})

const T_FULL_FRONTAL = reg({
    cardId: "T2481-FF",
    name: "フル・フロンタル",
    type: "brave",
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["パイロット", "袖付き"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    braveCondition: { minCost: 5 },
    effect: "",
    effects: [],
})

const T_SODETSUKI = reg({
    cardId: "T2481-SODE",
    name: "仮袖付きスピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["MS", "袖付き"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_ZAFT = reg({
    cardId: "T2481-ZAFT",
    name: "仮ザフトカード",
    type: "spirit",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["MS", "ザフト"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const T_OPP_COST8 = reg({
    cardId: "T2481-OPP8",
    name: "仮相手コスト8",
    type: "spirit",
    colors: ["red"],
    cost: 8,
    reduction: [],
    family: ["古竜"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
})

const T_MAGIC_COST4 = reg({
    cardId: "T2481-MAG4",
    name: "仮マジックコスト4",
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
    effects: [
        {
            id: "T2481-MAG4-e1",
            kind: "magic",
            timing: "flash",
            action: { type: "draw", count: 1 },
        },
    ],
})

const T_MAGIC_COST6_REDUCED = reg({
    cardId: "T2481-MAG6-RED",
    name: "仮コスト軽減マジック6",
    type: "magic",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2481-MAG6-RED-e1",
            kind: "selfSummonCost",
            levels: null,
            mode: "setCost",
            setTo: 4,
        },
        {
            id: "T2481-MAG6-RED-e2",
            kind: "magic",
            timing: "flash",
            action: { type: "draw", count: 1 },
        },
    ],
})

const T_ACCEL_COST7 = reg({
    cardId: "T2481-ACC7",
    name: "仮アクセルコスト7",
    type: "spirit",
    colors: ["red"],
    cost: 7,
    reduction: [],
    family: ["古竜"],
    levels: [{ level: 1, cores: 1, bp: 7000 }],
    symbol: ["red"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
})

function setupMain(turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("p2481", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function drainChoices(s: GameState, prefer: "yes" | "no" = "yes"): void {
    for (let guard = 0; guard < 20 && s.pendingChoice !== null; guard++) {
        const pc = s.pendingChoice
        if (pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: [...pc.orderPick.keys] })
        } else if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            if (prefer === "no" && pc.optional) {
                act(s, pc.pid, { type: "resolveChoice" })
            } else {
                const chosen = prefer === "no" ? (pc.options[pc.options.length - 1] ?? pc.options[0]!) : pc.options[0]!
                act(s, pc.pid, { type: "resolveChoice", option: chosen })
            }
        } else if (pc.kind === "target" && pc.candidates && pc.candidates.length > 0) {
            if (prefer === "no" && pc.optional) act(s, pc.pid, { type: "resolveChoice" })
            else act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
            if (prefer === "no" && pc.optional) act(s, pc.pid, { type: "resolveChoice" })
            else act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
}

function advanceToAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    s.turnPlayer = attackerPid
    s.priorityPlayer = attackerPid
    s.phase = "attack"
    act(s, attackerPid, { type: "attack", instanceId: attackerId })
}

// =====================================================================
// 1. CB13-078 滅びの道
// =====================================================================
{
    // e1: 自分の効果でデッキからオープンされたとき自分のフィールドに置ける（相手効果では置けない）
    const s = setupMain("p1")
    s.interactiveTargets = true
    s.players.p1.deck = ["CB13-078", RED_VANILLA, RED_VANILLA]
    resolveAction(s, "p1", null, { type: "revealOpen", count: 2 })
    assert(s.pendingChoice !== null, "CB13-078-e1: 自分のオープンでフィールド配置の確認が出ること")
    drainChoices(s, "yes")
    assert(
        s.players.p1.field.magics.some((m) => m.cardId === "CB13-078"),
        "CB13-078-e1: 自分の効果のオープンでフィールドに置かれること",
    )

    // 相手の効果によるオープンでは置けない
    const sOpp = setupMain("p2")
    sOpp.players.p1.deck = ["CB13-078", RED_VANILLA]
    resolveAction(sOpp, "p2", null, { type: "revealOpen", from: "opponentDeck", count: 1 })
    assert(
        !sOpp.players.p1.field.magics.some((m) => m.cardId === "CB13-078"),
        "CB13-078-e1: 相手の効果のオープンではフィールドに置かれないこと",
    )

    // e4: フラッシュ：ブレイヴのコスト無視でコスト3以下4体破壊 → その後フィールドに置く（0体でも置ける）
    const s2 = setupMain("p1")
    s2.players.p1.hand = ["CB13-078"]
    s2.players.p1.reserve = 10
    const sp1 = putOnField(s2, "p2", RED_VANILLA, 1) // コスト1
    const sp2 = putOnField(s2, "p2", RED_COST2, 1) // コスト2
    const sp3 = putOnField(s2, "p2", T_CB_COST3, 1) // コスト3＋ブレイヴコスト4＝合体コスト7、本体コスト3
    const br3 = putOnField(s2, "p2", T_BRAVE_COST4, 1)
    s2.turnPlayer = "p2"; s2.priorityPlayer = "p2"
    assert(act(s2, "p2", { type: "combineBrave", braveInstanceId: br3.instanceId, hostInstanceId: sp3.instanceId }) === null, "br3 合体")
    s2.turnPlayer = "p1"; s2.priorityPlayer = "p1"
    const sp4 = putOnField(s2, "p2", RED_COST5, 1) // コスト5（破壊対象外）
    refreshLevelAsOverrides(s2)

    const p1Atk = putOnField(s2, "p1", RED_COST5, 1)
    advanceToAttackFlash(s2, "p1", p1Atk.instanceId)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    drainChoices(s2, "yes")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === sp1.instanceId), "CB13-078-e4: コスト1破壊")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === sp2.instanceId), "CB13-078-e4: コスト2破壊")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === sp3.instanceId), "CB13-078-e4: ブレイヴ合体でも本体コスト3なら破壊")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === sp4.instanceId), "CB13-078-e4: 本体コスト5は破壊されない")
    assert(s2.players.p1.field.magics.some((m) => m.cardId === "CB13-078"), "CB13-078-e4: その後フィールドに置かれる")

    // e2 & e3: フィールドにある間、お互いの創界神シンボル0 & 本来コスト2/3のCB/ガンダムマイスターの効果停止＋シンボル0
    const s3 = setupMain("p1")
    const gw1 = putOnField(s3, "p1", T_GW, 0)
    const gw2 = putOnField(s3, "p2", T_GW, 0)
    const cb3 = putOnField(s3, "p2", T_CB_COST3, 1)
    const cb6 = putOnField(s3, "p2", T_CB_COST6, 1)
    const cbNx2 = putOnField(s3, "p2", T_CB_NEXUS2, 0)
    const gmBr = putOnField(s3, "p2", T_GM_BRAVE3, 1)
    s3.turnPlayer = "p2"; s3.priorityPlayer = "p2"
    assert(act(s3, "p2", { type: "combineBrave", braveInstanceId: gmBr.instanceId, hostInstanceId: cb6.instanceId }) === null, "gmBr 合体")
    s3.turnPlayer = "p1"; s3.priorityPlayer = "p1"
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(gw1) === 1 && instanceSymbolCount(gw2) === 1, "CB13-078配置前: 創界神シンボル1")
    assert(instanceSymbolCount(cb3) === 1 && instanceSymbolCount(cbNx2) === 1, "CB13-078配置前: CBスピリット・ネクサスシンボル1")
    assert(instanceSymbolCount(cb6) === 2, "CB13-078配置前: コスト6CB＋ブレイヴ＝シンボル2")

    // CB13-078 をフィールドに置く（オープン配置で正規の CardInstance を配置）
    s3.players.p1.deck = ["CB13-078", RED_VANILLA]
    resolveAction(s3, "p1", null, { type: "revealOpen", count: 1 })
    drainChoices(s3, "yes")
    refreshLevelAsOverrides(s3)

    // e2: お互いの創界神シンボル0
    assert(instanceSymbolCount(gw1) === 0 && instanceSymbolCount(gw2) === 0, "CB13-078-e2: お互いの創界神シンボルが0")
    // e3: 本来コスト2/3のCBスピリット・ネクサス・ガンダムマイスターブレイヴのシンボル0 & 効果停止
    assert(instanceSymbolCount(cb3) === 0, "CB13-078-e3: コスト3 CBスピリットのシンボルが0")
    assert(instanceSymbolCount(cbNx2) === 0, "CB13-078-e3: コスト2 CBネクサスのシンボルが0")
    assert(instanceSymbolCount(cb6) === 1, "CB13-078-e3: コスト6 CBは残るが合体中のコスト3 GMブレイヴのシンボルは0になり計1")
    assert(
        effectStoppedFor(s3, "p2", getCard(T_CB_COST3), cb3),
        "CB13-078-e3: コスト3 CBスピリットの効果は停止",
    )
    assert(
        effectStoppedFor(s3, "p2", getCard(T_GM_BRAVE3), gmBr, false),
        "CB13-078-e3 (Q26318): コスト3 GMブレイヴ自身の効果は合体していても停止",
    )
    assert(
        !effectStoppedFor(s3, "p2", getCard(T_GM_BRAVE3), gmBr, true),
        "CB13-078-e3 (Q26320): 【合体中】効果はブレイヴ自身判定では止めずホスト（コスト6 CB）で判定されるため発揮可能",
    )
    assert(
        !effectStoppedFor(s3, "p2", getCard(T_CB_COST6), cb6),
        "CB13-078-e3: 本来コスト6 CBスピリットの効果は止まらない",
    )
    assert(
        !effectStoppedFor(s3, "p2", getCard(T_CB_COST3), undefined),
        "CB13-078-e3 (Q26317): 手札など場外のカード効果は止まらない",
    )
    console.log("  CB13-078 OK")
}

// =====================================================================
// 2. CB13-079 俺たちがガンダムだ
// =====================================================================
{
    // e1: 自分のエンドステップにトラッシュから手札に戻せる（同名ターン1回：Q26321）
    const s = setupMain("p1")
    s.players.p1.trashCards = ["CB13-079", "CB13-079"]
    s.phase = "attack"
    act(s, "p1", { type: "endTurn" }) // attack → end
    for (let guard = 0; guard < 10 && s.pendingChoice !== null; guard++) {
        drainChoices(s, "yes")
    }
    assert(
        s.players.p1.hand.filter((id) => id === "CB13-079").length === 1,
        "CB13-079-e1 (Q26321): トラッシュに2枚あってもエンドステップに戻せるのは1枚だけ",
    )
    assert(
        s.players.p1.trashCards.filter((id) => id === "CB13-079").length === 1,
        "CB13-079-e1 (Q26321): 2枚目はトラッシュに残る",
    )

    // e2 + e3: CB/ガンダムマイスターの場スピリット＆トラッシュカードが「ガンダム」扱い＋「ガンダム」アタック時アタックステップ終了封じ
    const s2 = setupMain("p1")
    s2.players.p1.hand = ["CB13-079"]
    s2.players.p1.trashCards = [T_CB_COST3, T_GM_BRAVE3, RED_VANILLA]
    const cbSp = putOnField(s2, "p1", T_CB_COST3, 1) // カード名に「ガンダム」を含まない CB スピリット
    const nonCbSp = putOnField(s2, "p1", RED_COST5, 1) // 非CB・非ガンダム
    s2.players.p2.hand = [FLASH_END_STEP]

    assert(!cardNameContains(cbSp, "ガンダム"), "CB13-079使用前: 仮CBコスト3はガンダムを含まない")
    assert(!trashCardNameMatches(T_CB_COST3, "ガンダム", s2, false, "p1"), "CB13-079使用前: トラッシュの仮CBもガンダムを含まない")

    advanceToAttackFlash(s2, "p1", cbSp.instanceId)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0 })

    assert(cardNameContains(cbSp, "ガンダム"), "CB13-079-e2: CBスピリットがカード名に「ガンダム」を含む扱いになる")
    assert(!cardNameContains(nonCbSp, "ガンダム"), "CB13-079-e2: 非CBスピリットはガンダム扱いにならない")
    assert(
        trashCardNameMatches(T_CB_COST3, "ガンダム", s2, false, "p1"),
        "CB13-079-e2: トラッシュのCBカードが「ガンダム」扱いになる",
    )
    assert(
        matchesPick(T_GM_BRAVE3, { nameIncludes: "ガンダム" }, undefined, undefined, s2, "p1", "trash"),
        "CB13-079-e2: トラッシュのガンダムマイスターブレイヴもmatchesPick(trash)で「ガンダム」扱いになる",
    )
    assert(
        !matchesPick(T_GM_BRAVE3, { nameIncludes: "ガンダム" }, undefined, undefined, s2, "p1", "hand"),
        "CB13-079-e2: 手札のカードは「ガンダム」扱いにならない",
    )
    assert(
        !trashCardNameMatches(RED_VANILLA, "ガンダム", s2, false, "p1"),
        "CB13-079-e2: 非CBのトラッシュカードは「ガンダム」扱いにならない",
    )
    assert(
        attackStepEndBlockedByEffect(s2, "p2"),
        "CB13-079-e3: 「ガンダム」扱いになったCBスピリットのアタック中、相手は効果でアタックステップを終了できない",
    )

    // 非ガンダムがアタックするときは終了できる
    const s3 = setupMain("p1")
    s3.players.p1.hand = ["CB13-079"]
    const nonCb3 = putOnField(s3, "p1", RED_COST5, 1)
    advanceToAttackFlash(s3, "p1", nonCb3.instanceId)
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "castMagic", handIndex: 0 })
    assert(
        !attackStepEndBlockedByEffect(s3, "p2"),
        "CB13-079-e3: 非CB・非ガンダムのアタック中は相手のアタックステップ終了を止めない",
    )
    console.log("  CB13-079 OK")
}

// =====================================================================
// 3. CB13-X01 シナンジュ
// =====================================================================
{
    // e1: 召喚時、このターンの間「袖付き」自分のスピリットすべてが相手の効果を受けない
    const s = setupMain("p1")
    s.players.p1.hand = ["CB13-X01"]
    s.players.p1.reserve = 10
    const sode = putOnField(s, "p1", T_SODETSUKI, 1)
    const other = putOnField(s, "p1", RED_VANILLA, 1)
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const sinanju = s.players.p1.field.spirits.find((x) => x.cardId === "CB13-X01")!
    assert(sinanju !== undefined, "CB13-X01: 召喚成功")
    const oppAttempt = { op: "destroy" as const, scope: "targeted" as const, actorPid: "p2" as PlayerId, sourceType: "magic" as const, sourceColors: ["red" as const] }
    assert(resistanceAgainst(s, "p1", sinanju, oppAttempt) !== null, "CB13-X01-e1: シナンジュ自身が相手効果を受けない")
    assert(resistanceAgainst(s, "p1", sode, oppAttempt) !== null, "CB13-X01-e1: 他の袖付きスピリットも相手効果を受けない")
    assert(resistanceAgainst(s, "p1", other, oppAttempt) === null, "CB13-X01-e1: 非袖付きスピリットは耐性なし")

    // e2: 自分のアタックステップ、自分のスピリットがブロックされたとき回復
    const s2 = setupMain("p1")
    const sin2 = putOnField(s2, "p1", "CB13-X01", 3) // Lv2
    const ally = putOnField(s2, "p1", RED_COST5, 1)
    const blk = putOnField(s2, "p2", RED_VANILLA, 1)
    sin2.isRested = true
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: ally.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "block", instanceId: blk.instanceId })
    assert(!sin2.isRested, "CB13-X01-e2: 自分のスピリットがブロックされたらシナンジュが回復する")

    // e3: 【合体中】Lv2『自分のアタックステップ』「フル・フロンタル」との合体中、シンボルを赤3つに固定
    const s3 = setupMain("p1")
    const sin3 = putOnField(s3, "p1", "CB13-X01", 3) // Lv2
    const ff = putOnField(s3, "p1", T_FULL_FRONTAL, 1)
    assert(act(s3, "p1", { type: "combineBrave", braveInstanceId: ff.instanceId, hostInstanceId: sin3.instanceId }) === null, "フル・フロンタル合体")
    s3.phase = "main"
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(sin3) === 2, "CB13-X01-e3: メインステップ中は通常（本体1＋ブレイヴ1＝2）")

    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(countSymbols(s3.players.p1, ["red"]) === 3 && instanceSymbolCount(sin3) === 3, "CB13-X01-e3: Lv2自アタックステップにフル・フロンタル合体で赤3シンボルに固定")

    // Lv1 では発動しない
    sin3.cores = 1
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(sin3) === 2, "CB13-X01-e3: Lv1では固定されない（通常2）")

    // 別ブレイヴ合体では発動しない
    sin3.cores = 3
    s3.phase = "main"
    assert(act(s3, "p1", { type: "detachBrave", braveInstanceId: ff.instanceId }) === null, "フル・フロンタル分離")
    const otherBr = putOnField(s3, "p1", T_BRAVE_COST4, 1)
    assert(act(s3, "p1", { type: "combineBrave", braveInstanceId: otherBr.instanceId, hostInstanceId: sin3.instanceId }) === null, "別ブレイヴ合体")
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(sin3) === 2, "CB13-X01-e3: フル・フロンタル以外のブレイヴ合体では固定されない")
    console.log("  CB13-X01 OK")
}

// =====================================================================
// 4. CB13-X03 プロヴィデンスガンダム
// =====================================================================
{
    // e1: 【PS装甲：コスト7以下】コスト7以下の相手効果を受けない／コスト8以上は受ける
    const s = setupMain("p1")
    const prov = putOnField(s, "p1", "CB13-X03", 1) // Lv1
    const attCost7 = { op: "destroy" as const, scope: "targeted" as const, actorPid: "p2" as PlayerId, sourceType: "spirit" as const, sourceColors: ["red" as const], sourceCardId: T_ACCEL_COST7 }
    const attCost8 = { op: "destroy" as const, scope: "targeted" as const, actorPid: "p2" as PlayerId, sourceType: "spirit" as const, sourceColors: ["red" as const], sourceCardId: T_OPP_COST8 }
    assert(resistanceAgainst(s, "p1", prov, attCost7) !== null, "CB13-X03-e1: コスト7以下の相手効果を受けない")
    assert(resistanceAgainst(s, "p1", prov, attCost8) === null, "CB13-X03-e1: コスト8の相手効果は受ける")

    // e2: フラッシュ『お互いのアタックステップ』2コスト支払うことで相手スピリットすべてコスト-1 → コスト7以下1体バウンス
    const s2 = setupMain("p1")
    s2.players.p1.reserve = 4
    const prov2 = putOnField(s2, "p1", "CB13-X03", 2)
    const opp8 = putOnField(s2, "p2", T_OPP_COST8, 1) // コスト8 → -1で7になり手札へ戻る
    advanceToAttackFlash(s2, "p1", prov2.instanceId)
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "activateAbility", instanceId: prov2.instanceId, effectId: "CB13-X03-e2" })
    drainChoices(s2, "yes")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp8.instanceId), "CB13-X03-e2: コスト8が-1で7になり手札へ戻る")
    assert(s2.players.p2.hand.includes(T_OPP_COST8), "CB13-X03-e2: 手札へ戻った")

    // e3: Lv2-3『お互いのアタックステップ』相手が手札のコスト5以下使用時、手元の「ザフト」1枚破棄で無効化
    const s3 = setupMain("p2")
    s3.phase = "attack"
    const prov3 = putOnField(s3, "p1", "CB13-X03", 2) // Lv2
    s3.players.p1.tegamoto = [T_ZAFT]
    s3.players.p2.hand = [T_MAGIC_COST4, T_MAGIC_COST6_REDUCED, T_ACCEL_COST7]
    const oppAtk = putOnField(s3, "p2", RED_COST5, 1)
    advanceToAttackFlash(s3, "p2", oppAtk.instanceId)

    // 通常コスト4マジック → 無効化候補あり
    assert(
        findMagicNegateSource(s3, "p2", getCard(T_MAGIC_COST4), { useZone: "hand", isFlash: true }) !== null,
        "CB13-X03-e3: 手札コスト4のマジック使用に対して無効化可能",
    )
    // Q26315: 本来コスト6だが手札でコスト4になっているカード → 無効化候補あり
    assert(
        findMagicNegateSource(s3, "p2", getCard(T_MAGIC_COST6_REDUCED), { useZone: "hand", isFlash: true }) !== null,
        "CB13-X03-e3 (Q26315): 軽減後コスト4（本来6）のカード使用に対して無効化可能",
    )
    // Q14234: 本来コスト7のカードのコスト4【アクセル】 → カード自体のコスト7なので無効化不可
    assert(
        findMagicNegateSource(s3, "p2", getCard(T_ACCEL_COST7), { forAccel: true, useZone: "hand", isFlash: true }) === null,
        "CB13-X03-e3 (Q14234): コスト7のカードのコスト4アクセルは無効化不可",
    )
    // 手元のザフトが無いと無効化不可
    s3.players.p1.tegamoto = [RED_VANILLA]
    assert(
        findMagicNegateSource(s3, "p2", getCard(T_MAGIC_COST4), { useZone: "hand", isFlash: true }) === null,
        "CB13-X03-e3: 手元に系統「ザフト」が無いと無効化不可",
    )

    // 実際に手札コスト4マジックを使用して手元のザフト1枚破棄で無効化を通す
    s3.interactiveTargets = true
    s3.players.p1.tegamoto = [T_ZAFT]
    const p2HandBefore = s3.players.p2.hand.length
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "castMagic", handIndex: 0 })
    assert(s3.pendingChoice !== null, "CB13-X03-e3: 無効化の確認が出ること")
    drainChoices(s3, "yes")
    assert(s3.players.p1.tegamoto.length === 0 && s3.players.p1.trashCards.includes(T_ZAFT), "CB13-X03-e3: 手元のザフト1枚を破棄")
    assert(s3.players.p2.hand.length === p2HandBefore - 1, "CB13-X03-e3 (Q14225): 無効化されたマジックのドローは発揮しない")
    assert(s3.players.p2.trashCards.includes(T_MAGIC_COST4), "CB13-X03-e3 (Q14225): 無効化されたマジックはトラッシュへ")
    console.log("  CB13-X03 OK")
}

for (const id of TEMP_CARD_IDS) CARD_DB.delete(id)
console.log("✅ part2481 完了（CB13 u08 4枚）")
