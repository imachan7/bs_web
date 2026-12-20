// smoke パート1683（#1683 BS37 u02：N1 blockSpiritAllCoresToTrash・F1 noBurstActivation.whileOwnAttackerMatches。BS37_PLAN_purple X02-2／BS37_PLAN_green 074-2）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SHAMIRAM = "BS37-X02" // 六冥魔導シャミーラム（紫・スピリット・コスト6）
const KABUTO = "BS37-074" // 兜魔神（緑・異魔神ブレイヴ・左右合体条件コスト4以上）
const HOST = "BS02-046" // ウィンガル（コスト6・バニラ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SUPER_ARMOR = "P14-10" // タンク・モービル・チャーチル（Lv1･Lv2【超装甲：紫】）
const BURST = "SD06-016" // 絶甲氷盾（【バースト：自分のライフ減少後】ボイドからコア1個をライフへ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHAMIRAM).name === "六冥魔導シャミーラム" && getCard(SHAMIRAM).type === "spirit" && getCard(SHAMIRAM).colors[0] === "purple", "SHAMIRAMは紫のスピリット")
    assert(getCard(KABUTO).name === "兜魔神" && getCard(KABUTO).type === "brave" && getCard(KABUTO).braveSlots !== undefined && getCard(KABUTO).family.includes("異魔神"), "KABUTOは異魔神ブレイヴ")
    assert(getCard(HOST).name === "ウィンガル" && getCard(HOST).cost === 6 && getCard(HOST).effect === "", "HOSTはコスト6のバニラ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).effect === "", "VANILLAはバニラ")
    assert(getCard(SUPER_ARMOR).name === "タンク・モービル・チャーチル" && getCard(SUPER_ARMOR).effect.includes("【超装甲：紫】"), "SUPER_ARMORは【超装甲：紫】持ち")
    assert(getCard(BURST).name === "絶甲氷盾" && getCard(BURST).effect.includes("【バースト：自分のライフ減少後】"), "BURSTはライフ減少後バースト")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function toBlockWindow(s: GameState): void {
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "アタック側フラッシュパス")
}

console.log("=== 1. N1 動く：異魔神合体スピリットのアタックは、スピリット1体のコアすべてをトラッシュに置いてブロックする ===")
{
    const s = game("n1-pay", true)
    const attacker = put(s, "p1", SHAMIRAM, 2) // Lv2
    const brave = put(s, "p1", KABUTO, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: attacker.instanceId }) === null, "異魔神ブレイヴと合体")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "左に合体" }) === null, "左右の選択に答える")
    const blocker = put(s, "p2", VANILLA, 1)
    const sacrifice = put(s, "p2", VANILLA, 2)
    const other = put(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "合体スピリットのアタック")
    toBlockWindow(s)
    const trashBefore = s.players.p2.trashCores
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック宣言")
    const pc = s.pendingChoice
    assert(pc !== null && pc.pid === "p2" && pc.candidates.includes(sacrifice.instanceId) && pc.candidates.includes(other.instanceId) && !pc.candidates.includes(blocker.instanceId), "コアすべてを置くスピリットを防御側が選ぶ（ブロッカー自身は候補外）")
    assert(handleAction(s, "p2", { type: "resolveChoice", instanceId: sacrifice.instanceId }) === null, "犠牲のスピリットを選ぶ")
    assert(s.players.p2.trashCores === trashBefore + 2, "選んだスピリットのコア2個すべてがトラッシュへ")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === sacrifice.instanceId), "コア0になったスピリットは消滅する")
    assert(s.battle?.blockerInstanceId === blocker.instanceId, "支払い後にブロックが成立する")
}

console.log("=== 2. N1 動かない：相手スピリットすべてが【超装甲：紫】ならコアを置けずブロックできない（Q6066） ===")
{
    const s = game("n1-super-armor")
    const attacker = put(s, "p1", SHAMIRAM, 2)
    const brave = put(s, "p1", KABUTO, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: attacker.instanceId }) === null, "異魔神ブレイヴと合体")
    const blocker = put(s, "p2", SUPER_ARMOR, 1)
    put(s, "p2", SUPER_ARMOR, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "合体スピリットのアタック")
    toBlockWindow(s)
    const error = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(error !== null, `全員【超装甲：紫】ではブロックできない（実際=${String(error)}）`)
    assert(s.battle?.blockerInstanceId === null, "ブロックは成立していない")
}

console.log("=== 3. F1 動く：左合体アタック後は、合体スピリットのアタック中に相手バーストが発動できない（Q20582） ===")
{
    const s = game("f1-combined-attack")
    const host = put(s, "p1", HOST, 1)
    const brave = put(s, "p1", KABUTO, 0)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "左合体")
    placeBurst(s, "p2", BURST)
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "左合体スピリットのアタック")
    toBlockWindow(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore - 2, "バーストが発動せずライフが減ったまま（合体スピリットのシンボル2つぶん）")
    assert(s.players.p2.burst === BURST && s.players.p2.burstSet, "バーストはセットされたまま残る")
}

console.log("=== 4. F1 動かない：同ターンでも非合体スピリットのアタック中は相手バーストが発動できる ===")
{
    const s = game("f1-noncombined-attack")
    const host = put(s, "p1", HOST, 1)
    const brave = put(s, "p1", KABUTO, 0)
    const vanilla = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId }) === null, "左合体")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "左合体スピリットのアタック（このターンの禁止を置く）")
    toBlockWindow(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "1回目はライフで受ける")
    placeBurst(s, "p2", BURST)
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: vanilla.instanceId }) === null, "非合体スピリットのアタック")
    toBlockWindow(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === lifeBefore, "バーストが発動してライフが戻る")
    assert(s.players.p2.burst === null, "バーストは発動してセットから離れる")
}

console.log("すべてのチェックに合格しました 🎉（part1683）")
