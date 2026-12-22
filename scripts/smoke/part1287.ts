// smoke パート1287（#858：ネクサス破壊×破壊耐性。破壊できないネクサスが候補に残っても、残りの破壊が空回りしないこと）
import { act, assert, createGame, createInstance, getCard } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const PTERA = "BS28-006" // プテラヴァクセン（召喚時：相手のネクサス2つを破壊する）
const COLLAPSE = "BS12-073" // ネクサスコラプス（メイン：ネクサス2つまでを破壊する。upTo・anySide）
const VOLCANIC = "BS21-074" // ボルカニックブレイク（メイン：ネクサスすべてを破壊し、破壊した1つにつき1ドロー。all）
const KOTENJO = "BS28-068" // そびえる甲天城（Lv2・四甲天がいるとき、自分は相手の効果で破壊されない）
const DAIKOKU = "BS28-025" // 四甲天ダイコク（甲天城の保護条件）
const ANTHILL = "BS01-108" // 無限蟲の蟻塚（普通のネクサス）
const VANILLA = "BS01-002" // ロクケラトプス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PTERA).name === "プテラヴァクセン" && getCard(PTERA).type === "spirit" && getCard(PTERA).cost === 5, "PTERAはコスト5のスピリット")
    assert(getCard(COLLAPSE).name === "ネクサスコラプス" && getCard(COLLAPSE).type === "magic" && getCard(COLLAPSE).cost === 3, "COLLAPSEはコスト3のマジック")
    assert(getCard(VOLCANIC).name === "ボルカニックブレイク" && getCard(VOLCANIC).type === "magic" && getCard(VOLCANIC).cost === 5, "VOLCANICはコスト5のマジック")
    assert(getCard(KOTENJO).name === "そびえる甲天城" && getCard(KOTENJO).type === "nexus", "KOTENJOはネクサス")
    assert(getCard(DAIKOKU).name === "四甲天ダイコク" && getCard(DAIKOKU).type === "spirit", "DAIKOKUはスピリット")
    assert(getCard(ANTHILL).name === "無限蟲の蟻塚" && getCard(ANTHILL).type === "nexus", "ANTHILLはネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = interactive
    s.players.p1.reserve = 20
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

// 相手の場に「保護された甲天城（先頭）＋普通のネクサス」を用意する
function protectedBoard(s: GameState): { kotenjoId: string; anthillId: string } {
    putSpirit(s, "p2", DAIKOKU, 1)
    const kotenjo = putNexus(s, "p2", KOTENJO, 2)
    const anthill = putNexus(s, "p2", ANTHILL, 1)
    return { kotenjoId: kotenjo.instanceId, anthillId: anthill.instanceId }
}

const nexusIds = (s: GameState, pid: PlayerId): string[] => s.players[pid].field.nexuses.map((n) => n.cardId)

console.log("=== (a1) 逐次ループ・非対話：保護ネクサスが先頭でも、壊せるネクサスまで届く ===")
{
    const s = game("858-a1")
    protectedBoard(s)
    s.players.p1.hand = [PTERA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "プテラヴァクセンを召喚できる")
    assert(JSON.stringify(nexusIds(s, "p2")) === JSON.stringify([KOTENJO]), "甲天城だけが残り、蟻塚は破壊される")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}

console.log("=== (a2) 逐次ループ・対話：保護ネクサスをあえて選んでも、残りの破壊が続く ===")
{
    const s = game("858-a2", true)
    const { kotenjoId, anthillId } = protectedBoard(s)
    s.players.p1.hand = [PTERA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "プテラヴァクセンを召喚できる")
    // 「破壊されない」は対象に取ることを防がない（Q1711）ので、甲天城も候補に出る
    assert(s.pendingChoice?.candidates.includes(kotenjoId) === true && s.pendingChoice?.candidates.includes(anthillId) === true, "候補は両方のネクサス")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: kotenjoId }) === null, "あえて甲天城を選ぶ")
    assert(s.pendingChoice === null, "残り1つは候補が1件なので自動で進み、選択待ちは残らない")
    assert(JSON.stringify(nexusIds(s, "p2")) === JSON.stringify([KOTENJO]), "甲天城は残り、蟻塚は破壊される")
}

console.log("=== (b) upTo・対話：不発では残り回数が減らず、不発の個体は次の候補に出ない ===")
{
    const s = game("858-b", true)
    const { kotenjoId, anthillId } = protectedBoard(s)
    s.players.p1.hand = [COLLAPSE]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ネクサスコラプスを使える")
    assert(s.pendingChoice?.candidates.includes(kotenjoId) === true && s.pendingChoice?.candidates.includes(anthillId) === true, "候補は両方のネクサス")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: kotenjoId }) === null, "あえて甲天城を選ぶ")
    assert(s.pendingChoice !== null, "まだ聞き直しが続く")
    assert(s.pendingChoice?.prompt.includes("あと2つまで") === true, "不発では残り回数が減らない")
    assert(s.pendingChoice?.candidates.includes(kotenjoId) === false && s.pendingChoice?.candidates.includes(anthillId) === true, "次の候補に甲天城は出ず、蟻塚だけが残る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: anthillId }) === null, "蟻塚を選ぶ")
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(JSON.stringify(nexusIds(s, "p2")) === JSON.stringify([KOTENJO]), "甲天城だけが残る")
}

console.log("=== (c1) 候補が保護ネクサスだけ（逐次ループ・非対話）：詰まらずに終わる ===")
{
    const s = game("858-c1")
    putSpirit(s, "p2", DAIKOKU, 1)
    putNexus(s, "p2", KOTENJO, 2)
    s.players.p1.hand = [PTERA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "プテラヴァクセンを召喚できる")
    assert(JSON.stringify(nexusIds(s, "p2")) === JSON.stringify([KOTENJO]), "甲天城は破壊されない")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}

console.log("=== (c2) 候補が保護ネクサスだけ（upTo・対話）：詰まらずに終わる ===")
{
    const s = game("858-c2", true)
    putSpirit(s, "p2", DAIKOKU, 1)
    const kotenjo = putNexus(s, "p2", KOTENJO, 2)
    s.players.p1.hand = [COLLAPSE]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ネクサスコラプスを使える")
    assert(s.pendingChoice?.candidates.includes(kotenjo.instanceId) === true, "候補は甲天城")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: kotenjo.instanceId }) === null, "甲天城を選ぶ")
    assert(s.pendingChoice === null, "不発のあとは候補が無く、選択待ちは残らない")
    assert(JSON.stringify(nexusIds(s, "p2")) === JSON.stringify([KOTENJO]), "甲天城は破壊されない")
}

console.log("=== (d) all＋drawPerDestroyed：ドローは実際に破壊できた数だけ ===")
{
    const s = game("858-d")
    protectedBoard(s)
    s.players.p1.hand = [VOLCANIC]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "ボルカニックブレイクを使える")
    assert(JSON.stringify(nexusIds(s, "p2")) === JSON.stringify([KOTENJO]), "甲天城だけが残る")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "破壊できた1つにつき1枚だけ引く（マジック消費と相殺）")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}
