// smoke パート363（timedEffect の1体指定BP：旧bpBuffの単純形からの変換一致・可変量・battle寿命・
// 古代闘技場の発揮時抑止・対話選択・新設4カウンタの一致を確かめる。設計はHANDOFF.md§1参照）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { ALL_CARDS, clearBattle } from "../../server/src/logic/GameState"
import { countEffectCounter } from "../../server/src/logic/EffectModules"
import { countedAmount } from "../../server/src/logic/counted"
import { countAuraCounter } from "../../shared/rules"
import type { EffectAction } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ARENA = "BS04-086" // 古代闘技場（青・ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).type === "spirit", "VANILLAはコスト1のバニラスピリット")
    assert(getCard(ARENA).name === "古代闘技場" && getCard(ARENA).type === "nexus", "ARENAは古代闘技場（ネクサス）")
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 2. 可変：exhaustedEnemisで相手の疲労数に応じて増減 ===")
{
    const s = game("variable1")
    const self = put(s, "p1", VANILLA, 1)
    const target = put(s, "p1", VANILLA, 1)
    const e1 = put(s, "p2", VANILLA, 1)
    const e2 = put(s, "p2", VANILLA, 1)
    const before = effectiveBp(s, "p1", target)
    const action: EffectAction = {
        type: "timedEffect",
        content: [{ type: "bp", amount: 1000, amountCounter: "exhaustedEnemies" }],
        duration: "turn",
        side: "own",
    }
    resolveAction(s, "p1", self, action, target.instanceId)
    assert(effectiveBp(s, "p1", target) === before, "疲労0体なら+0")
    e1.isRested = true
    assert(effectiveBp(s, "p1", target) === before + 1000, "疲労1体になったら+1000（計算のたびに数え直す）")
    e2.isRested = true
    assert(effectiveBp(s, "p1", target) === before + 2000, "疲労2体になったら+2000")
}

console.log("=== 3. battle：clearBattleで戻る（固定・可変の両方） ===")
{
    const s = game("battle1")
    const self = put(s, "p1", VANILLA, 1)
    const fixedTarget = put(s, "p1", VANILLA, 1)
    const varTarget = put(s, "p1", VANILLA, 1)
    const enemy = put(s, "p2", VANILLA, 1)
    const beforeFixed = effectiveBp(s, "p1", fixedTarget)
    const beforeVar = effectiveBp(s, "p1", varTarget)
    resolveAction(s, "p1", self, { type: "timedEffect", content: [{ type: "bp", amount: 500 }], duration: "battle", side: "own" }, fixedTarget.instanceId)
    resolveAction(
        s,
        "p1",
        self,
        { type: "timedEffect", content: [{ type: "bp", amount: 500, amountCounter: "exhaustedEnemies" }], duration: "battle", side: "own" },
        varTarget.instanceId,
    )
    enemy.isRested = true
    assert(effectiveBp(s, "p1", fixedTarget) === beforeFixed + 500, "battle固定：即時+500")
    assert(effectiveBp(s, "p1", varTarget) === beforeVar + 500, "battle可変：疲労1体で+500")
    clearBattle(s)
    assert(effectiveBp(s, "p1", fixedTarget) === beforeFixed, "clearBattle後：固定は戻る")
    assert(effectiveBp(s, "p1", varTarget) === beforeVar, "clearBattle後：可変も戻る")
}

console.log("=== 4. 古代闘技場：発揮時だけ抑止を見る ===")
{
    // (a) 発揮時に抑止が効いていれば乗らない
    const sA = game("arena-a")
    putNexus(sA, "p2", ARENA, 0)
    sA.turnPlayer = "p2"
    sA.phase = "attack"
    const selfA = put(sA, "p1", VANILLA, 1)
    const targetA = put(sA, "p1", VANILLA, 1)
    const beforeA = effectiveBp(sA, "p1", targetA)
    resolveAction(sA, "p1", selfA, { type: "timedEffect", content: [{ type: "bp", amount: 1000 }], duration: "turn", side: "own" }, targetA.instanceId)
    assert(effectiveBp(sA, "p1", targetA) === beforeA, "抑止が効いている間はBP+が発揮されない")

    // (b) 発揮後に抑止が効き始めても残る
    const sB = game("arena-b")
    const selfB = put(sB, "p1", VANILLA, 1)
    const targetB = put(sB, "p1", VANILLA, 1)
    const beforeB = effectiveBp(sB, "p1", targetB)
    resolveAction(sB, "p1", selfB, { type: "timedEffect", content: [{ type: "bp", amount: 1000 }], duration: "turn", side: "own" }, targetB.instanceId)
    assert(effectiveBp(sB, "p1", targetB) === beforeB + 1000, "発揮した直後はBP+が乗る")
    putNexus(sB, "p2", ARENA, 0)
    sB.turnPlayer = "p2"
    sB.phase = "attack"
    assert(effectiveBp(sB, "p1", targetB) === beforeB + 1000, "発揮後に抑止が効き始めても、既に乗ったBP+は残る")
}

console.log('=== 5. 対話：side:"both"で候補2体以上ならpendingChoiceが立つ ===')
{
    const s = game("interactive1", true)
    const self = put(s, "p1", VANILLA, 1)
    const own = put(s, "p1", VANILLA, 1)
    const enemy = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", self, { type: "timedEffect", content: [{ type: "bp", amount: 1000 }], duration: "turn", side: "both" }, undefined)
    assert(s.pendingChoice !== null, "候補2体以上でpendingChoiceが立つ")
    // filter無指定なのでself/own/enemyの3体すべてが候補（旧bpBuffのanySideと同じくpickAnySideCandidatesはselfを除外しない）
    assert(s.pendingChoice?.candidates.length === 3, "self/own/enemyの3体が候補")
    const before = effectiveBp(s, "p1", enemy)
    act(s, "p1", { type: "resolveChoice", instanceId: enemy.instanceId })
    assert(s.pendingChoice === null, "選択で解消される")
    assert(effectiveBp(s, "p1", enemy) === before + 1000, "選んだ個体にBP+が乗る")
    void own
}

console.log("=== 6. 新設4カウンタがサーバーの既存の数え方と一致する ===")
{
    const s = game("counters1")
    const target = put(s, "p1", VANILLA, 1)
    put(s, "p1", VANILLA, 1)
    const e1 = put(s, "p2", VANILLA, 1)
    e1.isRested = true
    put(s, "p2", VANILLA, 1)
    const n1 = putNexus(s, "p1", ARENA, 0)
    n1.isRested = true
    putNexus(s, "p1", ARENA, 0)

    assert(
        countAuraCounter(s, "p1", "exhaustedEnemies", target) === countEffectCounter(s, "p1", "p2", null, "exhaustedEnemies", undefined),
        "exhaustedEnemies：AuraCounter版とEffectCounter版が一致",
    )
    assert(
        countAuraCounter(s, "p1", "ownRestedNexuses", target) === countEffectCounter(s, "p1", "p2", null, "ownRestedNexuses", undefined),
        "ownRestedNexuses：AuraCounter版とEffectCounter版が一致",
    )
    assert(
        countAuraCounter(s, "p1", "targetSymbols", target) === countedAmount(s, "p1", "p2", null, 1, "targetSymbols", undefined, undefined, target),
        "targetSymbols：AuraCounter版とcounted.ts版が一致",
    )
    assert(
        countAuraCounter(s, "p1", "targetSameFamilyOwn", target) === countedAmount(s, "p1", "p2", null, 1, "targetSameFamilyOwn", undefined, undefined, target),
        "targetSameFamilyOwn：AuraCounter版とcounted.ts版が一致",
    )
}

console.log("すべてのチェックに合格しました 🎉（part363）")
