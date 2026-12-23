// smoke パート1883（煌臨編 段1 最後の4枚のうち BS40-XX02。docs/design/KOURIN.md §6）
// 除外《煌臨》・煌臨時のコア3個ボイド・《封印》の禁止（F33）・フラッシュ・召喚条件を確認する。
// CP01〜CP03 は part1882
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { timedPlayerRules } from "../../shared/rules/constraints"

const XX02 = "BS40-XX02" // 邪神皇デスピアズ・ゾーク（アルティメット・コスト9・邪神）
const DESPIAZ = "BS39-XX03" // 邪神皇デスピアズ（アルティメット・コスト6・邪神）
const HOST6 = "BS38-051" // 獄土の魔導師ディナイアル（アルティメット・コスト6・邪神）
const HOST5 = "BS38-052" // 獄風極天クルビデンス（アルティメット・コスト5・邪神）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（アルティメット・コスト4・新生/爬獣）
const CP01 = "BS40-CP01" // 輝石十二晶 七月帝ジュライア（【煌封印】持ち）
const ANGEL = "BS40-053" // 煌天使レジエル（黄・《煌臨：黄＆コスト3以上》）
const RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const HOST = "BS10-028" // マタンゴル（緑・コスト5・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(XX02).name === "邪神皇デスピアズ・ゾーク" && getCard(XX02).type === "ultimate" && getCard(XX02).cost === 9, "XX02")
    assert(getCard(XX02).family.includes("邪神"), "XX02は邪神")
    assert(getCard(DESPIAZ).name === "邪神皇デスピアズ" && getCard(DESPIAZ).type === "ultimate" && getCard(DESPIAZ).cost === 6, "DESPIAZ")
    assert(getCard(HOST6).type === "ultimate" && getCard(HOST6).cost === 6 && getCard(HOST6).family.includes("邪神"), "HOST6")
    assert(getCard(HOST5).type === "ultimate" && getCard(HOST5).cost === 5 && getCard(HOST5).family.includes("邪神"), "HOST5")
    assert(getCard(ULT).type === "ultimate" && !getCard(ULT).family.includes("邪神"), "ULTは邪神でない")
    const kourin = getCard(XX02).effects.find((e) => e.kind === "kourin")
    assert(kourin?.kind === "kourin" && kourin.soul === "exclude" && kourin.onto === "ultimate", "XX02のsoul/onto")
    assert(getCard(XX02).summonCondition !== undefined, "XX02に召喚条件がある")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].field.spirits = []
        s.players[pid].field.ultimates = []
        s.players[pid].field.nexuses = []
        s.players[pid].deck = Array.from({ length: 40 }, () => RED)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function openFlash(s: GameState, attackerPid: PlayerId, attacker: ReturnType<typeof createInstance>): void {
    assert(handleAction(s, attackerPid, { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言")
    const other: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    assert(handleAction(s, other, { type: "pass" }) === null, "相手がパスして優先権が戻る")
}

const noFuuin = (s: GameState, pid: PlayerId): boolean =>
    timedPlayerRules(s, pid).some((r) => r.type === "noFuuinForPid")

console.log("=== 1. 除外《煌臨》：トラッシュ・リザーブ・ライフ・フィールドの[ソウルコア]から ===")
for (const zone of ["trash", "reserve", "life", "field"] as const) {
    const s = game(`xx02-exclude-${zone}`)
    const host = put(s, "p1", HOST6, 4)
    const oppA = put(s, "p2", RED, 3)
    const oppB = put(s, "p2", HOST, 3)
    openFlash(s, "p1", put(s, "p1", RED, 1))
    if (zone === "field") s.players.p1.soulCore = { zone: "instance", instanceId: host.instanceId }
    else s.players.p1.soulCore = { zone }
    if (zone === "trash") { s.players.p1.trashCores = 1; s.players.p1.reserve = 19 }
    s.players.p1.hand = [XX02]
    const oppCoresBefore = oppA.cores + oppB.cores
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, `${zone}：煌臨できる`)
    assert(host.cardId === XX02 && host.kourinOrigins?.[0] === HOST6, `${zone}：重なった`)
    assert((s.players.p1.soulCore?.zone as string | undefined) === "removed", `${zone}：[ソウルコア]は除外された`)
    const oppCoresAfter =
        s.players.p2.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(oppCoresBefore - oppCoresAfter === 3, `${zone}：煌臨時に相手のコア3個がボイドへ`)
    assert(!noFuuin(s, "p2"), `${zone}：デスピアズでないので《封印》禁止は付かない`)
}

console.log("=== 2. 除外《煌臨》できない先 ===")
for (const [label, hostId] of [
    ["コスト5以下の邪神アルティメット", HOST5],
    ["邪神でないアルティメット", ULT],
    ["スピリット", CP01],
] as const) {
    const s = game(`xx02-ng-${label}`)
    const host = put(s, "p1", hostId, 4)
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [XX02]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, `${label}には重ねられない`)
    assert(s.players.p1.hand.includes(XX02), `${label}：手札に残る`)
}
{
    // すでに除外されている[ソウルコア]ではできない
    const s = game("xx02-ng-removed")
    const host = put(s, "p1", HOST6, 4)
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.soulCore = { zone: "removed" }
    s.players.p1.hand = [XX02]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "除外済みでは煌臨できない")
}

console.log("=== 3. [邪神皇デスピアズ]に煌臨したときだけ、以後相手は《封印》できない ===")
{
    const s = game("xx02-despiaz", true)
    const host = put(s, "p1", DESPIAZ, 5)
    const opp = put(s, "p2", RED, 3)
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    s.players.p1.reserve = 19
    s.players.p2.soulCore = { zone: "life" }
    s.players.p1.hand = [XX02]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "デスピアズへ煌臨")
    assert(host.cardId === XX02, "重なった")
    assert(noFuuin(s, "p2"), "相手に《封印》禁止の記録が付いた")
    assert(!noFuuin(s, "p1"), "自分には付かない")
    assert((s.players.p2.soulCore?.zone as string | undefined) === "life" && s.players.p2.life === 5, "相手のライフの[ソウルコア]はそのまま（Q6462）")
    assert(opp.cores === 0 || !s.players.p2.field.spirits.includes(opp), "相手のコア3個がボイドへ")

    // 相手の《封印》は聞かれずに置けない
    s.players.p2.soulCore = { zone: "reserve" }
    const oppSource = put(s, "p2", HOST, 3)
    resolveAction(s, "p2", oppSource, { type: "moveSoulCore", from: "reserve", to: "life", optional: true } as never)
    assert(s.pendingChoice === null, "禁止中は置くかどうか聞かれない")
    assert((s.players.p2.soulCore?.zone as string | undefined) === "reserve", "ライフに置けなかった")
    assert(s.log.some((l) => l.includes("《封印》できない")), "理由がログに出た")

    // 自分は《封印》できる
    s.players.p1.soulCore = { zone: "reserve" }
    const ownSource = put(s, "p1", HOST, 3)
    resolveAction(s, "p1", ownSource, { type: "moveSoulCore", from: "reserve", to: "life", optional: false } as never)
    assert((s.players.p1.soulCore?.zone as string | undefined) === "life", "自分はライフに置ける")

    // 次のターン以降も続く（ゲーム中）
    let guard = 0
    while (s.battle && guard++ < 10) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
    if (s.battle) takeLifeAndResolve(s, "p2")
    endTurn(s)
    assert(noFuuin(s, "p2"), "相手のターンでも禁止が続く")
    endTurn(s)
    assert(noFuuin(s, "p2"), "次の自分のターンでも禁止が続く")
}

console.log("=== 4. 《封印》禁止中は【煌封印】のライフ選択も出ない ===")
{
    const s = game("xx02-ban-koufuuin", true)
    const host = put(s, "p1", DESPIAZ, 5)
    openFlash(s, "p1", put(s, "p1", RED, 1))
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    s.players.p1.reserve = 19
    s.players.p1.hand = [XX02]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "デスピアズへ煌臨")
    assert(noFuuin(s, "p2"), "相手に禁止が付いた")
    // 相手のターン：相手が【煌封印】持ちへ煌臨してもライフは選べない
    let guard = 0
    while (s.battle && guard++ < 10) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) !== null) break
    }
    if (s.battle) takeLifeAndResolve(s, "p2")
    endTurn(s)
    const cp01 = put(s, "p2", CP01, 4)
    let phaseGuard = 0
    while (s.phase !== "attack" && phaseGuard++ < 12) {
        assert(handleAction(s, s.turnPlayer, { type: "nextPhase" }) === null, "フェーズを進める")
    }
    openFlash(s, "p2", put(s, "p2", RED, 1))
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.hand = [ANGEL]
    assert(handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: cp01.instanceId }) === null, "相手が煌臨")
    assert(s.pendingChoice === null, "置き先は聞かれない")
    assert((s.players.p2.soulCore?.zone as string | undefined) === "trash", "トラッシュへ払った（ライフには置いていない）")
    assert(cp01.cardId === ANGEL, "重なった")
}

console.log("=== 5. フラッシュ：手札1枚破棄でコア3個を相手リザーブへ、ターン3回まで ===")
{
    const s = game("xx02-flash")
    const xx02 = put(s, "p1", XX02, 5) // Lv5
    const opp = put(s, "p2", HOST, 9)
    s.players.p1.hand = [RED, RED, RED, RED]
    assert(handleAction(s, "p1", { type: "attack", instanceId: xx02.instanceId }) === null, "XX02でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がパス")
    const reserveBefore = s.players.p2.reserve
    for (let i = 1; i <= 3; i++) {
        assert(
            handleAction(s, "p1", { type: "activateAbility", instanceId: xx02.instanceId, effectId: "BS40-XX02-e3" }) === null,
            `${i}回目が使える`,
        )
        assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がパス")
    }
    assert(s.players.p1.hand.length === 1, "手札を3枚破棄した")
    assert(opp.cores === 0 || !s.players.p2.field.spirits.includes(opp), "相手のコア9個が移った")
    assert(s.players.p2.reserve === reserveBefore + 9, "コアは相手のリザーブへ")
    assert(
        handleAction(s, "p1", { type: "activateAbility", instanceId: xx02.instanceId, effectId: "BS40-XX02-e3" }) !== null,
        "4回目は使えない",
    )
}
{
    // コア3個以上の相手がいなければ使えない（Q6464）。手札も破棄できない
    const s = game("xx02-flash-ng")
    const xx02 = put(s, "p1", XX02, 5)
    put(s, "p2", HOST, 2)
    s.players.p1.hand = [RED]
    assert(handleAction(s, "p1", { type: "attack", instanceId: xx02.instanceId }) === null, "XX02でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手がパス")
    assert(
        handleAction(s, "p1", { type: "activateAbility", instanceId: xx02.instanceId, effectId: "BS40-XX02-e3" }) !== null,
        "コア3個以上の相手がいないので使えない",
    )
    assert(s.players.p1.hand.length === 1, "手札は破棄されていない")
}

console.log("=== 6. 召喚条件：自分のアルティメット1体以上 ===")
{
    const s = game("xx02-summon-ng")
    s.phase = "main"
    s.players.p1.hand = [XX02]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "アルティメットがいなければ召喚できない")
    put(s, "p1", ULT, 1)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "アルティメットがいれば召喚できる")
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === XX02), "場に出た")
}

console.log("すべてのチェックに合格しました 🎉（part1883）")
