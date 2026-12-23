// smoke パート1730（異魔神ブレイヴ左右合体時の任意分離。BRAVE.md §6.4・§11.1 Q11854・§11.6）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { attachBrave } from "../../server/src/logic/brave"
import { canDetachBrave } from "../../shared/summon"

setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TEST_IMAJIN = "TEST-IMAJIN-DETACH"

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_IMAJIN, {
        ...base,
        cardId: TEST_IMAJIN,
        name: "テスト異魔神分離",
        type: "brave",
        colors: ["red"],
        cost: 4,
        reduction: [],
        symbol: ["red"],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 5000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 5000 }],
        braveKind: "imajin", braveSlots: {
            left: { minCost: 1 },
            right: { minCost: 1 },
        },
        effects: [],
    } as never)
}

registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(TEST_IMAJIN).type === "brave", "TEST_IMAJINはブレイヴ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

console.log("=== 1. 左右合体時に任意分離できる（両方から外れてスピリット状態） ===")
{
    const s = game("dual-detach")
    const h1 = put(s, "p1", VANILLA, 1)
    const h2 = put(s, "p1", VANILLA, 1)
    const imajin = put(s, "p1", TEST_IMAJIN, 0)
    attachBrave(s, "p1", h1, imajin, { slot: "left" })
    attachBrave(s, "p1", h2, imajin, { slot: "right" })
    assert(canDetachBrave(s, "p1", imajin.instanceId), "左右合体中でも分離コマンドが出る（canDetachBrave）")
    const err = handleAction(s, "p1", { type: "detachBrave", braveInstanceId: imajin.instanceId })
    assert(err === null, `左右合体中でも分離できる（${err}）`)
    assert(h1.braveRefs === undefined && h2.braveRefs === undefined, "両ホストの braveRefs が消える")
    assert(s.players.p1.field.combinedBraves.length === 0, "実体は combinedBraves から抜ける")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === imajin.instanceId), "異魔神はスピリット状態で場に残る")
    assert(imajin.cores === 0, "Lv1維持コア0なのでコアは置かない")
}

console.log("=== 2. 1体合体時も従来どおり分離できる ===")
{
    const s = game("single-detach")
    const h1 = put(s, "p1", VANILLA, 1)
    const imajin = put(s, "p1", TEST_IMAJIN, 0)
    attachBrave(s, "p1", h1, imajin, { slot: "left" })
    assert(canDetachBrave(s, "p1", imajin.instanceId), "1体合体中は分離コマンドが出る")
    const err = handleAction(s, "p1", { type: "detachBrave", braveInstanceId: imajin.instanceId })
    assert(err === null, `1体合体中は分離できる（${err}）`)
    assert(h1.braveRefs === undefined, "ホストの braveRefs が消える")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === imajin.instanceId), "異魔神はスピリット状態で場に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1730）")
