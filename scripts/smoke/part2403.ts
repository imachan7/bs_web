// smoke パート2403（SD5558 u08：F5558-7 ownSetBurstImmune・F5558-8 ownNexusIndestructible 系統/創界神・F5558-9 freeMagicOnLifeLoss by:"opponent"、SD56-RV007・SD56-RV008・SD56-RV009。docs/design/SD5558_PLAN.md・SD56_QA.md）
import {
    assert,
    createGame,
    destroyNexus,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { instColors, isBurstSetImmune, isTrashCardProtected } from "../../shared/rules/level"
import { instanceSymbolUnits } from "../../shared/rules/symbols"
import { cardSelfImmuneInZone } from "../../shared/rules/cardSelfImmunity"

const RV007 = "SD56-RV007" // 英雄皇の御盾（白・ネクサス・コスト3・覇皇）
const RV008 = "SD56-RV008" // 覇王爆炎撃（赤・マジック・コスト6）
const RV009 = "SD56-RV009" // 絶甲氷盾（白・マジック・コスト4）
const HAJIME = "SD56-CP01" // 覇王 陽昇 ハジメ（赤・創界神ネクサス・創界神/覇皇）
const OTHER_GW = "SD51-CP01" // ヴィオレ魔ゐ -魔族side-（紫/赤・創界神ネクサス・覇皇なし）
const HAO_BURST = "SD56-RV004" // 皇牙獣キンタローグ・ベアー（赤・スピリット・起幻/覇皇/皇獣・バースト）
const YUSHO_CARD = "SD56-RV001" // オードラン（赤・スピリット・雄将/翼竜）
const OTHER_NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・覇皇なし）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000）
const BRAVE = "BS10-062" // 砲竜バル・ガンナー（赤・ブレイヴ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RV007).name === "英雄皇の御盾" && getCard(RV007).type === "nexus" && getCard(RV007).colors.includes("white"), "RV007は英雄皇の御盾")
    assert(getCard(RV008).name === "覇王爆炎撃" && getCard(RV008).type === "magic" && getCard(RV008).colors.includes("red"), "RV008は覇王爆炎撃")
    assert(getCard(RV009).name === "絶甲氷盾" && getCard(RV009).type === "magic" && getCard(RV009).colors.includes("white"), "RV009は絶甲氷盾")
    assert(getCard(HAJIME).name === "覇王 陽昇 ハジメ" && getCard(HAJIME).family.includes("覇皇"), "HAJIMEは覇皇を持つ創界神")
    assert(getCard(OTHER_GW).name === "ヴィオレ魔ゐ -魔族side-" && !getCard(OTHER_GW).family.includes("覇皇"), "OTHER_GWは覇皇を持たない創界神")
    assert(getCard(HAO_BURST).family.includes("覇皇"), "HAO_BURSTは覇皇を持つバースト")
    assert(getCard(YUSHO_CARD).family.includes("雄将"), "YUSHO_CARDは雄将を持つ")
    assert(!getCard(OTHER_NEXUS).family.includes("覇皇"), "OTHER_NEXUSは覇皇を持たないネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. SD56-RV007-e1: 色とシンボルは赤としても扱う ===")
{
    const s = game("rv007-coloras")
    const nx = putOnField(s, "p1", RV007, 0) // Lv1
    refreshLevelAsOverrides(s)
    const cols = instColors(nx)
    assert(cols.includes("white") && cols.includes("red"), "Lv1でも白と赤の2色と���て扱う")
    const symColors = instanceSymbolUnits(nx).flat()
    assert(symColors.includes("white") && symColors.includes("red"), "シンボルも赤として扱う")
}

console.log("=== 2. F5558-7 (SD56-RV007-e2): セット中バーストへの耐性付与（覇皇/雄将・Q24286） ===")
{
    // 2a. 動く: Lv2 で覇皇・雄将バーストが相手の効果（破棄）を受けない
    const s = game("rv007-burst-immune")
    putOnField(s, "p1", RV007, 1) // Lv2
    refreshLevelAsOverrides(s)
    s.players.p1.burst = HAO_BURST
    s.players.p1.burstSet = true
    assert(isBurstSetImmune(s, "p1", HAO_BURST, "p2") === true, "Lv2で覇皇バーストは相手効果耐性あり")
    assert(isBurstSetImmune(s, "p1", HAO_BURST, "p1") === false, "自分の効果には耐性なし")
    assert(isBurstSetImmune(s, "p1", YUSHO_CARD, "p2") === true, "Lv2で雄将バーストも相手効果耐性あり")

    // 実際に相手のバースト破棄効果で破棄されない
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSp, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p1.burst === HAO_BURST && s.players.p1.burstSet === true, "相手の破棄効果で覇皇バーストは破棄されない")

    // 2b. 動かない: 系統を持たないバースト（RV009）は相手効果で破棄される
    s.players.p1.burst = RV009
    s.players.p1.burstSet = true
    assert(isBurstSetImmune(s, "p1", RV009, "p2") === false, "覇皇/雄将を持たないバーストには耐性なし")
    resolveAction(s, "p2", oppSp, { type: "discard", from: "burst", side: "opponent" })
    assert(s.players.p1.burst === null && Boolean(s.players.p1.burstSet) === false, "対象外バーストは相手効果で破棄される")

    // 2c. 動かない: Lv1（コア0）のときは耐性なし
    const sLv1 = game("rv007-burst-lv1")
    putOnField(sLv1, "p1", RV007, 0) // Lv1
    refreshLevelAsOverrides(sLv1)
    sLv1.players.p1.burst = HAO_BURST
    sLv1.players.p1.burstSet = true
    assert(isBurstSetImmune(sLv1, "p1", HAO_BURST, "p2") === false, "Lv1では耐性なし")

    // 2d. 動かない (Q24286): プレイヤー対象の「バースト効果を発揮できない」は防げない
    const sQ = game("rv007-q24286")
    putOnField(sQ, "p2", RV007, 1) // p2 に Lv2 の英雄皇の御盾
    sQ.players.p2.burst = HAO_BURST // 相手の召喚時発揮後バースト（覇皇）
    sQ.players.p2.burstSet = true
    // p1 がプレイヤー対象の「バースト効果を発揮できない」を付与
    sQ.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p2" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "noBurstEffectForPid" } }],
    })
    sQ.players.p1.hand = ["SD56-RV001"] // 召喚時効果を持つスピリット
    sQ.players.p1.field.spirits = []
    sQ.phase = "main"
    sQ.turnPlayer = "p1"
    const p2HandBefore = sQ.players.p2.hand.length
    assert(handleAction(sQ, "p1", { type: "summon", handIndex: 0 }) === null, "p1が召喚時効果を持つスピリットを召喚")
    assert(sQ.players.p2.burst === null && sQ.players.p2.trashCards.includes(HAO_BURST), "Q24286: 発動は成立しバースト効果は発揮せずトラッシュへ")
    assert(sQ.players.p2.hand.length === p2HandBefore, "Q24286: バースト効果のドローは発揮していない")
    assert(!sQ.players.p2.field.spirits.some((sp) => sp.cardId === HAO_BURST), "Q24286: バースト効果の召喚も発揮していない")
}

console.log("=== 3. F5558-8 (SD56-RV007-e3): バーストセット中の覇皇ネクサス/創界神ネクサス破壊耐性 ===")
{
    // 3a. 動く: バーストセット中・Lv2 で覇皇の通常ネクサスと創界神ネクサスが破壊されない
    const s = game("rv007-indestructible")
    const shield = putOnField(s, "p1", RV007, 1) // Lv2・覇皇・通常ネクサス
    const hajime = putOnField(s, "p1", HAJIME, 2) // 覇皇・創界神ネクサス
    const otherNx = putOnField(s, "p1", OTHER_NEXUS, 0) // 非覇皇・通常ネクサス
    const otherGw = putOnField(s, "p1", OTHER_GW, 2) // 非覇皇・創界神ネクサス
    s.players.p1.burst = HAO_BURST
    s.players.p1.burstSet = true
    refreshLevelAsOverrides(s)

    const oppSp = putOnField(s, "p2", VANILLA, 1)
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === shield.instanceId), "破壊前に英雄皇の御盾が場にある")
    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === hajime.instanceId), "破壊前にハジメが場にある")
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === otherNx.instanceId), "破壊前に他ネクサスが場にある")
    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === otherGw.instanceId), "破壊前に他創界神が場にある")

    // 相手効果で通常ネクサス破壊
    assert(destroyNexus(s, "p1", shield.instanceId, { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] }) === false, "覇皇の通常ネクサスは破壊されない")
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === shield.instanceId), "英雄皇の御盾は場に残る")
    assert(destroyNexus(s, "p1", otherNx.instanceId, { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] }) === true, "覇皇を持たない通常ネクサスは破壊される")
    assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === otherNx.instanceId), "他ネクサスは破壊されて場を離れた")

    // 相手効果で創界神ネクサス破壊（両方対象にし、覇皇のハジメだけ残り非覇皇のヴィオレ魔ゐは破壊される）
    resolveAction(s, "p2", oppSp, { type: "destroyGrandwalker", side: "opponent", count: 2, filter: { familyExclude: "起幻" } })
    assert(s.players.p1.field.grandwalkers.some((g) => g.instanceId === hajime.instanceId), "覇皇を持つ創界神ネクサスは破壊されない")
    assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === otherGw.instanceId), "覇皇を持たない創界神ネクサスは破壊される")

    // 3b. 動かない: バーストをセットしていない間は破壊される
    s.players.p1.burst = null
    s.players.p1.burstSet = false
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", oppSp, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
    assert(!s.players.p1.field.grandwalkers.some((g) => g.instanceId === hajime.instanceId), "バースト未セット時は創界神ネクサスも破壊される")
    assert(destroyNexus(s, "p1", shield.instanceId, { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] }) === true, "バースト未セット時は通常ネクサスも破壊される")

    // 3c. 動かない: Lv1（コア0）では破壊耐性なし
    const sLv1 = game("rv007-indestructible-lv1")
    const shieldLv1 = putOnField(sLv1, "p1", RV007, 0) // Lv1
    const hajimeLv1 = putOnField(sLv1, "p1", HAJIME, 2)
    sLv1.players.p1.burst = HAO_BURST
    sLv1.players.p1.burstSet = true
    refreshLevelAsOverrides(sLv1)
    const oppSp1 = putOnField(sLv1, "p2", VANILLA, 1)
    resolveAction(sLv1, "p2", oppSp1, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
    assert(!sLv1.players.p1.field.grandwalkers.some((g) => g.instanceId === hajimeLv1.instanceId), "Lv1では創界神ネクサスの破壊耐性なし")
    assert(destroyNexus(sLv1, "p1", shieldLv1.instanceId, { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] }) === true, "Lv1では通常ネクサスの破壊耐性なし")
}

console.log("=== 4. F5558-9 (SD56-RV008 覇王爆炎撃): トラッシュ/手札免疫・無償使用・《神託》・制限・バースト・フラッシュ ===")
{
    // 4a. e1 トラッシュ免疫・e2 手札免疫（Q26664）
    const sImm = game("rv008-imm")
    sImm.players.p1.trashCards.push(RV008)
    assert(isTrashCardProtected(RV008, sImm, "p1", "p1", null) === true, "RV008-e1: トラッシュで自分の効果も受けない")
    assert(isTrashCardProtected(RV008, sImm, "p1", "p2", null) === true, "RV008-e1: トラッシュで相手の効果も受けない")
    sImm.players.p1.hand = [RV008]
    assert(cardSelfImmuneInZone(sImm, "p1", RV008, "hand", "p2") === true, "Q26664: 手札で相手の効果を受けない")
    assert(cardSelfImmuneInZone(sImm, "p1", RV008, "hand", "p1") === false, "手札で自分の効果は受ける")
    const oppSp = putOnField(sImm, "p2", VANILLA, 1)
    resolveAction(sImm, "p2", oppSp, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(sImm.players.p1.hand.includes(RV008), "Q26664: 相手の効果で手札の覇王爆炎撃は破棄されない")

    // 4b. 動く (Q26666): 相手のアタックでライフが減った後に確認が出る（確認時点でライフ減少済み）＋無償使用＋ハジメ《神託》
    const sUse = game("rv008-free-use", true)
    const atk = putOnField(sUse, "p1", VANILLA, 1)
    const targetSp = putOnField(sUse, "p1", VANILLA, 1) // BP1000（BP20000以下）
    const hajime = putOnField(sUse, "p2", HAJIME, 0)
    sUse.players.p2.hand = [RV008]
    sUse.phase = "attack"
    sUse.turnPlayer = "p1"
    assert(handleAction(sUse, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック宣言")
    assert(handleAction(sUse, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(sUse, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(sUse, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")
    assert(sUse.players.p2.life === 4, "確認の時点でライフはすでに5→4に減っている")
    assert(sUse.pendingChoice?.kind === "option" && sUse.pendingChoice.prompt.includes("覇王爆炎撃") && sUse.pendingChoice.options?.includes("使用する") === true, "対話ありで覇王爆炎撃の無償使用確認が出る")
    assert(handleAction(sUse, "p2", { type: "resolveChoice", option: "使用する" }) === null, "無償使用を選ぶ")
    // モード選択（BP20000以下破壊を選ぶ）
    assert(sUse.pendingChoice?.kind === "option", "フラッシュのモード選択が出る")
    const bpMode = sUse.pendingChoice!.options!.find((o) => o.includes("BP20000"))!
    assert(handleAction(sUse, "p2", { type: "resolveChoice", option: bpMode }) === null, "BP20000以下破壊モードを選ぶ")
    if (sUse.pendingChoice !== null) {
        assert(handleAction(sUse, "p2", { type: "resolveChoice", instanceId: targetSp.instanceId }) === null, "破壊対象を選ぶ")
    }
    assert(!sUse.players.p2.hand.includes(RV008) && sUse.players.p2.trashCards.includes(RV008), "覇王爆炎撃が使用されてトラッシュへ")
    assert(!sUse.players.p1.field.spirits.some((sp) => sp.instanceId === targetSp.instanceId), "フラッシュ効果で相手スピリットを破壊した")
    assert(hajime.cores >= 1, `Q26666: ハジメの《神託》が発揮してコアが増える（cores=${hajime.cores}）`)
    assert(sUse.players.p2.life === 4, "ライフは1減っている")

    // 4b2. 動く: 相手の効果でライフが減ったとき（確認時点でライフ減少済み）
    const sEff = game("rv008-opp-effect-life", true)
    const oppEffSrc = putOnField(sEff, "p1", VANILLA, 1)
    sEff.players.p2.hand = [RV008]
    resolveAction(sEff, "p1", oppEffSrc, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sEff.players.p2.life === 4, "相手効果のライフ減少確認時点でライフは4")
    assert(sEff.pendingChoice?.kind === "option" && sEff.pendingChoice.prompt.includes("覇王爆炎撃"), "相手の効果でライフが減ったときに確認が出る")
    assert(handleAction(sEff, "p2", { type: "resolveChoice", option: "使用する" }) === null, "相手効果減少後に使用する")
    const bpModeEff = sEff.pendingChoice!.options!.find((o) => o.includes("BP20000"))!
    assert(handleAction(sEff, "p2", { type: "resolveChoice", option: bpModeEff }) === null, "BP20000以下破壊を選ぶ")
    if (sEff.pendingChoice !== null) {
        assert(handleAction(sEff, "p2", { type: "resolveChoice", instanceId: oppEffSrc.instanceId }) === null, "破壊対象を選ぶ")
    }
    assert(!sEff.players.p2.hand.includes(RV008) && sEff.players.p2.trashCards.includes(RV008), "相手効果によるライフ減少でも覇王爆炎撃を使用できた")
    assert(!sEff.players.p1.field.spirits.some((sp) => sp.instanceId === oppEffSrc.instanceId), "相手効果減少後の覇王爆炎撃で相手スピリットを破壊")

    // 4b3. 動く: 同じカードを2枚持っていて2枚とも使える（ターン1制限なし）
    const sTwo = game("rv008-two-copies")
    const atkTwo = putOnField(sTwo, "p1", VANILLA, 1)
    const spTwo1 = putOnField(sTwo, "p1", VANILLA, 1)
    const spTwo2 = putOnField(sTwo, "p1", VANILLA, 1)
    sTwo.players.p2.hand = [RV008, RV008]
    sTwo.phase = "attack"
    sTwo.turnPlayer = "p1"
    assert(handleAction(sTwo, "p1", { type: "attack", instanceId: atkTwo.instanceId }) === null, "2枚テスト: アタック")
    assert(handleAction(sTwo, "p2", { type: "pass" }) === null, "2枚テスト: p2パス")
    assert(handleAction(sTwo, "p1", { type: "pass" }) === null, "2枚テスト: p1パス")
    assert(handleAction(sTwo, "p2", { type: "takeLife" }) === null, "2枚テスト: ライフで受ける")
    assert(sTwo.players.p2.hand.length === 0 && sTwo.players.p2.trashCards.filter((id) => id === RV008).length === 2, "同名2枚ともコストを支払わずに使用された")
    assert(sTwo.players.p1.field.spirits.length === 1 && (!sTwo.players.p1.field.spirits.some((sp) => sp.instanceId === spTwo1.instanceId) || !sTwo.players.p1.field.spirits.some((sp) => sp.instanceId === spTwo2.instanceId)), "2枚分の破壊が解決された")

    // 4b4. 動かない: ライフ1でアタックを受けたら0で負けが決まり使えない
    const sDead = game("rv008-life-zero", true)
    const atkDead = putOnField(sDead, "p1", VANILLA, 1)
    sDead.players.p2.life = 1
    sDead.players.p2.hand = [RV008, RV009]
    sDead.phase = "attack"
    sDead.turnPlayer = "p1"
    assert(handleAction(sDead, "p1", { type: "attack", instanceId: atkDead.instanceId }) === null, "ライフ1アタック")
    assert(handleAction(sDead, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sDead, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sDead, "p2", { type: "takeLife" }) === null, "ライフ1をライフで受ける")
    assert(sDead.players.p2.life === 0 && sDead.winner === "p1" && sDead.pendingChoice === null, "ライフ0で負けが決まり確認も出ない")
    assert(sDead.players.p2.hand.includes(RV008) && sDead.players.p2.hand.includes(RV009), "ライフ0決着時は覇王爆炎撃・絶甲氷盾ともに使えず手札に残る")

    // 4c. 動かない: 自分の効果で自分のライフが減るときは使えない
    const sOwn = game("rv008-own-life-loss", true)
    const ownSp = putOnField(sOwn, "p1", VANILLA, 1)
    sOwn.players.p1.hand = [RV008]
    resolveAction(sOwn, "p1", ownSp, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1, lifeAsEffect: true })
    assert(sOwn.pendingChoice === null && sOwn.players.p1.life === 4, "自分の効果でライフが1減る")
    assert(sOwn.players.p1.hand.includes(RV008), "自分の効果でライフが減っても覇王爆炎撃は使えない")

    // 4d. 動かない (Q26665): 相手が「フラッシュ効果を使えない」効果を発揮しているときは使えない
    const sLock = game("rv008-q26665")
    const atkLock = putOnField(sLock, "p1", VANILLA, 1)
    sLock.players.p2.hand = [RV008]
    sLock.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p2" },
        until: "turn",
        content: [{ type: "battleLock", lock: "allFlash" }],
    })
    sLock.phase = "attack"
    sLock.turnPlayer = "p1"
    assert(handleAction(sLock, "p1", { type: "attack", instanceId: atkLock.instanceId }) === null, "アタック")
    assert(handleAction(sLock, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sLock, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sLock, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(sLock.players.p2.hand.includes(RV008) && sLock.players.p2.life === 4, "Q26665: フラッシュ効果を使えない間は使用できず手札に残る")

    // 4e. e4 バースト（相手スピリットのアタック後にBP12000以下破壊）＋ e5 フラッシュ（合体破壊モード）
    const sBurst = game("rv008-burst")
    const bAtk = putOnField(sBurst, "p1", VANILLA, 1) // BP1000
    const bOther = putOnField(sBurst, "p1", VANILLA, 1) // BP1000
    sBurst.players.p2.burst = RV008
    sBurst.players.p2.burstSet = true
    sBurst.phase = "attack"
    sBurst.turnPlayer = "p1"
    assert(sBurst.players.p1.field.spirits.some((sp) => sp.instanceId === bOther.instanceId), "バースト前に相手スピリットがいる")
    assert(handleAction(sBurst, "p1", { type: "attack", instanceId: bAtk.instanceId }) === null, "アタックでバースト発動")
    assert(!sBurst.players.p1.field.spirits.some((sp) => sp.instanceId === bOther.instanceId), "RV008-e4: バーストでBP12000以下の相手スピリットを破壊した")

    // フラッシュの合体破壊モード
    const sComb = game("rv008-flash-combined", true)
    const host = putOnField(sComb, "p1", VANILLA, 1)
    const brv = putOnField(sComb, "p1", BRAVE, 0)
    host.braveRefs = [{ slot: "single", instanceId: brv.instanceId }]
    brv.braveCombined = true
    sComb.players.p1.field.spirits = [host]
    sComb.players.p1.field.combinedBraves = [brv]
    refreshLevelAsOverrides(sComb)
    sComb.players.p2.hand = [RV008]
    sComb.phase = "main"
    sComb.turnPlayer = "p2"
    assert(handleAction(sComb, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2が覇王爆炎撃をフラッシュ使用")
    assert(sComb.pendingChoice?.kind === "option", "モード選択")
    const combOpt = sComb.pendingChoice!.options!.find((o) => o.includes("合体"))!
    assert(handleAction(sComb, "p2", { type: "resolveChoice", option: combOpt }) === null, "合体破壊モードを選ぶ")
    if (sComb.pendingChoice !== null && sComb.pendingChoice.pid === "p2") {
        assert(handleAction(sComb, "p2", { type: "resolveChoice", instanceId: host.instanceId }) === null, "合体スピリットを選ぶ")
    }
    if (sComb.pendingChoice !== null) {
        assert(handleAction(sComb, sComb.pendingChoice.pid, { type: "resolveChoice" }) === null, "ブレイヴを残すかどうかの確認を閉じる")
    }
    assert(!sComb.players.p1.field.spirits.some((sp) => sp.instanceId === host.instanceId), "RV008-e5: 合体スピリットを破壊した")
}

console.log("=== 5. F5558-9 (SD56-RV009 絶甲氷盾): トラッシュ/手札免疫・無償使用・《神託》・制限・バースト・フラッシュ ===")
{
    // 5a. e1 トラッシュ免疫・e2 手札免疫（Q26668）
    const sImm = game("rv009-imm")
    sImm.players.p1.trashCards.push(RV009)
    assert(isTrashCardProtected(RV009, sImm, "p1", "p1", null) === true, "RV009-e1: トラッシュで自分の効果も受けない")
    assert(isTrashCardProtected(RV009, sImm, "p1", "p2", null) === true, "RV009-e1: トラッシュで相手の効果も受けない")
    sImm.players.p1.hand = [RV009]
    assert(cardSelfImmuneInZone(sImm, "p1", RV009, "hand", "p2") === true, "Q26668: 手札で相手の効果を受けない")
    const oppSp = putOnField(sImm, "p2", VANILLA, 1)
    resolveAction(sImm, "p2", oppSp, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(sImm.players.p1.hand.includes(RV009), "Q26668: 相手の効果で手札の絶甲氷盾は破棄されない")

    // 5b. 動く (Q26670): 相手のアタックでライフが減った後に無償使用→バトル終了時にアタックステップ終了＋ハジメ《神託》（対話ありでライフ減少後を確認）
    const sUse = game("rv009-free-use", true)
    const atk = putOnField(sUse, "p1", VANILLA, 1)
    const hajime = putOnField(sUse, "p2", HAJIME, 0)
    sUse.players.p2.hand = [RV009]
    sUse.phase = "attack"
    sUse.turnPlayer = "p1"
    assert(handleAction(sUse, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(sUse, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sUse, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sUse, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(sUse.players.p2.life === 4 && sUse.pendingChoice?.kind === "option" && sUse.pendingChoice.prompt.includes("絶甲氷盾"), "ライフが減った後に絶甲氷盾の使用確認が出る")
    assert(handleAction(sUse, "p2", { type: "resolveChoice", option: "使用する" }) === null, "絶甲氷盾を使用する")
    assert(!sUse.players.p2.hand.includes(RV009) && sUse.players.p2.trashCards.includes(RV009), "絶甲氷盾が無償使用されてトラッシュへ")
    assert(sUse.turn === 4 && (sUse.turnPlayer as string) === "p2", `RV009-e5: バトル終了時にアタックステップが終了し次のターンへ進んだ（turn=${sUse.turn}, turnPlayer=${sUse.turnPlayer}, phase=${sUse.phase}）`)
    assert(hajime.cores >= 1, `Q26670: ハジメの《神託》が発揮してコアが増える（cores=${hajime.cores}）`)
    assert(sUse.players.p2.life === 4, "ライフは1減っている")

    // 5c. 動かない: 自分の効果でライフが減るときは使えない
    const sOwn = game("rv009-own-life-loss", true)
    const ownSp = putOnField(sOwn, "p1", VANILLA, 1)
    sOwn.players.p1.hand = [RV009]
    resolveAction(sOwn, "p1", ownSp, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1, lifeAsEffect: true })
    assert(sOwn.pendingChoice === null && sOwn.players.p1.life === 4 && sOwn.players.p1.hand.includes(RV009), "自分の効果でライフが減っても絶甲氷盾は使えない")

    // 5d. 動かない (Q26669): フラッシュ効果を使えない間は使えない
    const sLock = game("rv009-q26669")
    const atkLock = putOnField(sLock, "p1", VANILLA, 1)
    sLock.players.p2.hand = [RV009]
    sLock.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p2" },
        until: "turn",
        content: [{ type: "battleLock", lock: "allFlash" }],
    })
    sLock.phase = "attack"
    sLock.turnPlayer = "p1"
    assert(handleAction(sLock, "p1", { type: "attack", instanceId: atkLock.instanceId }) === null, "アタック")
    assert(handleAction(sLock, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sLock, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sLock, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(sLock.players.p2.hand.includes(RV009) && sLock.phase === "attack", "Q26669: フラッシュ効果を使えない間は絶甲氷盾を使えない")

    // 5e. e4 バースト（自分のライフ減少後：ボイドからコア1個をライフに置く）
    const sBurst = game("rv009-burst")
    const bAtk = putOnField(sBurst, "p1", VANILLA, 1)
    sBurst.players.p2.burst = RV009
    sBurst.players.p2.burstSet = true
    sBurst.phase = "attack"
    sBurst.turnPlayer = "p1"
    assert(handleAction(sBurst, "p1", { type: "attack", instanceId: bAtk.instanceId }) === null, "アタック")
    assert(handleAction(sBurst, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sBurst, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(sBurst, "p2", { type: "takeLife" }) === null, "ライフで受ける（5→4→バーストで+1→5）")
    assert(sBurst.players.p2.burst === null && sBurst.players.p2.life === 5, `RV009-e4: バースト発動でライフ+1（life=${sBurst.players.p2.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2403）")
