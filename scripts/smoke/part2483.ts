// smoke パート2483（CB16・CB14 共通土台：【トップガン】・【武士道】・アピール系3種＋【リフレクトムーン】・画面・CPU）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    fireStepTriggers,
    getCard,
    handleAction,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, Keyword } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { KEYWORDS, matchesTarget, spiritHasKeyword } from "../../shared/rules"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { flashSummonOwnCost } from "../../shared/rules/flashSummon"
import { summonCostWithPrelude } from "../../shared/rules/summonPrelude"
import { effectBadgeKind } from "../../public/src/effectText"
import { detectKeywordFromText } from "../../public/src/ui/vfx/keywords"
import { buildMentionedKeywords, keywordFilterLabel, matchesKeywordFilter, ownedKeywordsOf } from "../../public/src/deck/logic/keywords"
import { decideAiAction } from "../../server/src/ai"
import { pumpAiSync } from "../../server/src/ai/runner"

setCardLookup(getCard)

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

function drainChoices(s: GameState, pick: (c: NonNullable<GameState["pendingChoice"]>) => Record<string, unknown>): void {
    for (let guard = 0; guard < 30 && s.pendingChoice; guard++) {
        const c = s.pendingChoice
        const ans = pick(c)
        const err = handleAction(s, c.pid, { type: "resolveChoice", ...ans } as never)
        assert(err === null, `選択解決に失敗: ${err ?? ""}`)
    }
    assert(s.pendingChoice === null, "選択待ちが解消しなかった")
}

// ── テスト専用カード（CB16・CB14 の実物文面に合わせた仮カード） ────────────────────
const T_TOPGUN = "TEST-CB16B-TOPGUN" // コスト5・白・【トップガン：コスト2(白1)】
const T_BRAVE_SP = "TEST-CB16B-BRAVE" // スピリット状態のブレイヴ（Q1409）
const T_NEXUS = "TEST-CB16B-NEXUS" // 白ネクサス（軽減1・Q1414）
const T_HAND_COST_UP = "TEST-CB16B-COSTUP" // 相手の手札のカードコスト+2（Q1410）
const T_NO_FREE = "TEST-CB16B-NOFREE" // お互いコストを支払わずに召喚できない（Q1411）
const T_BUSHIDO_A = "TEST-CB16B-BUSHIDOA" // 【武士道】BP6000（勝利時1ドロー）
const T_BUSHIDO_B = "TEST-CB16B-BUSHIDOB" // 【武士道】BP5000（勝利時1ドロー・2体同時誘発用 Q1426）
const T_OPP_WEAK = "TEST-CB16B-WEAK" // BP3000 バニラ
const T_OPP_SAME = "TEST-CB16B-SAME" // BP6000 バニラ
const T_OPP_STRONG = "TEST-CB16B-STRONG" // BP9000 バニラ
const T_OPP_EFFECT_IMMUNE_DESTROY = "TEST-CB16B-EFFNODEST" // BP3000「相手の効果では破壊されない」（Q1420）
const T_OPP_SPIRIT_IMMUNE = "TEST-CB16B-SPIMMUNE" // BP3000「相手のスピリットの効果を受けない」（Q1422）
const T_OPP_ON_DESTROY = "TEST-CB16B-ONDEST" // BP3000『破壊時』1ドロー（Q14641）
const T_OPP_STAY_REVIVE = "TEST-CB16B-STAYREV" // 相手のスピリットが破壊されたとき疲労状態でフィールドに残す（Q14641）
const T_BURST_DESTROY = "TEST-CB16B-BURST" // 【バースト：相手による自分のスピリット破壊後】1ドロー（Q1421）
const T_ATTACK_BLOCK_MARK = "TEST-CB16B-ATKBLK" // BP3000『アタック/ブロック時』1ドロー（Q1418）
const T_STAR = "TEST-CB14B-STAR" // 【スターアピール】
const T_ZODIAC = "TEST-CB14B-ZODIAC" // 【星座アピール】
const T_FEVER = "TEST-CB14B-FEVER" // 【フィーバーアピール】
const T_APPEAL = "TEST-CB14B-APPEAL" // 【アピール】
const T_REFLECT = "TEST-CB14B-REFLECT" // 【リフレクト���ーン】
const T_REF_ONLY = "TEST-CB14B-REFONLY" // 6キーワードを参照するだけのカード（デッキ絞り込み用）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const COST_LIMIT_NEXUS = "BS08-062" // 超時空重力炉（コスト3以下は軽減不可・Q1413）
const BS33_009 = "BS33-009" // 一騎打の間 BP+5000 を持つ既存カード（【武士道】には掛からない確認用）

registerCard({
    cardId: T_TOPGUN,
    name: "テスト・オーバーフラッグ",
    type: "spirit",
    colors: ["white"],
    cost: 5,
    reduction: ["white", "white"],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["white"],
    flash: true,
    rarity: "R",
    limited: false,
    effect: "フラッシュ【トップガン：コスト2(1)】\n手札にあるこのカードは、ブレイヴ以外の自分のスピリットがいないとき、2(1)支払って召喚できる。",
    effects: [
        {
            id: `${T_TOPGUN}-e1`,
            kind: "flashSummonFromHand",
            levels: null,
            flashEffect: true,
            keyword: "topGun",
            noOwnNonBraveSpirits: true,
            ownCost: { total: 2, reduction: ["white"] },
            payment: "normal",
        },
    ],
})

registerCard({
    cardId: T_BRAVE_SP,
    name: "テスト・ブレイヴ",
    type: "brave",
    braveKind: "normal",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "合体条件：コスト3以上",
    braveCondition: { minCost: 3 },
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    effects: [],
})

registerCard({
    cardId: T_NEXUS,
    name: "テスト・白ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_HAND_COST_UP,
    name: "テスト・手札コスト増加ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "相手の手札のスピリットカードのコストを+2する。",
    effects: [
        {
            id: `${T_HAND_COST_UP}-e1`,
            kind: "costMod",
            levels: [1],
            side: "opponent",
            fromHandOnly: true,
            beforeReduction: true,
            cardTypes: ["spirit"],
            amount: 2,
        },
    ],
})

registerCard({
    cardId: T_NO_FREE,
    name: "テスト・無償召喚禁止ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "お互い、効果でコストを支払わずにスピリット/ブレイヴカードを召喚できない。",
    effects: [
        {
            id: `${T_NO_FREE}-e1`,
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "noFreeSummonByEffect", kinds: ["spirit", "brave"], burst: "allowed" },
        },
    ],
})

registerCard({
    cardId: T_BUSHIDO_A,
    name: "テスト・マスラオ",
    type: "spirit",
    colors: ["white"],
    cost: 5,
    reduction: ["white"],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["white"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "Lv1【武士道】『自分のアタックステップ開始時』\nこのスピリットと相手のスピリット1体のBPを比べられる。\nBPが同じか低いスピリットが破壊され、相手のスピリットだけを破壊したとき、次の効果を発揮する。\n■自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_BUSHIDO_A}-e1`,
            kind: "step",
            step: "attack",
            turn: "own",
            levels: [1],
            keyword: "bushido",
            optional: true,
            action: {
                type: "ikkidachi",
                chooser: "self",
                then: { type: "draw", count: 1 },
            },
        },
    ],
})

registerCard({
    cardId: T_BUSHIDO_B,
    name: "テスト・アヘッド",
    type: "spirit",
    colors: ["white"],
    cost: 4,
    reduction: ["white"],
    family: ["MS"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["white"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "Lv1【武士道】『自分のアタックステップ開始時』\nこのスピリットと相手のスピリット1体のBPを比べられる。\nBPが同じか低いスピリットが破壊され、相手のスピリットだけを破壊したとき、次の効果を発揮する。\n■自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_BUSHIDO_B}-e1`,
            kind: "step",
            step: "attack",
            turn: "own",
            levels: [1],
            keyword: "bushido",
            optional: true,
            action: {
                type: "ikkidachi",
                chooser: "self",
                then: { type: "draw", count: 1 },
            },
        },
    ],
})

registerCard({
    cardId: T_OPP_WEAK,
    name: "テスト・相手弱スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_OPP_SAME,
    name: "テスト・相手同BPスピリット",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 6000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_OPP_STRONG,
    name: "テスト・相手強スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 9000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_OPP_EFFECT_IMMUNE_DESTROY,
    name: "テスト・効果破壊耐性スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "このスピリットは相手の効果では破壊されない。",
    effects: [
        {
            id: `${T_OPP_EFFECT_IMMUNE_DESTROY}-e1`,
            kind: "constraintGrant",
            levels: [1],
            target: "ownAll",
            constraint: { type: "indestructibleByOpponentEffect" },
        },
        {
            id: `${T_OPP_EFFECT_IMMUNE_DESTROY}-e2`,
            kind: "reviveOnDestroy",
            levels: [1],
            scope: "self",
            when: { byEffect: true },
            revived: { rested: false },
        },
    ],
})

registerCard({
    cardId: T_OPP_SPIRIT_IMMUNE,
    name: "テスト・スピリット効果耐性スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "このスピリットは相手のスピリットの効果を受けない。",
    effects: [
        {
            id: `${T_OPP_SPIRIT_IMMUNE}-e1`,
            kind: "constraintGrant",
            levels: [1],
            target: "ownAll",
            constraint: { type: "immuneToEffects", from: "opponent", against: "spirit" },
        },
    ],
})

registerCard({
    cardId: T_OPP_ON_DESTROY,
    name: "テスト・破壊時ドロー",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『このスピリットの破壊時』\n自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_OPP_ON_DESTROY}-e1`,
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_OPP_STAY_REVIVE,
    name: "テスト・武士道残存ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "破壊した相手のスピリットを疲労状態でフィールドに残す。",
    effects: [
        {
            id: `${T_OPP_STAY_REVIVE}-e1`,
            kind: "reviveOnDestroy",
            levels: [1],
            scope: "opponentAll",
            when: {},
            revived: { rested: true },
        },
    ],
})

registerCard({
    cardId: T_BURST_DESTROY,
    name: "テスト・破壊後バースト",
    type: "magic",
    colors: ["red"],
    cost: 4,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "【バースト：相手による自分のスピリット破壊後】\n自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_BURST_DESTROY}-e1`,
            kind: "burst",
            event: "ownSpiritDestroyed",
            byOpponentEffectOnly: true,
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_ATTACK_BLOCK_MARK,
    name: "テスト・アタックブロック反応",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『このスピリットのアタック/ブロック時』\n自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_ATTACK_BLOCK_MARK}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
        {
            id: `${T_ATTACK_BLOCK_MARK}-e2`,
            kind: "triggered",
            trigger: "onBlock",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_STAR,
    name: "テスト・スターアピール",
    type: "spirit",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["星麗"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "Lv1【スターアピール】『このスピリットのアタック時』\n自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_STAR}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            keyword: "starAppeal",
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_ZODIAC,
    name: "テスト・星座アピール",
    type: "spirit",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["星麗"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "Lv1【星座アピール】『このスピリットのアタック時』\n自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_ZODIAC}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            keyword: "zodiacAppeal",
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_FEVER,
    name: "テスト・フィーバーアピール",
    type: "spirit",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["星麗"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "Lv1【フィーバーアピール】『このスピリットのアタック時』\n自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_FEVER}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            keyword: "feverAppeal",
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_APPEAL,
    name: "テスト・通常アピール",
    type: "spirit",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["星麗"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "Lv1【アピール】『このスピリットのアタック時』\n自分はデッキから1枚ドローする。",
    effects: [
        {
            id: `${T_APPEAL}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1],
            keyword: "appeal",
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_REFLECT,
    name: "テスト・リフレクトムーン",
    type: "spirit",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["星麗"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["yellow"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "【チーム：リフレクトムーン】\nLv1【リフレクトムーン】",
    effects: [
        {
            id: `${T_REFLECT}-e1`,
            kind: "keyword",
            keyword: "reflectMoon",
            levels: [1],
        },
    ],
})

registerCard({
    cardId: T_REF_ONLY,
    name: "テスト・参照専用",
    type: "magic",
    colors: ["white"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "フラッシュ：\n【トップガン】/【武士道】/【スターアピール】/【星座アピール】/【フィーバーアピール】/【リフレクトムーン】を持つ自分のスピリット1体を回復させる。",
    effects: [],
})

function makeInst(cardId: string, cores = 1) {
    return createInstance(cardId, 1, cores)
}

function makeGame(): GameState {
    return createGame("part2483", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
}

function setupFlash(turnPlayer: PlayerId = "p2"): GameState {
    const s = makeGame()
    s.turnPlayer = turnPlayer
    s.phase = "attack"
    const atk = makeInst(T_OPP_WEAK, 1)
    atk.isRested = true
    s.players[turnPlayer].field.spirits = [atk]
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.battle = { attackerInstanceId: atk.instanceId, blockerInstanceId: null, directed: false }
    return s
}

console.log("=== 1. 【トップガン】（フラッシュ／メイン・条件・Q1409〜Q1415・summonedBy） ===")
{
    // 1a. フラッシュタイミング：0体OK・フィールドのコアから支払い可（リザーブ限定でない・Q1409）・summonedBy:"topGun"
    const s = setupFlash("p2")
    s.players.p1.hand = [T_TOPGUN]
    s.players.p1.reserve = 0
    const nx = makeInst(T_NEXUS, 2) // 白軽減1 → コスト2(1)=1、維持1で計2コアをネクサスから払う
    s.players.p1.field.nexuses = [nx]
    const costInfo = summonCostWithPrelude(s, "p1", T_TOPGUN, undefined, { flashSummonEffectId: `${T_TOPGUN}-e1` })
    assert(costInfo === 1, `トップガン独自コスト2(1)=1が効く (got ${costInfo})`)
    const res = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 1,
        paySources: [{ instanceId: nx.instanceId, count: 2 }],
        mode: { kind: "flashSummon", effectId: `${T_TOPGUN}-e1` },
    })
    assert(res === null, `フラッシュでフィールドから支払って【トップガン】召喚できる: ${res ?? ""}`)
    assert(s.players.p1.field.spirits.length === 1, "スピリットが召喚された")
    assert(s.players.p1.field.spirits[0]!.summonedBy === "topGun", `summonedBy が "topGun" (got ${s.players.p1.field.spirits[0]!.summonedBy})`)
    assert(spiritHasKeyword(s, "p1", s.players.p1.field.spirits[0]!, "topGun"), "召喚後に【トップガン】を持つと判定される")

    // 1b. 条件：スピリット状態のブレイヴだけならOK（Q1409）、ネクサスだけならOK（Q1414）、通常スピリットがいると不可
    const sBrave = setupFlash("p2")
    sBrave.players.p1.hand = [T_TOPGUN]
    sBrave.players.p1.reserve = 3
    sBrave.players.p1.field.spirits = [makeInst(T_BRAVE_SP, 1)]
    const rBrave = handleAction(sBrave, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 1,
        mode: { kind: "flashSummon", effectId: `${T_TOPGUN}-e1` },
    })
    assert(rBrave === null, `スピリット状態のブレイヴだけなら【トップガン】可（Q1409）: ${rBrave ?? ""}`)

    const sBlock = setupFlash("p2")
    sBlock.players.p1.hand = [T_TOPGUN]
    sBlock.players.p1.reserve = 5
    sBlock.players.p1.field.spirits = [makeInst(VANILLA, 1)]
    const rBlock = handleAction(sBlock, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 1,
        mode: { kind: "flashSummon", effectId: `${T_TOPGUN}-e1` },
    })
    assert(rBlock !== null, "ブレイヴ以外の自分のスピリットがいるときは【トップガン】不可")

    // 1c. メインステップでも使える（Q1415）。通常召喚は本来のコスト5のまま
    const sMain = makeGame()
    sMain.turnPlayer = "p1"
    sMain.phase = "main"
    sMain.players.p1.hand = [T_TOPGUN]
    sMain.players.p1.reserve = 3 // コスト5の通常召喚は払えないが、トップガン(2+維持1=3)は払える
    assert(flashSummonOwnCost(sMain, "p1", T_TOPGUN) === undefined, "メインステップで effectId なしなら ownCost を返さない")
    assert(flashSummonOwnCost(sMain, "p1", T_TOPGUN, "hand", `${T_TOPGUN}-e1`)?.total === 2, "メインステップで effectId 付きなら ownCost 2 を返す")
    assert(effectiveCost(sMain, "p1", getCard(T_TOPGUN)) === 5, "メインステップ通常召喚は本来のコスト5")
    assert(summonCostWithPrelude(sMain, "p1", T_TOPGUN, undefined, { flashSummonEffectId: `${T_TOPGUN}-e1` }) === 2, "メインステップ【トップガン】は独自コスト2")
    const rMain = handleAction(sMain, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 1,
        mode: { kind: "flashSummon", effectId: `${T_TOPGUN}-e1` },
    })
    assert(rMain === null, `メインステップでも【トップガン】召喚できる（Q1415）: ${rMain ?? ""}`)
    assert(sMain.players.p1.field.spirits[0]!.summonedBy === "topGun", "メインステップでも summonedBy が topGun")

    // 1d. Q1410：手札のコスト増加は【トップガン】の独自コストに掛からない（通常召喚には掛かる）
    const sQ1410 = makeGame()
    sQ1410.turnPlayer = "p1"
    sQ1410.phase = "main"
    sQ1410.players.p1.hand = [T_TOPGUN]
    sQ1410.players.p2.field.nexuses = [makeInst(T_HAND_COST_UP, 0)]
    const normalQ1410 = effectiveCost(sQ1410, "p1", getCard(T_TOPGUN))
    assert(normalQ1410 === 7, `通常召喚は手札コスト+2が掛かり7になる (got ${normalQ1410})`)
    assert(summonCostWithPrelude(sQ1410, "p1", T_TOPGUN, undefined, { flashSummonEffectId: `${T_TOPGUN}-e1` }) === 2, "【トップガン】は手札コスト+2が掛からず2のまま（Q1410）")

    // 1e. Q1411：コストを支払う召喚なので「コストを支払わずに召喚できない」で止まらない
    const sQ1411 = setupFlash("p2")
    sQ1411.players.p1.hand = [T_TOPGUN]
    sQ1411.players.p1.reserve = 3
    sQ1411.players.p2.field.nexuses = [makeInst(T_NO_FREE, 0)]
    const rQ1411 = handleAction(sQ1411, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 1,
        mode: { kind: "flashSummon", effectId: `${T_TOPGUN}-e1` },
    })
    assert(rQ1411 === null, `無償召喚禁止では【トップガン】は止まらない（Q1411）: ${rQ1411 ?? ""}`)

    // 1f. Q1413：BS08-062 超時空重力炉（コスト3以下は軽減不可）はカード本来のコスト5で見るため、独自コスト2(1)でも軽減1が効いて1になる
    const sQ1413 = setupFlash("p2")
    sQ1413.players.p1.hand = [T_TOPGUN]
    sQ1413.players.p1.field.nexuses = [makeInst(T_NEXUS, 0)]
    sQ1413.players.p2.field.nexuses = [makeInst(COST_LIMIT_NEXUS, 0)]
    const cQ1413 = summonCostWithPrelude(sQ1413, "p1", T_TOPGUN, undefined, { flashSummonEffectId: `${T_TOPGUN}-e1` })
    assert(cQ1413 === 1, `BS08-062 は本来のコスト5で見るため独自コスト2(1)の軽減が効き1になる（Q1413, got ${cQ1413}）`)

    // 1g. フラッシュ効果封じ（timedFlashLocked）はメインステップでも【トップガン】を止める
    const sLock = makeGame()
    sLock.turnPlayer = "p1"
    sLock.phase = "main"
    sLock.players.p1.hand = [T_TOPGUN]
    sLock.players.p1.reserve = 3
    sLock.timedEffects.push({
        id: "lock-flash",
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        content: [{ type: "battleLock", lock: "allFlash" }],
        until: "endOfTurn",
        sourceCardId: VANILLA,
        sourceType: "spirit",
        sourceColors: ["red"],
    } as never)
    const rLock = handleAction(sLock, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 1,
        mode: { kind: "flashSummon", effectId: `${T_TOPGUN}-e1` },
    })
    assert(rLock !== null, "フラッシュ効果封じ中はメインステップでも【トップガン】不可")
    assert(!handUsageOptions(sLock, "p1", 0).some((o) => o.kind === "summon" && o.mode.kind === "flashSummon" && o.usable), "UI側もフラッシュ効果封じ中は【トップガン】不可")
}

console.log("=== 2. 【武士道】（chooser:self・勝敗相打ち・Q1416〜Q1426・Q14641・一騎打と別枠） ===")
{
    // 2a-b. 勝利（自分指定→相手だけ破壊→追加効果1ドロー・お互い疲労せず・アタック/ブロック時出ない Q1416〜Q1418）
    const sWin = makeGame()
    sWin.interactiveTargets = true
    sWin.turnPlayer = "p1"
    sWin.phase = "attack"
    const mySp = makeInst(T_BUSHIDO_A, 1) // BP6000
    const oppAtkBlk = makeInst(T_ATTACK_BLOCK_MARK, 1) // BP3000
    const oppOther = makeInst(T_OPP_STRONG, 1) // BP9000（2体置いて chooser:self の選択待ちを確かめる）
    sWin.players.p1.field.spirits = [mySp]
    sWin.players.p2.field.spirits = [oppAtkBlk, oppOther]
    sWin.players.p1.deck = [VANILLA, VANILLA]
    sWin.players.p2.deck = [VANILLA, VANILLA]
    const p1HandBefore = sWin.players.p1.hand.length
    const p2HandBefore = sWin.players.p2.hand.length
    fireStepTriggers(sWin, "attack")
    assert(sWin.pendingChoice?.kind === "option" && sWin.pendingChoice.confirm === true && sWin.pendingChoice.pid === "p1", "武士道の任意確認がp1に出る")
    assert(handleAction(sWin, "p1", { type: "resolveChoice", option: sWin.pendingChoice!.options![0]! }) === null, "武士道の任意確認を承諾")
    assert(sWin.pendingChoice?.kind === "target" && sWin.pendingChoice.pid === "p1", "chooser:self なのでp1が相手のスピリットを指定する")
    assert(handleAction(sWin, "p1", { type: "resolveChoice", instanceId: oppAtkBlk.instanceId }) === null, "対象選択を解決")
    assert(sWin.pendingChoice === null, "選択がすべて完了")
    assert(sWin.players.p1.field.spirits.length === 1 && !mySp.isRested, "自分のスピリットは残り疲労しない（Q1417）")
    assert(sWin.players.p2.field.spirits.length === 1 && sWin.players.p2.field.spirits[0]!.instanceId === oppOther.instanceId, "選んだ相手のスピリットだけ破壊された")
    assert(sWin.players.p1.hand.length === p1HandBefore + 1, "相手だけ破壊したので追加効果（1ドロー）が発揮した")
    assert(sWin.players.p2.hand.length === p2HandBefore, "バトルではないので相手のブロック時効果は出ない（Q1418）")

    // 2b. 相打ち（同BP→両方破壊・追加効果は出ない）＆ 負け（相手BP高→自分だけ破壊・破壊後バースト発動可 Q1421）
    const sTie = makeGame()
    sTie.turnPlayer = "p1"
    sTie.phase = "attack"
    sTie.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1)] // BP6000
    sTie.players.p2.field.spirits = [makeInst(T_OPP_SAME, 1)] // BP6000
    sTie.players.p1.deck = [VANILLA]
    const tieHand = sTie.players.p1.hand.length
    fireStepTriggers(sTie, "attack")
    assert(sTie.players.p1.field.spirits.length === 0 && sTie.players.p2.field.spirits.length === 0, "同BP相打ちで両方破壊")
    assert(sTie.players.p1.hand.length === tieHand, "相打ちでは追加効果（相手だけ破壊時）は発揮しない")

    const sLose = makeGame()
    sLose.turnPlayer = "p1"
    sLose.phase = "attack"
    sLose.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1)] // BP6000
    sLose.players.p1.burst = T_BURST_DESTROY
    sLose.players.p1.deck = [VANILLA, VANILLA]
    sLose.players.p2.field.spirits = [makeInst(T_OPP_STRONG, 1)] // BP9000
    const loseHand = sLose.players.p1.hand.length
    fireStepTriggers(sLose, "attack")
    assert(sLose.players.p1.field.spirits.length === 0 && sLose.players.p2.field.spirits.length === 1, "負けで自分だけ破壊")
    assert(sLose.players.p1.burst === null && sLose.players.p1.hand.length === loseHand + 1, "武士道で破壊されても相手による破壊後バーストが発動する（Q1421）")

    // 2c. Q1419・Q1420（効果破壊耐性を貫通し、効果破壊限定の復活も出ない）
    const sEffImm = makeGame()
    sEffImm.turnPlayer = "p1"
    sEffImm.phase = "attack"
    sEffImm.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1)]
    sEffImm.players.p2.field.spirits = [makeInst(T_OPP_EFFECT_IMMUNE_DESTROY, 1)]
    sEffImm.players.p1.deck = [VANILLA]
    fireStepTriggers(sEffImm, "attack")
    assert(sEffImm.players.p2.field.spirits.length === 0, "BP比べ破壊なので効果破壊耐性も効果破壊限定復活も貫通して破壊する（Q1419・Q1420）")

    // 2c. Q1422（相手のスピリットの効果を受けない相手は指定できない）
    const sSpImm = makeGame()
    sSpImm.turnPlayer = "p1"
    sSpImm.phase = "attack"
    sSpImm.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1)]
    sSpImm.players.p2.field.spirits = [makeInst(T_OPP_SPIRIT_IMMUNE, 1)]
    fireStepTriggers(sSpImm, "attack")
    assert(sSpImm.players.p2.field.spirits.length === 1, "スピリット効果耐性のある相手は武士道で指定できない（Q1422）")

    // 2c. Q1424・Q1425（自分が疲労中でも発揮でき、相手の疲労状態も指定できる）
    const sRested = makeGame()
    sRested.turnPlayer = "p1"
    sRested.phase = "attack"
    const myRested = makeInst(T_BUSHIDO_A, 1)
    myRested.isRested = true
    const oppRested = makeInst(T_OPP_WEAK, 1)
    oppRested.isRested = true
    sRested.players.p1.field.spirits = [myRested]
    sRested.players.p2.field.spirits = [oppRested]
    sRested.players.p1.deck = [VANILLA]
    fireStepTriggers(sRested, "attack")
    assert(sRested.players.p2.field.spirits.length === 0, "疲労中でも発揮でき、疲労状態の相手も指定して破壊できる（Q1424・Q1425）")

    // 2d. 【一騎打】としては扱わない（キーワード判定 & BS33-009 の duringIkkidachi BP+ が掛からない）
    const sNotIkki = makeGame()
    sNotIkki.turnPlayer = "p1"
    sNotIkki.phase = "attack"
    const bushidoSp = makeInst(T_BUSHIDO_A, 1) // BP6000
    const bs33_009 = makeInst(BS33_009, 1) // 一騎打の間 BP+5000
    sNotIkki.players.p1.field.spirits = [bushidoSp, bs33_009]
    sNotIkki.players.p2.field.spirits = [makeInst(T_OPP_STRONG, 1)] // BP9000（+5000が掛かれば勝つが、掛からないので負ける）
    assert(spiritHasKeyword(sNotIkki, "p1", bushidoSp, "bushido"), "spiritHasKeyword で bushido は true")
    assert(!spiritHasKeyword(sNotIkki, "p1", bushidoSp, "ikkidachi"), "spiritHasKeyword で ikkidachi は false（別枠）")
    fireStepTriggers(sNotIkki, "attack")
    assert(!sNotIkki.players.p1.field.spirits.some((x) => x.instanceId === bushidoSp.instanceId), "武士道には duringIkkidachi のBP+が掛からずBP6000 vs 9000で破壊される")

    // 2e. Q1426：2体の【武士道】同時誘発はターンプレイヤーが解決順を選ぶ
    const sTwo = makeGame()
    sTwo.interactiveTargets = true
    sTwo.turnPlayer = "p1"
    sTwo.phase = "attack"
    sTwo.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1), makeInst(T_BUSHIDO_B, 1)]
    sTwo.players.p2.field.spirits = [makeInst(T_OPP_WEAK, 1)]
    sTwo.players.p1.deck = [VANILLA, VANILLA]
    fireStepTriggers(sTwo, "attack")
    assert(sTwo.pendingChoice?.kind === "option" && sTwo.pendingChoice.pid === "p1" && (sTwo.pendingChoice.options?.length ?? 0) === 2, "2体の武士道同時誘発でp1に順番選択が出る（Q1426）")

    // 2f. Q14641：破壊した相手を疲労状態で残す効果と相手の破壊時効果が同時に出、ターンプレイヤーが順を選ぶ
    //   ケースA：先に「残す」を選ぶ → 相手スピリットは疲労状態で残り、相手の破壊時効果は出ない
    const sStayFirst = makeGame()
    sStayFirst.interactiveTargets = true
    sStayFirst.turnPlayer = "p1"
    sStayFirst.phase = "attack"
    sStayFirst.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1)]
    sStayFirst.players.p1.field.nexuses = [makeInst(T_OPP_STAY_REVIVE, 0)]
    const oppDestA = makeInst(T_OPP_ON_DESTROY, 1)
    sStayFirst.players.p2.field.spirits = [oppDestA]
    sStayFirst.players.p1.deck = [VANILLA, VANILLA]
    sStayFirst.players.p2.deck = [VANILLA, VANILLA]
    const p2HandA = sStayFirst.players.p2.hand.length
    fireStepTriggers(sStayFirst, "attack")
    let sawOrderA = false
    drainChoices(sStayFirst, (c) => {
        if (c.kind === "option" && c.confirm) return { option: c.options![0]! }
        if (c.kind === "target") return { instanceId: oppDestA.instanceId }
        if (c.kind === "option" && !c.confirm) {
            const opts = c.options ?? []
            const stayOpt = opts.find((o) => o.includes("残存") || o.includes("残す"))
            if (stayOpt !== undefined) {
                sawOrderA = true
                assert(opts.some((o) => o.includes("破壊時")), `Q14641: 残す効果と破壊時効果が同じ列に並ぶ (${opts.join(", ")})`)
                return { option: stayOpt }
            }
            return { option: opts[0]! }
        }
        return {}
    })
    assert(sawOrderA, "Q14641: ターンプレイヤーに順番選択が出た")
    assert(sStayFirst.players.p2.field.spirits.length === 1 && oppDestA.isRested, "Q14641(A): 相手スピリットが疲労状態でフィールドに残った")
    assert(sStayFirst.players.p2.hand.length === p2HandA, "Q14641(A): 先に残したので相手の破壊時効果は発揮しなかった")

    //   ケースB：先に「相手の破壊時効果」を選ぶ → 破壊時効果が発揮してから疲労状態で残る
    const sDestFirst = makeGame()
    sDestFirst.interactiveTargets = true
    sDestFirst.turnPlayer = "p1"
    sDestFirst.phase = "attack"
    sDestFirst.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1)]
    sDestFirst.players.p1.field.nexuses = [makeInst(T_OPP_STAY_REVIVE, 0)]
    const oppDestB = makeInst(T_OPP_ON_DESTROY, 1)
    sDestFirst.players.p2.field.spirits = [oppDestB]
    sDestFirst.players.p1.deck = [VANILLA, VANILLA]
    sDestFirst.players.p2.deck = [VANILLA, VANILLA]
    const p2HandB = sDestFirst.players.p2.hand.length
    fireStepTriggers(sDestFirst, "attack")
    drainChoices(sDestFirst, (c) => {
        if (c.kind === "option" && c.confirm) return { option: c.options![0]! }
        if (c.kind === "target") return { instanceId: oppDestB.instanceId }
        if (c.kind === "option" && !c.confirm) {
            const opts = c.options ?? []
            const destOpt = opts.find((o) => o.includes("破壊時"))
            if (destOpt !== undefined) return { option: destOpt }
            return { option: opts[0]! }
        }
        return {}
    })
    assert(sDestFirst.players.p2.field.spirits.length === 1 && oppDestB.isRested, "Q14641(B): 破壊時効果の後に疲労状態でフィールドに残った")
    assert(sDestFirst.players.p2.hand.length === p2HandB + 1, "Q14641(B): 先に選んだ相手の破壊時効果（1ドロー）が発揮した")
}

console.log("=== 3. アピール3種（starAppeal/zodiacAppeal/feverAppeal）＋reflectMoon の区別 ===")
{
    const s = makeGame()
    const spStar = makeInst(T_STAR, 1)
    const spZodiac = makeInst(T_ZODIAC, 1)
    const spFever = makeInst(T_FEVER, 1)
    const spAppeal = makeInst(T_APPEAL, 1)
    const spReflect = makeInst(T_REFLECT, 1)
    s.players.p1.field.spirits = [spStar, spZodiac, spFever, spAppeal, spReflect]

    const pairs: [typeof spStar, Keyword][] = [
        [spStar, "starAppeal"],
        [spZodiac, "zodiacAppeal"],
        [spFever, "feverAppeal"],
        [spAppeal, "appeal"],
        [spReflect, "reflectMoon"],
    ]
    for (const [inst, expected] of pairs) {
        for (const [, kw] of pairs) {
            const gotSp = spiritHasKeyword(s, "p1", inst, kw)
            const gotCard = ownedKeywordsOf(getCard(inst.cardId)).has(kw)
            const gotMatch = matchesTarget(s, "p1", inst, { keyword: kw })
            assert(gotSp === (kw === expected), `spiritHasKeyword(${inst.cardId}, ${kw}) === ${kw === expected}`)
            assert(gotCard === (kw === expected), `ownedKeywordsOf(${inst.cardId}, ${kw}) === ${kw === expected}`)
            assert(gotMatch === (kw === expected), `matchesTarget(${inst.cardId}, ${kw}) === ${kw === expected}`)
        }
    }
}

console.log("=== 4. 画面（手札ボタン・効果の札・デッキ絞り込み） ===")
{
    // 4a. 手札ボタン（handUsageOptions）：フラッシュでもメインでも「トップガンで召喚する」＋独自コストが出る
    const sFlash = setupFlash("p2")
    sFlash.players.p1.hand = [T_TOPGUN]
    sFlash.players.p1.reserve = 3
    const flashOpts = handUsageOptions(viewFor(sFlash, { kind: "player", pid: "p1" }), "p1", 0)
    const flashTg = flashOpts.find((o) => o.kind === "summon" && o.mode.kind === "flashSummon")
    assert(flashTg !== undefined && flashTg.usable && flashTg.cost === 2 && flashTg.label.includes("トップガン"), `フラッシュUIボタンOK (${JSON.stringify(flashTg)})`)

    const sMain = makeGame()
    sMain.turnPlayer = "p1"
    sMain.phase = "main"
    sMain.players.p1.hand = [T_TOPGUN]
    sMain.players.p1.reserve = 3
    const mainOpts = handUsageOptions(viewFor(sMain, { kind: "player", pid: "p1" }), "p1", 0)
    const mainTg = mainOpts.find((o) => o.kind === "summon" && o.mode.kind === "flashSummon")
    const mainNormal = mainOpts.find((o) => o.kind === "summon" && o.mode.kind === "normal")
    assert(mainTg !== undefined && mainTg.usable && mainTg.cost === 2 && mainTg.label.includes("トップガン"), `メインUIにトップガンボタンが出る (${JSON.stringify(mainTg)})`)
    assert(mainNormal !== undefined && !mainNormal.usable && mainNormal.cost === 5, "メインUIに通常召喚（コスト5）も別ボタンで出る")

    // 4b. 効果の名前の札・VFX検出・デッキ絞り込み（全6キーワード）
    const expectedLabels: [Keyword, string, string][] = [
        ["topGun", "トップガン", T_TOPGUN],
        ["bushido", "武士道", T_BUSHIDO_A],
        ["starAppeal", "スターアピール", T_STAR],
        ["zodiacAppeal", "星座アピール", T_ZODIAC],
        ["feverAppeal", "フィーバーアピール", T_FEVER],
        ["reflectMoon", "リフレクトムーン", T_REFLECT],
    ]
    const allTestCards = [T_TOPGUN, T_BUSHIDO_A, T_STAR, T_ZODIAC, T_FEVER, T_REFLECT, T_REF_ONLY].map((id) => getCard(id))
    const mentioned = buildMentionedKeywords(allTestCards)
    for (const [kw, label, cardId] of expectedLabels) {
        assert(KEYWORDS[kw].label === label, `KEYWORDS.${kw}.label === ${label}`)
        assert(keywordFilterLabel(kw) === label, `keywordFilterLabel(${kw}) === ${label}`)
        assert(effectBadgeKind(label) === "keyword", `effectBadgeKind(${label}) === "keyword"`)
        assert(detectKeywordFromText(`【${label}】`) === kw, `detectKeywordFromText("【${label}】") === ${kw}`)
        const c = getCard(cardId)
        assert(ownedKeywordsOf(c).has(kw), `ownedKeywordsOf(${cardId}) に ${kw} が入る`)
        assert(matchesKeywordFilter(c, new Set([kw]), mentioned.get(c.cardId), true, false), `ビルダー絞り込み（持つ）で ${cardId} がヒット`)
        assert(mentioned.get(T_REF_ONLY)?.has(kw) === true, `参照のみのカードが mentioned(${kw}) に入る`)
    }
}

console.log("=== 5. CPU（【トップガン】フラッシュ＆メイン・【武士道】勝てる相手がいるときだけ使用） ===")
{
    // 5a. CPU がフラッシュで【トップガン】を使う
    const sAiFlash = setupFlash("p2")
    sAiFlash.players.p1.hand = [T_TOPGUN]
    sAiFlash.players.p1.reserve = 3
    const actedFlash = pumpAiSync(sAiFlash, "p1", 10)
    assert(actedFlash > 0 && sAiFlash.players.p1.field.spirits.some((sp) => sp.cardId === T_TOPGUN && sp.summonedBy === "topGun"), "CPUがフラッシュで【トップガン】召喚を使った")

    // 5b. CPU がメインステップで【トップガン】を使う（通常コスト5は払えないが独自コスト2は払える）
    const sAiMain = makeGame()
    sAiMain.turnPlayer = "p1"
    sAiMain.phase = "main"
    sAiMain.players.p1.hand = [T_TOPGUN]
    sAiMain.players.p1.reserve = 3
    const actedMain = pumpAiSync(sAiMain, "p1", 10)
    assert(actedMain > 0 && sAiMain.players.p1.field.spirits.some((sp) => sp.cardId === T_TOPGUN && sp.summonedBy === "topGun"), "CPUがメインステップで【トップガン】召喚を使った")

    // 5c. CPU の【武士道】：BPが低い相手がいるとき使う＆勝てる相手を選ぶ
    const sAiWin = makeGame()
    sAiWin.interactiveTargets = true
    sAiWin.turnPlayer = "p1"
    sAiWin.phase = "attack"
    sAiWin.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1)] // BP6000
    const weak = makeInst(T_OPP_WEAK, 1) // BP3000
    const strong = makeInst(T_OPP_STRONG, 1) // BP9000
    sAiWin.players.p2.field.spirits = [strong, weak]
    sAiWin.players.p1.deck = [VANILLA]
    fireStepTriggers(sAiWin, "attack")
    assert(sAiWin.pendingChoice?.kind === "option" && sAiWin.pendingChoice.confirm === true, "確認待ちが出ている")
    const confirmAct = decideAiAction(sAiWin, "p1")?.action
    assert(confirmAct !== undefined && confirmAct.type === "resolveChoice" && confirmAct.option !== undefined, "BPが低い相手がいるのでCPUは【武士道】を使う")
    assert(handleAction(sAiWin, "p1", confirmAct!) === null, "CPUの確認選択が通る")
    assert(sAiWin.pendingChoice?.kind === "target", "対象選択が出ている")
    const targetAct = decideAiAction(sAiWin, "p1")?.action
    assert(targetAct !== undefined && targetAct.type === "resolveChoice" && targetAct.instanceId === weak.instanceId, "CPUはBPが低い相手（勝てる対象）を選ぶ")

    // 5d. CPU の【武士道】：同じBPまたは高いBPの相手しかいないときは使わない
    for (const oppCardId of [T_OPP_SAME, T_OPP_STRONG, T_OPP_SPIRIT_IMMUNE]) {
        const sAiNo = makeGame()
        sAiNo.interactiveTargets = true
        sAiNo.turnPlayer = "p1"
        sAiNo.phase = "attack"
        sAiNo.players.p1.field.spirits = [makeInst(T_BUSHIDO_A, 1)] // BP6000
        sAiNo.players.p2.field.spirits = [makeInst(oppCardId, 1)]
        fireStepTriggers(sAiNo, "attack")
        assert(sAiNo.pendingChoice?.kind === "option" && sAiNo.pendingChoice.confirm === true, `確認待ちが出ている (${oppCardId})`)
        const act = decideAiAction(sAiNo, "p1")?.action
        assert(act !== undefined && act.type === "resolveChoice" && act.option === undefined, `勝てる対象がいないときCPUは【武士道】を使わない (${oppCardId})`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2483）")
