// smoke パート1414（BS33 u02：一騎打一式・無限刃の保持・コストで絞る召喚禁止・シンボル指定の拡張。#1232）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    enableSoulCore,
    fireStepTriggers,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { moveSoulCore, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"
import { summonDenial } from "../../server/src/logic/summonGate"
import { validateSummon } from "../../server/src/logic/RuleValidator"
import { cantSummonByCostDenial } from "../../shared/cost"
import { instanceSymbolColors, instanceSymbolCount } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// 場面用カード（BP・耐性・種別だけを変えたもの）
function fixture(id: string, patch: Record<string, unknown>): void {
    const base = getCard(VANILLA)
    CARD_DB.set(id, { ...base, cardId: id, name: `場面用${id}`, effects: [], ...patch } as never)
}
const spiritBp = (bp: number) => ({ levels: [{ level: 1, cores: 1, bp }], symbol: ["red"], colors: ["red"], cost: 3, reduction: [] })
fixture("TEST1414-BP3000", spiritBp(3000))
fixture("TEST1414-BP4000", spiritBp(4000))
fixture("TEST1414-BP9000", spiritBp(9000))
fixture("TEST1414-BP12000", spiritBp(12000))
fixture("TEST1414-HEAVY", { ...spiritBp(1000), effects: [{ id: "TEST1414-HEAVY-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["red"] }] })
fixture("TEST1414-IMMUNE", { ...spiritBp(1000), effects: [{ id: "TEST1414-IMMUNE-e1", kind: "immunityGrant", levels: [1], target: "self", against: "destroy", by: "opponent" }] })
fixture("TEST1414-ULT", { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 1000 }], symbol: ["ultimate"], colors: ["red"], cost: 4, reduction: [] })
fixture("TEST1414-BYOPPEFF", { type: "nexus", levels: [{ level: 1, cores: 0, bp: 0 }], effects: [{ id: "TEST1414-BYOPPEFF-e1", kind: "fieldEvent", event: "ownSpiritDestroyed", levels: [1], byOpponentEffectOnly: true, action: { type: "draw", count: 1 } }] })
fixture("TEST1414-BYOPP", { type: "nexus", levels: [{ level: 1, cores: 0, bp: 0 }], effects: [{ id: "TEST1414-BYOPP-e1", kind: "fieldEvent", event: "ownSpiritDestroyed", levels: [1], byOpponentOnly: true, action: { type: "draw", count: 1 } }] })
fixture("TEST1414-TRASHCOST", { ...spiritBp(1000), cost: 6, effects: [{ id: "TEST1414-TRASHCOST-e1", kind: "costMod", levels: null, mode: "set", scope: "self", zones: ["trash"], setTo: 3 }] })
fixture("TEST1414-COST4BRAVE", { ...spiritBp(1000), type: "brave", cost: 4 })
fixture("TEST1414-COST5", { ...spiritBp(1000), cost: 5 })
fixture("TEST1414-MUGENBA", { levels: [{ level: 1, cores: 1, bp: 1000 }, { level: 2, cores: 3, bp: 3000 }], effects: [{ id: "TEST1414-MUGENBA-e1", kind: "triggered", keyword: "mugenba", trigger: "onAttack", levels: [2], optional: false, action: { type: "draw", count: 1 } }] })
fixture("TEST1414-SAMURAI", { name: "サムライ・ドラゴン・テスト", cost: 5, reduction: ["red", "red", "red"], levels: [{ level: 1, cores: 1, bp: 1000 }] })
fixture("TEST1414-SAMURAIBRAVE", { name: "サムライ・ドラゴン・ブレイヴ", type: "brave", cost: 5, reduction: ["red", "red", "red"], levels: [{ level: 1, cores: 1, bp: 1000 }] })
fixture("TEST1414-PLAIN5", { name: "ただのスピリット", cost: 5, reduction: ["red", "red", "red"], levels: [{ level: 1, cores: 1, bp: 1000 }] })

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS33-004").name === "麗武将ヒョウジンドラゴン" && getCard("BS33-004").cost === 4, "004は麗武将ヒョウジンドラゴン（コスト4）")
    assert(getCard("BS33-007").name === "大刀武将ザンゲキドラゴン" && getCard("BS33-007").cost === 5, "007は大刀武将ザンゲキドラゴン（コスト5）")
    assert(getCard("BS33-009").name === "騎竜武将ガイシュウ" && getCard("BS33-009").cost === 7, "009は騎竜武将ガイシュウ（コスト7）")
    assert(getCard("BS33-060").name === "No.43 ベアーブック" && getCard("BS33-060").type === "nexus", "060はNo.43 ベアーブック（ネクサス）")
    assert(getCard("BS33-001").name === "ドラマル" && getCard("BS33-001").cost === 0, "001はドラマル（コスト0）")
    assert(getCard("BS33-005").name === "ムシャケラトプス" && getCard("BS33-005").effects.length === 0, "005はムシャケラトプス（効果なし）")
    assert(getCard("BS33-008").name === "陽天竜レンギョウ" && getCard("BS33-008").cost === 6, "008は陽天竜レンギョウ（コスト6）")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = interactive
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
    return inst
}
const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].includes(inst)
// 相手（p2）のスタートステップで一騎打を発揮させる
function opponentStart(s: GameState): void {
    s.turnPlayer = "p2"
    s.phase = "start"
    fireStepTriggers(s, "start")
}

console.log("=== F3 無限刃の保持はLvだけで判定し、ソウルコアなしでも成立する ===")
{
    const s = game("1414-mugenba")
    const lv2 = put(s, "p1", "TEST1414-MUGENBA", 3)
    const lv1 = put(s, "p1", "TEST1414-MUGENBA", 1)
    assert(!soulCoreOnInstance(s.players.p1, lv2.instanceId), "ソウルコアは置かれていない")
    assert(spiritHasKeyword(s, "p1", lv2, "mugenba"), "Lv2はソウルコアなしでも無限刃を持つ")
    assert(!spiritHasKeyword(s, "p1", lv1, "mugenba"), "Lv1は無限刃を持たない")
    const holder = put(s, "p1", "BS33-007", 1)
    assert(!spiritHasKeyword(s, "p1", holder, "ikkidachi"), "007はLv1では一騎打を持たない")
    holder.cores = 2
    refreshLevelAsOverrides(s)
    assert(spiritHasKeyword(s, "p1", holder, "ikkidachi"), "007はLv2で一騎打を持つ")
}

console.log("=== 004-1 動く：相手が指定し、低い方が破壊され、コスト4以下の召喚が禁じられる ===")
{
    const s = game("1414-004-win", true)
    const holder = put(s, "p1", "BS33-004", 1)
    holder.isRested = true
    const low = put(s, "p2", "TEST1414-BP3000", 1)
    low.isRested = true
    const high = put(s, "p2", "TEST1414-BP9000", 1)
    const heavy = put(s, "p2", "TEST1414-HEAVY", 1)
    const ult = put(s, "p2", "TEST1414-ULT", 1)
    opponentStart(s)
    assert(s.pendingChoice?.pid === "p2", "指定するのは相手（p2）")
    const cands = s.pendingChoice?.candidates ?? []
    assert(cands.includes(low.instanceId) && cands.includes(high.instanceId), "疲労状態のスピリットも指定できる")
    assert(!cands.includes(heavy.instanceId), "重装甲：赤のスピリットは指定できない（Q975）")
    assert(!cands.includes(ult.instanceId), "アルティメットは指定できない")
    assert(act(s, "p2", { type: "resolveChoice", instanceId: low.instanceId }) === null, "BP3000を指定する")
    assert(!onField(s, "p2", low), "BPが低い指定スピリットだけが破壊される")
    assert(onField(s, "p1", holder) && holder.isRested, "一騎打持ちは場に残り、疲労状態のまま（疲労しない）")
    assert(summonDenial(s, { pid: "p2", cardId: "BS33-004", from: "hand", cause: "normal" }) !== null, "コスト4スピリットは召喚できない")
    assert(summonDenial(s, { pid: "p2", cardId: "TEST1414-COST4BRAVE", from: "hand", cause: "normal" }) !== null, "コスト4ブレイヴは召喚できない")
    assert(summonDenial(s, { pid: "p2", cardId: "TEST1414-ULT", from: "hand", cause: "effect" }) !== null, "コスト4アルティメットは効果でも召喚できない")
    assert(summonDenial(s, { pid: "p2", cardId: "TEST1414-COST5", from: "hand", cause: "normal" }) === null, "コスト5は召喚できる")
    assert(summonDenial(s, { pid: "p1", cardId: "BS33-004", from: "hand", cause: "normal" }) === null, "禁止は相手だけに掛かる")
    // 現在のコストで判定する（Q5500・Q5501）
    assert(summonDenial(s, { pid: "p2", cardId: "TEST1414-TRASHCOST", from: "trash", cause: "effect" }) !== null, "トラッシュでコスト3として扱う印刷6は召喚できない（Q5500）")
    assert(summonDenial(s, { pid: "p2", cardId: "TEST1414-TRASHCOST", from: "hand", cause: "normal" }) === null, "手札では印刷6のまま召喚できる")
    assert(cantSummonByCostDenial(s, "p2", getCard("TEST1414-TRASHCOST"), "hand", 3) !== null, "召喚時に選んでコスト3にすることはできない（Q5501）")
    assert(cantSummonByCostDenial(s, "p2", getCard("TEST1414-TRASHCOST"), "hand", 5) === null, "コスト5になる選び方はできる（Q5501）")
}

console.log("=== 004-1 禁止中は紫煙獅子を3枚破棄してコスト3にできない（Q5501） ===")
{
    const s = game("1414-004-q5501")
    put(s, "p1", "BS33-004", 1)
    put(s, "p2", "TEST1414-BP3000", 1)
    opponentStart(s)
    s.phase = "main"
    s.players.p2.hand = ["BS33-019"]
    const mill = (n: number) => validateSummon(s, "p2", 0, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, n)
    assert(mill(3) !== null, "3枚破棄してコスト3にする召喚はできない")
    assert(mill(1) === null, `1枚破棄してコスト5にする召喚はできる（${mill(1) ?? "OK"}）`)
}

console.log("=== 004-1 動かない：同じBPは両方破壊され、追加効果は出ない ===")
{
    const s = game("1414-004-equal")
    const holder = put(s, "p1", "BS33-004", 1)
    const designated = put(s, "p2", "TEST1414-BP4000", 1)
    opponentStart(s)
    assert(!onField(s, "p1", holder) && !onField(s, "p2", designated), "同じBPは両方破壊される")
    assert(summonDenial(s, { pid: "p2", cardId: "BS33-004", from: "hand", cause: "normal" }) === null, "追加効果は発揮しない")
}

console.log("=== 004-1 動かない：持ち主だけ破壊。相手の効果による破壊にはならず、相手起因にはなる（Q972・Q974） ===")
{
    const s = game("1414-004-lose")
    put(s, "p1", "TEST1414-BYOPPEFF", 0)
    put(s, "p1", "TEST1414-BYOPP", 0)
    const holder = put(s, "p1", "BS33-004", 1)
    const designated = put(s, "p2", "TEST1414-BP9000", 1)
    opponentStart(s)
    assert(!onField(s, "p1", holder) && onField(s, "p2", designated), "BPが低い一騎打持ちだけが破壊される")
    assert(s.players.p1.hand.length === 1, "相手の効果による破壊の誘発は出ず、相手起因の誘発だけが出る")
    assert(summonDenial(s, { pid: "p2", cardId: "BS33-004", from: "hand", cause: "normal" }) === null, "追加効果は発揮しない")
}

console.log("=== 004-1 動かない：指定できる相手のスピリットがいない ===")
{
    const s = game("1414-004-none", true)
    const holder = put(s, "p1", "BS33-004", 1)
    put(s, "p2", "TEST1414-HEAVY", 1)
    put(s, "p2", "TEST1414-ULT", 1)
    opponentStart(s)
    assert(s.pendingChoice === null || s.pendingChoice === undefined, "指定の選択は出ない")
    assert(onField(s, "p1", holder), "何も起きない")
}

console.log("=== 004-1 相手の効果で破壊されないスピリットも、BPが低ければ破壊される（Q973） ===")
{
    const s = game("1414-004-immune")
    const holder = put(s, "p1", "BS33-004", 1)
    const designated = put(s, "p2", "TEST1414-IMMUNE", 1)
    opponentStart(s)
    assert(!onField(s, "p2", designated) && onField(s, "p1", holder), "破壊耐性があってもBP比べで破壊される")
    assert(summonDenial(s, { pid: "p2", cardId: "BS33-004", from: "hand", cause: "normal" }) !== null, "追加効果も発揮する")
}

console.log("=== 007-1 一騎打を持つ自分のスピリットすべてをBP+2000（2体） ===")
{
    const s = game("1414-007-aura")
    const self = put(s, "p1", "BS33-007", 2) // Lv2 BP6000
    const ally = put(s, "p1", "BS33-004", 1) // Lv1 BP4000
    const plain = put(s, "p1", VANILLA, 1)
    const enemy = put(s, "p2", "BS33-004", 1)
    assert(effectiveBp(s, "p1", self) === 8000, `007自身も+2000（実際: ${effectiveBp(s, "p1", self)}）`)
    assert(effectiveBp(s, "p1", ally) === 6000, `味方の一騎打持ちも+2000（実際: ${effectiveBp(s, "p1", ally)}）`)
    assert(effectiveBp(s, "p1", plain) === getCard(VANILLA).levels[0]!.bp, "一騎打を持たない味方は増えない")
    assert(effectiveBp(s, "p2", enemy) === 4000, "相手の一騎打持ちは増えない")
    const s2 = game("1414-007-aura-lv1")
    const lv1 = put(s2, "p1", "BS33-007", 1) // Lv1 BP4000、一騎打を持たない
    const ally2 = put(s2, "p1", "BS33-004", 1)
    assert(effectiveBp(s2, "p1", lv1) === 4000, "007はLv1では自分に掛からない")
    assert(effectiveBp(s2, "p1", ally2) === 6000, "007がLv1でも味方の一騎打持ちには掛かる")
}

console.log("=== 007-2 ライフ3以下なら相手のライフのコア1個を相手のリザーブへ ===")
{
    const s = game("1414-007-then")
    s.players.p1.life = 3
    put(s, "p1", "BS33-007", 2)
    put(s, "p2", "TEST1414-BP3000", 1)
    const reserveBefore = s.players.p2.reserve
    opponentStart(s)
    assert(s.players.p2.life === 4 && s.players.p2.reserve === reserveBefore + 2, "相手のライフのコア1個が相手のリザーブへ（破壊されたスピリットのコア戻りと合わせて+2）")
    const s2 = game("1414-007-then-life4")
    s2.players.p1.life = 4
    put(s2, "p1", "BS33-007", 2)
    put(s2, "p2", "TEST1414-BP3000", 1)
    opponentStart(s2)
    assert(s2.players.p2.life === 5, "ライフ4では何も起きない")
    const s3 = game("1414-007-lv1")
    s3.players.p1.life = 3
    const holder = put(s3, "p1", "BS33-007", 1) // Lv1は一騎打を持たない
    const designated = put(s3, "p2", "TEST1414-BP3000", 1)
    opponentStart(s3)
    assert(onField(s3, "p1", holder) && onField(s3, "p2", designated) && s3.players.p2.life === 5, "Lv1では一騎打自体が発揮しない")
}

console.log("=== 009-1 一騎打の間だけBP+5000し、指定したシンボルを相手すべてが失う ===")
{
    const s = game("1414-009", true)
    const holder = put(s, "p1", "BS33-009", 2) // Lv2 BP8000
    assert(effectiveBp(s, "p1", holder) === 8000, "一騎打の外ではBP8000のまま")
    const designated = put(s, "p2", "TEST1414-BP12000", 1)
    const other = put(s, "p2", "TEST1414-BP3000", 1)
    const ult = put(s, "p2", "TEST1414-ULT", 1)
    const own = put(s, "p1", "TEST1414-BP3000", 1)
    opponentStart(s)
    assert(act(s, "p2", { type: "resolveChoice", instanceId: designated.instanceId }) === null, "BP12000を指定する")
    const options = s.pendingChoice?.options ?? []
    assert(options.includes("赤") && options.includes("究極") && options.includes("神"), `究極・神も指定できる（${options.join("／")}）`)
    assert(act(s, "p1", { type: "resolveChoice", option: "赤" }) === null, "赤を指定する")
    assert(!onField(s, "p2", designated) && onField(s, "p1", holder), "一騎打の間の+5000でBP13000になり勝つ")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolColors(other).length === 0, "相手のスピリットは赤シンボルを失う")
    assert(instanceSymbolCount(ult) === 1, "究極シンボルは失わない")
    assert(instanceSymbolColors(own).includes("red"), "自分のスピリットは失わない")
    const late = put(s, "p2", "TEST1414-BP3000", 1)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolColors(late).length === 0, "後から出た相手のスピリットも失う")
}

console.log("=== 009-2 究極を指定すると相手のアルティメットが究極シンボルを失う ===")
{
    const s = game("1414-009-ult", true)
    put(s, "p1", "BS33-009", 2)
    const designated = put(s, "p2", "TEST1414-BP3000", 1)
    const ult = put(s, "p2", "TEST1414-ULT", 1)
    opponentStart(s)
    // 指定できるのはBP3000の1体だけなので、指定の選択は出ずにシンボル指定へ進む
    assert(act(s, "p1", { type: "resolveChoice", option: "究極" }) === null, "究極を指定する")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(ult) === 0, "相手のアルティメットは究極シンボルを失う")
}

console.log("=== 009-1 相手の一騎打で指定されても、Lv1でもBP+5000する ===")
{
    const s = game("1414-009-designated", true)
    const holder = put(s, "p2", "BS33-004", 1) // BP4000
    const nine = put(s, "p1", "BS33-009", 1) // Lv1 BP6000、一騎打の間+5000
    const plain = put(s, "p1", "TEST1414-BP3000", 1)
    s.turnPlayer = "p1"
    s.phase = "start"
    fireStepTriggers(s, "start")
    assert(s.pendingChoice?.pid === "p1", "指定するのは相手（p1）")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: nine.instanceId }) === null, "009を指定する")
    assert(!onField(s, "p2", holder) && onField(s, "p1", nine) && onField(s, "p1", plain), "BP11000として比べ、004だけが破壊される")
}

console.log("=== 060-1 一騎打持ちの召喚でトラッシュのコアをリザーブへ（ソウルコアは動かない） ===")
{
    const s = game("1414-060-1")
    put(s, "p1", "BS33-060", 0)
    s.players.p1.trashCores = 1
    s.players.p1.hand = ["BS33-004"]
    const reserveBefore = s.players.p1.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "004を召喚する")
    assert(s.players.p1.trashCores === 3 && s.players.p1.reserve === reserveBefore - 3, "トラッシュのコア1個がリザーブへ（コスト3はトラッシュへ、維持コア1と相殺）")
    const s2 = game("1414-060-1-soul")
    put(s2, "p1", "BS33-060", 0)
    moveSoulCore(s2.players.p1, { zone: "trash" })
    s2.players.p1.trashCores = 1 // ソウルコアだけ
    s2.players.p1.hand = ["BS33-004"]
    const reserve2 = s2.players.p1.reserve
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "004を召喚する")
    assert(soulCoreInTrash(s2.players.p1) && s2.players.p1.trashCores === 3, "ソウルコアは動かず、コストで増えた通常コアだけが戻る")
    assert(s2.players.p1.reserve === reserve2 - 3, "リザーブはコスト＋維持コア−戻り1個ぶん減る")
    const s3 = game("1414-060-1-lv1")
    put(s3, "p1", "BS33-060", 0)
    s3.players.p1.trashCores = 1
    s3.players.p1.hand = ["BS33-007"] // Lv1で出るので一騎打を持たない
    const reserve3 = s3.players.p1.reserve
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "007をLv1で召喚する")
    assert(s3.players.p1.reserve === reserve3 - 5, "一騎打を持つLvでなければ発揮しない（コスト4＋維持コア1）")
}

console.log("=== 060-2 フィールドにソウルコアがある間、一騎打持ちすべてをBP+3000（2体） ===")
{
    const s = game("1414-060-2")
    put(s, "p1", "BS33-060", 1) // Lv2
    const a = put(s, "p1", "BS33-004", 1, true) // ソウルコアを載せる
    const b = put(s, "p1", "BS33-009", 2)
    const plain = put(s, "p1", VANILLA, 1)
    assert(effectiveBp(s, "p1", a) === 7000, `004は+3000（実際: ${effectiveBp(s, "p1", a)}）`)
    assert(effectiveBp(s, "p1", b) === 11000, `009も+3000（実際: ${effectiveBp(s, "p1", b)}）`)
    assert(effectiveBp(s, "p1", plain) === getCard(VANILLA).levels[0]!.bp, "一騎打を持たない味方は増えない")
    const s2 = game("1414-060-2-reserve")
    put(s2, "p1", "BS33-060", 1)
    const a2 = put(s2, "p1", "BS33-004", 1) // ソウルコアはリザーブ
    assert(effectiveBp(s2, "p1", a2) === 4000, "ソウルコアがリザーブでは増えない")
    const s3 = game("1414-060-2-lv1")
    put(s3, "p1", "BS33-060", 0) // Lv1
    const a3 = put(s3, "p1", "BS33-004", 1, true)
    assert(effectiveBp(s3, "p1", a3) === 4000, "060がLv1では増えない")
}

console.log("=== 001-1 名前にサムライ・ドラゴンを含むスピリット召喚の軽減だけ赤シンボル+1 ===")
{
    const s = game("1414-001")
    put(s, "p1", "BS33-001", 1)
    assert(effectiveCost(s, "p1", getCard("TEST1414-SAMURAI")) === 3, `対象スピリットは赤シンボル2つぶん軽減（実際: ${effectiveCost(s, "p1", getCard("TEST1414-SAMURAI"))}）`)
    assert(effectiveCost(s, "p1", getCard("TEST1414-PLAIN5")) === 4, "名前が合わないスピリットは増えない")
    assert(effectiveCost(s, "p1", getCard("TEST1414-SAMURAIBRAVE")) === 4, "ブレイヴは増えない")
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard("TEST1414-SAMURAI")) === 4, "アタックステップでは増えない")
}

console.log("=== 008-2 覚醒でソウルコアが置かれたとき、BP20000以下を破壊する ===")
{
    const s = game("1414-008", true)
    s.phase = "attack"
    const self = put(s, "p1", "BS33-008", 4) // Lv2
    const carrier = put(s, "p1", VANILLA, 1, true)
    const target = put(s, "p2", "TEST1414-ULT", 1)
    put(s, "p2", "TEST1414-BP12000", 1)
    assert(act(s, "p1", { type: "attack", instanceId: self.instanceId }) === null, "008でアタックする")
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "awaken", instanceId: self.instanceId, fromInstanceId: carrier.instanceId, count: 2 }) === null, "覚醒でソウルコアごと移す")
    assert(soulCoreOnInstance(s.players.p1, self.instanceId), "ソウルコアが008に置かれた")
    assert(s.pendingChoice?.candidates?.includes(target.instanceId) === true, "アルティメットも破壊の候補になる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: target.instanceId }) === null, "アルティメットを破壊する")
    assert(!onField(s, "p2", target), "破壊された")
    const s2 = game("1414-008-manual")
    s2.phase = "attack"
    const self2 = put(s2, "p1", "BS33-008", 5) // Lv3
    const target2 = put(s2, "p2", "TEST1414-BP12000", 1)
    assert(act(s2, "p1", { type: "attack", instanceId: self2.instanceId }) === null, "008でアタックする")
    moveSoulCore(s2.players.p1, { zone: "instance", instanceId: self2.instanceId })
    refreshLevelAsOverrides(s2)
    assert(onField(s2, "p2", target2), "覚醒以外で置かれたソウルコアでは発揮しない")
}

console.log("=== 複数の一騎打はターンプレイヤーが順番を指定する（Q980） ===")
{
    const s = game("1414-order", true)
    put(s, "p1", "BS33-004", 1)
    put(s, "p1", "BS33-009", 2)
    put(s, "p2", "TEST1414-BP3000", 1)
    put(s, "p2", "TEST1414-BP9000", 1)
    opponentStart(s)
    assert(s.pendingChoice?.pid === "p2", "順番を指定するのはターンプレイヤー（p2）")
    assert((s.pendingChoice?.options?.length ?? 0) === 2, `一騎打2つぶんの順番を選ぶ（${s.pendingChoice?.prompt ?? ""}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1414）")
