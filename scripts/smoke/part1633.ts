// smoke パート1633（手札の破棄まわり：BS36-056 癸の爆獣グリズクラッシュ・BS39-012 乙巳の司祭アプス・BS36-XX01 白の起源龍メトロポリスタ）
// Q5928・Q5929・Q5970・Q5971・Q6229 の検証
import { fireQueuedDestroyBursts } from "../../server/src/logic/destroyedBursts"
import { assert, createGame, createInstance, handleAction, resolveAction } from "./helpers"

function makeState(interactive = false) {
    const s = createGame("smoke", { p1: "p1", p2: "p2" }, { p1: {}, p2: {} })
    s.interactiveTargets = interactive
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "life" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    s.players.p2.deck = ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "main"
    return s
}

console.log("=== 1. BS36-056 癸の爆獣グリズクラッシュ（freeSummonFromHandOnDiscarded by:ownEffect） ===")
{
    // 動く場面（Q5929）：自分の効果で手札から破棄されるとき、トラッシュのかわりに無償召喚し後続ドローも解決
    const s = makeState(false)
    s.players.p1.hand = ["BS36-056"]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "discard", from: "hand", side: "own", count: "all" },
            { type: "draw", count: 1 },
        ],
    }, undefined, ["blue"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS36-056"), "自分の効果で破棄された BS36-056 が無償召喚される")
    assert(!s.players.p1.trashCards.includes("BS36-056"), "トラッシュに残らない")
    assert(s.players.p1.hand.length === 1, "後続のドローも通常どおり解決する（Q5929）")
}
{
    // 動く場面（対話・複数枚 Q5928）：手札の BS36-056 を2枚同時に破棄→1枚目・2枚目それぞれ確認待ちが出て両方召喚できる
    const s = makeState(true)
    s.players.p1.hand = ["BS36-056", "BS36-056"]
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "own", count: "all" }, undefined, ["blue"], "spirit")
    assert(s.pendingChoice?.trashFreeSummon?.cardId === "BS36-056", "1枚目の召喚確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    if (s.pendingChoice?.kind === "option" && !s.pendingChoice.handFreeSummon && s.pendingChoice.options?.[0]) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
    }
    assert(s.pendingChoice?.handFreeSummon?.cardId === "BS36-056", "2枚目の召喚確認も続いて出る（Q5928）")
    handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" })
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0]) {
        handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] })
    }
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === "BS36-056").length === 2, "2枚とも無償召喚された（Q5928）")
}
{
    // 動かない場面：相手の効果で破棄されても BS36-056 は召喚できない（by:ownEffect 限定）
    const s = makeState(false)
    s.players.p1.hand = ["BS36-056"]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === "BS36-056"), "相手の効果で破棄された BS36-056 は召喚されない")
    assert(s.players.p1.trashCards.includes("BS36-056"), "そのままトラッシュに置かれる")
}
{
    // 既存移行確認：BS14-040（by:opponent）は相手のマジック効果での破棄でも召喚できる
    const s = makeState(false)
    s.players.p1.hand = ["BS14-040"]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["purple"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "BS14-040"), "BS14-040 は相手のマジック効果の破棄でも召喚できる")
}
{
    // Lv2 封印中アタック時：相手デッキ7枚破棄＋マジック破棄で最高コスト相手スピリット1体破壊
    const s = makeState(false)
    s.phase = "attack"
    const grizzly = createInstance("BS36-056", 1, 2) // Lv2
    s.players.p1.field.spirits.push(grizzly)
    const low = createInstance("BS01-001", 1, 1) // コスト0
    const high = createInstance("BS01-021", 1, 1) // コスト6
    s.players.p2.field.spirits.push(low, high)
    s.players.p2.deck = ["BS01-001", "BS01-001", "BS01-121", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    const err = handleAction(s, "p1", { type: "attack", instanceId: grizzly.instanceId })
    assert(err === null, `BS36-056 アタック成功 (err=${err})`)
    assert(s.players.p2.deck.length === 1, `相手デッキ7枚破棄 (deck=${s.players.p2.deck.length})`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === high.instanceId), "最高コストの相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === low.instanceId), "低コストの相手スピリットは残る")
}

console.log("=== 2. BS39-012 乙巳の司祭アプス（simultaneousHandDiscard：同時破棄＋コスト比較＋opponentHandReduced連携） ===")
{
    // 動く場面（対話・同時破棄）：お互いが選び終えてから同時に破棄→相手のコストが低いのでコア2以下破壊
    const s = makeState(true)
    s.players.p1.hand = ["BS39-012", "BS01-001", "BS01-021"] // index 1: コスト0, index 2: コスト6
    s.players.p2.hand = ["BS01-001", "BS01-021"] // index 0: コスト0, index 1: コスト6
    const oppSp = createInstance("BS01-001", 1, 2) // コア2個（破壊対象）
    const oppHeavy = createInstance("BS01-021", 1, 3) // コア3個（対象外）
    s.players.p2.field.spirits.push(oppSp, oppHeavy)

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS39-012 召喚成功 (err=${err})`)
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "まず自分が破棄する手札を選ぶ")
    // 自分がコスト6（BS01-021、残り手札の index 1）を選ぶ
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p2", "次に相手が破棄する手札を選ぶ")
    assert(s.players.p1.hand.length === 2 && s.players.p1.trashCards.length === 0, "相手が選ぶ時点では自分の手札はまだ破棄されていない（同時）")
    // 相手がコスト0（BS01-001、index 0）を選ぶ
    handleAction(s, "p2", { type: "resolveChoice", cardIndex: 0 })
    assert(s.pendingChoice === null, "両方選び終えて解決完了")
    assert(s.players.p1.trashCards.includes("BS01-021") && s.players.p2.trashCards.includes("BS01-001"), "お互いの選んだカードが同時にトラッシュへ置かれた")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手のコスト(0) < 自分のコスト(6) なのでコア2個以下の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppHeavy.instanceId), "コア3個の相手スピリットは破壊されない")
}
{
    // opponentHandReduced 連携：アタックステップ中の BS39-012 同時破棄でも queueHandReduced が通り BS39-X06 Lv3 が回復する
    const s = makeState(false)
    s.phase = "attack"
    const dog = createInstance("BS39-X06", 1, 4) // Lv3
    dog.isRested = true
    s.players.p1.field.spirits.push(dog)
    s.players.p1.hand = ["BS01-021"]
    s.players.p2.hand = ["BS01-001"]
    resolveAction(s, "p1", null, { type: "simultaneousHandDiscard" })
    fireQueuedDestroyBursts(s)
    assert(!dog.isRested, "simultaneousHandDiscard の相手手札破棄で BS39-X06 Lv3 が回復する")
}
{
    // 動かない場面①：相手のコストが自分と同値（6 vs 6）→ 破壊しない
    const s = makeState(false)
    s.players.p1.hand = ["BS39-012", "BS01-021"] // コスト6
    s.players.p2.hand = ["BS01-021"] // コスト6
    const oppSp = createInstance("BS01-001", 1, 1)
    s.players.p2.field.spirits.push(oppSp)
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "同コストでは破壊しない")
}
{
    // 動かない場面②（Q6229）：相手の手札が0枚で破棄できない → 破壊しない
    const s = makeState(false)
    s.players.p1.hand = ["BS39-012", "BS01-021"] // コスト6
    s.players.p2.hand = []
    const oppSp = createInstance("BS01-001", 1, 1)
    s.players.p2.field.spirits.push(oppSp)
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.trashCards.includes("BS01-021"), "自分の手札は破棄される")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手が破棄できなかったため破壊は発揮しない（Q6229）")
}

console.log("=== 3. BS36-XX01 白の起源龍メトロポリスタ（magicNegate：millSelfDeck:3＋alsoBurst:true） ===")
{
    // 動く場面①（相手ターン・マジック無効化・対話）
    const s = makeState(true)
    s.turnPlayer = "p2" // 相手のターン（p1 のメトロポリスタが有効）
    s.phase = "main"
    const metro = createInstance("BS36-XX01", 1, 1) // Lv1
    s.players.p1.field.spirits.push(metro)
    const p1Target = createInstance("BS01-001", 1, 1)
    s.players.p1.field.spirits.push(p1Target)
    s.players.p2.hand = ["BS01-121"] // フレイムダンス
    const deckBefore = s.players.p1.deck.length

    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(err === null, `相手マジック使用成功 (err=${err})`)
    assert(s.pendingChoice?.magicNegate?.source.from === "field" && s.pendingChoice.magicNegate.source.instanceId === metro.instanceId, "メトロポリスタの無効化確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "無効にする" })
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(s.players.p1.deck.length === deckBefore - 3, `自デッキを上から3枚破棄した (${deckBefore}→${s.players.p1.deck.length})`)
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === p1Target.instanceId), "マジック効果は無効になり破壊されない")
    assert(s.players.p2.trashCards.includes("BS01-121"), "無効にされたマジックはトラッシュに置かれる（Q5970）")
}
{
    // 動く場面②＋③（相手ターン・バースト無効化・対話＋同ターン中の2回目マジックには反応しないターン1回共有）
    const s = makeState(true)
    s.turnPlayer = "p2"
    s.phase = "main"
    const metro = createInstance("BS36-XX01", 1, 1)
    s.players.p1.field.spirits.push(metro)
    const p1Target = createInstance("BS01-001", 1, 1)
    s.players.p1.field.spirits.push(p1Target)
    s.players.p2.burst = "SD06-016" // 絶甲氷盾（自分のライフ減少後：ボイド→ライフ+1）
    s.players.p2.burstSet = true
    s.players.p2.hand = ["BS01-121"]
    const deckBefore = s.players.p1.deck.length
    const lifeBefore = s.players.p2.life

    // p2 のライフを減らして p2 のバーストを発動させる
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.pendingChoice?.burstActivate?.cardId === "SD06-016", "p2 のバースト発動確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: "発動する" })
    assert(s.pendingChoice?.burstNegate?.magicNegateSourceId === metro.instanceId, "メトロポリスタのバースト無効化確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "無効にする" })
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(s.players.p1.deck.length === deckBefore - 3, "バースト無効化で自デッキ上から3枚破棄")
    assert(s.players.p2.life === lifeBefore - 1, "バーストのライフ回復は無効になった")
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes("SD06-016"), "無効にされたバーストはトラッシュに置かれる（Q5970）")

    // 同じ相手ターンに p2 がマジックを使用 → ターン1回使用済みなので無効化確認は出ない
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: p1Target.instanceId })
    assert(s.pendingChoice === null, "ターン1回共有のため同ターン2回目のマジックには確認が出ない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === p1Target.instanceId), "2回目のマジックは通常どおり解決した")
}
{
    // 動かない場面①（COST_MODEL）：自分のデッキが2枚しかないときは無効化できない
    const s = makeState(true)
    s.turnPlayer = "p2"
    s.phase = "main"
    const metro = createInstance("BS36-XX01", 1, 1)
    s.players.p1.field.spirits.push(metro)
    const p1Target = createInstance("BS01-001", 1, 1)
    s.players.p1.field.spirits.push(p1Target)
    s.players.p1.deck = ["BS01-001", "BS01-001"] // 2枚のみ
    s.players.p2.hand = ["BS01-121"]

    handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: p1Target.instanceId })
    assert(s.pendingChoice === null, "デッキが3枚未満なので確認が出ない（COST_MODEL）")
    assert(s.players.p1.deck.length === 2, "デッキは破棄されない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === p1Target.instanceId), "マジックはそのまま解決した")
}
{
    // 動かない場面②：自分のターンでは相手マジックを無効化できない（turn:opponent 限定）
    const s = makeState(true)
    s.turnPlayer = "p1" // 自分のターン
    s.phase = "attack"
    const metro = createInstance("BS36-XX01", 1, 1)
    const atk = createInstance("BS01-001", 1, 1)
    s.players.p1.field.spirits.push(metro, atk)
    s.players.p2.hand = ["BS01-121"]

    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, targetInstanceId: atk.instanceId })
    assert(s.pendingChoice === null, "自分のターンでは無効化確認が出ない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === atk.instanceId), "相手フラッシュマジックは通常どおり解決した")
}

console.log("すべてのチェックに合格しました 🎉（part1633）")
