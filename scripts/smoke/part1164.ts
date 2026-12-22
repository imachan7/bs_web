// smoke パート1164（BS24 白 W2：038・068・069・070・082・091・092。
// 新部品 vanishSaveByPay（038-2）と、処理順が結果を変える 038-1（カウント→戻し→戻した数）・091-2（アルティメットのライフ減少）を確かめる）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    resolveAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardInstance } from "../../server/src/type"

const KING = "BS24-038" // 空の要塞皇キングフォートレス（白・コスト7・武装）
const GUNNER = "BS24-030" // オートマチックガンナー（白・コスト1・武装）
const EMBLA = "BS24-068" // アルティメット・エムブラ（白・アルティメット・コスト4・武装）
const NEXUS091 = "BS24-091" // 千年雪の要塞都市（白・ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KING).name === "空の要塞皇キングフォートレス" && getCard(KING).cost === 7, "KINGは白コスト7")
    assert(getCard(GUNNER).name === "オートマチックガンナー" && getCard(GUNNER).family.includes("武装"), "GUNNERは武装")
    assert(getCard(EMBLA).name === "アルティメット・エムブラ" && getCard(EMBLA).type === "ultimate", "EMBLAはアルティメット")
    assert(getCard(NEXUS091).name === "千年雪の要塞都市" && getCard(NEXUS091).type === "nexus", "NEXUS091はネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 038-1 武装の数だけ戻し、戻した数だけコアが増える ===")
{
    const s = game("case1")
    put(s, "p1", GUNNER, 1)
    putUltimate(s, "p1", EMBLA, 1)
    s.players.p1.hand = [KING]
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "キングフォートレスを召喚できる")
    // 武装はキングフォートレス自身＋ガンナー＋エムブラの3体。相手は2体しかいないので2体戻り、コアも2個
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリット2体が場を離れる")
    assert(s.players.p2.hand.length === 2 && s.players.p2.hand.every((c) => c === VANILLA), "戻った2体が相手の手札にいる")
    assert(s.players.p1.reserve === 5, `戻した2体ぶんコアが増える（支払い6・置くコア1・ボイドから2。実際は${s.players.p1.reserve}）`)
    const king = s.players.p1.field.spirits.find((x) => x.cardId === KING)
    assert(king !== undefined && king.cores === 1, "キングフォートレスはLv1で場にいる")
}

console.log("=== 2. 038-1 相手がカウントより少なければ、戻した分だけコアが増える ===")
{
    const s = game("case2")
    put(s, "p1", GUNNER, 1)
    putUltimate(s, "p1", EMBLA, 1)
    s.players.p1.hand = [KING]
    put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚できる")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.length === 1, "1体だけ戻る")
    assert(s.players.p1.reserve === 4, `戻した1体ぶんだけコアが増える（実際は${s.players.p1.reserve}）`)
}

console.log("=== 3. 038-2 相手スピリットの効果で消滅するとき、リザーブのコアを置いて回復状態で残る ===")
{
    const s = game("case3")
    put(s, "p1", KING, 1)
    const gunner = put(s, "p1", GUNNER, 1)
    gunner.isRested = true
    s.players.p1.reserve = 3
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "removeCores", side: "opponent", from: ["spirit"], target: "one", count: 1 }, gunner.instanceId)
    assert(s.players.p1.field.spirits.includes(gunner), "ガンナーは消滅せず場に残る")
    assert(gunner.cores === 1, "置いたコアで維持コアを満たす")
    assert(!gunner.isRested, "回復状態で残る")
    assert(s.players.p1.reserve === 3, `リザーブは取り除かれず（3+1-1。実際は${s.players.p1.reserve}）`)
}

console.log("=== 4. 038-2 相手アルティメットの効果での消滅は救えない ===")
{
    const s = game("case4")
    put(s, "p1", KING, 1)
    const gunner = put(s, "p1", GUNNER, 1)
    s.players.p1.reserve = 3
    const foe = putUltimate(s, "p2", EMBLA, 1)
    resolveAction(s, "p2", foe, { type: "removeCores", side: "opponent", from: ["spirit"], target: "one", count: 1 }, gunner.instanceId)
    assert(!s.players.p1.field.spirits.includes(gunner), "アルティメットの効果では消滅する")
    assert(s.players.p1.reserve === 4, `取り除かれたコアはリザーブへ（実際は${s.players.p1.reserve}）`)
}

console.log("=== 5. 038-2 対話：置くコアの数を聞かれ、0なら消滅する ===")
{
    const s = game("case5", true)
    put(s, "p1", KING, 1)
    const gunner = put(s, "p1", GUNNER, 1)
    gunner.isRested = true
    s.players.p1.reserve = 3
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "removeCores", side: "opponent", from: ["spirit"], target: "one", count: 1 }, gunner.instanceId)
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option" && (pc.options ?? []).join(",") === "0,1,2,3", `0〜リザーブの数を聞く（実際は${JSON.stringify(pc?.options)}）`)
    assert(act(s, "p1", { type: "resolveChoice", option: "1" }) === null, "1個置くと答える")
    assert(s.players.p1.field.spirits.includes(gunner) && gunner.cores === 1 && !gunner.isRested, "1個置いて回復状態で残る")
    assert(s.players.p1.reserve === 3, `リザーブは3（実際は${s.players.p1.reserve}）`)
}
{
    const s = game("case5b", true)
    put(s, "p1", KING, 1)
    const gunner = put(s, "p1", GUNNER, 1)
    s.players.p1.reserve = 3
    const foe = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", foe, { type: "removeCores", side: "opponent", from: ["spirit"], target: "one", count: 1 }, gunner.instanceId)
    assert(s.pendingChoice !== null, "置く数を聞かれる")
    assert(act(s, "p1", { type: "resolveChoice", option: "0" }) === null, "0個（消滅）と答える")
    assert(!s.players.p1.field.spirits.includes(gunner), "置かなければ消滅する")
}

console.log("=== 6. 091-2 自分のアルティメットがライフを減らしたときコアが増える ===")
{
    const s = game("case6")
    putNexus(s, "p1", NEXUS091, 2)
    const embla = putUltimate(s, "p1", EMBLA, 1)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: embla.instanceId }) === null, "アルティメットでアタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === 4, "ライフが減る")
    assert(s.players.p1.reserve === 11, `ボイドからコア1個（実際は${s.players.p1.reserve}）`)
}

console.log("=== 7. 091-2 スピリットのアタックでは増えない ===")
{
    const s = game("case7")
    putNexus(s, "p1", NEXUS091, 2)
    const gunner = put(s, "p1", GUNNER, 1)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: gunner.instanceId }) === null, "スピリットでアタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === 4, "ライフは減る")
    assert(s.players.p1.reserve === 10, `スピリットではコアは増えない（実際は${s.players.p1.reserve}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1164）")
