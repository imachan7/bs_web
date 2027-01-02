// smoke パート1349（BSC19-u07：F29 costMod の名前条件をブレイヴで使う BSC19-039-1。issue #1059）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const GARUDA = "BSC19-039" // ガルーダ（白・ブレイヴ・コスト5・軽減白3）
const MECHAGODZILLA = "BSC19-035" // メカゴジラ［1993］（白・コスト6）
const KIRYU = "BSC19-037" // 3式機龍（白・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GARUDA).name === "ガルーダ" && getCard(GARUDA).type === "brave" && getCard(GARUDA).cost === 5, "GARUDAはガルーダ（ブレイヴ・コスト5）")
    assert(getCard(MECHAGODZILLA).deckName === "メカゴジラ［1993］", "MECHAGODZILLAはメカゴジラ［1993］")
    assert(getCard(KIRYU).name === "3式機龍", "KIRYUは3式機龍")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "purple" })
    s.interactiveTargets = false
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

console.log("=== F29 BSC19-039-1 メカゴジラ名の自分のスピリットがいる間、手札のガルーダはコスト3扱い（軽減も効く） ===")
{
    const s = game("f29-garuda-move")
    put(s, "p1", MECHAGODZILLA)
    // 総コスト3に置き換わり、メカゴジラの白シンボル1つで軽減して2
    assert(effectiveCost(s, "p1", getCard(GARUDA)) === 2, `メカゴジラがいてガルーダはコスト3扱い→軽減後2（実際: ${effectiveCost(s, "p1", getCard(GARUDA))}）`)
}
console.log("=== F29 BSC19-039-1 3式機龍だけ／相手のメカゴジラだけでは効かない（Q20911） ===")
{
    const s = game("f29-garuda-stay")
    put(s, "p1", KIRYU)
    // 総コスト5のまま、3式機龍の白シンボル1つで軽減して4
    assert(effectiveCost(s, "p1", getCard(GARUDA)) === 4, `3式機龍だけでは総コスト5のまま軽減後4（実際: ${effectiveCost(s, "p1", getCard(GARUDA))}）`)
    const s2 = game("f29-garuda-stay2")
    put(s2, "p2", MECHAGODZILLA)
    assert(effectiveCost(s2, "p1", getCard(GARUDA)) === 5, "相手のメカゴジラは数えず総コスト5のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1349）")
