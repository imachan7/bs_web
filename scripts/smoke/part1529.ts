// smoke パート1529（#1428：効果で召喚するとき、置くコアにリザーブの[ソウルコア]を選んでも通常コアが置かれた）
// 置くコアの選択待ち（effectCostPay）の回答に「リザーブの[ソウルコア]を置くコアに充てる」が運ばれておらず、
// 自動の支払いが通常コアを優先していた。アタックステップ自体は関係なく、効果による召喚・配置の共通経路。
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"

const KUWAGA = "BS31-X03" // 甲蛾頭首クワガスレイヤー（緑・スピリット）
const NINPU = "BS32-025" // 異牙忍カンガル（系統：忍風・Lv1コア1）
const VANILLA = "BS01-002" // ロクケラトプス

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KUWAGA).name === "甲蛾頭首クワガスレイヤー" && getCard(KUWAGA).type === "spirit", "KUWAGAは甲蛾頭首クワガスレイヤー")
    assert(getCard(NINPU).name === "異牙忍カンガル" && getCard(NINPU).family.includes("忍風") && getCard(NINPU).levels[0]!.cores === 1, "NINPUは忍風・Lv1コア1")
}

// クワガスレイヤーLv2（[ソウルコア]込み2コア）がアタックし、オープンした忍風を召喚する場面。
// リザーブは通常 reserveNormal 個だけ（[ソウルコア]はクワガスレイヤーの上からリザーブへ移る）
function game(seed: string, deckTop: string[], reserveNormal: number): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s)
    s.players.p1.reserve = reserveNormal
    s.players.p2.reserve = 10
    s.players.p1.deck = [...deckTop, ...Array.from({ length: 40 - deckTop.length }, () => VANILLA)]
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    const k = createInstance(KUWAGA, s.turn, 2)
    s.players.p1.field.spirits.push(k)
    s.players.p1.soulCore = { zone: "instance", instanceId: k.instanceId }
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: k.instanceId })
    return s
}

// 選択待ちに答え続ける。置くコアの選択では1個を選び、placeSoul のときだけ[ソウルコア]を置くコアに充てる
function answerAll(s: GameState, placeSoul: boolean): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.orderPick) {
            // 順番選択（#1784）は order で1回に全部返す（今の順のまま）
            handleAction(s, pc.pid, { type: "resolveChoice", order: [...pc.orderPick.keys] })
        } else if (pc.effectCostPay) {
            const err = handleAction(s, pc.pid, {
                type: "resolveChoice",
                option: pc.options![0]!,
                ...(placeSoul ? { placeSoulCoreFromReserve: true as const } : {}),
            })
            assert(err === null, `置くコアの回答が通る（${err}）`)
        } else if (pc.kind === "option") {
            handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        } else if (pc.kind === "card") {
            handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! })
        } else if (pc.kind === "target") {
            handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else break
    }
    assert(s.pendingChoice === null, "選択待ちが解消した")
}

console.log("=== 1. 2体召喚し、1体目の置くコアに[ソウルコア]を選ぶ ===")
{
    // リザーブ通常1＋（クワガスレイヤーから移る）[ソウルコア]1で2体分
    const s = game("kuwaga_soul_first", [NINPU, NINPU, VANILLA], 1)
    answerAll(s, true)
    const summoned = s.players.p1.field.spirits.filter((x) => x.cardId === NINPU)
    assert(summoned.length === 2, "忍風スピリット2体が召喚された")
    assert(
        s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === summoned[0]!.instanceId,
        "[ソウルコア]は先に召喚されたスピリットに置かれた",
    )
    assert(s.players.p1.reserve === 0, "リザーブは0になった")
}

console.log("=== 2. リザーブが[ソウルコア]だけでも置くコアに選べる ===")
{
    const s = game("kuwaga_soul_only", [NINPU, VANILLA, VANILLA], 0)
    answerAll(s, true)
    const summoned = s.players.p1.field.spirits.filter((x) => x.cardId === NINPU)
    assert(summoned.length === 1, "忍風スピリット1体が召喚された")
    assert(
        s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === summoned[0]!.instanceId,
        "[ソウルコア]が置かれた",
    )
    assert(s.players.p1.reserve === 0, "リザーブは0になった")
}

console.log("=== 3. 選ばなければ従来どおり通常コアが置かれる ===")
{
    const s = game("kuwaga_no_soul", [NINPU, VANILLA, VANILLA], 1)
    answerAll(s, false)
    const summoned = s.players.p1.field.spirits.filter((x) => x.cardId === NINPU)
    assert(summoned.length === 1, "忍風スピリット1体が召喚された")
    assert(s.players.p1.soulCore?.zone === "reserve", "[ソウルコア]はリザーブに残った")
}
