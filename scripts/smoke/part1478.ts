// smoke パート1478（#1348：源氏八騎 八龍が2体働いているときは後から働き始めた八龍の値に揃える）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    enableSoulCore,
    getCard,
    giveBp,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolColors } from "../../shared/rules/symbols"

const HACHI = "BS34-039" // 源氏八騎 八龍（白・Lv2:3/16000・シンボル白2）
const GENJI = "BS31-041" // 源氏八騎 日数ディフェンダー（白・Lv1:1/3000・シンボル白1）
const FENRIR = "BS10-071" // フェンリルキャノンType-B（白ブレイヴ・合体BP+3000・シンボル白1）
const VANILLA = "BS01-002"

assert(getCard(HACHI).name === "源氏八騎 八龍", "HACHIは源氏八騎 八龍")
assert(getCard(GENJI).name.includes("源氏"), "GENJIは源氏スピリット")
assert(getCard(FENRIR).type === "brave", "FENRIRはブレイヴ")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = false
    enableSoulCore(s)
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

function combineFenrir(s: GameState, host: ReturnType<typeof createInstance>): void {
    const brave = createInstance(FENRIR, s.turn, 0)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
}

console.log("=== 1. 先に出た八龍AにBP+・合体、後から出た八龍Bに無し → 全体（Aも）がBの値に揃う ===")
{
    const s = game("1348-later-field")
    const a = put(s, "p1", HACHI, 3) // Lv2・BP16000・シンボル白2
    combineFenrir(s, a) // BP+3000・シンボル白1追加
    giveBp(s, a, 3000) // A自身はBP22000・シンボル白3
    const b = put(s, "p1", HACHI, 3) // 後から出たB：BP16000・シンボル白2
    const genji = put(s, "p1", GENJI, 1)
    // 2体とも働いている状態（ソウルコアが置かれた時点の刻印は無いので場の並び＝出た順で比べる）
    a.soulCoreOn = true
    b.soulCoreOn = true
    refreshLevelAsOverrides(s)

    assert(currentLevel(a).level === 2 && currentLevel(b).level === 2 && currentLevel(genji).level === 2, "全員のLvがBと同じLv2")
    assert(effectiveBp(s, "p1", b) === 16000, "BのBPは自分の16000のまま")
    assert(effectiveBp(s, "p1", a) === 16000, "AもBのBP16000に揃う（自分のBP+・合体分は上乗せされない）")
    assert(effectiveBp(s, "p1", genji) === 16000, "源氏スピリットもBのBP16000に揃う")
    assert(instanceSymbolColors(b).length === 2, "Bのシンボルは自分の白2つのまま")
    assert(instanceSymbolColors(a).length === 2, "AのシンボルもBと同じ白2つに揃う")
    assert(instanceSymbolColors(genji).length === 2, "源氏スピリットのシンボルも白2つに揃う")
}

console.log("=== 2. 先に出た八龍Aに後からソウルコアが置かれた → Aの値に揃う ===")
{
    const s = game("1348-later-soul")
    const a = put(s, "p1", HACHI, 3)
    giveBp(s, a, 3000) // A自身はBP19000
    const b = put(s, "p1", HACHI, 3)
    const genji = put(s, "p1", GENJI, 1)
    a.soulCoreOn = true
    b.soulCoreOn = true
    // Bのほうが先に働き始め、Aは後からソウルコアが置かれて働き始めた
    b.soulCorePlacedSeq = 50
    a.soulCorePlacedSeq = 100
    refreshLevelAsOverrides(s)

    assert(effectiveBp(s, "p1", a) === 19000, "AのBPは自分の19000のまま")
    assert(effectiveBp(s, "p1", b) === 19000, "BもAのBP19000に揃う")
    assert(effectiveBp(s, "p1", genji) === 19000, "源氏スピリットもAのBP19000に揃う")
}

console.log("=== 3. 八龍が1体だけ → 今までどおりその八龍の値に揃う ===")
{
    const s = game("1348-single")
    const a = put(s, "p1", HACHI, 3)
    combineFenrir(s, a)
    const genji = put(s, "p1", GENJI, 1)
    a.soulCoreOn = true
    refreshLevelAsOverrides(s)

    assert(effectiveBp(s, "p1", a) === 19000 && instanceSymbolColors(a).length === 3, "八龍自身は合体込みBP19000・シンボル白3つ")
    assert(currentLevel(genji).level === 2, "源氏スピリットのLvがLv2になる")
    assert(effectiveBp(s, "p1", genji) === 19000, "源氏スピリットのBPが八龍と同じ19000になる")
    assert(instanceSymbolColors(genji).length === 3, "源氏スピリットのシンボルが白3つになる")
}

console.log("すべてのチェックに合格しました 🎉（part1478）")
