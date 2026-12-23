// smoke パート1277（BS28 u08：F1 アルティメット召喚時のトラッシュ回収・F3 単色盤面条件つきの追加ドローステップ・F15 アルティメットの【烈神速】対応）
// 新しく足した部品だけを確かめる
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { currentLevel, instColors } from "../../shared/rules"
import type { EffectAction, IfCond } from "../../server/src/type"

const RYUMAN = "BS28-003" // リューマン・インフィニティ（赤・コスト3・竜人）
const HYDRA = "BS28-046" // ツインネックハイドラ（青・コスト2・海首）
const ORIX = "BS28-029" // リーディング・オリックス（白・コスト3・機獣）
const JIDAI = "BS27-057" // 超天使パフエル（次代のアルティメット・コスト4・召喚条件：コスト1以上の自分のスピリット1体以上）
const SHINSEI = "BS24-058" // アルティメット・ドラグサウルス（新生的アルティメット・コスト4・召喚条件：自分の赤スピリット1体以上）
const RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const MULTI = "BS05-X19" // 聖皇ジークフリーデン（赤／白の多色スピリット）
const ZANIGAN = "BS12-025" // ザニーガン（白・Lv1･Lv2「このスピリットの色とシンボルは赤としても扱う」）
const SEIRYUBI = "BS28-X05" // アルティメット・セイリュービ（緑・コスト8・【烈神速】・Lv4 Uトリガー）
const HOUOUGA = "BS27-054" // アルティメット・ホウオウガ（緑のアルティメット・Lv3 1コア）
const BEETLE = "BS01-050" // ビートビートル（緑・コスト0・バニラ）

// 系統「極竜」のアルティメットはまだ data/cards に無いので、part1076 と同じ形で登録する
const KYOKURYU = (() => {
    const cond: IfCond = { count: { ownSpirits: { color: "red" } }, atLeast: 1 }
    CARD_DB.set("TEST-U-KYOKU", {
        ...getCard(RED),
        cardId: "TEST-U-KYOKU",
        type: "ultimate",
        family: ["極竜"],
        levels: [
            { level: 3, cores: 1, bp: 5000 },
            { level: 4, cores: 2, bp: 7000 },
        ],
        summonCondition: cond,
    } as never)
    return "TEST-U-KYOKU"
})()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RYUMAN).name === "リューマン・インフィニティ" && getCard(RYUMAN).type === "spirit", "RYUMAN")
    assert(getCard(HYDRA).name === "ツインネックハイドラ" && getCard(HYDRA).type === "spirit", "HYDRA")
    assert(getCard(ORIX).name === "リーディング・オリックス" && getCard(ORIX).type === "spirit", "ORIX")
    assert(getCard(JIDAI).name === "超天使パフエル" && getCard(JIDAI).type === "ultimate", "JIDAI")
    assert(getCard(SHINSEI).name === "アルティメット・ドラグサウルス" && getCard(SHINSEI).type === "ultimate", "SHINSEI")
    assert(getCard(KYOKURYU).family?.includes("極竜") && getCard(KYOKURYU).type === "ultimate", "KYOKURYU は極竜のアルティメット")
    assert(getCard(SEIRYUBI).name === "アルティメット・セイリュービ" && getCard(SEIRYUBI).type === "ultimate", "SEIRYUBI")
    assert(getCard(HOUOUGA).name === "アルティメット・ホウオウガ" && getCard(HOUOUGA).type === "ultimate", "HOUOUGA は緑のアルティメット")
}

function f1game(seed: string, trash: string[]): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "yellow" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.trashCards = [...trash]
    s.players.p1.deck = Array.from({ length: 40 }, () => RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED)
    return s
}
function putSpirit(s: GameState, pid: "p1" | "p2", id: string, cores = 1) {
    const inst = createInstance(id, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}
function summonUltFromHand(s: GameState, pid: "p1" | "p2") {
    const action: EffectAction = { type: "moveCards", from: "hand", dest: "summon", pay: "free", pick: { cardType: "ultimate" }, count: 1 }
    resolveAction(s, pid, null, action)
}

console.log("=== F1-1 BS28-003：次代のアルティメット召喚でトラッシュの2枚とも手札へ ===")
{
    const s = f1game("p1277-f1-1", [RYUMAN, RYUMAN])
    putSpirit(s, "p1", RED)
    s.players.p1.hand = [JIDAI]
    summonUltFromHand(s, "p1")
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === JIDAI), "次代のアルティメットが召喚された")
    assert(s.players.p1.hand.filter((c) => c === RYUMAN).length === 2, "トラッシュの2枚とも手札に戻る（Q4987）")
    assert(!s.players.p1.trashCards.includes(RYUMAN), "トラッシュに残らない")
}

console.log("=== F1-2 BS28-003：極竜のアルティメット召喚でも手札へ ===")
{
    const s = f1game("p1277-f1-2", [RYUMAN])
    putSpirit(s, "p1", RED)
    s.players.p1.hand = [KYOKURYU]
    summonUltFromHand(s, "p1")
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === KYOKURYU), "極竜のアルティメットが召喚された")
    assert(s.players.p1.hand.includes(RYUMAN), "トラッシュの1枚が手札に戻る")
    assert(!s.players.p1.trashCards.includes(RYUMAN), "トラッシュに残らない")
}

console.log("=== F1-3 BS28-003：新生のアルティメット召喚では戻らない ===")
{
    const s = f1game("p1277-f1-3", [RYUMAN])
    putSpirit(s, "p1", RED)
    s.players.p1.hand = [SHINSEI]
    summonUltFromHand(s, "p1")
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === SHINSEI), "新生的アルティメットが召喚された")
    assert(s.players.p1.trashCards.includes(RYUMAN), "トラッシュに残る")
    assert(!s.players.p1.hand.includes(RYUMAN), "手札に戻らない")
}

console.log("=== F1-4 BS28-003：相手のアルティメット召喚では戻らない ===")
{
    const s = f1game("p1277-f1-4", [RYUMAN])
    putSpirit(s, "p2", RED)
    s.players.p2.hand = [JIDAI]
    summonUltFromHand(s, "p2")
    assert(s.players.p2.field.ultimates.some((x) => x.cardId === JIDAI), "相手のアルティメットが召喚された")
    assert(s.players.p1.trashCards.includes(RYUMAN), "トラッシュに残る")
    assert(!s.players.p1.hand.includes(RYUMAN), "手札に戻らない")
}

console.log("=== F1-5 BS28-003：スピリットの召喚では戻らない ===")
{
    const s = f1game("p1277-f1-5", [RYUMAN])
    s.players.p1.hand = [RED]
    const spiritSummon: EffectAction = { type: "moveCards", from: "hand", dest: "summon", pay: "free", pick: { cardType: "spirit" }, count: 1 }
    resolveAction(s, "p1", null, spiritSummon)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RED), "スピリットが召喚された")
    assert(s.players.p1.trashCards.includes(RYUMAN), "トラッシュに残る")
    assert(!s.players.p1.hand.includes(RYUMAN), "手札に戻らない")
}

console.log("=== F1-6 BS28-046：バーストからの新生アルティメット召喚で手札へ ===")
{
    const s = f1game("p1277-f1-6", [HYDRA])
    putSpirit(s, "p1", RED)
    s.players.p1.burst = SHINSEI
    const burstSummon: EffectAction = { type: "summon", from: "burst" }
    resolveAction(s, "p1", null, burstSummon)
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === SHINSEI), "バーストから新生的アルティメットが召喚された")
    assert(s.players.p1.hand.includes(HYDRA), "トラッシュの1枚が手札に戻る")
    assert(!s.players.p1.trashCards.includes(HYDRA), "トラッシュに残らない")
}

console.log("=== F1-7 BS28-046：次代のアルティメット召喚では戻らない ===")
{
    const s = f1game("p1277-f1-7", [HYDRA])
    putSpirit(s, "p1", RED)
    s.players.p1.hand = [JIDAI]
    summonUltFromHand(s, "p1")
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === JIDAI), "次代のアルティメットが召喚された")
    assert(s.players.p1.trashCards.includes(HYDRA), "トラッシュに残る")
    assert(!s.players.p1.hand.includes(HYDRA), "手札に戻らない")
}

function f3game(seed: string, interactive: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    return s
}
function putOrix(s: GameState, cores: number) {
    const inst = createInstance(ORIX, s.turn, cores)
    s.players.p1.field.spirits.push(inst)
    return inst
}

console.log("=== F3-1 BS28-029 Lv2：白だけの場でアタックステップ終了後にドローステップを行う（非対話） ===")
{
    const s = f3game("p1277-f3-1", false)
    putOrix(s, 2)
    refreshLevelAsOverrides(s)
    const hand = s.players.p1.hand.length
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターンを終了できる")
    assert(s.players.p1.hand.length === hand + 1, "1枚ドローした")
    assert(!s.pendingChoice?.extraStepChoice, "選択待ちは出ない（fixedStep）")
    assert(s.turnPlayer === "p2", "ターンが相手へ移る")
}

console.log("=== F3-2 BS28-029 Lv2：白だけの場で対話でも選択なしにドローステップを行う ===")
{
    const s = f3game("p1277-f3-2", true)
    putOrix(s, 2)
    refreshLevelAsOverrides(s)
    const hand = s.players.p1.hand.length
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターンを終了できる")
    assert(s.players.p1.hand.length === hand + 1, "1枚ドローした")
    assert(!s.pendingChoice?.extraStepChoice, "選択待ちは出ない（fixedStep）")
    assert(s.turnPlayer === "p2", "ターンが相手へ移る")
}

console.log("=== F3-3 BS28-029 Lv2：赤／白の多色スピリットがいると発揮しない ===")
{
    const s = f3game("p1277-f3-3", true)
    putOrix(s, 2)
    const multi = createInstance(MULTI, s.turn, 1)
    s.players.p1.field.spirits.push(multi)
    refreshLevelAsOverrides(s)
    const hand = s.players.p1.hand.length
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターンを終了できる")
    assert(s.players.p1.hand.length === hand, "ドローは増えない")
    assert(!s.pendingChoice?.extraStepChoice, "選択も出ない")
    assert(s.turnPlayer === "p2", "ターンが相手へ移る")
}

console.log("=== F3-4 BS28-029 Lv1 では発揮しない ===")
{
    const s = f3game("p1277-f3-4", false)
    putOrix(s, 1)
    refreshLevelAsOverrides(s)
    const hand = s.players.p1.hand.length
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターンを終了できる")
    assert(s.players.p1.hand.length === hand, "ドローは増えない")
    assert(s.turnPlayer === "p2", "ターンが相手へ移る")
}

console.log("=== F3-5 BS28-029 Lv2：白だけの場でも「赤としても扱う」スピリットがいると発揮しない ===")
{
    const s = f3game("p1277-f3-5", false)
    putOrix(s, 2)
    const zani = createInstance(ZANIGAN, s.turn, 1)
    s.players.p1.field.spirits.push(zani)
    refreshLevelAsOverrides(s)
    assert(instColors(zani).includes("red") && instColors(zani).includes("white"), "ザニーガンは白でもあり赤でもある（colorAs が反映されている）")
    const hand = s.players.p1.hand.length
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターンを終了できる")
    assert(s.players.p1.hand.length === hand, "ドローは増えない")
    assert(s.turnPlayer === "p2", "ターンが相手へ移る")
}


function f15game(seed: string, interactive: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 0
    s.players.p2.reserve = 0
    s.players.p1.deck = Array.from({ length: 40 }, () => RED)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED)
    s.players.p1.hand[0] = SEIRYUBI
    s.players.p1.trashCores = 5
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    return s
}
function putUltimate(s: GameState, pid: "p1" | "p2", id: string, cores = 1) {
    const inst = createInstance(id, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function answerOption(s: GameState, pid: "p1" | "p2", option: string, paySources?: { instanceId: string; count: number }[]) {
    const err = act(s, pid, { type: "resolveChoice", option, ...(paySources ? { paySources } : {}) })
    assert(err === null, `「${option}」に答えられる（実際: ${String(err)}）`)
}

console.log("=== F15-1 BS28-X05：トラッシュのコア5個を全部リザーブに置き、リザーブから3個選んで召喚（Q19299） ===")
{
    const s = f15game("p1277-f15-1", true)
    putUltimate(s, "p1", HOUOUGA, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }) === null, "【烈神速】が通る")
    assert(s.pendingChoice?.distributeCores !== undefined, "コアの置き先の選択待ちが立つ")
    assert(!(s.pendingChoice?.options ?? []).some((o) => o.includes("このスピリット")), "置き先に召喚するカード自身は出ない")
    answerOption(s, "p1", "残り全部をリザーブに置く")
    assert(s.players.p1.reserve === 5, "トラッシュのコア5個が全部リザーブにある")
    assert((s.pendingChoice?.options ?? []).some((o) => o.startsWith("コア")), "置くコアの数の選択待ちが立つ（ステップ2）")
    answerOption(s, "p1", "コア3個（Lv4）")
    assert(s.pendingChoice === null, "選択がすべて解消した")
    const summoned = s.players.p1.field.ultimates.find((x) => x.cardId === SEIRYUBI)
    assert(summoned !== undefined && summoned.cores === 3, `セイリュービはコア3個で出る（実際: ${String(summoned?.cores)}）`)
    assert(summoned !== undefined && currentLevel(summoned).level === 4, `セイリュービは Lv4（実際: ${String(summoned === undefined ? undefined : currentLevel(summoned).level)}）`)
    assert(s.players.p1.reserve === 2, `リザーブに2個残る（実際: ${String(s.players.p1.reserve)}）`)
    assert(s.players.p1.trashCores === 0, "トラッシュのコアは使い切った")
    assert(!s.players.p1.hand.includes(SEIRYUBI), "手札からセイリュービが無くなった")
}

console.log("=== F15-2 BS28-X05：ほかの自分のスピリットのコアを移して召喚するカードに置ける（通常の召喚と同じ） ===")
{
    const s = f15game("p1277-f15-2", true)
    putUltimate(s, "p1", HOUOUGA, 1)
    const roku = putSpirit(s, "p1", RED, 4)
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }) === null, "【烈神速】が通る")
    answerOption(s, "p1", "残り全部をリザーブに置く")
    assert(s.players.p1.reserve === 5, "トラッシュのコア5個が全部リザーブにある")
    answerOption(s, "p1", "コア3個（Lv4）", [{ instanceId: roku.instanceId, count: 3 }])
    assert(s.pendingChoice === null, "選択がすべて解消した")
    const summoned = s.players.p1.field.ultimates.find((x) => x.cardId === SEIRYUBI)
    assert(summoned !== undefined && summoned.cores === 3, `セイリュービはコア3個で出る（実際: ${String(summoned?.cores)}）`)
    assert(roku.cores === 1, `ロクケラトプスに1個残る（実際: ${String(roku.cores)}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RED), "ロクケラトプスは場に残る")
    assert(s.players.p1.reserve === 5, `リザーブは5個のまま（実際: ${String(s.players.p1.reserve)}）`)
}

console.log("=== F15-3 BS28-X05：非対話は全部リザーブに置き、維持コアだけで召喚する ===")
{
    const s = f15game("p1277-f15-3", false)
    putUltimate(s, "p1", HOUOUGA, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }) === null, "【烈神速】が通る")
    assert(s.pendingChoice === null, "非対話では選択待ちを立てない")
    const summoned = s.players.p1.field.ultimates.find((x) => x.cardId === SEIRYUBI)
    assert(summoned !== undefined && summoned.cores === 1, `セイリュービは維持コア1個で出る（実際: ${String(summoned?.cores)}）`)
    assert(s.players.p1.reserve === 4, `リザーブに4個残る（実際: ${String(s.players.p1.reserve)}）`)
    assert(s.players.p1.trashCores === 0, "トラッシュのコアは使い切った")
}

console.log("=== F15-4 BS28-X05：緑のアルティメットがいなければ使えない（Q19300）・トラッシュのコア4個では使えない ===")
{
    const s = f15game("p1277-f15-4", false)
    putSpirit(s, "p1", BEETLE, 1)
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }) !== null, "緑スピリットだけでは召喚条件を満たさない")
    assert(!s.players.p1.field.ultimates.some((x) => x.cardId === SEIRYUBI), "セイリュービは出ない")
    const s2 = f15game("p1277-f15-4b", false)
    putUltimate(s2, "p1", HOUOUGA, 1)
    s2.players.p1.trashCores = 4
    assert(act(s2, "p1", { type: "summon", handIndex: 0, mode: { kind: "resshinsoku" } }) !== null, "トラッシュのコア4個では使えない")
}

console.log("すべてのチェックに合格しました 🎉（part1277）")
