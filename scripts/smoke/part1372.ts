// smoke パート1372（BS31 u10 / F1：BS31-089 No.22 サイレントヒル 089-2
// 「Lv2『自分のアタックステップ』このネクサスに[ソウルコア]が置かれている間、
// 自分の【神速】で使用するコアを自分のスピリット/アルティメット/ネクサスからも使用できる」。
// sokuPaySourceGrant の condition { selfHasSoulCore: true } を entryActive の1か所で読む形の確認。
// 5〜7は 089-1（ownLifeLost＋lifeReducedThisEvent）が本番経路で減った数だけ引くことの確認）
import {
    act,
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState } from "./helpers"
import { sokuPayableInstanceIds } from "../../shared/rules"
import { resolveAction } from "../../server/src/logic/EffectModules"

const TARGET = "BS31-089" // No.22 サイレントヒル（緑・ネクサス・コスト4）
const SOKU = "BS19-X07" // 黒蟲の妖刀ウスバカゲロウ（緑ブレイヴ・【神速】・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const DOUBLE = "BS24-029" // 千年獣ベヒモス・シダー（シンボル2つ）
const BEKKOU = "BS31-036" // 甲蛾上忍ベッコウ（緑・スピリット・コスト7）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "No.22 サイレントヒル" && getCard(TARGET).type === "nexus" && getCard(TARGET).cost === 4, "TARGETはNo.22 サイレントヒル")
    assert(getCard(SOKU).name === "黒蟲の妖刀ウスバカゲロウ" && getCard(SOKU).type === "brave", "SOKUはウスバカゲロウ")
    assert(getCard(SOKU).effects.some((e) => e.kind === "keyword" && e.keyword === "soku"), "SOKUは【神速】を静的に持つ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(DOUBLE).symbol.length === 2, "DOUBLEはシンボル2つ")
    assert(getCard(BEKKOU).name === "甲蛾上忍ベッコウ" && getCard(BEKKOU).type === "spirit" && getCard(BEKKOU).cost === 7, "BEKKOUは甲蛾上忍ベッコウ")
}

// 自分のアタックステップのフラッシュで、自分が優先権を持つ状態
function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = [SOKU]
    return s
}

function putSpirit(s: GameState, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players.p1.field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, cores: number, soulCoreOnIt: boolean) {
    const inst = createInstance(TARGET, s.turn, cores)
    s.players.p1.field.nexuses.push(inst)
    if (soulCoreOnIt) {
        s.players.p1.soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 動く場面（Lv2・ソウルコアがこのネクサスの上・自分のアタックステップ） ===")
{
    const s = game("case1")
    const host = putSpirit(s, VANILLA, 7)
    const nexus = putNexus(s, 2, true)
    const payable = sokuPayableInstanceIds(s, "p1", "soku")
    assert(payable.has(host.instanceId), "自分のスピリットが【神速】の支払い元になる")
    assert(payable.has(nexus.instanceId), "このネクサス自身も【神速】の支払い元になる")

    // リザーブは維持コア分だけ残し、召喚コスト5はホストの上のコアで払う
    s.players.p1.reserve = 1
    const err = act(s, "p1", {
        type: "summon", mode: { kind: "soku" },
        handIndex: 0,
        paySources: [{ instanceId: host.instanceId, count: 5 }],
    })
    assert(err === null, `フィールドのコアで【神速】召喚のコストを払える（実際: ${String(err)}）`)
    assert(host.cores === 2, `ホストのコアが5個減る（実際: ${host.cores}）`)
    assert(s.players.p1.field.spirits.some((i) => i.cardId === SOKU), "ウスバカゲロウが場に出る")
}

console.log("=== 2. 動かない場面（Lv2だがソウルコアが乗っていない） ===")
{
    const s = game("case2")
    const host = putSpirit(s, VANILLA, 7)
    putNexus(s, 2, false)
    s.players.p1.soulCore = { zone: "reserve" }
    assert(!sokuPayableInstanceIds(s, "p1", "soku").has(host.instanceId), "ソウルコアが乗っていなければフィールドは支払い元にならない")

    s.players.p1.reserve = 1
    const err = act(s, "p1", {
        type: "summon", mode: { kind: "soku" },
        handIndex: 0,
        paySources: [{ instanceId: host.instanceId, count: 5 }],
    })
    assert(err !== null, "フィールドのコアでは【神速】召喚のコストを払えない")
    assert(host.cores === 7, "フィールドのコアは減らない")
    assert(s.players.p1.hand.length === 1, "手札は残る")
}

console.log("=== 3. 動かない場面（Lv1でソウルコアが乗っている） ===")
{
    const s = game("case3")
    const host = putSpirit(s, VANILLA, 7)
    putNexus(s, 1, true)
    assert(!sokuPayableInstanceIds(s, "p1", "soku").has(host.instanceId), "Lv1ではフィールドは支払い元にならない")
}

console.log("=== 4. 動かない場面（相手のアタックステップ） ===")
{
    const s = game("case4")
    const host = putSpirit(s, VANILLA, 7)
    putNexus(s, 2, true)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p1"
    assert(!sokuPayableInstanceIds(s, "p1", "soku").has(host.instanceId), "相手のアタックステップではフィールドは支払い元にならない")
}


console.log("=== 5. 089-1 動く場面（相手のアタックでライフが2個減り、2枚ドローする） ===")
{
    const s = game("case5")
    putNexus(s, 0, false) // Lv1
    const attacker = createInstance(DOUBLE, s.turn, 1)
    s.players.p2.field.spirits.push(attacker)
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.isFlashTiming = false
    s.priorityPlayer = "p2"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタック宣言できる")
    const handBefore = s.players.p1.hand.length
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受けられる")
    assert(s.players.p1.life === 3, "ライフは2個減る")
    assert(s.players.p1.hand.length === handBefore + 2, "減ったライフ2個につき2枚ドローする")
}

console.log("=== 6. 089-1 動く場面（相手のアタックステップに自分の効果でライフが減っても引く） ===")
{
    const s = game("case6")
    putNexus(s, 0, false) // Lv1
    s.turnPlayer = "p2"
    s.phase = "attack"
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "removeCores", from: ["life"], side: "own", count: 2, to: "reserve" })
    assert(s.players.p1.life === 3, "自分のライフが2個減る")
    assert(s.players.p1.hand.length === handBefore + 2, "原因を問わず減った数だけドローする")
}

console.log("=== 7. 089-1 動かない場面（相手のメインステップにライフが減っても引かない） ===")
{
    const s = game("case7")
    putNexus(s, 0, false) // Lv1
    const attacker = createInstance(DOUBLE, s.turn, 1)
    s.players.p2.field.spirits.push(attacker)
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p2"
    s.phase = "main"
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", attacker, { type: "lifeCrush", dest: "reserve", count: 2 })
    assert(s.players.p1.life === 3, "ライフは2個減る")
    assert(s.players.p1.hand.length === handBefore, "メインステップではドローしない")
}


console.log("=== 8. 036-1 動く場面（自分のスピリット2体以上で召喚し、2体に1個ずつ置いて相手1体を疲労させる） ===")
{
    const s = game("case8")
    s.phase = "main"
    s.isFlashTiming = false
    const ally = putSpirit(s, VANILLA, 1)
    const foe = createInstance(VANILLA, s.turn, 1)
    s.players.p2.field.spirits.push(foe)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [BEKKOU]
    s.players.p1.reserve = 20
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ベッコウを召喚できる")
    const bekkou = s.players.p1.field.spirits.find((i) => i.cardId === BEKKOU)!
    assert(ally.cores === 2, `味方にコア1個が置かれる（実際: ${ally.cores}）`)
    assert(bekkou.cores === 2, `ベッコウ自身にもコア1個が置かれる（維持1＋1、実際: ${bekkou.cores}）`)
    assert(foe.isRested, "相手のスピリット1体が疲労する")
}

console.log("=== 9. 036-1 動かない場面（自分のスピリットがベッコウ自身だけではコストを払えない） ===")
{
    const s = game("case9")
    s.phase = "main"
    s.isFlashTiming = false
    const foe = createInstance(VANILLA, s.turn, 1)
    s.players.p2.field.spirits.push(foe)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [BEKKOU]
    s.players.p1.reserve = 20
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ベッコウを召喚できる")
    const bekkou = s.players.p1.field.spirits.find((i) => i.cardId === BEKKOU)!
    assert(s.pendingChoice === null, "確認は出ない")
    assert(bekkou.cores === 1, `コアは置かれない（維持1のまま、実際: ${bekkou.cores}）`)
    assert(!foe.isRested, "相手のスピリットは疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part1372）")
