// smoke パート1491（BSC20_24 u08 / BSC22-006 メラット N5 コア配置履歴記録・BSC22-007 ハンマドレイク）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activeConstraints } from "../../shared/rules"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const MERAT = "BSC22-006" // メラット（赤・スピリット・コスト2）
const HAMMA = "BSC22-007" // ハンマドレイク（赤・スピリット・コスト2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const AWAKEN_MAGIC = "BS01-115" // アウェイクン（赤・マジック・コスト3）
const BRAVE = "BS12-057" // ハイドランディア（黄・ブレイヴ・コスト2・合体条件コスト2以上）
const THRONE = "BS04-053" // 天使スローン（黄・スピリット・コスト5・swapOpponentCores）
const ULT_12K = "BS24-064" // アルティメット・ケツァルカトル（紫・アルティメット・Lv3 BP12000）
const ULT_13K = "BS24-062" // アルティメット・ダークウィッチ（紫・アルティメット・Lv4 コア3 BP13000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MERAT).name === "メラット" && getCard(MERAT).type === "spirit" && getCard(MERAT).cost === 2, "MERATはメラット")
    assert(getCard(HAMMA).name === "ハンマドレイク" && getCard(HAMMA).type === "spirit" && getCard(HAMMA).cost === 2, "HAMMAはハンマドレイク")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(AWAKEN_MAGIC).name === "アウェイクン" && getCard(AWAKEN_MAGIC).type === "magic", "AWAKEN_MAGICはアウェイクン")
    assert(getCard(BRAVE).name === "ハイドランディア" && getCard(BRAVE).type === "brave", "BRAVEはハイドランディア")
    assert(getCard(THRONE).name === "天使スローン" && getCard(THRONE).type === "spirit", "THRONEは天使スローン")
    assert(getCard(ULT_12K).name === "アルティメット・ケツァルカトル" && getCard(ULT_12K).type === "ultimate", "ULT_12KはBP12000アルティメット")
    assert(getCard(ULT_13K).name === "アルティメット・ダークウィッチ" && getCard(ULT_13K).type === "ultimate", "ULT_13KはLv4 BP13000アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    enableSoulCore(s)
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1a. N5 動く: 手動コア移動（通常コア）後はアタック不可（後から自分の効果で置いても上書きされない） ===")
{
    const s = game("n5-manual-add")
    const merat = put(s, "p1", MERAT, 1)
    const resAdd = handleAction(s, "p1", { type: "moveCore", instanceId: merat.instanceId, direction: "add" })
    assert(resAdd === null, `手動コア移動が成功する: ${resAdd}`)

    // 同じターンに自分の効果（アウェイクン）で追加でコアを置いても、非自効果の履歴は消えない
    s.players.p1.hand.push(AWAKEN_MAGIC)
    const resMagic = handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" })
    assert(resMagic === null, `アウェイクン使用が成功する: ${resMagic}`)

    const resNext = handleAction(s, "p1", { type: "nextPhase" })
    assert(resNext === null && s.phase === "attack", `アタックステップへ進める: ${resNext}`)
    const view = viewFor(s, { kind: "player", pid: "p1" })
    const viewMerat = view.players.p1.field.spirits.find((sp) => sp.instanceId === merat.instanceId)!
    assert(activeConstraints(view, "p1", viewMerat).some((c) => c.type === "cantAttack"), "クライアント向け view でも cantAttack が有効")
    const resAtk = handleAction(s, "p1", { type: "attack", instanceId: merat.instanceId })
    assert(resAtk !== null, "手動でコアを置いたターンはアタックできない")
}

console.log("=== 1b. N5 動く: 手動コア移動（ソウルコア）後もアタック不可 ===")
{
    const s = game("n5-manual-soul")
    const merat = put(s, "p1", MERAT, 1)
    assert(s.players.p1.soulCore?.zone === "reserve", "前提: ソウルコアはリザーブにある")
    const resAdd = handleAction(s, "p1", { type: "moveCore", instanceId: merat.instanceId, direction: "add", soulCore: true })
    assert(resAdd === null, `手動ソウルコア配置が成功する: ${resAdd}`)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    const resAtk = handleAction(s, "p1", { type: "attack", instanceId: merat.instanceId })
    assert(resAtk !== null, "手動でソウルコアを置いたターンもアタックできない")
}

console.log("=== 1c. N5 動く: ブレイヴ合体でホストにコアが移ったターンもアタック不可 ===")
{
    const s = game("n5-attach-brave")
    const merat = put(s, "p1", MERAT, 1)
    const brave = put(s, "p1", BRAVE, 1)
    const resAttach = handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: merat.instanceId })
    assert(resAttach === null, `合体が成功する: ${resAttach}`)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    const resAtk = handleAction(s, "p1", { type: "attack", instanceId: merat.instanceId })
    assert(resAtk !== null, "合体でブレイヴ上のコアが移ったターンはアタックできない")
}

console.log("=== 1d. N5 動く: 相手の効果（placeCores anySide / swapOpponentCores）でコアを置かれたターンもアタック不可 ===")
{
    const s1 = game("n5-opp-place")
    const merat = put(s1, "p1", MERAT, 1)
    resolveAction(s1, "p2", null, { type: "placeCores", from: "void", to: "spirit", count: 1, anySide: true }, merat.instanceId)
    assert(merat.cores === 2, "相手の効果でコアが1個置かれた")
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: merat.instanceId }) !== null, "相手の効果でコアを置かれたターンはアタックできない")

    const s2 = game("n5-opp-swap")
    const merat2 = put(s2, "p1", MERAT, 1)
    const ally = put(s2, "p1", VANILLA, 3)
    const throne = put(s2, "p2", THRONE, 3)
    resolveAction(s2, "p2", throne, { type: "swapOpponentCores" })
    assert(merat2.cores === 3 && ally.cores === 1, "天使スローンでコアが入れ替わった")
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: merat2.instanceId }) !== null, "相手のコア入れ替えでコアが増えたターンはアタックできない")
}

console.log("=== 2a. N5 動かない: 召喚したターン（Q11719）はアタックできる ===")
{
    const s = game("n5-summon-turn")
    s.players.p1.hand.push(MERAT)
    const resSummon = handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1 })
    assert(resSummon === null, `召喚が成功する: ${resSummon}`)
    const merat = s.players.p1.field.spirits.find((sp) => sp.cardId === MERAT)!
    assert(merat !== undefined, "メラットが場に出ている")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    const resAtk = handleAction(s, "p1", { type: "attack", instanceId: merat.instanceId })
    assert(resAtk === null, `召喚したターンはアタックできる: ${resAtk}`)
}

console.log("=== 2b. N5 動かない: 自分の効果でコアを置いたターンはアタックできる ===")
{
    const s = game("n5-own-effect")
    const merat = put(s, "p1", MERAT, 1)
    s.players.p1.hand.push(AWAKEN_MAGIC)
    const resMagic = handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.length - 1, timing: "flash" })
    assert(resMagic === null, `アウェイクン使用が成功する: ${resMagic}`)
    assert(merat.cores > 1, "自分の効果でコアが増えている")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    const resAtk = handleAction(s, "p1", { type: "attack", instanceId: merat.instanceId })
    assert(resAtk === null, `自分の効果でコアを置いたターンはアタックできる: ${resAtk}`)
}

console.log("=== 2c. N5 動かない: 手動でコアを置いた次の自分のターンにはアタックできる ===")
{
    const s = game("n5-next-turn")
    const merat = put(s, "p1", MERAT, 2)
    assert(handleAction(s, "p1", { type: "moveCore", instanceId: merat.instanceId, direction: "add" }) === null, "手動でコアを置く")
    assert(merat.cores === 3, "コアが3個になった")
    // p1 ターン終了 → p2 ターン → p1 の次のターンへ（スタートステップで1個減っても2個残る）
    endTurn(s)
    endTurn(s)
    assert(s.turnPlayer === "p1" && s.phase === "main", "次の自分のメインステップになっている")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    const resAtk = handleAction(s, "p1", { type: "attack", instanceId: merat.instanceId })
    assert(resAtk === null, `次のターンには制限が消えてアタックできる: ${resAtk}`)
}

console.log("=== 3. BSC22-006 節1: スタートステップ消滅（ソウルコアのみ）→BP12000以下アルティメット破壊 ===")
{
    const s = game("merat-start-vanish")
    const merat = put(s, "p1", MERAT, 0)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: merat.instanceId })
    assert(merat.cores === 1 && merat.soulCoreOn === true, "前提: メラットにソウルコア1個だけ")
    const ult12 = put(s, "p2", ULT_12K, 1)
    const ult13 = put(s, "p2", ULT_13K, 3)
    assert(s.players.p2.field.ultimates.length === 2, "前提: 相手アルティメット2体")
    s.turnPlayer = "p2"
    endTurn(s)
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === merat.instanceId), "メラットが消滅している")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに戻っている")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === ult12.instanceId), "BP12000以下の相手アルティメットが破壊された")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === ult13.instanceId), "BP13000の相手アルティメットは破壊されない")
}

console.log("=== 4. BSC22-007 節1: ハンマドレイク召喚時（ソウルコア保護） ===")
{
    const s = game("hamma-soul")
    const ally = put(s, "p1", VANILLA, 1)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: ally.instanceId })
    assert(ally.cores === 2 && ally.soulCoreOn === true, "前提: 味方に通常コア1＋ソウルコア1")
    s.players.p1.trashCores = 0
    s.players.p1.hand.push(HAMMA)
    const resSummon = handleAction(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1 })
    assert(resSummon === null, `ハンマドレイク召喚が成功する: ${resSummon}`)
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === ally.instanceId, "ソウルコアはボイドに行かず味方に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1491）")
