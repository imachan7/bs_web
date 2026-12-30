// smoke パート2303（BSC34 unblock 単位：013-1 神海の召喚・013-3 ブロックの制限・019-1 バトル終了時のライフ・X06-3 ブロックされなかったとき）
import { act, assert, createGame, createInstance, declareBlock, handleAction, refreshLevelAsOverrides, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { effectiveBp } from "../../shared/rules"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { fireTrigger } from "../../server/src/logic/triggers"
import { attachBrave } from "../../server/src/logic/brave"
import { tryFreeSummonOnHandDiscard } from "../../server/src/logic/handFreeSummon"

const HANDLIS = "BSC34-013" // 神海賊剣士ハンドリス（青・コスト6・Lv2で3コア）
const SAMBURST = "BSC34-019" // 太陽神弓サンバースト（赤・コスト5以上に合体。神話ブレイヴ）
const SAGA = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（赤・神話ブレイヴ＝braveKind saga。013-3 の「神話ブレイヴ」はこれで置く）
const X06 = "BSC34-X06" // 神海賊龍皇ジークフリード・エナリオス（青・コスト7・名前に「神海」）
const ROKU = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// 前提：カードの機械確認。cardId は記憶で書かない
{
    assert(createInstance(HANDLIS, 1, 1).cardId === HANDLIS, "HANDLIS は作れる")
}

function base(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "endTurn" })
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 攻撃してブロック宣言まで進める。ブロッカーがいれば宣言し、宣言の結果（null＝成功）を返す
function attackAndBlock(s: GameState, attacker: CardInstance, blocker?: CardInstance): string | null {
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックを宣言する")
    act(s, "p2", { type: "pass" })
    if (blocker === undefined) return takeLifeAndResolve(s, "p2") // ブロックしない＝ライフで受ける
    return declareBlock(s, "p2", blocker.instanceId)
}

console.log("=== 013-1：カード名に「神海」を含む自分のスピリットの効果で破棄されたら、1コスト支払って召喚できる ===")
{
    const s = base("p2303-hand-ok")
    const x06 = put(s, "p1", X06, 1)
    s.players.p1.trashCards.push(HANDLIS)
    s.currentEffectSource = { pid: "p1", type: "spirit", cardId: X06, instanceId: x06.instanceId }
    const trash = s.players.p1.trashCores
    assert(tryFreeSummonOnHandDiscard(s, "p1", HANDLIS, "spirit", "p1") === true, "神海のスピリットの効果で破棄されたら召喚できる")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === HANDLIS), "ハンドリスが場に出る")
    assert(s.players.p1.trashCores === trash + 1, "1コスト支払ってリザーブのコアがトラッシュに置かれる（場に出たハンドリスのLv1コアは別）")
}

console.log("=== 013-1 の動かない場面：名前に神海を含まない／マジック／相手のスピリットの効果／リザーブ不足 ===")
{
    const s = base("p2303-hand-ng")
    const roku = put(s, "p1", ROKU, 1)
    s.players.p1.trashCards.push(HANDLIS)
    s.currentEffectSource = { pid: "p1", type: "spirit", cardId: ROKU, instanceId: roku.instanceId }
    assert(!tryFreeSummonOnHandDiscard(s, "p1", HANDLIS, "spirit", "p1"), "神海を含まないスピリットの効果では召喚できない")

    const magic = base("p2303-hand-magic")
    magic.players.p1.trashCards.push(HANDLIS)
    assert(!tryFreeSummonOnHandDiscard(magic, "p1", HANDLIS, "magic", "p1"), "マジックの効果では召喚できない")

    const opp = base("p2303-hand-opp")
    const oppX06 = put(opp, "p2", X06, 1)
    opp.players.p1.trashCards.push(HANDLIS)
    opp.currentEffectSource = { pid: "p2", type: "spirit", cardId: X06, instanceId: oppX06.instanceId }
    assert(!tryFreeSummonOnHandDiscard(opp, "p1", HANDLIS, "spirit", "p2"), "相手のスピリットの効果では召喚できない")

    const empty = base("p2303-hand-reserve")
    const x06 = put(empty, "p1", X06, 1)
    empty.players.p1.reserve = 0
    empty.players.p1.trashCards.push(HANDLIS)
    empty.currentEffectSource = { pid: "p1", type: "spirit", cardId: X06, instanceId: x06.instanceId }
    assert(!tryFreeSummonOnHandDiscard(empty, "p1", HANDLIS, "spirit", "p1"), "リザーブが足りなければ召喚できない")
}

console.log("=== 013-3：Lv2・神話ブレイヴがある間、コスト以下の相手のスピリットからブロックされない ===")
{
    const s = base("p2303-unblock-ok")
    const brave = put(s, "p1", SAGA, 1)
    const attacker = put(s, "p1", HANDLIS, 3)
    const blocker = put(s, "p2", ROKU, 1)
    assert(attackAndBlock(s, attacker, blocker) !== null, "神話ブレイヴがある間は、コスト1の相手のスピリットでブロックできない")
    assert(brave.cores === 1, "前提：ブレイヴは場にいる")
}

console.log("=== 013-3 の動く場面（対照）：神話ブレイヴがいなければブロックできる／Lv1では働かない／コスト7のスピリットはブロックできる ===")
{
    const s = base("p2303-unblock-no-saga")
    const attacker = put(s, "p1", HANDLIS, 3)
    const blocker = put(s, "p2", ROKU, 1)
    assert(attackAndBlock(s, attacker, blocker) === null, "神話ブレイヴがなければブロックできる")

    const lv1 = base("p2303-unblock-lv1")
    put(lv1, "p1", SAGA, 1)
    const a1 = put(lv1, "p1", HANDLIS, 1)
    const b1 = put(lv1, "p2", ROKU, 1)
    assert(attackAndBlock(lv1, a1, b1) === null, "Lv1では神話ブレイヴがあってもブロックできる")

    const big = base("p2303-unblock-cost7")
    put(big, "p1", SAGA, 1)
    const a7 = put(big, "p1", HANDLIS, 3)
    const x06 = put(big, "p2", X06, 1)
    assert(attackAndBlock(big, a7, x06) === null, "コスト7の相手のスピリットはブロックできる")
}

console.log("=== 019-1：合体中のアタックで、BP6000以下の相手のスピリットをバトルで破壊したら、バトル終了時に相手のライフ1個がリザーブへ（1ターン1回） ===")
{
    const s = base("p2303-saint-ok")
    const host = put(s, "p1", X06, 1)
    attachBrave(s, "p1", host, createInstance(SAMBURST, s.turn, 0))
    refreshLevelAsOverrides(s)
    const blocker = put(s, "p2", ROKU, 1)
    const life = s.players.p2.life
    const reserve = s.players.p2.reserve
    attackAndBlock(s, host, blocker)
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) act(s, s.priorityPlayer, { type: "pass" })
    assert(s.players.p2.life === life - 1, "バトル終了時に相手のライフが1個減る")
    assert(s.players.p2.reserve === reserve + 2, "ライフのコア1個が相手のリザーブへ（＋破壊されたロクケラトプスのコア1個）")
}

console.log("=== 019-1 の動かない場面：BP7000の相手のスピリットの破壊では起きない ===")
{
    const s = base("p2303-saint-ng")
    const host = put(s, "p1", X06, 1)
    attachBrave(s, "p1", host, createInstance(SAMBURST, s.turn, 0))
    refreshLevelAsOverrides(s)
    const blocker = put(s, "p2", X06, 1)
    const life = s.players.p2.life
    attackAndBlock(s, host, blocker)
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) act(s, s.priorityPlayer, { type: "pass" })
    assert(s.players.p2.life === life, "BP7000の相手のスピリットを破壊しても、ライフは減らない")
}

console.log("=== X06-3：「神海」を含む自分のスピリットがブロックされなかったとき、相手のデッキ上5枚が除外される（Lv2） ===")
{
    const s = base("p2303-unblocked-ok")
    const attacker = put(s, "p1", X06, 3)
    const deck = s.players.p2.deck.length
    attackAndBlock(s, attacker)
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) act(s, s.priorityPlayer, { type: "pass" })
    assert(s.players.p2.deck.length === deck - 5, "相手のデッキの上から5枚が除外される")
}

console.log("=== X06-3 の動かない場面：ブロックされた／Lv1 ===")
{
    const s = base("p2303-unblocked-blocked")
    const attacker = put(s, "p1", X06, 3)
    const blocker = put(s, "p2", ROKU, 1)
    const deck = s.players.p2.deck.length
    attackAndBlock(s, attacker, blocker)
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) act(s, s.priorityPlayer, { type: "pass" })
    assert(s.players.p2.deck.length === deck, "ブロックされたときは除外されない")

    const lv1 = base("p2303-unblocked-lv1")
    const a1 = put(lv1, "p1", X06, 1)
    const d1 = lv1.players.p2.deck.length
    attackAndBlock(lv1, a1)
    for (let i = 0; i < 6 && lv1.battle && !lv1.pendingChoice; i++) act(lv1, lv1.priorityPlayer, { type: "pass" })
    assert(lv1.players.p2.deck.length === d1, "Lv1では除外されない")
}

console.log("=== X06-3（対話）：本人の「ブロックされなかったとき」と順番を選び、2つとも解決してからライフが1回だけ減る ===")
{
    const TWILIGHT = "BS22-X08" // 夢幻の天剣トワイライト・ファンタジア（合体中：ブロックされなかったとき、自分のライフにコアを置く）
    const s = base("p2303-unblocked-order")
    const attacker = put(s, "p1", X06, 3)
    attachBrave(s, "p1", attacker, createInstance(TWILIGHT, s.turn, 0))
    refreshLevelAsOverrides(s)
    const deck = s.players.p2.deck.length
    const life = s.players.p2.life
    const symbols = instanceSymbolCount(attacker)
    const ownLife = s.players.p1.life
    s.interactiveTargets = true
    attackAndBlock(s, attacker)
    let ordered = false
    for (let i = 0; i < 20 && (s.battle || s.pendingChoice); i++) {
        const c = s.pendingChoice
        if (!c) {
            act(s, s.priorityPlayer, { type: "pass" })
            continue
        }
        if (/どれから解決/.test(c.prompt)) ordered = true
        const err = act(s, c.pid, { type: "resolveChoice", ...(c.kind === "option" ? { option: c.options![0]! } : c.kind === "target" ? { instanceId: c.candidates![0]! } : {}) })
        assert(err === null, `選択に答えられる：${c.prompt}`)
    }
    assert(ordered, "順番を選ぶ場面が出る")
    assert(s.players.p2.deck.length === deck - 5, `5枚だけ除外される（実=${deck - s.players.p2.deck.length}）`)
    assert(s.players.p1.life > ownLife, "合体中のブレイヴの効果も解決する")
    assert(s.players.p2.life === life - symbols, `ライフはシンボルの数だけ1回減る（実=${life - s.players.p2.life}・シンボル${symbols}）`)
}

console.log("=== X06-2：青1色の創界神ネクサスの数だけ、コスト8以下を破壊する（0なら何もしない・6色は数えない） ===")
for (const [gws, dead] of [[["BS45-X09", "BS47-X09"], 2], [["SD49-X04"], 0], [[], 0]] as const) {
    const s = base(`p2303-kourin-${gws.length}-${dead}`)
    const x06 = put(s, "p1", X06, 1)
    for (const g of gws) s.players.p1.field.grandwalkers.push(createInstance(g, s.turn, 0))
    for (let i = 0; i < 3; i++) put(s, "p2", ROKU, 1)
    fireTrigger(s, "p1", x06, "onKourin")
    assert(s.players.p2.field.spirits.length === 3 - dead, `青1色の創界神${dead}つ → ${dead}枚破壊（残り${s.players.p2.field.spirits.length}）`)
}

console.log("=== 019-2：【神技：4】は BP12000 以上だけを破壊する。コア3個では使えない ===")
for (const [cores, target, dead] of [[4, X06, true], [4, ROKU, false], [3, X06, false]] as const) {
    const s = base(`p2303-skill-${cores}-${target}`)
    const gw = createInstance("BS44-X07", s.turn, cores)
    s.players.p1.field.grandwalkers.push(gw)
    const brave = createInstance(SAMBURST, s.turn, 0)
    attachBrave(s, "p1", gw, brave)
    const foe = put(s, "p2", target, 5)
    const attacker = put(s, "p1", ROKU, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p2", { type: "pass" })
    const err = act(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC34-019-e2" })
    assert(!s.players.p2.field.spirits.includes(foe) === dead, `コア${cores}個・${target}（BP${effectiveBp(s, "p2", foe)}）：${dead ? "破壊する" : "破壊しない"}（${err ?? "使えた"}）`)
    if (dead) assert(gw.cores === 0, "コア4個をボイドに置いた")
}

console.log("=== X06-1《煌臨：青＆コスト4以上》：アタックステップに[ソウルコア]をトラッシュに置いて重ねる ===")
for (const [cardId, ok] of [[HANDLIS, true], [ROKU, false]] as const) {
    const s = base(`x06-kourin-${cardId}`)
    s.phase = "attack"
    const host = put(s, "p1", cardId, 1)
    s.players.p1.hand = [X06]
    s.players.p1.soulCore = { zone: "reserve" }
    act(s, "p1", { type: "attack", instanceId: put(s, "p1", ROKU, 1).instanceId })
    act(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert((err === null) === ok, `${ok ? "青のコスト6には煌臨できる" : "赤のコスト1には煌臨できない"}（${String(err)}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === X06) === ok && ((s.players.p1.soulCore.zone as string) === "trash") === ok, ok ? "重なり、[ソウルコア]がトラッシュに置かれる" : "場も[ソウルコア]も変わらない")
}

console.log("すべてのチェックに合格しました 🎉（part2303）")
