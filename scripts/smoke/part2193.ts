// smoke パート2193（BS48・SD48 の10枚：ゴッドシーカー・【転神】の創界神・神話ブレイヴ。Q7687・Q22973・Q24239）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { countSymbols, isTenshin } from "../../shared/rules"
import { braveCombineCandidates } from "../../shared/summon"
import { validateActivateAbility } from "../../server/src/logic/RuleValidator"

setCardLookup(getCard)

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const NORMAL_NEXUS = "BS01-094" // 通常ネクサス
const ULT_C4 = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4）
const ZEKOU = "SD06-016" // 絶甲氷盾（白・フラッシュ：バトル終了時にアタックステップ終了）
const ODYSSEIVER = "BS45-X03" // 七大英雄獣 光速神王オデュッセイバー（相手の手元使用禁止）
const KORYU_OTHER = "BS48-009" // 爆焔龍マ・ゼーガ -人態-（赤・古竜）
const AZALEA = "BS48-049" // 神華の妖精アザレア（黄・楽族・召喚時フィールドに楽族マジックを置く）
const IRIS_FIELD = "BS48-094" // アイリスフィールド（黄・楽族マジック・フラッシュ後フィールドに置く）

const TEST_GW_APHRODITE = "TEST-P2193-GW-APHRODITE"
const TEST_GW_APHRODITE_ALT = "TEST-P2193-GW-APHRODITE-ALT"
const TEST_GW_SHIVA_ALT = "TEST-P2193-GW-SHIVA-ALT"
const TEST_PURPLE_TENTO = "TEST-P2193-PURPLE-TENTO"
const TEST_SOZO_SPIRIT = "TEST-P2193-SOZO-SPIRIT"
const TEST_SPIRIT_C3 = "TEST-P2193-SPIRIT-C3"
const TEST_SPIRIT_C4_BP4K = "TEST-P2193-SPIRIT-C4-BP4K"
const TEST_SPIRIT_C4_BP6K = "TEST-P2193-SPIRIT-C4-BP6K"
const TEST_ULT_BP4K = "TEST-P2193-ULT-BP4K"

const TEST_IDS = [
    TEST_GW_APHRODITE,
    TEST_GW_APHRODITE_ALT,
    TEST_GW_SHIVA_ALT,
    TEST_PURPLE_TENTO,
    TEST_SOZO_SPIRIT,
    TEST_SPIRIT_C3,
    TEST_SPIRIT_C4_BP4K,
    TEST_SPIRIT_C4_BP6K,
    TEST_ULT_BP4K,
]

function registerTestCards(): void {
    const baseSpirit = getCard(VANILLA_RED)
    const baseGw = getCard("BS48-X08")
    const baseUlt = getCard(ULT_C4)

    CARD_DB.set(TEST_GW_APHRODITE, {
        ...baseGw,
        cardId: TEST_GW_APHRODITE,
        name: "創界神アプロディーテ",
        colors: ["yellow"],
        family: ["創界神", "ウル"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_GW_APHRODITE_ALT, {
        ...baseGw,
        cardId: TEST_GW_APHRODITE_ALT,
        name: "創界神アプロディーテ改",
        colors: ["yellow"],
        family: ["創界神", "ウル"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_GW_SHIVA_ALT, {
        ...baseGw,
        cardId: TEST_GW_SHIVA_ALT,
        name: "破壊の創界神シヴァ改",
        colors: ["purple"],
        family: ["創界神", "インディーダ"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_PURPLE_TENTO, {
        ...baseSpirit,
        cardId: TEST_PURPLE_TENTO,
        name: "テスト紫天渡スピリット",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["天渡", "死竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_SOZO_SPIRIT, {
        ...baseSpirit,
        cardId: TEST_SOZO_SPIRIT,
        name: "テスト創造スピリット",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["創造"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_SPIRIT_C3, {
        ...baseSpirit,
        cardId: TEST_SPIRIT_C3,
        name: "テストコスト3スピリット",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_SPIRIT_C4_BP4K, {
        ...baseSpirit,
        cardId: TEST_SPIRIT_C4_BP4K,
        name: "テストコスト4BP4000",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_SPIRIT_C4_BP6K, {
        ...baseSpirit,
        cardId: TEST_SPIRIT_C4_BP6K,
        name: "テストコスト4BP6000",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["星竜"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red"],
        effect: "",
        effects: [],
    })
    CARD_DB.set(TEST_ULT_BP4K, {
        ...baseUlt,
        cardId: TEST_ULT_BP4K,
        name: "テストBP4000アルティメット",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 4000 }],
        symbol: ["ultimate"],
        effect: "",
        effects: [],
    })
}

function unregisterTestCards(): void {
    for (const id of TEST_IDS) CARD_DB.delete(id)
}

function makeBaseState(phase: GameState["phase"] = "main", turnPlayer: PlayerId = "p1"): GameState {
    const state = createGame("1", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    state.turn = 2
    state.turnPlayer = turnPlayer
    state.priorityPlayer = turnPlayer
    state.phase = phase
    state.isFlashTiming = false
    state.battle = null
    state.pendingChoice = null
    state.resumeStack = []
    state.players.p1.field.spirits = []
    state.players.p1.field.ultimates = []
    state.players.p1.field.nexuses = []
    state.players.p1.field.grandwalkers = []
    state.players.p1.field.combinedBraves = []
    state.players.p1.field.magics = []
    state.players.p2.field.spirits = []
    state.players.p2.field.ultimates = []
    state.players.p2.field.nexuses = []
    state.players.p2.field.grandwalkers = []
    state.players.p2.field.combinedBraves = []
    state.players.p2.field.magics = []
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.tegamoto = []
    state.players.p2.tegamoto = []
    state.players.p1.tegamotoFaceDown = []
    state.players.p2.tegamotoFaceDown = []
    state.players.p1.trashCards = []
    state.players.p2.trashCards = []
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    state.players.p1.life = 5
    state.players.p2.life = 5
    state.players.p1.deck = Array.from({ length: 15 }, () => VANILLA_RED)
    state.players.p2.deck = Array.from({ length: 15 }, () => VANILLA_RED)
    state.interactiveTargets = true
    return state
}

function putSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false) {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = isRested
    state.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function putUltimate(state: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false) {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = isRested
    state.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function putNexus(state: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, 1, cores)
    state.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function putGw(state: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, 1, cores)
    state.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function combineBrave(state: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, 1, 0)
    state.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(state)
    return brave
}

function resolveAllChoices(state: GameState, preferAccept = true): void {
    for (let i = 0; i < 16 && state.pendingChoice; i++) {
        const pc = state.pendingChoice
        const pid = pc.pid
        if (!preferAccept && pc.optional) {
            const err = handleAction(state, pid, { type: "resolveChoice" })
            if (err !== null) throw new Error(`resolveChoice skip failed: ${err}`)
            continue
        }
        if (pc.orderPick) {
            const err = handleAction(state, pid, { type: "resolveChoice", order: [...pc.orderPick.keys] })
            if (err !== null) throw new Error(`resolveChoice order failed: ${err}`)
        } else if (pc.kind === "option") {
            const opt = pc.options?.[0]
            const err = handleAction(state, pid, opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
            if (err !== null) throw new Error(`resolveChoice option failed: ${err}`)
        } else if (pc.kind === "target") {
            const cand = pc.candidates[0]
            const err = handleAction(state, pid, cand !== undefined ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" })
            if (err !== null) throw new Error(`resolveChoice target failed: ${err}`)
        } else if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0] ?? 0
            const err = handleAction(state, pid, { type: "resolveChoice", cardIndex: idx })
            if (err !== null) throw new Error(`resolveChoice card failed: ${err}`)
        } else {
            const err = handleAction(state, pid, { type: "resolveChoice" })
            if (err !== null) throw new Error(`resolveChoice fallback failed: ${err}`)
        }
    }
}

function enterFlashWithAttack(state: GameState, attackerPid: PlayerId, attackerId: string): void {
    state.turnPlayer = attackerPid
    state.priorityPlayer = attackerPid
    state.phase = "attack"
    const err = handleAction(state, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言成功（err=${err}）`)
    resolveAllChoices(state, false)
}

try {
    registerTestCards()

    // =========================================================================
    // 1. BS48-003（ゴッドシーカー 竜人ウリクセス）
    // =========================================================================
    console.log("--- 1. BS48-003（ゴッドシーカー 竜人ウリクセス） ---")
    {
        // e1 働く：ブラフマー創界神＋赤の天渡/化神/神話を手札へ、残りはデッキへ
        const s = makeBaseState("main", "p1")
        s.players.p1.hand = ["BS48-003"]
        s.players.p1.deck = ["BS48-X08", "BS48-008", VANILLA_RED, VANILLA_RED, VANILLA_RED]
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(err === null, `BS48-003 召喚成功（err=${err}）`)
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.includes("BS48-X08"), "BS48-003-e1: 創界神ブラフマーを手札に加える")
        assert(s.players.p1.hand.includes("BS48-008"), "BS48-003-e1: 赤の天渡を手札に加える")
        assert(!s.players.p1.hand.includes(VANILLA_RED), "BS48-003-e1: 対象外は手札に加わらない")
        assert(s.players.p1.deck.length === 3, "BS48-003-e1: 残り1枚がデッキに戻る")
    }
    {
        // e1 動かない（任意を断る）
        const s = makeBaseState("main", "p1")
        s.players.p1.hand = ["BS48-003"]
        s.players.p1.deck = ["BS48-X08", "BS48-008", VANILLA_RED, VANILLA_RED]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, false)
        assert(s.players.p1.hand.length === 0, "BS48-003-e1: 任意を断ると手札は増えない")
        assert(s.players.p1.deck.length === 4, "BS48-003-e1: 任意を断るとデッキは変わらない")
    }
    {
        // e1 動かない（合わないカードしか無い：シヴァ＋紫天渡＋バニラ）
        const s = makeBaseState("main", "p1")
        s.players.p1.hand = ["BS48-003"]
        s.players.p1.deck = ["BS48-X09", TEST_PURPLE_TENTO, VANILLA_RED, VANILLA_RED]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.length === 0, "BS48-003-e1: 条件に合わないカードしか無ければ1枚も加わらない")
        assert(s.players.p1.deck.length === 4, "BS48-003-e1: すべてデッキに戻る")
    }
    {
        // e2 働く：お互いのデッキ破棄がターンに3枚までで止まる／離れると解除
        const s = makeBaseState("main", "p1")
        const urixes = putSpirit(s, "p1", "BS48-003", 1)
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
        assert(s.players.p2.trashCards.length === 3, `BS48-003-e2: 相手5枚破棄が3枚で止まる（実値=${s.players.p2.trashCards.length}）`)
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 2 })
        assert(s.players.p2.trashCards.length === 3, "BS48-003-e2: 同じターン追加破棄は0枚")
        resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
        assert(s.players.p1.trashCards.length === 3, `BS48-003-e2: 自分側5枚破棄も3枚で止まる（実値=${s.players.p1.trashCards.length}）`)
        // 離れると解除
        s.players.p1.field.spirits = s.players.p1.field.spirits.filter((sp) => sp.instanceId !== urixes.instanceId)
        refreshLevelAsOverrides(s)
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 4 })
        assert(s.players.p2.trashCards.length === 7, "BS48-003-e2: 離れると破棄上限が解除される")
    }

    // =========================================================================
    // 2. BS48-008（円斬龍マ・クラム -人態-）
    // =========================================================================
    console.log("--- 2. BS48-008（円斬龍マ・クラム -人態-） ---")
    {
        // e1 働く1：相手ネクサス破壊＋トラッシュから別名の古竜回収
        const s = makeBaseState("main", "p1")
        putNexus(s, "p2", NORMAL_NEXUS, 0)
        s.players.p1.trashCards = [KORYU_OTHER]
        s.players.p1.hand = ["BS48-008"]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p2.field.nexuses.length === 0, "BS48-008-e1: 相手ネクサス1つを破壊")
        assert(s.players.p1.hand.includes(KORYU_OTHER), "BS48-008-e1: トラッシュの古竜を手札に戻す")
    }
    {
        // e1 働く2：相手ネクサスが無くてもトラッシュの神話を戻す
        const s = makeBaseState("main", "p1")
        s.players.p1.trashCards = ["SD48-011"]
        s.players.p1.hand = ["BS48-008"]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.includes("SD48-011"), "BS48-008-e1: ネクサス破壊できなくても神話を回収する")
    }
    {
        // e1 動かない：同名カード「円斬龍マ・クラム -人態-」と対象外カードは戻せない
        const s = makeBaseState("main", "p1")
        s.players.p1.trashCards = ["BS48-008", VANILLA_RED]
        s.players.p1.hand = ["BS48-008"]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.length === 0, "BS48-008-e1: 同名および対象外はトラッシュから戻せない")
        assert(s.players.p1.trashCards.length === 2, "BS48-008-e1: トラッシュにそのまま残る")
    }
    {
        // e2 働く：Lv2 アタック時に疲労スピリット／アルティメットを指定アタックできる（Q7687）
        const s = makeBaseState("attack", "p1")
        const mk = putSpirit(s, "p1", "BS48-008", 2) // Lv2
        const foeRest = putSpirit(s, "p2", VANILLA_RED, 1, true)
        const foeUlt = putUltimate(s, "p2", ULT_C4, 1, false)
        handleAction(s, "p1", { type: "attack", instanceId: mk.instanceId })
        assert(s.pendingChoice !== null, "BS48-008-e2: Lv2 アタック時に指定アタック選択が発生")
        if (s.pendingChoice?.kind === "option" && s.pendingChoice.confirm) {
            const opt = s.pendingChoice.options?.[0]
            if (opt !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: opt })
        }
        assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(foeRest.instanceId), "BS48-008-e2: 疲労スピリットが指定候補に含まれる（Q7687）")
        assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(foeUlt.instanceId), "BS48-008-e2: アルティメットが指定候補に含まれる")
        handleAction(s, "p1", { type: "resolveChoice", instanceId: foeUlt.instanceId })
        assert(s.battle?.blockerInstanceId === foeUlt.instanceId, "BS48-008-e2: 指定したアルティメットが指定アタック対象になる")
    }
    {
        // e2 動かない：Lv1 では指定アタックが起きない
        const s = makeBaseState("attack", "p1")
        const mk = putSpirit(s, "p1", "BS48-008", 1) // Lv1
        putSpirit(s, "p2", VANILLA_RED, 1, false)
        handleAction(s, "p1", { type: "attack", instanceId: mk.instanceId })
        assert(s.pendingChoice === null, "BS48-008-e2: Lv1 では指定アタックが発揮しない")
    }

    // =========================================================================
    // 3. BS48-017（ゴッドシーカー 冥府の魔女ネフェル）
    // =========================================================================
    console.log("--- 3. BS48-017（ゴッドシーカー 冥府の魔女ネフェル） ---")
    {
        // e1 働く：破壊の創界神シヴァ（完全一致）＋紫の天渡/化神/神話
        const s = makeBaseState("main", "p1")
        s.players.p1.hand = ["BS48-017"]
        s.players.p1.deck = ["BS48-X09", TEST_PURPLE_TENTO, VANILLA_RED, VANILLA_RED]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.includes("BS48-X09"), "BS48-017-e1: 破壊の創界神シヴァを手札に加える")
        assert(s.players.p1.hand.includes(TEST_PURPLE_TENTO), "BS48-017-e1: 紫の天渡を手札に加える")
    }
    {
        // e1 動かない：名前が完全一致しない創界神・紫以外の天渡しか無い
        const s = makeBaseState("main", "p1")
        s.players.p1.hand = ["BS48-017"]
        s.players.p1.deck = [TEST_GW_SHIVA_ALT, "BS48-008", VANILLA_RED, VANILLA_RED]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.length === 0, "BS48-017-e1: 完全一致でないシヴァ改・赤の天渡は拾えない")
    }
    {
        // e2 働く：4枚以上破棄されない（3枚で止まる）
        const s = makeBaseState("main", "p1")
        putSpirit(s, "p1", "BS48-017", 1)
        resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
        assert(s.players.p2.trashCards.length === 3, "BS48-017-e2: 5枚破棄が3枚で止まる（4枚以上破棄されない）")
    }

    // =========================================================================
    // 4. BS48-048（ゴッドシーカー 神華の妖精プリムラ）
    // =========================================================================
    console.log("--- 4. BS48-048（ゴッドシーカー 神華の妖精プリムラ） ---")
    {
        // e1 働く：創界神アプロディーテ（完全一致）＋黄の天渡/化神/神話
        const s = makeBaseState("main", "p1")
        s.players.p1.hand = ["BS48-048"]
        s.players.p1.deck = [TEST_GW_APHRODITE, "BS48-053", VANILLA_RED, VANILLA_RED]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.includes(TEST_GW_APHRODITE), "BS48-048-e1: 創界神アプロディーテを手札に加える")
        assert(s.players.p1.hand.includes("BS48-053"), "BS48-048-e1: 黄の天渡を手札に加える")
    }
    {
        // e1 動かない：完全一致でない創界神・黄以外の天渡しか無い
        const s = makeBaseState("main", "p1")
        s.players.p1.hand = ["BS48-048"]
        s.players.p1.deck = [TEST_GW_APHRODITE_ALT, TEST_PURPLE_TENTO, VANILLA_RED, VANILLA_RED]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.length === 0, "BS48-048-e1: アプロディーテ改・紫天渡は拾えない")
    }
    {
        // e2 働く：4枚以上破棄されない（3枚で止まる）
        const s = makeBaseState("main", "p1")
        putSpirit(s, "p1", "BS48-048", 1)
        resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
        assert(s.players.p1.trashCards.length === 3, "BS48-048-e2: 5枚破棄が3枚で止まる")
    }

    // =========================================================================
    // 5. BS48-053（神華の妖精アネモネ）
    // =========================================================================
    console.log("--- 5. BS48-053（神華の妖精アネモネ） ---")
    {
        // e1 働く：系統不一致でも手札に入りターン1回を消費しない → 2回目楽族で回復 → 3回目神話は回復せず手札のみ
        const s = makeBaseState("attack", "p1")
        const anem = putSpirit(s, "p1", "BS48-053", 1)
        s.players.p1.deck = [VANILLA_RED, AZALEA, "SD48-011", VANILLA_RED]
        // 1回目：非対象がめくれる → 手札に入るが回復しない
        handleAction(s, "p1", { type: "attack", instanceId: anem.instanceId })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.includes(VANILLA_RED), "BS48-053-e1: 系統不一致でもオープンしたカードは手札に加える")
        assert(anem.isRested === true, "BS48-053-e1: 系統不一致では回復しない")
        // 次のアタックのためバトルを終わらせて回復させる
        s.battle = null
        s.isFlashTiming = false
        anem.isRested = false
        // 2回目：楽族がめくれる → ターン1回がまだ残っているので回復する＆手札に加わる
        handleAction(s, "p1", { type: "attack", instanceId: anem.instanceId })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.includes(AZALEA), "BS48-053-e1: 楽族も手札に加わる")
        assert(anem.isRested === false, "BS48-053-e1: 不一致の後に楽族がめくれたら回復する（ターン1回は未消費）")
        // 3回目：神話がめくれる → 回復はターン1回済みなので疲労のまま、手札には加わる
        s.battle = null
        s.isFlashTiming = false
        handleAction(s, "p1", { type: "attack", instanceId: anem.instanceId })
        resolveAllChoices(s, true)
        assert(s.players.p1.hand.includes("SD48-011"), "BS48-053-e1: ターン1回回復後もオープン＆手札回収は働く")
        assert(Boolean(anem.isRested), "BS48-053-e1: 同じターン2回目の回復は起きない")
    }
    {
        // e1 動かない：オープンを断る
        const s = makeBaseState("attack", "p1")
        const anem = putSpirit(s, "p1", "BS48-053", 1)
        s.players.p1.deck = [AZALEA, VANILLA_RED]
        handleAction(s, "p1", { type: "attack", instanceId: anem.instanceId })
        resolveAllChoices(s, false)
        assert(s.players.p1.hand.length === 0, "BS48-053-e1: 断ると手札は増えない")
        assert(s.players.p1.deck.length === 2, "BS48-053-e1: 断るとデッキは減らない")
        assert(anem.isRested === true, "BS48-053-e1: 断ると回復しない")
    }
    {
        // e2 働く：Lv2・自分のアタックステップにマジックをフィールドに置くと相手アルティメットを手札へ戻す
        const s = makeBaseState("attack", "p1")
        putSpirit(s, "p1", "BS48-053", 2) // Lv2
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        const foeUlt = putUltimate(s, "p2", ULT_C4, 1)
        s.players.p1.hand = [IRIS_FIELD]
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(err === null, `BS48-053-e2: アイリスフィールド使用成功（err=${err}）`)
        resolveAllChoices(s, true)
        assert(s.players.p1.field.magics.length === 1, "BS48-053-e2: マジックがフィールドに置かれた")
        assert(s.players.p2.field.ultimates.length === 0, "BS48-053-e2: 相手アルティメットが場から離れた")
        assert(s.players.p2.hand.includes(foeUlt.cardId), "BS48-053-e2: 相手アルティメットが手札に戻った")
    }
    {
        // e2 動かない1：Lv1 では発火しない
        const s = makeBaseState("attack", "p1")
        putSpirit(s, "p1", "BS48-053", 1) // Lv1
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        putUltimate(s, "p2", ULT_C4, 1)
        s.players.p1.hand = [IRIS_FIELD]
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
        resolveAllChoices(s, true)
        assert(s.players.p2.field.ultimates.length === 1, "BS48-053-e2: Lv1 では手札に戻らない")
    }
    {
        // e2 動かない2：メインステップでは発火しない
        const s = makeBaseState("main", "p1")
        putSpirit(s, "p1", "BS48-053", 2) // Lv2
        putSpirit(s, "p2", VANILLA_RED, 1)
        s.players.p1.hand = [AZALEA, IRIS_FIELD]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p1.field.magics.length === 1, "BS48-053-e2: メインステップでマジックを置いた")
        assert(s.players.p2.field.spirits.length === 1, "BS48-053-e2: メインステップでは発火しない")
    }

    // =========================================================================
    // 6. BS48-X08（創界神ブラフマー）
    // =========================================================================
    console.log("--- 6. BS48-X08（創界神ブラフマー） ---")
    {
        // e1 働く：赤軽減シンボルとして扱う
        const s = makeBaseState("main", "p1")
        putGw(s, "p1", "BS48-X08", 0)
        const redRed = countSymbols(s.players.p1, ["red"], true, false, getCard("BS48-008"))
        assert(redRed === 1, `BS48-X08-e1: 赤軽減シンボルが1個ある（実値=${redRed}）`)
    }
    {
        // e2 働く：【転神：2】自分のアタックステップのフラッシュでBP3000転神
        const s = makeBaseState("attack", "p1")
        const gw = putGw(s, "p1", "BS48-X08", 2)
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-X08-e2" })
        assert(err === null, `BS48-X08-e2: 【転神：2】発揮成功（err=${err}）`)
        assert(isTenshin(gw), "BS48-X08-e2: 転神状態になった")
        assert(effectiveBp(s, "p1", gw) === 3000, `BS48-X08-e2: BP3000 になる（実値=${effectiveBp(s, "p1", gw)}）`)
        assert(gw.cores === 0, "BS48-X08-e2: コア2個がボイドに置かれた")
    }
    {
        // e2 動かない：相手アタックステップ・コア1個では使えない
        const s = makeBaseState("attack", "p2")
        const gw = putGw(s, "p1", "BS48-X08", 4)
        const foe = putSpirit(s, "p2", VANILLA_RED, 1)
        enterFlashWithAttack(s, "p2", foe.instanceId)
        assert(validateActivateAbility(s, "p1", gw.instanceId, "BS48-X08-e2") !== null, "BS48-X08-e2: 相手アタックステップでは使えない")
        // コア1個
        const s2 = makeBaseState("attack", "p1")
        const gw2 = putGw(s2, "p1", "BS48-X08", 1)
        const atk2 = putSpirit(s2, "p1", VANILLA_RED, 1)
        enterFlashWithAttack(s2, "p1", atk2.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        assert(validateActivateAbility(s2, "p1", gw2.instanceId, "BS48-X08-e2") !== null, "BS48-X08-e2: コア1個では使えない")
    }
    {
        // e3 働く1：Lv2【神技：2】手札から「創造」カードを通常コスト支払って召喚
        const s = makeBaseState("attack", "p1")
        const gw = putGw(s, "p1", "BS48-X08", 4) // Lv2
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        s.players.p1.hand = [TEST_SOZO_SPIRIT]
        s.players.p1.reserve = 5
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-X08-e3" })
        assert(err === null, `BS48-X08-e3: 手札からの【神技：2】発揮成功（err=${err}）`)
        resolveAllChoices(s, true)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_SOZO_SPIRIT), "BS48-X08-e3: 手札から創造カードが召喚された")
        assert(s.players.p1.reserve < 5, "BS48-X08-e3: 通常コストが支払われている")
        assert(gw.cores === 2, "BS48-X08-e3: 創界神のコア2個がボイドに置かれた")
    }
    {
        // e3 働く2（Q22973）：相手の光速神王オデュッセイバー（手元使用禁止）がいても手元の「創造」カードを召喚できる
        const s = makeBaseState("attack", "p1")
        const gw = putGw(s, "p1", "BS48-X08", 4) // Lv2
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        putSpirit(s, "p2", ODYSSEIVER, 2) // 相手の手元使用禁止
        s.players.p1.tegamoto = [TEST_SOZO_SPIRIT]
        s.players.p1.reserve = 5
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-X08-e3" })
        assert(err === null, `BS48-X08-e3: 手元からの【神技：2】発揮成功（Q22973, err=${err}）`)
        resolveAllChoices(s, true)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TEST_SOZO_SPIRIT), "BS48-X08-e3: 手元使用禁止下でも手元から創造カードを召喚できる（Q22973）")
    }
    {
        // e3 動かない：Lv1（コア1個）／対象外カードのみ
        const s = makeBaseState("attack", "p1")
        const gw = putGw(s, "p1", "BS48-X08", 1) // Lv1（Lv2はコア2個）
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        s.players.p1.hand = [TEST_SOZO_SPIRIT]
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        assert(validateActivateAbility(s, "p1", gw.instanceId, "BS48-X08-e3") !== null, "BS48-X08-e3: Lv1 では使えない")

        const s2 = makeBaseState("attack", "p1")
        const gw2 = putGw(s2, "p1", "BS48-X08", 4) // Lv2
        const atk2 = putSpirit(s2, "p1", VANILLA_RED, 1)
        s2.players.p1.hand = [VANILLA_RED] // 創造なし
        enterFlashWithAttack(s2, "p1", atk2.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        handleAction(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BS48-X08-e3" })
        resolveAllChoices(s2, true)
        assert(s2.players.p1.field.spirits.length === 1, "BS48-X08-e3: 創造を持たないカードは召喚されない")
    }

    // =========================================================================
    // 7. BS48-X09（破壊の創界神シヴァ）
    // =========================================================================
    console.log("--- 7. BS48-X09（破壊の創界神シヴァ） ---")
    {
        // e1 働く：紫軽減シンボルとして扱う
        const s = makeBaseState("main", "p1")
        putGw(s, "p1", "BS48-X09", 0)
        const purpleRed = countSymbols(s.players.p1, ["purple"], true, false, getCard("BS48-017"))
        assert(purpleRed === 1, `BS48-X09-e1: 紫軽減シンボルが1個ある（実値=${purpleRed}）`)
    }
    {
        // e2 働く：【転神：2】自分のアタックステップのフラッシュでBP3000転神
        const s = makeBaseState("attack", "p1")
        const gw = putGw(s, "p1", "BS48-X09", 2)
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-X09-e2" })
        assert(err === null, `BS48-X09-e2: 【転神：2】発揮成功（err=${err}）`)
        assert(isTenshin(gw) && effectiveBp(s, "p1", gw) === 3000, "BS48-X09-e2: BP3000 転神になった")
    }
    {
        // e3 働く：Lv2【神域】ターン1回、手札1枚を裏向き手元→コア3個以下の相手スピリット/アルティメット破壊
        const s = makeBaseState("attack", "p1")
        const gw = putGw(s, "p1", "BS48-X09", 4) // Lv2
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        const foeUlt = putUltimate(s, "p2", ULT_C4, 3)
        putSpirit(s, "p2", VANILLA_RED, 4) // コア4個は対象外
        s.players.p1.hand = [VANILLA_RED, VANILLA_RED]
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-X09-e3" })
        assert(err === null, `BS48-X09-e3: 【神域】発揮成功（err=${err}）`)
        resolveAllChoices(s, true)
        assert(s.players.p1.tegamotoFaceDown.length === 1, "BS48-X09-e3: 手札1枚が裏向きで手元に置かれた")
        assert(s.players.p2.field.ultimates.length === 0 && s.players.p2.trashCards.includes(foeUlt.cardId), "BS48-X09-e3: コア3個の相手アルティメットが破壊された")
        assert(s.players.p2.field.spirits.length === 1, "BS48-X09-e3: コア4個の相手スピリットは破壊されない")
        // 同じターン2回目は使えない
        handleAction(s, "p2", { type: "pass" })
        assert(validateActivateAbility(s, "p1", gw.instanceId, "BS48-X09-e3") !== null, "BS48-X09-e3: ターンに1回なので2回目は使えない")
    }
    {
        // e3 動かない：手札0枚／Lv1
        const s = makeBaseState("attack", "p1")
        const gw = putGw(s, "p1", "BS48-X09", 4) // Lv2
        const attacker = putSpirit(s, "p1", VANILLA_RED, 1)
        putSpirit(s, "p2", VANILLA_RED, 2)
        s.players.p1.hand = [] // 手札0枚
        enterFlashWithAttack(s, "p1", attacker.instanceId)
        handleAction(s, "p2", { type: "pass" })
        assert(validateActivateAbility(s, "p1", gw.instanceId, "BS48-X09-e3") !== null, "BS48-X09-e3: 手札0枚なら使えない")

        const s2 = makeBaseState("attack", "p1")
        const gw2 = putGw(s2, "p1", "BS48-X09", 3) // Lv1
        const atk2 = putSpirit(s2, "p1", VANILLA_RED, 1)
        putSpirit(s2, "p2", VANILLA_RED, 2)
        s2.players.p1.hand = [VANILLA_RED]
        enterFlashWithAttack(s2, "p1", atk2.instanceId)
        handleAction(s2, "p2", { type: "pass" })
        assert(validateActivateAbility(s2, "p1", gw2.instanceId, "BS48-X09-e3") !== null, "BS48-X09-e3: Lv1 では使えない")
    }

    // =========================================================================
    // 8. SD48-011（神拳甲ガンドレット）
    // =========================================================================
    console.log("--- 8. SD48-011（神拳甲ガンドレット） ---")
    {
        // e1 働く：召喚時 BP5000以下の相手スピリット破壊
        const s = makeBaseState("main", "p1")
        const foe4k = putSpirit(s, "p2", TEST_SPIRIT_C4_BP4K, 1)
        putSpirit(s, "p2", TEST_SPIRIT_C4_BP6K, 1)
        s.players.p1.hand = ["SD48-011"]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === foe4k.instanceId), "SD48-011-e1: BP4000 スピリットが破壊された")
        assert(s.players.p2.field.spirits.length === 1, "SD48-011-e1: BP6000 スピリットは破壊されない")
    }
    {
        // e1 動かない：BP6000 スピリットと BP4000 アルティメットしかいないときは破壊しない
        const s = makeBaseState("main", "p1")
        putSpirit(s, "p2", TEST_SPIRIT_C4_BP6K, 1)
        putUltimate(s, "p2", TEST_ULT_BP4K, 1)
        s.players.p1.hand = ["SD48-011"]
        handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        resolveAllChoices(s, true)
        assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.ultimates.length === 1, "SD48-011-e1: BP5000超やアルティメットは破壊されない")
    }
    {
        // 合体条件：コスト4以上スピリット＆創界神ネクサスに合体可、コスト3以下には不可
        const s = makeBaseState("main", "p1")
        const c3 = putSpirit(s, "p1", TEST_SPIRIT_C3, 1)
        const c4 = putSpirit(s, "p1", TEST_SPIRIT_C4_BP4K, 1)
        const gw = putGw(s, "p1", "BS48-X08", 0)
        const cands = braveCombineCandidates(s, "p1", "SD48-011")
        assert(cands.includes(c4.instanceId), "SD48-011: コスト4以上スピリットに合体できる")
        assert(cands.includes(gw.instanceId), "SD48-011: 自分の創界神ネクサスに合体できる")
        assert(!cands.includes(c3.instanceId), "SD48-011: コスト3以下スピリットには合体できない")
    }

    // =========================================================================
    // 9. SD48-012（神環杖リガ・シャクティ）
    // =========================================================================
    console.log("--- 9. SD48-012（神環杖リガ・シャクティ） ---")
    {
        // e1 働く：【スピリット合体中】相手スピリットのアタックで回復
        const s = makeBaseState("attack", "p2")
        const host = putSpirit(s, "p1", TEST_SPIRIT_C3, 1, true) // 疲労
        combineBrave(s, "p1", host, "SD48-012")
        const foe = putSpirit(s, "p2", VANILLA_RED, 1)
        handleAction(s, "p2", { type: "attack", instanceId: foe.instanceId })
        resolveAllChoices(s, true)
        assert(host.isRested === false, "SD48-012-e1: 相手スピリットのアタックで合体スピリットが回復する")
    }
    {
        // e1 動かない：相手アルティメットのアタックでは回復しない
        const s = makeBaseState("attack", "p2")
        const host = putSpirit(s, "p1", TEST_SPIRIT_C3, 1, true)
        combineBrave(s, "p1", host, "SD48-012")
        const foeUlt = putUltimate(s, "p2", ULT_C4, 1)
        handleAction(s, "p2", { type: "attack", instanceId: foeUlt.instanceId })
        resolveAllChoices(s, true)
        assert(host.isRested === true, "SD48-012-e1: 相手アルティメットのアタックでは回復しない")
    }
    {
        // e2 働く：【ネクサス合体中】【神技：2】相手アタックステップのフラッシュで合体先創界神のコア2個を払い自分スピリット1体回復
        const s = makeBaseState("attack", "p2")
        const gw = putGw(s, "p1", "BS48-X08", 2)
        const brave = combineBrave(s, "p1", gw, "SD48-012")
        const tired = putSpirit(s, "p1", VANILLA_RED, 1, true)
        const foe = putSpirit(s, "p2", VANILLA_RED, 1)
        enterFlashWithAttack(s, "p2", foe.instanceId)
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "SD48-012-e2" })
        assert(err === null, `SD48-012-e2: ネクサス合体中の【神技：2】発揮成功（brave=${brave.instanceId}, err=${err}）`)
        resolveAllChoices(s, true)
        assert(gw.cores === 0, "SD48-012-e2: 合体している創界神ネクサスからコア2個を払った")
        assert(tired.isRested === false, "SD48-012-e2: 自分のスピリット1体が回復した")
    }
    {
        // e2 動かない：自分のアタックステップ／スピリット合体中／コア1個
        const sOwn = makeBaseState("attack", "p1")
        const gwOwn = putGw(sOwn, "p1", "BS48-X08", 4)
        const brOwn = combineBrave(sOwn, "p1", gwOwn, "SD48-012")
        const atkOwn = putSpirit(sOwn, "p1", VANILLA_RED, 1)
        enterFlashWithAttack(sOwn, "p1", atkOwn.instanceId)
        handleAction(sOwn, "p2", { type: "pass" })
        assert(validateActivateAbility(sOwn, "p1", brOwn.instanceId, "SD48-012-e2") !== null, "SD48-012-e2: 自分のアタックステップでは使えない")

        const sSp = makeBaseState("attack", "p2")
        const hostSp = putSpirit(sSp, "p1", TEST_SPIRIT_C3, 3)
        const brSp = combineBrave(sSp, "p1", hostSp, "SD48-012")
        const foeSp = putSpirit(sSp, "p2", VANILLA_RED, 1)
        enterFlashWithAttack(sSp, "p2", foeSp.instanceId)
        assert(validateActivateAbility(sSp, "p1", brSp.instanceId, "SD48-012-e2") !== null, "SD48-012-e2: スピリット合体中では使えない")

        const sLow = makeBaseState("attack", "p2")
        const gwLow = putGw(sLow, "p1", "BS48-X08", 1)
        const brLow = combineBrave(sLow, "p1", gwLow, "SD48-012")
        const foeLow = putSpirit(sLow, "p2", VANILLA_RED, 1)
        enterFlashWithAttack(sLow, "p2", foeLow.instanceId)
        assert(validateActivateAbility(sLow, "p1", brLow.instanceId, "SD48-012-e2") !== null, "SD48-012-e2: 創界神のコア1個では使えない")
    }

    // =========================================================================
    // 10. SD48-X03（創界神ブラフマー）
    // =========================================================================
    console.log("--- 10. SD48-X03（創界神ブラフマー） ---")
    {
        // e1 働く：自分のアタックステップ開始時に任意でコア2個ボイド→ターン終了までBP5000転神
        const s = makeBaseState("main", "p1")
        const gw = putGw(s, "p1", "SD48-X03", 2)
        handleAction(s, "p1", { type: "nextPhase" })
        resolveAllChoices(s, true)
        assert(s.phase === "attack", "SD48-X03-e1: アタックステップに入った")
        assert(isTenshin(gw), "SD48-X03-e1: 【転神：2】が発揮した")
        assert(effectiveBp(s, "p1", gw) === 5000, `SD48-X03-e1: BP5000 になる（実値=${effectiveBp(s, "p1", gw)}）`)
        assert(gw.cores === 0, "SD48-X03-e1: コア2個をボイドに置いた")
    }
    {
        // e1 動かない：任意を断る／コア1個
        const sDecl = makeBaseState("main", "p1")
        const gwDecl = putGw(sDecl, "p1", "SD48-X03", 2)
        handleAction(sDecl, "p1", { type: "nextPhase" })
        resolveAllChoices(sDecl, false)
        assert(!isTenshin(gwDecl) && gwDecl.cores === 2, "SD48-X03-e1: 任意を断ると転神せずコアも減らない")

        const sLow = makeBaseState("main", "p1")
        const gwLow = putGw(sLow, "p1", "SD48-X03", 1)
        handleAction(sLow, "p1", { type: "nextPhase" })
        resolveAllChoices(sLow, true)
        assert(!isTenshin(gwLow) && gwLow.cores === 1, "SD48-X03-e1: コア1個では転神できない")
    }
    {
        // e2 働く1：Lv2【神域】合体している自分のスピリットがアタック中、絶甲氷盾でアタックステップが終了しない
        const s = makeBaseState("attack", "p1")
        putGw(s, "p1", "SD48-X03", 4) // Lv2
        const host = putSpirit(s, "p1", TEST_SPIRIT_C4_BP4K, 1)
        combineBrave(s, "p1", host, "SD48-011")
        s.players.p2.hand = [ZEKOU]
        enterFlashWithAttack(s, "p1", host.instanceId)
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        resolveAllChoices(s, true)
        assert(s.phase === "attack", `SD48-X03-e2: 合体スピリットアタック中は絶甲氷盾でアタックステップが終了しない（phase=${s.phase}）`)
    }
    {
        // e2 働く2（Q24239）：【転神】して合体している創界神ネクサス自身のアタックでもアタックステップ終了を防ぐ
        const s = makeBaseState("main", "p1")
        const gw = putGw(s, "p1", "SD48-X03", 6) // 転神2個払って残り4個＝Lv2維持
        combineBrave(s, "p1", gw, "SD48-011")
        s.players.p2.hand = [ZEKOU]
        handleAction(s, "p1", { type: "nextPhase" })
        resolveAllChoices(s, true)
        assert(isTenshin(gw) && gw.cores === 4, "SD48-X03-e2: 転神後もLv2維持（Q24239）")
        handleAction(s, "p1", { type: "attack", instanceId: gw.instanceId })
        resolveAllChoices(s, true)
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        resolveAllChoices(s, true)
        assert(s.phase === "attack", `SD48-X03-e2: 転神＋合体創界神のアタックでも絶甲氷盾でアタックステップが終了しない（Q24239, phase=${s.phase}）`)
    }
    {
        // e2 動かない1：合体していないスピリットのアタックでは絶甲氷盾でアタックステップが終了する
        const s = makeBaseState("attack", "p1")
        putGw(s, "p1", "SD48-X03", 4) // Lv2
        const solo = putSpirit(s, "p1", TEST_SPIRIT_C4_BP4K, 1)
        s.players.p2.hand = [ZEKOU]
        enterFlashWithAttack(s, "p1", solo.instanceId)
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        resolveAllChoices(s, true)
        assert(s.phase !== "attack", `SD48-X03-e2: 非合体スピリットのアタックではアタックステップが終了する（phase=${s.phase}）`)
    }
    {
        // e2 動かない2：Lv1（コア3個）では合体スピリットがアタックしてもアタックステップが終了する
        const s = makeBaseState("attack", "p1")
        putGw(s, "p1", "SD48-X03", 3) // Lv1
        const host = putSpirit(s, "p1", TEST_SPIRIT_C4_BP4K, 1)
        combineBrave(s, "p1", host, "SD48-011")
        s.players.p2.hand = [ZEKOU]
        enterFlashWithAttack(s, "p1", host.instanceId)
        handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        handleAction(s, "p1", { type: "pass" })
        handleAction(s, "p2", { type: "pass" })
        handleAction(s, "p2", { type: "takeLife" })
        resolveAllChoices(s, true)
        assert(s.phase !== "attack", `SD48-X03-e2: Lv1 では絶甲氷盾でアタックステップが終了する（phase=${s.phase}）`)
    }

    console.log("part2193 完了")
} finally {
    unregisterTestCards()
}
