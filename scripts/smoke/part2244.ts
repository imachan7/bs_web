// part2244: CB10 u11（CB10-048・059・065）と部品 F1012-16・F1012-18 のスモークテスト
import assert from "node:assert/strict"
import { assert as countPass } from "./helpers"
import { createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"
import { attachBrave, destroyCombinedBrave } from "../../server/src/logic/brave"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { effectiveCost } from "../../shared/cost"
import { instanceSymbolCount, symbolUnitsForInstance } from "../../shared/rules/symbols"
import type { GameState } from "../../server/src/type"

const RYUGEN = "CB10-048" // 仮面ライダー龍玄・黄泉 ヨモツヘグリアームズ（緑/紫・コスト5・煌臨アームズ＆コスト3以上・ライフ1ボイド代替・黄扱い・召喚/煌臨時コア+2）
const FOURZE = "CB10-059" // 仮面ライダーフォーゼ メテオなでしこフュージョンステイツ（白・コスト10・仮面/武装・チェンジ・アタック時ブレイヴ1つにつき白シンボル+1）
const DUKE = "CB10-065" // 仮面ライダーデューク ドラゴンエナジーアームズ（青・コスト7・仮面・バースト相手アタック後・アタック時バースト確認→同色アームズ破棄でバースト破棄）

const ARMS_Y4 = "CB09-058" // 仮面ライダーグリドン ドングリアームズ（黄・コスト4・アームズ）
const ARMS_R7 = "SD42-CP07" // 仮面ライダー鎧武 オレンジアームズ（赤・コスト7・アームズ）
const MASK_BUSOU_3 = "CB09-047" // 仮面ライダーフォーゼ ベースステイツ ［2］（白・コスト3・仮面/武装）
const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・非アームズ）
const GREEN_BIG = "BS01-073" // 極彩鳥ヴァルペルチャー（緑・コスト8・非アームズ）
const RED_COST6 = "BS01-019" // コスト6確認用スピリット（後でコスト確認）
const YELLOW_SPIRIT = "BS05-045" // ドワッフー・セブン（黄・コスト7）
const BRAVE_W = "BS16-058" // サテライド・バード（白ブレイヴ・コスト4・シンボルなし）
const BURST_IMMUNE_RED = "BS44-012" // 超弩級星艦シュバルツシルト・ドラゴン（赤・ライフ減少後バースト・トラッシュに星竜でバースト耐性）
const OPP_LIFE_LOST = "BS44-073" // 相手ライフ減少時1ドロー（自分アタックステップ）

function makeState(): GameState {
    const deck = { [RED_VANILLA]: 40 }
    const s = createGame("test", { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function setupFlash(s: GameState, turnPlayer: "p1" | "p2" = "p1", priorityPlayer: "p1" | "p2" = "p1"): void {
    s.turnPlayer = turnPlayer
    s.phase = "attack"
    const atkOwner = s.players[turnPlayer]
    const attacker = atkOwner.field.spirits[0] ?? createInstance(RED_VANILLA, 1, 2)
    if (!atkOwner.field.spirits.includes(attacker)) atkOwner.field.spirits.push(attacker)
    s.battle = {
        attackerPid: turnPlayer,
        attackerInstanceId: attacker.instanceId,
        blockerInstanceId: null,
        directed: false,
    }
    s.isFlashTiming = true
    s.priorityPlayer = priorityPlayer
    s.flashCount = 0
}

// =====================================================================
// 1. CB10-048（F1012-16：ライフ1個ボイド代替煌臨・Q13911・黄扱い・召喚/煌臨時）
// =====================================================================
console.log("=== 1. CB10-048: ソウルコア払い・ライフ1ボイド払い・Q13911・対象絞り・バースト抑止 ===")
{
    // 1a. 通常煌臨（ソウルコアをトラッシュに置く）＋ handUsageOptions に2ボタン出る
    const s = makeState()
    const host = createInstance(ARMS_Y4, 1, 2)
    s.players.p1.field.spirits.push(host)
    s.players.p1.hand = [RYUGEN]
    setupFlash(s, "p1", "p1")

    const opts = handUsageOptions(s, "p1", 0).filter((o) => o.kind === "kourin")
    assert.equal(opts.length, 2, "手札のCB10-048は通常煌臨と煌臨(ライフ)の2ボタンが出る")
    assert(opts.some((o) => o.label === "煌臨" && o.usable && o.action.payLifeToVoid === undefined), "通常煌臨が使える")
    assert(opts.some((o) => o.label === "煌臨(ライフ)" && o.usable && o.action.payLifeToVoid === true), "煌臨(ライフ)が使える")

    assert.equal(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), null)
    assert.equal(host.cardId, RYUGEN, "通常煌臨でCB10-048が重なる")
    assert.deepEqual(s.players.p1.soulCore, { zone: "trash" }, "通常煌臨ではソウルコアがトラッシュへ移る")
    assert.equal(s.players.p1.life, 5, "通常煌臨ではライフは減らない")
    assert.equal(host.cores, 4, "煌臨時効果でボイドからコア+2（2→4）")
}
{
    // 1b. ライフ1個ボイド払い（payLifeToVoid: true）：ソウルコアは動かず、ライフ-1（ボイドへ）、自バースト不発、相手「相手のライフが減ったとき」は誘発
    const s = makeState()
    const host = createInstance(ARMS_Y4, 1, 2)
    s.players.p1.field.spirits.push(host)
    s.players.p1.hand = [RYUGEN]
    s.players.p1.burst = BURST_IMMUNE_RED
    s.players.p1.burstSet = true
    const oppWatcher = createInstance(OPP_LIFE_LOST, 1, 1)
    s.players.p2.field.nexuses.push(oppWatcher)
    const p2Attacker = createInstance(RED_VANILLA, 1, 2)
    s.players.p2.field.spirits.push(p2Attacker)
    // p2のターンのアタックステップ（BS44-073の「自分のアタックステップ」を満たす）
    setupFlash(s, "p2", "p1")
    const p1ReserveBefore = s.players.p1.reserve
    const p1TrashBefore = s.players.p1.trashCores
    const p2HandBefore = s.players.p2.hand.length

    assert.equal(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId, payLifeToVoid: true }), null)
    assert.equal(host.cardId, RYUGEN, "ライフ払いでCB10-048が重なる")
    assert.deepEqual(s.players.p1.soulCore, { zone: "reserve" }, "ライフ払いではソウルコアはリザーブに残る")
    assert.equal(s.players.p1.life, 4, "ライフが1減る（5→4）")
    assert.equal(s.players.p1.reserve, p1ReserveBefore, "ライフのコアはリザーブではなくボイドへ行く")
    assert.equal(s.players.p1.trashCores, p1TrashBefore, "ライフのコアはトラッシュではなくボイドへ行く")
    assert.equal(host.cores, 4, "煌臨時効果でボイドからコア+2（2→4）")
    assert.equal(s.players.p1.burst, BURST_IMMUNE_RED, "この効果のライフ減少では自分のバーストは発動できない")
    assert.equal(s.players.p2.hand.length, p2HandBefore + 1, "相手側の『相手のライフが減ったとき』(BS44-073)は誘発して1ドローする")
}
{
    // 1c. Q13911：ソウルコアがトラッシュにあると、通常煌臨もライフ払いもできない
    const s = makeState()
    const host = createInstance(ARMS_Y4, 1, 2)
    s.players.p1.field.spirits.push(host)
    s.players.p1.hand = [RYUGEN]
    s.players.p1.soulCore = { zone: "trash" }
    setupFlash(s, "p1", "p1")

    const opts = handUsageOptions(s, "p1", 0).filter((o) => o.kind === "kourin")
    assert(opts.every((o) => !o.usable), "ソウルコアがトラッシュにあるときは通常・ライフ払いともに不可（Q13911）")
    assert.notEqual(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId, payLifeToVoid: true }), null, "handleActionも拒否する")
}
{
    // 1d. ライフ1（通常コア）でライフ払いするとライフ0になって負ける／ライフ1がソウルコアのみならボイドへ置けず不可（Q991）
    const s = makeState()
    const host = createInstance(ARMS_Y4, 1, 2)
    s.players.p1.field.spirits.push(host)
    s.players.p1.hand = [RYUGEN]
    s.players.p1.life = 1
    setupFlash(s, "p1", "p1")
    assert.equal(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId, payLifeToVoid: true }), null)
    assert.equal(s.players.p1.life, 0, "ライフ1→0")
    assert.equal(s.winner, "p2", "ライフ1で使うと敗北する")

    const s2 = makeState()
    const host2 = createInstance(ARMS_Y4, 1, 2)
    s2.players.p1.field.spirits.push(host2)
    s2.players.p1.hand = [RYUGEN]
    s2.players.p1.life = 1
    s2.players.p1.soulCore = { zone: "life" }
    setupFlash(s2, "p1", "p1")
    assert.notEqual(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId, payLifeToVoid: true }), null, "ライフがソウルコア1個だけならボイドへ置けず不可")

    // 永久凍土の王都（BS14-084）は、ライフを払って0にするコストを止める（COST_MODEL §9）。ライフ2なら払える
    for (const life of [1, 2]) {
        const s3 = makeState()
        const host3 = createInstance(ARMS_Y4, 1, 2)
        s3.players.p1.field.spirits.push(host3)
        s3.players.p1.field.nexuses.push(createInstance("BS14-084", 1, 5))
        s3.players.p1.hand = [RYUGEN]
        s3.players.p1.life = life
        setupFlash(s3, "p1", "p1")
        const err = handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host3.instanceId, payLifeToVoid: true })
        assert.equal(err === null, life === 2, `ライフを0にする支払いだけ断られる（ライフ${life}）: ${err}`)
    }
}
{
    // 1e. 対象絞り（コスト2以下／非「アームズ」には煌臨できない）
    const s = makeState()
    const nonArms = createInstance(GREEN_BIG, 1, 2) // コスト8だが非アームズ
    const armsCost2 = createInstance(ARMS_Y4, 1, 2) // 本来コスト4だが期間効果でコスト2扱い
    s.players.p1.field.spirits.push(nonArms, armsCost2)
    s.timedEffects.push({
        ownerPid: "p1",
        until: "turn",
        target: { kind: "instance", instanceId: armsCost2.instanceId },
        content: [{ type: "cost", amount: 0, setTo: 2 }],
    })
    s.players.p1.hand = [RYUGEN]
    setupFlash(s, "p1", "p1")

    assert.notEqual(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonArms.instanceId }), null, "非アームズには煌臨不可")
    assert.notEqual(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: armsCost2.instanceId }), null, "コスト2以下のアームズには煌臨不可")
}
{
    // 1f. 黄シンボル・軽減シンボル扱い（e2a/e2b）＋ 召喚時コア+2（e3a）
    const s = makeState()
    s.players.p1.field.spirits.push(createInstance(YELLOW_SPIRIT, 1, 1), createInstance(YELLOW_SPIRIT, 1, 1))
    assert.equal(effectiveCost(s, "p1", getCard(RYUGEN)), 3, "緑軽減2を黄シンボル2つで軽減できる（5-2=3）")
    s.players.p1.hand = [RYUGEN]
    assert.equal(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }), null)
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === RYUGEN)!
    assert(summoned !== undefined, "CB10-048が召喚された")
    assert.equal(summoned.cores, 3, "召喚時効果でボイドからコア+2（1→3）")
    assert(symbolUnitsForInstance(summoned).some((u) => u.includes("yellow")), "場のCB10-048は黄シンボルとしても扱う")
    assert(symbolUnitsForInstance(summoned).some((u) => u.includes("green")), "本来の緑シンボルも持つ")
}

// =====================================================================
// 2. CB10-059（【チェンジ】と Lv2-3 アタック時ブレイヴ1つにつき白シンボル+1）
// =====================================================================
countPass(true, "1. CB10-048: ソウルコア払い・ライフ1ボイド払い・Q13911・対象絞り・バースト抑止")
console.log("=== 2. CB10-059: チェンジ（ブレイヴ2/0・入れ替え絞り）とアタック時シンボル追加 ===")
{
    // 2a. ブレイヴ2つでチェンジ→相手2体をデッキ下へ戻し、「仮面」＆「武装」コスト7以上と回復状態で入れ替える
    const s = makeState()
    const swapTarget = createInstance(FOURZE, 1, 2) // 仮面＆武装・コスト10
    swapTarget.isRested = true
    const brave1 = createInstance(BRAVE_W, 1, 0)
    const brave2 = createInstance(BRAVE_W, 1, 1)
    s.players.p1.field.spirits.push(swapTarget)
    attachBrave(s, "p1", swapTarget, brave1)
    s.players.p1.field.spirits.push(brave2) // 単独ブレイヴ1＋合体ブレイヴ1＝自分のブレイヴ2つ
    const opp1 = createInstance(RED_VANILLA, 1, 1)
    const opp2 = createInstance(GREEN_BIG, 1, 1)
    const opp3 = createInstance(YELLOW_SPIRIT, 1, 1)
    s.players.p2.field.spirits.push(opp1, opp2, opp3)
    s.players.p1.hand = [FOURZE]
    setupFlash(s, "p1", "p1")

    const deckBefore = s.players.p2.deck.length
    assert.equal(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-059-e1" }), null)
    assert.equal(s.players.p2.field.spirits.length, 1, "自分のブレイヴ2つで相手2体をデッキの下へ戻す（3→1）")
    assert.equal(s.players.p2.deck.length, deckBefore + 2, "相手デッキが2枚増える")
    assert.equal(swapTarget.isRested, false, "回復状態で入れ替わる")
    assert.equal(s.players.p1.hand.length, 1, "入れ替え元のカードが手札に戻る")
}
{
    // 2b. ブレイヴ0でチェンジ→相手は戻らないが、入れ替えはできる
    const s = makeState()
    const swapTarget = createInstance(FOURZE, 1, 2)
    swapTarget.isRested = true
    s.players.p1.field.spirits.push(swapTarget)
    s.players.p2.field.spirits.push(createInstance(RED_VANILLA, 1, 1))
    s.players.p1.hand = [FOURZE]
    setupFlash(s, "p1", "p1")

    assert.equal(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-059-e1" }), null)
    assert.equal(s.players.p2.field.spirits.length, 1, "ブレイヴ0では相手を戻さない")
    assert.equal(swapTarget.isRested, false, "ブレイヴ0でも入れ替えはできる")
    assert.equal(s.players.p1.hand.length, 1, "入れ替え元のカードが手札に戻る")
}
{
    // 2c. 入れ替え先の絞り込み：「仮面」のみコスト7（CB10-065）や「仮面」＆「武装」コスト3（CB09-047）とは入れ替えられない
    const s = makeState()
    const onlyKamen = createInstance(DUKE, 1, 2) // 仮面のみ・コスト7
    const lowCost = createInstance(MASK_BUSOU_3, 1, 2) // 仮面＆武装・コスト3
    s.players.p1.field.spirits.push(onlyKamen, lowCost)
    s.players.p1.hand = [FOURZE]
    setupFlash(s, "p1", "p1")

    assert.equal(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-059-e1" }), null)
    assert.equal(s.players.p1.hand.length, 0, "対象がいないためCB10-059は破棄される")
    assert(s.players.p1.trashCards.includes(FOURZE), "CB10-059がトラッシュに置かれた")
}
{
    // 2d. Lv2-3アタック時シンボル追加（Q13929）：Lv1は増えない／非アタック・ブロック中は増えない／アタック中はブレイヴ数ぶん増え、バトル中にブレイヴが減るとシンボルも減る
    const s = makeState()
    const fourze = createInstance(FOURZE, 1, 1) // Lv1（コア1）
    const b1 = createInstance(BRAVE_W, 1, 0)
    const b2 = createInstance(BRAVE_W, 1, 0)
    s.players.p1.field.spirits.push(fourze)
    attachBrave(s, "p1", fourze, b1)
    attachBrave(s, "p1", fourze, b2)

    // Lv1でアタック中 → 増えない（基本1つだけ）
    s.phase = "attack"
    s.battle = { attackerPid: "p1", attackerInstanceId: fourze.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s)
    assert.equal(instanceSymbolCount(fourze), 1, "Lv1ではアタック中でもシンボルは増えない")

    // Lv2（コア2）で非アタック中（メインステップ）→ 増えない
    fourze.cores = 2
    s.phase = "main"
    s.battle = null
    refreshLevelAsOverrides(s)
    assert.equal(instanceSymbolCount(fourze), 1, "Lv2でもアタック中でなければ増えない")

    // Lv2でブロック中 → 増えない
    const oppAtk = createInstance(RED_VANILLA, 1, 2)
    s.players.p2.field.spirits.push(oppAtk)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.battle = { attackerPid: "p2", attackerInstanceId: oppAtk.instanceId, blockerInstanceId: fourze.instanceId, directed: false }
    refreshLevelAsOverrides(s)
    assert.equal(instanceSymbolCount(fourze), 1, "ブロック中は増えない")

    // Lv2でアタック中＋ブレイヴ2つ → 白シンボル+2（合計3つ）
    s.turnPlayer = "p1"
    s.battle = { attackerPid: "p1", attackerInstanceId: fourze.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s)
    assert.equal(instanceSymbolCount(fourze), 3, "Lv2アタック中・ブレイヴ2つで白シンボル3つ（基本1+追加2）")

    // バトル中にブレイヴが1つ減ったらシンボルも1つ減る
    destroyCombinedBrave(s, "p1", fourze, b2)
    refreshLevelAsOverrides(s)
    assert.equal(instanceSymbolCount(fourze), 2, "バトル中にブレイヴが減るとシンボルも即座に減る（3→2）")
}
{
    // 2e. 【チェンジ】で入れ替わって途中からアタックしているときも白シンボルが追加される
    const s = makeState()
    const attacker = createInstance(FOURZE, 1, 2) // 仮面＆武装・コスト10（入れ替え元として使う）
    const brave = createInstance(BRAVE_W, 1, 0)
    s.players.p1.field.spirits.push(attacker)
    attachBrave(s, "p1", attacker, brave)
    s.players.p1.hand = [FOURZE]
    s.phase = "attack"
    s.battle = { attackerPid: "p1", attackerInstanceId: attacker.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.flashCount = 0

    assert.equal(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB10-059-e1" }), null)
    const swapped = s.players.p1.field.spirits.find((sp) => sp.instanceId === s.battle?.attackerInstanceId)!
    assert.equal(swapped.cardId, FOURZE, "入れ替え後もアタック中のCB10-059")
    assert.equal(instanceSymbolCount(swapped), 2, "【チェンジ】で途中からアタックしてもブレイヴ1つ分の白シンボル+1が付く（1+1=2）")
}

// =====================================================================
// 3. CB10-065（バースト：ブレイヴコスト無視6以下破壊＋召喚／F1012-18：アタック時バースト確認→同色アームズ破棄で破棄）
// =====================================================================
countPass(true, "2. CB10-059: チェンジ（ブレイヴ2/0・入れ替え絞り）とアタック時シンボル追加")
console.log("=== 3. CB10-065: バースト（ブレイヴコスト無視）とアタック時バースト確認・同色アームズ破棄 ===")
{
    // 3a. バースト：ブレイヴのコストを無視してコスト6以下を破壊（合体で合計コスト10のコスト6スピリットを破壊し、コスト8は破壊しない）
    const s = makeState()
    s.turnPlayer = "p2"
    s.phase = "attack"
    const cost5 = createInstance(RED_COST6, 1, 2)
    assert.equal(getCard(RED_COST6).cost, 5, "fixture確認: 本体コスト5（ブレイヴ4合体で合計コスト9）")
    const brave = createInstance(BRAVE_W, 1, 0) // コスト4 → 合体中コスト9
    const cost8 = createInstance(GREEN_BIG, 1, 2)
    s.players.p2.field.spirits.push(cost5, cost8)
    attachBrave(s, "p2", cost5, brave)
    s.players.p1.burst = DUKE
    s.players.p1.burstSet = true

    assert.equal(handleAction(s, "p2", { type: "attack", instanceId: cost8.instanceId }), null)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === cost5.instanceId), "ブレイヴのコストを無視して本体コスト5（合計9）スピリットを破壊した")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === cost8.instanceId), "コスト8スピリットは破壊されない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DUKE), "バースト効果発揮後にCB10-065が召喚された")
}
{
    // 3b. アタック時（対話モード）：赤いバーストを確認→観戦者・相手に漏れない→赤い「アームズ」だけ選べて破棄→バースト破棄
    const s = makeState()
    s.interactiveTargets = true
    const duke = createInstance(DUKE, 1, 3) // Lv2
    s.players.p1.field.spirits.push(duke)
    s.players.p1.hand = [DUKE, ARMS_R7, ARMS_R7] // 青アームズ（色違い）と赤アームズ2枚（同色）
    s.players.p2.burst = BURST_IMMUNE_RED // 赤（トラッシュに星竜なし＝耐性なし）
    s.players.p2.burstSet = true
    s.phase = "attack"

    assert.equal(handleAction(s, "p1", { type: "attack", instanceId: duke.instanceId }), null)
    // 1段目：任意効果を使うか確認
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "任意アタック時効果の確認待ち")
    assert.equal(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }), null)

    // 見た直後：見た本人には見えるが、相手・観戦者・ログには漏れない
    assert.equal(s.players.p1.peekedOpponentBurstCardId, BURST_IMMUNE_RED, `state.peeked=${String(s.players.p1.peekedOpponentBurstCardId)} burst=${String(s.players.p2.burst)} choice=${s.pendingChoice?.kind}:${s.pendingChoice?.prompt}`)
    assert.equal(viewFor(s, { kind: "player", pid: "p1" }).players.p1.peekedOpponentBurstCardId, BURST_IMMUNE_RED, "見た本人のViewにはバーストIDが見える")
    assert.equal(viewFor(s, { kind: "player", pid: "p2" }).players.p1.peekedOpponentBurstCardId, undefined, "相手のViewには漏れない")
    assert.equal(viewFor(s, { kind: "spectator", bottom: "p1", shownHands: [] }).players.p1.peekedOpponentBurstCardId, undefined, "観戦者のViewには漏れない")
    assert(!s.log.some((line) => line.includes(getCard(BURST_IMMUNE_RED).name)), "共通ログにバーストのカード名が漏れない")

    // 2段目：pay の確認待ち（「支払う」）があれば答える
    if (s.pendingChoice !== null && s.pendingChoice.kind === "option") {
        assert.equal(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }), null)
    }

    // 3段目：破棄する手札の確認（赤いアームズ＝index 1, 2 だけが候補）
    const cardChoice = s.pendingChoice as GameState["pendingChoice"]
    assert(cardChoice !== null && cardChoice.kind === "card", "破棄する手札の選択待ちになる")
    assert.deepEqual(cardChoice.cardIndices, [1, 2], "同色のアームズ(index 1, 2)だけが候補になり、色違いアームズ(index 0)は候補に入らない")
    assert.equal(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 }), null)

    assert.deepEqual(s.players.p1.hand, [DUKE, ARMS_R7], "選んだ赤いアームズ1枚だけが手札から破棄された")
    assert.equal(s.players.p2.burst, null, "相手のバーストが破棄された")
    assert(s.players.p2.trashCards.includes(BURST_IMMUNE_RED), "相手のバーストがトラッシュに置かれた")
}
{
    // 3c. 多色との1色一致（Q13938）：緑単色バーストに対し、緑/紫の「アームズ」（CB10-048）は1色重なるため破棄できる
    // また、緑/紫＋黄シンボル扱い(symbolOnly)のCB10-048バーストに対して黄「アームズ」はカード色が一致しないため破棄できない（Q13910）
    const s = makeState()
    const duke = createInstance(DUKE, 1, 3) // Lv2
    s.players.p1.field.spirits.push(duke)
    s.players.p1.hand = [RYUGEN] // 緑/紫アームズ
    s.players.p2.burst = GREEN_BIG // 緑単色
    s.players.p2.burstSet = true
    s.phase = "attack"

    assert.equal(handleAction(s, "p1", { type: "attack", instanceId: duke.instanceId }), null)
    assert.equal(s.players.p1.hand.length, 0, "1色重なる緑/紫アームズを破棄できた（Q13938）")
    assert.equal(s.players.p2.burst, null, "相手のバーストが破棄された")

    const sSymbolOnly = makeState()
    const dSym = createInstance(DUKE, 1, 3)
    sSymbolOnly.players.p1.field.spirits.push(dSym)
    sSymbolOnly.players.p1.hand = [ARMS_Y4] // 黄アームズ
    sSymbolOnly.players.p2.burst = RYUGEN // 緑/紫（黄はシンボルのみ）
    sSymbolOnly.players.p2.burstSet = true
    sSymbolOnly.phase = "attack"
    assert.equal(handleAction(sSymbolOnly, "p1", { type: "attack", instanceId: dSym.instanceId }), null)
    assert.equal(sSymbolOnly.players.p1.hand.length, 1, "シンボルのみ黄扱いのCB10-048は黄カードではないため破棄できない（Q13910）")
    assert.equal(sSymbolOnly.players.p2.burst, RYUGEN, "バーストは裏向きのまま残る")
}
{
    // 3d. 動かない場面：色違いアームズしかない／同色だが非アームズしかない／相手のバーストが無い／効果を受けないバースト（Q13940）
    // (i) 色違いアームズしかない → 見るだけで破棄できず裏向きのまま（Q13939）
    const s1 = makeState()
    const d1 = createInstance(DUKE, 1, 3)
    s1.players.p1.field.spirits.push(d1)
    s1.players.p1.hand = [DUKE] // 青アームズ（赤バーストと色違い）
    s1.players.p2.burst = BURST_IMMUNE_RED
    s1.players.p2.burstSet = true
    s1.phase = "attack"
    assert.equal(handleAction(s1, "p1", { type: "attack", instanceId: d1.instanceId }), null)
    assert.equal(s1.players.p1.peekedOpponentBurstCardId, BURST_IMMUNE_RED, "内容は見た")
    assert.equal(s1.players.p1.hand.length, 1, "色違いアームズは破棄できない")
    assert.equal(s1.players.p2.burst, BURST_IMMUNE_RED, "バーストは裏向きのまま残る（Q13939）")

    // (ii) 同色だが非アームズしかない → 破棄できない
    const s2 = makeState()
    const d2 = createInstance(DUKE, 1, 3)
    s2.players.p1.field.spirits.push(d2)
    s2.players.p1.hand = [RED_VANILLA] // 赤だが非アームズ
    s2.players.p2.burst = BURST_IMMUNE_RED
    s2.players.p2.burstSet = true
    s2.phase = "attack"
    assert.equal(handleAction(s2, "p1", { type: "attack", instanceId: d2.instanceId }), null)
    assert.equal(s2.players.p1.hand.length, 1, "非アームズは破棄できない")
    assert.equal(s2.players.p2.burst, BURST_IMMUNE_RED, "バーストは残る")

    // (iii) 相手のバーストが無い
    const s3 = makeState()
    const d3 = createInstance(DUKE, 1, 3)
    s3.players.p1.field.spirits.push(d3)
    s3.players.p1.hand = [ARMS_R7]
    s3.players.p2.burst = null
    s3.players.p2.burstSet = false
    s3.phase = "attack"
    assert.equal(handleAction(s3, "p1", { type: "attack", instanceId: d3.instanceId }), null)
    assert.equal(s3.players.p1.hand.length, 1, "バーストが無ければ何も破棄されない")

    // (iv) 効果を受けないバースト（Q13940）：公開だけして見たことにならず、手札破棄もバースト破棄も起きない
    const s4 = makeState()
    const d4 = createInstance(DUKE, 1, 3)
    s4.players.p1.field.spirits.push(d4)
    s4.players.p1.hand = [ARMS_R7] // 赤アームズあり
    s4.players.p2.burst = BURST_IMMUNE_RED
    s4.players.p2.burstSet = true
    s4.players.p2.trashCards = [BURST_IMMUNE_RED] // 星竜がトラッシュにあるのでバースト耐性ON
    s4.phase = "attack"
    assert.equal(handleAction(s4, "p1", { type: "attack", instanceId: d4.instanceId }), null)
    assert.equal(s4.players.p1.peekedOpponentBurstCardId, undefined, "耐性バーストは見たことにならない（Q13940）")
    assert.equal(s4.players.p1.hand.length, 1, "続きの破棄は発揮しない")
    assert.equal(s4.players.p2.burst, BURST_IMMUNE_RED, "バーストは裏向きのまま残る")
}

countPass(true, "3. CB10-065: バースト（ブレイヴコスト無視）とアタック時バースト確認・同色アームズ破棄")
console.log("すべてのチェックに合格しました 🎉（part2244）")
