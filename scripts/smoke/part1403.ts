// smoke パート1403（BS32-011 陰陽童：011-1 と 011-2 voidCoreFromLife。docs/design/BS32_PLAN_purple.md）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { destroyTargetsBatch } from "../../server/src/logic/removal"

const TARGET = "BS32-011" // 陰陽童（紫・スピリット・コスト2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-101" // 古龍の縄張り（赤・ネクサス）
const DANDE = "BS11-019" // ダンデラビット（緑・召喚時ボイド→リザーブ1）
const REDIRECT = "BS24-013" // サードアイズ・スネーク（voidCoreRedirect）
const CORE_BONUS = "BS01-057" // coreBonus +1
const DRAIN_ALL = "BS01-X02" // coreDrainAllOthers
const BOUNCE_VOID = "BS03-130" // 相手ネクサス戻しでボイド→トラッシュ1
const DESTROY_VOID = "X003D" // voidCoreToSelfPerDestroyed
const REVIVE_COST = "BSC15-007" // 消滅時 cost.voidOneToSelf
const REVIVE_ALSO = "BS15-030" // 破壊時 alsoVoidCoreToReserve: 1
const BUNSHIN_VOID = "BS24-089" // bunshinCoreFromVoid
const BUNSHIN_SRC = "BS22-024" // bunshin
const VOID_WATCHER = "BS18-001" // coresGainedFromVoid（相手メインにボイド増えたら破壊）
const LIFE_BURST = "BS14-X04" // 自分のライフ減少後バースト（無条件召喚）
const SUMMON_BURST = "BS14-010" // 相手の召喚時発揮後バースト

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "陰陽童" && getCard(TARGET).type === "spirit" && getCard(TARGET).cost === 2, "TARGETはBS32-011陰陽童")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(DANDE).name === "ダンデラビット" && getCard(DANDE).type === "spirit", "DANDEはダンデラビット")
    assert(getCard(REDIRECT).name === "サードアイズ・スネーク" && getCard(REDIRECT).type === "spirit", "REDIRECTはサードアイズ・スネーク")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(getCard(CORE_BONUS).effects.some((e) => e.kind === "coreBonus"), "CORE_BONUSはcoreBonus持ち")
    assert(getCard(DRAIN_ALL).effects.some((e) => e.kind === "triggered" && e.action.type === "coreDrainAllOthers"), "DRAIN_ALLはcoreDrainAllOthers持ち")
    assert(getCard(BOUNCE_VOID).type === "magic", "BOUNCE_VOIDはマジック")
    assert(getCard(DESTROY_VOID).effects.some((e) => e.kind === "triggered" && e.action.type === "destroy" && e.action.voidCoreToSelfPerDestroyed === true), "DESTROY_VOIDはvoidCoreToSelfPerDestroyed持ち")
    assert(getCard(REVIVE_COST).effects.some((e) => e.kind === "reviveOnDestroy" && e.cost?.voidOneToSelf === true), "REVIVE_COSTはvoidOneToSelf持ち")
    assert(getCard(REVIVE_ALSO).effects.some((e) => e.kind === "reviveOnDestroy" && e.alsoVoidCoreToReserve === 1), "REVIVE_ALSOはalsoVoidCoreToReserve持ち")
    assert(getCard(BUNSHIN_VOID).effects.some((e) => e.kind === "bunshinCoreFromVoid"), "BUNSHIN_VOIDはbunshinCoreFromVoid持ち")
    assert(getCard(BUNSHIN_SRC).effects.some((e) => e.kind === "triggered" && e.action.type === "bunshin"), "BUNSHIN_SRCはbunshin持ち")
    assert(getCard(VOID_WATCHER).effects.some((e) => e.kind === "fieldEvent" && e.event === "coresGainedFromVoid"), "VOID_WATCHERはcoresGainedFromVoid持ち")
    assert(getCard(LIFE_BURST).effects.some((e) => e.kind === "burst" && e.event === "ownLifeDamaged"), "LIFE_BURSTはライフ減少後バースト")
    assert(getCard(SUMMON_BURST).effects.some((e) => e.kind === "burst" && e.event === "opponentSummonEffectResolved"), "SUMMON_BURSTは召喚時バースト")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 011-1: ソウルコアありでアタック不可・相手効果耐性・ブロック可／なしで解除 ===")
{
    const s = game("c011_1_on")
    const onmyo = put(s, "p1", TARGET, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: onmyo.instanceId }
    onmyo.soulCoreOn = true
    s.phase = "attack"
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: onmyo.instanceId })
    assert(atkErr !== null, "ソウルコアありの陰陽童はアタックできない")
    // 相手の破壊効果を受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === onmyo.instanceId), "ソウルコアありの陰陽童は相手の破壊効果を受けない")
    for (const src of ["nexus", "ultimate", "brave", "magic"] as const) {
        resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], src)
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === onmyo.instanceId), `相手の${src}の破壊効果も受けない`)
    }
    // ブロックはできる
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    const blkErr = declareBlock(s, "p1", onmyo.instanceId)
    assert(blkErr === null, `ソウルコアありの陰陽童でもブロックはできる（err=${blkErr}）`)

    // ソウルコアがリザーブならアタックでき、相手効果で破壊される
    const s2 = game("c011_1_off")
    const onmyo2 = put(s2, "p1", TARGET, 1)
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.phase = "attack"
    const atkOk = handleAction(s2, "p1", { type: "attack", instanceId: onmyo2.instanceId })
    assert(atkOk === null, "ソウルコアなしの陰陽童はアタックできる")
    resolveAction(s2, "p2", null, { type: "destroy", count: 1, filter: { maxBp: 5000 } }, undefined, ["red"], "spirit")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === onmyo2.instanceId), "ソウルコアなしの陰陽童は相手の破壊効果を受ける")
}

console.log("=== 2. 011-2: placeCores（お互い・reserve/spirit/nexus/trash・複数対象・不足時はある分だけ＆置き終わってから敗北） ===")
{
    // 相手のメインステップに相手がダンデラビット召喚 → 相手のライフから相手のリザーブへ
    const s = game("c011_2_opp_dande")
    put(s, "p1", TARGET, 1)
    s.turnPlayer = "p2"
    s.players.p2.hand = [DANDE]
    const beforeLife = s.players.p2.life
    const beforeRes = s.players.p2.reserve
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0 })
    assert(err === null, "相手がダンデラビットを召喚できる")
    assert(s.players.p2.life === beforeLife - 1, `相手のライフが1減る（期待${beforeLife - 1}, 実際${s.players.p2.life}）`)
    // コスト3＋維持1＝4消費、召喚時で1増えるので -3
    assert(s.players.p2.reserve === beforeRes - 3, `相手のリザーブにライフから1個置かれる（実際${s.players.p2.reserve}）`)

    // 自分のメインステップに自分が spirit / nexus / trash へ置く
    const s2 = game("c011_2_own_dests")
    put(s2, "p2", TARGET, 1)
    const sp = put(s2, "p1", VANILLA, 1)
    const nx = put(s2, "p1", NEXUS, 0)
    resolveAction(s2, "p1", null, { type: "placeCores", from: "void", to: "spirit", count: 1, target: "one" })
    assert(s2.players.p1.life === 4 && sp.cores === 2, "spirit置き：自分のライフから1個置かれる")
    resolveAction(s2, "p1", null, { type: "placeCores", from: "void", to: "nexus", count: 1, target: "one" })
    assert(s2.players.p1.life === 3 && nx.cores === 1, "nexus置き：自分のライフから1個置かれる")
    const trashBefore = s2.players.p1.trashCores
    resolveAction(s2, "p1", null, { type: "placeCores", from: "void", to: "trash", count: 1 })
    assert(s2.players.p1.life === 2 && s2.players.p1.trashCores === trashBefore + 1, "trash置き：自分のライフから1個置かれる")

    // 複数対象（target:"all"）でライフ不足（ライフ1で2体に1個ずつ）→ ある分1個だけ置き、置き終わってからライフ0敗北
    const s3 = game("c011_2_all_short")
    put(s3, "p1", TARGET, 1)
    const a = put(s3, "p2", VANILLA, 1)
    const b = put(s3, "p2", VANILLA, 1)
    s3.players.p2.life = 1
    resolveAction(s3, "p2", null, { type: "placeCores", from: "void", to: "spirit", target: "all", count: 1 })
    assert(a.cores + b.cores === 3, `ライフ不足時はある分1個だけ置かれる（合計${a.cores + b.cores}）`)
    assert(s3.players.p2.life === 0 && s3.winner === "p1", "コアを置き終わった後にライフ0で勝敗確定")

    // spread でライフ不足（ライフ1で2個振り分け）→ ある分1個だけ置かれて敗北
    const s4 = game("c011_2_spread_short")
    put(s4, "p1", TARGET, 1)
    const c = put(s4, "p2", VANILLA, 1)
    const d = put(s4, "p2", VANILLA, 1)
    s4.players.p2.life = 1
    resolveAction(s4, "p2", null, { type: "placeCores", from: "void", to: "spirit", spread: true, count: 2 })
    assert(c.cores + d.cores === 3 && s4.players.p2.life === 0 && s4.winner === "p1", "spreadもライフにある分だけ置き勝敗確定")
}

console.log("=== 3. 011-2: ライフ増加効果は何も起きない（Q5376） ===")
{
    const s = game("c011_2_life_noop")
    put(s, "p1", TARGET, 1)
    s.players.p2.life = 1
    resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s.players.p2.life === 1 && s.winner === null, "ライフを増やす効果は何も起きずライフ1のまま・敗北もしない")
}

console.log("=== 4. 011-2: lifeGuard（効果でライフが減らない）ときは置けない（Q28730） ===")
{
    const s = game("c011_2_lifeguard")
    put(s, "p1", TARGET, 1)
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "player", pid: "p2" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "lifeGuard", side: "own", from: "effect", max: 0 } }],
    })
    const resBefore = s.players.p2.reserve
    resolveAction(s, "p2", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p2.life === 5 && s.players.p2.reserve === resBefore, "lifeGuard時はボイドに戻らずコアを置けない")
}

console.log("=== 5. 011-2: ライフ減少後バーストは発動不可・召喚時バーストは発動可（Q5377） ===")
{
    const s = game("c011_2_burst", true)
    put(s, "p2", TARGET, 1)
    placeBurst(s, "p1", LIFE_BURST)
    placeBurst(s, "p2", SUMMON_BURST)
    s.players.p1.hand = [DANDE]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "ダンデラビット召喚が通る")
    assert(s.players.p1.life === 4, "p1のライフが1減る")
    assert(s.players.p1.burst === LIFE_BURST, "p1のライフ減少後バーストは発動せずセットのまま")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice?.burstActivate?.cardId === SUMMON_BURST, "p2の召喚時バーストは発動確認が出る")
}

console.log("=== 6. 011-2: coresGainedFromVoid（BS18-001）が誤発揮しない ===")
{
    const s = game("c011_2_no_void_trigger")
    put(s, "p2", TARGET, 1)
    put(s, "p2", VOID_WATCHER, 1)
    s.players.p1.hand = [DANDE]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.life === 4, "ライフから置かれる")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DANDE), "ボイドから増えていないのでBS18-001で破壊されない")
}

console.log("=== 7. 011-2 + BS24-013 voidCoreRedirect 同時成立 & BS24-013単独不変 ===")
{
    const s = game("c011_2_both_redirect")
    put(s, "p2", TARGET, 1)
    const snake = put(s, "p2", REDIRECT, 1)
    const resBefore = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p1.life === 4, "同時成立：p1のライフから減る")
    assert(s.players.p1.reserve === resBefore, "同時成立：p1のリザーブには増えない")
    assert(snake.cores === 2, "同時成立：置き先はBS24-013に変わる")

    const s2 = game("c011_2_redirect_only")
    const snake2 = put(s2, "p2", REDIRECT, 1)
    resolveAction(s2, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s2.players.p1.life === 5 && snake2.cores === 2, "BS24-013単独：ライフは減らずボイドからBS24-013へ")
}

console.log("=== 8. 各入口: bunshin / cores / removal / revive(cost & also) / bounce / placeCoresOnSpirit ===")
{
    // 8a. bunshin（BS24-089 bunshinCoreFromVoid 併用）
    const s = game("c011_2_bunshin")
    put(s, "p2", TARGET, 1)
    put(s, "p1", BUNSHIN_VOID, 1)
    const src = put(s, "p1", BUNSHIN_SRC, 1)
    const resBefore = s.players.p1.reserve
    resolveAction(s, "p1", src, { type: "bunshin", max: 2 })
    assert(s.players.p1.life === 3 && s.players.p1.reserve === resBefore, "bunshin：ボイド置換分2個がライフから置かれる")
    assert(s.players.p1.field.spirits.filter((sp) => sp.bunshinOf !== undefined).length === 2, "bunshin：分身が2体出る")

    // 8b. cores.ts（coreDrainAllOthers）
    const s2 = game("c011_2_cores_drain")
    put(s2, "p2", TARGET, 2) // 消滅しないようコア2個
    put(s2, "p2", VANILLA, 1) // 消滅する1体
    const drainer = put(s2, "p1", DRAIN_ALL, 1)
    resolveAction(s2, "p1", drainer, { type: "coreDrainAllOthers" })
    assert(s2.players.p1.life === 4 && drainer.cores === 2, "coreDrainAllOthers：消滅1体ぶんライフから自身へ")

    // 8c. removal.ts（voidCoreToSelfPerDestroyed）
    const s3 = game("c011_2_removal_after")
    const onmyo3 = put(s3, "p2", TARGET, 1)
    s3.players.p2.soulCore = { zone: "instance", instanceId: onmyo3.instanceId } // 陰陽童は破壊されない
    onmyo3.soulCoreOn = true
    const victim = put(s3, "p2", VANILLA, 1)
    const destroyer = put(s3, "p1", DESTROY_VOID, 1)
    destroyTargetsBatch(
        s3,
        "p1",
        [{ pid: "p2", instanceId: victim.instanceId }],
        { sourcePid: "p1", sourceType: "spirit", sourceCardId: DESTROY_VOID },
        { voidCoreToSelfPerDestroyed: true, selfInstanceId: destroyer.instanceId },
    )
    assert(s3.players.p1.life === 4 && destroyer.cores === 2, "voidCoreToSelfPerDestroyed：破壊1体ぶんライフから自身へ")

    // 8d. revive.ts（cost.voidOneToSelf：払える場面 & lifeGuardで払えない場面）
    const s4 = game("c011_2_revive_cost")
    put(s4, "p2", TARGET, 1)
    const rev1 = put(s4, "p1", REVIVE_COST, 1)
    resolveAction(s4, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, undefined, ["purple"], "spirit")
    assert(s4.players.p1.life === 4 && s4.players.p1.field.spirits.some((sp) => sp.instanceId === rev1.instanceId && sp.cores === 1), `revive cost.voidOneToSelf：ライフから1個置いて残る（life=${s4.players.p1.life}, cores=${rev1.cores}）`)

    const s4b = game("c011_2_revive_cost_blocked")
    put(s4b, "p2", TARGET, 1)
    const rev1b = put(s4b, "p1", REVIVE_COST, 1)
    s4b.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "player", pid: "p1" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "lifeGuard", side: "own", from: "effect", max: 0 } }],
    })
    resolveAction(s4b, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 }, undefined, ["purple"], "spirit")
    assert(s4b.players.p1.life === 5 && !s4b.players.p1.field.spirits.some((sp) => sp.instanceId === rev1b.instanceId), "revive cost.voidOneToSelf：ライフを減らせないならコストを払えず消滅する")

    // 8e. revive.ts（alsoVoidCoreToReserve：BS15-030 Lv2 は自分フィールド白スピリットのみ条件）
    const s5 = game("c011_2_revive_also")
    put(s5, "p2", TARGET, 1)
    const lovn = put(s5, "p1", REVIVE_ALSO, 3) // Lv2
    const resBefore5 = s5.players.p1.reserve
    destroySpirit(s5, "p1", lovn.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    // 乗っていた3個がリザーブへ + ライフから1個リザーブへ ＝ +4
    assert(s5.players.p1.life === 4 && s5.players.p1.reserve === resBefore5 + 4, `revive alsoVoidCoreToReserve：ライフからリザーブに1個置かれる（life=${s5.players.p1.life}, res=${s5.players.p1.reserve}）`)

    // 8f. bounce.ts（voidCoreToOwnTrashIfOpponent）
    const s6 = game("c011_2_bounce_void")
    put(s6, "p2", TARGET, 1)
    put(s6, "p2", NEXUS, 0)
    const trashBefore6 = s6.players.p1.trashCores
    resolveAction(s6, "p1", null, { type: "return", to: "hand", nexus: "only", count: 1, anySide: true, voidCoreToOwnTrashIfOpponent: 1 })
    assert(s6.players.p1.life === 4 && s6.players.p1.trashCores === trashBefore6 + 1, "bounce voidCoreToOwnTrashIfOpponent：ライフから自分のトラッシュへ1個")

    // 8g. EffectModules.ts placeCoresOnSpirit の coreBonus 追加分
    const s7 = game("c011_2_core_bonus")
    put(s7, "p2", TARGET, 1)
    const bonusSp = put(s7, "p1", CORE_BONUS, 1)
    const resBefore7 = s7.players.p1.reserve
    resolveAction(s7, "p1", null, { type: "placeCores", from: "reserve", to: "spirit", count: 1, target: "one" })
    assert(s7.players.p1.reserve === resBefore7 - 1 && s7.players.p1.life === 4 && bonusSp.cores === 3, `placeCoresOnSpirit coreBonus：リザーブ1＋ライフから追加1＝計3個（life=${s7.players.p1.life}, cores=${bonusSp.cores}）`)
}

console.log("=== 9. 011-2 動かない場面: メインステップ外・コアステップ・場を離れた後 ===")
{
    // アタックステップ中は置換されない
    const s = game("c011_2_off_attack")
    put(s, "p2", TARGET, 1)
    s.phase = "attack"
    const resBefore = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p1.life === 5 && s.players.p1.reserve === resBefore + 1, "アタックステップ中はボイドから置かれる")

    // コアステップの増加は置換されない
    const s2 = game("c011_2_off_corestep")
    put(s2, "p2", TARGET, 1)
    const resBefore2 = s2.players.p1.reserve
    runTurnStart(s2)
    assert(s2.players.p1.life === 5 && s2.players.p1.reserve === resBefore2 + 1, "コアステップの増加はライフからにならない")

    // 陰陽童が場を離れた後は置換されない
    const s3 = game("c011_2_off_left")
    const onmyo = put(s3, "p2", TARGET, 1)
    destroySpirit(s3, "p2", onmyo.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    const resBefore3 = s3.players.p1.reserve
    resolveAction(s3, "p1", null, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s3.players.p1.life === 5 && s3.players.p1.reserve === resBefore3 + 1, "陰陽童が場を離れた後はボイドから置かれる")
}

console.log("すべてのチェックに合格しました 🎉（part1403）")
