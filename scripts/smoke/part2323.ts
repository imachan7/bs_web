// smoke パート2323（CB09-X01・CB10-009 の【ハイパークロックアップ】：フラッシュ効果の代価。docs/design/REST_PARTS_gw7.md G7-1・G7-2）
import { assert, getCard, giveTimed, handleAction, putOnField, refreshLevelAsOverrides } from "./helpers"
import type { CardInstance, GameState } from "./helpers"
import { canAwaken, flashUseDenial } from "../../shared/rules"
import { flashUseTaxDue } from "../../shared/rules/flashUseTax"
import { checkHandFlashTimingError } from "../../shared/magicTiming"
import { FLASH_ACTIONS, AWAKEN, ACTIVATED, DRAW, VAN, attackToFlash, game } from "./flashActions"

const KABUTO = "CB09-X01"
const GATACK = "CB10-009"
const GRANDWALKER = "BS44-X09"

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(KABUTO).name === "仮面ライダーカブト ハイパーフォーム" && getCard(GATACK).name === "仮面ライダーガタック ハイパーフォーム", "カード名")
assert(getCard(GRANDWALKER).name.startsWith("創界神"), "創界神ネクサス")

// p1 がアタックし、p2 の tax 持ちがブロックした後の p1 のフラッシュまで進める
function toTaxedFlash(s: GameState, attacker: CardInstance, tax: string = KABUTO): CardInstance {
    const wall = putOnField(s, "p2", tax, 3)
    attackToFlash(s, attacker)
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: wall.instanceId }) === null, "ブロック")
    if (s.priorityPlayer === "p2") assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(s.isFlashTiming && s.priorityPlayer === "p1" && !s.pendingChoice, "p1 のフラッシュ")
    return wall
}

// 使えるコアを、場の個体に維持ぶんだけ残して無くす
function drain(s: GameState): void {
    s.players.p1.reserve = 0
    s.players.p1.soulCore = null
    for (const i of [...s.players.p1.field.spirits, ...s.players.p1.field.nexuses]) i.cores = 0
}

console.log("=== 1. 全入口：払えば通る／払えなければ断る（Q13785・Q13831） ===")
for (const scenarios of Object.values(FLASH_ACTIONS)) {
    for (const [name, build] of Object.entries(scenarios ?? {})) {
        for (const tax of ["cores", "exhaust"] as const) {
            for (const payable of [true, false]) {
                const s = game(`${name}-${tax}-${payable}`)
                const { attacker, action } = build(s)
                const first = attacker ?? putOnField(s, "p1", VAN, 1)
                const spare = putOnField(s, "p1", VAN, 2)
                if (tax === "cores") toTaxedFlash(s, first)
                else {
                    giveTimed(s, putOnField(s, "p2", VAN, 1), { type: "flashUseTax", tax: { type: "exhaustOwnSpirit" } }, "turn", "p2")
                    attackToFlash(s, first)
                }
                assert(flashUseTaxDue(s, "p1") !== null, `${name}/${tax}：代価が掛かっている`)
                if (!payable) {
                    if (tax === "cores") drain(s)
                    else for (const i of s.players.p1.field.spirits) i.isRested = true
                    assert(handleAction(s, "p1", action()) !== null, `${name}/${tax}：払えなければ断る`)
                    assert(flashUseDenial(s, "p1") !== null, `${name}/${tax}：ボタンの判定も断る`)
                    continue
                }
                const err = handleAction(s, "p1", action())
                assert(err === null, `${name}/${tax}：払えば通る（${err}）`)
                if (tax === "cores") assert(s.log.some((l) => l.includes("3コストを余分に支払った")), `${name}：3コスト余分に払った`)
                else assert(s.players.p1.field.spirits.some((i) => i.isRested && i.instanceId !== first.instanceId) || !s.players.p1.field.spirits.includes(spare), `${name}：1体疲労した`)
            }
        }
    }
}

console.log("=== 2. 代価はアタック／ブロックしている間だけ。Lv1では掛からない。掛けた側には掛からない ===")
{
    const s = game("off")
    const k = putOnField(s, "p2", KABUTO, 3)
    attackToFlash(s, putOnField(s, "p1", VAN, 1))
    assert(flashUseTaxDue(s, "p1") === null, "バトルしていない間は掛からない")
    assert(flashUseTaxDue(s, "p2") === null, "掛けた側")
    const low = game("lv1")
    const wall = putOnField(low, "p2", KABUTO, 1)
    attackToFlash(low, putOnField(low, "p1", VAN, 1))
    ;(low.battle as { blockerInstanceId: string | null }).blockerInstanceId = wall.instanceId
    assert(flashUseTaxDue(low, "p1") === null, "Lv1")
    wall.cores = 3
    refreshLevelAsOverrides(low)
    assert(flashUseTaxDue(low, "p1")?.cores === 3 && k.cores === 3, "Lv2")
}

console.log("=== 3. 対話：やめると何も起きない／払うと元の操作が続く／払い方が通らなければ待ちが残る（Q27868） ===")
for (const source of [KABUTO, GATACK]) {
    const s = game(`ask-${source}`)
    s.players.p1.hand = [DRAW]
    toTaxedFlash(s, putOnField(s, "p1", VAN, 1), source)
    s.interactiveTargets = true
    const cast = { type: "castMagic" as const, handIndex: 0, timing: "flash" as const }
    const snapshot = JSON.stringify([s.players.p1.reserve, s.players.p1.trashCores, s.players.p1.hand])
    assert(handleAction(s, "p1", cast) === null && s.pendingChoice?.effectCostPay?.need === 3, "支払いを聞く")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null && s.pendingChoice === null, "やめる")
    assert(JSON.stringify([s.players.p1.reserve, s.players.p1.trashCores, s.players.p1.hand]) === snapshot, "何も減らない")
    assert(handleAction(s, "p1", cast) === null, "もう一度宣言")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "支払う" }) === null, "支払う")
    assert(s.log.some((l) => l.includes("ダブルドローを使用した")) && !s.players.p1.hand.includes(DRAW) && s.players.p1.trashCores >= 6, "代価のあとマジックが解決した")
}
for (const [cores, ok] of [[3, false], [4, true]] as const) {
    const s = game(`keep-${cores}`)
    const act = putOnField(s, "p1", ACTIVATED, 1)
    toTaxedFlash(s, putOnField(s, "p1", VAN, 1))
    drain(s)
    act.cores = cores
    s.interactiveTargets = true
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: act.instanceId, effectId: `${ACTIVATED}-e2` })
    assert((err === null) === ok, `発生源が消滅する払い方しか無ければ宣言できない（${cores}個：${err}）`)
    if (!ok) assert(act.cores === cores && !s.pendingChoice, "コアはそのまま")
}
{
    const s = game("reject")
    const act = putOnField(s, "p1", ACTIVATED, 3)
    toTaxedFlash(s, putOnField(s, "p1", VAN, 1))
    s.interactiveTargets = true
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: act.instanceId, effectId: `${ACTIVATED}-e2` }) === null, "宣言")
    const err = handleAction(s, "p1", { type: "resolveChoice", option: "支払う", paySources: [{ instanceId: act.instanceId, count: 3 }] })
    assert(err !== null && s.pendingChoice !== null && act.cores === 3, `通らない払い方は断って待ちを残す（${err}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "支払う" }) === null && act.isRested, "おまかせで払うと起動する")
}

console.log("=== 4. 【覚醒】は続けて移す間は最初の1回だけ ===")
{
    const s = game("awaken")
    const a = putOnField(s, "p1", AWAKEN, 1)
    const from = putOnField(s, "p1", VAN, 5)
    toTaxedFlash(s, putOnField(s, "p1", VAN, 1))
    const move = { type: "awaken" as const, instanceId: a.instanceId, fromInstanceId: from.instanceId, count: 1 }
    s.players.p1.reserve = 3
    s.players.p1.soulCore = null
    assert(handleAction(s, "p1", move) === null && s.players.p1.reserve === 0, "1回目は払う")
    assert(canAwaken(s, "p1", a), "続けて移すボタンは出る")
    from.cores = 2
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手のパス")
    assert(handleAction(s, "p1", move) === null && s.players.p1.trashCores === 3, "2回目は払わない")
    assert(handleAction(s, "p2", { type: "pass" }) === null && handleAction(s, "p1", { type: "pass" }) === null, "自分のパス")
    assert(s.awakenTaxPaidFor === undefined, "別の操作を挟んだら次は改めて払う")
}

console.log("=== 5. 創界神ネクサスのコアでは払えない（Q13790） ===")
{
    const s = game("grandwalker")
    s.players.p1.hand = [DRAW]
    const god = putOnField(s, "p1", GRANDWALKER, 5)
    toTaxedFlash(s, putOnField(s, "p1", VAN, 1))
    drain(s)
    god.cores = 5
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null && god.cores === 5, "創界神のコアは使えない")
    assert(checkHandFlashTimingError(s, "p1") !== null, "手札のカードのボタンも出ない")
    s.players.p1.reserve = 10
    s.interactiveTargets = true
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "宣言")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "支払う", paySources: [{ instanceId: god.instanceId, count: 3 }] }) !== null && god.cores === 5, "指定しても創界神からは払えない")
}

console.log("=== 6. CB09-X01：【チェンジ】で破壊して入れ替わり、そのまま代価が掛かる（Q13791）。ブロックされない ===")
{
    const s = game("change")
    const a = putOnField(s, "p1", "BS01-X01", 3)
    const foe = putOnField(s, "p2", VAN, 1)
    const rest = putOnField(s, "p2", VAN, 1)
    s.players.p1.hand = [KABUTO]
    assert(getCard("BS01-X01").cost >= 5 && getCard("BS01-X01").colors.join() === "red", "入れ替え元")
    attackToFlash(s, a)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: `${KABUTO}-e1` }) === null, "チェンジ")
    const kabuto = s.players.p1.field.spirits.find((x) => x.cardId === KABUTO)
    assert(kabuto !== undefined && s.players.p2.field.spirits.length === 1, "1体破壊して入れ替わった")
    assert(flashUseTaxDue(s, "p2")?.cores === 3, "相手は3コスト余分に払う")
    while (s.isFlashTiming) assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "パス")
    const blocker = s.players.p2.field.spirits.find((x) => x === foe || x === rest)!
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "ブロックされない")
}

console.log("=== 7. CB10-009：相手による自分のスピリット破壊後バースト（2枚ドローして召喚） ===")
{
    const s = game("burst")
    s.players.p1.burst = GATACK
    s.players.p1.burstSet = true
    s.players.p1.hand = []
    const victim = putOnField(s, "p1", VAN, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const big = putOnField(s, "p2", KABUTO, 5)
    assert(handleAction(s, "p2", { type: "attack", instanceId: big.instanceId }) === null, "p2 のアタック")
    s.battle && ((s.battle as { blockerInstanceId: string | null }).blockerInstanceId = victim.instanceId)
    while (s.isFlashTiming && !s.pendingChoice) assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "パス")
    assert(s.players.p1.hand.length === 2 && s.players.p1.field.spirits.some((x) => x.cardId === GATACK), "2枚引いて召喚した")
}

console.log("すべてのチェックに合格しました 🎉（part2323）")
