// smoke パート2033（BS45 u07・u08 の20枚：創界神まわり。docs/design/BS45_PLAN_gw.md）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { runTurnStart as engineRunTurnStart } from "../../server/src/logic/PhaseManager"
import { effectiveCost, trashCardCostAs } from "../../shared/cost"
import { summonDenial } from "../../server/src/logic/summonGate"
import { battleLockedByConstraint, instanceSymbolMarks } from "../../shared/rules"
import type { CardData } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・地竜）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・メイン2ドロー）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色・オリン）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫1色・エジット）
const GW_WHITE = "BS44-X09" // 創界神アルテミス（白1色・オリン）
const GW_MULTI = "BS44-XX02" // 創界神ロロ（6色）
const NEXUS_NORMAL = "BS44-075" // オシリスの地底神殿（通常ネクサス）
const APOLLO_WURM = "BS44-X01" // 太陽神星龍アポロヴルム（赤・化神/星竜）
const HIGH_BP = "BS44-048" // 百碗巨神機ブリアレオース（白・コスト9・BP10000）
const BURST_SPIRIT = "BS45-006" // エイニオ・ドリザウラー（バースト持ち）
const KENJU = "BS45-019" // タケノコッカースパニエル（緑・コスト2・剣獣）
const GREEN_KAIWATARI = "BS45-023" // テウメソス・フォックス（緑・コスト3・界渡）
const YOJA_3 = "BS44-016" // アンクスネーク（紫・コスト3・妖蛇）
const ARMOR_RED = "BS45-037" // セブンシスターズ マイア（白・コスト4・機獣に【重装甲：赤/紫】付与）
const TENREI_3 = "BS45-045" // エジットの天使ディナエル（黄・コスト3・天霊）
const TENREI_6 = "BS45-054" // エジットの天使アナエル（黄・コスト6・天霊）
const ZOHEI_6 = "BS45-065" // スフィンクス・ゴレム（青・コスト6・造兵・青軽減3）

// BS45 未実装の創界神3枚（緑/黄/青1色）のテスト用ダミー定義
const D_HERMES = "ZTEST2033-HERMES"
const D_ISIS = "ZTEST2033-ISIS"
const D_SETH = "ZTEST2033-SETH"

function makeDummyGw(cardId: string, name: string, color: CardData["colors"][number], family: string[]): CardData {
    return {
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        colors: [color],
        cost: 2,
        reduction: ["god"],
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
    }
}

CARD_DB.set(D_HERMES, makeDummyGw(D_HERMES, "創界神ヘルメス", "green", ["オリン"]))
CARD_DB.set(D_ISIS, makeDummyGw(D_ISIS, "創界神イシス", "yellow", ["エジット"]))
CARD_DB.set(D_SETH, makeDummyGw(D_SETH, "創界神セト", "blue", ["エジット"]))

// BS45-u07（10枚）
const C001 = "BS45-001" // 熱風の戦馬クサントス・Z
const C005 = "BS45-005" // サンダー・Z・タイガー
const C013 = "BS45-013" // ヒエラティック・スネーク
const C018 = "BS45-018" // ピラミッドボア
const C022 = "BS45-022" // ゴッドシーカー・ジャガ・バルバ
const C025 = "BS45-025" // アサシンミツカド
const C038 = "BS45-038" // クロコアイト・リザード
const C039 = "BS45-039" // ガンバッテリー・セラス
const C044 = "BS45-044" // 蛙女神ヘケロット
const C047 = "BS45-047" // ゴッドシーカー エジットの天使メヘトエル

// BS45-u08（10枚）
const C048 = "BS45-048" // 不思議王国 白の王
const C049 = "BS45-049" // エジットの天使ハビエル
const C050 = "BS45-050" // ペンタン皇帝 ～エジット放浪中～
const C052 = "BS45-052" // 聖牛アピス
const C057 = "BS45-057" // サガン・ゴレム
const C059 = "BS45-059" // ゴッドシーカー 砂海祈祷士ケルドマンド
const C069 = "BS45-069" // バイナリースタードラゴン
const C070 = "BS45-070" // 蛇神アペプ・コブラ
const C071 = "BS45-071" // スノーゴースト・レオパルド
const C074 = "BS45-074" // エジットの天使サリファエル

console.log("=== 前提: カードの機械確認 ===")
{
    for (const id of [
        C001, C005, C013, C018, C022, C025, C038, C039, C044, C047,
        C048, C049, C050, C052, C057, C059, C069, C070, C071, C074,
    ]) {
        assert(getCard(id).cardId === id, `カード存在: ${id}`)
    }
    assert(getCard(GW_RED).nexusKind === "grandwalker" && getCard(GW_RED).colors.length === 1, "GW_RED")
    assert(getCard(GW_PURPLE).nexusKind === "grandwalker" && getCard(GW_PURPLE).family.includes("エジット"), "GW_PURPLE")
    assert(getCard(GW_MULTI).nexusKind === "grandwalker" && getCard(GW_MULTI).colors.length === 6, "GW_MULTI")
    assert(getCard(APOLLO_WURM).family.includes("星竜") && getCard(APOLLO_WURM).family.includes("化神"), "APOLLO_WURM")
    assert(getCard(TENREI_6).cost === 6 && getCard(TENREI_6).family.includes("天霊"), "TENREI_6")
    assert(getCard(ZOHEI_6).cost === 6 && getCard(ZOHEI_6).family.includes("造兵"), "ZOHEI_6")
}

function ok(err: string | null, label = "操作が通る"): void {
    assert(err === null, `${label} (err=${err})`)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.nexusKind === "grandwalker") {
        s.players[pid].field.grandwalkers.push(inst)
    } else {
        s.players[pid].field.nexuses.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function summonHand(s: GameState, pid: PlayerId, cardId: string, cores = 1): void {
    s.players[pid].hand.push(cardId)
    const idx = s.players[pid].hand.length - 1
    ok(handleAction(s, pid, { type: "summon", handIndex: idx, cores }), `${cardId} 召喚`)
}

function startAttack(s: GameState, pid: PlayerId, instId: string, targetSpiritInstanceId?: string): void {
    if (s.phase === "main") ok(handleAction(s, pid, { type: "nextPhase" }), "アタックステップへ")
    const act = targetSpiritInstanceId !== undefined
        ? { type: "attack" as const, instanceId: instId, targetSpiritInstanceId }
        : { type: "attack" as const, instanceId: instId }
    ok(handleAction(s, pid, act), "アタック宣言")
}

function finishFlashAndBattle(s: GameState, defender: PlayerId, attacker: PlayerId): void {
    ok(handleAction(s, defender, { type: "pass" }), "防御フラッシュパス")
    ok(handleAction(s, attacker, { type: "pass" }), "攻撃フラッシュパス")
    if (s.battle) ok(handleAction(s, defender, { type: "takeLife" }), "ライフで受ける")
}

// =========================================================================
// 1. BS45-001 熱風の戦馬クサントス・Z（e1 指定アタック / e2 Lv2アタック中フラッシュ赤1色創界神1コア→BP+10000）
// =========================================================================
console.log("=== 1. BS45-001 熱風の戦馬クサントス・Z ===")
{
    // 動く: 指定アタック + Lv2赤1色創界神1コア支払い → BP5000+10000=15000
    const s = game("bs45-001-ok")
    const me = putSpirit(s, "p1", C001, 3) // Lv2 BP5000
    const gw = putNexus(s, "p1", GW_RED, 2)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    startAttack(s, "p1", me.instanceId, opp.instanceId)
    assert(s.battle?.directed === true && (s.battle?.directedTargetInstanceId === opp.instanceId || s.battle?.blockerInstanceId === opp.instanceId), `BS45-001-e1: 相手の回復スピリットを指定アタックできる`)
    ok(handleAction(s, "p2", { type: "pass" }), "防御フラッシュパス")
    ok(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS45-001-e2" }), "BS45-001-e2: 起動成功")
    assert(gw.cores === 1, `BS45-001-e2: 赤1色創界神のコア1個をボイドへ (cores=${gw.cores})`)
    assert(effectiveBp(s, "p1", me) === 15000, `BS45-001-e2: このターンの間BP+10000 (bp=${effectiveBp(s, "p1", me)})`)
    assert(s.pendingChoice === null, "BS45-001-e2: 選択待ちなし")

    // 動かない: コア不足（赤1色創界神のコア0）→ 起動不可・BP増えない
    const s0 = game("bs45-001-nocore")
    const me0 = putSpirit(s0, "p1", C001, 3) // Lv2 BP5000
    putNexus(s0, "p1", GW_RED, 0)
    startAttack(s0, "p1", me0.instanceId)
    ok(handleAction(s0, "p2", { type: "pass" }), "防御フラッシュパス")
    const err0 = handleAction(s0, "p1", { type: "activateAbility", instanceId: me0.instanceId, effectId: "BS45-001-e2" })
    assert(err0 !== null, "BS45-001-e2(不動): コア0の創界神では起動できない")
    assert(effectiveBp(s0, "p1", me0) === 5000 && s0.pendingChoice === null, "BS45-001-e2(不動): BP増えず選択待ちなし")

    // 動かない: 6色創界神のみ → 赤1色条件を満たさず起動不可
    const sM = game("bs45-001-multi")
    const meM = putSpirit(sM, "p1", C001, 3)
    const gwM = putNexus(sM, "p1", GW_MULTI, 3)
    startAttack(sM, "p1", meM.instanceId)
    ok(handleAction(sM, "p2", { type: "pass" }), "防御フラッシュパス")
    const errM = handleAction(sM, "p1", { type: "activateAbility", instanceId: meM.instanceId, effectId: "BS45-001-e2" })
    assert(errM !== null && gwM.cores === 3 && effectiveBp(sM, "p1", meM) === 5000, "BS45-001-e2(不動): 6色創界神では起動できずコアも減らない")
}

// =========================================================================
// 2. BS45-005 サンダー・Z・タイガー（e1 指定アタック / e2 装甲無視 / e3 Lv2-3アタック時BP+5000+創界神+10000）
// =========================================================================
console.log("=== 2. BS45-005 サンダー・Z・タイガー ===")
{
    const baseLv2 = getCard(C005).levels[1]!.bp
    const baseLv1 = getCard(C005).levels[0]!.bp

    // 動く: 【重装甲：赤】を持つ相手を指定アタック＋Lv2アタック時に創界神ありでBP+15000
    const s = game("bs45-005-ok")
    const me = putSpirit(s, "p1", C005, 3) // Lv2
    putNexus(s, "p1", GW_RED, 1)
    const oppArmor = putSpirit(s, "p2", ARMOR_RED, 1) // 機獣に【重装甲：赤/紫】
    startAttack(s, "p1", me.instanceId, oppArmor.instanceId)
    assert(s.battle?.directed === true, "BS45-005-e1/e2: 【重装甲：赤】を無視して指定アタックできる")
    assert(effectiveBp(s, "p1", me) === baseLv2 + 15000, `BS45-005-e3/e4: Lv2+創界神でBP+15000 (bp=${effectiveBp(s, "p1", me)})`)
    // 「創界神ネクサスがある間」：バトル中に離れたら +10000 も消える
    s.players.p1.field.grandwalkers = []
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", me) === baseLv2 + 5000, "BS45-005-e4: 創界神が離れたら+10000は消える")

    // 創界神なし: Lv2アタック時BP+5000のみ
    const sNoGw = game("bs45-005-nogw")
    const me2 = putSpirit(sNoGw, "p1", C005, 3) // Lv2
    startAttack(sNoGw, "p1", me2.instanceId)
    assert(effectiveBp(sNoGw, "p1", me2) === baseLv2 + 5000 && sNoGw.pendingChoice === null, `BS45-005-e3(創界神なし): BP+5000のみ (bp=${effectiveBp(sNoGw, "p1", me2)})`)

    // Lv1アタック時: e3不発
    const sLv1 = game("bs45-005-lv1")
    const me1 = putSpirit(sLv1, "p1", C005, 1) // Lv1
    putNexus(sLv1, "p1", GW_RED, 1)
    startAttack(sLv1, "p1", me1.instanceId)
    assert(effectiveBp(sLv1, "p1", me1) === baseLv1 && sLv1.pendingChoice === null, "BS45-005-e3(Lv1不動): BP増えない")
}

// =========================================================================
// 3. BS45-013 ヒエラティック・スネーク（e1 相手破壊時回収 / e2 Lv2-3アタック時妖蛇召喚 / e3 ブロック時妖蛇召喚）
// =========================================================================
console.log("=== 3. BS45-013 ヒエラティック・スネーク ===")
{
    // e1 動く: 相手による破壊時、トラッシュの創界神または化神スピリットを手札へ
    const s1 = game("bs45-013-e1")
    const me1 = putSpirit(s1, "p1", C013, 1)
    s1.players.p1.trashCards = [VANILLA, GW_PURPLE] // 先頭に非対象、後ろに創界神
    destroySpirit(s1, "p1", me1.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s1.players.p1.hand.includes(GW_PURPLE), "BS45-013-e1: 相手破壊時にトラッシュの創界神を回収")
    assert(!s1.players.p1.hand.includes(VANILLA), "BS45-013-e1: 非対象は回収しない")

    // e1 動かない: 自分の効果による破壊
    const s1b = game("bs45-013-e1-own")
    const me1b = putSpirit(s1b, "p1", C013, 1)
    s1b.players.p1.trashCards = [APOLLO_WURM]
    destroySpirit(s1b, "p1", me1b.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(!s1b.players.p1.hand.includes(APOLLO_WURM) && s1b.pendingChoice === null, "BS45-013-e1(不動): 自分の破壊では回収しない")

    // e2 動く: Lv2アタック時、自分のネクサスがあれば手札のコスト3以下妖蛇を1コスト召喚
    const s2 = game("bs45-013-e2")
    const me2 = putSpirit(s2, "p1", C013, 3) // Lv2
    putNexus(s2, "p1", NEXUS_NORMAL, 0)
    s2.players.p1.hand = [YOJA_3]
    startAttack(s2, "p1", me2.instanceId)
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === YOJA_3), "BS45-013-e2: 妖蛇コスト3以下を1コスト召喚")
    assert(s2.players.p1.trashCores === 1, `BS45-013-e2: 1コスト支払い (trashCores=${s2.players.p1.trashCores})`)

    // e2 動かない: 自分のネクサスなし
    const s2b = game("bs45-013-e2-nonexus")
    const me2b = putSpirit(s2b, "p1", C013, 3)
    s2b.players.p1.hand = [YOJA_3]
    startAttack(s2b, "p1", me2b.instanceId)
    assert(s2b.players.p1.field.spirits.length === 1 && s2b.pendingChoice === null, "BS45-013-e2(不動): ネクサスなしでは召喚しない")

    // e3 動く: Lv2ブロック時、自分のネクサスがあれば手札のコスト3以下妖蛇を1コスト召喚
    const s3 = game("bs45-013-e3")
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    const atk = putSpirit(s3, "p2", VANILLA, 1)
    const blk = putSpirit(s3, "p1", C013, 3) // Lv2
    putNexus(s3, "p1", NEXUS_NORMAL, 0)
    s3.players.p1.hand = [YOJA_3]
    ok(handleAction(s3, "p2", { type: "attack", instanceId: atk.instanceId }), "相手アタック宣言")
    ok(handleAction(s3, "p1", { type: "pass" }), "防御フラッシュパス")
    ok(handleAction(s3, "p2", { type: "pass" }), "攻撃フラッシュパス")
    ok(handleAction(s3, "p1", { type: "block", instanceId: blk.instanceId }), "BS45-013でブロック")
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === YOJA_3), "BS45-013-e3: ブロック時に妖蛇コスト3以下を1コスト召喚")
}

// =========================================================================
// 4. BS45-018 ピラミッドボア（e1 ドローステップ+1 Q7326/Q7327 / e2 トラッシュコスト6 / e3 召喚時コア3個除去）
// =========================================================================
console.log("=== 4. BS45-018 ピラミッドボア ===")
{
    // e1 動く: 自分のドローステップで2枚破棄して通常ドロー1+2=3枚
    const s1 = game("bs45-018-e1")
    s1.turn = 3
    s1.turnPlayer = "p1"
    s1.players.p1.hand = [C018, C018]
    engineRunTurnStart(s1)
    assert(s1.players.p1.trashCards.filter((id) => id === C018).length === 2, "BS45-018-e1: 2枚破棄された")
    assert(s1.players.p1.hand.length === 3, `BS45-018-e1: 通常ドロー1+2=3枚引いた (hand=${s1.players.p1.hand.length})`)

    // e1 動かない (Q7326): 効果によるドローでは増えない
    const s1q1 = game("bs45-018-q7326")
    s1q1.players.p1.hand = [C018, DOUBLE_DRAW]
    ok(handleAction(s1q1, "p1", { type: "castMagic", handIndex: 1 }), "ダブルドロー使用")
    assert(s1q1.players.p1.hand.includes(C018), "BS45-018-e1(Q7326): 効果ドローでは破棄されない")
    assert(s1q1.players.p1.hand.length === 3 && s1q1.pendingChoice === null, `BS45-018-e1(Q7326): 2枚だけドロー (hand=${s1q1.players.p1.hand.length})`)

    // e1 動かない (Q7327): 相手のドローステップ（自分のドローステップのドロー前以外）では破棄されない
    const s1q2 = game("bs45-018-q7327")
    s1q2.turn = 4
    s1q2.turnPlayer = "p2"
    s1q2.players.p1.hand = [C018]
    engineRunTurnStart(s1q2)
    assert(s1q2.players.p1.hand.includes(C018) && s1q2.pendingChoice === null, "BS45-018-e1(Q7327): 相手ドローステップでは破棄されない")

    // e2: トラッシュにあるこのカードのコストは6になる
    const s2 = game("bs45-018-e2")
    s2.players.p1.trashCards = [C018]
    assert(trashCardCostAs(s2, "p1", getCard(C018)) === 6, "BS45-018-e2: トラッシュでコスト6扱い")
    assert(effectiveCost(s2, "p1", getCard(C018), false, [], false, false, false, "trash") === 6, "BS45-018-e2: トラッシュ召喚コストも6基準")

    // e3 動く（紫1色創界神あり）: コア3個を相手のトラッシュへ
    const s3a = game("bs45-018-e3-gw")
    putNexus(s3a, "p1", GW_PURPLE, 0)
    const oppA = putSpirit(s3a, "p2", VANILLA, 4)
    const oppTrashBefore = s3a.players.p2.trashCores
    summonHand(s3a, "p1", C018, 1)
    assert(oppA.cores === 1 && s3a.players.p2.trashCores === oppTrashBefore + 3, "BS45-018-e3: 紫1色創界神ありで相手トラッシュへ3個")

    // e3 分岐（6色創界神のみ＝紫1色なし）: コア3個を相手のリザーブへ
    const s3b = game("bs45-018-e3-nogw")
    putNexus(s3b, "p1", GW_MULTI, 0)
    const oppB = putSpirit(s3b, "p2", VANILLA, 4)
    const oppResBefore = s3b.players.p2.reserve
    summonHand(s3b, "p1", C018, 1)
    assert(oppB.cores === 1 && s3b.players.p2.reserve === oppResBefore + 3, "BS45-018-e3: 紫1色創界神なしでは相手リザーブへ3個")
}

// =========================================================================
// 5. BS45-022 ゴッドシーカー・ジャガ・バルバ（e1 召喚時4枚オープン / e2 破壊時4枚オープン / e3 無償召喚禁止）
// =========================================================================
console.log("=== 5. BS45-022 ゴッドシーカー・ジャガ・バルバ ===")
{
    // e1: 召喚時4枚オープン → 創界神ヘルメス＋緑の界渡/化神スピリット(BS45-023)を回収
    const s1 = game("bs45-022-e1")
    s1.players.p1.deck = [VANILLA, D_HERMES, GREEN_KAIWATARI, VANILLA, ...s1.players.p1.deck]
    summonHand(s1, "p1", C022, 1)
    assert(s1.players.p1.hand.includes(D_HERMES) && s1.players.p1.hand.includes(GREEN_KAIWATARI), `BS45-022-e1: 創界神ヘルメスと緑の界渡スピリットを手札へ (hand=${s1.players.p1.hand.join(",")})`)

    // e2: 破壊時4枚オープン
    const s2 = game("bs45-022-e2")
    const me2 = putSpirit(s2, "p1", C022, 1)
    s2.players.p1.deck = [VANILLA, D_HERMES, GREEN_KAIWATARI, VANILLA, ...s2.players.p1.deck]
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.includes(D_HERMES) && s2.players.p1.hand.includes(GREEN_KAIWATARI), "BS45-022-e2: 破壊時にも回収")

    // e3: お互いバースト以外の効果でスピリット/ブレイヴを無償召喚できない
    const s3 = game("bs45-022-e3")
    putSpirit(s3, "p1", C022, 1)
    assert(summonDenial(s3, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) !== null, "BS45-022-e3: 効果での無償召喚は禁止")
    assert(summonDenial(s3, { pid: "p2", cardId: BURST_SPIRIT, from: "burst", cause: "effect", viaBurstAction: true }) === null, "BS45-022-e3: バースト召喚は許可")
}

// =========================================================================
// 6. BS45-025 アサシンミツカド（e1 召喚時相手創界神1コアボイド / e2 破壊時ハンデス / e3 消滅時ハンデス / e4 Lv2バースト封じ）
// =========================================================================
console.log("=== 6. BS45-025 アサシンミツカド ===")
{
    // e1: 召喚時 相手創界神1コアをボイドへ
    const s1 = game("bs45-025-e1")
    const oppGw = putNexus(s1, "p2", GW_RED, 2)
    summonHand(s1, "p1", C025, 1)
    assert(oppGw.cores === 1, `BS45-025-e1: 相手創界神のコア1個をボイドへ (cores=${oppGw.cores})`)

    // e2: 相手による破壊時 相手手札1枚破棄
    const s2 = game("bs45-025-e2")
    const me2 = putSpirit(s2, "p1", C025, 1)
    s2.players.p2.hand = [VANILLA, VANILLA]
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p2.hand.length === 1, "BS45-025-e2: 相手破壊時で相手手札1枚破棄")

    // e3: 相手による消滅時 相手手札1枚破棄
    const s3 = game("bs45-025-e3")
    const me3 = putSpirit(s3, "p1", C025, 1)
    s3.players.p2.hand = [VANILLA, VANILLA]
    resolveAction(s3, "p2", null, { type: "removeCores", from: ["spirit"], side: "opponent", count: 1, to: "trash" }, me3.instanceId)
    assert(s3.players.p2.hand.length === 1, "BS45-025-e3: 相手消滅時で相手手札1枚破棄")

    // e4: Lv2バトル中、相手はバーストを発動できない（Lv1では封じない）
    const s4 = game("bs45-025-e4")
    const me4 = putSpirit(s4, "p1", C025, 3) // Lv2
    startAttack(s4, "p1", me4.instanceId)
    assert(battleLockedByConstraint(s4, "p2", "burst"), "BS45-025-e4: Lv2バトル中は相手バースト発動不可")

    const s4b = game("bs45-025-e4-lv1")
    const me4b = putSpirit(s4b, "p1", C025, 1) // Lv1
    startAttack(s4b, "p1", me4b.instanceId)
    assert(!battleLockedByConstraint(s4b, "p2", "burst"), "BS45-025-e4(Lv1不動): バーストを封じない")
}

// =========================================================================
// 7. BS45-038 クロコアイト・リザード（e1 ブロック時BP+3000＋任意で創界神1コア支払い→BP+10000＆回復）
// =========================================================================
console.log("=== 7. BS45-038 クロコアイト・リザード ===")
{
    const baseLv1 = getCard(C038).levels[0]!.bp

    // 動く: 創界神にコアあり → 1コア支払ってBP+13000かつ回復
    const s1 = game("bs45-038-ok")
    s1.turnPlayer = "p2"
    s1.phase = "attack"
    const atk = putSpirit(s1, "p2", VANILLA, 1)
    const blk = putSpirit(s1, "p1", C038, 1) // Lv1
    const gw = putNexus(s1, "p1", GW_WHITE, 2)
    ok(handleAction(s1, "p2", { type: "attack", instanceId: atk.instanceId }), "相手アタック宣言")
    ok(handleAction(s1, "p1", { type: "pass" }), "防御フラッシュパス")
    ok(handleAction(s1, "p2", { type: "pass" }), "攻撃フラッシュパス")
    ok(handleAction(s1, "p1", { type: "block", instanceId: blk.instanceId }), "BS45-038でブロック")
    assert(gw.cores === 1, `BS45-038-e1: 創界神コア1個をボイドへ (cores=${gw.cores})`)
    assert(effectiveBp(s1, "p1", blk) === baseLv1 + 13000, `BS45-038-e1: BP+3000+10000 (bp=${effectiveBp(s1, "p1", blk)})`)
    assert(blk.isRested === false, "BS45-038-e1: 自身が回復する")

    // 動かない（コア不足）: 創界神コア0 → BP+3000のみで+10000も回復もしない
    const s0 = game("bs45-038-nocore")
    s0.turnPlayer = "p2"
    s0.phase = "attack"
    const atk0 = putSpirit(s0, "p2", VANILLA, 1)
    const blk0 = putSpirit(s0, "p1", C038, 1) // Lv1
    putNexus(s0, "p1", GW_WHITE, 0)
    ok(handleAction(s0, "p2", { type: "attack", instanceId: atk0.instanceId }), "相手アタック宣言")
    ok(handleAction(s0, "p1", { type: "pass" }), "防御フラッシュパス")
    ok(handleAction(s0, "p2", { type: "pass" }), "攻撃フラッシュパス")
    ok(handleAction(s0, "p1", { type: "block", instanceId: blk0.instanceId }), "BS45-038でブロック")
    assert(effectiveBp(s0, "p1", blk0) === baseLv1 + 3000, `BS45-038-e1(コア不足): BP+3000のみ (bp=${effectiveBp(s0, "p1", blk0)})`)
    assert(blk0.isRested === true && s0.pendingChoice === null, "BS45-038-e1(コア不足): 回復せず選択待ちなし")
}

// =========================================================================
// 8. BS45-039 ガンバッテリー・セラス（e1 自分アタック開始時コスト4以下バウンス / e2 Lv2ボイドからコア増加時相手ネクサスデッキ上）
// =========================================================================
console.log("=== 8. BS45-039 ガンバッテリー・セラス ===")
{
    // e1: 自分アタックステップ開始時にコスト4以下をバウンス（コスト9は残る）
    const s1 = game("bs45-039-e1")
    putSpirit(s1, "p1", C039, 1)
    const oppBig = putSpirit(s1, "p2", HIGH_BP, 1) // コスト9（先頭に配置）
    const oppSmall = putSpirit(s1, "p2", VANILLA, 1) // コスト1
    ok(handleAction(s1, "p1", { type: "nextPhase" }), "アタックステップへ")
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "BS45-039-e1: コスト4以下を手札に戻した")
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "BS45-039-e1: コスト5以上は戻さない")

    // e2 動く: Lv2、自分ターンにボイドからコア増加 → 相手ネクサスをデッキ上へ
    const s2 = game("bs45-039-e2")
    const me2 = putSpirit(s2, "p1", C039, 3) // Lv2
    putNexus(s2, "p2", NEXUS_NORMAL, 0)
    resolveAction(s2, "p1", me2, { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 })
    assert(s2.players.p2.field.nexuses.length === 0 && s2.players.p2.deck[0] === NEXUS_NORMAL, "BS45-039-e2: ボイドからコア増加で相手ネクサスをデッキ上へ")

    // e2 動かない: Lv1では不発
    const s2b = game("bs45-039-e2-lv1")
    const me2b = putSpirit(s2b, "p1", C039, 1) // Lv1
    putNexus(s2b, "p2", NEXUS_NORMAL, 0)
    resolveAction(s2b, "p1", me2b, { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 })
    assert(s2b.players.p2.field.nexuses.length === 1 && s2b.pendingChoice === null, "BS45-039-e2(Lv1不動): ネクサスは戻らない")
}

// =========================================================================
// 9. BS45-044 蛙女神ヘケロット（e1 召喚時トラッシュのエジット創界神を回収）
// =========================================================================
console.log("=== 9. BS45-044 蛙女神ヘケロット ===")
{
    const s1 = game("bs45-044-e1")
    s1.players.p1.trashCards = [GW_RED, GW_PURPLE] // 先頭にオリン創界神、後ろにエジット創界神
    summonHand(s1, "p1", C044, 1)
    assert(s1.players.p1.hand.includes(GW_PURPLE), "BS45-044-e1: エジット創界神を回収")
    assert(!s1.players.p1.hand.includes(GW_RED), "BS45-044-e1: オリン創界神は回収しない")
}

// =========================================================================
// 10. BS45-047 ゴッドシーカー エジットの天使メヘトエル（e1 召喚時3枚 / e2 破壊時3枚 / e3 無償召喚禁止）
// =========================================================================
console.log("=== 10. BS45-047 ゴッドシーカー エジットの天使メヘトエル ===")
{
    const s1 = game("bs45-047-e1")
    s1.players.p1.deck = [VANILLA, D_ISIS, C050, ...s1.players.p1.deck]
    summonHand(s1, "p1", C047, 1)
    assert(s1.players.p1.hand.includes(D_ISIS) && s1.players.p1.hand.includes(C050), "BS45-047-e1: 創界神イシスと黄の界渡スピリットを回収")

    const s2 = game("bs45-047-e2")
    const me2 = putSpirit(s2, "p1", C047, 1)
    s2.players.p1.deck = [VANILLA, D_ISIS, C050, ...s2.players.p1.deck]
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.includes(D_ISIS) && s2.players.p1.hand.includes(C050), "BS45-047-e2: 破壊時にも回収")

    const s3 = game("bs45-047-e3")
    putSpirit(s3, "p1", C047, 1)
    assert(summonDenial(s3, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) !== null, "BS45-047-e3: 効果での無償召喚は禁止")
    assert(summonDenial(s3, { pid: "p2", cardId: BURST_SPIRIT, from: "burst", cause: "effect", viaBurstAction: true }) === null, "BS45-047-e3: バースト召喚は許可")
}

// =========================================================================
// 11. BS45-048 不思議王国 白の王（e1 メインアクセル1ドロー / e2 召喚時相手創界神1コアボイド / e3 Lv3相手破壊時1ドロー）
// =========================================================================
console.log("=== 11. BS45-048 不思議王国 白の王 ===")
{
    // e1: アクセル（コスト4・軽減2）で1ドローして手元へ
    const s1 = game("bs45-048-e1")
    s1.players.p1.hand = [C048]
    ok(handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS45-048-e1" }), "BS45-048-e1: アクセル発動")
    assert(s1.players.p1.hand.length === 1 && s1.players.p1.tegamoto.includes(C048), "BS45-048-e1: 1ドローして手元へ置かれる")

    // e2: 召喚時 相手創界神1コアをボイドへ
    const s2 = game("bs45-048-e2")
    const oppGw = putNexus(s2, "p2", GW_RED, 2)
    summonHand(s2, "p1", C048, 1)
    assert(oppGw.cores === 1, `BS45-048-e2: 相手創界神のコア1個をボイドへ (cores=${oppGw.cores})`)

    // e3: Lv3相手破壊時1ドロー（Lv1では引かない）
    const s3 = game("bs45-048-e3")
    const me3 = putSpirit(s3, "p1", C048, 4) // Lv3
    destroySpirit(s3, "p1", me3.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s3.players.p1.hand.length === 1, "BS45-048-e3: Lv3相手破壊時に1ドロー")

    const s3b = game("bs45-048-e3-lv1")
    const me3b = putSpirit(s3b, "p1", C048, 1) // Lv1
    destroySpirit(s3b, "p1", me3b.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s3b.players.p1.hand.length === 0 && s3b.pendingChoice === null, "BS45-048-e3(Lv1不動): ドローしない")
}

// =========================================================================
// 12. BS45-049 エジットの天使ハビエル（e1 トラッシュ全耐性 / e2 召喚時黄1色創界神+1コア / e3 Lv2-3ライフ5以下アタック時）
// =========================================================================
console.log("=== 12. BS45-049 エジットの天使ハビエル ===")
{
    // e1: トラッシュにあるこのカードは一切の効果を受けない（自分回収・相手除外ともに効かない）
    const s1 = game("bs45-049-e1")
    s1.players.p1.trashCards = [C049]
    resolveAction(s1, "p1", null, { type: "moveCards", from: "trash", dest: "hand", pick: { cardType: "spirit" }, count: 1 })
    assert(s1.players.p1.trashCards.includes(C049) && !s1.players.p1.hand.includes(C049), "BS45-049-e1: 自分の効果でもトラッシュから回収されない")
    resolveAction(s1, "p2", null, { type: "moveCards", from: "trash", side: "opponent", dest: "exMark", pick: { cardType: "spirit" }, count: 1 })
    assert(s1.players.p1.trashCards.includes(C049), "BS45-049-e1: 相手の効果でもトラッシュから除外されない")

    // e2: 召喚時 ボイドからコア1個を黄1色創界神へ（赤1色創界神には置かない）
    const s2 = game("bs45-049-e2")
    const gwOther = putNexus(s2, "p1", GW_RED, 0)
    const gwY = putNexus(s2, "p1", D_ISIS, 0)
    summonHand(s2, "p1", C049, 1)
    assert(gwY.cores === 1 && gwOther.cores === 0, `BS45-049-e2: 黄1色創界神に1個置く (isis=${gwY.cores}, red=${gwOther.cores})`)

    // e3 動く: Lv2、ライフ5以下アタック時、トラッシュのソウルコア以外1個をライフへ→相手スピリット1体疲労
    const s3 = game("bs45-049-e3")
    const me3 = putSpirit(s3, "p1", C049, 2) // Lv2
    const opp3 = putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.life = 4
    s3.players.p1.trashCores = 2
    startAttack(s3, "p1", me3.instanceId)
    assert(s3.players.p1.life === 5 && s3.players.p1.trashCores === 1, "BS45-049-e3: トラッシュのコア1個をライフへ")
    assert(opp3.isRested === true, "BS45-049-e3: ライフに置いたので相手スピリット1体を疲労")

    // e3 動かない: ライフ6以上では不発
    const s3b = game("bs45-049-e3-life6")
    const me3b = putSpirit(s3b, "p1", C049, 2)
    const opp3b = putSpirit(s3b, "p2", VANILLA, 1)
    s3b.players.p1.life = 6
    s3b.players.p1.trashCores = 2
    startAttack(s3b, "p1", me3b.instanceId)
    assert(s3b.players.p1.life === 6 && opp3b.isRested === false && s3b.pendingChoice === null, "BS45-049-e3(不動): ライフ6ではライフ増加も疲労もしない")
}

// =========================================================================
// 13. BS45-050 ペンタン皇帝 ～エジット放浪中～（e1 アタック時創界神1コア支払い→1ドロー）
// =========================================================================
console.log("=== 13. BS45-050 ペンタン皇帝 ～エジット放浪中～ ===")
{
    // 動く: 創界神コア2→1で1ドロー
    const s1 = game("bs45-050-ok")
    const me = putSpirit(s1, "p1", C050, 1)
    const gw = putNexus(s1, "p1", GW_RED, 2)
    startAttack(s1, "p1", me.instanceId)
    assert(gw.cores === 1 && s1.players.p1.hand.length === 1, "BS45-050-e1: 創界神コア1個をボイドへ送り1ドロー")

    // 動かない（コア不足）: 創界神コア0ではドローしない
    const s0 = game("bs45-050-nocore")
    const me0 = putSpirit(s0, "p1", C050, 1)
    putNexus(s0, "p1", GW_RED, 0)
    startAttack(s0, "p1", me0.instanceId)
    finishFlashAndBattle(s0, "p2", "p1")
    assert(s0.battle === null && s0.pendingChoice === null, "BS45-050-e1(コア不足): バトル解決済み・選択待ちなし")
    assert(s0.players.p1.hand.length === 0, "BS45-050-e1(コア不足): コア不足ならドローもしない")
}

// =========================================================================
// 14. BS45-052 聖牛アピス（e1 アタック時ライフor黄1色創界神1コアボイド→相手全体BP-6000破壊 / e2 Lv3相手破壊時召喚）
// =========================================================================
console.log("=== 14. BS45-052 聖牛アピス ===")
{
    // e1 動く（黄1色創界神支払い）: 相手BP<=6000破壊、BP10000残存
    const s1 = game("bs45-052-e1-gw", true)
    const me = putSpirit(s1, "p1", C052, 1)
    const gw = putNexus(s1, "p1", D_ISIS, 2)
    const oppLow = putSpirit(s1, "p2", VANILLA, 1) // BP1000
    const oppHigh = putSpirit(s1, "p2", HIGH_BP, 1) // BP10000
    startAttack(s1, "p1", me.instanceId)
    assert(s1.pendingChoice?.options !== undefined, "BS45-052-e1: 支払い選択肢が出る")
    for (let i = 0; i < 6 && s1.pendingChoice; i++) {
        const pc = s1.pendingChoice
        if (pc.candidates && pc.candidates.length > 0) {
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "支払い対象創界神を選択")
        } else if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o.includes("創界神")) ?? pc.options.find((o) => !o.includes("しない")) ?? pc.options[0]!
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", option: pick }), "黄1色創界神支払いを選択")
        } else {
            break
        }
    }
    assert(gw.cores === 1, `BS45-052-e1: 黄1色創界神のコア1個をボイドへ (cores=${gw.cores})`)
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "BS45-052-e1: BP0になった相手を破壊")
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === oppHigh.instanceId), "BS45-052-e1: BPが残る相手は破壊されない")

    // e1 動かない（任意を断る / 創界神コア0時は創界神選択肢が出ない）
    const s0 = game("bs45-052-e1-decline", true)
    const me0 = putSpirit(s0, "p1", C052, 1)
    putNexus(s0, "p1", D_ISIS, 0)
    const opp0 = putSpirit(s0, "p2", VANILLA, 1)
    startAttack(s0, "p1", me0.instanceId)
    assert(s0.pendingChoice?.options !== undefined, "BS45-052-e1(コア0): 支払い選択肢が出る")
    assert(!s0.pendingChoice!.options!.some((o) => o.includes("創界神")), "BS45-052-e1(コア0): コア0の創界神は選べない")
    const declineOpt = s0.pendingChoice!.options!.find((o) => o.includes("しない"))!
    ok(handleAction(s0, "p1", { type: "resolveChoice", option: declineOpt }), "支払わないを選択")
    assert(s0.players.p2.field.spirits.some((x) => x.instanceId === opp0.instanceId) && s0.pendingChoice === null, "BS45-052-e1(不払い): 相手は破壊されず選択待ちなし")

    // e2 動く: Lv3相手破壊時、手札のコスト4/6/8天霊・想獣(BS45-054 コスト6天霊)を1コスト召喚
    const s2 = game("bs45-052-e2")
    const me2 = putSpirit(s2, "p1", C052, 4) // Lv3
    s2.players.p1.hand = [TENREI_3, TENREI_6] // 先頭にコスト3(非対象)、後ろにコスト6(対象)
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === TENREI_6), "BS45-052-e2: コスト6天霊を1コスト召喚")
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === TENREI_3), "BS45-052-e2: コスト3天霊は対象外")
}

// =========================================================================
// 15. BS45-057 サガン・ゴレム（e1 メインステップ造兵召喚時青シンボル追加 / e2 Lv2アタック時青創界神1コア→3枚破棄）
// =========================================================================
console.log("=== 15. BS45-057 サガン・ゴレム ===")
{
    // e1: 自分のメインステップで造兵スピリット召喚時に青シンボル追加（軽減が1増える）
    const s1 = game("bs45-057-e1")
    putSpirit(s1, "p1", C057, 1) // 自身の青1 + e1の青1 = 青2軽減 → BS45-065(コスト6・青軽減3)がコスト4
    assert(effectiveCost(s1, "p1", getCard(ZOHEI_6)) === 4, `BS45-057-e1: 造兵召喚時に青シンボル追加 (cost=${effectiveCost(s1, "p1", getCard(ZOHEI_6))})`)

    // e2 動く: Lv2アタック時 青の創界神1コア→相手デッキ3枚破棄
    const s2 = game("bs45-057-e2")
    const me2 = putSpirit(s2, "p1", C057, 4) // Lv2
    const gwB = putNexus(s2, "p1", D_SETH, 2)
    const deckBefore = s2.players.p2.deck.length
    startAttack(s2, "p1", me2.instanceId)
    assert(gwB.cores === 1 && s2.players.p2.deck.length === deckBefore - 3, "BS45-057-e2: 青創界神1コア支払いで相手デッキ3枚破棄")

    // e2 動かない（コア不足）: 青創界神コア0ではデッキ破棄しない
    const s2b = game("bs45-057-e2-nocore")
    const me2b = putSpirit(s2b, "p1", C057, 4) // Lv2
    putNexus(s2b, "p1", D_SETH, 0)
    const deckBefore0 = s2b.players.p2.deck.length
    startAttack(s2b, "p1", me2b.instanceId)
    finishFlashAndBattle(s2b, "p2", "p1")
    assert(s2b.battle === null && s2b.pendingChoice === null, "BS45-057-e2(コア不足): バトル解決済み")
    assert(s2b.players.p2.deck.length === deckBefore0, "BS45-057-e2(コア不足): コア不足ならデッキ破棄もしない")
}

// =========================================================================
// 16. BS45-059 ゴッドシーカー 砂海祈祷士ケルドマンド（e1 召喚時4枚 / e2 破壊時4枚 / e3 無償召喚禁止）
// =========================================================================
console.log("=== 16. BS45-059 ゴッドシーカー 砂海祈祷士ケルドマンド ===")
{
    const BLUE_KAIWATARI = "BS45-076" // 砂海王子ナミルネス（青・界渡アルティメット）
    const s1 = game("bs45-059-e1")
    s1.players.p1.deck = [VANILLA, D_SETH, BLUE_KAIWATARI, VANILLA, ...s1.players.p1.deck]
    summonHand(s1, "p1", C059, 1)
    assert(s1.players.p1.hand.includes(D_SETH) && s1.players.p1.hand.includes(BLUE_KAIWATARI), "BS45-059-e1: 創界神セトと青の界渡アルティメットを回収")

    const s2 = game("bs45-059-e2")
    const me2 = putSpirit(s2, "p1", C059, 1)
    s2.players.p1.deck = [VANILLA, D_SETH, BLUE_KAIWATARI, VANILLA, ...s2.players.p1.deck]
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.hand.includes(D_SETH) && s2.players.p1.hand.includes(BLUE_KAIWATARI), "BS45-059-e2: 破壊時にも回収")

    const s3 = game("bs45-059-e3")
    putSpirit(s3, "p1", C059, 1)
    assert(summonDenial(s3, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) !== null, "BS45-059-e3: 効果での無償召喚は禁止")
    assert(summonDenial(s3, { pid: "p2", cardId: BURST_SPIRIT, from: "burst", cause: "effect", viaBurstAction: true }) === null, "BS45-059-e3: バースト召喚は許可")
}

// =========================================================================
// 17. BS45-069 バイナリースタードラゴン（召喚条件星竜 / e1 Lv3-5アタック時破壊→赤1色創界神+1コア / e2 Lv4-5 Uトリガー赤シンボル+1）
// =========================================================================
console.log("=== 17. BS45-069 バイナリースタードラゴン ===")
{
    // 召喚条件: 星竜なしで不可、星竜ありで可
    const sCond = game("bs45-069-cond")
    sCond.players.p1.hand = [C069]
    assert(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "BS45-069: 星竜スピリットなしでは召喚できない")
    putSpirit(sCond, "p1", APOLLO_WURM, 1)
    ok(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }), "BS45-069: 星竜スピリットありで召喚できる")

    // e1 + e2 動く: Lv4アタック時 BP10000以下破壊→赤1色創界神+1コア & Uトリガーヒット→赤シンボル追加
    const s1 = game("bs45-069-e1-e2")
    const me = putUltimate(s1, "p1", C069, 3) // Lv4
    const gwR = putNexus(s1, "p1", GW_RED, 0)
    const opp = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p2.deck[0] = VANILLA // コスト1 < 6 でUトリガーヒット
    startAttack(s1, "p1", me.instanceId)
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "BS45-069-e1: BP10000以下を破壊")
    assert(gwR.cores === 1, `BS45-069-e1: 破壊したので赤1色創界神にコア+1 (cores=${gwR.cores})`)
    assert(instanceSymbolMarks(me).includes("red"), "BS45-069-e2: Uトリガーヒットで赤シンボル追加")

    // e1 動かない（破壊対象なし）: 創界神にコアは増えない
    const s1b = game("bs45-069-e1-nodestroy")
    const meb = putUltimate(s1b, "p1", C069, 1) // Lv3
    const gwRb = putNexus(s1b, "p1", GW_RED, 0)
    startAttack(s1b, "p1", meb.instanceId)
    assert(gwRb.cores === 0 && s1b.pendingChoice === null, "BS45-069-e1(対象なし): 破壊しなければ創界神にコアを置かない")
}

// =========================================================================
// 18. BS45-070 蛇神アペプ・コブラ（召喚条件妖蛇 / e1 Lv3-4 Uトリガーランダムハンデス / e2 Lv4紫1色創界神1コア→相手創界神2コアボイド）
// =========================================================================
console.log("=== 18. BS45-070 蛇神アペプ・コブラ ===")
{
    // 召喚条件: 妖蛇なし不可・あり可
    const sCond = game("bs45-070-cond")
    sCond.players.p1.hand = [C070]
    assert(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "BS45-070: 妖蛇スピリットなしでは召喚できない")
    putSpirit(sCond, "p1", C013, 1)
    ok(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }), "BS45-070: 妖蛇スピリットありで召喚できる")

    // e1 + e2 動く: Lv4アタック時 Uトリガーヒット→相手手札1枚破棄 & 紫1色創界神1コア支払い→相手創界神2コアボイド
    const s1 = game("bs45-070-ok")
    const me = putUltimate(s1, "p1", C070, 4) // Lv4
    const gwP = putNexus(s1, "p1", GW_PURPLE, 2)
    const oppGw = putNexus(s1, "p2", GW_RED, 3)
    s1.players.p2.hand = [VANILLA, VANILLA]
    s1.players.p2.deck[0] = VANILLA // コスト1 < 6 でヒット
    startAttack(s1, "p1", me.instanceId)
    assert(s1.players.p2.hand.length === 1, "BS45-070-e1: Uトリガーヒットで相手手札1枚破棄")
    assert(gwP.cores === 1 && oppGw.cores === 1, `BS45-070-e2: 紫1色創界神1コア支払いで相手創界神2コアボイド (own=${gwP.cores}, opp=${oppGw.cores})`)

    // e2 動かない（コア不足）: 紫1色創界神コア0 → 相手創界神のコアは減らない
    const s0 = game("bs45-070-nocore")
    const me0 = putUltimate(s0, "p1", C070, 4) // Lv4
    putNexus(s0, "p1", GW_PURPLE, 0)
    const oppGw0 = putNexus(s0, "p2", GW_RED, 3)
    s0.players.p2.deck[0] = HIGH_BP // コスト9でUトリガー外れ
    startAttack(s0, "p1", me0.instanceId)
    finishFlashAndBattle(s0, "p2", "p1")
    assert(s0.battle === null && s0.pendingChoice === null, "BS45-070-e2(コア不足): バトル解決済み")
    assert(oppGw0.cores === 3, "BS45-070-e2(コア不足): コア不足なら相手創界神のコアも減らない")
}

// =========================================================================
// 19. BS45-071 スノーゴースト・レオパルド（召喚条件剣獣 / e1 手札相手耐性 Q19485 / e2 択一コアor重疲労 / e3 Lv4-5疲労バウンス）
// =========================================================================
console.log("=== 19. BS45-071 スノーゴースト・レオパルド ===")
{
    // 召喚条件: 剣獣なし不可・あり可
    const sCond = game("bs45-071-cond")
    sCond.players.p1.hand = [C071]
    assert(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "BS45-071: 剣獣スピリットなしでは召喚できない")
    putSpirit(sCond, "p1", KENJU, 1)
    ok(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }), "BS45-071: 剣獣スピリットありで召喚できる")

    // e1 (Q19485): 手札にある間は相手の効果で破棄されない／自分の効果では破棄される（対照として通常カードは相手効果で破棄される）
    const s1 = game("bs45-071-q19485")
    s1.players.p1.hand = [C071, VANILLA]
    resolveAction(s1, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 2 })
    assert(s1.players.p1.hand.includes(C071) && !s1.players.p1.hand.includes(VANILLA) && s1.pendingChoice === null, "BS45-071-e1(Q19485): 相手の効果ではBS45-071は破棄されず通常カードだけ破棄される")
    resolveAction(s1, "p1", null, { type: "discard", from: "hand", side: "own", count: 1 })
    assert(!s1.players.p1.hand.includes(C071) && s1.players.p1.trashCards.includes(C071), "BS45-071-e1(対): 自分の効果では手札から破棄される")

    // e2 (択一: コアブースト側) & e3 (Lv4疲労スピリットをデッキ下へ)
    const s2 = game("bs45-071-e2-e3", true)
    const me2 = putUltimate(s2, "p1", C071, 3) // Lv4
    const gwG = putNexus(s2, "p1", D_HERMES, 0)
    const oppRested = putSpirit(s2, "p2", VANILLA, 1)
    oppRested.isRested = true
    startAttack(s2, "p1", me2.instanceId)
    for (let i = 0; i < 10 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        if (pc.orderPick && pc.orderPick.keys.length > 0) {
            ok(handleAction(s2, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys }), "BS45-071 同時誘発順")
        } else if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o.includes("コア")) ?? pc.options[0]!
            ok(handleAction(s2, pc.pid, { type: "resolveChoice", option: pick }), "BS45-071-e2 コア側を選択")
        } else if (pc.candidates && pc.candidates.length > 0) {
            const gwCand = pc.candidates.find((id) => id === gwG.instanceId) ?? pc.candidates[0]!
            ok(handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: gwCand }), "BS45-071 対象選択")
        } else {
            break
        }
    }
    assert(gwG.cores === 1, `BS45-071-e2(コア側): 緑1色創界神にコア+1 (cores=${gwG.cores})`)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "BS45-071-e3: 疲労状態の相手スピリットをデッキ下へ")

    // e2 (択一: 重疲労側)
    const s2b = game("bs45-071-e2-heavy", true)
    const me2b = putUltimate(s2b, "p1", C071, 1) // Lv3（e3なし）
    const oppFresh = putSpirit(s2b, "p2", VANILLA, 1)
    startAttack(s2b, "p1", me2b.instanceId)
    const heavyOpt = s2b.pendingChoice!.options!.find((o) => o.includes("重疲労"))!
    ok(handleAction(s2b, "p1", { type: "resolveChoice", option: heavyOpt }), "BS45-071-e2 重疲労側を選択")
    assert(oppFresh.isRested === true && oppFresh.heavyRested === true, "BS45-071-e2(重疲労側): 相手スピリットを重疲労させた")
}

// =========================================================================
// 20. BS45-074 エジットの天使サリファエル（召喚条件ライフ6以下 / e1 召喚時BP-5000破壊 / e2 アタック時同上 / e3 Lv4-5ライフor黄1色創界神→下から1ドロー）
// =========================================================================
console.log("=== 20. BS45-074 エジットの天使サリファエル ===")
{
    // 召喚条件: ライフ7で不可、ライフ5で可
    const sCond = game("bs45-074-cond")
    sCond.players.p1.life = 7
    sCond.players.p1.hand = [C074]
    assert(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }) !== null, "BS45-074: ライフ7では召喚できない")
    sCond.players.p1.life = 5
    const oppSummon = putSpirit(sCond, "p2", VANILLA, 1) // BP1000
    ok(handleAction(sCond, "p1", { type: "summon", handIndex: 0, cores: 1 }), "BS45-074: ライフ5で召喚できる")
    assert(!sCond.players.p2.field.spirits.some((x) => x.instanceId === oppSummon.instanceId), "BS45-074-e1: 召喚時BP-5000で破壊")

    // e2 + e3 動く: Lv4アタック時 BP-5000破壊 & 黄1色創界神1コア支払い→デッキ下から1ドロー
    const s1 = game("bs45-074-e2-e3", true)
    const me = putUltimate(s1, "p1", C074, 3) // Lv4
    const gwY = putNexus(s1, "p1", D_ISIS, 2)
    const opp = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.deck[s1.players.p1.deck.length - 1] = TENREI_6 // デッキの1番下に目印
    startAttack(s1, "p1", me.instanceId)
    for (let i = 0; i < 10 && s1.pendingChoice; i++) {
        const pc = s1.pendingChoice
        if (pc.orderPick && pc.orderPick.keys.length > 0) {
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys }), "BS45-074 同時誘発順")
        } else if (pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o.includes("創界神")) ?? pc.options[0]!
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", option: pick }), "BS45-074-e3 黄1色創界神支払いを選択")
        } else if (pc.candidates && pc.candidates.length > 0) {
            ok(handleAction(s1, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), "BS45-074 対象選択")
        } else {
            break
        }
    }
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "BS45-074-e2: アタック時BP-5000で破壊")
    assert(gwY.cores === 1 && s1.players.p1.hand.includes(TENREI_6), "BS45-074-e3: 黄1色創界神1コア支払いでデッキ下から1ドロー")

    // e3 動かない（任意を断る / コア0の創界神は選べない）
    const s0 = game("bs45-074-e3-decline", true)
    const me0 = putUltimate(s0, "p1", C074, 3) // Lv4
    putNexus(s0, "p1", D_ISIS, 0)
    startAttack(s0, "p1", me0.instanceId)
    for (let i = 0; i < 10 && s0.pendingChoice; i++) {
        const pc = s0.pendingChoice
        if (pc.orderPick && pc.orderPick.keys.length > 0) {
            ok(handleAction(s0, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys }), "BS45-074(不払い) 順")
        } else if (pc.options && pc.options.length > 0) {
            assert(!pc.options.some((o) => o.includes("創界神")), "BS45-074-e3(コア0): コア0の創界神は選べない")
            const declineOpt = pc.options.find((o) => o.includes("しない"))!
            ok(handleAction(s0, pc.pid, { type: "resolveChoice", option: declineOpt }), "BS45-074-e3 支払わないを選択")
        } else {
            break
        }
    }
    assert(s0.players.p1.hand.length === 0 && s0.pendingChoice === null, "BS45-074-e3(不払い): ドローせず選択待ちなし")
}

console.log("すべてのチェックに合格しました 🎉（part2033）")
