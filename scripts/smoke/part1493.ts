// smoke パート1493（BSC20_24 u18：BSC22-050〜059、部品 F27 coreBonus の from/sourceTypes 軸とソウルコア場面）
import {
    assert,
    createGame,
    createInstance,
    draw,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const GRABA = "BSC22-057" // グラーバ（緑・スピリット・コスト3・F27 coreBonus + ソウルコアBP+4000）
const OLD_GRABA = "BS01-057" // グラーバ（旧・from/sourceTypes 省略の coreBonus）
const BEETLE = "BSC22-050" // ビートビートル（緑・殻虫・バニラ）
const PERILEAF = "BSC22-052" // ペリリィフ（緑・コスト2・リザーブソウルコアでLv2 BP+6000）
const LEAWOLF = "BSC22-053" // リーヴォルフ（緑・コスト2・神速＋ソウルコアで神速BP+2000）
const MATCHURA = "BSC22-056" // マッチュラ（緑・コスト3・召喚コストにソウルコアで相手手札1枚ランダム破棄）
const SHIDA = "BSC22-059" // シダフクロウ（緑・コスト3・相手ドローで回復＋ソウルコアで相手1体疲労）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GRABA).name === "グラーバ" && getCard(GRABA).type === "spirit" && getCard(GRABA).cost === 3, "BSC22-057はグラーバ")
    assert(getCard(OLD_GRABA).name === "グラーバ" && getCard(OLD_GRABA).effects.some((e) => e.kind === "coreBonus"), "BS01-057は旧グラーバ")
    assert(getCard(BEETLE).name === "ビートビートル" && getCard(BEETLE).family.includes("殻虫"), "BSC22-050は殻虫のバニラ")
    assert(getCard(PERILEAF).name === "ペリリィフ" && getCard(PERILEAF).cost === 2, "BSC22-052はペリリィフ")
    assert(getCard(LEAWOLF).name === "リーヴォルフ" && getCard(LEAWOLF).cost === 2, "BSC22-053はリーヴォルフ")
    assert(getCard(MATCHURA).name === "マッチュラ" && getCard(MATCHURA).cost === 3, "BSC22-056はマッチュラ")
    assert(getCard(SHIDA).name === "シダフクロウ" && getCard(SHIDA).cost === 3, "BSC22-059はシダフクロウ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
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

function placeSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    inst.soulCoreOn = true
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}

console.log("=== 1. F27 動く場面：スピリット/ネクサス/マジックの効果でボイドから置くと+1個 ===")
{
    const s = game("f27-works")
    const graba = put(s, "p1", GRABA, 1)

    // マジックの効果でボイドから1個 → +1されて計+2（1→3）
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "spirit", count: 1 }, graba.instanceId, ["green"], "magic")
    assert(graba.cores === 3, `マジック効果でボイドから1個→+1で3個（実際=${graba.cores}）`)

    // スピリットの効果でボイドから1個 → +1されて計+2（3→5）
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "spirit", count: 1 }, graba.instanceId, ["green"], "spirit")
    assert(graba.cores === 5, `スピリット効果でボイドから1個→+1で5個（実際=${graba.cores}）`)

    // ネクサスの効果でボイドから1個 → +1されて計+2（5→7）
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "spirit", count: 1 }, graba.instanceId, ["green"], "nexus")
    assert(graba.cores === 7, `ネクサス効果でボイドから1個→+1で7個（実際=${graba.cores}）`)
}

console.log("=== 2. F27 動かない場面：アルティメット/ブレイヴの効果、またはリザーブ/トラッシュ由来では増えない ===")
{
    const s = game("f27-not-works")
    const graba = put(s, "p1", GRABA, 1)
    s.players.p1.trashCores = 5

    // アルティメットの効果でボイドから1個 → 増えず+1（1→2）
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "spirit", count: 1 }, graba.instanceId, ["green"], "ultimate")
    assert(graba.cores === 2, `アルティメット効果では増えず2個（実際=${graba.cores}）`)

    // ブレイヴの効果でボイドから1個 → 増えず+1（2→3）
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "spirit", count: 1 }, graba.instanceId, ["green"], "brave")
    assert(graba.cores === 3, `ブレイヴ効果では増えず3個（実際=${graba.cores}）`)

    // スピリットの効果でリザーブから1個 → ボイド由来でないので増えず+1（3→4）
    resolveAction(s, "p1", null, { type: "placeCores", from: "reserve", to: "spirit", count: 1 }, graba.instanceId, ["green"], "spirit")
    assert(graba.cores === 4, `リザーブ由来では増えず4個（実際=${graba.cores}）`)

    // マジックの効果でトラッシュから1個 → ボイド由来でないので増えず+1（4→5）
    resolveAction(s, "p1", null, { type: "placeCores", from: "trash", to: "spirit", count: 1 }, graba.instanceId, ["green"], "magic")
    assert(graba.cores === 5, `トラッシュ由来では増えず5個（実際=${graba.cores}）`)
}

console.log("=== 3. 既存互換：BS01-057（from/sourceTypes 省略）は従来どおりリザーブ由来・アルティメット効果でも+1 ===")
{
    const s = game("f27-legacy")
    const oldGraba = put(s, "p1", OLD_GRABA, 1)

    resolveAction(s, "p1", null, { type: "placeCores", from: "reserve", to: "spirit", count: 1 }, oldGraba.instanceId, ["green"], "spirit")
    assert(oldGraba.cores === 3, `旧グラーバはリザーブ由来でも+1で3個（実際=${oldGraba.cores}）`)

    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "spirit", count: 1 }, oldGraba.instanceId, ["green"], "ultimate")
    assert(oldGraba.cores === 5, `旧グラーバはアルティメット効果でも+1で5個（実際=${oldGraba.cores}）`)
}

console.log("=== 4. u18 ソウルコアありの場面（052・053・056・057-1・059） ===")
{
    // BSC22-052 ペリリィフ：リザーブにソウルコアがあるLv2でBP+6000（4000→10000）
    const s1 = game("sc-052")
    s1.players.p1.soulCore = { zone: "reserve" }
    const peri = put(s1, "p1", PERILEAF, 2)
    assert(effectiveBp(s1, "p1", peri) === 10000, `ペリリィフLv2・リザーブSCでBP10000（実際=${effectiveBp(s1, "p1", peri)}）`)
    placeSoulCoreOn(s1, "p1", peri)
    assert(effectiveBp(s1, "p1", peri) === 4000, `ペリリィフLv2・SCがスピリット上ならBP4000（実際=${effectiveBp(s1, "p1", peri)}）`)

    // BSC22-053 リーヴォルフ：自身にソウルコアで神速持ち自分スピリットBP+2000（2000→4000）
    const s2 = game("sc-053")
    const wolf = put(s2, "p1", LEAWOLF, 1)
    assert(effectiveBp(s2, "p1", wolf) === 2000, `リーヴォルフSCなしBP2000（実際=${effectiveBp(s2, "p1", wolf)}）`)
    placeSoulCoreOn(s2, "p1", wolf)
    assert(effectiveBp(s2, "p1", wolf) === 4000, `リーヴォルフSCありBP4000（実際=${effectiveBp(s2, "p1", wolf)}）`)

    // BSC22-056 マッチュラ：召喚コストにソウルコア使用で相手手札1枚破棄／通常コアのみでは不発
    const s3 = game("sc-056-hit")
    s3.players.p1.soulCore = { zone: "reserve" }
    s3.players.p1.hand = [MATCHURA]
    s3.players.p2.hand = [VANILLA, VANILLA]
    const errHit = handleAction(s3, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(!errHit && s3.players.p2.hand.length === 1 && s3.players.p2.trashCards.length === 1, `マッチュラSC支払いで相手手札1枚破棄（hand=${s3.players.p2.hand.length}）`)

    const s4 = game("sc-056-miss")
    s4.players.p1.soulCore = { zone: "reserve" }
    s4.players.p1.hand = [MATCHURA]
    s4.players.p2.hand = [VANILLA, VANILLA]
    const errMiss = handleAction(s4, "p1", { type: "summon", handIndex: 0, placeSoulCoreFromReserve: true })
    assert(!errMiss && s4.players.p2.hand.length === 2, `マッチュラ維持コアSCのみでは破棄しない（hand=${s4.players.p2.hand.length}）`)

    // BSC22-057 グラーバ1つ目：自身にソウルコアで怪虫/殻虫の自分スピリットBP+4000
    const s5 = game("sc-057-1")
    const graba = put(s5, "p1", GRABA, 1)
    const beetle = put(s5, "p1", BEETLE, 1)
    const other = put(s5, "p1", VANILLA, 1)
    placeSoulCoreOn(s5, "p1", graba)
    assert(effectiveBp(s5, "p1", graba) === 6000, `グラーバ自身(怪虫)BP+4000で6000（実際=${effectiveBp(s5, "p1", graba)}）`)
    assert(effectiveBp(s5, "p1", beetle) === 6000, `ビートビートル(殻虫)BP+4000で6000（実際=${effectiveBp(s5, "p1", beetle)}）`)
    assert(effectiveBp(s5, "p1", other) === 1000, `系統違いは上がらず1000（実際=${effectiveBp(s5, "p1", other)}）`)

    // BSC22-059 シダフクロウ：相手ドローで回復＋自身にソウルコアがあれば相手スピリット1体疲労
    const s6 = game("sc-059-sc")
    const shida = put(s6, "p1", SHIDA, 1)
    shida.isRested = true
    placeSoulCoreOn(s6, "p1", shida)
    const oppSp = put(s6, "p2", VANILLA, 1)
    draw(s6, "p2", 1, true)
    assert(!shida.isRested && oppSp.isRested, `シダフクロウSCあり：相手ドローで自身回復＋相手疲労（shida=${shida.isRested}, opp=${oppSp.isRested}）`)

    const s7 = game("sc-059-nosc")
    const shida2 = put(s7, "p1", SHIDA, 1)
    shida2.isRested = true
    const oppSp2 = put(s7, "p2", VANILLA, 1)
    draw(s7, "p2", 1, true)
    assert(!shida2.isRested && !oppSp2.isRested, `シダフクロウSCなし：回復のみで相手は疲労しない（shida=${shida2.isRested}, opp=${oppSp2.isRested}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1493）")
