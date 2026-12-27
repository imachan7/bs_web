// smoke パート1557（異魔神ブレイヴ 3b：2体合体時の片方離脱・コア/Lv1コスト0・疲労しない・スピリット状態のアタック/ブロック不可・他ブレイヴ排他。Q563・Q564・Q567〜Q569・Q571・Q573・Q574・Q577・Q582・Q583・Q5617）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { attachBrave, detachBravesOnLeave } from "../../server/src/logic/brave"
import { exhaustSpirit } from "../../server/src/logic/state/exhaust"
import { createSummoned } from "../../server/src/logic/summonInstance"
import { stayOnFieldRevived } from "../../server/src/logic/revive"
import { validateAttack } from "../../server/src/logic/RuleValidator"
import { canBlock } from "../../shared/block"
import { canCombineBraveCount } from "../../shared/summon"
import { instCantAttack } from "../../shared/rules"

setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const NORMAL_BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（赤・通常ブレイヴ・Lv1維持1・合体条件コスト3以上）
const MULTI_HOST = "BS13-X01" // 光龍騎神サジット・アポロドラゴン（赤・コスト8・ブレイヴ2つまで合体可）

const TEST_IMAJIN = "TEST-IMAJIN-3B"
const TEST_IMAJIN_2 = "TEST-IMAJIN-3B-2"
const TEST_SUMMON_EXHAUST_NEXUS = "TEST-IMAJIN-3B-EXHAUST-NX"

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_IMAJIN, {
        ...base,
        cardId: TEST_IMAJIN,
        name: "テスト異魔神3b",
        type: "brave",
        colors: ["red"],
        cost: 4,
        reduction: [],
        symbol: ["red"],
        family: [], // 系統「異魔神」は見ず braveSlots の有無だけで判定する（Q29235）
        levels: [{ level: 1, cores: 0, bp: 5000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 5000 }],
        braveKind: "imajin", braveSlots: {
            left: { minCost: 1 },
            right: { minCost: 1 },
        },
        effects: [],
    } as never)
    CARD_DB.set(TEST_IMAJIN_2, {
        ...CARD_DB.get(TEST_IMAJIN)!,
        cardId: TEST_IMAJIN_2,
        name: "テスト異魔神3b-2",
    })
    CARD_DB.set(TEST_SUMMON_EXHAUST_NEXUS, {
        ...base,
        cardId: TEST_SUMMON_EXHAUST_NEXUS,
        name: "テスト疲労召喚ネクサス",
        type: "nexus",
        colors: ["green"],
        cost: 3,
        reduction: [],
        symbol: ["green"],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        effects: [
            {
                id: `${TEST_SUMMON_EXHAUST_NEXUS}-e1`,
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "summonExhausted", cardTypes: ["brave"], opponentOnly: true },
            },
        ],
    } as never)
}

registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(NORMAL_BRAVE).name === "砲凰竜フェニック・キャノン" && getCard(NORMAL_BRAVE).type === "brave", "NORMAL_BRAVEは通常ブレイヴ")
    assert(getCard(MULTI_HOST).name === "光龍騎神サジット・アポロドラゴン" && getCard(MULTI_HOST).cost === 8, "MULTI_HOSTはサジット・アポロドラゴン")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 2体合体中に片方が離れても確認を出さず継続（Q574・Q582・Q5617） ===")
{
    // 動く：2体合体中に片方を破壊しても残す確認は出ず、もう片方と合体継続
    const s = game("row1-destroy", true)
    const h1 = put(s, "p1", VANILLA, 1)
    const h2 = put(s, "p1", VANILLA, 1)
    const imajin = put(s, "p1", TEST_IMAJIN, 0)
    attachBrave(s, "p1", h1, imajin, { slot: "left" })
    attachBrave(s, "p1", h2, imajin, { slot: "right" })
    destroySpirit(s, "p1", h1.instanceId, "destroy")
    assert(s.pendingChoice === null, "2体合体中に片方が破壊されても残す確認を出さない")
    assert(s.players.p1.field.combinedBraves.some((b) => b.instanceId === imajin.instanceId), "異魔神はcombinedBravesに残る")
    assert((h2.braveRefs ?? []).some((r) => r.instanceId === imajin.instanceId && r.slot === "right"), "もう片方の合体元のブレイヴのまま")

    // 動く：noKeep（残せない）で片方が手札に戻っても異魔神は手札へ移らず継続（Q582・Q5617）
    const s2 = game("row1-nokeep", true)
    const a1 = put(s2, "p1", VANILLA, 1)
    const a2 = put(s2, "p1", VANILLA, 1)
    const im2 = put(s2, "p1", TEST_IMAJIN, 0)
    attachBrave(s2, "p1", a1, im2, { slot: "left" })
    attachBrave(s2, "p1", a2, im2, { slot: "right" })
    s2.players.p1.field.spirits = s2.players.p1.field.spirits.filter((x) => x.instanceId !== a1.instanceId)
    detachBravesOnLeave(s2, "p1", a1, false, "hand", true)
    assert(s2.pendingChoice === null, "noKeepでも2体合体中は選択を出さない")
    assert(!s2.players.p1.hand.includes(TEST_IMAJIN), "異魔神は手札へ移らない")
    assert((a2.braveRefs ?? []).some((r) => r.instanceId === im2.instanceId), "もう片方と合体継続")

    // 動かない：1体合体中にその合体元が破壊されれば残す確認が出る
    const s3 = game("row1-single", true)
    const only = put(s3, "p1", VANILLA, 1)
    const im3 = put(s3, "p1", TEST_IMAJIN, 0)
    attachBrave(s3, "p1", only, im3, { slot: "left" })
    destroySpirit(s3, "p1", only.instanceId, "destroy")
    assert(s3.pendingChoice?.braveKeep?.instanceId === im3.instanceId, "1体合体中なら通常どおり残す確認が出る")
}

console.log("=== 2. 合体中はコアを置かず、Lv1コスト0なら消滅しない（Q563・Q567） ===")
{
    // 動く：スピリット状態の異魔神（Lv1コスト0）はコア0でも消滅せず場に残る
    const s = game("row2-zero")
    const imajin = put(s, "p1", TEST_IMAJIN, 0)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === imajin.instanceId), "Lv1コスト0の異魔神はコア0で消滅しない")

    // 動く：合体中の異魔神には moveCore でコアを置けない
    const host = put(s, "p1", VANILLA, 1)
    attachBrave(s, "p1", host, imajin, { slot: "left" })
    const err = handleAction(s, "p1", { type: "moveCore", instanceId: imajin.instanceId, direction: "add" })
    assert(err !== null && imajin.cores === 0, "合体中の異魔神にはコアを置けない")

    // 動かない：Lv1コスト1の通常ブレイヴはコア0になると消滅する
    const s2 = game("row2-normal")
    const nb = put(s2, "p1", NORMAL_BRAVE, 1)
    const rmErr = handleAction(s2, "p1", { type: "moveCore", instanceId: nb.instanceId, direction: "remove", confirmDeplete: true })
    assert(rmErr === null, "通常ブレイヴのコア取り除きは受理される")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === nb.instanceId), "Lv1コスト1の通常ブレイヴはコア0で消滅する")
}

console.log("=== 3. 疲労しない／スピリット状態でアタック・ブロック不可（Q564・Q568・Q569・Q571・Q573・Q583） ===")
{
    // 動く：効果で疲労しない・疲労召喚でも回復・疲労状態で残すでも回復・疲労ホストから分離しても回復
    const s = game("row3-no-exhaust")
    const imajin = put(s, "p1", TEST_IMAJIN, 0)
    const exhausted = exhaustSpirit(s, "p1", imajin, { kind: "effect", source: { actorPid: "p2", sourceType: "magic", sourceColors: undefined, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "targeted", pierce: null } })
    assert(!exhausted && !imajin.isRested, "異魔神は効果で疲労しない（Q568）")

    const nx = createInstance(TEST_SUMMON_EXHAUST_NEXUS, s.turn, 0)
    s.players.p2.field.nexuses.push(nx)
    refreshLevelAsOverrides(s)
    const summonedImajin = createSummoned(s, "p1", TEST_IMAJIN, 0, "hand")
    assert(!summonedImajin.isRested, "疲労召喚の効果を受けても異魔神は回復状態で召喚される（Q573）")

    imajin.waiting = { kind: "destroy", event: "ev1" }
    stayOnFieldRevived(s, "p1", imajin, true)
    assert(!imajin.isRested, "疲労状態でフィールドに残す効果でも異魔神は回復状態で残る（Q583）")

    // 疲労状態のホストと合体しても異魔神は疲労せず、回復状態のもう1体にも疲労が移らない（Q569）
    const hRested = put(s, "p1", VANILLA, 1)
    const hFresh = put(s, "p1", VANILLA, 1)
    hRested.isRested = true
    attachBrave(s, "p1", hFresh, imajin, { slot: "left" })
    attachBrave(s, "p1", hRested, imajin, { slot: "right" })
    assert(!imajin.isRested && !hFresh.isRested && hRested.isRested, "合体しても異魔神は疲労せず回復ホストにも移らない（Q569）")

    // 動かない：通常ブレイヴは効果・疲労召喚・疲労残しで疲労する
    const nb = put(s, "p1", NORMAL_BRAVE, 1)
    assert(exhaustSpirit(s, "p1", nb, { kind: "effect", source: { actorPid: "p2", sourceType: "magic", sourceColors: undefined, sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "targeted", pierce: null } }) && nb.isRested, "通常ブレイヴは効果で疲労する")
    const summonedNormal = createSummoned(s, "p1", NORMAL_BRAVE, 1, "hand")
    assert(summonedNormal.isRested, "通常ブレイヴは疲労召喚の効果で疲労状態になる")
    nb.isRested = false
    nb.waiting = { kind: "destroy", event: "ev2" }
    stayOnFieldRevived(s, "p1", nb, true)
    assert(nb.isRested, "通常ブレイヴは疲労状態で残す効果で疲労状態になる")
}
{
    // 動く：スピリット状態でアタック・ブロック不可（効果打ち消しでも無効にならない。Q571）
    const s = game("row3-no-attack-block")
    const imajin = put(s, "p1", TEST_IMAJIN, 0)
    const oppAtk = put(s, "p2", VANILLA, 1)
    // 効果を打ち消す・ブロック禁止を無効にする状態を付けても不可
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "instance", instanceId: imajin.instanceId },
        until: "turn",
        content: [{ type: "effectsDisabled" }],
    })
    imajin.blockConstraintNegatedThisTurn = true
    s.phase = "attack"
    assert(instCantAttack(s, "p1", imajin), "スピリット状態の異魔神は共有判定 instCantAttack が true（画面と一致）")
    assert(validateAttack(s, "p1", imajin.instanceId) !== null, "スピリット状態の異魔神はアタックできない（Q571）")
    assert(canBlock(s, "p1", imajin, "p2", oppAtk) !== null, "スピリット状態の異魔神はブロックできない（Q571）")

    // 動かない：通常ブレイヴのスピリット状態と、異魔神合体中ホストはアタック・ブロックできる
    const nb = put(s, "p1", NORMAL_BRAVE, 1)
    assert(!instCantAttack(s, "p1", nb), "通常ブレイヴは instCantAttack が false")
    assert(validateAttack(s, "p1", nb.instanceId) === null, "通常ブレイヴはスピリット状態でアタックできる")
    assert(canBlock(s, "p1", nb, "p2", oppAtk) === null, "通常ブレイヴはスピリット状態でブロックできる")

    const host = put(s, "p1", VANILLA, 1)
    attachBrave(s, "p1", host, imajin, { slot: "left" })
    assert(!instCantAttack(s, "p1", host) && validateAttack(s, "p1", host.instanceId) === null, "異魔神と合体中のスピリットはアタックできる")
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(atkErr === null && host.isRested && !imajin.isRested, "合体スピリットがアタックしても異魔神自身は疲労しない（Q564）")
}

console.log("=== 4. 異魔神と合体しているスピリットは他のブレイヴと合体できない（Q577） ===")
{
    // 動く：複数合体可能スピリット（サジット・アポロドラゴン）でも異魔神合体中は通常・別異魔神と合体不可
    const s = game("row4-exclusive")
    const host = put(s, "p1", MULTI_HOST, 1)
    const im1 = put(s, "p1", TEST_IMAJIN, 0)
    const im2 = put(s, "p1", TEST_IMAJIN_2, 0)
    const nb = put(s, "p1", NORMAL_BRAVE, 1)
    attachBrave(s, "p1", host, im1, { slot: "left" })
    assert(!canCombineBraveCount(s, "p1", host, NORMAL_BRAVE), "異魔神合体中は通常ブレイヴと合体不可（Q577）")
    assert(!canCombineBraveCount(s, "p1", host, TEST_IMAJIN_2), "異魔神合体中は別異魔神とも合体不可（Q577）")
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: nb.instanceId, hostInstanceId: host.instanceId }) !== null, "combineBraveも拒否される")
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: im2.instanceId, hostInstanceId: host.instanceId }) !== null, "別異魔神のcombineBraveも拒否される")

    // 逆順：通常ブレイヴ合体済みの複数合体可能スピリットにも異魔神は合体不可
    const s2 = game("row4-reverse")
    const host2 = put(s2, "p1", MULTI_HOST, 1)
    const nb1 = put(s2, "p1", NORMAL_BRAVE, 1)
    const imReverse = put(s2, "p1", TEST_IMAJIN, 0)
    attachBrave(s2, "p1", host2, nb1, { slot: "single" })
    assert(!canCombineBraveCount(s2, "p1", host2, TEST_IMAJIN), "通常ブレイヴ合体中も異魔神とは合体不可（Q577）")
    assert(handleAction(s2, "p1", { type: "combineBrave", braveInstanceId: imReverse.instanceId, hostInstanceId: host2.instanceId }) !== null, "combineBraveも拒否される")

    // 動かない：通常ブレイヴ同士ならサジット・アポロドラゴンに2つ合体できる
    const nb2 = put(s2, "p1", NORMAL_BRAVE, 1)
    assert(canCombineBraveCount(s2, "p1", host2, NORMAL_BRAVE), "通常ブレイヴ同士なら2つ目も合体可")
    assert(handleAction(s2, "p1", { type: "combineBrave", braveInstanceId: nb2.instanceId, hostInstanceId: host2.instanceId }) === null, "通常ブレイヴ2つ目のcombineBraveが通る")
}

CARD_DB.delete(TEST_IMAJIN)
CARD_DB.delete(TEST_IMAJIN_2)
CARD_DB.delete(TEST_SUMMON_EXHAUST_NEXUS)

console.log("すべてのチェックに合格しました 🎉（part1558）")
