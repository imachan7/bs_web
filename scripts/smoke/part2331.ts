// smoke パート2331（BS51-10thX01 白羊樹神セフィロ・アリエスX：G51-21）
// - e1: 6色軽減シンボル（reductionAlsoColor）
// - e2: 遊精/光導以外のスピリット・アルティメットは疲労状態で召喚される（Q8156, Q8157）
//   - 遊精・光導のスピリット、ブレイヴは回復状態で召喚される
// - e3: 【星界放】Lv2-3 フラッシュで6色創界神コア2→自分のスピリットに置き、次の自分スタートステップまで
//   - モード選択（回復 or コア固定ロック）
//   - ロック中、お互いのスピリット・アルティメット・通常ネクサス上のコアは効果・コスト・手動移動・【転召】で取り除けない
//   - ロック後に新しく召喚されたスピリットにも掛かる
//   - 創界神ネクサス上のコアはロック対象外（【星界放】など創界神からの移動はできる）
//   - リザーブから新しくコアを置くこと・破壊などフィールドを離れるときのコア移動は止めない
//   - 次の自分のスタートステップでロックが切れる
//   - ターン1回はロック側のみに掛かり、回復側は同じターンに何度でも使える（回復済みなら回復側は選べない）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { nexusKindRules } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { validateActivateAbility, validateSummon } from "../../server/src/logic/RuleValidator"

const ARIES = "BS51-10thX01" // 白羊樹神セフィロ・アリエスX
const STEIN = "BS50-10thX02" // 魔羯邪神シュタイン・ボルグX（光導）
const GW_6 = "BS47-10thX02" // 創界神ダン（6色）
const VANILLA = "BS01-002" // ロクケラトプス（コスト1赤・非遊精/非光導）
const YUSEI = "BS01-061" // エイプウィップ（遊精）
const NEXUS = "BS01-098" // 燃えさかる戦場（通常ネクサス）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（アルティメット）
const BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（ブレイヴ）
const TENSHO = "BS08-016" // 【転召：コスト1以上/トラッシュ】
const LOW = "BS01-001" // ゴラドン

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ARIES).name === "白羊樹神セフィロ・アリエスX", "BS51-10thX01")
    assert(getCard(YUSEI).family.includes("遊精"), "BS01-061は遊精")
    assert(getCard(TENSHO).effects.some((e) => e.kind === "keyword" && e.keyword === "tensho"), "BS08-016は転召持ち")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 15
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 3): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 6): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function activateE3(s: GameState, aries: CardInstance): void {
    if (!s.battle) {
        const opp = s.players.p2.field.spirits[0] ?? putSpirit(s, "p2", VANILLA, 1)
        s.battle = { attackerPid: "p2", attackerInstanceId: opp.instanceId, blockerInstanceId: null, directed: false }
        s.isFlashTiming = true
        s.priorityPlayer = "p1"
    }
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: aries.instanceId, effectId: "BS51-10thX01-e3" })
    assert(err === null, `activateE3 error: ${String(err)}`)
}

console.log("=== 1. e1: 6色軽減 & e2: 遊精/光導以外の疲労召喚（Q8156, Q8157） ===")
{
    const s = game("aries-e1-e2")
    putSpirit(s, "p1", VANILLA, 1)
    assert(effectiveCost(s, "p1", getCard(ARIES)) === 5, `e1: 赤シンボルで軽減（cost=${effectiveCost(s, "p1", getCard(ARIES))}）`)

    putSpirit(s, "p1", ARIES, 1)
    s.players.p1.hand = [VANILLA, YUSEI, STEIN, BRAVE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "VANILLA 召喚")
    const summonedVanilla = s.players.p1.field.spirits.find((sp) => sp.cardId === VANILLA && sp.summonedTurn === s.turn)!
    assert(summonedVanilla.isRested, "e2 (Q8156): 遊精/光導以外のスピリットは疲労状態で召喚")

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "YUSEI 召喚")
    const summonedYusei = s.players.p1.field.spirits.find((sp) => sp.cardId === YUSEI)!
    assert(!summonedYusei.isRested, "e2: 遊精スピリットは回復状態で召喚")

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "STEIN 召喚")
    const summonedStein = s.players.p1.field.spirits.find((sp) => sp.cardId === STEIN)!
    assert(!summonedStein.isRested, "e2: 光導スピリットは回復状態で召喚")

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "BRAVE 召喚")
    const summonedBrave = s.players.p1.field.spirits.find((sp) => sp.cardId === BRAVE)!
    assert(!summonedBrave.isRested, "e2 (Q8157): ブレイヴは疲労召喚の対象外で回復状態")

    // アルティメット（非遊精/非光導）も疲労状態で召喚される（召喚条件を満たすため赤スピリットあり）
    s.players.p1.hand = [ULT]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ULT 召喚")
    const summonedUlt = s.players.p1.field.ultimates.find((u) => u.cardId === ULT)!
    assert(summonedUlt.isRested, "e2: 遊精/光導以外のアルティメットも疲労状態で召喚")
}

console.log("=== 2. e3 コアロック: 効果・コスト・手動移動・転召を止め、創界神/リザーブ配置/離脱は止めない ===")
{
    const s = game("aries-e3-lock", true)
    const aries = putSpirit(s, "p1", ARIES, 3) // Lv2
    aries.isRested = true
    const gw = putGw(s, "p1", GW_6, 6)
    const ownNx = createInstance(NEXUS, 1, 2)
    s.players.p1.field.nexuses.push(ownNx)
    const ownUlt = createInstance(ULT, 1, 2)
    s.players.p1.field.ultimates.push(ownUlt)
    const oppSp = putSpirit(s, "p2", VANILLA, 3)
    const oppNx = createInstance(NEXUS, 1, 2)
    s.players.p2.field.nexuses.push(oppNx)

    // フラッシュタイミングで起動 → モード選択が出る（回復 vs ロック）
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    activateE3(s, aries)
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.length === 2, "e3: 回復とロックの2択が出る")
    // モード1（コアロック）を選ぶ
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(s.pendingChoice === null, "e3: ロック解決完了")
    assert(gw.cores === 4 && aries.cores === 5, `e3: 創界神から2個移動（gw=${gw.cores}, aries=${aries.cores}）`)

    // (a) 効果によるコア除去が止まる（お互いのスピリット・アルティメット・通常ネクサス）
    resolveAction(s, "p1", null, { type: "removeCores", count: 1, from: ["spirit"], to: "reserve", target: "one", side: "opponent" })
    assert(oppSp.cores === 3, `ロック: 相手スピリットへの効果コア除去が止まる（cores=${oppSp.cores}）`)

    resolveAction(s, "p2", null, { type: "removeCores", count: 1, from: ["field"], filter: { kinds: ["ultimate"] }, to: "reserve", target: "one", side: "opponent" })
    assert(ownUlt.cores === 2, `ロック: 自分アルティメットへの効果コア除去が止まる（cores=${ownUlt.cores}）`)

    resolveAction(s, "p1", null, { type: "removeCores", count: 1, from: ["nexus"], to: "reserve", target: "one", side: "opponent" })
    assert(oppNx.cores === 2, `ロック: 相手通常ネクサスへの効果コア除去が止まる（cores=${oppNx.cores}）`)

    // (b) プレイヤー手動コア移動（スピリット/ネクサス/アルティメット→リザーブ）が止まる
    s.battle = null
    s.phase = "main"
    s.isFlashTiming = false
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: aries.instanceId, direction: "remove" }) !== null, "ロック: 自スピリットからの手動移動が止まる")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: ownNx.instanceId, direction: "remove" }) !== null, "ロック: 自通常ネクサスからの手動移動が止まる")
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: ownUlt.instanceId, direction: "remove" }) !== null, "ロック: 自アルティメットからの手動移動が止まる")

    // (c) コスト支払い（リザーブ0・スピリットに5個あっても払えない）が止まる
    const savedRes = s.players.p1.reserve
    s.players.p1.reserve = 0
    s.players.p1.hand = [VANILLA]
    assert(validateSummon(s, "p1", 0, [{ instanceId: aries.instanceId, count: 1 }]) !== null, "ロック: フィールド上のコアで召喚コストを支払えない")
    s.players.p1.reserve = savedRes

    // (d) 【転召】が止まる（ロック中はスピリットのコアを取り除けないので転召召喚できない）
    s.players.p1.hand = [TENSHO]
    assert(validateSummon(s, "p1", 0) !== null, "ロック: 【転召】の取り除きが止まるため召喚できない")

    // (e) リザーブから新しくコアを置くことは止めない
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: aries.instanceId, direction: "add" }) === null, "ロック: リザーブからスピリットへの配置はできる")
    assert(aries.cores === 6, "ロック: リザーブから1個置けた")

    // (f) ロック後に新しく召喚されたスピリットにも掛かる
    s.players.p1.hand = [YUSEI]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "ロック後に YUSEI 召喚")
    const newSp = s.players.p1.field.spirits.find((sp) => sp.cardId === YUSEI)!
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: newSp.instanceId, direction: "remove" }) !== null, "ロック: 後から召喚したスピリットからも取り除けない")

    // (g) 破壊などフィールドを離れるときのコア移動は止めない
    const p2ResBefore = s.players.p2.reserve
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.reserve === p2ResBefore + 3, "ロック: 破壊による離脱コア移動は止まらない")

    // (h) 創界神はロック対象外：同じターン中に回復モードで【星界放】を使える（ロックはターン1回済みなので回復のみ自動実行）
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const gwBefore = gw.cores
    activateE3(s, aries)
    // 自スピリットが2体（aries と newSp）いるので置き先スピリットの選択が出る → aries を選ぶ
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: aries.instanceId })
    }
    // 回復モードのみ有効なのでモード選択なしで即回復する（創界神から2個取れることも同時に確認）
    assert(s.pendingChoice === null, "e3: ロック済み＆疲労状態なので回復のみ自動選択")
    assert(gw.cores === gwBefore - 2 && !aries.isRested, `e3: 創界神コア移動でき、回復モードが動く（gw=${gw.cores}, rested=${aries.isRested}）`)

    // (i) 回復済み＆ロック済み → 起動不可。再び疲労させれば回復モードは同じターンに何度でも使える
    s.priorityPlayer = "p1"
    assert(validateActivateAbility(s, "p1", aries.instanceId, "BS51-10thX01-e3") !== null, "e3: ロック済み＆回復済みでは起動不可")
    aries.isRested = true
    assert(validateActivateAbility(s, "p1", aries.instanceId, "BS51-10thX01-e3") === null, "e3: 疲労させれば回復モードは同ターン2回目も起動可")
    activateE3(s, aries)
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: aries.instanceId })
    }
    assert(!aries.isRested, "e3: 回復モード2回目成功")

    // (j) 相手ターン中はロックが持続し、次の自分のスタートステップで切れる
    s.battle = null
    s.isFlashTiming = false
    handleAction(s, "p1", { type: "endTurn" }) // -> p2 start
    assert(s.turnPlayer === "p2", "p2のターンへ移る")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "coresProtected")), "相手ターン中はロックが持続")

    // p2のターンを終了してp1のスタートステップへ
    handleAction(s, "p2", { type: "endTurn" }) // -> p1 start
    assert(s.turnPlayer === "p1", "p1の次のターンへ戻る")
    assert(!s.timedEffects.some((t) => t.content.some((c) => c.type === "coresProtected")), "次の自分のスタートステップでロックが切れる")
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: aries.instanceId, direction: "remove" }) === null, "ロック切れ後: 手動コア移動ができる")
}

console.log("=== 3. e3 回復済み・ロック未使用のとき: ロックのみ実行 ===")
{
    const s = game("aries-e3-refreshed-lock", true)
    const aries = putSpirit(s, "p1", ARIES, 3)
    aries.isRested = false
    putGw(s, "p1", GW_6, 4)
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    activateE3(s, aries)
    assert(s.pendingChoice === null, "回復済み・ロック未使用: ロックのみ自動実行")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "coresProtected")), "ロックが付与された")
}

console.log("すべてのチェックに合格しました 🎉（part2331）")
