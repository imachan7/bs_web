// smoke パート1383（BS31 u21：F23 costIgnoringBraves の範囲形／F24 lastCost の種別絞り込み。issue #1167）
// 新しい部品（F23・F24）の場面だけを入れる（既存の部品だけの節は書かない）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BLAZE = "BS31-113" // 蒼激ブレイズ（青マジック・コスト4）
const HYDRO = "BS31-114" // ハイドロ曝龍（青マジック・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const COST3 = "BS01-008" // メタルバーン（スピリット・コスト3・効果なし）
const COST4 = "BS01-089" // デュアルキャノン・ベル（スピリット・コスト4・効果なし）
const COST5 = "BS01-016" // スケルトン・ジョウ（スピリット・コスト5）
const COST7 = "BS03-099" // 虎拳士タイガ（スピリット・コスト7）
const ULT4 = "BS24-072" // アルティメット・エンジュ（アルティメット・コスト4）
const BRAVE4 = "BS14-071" // トランプン（ブレイヴ・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BLAZE).name === "蒼激ブレイズ" && getCard(BLAZE).type === "magic", "113は蒼激ブレイズ")
    assert(getCard(HYDRO).name === "ハイドロ曝龍" && getCard(HYDRO).type === "magic", "114はハイドロ曝龍")
    assert(getCard(COST3).type === "spirit" && getCard(COST3).cost === 3, "COST3はコスト3のスピリット")
    assert(getCard(COST4).type === "spirit" && getCard(COST4).cost === 4, "COST4はコスト4のスピリット")
    assert(getCard(COST5).type === "spirit" && getCard(COST5).cost === 5, "COST5はコスト5のスピリット")
    assert(getCard(COST7).type === "spirit" && getCard(COST7).cost === 7, "COST7はコスト7のスピリット")
    assert(getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "ULT4はコスト4のアルティメット")
    assert(getCard(BRAVE4).type === "brave" && getCard(BRAVE4).cost === 4, "BRAVE4はコスト4のブレイヴ")
    // coverage の計測はデータに id を書き足すので、閉じ括弧まで比べない
    const e114 = getCard(HYDRO).effects.find((e) => e.id === "BS31-114-e1")
    assert(e114 !== undefined && JSON.stringify(e114).includes("\"costIgnoringBraves\":{\"max\":6"), "114-1は costIgnoringBraves の範囲形")
    const e113 = getCard(BLAZE).effects.find((e) => e.id === "BS31-113-e1")
    assert(e113 !== undefined && JSON.stringify(e113).includes("\"lastCost\":{\"kinds\":[\"spirit\"]"), "113-1は lastCost の種別絞り込み")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s, { zone: "reserve" })
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putCombined(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== F23-1. 動く場面（ホスト5＋ブレイヴ4の合体をコスト5として破壊） ===")
{
    const s = game("f23-1")
    const host = put(s, "p2", COST5, 1)
    putCombined(s, "p2", host, BRAVE4) // 合計コスト9、ブレイヴ0扱いで5
    s.players.p1.hand = [HYDRO]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `使用できる（実際: ${String(err)}）`)
    assert(!s.players.p2.field.spirits.includes(host), "合体スピリットが破壊される")
}

console.log("=== F23-2. 動く場面（ソウルコアで払えば最大3体） ===")
{
    const s = game("f23-2")
    const host = put(s, "p2", COST5, 1)
    putCombined(s, "p2", host, BRAVE4)
    put(s, "p2", COST3, 1)
    put(s, "p2", COST4, 1)
    s.players.p1.hand = [HYDRO]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコアで払って使用できる（実際: ${String(err)}）`)
    assert(s.players.p2.field.spirits.filter((i) => i.cardId !== BRAVE4).length === 0, "3体とも破壊される（ブレイヴはスピリット状態で残りうる）")
}

console.log("=== F23-3. 動かない場面（ソウルコアで払っていなければ1体だけ） ===")
{
    const s = game("f23-3")
    const host = put(s, "p2", COST5, 1)
    putCombined(s, "p2", host, BRAVE4)
    put(s, "p2", COST3, 1)
    put(s, "p2", COST4, 1)
    s.players.p1.hand = [HYDRO]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `使用できる（実際: ${String(err)}）`)
    assert(s.players.p2.field.spirits.filter((i) => i.cardId !== BRAVE4).length === 2, "破壊は1体だけ")
}

console.log("=== F23-4. 動かない場面（ホスト自体がコスト7なら候補0体で使用できない） ===")
{
    const s = game("f23-4")
    const host = put(s, "p2", COST7, 1)
    putCombined(s, "p2", host, BRAVE4) // ブレイヴ0扱いでも7で6以下に入らない
    s.players.p1.hand = [HYDRO]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "候補0体では使用できない")
    assert(s.players.p2.field.spirits.includes(host), "対象は破壊されない")
}

console.log("=== F24-1. 動く場面（コスト4とコスト3のスピリット2体で7枚破棄） ===")
{
    const s = game("f24-1")
    put(s, "p2", COST4, 1)
    put(s, "p2", COST3, 1)
    s.players.p1.hand = [BLAZE]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `使用できる（実際: ${String(err)}）`)
    assert(s.players.p2.field.spirits.length === 0, "2体とも破壊される")
    assert(s.players.p2.deck.length === 33, `相手デッキを7枚破棄する（実際: ${40 - s.players.p2.deck.length}枚）`)
}

console.log("=== F24-2. 動かない場面（アルティメットのコストは数えない） ===")
{
    const s = game("f24-2")
    put(s, "p2", ULT4, 1)
    put(s, "p2", COST3, 1)
    s.players.p1.hand = [BLAZE]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `使用できる（実際: ${String(err)}）`)
    assert(s.players.p2.field.ultimates.length === 0 && s.players.p2.field.spirits.length === 0, "アルティメットもスピリットも破壊される")
    assert(s.players.p2.deck.length === 37, `破棄はスピリットのコスト3ぶんだけ（実際: ${40 - s.players.p2.deck.length}枚）`)
}

console.log("=== F24-3. 動かない場面（候補0体では使用できない） ===")
{
    const s = game("f24-3")
    put(s, "p2", COST5, 1) // コスト4以下でない
    s.players.p1.hand = [BLAZE]
    const err = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err !== null, "候補0体では使用できない")
    assert(s.players.p2.deck.length === 40, "デッキ破棄は起きない")
}

summary()
console.log("すべてのチェックに合格しました 🎉（part1383）")
