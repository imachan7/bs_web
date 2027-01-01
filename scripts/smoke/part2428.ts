// smoke パート2428（BS53-t3 15枚18面 ＋ 部品 F53B-1・F53B-2・F53B-3・F53B-12）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    getCard,
    placeBurst,
    putOnField,
    resolveAction,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData, EffectAction } from "../../server/src/type"
import { addCount, countOf } from "../../server/src/logic/count"
import { applyDeclaredBursts } from "../../server/src/logic/keywords/burst"
import { attachBrave } from "../../server/src/logic/brave"
import { refreshSpirit } from "../../server/src/logic/state/exhaust"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { effectiveBp, instanceSymbolCount } from "../../shared/rules"
import { cardHasFamily } from "../../shared/rules/keywordState"
import { currentLevel } from "../../shared/rules/level"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const RED_SEIRYU = "BS07-001" // レイニードル（赤・星竜・コスト1）
const BLUE_NEXUS_C3 = "BS03-113" // 力奪う凱旋門（青1色ネクサス・コスト3）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤1色ネクサス）
const YELLOW_KIGEN_C5 = "BS52-044" // 君想うトリックスター（黄・起幻・コスト5）
const YELLOW_SP_C0 = "BS02-050" // コリスタル（黄1色・コスト0）
const WHITE_SP = "BS01-074" // バーサーカー・ガン（白1色スピリット・コスト1）
const PURPLE_KIGEN_C4 = "BS52-014" // 吸血男爵レザールード（紫・起幻・コスト4）
const PURPLE_KIGEN_C8 = "BS52-019" // 吸血伯爵エル・サルバトール（紫・起幻・コスト8）
const WBS_C5 = "BS53-060" // WBSレスラー シュリア（青・WBS・コスト5）
const WBS_C4 = "BS53-059" // WBSレスラー マスク・ザ・ミステリオ（青・WBS・コスト4）
const WBS_SEEKER = "BS53-056" // ゴッドシーカー WBS専属実況者ヴィハーン（破棄時誘発）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス（Lv3:1コア・1シンボル）
const ULT_BUSO = "BS24-068" // アルティメット・エムブラ（白・武装・1シンボル）
const THOTH_GW = "BS47-X08" // 創界神トト（【神域】：武装アルティメット耐性）
const VODAN = "BS40-X04" // 槍煌神機ヴォーダン（手札で相手の効果で破棄されない：Q8409）
const ALEX_BURST = "BS52-RV007" // 選ばれし探索者アレックス（セット中耐性バースト：Q8410）
const MAGIC_DESTROY_4000 = "BS01-121" // フレイムダンス（赤マジック・BP4000以下破壊）
const BRAVE_DESTROY_MAGIC = "BS12-076" // ブレイヴブレイク（ブレイヴ1つ破壊）
const BRAVE_C4 = "BS10-062" // 砲竜バル・ガンナー（赤ブレイヴ・コスト4）

const LAKSHMI_ID = "TEST-LAKSHMI-2428"
const BLUE_NEXUS_C5_ID = "TEST-BLUE-NEXUS-C5-2428"
const WHITE_NEXUS_ID = "TEST-WHITE-NEXUS-2428"
const YELLOW_MULTI_ID = "TEST-YELLOW-MULTI-2428"
const WHITE_MULTI_ID = "TEST-WHITE-MULTI-2428"
const ULT_IMMUNE_ID = "TEST-ULT-IMMUNE-2428"
const ULT_EXHAUST_IMMUNE_ID = "TEST-ULT-EXHAUST-IMMUNE-2428"
const SP_IMMUNE_ID = "TEST-SP-IMMUNE-2428"
const SP_SYM2_ID = "TEST-SP-SYM2-2428"
const SP_C4_ID = "TEST-SP-C4-2428"
const SP_C5_ID = "TEST-SP-C5-2428"
const SP_C6_ID = "TEST-SP-C6-2428"
const SP_ONDESTROY_ID = "TEST-SP-ONDESTROY-2428"
const SP_YAZOKU_ID = "TEST-SP-YAZOKU-2428"
const MAGIC_EXHAUST_ID = "TEST-MAGIC-EXHAUST-2428"

const SYNTH_CARDS: CardData[] = [
    {
        cardId: LAKSHMI_ID,
        name: "創界神ラクシュミー",
        type: "nexus",
        nexusKind: "grandwalker",
        colors: ["blue"],
        cost: 2,
        reduction: ["blue"],
        family: ["創界神", "ウル"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "《神託》〔起幻＆青〕",
        oracle: {
            targets: [{ family: "起幻", color: "blue" }],
            limit: null,
        },
        coreLimit: null,
        effects: [
            {
                id: `${LAKSHMI_ID}-e1`,
                kind: "activated",
                timing: "main",
                levels: [1],
                action: { type: "tenshin", bp: 10000, until: "turn" },
            },
            {
                id: `${LAKSHMI_ID}-e2`,
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "discard", from: "hand", side: "own", count: 1 },
            },
        ],
    },
    {
        cardId: BLUE_NEXUS_C5_ID,
        name: "テスト青ネクサス5",
        type: "nexus",
        nexusKind: "normal",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: WHITE_NEXUS_ID,
        name: "テスト白1色ネクサス",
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
    },
    {
        cardId: YELLOW_MULTI_ID,
        name: "テスト黄赤多色スピリット",
        type: "spirit",
        colors: ["yellow", "red"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: WHITE_MULTI_ID,
        name: "テスト白青多色スピリット",
        type: "spirit",
        colors: ["white", "blue"],
        cost: 3,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: ULT_IMMUNE_ID,
        name: "テスト耐性アルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 12000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv3 このアルティメットは相手の効果を受けない。",
        effects: [
            {
                id: `${ULT_IMMUNE_ID}-e1`,
                kind: "constraint",
                levels: [3],
                constraint: { type: "immuneToEffects", from: "opponent" },
            },
        ],
    },
    {
        cardId: ULT_EXHAUST_IMMUNE_ID,
        name: "テスト疲労不可アルティメット",
        type: "ultimate",
        colors: ["green"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 12000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "Lv3 このアルティメットは相手の効果で疲労しない。",
        effects: [
            {
                id: `${ULT_EXHAUST_IMMUNE_ID}-e1`,
                kind: "constraint",
                levels: [3],
                constraint: { type: "cantExhaustByOpponentEffect" },
            },
        ],
    },
    {
        cardId: SP_IMMUNE_ID,
        name: "テスト耐性スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1 このスピリットは相手の効果を受けない。",
        effects: [
            {
                id: `${SP_IMMUNE_ID}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent" },
            },
        ],
    },
    {
        cardId: SP_SYM2_ID,
        name: "テスト2シンボルスピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red", "red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_C4_ID,
        name: "テストコスト4スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 2, bp: 5000 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_C5_ID,
        name: "テストコスト5スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_C6_ID,
        name: "テストコスト6スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 6,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: SP_ONDESTROY_ID,
        name: "テスト破壊時ドロー",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットの破壊時』1ドロー。",
        effects: [
            {
                id: `${SP_ONDESTROY_ID}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: SP_YAZOKU_ID,
        name: "テスト夜族スピリット",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["夜族"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: MAGIC_EXHAUST_ID,
        name: "テスト疲労マジック",
        type: "magic",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を疲労させる。",
        effects: [
            {
                id: `${MAGIC_EXHAUST_ID}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "exhaust", count: 1, filter: { kinds: ["spirit"] } },
            },
        ],
    },
]
for (const c of SYNTH_CARDS) CARD_DB.set(c.cardId, c)

function setupAttack(interactive = false): GameState {
    const s = createGame("bs53-t3", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 20 }, p2: { [VANILLA]: 20 } })
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.turn = 2
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    if (interactive) s.interactiveTargets = true
    return s
}

function setupMain(interactive = false): GameState {
    const s = setupAttack(interactive)
    s.phase = "main"
    return s
}

function passBothFlash(s: GameState): void {
    for (let i = 0; i < 8; i++) {
        if (!s.isFlashTiming || s.pendingChoice) break
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function runUnblockedBattle(s: GameState, attacker: CardInstance): void {
    const r = act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(r === null, `アタック宣言成功: ${r ?? ""}`)
    passBothFlash(s)
    if (s.battle && !s.pendingChoice) {
        act(s, "p2", { type: "takeLife" })
        passBothFlash(s)
    }
}

function chooseOpt(s: GameState, idx = 0): void {
    const ch = s.pendingChoice
    assert(ch != null, "選択待ちが出ている")
    if (ch!.kind === "option" && ch!.options && ch!.options[idx] !== undefined) {
        act(s, ch!.pid, { type: "resolveChoice", option: ch!.options[idx] })
    } else if (ch!.kind === "target" && ch!.candidates && ch!.candidates[idx] !== undefined) {
        act(s, ch!.pid, { type: "resolveChoice", instanceId: ch!.candidates[idx] })
    } else if (ch!.kind === "card") {
        act(s, ch!.pid, { type: "resolveChoice", cardIndex: idx })
    } else {
        act(s, ch!.pid, { type: "resolveChoice" })
    }
}

function answerYes(s: GameState): void {
    chooseOpt(s, 0)
}

function answerNo(s: GameState): void {
    const ch = s.pendingChoice
    assert(ch != null, "確認待ちが出ている")
    if (ch!.optional) act(s, ch!.pid, { type: "resolveChoice" })
    else if (ch!.kind === "option" && ch!.options && ch!.options.length > 1) {
        const last = ch!.options[ch!.options.length - 1]
        if (last !== undefined) act(s, ch!.pid, { type: "resolveChoice", option: last })
    } else act(s, ch!.pid, { type: "resolveChoice" })
}

function magicActOf(cardId: string, idx: number): EffectAction {
    const e = getCard(cardId).effects[idx]
    if (e?.kind !== "magic") throw new Error(`magic effect not found: ${cardId}[${idx}]`)
    return e.action
}

function acceptRebirth(s: GameState, cardName?: string): void {
    assert(s.pendingChoice != null, `転醒確認待ちが出ている${cardName ? ` (${cardName})` : ""}`)
    assert(s.pendingChoice!.sourceCardId !== undefined && s.pendingChoice!.effectDefId !== undefined, "選択待ちに sourceCardId/effectDefId あり")
    if (s.pendingChoice!.kind === "option" && s.pendingChoice!.options) {
        const idx = cardName ? s.pendingChoice!.options.findIndex((o) => o.includes(cardName)) : 0
        chooseOpt(s, idx >= 0 ? idx : 0)
    } else {
        chooseOpt(s, 0)
    }
}

function cleanup(): void {
    for (const c of SYNTH_CARDS) CARD_DB.delete(c.cardId)
}

// =========================================================================
// 1. BS53-049 アマビエ
// =========================================================================
{
    const s = setupAttack()
    const amabie = putOnField(s, "p1", "BS53-049", 1)
    const opp = putOnField(s, "p2", VANILLA, 1)

    // 動かない：アタック不可・ブロック不可
    const atkRes = act(s, "p1", { type: "attack", instanceId: amabie.instanceId })
    assert(atkRes !== null, "BS53-049: アタックできない")
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: opp.instanceId })
    passBothFlash(s)
    const blkRes = act(s, "p1", { type: "block", instanceId: amabie.instanceId })
    assert(blkRes !== null, "BS53-049: ブロックできない")
    act(s, "p1", { type: "takeLife" })
    passBothFlash(s)

    // 動かない：相手のスピリット/ネクサス効果を受けない（マジック効果は受ける）
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === amabie.instanceId), "BS53-049: 相手スピリット効果を受けない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "nexus")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === amabie.instanceId), "BS53-049: 相手ネクサス効果を受けない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === amabie.instanceId), "BS53-049: 相手マジック効果は受ける")
}
{
    // 動く：黄の起幻コスト5以上スピリットのバトル終了時にライフ+1／2体並べても重複しない
    const s = setupAttack()
    putOnField(s, "p1", "BS53-049", 1)
    putOnField(s, "p1", "BS53-049", 1)
    const atk1 = putOnField(s, "p1", YELLOW_KIGEN_C5, 1)
    s.players.p1.life = 3
    runUnblockedBattle(s, atk1)
    assert(s.players.p1.life === 4, `BS53-049: 黄起幻コスト5バトル終了でライフ+1・重複しない (got ${s.players.p1.life})`)

    // 動く：転醒後スピリットのバトル終了時にライフ+1
    const backSp = putOnField(s, "p1", "BS53-054_B", 1)
    runUnblockedBattle(s, backSp)
    assert(s.players.p1.life === 5, `BS53-049: 転醒後スピリットバトル終了でライフ+1 (got ${s.players.p1.life})`)

    // 動かない：非対象スピリット（赤コスト1）では増えない
    const plain = putOnField(s, "p1", VANILLA, 1)
    runUnblockedBattle(s, plain)
    assert(s.players.p1.life === 5, "BS53-049: 非対象スピリットのバトル終了ではライフ増えない")
}
{
    // 動かない：バトル中に破壊されて場から離れたスピリットはバトル終了時に不発（Q24223・Q31607・Q17094）
    const s = setupAttack()
    putOnField(s, "p1", "BS53-049", 1)
    const atk = putOnField(s, "p1", YELLOW_KIGEN_C5, 1) // BP3000
    const blocker = putOnField(s, "p2", SP_C6_ID, 1) // BP6000
    s.players.p1.life = 3
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(s)
    act(s, "p2", { type: "block", instanceId: blocker.instanceId })
    passBothFlash(s)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === atk.instanceId), "BS53-049: アタッカーはバトル破壊で場から離れた")
    assert(s.players.p1.life === 3, "BS53-049: バトル中に場から離れたスピリットではライフ+1しない")
}

// =========================================================================
// 2. BS53-054 想竜王ジュラン ＋ BS53-054_B 火山竜王ジュラン
// =========================================================================
{
    // 召喚時：Lv1相手スピリット2体 vs Lv3相手アルティメット2体をデッキ下へ
    const s = setupMain(true)
    s.players.p1.hand = ["BS53-054"]
    s.players.p1.reserve = 10
    const o1 = putOnField(s, "p2", SP_C4_ID, 1) // Lv1
    const o2 = putOnField(s, "p2", VANILLA, 1) // Lv1
    const oLv2 = putOnField(s, "p2", SP_C4_ID, 2) // Lv2（対象外）
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
    answerYes(s) // 召喚時任意
    assert(s.pendingChoice?.kind === "option", "BS53-054: 召喚時モード選択が出る")
    chooseOpt(s, 0) // Lv1スピリット2体
    while (s.pendingChoice) {
        if (s.pendingChoice.kind === "target") {
            chooseOpt(s, 0)
        } else {
            chooseOpt(s, 0)
        }
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId || x.instanceId === o2.instanceId), "BS53-054: Lv1相手スピリット2体がデッキ下へ")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oLv2.instanceId), "BS53-054: Lv2相手スピリットは戻らない")
}
{
    // 召喚時：モード2（Lv3アルティメット2体）
    const s = setupMain(true)
    s.players.p1.hand = ["BS53-054"]
    s.players.p1.reserve = 10
    const u1 = putOnField(s, "p2", ULT_RED, 1) // Lv3
    const u2 = putOnField(s, "p2", ULT_BUSO, 1) // Lv3
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
    answerYes(s)
    chooseOpt(s, 1) // Lv3アルティメット2体
    while (s.pendingChoice) {
        if (s.pendingChoice.kind === "target") {
            chooseOpt(s, 0)
        } else {
            chooseOpt(s, 0)
        }
    }
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === u1.instanceId || x.instanceId === u2.instanceId), "BS53-054: Lv3相手アルティメット2体がデッキ下へ")
}
{
    // Lv2アタック時：ターン1回ライフ+1（同ターン2回目不可、Lv1不可）
    const s = setupAttack()
    const j1 = putOnField(s, "p1", "BS53-054", 1) // Lv1
    s.players.p1.life = 3
    addCount(s, "p1", 4) // 転醒不可にする
    runUnblockedBattle(s, j1)
    assert(s.players.p1.life === 3, "BS53-054: Lv1アタック時ではライフ増えない")

    j1.cores = 2 // Lv2
    refreshSpirit(s, "p1", j1)
    runUnblockedBattle(s, j1)
    assert(s.players.p1.life === 4, "BS53-054: Lv2アタック時でライフ+1")
    refreshSpirit(s, "p1", j1)
    runUnblockedBattle(s, j1)
    assert(s.players.p1.life === 4, "BS53-054: 同ターン2回目はライフ増えない")
}
{
    // 転醒＋B面転醒時（F53B-1 Q8392/Q8393）＋B面フラッシュ回復
    const s = setupAttack(true)
    const juran = putOnField(s, "p1", "BS53-054", 2) // Lv2
    const yAtk = putOnField(s, "p1", YELLOW_KIGEN_C5, 1)
    const uImm = putOnField(s, "p2", ULT_IMMUNE_ID, 1) // アルティメット自身耐性（Q8392：貫通可）
    const sym2 = putOnField(s, "p2", SP_SYM2_ID, 1) // 2シンボル（対象外）
    const oppNex = putOnField(s, "p2", RED_NEXUS, 0)

    act(s, "p1", { type: "attack", instanceId: yAtk.instanceId })
    acceptRebirth(s, "想竜王ジュラン")
    // 転醒時効果：uImm（1シンボル・自身耐性）を破壊（F53B-1 Q8392）
    assert(juran.cardId === "BS53-054_B", "BS53-054: 黄コスト5アタックで転醒")
    assert(countOf(s, "p1") === 1, "BS53-054_B: 転醒でカウント+1")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === uImm.instanceId), "BS53-054_B: アルティメット自身耐性を貫通破壊 (Q8392)")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === sym2.instanceId), "BS53-054_B: シンボル2つは破壊されない")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    passBothFlash(s)

    // Q8393：創界神トト【神域】のネクサス由来耐性を持つ武装アルティメットは貫通不可
    const thoth = putOnField(s, "p2", THOTH_GW, 4)
    const uBuso = putOnField(s, "p2", ULT_BUSO, 1)
    // トト【神域】相当のネクサス由来耐性を一時効果で付与
    resolveAction(s, "p2", thoth, { type: "timedEffect", duration: "turn", side: "own", count: 1, filter: { kinds: ["ultimate"], family: "武装" }, content: [{ type: "immune", from: "opponent" }] }, undefined, ["white"], "nexus")
    act(s, "p1", { type: "attack", instanceId: juran.instanceId })
    // アタック時効果：uBuso はネクサス由来耐性のため破壊できない
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === uBuso.instanceId), "BS53-054_B: ネクサス由来耐性のアルティメットは破壊不可 (Q8393)")

    // B面Lv2-3フラッシュ『このスピリットのアタック時』：相手ネクサス1つ破壊で回復
    assert(juran.isRested, "BS53-054_B: アタック中で疲労状態")
    passBothFlash(s) // p2 優先権→パスすると p1 へ
    // p1フラッシュ起動
    const s2 = setupAttack()
    const jB = putOnField(s2, "p1", "BS53-054_B", 2)
    putOnField(s2, "p2", RED_NEXUS, 0)
    act(s2, "p1", { type: "attack", instanceId: jB.instanceId })
    act(s2, "p2", { type: "pass" })
    const actRes = act(s2, "p1", { type: "activateAbility", instanceId: jB.instanceId, effectId: "BS53-054_B-e2" })
    assert(actRes === null, `BS53-054_B: アタック中フラッシュで相手ネクサス破壊→回復 (${actRes ?? ""})`)
    assert(!jB.isRested, "BS53-054_B: 回復した")
    assert(s2.players.p2.field.nexuses.length === 0, "BS53-054_B: 相手ネクサス破壊済み")
    void oppNex
}
{
    // BS53-054 動かない：カウント4以上／コスト4以下黄では転醒不可
    const s = setupAttack(true)
    const juran = putOnField(s, "p1", "BS53-054", 1)
    const yC0 = putOnField(s, "p1", YELLOW_SP_C0, 1)
    act(s, "p1", { type: "attack", instanceId: yC0.instanceId })
    assert(!s.pendingChoice && juran.cardId === "BS53-054", "BS53-054: コスト4以下黄アタックでは転醒不可")
}

// =========================================================================
// 3. BS53-058 スマラクト・ゴレム
// =========================================================================
{
    // 召喚時無償配置（コスト4以下青ネクサス）＆同ターンにアタック時で2回目は使えない
    const s = setupMain()
    s.players.p1.hand = ["BS53-058"]
    s.players.p1.trashCards = [BLUE_NEXUS_C3, BLUE_NEXUS_C5_ID, RED_NEXUS, LAKSHMI_ID]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === BLUE_NEXUS_C3), "BS53-058: 召喚時トラッシュのコスト3青ネクサス無償配置")
    assert(s.players.p1.field.nexuses.length === 1, "BS53-058: コスト5・赤・創界神は配置されない")

    // 同ターンにアタックしても2回目は配置しない
    s.players.p1.trashCards.push(BLUE_NEXUS_C3)
    s.phase = "attack"
    const golem = s.players.p1.field.spirits.find((x) => x.cardId === "BS53-058")!
    act(s, "p1", { type: "attack", instanceId: golem.instanceId })
    assert(s.players.p1.field.nexuses.length === 1, "BS53-058: 同ターンに召喚時とアタック時で2回は使えない")
}
{
    // Lv2アタック時：ブレイヴコスト無視＋カウント1につき上限+1
    const s = setupAttack()
    const golem = putOnField(s, "p1", "BS53-058", 2) // Lv2
    const targetC4 = putOnField(s, "p2", SP_C4_ID, 1)
    attachBrave(s, "p2", targetC4, putOnField(s, "p2", BRAVE_C4, 1)) // 合計コスト8だが本体4
    const targetC5 = putOnField(s, "p2", SP_C5_ID, 1) // 本体5（カウント0不可）

    act(s, "p1", { type: "attack", instanceId: golem.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === targetC4.instanceId), "BS53-058: カウント0で本体コスト4(ブレイヴ合体合計8)を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === targetC5.instanceId), "BS53-058: カウント0で本体コスト5は破壊不可")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    passBothFlash(s)

    // カウント2なら本体コスト6以下を破壊
    addCount(s, "p1", 2)
    const targetC6 = putOnField(s, "p2", SP_C6_ID, 1)
    refreshSpirit(s, "p1", golem)
    act(s, "p1", { type: "attack", instanceId: golem.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === targetC6.instanceId), "BS53-058: カウント2で本体コスト6を破壊")
}

// =========================================================================
// 4. BS53-063 WBS王者ゼオフィラス ＋ BS53-063_B 殻面の王者ゼオフィライダー・WBS
// =========================================================================
{
    // Q8414：WBSスピリット効果で手札破棄→手元に置く＆BS53-056の破棄時誘発も発火
    const s = setupMain(true)
    const wbs = putOnField(s, "p1", WBS_C5, 1)
    putOnField(s, "p1", WBS_SEEKER, 1)
    s.players.p1.hand = ["BS53-063"]
    resolveAction(s, "p1", wbs, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "spirit")
    assert(s.pendingChoice != null, "BS53-063: 手札破棄時に手元に置く確認が出る")
    answerYes(s)
    assert(s.players.p1.tegamoto.includes("BS53-063"), "BS53-063: トラッシュの代わりに手元に置かれた (Q8414)")
    assert(!s.players.p1.trashCards.includes("BS53-063"), "BS53-063: トラッシュには置かれていない")
}
{
    // Q8409：手元から召喚時→相手手札にヴォーダンがあれば公開してそれ以外を破棄し3ドローはしない
    const s = setupMain()
    s.players.p1.tegamoto = ["BS53-063"]
    s.players.p1.reserve = 10
    s.players.p2.hand = [VODAN, VANILLA]
    const deckBefore = s.players.p2.deck.length
    act(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, paySources: [], cores: 1 })
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === VODAN, "BS53-063: ヴォーダン以外を破棄 (Q8409)")
    assert(s.players.p2.deck.length === deckBefore, "BS53-063: すべて破棄できなかったので相手は3ドローしない (Q8409)")

    // すべて破棄できたときは相手が3ドローする
    const s2 = setupMain()
    s2.players.p1.tegamoto = ["BS53-063"]
    s2.players.p1.reserve = 10
    s2.players.p2.hand = [VANILLA, VANILLA]
    act(s2, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, paySources: [], cores: 1 })
    assert(s2.players.p2.hand.length === 3, `BS53-063: 相手手札すべて破棄→相手3ドロー (got ${s2.players.p2.hand.length})`)

    // 動かない：手札から召喚時は不発
    const s3 = setupMain()
    s3.players.p1.hand = ["BS53-063"]
    s3.players.p1.reserve = 10
    s3.players.p2.hand = [VANILLA]
    act(s3, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 1 })
    assert(s3.players.p2.hand.length === 1, "BS53-063: 手札からの召喚では相手手札を破棄しない")
}
{
    // 転醒＋B面転醒時（Q8410：セット中耐性バーストも効果発揮せずトラッシュ）＋B面フラッシュ重疲労（F53B-1 Q8412/Q8413）
    const s = setupAttack(true)
    const zeo = putOnField(s, "p1", "BS53-063", 2) // Lv2
    placeBurst(s, "p2", ALEX_BURST)
    const uExhImm = putOnField(s, "p2", ULT_EXHAUST_IMMUNE_ID, 1) // 疲労不可アルティメット（Q8412）
    const thoth = putOnField(s, "p2", THOTH_GW, 4)
    const uBuso = putOnField(s, "p2", ULT_BUSO, 1)
    resolveAction(s, "p2", thoth, { type: "timedEffect", duration: "turn", side: "own", count: 1, filter: { kinds: ["ultimate"], family: "武装" }, content: [{ type: "immune", from: "opponent" }] }, undefined, ["white"], "nexus")

    act(s, "p1", { type: "attack", instanceId: zeo.instanceId })
    acceptRebirth(s, "WBS王者ゼオフィラス")
    assert(zeo.cardId === "BS53-063_B", "BS53-063: Lv2アタック時に転醒")
    assert(countOf(s, "p1") === 1, "BS53-063_B: カウント+1")

    // Q8412：B面Lv2フラッシュで疲労不可アルティメットを重疲労できる
    act(s, "p2", { type: "pass" })
    const fxRes = act(s, "p1", { type: "activateAbility", instanceId: zeo.instanceId, effectId: "BS53-063_B-e2" })
    assert(fxRes === null, `BS53-063_B: フラッシュ起動成功 (${fxRes ?? ""})`)
    // 候補は uExhImm のみ（uBuso はネクサス由来耐性のため対象外：Q8413）
    assert(uExhImm.heavyRested === true, "BS53-063_B: 疲労不可アルティメットを重疲労させた (Q8412)")
    assert(!uBuso.isRested && !uBuso.heavyRested, "BS53-063_B: ネクサス由来耐性アルティメットは重疲労できない (Q8413)")

    // 同ターン2回目不可
    const fxRes2 = act(s, "p1", { type: "activateAbility", instanceId: zeo.instanceId, effectId: "BS53-063_B-e2" })
    assert(fxRes2 !== null, "BS53-063_B: 同ターン2回目は起動不可")

    // Q8410：ライフ減少でアレックス発動しても効果発揮せずトラッシュへ
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    passBothFlash(s)
    if (s.pendingChoice != null) answerYes(s)
    applyDeclaredBursts(s)
    assert(s.players.p2.field.spirits.every((x) => x.cardId !== ALEX_BURST), "BS53-063_B: アレックスのバースト効果は発揮しない (Q8410)")
}

// =========================================================================
// 5. BS53-066 ラクシュミーの筋肉神殿 ＋ BS53-066_B WBSトレーナー マクガルド（F53B-2）
// =========================================================================
{
    // F53B-2 Q23114：創界神ラクシュミー配置時《神託》でデッキからトラッシュに置かれる代わりに通常コスト配置
    // 配置時《神託》ではコアが増えず、転醒ネクサス配置の《神託》で1個だけ増える
    const s = setupMain(true)
    s.players.p1.hand = [LAKSHMI_ID]
    s.players.p1.reserve = 10
    s.players.p1.deck = ["BS53-066", VANILLA, VANILLA, VANILLA, VANILLA] // デッキ上3枚に BS53-066 + ハズレ2枚
    const dep = act(s, "p1", { type: "setNexus", handIndex: 0, paySources: [] })
    assert(dep === null, `BS53-066 Q23114: ラクシュミー配置成功 (${dep ?? ""})`)
    // 配置時《神託》の確認待ちが出たら「はい」で《神託》を実行する
    if (s.pendingChoice?.sourceCardId === LAKSHMI_ID) answerYes(s)
    assert(s.pendingChoice != null, "BS53-066 Q23114: 《神託》でトラッシュに置かれる代わりに配置の確認待ちが出る")
    assert(s.pendingChoice!.sourceCardId === "BS53-066" && s.pendingChoice!.effectDefId === "BS53-066-e1", `BS53-066 Q23114: 選択待ちに sourceCardId/effectDefId あり (got ${s.pendingChoice!.sourceCardId}/${s.pendingChoice!.effectDefId})`)
    answerYes(s)
    // 任意コア置き確認があれば0個で完了
    while (s.pendingChoice) {
        if (s.pendingChoice.kind === "option" && s.pendingChoice.optional) answerNo(s)
        else if (s.pendingChoice.kind === "option") chooseOpt(s, 0)
        else break
    }
    const temple = s.players.p1.field.nexuses.find((n) => n.cardId === "BS53-066")
    const lakshmi = s.players.p1.field.grandwalkers.find((g) => g.cardId === LAKSHMI_ID)
    assert(temple !== undefined, "BS53-066 Q23114: 筋肉神殿が配置された")
    assert(!s.players.p1.trashCards.includes("BS53-066"), "BS53-066 Q23114: トラッシュには置かれていない")
    assert(lakshmi !== undefined && lakshmi.cores === 1, `BS53-066 Q23114: ラクシュミーのコアは配置後《神託》の1個のみ (got ${lakshmi?.cores})`)
}
{
    // F53B-2 Q23115：【転神】創界神ラクシュミーのアタック時手札破棄で代わりに配置できる
    const s = setupMain(true)
    const lakshmi = putOnField(s, "p1", LAKSHMI_ID, 1)
    s.players.p1.hand = ["BS53-066"]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "activateAbility", instanceId: lakshmi.instanceId, effectId: `${LAKSHMI_ID}-e1` }) // 【転神】
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: lakshmi.instanceId })
    // ラクシュミーのアタック時で手札の BS53-066 を破棄 → 代わりに配置確認
    assert(s.pendingChoice != null, "BS53-066 Q23115: 【転神】アタック時手札破棄で配置確認待ちが出る")
    assert(s.pendingChoice!.sourceCardId === "BS53-066" && s.pendingChoice!.effectDefId === "BS53-066-e1", "BS53-066 Q23115: sourceCardId/effectDefId あり")
    answerYes(s)
    while (s.pendingChoice) {
        if (s.pendingChoice.kind === "option" && s.pendingChoice.optional) answerNo(s)
        else if (s.pendingChoice.kind === "option") chooseOpt(s, 0)
        else break
    }
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === "BS53-066"), "BS53-066 Q23115: 手札破棄の代わりに配置された")
    assert(!s.players.p1.trashCards.includes("BS53-066"), "BS53-066 Q23115: トラッシュには置かれていない")
}
{
    // 動かない：コスト不足（リザーブ0・軽減なし）や他カード効果での破棄では配置不可
    const s = setupMain(true)
    const lakshmi = putOnField(s, "p1", LAKSHMI_ID, 1)
    s.players.p1.hand = ["BS53-066"]
    s.players.p1.reserve = 0
    resolveAction(s, "p1", lakshmi, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["blue"], "nexus")
    assert(s.players.p1.field.nexuses.every((n) => n.cardId !== "BS53-066"), "BS53-066: コスト不足では配置できない")
    assert(s.players.p1.trashCards.includes("BS53-066"), "BS53-066: コスト不足時はそのままトラッシュへ")

    const s2 = setupMain(true)
    const other = putOnField(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = ["BS53-066"]
    s2.players.p1.reserve = 10
    resolveAction(s2, "p1", other, { type: "discard", from: "hand", side: "own", count: 1 }, undefined, ["red"], "spirit")
    assert(s2.players.p1.field.nexuses.every((n) => n.cardId !== "BS53-066"), "BS53-066: 他カード効果では配置できない")
}
{
    // BS53-066 転醒（WBSコスト5アタック・ownCore移動）＋オーラ＋B面転醒時・Lv2アタック時
    const s = setupAttack(true)
    const temple = putOnField(s, "p1", "BS53-066", 0)
    const lakshmi = putOnField(s, "p1", LAKSHMI_ID, 1)
    const wbs5 = putOnField(s, "p1", WBS_C5, 1)
    const nonWbs = putOnField(s, "p1", VANILLA, 1)
    const baseBpWbs = getCard(WBS_C5).levels[0]!.bp
    assert(effectiveBp(s, "p1", wbs5) === baseBpWbs + 3000, "BS53-066: A面オーラでWBSスピリットBP+3000")
    assert(effectiveBp(s, "p1", nonWbs) === getCard(VANILLA).levels[0]!.bp, "BS53-066: 非WBSはBP上がらない")

    act(s, "p1", { type: "attack", instanceId: wbs5.instanceId })
    acceptRebirth(s, "ラクシュミーの筋肉神殿")
    // ownCore 移動の確認（リザーブから1個置く）
    while (s.pendingChoice) {
        if (s.pendingChoice.kind === "option" && s.pendingChoice.optional) answerYes(s)
        else if (s.pendingChoice.kind === "option") chooseOpt(s, 0)
        else break
    }
    const mac = s.players.p1.field.spirits.find((x) => x.instanceId === temple.instanceId)
    assert(mac !== undefined && mac.cardId === "BS53-066_B", "BS53-066: WBSコスト5アタックで転醒→BS53-066_B")
    assert(countOf(s, "p1") === 1, "BS53-066_B: カウント+1")
    assert(mac!.cores === 2, `BS53-066_B: ownCore 1個＋転醒時ボイド1個＝計2コア (got ${mac!.cores})`)
    assert(lakshmi.cores === 2, `BS53-066_B: 転醒時でラクシュミーにボイドから+1 (got ${lakshmi.cores})`)
    assert(effectiveBp(s, "p1", wbs5) === baseBpWbs + 3000, "BS53-066_B: B面オーラもWBS+3000")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    passBothFlash(s)

    // B面Lv2アタック時：コスト5以下破壊（コスト6不可）
    const o5 = putOnField(s, "p2", SP_C5_ID, 1)
    const o6 = putOnField(s, "p2", SP_C6_ID, 1)
    act(s, "p1", { type: "attack", instanceId: mac!.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o5.instanceId), "BS53-066_B: Lv2アタック時でコスト5以下破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === o6.instanceId), "BS53-066_B: コスト6は破壊不可")
}
{
    // 動かない：BS53-066 コスト4以下WBSアタックでは転醒不可
    const s = setupAttack(true)
    const temple = putOnField(s, "p1", "BS53-066", 0)
    const wbs4 = putOnField(s, "p1", WBS_C4, 1)
    act(s, "p1", { type: "attack", instanceId: wbs4.instanceId })
    assert(!s.pendingChoice && temple.cardId === "BS53-066", "BS53-066: コスト4以下WBSでは転醒不可")
}

// =========================================================================
// 6. BS53-068 バーニングダスト
// =========================================================================
{
    const s = setupAttack()
    assert(cardHasFamily(s, "p1", getCard("BS53-068"), "起幻"), "BS53-068: 系統「起幻」を持つ")
    const u1 = putOnField(s, "p2", ULT_RED, 1)
    const sp1 = putOnField(s, "p2", SP_ONDESTROY_ID, 1)
    const spSym2 = putOnField(s, "p2", SP_SYM2_ID, 1)

    // カウント1以下：スピリット1体破壊（アルティメット不可、破壊時効果は発揮する）
    s.players.p1.hand = ["BS53-068"]
    const p2HandBefore = s.players.p2.hand.length
    resolveAction(s, "p1", null, magicActOf("BS53-068", 1), undefined, ["red"], "magic")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === sp1.instanceId), "BS53-068: カウント0で1シンボルスピリット破壊")
    assert(s.players.p2.hand.length === p2HandBefore + 1, "BS53-068: カウント0では破壊時効果が発揮する")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === u1.instanceId), "BS53-068: カウント0ではアルティメット不可")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === spSym2.instanceId), "BS53-068: 2シンボルは不可")

    // カウント2以上：アルティメットも破壊可＋破壊時効果を発揮させない
    addCount(s, "p1", 2)
    const sp2 = putOnField(s, "p2", SP_ONDESTROY_ID, 1)
    const p2Hand2 = s.players.p2.hand.length
    resolveAction(s, "p1", null, magicActOf("BS53-068", 1), undefined, ["red"], "magic")
    // u1 (BP12000) が優先破壊されるか sp2 が破壊されるか確認し、もう1回撃って両方確認
    resolveAction(s, "p1", null, magicActOf("BS53-068", 1), undefined, ["red"], "magic")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === u1.instanceId), "BS53-068: カウント2以上でアルティメットも破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === sp2.instanceId), "BS53-068: カウント2以上でスピリット破壊")
    assert(s.players.p2.hand.length === p2Hand2, "BS53-068: カウント2以上で破壊された個体の効果は発揮されない")
}

// =========================================================================
// 7. BS53-069 デモンズフィンガー
// =========================================================================
{
    const s = setupAttack()
    s.players.p1.trashCards = ["BS53-069"]
    // トラッシュで一切の効果を受けない
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { cardType: "magic" } }, undefined, ["purple"], "spirit")
    assert(s.players.p1.trashCards.includes("BS53-069"), "BS53-069: トラッシュで効果を受けない")

    // フラッシュ：相手スピリットすべてのコアを1個に＋カウント2以上でコア1個以下アタックからライフ保護
    const o1 = putOnField(s, "p2", VANILLA, 3)
    const o2 = putOnField(s, "p2", SP_C4_ID, 2)
    addCount(s, "p1", 2)
    const magicAct = magicActOf("BS53-069", 1)
    resolveAction(s, "p1", null, magicAct, undefined, ["purple"], "magic")
    assert(o1.cores === 1 && o2.cores === 1, "BS53-069: 相手スピリットすべてのコアが1個になった")

    // コア1個のアタックではライフが減らない
    s.turnPlayer = "p2"
    s.players.p1.life = 5
    act(s, "p2", { type: "attack", instanceId: o1.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "takeLife" })
    passBothFlash(s)
    assert(s.players.p1.life === 5, "BS53-069: カウント2以上でコア1個以下のアタックではライフ減らない")

    // コア2個のアタックではライフが減る
    o2.cores = 2
    act(s, "p2", { type: "attack", instanceId: o2.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "takeLife" })
    passBothFlash(s)
    assert(s.players.p1.life === 4, "BS53-069: コア2個のアタックではライフが減る")
}

// =========================================================================
// 8. BS53-070 ドラグーンシュート
// =========================================================================
{
    // バースト（Q25709）：ライフ減少後にトラッシュのコスト6以下赤/紫スピリット無償召喚
    const s = setupAttack()
    s.turnPlayer = "p2"
    placeBurst(s, "p1", "BS53-070")
    s.players.p1.trashCards = [PURPLE_KIGEN_C4, PURPLE_KIGEN_C8, WBS_C4] // コスト4紫(OK)・コスト8紫(NG)・青(NG)
    const atk = putOnField(s, "p2", VANILLA, 1)
    act(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "takeLife" })
    passBothFlash(s)
    applyDeclaredBursts(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PURPLE_KIGEN_C4), "BS53-070: バーストでコスト6以下紫スピリット無償召喚")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === PURPLE_KIGEN_C8 || x.cardId === WBS_C4), "BS53-070: コスト7以上や青は召喚されない")

    // フラッシュ：カウント1以下で1個、カウント2以上で計3個を相手スピリットからリザーブへ
    const s2 = setupAttack()
    const t1 = putOnField(s2, "p2", VANILLA, 4)
    const fl = magicActOf("BS53-070", 1)
    resolveAction(s2, "p1", null, fl, undefined, ["purple"], "magic")
    assert(t1.cores === 3, "BS53-070: カウント0でコア1個リザーブ")
    addCount(s2, "p1", 2)
    resolveAction(s2, "p1", null, fl, undefined, ["purple"], "magic")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === t1.instanceId), "BS53-070: カウント2以上で計3個除去し0個で消滅")
}

// =========================================================================
// 9. BS53-071 バインディングノイズ
// =========================================================================
{
    const s = setupAttack()
    assert(cardHasFamily(s, "p1", getCard("BS53-071"), "起幻"), "BS53-071: 系統「起幻」を持つ")
    const o1 = putOnField(s, "p2", VANILLA, 1)
    const o2 = putOnField(s, "p2", SP_C4_ID, 1)
    const fl = magicActOf("BS53-071", 1)
    // カウント2以下：重疲労のみ、デッキ下に戻さない
    addCount(s, "p1", 2)
    resolveAction(s, "p1", null, fl, undefined, ["green"], "magic")
    assert(Boolean(o1.heavyRested && o2.heavyRested), "BS53-071: 相手スピリット2体を重疲労 (Q25710)")
    assert(s.players.p2.field.spirits.length === 2, "BS53-071: カウント2以下ではデッキ下に戻さない")

    // カウント3以上：疲労/重疲労の相手スピリット/アルティメット2体をデッキ下へ（回復状態は戻さない）
    addCount(s, "p1", 1) // 計3
    const uFresh = putOnField(s, "p2", ULT_RED, 1) // 回復状態
    resolveAction(s, "p1", null, fl, undefined, ["green"], "magic")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId || x.instanceId === o2.instanceId), "BS53-071: カウント3以上で重疲労2体をデッキ下へ")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === uFresh.instanceId), "BS53-071: 回復状態の相手アルティメットは戻らない")
}

// =========================================================================
// 10. BS53-074 ドリームスパーク ＋ BS53-076 メルティプレッシャー（F53B-3）
// =========================================================================
{
    // BS53-074: 系統「起幻」／トラッシュに白1色スピリットがあればライフ減少時に無償使用可
    const s = setupAttack(true)
    assert(cardHasFamily(s, "p1", getCard("BS53-074"), "起幻"), "BS53-074: 系統「起幻」を持つ")
    s.turnPlayer = "p2"
    s.players.p1.hand = ["BS53-074"]
    s.players.p1.reserve = 0
    s.players.p1.trashCards = [WHITE_SP] // 白1色スピリット（OK）
    const atk = putOnField(s, "p2", VANILLA, 1)
    act(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "takeLife" })
    passBothFlash(s)
    assert(s.pendingChoice != null && s.pendingChoice.pid === "p1", "BS53-074: 白1色スピリットがトラッシュにありライフ減少時に無償使用確認が出る")
    answerYes(s)
    assert(s.players.p2.field.spirits.length === 0, "BS53-074: 無償使用で相手スピリットを手札に戻した")

    // 動かない：トラッシュが白1色ネクサスのみ／白青多色スピリットのみでは無償使用不可（F53B-3 requireOwnTrashCardType）
    for (const badTrash of [[WHITE_NEXUS_ID], [WHITE_MULTI_ID], [YELLOW_SP_C0]]) {
        const sb = setupAttack(true)
        sb.turnPlayer = "p2"
        sb.players.p1.hand = ["BS53-074"]
        sb.players.p1.reserve = 0
        sb.players.p1.trashCards = badTrash
        const a2 = putOnField(sb, "p2", VANILLA, 1)
        act(sb, "p2", { type: "attack", instanceId: a2.instanceId })
        passBothFlash(sb)
        act(sb, "p1", { type: "takeLife" })
        passBothFlash(sb)
        assert(!sb.pendingChoice, `BS53-074: トラッシュ [${badTrash[0]}] では無償使用不可`)
    }

    // カウント1以上で耐性貫通バウンス／カウント0では防がれる
    const sc = setupAttack()
    const imm = putOnField(sc, "p2", SP_IMMUNE_ID, 1)
    const fl74 = magicActOf("BS53-074", 2)
    resolveAction(sc, "p1", null, fl74, undefined, ["white"], "magic")
    assert(sc.players.p2.field.spirits.some((x) => x.instanceId === imm.instanceId), "BS53-074: カウント0では耐性スピリットを戻せない")
    addCount(sc, "p1", 1)
    resolveAction(sc, "p1", null, fl74, undefined, ["white"], "magic")
    assert(!sc.players.p2.field.spirits.some((x) => x.instanceId === imm.instanceId), "BS53-074: カウント1以上で耐性貫通バウンス")
}
{
    // BS53-076: 系統「起幻」「導魔」／トラッシュに黄1色カード（種類不問）があれば無償使用可
    const s = setupAttack(true)
    assert(cardHasFamily(s, "p1", getCard("BS53-076"), "起幻") && cardHasFamily(s, "p1", getCard("BS53-076"), "導魔"), "BS53-076: 系統「起幻」「導魔」を持つ")
    s.turnPlayer = "p2"
    s.players.p1.hand = ["BS53-076"]
    s.players.p1.reserve = 0
    s.players.p1.trashCards = ["BS53-076"] // 黄1色マジックカードでもOK（requireOwnTrashCardType: null）
    const atk = putOnField(s, "p2", VANILLA, 1)
    act(s, "p2", { type: "attack", instanceId: atk.instanceId })
    passBothFlash(s)
    act(s, "p1", { type: "takeLife" })
    passBothFlash(s)
    assert(s.pendingChoice != null && s.pendingChoice.pid === "p1", "BS53-076: 黄1色マジックがトラッシュにあり無償使用確認が出る")
    answerYes(s)
    assert(s.players.p2.field.spirits.length === 0, "BS53-076: 無償使用でBP-10000→BP0破壊")

    // 動かない：黄赤多色カードのみでは無償使用不可
    const sb = setupAttack(true)
    sb.turnPlayer = "p2"
    sb.players.p1.hand = ["BS53-076"]
    sb.players.p1.reserve = 0
    sb.players.p1.trashCards = [YELLOW_MULTI_ID]
    const a2 = putOnField(sb, "p2", VANILLA, 1)
    act(sb, "p2", { type: "attack", instanceId: a2.instanceId })
    passBothFlash(sb)
    act(sb, "p1", { type: "takeLife" })
    passBothFlash(sb)
    assert(!sb.pendingChoice, "BS53-076: 多色カードのみでは無償使用不可")

    // カウント1以上で耐性貫通BP-10000＆破壊／カウント0では防がれる
    const sc = setupAttack()
    const imm = putOnField(sc, "p2", SP_IMMUNE_ID, 1)
    const fl76 = magicActOf("BS53-076", 3)
    resolveAction(sc, "p1", null, fl76, undefined, ["yellow"], "magic")
    assert(sc.players.p2.field.spirits.some((x) => x.instanceId === imm.instanceId), "BS53-076: カウント0では耐性スピリットを破壊できない")
    addCount(sc, "p1", 1)
    resolveAction(sc, "p1", null, fl76, undefined, ["yellow"], "magic")
    assert(!sc.players.p2.field.spirits.some((x) => x.instanceId === imm.instanceId), "BS53-076: カウント1以上で耐性貫通BP-10000破壊")
}

// =========================================================================
// 11. BS53-RV001 スプライト・ドラグーン
// =========================================================================
{
    const s = setupAttack()
    const rv1 = putOnField(s, "p1", "BS53-RV001", 2) // Lv2: BP4000
    const seiryu = putOnField(s, "p1", RED_SEIRYU, 1)
    const blk = putOnField(s, "p2", SP_C4_ID, 1) // BP3000
    s.players.p1.reserve = 5

    // ブロックされたとき1コスト支払って回復（ターン1回）
    act(s, "p1", { type: "attack", instanceId: seiryu.instanceId })
    passBothFlash(s)
    act(s, "p2", { type: "block", instanceId: blk.instanceId })
    assert(!seiryu.isRested, "BS53-RV001: 星竜が相手スピリットにブロックされ1コスト支払って回復")
    assert(s.players.p1.reserve === 4, "BS53-RV001: 1コスト支払われた")
    passBothFlash(s)

    // Lv2アタック時：BP+3000（4000→7000）＆カウント2以上で1ドロー
    addCount(s, "p1", 2)
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "attack", instanceId: rv1.instanceId })
    assert(effectiveBp(s, "p1", rv1) === 7000, `BS53-RV001: Lv2アタック中BP+3000 (got ${effectiveBp(s, "p1", rv1)})`)
    assert(s.players.p1.hand.length === handBefore + 1, "BS53-RV001: カウント2以上で1ドロー")
    // Lv1に下がるとアタック時継続BP+3000が切れる（whileEntry）
    rv1.cores = 1
    assert(currentLevel(rv1).level === 1 && effectiveBp(s, "p1", rv1) === 2000, "BS53-RV001: Lv1に下がるとBP+3000が消える")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    passBothFlash(s)
}

// =========================================================================
// 12. BS53-RV002 妖術師ヤクモ
// =========================================================================
{
    // 召喚時：トラッシュの紫・起幻・コスト5以下スピリット無償召喚（コスト6以上不可）
    const s = setupMain()
    s.players.p1.hand = ["BS53-RV002"]
    s.players.p1.trashCards = [PURPLE_KIGEN_C4, PURPLE_KIGEN_C8]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "summon", handIndex: 0, paySources: [], cores: 3 }) // Lv2
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PURPLE_KIGEN_C4), "BS53-RV002: 紫起幻コスト4を無償召喚")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === PURPLE_KIGEN_C8), "BS53-RV002: コスト8は召喚不可")

    // Lv2-3お互いのアタックステップ：夜族スピリット破壊時→疲労状態の相手スピリット1体破壊
    s.phase = "attack"
    const yazoku = putOnField(s, "p1", SP_YAZOKU_ID, 1)
    const oppRested = putOnField(s, "p2", VANILLA, 1)
    oppRested.isRested = true
    const oppFresh = putOnField(s, "p2", SP_C4_ID, 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { family: "夜族" } }, yazoku.instanceId, ["red"], "magic")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === yazoku.instanceId), "BS53-RV002: 夜族スピリット破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "BS53-RV002: 疲労状態の相手スピリット破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppFresh.instanceId), "BS53-RV002: 回復状態の相手スピリットは破壊されない")
}

// =========================================================================
// 13. BS53-RV003 大草鳥ソテツニア・コンドル
// =========================================================================
{
    const s = setupAttack()
    const condor = putOnField(s, "p1", "BS53-RV003", 3) // Lv2
    const nonKigen = putOnField(s, "p1", VANILLA, 1)
    const o1 = putOnField(s, "p2", VANILLA, 1)
    const o2 = putOnField(s, "p2", SP_C4_ID, 1)
    const o3 = putOnField(s, "p2", SP_C5_ID, 1)

    // Lv1-2：起幻スピリットのコアは相手効果で1個より少なくならない（非起幻は0個で消滅）
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 5 }, undefined, ["purple"], "magic")
    assert(condor.cores === 1, `BS53-RV003: 起幻スピリットのコアは1個残る (got ${condor.cores})`)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === nonKigen.instanceId), "BS53-RV003: 非起幻スピリットは消滅する")

    // Lv1-2：自分の効果（マジック含む）で相手スピリットが疲労したとき回復
    condor.isRested = true
    assert(condor.isRested, "BS53-RV003: 疲労状態")
    const exhAct = magicActOf(MAGIC_EXHAUST_ID, 0)
    resolveAction(s, "p1", null, exhAct, undefined, ["green"], "magic")
    assert(!condor.isRested, "BS53-RV003: 自分のマジック効果で相手を疲労させて回復した")

    // Lv2アタック時：カウント2/3なら2体疲労、カウント0・1・4以上は1体疲労
    condor.cores = 3 // Lv2
    refreshSpirit(s, "p2", o1)
    refreshSpirit(s, "p2", o2)
    refreshSpirit(s, "p2", o3)
    addCount(s, "p1", 2) // カウント2
    act(s, "p1", { type: "attack", instanceId: condor.instanceId })
    const exhaustedAt2 = [o1, o2, o3].filter((x) => x.isRested).length
    assert(exhaustedAt2 === 2, `BS53-RV003: カウント2で2体疲労 (got ${exhaustedAt2})`)
    assert(!condor.isRested, "BS53-RV003: 自身の効果で相手を疲労させたので回復した")
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    passBothFlash(s)

    // カウント4では1体のみ疲労
    addCount(s, "p1", 2) // 計4
    refreshSpirit(s, "p2", o1)
    refreshSpirit(s, "p2", o2)
    refreshSpirit(s, "p2", o3)
    act(s, "p1", { type: "attack", instanceId: condor.instanceId })
    const exhaustedAt4 = [o1, o2, o3].filter((x) => x.isRested).length
    assert(exhaustedAt4 === 1, `BS53-RV003: カウント4では1体のみ疲労 (got ${exhaustedAt4})`)
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    passBothFlash(s)

    // Lv2ブロック時（BS53-RV003-e3b）：カウント2で相手スピリット2体を疲労させ、自身は回復する
    const sb = setupAttack()
    sb.turnPlayer = "p2"
    const condorB = putOnField(sb, "p1", "BS53-RV003", 3) // Lv2
    addCount(sb, "p1", 2)
    const atk2 = putOnField(sb, "p2", VANILLA, 1)
    const ob1 = putOnField(sb, "p2", SP_C4_ID, 1)
    const ob2 = putOnField(sb, "p2", SP_C5_ID, 1)
    act(sb, "p2", { type: "attack", instanceId: atk2.instanceId })
    passBothFlash(sb)
    act(sb, "p1", { type: "block", instanceId: condorB.instanceId })
    assert(ob1.isRested && ob2.isRested, "BS53-RV003: Lv2ブロック時カウント2で相手スピリット2体疲労")
    assert(!condorB.isRested, "BS53-RV003: ブロック時の疲労効果で自身も回復")
}

// =========================================================================
// 14. BS53-RV004 十剣聖ヴォル・クーガ（F53B-12）
// =========================================================================
{
    const s = setupAttack()
    const kuga = putOnField(s, "p1", "BS53-RV004", 2) // Lv2: BP6000
    const brave = putOnField(s, "p1", BRAVE_C4, 1); attachBrave(s, "p1", kuga, brave)
    assert(kuga.braveRefs?.length === 1, "BS53-RV004: ブレイヴ合体済み")

    // F53B-12：合体中、このスピリットのブレイヴは相手の効果（ブレイヴ破壊・ブレイヴバウンス）を受けない
    const bdAct = magicActOf(BRAVE_DESTROY_MAGIC, 0)
    resolveAction(s, "p2", null, bdAct, undefined, ["red"], "magic")
    assert(Boolean(kuga.braveRefs?.some((r) => r.instanceId === brave.instanceId)), "BS53-RV004: 合体中ブレイヴは相手ブレイヴ破壊効果を受けない (F53B-12)")
    resolveAction(s, "p2", null, { type: "return", to: "hand", target: "opponentBrave", count: 1 }, undefined, ["white"], "magic")
    assert(Boolean(kuga.braveRefs?.some((r) => r.instanceId === brave.instanceId)), "BS53-RV004: 合体中ブレイヴは相手ブレイヴバウンスを受けない (F53B-12)")

    // 動かない：ホスト自身への相手効果は防がない
    const sHost = setupAttack()
    const kuga2 = putOnField(sHost, "p1", "BS53-RV004", 1)
    attachBrave(sHost, "p1", kuga2, putOnField(sHost, "p1", BRAVE_C4, 1))
    resolveAction(sHost, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic")
    assert(!sHost.players.p1.field.spirits.some((x) => x.instanceId === kuga2.instanceId), "BS53-RV004: ホスト自身への相手効果は防がない (F53B-12)")

    // Lv2-3：カウント3以上の間、白シンボル+1（カウント2以下・Lv1は増えない）
    const baseSym = instanceSymbolCount(kuga) // 本体1 + ブレイヴ1 = 2
    addCount(s, "p1", 2)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(kuga) === baseSym, "BS53-RV004: カウント2以下ではシンボル増えない")
    addCount(s, "p1", 1) // 計3
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(kuga) === baseSym + 1, `BS53-RV004: カウント3以上で白シンボル+1 (got ${instanceSymbolCount(kuga)})`)
    kuga.cores = 1 // Lv1
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(kuga) === baseSym, "BS53-RV004: Lv1ではカウント3以上でも増えない")

    // フラッシュ『お互いのアタックステップ』：ターン1回、自デッキ上1枚破棄で起幻/武装スピリット1体回復
    kuga.isRested = true
    const deckBefore = s.players.p1.deck.length
    const atk = putOnField(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    const res1 = act(s, "p1", { type: "activateAbility", instanceId: kuga.instanceId, effectId: "BS53-RV004-e2" })
    assert(res1 === null, `BS53-RV004: フラッシュ回復成功 (${res1 ?? ""})`)
    assert(!kuga.isRested && s.players.p1.deck.length === deckBefore - 1, "BS53-RV004: デッキ1枚破棄で回復した")
    const res2 = act(s, "p1", { type: "activateAbility", instanceId: kuga.instanceId, effectId: "BS53-RV004-e2" })
    assert(res2 !== null, "BS53-RV004: 同ターン2回目は不可")
    checkNoBackFaceOffField(s)
}

// runTurnStart が未参照にならないよう 1 回だけ呼んで次ターンでの noBurstEffect 解除も確認
{
    const s = setupAttack()
    const zeoB = putOnField(s, "p1", "BS53-063_B", 1)
    act(s, "p1", { type: "attack", instanceId: zeoB.instanceId })
    passBothFlash(s)
    act(s, "p2", { type: "takeLife" })
    passBothFlash(s)
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstEffectForPid")), "BS53-063_B: ターン中は noBurstEffectForPid が有効")
    act(s, "p1", { type: "endTurn" })
    assert(!s.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstEffectForPid")), "BS53-063_B: 次ターンには noBurstEffectForPid が切れる")
}

cleanup()
console.log("part2428 OK")
