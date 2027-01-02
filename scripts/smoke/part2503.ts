// smoke パート2503：CB16-u06（CB16-066〜073：ネクサス6枚・創界神ネクサス2枚 + C16A-2拡張・C16B-14・C16B-15）
import {
    act,
    assert,
    createGame,
    placeBurst,
    putOnField,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB, currentLevel } from "../../server/src/logic/GameState"
import { attachBrave, detachBraveByEffect } from "../../server/src/logic/brave"
import { addCount, countOf } from "../../server/src/logic/count"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { canBlock } from "../../shared/block"
import { instanceSymbolCount } from "../../shared/rules"
import type { CardData } from "../../server/src/type"

const VANILLA = "BS01-002" // 赤 コスト1 スピリット
const HIGH_COST_SP = "BS01-023" // コスト7 スピリット
const SILENT_WALL = "BS04-097" // フラッシュ：アタックステップを終了する

// ── テスト用合成カード（未収録系統ブレイヴ・グラハム/トップガン/武士道・テスト用破壊マジック等）──
const REGISTERED_TEMP_IDS: string[] = []
function registerTempCard(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        REGISTERED_TEMP_IDS.push(card.cardId)
    }
    return card.cardId
}

const T_TEKKADAN_BRAVE = "T2503-BRAVE-TEKKADAN"
const T_TEIWAZ_BRAVE = "T2503-BRAVE-TEIWAZ"
const T_FAITH_BRAVE = "T2503-BRAVE-FAITH"
const T_OTHER_BRAVE = "T2503-BRAVE-OTHER"
const T_TEKKADAN_DESTROY_MAGIC = "T2503-MAGIC-TEKKADAN-DESTROY"
const T_TEKKADAN_VANISH_MAGIC = "T2503-MAGIC-TEKKADAN-VANISH"
const T_OTHER_DESTROY_MAGIC = "T2503-MAGIC-OTHER-DESTROY"
const T_NX_DESTROY_C4 = "T2503-MAGIC-NX-C4"
const T_NX_DESTROY_C5 = "T2503-MAGIC-NX-C5"
const T_GRAHAM_SP = "T2503-GRAHAM-SP"
const T_GRAHAM_SP_B = "T2503-GRAHAM-SP_B"
const T_TOPGUN_BRAVE = "T2503-TOPGUN-BRAVE"
const T_TOPGUN_BRAVE_B = "T2503-TOPGUN-BRAVE_B"
const T_BUSHIDO_SP = "T2503-BUSHIDO-SP"
const T_NORMAL_REBIRTH_GRAHAM = "T2503-NORMAL-REBIRTH-GRAHAM"
const T_NORMAL_REBIRTH_GRAHAM_B = "T2503-NORMAL-REBIRTH-GRAHAM_B"
const T_IMMUNE_LV3_SP = "T2503-IMMUNE-LV3-SP"
const T_ULTIMATE_LV5 = "T2503-ULTIMATE-LV5"
const T_RED_IMPULSE_SP = "T2503-RED-IMPULSE-SP"

function registerHelpers(): void {
    registerTempCard({
        cardId: T_TEKKADAN_BRAVE,
        name: "テスト鉄華団ブレイヴ",
        type: "brave",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["パイロット", "鉄華団"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        effects: [],
    })
    registerTempCard({
        cardId: T_TEIWAZ_BRAVE,
        name: "テストテイワズブレイヴ",
        type: "brave",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["パイロット", "テイワズ"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        effects: [],
    })
    registerTempCard({
        cardId: T_FAITH_BRAVE,
        name: "テストFAITHブレイヴ",
        type: "brave",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["パイロット", "FAITH"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        effects: [],
    })
    registerTempCard({
        cardId: T_OTHER_BRAVE,
        name: "テスト無関係ブレイヴ",
        type: "brave",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: [],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 2000 }],
        effects: [],
    })
    registerTempCard({
        cardId: T_TEKKADAN_DESTROY_MAGIC,
        name: "テスト鉄華団破壊",
        type: "magic",
        colors: ["purple"],
        cost: 0,
        reduction: [],
        family: ["鉄華団"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2503-TD-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    })
    registerTempCard({
        cardId: T_TEKKADAN_VANISH_MAGIC,
        name: "テスト鉄華団消滅",
        type: "magic",
        colors: ["purple"],
        cost: 0,
        reduction: [],
        family: ["鉄華団"],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2503-TV-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "removeCores", side: "opponent", from: ["spirit"], count: 2, to: "reserve" },
            },
        ],
    })
    registerTempCard({
        cardId: T_OTHER_DESTROY_MAGIC,
        name: "テスト通常破壊",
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
                id: "T2503-OD-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1 },
            },
        ],
    })
    registerTempCard({
        cardId: T_NX_DESTROY_C4,
        name: "テストコスト4ネクサス破壊",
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
                id: "T2503-NC4-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", nexus: "only", count: 1 },
            },
        ],
    })
    registerTempCard({
        cardId: T_NX_DESTROY_C5,
        name: "テストコスト5ネクサス破壊",
        type: "magic",
        colors: ["red"],
        cost: 5,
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
                id: "T2503-NC5-e1",
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", nexus: "only", count: 1 },
            },
        ],
    })
    registerTempCard({
        cardId: T_GRAHAM_SP,
        name: "テストグラハム機",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [
            { level: 1, cores: 1, bp: 4000 },
            { level: 2, cores: 2, bp: 7000 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        face: "front",
        backFace: T_GRAHAM_SP_B,
        rebirth: [
            {
                name: "零転醒",
                levels: [1, 2],
                countMax: 0,
                when: [{ on: "flashTiming", turn: "both", condition: null }],
                cores: { type: "none" },
                pay: null,
            },
        ],
        effects: [],
    })
    registerTempCard({
        cardId: T_GRAHAM_SP_B,
        name: "テストグラハム機B",
        type: "spirit",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [
            { level: 1, cores: 1, bp: 6000 },
            { level: 2, cores: 2, bp: 9000 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        face: "back",
        frontFace: T_GRAHAM_SP,
        countOnFlip: 0,
        effects: [],
    })
    registerTempCard({
        cardId: T_TOPGUN_BRAVE,
        name: "テストトップガンブレイヴ",
        type: "brave",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: [],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        face: "front",
        backFace: T_TOPGUN_BRAVE_B,
        rebirth: [
            {
                name: "零転醒",
                whileCombined: true, // 【合体中】と書かれたブレイヴだけが、合体中に発揮できる（CB16-065 と同じ形）
                levels: null,
                countMax: 0,
                when: [{ on: "flashTiming", turn: "both", condition: null }],
                cores: { type: "none" },
                pay: null,
            },
        ],
        effects: [
            {
                id: "T2503-TG-kw",
                kind: "keyword",
                keyword: "topGun",
                levels: null,
                whileCombined: true,
            },
        ],
    })
    registerTempCard({
        cardId: T_TOPGUN_BRAVE_B,
        name: "テストトップガンブレイヴB",
        type: "brave",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        braveKind: "normal",
        braveCondition: { minCost: 1 },
        braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
        face: "back",
        frontFace: T_TOPGUN_BRAVE,
        countOnFlip: 0,
        effects: [],
    })
    registerTempCard({
        cardId: T_BUSHIDO_SP,
        name: "テスト武士道機",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2503-BS-kw",
                kind: "keyword",
                keyword: "bushido",
                levels: [1],
            },
        ],
    })
    registerTempCard({
        cardId: T_NORMAL_REBIRTH_GRAHAM,
        name: "テスト通常転醒グラハム",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        face: "front",
        backFace: T_NORMAL_REBIRTH_GRAHAM_B,
        rebirth: [
            {
                name: "転醒",
                levels: [1],
                countMax: 3,
                when: [{ on: "flashTiming", turn: "both", condition: null }],
                cores: { type: "none" },
                pay: null,
            },
        ],
        effects: [],
    })
    registerTempCard({
        cardId: T_NORMAL_REBIRTH_GRAHAM_B,
        name: "テスト通常転醒グラハムB",
        type: "spirit",
        colors: ["blue"],
        cost: 5,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        face: "back",
        frontFace: T_NORMAL_REBIRTH_GRAHAM,
        countOnFlip: 1,
        effects: [],
    })
    registerTempCard({
        cardId: T_IMMUNE_LV3_SP,
        name: "テスト完全耐性Lv3スピリット",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["機人"],
        levels: [
            { level: 1, cores: 1, bp: 5000 },
            { level: 2, cores: 3, bp: 8000 },
            { level: 3, cores: 5, bp: 12000 },
        ],
        symbol: ["white"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [
            {
                id: "T2503-IMM-e1",
                kind: "keyword",
                keyword: "superArmor",
                levels: [1, 2, 3],
                colors: ["red", "purple", "green", "white", "yellow", "blue"],
            },
        ],
    })
    registerTempCard({
        cardId: T_ULTIMATE_LV5,
        name: "テストアルティメットLv5",
        type: "ultimate",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [
            { level: 3, cores: 1, bp: 10000 },
            { level: 4, cores: 3, bp: 15000 },
            { level: 5, cores: 5, bp: 20000 },
        ],
        symbol: ["ultimate"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    })
    registerTempCard({
        cardId: T_RED_IMPULSE_SP,
        name: "テスト赤インパルス",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["MS"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}

function drainChoices(s: GameState, picker?: (s: GameState) => Record<string, unknown>, maxSteps = 40): void {
    let steps = 0
    while (s.pendingChoice) {
        steps += 1
        if (steps > maxSteps) {
            throw new Error(`pendingChoice が上限 ${maxSteps} 回を超えました: ${s.pendingChoice.kind} (${s.pendingChoice.prompt})`)
        }
        const p = s.pendingChoice
        const pid = (p.actorPid ?? p.pid) as PlayerId
        if (picker) {
            const custom = picker(s)
            const r = act(s, pid, { type: "resolveChoice", ...custom } as never)
            if (r !== null) throw new Error(`resolveChoice 拒否 (${p.kind} / ${p.prompt}): ${r}`)
            continue
        }
        if (p.kind === "option" && p.options && p.options.length > 0 && p.options[0] !== undefined) {
            act(s, pid, { type: "resolveChoice", option: p.options[0] })
        } else if (p.kind === "target" && p.candidates && p.candidates.length > 0 && p.candidates[0] !== undefined) {
            act(s, pid, { type: "resolveChoice", instanceId: p.candidates[0] })
        } else if (p.kind === "card") {
            act(s, pid, { type: "resolveChoice", cardIndex: 0 })
        } else {
            act(s, pid, { type: "resolveChoice", option: "yes" })
        }
    }
}

function makeGame(): GameState {
    const s = createGame("part2503", { p1: "A", p2: "B" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.turn = 2
    return s
}

function setupMain(interactive = false): GameState {
    const s = makeGame()
    s.interactiveTargets = interactive
    s.phase = "main"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

function setupAttackFlash(turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = makeGame()
    s.interactiveTargets = interactive
    s.phase = "attack"
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

function runAll(): void {
    // =========================================================================
    // 1. CB16-066 ハンマーヘッド
    // =========================================================================
    {
        // 1a: バースト発動（ライフ減少後）→ 配置 → 配置時効果（疲労コスト6以下破壊→1ドロー）
        const s = makeGame()
        s.phase = "attack"
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        const oppAtk = putOnField(s, "p2", "CB16-011", 1) // コスト1、アタックして疲労になる
        placeBurst(s, "p1", "CB16-066")
        const handBefore = s.players.p1.hand.length
        act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "takeLife" })
        drainChoices(s)
        assert(s.players.p1.field.nexuses.some((n) => n.cardId === "CB16-066"), "CB16-066 1a: バーストで配置された")
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppAtk.instanceId), "CB16-066 1a: 配置時効果で疲労コスト6以下を破壊")
        assert(s.players.p1.hand.length === handBefore + 1, "CB16-066 1a: 破壊して1枚ドロー")
    }
    {
        // 1b: 配置時不発（回復状態のみ / コスト7疲労のみ → ドローできない）
        const s = setupMain()
        s.players.p1.deck = [VANILLA, VANILLA]
        putOnField(s, "p2", "CB16-011", 1) // 回復状態
        const bigRested = putOnField(s, "p2", HIGH_COST_SP, 1) // コスト7
        bigRested.isRested = true
        s.players.p1.hand = ["CB16-066"]
        const handBefore = s.players.p1.hand.length
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        drainChoices(s)
        assert(s.players.p2.field.spirits.length === 2, "CB16-066 1b: 対象外スピリットは破壊されない")
        assert(s.players.p1.hand.length === handBefore - 1, "CB16-066 1b: 破壊できないのでドローしない")
    }
    {
        // 1c: Lv2 フラッシュ（自分アタックステップ）で疲労→トラッシュのテイワズをコスト支払い召喚 / Lv1・疲労済みは不可
        const s = setupAttackFlash("p1")
        const nx = putOnField(s, "p1", "CB16-066", 2) // Lv2
        const atk = putOnField(s, "p1", "CB16-011", 1)
        s.players.p1.trashCards = ["CB16-012"] // 百錬（テイワズ・スピリット）
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: nx.instanceId, effectId: "CB16-066-e3" })
        drainChoices(s)
        assert(nx.isRested, "CB16-066 1c: 自身が疲労した")
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-012"), "CB16-066 1c: トラッシュからテイワズを召喚")
        // 疲労済みは再発動不可
        const rRested = act(s, "p1", { type: "activateAbility", instanceId: nx.instanceId, effectId: "CB16-066-e3" })
        assert(rRested !== null, "CB16-066 1c: 疲労済みでは発動不可")
        // Lv1 は発動不可
        const sLv1 = setupAttackFlash("p1")
        const nxLv1 = putOnField(sLv1, "p1", "CB16-066", 0)
        sLv1.players.p1.trashCards = ["CB16-012"]
        const rLv1 = act(sLv1, "p1", { type: "activateAbility", instanceId: nxLv1.instanceId, effectId: "CB16-066-e3" })
        assert(rLv1 !== null, "CB16-066 1c: Lv1では発動不可")
    }

    // =========================================================================
    // 2. CB16-067 ビスケット・グリフォン
    // =========================================================================
    {
        // 2a: メインステップ起動（鉄華団ヒット→手札 / 非鉄華団→破棄 / 同名ターン1回）
        const s = setupMain()
        const nx1 = putOnField(s, "p1", "CB16-067", 0)
        const nx2 = putOnField(s, "p1", "CB16-067", 0)
        s.players.p1.deck = ["CB16-011", VANILLA]
        act(s, "p1", { type: "activateAbility", instanceId: nx1.instanceId, effectId: "CB16-067-e1" })
        drainChoices(s)
        assert(nx1.isRested, "CB16-067 2a: 疲労した")
        assert(s.players.p1.hand.includes("CB16-011"), "CB16-067 2a: 鉄華団カードを手札に加えた")
        const rDup = act(s, "p1", { type: "activateAbility", instanceId: nx2.instanceId, effectId: "CB16-067-e1" })
        assert(rDup !== null, "CB16-067 2a: 同名2枚目は同一ターン発動不可")
        // 非鉄華団は破棄
        const sMiss = setupMain()
        const nxMiss = putOnField(sMiss, "p1", "CB16-067", 0)
        sMiss.players.p1.deck = [VANILLA]
        act(sMiss, "p1", { type: "activateAbility", instanceId: nxMiss.instanceId, effectId: "CB16-067-e1" })
        drainChoices(sMiss)
        assert(sMiss.players.p1.trashCards.includes(VANILLA), "CB16-067 2a: 非鉄華団は破棄された")
    }
    {
        // 2b: Lv2 鉄華団の効果で破壊/消滅→オルガ・イツカにコア+1（重複しない・非鉄華団効果では不発）
        const s = setupAttackFlash("p1")
        putOnField(s, "p1", "CB16-067", 1) // Lv2
        putOnField(s, "p1", "CB16-067", 1) // 2枚目（重複しない検証）
        const orga = putOnField(s, "p1", "CB16-072", 0) // オルガ・イツカ
        const atk = putOnField(s, "p1", VANILLA, 1)
        putOnField(s, "p2", VANILLA, 1)
        putOnField(s, "p2", VANILLA, 1)
        putOnField(s, "p2", VANILLA, 1)
        s.players.p1.hand = [T_TEKKADAN_DESTROY_MAGIC, T_TEKKADAN_VANISH_MAGIC, T_OTHER_DESTROY_MAGIC]
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        act(s, "p2", { type: "pass" })
        // 鉄華団破壊 → +1（2枚あっても+1のみ）
        act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        drainChoices(s)
        assert(orga.cores === 1, `CB16-067 2b: 鉄華団破壊で重複せずコア+1（現在=${orga.cores}）`)
        act(s, "p2", { type: "pass" })
        // 鉄華団消滅 → +1（計2）
        act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        drainChoices(s)
        assert(orga.cores === 2, `CB16-067 2b: 鉄華団消滅でコア+1（現在=${orga.cores}）`)
        act(s, "p2", { type: "pass" })
        // 非鉄華団破壊 → 増えない（計2のまま）
        act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        drainChoices(s)
        assert(orga.cores === 2, `CB16-067 2b: 非鉄華団破壊では増えない（現在=${orga.cores}）`)
    }

    // =========================================================================
    // 3. CB16-068 イサリビ（C16B-14）
    // =========================================================================
    {
        // 3a: バースト（相手スピリット召喚時発揮後）→ 相手コア1個リザーブ → 配置 → 配置時（手札1破棄→1ドロー）
        const s = setupMain()
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.players.p1.deck = [VANILLA, VANILLA]
        s.players.p1.hand = [VANILLA]
        placeBurst(s, "p1", "CB16-068")
        s.players.p2.hand = ["CB16-012"] // 百錬（召喚時1ドロー）
        s.players.p2.deck = [VANILLA, VANILLA]
        act(s, "p2", { type: "summon", handIndex: 0, cores: 2 })
        drainChoices(s)
        assert(s.players.p1.field.nexuses.some((n) => n.cardId === "CB16-068"), "CB16-068 3a: バーストで配置された")
        const oppSp = s.players.p2.field.spirits.find((sp) => sp.cardId === "CB16-012")
        assert(oppSp !== undefined && oppSp.cores === 1, "CB16-068 3a: 相手スピリットのコア1個をリザーブへ")
        assert(s.players.p1.trashCards.includes(VANILLA) && s.players.p1.hand.length === 1, "CB16-068 3a: 配置時で手札1破棄→1ドロー")
    }
    {
        // 3b: 配置時不発（手札0枚ならドローしない）
        const s = setupMain()
        s.players.p1.deck = [VANILLA, VANILLA]
        s.players.p1.hand = ["CB16-068"]
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        drainChoices(s)
        assert(s.players.p1.hand.length === 0, "CB16-068 3b: 手札0枚では破棄できずドローしない")
    }
    {
        // 3c: C16B-14 Lv2 フラッシュ（対話配分で鉄華団2体に3個ずつ配分・非鉄華団は候補外・両方アンブロッカブル・Q23881）
        const s = setupAttackFlash("p1", true)
        const isaribi = putOnField(s, "p1", "CB16-068", 6) // Lv2
        const tek1 = putOnField(s, "p1", "CB16-011", 1)
        const tek2 = putOnField(s, "p1", "CB16-014", 1)
        const nonTek = putOnField(s, "p1", VANILLA, 1)
        const oppBlocker = putOnField(s, "p2", VANILLA, 1)
        act(s, "p1", { type: "attack", instanceId: tek1.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: isaribi.instanceId, effectId: "CB16-068-e3" })
        // 6個を tek1 に3個、tek2 に3個配分
        let pickCount = 0
        drainChoices(s, (st) => {
            const p = st.pendingChoice!
            assert(p.kind === "target", `CB16-068 3c: target 選択待ちのはず（実際=${p.kind}）`)
            const cands = p.candidates ?? []
            assert(cands.includes(tek1.instanceId) && cands.includes(tek2.instanceId), "CB16-068 3c: 鉄華団2体が候補")
            assert(!cands.includes(nonTek.instanceId), "CB16-068 3c: 非鉄華団は候補外")
            pickCount += 1
            return { instanceId: pickCount <= 3 ? tek1.instanceId : tek2.instanceId }
        })
        assert(isaribi.cores === 0, "CB16-068 3c: イサリビのコアすべて移動")
        assert(tek1.cores === 4 && tek2.cores === 4, `CB16-068 3c: 3個ずつ配分された (${tek1.cores}, ${tek2.cores})`)
        assert(canBlock(s, "p2", oppBlocker, "p1", tek1) !== null, "CB16-068 3c: tek1 はブロックされない")
        assert(canBlock(s, "p2", oppBlocker, "p1", tek2) !== null, "CB16-068 3c: tek2 もブロックされない")
        // Q23881: timedEffect に whileTargetMatches が無いので系統を失ってもバトル中は有効
        const unblockRec = s.timedEffects.find((t) => t.sourceCardId === "CB16-068" && t.target.kind === "instance" && t.target.instanceId === tek1.instanceId)
        assert(unblockRec !== undefined && unblockRec.whileTargetMatches === undefined, "CB16-068 3c Q23881: 付与後に系統を失っても有効な記録")
        // 対象不在は発動不可
        const sNoTarget = setupAttackFlash("p1")
        const nxNoT = putOnField(sNoTarget, "p1", "CB16-068", 6)
        const nonTekAtk = putOnField(sNoTarget, "p1", VANILLA, 1)
        act(sNoTarget, "p1", { type: "attack", instanceId: nonTekAtk.instanceId })
        act(sNoTarget, "p2", { type: "pass" })
        assert(act(sNoTarget, "p1", { type: "activateAbility", instanceId: nxNoT.instanceId, effectId: "CB16-068-e3" }) !== null, "CB16-068 3c: 鉄華団不在なら発動不可")
    }

    // =========================================================================
    // 4. CB16-069 名瀬・タービン
    // =========================================================================
    {
        // 4a: 配置時3枚オープン（テイワズすべて手札・残り破棄）
        const s = setupMain()
        s.players.p1.deck = ["CB16-012", VANILLA, "CB16-016"] // テイワズ2枚＋無関係1枚
        s.players.p1.hand = ["CB16-069"]
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        drainChoices(s)
        assert(s.players.p1.hand.includes("CB16-012") && s.players.p1.hand.includes("CB16-016"), "CB16-069 4a: テイワズすべて手札")
        assert(s.players.p1.trashCards.includes(VANILLA), "CB16-069 4a: 残りは破棄")
    }
    {
        // 4b: Lv2 フラッシュ（鉄華団/テイワズ合体スピリットに紫シンボル+1・分離で消える Q23882・無関係ブレイヴは不可）
        const s = setupAttackFlash("p1")
        const naze = putOnField(s, "p1", "CB16-069", 2) // Lv2
        const host = putOnField(s, "p1", VANILLA, 2)
        const br = putOnField(s, "p1", T_TEKKADAN_BRAVE, 1)
        attachBrave(s, "p1", host, br)
        const symBefore = instanceSymbolCount(host)
        act(s, "p1", { type: "attack", instanceId: host.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: naze.instanceId, effectId: "CB16-069-e2" })
        drainChoices(s)
        assert(naze.isRested, "CB16-069 4b: 名瀬・タービンが疲労")
        assert(instanceSymbolCount(host) === symBefore + 1, "CB16-069 4b: 紫シンボル+1された")
        // Q23882: 合体ブレイヴが離れるとシンボル追加が消える
        detachBraveByEffect(s, "p1", host, br)
        assert(instanceSymbolCount(host) === symBefore, "CB16-069 4b Q23882: 合体解除でシンボル追加が消えた")
        // 無関係ブレイヴのみなら発動不可
        const sNoMatch = setupAttackFlash("p1")
        const naze2 = putOnField(sNoMatch, "p1", "CB16-069", 2)
        const host2 = putOnField(sNoMatch, "p1", VANILLA, 2)
        const otherBr = putOnField(sNoMatch, "p1", T_OTHER_BRAVE, 1)
        attachBrave(sNoMatch, "p1", host2, otherBr)
        act(sNoMatch, "p1", { type: "attack", instanceId: host2.instanceId })
        act(sNoMatch, "p2", { type: "pass" })
        assert(act(sNoMatch, "p1", { type: "activateAbility", instanceId: naze2.instanceId, effectId: "CB16-069-e2" }) !== null, "CB16-069 4b: 対象外ブレイヴ合体では発動不可")
    }

    // =========================================================================
    // 5. CB16-070 ミネルバ
    // =========================================================================
    {
        // 5a: 配置時3枚オープン（母艦を持たないザフト/FAITH 1枚を手札・残りはデッキ下）
        const s = setupMain()
        s.players.p1.deck = ["CB16-070", "CB16-024", VANILLA, "BS01-002"] // 上3枚: ミネルバ(母艦あり除外)・ザクウォーリア(対象)・バニラ
        s.players.p1.hand = ["CB16-070"]
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        drainChoices(s)
        assert(s.players.p1.hand.includes("CB16-024"), "CB16-070 5a: 母艦を持たないザフトを手札に加えた")
        assert(!s.players.p1.hand.includes("CB16-070"), "CB16-070 5a: 母艦持ちミネルバは手札に加えない")
        assert(s.players.p1.deck.includes("CB16-070"), "CB16-070 5a: 残りはデッキの下に戻った")
    }
    {
        // 5b: 【弾幕：コスト4以下】（コスト4効果を受けない・コスト5効果は受ける）
        const s = setupAttackFlash("p2")
        const minerva = putOnField(s, "p1", "CB16-070", 0)
        const oppAtk = putOnField(s, "p2", VANILLA, 1)
        s.players.p2.hand = [T_NX_DESTROY_C4, T_NX_DESTROY_C5]
        act(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        drainChoices(s)
        assert(s.players.p1.field.nexuses.some((n) => n.instanceId === minerva.instanceId), "CB16-070 5b: コスト4のネクサス破壊を受けない")
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        drainChoices(s)
        assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === minerva.instanceId), "CB16-070 5b: コスト5のネクサス破壊は受ける")
    }
    {
        // 5c: Lv2 フラッシュ（2コストでコスト6以下1体 OR コスト3以下すべて手札へ・ターン1回）
        const s = setupAttackFlash("p1", true)
        const minerva = putOnField(s, "p1", "CB16-070", 1) // Lv2
        const atk = putOnField(s, "p1", VANILLA, 1)
        const c3a = putOnField(s, "p2", "CB16-011", 1) // コスト1
        const c3b = putOnField(s, "p2", "CB16-012", 1) // コスト3
        const c5 = putOnField(s, "p2", "CB16-028", 1) // コスト5
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: minerva.instanceId, effectId: "CB16-070-e3" })
        // モード2（コスト3以下すべて）を選ぶ
        drainChoices(s, (st) => {
            const p = st.pendingChoice!
            if (p.kind === "option" && p.options?.some((o) => o.includes("コスト3以下"))) {
                return { option: p.options.find((o) => o.includes("コスト3以下"))! }
            }
            if (p.kind === "target" && p.candidates?.[0]) return { instanceId: p.candidates[0] }
            return { option: p.options?.[0] ?? "yes" }
        })
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === c3a.instanceId || sp.instanceId === c3b.instanceId), "CB16-070 5c: コスト3以下すべてバウンス")
        assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === c5.instanceId), "CB16-070 5c: コスト5は場に残る")
        // ターン1回なので2回目は不可
        act(s, "p2", { type: "pass" })
        assert(act(s, "p1", { type: "activateAbility", instanceId: minerva.instanceId, effectId: "CB16-070-e3" }) !== null, "CB16-070 5c: ターンに1回まで")
        // モード1（コスト6以下1体）の検証
        const sMode1 = setupAttackFlash("p1")
        const m1 = putOnField(sMode1, "p1", "CB16-070", 1)
        const atk1 = putOnField(sMode1, "p1", VANILLA, 1)
        const oppC5 = putOnField(sMode1, "p2", "CB16-028", 1)
        act(sMode1, "p1", { type: "attack", instanceId: atk1.instanceId })
        act(sMode1, "p2", { type: "pass" })
        act(sMode1, "p1", { type: "activateAbility", instanceId: m1.instanceId, effectId: "CB16-070-e3" })
        drainChoices(sMode1)
        assert(!sMode1.players.p2.field.spirits.some((sp) => sp.instanceId === oppC5.instanceId), "CB16-070 5c: モード1でコスト5をバウンス")
    }

    // =========================================================================
    // 6. CB16-071 ビリー・カタギリ（C16A-2 拡張）
    // =========================================================================
    {
        // 6a: 配置時4枚オープン（グラハム1枚＋トップガン/武士道1枚を手札・残り破棄）
        const s = setupMain()
        s.players.p1.deck = [T_GRAHAM_SP, T_TOPGUN_BRAVE, T_BUSHIDO_SP, VANILLA]
        s.players.p1.hand = ["CB16-071"]
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        drainChoices(s)
        assert(s.players.p1.hand.includes(T_GRAHAM_SP), "CB16-071 6a: グラハムを手札に加えた")
        assert(s.players.p1.hand.includes(T_TOPGUN_BRAVE) || s.players.p1.hand.includes(T_BUSHIDO_SP), "CB16-071 6a: トップガン/武士道を1枚手札に加えた")
        assert(s.players.p1.hand.length === 2 && s.players.p1.trashCards.length === 2, "CB16-071 6a: 計2枚手札・残り2枚破棄")
    }
    {
        // 6b: Lv2 カウント2でもグラハム《零転醒》スピリット・トップガン《零転醒》ブレイヴ（合体中）が零転醒できる
        const s = setupAttackFlash("p1")
        addCount(s, "p1", 2)
        assert(countOf(s, "p1") === 2, "CB16-071 6b: カウント2")
        putOnField(s, "p1", "CB16-071", 1) // Lv2
        const graham = putOnField(s, "p1", T_GRAHAM_SP, 1)
        act(s, "p1", { type: "attack", instanceId: graham.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "rebirthFlash", instanceId: graham.instanceId })
        drainChoices(s)
        assert(graham.cardId === T_GRAHAM_SP_B, "CB16-071 6b: カウント2でグラハムが零転醒できた")

        // 合体中のトップガンブレイヴも零転醒できる（includeBrave: true）
        const sBr = setupAttackFlash("p1")
        addCount(sBr, "p1", 2)
        putOnField(sBr, "p1", "CB16-071", 1) // Lv2
        const host = putOnField(sBr, "p1", VANILLA, 1)
        const tgBr = putOnField(sBr, "p1", T_TOPGUN_BRAVE, 1)
        attachBrave(sBr, "p1", host, tgBr)
        act(sBr, "p1", { type: "attack", instanceId: host.instanceId })
        act(sBr, "p2", { type: "pass" })
        act(sBr, "p1", { type: "rebirthFlash", instanceId: tgBr.instanceId })
        drainChoices(sBr)
        assert(tgBr.cardId === T_TOPGUN_BRAVE_B, "CB16-071 6b: カウント2で合体中トップガンブレイヴが零転醒できた")

        // 対象外スピリット（CB16-007 シナンジュ）はカウント2で零転醒できない
        const sOther = setupAttackFlash("p1")
        addCount(sOther, "p1", 2)
        putOnField(sOther, "p1", "CB16-071", 1) // Lv2
        const sinanju = putOnField(sOther, "p1", "CB16-007", 1)
        act(sOther, "p1", { type: "attack", instanceId: sinanju.instanceId })
        act(sOther, "p2", { type: "pass" })
        const rOther = act(sOther, "p1", { type: "rebirthFlash", instanceId: sinanju.instanceId })
        assert(rOther !== null, "CB16-071 6b: 対象外スピリットは零転醒できない")

        // Q23884: 通常の《転醒》（零転醒でない）には効かない（カウント4で countMax:3 の通常転醒は不可）
        const sNormal = setupAttackFlash("p1")
        addCount(sNormal, "p1", 4)
        putOnField(sNormal, "p1", "CB16-071", 1) // Lv2
        const nrg = putOnField(sNormal, "p1", T_NORMAL_REBIRTH_GRAHAM, 1)
        act(sNormal, "p1", { type: "attack", instanceId: nrg.instanceId })
        act(sNormal, "p2", { type: "pass" })
        const rNorm = act(sNormal, "p1", { type: "rebirthFlash", instanceId: nrg.instanceId })
        assert(rNorm !== null, "CB16-071 6b Q23884: 通常転醒ではカウント0として扱わない")

        // Lv1 では効かない
        const sLv1 = setupAttackFlash("p1")
        addCount(sLv1, "p1", 2)
        putOnField(sLv1, "p1", "CB16-071", 0) // Lv1
        const gLv1 = putOnField(sLv1, "p1", T_GRAHAM_SP, 1)
        act(sLv1, "p1", { type: "attack", instanceId: gLv1.instanceId })
        act(sLv1, "p2", { type: "pass" })
        assert(act(sLv1, "p1", { type: "rebirthFlash", instanceId: gLv1.instanceId }) !== null, "CB16-071 6b: Lv1では効かない")
    }

    // =========================================================================
    // 7. CB16-072 オルガ・イツカ
    // =========================================================================
    {
        // 7a: 《神託》配置時3枚破棄（鉄華団スピリット・テイワズブレイヴでコア+2）＆ 召喚時神託
        const s = setupMain()
        s.players.p1.deck = ["CB16-011", T_TEIWAZ_BRAVE, VANILLA]
        s.players.p1.hand = ["CB16-072", "CB16-012"]
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        drainChoices(s)
        const orga = s.players.p1.field.grandwalkers.find((n) => n.cardId === "CB16-072")!
        assert(orga.cores === 2, `CB16-072 7a: 配置時神託でコア2個（実際=${orga.cores}）`)
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        drainChoices(s)
        assert(orga.cores === 3, `CB16-072 7a: 召喚時神託でコア+1（実際=${orga.cores}）`)
    }
    {
        // 7b: 【神技：4】アタックステップ開始時にトラッシュから鉄華団を無料召喚＆神託は発揮されない
        const s = setupMain()
        const orga = putOnField(s, "p1", "CB16-072", 4)
        s.players.p1.trashCards = ["CB16-011"]
        act(s, "p1", { type: "nextPhase" }) // main -> attack
        drainChoices(s)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB16-011"), "CB16-072 7b: 神技4でトラッシュから鉄華団を召喚")
        assert(orga.cores === 0, `CB16-072 7b: コア4個支払い＋神託は発揮されずコア0のまま（実際=${orga.cores}）`)
    }
    {
        // 7c: 【神域】Lv2 フラッシュ（デッキ3枚破棄→1ドロー→相手の効果でアタックステップ終了できない）
        const s = setupAttackFlash("p1")
        const orga = putOnField(s, "p1", "CB16-072", 3) // Lv2
        const atk = putOnField(s, "p1", "CB16-011", 1)
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
        s.players.p2.hand = [SILENT_WALL]
        const handBefore = s.players.p1.hand.length
        act(s, "p1", { type: "attack", instanceId: atk.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "activateAbility", instanceId: orga.instanceId, effectId: "CB16-072-e2" })
        drainChoices(s)
        assert(s.players.p1.trashCards.length === 3 && s.players.p1.hand.length === handBefore + 1, "CB16-072 7c: 3枚破棄して1ドロー")
        // 相手がサイレントウォールを撃ってもアタックステップは終了しない
        act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        drainChoices(s)
        act(s, "p1", { type: "pass" })
        act(s, "p2", { type: "pass" })
        act(s, "p2", { type: "takeLife" })
        drainChoices(s)
        assert(s.phase === "attack", `CB16-072 7c: サイレントウォールでもアタックステップ終了しない（実際=${s.phase}）`)
    }

    // =========================================================================
    // 8. CB16-073 ギルバート・デュランダル（C16B-15）
    // =========================================================================
    {
        // 8a: 《神託》Q23888（白＋インパルス/コアスプレンダー/ザク、FAITHスピリット/ブレイヴは対象・赤インパルスは対象外）
        const s = setupMain()
        s.players.p1.deck = ["CB16-023", T_FAITH_BRAVE, T_RED_IMPULSE_SP] // 対象2枚・赤インパルス対象外1枚
        s.players.p1.hand = ["CB16-073", "CB16-028"] // デュランダル + FAITHスピリット
        act(s, "p1", { type: "setNexus", handIndex: 0 })
        drainChoices(s)
        const gil = s.players.p1.field.grandwalkers.find((n) => n.cardId === "CB16-073")!
        assert(gil.cores === 2, `CB16-073 8a Q23888: 白コアスプレンダー＋FAITHブレイヴのみ神託（実際=${gil.cores}）`)
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        drainChoices(s)
        assert(gil.cores === 3, `CB16-073 8a: FAITHスピリット召喚で神託+1（実際=${gil.cores}）`)
    }
    {
        // 8b: C16B-15 【神域】Lv1・2 アタックステップ終了時（2枚並べても同じステップは選べず別ステップを1回ずつ Q23889・コア不足は不発）
        const s = setupAttackFlash("p1", true)
        const gil1 = putOnField(s, "p1", "CB16-073", 3)
        const gil2 = putOnField(s, "p1", "CB16-073", 3)
        s.players.p1.deck = [VANILLA, VANILLA, VANILLA]
        const resBefore = s.players.p1.reserve
        const handBefore = s.players.p1.hand.length
        let seenSecondChoices: string[] = []
        let pickStage = 0
        act(s, "p1", { type: "endTurn" }) // attack -> extraStepAfterAttackStep
        drainChoices(s, (st) => {
            const p = st.pendingChoice!
            if (p.extraStepChoice?.mode === "pickStep") {
                const opts = p.options ?? []
                if (pickStage === 0) {
                    pickStage = 1
                    return { option: "ドローステップ" }
                }
                seenSecondChoices = [...opts]
                return { option: "コアステップ" }
            }
            return { option: p.options?.[0] ?? "yes" }
        })
        assert(gil1.cores === 0 && gil2.cores === 0, `CB16-073 8b: 2枚ともコア3個支払った (${gil1.cores}, ${gil2.cores})`)
        assert(s.players.p1.hand.length >= handBefore + 1, "CB16-073 8b: 追加ドローステップでドローした")
        assert(s.players.p1.reserve >= resBefore + 1, "CB16-073 8b: 追加コアステップでコアが増えた")
        assert(!seenSecondChoices.includes("ドローステップ") && seenSecondChoices.includes("コアステップ") && seenSecondChoices.includes("リフレッシュステップ"),
            `CB16-073 8b Q23889: 2枚目の選択肢から既出のドローステップが除外された (${seenSecondChoices.join(",")})`)

        // リフレッシュステップ選択も動作する（疲労スピリット回復）
        const sRef = setupAttackFlash("p1", true)
        const gilRef = putOnField(sRef, "p1", "CB16-073", 3)
        const restedSp = putOnField(sRef, "p1", VANILLA, 1)
        restedSp.isRested = true
        act(sRef, "p1", { type: "endTurn" })
        drainChoices(sRef, (st) => {
            const p = st.pendingChoice!
            if (p.extraStepChoice?.mode === "pickStep") return { option: "リフレッシュステップ" }
            return { option: p.options?.[0] ?? "yes" }
        })
        assert(gilRef.cores === 0 && !restedSp.isRested, "CB16-073 8b: 追加リフレッシュステップで疲労スピリットが回復")

        // コア2個以下では発火しない
        const sLow = setupAttackFlash("p1", true)
        const gilLow = putOnField(sLow, "p1", "CB16-073", 2)
        act(sLow, "p1", { type: "endTurn" })
        assert(!sLow.pendingChoice, "CB16-073 8b: コア2個以下では追加ステップが提示されない")
        assert(gilLow.cores === 2, "CB16-073 8b: コアは消費されない")
    }
    {
        // 8c: 【神域】Lv2 相手スピリットすべてLv1・相手アルティメットすべてLv3（耐性貫通 Q23890・Lv1では不発）
        const s = setupMain()
        const gil = putOnField(s, "p1", "CB16-073", 6) // Lv2
        const oppImmSp = putOnField(s, "p2", T_IMMUNE_LV3_SP, 5) // 本来Lv3・完全耐性
        const oppUlt = putOnField(s, "p2", T_ULTIMATE_LV5, 5) // 本来Lv5
        refreshLevelAsOverrides(s)
        assert(currentLevel(oppImmSp).level === 1, `CB16-073 8c Q23890: 完全耐性スピリットもLv1扱い（実際=${currentLevel(oppImmSp).level}）`)
        assert(currentLevel(oppUlt).level === 3, `CB16-073 8c: アルティメットはLv3扱い（実際=${currentLevel(oppUlt).level}）`)
        // Lv1（コア5個）に落ちると本来のLvに戻る
        gil.cores = 5
        refreshLevelAsOverrides(s)
        assert(currentLevel(oppImmSp).level === 3, "CB16-073 8c: Lv1では相手スピリットは本来のLv3")
        assert(currentLevel(oppUlt).level === 5, "CB16-073 8c: Lv1では相手アルティメットは本来のLv5")
    }

    console.log("part2503 OK: CB16-066〜073 全テスト通過")
}

registerHelpers()
try {
    runAll()
} finally {
    for (const id of REGISTERED_TEMP_IDS) CARD_DB.delete(id)
}
