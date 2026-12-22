// smoke パート1366（BS31 u04：F1 の続き・F2 mustBlockGrant の対象軸。issue #1147）
// SD29-004-1 はソウルコアが置かれている間だけ、発生源自身のアタックに真・激突が付く。
// SD29-011-2 は系統「武竜」かつ赤の自分のスピリットのアタックにだけ真・激突を与える。
// 武竜は全て赤のため、赤でない武竜は麒麟星獣リーン（合体時、自分のスピリットすべての系統を得る）で作る
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const JINRAI = "SD29-004" // ジンライドラゴン（赤・武竜）
const MUSHA = "SD29-007" // ムシャドラコ（赤・武竜）
const CASTLE = "SD29-011" // 激龍城（赤・ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・地竜・バニラ）
const LEAN = "BS13-X05" // 麒麟星獣リーン（黄・合体時Lv3で自分のスピリットすべての系統を得る）
const BRAVE = "BS10-064" // 骸戦車ゲパルバート（紫・ブレイヴ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(JINRAI).name === "ジンライドラゴン" && getCard(JINRAI).family.includes("武竜"), "JINRAIはジンライドラゴン")
    assert(getCard(MUSHA).name === "ムシャドラコ" && getCard(CASTLE).name === "激龍城" && getCard(CASTLE).type === "nexus", "MUSHA/CASTLE")
    assert(getCard(VANILLA).colors.includes("red") && !getCard(VANILLA).family.includes("武竜"), "VANILLAは赤で武竜でない")
    assert(getCard(LEAN).name === "麒麟星獣リーン" && !getCard(LEAN).colors.includes("red"), "LEANは赤でない")
    assert(getCard(BRAVE).type === "brave" && !getCard(BRAVE).colors.includes("red"), "BRAVEは赤でないブレイヴ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

// cores は通常コア数。soul=true ならソウルコアも載せる（合計 cores+1）
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    return inst
}

function attackAndCloseFlash(s: GameState, attackerId: string): void {
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

console.log("=== 1. SD29-004 にソウルコアがあれば真・激突（ライフで受けられない） ===")
{
    const s = game("jinrai-soul-duty")
    const atk = put(s, "p1", JINRAI, 1, true)
    put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "ブロック義務があるのでライフで受けられない")
}

console.log("=== 2. SD29-004 にソウルコアがなければ義務なし ===")
{
    const s = game("jinrai-no-soul")
    const atk = put(s, "p1", JINRAI, 1)
    put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ソウルコアがなければライフで受けられる")
}

console.log("=== 3. SD29-004 にソウルコアがあっても、別のスピリットのアタックには付かない（selfOnly） ===")
{
    const s = game("jinrai-self-only")
    put(s, "p1", JINRAI, 1, true)
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "発生源以外のアタックでは義務が掛からない")
}

console.log("=== 4. SD29-011 Lv2：赤の武竜のアタックで義務あり ===")
{
    const s = game("castle-red-buryu")
    put(s, "p1", CASTLE, 2)
    const atk = put(s, "p1", MUSHA, 1)
    put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(handleAction(s, "p2", { type: "takeLife" }) !== null, "赤の武竜のアタックはブロック義務がある")
}

console.log("=== 5. SD29-011 Lv2：赤でない武竜のアタックでは義務なし（colorFilter） ===")
{
    const s = game("castle-nonred-buryu")
    put(s, "p1", CASTLE, 2)
    put(s, "p1", MUSHA, 1) // 系統「武竜」の供給元
    const host = put(s, "p1", LEAN, 4) // Lv3。合体時、自分のスピリットすべての系統を得る
    const brave = createInstance(BRAVE, s.turn, 0)
    brave.braveCombined = true
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, host.instanceId)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "赤でない武竜のアタックでは義務が掛からない")
}

console.log("=== 6. SD29-011 Lv2：武竜でない赤のアタックでは義務なし（familyFilter） ===")
{
    const s = game("castle-red-nonburyu")
    put(s, "p1", CASTLE, 2)
    const atk = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "武竜でない赤のアタックでは義務が掛からない")
}

console.log("=== 7. SD29-009-1：ソウルコアがあればネクサスとスピリットを同時に破壊する ===")
{
    const s = game("tobimaru-soul")
    const atk = put(s, "p1", "SD29-009", 2, true) // Lv2
    const nexus = put(s, "p2", CASTLE, 0)
    const victim = put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === nexus.instanceId), "相手のネクサスが破壊される")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "BP8000以下の相手のスピリットも同時に破壊される")
}
{
    const s = game("tobimaru-no-soul")
    const atk = put(s, "p1", "SD29-009", 2) // Lv2
    const nexus = put(s, "p2", CASTLE, 0)
    const victim = put(s, "p2", VANILLA, 1)
    attackAndCloseFlash(s, atk.instanceId)
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === nexus.instanceId), "相手のネクサスは破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === victim.instanceId), "ソウルコアがなければスピリットは破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part1366）")
