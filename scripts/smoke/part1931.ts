// smoke パート1931（BS42 u15：【アクセル】の残り・5枚）
// 対象: BS42-059 / BS42-071 / BS42-077 / BS42-X02 / BS42-XX01
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    viewFor,
    refreshLevelAsOverrides,
} from "./helpers"
import type { GameState } from "./helpers"
import { attachBrave as attachBraveInst } from "../../server/src/logic/brave"
import { handAbilityEffectiveCost } from "../../shared/cost"
import { accelOf } from "../../shared/rules"
import { handUsageOptions, hasUsableTrashAccel, trashAccelOptions } from "../../shared/rules/handUsage"

function attachBrave(state: GameState, pid: "p1" | "p2", host: ReturnType<typeof createInstance>, braveCardId: string): void {
    attachBraveInst(state, pid, host, createInstance(braveCardId, state.turn, 0))
}

const RED_QUEEN = "BS42-059" // 不思議王国 赤の女王（黄・コスト6・四道/歌鳥/漂精・Lv1:1/Lv2:2/Lv3:3）
const GREEDOG = "BS42-071" // 海賊の神皇グリードッグ・パイレート（青・コスト8・神皇/異合/剣獣・Lv1:1/Lv2:2/Lv3:4）
const SEEROY = "BS42-077" // 海賊銛銃ゼーロイ・シューター（青・ブレイヴ・コスト6・神銃/異合・合体条件コスト5以上）
const DAIMZARK = "BS42-X02" // 闇輝石六将 紫骸龍神ダイムザーク（紫・コスト5・誕晶神/死竜/無魔・Lv1:1/Lv2:3/Lv3:4）
const FRANKELLY = "BS42-XX01" // 道化神レディ・フランケリー（紫・コスト4・道化神・Lv1:1/Lv2:2）

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・スピリット）
const PURPLE_VANILLA = "BS01-030" // スケルトン・ジョー（紫・コスト1・スピリット・アクセルなし）
const PURPLE_ACCEL_DRAW = "BS37-015" // 美麗鬼アラ（紫・フラッシュ【アクセル：コスト3(2)】1ドロー）
const PURPLE_ACCEL_CORE = "BS37-013" // クルセイダードラゴン（紫・フラッシュ【アクセル：コスト4(2)】相手スピリット1体のコア2個をリザーブへ）
const RED_ACCEL_FLASH = "BS37-004" // スピノスレッガー（赤・フラッシュ【アクセル：コスト4(2)】BP+5000）
const SHIDO_SPIRIT = "BS42-049" // 不思議王国トランプの兵隊（黄・コスト2・四道・フラッシュ【アクセル】）
const FLASH_MAGIC_RED = "BS01-116" // フレイムダンス（赤・コスト4・フラッシュ：BP+2000）
const FLASH_MAGIC_BURST = "SD06-016" // 絶甲氷盾（白・コスト4・バースト＋フラッシュ：バトル終了時アタックステップ終了）
const ARMOR_RED_PURPLE = "BS37-043" // 恐竜機ブラキオックス（白・Lv1･Lv2【超装甲：赤/紫/青】）
const COST5_KENJU = "BS42-071" // 異合/剣獣・コスト8（煌臨元としても使える）

function setupBattle(interactive = false): GameState {
    const state = createGame("part1931", { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    state.interactiveTargets = interactive
    state.turn = 2
    state.turnPlayer = "p1"
    state.phase = "attack"
    state.priorityPlayer = "p1"
    state.isFlashTiming = false
    state.players.p1.life = 5
    state.players.p2.life = 5
    state.players.p1.reserve = 10
    state.players.p2.reserve = 10
    state.players.p1.hand = []
    state.players.p2.hand = []
    state.players.p1.tegamoto = []
    state.players.p2.tegamoto = []
    state.players.p1.trashCards = []
    state.players.p2.trashCards = []
    state.players.p1.deck = Array(20).fill(RED_VANILLA)
    state.players.p2.deck = Array(20).fill(RED_VANILLA)
    state.players.p1.soulCore = { zone: "reserve" }
    state.players.p2.soulCore = { zone: "reserve" }
    return state
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RED_QUEEN).name === "不思議王国 赤の女王" && getCard(RED_QUEEN).cost === 6, "BS42-059確認")
    assert(getCard(GREEDOG).name === "海賊の神皇グリードッグ・パイレート" && getCard(GREEDOG).cost === 8, "BS42-071確認")
    assert(getCard(SEEROY).name === "海賊銛銃ゼーロイ・シューター" && getCard(SEEROY).type === "brave", "BS42-077確認")
    assert(getCard(DAIMZARK).name === "闇輝石六将 紫骸龍神ダイムザーク" && getCard(DAIMZARK).cost === 5, "BS42-X02確認")
    assert(getCard(FRANKELLY).name === "道化神レディ・フランケリー" && getCard(FRANKELLY).cost === 4, "BS42-XX01確認")
    assert(getCard(PURPLE_VANILLA).colors.includes("purple") && getCard(PURPLE_VANILLA).type === "spirit", "BS01-030確認")
    assert(getCard(FLASH_MAGIC_BURST).type === "magic", "BS14-090確認")
}

console.log("=== 1. BS42-XX01 道化神レディ・フランケリー（トラッシュ使用・手札への【アクセル】付与・対話） ===")
{
    // トラッシュから【アクセル】使用 → 相手スピリットのコア1個をリザーブへ、カードは手元へ
    const state = setupBattle(false)
    const p1Att = createInstance(RED_VANILLA, 1, 1)
    const p2Sp = createInstance(RED_VANILLA, 1, 3)
    state.players.p1.field.spirits.push(p1Att)
    state.players.p2.field.spirits.push(p2Sp)
    state.players.p1.trashCards = [FRANKELLY]
    state.players.p1.reserve = 4 // 通常コア3＋ソウルコア1（ソウルコアを使わず3支払える）

    handleAction(state, "p1", { type: "attack", instanceId: p1Att.instanceId })
    handleAction(state, "p2", { type: "pass" }) // p1 にフラッシュ優先権

    const trashOpts = trashAccelOptions(state, "p1", 0)
    assert(trashOpts.length === 1 && trashOpts[0]!.usable && trashOpts[0]!.label === "アクセルを使う", "トラッシュのXX01がアクセル使用可")
    assert(hasUsableTrashAccel(state, "p1"), "hasUsableTrashAccelがtrue")

    const err = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-XX01-e1", fromTrash: true })
    assert(err === null, `トラッシュからXX01のアクセル使用成功: ${err ?? "ok"}`)
    assert(p2Sp.cores === 2, "相手スピリットのコアが1個リザーブへ")
    assert(state.players.p1.trashCards.length === 0, "トラッシュから移動した")
    assert(state.players.p1.tegamoto.includes(FRANKELLY), "使用後は手元に置かれる")
    assert(state.players.p1.reserve === 1, "コスト3を支払った（ソウルコア1残り）")
}

{
    // コスト不足ならトラッシュから使用できない
    const state = setupBattle(false)
    const p1Att = createInstance(RED_VANILLA, 1, 1)
    const p2Sp = createInstance(RED_VANILLA, 1, 2)
    state.players.p1.field.spirits.push(p1Att)
    state.players.p2.field.spirits.push(p2Sp)
    state.players.p1.trashCards = [FRANKELLY]
    state.players.p1.reserve = 2 // 軽減なしコスト3に対して不足

    handleAction(state, "p1", { type: "attack", instanceId: p1Att.instanceId })
    handleAction(state, "p2", { type: "pass" })

    const err = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-XX01-e1", fromTrash: true })
    assert(err !== null, "コスト不足ならトラッシュから使用不可")
    assert(state.players.p1.trashCards.includes(FRANKELLY), "カードはトラッシュに残る")
}

{
    // Lv2：手札の【アクセル】を持たない紫スピリットに【アクセル】を付与。既持ち・赤・Lv1には付与しない
    const state = setupBattle(true)
    const frankelly = createInstance(FRANKELLY, 1, 1) // まず Lv1
    const p2a = createInstance(RED_VANILLA, 1, 2)
    const p2b = createInstance(RED_VANILLA, 1, 2)
    state.players.p1.field.spirits.push(frankelly)
    state.players.p2.field.spirits.push(p2a, p2b)
    state.players.p1.hand = [PURPLE_VANILLA, PURPLE_ACCEL_DRAW, RED_VANILLA]

    assert(accelOf(state, "p1", PURPLE_VANILLA, "hand").length === 0, "Lv1では付与しない")

    // Lv2 に上げる
    frankelly.cores = 2
    assert(accelOf(state, "p1", PURPLE_VANILLA, "hand").some((e) => e.id === "BS42-XX01-e1"), "Lv2で紫バニラにXX01のアクセルが付与される")
    assert(accelOf(state, "p1", PURPLE_ACCEL_DRAW, "hand").every((e) => e.id !== "BS42-XX01-e1"), "既に【アクセル】を持つカードには付与しない")
    assert(accelOf(state, "p1", RED_VANILLA, "hand").length === 0, "紫以外のスピリットには付与しない")

    handleAction(state, "p1", { type: "attack", instanceId: frankelly.instanceId })
    handleAction(state, "p2", { type: "pass" })

    const handOpts = handUsageOptions(state, "p1", 0)
    assert(handOpts.some((o) => o.kind === "handAbility" && o.effectId === "BS42-XX01-e1" && o.usable), "handUsageOptionsに付与アクセルが出る")

    // 対話モードで付与された【アクセル】を使用し、p2b を選んで再開
    const err = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-XX01-e1" })
    assert(err === null, `付与アクセル使用成功: ${err ?? "ok"}`)
    assert(state.pendingChoice !== null && state.pendingChoice.pid === "p1", "対象選択で中断する")
    const rErr = handleAction(state, "p1", { type: "resolveChoice", instanceId: p2b.instanceId })
    assert(rErr === null, `対象選択再開成功: ${rErr ?? "ok"}`)
    assert(p2b.cores === 1 && p2a.cores === 2, "選んだp2bからコア1個がリザーブへ")
    assert(state.players.p1.tegamoto.includes(PURPLE_VANILLA), "使用した紫バニラが手元に置かれた")
}

console.log("=== 2. BS42-059 不思議王国 赤の女王（オープン4枚を順番に発揮・0枚召喚・Lv2アタック時） ===")
{
    // 対話モード：4枚オープン中2枚の【アクセル】を好きな順番（2枚目→1枚目）で発揮し、すべて破棄してから自身を召喚
    const state = setupBattle(true)
    const p2Att = createInstance(RED_VANILLA, 1, 2)
    const p2Other = createInstance(RED_VANILLA, 1, 2)
    state.players.p2.field.spirits.push(p2Att, p2Other)
    state.turnPlayer = "p2"
    state.priorityPlayer = "p2"
    state.players.p1.burst = RED_QUEEN
    state.players.p1.burstSet = true
    state.players.p1.deck = [PURPLE_ACCEL_DRAW, RED_VANILLA, PURPLE_ACCEL_CORE, RED_VANILLA, RED_VANILLA, RED_VANILLA]
    const handBefore = state.players.p1.hand.length

    handleAction(state, "p2", { type: "attack", instanceId: p2Att.instanceId })
    handleAction(state, "p1", { type: "pass" })
    handleAction(state, "p2", { type: "pass" })
    handleAction(state, "p1", { type: "takeLife" })

    // バースト発動確認
    assert(state.pendingChoice !== null && state.pendingChoice.pid === "p1", "バースト発動確認で中断")
    handleAction(state, "p1", { type: "resolveChoice", option: "発動する" })

    // 4枚オープン後、2枚の【アクセル】のうちどちらを先に発揮するか選択（index 2 = PURPLE_ACCEL_CORE を先に選ぶ）
    assert(state.pendingChoice !== null && state.pendingChoice.cardZone === "reveal", "先に発揮するアクセル選択で中断")
    handleAction(state, "p1", { type: "resolveChoice", cardIndex: 2 })
    // PURPLE_ACCEL_CORE（相手スピリット1体のコア2個をリザーブへ）の対象選択
    assert(state.pendingChoice !== null && state.pendingChoice.kind === "target", "1枚目のアクセル対象選択で中断")
    handleAction(state, "p1", { type: "resolveChoice", instanceId: p2Other.instanceId })
    // 2枚目のアクセル（PURPLE_ACCEL_DRAW）は1枚残りなので自動発揮 → 1ドロー → 残り2枚破棄 → 赤の女王召喚
    if (state.pendingChoice?.kind === "option") {
        // 任意確認があれば承諾
        const firstOpt = state.pendingChoice.options?.[0]
        if (firstOpt !== undefined) handleAction(state, "p1", { type: "resolveChoice", option: firstOpt })
    }
    assert(state.players.p1.hand.length === handBefore + 1, "PURPLE_ACCEL_DRAWで1ドローした")
    assert(state.players.p1.tegamoto.length === 0, "発揮したアクセルは手元に置かれない")
    assert(state.players.p1.trashCards.includes(PURPLE_ACCEL_DRAW) && state.players.p1.trashCards.includes(PURPLE_ACCEL_CORE), "発揮したアクセルは破棄される")
    assert(state.players.p1.trashCards.length === 4, "オープンした4枚すべてが破棄される")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === RED_QUEEN), "最後に赤の女王がコストを支払わずに召喚された")
}

{
    // 0枚でも自身を召喚する
    const state = setupBattle(false)
    const p2Att = createInstance(RED_VANILLA, 1, 1)
    state.players.p2.field.spirits.push(p2Att)
    state.turnPlayer = "p2"
    state.priorityPlayer = "p2"
    state.players.p1.burst = RED_QUEEN
    state.players.p1.burstSet = true
    state.players.p1.deck = [RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA, RED_VANILLA]

    handleAction(state, "p2", { type: "attack", instanceId: p2Att.instanceId })
    handleAction(state, "p1", { type: "pass" })
    handleAction(state, "p2", { type: "pass" })
    handleAction(state, "p1", { type: "takeLife" })

    assert(state.players.p1.trashCards.length === 4, "アクセル0枚でも4枚破棄")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === RED_QUEEN), "アクセル0枚でも召喚される")
}

{
    // Lv2アタック時：手元の系統「四道」スピリット1枚につきBP-3000・BP0破壊。Lv1では発揮しない
    const state = setupBattle(false)
    const queen = createInstance(RED_QUEEN, 1, 2) // Lv2
    const enemy = createInstance(RED_VANILLA, 1, 1) // BP3000
    state.players.p1.field.spirits.push(queen)
    state.players.p1.tegamoto = [SHIDO_SPIRIT]
    state.players.p2.field.spirits.push(enemy)

    handleAction(state, "p1", { type: "attack", instanceId: queen.instanceId })
    assert(state.players.p2.field.spirits.length === 0, "手元の四道1枚でBP-3000しBP0破壊")
}

console.log("=== 3. BS42-071 海賊の神皇グリードッグ・パイレート（煌臨・相手手札破棄＆発揮・Q6779〜Q6780・合体時アタック） ===")
{
    // 手札《煌臨》→ 相手手札の【アクセル】スピリットを破棄＆発揮（相手トラッシュに残る）
    const state = setupBattle(false)
    const base = createInstance(COST5_KENJU, 1, 2) // 異合/剣獣＆コスト8
    const p2Sp = createInstance(RED_VANILLA, 1, 3)
    state.players.p1.field.spirits.push(base)
    state.players.p1.hand = [GREEDOG]
    state.players.p1.soulCore = { zone: "reserve" }
    state.players.p2.field.spirits.push(p2Sp)
    state.players.p2.hand = [PURPLE_ACCEL_CORE]

    handleAction(state, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(state, "p2", { type: "pass" })
    const kErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kErr === null, `グリードッグ煌臨成功: ${kErr ?? "ok"}`)
    assert(state.players.p2.hand.length === 0, "相手の手札からアクセル持ちを破棄した")
    assert(state.players.p2.trashCards.includes(PURPLE_ACCEL_CORE), "破棄したカードは相手のトラッシュに残る")
    assert(state.players.p1.tegamoto.length === 0, "自分の手元には置かれない")
    assert(p2Sp.cores === 1, "発揮した相手のPURPLE_ACCEL_COREで相手スピリットからコア2個をリザーブへ")
}

{
    // 相手手札のマジック（バースト＋フラッシュ持ち BS14-090）を破棄 → フラッシュ効果を発揮、バーストは使えない（Q6779）。
    // 対話モードで相手手札選択(viewForにcardIds付与)＆発揮を断る動きも確認
    const state = setupBattle(true)
    const base = createInstance(COST5_KENJU, 1, 2)
    state.players.p1.field.spirits.push(base)
    state.players.p1.hand = [GREEDOG]
    state.players.p1.soulCore = { zone: "reserve" }
    state.players.p2.hand = [RED_VANILLA, FLASH_MAGIC_BURST, FLASH_MAGIC_RED]

    handleAction(state, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(state, "p2", { type: "pass" })
    const kErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kErr === null, `対話モード煌臨成功: ${kErr ?? "ok"}`)
    assert(state.pendingChoice !== null && state.pendingChoice.cardZone === "reveal" && state.revealedCards?.cardIds.length === 3, "相手の手札3枚すべてを見て選ぶ")
    const v = viewFor(state, { kind: "player", pid: "p1" })
    assert(v.revealedCards?.cardIds.length === 3 && v.pendingChoice?.cardIndices?.length === 2, "選べるのはマジックの2枚だけで、残りも見える")

    // BS14-090（index 1）を選んで破棄
    handleAction(state, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(state.pendingChoice !== null && state.pendingChoice.kind === "option" && state.pendingChoice.optional === true, "効果を発揮するかの任意確認で中断（バースト選択肢は出ない）")
    assert(state.pendingChoice!.options!.every((o) => !o.includes("バースト")), "バースト効果は選択肢に出ない（Q6779）")
    // 発揮を断る（スキップ）
    handleAction(state, "p1", { type: "resolveChoice" })
    assert(state.players.p2.trashCards.includes(FLASH_MAGIC_BURST) && state.players.p2.hand.length === 2, "断ってもカードは相手トラッシュに破棄されたまま。残り2枚は手札に戻る")
}

{
    // Q6779：トラッシュにあるカードの効果を使えない間（BS34-055 降魔明王）は、破棄はするが発揮できない。トラッシュからの使用（XX01）もできない
    const state = setupBattle(false)
    const base = createInstance(COST5_KENJU, 1, 2)
    const p2Sp = createInstance(RED_VANILLA, 1, 3)
    state.players.p1.field.spirits.push(base)
    state.players.p1.hand = [GREEDOG]
    state.players.p1.trashCards = [FRANKELLY]
    state.players.p1.soulCore = { zone: "reserve" }
    state.players.p2.field.spirits.push(p2Sp, createInstance("BS34-055", 1, 1))
    state.players.p2.hand = [PURPLE_ACCEL_CORE]
    refreshLevelAsOverrides(state)
    handleAction(state, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(state, "p2", { type: "pass" })
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS42-XX01-e1", fromTrash: true }) !== null, "トラッシュの効果を使えない間は、XX01 をトラッシュから使えない")
    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "煌臨する")
    assert(state.players.p2.trashCards.includes(PURPLE_ACCEL_CORE) && p2Sp.cores === 3, "Q6779：破棄はするが、その効果は発揮できない")
}

{
    // 色を無いものとして扱っていても（BS42-026 Lv2）、X02 の「紫の【アクセル】」には当たる
    const state = setupBattle(false)
    state.players.p1.field.spirits.push(createInstance(DAIMZARK, 1, 1), createInstance("BS42-026", 1, 5))
    refreshLevelAsOverrides(state)
    const eff = getCard(PURPLE_ACCEL_CORE).effects.find((e) => e.kind === "handActivated")!
    if (eff.kind !== "handActivated" || !("pay" in eff.cost)) throw new Error("【アクセル】でない")
    assert(handAbilityEffectiveCost(state, "p1", eff.cost.pay, eff.cost.reduction, getCard(PURPLE_ACCEL_CORE), "hand") <= 2, "無色として扱う間もコスト2(紫1)になる")
}

{
    // Q6780：発揮する効果の色は相手のカードの色（紫のアクセルは【超装甲：紫】に防がれる）
    const state = setupBattle(false)
    const base = createInstance(COST5_KENJU, 1, 2)
    const armored = createInstance(ARMOR_RED_PURPLE, 1, 3) // 【超装甲：赤/紫/青】
    state.players.p1.field.spirits.push(base)
    state.players.p1.hand = [GREEDOG]
    state.players.p1.soulCore = { zone: "reserve" }
    state.players.p2.field.spirits.push(armored)
    state.players.p2.hand = [PURPLE_ACCEL_CORE]

    handleAction(state, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(state, "p2", { type: "pass" })
    handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(armored.cores === 3, "Q6780：相手の紫カードの色で解決されるため超装甲：紫に防がれる")
}

{
    // 対象なしなら見るだけで終わる＋【合体時】Lv2アタック時にも同じ動作が走る
    const state = setupBattle(false)
    const greedog = createInstance(GREEDOG, 1, 2) // Lv2
    attachBrave(state, "p1", greedog, SEEROY)
    state.players.p1.field.spirits.push(greedog)
    state.players.p2.hand = [RED_VANILLA] // マジックもアクセルもなし

    handleAction(state, "p1", { type: "attack", instanceId: greedog.instanceId })
    assert(state.players.p2.hand.length === 1 && !state.players.p2.trashCards.includes(RED_VANILLA), `対象が無ければ見るだけで破棄しない（手札 ${state.players.p2.hand.length}・トラッシュ ${state.players.p2.trashCards.join(",")}）`)

    // もう1回、相手手札にマジックがある状態で合体時Lv2アタック
    const state2 = setupBattle(false)
    const greedog2 = createInstance(GREEDOG, 1, 2) // Lv2
    attachBrave(state2, "p1", greedog2, SEEROY)
    state2.players.p1.field.spirits.push(greedog2)
    state2.players.p2.hand = [FLASH_MAGIC_RED]

    handleAction(state2, "p1", { type: "attack", instanceId: greedog2.instanceId })
    assert(state2.players.p2.hand.length === 0 && state2.players.p2.trashCards.includes(FLASH_MAGIC_RED), "合体時Lv2アタック時で相手手札のマジックを破棄＆発揮")
}

console.log("=== 4. BS42-077 海賊銛銃ゼーロイ・シューター（装填・使用の代価1個/煌臨中3個・Q20628） ===")
{
    // 【装填】：スピリット状態の077にグリードッグを煌臨でき、077が合体する
    const state = setupBattle(false)
    const seeroy = createInstance(SEEROY, 1, 1)
    state.players.p1.field.spirits.push(seeroy)
    state.players.p1.hand = [GREEDOG]
    state.players.p1.soulCore = { zone: "reserve" }

    handleAction(state, "p1", { type: "attack", instanceId: seeroy.instanceId })
    handleAction(state, "p2", { type: "pass" })
    const kErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: seeroy.instanceId })
    assert(kErr === null, `【装填】で077に煌臨成功: ${kErr ?? "ok"}`)
    const host = state.players.p1.field.spirits.find((s) => s.cardId === GREEDOG)
    assert(host !== undefined && (host.braveRefs?.length ?? 0) === 1, "【装填】で煌臨元077がグリードッグに合体した")
}

{
    // 非煌臨の合体スピリットがアタック中：代価1個（リザーブ→トラッシュ）。払えなければ不可、払えれば1個減る
    const state = setupBattle(false)
    const host = createInstance(GREEDOG, 1, 1) // Lv1（アタック時なし）、非煌臨
    attachBrave(state, "p1", host, SEEROY)
    state.players.p1.field.spirits.push(host)
    state.players.p2.hand = [PURPLE_ACCEL_DRAW, FLASH_MAGIC_RED]
    state.players.p2.soulCore = { zone: "trash" }
    state.players.p2.reserve = 3 // PURPLE_ACCEL_DRAW コスト3 → 払うとリザーブ0で代価1個が払えない

    handleAction(state, "p1", { type: "attack", instanceId: host.instanceId })
    const failErr = handleAction(state, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-015-e1" })
    assert(failErr !== null && failErr.includes("効果により"), `代価1個を払えないならアクセル使用不可（Q20628）: ${failErr ?? "ok"}`)
    assert(state.players.p2.hand.includes(PURPLE_ACCEL_DRAW) && state.players.p2.reserve === 3, "カードを見せずコアも減らない")

    // リザーブを4に増やせば コスト3＋代価1 で使用可
    state.players.p2.reserve = 4
    const okErr = handleAction(state, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-015-e1" })
    assert(okErr === null, `代価1個を払ってアクセル使用成功: ${okErr ?? "ok"}`)
    assert(state.players.p2.reserve === 0 && state.players.p2.trashCores === 4, "コスト3＋代価1個がトラッシュへ")
}

{
    // 【煌臨中】の合体スピリットがアタック中：代価3個。リザーブ2余りでは不可、3余りなら可
    const state = setupBattle(false)
    const host = createInstance(GREEDOG, 1, 1)
    host.kourinOrigins = [COST5_KENJU]
    attachBrave(state, "p1", host, SEEROY)
    state.players.p1.field.spirits.push(host)
    state.players.p2.hand = [FLASH_MAGIC_RED] // コスト4
    state.players.p2.soulCore = { zone: "trash" }
    state.players.p2.reserve = 6 // 4 + 2（代価3に1不足）

    handleAction(state, "p1", { type: "attack", instanceId: host.instanceId })
    const failErr = handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(failErr !== null && failErr.includes("効果により"), `煌臨中の代価3個を払えなければマジック使用不可: ${failErr ?? "ok"}`)

    state.players.p2.reserve = 7 // 4 + 3
    const okErr = handleAction(state, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(okErr === null, `煌臨中の代価3個を払ってマジック使用成功: ${okErr ?? "ok"}`)
    assert(state.players.p2.reserve === 0 && state.players.p2.trashCores === 7, "コスト4＋代価3個がトラッシュへ")
}

{
    // 非合体（スピリット状態の077）アタック時は代価なし
    const state = setupBattle(false)
    const seeroy = createInstance(SEEROY, 1, 1)
    state.players.p1.field.spirits.push(seeroy)
    state.players.p2.hand = [PURPLE_ACCEL_DRAW]
    state.players.p2.soulCore = { zone: "trash" }
    state.players.p2.reserve = 3

    handleAction(state, "p1", { type: "attack", instanceId: seeroy.instanceId })
    const okErr = handleAction(state, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-015-e1" })
    assert(okErr === null, `非合体時は代価なしで使用成功: ${okErr ?? "ok"}`)
}

console.log("=== 5. BS42-X02 闇輝石六将 紫骸龍神ダイムザーク（召喚時回収・コスト置換・【闇奥義・天獄】） ===")
{
    // 召喚時：トラッシュの【アクセル】スピリットを好きなだけ手札へ（非アクセルは戻さない）
    const state = setupBattle(false)
    state.phase = "main"
    state.players.p1.hand = [DAIMZARK]
    state.players.p1.trashCards = [PURPLE_ACCEL_DRAW, PURPLE_ACCEL_CORE, PURPLE_VANILLA]
    state.players.p1.reserve = 10

    const sErr = handleAction(state, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(sErr === null, `ダイムザーク召喚成功: ${sErr ?? "ok"}`)
    assert(state.players.p1.hand.includes(PURPLE_ACCEL_DRAW) && state.players.p1.hand.includes(PURPLE_ACCEL_CORE), "アクセル持ち2枚を手札に戻した")
    assert(!state.players.p1.hand.includes(PURPLE_VANILLA) && state.players.p1.trashCards.includes(PURPLE_VANILLA), "非アクセルはトラッシュに残る")
}

{
    // コスト置換：お互いのアタックステップ中、紫の【アクセル】をコスト2(紫1)として扱う。赤やメインステップは対象外
    const state = setupBattle(false)
    const daim = createInstance(DAIMZARK, 1, 1) // 紫シンボル1つ
    state.players.p1.field.spirits.push(daim)
    state.players.p1.hand = [PURPLE_ACCEL_CORE, RED_ACCEL_FLASH]
    const purpleEff = getCard(PURPLE_ACCEL_CORE).effects.find((e) => e.kind === "handActivated")!
    const redEff = getCard(RED_ACCEL_FLASH).effects.find((e) => e.kind === "handActivated")!
    if (purpleEff.kind !== "handActivated" || !("pay" in purpleEff.cost)) throw new Error("紫アクセル確認失敗")
    if (redEff.kind !== "handActivated" || !("pay" in redEff.cost)) throw new Error("赤アクセル確認失敗")

    // アタックステップ中：紫アクセル(元4(2)) → コスト2(紫1) → 紫シンボル1つで実効コスト1
    assert(handAbilityEffectiveCost(state, "p1", purpleEff.cost.pay, purpleEff.cost.reduction, getCard(PURPLE_ACCEL_CORE), "hand") === 1, "アタックステップ中、紫アクセルは2(紫1)で実効1")
    // 赤アクセルは変わらない（元4(2)、赤シンボル0なので実効4）
    assert(handAbilityEffectiveCost(state, "p1", redEff.cost.pay, redEff.cost.reduction, getCard(RED_ACCEL_FLASH), "hand") === 4, "赤アクセルには適用されない")

    // メインステップ中は対象外（元4(2)、紫シンボル1つなので実効3）
    state.phase = "main"
    assert(handAbilityEffectiveCost(state, "p1", purpleEff.cost.pay, purpleEff.cost.reduction, getCard(PURPLE_ACCEL_CORE), "hand") === 3, "メインステップ中は適用されない")
}

{
    // Lv2【闇奥義・天獄】：フィールド+手元が紫のみ10枚以上で発揮。9枚・他色1枚混入・Lv1は不発
    const runTengoku = (cores: number, tegamoto: string[]): { p1Life: number; p2Life: number } => {
        const state = setupBattle(false)
        const daim = createInstance(DAIMZARK, 1, cores)
        state.players.p1.field.spirits.push(daim)
        state.players.p1.tegamoto = tegamoto
        state.players.p1.life = 3
        state.players.p2.life = 5
        handleAction(state, "p1", { type: "attack", instanceId: daim.instanceId })
        return { p1Life: state.players.p1.life, p2Life: state.players.p2.life }
    }

    // 場1 + 手元9 = 紫のみ10枚、Lv2(3コア) → 相手ライフ-2(ボイド)、自分ライフ+2
    const ok = runTengoku(3, Array(9).fill(PURPLE_VANILLA))
    assert(ok.p2Life === 3 && ok.p1Life === 5, "紫のみ10枚・Lv2で闇奥義・天獄が発揮")

    // 場1 + 手元8 = 9枚 → 不発
    const nine = runTengoku(3, Array(8).fill(PURPLE_VANILLA))
    assert(nine.p2Life === 5 && nine.p1Life === 3, "9枚では不発")

    // 場1 + 手元9（うち赤1枚混入）= 10枚だが他色あり → 不発
    const mixed = runTengoku(3, [...Array(8).fill(PURPLE_VANILLA), RED_VANILLA])
    assert(mixed.p2Life === 5 && mixed.p1Life === 3, "他色1枚混入では不発")

    // Lv1(1コア) → 不発
    const lv1 = runTengoku(1, Array(9).fill(PURPLE_VANILLA))
    assert(lv1.p2Life === 5 && lv1.p1Life === 3, "Lv1では不発")
}

console.log("✅ part1931 すべて通過")
