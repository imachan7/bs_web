// smoke パート2083（CB05 u05 残り7枚：data/cards/CB05-u05.json）
// 対象: CB05-027 / CB05-030 / CB05-043 / CB05-055 / CB05-057 / CB05-059 / CB05-X05
// 設計参照: docs/design/CB05_PARTS.md / docs/design/CB05_PLAN.md / docs/design/CB05_QA.md
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    handleAction,
    refreshLevelAsOverrides,
    summary,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, KourinMode } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { canKourinOnto } from "../../shared/rules/kourin"
import { handCardBanned } from "../../shared/rules/constraints"
import { instColors } from "../../shared/rules/level"
import { countSymbols } from "../../shared/rules/symbols"

const AS_PRINTED: KourinMode = { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "asPrinted" }

const D_VANILLA = "ZTEST2083-VANILLA"
const D_GREEN_NEXUS = "ZTEST2083-GREEN-NEXUS"
const D_PURPLE_NEXUS = "ZTEST2083-PURPLE-NEXUS"
const D_GP_NEXUS = "ZTEST2083-GP-NEXUS"
const D_GREEN_AS_RED_NEXUS = "ZTEST2083-GREEN-AS-RED-NEXUS"
const D_KANZEN = "ZTEST2083-KANZEN"
const D_WHITE_KANZEN = "ZTEST2083-WHITE-KANZEN"
const D_ARMOR = "ZTEST2083-ARMOR"
const D_FREE_SUMMON_MAGIC = "ZTEST2083-FREE-SUMMON"
const D_BURST_SUMMON = "ZTEST2083-BURST-SUMMON"
const D_COST4 = "ZTEST2083-COST4"
const D_COST5 = "ZTEST2083-COST5"
const D_COST6 = "ZTEST2083-COST6"
const D_COST8 = "ZTEST2083-COST8"
const D_LV3_OPP = "ZTEST2083-LV3-OPP"
const D_LV2_NEXUS = "ZTEST2083-LV2-NEXUS"
const D_SHINKOURIN = "ZTEST2083-SHINKOURIN"
const D_TRASH_KOURIN = "ZTEST2083-TRASH-KOURIN"
const D_IMMUNE_HOST = "ZTEST2083-IMMUNE-HOST"
const D_HAND_IMMUNE_NEXUS = "ZTEST2083-HAND-IMMUNE-NEXUS"
const D_GB_SPIRIT = "ZTEST2083-GB-SPIRIT"
const D_GREEN_ONLY_SPIRIT = "ZTEST2083-GREEN-ONLY"
const D_SIX_MEISHU = "ZTEST2083-SIX-MEISHU"
const D_TWO_MEISHU = "ZTEST2083-TWO-MEISHU"
const D_SIX_NON_MEISHU = "ZTEST2083-SIX-NON-MEISHU"
const D_DESTROY_MAGIC = "ZTEST2083-DESTROY-MAGIC"
const D_KURAMON = "ZTEST2083-KURAMON"
const D_OTHER_OPENER = "ZTEST2083-OTHER-OPENER"
const D_BLUE_C7 = "ZTEST2083-BLUE-C7"
const D_GREEN_C7 = "ZTEST2083-GREEN-C7"
const D_GB_C7 = "ZTEST2083-GB-C7"
const D_SIX_C7 = "ZTEST2083-SIX-C7"
const D_GREEN_BRAVE = "ZTEST2083-GREEN-BRAVE"
const D_OPP_ULT = "ZTEST2083-OPP-ULT"

function mkSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp: number,
    effects: CardData["effects"] = [],
    levels?: CardData["levels"],
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: levels ?? [{ level: 1, cores: 1, bp }],
        symbol: [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

function mkNexus(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    effects: CardData["effects"] = [],
): CardData {
    return {
        cardId,
        name,
        type: "nexus",
        nexusKind: "normal",
        colors,
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 1, bp: 0 }],
        symbol: [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

function registerDummyCards(): void {
    const dummies: CardData[] = [
        mkSpirit(D_VANILLA, "テストバニラ", ["red"], 2, ["地竜"], 2000),
        mkNexus(D_GREEN_NEXUS, "緑単ネクサス", ["green"]),
        mkNexus(D_PURPLE_NEXUS, "紫単ネクサス", ["purple"]),
        mkNexus(D_GP_NEXUS, "緑紫2色ネクサス", ["green", "purple"]),
        mkNexus(D_GREEN_AS_RED_NEXUS, "赤付与緑ネクサス", ["green"], [
            { id: `${D_GREEN_AS_RED_NEXUS}-e1`, kind: "colorAs", levels: [1, 2], colors: ["red"] },
        ]),
        mkSpirit(D_KANZEN, "テスト完全体", ["green"], 6, ["完全体"], 6000),
        mkSpirit(D_WHITE_KANZEN, "テスト白完全体", ["white"], 6, ["完全体"], 6000),
        mkSpirit(D_ARMOR, "テストアーマー体", ["red"], 4, ["アーマー体"], 4000),
        {
            cardId: D_FREE_SUMMON_MAGIC,
            name: "無償召喚マジック",
            type: "magic",
            colors: ["red"],
            cost: 0,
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
                    id: `${D_FREE_SUMMON_MAGIC}-e1`,
                    kind: "magic",
                    timing: "main",
                    action: {
                        type: "moveCards",
                        from: "hand",
                        dest: "summon",
                        pay: "free",
                        count: 1,
                        pick: { cardType: "spirit" },
                    },
                },
            ],
        },
        mkSpirit(D_BURST_SUMMON, "バースト召喚テスト", ["red"], 5, ["地竜"], 5000, [
            {
                id: `${D_BURST_SUMMON}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "summon", from: "burst" },
            },
        ]),
        mkSpirit(D_COST4, "コスト4スピリット", ["red"], 4, ["地竜"], 4000),
        mkSpirit(D_COST5, "コスト5スピリット", ["red"], 5, ["地竜"], 5000),
        mkSpirit(D_COST6, "コスト6スピリット", ["red"], 6, ["地竜"], 6000),
        mkSpirit(D_COST8, "コスト8スピリット", ["red"], 8, ["地竜"], 8000),
        mkSpirit(D_LV3_OPP, "相手Lv3スピリット", ["red"], 5, ["地竜"], 5000, [], [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 2, bp: 5000 },
            { level: 3, cores: 3, bp: 8000 },
        ]),
        mkNexus(D_LV2_NEXUS, "Lv2扱いネクサス", ["yellow"], [
            { id: `${D_LV2_NEXUS}-e1`, kind: "levelAs", levels: [1, 2], target: "ownSpiritsAll", treatAs: 2 },
        ]),
        mkSpirit(D_SHINKOURIN, "神煌臨テスト", ["red"], 6, ["皇獣"], 6000, [
            {
                id: `${D_SHINKOURIN}-e1`,
                kind: "kourin",
                from: ["hand"],
                kourinKind: { type: "god", coreTo: "ownSpirit" },
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { cost: { min: 4 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
        ]),
        mkSpirit(D_TRASH_KOURIN, "トラッシュ煌臨テスト", ["purple"], 6, ["呪鬼"], 6000, [
            {
                id: `${D_TRASH_KOURIN}-e1`,
                kind: "kourin",
                from: ["hand", "trash"],
                kourinKind: "normal",
                levels: null,
                soul: "trash",
                onto: "spirit",
                filter: { cost: { min: 4 } },
                window: { phase: "attack", turn: "both", timing: "flash" },
            },
        ]),
        mkSpirit(D_IMMUNE_HOST, "紫耐性スピリット", ["white"], 5, ["武装"], 5000, [
            { id: `${D_IMMUNE_HOST}-e1`, kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["purple"] },
        ]),
        mkNexus(D_HAND_IMMUNE_NEXUS, "手札耐性ネクサス", ["white"], [
            {
                id: `${D_HAND_IMMUNE_NEXUS}-e1`,
                kind: "globalConstraint",
                levels: [1, 2],
                constraint: { type: "handImmuneForPid", includeNexus: true },
            },
        ]),
        mkSpirit(D_GB_SPIRIT, "緑青スピリット", ["green", "blue"], 5, ["完全体"], 5000),
        mkSpirit(D_GREEN_ONLY_SPIRIT, "緑単スピリット", ["green"], 5, ["完全体"], 5000),
        mkSpirit(D_SIX_MEISHU, "6色冥主スピリット", ["red", "purple", "green", "white", "yellow", "blue"], 7, ["冥主"], 8000),
        mkSpirit(D_TWO_MEISHU, "2色冥主スピリット", ["purple", "blue"], 6, ["冥主"], 6000),
        mkSpirit(D_SIX_NON_MEISHU, "6色非冥主スピリット", ["red", "purple", "green", "white", "yellow", "blue"], 7, ["究極体"], 8000),
        {
            cardId: D_DESTROY_MAGIC,
            name: "破壊マジック",
            type: "magic",
            colors: ["red"],
            cost: 0,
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
                    id: `${D_DESTROY_MAGIC}-e1`,
                    kind: "magic",
                    timing: "main",
                    action: { type: "destroy", count: 1 },
                },
            ],
        },
        mkSpirit(D_KURAMON, "クラモン", ["purple"], 1, ["幼年期"], 1000, [
            {
                id: `${D_KURAMON}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: {
                    type: "sequence",
                    keepScope: true,
                    actions: [
                        { type: "revealOpen", count: 2 },
                        { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
                    ],
                },
            },
        ]),
        mkSpirit(D_OTHER_OPENER, "別名オープン", ["purple"], 1, ["幼年期"], 1000, [
            {
                id: `${D_OTHER_OPENER}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: {
                    type: "sequence",
                    keepScope: true,
                    actions: [
                        { type: "revealOpen", count: 2 },
                        { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
                    ],
                },
            },
        ]),
        mkSpirit(D_BLUE_C7, "青単コスト7", ["blue"], 7, ["究極体"], 7000),
        mkSpirit(D_GREEN_C7, "緑単コスト7", ["green"], 7, ["究極体"], 7000),
        mkSpirit(D_GB_C7, "緑青コスト7", ["green", "blue"], 7, ["究極体"], 7000),
        mkSpirit(D_SIX_C7, "6色コスト7", ["red", "purple", "green", "white", "yellow", "blue"], 7, ["究極体"], 7000),
        {
            cardId: D_GREEN_BRAVE,
            name: "緑ブレイヴ",
            type: "brave",
            braveKind: "normal",
            colors: ["green"],
            cost: 4,
            reduction: [],
            family: ["剣刃"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
            braveCondition: { minCost: 4 },
            symbol: ["green"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: D_OPP_ULT,
            name: "相手アルティメット",
            type: "ultimate",
            colors: ["red"],
            cost: 6,
            reduction: [],
            family: ["新生"],
            levels: [{ level: 3, cores: 1, bp: 10000 }],
            symbol: ["ultimate"],
            flash: false,
            rarity: "R",
            limited: false,
            effect: "",
            effects: [],
        },
    ]
    for (const c of dummies) CARD_DB.set(c.cardId, c)
}

function makeState(turnPlayer: PlayerId = "p1", phase: GameState["phase"] = "attack", soulCore = false): GameState {
    const s = createGame("r1", { p1: "p1", p2: "p2" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.deck = Array(20).fill(D_VANILLA)
    s.players.p2.deck = Array(20).fill(D_VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.life = 5
    s.players.p2.life = 5
    if (soulCore) enableSoulCore(s)
    return s
}

function addSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    return inst
}

function addUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    return inst
}

function addNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function setBurst(s: GameState, pid: PlayerId, cardId: string): void {
    s.players[pid].burst = cardId
    s.players[pid].burstSet = true
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `action ${action.type} failed: ${err ?? ""}`)
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

registerDummyCards()

console.log("=== パート2083：CB05 u05（残り7枚 + 部品 FC5-3/4/5/6/10/11/12） ===")

// 1. CB05-027 アルケニモン
{
    // e1: 疲労状態の相手スピリット1体破壊＋ボイドからコア1個を自身へ
    const s = makeState("p1", "attack")
    const aru = addSpirit(s, "p1", "CB05-027", 1)
    addSpirit(s, "p2", D_VANILLA, 1, true)
    const oppFresh = addSpirit(s, "p2", D_VANILLA, 1, false)
    act(s, "p1", { type: "attack", instanceId: aru.instanceId })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppFresh.instanceId, "027-e1: 疲労状態の相手1体だけ破壊")
    assert(aru.cores === 2, `027-e1: ボイドからコア1個を自身へ (cores=${aru.cores})`)

    // e1 (Q13189): 疲労状態の相手がいなくてもコアが増える
    const sNo = makeState("p1", "attack")
    const aruNo = addSpirit(sNo, "p1", "CB05-027", 1)
    act(sNo, "p1", { type: "attack", instanceId: aruNo.instanceId })
    assert(aruNo.cores === 2, `027-e1 Q13189: 疲労対象不在でもコア+1 (cores=${aruNo.cores})`)

    // e2 (FC5-11): 緑1色ネクサスあり → 2枚オープンし完全体を無償召喚、残り破棄
    const sGreen = makeState("p1", "attack")
    const aru2 = addSpirit(sGreen, "p1", "CB05-027", 3) // Lv2
    addNexus(sGreen, "p1", D_GREEN_NEXUS, 0)
    sGreen.players.p1.deck = [D_KANZEN, D_VANILLA, D_VANILLA]
    act(sGreen, "p1", { type: "attack", instanceId: aru2.instanceId })
    assert(sGreen.players.p1.field.spirits.some((sp) => sp.cardId === D_KANZEN), "027-e2: 緑1色ネクサスありで完全体を無償召喚")
    assert(sGreen.players.p1.trashCards.includes(D_VANILLA), "027-e2: 残ったカードを破棄")

    // e2: 紫1色ネクサスありでも発揮
    const sPurple = makeState("p1", "attack")
    const aruP = addSpirit(sPurple, "p1", "CB05-027", 3)
    addNexus(sPurple, "p1", D_PURPLE_NEXUS, 0)
    sPurple.players.p1.deck = [D_KANZEN, D_VANILLA, D_VANILLA]
    act(sPurple, "p1", { type: "attack", instanceId: aruP.instanceId })
    assert(sPurple.players.p1.field.spirits.some((sp) => sp.cardId === D_KANZEN), "027-e2: 紫1色ネクサスありでも無償召喚")

    // e2 負例: 緑紫2色ネクサスは緑1色/紫1色ではない → オープンしない
    const sDual = makeState("p1", "attack")
    const aruDual = addSpirit(sDual, "p1", "CB05-027", 3)
    addNexus(sDual, "p1", D_GP_NEXUS, 0)
    sDual.players.p1.deck = [D_KANZEN, D_VANILLA, D_VANILLA]
    act(sDual, "p1", { type: "attack", instanceId: aruDual.instanceId })
    assert(!sDual.players.p1.field.spirits.some((sp) => sp.cardId === D_KANZEN) && sDual.players.p1.deck.length === 3, "027-e2 負例: 2色ネクサスではオープンしない")

    // e2 負例: 緑ネクサスに赤が追加されている（付与色込みで2色） → オープンしない
    const sGrant = makeState("p1", "attack")
    const aruGrant = addSpirit(sGrant, "p1", "CB05-027", 3)
    addNexus(sGrant, "p1", D_GREEN_AS_RED_NEXUS, 0)
    sGrant.players.p1.deck = [D_KANZEN, D_VANILLA, D_VANILLA]
    refreshLevelAsOverrides(sGrant)
    act(sGrant, "p1", { type: "attack", instanceId: aruGrant.instanceId })
    assert(sGrant.players.p1.deck.length === 3, "027-e2 負例: 付与色込みで2色になったネクサスではオープンしない")
}

// 2. CB05-030 リボルモン
{
    // e1: 【超進化：白】で自身を手札に戻し白の完全体を無償召喚
    const s = makeState("p1", "attack")
    const rev = addSpirit(s, "p1", "CB05-030", 1)
    s.players.p1.hand.push(D_WHITE_KANZEN)
    act(s, "p1", { type: "attack", instanceId: rev.instanceId })
    assert(s.players.p1.hand.includes("CB05-030"), "030-e1: リボルモンが手札に戻る")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === D_WHITE_KANZEN), "030-e1: 白の完全体を無償召喚")

    // e2 (FC5-12) 正例1: 相手が効果で無償召喚 → ボイドからコア2個を自分のスピリットへ（spread）
    const sFree = makeState("p2", "main")
    const rev2 = addSpirit(sFree, "p1", "CB05-030", 2) // Lv2
    sFree.players.p2.hand.push(D_FREE_SUMMON_MAGIC, D_VANILLA)
    act(sFree, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(rev2.cores === 4, `030-e2: 相手の無償召喚でコア+2 (cores=${rev2.cores})`)

    // e2 正例2: 相手がバースト効果で無償召喚 → コア+2（バースト除外なし）
    const sBurst = makeState("p1", "attack")
    const revB = addSpirit(sBurst, "p1", "CB05-030", 2)
    const atk = addSpirit(sBurst, "p1", D_VANILLA, 1)
    setBurst(sBurst, "p2", D_BURST_SUMMON)
    const beforeCores = revB.cores + atk.cores
    act(sBurst, "p1", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(sBurst)
    takeLifeAndResolve(sBurst, "p2")
    assert(sBurst.players.p2.field.spirits.some((sp) => sp.cardId === D_BURST_SUMMON), "030-e2: 相手バースト召喚が成立")
    const afterCores = revB.cores + atk.cores
    assert(afterCores === beforeCores + 2, `030-e2: バースト無償召喚でもコア+2 (before=${beforeCores}, after=${afterCores})`)

    // e2 負例: 相手がコストを支払って召喚 → コアが増えない
    const sPaid = makeState("p2", "main")
    const revPaid = addSpirit(sPaid, "p1", "CB05-030", 2)
    sPaid.players.p2.hand.push(D_VANILLA)
    act(sPaid, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(revPaid.cores === 2, `030-e2 負例: 有償召喚ではコアが増えない (cores=${revPaid.cores})`)
}

// 3. CB05-043 チンロンモン
{
    // e1 & e2a: コスト5以上に《煌臨》でき、煌臨時にLv1/Lv2の相手1体を手札へ戻す（Lv3は戻らない）
    const s = makeState("p1", "attack", true)
    const host5 = addSpirit(s, "p1", D_COST5, 2)
    const host4 = addSpirit(s, "p1", D_COST4, 2)
    const atk = addSpirit(s, "p1", D_VANILLA, 1)
    addSpirit(s, "p2", D_LV3_OPP, 2) // Lv2
    const oppLv3 = addSpirit(s, "p2", D_LV3_OPP, 3) // Lv3
    s.players.p1.hand.push("CB05-043")
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    const kourinDef = CARD_DB.get("CB05-043")!.effects!.find((e) => e.kind === "kourin")! as Extract<NonNullable<CardData["effects"]>[number], { kind: "kourin" }>
    assert(canKourinOnto(s, "p1", "CB05-043", kourinDef, AS_PRINTED, host5), "043-e1: コスト5には煌臨可能")
    assert(!canKourinOnto(s, "p1", "CB05-043", kourinDef, AS_PRINTED, host4), "043-e1 負例: コスト4には煌臨不可")
    if (s.priorityPlayer === "p2") act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host5.instanceId })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppLv3.instanceId, "043-e2a: 煌臨時でLv2相手を手札へ戻しLv3は残る")
    assert(s.players.p2.hand.includes(D_LV3_OPP), "043-e2a: 戻した相手が手札にある")

    // e2b: アタック時にもLv1/Lv2相手を手札へ戻す
    const sAtk = makeState("p1", "attack")
    const qing = addSpirit(sAtk, "p1", "CB05-043", 2)
    addSpirit(sAtk, "p2", D_LV3_OPP, 1)
    act(sAtk, "p1", { type: "attack", instanceId: qing.instanceId })
    assert(sAtk.players.p2.field.spirits.length === 0 && sAtk.players.p2.hand.includes(D_LV3_OPP), "043-e2b: アタック時でLv1相手を手札へ戻す")

    // e3 (FC5-10): 対話選択で他スピリットへコア1個移動 → 移動先が回復、かつ同名ターン1回（onceScope:"name"）
    const sE3 = makeState("p1", "attack")
    sE3.interactiveTargets = true
    const q1 = addSpirit(sE3, "p1", "CB05-043", 3) // Lv2
    const q2 = addSpirit(sE3, "p1", "CB05-043", 3) // 2体目の同名
    const allyA = addSpirit(sE3, "p1", D_VANILLA, 1, true)
    const allyB = addSpirit(sE3, "p1", D_VANILLA, 1, true)
    const atk3 = addSpirit(sE3, "p1", D_VANILLA, 1)
    act(sE3, "p1", { type: "attack", instanceId: atk3.instanceId })
    if (sE3.priorityPlayer === "p2") act(sE3, "p2", { type: "pass" })
    act(sE3, "p1", { type: "activateAbility", instanceId: q1.instanceId, effectId: "CB05-043-e3" })
    assert(sE3.pendingChoice !== null && sE3.pendingChoice.candidates.includes(allyB.instanceId) && !sE3.pendingChoice.candidates.includes(q1.instanceId), "043-e3: 移動先候補に他スピリットがあり自身は除外")
    act(sE3, "p1", { type: "resolveChoice", instanceId: allyB.instanceId })
    assert(q1.cores === 2 && allyB.cores === 2 && !allyB.isRested && allyA.isRested, "043-e3: コア1個移動で選んだスピリットだけ回復")
    if (sE3.priorityPlayer === "p2") act(sE3, "p2", { type: "pass" })
    const errDup = handleAction(sE3, "p1", { type: "activateAbility", instanceId: q2.instanceId, effectId: "CB05-043-e3" })
    assert(errDup !== null, "043-e3 負例: onceScope:name により同名2体目は同ターン起動不可")

    // e3 消滅ケース: コア1個移動でチンロンモン自身が消滅しても移動先が回復する
    const sDep = makeState("p1", "attack")
    const qDep = addSpirit(sDep, "p1", "CB05-043", 1) // Lv2扱いネクサスでLv2
    const allyDep = addSpirit(sDep, "p1", D_VANILLA, 1, true)
    const atkDep = addSpirit(sDep, "p1", D_VANILLA, 1)
    addNexus(sDep, "p1", D_LV2_NEXUS, 0)
    refreshLevelAsOverrides(sDep)
    act(sDep, "p1", { type: "attack", instanceId: atkDep.instanceId })
    if (sDep.priorityPlayer === "p2") act(sDep, "p2", { type: "pass" })
    act(sDep, "p1", { type: "activateAbility", instanceId: qDep.instanceId, effectId: "CB05-043-e3" })
    assert(!sDep.players.p1.field.spirits.some((sp) => sp.instanceId === qDep.instanceId), "043-e3 消滅ケース: チンロンモン自身が消滅")
    assert(allyDep.cores === 2 && !allyDep.isRested, "043-e3 消滅ケース: 自身が消滅しても移動先が回復する")
}

// 4. CB05-055 ダークタワー
{
    // e1: 相手が「アーマー体」召喚 → ダークタワー破壊（非アーマー体では破壊されない）
    const s1 = makeState("p2", "main")
    addNexus(s1, "p1", "CB05-055", 0)
    s1.players.p2.hand.push(D_VANILLA, D_ARMOR)
    act(s1, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p1.field.nexuses.length === 1, "055-e1 負例: 非アーマー体では破壊されない")
    act(s1, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p1.field.nexuses.length === 0 && s1.players.p1.trashCards.includes("CB05-055"), "055-e1: アーマー体召喚でダークタワーが破壊される")

    // e2a (FC5-6): 相手のターン中、お互い《煌臨》（神煌臨・トラッシュ煌臨含む）不可
    const s2 = makeState("p2", "attack", true)
    addNexus(s2, "p1", "CB05-055", 0)
    const p2Host = addSpirit(s2, "p2", D_COST5, 2)
    const p1Host = addSpirit(s2, "p1", D_COST5, 2)
    refreshLevelAsOverrides(s2)
    const normalK = CARD_DB.get("CB05-043")!.effects!.find((e) => e.kind === "kourin")! as Extract<NonNullable<CardData["effects"]>[number], { kind: "kourin" }>
    const shinK = CARD_DB.get(D_SHINKOURIN)!.effects!.find((e) => e.kind === "kourin")! as Extract<NonNullable<CardData["effects"]>[number], { kind: "kourin" }>
    const trashK = CARD_DB.get(D_TRASH_KOURIN)!.effects!.find((e) => e.kind === "kourin")! as Extract<NonNullable<CardData["effects"]>[number], { kind: "kourin" }>
    assert(!canKourinOnto(s2, "p2", "CB05-043", normalK, AS_PRINTED, p2Host), "055-e2a: 相手ターンに相手の通常煌臨不可")
    assert(!canKourinOnto(s2, "p2", D_SHINKOURIN, shinK, AS_PRINTED, p2Host), "055-e2a: 相手ターンに神煌臨も不可 (Q12310)")
    assert(!canKourinOnto(s2, "p2", D_TRASH_KOURIN, trashK, { ...AS_PRINTED, from: "trash" }, p2Host), "055-e2a: 相手ターンにトラッシュ煌臨も不可")
    assert(!canKourinOnto(s2, "p1", "CB05-043", normalK, AS_PRINTED, p1Host), "055-e2a: 相手ターンに自分も煌臨不可（お互い）")

    // e2a 負例: 自分のターン中は《煌臨》可能
    s2.turnPlayer = "p1"
    refreshLevelAsOverrides(s2)
    assert(canKourinOnto(s2, "p1", "CB05-043", normalK, AS_PRINTED, p1Host), "055-e2a 負例: 自分ターンは自分も煌臨可能")
    assert(canKourinOnto(s2, "p2", "CB05-043", normalK, AS_PRINTED, p2Host), "055-e2a 負例: 自分ターンは相手も煌臨可能")

    // e2a Q23751 耐性: 対象だけ耐性あり → 不可、手札だけ耐性あり → 不可、両方耐性あり → 可能
    s2.turnPlayer = "p2"
    const immHost = addSpirit(s2, "p2", D_IMMUNE_HOST, 1)
    refreshLevelAsOverrides(s2)
    assert(!canKourinOnto(s2, "p2", "CB05-043", normalK, AS_PRINTED, immHost), "055-e2a Q23751: 対象だけ耐性ありでも煌臨不可")
    addNexus(s2, "p2", D_HAND_IMMUNE_NEXUS, 0)
    refreshLevelAsOverrides(s2)
    assert(!canKourinOnto(s2, "p2", "CB05-043", normalK, AS_PRINTED, p2Host), "055-e2a Q23751: 手札だけ耐性ありでも煌臨不可")
    assert(canKourinOnto(s2, "p2", "CB05-043", normalK, AS_PRINTED, immHost), "055-e2a Q23751: 手札と対象の両方が耐性ありなら煌臨可能")

    // e2b: 相手のターン中、バースト以外の無償召喚は不可・バースト召喚は可能
    const sFreeBlock = makeState("p2", "main")
    addNexus(sFreeBlock, "p1", "CB05-055", 0)
    sFreeBlock.players.p2.hand.push(D_FREE_SUMMON_MAGIC, D_VANILLA)
    refreshLevelAsOverrides(sFreeBlock)
    act(sFreeBlock, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(sFreeBlock.players.p2.field.spirits.length === 0, "055-e2b: 相手ターン中の効果無償召喚は不可")

    const sBurstOk = makeState("p2", "attack")
    addNexus(sBurstOk, "p1", "CB05-055", 0)
    const p2Atk = addSpirit(sBurstOk, "p2", D_VANILLA, 1)
    setBurst(sBurstOk, "p1", D_BURST_SUMMON)
    act(sBurstOk, "p2", { type: "attack", instanceId: p2Atk.instanceId })
    passBothFlash(sBurstOk)
    takeLifeAndResolve(sBurstOk, "p1")
    assert(sBurstOk.players.p1.field.spirits.some((sp) => sp.cardId === D_BURST_SUMMON), "055-e2b 負例: 相手ターン中でもバースト召喚は可能")

    // e3: Lv2『自分のメインステップ』色とシンボルを赤としても扱う
    const s3 = makeState("p1", "main")
    const tLv2 = addNexus(s3, "p1", "CB05-055", 1) // Lv2
    refreshLevelAsOverrides(s3)
    assert(instColors(tLv2).includes("red") && countSymbols(s3.players.p1, ["red"]) >= 1, "055-e3: 自分のメインステップLv2は色・シンボル赤としても扱う")
    s3.phase = "attack"
    refreshLevelAsOverrides(s3)
    assert(!instColors(tLv2).includes("red") && countSymbols(s3.players.p1, ["red"]) === 0, "055-e3 負例: アタックステップは赤にならない")
    s3.phase = "main"
    s3.turnPlayer = "p2"
    refreshLevelAsOverrides(s3)
    assert(!instColors(tLv2).includes("red"), "055-e3 負例: 相手ターンは赤にならない")
}

// 5. CB05-057 オメガブレード
{
    // e1 (FC5-3): バーストで3枚オープン、緑と青のスピリット1枚を手札へ（緑単は不可 Q26264、6色は可 Q26265）
    const s = makeState("p2", "main")
    addSpirit(s, "p1", D_VANILLA, 1)
    setBurst(s, "p1", "CB05-057")
    s.players.p1.deck = [D_GREEN_ONLY_SPIRIT, D_GB_SPIRIT, D_VANILLA, D_VANILLA]
    s.players.p2.hand.push(D_DESTROY_MAGIC)
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.includes(D_GB_SPIRIT), `057-e1: 緑と青のスピリットを手札に加える (hand=${s.players.p1.hand.join(",")}, trash=${s.players.p1.trashCards.join(",")}, burstSet=${s.players.p1.burstSet})`)
    assert(!s.players.p1.hand.includes(D_GREEN_ONLY_SPIRIT) && s.players.p1.trashCards.includes(D_GREEN_ONLY_SPIRIT), "057-e1 負例(Q26264): 緑単スピリットは手札に加えず破棄")

    // e1 Q26265: 6色スピリットは緑と青を持つので加えられる
    const sSix = makeState("p2", "main")
    addSpirit(sSix, "p1", D_VANILLA, 1)
    setBurst(sSix, "p1", "CB05-057")
    sSix.players.p1.deck = [D_SIX_MEISHU, D_GREEN_ONLY_SPIRIT, D_VANILLA, D_VANILLA]
    sSix.players.p2.hand.push(D_DESTROY_MAGIC)
    act(sSix, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(sSix.players.p1.hand.includes(D_SIX_MEISHU), "057-e1 Q26265: 6色スピリットも手札に加えられる")

    // e2: フラッシュ効果（インペリアルドラモン不在 → 疲労1体だけ戻す、いるとき → 疲労すべて戻す）
    const sF1 = makeState("p1", "attack")
    const atk1 = addSpirit(sF1, "p1", D_VANILLA, 1)
    addSpirit(sF1, "p2", D_VANILLA, 1, true)
    addSpirit(sF1, "p2", D_VANILLA, 1, true)
    sF1.players.p1.hand.push("CB05-057")
    act(sF1, "p1", { type: "attack", instanceId: atk1.instanceId })
    if (sF1.priorityPlayer === "p2") act(sF1, "p2", { type: "pass" })
    act(sF1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sF1.players.p2.field.spirits.length === 1, "057-e2: インペリアルドラモン不在時は疲労1体だけ手札へ")

    const sF2 = makeState("p1", "attack")
    const imp = addSpirit(sF2, "p1", "CB05-X05", 1)
    addSpirit(sF2, "p2", D_VANILLA, 1, true)
    addSpirit(sF2, "p2", D_VANILLA, 1, true)
    const oFresh = addSpirit(sF2, "p2", D_VANILLA, 1, false)
    sF2.players.p1.hand.push("CB05-057")
    act(sF2, "p1", { type: "attack", instanceId: imp.instanceId })
    if (sF2.priorityPlayer === "p2") act(sF2, "p2", { type: "pass" })
    act(sF2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(sF2.players.p2.field.spirits.length === 1 && sF2.players.p2.field.spirits[0]!.instanceId === oFresh.instanceId, "057-e2: インペリアルドラモンありで疲労すべて手札へ（回復状態は残る）")
}

// 6. CB05-059 アルティメットフレア
{
    // e1: カード名「クラモン」の効果でデッキからオープンされたとき手札に加えられる
    const s1 = makeState("p1", "main")
    s1.players.p1.hand.push(D_KURAMON)
    s1.players.p1.deck = ["CB05-059", D_VANILLA, D_VANILLA]
    act(s1, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s1.players.p1.hand.includes("CB05-059"), "059-e1: クラモンでオープンされたアルティメットフレアが手札に加わる")

    // e1 負例: 別名の効果でオープンされたときは手札に加わらず破棄
    const s1No = makeState("p1", "main")
    s1No.players.p1.hand.push(D_OTHER_OPENER)
    s1No.players.p1.deck = ["CB05-059", D_VANILLA, D_VANILLA]
    act(s1No, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s1No.players.p1.hand.includes("CB05-059") && s1No.players.p1.trashCards.includes("CB05-059"), "059-e1 負例: 別名オープンでは手札に加わらず破棄")

    // e2 (FC5-3): コア2個以下1体破壊＋3枚オープンし系統「冥主」を持つ6色スピリット1枚を手札へ
    const s2 = makeState("p1", "attack")
    const atk = addSpirit(s2, "p1", D_VANILLA, 1)
    addSpirit(s2, "p2", D_VANILLA, 2) // コア2個
    const opp3 = addSpirit(s2, "p2", D_VANILLA, 3) // コア3個
    s2.players.p1.hand.push("CB05-059")
    s2.players.p1.deck = [D_TWO_MEISHU, D_SIX_NON_MEISHU, D_SIX_MEISHU, D_VANILLA]
    act(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    if (s2.priorityPlayer === "p2") act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.instanceId === opp3.instanceId, "059-e2: コア2個以下だけ破壊しコア3個は残る")
    assert(s2.players.p1.hand.includes(D_SIX_MEISHU), "059-e2: 6色冥主スピリットを手札に加える")
    assert(!s2.players.p1.hand.includes(D_TWO_MEISHU) && !s2.players.p1.hand.includes(D_SIX_NON_MEISHU), "059-e2 負例: 2色冥主・6色非冥主は手札に加えない")
}

// 7. CB05-X05 インペリアルドラモン ファイターモード
{
    // e1 & e2 (FC5-4 / FC5-5): 緑青コスト7に煌臨 → 相手スピリット/アルティメット疲労＋相手の手札コスト4/6/8禁止（5は可）
    const s = makeState("p1", "attack", true)
    const hostGB = addSpirit(s, "p1", D_GB_C7, 2)
    const atk = addSpirit(s, "p1", D_VANILLA, 1)
    const oppSp = addSpirit(s, "p2", D_VANILLA, 1)
    const oppUlt = addUlt(s, "p2", D_OPP_ULT, 1)
    s.players.p1.hand.push("CB05-X05")
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    if (s.priorityPlayer === "p2") act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostGB.instanceId })
    assert(oppSp.isRested && oppUlt.isRested, "X05-e2: 相手スピリットとアルティメットを疲労させる")
    assert(handCardBanned(s, "p2", D_COST4) !== null, "X05-e2: 相手の手札コスト4は使用不可")
    assert(handCardBanned(s, "p2", D_COST6) !== null, "X05-e2: 相手の手札コスト6は使用不可")
    assert(handCardBanned(s, "p2", D_COST8) !== null, "X05-e2: 相手の手札コスト8は使用不可")
    assert(handCardBanned(s, "p2", D_COST5) === null, "X05-e2 負例: コスト5のカードは使用可能")

    // e2 負例 (Q13256): 緑単コスト7に煌臨 → 疲労はするが手札ロックは掛からない
    const sMono = makeState("p1", "attack", true)
    const hostG = addSpirit(sMono, "p1", D_GREEN_C7, 2)
    const atkM = addSpirit(sMono, "p1", D_VANILLA, 1)
    const oppM = addSpirit(sMono, "p2", D_VANILLA, 1)
    sMono.players.p1.hand.push("CB05-X05")
    act(sMono, "p1", { type: "attack", instanceId: atkM.instanceId })
    if (sMono.priorityPlayer === "p2") act(sMono, "p2", { type: "pass" })
    act(sMono, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostG.instanceId })
    assert(oppM.isRested, "X05-e2 負例: 疲労効果自体は発揮")
    assert(handCardBanned(sMono, "p2", D_COST4) === null && handCardBanned(sMono, "p2", D_COST6) === null, "X05-e2 負例(Q13256): 緑単への煌臨では手札ロックが掛からない")

    // e2 正例 (Q13257): 6色コスト7に煌臨 → 緑と青を持つのでロックが掛かる
    const sSix = makeState("p1", "attack", true)
    const hostSix = addSpirit(sSix, "p1", D_SIX_C7, 2)
    const atkS = addSpirit(sSix, "p1", D_VANILLA, 1)
    sSix.players.p1.hand.push("CB05-X05")
    act(sSix, "p1", { type: "attack", instanceId: atkS.instanceId })
    if (sSix.priorityPlayer === "p2") act(sSix, "p2", { type: "pass" })
    act(sSix, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostSix.instanceId })
    assert(handCardBanned(sSix, "p2", D_COST4) !== null, "X05-e2 Q13257: 6色への煌臨で手札コスト4がロックされる")

    // e2 正例 (Q13258): 青単コスト7＋緑ブレイヴ合体に煌臨 → 合体色込みで緑と青を持つのでロックが掛かる
    const sBrave = makeState("p1", "attack", true)
    const hostBlue = addSpirit(sBrave, "p1", D_BLUE_C7, 2)
    const greenBrave = createInstance(D_GREEN_BRAVE, sBrave.turn, 1)
    const atkB = addSpirit(sBrave, "p1", D_VANILLA, 1)
    sBrave.players.p1.field.combinedBraves.push(greenBrave)
    attachBrave(sBrave, "p1", hostBlue, greenBrave)
    refreshLevelAsOverrides(sBrave)
    sBrave.players.p1.hand.push("CB05-X05")
    act(sBrave, "p1", { type: "attack", instanceId: atkB.instanceId })
    if (sBrave.priorityPlayer === "p2") act(sBrave, "p2", { type: "pass" })
    act(sBrave, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostBlue.instanceId })
    assert(handCardBanned(sBrave, "p2", D_COST6) !== null, "X05-e2 Q13258: 合体色込みで緑と青になり手札コスト6がロックされる")

    // e3: Lv2アタック時、ターン1回ライフを減らしたときさらに2個をリザーブへ
    const sLife = makeState("p1", "attack")
    const fm = addSpirit(sLife, "p1", "CB05-X05", 3) // Lv2
    const beforeRes = sLife.players.p2.reserve
    act(sLife, "p1", { type: "attack", instanceId: fm.instanceId })
    passBothFlash(sLife)
    takeLifeAndResolve(sLife, "p2")
    assert(sLife.players.p2.life === 2, `X05-e3: 通常1点+追加2点でライフが5→2になる (life=${sLife.players.p2.life})`)
    assert(sLife.players.p2.reserve === beforeRes + 3, `X05-e3: 減った3個がすべて相手リザーブへ (reserve=${sLife.players.p2.reserve})`)
}

summary()
