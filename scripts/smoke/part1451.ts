// smoke パート1451（#1268 side 明示形の正規化：kindSwitch・uTriggerHitReversal で挙動が変わる3経路）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const SHIRON = "BS30-019" // 神猫シロン（緑・スピリット・コスト5・アタック時：相手スピリット1体疲労でボイドからコア1個）
const CHIRON = "BS27-005" // 賢龍ケイローン（赤・スピリット・コスト5・召喚時：BP5000以下相手スピリット1体破壊で1ドロー）
const ARTHUR = "BS28-X04" // アルティメット・アーサー（紫・アルティメット・コスト8・Lv4アタック時Uトリガー：疲労状態の相手スピリット/アルティメット1体破壊）
const ASSASSIN = "BS28-053" // アルティメット・アサシン・ドラゴン（赤・アルティメット・コスト3・Lv3 BP5000）
const EAGLET = "BS26-057" // 空星鎧イーグレット（緑・ブレイヴ・コスト5・合体アタック時：疲労効果の対象をアルティメットへ変更可）
const SISO = "BS26-053" // 鳥星鎧シソバード（赤・ブレイヴ・コスト5・合体アタック時：BP破壊効果の対象をアルティメットへ変更可）
const MIRROR = "BS26-080" // イリュージョンミラー（黄・マジック・コスト4・【トリガーカウンター】ヒット効果の「相手」を「自分」に読み替える）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHIRON).name === "神猫シロン" && getCard(SHIRON).type === "spirit", "SHIRONは神猫シロン")
    assert(getCard(CHIRON).name === "賢龍ケイローン" && getCard(CHIRON).type === "spirit", "CHIRONは賢龍ケイローン")
    assert(getCard(ARTHUR).name === "アルティメット・アーサー" && getCard(ARTHUR).type === "ultimate", "ARTHURはアルティメット・アーサー")
    assert(getCard(ASSASSIN).name === "アルティメット・アサシン・ドラゴン" && getCard(ASSASSIN).type === "ultimate", "ASSASSINはアルティメット・アサシン・ドラゴン")
    assert(getCard(EAGLET).name === "空星鎧イーグレット" && getCard(EAGLET).type === "brave", "EAGLETは空星鎧イーグレット")
    assert(getCard(SISO).name === "鳥星鎧シソバード" && getCard(SISO).type === "brave", "SISOは鳥星鎧シソバード")
    assert(getCard(MIRROR).name === "イリュージョンミラー" && getCard(MIRROR).type === "magic", "MIRRORはイリュージョンミラー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
}

function actionOf(cardId: string, effectId: string): EffectAction {
    const e = getCard(cardId).effects.find((x) => x.id === effectId)
    if (!e || !("action" in e) || !e.action) throw new Error(`${cardId}/${effectId} に action が無い`)
    return e.action
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombined(s: GameState, pid: PlayerId, host: CardInstance, braveCardId: string): CardInstance {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function answerOptionContaining(s: GameState, pid: PlayerId, sub: string): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option" && pc.pid === pid, `option の選択待ちがある（${sub}）`)
    const opt = pc?.options?.find((o) => o.includes(sub))
    assert(opt !== undefined, `選択肢「${sub}」がある（実際: ${JSON.stringify(pc?.options)}）`)
    assert(act(s, pid, { type: "resolveChoice", option: opt! }) === null, `選択肢「${sub}」を選べる`)
}

console.log("=== 1. grantedExhaustSwitch（BS30-019-e1 神猫シロン）：付与ありで確認が出てアルティメットを疲労できる ===")
{
    const s = game("part1451-exhaust-on", true)
    const me = put(s, "p1", SHIRON, 1)
    putCombined(s, "p1", me, EAGLET)
    const foeSp = put(s, "p2", VANILLA, 1)
    const foeUlt = put(s, "p2", ASSASSIN, 1)
    // 空星鎧イーグレットの付与を載せてから、神猫シロンのアタック時効果を解決
    resolveAction(s, "p1", me, actionOf(EAGLET, "BS26-057-e2"))
    resolveAction(s, "p1", me, actionOf(SHIRON, "BS30-019-e1"))
    // pay の「発動する」確認に答える
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("発動する"))) {
        answerOptionContaining(s, "p1", "発動する")
    }
    assert(
        s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("アルティメットに変更する") === true,
        "付与があるときはアルティメットに変更する確認が出る",
    )
    answerOptionContaining(s, "p1", "アルティメットに変更する")
    assert(foeUlt.isRested === true && foeSp.isRested === false, "相手アルティメットが疲労し、相手スピリットは回復のまま")
    assert(me.cores === 2, "ボイドからコア1個が神猫シロンに置かれた")
}

console.log("=== 1b. grantedExhaustSwitch（BS30-019-e1）：付与なしでは確認が出ずスピリットが疲労する ===")
{
    const s = game("part1451-exhaust-off", true)
    const me = put(s, "p1", SHIRON, 1)
    const foeSp = put(s, "p2", VANILLA, 1)
    const foeUlt = put(s, "p2", ASSASSIN, 1)
    resolveAction(s, "p1", me, actionOf(SHIRON, "BS30-019-e1"))
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("発動する"))) {
        answerOptionContaining(s, "p1", "発動する")
    }
    assert(
        s.pendingChoice?.kind !== "option" || !s.pendingChoice.options?.includes("アルティメットに変更する"),
        "付与が無いときはアルティメットに変更する確認が出ない",
    )
    assert(foeSp.isRested === true && foeUlt.isRested === false, "相手スピリットが疲労し、相手アルティメットは回復のまま")
}

console.log("=== 2. grantedBpDestroySwitch（BS27-005-e1 賢龍ケイローン）：付与ありで確認が出てアルティメットを破壊できる ===")
{
    const s = game("part1451-destroy-on", true)
    const me = put(s, "p1", CHIRON, 1)
    putCombined(s, "p1", me, SISO)
    const foeSp = put(s, "p2", VANILLA, 1)
    const foeUlt = put(s, "p2", ASSASSIN, 1) // Lv3 BP5000
    resolveAction(s, "p1", me, actionOf(SISO, "BS26-053-e2"))
    resolveAction(s, "p1", me, actionOf(CHIRON, "BS27-005-e1"))
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("発動する"))) {
        answerOptionContaining(s, "p1", "発動する")
    }
    assert(
        s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("アルティメットに変更する") === true,
        "付与があるときはアルティメットに変更する確認が出る",
    )
    answerOptionContaining(s, "p1", "アルティメットに変更する")
    assert(!s.players.p2.field.ultimates.includes(foeUlt), "相手アルティメットが破壊された")
    assert(s.players.p2.field.spirits.includes(foeSp), "相手スピリットは場に残る")
    assert(s.players.p1.hand.length === 1, "1枚ドローした")
}

console.log("=== 2b. grantedBpDestroySwitch（BS27-005-e1）：付与なしでは確認が出ずスピリットが破壊される ===")
{
    const s = game("part1451-destroy-off", true)
    const me = put(s, "p1", CHIRON, 1)
    const foeSp = put(s, "p2", VANILLA, 1)
    const foeUlt = put(s, "p2", ASSASSIN, 1)
    resolveAction(s, "p1", me, actionOf(CHIRON, "BS27-005-e1"))
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("発動する"))) {
        answerOptionContaining(s, "p1", "発動する")
    }
    assert(
        s.pendingChoice?.kind !== "option" || !s.pendingChoice.options?.includes("アルティメットに変更する"),
        "付与が無いときはアルティメットに変更する確認が出ない",
    )
    assert(!s.players.p2.field.spirits.includes(foeSp), "相手スピリットが破壊された")
    assert(s.players.p2.field.ultimates.includes(foeUlt), "相手アルティメットは場に残る")
}

console.log("=== 3. uTriggerHitReversal（BS28-X04-e2 アルティメット・アーサー）：イリュージョンミラーで自分側へ反転する ===")
{
    const s = game("part1451-reversal-on", true)
    const arthur = put(s, "p1", ARTHUR, 3) // Lv4（コア3）
    const ownRested = put(s, "p1", VANILLA, 1)
    ownRested.isRested = true
    const oppRested = put(s, "p2", VANILLA, 1)
    oppRested.isRested = true
    s.players.p2.hand = [MIRROR]
    assert(act(s, "p1", { type: "attack", instanceId: arthur.instanceId }) === null, "アタック宣言が通る")
    // 相手がイリュージョンミラーを発動する
    answerOptionContaining(s, "p2", "発動する")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("支払う"))) {
        answerOptionContaining(s, "p2", "支払う")
    }
    // 自分の疲労状態がアーサー（アタックで疲労）と ownRested の2体いるので target 選択が出るなら ownRested を選ぶ
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: ownRested.instanceId }) === null, "自分の疲労スピリットを選べる")
    }
    assert(!s.players.p1.field.spirits.includes(ownRested), "反転により自分の疲労スピリットが破壊された")
    assert(s.players.p2.field.spirits.includes(oppRested), "相手の疲労スピリットは破壊されていない")
}

console.log("=== 3b. uTriggerHitReversal（BS28-X04-e2）：反転なしでは相手の疲労スピリットが破壊される ===")
{
    const s = game("part1451-reversal-off", false)
    const arthur = put(s, "p1", ARTHUR, 3)
    const ownRested = put(s, "p1", VANILLA, 1)
    ownRested.isRested = true
    const oppRested = put(s, "p2", VANILLA, 1)
    oppRested.isRested = true
    assert(act(s, "p1", { type: "attack", instanceId: arthur.instanceId }) === null, "アタック宣言が通る")
    assert(s.players.p1.field.spirits.includes(ownRested), "自分の疲労スピリットは場に残る")
    assert(!s.players.p2.field.spirits.includes(oppRested), "相手の疲労スピリットが破壊された")
}

console.log("すべてのチェックに合格しました 🎉（part1451）")
