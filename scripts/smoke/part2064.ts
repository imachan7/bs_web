// smoke パート2064（BS46-u10 創界神関連 12枚全網羅：BS46-072・081・082・088・089・091・092・094・095・10thX01・CP02・XX02）
import { assert, createGame, createInstance, effectiveBp, enableSoulCore, handleAction, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { Color, EffectDef } from "../../server/src/type"
import { symbolUnitsForInstance } from "../../shared/rules/symbols"
import { cantActByTimed } from "../../shared/rules/constraints"
import { canBlock } from "../../shared/block"
import { isBurstSetImmune } from "../../shared/rules/level"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const BLUE_NEXUS = "BS03-116" // 英雄の喪失（青1色・通常ネクサス）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・オリン）
const SET = "BS45-X09" // 創界神セト（青1色・エジット）
const BS45_034 = "BS45-034" // ハンター・アクタイオーン（白創界神の「デッキからトラッシュ」のみ・オープン後破棄では不発）
const WIESEL = "BS46-002" // ゴッドシーカー サンダー・Z・ウィゼル
const RENA = "BS46-020" // ゴッドシーカー 司書ドール†レナ†
const JUKI_SP = "BS46-028" // 呪鬼スピリット
const BURST_SP = "BS46-037" // 通常バースト（anySpiritAttacked・非Sバースト）
const BASTET = "BS46-055" // ゴッドシーカー 猫女神バステト（想獣）
const ULT_C4 = "BS46-075" // 天空勇士アイビージャ（コスト4アルティメット・召喚条件：緑スピリット1体以上）
const CHOSA_SP = "BS46-RV003" // 調査員ラーテン（調査員）
const SOUL_DRAGON = "BS31-X01" // 戦国龍ソウルドラゴン（武竜・名前にソウルドラゴン）
const SBURST_SP = "BS32-007" // Sバースト（相手による自分のスピリット破壊後）

const C_072 = "BS46-072" // 神海賊キャプテン・ダフネ
const C_081 = "BS46-081" // 光輝鎧サンダー・Z・ブレイヴ
const C_082 = "BS46-082" // 鬼死王龍デス・ラードン
const C_088 = "BS46-088" // ヘラの聖堂神殿
const C_089 = "BS46-089" // アテナの城塞神殿
const C_091 = "BS46-091" // Zフレイム
const C_092 = "BS46-092" // カースレクイエム
const C_094 = "BS46-094" // ツンドラクラッシュ
const C_095 = "BS46-095" // シアーハートアタック
const C_10TH = "BS46-10thX01" // 幻羅龍の覇王ガイ・ヤマト・アスラ
const C_CP02 = "BS46-CP02" // 烈火 幸村
const C_XX02 = "BS46-XX02" // 創界神アンターク

// 未実装の創界神名（ゼウス／ヘラ／アテナ／ラー）と検証用ダミーカード
const D_ZEUS = "ZTEST2064-GW-ZEUS"
const D_HERA = "ZTEST2064-GW-HERA"
const D_ATHENA = "ZTEST2064-GW-ATHENA"
const D_RA = "ZTEST2064-GW-RA"
const D_ONDESTROY_SP = "ZTEST2064-SP-ONDESTROY"
const D_HIGH_BP_SP = "ZTEST2064-SP-HIGHBP"
const D_HOST_C4 = "ZTEST2064-SP-HOST4"
const D_WHITE_OPEN = "ZTEST2064-SP-WOPEN"
const D_SUMMON_EFF_SP = "ZTEST2064-SP-SUMEFF"
const D_ONDESTROY_KILL_SP = "ZTEST2064-SP-ONDESTROY-KILL"
const D_SUMMON_EFF_BRAVE = "ZTEST2064-BR-SUMEFF"
const D_ULT_C8_GREEN = "ZTEST2064-ULT-C8"
const D_JUKI_HOST = "ZTEST2064-SP-JUKI-HOST"
const D_SIBYLLA = "ZTEST2064-SP-SIBYLLA"
const D_NO_BOUNCE_SELF = "ZTEST2064-SP-NOBOUNCE-SELF"
const D_NO_BOUNCE_AURA = "ZTEST2064-SP-NOBOUNCE-AURA"
const D_ARMOR_AURA = "ZTEST2064-SP-ARMOR-AURA"
const D_HEAVY_ARMOR_W = "ZTEST2064-SP-HEAVYARMOR-W"
const D_STAY_ON_BOUNCE = "ZTEST2064-SP-STAY-BOUNCE"

function regGw(cardId: string, name: string, color: Color, family: string[]): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        colors: [color],
        cost: 2,
        reduction: [],
        family: ["創界神", ...family],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 5, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        oracle: { targets: [], limit: null },
        effects: [],
    })
}

function regSp(cardId: string, name: string, color: Color, cost: number, bp: number, family: string[], effects: EffectDef[] = []): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: [color],
        cost,
        reduction: [],
        family,
        levels: [
            { level: 1, cores: 1, bp },
            { level: 2, cores: 3, bp: bp + 3000 },
        ],
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    })
}

regGw(D_ZEUS, "創界神ゼウス", "red", ["オリン"])
regGw(D_HERA, "創界神ヘラ", "purple", ["オリン"])
regGw(D_ATHENA, "創界神アテナ", "white", ["オリン"])
regGw(D_RA, "創界神ラー", "yellow", ["エジット"])
regSp(D_ONDESTROY_SP, "テスト破壊時ドロー", "red", 3, 4000, ["地竜"], [
    {
        id: `${D_ONDESTROY_SP}-e1`,
        kind: "triggered",
        trigger: "onDestroy",
        levels: [1, 2],
        optional: false,
        action: { type: "draw", count: 1 },
    },
])
regSp(D_HIGH_BP_SP, "テスト高BPスピリット", "red", 6, 12000, ["地竜"])
regSp(D_HOST_C4, "テストコスト4合体先", "red", 4, 5000, ["皇獣"])
regSp(D_WHITE_OPEN, "テスト白オープン", "white", 3, 3000, ["機人"], [
    {
        id: `${D_WHITE_OPEN}-e1`,
        kind: "triggered",
        trigger: "onSummon",
        levels: [1, 2],
        optional: false,
        action: {
            type: "sequence",
            actions: [
                { type: "revealOpen", count: 3 },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
                { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
            ],
        },
    },
])
regSp(D_SUMMON_EFF_SP, "テスト召喚時ドロー", "red", 3, 3000, ["地竜"], [
    {
        id: `${D_SUMMON_EFF_SP}-e1`,
        kind: "triggered",
        trigger: "onSummon",
        levels: [1, 2],
        optional: false,
        action: { type: "draw", count: 1 },
    },
])
regSp(D_ONDESTROY_KILL_SP, "テスト破壊時1ドロー＋相手破壊", "red", 5, 12000, ["地竜"], [
    {
        id: `${D_ONDESTROY_KILL_SP}-e1`,
        kind: "triggered",
        trigger: "onDestroy",
        levels: [1, 2],
        optional: false,
        action: {
            type: "sequence",
            actions: [
                { type: "draw", count: 1 },
                { type: "destroy", count: 1, filter: { kinds: ["spirit"] } },
            ],
        },
    },
])
CARD_DB.set(D_SUMMON_EFF_BRAVE, {
    cardId: D_SUMMON_EFF_BRAVE,
    name: "テスト召喚時ブレイヴ",
    type: "brave",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["星魂"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: [],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    braveKind: "normal",
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 1 },
    effects: [
        {
            id: `${D_SUMMON_EFF_BRAVE}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})
CARD_DB.set(D_ULT_C8_GREEN, {
    cardId: D_ULT_C8_GREEN,
    name: "テストコスト8アルティメット",
    type: "ultimate",
    colors: ["green"],
    cost: 8,
    reduction: [],
    family: ["爪鳥"],
    levels: [
        { level: 3, cores: 1, bp: 12000 },
        { level: 4, cores: 3, bp: 18000 },
    ],
    symbol: ["ultimate"],
    flash: false,
    rarity: "X",
    limited: false,
    effect: "",
    summonConditionText: "自分の緑スピリット1体以上",
    summonCondition: { count: { ownSpirits: { color: "green" } }, atLeast: 1 },
    effects: [],
})
regSp(D_JUKI_HOST, "テスト呪鬼破壊時持ち", "purple", 4, 4000, ["呪鬼"], [
    {
        id: `${D_JUKI_HOST}-e1`,
        kind: "triggered",
        trigger: "onDestroy",
        levels: [1, 2],
        optional: false,
        action: { type: "draw", count: 1 },
    },
    {
        id: `${D_JUKI_HOST}-e2`,
        kind: "triggered",
        trigger: "onDestroy",
        levels: [1, 2],
        condition: { selfDestroyedByOpponent: true },
        optional: false,
        action: { type: "draw", count: 3 },
    },
    {
        id: `${D_JUKI_HOST}-e3`,
        kind: "triggered",
        trigger: "onDestroy",
        levels: [2],
        optional: false,
        action: { type: "draw", count: 2 },
    },
])
regSp(D_SIBYLLA, "ゴッドシーカー 鋼鉄乙女005シビュラ", "white", 1, 1000, ["武装", "界渡"], [
    {
        id: `${D_SIBYLLA}-e1`,
        kind: "triggered",
        trigger: "onSummon",
        levels: [1, 2],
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
regSp(D_NO_BOUNCE_SELF, "テスト自バウンス耐性", "white", 3, 3000, ["武装"], [
    {
        id: `${D_NO_BOUNCE_SELF}-e1`,
        kind: "immunityGrant",
        levels: [1, 2],
        target: "self",
        against: "bounce",
    },
])
regSp(D_NO_BOUNCE_AURA, "テスト全体バウンス耐性付与", "white", 4, 4000, ["武装"], [
    {
        id: `${D_NO_BOUNCE_AURA}-e1`,
        kind: "immunityGrant",
        levels: [1, 2],
        target: "ownAll",
        against: "bounce",
    },
])
regSp(D_ARMOR_AURA, "テスト重装甲白付与", "white", 4, 4000, ["武装"], [
    {
        id: `${D_ARMOR_AURA}-e1`,
        kind: "keywordGrant",
        levels: [1, 2],
        target: "ownAll",
        familyFilter: "地竜",
        keyword: "heavyArmor",
        colors: ["white"],
    },
])
regSp(D_HEAVY_ARMOR_W, "テスト自重装甲白", "white", 4, 5000, ["武装"], [
    {
        id: `${D_HEAVY_ARMOR_W}-e1`,
        kind: "keyword",
        levels: [1, 2],
        keyword: "heavyArmor",
        colors: ["white"],
    },
])
regSp(D_STAY_ON_BOUNCE, "テストバウンス残存", "white", 3, 3000, ["武装"], [
    {
        id: `${D_STAY_ON_BOUNCE}-e1`,
        kind: "reviveOnDestroy",
        levels: [1, 2],
        scope: "self",
        when: { byOpponent: true },
        alsoOnReturn: "handOrDeck",
        optional: true,
        revived: { rested: true },
    },
])

function game(seed: string, phase: "main" | "attack" = "main"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 15
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 25 }, () => VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number, rested = false) {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores: number, rested = false) {
    const inst = createInstance(cardId, 3, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    return inst
}

function putGW(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function setBurst(s: GameState, pid: PlayerId, cardId: string): void {
    s.players[pid].burstSet = true
    s.players[pid].burst = cardId
}

function drainChoices(s: GameState, accept = true): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (!accept && c.optional && c.kind !== "option") {
            assert(handleAction(s, c.pid, { type: "resolveChoice" }) === null, "optional 辞退")
        } else if (c.orderPick) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", order: c.orderPick.keys }) === null, "orderPick 解決")
        } else if (c.kind === "option" && c.options && c.options.length > 0) {
            if (!accept && c.optional && c.options.length === 1) {
                assert(handleAction(s, c.pid, { type: "resolveChoice" }) === null, "option 辞退")
            } else {
                const opt = accept ? c.options[0]! : c.options[c.options.length - 1]!
                assert(handleAction(s, c.pid, { type: "resolveChoice", option: opt }) === null, `option 解決: ${opt}`)
            }
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }) === null, "card 解決")
        } else if (c.candidates && c.candidates.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }) === null, "target 解決")
        } else {
            break
        }
    }
}

console.log("=== 1. BS46-072（e1 召喚時青1色創界神+3 / e2 離脱時ボイド送り / e3 フラッシュ青1色創界神疲労でバトル中破壊） ===")
{
    const s = game("2064-072-1", "main")
    const gwBlue = putGW(s, "p1", SET, 0)
    const gwMulti = putGW(s, "p1", C_XX02, 0)
    s.players.p1.hand.push(C_072)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "BS46-072 召喚")
    drainChoices(s)
    assert(gwBlue.cores === 3, `e1: 青1色創界神にコア3個（実際=${gwBlue.cores}）`)
    assert(gwMulti.cores === 0, `e1: 混色創界神は対象外（実際=${gwMulti.cores}）`)

    const daphne = s.players.p1.field.spirits.find((sp) => sp.cardId === C_072)!
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { instanceIn: [daphne.instanceId] } })
    drainChoices(s)
    assert(gwBlue.cores === 0, `e2(破壊): 青1色創界神のコアが3個減る（実際=${gwBlue.cores}）`)

    gwBlue.cores = 2
    const daphne2 = putSpirit(s, "p1", C_072, 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { instanceIn: [daphne2.instanceId] } })
    drainChoices(s)
    assert(gwBlue.cores === 0, `e2(バウンス): 残り2個がボイドへ（実際=${gwBlue.cores}）`)

    gwBlue.cores = 3
    const daphne3 = putSpirit(s, "p1", C_072, 1)
    resolveAction(s, "p2", null, { type: "removeCores", from: ["spirit"], count: 1, to: "reserve", filter: { instanceIn: [daphne3.instanceId] } })
    drainChoices(s)
    assert(gwBlue.cores === 0, `e2(消滅): 青1色創界神のコアが3個減る（実際=${gwBlue.cores}）`)

    const s3 = game("2064-072-3", "attack")
    const daphneLv2 = putSpirit(s3, "p1", C_072, 2)
    putNexus(s3, "p1", BLUE_NEXUS, 0)
    putGW(s3, "p1", C_XX02, 0)
    const oppBattling = putSpirit(s3, "p2", VANILLA, 1)
    const oppBench = putSpirit(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: daphneLv2.instanceId }) === null, "アタック宣言")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s3, "p2", { type: "block", instanceId: oppBattling.instanceId }) === null, "ブロック宣言")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "ブロック後p2パス")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: daphneLv2.instanceId, effectId: "BS46-072-e3" }) !== null, "e3: 青1色創界神が無ければ起動不可")
    const gwBlue3 = putGW(s3, "p1", SET, 0)
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: daphneLv2.instanceId, effectId: "BS46-072-e3" }) === null, "e3: 青1色創界神を疲労させて起動")
    drainChoices(s3)
    assert(gwBlue3.isRested, "e3: 青1色創界神が疲労")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppBattling.instanceId), "e3: バトル中の相手スピリットが破壊")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppBench.instanceId), "e3: バトル外の相手スピリットは無傷")
}

console.log("=== 2. BS46-081（e1 オリン創界神+1 / e2 合体中アタック時バトルで相手だけ破壊なら効果抑止 / e3 合体中アタック時1ドロー） ===")
{
    const s = game("2064-081-1", "main")
    const gwOlym = putGW(s, "p1", APOLLON, 0)
    const host = putSpirit(s, "p1", D_HOST_C4, 1)
    s.players.p1.hand.push(C_081)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "BS46-081 合体召喚")
    drainChoices(s)
    assert(gwOlym.cores === 1, `e1: オリン創界神にコア+1（実際=${gwOlym.cores}）`)

    s.phase = "attack"
    const oppWeak = putSpirit(s, "p2", D_ONDESTROY_SP, 1)
    const p1HandBefore = s.players.p1.hand.length
    const p2HandBefore = s.players.p2.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットでアタック")
    drainChoices(s)
    assert(s.players.p1.hand.length === p1HandBefore + 1, "e3: 合体中アタック時1ドロー")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppWeak.instanceId }) === null, "弱スピリットでブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "ブロック後p1パス")
    drainChoices(s)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppWeak.instanceId), "相手スピリットがバトル破壊")
    assert(s.players.p2.hand.length === p2HandBefore, `e2: 相手だけ破壊したので破壊時ドローは発揮されない（p2手札=${s.players.p2.hand.length}）`)

    // 相打ち（両方 BP9000）では相手の破壊時ドローは抑止されない
    const s2 = game("2064-081-2", "main")
    const host2 = putSpirit(s2, "p1", D_HOST_C4, 1)
    s2.players.p1.hand.push(C_081)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId }) === null, "相打ち用合体召喚")
    drainChoices(s2)
    s2.phase = "attack"
    const oppSame = putSpirit(s2, "p2", D_ONDESTROY_SP, 1)
    resolveAction(s2, "p2", null, { type: "timedEffect", duration: "turn", side: "own", filter: { instanceIn: [oppSame.instanceId] }, content: [{ type: "bp", amount: 5000 }] })
    assert(effectiveBp(s2, "p2", oppSame) === 9000, "相手BP9000で相打ち条件")
    const p2Hand2 = s2.players.p2.hand.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "相打ちアタック")
    drainChoices(s2)
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppSame.instanceId }) === null, "相打ちブロック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス2")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス2")
    drainChoices(s2)
    assert(s2.players.p2.hand.length === p2Hand2 + 1, `e2(相打ち): 両方破壊のため破壊時ドローが発揮される（p2手札=${s2.players.p2.hand.length}）`)
}

console.log("=== 3. BS46-088（e1 紫オープン界渡ブレイヴ扱い / e2 呪鬼相手破壊でヘラ+1 / e3 Lv2破壊時ヘラ+1で残存・辞退分岐） ===")
{
    const s1 = game("2064-088-1", "main")
    s1.players.p1.deck.unshift(C_088, VANILLA, VANILLA)
    s1.players.p1.hand.push(RENA)
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "レナ召喚")
    drainChoices(s1)
    assert(s1.players.p1.hand.includes(C_088), "e1: 紫オープンで界渡ブレイヴ扱いとして手札に加わる")

    const s2 = game("2064-088-2", "main")
    putNexus(s2, "p1", C_088, 0)
    const hera = putGW(s2, "p1", D_HERA, 0)
    const juki = putSpirit(s2, "p1", JUKI_SP, 1)
    const nonJuki = putSpirit(s2, "p1", VANILLA, 1)
    const oppSrc = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSrc, { type: "destroy", count: 1, filter: { instanceIn: [nonJuki.instanceId] } })
    drainChoices(s2)
    assert(hera.cores === 0, "e2: 非呪鬼の破壊ではヘラにコアが増えない")
    resolveAction(s2, "p2", oppSrc, { type: "destroy", count: 1, filter: { instanceIn: [juki.instanceId] } })
    drainChoices(s2)
    assert(hera.cores === 1, `e2: 相手による呪鬼破壊でヘラ+1（実際=${hera.cores}）`)

    const s3 = game("2064-088-3", "main")
    s3.interactiveTargets = true
    const nx = putNexus(s3, "p1", C_088, 2)
    const hera3 = putGW(s3, "p1", D_HERA, 0)
    const oppSrc3 = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", oppSrc3, { type: "destroy", count: 1, nexus: "only", filter: { instanceIn: [nx.instanceId] } })
    assert(s3.pendingChoice !== null, "e3: 残存確認の選択が出る")
    drainChoices(s3, true)
    assert(s3.players.p1.field.nexuses.some((n) => n.instanceId === nx.instanceId && n.isRested), "e3(承諾): 疲労状態で残る")
    assert(hera3.cores === 1, `e3(承諾): ヘラにコア+1（実際=${hera3.cores}）`)

    resolveAction(s3, "p2", oppSrc3, { type: "destroy", count: 1, nexus: "only", filter: { instanceIn: [nx.instanceId] } })
    assert(s3.pendingChoice !== null, "e3: 2回目も選択が出る")
    drainChoices(s3, false)
    assert(!s3.players.p1.field.nexuses.some((n) => n.instanceId === nx.instanceId), "e3(辞退): 破壊されて場から離れる")
    assert(hera3.cores === 1, "e3(辞退): ヘラのコアは増えない")

    const s4 = game("2064-088-4", "main")
    const nx4 = putNexus(s4, "p1", C_088, 2)
    const oppSrc4 = putSpirit(s4, "p2", VANILLA, 1)
    resolveAction(s4, "p2", oppSrc4, { type: "destroy", count: 1, nexus: "only", filter: { instanceIn: [nx4.instanceId] } })
    drainChoices(s4)
    assert(!s4.players.p1.field.nexuses.some((n) => n.instanceId === nx4.instanceId), "e3(ヘラ無し): 残存できず破壊")
}

console.log("=== 4. BS46-089（e1 白オープン / e2 アタックステップ相手手札増加で1ドロー・同名除外・重複不可・任意辞退 / e3 Lv2フラッシュバトル終了） ===")
{
    const s1 = game("2064-089-1", "main")
    s1.players.p1.deck.unshift(C_089, VANILLA, VANILLA)
    s1.players.p1.hand.push(D_WHITE_OPEN)
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "白オープン召喚")
    drainChoices(s1)
    assert(s1.players.p1.hand.includes(C_089), "e1: 白オープンで界渡ブレイヴ扱いとして手札に加わる")

    const s2 = game("2064-089-2", "attack")
    s2.interactiveTargets = true
    putNexus(s2, "p1", C_089, 0)
    putNexus(s2, "p1", C_089, 0)
    putNexus(s2, "p2", C_089, 0)
    const p1Before = s2.players.p1.hand.length
    const p2Before = s2.players.p2.hand.length
    resolveAction(s2, "p2", null, { type: "draw", count: 1 })
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "e2: p1に任意ドロー確認が出る")
    drainChoices(s2, true)
    assert(s2.players.p1.hand.length === p1Before + 1, `e2: 重複せず1枚だけドロー（実際=${s2.players.p1.hand.length - p1Before}）`)
    assert(s2.players.p2.hand.length === p2Before + 1, `e2: 相手の城塞神殿は城塞神殿の効果に連鎖しない（p2増分=${s2.players.p2.hand.length - p2Before}）`)

    const p1BeforeDecline = s2.players.p1.hand.length
    resolveAction(s2, "p2", null, { type: "draw", count: 1 })
    assert(s2.pendingChoice !== null, "e2(辞退): 任意確認が出る")
    drainChoices(s2, false)
    assert(s2.players.p1.hand.length === p1BeforeDecline, "e2(辞退): ドローしない")

    const s3 = game("2064-089-3", "attack")
    s3.turnPlayer = "p2"
    const nx3 = putNexus(s3, "p1", C_089, 1)
    const athena = putGW(s3, "p1", D_ATHENA, 6)
    const oppAtk = putSpirit(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック宣言")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: nx3.instanceId, effectId: "BS46-089-e3" }) === null, "e3: 起動でバトル終了")
    drainChoices(s3)
    assert(athena.cores === 3, `e3: アテナのコア3個消費（実際=${athena.cores}）`)
    assert(s3.battle === null, "e3: バトルが終了している")
    const oppAtk2 = putSpirit(s3, "p2", VANILLA, 1)
    assert(handleAction(s3, "p2", { type: "attack", instanceId: oppAtk2.instanceId }) === null, "2回目アタック")
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: nx3.instanceId, effectId: "BS46-089-e3" }) !== null, "e3: 同一ターン2回目は不可")
}

console.log("=== 5. BS46-091（e1 ウィゼルオープン回収+創界神コア+1 / e2 ゼウス神託＆オープン破棄Q25600・BS45-034不発 / e3 フラッシュ破壊＋アタックステップ終了封じ） ===")
{
    const s1 = game("2064-091-1", "main")
    s1.interactiveTargets = true
    const zeus = putGW(s1, "p1", D_ZEUS, 0)
    s1.players.p1.deck.unshift(C_091, VANILLA, VANILLA)
    s1.players.p1.hand.push(WIESEL)
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "ウィゼル召喚")
    assert(s1.pendingChoice !== null, "e1: オープン回収の任意確認が出る")
    drainChoices(s1, true)
    assert(s1.players.p1.hand.includes(C_091), "e1(承諾): BS46-091 が手札に加わる")
    assert(zeus.cores === 1, `e1(承諾): thenIfAdded で創界神+1（実際=${zeus.cores}）`)

    // e1 辞退：ゴッドシーカーのオープンで手札に加えるのを断ったあと、もう一度聞かれない
    const s1b = game("2064-091-1b", "main")
    s1b.interactiveTargets = true
    const zeus1b = putGW(s1b, "p1", D_ZEUS, 0)
    s1b.players.p1.deck.unshift(C_091, VANILLA, VANILLA)
    s1b.players.p1.hand.push(WIESEL)
    assert(handleAction(s1b, "p1", { type: "summon", handIndex: 0 }) === null, "ウィゼル召喚(辞退)")
    let offerCount = 0
    for (let i = 0; i < 20 && s1b.pendingChoice; i++) {
        const c = s1b.pendingChoice
        if (c.kind === "option" && c.options?.includes("手札に加える")) {
            offerCount++
            assert(handleAction(s1b, c.pid, { type: "resolveChoice", option: c.options[c.options.length - 1]! }) === null, "Zフレイム回収を辞退")
        } else if (c.orderPick) {
            assert(handleAction(s1b, c.pid, { type: "resolveChoice", order: c.orderPick.keys }) === null, "orderPick")
        } else if (c.kind === "option" && c.options && c.options.length > 0) {
            assert(handleAction(s1b, c.pid, { type: "resolveChoice", option: c.options[0]! }) === null, "option")
        } else {
            break
        }
    }
    assert(offerCount === 1, `e1(辞退): 回収確認は1回だけで再提示されない（実際=${offerCount}）`)
    assert(!s1b.players.p1.hand.includes(C_091), "e1(辞退): 手札に加わらない")
    assert(zeus1b.cores === 0, "e1(辞退): 創界神コアも増えない")

    // e2: 創界神ゼウスの神託でトラッシュに置かれたとき回収＆創界神+1
    const s2 = game("2064-091-2", "main")
    s2.players.p1.deck.unshift(C_091, VANILLA, VANILLA)
    s2.players.p1.hand.push(D_ZEUS)
    assert(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "ゼウス配置で神託3枚落とし")
    drainChoices(s2, true)
    const zeus2 = s2.players.p1.field.grandwalkers.find((g) => g.cardId === D_ZEUS)!
    assert(s2.players.p1.hand.includes(C_091), "e2: ゼウス神託落ちから手札へ回収")
    assert(zeus2.cores === 1, `e2: 回収後に創界神+1（実際=${zeus2.cores}）`)

    // e2 (Q25600): 創界神ゼウスの効果でオープン→破棄（rest:"trash"）でも BS46-091 は聞かれる
    const s2q = game("2064-091-2q", "main")
    s2q.interactiveTargets = true
    const zeusQ = putGW(s2q, "p1", D_ZEUS, 0)
    s2q.players.p1.deck.unshift(C_091, VANILLA)
    resolveAction(s2q, "p1", zeusQ, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 2 },
            { type: "revealRest", destPid: "p1", rest: "trash" },
        ],
    })
    assert(s2q.pendingChoice !== null, "e2(Q25600): 創界神のオープン後破棄で BS46-091 が聞かれる")
    drainChoices(s2q, true)
    assert(s2q.players.p1.hand.includes(C_091) && zeusQ.cores === 1, "e2(Q25600): 回収＋創界神+1")

    // 対照 (Q256): 白の創界神の効果でオープン→破棄では BS45-034（「デッキから」付き）は聞かれない
    const s2n = game("2064-091-2n", "main")
    s2n.interactiveTargets = true
    const athenaN = putGW(s2n, "p1", D_ATHENA, 0)
    s2n.players.p1.deck.unshift(BS45_034, VANILLA)
    resolveAction(s2n, "p1", athenaN, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 2 },
            { type: "revealRest", destPid: "p1", rest: "trash" },
        ],
    })
    assert(s2n.pendingChoice === null, "対照(Q256): オープン後破棄では BS45-034 は聞かれない")
    assert(s2n.players.p1.trashCards.includes(BS45_034), "対照(Q256): BS45-034 はトラッシュに残る")

    // e3: フラッシュでBP合計15000まで破壊＋ゼウスのコア1個ボイドで相手のアタックステップ終了封じ
    const s3 = game("2064-091-3", "attack")
    const zeus3 = putGW(s3, "p1", D_ZEUS, 2)
    const myAtk = putSpirit(s3, "p1", VANILLA, 1)
    putSpirit(s3, "p2", D_HIGH_BP_SP, 1)
    s3.players.p1.hand.push(C_091)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS46-091 フラッシュ使用")
    drainChoices(s3, true)
    assert(s3.players.p2.field.spirits.length === 0, "e3: BP12000の相手スピリットを破壊")
    assert(zeus3.cores === 1, `e3: ゼウスのコア1個消費（実際=${zeus3.cores}）`)
    assert(
        s3.timedEffects.some((t) => t.content.some((c) => c.type === "playerRule" && c.rule.type === "attackStepEndPrevented")),
        "e3: 相手の効果でアタックステップを終了できないルールが付与",
    )
}

console.log("=== 6. BS46-092（e1 レナオープン回収+創界神+1 / e2 ヘラ神託回収+創界神+1 / e3 疲労2体破壊＋アタックステップ終了封じ） ===")
{
    const s1 = game("2064-092-1", "main")
    const hera = putGW(s1, "p1", D_HERA, 0)
    s1.players.p1.deck.unshift(C_092, VANILLA, VANILLA)
    s1.players.p1.hand.push(RENA)
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "レナ召喚")
    drainChoices(s1, true)
    assert(s1.players.p1.hand.includes(C_092) && hera.cores === 1, "e1: レナオープンで回収＋創界神+1")

    const s2 = game("2064-092-2", "main")
    s2.players.p1.deck.unshift(C_092, VANILLA, VANILLA)
    s2.players.p1.hand.push(D_HERA)
    assert(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "ヘラ配置神託")
    drainChoices(s2, true)
    const hera2 = s2.players.p1.field.grandwalkers.find((g) => g.cardId === D_HERA)!
    assert(s2.players.p1.hand.includes(C_092) && hera2.cores === 1, "e2: ヘラ神託落ちから回収＋創界神+1")

    const s3 = game("2064-092-3", "attack")
    const hera3 = putGW(s3, "p1", D_HERA, 2)
    const myAtk = putSpirit(s3, "p1", VANILLA, 1)
    putSpirit(s3, "p2", VANILLA, 1, true)
    putSpirit(s3, "p2", VANILLA, 1, true)
    const oppFresh = putSpirit(s3, "p2", VANILLA, 1, false)
    s3.players.p1.hand.push(C_092)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS46-092 使用")
    drainChoices(s3, true)
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p2.field.spirits[0]!.instanceId === oppFresh.instanceId, "e3: 疲労2体のみ破壊され回復スピリットは無傷")
    assert(hera3.cores === 1, "e3: ヘラのコア1個消費")
}

console.log("=== 7. BS46-095（e1 バステトオープン回収+創界神+1 / e2 ラー神託回収+創界神+1 / e3 BP以下アタックブロック封じ＋想獣全回復） ===")
{
    const s1 = game("2064-095-1", "main")
    const ra = putGW(s1, "p1", D_RA, 0)
    s1.players.p1.deck.unshift(C_095, VANILLA, VANILLA)
    s1.players.p1.hand.push(BASTET)
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "バステト召喚")
    drainChoices(s1, true)
    assert(s1.players.p1.hand.includes(C_095) && ra.cores === 1, "e1: バステトオープンで回収＋創界神+1")

    const s2 = game("2064-095-2", "main")
    s2.players.p1.deck.unshift(C_095, VANILLA, VANILLA)
    s2.players.p1.hand.push(D_RA)
    assert(handleAction(s2, "p1", { type: "setNexus", handIndex: 0 }) === null, "ラー配置神託")
    drainChoices(s2, true)
    const ra2 = s2.players.p1.field.grandwalkers.find((g) => g.cardId === D_RA)!
    assert(s2.players.p1.hand.includes(C_095) && ra2.cores === 1, "e2: ラー神託落ちから回収＋創界神+1")

    const s3 = game("2064-095-3", "attack")
    const ra3 = putGW(s3, "p1", D_RA, 3)
    const myAtk = putSpirit(s3, "p1", VANILLA, 1)
    const mySoju = putSpirit(s3, "p1", BASTET, 1, true)
    const myOther = putSpirit(s3, "p1", VANILLA, 1, true)
    const oppSmallSp = putSpirit(s3, "p2", VANILLA, 1)
    const oppBigSp = putSpirit(s3, "p2", D_HIGH_BP_SP, 1)
    const oppUlt = putUlt(s3, "p2", ULT_C4, 1)
    s3.players.p1.hand.push(C_095)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS46-095 使用")
    drainChoices(s3, true)
    assert(cantActByTimed(s3, oppSmallSp, "attack") && canBlock(s3, "p2", oppSmallSp, "p1", myAtk) !== null, "e3: BP10000以下相手スピリットはアタック/ブロック不可")
    assert(!cantActByTimed(s3, oppBigSp, "attack") && canBlock(s3, "p2", oppBigSp, "p1", myAtk) === null, "e3: BP12000相手スピリットは影響なし")
    assert(cantActByTimed(s3, oppUlt, "attack") && canBlock(s3, "p2", oppUlt, "p1", myAtk) !== null, "e3: BP20000以下相手アルティメットはアタック/ブロック不可")
    assert(ra3.cores === 0, "e3: ラーのコア3個消費")
    assert(!mySoju.isRested, "e3: 想獣スピリットが回復")
    assert(myOther.isRested, "e3: 非想獣スピリットは疲労のまま")
}

console.log("=== 8. BS46-10thX01（e1 コア4個以上創界神でバースト耐性 / e2・e3 両バースト / e4 Lv2アタック時創界神コア2個で自回復） ===")
{
    const s1 = game("2064-10th-1", "main")
    const gw = putGW(s1, "p1", APOLLON, 3)
    setBurst(s1, "p1", C_10TH)
    assert(!isBurstSetImmune(s1, "p1", C_10TH, "p2"), "e1: 創界神コア3個ではバースト耐性なし")
    gw.cores = 4
    assert(isBurstSetImmune(s1, "p1", C_10TH, "p2"), "e1: 創界神コア4個以上で相手効果からバースト耐性あり")

    // e2（ライフ減少のみ→e2のみ該当）：相手破壊時効果→召喚の順（settleDerived で召喚前に破壊時が解決し、召喚された本体は残る）
    const s2 = game("2064-10th-2", "attack")
    setBurst(s2, "p1", C_10TH)
    const oppSp = putSpirit(s2, "p2", D_ONDESTROY_KILL_SP, 1)
    const p2HandBefore = s2.players.p2.hand.length
    resolveAction(s2, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    drainChoices(s2, true)
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "e2: BP15000以下を破壊")
    assert(s2.players.p2.hand.length === p2HandBefore + 1, "e2: 破壊された相手の破壊時効果が解決する")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === C_10TH), "e2: 破壊時効果解決後にノーコスト召喚され場に残る")

    // e3（相手スピリットの召喚時のみ→e3のみ該当）：破壊時効果→召喚の順
    const s3 = game("2064-10th-3", "main")
    s3.turnPlayer = "p2"
    setBurst(s3, "p1", C_10TH)
    const oppKill3 = putSpirit(s3, "p2", D_ONDESTROY_KILL_SP, 1)
    s3.players.p2.hand.push(D_SUMMON_EFF_SP)
    assert(handleAction(s3, "p2", { type: "summon", handIndex: 0 }) === null, "相手スピリット召喚時発揮")
    // 破壊対象として D_ONDESTROY_KILL_SP を選ぶ（先頭候補）
    drainChoices(s3, true)
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppKill3.instanceId), "e3: 相手スピリットを破壊")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === C_10TH), "e3: 相手スピリット召喚時発揮後バーストで破壊時解決後に召喚")

    // e3 否定（相手のブレイヴの召喚時では発動しない：summonSourceTypes: ["spirit"]）
    const s3b = game("2064-10th-3b", "main")
    s3b.turnPlayer = "p2"
    setBurst(s3b, "p1", C_10TH)
    s3b.players.p2.hand.push(D_SUMMON_EFF_BRAVE)
    assert(handleAction(s3b, "p2", { type: "summon", handIndex: 0 }) === null, "相手ブレイヴ召喚時発揮")
    drainChoices(s3b, true)
    assert(s3b.players.p2.hand.length === 1, "e3否定: ブレイヴの召喚時効果自体は発揮している")
    assert(s3b.players.p1.burst === C_10TH, "e3否定: 相手のブレイヴ召喚時ではバースト発動しない")
    assert(!s3b.players.p1.field.spirits.some((sp) => sp.cardId === C_10TH), "e3否定: 召喚されない")

    const s4 = game("2064-10th-4", "attack")
    s4.interactiveTargets = true
    const gw4 = putGW(s4, "p1", APOLLON, 2)
    const yamato = putSpirit(s4, "p1", C_10TH, 3)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: yamato.instanceId }) === null, "アタック(承諾)")
    drainChoices(s4, true)
    assert(gw4.cores === 0 && !yamato.isRested, "e4(承諾): コア2個消費して回復")

    const s4b = game("2064-10th-4b", "attack")
    s4b.interactiveTargets = true
    const gw4b = putGW(s4b, "p1", APOLLON, 2)
    const yamatoB = putSpirit(s4b, "p1", C_10TH, 3)
    assert(handleAction(s4b, "p1", { type: "attack", instanceId: yamatoB.instanceId }) === null, "アタック(辞退)")
    drainChoices(s4b, false)
    assert(gw4b.cores === 2 && yamatoB.isRested, "e4(辞退): コア消費せず疲労のまま")
}

console.log("=== 9. BS46-CP02（神託 / e1 Sバースト発動後+2・通常バースト不発 / e2 神技4でトラッシュSC→武竜BP+10000 / e3 神域Lv2ソウルドラゴン1回疲労せず） ===")
{
    const s0 = game("2064-cp02-0", "main")
    const yukimura0 = putGW(s0, "p1", C_CP02, 0)
    s0.players.p1.hand.push(BURST_SP)
    assert(handleAction(s0, "p1", { type: "summon", handIndex: 0 }) === null, "バースト持ちスピリット召喚")
    drainChoices(s0)
    assert(yukimura0.cores === 1, `神託(バースト持ち): コア+1（実際=${yukimura0.cores}）`)

    const s1 = game("2064-cp02-1", "attack")
    const yukimura1 = putGW(s1, "p1", C_CP02, 0)
    const ownSp = putSpirit(s1, "p1", VANILLA, 1)
    const oppSrc1 = putSpirit(s1, "p2", VANILLA, 1)
    setBurst(s1, "p1", SBURST_SP)
    resolveAction(s1, "p2", oppSrc1, { type: "destroy", count: 1, filter: { instanceIn: [ownSp.instanceId] } })
    drainChoices(s1, true)
    assert(yukimura1.cores === 3, `e1(Sバースト): 神託+1＋e1+2 で合計3（実際=${yukimura1.cores}）`)

    const s1b = game("2064-cp02-1b", "attack")
    const yukimura1b = putGW(s1b, "p1", C_CP02, 0)
    const oppAtk = putSpirit(s1b, "p2", VANILLA, 1)
    s1b.turnPlayer = "p2"
    setBurst(s1b, "p1", BURST_SP)
    assert(handleAction(s1b, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "通常バースト誘発")
    drainChoices(s1b, true)
    assert(yukimura1b.cores === 1, `e1(通常バースト): 神託+1のみでe1は不発（実際=${yukimura1b.cores}）`)

    const s2 = game("2064-cp02-2", "attack")
    enableSoulCore(s2)
    const yukimura2 = putGW(s2, "p1", C_CP02, 8)
    const sd = putSpirit(s2, "p1", SOUL_DRAGON, 1)
    const bpBefore = effectiveBp(s2, "p1", sd)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sd.instanceId }) === null, "フラッシュ窓を作るためアタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: yukimura2.instanceId, effectId: "BS46-CP02-e2" }) !== null, "e2: SCがトラッシュに無ければ起動不可")
    s2.players.p1.reserve -= 1
    s2.players.p1.trashCores += 1
    s2.players.p1.soulCore = { zone: "trash" }
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: yukimura2.instanceId, effectId: "BS46-CP02-e2" }) === null, "e2: 神技4起動")
    drainChoices(s2)
    assert(yukimura2.cores === 4, `e2: コア4個消費（実際=${yukimura2.cores}）`)
    const scAfter = s2.players.p1.soulCore as { zone: string; instanceId?: string } | null
    assert(scAfter?.zone === "instance" && scAfter.instanceId === sd.instanceId, "e2: SCが武竜スピリットに置かれる")
    assert(effectiveBp(s2, "p1", sd) >= bpBefore + 10000, `e2: BP+10000（前=${bpBefore} 後=${effectiveBp(s2, "p1", sd)}）`)
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: yukimura2.instanceId, effectId: "BS46-CP02-e2" }) !== null, "e2: ターン1回制限")

    const s3 = game("2064-cp02-3", "attack")
    putGW(s3, "p1", C_CP02, 4)
    const sd3 = putSpirit(s3, "p1", SOUL_DRAGON, 1)
    const nonSd = putSpirit(s3, "p1", VANILLA, 1)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sd3.instanceId }) === null, "ソウルドラゴン1回目アタック")
    drainChoices(s3)
    assert(!sd3.isRested, "e3: 1回目アタックは疲労しない")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    drainChoices(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: sd3.instanceId }) === null, "ソウルドラゴン2回目アタック")
    drainChoices(s3)
    assert(sd3.isRested, "e3: 同一ターン2回目アタックは疲労する")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス2")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1パス2")
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフで受ける2")
    drainChoices(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: nonSd.instanceId }) === null, "非ソウルドラゴンアタック")
    drainChoices(s3)
    assert(nonSd.isRested, "e3: 非ソウルドラゴンは通常通り疲労する")
}

console.log("=== 10. BS46-XX02（神託＋コア上限6 / e1 神技3回復+1コア / e2 神域Lv2コスト7以下アルティメット召喚条件無視 / e3 神域Lv2 6色+究極シンボル） ===")
{
    const s0 = game("2064-xx02-0", "main")
    const antark = putGW(s0, "p1", C_XX02, 5)
    s0.players.p1.hand.push(CHOSA_SP, CHOSA_SP)
    assert(handleAction(s0, "p1", { type: "summon", handIndex: 0 }) === null, "調査員1体目召喚")
    drainChoices(s0)
    assert(antark.cores === 6, `神託: 5→6個に増える（実際=${antark.cores}）`)
    assert(handleAction(s0, "p1", { type: "summon", handIndex: 0 }) === null, "調査員2体目召喚")
    drainChoices(s0)
    assert(antark.cores === 6, `coreLimit=6: 6個を超えない（実際=${antark.cores}）`)

    const s1 = game("2064-xx02-1", "attack")
    const antark1 = putGW(s1, "p1", C_XX02, 4)
    const atk1 = putSpirit(s1, "p1", VANILLA, 1)
    const ult4 = putUlt(s1, "p1", ULT_C4, 1, true)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "フラッシュ窓を作るためアタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s1, "p1", { type: "activateAbility", instanceId: antark1.instanceId, effectId: "BS46-XX02-e1" }) === null, "e1: 神技3起動")
    drainChoices(s1)
    assert(antark1.cores === 1, `e1: コア3個消費（実際=${antark1.cores}）`)
    assert(!ult4.isRested, "e1: コスト4アルティメットが回復")
    assert(ult4.cores === 2, `e1: 回復したアルティメットにボイドからコア+1（実際=${ult4.cores}）`)

    const s2 = game("2064-xx02-2", "main")
    const antark2 = putGW(s2, "p1", C_XX02, 3)
    s2.players.p1.hand.push(ULT_C4, D_ULT_C8_GREEN)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "e2: Lv1ではコスト4アルティメットの召喚条件を満たせない")
    antark2.cores = 4
    refreshLevelAsOverrides(s2)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 1 }) !== null, "e2: コスト8アルティメットは召喚条件を無視できない")
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "e2: Lv2なら緑スピリット無しでコスト4アルティメット召喚可能")
    drainChoices(s2)

    const syms = symbolUnitsForInstance(antark2).flat()
    for (const sym of ["red", "purple", "green", "white", "yellow", "blue", "ultimate"] as const) {
        assert(syms.includes(sym), `e3: Lv2シンボルに ${sym} が含まれる（実際=${syms.join(",")}）`)
    }
}

console.log("=== 11. BS46-082（e1 召喚時オリン+1 / e2 合体中アタック時：現在Lvの破壊時効果1つ発揮・上位Lv不可Q20661・相手破壊時不可Q20662・複数選択・場に残る） ===")
{
    // e1 + e2(Lv1): 召喚でオリン+1、Lv1合体アタックでLv1･Lv2の1ドローのみ発揮（Lv2限定・相手破壊時は出ず、合体先は残る）
    const s1 = game("2064-082-1", "main")
    const hera = putGW(s1, "p1", D_HERA, 0)
    const set = putGW(s1, "p1", SET, 0)
    const host1 = putSpirit(s1, "p1", D_JUKI_HOST, 1) // Lv1（コア1）
    s1.players.p1.hand.push(C_082)
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 0, braveTargetInstanceId: host1.instanceId }) === null, "BS46-082 合体召喚")
    drainChoices(s1)
    assert(hera.cores === 1, `e1: オリン創界神+1（実際=${hera.cores}）`)
    assert(set.cores === 0, `e1: 非オリン創界神は増えない（実際=${set.cores}）`)

    s1.phase = "attack"
    const handBefore1 = s1.players.p1.hand.length
    assert(handleAction(s1, "p1", { type: "attack", instanceId: host1.instanceId }) === null, "Lv1合体アタック")
    drainChoices(s1)
    assert(s1.players.p1.hand.length === handBefore1 + 1, `e2(Lv1): Lv1･Lv2の1ドローのみ発揮（増分=${s1.players.p1.hand.length - handBefore1}、Q20661/Q20662）`)
    assert(s1.players.p1.field.spirits.some((sp) => sp.instanceId === host1.instanceId), "e2(Lv1): 発揮しても合体先は場に残る")

    // e2(Lv2・複数選択): Lv2なら Lv1･Lv2 と Lv2 の2択になり、相手破壊時(e2)は候補に入らない
    const s2 = game("2064-082-2", "main")
    s2.interactiveTargets = true
    const host2 = putSpirit(s2, "p1", D_JUKI_HOST, 3) // Lv2（コア3）
    s2.players.p1.hand.push(C_082)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 0, braveTargetInstanceId: host2.instanceId }) === null, "Lv2用合体召喚")
    drainChoices(s2)
    s2.phase = "attack"
    const handBefore2 = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "Lv2合体アタック")
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.options?.length === 2, `e2(Lv2): 破壊時効果が2択になる（実際=${JSON.stringify(s2.pendingChoice?.options)}）`)
    const lv2Opt = s2.pendingChoice!.options!.find((o) => o === "Lv2の効果")
    assert(lv2Opt !== undefined, "e2(Lv2): Lv2の効果が選択肢にある")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: lv2Opt! }) === null, "Lv2の効果を選択")
    drainChoices(s2)
    assert(s2.players.p1.hand.length === handBefore2 + 2, `e2(Lv2): 選んだLv2効果で2ドロー（増分=${s2.players.p1.hand.length - handBefore2}）`)
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === host2.instanceId), "e2(Lv2): 発揮しても合体先は場に残る")
}

console.log("=== 12. BS46-094（e1/e2 オープン・アテナ破棄回収+1 / e3 解決中無効バウンス Q25594〜Q25598） ===")
{
    // e1: シビュラのオープンで回収＋創界神+1
    const s1 = game("2064-094-1", "main")
    const athena1 = putGW(s1, "p1", D_ATHENA, 0)
    s1.players.p1.deck.unshift(C_094, VANILLA, VANILLA)
    s1.players.p1.hand.push(D_SIBYLLA)
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "シビュラ召喚")
    drainChoices(s1, true)
    assert(s1.players.p1.hand.includes(C_094) && athena1.cores === 1, "e1: シビュラオープン回収＋創界神+1")

    // e2: 創界神アテナのオープン後破棄（Q25600）でも回収＋創界神+1
    const s2 = game("2064-094-2", "main")
    s2.interactiveTargets = true
    const athena2 = putGW(s2, "p1", D_ATHENA, 0)
    s2.players.p1.deck.unshift(C_094, VANILLA)
    resolveAction(s2, "p1", athena2, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 2 },
            { type: "revealRest", destPid: "p1", rest: "trash" },
        ],
    })
    assert(s2.pendingChoice !== null, "e2(Q25600): アテナのオープン後破棄で BS46-094 が聞かれる")
    drainChoices(s2, true)
    assert(s2.players.p1.hand.includes(C_094) && athena2.cores === 1, "e2(Q25600): 回収＋創界神+1")

    // e3-a: 自分の「手札に戻らない」を破って戻せる
    const s3a = game("2064-094-3a", "attack")
    const myAtkA = putSpirit(s3a, "p1", VANILLA, 1)
    const oppSelfNoBounce = putSpirit(s3a, "p2", D_NO_BOUNCE_SELF, 1)
    s3a.players.p1.hand.push(C_094)
    assert(handleAction(s3a, "p1", { type: "attack", instanceId: myAtkA.instanceId }) === null, "a: アタック")
    assert(handleAction(s3a, "p2", { type: "pass" }) === null, "a: p2パス")
    assert(handleAction(s3a, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "a: ツンドラクラッシュ使用")
    drainChoices(s3a, true)
    assert(!s3a.players.p2.field.spirits.some((sp) => sp.instanceId === oppSelfNoBounce.instanceId), "e3: 自分の『手札に戻らない』を破って戻せる")
    assert(s3a.players.p2.hand.includes(D_NO_BOUNCE_SELF), "e3: 手札に戻っている")

    // e3-b: 別スピリットAが与えた「戻らない」＆【重装甲：白】も破ってBを戻せる＋対象選択で一度止まっても同じ結果＋解決後Aの効果が元どおり効く（Q25594）
    const s3b = game("2064-094-3b", "attack")
    s3b.interactiveTargets = true
    const myAtkB = putSpirit(s3b, "p1", VANILLA, 1)
    const oppAuraNoBounce = putSpirit(s3b, "p2", D_NO_BOUNCE_AURA, 1) // A1: 全体に「手札に戻らない」付与
    const oppAuraArmor = putSpirit(s3b, "p2", D_ARMOR_AURA, 1) // A2: 全体に【重装甲：白】付与
    const oppVanillaB = putSpirit(s3b, "p2", VANILLA, 1) // B: A1・A2 の両方で守られている
    refreshLevelAsOverrides(s3b)
    s3b.players.p1.hand.push(C_094)
    assert(handleAction(s3b, "p1", { type: "attack", instanceId: myAtkB.instanceId }) === null, "b: アタック")
    assert(handleAction(s3b, "p2", { type: "pass" }) === null, "b: p2パス")
    assert(handleAction(s3b, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "b: ツンドラクラッシュ使用")
    assert(s3b.pendingChoice?.kind === "target", "e3(対話): 対象選択で一度止まる")
    assert(s3b.pendingChoice!.candidates.includes(oppVanillaB.instanceId), "e3(対話): Aが与えた『戻らない』と『重装甲：白』が消えてBが候補に入る")
    assert(handleAction(s3b, "p1", { type: "resolveChoice", instanceId: oppVanillaB.instanceId }) === null, "b: Bを選んで戻す")
    drainChoices(s3b, true)
    assert(!s3b.players.p2.field.spirits.some((sp) => sp.instanceId === oppVanillaB.instanceId), "e3(対話): 選択後にBが手札に戻る")
    assert(s3b.players.p2.field.spirits.some((sp) => sp.instanceId === oppAuraNoBounce.instanceId && sp.negatedDuringAction === undefined), "e3(Q25594): 解決後は無効印が消えている")
    // 解決後に通常の白マジック（無効化なし）で戻そうとすると、A2 の【重装甲：白】と A1 の「戻らない」が元どおり効いて戻らない
    const oppExtra = putSpirit(s3b, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s3b)
    resolveAction(s3b, "p1", myAtkB, { type: "return", to: "hand", count: 1, filter: { instanceIn: [oppExtra.instanceId] } }, undefined, undefined, undefined, undefined, undefined, C_094)
    assert(s3b.players.p2.field.spirits.some((sp) => sp.instanceId === oppExtra.instanceId), "e3(Q25594): 解決後はAの耐性付与が元どおり効く")
    assert(s3b.players.p2.field.spirits.some((sp) => sp.instanceId === oppAuraArmor.instanceId), "e3: A2は場に残っている")

    // e3-c (Q25597): 自身が【重装甲：白】を持つスピリットは効果が無効にならず手札にも戻せない
    const s3c = game("2064-094-3c", "attack")
    const myAtkC = putSpirit(s3c, "p1", VANILLA, 1)
    const oppWhiteArmor = putSpirit(s3c, "p2", D_HEAVY_ARMOR_W, 1)
    s3c.players.p1.hand.push(C_094)
    assert(handleAction(s3c, "p1", { type: "attack", instanceId: myAtkC.instanceId }) === null, "c: アタック")
    assert(handleAction(s3c, "p2", { type: "pass" }) === null, "c: p2パス")
    assert(handleAction(s3c, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "c: ツンドラクラッシュ使用")
    drainChoices(s3c, true)
    assert(s3c.players.p2.field.spirits.some((sp) => sp.instanceId === oppWhiteArmor.instanceId), "e3(Q25597): 自前の【重装甲：白】は戻せない")

    // e3-d (Q25595): 相手の残る効果（手札に戻るとき疲労状態で残る）は使える
    const s3d = game("2064-094-3d", "attack")
    s3d.interactiveTargets = true
    const myAtkD = putSpirit(s3d, "p1", VANILLA, 1)
    const oppStay = putSpirit(s3d, "p2", D_STAY_ON_BOUNCE, 1)
    s3d.players.p1.hand.push(C_094)
    assert(handleAction(s3d, "p1", { type: "attack", instanceId: myAtkD.instanceId }) === null, "d: アタック")
    assert(handleAction(s3d, "p2", { type: "pass" }) === null, "d: p2パス")
    assert(handleAction(s3d, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "d: ツンドラクラッシュ使用")
    assert(s3d.pendingChoice?.pid === "p2", "e3(Q25595): 相手の残る効果の確認が出る")
    drainChoices(s3d, true)
    assert(s3d.players.p2.field.spirits.some((sp) => sp.instanceId === oppStay.instanceId) && oppStay.isRested, "e3(Q25595): 残る効果を使って疲労状態で残る")

    // e3-e (Q25598): 相手創界神コア合計3個ならアテナのコアを置けない／合計4個ならアテナ1個→相手4個ボイド
    const s3e1 = game("2064-094-3e1", "attack")
    const athena3 = putGW(s3e1, "p1", D_ATHENA, 2)
    const oppGwA = putGW(s3e1, "p2", D_ZEUS, 2)
    const oppGwB = putGW(s3e1, "p2", D_HERA, 1) // 合計3個
    const myAtkE1 = putSpirit(s3e1, "p1", VANILLA, 1)
    putSpirit(s3e1, "p2", VANILLA, 1)
    s3e1.players.p1.hand.push(C_094)
    assert(handleAction(s3e1, "p1", { type: "attack", instanceId: myAtkE1.instanceId }) === null, "e1: アタック")
    assert(handleAction(s3e1, "p2", { type: "pass" }) === null, "e1: p2パス")
    assert(handleAction(s3e1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "e1: ツンドラクラッシュ使用")
    drainChoices(s3e1, true)
    assert(athena3.cores === 2 && oppGwA.cores === 2 && oppGwB.cores === 1, "e3(Q25598): 相手創界神合計3個ならアテナのコアを置けない")

    const s3e2 = game("2064-094-3e2", "attack")
    const athena4 = putGW(s3e2, "p1", D_ATHENA, 2)
    const oppGwC = putGW(s3e2, "p2", D_ZEUS, 2)
    const oppGwD = putGW(s3e2, "p2", D_HERA, 2) // 合計4個
    const myAtkE2 = putSpirit(s3e2, "p1", VANILLA, 1)
    putSpirit(s3e2, "p2", VANILLA, 1)
    s3e2.players.p1.hand.push(C_094)
    assert(handleAction(s3e2, "p1", { type: "attack", instanceId: myAtkE2.instanceId }) === null, "e2: アタック")
    assert(handleAction(s3e2, "p2", { type: "pass" }) === null, "e2: p2パス")
    assert(handleAction(s3e2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "e2: ツンドラクラッシュ使用")
    drainChoices(s3e2, true)
    assert(athena4.cores === 1 && oppGwC.cores === 0 && oppGwD.cores === 0, "e3: 相手創界神合計4個ならアテナ1個ボイド→相手4個ボイド")
}

console.log("すべてのチェックに合格しました 🎉（part2064）")
