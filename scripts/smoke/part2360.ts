// smoke パート2360（配布カード P19 u01 14枚：手本と形が違うところ。PROMO19_PLAN.md・BSC3435_PLAN_basic.md）
import {
    assert,
    createGame,
    effectiveBp,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { cardFamilies } from "../../shared/rules/keywordState"

const DAN = "BS47-10thX02" // 創界神ダン（光導・創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const COST4 = "BS01-012" // トライソードン（コスト4）
const COST5 = "BS01-016" // スケルトン・ジョウ（コスト5）
const COST6 = "BS01-020" // 翼刃竜スティラノドン（コスト6）
const COST8 = "BS01-025" // 要塞龍ギガ（コスト8）
const KODO = "BSC34-014" // 天秤ロボRe-BuLa（光導・コスト1）
const ULT = "BSC17-001" // アルティメット・ブレイドラ（コスト1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DAN).name === "創界神ダン" && getCard(DAN).nexusKind === "grandwalker", "DANは創界神ダン")
    assert(getCard(KODO).family.includes("光導"), "KODOは光導")
    assert(getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard("P19-16").name === "龍皇ジークフリード50" && getCard("P19-16").colors.length === 6, "P19-16は6色")
    assert(getCard("P19-21").team?.includes("シャイニーハーツ") === true, "P19-21はチーム：シャイニーハーツ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

// p1 がアタックし、p2 のフラッシュで手札のマジックを使う場面にする
function castFlash(s: GameState, cardId: string): void {
    const attacker = s.players.p1.field.spirits[0]
    assert(attacker !== undefined, "アタッカーがいる")
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker!.instanceId }) === null, "アタック宣言")
    s.players.p2.hand = [cardId]
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `${cardId} を使用できる（${err ?? "ok"}）`)
}

function answerOption(s: GameState, want: string): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const option = pc.options?.find((o) => o.includes(want))
        if (option !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option })
        else if (pc.candidates?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
}

console.log("=== 1. P19-01：ダンありで2体重疲労／ダンなしで1体 ===")
{
    const s = game("p19-01-dan")
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", COST4, 1)
    putOnField(s, "p2", DAN, 3)
    castFlash(s, "P19-01")
    assert(s.players.p1.field.spirits.every((x) => x.heavyRested === true), "1: ダンありで相手2体とも重疲労")
}
{
    const s = game("p19-01-nodan")
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", COST4, 1)
    castFlash(s, "P19-01")
    assert(s.players.p1.field.spirits.filter((x) => x.heavyRested === true).length === 1, "1: ダンなしでは1体だけ重疲労")
}

console.log("=== 2. P19-02／03：ダンで行き先・合計コストが変わる ===")
{
    const s = game("p19-02-dan")
    putOnField(s, "p1", COST8, 1)
    putOnField(s, "p2", DAN, 3)
    castFlash(s, "P19-02")
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.deck[s.players.p1.deck.length - 1] === COST8, "2: ダンありではデッキの下へ")
}
{
    const s = game("p19-02-nodan")
    putOnField(s, "p1", COST8, 1)
    castFlash(s, "P19-02")
    assert(s.players.p1.hand.includes(COST8), "2: ダンなしでは手札へ")
}
{
    const s = game("p19-03-dan")
    putOnField(s, "p1", COST8, 1)
    putOnField(s, "p1", COST5, 1)
    putOnField(s, "p2", DAN, 3)
    castFlash(s, "P19-03")
    assert(s.players.p1.field.spirits.length === 0, "2: ダンありでは合計13まで破壊（8+5）")
}
{
    const s = game("p19-03-nodan")
    putOnField(s, "p1", COST8, 1)
    putOnField(s, "p1", COST5, 1)
    castFlash(s, "P19-03")
    assert(s.players.p1.field.spirits.length === 1, "2: ダンなしでは合計8まで（1体残る）")
}

console.log("=== 3. P19-06／07／18：光導創界神があるときだけ追加分 ===")
{
    const s = game("p19-06")
    putOnField(s, "p1", VANILLA, 1)
    const ally = putOnField(s, "p2", KODO, 1)
    ally.isRested = true
    putOnField(s, "p2", DAN, 3)
    const before = effectiveBp(s, "p2", ally)
    castFlash(s, "P19-06")
    assert(effectiveBp(s, "p2", ally) === before + 10000, "3: P19-06 光導スピリットBP+10000")
    assert(Boolean(ally.isRested) === false, "3: P19-06 光導創界神があるので回復もする")
}
{
    const s = game("p19-07")
    const a = putOnField(s, "p1", COST4, 3)
    const b = putOnField(s, "p1", COST5, 3)
    putOnField(s, "p2", DAN, 3)
    castFlash(s, "P19-07")
    assert(a.cores + b.cores === 2, `3: P19-07 全体1個ずつ＋追加2個で合計4個リザーブへ（残り${a.cores + b.cores}）`)
}
{
    const s = game("p19-18")
    const a = putOnField(s, "p1", COST4, 3)
    putOnField(s, "p2", DAN, 3)
    castFlash(s, "P19-18")
    assert(a.cores === 1, "3: P19-18 光導創界神があるので合計2個トラッシュへ")
}

console.log("=== 4. P19-08／11：どちらか一方、条件付きの枝 ===")
{
    const s = game("p19-08-mode1", true)
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", COST4, 1)
    castFlash(s, "P19-08")
    answerOption(s, "アタックできない")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "cantAttack")), "4: P19-08 ①アタックできない")
    assert(!s.timedEffects.some((t) => t.content.some((c) => c.type === "unblockable")), "4: P19-08 両方は起きない")
}
{
    const s = game("p19-11-mode2", true)
    putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p2", KODO, 1)
    putOnField(s, "p2", DAN, 3)
    castFlash(s, "P19-11")
    answerOption(s, "ブロックされない")
    const ub = s.timedEffects.flatMap((t) => t.content).find((c) => c.type === "unblockable")
    assert(ub !== undefined && JSON.stringify(ub).includes('"spirit"') && !JSON.stringify(ub).includes("ultimate"), "4: P19-11 コスト6以上の相手スピリットからだけブロックされない（アルティメットは除く）")
}

console.log("=== 5. P19-12／14／19：その後・疲労したものだけ・除外 ===")
{
    const s = game("p19-12")
    putOnField(s, "p1", COST4, 1)
    putOnField(s, "p1", COST4, 1)
    putOnField(s, "p1", COST4, 1)
    putOnField(s, "p1", COST5, 1)
    const ally = putOnField(s, "p2", KODO, 1)
    putOnField(s, "p2", DAN, 3)
    castFlash(s, "P19-12")
    assert(s.players.p1.field.spirits.length === 1 && s.players.p1.field.spirits[0]?.cardId === COST5, "5: P19-12 コスト4以下3体だけ破壊")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "level")), "5: P19-12 その後、最高Lvとして扱う")
    assert(ally.cores === 1, "5: P19-12 対象の光導スピリットは場に残る")
}
{
    const s = game("p19-14")
    putOnField(s, "p1", VANILLA, 1)
    const refreshed = putOnField(s, "p1", COST4, 1)
    const already = putOnField(s, "p1", COST4, 1)
    already.isRested = true
    putOnField(s, "p2", DAN, 3)
    castFlash(s, "P19-14")
    assert(refreshed.isRested === true, "5: P19-14 コスト4以下の相手すべてを疲労させる")
    const cant = s.timedEffects.filter((t) => t.content.some((c) => c.type === "cantRefresh"))
    assert(cant.length === 1, "5: P19-14 この効果で疲労したものだけ回復できない")
    assert(!JSON.stringify(cant).includes(already.instanceId), "5: P19-14 元から疲労していた個体は含まない")
}
{
    const s = game("p19-19")
    putOnField(s, "p1", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    castFlash(s, "P19-19")
    assert(s.players.p1.hand.includes(VANILLA), "5: P19-19 バトルしている相手を手札へ")
    assert(s.players.p2.life === lifeBefore, "5: P19-19 光導創界神が無ければライフは増えない")
    assert(!s.players.p2.trashCards.includes("P19-19"), "5: P19-19 使用後はトラッシュでなく除外される")
}

console.log("=== 6. P19-04：重装甲・相手疲労で回復＋ドロー・アタック時支払い ===")
{
    const s = game("p19-04")
    const self = putOnField(s, "p1", "P19-04", 2)
    self.isRested = true
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId }) === null, "6: 相手がアタックして疲労する")
    assert(Boolean(self.isRested) === false, "6: P19-04 相手のスピリットが疲労したとき回復できる")
    assert(s.players.p1.hand.length === handBefore + 1, "6: P19-04 その後1枚ドローできる")
}
{
    const s = game("p19-04-attack")
    const self = putOnField(s, "p1", "P19-04", 2)
    putOnField(s, "p2", COST4, 1)
    s.players.p1.hand = [VANILLA]
    fireTrigger(s, "p1", self, "onAttack", "attacker")
    assert(s.players.p1.tegamotoFaceDown.length === 1, "6: P19-04 手札1枚を裏向きで手元に置く")
    assert(s.players.p2.field.spirits.length === 0, "6: P19-04 自分のBP以下の相手スピリットをデッキの下へ")
}


{
    const s = game("p19-04-block")
    const self = putOnField(s, "p1", "P19-04", 2)
    putOnField(s, "p2", COST4, 1)
    s.players.p1.hand = [VANILLA]
    fireTrigger(s, "p1", self, "onBlock", "blocker")
    assert(s.players.p2.field.spirits.length === 0, "6: P19-04 ブロック時も手札を置いて相手スピリットをデッキの下へ")
}
{
    const s = game("p19-04-armor")
    const self = putOnField(s, "p1", "P19-04", 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, self.instanceId, ["purple"], "magic")
    assert(s.players.p1.field.spirits.includes(self), "6: P19-04 【重装甲：紫・白】で紫の効果を受けない")
}

console.log("=== 7. P19-16：召喚時コア50個・回復はターン1回でも破壊は2回目も ===")
{
    const s = game("p19-16-summon")
    putOnField(s, "p2", DAN, 10)
    s.players.p1.hand = ["P19-16"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal" } }) === null, "7: P19-16 召喚")
    assert(!s.players.p2.field.nexuses.some((x) => x.cardId === DAN), "7: P19-16 相手の創界神のコア50個までをボイドへ（0個で場を離れる）")
}
{
    const s = game("p19-16-attack")
    const self = putOnField(s, "p1", "P19-16", 3)
    putOnField(s, "p1", DAN, 4)
    putOnField(s, "p2", COST4, 1)
    self.isRested = true
    fireTrigger(s, "p1", self, "onAttack", "attacker")
    assert(Boolean(self.isRested) === false, "7: P19-16 アタック時回復する")
    assert(s.players.p2.field.spirits.length === 0, "7: P19-16 コア2個を置いてBP10000以下を破壊")
    // 同じターンの2回目：回復はしないが、コアを払えば破壊はできる
    putOnField(s, "p2", COST5, 1)
    self.isRested = true
    fireTrigger(s, "p1", self, "onAttack", "attacker")
    assert(self.isRested === true, "7: P19-16 同じターンに2回目の回復は起きない")
    assert(s.players.p2.field.spirits.length === 0, "7: P19-16 同じターンの2回目でも破壊できる")
}

console.log("=== 8. P19-21：召喚/煌臨時2体戻す・合体スピリットはブロックされない ===")
{
    const s = game("p19-21-summon")
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", COST4, 1)
    putOnField(s, "p2", ULT, 1)
    s.players.p1.hand = ["P19-21"]
    s.players.p1.reserve = 20
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "normal" } }) === null, "8: P19-21 召喚")
    assert(s.players.p2.field.spirits.length === 0, "8: P19-21 相手のスピリット2体をデッキの下へ")
    assert(s.players.p2.field.ultimates.length === 1, "8: P19-21 アルティメットは対象外")
}


console.log("=== 9. 系統：光導（場の外でも）・P19-21 煌臨と合体スピリット ===")
{
    const s = game("p19-family")
    for (const id of ["P19-01", "P19-02", "P19-03", "P19-06", "P19-07", "P19-08", "P19-11", "P19-12", "P19-14", "P19-18", "P19-19"]) {
        assert(cardFamilies(s, "p1", getCard(id)).includes("光導"), `9: ${id} は系統：光導を持つ`)
    }
}
{
    const s = game("p19-21-kourin")
    const host = putOnField(s, "p1", "BSC16-006", 1) // ［純白の乙女］サヤ・シャイン（詩姫・コスト5）
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", COST4, 1)
    s.players.p1.hand = ["P19-21"]
    putOnField(s, "p1", DAN, 3)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "9: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "9: 詩姫がアタックしてフラッシュを開く")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "9: 相手がフラッシュをパス")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `9: P19-21 詩姫コスト5以上へ煌臨できる（${err ?? "ok"}）`)
    assert(s.players.p2.field.spirits.length === 0, "9: P19-21 煌臨時も相手スピリット2体をデッキの下へ")
}
{
    const s = game("p19-21-unblockable")
    putOnField(s, "p1", "P19-21", 2)
    const host = putOnField(s, "p1", "BSC16-006", 1)
    const brave = putOnField(s, "p1", "BS16-060", 1)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brave.instanceId)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    const blocker = putOnField(s, "p2", COST8, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "9: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "9: 合体した詩姫がアタック")
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err !== null, "9: P19-21 Lv2・3の間、合体している詩姫はブロックされない")
}

console.log("すべてのチェックに合格しました 🎉（part2360）")
