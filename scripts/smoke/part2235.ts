// smoke パート2235（CB10 u03：CB10-049〜052・054〜058・061〜063・072 の全効果エントリ検証。CB10-060 は部品不足のため除外）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instColors } from "../../shared/rules/level"
import { instanceSymbolColors, symbolUnitsForInstance } from "../../shared/rules/symbols"
import { burstActivationForbidden } from "../../shared/rules/constraints"
import { kourinCheck } from "../../shared/rules/kourin"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"

const C049 = "CB10-049" // 仮面ライダーゼロワン フリージングベアー（緑・コスト5）
const C050 = "CB10-050" // 仮面ライダーバルカン パンチングコング（緑・コスト5）
const C051 = "CB10-051" // 仮面ライダーゼロワン シャイニングホッパー（緑・コスト7）
const C052 = "CB10-052" // 仮面ライダーゼロワン ブレイキングマンモス（緑・コスト8）
const C054 = "CB10-054" // 仮面ライダーシザース（白・コスト3）
const C055 = "CB10-055" // 仮面ライダーガイ（白・コスト5）
const C056 = "CB10-056" // 仮面ライダーゾルダ（白・コスト5）
const C057 = "CB10-057" // 仮面ライダー斬月・真 メロンエナジーアームズ（白・コスト6）
const C058 = "CB10-058" // 仮面ライダー斬月 カチドキアームズ（白・コスト7）
const C061 = "CB10-061" // 仮面ライダー鎧武 ジンバーピーチアームズ（黄・コスト4）
const C062 = "CB10-062" // 仮面ライダー鎧武 ジンバーチェリーアームズ（黄・コスト6）
const C063 = "CB10-063" // 仮面ライダー鎧武 カチドキアームズ ［2］（黄・コスト7）
const C072 = "CB10-072" // ライズホッパー（緑・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・メイン2ドロー）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C049).name === "仮面ライダーゼロワン フリージングベアー" && getCard(C049).cost === 5, "CB10-049")
    assert(getCard(C050).name === "仮面ライダーバルカン パンチングコング" && getCard(C050).cost === 5, "CB10-050")
    assert(getCard(C051).name === "仮面ライダーゼロワン シャイニングホッパー" && getCard(C051).cost === 7, "CB10-051")
    assert(getCard(C052).name === "仮面ライダーゼロワン ブレイキングマンモス" && getCard(C052).cost === 8, "CB10-052")
    assert(getCard(C054).name === "仮面ライダーシザース" && getCard(C054).cost === 3, "CB10-054")
    assert(getCard(C055).name === "仮面ライダーガイ" && getCard(C055).cost === 5, "CB10-055")
    assert(getCard(C056).name === "仮面ライダーゾルダ" && getCard(C056).cost === 5, "CB10-056")
    assert(getCard(C057).name === "仮面ライダー斬月・真 メロンエナジーアームズ" && getCard(C057).cost === 6, "CB10-057")
    assert(getCard(C058).name === "仮面ライダー斬月 カチドキアームズ" && getCard(C058).cost === 7, "CB10-058")
    assert(getCard(C061).name === "仮面ライダー鎧武 ジンバーピーチアームズ" && getCard(C061).cost === 4, "CB10-061")
    assert(getCard(C062).name === "仮面ライダー鎧武 ジンバーチェリーアームズ" && getCard(C062).cost === 6, "CB10-062")
    assert(getCard(C063).deckName === "仮面ライダー鎧武 カチドキアームズ ［2］" && getCard(C063).cost === 7, "CB10-063")
    assert(getCard(C072).name === "ライズホッパー" && getCard(C072).type === "nexus" && getCard(C072).cost === 4, "CB10-072")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "DOUBLE_DRAW")
}

// テスト専用の補助カード（最後に必ず削除する）
const T_ULT = "TEST-U03-ULT"
const T_SP_BIG = "TEST-U03-BIG"
const T_SP_ZERO = "TEST-U03-BP0"
const T_SP_COST5 = "TEST-U03-C5"
const T_SP_RED_BOUNCE = "TEST-U03-RED-SP"
const T_MAG_DESTROY_RED = "TEST-U03-RED-MAG"
const T_MAG_DESTROY_WHITE = "TEST-U03-WHITE-MAG"
const T_MAG_HAND_DISCARD = "TEST-U03-HAND-DISCARD"
const T_MAG_BURST_DISCARD = "TEST-U03-BURST-DISCARD"
const T_RED_COST2 = "TEST-U03-RED-C2"
const T_YEL_COST2 = "TEST-U03-YEL-C2"
const T_KIWAMI = "TEST-U03-KIWAMI"
const FAKE_IDS = [
    T_ULT,
    T_SP_BIG,
    T_SP_ZERO,
    T_SP_COST5,
    T_SP_RED_BOUNCE,
    T_MAG_DESTROY_RED,
    T_MAG_DESTROY_WHITE,
    T_MAG_HAND_DISCARD,
    T_MAG_BURST_DISCARD,
    T_RED_COST2,
    T_YEL_COST2,
    T_KIWAMI,
]

CARD_DB.set(T_ULT, {
    ...getCard(VANILLA),
    cardId: T_ULT,
    name: "テストU",
    type: "ultimate",
    cost: 6,
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    effects: [],
} as never)
CARD_DB.set(T_SP_BIG, {
    ...getCard(VANILLA),
    cardId: T_SP_BIG,
    name: "テスト高BP",
    cost: 5,
    symbol: ["red", "red"],
    levels: [{ level: 1, cores: 1, bp: 12000 }],
    effects: [],
} as never)
CARD_DB.set(T_SP_ZERO, {
    ...getCard(VANILLA),
    cardId: T_SP_ZERO,
    name: "テストBP0",
    cost: 1,
    levels: [{ level: 1, cores: 1, bp: 0 }],
    effects: [],
} as never)
CARD_DB.set(T_SP_COST5, {
    ...getCard(VANILLA),
    cardId: T_SP_COST5,
    name: "テスト非仮面コスト5",
    cost: 5,
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    effects: [],
} as never)
CARD_DB.set(T_SP_RED_BOUNCE, {
    ...getCard(VANILLA),
    cardId: T_SP_RED_BOUNCE,
    name: "テスト破壊スピリット",
    cost: 0,
    reduction: [],
    colors: ["red"],
    symbol: ["red"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    effects: [
        {
            id: `${T_SP_RED_BOUNCE}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "destroy", count: 1 },
        },
    ],
} as never)
CARD_DB.set(T_MAG_DESTROY_RED, {
    ...getCard(DOUBLE_DRAW),
    cardId: T_MAG_DESTROY_RED,
    name: "テスト赤破壊マジック",
    cost: 0,
    reduction: [],
    colors: ["red"],
    effects: [
        {
            id: `${T_MAG_DESTROY_RED}-e1`,
            kind: "magic",
            timing: "main",
            action: { type: "destroy", all: true },
        },
    ],
} as never)
CARD_DB.set(T_MAG_DESTROY_WHITE, {
    ...getCard(DOUBLE_DRAW),
    cardId: T_MAG_DESTROY_WHITE,
    name: "テスト白破壊マジック",
    cost: 0,
    reduction: [],
    colors: ["white"],
    effects: [
        {
            id: `${T_MAG_DESTROY_WHITE}-e1`,
            kind: "magic",
            timing: "main",
            action: { type: "destroy", count: 1 },
        },
    ],
} as never)
CARD_DB.set(T_MAG_HAND_DISCARD, {
    ...getCard(DOUBLE_DRAW),
    cardId: T_MAG_HAND_DISCARD,
    name: "テスト手札破棄",
    cost: 0,
    reduction: [],
    colors: ["purple"],
    effects: [
        {
            id: `${T_MAG_HAND_DISCARD}-e1`,
            kind: "magic",
            timing: "main",
            action: { type: "discard", from: "hand", side: "opponent", count: 1 },
        },
    ],
} as never)
CARD_DB.set(T_MAG_BURST_DISCARD, {
    ...getCard(DOUBLE_DRAW),
    cardId: T_MAG_BURST_DISCARD,
    name: "テストバースト破棄",
    cost: 0,
    reduction: [],
    colors: ["red"],
    effects: [
        {
            id: `${T_MAG_BURST_DISCARD}-e1`,
            kind: "magic",
            timing: "main",
            action: { type: "discard", from: "burst", side: "opponent", count: 1 },
        },
    ],
} as never)
CARD_DB.set(T_RED_COST2, {
    ...getCard(VANILLA),
    cardId: T_RED_COST2,
    name: "テスト赤軽減確認",
    cost: 2,
    colors: ["red"],
    reduction: ["red"],
    symbol: ["red"],
    effects: [],
} as never)
CARD_DB.set(T_YEL_COST2, {
    ...getCard(VANILLA),
    cardId: T_YEL_COST2,
    name: "テスト黄軽減確認",
    cost: 2,
    colors: ["yellow"],
    reduction: ["yellow"],
    symbol: ["yellow"],
    effects: [],
} as never)
CARD_DB.set(T_KIWAMI, {
    ...getCard(C061),
    cardId: T_KIWAMI,
    name: "仮面ライダー鎧武 極アームズ",
    cost: 10,
    effects: [
        {
            id: `${T_KIWAMI}-e1`,
            kind: "handActivated",
            keyword: "change",
            timing: "flash",
            cost: { pay: 6, reduction: ["yellow"] },
            asSpiritEffect: true,
            action: {
                type: "change",
                then: { type: "draw", count: 1 },
                swap: { filter: { family: "仮面", cost: { max: 7 } }, state: "refreshed" },
            },
        },
    ],
} as never)

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterBattleFlash(s: GameState, atkId: string): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atkId }) === null, "アタック宣言")
    // フラッシュ優先権は防御側(p2)からなので1回パスして p1 へ
    if (s.isFlashTiming && s.priorityPlayer === "p2") {
        assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    }
}

try {
    console.log("=== 1. CB10-049 フリージングベアー（チェンジ重疲労＋アタック時疲労バウンス） ===")
    {
        // e1: 相手アルティメットを重疲労させ、コスト6以下の仮面スピリットと回復状態で入れ替える
        const s = game("049-e1-ok")
        const ally = put(s, "p1", C057, 1) // 仮面・コスト6
        ally.isRested = true
        const oppUlt = put(s, "p2", T_ULT, 1)
        const atk = put(s, "p1", VANILLA, 1)
        s.players.p1.hand = [C049]
        enterBattleFlash(s, atk.instanceId)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-049-e1" }) === null, "049-e1 使用成立")
        assert(oppUlt.heavyRested === true, "049-e1: 相手アルティメットを重疲労")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C049 && !x.isRested), "049-e1: コスト6以下仮面と回復状態で入れ替え")
        assert(s.players.p1.hand.includes(C057), "049-e1: 元のスピリットが手札に戻る")
        assert(s.players.p1.trashCards.length === 0, "049-e1: 入れ替え時は破棄しない")

        // e1 負例: 入れ替え先がコスト7の仮面しか無いときは破棄
        const s2 = game("049-e1-ng")
        put(s2, "p1", C058, 1) // 仮面・コスト7（対象外）
        const atk2 = put(s2, "p1", VANILLA, 1)
        const oppSp = put(s2, "p2", VANILLA, 1)
        s2.players.p1.hand = [C049]
        enterBattleFlash(s2, atk2.instanceId)
        assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-049-e1" }) === null, "049-e1 破棄成立")
        assert(oppSp.heavyRested === true, "049-e1: 相手スピリット重疲労")
        assert(s2.players.p1.trashCards.includes(C049), "049-e1: 対象外のみなら破棄")

        // e2: Lv2アタック時、疲労状態の相手スピリットをデッキ下へ
        const s3 = game("049-e2-ok")
        const me = put(s3, "p1", C049, 3) // Lv2
        const oppRested = put(s3, "p2", T_SP_BIG, 1)
        oppRested.isRested = true
        assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s3, "p1", { type: "attack", instanceId: me.instanceId }) === null, "049 Lv2 アタック")
        assert(s3.players.p2.field.spirits.length === 0, "049-e2: 疲労相手スピリットが場から消える")
        assert(s3.players.p2.deck[s3.players.p2.deck.length - 1] === T_SP_BIG, "049-e2: デッキの下へ戻った")

        // e2 負例: Lv1／回復状態の相手は戻らない
        const s4 = game("049-e2-ng")
        const meLv1 = put(s4, "p1", C049, 1) // Lv1
        const oppActive = put(s4, "p2", T_SP_BIG, 1)
        oppActive.isRested = true
        assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s4, "p1", { type: "attack", instanceId: meLv1.instanceId }) === null, "049 Lv1 アタック")
        assert(s4.players.p2.field.spirits.length === 1, "049-e2: Lv1 では戻らない")

        const s5 = game("049-e2-active")
        const meLv2 = put(s5, "p1", C049, 3) // Lv2
        put(s5, "p2", T_SP_BIG, 1) // 回復状態
        assert(handleAction(s5, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s5, "p1", { type: "attack", instanceId: meLv2.instanceId }) === null, "049 Lv2 アタック(回復相手)")
        assert(s5.players.p2.field.spirits.length === 1, "049-e2: 回復状態の相手は戻らない")
    }

    console.log("=== 2. CB10-050 パンチングコング（チェンジBP+3000＋アタック時ライフ貫通） ===")
    {
        // e1: バトル中、アタック中の自分スピリットを BP+3000 して入れ替え
        const s = game("050-e1-ok")
        const atk = put(s, "p1", C054, 1) // 仮面・コスト3・BP3000
        s.players.p1.hand = [C050]
        enterBattleFlash(s, atk.instanceId)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-050-e1" }) === null, "050-e1 使用成立")
        const swapped = s.players.p1.field.spirits.find((x) => x.cardId === C050)!
        assert(swapped !== undefined, "050-e1: 入れ替え成立")
        assert(effectiveBp(s, "p1", swapped) === 6000 + 3000, "050-e1: バトル中スピリットに BP+3000 が引き継がれている")

        // e2: Lv2 アタックでライフを減らすと追加で1点リザーブへ
        const s2 = game("050-e2-ok")
        const me = put(s2, "p1", C050, 3) // Lv2
        enterBattleFlash(s2, me.instanceId)
        assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1 パス")
        assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s2.players.p2.life === 3, "050-e2: ライフ 5 → 3（通常1＋効果1）")

        // e2 負例: Lv1 では追加減少しない
        const s3 = game("050-e2-ng")
        const meLv1 = put(s3, "p1", C050, 1) // Lv1
        enterBattleFlash(s3, meLv1.instanceId)
        assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1 パス")
        assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフで受ける")
        assert(s3.players.p2.life === 4, "050-e2: Lv1 ではライフ 5 → 4")
    }

    console.log("=== 3. CB10-051 シャイニングホッパー（煌臨＋煌臨/アタック時疲労＋起動チェンジ無償） ===")
    {
        // e1 + e2a: 仮面・コスト5以上へ煌臨 → ボイドから2個トラッシュ＋3個につき1体疲労
        const s = game("051-e1-e2a-ok")
        const base = put(s, "p1", C049, 2) // 仮面・コスト5
        const lowBase = put(s, "p1", C054, 1) // 仮面・コスト3（対象外）
        const nonMask = put(s, "p1", T_SP_COST5, 1) // 非仮面・コスト5（対象外）
        const o1 = put(s, "p2", VANILLA, 1)
        const o2 = put(s, "p2", VANILLA, 1)
        s.players.p1.trashCores = 3 // ソウルコア(+1) + 効果(+2) = 6 → 2体疲労
        s.players.p1.hand = [C051]
        enterBattleFlash(s, base.instanceId)
        assert(typeof kourinCheck(s, "p1", 0, base.instanceId) === "object", "051-e1: 煌臨候補あり")
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowBase.instanceId }) !== null,
            "051-e1: コスト3仮面には煌臨不可",
        )
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonMask.instanceId }) !== null,
            "051-e1: 非仮面コスト5には煌臨不可",
        )
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null,
            "051-e1: コスト5仮面へ煌臨成立",
        )
        assert(s.players.p1.trashCores === 6, "051-e2a: トラッシュコア 3+1(SC)+2 = 6")
        assert(o1.isRested && o2.isRested, "051-e2a: トラッシュ6個で相手2体疲労")

        // e2b: アタック時、トラッシュコア 0+2=2 → 0体疲労／1+2=3 → 1体疲労
        const s2 = game("051-e2b-zero")
        const me0 = put(s2, "p1", C051, 1)
        const opp0 = put(s2, "p2", VANILLA, 1)
        s2.players.p1.trashCores = 0
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: me0.instanceId }) === null, "051 アタック(トラッシュ0)")
        assert(s2.players.p1.trashCores === 2, "051-e2b: ボイドから2個トラッシュ")
        assert(!opp0.isRested, "051-e2b: トラッシュ2個では疲労0体")

        const s3 = game("051-e2b-one")
        const me1 = put(s3, "p1", C051, 1)
        const opp1 = put(s3, "p2", VANILLA, 1)
        s3.players.p1.trashCores = 1
        assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s3, "p1", { type: "attack", instanceId: me1.instanceId }) === null, "051 アタック(トラッシュ1)")
        assert(s3.players.p1.trashCores === 3, "051-e2b: ボイドから2個トラッシュで計3個")
        assert(opp1.isRested, "051-e2b: トラッシュ3個で相手1体疲労")

        // e3: Lv2・フラッシュ、バルカン上のソウルコアを自身へ移して手札の【チェンジ】無償使用
        const s4 = game("051-e3-ok")
        const sh = put(s4, "p1", C051, 3) // Lv2
        const vulcan = put(s4, "p1", C050, 2) // 「バルカン」を含む
        s4.players.p1.soulCore = { zone: "instance", instanceId: vulcan.instanceId }
        const oppT = put(s4, "p2", VANILLA, 1)
        s4.players.p1.hand = [C049]
        enterBattleFlash(s4, vulcan.instanceId)
        assert(
            handleAction(s4, "p1", { type: "activateAbility", instanceId: sh.instanceId, effectId: "CB10-051-e3" }) === null,
            "051-e3: 起動成立",
        )
        assert(
            s4.players.p1.soulCore?.zone === "instance" && s4.players.p1.soulCore.instanceId === sh.instanceId,
            "051-e3: ソウルコアが自身へ移動",
        )
        assert(oppT.heavyRested === true, "051-e3: 手札のチェンジが無償発揮")

        // e3 負例: バルカン以外にソウルコアがあるときは起動不可
        const s5 = game("051-e3-ng")
        const sh5 = put(s5, "p1", C051, 3) // Lv2
        const nonVulcan = put(s5, "p1", C054, 2)
        s5.players.p1.soulCore = { zone: "instance", instanceId: nonVulcan.instanceId }
        s5.players.p1.hand = [C049]
        enterBattleFlash(s5, nonVulcan.instanceId)
        assert(
            handleAction(s5, "p1", { type: "activateAbility", instanceId: sh5.instanceId, effectId: "CB10-051-e3" }) !== null,
            "051-e3: バルカン以外にソウルコアでは起動不可",
        )
    }

    console.log("=== 4. CB10-052 ブレイキングマンモス（セット耐性＋バースト＋アタック時バウンスでコア増） ===")
    {
        // e1: トラッシュにゼロワンがある間、セット中のCB10-052は相手効果を受けない
        const s = game("052-e1-ok")
        placeBurst(s, "p2", C052)
        s.players.p2.trashCards = [C049] // ゼロワンを含む
        s.players.p1.hand = [T_MAG_BURST_DISCARD]
        assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "バースト破棄マジック使用")
        assert(s.players.p2.burst !== null, "052-e1: ゼロワンがトラッシュにあればバースト破棄を受けない")

        // e1 負例: トラッシュにゼロワンが無いと破棄される
        const s2 = game("052-e1-ng")
        placeBurst(s2, "p2", C052)
        s2.players.p2.trashCards = [VANILLA]
        s2.players.p1.hand = [T_MAG_BURST_DISCARD]
        assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "バースト破棄マジック使用")
        assert(s2.players.p2.burst === null, "052-e1: ゼロワンが無ければ破棄される")

        // e2: 相手の効果で相手手札が増えた後にバースト発動 → 疲労 → 疲労バウンス → 無償召喚
        const s3 = game("052-e2-ok")
        placeBurst(s3, "p2", C052)
        put(s3, "p1", T_SP_BIG, 1)
        s3.players.p1.hand = [DOUBLE_DRAW]
        assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手がダブルドロー使用")
        assert(s3.players.p2.burst === null, "052-e2: バースト発動済み")
        assert(s3.players.p1.field.spirits.length === 0, "052-e2: 疲労→デッキ下戻し")
        assert(s3.players.p1.deck[s3.players.p1.deck.length - 1] === T_SP_BIG, "052-e2: デッキの下へ戻った")
        assert(s3.players.p2.field.spirits.some((x) => x.cardId === C052), "052-e2: 無償召喚された")

        // e3: Lv2 アタック時、疲労状態の相手スピリットを手札に戻すことでボイドからコア1個
        const s4 = game("052-e3-ok")
        const me = put(s4, "p1", C052, 3) // Lv2
        const oppR = put(s4, "p2", T_SP_BIG, 1)
        oppR.isRested = true
        assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s4, "p1", { type: "attack", instanceId: me.instanceId }) === null, "052 Lv2 アタック")
        assert(s4.players.p2.field.spirits.length === 0 && s4.players.p2.hand.includes(T_SP_BIG), "052-e3: 疲労相手を手札へ")
        assert(me.cores === 4, "052-e3: ボイドからコア1個増加")

        // e3 負例: 疲労状態の相手がいないときはコアが増えない
        const s5 = game("052-e3-ng")
        const me5 = put(s5, "p1", C052, 3) // Lv2
        put(s5, "p2", T_SP_BIG, 1) // 回復状態
        assert(handleAction(s5, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s5, "p1", { type: "attack", instanceId: me5.instanceId }) === null, "052 Lv2 アタック(回復のみ)")
        assert(s5.players.p2.field.spirits.length === 1 && me5.cores === 3, "052-e3: 疲労相手がいなければ不発")
    }

    console.log("=== 5. CB10-054 シザース（赤シンボル/軽減＋重装甲赤/青＋Lv2手札耐性） ===")
    {
        const s = game("054-all")
        const me = put(s, "p1", C054, 2) // Lv2
        assert(instColors(me).join(",") === "white", "054-e1b: 色は白1色のみ(Q13918)")
        assert(symbolUnitsForInstance(me).flat().includes("red") && symbolUnitsForInstance(me).flat().includes("white"), "054-e1b: シンボルは白/赤")
        assert(effectiveCost(s, "p1", getCard(T_RED_COST2)) === 1, "054-e1b: 赤軽減を満たす")
        assert(effectiveCost(s, "p1", getCard(C054)) === 2, "054-e1a: 場の白/赤シンボルで自身も軽減")
        assert(hasHeavyArmorAgainst(me, ["red"], s) && hasHeavyArmorAgainst(me, ["blue"], s), "054-e2: 重装甲赤/青")
        assert(!hasHeavyArmorAgainst(me, ["white"], s), "054-e2: 白は防がない")

        // e3: Lv2 手札耐性
        s.players.p2.hand = [VANILLA]
        const sOpp = game("054-e3-ok")
        put(sOpp, "p2", C054, 2) // Lv2
        sOpp.players.p2.hand = [VANILLA]
        sOpp.players.p1.hand = [T_MAG_HAND_DISCARD]
        assert(handleAction(sOpp, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "手札破棄マジック使用")
        assert(sOpp.players.p2.hand.length === 1, "054-e3: Lv2 で手札は相手効果を受けない")

        // e3 負例: Lv1 では手札が破棄される
        const sOpp2 = game("054-e3-ng")
        put(sOpp2, "p2", C054, 1) // Lv1
        sOpp2.players.p2.hand = [VANILLA]
        sOpp2.players.p1.hand = [T_MAG_HAND_DISCARD]
        assert(handleAction(sOpp2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "手札破棄マジック使用")
        assert(sOpp2.players.p2.hand.length === 0, "054-e3: Lv1 では手札が破棄される")
    }

    console.log("=== 6. CB10-055 ガイ（赤シンボル/軽減＋召喚時バウンスでコア増＋重装甲白/黄付与） ===")
    {
        // e2: 召喚時バウンス成功でコア+1
        const s = game("055-e2-ok")
        put(s, "p2", VANILLA, 1)
        s.players.p1.hand = [C055]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "055 召喚")
        const me = s.players.p1.field.spirits.find((x) => x.cardId === C055)!
        assert(s.players.p2.field.spirits.length === 0 && me.cores === 2, "055-e2: 戻したらボイドからコア+1")

        // e1a/e1b + e3: 色は白1色・シンボル赤/白・Lv2で仮面&戦騎に重装甲白/黄
        assert(instColors(me).join(",") === "white", "055-e1b: 白1色(Q13920)")
        assert(symbolUnitsForInstance(me).flat().includes("red"), "055-e1b: 赤シンボル扱い")
        assert(effectiveCost(s, "p1", getCard(C055)) === 4, "055-e1a: 軽減確認")
        const maskOnly = put(s, "p1", C049, 1) // 仮面のみ（戦騎なし）
        assert(hasHeavyArmorAgainst(me, ["white"], s) && hasHeavyArmorAgainst(me, ["yellow"], s), "055-e3: Lv2で仮面&戦騎に重装甲白/黄")
        assert(!hasHeavyArmorAgainst(maskOnly, ["white"], s), "055-e3: 戦騎を持たない仮面には付与されない")

        // e2 負例: 戻す相手がいなければコア増えない
        const s2 = game("055-e2-ng")
        s2.players.p1.hand = [C055]
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "055 召喚(相手なし)")
        const me2 = s2.players.p1.field.spirits.find((x) => x.cardId === C055)!
        assert(me2.cores === 1, "055-e2: 戻せなければコア増えない")
        assert(!hasHeavyArmorAgainst(me2, ["white"], s2), "055-e3: Lv1では重装甲付与なし")
    }

    console.log("=== 7. CB10-056 ゾルダ（赤シンボル/軽減＋スピリット/ネクサス耐性付与＋アタック時バースト破棄/バウンス） ===")
    {
        // e1a/e1b + e2: 仮面&戦騎は相手スピリットの効果を受けない（仮面のみは受ける・マジックは受ける）
        const s = game("056-e2-ok")
        const zolda = put(s, "p2", C056, 1)
        const scissors = put(s, "p2", C054, 1) // 仮面&戦騎
        assert(instColors(zolda).join(",") === "white", "056-e1b: 白1色(Q13922)")
        assert(symbolUnitsForInstance(zolda).flat().includes("red"), "056-e1b: 赤シンボル扱い")
        assert(effectiveCost(s, "p2", getCard(C056)) === 3, "056-e1a: 軽減確認")
        s.players.p1.hand = [T_SP_RED_BOUNCE]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手破壊スピリット召喚")
        assert(s.players.p2.field.spirits.length === 2, "056-e2: 仮面&戦騎は相手スピリット効果を受けない")

        // e2 負例: 戦騎を持たない仮面は破壊される／マジックは防がない
        const s2 = game("056-e2-ng")
        put(s2, "p2", C056, 1)
        const maskOnly = put(s2, "p2", C049, 1)
        s2.players.p1.hand = [T_SP_RED_BOUNCE]
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手破壊スピリット召喚")
        assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === maskOnly.instanceId), "056-e2: 仮面のみは相手スピリット効果を受ける")

        const s3 = game("056-e2-magic")
        put(s3, "p2", C056, 1)
        s3.players.p1.hand = [T_MAG_DESTROY_WHITE]
        assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手マジック使用")
        assert(s3.players.p2.field.spirits.length === 0, "056-e2: 相手マジックは防がない")

        // e3: バースト有り→破棄のみでバウンスしない／バースト無し→デッキ下へ戻す(Q13923)
        const s4 = game("056-e3-burst")
        const z4 = put(s4, "p1", C056, 2) // Lv2
        placeBurst(s4, "p2", C052)
        put(s4, "p2", VANILLA, 1)
        assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s4, "p1", { type: "attack", instanceId: z4.instanceId }) === null, "056 Lv2 アタック(バーストあり)")
        assert(s4.players.p2.burst === null && s4.players.p2.field.spirits.length === 1, "056-e3: バースト破棄時はバウンスしない")

        const s5 = game("056-e3-noburst")
        const z5 = put(s5, "p1", C056, 2) // Lv2
        put(s5, "p2", T_SP_BIG, 1)
        assert(handleAction(s5, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s5, "p1", { type: "attack", instanceId: z5.instanceId }) === null, "056 Lv2 アタック(バーストなし)")
        assert(s5.players.p2.field.spirits.length === 0 && s5.players.p2.deck[s5.players.p2.deck.length - 1] === T_SP_BIG, "056-e3: バースト無しでデッキ下へ(Q13923)")
    }

    console.log("=== 8. CB10-057 斬月・真 メロンエナジーアームズ（煌臨＋黄シンボル/軽減＋召喚/煌臨時耐性＆SC回収） ===")
    {
        // e3a: 召喚時 → 次の相手エンドステップまで相手スピリット/ネクサス耐性、SCは移動しない
        const s = game("057-e3a")
        s.players.p1.soulCore = { zone: "trash" }
        s.players.p1.trashCores = 1
        s.players.p1.hand = [C057]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "057 召喚")
        const me = s.players.p1.field.spirits.find((x) => x.cardId === C057)!
        assert(instColors(me).join(",") === "white", "057-e2b: 白1色(Q13925)")
        assert(symbolUnitsForInstance(me).flat().includes("yellow"), "057-e2b: 黄シンボル扱い")
        assert(effectiveCost(s, "p1", getCard(T_YEL_COST2)) === 1, "057-e2b: 黄軽減を満たす")
        assert(effectiveCost(s, "p1", getCard(C057)) === 5, "057-e2a: 軽減確認")
        assert(s.players.p1.soulCore?.zone === "trash", "057-e3a: 召喚時ではトラッシュのSCを置かない")
        assert(
            s.timedEffects.some((r) => r.target.kind === "instance" && r.target.instanceId === me.instanceId && r.content.some((c) => c.type === "immune")),
            "057-e3a: 耐性の期間効果が付いた",
        )

        // e1 + e3b: 「アームズ」を含むコスト4以上の仮面へ煌臨 → 耐性＋SC回収
        const s2 = game("057-e3b-arms")
        const baseArms = put(s2, "p1", C061, 2) // 仮面・コスト4・「アームズ」を含む
        const lowBase = put(s2, "p1", C054, 1) // 仮面・コスト3（対象外）
        s2.players.p1.hand = [C057]
        enterBattleFlash(s2, baseArms.instanceId)
        assert(
            handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowBase.instanceId }) !== null,
            "057-e1: コスト3には煌臨不可",
        )
        assert(
            handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseArms.instanceId }) === null,
            "057-e1: コスト4アームズへ煌臨成立",
        )
        assert(
            s2.players.p1.soulCore?.zone === "instance" && s2.players.p1.soulCore.instanceId === baseArms.instanceId,
            "057-e3b: アームズへの煌臨でトラッシュのSCを自身へ置く",
        )

        // e3b 負例: 「アームズ」を含まない仮面へ煌臨 → SC回収なし
        const s3 = game("057-e3b-nonarms")
        const baseNoArms = put(s3, "p1", C049, 2) // 仮面・コスト5・アームズなし
        s3.players.p1.hand = [C057]
        enterBattleFlash(s3, baseNoArms.instanceId)
        assert(
            handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: baseNoArms.instanceId }) === null,
            "057-e1: 非アームズへ煌臨成立",
        )
        assert(s3.players.p1.soulCore?.zone === "trash", "057-e3b: 非アームズへの煌臨ではSC回収なし")
    }

    console.log("=== 9. CB10-058 斬月 カチドキアームズ（煌臨＋黄シンボル/軽減＋煌臨/アタック時Uもバウンス＋煌臨中耐性） ===")
    {
        // e1 + e3a + e4: コスト5仮面へ煌臨 → 相手アルティメットをデッキ下へ＋コア+1、煌臨中Lv2で相手スピリット効果耐性
        const s = game("058-e1-e3a-e4")
        const base = put(s, "p1", C049, 2) // 仮面・コスト5
        const low4 = put(s, "p1", C061, 1) // 仮面・コスト4（対象外）
        put(s, "p2", T_ULT, 1)
        s.players.p1.hand = [C058]
        enterBattleFlash(s, base.instanceId)
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low4.instanceId }) !== null,
            "058-e1: コスト4には煌臨不可",
        )
        assert(
            handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null,
            "058-e1: コスト5仮面へ煌臨成立",
        )
        assert(s.players.p2.field.ultimates.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === T_ULT, "058-e3a: 相手Uをデッキ下へ")
        assert(base.cores === 3, "058-e3a: 戻したのでコア+1（2→3）")
        assert(instColors(base).join(",") === "white", "058-e2b: 白1色(Q13927)")
        assert(symbolUnitsForInstance(base).flat().includes("yellow"), "058-e2b: 黄シンボル扱い")
        assert(effectiveCost(s, "p1", getCard(C058)) === 5, "058-e2a: base(白/黄)+low4(黄)で2軽減され 7-2=5")

        // e4: 煌臨中Lv2 は相手スピリット効果を受けない／非煌臨Lv2 は受ける
        const sImm = game("058-e4-ok")
        const k = put(sImm, "p2", C058, 2) // Lv2
        k.kourinOrigins = [C049]
        sImm.players.p1.hand = [T_SP_RED_BOUNCE]
        assert(handleAction(sImm, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手破壊スピリット召喚")
        assert(sImm.players.p2.field.spirits.length === 1, "058-e4: 煌臨中Lv2は相手スピリット効果を受けない")

        const sNoK = game("058-e4-ng")
        put(sNoK, "p2", C058, 2) // 非煌臨Lv2
        sNoK.players.p1.hand = [T_SP_RED_BOUNCE]
        assert(handleAction(sNoK, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手破壊スピリット召喚")
        assert(sNoK.players.p2.field.spirits.length === 0, "058-e4: 非煌臨は相手スピリット効果を受ける")

        // e3b: アタック時バウンス＋コア+1（対象なし時はコア増えない）
        const sAtk = game("058-e3b-ok")
        const m = put(sAtk, "p1", C058, 1)
        put(sAtk, "p2", T_SP_BIG, 1)
        assert(handleAction(sAtk, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(sAtk, "p1", { type: "attack", instanceId: m.instanceId }) === null, "058 アタック")
        assert(sAtk.players.p2.field.spirits.length === 0 && m.cores === 2, "058-e3b: 戻してコア+1")
    }

    console.log("=== 10. CB10-061 ジンバーピーチアームズ（チェンジ2枚オープン＋アームズ効果破壊耐性） ===")
    {
        // e1: デッキ上2枚オープン→戻して入れ替え
        const s = game("061-e1")
        const ally = put(s, "p1", C054, 1)
        s.players.p1.deck = [C049, C050, ...Array.from({ length: 30 }, () => VANILLA)]
        s.players.p1.hand = [C061]
        enterBattleFlash(s, ally.instanceId)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-061-e1" }) === null, "061-e1 使用成立")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C061), "061-e1: 入れ替え成立")
        assert(s.players.p1.deck.length === 32, "061-e1: 2枚オープン後すべてデッキに戻っている")

        // e2: Lv2 で「アームズ」を含む自分スピリットすべては相手の効果で破壊されない
        const s2 = game("061-e2-ok")
        put(s2, "p2", C061, 2) // Lv2
        const armsAlly = put(s2, "p2", C057, 1) // アームズを含む
        s2.players.p1.hand = [T_MAG_DESTROY_RED]
        assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手破壊マジック")
        assert(s2.players.p2.field.spirits.some((x) => x.instanceId === armsAlly.instanceId), "061-e2: アームズは相手効果で破壊されない")

        // e2 負例: アームズを含まないスピリットは破壊される
        const s3 = game("061-e2-ng")
        put(s3, "p2", C061, 2) // Lv2
        const nonArms = put(s3, "p2", C049, 1)
        s3.players.p1.hand = [T_MAG_DESTROY_RED]
        assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "相手破壊マジック")
        assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === nonArms.instanceId), "061-e2: 非アームズは破壊される")
    }

    console.log("=== 11. CB10-062 ジンバーチェリーアームズ（チェンジ黄シンボル1固定＋アタック時BP-8000破壊） ===")
    {
        // e1: 相手2シンボルスピリットのシンボルを黄1つにする
        const s = game("062-e1")
        const ally = put(s, "p1", C054, 1)
        const opp2 = put(s, "p2", T_SP_BIG, 1) // 赤シンボル2つ
        assert(instanceSymbolColors(opp2).length === 2, "前提: 赤シンボル2つ")
        s.players.p1.hand = [C062]
        enterBattleFlash(s, ally.instanceId)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-062-e1" }) === null, "062-e1 使用成立")
        assert(instanceSymbolColors(opp2).length === 1 && instanceSymbolColors(opp2)[0] === "yellow", "062-e1: 相手シンボルが黄1つになった")

        // e2: Lv2 アタック時 BP-8000 → 新たにBP0になれば破壊
        const s2 = game("062-e2-ok")
        const me = put(s2, "p1", C062, 3) // Lv2
        put(s2, "p2", T_SP_COST5, 1) // BP5000 → 0 で破壊
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId }) === null, "062 Lv2 アタック")
        assert(s2.players.p2.field.spirits.length === 0, "062-e2: BP0になり破壊")

        // e2 負例: 元から BP0 のスピリットは「この効果でBP0になった」に当たらないため破壊されない
        const s3 = game("062-e2-prezero")
        const me3 = put(s3, "p1", C062, 3) // Lv2
        put(s3, "p2", T_SP_ZERO, 1) // 元からBP0
        assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "062 Lv2 アタック(元BP0)")
        assert(s3.players.p2.field.spirits.length === 1, "062-e2: 元からBP0は破壊されない")
    }

    console.log("=== 12. CB10-063 カチドキアームズ［2］（チェンジ全体BP-10000破壊＋アタック時極アームズ無償チェンジ） ===")
    {
        // e1: 相手全体BP-10000→BP0すべて破壊（元からBP0も含む）＆コスト7仮面と入れ替え
        const s = game("063-e1-ok")
        put(s, "p1", C058, 1) // 仮面・コスト7（入れ替え可）
        const atk = put(s, "p1", VANILLA, 1) // アタック用（C058のonAttackを避ける）
        put(s, "p2", T_SP_COST5, 1) // BP5000 → 0（破壊）
        put(s, "p2", T_SP_ZERO, 1) // 元BP0 → 0（破壊）
        const big = put(s, "p2", T_SP_BIG, 1) // BP12000 → 2000（生存）
        s.players.p1.hand = [C063]
        enterBattleFlash(s, atk.instanceId)
        assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-063-e1" }) === null, "063-e1 使用成立")
        assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === big.instanceId, "063-e1: BP0すべて破壊・BP2000生存")
        assert(effectiveBp(s, "p2", big) === 2000, "063-e1: 生存体は BP-10000 適用")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === C063), "063-e1: コスト7仮面と入れ替え成立")

        // e1 負例: コスト8の仮面しか無いときは破棄
        const sNg = game("063-e1-ng")
        const ally8 = put(sNg, "p1", C052, 1) // 仮面・コスト8（対象外）
        sNg.players.p1.hand = [C063]
        enterBattleFlash(sNg, ally8.instanceId)
        assert(handleAction(sNg, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-063-e1" }) === null, "063-e1 破棄成立")
        assert(sNg.players.p1.trashCards.includes(C063), "063-e1: コスト8は入れ替え不可で破棄")

        // e2: Lv2 アタック時、手札の「仮面ライダー鎧武 極アームズ」の【チェンジ】を無償使用
        const s2 = game("063-e2-ok")
        const me = put(s2, "p1", C063, 3) // Lv2
        s2.players.p1.hand = [T_KIWAMI]
        const deckBefore = s2.players.p1.deck.length
        assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId }) === null, "063 Lv2 アタック")
        assert(s2.players.p1.deck.length === deckBefore - 1, "063-e2: 極アームズのチェンジが無償発揮")
        assert(s2.players.p1.field.spirits.some((x) => x.cardId === T_KIWAMI), "063-e2: 極アームズと入れ替え")

        // e2 負例: 別名の【チェンジ】カードでは発揮しない
        const s3 = game("063-e2-ng")
        const me3 = put(s3, "p1", C063, 3) // Lv2
        s3.players.p1.hand = [C061] // 別名のチェンジ
        assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "063 Lv2 アタック(別名のみ)")
        assert(s3.players.p1.hand.includes(C061), "063-e2: 極アームズ以外のチェンジは使用されない")
    }

    console.log("=== 13. CB10-072 ライズホッパー（ゼロワン召喚時無償配置＋配置時コア＋Lv2バースト封鎖） ===")
    {
        // e1 + e2: ゼロワン召喚で手札から無償配置＆配置時ボイドから1個トラッシュ、同名ターン1回
        const s = game("072-e1-e2-ok")
        s.players.p1.hand = [C049, C072, C049, C072]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "1体目ゼロワン召喚")
        assert(s.players.p1.field.nexuses.filter((x) => x.cardId === C072).length === 1, "072-e1: 1枚目が無償配置")
        assert(s.players.p1.trashCores === 1 + 5, "072-e2: 配置時ボイドからコア1個トラッシュ（コスト5＋1）")
        const idxZero2 = s.players.p1.hand.indexOf(C049)
        assert(handleAction(s, "p1", { type: "summon", handIndex: idxZero2, cores: 1 }) === null, "2体目ゼロワン召喚")
        assert(s.players.p1.field.nexuses.filter((x) => x.cardId === C072).length === 1, "072-e1: 同名ターン1回で2枚目は配置されない")

        // e1 負例: ゼロワン以外を召喚しても配置されない
        const s2 = game("072-e1-ng")
        s2.players.p1.hand = [C050, C072] // バルカン
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "バルカン召喚")
        assert(s2.players.p1.field.nexuses.length === 0, "072-e1: 非ゼロワン召喚では配置されない")

        // e3: Lv2・自分アタックステップ、コスト5以上の仮面アタック中は相手バースト封鎖
        const s3 = game("072-e3-ok")
        put(s3, "p1", C072, 2) // Lv2
        const atk5 = put(s3, "p1", C049, 1) // 仮面・コスト5
        placeBurst(s3, "p2", C052)
        assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s3, "p1", { type: "attack", instanceId: atk5.instanceId }) === null, "コスト5仮面アタック")
        assert(burstActivationForbidden(s3, "p2", "opponentHandAdded", C052), "072-e3: コスト5以上仮面アタック中は相手バースト封鎖")

        // e3 負例: コスト4の仮面／非仮面コスト5／Lv1 では封鎖されない
        const s4 = game("072-e3-cost4")
        put(s4, "p1", C072, 2) // Lv2
        const atk4 = put(s4, "p1", C061, 1) // 仮面・コスト4
        placeBurst(s4, "p2", C052)
        assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "コスト4仮面アタック")
        assert(!burstActivationForbidden(s4, "p2", "opponentHandAdded", C052), "072-e3: コスト4では封鎖されない")

        const s5 = game("072-e3-nonmask")
        put(s5, "p1", C072, 2) // Lv2
        const atkNonMask = put(s5, "p1", T_SP_COST5, 1) // 非仮面・コスト5
        placeBurst(s5, "p2", C052)
        assert(handleAction(s5, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s5, "p1", { type: "attack", instanceId: atkNonMask.instanceId }) === null, "非仮面コスト5アタック")
        assert(!burstActivationForbidden(s5, "p2", "opponentHandAdded", C052), "072-e3: 非仮面では封鎖されない")

        const s6 = game("072-e3-lv1")
        put(s6, "p1", C072, 0) // Lv1
        const atk5b = put(s6, "p1", C049, 1)
        placeBurst(s6, "p2", C052)
        assert(handleAction(s6, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(handleAction(s6, "p1", { type: "attack", instanceId: atk5b.instanceId }) === null, "Lv1時アタック")
        assert(!burstActivationForbidden(s6, "p2", "opponentHandAdded", C052), "072-e3: Lv1では封鎖されない")
    }
} finally {
    for (const id of FAKE_IDS) CARD_DB.delete(id)
}

console.log("すべてのチェックに合格しました 🎉（part2235）")
