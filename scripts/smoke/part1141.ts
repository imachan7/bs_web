// smoke パート1141（#772 の回帰テスト）
// 起動効果を持つブレイヴ合体中、合体元スピリットの起動効果が列挙されず発揮不能だった。
// activatableAbilities が合体ブレイヴのぶん＋ホスト自身のぶんをすべて返し、
// AI の合法手にも両方が載ることを確認する（BS12-050 アーケランサー合体時）。
import { assert, createGame, createInstance, refreshLevelAsOverrides } from "./helpers"
import type { GameState } from "./helpers"
import { activatableAbilities } from "../../shared/rules"
import { validateActivateAbility } from "../../server/src/logic/RuleValidator"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const LANCER = "BS12-050" // 突機竜アーケランサー（フラッシュ起動：合体スピリットをBP+3000）
const PLATINUM = "BS08-034" // 空帝竜騎プラチナム（メイン起動：持ちを転召させず召喚）
const FEARAL = "BS08-030" // 機人フィアラル（フラッシュ起動：自身を疲労させてBP+）
const VAN = "BS01-002"

function base(seed: string, hostCardId: string, phase: string, flash: boolean): { s: GameState; host: ReturnType<typeof createInstance> } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = phase as GameState["phase"]
    s.interactiveTargets = true
    s.isFlashTiming = flash
    if (flash) s.battle = { attackerPid: "p2", attackerInstanceId: "dummy", phase: "flash" } as unknown as GameState["battle"]
    const p1 = s.players.p1
    p1.life = 5
    p1.reserve = 10
    p1.hand = []
    p1.deck = Array.from({ length: 40 }, () => VAN)
    p1.trashCards = []
    p1.field.nexuses = []
    p1.field.combinedBraves = []
    p1.burst = null
    p1.burstSet = false
    p1.soulCore = null
    const host = createInstance(hostCardId, s.turn - 1, 3)
    const other = createInstance(VAN, s.turn - 1, 2)
    p1.field.spirits = [host, other]
    refreshLevelAsOverrides(s)
    return { s, host }
}

function combine(s: GameState, host: ReturnType<typeof createInstance>): string {
    const brave = createInstance(LANCER, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave.instanceId
}

console.log("=== #772 プラチナム（メイン起動）：単体では自分の効果だけ ===")
{
    const { s, host } = base("p1141-plat-solo", PLATINUM, "main", false)
    const abilities = activatableAbilities(s, "p1", host)
    assert(abilities.length === 1 && abilities[0]!.effectId === "BS08-034-e1", "プラチナム自身の起動効果が返る")
}

console.log("=== #772 プラチナム＋ランサー：ブレイヴとホストの両方が列挙される ===")
{
    const { s, host } = base("p1141-plat-combined", PLATINUM, "main", false)
    const braveId = combine(s, host)
    const abilities = activatableAbilities(s, "p1", host)
    const lancer = abilities.find((a) => a.effectId === "BS12-050-e3")
    const own = abilities.find((a) => a.effectId === "BS08-034-e1")
    assert(lancer !== undefined && lancer.instanceId === braveId, "ランサーの起動効果がブレイヴの instanceId で返る")
    assert(own !== undefined && own.instanceId === undefined, "プラチナム自身の起動効果も返る")
    assert(validateActivateAbility(s, "p1", host.instanceId, "BS08-034-e1") === null, "サーバーもホストの効果を受理する")
    assert(validateActivateAbility(s, "p1", braveId, "BS12-050-e3") === null, "サーバーもランサーの効果を受理する")
    // プラチナムの効果は「手札から【転召】持ちを召喚」の cancelable 起動。候補が無いと AI は不発起動を合法手にしない（#497）ので【転召】持ちを手札に持たせる
    s.players.p1.hand = ["BS08-007"]
    const abilityMoves = enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "activateAbility")
    assert(abilityMoves.some((m) => m.action.type === "activateAbility" && m.action.instanceId === braveId && m.action.effectId === "BS12-050-e3"), "AIの合法手にランサーの効果がある")
    assert(abilityMoves.some((m) => m.action.type === "activateAbility" && m.action.instanceId === host.instanceId && m.action.effectId === "BS08-034-e1"), "AIの合法手にプラチナムの効果がある")
}

console.log("=== #772 フィアラル（フラッシュ起動）＋ランサー：フラッシュ窓でも両方が列挙される ===")
{
    const { s, host } = base("p1141-fearal-solo", FEARAL, "attack", true)
    const solo = activatableAbilities(s, "p1", host)
    assert(solo.length === 1 && solo[0]!.effectId === "BS08-030-e2", "単体ではフィアラル自身の起動効果が返る")
    const braveId = combine(s, host)
    const abilities = activatableAbilities(s, "p1", host)
    assert(abilities.some((a) => a.effectId === "BS12-050-e3" && a.instanceId === braveId), "ランサーの起動効果が返る")
    assert(abilities.some((a) => a.effectId === "BS08-030-e2" && a.instanceId === undefined), "フィアラル自身の起動効果も返る")
}
