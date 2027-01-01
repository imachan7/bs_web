// smoke パート2442：BS54 u03（BS54-059・068・072・X06・XX03）と部品4つ（F54C-3・F54C-4・F54C-10・F54C-14）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    endTurn,
    enableSoulCore,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { addCount } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"
import { matchesPick } from "../../shared/rules/cardPick"
import { validateAttack } from "../../server/src/logic/RuleValidator"
import { kourinCheck } from "../../shared/rules/kourin"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const BS54_059 = "BS54-059" // 爆獣デトロイド・バイソン
const BS54_068 = "BS54-068" // シックスブレイズ
const BS54_072 = "BS54-072" // 真空爪破斬
const BS54_X06 = "BS54-X06" // 約束の魔女エルネーゼ
const BS54_XX03 = "BS54-XX03" // 三天神サン・ダウン
const BS52_007 = "BS52-007" // ワイズドラゴン（表・赤1色）
const BS52_007_B = "BS52-007_B" // ワイズドラゴン（裏・赤1色・転醒後）

// テスト用カード
const T_ULT_NO_SUMMON = "T2442-ULT-NO-SUMMON" // 召喚時効果なしアルティメット（コスト8・BP12000）
const T_ULT_WITH_SUMMON = "T2442-ULT-WITH-SUMMON" // 召喚時ドロー持ちアルティメット（コスト7・BP14000・Q8539確認用）
const T_ULT_BIG = "T2442-ULT-BIG" // BP27000・コスト9アルティメット
const T_ULT_ONDESTROY = "T2442-ULT-ONDESTROY" // BP14000・破壊時ドロー持ちアルティメット
const T_SP_ONSUMMON = "T2442-SP-ONSUMMON" // 召喚時ドロー持ちスピリット
const T_SP_COST7_BP6K_ONDESTROY = "T2442-SP-C7-BP6K" // コスト7・BP6000・破壊時ドロー持ちスピリット
const T_SP_COST9_BP6K = "T2442-SP-C9-BP6K" // コスト9・BP6000スピリット
const T_BRAVE_C4_BP5K = "T2442-BRAVE-C4-BP5K" // コスト4・合体時BP+5000ブレイヴ
const T_SP_IMMUNE = "T2442-SP-IMMUNE" // 相手の効果を受けないスピリット（Q25721貫通確認用）
const T_YLW_KIGEN = "T2442-YLW-KIGEN" // 黄1色・起幻（F54C-10除外対象）
const T_RED_KIGEN = "T2442-RED-KIGEN" // 赤1色・起幻（黄1色でない→対象外）
const T_YLW_RED_KIGEN = "T2442-YLW-RED-KIGEN" // 黄/赤混色・起幻（黄1色でない→対象外）
const T_YLW_NO_KIGEN = "T2442-YLW-NO-KIGEN" // 黄1色・起幻なし（対象外）
const T_BACK_MULTI = "T2442-BACK-MULTI" // 転醒後・赤白2色（BS54-XX03煌臨対象外）

const TEMP_CARDS: CardData[] = [
    {
        cardId: T_ULT_NO_SUMMON,
        name: "テストアルティメット無",
        type: "ultimate",
        colors: ["red"],
        cost: 8,
        reduction: [],
        family: ["新生"],
        levels: [
            { level: 3, cores: 1, bp: 12000 },
            { level: 4, cores: 3, bp: 18000 },
        ],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_ULT_WITH_SUMMON,
        name: "テストアルティメット召喚時",
        type: "ultimate",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 14000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_ULT_WITH_SUMMON}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [3],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_ULT_BIG,
        name: "テストアルティメット大",
        type: "ultimate",
        colors: ["red"],
        cost: 9,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 27000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_ULT_ONDESTROY,
        name: "テストアルティメット破壊時",
        type: "ultimate",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 14000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_ULT_ONDESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [3],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_SP_ONSUMMON,
        name: "テストスピリット召喚時",
        type: "spirit",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_SP_ONSUMMON}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_SP_COST7_BP6K_ONDESTROY,
        name: "テストスピリットC7BP6K",
        type: "spirit",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_SP_COST7_BP6K_ONDESTROY}-e1`,
                kind: "triggered",
                trigger: "onDestroy",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_SP_COST9_BP6K,
        name: "テストスピリットC9BP6K",
        type: "spirit",
        colors: ["red"],
        cost: 9,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BRAVE_C4_BP5K,
        name: "テストブレイヴC4BP5K",
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 5000 }],
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_SP_IMMUNE,
        name: "テスト耐性スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 4,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_SP_IMMUNE}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: {
                    type: "immuneToEffects",
                    from: "opponent",
                    against: ["spirit", "brave", "nexus", "magic", "ultimate"],
                },
            },
        ],
    },
    {
        cardId: T_YLW_KIGEN,
        name: "テスト黄1色起幻",
        type: "spirit",
        colors: ["yellow"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_RED_KIGEN,
        name: "テスト赤1色起幻",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_YLW_RED_KIGEN,
        name: "テスト黄赤起幻",
        type: "spirit",
        colors: ["yellow", "red"],
        cost: 2,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_YLW_NO_KIGEN,
        name: "テスト黄1色非起幻",
        type: "spirit",
        colors: ["yellow"],
        cost: 2,
        reduction: [],
        family: ["想獣"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BACK_MULTI,
        name: "テスト転醒後混色",
        type: "spirit",
        face: "back",
        frontFace: "T2442-FRONT-MULTI",
        countOnFlip: 1,
        colors: ["red", "white"],
        cost: 5,
        reduction: [],
        family: ["起幻"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

function setupMain(turnPid: PlayerId = "p1"): GameState {
    const deck = { [VANILLA]: 40 }
    const state = createGame("bs54u03", { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    state.turnPlayer = turnPid
    state.phase = "main"
    state.turn = 2
    state.players.p1.reserve = 20
    state.players.p2.reserve = 20
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.deck = Array(20).fill(VANILLA)
    state.players.p2.deck = Array(20).fill(VANILLA)
    return state
}

function enterAttackStep(state: GameState): void {
    state.phase = "attack"
    state.isFlashTiming = false
    state.priorityPlayer = state.turnPlayer
}

function passFlashBoth(state: GameState): void {
    while (state.isFlashTiming && !state.pendingChoice) {
        const err = act(state, state.priorityPlayer, { type: "pass" })
        assert(err === null, `passFlashBoth失敗: ${err}`)
    }
}

try {
    // =========================================================================
    // 1. BS54-059 爆獣デトロイド・バイソン（F54C-3）
    // =========================================================================
    {
        // S1-1: 相手のアルティメット召喚時（召喚時効果あり）→ Q8539：召喚時効果解決後にバースト発動・アタックでライフが減らない・効果ダメージでは減る
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p2.burst = BS54_059
        s.players.p1.hand = [T_ULT_WITH_SUMMON]
        const p1DeckBefore = s.players.p1.deck.length
        assert(act(s, "p1", { type: "summon", handIndex: 0, level: 3 }) === null, "S1-1 アルティメット召喚成功")
        assert(s.players.p1.deck.length === p1DeckBefore - 1, "S1-1 Q8539: アルティメットの召喚時効果が先に解決される")
        assert(s.pendingChoice?.burstActivate !== undefined && s.pendingChoice.pid === "p2", "S1-1 BS54-059 バースト発動確認が出る")
        assert(act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "S1-1 バースト発動を選ぶ")
        answerCoreLevel(s, "p2")
        assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BS54_059), "S1-1 バースト効果でBS54-059が召喚される")
        assert(s.players.p2.burst === null, "S1-1 セット中のバーストが空になる")

        // アタックステップに入り、相手スピリットがアタックしても p2 のライフは減らない
        const p2LifeBefore = s.players.p2.life
        const att = putOnField(s, "p1", VANILLA, 1)
        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "S1-1 アタック宣言")
        passFlashBoth(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "S1-1 ライフで受ける")
        assert(s.players.p2.life === p2LifeBefore, "S1-1 アタックでライフが減らない（lifeGuard from:attack max:0）")

        // 効果ダメージではライフが減る（from:"attack" 限定）
        resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(s.players.p2.life === p2LifeBefore - 1, "S1-1 効果ダメージではライフが減る")
    }

    {
        // S1-2: 相手の召喚時効果を持たないアルティメットでもバースト発動する（F54C-3）
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p2.burst = BS54_059
        s.players.p1.hand = [T_ULT_NO_SUMMON]
        assert(act(s, "p1", { type: "summon", handIndex: 0, level: 3 }) === null, "S1-2 召喚時なしアルティメット召喚")
        assert(s.pendingChoice?.burstActivate !== undefined && s.pendingChoice.pid === "p2", "S1-2 召喚時なしアルティメットでもバースト条件無視で発動できる")
    }

    {
        // S1-3: 相手の召喚時効果なしスピリット召喚・自分のアルティメット召喚では発動しない
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p2.burst = BS54_059
        s.players.p1.hand = [VANILLA]
        assert(act(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "S1-3 召喚時なしスピリット召喚")
        assert(s.pendingChoice === null, "S1-3 相手の召喚時なしスピリットではバースト発動しない")

        const s2 = setupMain("p2")
        s2.interactiveTargets = true
        s2.players.p2.burst = BS54_059
        s2.players.p2.hand = [T_ULT_NO_SUMMON]
        assert(act(s2, "p2", { type: "summon", handIndex: 0, level: 3 }) === null, "S1-3 自分のアルティメット召喚")
        assert(s2.pendingChoice === null, "S1-3 自分のアルティメット召喚ではバースト発動しない")
    }

    {
        // S1-4: 通常のバースト条件（相手の『このスピリットの召喚時』発揮後）でも発動する
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p2.burst = BS54_059
        s.players.p1.hand = [T_SP_ONSUMMON]
        assert(act(s, "p1", { type: "summon", handIndex: 0, level: 1 }) === null, "S1-4 召喚時スピリット召喚")
        assert(s.pendingChoice?.burstActivate !== undefined && s.pendingChoice.pid === "p2", "S1-4 通常バースト条件でも発動確認が出る")
    }

    {
        // S1-5: Lv2 アタック時（ブレイヴのコスト無視でコスト8以下のスピリット/アルティメット1体破壊）・Lv1は不発
        const s = setupMain("p1")
        s.interactiveTargets = true
        const bison = putOnField(s, "p1", BS54_059, 4) // Lv2
        const c7 = putOnField(s, "p2", T_SP_COST7_BP6K_ONDESTROY, 1)
        const br = putOnField(s, "p2", T_BRAVE_C4_BP5K, 1)
        attachBrave(s, "p2", c7, br) // 合計コスト11、ブレイヴ無視で7（<=8）
        const c9 = putOnField(s, "p2", T_SP_COST9_BP6K, 1) // コスト9（>8）
        const u8 = putOnField(s, "p2", T_ULT_NO_SUMMON, 1) // コスト8アルティメット（<=8）
        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: bison.instanceId }) === null, "S1-5 Lv2アタック")
        assert(s.pendingChoice?.kind === "target", "S1-5 破壊対象選択が出る")
        const cands = s.pendingChoice!.candidates
        assert(cands.includes(c7.instanceId), "S1-5 ブレイヴ合体コスト11(素7)スピリットが対象に含まれる")
        assert(cands.includes(u8.instanceId), "S1-5 コスト8アルティメットが対象に含まれる")
        assert(!cands.includes(c9.instanceId), "S1-5 コスト9スピリットは対象外")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: c7.instanceId }) === null, "S1-5 c7を破壊")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === c7.instanceId), "S1-5 c7が破壊された")

        // Lv1（1コア）は不発
        const sLv1 = setupMain("p1")
        sLv1.interactiveTargets = true
        const bisonLv1 = putOnField(sLv1, "p1", BS54_059, 1)
        putOnField(sLv1, "p2", VANILLA, 1)
        enterAttackStep(sLv1)
        assert(act(sLv1, "p1", { type: "attack", instanceId: bisonLv1.instanceId }) === null, "S1-5 Lv1アタック")
        assert(sLv1.pendingChoice === null, "S1-5 Lv1ではアタック時効果が不発")
    }

    // =========================================================================
    // 2. BS54-068 シックスブレイズ（F54C-4）
    // =========================================================================
    {
        // S2-1: フィールド外でも系統：「起幻」/「魔弾」を持つ（e1a・e1b 発火）
        const s = setupMain("p1")
        s.players.p1.hand = [BS54_068]
        assert(matchesPick(BS54_068, { family: "起幻" }, undefined, undefined, s, "p1", "hand"), "S2-1 手札で系統「起幻」を持つ")
        assert(matchesPick(BS54_068, { family: "魔弾" }, undefined, undefined, s, "p1", "hand"), "S2-1 手札で系統「魔弾」を持つ")
    }

    {
        // S2-2: F54C-4 相手によってライフが減って3以下なら手札から無償使用できる（4以上・自傷では不可）
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p2.life = 4
        s.players.p2.reserve = 0
        s.players.p2.hand = [BS54_068]
        const att = putOnField(s, "p1", VANILLA, 1)
        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "S2-2 アタック")
        passFlashBoth(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "S2-2 ライフ4→3")
        assert(s.players.p2.life === 3, "S2-2 ライフが3になった")
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "S2-2 ライフ3以下でBS54-068無償使用の選択肢が出る")
        assert(act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "S2-2 BS54-068を無償使用する")
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "S2-2 モード選択が出る")
        assert(act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "S2-2 スピリット破壊モード選択")
        if (s.pendingChoice?.kind === "target") {
            assert(act(s, "p2", { type: "resolveChoice", instanceId: att.instanceId }) === null, "S2-2 対象選択")
        }
        if (s.pendingChoice?.kind === "target") {
            assert(act(s, "p2", { type: "resolveChoice" }) === null, "S2-2 破壊確定")
        }
        assert(s.players.p2.trashCards.includes(BS54_068), "S2-2 無償使用後にトラッシュへ置かれる")
        assert(s.players.p1.field.spirits.length === 0, "S2-2 相手スピリットを破壊した")

        // ライフ5→4：3以下でないため出ない
        const s4 = setupMain("p1")
        s4.interactiveTargets = true
        s4.players.p2.life = 5
        s4.players.p2.hand = [BS54_068]
        const att4 = putOnField(s4, "p1", VANILLA, 1)
        enterAttackStep(s4)
        assert(act(s4, "p1", { type: "attack", instanceId: att4.instanceId }) === null, "S2-2(life4) アタック")
        passFlashBoth(s4)
        assert(act(s4, "p2", { type: "takeLife" }) === null, "S2-2(life4) ライフ5→4")
        assert(s4.players.p2.life === 4, "S2-2(life4) ライフ4")
        assert(s4.pendingChoice === null, "S2-2(life4) ライフ4ではBS54-068無償使用が出ない")

        // 自分の効果でライフ4→3：相手によってでないため出ない
        const sSelf = setupMain("p2")
        sSelf.interactiveTargets = true
        sSelf.players.p2.life = 4
        sSelf.players.p2.hand = [BS54_068]
        resolveAction(sSelf, "p2", null, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1, lifeAsEffect: true })
        assert(sSelf.players.p2.life === 3, "S2-2(self) ライフ3")
        assert(sSelf.pendingChoice === null, "S2-2(self) 自分の効果で減ったときは出ない")
    }

    {
        // S2-3: フラッシュ効果 モード1（ブレイヴBP+無視でBP合計12000までスピリット破壊・破壊時効果発揮させない）
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p1.hand = [BS54_068]
        const spA = putOnField(s, "p2", T_SP_COST7_BP6K_ONDESTROY, 1) // 素BP6000 + ブレイヴ5000 = 11000（無視6000）
        const br = putOnField(s, "p2", T_BRAVE_C4_BP5K, 1)
        attachBrave(s, "p2", spA, br)
        const spB = putOnField(s, "p2", T_SP_COST9_BP6K, 1) // 素BP6000（合計12000）
        const p2DeckBefore = s.players.p2.deck.length
        assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "S2-3 BS54-068使用")
        assert(s.pendingChoice?.kind === "option", "S2-3 モード選択")
        assert(act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "S2-3 スピリット破壊モード")
        assert(s.pendingChoice?.kind === "target", "S2-3 1体目選択")
        assert(s.pendingChoice!.candidates.includes(spA.instanceId) && s.pendingChoice!.candidates.includes(spB.instanceId), "S2-3 両方が候補")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: spA.instanceId }) === null, "S2-3 spA選択")
        assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(spB.instanceId), "S2-3 ブレイヴBP+無視で残り予算6000のためspBも選べる")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: spB.instanceId }) === null, "S2-3 spB選択")
        if (s.pendingChoice?.kind === "target") {
            assert(act(s, "p1", { type: "resolveChoice" }) === null, "S2-3 破壊確定")
        }
        assert(s.players.p2.field.spirits.length === 0, "S2-3 スピリット2体破壊")
        assert(s.players.p2.deck.length === p2DeckBefore, "S2-3 破壊したスピリットの破壊時効果が発揮されない（suppressOwnEffects）")
    }

    {
        // S2-4: フラッシュ効果 モード2（BP合計26000までアルティメット破壊・破壊時効果発揮させない・BP27000は不可）
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p1.hand = [BS54_068]
        const u1 = putOnField(s, "p2", T_ULT_NO_SUMMON, 1) // BP12000
        const u2 = putOnField(s, "p2", T_ULT_ONDESTROY, 1) // BP14000（合計26000）
        const uBig = putOnField(s, "p2", T_ULT_BIG, 1) // BP27000（超過）
        const p2DeckBefore = s.players.p2.deck.length
        assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "S2-4 BS54-068使用")
        assert(act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "S2-4 アルティメット破壊モード")
        assert(s.pendingChoice?.kind === "target", "S2-4 対象選択")
        assert(s.pendingChoice!.candidates.includes(u1.instanceId) && s.pendingChoice!.candidates.includes(u2.instanceId), "S2-4 u1とu2が候補")
        assert(!s.pendingChoice!.candidates.includes(uBig.instanceId), "S2-4 BP27000は候補外")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: u1.instanceId }) === null, "S2-4 u1選択")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: u2.instanceId }) === null, "S2-4 u2選択")
        if (s.pendingChoice?.kind === "target") {
            assert(act(s, "p1", { type: "resolveChoice" }) === null, "S2-4 破壊確定")
        }
        assert(s.players.p2.field.ultimates.length === 1 && s.players.p2.field.ultimates[0]!.instanceId === uBig.instanceId, "S2-4 u1とu2が破壊されuBigが残る")
        assert(s.players.p2.deck.length === p2DeckBefore, "S2-4 破壊したアルティメットの破壊時効果が発揮されない")
    }

    // =========================================================================
    // 3. BS54-072 真空爪破斬（F54C-4）
    // =========================================================================
    {
        // S3-1: F54C-4 ライフ4→3で無償使用できる・ライフ5→4では出ない
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p2.life = 4
        s.players.p2.reserve = 0
        s.players.p2.hand = [BS54_072]
        const att = putOnField(s, "p1", VANILLA, 1)
        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: att.instanceId }) === null, "S3-1 アタック")
        passFlashBoth(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "S3-1 ライフ4→3")
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "S3-1 ライフ3以下でBS54-072無償使用が出る")
        assert(act(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "S3-1 BS54-072を無償使用")
        assert(s.players.p1.field.spirits.length === 0, "S3-1 疲労中のアタッカーがデッキ下に戻された")
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA, "S3-1 デッキの下に戻っている")

        const s4 = setupMain("p1")
        s4.interactiveTargets = true
        s4.players.p2.life = 5
        s4.players.p2.hand = [BS54_072]
        const att4 = putOnField(s4, "p1", VANILLA, 1)
        enterAttackStep(s4)
        assert(act(s4, "p1", { type: "attack", instanceId: att4.instanceId }) === null, "S3-1(life4) アタック")
        passFlashBoth(s4)
        assert(act(s4, "p2", { type: "takeLife" }) === null, "S3-1(life4) ライフ5→4")
        assert(s4.pendingChoice === null, "S3-1(life4) ライフ4では出ない")
    }

    {
        // S3-2: 疲労状態のスピリット/アルティメット2体をデッキ下に戻す（耐性貫通 Q25721・回復状態は対象外）
        const s = setupMain("p1")
        s.interactiveTargets = true
        s.players.p1.hand = [BS54_072]
        const imm = putOnField(s, "p2", T_SP_IMMUNE, 1)
        imm.isRested = true
        const ult = putOnField(s, "p2", T_ULT_NO_SUMMON, 1)
        ult.isRested = true
        const fresh = putOnField(s, "p2", VANILLA, 1) // 回復状態
        assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "S3-2 BS54-072使用")
        while (s.pendingChoice) {
            if (s.pendingChoice.orderPick) {
                assert(act(s, s.pendingChoice.pid, { type: "resolveChoice", order: s.pendingChoice.orderPick.keys }) === null, "S3-2 順番選択")
            } else if (s.pendingChoice.kind === "target") {
                assert(act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates[0]! }) === null, "S3-2 対象選択")
            } else {
                assert(false, `S3-2 想定外の選択: ${s.pendingChoice.kind}`)
                break
            }
        }
        assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === fresh.instanceId, "S3-2 耐性スピリットが戻され、回復スピリットのみ残る")
        assert(s.players.p2.field.ultimates.length === 0, "S3-2 疲労アルティメットも戻された")
    }

    // =========================================================================
    // 4. BS54-X06 約束の魔女エルネーゼ（F54C-10）
    // =========================================================================
    {
        // S4-1: F54C-10（Q8556）相手アタックステップのフラッシュで黄1色起幻4枚除外→コスト7-4=3、さらに黄シンボル2で軽減しコスト1＋維持1＝2コアで召喚でき、相手3体がアタック不可になる
        const s = setupMain("p1")
        s.interactiveTargets = true
        const a1 = putOnField(s, "p1", VANILLA, 1)
        const a2 = putOnField(s, "p1", VANILLA, 1)
        const a3 = putOnField(s, "p1", VANILLA, 1)
        const a4 = putOnField(s, "p1", VANILLA, 1)
        const a5 = putOnField(s, "p1", VANILLA, 1)
        putOnField(s, "p2", T_YLW_KIGEN, 1)
        putOnField(s, "p2", T_YLW_KIGEN, 1) // 黄シンボル2
        s.players.p2.hand = [BS54_X06]
        s.players.p2.trashCards = [T_YLW_KIGEN, T_YLW_KIGEN, T_YLW_KIGEN, T_YLW_KIGEN]
        s.players.p2.reserve = 2 // 支払1 + 維持1 = 2（4枚除外＋黄2軽減でちょうど払える）

        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: a1.instanceId }) === null, "S4-1 相手アタック宣言")
        assert(s.isFlashTiming && s.priorityPlayer === "p2", "S4-1 p2にフラッシュ優先権")
        const err = act(s, "p2", {
            type: "summon",
            handIndex: 0,
            mode: { kind: "flashSummon", effectId: "BS54-X06-e1" },
            level: 1,
            flashTrashExcludeIndices: [0, 1, 2, 3],
        })
        assert(err === null, `S4-1 フラッシュ召喚成功のはず: ${err}`)
        assert(s.players.p2.trashCards.length === 0, "S4-1 トラッシュ4枚が除外された")
        assert(s.players.p2.excludedCards.length === 4, "S4-1 除外ゾーンに4枚入った")
        assert(s.players.p2.reserve === 0, "S4-1 Q8556: 7-4=3からさらに黄2軽減でコスト1＋維持1＝2コア消費")
        assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BS54_X06), "S4-1 BS54-X06が召喚された")

        // then効果：相手3体を選んでアタック不可にする
        for (const target of [a2, a3, a4]) {
            assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p2", "S4-1 アタック不可対象選択")
            assert(act(s, "p2", { type: "resolveChoice", instanceId: target.instanceId }) === null, "S4-1 対象選択")
        }
        assert(s.pendingChoice === null, "S4-1 3体選び終えて選択完了")
        passFlashBoth(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "S4-1 バトル解決")
        assert(validateAttack(s, "p1", a2.instanceId) !== null, "S4-1 選んだa2はアタックできない")
        assert(validateAttack(s, "p1", a3.instanceId) !== null, "S4-1 選んだa3はアタックできない")
        assert(validateAttack(s, "p1", a4.instanceId) !== null, "S4-1 選んだa4はアタックできない")
        assert(validateAttack(s, "p1", a5.instanceId) === null, "S4-1 選んでいないa5はアタックできる")
    }

    {
        // S4-2: F54C-10 失敗系（コスト不足時は除外前に戻る・対象外カード不可・5枚以上不可・メインステップ不可）
        const s = setupMain("p1")
        const a1 = putOnField(s, "p1", VANILLA, 1)
        s.players.p2.hand = [BS54_X06]
        s.players.p2.trashCards = [T_YLW_KIGEN, T_YLW_KIGEN, T_YLW_KIGEN, T_YLW_KIGEN, T_YLW_KIGEN, T_RED_KIGEN, T_YLW_RED_KIGEN, T_YLW_NO_KIGEN]
        s.players.p2.reserve = 2 // 軽減シンボルなし・2枚除外だとコスト5+維持1=6 > 2 で足りない

        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: a1.instanceId }) === null, "S4-2 相手アタック")
        // コスト不足になる選び方 → 拒否され、トラッシュから1枚も除外されない
        const errShort = act(s, "p2", {
            type: "summon",
            handIndex: 0,
            mode: { kind: "flashSummon", effectId: "BS54-X06-e1" },
            level: 1,
            flashTrashExcludeIndices: [0, 1],
        })
        assert(errShort !== null, "S4-2 コスト不足になる除外選び方は拒否される")
        assert(s.players.p2.trashCards.length === 8 && s.players.p2.excludedCards.length === 0, "S4-2 コスト不足時は除外する前に戻る")

        // リザーブを増やして対象外カード・上限超過を検証
        s.players.p2.reserve = 10
        assert(
            act(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-X06-e1" }, level: 1, flashTrashExcludeIndices: [5] }) !== null,
            "S4-2 赤1色起幻は除外できない",
        )
        assert(
            act(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-X06-e1" }, level: 1, flashTrashExcludeIndices: [6] }) !== null,
            "S4-2 黄赤混色起幻は除外できない",
        )
        assert(
            act(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-X06-e1" }, level: 1, flashTrashExcludeIndices: [7] }) !== null,
            "S4-2 黄1色非起幻は除外できない",
        )
        assert(
            act(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BS54-X06-e1" }, level: 1, flashTrashExcludeIndices: [0, 1, 2, 3, 4] }) !== null,
            "S4-2 5枚除外は上限4枚超過で拒否される",
        )
        assert(s.players.p2.excludedCards.length === 0, "S4-2 拒否後に除外ゾーンは空のまま")

        // メインステップ（通常召喚）では flashTrashExcludeIndices は使えない
        const sMain = setupMain("p2")
        sMain.players.p2.hand = [BS54_X06]
        sMain.players.p2.trashCards = [T_YLW_KIGEN]
        assert(
            act(sMain, "p2", { type: "summon", handIndex: 0, level: 1, flashTrashExcludeIndices: [0] }) !== null,
            "S4-2 メインの通常召喚ではトラッシュ除外軽減を使えない",
        )
    }

    {
        // S4-3: Lv2-3 アタック/ブロック時（ターン1回・デッキ上から2枚破棄＋ライフ+1・Lv1は不発）
        const s = setupMain("p1")
        const witch = putOnField(s, "p1", BS54_X06, 2) // Lv2
        const deckBefore = s.players.p1.deck.length
        const lifeBefore = s.players.p1.life
        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: witch.instanceId }) === null, "S4-3 Lv2アタック")
        assert(s.players.p1.deck.length === deckBefore - 2, "S4-3 デッキ2枚破棄")
        assert(s.players.p1.life === lifeBefore + 1, "S4-3 ライフ+1")
        passFlashBoth(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "S4-3 バトル解決")
        // 同ターン2回目アタック → ターン1回なので不発
        witch.isRested = false
        assert(act(s, "p1", { type: "attack", instanceId: witch.instanceId }) === null, "S4-3 同ターン2回目アタック")
        assert(s.players.p1.deck.length === deckBefore - 2, "S4-3 ターン1回で2回目はデッキ破棄しない")
        assert(s.players.p1.life === lifeBefore + 1, "S4-3 ターン1回で2回目はライフ増加しない")
        passFlashBoth(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "S4-3 バトル2解決")

        // 次ターン：ブロック時（e2b 発火）
        endTurn(s)
        witch.isRested = false
        s.phase = "attack"
        s.isFlashTiming = false
        s.priorityPlayer = "p2"
        const oppAtt = putOnField(s, "p2", VANILLA, 1)
        const deckBeforeBlock = s.players.p1.deck.length
        const lifeBeforeBlock = s.players.p1.life
        assert(act(s, "p2", { type: "attack", instanceId: oppAtt.instanceId }) === null, "S4-3 相手アタック")
        passFlashBoth(s)
        assert(act(s, "p1", { type: "block", instanceId: witch.instanceId }) === null, "S4-3 ブロック宣言")
        assert(s.players.p1.deck.length === deckBeforeBlock - 2, "S4-3 ブロック時にデッキ2枚破棄")
        assert(s.players.p1.life === lifeBeforeBlock + 1, "S4-3 ブロック時にライフ+1")

        // Lv1（1コア）は不発
        const sLv1 = setupMain("p1")
        const w1 = putOnField(sLv1, "p1", BS54_X06, 1)
        const d1 = sLv1.players.p1.deck.length
        const l1 = sLv1.players.p1.life
        enterAttackStep(sLv1)
        assert(act(sLv1, "p1", { type: "attack", instanceId: w1.instanceId }) === null, "S4-3 Lv1アタック")
        assert(sLv1.players.p1.deck.length === d1 && sLv1.players.p1.life === l1, "S4-3 Lv1では不発")
    }

    // =========================================================================
    // 5. BS54-XX03 三天神サン・ダウン（F54C-14）
    // =========================================================================
    {
        // S5-1: 《煌臨：色1色＆転醒後》の条件チェック（表不可・混色裏不可・色1色裏のみ可）
        const s = setupMain("p1")
        enableSoulCore(s, { zone: "reserve" })
        s.players.p1.hand = [BS54_XX03]
        const backMono = putOnField(s, "p1", BS52_007_B, 1)
        const frontMono = putOnField(s, "p1", BS52_007, 1)
        const backMulti = putOnField(s, "p1", T_BACK_MULTI, 1)
        enterAttackStep(s)
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
        assert(typeof kourinCheck(s, "p1", 0, backMono.instanceId) !== "string", "S5-1 色1色＆転醒後スピリットに煌臨できる")
        assert(typeof kourinCheck(s, "p1", 0, frontMono.instanceId) === "string", "S5-1 転醒前（表）には煌臨できない")
        assert(typeof kourinCheck(s, "p1", 0, backMulti.instanceId) === "string", "S5-1 混色の転醒後には煌臨できない")
    }

    {
        // S5-2: F54C-14 煌臨時（自分のカウント1につき1体をデッキの上に戻し、戻した数だけライフ+1）
        const s = setupMain("p1")
        s.interactiveTargets = true
        enableSoulCore(s, { zone: "reserve" })
        addCount(s, "p1", 2) // カウント2 → 2体戻してライフ+2
        s.players.p1.hand = [BS54_XX03]
        const host = putOnField(s, "p1", BS52_007_B, 2)
        const e1 = putOnField(s, "p2", VANILLA, 1)
        const e2 = putOnField(s, "p2", T_ULT_NO_SUMMON, 1)
        const e3 = putOnField(s, "p2", T_SP_COST9_BP6K, 1)
        const lifeBefore = s.players.p1.life
        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "S5-2 アタック宣言")
        assert(act(s, "p2", { type: "pass" }) === null, "S5-2 p2フラッシュパス")
        assert(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "S5-2 BS54-XX03煌臨")
        assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1", "S5-2 デッキ上へ戻す1体目選択")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: e1.instanceId }) === null, "S5-2 e1選択")
        assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1", "S5-2 デッキ上へ戻す2体目選択")
        assert(act(s, "p1", { type: "resolveChoice", instanceId: e2.instanceId }) === null, "S5-2 e2選択")
        if (s.pendingChoice?.orderPick) {
            assert(act(s, s.pendingChoice.pid, { type: "resolveChoice", order: s.pendingChoice.orderPick.keys }) === null, "S5-2 戻す順選択")
        }
        assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === e3.instanceId, "S5-2 2体戻されてe3だけ残る")
        assert(s.players.p2.field.ultimates.length === 0, "S5-2 アルティメットe2がデッキ上に戻った")
        assert(s.players.p2.deck[0] === VANILLA || s.players.p2.deck[0] === T_ULT_NO_SUMMON, "S5-2 デッキの上に戻っている")
        assert(s.players.p1.life === lifeBefore + 2, "S5-2 戻した2体ぶんライフ+2")

        // カウント0のとき：0体戻し・ライフ増加0
        const s0 = setupMain("p1")
        enableSoulCore(s0, { zone: "reserve" })
        s0.players.p1.hand = [BS54_XX03]
        const host0 = putOnField(s0, "p1", BS52_007_B, 2)
        putOnField(s0, "p2", VANILLA, 1)
        const life0 = s0.players.p1.life
        enterAttackStep(s0)
        assert(act(s0, "p1", { type: "attack", instanceId: host0.instanceId }) === null, "S5-2(c0) アタック")
        assert(act(s0, "p2", { type: "pass" }) === null, "S5-2(c0) パス")
        assert(act(s0, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host0.instanceId }) === null, "S5-2(c0) 煌臨")
        assert(s0.players.p2.field.spirits.length === 1, "S5-2(c0) カウント0なので戻さない")
        assert(s0.players.p1.life === life0, "S5-2(c0) 0体戻しなのでライフ増加0")

        // カウント3だが相手が1体しかいないとき：1体戻してライフ+1
        const s1 = setupMain("p1")
        enableSoulCore(s1, { zone: "reserve" })
        addCount(s1, "p1", 3)
        s1.players.p1.hand = [BS54_XX03]
        const host1 = putOnField(s1, "p1", BS52_007_B, 2)
        putOnField(s1, "p2", VANILLA, 1)
        const life1 = s1.players.p1.life
        enterAttackStep(s1)
        assert(act(s1, "p1", { type: "attack", instanceId: host1.instanceId }) === null, "S5-2(c3/1) アタック")
        assert(act(s1, "p2", { type: "pass" }) === null, "S5-2(c3/1) パス")
        assert(act(s1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host1.instanceId }) === null, "S5-2(c3/1) 煌臨")
        assert(s1.players.p2.field.spirits.length === 0, "S5-2(c3/1) 1体戻された")
        assert(s1.players.p1.life === life1 + 1, "S5-2(c3/1) 実際に戻した1体ぶんだけライフ+1")
    }

    {
        // S5-3: Lv3 アタック/ブロック時（ターン1回回復・Lv2では不発）
        const s = setupMain("p1")
        const sun = putOnField(s, "p1", BS54_XX03, 3) // Lv3
        enterAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: sun.instanceId }) === null, "S5-3 Lv3アタック1回目")
        assert(!sun.isRested, "S5-3 Lv3アタック時で回復する")
        passFlashBoth(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "S5-3 バトル1解決")
        // 同ターン2回目アタック → ターン1回のため疲労のまま
        assert(act(s, "p1", { type: "attack", instanceId: sun.instanceId }) === null, "S5-3 Lv3アタック2回目")
        assert(sun.isRested, "S5-3 同ターン2回目は回復しない")
        passFlashBoth(s)
        assert(act(s, "p2", { type: "takeLife" }) === null, "S5-3 バトル2解決")

        // 次ターン：ブロック時（e3b 発火）
        endTurn(s)
        sun.isRested = false
        s.phase = "attack"
        s.isFlashTiming = false
        s.priorityPlayer = "p2"
        const oppAtt = putOnField(s, "p2", VANILLA, 1)
        assert(act(s, "p2", { type: "attack", instanceId: oppAtt.instanceId }) === null, "S5-3 相手アタック")
        passFlashBoth(s)
        assert(act(s, "p1", { type: "block", instanceId: sun.instanceId }) === null, "S5-3 ブロック宣言")
        assert(!sun.isRested, "S5-3 Lv3ブロック時で回復する")

        // Lv2（2コア）は不発
        const sLv2 = setupMain("p1")
        const sun2 = putOnField(sLv2, "p1", BS54_XX03, 2)
        enterAttackStep(sLv2)
        assert(act(sLv2, "p1", { type: "attack", instanceId: sun2.instanceId }) === null, "S5-3 Lv2アタック")
        assert(sun2.isRested, "S5-3 Lv2では回復しない")
    }
} finally {
    for (const c of TEMP_CARDS) CARD_DB.delete(c.cardId)
}

console.log("✅ part2442: BS54-059・068・072・X06・XX03 と F54C-3・4・10・14 通過")
