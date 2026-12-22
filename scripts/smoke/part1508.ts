// smoke パート1508（BSC20_24 F28：自分の効果で自分のコアをリザーブ／トラッシュへ置くときも
// [ソウルコア]を含めるかを持ち主に聞く。SOULCORE.md §5・2026-12-16 方針）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    fireStepTriggers,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import { moveSoulCore, soulCoreInReserve, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"
import type { GameState, PlayerId } from "./helpers"

const METAL = "BSC22-087" // メタルディー・バグ（白・スピリット・コスト4・召喚時：お互いのスピリットのコア1個ずつをトラッシュへ）
const MELAT = "BS01-006" // メラット（赤・スピリット・コスト2・自スタートステップ：このスピリット上のコア1個をリザーブへ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(METAL).name === "メタルディー・バグ" && getCard(METAL).type === "spirit", "METALはメタルディー・バグ")
    assert(getCard(MELAT).name === "メラット" && getCard(MELAT).type === "spirit", "MELATはメラット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    enableSoulCore(s)
    return s
}

// pid の場に通常コア normalCores 個＋[ソウルコア]1個のスピリットを置く
function putWithSoul(s: GameState, pid: PlayerId, cardId: string, normalCores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, normalCores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    return inst
}

function answer(s: GameState, pid: PlayerId, includes: string): string | null {
    const pending = s.pendingChoice
    if (!pending) return "選択待ちがありません"
    const option = (pending.options ?? []).find((o) => o.includes(includes))
    if (option === undefined) return `候補が見つかりません（${includes}）`
    return handleAction(s, pid, { type: "resolveChoice", option })
}

console.log("=== 1. 動く：対話あり・自分の効果（BSC22-087 召喚時）で含めるとソウルコアがトラッシュへ ===")
{
    const s = game("case1-own-include", true)
    const carrier = putWithSoul(s, "p1", VANILLA, 2)
    s.players.p1.hand = [METAL]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "BSC22-087 を召喚できる")
    assert(
        s.pendingChoice !== null &&
            s.pendingChoice.pid === "p1" &&
            (s.pendingChoice.options ?? []).some((o) => o.includes("[ソウルコア]を含める")),
        "自分(p1)に[ソウルコア]を含めるかの選択待ちが立つ",
    )
    assert(answer(s, "p1", "[ソウルコア]を含める") === null, "「[ソウルコア]を含める」で応答できる")
    assert(s.pendingChoice === null, "選択待ちが解消される")
    assert(carrier.cores === 2, `通常コア2個が残る（実際は${String(carrier.cores)}）`)
    assert(soulCoreInTrash(s.players.p1), "ソウルコアが自分のトラッシュへ置かれる")
}

console.log("=== 2. 動く：対話あり・自分の効果（BSC22-087 召喚時）で残すと通常コアがトラッシュへ ===")
{
    const s = game("case2-own-keep", true)
    const carrier = putWithSoul(s, "p1", VANILLA, 2)
    s.players.p1.hand = [METAL]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "BSC22-087 を召喚できる")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "自分(p1)に選択待ちが立つ")
    assert(answer(s, "p1", "[ソウルコア]は残す") === null, "「[ソウルコア]は残す」で応答できる")
    assert(s.pendingChoice === null, "選択待ちが解消される")
    assert(carrier.cores === 2, `通常コア1個が取り除かれ計2個になる（実際は${String(carrier.cores)}）`)
    assert(soulCoreOnInstance(s.players.p1, carrier.instanceId), "ソウルコアは対象に載ったまま")
}

console.log("=== 3. 動く：「このスピリットのコア」対象（resolveSelfTarget・BS01-006 メラット）でも聞く ===")
{
    const s1 = game("case3-self-include", true)
    const me1 = putWithSoul(s1, "p1", MELAT, 2)
    fireStepTriggers(s1, "start")
    assert(
        s1.pendingChoice !== null &&
            s1.pendingChoice.pid === "p1" &&
            (s1.pendingChoice.options ?? []).some((o) => o.includes("[ソウルコア]を含める")),
        "resolveSelfTarget で自分(p1)に[ソウルコア]を含めるかの選択待ちが立つ",
    )
    assert(answer(s1, "p1", "[ソウルコア]を含める") === null, "「[ソウルコア]を含める」で応答できる")
    assert(me1.cores === 2 && soulCoreInReserve(s1.players.p1), "ソウルコアがリザーブへ置かれ通常コア2個が残る")

    const s2 = game("case3-self-keep", true)
    const me2 = putWithSoul(s2, "p1", MELAT, 2)
    fireStepTriggers(s2, "start")
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "選択待ちが立つ")
    assert(answer(s2, "p1", "[ソウルコア]は残す") === null, "「[ソウルコア]は残す」で応答できる")
    assert(me2.cores === 2 && soulCoreOnInstance(s2.players.p1, me2.instanceId), "通常コアがリザーブへ置かれソウルコアは残る")
}

console.log("=== 4. 動かない：通常コアが無くソウルコアだけのときは聞かずに含める ===")
{
    const s = game("case4-soul-only", true)
    const me = putWithSoul(s, "p1", MELAT, 0)
    fireStepTriggers(s, "start")
    assert(s.pendingChoice === null, "通常コア0個なら聞かずに解決する")
    assert(soulCoreInReserve(s.players.p1), "ソウルコアがリザーブへ置かれる")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "0個になって消滅する")
}

console.log("=== 5. 動かない：行き先がボイドのときは聞かない ===")
{
    const s = game("case5-to-void", true)
    const carrier = putWithSoul(s, "p1", VANILLA, 2)
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], side: "own", target: "one", count: 1, to: "void" })
    assert(s.pendingChoice === null, "ボイド行きは選択待ちを立てない")
    assert(carrier.cores === 2, "通常コア1個がボイドへ置かれ残り2個")
    assert(soulCoreOnInstance(s.players.p1, carrier.instanceId), "ソウルコアは対象に載ったまま")
}

console.log("=== 6. 動かない：非対話では聞かずに通常コアから ===")
{
    const s = game("case6-noninteractive", false)
    const carrier = putWithSoul(s, "p1", VANILLA, 2)
    s.players.p1.hand = [METAL]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "BSC22-087 を召喚できる")
    assert(s.pendingChoice === null, "非対話では選択待ちが立たない")
    assert(carrier.cores === 2, "通常コア1個がトラッシュへ置かれ残り2個")
    assert(soulCoreOnInstance(s.players.p1, carrier.instanceId), "ソウルコアは対象に載ったまま")
}

console.log("=== 7. 相手の効果のときの既存の挙動が変わらない ===")
{
    const s = game("case7-opponent-unchanged", true)
    const oppCarrier = putWithSoul(s, "p2", VANILLA, 2)
    s.players.p1.hand = [METAL]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "BSC22-087 を召喚できる")
    assert(
        s.pendingChoice !== null &&
            s.pendingChoice.pid === "p2" &&
            (s.pendingChoice.options ?? []).some((o) => o.includes("[ソウルコア]を含める")),
        "相手のスピリットには持ち主(p2)に選択待ちが立つ",
    )
    assert(answer(s, "p2", "[ソウルコア]を含める") === null, "相手(p2)が「[ソウルコア]を含める」で応答できる")
    assert(s.pendingChoice === null, "選択待ちが解消される")
    assert(oppCarrier.cores === 2, "相手の通常コア2個が残る")
    assert(soulCoreInTrash(s.players.p2), "相手のソウルコアが相手のトラッシュへ置かれる")
}

console.log("すべてのチェックに合格しました 🎉（part1508）")
