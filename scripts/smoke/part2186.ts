// smoke パート2186（「この効果でスピリットを破壊した/戻したとき」は、スピリット状態のブレイヴでも働く。
// cond.last の cardType が "spirit" だけだと、ブレイヴのカードを数えない。書き方は validate:text の last-spirit-includes-brave が止める）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FLAME = "SD19-015"
const TWISTER = "CB07-060"
const PARMENION = "P14-22"
const BRAVE = "BS12-059" // コスト3のブレイヴ
const VANILLA = "BS01-002"

assert(getCard(FLAME).name === "フレイムスパーク" && getCard(TWISTER).name === "プチツイスター" && getCard(PARMENION).name === "重装兵長パルメニオン", "対象の3枚")
assert(getCard(BRAVE).type === "brave" && getCard(BRAVE).cost === 3, "BRAVEはコスト3のブレイヴ")
assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 15
        s.players[pid].hand = []
        s.players[pid].trashCards = []
        s.players[pid].deck = Array.from({ length: 30 }, () => VANILLA)
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function castInFlash(s: GameState, cardId: string): void {
    const atk = put(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    s.players.p1.hand = [cardId]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, `${getCard(cardId).name}を使用できる`)
}

for (const hasBrave of [true, false]) {
    const label = hasBrave ? "ブレイヴを破壊した/戻した" : "相手のスピリットがいない"
    console.log(`=== ${label} ===`)
    {
        const s = game(`2186-flame-${hasBrave}`)
        if (hasBrave) put(s, "p2", BRAVE, 3)
        s.players.p1.trashCards = [VANILLA]
        castInFlash(s, FLAME)
        assert(s.players.p2.field.spirits.length === 0, "相手のフィールドにスピリットが残らない")
        assert(s.players.p1.hand.includes(VANILLA) === hasBrave, `フレイムスパーク：トラッシュから${hasBrave ? "戻る" : "戻らない"}`)
    }
    {
        const s = game(`2186-twister-${hasBrave}`)
        if (hasBrave) put(s, "p2", BRAVE, 3)
        castInFlash(s, TWISTER)
        assert(s.players.p2.hand.includes(BRAVE) === hasBrave, "相手の手札に戻ったか")
        assert(s.players.p1.hand.includes(TWISTER) === hasBrave, `プチツイスター：手札に${hasBrave ? "戻せる" : "戻らない"}`)
    }
    {
        const s = game(`2186-parmenion-${hasBrave}`)
        if (hasBrave) put(s, "p2", BRAVE, 3)
        const me = put(s, "p1", PARMENION, 1)
        const before = effectiveBp(s, "p1", me)
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
        assert(effectiveBp(s, "p1", me) - before === (hasBrave ? 3000 : 0), `重装兵長パルメニオン：BP${hasBrave ? "+3000" : "は変わらない"}`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2186）")
