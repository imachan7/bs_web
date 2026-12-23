// smoke パート1736（異魔神ブレイヴ左右合体時の片方だけ任意分離。BRAVE.md §6.4・§11.6、#1736）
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
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TEST_IMAJIN = "TEST-IMAJIN-DETACH-ONE"

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_IMAJIN, {
        ...base,
        cardId: TEST_IMAJIN,
        name: "テスト異魔神片方分離",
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

function dualCombined(seed: string) {
    const s = game(seed)
    const left = put(s, "p1", VANILLA, 1)
    const right = put(s, "p1", VANILLA, 1)
    const imajin = put(s, "p1", TEST_IMAJIN, 0)
    attachBrave(s, "p1", left, imajin, { slot: "left" })
    attachBrave(s, "p1", right, imajin, { slot: "right" })
    return { s, left, right, imajin }
}

console.log("=== 1. 左だけ分離すると右と合体したまま残る ===")
{
    const { s, left, right, imajin } = dualCombined("detach-left-only")
    assert(canDetachBrave(s, "p1", imajin.instanceId, left.instanceId), "左だけ分離のコマンドが出る")
    const err = handleAction(s, "p1", { type: "detachBrave", braveInstanceId: imajin.instanceId, hostInstanceId: left.instanceId })
    assert(err === null, `左だけ分離できる（${err}）`)
    assert(left.braveRefs === undefined, "左ホストの braveRefs が消える")
    assert(right.braveRefs?.[0]?.slot === "right", "右ホストとは合体したまま")
    assert(s.players.p1.field.combinedBraves.some((b) => b.instanceId === imajin.instanceId), "実体は combinedBraves に残る")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === imajin.instanceId), "スピリット状態にはならない")
    assert(s.players.p1.reserve === 10, "合体継続なのでコアは置かない")
}

console.log("=== 2. 右だけ分離すると左と合体したまま残る ===")
{
    const { s, left, right, imajin } = dualCombined("detach-right-only")
    const err = handleAction(s, "p1", { type: "detachBrave", braveInstanceId: imajin.instanceId, hostInstanceId: right.instanceId })
    assert(err === null, `右だけ分離できる（${err}）`)
    assert(right.braveRefs === undefined, "右ホストの braveRefs が消える")
    assert(left.braveRefs?.[0]?.slot === "left", "左ホストとは合体したまま")
}

console.log("=== 3. 両方分離は従来どおりスピリット状態になる ===")
{
    const { s, left, right, imajin } = dualCombined("detach-both")
    const err = handleAction(s, "p1", { type: "detachBrave", braveInstanceId: imajin.instanceId })
    assert(err === null, `両方分離できる（${err}）`)
    assert(left.braveRefs === undefined && right.braveRefs === undefined, "両ホストの braveRefs が消える")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === imajin.instanceId), "異魔神はスピリット状態で場に残る")
}

console.log("=== 4. 合体していないホスト指定は拒否される ===")
{
    const { s, imajin } = dualCombined("detach-invalid-host")
    const other = put(s, "p1", VANILLA, 1)
    assert(!canDetachBrave(s, "p1", imajin.instanceId, other.instanceId), "合体していないホストではコマンドが出ない")
    const err = handleAction(s, "p1", { type: "detachBrave", braveInstanceId: imajin.instanceId, hostInstanceId: other.instanceId })
    assert(err !== null, "合体していないホスト指定は拒否される")
}

console.log("=== 5. AIの手に左だけ・右だけ・両方の分離が並ぶ ===")
{
    const { s, left, right, imajin } = dualCombined("detach-ai-moves")
    const detach = enumerateLegalMoves(s, "p1").filter((m) => m.action.type === "detachBrave" && m.action.braveInstanceId === imajin.instanceId)
    const hosts = detach.map((m) => m.action.type === "detachBrave" ? m.action.hostInstanceId : undefined)
    assert(hosts.includes(left.instanceId), "AIに左だけ分離の手がある")
    assert(hosts.includes(right.instanceId), "AIに右だけ分離の手がある")
    assert(hosts.includes(undefined), "AIに両方分離の手がある")
}

console.log("=== 6. 左だけ交換すると右と合体したまま新しいホストへ移る ===")
{
    const { s, left, right, imajin } = dualCombined("exchange-left-only")
    const to = put(s, "p1", VANILLA, 1)
    const err = handleAction(s, "p1", { type: "exchangeBrave", braveInstanceId: imajin.instanceId, toInstanceId: to.instanceId, fromHostInstanceId: left.instanceId })
    assert(err === null, `左だけ交換できる（${err}）`)
    assert(left.braveRefs === undefined, "左ホストの braveRefs が消える")
    assert(right.braveRefs?.[0]?.slot === "right", "右ホストとは合体したまま")
    assert(to.braveRefs?.[0]?.slot === "left", "新しいホストとは左合体になる")
    assert(s.players.p1.field.combinedBraves.filter((b) => b.instanceId === imajin.instanceId).length === 1, "実体は1つのまま")
}

console.log("すべてのチェックに合格しました 🎉（part1736）")
