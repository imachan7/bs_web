// smoke パート2294（BS50-024・BS50-094・BS51-073：G50-7 手札から破棄された自身を手札に加える／G50-29 このターンの間【転神】を止める／G51-12『召喚時』効果持ちで絞るコスト変更）
import {
    assert,
    createGame,
    createInstance,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    answerPayConfirm,
    answerCoreLevel,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { tryFreeSummonOnHandDiscard } from "../../server/src/logic/handFreeSummon"
import { offerMilledSourceToHand } from "../../server/src/logic/zones/mill"

const HERA = "BS46-X10" // 創界神ヘラ（紫・コスト2。【神技：4】は手札の呪鬼のスピリットを破棄して発揮）
const HERA_SKILL = "BS46-X10-e2"
const BARBONERA = "BS50-024" // 拳銃ドール†バーボネラ†（紫・呪鬼・『召喚時』効果あり）
const MAGMA = "BS50-094" // マグマパワー（青・マジック）
const MAGMA_E3 = "BS50-094-e3"
const HEPHAESTUS = "BS50-X13" // 創界神ヘファイストス（青）
const KRISHNA = "BS49-X09" // 創界神クリシュナ（白。起動の【転神】：相手のアタックステップに【転神】2コスト）
const KRISHNA_TENSHIN = "BS49-X09-e2"
const TIGER = "BS51-073" // タイガーアイ・ゴレム（青・Lv1・Lv2で相手の『召喚時』持ちの召喚に1コスト余分）
const ULTIMATE = "BS28-X08" // コアを取られる側のアルティメット
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// 地の確認（cardId は記憶で書かない。名前・種別・色・コストをここで確かめる）
console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HERA).name === "創界神ヘラ" && getCard(HERA).type === "nexus", "HERAは創界神ヘラ（ネクサス）")
    assert(getCard(BARBONERA).name === "拳銃ドール†バーボネラ†" && getCard(BARBONERA).type === "spirit", "BARBONERAは拳銃ドール†バーボネラ†（スピリット）")
    assert(getCard(MAGMA).name === "マグマパワー" && getCard(MAGMA).type === "magic", "MAGMAはマグマパワー（マジック）")
    assert(getCard(HEPHAESTUS).name === "創界神ヘファイストス" && getCard(HEPHAESTUS).type === "nexus", "HEPHAESTUSは創界神ヘファイストス（ネクサス）")
    assert(getCard(KRISHNA).name === "創界神クリシュナ" && getCard(KRISHNA).type === "nexus", "KRISHNAは創界神クリシュナ（ネクサス）")
    assert(getCard(TIGER).name === "タイガーアイ・ゴレム" && getCard(TIGER).type === "spirit", "TIGERはタイガーアイ・ゴレム（スピリット）")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATEはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 4) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちが続く限り答える。手札の破棄（kind:card）は1枚目、確認は wanted の選択肢で答える
function answerFlow(s: GameState, wanted: string): void {
    for (let i = 0; i < 8 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            if (idx !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: idx })
            continue
        }
        if (!answerOption(s, pc.pid, wanted)) handleAction(s, pc.pid, { type: "resolveChoice" })
    }
}

// 選択待ちに出た答えを、選択肢の文字列で返す（選ぶ先が無ければ何もしない）
function answerOption(s: GameState, pid: PlayerId, wanted: string): boolean {
    const pc = s.pendingChoice
    if (pc === null || pc.pid !== pid || !pc.options) return false
    const opt = pc.options.find((o) => o.includes(wanted))
    if (opt === undefined) return false
    return handleAction(s, pid, { type: "resolveChoice", option: opt }) === null
}

console.log("=== 1. G50-7：ヘラの【神技】で手札から破棄 → 手札に加える（動く。コアを取る相手はスピリットでもアルティメットでもよい） ===")
for (const kind of ["spirit", "ultimate"] as const) {
    const s = game(`g50-7-add-${kind}`, true)
    const hera = putGw(s, "p1", HERA, 4)
    s.players.p1.hand = [BARBONERA] // 手札はバーボネラ1枚だけにする（開始時の手札は乱数）
    const target = kind === "spirit" ? putSpirit(s, "p2", VANILLA, 2) : putUltimate(s, "p2", ULTIMATE, 2)
    const oppBefore = target.cores
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "attack", instanceId: putSpirit(s, "p1", VANILLA, 1).instanceId }) === null, "アタックして フラッシュの時間を開く")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側（相手）がフラッシュをパス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: HERA_SKILL }) === null, "ヘラの【神技】を起動")
    // 途中で選択が出るので答えながら進める（破棄対象・加えるかの確認）
    answerFlow(s, "加える")
    assert(s.players.p1.hand.includes(BARBONERA), "手札から破棄されたバーボネラを加えた（G50-7）")
    assert(!s.players.p1.trashCards.includes(BARBONERA), "加えたのでトラッシュには残らない")
    assert(target.cores === oppBefore - 1 && s.players.p2.reserve === reserveBefore + 1, `加えたとき、相手のコア1個をリザーブへ（${kind}）`)
}

console.log("=== 2. G50-7：加えないと答えたらコアは動かない（動かない） ===")
{
    const s = game("g50-7-decline", true)
    const hera = putGw(s, "p1", HERA, 4)
    s.players.p1.hand = [BARBONERA]
    const target = putSpirit(s, "p2", VANILLA, 2)
    const oppBefore = target.cores
    assert(handleAction(s, "p1", { type: "attack", instanceId: putSpirit(s, "p1", VANILLA, 1).instanceId }) === null, "アタックして フラッシュの時間を開く")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側（相手）がフラッシュをパス")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: hera.instanceId, effectId: HERA_SKILL }) === null, "ヘラの【神技】を起動")
    answerFlow(s, "加えない")
    assert(!s.players.p1.hand.includes(BARBONERA) && s.players.p1.trashCards.includes(BARBONERA), "加えないと答えたのでトラッシュに残る")
    assert(target.cores === oppBefore, "加えないのでコアは動かない")
}

console.log("=== 3. G50-7：ヘラ以外の破棄（発生源を渡さない呼び元）では聞かれない（動かない） ===")
{
    const s = game("g50-7-other", false)
    s.players.p1.hand = [BARBONERA]
    s.players.p1.hand.splice(s.players.p1.hand.indexOf(BARBONERA), 1)
    s.players.p1.trashCards.push(BARBONERA)
    tryFreeSummonOnHandDiscard(s, "p1", BARBONERA, "spirit", "p1")
    assert(s.pendingChoice === null, "発生源を渡さない破棄では、手札に加える選択は出ない")
    assert(s.players.p1.trashCards.includes(BARBONERA), "発生源が無ければトラッシュに残る")
}

console.log("=== 4. G50-29：相手の創界神の【転神】を、コア2個払った間だけ止める ===")
{
    // 払わなければ：相手のクリシュナは相手のアタックステップ中に【転神】できる
    const s = game("g50-29-none", false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const myAttacker = putSpirit(s, "p1", VANILLA, 1)
    const kr = putGw(s, "p2", KRISHNA, 3)
    putGw(s, "p1", HERA, 2)
    assert(handleAction(s, "p1", { type: "attack", instanceId: myAttacker.instanceId }) === null, "p1がアタック（相手のアタックステップ）")
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: kr.instanceId, effectId: KRISHNA_TENSHIN }) === null, "払わなければ相手の創界神クリシュナは【転神】できる")
}
{
    // 払うと：このターンの間、相手の創界神の【転神】が発揮できない（【神技】も止まる）
    const s = game("g50-29-paid", true)
    putGw(s, "p1", HEPHAESTUS, 4) // マグマパワーの払い元（創界神ヘファイストス）
    s.players.p1.hand = [MAGMA]
    const kr = putGw(s, "p2", KRISHNA, 3)
    const hera2 = putGw(s, "p2", HERA, 4)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: putSpirit(s, "p1", VANILLA, 1).instanceId }) === null, "p1がアタックしてフラッシュの時間を開く")
    resolveAction(s, "p1", null, (getCard(MAGMA).effects.find((e) => e.id === MAGMA_E3) as unknown as { action: never }).action, undefined, undefined, undefined, MAGMA_E3)
    answerPayConfirm(s, "p1")
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: kr.instanceId, effectId: KRISHNA_TENSHIN }) !== null, "払ったターンは相手の創界神クリシュナが【転神】できない")
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: hera2.instanceId, effectId: HERA_SKILL }) !== null, "払ったターンは相手の創界神ヘラの【神技】も止まる（G50-29と同じ期間）")
}

console.log("=== 5. G51-12：相手の『召喚時』持ちの召喚に1コスト余分（動く） ===")
{
    // タイガーアイ（自分側・Lv1）がいる間、相手が『召喚時』持ちを召喚すると、コスト5＋1＋配置1コア＝7が要る
    const s = game("g51-12-on", false)
    putSpirit(s, "p1", TIGER, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [BARBONERA]
    s.players.p2.reserve = 6
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) !== null, "リザーブ6では1コスト余分ぶん足りず召喚できない")
    s.players.p2.reserve = 7
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "リザーブ7なら召喚できる（コスト6＋配置1）")
}
{
    // 動かない：『召喚時』効果を持たないカードの召喚には掛からない（ロクケラトプスはコスト1）
    const s = game("g51-12-vanilla", false)
    putSpirit(s, "p1", TIGER, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [VANILLA]
    s.players.p2.reserve = 2
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "『召喚時』を持たないカードは1コスト余分にならない")
}
{
    // 動かない：自分の『召喚時』持ちの召喚には掛からない
    const s = game("g51-12-own", false)
    putSpirit(s, "p1", TIGER, 1)
    s.phase = "main"
    s.players.p1.hand = [BARBONERA]
    s.players.p1.reserve = 6
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "自分の『召喚時』持ちの召喚には掛からない")
}

console.log("=== 6. BS51-073-1：ヘファイストスの《神託》でデッキからトラッシュに置かれたら、コストを支払わずに召喚できる（動く） ===")
{
    const s = game("bs51-073-e1", true)
    const heph = putGw(s, "p1", HEPHAESTUS, 2)
    s.players.p1.trashCards.push(TIGER) // デッキからトラッシュに置かれた直後
    const reserveBefore = s.players.p1.reserve
    offerMilledSourceToHand(s, "p1", [TIGER], { actorPid: "p1", instance: heph, cardId: HEPHAESTUS, type: "nexus" }, true, "deck")
    if (s.pendingChoice !== null) answerFlow(s, "召喚")
    if (s.pendingChoice !== null) answerCoreLevel(s, "p1")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === TIGER), "ヘファイストスの《神託》で置かれたタイガーアイが、コストを支払わずに召喚された")
    assert(s.players.p1.reserve === reserveBefore - 1, "コスト0。置くコア1個だけがリザーブから減る")
}

console.log("=== BS50-094-1：指定の2枚の効果でオープン／トラッシュに置かれたら手札に加え、創界神ネクサスにコア1個 ===")
{
    const s = game("bs50-094-e2", true)
    const heph = putGw(s, "p1", HEPHAESTUS, 0)
    s.players.p1.hand = []
    s.players.p1.trashCards.push(MAGMA)
    offerMilledSourceToHand(s, "p1", [MAGMA], { actorPid: "p1", instance: heph, cardId: HEPHAESTUS, type: "nexus" }, true, "deck")
    answerFlow(s, "手札")
    assert(s.players.p1.hand.includes(MAGMA) && !s.players.p1.trashCards.includes(MAGMA), "ヘファイストスの《神託》で置かれたら手札に加わる")
    assert(heph.cores === 1, `そうしたとき、ボイドからコア1個（実値=${heph.cores}）`)
}
{
    const AQUA = "BS50-064"
    assert(getCard(AQUA).name === "ゴッドシーカー アクアオーラ・ゴレム", "AQUAはゴッドシーカー アクアオーラ・ゴレム")
    const s = game("bs50-094-e1", true)
    const heph = putGw(s, "p1", HEPHAESTUS, 0)
    s.players.p1.hand = []
    s.players.p1.deck = [MAGMA, ...s.players.p1.deck]
    const aqua = putSpirit(s, "p1", AQUA, 1)
    fireTrigger(s, "p1", aqua, "onSummon")
    for (let i = 0; i < 10 && s.pendingChoice !== null; i++) {
        const pc = s.pendingChoice
        handleAction(s, pc.pid, { type: "resolveChoice", ...(pc.options?.length ? { option: pc.options[0] } : pc.kind === "card" && pc.cardIndices?.length ? { cardIndex: pc.cardIndices[0] } : {}) } as never)
    }
    assert(s.players.p1.hand.includes(MAGMA), "ゴッドシーカーの効果でオープンされたら手札に加わる")
    assert(heph.cores === 1, `そうしたとき、ボイドからコア1個（実値=${heph.cores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2294）")
