// smoke パート1868（BS40 u09a：BS40-031・BS40-063・BS40-064・BS40-X04 ＋ F14 手札個別耐性・F15 アクセル使用制限）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { handCardSelfImmune } from "../../shared/rules/handImmunity"
import { handCardBanned, timedMagicLocked } from "../../shared/rules/constraints"

const WOLF = "BS40-031" // 煌牙狼ウルフズベリア（緑・スピリット・コスト6）
const AION = "BS40-063" // 巨人王者アイオン（青・スピリット・コスト6）
const HYRAM = "BS40-064" // 鯱鎧のハイラム（青・スピリット・コスト6）
const WODAN = "BS40-X04" // 槍煌神機ヴォーダン（白・スピリット・コスト8）

const C1 = "BS01-002" // ロクケラトプス（コスト1）
const C3 = "BS01-009" // ヴォルク・バブーン（コスト3）
const C6 = "BS01-020" // 翼刃竜スティラノドン（コスト6）
const C8 = "BS01-X02" // 魔界七将デスペラード（コスト8）
const SHINOU = "BS35-X03" // 神皇スピリット（BS38-CP02 合体先）
const MAGIC = "BS01-144" // サイレントウォール（フラッシュマジック・コスト4）
const ACCEL = "BS37-004" // フラッシュ【アクセル：コスト4(2)】
const GREED_THUNDER = "BS30-083" // グリードサンダー（手札すべてを破棄することで2ドロー）
const FUMAJIN = "BS38-CP02" // 超・風魔神（アタック中相手は手札のカードを使えない）
const SHEPHERD = "BS40-062" // 蒼翼犬ツインヘッドシェパード（F13：手札耐性無効）
const GREEDOG = "BS39-X06" // 戌の十二神皇グリードッグ

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WOLF).name === "煌牙狼ウルフズベリア" && getCard(WOLF).cost === 6, "BS40-031 は煌牙狼ウルフズベリア")
    assert(getCard(AION).name === "巨人王者アイオン" && getCard(AION).cost === 6, "BS40-063 は巨人王者アイオン")
    assert(getCard(HYRAM).name === "鯱鎧のハイラム" && getCard(HYRAM).cost === 6, "BS40-064 は鯱鎧のハイラム")
    assert(getCard(WODAN).name === "槍煌神機ヴォーダン" && getCard(WODAN).cost === 8, "BS40-X04 は槍煌神機ヴォーダン")
    assert(getCard(C1).cost === 1 && getCard(C3).cost === 3 && getCard(C6).cost === 6 && getCard(C8).cost === 8, "コスト参照カード")
    assert(getCard(MAGIC).type === "magic" && getCard(MAGIC).flash, "MAGIC はフラッシュマジック")
    assert(getCard(ACCEL).effects.some((e) => e.kind === "handActivated" && "pay" in e.cost), "ACCEL は手札アクセル")
    assert(getCard(SHEPHERD).name === "蒼翼犬ツインヘッドシェパード", "BS40-062 確認")
    assert(getCard(GREEDOG).name === "戌の十二神皇グリードッグ", "BS39-X06 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => C1)
    s.players.p2.deck = Array.from({ length: 40 }, () => C1)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterBattleFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    const defPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null && s.battle !== null && s.isFlashTiming, `アタック宣言でフラッシュタイミングに入る (${err ?? "ok"})`)
    assert(s.priorityPlayer === defPid, "防御側に優先権がある")
}

console.log("=== 1. BS40-031 煌牙狼ウルフズベリア：煌臨・【旋風：1】・Lv2 破壊時残存 ===")
{
    const s = game("wolf-kourin")
    const base = put(s, "p1", C3, 3) // コスト3・コア3（Lv2 維持）
    const low = put(s, "p1", C1, 1) // コスト1（煌臨不可）
    const oppSp = put(s, "p2", C3, 1)
    s.players.p1.hand = [WOLF]
    enterBattleFlash(s, "p1", base.instanceId)
    handleAction(s, "p2", { type: "pass" }) // p1 へ優先権を回す

    // コスト1には煌臨できない
    const bad = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId })
    assert(bad !== null, "BS40-031-e1: コスト3未満のスピリットには煌臨できない")

    // コスト3に煌臨 → 【旋風：1】で相手1体を重疲労
    const ok = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(ok === null, `BS40-031-e1: コスト3以上のスピリットに煌臨できる (${ok ?? "ok"})`)
    assert(base.cardId === WOLF && (base.kourinOrigins?.length ?? 0) === 1, "煌臨元カード1枚が重なっている")
    assert(oppSp.isRested && oppSp.heavyRested === true, "BS40-031-e2: 煌臨時【旋風：1】で相手スピリットが重疲労")
    // 重疲労は1回の回復で疲労状態になる
    refreshSpirit(s, "p2", oppSp)
    assert(oppSp.isRested && !oppSp.heavyRested, "重疲労は1回の回復で疲労状態になる")

    // Lv2 破壊時：煌臨元1枚を破棄して回復状態で残る
    base.isRested = true
    destroySpirit(s, "p1", base.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === base.instanceId), "BS40-031-e3: Lv2 破壊時に煌臨元破棄でフィールドに残る")
    assert(!base.isRested, "BS40-031-e3: 回復状態で残る")
    assert((base.kourinOrigins?.length ?? 0) === 0 && s.players.p1.trashCards.includes(C3), "煌臨元がトラッシュへ移動")

    // 煌臨元が無い状態で破壊されると残れない
    destroySpirit(s, "p1", base.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === base.instanceId), "BS40-031-e3: 煌臨元がないときは残れない")
}

console.log("=== 2. BS40-031 対話確認（Lv2 破壊時残存の任意断り／Lv1 不発） ===")
{
    const s = game("wolf-interactive", true)
    const wolf = put(s, "p1", WOLF, 3)
    wolf.kourinOrigins = [C3]
    wolf.isRested = true
    destroySpirit(s, "p1", wolf.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" }, { allowSuspend: true })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", `BS40-031-e3: 対話モードで任意確認が出る (${s.pendingChoice?.kind ?? "null"})`)
    const decline = s.pendingChoice!.options!.find((o) => o.includes("しない")) ?? s.pendingChoice!.options![1]!
    handleAction(s, "p1", { type: "resolveChoice", option: decline })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === wolf.instanceId), "断ると破壊される")

    // Lv1 では煌臨元があっても発揮しない
    const s2 = game("wolf-lv1")
    const wolfLv1 = put(s2, "p1", WOLF, 1)
    wolfLv1.kourinOrigins = [C3]
    destroySpirit(s2, "p1", wolfLv1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === wolfLv1.instanceId), "Lv1 では破壊時残存が発揮しない")
}

console.log("=== 3. BS40-063 巨人王者アイオン：召喚時手札全破棄＆2ドロー（通常／4枚以下／Q6425・Q6452 部分破棄） ===")
{
    // 相手手札5枚（通常）→ 全破棄 → 相手2ドロー
    const s = game("aion-summon-5")
    s.players.p1.hand = [AION]
    s.players.p2.hand = [C1, C1, C1, C1, C1]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `BS40-063 召喚成功 (${err ?? "ok"})`)
    assert(s.players.p2.trashCards.length === 5, "BS40-063-e1: 相手の手札5枚をすべて破棄")
    assert(s.players.p2.hand.length === 2, "BS40-063-e1: 全破棄後に相手が2枚ドロー")

    // 相手手札4枚 → 条件未達で発動しない
    const s4 = game("aion-summon-4")
    s4.players.p1.hand = [AION]
    s4.players.p2.hand = [C1, C1, C1, C1]
    handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s4.players.p2.hand.length === 4 && s4.players.p2.trashCards.length === 0, "BS40-063-e1: 相手手札4枚では不発")

    // Q6425・Q6452：相手手札5枚に BS40-X04 が含まれる → ヴォーダン公開して残し他4枚を破棄、全破棄でないため2ドローしない
    const sW = game("aion-summon-wodan")
    sW.players.p1.hand = [AION]
    sW.players.p2.hand = [C1, WODAN, C1, C1, C1]
    handleAction(sW, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sW.players.p2.hand.length === 1 && sW.players.p2.hand[0] === WODAN, "Q6425/Q6452: ヴォーダンが手札に残り他4枚が破棄される")
    assert(sW.players.p2.trashCards.length === 4, "Q6425/Q6452: 他の4枚がトラッシュへ")
    assert(sW.log.some((l) => l.includes("槍煌神機ヴォーダン") && l.includes("公開")), "Q6425: ヴォーダン公開のログが出る")

    // 「手札のスピリットカードの効果は発揮されない」（BS18-052）が働く間は、ヴォーダン自身の耐性も止まる
    const sV = game("aion-summon-wodan-stopped")
    assert(getCard("BS18-052").name === "雷光将軍ハンニ・ヴァル", "BS18-052 は雷光将軍ハンニ・ヴァル")
    put(sV, "p1", "BS18-052", 1)
    sV.players.p1.hand = [AION]
    sV.players.p2.hand = [C1, WODAN, C1, C1, C1]
    handleAction(sV, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sV.players.p2.trashCards.length === 5 && sV.players.p2.hand.length === 2, "手札のスピリットの効果が止まっていれば、ヴォーダンも破棄されて2枚ドローする")
}

console.log("=== 4. BS40-063 巨人王者アイオン：Lv2-3 アタック/ブロック時コスト以下破壊・Lv3 アタック時マジック/アクセル封じ（F15） ===")
{
    const s = game("aion-atk-blk-lock")
    const aion = put(s, "p1", AION, 4) // Lv3（コスト6）
    const opp6 = put(s, "p2", C6, 1) // コスト6（破壊対象）
    const opp8 = put(s, "p2", C8, 1) // コスト8（対象外）
    s.players.p2.hand = [MAGIC, ACCEL]
    enterBattleFlash(s, "p1", aion.instanceId)

    // アタック時破壊：コスト6は破壊、コスト8は残る
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp6.instanceId), "BS40-063-e2: アタック時にコスト6以下を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp8.instanceId), "BS40-063-e2: コスト7以上は破壊されない")

    // Lv3 アタック中：手札のマジック・アクセルは使用不可（サーバー＋画面）
    assert(timedMagicLocked(s, "p2", true, MAGIC), "BS40-063-e4: 手札マジックがロックされる")
    assert(!timedMagicLocked(s, "p2", false, MAGIC), "BS40-063-e4: 手元マジックはロックされない（fromHandOnly）")
    const mRes = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(mRes !== null, "BS40-063-e4: 相手は手札マジックを使えない")
    const aRes = handleAction(s, "p2", { type: "useHandAbility", handIndex: 1, effectId: "BS37-004-e1" })
    assert(aRes !== null, "BS40-063-e4: 相手は手札アクセルを使えない")
    const uiOpts = handUsageOptions(viewFor(s, { kind: "player", pid: "p2" }), "p2", 1)
    assert(uiOpts.some((o) => o.kind === "handAbility" && !o.usable && o.denial !== null), "BS40-063-e4: UI でも手札アクセル不可")

    // Lv2 アタック時はロックされない
    const s2 = game("aion-lv2-no-lock")
    const aionLv2 = put(s2, "p1", AION, 2) // Lv2
    s2.players.p2.hand = [MAGIC, ACCEL]
    enterBattleFlash(s2, "p1", aionLv2.instanceId)
    const aOk = handleAction(s2, "p2", { type: "useHandAbility", handIndex: 1, effectId: "BS37-004-e1" })
    assert(aOk === null, `BS40-063-e4: Lv2 では手札アクセルを使える (${aOk ?? "ok"})`)

    // ブロック時破壊（BS40-063-e3）
    const sBlk = game("aion-block")
    const oppAtk = put(sBlk, "p2", C6, 1)
    const myAion = put(sBlk, "p1", AION, 2) // Lv2
    enterBattleFlash(sBlk, "p2", oppAtk.instanceId)
    handleAction(sBlk, "p1", { type: "pass" })
    handleAction(sBlk, "p2", { type: "pass" })
    const bRes = handleAction(sBlk, "p1", { type: "block", instanceId: myAion.instanceId })
    assert(bRes === null, `BS40-063 ブロック宣言成功 (${bRes ?? "ok"})`)
    assert(!sBlk.players.p2.field.spirits.some((x) => x.instanceId === oppAtk.instanceId), "BS40-063-e3: ブロック時にコスト6以下を破壊")
}

console.log("=== 5. BS40-064 鯱鎧のハイラム：煌臨・ターン中相手手札アクセル禁止・Lv2 お互いターン1回制限（F15） ===")
{
    const s = game("hyram-kourin-ban")
    const base = put(s, "p1", C3, 1) // Lv1
    s.players.p1.hand = [HYRAM]
    s.players.p2.hand = [ACCEL, MAGIC]
    enterBattleFlash(s, "p1", base.instanceId)
    handleAction(s, "p2", { type: "pass" })
    const kRes = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kRes === null, `BS40-064-e1: 煌臨成功 (${kRes ?? "ok"})`)

    // p2 に優先権が戻る：手札アクセルは禁止、マジックは使える
    const accDenied = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" })
    assert(accDenied !== null, "BS40-064-e2: このターンの間、相手は手札のアクセルを使用できない")
    const uiAcc = handUsageOptions(viewFor(s, { kind: "player", pid: "p2" }), "p2", 0)
    assert(uiAcc.some((o) => o.kind === "handAbility" && !o.usable && o.denial !== null), "BS40-064-e2: UI でも手札アクセル不可")
    const magOk = handleAction(s, "p2", { type: "castMagic", handIndex: 1, timing: "flash" })
    assert(magOk === null, `BS40-064-e2: マジックカードは禁止されない (${magOk ?? "ok"})`)

    // 次のターンは相手の手札アクセルが使える
    s.battle = null
    s.isFlashTiming = false
    endTurn(s)
    runTurnStart(s)
    s.phase = "main"
    s.players.p2.reserve = 10
    const nextAcc = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" })
    assert(nextAcc === null, `BS40-064-e2: ターン終了後は相手の手札アクセルが使える (${nextAcc ?? "ok"})`)

    // Lv2：お互いターンに1回しか手札のアクセルを使用できない（BS40-064-e3）
    const sLim = game("hyram-once-per-turn")
    put(sLim, "p1", HYRAM, 3) // Lv2
    sLim.players.p1.hand = [ACCEL, ACCEL]
    sLim.players.p2.hand = [ACCEL, ACCEL]
    sLim.phase = "main"
    const p1First = handleAction(sLim, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" })
    assert(p1First === null && sLim.accelUsedThisTurn.p1 === 1, `BS40-064-e3: 自分の1回目の手札アクセルは使用可能 (${p1First ?? "ok"})`)
    const p1Second = handleAction(sLim, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" })
    assert(p1Second !== null, "BS40-064-e3: 自分の2回目の手札アクセルは不可")
    const p1Ui = handUsageOptions(viewFor(sLim, { kind: "player", pid: "p1" }), "p1", 0)
    assert(p1Ui.some((o) => o.kind === "handAbility" && !o.usable && o.denial !== null), "BS40-064-e3: UI でも2回目不可")

    // 相手側も1回目OK・2回目NG（相手ターンメイン）
    endTurn(sLim)
    runTurnStart(sLim)
    sLim.phase = "main"
    sLim.players.p2.reserve = 12
    assert(sLim.accelUsedThisTurn.p1 === 0 && sLim.accelUsedThisTurn.p2 === 0, "ターン終了でアクセル使用回数がリセット")
    const p2First = handleAction(sLim, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" })
    assert(p2First === null && sLim.accelUsedThisTurn.p2 === 1, `BS40-064-e3: 相手の1回目の手札アクセルは使用可能 (${p2First ?? "ok"})`)
    const p2Second = handleAction(sLim, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" })
    assert(p2Second !== null, "BS40-064-e3: 相手の2回目の手札アクセルは不可")

    // Lv1 では2回目も使える
    const sLv1 = game("hyram-lv1-unlimited")
    put(sLv1, "p1", HYRAM, 1) // Lv1
    sLv1.players.p1.hand = [ACCEL, ACCEL]
    sLv1.phase = "main"
    assert(handleAction(sLv1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) === null, "Lv1 1回目OK")
    assert(handleAction(sLv1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) === null, "BS40-064-e3: Lv1 では2回目も使用可能")
}

console.log("=== 6. BS40-X04 槍煌神機ヴォーダン：煌臨（相手アタックステップ）・煌臨時・Lv2 フラッシュ起動 ===")
{
    const s = game("wodan-kourin-and-flash")
    const oppAtk = put(s, "p2", C6, 1)
    const oppOther = put(s, "p2", C3, 1)
    const myBase = put(s, "p1", C6, 2) // コスト6（コスト5以上）・コア2（Lv2）
    const myLow = put(s, "p1", C3, 1) // コスト3（煌臨不可）
    s.players.p1.hand = [WODAN]

    // 自分のアタックステップでは煌臨できない
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.battle = { attackerInstanceId: myBase.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const ownTurnBad = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: myBase.instanceId })
    assert(ownTurnBad !== null, "BS40-X04-e1: 自分のアタックステップでは煌臨できない")

    // 相手のアタックステップに煌臨
    s.battle = null
    s.isFlashTiming = false
    enterBattleFlash(s, "p2", oppAtk.instanceId)
    const lowBad = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: myLow.instanceId })
    assert(lowBad !== null, "BS40-X04-e1: コスト5未満には煌臨できない")

    const kOk = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: myBase.instanceId })
    assert(kOk === null, `BS40-X04-e1: 相手アタックステップにコスト5以上へ煌臨できる (${kOk ?? "ok"})`)
    assert(myBase.cardId === WODAN && (myBase.kourinOrigins?.length ?? 0) === 1, "BS40-X04 が煌臨")
    // 煌臨時（BS40-X04-e3）：相手1体をデッキの下へ戻す（2体→1体）
    assert(s.players.p2.field.spirits.length === 1, "BS40-X04-e3: 煌臨時で相手スピリット1体をデッキの下に戻す")

    // Lv2 フラッシュ起動（BS40-X04-e4）：ブロック中のフラッシュで煌臨元1枚を破棄してもう1体をデッキ下へ
    const remOpp = s.players.p2.field.spirits[0]!
    s.battle = { attackerInstanceId: remOpp.instanceId, blockerInstanceId: myBase.instanceId, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const actOk = handleAction(s, "p1", { type: "activateAbility", instanceId: myBase.instanceId, effectId: "BS40-X04-e4" })
    assert(actOk === null, `BS40-X04-e4: Lv2 ブロック時フラッシュで煌臨元破棄→相手1体をデッキ下へ戻す (${actOk ?? "ok"})`)
    assert(s.players.p2.field.spirits.length === 0, "BS40-X04-e4: 相手スピリットがデッキ下へ戻った")
    assert((myBase.kourinOrigins?.length ?? 0) === 0 && s.players.p1.trashCards.includes(C6), "BS40-X04-e4: 煌臨元1枚がトラッシュへ")

    // 非バトル中は起動できない
    const sNoBat = game("wodan-no-battle")
    const w2 = put(sNoBat, "p1", WODAN, 2)
    w2.kourinOrigins = [C6]
    put(sNoBat, "p2", C3, 1)
    const noBatRes = handleAction(sNoBat, "p1", { type: "activateAbility", instanceId: w2.instanceId, effectId: "BS40-X04-e4" })
    assert(noBatRes !== null, "BS40-X04-e4: バトル外では起動できない")
    void oppOther
}

console.log("=== 7. F14 槍煌神機ヴォーダン 手札個別耐性（Q6448・Q6449・Q6450・Q6451・Q6423 F13 相互作用） ===")
{
    // Q6448：超・風魔神（handCards ロック）中でも BS40-X04 は手札で相手の効果を受けず煌臨できる
    const sFuma = game("wodan-q6448")
    const leftHost = put(sFuma, "p2", SHINOU, 2)
    const rightHost = put(sFuma, "p2", SHINOU, 2)
    const imajin = createInstance(FUMAJIN, sFuma.turn, 0)
    imajin.braveCombined = true
    sFuma.players.p2.field.combinedBraves.push(imajin)
    leftHost.braveRefs = [{ instanceId: imajin.instanceId, slot: "left" }]
    rightHost.braveRefs = [{ instanceId: imajin.instanceId, slot: "right" }]
    refreshLevelAsOverrides(sFuma)
    const myBase = put(sFuma, "p1", C6, 2)
    sFuma.players.p1.hand = [WODAN, C1]
    enterBattleFlash(sFuma, "p2", leftHost.instanceId)
    assert(handCardBanned(sFuma, "p1", C1) !== null, "Q6448: 通常の手札カードは超・風魔神で禁止される")
    assert(handCardBanned(sFuma, "p1", WODAN) === null, "Q6448: BS40-X04 は相手の効果を受けず禁止されない")
    const kOk = handleAction(sFuma, "p1", { type: "kourin", handIndex: 0, targetInstanceId: myBase.instanceId })
    assert(kOk === null, `Q6448: 超・風魔神アタック中でも BS40-X04 は煌臨できる (${kOk ?? "ok"})`)

    // Q6449：内容を見ないランダム手札破棄で BS40-X04 が選ばれたら公開して手札に残り、代替破棄しない
    const sRand = game("wodan-q6449")
    sRand.players.p2.hand = [WODAN]
    resolveAction(sRand, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1, random: true })
    assert(sRand.players.p2.hand.length === 1 && sRand.players.p2.hand[0] === WODAN, "Q6449: ランダム破棄でヴォーダンが選ばれても手札に残る")
    assert(sRand.players.p2.trashCards.length === 0, "Q6449: トラッシュには落ちない")

    // Q6450：選択式手札破棄で BS40-X04 は候補から除外される（対話）／ヴォーダンのみなら公開して0枚破棄
    const sPick = game("wodan-q6450", true)
    sPick.players.p2.hand = [WODAN, C1, C3]
    resolveAction(sPick, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(sPick.pendingChoice !== null && sPick.pendingChoice.kind === "card", "Q6450: 選択待ちに入る")
    assert(!sPick.pendingChoice!.cardIndices!.includes(0), "Q6450: ヴォーダン（index 0）は選択候補から除外")
    assert(sPick.pendingChoice!.cardIndices!.includes(1) && sPick.pendingChoice!.cardIndices!.includes(2), "Q6450: 他カードは候補に含まれる")

    const sOnly = game("wodan-q6450-only")
    sOnly.players.p2.hand = [WODAN]
    resolveAction(sOnly, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1, chooserIsSource: true })
    assert(sOnly.players.p2.hand.length === 1 && sOnly.players.p2.trashCards.length === 0, "Q6450: ヴォーダンのみなら破棄されず残る")

    // Q6451：グリードサンダー「相手の手札すべてを破棄することで、相手は2枚ドローする」→ ヴォーダンがいるとコスト不成立で1枚も破棄せずドローしない
    const sGreed = game("wodan-q6451")
    placeBurst(sGreed, "p1", GREED_THUNDER)
    sGreed.players.p2.hand = [C1, C1, C1, C1, WODAN]
    resolveAction(sGreed, "p1", null, {
        type: "pay",
        cost: { type: "discard", from: "hand", side: "opponent", count: "all" },
        then: { type: "draw", side: "opponent", count: 2 },
    })
    assert(sGreed.players.p2.hand.length === 5 && sGreed.players.p2.trashCards.length === 0, "Q6451: ヴォーダンが手札にいると「手札すべてを破棄することで」が成立せず他も破棄しない")

    // Q6423：F13（BS40-062 蒼翼犬ツインヘッドシェパード Lv2＋封印中＋BS39-X06 バトル中）が F14（BS40-X04）の手札耐性を無効にする
    const sF13 = game("wodan-q6423-f13")
    put(sF13, "p1", SHEPHERD, 2) // Lv2
    const dog = put(sF13, "p1", GREEDOG, 2)
    sF13.players.p1.soulCore = { zone: "life" } // 封印中
    sF13.players.p2.hand = [C1, WODAN, C1, C1, C1]
    assert(handCardSelfImmune(sF13, "p2", WODAN), "Q6423: バトル前は BS40-X04 の手札個別耐性が有効")
    sF13.battle = { attackerInstanceId: dog.instanceId, blockerInstanceId: null, directed: false }
    assert(!handCardSelfImmune(sF13, "p2", WODAN), "Q6423: F13 条件成立中は BS40-X04 の手札個別耐性が無効化される")
    resolveAction(sF13, "p1", null, { type: "discard", from: "hand", side: "opponent", count: "all" })
    assert(sF13.players.p2.hand.length === 0 && sF13.players.p2.trashCards.includes(WODAN), "Q6423: F13 で無効化された BS40-X04 も破棄される")
}

console.log("すべてのチェックに合格しました 🎉（part1868）")
