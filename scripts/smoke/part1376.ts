// smoke パート1376（BS31 u14 / F14・F15・N3：XX02-1 のコスト置換条件と手札限定の加算、
// XX02-3 のライフちょうど条件、X04-3 の手札戻し振り替えと順番選択）
import { effectiveCost, trashCardCostAs } from "../../shared/cost"
import { instBaseCost } from "../../shared/rules/level"
import { continuousEffectReaches } from "../../shared/rules/resistance"
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    destroyTargetsBatch,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { flushBounces, markBounce } from "../../server/src/logic/bounce"

const TIME_REWIND = "BS31-106" // タイムリワインド（白マジック・コスト3）
const DREAM_BUBBLE = "BS31-108" // ドリームバブル（白マジック・コスト4）
const MIGAWARI = "BS31-105" // 身代之術（緑マジック・コスト4）
const TOKIKAZE = "BS31-CP04" // 家臣武者トキカゼ（白・家臣/武装/機巧）
const KONGOU = "BS31-X04" // 大機巧武者コンゴウ（白・武装/機巧）
const CHROME = "BS31-XX02" // 六絶神 鉄壁のクロム・リゼルファー（白・絶晶神）
const SRC = "BS01-001" // ゴラドン（赤・コスト0・効果なし）
const A = "BS01-002" // ロクケラトプス（赤・コスト1）
const B = "BS01-005" // アイバーン（赤・コスト2）
const C = "BS01-008" // メタルバーン（赤・コスト3）
const MULTICOLOR = "BS05-X19" // 聖皇ジークフリーデン（赤/白）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TIME_REWIND).name === "タイムリワインド" && getCard(TIME_REWIND).type === "magic", "TIME_REWINDはタイムリワインド")
    assert(getCard(DREAM_BUBBLE).name === "ドリームバブル" && getCard(DREAM_BUBBLE).type === "magic", "DREAM_BUBBLEはドリームバブル")
    assert(getCard(MIGAWARI).name === "身代之術" && getCard(MIGAWARI).type === "magic", "MIGAWARIは身代之術")
    assert(getCard(TOKIKAZE).name === "家臣武者トキカゼ" && getCard(TOKIKAZE).family.includes("家臣"), "TOKIKAZEは家臣持ち")
    assert(getCard(KONGOU).name === "大機巧武者コンゴウ" && getCard(KONGOU).family.includes("機巧"), "KONGOUは機巧持ち")
    assert(getCard(CHROME).name === "六絶神 鉄壁のクロム・リゼルファー" && getCard(CHROME).cost === 0, "CHROMEは印刷コスト0")
    assert(getCard(SRC).name === "ゴラドン" && getCard(SRC).effects.length === 0, "SRCはゴラドン（効果なし）")
    assert(getCard(A).name === "ロクケラトプス" && getCard(B).name === "アイバーン" && getCard(C).name === "メタルバーン", "A/B/Cは赤のバニラ寄り")
    assert(getCard(MULTICOLOR).name === "聖皇ジークフリーデン" && getCard(MULTICOLOR).colors.includes("red") && getCard(MULTICOLOR).colors.includes("white"), "MULTICOLORは赤/白")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "NEXUSは燃えさかる戦場")
    const x04e4 = getCard(KONGOU).effects.find((e) => e.id === "BS31-X04-e4")
    assert(x04e4?.kind === "globalConstraint" && x04e4.constraint.type === "opponentBounceToDeckBottom", "X04-3はopponentBounceToDeckBottom")
    const xx02e1 = getCard(CHROME).effects.find((e) => e.id === "BS31-XX02-e1")
    assert(xx02e1?.kind === "costMod" && xx02e1.mode === "set" && xx02e1.zones?.join("/") === "hand/deck/trash", "XX02-1はhand/deck/trashのコスト置換")
    const xx02e3 = getCard(CHROME).effects.find((e) => e.id === "BS31-XX02-e3")
    assert(xx02e3?.kind === "constraintGrant" && typeof xx02e3.condition === "object" && "ownLifeExactly" in xx02e3.condition, "XX02-3はownLifeExactly条件")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => A)
    s.players.p2.deck = Array.from({ length: 40 }, () => A)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cores = 1) {
    const inst = createInstance(ULTIMATE, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId) {
    const inst = createInstance(NEXUS, s.turn, 0)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putKongou(s: GameState, cores = 3, soul = true) {
    const inst = put(s, "p1", KONGOU, cores)
    if (soul) {
        s.players.p1.soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    return inst
}

function withEffects(cardId: string, effects: unknown[], body: () => void): void {
    const c = getCard(cardId)
    const saved = c.effects
    c.effects = effects as typeof c.effects
    try {
        body()
    } finally {
        c.effects = saved
    }
}

console.log("=== 1. F14 動かない（自分の白スピリットだけ：XX02はコスト0） ===")
{
    const s = game("f14-white")
    put(s, "p1", TOKIKAZE, 1)
    assert(effectiveCost(s, "p1", getCard(CHROME)) === 0, "白だけなら手札のXX02はコスト0")
    assert((trashCardCostAs(s, "p1", getCard(CHROME)) ?? 0) === 0, "白だけならトラッシュのXX02もコスト0扱い")
}

console.log("=== 2. F14 動く（自分の赤スピリット：XX02はコスト8） ===")
{
    const s = game("f14-red")
    put(s, "p1", A, 1)
    assert(effectiveCost(s, "p1", getCard(CHROME)) === 8, "赤スピリットがいれば手札のXX02はコスト8")
    assert(trashCardCostAs(s, "p1", getCard(CHROME)) === 8, "赤スピリットがいればトラッシュのXX02もコスト8扱い")
}

console.log("=== 3. F14 動かない（自分の赤アルティメットだけ：XX02はコスト0） ===")
{
    const s = game("f14-ultimate")
    putUltimate(s, "p1", 1)
    assert(effectiveCost(s, "p1", getCard(CHROME)) === 0, "アルティメットは数えない")
}

console.log("=== 4. F14 動く（自分の白/赤多色スピリット：XX02はコスト8。Q5349） ===")
{
    const s = game("f14-multicolor")
    put(s, "p1", MULTICOLOR, 1)
    assert(effectiveCost(s, "p1", getCard(CHROME)) === 8, "白を含む多色でも赤を持つので数える")
}

console.log("=== 5. F14 動かない（場に出たXX02自身はコスト0扱い。Q5350） ===")
{
    const s = game("f14-field")
    put(s, "p1", A, 1)
    const chrome = put(s, "p1", CHROME, 1)
    assert(instBaseCost(chrome) === 0, "場のXX02は赤スピリットがいてもコスト0")
}

console.log("=== 6. F14 加算側（手札にあるマジックだけ-1、トラッシュから使うと下がらない） ===")
withEffects(TOKIKAZE, [{ id: "t1", kind: "costMod", levels: null, amount: -1, cardType: "magic", fromHandOnly: true }], () => {
    const s = game("f14-additive")
    put(s, "p1", TOKIKAZE, 1)
    assert(effectiveCost(s, "p1", getCard(TIME_REWIND)) === 1, "手札のタイムリワインドは軽減1と手札限定-1でコスト1")
    assert(effectiveCost(s, "p1", getCard(TIME_REWIND), false, [], false, true, false, "trash") === 2, "トラッシュから使うと手札限定-1は効かずコスト2")
})

console.log("=== 7. F15 動く（XX02 Lv2・ライフ1：自分と他の白スピリットが相手の効果を受けない） ===")
{
    const s = game("f15-life1")
    const chrome = put(s, "p1", CHROME, 3)
    const other = put(s, "p1", TOKIKAZE, 1)
    s.players.p1.life = 1
    const braveSource = { pid: "p2" as PlayerId, type: "brave" as const, colors: ["red" as const] }
    assert(!continuousEffectReaches(s, "p1", other, braveSource), "ライフ1では他の白スピリットが相手のブレイヴ効果を受けない")
    assert(!continuousEffectReaches(s, "p1", chrome, braveSource), "ライフ1ではXX02自身も相手のブレイヴ効果を受けない（Q5351）")
}

console.log("=== 8. F15 動かない（XX02 Lv2・ライフ2：相手の効果を受ける） ===")
{
    const s = game("f15-life2")
    const chrome = put(s, "p1", CHROME, 3)
    const other = put(s, "p1", TOKIKAZE, 1)
    s.players.p1.life = 2
    const braveSource = { pid: "p2" as PlayerId, type: "brave" as const, colors: ["red" as const] }
    assert(continuousEffectReaches(s, "p1", other, braveSource), "ライフ2では他の白スピリットが相手のブレイヴ効果を受ける")
    assert(continuousEffectReaches(s, "p1", chrome, braveSource), "ライフ2ではXX02自身も相手のブレイヴ効果を受ける")
}

console.log("=== 9. N3 動く（アタックステップ・X04 Lv2にソウルコア：相手スピリットはデッキの下） ===")
{
    const s = game("n3-basic")
    s.phase = "attack"
    const kongou = putKongou(s, 3, true)
    const target = put(s, "p2", B, 1)
    resolveAction(s, "p1", kongou, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, target.instanceId)
    assert(!s.players.p2.hand.includes(B), "手札には戻らない")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === B, "持ち主のデッキの一番下に戻る")
}

console.log("=== 10. N3 動く（相手自身の効果で戻る相手アルティメットもデッキの下） ===")
{
    const s = game("n3-own-effect")
    s.phase = "attack"
    s.turnPlayer = "p2"
    putKongou(s, 3, true)
    const target = putUltimate(s, "p2", 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", side: "own", count: 1, filter: { kinds: ["ultimate"] } }, target.instanceId)
    assert(!s.players.p2.hand.includes(ULTIMATE), "手札には戻らない")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === ULTIMATE, "原因を問わずデッキの一番下に戻る")
}

console.log("=== 11. N3 動かない（メインステップ／ソウルコアなし／X04 Lv1／自分のスピリット／ネクサス） ===")
{
    const cases: { name: string; setup: (s: GameState) => void }[] = [
        { name: "メインステップ", setup: (s) => { s.phase = "main"; putKongou(s, 3, true) } },
        { name: "ソウルコアなし", setup: (s) => { s.phase = "attack"; putKongou(s, 3, false) } },
        { name: "X04 Lv1", setup: (s) => { s.phase = "attack"; putKongou(s, 1, true) } },
    ]
    for (const c of cases) {
        const s = game("n3-off-" + c.name)
        c.setup(s)
        const target = put(s, "p2", B, 1)
        resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, target.instanceId)
        assert(s.players.p2.hand.includes(B), `${c.name}では手札に戻る`)
    }
    {
        const s = game("n3-off-own")
        s.phase = "attack"
        putKongou(s, 3, true)
        const target = put(s, "p1", TOKIKAZE, 1)
        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, target.instanceId)
        assert(s.players.p1.hand.includes(TOKIKAZE), "X04の持ち主のスピリットは手札に戻る")
    }
    {
        const s = game("n3-off-nexus")
        s.phase = "attack"
        putKongou(s, 3, true)
        const target = putNexus(s, "p2")
        resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1, nexus: "only" }, target.instanceId)
        assert(s.players.p2.hand.includes(NEXUS), "ネクサスは手札に戻る")
    }
}

console.log("=== 12. N3 順番選択（誘発より前に聞き、選んだ順でデッキの下へ） ===")
withEffects(B, [
    { id: "w1", kind: "fieldEvent", levels: null, event: "ownSpiritReturned", action: { type: "draw", count: 1 } },
    { id: "w2", kind: "fieldEvent", levels: null, event: "ownSpiritReturnedToHand", action: { type: "draw", count: 1 } },
], () => {
    const s = game("n3-order", true)
    s.phase = "attack"
    const kongou = putKongou(s, 3, true)
    const first = put(s, "p2", A, 1)
    put(s, "p2", B, 1)
    const second = put(s, "p2", C, 1)
    resolveAction(s, "p1", kongou, { type: "return", to: "hand", count: 2, filter: { kinds: ["spirit"] } })
    assert(s.pendingChoice?.pid === "p1", "まず戻す対象を選ぶ")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: first.instanceId }) === null, "1体目を選ぶ")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: second.instanceId }) === null, "2体目を選ぶ")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice?.prompt ?? "").includes("デッキの下に戻す順番"), "次にデッキの下へ戻す順番を聞く")
    assert(s.players.p2.hand.length === 0, "順番選択の時点では戻ったときの誘発はまだ解決していない")
    assert(act(s, "p1", { type: "resolveChoice", order: [second.instanceId, first.instanceId] }) === null, "後から選んだ1体を先に戻す順を1回で送る")
    assert(s.pendingChoice === null, "順番選択後に待ちが消える")
    assert(s.players.p2.deck.slice(-2).join("/") === `${C}/${A}`, "選んだ順でデッキの下に入る")
    assert(s.players.p2.hand.length === 2, "戻ったときの誘発が2体分解決し、手札に戻ったときの誘発は起きない")
})

console.log("=== 13. N3 破壊グループ（確認の後に順番を聞き、選んだ順でデッキの下へ） ===")
{
    const s = game("n3-destroyed-group", true)
    const first = put(s, "p2", B, 1)
    const second = put(s, "p2", C, 1)
    const foe = put(s, "p1", A, 1)
    s.players.p2.hand = [MIGAWARI]
    s.turnPlayer = "p2"
    assert(act(s, "p2", { type: "castMagic", handIndex: 0, timing: "main", paySoulCoreFromReserve: true }) === null, "身代之術をメインで使用できる")
    s.phase = "attack"
    s.turnPlayer = "p1"
    putKongou(s, 3, true)
    destroyTargetsBatch(s, "p1", [
        { pid: "p2", instanceId: first.instanceId },
        { pid: "p2", instanceId: second.instanceId },
    ])
    assert(s.pendingChoice?.pid === "p2", "まず疲労させる相手スピリットを選ぶ")
    assert(act(s, "p2", { type: "resolveChoice", instanceId: foe.instanceId }) === null, "疲労対象を選ぶ")
    assert(s.pendingChoice?.pid === "p2" && (s.pendingChoice?.prompt ?? "").includes("デッキの下に戻す順番"), "次にデッキの下へ戻す順番を聞く")
    assert(act(s, "p2", { type: "resolveChoice", order: [second.instanceId, first.instanceId] }) === null, "後ろの1体を先に戻す順を1回で送る")
    assert(s.pendingChoice === null, "順番選択後に待ちが消える")
    assert(foe.isRested, "相手のスピリット1体が疲労する")
    assert(!s.players.p2.hand.includes(B) && !s.players.p2.hand.includes(C), "破壊されたスピリットは手札に戻らない")
    assert(s.players.p2.deck.slice(-2).join("/") === `${C}/${B}`, "選んだ順でデッキの下に入る")
}

console.log("=== 14. N3 復活 toHand（破壊される代わりに手札へ戻る分もデッキの下） ===")
withEffects(SRC, [{ id: "t1", kind: "reviveOnDestroy", levels: null, scope: "ownAll", filter: { nameContains: ["ロク"] }, when: {}, revived: { toHand: true } }], () => {
    const s = game("n3-revive-to-hand")
    s.phase = "attack"
    putKongou(s, 3, true)
    put(s, "p2", SRC, 1)
    const target = put(s, "p2", A, 2)
    destroySpirit(s, "p2", target.instanceId, "destroy")
    assert(!s.players.p2.hand.includes(A), "手札には戻らない")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === A, "デッキの一番下に戻る")
})

console.log("=== 15. N3 復活の行き先選択（手札側はデッキの下、デッキの上はそのまま） ===")
withEffects(SRC, [{ id: "t1", kind: "reviveOnDestroy", levels: null, scope: "ownAll", filter: { nameContains: ["ロク"] }, when: {}, revived: { handOrDeckTop: true } }], () => {
    for (const pick of ["デッキの下に置く", "デッキの上に置く"] as const) {
        const s = game("n3-revive-destination-" + pick, true)
        s.phase = "attack"
        putKongou(s, 3, true)
        put(s, "p2", SRC, 1)
        const target = put(s, "p2", A, 2)
        destroySpirit(s, "p2", target.instanceId, "destroy")
        handleAction(s, "p1", { type: "nextPhase" })
        assert(s.pendingChoice?.pid === "p2" && (s.pendingChoice?.options ?? []).join("/") === "デッキの下に置く/デッキの上に置く", `${pick}：行き先の選択肢が振り替え後の形になる`)
        handleAction(s, "p2", { type: "resolveChoice", option: pick })
        assert(s.pendingChoice === null, `${pick}：選択後に待ちが消える`)
        if (pick === "デッキの下に置く") {
            assert(s.players.p2.deck[s.players.p2.deck.length - 1] === A && !s.players.p2.hand.includes(A), "デッキの一番下に戻る")
        } else {
            assert(s.players.p2.deck[0] === A && !s.players.p2.hand.includes(A), "デッキの上を選べばそのまま上に行く")
        }
    }
})

console.log("=== 16. N3 と BS13-079 の重なり（後から発揮するX04-3が優先しデッキの下） ===")
{
    const s = game("n3-vanishing-day")
    s.phase = "attack"
    putKongou(s, 3, true)
    resolveAction(s, "p1", null, { type: "timedEffect", content: [{ type: "playerRule", rule: { type: "bounceToDeckTopForPid" } }], duration: "turn", side: "own" })
    const target = put(s, "p2", B, 1)
    resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, target.instanceId)
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === B, "ヴァニシングデイと重なっても持ち主のデッキの一番下に戻る")
    assert(s.players.p2.deck[0] !== B, "デッキの上には戻らない")
    assert(!s.players.p2.hand.includes(B), "手札には戻らない")
}

console.log("=== 17. 支払い方で使用可否が変わる（106-2・108-1） ===")
{
    const s = game("pay-106-no-soul")
    const own = put(s, "p1", TOKIKAZE, 1)
    own.isRested = true
    s.players.p1.hand = [TIME_REWIND]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "106はソウルコアを使わなければフラッシュで使用できない")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true }) === null, "106はソウルコアを使えばフラッシュで使用できる")
    assert(!own.isRested, "106で自分のスピリットが回復する")
}
{
    const s = game("pay-108-ultimate")
    putUltimate(s, "p2", 1)
    s.players.p1.hand = [DREAM_BUBBLE]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "108は相手アルティメットだけならソウルコアなしで使用できない")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true }) === null, "108はソウルコアを使えば相手アルティメットにも使用できる")
    assert(s.players.p2.hand.includes(ULTIMATE), "108で相手アルティメットが手札に戻る")
}

console.log("=== 18. N3 順番選択（別の選択待ちが立っていたら、答えた後に順番を聞く） ===")
{
    const s = game("n3-order-after-choice", true)
    s.phase = "attack"
    putKongou(s, 3, true)
    const first = put(s, "p2", A, 1)
    const second = put(s, "p2", B, 1)
    // 戻す効果の使用者（p1）の効果で2体が振り替え待機に入り、流す時点で別の選択待ちが立っている状態
    s.currentEffectSource = { pid: "p1" }
    markBounce(s, "p2", first, "hand")
    markBounce(s, "p2", second, "hand")
    delete s.currentEffectSource
    s.pendingChoice = { pid: "p1", kind: "option", prompt: "別の選択", candidates: [], options: ["進める"], optional: false, action: { type: "noop" }, selfInstanceId: null }
    flushBounces(s)
    assert(s.pendingChoice?.prompt === "別の選択", "別の選択待ちを上書きしない")
    assert(s.players.p2.field.spirits.includes(first) && s.players.p2.field.spirits.includes(second), "順番を聞く前にデッキへ移さない")
    assert(act(s, "p1", { type: "resolveChoice", option: "進める" }) === null, "別の選択に答える")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice?.prompt ?? "").includes("デッキの下に戻す順番"), "答えた後に順番を聞く")
    assert(act(s, "p1", { type: "resolveChoice", order: [second.instanceId, first.instanceId] }) === null, "後ろの1体を先に戻す順を1回で送る")
    assert(s.pendingChoice === null, "順番選択後に待ちが消える")
    assert(s.players.p2.deck.slice(-2).join("/") === `${B}/${A}`, "選んだ順でデッキの下に入る")
}

console.log("すべてのチェックに合格しました 🎉（part1376）")
