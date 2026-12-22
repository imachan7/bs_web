// smoke パート1557（#1524：同時破壊グループを通らない直接破壊で『破壊時』任意確認と
// 復活確認の両方を断ると、破壊のやり直しで列が組み直され『破壊時』確認が再表示された。
// 待機の列の中で断ったらやり直さず、列の続きと確定に任せる形に直した）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    destroyTargetsBatch,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BAI = "BS21-X02" // 双頭の龍王バイ・ジャオウ（『破壊時』手札に戻す任意）
const QUEEN = "BS24-X02" // 冥府三巨頭クイン・メドゥーク（『相手のターン』持ちに付与）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BAI).name === "双頭の龍王バイ・ジャオウ" && getCard(BAI).type === "spirit", "BAIはバイ・ジャオウ")
    assert(getCard(QUEEN).name === "冥府三巨頭クイン・メドゥーク" && getCard(QUEEN).type === "spirit", "QUEENはクイン・メドゥーク")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2" // クインの付与は『相手のターン』
    s.phase = "main"
    s.interactiveTargets = interactive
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

// 立った確認を順に記録しながら答える。orderFirst＝順番選択で先に解決する側、
// acceptRevive＝復活確認に「復活させる」と答えるか。『破壊時』確認は常に断る
function answerAll(s: GameState, orderFirst: "onDestroy" | "revive", acceptRevive = false): string[] {
    const seen: string[] = []
    for (let guard = 0; s.pendingChoice && guard < 20; guard++) {
        const p = s.pendingChoice
        if (p.triggerOrder) {
            seen.push("order")
            const opts = p.options ?? []
            const idx = opts.findIndex((o) => (orderFirst === "onDestroy" ? o.includes("（破壊時）") : o.includes("フィールドに残る")))
            assert(idx >= 0, "順番選択に『破壊時』と「残る」の両方がある")
            act(s, p.pid, { type: "resolveChoice", option: opts[idx]! })
        } else if (p.reviveConfirm) {
            seen.push("revive")
            act(s, p.pid, acceptRevive ? { type: "resolveChoice", option: "復活させる" } : { type: "resolveChoice" })
        } else {
            seen.push("onDestroy")
            act(s, p.pid, { type: "resolveChoice" })
        }
    }
    assert(s.pendingChoice === null, "確認がすべて解消した")
    return seen
}

console.log("=== 1. 直接破壊：『破壊時』先行で両方断っても再表示されない ===")
{
    const s = game("direct-decline-both")
    const bai = put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const lifeBefore = s.players.p2.life
    destroySpirit(s, "p1", bai.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const seen = answerAll(s, "onDestroy")
    assert(JSON.stringify(seen) === JSON.stringify(["order", "onDestroy", "revive"]), `確認は順番→破壊時→復活の各1回だけ（実際: ${seen.join(",")}）`)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === bai.instanceId), "破壊が確定して場から離れた")
    assert(s.players.p1.trashCards.includes(BAI) && !s.players.p1.hand.includes(BAI), "手札でなくトラッシュへ行った")
    assert(s.players.p2.life === lifeBefore, "復活を断ったので相手ライフは減らない")
}

console.log("=== 2. 同時破壊グループ：従来どおり再表示されない ===")
{
    const s = game("batch-decline-both")
    const bai = put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const lifeBefore = s.players.p2.life
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: bai.instanceId }], { sourcePid: "p2", sourceType: "spirit" })
    const seen = answerAll(s, "onDestroy")
    assert(JSON.stringify(seen) === JSON.stringify(["order", "onDestroy", "revive"]), `確認は順番→破壊時→復活の各1回だけ（実際: ${seen.join(",")}）`)
    assert(s.players.p1.trashCards.includes(BAI), "破壊が確定してトラッシュへ行った")
    assert(s.players.p2.life === lifeBefore, "相手ライフは減らない")
}

console.log("=== 3. 直接破壊：復活先行で断っても『破壊時』は1回だけ ===")
{
    const s = game("direct-revive-first")
    const bai = put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    destroySpirit(s, "p1", bai.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const seen = answerAll(s, "revive")
    assert(JSON.stringify(seen) === JSON.stringify(["order", "revive", "onDestroy"]), `確認は順番→復活→破壊時の各1回だけ（実際: ${seen.join(",")}）`)
    assert(s.players.p1.trashCards.includes(BAI), "破壊が確定してトラッシュへ行った")
}

console.log("=== 4. 直接破壊：『破壊時』を断って復活を受けると場に残る ===")
{
    const s = game("direct-accept-revive")
    const bai = put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const lifeBefore = s.players.p2.life
    destroySpirit(s, "p1", bai.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const seen = answerAll(s, "onDestroy", true)
    assert(JSON.stringify(seen) === JSON.stringify(["order", "onDestroy", "revive"]), `確認は各1回だけ（実際: ${seen.join(",")}）`)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === bai.instanceId) && !bai.isRested, "回復状態で場に残った")
    assert(s.players.p2.life === lifeBefore - 1, "コストとして相手ライフが1減る")
}

console.log("=== 5. 非対話：直接破壊でも従来どおり自動解決する ===")
{
    const s = game("direct-noninteractive", false)
    const bai = put(s, "p1", BAI, 1)
    put(s, "p1", QUEEN, 1)
    const lifeBefore = s.players.p2.life
    destroySpirit(s, "p1", bai.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.pendingChoice === null, "非対話では確認で止まらない")
    // 非対話は『破壊時』手札に戻すが自動で先に解決し、復活は空振りする（従来動作）
    assert(s.players.p1.hand.includes(BAI) && !s.players.p1.trashCards.includes(BAI), "手札に戻った")
    assert(s.players.p2.life === lifeBefore, "相手ライフは減らない")
}
