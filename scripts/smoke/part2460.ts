// smoke パート2460（BS55 u05: 7枚9面＋部品 F55A-3・F55A-4・F55A-7・F55A-15・F55A-16・F55A-18）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { effectiveCost } from "../../shared/cost"
import { activeConstraints, boardResistanceAgainst, countSymbols } from "../../shared/rules"
import { summonModesFor } from "../../shared/rules/summonModes"
import { trashSummonableIndices } from "../../server/src/logic/trashSummon"
import { attackStepEndBlockedByEffect } from "../../shared/rules/attackStepGate"
import type { CardData, EffectDef, GameState } from "../../server/src/type"

const C004 = "BS55-004"
const C004B = "BS55-004_B"
const C010 = "BS55-010"
const C011 = "BS55-011"
const C021 = "BS55-021"
const C021B = "BS55-021_B"
const C026 = "BS55-026"
const C028 = "BS55-028"
const C030 = "BS55-030"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const GREEN_STONE = "BS54-063" // 樹魔の創界石（緑・創界石）
const RED_STONE = "BS54-061" // 竜人の創界石（赤・創界石）
const DECK: Record<string, number> = { [RED_VANILLA]: 40 }

// ---- テスト用ダミーカード登録 ----
const D_PURPLE_STONE = "TEST-P2460-PSTONE"
const D_NORM_NEX_ONDESTROY = "TEST-P2460-NEX"
const D_GW_NON_KIGEN = "TEST-P2460-GW-NO"
const D_GW_KIGEN = "TEST-P2460-GW-KI"
const D_IMMUNE_SP = "TEST-P2460-IMMUNE"
const D_DRAGNO_BURST = "TEST-P2460-DBURST"
const D_DRAGNO_C5 = "TEST-P2460-DC5"
const D_RYUKISHI_LV2 = "TEST-P2460-RKLV2"
const D_SIX_COLOR_NEX = "TEST-P2460-6CNEX"
const D_YOMI_CARD = "TEST-P2460-YOMI"
const D_IMMUNE_BURST = "TEST-P2460-IBURST"

const DUMMY_CARDS: CardData[] = [
    {
        cardId: D_PURPLE_STONE,
        name: "テスト紫の創界石",
        type: "nexus",
        nexusKind: "creationStone",
        unseal: { on: "summonOrFlip", filter: { nameIncludes: "竜騎士" }, minCost: 3 },
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_NORM_NEX_ONDESTROY,
        name: "テスト破壊時ドローネクサス",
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
        effects: [
            { id: `${D_NORM_NEX_ONDESTROY}-e1`, kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } },
        ],
    },
    {
        cardId: D_GW_NON_KIGEN,
        name: "テスト非起幻創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [
            { id: `${D_GW_NON_KIGEN}-e1`, kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } },
        ],
    },
    {
        cardId: D_GW_KIGEN,
        name: "テスト起幻創界神",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["起幻", "創界神"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_IMMUNE_SP,
        name: "テスト完全耐性スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["機人"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            { id: `${D_IMMUNE_SP}-e1`, kind: "constraint", levels: [1], constraint: { type: "immuneToEffects", from: "opponent", against: ["spirit", "ultimate", "brave", "nexus", "magic", "burst"] } },
            { id: `${D_IMMUNE_SP}-e2`, kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 2 } },
        ],
    },
    {
        cardId: D_DRAGNO_BURST,
        name: "テストドラグノバースト",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_DRAGNO_BURST}-e1`,
                kind: "burst",
                event: "opponentSummonEffectResolved",
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 8000 } },
            },
        ],
    },
    {
        cardId: D_DRAGNO_C5,
        name: "テストドラグノ小型",
        type: "spirit",
        colors: ["red"],
        cost: 5,
        reduction: [],
        family: ["竜人"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${D_DRAGNO_C5}-e1`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 8000 } },
            },
        ],
    },
    {
        cardId: D_RYUKISHI_LV2,
        name: "テスト竜騎士Lv2効果持ち",
        type: "spirit",
        colors: ["purple"],
        cost: 4,
        reduction: [],
        family: ["魔影"],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 6000 },
        ],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            { id: `${D_RYUKISHI_LV2}-e1`, kind: "triggered", trigger: "onAttack", levels: [2], optional: false, action: { type: "draw", count: 1 } },
            { id: `${D_RYUKISHI_LV2}-e2`, kind: "triggered", trigger: "onAttack", levels: [2], whileCombined: true, optional: false, action: { type: "draw", count: 3 } },
        ],
    },
    {
        cardId: D_SIX_COLOR_NEX,
        name: "テスト6色ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["red", "purple", "green", "white", "yellow", "blue"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["red"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_YOMI_CARD,
        name: "テスト黄泉の使い",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: D_IMMUNE_BURST,
        name: "テスト耐性バースト",
        type: "spirit",
        colors: ["yellow"],
        cost: 4,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "M",
        limited: false,
        effect: "",
        effects: [
            { id: `${D_IMMUNE_BURST}-e1`, kind: "burst", event: "anySpiritAttacked", action: { type: "draw", count: 2 } },
        ],
    },
]
for (const c of DUMMY_CARDS) CARD_DB.set(c.cardId, c)

function makeGame(id: string, interactive = false): GameState {
    const s = createGame(id, { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, "p1", { soulCore: true })
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    return s
}

function pickOption(state: GameState, pid: "p1" | "p2", substr: string): void {
    const pc = state.pendingChoice
    assert(pc !== null && pc.kind === "option", `option 選択待ちであるべき (${substr}, 実際=${pc?.kind})`)
    const opts = pc?.options ?? []
    const found = opts.find((o) => o.includes(substr))
    assert(found !== undefined, `選択肢「${substr}」が存在する: ${JSON.stringify(opts)}`)
    act(state, pid, { type: "resolveChoice", option: found! })
}

// ---- 1. 負の型テスト（@ts-expect-error） ----
function _typeErrorChecks(): void {
    // @ts-expect-error F55A-16: ownNexusDeployed に nexusPick は必須
    const _e1: EffectDef = { id: "T1", kind: "freeSummonFromHand", levels: null, event: "ownNexusDeployed", pay: "free", zones: ["hand"] }
    // @ts-expect-error F55A-16: opponentNexusDeployed に nexusPick は必須
    const _e2: EffectDef = { id: "T2", kind: "freeSummonFromHand", levels: null, event: "opponentNexusDeployed", pay: "free", zones: ["hand"] }
    const _e3: EffectDef = {
        id: "T3",
        kind: "freeSummonFromHand",
        levels: null,
        event: "ownMagicUsed",
        pay: "free",
        zones: ["hand"],
        // @ts-expect-error F55A-16: ownMagicUsed に nexusPick は書けない
        nexusPick: null,
    }
    // @ts-expect-error F55A-7: mainStepSelfSummon に condition は必須
    const _e4: EffectDef = { id: "T4", kind: "mainStepSelfSummon", levels: null, zones: ["hand"], fixedCost: 1, oncePerTurn: true, onceScope: "name" }
    // @ts-expect-error F55A-15: ignoreEffectLevel に filter は必須
    const _e5: EffectDef = { id: "T5", kind: "ignoreEffectLevel", levels: [2] }
    const _e6: EffectDef = {
        id: "T6",
        kind: "globalConstraint",
        levels: [1],
        // @ts-expect-error F55A-18: opponentSpiritCoreFloorByOpponent に floor は必須
        constraint: { type: "opponentSpiritCoreFloorByOpponent" },
    }
    void [_e1, _e2, _e3, _e4, _e5, _e6]
}
void _typeErrorChecks

// ---- 2. BS55-004 / BS55-004_B（F55A-3・F55A-4・Q8591・Q8592） ----
console.log("=== 2. BS55-004 / BS55-004_B ===")
{
    // 2a. F55A-3 動く：通常ネクサス破壊＆破壊時効果を発揮させない
    const s = makeGame("p2460-004-nex")
    s.players.p1.reserve = 10
    s.players.p1.hand = [C004]
    s.players.p2.field.nexuses.push(createInstance(D_NORM_NEX_ONDESTROY, 0, 0))
    const p2Hand0 = s.players.p2.hand.length
    act(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(s.players.p2.field.nexuses.length === 0, "004-e1: 相手の通常ネクサスを破壊")
    assert(s.players.p2.hand.length === p2Hand0, "004-e1: 破壊した通常ネクサスの破壊時効果が発揮されない")

    // 2b. F55A-3 動く（対話あり）：通常ネクサスと非「起幻」創界神の両方があるとき、対話で創界神を選んで破壊し効果を発揮させない
    const s2 = makeGame("p2460-004-gw-int", true)
    s2.players.p1.reserve = 10
    s2.players.p1.hand = [C004]
    s2.players.p2.field.nexuses.push(createInstance(D_NORM_NEX_ONDESTROY, 0, 0))
    s2.players.p2.field.grandwalkers.push(createInstance(D_GW_NON_KIGEN, 0, 2))
    s2.players.p2.field.grandwalkers.push(createInstance(D_GW_KIGEN, 0, 2))
    const p2Hand2 = s2.players.p2.hand.length
    act(s2, "p1", { type: "summon", handIndex: 0, level: 1 })
    pickOption(s2, "p1", "発動する")
    pickOption(s2, "p1", "創界神ネクサス")
    assert(s2.players.p2.field.nexuses.length === 1, "004-e1 対話: 通常ネクサスは残る")
    assert(s2.players.p2.field.grandwalkers.length === 1 && s2.players.p2.field.grandwalkers[0]!.cardId === D_GW_KIGEN, "004-e1 対話: 非起幻創界神だけ破壊、起幻創界神は残る")
    assert(s2.players.p2.hand.length === p2Hand2, "004-e1 対話: 破壊した創界神の破壊時効果は発揮されない")

    // 2c. F55A-3 動かない：起幻創界神と創界石だけでは破壊できない
    const s3 = makeGame("p2460-004-none")
    s3.players.p1.reserve = 10
    s3.players.p1.hand = [C004]
    s3.players.p2.field.grandwalkers.push(createInstance(D_GW_KIGEN, 0, 2))
    putOnField(s3, "p2", GREEN_STONE, 0)
    act(s3, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(s3.players.p2.field.grandwalkers.length === 1 && s3.players.p2.field.creationStones.length === 1, "004-e1 動かない: 起幻創界神と創界石は選べない")

    // 2d. 004 アタック時ドロー（カウント2以上で2ドロー）＋《転醒》→ 004_B 転醒時＆F55A-4（Q8591）
    const s4 = makeGame("p2460-004-flip", true)
    s4.phase = "attack"
    s4.players.p1.count = 2
    const f004 = putOnField(s4, "p1", C004, 3) // Lv2
    const imm = putOnField(s4, "p2", D_IMMUNE_SP, 1) // BP5000 完全耐性＋破壊時2ドロー
    const handBefore = s4.players.p1.hand.length
    const p2Hand4 = s4.players.p2.hand.length
    act(s4, "p1", { type: "attack", instanceId: f004.instanceId })
    // 同時誘発：アタック時ドローを先に解決→転醒
    pickOption(s4, "p1", "ドラグノ拳闘兵")
    assert(s4.players.p1.hand.length === handBefore + 2, "004-e2: カウント2以上で2枚ドロー")
    pickOption(s4, "p1", "転醒")
    assert(f004.cardId === C004B, "004 転醒: 裏面 BS55-004_B になった")
    assert(s4.players.p1.count === 3, "004_B: カウント+1 で 3")
    // 転醒時効果（BP10000以下破壊）＋ Lv2 F55A-4 により完全耐性を貫通して破壊＆破壊時効果を発揮させない
    assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === imm.instanceId), "004_B-e1a+e2(Q8591): 完全耐性を貫通して破壊")
    assert(s4.players.p2.hand.length === p2Hand4, "004_B-e1a: 破壊したスピリットの破壊時効果を発揮させない")

    // 2d-2. 裏面のアタック時：BP10000以下1体を破壊（BP11000以上は残る）
    const sAtkB = makeGame("p2460-004b-attack")
    sAtkB.phase = "attack"
    const small = putOnField(sAtkB, "p2", RED_VANILLA, 1)
    act(sAtkB, "p1", { type: "attack", instanceId: putOnField(sAtkB, "p1", C004B, 1).instanceId })
    assert(!sAtkB.players.p2.field.spirits.some((x) => x.instanceId === small.instanceId), "004_B-e1b: アタック時にBP10000以下1体を破壊")

    // 2e. F55A-4（Q8592）バーストのBP破壊効果も防げない＋動かない条件（Lv1・相手ターン・コスト5以下）
    const s5 = makeGame("p2460-004b-burst")
    s5.phase = "main"
    putOnField(s5, "p1", C004B, 3) // Lv2
    const imm5 = putOnField(s5, "p2", D_IMMUNE_SP, 1)
    resolveAction(s5, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 8000 } }, undefined, ["red"], "spirit", undefined, undefined, D_DRAGNO_BURST, undefined, true)
    assert(!s5.players.p2.field.spirits.some((x) => x.instanceId === imm5.instanceId), "004_B-e2(Q8592): コスト6以上ドラグノのバーストBP破壊が完全耐性を貫通")

    // 動かない1: Lv1 の 004_B では貫通しない
    const s6 = makeGame("p2460-004b-lv1")
    s6.phase = "attack"
    const bLv1 = putOnField(s6, "p1", C004B, 1) // Lv1
    const imm6 = putOnField(s6, "p2", D_IMMUNE_SP, 1)
    resolveAction(s6, "p1", bLv1, { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 10000 } })
    assert(s6.players.p2.field.spirits.some((x) => x.instanceId === imm6.instanceId), "004_B-e2 動かない: Lv1では貫通しない")

    // 動かない2: コスト5以下のドラグノでは貫通しない
    const s7 = makeGame("p2460-004b-c5")
    s7.phase = "attack"
    putOnField(s7, "p1", C004B, 3) // Lv2
    const c5 = putOnField(s7, "p1", D_DRAGNO_C5, 1)
    const imm7 = putOnField(s7, "p2", D_IMMUNE_SP, 1)
    resolveAction(s7, "p1", c5, { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 8000 } })
    assert(s7.players.p2.field.spirits.some((x) => x.instanceId === imm7.instanceId), "004_B-e2 動かない: コスト5ドラグノでは貫通しない")

    // 動かない3: 相手ターンでは貫通しない
    const s8 = makeGame("p2460-004b-oppturn")
    s8.turnPlayer = "p2"
    s8.phase = "attack"
    const bOpp = putOnField(s8, "p1", C004B, 3) // Lv2
    const imm8 = putOnField(s8, "p2", D_IMMUNE_SP, 1)
    resolveAction(s8, "p1", bOpp, { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 10000 } })
    assert(s8.players.p2.field.spirits.some((x) => x.instanceId === imm8.instanceId), "004_B-e2 動かない: 相手ターンでは貫通しない")
}

// ---- 3. BS55-010（F55A-7・Q8603・紫創界石シンボル追加） ----
console.log("=== 3. BS55-010 ===")
{
    const s = makeGame("p2460-010", true)
    s.players.p1.reserve = 2 // 固定1コスト＋維持1コア＝ちょうど2コア（通常コスト2＋維持1＝3コアでは出せない）
    s.players.p1.hand = [C010, C010]
    s.players.p1.trashCards = [C010]
    // 紫の創界石が無いときは使えない（赤の創界石のみ）
    putOnField(s, "p1", RED_STONE, 0)
    assert(!summonModesFor(s, "p1", C010, "hand").some((m) => m.mode.kind === "mainStepSelfSummon"), "010-e1 動かない: 赤の創界石だけでは手札1コスト召喚不可")
    assert(!trashSummonableIndices(s, "p1").includes(0), "010-e1 動かない: 赤の創界石だけではトラッシュ1コスト召喚不可")

    // 紫の創界石を置くと手札・トラッシュの両方が有効
    putOnField(s, "p1", D_PURPLE_STONE, 0)
    assert(summonModesFor(s, "p1", C010, "hand").some((m) => m.mode.kind === "mainStepSelfSummon"), "010-e1 動く: 紫創界石ありで手札1コスト召喚可")
    assert(trashSummonableIndices(s, "p1").includes(0), "010-e1 動く: 紫創界石ありでトラッシュ1コスト召喚可")

    // 手札から1コスト支払って召喚（固定1コスト＋維持1コア）
    act(s, "p1", { type: "summon", handIndex: 0, level: 1, mode: { kind: "mainStepSelfSummon", effectId: "BS55-010-e1" } })
    assert(s.players.p1.reserve === 0, "010-e1: 1コスト支払い＋維持1コアでリザーブ0")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C010), "010-e1: 場に出た")

    // Q8603: 同ターンに2枚目は手札からもトラッシュからも使えない
    s.players.p1.reserve = 5
    assert(!summonModesFor(s, "p1", C010, "hand").some((m) => m.mode.kind === "mainStepSelfSummon"), "010-e1(Q8603): 同名ターン1回で手札2枚目は不可")
    assert(!trashSummonableIndices(s, "p1").includes(0), "010-e1(Q8603): 同名ターン1回でトラッシュからも不可")

    // e2: 自分のメインステップ中、紫の創界石に紫シンボル+1（赤には増えない）
    refreshLevelAsOverrides(s)
    const purpleMain = countSymbols(s.players.p1, ["purple"])
    const redMain = countSymbols(s.players.p1, ["red"])
    assert(purpleMain === 3, `010-e2: 010(1) + 紫創界石(1+1) = 紫3 (実際=${purpleMain})`)
    assert(redMain === 0, `010-e2: 赤創界石(印刷シンボル0)には増えない (実際=${redMain})`)

    // アタックステップでは e2 も e1 も動かない
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["purple"]) === 2, "010-e2 動かない: アタックステップでは紫シンボル追加されない")

    // 次ターンの自分メインステップ：トラッシュから1コスト支払って召喚（ソウルコア不要・固定1コスト）
    s.turn += 2
    s.phase = "main"
    s.players.p1.reserve = 2
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    assert(trashSummonableIndices(s, "p1").includes(0), "010-e1 次ターン: トラッシュ1コスト召喚が再度使える")
    act(s, "p1", { type: "summonFromTrash", trashIndex: 0, level: 1 })
    assert(s.players.p1.reserve === 0, "010-e1 トラッシュ: 固定1コスト＋維持1コアで召喚")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === C010).length === 2, "010-e1 トラッシュ: 2体目が場に出た")
}

// ---- 4. BS55-011（紫創界石で軽減1つ満たす＋召喚時1ドロー） ----
console.log("=== 4. BS55-011 ===")
{
    const s = makeGame("p2460-011")
    s.players.p1.hand = [C011]
    s.players.p1.reserve = 5
    // 紫創界石なし：コスト3
    assert(effectiveCost(s, "p1", getCard(C011), false, [], false, true) === 3, "011-e1 動かない: 紫創界石なしでコスト3")
    // 紫創界石あり（シンボル0扱いでなく、紫シンボル1個＋reductionFill 1 で最小コスト2）
    const ps = putOnField(s, "p1", D_PURPLE_STONE, 0)
    ps.symbolsZeroContinuous = true // 創界石自体のシンボルを0にしても reductionFill で1軽減されることを確認
    assert(effectiveCost(s, "p1", getCard(C011), false, [], false, true) === 2, "011-e1 動く: 紫創界石ありで軽減1つ満たしコスト2")
    const h0 = s.players.p1.hand.length
    act(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(s.players.p1.hand.length === h0, "011-e2: 手札-1 召喚時+1ドロー で元の枚数")
}

// ---- 5. BS55-021 / BS55-021_B（F55A-15・Q8618〜Q8624） ----
console.log("=== 5. BS55-021 / BS55-021_B ===")
{
    // 5a. 021-e1: 召喚時（同名以外の竜騎士を無償召喚＋アタックステップ終了不可 Q8620＋同名ターン1回）
    const s = makeGame("p2460-021-summon")
    s.players.p1.reserve = 10
    s.players.p1.hand = [C021, C021]
    s.players.p1.trashCards = [C010] // 竜騎士ライディーク
    // Q8620: すでに相手のアタックステップ終了予約がある状態
    s.endAttackStepReservations = [{ pid: "p2" }]
    act(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C010), "021-e1: トラッシュの竜騎士を無償召喚")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === C021, "021-e1: 同名「竜騎士長ヴォルスティン」は召喚されない")
    assert(attackStepEndBlockedByEffect(s, "p2"), "021-e1(Q8620): 相手の効果によるアタックステップ終了が封じられる")

    // 同名ターン1回：2体目の召喚時は発揮しない
    s.players.p1.trashCards = [D_RYUKISHI_LV2]
    act(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === D_RYUKISHI_LV2), "021-e1: 同名ターン1回で2体目は召喚時が発揮しない")

    // 5b. 021 《転醒》（Q8618: 相手自身の効果で相手スピリットが消滅/破壊されたときも転醒）＋ 021_B 転醒時回復
    const s2b = makeGame("p2460-021-rebirth2", true)
    s2b.phase = "attack"
    const v21b = putOnField(s2b, "p1", C021, 2) // Lv2
    v21b.isRested = true
    putOnField(s2b, "p2", RED_VANILLA, 1)
    resolveAction(s2b, "p2", null, { type: "destroy", side: "own", count: 1 })
    pickOption(s2b, "p1", "転醒")
    assert(v21b.cardId === C021B, "021 転醒(Q8618): 相手自身の効果による相手スピリット破壊でも転醒")
    assert(!v21b.isRested, "021_B-e1: 転醒時効果で「竜騎士」スピリット1体が回復")

    // 5c. F55A-15（Q8621・Q8622・Q8623・Q8624）
    const s3 = makeGame("p2460-021b-ignorelv")
    s3.phase = "attack"
    const vB = putOnField(s3, "p1", C021B, 2) // Lv2
    const rkLv1 = putOnField(s3, "p1", D_RYUKISHI_LV2, 1) // Lv1（コア1個）
    const nonRk = putOnField(s3, "p1", RED_VANILLA, 1)
    refreshLevelAsOverrides(s3)
    assert(rkLv1.ignoreEffectLevelContinuous === true, "021_B-e2: 自分のアタックステップにLv1竜騎士へ ignoreEffectLevel が付く")
    assert(nonRk.ignoreEffectLevelContinuous !== true, "021_B-e2 動かない: 竜騎士/龍騎皇以外には付かない")
    // Q8621: Lv1 竜騎士がアタックすると Lv2効果(1ドロー)は発揮するが、【合体中】Lv2効果(3ドロー)は合体していないので発揮しない
    const h3 = s3.players.p1.hand.length
    act(s3, "p1", { type: "attack", instanceId: rkLv1.instanceId })
    assert(s3.players.p1.hand.length === h3 + 1, `021_B-e2(Q8621): Lv2効果(1ドロー)のみ発揮し【合体中】(3ドロー)は発揮しない (増=${s3.players.p1.hand.length - h3})`)

    // Q8622: Lv1 の 021（表）がアタックしたとき Lv2・Lv3《転醒》が使える
    const s3b = makeGame("p2460-021b-q8622", true)
    s3b.phase = "attack"
    putOnField(s3b, "p1", C021B, 2) // Lv2
    const frontLv1 = putOnField(s3b, "p1", C021, 1) // Lv1（表、Lv2・Lv3《転醒》）
    refreshLevelAsOverrides(s3b)
    act(s3b, "p1", { type: "attack", instanceId: frontLv1.instanceId })
    pickOption(s3b, "p1", "転醒")
    assert(frontLv1.cardId === C021B, "021_B-e2(Q8622): Lv1でもLv2・Lv3《転醒》が使える")

    // Q8623: 021_B が2体（A=2コアLv2, B=1コアLv1）→ Aから1コア取り除くと循環維持せず両方消える
    const s4 = makeGame("p2460-021b-q8623")
    s4.phase = "attack"
    const vA = putOnField(s4, "p1", C021B, 2) // Lv2
    const vB2 = putOnField(s4, "p1", C021B, 1) // Lv1
    refreshLevelAsOverrides(s4)
    assert(vA.ignoreEffectLevelContinuous === true && vB2.ignoreEffectLevelContinuous === true, "Q8623 前提: AがLv2の間はA・B両方に付く")
    vA.cores = 1 // A が Lv1 に落ちる
    refreshLevelAsOverrides(s4)
    assert(vA.ignoreEffectLevelContinuous !== true && vB2.ignoreEffectLevelContinuous !== true, "Q8623: 両方Lv1になったら循環維持せず両方とも失う")

    // メインステップでは効かない
    vA.cores = 2
    s4.phase = "main"
    refreshLevelAsOverrides(s4)
    assert(vA.ignoreEffectLevelContinuous !== true, "021_B-e2 動かない: メインステップでは付かない")
    void vB
}

// ---- 6. BS55-026（F55A-16・Q8636・Q27202・Q27203） ----
console.log("=== 6. BS55-026 ===")
{
    // 6a. 動く（対話あり）：自分の緑の創界石を配置→手札から無償召喚→ライフ3以上なら次の自分スタートステップまでライフ1しか減らない
    const s = makeGame("p2460-026-ok", true)
    s.players.p1.reserve = 10
    s.players.p1.hand = [GREEN_STONE, C026]
    s.players.p1.life = 5
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    s.interactiveTargets = false
    pickOption(s, "p1", "召喚する")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C026), "026-e2: 緑の創界石配置で手札から無償召喚")
    // 相手ターンでライフ2点ダメージを受けても1しか減らない
    s.turnPlayer = "p2"
    s.phase = "attack"
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s.players.p1.life === 4, `026-e2 then: ライフは1しか減らない (life=${s.players.p1.life})`)

    // 6b. 動かない：紫の創界石配置では誘発しない
    const s2 = makeGame("p2460-026-no")
    s2.players.p1.reserve = 10
    s2.players.p1.hand = [D_PURPLE_STONE, C026]
    act(s2, "p1", { type: "setNexus", handIndex: 0 })
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === C026), "026-e2 動かない: 紫の創界石配置では誘発しない")

    // 6c. e1: お互いの効果でフィールドから手札/デッキに戻らない
    const s3 = makeGame("p2460-026-e1")
    const sp26 = putOnField(s3, "p1", C026, 1)
    resolveAction(s3, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s3.players.p1.field.spirits.some((x) => x.instanceId === sp26.instanceId), "026-e1: 相手の効果で手札に戻らない")
}

// ---- 7. BS55-028（F55A-18・アタック不可・耐性・手札耐性） ----
console.log("=== 7. BS55-028 ===")
{
    const s = makeGame("p2460-028")
    const sp28 = putOnField(s, "p1", C028, 2) // Lv2
    // e1a / e1b: アタック不可＋相手の効果を受けない
    assert(activeConstraints(s, "p1", sp28).some((c) => c.type === "cantAttack"), "028-e1a: アタック不可")
    assert(boardResistanceAgainst(s, "p1", sp28, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "magic" }) !== null, "028-e1b: 相手の効果を受けない")

    // e2 (F55A-18): 相手のターン中、相手のスピリットのコアは相手によって1個より少なくならない
    s.turnPlayer = "p2"
    s.phase = "main"
    const oppSp1 = putOnField(s, "p2", RED_VANILLA, 1)
    const oppSp2 = putOnField(s, "p2", RED_VANILLA, 2)
    s.players.p2.reserve = 0
    // 手動コア移動：1個のスピリットから移動は拒否
    const moveErr = handleAction(s, "p2", { type: "moveCore", instanceId: oppSp1.instanceId, direction: "remove" })
    assert(moveErr !== null, "028-e2: 相手ターンに1個スピリットから手動移動できない")
    // 2個のスピリットから1個移動は可能（1個残る）
    const moveOk = handleAction(s, "p2", { type: "moveCore", instanceId: oppSp2.instanceId, direction: "remove" })
    assert(moveOk === null && oppSp2.cores === 1, "028-e2: 2個スピリットから1個移動は可能")
    // 相手自身の召喚コスト支払い：1個スピリットから払えない
    s.players.p2.hand = [RED_VANILLA]
    s.players.p2.reserve = 1 // 維持1コアのみ、コスト1を oppSp1 から払おうとする
    const payErr = handleAction(s, "p2", { type: "summon", handIndex: 0, level: 1, paySources: [{ instanceId: oppSp1.instanceId, count: 1 }] })
    assert(payErr !== null, "028-e2: 相手ターンに1個スピリットからコスト支払いできない")
    // 相手自身の効果によるコア除去：1個より少なくならない
    resolveAction(s, "p2", null, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", count: 1 })
    assert(oppSp1.cores === 1 && oppSp2.cores === 1, "028-e2: 相手自身の効果でも1個より少なくならない")
    // BS55-028 の持ち主（p1）の効果なら普通に0個（消滅）にできる
    resolveAction(s, "p1", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", count: 1 })
    assert(s.players.p2.field.spirits.length === 1, "028-e2: 自分の効果による除去は通常どおり消滅させられる")

    // e3: Lv2で手札の「黄泉」「神産」は相手の効果を受けない
    s.players.p1.hand = [D_YOMI_CARD, RED_VANILLA]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1, random: true })
    assert(s.players.p1.hand.includes(D_YOMI_CARD), "028-e3: 「黄泉」は相手の効果で破棄されない（選ばれたら公開して守る）")
    s.players.p1.hand = [RED_VANILLA]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1, random: true })
    assert(s.players.p1.hand.length === 0, "028-e3 動かない: 「黄泉」「神産」でないカードは破棄される")

    // 自分のターンでは e2 は効かない
    s.turnPlayer = "p1"
    const oppSp3 = s.players.p2.field.spirits[0]!
    resolveAction(s, "p2", null, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", count: 1 })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp3.instanceId), "028-e2 動かない: 自分のターン中は効かない")
}

// ---- 8. BS55-030（F55A-16・Q8640） ----
console.log("=== 8. BS55-030 ===")
{
    // 8a. 動く（対話あり）：相手が6色ネクサスを配置→手札から無償召喚→相手手札1枚を内容を見ないで破棄
    const s = makeGame("p2460-030-ok", true)
    s.turnPlayer = "p2"
    s.players.p2.reserve = 10
    s.players.p2.hand = [D_SIX_COLOR_NEX, RED_VANILLA, RED_VANILLA]
    s.players.p1.hand = [C030]
    s.players.p1.reserve = 2
    act(s, "p2", { type: "setNexus", handIndex: 0 })
    s.interactiveTargets = false
    pickOption(s, "p1", "召喚する")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C030), "030-e1: 相手の6色ネクサス配置で手札から無償召喚")
    assert(s.players.p2.hand.length === 1, "030-e1 then: 相手の手札1枚を破棄")

    // 8b. 動かない：相手の単色ネクサス配置では誘発しない
    const s2 = makeGame("p2460-030-no")
    s2.turnPlayer = "p2"
    s2.players.p2.reserve = 10
    s2.players.p2.hand = [D_NORM_NEX_ONDESTROY]
    s2.players.p1.hand = [C030]
    s2.players.p1.reserve = 2
    act(s2, "p2", { type: "setNexus", handIndex: 0 })
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === C030), "030-e1 動かない: 相手の単色ネクサス配置では誘発しない")

    // 8c. e2 (Q8640): Lv2アタック時、相手はバースト効果を発揮できない（相手の効果を受けないバーストも止まる）
    const s3 = makeGame("p2460-030-burst")
    s3.phase = "attack"
    const sp30 = putOnField(s3, "p1", C030, 3) // Lv2
    s3.players.p2.burst = D_IMMUNE_BURST
    s3.players.p2.burstSet = true
    const p2Hand3 = s3.players.p2.hand.length
    act(s3, "p1", { type: "attack", instanceId: sp30.instanceId })
    assert(s3.players.p2.hand.length === p2Hand3 && s3.players.p2.trashCards.includes(D_IMMUNE_BURST), "030-e2(Q8640): Lv2アタック時、相手のバーストは発動しても効果を発揮せずトラッシュに置かれる")
    const s4 = makeGame("p2460-030-burst-lv1")
    s4.phase = "attack"
    s4.players.p2.burst = D_IMMUNE_BURST
    s4.players.p2.burstSet = true
    const p2Hand4b = s4.players.p2.hand.length
    act(s4, "p1", { type: "attack", instanceId: putOnField(s4, "p1", C030, 1).instanceId })
    assert(s4.players.p2.hand.length === p2Hand4b + 2, "030-e2 動かない: Lv1のアタックなら相手のバースト効果は発揮される")
}

console.log("✅ part2460 完了")
