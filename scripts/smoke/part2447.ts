// smoke パート2447：BS54 u06（BS54-018・020・021・028・041・047）と部品7つ（F54B-8〜F54B-14）
import {
    act,
    assert,
    createGame,
    endTurn,
    enableSoulCore,
    giveBp,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { addCount } from "../../server/src/logic/count"
import { effectiveCost, currentSummonCost } from "../../shared/cost"
import { effectiveBp } from "../../shared/rules/bp"
import { currentLevel } from "../../shared/rules/level"
import { validateSummon } from "../../server/src/logic/RuleValidator"

const BS54_018 = "BS54-018" // 天空の竜騎士スクライヴァー
const BS54_020 = "BS54-020" // 重竜騎士アダムス
const BS54_021 = "BS54-021" // ウィンゼル
const BS54_028 = "BS54-028" // 甲蛾上忍ルリチュウレンジ
const BS54_041 = "BS54-041" // アルカナパラディン・スペキュレート
const BS54_047 = "BS54-047" // 魔術竜ヤクルス

// テスト用カード
const T_PUR_SUMMONER = "T2447-PUR-SUMMONER" // 紫のスピリット（手札/トラッシュ無償召喚テスト用発生源）
const T_RED_SUMMONER = "T2447-RED-SUMMONER" // 赤のスピリット（紫でない効果発生源）
const T_PUR_NX_FRONT = "T2447-PUR-NX-FRONT" // 紫1色・転醒ネクサス（表）
const T_PUR_NX_BACK = "T2447-PUR-NX-BACK" // 紫1色・転醒ネクサス（裏）
const T_PUR_NX_NORMAL = "T2447-PUR-NX-NORMAL" // 紫1色・通常ネクサス（転醒でない）
const T_PUR_RED_NX_FRONT = "T2447-PUR-RED-NX-FRONT" // 紫赤2色・転醒ネクサス（紫1色でない）
const T_YLW_NX_FRONT = "T2447-YLW-NX-FRONT" // 黄1色・転醒ネクサス（紫でない）
const T_RYUKISHI = "T2447-RYUKISHI" // カード名に「竜騎士」を含む紫スピリット
const T_NON_RYUKISHI = "T2447-NON-RYUKISHI" // 「竜騎士」を含まない紫スピリット
const T_GRN_SP = "T2447-GRN-SP" // 緑1色スピリット（召喚時1ドロー持ち）
const T_GRN_RED_SP = "T2447-GRN-RED-SP" // 緑赤2色スピリット（緑のスピリットカード）
const T_RED_SP = "T2447-RED-SP" // 赤1色スピリット（緑でない）
const T_GRN_MAG = "T2447-GRN-MAG" // 緑マジック（スピリットでない）
const T_GRN_NX = "T2447-GRN-NX" // 緑ネクサス（スピリットでない）
const T_YLW_SP = "T2447-YLW-SP" // 黄1色スピリット
const T_YLW_RED_SP = "T2447-YLW-RED-SP" // 黄赤2色スピリット（黄1色でないが黄のスピリット）
const T_OPP_SP = "T2447-OPP-SP" // 相手スピリット（BP5000）
const T_OPP_ULT = "T2447-OPP-ULT" // 相手アルティメット（BP10000）
const T_MADAN_MAG = "T2447-MADAN-MAG" // 系統：「魔弾」マジック（コスト5・メイン1ドロー／フラッシュ相手ライフ-1）
const T_COST12_MAG = "T2447-COST12-MAG" // コスト12マジック（魔弾なし・フラッシュ2ドロー）
const T_OTHER_MAG = "T2447-OTHER-MAG" // 魔弾なし・コスト4マジック（対象外）
const T_MADAN_SP = "T2447-MADAN-SP" // 系統：「魔弾」スピリット（マジックでない→対象外）
const T_BS55_011_LIKE = "T2447-BS55-011-LIKE" // F54B-10拡張確認用（自分のメインステップに紫の創界石があれば軽減1つ満たす）
const T_PUR_GRANDSTONE = "T2447-PUR-GRANDSTONE" // 紫の創界石ネクサス

const TEMP_CARDS: CardData[] = [
    {
        cardId: T_PUR_SUMMONER,
        name: "テスト紫召喚源",
        type: "spirit",
        colors: ["purple"],
        cost: 2,
        reduction: [],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_RED_SUMMONER,
        name: "テスト赤召喚源",
        type: "spirit",
        colors: ["red"],
        cost: 2,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PUR_NX_FRONT,
        name: "テスト紫転醒ネクサス表",
        type: "nexus",
        nexusKind: "normal",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        face: "front",
        backFace: T_PUR_NX_BACK,
        rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "ownBurstActivated" }], cores: { type: "none" }, pay: null }],
        effect: "",
        effects: [],
    },
    {
        cardId: T_PUR_NX_BACK,
        name: "テスト紫転醒ネクサス裏",
        type: "nexus",
        nexusKind: "normal",
        colors: ["purple"],
        cost: 5,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        face: "back",
        frontFace: T_PUR_NX_FRONT,
        countOnFlip: 1,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PUR_NX_NORMAL,
        name: "テスト紫通常ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PUR_RED_NX_FRONT,
        name: "テスト紫赤転醒ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["purple", "red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        face: "front",
        backFace: T_PUR_NX_BACK,
        rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "ownBurstActivated" }], cores: { type: "none" }, pay: null }],
        effect: "",
        effects: [],
    },
    {
        cardId: T_YLW_NX_FRONT,
        name: "テスト黄転醒ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        face: "front",
        backFace: T_PUR_NX_BACK,
        rebirth: [{ name: "転醒", levels: [1], countMax: 3, when: [{ on: "ownBurstActivated" }], cores: { type: "none" }, pay: null }],
        effect: "",
        effects: [],
    },
    {
        cardId: T_RYUKISHI,
        name: "テスト竜騎士スピリット",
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
        cardId: T_NON_RYUKISHI,
        name: "テスト通常紫スピリット",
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
        cardId: T_GRN_SP,
        name: "テスト緑スピリット",
        type: "spirit",
        colors: ["green"],
        cost: 4,
        reduction: [],
        family: ["剣獣"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_GRN_SP}-e1`,
                kind: "triggered",
                trigger: "onSummon",
                levels: [1],
                optional: false,
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_GRN_RED_SP,
        name: "テスト緑赤スピリット",
        type: "spirit",
        colors: ["green", "red"],
        cost: 4,
        reduction: [],
        family: ["剣獣"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_RED_SP,
        name: "テスト赤スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_GRN_MAG,
        name: "テスト緑マジック",
        type: "magic",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_GRN_NX,
        name: "テスト緑ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_YLW_SP,
        name: "テスト黄1色スピリット",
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
        cardId: T_YLW_RED_SP,
        name: "テスト黄赤スピリット",
        type: "spirit",
        colors: ["yellow", "red"],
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
        cardId: T_OPP_SP,
        name: "テスト相手スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_OPP_ULT,
        name: "テスト相手アルティメット",
        type: "ultimate",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["ultimate"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_MADAN_MAG,
        name: "テスト魔弾マジック",
        type: "magic",
        colors: ["yellow"],
        cost: 5,
        reduction: ["yellow", "yellow"],
        family: ["魔弾"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_MADAN_MAG}-m`,
                kind: "magic",
                timing: "main",
                action: { type: "draw", count: 1 },
            },
            {
                id: `${T_MADAN_MAG}-f`,
                kind: "magic",
                timing: "flash",
                action: { type: "lifeCrush", count: 1, dest: "reserve" },
            },
        ],
    },
    {
        cardId: T_COST12_MAG,
        name: "テストコスト12マジック",
        type: "magic",
        colors: ["yellow"],
        cost: 12,
        reduction: ["yellow", "yellow", "yellow"],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_COST12_MAG}-f`,
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 2 },
            },
        ],
    },
    {
        cardId: T_OTHER_MAG,
        name: "テスト対象外マジック",
        type: "magic",
        colors: ["yellow"],
        cost: 4,
        reduction: ["yellow"],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_OTHER_MAG}-f`,
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_MADAN_SP,
        name: "テスト魔弾スピリット",
        type: "spirit",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: ["魔弾"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PUR_GRANDSTONE,
        name: "テスト紫ネクサス",
        type: "nexus",
        nexusKind: "normal",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["創界石"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BS55_011_LIKE,
        name: "テストBS55-011相当",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: ["purple", "purple"],
        family: ["魔影"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_BS55_011_LIKE}-e1`,
                kind: "reductionFill",
                scope: "self",
                levels: null,
                from: "hand",
                via: "any",
                phaseTurn: { phase: "main", turn: "own" },
                condition: { count: "ownNexuses", atLeast: 1 },
                count: 1,
            },
        ],
    },
]

for (const c of TEMP_CARDS) CARD_DB.set(c.cardId, c)

function setupGame(phase: "main" | "attack" = "main"): GameState {
    const s = createGame(
        "bs54u06",
        { p1: "P1", p2: "P2" },
        {
            p1: { [T_YLW_SP]: 40 },
            p2: { [T_OPP_SP]: 40 },
        },
    )
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = phase
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    return s
}

function allField(s: GameState, pid: PlayerId) {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers]
}

function startAttack(s: GameState, pid: PlayerId, attackerId: string): void {
    s.phase = "attack"
    s.turnPlayer = pid
    act(s, pid, { type: "attack", instanceId: attackerId })
}

try {
    // =========================================================================
    // 1. BS54-018 天空の竜騎士スクライヴァー（F54B-8・Q8496）
    // =========================================================================
    console.log("=== 1. BS54-018 天空の竜騎士スクライヴァー ===")
    {
        // 1a. 自分のアタックステップ、自分の紫の効果で手札から召喚 → 相手ライフ-1（リザーブへ）
        const s = setupGame("attack")
        const src = putOnField(s, "p1", T_PUR_SUMMONER, 1)
        s.players.p1.hand = [BS54_018]
        const lifeBefore = s.players.p2.life
        const resBefore = s.players.p2.reserve
        resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        assert(s.players.p2.life === lifeBefore - 1, "018-1a: 自分のアタックステップに紫の効果で手札から召喚→相手ライフ-1")
        assert(s.players.p2.reserve === resBefore + 1, "018-1a: 減ったライフコアはリザーブへ")
    }
    {
        // 1b. トラッシュから自分の紫の効果で召喚 → 相手ライフ-1
        const s = setupGame("attack")
        const src = putOnField(s, "p1", T_PUR_SUMMONER, 1)
        s.players.p1.trashCards = [BS54_018]
        const lifeBefore = s.players.p2.life
        resolveAction(s, "p1", src, { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        assert(s.players.p2.life === lifeBefore - 1, "018-1b: トラッシュから自分の紫の効果で召喚→相手ライフ-1")
    }
    {
        // 1c. 「召喚時効果は発揮されない」（skipOnSummon）でも、e1 は『召喚時』でないため発揮し、e2a は発揮しない
        const s = setupGame("attack")
        const src = putOnField(s, "p1", T_PUR_SUMMONER, 1)
        const oppRested = putOnField(s, "p2", T_OPP_SP, 1)
        oppRested.isRested = true
        s.players.p1.hand = [BS54_018]
        const lifeBefore = s.players.p2.life
        const deckBefore = s.players.p1.deck.length
        resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" }, skipOnSummon: true })
        assert(s.players.p2.life === lifeBefore - 1, "018-1c: skipOnSummon でも e1 は発揮して相手ライフ-1")
        assert(s.players.p1.deck.length === deckBefore, "018-1c: skipOnSummon なので e2a（召喚時ドロー）は発揮しない")
        assert(allField(s, "p2").some((i) => i.instanceId === oppRested.instanceId), "018-1c: skipOnSummon なので e2a（召喚時破壊）は発揮しない")
    }
    {
        // 1d. 動かない：自分のメインステップでは発揮しない
        const s = setupGame("main")
        const src = putOnField(s, "p1", T_PUR_SUMMONER, 1)
        s.players.p1.hand = [BS54_018]
        resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        assert(s.players.p2.life === 5, "018-1d: メインステップは e1 発揮しない")
    }
    {
        // 1e. 動かない：相手のアタックステップでは発揮しない
        const s = setupGame("attack")
        s.turnPlayer = "p2"
        const src = putOnField(s, "p1", T_PUR_SUMMONER, 1)
        s.players.p1.hand = [BS54_018]
        resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        assert(s.players.p2.life === 5, "018-1e: 相手のアタックステップは e1 発揮しない")
    }
    {
        // 1f. 動かない：自分の赤（紫でない）の効果では発揮しない
        const s = setupGame("attack")
        const src = putOnField(s, "p1", T_RED_SUMMONER, 1)
        s.players.p1.hand = [BS54_018]
        resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        assert(s.players.p2.life === 5, "018-1f: 赤の効果による召喚では e1 発揮しない")
    }
    {
        // 1g. 動かない：通常の召喚（効果でない召喚）では発揮しない
        const s = setupGame("main")
        s.players.p1.hand = [BS54_018]
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p2.life === 5, "018-1g: 通常召喚では e1 発揮しない")
    }
    {
        // 1h. 同名���ーン1回（Q8496）：同ターン2体目は発揮せず、次ターンには再び発揮する
        const s = setupGame("attack")
        const src = putOnField(s, "p1", T_PUR_SUMMONER, 1)
        s.players.p1.hand = [BS54_018, BS54_018]
        resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        assert(s.players.p2.life === 4, "018-1h: 1体目で相手ライフ5→4")
        resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        assert(s.players.p2.life === 4, "018-1h: 同ターン2体目は同名ターン1回で発揮しない（ライフ4のまま）")
        endTurn(s)
        endTurn(s)
        s.phase = "attack"
        s.players.p1.hand = [BS54_018]
        resolveAction(s, "p1", src, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
        assert(s.players.p2.life === 3, "018-1h: 次の自分ターンには再び発揮（ライフ4→3）")
    }
    {
        // 1i. e2a（召喚時ドロー＋疲労相手破壊）と回復相手は対象外
        const s = setupGame("main")
        const oppRefreshed = putOnField(s, "p2", T_OPP_SP, 1)
        const oppRested = putOnField(s, "p2", T_OPP_ULT, 1)
        oppRested.isRested = true
        s.players.p1.hand = [BS54_018]
        const deckBefore = s.players.p1.deck.length
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.deck.length === deckBefore - 1, "018-1i: e2a 召喚時1ドロー")
        assert(!allField(s, "p2").some((i) => i.instanceId === oppRested.instanceId), "018-1i: e2a 疲労状態の相手アルティメットを破壊")
        assert(allField(s, "p2").some((i) => i.instanceId === oppRefreshed.instanceId), "018-1i: 回復状態の相手スピリットは破壊しない")
    }
    {
        // 1j. e2b（アタック時ドロー＋疲労破壊）＋ e3（Lv2アタック時コア1個トラッシュ）／Lv1ではe3不発
        const s1 = setupGame("attack")
        const sc1 = putOnField(s1, "p1", BS54_018, 1) // Lv1
        const opp1 = putOnField(s1, "p2", T_OPP_SP, 3)
        const trashBefore1 = s1.players.p2.trashCores
        const deckBefore1 = s1.players.p1.deck.length
        startAttack(s1, "p1", sc1.instanceId)
        assert(s1.players.p1.deck.length === deckBefore1 - 1, "018-1j: Lv1でも e2b アタック時1ドロー")
        assert(opp1.cores === 3 && s1.players.p2.trashCores === trashBefore1, "018-1j: Lv1では e3 発揮しない")

        const s2 = setupGame("attack")
        const sc2 = putOnField(s2, "p1", BS54_018, 3) // Lv2
        const opp2 = putOnField(s2, "p2", T_OPP_ULT, 3)
        const oppRested = putOnField(s2, "p2", T_OPP_SP, 1)
        oppRested.isRested = true
        const trashBefore2 = s2.players.p2.trashCores
        startAttack(s2, "p1", sc2.instanceId)
        assert(!allField(s2, "p2").some((i) => i.instanceId === oppRested.instanceId), "018-1j: e2b アタック時疲労破壊")
        assert(opp2.cores === 2 && s2.players.p2.trashCores === trashBefore2 + 1, "018-1j: Lv2で e3 相手アルティメットのコア1個をトラッシュへ")
    }

    // =========================================================================
    // 2. BS54-020 重竜騎士アダムス（F54B-9）
    // =========================================================================
    console.log("=== 2. BS54-020 重竜騎士アダムス ===")
    {
        const adams = CARD_DB.get(BS54_020)!
        // 2a. 紫1色転醒ネクサス1〜4つ（最大-3）・裏面も数える・通常/多色/他色は数えない
        const s = setupGame("main")
        assert(currentSummonCost(s, "p1", adams, "hand") === 8, "020-2a: 0つでコスト8")
        // 対象外を並べても下がらない
        putOnField(s, "p1", T_PUR_NX_NORMAL, 0)
        putOnField(s, "p1", T_PUR_RED_NX_FRONT, 0)
        putOnField(s, "p1", T_YLW_NX_FRONT, 0)
        assert(currentSummonCost(s, "p1", adams, "hand") === 8, "020-2a: 通常ネクサス/紫赤2色/黄転醒は数えずコスト8のまま")
        // 紫1色転醒ネクサス表1つ
        putOnField(s, "p1", T_PUR_NX_FRONT, 0)
        assert(currentSummonCost(s, "p1", adams, "hand") === 7, "020-2a: 紫1色転醒ネクサス表1つでコスト7")
        // 紫1色転醒ネクサス裏（face:"back"）を足して2つ
        putOnField(s, "p1", T_PUR_NX_BACK, 0)
        assert(currentSummonCost(s, "p1", adams, "hand") === 6, "020-2a: 紫1色転醒ネクサス裏も数えて2つでコスト6")
        // 3つ目・4つ目（最大-3）
        putOnField(s, "p1", T_PUR_NX_FRONT, 0)
        assert(currentSummonCost(s, "p1", adams, "hand") === 5, "020-2a: 3つでコスト5")
        putOnField(s, "p1", T_PUR_NX_FRONT, 0)
        assert(currentSummonCost(s, "p1", adams, "hand") === 5, "020-2a: 4つでも最大-3でコスト5のまま")
        // トラッシュからは下がらない
        assert(currentSummonCost(s, "p1", adams, "trash") === 8, "020-2a: 手札でない（トラッシュ）ならコスト8のまま")
        // 軽減シンボル（紫4軽減）との合算：コスト8 - 3 = 5、紫シンボル6つ（対象外2＋紫転醒4）で4軽減 → 支払い1
        assert(effectiveCost(s, "p1", adams) === 1, "020-2a: コスト-3後に紫軽減4で支払い1")
    }
    {
        // 2b. e2（召喚時2ドロー＋相手フィールドのコア3個をリザーブへ）
        const s = setupGame("main")
        const oppSp = putOnField(s, "p2", T_OPP_SP, 2)
        const oppNx = putOnField(s, "p2", T_PUR_NX_NORMAL, 2)
        s.players.p1.hand = [BS54_020]
        const deckBefore = s.players.p1.deck.length
        const oppResBefore = s.players.p2.reserve
        act(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p1.deck.length === deckBefore - 2, "020-2b: e2 召喚時2ドロー")
        const totalOppFieldCores = (allField(s, "p2").find((i) => i.instanceId === oppSp.instanceId)?.cores ?? 0) + (allField(s, "p2").find((i) => i.instanceId === oppNx.instanceId)?.cores ?? 0)
        assert(totalOppFieldCores === 1 && s.players.p2.reserve === oppResBefore + 3, "020-2b: e2 相手フィールドのコア3個をリザーブへ")
    }
    {
        // 2c. e3（Lv2・Lv3「竜騎士」1体につきBP+5000）
        const s = setupGame("main")
        const adams = putOnField(s, "p1", BS54_020, 1) // Lv1 (BP8000)
        putOnField(s, "p1", T_RYUKISHI, 1)
        putOnField(s, "p1", T_NON_RYUKISHI, 1)
        assert(effectiveBp(s, "p1", adams) === 8000, "020-2c: Lv1では e3 不発（BP8000）")
        adams.cores = 3 // Lv2 (素BP12000)
        // 自身（重竜騎士アダムス）＋ T_RYUKISHI = 2体 → +10000 = 22000
        assert(effectiveBp(s, "p1", adams) === 22000, "020-2c: Lv2で「竜騎士」2体（自身含む）→ BP12000+10000=22000")
    }

    // =========================================================================
    // 3. BS54-021 ウィンゼル（F54B-10・Q8499＋BS55-011拡張性）
    // =========================================================================
    console.log("=== 3. BS54-021 ウィンゼル ===")
    {
        const winzel = CARD_DB.get(BS54_021)!
        // 3a. カウント0で【神速】→ 軽減満たさずコスト2（リザーブ2個では召喚不可、3個で可）
        const s = setupGame("attack")
        const att = putOnField(s, "p1", T_OPP_SP, 1) // 赤シンボルのみ（緑0）
        s.players.p1.hand = [BS54_021]
        s.players.p1.reserve = 2
        startAttack(s, "p1", att.instanceId)
        act(s, "p2", { type: "pass" }) // p1 にフラッシュ優先権を渡す
        const sokuCost = (st: GameState, viaSoku: boolean) =>
            effectiveCost(st, "p1", winzel, false, [], false, true, false, undefined, undefined, undefined, false, 0, undefined, undefined, 0, viaSoku)
        assert(sokuCost(s, true) === 2, "021-3a: カウント0の【神速】は軽減されずコスト2")
        assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) !== null, "021-3a: カウント0・リザーブ2個では【神速】召喚不可")
        // カウント1以上にする → 軽減シンボル1つを満たしコスト1（リザーブ2個＝支払1＋維持1で召喚成功）
        addCount(s, "p1", 1)
        assert(sokuCost(s, true) === 1, "021-3a: カウント1以上の【神速】は軽減1つ満たしコスト1")
        assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "021-3a: カウント1以上・リザーブ2個で【神速】召喚成功")
        assert(allField(s, "p1").some((i) => i.cardId === BS54_021), "021-3a: 【神速】で実際にフィールドへ出た")
        assert(s.players.p1.reserve === 0, "021-3a: リザーブ2個から支払1＋維持1＝残り0")
    }
    {
        // 3b. 動かない（Q8499）：カウント1以上でもメインステップの通常召喚では軽減を満たさない
        const s = setupGame("main")
        addCount(s, "p1", 2)
        const winzel = CARD_DB.get(BS54_021)!
        s.players.p1.hand = [BS54_021]
        s.players.p1.reserve = 2
        assert(effectiveCost(s, "p1", winzel) === 2, "021-3b: 通常召喚ではカウント1以上でもコスト2（Q8499）")
        assert(act(s, "p1", { type: "summon", handIndex: 0 }) !== null, "021-3b: 通常召喚・リザーブ2個では召喚不可")
    }
    {
        // 3c. F54B-10 拡張性（BS55-011相当）：自分のメインステップ＋紫の創界石あり → 通常召喚でも軽減1つ満たす／他ステップや相手ターンは満たさない
        const s = setupGame("main")
        const card55 = CARD_DB.get(T_BS55_011_LIKE)!
        assert(effectiveCost(s, "p1", card55) === 3, "021-3c: 創界石なし→コスト3")
        putOnField(s, "p1", T_PUR_GRANDSTONE, 0) // 紫シンボル1つ＋創界石あり→盤面軽減1＋充足1＝計2軽減→コスト1
        assert(effectiveCost(s, "p1", card55) === 1, "021-3c: 自分メインステップ＋紫創界石あり→盤面1＋充足1でコスト1")
        s.phase = "attack"
        assert(effectiveCost(s, "p1", card55) === 2, "021-3c: アタックステップでは充足せず盤面1のみでコスト2")
        s.phase = "main"
        s.turnPlayer = "p2"
        assert(effectiveCost(s, "p1", card55) === 2, "021-3c: 相手メインステップでは充足せずコスト2")
    }

    // =========================================================================
    // 4. BS54-028 甲蛾上忍ルリチュウレンジ（F54B-11・Q8504・Q8505）
    // =========================================================================
    console.log("=== 4. BS54-028 甲蛾上忍ルリチュウレンジ ===")
    const putBunshin = (s: GameState, pid: PlayerId, originalCardId: string, cores = 1) => {
        const b = putOnField(s, pid, "BS22-T001", cores)
        b.bunshinOf = originalCardId
        return b
    }
    {
        // 4a. e1a（召喚時【分身：1】）
        const s = setupGame("main")
        s.players.p1.hand = [BS54_028]
        s.players.p1.deck = [T_GRN_SP, T_YLW_SP]
        act(s, "p1", { type: "summon", handIndex: 0 })
        const bunshins = allField(s, "p1").filter((i) => i.bunshinOf !== undefined)
        assert(bunshins.length === 1, "028-4a: 召喚時【分身：1】で分身スピリット1体が出た")
        assert(bunshins[0]!.bunshinOf === T_GRN_SP, "028-4a: デッキ上のカードが裏向き分身になった")
    }
    {
        // 4b. e1b（Lv1アタック時【分身：1】）＋ Lv1では e2 不発
        const s = setupGame("attack")
        const ruri = putOnField(s, "p1", BS54_028, 1) // Lv1
        s.players.p1.deck = [T_GRN_SP, T_YLW_SP]
        startAttack(s, "p1", ruri.instanceId)
        const bunshins = allField(s, "p1").filter((i) => i.bunshinOf !== undefined)
        assert(bunshins.length === 1, "028-4b: Lv1アタック時【分身：1】で分身1体作成、Lv1なので e2 は不発（分身のまま残る）")
    }
    {
        // 4c. e2（Lv2アタック時・分身表→緑のスピリットカードなら無償召喚・召喚時効果発揮：Q8505）
        const s = setupGame("attack")
        const ruri = putOnField(s, "p1", BS54_028, 3) // Lv2
        putBunshin(s, "p1", T_GRN_SP, 2)
        s.players.p1.deck = [T_RED_SP, T_YLW_SP, T_YLW_SP]
        const deckBefore = s.players.p1.deck.length
        // e2 を直接解決して緑スピリット召喚を検証（e1bで増えた分身と混ざらないように）
        const resBefore = s.players.p1.reserve
        resolveAction(s, "p1", ruri, { type: "flipBunshin", pick: { cardType: "spirit", color: "green" } })
        const summoned = allField(s, "p1").find((i) => i.cardId === T_GRN_SP && i.bunshinOf === undefined)
        assert(summoned !== undefined, "028-4c: 緑のスピリットカードはコストを支払わず召喚された")
        assert(summoned!.cores === 1 && s.players.p1.reserve === resBefore + 1, "028-4c: 分身のコア2個がリザーブへ戻り、1個を置いて召喚された")
        assert(s.players.p1.deck.length === deckBefore - 1, "028-4c: 召喚時効果（1ドロー）も発揮した（Q8505）")
    }
    {
        // 4d. e2（緑赤2色スピリットも「緑のスピリットカード」なので召喚される）
        const s = setupGame("attack")
        const ruri = putOnField(s, "p1", BS54_028, 3)
        putBunshin(s, "p1", T_GRN_RED_SP, 1)
        resolveAction(s, "p1", ruri, { type: "flipBunshin", pick: { cardType: "spirit", color: "green" } })
        assert(allField(s, "p1").some((i) => i.cardId === T_GRN_RED_SP && i.bunshinOf === undefined), "028-4d: 緑赤2色スピリットも緑のスピリットカードなので召喚される")
    }
    {
        // 4e. e2 動かない：赤スピリット・緑マジック・緑ネクサスは召喚せず破棄される
        for (const [label, cid] of [
            ["赤スピリット", T_RED_SP],
            ["緑マジック", T_GRN_MAG],
            ["緑ネクサス", T_GRN_NX],
        ] as const) {
            const s = setupGame("attack")
            const ruri = putOnField(s, "p1", BS54_028, 3)
            putBunshin(s, "p1", cid, 2)
            const resBefore = s.players.p1.reserve
            resolveAction(s, "p1", ruri, { type: "flipBunshin", pick: { cardType: "spirit", color: "green" } })
            assert(!allField(s, "p1").some((i) => i.cardId === cid), `028-4e: ${label}は召喚されない`)
            assert(s.players.p1.trashCards.includes(cid), `028-4e: ${label}はトラッシュに破棄された`)
            assert(s.players.p1.reserve === resBefore + 2, `028-4e: ${label}の分身コアはリザーブへ戻った`)
        }
    }
    {
        // 4f. Lv2実戦アタック（e1b + e2 の両方発火確認）
        const s = setupGame("attack")
        const ruri = putOnField(s, "p1", BS54_028, 3)
        s.players.p1.deck = [T_GRN_SP, T_YLW_SP, T_YLW_SP]
        startAttack(s, "p1", ruri.instanceId)
        assert(allField(s, "p1").some((i) => i.cardId === T_GRN_SP && i.bunshinOf === undefined), "028-4f: Lv2アタックで e1b 分身作成→e2 表にして緑スピリット召喚")
    }

    // =========================================================================
    // 5. BS54-041 アルカナパラディン・スペキュレート（F54B-12・F54B-13・Q8519・Q8520）
    // =========================================================================
    console.log("=== 5. BS54-041 アルカナパラディン・スペキュレート ===")
    {
        // 5a. e1（他の自分の黄1色スピリット2体につきLv+1・切り捨て・自身/多色/相手は数えない）
        const s = setupGame("main")
        const spec = putOnField(s, "p1", BS54_041, 1) // コア1個（素Lv1）
        assert(currentLevel(spec).level === 1, "041-5a: 他0体→Lv1")
        // 相手黄1色2体・自分黄赤2色2体を追加しても上がらない
        putOnField(s, "p2", T_YLW_SP, 1)
        putOnField(s, "p2", T_YLW_SP, 1)
        putOnField(s, "p1", T_YLW_RED_SP, 1)
        putOnField(s, "p1", T_YLW_RED_SP, 1)
        assert(currentLevel(spec).level === 1, "041-5a: 相手黄1色や自分黄赤2色は数えずLv1のまま")
        // 他の自分黄1色1体（自身と合わせて計2体だが自身は除く）→ 1/2=0 → Lv1
        putOnField(s, "p1", T_YLW_SP, 1)
        assert(currentLevel(spec).level === 1, "041-5a: 他の自分黄1色1体→切り捨てでLv1のまま")
        // 2体目 → 2/2=1 → Lv2
        putOnField(s, "p1", T_YLW_SP, 1)
        assert(currentLevel(spec).level === 2, "041-5a: 他の自分黄1色2体→Lv2")
        // 3体目 → 3/2=1 → Lv2
        putOnField(s, "p1", T_YLW_SP, 1)
        assert(currentLevel(spec).level === 2, "041-5a: 他の自分黄1色3体→切り捨てでLv2のまま")
        // 4体目 → 4/2=2 → Lv3
        putOnField(s, "p1", T_YLW_SP, 1)
        assert(currentLevel(spec).level === 3, "041-5a: 他の自分黄1色4体→コア1個でLv3扱い")
    }
    {
        // 5b. e2（Lv2・Lv3アタック時：自分の黄スピリット数だけBP-1000同時発揮：Q8519）＋ Lv1不発
        const s1 = setupGame("attack")
        const spec1 = putOnField(s1, "p1", BS54_041, 1) // Lv1
        const opp1 = putOnField(s1, "p2", T_OPP_SP, 1) // BP5000
        startAttack(s1, "p1", spec1.instanceId)
        assert(effectiveBp(s1, "p2", opp1) === 5000, "041-5b: Lv1アタックでは e2 不発")

        const s2 = setupGame("attack")
        const spec2 = putOnField(s2, "p1", BS54_041, 3) // Lv2
        putOnField(s2, "p1", T_YLW_SP, 1)
        putOnField(s2, "p1", T_YLW_RED_SP, 1) // 黄赤2色も「黄のスピリット」なので数える→計3体
        const opp2 = putOnField(s2, "p2", T_OPP_ULT, 1) // BP10000
        startAttack(s2, "p1", spec2.instanceId)
        assert(effectiveBp(s2, "p2", opp2) === 7000, "041-5b: Lv2アタックで黄スピリット3体分 BP-1000×3 = -3000（BP7000）")
        assert(allField(s2, "p2").some((i) => i.instanceId === opp2.instanceId), "041-5b: Lv2なので e3 破壊は不発")
    }
    {
        // 5c. e3（Lv3アタック時：「BP-効果」を受けている相手スピリット/アルティメットすべてを破壊・Q8520）
        const s = setupGame("attack")
        const spec = putOnField(s, "p1", BS54_041, 6) // Lv3
        const oppBpMinus = putOnField(s, "p2", T_OPP_SP, 1) // BP5000
        const oppPlusAndMinus = putOnField(s, "p2", T_OPP_ULT, 1) // BP10000
        const oppClean = putOnField(s, "p2", T_OPP_SP, 1) // BP5000（BP-なし）
        giveBp(s, oppBpMinus, -1000)
        // Q8520：BP+5000 と BP-1000 の両方を受けていて実効BP（14000）が元（10000）より高くても「BP-効果を受けている」ので破壊対象
        giveBp(s, oppPlusAndMinus, 5000)
        giveBp(s, oppPlusAndMinus, -1000)
        assert(effectiveBp(s, "p2", oppPlusAndMinus) === 14000, "041-5c: 前提確認 BP+5000 と BP-1000 で実効BP14000")
        // e3 単体解決で厳密に検証（e2がoppCleanに当たるのを避ける）
        resolveAction(s, "p1", spec, { type: "destroy", all: true, filter: { kinds: ["spirit", "ultimate"], hasBpMinus: true } })
        assert(!allField(s, "p2").some((i) => i.instanceId === oppBpMinus.instanceId), "041-5c: BP-を受けている相手スピリットを破壊")
        assert(!allField(s, "p2").some((i) => i.instanceId === oppPlusAndMinus.instanceId), "041-5c: Q8520 BP+とBP-の両方を受けて実効BPが元より高いアルティメットも破壊")
        assert(allField(s, "p2").some((i) => i.instanceId === oppClean.instanceId), "041-5c: BP-を受けていない相手スピリットは破壊しない")
    }
    {
        // 5d. Lv3実戦アタック（e1でLv3扱い＋e2→e3の連鎖）
        const s = setupGame("attack")
        const spec = putOnField(s, "p1", BS54_041, 1) // コア1個
        for (let i = 0; i < 4; i++) putOnField(s, "p1", T_YLW_SP, 1) // 他黄1色4体→Lv3
        const opp = putOnField(s, "p2", T_OPP_ULT, 1) // BP10000
        startAttack(s, "p1", spec.instanceId)
        assert(!allField(s, "p2").some((i) => i.instanceId === opp.instanceId), "041-5d: e1でLv3→e2でBP-付与→e3で破壊まで一連で通る")
    }

    // =========================================================================
    // 6. BS54-047 魔術竜ヤクルス（F54B-14・Q8525）
    // =========================================================================
    console.log("=== 6. BS54-047 魔術竜ヤクルス ===")
    {
        // 6a. e1（召喚時：トラッシュの「魔弾」マジック2枚を手札に戻す／非魔弾マジック・魔弾スピリットは対象外）
        const s = setupGame("main")
        s.players.p1.hand = [BS54_047]
        s.players.p1.trashCards = [T_MADAN_MAG, T_MADAN_MAG, T_OTHER_MAG, T_MADAN_SP]
        act(s, "p1", { type: "summon", handIndex: 0 })
        const returnedMadan = s.players.p1.hand.filter((id) => id === T_MADAN_MAG)
        assert(returnedMadan.length === 2, "047-6a: トラッシュの「魔弾」マジック2枚が手札に戻った")
        assert(s.players.p1.trashCards.includes(T_OTHER_MAG), "047-6a: 魔弾でないマジックはトラッシュに残る")
        assert(s.players.p1.trashCards.includes(T_MADAN_SP), "047-6a: 魔弾スピリットはマジックでないのでトラッシュに残る")
    }
    {
        // 6b. e2 モード1（自身のソウルコア以外のコア1個をライフへ）／ソウルコアのみなら置けない
        const s = setupGame("attack")
        enableSoulCore(s)
        const yak = putOnField(s, "p1", BS54_047, 3) // Lv2
        s.players.p1.soulCore = { zone: "instance", instanceId: yak.instanceId }
        const lifeBefore = s.players.p1.life
        resolveAction(s, "p1", yak, { type: "placeCores", from: "self", to: "life", count: 1, excludeSoulCore: true })
        assert(s.players.p1.life === lifeBefore + 1 && yak.cores === 2, "047-6b: ソウルコア以外のコア1個をライフへ置いた")
        assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === yak.instanceId, "047-6b: ソウルコアは本体に残った")

        // 本体コアがソウルコア1個だけなら置けない
        yak.cores = 1
        const lifeBefore2 = s.players.p1.life
        resolveAction(s, "p1", yak, { type: "placeCores", from: "self", to: "life", count: 1, excludeSoulCore: true })
        assert(s.players.p1.life === lifeBefore2 && yak.cores === 1, "047-6b: ソウルコアしかなければライフに置けない")
    }
    {
        // 6c. e2 モード2（手札の「魔弾」マジックのフラッシュ効果を固定3コスト支払って使用：Q8525）
        const s = setupGame("attack")
        const yak = putOnField(s, "p1", BS54_047, 3) // Lv2（黄シンボル1つあるが固定3コストなので軽減されない）
        s.players.p1.hand = [T_MADAN_MAG]
        s.players.p1.reserve = 5
        const deckBefore = s.players.p1.deck.length
        const oppLifeBefore = s.players.p2.life
        resolveAction(s, "p1", yak, {
            type: "moveCards",
            from: "hand",
            dest: "cast",
            pay: { fixed: 3 },
            castTiming: "flash",
            count: 1,
            pick: { cardType: "magic", anyOf: [{ family: "魔弾" }, { cost: 12 }] },
        })
        assert(s.players.p1.reserve === 2, "047-6c: 軽減シンボルがあっても固定3コスト支払い（リザーブ5→2）")
        assert(s.players.p2.life === oppLifeBefore - 1, "047-6c: フラッシュ効果（相手ライフ-1）が解決された（Q8525）")
        assert(s.players.p1.deck.length === deckBefore, "047-6c: メイン効果（1ドロー）は解決されない")
        assert(s.players.p1.trashCards.includes(T_MADAN_MAG), "047-6c: 使用後のマジックはトラッシュへ")
    }
    {
        // 6d. e2 モード2（コスト12マジックも固定3コストで使用可）
        const s = setupGame("attack")
        const yak = putOnField(s, "p1", BS54_047, 3)
        s.players.p1.hand = [T_COST12_MAG]
        s.players.p1.reserve = 3
        const deckBefore = s.players.p1.deck.length
        resolveAction(s, "p1", yak, {
            type: "moveCards",
            from: "hand",
            dest: "cast",
            pay: { fixed: 3 },
            castTiming: "flash",
            count: 1,
            pick: { cardType: "magic", anyOf: [{ family: "魔弾" }, { cost: 12 }] },
        })
        assert(s.players.p1.reserve === 0, "047-6d: コスト12マジックを固定3コスト支払い（リザーブ3→0）")
        assert(s.players.p1.deck.length === deckBefore - 2, "047-6d: フラッシュ効果（2ドロー）が解決された")
    }
    {
        // 6e. e2 モード2 動かない：対象外マジック／コア不足（2個以下）
        const s1 = setupGame("attack")
        const yak1 = putOnField(s1, "p1", BS54_047, 3)
        s1.players.p1.hand = [T_OTHER_MAG]
        s1.players.p1.reserve = 5
        resolveAction(s1, "p1", yak1, {
            type: "moveCards",
            from: "hand",
            dest: "cast",
            pay: { fixed: 3 },
            castTiming: "flash",
            count: 1,
            pick: { cardType: "magic", anyOf: [{ family: "魔弾" }, { cost: 12 }] },
        })
        assert(s1.players.p1.hand.includes(T_OTHER_MAG) && s1.players.p1.reserve === 5, "047-6e: 魔弾でもコスト12でもないマジックは使用できない")

        const s2 = setupGame("attack")
        const yak2 = putOnField(s2, "p1", BS54_047, 1) // 場1コア
        s2.players.p1.hand = [T_MADAN_MAG]
        s2.players.p1.reserve = 1 // 支払い可能コア合計2個（3コスト不足）
        resolveAction(s2, "p1", yak2, {
            type: "moveCards",
            from: "hand",
            dest: "cast",
            pay: { fixed: 3 },
            castTiming: "flash",
            count: 1,
            pick: { cardType: "magic", anyOf: [{ family: "魔弾" }, { cost: 12 }] },
        })
        assert(s2.players.p1.hand.includes(T_MADAN_MAG) && s2.players.p1.reserve === 1, "047-6e: 支払い可能コア合計2個なら固定3コスト使用できない")
    }
    {
        // 6f. 対話モード（interactiveTargets: true）での BS54-047 e2 アタック時（モード2選択→カード選択→支払い→フラッシュ解決）
        const s = setupGame("attack")
        s.interactiveTargets = true
        const yak = putOnField(s, "p1", BS54_047, 3) // Lv2
        s.players.p1.hand = [T_MADAN_MAG]
        s.players.p1.reserve = 4
        const oppLifeBefore = s.players.p2.life
        startAttack(s, "p1", yak.instanceId)
        assert(s.pendingChoice !== null, "047-6f: 対話モードで e2 の確認またはモード選択が出た")
        let guard = 0
        while (s.pendingChoice !== null && guard++ < 10) {
            const pc = s.pendingChoice
            if (pc.kind === "option") {
                // モード選択ならマジック使用（2番目）、それ以外（はい/いいえ確認等）は先頭（はい）を選ぶ
                const magicOpt = pc.options?.find((o) => o.includes("マジック"))
                const chosen = magicOpt ?? pc.options![0]!
                assert(act(s, pc.pid, { type: "resolveChoice", option: chosen }) === null, `047-6f: option選択 (${chosen})`)
            } else if (pc.kind === "card") {
                assert(act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }) === null, "047-6f: card選択")
            } else {
                throw new Error(`想定外の pendingChoice: ${pc.kind}`)
            }
        }
        assert(s.pendingChoice === null, "047-6f: 対話選択がすべて完了した")
        assert(s.players.p1.reserve === 1, "047-6f: 対話モードで固定3コスト支払った（リザーブ4→1）")
        assert(s.players.p2.life === oppLifeBefore - 1, "047-6f: 対話モードでフラッシュ効果（相手ライフ-1）が解決された")
    }
} finally {
    for (const c of TEMP_CARDS) CARD_DB.delete(c.cardId)
}
