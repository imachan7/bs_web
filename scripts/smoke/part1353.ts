// smoke パート1353（#1035：コアが Lv1 に必要な数を下回った個体は、Lvコスト加算も固定も無くても理由を問わず消滅する）
// sweepLevelCostDepletion は handleAction の事後フックで走るので、コアを取り除かれた後の盤面から
// 次の操作を通して確かめる（取り除き自体の地点で消滅させる経路とは別に、掃除が拾うことを見る）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore, soulCoreOnInstance } from "../../server/src/logic/soulCore"

const TARGET = "BS02-003" // ディノハウンド（Lv1に必要なコア2個）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1に必要なコア1個）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "ディノハウンド" && getCard(TARGET).type === "spirit", "TARGETはディノハウンド")
    assert(Math.min(...getCard(TARGET).levels.map((lv) => lv.cores)) === 2, "TARGETのLv1に必要なコアは2個")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
    assert(Math.min(...getCard(VANILLA).levels.map((lv) => lv.cores)) === 1, "VANILLAのLv1に必要なコアは1個")
}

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

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 加算も固定も無いスピリットが、必要な数を下回ったら消滅する ===")
{
    const s = game("deplete-plain")
    const inst = put(s, "p2", TARGET, 2)
    // 効果でコアを1個取り除かれた後の状態（残り1個 < Lv1に必要な2個）
    inst.cores = 1
    assert(inst.levelCostBonusContinuous === undefined, "Lvコスト加算は付いていない")
    assert(inst.levelCostLv1LockContinuous === undefined, "Lv1コスト固定も付いていない")
    assert(act(s, "p1", { type: "nextPhase" }) === null, "次の操作を通す")
    assert(
        !s.players.p2.field.spirits.some((sp) => sp.instanceId === inst.instanceId),
        "必要な数を下回ったスピリットは消滅して場から抜けた",
    )
    assert(s.players.p2.trashCards.includes(TARGET), "トラッシュへ送られた")
}

console.log("=== 2. ちょうど必要な数だけあれば残る ===")
{
    const s = game("deplete-exact")
    const inst = put(s, "p2", TARGET, 2)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "次の操作を通す")
    assert(
        s.players.p2.field.spirits.some((sp) => sp.instanceId === inst.instanceId),
        "ちょうど足りているスピリットは残る",
    )
}

console.log("=== 3. ソウルコアあり：ソウルコア1個だけでもLv1を満たして残る ===")
{
    const s = game("deplete-soul")
    enableSoulCore(s)
    const inst = put(s, "p1", VANILLA, 1)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: inst.instanceId })
    // 通常コアは取り除かれ、ソウルコア1個だけが載っている状態（数値にソウルコアを含む）
    inst.cores = 1
    assert(act(s, "p1", { type: "nextPhase" }) === null, "次の操作を通す")
    assert(
        s.players.p1.field.spirits.some((sp) => sp.instanceId === inst.instanceId),
        "ソウルコア1個でLv1を満たすため消滅しない",
    )
    assert(soulCoreOnInstance(s.players.p1, inst.instanceId), "ソウルコアは載ったまま")
}

console.log("すべてのチェックに合格しました 🎉（part1353）")
