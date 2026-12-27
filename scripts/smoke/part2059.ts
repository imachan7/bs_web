// smoke パート2059（BSC32-027 ライラ・エイプリル C-8 profileAsGrant。docs/design/BSC3233_PARTS.md C-8・BSC32_QA.md Q23669〜Q23679）
import { assert, createGame, createInstance, currentLevel, effectiveBp, getCard, act, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instBaseCost, instColors, instFamilies, instKind } from "../../shared/rules/level"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { fieldCandidates, instPrimaryName, matchesTarget } from "../../shared/rules/targetFilter"

const LAYLA = "BSC32-027"
const SPIRIT = "BS01-002" // ロクケラトプス 赤コスト1
const ULT = "BS30-043" // 骸骨剣聖エグゾスカル アルティメット
const SONG = "BSC22-052" // ペリリィフ 歌鳥

assert(getCard(LAYLA).name === "ライラ・エイプリル" && getCard(LAYLA).type === "nexus", "前提: BSC32-027 はネクサス")
assert(getCard(ULT).type === "ultimate", "前提: 対象アルティメット")
assert(getCard(SONG).family.includes("歌鳥"), "前提: 歌鳥スピリット")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 30 }, () => SPIRIT)
    s.players.p2.deck = Array.from({ length: 30 }, () => SPIRIT)
    return s
}
function putLayla(s: GameState, cores: number) {
    const inst = createInstance(LAYLA, s.turn, cores)
    s.players.p1.field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// Lv1 では何も起きない。Lv2（コア10）で相手のスピリット/アルティメットすべてがペンタンになる
{
    const s = game("c8-lv1")
    const layla = putLayla(s, 9)
    const foe = put(s, "p2", SPIRIT, 3)
    assert(instKind(foe) === "spirit" && instPrimaryName(foe) === "ロクケラトプス", "Lv1（コア9）では置き換わらない")
    layla.cores = 10
    refreshLevelAsOverrides(s)
    assert(instKind(foe) === "spirit", "種別はスピリット")
    assert(instPrimaryName(foe) === "ペンタン", "カード名はペンタン")
    assert(instBaseCost(foe) === 0, "コスト0")
    assert(instColors(foe).join() === "yellow", "黄")
    assert(instFamilies(foe).join() === "歌鳥,漂精", "系統：歌鳥・漂精")
    assert(currentLevel(foe).level === 1, "コア3個でも Lv1 のみ（Q23669）")
    assert(effectiveBp(s, "p2", foe) === 1000, "BP1000")
    assert(instanceSymbolCount(foe) === 1, "シンボル[黄]1つ")
    assert(foe.effectsDisabledContinuous === true, "効果を発揮しない")
    // コアが減って Lv1 に戻れば元に戻る
    layla.cores = 9
    refreshLevelAsOverrides(s)
    assert(instPrimaryName(foe) === "ロクケラトプス" && instBaseCost(foe) === 1, "Lv2 を外れると元に戻る")
}

// アルティメットもスピリット扱い：置き場所は field.ultimates のまま、対象可否が変わる
{
    const s = game("c8-ult")
    putLayla(s, 10)
    const ult = put(s, "p2", ULT, 5)
    assert(s.players.p2.field.ultimates.includes(ult), "置き場所は field.ultimates のまま動かさない")
    assert(instKind(ult) === "spirit", "アルティメットもスピリット扱い")
    assert(currentLevel(ult).level === 1 && effectiveBp(s, "p2", ult) === 1000, "Lv1/BP1000")
    assert(fieldCandidates(s.players.p2, { kinds: ["spirit"] }).includes(ult), "スピリット対象に入る")
    assert(!fieldCandidates(s.players.p2, { kinds: ["ultimate"] }).includes(ult), "アルティメット対象に入らない")
    assert(matchesTarget(s, "p2", ult, { kinds: ["spirit"] }), "matchesTarget でもスピリット")
    assert(!matchesTarget(s, "p2", ult, { kinds: ["ultimate"] }), "matchesTarget でもアルティメットではない")
    // 自分の側は変わらない
    const own = put(s, "p1", SPIRIT, 3)
    assert(instPrimaryName(own) === "ロクケラトプス", "自分のスピリットは変わらない")
}

// 手札・トラッシュは変わらない（Q23678）
{
    const s = game("c8-hand")
    putLayla(s, 10)
    s.players.p2.hand = [ULT]
    s.players.p2.trashCards = [SPIRIT]
    refreshLevelAsOverrides(s)
    assert(getCard(s.players.p2.hand[0]!).type === "ultimate", "手札のアルティメットは変わらない")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "場以外に個体は作られない")
}

// 神技：自分のアタックステップ、コア1個で歌鳥1体が Lv2/Lv3 の相手スピリットからブロックされない
{
    const s = game("c8-skill")
    const layla = putLayla(s, 3)
    const song = put(s, "p1", SONG, 1)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const before = layla.cores
    act(s, "p1", { type: "attack", instanceId: song.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "activateAbility", instanceId: layla.instanceId, effectId: "BSC32-027-e1" })
    assert(err === null, `神技を起動できる（${err ?? ""}）`)
    assert(layla.cores === before - 1, "コア1個をボイドに置く")
}
