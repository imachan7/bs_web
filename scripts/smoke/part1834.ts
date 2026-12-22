// smoke パート1834（BSC29P u02：battleWon.winnerName＝勝者のカード名の完全一致（F1）／lifeDamageToVoid をアタック・効果の両方へ（F10）と、u02 の10枚の全エントリの発火）
import { act, assert, createGame, createInstance, declareBlock, effectiveBp, effectiveCost, fireFieldEventTriggers, fireStepTriggers, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { matchesBattleWinnerCondition } from "../../server/src/logic/stepTriggers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { ownFieldSymbolColors } from "../../shared/cost"
import { instHasColor } from "../../shared/rules/level"

const NEXUS_REI = "BSC29-005" // 黎明（赤ネクサス）
const KOUDOU = "BS10-X06" // 天蠍神騎スコル・スピア（赤・系統「光導」・指定アタックの自前付与なし）
const SAGIT = "BS13-X01" // 光龍騎神サジット・アポロドラゴン（赤・系統「光導」）
const BRAVE_A = "BS11-050" // 激爪竜パワード・タスカー（赤・ブレイヴ。合体アタック時はコア3個以下のブロッカーだけ破壊）
const BRAVE_B = "BS10-063" // 飛槍獣バリ・スター（赤・ブレイヴ）
const MAGIC_018 = "BSC29-018" // 勝ちへの固執
const NEXUS_LM = "LM16-04" // バトルスピリッツ 烈火魂
const EXE_RED = "SJ16-01" // 紅き神馬エグゼシード・レッド
const GALE = "SJ16-07" // 緋の鳥ゲイル・フェニックス・イグナ
const CHICKEN = "SJ16-08" // 赤き騎士チキンナイト
const EXE_BLUE = "P16-04" // 蒼き神馬エグゼシード・ブルー
const SCARLET = "P16-11" // 深紅の龍王ウロヴォリアス・スカーレット
const NEXUS_PP = "BSC29-008" // ぱーぷるとーく
const MAGIC_020 = "BSC29-020" // ヴァイオレットニードル
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const VAN_CHEAP = "BS01-002"
const SEVEN = "BS09-X36" // 魔界七将ベルドゴール（紫・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    const chk = (id: string, name: string, type: string): void => assert(getCard(id).name === name && getCard(id).type === type, `${id}は${name}`)
    chk(NEXUS_REI, "黎明", "nexus")
    chk(KOUDOU, "天蠍神騎スコル・スピア", "spirit")
    chk(SAGIT, "光龍騎神サジット・アポロドラゴン", "spirit")
    chk(BRAVE_A, "激爪竜パワード・タスカー", "brave")
    chk(BRAVE_B, "飛槍獣バリ・スター", "brave")
    chk(MAGIC_018, "勝ちへの固執", "magic")
    chk(NEXUS_LM, "バトルスピリッツ 烈火魂", "nexus")
    chk(EXE_RED, "紅き神馬エグゼシード・レッド", "spirit")
    chk(GALE, "緋の鳥ゲイル・フェニックス・イグナ", "spirit")
    chk(CHICKEN, "赤き騎士チキンナイト", "spirit")
    chk(EXE_BLUE, "蒼き神馬エグゼシード・ブルー", "spirit")
    chk(SCARLET, "深紅の龍王ウロヴォリアス・スカーレット", "spirit")
    chk(NEXUS_PP, "ぱーぷるとーく", "nexus")
    chk(MAGIC_020, "ヴァイオレットニードル", "magic")
    chk(VAN, "ロクケラトプス", "spirit")
    chk(SEVEN, "魔界七将ベルドゴール", "spirit")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.soulCore = null
    s.players.p2.soulCore = null
    s.players.p2.life = 5
    return s
}

function actionOf(cardId: string, effectId: string): EffectAction {
    const e = getCard(cardId).effects.find((x) => x.id === effectId)
    if (!e || !("action" in e)) throw new Error(`${effectId} に action が無い`)
    return e.action
}

// 型の絞り込みで同じ変数の再比較が落ちないよう、ソウルコアの所在は関数で読む
function soulZone(s: GameState, pid: PlayerId): string | undefined {
    return s.players[pid].soulCore?.zone
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, host: ReturnType<typeof createInstance>, braveIds: string[]): void {
    const slots = braveIds.length === 1 ? (["single"] as const) : (["left", "right"] as const)
    host.braveRefs = braveIds.map((id, i) => {
        const brave = createInstance(id, s.turn, 0)
        s.players.p1.field.combinedBraves.push(brave)
        return { slot: slots[i]!, instanceId: brave.instanceId }
    })
    refreshLevelAsOverrides(s)
}

// アタックを宣言してフラッシュ①を閉じ、ライフで受ける（ブロッカーがいれば declareBlock を使う側で呼ぶ）
function attackAndTakeLife(s: GameState, atk: ReturnType<typeof createInstance>): void {
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}

console.log("=== 1. F1：winnerName は完全一致（winnerNameContains は部分一致のまま） ===")
{
    const s = game("f1-match")
    const nexus = putNexus(s, "p1", NEXUS_REI, 2)
    const sagit = put(s, "p1", SAGIT, 3)
    const eff = getCard(NEXUS_REI).effects.find((e) => e.id === "BSC29-005-e2")
    assert(eff?.kind === "battleWon" && eff.winnerName === "光龍騎神サジット・アポロドラゴン", "BSC29-005-e2 は winnerName を持つ")
    if (eff?.kind === "battleWon") {
        assert(matchesBattleWinnerCondition(s, "p1", sagit, nexus, eff), "動く：名前が完全一致するスピリットが勝者")
        const van = put(s, "p1", VAN, 1)
        assert(!matchesBattleWinnerCondition(s, "p1", van, nexus, eff), "動かない：別名のスピリットが勝者")
        const prefix = { ...eff, winnerName: "光龍騎神サジット" } as typeof eff
        assert(!matchesBattleWinnerCondition(s, "p1", sagit, nexus, prefix), "動かない：名前の一部だけでは一致しない（完全一致）")
        const contains = { ...eff, winnerName: undefined, winnerNameContains: "光龍騎神サジット" } as typeof eff
        assert(matchesBattleWinnerCondition(s, "p1", sagit, nexus, contains), "対照：winnerNameContains は部分一致で成立する")
    }
}

console.log("=== 2. BSC29-005-e2：合体ブレイヴ1つにつき相手ライフのコア1個をリザーブへ（バトルで相手スピリットだけを破壊） ===")
{
    const run = (seed: string, winner: string, braves: string[]) => {
        const s = game(seed)
        putNexus(s, "p1", NEXUS_REI, 2)
        const atk = put(s, "p1", winner, 3)
        if (braves.length > 0) combine(s, atk, braves)
        const blocker = put(s, "p2", VAN, 4)
        const before = { life: s.players.p2.life }
        assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
        assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
        for (let i = 0; i < 6 && s.battle; i++) act(s, s.priorityPlayer, { type: "pass" })
        return { s, before }
    }
    const { s, before } = run("f1-two", SAGIT, [BRAVE_A, BRAVE_B])
    assert(s.players.p2.life === before.life - 2, `動く：合体ブレイヴ2つで相手ライフ2個がリザーブへ（life=${s.players.p2.life}）`)
    const none = run("f1-other", VAN, [])
    assert(none.s.players.p2.life === none.before.life, "動かない：名前が違うスピリットの勝利では減らない")
}

console.log("=== 3. BSC29-005-e1：光導のスピリットは疲労状態の相手スピリットを指定してアタックできる ===")
{
    const setup = (seed: string, withNexus: boolean) => {
        const s = game(seed)
        if (withNexus) putNexus(s, "p1", NEXUS_REI, 2)
        const atk = put(s, "p1", KOUDOU, 3)
        const target = put(s, "p2", VAN, 1)
        target.isRested = true
        assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        return { err: act(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: target.instanceId }) }
    }
    assert(setup("ref-on", true).err === null, "動く：黎明があれば指定アタックできる")
    assert(setup("ref-off", false).err !== null, "動かない：黎明がなければ疲労状態の相手を指定できない")
}

console.log("=== 4. F10：lifeDamageToVoid の付与は、アタックにも効果にも効く（ソウルコアはリザーブへ） ===")
{
    // アタック：コアはボイドへ（リザーブは増えない）
    const s = game("f10-attack")
    const sc = put(s, "p1", SCARLET, 5)
    const before = s.players.p2.reserve
    const lifeBefore = s.players.p2.life
    attackAndTakeLife(s, sc)
    assert(s.players.p2.life < lifeBefore && s.players.p2.reserve === before, `動く（アタック）：相手のライフのコアがボイドへ（life ${lifeBefore}→${s.players.p2.life} reserve ${before}→${s.players.p2.reserve}）`)

    // 効果：lifeCrush
    const e = game("f10-crush")
    e.phase = "attack"
    const src = put(e, "p1", SCARLET, 5)
    const rb = e.players.p2.reserve
    resolveAction(e, "p1", src, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(e.players.p2.life === 3 && e.players.p2.reserve === rb, "動く（効果 lifeCrush）：リザーブでなくボイドへ")

    // 効果：ソウルコアはボイドに置けずリザーブへ
    const e2 = game("f10-soul")
    e2.phase = "attack"
    const src2 = put(e2, "p1", SCARLET, 5)
    e2.players.p2.soulCore = { zone: "life" }
    const rb2 = e2.players.p2.reserve
    resolveAction(e2, "p1", src2, { type: "lifeCrush", dest: "reserve", count: 5 })
    assert(e2.players.p2.life === 0 || e2.winner !== null, "ライフが全部外れる")
    assert(e2.players.p2.reserve === rb2 + 1 && soulZone(e2, "p2") === "reserve", "動く（ソウルコア）：ソウルコアだけリザーブへ、通常コアはボイドへ")

    // 効果：opponentLifeToReserve
    const e3 = game("f10-opp")
    e3.phase = "attack"
    const src3 = put(e3, "p1", SCARLET, 5)
    const rb3 = e3.players.p2.reserve
    resolveAction(e3, "p1", src3, { type: "opponentLifeToReserve", count: 1 })
    assert(e3.players.p2.life === 4 && e3.players.p2.reserve === rb3, "動く（効果 opponentLifeToReserve）：ボイドへ")

    // 効果：removeCores from life
    const e4 = game("f10-rc")
    e4.phase = "attack"
    const src4 = put(e4, "p1", SCARLET, 5)
    const rb4 = e4.players.p2.reserve
    resolveAction(e4, "p1", src4, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1 })
    assert(e4.players.p2.life === 4 && e4.players.p2.reserve === rb4, "動く（効果 removeCores）：ボイドへ")

    // 動かない：神皇/十冠でないスピリットの効果
    const n = game("f10-nonfamily")
    n.phase = "attack"
    put(n, "p1", SCARLET, 5)
    const van = put(n, "p1", VAN, 1)
    const rbn = n.players.p2.reserve
    resolveAction(n, "p1", van, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(n.players.p2.life === 3 && n.players.p2.reserve === rbn + 2, "動かない：系統が違うスピリットの効果はリザーブへ")

    // 動かない：アタックステップ以外
    const m = game("f10-main")
    const srcm = put(m, "p1", SCARLET, 5)
    const rbm = m.players.p2.reserve
    resolveAction(m, "p1", srcm, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(m.players.p2.reserve === rbm + 2, "動かない：メインステップではリザーブへ")

    // 動かない：Lv1（Lv2・Lv3のみ）
    const lv = game("f10-lv1")
    lv.phase = "attack"
    const srcl = put(lv, "p1", SCARLET, 1)
    const rbl = lv.players.p2.reserve
    resolveAction(lv, "p1", srcl, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(lv.players.p2.reserve === rbl + 2, "動かない：Lv1ではリザーブへ")
}

console.log("=== 5. P16-11-e2：自分の各ステップ（7つ全部）の開始時、BP5000以下の相手スピリット1体を破壊できる ===")
{
    const phases = ["start", "core", "draw", "refresh", "main", "attack", "end"] as const
    for (const ph of phases) {
        const s = game(`f11-${ph}`)
        put(s, "p1", SCARLET, 5)
        s.players.p1.soulCore = { zone: "life" }
        const t = put(s, "p2", VAN, 1)
        s.phase = ph
        fireStepTriggers(s, ph)
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === t.instanceId), `動く：${ph}ステップの開始時に破壊される`)
    }
    const s = game("f11-nosoul")
    put(s, "p1", SCARLET, 5)
    const t = put(s, "p2", VAN, 1)
    fireStepTriggers(s, "main")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === t.instanceId), "動かない：ライフにソウルコアが無ければ破壊しない（封印時）")
    const fu = game("f11-fuuin")
    const sc = put(fu, "p1", SCARLET, 5)
    fu.players.p1.soulCore = { zone: "reserve" }
    resolveAction(fu, "p1", sc, actionOf(SCARLET, "P16-11-e1"))
    assert(soulZone(fu, "p1") === "life", "動く（e1）：【封印】で自分のリザーブのソウルコアをライフへ")
    const o = game("f11-opp")
    put(o, "p1", SCARLET, 5)
    o.players.p1.soulCore = { zone: "life" }
    const t2 = put(o, "p2", VAN, 1)
    o.turnPlayer = "p2"
    fireStepTriggers(o, "main")
    assert(o.players.p2.field.spirits.some((x) => x.instanceId === t2.instanceId), "動かない：相手のターンの各ステップでは発揮しない")
}

console.log("=== 6. LM16-04：ソウルコアのスピリットがアタックしたとき破壊／赤シンボル追加 ===")
{
    const s = game("lm-e1")
    putNexus(s, "p1", NEXUS_LM, 3)
    const atk = put(s, "p1", VAN, 1)
    const plain = put(s, "p1", VAN, 1)
    const t = put(s, "p2", VAN, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: atk.instanceId }
    atk.soulCoreOn = true
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: plain })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === t.instanceId), "動かない：ソウルコアの無いスピリットのアタックでは破壊しない")
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: atk })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === t.instanceId), "動く：ソウルコアの置かれたスピリットのアタックでBP5000以下を破壊")
    refreshLevelAsOverrides(s)
    const marks = instanceSymbolCount(atk)
    const marksPlain = instanceSymbolCount(plain)
    assert(marks === marksPlain + 1, "動く：ソウルコアのスピリットだけ赤シンボルが1つ増える（Lv2・アタックステップ）")
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(atk) === instanceSymbolCount(plain), "動かない：メインステップでは増えない")
}

console.log("=== 7. SJ16-01：指定アタック・ブロックされたバトルの終了時にライフ減＋ドロー・BP+10000 ===")
{
    const run = (seed: string, soul: boolean) => {
        const s = game(seed)
        const exe = put(s, "p1", EXE_RED, 5)
        if (soul) s.players.p1.soulCore = { zone: "life" }
        const target = put(s, "p2", VAN, 1)
        target.isRested = true
        const handBefore = s.players.p1.hand.length
        const lifeBefore = s.players.p2.life
        assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        assert(act(s, "p1", { type: "attack", instanceId: exe.instanceId }) === null, "アタック宣言")
        const bp = effectiveBp(s, "p1", exe)
        for (let i = 0; i < 12 && s.battle; i++) {
            if (s.pendingChoice) break
            act(s, s.priorityPlayer, { type: "pass" })
        }
        return { s, exe, bp, handBefore, lifeBefore }
    }
    const on = run("sj1-on", true)
    assert(on.bp >= getCard(EXE_RED).levels.find((l) => l.level === 3)!.bp + 10000, `動く（e3）：アタック中は BP+10000（${on.bp}）`)
    assert(on.s.players.p2.life === on.lifeBefore - 1 && on.s.players.p1.hand.length === on.handBefore + 1, `動く（e2）：ブロックされたバトルの終了時にライフ1個減＋1枚ドロー（life ${on.lifeBefore}→${on.s.players.p2.life}・手札 ${on.handBefore}→${on.s.players.p1.hand.length}）`)
    const off = run("sj1-off", false)
    assert(off.s.players.p2.life === off.lifeBefore, "動かない（e2）：ライフにソウルコアが無ければ指定アタックもライフ減少も起きない")
    const f = game("sj1-fuuin")
    const exe = put(f, "p1", EXE_RED, 5)
    f.players.p1.soulCore = { zone: "instance", instanceId: exe.instanceId }
    exe.soulCoreOn = true
    resolveAction(f, "p1", exe, actionOf(EXE_RED, "SJ16-01-e1"))
    assert(soulZone(f, "p1") === "life", "動く（e1）：【封印】でこのスピリットのソウルコアが自分のライフに置かれる")
}

console.log("=== 8. SJ16-07：回復／神皇・十冠のアタックでドロー ===")
{
    const s = game("sj7")
    const gale = put(s, "p1", GALE, 5)
    const ally = put(s, "p1", EXE_RED, 5)
    ally.isRested = true
    s.players.p1.soulCore = { zone: "life" }
    s.phase = "attack"
    const before = s.players.p1.hand.length
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: ally })
    assert(s.players.p1.hand.length === before + 1, "動く（e3）：神皇のアタックで1枚ドロー")
    const van = put(s, "p1", VAN, 1)
    const b2 = s.players.p1.hand.length
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: van })
    assert(s.players.p1.hand.length === b2, "動かない（e3）：神皇・十冠でないスピリットのアタックではドローしない")
    ally.isRested = true
    resolveAction(s, "p1", gale, actionOf(GALE, "SJ16-07-e2"))
    assert(!(ally as { isRested: boolean }).isRested, "動く（e2）：神皇・十冠のスピリット1体を回復させる")
    s.players.p1.soulCore = { zone: "instance", instanceId: gale.instanceId }
    gale.soulCoreOn = true
    resolveAction(s, "p1", gale, actionOf(GALE, "SJ16-07-e1"))
    assert(soulZone(s, "p1") === "life", "動く（e1）：【封印】でソウルコアがライフへ")
}

console.log("=== 9. SJ16-08：色とシンボルを緑としても扱う／手札のイグナのコスト-1 ===")
{
    const s = game("sj8")
    const chicken = put(s, "p1", CHICKEN, 1)
    assert(instHasColor(chicken, "green") && instHasColor(chicken, "red"), "動く（e1）：赤であると同時に緑としても扱う")
    assert(ownFieldSymbolColors(s, "p1").has("green"), "動く（e1）：シンボルも緑として扱う")
    const gale = getCard(GALE)
    s.phase = "main"
    const withChicken = effectiveCost(s, "p1", gale)
    s.phase = "attack"
    const without = effectiveCost(s, "p1", gale)
    assert(withChicken === without - 1, `動く（e2）：メインステップは手札のイグナのコスト-1（${withChicken} / ${without}）`)
}

console.log("=== 10. P16-04：ソウルコアのライフ移動・BP12000以下を破壊して回復・Lv3で赤シンボル追加 ===")
{
    const s = game("p04")
    const blue = put(s, "p1", EXE_BLUE, 5)
    s.players.p1.soulCore = { zone: "life" }
    const t = put(s, "p2", VAN, 1)
    blue.isRested = true
    s.phase = "attack"
    resolveAction(s, "p1", blue, getCard(EXE_BLUE).effects.find((e) => e.id === "P16-04-e2")!.kind === "triggered" ? actionOf(EXE_BLUE, "P16-04-e2") : { type: "noop" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === t.instanceId), "動く（e2）：BP12000以下の相手スピリットを破壊")
    assert(!(blue as { isRested: boolean }).isRested, "動く（e2）：破壊したので回復する")
    const lv2 = put(s, "p1", EXE_BLUE, 3)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(blue) === instanceSymbolCount(lv2) + 1, "動く（e3）：Lv3だけ赤シンボルが1つ追加される（Lv2は追加されない）")
    s.players.p1.soulCore = { zone: "instance", instanceId: blue.instanceId }
    blue.soulCoreOn = true
    resolveAction(s, "p1", blue, actionOf(EXE_BLUE, "P16-04-e1"))
    assert(soulZone(s, "p1") === "life", "動く（e1）：【封印】でソウルコアがライフへ")
    const nx = game("p04-none")
    const blue2 = put(nx, "p1", EXE_BLUE, 5)
    blue2.isRested = true
    nx.phase = "attack"
    resolveAction(nx, "p1", blue2, actionOf(EXE_BLUE, "P16-04-e2"))
    assert(blue2.isRested === true, "動かない（e2）：破壊できる相手がいなければ回復しない")
}

console.log("=== 11. BSC29-008：紫コスト5以上のアタックで相手スピリットのコア1個／エンドステップでドロー ===")
{
    const s = game("pp")
    putNexus(s, "p1", NEXUS_PP, 3)
    const t = put(s, "p2", VAN, 2)
    s.phase = "attack"
    const small = put(s, "p1", SEVEN, 2)
    const rb = s.players.p2.reserve
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: small })
    assert(s.players.p2.reserve === rb, "動かない：コスト3の紫スピリットのアタックでは発揮しない")
    const big = put(s, "p1", "BS02-023", 1) // 双蛇ヒュドラム（紫・コスト6・効果なし）
    fireFieldEventTriggers(s, "p1", "anySpiritAttacked", { pid: "p1", inst: big })
    assert(s.players.p2.reserve === rb + 1 && t.cores === 1, "動く（e1）：コスト6の紫がアタックすると、相手のスピリットのコア1個がリザーブへ")
    const hb = s.players.p1.hand.length
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.length === hb + 1, "動く（e2）：エンドステップで1枚ドロー")
}

console.log("=== 12. BSC29-018・BSC29-020：マジック ===")
{
    const s = game("m018")
    s.phase = "attack"
    s.players.p1.hand = [MAGIC_018]
    const eg = put(s, "p2", EXE_RED, 3)
    const van = put(s, "p2", VAN, 1)
    const action = actionOf(MAGIC_018, "BSC29-018-e1")
    resolveAction(s, "p1", null, action)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === eg.instanceId), "動く（BSC29-018）：神皇の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === van.instanceId), "動かない：神皇でない相手スピリットは破壊しない")

    const m = game("m020")
    m.phase = "attack"
    put(m, "p1", SEVEN, 2)
    const tired = put(m, "p2", VAN, 2)
    tired.isRested = true
    const other = put(m, "p2", VAN, 2)
    const act020 = actionOf(MAGIC_020, "BSC29-020-e1")
    resolveAction(m, "p1", null, act020)
    assert(!m.players.p2.field.spirits.some((x) => x.instanceId === tired.instanceId), "動く（BSC29-020）：疲労状態のコスト6以下を破壊")
    assert(other.cores === 1, "動く（BSC29-020）：魔界七将がいれば相手のスピリットすべてのコア1個ずつをリザーブへ")
    const n = game("m020-none")
    n.phase = "attack"
    const tired2 = put(n, "p2", VAN, 2)
    tired2.isRested = true
    const other2 = put(n, "p2", VAN, 2)
    resolveAction(n, "p1", null, act020)
    assert(other2.cores === 2, "動かない：魔界七将がいなければコアは動かない")
}

console.log("すべてのチェックに合格しました 🎉（part1834）")
