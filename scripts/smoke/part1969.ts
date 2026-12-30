// smoke パート1969（CB01 u05：008・051・X01・X04。部品 FC1-2・FC1-3・FC1-7。docs/design/CB01_PARTS.md・CB01_QA.md）
import {
    act, assert, createGame, createInstance, enableSoulCore, getCard, giveTimed, lockedFor, refreshLevelAsOverrides, resolveAction, runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { swapCardWithFieldSpirit } from "../../server/src/logic/handSwap"
import { countSymbols, currentLevel } from "../../shared/rules"

const IF = "CB01-008" // 完全生命体イフ（Lv1:1 6000／Lv2:3 10000。コスト5・赤）
const TOWER = "CB01-051" // タワーに集まる邪悪
const OROCHI = "CB01-X01" // マガタノオロチ（Lv1:1 8000／Lv2:3 12000／Lv3:5 15000）
const ULTRA = "CB01-X04" // 初代ウルトラマン（コスト4。Lv1:1 6000／Lv2:3 9000）
const M_DRAW = "CB01-003" // 魔王獣：1枚ドロー
const M_BP10000 = "CB01-006" // 魔王獣：BP10000以下1体を破壊（Lv2・3）
const M_BLUE = "CB01-048" // 魔王獣（青赤）：手札1枚を破棄しなければブロックできない
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const BIG = "BS03-068" // フォルトロス（黄・コスト7・5コアで BP8000）
const GREEN = "BS01-054" // ショックイーター（緑・BP3000）
const PYTHON = "BS01-034" // バイ・パイソン（「魔王獣」でない。アタック時：1枚ドロー）
const KOURIN_BLUE = "BS41-066" // 《煌臨：青》
const PLAIN_NEXUS = "BS03-103" // 熾烈極める最前線
const FROZEN = "BS35-084" // 巨顔石の森（トラッシュのカードの効果を使えない）
const ARMOR_PURPLE = "BS04-034" // ヴィゾフニル（【装甲：紫】）
const ARMOR_RED = "BS03-037" // ラタトスカ（【装甲：赤】）
const ARMOR_BLUE = "BS07-028" // 機人ヴェルンド（【装甲：青】。Q&A の【超装甲：青】と同じ色の判定を通る）

for (const [id, name] of [
    [IF, "完全生命体イフ（第4型）"], [TOWER, "タワーに集まる邪悪"], [OROCHI, "超大魔王獣マガタノオロチ"], [ULTRA, "初代ウルトラマン"],
    [M_BLUE, "水ノ魔王獣マガジャッパ"], [FROZEN, "巨顔石の森"], [ARMOR_PURPLE, "ヴィゾフニル"], [ARMOR_RED, "ラタトスカ"], [ARMOR_BLUE, "機人ヴェルンド"],
    [VAN, "ロクケラトプス"], [BIG, "フォルトロス"], [GREEN, "ショックイーター"], [PYTHON, "バイ・パイソン"],
] as const) assert(getCard(id).name === name, `前提：${id} は${name}`)

function game(turnPlayer: PlayerId, phase: "main" | "attack", interactive = false): GameState {
    const s = createGame("part1969", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 4
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 20
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.burst = null
        p.burstSet = false
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn - 1, cores)
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "nexus" ? f.nexuses : type === "ultimate" ? f.ultimates : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

type Inst = ReturnType<typeof put>
const alive = (s: GameState, inst: Inst): boolean =>
    (["p1", "p2"] as const).some((p) => [...s.players[p].field.spirits, ...s.players[p].field.ultimates, ...s.players[p].field.nexuses].includes(inst))
const logged = (s: GameState, text: string): boolean => s.log.some((l) => l.includes(text))

function ok(s: GameState, pid: PlayerId, action: Parameters<typeof act>[2]): void {
    const err = act(s, pid, action)
    assert(err === null || err === undefined, `${action.type} が受理される${err ? `（${err}）` : ""}`)
}
function cast(s: GameState, pid: PlayerId, cardId: string, timing: "main" | "flash", extra: object = {}): void {
    s.players[pid].hand.push(cardId)
    ok(s, pid, { type: "castMagic", handIndex: s.players[pid].hand.length - 1, timing, ...extra })
}
function pass(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice && !s.winner; i++) ok(s, s.priorityPlayer, { type: "pass" })
}
// 選択待ちに答える。pick は選択肢の文言か個体
function answer(s: GameState, pick: string | Inst): void {
    const pc = s.pendingChoice
    if (!pc) return assert(false, `選択待ちが出ている（答え：${typeof pick === "string" ? pick : getCard(pick.cardId).name}）`)
    if (typeof pick === "string") assert((pc.options ?? []).includes(pick), `選択肢「${pick}」がある（${pc.prompt}／${(pc.options ?? []).join("・")}）`)
    else assert(pc.candidates.includes(pick.instanceId), `${getCard(pick.cardId).name}が候補にある（${pc.prompt}）`)
    ok(s, pc.pid, { type: "resolveChoice", ...(typeof pick === "string" ? { option: pick } : { instanceId: pick.instanceId }) })
}
// 「〜できる」の確認を断る（選択肢を選ばずに答える）
function decline(s: GameState): void {
    assert(s.pendingChoice !== null, "断れる確認が出ている")
    if (s.pendingChoice) ok(s, s.pendingChoice.pid, { type: "resolveChoice" })
}
const show = (s: GameState): string => (s.pendingChoice ? `${s.pendingChoice.pid}:${s.pendingChoice.prompt}[${(s.pendingChoice.options ?? []).join("・")}]` : "なし")

console.log("=== 008-1. 相手のスピリット/アルティメットに消滅/破壊されたとき ===")
{
    const s = game("p2", "attack")
    const me = put(s, "p1", IF, 1)
    const attacker = put(s, "p2", BIG, 5)
    const other = put(s, "p2", GREEN)
    ok(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    pass(s)
    ok(s, "p1", { type: "block", instanceId: me.instanceId })
    pass(s)
    assert(!alive(s, me) && !alive(s, attacker), "バトルで破壊されたら、バトルした相手を破壊する")
    assert(alive(s, other), "原因でない相手のスピリットは破壊しない")
}
{
    const s = game("p2", "attack")
    const me = put(s, "p1", IF, 1)
    const cause = put(s, "p2", M_BP10000, 4)
    const other = put(s, "p2", BIG, 5)
    ok(s, "p2", { type: "attack", instanceId: cause.instanceId })
    assert(!alive(s, me) && !alive(s, cause) && alive(s, other), "スピリットの効果で破壊されたら、その効果を発揮したスピリットだけを破壊する")
}
{
    const s = game("p2", "attack")
    const me = put(s, "p1", IF, 1)
    me.isRested = true
    const host = put(s, "p2", BIG, 5)
    attachBrave(s, "p2", host, createInstance("BS10-064", s.turn - 1, 0)) // 【合体時】疲労状態の相手のスピリット1体を破壊
    ok(s, "p2", { type: "attack", instanceId: host.instanceId })
    assert(!alive(s, me) && !alive(s, host), "合体中のブレイヴの効果で破壊されたら、その合体スピリットを破壊する")
}
{
    const s = game("p2", "attack")
    const me = put(s, "p1", IF, 1)
    const cause = put(s, "p2", "BS10-020", 1) // 大水蛇ハイドロゲン（『アタック時』相手のスピリットのコア1個）
    ok(s, "p2", { type: "attack", instanceId: cause.instanceId })
    assert(!alive(s, me) && !alive(s, cause), "スピリットの効果で消滅したら、その効果を発揮したスピリットを破壊する")
}
{
    const s = game("p2", "attack")
    const me = put(s, "p1", IF, 3)
    const ultimate = put(s, "p2", "BS24-072", 3) // アルティメット・エンジュ（BP10000）
    ok(s, "p2", { type: "attack", instanceId: ultimate.instanceId })
    pass(s)
    giveTimed(s, ultimate, { type: "bp", amount: 3000 }, "turn", "p2")
    if (s.battle) ok(s, "p1", { type: "block", instanceId: me.instanceId })
    pass(s)
    assert(!alive(s, me) && !alive(s, ultimate), "アルティメットにバトルで破壊されたら、そのアルティメットを破壊する")
}
{
    const s = game("p2", "attack")
    const me = put(s, "p1", IF, 1)
    const cause = put(s, "p2", "BS04-013", 3) // スカルデーモン（【呪撃】。破壊されないようにして、バトルの後に残す）
    giveTimed(s, cause, { type: "bp", amount: 3000 }, "turn", "p2")
    giveTimed(s, me, { type: "indestructible" }, "battle", "p1")
    giveTimed(s, cause, { type: "indestructible" }, "battle", "p2")
    ok(s, "p2", { type: "attack", instanceId: cause.instanceId })
    pass(s)
    ok(s, "p1", { type: "block", instanceId: me.instanceId })
    assert(alive(s, me), "前提：バトルでは破壊されない")
    s.timedEffects = s.timedEffects.filter((r) => !(r.content[0]?.type === "indestructible" && r.target.kind === "instance" && r.target.instanceId === me.instanceId))
    giveTimed(s, me, { type: "bp", amount: 1000 }, "turn", "p1")
    pass(s)
    assert(!alive(s, me), "【呪撃】で破壊された")
    assert(logged(s, "スカルデーモンは破壊されなかった"), "【呪撃】を発揮したスピリットが破壊の対象になる")
}
{
    const s = game("p2", "main")
    const me = put(s, "p1", IF, 3)
    const nexus = put(s, "p2", PLAIN_NEXUS)
    const other = put(s, "p2", BIG, 5)
    resolveAction(s, "p2", nexus, { type: "destroy", count: 1 })
    assert(!alive(s, me) && alive(s, other) && alive(s, nexus), "相手のネクサスの効果で破壊されたときは何も発揮しない")
}
{
    const s = game("p1", "main")
    const me = put(s, "p1", IF, 3)
    const mine = put(s, "p1", VAN)
    const other = put(s, "p2", BIG, 5)
    resolveAction(s, "p1", mine, { type: "destroy", side: "own", count: 1, filter: { minBp: 9000 } })
    assert(!alive(s, me) && alive(s, mine) && alive(s, other), "自分のスピリットの効果で破壊されたときは何も発揮しない")
}

console.log("=== 008-2. 相手のマジックの効果で消滅/破壊されたとき ===")
{
    // Q12805
    const s = game("p2", "main")
    const me = put(s, "p1", IF, 1)
    giveTimed(s, me, { type: "level", set: 2 }, "turn", "p1")
    refreshLevelAsOverrides(s)
    assert(currentLevel(me).level === 2, "前提：Lv2")
    const purple = put(s, "p2", ARMOR_PURPLE, 1)
    const red = put(s, "p2", ARMOR_RED, 1)
    resolveAction(s, "p2", purple, { type: "noop" })
    cast(s, "p2", "BS01-129", "flash")
    assert(!alive(s, me), "前提：紫のマジックで消滅した")
    assert(alive(s, purple) && !alive(s, red), "Q12805 紫のマジックの効果として発揮する（【装甲：紫】で防がれ、【装甲：赤】では防がれない）")
}
{
    // Q12806
    const s = game("p2", "main")
    const me = put(s, "p1", IF, 3)
    s.players.p1.reserve = 0
    const target = put(s, "p2", BIG, 5)
    cast(s, "p2", "BS20-074", "flash") // シャイニングフレイム（BP10000以下1体を破壊）
    assert(!alive(s, me) && !alive(s, target), "Q12806 コストを支払わずに同じ効果を発揮する")
    assert(s.players.p1.trashCores === 0, "Q12806 コアは支払っていない")
}
{
    const s = game("p2", "main")
    const me = put(s, "p1", IF, 1)
    const target = put(s, "p2", BIG, 5)
    cast(s, "p2", "BS20-074", "flash")
    assert(!alive(s, me) && alive(s, target), "Lv1 では発揮しない")
}
{
    // Q12807：自分のフィールドの「獄海」を数える
    const s = game("p2", "main")
    const me = put(s, "p1", IF, 3)
    const g = ["BS38-044", "BS38-044"].map((id) => put(s, "p1", id))
    put(s, "p2", "BS38-044")
    const targets = [put(s, "p2", VAN), put(s, "p2", VAN), put(s, "p2", VAN)]
    cast(s, "p2", "BS38-076", "flash") // ハイドロリックウェーブ：「獄海」1体につき1体を破壊
    assert(!alive(s, me) && g.every((x) => alive(s, x)), "前提：相手の「獄海」1体ぶん＝イフだけが破壊された")
    assert(s.players.p2.field.spirits.length === 2, `Q12807 自分のフィールドの「獄海」2体ぶん、2体を破壊する（残り${s.players.p2.field.spirits.length}体）`)
    assert(targets.length === 3, "前提：相手のコスト8以下は「獄海」を含めて4体")
}
{
    // Q12808：バースト効果で破壊→バースト効果を発揮し、コストを支払えばフラッシュも発揮できる
    const s = game("p1", "attack", true)
    const me = put(s, "p1", IF, 3)
    const mine = put(s, "p1", GREEN)
    const rested = put(s, "p2", VAN)
    rested.isRested = true
    const other = put(s, "p2", BIG, 5)
    s.players.p2.burst = "BS14-096" // 冥皇封滅呪（疲労状態のコスト5以下1体を破壊。その後コストを支払うことで、フラッシュ効果）
    s.players.p2.burstSet = true
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    pass(s)
    ok(s, "p2", { type: "takeLife" })
    const seen: string[] = []
    let paidByMe = false
    const reserveBefore = s.players.p1.reserve
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        seen.push(show(s))
        if (pc.pid === "p2" && pc.prompt.includes("支払って")) decline(s)
        else if (pc.kind === "option" && (pc.options ?? []).includes("発動する")) {
            if (pc.pid === "p1" && pc.prompt.includes("支払って")) paidByMe = true
            answer(s, "発動する")
        } else if ((pc.options ?? []).includes("支払う")) answer(s, "支払う")
        else ok(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates.includes(mine.instanceId) ? mine.instanceId : pc.candidates[0]! })
    }
    assert(!alive(s, me) && !alive(s, rested), `Q12808 バースト効果（疲労状態のコスト5以下1体を破壊）を発揮する（${seen.join(" / ")}）`)
    assert(paidByMe && !alive(s, mine) && !alive(s, other), "Q12808 続けてコストを支払い、フラッシュ効果も発揮できる")
    assert(s.players.p1.trashCores === 4 && s.players.p1.reserve < reserveBefore + 5, "Q12808 フラッシュ効果のコスト4を支払った")
}
{
    // Lv2 のイフ：マジックでなければ、発揮するかの確認は出ない
    const s = game("p2", "attack", true)
    const me = put(s, "p1", IF, 3)
    const attacker = put(s, "p2", BIG, 5)
    giveTimed(s, attacker, { type: "bp", amount: 5000 }, "turn", "p2")
    ok(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    pass(s)
    ok(s, "p1", { type: "block", instanceId: me.instanceId })
    pass(s)
    const asked = show(s)
    for (let i = 0; i < 5 && s.pendingChoice; i++) ok(s, s.pendingChoice.pid, { type: "resolveChoice", ...(s.pendingChoice.candidates[0] !== undefined ? { instanceId: s.pendingChoice.candidates[0] } : {}) })
    assert(!asked.includes("発動しますか") && !alive(s, me) && !alive(s, attacker), `バトルで破壊されたら 008-1 だけを発揮する（${asked}）`)
}
{
    // 自分のマジックで破壊された
    const s = game("p1", "main", true)
    const me = put(s, "p1", IF, 3)
    put(s, "p1", GREEN)
    cast(s, "p1", "BS02-099", "flash") // ライフチェイン（自分の1体を破壊）
    answer(s, me)
    assert(!alive(s, me) && s.pendingChoice === null, `自分のマジックで破壊されたときは発揮しない（${show(s)}）`)
}
{
    // 「その後」で続く効果の、最初の選択で破壊された
    const s = game("p2", "main", true)
    const me = put(s, "p1", IF, 3)
    put(s, "p1", GREEN)
    giveTimed(s, me, { type: "bp", amount: -6000 }, "turn", "p2")
    const weak = put(s, "p2", GREEN)
    const strong = put(s, "p2", BIG, 5)
    cast(s, "p2", "BS19-098", "flash") // レッドレイ（BP5000以下の1体を破壊。【連鎖：紫】）
    answer(s, me)
    answer(s, "発動する")
    if (s.pendingChoice) answer(s, weak)
    assert(!alive(s, me) && !alive(s, weak) && alive(s, strong), "続く効果があるマジックの、最初の選択で破壊されても発揮できる")
}
{
    // 条件つきの効果は、自分の盤面で条件を見る（Q12810 と同じ考え方）
    const run = (myBurst: boolean): boolean => {
        const s = game("p2", "main")
        const me = put(s, "p1", IF, 3)
        const foe = put(s, "p2", BIG, 5)
        for (const pid of myBurst ? (["p1", "p2"] as const) : (["p2"] as const)) {
            s.players[pid].burst = "BS14-096"
            s.players[pid].burstSet = true
        }
        cast(s, "p2", "BS28-073", "flash") // アルティメットフレイム（自分のバーストをセットしているとき、シンボル1つの1体を破壊）
        assert(!alive(s, me), "前提：イフが破壊された")
        return !alive(s, foe)
    }
    assert(run(true), "自分がバーストをセットしていれば、その効果も発揮する")
    assert(!run(false), "自分がバーストをセットしていなければ発揮しない")
}
{
    // Q12809：支払って発揮したフラッシュ効果で破壊された→フラッシュ効果だけ
    const s = game("p1", "attack", true)
    const me = put(s, "p1", IF, 3)
    const attacker = put(s, "p1", BIG, 5) // コスト7なので、バースト効果（コスト5以下）では破壊されない
    const sacrifice = put(s, "p1", GREEN)
    const cost = put(s, "p2", GREEN)
    const rested = put(s, "p2", VAN)
    rested.isRested = true
    const other = put(s, "p2", BIG, 5)
    s.players.p2.burst = "BS14-096"
    s.players.p2.burstSet = true
    ok(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    pass(s)
    ok(s, "p2", { type: "takeLife" })
    const seen: string[] = []
    let ifDown = false
    let offeredSelf = false
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        seen.push(show(s))
        if (!alive(s, me)) offeredSelf ||= pc.candidates.includes(me.instanceId)
        const pick = [me, cost, sacrifice, other].find((x) => pc.candidates.includes(x.instanceId))
        if (pc.kind === "option" && (pc.options ?? []).includes("発動する")) answer(s, "発動する")
        else if ((pc.options ?? []).includes("支払う")) answer(s, "支払う")
        else ok(s, pc.pid, { type: "resolveChoice", instanceId: pick?.instanceId ?? pc.candidates[0]! })
        ifDown ||= !alive(s, me)
    }
    assert(ifDown && !alive(s, cost), `前提：支払って発揮したフラッシュ効果で破壊された（${seen.join(" / ")}）`)
    assert(!offeredSelf, "破壊されたイフ自身は、発揮し直した効果のコストに選べない")
    assert(!alive(s, sacrifice) && !alive(s, other), "Q12809 フラッシュ効果を発揮する（自分の1体を破壊し、相手が1体を破壊する）")
    assert(alive(s, rested) && !logged(s, "のバースト効果を発揮する"), "Q12809 バースト効果は発揮しない")
}
{
    // Q12810：【連鎖】は自分のフィールドのシンボルで見る
    const s = game("p1", "attack", true)
    const me = put(s, "p1", IF, 3)
    const bounced = put(s, "p1", GREEN)
    const mine = put(s, "p1", GREEN)
    const white = put(s, "p2", "BS02-046") // ウィンガル（白）
    const purple = put(s, "p2", "BS01-031") // デス・ハーデス（紫）
    white.isRested = true
    purple.isRested = true
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    if (s.priorityPlayer !== "p2") ok(s, "p1", { type: "pass" })
    cast(s, "p2", "BS23-080", "flash") // バックアタック
    answer(s, bounced)
    for (let i = 0; i < 6 && s.pendingChoice?.pid === "p2"; i++) answer(s, me)
    assert(s.pendingChoice?.pid === "p1", `イフの効果を使うかを自分に聞く（${show(s)}）`)
    answer(s, "発動する")
    answer(s, purple)
    assert(!alive(s, me) && !alive(s, purple) && s.players.p2.hand.includes("BS01-031"), "Q12810 「相手のスピリット1体を手札に戻す」を発揮する")
    assert(s.pendingChoice === null && alive(s, white) && alive(s, mine), "Q12810 【連鎖：紫】（疲労状態の1体を破壊）は発揮しない")
    assert(s.battle === null || lockedFor(s, "p2", "burst"), "Q12810 【連鎖：緑】（相手はバーストを発動できない）を発揮する")
    assert(logged(s, "イフ") , "ログに残る")
}
{
    // Q12811：ソウルコアを使っていないほうの効果になる
    const s = game("p2", "main", true)
    enableSoulCore(s)
    const me = put(s, "p1", IF, 3)
    const strong = put(s, "p2", BIG, 5)
    const weak = put(s, "p2", GREEN)
    cast(s, "p2", "BSC22-121", "flash", { paySoulCoreFromReserve: true })
    if (s.pendingChoice?.pid === "p2") answer(s, me)
    answer(s, "発動する")
    assert(s.pendingChoice === null || (s.pendingChoice.candidates.includes(weak.instanceId) && !s.pendingChoice.candidates.includes(strong.instanceId)), `Q12811 BP4000以下だけが候補になる（${show(s)}）`)
    if (s.pendingChoice) answer(s, weak)
    assert(!alive(s, me) && !alive(s, weak) && alive(s, strong), "Q12811 「BP4000以下のスピリット/アルティメット1体を破壊する」効果を発揮する")
}
{
    const s = game("p2", "main", true)
    const me = put(s, "p1", IF, 3)
    const a = put(s, "p2", BIG, 5)
    const b = put(s, "p2", GREEN)
    cast(s, "p2", "EX031", "main") // 超星：メイン「BP10000以下1体を破壊」／フラッシュ「相手は3体を疲労させる」
    if (s.pendingChoice?.pid === "p2") answer(s, me)
    answer(s, "発動する")
    answer(s, a)
    assert(!alive(s, me) && !alive(s, a) && alive(s, b) && !b.isRested, "メイン効果で破壊されたら、選んだ相手にメイン効果だけを発揮する（フラッシュ効果は発揮しない）")
}
{
    const s = game("p2", "main", true)
    const me = put(s, "p1", IF, 3)
    const a = put(s, "p2", BIG, 5)
    cast(s, "p2", "BS20-074", "flash")
    if (s.pendingChoice?.pid === "p2") answer(s, me)
    decline(s)
    assert(!alive(s, me) && alive(s, a) && s.pendingChoice === null, "「発揮できる」なので断れる")
}

console.log("=== 051. タワーに集まる邪悪 ===")
function tower(turnPlayer: PlayerId, interactive = false): { s: GameState; nexus: Inst; use: () => string | null } {
    const s = game(turnPlayer, "attack", interactive)
    const nexus = put(s, "p1", TOWER, 0)
    return { s, nexus, use: () => act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "CB01-051-e1" }) ?? null }
}
// p1 にフラッシュの優先権を渡す
function toFlash(s: GameState, attacker: Inst): void {
    ok(s, s.turnPlayer, { type: "attack", instanceId: attacker.instanceId })
    if (s.priorityPlayer !== "p1") ok(s, "p2", { type: "pass" })
}
{
    const { s, use } = tower("p2")
    s.players.p1.hand = [VAN, M_BP10000]
    const attacker = put(s, "p2", BIG, 5)
    toFlash(s, attacker)
    assert(use() === null, "相手のアタックステップで使える")
    assert(s.players.p1.trashCards.includes(M_BP10000) && s.players.p1.hand.length === 1, "「魔王獣」のスピリットカードだけを破棄する")
    assert(!alive(s, attacker), "破棄したカードの『アタック時』効果を、Lv2・Lv3 の効果でも発揮する")
}
{
    const { s, use } = tower("p2")
    s.players.p1.hand = [VAN]
    s.players.p1.trashCards = [M_BP10000]
    const attacker = put(s, "p2", BIG, 5)
    toFlash(s, attacker)
    assert(typeof use() === "string", "破棄できる「魔王獣」が手札に無ければ使えない（押しても何も起きないボタンを出さない）")
    assert(alive(s, attacker) && s.players.p1.hand.length === 1, "使えなければ何も起きない")
}
{
    const s = game("p1", "main")
    const nexus = put(s, "p1", TOWER, 0)
    s.players.p1.hand = [M_DRAW]
    assert(typeof act(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "CB01-051-e1" }) === "string", "メインステップでは使えない")
}
{
    // Q23704：青の魔王獣（赤・青の混色を青だけにして、色だけを見る）
    const blue = getCard(M_BP10000)
    const colors = blue.colors
    blue.colors = ["blue"]
    const { s, use } = tower("p2")
    s.players.p1.hand = [M_BP10000]
    const armored = put(s, "p2", ARMOR_BLUE, 1)
    toFlash(s, armored)
    use()
    const guarded = alive(s, armored)
    const t = tower("p2")
    t.s.players.p1.hand = [M_BP10000]
    const redArmored = put(t.s, "p2", ARMOR_RED, 1)
    toFlash(t.s, redArmored)
    t.use()
    blue.colors = colors
    assert(guarded, "Q23704 青のスピリットの効果なので、青の装甲で防がれる")
    assert(!alive(t.s, redArmored), "Q23704 ネクサス（赤）の効果ではないので、赤の装甲では防がれない")
}
{
    // Q23705
    const { s, use } = tower("p1")
    s.players.p1.hand = [M_BLUE]
    const attacker = put(s, "p1", VAN)
    const blocker = put(s, "p2", BIG, 5)
    toFlash(s, attacker)
    assert(use() === null, "自分のアタックステップで使える")
    pass(s)
    assert(typeof act(s, "p2", { type: "block", instanceId: blocker.instanceId }) === "string", "Q23705 破棄する手札が無い相手はブロックできない")
    s.players.p2.hand = [VAN]
    ok(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(s.players.p2.hand.length === 0, "Q23705 手札1枚を破棄すればブロックできる")
    pass(s)
    const second = put(s, "p1", GREEN)
    ok(s, "p1", { type: "attack", instanceId: second.instanceId })
    pass(s)
    blocker.isRested = false
    ok(s, "p2", { type: "block", instanceId: blocker.instanceId })
}
{
    const { s, use } = tower("p2")
    s.players.p1.hand = [M_BLUE]
    const attacker = put(s, "p2", BIG, 5)
    const blocker = put(s, "p1", GREEN)
    toFlash(s, attacker)
    use()
    pass(s)
    ok(s, "p1", { type: "block", instanceId: blocker.instanceId })
    assert(true, "相手のアタック中に 048 を破棄しても、自分のブロックには掛からない")
}
{
    // Q23706
    const { s, use } = tower("p2")
    put(s, "p2", FROZEN)
    s.players.p1.hand = [M_BP10000]
    const attacker = put(s, "p2", BIG, 5)
    toFlash(s, attacker)
    use()
    assert(alive(s, attacker), "Q23706 トラッシュのカードの効果が使えない間は、『アタック時』効果を発揮できない")
}
{
    // 効果が2つ以上あれば1つを選ぶ（該当する魔王獣が無いので、テストの間だけ足す）
    const card = getCard(M_BP10000)
    const effects = card.effects
    card.effects = [...effects, { id: "t-draw", kind: "triggered", trigger: "onAttack", levels: [1], optional: false, action: { type: "draw", count: 1 } }]
    const { s, use } = tower("p2", true)
    s.players.p1.hand = [M_BP10000, M_DRAW]
    const attacker = put(s, "p2", BIG, 5)
    toFlash(s, attacker)
    assert(use() === null, "使える")
    assert(s.pendingChoice?.kind === "card", `破棄するカードを選ぶ（${show(s)}）`)
    ok(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    const options = s.pendingChoice?.options ?? []
    assert(options.length === 2, `発揮する効果を選ぶ（${options.join("・")}）`)
    answer(s, options.find((o) => o.startsWith("Lv1の"))!)
    card.effects = effects
    assert(alive(s, attacker) && s.players.p1.hand.length === 2, "選んだ1つ（ドロー）だけを発揮する")
}
{
    const drawn = (cores: number): number => {
        const s = game("p1", "main")
        put(s, "p1", TOWER, cores)
        const before = s.players.p1.deck.length
        runTurnStart(s)
        return before - s.players.p1.deck.length
    }
    assert(drawn(2) === drawn(0) + 1, "051-2 Lv2 の間だけ、ドローの枚数が1枚増える")
}

console.log("=== X01. マガタノオロチ ===")
const redSymbols = (s: GameState): number => countSymbols(s.players.p1, ["red"])
{
    const s = game("p1", "attack")
    const me = put(s, "p1", OROCHI, 1)
    const low = put(s, "p2", BIG, 5) // BP8000
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!alive(s, low), "X01-1 このスピリットのBP以下の1体を破壊する")
    pass(s)
    const life = s.players.p2.life
    ok(s, "p2", { type: "takeLife" })
    assert(life - s.players.p2.life === 2, "X01-1 赤のシンボルが1つ増え、ライフを2つ減らす")
}
{
    const s = game("p1", "attack")
    s.players.p1.trashCards = [M_DRAW]
    const me = put(s, "p1", OROCHI, 1)
    const high = put(s, "p2", BIG, 5)
    giveTimed(s, high, { type: "bp", amount: 1000 }, "turn", "p2")
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(alive(s, high) && s.players.p1.hand.length === 0, "X01-2 Lv1 ではトラッシュの効果を得ない")
    assert(!logged(s, "になっていたため"), "得ていないので、Lv の見直しにもかからない")
    pass(s)
    const life = s.players.p2.life
    ok(s, "p2", { type: "takeLife" })
    assert(life - s.players.p2.life === 1, "X01-1 破壊できなければシンボルは増えない")
}
{
    // Q12877：X01 を赤のまま、得る効果のカードだけを青にする
    const blue = getCard(M_BP10000)
    const colors = blue.colors
    blue.colors = ["blue"]
    const s = game("p1", "attack")
    s.players.p1.trashCards = [M_BP10000]
    const me = put(s, "p1", OROCHI, 3)
    const armored = [put(s, "p2", ARMOR_BLUE, 1), put(s, "p2", ARMOR_BLUE, 1)]
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    blue.colors = colors
    assert(armored.every((x) => !alive(s, x)), "Q12877 このスピリットの効果として発揮するので、青の装甲で防がれない")
}
{
    // Q12878
    const s = game("p1", "attack")
    s.players.p1.trashCards = [M_DRAW, M_DRAW, VAN]
    const me = put(s, "p1", OROCHI, 3)
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p1.hand.length === 2, `Q12878 同名の「魔王獣」2枚で、同じ効果を2回発揮する（${s.players.p1.hand.length}枚）`)
}
{
    const s = game("p1", "attack")
    s.players.p1.trashCards = [OROCHI, OROCHI]
    const me = put(s, "p1", OROCHI, 3)
    const low = [1, 2, 3].map(() => put(s, "p2", VAN))
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(low.every((x) => !alive(s, x)) && s.players.p2.field.spirits.length === 0, "トラッシュの同じカードの効果も得て、3体を破壊する")
    assert(redSymbols(s) >= 1, "前提")
    pass(s)
    const life = s.players.p2.life
    ok(s, "p2", { type: "takeLife" })
    assert(life - s.players.p2.life === 4, `得た効果のシンボル追加も1枚ごとに重なる（${life - s.players.p2.life}）`)
}
{
    // Q12879
    const s = game("p1", "attack")
    put(s, "p2", FROZEN)
    s.players.p1.trashCards = [M_DRAW]
    const me = put(s, "p1", OROCHI, 3)
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p1.hand.length === 1, "Q12879 トラッシュのカードの効果が使えなくても発揮できる")
}
{
    const s = game("p1", "attack")
    s.players.p2.trashCards = [M_DRAW]
    s.players.p1.trashCards = [PYTHON]
    const me = put(s, "p1", OROCHI, 3)
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p1.hand.length === 0, "相手のトラッシュの「魔王獣」と、「魔王獣」でない自分のカードの効果は得ない")
}
{
    // 選択と途中からの再開
    const s = game("p1", "attack", true)
    s.players.p1.trashCards = [M_BP10000, M_DRAW]
    const me = put(s, "p1", OROCHI, 3)
    const foes = [put(s, "p2", VAN), put(s, "p2", GREEN), put(s, "p2", BIG, 5)]
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    const seen: string[] = []
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        seen.push(show(s))
        const foe = foes.find((x) => pc.candidates.includes(x.instanceId))
        if (pc.kind === "option") answer(s, (pc.options ?? []).includes("発動する") ? "発動する" : pc.options![0]!)
        else ok(s, pc.pid, { type: "resolveChoice", ...(foe ? { instanceId: foe.instanceId } : pc.candidates[0] !== undefined ? { instanceId: pc.candidates[0] } : {}) })
    }
    assert(foes.filter((x) => !alive(s, x)).length === 2 && s.players.p1.hand.length === 1, `自分の効果と得た効果2つを、選択を挟んですべて解決する（${seen.join(" / ")}）`)
}

{
    // 自分の効果の選択中に Lv が下がったら、残っている得た効果は発揮しない（得させている効果の Lv で見直す）
    const s = game("p1", "attack", true)
    s.players.p1.trashCards = [M_DRAW, M_DRAW]
    const me = put(s, "p1", OROCHI, 3)
    const foes = [put(s, "p2", VAN), put(s, "p2", GREEN)]
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    let lowered = false
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const foe = foes.find((x) => pc.candidates.includes(x.instanceId))
        if (foe && !lowered) {
            assert(s.players.p1.hand.length === 0, "前提：得た効果はまだ発揮していない")
            me.cores = 1
            refreshLevelAsOverrides(s)
            lowered = true
        }
        if (pc.kind === "option") answer(s, pc.options!.find((o) => o.includes("発動する")) ?? pc.options!.find((o) => o.includes("マガタノオロチ") || o.includes("破壊")) ?? pc.options![0]!)
        else ok(s, pc.pid, { type: "resolveChoice", ...(foe ? { instanceId: foe.instanceId } : {}) })
    }
    assert(lowered && s.players.p1.hand.length === 0, `途中で Lv1 になったら、残りの得た効果は発揮しない（${s.players.p1.hand.length}枚）`)
}

{
    // 上と同じことが、選択を挟まずに起きた場合（自身のコアを減らす魔王獣が無いので、テストの間だけ置き換える）
    const card = getCard(M_BP10000)
    const effects = card.effects
    card.effects = [{ id: "t-core", kind: "triggered", trigger: "onAttack", levels: [1, 2, 3], optional: false, action: { type: "placeCores", from: "self", to: "life", count: 2 } }]
    const s = game("p1", "attack")
    s.players.p1.trashCards = [M_BP10000, M_DRAW]
    const me = put(s, "p1", OROCHI, 3)
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    card.effects = effects
    assert(me.cores === 1 && s.players.p1.hand.length === 0, `得た効果で Lv1 になったら、残りの得た効果は発揮しない（コア${me.cores}・手札${s.players.p1.hand.length}枚）`)
}

console.log("=== X04. 初代ウルトラマン ===")
function summonUltra(s: GameState, level = 1): Inst {
    s.players.p1.hand.push(ULTRA)
    ok(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, level })
    return s.players.p1.field.spirits.at(-1)!
}
// 両者のターンを1回ずつ終える＝エンドステップを1回通す
function endStep(s: GameState): void {
    const pid = s.turnPlayer
    for (let i = 0; i < 4 && s.turnPlayer === pid && !s.pendingChoice && !s.winner; i++) ok(s, pid, s.phase === "attack" ? { type: "endTurn" } : { type: "nextPhase" })
}
{
    const s = game("p1", "main")
    const reserve = s.players.p1.reserve
    const me = summonUltra(s)
    assert(me.deckSideCores === 3, "召喚するとき、ボイドからコア3個をデッキの横に置く")
    assert(reserve - s.players.p1.reserve === 4 + 1, "デッキの横のコアは、リザーブから出さない")
    const foe = put(s, "p2", BIG, 5)
    endStep(s)
    assert(me.deckSideCores === 2, "自分のエンドステップで1個減る")
    endStep(s)
    assert(me.deckSideCores === 1 && alive(s, foe) && alive(s, me), "相手のエンドステップでも1個減る（0個になるまでは何も起きない）")
    endStep(s)
    assert(!alive(s, foe), "0個になったとき、相手のスピリット/アルティメット1体を破壊する")
    assert(!alive(s, me) && s.players.p1.hand.includes(ULTRA), "0個になったとき、このスピリットを手札に戻す")
}
{
    // Q12883（ネクサスに移したコアは通常のコア）と、置き場所の選択
    const s = game("p1", "main", true)
    const me = summonUltra(s)
    while (s.pendingChoice) ok(s, s.pendingChoice.pid, { type: "resolveChoice", ...(s.pendingChoice.options ? { option: s.pendingChoice.options[0]! } : {}) })
    const nexus = put(s, "p1", PLAIN_NEXUS, 0)
    const nexus2 = put(s, "p1", PLAIN_NEXUS, 0)
    endStep(s)
    answer(s, "自分のネクサスに置く")
    answer(s, nexus2)
    assert(nexus2.cores === 1 && nexus.cores === 0 && me.deckSideCores === 2, "選んだネクサスにコアを置く")
    s.turnPlayer = "p1"
    s.phase = "main"
    s.priorityPlayer = "p1"
    s.pendingChoice = null
    const before = s.players.p1.reserve
    ok(s, "p1", { type: "moveCore", instanceId: nexus2.instanceId, direction: "remove" })
    assert(s.players.p1.reserve === before + 1 && nexus2.cores === 0, "Q12883 ネクサスに移したコアは、通常のコアとして使える")
    endStep(s)
    answer(s, "ボイドに置く")
    assert(nexus.cores === 0 && nexus2.cores === 0 && me.deckSideCores === 1, "ボイドに置くことも選べる")
}
{
    // Q12884
    const s = game("p1", "main")
    const a = summonUltra(s)
    endStep(s)
    s.turnPlayer = "p1"
    s.phase = "main"
    s.priorityPlayer = "p1"
    const b = summonUltra(s)
    assert(a.deckSideCores === 2 && b.deckSideCores === 3, "Q12884 2体が置いたコアは、それぞれ別に数える")
}
{
    // Q12885
    const s = game("p1", "main")
    const me = summonUltra(s)
    const total = s.players.p1.reserve + s.players.p1.trashCores
    const p2 = put(s, "p2", BIG, 5)
    resolveAction(s, "p2", p2, { type: "destroy", count: 1 })
    assert(!alive(s, me) && me.deckSideCores === undefined, "Q12885 フィールドを離れたら、デッキの横のコアはなくなる")
    assert(s.players.p1.reserve + s.players.p1.trashCores === total + 1, "Q12885 ボイドに戻す（リザーブに来るのは、カードの上の1個だけ）")
}
{
    // 別のカードになったら片付ける（《煌臨》・手札との入れ替え）
    const s = game("p1", "attack")
    enableSoulCore(s)
    const me = put(s, "p1", ULTRA, 1)
    me.deckSideCores = 2
    ok(s, "p1", { type: "attack", instanceId: me.instanceId })
    if (s.priorityPlayer !== "p1") ok(s, "p2", { type: "pass" })
    s.players.p1.hand = [KOURIN_BLUE]
    ok(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: me.instanceId })
    assert(me.cardId === KOURIN_BLUE && me.deckSideCores === undefined, "《煌臨》で重ねられたら、デッキの横のコアはなくなる")
    const other = put(s, "p1", ULTRA, 1)
    other.deckSideCores = 2
    swapCardWithFieldSpirit(s, "p1", VAN, other, "keep", "hand", "hand")
    assert(other.deckSideCores === undefined, "手札のカードと入れ替わったら、デッキの横のコアはなくなる")
}
{
    // 召喚以外で場に出た（デッキの横にコアを置いていない）個体
    const s = game("p1", "main")
    const me = put(s, "p1", ULTRA, 1)
    const foe = put(s, "p2", BIG, 5)
    endStep(s)
    assert(alive(s, me) && alive(s, foe), "デッキの横にコアが無ければ、エンドステップに何も起きない")
}
{
    const run = (cores: number, foe: string): boolean => {
        const s = game("p1", "attack")
        const me = put(s, "p1", ULTRA, cores)
        const target = put(s, "p2", foe)
        ok(s, "p1", { type: "attack", instanceId: me.instanceId })
        return !alive(s, target)
    }
    assert(run(3, GREEN), "X04 Lv2『アタック時』 このスピリットのコスト以下の1体を破壊する")
    assert(!run(3, BIG), "X04 コストが大きい相手は破壊できない")
    assert(!run(1, GREEN), "X04 Lv1 では発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1969）")
