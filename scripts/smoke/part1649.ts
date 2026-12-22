// smoke パート1649（BS36-018 丙の紫煙巨人：simultaneous 内の素の destroyBrave による同時破壊）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TARGET = "BS36-018" // 丙の紫煙巨人（紫・スピリット・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・コスト3・合体条件バニラ）
const BURNING = "BS21-073" // バーニングフォース（フラッシュ：BP4000以下の相手のスピリット1体を破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "丙の紫煙巨人" && getCard(TARGET).type === "spirit", "TARGETは丙の紫煙巨人")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(BRAVE).name === "剣鎧竜バスター・ドラゴン" && getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
    assert(getCard(BURNING).type === "magic", "BURNINGは破壊マジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombinedBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, cardId: string) {
    const b = createInstance(cardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function triggerOppDestroy(s: GameState): void {
    s.players.p1.hand.push(BURNING)
    const idx = s.players.p1.hand.length - 1
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: idx, timing: "flash" })
    assert(err === null, `相手の効果破壊マジックが通る（${err ?? "ok"}）`)
}

function resolveSimpleChoices(s: GameState): void {
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            break
        }
    }
}

console.log("=== 1. 動く場面：疲労スピリット1体と合体ブレイヴ1つを同時破壊し、その後召喚 ===")
{
    const s = game("case1", false)
    putSpirit(s, "p2", VANILLA, 1, false)
    placeBurst(s, "p2", TARGET)

    const restedOpp = putSpirit(s, "p1", VANILLA, 1, true)
    const hostOpp = putSpirit(s, "p1", VANILLA, 1, false)
    putCombinedBrave(s, "p1", hostOpp, BRAVE)

    triggerOppDestroy(s)
    resolveSimpleChoices(s)

    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === restedOpp.instanceId), "疲労状態の相手スピリットが破壊された")
    assert(s.players.p1.trashCards.includes(BRAVE), "相手の合体ブレイヴが同時に破壊されトラッシュへ置かれた")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === hostOpp.instanceId), "ブレイヴの合体元ホストは場に残る")
    assert((hostOpp.braveRefs?.length ?? 0) === 0, "ホストの合体ブレイヴが空になった")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === TARGET), "効果発揮後に丙の紫煙巨人が無償召喚された")
}

console.log("=== 2. 対話あり：疲労スピリットと合体ブレイヴを順に選んで再開・同時破壊 ===")
{
    const s = game("case2", true)
    putSpirit(s, "p2", VANILLA, 1, false)
    placeBurst(s, "p2", TARGET)

    const rested1 = putSpirit(s, "p1", VANILLA, 1, true)
    const rested2 = putSpirit(s, "p1", VANILLA, 1, true)
    const host1 = putSpirit(s, "p1", VANILLA, 1, false)
    const host2 = putSpirit(s, "p1", VANILLA, 1, false)
    const brave1 = putCombinedBrave(s, "p1", host1, BRAVE)
    const brave2 = putCombinedBrave(s, "p1", host2, BRAVE)

    triggerOppDestroy(s)
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.includes("発動する") ?? false), "バースト発動の確認が立つ")
    handleAction(s, "p2", { type: "resolveChoice", option: "発動する" })

    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(rested2.instanceId), "破壊する疲労スピリットを選ぶ選択待ちが立つ")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: rested2.instanceId })

    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(host2.instanceId), "ブレイヴを破壊する合体スピリットを選ぶ選択待ちが立つ")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: host2.instanceId })

    resolveSimpleChoices(s)

    assert(s.players.p1.field.spirits.some((x) => x.instanceId === rested1.instanceId), "選んでいない疲労スピリットは残る")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === rested2.instanceId), "選んだ疲労スピリットが破壊された")
    assert(s.players.p1.field.combinedBraves.some((x) => x.instanceId === brave1.instanceId), "選んでいない合体ブレイヴは残る")
    assert(!s.players.p1.field.combinedBraves.some((x) => x.instanceId === brave2.instanceId), "選んだ合体ブレイヴが破壊された")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === TARGET), "対話再開後に丙の紫煙巨人が無償召喚された")
}

console.log("=== 3. 動かない場面：合体していないブレイヴは破壊されない ===")
{
    const s = game("case3", false)
    putSpirit(s, "p2", VANILLA, 1, false)
    placeBurst(s, "p2", TARGET)

    const restedOpp = putSpirit(s, "p1", VANILLA, 1, true)
    const uncombinedBrave = createInstance(BRAVE, s.turn, 1)
    s.players.p1.field.spirits.push(uncombinedBrave)
    refreshLevelAsOverrides(s)

    triggerOppDestroy(s)
    resolveSimpleChoices(s)

    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === restedOpp.instanceId), "疲労状態の相手スピリットは破壊された")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === uncombinedBrave.instanceId), "合体していないブレイヴは破壊されない")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === TARGET), "丙の紫煙巨人は無償召喚された")
}

console.log("すべてのチェックに合格しました 🎉（part1649）")
