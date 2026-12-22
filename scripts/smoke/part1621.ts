// smoke パート1621（BS35-XX01 緑の起源龍ヴィリジオラス・BS36-052 癸の爆獣バビレーサー・BS37-016 獅死龍王リチャード1世 と新部品3つ。docs/design/FUUIN_REMAINING_A.md）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { burstActivationCostActive } from "../../shared/rules/activationUseFee"
import { burstActivationFee, burstFeeUnpayable } from "../../server/src/logic/burstActivationFee"

const VIRIDIORAS = "BS35-XX01" // 緑の起源龍ヴィリジオラス（緑・コスト6）
const BABYRACER = "BS36-052" // 癸の爆獣バビレーサー（青・コスト4・十冠/爆蒼）
const RICHARD = "BS37-016" // 獅死龍王リチャード1世（紫・コスト4・死竜）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const ACCEL_DESTROY = "BS37-005" // 壬獣アクセルエッジ（アクセル：BP6000以下相手スピリット1体破壊）
const ACCEL_VANISH = "BS37-013" // 紫のアクセル（アクセル：相手スピリット1体のコア2個をリザーブへ）
const BURST_CARD = "BS14-010" // バースト持ちカード（コストあり）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VIRIDIORAS).name === "緑の起源龍ヴィリジオラス" && getCard(VIRIDIORAS).type === "spirit", "BS35-XX01は緑の起源龍ヴィリジオラス")
    assert(getCard(BABYRACER).name === "癸の爆獣バビレーサー" && getCard(BABYRACER).family.includes("十冠") && getCard(BABYRACER).family.includes("爆蒼"), "BS36-052は十冠/爆蒼")
    assert(getCard(RICHARD).name === "獅死龍王リチャード1世" && getCard(RICHARD).type === "spirit", "BS37-016は獅死龍王リチャード1世")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ACCEL_DESTROY).effects.some((e) => e.kind === "handActivated"), "BS37-005はアクセル持ち")
    assert(getCard(ACCEL_VANISH).effects.some((e) => e.kind === "handActivated"), "BS37-013はアクセル持ち")
    assert(getCard(BURST_CARD).cost >= 4, "BS14-010はコスト4以上のバースト持ち")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function seal(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "life" }
}

console.log("=== 1. BS35-XX01 緑の起源龍ヴィリジオラス（noRefreshUntilGameEnd）：召喚時・Q5840・Q5842・不成立 ===")
{
    const s = game("viridioras-main")
    const v = put(s, "p1", VIRIDIORAS, 1) // Lv1
    const e1 = put(s, "p2", VANILLA, 1)
    const e2 = put(s, "p2", VANILLA, 1)
    const eAlreadyRested = put(s, "p2", VANILLA, 1)
    eAlreadyRested.isRested = true

    fireTrigger(s, "p1", v, "onSummon")
    assert(e1.isRested && e2.isRested, "召喚時で回復状態の相手スピリットが疲労")
    assert((e1.noRefreshUntilGameEnd?.length ?? 0) === 1, "疲労させた個体に noRefreshUntilGameEnd が付く")
    assert((eAlreadyRested.noRefreshUntilGameEnd?.length ?? 0) === 0, "元から疲労していた個体には付かない")

    // Q5840：ヴィリジオラスが場を離れても、ゲーム中回復できない
    s.players.p1.field.spirits = []
    assert(refreshSpirit(s, "p2", e1) === false && e1.isRested, "Q5840: 発生源が場を離れてもリフレッシュで回復不可")
    resolveAction(s, "p2", null, { type: "refresh", all: true })
    assert(e1.isRested && e2.isRested, "Q5840: 効果でも回復不可")
    assert(!eAlreadyRested.isRested, "元から疲労していた個体は回復できる")

    // Q5842：あとから【超装甲：緑】を持つ間は回復できる
    resolveAction(s, "p2", e1, { type: "timedEffect", duration: "turn", target: "self", content: [{ type: "keyword", keyword: "superArmor", colors: ["green"] }] })
    assert(refreshSpirit(s, "p2", e1) === true && !e1.isRested, "Q5842: 【超装甲：緑】を持つ間は回復できる")
    assert(refreshSpirit(s, "p2", e2) === false && e2.isRested, "【超装甲：緑】が無いもう1体は回復できないまま")
}

console.log("=== 2. BS35-XX01：【封印時】Lv2アタック時 成立・非封印不成立 ===")
{
    const s = game("viridioras-seal")
    const v = put(s, "p1", VIRIDIORAS, 2) // Lv2
    const e1 = put(s, "p2", VANILLA, 1)

    // 非封印時は不発
    fireTrigger(s, "p1", v, "onAttack")
    assert(!e1.isRested, "非封印時はLv2アタック時が不発")

    // 封印時は1体疲労＋ゲーム中回復不可
    seal(s, "p1")
    fireTrigger(s, "p1", v, "onAttack")
    assert(e1.isRested && (e1.noRefreshUntilGameEnd?.length ?? 0) === 1, "封印時はLv2アタック時で疲労＋ゲーム中回復不可")
    assert(refreshSpirit(s, "p2", e1) === false, "封印時アタック時で疲労した個体も回復不可")
}

console.log("=== 3. BS36-052 癸の爆獣バビレーサー（ownAttackerMatches＋burstActivationCost）：成立・不成立 ===")
{
    const s = game("babyracer-main")
    const b = put(s, "p1", BABYRACER, 2) // Lv2（十冠・爆蒼）
    const nonFam = put(s, "p1", VANILLA, 1) // 非神皇/十冠/爆蒼
    s.phase = "attack"
    s.turnPlayer = "p1"

    // 封印なし・バトル外では不成立
    assert(!burstActivationCostActive(s, "p2"), "非封印・バトル外ではバースト発動コスト無し")

    // 封印あり・バトル外では不成立
    seal(s, "p1")
    assert(!burstActivationCostActive(s, "p2"), "封印あり・バトル外では不成立")

    // 封印あり・非「神皇」/「十冠」のアタック中は不成立
    assert(handleAction(s, "p1", { type: "attack", instanceId: nonFam.instanceId }) === null, "非神皇/十冠でアタック宣言")
    assert(!burstActivationCostActive(s, "p2"), "非神皇/十冠のアタック中は不成立")

    // 封印あり・系統「十冠」のアタック中 → 成立（Q5921〜Q5923）
    s.battle = null
    assert(handleAction(s, "p1", { type: "attack", instanceId: b.instanceId }) === null, "十冠でアタック宣言")
    assert(burstActivationCostActive(s, "p2"), "封印中Lv2＋十冠アタック中はバースト発動コスト有効")
    assert(burstActivationFee(s, "p2", BURST_CARD, "set") === getCard(BURST_CARD).cost, "軽減なしならカードコストそのまま要求")

    // コア不足なら発動不可（Q5923）
    s.players.p2.reserve = 0
    s.players.p2.field.spirits = []
    assert(burstFeeUnpayable(s, "p2", BURST_CARD, "set"), "Q5923: コア不足なら発動不可")

    // Lv1 に下がると不成立
    b.cores = 1
    refreshLevelAsOverrides(s)
    assert(!burstActivationCostActive(s, "p2"), "Lv1では不成立")
}

console.log("=== 4. BS36-052：爆蒼アタック/ブロック時デッキ2破棄（成立・非爆蒼不成立） ===")
{
    const s = game("babyracer-mill")
    const b = put(s, "p1", BABYRACER, 1) // Lv1（爆蒼）
    const nonFam = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p1"

    const before1 = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: b.instanceId }) === null, "爆蒼でアタック宣言")
    assert(before1 - s.players.p2.deck.length === 2, `爆蒼アタックで相手デッキ2枚破棄（実際=${before1 - s.players.p2.deck.length}）`)

    // 非爆蒼のアタックでは破棄されない
    s.battle = null
    const before2 = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: nonFam.instanceId }) === null, "非爆蒼でアタック宣言")
    assert(before2 - s.players.p2.deck.length === 0, `非爆蒼アタックでは破棄されない（実際=${before2 - s.players.p2.deck.length}）`)
}

console.log("=== 5. BS37-016 獅死龍王リチャード1世（破壊時コア移動残存）：成立・不成立 ===")
{
    const s = game("richard-remain")
    const r = put(s, "p1", RICHARD, 1) // Lv1
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 0

    destroySpirit(s, "p1", r.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === r.instanceId), "相手リザーブ1個をトラッシュへ置いてフィールドに残る")
    assert(r.isRested === true, "疲労状態で残る")
    assert(s.players.p2.reserve === 1 && s.players.p2.trashCores === 1, "相手リザーブ1→相手トラッシュ1")

    // 相手にコアが0個なら残れずトラッシュへ
    s.players.p2.reserve = 0
    s.players.p2.field.spirits = []
    destroySpirit(s, "p1", r.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === r.instanceId), "相手コア0なら残れずトラッシュへ")
}

console.log("=== 6. BS37-016（destroyedByOwnEffect: accel）：アクセル破壊・アクセル消滅で成立、通常効果・非アタック時で不成立 ===")
{
    // 6a: アタック中に【アクセル】で相手スピリットを破壊 → 相手ライフ1→リザーブ
    const s = game("richard-accel-destroy")
    const r = put(s, "p1", RICHARD, 2) // Lv2
    put(s, "p2", VANILLA, 1) // BP1000（BP6000以下）
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.hand = [ACCEL_DESTROY]
    assert(handleAction(s, "p1", { type: "attack", instanceId: r.instanceId }) === null, "リチャード1世でアタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス→攻撃側フラッシュ")
    const lifeBefore = s.players.p2.life
    const resBefore = s.players.p2.reserve
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-005-e1" })
    assert(err === null, `アクセル破壊の使用成功（err=${err}）`)
    assert(s.players.p2.life === lifeBefore - 1, `アクセル破壊で相手ライフ-1（前=${lifeBefore}, 後=${s.players.p2.life}）`)
    assert(s.players.p2.reserve === resBefore + 1 + 1, "破壊されたスピリットのコア1＋ライフのコア1が相手リザーブへ")

    // 6b: アタック中に【アクセル】で相手スピリットを消滅 → 相手ライフ1→リザーブ
    const s2 = game("richard-accel-vanish")
    const r2 = put(s2, "p1", RICHARD, 2) // Lv2
    put(s2, "p2", VANILLA, 1) // コア1 → コア2除去で消滅
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    s2.players.p1.hand = [ACCEL_VANISH]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: r2.instanceId }) === null, "リチャード1世でアタック宣言(消滅)")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "防御側フラッシュパス(消滅)")
    const lifeBefore2 = s2.players.p2.life
    const err2 = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-013-e1" })
    assert(err2 === null, `アクセル消滅の使用成功（err=${err2}）`)
    assert(s2.players.p2.life === lifeBefore2 - 1, `アクセル消滅で相手ライフ-1（前=${lifeBefore2}, 後=${s2.players.p2.life}）`)

    // 6c: 不成立 — 通常スピリット効果の破壊・消滅では発火しない
    const s3 = game("richard-normal-effect")
    const r3 = put(s3, "p1", RICHARD, 2) // Lv2
    const ally = put(s3, "p1", VANILLA, 1)
    put(s3, "p2", VANILLA, 1)
    put(s3, "p2", VANILLA, 1)
    s3.phase = "attack"
    s3.turnPlayer = "p1"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: r3.instanceId }) === null, "リチャード1世でアタック宣言(通常効果)")
    const lifeBefore3 = s3.players.p2.life
    resolveAction(s3, "p1", ally, { type: "destroy", count: 1 })
    resolveAction(s3, "p1", ally, { type: "removeCores", from: ["spirit"], count: 2 })
    assert(s3.players.p2.life === lifeBefore3, `通常スピリット効果の破壊/消滅ではライフは減らない（前=${lifeBefore3}, 後=${s3.players.p2.life}）`)

    // 6d: 不成立 — リチャード1世がアタックしていないときの【アクセル】破壊では発火しない
    const s4 = game("richard-not-attacking")
    put(s4, "p1", RICHARD, 2) // Lv2（非アタック）
    const otherAtk = put(s4, "p1", VANILLA, 1)
    put(s4, "p2", VANILLA, 1)
    s4.phase = "attack"
    s4.turnPlayer = "p1"
    s4.players.p1.hand = [ACCEL_DESTROY]
    assert(handleAction(s4, "p1", { type: "attack", instanceId: otherAtk.instanceId }) === null, "別スピリットでアタック宣言")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "防御側フラッシュパス(非アタック)")
    const lifeBefore4 = s4.players.p2.life
    const err4 = handleAction(s4, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-005-e1" })
    assert(err4 === null, `非アタック中のアクセル破壊は成功（err=${err4}）`)
    assert(s4.players.p2.life === lifeBefore4, `リチャード1世非アタック時はライフは減らない（前=${lifeBefore4}, 後=${s4.players.p2.life}）`)
}

console.log("✅ part1621 完了")
