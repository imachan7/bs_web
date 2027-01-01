// smoke パート2446（BS54 u05：BS54-006/008/012/015/017・F54B-1/2/3/4/7・Q8484/Q8490/Q8494/Q8495）
import {
    assert,
    createGame,
    currentLevel,
    effectiveBp,
    effectiveCost,
    fireStepTriggers,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { addCount } from "../../server/src/logic/count"
import { attachBrave } from "../../server/src/logic/brave"

const REGISTERED_TEMP_IDS: string[] = []
function registerTempCard(card: CardData): string {
    if (!CARD_DB.has(card.cardId)) {
        CARD_DB.set(card.cardId, card)
        REGISTERED_TEMP_IDS.push(card.cardId)
    }
    return card.cardId
}

const C_006 = "BS54-006" // ドラグノ総軍団長（赤・コスト5・起幻/竜人）
const C_008 = "BS54-008" // ドラグノ攻城兵（赤・コスト6・起幻/竜人）
const C_012 = "BS54-012" // 魔法少女ドール†パナシェ†（紫・コスト3・起幻/界渡/呪鬼）
const C_015 = "BS54-015" // ノーリッジスネーク（紫・コスト4・起幻/妖蛇）
const C_017 = "BS54-017" // 紅の公爵エル・フォリオ（紫・コスト6・起幻/夜族）
const C_JERA = "BS46-X02" // 鬼神女王ジェラシックドール（Q8490）
const C_HERA = "BS46-X10" // 創界神ヘラ（Q8490）
const C_ZEKKO = "SD06-016" // 絶甲氷盾（Q8484）
const C_BAARAL = "BS09-017" // 蛇凰神バァラル（Q8494）
const C_ANTI_KYOKA = "BS21-053" // 相手【強化】封じ
const C_RED_NEXUS = "BS07-056" // 隕石落下地点（赤ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// テスト補助用の一時カード（白ネクサス破壊時/残存・赤ネクサス破壊時・紫多色起幻・赤回収・コア除去ブレイヴ）
const WHITE_NEXUS_ON_DESTROY = registerTempCard({
    cardId: "T2446-WNEX",
    name: "白ネクサス検証用",
    type: "nexus",
    nexusKind: "normal",
    colors: ["white"],
    cost: 3,
    reduction: ["white"],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["white"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2446-WNEX-e1",
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 2 },
        },
        {
            id: "T2446-WNEX-e2",
            kind: "reviveOnDestroy",
            levels: [1],
            scope: "self",
            when: { byOpponentEffect: true },
            revived: { rested: true },
        },
    ],
})

const RED_NEXUS_ON_DESTROY = registerTempCard({
    cardId: "T2446-RNEX",
    name: "赤ネクサス検証用",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 3,
    reduction: ["red"],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: "T2446-RNEX-e1",
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 2 },
        },
    ],
})

const PURPLE_RED_KIGEN = registerTempCard({
    cardId: "T2446-PRK",
    name: "紫赤起幻検証用",
    type: "spirit",
    colors: ["purple", "red"],
    cost: 4,
    reduction: ["purple"],
    family: ["起幻"],
    levels: [
        { level: 1, cores: 1, bp: 3000 },
        { level: 2, cores: 3, bp: 6000 },
    ],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const PURPLE_NON_KIGEN = registerTempCard({
    cardId: "T2446-PNK",
    name: "紫非起幻検証用",
    type: "spirit",
    colors: ["purple"],
    cost: 3,
    reduction: ["purple"],
    family: ["呪鬼"],
    levels: [
        { level: 1, cores: 1, bp: 3000 },
        { level: 2, cores: 3, bp: 6000 },
    ],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

const BRAVE_REMOVE_RESERVE = registerTempCard({
    cardId: "T2446-BRV-RES",
    name: "コア除去ブレイヴ検証用",
    type: "brave",
    colors: ["purple"],
    cost: 4,
    reduction: ["purple"],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 4 },
    effect: "",
    effects: [
        {
            id: "T2446-BRV-RES-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: null,
            whileCombined: true,
            optional: false,
            action: {
                type: "removeCores",
                side: "opponent",
                from: ["spirit"],
                to: "reserve",
                target: "one",
                count: 1,
            },
        },
    ],
})

const BRAVE_REMOVE_TRASH = registerTempCard({
    cardId: "T2446-BRV-TRS",
    name: "トラッシュ除去ブレイヴ検証用",
    type: "brave",
    colors: ["purple"],
    cost: 4,
    reduction: ["purple"],
    family: ["起幻"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["purple"],
    flash: false,
    rarity: "C",
    limited: false,
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 4 },
    effect: "",
    effects: [
        {
            id: "T2446-BRV-TRS-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: null,
            whileCombined: true,
            optional: false,
            action: {
                type: "removeCores",
                side: "opponent",
                from: ["spirit"],
                to: "trash",
                target: "one",
                count: 1,
            },
        },
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C_006).name === "ドラグノ総軍団長" && getCard(C_006).cost === 5, "BS54-006確認")
    assert(getCard(C_008).name === "ドラグノ攻城兵" && getCard(C_008).cost === 6, "BS54-008確認")
    assert(getCard(C_012).name === "魔法少女ドール†パナシェ†" && getCard(C_012).cost === 3, "BS54-012確認")
    assert(getCard(C_015).name === "ノーリッジスネーク" && getCard(C_015).cost === 4, "BS54-015確認")
    assert(getCard(C_017).name === "紅の公爵エル・フォリオ" && getCard(C_017).cost === 6, "BS54-017確認")
    assert(getCard(C_JERA).name === "鬼神女王ジェラシックドール", "BS46-X02確認")
    assert(getCard(C_HERA).name === "創界神ヘラ", "BS46-X10確認")
    assert(getCard(C_ZEKKO).name === "絶甲氷盾", "SD06-016確認")
    assert(getCard(C_BAARAL).name === "蛇凰神バァラル", "BS09-017確認")
    assert(getCard(C_RED_NEXUS).name === "隕石落下地点", "BS07-056確認")
    assert(getCard(C_ANTI_KYOKA).type === "spirit", "BS21-053確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1a. BS54-006 (F54B-1): 複数体の『ドラグノ』へ合計2個置いて2枚ドロー＋ソウルコア除外 ===")
{
    const s = game("bs54-006-1a", true)
    const boss = putOnField(s, "p1", C_006, 1)
    const d1 = putOnField(s, "p1", C_008, 1)
    const d2 = putOnField(s, "p1", C_008, 1)
    s.players.p1.trashCores = 4 // 通常コア3個＋ソウルコア1個
    s.players.p1.soulCore = { zone: "trash" }
    const handBefore = s.players.p1.hand.length

    s.phase = "attack"
    fireStepTriggers(s, "attack")
    // 1個目を d1 に置く
    assert(s.pendingChoice !== null, "1a: 1個目の置き先選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: d1.instanceId })
    // 2個目を d2 に置く（合算で2個）
    assert(s.pendingChoice !== null, "1a: 2個目の置き先選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: d2.instanceId })
    // 3個目は任意で終了
    assert(s.pendingChoice !== null, "1a: 3個目の置き先選択が出る")
    handleAction(s, "p1", { type: "resolveChoice" })

    assert(s.pendingChoice === null, "1a: 選択が完了する")
    assert(s.players.p1.soulCore.zone === "trash", "1a: ソウルコアはトラッシュに残る")
    assert(d1.cores === 2 && d2.cores === 2 && boss.cores === 1, "1a: d1・d2に1個ずつ置かれた")
    assert(s.players.p1.hand.length === handBefore + 2, "1a: 2体合算で2個以上なので2枚ドロー")
}

console.log("=== 1b. BS54-006 (F54B-1): 自身への2個＋別ドラグノ1個では条件未満でドローしない ===")
{
    const s = game("bs54-006-1b", true)
    const boss = putOnField(s, "p1", C_006, 1)
    const d1 = putOnField(s, "p1", C_008, 1)
    s.players.p1.trashCores = 3
    const handBefore = s.players.p1.hand.length

    s.phase = "attack"
    fireStepTriggers(s, "attack")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: boss.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", instanceId: boss.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", instanceId: d1.instanceId })

    assert(s.pendingChoice === null, "1b: 選択完了")
    assert(boss.cores === 3 && d1.cores === 2, "1b: 自身2個・d1に1個置かれた")
    assert(s.players.p1.hand.length === handBefore, "1b: 自身は除外されるので合計1個でドローしない")
}

console.log("=== 1c. BS54-006 (F54B-1): ドラグノ以外へ2個置いてもドローしない ===")
{
    const s = game("bs54-006-1c", true)
    putOnField(s, "p1", C_006, 1)
    const other = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.trashCores = 2
    const handBefore = s.players.p1.hand.length

    s.phase = "attack"
    fireStepTriggers(s, "attack")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: other.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", instanceId: other.instanceId })

    assert(s.pendingChoice === null, "1c: 選択完了")
    assert(other.cores === 3, "1c: ロクケラトプスに2個置かれた")
    assert(s.players.p1.hand.length === handBefore, "1c: ドラグノを含まないのでドローしない")
}

console.log("=== 1d. BS54-006 #2: Lv2-3 竜人アタックで1枚ドロー／非竜人・Lv1は不発 ===")
{
    const s = game("bs54-006-1d", false)
    const boss = putOnField(s, "p1", C_006, 3) // Lv2
    const ryujin = putOnField(s, "p1", C_008, 1)
    const nonRyujin = putOnField(s, "p1", VANILLA, 1)
    s.phase = "attack"

    const h0 = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: ryujin.instanceId })
    assert(s.players.p1.hand.length === h0 + 1, "1d: 竜人アタックで1枚ドロー")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })

    const h1 = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: nonRyujin.instanceId })
    assert(s.players.p1.hand.length === h1, "1d: 非竜人アタックではドローしない")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })

    // Lv1 に下げると不発
    boss.cores = 1
    ryujin.isRested = false
    const h2 = s.players.p1.hand.length
    handleAction(s, "p1", { type: "attack", instanceId: ryujin.instanceId })
    assert(s.players.p1.hand.length === h2, "1d: BS54-006 が Lv1 だとドローしない")
}

console.log("=== 2a. BS54-008 #1: 相手ネクサスがある間、手札でコスト4 ===")
{
    const s = game("bs54-008-2a", false)
    s.players.p1.hand.push(C_008)
    putOnField(s, "p1", WHITE_NEXUS_ON_DESTROY, 0) // 自分ネクサスだけではダメ（赤軽減も付かない）
    assert(effectiveCost(s, "p1", getCard(C_008), false, undefined, false, true) === 6, "2a: 相手ネクサス無しではコスト6")
    putOnField(s, "p2", C_RED_NEXUS, 0)
    assert(effectiveCost(s, "p1", getCard(C_008), false, undefined, false, true) === 4, "2a: 相手ネクサス有りではコスト4")
}

console.log("=== 2b. BS54-008 #2 (F54B-2): 白ネクサス破壊時は効果発揮不可＋召喚/アタック共有ターン1回 ===")
{
    const s = game("bs54-008-2b", false)
    putOnField(s, "p2", WHITE_NEXUS_ON_DESTROY, 0)
    const p2HandBefore = s.players.p2.hand.length

    const siege = putOnField(s, "p1", C_008, 1)
    fireSummonTrigger(s, "p1", siege)

    assert(s.players.p2.field.nexuses.length === 0, "2b: 白ネクサスは破壊され残存もしない")
    assert(s.players.p2.hand.length === p2HandBefore, "2b: 白ネクサスの破壊時ドローは発揮されない")

    // 同じターンに2つ目のネクサスを置いてアタックしても共有ターン1回で割れない
    putOnField(s, "p2", WHITE_NEXUS_ON_DESTROY, 0)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: siege.instanceId })
    assert(s.players.p2.field.nexuses.length === 1, "2b: 召喚時と共有のターン1回なのでアタック時は破壊しない")
}

console.log("=== 2c. BS54-008 #2 (F54B-2): 赤ネクサス破壊時は効果発揮を止めない ===")
{
    const s = game("bs54-008-2c", false)
    putOnField(s, "p2", RED_NEXUS_ON_DESTROY, 0)
    const p2HandBefore = s.players.p2.hand.length

    const siege = putOnField(s, "p1", C_008, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: siege.instanceId })

    assert(s.players.p2.field.nexuses.length === 0, "2c: 赤ネクサスは破壊される")
    assert(s.players.p2.hand.length === p2HandBefore + 2, "2c: 赤ネクサスの破壊時2枚ドローは発揮する")
}

console.log("=== 2c-2. BS54-008 #2 (F54B-2): 破壊されても残る効果は、赤ネクサスなら発揮し、白ネクサスなら発揮しない ===")
{
    const RED_NEXUS_REMAINS = registerTempCard({
        ...getCard(RED_NEXUS_ON_DESTROY),
        cardId: "T2446-RNEX-REMAIN",
        name: "赤ネクサス残存検証用",
        effects: [{ id: "T2446-RNEX-REMAIN-e1", kind: "reviveOnDestroy", levels: [1], scope: "self", when: { byOpponentEffect: true }, revived: { rested: true } }],
    })
    for (const [nexus, remains] of [[RED_NEXUS_REMAINS, 1], [WHITE_NEXUS_ON_DESTROY, 0]] as const) {
        const s = game(`bs54-008-2c2-${nexus}`, false)
        putOnField(s, "p2", nexus, 0)
        fireSummonTrigger(s, "p1", putOnField(s, "p1", C_008, 1))
        assert(s.players.p2.field.nexuses.length === remains, `2c-2: ${getCard(nexus).name}は${remains === 1 ? "フィールドに残る" : "残らない"}`)
    }
}

console.log("=== 2d. BS54-008 #3 (Q8484): Lv2 BP+5000 ＆ 赤起幻アタック中は絶甲氷盾で終了不可 ===")
{
    const s = game("bs54-008-2d", false)
    const siege = putOnField(s, "p1", C_008, 3) // Lv2 (BP10000)
    const vanilla = putOnField(s, "p1", VANILLA, 1)
    s.players.p2.hand.push(C_ZEKKO, C_ZEKKO)
    s.phase = "attack"

    // 1回目: BS54-008 自身のアタック中に絶甲氷盾を使用 → 終了しない
    handleAction(s, "p1", { type: "attack", instanceId: siege.instanceId })
    assert(effectiveBp(s, "p1", siege) === 15000, "2d: Lv2アタック時でBP+5000（15000）")
    handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.indexOf(C_ZEKKO), timing: "flash" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.phase === "attack" && s.turnPlayer === "p1", "2d: Q8484 赤起幻アタック中は絶甲氷盾でもアタックステップが終了しない")

    // 2回目: 非起幻の赤スピリット（VANILLA）のアタック中に絶甲氷盾 → 終了する
    handleAction(s, "p1", { type: "attack", instanceId: vanilla.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.indexOf(C_ZEKKO), timing: "flash" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.turnPlayer === "p2" || s.phase !== "attack", "2d: 非起幻アタック中は絶甲氷盾でアタックステップが終了する")
}

console.log("=== 3a/3b. BS54-012 (F54B-3): 紫効果回収をかわりに無償召喚（承諾／辞退） ===")
{
    // 承諾：無償召喚＋召喚時1枚ドロー
    const s = game("bs54-012-3a", true)
    s.players.p1.trashCards.push(C_012)
    const handBefore = s.players.p1.hand.length
    resolveAction(
        s,
        "p1",
        null,
        { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: "魔法少女ドール†パナシェ†" } },
        undefined,
        ["purple"],
        "magic",
    )
    assert(s.pendingChoice !== null, "3a: 回収か置換召喚の選択が出る")
    if (s.pendingChoice?.kind === "card") {
        handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    }
    assert(s.pendingChoice?.options?.includes("召喚する") === true, "3a: 無償召喚するか確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    // 対話時は召喚時のコア置き元選択が出る場合があるので解決する
    while (s.pendingChoice !== null) {
        if (s.pendingChoice.kind === "option" && s.pendingChoice.options === undefined) {
            handleAction(s, "p1", { type: "resolveChoice", paySources: [] })
        } else if (s.pendingChoice.options !== undefined && s.pendingChoice.options.length > 0) {
            handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0]! })
        } else {
            break
        }
    }

    assert(s.players.p1.field.spirits.some((x) => x.cardId === C_012), "3a: パナシェがフィールドに召喚された")
    assert(!s.players.p1.hand.includes(C_012), "3a: パナシェは手札に入っていない")
    assert(s.players.p1.hand.length === handBefore + 1, "3a: 召喚時効果(BS54-012-e2)で1枚ドロー")

    // 辞退：そのまま手札に戻る
    const s2 = game("bs54-012-3b", true)
    s2.players.p1.trashCards.push(C_012)
    resolveAction(
        s2,
        "p1",
        null,
        { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: "魔法少女ドール†パナシェ†" } },
        undefined,
        ["purple"],
        "magic",
    )
    if (s2.pendingChoice?.kind === "card") {
        handleAction(s2, "p1", { type: "resolveChoice", cardIndex: 0 })
    }
    assert(s2.pendingChoice?.options?.includes("手札に戻す") === true, "3b: 辞退確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice", option: "手札に戻す" })
    assert(s2.players.p1.field.spirits.length === 0, "3b: 辞退時は召喚されない")
    assert(s2.players.p1.hand.includes(C_012), "3b: 辞退時は手札に戻る")
}

console.log("=== 3c. BS54-012 (F54B-3): 〔重複不可〕2枚同時回収時は1枚だけ召喚し1枚は手札 ===")
{
    const s = game("bs54-012-3c", false)
    s.players.p1.trashCards.push(C_012, C_012)
    resolveAction(
        s,
        "p1",
        null,
        { type: "moveCards", from: "trash", dest: "hand", count: 2, pick: { name: "魔法少女ドール†パナシェ†" } },
        undefined,
        ["purple"],
        "magic",
    )
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === C_012).length === 1, "3c: 〔重複不可〕召喚は1体のみ")
    assert(s.players.p1.hand.filter((id) => id === C_012).length === 1, "3c: 2枚目は手札に戻る")
}

console.log("=== 3d. BS54-012 (Q8490): BS46-X02【界放:2】で回収置換してもコア移動は成立 ===")
{
    const s = game("bs54-012-3d", false)
    const jera = putOnField(s, "p1", C_JERA, 3) // Lv2
    const hera = putOnField(s, "p1", C_HERA, 3)
    hera.cores = 3
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.trashCards.push(C_012)
    s.phase = "attack"

    fireTrigger(s, "p1", jera, "onAttack")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C_012), "3d: Q8490 パナシェが召喚された")
    // 創界神ヘラ(3)から2個移動→1個、さらにパナシェ(呪鬼/界渡・コスト3)召喚の《神託》で+1個→2個、ジェラシックドールは3+2=5個
    assert(jera.cores === 5 && hera.cores === 2, `3d: Q8490 創界神ヘラから2個コア移動も成立 (jera=${jera.cores}, hera=${hera.cores})`)
}

console.log("=== 3e/3f. BS54-012: 赤効果回収・維持コア不足では召喚不可／#3 Lv2アタック時コア1個破壊 ===")
{
    // 赤効果回収は置換しない
    const sRed = game("bs54-012-3e1", false)
    sRed.players.p1.trashCards.push(C_012)
    resolveAction(
        sRed,
        "p1",
        null,
        { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: "魔法少女ドール†パナシェ†" } },
        undefined,
        ["red"],
        "magic",
    )
    assert(sRed.players.p1.field.spirits.length === 0 && sRed.players.p1.hand.includes(C_012), "3e: 赤効果では置換されず手札へ")

    // 維持コア不足（リザーブ0・場0）は置換しない
    const sNoCore = game("bs54-012-3e2", false)
    sNoCore.players.p1.reserve = 0
    sNoCore.players.p1.trashCards.push(C_012)
    resolveAction(
        sNoCore,
        "p1",
        null,
        { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { name: "魔法少女ドール†パナシェ†" } },
        undefined,
        ["purple"],
        "magic",
    )
    assert(sNoCore.players.p1.field.spirits.length === 0 && sNoCore.players.p1.hand.includes(C_012), "3e: 維持コア不足では手札へ")

    // #3 Lv2アタック時：コア1個破壊／コア2個は破壊できない
    const sAtk = game("bs54-012-3f", false)
    const pana = putOnField(sAtk, "p1", C_012, 3) // Lv2
    const opp1 = putOnField(sAtk, "p2", VANILLA, 1)
    const opp2 = putOnField(sAtk, "p2", VANILLA, 2)
    sAtk.phase = "attack"
    fireTrigger(sAtk, "p1", pana, "onAttack")
    assert(!sAtk.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "3f: コア1個の相手スピリットを破壊")
    assert(sAtk.players.p2.field.spirits.some((x) => x.instanceId === opp2.instanceId), "3f: コア2個の相手スピリットは破壊しない")
}

console.log("=== 4a〜4e. BS54-015 (F54B-4): 非【強化】コア除去+1（カウント・Lv・強化封じ・合体ブレイヴ・トラッシュ除外） ===")
{
    // 4a: Lv2 + カウント2 → 2個除去で消滅＋1枚ドロー
    const s = game("bs54-015-4a", false)
    const snake = putOnField(s, "p1", C_015, 3) // Lv2
    addCount(s, "p1", 2)
    putOnField(s, "p2", VANILLA, 2)
    const h0 = s.players.p1.hand.length
    s.phase = "attack"
    fireTrigger(s, "p1", snake, "onAttack")
    assert(s.players.p2.field.spirits.length === 0, "4a: カウント2＋Lv2で2個除去し消滅させた")
    assert(s.players.p1.hand.length === h0 + 1, "4a: 消滅時1枚ドロー")

    // 4b: カウント1では+1されず1個のみ
    const sLowC = game("bs54-015-4b", false)
    const snakeLowC = putOnField(sLowC, "p1", C_015, 3)
    addCount(sLowC, "p1", 1)
    const targetB = putOnField(sLowC, "p2", VANILLA, 2)
    const hB = sLowC.players.p1.hand.length
    fireTrigger(sLowC, "p1", snakeLowC, "onAttack")
    assert(targetB.cores === 1 && sLowC.players.p2.field.spirits.length === 1, "4b: カウント1では1個のみ除去")
    assert(sLowC.players.p1.hand.length === hB, "4b: 消滅していないのでドローしない")

    // 4c: Lv1ではカウント2でも+1されない
    const sLv1 = game("bs54-015-4c", false)
    const snakeLv1 = putOnField(sLv1, "p1", C_015, 1)
    addCount(sLv1, "p1", 2)
    const targetC = putOnField(sLv1, "p2", VANILLA, 2)
    fireTrigger(sLv1, "p1", snakeLv1, "onAttack")
    assert(targetC.cores === 1, "4c: Lv1では+1されない")

    // 4d: 相手【強化】封じ（BS21-053 Lv2）があっても【強化】ではないので+1される
    const sNoK = game("bs54-015-4d", false)
    const snakeNoK = putOnField(sNoK, "p1", C_015, 3)
    addCount(sNoK, "p1", 2)
    const antiKyoka = putOnField(sNoK, "p2", C_ANTI_KYOKA, 4) // Lv2: opponentKyokaSuppressed
    fireTrigger(sNoK, "p1", snakeNoK, "onAttack")
    assert(antiKyoka.cores === 2, `4d: 【強化】封じがあっても2個除去 (残=${antiKyoka.cores})`)

    // 4e: 合体中ブレイヴのリザーブ除去には+1が乗り、トラッシュ除去には乗らない
    const sBrvRes = game("bs54-015-4e1", false)
    const snakeRes = putOnField(sBrvRes, "p1", C_015, 3)
    const brvRes = putOnField(sBrvRes, "p1", BRAVE_REMOVE_RESERVE, 1)
    attachBrave(sBrvRes, "p1", snakeRes, brvRes)
    addCount(sBrvRes, "p1", 2)
    const oppRes = putOnField(sBrvRes, "p2", VANILLA, 3)
    resolveAction(sBrvRes, "p1", brvRes, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(oppRes.cores === 1, `4e: 合体中ブレイヴのリザーブ除去にも+1（2個除去）が乗る (残=${oppRes.cores})`)

    const sBrvTrs = game("bs54-015-4e2", false)
    const snakeTrs = putOnField(sBrvTrs, "p1", C_015, 3)
    const brvTrs = putOnField(sBrvTrs, "p1", BRAVE_REMOVE_TRASH, 1)
    attachBrave(sBrvTrs, "p1", snakeTrs, brvTrs)
    addCount(sBrvTrs, "p1", 2)
    const oppTrs = putOnField(sBrvTrs, "p2", VANILLA, 3)
    resolveAction(sBrvTrs, "p1", brvTrs, { type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "one", count: 1 })
    assert(oppTrs.cores === 2, `4e: トラッシュへのコア除去には+1が乗らない (残=${oppTrs.cores})`)
}

console.log("=== 5a. BS54-017 #1: 召喚時 紫起幻の数まで疲労破壊→破壊数だけ紫1色起幻スピリット回収 ===")
{
    const s = game("bs54-017-5a", false)
    putOnField(s, "p1", C_015, 1) // 紫起幻1体目
    const el = putOnField(s, "p1", C_017, 1) // 紫起幻2体目（自身）
    const r1 = putOnField(s, "p2", VANILLA, 1)
    const r2 = putOnField(s, "p2", VANILLA, 1)
    const fresh = putOnField(s, "p2", VANILLA, 1)
    r1.isRested = true
    r2.isRested = true
    s.players.p1.trashCards.push(C_015, C_015, PURPLE_RED_KIGEN, PURPLE_NON_KIGEN)

    fireSummonTrigger(s, "p1", el)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === fresh.instanceId, "5a: 疲労2体を破壊し回復1体は残る")
    assert(s.players.p1.hand.filter((id) => id === C_015).length === 2, "5a: 破壊した2体分、紫1色起幻スピリット2枚を回収")
    assert(!s.players.p1.hand.includes(PURPLE_RED_KIGEN), "5a: 紫多色起幻は回収しない")
    assert(!s.players.p1.hand.includes(PURPLE_NON_KIGEN), "5a: 非起幻の紫は回収しない")
}

console.log("=== 5b〜5d. BS54-017 #2 (F54B-7・Q8494・Q8495): 自身以外の紫1色起幻Lv2コスト1／循環維持なし ===")
{
    // 5b: 他個体の紫1色起幻＝Lv2コスト1、自身は除外、同名別個体は適用、多色・非起幻は対象外
    const s = game("bs54-017-5b", false)
    const elA = putOnField(s, "p1", C_017, 3) // Lv2
    const elB = putOnField(s, "p1", C_017, 1) // 同名別個体（1コアでLv2になる）
    const ally = putOnField(s, "p1", C_015, 1) // 紫1色起幻（1コアでLv2になる）
    const multi = putOnField(s, "p1", PURPLE_RED_KIGEN, 1) // 紫赤多色（対象外）
    const nonK = putOnField(s, "p1", PURPLE_NON_KIGEN, 1) // 紫非起幻（対象外）
    refreshLevelAsOverrides(s)

    assert(currentLevel(ally).level === 2, "5b: 他の紫1色起幻は1コアでLv2")
    assert(currentLevel(elB).level === 2, "5b: 同名別個体（エル・フォリオB）も1コアでLv2")
    assert(currentLevel(multi).level === 1, "5b: 紫多色起幻はLv2コスト1にならない")
    assert(currentLevel(nonK).level === 1, "5b: 非起幻の紫はLv2コスト1にならない")

    // 5d (Q8495): A のコアを1個に減らすと循環維持せず A・B ともに Lv1 に落ちる
    elA.cores = 1
    refreshLevelAsOverrides(s)
    assert(currentLevel(elA).level === 1 && currentLevel(elB).level === 1, "5d: Q8495 Aを1コアにすると循環維持せずA・BともにLv1")

    // 5c (Q8494): 相手バァラル Lv2（全Lvコスト+1→Lv1コスト2）と併用時、1コアは消滅・2コアでLv2
    const sQ8494 = game("bs54-017-5c", false)
    putOnField(sQ8494, "p1", C_017, 3) // Lv2 (バァラルで+1されても3コアならLv1=2, Lv2=4…なので4コア置く)
    sQ8494.players.p1.field.spirits[0]!.cores = 4 // バァラル+1下でもLv2を維持
    const a2 = putOnField(sQ8494, "p1", C_015, 2)
    putOnField(sQ8494, "p2", C_BAARAL, 3) // Lv2: 相手スピリット全Lv+1
    refreshLevelAsOverrides(sQ8494)
    assert(currentLevel(a2).level === 2, "5c: Q8494 Lv1=2・Lv2固定1→2コアでLv2になる")
}

for (const id of REGISTERED_TEMP_IDS) CARD_DB.delete(id)
console.log("すべてのチェックに合格しました 🎉（part2446）")
