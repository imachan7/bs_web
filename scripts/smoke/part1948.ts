// smoke パート1948（PROMO17-u02：煌臨編の時期のプロモ SJ17・LM17・PB17。実装した21枚）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { countSymbols } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const VAN = {
    red: "BS10-009",
    purple: "BS02-023",
    green: "BS04-030",
    white: "BS02-046",
    yellow: "BS02-074",
    blue: "BS05-052",
} as const // 各色・コスト6・バニラ
const K = {
    red: "BS41-009",
    purple: "BS42-022",
    green: "BS40-031",
    white: "BS40-038",
    yellow: "BS40-045",
    blue: "SJ17-07",
} as const // 各色の《煌臨》持ち（どれもコスト6の同色スピリットに重ねられる）
const LM = { red: "LM17-01", purple: "LM17-03", green: "LM17-05", white: "LM17-07", yellow: "LM17-09", blue: "LM17-11" } as const
const COLORS = ["red", "purple", "green", "white", "yellow", "blue"] as const
const BIG = "BS31-035" // 緑・BP13000/20000・バニラ
const JIKKAN = "BS37-008" // 赤・コスト5・十冠・機獣・皇獣・バニラ
const SHINNO = "BS38-RVX03" // 神皇
const BURYU = "SD29-009" // 赤・コスト6・武竜
const KOJU = "BS14-002" // 赤・コスト1・皇獣・バニラ
const SENPU = "BS40-029" // 【旋風】持ち
const ACCEL = "BS37-013" // 紫・【アクセル】持ちスピリット
const MAGIC = "BS01-114" // 赤・マジック
const BLUE_CARD = "BS03-141" // 青・マジック
const BURST = "BS14-091" // 【バースト：相手による自分のスピリット破壊後】
const ULT = "BS24-066" // アルティメット・コスト5・BP10000
const ULT_SMALL = "BS24-062" // アルティメット・コスト5・BP9000
const HIGH = "PX17-01" // コスト9
const PEN = "BS10-044" // 森の妖精ペンタン（黄・コスト2・バニラ）
const PEN5 = "BS19-054" // 賢者ペンタン（黄・コスト5・歌鳥）

console.log("=== 前提: カードの機械確認 ===")
{
    for (const c of COLORS) {
        assert(getCard(VAN[c]).colors.includes(c) && getCard(VAN[c]).cost === 6 && getCard(VAN[c]).effects.length === 0, `${VAN[c]} は${c}・コスト6・バニラ`)
        assert(getCard(K[c]).colors.includes(c) && getCard(K[c]).effects.some((e) => e.kind === "kourin"), `${K[c]} は${c}の《煌臨》持ち`)
        assert(getCard(LM[c]).colors.includes(c) && getCard(LM[c]).family.includes("誕晶神"), `${LM[c]} は${c}の誕晶神`)
    }
    const fam: [string, string][] = [[JIKKAN, "十冠"], [SHINNO, "神皇"], [BURYU, "武竜"], [KOJU, "皇獣"], [PEN5, "歌鳥"]]
    for (const [id, f] of fam) assert(getCard(id).family.includes(f), `${id} ${getCard(id).name} は${f}`)
    assert(!getCard(VANILLA).family.includes("皇獣"), "VANILLA は皇獣ではない")
    assert([PEN, PEN5].every((id) => getCard(id).name.includes("ペンタン")), "ペンタン2種")
    assert(getCard(MAGIC).type === "magic" && getCard(BLUE_CARD).colors.includes("blue"), "マジック2種")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT_SMALL).type === "ultimate", "アルティメット2種")
}

type Pick = "skip" | { id: string } | { option: string } | { card: number }

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 14
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, origins?: string[]): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (origins) inst.kourinOrigins = origins
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "ultimate" ? f.ultimates : type === "nexus" ? f.nexuses : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === inst.instanceId)

function ok(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}（${err ?? "ok"}）`)
}

// 選択待ちに picks を順に答え、尽きたら先頭の候補で答える
function answer(s: GameState, ...picks: Pick[]): void {
    for (let n = 0; s.pendingChoice && n < 60; n++) {
        const c = s.pendingChoice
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
}

function attack(s: GameState, inst: CardInstance): void {
    s.phase = "attack"
    ok(s, "p1", { type: "attack", instanceId: inst.instanceId }, "アタックできる")
}

function kourin(s: GameState, base: CardInstance, top: string): string | null {
    s.players.p1.hand.push(top)
    s.players.p1.soulCore = { zone: "reserve" }
    attack(s, base)
    answer(s)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    return handleAction(s, "p1", { type: "kourin", handIndex: s.players.p1.hand.length - 1, targetInstanceId: base.instanceId })
}
function kourinOk(s: GameState, base: CardInstance, top: string): void {
    const err = kourin(s, base, top)
    assert(err === null && base.cardId === top, `${getCard(top).name}を《煌臨》で重ねられる（${err ?? "ok"}）`)
}
// 重ねた後は優先権が相手に移るので、相手のパスを挟んで起動能力を使う
const activate = (s: GameState, inst: CardInstance, effectId: string): string | null => {
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    return handleAction(s, "p1", { type: "activateAbility", instanceId: inst.instanceId, effectId })
}
const soulZone = (s: GameState): string | undefined => s.players.p1.soulCore?.zone
const soulOn = (s: GameState, inst: CardInstance): void => {
    s.players.p1.soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

// ---------------------------------------------------------------------------
console.log("=== 1. SJ17-01 煌獣王ブレイゾーマ ===")
// ---------------------------------------------------------------------------
{
    const s = game("SJ17-01")
    const sp = put(s, "p2", VANILLA)
    const bigSp = put(s, "p2", BIG)
    const ul = put(s, "p2", ULT)
    const base = put(s, "p1", JIKKAN, 3)
    kourinOk(s, base, "SJ17-01")
    assert(!onField(s, "p2", sp) && !onField(s, "p2", ul) && onField(s, "p2", bigSp), "01：BP10000以下のスピリットとアルティメットを1体ずつ破壊")
    s.players.p1.hand = [VANILLA, SHINNO]
    const err = activate(s, base, "SJ17-01-e3")
    assert(err === null, `01：煌臨元を破棄してフラッシュを使える（${err ?? "ok"}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SHINNO) && s.players.p1.hand.length === 1, "01：神皇のスピリットを無償で召喚")
    assert((base.kourinOrigins ?? []).length === 0 && s.players.p1.trashCards.includes(JIKKAN), "01：煌臨元1枚がトラッシュに置かれる")
    s.players.p1.hand = [SHINNO]
    assert(activate(s, base, "SJ17-01-e3") !== null, "01：煌臨元が無ければ使えない")
}
{
    const s = game("SJ17-01-only-spirit")
    const sp = put(s, "p2", VANILLA)
    kourinOk(s, put(s, "p1", JIKKAN, 1), "SJ17-01")
    assert(!onField(s, "p2", sp), "01：アルティメットがいなくてもスピリットは破壊する")
    const s2 = game("SJ17-01-ng")
    assert(kourin(s2, put(s2, "p1", VAN.red), "SJ17-01") !== null, "01：十冠でなければ重ねられない")
}

// ---------------------------------------------------------------------------
console.log("=== 2. SJ17-02 龍魔侯オーバーヴェルム ===")
// ---------------------------------------------------------------------------
{
    const s = game("SJ17-02")
    s.phase = "main"
    s.players.p1.hand = ["SJ17-02"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "02：コスト3以上の自分のアルティメットがいなければ召喚できない")
    put(s, "p1", ULT)
    s.players.p2.deck = [VANILLA, HIGH, VANILLA, HIGH, HIGH, VANILLA, HIGH, HIGH, VANILLA, VANILLA]
    const opp = put(s, "p2", VANILLA, 5)
    ok(s, "p1", { type: "summon", handIndex: 0 }, "02：条件を満たせば召喚できる")
    answer(s)
    assert(s.players.p2.trashCards.length === 8 && s.players.p2.deck.length === 2, "02：相手デッキの上から8枚をトラッシュに置く")
    assert(opp.cores === 2 && s.players.p2.reserve === 14 + 3, "02：コスト7未満の3枚がヒットし、コア3個をリザーブへ")
}
{
    const s = game("SJ17-02-miss")
    s.players.p2.deck = Array.from({ length: 10 }, () => HIGH)
    const opp = put(s, "p2", VANILLA, 3)
    fireSummonTrigger(s, "p1", put(s, "p1", "SJ17-02"))
    answer(s)
    assert(opp.cores === 3 && s.players.p2.trashCards.length === 8, "02：1枚もヒットしなければコアは減らない")
}
{
    const s = game("SJ17-02-atk")
    const opp = put(s, "p2", ULT, 3)
    attack(s, put(s, "p1", "SJ17-02", 3))
    assert(opp.cores === 2, "02：Lv4 アタック時、アルティメットのコアも1個リザーブへ")
    const s1 = game("SJ17-02-lv3")
    const opp1 = put(s1, "p2", VANILLA, 3)
    attack(s1, put(s1, "p1", "SJ17-02", 1))
    assert(opp1.cores === 3, "02：Lv3 のアタックでは起きない")
    const s2 = game("SJ17-02-blk")
    const atk = put(s2, "p2", VANILLA, 3)
    fireTrigger(s2, "p1", put(s2, "p1", "SJ17-02", 3), "onBlock", "blocker", atk.instanceId)
    assert(atk.cores === 2, "02：Lv4 ブロック時も1個")
    const back: EffectAction = { type: "moveCards", from: "trash", dest: "hand", count: 1, pick: { cardType: ["spirit", "ultimate"] } }
    const s3 = game("SJ17-02-trash")
    s3.players.p1.trashCards = ["SJ17-02"]
    resolveAction(s3, "p1", null, back, undefined, ["purple"], "magic")
    assert(s3.players.p1.hand.length === 0, "02：トラッシュにあるこのカードは効果で回収できない")
    s3.players.p1.trashCards = [ULT]
    resolveAction(s3, "p1", null, back, undefined, ["purple"], "magic")
    assert(s3.players.p1.hand.length === 1, "02：ほかのアルティメットなら回収できる")
}

// ---------------------------------------------------------------------------
console.log("=== 3. SJ17-03 戦国龍ソウルドラゴン・煌 ===")
// ---------------------------------------------------------------------------
{
    const run = (baseId: string) => {
        const s = game(`SJ17-03-${baseId}`)
        const ul = put(s, "p2", ULT)
        const ul2 = put(s, "p2", ULT_SMALL)
        const sp = put(s, "p2", VANILLA)
        const base = put(s, "p1", baseId, 1)
        kourinOk(s, base, "SJ17-03")
        const soul = s.players.p1.soulCore
        assert(soul?.zone === "instance" && soul.instanceId === base.instanceId && base.cores === 2, "03：トラッシュの[ソウルコア]がこのスピリットに置かれる")
        assert(onField(s, "p2", sp), "03：スピリットは破壊しない")
        return [ul, ul2].filter((u) => onField(s, "p2", u)).length
    }
    assert(run(BURYU) === 0, "03：武竜に煌臨していたら BP20000以下のアルティメットすべてを破壊")
    assert(run(VAN.red) === 2, "03：武竜でなければ破壊しない")
}
{
    const scene = (seed: string, cores: number, origins?: string[]) => {
        const s = game(`SJ17-03-${seed}`, true)
        const me = put(s, "p1", "SJ17-03", cores, origins)
        const a = put(s, "p2", VANILLA)
        a.isRested = true
        const b = put(s, "p2", VANILLA)
        put(s, "p2", ULT)
        attack(s, me)
        return { s, me, a, b }
    }
    const { s, me, a, b } = scene("two", 3, [VAN.red])
    assert(s.pendingChoice?.optional === true, "03：指定するかを選べる")
    answer(s)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    ok(s, "p1", { type: "pass" }, "自分がパスする")
    answer(s)
    assert(!onField(s, "p2", a) && !onField(s, "p2", b) && onField(s, "p1", me), "03：疲労状態も含む2体と同時にバトルして両方に勝つ")
    assert(scene("no-kourin", 3).s.pendingChoice === null, "03：煌臨中でなければ指定できない")
    assert(scene("lv1", 1, [VAN.red]).s.pendingChoice === null, "03：Lv1 では指定できない")
    const no = scene("decline", 3, [VAN.red])
    answer(no.s, "skip")
    assert(no.s.battle?.directed !== true, "03：断れば普通のアタックになる")
}

// ---------------------------------------------------------------------------
console.log("=== 4. SJ17-04・05 ===")
// ---------------------------------------------------------------------------
{
    const s = game("SJ17-04")
    const base = put(s, "p1", VAN.green, 4)
    kourinOk(s, base, "SJ17-04")
    assert(base.cores === 6 && !base.isRested, "04：ボイドからコア2個を置いて回復する")
    placeBurst(s, "p2", BURST)
    const a = put(s, "p2", VANILLA)
    const kill = () => resolveAction(s, "p1", null, { type: "destroy", count: 1 }, a.instanceId, ["red"], "magic")
    const err = activate(s, base, "SJ17-04-e3")
    assert(err === null && (base.kourinOrigins ?? []).length === 0, `04：煌臨元を破棄してフラッシュを使える（${err ?? "ok"}）`)
    kill()
    assert(!onField(s, "p2", a) && s.players.p2.burst === BURST, "04：このターン相手はバーストを発動できない")
    const s2 = game("SJ17-04-noban")
    placeBurst(s2, "p2", BURST)
    const a2 = put(s2, "p2", VANILLA)
    resolveAction(s2, "p1", null, { type: "destroy", count: 1 }, a2.instanceId, ["red"], "magic")
    answer(s2)
    assert(s2.players.p2.burst !== BURST, "04の対照：使わなければ同じ場面でバーストが発動する")
}
{
    // 04：コア2個を置く先は自分のスピリットから選ぶ
    const s = game("SJ17-04-pick", true)
    const other = put(s, "p1", VANILLA)
    const base = put(s, "p1", VAN.green, 1)
    kourin(s, base, "SJ17-04")
    assert(s.pendingChoice !== null, "04：コアを置く自分のスピリットを選ぶ")
    answer(s, { id: other.instanceId }, { id: other.instanceId })
    assert(other.cores + base.cores === 4 && other.cores >= 2 && !base.isRested, "04：選んだスピリットに置き、このスピリットが回復する")
}
{
    const run = (deck: string[]) => {
        const s = game(`SJ17-05-${deck.join()}`)
        s.players.p1.deck = [...deck, ...s.players.p1.deck]
        const life = s.players.p2.life
        kourinOk(s, put(s, "p1", VAN.red, 1), "SJ17-05")
        return { hit: life - s.players.p2.life, hand: s.players.p1.hand.length }
    }
    const two = run([KOJU, KOJU])
    const one = run([VANILLA, KOJU])
    const none = run([VANILLA, VANILLA])
    assert(two.hit === 2 && one.hit === 1 && none.hit === 0, "05：皇獣のスピリット1枚につき相手のライフ1個")
    assert([two, one, none].every((r) => r.hand === 2), "05：オープンした2枚は手札に加える")
    const s = game("SJ17-05-no", true)
    kourin(s, put(s, "p1", VAN.red, 1), "SJ17-05")
    assert(s.pendingChoice?.optional === true, "05：オープンするかを選べる")
    answer(s, "skip")
    assert(s.players.p1.hand.length === 0, "05：断れば何も起きない")
    const s2 = game("SJ17-05-atk")
    const small = put(s2, "p2", VANILLA)
    const big = put(s2, "p2", BIG)
    attack(s2, put(s2, "p1", "SJ17-05", 3))
    assert(!onField(s2, "p2", small) && onField(s2, "p2", big), "05：Lv2 アタック時、BP12000以下の相手を破壊")
}

// ---------------------------------------------------------------------------
console.log("=== 5. SJ17-06・07 ===")
// ---------------------------------------------------------------------------
{
    const run = (seed: string, hand: string[]) => {
        const s = game(`SJ17-06-${seed}`, true)
        s.players.p1.hand = hand
        const opps = [put(s, "p2", VANILLA), put(s, "p2", KOJU), put(s, "p2", JIKKAN)]
        const c6 = put(s, "p2", VAN.red)
        fireSummonTrigger(s, "p1", put(s, "p1", "SJ17-06"))
        // 手札の先頭2枚（引いた2枚は後ろに入る）を破棄する
        answer(s)
        assert(onField(s, "p2", c6), "06：コスト6の相手は破壊されない")
        assert(s.players.p1.trashCards.length === 2 && s.players.p1.hand.length === 2, "06：2枚ドローして2枚破棄")
        return opps.filter((o) => !onField(s, "p2", o)).length
    }
    assert(run("bb", [BLUE_CARD, VAN.blue]) === 2, "06：青2枚を破棄したら2体破壊")
    assert(run("br", [BLUE_CARD, MAGIC]) === 1, "06：青1枚（先）なら1体")
    assert(run("rb", [MAGIC, BLUE_CARD]) === 1, "06：青1枚（後）でも1体")
    assert(run("rr", [MAGIC, MAGIC]) === 0, "06：青が無ければ破壊しない")
}
{
    const s = game("SJ17-07", true)
    s.players.p2.hand = [VANILLA, MAGIC, ACCEL]
    kourin(s, put(s, "p1", VAN.red, 1), "SJ17-07")
    const c = s.pendingChoice
    assert(c?.kind === "card" && c.pid === "p1" && c.cardZone === "reveal" && c.cardIndices?.join() === "1,2", "07：相手の手札のマジックと【アクセル】持ちだけを自分が選べる")
    answer(s, { card: 2 })
    assert(s.players.p2.trashCards.includes(ACCEL) && s.players.p2.hand.length === 2, "07：選んだ1枚を破棄")
    const s2 = game("SJ17-07-none", true)
    s2.players.p2.hand = [VANILLA]
    kourin(s2, put(s2, "p1", VAN.red, 1), "SJ17-07")
    answer(s2)
    assert(s2.players.p2.hand.length === 1, "07：対象のカードが無ければ破棄しない")
}
{
    const scene = (seed: string, origins?: string[], victim: string = VAN.red) => {
        const s = game(`SJ17-07-${seed}`)
        const me = put(s, "p1", "SJ17-07", 4, origins)
        const o1 = put(s, "p2", victim)
        const o2 = put(s, "p2", victim)
        attack(s, me)
        return { s, me, left: () => [o1, o2].filter((o) => onField(s, "p2", o)).length }
    }
    const a = scene("atk", [VAN.blue])
    assert(a.left() === 1 && !a.me.isRested, "07：煌臨中のアタック時、コスト7以下を破壊して回復")
    a.me.isRested = true
    fireTrigger(a.s, "p1", a.me, "onAttack", "attacker")
    assert(a.left() === 1 && a.me.isRested, "07：ターンに1回だけ")
    const b = scene("plain")
    assert(b.left() === 2 && b.me.isRested, "07：煌臨中でなければ起きない")
    const c = scene("cost9", [VAN.blue], HIGH)
    assert(c.left() === 2 && c.me.isRested, "07：コスト7以下がいなければ回復もしない")
}

// ---------------------------------------------------------------------------
console.log("=== 6. SJ17-08・09・11 ===")
// ---------------------------------------------------------------------------
{
    const s = game("SJ17-08", true)
    const o = put(s, "p2", ULT)
    const senpu = put(s, "p1", SENPU)
    senpu.isRested = true
    const plain = put(s, "p1", VANILLA)
    plain.isRested = true
    const base = put(s, "p1", VAN.green, 3)
    kourin(s, base, "SJ17-08")
    answer(s)
    assert(o.heavyRested === true, "08：煌臨時にアルティメットも重疲労させられる")
    const err = activate(s, base, "SJ17-08-e4")
    assert(err === null, `08：煌臨元を破棄してフラッシュを使える（${err ?? "ok"}）`)
    const c = s.pendingChoice
    assert(c?.kind === "target" && c.candidates.includes(senpu.instanceId) && c.candidates.includes(base.instanceId) && !c.candidates.includes(plain.instanceId), "08：【旋風】を持つ自分のスピリットだけが候補（自身も含む）")
    answer(s, { id: senpu.instanceId })
    assert(!senpu.isRested && base.isRested && plain.isRested && (base.kourinOrigins ?? []).length === 0, "08：選んだ1体が回復する")
    assert(activate(s, base, "SJ17-08-e4") !== null, "08：煌臨元が無ければ使えない")
    const s2 = game("SJ17-08-atk")
    const o2 = put(s2, "p2", VANILLA)
    attack(s2, put(s2, "p1", "SJ17-08", 1))
    assert(o2.heavyRested === true, "08：アタック時も重疲労")
}
{
    const s = game("SJ17-09")
    const o = put(s, "p2", VANILLA)
    const me = put(s, "p1", "SJ17-09", 1)
    fireSummonTrigger(s, "p1", me)
    assert(me.cores === 2 && onField(s, "p2", o), "09：召喚時はコア1個だけ（手札に戻さない）")
    const s2 = game("SJ17-09-k")
    const o2 = put(s2, "p2", VANILLA)
    const base = put(s2, "p1", JIKKAN, 1)
    kourinOk(s2, base, "SJ17-09")
    assert(base.cores === 2 && !onField(s2, "p2", o2) && s2.players.p2.hand.length === 1, "09：煌臨時はさらに相手1体を手札に戻す")
    const s3 = game("SJ17-09-ng")
    assert(kourin(s3, put(s3, "p1", VANILLA), "SJ17-09") !== null, "09：コスト1には重ねられない")
}
{
    const hit = (cores: number, color: "purple" | "yellow" | "blue" | "red") => {
        const s = game(`SJ17-09-armor-${cores}-${color}`)
        const me = put(s, "p1", "SJ17-09", cores)
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, me.instanceId, [color], "magic")
        return !onField(s, "p1", me)
    }
    assert(!hit(2, "purple") && !hit(2, "yellow") && !hit(2, "blue"), "09：Lv2【重装甲】紫/黄/青の効果を受けない")
    assert(hit(2, "red") && hit(1, "purple"), "09：赤の効果と Lv1 のときは受ける")
}
{
    const s = game("SJ17-11", true)
    const atk = put(s, "p1", VAN.red, 1)
    const o = put(s, "p2", BIG)
    const big = put(s, "p2", BIG, 3)
    s.players.p1.hand = ["SJ17-11"]
    s.players.p1.soulCore = { zone: "reserve" }
    attack(s, atk)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    ok(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "SJ17-11-e2" }, "11：【アクセル】を使える")
    answer(s)
    assert(!onField(s, "p2", o) && onField(s, "p2", big) && s.players.p2.deck.at(-1) === BIG, "11：BP15000以下の相手1体をデッキの下に戻す")
    assert(s.players.p1.tegamoto.includes("SJ17-11"), "11：使った後は手元に置かれる")
    s.players.p1.soulCore = { zone: "reserve" }
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    ok(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: atk.instanceId, fromTegamoto: true }, "11：手元から《煌臨》できる")
    answer(s)
    assert(atk.cardId === "SJ17-11" && s.players.p1.tegamoto.length === 0, "11：手元のカードが重なる")
    assert(declareBlock(s, "p2", big.instanceId) !== null, "11：煌臨時、このターンはブロックされない")
    const s2 = game("SJ17-11-plain")
    const b2 = put(s2, "p2", BIG)
    attack(s2, put(s2, "p1", "SJ17-11", 1))
    assert(declareBlock(s2, "p2", b2.instanceId) === null, "11：煌臨していなければブロックされる")
}

// ---------------------------------------------------------------------------
console.log("=== 7. LM17（奇数の6枚） ===")
// ---------------------------------------------------------------------------
for (const [i, c] of COLORS.entries()) {
    const id = LM[c]
    const other = COLORS[(i + 1) % 6]!
    {
        const s = game(`${id}-open`, true)
        s.players.p1.deck = [K[other], VAN[c], K[c], VANILLA, KOJU]
        fireSummonTrigger(s, "p1", put(s, "p1", id))
        assert(s.pendingChoice?.optional === true, `${id}：オープンするかを選べる`)
        answer(s)
        assert(s.players.p1.hand.join() === K[c], `${id}：《煌臨》を持つ同じ色のスピリットだけを手札に加える`)
        assert(s.players.p1.deck.length === 4 && s.players.p1.deck[0] === KOJU, `${id}：残りはデッキの下`)
        const s2 = game(`${id}-skip`, true)
        fireSummonTrigger(s2, "p1", put(s2, "p1", id))
        answer(s2, "skip")
        assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck.length === 40, `${id}：断れば何も起きない`)
    }
    {
        const s = game(`${id}-main`, true)
        s.phase = "main"
        const me = put(s, "p1", id)
        const me2 = put(s, "p1", id)
        const base = put(s, "p1", VAN[c])
        const wrong = put(s, "p1", VAN[other])
        s.players.p1.hand = [K[c], K[other]]
        s.players.p1.soulCore = { zone: "reserve" }
        const use = (x: CardInstance) => handleAction(s, "p1", { type: "activateAbility", instanceId: x.instanceId, effectId: `${id}-e2` })
        const err = use(me)
        assert(err === null, `${id}：メインステップで使える（${err ?? "ok"}）`)
        while (s.pendingChoice?.kind === "card" || s.pendingChoice?.kind === "target") {
            const ch = s.pendingChoice
            if (ch.kind === "card") assert(ch.cardIndices?.join() === "0", `${id}：選べるのは同じ色のカードだけ`)
            else assert(!ch.candidates.includes(wrong.instanceId), `${id}：重ねる先は同じ色の自分のスピリットだけ`)
            answerOne(s, base)
        }
        answer(s)
        assert(base.cardId === K[c], `${id}：アタックステップ用の《煌臨》でもメインステップに重ねられる`)
        assert(soulZone(s) === "trash", `${id}：[ソウルコア]はトラッシュに置く`)
        s.players.p1.hand = [K[c]]
        s.players.p1.soulCore = { zone: "reserve" }
        put(s, "p1", VAN[c])
        assert(use(me2) !== null, `${id}：同名の2体目では同じターンに使えない`)
    }
    {
        const s = game(`${id}-ng`)
        s.phase = "main"
        const me = put(s, "p1", id)
        put(s, "p1", VAN[c])
        s.players.p1.hand = [K[c]]
        s.players.p1.soulCore = { zone: "trash" }
        s.players.p1.trashCores = 1
        handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: `${id}-e2` })
        assert(s.players.p1.hand.length === 1, `${id}：[ソウルコア]がトラッシュにあると重ねられない`)
        s.phase = "attack"
        s.players.p1.soulCore = { zone: "reserve" }
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: `${id}-e2` }) !== null, `${id}：アタックステップでは使えない`)
    }
}
{
    // 煌臨条件は無視できない（Q18968）
    const s = game("LM17-cond")
    s.phase = "main"
    const me = put(s, "p1", LM.red)
    s.players.p1.hand = ["SJ17-05"] // 赤＆コスト5以上
    s.players.p1.soulCore = { zone: "reserve" }
    handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "LM17-01-e2" })
    assert(me.cardId === LM.red && s.players.p1.hand.length === 1, "LM17-01：条件に合う重ね先がいなければ重ねられない")
}
function answerOne(s: GameState, base: CardInstance): void {
    const ch = s.pendingChoice!
    const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
    if (ch.kind === "card") a.cardIndex = 0
    else a.instanceId = ch.candidates.includes(base.instanceId) ? base.instanceId : ch.candidates[0]!
    ok(s, ch.pid, a, "選択に答えられる")
}

// ---------------------------------------------------------------------------
console.log("=== 8. PB17-X01・X02 ===")
// ---------------------------------------------------------------------------
{
    // 【封印】と【封印時】：先に封印すれば、同じアタックで【封印時】も発揮する
    const s = game("PB17-X01", true)
    s.players.p1.deck = [PEN, ...s.players.p1.deck]
    const me = put(s, "p1", "PB17-X01", 2)
    soulOn(s, me)
    const life = s.players.p1.life
    attack(s, me)
    assert(s.pendingChoice !== null, "X01：[ソウルコア]をライフに置くかを選べる")
    answer(s)
    assert(s.players.p1.soulCore?.zone === "life" && s.players.p1.life === life + 1 && me.cores === 1, "X01：【封印】で[ソウルコア]をライフへ")
    const no = game("PB17-X01-no", true)
    const m2 = put(no, "p1", "PB17-X01", 2)
    soulOn(no, m2)
    attack(no, m2)
    answer(no, { option: "【封印】しない" })
    assert(no.players.p1.life === life && no.players.p1.soulCore?.zone === "instance", "X01：断れば置かない")
    assert(no.players.p1.hand.length === 0, "X01：封印していなければ【封印時】は発揮しない")
}
{
    const run = (top: string, sealed: boolean) => {
        const s = game(`PB17-X01-${top}-${sealed}`)
        s.players.p1.deck = [top, ...s.players.p1.deck]
        const me = put(s, "p1", "PB17-X01", 1)
        s.players.p1.soulCore = { zone: sealed ? "life" : "reserve" }
        attack(s, me)
        return { hand: s.players.p1.hand.length, refreshed: !me.isRested }
    }
    const hit = run(PEN, true)
    const miss = run(VANILLA, true)
    const off = run(PEN, false)
    assert(hit.hand === 1 && hit.refreshed, "X01：【封印時】「ペンタン」なら回復し、カードは手札へ")
    assert(miss.hand === 1 && !miss.refreshed, "X01：違えば手札に加えるだけ")
    assert(off.hand === 0 && !off.refreshed, "X01：封印していなければオープンしない")
}
{
    const s = game("PB17-X01-bp")
    const me = put(s, "p1", "PB17-X01", 3)
    put(s, "p1", PEN)
    put(s, "p1", VANILLA)
    put(s, "p2", PEN)
    assert(effectiveBp(s, "p1", me) === 15000, "X01：アタックしていない間は BP+ なし")
    attack(s, me)
    assert(effectiveBp(s, "p1", me) === 15000 + 2 * 5000, "X01：Lv2 アタック中、自身を含む自分の「ペンタン」2体で+10000")
    const s1 = game("PB17-X01-lv1")
    const m1 = put(s1, "p1", "PB17-X01", 1)
    attack(s1, m1)
    assert(effectiveBp(s1, "p1", m1) === 10000, "X01：Lv1 では BP+ なし")
}
{
    const hit = (type: "spirit" | "magic" | "nexus") => {
        const s = game(`PB17-X02-${type}`)
        const me = put(s, "p1", "PB17-X02")
        const src = type === "spirit" ? put(s, "p2", VANILLA) : null
        resolveAction(s, "p2", src, { type: "destroy", count: 1 }, me.instanceId, ["red"], type)
        return !onField(s, "p1", me)
    }
    assert(!hit("spirit") && !hit("magic") && hit("nexus"), "X02：相手のスピリット/マジックの効果を受けず、ネクサスの効果は受ける")
    const s = game("PB17-X02-six")
    put(s, "p1", "PB17-X02")
    for (let i = 0; i < 4; i++) put(s, "p1", PEN)
    assert(countSymbols(s.players.p1, ["yellow"]) === 5, "X02：「ペンタン」が自身を含めて5体なら増えない")
    put(s, "p1", PEN)
    assert(countSymbols(s.players.p1, ["yellow"]) === 5 + 6, "X02：6体になるとこのスピリットのシンボルが黄6つになる")
}
{
    const run = (cores: number, attacker: string) => {
        const s = game(`PB17-X02-atk-${cores}-${attacker}`)
        put(s, "p1", "PB17-X02", cores)
        const a = put(s, "p1", attacker)
        const small = put(s, "p2", VANILLA)
        attack(s, a)
        return !onField(s, "p2", small)
    }
    assert(run(2, PEN), "X02：「ペンタン」のアタックで BP-6000、BP0 になった相手を破壊")
    assert(!run(2, VANILLA) && !run(1, PEN), "X02：「ペンタン」以外のアタックや Lv1 では起きない")
    const s = game("PB17-X02-big")
    put(s, "p1", "PB17-X02", 2)
    const a = put(s, "p1", PEN)
    const big = put(s, "p2", BIG)
    attack(s, a)
    assert(effectiveBp(s, "p2", big) === 7000, "X02：BP0 にならなければ減るだけ")
}

// ---------------------------------------------------------------------------
console.log("=== 9. PB17-X03・X04・X05 ===")
// ---------------------------------------------------------------------------
{
    const s = game("PB17-X03", true)
    const small = put(s, "p2", VANILLA)
    const big = put(s, "p2", BIG)
    const base = put(s, "p1", PEN5, 3)
    kourin(s, base, "PB17-X03")
    assert(s.pendingChoice !== null && !s.pendingChoice.candidates.includes(big.instanceId), "X03：BP10000以下だけが候補")
    answer(s)
    assert(base.cardId === "PB17-X03" && !onField(s, "p2", small) && s.players.p2.hand.includes(VANILLA) && !base.isRested, "X03：煌臨時、手札に戻して回復")
    s.players.p1.hand = [VANILLA, PEN]
    const err = activate(s, base, "PB17-X03-e4")
    assert(err === null, `X03：トラッシュの[ソウルコア]を置いてフラッシュを使える（${err ?? "ok"}）`)
    answer(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PEN) && s.players.p1.hand.join() === VANILLA, "X03：「ペンタン」を無償で召喚")
    const soul = s.players.p1.soulCore
    assert(soul?.zone === "instance" && soul.instanceId === base.instanceId, "X03：[ソウルコア]はこのスピリットの上")
    s.players.p1.hand = [PEN]
    assert(activate(s, base, "PB17-X03-e4") !== null, "X03：[ソウルコア]がトラッシュに無ければ使えない")
}
{
    const s = game("PB17-X03-decline", true)
    const small = put(s, "p2", VANILLA)
    const me = put(s, "p1", "PB17-X03", 1)
    attack(s, me)
    assert(s.pendingChoice?.optional === true, "X03：アタック時も戻すかを選べる")
    answer(s, "skip")
    assert(onField(s, "p2", small) && me.isRested, "X03：戻さなければ回復しない")
    const s2 = game("PB17-X03-none")
    put(s2, "p2", BIG)
    const m2 = put(s2, "p1", "PB17-X03", 3)
    s2.players.p1.hand = [PEN]
    s2.players.p1.soulCore = { zone: "trash" }
    s2.players.p1.trashCores = 1
    attack(s2, m2)
    assert(m2.isRested, "X03：BP10000以下がいなければ回復しない")
    assert(activate(s2, m2, "PB17-X03-e4") !== null, "X03：煌臨中でなければフラッシュは使えない")
    const s3 = game("PB17-X03-ng")
    assert(kourin(s3, put(s3, "p1", VAN.yellow), "PB17-X03") !== null, "X03：歌鳥でなければ重ねられない")
}
{
    const scene = (seed: string, right: string, blockerCores: number) => {
        const s = game(`PB17-X04-${seed}`)
        const l = put(s, "p1", PEN5)
        const r = put(s, "p1", right)
        const brave = createInstance("PB17-X04", s.turn, 0)
        attachBrave(s, "p1", l, brave, { slot: "left" })
        attachBrave(s, "p1", r, brave, { slot: "right" })
        refreshLevelAsOverrides(s)
        const small = put(s, "p2", VANILLA)
        attack(s, l)
        assert(!onField(s, "p2", small), "X04：合体アタック時 BP-5000、BP0 になった相手を破壊")
        const blocker = put(s, "p2", BIG, blockerCores)
        return declareBlock(s, "p2", blocker.instanceId)
    }
    assert(scene("both-lv2", PEN5, 3) !== null, "X04：左右とも「ペンタン」なら Lv2 の相手にブロックされない")
    assert(scene("both-lv1", PEN5, 1) === null, "X04：Lv1 の相手にはブロックされる")
    assert(scene("one-lv2", VAN.yellow, 3) === null, "X04：片方が「ペンタン」でなければ Lv2 にもブロックされる")
}
{
    const s = game("PB17-X05-souten", true)
    const brave = put(s, "p1", "PB17-X05", 1)
    kourin(s, brave, "SJ17-07")
    assert(brave.cardId === "SJ17-07", "X05：スピリット状態のこのブレイヴに《煌臨》できる")
    answer(s)
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === "PB17-X05"), "X05：【装填】で合体する")
}
{
    const scene = (seed: string, pen: boolean) => {
        const s = game(`PB17-X05-${seed}`, true)
        const host = put(s, "p1", VAN.red)
        const brave = createInstance("PB17-X05", s.turn, 0)
        attachBrave(s, "p1", host, brave)
        refreshLevelAsOverrides(s)
        const helper = put(s, "p1", pen ? PEN : VANILLA)
        const o = put(s, "p2", BIG)
        attack(s, host)
        ok(s, "p2", { type: "pass" }, "相手がパスする")
        const err = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "PB17-X05-e3" })
        const err2 = err === null ? null : handleAction(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "PB17-X05-e3" })
        answer(s)
        return { used: err === null || err2 === null, helper, gone: !onField(s, "p2", o) }
    }
    const yes = scene("yes", true)
    assert(yes.used && yes.helper.isRested && yes.gone, "X05：「ペンタン」を疲労させて相手1体を手札に戻す")
    const no = scene("no", false)
    assert(!no.used && !no.helper.isRested && !no.gone, "X05：「ペンタン」がいなければ使えない")
}

console.log("すべてのチェックに合格しました 🎉（part1948）")
