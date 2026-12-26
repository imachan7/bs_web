// smoke パート1981（CB02 u02：既存部品のみで実装する30枚の検証）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    summary,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { hasHeavyArmorAgainst } from "../../shared/rules"
import { canBlock } from "../../shared/block"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { instanceSymbolMarks } from "../../shared/rules/symbols"
import { effectiveCost } from "../../shared/cost"
import { deckCopyLimit } from "../../shared/deckLimit"

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

function makeDummySpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp1 = 3000,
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
        levels: [
            { level: 1, cores: 1, bp: bp1 },
            { level: 2, cores: 3, bp: bp1 + 3000 },
            { level: 3, cores: 5, bp: bp1 + 6000 },
        ],
        symbol: [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

// CB02-u01 未実装分（ゴツモン・インフェルモン・ヴァンデモン・成長期・成熟期・エテモン煌臨・召喚時持ち成熟期）をテスト内だけで登録
const D_GOTSUMON = "ZTEST1981-GOTSUMON"
const D_INFERMON = "ZTEST1981-INFERMON"
const D_VANDEMON = "ZTEST1981-VANDEMON"
const D_SEICHOKI = "ZTEST1981-SEICHOKI"
const D_SEIJUKUKI = "ZTEST1981-SEIJUKUKI"
const D_SEIJUKUKI_SUMMON = "ZTEST1981-SEIJUKUKI-SUMMON"
const D_ETEMON_KOURIN = "ZTEST1981-ETEMON-KOURIN"
const D_JUKI = "ZTEST1981-JUKI"
const D_COST5 = "ZTEST1981-COST5"
const D_COST6 = "ZTEST1981-COST6"
const D_COST7 = "ZTEST1981-COST7"
const D_BLUE_KANZEN = "ZTEST1981-BLUE-KANZEN"
const D_ULTIMATE = "ZTEST1981-ULTIMATE"
const D_BRAVE_C4 = "ZTEST1981-BRAVE-C4"

registerCard(makeDummySpirit(D_GOTSUMON, "ゴツモン", ["purple"], 2, ["成長期"]))
registerCard(makeDummySpirit(D_INFERMON, "インフェルモン", ["purple"], 6, ["完全体"]))
registerCard(makeDummySpirit(D_VANDEMON, "ヴァンデモン", ["purple"], 6, ["完全体", "呪鬼"]))
registerCard(makeDummySpirit(D_SEICHOKI, "アグモン(仮)", ["purple"], 3, ["成長期"], 2000, [], ["purple", "purple"]))
registerCard(makeDummySpirit(D_SEIJUKUKI, "グレイモン(仮)", ["red"], 4, ["成熟期"], 4000))
registerCard(
    makeDummySpirit(D_SEIJUKUKI_SUMMON, "召喚時持ち成熟期(仮)", ["red"], 2, ["成熟期"], 3000, [
        {
            id: "ZTEST1981-SEIJUKUKI-SUMMON-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ]),
)
registerCard(
    makeDummySpirit(D_ETEMON_KOURIN, "メタルエテモン(仮)", ["white"], 8, ["究極体"], 10000, [
        {
            id: "ZTEST1981-ETEMON-KOURIN-e1",
            kind: "kourin",
            kourinKind: "normal",
            from: ["hand"],
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: { cost: { min: 5 } },
            window: { phase: "attack", turn: "both", timing: "flash" },
        },
    ]),
)
registerCard(makeDummySpirit(D_JUKI, "呪鬼ダミー(仮)", ["purple"], 4, ["呪鬼"], 4000))
registerCard(makeDummySpirit(D_COST5, "コスト5ダミー(仮)", ["red"], 5, ["地竜"], 5000))
registerCard(makeDummySpirit(D_COST6, "コスト6ダミー(仮)", ["red"], 6, ["地竜"], 6000))
registerCard(makeDummySpirit(D_COST7, "コスト7ダミー(仮)", ["red"], 7, ["地竜"], 7000))
registerCard(makeDummySpirit(D_BLUE_KANZEN, "青完全体ダミー(仮)", ["blue"], 5, ["完全体"], 5000))
registerCard({
    cardId: D_ULTIMATE,
    name: "アルティメットダミー(仮)",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["新生"],
    levels: [
        { level: 3, cores: 1, bp: 10000 },
        { level: 4, cores: 3, bp: 13000 },
        { level: 5, cores: 5, bp: 18000 },
    ],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
registerCard({
    cardId: D_BRAVE_C4,
    name: "ブレイヴC4(仮)",
    type: "brave",
    braveKind: "normal",
    braveCondition: { minCost: 1 },
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["剣刃"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const VAN_BP5000 = "BS01-018" // コスト5・赤・BP4000/6000/9000（バニラ）
const PLAIN_NEXUS = "BS01-101" // 燃え盛る戦場（赤ネクサス）
const RED_MAGIC = "BS01-120" // ダブルドロー（赤マジック）

const C007 = "CB02-007"
const C008 = "CB02-008"
const C009 = "CB02-009"
const C015 = "CB02-015"
const C016 = "CB02-016"
const C017 = "CB02-017"
const C026 = "CB02-026"
const C031 = "CB02-031"
const C032 = "CB02-032"
const C033 = "CB02-033"
const C035 = "CB02-035"
const C049 = "CB02-049"
const C050 = "CB02-050"
const C058 = "CB02-058"
const C059 = "CB02-059"
const C060 = "CB02-060"
const C061 = "CB02-061"
const C063 = "CB02-063"
const C065 = "CB02-065"
const C066 = "CB02-066"
const C067 = "CB02-067"
const C068 = "CB02-068"
const C070 = "CB02-070"
const C071 = "CB02-071"
const CX01 = "CB02-X01"
const CX02 = "CB02-X02"
const CX03 = "CB02-X03"
const CX04 = "CB02-X04"
const CX05 = "CB02-X05"
const CX07 = "CB02-X07"

function game(turnPlayer: PlayerId = "p1", phase: GameState["phase"] = "attack", interactive = false): GameState {
    const s = createGame("part1981", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 4
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 20
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 30 }, () => VAN)
        p.burst = null
        p.burstSet = false
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn - 1, cores)
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "nexus" ? f.nexuses : type === "ultimate" ? f.ultimates : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function summonFromHand(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    s.players[pid].hand.push(cardId)
    const err = handleAction(s, pid, { type: "summon", handIndex: s.players[pid].hand.length - 1, cores })
    assert(err === null, `${cardId} を召喚できる（${err ?? ""}）`)
    return s.players[pid].field.spirits[s.players[pid].field.spirits.length - 1]!
}

function openFlash(s: GameState, activePid: PlayerId = "p1"): void {
    s.isFlashTiming = true
    s.priorityPlayer = activePid
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice && !s.winner; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

function alive(s: GameState, inst: ReturnType<typeof put>): boolean {
    return (["p1", "p2"] as const).some((p) =>
        [...s.players[p].field.spirits, ...s.players[p].field.ultimates, ...s.players[p].field.nexuses].includes(inst),
    )
}

// ============================================================================
// 1. CB02-007 パロットモン
// ============================================================================
{
    const s = game("p1", "main")
    const oppLow = put(s, "p2", VAN, 1) // BP1000
    const me = summonFromHand(s, "p1", C007, 1)
    assert(!alive(s, oppLow), "007-e1: BP5000以下の相手スピリットを破壊")
    assert(me.cores === 3, `007-e1: 破壊したのでボイドからコア2個を自身に置く（cores=${me.cores}）`)
}
{
    // 対話で破壊を断る → コアブースト不発
    const s = game("p1", "main", true)
    const oppLow = put(s, "p2", VAN, 1)
    s.players.p1.hand.push(C007)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "007 召喚")
    assert(s.pendingChoice !== null, "007-e1(対話): 任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "007-e1: 発動を断る")
    assert(alive(s, oppLow), "007-e1(不発): 断ったので破壊しない")
    assert(s.players.p1.field.spirits[0]!.cores === 1, "007-e1(不発): コアは増えない")
}

// ============================================================================
// 2. CB02-008 スカルグレイモン
// ============================================================================
{
    const s = game("p1", "main")
    const e1 = put(s, "p2", VAN, 2)
    const e2 = put(s, "p2", VAN, 2)
    const e3 = put(s, "p2", VAN, 2)
    summonFromHand(s, "p1", C008, 3) // Lv2
    assert(e1.cores === 1 && e2.cores === 1 && e3.cores === 1, "008-e1: 相手3体のコアを1個ずつリザーブへ")
    // Lv2 アタック時：BP7000以下3体破壊
    s.phase = "attack"
    const me = s.players.p1.field.spirits[0]!
    const big = put(s, "p2", C058, 1) // BP9000
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "008 アタック")
    assert(!alive(s, e1) && !alive(s, e2) && !alive(s, e3), "008-e2: BP7000以下3体を破壊")
    assert(alive(s, big), "008-e2: BP9000は破壊されない")
}

// ============================================================================
// 3. CB02-009 メタルグレイモン
// ============================================================================
{
    const s = game("p1", "main")
    const e1 = put(s, "p2", C058, 1) // BP9000 <= 12000
    const me = summonFromHand(s, "p1", C009, 3) // Lv2
    assert(!alive(s, e1), "009-e1: 召喚時BP12000以下を破壊")
    // 回復状態では耐性なし・疲労状態ではスピリット/ブレイヴ効果耐性あり
    assert(boardResistanceAgainst(s, "p1", me, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["purple"] }) === null, "009-e2(回復): 疲労していないので耐性なし")
    me.isRested = true
    assert(boardResistanceAgainst(s, "p1", me, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit", sourceColors: ["purple"] }) !== null, "009-e2(疲労): 相手スピリット効果を受けない")
    assert(boardResistanceAgainst(s, "p1", me, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "brave", sourceColors: ["purple"] }) !== null, "009-e2(疲労): 相手ブレイヴ効果を受けない")
    assert(boardResistanceAgainst(s, "p1", me, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic", sourceColors: ["purple"] }) === null, "009-e2(疲労): マジック効果は受ける")
    // Lv2 アタック時：BP10000以下破壊→回復
    me.isRested = false
    s.phase = "attack"
    const e2 = put(s, "p2", C058, 1) // BP9000
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "009 アタック")
    assert(!alive(s, e2), "009-e3: BP10000以下を破壊")
    assert(!me.isRested, "009-e3: 破壊したので回復する")
}

// ============================================================================
// 4. CB02-015 パンプモン
// ============================================================================
{
    const s = game("p2", "attack")
    placeBurst(s, "p1", C015)
    const atk1 = put(s, "p2", VAN, 3)
    const atk2 = put(s, "p2", VAN, 3)
    const lifeBefore = s.players.p1.life
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk1.instanceId }) === null, "相手1体目アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受けてバースト発動")
    assert(atk1.cores === 1 && atk2.cores === 1, "015-e1: 相手スピリットすべてのコアが1個になる")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C015), "015-e1: バースト後無償召喚")
    // コア1個の相手スピリットのアタックではライフが減らない
    const lifeAfterFirst = s.players.p1.life
    assert(lifeAfterFirst === lifeBefore - 1, "1体目のライフ減少を確認")
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk2.instanceId }) === null, "コア1個の2体目アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === lifeAfterFirst, "015-e1: コア1個の相手スピリットのアタックでライフが減らない")
}
{
    // Lv2 アタック時：ゴツモンあり→2枚ドロー、なし→0枚
    const s = game("p1", "attack")
    const me = put(s, "p1", C015, 3) // Lv2
    const hand0 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "015 ゴツモン無しアタック")
    assert(s.players.p1.hand.length === hand0, "015-e2(不発): ゴツモンがいないのでドローしない")

    const s2 = game("p1", "attack")
    const me2 = put(s2, "p1", C015, 3)
    put(s2, "p1", D_GOTSUMON, 1)
    const hand1 = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "015 ゴツモン有りアタック")
    assert(s2.players.p1.hand.length === hand1 + 2, "015-e2: ゴツモンがいるので2枚ドロー")
}

// ============================================================================
// 5. CB02-016 レディーデビモン
// ============================================================================
{
    const s = game("p1", "main")
    const restedOpp = put(s, "p2", VAN, 2)
    restedOpp.isRested = true
    const hand0 = s.players.p1.hand.length
    const me = summonFromHand(s, "p1", C016, 2) // Lv2
    assert(!alive(s, restedOpp), "016-e1: 疲労状態の相手1体を破壊")
    assert(s.players.p1.hand.length === hand0 + 1, "016-e1: 破壊したので1枚ドロー")
    // Lv2 アタックステップ：相手の効果で自分のスピリットが離れるとき相手コア1個をトラッシュへ
    s.phase = "attack"
    const ally = put(s, "p1", VAN, 1)
    const oppSp = put(s, "p2", VAN, 2)
    const oppTrash0 = s.players.p2.trashCores
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!alive(s, ally), "味方が相手効果で破壊された")
    assert(oppSp.cores === 1 && s.players.p2.trashCores === oppTrash0 + 1, `016-e2: 相手スピリットのコア1個をトラッシュへ（cores=${oppSp.cores}）`)
    assert(alive(s, me), "自身は生存")
}

// ============================================================================
// 6. CB02-017 ワーガルルモン
// ============================================================================
{
    const s = game("p1", "main")
    const e1 = put(s, "p2", VAN, 3)
    const me = summonFromHand(s, "p1", C017, 3) // Lv2
    assert(e1.cores === 1, "017-e1: 召喚時コア2個をリザーブへ")
    // アタック時：コア2個をリザーブへ → e1 消滅 → Lv2効果で回復
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "017 アタック")
    assert(!alive(s, e1), "017-e2: アタック時コア2個除去で相手消滅")
    assert(!me.isRested, "017-e3: 相手スピリット消滅で自身が回復")
}

// ============================================================================
// 7. CB02-026 ピノッキモン
// ============================================================================
{
    const s = game("p1", "attack")
    enableSoulCore(s, { zone: "reserve" })
    const badHost = put(s, "p1", C009, 2) // 赤白完全体（紫/緑でない）
    const okHost = put(s, "p1", C016, 3) // 紫完全体・コア3（Lv2）
    const oppRested = put(s, "p2", VAN, 1)
    oppRested.isRested = true
    const oppUlt = put(s, "p2", D_ULTIMATE, 1)
    oppUlt.isRested = true
    const oppReady = put(s, "p2", VAN, 1)
    s.players.p1.hand.push(C026)
    openFlash(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId }) !== null, "026-e1(不発): 赤白完全体には煌臨不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: okHost.instanceId }) === null, "026-e1: 紫完全体に煌臨")
    assert(!alive(s, oppRested) && !alive(s, oppUlt), "026-e2: 疲労状態の相手S/Uすべてをデッキ下へ")
    assert(alive(s, oppReady), "026-e2: 回復状態の相手は残る")
    // Lv2 フラッシュ起動：アタック時に3コスト支払って究極体すべてのシンボルを緑2つにする
    const allyUlt = put(s, "p1", CX01, 1) // 究極体
    s.isFlashTiming = false
    assert(handleAction(s, "p1", { type: "attack", instanceId: okHost.instanceId }) === null, "026 アタック")
    s.priorityPlayer = "p1"
    const res0 = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: okHost.instanceId, effectId: "CB02-026-e3" }) === null, "026-e3: フラッシュ起動")
    assert(s.players.p1.reserve === res0 - 3, "026-e3: 3コスト支払った")
    const symMe = instanceSymbolMarks(okHost).filter((m) => m === "green").length
    const symAlly = instanceSymbolMarks(allyUlt).filter((m) => m === "green").length
    assert(symMe === 2 && symAlly === 2, `026-e3: 自分の究極体すべてのシンボルが緑2つ（me=${symMe}, ally=${symAlly}）`)
}

// ============================================================================
// 8. CB02-031 ベーダモン
// ============================================================================
{
    const s = game("p1", "main")
    const oppNex = put(s, "p2", PLAIN_NEXUS, 0)
    const me = summonFromHand(s, "p1", C031, 2) // Lv2
    assert(!alive(s, oppNex), "031-e1: 召喚時に相手ネクサス1体を手札へ戻す")
    assert(me.cores === 4, `031-e1: 戻したのでボイドからコア2個を置く（cores=${me.cores}）`)
    // 破壊時
    const oppNex2 = put(s, "p2", PLAIN_NEXUS, 0)
    const ally = put(s, "p1", VAN, 1)
    const coresBefore = ally.cores + me.cores + s.players.p1.reserve
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!alive(s, oppNex2), "031-e2: 破壊時に相手ネクサスを手札へ戻す")
    assert(ally.cores + s.players.p1.reserve === coresBefore + 2, "031-e2: 破壊時戻したのでボイドからコア2個が置かれる")
}
{
    // Lv2 エンドステップ：完全体すべて回復
    const s = game("p1", "attack")
    const me = put(s, "p1", C031, 2) // Lv2
    const otherKanzen = put(s, "p1", C007, 1)
    const nonKanzen = put(s, "p1", VAN, 1)
    me.isRested = true
    otherKanzen.isRested = true
    nonKanzen.isRested = true
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "エンドステップへ")
    assert(!me.isRested && !otherKanzen.isRested, "031-e3: 完全体すべてが回復")
    assert(nonKanzen.isRested, "031-e3: 完全体以外は回復しない")
}

// ============================================================================
// 9. CB02-032 メガドラモン
// ============================================================================
{
    const s = game("p1", "main")
    const eLow = put(s, "p2", VAN, 1) // BP1000
    const eHigh = put(s, "p2", C058, 1) // BP9000
    const me = summonFromHand(s, "p1", C032, 1)
    assert(!alive(s, eLow) && alive(s, eHigh), "032-e1: BP8000以下すべてを手札へ戻す")
    assert(hasHeavyArmorAgainst(me, ["red"], s) && hasHeavyArmorAgainst(me, ["purple"], s) && hasHeavyArmorAgainst(me, ["green"], s), "032-e2: 重装甲：赤/紫/緑")
    assert(!hasHeavyArmorAgainst(me, ["blue"], s), "032-e2: 青には重装甲なし")
}

// ============================================================================
// 10. CB02-033 アンドロモン
// ============================================================================
{
    const s = game("p1", "attack")
    const me = put(s, "p1", C033, 3) // Lv2
    const seijuku = put(s, "p1", D_SEIJUKUKI, 1)
    const other = put(s, "p1", VAN, 1)
    assert(hasHeavyArmorAgainst(me, ["purple"], s) && hasHeavyArmorAgainst(me, ["white"], s), "033-e1: 自身に重装甲：紫/白")
    assert(hasHeavyArmorAgainst(seijuku, ["purple"], s) && hasHeavyArmorAgainst(seijuku, ["white"], s), "033-e2: 成熟期味方に重装甲：紫/白")
    assert(!hasHeavyArmorAgainst(other, ["purple"], s), "033-e2: 非成熟期には与えない")
    const e1 = put(s, "p2", VAN, 1)
    const e2 = put(s, "p2", VAN, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "033 1回目アタック")
    assert(!alive(s, e1) || !alive(s, e2), "033-e3: アタック時に相手1体を手札へ戻す")
    const survivor = alive(s, e1) ? e1 : e2
    assert(canBlock(s, "p2", survivor, "p1", me) !== null, "033-e4: 1回目アタックはブロックされない")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "1回目ライフで受ける")
    // ターン2回目のアタックはブロックできる（ターンに1回）
    me.isRested = false
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "033 2回目アタック")
    const blk = put(s, "p2", VAN, 1)
    assert(canBlock(s, "p2", blk, "p1", me) === null, "033-e4(2回目): ターンに1回のため2回目はブロックできる")
}

// ============================================================================
// 11. CB02-035 ムゲンドラモン
// ============================================================================
{
    const s = game("p1", "attack")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", C031, 2) // 白完全体・Lv2
    const e1 = put(s, "p2", VAN, 1)
    const e2 = put(s, "p2", VAN, 1)
    s.players.p1.hand.push(C035)
    openFlash(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "035-e1: 白完全体に煌臨")
    assert(!alive(s, e1) && !alive(s, e2), "035-e2: 煌臨時相手2体をデッキの上へ")
    // Lv2 アタック時 → バトル終了時にデッキ上オープン（完全体なら無償召喚）
    s.isFlashTiming = false
    s.players.p1.deck.unshift(C007) // デッキ上＝配列先頭に完全体スピリット
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "035 アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "バトル終了")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C007), "035-e3: バトル終了時オープンした完全体を無償召喚")
}
{
    // 035-e4 ブロック時 → バトル終了時にオープン（非完全体は破棄）
    const s = game("p2", "attack")
    const me = put(s, "p1", C035, 2) // Lv2 BP13000
    const oppAtk = put(s, "p2", VAN, 1) // BP1000
    s.players.p1.deck.unshift(RED_MAGIC)
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "block", instanceId: me.instanceId }) === null, "035 ブロック")
    passFlash(s)
    assert(s.players.p1.trashCards.includes(RED_MAGIC), "035-e4: ブロック時バトル終了で非完全体は破棄")
}

// ============================================================================
// 12. CB02-049 ホエーモン
// ============================================================================
{
    const s = game("p2", "main")
    put(s, "p1", C049, 4) // Lv3
    // 相手の『このスピリットの召喚時』効果は発揮されない
    const p1Victim = put(s, "p1", VAN, 1)
    summonFromHand(s, "p2", C009, 1) // 召喚時BP12000以下破壊
    assert(alive(s, p1Victim), "049-e1: 相手の召喚時効果が発揮されない")
    // Lv3 相手のアタックステップ：コスト5以下のアタックでライフが減らない
    s.phase = "attack"
    const oppC5 = put(s, "p2", D_COST5, 1)
    const oppC6 = put(s, "p2", D_COST6, 1)
    const life0 = s.players.p1.life
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppC5.instanceId }) === null, "コスト5アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === life0, "049-e4: コスト5以下のアタックではライフが減らない")
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppC6.instanceId }) === null, "コスト6アタック")
    passFlash(s)
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.life === life0 - 1, "049-e4(不発): コスト6のアタックではライフが減る")
}
{
    // 相手による破壊時・消滅時：ブレイヴのコスト無視でコスト6以下すべて破壊
    const s = game("p2", "attack")
    const me = put(s, "p1", C049, 1)
    const oppC6WithBrave = put(s, "p2", D_COST6, 2)
    attachBrave(s, "p2", oppC6WithBrave, createInstance(D_BRAVE_C4, s.turn - 1, 0)) // 合体コスト10だがブレイヴ無視で6
    const oppC7 = put(s, "p2", D_COST7, 1)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!alive(s, oppC6WithBrave) && alive(s, oppC7), "049-e2: 相手による破壊時、ブレイヴ無視でコスト6以下すべて破壊")

    const s2 = game("p2", "main")
    const me2 = put(s2, "p1", C049, 1)
    const oppC6_2 = put(s2, "p2", D_COST6, 1)
    s2.players.p2.hand.push(C067) // コア除去で消滅させる
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手効果でホエーモン消滅")
    assert(!alive(s2, me2) && !alive(s2, oppC6_2), "049-e3: 相手による消滅時もコスト6以下すべて破壊")
}

// ============================================================================
// 13. CB02-050 メガシードラモン
// ============================================================================
{
    const s = game("p1", "attack")
    const me = put(s, "p1", C050, 4) // Lv2
    const nex1 = put(s, "p1", PLAIN_NEXUS, 0)
    const oppC6WithBrave = put(s, "p2", D_COST6, 2)
    attachBrave(s, "p2", oppC6WithBrave, createInstance(D_BRAVE_C4, s.turn - 1, 0))
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "050 アタック")
    assert(!alive(s, oppC6WithBrave), "050-e1: ブレイヴ無視でコスト6以下1体破壊")
    assert(!me.isRested && nex1.isRested, "050-e2: 【強襲：2】でネクサスを疲労させ回復")
}

// ============================================================================
// 14. CB02-058 エテモン
// ============================================================================
{
    const s = game("p1", "attack")
    enableSoulCore(s, { zone: "reserve" })
    const etemon = put(s, "p1", C058, 1) // 全色コスト6完全体
    s.players.p1.hand.push(CX01, D_ETEMON_KOURIN)
    openFlash(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: etemon.instanceId }) !== null, "058-e1: エテモンを含まないカードは煌臨不可")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 1, targetInstanceId: etemon.instanceId }) === null, "058-e1: エテモンを含むカードは煌臨可")
}
{
    // アタック時：完全体をデッキ上へ戻す → 相手は手札の成熟期を召喚できる（召喚時効果なし）
    const s = game("p1", "attack")
    const etemon = put(s, "p1", C058, 1)
    const oppKanzen = put(s, "p2", C007, 1)
    s.players.p2.hand.push(D_SEIJUKUKI_SUMMON)
    const oppHandBefore = s.players.p2.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: etemon.instanceId }) === null, "058 アタック")
    assert(!alive(s, oppKanzen), "058-e2: 相手の完全体をデッキの上へ戻した")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === D_SEIJUKUKI_SUMMON), "058-e2: 相手が手札の成熟期を召喚")
    assert(s.players.p2.hand.length === oppHandBefore - 1, "058-e2: 召喚時効果（1ドロー）は発揮されない")
}

// ============================================================================
// 15. CB02-059 アポカリモン
// ============================================================================
{
    const s = game("p1", "attack")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", CX01, 3) // 究極体・コア3（Lv2）
    const allyCost8Ult = put(s, "p1", C026, 1) // 究極体・コスト8
    const allyCost9Ult = put(s, "p1", CX03, 1) // 究極体・コスト9（対象外）
    s.players.p2.hand.push(VAN, VAN, VAN)
    s.players.p1.hand.push(C059)
    openFlash(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "059-e1: 究極体に煌臨")
    assert(s.players.p2.trashCards.length === 3, "059-e2: 相手の手札3枚すべて破棄")
    assert(s.players.p2.hand.length === 3, "059-e2: 破棄した3枚ぶん相手がドロー")
    const syms = instanceSymbolMarks(host).filter((m) => m === "purple").length
    assert(syms === 2, `059-e3: コスト8究極体1体につき紫シンボル+1（purple=${syms}）`)
    assert(alive(s, allyCost8Ult) && alive(s, allyCost9Ult), "味方生存")
}

// ============================================================================
// 16. CB02-060 ディアボロモン
// ============================================================================
{
    // デッキに4枚以上入れられる
    assert(deckCopyLimit(getCard(C060)) === Infinity, "060-e2: ディアボロモンはデッキに何枚でも入れられる")
    assert(deckCopyLimit(getCard(C061)) === Infinity, "061-e1: デジタマはデッキに何枚でも入れられる")

    const s = game("p1", "attack")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", D_INFERMON, 3) // Lv2
    s.players.p1.hand.push(C060, C060)
    openFlash(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "060-e1: インフェルモンに煌臨")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === C060).length === 2, "060-e3: 煌臨時に手札のディアボロモンを無償召喚")
    // アタック時：手札のディアボロモン召喚＋Lv2で2ドロー＆コア2個リザーブへ
    s.isFlashTiming = false
    s.players.p1.hand.push(C060)
    const oppSp = put(s, "p2", VAN, 3)
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "060 アタック")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === C060).length === 3, "060-e4: アタック時に手札のディアボロモンを無償召喚")
    assert(s.players.p1.hand.length === handBefore - 1 + 2, "060-e5: Lv2アタック時2枚ドロー")
    assert(oppSp.cores === 1, "060-e5: Lv2アタック時相手コア2個をリザーブへ")
}

// ============================================================================
// 17. CB02-061 デジタマ
// ============================================================================
{
    const s = game("p1", "main")
    const tama = put(s, "p1", C061, 1) // Lv2
    // 成長期（紫コスト3・軽減紫2）を召喚するとき、デジタマ（赤）が紫シンボル1つとしても扱われコスト2になる
    assert(effectiveCost(s, "p1", getCard(D_SEICHOKI)) === 2, `061-e2: 成長期召喚時デジタマが紫軽減になる（cost=${effectiveCost(s, "p1", getCard(D_SEICHOKI))}）`)
    // 非成長期の紫スピリット（パンプモン コスト5・軽減紫3）は軽減されない
    assert(effectiveCost(s, "p1", getCard(C015)) === 5, "061-e2(不発): 非成長期は軽減されない")
    // Lv2：相手によって成熟期/完全体/究極体が破壊されたとき、デジタマを破壊して手札へ戻す
    const allyKanzen = put(s, "p1", C007, 1)
    destroySpirit(s, "p1", allyKanzen.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!alive(s, tama), "061-e3: デジタマを破壊した")
    assert(s.players.p1.hand.includes(C007), "061-e3: 破壊された完全体を手札に戻した")
}

// ============================================================================
// 18. CB02-063 デジヴァイス
// ============================================================================
{
    const s = game("p1", "main")
    const dv = put(s, "p1", C063, 2) // Lv2
    put(s, "p1", D_SEICHOKI, 1) // 成長期あり
    const seijuku = put(s, "p1", D_SEIJUKUKI, 1) // 成熟期
    s.players.p1.trashCards.push(C007) // トラッシュに完全体
    const hand0 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップ開始")
    assert(dv.isRested && s.players.p1.hand.length === hand0 + 1, "063-e1: 成長期がいるので自身を疲労させ1枚ドロー")
    assert(handleAction(s, "p1", { type: "attack", instanceId: seijuku.instanceId }) === null, "成熟期アタック")
    assert(s.players.p1.hand.includes(C007), "063-e2: 成熟期アタック時にトラッシュの完全体を手札へ回収")
}

// ============================================================================
// 19. CB02-065 スパイラルマウンテン
// ============================================================================
{
    const s = game("p1", "attack")
    enableSoulCore(s, { zone: "reserve" })
    put(s, "p1", C065, 2) // Lv2
    const blueKanzen = put(s, "p1", D_BLUE_KANZEN, 1) // 青の完全体（本来ピノッキモンは紫/緑＆完全体）
    const hand0 = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: blueKanzen.instanceId }) === null, "完全体アタック")
    assert(s.players.p1.hand.length === hand0 + 1, "065-e1: 完全体アタック時に1枚ドロー")
    // Lv2：ピノッキモンの煌臨条件を《緑/白/黄/青＆完全体》に置換して青の完全体に重ねられる
    s.players.p1.hand.push(C026)
    openFlash(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: s.players.p1.hand.length - 1, targetInstanceId: blueKanzen.instanceId }) === null, "065-e2: スパイラルマウンテンLv2でピノッキモンを青完全体に煌臨")
}

// ============================================================================
// 20. CB02-066 ガイアフォース
// ============================================================================
{
    const s = game("p1", "main")
    const oppWithBrave = put(s, "p2", C058, 1) // BP9000 + ブレイヴBP5000 = 14000
    attachBrave(s, "p2", oppWithBrave, createInstance(D_BRAVE_C4, s.turn - 1, 0))
    const greymon = put(s, "p1", C009, 1) // メタルグレイモン
    greymon.isRested = true
    s.players.p1.hand.push(C066)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "066 使用")
    assert(!alive(s, oppWithBrave), "066-e1: ブレイヴBP+無視でBP10000以下破壊")
    assert(!greymon.isRested, "066-e1: グレイモンを含む味方を回復")
}

// ============================================================================
// 21. CB02-067 ナイトレイド
// ============================================================================
{
    // ヴァンデモン無し → リザーブへ、消滅した体数ぶんドロー
    const s = game("p1", "main")
    const e1 = put(s, "p2", VAN, 1)
    const e2 = put(s, "p2", VAN, 1)
    const e3 = put(s, "p2", VAN, 2)
    const res0 = s.players.p2.reserve
    const hand0 = s.players.p1.hand.length
    s.players.p1.hand.push(C067)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "067 ヴァンデモン無し使用")
    assert(!alive(s, e1) && !alive(s, e2) && alive(s, e3) && e3.cores === 1, "067-e1: 3体から1個ずつ除去し2体消滅")
    assert(s.players.p2.reserve === res0 + 3, "067-e1: リザーブへ置かれた")
    assert(s.players.p1.hand.length === hand0 + 2, "067-e1: 消滅2体ぶん2枚ドロー")

    // ヴァンデモン有り → トラッシュへ
    const s2 = game("p1", "main")
    put(s2, "p1", D_VANDEMON, 1)
    put(s2, "p2", VAN, 2)
    const trash0 = s2.players.p2.trashCores
    s2.players.p1.hand.push(C067)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "067 ヴァンデモン有り使用")
    assert(s2.players.p2.trashCores === trash0 + 1, "067-e1: ヴァンデモンがいるのでトラッシュへ置く")
}

// ============================================================================
// 22. CB02-068 シャドーウィング
// ============================================================================
{
    const s = game("p1", "main")
    const allyKanzen = put(s, "p1", C007, 1)
    const e1 = put(s, "p2", VAN, 1)
    const e2 = put(s, "p2", VAN, 1)
    const oppSeijuku = put(s, "p2", D_SEIJUKUKI, 1)
    const oppUlt = put(s, "p2", CX01, 1) // 究極体
    s.players.p1.hand.push(C068)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "068 使用")
    const restedCount = [e1, e2, oppSeijuku, oppUlt].filter((x) => x.isRested).length
    assert(restedCount === 2, "068-e1: 相手スピリット2体を疲労させた")
    oppSeijuku.isRested = false
    oppUlt.isRested = false
    assert(canBlock(s, "p2", oppSeijuku, "p1", allyKanzen) !== null, "068-e1: 成熟期からはブロックされない")
    assert(canBlock(s, "p2", oppUlt, "p1", allyKanzen) === null, "068-e1: 究極体からはブロックされる")
}

// ============================================================================
// 23. CB02-070 ヘブンズナックル（対話でモード2・エンジェモン戻しを確認）
// ============================================================================
{
    const s = game("p1", "main", true)
    const angemon = put(s, "p1", CX07, 1) // ホーリーエンジェモン
    const oppLv2 = put(s, "p2", C007, 3) // Lv2
    const oppLv3 = put(s, "p2", C007, 4) // Lv3
    const oppJuki = put(s, "p2", D_JUKI, 1) // 呪鬼
    s.players.p1.hand.push(C070)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "070 対話使用")
    assert(s.pendingChoice?.kind === "option", "070-e1(対話): Lv2/Lv3の2択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "070-e1: Lv3すべて疲労を選択")
    assert(!oppLv2.isRested && oppLv3.isRested, "070-e1: Lv3だけ疲労")
    assert(s.pendingChoice?.kind === "option", "070-e1(対話): エンジェモン手札戻しの確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "070-e1: 支払うを選択")
    assert(!alive(s, angemon) && s.players.p1.hand.includes(CX07), "070-e1: ホーリーエンジェモンを手札に戻した")
    assert(!alive(s, oppJuki), "070-e1: 呪鬼スピリットを破壊")
}

// ============================================================================
// 24. CB02-071 アルティメットストリーム
// ============================================================================
{
    const s = game("p1", "main")
    put(s, "p1", CX01, 1) // 究極体あり
    const oppC5 = put(s, "p2", D_COST5, 1)
    const oppC6WithBrave = put(s, "p2", D_COST6, 2)
    attachBrave(s, "p2", oppC6WithBrave, createInstance(D_BRAVE_C4, s.turn - 1, 0))
    const oppC7 = put(s, "p2", D_COST7, 1)
    s.players.p1.hand.push(C071)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "071 使用")
    assert(!alive(s, oppC5) && !alive(s, oppC6WithBrave) && !alive(s, oppC7), "071-e1: コスト5/6各1体＋究極体ありでコスト7も破壊")

    // 究極体なし → コスト7は破壊されない
    const s2 = game("p1", "main")
    const oppC7_2 = put(s2, "p2", D_COST7, 1)
    s2.players.p1.hand.push(C071)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "071 究極体無し使用")
    assert(alive(s2, oppC7_2), "071-e1(不発): 究極体がいないのでコスト7は破壊されない")
}

// ============================================================================
// 25. CB02-X01 ウォーグレイモン
// ============================================================================
{
    // 召喚時：BP合計15000まで（ブレイヴBP+無視・アルティメット含む）
    const s = game("p1", "main")
    const e1 = put(s, "p2", C058, 1) // BP9000 + ブレイヴ5000（無視して9000）
    attachBrave(s, "p2", e1, createInstance(D_BRAVE_C4, s.turn - 1, 0))
    const e2 = put(s, "p2", D_COST6, 1) // BP6000（合計15000）
    summonFromHand(s, "p1", CX01, 1)
    assert(!alive(s, e1) && !alive(s, e2), "X01-e2: 召喚時ブレイヴBP+無視で合計15000まで破壊")
}
{
    // 煌臨＋煌臨時＋アタック時バトル終了時ソウルコア回収で相手ライフ1をボイドへ
    const s = game("p1", "attack")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", C009, 3) // 赤白コスト7・コア3（Lv2）
    const oppUlt = put(s, "p2", D_ULTIMATE, 1) // BP10000
    s.players.p1.hand.push(CX01)
    openFlash(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "X01-e1: 赤白コスト6以上に煌臨")
    assert(!alive(s, oppUlt), "X01-e3: 煌臨時アルティメットもBP合計15000まで破壊")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュにある")
    s.isFlashTiming = false
    const oppLife0 = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "X01 アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p1.soulCore?.zone === "instance" && host.soulCoreOn === true, "X01-e4: バトル終了時トラッシュのソウルコアを自身に置く")
    assert(s.players.p2.life === oppLife0 - 2, `X01-e4: アタック1点＋ライフボイド1点で2点減る（life=${s.players.p2.life}）`)
}

// ============================================================================
// 26. CB02-X02 ガルダモン
// ============================================================================
{
    const s = game("p1", "attack")
    const me = put(s, "p1", CX02, 5) // Lv3
    s.players.p1.deck.unshift(VAN) // 赤スピリット
    s.players.p1.hand.push(VAN, VAN) // 赤カード2枚
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X02 アタック")
    assert(instanceSymbolMarks(me).filter((m) => m === "red").length === 2, "X02-e1: 赤スピリットをオープンして赤シンボル+1＆手札加入")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "バトル終了")
    assert(!me.isRested, "X02-e2: バトル終了時に赤カード2枚破棄で回復")

    // 手札は2枚あるが赤は1枚だけ → 支払えない
    const s2 = game("p1", "attack")
    const me2 = put(s2, "p1", CX02, 5)
    s2.players.p1.deck.unshift(C067)
    s2.players.p1.hand = [VAN]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "X02 赤1枚でアタック")
    passFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "X02 赤1枚のバトル終了")
    assert(me2.isRested && s2.players.p1.hand.length === 2, "X02-e2(不発): 赤のカードが1枚だけなら破棄も回復もしない")
}

// ============================================================================
// 27. CB02-X03 メタルガルルモン
// ============================================================================
{
    const s = game("p1", "attack")
    enableSoulCore(s, { zone: "reserve" })
    const host = put(s, "p1", C016, 3) // 紫コスト6・Lv2
    s.players.p1.hand.push(CX03)
    openFlash(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "X03-e1: 紫コスト6以上に煌臨")
    // 相手の効果で破壊されない（Lv1 BP7000なのでガイアフォースBP10000以下の範囲内だが破壊されない）
    s.isFlashTiming = false
    host.cores = 1
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand.push(C066)
    const castErr = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr === null, `相手マジックで破壊を試みる（${castErr ?? ""}）`)
    assert(alive(s, host), "X03-e2: 相手の効果で破壊されない")
    // Lv2 アタック時：相手リザーブ/S/Uからコア2個をトラッシュへ置いて回復
    host.cores = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    const trash0 = s.players.p2.trashCores
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "X03 アタック")
    assert(s.players.p2.trashCores === trash0 + 2, "X03-e3: 相手コア2個をトラッシュへ")
    assert(!host.isRested, "X03-e3: コア2個を置いたので回復")

    // 相手の場がアルティメットだけ・リザーブ0個でも、アルティメットのコアを取れる
    const s2 = game("p1", "attack")
    const me2 = put(s2, "p1", CX03, 5)
    const ult = put(s2, "p2", D_ULTIMATE, 5)
    s2.players.p2.reserve = 0
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "X03 相手がアルティメットだけでアタック")
    assert(ult.cores === 3 && !me2.isRested, `X03-e3: アルティメットのコア2個を置いて回復（cores=${ult.cores}）`)
}

// ============================================================================
// 28. CB02-X04 アトラーカブテリモン
// ============================================================================
{
    const s = game("p1", "main")
    const e1 = put(s, "p2", VAN, 1)
    const e2 = put(s, "p2", VAN, 1)
    const me = summonFromHand(s, "p1", CX04, 3) // Lv2
    assert(e1.isRested && e2.isRested, "X04-e1: 召喚時モード1で相手2体を疲労")
    // 対話でアタック時モード2（疲労状態の2体を手札へ戻す）を選び、さらにライフ減少で追加バーン
    s.phase = "attack"
    s.interactiveTargets = true
    put(s, "p1", C007, 1) // 味方完全体もう1体（計2体）
    const oppLife0 = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X04 アタック")
    assert(s.pendingChoice?.kind === "option", "X04-e2(対話): 2択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "X04-e2: モード2（疲労2体手札戻し）を選択")
    assert(!alive(s, e1) && !alive(s, e2), "X04-e2: 疲労2体を手札に戻した")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === oppLife0 - 3, `X04-e3: アタック1点＋完全体2体ぶん2点で計3点減少（life=${s.players.p2.life}）`)
}

// ============================================================================
// 29. CB02-X05 リリモン
// ============================================================================
{
    const s = game("p1", "attack")
    const me = put(s, "p1", CX05, 3) // Lv2
    const oppSp = put(s, "p2", VAN, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X05 1回目アタック")
    assert(me.cores === 5, `X05-e1: ボイドからコア2個を置く（cores=${me.cores}）`)
    assert(!me.isRested, "X05-e1: ターンに1回回復")
    assert(oppSp.heavyRested === true, "X05-e2: 【旋風：1】で相手を重疲労")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "1回目ライフ")
    // 2回目アタックはコア+2のみ、回復しない
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X05 2回目アタック")
    assert(me.cores === 7 && me.isRested, "X05-e1(2回目): コアは増えるが回復はしない")
    // Lv2-3 緑スピリットのコアは相手の効果で取り除かれない
    const coresBefore = me.cores
    s.players.p2.hand.push(C067)
    openFlash(s, "p2")
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手コア除去マジック")
    assert(me.cores === coresBefore, "X05-e3: 緑スピリットのコアは相手の効果で取り除かれない")
}

// ============================================================================
// 30. CB02-X07 ホーリーエンジェモン
// ============================================================================
{
    const s = game("p1", "attack")
    const me = put(s, "p1", CX07, 3) // Lv3
    const oppLow = put(s, "p2", VAN_BP5000, 1) // BP4000 → BP-12000で0になり破壊
    const oppBlocker = put(s, "p2", C059, 3) // Lv2 BP13000 → BP-12000では残る
    const ownLife0 = s.players.p1.life
    // 1体目だけ場に出してBP0破壊を確認
    s.players.p2.field.spirits = [oppLow]
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X07 アタック")
    assert(s.players.p1.life === ownLife0 + 1, "X07-e1: ボイドからコア1個を自分のライフに置く")
    assert(!alive(s, oppLow), "X07-e1: BP-12000でBP0になり破壊")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "バトル終了")

    // Lv2-3 コア保護 + Lv3 ブロックした相手を破壊
    const coresBefore = me.cores
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand.push(C067)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手コア除去")
    assert(me.cores === coresBefore, "X07-e2: 自身のコアは相手の効果で取り除かれない")

    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "attack"
    me.isRested = false
    s.players.p2.field.spirits = [oppBlocker]
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X07 2回目アタック")
    assert(effectiveBp(s, "p2", oppBlocker) === 1000, "X07-e1: BP13000 - 12000 = 1000で生存")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null, "相手ブロック")
    assert(!alive(s, oppBlocker), "X07-e3: Lv3アタック時、ブロックした相手スピリットを破壊")
}

summary()
