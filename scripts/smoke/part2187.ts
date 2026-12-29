// smoke パート2187（#2399 リザーブが -1 になる。数値だけ引いて[ソウルコア]のポインタを残す経路と、不変条件の最後の網）
// [ソウルコア]はスピリットに置けるコアなので、【分身】と vanishSaveByPay（BS24-038）では
// 通常コアを先に使い、足りない分だけ所在ごとそのスピリットへ動かす。ボイドへは行けない
import { act, assert, assertSoulCoreConsistent, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { payCoresFromFieldOrReserveToTrash } from "../../server/src/logic/actions/cores"
import { takeNegativeCores } from "../../server/src/logic/GameState"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KING = "BS24-038" // 空の要塞皇キングフォートレス（白・コスト7・武装。vanishSaveByPay）
const GUNNER = "BS24-030" // オートマチックガンナー（白・コスト1・武装）
const GOLEM = "BS05-047" // ブロンズ・ゴレム（青・reviveLastDestroyedNexus の発生源）
const BATTLEFIELD = "BS01-098" // 燃えさかる戦場（赤・ネクサス）

assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(KING).name === "空の要塞皇キングフォートレス", "カード名の機械確認")
assert(getCard(GUNNER).family.includes("武装") && getCard(BATTLEFIELD).type === "nexus", "ガンナーは武装・燃えさかる戦場はネクサス")

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. リザーブが[ソウルコア]1個だけのとき、フィールド/リザーブから1個払うとポインタごとトラッシュへ ===")
{
    const s = game("soul-only-reserve")
    const p = s.players.p1
    p.reserve = 1
    p.trashCores = 0
    p.soulCore = { zone: "reserve" }
    const paid = payCoresFromFieldOrReserveToTrash(s, "p1", 1)
    assert(paid === 1 && p.reserve === 0 && p.trashCores === 1, "1個払えてリザーブ0・トラッシュ1")
    assert((p.soulCore?.zone as string) === "trash", "[ソウルコア]のポインタもトラッシュ（残ると後の移動でリザーブが-1になる）")
    assert(assertSoulCoreConsistent(s) === null, "数と所在が合っている")
    moveSoulCore(p, { zone: "reserve" })
    assert(p.reserve === 1 && p.trashCores === 0, "戻しても数値が合う")
}

console.log("=== 2. 通常コアがあるときは通常コアを先に払い、[ソウルコア]は残る ===")
{
    const s = game("normal-first")
    const p = s.players.p1
    p.reserve = 2
    p.trashCores = 0
    p.soulCore = { zone: "reserve" }
    const paid = payCoresFromFieldOrReserveToTrash(s, "p1", 1)
    assert(paid === 1 && p.reserve === 1 && p.trashCores === 1, "通常コア1個を払う")
    assert((p.soulCore?.zone as string) === "reserve", "[ソウルコア]はリザーブに残る")
    assert(assertSoulCoreConsistent(s) === null, "数と所在が合っている")
}

console.log("=== 3. 不変条件: リザーブが負になっても対戦者のログには出さない。smoke では直さず記録する ===")
{
    const s = game("clamp")
    s.players.p1.reserve = -1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    handleAction(s, "p1", { type: "nextPhase" })
    assert(!s.log.some((l) => l.includes("不具合の記録")), "操作名は対戦者に見せない")
    if (process.env.BS_DEBUG_CHECKS === "1") {
        assert(s.players.p1.reserve === -1, "smoke では直さない（直すと負の値が隠れる）")
        assert(takeNegativeCores().some((l) => l.includes("リザーブが-1")), "記録されてテストが落ちる形になる")
    } else {
        assert(s.players.p1.reserve === 0, "本番では0に戻る（支払いが-1から始まらない）")
        assert(takeNegativeCores().length === 0, "本番では記録しない")
    }
}

console.log("=== 4. 【分身】リザーブが[ソウルコア]1個だけでも置けて、所在が分身になる ===")
{
    const s = game("bunshin-soul-only")
    const p = s.players.p1
    p.reserve = 1
    p.soulCore = { zone: "reserve" }
    resolveAction(s, "p1", null, { type: "bunshin", max: 1 })
    const bunshin = p.field.spirits.filter((x) => x.bunshinOf !== undefined)
    assert(bunshin.length === 1 && bunshin[0]!.cores === 1, "分身が1体、コア1個で出る")
    assert(p.reserve === 0, `リザーブは0（負にならない。実際は${p.reserve}）`)
    assert((p.soulCore as { zone: string; instanceId?: string } | null)?.instanceId === bunshin[0]!.instanceId, "[ソウルコア]の所在は分身")
    assert(assertSoulCoreConsistent(s) === null, "数と所在が合っている")
}

console.log("=== 5. 【分身】通常コア1個と[ソウルコア]1個で2個置くと、所在が分身になる ===")
{
    const s = game("bunshin-normal-and-soul", true)
    const p = s.players.p1
    p.reserve = 2
    p.soulCore = { zone: "reserve" }
    resolveAction(s, "p1", null, { type: "bunshin", max: 1 })
    assert(s.pendingChoice !== null, "置く枚数を聞かれる")
    assert(act(s, "p1", { type: "resolveChoice", option: "1" }) === null, "1枚と答える")
    assert(s.pendingChoice !== null, "置くコアの数を聞かれる")
    assert(act(s, "p1", { type: "resolveChoice", option: "2" }) === null, "2個と答える")
    const bunshin = p.field.spirits.filter((x) => x.bunshinOf !== undefined)
    assert(bunshin.length === 1 && bunshin[0]!.cores === 2, "分身1体にコア2個")
    assert(p.reserve === 0, `リザーブは0（負にならない。実際は${p.reserve}）`)
    assert((p.soulCore as { zone: string; instanceId?: string } | null)?.instanceId === bunshin[0]!.instanceId, "[ソウルコア]の所在は分身（多く選んでも所在が残らない）")
    assert(assertSoulCoreConsistent(s) === null, "数と所在が合っている")
}

console.log("=== 6. BS24-038 リザーブが[ソウルコア]だけでも残れて、所在がそのスピリットになる ===")
{
    const s = game("vanish-save-soul-only")
    put(s, "p1", KING, 1)
    const gunner = put(s, "p1", GUNNER, 1)
    gunner.isRested = true
    const p = s.players.p1
    p.reserve = 1
    p.soulCore = { zone: "reserve" }
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "removeCores", side: "opponent", from: ["spirit"], target: "one", count: 1, to: "void" }, gunner.instanceId)
    assert(p.field.spirits.includes(gunner) && gunner.cores === 1 && !gunner.isRested, "[ソウルコア]を置いて回復状態で残る")
    assert(p.reserve === 0, `取り除かれたコアはボイドへ行き、[ソウルコア]を置いてリザーブ0（実際は${p.reserve}）`)
    assert((p.soulCore as { zone: string; instanceId?: string } | null)?.instanceId === gunner.instanceId, "[ソウルコア]の所在はガンナー")
    assert(assertSoulCoreConsistent(s) === null, "数と所在が合っている")
}

console.log("=== 7. ネクサスを戻す効果: 自分のコアに[ソウルコア]が含まれるとき、所在ごとトラッシュへ ===")
{
    const s = game("revive-nexus-soul")
    const golem = put(s, "p1", GOLEM, 2)
    const p = s.players.p1
    p.reserve = 0
    p.trashCores = 0
    p.soulCore = { zone: "instance", instanceId: golem.instanceId }
    golem.soulCoreOn = true
    p.trashCards.push(BATTLEFIELD)
    s.lastDestroyedNexus = { pid: "p1", cardId: BATTLEFIELD }
    resolveAction(s, "p1", golem, { type: "reviveLastDestroyedNexus", coreCost: 2 })
    assert(p.field.nexuses.some((n) => n.cardId === BATTLEFIELD), "ネクサスがフィールドに戻る")
    assert(p.trashCores === 2, `払った2個がトラッシュにいる（実際は${p.trashCores}）`)
    assert((p.soulCore?.zone as string) === "trash", "[ソウルコア]の所在もトラッシュ（場を離れた個体を指し続けない）")
    assert(assertSoulCoreConsistent(s) === null, "数と所在が合っている")
}

console.log("=== 8. voidGainedCores: リザーブが[ソウルコア]だけならボイドへ戻さない ===")
{
    const s = game("void-gained-soul")
    const p = s.players.p2
    p.reserve = 1
    p.soulCore = { zone: "reserve" }
    s.lastCoresGained = { gainerPid: "p2", places: [{ where: "reserve", n: 2 }] }
    const src = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "voidGainedCores" })
    assert(p.reserve === 1, `[ソウルコア]はボイドへ行けないのでリザーブに残る（実際は${p.reserve}）`)
    assert((p.soulCore?.zone as string) === "reserve", "[ソウルコア]の所在はリザーブのまま")
    assert(assertSoulCoreConsistent(s) === null, "数と所在が合っている")
}

console.log("すべてのチェックに合格しました 🎉（part2187）")
