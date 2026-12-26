// smoke パート2038（BS45-u13 11枚：BS45の最終単位。G45-2・10・11・12・25〜34・36・37）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveCost } from "../../shared/cost"
import { countSymbols, instHasColor } from "../../shared/rules"
import { kourinCheckCard } from "../../shared/rules/kourin"
import { tegamotoUsageOptions } from "../../shared/rules/handUsage"
import type { CardData } from "../../server/src/type"

// 既存カード
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const VANILLA_YELLOW = "BS01-093" // ペンタン（黄1色・コスト1・BP1000）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色）
const GW_BLUE = "BS45-X09" // 創界神セト（青1色）
const GW_MULTI = "BS44-XX02" // 創界神ロロ（6色）
const KOURIN_RED = "BS44-X01" // 太陽神星龍アポロヴルム（界渡・星竜・《煌臨》）
const MAKAI_SHOGUN = "BS01-X02" // 魔界七将デスペラード（紫・スピリット）
const ARTEMIC_SHIELD = "BS44-092" // アルテミックシールド（フラッシュ：アタックステップ終了）

// 対象11枚
const C_003 = "BS45-003" // 吟遊詩竜オルフェスタードラゴン
const C_051 = "BS45-051" // 神世界紀行 土の熾天使ラムディエル
const C_055 = "BS45-055" // エジットの天使モニファーエル
const C_CP02 = "BS45-CP02" // 一番星のレイ
const C_RV005 = "BS45-RV005" // 獣童パンザー
const C_X01 = "BS45-X01" // 龍星の射手リュキオース
const C_X02 = "BS45-X02" // 魔界神デスフェルミオン
const C_X03 = "BS45-X03" // 七大英雄獣 光速神王オデュッセイバー
const C_X06 = "BS45-X06" // 砂海嵐神タイフォーム
const C_X08 = "BS45-X08" // 創界神イシス
const C_XX02 = "BS45-XX02" // 創界神アレックス

// テスト用ダミーカード
const D_SUPER_HEAVY_RED = "ZTEST2038-SH-RED" // 【超重装甲：赤】BP5000
const D_ARMOR_RED = "ZTEST2038-ARMOR-RED" // 【装甲：赤】BP5000
const D_INDESTRUCTIBLE = "ZTEST2038-INDEST" // 破壊されない＋完全耐性 BP15000
const D_BP21000 = "ZTEST2038-BP21000" // BP21000
const D_MAGIC_NEGATE = "ZTEST2038-MNEG" // 相手のマジック無効化ネクサス
const D_KOURIN_COST6 = "ZTEST2038-KOURIN6" // 《煌臨：コスト6以上》
const D_KOURIN_NON_KAIW = "ZTEST2038-KOURIN-PLAIN" // 界渡/化神でない《煌臨》
const D_ULT_UTRIGGER = "ZTEST2038-ULT-UT" // 新生アルティメット（アタック時Uトリガー1）
const D_TENREI_SELFLIFE = "ZTEST2038-TENREI-SL" // 天霊スピリット（起動で自分ライフ-1）
const D_NON_TENREI_SELFLIFE = "ZTEST2038-PLAIN-SL" // 非天霊スピリット（起動で自分ライフ-1）
const D_TEGAMOTO_SYM = "ZTEST2038-TEG-SYM" // 手元にある間シンボルをフィールドのものとして扱う
const D_COST3_CARD = "ZTEST2038-COST3" // コスト3のバニラ
const D_COST4_SPIRIT = "ZTEST2038-COST4" // コスト4のスピリット
const D_NO_DECK_MILL = "ZTEST2038-NOMILL" // デッキ破棄されないネクサス
const D_JUKI_SPIRIT = "ZTEST2038-JUKI" // 呪鬼スピリット
const D_KAIWATARI_BP = "ZTEST2038-KW-BP" // 界渡スピリット（起動でBP6000以下破壊）
const D_PLAIN_BP = "ZTEST2038-PL-BP" // 非界渡スピリット（起動でBP6000以下破壊）

function registerDummies(): void {
    const baseSpirit = (cardId: string, name: string, color: "red" | "purple" | "green" | "white" | "yellow" | "blue", cost: number, bp: number, family: string[], effects: CardData["effects"]): CardData => ({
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
    const dummies: CardData[] = [
        baseSpirit(D_SUPER_HEAVY_RED, "テスト超重装甲赤", "white", 4, 5000, ["武装"], [
            { id: `${D_SUPER_HEAVY_RED}-e1`, kind: "keyword", keyword: "superHeavyArmor", levels: [1], colors: ["red"] },
        ]),
        baseSpirit(D_ARMOR_RED, "テスト装甲赤", "white", 3, 5000, ["武装"], [
            { id: `${D_ARMOR_RED}-e1`, kind: "keyword", keyword: "armor", levels: [1], colors: ["red"] },
        ]),
        baseSpirit(D_INDESTRUCTIBLE, "テスト完全耐性不壊", "white", 6, 15000, ["武装"], [
            { id: `${D_INDESTRUCTIBLE}-e1`, kind: "immunity", levels: [1], from: "opponent", types: ["spirit", "ultimate", "nexus", "magic"] },
            { id: `${D_INDESTRUCTIBLE}-e2`, kind: "constraint", levels: [1], constraint: { type: "indestructible" } },
        ]),
        baseSpirit(D_BP21000, "テスト高BP", "red", 8, 21000, ["星竜"], []),
        {
            cardId: D_MAGIC_NEGATE,
            name: "テストマジック無効",
            type: "nexus",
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
            effects: [
                { id: `${D_MAGIC_NEGATE}-e1`, kind: "magicNegate", levels: [1], side: "opponent" },
            ],
        },
        baseSpirit(D_KOURIN_COST6, "テスト煌臨6", "yellow", 7, 7000, ["天霊"], [
            { id: `${D_KOURIN_COST6}-e1`, kind: "kourin", timing: "flash", turn: "both", condition: { minCost: 6 } },
        ]),
        baseSpirit(D_KOURIN_NON_KAIW, "テスト非界渡煌臨", "red", 5, 6000, ["星竜"], [
            { id: `${D_KOURIN_NON_KAIW}-e1`, kind: "kourin", timing: "flash", turn: "both", condition: { minCost: 3 } },
        ]),
        {
            cardId: D_ULT_UTRIGGER,
            name: "テスト新生Uトリガー",
            type: "ultimate",
            colors: ["red"],
            cost: 6,
            reduction: [],
            family: ["新生"],
            levels: [{ level: 3, cores: 1, bp: 10000 }],
            symbol: ["ultimate"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            summonConditionText: "なし",
            summonCondition: { count: { ownSpirits: {} }, atLeast: 0 },
            effects: [
                {
                    id: `${D_ULT_UTRIGGER}-e1`,
                    kind: "triggered",
                    trigger: "onAttack",
                    levels: [3],
                    optional: false,
                    action: { type: "uTrigger", count: 1, hit: [] },
                },
            ],
        },
        baseSpirit(D_TENREI_SELFLIFE, "テスト天霊自傷", "yellow", 3, 3000, ["天霊"], [
            {
                id: `${D_TENREI_SELFLIFE}-e1`,
                kind: "activated",
                timing: "flash",
                levels: [1],
                action: { type: "removeCores", side: "own", from: ["life"], to: "reserve", target: "spread", count: 1 },
            },
        ]),
        baseSpirit(D_NON_TENREI_SELFLIFE, "テスト非天霊自傷", "yellow", 3, 3000, ["想獣"], [
            {
                id: `${D_NON_TENREI_SELFLIFE}-e1`,
                kind: "activated",
                timing: "flash",
                levels: [1],
                action: { type: "removeCores", side: "own", from: ["life"], to: "reserve", target: "spread", count: 1 },
            },
        ]),
        baseSpirit(D_TEGAMOTO_SYM, "テスト手元シンボル", "green", 2, 2000, ["剣獣"], [
            { id: `${D_TEGAMOTO_SYM}-e1`, kind: "tegamotoSymbolAsField" },
        ]),
        baseSpirit(D_COST3_CARD, "テストコスト3", "blue", 3, 3000, ["獣頭"], []),
        baseSpirit(D_COST4_SPIRIT, "テストコスト4", "blue", 4, 4000, ["獣頭"], []),
        {
            cardId: D_NO_DECK_MILL,
            name: "テストデッキ破棄不可",
            type: "nexus",
            colors: ["blue"],
            cost: 3,
            reduction: [],
            family: [],
            levels: [{ level: 1, cores: 0, bp: 0 }],
            symbol: ["blue"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [
                { id: `${D_NO_DECK_MILL}-e1`, kind: "globalConstraint", levels: [1], constraint: { type: "noDeckMill", by: "opponent" } },
            ],
        },
        baseSpirit(D_JUKI_SPIRIT, "テスト呪鬼", "purple", 3, 3000, ["呪鬼"], []),
        baseSpirit(D_KAIWATARI_BP, "テスト界渡BP破壊", "red", 4, 4000, ["界渡"], [
            {
                id: `${D_KAIWATARI_BP}-e1`,
                kind: "activated",
                timing: "flash",
                levels: [1],
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 6000 } },
            },
        ]),
        baseSpirit(D_PLAIN_BP, "テスト非界渡BP破壊", "red", 4, 4000, ["星竜"], [
            {
                id: `${D_PLAIN_BP}-e1`,
                kind: "activated",
                timing: "flash",
                levels: [1],
                action: { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 6000 } },
            },
        ]),
    ]
    for (const d of dummies) CARD_DB[d.cardId] = d
}

function unregisterDummies(): void {
    for (const id of [
        D_SUPER_HEAVY_RED, D_ARMOR_RED, D_INDESTRUCTIBLE, D_BP21000, D_MAGIC_NEGATE,
        D_KOURIN_COST6, D_KOURIN_NON_KAIW, D_ULT_UTRIGGER, D_TENREI_SELFLIFE,
        D_NON_TENREI_SELFLIFE, D_TEGAMOTO_SYM, D_COST3_CARD, D_COST4_SPIRIT,
        D_NO_DECK_MILL, D_JUKI_SPIRIT, D_KAIWATARI_BP, D_PLAIN_BP,
    ]) {
        delete CARD_DB[id]
    }
}

function setup(interactive = false): GameState {
    const state = createGame("t2038", { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    state.turnPlayer = "p1"
    state.phase = "main"
    state.interactiveTargets = interactive
    enableSoulCore(state)
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.reserve = 20
    state.players.p2.reserve = 20
    state.players.p1.life = 5
    state.players.p2.life = 5
    state.players.p1.deck = Array(20).fill(VANILLA_RED)
    state.players.p2.deck = Array(20).fill(VANILLA_RED)
    return state
}

function putSpirit(state: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, cores)
    if (getCard(cardId).type === "ultimate") state.players[pid].field.ultimates.push(inst)
    else state.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function putNexus(state: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, cores)
    const c = getCard(cardId)
    if (c.type === "nexus" && c.nexusKind === "grandwalker") state.players[pid].field.grandwalkers.push(inst)
    else state.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

function answerChoice(state: GameState, pid: PlayerId, predicate: (opt: string) => boolean): void {
    const pc = state.pendingChoice
    assert(pc !== null, "選択待ちが立っていること")
    if (pc!.kind === "option" && pc!.options) {
        const hit = pc!.options.find(predicate)
        assert(hit !== undefined, `選択肢が見つからない: ${pc!.options.join(" / ")}`)
        const r = handleAction(state, pid, { type: "resolveChoice", option: hit! })
        assert(r.ok, `resolveChoice(option) 失敗: ${r.ok ? "" : r.error}`)
    } else if (pc!.kind === "target") {
        const id = pc!.candidates[0]
        assert(id !== undefined, "対象候補が空")
        const r = handleAction(state, pid, { type: "resolveChoice", instanceId: id! })
        assert(r.ok, `resolveChoice(target) 失敗: ${r.ok ? "" : r.error}`)
    } else {
        throw new Error(`想定外の pendingChoice.kind: ${pc!.kind}`)
    }
}

export function run(): void {
    registerDummies()
    try {
        runBody()
    } finally {
        unregisterDummies()
    }
}

function runBody(): void {

    // =========================================================================
    // 1. BS45-003 吟遊詩竜オルフェスタードラゴン（G45-2 ignoreAllArmor + e1 + e2）
    // =========================================================================
    {
        // e1: 召喚時 BP7000以下2体破壊＋トラッシュ界渡/化神1枚回収
        const state = setup()
        putSpirit(state, "p2", VANILLA_RED, 1) // BP1000
        putSpirit(state, "p2", D_COST3_CARD, 1) // BP3000
        putSpirit(state, "p2", D_BP21000, 1) // BP21000（対象外）
        state.players.p1.trashCards.push(C_X01) // 界渡
        state.players.p1.hand.push(C_003)
        const r = handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(r.ok, `BS45-003 召喚失敗: ${r.ok ? "" : r.error}`)
        assert(state.players.p2.field.spirits.length === 1 && state.players.p2.field.spirits[0]!.cardId === D_BP21000, "BS45-003 e1: BP7000以下2体破壊、BP21000残存")
        assert(state.players.p1.hand.includes(C_X01), "BS45-003 e1: トラッシュの界渡を手札回収")
    }
    {
        // e2: 界渡スピリットが《煌臨》したとき1コスト支払って煌臨元から召喚できる
        const state = setup(true)
        state.phase = "attack"
        state.isFlashTiming = true
        state.priorityPlayer = "p1"
        const base = putSpirit(state, "p1", C_003, 2)
        state.players.p1.hand.push(KOURIN_RED) // 界渡・星竜・《煌臨：星竜＆コスト3以上》
        const r = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
        assert(r.ok, `BS45-003 e2 煌臨失敗: ${r.ok ? "" : r.error}`)
        assert(state.pendingChoice !== null, "BS45-003 e2: 煌臨元召喚の確認が出る")
        answerChoice(state, "p1", (o) => o.includes("召喚"))
        assert(state.players.p1.field.spirits.some((s) => s.cardId === C_003), "BS45-003 e2: 煌臨元から再召喚された")
    }
    {
        // e3/e4 (G45-2 ignoreAllArmor): Lv2自分アタックステップ中、界渡スピリット・創界神のBP破壊が【超重装甲：赤】【装甲：赤】を貫通
        const state = setup()
        state.phase = "attack"
        state.isFlashTiming = true
        state.priorityPlayer = "p1"
        const orph = putSpirit(state, "p1", C_003, 2) // Lv2
        const kw = putSpirit(state, "p1", D_KAIWATARI_BP, 1) // 界渡
        const pl = putSpirit(state, "p1", D_PLAIN_BP, 1) // 非界渡
        const gw = putNexus(state, "p1", GW_RED, 5) // 創界神アポローン
        const sh1 = putSpirit(state, "p2", D_SUPER_HEAVY_RED, 1) // 超重装甲：赤
        const ar1 = putSpirit(state, "p2", D_ARMOR_RED, 1) // 装甲：赤

        // 界渡スピリットからのBP破壊は【超重装甲：赤】を貫通する
        const r1 = handleAction(state, "p1", { type: "activateAbility", instanceId: kw.instanceId, effectId: `${D_KAIWATARI_BP}-e1`, targetInstanceId: sh1.instanceId })
        assert(r1.ok, `BS45-003 e4 起動失敗: ${r1.ok ? "" : r1.error}`)
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === sh1.instanceId), "BS45-003 e4: 界渡スピリットのBP破壊が超重装甲を貫通")

        // 非界渡スピリットからのBP破壊は【装甲：赤】に防がれる（非対象）
        const r2 = handleAction(state, "p1", { type: "activateAbility", instanceId: pl.instanceId, effectId: `${D_PLAIN_BP}-e1`, targetInstanceId: ar1.instanceId })
        assert(r2.ok, `非界渡起動失敗: ${r2.ok ? "" : r2.error}`)
        assert(state.players.p2.field.spirits.some((s) => s.instanceId === ar1.instanceId), "BS45-003 e4: 非界渡スピリットは装甲を貫通しない")

        // 創界神からのBP破壊（ignoreAllArmor e3）も【装甲：赤】を貫通する
        resolveAction(state, "p1", { type: "destroy", count: 1, filter: { kinds: ["spirit"], maxBp: 6000 } }, gw, "創界神BP破壊", ["red"], "nexus")
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === ar1.instanceId), "BS45-003 e3: 創界神のBP破壊が装甲を貫通")

        // 非発動: オルフェスターがLv1に下がると【超重装甲：赤】を貫通しない
        orph.cores = 1
        refreshLevelAsOverrides(state)
        const sh2 = putSpirit(state, "p2", D_SUPER_HEAVY_RED, 1)
        handleAction(state, "p1", { type: "activateAbility", instanceId: kw.instanceId, effectId: `${D_KAIWATARI_BP}-e1`, targetInstanceId: sh2.instanceId })
        assert(state.players.p2.field.spirits.some((s) => s.instanceId === sh2.instanceId), "BS45-003 Lv1では超重装甲を貫通しない")
    }

    // =========================================================================
    // 2. BS45-051 神世界紀行 土の熾天使ラムディエル（G45-10 + G45-11 + e4）
    // =========================================================================
    {
        // e1+e2(protectMagicUse)+e3(bpMinus→BP0デッキ下→ライフ1コアをトラッシュに置いて召喚)
        const state = setup(true)
        state.phase = "attack"
        state.isFlashTiming = true
        state.priorityPlayer = "p1"
        state.battle = { attackerInstanceId: putSpirit(state, "p1", VANILLA_RED, 1).instanceId, blockerInstanceId: null }
        putNexus(state, "p2", D_MAGIC_NEGATE, 1) // 相手がマジック無効を出している
        const oppSp = putSpirit(state, "p2", D_COST3_CARD, 1) // BP3000
        state.players.p1.hand.push(C_051)
        const lifeBefore = state.players.p1.life
        const r = handleAction(state, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: oppSp.instanceId })
        assert(r.ok, `BS45-051 フラッシュ使用失敗: ${r.ok ? "" : r.error}`)
        // Q7371: magicNegate を無視して解決し、oppSpがBP0でデッキ下へ＆召喚確認が出る
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppSp.instanceId), "BS45-051 e2/e3: マジック無効を無視してBP0デッキ下")
        assert(state.players.p2.deck[state.players.p2.deck.length - 1] === D_COST3_CARD, "BS45-051 e3: 対象はデッキの下へ")
        assert(state.pendingChoice !== null, "BS45-051 e3 (G45-11): ライフ1コアで召喚する確認が出る")
        answerChoice(state, "p1", (o) => o.includes("召喚"))
        assert(state.players.p1.life === lifeBefore - 1, "BS45-051 e3: ライフ-1")
        assert(state.players.p1.field.spirits.some((s) => s.cardId === C_051), "BS45-051 e3: トラッシュに置かず召喚された")
        assert(!state.players.p1.trashCards.includes(C_051), "BS45-051 e3: トラッシュに行っていない")

        // e4: Lv2お互いのアタックステップでコスト6として煌臨対象になれる
        const ram = state.players.p1.field.spirits.find((s) => s.cardId === C_051)!
        ram.cores = 1
        refreshLevelAsOverrides(state)
        assert(typeof kourinCheckCard(state, "p1", D_KOURIN_COST6, { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "asPrinted" }, ram.instanceId) === "string", "BS45-051 e4: Lv1ではコスト6扱いでない")
        ram.cores = 2
        refreshLevelAsOverrides(state)
        assert(typeof kourinCheckCard(state, "p1", D_KOURIN_COST6, { from: "hand", soul: "asPrinted", condition: "asPrinted", timing: "asPrinted" }, ram.instanceId) !== "string", "BS45-051 e4: Lv2アタックステップでコスト6として煌臨可")
    }
    {
        // G45-10 Q7373 (revealed) & Q7374 (kourinOrigin)
        const state = setup()
        // Q7373: 相手が自分のデッキをオープンし、残りをデッキ下に戻すときラムディエルはトラッシュへ
        state.players.p1.deck.unshift(C_051, VANILLA_RED)
        resolveAction(state, "p2", {
            type: "sequence",
            actions: [
                { type: "revealOpen", count: 2, side: "opponent" },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "spirit" } },
                { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
            ],
        }, null, "相手オープン", ["blue"], "magic")
        assert(!state.players.p2.hand.includes(C_051), "BS45-051 Q7373: 相手はオープンしたラムディエルを選べない")
        assert(state.players.p1.trashCards.includes(C_051), "BS45-051 Q7373: 相手によるrevealRestでトラッシュへ置かれる")

        // Q7374: 相手の効果で煌臨スピリットが手札に戻るとき、煌臨元のラムディエルは手札でなくトラッシュへ
        const host = putSpirit(state, "p1", KOURIN_RED, 2)
        host.kourinOrigins = [C_051]
        state.players.p1.trashCards = []
        resolveAction(state, "p2", { type: "return", to: "hand", count: 1 }, null, "相手バウンス", ["white"], "magic")
        assert(state.players.p1.hand.includes(KOURIN_RED), "ホストは手札へ戻る")
        assert(!state.players.p1.hand.includes(C_051) && state.players.p1.trashCards.includes(C_051), "BS45-051 Q7374: 煌臨元ラムディエルはトラッシュへ")
    }

    // =========================================================================
    // 3. BS45-055 エジットの天使モニファーエル（G45-12 burst.allowFromHand）
    // =========================================================================
    {
        const state = setup(true)
        state.players.p1.hand.push(C_055, C_055)
        // トラッシュに黄1色が無い → 手札から発動できない
        resolveAction(state, "p2", { type: "lifeCrush", count: 1, dest: "reserve" }, null, "ライフ減少", ["red"], "spirit")
        assert(state.pendingChoice === null, "BS45-055: トラッシュに黄1色無ければ手札バースト確認が出ない")

        // トラッシュに黄1色あり → 手札から発動できる
        state.players.p1.trashCards.push(VANILLA_YELLOW)
        const lifeBefore = state.players.p1.life
        resolveAction(state, "p2", { type: "lifeCrush", count: 1, dest: "reserve" }, null, "ライフ減少", ["red"], "spirit")
        assert(state.pendingChoice !== null, "BS45-055: トラッシュに黄1色あれば手札バースト確認が出る")
        answerChoice(state, "p1", (o) => o.includes("モニファーエル"))
        // 最後の setBurstFromHand（ask:true）は断る
        if (state.pendingChoice !== null) answerChoice(state, "p1", (o) => o.includes("セットしない") || o.includes("いいえ"))
        assert(state.players.p1.life === lifeBefore, "BS45-055: -1のあとボイドから+1で元に戻る")
        assert(state.players.p1.field.spirits.some((s) => s.cardId === C_055), "BS45-055: バーストから召喚された")

        // 同ターン2枚目の手札モニファーエルは oncePerTurnByName で発動できない
        resolveAction(state, "p2", { type: "lifeCrush", count: 1, dest: "reserve" }, null, "ライフ減少2", ["red"], "spirit")
        assert(state.pendingChoice === null, "BS45-055: 同ターン2枚目は手札から発動できない（oncePerTurnByName）")
    }

    // =========================================================================
    // 4. BS45-CP02 一番星のレイ（G45-25 grantEntry all:true + e2）
    // =========================================================================
    {
        const state = setup()
        const rei = putNexus(state, "p1", C_CP02, 3) // Lv2
        const ult1 = putSpirit(state, "p1", D_ULT_UTRIGGER, 1)
        const ult2 = putSpirit(state, "p1", D_ULT_UTRIGGER, 1)
        // e2: スタートステップでデッキ上3枚オープン→アルティメット1枚手札、残りトラッシュ
        state.players.p1.deck.unshift(D_ULT_UTRIGGER, VANILLA_RED, VANILLA_RED)
        runTurnStart(state, "p1")
        assert(state.players.p1.hand.includes(D_ULT_UTRIGGER), "BS45-CP02 e2: アルティメットを手札へ")
        assert(state.players.p1.trashCards.length >= 2, "BS45-CP02 e2: 残り2枚はトラッシュへ")

        // e1: 自分のアタックステップ開始時にコア3個ボイド→全アルティメットにUトリガーヒット時ターン1回ライフ1削り付与
        state.phase = "main"
        const r = handleAction(state, "p1", { type: "nextPhase" }) // main -> attack
        assert(r.ok, `BS45-CP02 attack移行失敗: ${r.ok ? "" : r.error}`)
        assert(rei.cores === 0, "BS45-CP02 e1: コア3個をボイドへ")

        // ult1 の1回目のアタック（p2デッキトップはコスト1 → Uトリガーヒット！）
        state.players.p2.deck.unshift(VANILLA_RED, VANILLA_RED, VANILLA_RED)
        const p2Life0 = state.players.p2.life
        const a1 = handleAction(state, "p1", { type: "attack", instanceId: ult1.instanceId })
        assert(a1.ok, `ult1 アタック1失敗: ${a1.ok ? "" : a1.error}`)
        assert(state.players.p2.life === p2Life0 - 1, "BS45-CP02 e1: ult1 1回目Uトリガーヒットで相手ライフ-1")

        // バトルを終わらせて ult1 を回復し、同ターン2回目のUトリガーヒット → ターン1回なので削れない
        state.battle = null
        state.isFlashTiming = false
        ult1.isRested = false
        const a2 = handleAction(state, "p1", { type: "attack", instanceId: ult1.instanceId })
        assert(a2.ok, `ult1 アタック2失敗: ${a2.ok ? "" : a2.error}`)
        assert(state.players.p2.life === p2Life0 - 1, "BS45-CP02 e1: 同個体2回目のUトリガーヒットでは削れない")

        // ult2 の1回目のUトリガーヒット → 別個体なので削れる！
        state.battle = null
        state.isFlashTiming = false
        const a3 = handleAction(state, "p1", { type: "attack", instanceId: ult2.instanceId })
        assert(a3.ok, `ult2 アタック失敗: ${a3.ok ? "" : a3.error}`)
        assert(state.players.p2.life === p2Life0 - 2, "BS45-CP02 e1: 2体目のアルティメットでは1回削れる")
    }

    // =========================================================================
    // 5. BS45-RV005 獣童パンザー（e1 2モード + e2 スピリットソウル：青）
    // =========================================================================
    {
        // Mode 2: 1コスト支払って青1色創界神を手札に加える
        const state = setup(true)
        state.players.p1.deck.unshift(D_ULT_UTRIGGER, GW_BLUE, VANILLA_RED, VANILLA_RED)
        state.players.p1.hand.push(C_RV005)
        const r = handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(r.ok, `BS45-RV005 召喚失敗: ${r.ok ? "" : r.error}`)
        // 任意確認 → 発揮する → モード選択 → 1コスト支払って青1色創界神 → pay確認
        answerChoice(state, "p1", (o) => o.includes("発揮") || o.includes("はい"))
        answerChoice(state, "p1", (o) => o.includes("創界神"))
        if (state.pendingChoice !== null) answerChoice(state, "p1", (o) => o.includes("支払う") || o.includes("はい"))
        assert(state.players.p1.hand.includes(GW_BLUE), "BS45-RV005 e1: 1コスト支払って青1色創界神を手札へ")
        assert(!state.players.p1.hand.includes(D_ULT_UTRIGGER), "BS45-RV005 e1: アルティメットは手札に加えずデッキ下へ")

        // e2: 【スピリットソウル：青】アルティメット召喚時のみ青シンボル+1
        const costUltWith = effectiveCost(state, "p1", getCard(C_X06)) // 青2軽減あり（パンザーで青2軽減）
        state.players.p1.field.spirits = []
        refreshLevelAsOverrides(state)
        const costUltWithout = effectiveCost(state, "p1", getCard(C_X06))
        assert(costUltWith === costUltWithout - 2, `BS45-RV005 e2: スピリットソウル青で青2軽減 (${costUltWith} vs ${costUltWithout})`)
    }

    // =========================================================================
    // 6. BS45-X01 龍星の射手リュキオース（G45-26/27 pierce:"all" + fireEffect.effectId）
    // =========================================================================
    {
        const state = setup()
        const gwRed = putNexus(state, "p1", GW_RED, 0)
        const gwMulti = putNexus(state, "p1", GW_MULTI, 0) // 6色なので対象外
        const indest = putSpirit(state, "p2", D_INDESTRUCTIBLE, 1) // 完全耐性＋破壊されない BP15000
        const big = putSpirit(state, "p2", D_BP21000, 1) // BP21000（対象外）
        state.players.p1.hand.push(C_X01, C_X01)
        const r = handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(r.ok, `BS45-X01 召喚失敗: ${r.ok ? "" : r.error}`)
        assert(gwRed.cores === 3 && gwMulti.cores === 0, "BS45-X01 e1: 赤1色創界神のみ+3コア")
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === indest.instanceId), "BS45-X01 e2: 完全耐性・破壊されないを貫通破壊")
        assert(state.players.p2.field.spirits.some((s) => s.instanceId === big.instanceId), "BS45-X01 e2: BP21000は破壊されない")

        // e1 oncePerGameByName: 2体目召喚では赤創界神にコアが乗らない
        const r2 = handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(r2.ok, `BS45-X01 2体目召喚失敗: ${r2.ok ? "" : r2.error}`)
        assert(gwRed.cores === 3, "BS45-X01 e1: ゲームに1回同名のため2体目では増えない")

        // e3: Lv3アタック時に【龍射撃】(BS45-X01-e2)だけを発揮する
        const x01 = state.players.p1.field.spirits[0]!
        x01.cores = 4 // Lv3
        refreshLevelAsOverrides(state)
        const indest2 = putSpirit(state, "p2", D_INDESTRUCTIBLE, 1)
        state.phase = "attack"
        const a = handleAction(state, "p1", { type: "attack", instanceId: x01.instanceId })
        assert(a.ok, `BS45-X01 アタック失敗: ${a.ok ? "" : a.error}`)
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === indest2.instanceId), "BS45-X01 e3: Lv3アタック時に【龍射撃】を再発揮して貫通破壊")
    }

    // =========================================================================
    // 7. BS45-X02 魔界神デスフェルミオン（G45-28 + G45-29 + G45-30）
    // =========================================================================
    {
        const state = setup()
        putSpirit(state, "p1", MAKAI_SHOGUN, 1) // 魔界七将（元シンボル1）
        // G45-28: デスフェルミオン召喚時は魔界七将に紫+1 → 軽減2でコスト 9-2=7
        const costX02 = effectiveCost(state, "p1", getCard(C_X02))
        assert(costX02 === 7, `BS45-X02 e1: 魔界七将が紫2軽減になる (got ${costX02})`)
        // 他カード召喚時は増えない（元の紫1軽減）
        const costOther = effectiveCost(state, "p1", getCard(MAKAI_SHOGUN))
        assert(costOther === getCard(MAKAI_SHOGUN).cost - 1, "BS45-X02 e1: 他カードの召喚時は増えない")

        // e2+e3: 召喚時・アタック時に自身無色化＋相手1体のLvコスト+3（同ターン累積+6）
        const oppTarget = putSpirit(state, "p2", D_COST4_SPIRIT, 4) // Lv1維持1コア → +3で4コア必要、+6で7コア必要→消滅
        state.players.p1.hand.push(C_X02)
        const r = handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(r.ok, `BS45-X02 召喚失敗: ${r.ok ? "" : r.error}`)
        const x02 = state.players.p1.field.spirits.find((s) => s.cardId === C_X02)!
        assert(x02.colorless === true && !instHasColor(x02, "purple"), "BS45-X02 e2: 自身が無色化")
        assert(oppTarget.levelCostOpponentMinBonusContinuous === 3, "BS45-X02 e2: Lvコスト+3")

        // アタック時にもう一度+3 → 累積+6で4コアの相手スピリットが消滅！
        x02.cores = 3 // Lv2
        const oppGw = putNexus(state, "p2", GW_RED, 2) // 相手創界神（e4でコアをボイドへ）
        refreshLevelAsOverrides(state)
        state.phase = "attack"
        const juki = putSpirit(state, "p1", D_JUKI_SPIRIT, 1)
        const a1 = handleAction(state, "p1", { type: "attack", instanceId: x02.instanceId })
        assert(a1.ok, `BS45-X02 アタック失敗: ${a1.ok ? "" : a1.error}`)
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppTarget.instanceId), "BS45-X02 e3: Lvコスト+3累積+6で維持コア不足消滅")

        // e4 (G45-30): 呪鬼スピリットのアタック時に相手の創界神ネクサスのコア1個をボイドに置ける
        state.battle = null
        state.isFlashTiming = false
        const coresBefore = oppGw.cores
        const a2 = handleAction(state, "p1", { type: "attack", instanceId: juki.instanceId })
        assert(a2.ok, `呪鬼アタック失敗: ${a2.ok ? "" : a2.error}`)
        assert(oppGw.cores === coresBefore - 1, "BS45-X02 e4: 相手の創界神のコア1個をボイドへ")
    }

    // =========================================================================
    // 8. BS45-X03 七大英雄獣 光速神王オデュッセイバー（G45-31 + G45-32 + G45-33）
    // =========================================================================
    {
        const state = setup()
        // e1: 手札自身耐性（相手のハンデスで破棄されない）
        state.players.p1.hand.push(C_X03)
        resolveAction(state, "p2", { type: "discard", from: "hand", side: "opponent", count: 1 }, null, "相手ハンデス", ["purple"], "magic")
        assert(state.players.p1.hand.includes(C_X03), "BS45-X03 e1: 手札の自身は相手効果で破棄されない")

        // e2+e3: アタック時 相手2体を手元に置く＋【界放：1】で次の自分スタートステップまで相手手元使用不可＋相手手元2枚につき緑シンボル+1
        const x03 = putSpirit(state, "p1", C_X03, 3) // Lv2
        const gwGreen = putNexus(state, "p1", GW_MULTI, 2) // 緑含む創界神
        putSpirit(state, "p2", D_TEGAMOTO_SYM, 1)
        putSpirit(state, "p2", VANILLA_RED, 1)
        state.players.p2.tegamoto.push(ARTEMIC_SHIELD, VANILLA_YELLOW) // 元から2枚 → +2枚で計4枚
        state.phase = "attack"
        const a = handleAction(state, "p1", { type: "attack", instanceId: x03.instanceId })
        assert(a.ok, `BS45-X03 アタック失敗: ${a.ok ? "" : a.error}`)
        assert(state.players.p2.field.spirits.length === 0, "BS45-X03 e2 (G45-31): 相手2体が手元に置かれた")
        assert(state.players.p2.tegamoto.length === 4, "BS45-X03 e2: 相手の手元が4枚になった")
        assert(gwGreen.cores === 1 && x03.cores === 4, "BS45-X03 e2: 【界放：1】でコア移動")
        // e3 (G45-33): 相手手元4枚 → 4/2 = +2緑シンボル → 元1+2=3シンボル
        assert(countSymbols(state.players.p1, ["green"]) >= 3, "BS45-X03 e3: 相手手元4枚で緑シンボル+2")
        // G45-32: 相手は手元のカードを使えず、手元シンボルも発揮されない
        const tegOpts = tegamotoUsageOptions(state, "p2", 0)
        assert(tegOpts.every((o) => !o.usable), "BS45-X03 e2 (G45-32): 相手の手元マジックは使用不可")
        assert(countSymbols(state.players.p2, ["green"]) === 0, "BS45-X03 e2 (G45-32): 手元シンボルも無効")
        const badCast = handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash", fromTegamoto: true })
        assert(!badCast.ok, "BS45-X03 e2 (G45-32): サーバー側も手元マジック使用を拒否")

        // 次の自分のスタートステップで解除される
        state.battle = null
        state.isFlashTiming = false
        runTurnStart(state, "p1")
        assert(countSymbols(state.players.p2, ["green"]) === 1, "BS45-X03 e2: 次の自分スタートステップで手元禁止が解除")
    }

    // =========================================================================
    // 9. BS45-X06 砂海嵐神タイフォーム（G45-34 + Q19496 Lv3降格・場離れ）
    // =========================================================================
    {
        const state = setup()
        putNexus(state, "p2", D_NO_DECK_MILL, 1) // デッキ破棄不可（G45-34は破棄でないため貫通する）
        const gwBlue = putNexus(state, "p1", GW_BLUE, 4)
        const x06 = putSpirit(state, "p1", C_X06, 3) // Lv4
        const c3 = putSpirit(state, "p2", D_COST3_CARD, 1) // コスト3（破壊対象）
        const c4 = putSpirit(state, "p2", D_COST4_SPIRIT, 1) // コスト4（対象外）
        state.players.p2.deck.unshift(D_COST3_CARD, VANILLA_RED, VANILLA_RED) // コスト3含む → 回復
        state.phase = "attack"
        const a = handleAction(state, "p1", { type: "attack", instanceId: x06.instanceId })
        assert(a.ok, `BS45-X06 アタック失敗: ${a.ok ? "" : a.error}`)
        assert(state.players.p2.trashCards.includes(D_COST3_CARD), "BS45-X06 e1 (G45-34): デッキ破棄不可を貫通して3枚トラッシュ置き")
        assert(!x06.isRested, "BS45-X06 e1: コスト3が置かれたので回復")
        assert(!state.players.p2.field.spirits.some((s) => s.instanceId === c3.instanceId), "BS45-X06 e2: コスト3スピリット破壊")
        assert(state.players.p2.field.spirits.some((s) => s.instanceId === c4.instanceId), "BS45-X06 e2: コスト4スピリットは対象外")
        assert(gwBlue.cores === 2 && x06.cores === 5, "BS45-X06 e2: 【界放：2】でコア2個移動")

        // 相手が効果でアタックステップを終了しようとしても終了できない
        state.players.p2.hand.push(ARTEMIC_SHIELD, ARTEMIC_SHIELD)
        state.priorityPlayer = "p2"
        const m1 = handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(m1.ok, `アルテミックシールド1失敗: ${m1.ok ? "" : m1.error}`)
        assert(state.phase === "attack" && !state.attackStepEndPending, "BS45-X06 e2: Lv4のタイフォームが場にいる間はアタックステップ終了できない")

        // Q19496: タイフォームがLv3に下がったら相手は効果でアタックステップを終了できる
        x06.cores = 1 // Lv3
        refreshLevelAsOverrides(state)
        state.priorityPlayer = "p2"
        const m2 = handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(m2.ok, `アルテミックシールド2失敗: ${m2.ok ? "" : m2.error}`)
        assert(state.attackStepEndPending === true || state.phase !== "attack", "BS45-X06 Q19496: Lv3に下がった後はアタックステップ終了できる")
    }
    {
        // Q19496 その2: タイフォームが場を離れた後も相手は効果でアタックステップを終了できる
        const state = setup()
        putNexus(state, "p1", GW_BLUE, 4)
        const x06 = putSpirit(state, "p1", C_X06, 3) // Lv4
        state.players.p2.deck.unshift(VANILLA_RED, VANILLA_RED, VANILLA_RED) // コスト3/6なし → 疲労のまま
        state.phase = "attack"
        handleAction(state, "p1", { type: "attack", instanceId: x06.instanceId })
        assert(x06.isRested, "BS45-X06 e1: コスト3/6が無ければ回復しない")
        // タイフォームを場から離す
        state.players.p1.field.ultimates = []
        refreshLevelAsOverrides(state)
        state.players.p2.hand.push(ARTEMIC_SHIELD)
        state.priorityPlayer = "p2"
        const m = handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
        assert(m.ok, `アルテミックシールド(場離れ後)失敗: ${m.ok ? "" : m.error}`)
        assert(state.attackStepEndPending === true || state.phase !== "attack", "BS45-X06 Q19496: 場を離れた後はアタックステップ終了できる")
    }

    // =========================================================================
    // 10. BS45-X08 創界神イシス（G45-36 lifeLossSourceFilter + oncePerTurnPerSubject + uniqueByName）
    // =========================================================================
    {
        const state = setup()
        const isis1 = putNexus(state, "p1", C_X08, 5) // Lv2
        putNexus(state, "p1", C_X08, 5) // 2枚目（uniqueByName で重複しない）
        // e1: 黄/究極シンボルとして扱う
        assert(countSymbols(state.players.p1, ["yellow"]) >= 2, "BS45-X08 e1: 黄シンボルとして扱う")
        assert(countSymbols(state.players.p1, ["ultimate"]) >= 2, "BS45-X08 e1: 究極シンボルとして扱う")

        // e3 (G45-36): 天霊スピリットの効果で自分ライフ減少 → 相手ライフ1削り（重複なし、同個体2回目は不発、2体目は発火、非天霊は不発）
        state.phase = "attack"
        state.isFlashTiming = true
        state.priorityPlayer = "p1"
        const tenrei1 = putSpirit(state, "p1", D_TENREI_SELFLIFE, 1)
        const tenrei2 = putSpirit(state, "p1", D_TENREI_SELFLIFE, 1)
        const plain = putSpirit(state, "p1", D_NON_TENREI_SELFLIFE, 1)
        const p2Life0 = state.players.p2.life

        handleAction(state, "p1", { type: "activateAbility", instanceId: tenrei1.instanceId, effectId: `${D_TENREI_SELFLIFE}-e1` })
        assert(state.players.p2.life === p2Life0 - 1, "BS45-X08 e3: 天霊1体目の自傷で相手ライフ-1（uniqueByNameで重複しない）")

        state.priorityPlayer = "p1"
        handleAction(state, "p1", { type: "activateAbility", instanceId: tenrei1.instanceId, effectId: `${D_TENREI_SELFLIFE}-e1` })
        assert(state.players.p2.life === p2Life0 - 1, "BS45-X08 e3: 同じ天霊の2回目は oncePerTurnPerSubject で不発")

        state.priorityPlayer = "p1"
        handleAction(state, "p1", { type: "activateAbility", instanceId: tenrei2.instanceId, effectId: `${D_TENREI_SELFLIFE}-e1` })
        assert(state.players.p2.life === p2Life0 - 2, "BS45-X08 e3: 2体目の天霊は発火して相手ライフ-1")

        state.priorityPlayer = "p1"
        handleAction(state, "p1", { type: "activateAbility", instanceId: plain.instanceId, effectId: `${D_NON_TENREI_SELFLIFE}-e1` })
        assert(state.players.p2.life === p2Life0 - 2, "BS45-X08 e3: 非天霊スピリットの自傷では不発")

        // e2: 【神技：3】フラッシュでボイドからライフ+1（ターン1回）
        const p1LifeBefore = state.players.p1.life
        state.priorityPlayer = "p1"
        const sk = handleAction(state, "p1", { type: "activateAbility", instanceId: isis1.instanceId, effectId: "BS45-X08-e2" })
        assert(sk.ok, `BS45-X08 e2 神技失敗: ${sk.ok ? "" : sk.error}`)
        assert(state.players.p1.life === p1LifeBefore + 1 && isis1.cores === 2, "BS45-X08 e2: コア3個ボイドでライフ+1")
    }

    // =========================================================================
    // 11. BS45-XX02 創界神アレックス（G45-37 effectDrawCap side:"both" + e1 + e2）
    // =========================================================================
    {
        const state = setup()
        const alex = putNexus(state, "p1", C_XX02, 2) // Lv2
        // e1: 6色シンボルとして扱う
        assert(countSymbols(state.players.p1, ["red"]) >= 1 && countSymbols(state.players.p1, ["blue"]) >= 1, "BS45-XX02 e1: 6色シンボルとして扱う")

        // e3 (G45-37): Lv2でお互いの効果ドローが1枚上限
        const p1Hand0 = state.players.p1.hand.length
        const p2Hand0 = state.players.p2.hand.length
        resolveAction(state, "p1", { type: "draw", count: 3 }, null, "自分3ドロー", ["blue"], "magic")
        resolveAction(state, "p2", { type: "draw", count: 3 }, null, "相手3ドロー", ["blue"], "magic")
        assert(state.players.p1.hand.length === p1Hand0 + 1, "BS45-XX02 e3: 自分の効果ドローも1枚上限")
        assert(state.players.p2.hand.length === p2Hand0 + 1, "BS45-XX02 e3: 相手の効果ドローも1枚上限")

        // e2: 【神技：2】フラッシュでコア2個ボイド＋手札1枚を《煌臨》スピリットの下に追加→そのスピリット回復
        state.phase = "attack"
        state.isFlashTiming = true
        state.priorityPlayer = "p1"
        const kourinSp = putSpirit(state, "p1", KOURIN_RED, 1)
        kourinSp.isRested = true
        state.players.p1.hand.push(VANILLA_RED)
        const sk = handleAction(state, "p1", { type: "activateAbility", instanceId: alex.instanceId, effectId: "BS45-XX02-e2" })
        assert(sk.ok, `BS45-XX02 e2 神技失敗: ${sk.ok ? "" : sk.error}`)
        assert(alex.cores === 0, "BS45-XX02 e2: アレックスのコア2個をボイドへ")
        assert((kourinSp.kourinOrigins?.length ?? 0) === 1, "BS45-XX02 e2: 手札1枚が煌臨元に追加された")
        assert(!kourinSp.isRested, "BS45-XX02 e2: 追加先のスピリットが回復した")

        // 非発動: コア0（Lv1）になったので効果ドロー上限は解除され3枚引ける
        const p1Hand1 = state.players.p1.hand.length
        resolveAction(state, "p1", { type: "draw", count: 3 }, null, "Lv1で3ドロー", ["blue"], "magic")
        assert(state.players.p1.hand.length === p1Hand1 + 3, "BS45-XX02 e3: Lv1ではドロー上限解除")
    }

    console.log("smoke part2038 (BS45-u13 11枚) 通過 ✅")
}

run()
