// smoke パート1613（【強奪】：BS39-X06 戌の十二神皇グリードッグ・BS39-065 No.41 サポートセレブレーション）
// Q6299〜Q6304・Q22783 の検証
import { fireQueuedDestroyBursts } from "../../server/src/logic/destroyedBursts"
import { assert, createGame, createInstance, getCard, handleAction, resolveAction } from "./helpers"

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
    s.players.p1.deck = ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    s.players.p2.deck = ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "attack"
    return s
}

console.log("=== 1. BS39-X06 【強奪】対話：全公開→マジック1枚破棄→メイン/フラッシュ選択発揮（Q6299） ===")
{
    const s = makeState(true)
    const dog = createInstance("BS39-X06", 1, 1) // Lv1
    s.players.p1.field.spirits.push(dog)
    s.players.p2.hand = ["BS01-001", "SD02-017"] // スピリット + ストロングドロー（メイン＆フラッシュ）

    const err = handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId })
    assert(err === null, `アタック成功 (err=${err})`)
    // 公開ゾーンに相手の手札すべてが移り、選べるのはマジック(index 1)だけ
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", `手札公開のカード選択が出る (kind=${s.pendingChoice?.kind}, zone=${s.pendingChoice?.cardZone})`)
    assert(s.revealedCards?.cardIds.length === 2, `相手手札2枚すべてが公開されている (${s.revealedCards?.cardIds.length})`)
    assert(s.pendingChoice?.cardIndices?.length === 1 && s.pendingChoice.cardIndices[0] === 1, `選べるのはマジック1枚だけ (${JSON.stringify(s.pendingChoice?.cardIndices)})`)

    // マジック(index 1)を選んで破棄 → メイン/フラッシュ/発揮しない の選択肢が出る
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === "BS01-001", `残りのスピリットが相手手札に戻った (${JSON.stringify(s.players.p2.hand)})`)
    assert(s.players.p2.trashCards.includes("SD02-017"), "SD02-017 が相手トラッシュに破棄された")
    assert(s.pendingChoice?.kind === "option", `メイン/フラッシュ選択が出る (kind=${s.pendingChoice?.kind})`)
    assert(
        Boolean(
            s.pendingChoice?.options?.includes("メイン効果を発揮する") &&
                s.pendingChoice?.options?.includes("フラッシュ効果を発揮する") &&
                s.pendingChoice?.options?.includes("発揮しない"),
        ),
        `選択肢が揃っている (${JSON.stringify(s.pendingChoice?.options)})`,
    )

    // メイン効果（3枚ドロー後2枚破棄）を選択
    handleAction(s, "p1", { type: "resolveChoice", option: "メイン効果を発揮する" })
    // 3枚引いたあと手札2枚破棄の選択（2回）
    assert(s.players.p1.hand.length === 3, `3枚ドローした (hand=${s.players.p1.hand.length})`)
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.players.p1.hand.length === 1, `2枚破棄して手札1枚になった (hand=${s.players.p1.hand.length})`)
    assert(s.players.p2.trashCards.includes("SD02-017"), "SD02-017 は相手トラッシュに残ったまま")
}

console.log("=== 2. BS39-X06 【強奪】色の耐性（Q6303：赤マジックは【装甲：赤】に防がれる） ===")
{
    const s = makeState(false)
    const dog = createInstance("BS39-X06", 1, 1)
    s.players.p1.field.spirits.push(dog)
    const armored = createInstance("BS02-040", 1, 1) // BP1000 【装甲：赤】
    const plain = createInstance("BS01-001", 1, 1) // BP1000 耐性なし
    s.players.p2.field.spirits.push(armored, plain)
    s.players.p2.hand = ["BS01-121"] // フレイムダンス（赤フラッシュ：BP4000以下1体破壊）

    handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === armored.instanceId), "【装甲：赤】持ちは赤マジックの強奪効果で破壊されない（Q6303）")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === plain.instanceId), "耐性のないスピリットは破壊された")
}

console.log("=== 3. BS39-X06 【強奪】トラッシュから移動しない（Q6304：placeSelfOnField が置かれない） ===")
{
    const s = makeState(false)
    const dog = createInstance("BS39-X06", 1, 1)
    s.players.p1.field.spirits.push(dog)
    s.players.p1.trashCards = ["BS19-099"] // 自分トラッシュに同名があっても引き出されないこと
    s.players.p2.hand = ["BS19-099"] // メイン：placeSelfOnField

    handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId })
    assert(s.players.p2.trashCards.includes("BS19-099"), "BS19-099 は相手トラッシュに破棄されたまま")
    assert(s.players.p1.field.magics.length === 0, `フィールドに置かれない（Q6304）(magics=${s.players.p1.field.magics.length})`)
    assert(s.players.p1.trashCards.includes("BS19-099"), "自分トラッシュの同名カードも移動していない")
}

console.log("=== 4. BS39-X06 【強奪】トラッシュのカード効果無効（Q6300：破棄はするが効果は発揮できない） ===")
{
    const s = makeState(false)
    const dog = createInstance("BS39-X06", 1, 1)
    s.players.p1.field.spirits.push(dog)
    const freezer = createInstance("BS34-055", 1, 1) // trashFrozen
    s.players.p2.field.spirits.push(freezer)
    s.players.p2.hand = ["SD02-017"]
    const p1DeckBefore = s.players.p1.deck.length

    handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId })
    assert(s.players.p2.trashCards.includes("SD02-017"), "マジックカード自体は破棄される")
    assert(s.players.p1.deck.length === p1DeckBefore && s.players.p1.hand.length === 0, `trashFrozen 下では効果を発揮しない（Q6300）(deck=${s.players.p1.deck.length}, hand=${s.players.p1.hand.length})`)
}

console.log("=== 5. BS39-X06 【強奪】非封印時は発揮しない／ブロック時は発揮する ===")
{
    const s = makeState(false)
    s.players.p1.soulCore = { zone: "reserve" }
    const dog = createInstance("BS39-X06", 1, 1)
    s.players.p1.field.spirits.push(dog)
    s.players.p2.hand = ["SD02-017"]

    handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId })
    assert(s.players.p2.hand.includes("SD02-017"), "非封印時は【強奪】が発揮せず相手マジックが残る")
}
{
    const s = makeState(false)
    s.turnPlayer = "p2"
    const dog = createInstance("BS39-X06", 1, 1) // p1 側、封印中
    s.players.p1.field.spirits.push(dog)
    const atk = createInstance("BS01-001", 1, 1)
    s.players.p2.field.spirits.push(atk)
    s.players.p2.hand = ["SD02-017"]

    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "block", instanceId: dog.instanceId })
    assert(err === null, `ブロック成功 (err=${err})`)
    assert(s.players.p2.trashCards.includes("SD02-017"), "ブロック時にも【強奪】が発揮して相手マジックを破棄した")
}

console.log("=== 6. BS39-065 No.41 サポートセレブレーション Lv2 godatsuAllowAccel（Q22783） ===")
{
    // 動く場面：Lv2 + 封印時 + アタックステップ → メイン【アクセル】持ちスピリットを選べて発揮し、手元へ行かずトラッシュに残る
    const s = makeState(true)
    const dog = createInstance("BS39-X06", 1, 1)
    const nexus = createInstance("BS39-065", 1, 1) // Lv2 (コア1)
    s.players.p1.field.spirits.push(dog)
    s.players.p1.field.nexuses.push(nexus)
    s.players.p2.hand = ["BS37-039", "BS01-001"] // メイン【アクセル】持ちスピリット + 通常スピリット

    handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "reveal", "相手手札公開の選択が出る")
    assert(s.pendingChoice?.cardIndices?.length === 1 && s.pendingChoice.cardIndices[0] === 0, `【アクセル】持ちスピリットだけ選べる (${JSON.stringify(s.pendingChoice?.cardIndices)})`)

    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    assert(s.players.p2.trashCards.includes("BS37-039"), "BS37-039 が相手トラッシュへ破棄された")
    assert(s.pendingChoice?.kind === "option" && Boolean(s.pendingChoice.options?.[0]?.includes("アクセル")), `【アクセル】発揮の選択肢が出る (${JSON.stringify(s.pendingChoice?.options)})`)

    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // BS37-039 メイン【アクセル】：デッキ上2枚オープン（機人なし→デッキ下に戻す）
    // 対話モードなのでデッキ下へ戻す順番選択が出る場合は解決
    let guard = 0
    while (s.pendingChoice && guard++ < 5) {
        if (s.pendingChoice.orderPick) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", order: [...s.pendingChoice.orderPick.keys] })
        else if (s.pendingChoice.kind === "card") handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", cardIndex: s.pendingChoice.cardIndices?.[0] ?? 0 })
        else {
            const opt = s.pendingChoice.options?.[0]
            handleAction(s, s.pendingChoice.pid, opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
        }
    }
    assert(s.players.p1.deck.length === deckBefore, "オープン後に残り2枚がデッキ下に戻った")
    assert(s.players.p1.tegamoto.length === 0 && s.players.p2.tegamoto.length === 0, "BS37-039 は手元に移動しない（トラッシュから移動しない）")
    assert(s.players.p2.trashCards.includes("BS37-039"), "BS37-039 は相手トラッシュに残っている")
}
{
    // 動かない場面：Lv1（コア0）ではスピリットを選べない
    const s = makeState(false)
    const dog = createInstance("BS39-X06", 1, 1)
    const nexus = createInstance("BS39-065", 1, 0) // Lv1 (コア0)
    s.players.p1.field.spirits.push(dog)
    s.players.p1.field.nexuses.push(nexus)
    s.players.p2.hand = ["BS37-039"]

    handleAction(s, "p1", { type: "attack", instanceId: dog.instanceId })
    assert(s.players.p2.hand.includes("BS37-039"), "BS39-065 が Lv1 のときはスピリットを選べず手札に残る")
    assert(s.players.p2.trashCards.length === 0, "トラッシュは増えない")
}
{
    // BS39-065-e1：相手の合体スピリットがアタックしたとき1ドロー→手札1枚破棄
    const s = makeState(false)
    s.turnPlayer = "p2"
    const nexus = createInstance("BS39-065", 1, 0) // Lv1
    s.players.p1.field.nexuses.push(nexus)
    const host = createInstance("BS01-021", 1, 1) // コスト6（BS10-068 の合体条件：コスト4以上を満たす）
    const brave = createInstance("BS10-068", 1, 0) // ブレイヴ
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players.p2.field.spirits.push(host)
    s.players.p2.field.combinedBraves.push(brave)
    const p1DeckBefore = s.players.p1.deck.length

    const atkErr = handleAction(s, "p2", { type: "attack", instanceId: host.instanceId })
    assert(atkErr === null, `合体スピリットアタック成功 (err=${atkErr})`)
    assert(s.players.p1.deck.length === p1DeckBefore - 1, `1枚ドローした (deck=${s.players.p1.deck.length})`)
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.hand.length === 0, `ドローしたあと手札1枚を破棄した (trash=${s.players.p1.trashCards.length}, hand=${s.players.p1.hand.length})`)
}

console.log("=== 7. BS39-X06 Lv3 opponentHandReduced（Q6301・Q6302・ターン3回上限・不発条件） ===")
{
    const s = makeState(false)
    const dog = createInstance("BS39-X06", 1, 4) // Lv3 (コア4)
    dog.isRested = true
    s.players.p1.field.spirits.push(dog)
    s.players.p2.hand = ["BS01-121", "BS01-001", "BS01-001", "BS01-001"]

    // 1回目：相手の手札を1枚破棄 → 回復
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    fireQueuedDestroyBursts(s)
    assert(!dog.isRested, "1回目：相手手札破棄で BS39-X06（神皇）が回復する")

    // 2回目（Q6302）：相手が3枚ドロー後2枚破棄（結果的に手札は+1枚だが離れたので発火）→ 回復
    dog.isRested = true
    const handBefore = s.players.p2.hand.length
    const strongDrawMain = getCard("SD02-017").effects.find((e) => e.kind === "magic" && e.timing === "main")
    assert(strongDrawMain !== undefined && strongDrawMain.kind === "magic", "ストロングドローのメイン効果あり")
    if (strongDrawMain && strongDrawMain.kind === "magic") resolveAction(s, "p2", null, strongDrawMain.action)
    fireQueuedDestroyBursts(s)
    assert(s.players.p2.hand.length === handBefore + 1, `手札枚数は結果的に増えている (${handBefore}→${s.players.p2.hand.length})`)
    assert(!dog.isRested, "2回目（Q6302）：ドロー後に破棄して結果的に減っていなくても回復する")

    // 3回目（Q6301）：相手が手札からマジックを使用 → 回復
    dog.isRested = true
    const magicIdx = s.players.p2.hand.indexOf("BS01-121")
    assert(magicIdx !== -1, "相手手札に BS01-121 がある")
    // バトルを作って相手がフラッシュマジックを使用できるようにする
    const atk = createInstance("BS01-001", 1, 1)
    s.players.p1.field.spirits.push(atk)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    const castErr = handleAction(s, "p2", { type: "castMagic", handIndex: magicIdx })
    assert(castErr === null, `マジック使用成功 (err=${castErr})`)
    assert(!dog.isRested, "3回目（Q6301）：相手が手札からマジックを使用したときも回復する")

    // 4回目（ターン3回上限）：同じターン4回目の手札減少では回復しない
    dog.isRested = true
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    fireQueuedDestroyBursts(s)
    assert(dog.isRested, "4回目：ターン3回上限を超えたので回復しない")
}
{
    // 動かない場面：メインステップでは発揮しない
    const s = makeState(false)
    s.phase = "main"
    const dog = createInstance("BS39-X06", 1, 4) // Lv3
    dog.isRested = true
    s.players.p1.field.spirits.push(dog)
    s.players.p2.hand = ["BS01-001"]
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    fireQueuedDestroyBursts(s)
    assert(dog.isRested, "メインステップでは opponentHandReduced が発揮しない")
}
{
    // 動かない場面：Lv2 では発揮しない
    const s = makeState(false)
    const dog = createInstance("BS39-X06", 1, 2) // Lv2
    dog.isRested = true
    s.players.p1.field.spirits.push(dog)
    s.players.p2.hand = ["BS01-001"]
    resolveAction(s, "p1", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    fireQueuedDestroyBursts(s)
    assert(dog.isRested, "Lv2 では BS39-X06 Lv3 の opponentHandReduced が発揮しない")
}

console.log("=== 8. BS39-X06 Lv3 対話：対象選択で中断するマジック使用後にも回復が発揮する（Q6301） ===")
{
    const s = makeState(true)
    const dog = createInstance("BS39-X06", 1, 4) // Lv3（BP12000）
    dog.isRested = true
    const sp1 = createInstance("BS01-001", 1, 1) // BP1000（破壊対象1）
    const sp2 = createInstance("BS01-001", 1, 1) // BP1000（破壊対象2）
    s.players.p1.field.spirits.push(dog, sp1, sp2)
    s.players.p2.hand = ["BS01-121"] // フレイムダンス（フラッシュ：BP4000以下の相手スピリット1体破壊）

    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(atkErr === null, `アタック成功 (err=${atkErr})`)
    const castErr = handleAction(s, "p2", { type: "castMagic", handIndex: 0 })
    assert(castErr === null, `対象選択つきマジック使用成功 (err=${castErr})`)
    assert(s.pendingChoice !== null, `対象選択の選択待ちが立っている (kind=${s.pendingChoice?.kind})`)
    assert(dog.isRested, "選択待ちの間はまだ BS39-X06 Lv3 の回復は発揮していない")

    const pickErr = handleAction(s, "p2", { type: "resolveChoice", instanceId: sp2.instanceId })
    assert(pickErr === null, `対象選択の解決成功 (err=${pickErr})`)
    assert(s.pendingChoice === null, "選択待ちが解消された")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === sp2.instanceId), "選んだ対象（sp2）が破壊された")
    assert(!dog.isRested, "選択解決後に BS39-X06 Lv3 の回復が発揮した（Q6301）")
}

console.log("すべてのチェックに合格しました 🎉（part1613）")
