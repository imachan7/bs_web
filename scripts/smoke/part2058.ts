// smoke パート2058（BSC33-042 ［冬の装い］トリックスター C-16／BSC32-027 ライラ・エイプリル C-8）
// C-16: バースト自身も候補に入る手札との同時無償召喚、召喚体数ぶんプロデューサー創界神のコアを自身へ
import { act, assert, createGame, createInstance, getCard, placeBurst, refreshLevelAsOverrides, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { isBurstSetImmune } from "../../shared/rules/level"

const TRICK = "BSC33-042"
const WINTER1 = "BSC33-001" // ［冬の装い］エマ・ジーン
const WINTER2 = "BSC33-022" // ［冬の装い］ドーラ・クルセイル
const PRODUCER = "BSC33-CP01" // プロデューサーアレックス（創界神ネクサス）
const PRODUCER2 = "BSC33-CP02" // プロデューサーリリ（創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TRICK).name === "［冬の装い］トリックスター" && getCard(TRICK).type === "spirit", "TRICKはトリックスター")
    assert(getCard(WINTER1).name.includes("冬の装い") && getCard(WINTER1).type === "spirit", "WINTER1は冬の装いスピリット")
    assert(getCard(WINTER2).name.includes("冬の装い") && getCard(WINTER2).type === "spirit", "WINTER2は冬の装いスピリット")
    assert(getCard(PRODUCER).name.includes("プロデューサー") && getCard(PRODUCER).nexusKind === "grandwalker", "PRODUCERはプロデューサー創界神")
    assert(getCard(PRODUCER2).name.includes("プロデューサー") && getCard(PRODUCER2).nexusKind === "grandwalker", "PRODUCER2はプロデューサー創界神")
    assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLAはロクケラトプス")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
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

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function fieldCard(s: GameState, pid: PlayerId, cardId: string) {
    return s.players[pid].field.spirits.find((x) => x.cardId === cardId)
}

// 選択待ちを進める。choose は候補ラベル一覧から選ぶラベル（null＝スキップ）を返す。
// 置くコア・対象などの待ちは先頭の選択肢で進める
function drive(s: GameState, choose: (options: string[]) => string | null, max = 40): string[][] {
    const seen: string[][] = []
    for (let i = 0; i < max && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const options = pc.options ?? []
        if (options.length > 0) seen.push([...options])
        const isCandidateList = options.some((o) => o.includes("（手札）") || o.includes("（バースト）"))
        const wanted = options.length === 0 ? undefined
            : isCandidateList || options.some((o) => o.includes("発動")) ? choose(options)
            : pc.prompt.includes("置くコア") ? [...options].sort((a, b) => (Number(/\d+/.exec(a)?.[0] ?? 999) - Number(/\d+/.exec(b)?.[0] ?? 999)))[0]
            : pc.optional ? null
            : [...options].sort((a, b) => (Number(/\d+/.exec(a)?.[0] ?? 999) - Number(/\d+/.exec(b)?.[0] ?? 999)))[0]
        if (wanted === null) {
            act(s, pc.pid, { type: "resolveChoice" })
        } else if (wanted !== undefined) {
            act(s, pc.pid, { type: "resolveChoice", option: wanted })
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "card" && (pc.cardIndices?.length ?? 0) > 0) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
    return seen
}

const pickByName = (names: string[]) => {
    const queue = [...names]
    return (options: string[]): string | null => {
        const next = queue[0]
        if (next === undefined) return null
        const hit = options.find((o) => o.includes(next))
        if (hit === undefined) return options[0] ?? null
        queue.shift()
        return hit
    }
}

console.log("=== 0. セット中は相手の効果を受けない（自分の効果は受ける） ===")
{
    const s = game("c16-immune")
    placeBurst(s, "p1", TRICK)
    assert(isBurstSetImmune(s, "p1", TRICK, "p2") === true, "相手の効果を受けない")
    assert(isBurstSetImmune(s, "p1", TRICK, "p1") === false, "自分の効果は受ける")
}

console.log("=== 1. 自身＋手札2体を同時召喚し、3体ぶんプロデューサーのコアが自身へ ===")
{
    const s = game("c16-all")
    const gw = putGrandwalker(s, "p1", PRODUCER, 5)
    s.players.p1.hand = [WINTER1, WINTER2, VANILLA]
    placeBurst(s, "p1", TRICK)
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    const seen = drive(s, pickByName(["トリックスター", "エマ・ジーン", "ドーラ・クルセイル"]))
    const trick = fieldCard(s, "p1", TRICK)
    assert(seen.some((o) => o.some((x) => x.includes("トリックスター") && x.includes("バースト"))), "候補一覧にバーストのトリックスター自身が出る")
    assert(seen.some((o) => o.some((x) => x.includes("エマ・ジーン") && x.includes("手札"))), "候補一覧に手札の冬の装いが出る")
    assert(trick !== undefined && fieldCard(s, "p1", WINTER1) !== undefined && fieldCard(s, "p1", WINTER2) !== undefined, "自身＋手札2体が召喚された")
    assert(s.players.p1.hand.includes(VANILLA) && fieldCard(s, "p1", VANILLA) === undefined, "冬の装いでない手札は召喚されない")
    assert(gw.cores === 3, `プロデューサーは3個減って《神託》で1個増える（残り${gw.cores}）`)
    assert(trick!.cores === 4, `自身は維持1＋3個で4コア（実際${trick?.cores}）`)
    assert(s.players.p1.burst === null && !s.players.p1.trashCards.includes(TRICK), "召喚したバーストはトラッシュへ行かない")
}

console.log("=== 2. 自身を召喚しないと、コアは1個も置かれない ===")
{
    const s = game("c16-no-self")
    const gw = putGrandwalker(s, "p1", PRODUCER, 5)
    s.players.p1.hand = [WINTER1]
    placeBurst(s, "p1", TRICK)
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    drive(s, pickByName(["エマ・ジーン"]))
    assert(fieldCard(s, "p1", WINTER1) !== undefined, "手札の冬の装いだけ召喚された")
    assert(fieldCard(s, "p1", TRICK) === undefined, "自身は召喚されていない")
    assert(gw.cores === 5, `プロデューサーのコアは減らない（残り${gw.cores}）`)
    assert(s.players.p1.trashCards.includes(TRICK), "召喚しなかったバーストはトラッシュへ")
}

console.log("=== 3. 誰も召喚しない選択もできる ===")
{
    const s = game("c16-none")
    const gw = putGrandwalker(s, "p1", PRODUCER, 5)
    s.players.p1.hand = [WINTER1]
    placeBurst(s, "p1", TRICK)
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    drive(s, () => null)
    assert(fieldCard(s, "p1", TRICK) === undefined && fieldCard(s, "p1", WINTER1) === undefined, "誰も召喚されない")
    assert(gw.cores === 5, "コアは動かない")
    assert(s.players.p1.hand.includes(WINTER1), "手札は残る")
}

console.log("=== 4. プロデューサーが複数あるとき、合計で召喚体数ぶん置く ===")
{
    const s = game("c16-two-gw")
    const gw1 = putGrandwalker(s, "p1", PRODUCER, 1)
    const gw2 = putGrandwalker(s, "p1", PRODUCER2, 4)
    s.players.p1.hand = [WINTER1]
    placeBurst(s, "p1", TRICK)
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    drive(s, pickByName(["トリックスター", "エマ・ジーン"]))
    const trick = fieldCard(s, "p1", TRICK)
    assert(trick !== undefined && fieldCard(s, "p1", WINTER1) !== undefined, "自身＋手札が召喚される")
    assert(gw1.cores + gw2.cores === 5, `2つのプロデューサーから合計2個減り、《神託》で各1個増える（残り合計${gw1.cores + gw2.cores}）`)
    assert(trick!.cores === 3, `自身は維持1＋2個で3コア（実際${trick?.cores}）`)
}

console.log("=== 5. プロデューサーのコアが足りなければ、ある分だけ置く ===")
{
    const s = game("c16-short")
    const gw = putGrandwalker(s, "p1", PRODUCER, 1)
    s.players.p1.hand = [WINTER1, WINTER2]
    placeBurst(s, "p1", TRICK)
    resolveAction(s, "p1", null, { type: "activateBurstIgnoringCondition", from: "set" })
    drive(s, pickByName(["トリックスター", "エマ・ジーン", "ドーラ・クルセイル"]))
    const trick = fieldCard(s, "p1", TRICK)
    assert(trick !== undefined, "自身が召喚された")
    assert(gw.cores === 0 && trick!.cores === 3, `召喚による《神託》の1個が先に置かれ（「この効果発揮後」）、ある2個だけ置く（GW残り${gw.cores}・自身${trick?.cores}）`)
}

console.log("=== 6. 自分のライフ減少後で実際に発動できる ===")
{
    const s = game("c16-life")
    s.turnPlayer = "p2"
    const gw = putGrandwalker(s, "p1", PRODUCER, 3)
    s.players.p1.hand = [WINTER1]
    placeBurst(s, "p1", TRICK)
    const attacker = createInstance(VANILLA, s.turn, 1)
    s.players.p2.field.spirits.push(attacker)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    const lifeBefore = s.players.p1.life
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック")
    takeLifeAndResolve(s, "p1")
    // バースト発動の確認が出たら発動する
    const pick = pickByName(["トリックスター", "エマ・ジーン"])
    drive(s, (options) => options.find((o) => o.includes("発動する")) ?? pick(options))
    assert(s.players.p1.life === lifeBefore - 1, "ライフが1減った")
    assert(fieldCard(s, "p1", TRICK) !== undefined && fieldCard(s, "p1", WINTER1) !== undefined, "ライフ減少後に自身＋手札が召喚された")
    assert(gw.cores === 2, `2体ぶん減って《神託》で1個増える（残り${gw.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2058）")
