// smoke パート2065（BS47-u10：11枚の全効果エントリ実動作テスト。G47-2・G47-3・G47-4・G47-5・G47-6・G46-6・G47-7・G47-9・G47-10）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolColors } from "../../shared/rules/symbols"
import type { CardData, GrandwalkerEffectDef } from "../../server/src/type"

const C_013 = "BS47-013" // ガスタートル
const C_019 = "BS47-019" // 剣帝ドール†アンシャンテ†
const C_029 = "BS47-029" // ゴッドシーカー 天空鳥キジバトゥーラ
const C_030 = "BS47-030" // 天空勇士ブイ・ターン
const C_032 = "BS47-032" // 天空鳥アーミンゴ
const C_034 = "BS47-034" // 天空勇士ジェト・ファルコン
const C_039 = "BS47-039" // 聖刻兵ガンナー・イウアート
const C_041 = "BS47-041" // 鋼鉄乙女000オルティア
const C_048 = "BS47-048" // 鋼鉄乙女009アスパシア
const C_049 = "BS47-049" // 聖刻兵コマンダー・ネジェム
const C_082 = "BS47-082" // エジットの天使マイベル

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const DOLL_CARD = "BS46-020" // ゴッドシーカー 司書ドール†レナ†
const KOUTETSU_CARD = "BS46-044" // 鋼鉄機士クセノフォン
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤）
const GW_OSIRIS = "BS44-X08" // 創界神オシリス（紫）
const GW_ISIS = "BS45-X08" // 創界神イシス（黄）
const ULT_ISHTAR = "BS45-X05" // 星天使女神イシスター（黄アルティメット）

// テスト補助用ダミーカード（未実装の創界神・系統・カード名調整用）
const D_HERA = "ZTEST2065-HERA"
const D_HORUS = "ZTEST2065-HORUS"
const D_THOTH = "ZTEST2065-THOTH"
const D_ATHENA = "ZTEST2065-ATHENA"
const D_GREEN_KAITO_SP = "ZTEST2065-GRN-SP"
const D_GREEN_KAITO_BR = "ZTEST2065-GRN-BR"
const D_TROOPER_AJU = "ZTEST2065-AJU"
const D_FOE_BP5000 = "ZTEST2065-FOE5000"
const D_FOE_BP12000 = "ZTEST2065-FOE12000"
const D_FOE_NEXUS = "ZTEST2065-NEXUS"
const D_FOE_MAGIC = "ZTEST2065-MAGIC"
const D_HORUS_SKILL = "ZTEST2065-HORUS-SKILL" // ホルス【神技】テスト用（3枚オープン→爪鳥1体1コスト召喚・神託不可→残りデッキ下＋《神託》爪鳥）
const D_HORUS_PROP = "ZTEST2065-HORUS-PROP" // fromGrandwalkerSkill 伝播経路テスト用（pay→sequence→if→中断再開→revealOpen）
const D_ATHENA_OPEN = "ZTEST2065-ATHENA-OPEN" // 非ホルス【神技】オープン対照用
const D_SOUCHO_SP = "ZTEST2065-SOUCHO-SP" // 爪鳥スピリット（召喚時なし）
const D_SOUCHO_ULT = "ZTEST2065-SOUCHO-ULT" // 爪鳥アルティメット

function regSpirit(
    cardId: string,
    name: string,
    color: "red" | "purple" | "green" | "white" | "yellow" | "blue",
    cost: number,
    bp: number,
    family: string[] = [],
    effects: CardData["effects"] = [],
): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: [color],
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

function regGw(
    cardId: string,
    name: string,
    color: "red" | "purple" | "green" | "white" | "yellow" | "blue",
    family: string[],
    effects: GrandwalkerEffectDef[] = [],
    oracleTargets: { targets: { kind: "spirit" | "ultimate" | "brave"; family?: string }[]; limit: null } = { targets: [], limit: null },
): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        colors: [color],
        cost: 2,
        reduction: [],
        family: ["創界神", ...family],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        oracle: oracleTargets,
        coreLimit: null,
        effects,
    })
}

// 創界神ヘラ（【神技】：自分の手札1枚を破棄する）
regGw(D_HERA, "創界神ヘラ", "purple", ["オリン"], [
    {
        id: "ZTEST2065-HERA-s1",
        kind: "activated",
        ability: "skill",
        timing: "main",
        levels: [1],
        action: {
            type: "pay",
            cost: { type: "grandwalkerCores", count: 2 },
            then: { type: "discard", side: "own", from: "hand", count: 1 },
        },
    },
])
// 創界神ホルス（【神技】：自分の手札1枚を破棄する — ヘラ以外の【神技】の対照用）
regGw(D_HORUS, "創界神ホルス", "green", ["エジット"], [
    {
        id: "ZTEST2065-HORUS-s1",
        kind: "activated",
        ability: "skill",
        timing: "main",
        levels: [1],
        action: {
            type: "pay",
            cost: { type: "grandwalkerCores", count: 2 },
            then: { type: "discard", side: "own", from: "hand", count: 1 },
        },
    },
])
regGw(D_THOTH, "創界神トト", "white", ["エジット"])
// 創界神アテナ（【神技】：相手のスピリット/アルティメット1体を手札に戻す ＋ 機人への《神託》）
regGw(
    D_ATHENA,
    "創界神アテナ",
    "white",
    ["オリン"],
    [
        {
            id: "ZTEST2065-ATHENA-s1",
            kind: "activated",
            ability: "skill",
            timing: "flash",
            levels: [1],
            action: {
                type: "pay",
                cost: { type: "grandwalkerCores", count: 2 },
                then: { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit", "ultimate"] } },
            },
        },
    ],
    { targets: [{ kind: "spirit", family: "機人" }], limit: null },
)
regSpirit(D_GREEN_KAITO_SP, "テスト緑界渡スピリット", "green", 3, 3000, ["界渡"])
CARD_DB.set(D_GREEN_KAITO_BR, {
    cardId: D_GREEN_KAITO_BR,
    name: "テスト緑界渡ブレイヴ",
    type: "brave",
    braveKind: "normal",
    colors: ["green"],
    cost: 4,
    reduction: [],
    family: ["界渡"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    symbol: ["green"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    braveCondition: { minCost: 3 },
    effects: [],
})
regSpirit(D_TROOPER_AJU, "聖刻兵トルーパー・アージュ", "white", 3, 3000, ["武装"])
regSpirit(D_FOE_BP5000, "テストBP5000", "red", 4, 5000, [])
regSpirit(D_FOE_BP12000, "テストBP12000", "red", 7, 12000, [])
CARD_DB.set(D_FOE_NEXUS, {
    cardId: D_FOE_NEXUS,
    name: "テスト相手ネクサス",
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
    effects: [],
})
CARD_DB.set(D_FOE_MAGIC, {
    cardId: D_FOE_MAGIC,
    name: "テスト相手マジック",
    type: "magic",
    colors: ["red"],
    cost: 2,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
// 創界神ホルス（【神技】3枚オープン→爪鳥1体1コスト召喚・《神託》不可→残りデッキ下 ＋ 爪鳥《神託》）
regGw(
    D_HORUS_SKILL,
    "創界神ホルス",
    "green",
    ["エジット"],
    [
        {
            id: "ZTEST2065-HORUS-SKILL-s1",
            kind: "activated",
            ability: "skill",
            timing: "main",
            levels: [1],
            action: {
                type: "pay",
                cost: { type: "grandwalkerCores", count: 2 },
                then: {
                    type: "sequence",
                    actions: [
                        { type: "revealOpen", count: 3 },
                        {
                            type: "moveCards",
                            from: "revealed",
                            dest: "summon",
                            count: 1,
                            optional: true,
                            pick: { cardType: "spirit", family: "爪鳥" },
                            pay: { fixed: 1 },
                            skipOracle: true,
                        },
                        { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                    ],
                },
            },
        },
    ],
    { targets: [{ kind: "spirit", family: "爪鳥" }], limit: null },
)
// 創界神ホルス（fromGrandwalkerSkill 伝播経路テスト用：pay.then / sequence / if / 中断再開）
regGw(D_HORUS_PROP, "創界神ホルス", "green", ["エジット"], [
    {
        id: "ZTEST2065-HORUS-PROP-s1",
        kind: "activated",
        ability: "skill",
        timing: "main",
        levels: [1],
        action: {
            type: "sequence",
            actions: [
                {
                    type: "pay",
                    cost: { type: "grandwalkerCores", count: 1 },
                    // 対話モードで手札選択による中断→再開を挟む
                    then: { type: "discard", side: "own", from: "hand", count: 1 },
                },
                {
                    type: "if",
                    cond: { ownLifeNotLostThisTurn: true },
                    then: {
                        type: "sequence",
                        actions: [
                            { type: "revealOpen", count: 1 },
                            { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                        ],
                    },
                },
            ],
        },
    },
    {
        id: "ZTEST2065-HORUS-PROP-s2",
        kind: "activated",
        ability: "skill",
        timing: "main",
        levels: [1],
        action: {
            type: "pay",
            cost: { type: "grandwalkerCores", count: 1 },
            then: {
                type: "sequence",
                actions: [
                    { type: "discard", side: "own", from: "hand", count: 1 },
                    { type: "revealOpen", count: 1 },
                    { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                ],
            },
        },
    },
])
// 創界神アテナ（【神技】オープン対照用：ホルス以外の【神技】）
regGw(D_ATHENA_OPEN, "創界神アテナ", "white", ["オリン"], [
    {
        id: "ZTEST2065-ATHENA-OPEN-s1",
        kind: "activated",
        ability: "skill",
        timing: "main",
        levels: [1],
        action: {
            type: "pay",
            cost: { type: "grandwalkerCores", count: 1 },
            then: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 2 },
                    { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                ],
            },
        },
    },
])
regSpirit(D_SOUCHO_SP, "テスト爪鳥スピリット", "green", 3, 3000, ["爪鳥"])
CARD_DB.set(D_SOUCHO_ULT, {
    cardId: D_SOUCHO_ULT,
    name: "テスト爪鳥アルティメット",
    type: "ultimate",
    colors: ["green"],
    cost: 5,
    reduction: [],
    family: ["爪鳥"],
    levels: [{ level: 3, cores: 1, bp: 8000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

console.log("=== 前提: 11枚のカード機械確認 ===")
{
    assert(getCard(C_013).name === "ガスタートル", "BS47-013")
    assert(getCard(C_019).name === "剣帝ドール†アンシャンテ†", "BS47-019")
    assert(getCard(C_029).name === "ゴッドシーカー 天空鳥キジバトゥーラ", "BS47-029")
    assert(getCard(C_030).name === "天空勇士ブイ・ターン", "BS47-030")
    assert(getCard(C_032).name === "天空鳥アーミンゴ", "BS47-032")
    assert(getCard(C_034).name === "天空勇士ジェト・ファルコン", "BS47-034")
    assert(getCard(C_039).name === "聖刻兵ガンナー・イウアート", "BS47-039")
    assert(getCard(C_041).name === "鋼鉄乙女000オルティア", "BS47-041")
    assert(getCard(C_048).name === "鋼鉄乙女009アスパシア", "BS47-048")
    assert(getCard(C_049).name === "聖刻兵コマンダー・ネジェム", "BS47-049")
    assert(getCard(C_082).name === "エジットの天使マイベル", "BS47-082")
    assert(getCard(GW_OSIRIS).name === "創界神オシリス", "GW_OSIRIS")
    assert(getCard(GW_ISIS).name === "創界神イシス", "GW_ISIS")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 5): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function drainOrderPick(s: GameState): void {
    while (s.pendingChoice?.orderPick !== undefined) {
        act(s, s.pendingChoice.pid, { type: "resolveChoice", order: [...s.pendingChoice.orderPick.keys] })
    }
}

console.log("=== 1. BS47-013 ガスタートル（G47-2: ownGrandwalkerCoresRemovedByOpponent） ===")
{
    // 1a: 相手の効果で自分の紫の創界神ネクサスのコア2個がボイドへ → 相手のスピリット/アルティメットのコア2個をトラッシュへ
    const s = game("s1a")
    putSpirit(s, "p1", C_013, 1)
    const osiris = putGw(s, "p1", GW_OSIRIS, 5)
    const foeSp = putSpirit(s, "p2", D_FOE_BP5000, 3)
    const foeUlt = putUltimate(s, "p2", ULT_ISHTAR, 2)
    const trashBefore = s.players.p2.trashCores
    resolveAction(s, "p2", foeSp, {
        type: "takeGrandwalkerCores",
        pick: { side: "opponent", color: "purple" },
        count: 2,
        to: "void",
        share: "one",
    })
    assert(osiris.cores === 3, `1a: オシリスのコア 5→3 (got ${osiris.cores})`)
    assert(s.players.p2.trashCores === trashBefore + 2, `1a: 相手トラッシュ +2 (got ${s.players.p2.trashCores - trashBefore})`)
    assert(foeSp.cores + foeUlt.cores === 3, `1a: 相手の場のコア合計 5→3 (got ${foeSp.cores + foeUlt.cores})`)

    // 1b: 自分の効果で紫の創界神のコアをボイドへ → 誘発しない
    const s2 = game("s1b")
    const turtle = putSpirit(s2, "p1", C_013, 1)
    const osiris2 = putGw(s2, "p1", GW_OSIRIS, 5)
    const foeSp2 = putSpirit(s2, "p2", D_FOE_BP5000, 3)
    resolveAction(s2, "p1", turtle, {
        type: "takeGrandwalkerCores",
        pick: { side: "own", color: "purple" },
        count: 2,
        to: "void",
        share: "one",
    })
    assert(osiris2.cores === 3, "1b: 自分の効果でオシリス 5→3")
    assert(foeSp2.cores === 3, `1b: 自分の効果では誘発しない (foeSp2.cores=${foeSp2.cores})`)

    // 1c: 相手の効果で赤の創界神のコアをボイドへ → 紫でないので誘発しない
    const s3 = game("s1c")
    putSpirit(s3, "p1", C_013, 1)
    const apollo = putGw(s3, "p1", GW_APOLLO, 5)
    const foeSp3 = putSpirit(s3, "p2", D_FOE_BP5000, 3)
    resolveAction(s3, "p2", foeSp3, {
        type: "takeGrandwalkerCores",
        pick: { side: "opponent", color: "red" },
        count: 2,
        to: "void",
        share: "one",
    })
    assert(apollo.cores === 3, "1c: アポローン 5→3")
    assert(foeSp3.cores === 3, `1c: 紫以外の創界神では誘発しない (foeSp3.cores=${foeSp3.cores})`)
}

console.log("=== 2. BS47-019 剣帝ドール†アンシャンテ†（G46-6: 創界神ヘラの【神技】破棄時召喚＋召喚/アタック時＋BP+10000） ===")
{
    // 2a: 創界神ヘラの【神技】で手札から破棄 → 3コスト支払って召喚できる（対話で承諾）
    const s = game("s2a", true)
    const hera = putGw(s, "p1", D_HERA, 4)
    s.players.p1.hand = [C_019]
    s.players.p1.reserve = 5
    act(s, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: "ZTEST2065-HERA-s1" })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.trashFreeSummon?.cardId === C_019, `2a: 召喚確認待ちが出る (${s.pendingChoice?.prompt})`)
    act(s, "p1", { type: "resolveChoice", option: "召喚する" })
    if (s.pendingChoice?.kind === "option") {
        act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === C_019), "2a: 剣帝ドールが召喚された")
    assert(s.players.p1.trashCores === 3, `2a: 3コスト支払われた (trashCores=${s.players.p1.trashCores})`)
    assert(hera.cores === 2, `2a: ヘラの【神技】でコア2個ボイドへ (hera.cores=${hera.cores})`)

    // 2b: 対話で断る → トラッシュに残る
    const s2 = game("s2b", true)
    const hera2 = putGw(s2, "p1", D_HERA, 4)
    s2.players.p1.hand = [C_019]
    s2.players.p1.reserve = 5
    act(s2, "p1", { type: "activateAbility", instanceId: hera2.instanceId, effectId: "ZTEST2065-HERA-s1" })
    assert(s2.pendingChoice?.trashFreeSummon?.cardId === C_019, "2b: 召喚確認待ちが出る")
    act(s2, "p1", { type: "resolveChoice" }) // skip
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === C_019), "2b: 断れば召喚されない")
    assert(s2.players.p1.trashCards.includes(C_019), "2b: トラッシュに残る")
    assert(s2.players.p1.trashCores === 0, "2b: コスト未払い")

    // 2c: 創界神ホルスの【神技】（ヘラ以外）で破棄 → 誘発しない
    const s3 = game("s2c", true)
    const horus = putGw(s3, "p1", D_HORUS, 4)
    s3.players.p1.hand = [C_019]
    s3.players.p1.reserve = 5
    act(s3, "p1", { type: "activateAbility", instanceId: horus.instanceId, effectId: "ZTEST2065-HORUS-s1" })
    assert(s3.pendingChoice === null, "2c: ヘラ以外の【神技】では誘発しない")
    assert(s3.players.p1.trashCards.includes(C_019), "2c: トラッシュに置かれたまま")

    // 2d: e2a/e2b（自分のアタックステップ限定）＋ e3（Lv2-3 BP+10000）
    const s4 = game("s2d")
    s4.players.p1.hand = [C_019]
    s4.players.p1.deck = [DOLL_CARD, VANILLA_RED, VANILLA_RED]
    act(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s4.players.p1.deck.length === 3, `2d: メインステップ召喚では破棄しない (deck=${s4.players.p1.deck.length})`)
    const dollSp = s4.players.p1.field.spirits.find((sp) => sp.cardId === C_019)!
    assert(effectiveBp(s4, "p1", dollSp) === 5000, `2d: Lv1 BP5000 (got ${effectiveBp(s4, "p1", dollSp)})`)
    dollSp.cores = 3
    refreshLevelAsOverrides(s4)
    assert(effectiveBp(s4, "p1", dollSp) === 17000, `2d: Lv2 BP7000+10000=17000 (got ${effectiveBp(s4, "p1", dollSp)})`)
    act(s4, "p1", { type: "nextPhase" })
    const lifeBefore = s4.players.p2.life
    act(s4, "p1", { type: "attack", instanceId: dollSp.instanceId })
    assert(s4.players.p1.deck.length === 2, "2d: アタック時にデッキ上1枚破棄")
    assert(s4.players.p2.life === lifeBefore - 1, `2d: ドール破棄で相手ライフ -1 (got ${s4.players.p2.life})`)
    s4.battle = null
    dollSp.isRested = false
    const lifeBefore2 = s4.players.p2.life
    act(s4, "p1", { type: "attack", instanceId: dollSp.instanceId })
    assert(s4.players.p1.deck.length === 1, "2d: 2回目アタックでデッキ上1枚破棄")
    assert(s4.players.p2.life === lifeBefore2, "2d: ドール以外ではライフ減らない")
}

console.log("=== 3. BS47-029 ゴッドシーカー 天空鳥キジバトゥーラ（e1 4枚オープン回収＋e2 G47-3 創界神ホルス下限4） ===")
{
    // 3a: e1 召喚時 4枚オープン → ホルス・緑界渡スピリット・緑界渡ブレイヴを手札へ、残り1枚をデッキ下へ
    const s = game("s3a")
    s.players.p1.hand = [C_029]
    s.players.p1.deck = [D_HORUS, D_GREEN_KAITO_SP, D_GREEN_KAITO_BR, VANILLA_RED, D_FOE_BP5000]
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(D_HORUS), "3a: 創界神ホルス回収")
    assert(s.players.p1.hand.includes(D_GREEN_KAITO_SP), "3a: 緑界渡スピリット回収")
    assert(s.players.p1.hand.includes(D_GREEN_KAITO_BR), "3a: 緑界渡ブレイヴ回収")
    assert(!s.players.p1.hand.includes(VANILLA_RED), "3a: 赤バニラは回収しない")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === VANILLA_RED, "3a: 残りはデッキの下")

    // 3b: e1 任意なので対話で断れる
    const s2 = game("s3b", true)
    s2.players.p1.hand = [C_029]
    s2.players.p1.deck = [D_HORUS, D_GREEN_KAITO_SP, D_GREEN_KAITO_BR, VANILLA_RED]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.pendingChoice !== null, "3b: 召喚時の発動確認が出る")
    act(s2, "p1", { type: "resolveChoice" }) // skip
    assert(s2.players.p1.deck.length === 4, "3b: 断れば山札そのまま")

    // 3c: e2 Lv2（コア3）で創界神ホルスは相手の効果でコア3個以下にならない（下限4）
    const s3 = game("s3c")
    const seeker = putSpirit(s3, "p1", C_029, 3)
    const horus = putGw(s3, "p1", D_HORUS, 5)
    const thoth = putGw(s3, "p1", D_THOTH, 5)
    const foe = putSpirit(s3, "p2", D_FOE_BP5000, 1)
    resolveAction(s3, "p2", foe, {
        type: "takeGrandwalkerCores",
        pick: { side: "opponent", name: "創界神ホルス" },
        count: 3,
        to: "void",
        share: "one",
    })
    assert(horus.cores === 4, `3c: 相手の効果でコア3個以下にならず4個で止まる (got ${horus.cores})`)
    resolveAction(s3, "p1", seeker, {
        type: "takeGrandwalkerCores",
        pick: { side: "own", name: "創界神ホルス" },
        count: 2,
        to: "void",
        share: "one",
    })
    assert(horus.cores === 2, `3c: 自分の効果では4個を下回れる (got ${horus.cores})`)
    resolveAction(s3, "p2", foe, {
        type: "takeGrandwalkerCores",
        pick: { side: "opponent", name: "創界神トト" },
        count: 3,
        to: "void",
        share: "one",
    })
    assert(thoth.cores === 2, `3c: ホルス以外は守られない (got ${thoth.cores})`)
    seeker.cores = 1
    horus.cores = 5
    refreshLevelAsOverrides(s3)
    resolveAction(s3, "p2", foe, {
        type: "takeGrandwalkerCores",
        pick: { side: "opponent", name: "創界神ホルス" },
        count: 3,
        to: "void",
        share: "one",
    })
    assert(horus.cores === 2, `3c: Lv1では守られない (got ${horus.cores})`)
}

console.log("=== 4. BS47-039 聖刻兵ガンナー・イウアート（G47-7: 聖刻召喚時シンボル追加＋e2 ソウルコア耐性） ===")
{
    // 4a: 自分のメインステップ、「聖刻」召喚時のみ自身と創界神トトに白シンボル+1
    const s = game("s4a")
    const gunner = putSpirit(s, "p1", C_039, 1)
    const thoth = putGw(s, "p1", D_THOTH, 2)
    const costSeikoku = effectiveCost(s, "p1", getCard(C_049))
    assert(costSeikoku === 4, `4a: 聖刻カード召喚時は白軽減3つ効いてコスト4 (got ${costSeikoku})`)
    const costOther = effectiveCost(s, "p1", getCard(C_048))
    assert(costOther === 4, `4a: 聖刻以外には追加されない (got ${costOther})`)
    assert(instanceSymbolColors(gunner).length === 1, `4a: 通常のシンボル数は1のまま (got ${instanceSymbolColors(gunner).length})`)
    assert(instanceSymbolColors(thoth).length === 0, `4a: トトの通常色シンボルは0のまま (got ${instanceSymbolColors(thoth).length})`)
    act(s, "p1", { type: "nextPhase" })
    const costInAttack = effectiveCost(s, "p1", getCard(C_049))
    assert(costInAttack === 6, `4a: アタックステップでは白軽減1つでコスト6 (got ${costInAttack})`)

    // 4b: e2 Lv2＋ソウルコアで同名すべてが相手のスピリット/ネクサス効果耐性
    const s2 = game("s4b")
    enableSoulCore(s2)
    const g1 = putSpirit(s2, "p1", C_039, 2)
    putSpirit(s2, "p1", C_039, 1)
    s2.players.p1.soulCore = { zone: "instance", instanceId: g1.instanceId }
    g1.soulCoreOn = true
    refreshLevelAsOverrides(s2)
    const foeSp = putSpirit(s2, "p2", D_FOE_BP5000, 1)
    const foeNx = createInstance(D_FOE_NEXUS, s2.turn, 0)
    s2.players.p2.field.nexuses.push(foeNx)
    resolveAction(s2, "p2", foeSp, { type: "destroy", all: true, filter: { maxBp: 10000 } })
    assert(s2.players.p1.field.spirits.length === 2, `4b: 相手スピリット効果を受けない (remaining=${s2.players.p1.field.spirits.length})`)
    resolveAction(s2, "p2", foeNx, { type: "destroy", all: true, filter: { maxBp: 10000 } })
    assert(s2.players.p1.field.spirits.length === 2, "4b: 相手ネクサス効果を受けない")
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 3000 } }, undefined, undefined, undefined, undefined, undefined, D_FOE_MAGIC)
    assert(s2.players.p1.field.spirits.length === 1, `4b: 相手マジック効果は受ける (remaining=${s2.players.p1.field.spirits.length})`)
    s2.players.p1.soulCore = { zone: "reserve" }
    delete g1.soulCoreOn
    refreshLevelAsOverrides(s2)
    resolveAction(s2, "p2", foeSp, { type: "destroy", all: true, filter: { maxBp: 10000 } })
    assert(s2.players.p1.field.spirits.length === 0, "4b: ソウルコアなしでは耐性なし")
}

console.log("=== 5. BS47-041 鋼鉄乙女000オルティア（e1 アクセル＋e2 G47-9 アテナ神技バウンス除外振り替え） ===")
{
    // 5a: e1 メイン【アクセル：コスト4(2)】ボイド→トラッシュ1＋ボイド→機人1＋手元へ
    const s = game("s5a")
    const kijin = putSpirit(s, "p1", KOUTETSU_CARD, 1)
    s.players.p1.hand = [C_041]
    s.players.p1.reserve = 10
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS47-041-e1" })
    assert(kijin.cores === 2, `5a: 機人スピリットにコア+1 (got ${kijin.cores})`)
    assert(s.players.p1.trashCores === 4, `5a: トラッシュ支払い3+ボイド1=4 (got ${s.players.p1.trashCores})`)
    assert(s.players.p1.tegamoto.includes(C_041), "5a: 発揮後に手元へ")

    // 5b: e2 Lv2 アタックステップ、創界神アテナの【神技】で手札に戻るアルティメットは除外
    const s2 = game("s5b", true)
    const ortia = putSpirit(s2, "p1", C_041, 2)
    const athena = putGw(s2, "p1", D_ATHENA, 6)
    const foeUlt = putUltimate(s2, "p2", ULT_ISHTAR, 1)
    putSpirit(s2, "p2", D_FOE_BP5000, 1)
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: ortia.instanceId })
    act(s2, "p2", { type: "pass" }) // p1へフラッシュ優先権
    act(s2, "p1", { type: "activateAbility", instanceId: athena.instanceId, effectId: "ZTEST2065-ATHENA-s1" })
    assert(s2.pendingChoice?.kind === "target", "5b: バウンス対象選択が出る")
    act(s2, "p1", { type: "resolveChoice", instanceId: foeUlt.instanceId })
    assert(s2.players.p2.excludedCards.includes(ULT_ISHTAR), "5b: アルティメットは手札に戻らず除外される")
    assert(!s2.players.p2.hand.includes(ULT_ISHTAR), "5b: 手札には入らない")

    // 5c: スピリットは対象外なので普通に手札に戻る
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "activateAbility", instanceId: athena.instanceId, effectId: "ZTEST2065-ATHENA-s1" })
    assert(s2.pendingChoice === null, "5c: 候補1体なので自動でバウンス")
    assert(s2.players.p2.hand.includes(D_FOE_BP5000), "5c: スピリットは手札に戻る")
    assert(!s2.players.p2.excludedCards.includes(D_FOE_BP5000), "5c: スピリットは除外されない")

    // 5d: Lv1では振り替えない
    const s3 = game("s5d")
    const ortia3 = putSpirit(s3, "p1", C_041, 1)
    const athena3 = putGw(s3, "p1", D_ATHENA, 4)
    putUltimate(s3, "p2", ULT_ISHTAR, 1)
    act(s3, "p1", { type: "nextPhase" })
    act(s3, "p1", { type: "attack", instanceId: ortia3.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "activateAbility", instanceId: athena3.instanceId, effectId: "ZTEST2065-ATHENA-s1" })
    assert(s3.players.p2.hand.includes(ULT_ISHTAR), "5d: Lv1では手札に戻る")
    assert(!s3.players.p2.excludedCards.includes(ULT_ISHTAR), "5d: Lv1では除外されない")
}

console.log("=== 6. BS47-048 鋼鉄乙女009アスパシア（G47-10: アクセル手元6枚上限 Q26796＋手元から1コスト召喚・神託不可） ===")
{
    // 6a: 手元3枚（空き3）で対象2枚 → 対話で「すべて置く」確認（1枚だけ置く選択は出ない）→ 2枚＋自身で計6枚
    const s = game("s6a", true)
    s.players.p1.tegamoto = [VANILLA_RED, VANILLA_RED, VANILLA_RED]
    s.players.p1.hand = [C_048]
    s.players.p1.deck = [C_041, KOUTETSU_CARD, VANILLA_RED]
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS47-048-e1" })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.confirm === true, `6a: 2枚すべて置くかの確認が出る (${s.pendingChoice?.prompt})`)
    act(s, "p1", { type: "resolveChoice", option: "手元に置く" })
    drainOrderPick(s)
    assert(s.players.p1.tegamoto.length === 6, `6a: 既存3+オープン2+自身1=6枚 (got ${s.players.p1.tegamoto.length})`)
    assert(s.players.p1.tegamoto.includes(C_041) && s.players.p1.tegamoto.includes(KOUTETSU_CARD) && s.players.p1.tegamoto.includes(C_048), "6a: 3枚とも手元へ")

    // 6b: 手元3枚で対象2枚、断る → 0枚置き・2枚デッキ上へ＋自身のみ手元（計4枚）
    const s2 = game("s6b", true)
    s2.players.p1.tegamoto = [VANILLA_RED, VANILLA_RED, VANILLA_RED]
    s2.players.p1.hand = [C_048]
    s2.players.p1.deck = [C_041, KOUTETSU_CARD, VANILLA_RED]
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS47-048-e1" })
    act(s2, "p1", { type: "resolveChoice" }) // skip
    drainOrderPick(s2)
    assert(s2.players.p1.tegamoto.length === 4, `6b: 断れば既存3+自身1=4枚 (got ${s2.players.p1.tegamoto.length})`)
    assert(s2.players.p1.deck.length === 3, `6b: オープン2枚はデッキ上に戻る (got ${s2.players.p1.deck.length})`)

    // 6c: 手元5枚（空き1）で対象2枚 → 確認後に1枚だけ選択（必須）→ 1枚手元・1枚デッキ上＋自身手元（計7枚）
    const s3 = game("s6c", true)
    s3.players.p1.tegamoto = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    s3.players.p1.hand = [C_048]
    s3.players.p1.deck = [C_041, KOUTETSU_CARD, VANILLA_RED]
    act(s3, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS47-048-e1" })
    assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.confirm === true, "6c: 1枚置くかの確認")
    act(s3, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(s3.pendingChoice?.kind === "card" && s3.pendingChoice.optional === false, "6c: 空き1枚分を選ぶ（必須）")
    act(s3, "p1", { type: "resolveChoice", cardIndex: 0 })
    drainOrderPick(s3)
    assert(s3.players.p1.tegamoto.length === 7, `6c: 既存5+選択1+自身1=7枚 (got ${s3.players.p1.tegamoto.length})`)
    assert(s3.players.p1.deck.length === 2 && s3.players.p1.deck[0] === KOUTETSU_CARD, "6c: 選ばれなかった1枚はデッキ上へ")

    // 6d: 手元6枚（空き0）で対象2枚 → 置けず、自身のみ手元（計7枚）
    const s4 = game("s6d", true)
    s4.players.p1.tegamoto = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    s4.players.p1.hand = [C_048]
    s4.players.p1.deck = [C_041, KOUTETSU_CARD, VANILLA_RED]
    act(s4, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS47-048-e1" })
    assert(s4.pendingChoice?.kind !== "option", "6d: 手元6枚以上なら手元置き確認なし")
    drainOrderPick(s4)
    assert(s4.players.p1.tegamoto.length === 7, `6d: 既存6+自身1=7枚 (got ${s4.players.p1.tegamoto.length})`)
    assert(s4.players.p1.deck.length === 3, "6d: 2枚ともデッキ上へ")

    // 6e: e2 召喚時：手元の「鋼鉄」2枚までを1コストずつ支払って召喚でき、《神託》は発揮されない
    const s5 = game("s6e")
    const athena = putGw(s5, "p1", D_ATHENA, 0)
    s5.players.p1.hand = [C_048]
    s5.players.p1.tegamoto = [C_041, KOUTETSU_CARD, VANILLA_RED]
    s5.players.p1.reserve = 12
    act(s5, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s5.players.p1.field.spirits.some((sp) => sp.cardId === C_041), "6e: 手元からオルティア召喚")
    assert(s5.players.p1.field.spirits.some((sp) => sp.cardId === KOUTETSU_CARD), "6e: 手元からクセノフォン召喚")
    assert(s5.players.p1.tegamoto.length === 1 && s5.players.p1.tegamoto[0] === VANILLA_RED, "6e: 鋼鉄以外は手元に残る")
    assert(athena.cores === 1, `6e: 手元召喚の2体では《神託》が発揮されない (athena.cores=${athena.cores})`)
}

console.log("=== 7. BS47-049 聖刻兵コマンダー・ネジェム（e1 BP合計10000デッキ下＋コアブ＋e2 アージュ数白シンボル追加） ===")
{
    const s = game("s7")
    const nejem = putSpirit(s, "p1", C_049, 2) // Lv2
    putSpirit(s, "p1", D_TROOPER_AJU, 1)
    putSpirit(s, "p1", D_TROOPER_AJU, 1)
    assert(instanceSymbolColors(nejem).length === 1, "7: メインステップではシンボル1")
    putSpirit(s, "p2", D_FOE_BP5000, 1)
    putSpirit(s, "p2", D_FOE_BP5000, 1)
    const big = putSpirit(s, "p2", D_FOE_BP12000, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(instanceSymbolColors(nejem).length === 3, `7: 自分のアタックステップで白シンボル3 (got ${instanceSymbolColors(nejem).length})`)
    const coresBefore = nejem.cores
    act(s, "p1", { type: "attack", instanceId: nejem.instanceId })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === big.instanceId, "7: BP5000×2体(合計10000)がデッキ下へ、BP12000は残る")
    assert(nejem.cores === coresBefore + 2, `7: 戻した2体につきコア+2 (got ${nejem.cores - coresBefore})`)
}

console.log("=== 8. BS47-082 エジットの天使マイベル（召喚条件・e1 スピリットからアンブロ・e2 相手スピリット耐性・e3 G47-3 イシス下限5） ===")
{
    // 8a: 召喚条件（自分のライフ6以下）
    const s = game("s8a")
    s.players.p1.hand = [C_082]
    s.players.p1.life = 7
    const ng = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(ng !== null, "8a: ライフ7では召喚不可")
    s.players.p1.life = 6
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === C_082), "8a: ライフ6以下で召喚可能")

    // 8b: e1 相手のスピリットからブロックされない（アルティメットからはブロックされる）
    const s2 = game("s8b")
    const maibel = putUltimate(s2, "p1", C_082, 1) // Lv3
    const foeSp = putSpirit(s2, "p2", D_FOE_BP5000, 1)
    const foeUlt = putUltimate(s2, "p2", ULT_ISHTAR, 1)
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: maibel.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    const spBlock = declareBlock(s2, "p2", foeSp.instanceId)
    assert(spBlock !== null, "8b: 相手スピリットはブロック不可")
    const ultBlock = declareBlock(s2, "p2", foeUlt.instanceId)
    assert(ultBlock === null, `8b: 相手アルティメットはブロック可能 (${ultBlock})`)

    // 8c: e2 Lv4-5 相手スピリットの効果を受けない（マジックは受ける、Lv3は受ける）
    const s3 = game("s8c")
    putUltimate(s3, "p1", C_082, 2) // Lv4
    const foe = putSpirit(s3, "p2", D_FOE_BP5000, 1)
    resolveAction(s3, "p2", foe, { type: "destroy", all: true, filter: { kinds: ["ultimate"], maxBp: 20000 } })
    assert(s3.players.p1.field.ultimates.length === 1, "8c: Lv4は相手スピリット効果を受けない")
    resolveAction(s3, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"], maxBp: 20000 } }, undefined, undefined, undefined, undefined, undefined, D_FOE_MAGIC)
    assert(s3.players.p1.field.ultimates.length === 0, "8c: 相手マジック効果は受ける")
    const mLv3 = putUltimate(s3, "p1", C_082, 1) // Lv3
    resolveAction(s3, "p2", foe, { type: "destroy", all: true, filter: { kinds: ["ultimate"], maxBp: 20000 } })
    assert(s3.players.p1.field.ultimates.length === 0 && mLv3.cardId === C_082, "8c: Lv3は相手スピリット効果を受ける")

    // 8d: e3 Lv5（コア4）創界神イシスは相手の効果でコア4個以下にならない（下限5）
    const s4 = game("s8d")
    const mLv5 = putUltimate(s4, "p1", C_082, 4) // Lv5
    const isis = putGw(s4, "p1", GW_ISIS, 6)
    const foe4 = putSpirit(s4, "p2", D_FOE_BP5000, 1)
    resolveAction(s4, "p2", foe4, {
        type: "takeGrandwalkerCores",
        pick: { side: "opponent", name: "創界神イシス" },
        count: 3,
        to: "void",
        share: "one",
    })
    assert(isis.cores === 5, `8d: 相手の効果でコア4個以下にならず5個で止まる (got ${isis.cores})`)
    mLv5.cores = 2 // Lv4へ下げる
    isis.cores = 6
    refreshLevelAsOverrides(s4)
    resolveAction(s4, "p2", foe4, {
        type: "takeGrandwalkerCores",
        pick: { side: "opponent", name: "創界神イシス" },
        count: 3,
        to: "void",
        share: "one",
    })
    assert(isis.cores === 3, `8d: Lv4では下限が効かず6→3 (got ${isis.cores})`)
}

console.log("=== 9. 共通 fromGrandwalkerSkill 伝播（pay.then / sequence / if / 中断再開 → revealOpen） ===")
{
    // 9a-1: 対話モードで sequence → pay(discard 中断→再開) → if(真) → sequence → revealOpen の全経路を通って BS47-034-e1 が発火する
    const s = game("s9a1", true)
    const horus = putGw(s, "p1", D_HORUS_PROP, 3)
    s.players.p1.hand = [VANILLA_RED, VANILLA_RED]
    s.players.p1.deck = [C_034, VANILLA_RED]
    const reserveBefore = s.players.p1.reserve
    act(s, "p1", { type: "activateAbility", instanceId: horus.instanceId, effectId: "ZTEST2065-HORUS-PROP-s1" })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "hand", `9a1: discard で中断する (${s.pendingChoice?.kind})`)
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    drainOrderPick(s)
    assert(s.players.p1.reserve === reserveBefore + 1, `9a1: sequence→pay→中断再開→if→revealOpen で fromGrandwalkerSkill が落ちず +1コア (got ${s.players.p1.reserve - reserveBefore})`)
    assert(horus.cores === 2, `9a1: 創界神コア1個消費 (got ${horus.cores})`)

    // 9a-2: pay.then → sequence → discard(中断→再開) → revealOpen でも fromGrandwalkerSkill が落ちない
    const s1b = game("s9a2", true)
    const horus1b = putGw(s1b, "p1", D_HORUS_PROP, 3)
    s1b.players.p1.hand = [VANILLA_RED, VANILLA_RED]
    s1b.players.p1.deck = [C_034, VANILLA_RED]
    const rb1b = s1b.players.p1.reserve
    act(s1b, "p1", { type: "activateAbility", instanceId: horus1b.instanceId, effectId: "ZTEST2065-HORUS-PROP-s2" })
    assert(s1b.pendingChoice?.kind === "card" && s1b.pendingChoice.cardZone === "hand", "9a2: pay.then 内 discard で中断する")
    act(s1b, "p1", { type: "resolveChoice", cardIndex: 0 })
    drainOrderPick(s1b)
    assert(s1b.players.p1.reserve === rb1b + 1, `9a2: pay.then→中断再開→revealOpen で +1コア (got ${s1b.players.p1.reserve - rb1b})`)

    // 9b: ホルス以外の【神技】（創界神アテナ）でのオープンでは BS47-034-e1 は発火しない
    const s2 = game("s9b")
    const athena = putGw(s2, "p1", D_ATHENA_OPEN, 3)
    s2.players.p1.deck = [C_034, VANILLA_RED, VANILLA_RED]
    const r2 = s2.players.p1.reserve
    act(s2, "p1", { type: "activateAbility", instanceId: athena.instanceId, effectId: "ZTEST2065-ATHENA-OPEN-s1" })
    assert(s2.players.p1.reserve === r2, `9b: アテナの【神技】では BS47-034-e1 は発火しない (got ${s2.players.p1.reserve - r2})`)

    // 9c: 通常のオープン効果（BS47-029 召喚時）では BS47-034-e1 は発火しない
    const s3 = game("s9c")
    s3.players.p1.hand = [C_029]
    s3.players.p1.deck = [C_034, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    const r3 = s3.players.p1.reserve
    act(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    // C_029 コスト3 + 置くコア1 = 4 消費。+1コア増えなければ r3 - 4
    assert(s3.players.p1.reserve === r3 - 4, `9c: 通常オープンでは BS47-034-e1 は発火しない (diff=${s3.players.p1.reserve - r3})`)
}

console.log("=== 10. BS47-034 天空勇士ジェト・ファルコン（G47-6 即時+1コア / e2 重疲労2体＋アルティメット回復 / e3 Lv2ターン1回復） ===")
{
    // 10a: e1 ホルスの【神技】で2枚オープンされたら即時 +2コア（その後デッキ下へ戻っても有効）
    const s = game("s10a", true)
    const horus = putGw(s, "p1", D_HORUS_SKILL, 3)
    s.players.p1.deck = [C_034, C_034, VANILLA_RED]
    const rBefore = s.players.p1.reserve
    act(s, "p1", { type: "activateAbility", instanceId: horus.instanceId, effectId: "ZTEST2065-HORUS-SKILL-s1" })
    // 召喚選択をスキップしてデッキ下へ
    assert(s.pendingChoice?.kind === "card", "10a: ホルス【神技】の召喚選択が出る")
    assert(s.players.p1.reserve === rBefore + 2, `10a: オープン直後（召喚選択前）に +2コア完了 (got ${s.players.p1.reserve - rBefore})`)
    act(s, "p1", { type: "resolveChoice" }) // skip
    drainOrderPick(s)
    assert(s.players.p1.reserve === rBefore + 2, "10a: スキップ後も +2コア維持")

    // 10b: e2 召喚時（相手スピリット/アルティメット2体を超重疲労＋自分アルティメット1体回復）
    const s2 = game("s10b")
    const foeSp = putSpirit(s2, "p2", D_FOE_BP5000, 1)
    const foeUlt = putUltimate(s2, "p2", ULT_ISHTAR, 1)
    const myUlt = putUltimate(s2, "p1", D_SOUCHO_ULT, 1)
    myUlt.isRested = true
    s2.players.p1.hand = [C_034]
    act(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(foeSp.isRested && foeSp.heavyRested === true, "10b: 相手スピリットが重疲労")
    assert(foeUlt.isRested && foeUlt.heavyRested === true, "10b: 相手アルティメットが重疲労")
    assert(!myUlt.isRested, "10b: 自分のアルティメットが回復")

    // 10c: e3 Lv2 アタック時 ターンに1回回復（2回目は回復しない、Lv1は回復しない）
    const s3 = game("s10c")
    const falcon = putSpirit(s3, "p1", C_034, 3) // Lv2
    act(s3, "p1", { type: "nextPhase" })
    act(s3, "p1", { type: "attack", instanceId: falcon.instanceId })
    assert(!falcon.isRested, "10c: Lv2の1回目アタックで回復する")
    s3.battle = null
    act(s3, "p1", { type: "attack", instanceId: falcon.instanceId })
    assert(falcon.isRested, "10c: 同一ターン2回目のアタックでは回復しない（ターン1）")

    const s4 = game("s10d")
    const falconLv1 = putSpirit(s4, "p1", C_034, 1) // Lv1
    act(s4, "p1", { type: "nextPhase" })
    act(s4, "p1", { type: "attack", instanceId: falconLv1.instanceId })
    assert(falconLv1.isRested, "10d: Lv1ではアタック時回復しない")
}

console.log("=== 11. G47-4 BS47-030 / BS47-032 ホルス【神技】同時召喚（Q7575）＋ BS47-030 e2/e3 ===")
{
    const drainSummonPay = (st: GameState): void => {
        for (let i = 0; i < 10; i++) {
            const pc = st.pendingChoice
            if (!pc || pc.kind !== "option" || !pc.options || pc.options.length === 0) break
            // 召喚確認（"召喚する" / "召喚しない"）は止め、支払い選択のみ自動で先頭を選ぶ
            if (pc.options[0] === "召喚する") break
            act(st, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        }
    }

    // 11a: 両方召喚（【神技】で D_SOUCHO_SP、自身効果で C_030）＋同時召喚（e2 召喚時選択時点で2体とも場にいる）＋《神託》差
    const s = game("s11a", true)
    const horus = putGw(s, "p1", D_HORUS_SKILL, 2)
    s.players.p1.reserve = 6
    s.players.p1.deck = [D_SOUCHO_SP, C_030, VANILLA_RED]
    const foe1 = putSpirit(s, "p2", D_FOE_BP5000, 1)
    const foe2 = putSpirit(s, "p2", D_FOE_BP12000, 1)
    foe1.isRested = true
    foe2.isRested = true
    act(s, "p1", { type: "activateAbility", instanceId: horus.instanceId, effectId: "ZTEST2065-HORUS-SKILL-s1" })
    // ステップ1: 【神技】の召喚対象を選択（index 0 = D_SOUCHO_SP）
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", "11a: 【神技】の召喚候補提示")
    act(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    // ステップ2: 自身効果の召喚確認（C_030 のみ確認が出る）
    assert(
        s.pendingChoice?.kind === "option" && s.pendingChoice.sourceCardId === C_030,
        `11a: 自身効果の召喚確認が出る (${s.pendingChoice?.kind}, src=${s.pendingChoice?.sourceCardId})`,
    )
    act(s, "p1", { type: "resolveChoice", option: "召喚する" })
    drainSummonPay(s)
    // C_030-e2 召喚時効果（疲労相手2体から1体選択）で中断する。この時点で2体ともすでに場にいる！
    assert(s.pendingChoice?.kind === "target", `11a: C_030-e2 召喚時で対象選択中断 (${s.pendingChoice?.kind})`)
    assert(s.players.p1.field.spirits.length === 2, `11a: 召喚時効果の解決時点で2体とも場に出ている (got ${s.players.p1.field.spirits.length})`)
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === D_SOUCHO_SP) &&
            s.players.p1.field.spirits.some((sp) => sp.cardId === C_030),
        "11a: D_SOUCHO_SP と C_030 の両方が場にいる",
    )
    act(s, "p1", { type: "resolveChoice", instanceId: foe1.instanceId })
    drainOrderPick(s)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === foe2.instanceId, "11a: 疲労した相手1体がデッキ下へ")
    // 《神託》確認：ホルスは2→0（コスト払い）→ D_SOUCHO_SP は神技(skipOracle)なので0、C_030 は自身効果なので+1 = 計1
    assert(horus.cores === 1, `11a: 【神技】分は神託なし・自身効果分のみ神託+1 (horus.cores=${horus.cores})`)
    // コスト確認：6 - (1+1) - (1+1) = 2
    assert(s.players.p1.reserve === 2, `11a: 2体分のコスト1+置くコア1=計4消費でリザーブ2 (got ${s.players.p1.reserve})`)

    // 11b-1: 【神技】でスキップしても、自身の効果で召喚できる（爪鳥が C_030 だけの場合）
    const s2 = game("s11b1", true)
    const horus2 = putGw(s2, "p1", D_HORUS_SKILL, 2)
    s2.players.p1.reserve = 4
    s2.players.p1.deck = [C_030, VANILLA_RED, VANILLA_RED]
    act(s2, "p1", { type: "activateAbility", instanceId: horus2.instanceId, effectId: "ZTEST2065-HORUS-SKILL-s1" })
    act(s2, "p1", { type: "resolveChoice" }) // 【神技】はスキップ
    assert(
        s2.pendingChoice?.kind === "option" && s2.pendingChoice.sourceCardId === C_030,
        "11b1: 【神技】をスキップしても C_030 が自身効果の候補に出る",
    )
    act(s2, "p1", { type: "resolveChoice", option: "召喚する" })
    drainSummonPay(s2)
    drainOrderPick(s2)
    drainSummonPay(s2)
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.field.spirits[0]!.cardId === C_030, "11b1: 自身効果のみで C_030 召喚")
    assert(horus2.cores === 1, `11b1: 自身効果での召喚なので《神託》が発揮 (+1, got ${horus2.cores})`)

    // 11b-2: 【神技】の対象に選んだ C_030 は、もう一度自分の効果の候補に出さない
    const s3 = game("s11b2", true)
    const horus3 = putGw(s3, "p1", D_HORUS_SKILL, 2)
    s3.players.p1.reserve = 6
    s3.players.p1.deck = [C_030, VANILLA_RED, VANILLA_RED]
    act(s3, "p1", { type: "activateAbility", instanceId: horus3.instanceId, effectId: "ZTEST2065-HORUS-SKILL-s1" })
    act(s3, "p1", { type: "resolveChoice", cardIndex: 0 }) // 【神技】で C_030 を選択
    // もう候補がないので自身効果の召喚確認（"召喚する"）は出ず、支払いへ進む
    assert(
        s3.pendingChoice?.options?.[0] !== "召喚する",
        `11b2: 選択済みの C_030 を再び召喚確認に出さない (${JSON.stringify(s3.pendingChoice?.options)})`,
    )
    drainSummonPay(s3)
    drainOrderPick(s3)
    assert(s3.players.p1.field.spirits.length === 1 && s3.players.p1.field.spirits[0]!.cardId === C_030, "11b2: 【神技】のみで C_030 召喚")
    assert(horus3.cores === 0, `11b2: 【神技】での召喚なので《神託》は発揮されない (got ${horus3.cores})`)

    // 11c: どちらもしない
    const s4 = game("s11c", true)
    const horus4 = putGw(s4, "p1", D_HORUS_SKILL, 2)
    s4.players.p1.reserve = 6
    s4.players.p1.deck = [D_SOUCHO_SP, C_032, VANILLA_RED]
    act(s4, "p1", { type: "activateAbility", instanceId: horus4.instanceId, effectId: "ZTEST2065-HORUS-SKILL-s1" })
    act(s4, "p1", { type: "resolveChoice" }) // 【神技】スキップ
    act(s4, "p1", { type: "resolveChoice", option: "召喚しない" }) // 自身効果スキップ
    drainOrderPick(s4)
    assert(s4.players.p1.field.spirits.length === 0, "11c: どちらもスキップなら0体召喚")
    assert(s4.players.p1.reserve === 6, "11c: リザーブ無傷")
    assert(s4.players.p1.deck.length === 3, "11c: 3枚ともデッキ下へ戻る")

    // 11d: コアが1枚分しかない（合算検算：2コアしかないので1体予約したら2体目は候補に出ない）
    const s5 = game("s11d", true)
    const horus5 = putGw(s5, "p1", D_HORUS_SKILL, 2)
    s5.players.p1.reserve = 2 // 1体分（コスト1+置くコア1=2）のみ
    s5.players.p1.deck = [D_SOUCHO_SP, C_032, VANILLA_RED]
    act(s5, "p1", { type: "activateAbility", instanceId: horus5.instanceId, effectId: "ZTEST2065-HORUS-SKILL-s1" })
    act(s5, "p1", { type: "resolveChoice", cardIndex: 0 }) // 【神技】で D_SOUCHO_SP 予約（2コア使用見込）
    // 残り0コアなので C_032 は合算検算で予約不可→確認出ずにそのまま D_SOUCHO_SP のみ召喚
    assert(s5.pendingChoice?.options?.[0] !== "召喚する", `11d: 1枚分しかコアがないので2体目は候補に出ない (${s5.pendingChoice?.kind})`)
    drainSummonPay(s5)
    drainOrderPick(s5)
    assert(s5.players.p1.field.spirits.length === 1 && s5.players.p1.field.spirits[0]!.cardId === D_SOUCHO_SP, "11d: D_SOUCHO_SP のみ召喚")
    assert(s5.players.p1.reserve === 0, `11d: リザーブ0 (got ${s5.players.p1.reserve})`)

    // 11e: 同名カード（C_030）が2枚めくれた（添字管理で2枚目を自身効果で召喚できる）
    const s6 = game("s11e", true)
    const horus6 = putGw(s6, "p1", D_HORUS_SKILL, 2)
    s6.players.p1.reserve = 6
    s6.players.p1.deck = [C_030, C_030, VANILLA_RED]
    act(s6, "p1", { type: "activateAbility", instanceId: horus6.instanceId, effectId: "ZTEST2065-HORUS-SKILL-s1" })
    act(s6, "p1", { type: "resolveChoice", cardIndex: 0 }) // 【神技】で index 0 の C_030
    assert(
        s6.pendingChoice?.kind === "option" && s6.pendingChoice.sourceCardId === C_030,
        `11e: 同名でも未選択の index 1 が自身効果の確認に出る (${s6.pendingChoice?.kind})`,
    )
    act(s6, "p1", { type: "resolveChoice", option: "召喚する" }) // 自身効果で index 1 の C_030
    drainSummonPay(s6)
    drainOrderPick(s6)
    assert(s6.players.p1.field.spirits.filter((sp) => sp.cardId === C_030).length === 2, "11e: 同名の C_030 が2体場に出る")
    assert(horus6.cores === 1, `11e: 自身効果の1体分だけ《神託》が発揮 (got ${horus6.cores})`)

    // 11h: 同じ文を持つアーミンゴ（BS47-032-e1）も、自身の効果で召喚できる
    const sh = game("s11h", true)
    const horusH = putGw(sh, "p1", D_HORUS_SKILL, 2)
    sh.players.p1.reserve = 4
    sh.players.p1.deck = [C_032, VANILLA_RED, VANILLA_RED]
    act(sh, "p1", { type: "activateAbility", instanceId: horusH.instanceId, effectId: "ZTEST2065-HORUS-SKILL-s1" })
    act(sh, "p1", { type: "resolveChoice" }) // 【神技】はスキップ
    assert(sh.pendingChoice?.kind === "option" && sh.pendingChoice.sourceCardId === C_032, "11h: アーミンゴ自身の効果の確認が出る")
    act(sh, "p1", { type: "resolveChoice", option: "召喚する" })
    drainSummonPay(sh)
    drainOrderPick(sh)
    assert(sh.players.p1.field.spirits.some((x) => x.cardId === C_032), "11h: アーミンゴを召喚した")

    // 11f: BS47-030-e3 Lv2・Lv3 アタック時：手札に戻ることができる（Lv1は不可）
    const s7 = game("s11f")
    const vturn = putSpirit(s7, "p1", C_030, 3) // Lv2
    act(s7, "p1", { type: "nextPhase" })
    act(s7, "p1", { type: "attack", instanceId: vturn.instanceId })
    assert(s7.players.p1.field.spirits.length === 0 && s7.players.p1.hand.includes(C_030), "11f: Lv2アタック時に手札へ戻る")

    const s8 = game("s11g")
    const vturnLv1 = putSpirit(s8, "p1", C_030, 1) // Lv1
    act(s8, "p1", { type: "nextPhase" })
    act(s8, "p1", { type: "attack", instanceId: vturnLv1.instanceId })
    assert(s8.players.p1.field.spirits.length === 1 && !s8.players.p1.hand.includes(C_030), "11g: Lv1では手札に戻らない")
}

console.log("=== 12. G47-5 BS47-032 天空鳥アーミンゴ（Q7574 創界神ホルスから1個ずつ置いて爪鳥スピリットを残す） ===")
{
    // 12a: 3体の爪鳥スピリットが相手の効果で破壊→創界神ホルスのコア3個のうち2体だけに1個ずつ置く（Q7574）
    const s = game("s12a", true)
    const armingo = putSpirit(s, "p1", C_032, 1)
    armingo.isRested = true
    const sp1 = putSpirit(s, "p1", D_SOUCHO_SP, 1) // 回復状態
    const sp2 = putSpirit(s, "p1", D_SOUCHO_SP, 1)
    sp2.isRested = true
    const horus = putGw(s, "p1", D_HORUS, 3)
    const foe = putSpirit(s, "p2", D_FOE_BP5000, 1)
    resolveAction(s, "p2", foe, { type: "destroy", all: true, filter: { kinds: ["spirit"], maxBp: 10000 } })
    assert(
        s.pendingChoice?.kind === "target" && s.pendingChoice.reviveLifeDistribute !== undefined,
        `12a: 創界神コア配分選択が出る (${s.pendingChoice?.kind}, prompt=${s.pendingChoice?.prompt})`,
    )
    // armingo と sp1 に1個ずつ置いて完了（sp2 には置かない）
    act(s, "p1", { type: "resolveChoice", instanceId: armingo.instanceId })
    assert(
        s.pendingChoice?.kind === "target" && !s.pendingChoice.candidates.includes(armingo.instanceId),
        "12a: perTarget:1 なので既に置いた armingo は次の候補から外れる",
    )
    act(s, "p1", { type: "resolveChoice", instanceId: sp1.instanceId })
    act(s, "p1", { type: "resolveChoice" }) // skip（2体で終了）
    assert(s.players.p1.field.spirits.length === 2, `12a: 2体だけがフィールドに残る (got ${s.players.p1.field.spirits.length})`)
    const keptArmingo = s.players.p1.field.spirits.find((sp) => sp.instanceId === armingo.instanceId)
    const keptSp1 = s.players.p1.field.spirits.find((sp) => sp.instanceId === sp1.instanceId)
    assert(!!keptArmingo && keptArmingo.isRested === true && keptArmingo.cores === 2, `12a: armingo は疲労状態のままコア2で残る (cores=${keptArmingo?.cores}, rested=${keptArmingo?.isRested})`)
    assert(!!keptSp1 && keptSp1.isRested === false && keptSp1.cores === 2, `12a: sp1 は回復状態のままコア2で残る (cores=${keptSp1?.cores}, rested=${keptSp1?.isRested})`)
    assert(s.players.p1.trashCards.includes(D_SOUCHO_SP), "12a: 置かなかった sp2 はトラッシュへ")
    assert(horus.cores === 1, `12a: 創界神ホルスのコア 3→1 (got ${horus.cores})`)

    // 12b: 相手の効果で消滅させられたときも発動する（alsoOnVanishByOpponent）
    const s2 = game("s12b")
    const armV = putSpirit(s2, "p1", C_032, 1)
    const spV = putSpirit(s2, "p1", D_SOUCHO_SP, 1)
    const horus2 = putGw(s2, "p1", D_HORUS, 2)
    const foe2 = putSpirit(s2, "p2", D_FOE_BP5000, 1)
    resolveAction(s2, "p2", foe2, { type: "removeCores", from: ["spirit"], target: "all", count: 1, to: "trash" })
    assert(
        s2.players.p1.field.spirits.some((sp) => sp.instanceId === armV.instanceId) &&
            s2.players.p1.field.spirits.some((sp) => sp.instanceId === spV.instanceId),
        "12b: 消滅時にもコア1個ずつを置いて2体とも残る",
    )
    assert(horus2.cores === 0, `12b: 2体残してホルス 2→0 (got ${horus2.cores})`)

    // 12c-1: 対話モードで爪鳥アルティメットにコアを置いてもフィールドに残らない（stayKinds: ["spirit"]）
    const s3 = game("s12c1", true)
    const arm3 = putSpirit(s3, "p1", C_032, 1)
    const ult3 = putUltimate(s3, "p1", D_SOUCHO_ULT, 1)
    const horus3 = putGw(s3, "p1", D_HORUS, 2)
    const foe3 = putSpirit(s3, "p2", D_FOE_BP5000, 1)
    resolveAction(s3, "p2", foe3, { type: "destroy", all: true, filter: { kinds: ["spirit", "ultimate"], maxBp: 20000 } })
    assert(
        s3.pendingChoice?.candidates.includes(ult3.instanceId) === true,
        "12c1: 対話では爪鳥アルティメットにも置ける（テキスト通り）",
    )
    act(s3, "p1", { type: "resolveChoice", instanceId: ult3.instanceId })
    act(s3, "p1", { type: "resolveChoice", instanceId: arm3.instanceId })
    assert(s3.players.p1.field.spirits.length === 1 && s3.players.p1.field.spirits[0]!.instanceId === arm3.instanceId, "12c1: スピリットは残る")
    assert(s3.players.p1.field.ultimates.length === 0 && s3.players.p1.trashCards.includes(D_SOUCHO_ULT), "12c1: アルティメットはコアを置いても残らずトラッシュへ")
    assert(horus3.cores === 0, `12c1: ホルスから2個移動済み (got ${horus3.cores})`)

    // 12c-2: 非対話（AI）はスピリットだけに置き、アルティメットにコアを無駄に置かない
    const s4 = game("s12c2", false)
    const arm4 = putSpirit(s4, "p1", C_032, 1)
    putUltimate(s4, "p1", D_SOUCHO_ULT, 1)
    const horus4 = putGw(s4, "p1", D_HORUS, 2)
    const foe4 = putSpirit(s4, "p2", D_FOE_BP5000, 1)
    resolveAction(s4, "p2", foe4, { type: "destroy", all: true, filter: { kinds: ["spirit", "ultimate"], maxBp: 20000 } })
    assert(s4.players.p1.field.spirits.length === 1 && s4.players.p1.field.spirits[0]!.instanceId === arm4.instanceId, "12c2: AIはスピリットだけ残す")
    assert(s4.players.p1.field.ultimates.length === 0, "12c2: アルティメットはトラッシュへ")
    assert(horus4.cores === 1, `12c2: AIはアルティメットに置かずホルスのコアを1個温存 (got ${horus4.cores})`)

    // 12d: 創界神ホルスのコアが足りない（0個なら発動不可、1個で2体離れるなら1体のみ残る）
    const s5 = game("s12d1", true)
    putSpirit(s5, "p1", C_032, 1)
    putGw(s5, "p1", D_HORUS, 0)
    const foe5 = putSpirit(s5, "p2", D_FOE_BP5000, 1)
    resolveAction(s5, "p2", foe5, { type: "destroy", all: true, filter: { kinds: ["spirit"], maxBp: 10000 } })
    assert(s5.pendingChoice === null && s5.players.p1.field.spirits.length === 0, "12d1: ホルス0コアなら選択が出ず破壊")

    const s6 = game("s12d2", true)
    const arm6 = putSpirit(s6, "p1", C_032, 1)
    putSpirit(s6, "p1", D_SOUCHO_SP, 1)
    const horus6 = putGw(s6, "p1", D_HORUS, 1)
    const foe6 = putSpirit(s6, "p2", D_FOE_BP5000, 1)
    resolveAction(s6, "p2", foe6, { type: "destroy", all: true, filter: { kinds: ["spirit"], maxBp: 10000 } })
    act(s6, "p1", { type: "resolveChoice", instanceId: arm6.instanceId })
    assert(s6.pendingChoice === null, "12d2: 1個使い切ったら即終了")
    assert(s6.players.p1.field.spirits.length === 1 && s6.players.p1.field.spirits[0]!.instanceId === arm6.instanceId, "12d2: 1体だけ残る")
    assert(horus6.cores === 0, "12d2: ホルスは0コア")
}

console.log("すべてのチェックに合格しました 🎉（part2065）")
