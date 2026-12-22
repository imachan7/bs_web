// smoke パート1347（BSC19-u05：F31 if の条件に直前の対象の絞り込み
// （BSC19-049-5「この効果でカード名に「モスラ」と入っているスピリットが回復したとき」）。issue #1047）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SONG = "BSC19-049" // モスラの歌（緑マジック・コスト4）
const SAISHURA = "BSC19-023" // 最珠羅（緑・「モスラ」名として扱う）
const MEGAGIRAS = "BSC19-021" // メガギラス（緑・「モスラ」名ではない）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SONG).name === "モスラの歌", "SONGはモスラの歌")
    assert(getCard(SAISHURA).name === "最珠羅", "SAISHURAは最珠羅")
    assert(getCard(MEGAGIRAS).name === "メガギラス", "MEGAGIRASはメガギラス")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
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

console.log("=== F31 BSC19-049-5 最珠羅（「モスラ」名）を回復させると相手1体を疲労させる ===")
{
    const s = game("f31-mothra-song")
    const saishura = put(s, "p1", SAISHURA)
    saishura.isRested = true
    const opponent = put(s, "p2", VANILLA)
    s.players.p1.hand = [SONG]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "モスラの歌のフラッシュ効果を使う")
    assert(!saishura.isRested, "最珠羅が回復した")
    assert(opponent.isRested, "「モスラ」名が回復したので相手のスピリットが疲労した")
}

console.log("=== F31 BSC19-049-5 「モスラ」名でない緑を回復させても疲労させない ===")
{
    const s = game("f31-mothra-song-stay")
    const megagiras = put(s, "p1", MEGAGIRAS)
    megagiras.isRested = true
    const opponent = put(s, "p2", VANILLA)
    s.players.p1.hand = [SONG]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "モスラの歌のフラッシュ効果を使う")
    assert(!megagiras.isRested, "メガギラスが回復した")
    assert(!opponent.isRested, "「モスラ」名ではないので相手は疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part1347）")
