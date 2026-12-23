// smoke パート1402（BS32 u13：F26 Sバーストの召喚元種別／F27 バースト自身の配置／F28 数指定の配置。issue #1202）
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { activateBurstCard } from "../../server/src/logic/keywords/burst"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { countCards } from "./countCards"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BRAVE_SUMMON = "BS10-064" // 骸戦車ゲパルバート（ブレイヴ・召喚時1枚ドロー）
const ULT_SUMMON = "BS25-062" // アルティメット・ガラドルグ（青アルティメット・召喚時ネクサス配置）
const U_HAND_ULT = "BS28-064" // 獣極天ユキヒョードル（青・Uハンド：青）

// 場面用：既定のバースト（スピリット／ブレイヴの召喚後）。1枚引く
const TEST_DEFAULT_BURST = "TEST-1202-DEFAULT-BURST"
CARD_DB.set(TEST_DEFAULT_BURST, {
    ...getCard(VANILLA),
    cardId: TEST_DEFAULT_BURST,
    name: "場面用既定バースト",
    type: "magic",
    effects: [
        {
            id: "TEST-1202-DEFAULT-BURST-e1",
            kind: "burst",
            event: "opponentSummonEffectResolved",
            action: { type: "draw", count: 1 },
        } as never,
    ],
} as never)
// 場面用：配置時に相手1体を破壊するネクサス（選択待ちが出る）
const TEST_DEPLOY_CHOICE = "TEST-1202-DEPLOY-CHOICE"
CARD_DB.set(TEST_DEPLOY_CHOICE, {
    ...getCard("BS32-071"),
    cardId: TEST_DEPLOY_CHOICE,
    name: "場面用配置時破壊ネクサス",
    effects: [
        {
            id: "TEST-1202-DEPLOY-CHOICE-e1",
            kind: "triggered",
            trigger: "onDeploy",
            levels: [1],
            optional: false,
            action: { type: "destroy", count: 1 },
        } as never,
    ],
})
// 場面用：配置時に1枚引くネクサス
const TEST_DEPLOY_DRAW = "TEST-1202-DEPLOY-DRAW"
CARD_DB.set(TEST_DEPLOY_DRAW, {
    ...getCard("BS32-071"),
    cardId: TEST_DEPLOY_DRAW,
    name: "場面用配置時ドローネクサス",
    effects: [
        {
            id: "TEST-1202-DEPLOY-DRAW-e1",
            kind: "triggered",
            trigger: "onDeploy",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        } as never,
    ],
})
// 場面用：コストを支払わなければ配置できないネクサスのSバースト（自身を配置する）
const TEST_NO_FREE = "TEST-1202-NO-FREE"
CARD_DB.set(TEST_NO_FREE, {
    ...getCard("BS32-071"),
    cardId: TEST_NO_FREE,
    name: "場面用配置禁止ネクサス",
    effects: [
        { id: "TEST-1202-NO-FREE-e1", kind: "noFreeSummon", levels: null } as never,
        {
            id: "TEST-1202-NO-FREE-e2",
            kind: "burst",
            event: "ownLifeLost",
            sBurst: true,
            action: { type: "deployNexus", from: "burst" },
        } as never,
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS32-054").name === "鉄拳明王" && getCard("BS32-054").type === "spirit", "054は鉄拳明王")
    assert(getCard("BS32-070").name === "芙蓉の五重塔" && getCard("BS32-070").type === "nexus", "070は芙蓉の五重塔")
    assert(getCard("BS32-071").name === "No.26 キャピタルキャピタル" && getCard("BS32-071").type === "nexus", "071はキャピタルキャピタル")
    assert(getCard("BS32-082").name === "観音千撃掌" && getCard("BS32-082").type === "magic", "082は観音千撃掌")
    assert(getCard("BS32-083").name === "クラッシュアンドビルド" && getCard("BS32-083").type === "magic", "083はクラッシュアンドビルド")
    assert(getCard("BS32-X06").name === "蓮華王センジュ" && getCard("BS32-X06").type === "spirit", "X06は蓮華王センジュ")
    assert(getCard(BRAVE_SUMMON).type === "brave", "場面用ブレイヴはブレイヴ")
    assert(getCard(ULT_SUMMON).type === "ultimate", "場面用アルティメットはアルティメット")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn - 1, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
    return inst
}
function setBurst(s: GameState, pid: PlayerId, cardId: string): void {
    s.players[pid].burst = cardId
    s.players[pid].burstSet = true
}
function answer(s: GameState, pid: PlayerId, option: string): void {
    assert(s.pendingChoice?.options?.includes(option) === true, `「${option}」を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}／${(s.pendingChoice?.options ?? []).join("・")}）`)
    assert(act(s, pid, { type: "resolveChoice", option }) === null, `「${option}」を選ぶ`)
}
function answerCard(s: GameState, pid: PlayerId, cardIndex: number): void {
    assert(s.pendingChoice?.cardIndices?.includes(cardIndex) === true, `カード${cardIndex}を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    assert(act(s, pid, { type: "resolveChoice", cardIndex }) === null, `カード${cardIndex}を選ぶ`)
}
function answerTarget(s: GameState, pid: PlayerId, instanceId: string): void {
    assert(s.pendingChoice?.candidates?.includes(instanceId) === true, `対象を選べる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    assert(act(s, pid, { type: "resolveChoice", instanceId }) === null, "対象を選ぶ")
}
function skip(s: GameState, pid: PlayerId): void {
    assert(s.pendingChoice?.optional === true, `スキップできる（${s.pendingChoice?.prompt ?? "選択待ちなし"}）`)
    assert(act(s, pid, { type: "resolveChoice" }) === null, "スキップする")
}
const nexusIds = (s: GameState, pid: PlayerId): string[] => s.players[pid].field.nexuses.map((x) => x.cardId)
const spiritIds = (s: GameState, pid: PlayerId): string[] => s.players[pid].field.spirits.map((x) => x.cardId)
function totalCores(s: GameState, pid: PlayerId): number {
    const p = s.players[pid]
    return (
        p.reserve +
        p.trashCores +
        p.field.spirits.reduce((n, x) => n + x.cores, 0) +
        p.field.ultimates.reduce((n, x) => n + x.cores, 0) +
        p.field.nexuses.reduce((n, x) => n + x.cores, 0)
    )
}

console.log("=== F28 条件1：置くコアの合計はリザーブを超えない ===")
{
    const s = game("1402-f28-cores")
    s.players.p1.reserve = 2
    s.players.p1.hand = ["BS32-071"]
    s.players.p1.trashCards = ["BS32-070"]
    setBurst(s, "p1", "BS32-054")
    const cardsBefore = countCards(s)
    const coresBefore = totalCores(s, "p1")
    assert(activateBurstCard(s, "p1", "BS32-054", "set", true), "054のSバーストを発動する")
    answer(s, "p1", "手札から選ぶ")
    answerCard(s, "p1", 0)
    answerCard(s, "p1", 0) // 手札が空になったのでトラッシュの候補が直接出る
    // 1枚目：リザーブ2個まで選べる
    assert(JSON.stringify(s.pendingChoice?.options) === JSON.stringify(["コア0個（Lv1）", "コア1個（Lv1）", "コア2個（Lv1）"]), "1枚目は2個まで選べる")
    answer(s, "p1", "コア2個（Lv1）")
    // 2枚目は0個しか選べないので、1枚配置と同じく聞かずに配置される
    assert(nexusIds(s, "p1").join(",") === "BS32-071,BS32-070", "手札とトラッシュから2枚配置された")
    assert(s.players.p1.field.nexuses[0]?.cores === 2 && s.players.p1.field.nexuses[1]?.cores === 0, "1枚目に2個、2枚目は0個")
    // その後に054自身の召喚（置くコアは場の071から払う）
    answer(s, "p1", "コア1個（Lv1）")
    assert(spiritIds(s, "p1").includes("BS32-054"), "054自身が召喚された")
    assert(totalCores(s, "p1") === coresBefore, "配置と召喚の前後でコア総数は変わらない")
    assert(countCards(s) === cardsBefore, "カード総数は変わらない")
    assert(!s.pendingChoice, "選択待ちは残らない")
}

console.log("=== F28：リザーブ0個でも場のコアを1枚ずつ置くコアに回せる ===")
{
    const s = game("1402-f28-field-cores")
    const carrier = put(s, "p1", VANILLA, 3)
    s.players.p1.reserve = 0
    s.players.p1.hand = ["BS32-071"]
    s.players.p1.trashCards = ["BS32-070"]
    setBurst(s, "p1", "BS32-054")
    const cardsBefore = countCards(s)
    const coresBefore = totalCores(s, "p1")
    assert(activateBurstCard(s, "p1", "BS32-054", "set", true), "054のSバーストを発動する")
    answer(s, "p1", "手札から選ぶ")
    answerCard(s, "p1", 0)
    answerCard(s, "p1", 0)
    answer(s, "p1", "コア1個（Lv1）")
    answer(s, "p1", "コア1個（Lv1）")
    assert(nexusIds(s, "p1").join(",") === "BS32-071,BS32-070", "手札とトラッシュから2枚配置された")
    assert(s.players.p1.field.nexuses.every((n) => n.cores === 1), "場のコアを1個ずつ回した")
    assert(carrier.cores === 1 && s.players.p1.reserve === 0, "場のスピリットから2個移った")
    answer(s, "p1", "コア1個（Lv1）")
    assert(spiritIds(s, "p1").includes("BS32-054"), "054自身が召喚された")
    assert(totalCores(s, "p1") === coresBefore, "配置と召喚の前後でコア総数は変わらない")
    assert(countCards(s) === cardsBefore, "カード総数は変わらない")
    assert(!s.pendingChoice, "選択待ちは残らない")
}

console.log("=== F28：場にソウルコアがあるときも総数が変わらない ===")
{
    const s = game("1402-f28-field-soul")
    enableSoulCore(s)
    const carrier = put(s, "p1", VANILLA, 3, true) // 通常3＋ソウル1
    s.players.p1.reserve = 0
    s.players.p1.hand = ["BS32-071", "BS32-070"]
    const coresBefore = totalCores(s, "p1")
    resolveAction(s, "p1", null, { type: "deployNexus", from: "hand", count: 2, optional: true } as never)
    answerCard(s, "p1", 0)
    answerCard(s, "p1", 1)
    answer(s, "p1", "コア1個（Lv1）")
    answer(s, "p1", "コア1個（Lv1）")
    assert(s.players.p1.field.nexuses.every((n) => n.cores === 1), "通常コアを1個ずつ回した")
    assert(carrier.cores === 2 && s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === carrier.instanceId, "ソウルコアは場のスピリットに残る")
    assert(totalCores(s, "p1") === coresBefore, "コア総数は変わらない")
    assert(!s.pendingChoice, "選択待ちは残らない")
}

console.log("=== F28：リザーブのソウルコアは1枚目だけに充て、2枚目で数え直さない ===")
{
    const s = game("1402-f28-reserve-soul")
    enableSoulCore(s)
    s.players.p1.reserve = 1 // ソウルコアだけ
    s.players.p1.hand = ["BS32-071", "BS32-070"]
    const coresBefore = totalCores(s, "p1")
    resolveAction(s, "p1", null, { type: "deployNexus", from: "hand", count: 2, optional: true } as never)
    answerCard(s, "p1", 0)
    answerCard(s, "p1", 1)
    answer(s, "p1", "コア1個（Lv1）")
    assert(nexusIds(s, "p1").join(",") === "BS32-071,BS32-070", "2枚目を聞かずに配置まで進む")
    assert(s.players.p1.field.nexuses[0]?.cores === 1 && s.players.p1.field.nexuses[0]?.soulCoreOn === true, "1枚目にソウルコアが置かれた")
    assert(s.players.p1.field.nexuses[1]?.cores === 0, "2枚目は0個")
    assert(s.players.p1.reserve === 0 && totalCores(s, "p1") === coresBefore, "リザーブは負にならずコア総数も変わらない")
    assert(!s.pendingChoice, "選択待ちは残らない")
}

console.log("=== F28：1枚目に充てたリザーブのソウルコアは、2枚目に重ねて充てられない ===")
{
    const s = game("1402-f28-soul-twice")
    enableSoulCore(s)
    const carrier = put(s, "p1", VANILLA, 3)
    s.players.p1.reserve = 1 // ソウルコアだけ
    s.players.p1.hand = ["BS32-071", "BS32-070"]
    const coresBefore = totalCores(s, "p1")
    resolveAction(s, "p1", null, { type: "deployNexus", from: "hand", count: 2, optional: true } as never)
    answerCard(s, "p1", 0)
    answerCard(s, "p1", 1)
    const soul = { type: "resolveChoice", option: "コア1個（Lv1）", paySoulCoreFromReserve: true } as const
    assert(act(s, "p1", soul) === null, "1枚目にソウルコアを充てる")
    assert(act(s, "p1", soul) !== null, "2枚目に同じソウルコアは充てられない")
    assert(act(s, "p1", { type: "resolveChoice", option: "コア1個（Lv1）", paySources: [{ instanceId: carrier.instanceId, count: 1 }] }) === null, "2枚目には場のコアを回す")
    assert(s.players.p1.field.nexuses[0]?.cores === 1 && s.players.p1.field.nexuses[0]?.soulCoreOn === true, "1枚目にソウルコアが置かれた")
    assert(s.players.p1.field.nexuses[1]?.cores === 1 && carrier.cores === 2 && s.players.p1.reserve === 0, "2枚目に場のコアが置かれた")
    assert(s.players.p1.trashCores === 0 && totalCores(s, "p1") === coresBefore, "コア総数は変わらない")
}

console.log("=== 1枚だけ配置するとき・バーストから配置するとき：リザーブのソウルコアは置いた先へ移る ===")
for (const from of ["hand", "burst"] as const) {
    const s = game(`1402-single-soul-${from}`)
    enableSoulCore(s)
    s.players.p1.reserve = 1 // ソウルコアだけ
    if (from === "hand") s.players.p1.hand = ["BS32-071"]
    else setBurst(s, "p1", "BS32-071")
    const coresBefore = totalCores(s, "p1")
    if (from === "hand") resolveAction(s, "p1", null, { type: "deployNexus", from: "hand" } as never)
    else assert(activateBurstCard(s, "p1", "BS32-071", "set", true), "071のSバーストを発動する")
    if (s.pendingChoice?.cardIndices) answerCard(s, "p1", 0)
    answer(s, "p1", "コア1個（Lv1）")
    const nexus = s.players.p1.field.nexuses[0]
    assert(nexus?.cores === 1 && nexus.soulCoreOn === true && s.players.p1.soulCore?.zone === "instance", `${from}：ソウルコアがネクサスに置かれた`)
    assert(s.players.p1.reserve === 0 && totalCores(s, "p1") === coresBefore, `${from}：コア総数は変わらない`)
}

console.log("=== F28：配置できなくなった札へ引いたコアはリザーブへ戻る ===")
{
    const s = game("1402-f28-refund")
    s.players.p1.reserve = 8 // 2枚ぶん2個を引いた後の想定
    s.players.p1.hand = [VANILLA, "BS32-071"]
    resolveAction(s, "p1", null, {
        type: "deployNexus",
        from: "hand",
        count: 2,
        optional: true,
        picked: [
            { zone: "hand", index: 0, placeCores: 2, coresDrawn: true },
            { zone: "hand", index: 1 },
        ],
        coreAskAt: 1,
        placeCores: 1,
    } as never)
    assert(nexusIds(s, "p1").join(",") === "BS32-071", "配置できる札だけ配置された")
    assert(s.players.p1.field.nexuses[0]?.cores === 1, "配置された札には引いた1個が置かれた")
    assert(s.players.p1.reserve === 9, "配置できなかった札へ引いた2個がリザーブへ戻った")
    assert(s.players.p1.hand.includes(VANILLA), "配置できなかった札は手札に残る")
}

console.log("=== F28 条件2：配置時効果は全部出た後に選んだ順、選択待ちでも後ろが失われない ===")
{
    const s = game("1402-f28-order")
    const victim = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TEST_DEPLOY_CHOICE, TEST_DEPLOY_DRAW]
    setBurst(s, "p1", "BS32-054")
    const handBefore = s.players.p1.hand.length
    assert(activateBurstCard(s, "p1", "BS32-054", "set", true), "054のSバーストを発動する")
    answerCard(s, "p1", 0)
    answerCard(s, "p1", 1)
    answer(s, "p1", "コア0個（Lv1）")
    answer(s, "p1", "コア0個（Lv1）")
    assert(nexusIds(s, "p1").join(",") === `${TEST_DEPLOY_CHOICE},${TEST_DEPLOY_DRAW}`, "2枚とも場に出ている")
    answer(s, "p1", "1. アキラの場面用配置時破壊ネクサス")
    assert(s.pendingChoice?.candidates?.includes(victim.instanceId) === true, "1枚目の配置時効果（破壊対象）の選択待ち")
    assert(s.players.p1.hand.length === handBefore - 2, "2枚目の配置時効果（ドロー）はまだ")
    assert(!spiritIds(s, "p1").includes("BS32-054"), "054自身の召喚はまだ")
    answerTarget(s, "p1", victim.instanceId)
    assert(spiritIds(s, "p2").filter((c) => c === VANILLA).length === 1, "1枚目の配置時効果で破壊された")
    assert(s.players.p1.hand.length === handBefore - 1, "2枚目の配置時効果で1枚引いた")
    answer(s, "p1", "コア1個（Lv1）")
    assert(spiritIds(s, "p1").includes("BS32-054"), "配置時効果の後に054自身が召喚された")
    assert(!s.pendingChoice, "選択待ちは残らない")
}

console.log("=== F28 動かない：0枚でも召喚だけ行う／途中で終えてもよい ===")
{
    const s = game("1402-f28-zero")
    setBurst(s, "p1", "BS32-054")
    assert(activateBurstCard(s, "p1", "BS32-054", "set", true), "ネクサスが無くても発動できる")
    answer(s, "p1", "コア1個（Lv1）")
    assert(spiritIds(s, "p1").includes("BS32-054") && nexusIds(s, "p1").length === 0, "配置0枚で召喚だけ行う")

    const s2 = game("1402-f28-decline")
    s2.players.p1.hand = ["BS32-071"]
    setBurst(s2, "p1", "BS32-054")
    assert(activateBurstCard(s2, "p1", "BS32-054", "set", true), "054を発動する")
    skip(s2, "p1")
    answer(s2, "p1", "コア1個（Lv1）")
    assert(spiritIds(s2, "p1").includes("BS32-054") && nexusIds(s2, "p1").length === 0, "配置を断っても召喚は行う")
    assert(s2.players.p1.hand.includes("BS32-071"), "断ったネクサスは手札に残る")
}

console.log("=== F26 動く：相手のアルティメットの召喚効果の後に070が発動できる ===")
{
    const s = game("1402-f26-ultimate")
    s.turnPlayer = "p2"
    put(s, "p2", "BS32-054", 1) // 青スピリット（召喚条件）
    const victim = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [ULT_SUMMON]
    setBurst(s, "p1", "BS32-070")
    const cardsBefore = countCards(s)
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手がアルティメットを召喚する")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.options ?? []).includes("発動する"), "070の発動確認が出る")
    answer(s, "p1", "発動する")
    answerTarget(s, "p1", victim.instanceId)
    answer(s, "p1", "コア1個（Lv1）")
    assert(spiritIds(s, "p2").filter((c) => c === VANILLA).length === 1, "コスト4以下の相手スピリット1体を破壊した")
    assert(nexusIds(s, "p1").includes("BS32-070"), "070自身が配置された")
    assert(s.players.p1.burst === null && !s.players.p1.trashCards.includes("BS32-070"), "070はトラッシュへ行かない")
    assert(countCards(s) === cardsBefore, "カード総数は変わらない")
}

console.log("=== F26 動かない：相手のブレイヴの召喚効果の後では070は発動しない ===")
{
    const s = game("1402-f26-brave")
    s.turnPlayer = "p2"
    put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [BRAVE_SUMMON]
    setBurst(s, "p1", "BS32-070")
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手がブレイヴを召喚する")
    assert(!s.pendingChoice, "070の発動確認は出ない")
    assert(s.players.p1.burst === "BS32-070", "070はセットされたまま残る")
}

console.log("=== F26 既定は不変：ブレイヴでは既定バーストが発動し、アルティメットでは発動しない ===")
{
    const s = game("1402-f26-default-brave")
    s.turnPlayer = "p2"
    s.players.p2.hand = [BRAVE_SUMMON]
    setBurst(s, "p1", TEST_DEFAULT_BURST)
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手がブレイヴを召喚する")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.options ?? []).includes("発動する"), "既定バーストの確認が出る")
    answer(s, "p1", "発動する")
    assert(s.players.p1.hand.length === 1, "既定バーストで1枚引いた")

    const s2 = game("1402-f26-default-ultimate")
    s2.turnPlayer = "p2"
    put(s2, "p2", "BS32-054", 1)
    s2.players.p2.hand = [ULT_SUMMON]
    setBurst(s2, "p1", TEST_DEFAULT_BURST)
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "相手がアルティメットを召喚する")
    assert(!s2.pendingChoice, "既定バーストの確認は出ない")
    assert(s2.players.p1.burst === TEST_DEFAULT_BURST, "既定バーストはセットされたまま残る")
}

console.log("=== F27：セットしたターン・表向きでも総枚数が変わらず配置される ===")
{
    const s = game("1402-f27-set-turn")
    const atk = put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", "BS32-071")
    const cardsBefore = countCards(s)
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終了")
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2はアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手がアタックする")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    answer(s, "p1", "発動する")
    assert(s.players.p1.burstRevealedCardId === "BS32-071", "発動宣言で表向きになっている")
    answer(s, "p1", "コア2個（Lv1）")
    assert(nexusIds(s, "p1").includes("BS32-071"), "071自身が配置された")
    assert(s.players.p1.field.nexuses[0]?.cores === 2, "置くコアを選べる")
    assert(s.players.p1.burst === null, "セット枠が空になる（表向きの記録は召喚時と同じく残るが、枠が空なので表示されない）")
    assert((s.players.p1.burstSetThisTurn as boolean) === false, "セットしたターンの印は相手ターンでは消えている")
    assert(!s.players.p1.trashCards.includes("BS32-071"), "071はトラッシュへ行かない")
    assert(countCards(s) === cardsBefore, "カード総数は変わらない")
}

console.log("=== F27 動かない：発動しなければセットされたまま残る ===")
{
    const s = game("1402-f27-decline")
    const atk = put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", "BS32-071")
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終了")
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2はアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手がアタックする")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    skip(s, "p1")
    assert(s.players.p1.burst === "BS32-071" && nexusIds(s, "p1").length === 0, "071はセットされたまま残る")
}

console.log("=== F27：Uハンドで手札から発動しても総枚数が変わらず、セット枠に触れない ===")
{
    const s = game("1402-f27-uhand", false)
    put(s, "p1", U_HAND_ULT, 1)
    const atk = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BS32-071"]
    setBurst(s, "p1", "BS32-082") // 条件が違うセット済みバースト
    const cardsBefore = countCards(s)
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終了")
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2はアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手がアタックする")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    assert(nexusIds(s, "p1").includes("BS32-071"), "手札の071が配置された")
    assert(s.players.p1.burst === "BS32-082", "セット枠には触れていない")
    assert(!s.players.p1.hand.includes("BS32-071") && !s.players.p1.trashCards.includes("BS32-071"), "071は手札にもトラッシュにも無い")
    assert(countCards(s) === cardsBefore, "カード総数は変わらない")
}

console.log("=== F27：配置を止められたらトラッシュへ行く ===")
{
    const s = game("1402-f27-denied")
    setBurst(s, "p1", TEST_NO_FREE)
    const cardsBefore = countCards(s)
    assert(activateBurstCard(s, "p1", TEST_NO_FREE, "set", true), "配置禁止ネクサスのSバーストを発動する")
    assert(nexusIds(s, "p1").length === 0, "配置されない")
    assert(s.players.p1.trashCards.includes(TEST_NO_FREE), "トラッシュへ行く")
    assert(s.players.p1.burst === null, "セット枠は空になる")
    assert(countCards(s) === cardsBefore, "カード総数は変わらない")
}

console.log("=== 083-1：実際に破壊した体数までトラッシュから配置できる ===")
{
    const s = game("1402-083-count")
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = ["BS32-070", "BS32-071", "BS32-071"]
    const action = getCard("BS32-083").effects[0] as unknown as { action: never }
    resolveAction(s, "p1", null, action.action)
    answerTarget(s, "p1", a.instanceId)
    answerTarget(s, "p1", b.instanceId)
    skip(s, "p1") // 破壊を確定する
    answerCard(s, "p1", 0)
    answerCard(s, "p1", 1)
    // 2体破壊したので2枚まで。3枚目の選択は出ず、置くコアの確認へ進む
    answer(s, "p1", "コア0個（Lv1）")
    answer(s, "p1", "コア0個（Lv1）")
    assert(nexusIds(s, "p1").length === 2, "破壊した2体ぶん2枚配置した")
    assert(s.players.p1.trashCards.filter((c) => c === "BS32-071").length === 1, "3枚目はトラッシュに残る")
    assert(!s.pendingChoice, "選択待ちは残らない")
}
console.log("=== 083-1 動かない：1体も破壊しなければ配置できない ===")
{
    const s = game("1402-083-zero")
    put(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = ["BS32-071"]
    const action = getCard("BS32-083").effects[0] as unknown as { action: never }
    resolveAction(s, "p1", null, action.action)
    skip(s, "p1")
    assert(nexusIds(s, "p1").length === 0, "配置されない")
    assert(s.players.p1.trashCards.includes("BS32-071"), "ネクサスはトラッシュに残る")
    assert(!s.pendingChoice, "配置の選択は出ない")
}

console.log("=== 070-2：相手のアタックステップに青1枚を破棄して2枚引き1枚捨てる ===")
{
    const s = game("1402-070-activated")
    const nexus = put(s, "p1", "BS32-070", 0)
    s.players.p1.hand = ["BS32-054", VANILLA]
    const atk = put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終了")
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2はアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "相手がアタックする（フラッシュ）")
    assert(
        act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "BS32-070-e2" }) === null,
        "070-2を発動できる",
    )
    // 破棄する青カードと、引いた後に捨てるカードを選ぶ
    while (s.pendingChoice?.cardIndices?.length) answerCard(s, "p1", s.pendingChoice.cardIndices[0]!)
    assert(s.players.p1.hand.length === 2, "2枚引いて1枚捨てた（コストの破棄と合わせて手札2枚）")
    assert(s.players.p1.trashCards.length === 2, "コストと捨てたカードがトラッシュにある")
    assert(
        act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "BS32-070-e2" }) !== null,
        "ターンに1回しか使えない",
    )
}

console.log("=== 071-2：ソウルコアの無い相手はアタックにコア1個、071にソウルコアがあれば2個 ===")
{
    const s = game("1402-071-toll")
    put(s, "p1", "BS32-071", 0)
    const atk = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p2.reserve = 1
    const trashBefore = s.players.p2.trashCores
    assert(act(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "コア1個を払ってアタックできる")
    assert(s.players.p2.reserve === 0 && s.players.p2.trashCores === trashBefore + 1, "リザーブから1個トラッシュへ")

    const s2 = game("1402-071-toll-soul")
    enableSoulCore(s2)
    put(s2, "p1", "BS32-071", 0, true)
    put(s2, "p2", VANILLA, 0, true)
    const atk2 = put(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    s2.players.p2.reserve = 1
    assert(act(s2, "p2", { type: "attack", instanceId: atk2.instanceId }) !== null, "071にソウルコアがあれば1個では足りない")
    s2.players.p2.reserve = 2
    assert(act(s2, "p2", { type: "attack", instanceId: atk2.instanceId }) === null, "2個払えばアタックできる")
    assert(s2.players.p2.reserve === 0, "2個払った")

    const s3 = game("1402-071-toll-attacker-soul")
    enableSoulCore(s3)
    put(s3, "p1", "BS32-071", 0)
    const atk3 = put(s3, "p2", VANILLA, 0, true)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    s3.players.p2.reserve = 0
    assert(act(s3, "p2", { type: "attack", instanceId: atk3.instanceId }) === null, "ソウルコアを持つアタッカーは払わない")
}


console.log("=== 082-1：相手とのバトルで破壊されたら発動できる ===")
{
    const s = game("1402-082-battle")
    const blocker = put(s, "p1", VANILLA, 1)
    const attacker = put(s, "p2", VANILLA, 2)
    setBurst(s, "p1", "BS32-082")
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1のターンを終了")
    assert(act(s, "p2", { type: "nextPhase" }) === null, "p2はアタックステップへ")
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(act(s, "p1", { type: "pass" }) === null, "防御側パス（フラッシュ①を閉じる）")
    assert(act(s, "p2", { type: "pass" }) === null, "攻撃側パス（フラッシュ①終了）")
    assert(act(s, "p1", { type: "block", instanceId: blocker.instanceId }) === null, "自分のスピリットでブロックする")
    assert(act(s, "p1", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p2", { type: "pass" }) === null, "攻撃側パス（バトル解決）")
    assert(!spiritIds(s, "p1").includes(VANILLA), "自分のスピリットがバトルで破壊された")
    assert(s.pendingChoice?.pid === "p1" && (s.pendingChoice.options ?? []).includes("発動する"), "082の発動確認が出る")
    answer(s, "p1", "発動する")
    assert(!spiritIds(s, "p2").includes(VANILLA), "コスト6以下の相手スピリット1体を破壊した")
    skip(s, "p1") // thenPay を断る
    assert(s.players.p1.burst === null && s.players.p1.trashCards.includes("BS32-082"), "082は発動してトラッシュへ行く")
}

console.log("=== 082-1 動かない：自分の効果で破壊したときは発動しない ===")
{
    const s = game("1402-082-own-effect")
    put(s, "p1", VANILLA, 1)
    setBurst(s, "p1", "BS32-082")
    resolveAction(s, "p1", null, { type: "destroy", side: "own", count: 1 } as never)
    assert(!spiritIds(s, "p1").includes(VANILLA), "自分のスピリットが自分の効果で破壊された")
    assert(!s.pendingChoice, "082の発動確認は出ない")
    assert(s.players.p1.burst === "BS32-082", "082はセットされたまま残る")
}

console.log("=== 082-2：闘神1体を回復し、このターンの間最大レベルとして扱う ===")
{
    const s = game("1402-082-flash")
    const me = put(s, "p1", "BS32-054", 1) // 闘神
    me.isRested = true
    const action = getCard("BS32-082").effects[1] as unknown as { action: never }
    resolveAction(s, "p1", null, action.action)
    assert(!me.isRested, "回復した")
    assert(me.cores === 1, "コアは1個のまま")
    refreshLevelAsOverrides(s)
    assert(currentLevel(me).level === 3, "最大レベル（Lv3）として扱う")
}

console.log("=== X06-1：起導でSバーストを発動し、その後に合計コスト10まで破壊する ===")
{
    const s = game("1402-x06-kido")
    enableSoulCore(s)
    const me = put(s, "p1", "BS32-X06", 1, true)
    const victim = put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    setBurst(s, "p1", "BS32-071")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "X06がアタックする")
    answer(s, "p1", "発動する")
    answer(s, "p1", "コア0個（Lv1）")
    assert(nexusIds(s, "p1").includes("BS32-071"), "起導で071が配置された")
    answerTarget(s, "p1", victim.instanceId)
    skip(s, "p1")
    assert(spiritIds(s, "p2").length === 1, "その後に相手1体を破壊した")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュへ")
}

console.log("=== 054-2：強襲で自分のネクサスを疲労させて回復する ===")
{
    const s = game("1402-054-kyoshu")
    const me = put(s, "p1", "BS32-054", 3) // Lv2
    const nexus = put(s, "p1", "BS32-071", 0)
    put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "054がアタックする")
    answer(s, "p1", "発動する")
    assert(nexus.isRested === true, "自分のネクサスを疲労させた")
    assert(me.isRested === false, "054自身が回復した")
}

console.log("すべてのチェックに合格しました 🎉（part1402）")
