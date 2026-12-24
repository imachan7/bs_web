// smoke パート1842（PROMO16 u04：N1 暦日条件 dateRange／N2 optionalSummonExhausted／F1 destroyBpThresholdBonus.sourceColor＋全8枚発火確認）
import {
    assert,
    createGame,
    createInstance,
    fireStepTriggers,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { inDateRange, japanMonthDay } from "../../shared/rules/dateRange"
import { handUsageOptions, tegamotoUsageOptions } from "../../shared/rules/handUsage"
import { destroyBpThresholdBonusFor, drawStepBonusFor } from "../../server/src/logic/EffectModules"
import { destroyBpThresholdBonusFor as sharedDestroyBonusFor } from "../../shared/rules/targetCandidates"
import { viewFor } from "../../server/src/logic/GameState"
import { stepConditionMet } from "../../shared/rules/stepCondition"
import { triggeredConditionMet } from "../../server/src/logic/triggeredCondition"

const SPRING = "P16-03" // 春のお花見日和（緑・ネクサス）
const AUTUMN = "P16-10" // 秋は紅葉狩り（赤・ネクサス）
const WINTER = "P16-19" // 冬は雪山でスキー大会（白・ネクサス）
const GRADUATION = "P16-23" // 涙の卒業式（多色・ネクサス）
const TORIGAMI = "SJ16-03" // 鳥獣魔神（異魔神ブレイヴ）
const GALE = "SJ16-04" // ゲイルロードウィンド（マジック）
const ARASHI = "SJ16-05" // 最強ボスザル アラシ
const KAPPA = "SJ16-06" // 河童の可愛太郎

const GREEN_SP = "BS01-051" // フライングミラージュ（緑・コスト1）
const PURPLE_SP = "BS01-028" // スカルデビル（紫・コスト1）
const RED_SP = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const WHITE_SP = "BS01-074" // バーサーカー・ガン（白・コスト1）
const COST7 = "BS01-024" // 晶輝龍ディアマット（コスト7・Lv1 BP4000）
const COST6 = "BS05-052" // ミスリル・ゴレム（コスト6）
const IMAJIN_SPIRIT = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SPRING).name === "春のお花見日和" && getCard(SPRING).type === "nexus", "P16-03は春のお花見日和")
    assert(getCard(AUTUMN).name === "秋は紅葉狩り" && getCard(AUTUMN).type === "nexus", "P16-10は秋は紅葉狩り")
    assert(getCard(WINTER).name === "冬は雪山でスキー大会" && getCard(WINTER).type === "nexus", "P16-19は冬は雪山でスキー大会")
    assert(getCard(GRADUATION).name === "涙の卒業式" && getCard(GRADUATION).type === "nexus", "P16-23は涙の卒業式")
    assert(getCard(TORIGAMI).name === "鳥獣魔神" && getCard(TORIGAMI).type === "brave", "SJ16-03は鳥獣魔神")
    assert(getCard(GALE).name === "ゲイルロードウィンド" && getCard(GALE).type === "magic", "SJ16-04はゲイルロードウィンド")
    assert(getCard(ARASHI).name === "最強ボスザル アラシ" && getCard(ARASHI).type === "spirit", "SJ16-05は最強ボスザル アラシ")
    assert(getCard(KAPPA).name === "河童の可愛太郎" && getCard(KAPPA).type === "spirit", "SJ16-06は河童の可愛太郎")
    assert(getCard(GREEN_SP).colors.join() === "green" && getCard(GREEN_SP).type === "spirit", "GREEN_SPは緑スピリット")
    assert(getCard(PURPLE_SP).colors.join() === "purple", "PURPLE_SPは紫")
    assert(getCard(RED_SP).colors.join() === "red", "RED_SPは赤")
    assert(getCard(WHITE_SP).colors.join() === "white", "WHITE_SPは白")
    assert(getCard(COST7).cost === 7 && getCard(COST6).cost === 6, "COST7はコスト7・COST6はコスト6")
    assert(IMAJIN_SPIRIT === RED_SP, "ホスト用の赤バニラ")
}

function game(seed: string, date: { month: number; day: number }, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.matchDate = date
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => RED_SP)
    s.players.p2.deck = Array.from({ length: 40 }, () => RED_SP)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const noCtx = { targetInstanceId: undefined, byFushi: undefined, byOpponent: undefined, blockedByDirectedTarget: undefined, paidOriginalCost: undefined }
const restedOf = (i: { isRested: boolean }): boolean => i.isRested // 代入直後の型の絞り込みを避ける
const range = (m1: number, d1: number, m2: number, d2: number) => ({ start: { month: m1, day: d1 }, end: { month: m2, day: d2 } })

console.log("=== 1. N1: inDateRange（通常の範囲・年またぎ・2/29） ===")
{
    const spring = range(3, 1, 5, 31)
    assert(inDateRange({ month: 3, day: 1 }, spring) && inDateRange({ month: 5, day: 31 }, spring) && inDateRange({ month: 4, day: 15 }, spring), "3/1〜5/31：両端と中は範囲内")
    assert(!inDateRange({ month: 2, day: 28 }, spring) && !inDateRange({ month: 6, day: 1 }, spring), "3/1〜5/31：前日・翌日は範囲外")
    const winter = range(12, 1, 2, 29)
    assert(inDateRange({ month: 12, day: 1 }, winter) && inDateRange({ month: 12, day: 31 }, winter) && inDateRange({ month: 1, day: 15 }, winter) && inDateRange({ month: 2, day: 28 }, winter), "12/1〜2/29：年をまたいで範囲内（うるう年でない年は2/28まで）")
    assert(!inDateRange({ month: 3, day: 1 }, winter) && !inDateRange({ month: 11, day: 30 }, winter), "12/1〜2/29：3/1・11/30は範囲外")
    // 日本標準時：UTC 12/31 15:00 はすでに日本の 1/1
    const jst = japanMonthDay(new Date(Date.UTC(2026, 11, 31, 15, 0, 0)))
    assert(jst.month === 1 && jst.day === 1, "日本標準時の月日に直す（UTC 12/31 15:00 → 1/1）")
    const s = createGame("jst", { p1: "a", p2: "b" }, { p1: "green", p2: "red" })
    assert(s.matchDate.month >= 1 && s.matchDate.month <= 12 && viewFor(s, { kind: "player", pid: "p1" }).matchDate === s.matchDate, "対戦を作るとき matchDate が入り、GameView にも渡る")
}

console.log("=== 2. N2: P16-03-e1 緑のスピリットを疲労状態で召喚できる（期間内） ===")
{
    const s = game("p16-03-in", { month: 4, day: 10 })
    putNexus(s, "p1", SPRING, 1) // Lv2
    s.players.p1.hand = [GREEN_SP, PURPLE_SP]
    const opp = putSpirit(s, "p2", RED_SP, 1)
    const greenOpts = handUsageOptions(s, "p1", 0).filter((o) => o.kind === "summon")
    assert(greenOpts.some((o) => o.kind === "summon" && o.mode.kind === "normal" && o.mode.exhausted === true && o.label === "疲労状態で召喚する"), "緑のスピリットには「疲労状態で召喚する」の選択肢が出る")
    assert(greenOpts.some((o) => o.kind === "summon" && o.mode.kind === "normal" && o.mode.exhausted !== true), "通常の召喚の選択肢も残る")
    const purpleOpts = handUsageOptions(s, "p1", 1).filter((o) => o.kind === "summon")
    assert(!purpleOpts.some((o) => o.kind === "summon" && o.mode.kind === "normal" && o.mode.exhausted === true), "緑でないスピリットには出ない")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal", exhausted: true } })
    assert(err === null, `疲労状態で召喚できる (${String(err)})`)
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === GREEN_SP)
    assert(summoned?.isRested === true, "召喚されたスピリットは疲労状態")
    assert(opp.isRested === true, "そうしたとき、相手のスピリット1体を疲労させる")
}

console.log("=== 3. N2: 選ばなければ（通常の召喚）相手は疲労しない ===")
{
    const s = game("p16-03-normal", { month: 4, day: 10 })
    putNexus(s, "p1", SPRING, 1)
    s.players.p1.hand = [GREEN_SP]
    const opp = putSpirit(s, "p2", RED_SP, 1)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "通常の召喚")
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === GREEN_SP)
    assert(summoned?.isRested === false && opp.isRested === false, "通常の召喚は回復状態で、相手も疲労しない")
}

console.log("=== 4. N2: 期間外（6/1）は選択肢が出ず、操作も断られる ===")
{
    const s = game("p16-03-out", { month: 6, day: 1 })
    putNexus(s, "p1", SPRING, 1)
    s.players.p1.hand = [GREEN_SP]
    putSpirit(s, "p2", RED_SP, 1)
    const opts = handUsageOptions(s, "p1", 0).filter((o) => o.kind === "summon")
    assert(!opts.some((o) => o.kind === "summon" && o.mode.kind === "normal" && o.mode.exhausted === true), "期間外は「疲労状態で召喚する」が出ない")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal", exhausted: true } })
    assert(err !== null, "期間外に疲労状態の召喚を送るとサーバーが断る")
    assert(s.players.p1.hand.length === 1, "断られたら手札は変わらない")
}

console.log("=== 5. N2: 相手のターン・ネクサスなしでは選べない ===")
{
    const s = game("p16-03-noturn", { month: 4, day: 10 })
    putNexus(s, "p1", SPRING, 1)
    s.players.p1.hand = [GREEN_SP]
    s.turnPlayer = "p2"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal", exhausted: true } }) !== null, "相手のターンには選べない")
    const s2 = game("p16-03-nonexus", { month: 4, day: 10 })
    s2.players.p1.hand = [GREEN_SP]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal", exhausted: true } }) !== null, "ネクサスがなければ選べない")
}

console.log("=== 6. N2（対話あり）：疲労させる相手を選ぶ。選ぶ間も召喚は済んでいる ===")
{
    const s = game("p16-03-interactive", { month: 4, day: 10 }, true)
    putNexus(s, "p1", SPRING, 1)
    s.players.p1.hand = [GREEN_SP]
    const oppA = putSpirit(s, "p2", RED_SP, 1)
    const oppB = putSpirit(s, "p2", RED_SP, 1)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal", exhausted: true } })
    assert(err === null, "対話ありで疲労状態の召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GREEN_SP && x.isRested), "召喚は済んでいて疲労状態")
    const pending = s.pendingChoice
    assert(pending !== null && pending.pid === "p1" && pending.candidates.includes(oppB.instanceId), "相手のスピリットから疲労させる1体を選ぶ待ちになる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId })
    assert(oppB.isRested === true && oppA.isRested === false, "選んだ1体だけが疲労する")
}

console.log("=== 7. N2：手元からも疲労状態で召喚できる ===")
{
    const s = game("p16-03-tegamoto", { month: 4, day: 10 })
    putNexus(s, "p1", SPRING, 1)
    s.players.p1.tegamoto = [GREEN_SP]
    const opp = putSpirit(s, "p2", RED_SP, 1)
    const opts = tegamotoUsageOptions(s, "p1", 0).filter((o) => o.kind === "summon")
    assert(opts.some((o) => o.kind === "summon" && o.mode.kind === "normal" && o.mode.exhausted === true), "手元にも「疲労状態で召喚する」が出る")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "normal", exhausted: true } })
    assert(err === null && s.players.p1.field.spirits.some((x) => x.cardId === GREEN_SP && x.isRested), `手元から疲労状態で召喚 (${String(err)})`)
    assert(opp.isRested === true, "手元からでも相手のスピリットが疲労する")
}

console.log("=== 8. P16-03-e2：Lv2 の自分のエンドステップに緑のスピリット1体を回復 ===")
{
    const s = game("p16-03-e2", { month: 7, day: 1 })
    putNexus(s, "p1", SPRING, 1) // Lv2（期間外でも別の節は動く）
    const g = putSpirit(s, "p1", GREEN_SP, 1)
    const r = putSpirit(s, "p1", RED_SP, 1)
    g.isRested = true
    r.isRested = true
    fireStepTriggers(s, "end")
    assert(!restedOf(g) && restedOf(r), "緑のスピリットだけ回復する（期間外でも Lv2 の別の節は動く）")
}

console.log("=== 9. F1: P16-10-e1 期間内は自分の赤のスピリットの BP破壊効果の上限+3000 ===")
{
    const s = game("p16-10-in", { month: 10, day: 15 })
    putNexus(s, "p1", AUTUMN, 2)
    const red = putSpirit(s, "p1", RED_SP, 1)
    const purple = putSpirit(s, "p1", PURPLE_SP, 1)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, red.cardId, red) === 3000, "赤の発生源：+3000（サーバー）")
    assert(sharedDestroyBonusFor(s, "p1", "spirit", true, red.cardId, red) === 3000, "赤の発生源：+3000（共有の判定）")
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, purple.cardId, purple) === 0, "赤でない発生源には効かない")
    assert(sharedDestroyBonusFor(s, "p1", "spirit", true, purple.cardId, purple) === 0, "赤でない発生源：効かない（共有の判定）")
    const victim = putSpirit(s, "p2", COST7, 1) // Lv1 BP4000
    resolveAction(s, "p1", red, { type: "destroy", count: 1, filter: { maxBp: 2000 } })
    assert(!s.players.p2.field.spirits.includes(victim) || victim.waiting !== undefined, "BP2000以下の破壊でも+3000でBP4000のスピリットを破壊できる")
    const s2 = game("p16-10-in-purple", { month: 10, day: 15 })
    putNexus(s2, "p1", AUTUMN, 2)
    const purple2 = putSpirit(s2, "p1", PURPLE_SP, 1)
    const victim2 = putSpirit(s2, "p2", COST7, 1)
    resolveAction(s2, "p1", purple2, { type: "destroy", count: 1, filter: { maxBp: 2000 } })
    assert(s2.players.p2.field.spirits.includes(victim2) && victim2.waiting === undefined, "紫の発生源ではBP4000は破壊できない")
}

console.log("=== 10. F1: P16-10-e1 期間外（12/1）は上限が増えない。Lv1でも期間内なら効く ===")
{
    const s = game("p16-10-out", { month: 12, day: 1 })
    putNexus(s, "p1", AUTUMN, 2)
    const red = putSpirit(s, "p1", RED_SP, 1)
    assert(destroyBpThresholdBonusFor(s, "p1", "spirit", true, red.cardId, red) === 0, "期間外は+3000されない（サーバー）")
    assert(sharedDestroyBonusFor(s, "p1", "spirit", true, red.cardId, red) === 0, "期間外は+3000されない（共有の判定）")
    const s2 = game("p16-10-lv1", { month: 9, day: 1 })
    putNexus(s2, "p1", AUTUMN, 0) // Lv1
    const red2 = putSpirit(s2, "p1", RED_SP, 1)
    assert(destroyBpThresholdBonusFor(s2, "p1", "spirit", true, red2.cardId, red2) === 3000, "Lv1でも期間内（9/1）は+3000")
}

console.log("=== 11. P16-10-e2・e3：Lv2 のドロー+1とドロー後の手札1枚破棄 ===")
{
    const s = game("p16-10-draw", { month: 7, day: 1 })
    putNexus(s, "p1", AUTUMN, 2)
    s.turnPlayer = "p1"
    s.players.p1.hand = [RED_SP, RED_SP]
    fireStepTriggers(s, "draw")
    assert(s.players.p1.hand.length === 1, "ドロー後に手札1枚を破棄する（期間外でも Lv2 の別の節は動く）")
    assert(drawStepBonusFor(s, "p1") === 1, "Lv2：ドローの枚数+1")
    const s1 = game("p16-10-draw-lv1", { month: 10, day: 1 })
    putNexus(s1, "p1", AUTUMN, 0)
    assert(drawStepBonusFor(s1, "p1") === 0, "Lv1：ドローの枚数は増えない")
}

console.log("=== 12. N1：P16-19-e1 エンドステップに白のスピリットすべてを回復（年またぎ） ===")
{
    for (const [label, date, expected] of [["12/15", { month: 12, day: 15 }, true], ["2/28", { month: 2, day: 28 }, true], ["3/1", { month: 3, day: 1 }, false], ["11/30", { month: 11, day: 30 }, false]] as const) {
        const s = game(`p16-19-${label}`, date)
        putNexus(s, "p1", WINTER, 0) // Lv1（全Lvの節）
        const w1 = putSpirit(s, "p1", WHITE_SP, 1)
        const w2 = putSpirit(s, "p1", WHITE_SP, 1)
        const g = putSpirit(s, "p1", GREEN_SP, 1)
        for (const x of [w1, w2, g]) x.isRested = true
        fireStepTriggers(s, "end")
        assert((w1.isRested === false && w2.isRested === false) === expected, `${label}：白のスピリットが${expected ? "すべて回復する" : "回復しない"}`)
        assert(g.isRested === true, `${label}：白でないスピリットは回復しない`)
    }
}

console.log("=== 12b. 条件の判定そのもの（画面の「発動中」表示も読む stepConditionMet・誘発の triggeredConditionMet）が日付を見る ===")
{
    const s = game("cond-direct", { month: 12, day: 15 })
    const nex = putNexus(s, "p1", WINTER, 0)
    const cond = { dateRange: range(12, 1, 2, 29) }
    assert(stepConditionMet(s, "p1", nex, cond, undefined) === true, "stepConditionMet：12/15 は範囲内")
    assert(triggeredConditionMet(s, "p1", nex, nex, 1, cond, noCtx) === true, "triggeredConditionMet：12/15 は範囲内")
    s.matchDate = { month: 6, day: 1 }
    assert(stepConditionMet(s, "p1", nex, cond, undefined) === false, "stepConditionMet：6/1 は範囲外")
    assert(triggeredConditionMet(s, "p1", nex, nex, 1, cond, noCtx) === false, "triggeredConditionMet：6/1 は範囲外")
}

console.log("=== 13. P16-19-e2：Lv2 相手のスピリットの効果で相手の手札が増えたとき、1枚につき1枚ドロー ===")
{
    const s = game("p16-19-e2", { month: 7, day: 1 })
    putNexus(s, "p1", WINTER, 2) // Lv2
    const oppSp = putSpirit(s, "p2", RED_SP, 1)
    const before = s.players.p1.hand.length
    resolveAction(s, "p2", oppSp, { type: "draw", count: 2 })
    assert(s.players.p1.hand.length === before + 2, `相手の手札が2枚増えたので2枚ドローする (${String(s.players.p1.hand.length - before)}枚)`)
}

console.log("=== 14. N1：P16-23-e1 配置時、期間内ならコスト7以上の相手のスピリットを戻して1枚ドロー ===")
{
    for (const [label, date, victimId, expected] of [["2/1・コスト7", { month: 2, day: 1 }, COST7, true], ["3/31・コスト7", { month: 3, day: 31 }, COST7, true], ["4/1・コスト7", { month: 4, day: 1 }, COST7, false], ["2/10・コスト6", { month: 2, day: 10 }, COST6, false]] as const) {
        const s = game(`p16-23-${label}`, date)
        s.players.p1.hand = [GRADUATION]
        const victim = putSpirit(s, "p2", victimId, 1)
        const handBefore = 0
        const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
        assert(err === null, `${label}：配置できる (${String(err)})`)
        const bounced = s.players.p2.hand.includes(victimId) && !s.players.p2.field.spirits.includes(victim)
        assert(bounced === expected, `${label}：${expected ? "相手を手札に戻す" : "発揮しない（戻さない）"}`)
        assert(s.players.p1.hand.length === handBefore + (expected ? 1 : 0) - 0, `${label}：${expected ? "1枚ドローする" : "ドローしない"}`)
    }
}

console.log("=== 15. P16-23-e2：Lv2 スタートステップにトラッシュのコスト2以下のスピリットを無償召喚 ===")
{
    const s = game("p16-23-e2", { month: 7, day: 1 })
    putNexus(s, "p1", GRADUATION, 2) // Lv2
    s.players.p1.trashCards = [RED_SP, COST7]
    fireStepTriggers(s, "start")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RED_SP) && s.players.p1.trashCards.includes(COST7), "コスト2以下のスピリットだけ召喚する（期間外でも別の節は動く）")
}

console.log("=== 16. SJ16-03 鳥獣魔神：右合体・左合体のアタック時 ===")
{
    const putCombined = (s: GameState, slot: "left" | "right", cores: number) => {
        const host = putSpirit(s, "p1", COST6, cores) // 合体条件：コスト4以上
        const br = createInstance(TORIGAMI, s.turn, 0)
        s.players.p1.field.combinedBraves.push(br)
        host.braveRefs = [{ slot, instanceId: br.instanceId }]
        refreshLevelAsOverrides(s)
        return host
    }
    {
        const s = game("sj16-03-right", { month: 7, day: 1 })
        const host = putCombined(s, "right", 3)
        const targets = [putSpirit(s, "p2", RED_SP, 1), putSpirit(s, "p2", RED_SP, 1), putSpirit(s, "p2", RED_SP, 1), putSpirit(s, "p2", RED_SP, 1)]
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
        const gone = targets.filter((t) => !s.players.p2.field.spirits.includes(t) || t.waiting !== undefined).length
        assert(gone === 3, `右合体：このスピリットのコア3個につき BP5000以下の相手のスピリット3体を破壊する (${String(gone)}体)`)
    }
    {
        const s = game("sj16-03-left", { month: 7, day: 1 })
        const host = putCombined(s, "left", 2)
        const opp = putSpirit(s, "p2", RED_SP, 1)
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
        assert(host.cores === 3, `左合体：ボイドからコア1個を合体スピリットに置く (${String(host.cores)}個)`)
        assert(opp.isRested === true, "左合体：相手のスピリット1体を疲労させる")
    }
    {
        const s = game("sj16-03-left-noopp", { month: 7, day: 1 })
        const host = putCombined(s, "left", 2)
        handleAction(s, "p1", { type: "nextPhase" })
        handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
        assert(host.cores === 3, "左合体：相手のスピリットがいなくてもコアは置ける（Q21829）")
    }
}

console.log("=== 17. SJ16-04 ゲイルロードウィンド ===")
{
    const s = game("sj16-04-seal", { month: 7, day: 1 })
    const a = putSpirit(s, "p2", RED_SP, 1)
    const b = putSpirit(s, "p2", RED_SP, 1)
    s.players.p1.hand = [GALE]
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    // 《封印時》：ライフに[ソウルコア]がある
    s.players.p1.soulCore = { zone: "life" }
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    const bounced = s.players.p2.hand.length
    assert(a.isRested === true || b.isRested === true || bounced > 0, "フラッシュ：相手のスピリット1体を疲労させる")
    assert(bounced === 1, `《封印時》その後、疲労状態の相手のスピリット1体を手札に戻す (${String(bounced)}枚)`)
    const s2 = game("sj16-04-noseal", { month: 7, day: 1 })
    putSpirit(s2, "p2", RED_SP, 1)
    s2.players.p1.hand = [GALE]
    s2.players.p1.reserve = 10
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.hand.length === 0 && s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.isRested === true, "封印時でなければ疲労させるだけで戻さない")
}

console.log("=== 18. SJ16-05 最強ボスザル アラシ ===")
{
    const s = game("sj16-05", { month: 7, day: 1 })
    const me = putSpirit(s, "p1", ARASHI, 4) // Lv3
    s.players.p1.soulCore = { zone: "life" }
    const victim = putSpirit(s, "p2", COST7, 1) // BP4000（20000以下）
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s.players.p2.field.spirits.includes(victim) || victim.waiting !== undefined, "Lv3・《封印時》アタック時にBP20000以下の相手のスピリットを破壊する")
    const s2 = game("sj16-05-nosoul", { month: 7, day: 1 })
    const me2 = putSpirit(s2, "p1", ARASHI, 4)
    const victim2 = putSpirit(s2, "p2", COST7, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.players.p2.field.spirits.includes(victim2) && victim2.waiting === undefined, "封印時でなければ破壊しない")
    assert(getCard(ARASHI).effects.some((e) => e.kind === "constraint" && e.constraint.type === "indestructible" && e.levels?.join() === "2,3"), "Lv2・Lv3は破壊されない（効果データ）")
}

console.log("=== 19. SJ16-06 河童の可愛太郎：ソウルコアを移して回復 ===")
{
    const s = game("sj16-06", { month: 7, day: 1 })
    s.players.p1.soulCore = { zone: "instance", instanceId: "" }
    const me = putSpirit(s, "p1", KAPPA, 2)
    const other = putSpirit(s, "p1", RED_SP, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    other.isRested = true
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    const sc = s.players.p1.soulCore
    assert(sc?.zone === "instance" && sc.instanceId === other.instanceId, "[ソウルコア]を他の自分のスピリットに移動する")
    assert(!restedOf(other), "そうしたとき、[ソウルコア]が置かれたスピリットを回復させる")
}

console.log("=== 20. SJ16-06（対話あり）：回復状態の置き先でも移せる／移さないなら回復しない ===")
{
    const s = game("sj16-06-interactive", { month: 7, day: 1 }, true)
    const me = putSpirit(s, "p1", KAPPA, 2)
    const other = putSpirit(s, "p1", RED_SP, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    // 任意の誘発の確認→置き先の選択
    let guard = 0
    while (s.pendingChoice !== null && s.pendingChoice.confirm === true && guard++ < 3) handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(s.pendingChoice !== null && s.pendingChoice.candidates.includes(other.instanceId), "置き先の自分のスピリットを選ぶ待ちになる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: other.instanceId })
    const sc = s.players.p1.soulCore
    assert(sc?.zone === "instance" && sc.instanceId === other.instanceId, "置き先が回復状態でも[ソウルコア]は移る（回復できなくても移動は成立する）")
}
{
    const s = game("sj16-06-decline", { month: 7, day: 1 }, true)
    const me = putSpirit(s, "p1", KAPPA, 2)
    const other = putSpirit(s, "p1", RED_SP, 1)
    other.isRested = true
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    let guard = 0
    while (s.pendingChoice !== null && s.pendingChoice.confirm === true && guard++ < 3) handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    if (s.pendingChoice !== null) handleAction(s, "p1", { type: "resolveChoice" })
    const sc = s.players.p1.soulCore
    assert(sc?.zone === "instance" && sc.instanceId === me.instanceId && other.isRested === true, "移さないなら[ソウルコア]はそのままで、誰も回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1842）")
