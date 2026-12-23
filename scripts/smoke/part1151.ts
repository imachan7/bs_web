// smoke パート1151（BS24 青 B1：053-1 自分のアルティメットがバトルしたとき／053-2 アルティメットのLv置換／054-2・054-3 さらに＝同時破壊／055-1 アルティメット数で破壊コスト上限。docs/design/BS24_PLAN_blue.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { EffectAction } from "../../server/src/type"
import type { CardInstance } from "../../server/src/type"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const CARAVEL = "BS24-053" // キャラベル・ゴレム（青・コスト4）
const KIDD = "BS24-054" // 海賊巨人キッド（青・コスト5）
const BEAR = "BS24-055" // ベアーケンタウロス（青・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// 偽カード（実在の cardId と重ねない）
const ULT = "TEST-B24U" // 青・造兵のアルティメット（Lv3/4/5）
const REDULT = "TEST-B24R" // 赤のアルティメット（造兵でない）
const C3 = "TEST-B24C3" // コスト3のスピリット
const C6 = "TEST-B24C6" // コスト6のスピリット
const C15 = "TEST-B24C15" // コスト15のスピリット
const BASE = VANILLA
const lv = (bp: number) => [{ level: 1, cores: 1, bp }, { level: 2, cores: 2, bp }, { level: 3, cores: 4, bp }]
CARD_DB.set(ULT, { ...getCard(BASE), cardId: ULT, type: "ultimate", colors: ["blue"], cost: 4, family: ["造兵"], symbol: ["blue"], levels: [{ level: 3, cores: 1, bp: 6000 }, { level: 4, cores: 3, bp: 8000 }, { level: 5, cores: 5, bp: 10000 }] } as never)
CARD_DB.set(REDULT, { ...getCard(BASE), cardId: REDULT, type: "ultimate", colors: ["red"], cost: 4, family: ["滅龍"], symbol: ["red"], levels: [{ level: 3, cores: 1, bp: 6000 }, { level: 4, cores: 3, bp: 8000 }] } as never)
CARD_DB.set(C3, { ...getCard(BASE), cardId: C3, cost: 3 })
CARD_DB.set(C6, { ...getCard(BASE), cardId: C6, cost: 6 })
CARD_DB.set(C15, { ...getCard(BASE), cardId: C15, cost: 15 })

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CARAVEL).name === "キャラベル・ゴレム" && getCard(CARAVEL).type === "spirit", "CARAVELはキャラベル・ゴレム")
    assert(getCard(KIDD).name === "海賊巨人キッド" && getCard(KIDD).type === "spirit", "KIDDは海賊巨人キッド")
    assert(getCard(BEAR).name === "ベアーケンタウロス" && getCard(BEAR).type === "spirit", "BEARはベアーケンタウロス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT).family.includes("造兵"), "ULTは造兵のアルティメット")
    assert(getCard(REDULT).type === "ultimate" && getCard(REDULT).colors.includes("red"), "REDULTは赤のアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function putUlt(s: GameState, pid: PlayerId, cardId = ULT, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function actionOf(cardId: string, id: string): EffectAction {
    const e = (getCard(cardId).effects ?? []).find((x) => (x as { id?: string }).id === id) as unknown as { action: EffectAction }
    return e.action
}

console.log("=== 1. 053-1 自分の白/青のアルティメットがバトルしたとき、キャラベルにコア1個 ===")
{
    // 動く：自分の青のアルティメットがアタックを宣言した時点でバトル開始。ブロックされなくても置く
    const s = game("053a")
    const caravel = put(s, "p1", CARAVEL, 1)
    const ult = putUlt(s, "p1")
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(caravel.cores === 2, `青のアルティメットのアタックでキャラベルにコア1個（実際: ${caravel.cores}）`)
    takeLifeAndResolve(s, "p2")
}
{
    // 動かない：赤のアルティメットのバトルでは置かない
    const s = game("053b")
    const caravel = put(s, "p1", CARAVEL, 1)
    const ult = putUlt(s, "p1", REDULT)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(caravel.cores === 1, `赤のアルティメットでは置かない（実際: ${caravel.cores}）`)
    takeLifeAndResolve(s, "p2")
}
{
    // 動かない：自分の青スピリットのバトルでは置かない
    const s = game("053c")
    const caravel = put(s, "p1", CARAVEL, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: caravel.instanceId })
    assert(caravel.cores === 1, `青スピリットのバトルでは置かない（実際: ${caravel.cores}）`)
    takeLifeAndResolve(s, "p2")
}

console.log("=== 2. 053-2 アタックステップの間、造兵の自分のアルティメットすべてのLvを1つ上 ===")
{
    // 動く：アタックステップ中、コア1個（Lv3）の造兵アルティメットがLv4として扱われる
    const s = game("053d")
    put(s, "p1", CARAVEL, 1)
    const ult = putUlt(s, "p1")
    act(s, "p1", { type: "nextPhase" })
    assert(currentLevel(ult).level === 4, `アタックステップ中はLv4（実際: ${currentLevel(ult).level}）`)
}
{
    // 動かない：メインステップでは効かない
    const s = game("053e")
    put(s, "p1", CARAVEL, 1)
    const ult = putUlt(s, "p1")
    assert(currentLevel(ult).level === 3, `メインステップではLv3のまま（実際: ${currentLevel(ult).level}）`)
}
{
    // 動かない：造兵でないアルティメットには効かない
    const s = game("053f")
    put(s, "p1", CARAVEL, 1)
    const ult = putUlt(s, "p1", REDULT)
    act(s, "p1", { type: "nextPhase" })
    assert(currentLevel(ult).level === 3, `造兵でないアルティメットはLv3のまま（実際: ${currentLevel(ult).level}）`)
}

console.log("=== 3. 054-2・054-3 バトル時のコスト1以下破壊＋アルティメットがいるならコスト3も同時 ===")
{
    // 動く：アルティメットがいて、コスト1とコスト3が同時に破壊される
    const s = game("054a")
    const kidd = put(s, "p1", KIDD, 2)
    putUlt(s, "p1")
    const c1 = put(s, "p2", VANILLA, 1)
    const c3 = put(s, "p2", C3, 1)
    resolveAction(s, "p1", kidd, actionOf(KIDD, "BS24-054-e2"))
    assert(s.players.p2.trashCards.includes(getCard(VANILLA).cardId) || !s.players.p2.field.spirits.some((x) => x.instanceId === c1.instanceId), "コスト1の相手スピリットが破壊される")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === c3.instanceId), "コスト3の相手スピリットも同時に破壊される")
}
{
    // 動かない：アルティメットがいなければコスト1以下だけ
    const s = game("054b")
    const kidd = put(s, "p1", KIDD, 2)
    const c1 = put(s, "p2", VANILLA, 1)
    const c3 = put(s, "p2", C3, 1)
    resolveAction(s, "p1", kidd, actionOf(KIDD, "BS24-054-e2"))
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === c1.instanceId), "コスト1の相手スピリットは破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === c3.instanceId), "アルティメットがいなければコスト3は破壊されない")
}

console.log("=== 4. 055-1 召喚時破壊のコスト上限は5＋アルティメットの数×5 ===")
{
    // 動く：アルティメット2体ならコスト15まで破壊できる
    const s = game("055a")
    const bear = put(s, "p1", BEAR, 1)
    putUlt(s, "p1")
    putUlt(s, "p1")
    const c15 = put(s, "p2", C15, 1)
    resolveAction(s, "p1", bear, actionOf(BEAR, "BS24-055-e1"))
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === c15.instanceId), "アルティメット2体ならコスト15の相手スピリットを破壊できる")
}
{
    // 動かない：アルティメット0体ならコスト6は破壊できない
    const s = game("055b")
    const bear = put(s, "p1", BEAR, 1)
    const c6 = put(s, "p2", C6, 1)
    resolveAction(s, "p1", bear, actionOf(BEAR, "BS24-055-e1"))
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === c6.instanceId), "アルティメット0体ならコスト6は破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part1151）")
