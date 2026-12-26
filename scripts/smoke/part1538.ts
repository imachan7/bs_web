// smoke パート1538（BSC20_24 u43：F59 draw optional・F60 destroyRedirect・F61 noRefreshTrashCoreReturn）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const ZETTON = "BSC24-X02" // 宇宙恐竜ゼットン（赤・コスト9）
const BELIAL = "BSC24-X03" // ウルトラマンベリアル（紫・コスト8）
const GATANOZOA = "BSC24-X05" // 邪神ガタノゾーア（青・コスト9）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1:1/Lv2:3）
const ON_DESTROY = "BS01-036" // デッドリーバランス…でなく破壊時疲労スピリット（紫・コスト3）
const DESTROY_BURST = "BS14-091" // 双光気弾（バースト：相手による自分のスピリット破壊後）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ZETTON).name === "宇宙恐竜ゼットン" && getCard(ZETTON).type === "spirit", "ZETTONは宇宙恐竜ゼットン")
    assert(getCard(BELIAL).name === "ウルトラマンベリアル" && getCard(BELIAL).type === "spirit", "BELIALはウルトラマンベリアル")
    assert(getCard(GATANOZOA).name === "邪神ガタノゾーア" && getCard(GATANOZOA).type === "spirit", "GATANOZOAは邪神ガタノゾーア")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(ON_DESTROY).type === "spirit" && getCard(ON_DESTROY).cost <= 8, "ON_DESTROYはコスト8以下のスピリット")
    assert(getCard(DESTROY_BURST).name === "双光気弾", "DESTROY_BURSTは双光気弾")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

console.log("=== 1. F59: BSC24-X02 宇宙恐竜ゼットン（破壊できなかったときの任意3ドロー） ===")
{
    // 1a. 動く（対話あり・承認）：対象不在→確認が出て承認で3枚ドロー
    const s = game("f59-accept", true)
    const zetton = put(s, "p1", ZETTON, 1)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: zetton.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.confirm === true, "1a: 破壊対象不在で任意ドロー確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "ドローする" })
    assert(s.players.p1.hand.length === handBefore + 3, `1a: 承認で3枚ドロー（実際=${s.players.p1.hand.length - handBefore}）`)

    // 1b. 動く（対話あり・スキップ）：確認をスキップすればドローしない
    const s2 = game("f59-skip", true)
    const zetton2 = put(s2, "p1", ZETTON, 1)
    const handBefore2 = s2.players.p1.hand.length
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: zetton2.instanceId })
    assert(s2.pendingChoice !== null && s2.pendingChoice.confirm === true, "1b: 任意ドロー確認が出る")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p1.hand.length === handBefore2, "1b: スキップでドローしない")

    // 1c. 動かない：BP15000以下の相手がいれば必ず破壊し、ドロー確認は出ない
    const s3 = game("f59-destroyed", true)
    const zetton3 = put(s3, "p1", ZETTON, 1)
    put(s3, "p2", VANILLA, 1)
    const handBefore3 = s3.players.p1.hand.length
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: zetton3.instanceId })
    assert(s3.pendingChoice === null, "1c: 破壊成功時はドロー確認が出ない")
    assert(s3.players.p2.field.spirits.length === 0, "1c: 相手スピリットが破壊されている")
    assert(s3.players.p1.hand.length === handBefore3, "1c: 破壊成功時はドローしない")
}

console.log("=== 2. F60-1: BSC24-X03 ウルトラマンベリアル（ソウルコア有で破壊個体のLv分ボイド送り） ===")
{
    // 2a. 動く（通常コアのみ）：Lv3（コア4）の相手スピリットを破壊 → 3個ボイド、1個リザーブ
    const s = game("f60-belial-on")
    const belial = put(s, "p1", BELIAL, 2) // 通常2 + ソウル1 = 3コア（Lv2）
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: belial.instanceId })
    const victim = put(s, "p2", VANILLA, 4) // Lv3（3コア以上）
    victim.isRested = true
    const oppResBefore = s.players.p2.reserve
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: belial.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "2a: 疲労状態の相手スピリットが破壊された")
    assert(s.players.p2.reserve === oppResBefore + 1, `2a: Lv3分(3個)ボイド・残り1個リザーブ（増分=${s.players.p2.reserve - oppResBefore}）`)

    // 2b. 動く（被破壊側にソウルコア有）：通常2 + ソウル1 = 3コア（Lv3）→ 通常2個を可能な限りボイド、ソウルコアはリザーブへ
    const s2 = game("f60-belial-soul")
    const belial2 = put(s2, "p1", BELIAL, 2)
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: belial2.instanceId })
    const victim2 = put(s2, "p2", VANILLA, 2) // 通常2 + ソウル1 = 3コア（Lv3）
    moveSoulCore(s2.players.p2, { zone: "instance", instanceId: victim2.instanceId })
    victim2.isRested = true
    const oppResBefore2 = s2.players.p2.reserve
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: belial2.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "2b: ソウルコア持ち相手スピリットが破壊された")
    assert(s2.players.p2.soulCore?.zone === "reserve", `2b: ソウルコアはボイドへ行かずリザーブへ（実際=${s2.players.p2.soulCore?.zone}）`)
    assert(s2.players.p2.reserve === oppResBefore2 + 1, `2b: 通常2個はボイド・ソウルコア1個分だけリザーブ増（増分=${s2.players.p2.reserve - oppResBefore2}）`)

    // 2c. 動かない：ベリアルにソウルコアが無ければ全コアがリザーブへ
    const s3 = game("f60-belial-off")
    const belial3 = put(s3, "p1", BELIAL, 3) // 通常3（Lv2・ソウルコアなし）
    s3.players.p1.soulCore = { zone: "reserve" }
    const victim3 = put(s3, "p2", VANILLA, 4) // Lv2
    victim3.isRested = true
    const oppResBefore3 = s3.players.p2.reserve
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: belial3.instanceId })
    assert(s3.players.p2.field.spirits.length === 0, "2c: 相手スピリットが破壊された")
    assert(s3.players.p2.reserve === oppResBefore3 + 4, `2c: ソウルコア無なら全4個リザーブへ（増分=${s3.players.p2.reserve - oppResBefore3}）`)
}

console.log("=== 3. F60-2: BSC24-X05 邪神ガタノゾーア（ソウルコア有で破壊した相手をデッキ下へ・バースト不可） ===")
{
    // 3a. 動く：ソウルコア有 → 破壊時効果は発揮、カードはデッキ下、破壊後バーストは発動しない
    const s = game("f60-gatanozoa-on")
    const gata = put(s, "p1", GATANOZOA, 2) // 通常2 + ソウル1 = 3コア（Lv2）
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: gata.instanceId })
    const bystander = put(s, "p1", VANILLA, 1) // 破壊時効果（スピリット疲労）の受け皿
    put(s, "p2", ON_DESTROY, 1)
    placeBurst(s, "p2", DESTROY_BURST)
    const oppDeckLenBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: gata.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "3a: 相手スピリットが破壊された")
    assert(bystander.isRested === true, "3a: 破壊時効果が発揮して味方スピリットが疲労した")
    assert(s.players.p2.trashCards.length === 0, "3a: トラッシュには置かれない")
    assert(s.players.p2.deck.length === oppDeckLenBefore + 1 && s.players.p2.deck.at(-1) === ON_DESTROY, "3a: 相手デッキの一番下に置かれた")
    assert(s.players.p2.burst === DESTROY_BURST, "3a: 破壊後バーストは発動せずセットされたまま")

    // 3b. 動かない：ソウルコア無 → 通常どおりトラッシュへ行き、破壊後バーストが発動する
    const s2 = game("f60-gatanozoa-off")
    const gata2 = put(s2, "p1", GATANOZOA, 3) // 通常3（Lv2・ソウルコアなし）
    s2.players.p1.soulCore = { zone: "reserve" }
    put(s2, "p2", ON_DESTROY, 1)
    placeBurst(s2, "p2", DESTROY_BURST)
    const oppHandBefore = s2.players.p2.hand.length
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: gata2.instanceId })
    assert(s2.players.p2.trashCards.includes(ON_DESTROY), "3b: ソウルコア無ならトラッシュに置かれる")
    assert(s2.players.p2.burst === null && s2.players.p2.hand.length >= oppHandBefore + 2, "3b: 破壊後バーストが発動した")
}

console.log("=== 4. F61: BSC24-X05 邪神ガタノゾーア（相手リフレッシュのトラッシュコア戻し禁止） ===")
{
    // 4a. 動く（相手リザーブにソウルコア）：相手リフレッシュでトラッシュコアが戻らない
    const s = game("f61-reserve")
    put(s, "p1", GATANOZOA, 1)
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.trashCores = 3
    s.turnPlayer = "p2"
    runTurnStart(s)
    assert(s.players.p2.trashCores === 3, `4a: 相手リザーブにソウルコア有→トラッシュコアが戻らない（残=${s.players.p2.trashCores}）`)

    // 4b. 動く（相手フィールドにソウルコア）：相手リフレッシュでトラッシュコアが戻らない
    const s2 = game("f61-field")
    put(s2, "p1", GATANOZOA, 1)
    const oppSpirit = put(s2, "p2", VANILLA, 1)
    moveSoulCore(s2.players.p2, { zone: "instance", instanceId: oppSpirit.instanceId })
    s2.players.p2.trashCores = 3
    s2.turnPlayer = "p2"
    runTurnStart(s2)
    assert(s2.players.p2.trashCores === 3, `4b: 相手フィールドにソウルコア有→トラッシュコアが戻らない（残=${s2.players.p2.trashCores}）`)

    // 4c. 動く（同ステップ中の効果による戻しは止めない）
    const s3 = game("f61-effect-ok")
    put(s3, "p1", GATANOZOA, 1)
    s3.players.p2.soulCore = { zone: "reserve" }
    s3.players.p2.trashCores = 3
    s3.turnPlayer = "p2"
    s3.phase = "refresh"
    const resBefore = s3.players.p2.reserve
    resolveAction(s3, "p2", null, { type: "placeCores", from: "trash", to: "reserve", count: 1 })
    assert(s3.players.p2.trashCores === 2 && s3.players.p2.reserve === resBefore + 1, "4c: リフレッシュステップ中でも効果によるコア戻しは止めない")

    // 4d. 動かない（相手ソウルコアがトラッシュ）：通常どおり戻る
    const s4 = game("f61-soul-in-trash")
    put(s4, "p1", GATANOZOA, 1)
    s4.players.p2.trashCores = 2
    moveSoulCore(s4.players.p2, { zone: "trash" })
    s4.turnPlayer = "p2"
    runTurnStart(s4)
    assert(s4.players.p2.trashCores === 0 && s4.players.p2.soulCore?.zone === "reserve", "4d: 相手ソウルコアがトラッシュなら通常どおり戻る")

    // 4e. 動かない（自分のリフレッシュステップ）：自分のトラッシュコアは戻る
    const s5 = game("f61-own-refresh")
    put(s5, "p1", GATANOZOA, 1)
    s5.players.p1.soulCore = { zone: "reserve" }
    s5.players.p1.trashCores = 3
    s5.turnPlayer = "p1"
    runTurnStart(s5)
    assert(s5.players.p1.trashCores === 0, "4e: 自分のリフレッシュステップではトラッシュコアが戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1538）")
