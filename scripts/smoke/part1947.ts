// smoke パート1947（PROMO17-u01：煌臨編の時期のプロモ P17・PX17。実装した26枚）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    fireStepTriggers,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { canBlock } from "../../shared/block"
import { instColors, instHasCost } from "../../shared/rules/level"
import { kourinCheck } from "../../shared/rules/kourin"
import { countSymbols } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000）
const RED6 = "BS10-009" // 赤・コスト6・バニラ
const PURPLE5 = "BS03-020" // 紫・コスト5・バニラ
const PURPLE6 = "BS02-023" // 紫・コスト6・バニラ
const GREEN4 = "BS05-024" // 緑・コスト4・BP5000・バニラ
const GREEN6 = "BS04-030" // 緑・コスト6・バニラ
const GREEN6BIG = "BS31-035" // 緑・コスト6・BP13000/20000・バニラ
const WHITE6 = "BS02-046" // 白・コスト6・バニラ
const YELLOW5 = "BS03-063" // 黄・コスト5・バニラ
const YELLOW6 = "BS02-074" // 黄・コスト6・バニラ
const BLUE5 = "BS03-091" // 青・コスト5・バニラ
const BLUE6 = "BS05-052" // 青・コスト6・バニラ
const K_RED = "BS41-009" // 赤・《煌臨：赤＆コスト3以上》
const K_PURPLE = "BS42-022" // 紫・《煌臨：紫＆コスト3以上》
const K_GREEN = "BS40-031" // 緑・《煌臨：コスト3以上》
const K_WHITE = "BS40-038" // 白・機獣・《煌臨：コスト3以上》
const K_YELLOW = "BS40-045" // 黄・《煌臨：コスト2以上》
const KIJU = "BS07-029" // 白・機獣・《煌臨》なし
const NEXUS_A = "BS14-075"
const NEXUS_B = "BS14-078"
const ULTIMATE = "BS24-066" // コスト5・BP10000
const SHINNO_A = "BS38-RVX03" // 神皇・緑コスト6
const SHINNO_B = "BS39-X01" // 神皇
const KAMEN = "SD42-002" // 仮面・コスト2
const SHINY = "BSC16-004" // 【シャイニーハーツ】のスピリット
const BUILD = "SD42-CP08" // 仮面ライダービルド ラビットタンクフォーム
const TANSHO = { red: "BS40-CP01", purple: "BS41-CP01", green: "BS40-CP02", yellow: "BS42-CP02", blue: "BS41-CP03" }

console.log("=== 前提: カードの機械確認 ===")
{
    const is = (id: string, type: string, color: string, cost: number) => {
        const c = getCard(id)
        assert(c.type === type && c.colors.includes(color as never) && c.cost === cost, `${id} ${c.name} は ${color}・コスト${cost}`)
    }
    is(VANILLA, "spirit", "red", 1)
    is(RED6, "spirit", "red", 6)
    is(PURPLE5, "spirit", "purple", 5)
    is(PURPLE6, "spirit", "purple", 6)
    is(GREEN4, "spirit", "green", 4)
    is(GREEN6, "spirit", "green", 6)
    is(GREEN6BIG, "spirit", "green", 6)
    is(WHITE6, "spirit", "white", 6)
    is(YELLOW5, "spirit", "yellow", 5)
    is(YELLOW6, "spirit", "yellow", 6)
    is(BLUE5, "spirit", "blue", 5)
    is(BLUE6, "spirit", "blue", 6)
    for (const id of [K_RED, K_PURPLE, K_GREEN, K_WHITE, K_YELLOW]) assert(getCard(id).effects.some((e) => e.kind === "kourin"), `${id} は《煌臨》を持つ`)
    assert(getCard(KIJU).family.includes("機獣") && !getCard(KIJU).effects.some((e) => e.kind === "kourin"), "KIJU は《煌臨》を持たない機獣")
    assert(getCard(K_WHITE).family.includes("機獣"), "K_WHITE は機獣")
    assert(getCard(NEXUS_A).type === "nexus" && getCard(NEXUS_B).type === "nexus", "ネクサス2種")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATE はアルティメット")
    assert([SHINNO_A, SHINNO_B].every((id) => getCard(id).family.includes("神皇")), "神皇2種")
    assert(getCard(KAMEN).family.includes("仮面"), "KAMEN は仮面")
    assert(getCard(BUILD).name === "仮面ライダービルド ラビットタンクフォーム", "BUILD のカード名")
    for (const id of Object.values(TANSHO)) assert(getCard(id).family.includes("誕晶神"), `${id} は誕晶神`)
}

type Pick = "skip" | { id: string } | { option: string } | { card: number }

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "ultimate" ? f.ultimates : type === "nexus" ? f.nexuses : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some((x) => x.instanceId === inst.instanceId)

function ok(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}（${err ?? "ok"}）`)
}

// 選択待ちに picks を順に答え、尽きたら先頭の候補で答える。聞かれた種類の一覧を返す
function answer(s: GameState, ...picks: Pick[]): string[] {
    const asked: string[] = []
    for (let n = 0; s.pendingChoice && n < 60; n++) {
        const c = s.pendingChoice
        asked.push(c.orderPick ? "order" : c.kind)
        const p = picks.shift()
        const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
        if (p === "skip") {
            // 何も付けない＝選ばない
        } else if (p) Object.assign(a, "id" in p ? { instanceId: p.id } : "option" in p ? { option: p.option } : { cardIndex: p.card })
        else if (c.orderPick) a.order = [...c.orderPick.keys]
        else if (c.kind === "target") a.instanceId = c.candidates.find((id) => !c.selectedIds?.includes(id))!
        else if (c.kind === "option") a.option = c.options![0]!
        else a.cardIndex = c.cardIndices!.find((i) => !c.selectedCardIndices?.includes(i))!
        const err = handleAction(s, c.pid, a)
        if (err !== null) {
            assert(false, `選択「${c.prompt}」に答えられる（${err}）`)
            break
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return asked
}

function attack(s: GameState, inst: CardInstance): void {
    s.turnPlayer = "p1"
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: inst.instanceId }, "アタックできる")
}

// p1 の base でアタックし、p2 がパスした後のフラッシュで top を《煌臨》する（重ねても instanceId は変わらない）
function kourin(s: GameState, base: CardInstance, top: string): string | null {
    s.players.p1.hand.push(top)
    s.players.p1.soulCore = { zone: "reserve" }
    attack(s, base)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    return handleAction(s, "p1", { type: "kourin", handIndex: s.players.p1.hand.length - 1, targetInstanceId: base.instanceId })
}
function kourinOk(s: GameState, base: CardInstance, top: string): void {
    const err = kourin(s, base, top)
    assert(err === null && base.cardId === top, `${getCard(top).name}を《煌臨》で重ねられる（${err ?? "ok"}）`)
}
const oppEffect = (s: GameState, action: EffectAction, target: CardInstance) => resolveAction(s, "p2", null, action, target.instanceId, ["purple"], "spirit")

// ---------------------------------------------------------------------------
console.log("=== 1. 生還者（P17-01・03・04・08・09）：色の扱い・破壊耐性・重ねるときの効果 ===")
// ---------------------------------------------------------------------------
{
    for (const [id, own, extra] of [
        ["P17-01", "red", "white"],
        ["P17-03", "green", "red"],
        ["P17-04", "white", "purple"],
        ["P17-08", "purple", "white"],
        ["P17-09", "yellow", "white"],
    ] as const) {
        const s = game(`${id}-static`)
        const me = put(s, "p1", id)
        const other = put(s, "p1", VANILLA)
        assert(instColors(me).includes(own) && instColors(me).includes(extra), `${id} は${extra}としても扱う`)
        assert(countSymbols(s.players.p1, [extra]) >= 1, `${id} のシンボルも${extra}として数える`)
        oppEffect(s, { type: "destroy", count: 1 }, me)
        assert(onField(s, "p1", me), `${id} は相手の効果で破壊されない`)
        oppEffect(s, { type: "destroy", all: true }, me)
        assert(onField(s, "p1", me) && !onField(s, "p1", other), `${id} は全体破壊でも残り、ほかのスピリットは破壊される`)
    }
}
{
    // 01：赤のカードを重ねるとドロー。Lv1 と赤/白でないカードでは起きない
    const run = (cores: number, top: string) => {
        const s = game(`P17-01-${cores}-${top}`)
        const me = put(s, "p1", "P17-01", cores)
        kourinOk(s, me, top)
        return s.players.p1.hand.length
    }
    assert(run(3, K_RED) === 1, "01：Lv2 で赤を重ねると1枚ドロー")
    assert(run(3, K_WHITE) === 1, "01：Lv2 で白を重ねても1枚ドロー")
    assert(run(1, K_RED) === 0, "01：Lv1 ではドローしない")
    assert(run(3, K_GREEN) === 0, "01：緑を重ねてもドローしない")
}
{
    // 01：自分以外のスピリットに重ねたときは起きない
    const s = game("P17-01-other")
    put(s, "p1", "P17-01", 3)
    const other = put(s, "p1", GREEN4)
    kourinOk(s, other, K_WHITE)
    assert(s.players.p1.hand.length === 0, "01：別のスピリットに重ねてもドローしない")
}
{
    // 03：対話で「自分のスピリット」1体を選んでコアを置く
    const s = game("P17-03", true)
    const me = put(s, "p1", "P17-03", 3)
    const other = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    kourin(s, me, K_GREEN)
    assert(s.pendingChoice?.kind === "target" && !s.pendingChoice.candidates.includes(opp.instanceId), "03：コアを置く自分のスピリットを選ぶ")
    answer(s, { id: other.instanceId })
    assert(other.cores === 2 && me.cardId === K_GREEN, "03：選んだスピリットにボイドからコア1個、煌臨も終わる")
    const s2 = game("P17-03-lv1")
    const me2 = put(s2, "p1", "P17-03", 1)
    kourinOk(s2, me2, K_GREEN)
    assert(me2.cores === 1, "03：Lv1 では置かない")
}
{
    // 04：煌臨中でない相手だけが候補
    const s = game("P17-04", true)
    const me = put(s, "p1", "P17-04", 2)
    const plain = put(s, "p2", VANILLA)
    const stacked = put(s, "p2", K_GREEN)
    stacked.kourinOrigins = [GREEN4]
    kourin(s, me, K_WHITE)
    assert(s.pendingChoice === null || !s.pendingChoice.candidates.includes(stacked.instanceId), "04：煌臨中の相手は候補に出ない")
    answer(s)
    assert(!onField(s, "p2", plain) && s.players.p2.hand.includes(VANILLA) && onField(s, "p2", stacked), "04：煌臨中でない相手を手札に戻す")
    const s2 = game("P17-04-only-kourin")
    const me2 = put(s2, "p1", "P17-04", 2)
    const st2 = put(s2, "p2", K_GREEN)
    st2.kourinOrigins = [GREEN4]
    kourinOk(s2, me2, K_WHITE)
    assert(onField(s2, "p2", st2), "04：煌臨中の相手しかいなければ何も戻らない")
}
{
    // 08：紫/白を重ねると、煌臨中でない相手のコア1個をトラッシュへ
    const s = game("P17-08")
    const me = put(s, "p1", "P17-08", 3)
    const plain = put(s, "p2", VANILLA, 3)
    const stacked = put(s, "p2", K_GREEN, 5)
    stacked.kourinOrigins = [GREEN4]
    kourinOk(s, me, K_WHITE)
    assert(plain.cores === 2 && stacked.cores === 5 && s.players.p2.trashCores === 1, "08：煌臨中でない相手のコア1個がトラッシュに置かれる")
    const s2 = game("P17-08-green")
    const me2 = put(s2, "p1", "P17-08", 3)
    const plain2 = put(s2, "p2", VANILLA, 3)
    kourinOk(s2, me2, K_GREEN)
    assert(plain2.cores === 3, "08：緑を重ねても起きない")
}
{
    // 09：指定した1体はこのターン、アタックもブロックもできない
    const s = game("P17-09", true)
    const me = put(s, "p1", "P17-09", 2)
    const a = put(s, "p2", VANILLA)
    const b = put(s, "p2", VANILLA)
    kourin(s, me, K_WHITE)
    answer(s, { id: b.instanceId })
    assert(canBlock(s, "p2", b, "p1", me) !== null && canBlock(s, "p2", a, "p1", me) === null, "09：指定した相手だけブロックできない")
    const s2 = game("P17-09-red")
    const me2 = put(s2, "p1", "P17-09", 2)
    const a2 = put(s2, "p2", VANILLA)
    kourinOk(s2, me2, K_GREEN)
    // K_GREEN の煌臨時効果が相手を疲労させるので、疲労は見ない
    assert(canBlock(s2, "p2", a2, "p1", me2, { ignoreRested: true }) === null, "09：緑を重ねても起きない")
}

// ---------------------------------------------------------------------------
console.log("=== 2. P17-02 超・龍魔神 ===")
// ---------------------------------------------------------------------------
{
    const scene = (seed: string, right?: string) => {
        const s = game(seed, true)
        const left = put(s, "p1", GREEN6, 1)
        const brave = createInstance("P17-02", s.turn, 0)
        attachBrave(s, "p1", left, brave, { slot: "left" })
        const shin = right ? put(s, "p1", right, 1) : null
        if (shin) attachBrave(s, "p1", shin, brave, { slot: "right" })
        refreshLevelAsOverrides(s)
        return { s, left, shin }
    }
    {
        // 左右とも神皇：ドローの支払いと回復の支払いを別々に聞く
        const s = game("P17-02-both", true)
        const l = put(s, "p1", SHINNO_A, 1)
        const r = put(s, "p1", SHINNO_B, 1)
        const brave = createInstance("P17-02", s.turn, 0)
        attachBrave(s, "p1", l, brave, { slot: "left" })
        attachBrave(s, "p1", r, brave, { slot: "right" })
        const o1 = put(s, "p2", VANILLA)
        const o2 = put(s, "p2", ULTIMATE)
        attack(s, l)
        const asked = answer(s)
        console.log(`  （02：聞かれた順 ${asked.join("→")}）`)
        const gone = [o1, o2].filter((o) => !onField(s, "p2", o)).length
        assert(s.players.p1.hand.length === 1, "02：相手1体を疲労させて1枚ドロー")
        assert(gone === 1 && !l.isRested, "02：疲労状態の相手1体を破壊して回復する")
    }
    {
        const { s, left } = scene("P17-02-one")
        const o1 = put(s, "p2", VANILLA)
        attack(s, left)
        answer(s)
        assert(s.players.p1.hand.length === 1 && o1.isRested, "02：左だけの合体でもドローする")
        assert(onField(s, "p2", o1) && left.isRested, "02：左右に神皇がいなければ破壊も回復もしない")
    }
    {
        const { s, left } = scene("P17-02-none")
        attack(s, left)
        answer(s)
        assert(s.players.p1.hand.length === 0, "02：相手のスピリット/アルティメットがいなければドローしない")
    }
    {
        // 1つ目を断っても、2つ目（既に疲労している相手の破壊）は選べる
        const s = game("P17-02-decline", true)
        const l = put(s, "p1", SHINNO_A, 1)
        const r = put(s, "p1", SHINNO_B, 1)
        const brave = createInstance("P17-02", s.turn, 0)
        attachBrave(s, "p1", l, brave, { slot: "left" })
        attachBrave(s, "p1", r, brave, { slot: "right" })
        const rested = put(s, "p2", VANILLA)
        rested.isRested = true
        const awake = put(s, "p2", VANILLA)
        attack(s, l)
        assert(s.pendingChoice?.optional === true, "02：1つ目の支払いは断れる")
        answer(s, "skip")
        assert(s.players.p1.hand.length === 0 && !awake.isRested, "02：断ったのでドローしない")
        assert(!onField(s, "p2", rested) && !l.isRested, "02：2つ目は既に疲労していた相手を破壊して回復")
    }
}

// ---------------------------------------------------------------------------
console.log("=== 3. P17-05 オルタナティブソウル ===")
// ---------------------------------------------------------------------------
{
    const s = game("P17-05", true)
    const atk = put(s, "p1", GREEN4, 1)
    const ng = put(s, "p1", VANILLA, 1) // コスト1：K_GREEN の条件に合わない
    s.players.p1.reserve = 14
    s.players.p1.hand = ["P17-05", K_GREEN, VANILLA]
    s.players.p1.soulCore = { zone: "life" }
    s.phase = "main"
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "05：メインステップでは使えない")
    attack(s, atk)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, "05：アタックステップのフラッシュで使える")
    assert(s.pendingChoice !== null, "05：重ねるカード・対象を選ぶ")
    answer(s)
    assert(atk.cardId === K_GREEN && ng.cardId === VANILLA, "05：条件に合う自分のスピリットに重ねる")
    assert(s.players.p1.soulCore?.zone === "life", "05：[ソウルコア]は動かない")
}
{
    const s = game("P17-05-ng", true)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p1.reserve = 14
    s.players.p1.hand = ["P17-05", K_GREEN]
    attack(s, atk)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    answer(s)
    assert(atk.cardId === VANILLA && s.players.p1.hand.includes(K_GREEN), "05：条件を満たす対象がいなければ重ねられない")
}

{
    // 「トラッシュに置かずに」は、[ソウルコア]が既にトラッシュにあるときは使えない（KOURIN.md §4.1。Q6586 など）
    const s = game("P17-05-soul-trash", true)
    const atk = put(s, "p1", GREEN4, 1)
    s.players.p1.reserve = 14
    s.players.p1.hand = ["P17-05", K_GREEN]
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.trashCores = 1
    attack(s, atk)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    answer(s)
    assert(atk.cardId === GREEN4, "05：[ソウルコア]がトラッシュにあると重ねられない")
}

// ---------------------------------------------------------------------------
console.log("=== 4. 勇輝（P17-10・11・20・21・22・23）：戻らない・コア2個以下にならない ===")
// ---------------------------------------------------------------------------
{
    const minus: EffectAction = { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "spread", count: 1 }
    for (const id of ["P17-10", "P17-11", "P17-20", "P17-21", "P17-22", "P17-23"]) {
        const s = game(`${id}-static`)
        const me = put(s, "p1", id, 3)
        oppEffect(s, { type: "return", to: "hand", count: 1 }, me)
        oppEffect(s, { type: "return", to: "deckBottom", count: 1 }, me)
        assert(onField(s, "p1", me), `${id} は相手の効果で手札/デッキに戻らない`)
        oppEffect(s, minus, me)
        assert(me.cores === 3, `${id} は Lv2 以上なら相手の効果でコア2個以下にならない`)
        const s1 = game(`${id}-lv1`)
        const me1 = put(s1, "p1", id, 1)
        oppEffect(s1, minus, me1)
        assert(!onField(s1, "p1", me1), `${id} は Lv1 ならコアを取られて消滅する`)
    }
}
{
    const s = game("P17-10-atk")
    attack(s, put(s, "p1", "P17-10", 1))
    assert(s.players.p1.hand.length === 1, "10：アタック時に1枚ドロー")
}
{
    const s = game("P17-11-summon", true)
    const me = put(s, "p1", "P17-11")
    const n1 = put(s, "p2", NEXUS_A)
    const n2 = put(s, "p2", NEXUS_B)
    const sp = put(s, "p2", VANILLA)
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice !== null && !s.pendingChoice.candidates.includes(sp.instanceId), "11：候補は相手のネクサスだけ")
    answer(s, { id: n2.instanceId })
    assert(!onField(s, "p2", n2) && onField(s, "p2", n1) && s.players.p2.hand.includes(NEXUS_B), "11：選んだネクサスを手札に戻す")
}
{
    const s = game("P17-20", true)
    const me = put(s, "p1", "P17-20")
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice?.optional === true, "20：デッキを破棄するかを選べる")
    answer(s)
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.hand.length === 1, "20：1枚破棄して1枚ドロー")
    const s2 = game("P17-20-no", true)
    fireSummonTrigger(s2, "p1", put(s2, "p1", "P17-20"))
    answer(s2, "skip")
    assert(s2.players.p1.trashCards.length === 0 && s2.players.p1.hand.length === 0, "20：断れば何も起きない")
}
{
    const s = game("P17-21", true)
    const me = put(s, "p1", "P17-21")
    const a = put(s, "p2", VANILLA)
    const b = put(s, "p2", VANILLA)
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice?.pid === "p2", "21：疲労させる1体は相手が選ぶ")
    answer(s, { id: b.instanceId })
    assert(b.isRested && !a.isRested, "21：相手が選んだ1体が疲労する")
}
{
    const run = (victim: string, phase: "attack" | "main") => {
        const s = game(`P17-22-${victim}-${phase}`)
        put(s, "p1", "P17-22")
        const v = put(s, "p1", victim)
        s.phase = phase
        oppEffect(s, { type: "destroy", count: 1 }, v)
        assert(!onField(s, "p1", v), "22の前提：味方が破壊された")
        return s.players.p1.hand.length
    }
    assert(run(SHINY, "attack") === 1, "22：アタックステップに詩姫が破壊されると1枚ドロー")
    assert(run(VANILLA, "attack") === 0, "22：詩姫/天霊でなければドローしない")
    assert(run(SHINY, "main") === 0, "22：メインステップではドローしない")
}
{
    const s = game("P17-23")
    const me = put(s, "p1", "P17-23", 2)
    const c4 = put(s, "p2", GREEN4)
    const c6 = put(s, "p2", GREEN6)
    attack(s, me)
    assert(!onField(s, "p2", c4) && onField(s, "p2", c6), "23：Lv2 アタック時、コスト4/5の相手1体を破壊")
    const s1 = game("P17-23-lv1")
    const c4b = put(s1, "p2", GREEN4)
    attack(s1, put(s1, "p1", "P17-23", 1))
    assert(onField(s1, "p2", c4b), "23：Lv1 では破壊しない")
}

// ---------------------------------------------------------------------------
console.log("=== 5. 《煌臨》するスピリット（P17-12・13・14・19） ===")
// ---------------------------------------------------------------------------
{
    // 12：《煌臨》を持たない煌臨元だけを戻せる
    const s = game("P17-12", true)
    const me = put(s, "p1", PURPLE5, 2)
    const err = kourin(s, me, "P17-12")
    assert(err === null && me.cardId === "P17-12", "12：紫コスト5に重ねられる")
    assert(s.pendingChoice?.optional === true, "12：煌臨元を戻すかを選べる")
    answer(s)
    assert(s.players.p1.hand.filter((c) => c === PURPLE5).length === 1 && s.players.p1.hand.length === 3, "12：煌臨元を手札に戻して2枚ドロー")
    assert((me.kourinOrigins ?? []).length === 0, "12：煌臨元が無くなった")
    const s2 = game("P17-12-only-kourin", true)
    const me2 = put(s2, "p1", K_PURPLE, 2)
    kourin(s2, me2, "P17-12")
    answer(s2)
    assert(s2.players.p1.hand.length === 0 && me2.kourinOrigins?.length === 1, "12：煌臨元が《煌臨》持ちだけなら戻せずドローもしない")
    const s3 = game("P17-12-red")
    assert(kourin(s3, put(s3, "p1", RED6, 2), "P17-12") !== null, "12：赤には重ねられない")
}
{
    const s = game("P17-12-atk", true)
    const me = put(s, "p1", "P17-12", 2)
    const rested = put(s, "p2", VANILLA)
    rested.isRested = true
    const awake = put(s, "p2", VANILLA)
    const life = s.players.p1.life
    attack(s, me)
    answer(s)
    assert(!onField(s, "p2", rested) && onField(s, "p2", awake) && s.players.p1.life === life + 1, "12：疲労状態の相手を破壊してライフ+1")
    const s2 = game("P17-12-atk-none", true)
    put(s2, "p2", VANILLA)
    attack(s2, put(s2, "p1", "P17-12", 2))
    answer(s2)
    assert(s2.players.p1.life === life, "12：疲労状態の相手がいなければライフは増えない")
}
{
    // 13：系統「完全体」を持つカードはまだ1枚も無いので、この場面の間だけバニラのカードに系統を足す
    const families = getCard(GREEN4).family
    const s = game("P17-13")
    const base = put(s, "p1", GREEN4, 3)
    families.push("完全体")
    const n1 = put(s, "p2", NEXUS_A)
    const n2 = put(s, "p2", NEXUS_B)
    const mine = put(s, "p1", NEXUS_A)
    kourinOk(s, base, "P17-13")
    families.pop()
    assert(!onField(s, "p2", n1) && !onField(s, "p2", n2) && onField(s, "p1", mine), "13：煌臨時に相手のネクサスすべてを破壊する")
    assert(base.cores === 5, "13：破壊した2つぶんボイドからコア2個")
    const s2 = game("P17-13-ng")
    assert(kourin(s2, put(s2, "p1", GREEN4, 3), "P17-13") !== null, "13：完全体でなければ重ねられない")
}
{
    const s = game("P17-13-summon")
    const me = put(s, "p1", "P17-13", 1)
    fireSummonTrigger(s, "p1", me)
    assert(me.cores === 1, "13：ネクサスが無ければコアは増えない")
    put(s, "p2", NEXUS_A)
    fireSummonTrigger(s, "p1", me)
    assert(me.cores === 2 && s.players.p2.field.nexuses.length === 0, "13：召喚時も1つ破壊してコア1個")
}
{
    const s = game("P17-13-atk")
    const me = put(s, "p1", "P17-13", 3)
    attack(s, me)
    assert(!me.isRested, "13：アタック時に回復する")
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    assert(me.isRested, "13：同じターンの2回目は回復しない")
}
{
    const run = (top: string, seed: string) => {
        const s = game(`P17-14-${seed}`)
        s.players.p1.deck = [top, ...s.players.p1.deck]
        const me = put(s, "p1", WHITE6, 1)
        const life = s.players.p2.life
        kourinOk(s, me, "P17-14")
        return { hit: life - s.players.p2.life, refreshed: !me.isRested, hand: s.players.p1.hand.includes(top), s, me }
    }
    const both = run(K_WHITE, "both")
    assert(both.hit === 1 && both.refreshed && both.hand, "14：《煌臨》を持つ機獣なら、ライフ1個と回復の両方。カードは手札へ")
    const kiju = run(KIJU, "kiju")
    assert(kiju.hit === 1 && !kiju.refreshed && kiju.hand, "14：《煌臨》の無い機獣ならライフだけ")
    const miss = run(VANILLA, "miss")
    assert(miss.hit === 0 && !miss.refreshed && miss.hand, "14：どちらでもなければ手札に加えるだけ")
}
{
    // 14：アタック時は【煌臨中】だけ
    const run = (stacked: boolean) => {
        const s = game(`P17-14-atk-${stacked}`, true)
        s.players.p1.deck = [KIJU, ...s.players.p1.deck]
        const me = put(s, "p1", "P17-14", 1)
        if (stacked) me.kourinOrigins = [WHITE6]
        attack(s, me)
        const asked = s.pendingChoice !== null
        answer(s)
        return { asked, hand: s.players.p1.hand.length }
    }
    assert(run(true).asked && run(true).hand === 1, "14：煌臨中のアタック時はオープンするかを選べる")
    assert(!run(false).asked && run(false).hand === 0, "14：煌臨中でなければ発揮しない")
    const s = game("P17-14-opp-turn")
    const base = put(s, "p1", WHITE6, 1)
    s.players.p1.hand = ["P17-14"]
    s.players.p1.soulCore = { zone: "reserve" }
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = put(s, "p2", VANILLA)
    ok(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }, "相手がアタックする")
    assert(typeof kourinCheck(s, "p1", 0, base.instanceId) === "string", "14：『自分のアタックステップ』なので相手のターンには重ねられない")
}
{
    const s = game("P17-19")
    const base = put(s, "p1", YELLOW5, 4)
    const small = put(s, "p2", VANILLA)
    const big = put(s, "p2", GREEN6BIG)
    kourinOk(s, base, "P17-19")
    assert(countSymbols(s.players.p1, ["yellow"]) === 2, "19：Lv3 の自分のアタックステップは黄シンボル2つ")
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["yellow"]) === 1, "19：メインステップでは1つ")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const late = put(s, "p2", VANILLA)
    assert(declareBlock(s, "p2", small.instanceId) !== null, "19：煌臨中、BP10000以下の相手はブロックできない")
    assert(declareBlock(s, "p2", late.instanceId) !== null, "19：後から出た相手にも効く")
    assert(declareBlock(s, "p2", big.instanceId) === null, "19：BP13000の相手はブロックできる")
    const s2 = game("P17-19-plain")
    const me = put(s2, "p1", "P17-19", 1)
    const small2 = put(s2, "p2", VANILLA)
    attack(s2, me)
    assert(declareBlock(s2, "p2", small2.instanceId) === null, "19：煌臨中でなければブロックできる")
}

// ---------------------------------------------------------------------------
console.log("=== 6. ブレイヴ（P17-15・16） ===")
// ---------------------------------------------------------------------------
{
    const s = game("P17-15", true)
    const brave = put(s, "p1", "P17-15", 1)
    assert(instHasCost(brave, 5) && !instHasCost(brave, 4), "15：スピリット状態ではコスト5になる")
    oppEffect(s, { type: "destroy", all: true }, brave)
    assert(onField(s, "p1", brave), "15：スピリット状態では効果で破壊されない")
    resolveAction(s, "p1", null, { type: "destroy", side: "own", all: true }, undefined, ["red"], "magic")
    assert(onField(s, "p1", brave), "15：自分の効果でも破壊されない")
    kourin(s, brave, K_WHITE)
    assert(brave.cardId === K_WHITE, "15：スピリット状態のこのブレイヴに《煌臨》できる")
    assert(s.pendingChoice !== null, "15：煌臨元を合体させるかを選べる")
    answer(s)
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === "P17-15"), "15：煌臨元のこのカードがそのスピリットに合体する")
    const s2 = game("P17-15-no", true)
    const b2 = put(s2, "p1", "P17-15", 1)
    kourin(s2, b2, K_WHITE)
    answer(s2, { option: "合体しない" })
    assert(b2.kourinOrigins?.includes("P17-15") === true && s2.players.p1.field.combinedBraves.length === 0, "15：断れば煌臨元のまま")
}
{
    const s = game("P17-15-combined")
    const host = put(s, "p1", GREEN6, 1)
    attachBrave(s, "p1", host, createInstance("P17-15", s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(instHasCost(host, 10) && !instHasCost(host, 5), "15：合体中は「コスト5になる」が働かない（6＋4）")
    attack(s, host)
    assert(s.players.p1.hand.length === 1, "15：合体中のアタック時に1枚ドロー")
    const s2 = game("P17-15-alone")
    attack(s2, put(s2, "p1", "P17-15", 1))
    assert(s2.players.p1.hand.length === 0, "15：スピリット状態のアタックではドローしない")
}
{
    const start = (seed: string, combined: boolean) => {
        const s = game(seed, true)
        const host = put(s, "p1", GREEN4, 1)
        const brave = createInstance("P17-16", s.turn, combined ? 0 : 1)
        if (combined) attachBrave(s, "p1", host, brave)
        else s.players.p1.field.spirits.push(brave)
        refreshLevelAsOverrides(s)
        s.players.p1.hand = [GREEN6]
        s.players.p1.trashCards = ["P17-20", GREEN6]
        s.turnPlayer = "p1"
        s.phase = "attack"
        fireStepTriggers(s, "attack")
        return s
    }
    const s = start("P17-16", true)
    assert(s.pendingChoice !== null, "16：アタックステップ開始時に召喚するかを選べる")
    answer(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "P17-20"), "16：トラッシュのコスト4以下を無償で召喚")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === GREEN6), "16：コスト6は選べない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "16：『召喚時』効果は発揮されない（破棄もドローも起きない）")
    const no = start("P17-16-skip", true)
    answer(no, "skip")
    assert(!no.players.p1.field.spirits.some((x) => x.cardId === "P17-20"), "16：断れば召喚しない")
    const alone = start("P17-16-alone", false)
    assert(alone.pendingChoice === null, "16：合体していなければ発揮しない")
}

// ---------------------------------------------------------------------------
console.log("=== 7. P17-18 レイ・オーバ／P17-24 ビルド［2］ ===")
// ---------------------------------------------------------------------------
{
    const run = (deck: string[], ...picks: Pick[]) => {
        const s = game(`P17-18-${deck.join()}-${picks.length}`, true)
        s.players.p1.deck = [...deck, ...Array.from({ length: 10 }, () => GREEN4)]
        const me = put(s, "p1", "P17-18", 1)
        me.isRested = true
        fireSummonTrigger(s, "p1", me)
        assert(s.pendingChoice?.optional === true, "18：オープンするかを選べる")
        answer(s, ...picks)
        return { s, me }
    }
    const hit = run([SHINY, VANILLA])
    assert(hit.s.players.p1.field.spirits.some((x) => x.cardId === SHINY) && !hit.me.isRested, "18：対象のチームのスピリットを無償召喚して回復")
    assert(hit.s.players.p1.deck[0] === VANILLA && hit.s.players.p1.deck.length === 11, "18：残りはデッキの上に戻る")
    const miss = run([VANILLA, KIJU])
    assert(miss.me.isRested && miss.s.players.p1.deck.length === 12, "18：対象がいなければ回復せず、2枚とも上に戻す")
    const no = run([SHINY, VANILLA], "skip")
    assert(no.me.isRested && no.s.players.p1.deck[0] === SHINY, "18：オープンしなければ何も起きない")
}
{
    const s = game("P17-24", true)
    const kamen = put(s, "p1", KAMEN, 1)
    const bench = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["P17-24"]
    attack(s, kamen)
    answer(s)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    const before = effectiveBp(s, "p1", bench)
    ok(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "P17-24-e2" }, "24：【チェンジ】を使える")
    answer(s)
    assert(effectiveBp(s, "p1", bench) === before, "24：アタックしていないスピリットには BP+ されない")
    assert(kamen.cardId === "P17-24" && !kamen.isRested, "24：仮面のスピリットと回復状態で入れ替わる")
    assert(effectiveBp(s, "p1", kamen) === 3000 + 2000, "24：アタックしているスピリットの BP+2000 はこのバトルの間残る")
}
{
    const s = game("P17-24-atk")
    const me = put(s, "p1", "P17-24", 3)
    const small = put(s, "p2", GREEN4) // BP5000
    const big = put(s, "p2", GREEN6BIG)
    attack(s, me)
    assert(!onField(s, "p2", small) && onField(s, "p2", big), "24：Lv2 アタック時、BP5000以下の相手を破壊")
    const s1 = game("P17-24-lv1")
    const small1 = put(s1, "p2", VANILLA)
    attack(s1, put(s1, "p1", "P17-24", 1))
    assert(onField(s1, "p2", small1), "24：Lv1 では破壊しない")
}
{
    // 24：カード名は「…ラビットタンクフォーム」としても扱う（Q18049）
    const s = game("P17-24-name")
    put(s, "p1", "P17-24", 1)
    const other = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "destroy", side: "own", all: true, filter: { nameContains: getCard(BUILD).name } }, undefined, ["red"], "magic")
    assert(s.players.p1.trashCards.includes("P17-24") && onField(s, "p1", other), "24：元のカード名を指す効果の対象になる")
}

// ---------------------------------------------------------------------------
console.log("=== 8. PX17（01・02・03・04・06） ===")
// ---------------------------------------------------------------------------
{
    // 共通：誕晶神に重ねるときだけ[ソウルコア]を置かない。条件（色・コスト6以上）は守る
    for (const [id, color, plain, wrong] of [
        ["PX17-01", "red", RED6, BLUE6],
        ["PX17-02", "green", GREEN6, RED6],
        ["PX17-03", "purple", PURPLE6, RED6],
        ["PX17-04", "yellow", YELLOW6, RED6],
        ["PX17-06", "blue", BLUE6, RED6],
    ] as const) {
        const s = game(`${id}-tansho`)
        const base = put(s, "p1", TANSHO[color], 1)
        kourinOk(s, base, id)
        assert(s.players.p1.soulCore?.zone === "reserve", `${id}：誕晶神に重ねると[ソウルコア]はトラッシュに置かれない`)
        const s2 = game(`${id}-plain`)
        const base2 = put(s2, "p1", plain, 1)
        kourinOk(s2, base2, id)
        assert(s2.players.p1.soulCore?.zone === "trash", `${id}：ほかのスピリットに重ねると[ソウルコア]をトラッシュに置く`)
        const s3 = game(`${id}-wrong`)
        assert(kourin(s3, put(s3, "p1", wrong, 1), id) !== null, `${id}：色が違えば重ねられない`)
        const s4 = game(`${id}-lm17`)
        const other = color === "red" ? "LM17-05" : "LM17-01"
        assert(kourin(s4, put(s4, "p1", other, 1), id) !== null, `${id}：誕晶神でも色・コストの条件を満たさなければ重ねられない`)
    }
}
{
    const s = game("PX17-01-fx")
    const small = put(s, "p2", GREEN6BIG, 1) // BP13000
    kourinOk(s, put(s, "p1", RED6, 1), "PX17-01")
    assert(!onField(s, "p2", small), "PX17-01：BP17000以下の相手1体を破壊")
    const s2 = game("PX17-01-big")
    const big = put(s2, "p2", GREEN6BIG, 6) // Lv2以上で BP20000
    assert(effectiveBp(s2, "p2", big) > 17000, "PX17-01の前提：BP17000より大きい")
    kourinOk(s2, put(s2, "p1", RED6, 1), "PX17-01")
    assert(onField(s2, "p2", big), "PX17-01：BP17000より大きければ破壊できない")
}
{
    const s = game("PX17-02-fx")
    const small = put(s, "p2", VANILLA) // BP1000
    const mid = put(s, "p2", GREEN4) // BP5000
    const ult = put(s, "p2", ULTIMATE)
    kourinOk(s, put(s, "p1", GREEN6, 1), "PX17-02")
    assert(mid.isRested && ult.isRested && !small.isRested, "PX17-02：BP4000以上のスピリット/アルティメットだけ疲労")
}
{
    const run = (n: number, picks: Pick[] = []) => {
        const s = game(`PX17-03-${n}-${picks.length}`, true)
        const base = put(s, "p1", PURPLE6, 1)
        base.kourinOrigins = Array.from({ length: n - 1 }, () => VANILLA)
        const opp = put(s, "p2", VANILLA, 5)
        const nx = put(s, "p2", NEXUS_A, 3)
        kourin(s, base, "PX17-03")
        assert(s.pendingChoice?.optional === true, "PX17-03：破棄するかを選べる")
        answer(s, ...picks)
        return { left: base.kourinOrigins?.length ?? 0, lost: 8 - opp.cores - nx.cores, reserve: s.players.p2.reserve, trash: s.players.p2.trashCores }
    }
    const five = run(5)
    assert(five.lost === Math.floor((5 - five.left) / 2) && five.lost === 2, "PX17-03：5枚破棄ならコア2個（2枚につき1個）")
    assert(five.reserve === 12 && five.trash === 0, "PX17-03：コアはボイドに置かれる")
    const ten = run(10)
    assert(ten.left === 2 && ten.lost === 4, "PX17-03：10枚あっても破棄は8枚まで。コア4個")
    const no = run(5, ["skip"])
    assert(no.left === 5 && no.lost === 0, "PX17-03：断れば何も起きない")
}
{
    const s = game("PX17-04-fx")
    const lv2 = put(s, "p2", VANILLA, 3)
    const base = put(s, "p1", YELLOW6, 1)
    kourinOk(s, base, "PX17-04")
    assert(effectiveBp(s, "p2", lv2) === 1000, "PX17-04：Lv2 の相手も Lv1 として扱う")
    assert(canBlock(s, "p2", lv2, "p1", base) !== null, "PX17-04：Lv1 として扱う相手はブロックできない")
    const late = put(s, "p2", VANILLA, 3)
    assert(canBlock(s, "p2", late, "p1", base) !== null, "PX17-04：後から出た相手にも効く")
    const mine = put(s, "p1", VANILLA, 3)
    assert(effectiveBp(s, "p1", mine) === 4000, "PX17-04：自分のスピリットには効かない")
}
{
    const run = (nexuses: string[]) => {
        const s = game(`PX17-06-${nexuses.length}`)
        const nx = nexuses.map((id) => put(s, "p1", id, 0))
        const opps = [put(s, "p2", VANILLA), put(s, "p2", GREEN4), put(s, "p2", ULTIMATE), put(s, "p2", "PX17-01")]
        kourinOk(s, put(s, "p1", BLUE6, 1), "PX17-06")
        return { cores: nx.map((x) => x.cores), left: opps.filter((o) => onField(s, "p2", o)), big: onField(s, "p2", opps[3]!) }
    }
    const two = run([NEXUS_A, NEXUS_B])
    assert(two.cores.every((c) => c === 1) && two.left.length === 2, "PX17-06：ネクサス2つに1個ずつ置き、相手2体を破壊")
    assert(two.big, "PX17-06：コスト9は破壊されない")
    assert(run([]).left.length === 4, "PX17-06：ネクサスが無ければ破壊しない")
}

console.log("すべてのチェックに合格しました 🎉（part1947）")
