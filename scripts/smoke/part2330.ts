// smoke パート2330（BS50-10thX03 獅機龍神ストライクヴルム・レオX：G50-31）
// - e1: 6色軽減シンボル（reductionAlsoColor）
// - e2: 相手のスピリット/ネクサスの効果を受けない（マジック・アルティメットは受ける）
// - e3: 【星界放】フラッシュで6色創界神＋自分のリザーブから計2個を自分のスピリットへ置いて回復
//   - 創界神1＋リザーブ1の混在支払い（対話で振り分けを選べる）
//   - リザーブのみ2個（創界神0枚。振り分け確認を出さずに即決）
//   - 創界神のみ2個（リザーブ0個。振り分け確認を出さずに即決）
//   - 創界神1＋リザーブ1＝合計ちょうど2個（1通りしかないので振り分け確認を出さない）
//   - リザーブのソウルコアを含めて支払える（通常コア＋ソウルコアがあるときはソウルコア確認が出る）
//   - 合計1個以下のときは起動できない
//   - すでに回復状態のときは起動できない
// - e4: Lv3で系統「光導」/「化神」を持つ自分のスピリットすべてに白シンボル1つを追加
import { assert, createGame, createInstance, enableSoulCore, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { coreZoneChoiceId, nexusKindRules } from "../../shared/rules"
import { instanceSymbolColors } from "../../shared/rules/symbols"
import { effectiveCost } from "../../shared/cost"
import { validateActivateAbility } from "../../server/src/logic/RuleValidator"

const LEO = "BS50-10thX03" // 獅機龍神ストライクヴルム・レオX
const STEIN = "BS50-10thX02" // 魔羯邪神シュタイン・ボルグX（光導/化神）
const GW_6 = "BS47-10thX02" // 創界神ダン（6色）
const GW_RED = "BS44-X07" // 創界神アポローン（赤1色・6色ではない）
const VANILLA = "BS01-002" // ロクケラトプス（コスト1赤）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）
const ULT = "BS24-058" // アルティメット・ドラグサウルス
const LOW = "BS01-001" // ゴラドン

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LEO).name === "獅機龍神ストライクヴルム・レオX", "BS50-10thX03")
    assert(getCard(GW_6).colors.length === 6, "創界神ダンは6色")
    assert(getCard(GW_RED).colors.length === 1, "創界神アポローンは1色")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.trashCores = 0
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => LOW)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 2): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function soulCoreIsOn(s: GameState, pid: PlayerId, instanceId: string): boolean {
    const sc = s.players[pid].soulCore
    return sc?.zone === "instance" && sc.instanceId === instanceId
}

function activateE3(s: GameState, leo: CardInstance): void {
    // フラッシュ起動にはバトル中である必要がある
    if (!s.battle) {
        const opp = s.players.p2.field.spirits[0] ?? putSpirit(s, "p2", VANILLA, 1)
        s.battle = { attackerPid: "p2", attackerInstanceId: opp.instanceId, blockerInstanceId: null, directed: false }
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
    }
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: leo.instanceId, effectId: "BS50-10thX03-e3" })
    assert(err === null, `activateE3 error: ${String(err)}`)
}

console.log("=== 1. e1: 6色軽減 & e2: 相手スピリット/ネクサス耐性 & e4: Lv3シンボル追加 ===")
{
    const s = game("leo-e1-e2-e4")
    // e1: 赤スピリット1体で軽減が効く（コスト8・軽減4 → 7）
    putSpirit(s, "p1", VANILLA, 1)
    assert(effectiveCost(s, "p1", getCard(LEO)) === 7, `e1: 赤シンボルで軽減が効く（cost=${effectiveCost(s, "p1", getCard(LEO))}）`)

    // e2: 相手スピリット・ネクサスの効果を受けない／マジック・アルティメットは受ける
    const leo = putSpirit(s, "p1", LEO, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const oppNx = createInstance(NEXUS, 1, 0)
    s.players.p2.field.nexuses.push(oppNx)
    const oppUlt = createInstance(ULT, 1, 1)
    s.players.p2.field.ultimates.push(oppUlt)

    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === leo.instanceId), "e2: 相手スピリットの破壊を受けない")

    resolveAction(s, "p2", oppNx, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === leo.instanceId), "e2: 相手ネクサスの破壊を受けない")

    resolveAction(s, "p2", oppUlt, { type: "exhaust", count: 1, filter: { kinds: ["spirit"] } })
    assert(leo.isRested, "e2: 相手アルティメットの効果は受ける")
    leo.isRested = false

    resolveAction(s, "p2", null, { type: "exhaust", count: 1, filter: { kinds: ["spirit"] } })
    assert(leo.isRested, "e2: 相手マジック（source=null）の効果は受ける")

    // e4: Lv3（コア4個）で光導/化神の自スピリットに白シンボル+1
    const stein = putSpirit(s, "p1", STEIN, 1)
    const nonKoudou = putSpirit(s, "p1", VANILLA, 1)
    const symBefore = instanceSymbolColors(stein).length
    const nonBefore = instanceSymbolColors(nonKoudou).length
    leo.cores = 4
    refreshLevelAsOverrides(s)
    assert(instanceSymbolColors(stein).length === symBefore + 1 && instanceSymbolColors(stein).includes("white"), "e4: Lv3で光導/化神に白シンボル+1")
    assert(instanceSymbolColors(nonKoudou).length === nonBefore, "e4: 光導/化神以外は増えない")
}

console.log("=== 2. e3 対話: 創界神1＋リザーブ1の混在支払い（振り分けを選べる） ===")
{
    const s = game("leo-e3-mix", true)
    const leo = putSpirit(s, "p1", LEO, 1)
    leo.isRested = true
    const gw = putGw(s, "p1", GW_6, 2)
    s.players.p1.reserve = 2

    activateE3(s, leo)
    assert(s.pendingChoice !== null && s.pendingChoice.coreSpread !== undefined, "混在: 2通り以上あるので coreSpread 選択が出る")
    const resId = coreZoneChoiceId("reserve", "p1")
    assert(s.pendingChoice!.candidates?.includes(gw.instanceId) && s.pendingChoice!.candidates?.includes(resId), "混在: 候補に創界神とリザーブが両方出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: gw.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.coreSpread?.remaining === 1, "混在: 1個目を選んだ後、残り1個の選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: resId })
    assert(s.pendingChoice === null, "混在: 2個目で完了")
    assert(gw.cores === 1 && s.players.p1.reserve === 1 && leo.cores === 3 && !leo.isRested, `混在: GW1＋リザ1→レオXに+2して回復（gw=${gw.cores}, res=${s.players.p1.reserve}, leo=${leo.cores}, rested=${leo.isRested}）`)
}

console.log("=== 3. e3 自動確定: リザーブのみ2個 / 創界神のみ2個 / 合計ちょうど2個 ===")
{
    // 3a. リザーブのみ（6色創界神なし・赤1色創界神あり）→ 確認なしでリザーブから2個
    const s1 = game("leo-e3-res-only", true)
    const leo1 = putSpirit(s1, "p1", LEO, 1)
    leo1.isRested = true
    const redGw = putGw(s1, "p1", GW_RED, 3)
    s1.players.p1.reserve = 3
    activateE3(s1, leo1)
    assert(s1.pendingChoice === null, "3a リザーブのみ: 取り元1つなので確認なしで即決")
    assert(redGw.cores === 3 && s1.players.p1.reserve === 1 && leo1.cores === 3 && !leo1.isRested, "3a: 赤1色創界神は使わずリザーブから2個で回復")

    // 3b. 創界神のみ（リザーブ0）→ 確認なしで創界神から2個
    const s2 = game("leo-e3-gw-only", true)
    const leo2 = putSpirit(s2, "p1", LEO, 1)
    leo2.isRested = true
    const gw2 = putGw(s2, "p1", GW_6, 3)
    s2.players.p1.reserve = 0
    activateE3(s2, leo2)
    assert(s2.pendingChoice === null, "3b 創界神のみ: 取り元1つなので確認なしで即決")
    assert(gw2.cores === 1 && leo2.cores === 3 && !leo2.isRested, "3b: 創界神から2個で回復")

    // 3c. 創界神1＋リザーブ1＝合計ちょうど2個 → 1通りしかないので確認なしで即決
    const s3 = game("leo-e3-exact-2", true)
    const leo3 = putSpirit(s3, "p1", LEO, 1)
    leo3.isRested = true
    const gw3 = putGw(s3, "p1", GW_6, 1)
    s3.players.p1.reserve = 1
    activateE3(s3, leo3)
    assert(s3.pendingChoice === null, "3c 合計ちょうど2個: 1通りしかないので確認なしで即決")
    assert(gw3.cores === 0 && s3.players.p1.reserve === 0 && leo3.cores === 3 && !leo3.isRested, "3c: GW1＋リザ1で回復")
}

console.log("=== 4. e3 リザーブのソウルコアの扱い（placeCores と同じ） ===")
{
    // 4a. リザーブに通常1＋ソウルコア1（計2）→ 1通りしかないのでソウルコアも含めて即決移動
    const s1 = game("leo-e3-soul-exact", true)
    enableSoulCore(s1)
    const leo1 = putSpirit(s1, "p1", LEO, 1)
    leo1.isRested = true
    s1.players.p1.reserve = 2 // 通常1＋ソウルコア1＝計2
    s1.players.p1.soulCore = { zone: "reserve" }
    activateE3(s1, leo1)
    assert(s1.pendingChoice === null, "4a ソウルコア込みちょうど2: 即決")
    assert(
        s1.players.p1.reserve === 0 && leo1.cores === 3 && soulCoreIsOn(s1, "p1", leo1.instanceId) && !leo1.isRested,
        `4a: ソウルコアもレオXへ移って回復（res=${s1.players.p1.reserve}, leo=${leo1.cores}, soul=${JSON.stringify(s1.players.p1.soulCore)}）`,
    )

    // 4b. リザーブに通常2＋ソウルコア1（計3）→ ソウルコアを含めるかの確認が出る
    const s2 = game("leo-e3-soul-ask", true)
    enableSoulCore(s2)
    const leo2 = putSpirit(s2, "p1", LEO, 1)
    leo2.isRested = true
    s2.players.p1.reserve = 3 // 通常2＋ソウルコア1＝計3
    s2.players.p1.soulCore = { zone: "reserve" }
    activateE3(s2, leo2)
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "option", "4b ソウルコア選択: 確認が出る")
    // 「[ソウルコア]を含める」を選ぶ
    handleAction(s2, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" })
    assert(s2.pendingChoice === null, "4b: 選択後に解決完了")
    assert(
        s2.players.p1.reserve === 1 && leo2.cores === 3 && soulCoreIsOn(s2, "p1", leo2.instanceId) && !leo2.isRested,
        `4b: ソウルコアを含めて移動し回復（res=${s2.players.p1.reserve}, leo=${leo2.cores}, soul=${JSON.stringify(s2.players.p1.soulCore)}）`,
    )
}

console.log("=== 5. e3 起動不可条件: 合計1個以下／すでに回復状態 ===")
{
    const s1 = game("leo-e3-short")
    const leo1 = putSpirit(s1, "p1", LEO, 1)
    leo1.isRested = true
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    s1.battle = { attackerPid: "p2", attackerInstanceId: opp1.instanceId, blockerInstanceId: null, directed: false }
    putGw(s1, "p1", GW_6, 1)
    s1.players.p1.reserve = 0
    assert(validateActivateAbility(s1, "p1", leo1.instanceId, "BS50-10thX03-e3") !== null, "合計1個では起動できない")

    const s2 = game("leo-e3-refreshed")
    const leo2 = putSpirit(s2, "p1", LEO, 1)
    leo2.isRested = false
    const opp2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.battle = { attackerPid: "p2", attackerInstanceId: opp2.instanceId, blockerInstanceId: null, directed: false }
    putGw(s2, "p1", GW_6, 3)
    s2.players.p1.reserve = 3
    assert(validateActivateAbility(s2, "p1", leo2.instanceId, "BS50-10thX03-e3") !== null, "すでに回復状態では起動できない")
}

console.log("すべてのチェックに合格しました 🎉（part2330）")
