// smoke パート2297（BS51-082 天蠍騎槍スコルランス・BS51-X03 神聖天獣ガーヤトリー・フォックス。部品 G51-18 TargetFilter.sagaOnly・G51-32 placeGrandwalkerCores.hosts）
import {
    answerPayConfirm,
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    playerHas,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SAGA_082 = "BS51-082" // 天蠍騎槍スコルランス（神話ブレイヴ・青・コスト4）
const X03 = "BS51-X03" // 神聖天獣ガーヤトリー・フォックス（緑・コスト6・遊精）
const SAGA_SPIRIT = "BS48-080" // 神剛槍ゴッドランス（神話ブレイヴ・白・コスト5）。スピリット状態で使う
const NORMAL_BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（通常ブレイヴ・赤・コスト3）
const HOST5 = "BS01-016" // コスト5のスピリット（ブレイヴの合体先）
const OPP6 = "BS01-021" // コスト6のスピリット（相手側。合体ブレイヴを除けば6）
const OPP7 = "BS01-023" // コスト7のスピリット（破壊対象外）
const YUSEI = "BS01-061" // エイプウィップ（系統「遊精」のスピリット・緑・コスト4）
const GREEN_GW = "BS47-X07" // 創界神ホルス（緑の創界神ネクサス・系統「エジット」。緑の支払い元）
const INDY = ["BS48-X08", "BS48-X09", "BS49-X09", "BS50-X12"] // 系統「インディーダ」の創界神ネクサス4つ

{
    // cardId は記憶で書かない。名前・種別・系統・braveKind をここで確かめる
    assert(getCard(SAGA_082).name === "天蠍騎槍スコルランス" && getCard(SAGA_082).braveKind === "saga", "SAGA_082は神話ブレイヴ")
    assert(getCard(X03).name === "神聖天獣ガーヤトリー・フォックス" && getCard(X03).family.includes("遊精"), "X03は遊精のスピリット")
    assert(getCard(SAGA_SPIRIT).braveKind === "saga" && getCard(NORMAL_BRAVE).braveKind === "normal", "神話と通常のブレイヴを分けている")
    assert(getCard(HOST5).cost === 5 && getCard(OPP6).cost === 6 && getCard(OPP7).cost === 7, "合体先・相手のコストを確かめた")
    assert(getCard(YUSEI).family.includes("遊精"), "YUSEIは遊精")
    assert(getCard(GREEN_GW).colors.includes("green") && getCard(GREEN_GW).family.includes("エジット"), "GREEN_GWは緑の創界神（インディーダではない）")
    for (const id of INDY) assert(getCard(id).family.includes("インディーダ") && getCard(id).type === "nexus", `${id}はインディーダの創界神ネクサス`)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => "BS01-002")
    s.players.p2.deck = Array.from({ length: 40 }, () => "BS01-002")
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 合体中のブレイヴを直接付ける（合体の成立条件は別の部品のテストで確かめている）
function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle; i++) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス成立")
    }
}

function answerOption(s: GameState, pid: PlayerId, index: number): void {
    const pc = s.pendingChoice
    assert(pc !== null && pc !== undefined && pc.kind === "option", `選択肢待ち（実際=${pc?.kind}）`)
    assert(handleAction(s, pid, { type: "resolveChoice", option: pc!.options![index]! }) === null, `選択肢${index}を選ぶ`)
}

console.log("=== 1. 082-e1：①破壊（合体ブレイヴのコストを除いて6以下）／②ターンに1回の回復 ===")
{
    // 動く：合体先の相手（コスト6・合体ブレイヴ込みで9）は破壊でき、コスト7は残る
    const s = game("082-e1-destroy", true)
    const host = putSpirit(s, "p1", HOST5, 1)
    attachBrave(s, "p1", host, SAGA_082)
    const opp = putSpirit(s, "p2", OPP6, 1)
    attachBrave(s, "p2", opp, NORMAL_BRAVE)
    const big = putSpirit(s, "p2", OPP7, 1)
    fireTrigger(s, "p1", host, "onAttack")
    answerOption(s, "p1", 0)
    if (s.pendingChoice?.kind === "target") assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: opp.instanceId }) === null, "破壊対象を選ぶ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "動く：合体ブレイヴを除けばコスト6の相手を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "動かない：コスト7は破壊しない")
}

console.log("=== 2. 082-e1：②ターンに1回の回復（相手がいるとき） ===")
{
    // 動く：相手のスピリットがいれば回復し、同じターンの2回目は回復しない
    const s = game("082-e1-refresh", true)
    const host = putSpirit(s, "p1", HOST5, 1)
    attachBrave(s, "p1", host, SAGA_082)
    putSpirit(s, "p2", OPP7, 1)
    host.isRested = true
    fireTrigger(s, "p1", host, "onAttack")
    answerOption(s, "p1", 1)
    assert(!host.isRested, "動く：相手のスピリットがいれば回復する")
    host.isRested = true
    fireTrigger(s, "p1", host, "onAttack")
    if (s.pendingChoice?.kind === "option") answerOption(s, "p1", 1)
    assert(host.isRested === true, "動かない：同じターンの2回目は回復しない")
}
{
    // 動かない：相手のスピリット／アルティメットがいなければ回復しない
    const s = game("082-e1-noopp", true)
    const host = putSpirit(s, "p1", HOST5, 1)
    attachBrave(s, "p1", host, SAGA_082)
    host.isRested = true
    fireTrigger(s, "p1", host, "onAttack")
    if (s.pendingChoice?.kind === "option") answerOption(s, "p1", 1)
    assert(host.isRested === true, "動かない：相手のスピリットがいなければ回復しない")
}

console.log("=== 3. 082-e2：神話ブレイヴだけ、合体先のコア4個以上のとき、ブロックされない ===")
function blockAttempt(seed: string, cores: number, attacker: string): string | null {
    const s = game(seed)
    const gw = putGw(s, "p1", GREEN_GW, cores)
    attachBrave(s, "p1", gw, SAGA_082)
    const me = putSpirit(s, "p1", attacker, 1)
    const blocker = putSpirit(s, "p2", OPP6, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    passFlash(s)
    return handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
}
{
    // 動く：コア4個で、スピリット状態の神話ブレイヴはブロックされない
    assert(blockAttempt("082-e2-4", 4, SAGA_SPIRIT) !== null, "動く：コア4個なら神話ブレイヴのスピリット状態はブロックされない")
}
{
    // 動かない：コア3個ならブロックされる
    assert(blockAttempt("082-e2-3", 3, SAGA_SPIRIT) === null, "動かない：コア3個なら神話ブレイヴはブロックされる")
}
{
    // 動かない：神話でないブレイヴのスピリット状態はブロックされる（コア4個でも）
    assert(blockAttempt("082-e2-normal", 4, NORMAL_BRAVE) === null, "動かない：神話でないブレイヴはブロックされる")
}

console.log("=== 4. X03-e1：インディーダの創界神ネクサス（置き先3つまで選ぶ）に2個ずつ・緑のコアの支払い ===")
{
    // 動く：4つから3つを1つずつ選び、選んだ3つに2個ずつ。選ばれなかった1つは増えない
    const s = game("x03-e1-pick", true)
    const x = putSpirit(s, "p1", X03, 1)
    const gws = INDY.map((id) => putGw(s, "p1", id, 0))
    const green = putGw(s, "p1", GREEN_GW, 1)
    fireSummonTrigger(s, "p1", x)
    const picks = [gws[0]!, gws[2]!, gws[3]!]
    for (const p of picks) {
        assert(s.pendingChoice?.kind === "target", `置き先を選ぶ（実際=${s.pendingChoice?.kind}）`)
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: p.instanceId }) === null, "置き先を1つ選ぶ")
    }
    assert(picks.every((p) => p.cores === 2) && gws[1]!.cores === 0, "動く：選んだ3つに2個ずつ、選ばなかった1つは増えない")
    answerPayConfirm(s, "p1")
    assert(green.cores === 0 && x.cores === 2, "動く：緑の創界神のコア1個をこのスピリットに置く")
    assert(playerHas(s, "p2", "noBurstEffectForPid"), "動く：相手はこのターン、バースト効果を発揮できない")
}
{
    // 動かない：支払いを断れば、コアは置かれてもバースト禁止は付かない（緑のコアは減らない）
    const s = game("x03-e1-decline", true)
    const x = putSpirit(s, "p1", X03, 1)
    putGw(s, "p1", INDY[0]!, 0)
    putGw(s, "p1", INDY[1]!, 0)
    const green = putGw(s, "p1", GREEN_GW, 1)
    fireSummonTrigger(s, "p1", x)
    assert(s.pendingChoice?.kind !== "target", "動かない：候補が3つ以下なら置き先を聞かない")
    const pc = s.pendingChoice
    assert(pc?.kind === "option" && pc.confirm === true, "支払いの確認が出ている")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "支払いを断る（オプションを選ばない）")
    assert(green.cores === 1, "動かない：断れば緑のコアは減らない")
    assert(!playerHas(s, "p2", "noBurstEffectForPid"), "動かない：断れば相手のバースト禁止は付かない")
}
{
    // 動く：候補が2つなら聞かずに両方へ2個ずつ
    const s = game("x03-e1-two", true)
    const x = putSpirit(s, "p1", X03, 1)
    const a = putGw(s, "p1", INDY[0]!, 0)
    const b = putGw(s, "p1", INDY[1]!, 0)
    putGw(s, "p1", GREEN_GW, 1)
    fireSummonTrigger(s, "p1", x)
    assert(s.pendingChoice?.kind !== "target", "候補2つでは置き先を聞かない")
    assert(a.cores === 2 && b.cores === 2, "動く：候補2つなら両方に2個ずつ")
}

console.log("=== 5. X03-e2：Lv2以上のアタック時、遊精のスピリット1体と創界神1つに1個ずつ ===")
{
    // 動く：遊精のスピリット（自分が選ぶ）と、インディーダの創界神に1個ずつ
    const s = game("x03-e2-pick", true)
    const x = putSpirit(s, "p1", X03, 3)
    const yusei = putSpirit(s, "p1", YUSEI, 0)
    const gw = putGw(s, "p1", INDY[0]!, 0)
    fireTrigger(s, "p1", x, "onAttack")
    if (s.pendingChoice?.kind === "target") assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: yusei.instanceId }) === null, "遊精を選ぶ")
    assert(yusei.cores === 1 && gw.cores === 1 && x.cores === 3, "動く：遊精に1個・インディーダの創界神に1個、X03自身は増えない")
}
{
    // 動く：遊精が自分（X03）しかいなければ自身に置ける
    const s = game("x03-e2-self")
    const x = putSpirit(s, "p1", X03, 3)
    putGw(s, "p1", INDY[0]!, 0)
    fireTrigger(s, "p1", x, "onAttack")
    assert(x.cores === 4, "動く：自身も遊精として選べる")
}
{
    // 動かない：Lv1ではアタック時の効果は出ない
    const s = game("x03-e2-lv1")
    const x = putSpirit(s, "p1", X03, 1)
    const gw = putGw(s, "p1", INDY[0]!, 0)
    fireTrigger(s, "p1", x, "onAttack")
    assert(gw.cores === 0 && x.cores === 1, "動かない：Lv1ではインディーダの創界神に置かない")
}

console.log("=== 合格のまとめ ===")
console.log("すべてのチェックに合格しました 🎉（part2297）")
