// smoke パート2484（CB15 u01 15枚 ＋ 部品 C15A-1・C15A-5・C15A-6）
// 設計: docs/design/TENSEI_PLAN_CB15A.md / docs/design/TENSEI_PARTS_CB15A.md / docs/design/CB15_QA.md
import {
    act,
    assert,
    createGame,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    runTurnStart,
    type GameState,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData, GameAction, PlayerId } from "../../server/src/type"
import { effectiveCost } from "../../shared/cost"
import { effectiveBp } from "../../shared/rules/bp"
import { canBlock } from "../../shared/block"
import { directAttackFilter } from "../../shared/rules/activation"
import { deckCopyLimit } from "../../shared/deckLimit"

// 対象 15 枚
const C001 = "CB15-001" // 仮面ライダーウィザード フレイムスタイル
const C002 = "CB15-002" // 仮面ライダー龍騎 ブランク体
const C003 = "CB15-003" // 仮面ライダーウィザード フレイムドラゴン
const C005 = "CB15-005" // ヒート・ドーパント
const C006 = "CB15-006" // ベローサマギア
const C007 = "CB15-007" // ルナ・ドーパント
const C008 = "CB15-008" // 仮面ライダー迅 フライングファルコン ［2］
const C009 = "CB15-009" // トリガー・ドーパント
const C010 = "CB15-010" // メタル・ドーパント
const C011 = "CB15-011" // 仮面ライダーゴースト リョウマ魂
const C012 = "CB15-012" // ドードーマギア
const C013 = "CB15-013" // 仮面ライダー雷
const C014 = "CB15-014" // 仮面ライダー亡
const C015 = "CB15-015" // ホッパー・ドーパント
const C016 = "CB15-016" // 仮面ライダーダークゴースト

// 実在補助カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・コスト4・BP4000以下破壊）

// テスト用補助カード
const T_ETERNAL = "TEST-2484-ETERNAL"
const T_ETERNAL_OTHER = "TEST-2484-OTHER-COREREM"
const T_WIZ_GREEN = "TEST-2484-WIZ-GREEN"
const T_WIZ_YELLOW = "TEST-2484-WIZ-YELLOW"
const T_VENT_MAGIC = "TEST-2484-VENT"
const T_ARK_NEXUS = "TEST-2484-ARK"
const T_JIN_BURNING = "TEST-2484-JIN-BURNING"
const T_DODO_KAI = "TEST-2484-DODO-KAI"
const T_VULCAN = "TEST-2484-VULCAN"
const T_KAICHU = "TEST-2484-KAICHU"
const T_EXHAUST_MAGIC = "TEST-2484-EXHAUST"
const T_BOUNCE_MAGIC = "TEST-2484-BOUNCE"
const T_LIFE_BURST = "TEST-2484-BURST"
const T_YELLOW_SYM = "TEST-2484-YELLOW-SYM"
const T_BIG_SPIRIT = "TEST-2484-BIG"

const TEST_CARDS: CardData[] = [
    {
        cardId: T_ETERNAL,
        name: "仮面ライダーエターナル",
        type: "spirit",
        colors: ["purple"],
        cost: 6,
        reduction: ["purple", "purple", "purple"],
        family: ["仮面", "冥主"],
        levels: [{ level: 1, cores: 1, bp: 6000 }, { level: 2, cores: 3, bp: 10000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "Lv1『このスピリットのアタック時』相手のスピリットのコア1個をリザーブに置く。",
        effects: [
            {
                id: "T2484-ETERNAL-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1, 2],
                optional: false,
                action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1 },
            },
        ],
    },
    {
        cardId: T_ETERNAL_OTHER,
        name: "テスト紫スピリット",
        type: "spirit",
        colors: ["purple"],
        cost: 3,
        reduction: [],
        family: ["冥主"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "Lv1『このスピリットのアタック時』相手のスピリットのコア1個をリザーブに置く。",
        effects: [
            {
                id: "T2484-OTHER-e1",
                kind: "triggered",
                trigger: "onAttack",
                levels: [1],
                optional: false,
                action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1 },
            },
        ],
    },
    {
        cardId: T_WIZ_GREEN,
        name: "仮面ライダーウィザード ハリケーンスタイル",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["仮面", "導魔"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_WIZ_YELLOW,
        name: "仮面ライダーウィザード ランドスタイル",
        type: "spirit",
        colors: ["yellow"],
        cost: 3,
        reduction: [],
        family: ["仮面", "導魔"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_VENT_MAGIC,
        name: "テストベント",
        type: "magic",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：1ドロー。",
        effects: [{ id: "T2484-VENT-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }],
    },
    {
        cardId: T_ARK_NEXUS,
        name: "衛星アーク",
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
        cardId: T_JIN_BURNING,
        name: "仮面ライダー迅 バーニングファルコン",
        type: "spirit",
        colors: ["red", "purple"],
        cost: 6,
        reduction: [],
        family: ["仮面", "冥主"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_DODO_KAI,
        name: "ドードーマギア改",
        type: "spirit",
        colors: ["purple"],
        cost: 5,
        reduction: [],
        family: ["冥主", "機人"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["purple"],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_VULCAN,
        name: "仮面ライダーバルカン テスト",
        type: "spirit",
        colors: ["green"],
        cost: 3,
        reduction: [],
        family: ["仮面"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_KAICHU,
        name: "テスト怪虫",
        type: "spirit",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: ["怪虫"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_EXHAUST_MAGIC,
        name: "テスト疲労マジック",
        type: "magic",
        colors: ["green"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を疲労させる。",
        effects: [{ id: "T2484-EXH-e1", kind: "magic", timing: "flash", action: { type: "exhaust", count: 1, filter: { kinds: ["spirit"] } } }],
    },
    {
        cardId: T_BOUNCE_MAGIC,
        name: "テストバウンスマジック",
        type: "magic",
        colors: ["white"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "フラッシュ：相手のスピリット1体を手札に戻す。",
        effects: [{ id: "T2484-BNC-e1", kind: "magic", timing: "flash", action: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } } }],
    },
    {
        cardId: T_LIFE_BURST,
        name: "テストライフ減少バースト",
        type: "magic",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "【バースト：自分のライフ減少後】1ドロー。",
        effects: [
            {
                id: "T2484-BRST-e1",
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_YELLOW_SYM,
        name: "テスト黄シンボル",
        type: "spirit",
        colors: ["yellow"],
        cost: 1,
        reduction: [],
        family: ["想獣"],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_BIG_SPIRIT,
        name: "テスト大型スピリット",
        type: "spirit",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
]

for (const c of TEST_CARDS) {
    if (!CARD_DB.has(c.cardId)) CARD_DB.set(c.cardId, c)
}

function makeState(turnPlayer: PlayerId = "p1", interactive = true): GameState {
    const s = createGame("part2484", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = interactive
    s.turn = 2
    s.phase = "main"
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function resolveAll(s: GameState, picker: (s: GameState) => Omit<Extract<GameAction, { type: "resolveChoice" }>, "type">): void {
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pid = s.pendingChoice.pid
        const err = handleAction(s, pid, { type: "resolveChoice", ...picker(s) })
        if (err !== null) assert(false, `resolveChoice failed (kind=${s.pendingChoice?.kind}, prompt=${s.pendingChoice?.prompt}): ${err}`)
    }
    if (s.pendingChoice !== null) assert(false, `pendingChoice did not clear after 20 steps: ${s.pendingChoice.kind} ${s.pendingChoice.prompt}`)
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 10 && s.isFlashTiming && s.battle; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function pickYesOrFirst(s: GameState): Omit<Extract<GameAction, { type: "resolveChoice" }>, "type"> {
    const c = s.pendingChoice!
    if (c.kind === "option") return { option: c.options![0]! }
    if (c.kind === "card") return { cardIndex: c.cardIndices?.[0] ?? 0 }
    if (c.kind === "target") return { instanceId: c.candidates[0]! }
    return {}
}

// =========================================================================
// 1. CB15-001 仮面ライダーウィザード フレイムスタイル
// =========================================================================
{
    const s = makeState("p1", true)
    putOnField(s, "p1", T_YELLOW_SYM, 1)
    assert(effectiveCost(s, "p1", getCard(C001)) === 2, "CB15-001: 黄シンボル1つでコスト3→2")

    // フラッシュマジック使用→BP3000以下破壊→1コスト払って召喚→召喚時オープンで色違い仮面+導魔を手元へ
    const oppWeak = putOnField(s, "p2", VANILLA, 1) // BP2000
    putOnField(s, "p2", T_BIG_SPIRIT, 1) // BP8000（対象外）
    const atk = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C001]
    s.players.p1.deck = [T_WIZ_GREEN, T_WIZ_YELLOW, VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option" && c.options?.includes("召喚する")) return { option: "召喚する" }
        return pickYesOrFirst(st)
    })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "CB15-001: BP3000以下を破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C001), "CB15-001: 効果発揮後1コスト支払って召喚")
    assert(s.players.p1.tegamoto.includes(T_WIZ_GREEN) && s.players.p1.tegamoto.includes(T_WIZ_YELLOW), "CB15-001: 召喚時オープンで色違い仮面+導魔を手元へ")
    assert(s.players.p1.trashCards.includes(VANILLA), "CB15-001: 残ったカードは破棄")

    // 召喚を断るとトラッシュへ
    const s2 = makeState("p1", true)
    const atk2 = putOnField(s2, "p1", VANILLA, 1)
    putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [C001]
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s2, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option" && c.options?.includes("トラッシュに置く")) return { option: "トラッシュに置く" }
        return pickYesOrFirst(st)
    })
    assert(s2.players.p1.trashCards.includes(C001) && !s2.players.p1.field.spirits.some((sp) => sp.cardId === C001), "CB15-001: 召喚を断るとトラッシュへ")
}

// =========================================================================
// 2. CB15-002 仮面ライダー龍騎 ブランク体
// =========================================================================
{
    const s = makeState("p1", true)
    s.players.p1.hand = [C002, C002]
    s.players.p1.deck = [C002, T_VENT_MAGIC, VANILLA, C002, T_VENT_MAGIC, VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 2 })
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.hand.includes(T_VENT_MAGIC), "CB15-002: 召喚時オープンでベントマジックを手札へ")
    assert(s.players.p1.trashCards.includes(VANILLA), "CB15-002: 残りは破棄")

    // 同名ターン1回で2体目の召喚時は発揮しない
    const deckBefore = s.players.p1.deck.length
    const idx2 = s.players.p1.hand.indexOf(C002)
    act(s, "p1", { type: "summon", handIndex: idx2, cores: 1 })
    assert(!s.pendingChoice && s.players.p1.deck.length === deckBefore, "CB15-002: 同名ターン1回で2体目の召喚時は発揮しない")

    // Lv2 アタック時 BP+5000 (4000 -> 9000)、ブロックされたとき BP-5000 (9000 -> 4000)
    const ryuki = s.players.p1.field.spirits.find((sp) => sp.cores === 2)!
    const oppBlocker = putOnField(s, "p2", T_BIG_SPIRIT, 1) // BP8000
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: ryuki.instanceId })
    assert(effectiveBp(s, "p1", ryuki) === 9000, `CB15-002: Lv2アタック時 BP+5000 で9000 (実際=${effectiveBp(s, "p1", ryuki)})`)
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(effectiveBp(s, "p1", ryuki) === 4000, `CB15-002: ブロックされたとき BP-5000 で4000 (実際=${effectiveBp(s, "p1", ryuki)})`)
}

// =========================================================================
// 3. CB15-003 仮面ライダーウィザード フレイムドラゴン（部品 C15A-1）
// =========================================================================
{
    const s = makeState("p1", true)
    putOnField(s, "p1", T_YELLOW_SYM, 1)
    assert(effectiveCost(s, "p1", getCard(C003)) === 4, "CB15-003: 黄シンボル1つでコスト5→4")

    // メインマジック：2ドロー後、疲労状態の仮面+導魔スピリットと「同じ状態（疲労）」で入れ替え
    const target = putOnField(s, "p1", T_WIZ_GREEN, 3)
    target.isRested = true
    const nonMatch = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.hand = [C003]
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option" && c.options?.includes("入れ替える")) return { option: "入れ替える" }
        return pickYesOrFirst(st)
    })
    assert(target.cardId === C003, "CB15-003(C15A-1): 仮面+導魔スピリットと入れ替わった")
    assert(target.isRested === true, "CB15-003(C15A-1): 同じ状態（疲労）を維持")
    assert(target.cores === 3, "CB15-003(C15A-1): コアを引き継ぐ")
    assert(s.players.p1.hand.includes(T_WIZ_GREEN), "CB15-003(C15A-1): 元のスピリットが手札に戻る")
    assert(s.players.p1.hand.length === handBefore - 1 + 2 + 1, "CB15-003: 2ドロー＋手札戻しで手札増減が正しい")
    assert(nonMatch.cardId === VANILLA, "CB15-003: 条件外スピリットは変わらない")

    // 入れ替えを断ると破棄
    const s2 = makeState("p1", true)
    const target2 = putOnField(s2, "p1", T_WIZ_GREEN, 2)
    s2.players.p1.hand = [C003]
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    resolveAll(s2, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option" && c.options?.includes("破棄する")) return { option: "破棄する" }
        return pickYesOrFirst(st)
    })
    assert(target2.cardId === T_WIZ_GREEN && s2.players.p1.trashCards.includes(C003), "CB15-003(C15A-1): 破棄を選ぶとトラッシュへ")

    // 候補がいなければ確認なしで破棄
    const s3 = makeState("p1", true)
    putOnField(s3, "p1", VANILLA, 2)
    s3.players.p1.hand = [C003]
    act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(!s3.pendingChoice && s3.players.p1.trashCards.includes(C003), "CB15-003(C15A-1): 対象不在ならそのまま破棄")

    // Lv2 アタック時 BP7000以下破壊
    const s4 = makeState("p1", true)
    const wiz = putOnField(s4, "p1", C003, 2)
    const oppOk = putOnField(s4, "p2", T_JIN_BURNING, 1) // BP7000
    const oppBig = putOnField(s4, "p2", T_BIG_SPIRIT, 1) // BP8000
    s4.phase = "attack"
    act(s4, "p1", { type: "attack", instanceId: wiz.instanceId })
    assert(!s4.players.p2.field.spirits.some((sp) => sp.instanceId === oppOk.instanceId), "CB15-003: Lv2アタック時 BP7000以下破壊")
    assert(s4.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "CB15-003: BP8000は破壊されない")
}

// =========================================================================
// 4. CB15-005 ヒート・ドーパント（部品 C15A-5・C15A-6）
// =========================================================================
{
    // 4-a. トラッシュに異なるドーパント4種 → エターナルのコア除去が相手トラッシュへ
    const s = makeState("p1", true)
    s.players.p1.trashCards = [C005, C007, C009, C010] // 4種
    const eternal = putOnField(s, "p1", T_ETERNAL, 1)
    const other = putOnField(s, "p1", T_ETERNAL_OTHER, 1)
    putOnField(s, "p2", VANILLA, 3)
    const oppResBefore = s.players.p2.reserve
    const oppTrashBefore = s.players.p2.trashCores
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: eternal.instanceId })
    assert(s.players.p2.trashCores === oppTrashBefore + 1 && s.players.p2.reserve === oppResBefore, "CB15-005(C15A-6): 4種あり＋エターナルの効果で相手トラッシュへ")

    // 4-b. エターナル以外の効果ではリザーブへ
    closeFlash(s)
    act(s, "p2", { type: "takeLife" })
    const oppResBefore2 = s.players.p2.reserve
    const oppTrashBefore2 = s.players.p2.trashCores
    act(s, "p1", { type: "attack", instanceId: other.instanceId })
    assert(s.players.p2.reserve === oppResBefore2 + 1 && s.players.p2.trashCores === oppTrashBefore2, "CB15-005(C15A-6): エターナル以外はリザーブへ")

    // 4-c. 同名重複で種類数が3種しか無いときは不成立
    const s2 = makeState("p1", true)
    s2.players.p1.trashCards = [C005, C005, C007, C009] // 4枚だが3種
    const et2 = putOnField(s2, "p1", T_ETERNAL, 1)
    putOnField(s2, "p2", VANILLA, 2)
    const r2 = s2.players.p2.reserve
    const t2 = s2.players.p2.trashCores
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: et2.instanceId })
    assert(s2.players.p2.reserve === r2 + 1 && s2.players.p2.trashCores === t2, "CB15-005(C15A-6): 種類数3種では振り替えない")

    // 4-d. ヒート・ドーパントが場にあるだけ（トラッシュに無い）ときは不成立＋破壊時1ドロー
    const s3 = makeState("p1", true)
    const heat = putOnField(s3, "p1", C005, 1)
    s3.players.p1.trashCards = [C007, C009, C010, C015]
    const et3 = putOnField(s3, "p1", T_ETERNAL, 1)
    putOnField(s3, "p2", VANILLA, 2)
    const r3 = s3.players.p2.reserve
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: et3.instanceId })
    assert(s3.players.p2.reserve === r3 + 1, "CB15-005(C15A-5): 場にある間は発揮しない")

    const handBefore = s3.players.p1.hand.length
    s3.players.p2.hand = [FLAME_DANCE]
    act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s3, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "target" && c.candidates.includes(heat.instanceId)) return { instanceId: heat.instanceId }
        return pickYesOrFirst(st)
    })
    assert(s3.players.p1.hand.length === handBefore + 1, "CB15-005: 破壊時1ドロー")
}

// =========================================================================
// 5. CB15-006 ベローサマギア
// =========================================================================
{
    const s = makeState("p1", true)
    s.players.p1.hand = [C006]
    s.players.p1.trashCards = [C013, VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
    assert(s.players.p1.hand.length === 1, "CB15-006: 召喚時1ドロー")

    const berotha = s.players.p1.field.spirits[0]!
    s.players.p2.hand = [FLAME_DANCE]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: berotha.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.hand.includes(C013), "CB15-006: Lv2破壊時で仮面ライダー雷を回収")
}

// =========================================================================
// 6. CB15-007 ルナ・ドーパント（部品 C15A-5）
// =========================================================================
{
    const s = makeState("p1", true)
    const et = putOnField(s, "p1", T_ETERNAL, 1) // 素BP6000
    const other = putOnField(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", et) === 6000, "CB15-007: トラッシュに無ければBP6000")

    s.players.p1.hand = [C007]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
    assert(s.players.p1.hand.length === 1, "CB15-007: 召喚時1ドロー")
    assert(effectiveBp(s, "p1", et) === 6000, "CB15-007(C15A-5): 場にいる間はBP+1000しない")

    const luna = s.players.p1.field.spirits.find((sp) => sp.cardId === C007)!
    const oppKamen = putOnField(s, "p2", C013, 1)
    putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: luna.instanceId })
    assert(oppKamen.isRested && oppKamen.heavyRested === true, "CB15-007: Lv2アタック時で相手仮面スピリットを重疲労")

    const handBefore = s.players.p1.hand.length
    s.players.p2.hand = [FLAME_DANCE]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "target" && c.candidates.includes(luna.instanceId)) return { instanceId: luna.instanceId }
        return pickYesOrFirst(st)
    })
    assert(s.players.p1.hand.length === handBefore + 1, "CB15-007: 破壊時1ドロー")
    assert(effectiveBp(s, "p1", et) === 7000, `CB15-007(C15A-5): トラッシュにある間エターナルBP+1000 (実際=${effectiveBp(s, "p1", et)})`)
    assert(effectiveBp(s, "p1", other) === 1000, "CB15-007(C15A-5): エターナル以外はBP不変")
}

// =========================================================================
// 7. CB15-008 仮面ライダー迅 フライングファルコン ［2］
// =========================================================================
{
    const s = makeState("p1", true)
    s.players.p1.hand = [C008]
    s.players.p1.deck = [T_ARK_NEXUS, C006, VANILLA, VANILLA]
    s.players.p1.trashCards = [T_JIN_BURNING]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.hand.includes(T_ARK_NEXUS) && s.players.p1.hand.includes(C006), "CB15-008: 召喚時オープンで衛星アークとマギアを手札へ")
    assert(s.players.p1.trashCards.includes(VANILLA), "CB15-008: 残りは破棄")

    const jin = s.players.p1.field.spirits[0]!
    const oppBig = putOnField(s, "p2", T_BIG_SPIRIT, 1) // BP8000
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: jin.instanceId })
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: oppBig.instanceId })
    closeFlash(s)
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === T_JIN_BURNING), "CB15-008: Lv2破壊時でトラッシュからバーニングファルコンを無償召喚")
}

// =========================================================================
// 8. CB15-009 トリガー・ドーパント（部品 C15A-5）
// =========================================================================
{
    const s = makeState("p1", true)
    s.players.p1.hand = [C009]
    s.players.p1.deck = [T_ETERNAL, C005, VANILLA, VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.hand.includes(T_ETERNAL) && s.players.p1.hand.includes(C005), "CB15-009: 召喚時オープンでエターナル＋ドーパントを手札へ")

    // トラッシュにあり＋エターナルアタック中＋相手リザーブ/トラッシュ5個以上 → バースト効果発揮不可（発動宣言してもドロー不発）
    const s2 = makeState("p1", true)
    s2.players.p1.trashCards = [C009]
    const et = putOnField(s2, "p1", T_ETERNAL, 1)
    placeBurst(s2, "p2", T_LIFE_BURST)
    s2.players.p2.soulCore = null
    s2.players.p2.reserve = 2
    s2.players.p2.trashCores = 2 // ライフ1点受けてリザーブ3+トラッシュ2=合計5個
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: et.instanceId })
    closeFlash(s2)
    act(s2, "p2", { type: "takeLife" })
    resolveAll(s2, pickYesOrFirst)
    assert(s2.players.p2.hand.length === 0, "CB15-009(C15A-5): 条件成立時は相手バースト効果を発揮できない（ドロー0枚）")

    // 相手リザーブ/トラッシュ4個以下ならバースト効果を発揮できる（1ドロー）
    const s3 = makeState("p1", true)
    s3.players.p1.trashCards = [C009]
    const et3 = putOnField(s3, "p1", T_ETERNAL, 1)
    placeBurst(s3, "p2", T_LIFE_BURST)
    s3.players.p2.soulCore = null
    s3.players.p2.reserve = 1
    s3.players.p2.trashCores = 2 // ライフ1点受けてリザーブ2+トラッシュ2=合計4個
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: et3.instanceId })
    closeFlash(s3)
    act(s3, "p2", { type: "takeLife" })
    resolveAll(s3, pickYesOrFirst)
    assert(s3.players.p2.hand.length === 1, "CB15-009(C15A-5): 合計4個なら相手バースト効果を発揮できる（1ドロー）")
}

// =========================================================================
// 9. CB15-010 メタル・ドーパント（部品 C15A-5）
// =========================================================================
{
    // 9-a. トラッシュにある間、自分のエターナルは相手の効果で疲労しない
    const s = makeState("p1", true)
    s.players.p1.trashCards = [C010]
    const et = putOnField(s, "p1", T_ETERNAL, 1)
    const dummy = putOnField(s, "p1", VANILLA, 1)
    s.players.p2.hand = [T_EXHAUST_MAGIC]
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!et.isRested, "CB15-010(C15A-5): トラッシュにある間、エターナルは相手の効果で疲労しない")

    // 9-b. 破壊時：相手リザーブ2個をトラッシュへ→0個になったら疲労状態で残る
    const s2 = makeState("p1", true)
    const metal = putOnField(s2, "p1", C010, 1)
    s2.players.p2.soulCore = null
    s2.players.p2.reserve = 2
    s2.players.p2.trashCores = 0
    const oppBig = putOnField(s2, "p2", T_BIG_SPIRIT, 1)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: metal.instanceId })
    closeFlash(s2)
    act(s2, "p2", { type: "block", instanceId: oppBig.instanceId })
    closeFlash(s2)
    assert(s2.players.p2.reserve === 0 && s2.players.p2.trashCores === 2, "CB15-010: 破壊時で相手リザーブ2個をトラッシュへ")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === metal.instanceId && sp.isRested), "CB15-010: リザーブ0個になったので疲労状態で残る")

    // 9-c. リザーブが残る（3→1）ときはフィールドに残らない
    const s3 = makeState("p1", true)
    const metal3 = putOnField(s3, "p1", C010, 1)
    s3.players.p2.soulCore = null
    s3.players.p2.reserve = 3
    const oppBig3 = putOnField(s3, "p2", T_BIG_SPIRIT, 1)
    s3.phase = "attack"
    act(s3, "p1", { type: "attack", instanceId: metal3.instanceId })
    closeFlash(s3)
    act(s3, "p2", { type: "block", instanceId: oppBig3.instanceId })
    closeFlash(s3)
    assert(s3.players.p2.reserve === 1 && !s3.players.p1.field.spirits.some((sp) => sp.instanceId === metal3.instanceId), "CB15-010: リザーブが0にならなければ残らない")
}

// =========================================================================
// 10. CB15-011 仮面ライダーゴースト リョウマ魂
// =========================================================================
{
    const s = makeState("p1", true)
    const target = putOnField(s, "p1", C013, 2) // 仮面・コスト4
    target.isRested = true
    s.players.p1.hand = [C011, C011]
    s.phase = "attack"
    const atk = putOnField(s, "p1", VANILLA, 1)
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s, "p2", { type: "pass" })
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-011-e1" })
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option" && c.options?.includes("入れ替える")) return { option: "入れ替える" }
        return pickYesOrFirst(st)
    })
    assert(s.players.p1.deck.length === deckBefore - 2, "CB15-011: チェンジでデッキ上2枚破棄")
    assert(target.cardId === C011 && !target.isRested, "CB15-011: コスト6以下の仮面スピリットと回復状態で入れ替え")

    // 同名ターン1回で2枚目は使用不可
    const err2 = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB15-011-e1" })
    assert(err2 !== null, "CB15-011: チェンジは同名ターン1回")

    // Lv2：相手の効果で手札に戻る仮面スピリットをトラッシュに置ける
    s.players.p2.hand = [T_BOUNCE_MAGIC]
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "target" && c.candidates.includes(target.instanceId)) return { instanceId: target.instanceId }
        return pickYesOrFirst(st)
    })
    assert(s.players.p1.trashCards.includes(C011), "CB15-011: Lv2効果でバウンスされる仮面スピリットをトラッシュに置いた")
}

// =========================================================================
// 11. CB15-012 ドードーマギア
// =========================================================================
{
    assert(deckCopyLimit(getCard(C012)) === 5, "CB15-012: デッキ上限5枚")
    const s = makeState("p1", true)
    s.players.p1.hand = [C012, T_DODO_KAI]
    s.players.p1.deck = [C008, C006, VANILLA, VANILLA] // 2枚該当
    const opp = putOnField(s, "p2", T_BIG_SPIRIT, 4)
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    resolveAll(s, pickYesOrFirst)
    assert(opp.cores === 2, `CB15-012: 召喚時3枚破棄中2枚該当で相手コア2個除去 (残り=${opp.cores})`)

    const dodo = s.players.p1.field.spirits[0]!
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: dodo.instanceId })
    closeFlash(s)
    act(s, "p2", { type: "block", instanceId: opp.instanceId })
    closeFlash(s)
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === T_DODO_KAI), "CB15-012: 破壊時で手札からドードーマギア改を無償召喚")
}

// =========================================================================
// 12. CB15-013 仮面ライダー雷
// =========================================================================
{
    const s = makeState("p1", true)
    const opp = putOnField(s, "p2", T_BIG_SPIRIT, 4)
    const oppLow = putOnField(s, "p2", VANILLA, 2)
    s.players.p1.hand = [C013]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2維持
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "target" && c.candidates.includes(opp.instanceId)) return { instanceId: opp.instanceId }
        return pickYesOrFirst(st)
    })
    assert(opp.cores === 2, `CB15-013: 召喚時1個＋1コスト払ってさらに1個除去 (残り=${opp.cores})`)

    const ikazuchi = s.players.p1.field.spirits[0]!
    opp.cores = 3
    const daf = directAttackFilter(s, "p1", ikazuchi)
    assert(daf !== null && daf.targetMaxCores === 2, "CB15-013: Lv2効果でコア2個以下への指定アタック条件を持つ")
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: ikazuchi.instanceId, targetSpiritInstanceId: opp.instanceId }) !== null, "CB15-013: コア3個以上の相手は指定アタック不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ikazuchi.instanceId, targetSpiritInstanceId: oppLow.instanceId }) === null, "CB15-013: コア2個以下の相手を指定アタック可")
}

// =========================================================================
// 13. CB15-014 仮面ライダー亡
// =========================================================================
{
    const s = makeState("p1", true)
    assert(effectiveCost(s, "p1", getCard(C014)) === 4, "CB15-014: バルカン不在ならコスト4")
    putOnField(s, "p2", T_VULCAN, 1)
    assert(effectiveCost(s, "p1", getCard(C014)) === 2, "CB15-014: 相手の場にバルカンがいれば軽減2つ満たしコスト2")

    const ownSac = putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p2", T_BIG_SPIRIT, 3)
    s.players.p1.hand = [C014]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "target" && c.candidates.includes(ownSac.instanceId)) return { instanceId: ownSac.instanceId }
        return pickYesOrFirst(st)
    })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ownSac.instanceId), "CB15-014: 他の自スピリットを破壊")
    assert(s.players.p2.field.spirits.length === 1, "CB15-014: 相手が相手スピリット1体を破壊")

    // 同ターンアタック時：e2はターン1回共有で再発揮せず、e3（滅/亡/迅/雷アタック時）でコア1個除去
    const naki = s.players.p1.field.spirits.find((sp) => sp.cardId === C014)!
    const oppRem = s.players.p2.field.spirits[0]!
    oppRem.cores = 3
    putOnField(s, "p1", VANILLA, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: naki.instanceId })
    resolveAll(s, pickYesOrFirst)
    assert(s.players.p1.field.spirits.length === 2, "CB15-014: 同ターンアタック時はターン1回共有で再発揮しない")
    assert(oppRem.cores === 2, `CB15-014: Lv2アタックステップ効果で相手コア1個除去 (残り=${oppRem.cores})`)

    // 別盤面：アタック時に e2b が発揮する（他の自スピリット破壊→相手が相手スピリット破壊）
    const s2 = makeState("p1", true)
    const naki2 = putOnField(s2, "p1", C014, 1) // Lv1
    const ownSac2 = putOnField(s2, "p1", VANILLA, 1)
    putOnField(s2, "p2", T_BIG_SPIRIT, 3)
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: naki2.instanceId })
    resolveAll(s2, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "target" && c.candidates.includes(ownSac2.instanceId)) return { instanceId: ownSac2.instanceId }
        return pickYesOrFirst(st)
    })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === ownSac2.instanceId), "CB15-014: アタック時で他の自スピリットを破壊")
    assert(s2.players.p2.field.spirits.length === 0, "CB15-014: アタック時で相手が相手スピリット1体を破壊")
}

// =========================================================================
// 14. CB15-015 ホッパー・ドーパント
// =========================================================================
{
    const s = makeState("p1", true)
    const oppKaichu = putOnField(s, "p2", T_KAICHU, 1)
    s.players.p1.hand = [C015]
    const resBefore = s.players.p1.reserve
    act(s, "p1", { type: "summon", handIndex: 0, cores: 3, preludeTargets: [{ effectId: "CB15-015-e1", instanceIds: [oppKaichu.instanceId] }] })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppKaichu.instanceId), "CB15-015: 召喚前に怪虫スピリットを破壊")
    assert(s.players.p1.reserve === resBefore - 3 - 3, `CB15-015: コスト3（+維持コア3）で召喚 (消費=${resBefore - s.players.p1.reserve})`)
    assert(s.players.p1.hand.length === 1, "CB15-015: 召喚時1ドロー")

    const hopper = s.players.p1.field.spirits[0]!
    const opp3 = putOnField(s, "p2", VANILLA, 3)
    const opp4 = putOnField(s, "p2", T_BIG_SPIRIT, 4)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: hopper.instanceId })
    closeFlash(s)
    assert(canBlock(s, "p2", opp3, "p1", hopper) !== null, "CB15-015: コア3個以下はブロック不可")
    assert(canBlock(s, "p2", opp4, "p1", hopper) === null, "CB15-015: コア4個以上はブロック可")
}

// =========================================================================
// 15. CB15-016 仮面ライダーダークゴースト
// =========================================================================
{
    const s = makeState("p1", true)
    s.players.p1.trashCards = [C016, C016, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = [VANILLA]
    const opp = putOnField(s, "p2", T_BIG_SPIRIT, 4)

    act(s, "p1", { type: "nextPhase" }) // main -> attack
    assert(s.pendingChoice !== null, "CB15-016: アタックステップ開始時にトラッシュ召喚確認")
    resolveAll(s, (st) => {
        const c = st.pendingChoice!
        if (c.kind === "option" && c.prompt.includes("置くコアの数")) {
            const lv3 = c.options?.find((o) => o.includes("5")) ?? c.options![c.options!.length - 1]!
            return { option: lv3 }
        }
        return pickYesOrFirst(st)
    })
    const dg = s.players.p1.field.spirits.find((sp) => sp.cardId === C016)
    assert(dg !== undefined, "CB15-016: トラッシュから召喚できた")
    assert(s.players.p1.hand.length === 0 && opp.cores === 2, `CB15-016: 召喚時手札1枚破棄→相手コア2個除去 (残り=${opp.cores})`)

    // Lv3 アタック時フラッシュ：トラッシュのスピリット3枚除外で回復
    act(s, "p1", { type: "attack", instanceId: dg!.instanceId })
    assert(dg!.isRested === true, "CB15-016: アタックで疲労")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: dg!.instanceId, effectId: "CB15-016-e3" })
    resolveAll(s, pickYesOrFirst)
    assert(dg!.isRested === false, "CB15-016: Lv3アタック時フラッシュでトラッシュ3枚除外して回復")
    assert(s.players.p1.excludedCards.length === 3, "CB15-016: 除外ゾーンに3枚移動")
}

// runTurnStart チェック
{
    const s = makeState("p1", false)
    runTurnStart(s)
}

console.log("✅ part2484 (CB15-u01 15枚 + C15A-1/C15A-5/C15A-6) すべて通過")
