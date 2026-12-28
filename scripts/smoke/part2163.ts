// smoke パート2163（#2358：効果召喚・配置で置くコアを選べない経路）
// 【超進化】本体は共通入口 askSummonCores を通ること、直接合体（Q21005）と
// バーストネクサス配置が同じ入口で聞くことを、対話ありで答えて再開する場面で確かめる
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BIRDRA = "CB02-003" // バードラモン（赤・成長期・【超進化】）
const PARROT = "CB02-007" // パロットモン（赤・完全体）
const GUILMON = "CB07-001" // ギルモン（赤・滅龍・コスト3）
const GRANI = "CB07-050" // グラニ（ブレイヴ・合体条件：滅龍＆コスト3以上）
const NEXUS = "BS01-098" // 燃えさかる戦場（ネクサス Lv1=0コア／Lv2=2コア）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BIRDRA).name === "バードラモン" && getCard(BIRDRA).type === "spirit", "BIRDRAはバードラモン")
    assert(getCard(PARROT).name === "パロットモン" && (getCard(PARROT).family ?? []).includes("完全体"), "PARROTは完全体")
    assert(getCard(GRANI).name === "グラニ" && getCard(GRANI).type === "brave", "GRANIはブレイヴ")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus" && getCard(NEXUS).levels[1]?.cores === 2, "NEXUSはLv2=2コア")
}

function game(phase: "main" | "attack"): GameState {
    const s = createGame("part2163", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = true
    s.turn = 4
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = phase
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.burst = null
        p.burstSet = false
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function answerOption(s: GameState, label: string) {
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option", `選択待ちがあること（${label}）`)
    const opt = pc?.options?.find((o) => o.startsWith(label))
    assert(opt !== undefined, `選択肢「${label}」があること: ${JSON.stringify(pc?.options)}`)
    assert(act(s, pc!.pid, { type: "resolveChoice", option: opt! }) === null, `「${label}」に答えられること`)
}

console.log("=== 1. 【超進化】で置くコアを選べる（戻るスピリットのコアも回せる） ===")
{
    const s = game("attack")
    const birdra = put(s, "p1", BIRDRA, 1)
    s.players.p1.hand = [PARROT]
    s.players.p1.reserve = 4
    assert(act(s, "p1", { type: "attack", instanceId: birdra.instanceId }) === null, "バードラモンでアタックできる")
    // 前提：【超進化】の確認が出る（Lv1なのでアタック時効果はこれだけ）
    assert(s.pendingChoice !== null, "アタック時に選択待ちが立つ")
    answerOption(s, "発動する")
    // 置くコアの選択待ち（共通入口）
    assert(s.pendingChoice?.effectCostPay !== undefined, "置くコアの選択待ちが立つ")
    assert((s.pendingChoice?.options ?? []).some((o) => o.startsWith("コア2個")), "コア2個を置く選択がある")
    // コア2個：リザーブ1＋戻るバードラモンの1個を出どころに指定する
    const pc = s.pendingChoice!
    const opt = pc.options!.find((o) => o.startsWith("コア2個"))!
    assert(act(s, "p1", { type: "resolveChoice", option: opt, paySources: [{ instanceId: birdra.instanceId, count: 1 }] }) === null, "戻るスピリットのコアを置くコアに回して答えられる")
    const parrot = s.players.p1.field.spirits.find((x) => x.cardId === PARROT)
    assert(parrot !== undefined && parrot.cores === 2, `パロットモンがコア2個で召喚される（実際: ${parrot?.cores}）`)
    // パロットモンの『召喚時』確認を断ると、戻り待ちのバードラモンが手札へ戻る
    if (s.pendingChoice?.optional === true) assert(act(s, "p1", { type: "resolveChoice" }) === null, "パロットモンの召喚時を断れる")
    assert(s.players.p1.hand.includes(BIRDRA), "バードラモンは手札に戻る")
    assert(s.players.p1.reserve === 3, `リザーブは1個だけ減る（実際: ${s.players.p1.reserve}）`)
}

console.log("=== 2. 無償の直接合体でも置くコアを選べる（Q21005） ===")
{
    const s = game("main")
    const host = put(s, "p1", GUILMON, 2)
    s.players.p1.hand = [GRANI]
    s.players.p1.reserve = 5
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "brave" } })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(host.instanceId), "合体先を選べる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null, "ギルモンに直接合体する")
    assert(s.pendingChoice?.effectCostPay !== undefined, "直接合体でも置くコアの選択待ちが立つ")
    assert((s.pendingChoice?.options ?? []).some((o) => o.startsWith("コア0個")), "コア0個も選べる")
    answerOption(s, "コア2個")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === GRANI), "グラニが合体している")
    assert(host.cores === 4, `置いたコア2個が合体先へ移る（実際: ${host.cores}）`)
    assert(s.players.p1.reserve === 3, `リザーブから2個置く（実際: ${s.players.p1.reserve}）`)
}

console.log("=== 3. トラッシュからの無償の直接合体でも置くコアを選べる ===")
{
    const s = game("main")
    const host = put(s, "p1", GUILMON, 1)
    s.players.p1.trashCards = [GRANI]
    s.players.p1.reserve = 5
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1, pick: { cardType: "brave" } })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(host.instanceId), "合体先を選べる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null, "ギルモンに直接合体する")
    assert(s.pendingChoice?.effectCostPay !== undefined, "トラッシュからでも置くコアの選択待ちが立つ")
    answerOption(s, "コア1個")
    assert(host.cores === 2, `置いたコア1個が合体先へ移る（実際: ${host.cores}）`)
    assert(s.players.p1.reserve === 4, `リザーブから1個置く（実際: ${s.players.p1.reserve}）`)
}

console.log("=== 4. バーストのネクサス自身を Lv2 で配置できる ===")
{
    const s = game("main")
    s.players.p1.burst = NEXUS
    s.players.p1.burstSet = true
    s.players.p1.reserve = 5
    resolveAction(s, "p1", null, { type: "summon", from: "burst" })
    assert(s.pendingChoice?.effectCostPay !== undefined, "バーストネクサスでも置くコアの選択待ちが立つ")
    answerOption(s, "コア2個")
    const nexus = s.players.p1.field.nexuses.find((x) => x.cardId === NEXUS)
    assert(nexus !== undefined && nexus.cores === 2, `Lv2（コア2個）で配置される（実際: ${nexus?.cores}）`)
    assert(s.players.p1.reserve === 3, `リザーブから2個置く（実際: ${s.players.p1.reserve}）`)
    assert(s.players.p1.burst === null, "バーストは空になる")
}

console.log("すべてのチェックに合格しました 🎉（part2163）")
