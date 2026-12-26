// smoke パート1464（BS34 u07・F10：removeCores の spread 経路でのリザーブ・ネクサスのソウルコア含否と確認）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { coreZoneChoiceId } from "../../shared/rules"

const HELL_SKULL = "BS34-012" // 側近衆ヘル・スカル（紫・コスト2）
const MUDOU = "BS33-X02" // 戦国六武将ムドウ（紫・アルティメット・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NEXUS = "BS01-100" // ルビーの太陽（赤・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HELL_SKULL).name === "側近衆ヘル・スカル" && getCard(HELL_SKULL).type === "spirit", "HELL_SKULLは側近衆ヘル・スカル")
    assert(getCard(MUDOU).name === "戦国六武将ムドウ" && getCard(MUDOU).type === "ultimate", "MUDOUは戦国六武将ムドウ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.reserve = 2
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 動く場面：BS34-012 Lv2 アタック時、リザーブ／ネクサスのソウルコア確認と枯渇後の自動含め ===")
{
    // 1a: リザーブ（通常1＋ソウル1）で1個目に「残す」→ 2個目は通常枯渇でソウルコアが自動でトラッシュへ
    const s = game("f10-reserve", true)
    s.players.p1.reserve = 15
    const skull = putSpirit(s, "p1", HELL_SKULL, 3) // Lv2
    s.players.p1.hand = [MUDOU]
    s.phase = "main"
    handleAction(s, "p1", { type: "summon", handIndex: 0, level: 3, paySoulCoreFromReserve: true })
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === MUDOU), "012-1 でソウルコア支払いによりムドウを召喚できる")
    const oppNx = putNexus(s, "p2", NEXUS, 1)
    handleAction(s, "p1", { type: "nextPhase" }) // attack へ
    handleAction(s, "p1", { type: "attack", instanceId: skull.instanceId })

    const reserveId = coreZoneChoiceId("reserve", "p2")
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(reserveId), "1個目の候補に相手リザーブが含まれる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: reserveId })

    // 持ち主（p2）にソウルコアを含めるか確認が出る
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.kind === "option", "リザーブのソウルコア確認が持ち主に出る")
    handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]は残す" })
    assert(s.players.p2.reserve === 1 && s.players.p2.soulCore?.zone === "reserve", "1個目は通常コアが移動しソウルコアが残る")
    assert(s.players.p2.trashCores === 1, "トラッシュに1個置かれた")

    // 2個目：リザーブにソウルコアしか残っていないが候補に含まれる
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(reserveId), "ソウルコアのみになったリザーブも候補に残る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: reserveId })
    // 通常コアが尽きているので確認なしでソウルコアがトラッシュへ移り、残り1個は唯一の候補（ネクサス）から自動解決
    assert(s.pendingChoice === null, "2個目のソウルコアと3個目のネクサスまで完了する")
    assert(s.players.p2.reserve === 0 && s.players.p2.soulCore?.zone === "trash", "通常コア枯渇後は自動でソウルコアがトラッシュへ移る")
    assert(oppNx.cores === 0 && s.players.p2.trashCores === 3, "合計3個がトラッシュへ置かれた")

    // 1b: ネクサス（通常1＋ソウル1）で持ち主が「含める」を選ぶとソウルコアがトラッシュへ移る
    const s2 = game("f10-nexus", true)
    const skull2 = putSpirit(s2, "p1", HELL_SKULL, 3)
    putUltimate(s2, "p1", MUDOU, 3)
    s2.players.p2.reserve = 1
    const oppNx2 = putNexus(s2, "p2", NEXUS, 2)
    s2.players.p2.soulCore = { zone: "instance", instanceId: oppNx2.instanceId }
    oppNx2.soulCoreOn = true
    s2.phase = "main"
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: skull2.instanceId })

    assert(s2.pendingChoice !== null && s2.pendingChoice.candidates.includes(oppNx2.instanceId), "ネクサスが候補に含まれる")
    handleAction(s2, "p1", { type: "resolveChoice", instanceId: oppNx2.instanceId })
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p2" && s2.pendingChoice.kind === "option", "ネクサスのソウルコア確認が持ち主に出る")
    handleAction(s2, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" })
    const p2SoulAfter: string | undefined = s2.players.p2.soulCore?.zone
    assert(p2SoulAfter === "trash" && oppNx2.soulCoreOn === undefined, "含めるを選ぶとネクサスのソウルコアがトラッシュへ移る")
    assert(oppNx2.cores === 1 && s2.players.p2.trashCores === 1, "1個目がネクサスからトラッシュへ移った")
}

console.log("=== 2. 動かない場面：ボイド行き spread ではソウルコアのみのリザーブから取れない／ムドウ不在では不発 ===")
{
    // 2a: 行き先がボイドの spread では、ソウルコア1個のみのリザーブは候補にならず動かない
    const s = game("f10-void", false)
    s.players.p2.reserve = 1
    s.players.p2.soulCore = { zone: "reserve" }
    resolveAction(
        s,
        "p1",
        null,
        { type: "removeCores", side: "opponent", from: ["nexus", "reserve"], to: "void", target: "spread", count: 2 },
        undefined,
    )
    assert(s.players.p2.reserve === 1 && s.players.p2.soulCore?.zone === "reserve", "ボイド行き spread ではリザーブのソウルコアが動かない")

    // 2b: ムドウが場にいないと BS34-012 Lv2 でアタックしても発動しない
    const s2 = game("f10-no-mudou", false)
    const skull = putSpirit(s2, "p1", HELL_SKULL, 3)
    s2.players.p2.reserve = 1
    s2.players.p2.soulCore = { zone: "reserve" }
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: skull.instanceId })
    assert(s2.players.p2.reserve === 1 && s2.players.p2.trashCores === 0, "ムドウ不在では相手リザーブのソウルコアは動かない")
}

console.log("すべてのチェックに合格しました 🎉（part1464）")
