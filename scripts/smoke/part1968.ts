// smoke パート1968（CB01 u04：9枚＋新部品 FC1-4a〜4d・FC1-5a〜5e の検証）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroyNexus,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
    takeLifeAndResolve,
} from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { cardNameContains, currentLevel, instBaseCost } from "../../shared/rules"
import { activeSummonPreludes } from "../../shared/rules/summonPrelude"
import type { GameState, PlayerId } from "./helpers"

const GOMORA = "CB01-005" // 古代怪獣ゴモラ
const REDKING = "CB01-011" // どくろ怪獣レッドキング（二代目）
const SADES = "CB01-028" // 奇機械宇宙人ガピヤ星人サデス
const ZOFFY = "CB01-038" // ゾフィー
const SEVEN = "CB01-042" // ウルトラセブン
const DEMONZOA = "CB01-046" // 闇黒魔超獣デモンゾーア
const FUTURE_EARTH = "CB01-052" // フューチャーアース
const BALTAN_SHIP = "CB01-054" // バルタン星人の宇宙船
const HEAT_BLASTER = "CB01-060" // ヒートブラスター

const DEAVORICK = "CB01-029" // 奇機械怪獣デアボリック
const ZETTON = "CB01-007" // 宇宙恐竜ハイパーゼットン（ギガント）
const ULTRAMAN_V = "CB01-033" // ウルトラマンビクトリー
const ZOIGER = "CB01-032" // 超古代怨霊翼獣シビトゾイガー
const BALTAN = "CB01-026" // バルタン星人（【分身】持ち）
const DARK_BALTAN = "CB01-X03" // 超科学星人ダークバルタン（カード名：「バルタン星人」としても扱う）
const NEXUS_A = "CB01-053" // 宝石になった都市
const VANILLA_LOW = "BS01-001" // ゴラドン（コスト0・BP1000）
const ON_DESTROY_RETURN = "BS01-032" // Lv2破壊時手札に戻る
const REVIVE_ON_BURST = "BS38-044" // 相手による破壊時、自分のバーストセット中で疲労残し
const BRAVE_C5 = "BS10-062" // 砲凰竜フェニック・キャノン（コスト5・合体条件コスト3以上）
const KOURIN_C3 = "BS40-008" // フラッシュ《煌臨：コスト3以上》『お互いのアタックステップ』
const ACCEL_C2 = "BS38-RV012" // キグナ・スワンMk-II（フラッシュ【アクセル：コスト2(1)】）
const MAGIC_C3 = "BS01-120" // フラッシュマジック
const MAGIC_C5 = "CB01-060" // ヒートブラスター（コスト5）
const BURST_LIFE = "CB01-013" // 光ノ魔王獣マガゼットン（ライフ減少後バースト）

assert(getCard(GOMORA).name === "古代怪獣ゴモラ", "CB01-005")
assert(getCard(REDKING).name === "どくろ怪獣レッドキング（二代目）", "CB01-011")
assert(getCard(SADES).name === "奇機械宇宙人ガピヤ星人サデス", "CB01-028")
assert(getCard(ZOFFY).name === "ゾフィー", "CB01-038")
assert(getCard(SEVEN).name === "ウルトラセブン", "CB01-042")
assert(getCard(DEMONZOA).name === "闇黒魔超獣デモンゾーア", "CB01-046")
assert(getCard(FUTURE_EARTH).name === "フューチャーアース", "CB01-052")
assert(getCard(BALTAN_SHIP).name === "バルタン星人の宇宙船", "CB01-054")
assert(getCard(HEAT_BLASTER).name === "ヒートブラスター", "CB01-060")

function baseState(tag: string, phase: GameState["phase"] = "attack", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame(tag, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.spirits = []
    s.players.p2.field.nexuses = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

function putSoulCoreOnSpirit(s: GameState, pid: PlayerId, inst: { instanceId: string; soulCoreOn?: boolean }): void {
    inst.soulCoreOn = true
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}

function moveSoulCoreToReserve(s: GameState, pid: PlayerId, inst?: { soulCoreOn?: boolean }): void {
    if (inst) inst.soulCoreOn = false
    s.players[pid].soulCore = { zone: "reserve" }
}

// ---------------------------------------------------------------------------
// 1. CB01-005 古代怪獣ゴモラ（FC1-4a）
// ---------------------------------------------------------------------------
{
    // 005-1 モード2：自分ネクサスも破壊可（Q12804）
    // 005-2：Lv2＋ソウルコアあり＋自分の効果でネクサス破壊 → 2枚ドロー
    const s = baseState("t1968_005_a")
    enableSoulCore(s, { zone: "reserve" })
    s.interactiveTargets = true
    const gomora = createInstance(GOMORA, s.turn, 3) // Lv2
    putSoulCoreOnSpirit(s, "p1", gomora)
    s.players.p1.field.spirits.push(gomora)
    const ownNex = createInstance(NEXUS_A, s.turn, 0)
    s.players.p1.field.nexuses.push(ownNex)
    const oppSp = createInstance(VANILLA_LOW, s.turn, 1) // BP1000
    s.players.p2.field.spirits.push(oppSp)
    const handBefore = s.players.p1.hand.length

    act(s, "p1", { type: "attack", instanceId: gomora.instanceId })
    assert(s.pendingChoice?.kind === "option", "005-1: 2択の選択待ちが出る")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(s.players.p1.field.nexuses.length === 0, "005-1: 自分のネクサスも破壊できた（Q12804）")
    assert(s.players.p1.hand.length === handBefore + 2, "005-2: Lv2＋ソウルコア＋自分効果でのネクサス破壊で2枚ドロー")
}
{
    // 005-1 モード1：BP5000以下の相手スピリット破壊
    const s = baseState("t1968_005_b")
    s.interactiveTargets = true
    const gomora = createInstance(GOMORA, s.turn, 1) // Lv1
    s.players.p1.field.spirits.push(gomora)
    const oppLow = createInstance(VANILLA_LOW, s.turn, 1) // BP1000
    const oppHigh = createInstance(REDKING, s.turn, 1) // BP7000
    s.players.p2.field.spirits.push(oppLow, oppHigh)
    act(s, "p1", { type: "attack", instanceId: gomora.instanceId })
    assert(s.pendingChoice?.kind === "option", "005-1: モード選択")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppHigh.instanceId, "005-1: BP5000以下のみ破壊")
}
{
    // 005-2 動かないケース：相手の効果でネクサス破壊、ソウルコアなし、Lv1
    const s = baseState("t1968_005_c")
    enableSoulCore(s, { zone: "reserve" })
    const gomora = createInstance(GOMORA, s.turn, 3) // Lv2
    putSoulCoreOnSpirit(s, "p1", gomora)
    s.players.p1.field.spirits.push(gomora)
    const ownNex = createInstance(NEXUS_A, s.turn, 0)
    s.players.p1.field.nexuses.push(ownNex)
    const handBefore = s.players.p1.hand.length

    // 相手（p2）の効果で p1 のネクサスを破壊 → 005-2 は不発（FC1-4a）
    destroyNexus(s, "p1", ownNex.instanceId, { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.hand.length === handBefore, "005-2: 相手の効果でネクサス破壊ではドローしない（FC1-4a）")

    // ソウルコアを外して自分の効果でネクサス破壊 → 不発
    moveSoulCoreToReserve(s, "p1", gomora)
    const oppNex = createInstance(NEXUS_A, s.turn, 0)
    s.players.p2.field.nexuses.push(oppNex)
    destroyNexus(s, "p2", oppNex.instanceId, { sourcePid: "p1", sourceType: "magic" })
    assert(s.players.p1.hand.length === handBefore, "005-2: ソウルコアなしではドローしない")

    // Lv1＋ソウルコアありで自分の効果でネクサス破壊 → 不発
    gomora.cores = 1
    putSoulCoreOnSpirit(s, "p1", gomora)
    const oppNex2 = createInstance(NEXUS_A, s.turn, 0)
    s.players.p2.field.nexuses.push(oppNex2)
    destroyNexus(s, "p2", oppNex2.instanceId, { sourcePid: "p1", sourceType: "magic" })
    assert(s.players.p1.hand.length === handBefore, "005-2: Lv1ではドローしない")
}

// ---------------------------------------------------------------------------
// 2. CB01-011 どくろ怪獣レッドキング（二代目）（FC1-5a）
// ---------------------------------------------------------------------------
{
    // 011-1：疲労スピリットへの指定アタック＋ソウルコアありでバトル中BP+5000
    // 011-2：Lv2でブロックした相手スピリットの効果すべてが無効化（Q12814）、非ブロック相手は有効
    const s = baseState("t1968_011_a")
    enableSoulCore(s, { zone: "reserve" })
    const rk = createInstance(REDKING, s.turn, 3) // Lv2: 10000
    putSoulCoreOnSpirit(s, "p1", rk)
    s.players.p1.field.spirits.push(rk)
    const blocker = createInstance(ON_DESTROY_RETURN, s.turn, 3) // Lv2: 破壊時手札に戻る
    blocker.isRested = true // 疲労状態でも指定アタック可（Q12813）
    const bystander = createInstance(ON_DESTROY_RETURN, s.turn, 3)
    s.players.p2.field.spirits.push(blocker, bystander)

    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", rk) === 10000, "011-1: バトル前はBP+5000されない")

    // 指定アタック（疲労しているスピリットも指定できる。Q12813）
    s.interactiveTargets = true
    assert((act(s, "p1", { type: "attack", instanceId: rk.instanceId, targetSpiritInstanceId: blocker.instanceId }) ?? null) === null, "011-1: 疲労しているスピリットを指定してアタックできる")
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", rk) === 15000, "011-1: アタック中＋ソウルコアでBP+5000（10000→15000）")

    // ソウルコアを離すとBP+5000が消える
    moveSoulCoreToReserve(s, "p1", rk)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", rk) === 10000, "011-1: ソウルコアが離れるとBP+5000が消える")

    // ブロック前フラッシュをパス → 指定アタック先が自動でブロック成立
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    refreshLevelAsOverrides(s)
    assert(blocker.effectsDisabledContinuous === true, "011-2: ブロックしている相手スピリットの効果が無効化（FC1-5a）")
    assert(!bystander.effectsDisabledContinuous, "011-2: ブロックしていない相手スピリットは無効化されない（FC1-5a）")

    // ブロック後フラッシュをパスしてバトル解決 → ブロッカー破壊。効果無効化中なので手札に戻らずトラッシュへ
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(s.players.p2.trashCards.includes(ON_DESTROY_RETURN), "011-2: ブロック相手は破壊時効果が発揮されずトラッシュへ（Q12814）")
    assert(!s.players.p2.hand.includes(ON_DESTROY_RETURN), "011-2: 手札に戻らない")
}
{
    // 011-2 動かないケース：Lv1ではブロッカーの効果は無効化されない
    const s = baseState("t1968_011_b")
    s.interactiveTargets = true
    const rk = createInstance(REDKING, s.turn, 1) // Lv1: 7000
    s.players.p1.field.spirits.push(rk)
    const blocker = createInstance(ON_DESTROY_RETURN, s.turn, 3) // Lv2: BP2000
    s.players.p2.field.spirits.push(blocker)
    act(s, "p1", { type: "attack", instanceId: rk.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    declareBlock(s, "p2", blocker.instanceId)
    assert(!blocker.effectsDisabledContinuous, "011-2: Lv1ではブロッカーの効果を無効化しない")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(s.players.p2.hand.includes(ON_DESTROY_RETURN), "011-2: Lv1のときは破壊時効果が発揮されて手札に戻る")
}

// ---------------------------------------------------------------------------
// 3. CB01-028 奇機械宇宙人ガピヤ星人サデス（FC1-4b）
// ---------------------------------------------------------------------------
{
    // 028-1：アタックステップの相手スピリット召喚で手札・トラッシュの両方から無償召喚（Q12838）
    const s = baseState("t1968_028_a", "attack", "p1")
    s.players.p2.hand.push(SADES)
    s.players.p2.trashCards.push(SADES)
    s.players.p1.hand.push(VANILLA_LOW)
    resolveAction(s, "p1", null, { type: "summon", from: "hand", count: 1 })
    const sadesOnP2 = s.players.p2.field.spirits.filter((sp) => sp.cardId === SADES)
    assert(sadesOnP2.length === 2, `028-1: アタックステップの相手召喚で手札・トラッシュの2枚とも無償召喚（実際=${sadesOnP2.length}）`)
}
{
    // 028-1：アタックステップの相手《煌臨》でも手札・トラッシュから無償召喚
    const s = baseState("t1968_028_b", "attack", "p1")
    enableSoulCore(s, { zone: "reserve" })
    s.players.p2.trashCards.push(SADES)
    const host = createInstance(GOMORA, s.turn, 2) // コスト4
    const attacker = createInstance(VANILLA_LOW, s.turn, 1)
    s.players.p1.field.spirits.push(host, attacker)
    s.players.p1.hand.push(KOURIN_C3)
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === SADES), "028-1: アタックステップの相手《煌臨》でトラッシュから無償召喚")
}
{
    // 028-1 動かないケース：メインステップの相手召喚では誘発しない
    const s = baseState("t1968_028_c", "main", "p1")
    s.players.p2.hand.push(SADES)
    s.players.p1.hand.push(VANILLA_LOW)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === SADES), "028-1: メインステップでは誘発しない")
}
{
    // 028-2：Lv2フラッシュで自「奇機械怪獣デアボリック」疲労→相手スピリット全コアをトラッシュへ
    const s = baseState("t1968_028_d", "attack", "p1")
    const sades = createInstance(SADES, s.turn, 3) // Lv2
    const deav = createInstance(DEAVORICK, s.turn, 1)
    const oppSp = createInstance(GOMORA, s.turn, 3)
    s.players.p1.field.spirits.push(sades, deav)
    s.players.p2.field.spirits.push(oppSp)
    act(s, "p1", { type: "attack", instanceId: sades.instanceId })
    act(s, "p2", { type: "pass" })
    const p2TrashCoresBefore = s.players.p2.trashCores
    act(s, "p1", { type: "activateAbility", instanceId: sades.instanceId, effectId: "CB01-028-e2" })
    assert(deav.isRested, "028-2: 奇機械怪獣デアボリックが疲労")
    assert(s.players.p2.field.spirits.length === 0, "028-2: 相手スピリットの全コア除去で消滅")
    assert(s.players.p2.trashCores === p2TrashCoresBefore + 3, `028-2: コア3個すべて相手のトラッシュへ（前=${p2TrashCoresBefore}, 後=${s.players.p2.trashCores}）`)
    // デアボリック疲労済みだと2回目は起動できない（コスト不払いで不発）
    const oppSp2 = createInstance(GOMORA, s.turn, 2)
    s.players.p2.field.spirits.push(oppSp2)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: sades.instanceId, effectId: "CB01-028-e2" })
    assert(s.players.p2.field.spirits.length === 1 && oppSp2.cores === 2, "028-2: デアボリック疲労済みではコストが払えず不発")
}

// ---------------------------------------------------------------------------
// 4. CB01-038 ゾフィー（FC1-4c・対話選択と再開あり）
// ---------------------------------------------------------------------------
{
    // 038-1：カード名「ウルトラマン」としても扱う
    const s = baseState("t1968_038_a")
    const z = createInstance(ZOFFY, s.turn, 1)
    s.players.p1.field.spirits.push(z)
    refreshLevelAsOverrides(s)
    assert(cardNameContains(z, "ウルトラマン"), "038-1: ゾフィーはカード名「ウルトラマン」としても扱う")

    // 038-2：相手の効果で「ウルトラマン」含む自スピリット2体が同時破壊 → 対話で召喚→「フィールドに残す」で全残し
    s.interactiveTargets = true
    s.players.p1.field.spirits = []
    const u1 = createInstance(ULTRAMAN_V, s.turn, 1)
    const u2 = createInstance(SEVEN, s.turn, 1) // 名義「ウルトラマン」
    const other = createInstance(VANILLA_LOW, s.turn, 1) // 破壊された自分のスピリットすべてに残る対象
    s.players.p1.field.spirits.push(u1, u2, other)
    s.players.p1.hand.push(ZOFFY)
    refreshLevelAsOverrides(s)

    // p2 の効果で p1 のスピリットすべてを同時破壊
    const p2Src = createInstance(GOMORA, s.turn, 1)
    s.players.p2.field.spirits.push(p2Src)
    resolveAction(s, "p2", p2Src, { type: "destroy", all: true })
    // 1) 手札のゾフィーを召喚するか確認待ち
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("ゾフィー"), `038-2: ゾフィー召喚の確認待ち（pending=${JSON.stringify(s.pendingChoice?.prompt)}）`)
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    answerCoreLevel(s, "p1")
    // 2) 破壊された自分のスピリットすべてを疲労状態で残すか確認待ち
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("フィールドに残しますか"), `038-2: 全残しの任意確認待ち（pending=${JSON.stringify(s.pendingChoice?.prompt)}）`)
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! })
    assert(s.pendingChoice === null, "038-2: 解決完了")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZOFFY), "038-2: ゾフィーが無償召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === u1.instanceId && sp.isRested), "038-2: u1 が疲労状態で残った")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === u2.instanceId && sp.isRested), "038-2: u2 が疲労状態で残った")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === other.instanceId && sp.isRested), "038-2: 破壊された自スピリットすべてが疲労状態で残った")
}
{
    // 038-2：「残さない」を選んだ場合、および自壊では誘発しない
    const s = baseState("t1968_038_b")
    s.interactiveTargets = true
    const u1 = createInstance(ULTRAMAN_V, s.turn, 1)
    const p2Src = createInstance(GOMORA, s.turn, 1)
    s.players.p1.field.spirits.push(u1)
    s.players.p2.field.spirits.push(p2Src)
    s.players.p1.hand.push(ZOFFY)
    resolveAction(s, "p2", p2Src, { type: "destroy", all: true })
    assert(s.pendingChoice?.kind === "option", "038-2(拒否): 召喚確認")
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) // 召喚する
    answerCoreLevel(s, "p1")
    assert(s.pendingChoice?.kind === "option", "038-2(拒否): 残す確認")
    if (s.pendingChoice) act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![1]! }) // 残さない
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZOFFY), "038-2(拒否): ゾフィーは場にいる")
    assert(s.players.p1.trashCards.includes(ULTRAMAN_V), "038-2(拒否): 残さないを選んだので u1 はトラッシュへ")

    // 自分の効果での破壊では誘発しない
    const u2 = createInstance(ULTRAMAN_V, s.turn, 1)
    s.players.p1.field.spirits.push(u2)
    s.players.p1.hand.push(ZOFFY)
    destroySpirit(s, "p1", u2.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s.pendingChoice === null, "038-2: 自分の効果での破壊では誘発しない")
}

// ---------------------------------------------------------------------------
// 5. CB01-042 ウルトラセブン（FC1-5b）
// ---------------------------------------------------------------------------
{
    // 042-1：名義「ウルトラマン」
    // 042-2：合体ブレイヴ込みコストの相手スピリットを破壊し、相手が効果で場に残っても（Q12856）そのコスト以下のマジック使用不可
    const s = baseState("t1968_042_a", "main", "p1")
    const target = createInstance(REVIVE_ON_BURST, s.turn, 1) // コスト4・相手破壊時・バーストセット中で疲労残し
    const brave = createInstance(BRAVE_C5, s.turn, 1) // コスト5
    s.players.p2.field.spirits.push(target, brave)
    attachBrave(s, "p2", target, brave)
    placeBurst(s, "p2", BURST_LIFE)
    const combinedCost = instBaseCost(target)
    assert(combinedCost === getCard(REVIVE_ON_BURST).cost + 5, `042-2: 合体込みコスト（${combinedCost}）`)

    s.players.p1.hand.push(SEVEN)
    act(s, "p1", { type: "summon", handIndex: 0 })
    const seven = s.players.p1.field.spirits.find((sp) => sp.cardId === SEVEN)!
    assert(seven !== undefined && cardNameContains(seven, "ウルトラマン"), "042-1: ウルトラマンとしても扱う")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === target.instanceId && sp.isRested), "042-2: 相手スピリットはバースト条件で疲労残し（Q12856）")

    s.phase = "attack"
    s.players.p2.hand.push(MAGIC_C3, MAGIC_C5)
    assert(getCard(MAGIC_C3).cost <= combinedCost && getCard(MAGIC_C5).cost <= combinedCost, "コスト以下マジック")
    act(s, "p1", { type: "attack", instanceId: seven.instanceId })
    const p2DenyLow = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(p2DenyLow !== null, `042-2: 破壊時合体込みコスト(${combinedCost})以下のマジックは場に残っても使用不可（Q12856）`)
    const p2DenyC5 = handleAction(s, "p2", { type: "castMagic", handIndex: 1, timing: "flash" })
    assert(p2DenyC5 !== null, `042-2: 合体込みコスト(${combinedCost})以下のコスト5マジックも使用不可`)
}
{
    // 042-2：合体なしの低コスト破壊（コスト0破壊→コスト3マジックは使える）＆ 042-3：Lv2アタックでトラッシュからネクサス配置
    const s = baseState("t1968_042_b", "main", "p1")
    const lowSp = createInstance(VANILLA_LOW, s.turn, 1) // コスト0
    const highSp = createInstance(GOMORA, s.turn, 1) // コスト4
    s.players.p2.field.spirits.push(lowSp, highSp)
    s.players.p1.hand.push(SEVEN)
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === highSp.instanceId, "042-2: 最もコストの低いコスト0のみ破壊")

    const seven = s.players.p1.field.spirits.find((sp) => sp.cardId === SEVEN)!
    seven.cores = 2 // Lv2
    s.players.p1.trashCards.push(NEXUS_A)
    s.phase = "attack"
    s.players.p2.hand.push(MAGIC_C3) // コスト > 0
    act(s, "p1", { type: "attack", instanceId: seven.instanceId })
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === NEXUS_A), "042-3: Lv2アタック時にトラッシュからネクサスを無償配置")
    const ok = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(ok === null, `042-2: 破壊したコスト0より高いマジックは使用可（err=${ok}）`)
}

// ---------------------------------------------------------------------------
// 6. CB01-046 闇黒魔超獣デモンゾーア（FC1-5c）
// ---------------------------------------------------------------------------
{
    // 046-1：名義「邪神ガタノゾーア」
    // 046-2：自身／「ゾイガー」アタックでコスト6以下破壊（コスト8は破壊しない）
    const s = baseState("t1968_046_a", "attack", "p1")
    const dz = createInstance(DEMONZOA, s.turn, 1) // Lv1
    const zoiger = createInstance(ZOIGER, s.turn, 1)
    s.players.p1.field.spirits.push(dz, zoiger)
    const oppC6 = createInstance(REDKING, s.turn, 1) // コスト6
    const oppC8 = createInstance(DEMONZOA, s.turn, 1) // コスト8
    s.players.p2.field.spirits.push(oppC6, oppC8)
    refreshLevelAsOverrides(s)
    assert(cardNameContains(dz, "邪神ガタノゾーア"), "046-1: 邪神ガタノゾーアとしても扱う")

    act(s, "p1", { type: "attack", instanceId: zoiger.instanceId })
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppC8.instanceId, "046-2: ゾイガーアタックでコスト6以下を破壊（コスト8は残る）")
}
{
    // 046-3：相手のソウルコアが reserve/field/life → 手札マジック・アクセル禁止（UI・サーバー共通）
    //        trash / removed → 使用可（Q12863）、Lv1 → 使用可、バースト発動は妨げない
    const s = baseState("t1968_046_b", "attack", "p1")
    enableSoulCore(s, { zone: "reserve" })
    const dz = createInstance(DEMONZOA, s.turn, 3) // Lv2
    const oppSp = createInstance(GOMORA, s.turn, 2)
    s.players.p1.field.spirits.push(dz)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p2.hand.push(MAGIC_C3, ACCEL_C2)
    const accelEffId = getCard(ACCEL_C2).effects.find((e) => e.kind === "handActivated")!.id
    act(s, "p1", { type: "attack", instanceId: dz.instanceId })

    // 1) ソウルコアが reserve → 両方不可（サーバー＆UI）
    s.players.p2.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "046-3: reserve時マジック不可（サーバー）")
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 1, effectId: accelEffId }) !== null, "046-3: reserve時アクセル不可（サーバー）")
    assert(!handUsageOptions(s, "p2", 0).some((o) => o.kind === "magic" && o.usable), "046-3: reserve時マジック不可（UI）")
    assert(!handUsageOptions(s, "p2", 1).some((o) => o.kind === "handAbility" && o.usable), "046-3: reserve時アクセル不可（UI）")

    // 2) ソウルコアが field → 不可
    putSoulCoreOnSpirit(s, "p2", oppSp)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "046-3: field時マジック不可")
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 1, effectId: accelEffId }) !== null, "046-3: field時アクセル不可")
    delete oppSp.soulCoreOn

    // 3) ソウルコアが life → 不可
    s.players.p2.soulCore = { zone: "life" }
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "046-3: life時マジック不可")

    // 4) ソウルコアが removed（除外）→ 使用可（Q12863）
    s.players.p2.soulCore = { zone: "removed" }
    refreshLevelAsOverrides(s)
    assert(handUsageOptions(s, "p2", 0).some((o) => o.kind === "magic" && o.usable), "046-3: removed時はマジック可（Q12863）")
    assert(handUsageOptions(s, "p2", 1).some((o) => o.kind === "handAbility" && o.usable), "046-3: removed時はアクセル可（Q12863）")

    // 5) ソウルコアが trash → 使用可
    s.players.p2.soulCore = { zone: "trash" }
    refreshLevelAsOverrides(s)
    assert(handUsageOptions(s, "p2", 0).some((o) => o.kind === "magic" && o.usable), "046-3: trash時はマジック可")
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 1, effectId: accelEffId }) === null, "046-3: trash時はアクセル実行可")

    // 6) Lv1 → reserve にあっても使用可（アクセル実行で優先権がp1へ移っているのでp1パスでp2へ戻す）
    act(s, "p1", { type: "pass" })
    s.players.p2.soulCore = { zone: "reserve" }
    dz.cores = 1
    refreshLevelAsOverrides(s)
    assert(handUsageOptions(s, "p2", 0).some((o) => o.kind === "magic" && o.usable), "046-3: Lv1では禁止しない")

    // 7) Lv2＋reserve でもセット中バーストの発動は妨げない
    dz.cores = 3
    refreshLevelAsOverrides(s)
    placeBurst(s, "p2", BURST_LIFE)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === BURST_LIFE), "046-3: バースト発動は手札以外なので妨げない")
}

// ---------------------------------------------------------------------------
// 7. CB01-052 フューチャーアース（FC1-5d）
// ---------------------------------------------------------------------------
{
    // 052-1：メインステップに「ゼットン」召喚時、合体していない自スピリットを破壊してコスト軽減、ターン1回
    const s = baseState("t1968_052_a", "main", "p1")
    const fe = createInstance(FUTURE_EARTH, s.turn, 0) // Lv1
    const fodder = createInstance(GOMORA, s.turn, 1) // コスト4・合体していない
    const combinedHost = createInstance(REDKING, s.turn, 1) // コスト6・合体中
    const brave = createInstance(BRAVE_C5, s.turn, 1)
    s.players.p1.field.nexuses.push(fe, createInstance(FUTURE_EARTH, s.turn, 0)) // 2枚あっても、カード名ごとにターンに1回
    s.players.p1.field.spirits.push(fodder, combinedHost, brave)
    attachBrave(s, "p1", combinedHost, brave)
    s.players.p1.hand.push(ZETTON, ZETTON)
    s.players.p1.reserve = 2 // 軽減なしでは払えないが、ゴモラ破壊(-4)＋1コア乗せなら払える

    const preludes1 = activeSummonPreludes(s, "p1", ZETTON, { zone: "hand", index: -1 })
    assert(preludes1.length === 2, "052-1: ゼットン召喚に summonPrelude が効く（2枚とも候補に出る）")
    act(s, "p1", {
        type: "summon",
        handIndex: 0,
        preludeTargets: [{ effectId: "CB01-052-e1", sourceInstanceId: fe.instanceId, instanceIds: [fodder.instanceId] }],
    })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === fodder.instanceId), "052-1: 合体していないゴモラを破壊して軽減")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === combinedHost.instanceId), "052-1: 合体スピリットは破壊対象にならない")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZETTON), "052-1: ゼットンが召喚できた")

    // 同ターン2回目は oncePerTurn により使えない
    const preludes2 = activeSummonPreludes(s, "p1", ZETTON, { zone: "hand", index: -1 })
    assert(preludes2.length === 0, "052-1: 使ったターンは、2枚目のフューチャーアースも使えない（カード名ごとに1回）")
}
{
    // 052-2：Lv2で「ゼットン」スピリットは相手の効果で手札・デッキに戻らない（Lv1では戻る）
    const s = baseState("t1968_052_b", "attack", "p2")
    const fe = createInstance(FUTURE_EARTH, s.turn, 1) // Lv2
    const z = createInstance(ZETTON, s.turn, 1)
    s.players.p1.field.nexuses.push(fe)
    s.players.p1.field.spirits.push(z)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.length === 1, "052-2: Lv2で相手の手札バウンスを防ぐ")
    resolveAction(s, "p2", null, { type: "return", to: "deckTop", count: 1 })
    assert(s.players.p1.field.spirits.length === 1, "052-2: Lv2で相手のデッキバウンスを防ぐ")

    fe.cores = 0 // Lv1
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.length === 0, "052-2: Lv1では防がない")
}

// ---------------------------------------------------------------------------
// 8. CB01-054 バルタン星人の宇宙船（FC1-5e）
// ---------------------------------------------------------------------------
{
    // 054-1：リザーブ0でもボイドからコア1個で分身スピリットを出せる（Q23703）
    // 054-2：Lv2で「バルタン星人」含む自スピリット（名義扱い含む）のLv2コストを-1（他は不変、Lv1では不変）
    const s = baseState("t1968_054_a", "main", "p1")
    const ship = createInstance(BALTAN_SHIP, s.turn, 1) // Lv2
    const baltan = createInstance(BALTAN, s.turn, 2) // 元Lv2コスト3 → 2
    const darkBaltan = createInstance(DARK_BALTAN, s.turn, 2) // 名義「バルタン星人」元Lv2コスト3 → 2
    const other = createInstance(GOMORA, s.turn, 2) // 元Lv2コスト3 → そのまま3
    s.players.p1.field.nexuses.push(ship)
    s.players.p1.field.spirits.push(baltan, darkBaltan, other)
    refreshLevelAsOverrides(s)
    assert(currentLevel(baltan).level === 2, "054-2: バルタン星人のLv2コストが3→2に下がりコア2でLv2（FC1-5e）")
    assert(currentLevel(darkBaltan).level === 2, "054-2: 名義「バルタン星人」のダークバルタンもコア2でLv2（FC1-5e）")
    assert(currentLevel(other).level === 1, "054-2: バルタン星人を含まないスピリットには効かない")

    ship.cores = 0 // Lv1
    refreshLevelAsOverrides(s)
    assert(currentLevel(baltan).level === 1, "054-2: 宇宙船Lv1ではLv2コスト軽減が外れる")

    // 054-1：リザーブ0で【分身】を発揮しボイドからコア1個で分身を出せる
    s.players.p1.reserve = 0
    const beforeCount = s.players.p1.field.spirits.length
    resolveAction(s, "p1", baltan, { type: "fireEffect", trigger: "onSummon", bunshinOnly: true })
    assert(s.players.p1.field.spirits.length > beforeCount, "054-1: リザーブ0でもボイドからコア1個で分身スピリットを出せる（Q23703）")
}

// ---------------------------------------------------------------------------
// 9. CB01-060 ヒートブラスター（FC1-4d）
// ---------------------------------------------------------------------------
{
    // 060-1：トラッシュのヒートブラスターは「バルタン星人」召喚時に任意回収（断ったら再誘発、1度回収したら同名ターン1回で不可）
    const s = baseState("t1968_060_a", "main", "p1")
    s.interactiveTargets = true
    s.players.p1.reserve = 25
    s.players.p1.trashCards.push(HEAT_BLASTER, HEAT_BLASTER)
    s.players.p1.hand.push(BALTAN, BALTAN, DARK_BALTAN)

    // 1回目：バルタン星人召喚 → 回収確認を断る（スキップ）
    s.players.p1.reserve = 10
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        if (s.pendingChoice.prompt.includes("ヒートブラスター")) {
            act(s, "p1", { type: "resolveChoice" }) // 戻さない（optional スキップ）
        } else if (s.pendingChoice.optional) {
            act(s, "p1", { type: "resolveChoice" })
        } else if (s.pendingChoice.options && s.pendingChoice.options.length > 0) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[s.pendingChoice.options.length - 1]! })
        } else {
            break
        }
    }
    assert(!s.players.p1.hand.includes(HEAT_BLASTER), "060-1: 断ったので手札に戻っていない")

    // 2回目：バルタン星人召喚 → 今度は回収する
    s.players.p1.reserve = 10
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    guard = 0
    while (s.pendingChoice && guard++ < 10) {
        if (s.pendingChoice.prompt.includes("ヒートブラスター")) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) // 手札に戻す
        } else if (s.pendingChoice.optional) {
            act(s, "p1", { type: "resolveChoice" })
        } else if (s.pendingChoice.options && s.pendingChoice.options.length > 0) {
            act(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[s.pendingChoice.options.length - 1]! })
        } else {
            break
        }
    }
    assert(s.players.p1.hand.filter((id) => id === HEAT_BLASTER).length === 1, "060-1: 断った後でも同ターン中に1枚回収できた")

    // 3回目：名義「バルタン星人」（ダークバルタン）召喚 → 同名ターン1回使用済みなのでもう戻せない（FC1-4d）
    s.players.p1.reserve = 15
    const idxDark = s.players.p1.hand.indexOf(DARK_BALTAN)
    act(s, "p1", { type: "summon", handIndex: idxDark, cores: 1 })
    guard = 0
    while (s.pendingChoice && guard++ < 10) {
        assert(!s.pendingChoice.prompt.includes("ヒートブラスター"), "060-1: 同ターン2回目の回収確認は出ない（FC1-4d）")
        act(s, "p1", { type: "resolveChoice" })
    }
    assert(s.players.p1.hand.filter((id) => id === HEAT_BLASTER).length === 1, "060-1: 同名ターン1回のため2枚目は戻らない")
}
{
    // 060-2：フラッシュ：コア1個リザーブ → 消滅しなければ疲労＋ソウルコア支払いで【分身】発揮／消滅したら疲労せず
    const s = baseState("t1968_060_b", "attack", "p1")
    enableSoulCore(s, { zone: "reserve" })
    const baltan = createInstance(BALTAN, s.turn, 1)
    const oppSp2 = createInstance(GOMORA, s.turn, 2) // コア2個（1個取っても消滅しない）
    s.players.p1.field.spirits.push(baltan)
    s.players.p2.field.spirits.push(oppSp2)
    s.players.p1.hand.push(HEAT_BLASTER)
    s.players.p1.reserve = 10
    act(s, "p1", { type: "attack", instanceId: baltan.instanceId })
    act(s, "p2", { type: "pass" })
    const countBefore = s.players.p1.field.spirits.length
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(oppSp2.cores === 1 && oppSp2.isRested, "060-2: 消滅しなかった相手スピリットが疲労した")
    assert(s.players.p1.field.spirits.length > countBefore, "060-2: ソウルコア支払いで【分身】が発揮された")

    // 消滅する場合（コア1個）はトラッシュへ行き、ソウルコアなしで支払えば【分身】は発揮されない
    const s2 = baseState("t1968_060_c", "attack", "p1")
    enableSoulCore(s2, { zone: "trash" })
    const baltan2 = createInstance(BALTAN, s2.turn, 1)
    const oppSp1 = createInstance(VANILLA_LOW, s2.turn, 1) // コア1個 → 消滅
    s2.players.p1.field.spirits.push(baltan2)
    s2.players.p2.field.spirits.push(oppSp1)
    s2.players.p1.hand.push(HEAT_BLASTER)
    s2.players.p1.reserve = 10
    act(s2, "p1", { type: "attack", instanceId: baltan2.instanceId })
    act(s2, "p2", { type: "pass" })
    const countBefore2 = s2.players.p1.field.spirits.length
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.field.spirits.length === 0, "060-2: コア1個から1個除去で消滅")
    assert(s2.players.p1.field.spirits.length === countBefore2, "060-2: ソウルコア未使用では【分身】が発揮されない")
}

summary()
