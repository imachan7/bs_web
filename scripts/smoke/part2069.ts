// smoke パート2069（BS47-u09 待ち6枚＋BS47-u11 6枚＝計12枚の全効果エントリ実動作テスト。G47-24・G47-11・G47-15・G47-19・G47-20・G47-12・G47-13＋コア下限6か所）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    enableSoulCore,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { applyFuuin } from "../../server/src/logic/keywords/fuuinGate"
import { availableFromSource } from "../../server/src/logic/actions/placeCores"
import { costPayPlan } from "../../shared/rules/coreGate"
import { canPayGrandwalkerSkill, grandwalkerSkillCost } from "../../shared/rules/grandwalker"
import { kourinCheck } from "../../shared/rules/kourin"
import { canPayResolveShared } from "../../shared/rules/payResolve"
import { countSymbols } from "../../shared/rules/symbols"
import type { CardData } from "../../server/src/type"

const C_017 = "BS47-017" // デスナイトウォーカー
const C_022 = "BS47-022" // 鬼刃デスエスパーダ
const C_099 = "BS47-099" // バインディングホルス
const C_100 = "BS47-100" // シシャノショドリーム
const C_102 = "BS47-102" // パニッシュメントポセイドン
const C_X07 = "BS47-X07" // 創界神ホルス
const C_052 = "BS47-052" // フーリンX
const C_055 = "BS47-055" // ペンタン皇帝 ～またすべてを失った～
const C_058 = "BS47-058" // 中フィンクス
const C_083 = "BS47-083" // エジットの天使長マアトエル
const C_CP05 = "BS47-CP05" // 光の覇王ルナアーク・カグヤ
const C_CP07 = "BS47-CP07" // 激突王ダン

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・地竜）
const GW_ISIS = "BS45-X08" // 創界神イシス（黄1色）
const ULT_ISHTAR = "BS45-X05" // 星天使女神イシスター（黄・天霊アルティメット）
const SP_KOFINX = "BS46-058" // 子フィンクス（coresProtected by:owner leaveAtLeast:1）
const SP_GAIASURA = "BS10-X01" // 幻羅星龍ガイ・アスラ（coresProtected）
const SP_AGAMEMNON = "BS45-032" // 七大英雄獣アガメムノン（coresProtected exceptSoulCore:true Lv2）
const SP_OPP_FLOOR = "BS47-004" // coreFloorByCost floor:4 selfOnly byOpponentOnly:true

// テスト補助用ダミーカード
const D_JUKI_C4 = "ZTEST2069-JUKI4"
const D_JUKI_C6 = "ZTEST2069-JUKI6"
const D_JUKI_C9 = "ZTEST2069-JUKI9"
const D_GW_JUKI = "ZTEST2069-GW-JUKI"
const D_GS_HORUS = "ZTEST2069-GS-HORUS"
const D_GS_THOTH = "ZTEST2069-GS-THOTH"
const D_GS_POSEIDON = "ZTEST2069-GS-POSEIDON"
const D_GW_THOTH = "ZTEST2069-GW-THOTH"
const D_GW_POSEIDON = "ZTEST2069-GW-POSEIDON"
const D_GW_YOKAI = "ZTEST2069-GW-YOKAI"
const D_SOUCHO_SP = "ZTEST2069-SOUCHO-SP"
const D_SOUJU_SP = "ZTEST2069-SOUJU-SP"
const D_FOE_C3 = "ZTEST2069-FOE-C3"
const D_FOE_C4 = "ZTEST2069-FOE-C4"
const D_FOE_BR4 = "ZTEST2069-FOE-BR4"
const D_FOE_ULT = "ZTEST2069-FOE-ULT"
const D_MONO_YELLOW = "ZTEST2069-MONO-Y"
const D_DUAL_YR = "ZTEST2069-DUAL-YR"
const D_KILLER = "ZTEST2069-KILLER"
const D_KOURIN = "ZTEST2069-KOURIN"
const D_OPENED_MOD = "ZTEST2069-OPENED-MOD"

function regSpirit(
    cardId: string,
    name: string,
    color: "red" | "purple" | "green" | "white" | "yellow" | "blue",
    cost: number,
    bp: number,
    family: string[] = [],
    effects: CardData["effects"] = [],
    colors?: ("red" | "purple" | "green" | "white" | "yellow" | "blue")[],
): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: colors ?? [color],
        cost,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    })
}

function regBrave(cardId: string, name: string, color: "red" | "purple" | "green" | "white" | "yellow" | "blue", cost: number, bp: number): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "brave",
        braveKind: "normal",
        colors: [color],
        cost,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp }],
        braveLevels: [{ level: 1, cores: 0, bp }],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        braveCondition: { minCost: 1 },
        effects: [],
    })
}

function regUlt(cardId: string, name: string, color: "red" | "purple" | "green" | "white" | "yellow" | "blue", cost: number, bp: number, family: string[] = []): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "ultimate",
        colors: [color],
        cost,
        reduction: [],
        family,
        levels: [{ level: 3, cores: 1, bp }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}

function regGw(
    cardId: string,
    name: string,
    color: "red" | "purple" | "green" | "white" | "yellow" | "blue",
    targets: NonNullable<CardData["oracle"]>["targets"],
    effects: CardData["effects"] = [],
): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        colors: [color],
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 4, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        oracle: { targets, limit: null },
        coreLimit: null,
        effects,
    })
}

function registerDummies(): void {
    regSpirit(D_JUKI_C4, "テスト呪鬼4", "purple", 4, 3000, ["呪鬼"])
    regSpirit(D_JUKI_C6, "テスト呪鬼6", "purple", 6, 5000, ["呪鬼"])
    regSpirit(D_JUKI_C9, "テスト呪鬼9", "purple", 9, 8000, ["呪鬼"])
    regGw(D_GW_JUKI, "テスト呪鬼創界神", "purple", [{ cardType: "spirit", family: ["呪鬼"] }])
    regSpirit(D_GS_HORUS, "ゴッドシーカー 天空鳥キジバトゥーラ", "green", 3, 2000, ["爪鳥"], [
        {
            id: `${D_GS_HORUS}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 3 },
                    { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                ],
            },
        },
    ])
    regSpirit(D_GS_THOTH, "ゴッドシーカー 聖刻騎兵スポッター・シェネウト", "white", 3, 2000, ["武装"], [
        {
            id: `${D_GS_THOTH}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 3 },
                    { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                ],
            },
        },
    ])
    regSpirit(D_GS_POSEIDON, "ゴッドシーカー 神海賊バンドウス", "blue", 3, 2000, ["異合"], [
        {
            id: `${D_GS_POSEIDON}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 3 },
                    { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                ],
            },
        },
    ])
    regGw(D_GW_THOTH, "創界神トト", "white", [{ cardType: "spirit", family: ["武装"] }])
    regGw(D_GW_POSEIDON, "創界神ポセイドン", "blue", [{ cardType: "spirit", family: ["異合"] }])
    regGw(D_GW_YOKAI, "テスト妖戒創界神", "yellow", [{ cardType: "spirit", family: ["妖戒"] }])
    regSpirit(D_SOUCHO_SP, "テスト爪鳥3", "green", 3, 3000, ["爪鳥"])
    regSpirit(D_SOUJU_SP, "テスト想獣2", "yellow", 2, 2000, ["想獣"])
    regSpirit(D_FOE_C3, "テスト相手C3", "red", 3, 3000, [])
    regSpirit(D_FOE_C4, "テスト相手C4", "red", 4, 4000, [])
    regBrave(D_FOE_BR4, "テストブレイヴC4", "red", 4, 4000)
    regUlt(D_FOE_ULT, "テスト相手アルティメット", "yellow", 6, 12000, ["天霊"])
    regSpirit(D_MONO_YELLOW, "テスト黄単色", "yellow", 2, 2000, [])
    regSpirit(D_DUAL_YR, "テスト黄赤混色", "yellow", 2, 2000, [], [], ["yellow", "red"])
    regSpirit(D_KILLER, "テスト破壊スピリット", "red", 1, 1000, [], [
        {
            id: `${D_KILLER}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "destroy", count: 1, filter: { kinds: ["spirit", "ultimate"] } },
        },
    ])
    regSpirit(D_KOURIN, "テスト煌臨", "yellow", 5, 5000, [], [
        {
            id: `${D_KOURIN}-e1`,
            kind: "kourin",
            kourinKind: "normal",
            levels: null,
            onto: "spirit",
            filter: {},
            soul: "trash",
            window: { timing: "flash", phase: "attack", turn: "both" },
        },
    ])
    regSpirit(D_OPENED_MOD, "テスト開かれコスト変更", "yellow", 2, 2000, [], [
        {
            id: `${D_OPENED_MOD}-e1`,
            kind: "keywordRevealCostMod",
            levels: [1],
            keyword: "friend",
            cost: "selfSoulCoreToTrash",
            pick: { cardType: "spirit" },
            deltas: [1],
        },
        {
            id: `${D_OPENED_MOD}-e2`,
            kind: "constraint",
            levels: [1],
            turn: "own",
            constraint: { type: "coresProtected", by: "owner", leaveAtLeast: 1 },
        },
    ])
}

function setup(turnPlayer: PlayerId = "p1", phase: GameState["phase"] = "main"): GameState {
    const state = createGame("part2069", { p1: "P1", p2: "P2" }, { p1: "purple", p2: "red" })
    state.turn = 3
    state.turnPlayer = turnPlayer
    state.phase = phase
    state.interactiveTargets = false
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        state.players[pid].field.spirits = []
        state.players[pid].field.ultimates = []
        state.players[pid].field.nexuses = []
        state.players[pid].field.grandwalkers = []
        state.players[pid].hand = []
        state.players[pid].trashCards = []
        state.players[pid].excludedCards = []
        state.players[pid].deck = Array(20).fill(VANILLA_RED)
        state.players[pid].reserve = 10
        state.players[pid].life = 5
        state.players[pid].burst = null
        state.players[pid].burstSet = false
    }
    return state
}

function putSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    inst.isRested = rested
    state.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function putUlt(state: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    inst.isRested = rested
    state.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function putGw(state: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    state.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

// ============================================================
// シーン1: BS47-017 デスナイトウォーカー（e1・e2）
// ============================================================
function scene1_BS47_017(): void {
    // 1a: e1 召喚時：手札の呪鬼コスト4とコスト6を1コストずつで召喚、skipOracle:true で神託は発揮されない
    {
        const s = setup("p1", "main")
        const gw = putGw(s, "p1", D_GW_JUKI, 0)
        s.players.p1.hand = [C_017, D_JUKI_C4, D_JUKI_C6]
        s.players.p1.reserve = 12
        const res = act(s, "p1", { type: "summon", handIndex: 0 })
        assert(res === null, `S1a summon: ${res}`)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_JUKI_C4), "S1a: 呪鬼C4が召喚された")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_JUKI_C6), "S1a: 呪鬼C6が召喚された")
        // デスナイトウォーカー自身の召喚で神託+1されるが、e1で召喚した2体では神託しない
        assert(gw.cores === 1, `S1a: skipOracleで神託はデスナイト自身の1個のみ (got ${gw.cores})`)
    }
    // 1b: e1 対話で発動を断った場合（interactiveTargets=true）
    {
        const s = setup("p1", "main")
        s.interactiveTargets = true
        s.players.p1.hand = [C_017, D_JUKI_C4, D_JUKI_C6]
        s.players.p1.reserve = 12
        const res = act(s, "p1", { type: "summon", handIndex: 0 })
        assert(res === null, `S1b summon: ${res}`)
        assert(s.pendingChoice !== null, "S1b: 任意発動の確認待ち")
        act(s, "p1", { type: "resolveChoice" })
        assert(s.players.p1.field.spirits.length === 1, "S1b: 断ったので追加召喚されない")
        assert(s.players.p1.hand.includes(D_JUKI_C4) && s.players.p1.hand.includes(D_JUKI_C6), "S1b: 手札に残る")
    }
    // 1c: e2 Lv2アタック時：相手リザーブ/スピリットのコア2個を相手トラッシュへ（Lv1は不発）
    {
        const s1 = setup("p1", "attack")
        const lv1 = putSpirit(s1, "p1", C_017, 1) // Lv1
        s1.players.p2.reserve = 3
        s1.players.p2.trashCores = 0
        act(s1, "p1", { type: "attack", instanceId: lv1.instanceId })
        assert(s1.players.p2.trashCores === 0, "S1c: Lv1アタックではコア除去なし")

        const s2 = setup("p1", "attack")
        const lv2 = putSpirit(s2, "p1", C_017, 3) // Lv2
        const foe = putSpirit(s2, "p2", D_FOE_C3, 2)
        s2.players.p2.reserve = 1
        s2.players.p2.trashCores = 0
        act(s2, "p1", { type: "attack", instanceId: lv2.instanceId })
        assert(s2.players.p2.trashCores === 2, `S1c: Lv2アタックで相手トラッシュへ2コア (got ${s2.players.p2.trashCores})`)
        assert(foe.cores + s2.players.p2.reserve === 1, "S1c: 相手リザーブ+スピリット合計が2減少")
    }
}

// ============================================================
// シーン2: BS47-022 鬼刃デスエスパーダ（e1・e2・e3）
// ============================================================
function scene2_BS47_022(): void {
    // 2a: e1 バースト（相手によるバースト破棄で条件無視発動）＋ e2 召喚時（トラッシュから呪鬼C9を1コスト召喚、skipOracle）
    {
        const s = setup("p2", "main")
        const gw = putGw(s, "p1", D_GW_JUKI, 0)
        s.players.p1.burst = C_022
        s.players.p1.burstSet = true
        s.players.p1.trashCards = [D_JUKI_C9]
        s.players.p1.reserve = 5
        resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C_022), "S2a: 破棄誘発バーストで召喚")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_JUKI_C9), "S2a: e2でトラッシュの呪鬼C9を1コスト召喚")
        assert(gw.cores === 1, `S2a: skipOracleで神託はデスエスパーダ自身の1個のみ (got ${gw.cores})`)
    }
    // 2b: e2 対話で断る経路
    {
        const s = setup("p1", "main")
        s.interactiveTargets = true
        s.players.p1.hand = [C_022, D_JUKI_C6]
        s.players.p1.reserve = 12
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.pendingChoice !== null, "S2b: e2任意確認待ち")
        act(s, "p1", { type: "resolveChoice" })
        assert(s.players.p1.field.spirits.length === 1, "S2b: 断ったので呪鬼C6は召喚されない")
    }
    // 2c: e3 破壊時：手札の呪鬼C6を1コスト召喚（skipOracle）
    {
        const s = setup("p2", "main")
        const gw = putGw(s, "p1", D_GW_JUKI, 0)
        const esp = putSpirit(s, "p1", C_022, 1)
        s.players.p1.hand = [D_JUKI_C6]
        s.players.p1.reserve = 5
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, esp.instanceId)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_JUKI_C6), "S2c: e3破壊時で手札の呪鬼C6を召喚")
        assert(gw.cores === 0, `S2c: skipOracleで神託0個 (got ${gw.cores})`)
    }
}

// ============================================================
// シーン3: BS47-099 バインディングホルス（e1・e2・e3）
// ============================================================
function scene3_BS47_099(): void {
    // 3a: e1 ゴッドシーカー 天空鳥キジバトゥーラ でオープン→手札回収＋自創界神コア+1
    {
        const s = setup("p1", "main")
        const gw = putGw(s, "p1", C_X07, 0)
        s.players.p1.hand = [D_GS_HORUS]
        s.players.p1.deck = [C_099, VANILLA_RED, VANILLA_RED, VANILLA_RED]
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.includes(C_099), "S3a: e1でバインディングホルスが手札に回収された")
        assert(gw.cores >= 2, `S3a: e1のthenIfAddedで創界神にコア+1 (got ${gw.cores})`)
    }
    // 3b: e2 創界神ホルスの配置時《神託》でトラッシュ→手札回収＋創界神コア+1
    {
        const s = setup("p1", "main")
        s.players.p1.hand = [C_X07]
        s.players.p1.deck = [C_099, VANILLA_RED, VANILLA_RED, VANILLA_RED]
        const res = act(s, "p1", { type: "setNexus", handIndex: 0 })
        assert(res === null, `S3b setNexus: ${res}`)
        assert(s.players.p1.hand.includes(C_099), "S3b: e2でホルス神託トラッシュから手札回収")
        assert(s.players.p1.field.grandwalkers[0]!.cores === 1, "S3b: e2のthenIfAddedFromTrashでホルスにコア+1")
    }
    // 3c: e3 フラッシュ：相手3体疲労→ホルス2コアボイド送りで疲労相手1体手札戻し＋対話でpayしない経路
    {
        const s = setup("p1", "main")
        const horus = putGw(s, "p1", C_X07, 3)
        const f1 = putSpirit(s, "p2", D_FOE_C3, 1, false)
        const f2 = putSpirit(s, "p2", D_FOE_C4, 1, false)
        const f3 = putUlt(s, "p2", D_FOE_ULT, 1, false)
        s.players.p1.hand = [C_099]
        s.players.p1.reserve = 6
        const res = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(res === null, `S3c castMagic: ${res}`)
        assert(horus.cores === 1, `S3c: ホルスのコア2個消費 (got ${horus.cores})`)
        const remaining = [...s.players.p2.field.spirits, ...s.players.p2.field.ultimates]
        assert(remaining.length === 2, `S3c: 疲労した1体が手札に戻った (rem=${remaining.length})`)
        assert(remaining.every((x) => x.isRested), "S3c: 残る2体は疲労状態")
        assert(s.players.p2.hand.length === 1, "S3c: 相手手札に1体戻った")
        assert(f1.instanceId !== "" && f2.instanceId !== "" && f3.instanceId !== "", "S3c: ref check")

        // 対話で pay（ホルス2コア支払い）を断る経路
        const si = setup("p1", "main")
        si.interactiveTargets = true
        const horusI = putGw(si, "p1", C_X07, 3)
        const fi = putSpirit(si, "p2", D_FOE_C3, 1, false)
        si.players.p1.hand = [C_099]
        si.players.p1.reserve = 6
        const resI = act(si, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(resI === null, `S3c-decline castMagic: ${resI}`)
        assert(fi.isRested, "S3c-decline: 疲労は先に解決済み")
        assert(si.pendingChoice !== null, "S3c-decline: payの確認待ち")
        act(si, "p1", { type: "resolveChoice" })
        assert(horusI.cores === 3, `S3c-decline: 払わなかったのでホルス3コアのまま (got ${horusI.cores})`)
        assert(si.players.p2.field.spirits.length === 1, "S3c-decline: 手札に戻らない")
    }
}

// ============================================================
// シーン4: BS47-100 シシャノショドリーム（e1・e2・e3）
// ============================================================
function scene4_BS47_100(): void {
    // 4a: e1 ゴッドシーカー 聖刻騎兵スポッター・シェネウト でオープン→手札回収＋創界神+1コア
    {
        const s = setup("p1", "main")
        const gw = putGw(s, "p1", D_GW_THOTH, 0)
        s.players.p1.hand = [D_GS_THOTH]
        s.players.p1.deck = [C_100, VANILLA_RED, VANILLA_RED, VANILLA_RED]
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.includes(C_100), "S4a: e1でシシャノショドリーム回収")
        assert(gw.cores >= 2, `S4a: e1のthenIfAddedで創界神+1コア (got ${gw.cores})`)
    }
    // 4b: e2 創界神トト の配置時《神託》でトラッシュ→手札回収＋創界神+1コア
    {
        const s = setup("p1", "main")
        s.players.p1.hand = [D_GW_THOTH]
        s.players.p1.deck = [C_100, VANILLA_RED, VANILLA_RED, VANILLA_RED]
        const res = act(s, "p1", { type: "setNexus", handIndex: 0 })
        assert(res === null, `S4b setNexus: ${res}`)
        assert(s.players.p1.hand.includes(C_100), "S4b: e2でトト神託トラッシュから回収")
        assert(s.players.p1.field.grandwalkers[0]!.cores === 1, "S4b: e2でトトにコア+1")
    }
    // 4c: e3 フラッシュ：相手効果＆コスト4以上アタックでライフ1以下にならない（floor:2）＋トト2コアで相手1体デッキ下
    {
        const s = setup("p2", "attack")
        const thoth = putGw(s, "p1", D_GW_THOTH, 3)
        s.players.p1.life = 2
        const attacker4 = putSpirit(s, "p2", D_FOE_C4, 1)
        const foe3 = putSpirit(s, "p2", D_FOE_C3, 1)
        s.players.p1.hand = [C_100]
        s.players.p1.reserve = 6
        // p2がコスト4でアタック → フラッシュタイミングでp1がシシャノショドリーム使用
        assert(act(s, "p2", { type: "attack", instanceId: attacker4.instanceId }) === null, "S4c: p2アタック")
        const castRes = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(castRes === null, `S4c castMagic: ${castRes}`)
        assert(thoth.cores === 1, `S4c: トト2コア消費 (got ${thoth.cores})`)
        assert(s.players.p2.field.spirits.length === 1, "S4c: 相手1体がデッキ下へ")
        // もし攻撃中の attacker4 が残っていればバトル解決でライフ2未満にならないことを確認
        if (s.battle) {
            act(s, "p2", { type: "pass" })
            act(s, "p1", { type: "pass" })
            if (s.battle) act(s, "p1", { type: "takeLife" })
        }
        assert(s.players.p1.life === 2, `S4c: ライフ2維持 (got ${s.players.p1.life})`)
        // 相手効果によるライフ減少は2未満にならない
        resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
        assert(s.players.p1.life === 2, `S4c: 相手効果でライフ1以下にならない (got ${s.players.p1.life})`)
        // コスト4のアタックでは2未満にならない
        const attacker4b = putSpirit(s, "p2", D_FOE_C4, 1)
        assert(act(s, "p2", { type: "attack", instanceId: attacker4b.instanceId }) === null, "S4c: コスト4アタック")
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "takeLife" })
        assert(s.players.p1.life === 2, `S4c: コスト4アタックでライフ1以下にならない (got ${s.players.p1.life})`)
        // コスト3のアタックでは1になる
        const attacker3 = s.players.p2.field.spirits.find((x) => x.cardId === D_FOE_C3 && !x.isRested) ?? putSpirit(s, "p2", D_FOE_C3, 1)
        assert(act(s, "p2", { type: "attack", instanceId: attacker3.instanceId }) === null, "S4c: コスト3アタック")
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "takeLife" })
        assert(s.players.p1.life === 1, `S4c: コスト3アタックではライフが減る (got ${s.players.p1.life})`)
        assert(foe3.instanceId !== "", "S4c: ref check")

        // 対話で pay を断る経路
        const si = setup("p1", "main")
        si.interactiveTargets = true
        const thothI = putGw(si, "p1", D_GW_THOTH, 3)
        putSpirit(si, "p2", D_FOE_C4, 1)
        si.players.p1.hand = [C_100]
        si.players.p1.reserve = 6
        assert(act(si, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "S4c-decline castMagic")
        assert(si.pendingChoice !== null, "S4c-decline: pay確認待ち")
        act(si, "p1", { type: "resolveChoice" })
        assert(thothI.cores === 3, "S4c-decline: トトのコア不変")
        assert(si.players.p2.field.spirits.length === 1, "S4c-decline: デッキ下に戻らない")
    }
}

// ============================================================
// シーン5: BS47-102 パニッシュメントポセイドン（e1・e2・e3）
// ============================================================
function scene5_BS47_102(): void {
    // 5a: e1 ゴッドシーカー 神海賊バンドウス でオープン→手札回収＋創界神+1コア
    {
        const s = setup("p1", "main")
        const gw = putGw(s, "p1", D_GW_POSEIDON, 0)
        s.players.p1.hand = [D_GS_POSEIDON]
        s.players.p1.deck = [C_102, VANILLA_RED, VANILLA_RED, VANILLA_RED]
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.hand.includes(C_102), "S5a: e1でパニッシュメントポセイドン回収")
        assert(gw.cores >= 2, `S5a: e1で創界神+1コア (got ${gw.cores})`)
    }
    // 5b: e2 創界神ポセイドンの配置時《神託》でトラッシュ→手札回収＋創界神+1コア
    {
        const s = setup("p1", "main")
        s.players.p1.hand = [D_GW_POSEIDON]
        s.players.p1.deck = [C_102, VANILLA_RED, VANILLA_RED, VANILLA_RED]
        const res = act(s, "p1", { type: "setNexus", handIndex: 0 })
        assert(res === null, `S5b setNexus: ${res}`)
        assert(s.players.p1.hand.includes(C_102), "S5b: e2でポセイドン神託トラッシュから回収")
        assert(s.players.p1.field.grandwalkers[0]!.cores === 1, "S5b: e2でポセイドンにコア+1")
    }
    // 5c: e3 フラッシュ：ブレイヴコスト無視で合計7まで破壊→ポセイドン1コアで破壊数×2枚デッキ破棄＋対話で断る経路
    {
        const s = setup("p1", "main")
        const pos = putGw(s, "p1", D_GW_POSEIDON, 2)
        const f4 = putSpirit(s, "p2", D_FOE_C4, 1)
        const br = createInstance(D_FOE_BR4, s.turn, 0)
        s.players.p2.field.combinedBraves.push(br)
        f4.braveRefs = [{ slot: "single", instanceId: br.instanceId }]
        putSpirit(s, "p2", D_FOE_C3, 1)
        const deckBefore = s.players.p2.deck.length
        s.players.p1.hand = [C_102]
        s.players.p1.reserve = 6
        const res = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(res === null, `S5c castMagic: ${res}`)
        // 合体C4+C4=8だがブレイヴ無視なので4+3=7で両方破壊 → 2体破壊×2＝4枚破棄（残るのは合体解除ブレイヴのみ）
        assert(!s.players.p2.field.spirits.some((x) => x.cardId === D_FOE_C4 || x.cardId === D_FOE_C3), `S5c: ブレイヴ無視で合計コスト7の2体を両方破壊 (spirits=${s.players.p2.field.spirits.map((x) => x.cardId).join(",")}, log=${s.log.slice(-6).join(" | ")})`)
        assert(pos.cores === 1, `S5c: ポセイドン1コア消費 (got ${pos.cores})`)
        assert(deckBefore - s.players.p2.deck.length === 4, `S5c: 2体破壊×2＝4枚デッキ破棄 (got ${deckBefore - s.players.p2.deck.length}, log=${s.log.slice(-6).join(" | ")})`)

        // 対話で pay を断る経路
        const si = setup("p1", "main")
        si.interactiveTargets = true
        const posI = putGw(si, "p1", D_GW_POSEIDON, 2)
        putSpirit(si, "p2", D_FOE_C3, 1)
        const deckBeforeI = si.players.p2.deck.length
        si.players.p1.hand = [C_102]
        si.players.p1.reserve = 6
        assert(act(si, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "S5c-decline castMagic")
        // 破壊対象選択が出た場合は選んでから pay を断る
        if (si.pendingChoice?.kind === "target") {
            act(si, "p1", { type: "resolveChoice", instanceId: si.pendingChoice.candidates[0]! })
            if (si.pendingChoice?.kind === "target") act(si, "p1", { type: "resolveChoice" })
        }
        assert(si.pendingChoice !== null, "S5c-decline: pay確認待ち")
        act(si, "p1", { type: "resolveChoice" })
        assert(posI.cores === 2, "S5c-decline: ポセイドンのコア不変")
        assert(si.players.p2.deck.length === deckBeforeI, "S5c-decline: デッキ破棄なし")
    }
}

// ============================================================
// シーン6: BS47-X07 創界神ホルス（e1・e2・e3、G47-24）
// ============================================================
function scene6_BS47_X07(): void {
    // 6a: e1 緑/究極シンボル扱い
    {
        const s = setup("p1", "main")
        putGw(s, "p1", C_X07, 1)
        const greenCount = countSymbols(s.players.p1, ["green"])
        const ultCount = countSymbols(s.players.p1, ["ultimate"])
        assert(greenCount === 1 && ultCount === 1, `S6a: e1で緑/究極シンボル扱い (green=${greenCount}, ult=${ultCount})`)
    }
    // 6b: e2【神技：4】＋ e3【神域】G47-24（Lv2アタックステップ初回は1コア、2回目は4コア、別個体・Lv1は4コア、召喚でskipOracle）
    {
        const s = setup("p1", "attack")
        const horusLv2 = putGw(s, "p1", C_X07, 6) // Lv2
        const horusLv1 = putGw(s, "p1", C_X07, 3) // Lv1（selfOnly のため1にならない）
        const atk = putSpirit(s, "p1", VANILLA_RED, 1)
        assert(grandwalkerSkillCost(s, "p1", horusLv2, 4) === 1, "S6b: Lv2初回は【神技：1】")
        assert(grandwalkerSkillCost(s, "p1", horusLv1, 4) === 4, "S6b: 別個体Lv1は【神技：4】のまま（selfOnly）")

        s.players.p1.deck = [D_SOUCHO_SP, VANILLA_RED, VANILLA_RED, VANILLA_RED]
        s.players.p1.reserve = 5
        assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "S6b: アタック宣言")
        act(s, "p2", { type: "pass" })
        const res1 = act(s, "p1", { type: "activateAbility", instanceId: horusLv2.instanceId, effectId: "BS47-X07-e2" })
        assert(res1 === null, `S6b 1st skill: ${res1}`)
        // コア6→5（1個消費）、召喚された爪鳥では skipOracle により神託しない
        assert(horusLv2.cores === 5, `S6b: 初回は1コア消費＋skipOracleで神託なし (got ${horusLv2.cores})`)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_SOUCHO_SP), "S6b: オープンから爪鳥を1コスト召喚")
        // 同ターン2回目は oncePerTurn 消費済みのため4コア必要
        assert(grandwalkerSkillCost(s, "p1", horusLv2, 4) === 4, "S6b: 同ターン2回目は【神技：4】に戻る（G47-24）")
        horusLv2.cores = 3
        assert(!canPayGrandwalkerSkill(s, "p1", horusLv2, 4), "S6b: 2回目は3コアでは払えない")
        horusLv2.cores = 4
        s.players.p1.deck = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
        act(s, "p2", { type: "pass" })
        const res2 = act(s, "p1", { type: "activateAbility", instanceId: horusLv2.instanceId, effectId: "BS47-X07-e2" })
        assert(res2 === null, `S6b 2nd skill: ${res2}`)
        assert(horusLv2.cores === 0, `S6b: 2回目は4コア消費 (got ${horusLv2.cores})`)
    }
}

// ============================================================
// シーン7: BS47-052 フーリンX（e1、G47-11）
// ============================================================
function scene7_BS47_052(): void {
    // 7a: 自分の創界神の《神託》対象に含まれないとき → 召喚時でボイドから1コアを創界神に置く（ターン1回）
    {
        const s = setup("p1", "main")
        const horus = putGw(s, "p1", C_X07, 0) // 爪鳥/界渡/化神（妖戒コスト2は対象外）
        s.players.p1.hand = [C_052, C_052]
        s.players.p1.reserve = 10
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(horus.cores === 1, `S7a: 非《神託》対象なのでコア+1 (got ${horus.cores})`)
        // 「この効果はターンに1回しか使えない」は同じ名前のカードで共有する。2枚目を召喚しても置けない
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null && s.players.p1.field.spirits.length === 2, "S7a: 2枚目も召喚")
        assert(horus.cores === 1, `S7a: 同じターンの2枚目では置けない (got ${horus.cores})`)
    }
    // 7b: 自分の創界神のいずれかの《神託》対象に含まれるとき（Q7610）→ 発揮しない
    {
        const s = setup("p1", "main")
        const horus = putGw(s, "p1", C_X07, 0)
        const yokaiGw = putGw(s, "p1", D_GW_YOKAI, 0) // 妖戒が《神託》対象
        s.players.p1.hand = [C_052]
        s.players.p1.reserve = 10
        act(s, "p1", { type: "summon", handIndex: 0 })
        // yokaiGw は《神託》で+1されるが、フーリンXの召喚時効果（G47-11）は発揮しないため horus は0のまま
        assert(yokaiGw.cores === 1, `S7b: 妖戒創界神の《神託》は+1 (got ${yokaiGw.cores})`)
        assert(horus.cores === 0, `S7b: 《神託》対象に含まれるのでフーリンX効果は不発 (got ${horus.cores})`)
    }
}

// ============================================================
// シーン8: BS47-083 エジットの天使長マアトエル（e1・e2、G47-15）
// ============================================================
function scene8_BS47_083(): void {
    // 8a: e1 バースト（相手スピリットアタック後）→無償召喚→他の自天霊アルティメットの通常コア最大2個をライフへ（ソウルコア不可）
    {
        const s = setup("p2", "attack")
        enableSoulCore(s)
        const allyUlt = putUlt(s, "p1", ULT_ISHTAR, 3)
        s.players.p1.soulCore = { zone: "instance", instanceId: allyUlt.instanceId }
        allyUlt.soulCoreOn = true
        s.players.p1.life = 3
        s.players.p1.burst = C_083
        s.players.p1.burstSet = true
        const foe = putSpirit(s, "p2", D_FOE_C3, 1)
        act(s, "p2", { type: "attack", instanceId: foe.instanceId })
        assert(s.players.p1.field.ultimates.some((x) => x.cardId === C_083), "S8a: e1バーストで無償召喚")
        assert(s.players.p1.life === 5, `S8a: 通常コア2個をライフへ (got ${s.players.p1.life})`)
        assert(allyUlt.cores === 1 && s.players.p1.soulCore?.zone === "instance", "S8a: ソウルコア1個はアルティメットに残る")
    }
    // 8b: e2 Lv5アタック時 Q19541（戻せる相手スピリット不在時はライフから置けない）
    {
        const s = setup("p1", "attack")
        const maat = putUlt(s, "p1", C_083, 3) // Lv5
        const isis = putGw(s, "p1", GW_ISIS, 0)
        s.players.p1.life = 4
        // 相手スピリット0体
        act(s, "p1", { type: "attack", instanceId: maat.instanceId })
        assert(s.players.p1.life === 4 && maat.cores === 3 && isis.cores === 0, "S8b: Q19541 戻せる相手スピリット不在時はライフ移動不可")
    }
    // 8c: e2 Lv5アタック時 Q19542（ライフのソウルコアは創界神には置けず、自身には置ける）
    {
        const s = setup("p1", "attack")
        enableSoulCore(s)
        s.interactiveTargets = true
        const maat = putUlt(s, "p1", C_083, 3) // Lv5
        const isis = putGw(s, "p1", GW_ISIS, 0)
        s.players.p1.life = 1 // ソウルコア1個のみ
        s.players.p1.soulCore = { zone: "life" }
        putSpirit(s, "p2", D_FOE_C3, 1)
        act(s, "p1", { type: "attack", instanceId: maat.instanceId })
        assert(s.pendingChoice !== null, "S8c: e2任意発動確認待ち")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
        // ライフがソウルコア1個だけなので、創界神は候補に入らず自動的に maat 自身へ置かれる
        assert(isis.cores === 0, `S8c: Q19542 ソウルコアは創界神に置けない (isis=${isis.cores})`)
        const soulAfter = s.players.p1.soulCore as { zone: string; instanceId?: string } | null
        assert(maat.cores === 4 && soulAfter?.zone === "instance" && soulAfter.instanceId === maat.instanceId, "S8c: Q19542 自身には置ける")
    }
    // 8d: e2 Lv5アタック時 upTo 対話選択（3個までから2個を選び、相手スピリット2体をデッキ下へ）＋断る経路
    {
        const s = setup("p1", "attack")
        s.interactiveTargets = true
        const maat = putUlt(s, "p1", C_083, 3)
        const isis = putGw(s, "p1", GW_ISIS, 0)
        s.players.p1.life = 5
        const f1 = putSpirit(s, "p2", D_FOE_C3, 1)
        const f2 = putSpirit(s, "p2", D_FOE_C4, 1)
        putSpirit(s, "p2", VANILLA_RED, 1)
        act(s, "p1", { type: "attack", instanceId: maat.instanceId })
        assert(s.pendingChoice !== null, "S8d: 任意確認待ち")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) // 発動する
        assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length === 3, "S8d: upTo 1〜3個の選択肢が出る")
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) // 2個選ぶ
        // 1個目→isis、2個目→maat
        assert(s.pendingChoice?.kind === "target", "S8d: 1個目の置き先選択")
        act(s, "p1", { type: "resolveChoice", instanceId: isis.instanceId })
        assert(s.pendingChoice?.kind === "target", "S8d: 2個目の置き先選択")
        act(s, "p1", { type: "resolveChoice", instanceId: maat.instanceId })
        // 相手スピリット2体をデッキ下へ選ぶ
        assert(s.pendingChoice?.kind === "target", "S8d: デッキ下に戻す1体目")
        act(s, "p1", { type: "resolveChoice", instanceId: f1.instanceId })
        assert(s.pendingChoice?.kind === "target", "S8d: デッキ下に戻す2体目")
        act(s, "p1", { type: "resolveChoice", instanceId: f2.instanceId })
        assert(s.players.p1.life === 3, `S8d: ライフ2個移動 (got ${s.players.p1.life})`)
        assert(isis.cores === 1 && maat.cores === 4, `S8d: isis=1, maat=4 (got ${isis.cores}, ${maat.cores})`)
        assert(s.players.p2.field.spirits.length === 1, `S8d: 相手2体デッキ下、残り1体 (got ${s.players.p2.field.spirits.length})`)

        // 対話で発動を断る経路
        const sd = setup("p1", "attack")
        sd.interactiveTargets = true
        const maatD = putUlt(sd, "p1", C_083, 3)
        putGw(sd, "p1", GW_ISIS, 0)
        sd.players.p1.life = 5
        putSpirit(sd, "p2", D_FOE_C3, 1)
        act(sd, "p1", { type: "attack", instanceId: maatD.instanceId })
        assert(sd.pendingChoice !== null, "S8d-decline: 任意確認待ち")
        act(sd, "p1", { type: "resolveChoice" })
        assert(sd.players.p1.life === 5 && sd.players.p2.field.spirits.length === 1, "S8d-decline: 断ったので何も起きない")
    }
}

// ============================================================
// シーン9: BS47-CP05 光の覇王ルナアーク・カグヤ（e1・e2・e3、G47-19）
// ============================================================
function scene9_BS47_CP05(): void {
    // 9a: e1 バースト（相手による自スピリット/アルティメット破壊後）→無償召喚＋黄単色トラッシュ有りでライフ+1＆創界神+1（混色のみは不発）
    {
        const s = setup("p2", "main")
        const gw = putGw(s, "p1", D_GW_YOKAI, 0)
        putUlt(s, "p1", D_FOE_ULT, 1)
        s.players.p1.life = 3
        s.players.p1.trashCards = [D_MONO_YELLOW]
        s.players.p1.burst = C_CP05
        s.players.p1.burstSet = true
        s.players.p2.hand = [D_KILLER]
        act(s, "p2", { type: "summon", handIndex: 0 })
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C_CP05), "S9a: e1バーストで無償召喚")
        assert(s.players.p1.life === 4 && gw.cores === 1, `S9a: 黄単色ありでライフ+1・創界神+1 (life=${s.players.p1.life}, gw=${gw.cores})`)

        // 黄赤混色のみでは不発
        const s2 = setup("p2", "main")
        const gw2 = putGw(s2, "p1", D_GW_YOKAI, 0)
        putSpirit(s2, "p1", VANILLA_RED, 1)
        s2.players.p1.life = 3
        s2.players.p1.trashCards = [D_DUAL_YR]
        s2.players.p1.burst = C_CP05
        s2.players.p1.burstSet = true
        s2.players.p2.hand = [D_KILLER]
        act(s2, "p2", { type: "summon", handIndex: 0 })
        assert(s2.players.p1.field.spirits.some((x) => x.cardId === C_CP05), "S9a-dual: 召喚自体はされる")
        assert(s2.players.p1.life === 3 && gw2.cores === 0, "S9a-dual: 混色のみではコア増加なし")
    }
    // 9b: e2 バースト（相手の【神技】発揮後）→無償召喚＋ライフ+1＆創界神+1
    {
        const s = setup("p2", "attack")
        const ownGw = putGw(s, "p1", D_GW_YOKAI, 0)
        const oppHorus = putGw(s, "p2", C_X07, 6)
        const oppAtk = putSpirit(s, "p2", VANILLA_RED, 1)
        s.players.p1.life = 3
        s.players.p1.trashCards = [D_MONO_YELLOW]
        s.players.p1.burst = C_CP05
        s.players.p1.burstSet = true
        assert(act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "S9b: p2アタック")
        act(s, "p1", { type: "pass" })
        const res = act(s, "p2", { type: "activateAbility", instanceId: oppHorus.instanceId, effectId: "BS47-X07-e2" })
        assert(res === null, `S9b activateAbility: ${res}`)
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C_CP05), "S9b: e2相手神技後バーストで無償召喚")
        assert(s.players.p1.life === 4 && ownGw.cores === 1, "S9b: ライフ+1・創界神+1")
    }
    // 9c: e3 Lv2フラッシュ（G47-19）：自デッキ上3枚除外→相手合体スピリットをBP1000に（Q7676・Q7677）、デッキ2枚以下は不可、ターン1回
    {
        const s = setup("p1", "attack")
        const kaguya = putSpirit(s, "p1", C_CP05, 2) // Lv2
        const foe = putSpirit(s, "p2", D_FOE_C4, 1)
        const br = createInstance(D_FOE_BR4, s.turn, 0)
        s.players.p2.field.combinedBraves.push(br)
        foe.braveRefs = [{ slot: "single", instanceId: br.instanceId }]
        refreshLevelAsOverrides(s)
        assert(effectiveBp(s, "p2", foe) === 8000, `S9c: 適用前は4000+4000=8000 (got ${effectiveBp(s, "p2", foe)})`)
        s.players.p1.deck = [D_FOE_C3, D_FOE_C4, D_MONO_YELLOW, VANILLA_RED]
        assert(act(s, "p1", { type: "attack", instanceId: kaguya.instanceId }) === null, "S9c: アタック宣言")
        act(s, "p2", { type: "pass" })
        const res = act(s, "p1", { type: "activateAbility", instanceId: kaguya.instanceId, effectId: "BS47-CP05-e3" })
        assert(res === null, `S9c activate: ${res}`)
        assert(s.players.p1.deck.length === 1, "S9c: デッキ上3枚消費")
        assert(
            s.players.p1.excludedCards.length === 3 &&
                s.players.p1.excludedCards[0] === D_FOE_C3 &&
                s.players.p1.excludedCards[1] === D_FOE_C4 &&
                s.players.p1.excludedCards[2] === D_MONO_YELLOW,
            "S9c: デッキ上3枚が excludedCards へ移動（G47-19）",
        )
        assert(effectiveBp(s, "p2", foe) === 1000, `S9c: Q7676 合体時BP+込みでBP1000 (got ${effectiveBp(s, "p2", foe)})`)
        // 後からのBP+3000は加算される（Q7677）
        resolveAction(s, "p2", null, { type: "timedEffect", target: "event", duration: "turn", content: [{ type: "bp", amount: 3000 }] }, foe.instanceId)
        assert(effectiveBp(s, "p2", foe) === 4000, `S9c: Q7677 後からのBP+3000でBP4000 (got ${effectiveBp(s, "p2", foe)})`)
        // ターン2回目は不可
        s.players.p1.deck = [VANILLA_RED, VANILLA_RED, VANILLA_RED]
        act(s, "p2", { type: "pass" })
        const res2 = act(s, "p1", { type: "activateAbility", instanceId: kaguya.instanceId, effectId: "BS47-CP05-e3" })
        assert(res2 !== null, "S9c: ターン2回目は起動不可")

        // デッキ2枚以下では起動不可
        const sLow = setup("p1", "attack")
        const kaguyaLow = putSpirit(sLow, "p1", C_CP05, 2)
        putSpirit(sLow, "p2", D_FOE_C4, 1)
        sLow.players.p1.deck = [VANILLA_RED, VANILLA_RED]
        act(sLow, "p1", { type: "attack", instanceId: kaguyaLow.instanceId })
        act(sLow, "p2", { type: "pass" })
        const resLow = act(sLow, "p1", { type: "activateAbility", instanceId: kaguyaLow.instanceId, effectId: "BS47-CP05-e3" })
        assert(resLow !== null, "S9c: デッキ2枚以下では起動不可（G47-19）")
    }
}

// ============================================================
// シーン10: BS47-CP07 激突王ダン（e1・e2・e3、G47-20）
// ============================================================
function scene10_BS47_CP07(): void {
    // 10a: e2【神域】Lv2自アタックステップ赤スピリットBP+5000 ＋ e3【神域】相手アルティメットもブロック義務
    {
        const s = setup("p1", "attack")
        putGw(s, "p1", C_CP07, 3) // Lv2
        const redSp = putSpirit(s, "p1", VANILLA_RED, 1) // 元BP1000・地竜
        const oppUlt = putUlt(s, "p2", D_FOE_ULT, 1) // 回復状態のアルティメット
        assert(effectiveBp(s, "p1", redSp) === 6000, `S10a: e2で自アタックステップ中BP+5000 (got ${effectiveBp(s, "p1", redSp)})`)
        s.phase = "main"
        assert(effectiveBp(s, "p1", redSp) === 1000, "S10a: メインステップではBP+なし")
        s.phase = "attack"
        assert(act(s, "p1", { type: "attack", instanceId: redSp.instanceId }) === null, "S10a: アタック")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        // e3: アルティメットがブロック可能なのでライフで受けるのは拒否される
        const declineRes = handleAction(s, "p2", { type: "takeLife" })
        assert(declineRes !== null, "S10a: e3で相手アルティメットはブロック義務があるためライフ受け不可")
        assert(oppUlt.instanceId !== "", "S10a: ref check")
    }
    // 10b: e1【神技：2】G47-20（grantTrigger oncePerTurn:true：1回目の被ブロックで回復、2回目は回復しない）
    {
        const s = setup("p1", "attack")
        const dan = putGw(s, "p1", C_CP07, 2) // Lv1（ブロック義務なし・BP+なし）
        const dragon = putSpirit(s, "p1", VANILLA_RED, 1) // 地竜・BP1000
        // 相手のブロッカー2体（BP500なのでバトルには勝つが、被ブロック時点で回復する）
        regSpirit("ZTEST2069-WEAK1", "テスト弱1", "blue", 1, 500)
        const b1 = putSpirit(s, "p2", "ZTEST2069-WEAK1", 1)
        const b2 = putSpirit(s, "p2", "ZTEST2069-WEAK1", 1)
        // 1回目のアタック宣言 → フラッシュで【神技：2】発動 → 被ブロックで回復する
        assert(act(s, "p1", { type: "attack", instanceId: dragon.instanceId }) === null, "S10b: 1回目アタック")
        assert(dragon.isRested, "S10b: 1回目アタックで疲労")
        act(s, "p2", { type: "pass" })
        const res = act(s, "p1", { type: "activateAbility", instanceId: dan.instanceId, effectId: "BS47-CP07-e1" })
        assert(res === null, `S10b activate skill: ${res}`)
        assert(dan.cores === 0, "S10b: 2コア消費")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        declareBlock(s, "p2", b1.instanceId)
        assert(!dragon.isRested, "S10b: 1回目の被ブロックで回復した（G47-20）")
        // ブロック後フラッシュを通過してバトル終了
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })

        // 2回目のアタック＆被ブロック → ターン1回消費済みのため回復しない
        assert(act(s, "p1", { type: "attack", instanceId: dragon.instanceId }) === null, "S10b: 2回目アタック")
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "pass" })
        declareBlock(s, "p2", b2.instanceId)
        assert(dragon.isRested, "S10b: 2回目の被ブロックでは回復しない（G47-20 oncePerTurn）")
    }
}

// ============================================================
// シーン11: BS47-055 ペンタン皇帝 ～またすべてを失った～（e1・e2・e3、G47-12）
// ============================================================
function scene11_BS47_055(): void {
    // 11a: e1 疲労状態で召喚 ＋ e2 召喚時：自分1ドロー→そうしたとき相手1ドロー（対話で断る経路含む）
    {
        const s = setup("p1", "main")
        s.players.p1.hand = [C_055]
        s.players.p1.reserve = 4
        const p1DeckBefore = s.players.p1.deck.length
        const p2HandBefore = s.players.p2.hand.length
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "S11a: 召喚成功")
        const pen = s.players.p1.field.spirits.find((x) => x.cardId === C_055)
        assert(pen !== undefined && pen.isRested, "S11a: e1で疲労状態で召喚される")
        assert(p1DeckBefore - s.players.p1.deck.length === 1, "S11a: e2で自分1ドロー")
        assert(s.players.p2.hand.length - p2HandBefore === 1, "S11a: e2で相手も1ドロー")

        // 対話で自分がドローを断ったときは相手もドローしない
        const si = setup("p1", "main")
        si.interactiveTargets = true
        si.players.p1.hand = [C_055]
        si.players.p1.reserve = 4
        const p1DeckI = si.players.p1.deck.length
        const p2HandI = si.players.p2.hand.length
        assert(act(si, "p1", { type: "summon", handIndex: 0 }) === null, "S11a-decline: 召喚")
        assert(si.pendingChoice !== null && si.pendingChoice.pid === "p1", "S11a-decline: p1への発動確認")
        act(si, "p1", { type: "resolveChoice" })
        assert(si.players.p1.deck.length === p1DeckI, "S11a-decline: p1ドローなし")
        assert(si.players.p2.hand.length === p2HandI, "S11a-decline: 相手もドローしない")
    }
    // 11b: e3 G47-12 回復状態の間、お互いのメインステップに創界神ネクサスにコアを置けない
    // （配置時《神託》で3枚トラッシュには置くがコア0／召喚時《神託》不可／効果置き不可／【神技】支払いは可／疲労したら可／アタックステップは可）
    {
        const s = setup("p1", "main")
        const pen = putSpirit(s, "p1", C_055, 1) // 回復状態・Lv1
        assert(!pen.isRested, "S11b: 回復状態")
        // 配置時《神託》：3枚トラッシュに置かれるが、コアは0個
        s.players.p1.hand = [D_GW_POSEIDON]
        s.players.p1.deck = [D_GS_POSEIDON, D_GS_POSEIDON, D_GS_POSEIDON, VANILLA_RED]
        const trashBefore = s.players.p1.trashCards.length
        assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "S11b: 創界神配置")
        const pos = s.players.p1.field.grandwalkers[0]!
        assert(s.players.p1.trashCards.length - trashBefore === 3, "S11b: 配置時《神託》で3枚はトラッシュに置かれる")
        assert(pos.cores === 0, `S11b: 回復状態のペンタン皇帝がいるのでコアは置けない (got ${pos.cores})`)

        // 召喚時《神託》：対象スピリットを召喚してもコアは置けない（相手側でも同様）
        s.players.p1.hand = [D_GS_POSEIDON]
        s.players.p1.reserve = 5
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "S11b: 対象スピリット召喚")
        assert(pos.cores === 0, `S11b: 召喚時《神託》でもコアは置けない (got ${pos.cores})`)

        // 効果で創界神にコアを置くのも不可（canPayResolveShared も false）
        const placeAct = { type: "placeGrandwalkerCores" as const, pick: { side: "own" as const }, from: "void" as const, count: 1, share: "one" as const }
        assert(!canPayResolveShared(s, "p1", pen, placeAct, undefined, "spirit"), "S11b: canPayResolveShared も false")
        resolveAction(s, "p1", pen, placeAct)
        assert(pos.cores === 0, "S11b: 効果でも創界神にコアを置けない")

        // 【神技】の支払いは普通にできる（コアを「置く」のではないため）
        const horus = putGw(s, "p1", C_X07, 4)
        assert(canPayGrandwalkerSkill(s, "p1", horus, 4), "S11b: 【神技】の支払い可否は妨げられない")

        // アタックステップなら回復状態でも置ける
        s.phase = "attack"
        assert(canPayResolveShared(s, "p1", pen, placeAct, undefined, "spirit"), "S11b: アタックステップなら置ける")
        resolveAction(s, "p1", pen, placeAct)
        assert(pos.cores === 1, `S11b: アタックステップで効果置き成功 (got ${pos.cores})`)

        // メインステップに戻して疲労させれば、召喚時《神託》も効果置きもできる
        s.phase = "main"
        pen.isRested = true
        assert(canPayResolveShared(s, "p1", pen, placeAct, undefined, "spirit"), "S11b: 疲労中ならメインステップでも置ける")
        resolveAction(s, "p1", pen, placeAct)
        assert(pos.cores === 2, `S11b: 疲労中に効果置き成功 (got ${pos.cores})`)
    }
}

// ============================================================
// シーン12: BS47-058 中フィンクス（e1・e2・e3、G47-13）
// ============================================================
function scene12_BS47_058(): void {
    // 12a: e1 アタック時：手札の「想獣」召喚＋黄/神シンボルのみなら1ドロー（他色シンボルがあればドローしない）＋ e3 相手BP-3000
    {
        const s = setup("p1", "attack")
        const mid = putSpirit(s, "p1", C_058, 1)
        putGw(s, "p1", GW_ISIS, 1) // 神シンボル
        const foeSp = putSpirit(s, "p2", D_FOE_C4, 1) // BP4000 → 1000
        const foeUlt = putUlt(s, "p2", D_FOE_ULT, 1) // BP12000 → 9000
        assert(effectiveBp(s, "p2", foeSp) === 1000, `S12a: e3で相手スピリットBP-3000 (got ${effectiveBp(s, "p2", foeSp)})`)
        assert(effectiveBp(s, "p2", foeUlt) === 9000, `S12a: e3で相手アルティメットBP-3000 (got ${effectiveBp(s, "p2", foeUlt)})`)

        s.players.p1.hand = [D_SOUJU_SP]
        s.players.p1.reserve = 5
        const deckBefore = s.players.p1.deck.length
        assert(act(s, "p1", { type: "attack", instanceId: mid.instanceId }) === null, "S12a: アタック")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === D_SOUJU_SP), "S12a: e1で手札の想獣を召喚")
        assert(deckBefore - s.players.p1.deck.length === 1, "S12a: 黄/神シンボルのみなので1ドロー")

        // 赤シンボルがあるときは召喚してもドローしない
        const s2 = setup("p1", "attack")
        const mid2 = putSpirit(s2, "p1", C_058, 1)
        putSpirit(s2, "p1", VANILLA_RED, 1) // 赤シンボル
        s2.players.p1.hand = [D_SOUJU_SP]
        s2.players.p1.reserve = 5
        const deckBefore2 = s2.players.p1.deck.length
        assert(act(s2, "p1", { type: "attack", instanceId: mid2.instanceId }) === null, "S12a-red: アタック")
        assert(s2.players.p1.field.spirits.some((x) => x.cardId === D_SOUJU_SP), "S12a-red: 想獣召喚")
        assert(s2.players.p1.deck.length === deckBefore2, "S12a-red: 赤シンボルがあるのでドローなし")
    }
    // 12b: e2 G47-13 自分のターン、自分は中フィンクスのコアを0個にできない（相手の効果なら0個にできる・相手ターンなら自分も0個にできる）
    {
        const s = setup("p1", "main")
        const mid = putSpirit(s, "p1", C_058, 1)
        s.players.p1.reserve = 0
        // 自分のコア移動で0個にできない
        const moveErr = handleAction(s, "p1", { type: "moveCore", instanceId: mid.instanceId, direction: "remove" })
        assert(moveErr !== null, "S12b: 自分のターン、自分のコア移動で0個にできない")
        // 自分のコスト支払いに使えない
        assert(costPayPlan(s, "p1", 1) === null, "S12b: 自分のターン、コスト支払いで0個にできない")
        // 自分の効果でも0個にできない
        resolveAction(s, "p1", mid, { type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "one", count: 1 })
        assert(mid.cores === 1, `S12b: 自分の効果でも0個にならない (got ${mid.cores})`)

        // 自分のターンでも、相手の効果なら0個にできる（消滅）
        resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === mid.instanceId), "S12b: 相手の効果なら0個になって消滅する（Q7617）")

        // 相手のターンなら自分もコスト支払いで0個にできる
        const sOpp = setup("p2", "attack")
        putSpirit(sOpp, "p1", C_058, 1)
        sOpp.players.p1.reserve = 0
        assert(costPayPlan(sOpp, "p1", 1) !== null, "S12b: 相手のターンなら自分もコスト支払いで0個にできる")
    }
}

// ============================================================
// シーン13: コア下限・保護の6か所の抜け検証＋既存カードの非過剰ブロック検証
// ============================================================
function scene13_coreFloorEntryPoints(): void {
    const putSoulOn = (s: GameState, pid: PlayerId, inst: CardInstance): void => {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    const putSoulReserve = (s: GameState, pid: PlayerId): void => {
        for (const sp of [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses]) {
            delete sp.soulCoreOn
        }
        s.players[pid].soulCore = { zone: "reserve" }
        s.players[pid].reserve = Math.max(s.players[pid].reserve, 2)
    }

    // 13-1: placeCores (availableFromSource: from:"self" / "field")
    {
        const s = setup("p1", "main")
        const kf = putSpirit(s, "p1", SP_KOFINX, 1) // 子フィンクス（自ターン・自分による取り除き leaveAtLeast:1）
        assert(availableFromSource(s, "p1", "self", kf) === 0, `S13-1a: availableFromSource(self) が下限で0 (got ${availableFromSource(s, "p1", "self", kf)})`)
        const ga = putSpirit(s, "p1", SP_GAIASURA, 2) // ガイ・アスラ（coresProtected）
        assert(availableFromSource(s, "p1", "field", ga) === 0, `S13-1b: availableFromSource(field) が保護・下限で0 (got ${availableFromSource(s, "p1", "field", ga)})`)
    }
    // 13-2: placeCoresGather (from:["ownSpirits"], 対話時に取り元候補に出ないこと)
    {
        const s = setup("p1", "main")
        s.interactiveTargets = true
        putSpirit(s, "p1", SP_KOFINX, 1)
        putSpirit(s, "p1", D_FOE_C3, 2)
        const dst = putSpirit(s, "p1", VANILLA_RED, 1)
        resolveAction(s, "p1", dst, { type: "placeCores", from: ["ownSpirits"], to: "self", count: 1 })
        const opts = s.pendingChoice?.options ?? []
        assert(!opts.some((o) => o.includes("子フィンクス")), `S13-2: placeCoresGather の候補に子フィンクス(コア1)が出ない (opts=${opts.join(",")})`)
    }
    // 13-3: 【封印】(fuuinGate.ts) — スピリット上からは不可、リザーブからは可
    {
        const s = setup("p1", "attack")
        enableSoulCore(s)
        const kf = putSpirit(s, "p1", SP_KOFINX, 1)
        putSoulOn(s, "p1", kf)
        const lifeBefore = s.players.p1.life
        const moved = applyFuuin(s, "p1", kf, "テスト封印", () => {})
        assert(!moved && s.players.p1.life === lifeBefore && kf.cores === 1, `S13-3a: 子フィンクス(コア1)の上から【封印】不可 (moved=${moved}, cores=${kf.cores})`)

        // リザーブのソウルコアなら今までどおり【封印】できる
        const s2 = setup("p1", "attack")
        enableSoulCore(s2)
        const kf2 = putSpirit(s2, "p1", SP_KOFINX, 1)
        putSoulReserve(s2, "p1")
        const lifeBefore2 = s2.players.p1.life
        const movedRes = applyFuuin(s2, "p1", kf2, "テスト封印", () => {})
        assert(movedRes && s2.players.p1.life === lifeBefore2 + 1, "S13-3b: リザーブからなら【封印】できる")
    }
    // 13-4: 《煌臨》(shared/rules/kourin.ts) — スピリット上からは不可、リザーブからは可
    {
        const s = setup("p1", "attack")
        enableSoulCore(s)
        const kf = putSpirit(s, "p1", SP_KOFINX, 1)
        const atk = putSpirit(s, "p1", VANILLA_RED, 1)
        putSoulOn(s, "p1", kf)
        s.players.p1.hand = [D_KOURIN]
        assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "S13-4: アタック")
        act(s, "p2", { type: "pass" })
        const chkBlocked = kourinCheck(s, "p1", 0, atk.instanceId)
        assert(typeof chkBlocked === "string", `S13-4a: 子フィンクス(コア1)の上から《煌臨》不可 (got ${typeof chkBlocked})`)

        // リザーブのソウルコアなら今までどおり《煌臨》できる
        putSoulReserve(s, "p1")
        const chkOk = kourinCheck(s, "p1", 0, atk.instanceId)
        assert(typeof chkOk !== "string", `S13-4b: リザーブからなら《煌臨》できる (got ${chkOk})`)
    }
    // 13-5: moveSoulCore (soulCoreEffects.ts / payResolve.ts)
    {
        const s = setup("p1", "main")
        enableSoulCore(s)
        const kf = putSpirit(s, "p1", SP_KOFINX, 1)
        putSoulOn(s, "p1", kf)
        const actMove = { type: "moveSoulCore" as const, from: "field" as const, to: "trash" as const }
        assert(!canPayResolveShared(s, "p1", kf, actMove, undefined, "spirit"), "S13-5a: moveSoulCore の canPayResolveShared が false")
        resolveAction(s, "p1", kf, actMove)
        assert(s.players.p1.soulCore?.zone === "instance" && kf.cores === 1, "S13-5b: moveSoulCore で子フィンクス(コア1)から動かせない")
    }
    // 13-6: placeGrandwalkerCores (from:"self") ＆ openedBy (selfSoulCoreToTrash)
    {
        const s = setup("p1", "main")
        const kf = putSpirit(s, "p1", SP_KOFINX, 1)
        const gw = putGw(s, "p1", GW_ISIS, 0)
        const actPg = { type: "placeGrandwalkerCores" as const, pick: { side: "own" as const }, from: "self" as const, count: 1, share: "one" as const }
        assert(!canPayResolveShared(s, "p1", kf, actPg, undefined, "spirit"), "S13-6a: placeGrandwalkerCores from:self の canPayResolveShared が false")
        resolveAction(s, "p1", kf, actPg)
        assert(kf.cores === 1 && gw.cores === 0, `S13-6b: placeGrandwalkerCores from:self で0個にならない (kf=${kf.cores}, gw=${gw.cores})`)

        // openedBy (selfSoulCoreToTrash): 保護対象スピリット(コア1＝ソウルコアのみ)はコスト変更の支払い元にならない
        const s2 = setup("p1", "main")
        enableSoulCore(s2)
        s2.interactiveTargets = true
        const mod = putSpirit(s2, "p1", D_OPENED_MOD, 1)
        putSoulOn(s2, "p1", mod)
        s2.players.p1.deck = [VANILLA_RED, VANILLA_RED]
        resolveAction(s2, "p1", mod, {
            type: "sequence",
            actions: [
                { type: "revealOpen", count: 1, keyword: "friend" },
                { type: "moveCards", from: "revealed", dest: "summon", pay: "free", count: 1, summonedBy: "friend", pick: { cardType: "spirit", cost: { max: 2 } } },
            ],
        })
        assert(s2.pendingChoice?.prompt?.includes("コストを") !== true, `S13-6c: openedBy の selfSoulCoreToTrash が下限で止まる (prompt=${s2.pendingChoice?.prompt ?? "null"})`)
    }
    // 13-7: 既存カードの非過剰ブロック検証（exceptSoulCore: BS45-032、byOpponentOnly: BS47-004）
    {
        // BS45-032 七大英雄獣アガメムノン（Lv2: ソウルコア以外のコアを取り除けない）→ ソウルコアの【封印】・《煌臨》・moveSoulCore は止まらない！
        const s = setup("p1", "attack")
        enableSoulCore(s)
        const aga = putSpirit(s, "p1", SP_AGAMEMNON, 3) // Lv2
        const sp = putSpirit(s, "p1", VANILLA_RED, 1)
        putSoulOn(s, "p1", sp)
        s.players.p1.hand = [D_KOURIN]
        assert(act(s, "p1", { type: "attack", instanceId: aga.instanceId }) === null, "S13-7a: アタック")
        act(s, "p2", { type: "pass" })
        assert(typeof kourinCheck(s, "p1", 0, aga.instanceId) !== "string", "S13-7a: exceptSoulCore では《煌臨》が余分に止まらない")
        assert(canPayResolveShared(s, "p1", sp, { type: "moveSoulCore", from: "field", to: "trash" }, undefined, "spirit"), "S13-7a: exceptSoulCore では moveSoulCore が余分に止まらない")
        assert(applyFuuin(s, "p1", sp, "テスト封印", () => {}), "S13-7a: exceptSoulCore では【封印】が余分に止まらない")

        // BS47-004（byOpponentOnly:true, floor:4）→ 自分の【封印】・《煌臨》・moveSoulCore・placeCores は余分に止まらない！
        const s2 = setup("p1", "attack")
        enableSoulCore(s2)
        const oppOnly = putSpirit(s2, "p1", SP_OPP_FLOOR, 1)
        putSoulOn(s2, "p1", oppOnly)
        s2.players.p1.hand = [D_KOURIN]
        assert(act(s2, "p1", { type: "attack", instanceId: oppOnly.instanceId }) === null, "S13-7b: アタック")
        act(s2, "p2", { type: "pass" })
        assert(typeof kourinCheck(s2, "p1", 0, oppOnly.instanceId) !== "string", "S13-7b: byOpponentOnly では自分の《煌臨》が余分に止まらない")
        assert(canPayResolveShared(s2, "p1", oppOnly, { type: "moveSoulCore", from: "field", to: "trash" }, undefined, "spirit"), "S13-7b: byOpponentOnly では自分の moveSoulCore が余分に止まらない")
        assert(applyFuuin(s2, "p1", oppOnly, "テスト封印", () => {}), "S13-7b: byOpponentOnly では自分の【封印】が余分に止まらない")
    }
}

export function runPart2069(): void {
    registerDummies()
    scene1_BS47_017()
    scene2_BS47_022()
    scene3_BS47_099()
    scene4_BS47_100()
    scene5_BS47_102()
    scene6_BS47_X07()
    scene7_BS47_052()
    scene8_BS47_083()
    scene9_BS47_CP05()
    scene10_BS47_CP07()
    scene11_BS47_055()
    scene12_BS47_058()
    scene13_coreFloorEntryPoints()
    console.log("part2069: OK (BS47-u09 待ち6枚 + BS47-u11 6枚 全13シーン通過)")
}

if (process.argv[1]?.endsWith("part2069.ts")) runPart2069()
