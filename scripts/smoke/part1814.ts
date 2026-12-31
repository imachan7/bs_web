// smoke パート1814（未読条件44か所の検証：条件に合う個体・合わない個体の両方を動かす）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    destroySpirit,
    effectiveCost,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activeConstraints, battleLockedByConstraint, hasBraveImmuneAgainst, hasSuperArmorAgainst } from "../../shared/rules/constraints"
import { handImmuneFor } from "../../shared/rules/handImmunity"
import { coreProtectedBy } from "../../shared/rules/coreGate"
import { activeFlashSummonFromHand, hasHandKeywordGrant } from "../../shared/rules/keywordState"
import { magicFixedActivationFee } from "../../shared/rules/activationUseFee"
import { isTriggerSuppressed } from "../../shared/rules/triggerSuppression"
import { summonPreludeSpecs } from "../../shared/rules/summonPrelude"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { destroyedBunshinGoesToHand } from "../../server/src/logic/keywords/bunshin"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string, slot: "left" | "right" | "single" = "single") {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { instanceId: brave.instanceId, slot }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== #1 globalConstraint condition.selfHasSoulCore (BS31-063 / BS33-028) ===")
{
    const s = game("c1_a")
    const kani = putSpirit(s, "p1", "BS31-063", 2) // Lv2
    const kaku = putSpirit(s, "p1", "BS01-070", 2) // 殻人
    const yoroi = putSpirit(s, "p1", "BS33-028", 3) // Lv2
    // ソウルコアなし → 効かない
    s.players.p1.soulCore = { zone: "reserve" }
    assert(!handImmuneFor(s, "p1", "nexus"), "#1 BS31-063-e2 ソウルコアなしで手札耐性なし")
    assert(!coreProtectedBy(s, { ownerPid: "p1", actorPid: "p2", target: kaku, cause: "effect", amount: 1 }), "#1 BS31-063-e3 ソウルコアなしでコア保護なし")
    assert(destroyedBunshinGoesToHand(s, "p1") === undefined, "#1 BS33-028-e2 ソウルコアなしで分身回収なし")
    // ソウルコアあり → 効く
    s.players.p1.soulCore = { zone: "instance", instanceId: kani.instanceId }
    assert(handImmuneFor(s, "p1", "nexus"), "#1 BS31-063-e2 ソウルコアありで手札耐性あり")
    assert(coreProtectedBy(s, { ownerPid: "p1", actorPid: "p2", target: kaku, cause: "effect", amount: 1 }), "#1 BS31-063-e3 ソウルコアありでコア保護あり")
    s.players.p1.soulCore = { zone: "instance", instanceId: yoroi.instanceId }
    assert(destroyedBunshinGoesToHand(s, "p1")?.instanceId === yoroi.instanceId, "#1 BS33-028-e2 ソウルコアありで分身回収あり")
}

console.log("=== #2, #7 constraintGrant filter.braveFamily / filter.combined (BS26-033 / BS37-X02) ===")
{
    const s = game("c2")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const perf = putSpirit(s, "p1", "BS26-033", 4) // Lv3
    combineBrave(s, "p1", perf, "BS10-061") // 機竜ブレイヴ（光導ではない）
    const allyKado = putSpirit(s, "p1", VANILLA, 1)
    combineBrave(s, "p1", allyKado, "BS26-061") // 光導ブレイヴ
    const allyOther = putSpirit(s, "p1", VANILLA, 1)
    combineBrave(s, "p1", allyOther, "BS10-061") // 機竜ブレイヴ
    const allyUncombined = putSpirit(s, "p1", VANILLA, 1)
    assert(activeConstraints(s, "p1", allyKado).some((c) => c.type === "unblockableBy"), "#2 BS26-033 光導ブレイヴ合体中はブロックされない")
    assert(!activeConstraints(s, "p1", allyOther).some((c) => c.type === "unblockableBy"), "#2 BS26-033 他系統ブレイヴ合体中は効かない")
    assert(!activeConstraints(s, "p1", allyUncombined).some((c) => c.type === "unblockableBy"), "#7 BS26-033 非合体は効かない")

    const s2 = game("c2_b")
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    const shami = putSpirit(s2, "p1", "BS37-X02", 2) // Lv2
    combineBrave(s2, "p1", shami, "BS35-071", "left") // 異魔神ブレイヴ
    const allyImajin = putSpirit(s2, "p1", VANILLA, 1)
    combineBrave(s2, "p1", allyImajin, "BS35-071", "right")
    const allyNormal = putSpirit(s2, "p1", VANILLA, 1)
    combineBrave(s2, "p1", allyNormal, "BS10-061")
    assert(activeConstraints(s2, "p1", allyImajin).some((c) => c.type === "blockSpiritAllCoresToTrash"), "#2 BS37-X02 異魔神合体中は効く")
    assert(!activeConstraints(s2, "p1", allyNormal).some((c) => c.type === "blockSpiritAllCoresToTrash"), "#2 BS37-X02 通常ブレイヴ合体中は効かない")
}

console.log("=== #3 grantTrigger targetFilter.kinds (BS27-056 / BSC17-008) ===")
{
    // BSC17-008-e3 は kinds:["spirit"] のみ、BS27-056-e2 は kinds:["spirit","ultimate"]
    const s = game("c3")
    const blocker = putUlt(s, "p1", "BSC17-008", 2)
    const e3 = getCard("BSC17-008").effects.find((e) => e.id === "BSC17-008-e3")
    assert(e3 !== undefined && e3.kind === "triggered", "#3 BSC17-008-e3 存在確認")
    if (e3 && e3.kind === "triggered") resolveAction(s, "p1", blocker, e3.action, undefined)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const oppUlt = putUlt(s, "p2", "BS24-065", 1)
    // スピリットにバトル勝利 → ライフ減少あり
    const lifeBeforeSp = s.players.p2.life
    fireTrigger(s, "p1", blocker, "onBattleWin", "blocker", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, oppSp.instanceId)
    assert(s.players.p2.life === lifeBeforeSp - 1, "#3 BSC17-008-e3 スピリット撃破でライフ減少")
    // アルティメットにバトル勝利 → kinds:["spirit"] なので発火しない
    const lifeBeforeUlt = s.players.p2.life
    fireTrigger(s, "p1", blocker, "onBattleWin", "blocker", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, oppUlt.instanceId)
    assert(s.players.p2.life === lifeBeforeUlt, "#3 BSC17-008-e3 アルティメット撃破では発火しない")

    const s2 = game("c3_b")
    const blocker2 = putUlt(s2, "p1", "BS27-056", 2)
    const ve2 = getCard("BS27-056").effects.find((e) => e.id === "BS27-056-e2")
    assert(ve2 !== undefined && ve2.kind === "triggered", "#3 BS27-056-e2 存在確認")
    if (ve2 && ve2.kind === "triggered") resolveAction(s2, "p1", blocker2, ve2.action, undefined)
    const oppUlt2 = putUlt(s2, "p2", "BS24-065", 1)
    const lifeBefore2 = s2.players.p2.life
    fireTrigger(s2, "p1", blocker2, "onBattleWin", "blocker", undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, oppUlt2.instanceId)
    assert(s2.players.p2.life === lifeBefore2 - 1, "#3 BS27-056-e2 アルティメット撃破でもライフ減少")
}

console.log("=== #4, #13, #14, #20 setBurstFromHand pick (BS33-006 / BS35-075) ===")
{
    const s = game("c4")
    const condor = putSpirit(s, "p1", "BS33-006", 1)
    const e2 = getCard("BS33-006").effects.find((e) => e.id === "BS33-006-e2")
    assert(e2 !== undefined && e2.kind === "triggered", "#4 BS33-006-e2 存在確認")
    // 不一致（マジックのバースト・同名センゴクコンドル）のみ → セットされない
    s.players.p1.trashCards = ["BS14-091", "BS33-006"]
    if (e2 && e2.kind === "triggered") resolveAction(s, "p1", condor, e2.action, undefined)
    assert(!s.players.p1.burstSet, "#4/#14 BS33-006 マジック・同名はセットできない")
    // 一致（別名のスピリットバースト） → セットされる
    s.players.p1.trashCards = ["BS14-010"]
    if (e2 && e2.kind === "triggered") resolveAction(s, "p1", condor, e2.action, undefined)
    assert(s.players.p1.burstSet && s.players.p1.burst === "BS14-010", "#4 BS33-006 該当スピリットバーストはセットできる")

    // Sバースト持ちスピリット → セットされる
    const s2 = game("c20")
    const palace = putNexus(s2, "p1", "BS35-075", 1)
    const pe2 = getCard("BS35-075").effects.find((e) => e.id === "BS35-075-e2")
    assert(pe2 !== undefined && pe2.kind === "step", "#20 BS35-075-e2 存在確認")
    // 通常バーストのみ → hasSBurst:true なのでセットされない
    s2.players.p1.trashCards = ["BS14-010"]
    if (pe2 && pe2.kind === "step") resolveAction(s2, "p1", palace, pe2.action, undefined)
    assert(!s2.players.p1.burstSet, "#20 BS35-075 通常バーストはセットできない")
    // Sバースト持ちスピリット → セットされる
    s2.players.p1.trashCards = ["BS32-007"]
    if (pe2 && pe2.kind === "step") resolveAction(s2, "p1", palace, pe2.action, undefined)
    assert(s2.players.p1.burstSet && s2.players.p1.burst === "BS32-007", "#20 BS35-075 Sバースト持ちスピリットはセットできる")
}

console.log("=== #5 moveCards pick.cost (BS11-007-e1) ===")
{
    const s = game("c5")
    const helios = putSpirit(s, "p1", "BS11-007", 1)
    const e1 = getCard("BS11-007").effects.find((e) => e.id === "BS11-007-e1")
    assert(e1 !== undefined && e1.kind === "triggered", "#5 BS11-007-e1 存在確認")
    // コスト5星竜（合う）とコスト8星竜（合わない）をデッキトップに積む
    s.players.p1.deck.unshift("BS06-009", "BS09-X35", VANILLA)
    if (e1 && e1.kind === "triggered") resolveAction(s, "p1", helios, e1.action, undefined)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS06-009"), "#5 BS11-007 コスト7以下の星竜は召喚される")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS09-X35"), "#5 BS11-007 コスト8の星竜は召喚されない")
}

console.log("=== #6 keywordGrant filter.keyword (BS24-X02-e3) ===")
{
    const s = game("c6")
    s.turnPlayer = "p2" // 相手ターン
    putSpirit(s, "p1", "BS24-X02", 1)
    const hasJugeki = putSpirit(s, "p1", "BS02-015", 3) // ハンプダンプ Lv2(3c)で呪撃持ち
    const noJugeki = putSpirit(s, "p1", VANILLA, 1)
    assert(spiritHasKeyword(s, "p1", hasJugeki, "jumetsugeki"), "#6 BS24-X02 呪撃持ちは呪滅撃を得る")
    assert(!spiritHasKeyword(s, "p1", noJugeki, "jumetsugeki"), "#6 BS24-X02 呪撃なしは呪滅撃を得ない")
}

console.log("=== #8, #9 constraintGrant filter.kinds / filter.cost (BS26-061-e2) ===")
{
    const s = game("c8")
    s.phase = "attack"
    s.turnPlayer = "p2" // 相手のアタックステップ
    const host = putSpirit(s, "p1", VANILLA, 1)
    combineBrave(s, "p1", host, "BS26-061")
    const oppUlt3 = putUlt(s, "p2", "BS24-065", 1) // コスト3アルティメット（合う）
    const oppUlt4 = putUlt(s, "p2", "BS24-058", 1) // コスト4アルティメット（コスト不一致）
    const oppSp3 = putSpirit(s, "p2", "BS01-008", 1) // コスト3スピリット（kinds不一致）
    assert(activeConstraints(s, "p2", oppUlt3).some((c) => c.type === "cantAttack"), "#8/#9 BS26-061 コスト3アルティメットはアタック不可")
    assert(!activeConstraints(s, "p2", oppUlt4).some((c) => c.type === "cantAttack"), "#9 BS26-061 コスト4アルティメットはアタック可")
    assert(!activeConstraints(s, "p2", oppSp3).some((c) => c.type === "cantAttack"), "#8 BS26-061 コスト3スピリットはアタック可")
}

console.log("=== #10 keywordGrant filter.kinds (BS30-031-e2) ===")
{
    const s = game("c10")
    putSpirit(s, "p1", "BS30-031", 2) // Lv2
    const spBunsan = putSpirit(s, "p1", "BS29-031", 2) // 天使ミスエル Lv2(2c)で分散持ち
    const ultNoBunsan = putUlt(s, "p1", "BS24-065", 1) // アルティメット
    assert(spiritHasKeyword(s, "p1", spBunsan, "kobo"), "#10 BS30-031 分散持ちスピリットは光芒を得る")
    assert(!spiritHasKeyword(s, "p1", ultNoBunsan, "kobo"), "#10 BS30-031 アルティメットは光芒を得ない")
}

console.log("=== #11 globalConstraint+whileCombined condition.selfHasSoulCore (BS31-077-e2) ===")
{
    const s = game("c11")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const host = putSpirit(s, "p1", VANILLA, 2)
    const brave = combineBrave(s, "p1", host, "BS31-077")
    s.battle = { attackerInstanceId: host.instanceId, blockerInstanceId: null, directed: false }
    s.players.p1.soulCore = { zone: "reserve" }
    assert(!battleLockedByConstraint(s, "p2", "burst"), "#11 BS31-077 ソウルコアなしでバースト封じなし")
    // 合体スピリット（ホスト）にソウルコアを置く
    s.players.p1.soulCore = { zone: "instance", instanceId: host.instanceId }
    assert(battleLockedByConstraint(s, "p2", "burst"), "#11 BS31-077 ホストにソウルコアありでバースト封じあり")
    // ブレイヴ参照も念のため
    assert(brave.braveCombined === true, "#11 BS31-077 合体状態")
}

console.log("=== #12 handKeywordGrant condition.selfHasSoulCore (BS32-022-e1) ===")
{
    const s = game("c12")
    const gray = putSpirit(s, "p1", "BS32-022", 1)
    const ninpuCard = getCard("BS31-025")
    s.players.p1.soulCore = { zone: "reserve" }
    assert(!hasHandKeywordGrant(s, "p1", ninpuCard, "soku"), "#12 BS32-022 ソウルコアなしで神速付与なし")
    s.players.p1.soulCore = { zone: "instance", instanceId: gray.instanceId }
    assert(hasHandKeywordGrant(s, "p1", ninpuCard, "soku"), "#12 BS32-022 ソウルコアありで神速付与あり")
}

console.log("=== #15 constraint condition.selfHasSoulCore (BS33-X01-e1) ===")
{
    const s = game("c15")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const ten = putSpirit(s, "p1", "BS33-X01", 2)
    s.players.p1.soulCore = { zone: "reserve" }
    assert(!activeConstraints(s, "p1", ten).some((c) => c.type === "canDirectAttack"), "#15 BS33-X01 ソウルコアなしで無限刃なし")
    s.players.p1.soulCore = { zone: "instance", instanceId: ten.instanceId }
    assert(activeConstraints(s, "p1", ten).some((c) => c.type === "canDirectAttack"), "#15 BS33-X01 ソウルコアありで無限刃あり")
}

console.log("=== #16 familyGrant condition.ownSpiritMatches (BS33-X03-e2) ===")
{
    const s = game("c16")
    const yaiba = putSpirit(s, "p1", "BS33-X03", 3) // Lv2
    const ult = putUlt(s, "p1", "BS24-065", 1)
    s.players.p1.soulCore = { zone: "reserve" }
    assert(!spiritHasFamily(s, "p1", ult, "家臣"), "#16 BS33-X03 スピリットにソウルコアなしで家臣付与なし")
    s.players.p1.soulCore = { zone: "instance", instanceId: yaiba.instanceId }
    assert(spiritHasFamily(s, "p1", ult, "家臣"), "#16 BS33-X03 スピリットにソウルコアありで家臣付与あり")
}

console.log("=== #17, #41 symbolAddGrant filter.attackingOnly (BS34-007-e2 / BSC23-039-e3) ===")
{
    const s = game("c17")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const rex = putSpirit(s, "p1", "BS34-007", 5) // Lv3
    s.players.p1.soulCore = { zone: "instance", instanceId: rex.instanceId }
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(rex) === 1, "#17 BS34-007 非アタック中はシンボル1")
    s.battle = { attackerInstanceId: rex.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(rex) === 2, "#17 BS34-007 アタック中はシンボル2")

    const s2 = game("c41")
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    const gantan = putSpirit(s2, "p1", "BSC23-039", 3) // Lv2
    putSpirit(s2, "p1", "BSC18-027", 1) // トワイライトゴシック（1チーム）
    s2.players.p1.soulCore = { zone: "instance", instanceId: gantan.instanceId }
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(gantan) === 1, "#41 BSC23-039 非アタック中はシンボル1")
    s2.battle = { attackerInstanceId: gantan.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(gantan) === 2, "#41 BSC23-039 アタック中はシンボル2")
}

console.log("=== #18 constraint condition.opponentBurstSet (BS34-X04-e2) ===")
{
    const s = game("c18")
    const third = putSpirit(s, "p1", "BS34-X04", 2) // Lv2
    placeBurst(s, "p2", "BS14-010")
    assert(!activeConstraints(s, "p1", third).some((c) => c.type === "indestructible"), "#18 BS34-X04 相手バーストありで破壊耐性なし")
    s.players.p2.burstSet = false
    s.players.p2.burst = null
    assert(activeConstraints(s, "p1", third).some((c) => c.type === "indestructible"), "#18 BS34-X04 相手バーストなしで破壊耐性あり")
}

console.log("=== #19 globalConstraint condition.ownFieldHasAllNames (BS34-052-e2) ===")
{
    const s = game("c19")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "BS34-052", 2) // Lv2
    assert(magicFixedActivationFee(s, "p2") === 0, "#19 BS34-052 タイダル・ブルーなしで追加コスト0")
    putUlt(s, "p1", "BS33-X06", 1) // 戦国六武将タイダル・ブルー
    assert(magicFixedActivationFee(s, "p2") === 3, "#19 BS34-052 タイダル・ブルーありで追加コスト3")
}

console.log("=== #21 globalConstraint condition.ownHandAtMost (BS35-062-e2) ===")
{
    const s = game("c21")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const shaga = putSpirit(s, "p1", "BS35-062", 2) // Lv2
    s.battle = { attackerInstanceId: shaga.instanceId, blockerInstanceId: null, directed: false }
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA] // 3枚 → 不可
    assert(!battleLockedByConstraint(s, "p2", "magic", "BS01-114", true), "#21 BS35-062 手札3枚でマジック封じなし")
    s.players.p1.hand = [VANILLA, VANILLA] // 2枚 → 効く
    assert(battleLockedByConstraint(s, "p2", "magic", "BS01-114", true), "#21 BS35-062 手札2枚でマジック封じあり")
}

console.log("=== #22 keyword condition.soulCoreIn (BS37-037-e2) ===")
{
    const s = game("c22")
    const epi = putSpirit(s, "p1", "BS37-037", 2) // Lv2
    s.players.p1.soulCore = { zone: "reserve" }
    assert(!hasSuperArmorAgainst(s, epi, ["purple"]), "#22 BS37-037 ソウルコアがリザーブで超装甲なし")
    s.players.p1.soulCore = { zone: "life" }
    assert(hasSuperArmorAgainst(s, epi, ["purple"]), "#22 BS37-037 ソウルコアがライフで超装甲あり")
}

console.log("=== #23 constraintGrant filter.level (BS37-X05-e3) ===")
{
    const s = game("c23")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const hanu = putSpirit(s, "p1", "BS37-X05", 3) // Lv3・神皇
    s.players.p1.soulCore = { zone: "life" }
    s.battle = { attackerInstanceId: hanu.instanceId, blockerInstanceId: null, directed: false }
    const oppLv2 = putSpirit(s, "p2", "BS01-008", 3) // Lv2
    const oppLv3 = putSpirit(s, "p2", "BS01-008", 8) // Lv3
    assert(activeConstraints(s, "p2", oppLv2).some((c) => c.type === "cantBlock"), "#23 BS37-X05 相手Lv2はブロック不可")
    assert(!activeConstraints(s, "p2", oppLv3).some((c) => c.type === "cantBlock"), "#23 BS37-X05 相手Lv3はブロック可")
}

console.log("=== #24, #25 moveCards countCounter pick.cardType / pick.color (BS38-051-e1) ===")
{
    const s = game("c24")
    s.players.p1.soulCore = { zone: "reserve" }
    const denial = putUlt(s, "p1", "BS38-051", 1)
    const e1 = getCard("BS38-051").effects.find((e) => e.id === "BS38-051-e1")
    assert(e1 !== undefined && e1.kind === "triggered", "#24 BS38-051-e1 存在確認")
    // トラッシュに赤スピリット（色不一致）・紫マジック（種別不一致）・紫スピリット（一致）
    s.players.p1.trashCards = ["BS01-001", "BS01-123", "BS01-027"]
    if (e1 && e1.kind === "triggered") {
        putSpirit(s, "p2", VANILLA, 2)
        resolveAction(s, "p1", denial, e1.action, undefined)
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS01-027"), "#24/#25 BS38-051 紫スピリットは召喚される")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS01-001"), "#25 BS38-051 赤スピリットは召喚されない")
    assert(s.players.p1.trashCards.includes("BS01-123"), "#24 BS38-051 紫マジックはトラッシュに残る")
}

console.log("=== #26 colorlessGrant subjectFilter.kinds (BS38-015-e2) ===")
{
    const s = game("c26")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "BS38-015", 3) // Lv2
    const ult = putUlt(s, "p1", "BS24-065", 1)
    const sp = putSpirit(s, "p1", VANILLA, 1)
    s.battle = { attackerInstanceId: ult.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s)
    assert(ult.colorless === true, "#26 BS38-015 アルティメットはアタック中に無色")
    s.battle = { attackerInstanceId: sp.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s)
    assert(sp.colorless !== true, "#26 BS38-015 スピリットはアタック中に無色にならない")
}

console.log("=== #27, #28 braveStatsAs filter.imajinOnly / filter.minCores (BS38-RVX06-e2) ===")
{
    const s = game("c27")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "BS38-RVX06", 1)
    const imajin1 = putSpirit(s, "p1", "BS35-071", 1) // 異魔神・1コア（一致）
    const imajin0 = putSpirit(s, "p1", "BS35-071", 0) // 異魔神・0コア（minCores不一致）
    const normal1 = putSpirit(s, "p1", "BS10-061", 1) // 通常ブレイヴ・1コア（imajinOnly不一致）
    refreshLevelAsOverrides(s)
    assert(imajin1.braveStatsAsContinuous?.cost === 10, "#27/#28 BS38-RVX06 1コア異魔神ブレイヴはステータス上書き")
    assert(imajin0.braveStatsAsContinuous === undefined, "#28 BS38-RVX06 0コア異魔神ブレイヴは上書きされない")
    assert(normal1.braveStatsAsContinuous === undefined, "#27 BS38-RVX06 通常ブレイヴは上書きされない")
}

console.log("=== #29 reviveOnDestroy filter.kinds (BS38-059-e3) ===")
{
    const s = game("c29")
    putUlt(s, "p1", "BS38-059", 3) // Lv4・獄海提督
    const gokuSp = putSpirit(s, "p1", "BS38-044", 1) // 獄海スピリット
    const otherUlt = putUlt(s, "p1", "BS24-065", 1) // 獄海でないアルティメット
    destroySpirit(s, "p1", gokuSp.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === gokuSp.instanceId && sp.isRested), "#29 BS38-059 獄海スピリットは疲労状態で残る")
    destroySpirit(s, "p1", otherUlt.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s.players.p1.field.ultimates.some((u) => u.instanceId === otherUlt.instanceId), "#29 BS38-059 獄海でないアルティメットは残らない")
}

console.log("=== #30 activated condition.soulCoreIn (BS38-RV031-e2) ===")
{
    const s = game("c30")
    s.phase = "attack"
    s.turnPlayer = "p2" // 相手のアタックステップ
    const wall = putNexus(s, "p1", "BS38-RV031", 2) // Lv2
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    s.battle = { attackerInstanceId: oppAtk.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.players.p1.soulCore = { zone: "reserve" }
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: wall.instanceId, effectId: "BS38-RV031-e2" })
    assert(err1 !== null, "#30 BS38-RV031 ソウルコアがリザーブでは起動不可")
    s.players.p1.soulCore = { zone: "life" }
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: wall.instanceId, effectId: "BS38-RV031-e2" })
    assert(err2 === null, "#30 BS38-RV031 ソウルコアがライフなら起動可")
}

console.log("=== #31 triggerSuppression condition.soulCoreIn (BS38-RV035-e3) ===")
{
    const s = game("c31")
    putNexus(s, "p1", "BS38-RV035", 2) // Lv2
    s.players.p1.soulCore = { zone: "reserve" }
    assert(!isTriggerSuppressed(s, "p2", "onDestroy", "spirit"), "#31 BS38-RV035 ソウルコアがリザーブで破壊時抑止なし")
    s.players.p1.soulCore = { zone: "life" }
    assert(isTriggerSuppressed(s, "p2", "onDestroy", "spirit"), "#31 BS38-RV035 ソウルコアがライフで破壊時抑止あり")
}

console.log("=== #32 globalConstraint condition.braveBothSlots (BS38-CP02-e2) ===")
{
    const s = game("c32")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const leftShinou = putSpirit(s, "p1", "BS35-X03", 1) // 神皇
    const rightShinou = putSpirit(s, "p1", "BS35-X03", 1) // 神皇
    const rightOther = putSpirit(s, "p1", VANILLA, 1) // 非神皇
    const imajin = createInstance("BS38-CP02", s.turn, 0)
    imajin.braveCombined = true
    s.players.p1.field.combinedBraves.push(imajin)
    leftShinou.braveRefs = [{ instanceId: imajin.instanceId, slot: "left" }]
    rightOther.braveRefs = [{ instanceId: imajin.instanceId, slot: "right" }]
    refreshLevelAsOverrides(s)
    s.battle = { attackerInstanceId: leftShinou.instanceId, blockerInstanceId: null, directed: false }
    assert(!battleLockedByConstraint(s, "p2", "handCards", "BS01-114", true), "#32 BS38-CP02 片側が非神皇では手札封じなし")
    rightOther.braveRefs = []
    rightShinou.braveRefs = [{ instanceId: imajin.instanceId, slot: "right" }]
    refreshLevelAsOverrides(s)
    assert(battleLockedByConstraint(s, "p2", "handCards", "BS01-114", true), "#32 BS38-CP02 両側が神皇なら手札封じあり")
}

console.log("=== #33 braveImmuneGrant filter.family (BS39-RV011-e1) ===")
{
    const s = game("c33")
    s.phase = "main"
    s.turnPlayer = "p2" // 相手のメインステップ
    const sail = putSpirit(s, "p1", "BS39-RV011", 1) // 十冠
    const other = putSpirit(s, "p1", VANILLA, 1) // 非神皇・非十冠
    refreshLevelAsOverrides(s)
    assert(hasBraveImmuneAgainst(sail, ["red"], s), "#33 BS39-RV011 十冠スピリットはブレイヴ耐性あり")
    assert(!hasBraveImmuneAgainst(other, ["red"], s), "#33 BS39-RV011 他系統スピリットはブレイヴ耐性なし")
}

console.log("=== #34 symbolAddGrant filter.combined (BS39-008-e2) ===")
{
    const s = game("c34")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const horse = putSpirit(s, "p1", "BS39-008", 4) // Lv2
    combineBrave(s, "p1", horse, "BS10-061")
    const combinedAlly = putSpirit(s, "p1", VANILLA, 1)
    combineBrave(s, "p1", combinedAlly, "BS10-061") // 剣鎧竜バスター・ドラゴン（シンボル1）→ 基本2 + 追加1 = 3
    const soloAlly = putSpirit(s, "p1", VANILLA, 1) // 基本1
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(combinedAlly) === 1 + getCard("BS10-061").symbol.length + 1, "#34 BS39-008 合体中スピリットは赤シンボル+1")
    assert(instanceSymbolCount(soloAlly) === 1, "#34 BS39-008 非合体スピリットはシンボル変化なし")
}

console.log("=== #35, #36 summonPrelude pick.cardType / pick.keywordNameContains (BS39-023-e1) ===")
{
    const s = game("c35")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "BS39-023", 1)
    putSpirit(s, "p2", VANILLA, 1)
    assert(summonPreludeSpecs(s, "p1", "BS01-053", { zone: "hand", index: -1 }).length > 0, "#35/#36 BS39-023 神速スピリット召喚は対象")
    assert(summonPreludeSpecs(s, "p1", VANILLA, { zone: "hand", index: -1 }).length === 0, "#36 BS39-023 神速なしスピリットは対象外")
    assert(summonPreludeSpecs(s, "p1", "BS10-061", { zone: "hand", index: -1 }).length === 0, "#35 BS39-023 ブレイヴは対象外")
}

console.log("=== #37 symbolFix condition.selfHasSoulCore (BS39-063-e2) ===")
{
    const s = game("c37")
    s.phase = "main"
    s.turnPlayer = "p1"
    const heavy = putNexus(s, "p1", "BS39-063", 1) // Lv2
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    assert(heavy.symbolsForSummonReduction === undefined, "#37 BS39-063 ソウルコアなしで軽減シンボル固定なし")
    s.players.p1.soulCore = { zone: "instance", instanceId: heavy.instanceId }
    refreshLevelAsOverrides(s)
    assert(heavy.symbolsForSummonReduction !== undefined, "#37 BS39-063 ソウルコアありで軽減シンボル固定あり")
}

console.log("=== #38 flashSummonFromHand condition.soulCoreIn (BS39-X03-e1) ===")
{
    const s = game("c38")
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.soulCore = { zone: "reserve" }
    assert(activeFlashSummonFromHand(s, "p1", "BS39-X03") === undefined, "#38 BS39-X03 ソウルコアがリザーブでは雷神速不可")
    s.players.p1.soulCore = { zone: "life" }
    assert(activeFlashSummonFromHand(s, "p1", "BS39-X03")?.id === "BS39-X03-e1", "#38 BS39-X03 ソウルコアがライフなら雷神速可")
}

console.log("=== #39 activated condition.allOf (BS39-X03-e4) ===")
{
    const s = game("c39")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const gale = putSpirit(s, "p1", "BS39-X03", 3) // Lv2
    gale.isRested = true
    s.battle = { attackerInstanceId: gale.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.players.p1.soulCore = { zone: "reserve" }
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: gale.instanceId, effectId: "BS39-X03-e4" })
    assert(err1 !== null, "#39 BS39-X03-e4 ソウルコアがリザーブでは起動不可")
    s.players.p1.soulCore = { zone: "life" }
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: gale.instanceId, effectId: "BS39-X03-e4" })
    assert(err2 === null, "#39 BS39-X03-e4 アタック中＋ライフにソウルコアで起動可")
}

console.log("=== #40 activated condition.allOf (BSC21-X04-e2) ===")
{
    const s = game("c40")
    s.phase = "attack"
    s.turnPlayer = "p1"
    const host = putSpirit(s, "p1", "BS01-X01", 1) // コスト6（合体条件コスト5以上を満たす）
    const sword = combineBrave(s, "p1", host, "BSC21-X04")
    putSpirit(s, "p2", VANILLA, 1)
    s.battle = { attackerInstanceId: host.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.players.p1.soulCore = { zone: "reserve" }
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: sword.instanceId, effectId: "BSC21-X04-e2" })
    assert(err1 !== null, "#40 BSC21-X04-e2 ソウルコアがリザーブでは起動不可")
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores += 1
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: sword.instanceId, effectId: "BSC21-X04-e2" })
    assert(err2 === null, `#40 BSC21-X04-e2 アタック中＋トラッシュにソウルコアで起動可 (${err2})`)
}

console.log("=== #42 levelAs subjectFilter.nameContains (BSC24-034-e1) ===")
{
    const s = game("c42")
    putSpirit(s, "p1", "BSC24-034", 1)
    const kami = putSpirit(s, "p1", "BS02-039", 2) // 神機ミョルニール（Lv1=2c, Lv3=5c）
    const nonKami = putSpirit(s, "p1", "BS01-008", 1) // メタルバーン（神を含まない）
    s.players.p1.soulCore = { zone: "instance", instanceId: nonKami.instanceId }
    refreshLevelAsOverrides(s)
    assert(currentLevel(nonKami).level === 1, "#42 BSC24-034 名前に神を含まないスピリットはLv最大にならない")
    s.players.p1.soulCore = { zone: "instance", instanceId: kami.instanceId }
    refreshLevelAsOverrides(s)
    assert(currentLevel(kami).level === 3, "#42 BSC24-034 名前に神を含むソウルコア持ちはLv最大になる")
}

console.log("=== #43 symbolAddGrant filter.team (BSC28-024-e1) ===")
{
    const s = game("c43")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "BSC28-024", 4) // Lv2
    s.players.p1.field.magics.push(createInstance("BSC18-042", s.turn, 0)) // 歌マジック1枚
    const twilight = putSpirit(s, "p1", "BSC18-027", 1) // トワイライトゴシック
    const other = putSpirit(s, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(twilight) === 2, "#43 BSC28-024 トワイライトゴシックは黄シンボル+1")
    assert(instanceSymbolCount(other) === 1, "#43 BSC28-024 他チームはシンボル変化なし")
}

console.log("=== #44 costMod condition.ownFieldHasNames (SJ15-05-e2) ===")
{
    const s = game("c44")
    s.phase = "main"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "SJ15-05", 3) // Lv2: 知略のヒョウブ
    putSpirit(s, "p1", "SJ15-04", 1) // 槍撃のショウゲン（クランド不足）
    const burai = getCard("SJ15-07") // コスト8（軽減赤4）
    const costBefore = effectiveCost(s, "p1", burai)
    putSpirit(s, "p1", "SJ15-06", 1) // 火縄のクランド（3体揃う → 総コスト4）
    const costAfter = effectiveCost(s, "p1", burai)
    assert(costBefore > costAfter, `#44 SJ15-05 3体揃うとコスト軽減（${costBefore} → ${costAfter}）`)
}

console.log("=== 追加: moveCards pick.anyOf (BS37-039-e1) ===")
{
    const s = game("extra-bs37-039")
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand = ["BS37-039"]
    s.players.p1.deck = ["BS37-039", VANILLA]
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS37-039-e1" })
    assert(err === null, `BS37-039-e1 アクセル発動成功 (${err})`)
    assert(
        s.players.p1.field.spirits.some((sp) => sp.cardId === "BS37-039"),
        "BS37-039-e1 機人スピリットは召喚される",
    )
    assert(
        !s.players.p1.field.spirits.some((sp) => sp.cardId === VANILLA),
        "BS37-039-e1 機人でないスピリットは召喚されない",
    )
}

console.log("=== 追加: reviveOnDestroy condition.soulCoreIn / filter.family (BS38-X05-e3) ===")
{
    const s = game("extra-bs38-x05")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putSpirit(s, "p1", "BS38-X05", 2) // Lv2
    const jukkan1 = putSpirit(s, "p1", "BS39-RV011", 1)
    s.players.p1.soulCore = { zone: "reserve" }
    destroySpirit(s, "p1", jukkan1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(
        !s.players.p1.field.spirits.some((sp) => sp.instanceId === jukkan1.instanceId),
        "BS38-X05-e3 ソウルコアがリザーブでは残らない",
    )
    const jukkan2 = putSpirit(s, "p1", "BS39-RV011", 1)
    const other = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.soulCore = { zone: "life" }
    destroySpirit(s, "p1", jukkan2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    destroySpirit(s, "p1", other.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(
        s.players.p1.field.spirits.some((sp) => sp.instanceId === jukkan2.instanceId),
        "BS38-X05-e3 ライフにソウルコアありで十冠スピリットが残る",
    )
    assert(
        !s.players.p1.field.spirits.some((sp) => sp.instanceId === other.instanceId),
        "BS38-X05-e3 他系統スピリットは残らない",
    )
}

console.log("すべてのチェックに合格しました 🎉（part1814）")
