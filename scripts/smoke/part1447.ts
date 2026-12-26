// smoke パート1445（BS28-018 黒骸竜シャドルガー：summon{from:"burst",optional:true} の任意召喚。#1268）
import {
    assert,
    createGame,
    getCard,
    handleAction,
    placeBurst,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const TARGET = "BS28-018" // 黒骸竜シャドルガー（紫・スピリット・コスト8）
const OPP_SUMMON = "BS01-038" // スケル・バイパー（紫・スピリット・コスト4・召喚時1ドロー）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "黒骸竜シャドルガー" && getCard(TARGET).type === "spirit", "TARGETは黒骸竜シャドルガー")
    assert(getCard(OPP_SUMMON).name === "スケル・バイパー" && getCard(OPP_SUMMON).type === "spirit", "OPP_SUMMONはスケル・バイパー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
}

// p1（相手）がメインステップでスケル・バイパーを召喚し、p2（自分）のバースト BS28-018 を誘発する盤面
function setupBurstGame(seed: string, life: number, p2Reserve: number, interactive = true): GameState {
    const s = createGame(seed, { p1: "相手", p2: "自分" }, { p1: "purple", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p1.hand = [OPP_SUMMON]
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.life = life
    s.players.p2.reserve = p2Reserve
    s.players.p2.hand = []
    s.players.p2.trashCards = []
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    placeBurst(s, "p2", TARGET)
    return s
}

console.log("=== 1. ライフ3・リザーブ1でバースト発動→2ドロー後に任意召喚の確認が出て、断るとトラッシュへ ===")
{
    const s = setupBurstGame("case1-decline", 3, 1, true)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "相手がスケル・バイパーを召喚")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.confirm === true, "まずバースト発動の確認が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動を承認")
    // 2枚ドローが終わったあと、置くコアの選択肢は1つだけでも任意召喚の確認待ちが立つ
    assert(s.players.p2.hand.length === 2, "召喚確認の時点で2枚ドロー済み")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.confirm === true && s.pendingChoice.prompt.includes("召喚しますか"), "任意召喚の確認が出る")
    // 召喚を断る
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "召喚を断る")
    assert(s.pendingChoice === null, "確認待ちが閉じる")
    assert(s.players.p2.field.spirits.length === 0, "断ったので場に出ない")
    assert(s.players.p2.burst === null && s.players.p2.burstSet === false, "バーストエリアは空になる")
    assert(s.players.p2.trashCards.includes(TARGET), "断ったバーストはトラッシュへ置かれる")
    assert(s.players.p2.hand.length === 2, "2枚ドローは残る")
    assert(s.players.p2.reserve === 1, "コアは減らない")
}

console.log("=== 2. ライフ3・リザーブ1で確認を承認すると召喚される ===")
{
    const s = setupBurstGame("case2-accept", 3, 1, true)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "相手がスケル・バイパーを召喚")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動を承認")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.confirm === true && s.pendingChoice.prompt.includes("召喚しますか"), "任意召喚の確認が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "召喚する" }) === null, "召喚を承認")
    assert(s.pendingChoice === null, "リザーブ1なのでコア選択は出ずそのまま完了")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TARGET && sp.cores === 1), "黒骸竜シャドルガーがコア1個で召喚された")
    assert(s.players.p2.burst === null && s.players.p2.burstSet === false, "バーストエリアは空になる")
    assert(!s.players.p2.trashCards.includes(TARGET), "トラッシュには置かれない")
    assert(s.players.p2.hand.length === 2, "2枚ドローしている")
    assert(s.players.p2.reserve === 0, "維持コア1個を払った")
}

console.log("=== 3. リザーブ5で確認承認後、置くコア数選択でも召喚しないを選べる ===")
{
    const s = setupBurstGame("case3-cores-decline", 3, 5, true)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "相手がスケル・バイパーを召喚")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動を承認")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "召喚する" }) === null, "召喚を承認")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.optional === true && s.pendingChoice.skipLabel === "召喚しない", "置くコア数選択が任意（召喚しない付き）で出る")
    assert(handleAction(s, "p2", { type: "resolveChoice" }) === null, "コア選択で召喚しないを選ぶ")
    assert(s.players.p2.field.spirits.length === 0, "場に出ない")
    assert(s.players.p2.trashCards.includes(TARGET), "トラッシュへ置かれる")
    assert(s.players.p2.reserve === 5, "コアは減らない")
}

console.log("=== 4. ライフ4以上では召喚確認が出ずドローだけでトラッシュへ ===")
{
    const s = setupBurstGame("case4-life4", 4, 5, true)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "相手がスケル・バイパーを召喚")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動を承認")
    assert(s.pendingChoice === null, "ライフ4なので召喚確認は出ない")
    assert(s.players.p2.hand.length === 2, "2枚ドローは行われる")
    assert(s.players.p2.field.spirits.length === 0, "召喚されない")
    assert(s.players.p2.trashCards.includes(TARGET), "トラッシュへ置かれる")
}

console.log("=== 5. リザーブ0（コア不足）では召喚確認を出さず不発でトラッシュへ ===")
{
    const s = setupBurstGame("case5-no-core", 3, 0, true)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "相手がスケル・バイパーを召喚")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バースト発動を承認")
    assert(s.pendingChoice === null, "コア不足なので召喚確認は出ない")
    assert(s.players.p2.hand.length === 2, "2枚ドローは行われる")
    assert(s.players.p2.field.spirits.length === 0, "召喚されない")
    assert(s.players.p2.trashCards.includes(TARGET), "トラッシュへ置かれる")
}

console.log("=== 6. 既存の強制バースト召喚（optional なし）は確認を出さず即召喚される ===")
{
    const s = setupBurstGame("case6-mandatory", 3, 1, true)
    resolveAction(s, "p2", null, { type: "summon", from: "burst" }, undefined, undefined, undefined, undefined, undefined, TARGET)
    assert(s.pendingChoice === null, "optional なしなら確認待ちは立たない")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TARGET && sp.cores === 1), "そのまま召喚される")
}

console.log("すべてのチェックに合格しました 🎉（part1447）")
