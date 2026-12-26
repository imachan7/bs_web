// smoke パート2041（BS46 u07・u08 15枚：創界神まわり。docs/design/BS46_PLAN_gw.md）
import {
    assert,
    createGame,
    createInstance as rawCreateInstance,
    effectiveBp,
    enableSoulCore,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolMarks } from "../../shared/rules"
import { canBlock } from "../../shared/block"
import type { CardData } from "../../server/src/type"

const createInstance = (cardId: string, cores: number) => rawCreateInstance(cardId, 1, cores)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・地竜）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色・オリン・《神託》星竜/界渡/化神コスト3以上）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫1色・エジット）
const GW_WHITE = "BS44-X09" // 創界神アルテミス（白1色・オリン）
const ULT_TARGET = "BS24-058" // アルティメット・ドラグサウルス（Lv3 BP6000 / Lv4 BP10000）

// 対象15枚（u07: 11枚 / u08: 4枚）
const C_001 = "BS46-001" // 頭刃竜ヒパクロー
const C_003 = "BS46-003" // 俊足の戦馬バリオス・Z
const C_004 = "BS46-004" // 星の神託者オーレーン
const C_012 = "BS46-012" // 古龍ヴァイス・ハザード
const C_017 = "BS46-017" // ボーン・ケッタ
const C_038 = "BS46-038" // 鉄球騎士ゾウカブ
const C_042 = "BS46-042" // ゴッドシーカー 鋼鉄乙女005シビュラ
const C_047 = "BS46-047" // 鋼鉄機士カロル＝アン
const C_048 = "BS46-048" // ヤクト・ビークル
const C_055 = "BS46-055" // ゴッドシーカー 猫女神バステト
const C_064 = "BS46-064" // ペンタン皇帝 ～太陽神誕生？～
const C_074 = "BS46-074" // ミョーオー・ザ・タイタス
const C_078 = "BS46-078" // エジットの天使長ハトフェル
const C_084 = "BS46-084" // 鋼鉄聖鎧ブレイヴオウル
const C_RV007 = "BS46-RV007" // 魂鬼

// テスト用ダミーカード
const D_GW_ZEUS = "ZTEST2041-GW-ZEUS"
const D_GW_ATHENA = "ZTEST2041-GW-ATHENA"
const D_GW_RA = "ZTEST2041-GW-RA"
const D_GW_BLUE = "ZTEST2041-GW-BLUE"
const D_SP_RED_KAITO = "ZTEST2041-RED-KAITO"
const D_BR_RED_KAITO = "ZTEST2041-BR-RED-KAITO"
const D_SP_WHITE_KAITO = "ZTEST2041-WHITE-KAITO"
const D_BR_WHITE_KAITO = "ZTEST2041-BR-WHITE-KAITO"
const D_SP_YELLOW_KAITO = "ZTEST2041-YELLOW-KAITO"
const D_BR_YELLOW_KAITO = "ZTEST2041-BR-YELLOW-KAITO"
const D_SP_KOJU_KOURIN = "ZTEST2041-KOJU-KOURIN"
const D_SP_SEIRYU = "ZTEST2041-SEIRYU"
const D_SP_KIJIN = "ZTEST2041-KIJIN"
const D_SP_SOJU = "ZTEST2041-SOJU"
const D_SP_TENREI = "ZTEST2041-TENREI"
const D_SP_BLUE_C5 = "ZTEST2041-BLUE-C5"
const D_SP_RED_C3 = "ZTEST2041-RED-C3"
const D_SP_BP7000 = "ZTEST2041-BP7000"
const D_SP_BP8000 = "ZTEST2041-BP8000"
const D_SP_BP10000 = "ZTEST2041-BP10000"
const D_SP_BP5000 = "ZTEST2041-BP5000"

function regSpirit(
    cardId: string,
    name: string,
    color: CardData["colors"][number],
    cost: number,
    bp: number,
    family: string[],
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

function regBrave(cardId: string, name: string, color: CardData["colors"][number], family: string[]): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "brave",
        colors: [color],
        cost: 4,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        braveConditionText: "コスト3以上",
        braveKind: "normal",
        braveCondition: { minCost: 3 },
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
}

function regGw(cardId: string, name: string, color: CardData["colors"][number], family: string[]): void {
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

regGw(D_GW_ZEUS, "創界神ゼウス", "red", ["オリン"])
regGw(D_GW_ATHENA, "創界神アテナ", "white", ["オリン"])
regGw(D_GW_RA, "創界神ラー", "yellow", ["エジット"])
regGw(D_GW_BLUE, "テスト青創界神", "blue", ["オリン"])
regSpirit(D_SP_RED_KAITO, "テスト赤界渡", "red", 3, 3000, ["界渡"])
regBrave(D_BR_RED_KAITO, "テスト赤界渡ブレイヴ", "red", ["界渡"])
regSpirit(D_SP_WHITE_KAITO, "テスト白界渡", "white", 3, 3000, ["界渡"])
regBrave(D_BR_WHITE_KAITO, "テスト白界渡ブレイヴ", "white", ["界渡"])
regSpirit(D_SP_YELLOW_KAITO, "テスト黄界渡", "yellow", 3, 3000, ["界渡"])
regBrave(D_BR_YELLOW_KAITO, "テスト黄界渡ブレイヴ", "yellow", ["界渡"])
regSpirit(D_SP_KOJU_KOURIN, "テスト皇獣煌臨", "red", 6, 8000, ["皇獣"], [
    {
        id: `${D_SP_KOJU_KOURIN}-e1`,
        kind: "kourin",
        kourinKind: "normal",
        from: ["hand"],
        levels: null,
        soul: "trash",
        onto: "spirit",
        filter: { cost: { min: 5 } },
        window: { phase: "attack", turn: "both", timing: "flash" },
    },
])
regSpirit(D_SP_SEIRYU, "テスト星竜", "red", 3, 3000, ["星竜"])
regSpirit(D_SP_KIJIN, "テスト機人", "white", 3, 3000, ["機人"])
regSpirit(D_SP_SOJU, "テスト想獣", "yellow", 2, 2000, ["想獣"])
regSpirit(D_SP_TENREI, "テスト天霊", "yellow", 2, 2000, ["天霊"])
regSpirit(D_SP_BLUE_C5, "テスト青コスト5", "blue", 5, 5000, ["闘神"])
regSpirit(D_SP_RED_C3, "テスト赤コスト3", "red", 3, 3000, ["古竜"])
regSpirit(D_SP_BP7000, "テストBP7000", "red", 4, 7000, ["地竜"])
regSpirit(D_SP_BP8000, "テストBP8000", "red", 5, 8000, ["地竜"])
regSpirit(D_SP_BP10000, "テストBP10000", "red", 6, 10000, ["地竜"])
regSpirit(D_SP_BP5000, "テストBP5000", "red", 3, 5000, ["地竜"])

function setup(phase: GameState["phase"] = "attack", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame(
        "smoke-2041",
        { p1: "P1", p2: "P2" },
        { p1: { [VANILLA]: 15 }, p2: { [VANILLA]: 15 } },
    )
    s.phase = phase
    s.turnPlayer = turnPlayer
    s.turn = 2
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const gw = createInstance(cardId, cores)
    s.players[pid].field.grandwalkers.push(gw)
    return gw
}

function drainChoices(s: GameState, _prefer: "first" | "yes" = "yes"): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const ch = s.pendingChoice
        if (ch.kind === "option") {
            const err = handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options?.[0] ?? "" })
            assert(err === null, `option 応答失敗: ${err}`)
        } else if (ch.kind === "target") {
            const err = handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
            assert(err === null, `target 応答失敗: ${err}`)
        } else if (ch.kind === "card") {
            const err = handleAction(s, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices?.[0] ?? 0 })
            assert(err === null, `card 応答失敗: ${err}`)
        } else {
            throw new Error(`未処理の pendingChoice: ${String(ch.kind)}`)
        }
    }
}

// =========================================================================
// 場面1: BS46-001 頭刃竜ヒパクロー（BS46-001-e1）
// =========================================================================
{
    const s = setup("attack", "p1")
    const sp = createInstance(C_001, 1) // Lv1 BP3000
    s.players.p1.field.spirits.push(sp)
    const gw = putGw(s, "p1", GW_RED, 2)
    const opp7 = createInstance(D_SP_BP7000, 1)
    const opp8 = createInstance(D_SP_BP8000, 1)
    s.players.p2.field.spirits.push(opp7, opp8)

    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "場面1: アタック成功")
    drainChoices(s, "yes")
    assert(effectiveBp(s, "p1", sp) === 6000, `場面1: BP+3000 で 6000（実際=${effectiveBp(s, "p1", sp)}）`)
    assert(gw.cores === 1, `場面1: 赤創界神コア 2→1（実際=${gw.cores}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp7.instanceId), "場面1: BP7000 破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp8.instanceId), "場面1: BP8000 は残る")
}

// 場面2: BS46-002 は部品不足のため除外
// =========================================================================
// 場面3: BS46-003 俊足の戦馬バリオス・Z（BS46-003-e1 / e2）
// =========================================================================
{
    const s = setup("attack", "p1")
    const sp = createInstance(C_003, 3) // Lv2 BP5000
    const ally = createInstance(VANILLA, 1) // 名前Zなし BP1000
    s.players.p1.field.spirits.push(sp, ally)
    const zeus = putGw(s, "p1", D_GW_ZEUS, 0)
    s.players.p1.deck = [D_SP_RED_KAITO, VANILLA]

    // e2: 自分のアタックステップなので名前にZを含む自身はBP+2000（5000→7000）、味方バニラは1000のまま
    assert(effectiveBp(s, "p1", sp) === 7000, `場面3-e2: Z持ち BP+2000（実際=${effectiveBp(s, "p1", sp)}）`)
    assert(effectiveBp(s, "p1", ally) === 1000, "場面3-e2: ZなしはBP変化なし")

    // e1: アタック時1枚オープン（赤）→ゼウスにコア+1＆手札に加える
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "場面3-e1: アタック")
    drainChoices(s, "yes")
    assert(zeus.cores === 1, `場面3-e1: 創界神ゼウスにコア+1（実際=${zeus.cores}）`)
    assert(s.players.p1.hand.includes(D_SP_RED_KAITO), "場面3-e1: オープンした赤カードが手札に入る")
}

// =========================================================================
// 場面4: BS46-004 星の神託者オーレーン（BS46-004-e1 / e2）
// =========================================================================
{
    const s = setup("main", "p1")
    s.players.p1.hand = [D_SP_SEIRYU, C_004]
    const opp = createInstance(D_SP_BP7000, 1)
    s.players.p2.field.spirits.push(opp)

    // e1: 星竜召喚時に手札からコスト1で召喚
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "場面4-e1: 星竜召喚")
    drainChoices(s, "yes")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C_004), "場面4-e1: オーレーンが手札から召喚された")

    // e2: メインステップに赤1色創界神の《神託》で赤カードをトラッシュへ→BP7000以下破壊
    s.players.p1.hand = [GW_RED]
    s.players.p1.deck = [D_SP_RED_KAITO, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "場面4-e2: 赤1色創界神配置")
    drainChoices(s, "yes")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "場面4-e2: 神託で赤落下→BP7000破壊")
}

// =========================================================================
// 場面5: BS46-012 古龍ヴァイス・ハザード（BS46-012-e1 / e2 / e3 / e4）
// =========================================================================
{
    // e2: 召喚時 BP10000以下スピリット破壊
    const s1 = setup("main", "p1")
    s1.players.p1.hand = [C_012]
    const opp10 = createInstance(D_SP_BP10000, 1)
    s1.players.p2.field.spirits.push(opp10)
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "場面5-e2: 召喚")
    drainChoices(s1, "yes")
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp10.instanceId), "場面5-e2: 召喚時BP10000破壊")

    // e1 + e3 + e4: 煌臨→煌臨時アルティメット破壊＆赤1色創界神コア4個以上で赤シンボル+1
    const s2 = setup("attack", "p1")
    enableSoulCore(s2)
    const base = createInstance(D_SP_RED_C3, 4) // コア4個なので煌臨後もLv2以上
    const atk = createInstance(VANILLA, 1)
    s2.players.p1.field.spirits.push(base, atk)
    const gw = putGw(s2, "p1", GW_RED, 3)
    const ult = createInstance(ULT_TARGET, 1) // BP6000 <= 15000
    s2.players.p2.field.ultimates.push(ult)
    s2.players.p1.hand = [C_012]

    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "場面5-e1: アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "場面5-e1: パス")
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "場面5-e1: 煌臨成功")
    drainChoices(s2, "yes")
    assert(!s2.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId), "場面5-e3: 煌臨時BP15000以下アルティメット破壊")

    const kourinInst = s2.players.p1.field.spirits.find((x) => x.cardId === C_012)!
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolMarks(kourinInst).length === 1, "場面5-e4: 創界神コア3個ではシンボル1")
    gw.cores = 4
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolMarks(kourinInst).length === 2, "場面5-e4: 創界神コア4個以上で赤シンボル+1（計2）")
}

// =========================================================================
// 場面6: BS46-017 ボーン・ケッタ（BS46-017-e1）
// =========================================================================
{
    const s = setup("attack", "p1")
    s.players.p1.trashCards = [C_017, C_017]
    const gw = putGw(s, "p1", GW_PURPLE, 2)
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "場面6: エンドステップ移行")
    drainChoices(s, "yes")
    assert(s.players.p1.hand.filter((c) => c === C_017).length === 1, "場面6: ターン1回同名制限で1枚だけ手札に戻る")
    assert(gw.cores === 1, `場面6: 紫1色創界神コア 2→1（実際=${gw.cores}）`)
}

// =========================================================================
// 場面7: BS46-038 鉄球騎士ゾウカブ（BS46-038-e1 / e2）
// =========================================================================
{
    const s = setup("attack", "p1")
    const sp = createInstance(C_038, 3) // Lv2
    s.players.p1.field.spirits.push(sp)
    const opp1 = createInstance(VANILLA, 1)
    const opp2 = createInstance(ULT_TARGET, 1)
    s.players.p2.field.spirits.push(opp1)
    s.players.p2.field.ultimates.push(opp2)
    const oppGw = putGw(s, "p2", GW_RED, 2)
    s.players.p2.life = 5

    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "場面7-e1: アタック")
    drainChoices(s, "yes")
    assert(opp1.isRested && opp2.isRested, "場面7-e1: 相手スピリット/アルティメット2体疲労")
    assert(oppGw.cores === 1, `場面7-e1: 相手創界神コア 2→1（実際=${oppGw.cores}）`)

    // e2: ライフ減少時さらに相手ライフ1個ボイドへ（5→4→3）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "場面7-e2: p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "場面7-e2: p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "場面7-e2: ライフで受ける")
    drainChoices(s, "yes")
    assert(s.players.p2.life === 3, `場面7-e2: アタックで1減＋効果で1個ボイド→ライフ3（実際=${s.players.p2.life}）`)
}

// =========================================================================
// 場面8: BS46-042 ゴッドシーカー 鋼鉄乙女005シビュラ（BS46-042-e1 / e2）
// =========================================================================
{
    const s = setup("main", "p1")
    s.players.p1.hand = [C_042]
    s.players.p1.deck = [D_GW_ATHENA, D_SP_WHITE_KAITO, D_BR_WHITE_KAITO, VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "場面8-e1: 召喚")
    drainChoices(s, "yes")
    assert(s.players.p1.hand.includes(D_GW_ATHENA), "場面8-e1: 創界神アテナ回収")
    assert(s.players.p1.hand.includes(D_SP_WHITE_KAITO), "場面8-e1: 白界渡スピリット回収")
    assert(s.players.p1.hand.includes(D_BR_WHITE_KAITO), "場面8-e1: 白界渡ブレイヴ回収")

    // e2: Lv2『相手のターン』相手の効果で相手の手札が2枚増える→2枚破棄
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === C_042)!
    sp.cores = 2 // Lv2
    s.turnPlayer = "p2"
    const D_DRAW2 = "ZTEST2041-DRAW2"
    regSpirit(D_DRAW2, "テスト2ドロー", "red", 1, 1000, ["地竜"], [
        { id: `${D_DRAW2}-e1`, kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 2 } },
    ])
    s.players.p2.hand = [D_DRAW2, VANILLA]
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "場面8-e2: 相手が2ドロー召喚")
    drainChoices(s, "yes")
    assert(s.players.p2.hand.length === 1, `場面8-e2: 2枚増えて2枚破棄→手札1枚（実際=${s.players.p2.hand.length}）`)
}

// =========================================================================
// 場面9: BS46-047 鋼鉄機士カロル＝アン（BS46-047-e1 / e2）
// =========================================================================
{
    // e1: アクセルで相手スピリット手札戻し＆手元へ
    const s1 = setup("attack", "p1")
    const atk = createInstance(VANILLA, 1)
    s1.players.p1.field.spirits.push(atk)
    const opp = createInstance(D_SP_BP5000, 1)
    s1.players.p2.field.spirits.push(opp)
    s1.players.p1.hand = [C_047]
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "場面9-e1: アタック")
    assert(handleAction(s1, "p2", { type: "pass" }) === null, "場面9-e1: パス")
    assert(handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS46-047-e1" }) === null, "場面9-e1: アクセル使用")
    drainChoices(s1, "yes")
    assert(s1.players.p2.field.spirits.length === 0, "場面9-e1: 相手バウンス")
    assert(s1.players.p1.tegamoto.includes(C_047), "場面9-e1: 手元に置かれた")

    // e2: 召喚時アテナにコア+2→白1色創界神からコア1個ボイドで機人にコア+1
    const s2 = setup("main", "p1")
    const athena = putGw(s2, "p1", D_GW_ATHENA, 0)
    const kijin = createInstance(D_SP_KIJIN, 1)
    s2.players.p1.field.spirits.push(kijin)
    s2.players.p1.hand = [C_047]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "場面9-e2: 召喚")
    drainChoices(s2, "yes")
    const carol = s2.players.p1.field.spirits.find((x) => x.cardId === C_047)!
    assert(athena.cores === 1, `場面9-e2: アテナ 0→+2→-1 でコア1（実際=${athena.cores}）`)
    assert(kijin.cores + carol.cores === 3, `場面9-e2: 機人スピリットにボイドからコア+1（合計=${kijin.cores + carol.cores}）`)
}

// =========================================================================
// 場面10: BS46-048 ヤクト・ビークル（BS46-048-e1 / e2）
// =========================================================================
{
    const s = setup("main", "p1")
    const sp = createInstance(C_048, 3) // Lv2
    s.players.p1.field.spirits.push(sp)

    const oppSrc = createInstance(VANILLA, 1)
    s.players.p2.field.spirits.push(oppSrc)

    // e1: 相手の効果で破壊されない
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    drainChoices(s, "yes")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "場面10-e1: 相手効果で破壊されない")

    // e2: 自分の効果でボイドからコアが増える→ターン1回白シンボル+1
    const ownSrc = createInstance(VANILLA, 1)
    s.players.p1.field.spirits.push(ownSrc)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolMarks(sp).length === 1, "場面10-e2: 初期シンボル1")
    resolveAction(s, "p1", ownSrc, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    drainChoices(s, "yes")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolMarks(sp).length === 2, "場面10-e2: ボイドからコア増加で白シンボル+1（計2）")
    resolveAction(s, "p1", ownSrc, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    drainChoices(s, "yes")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolMarks(sp).length === 2, "場面10-e2: ターン1回なので2回目は増えない")
}

// =========================================================================
// 場面11: BS46-055 ゴッドシーカー 猫女神バステト（BS46-055-e1 / e2）
// =========================================================================
{
    const s = setup("main", "p1")
    s.players.p1.hand = [C_055]
    s.players.p1.deck = [D_GW_RA, D_SP_YELLOW_KAITO, D_BR_YELLOW_KAITO, VANILLA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "場面11-e1: 召喚")
    drainChoices(s, "yes")
    assert(s.players.p1.hand.includes(D_GW_RA), "場面11-e1: 創界神ラー回収")
    assert(s.players.p1.hand.includes(D_SP_YELLOW_KAITO), "場面11-e1: 黄界渡スピリット回収")
    assert(s.players.p1.hand.includes(D_BR_YELLOW_KAITO), "場面11-e1: 黄界渡ブレイヴ回収")

    // e2: Lv2-3『自分のアタックステップ』想獣召喚時に相手創界神コア1個ボイドへ
    const bastet = s.players.p1.field.spirits.find((x) => x.cardId === C_055)!
    bastet.cores = 2 // Lv2
    s.phase = "attack"
    const oppGw = putGw(s, "p2", GW_RED, 2)
    s.players.p1.hand = [D_SP_SOJU]
    resolveAction(s, "p1", null, { type: "summon", from: "hand", pick: { cardType: "spirit" } })
    drainChoices(s, "yes")
    assert(oppGw.cores === 1, `場面11-e2: 想獣召喚で相手創界神コア 2→1（実際=${oppGw.cores}）`)
}

// =========================================================================
// 場面12: BS46-064 ペンタン皇帝 ～太陽神誕生？～（BS46-064-e1 / e2 / e3）
// =========================================================================
{
    // e2: メイン【アクセル】1ドローして手元へ
    const s = setup("main", "p1")
    s.players.p1.hand = [C_064]
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS46-064-e2" }) === null, "場面12-e2: メインアクセル")
    drainChoices(s, "yes")
    assert(s.players.p1.hand.length === 1, "場面12-e2: 1ドロー")
    assert(s.players.p1.tegamoto.includes(C_064), "場面12-e2: 手元に置かれた")

    // e1: 手元のこのカードを破棄して相手の効果によるライフ減少を防ぐ
    s.players.p1.life = 5
    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    drainChoices(s, "yes")
    assert(s.players.p1.life === 5, `場面12-e1: 手元破棄でライフ減少を防いだ（実際=${s.players.p1.life}）`)
    assert(!s.players.p1.tegamoto.includes(C_064), "場面12-e1: 手元から破棄された")

    // e3: Lv2アタック時 創界神コア1個ボイド→相手スピリット1体BP-5000＆BP0破壊
    const s2 = setup("attack", "p1")
    const sp = createInstance(C_064, 3) // Lv2
    s2.players.p1.field.spirits.push(sp)
    const gw = putGw(s2, "p1", GW_RED, 2)
    const opp5 = createInstance(D_SP_BP5000, 1)
    s2.players.p2.field.spirits.push(opp5)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "場面12-e3: アタック")
    drainChoices(s2, "yes")
    assert(gw.cores === 1, `場面12-e3: 創界神コア 2→1（実際=${gw.cores}）`)
    assert(s2.players.p2.field.spirits.length === 0, "場面12-e3: BP5000→0で破壊")
}

// =========================================================================
// 場面13: BS46-074 ミョーオー・ザ・タイタス（BS46-074-e1 / e2 / e3）
// =========================================================================
{
    const s = setup("attack", "p1")
    enableSoulCore(s)
    const base = createInstance(D_SP_BLUE_C5, 4) // 煌臨後Lv2（コア4）
    const atk = createInstance(VANILLA, 1)
    s.players.p1.field.spirits.push(base, atk)
    const gw = putGw(s, "p1", D_GW_BLUE, 10)
    s.players.p1.hand = [C_074]
    const deckBefore = s.players.p2.deck.length

    // e1 + e2: 自分のアタックステップに煌臨→青1色創界神コア4個ボイドで相手デッキ10枚破棄
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "場面13-e1: アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "場面13-e1: パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "場面13-e1: 煌臨成功")
    drainChoices(s, "yes")
    assert(gw.cores === 6, `場面13-e2: 青創界神コア 10→6（実際=${gw.cores}）`)
    assert(s.players.p2.deck.length === deckBefore - 10, `場面13-e2: 相手デッキ10枚破棄（残=${s.players.p2.deck.length}）`)

    // e3: Lv2アタック時 青1色創界神コア6個以上でブロックされない（5個ならブロック可能）
    const s2 = setup("attack", "p1")
    const sp = createInstance(C_074, 4) // Lv2
    const blocker = createInstance(VANILLA, 1)
    s2.players.p1.field.spirits.push(sp)
    s2.players.p2.field.spirits.push(blocker)
    const gw2 = putGw(s2, "p1", D_GW_BLUE, 6)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "場面13-e3: アタック")
    assert(canBlock(s2, "p2", blocker, "p1", sp) !== null, "場面13-e3: コア6個以上なのでブロック不可")
    gw2.cores = 5
    assert(canBlock(s2, "p2", blocker, "p1", sp) === null, "場面13-e3: コア5個なのでブロック可能")
}

// =========================================================================
// 場面14: BS46-078 エジットの天使長ハトフェル（BS46-078-e1 / e2a / e2b / e3）
// =========================================================================
{
    const s = setup("attack", "p1")
    enableSoulCore(s)
    const base = createInstance(D_SP_TENREI, 2) // 疲労させて煌臨→回復を確認
    base.isRested = true
    const atk = createInstance(VANILLA, 1)
    s.players.p1.field.spirits.push(base, atk)
    putGw(s, "p1", D_GW_RA, 2)
    s.players.p1.life = 5
    s.players.p1.hand = [C_078]

    // e1 + e2a: 煌臨してライフ1個ボイド（1番目の選択肢）で回復
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "場面14-e1: アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "場面14-e1: パス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "場面14-e1: 煌臨")
    drainChoices(s, "yes")
    const ult = s.players.p1.field.ultimates.find((x) => x.cardId === C_078)!
    assert(!ult.isRested, "場面14-e2a: 煌臨時効果で回復")
    assert(s.players.p1.life === 4, `場面14-e2a: ライフ 5→4（実際=${s.players.p1.life}）`)

    // e2b: アタック時 黄1色創界神コア2個ボイド（2番目の選択肢）で回復
    const s2 = setup("attack", "p1")
    s2.interactiveTargets = true
    const ult2 = createInstance(C_078, 2) // Lv4
    s2.players.p1.field.ultimates.push(ult2)
    const gw2 = putGw(s2, "p1", D_GW_RA, 2)
    const blocker = createInstance(VANILLA, 1)
    s2.players.p2.field.spirits.push(blocker)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ult2.instanceId }) === null, "場面14-e2b: アタック")
    // 任意効果の確認が出た場合は先に「使う」を選ぶ
    if (s2.pendingChoice?.kind === "option" && s2.pendingChoice.options && !s2.pendingChoice.options.some((o) => o.includes("創界神"))) {
        assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice.options[0]! }) === null, "場面14-e2b: 任意確認で発動")
    }
    const modeChoice = s2.pendingChoice
    assert(modeChoice?.kind === "option" && modeChoice.options !== undefined, "場面14-e2b: モード選択")
    const gwOpt = modeChoice!.options!.find((o) => o.includes("創界神"))!
    assert(gwOpt !== undefined, "場面14-e2b: 黄創界神モードがある")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: gwOpt }) === null, "場面14-e2b: 黄創界神コア2個を選択")
    drainChoices(s2, "yes")
    assert(gw2.cores === 0, `場面14-e2b: 黄1色創界神コア 2→0（実際=${gw2.cores}）`)
    assert(!ult2.isRested, "場面14-e2b: アタック時効果で回復")

    // e3: Lv4-5『自分のアタックステップ』ライフ増加でターン中ブロックされない
    assert(canBlock(s2, "p2", blocker, "p1", ult2) === null, "場面14-e3: ライフ増加前はブロック可能")
    resolveAction(s2, "p1", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    drainChoices(s2, "yes")
    assert(canBlock(s2, "p2", blocker, "p1", ult2) !== null, "場面14-e3: ライフ増加でブロックされない")
}

// =========================================================================
// 場面15: BS46-084 鋼鉄聖鎧ブレイヴオウル（BS46-084-e1 / e2）
// =========================================================================
{
    const s = setup("main", "p1")
    const gwOlyn = putGw(s, "p1", GW_WHITE, 0) // オリン
    const gwEgypt = putGw(s, "p1", GW_PURPLE, 0) // エジット
    const host = createInstance(D_SP_BP7000, 1) // コスト4以上
    s.players.p1.field.spirits.push(host)
    s.players.p1.hand = [C_084]

    // e1: 召喚時 オリン創界神にコア+1（エジットは対象外）
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "場面15-e1: 合体召喚")
    drainChoices(s, "yes")
    assert(gwOlyn.cores === 1, `場面15-e1: オリン創界神コア+1（実際=${gwOlyn.cores}）`)
    assert(gwEgypt.cores === 0, "場面15-e1: エジット創界神は増えない")

    // e2: 【合体中】【超装甲：緑/黄/青】相手の青効果を受けない
    const oppBlue = createInstance(D_SP_BLUE_C5, 1)
    s.players.p2.field.spirits.push(oppBlue)
    resolveAction(s, "p2", oppBlue, { type: "destroy", count: 1, filter: { maxBp: 20000 } })
    drainChoices(s, "yes")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === host.instanceId), "場面15-e2: 超装甲：青で破壊されない")
}

// =========================================================================
// 場面16: BS46-RV007 魂鬼（BS46-RV007-e1）
// =========================================================================
{
    // ソウルコアあり＋相手による破壊→紫創界神コア+1＆1ドロー
    const s = setup("main", "p1")
    enableSoulCore(s)
    const sp = createInstance(C_RV007, 1)
    sp.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: sp.instanceId }
    s.players.p1.field.spirits.push(sp)
    const gw = putGw(s, "p1", GW_PURPLE, 0)
    const oppSrc = createInstance(VANILLA, 1)
    s.players.p2.field.spirits.push(oppSrc)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    drainChoices(s, "yes")
    assert(gw.cores === 1, `場面16: 紫1色創界神コア+1（実際=${gw.cores}）`)
    assert(s.players.p1.hand.length === handBefore + 1, "場面16: ソウルコアありで1ドロー")

    // ソウルコアなし＋相手による破壊→紫創界神コア+1のみ（ドローなし）
    const s2 = setup("main", "p1")
    const sp2 = createInstance(C_RV007, 1)
    s2.players.p1.field.spirits.push(sp2)
    const gw2 = putGw(s2, "p1", GW_PURPLE, 0)
    const oppSrc2 = createInstance(VANILLA, 1)
    s2.players.p2.field.spirits.push(oppSrc2)
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1, filter: { maxBp: 5000 } })
    drainChoices(s2, "yes")
    assert(gw2.cores === 1, "場面16-2: ソウルコアなしでもコア+1")
    assert(s2.players.p1.hand.length === 0, "場面16-2: ソウルコアなしではドローなし")
}

console.log("✅ part2041 全15場面 通過")
