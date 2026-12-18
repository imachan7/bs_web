// smoke パート1563（#1543：轟魔神 BS39-058 の最高Lv扱いは、2体合体のときアタックしたスピリットだけに掛かる）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const GOMAJIN = "BS39-058" // 轟魔神（青・異魔神ブレイヴ・左右合体条件コスト4以上）
const HOST = "BS02-046" // ウィンガル（コスト6・Lv1維持1／Lv3まで・バニラ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GOMAJIN).name === "轟魔神" && getCard(GOMAJIN).type === "brave" && getCard(GOMAJIN).braveSlots !== undefined, "GOMAJINは異魔神ブレイヴ")
    assert(getCard(HOST).name === "ウィンガル" && getCard(HOST).cost === 6 && getCard(HOST).levels.length === 3, "HOSTはコスト6・Lv3までのスピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 2体合体で片方がアタック：最高Lvはアタックした側だけ ===")
{
    const s = game("gomajin-attack-left")
    const hostLeft = put(s, "p1", HOST, 1) // コア1＝素のLv1
    const hostRight = put(s, "p1", HOST, 1)
    const brave = put(s, "p1", GOMAJIN, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostLeft.instanceId }) === null, "左合体")
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: hostRight.instanceId }) === null, "右合体")
    refreshLevelAsOverrides(s)
    assert(currentLevel(hostLeft).level === 1 && currentLevel(hostRight).level === 1, "アタック前は両方とも素のLv1")

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: hostLeft.instanceId }) === null, "左ホストのアタック")
    assert(currentLevel(hostLeft).level === 3, `アタックした左ホストは最高Lv3（実際=Lv${currentLevel(hostLeft).level}）`)
    assert(currentLevel(hostRight).level === 1, `アタックしていない右ホストはLv1のまま（実際=Lv${currentLevel(hostRight).level}）`)

    // バトルを終わらせて右ホストでアタック：今度は右だけ最高Lv
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: hostRight.instanceId }) === null, "右ホストのアタック")
    assert(currentLevel(hostRight).level === 3, `アタックした右ホストは最高Lv3（実際=Lv${currentLevel(hostRight).level}）`)
    assert(currentLevel(hostLeft).level === 1, `アタックしていない左ホストはLv1に戻る（実際=Lv${currentLevel(hostLeft).level}）`)
}

console.log("=== 2. 1体合体でアタック：従来どおり最高Lv ===")
{
    const s = game("gomajin-single")
    const host = put(s, "p1", HOST, 1)
    const brave = put(s, "p1", GOMAJIN, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "1体合体")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "ホストのアタック")
    assert(currentLevel(host).level === 3, `1体合体でもアタックしたホストは最高Lv3（実際=Lv${currentLevel(host).level}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1563）")
