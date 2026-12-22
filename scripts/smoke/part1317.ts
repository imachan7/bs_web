// smoke パート1317（BS30 u10：赤・紫の残り）
// X01-1/2・CP14X15-1/2/3/4・012-1/2・057-1/2/3・067-1/2・074-1/2/3・075-1/2・CP14X16-1/2/3/4
// X01-2 後半（指定したアルティメットにブロックされたときBP+15000）は
// condition.blockedByDirectedTarget＋battleOpponentMatches{kinds:["ultimate"]} で実装
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { countSymbols } from "../../shared/rules"

const X01 = "BS30-X01"
const HINOKO = "CP14-X15"
const COUNT = "BS30-012"
const SABIKU = "BS30-057"
const DETECTOR = "BS30-067"
const DARKMATTER = "BS30-074"
const NECRO = "BS30-075"
const DAVID = "CP14-X16"
const BASE = "BS01-002" // 赤・コスト1・バニラ

const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, effects: [], ...extra })
    return id
}
const KENSHI_SP = vanilla("TEST-U10-KENSHISP", 3, { family: ["剣使"], levels: [{ level: 1, cores: 1, bp: 4000 }] })
const RYUJIN_ULT = vanilla("TEST-U10-RYUJINULT", 5, {
    type: "ultimate", family: ["竜人"], levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
})
const KENSHI_ULT = vanilla("TEST-U10-KENSHIULT", 5, {
    type: "ultimate", family: ["剣使"], levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
})
const ULT4 = vanilla("TEST-U10-ULT4", 4, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 4000 }], symbol: ["ultimate"], reduction: [],
})
const ULT6 = vanilla("TEST-U10-ULT6", 6, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 6000 }], symbol: ["ultimate"], reduction: [],
})
const ULT8 = vanilla("TEST-U10-ULT8", 8, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: [],
})
const SP3 = vanilla("TEST-U10-SP3", 3, { levels: [{ level: 1, cores: 1, bp: 4000 }] })
const SP4 = vanilla("TEST-U10-SP4", 4, { levels: [{ level: 1, cores: 1, bp: 9000 }] })
const SP2 = vanilla("TEST-U10-SP2", 2, { levels: [{ level: 1, cores: 1, bp: 3000 }] })
const PURPLE_SP3 = vanilla("TEST-U10-PURPLESP3", 3, { colors: ["purple"], symbol: ["purple"], levels: [{ level: 1, cores: 1, bp: 4000 }] })
const PURPLE_MAGIC = vanilla("TEST-U10-PURPLEMAGIC", 2, { type: "magic", colors: ["purple"], symbol: [], levels: [] })
const PLAIN_BRAVE = vanilla("TEST-U10-BRAVE", 2, {
    type: "brave", family: ["剣刃"], levels: [{ level: 1, cores: 1, bp: 2000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 2000 }], symbol: [],
    braveCondition: { kind: ["spirit", "ultimate"], minCost: 1 },
})
const RED_BRAVE = vanilla("TEST-U10-REDBRAVE", 2, {
    type: "brave", family: ["剣刃"], levels: [{ level: 1, cores: 1, bp: 2000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 2000 }], symbol: [],
    braveCondition: { kind: ["spirit", "ultimate"], minCost: 1 },
})
// アタック時にBP4000以下の相手アルティメット1体を破壊するブレイヴ（指定先が場を離れる場面用）
const KILL_BRAVE = vanilla("TEST-U10-KILLBRAVE", 2, {
    type: "brave", family: ["剣刃"], levels: [{ level: 1, cores: 1, bp: 2000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 2000 }], symbol: [],
    braveCondition: { kind: ["spirit", "ultimate"], minCost: 1 },
    effects: [{ id: "TEST-U10-KILLBRAVE-e1", kind: "triggered", trigger: "onAttack", levels: [1], whileCombined: true, optional: false, action: { type: "destroy", count: 1, filter: { kinds: ["ultimate"], maxBp: 4000 } } }],
})
const UTRIG_ULT = vanilla("TEST-U10-UTRIG", 4, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
    effects: [{ id: "TEST-U10-UTRIG-e1", kind: "triggered", trigger: "onAttack", levels: [3], optional: false, action: { type: "uTrigger", count: 1, hit: [] } }],
})
// condition.blockedByDirectedTarget を単独（battleOpponentMatches なし）で書いた形でも
// 判定されることの確認用（#974 レビュー。分岐の中に判定があると単独条件が素通りする）
const DIRECTED_ONLY = vanilla("TEST-U10-DIRECTEDONLY", 3, {
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    effects: [
        { id: "TEST-U10-DIRECTEDONLY-e1", kind: "constraint", levels: [1], constraint: { type: "canDirectAttack", targetFilter: "any", includeUltimate: true } },
        { id: "TEST-U10-DIRECTEDONLY-e2", kind: "triggered", trigger: "onBlocked", heading: "attack", eventTarget: "ignore", levels: [1], optional: false, condition: { blockedByDirectedTarget: true }, action: { type: "timedEffect", content: [{ type: "bp", amount: 5000 }], duration: "battle", target: "self" } },
    ],
})

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p2.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some(
        (i) => i.instanceId === inst.instanceId,
    )
const fieldHas = (s: GameState, pid: PlayerId, cardId: string): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some(
        (i) => i.cardId === cardId,
    )

function answerPending(s: GameState, pid: PlayerId): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options) {
            const yes = pc.options.find((o) => /はい|する/.test(o) && !/しない/.test(o))
            act(s, pid, { type: "resolveChoice", option: yes ?? pc.options[0] ?? "" })
        } else if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            act(s, pid, idx === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", cardIndex: idx })
        } else if (pc.candidates && pc.candidates.length > 0) {
            act(s, pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            act(s, pid, { type: "resolveChoice" })
        }
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [X01, "剣神無双リューマン・ゴッドソード"], [HINOKO, "紅炎拳ヒノコナックル"],
        [COUNT, "ダークネス・カウント"], [SABIKU, "蛇星鞭サビク"], [DETECTOR, "双蛇の剣刃探知機"],
        [DARKMATTER, "ダークマター"], [NECRO, "ネクロブライト"], [DAVID, "悪魔刃デビッドシザー"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id}は${name}`)
}

console.log("=== X01-1 動く：アタック時1枚ドロー、バトル終了時に手札の剣使を無償召喚（ブロックされなくても） ===")
{
    const s = game("u10-x01-1")
    const x01 = put(s, "p1", X01, 1)
    s.players.p1.hand = [KENSHI_SP]
    const deckBefore = s.players.p1.deck.length
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01がアタックする")
    answerPending(s, "p1")
    assert(s.players.p1.deck.length === deckBefore - 1, "アタック時に1枚ドローする")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
    answerPending(s, "p1")
    assert(fieldHas(s, "p1", KENSHI_SP), "バトル終了時に手札の剣使スピリットを無償召喚する")
}
console.log("=== X01-1 動かない：剣使/竜人でないカードは召喚できない／バトルで破壊されたら召喚しない ===")
{
    const s = game("u10-x01-1-nofamily")
    const x01 = put(s, "p1", X01, 1)
    s.players.p1.hand = [SP3]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01がアタックする")
    answerPending(s, "p1")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
    answerPending(s, "p1")
    assert(!fieldHas(s, "p1", SP3), "剣使でも竜人でもないカードは召喚できない")
}
{
    const s = game("u10-x01-1-destroyed")
    const x01 = put(s, "p1", X01, 1) // BP4000
    const blocker = put(s, "p2", SP4, 1) // BP9000
    s.players.p1.hand = [KENSHI_SP]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01がアタックする")
    answerPending(s, "p1")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロックする")
    assert(act(s, "p2", { type: "pass" }) === null, "ブロック後パス（防御側）")
    assert(act(s, "p1", { type: "pass" }) === null, "ブロック後パス（攻撃側）")
    answerPending(s, "p1")
    assert(!onField(s, "p1", x01), "X01はバトルで破壊される")
    assert(!fieldHas(s, "p1", KENSHI_SP), "破壊されたらバトル終了時の召喚はない")
}

console.log("=== X01-2 動く：Lv2合体アタックで疲労状態の相手アルティメットを指定できる ===")
{
    const s = game("u10-x01-2")
    const x01 = put(s, "p1", X01, 3) // Lv2
    attachBrave(s, "p1", x01, createInstance(PLAIN_BRAVE, s.turn, 0))
    const ult = put(s, "p2", ULT4, 1)
    ult.isRested = true
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId, targetSpiritInstanceId: ult.instanceId }) === null,
        "疲労状態の相手アルティメットを指定してアタックできる")
}
console.log("=== X01-2 動かない：Lv1／未合体では指定できない ===")
{
    const s = game("u10-x01-2-lv1")
    const x01 = put(s, "p1", X01, 1) // Lv1
    attachBrave(s, "p1", x01, createInstance(PLAIN_BRAVE, s.turn, 0))
    const ult = put(s, "p2", ULT4, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId, targetSpiritInstanceId: ult.instanceId }) !== null,
        "Lv1では指定できない")
}
{
    const s = game("u10-x01-2-plain")
    const x01 = put(s, "p1", X01, 3) // Lv2・未合体
    const ult = put(s, "p2", ULT4, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId, targetSpiritInstanceId: ult.instanceId }) !== null,
        "合体していなければ指定できない")
}

console.log("=== X01-2 後半 動く：指定したアルティメットにブロックされたときBP+15000 ===")
{
    const s = game("u10-x01-2-directed-block")
    const x01 = put(s, "p1", X01, 3) // Lv2・BP5000
    attachBrave(s, "p1", x01, createInstance(PLAIN_BRAVE, s.turn, 0)) // 合体BP7000
    const ult = put(s, "p2", ULT4, 1)
    const before = effectiveBp(s, "p1", x01)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId, targetSpiritInstanceId: ult.instanceId }) === null,
        "相手アルティメットを指定してアタックする")
    assert(s.battle?.blockerInstanceId === ult.instanceId, "指定したアルティメットがブロックする")
    assert(effectiveBp(s, "p1", x01) === before + 15000, "指定したアルティメットにブロックされたのでBP+15000")
}
console.log("=== X01-2 後半 動かない：指定なしの通常アタックをアルティメットにブロックされても付かない ===")
{
    const s = game("u10-x01-2-normal-block")
    const x01 = put(s, "p1", X01, 3)
    attachBrave(s, "p1", x01, createInstance(PLAIN_BRAVE, s.turn, 0))
    const ult = put(s, "p2", ULT4, 1)
    const before = effectiveBp(s, "p1", x01)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "指定せず通常アタックする")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p2", { type: "block", instanceId: ult.instanceId }) === null, "相手アルティメットがブロックする")
    assert(effectiveBp(s, "p1", x01) === before, "指定していないのでBP+15000は付かない")
}
console.log("=== X01-2 後半 動かない：指定先が場を離れて通常アタックに戻った後にアルティメットにブロックされても付かない ===")
{
    const s = game("u10-x01-2-target-left")
    const x01 = put(s, "p1", X01, 3)
    attachBrave(s, "p1", x01, createInstance(KILL_BRAVE, s.turn, 0)) // アタック時に指定先（BP4000）を破壊する
    const target = put(s, "p2", ULT4, 1) // BP4000
    const other = put(s, "p2", ULT6, 1) // BP6000（破壊されない）
    const before = effectiveBp(s, "p1", x01)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: x01.instanceId, targetSpiritInstanceId: target.instanceId }) === null,
        "相手アルティメットを指定してアタックする")
    assert(!onField(s, "p2", target), "指定先はアタック時効果で場を離れる")
    assert(s.battle?.blockerInstanceId === null, "指定先がいないので通常のアタックに戻る")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p2", { type: "block", instanceId: other.instanceId }) === null, "別の相手アルティメットがブロックする")
    assert(effectiveBp(s, "p1", x01) === before, "指定先によるブロックではないのでBP+15000は付かない")
}
console.log("=== blockedByDirectedTarget 単独：指定先にブロックされたときだけ付く（通常ブロックでは付かない） ===")
{
    const s = game("u10-directed-only-directed")
    const atk = put(s, "p1", DIRECTED_ONLY, 1) // BP4000
    const target = put(s, "p2", SP3, 1)
    const before = effectiveBp(s, "p1", atk)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId, targetSpiritInstanceId: target.instanceId }) === null,
        "相手スピリットを指定してアタックする")
    assert(s.battle?.blockerInstanceId === target.instanceId, "指定したスピリットがブロックする")
    assert(effectiveBp(s, "p1", atk) === before + 5000, "単独条件でも指定先によるブロックでBP+5000")
}
{
    const s = game("u10-directed-only-normal")
    const atk = put(s, "p1", DIRECTED_ONLY, 1)
    const blocker = put(s, "p2", SP3, 1)
    const before = effectiveBp(s, "p1", atk)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "指定せず通常アタックする")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "相手スピリットがブロックする")
    assert(effectiveBp(s, "p1", atk) === before, "単独条件でも指定していないブロックではBP+5000は付かない")
}

console.log("=== CP14X15-1/CP14X16-1 動く：コスト7以下のアルティメットの召喚条件を無視（コスト8は不可） ===")
for (const brave of [HINOKO, DAVID]) {
    // BS24-065 アルティメット・ジガワスプ（コスト3・召喚条件：自分の緑スピリット1体以上）
    const s0 = game(`u10-${brave}-1-none`)
    s0.players.p1.hand = ["BS24-065"]
    assert(act(s0, "p1", { type: "summon", handIndex: 0 }) !== null, "ブレイヴがいなければ召喚条件を満たせず召喚できない")
    const s = game(`u10-${brave}-1`)
    put(s, "p1", brave, 1)
    s.players.p1.hand = ["BS24-065"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, `${brave} がいればコスト3アルティメットを条件無視で召喚できる`)
    // BS29-051 アルティメット・ベヒモス（コスト8・召喚条件：自分の黄スピリット1体以上）
    const s2 = game(`u10-${brave}-1-cost8`)
    put(s2, "p1", brave, 1)
    s2.players.p1.hand = ["BS29-051"] // コスト8・召喚条件：自分の黄スピリット1体以上
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "印刷コスト8のアルティメットは条件を無視できない")
}

console.log("=== CP14X15-2/CP14X16-2 合体条件：コスト3以上のスピリット/アルティメット ===")
for (const brave of [HINOKO, DAVID]) {
    const s = game(`u10-${brave}-2-ult`)
    const host = put(s, "p1", ULT4, 1)
    s.players.p1.hand = [brave]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        `${brave} はコスト4アルティメットに合体できる`)
    const s2 = game(`u10-${brave}-2-cost2`)
    const sp = put(s2, "p1", SP2, 1)
    s2.players.p1.hand = [brave]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: sp.instanceId }) !== null,
        `${brave} はコスト2スピリットに合体できない`)
}

console.log("=== CP14X15-3/CP14X16-3 動く：合体中、自分の極シンボルが赤/紫としても数えられる ===")
{
    const s = game("u10-cp14x15-3")
    const host = put(s, "p1", SP3, 1)
    put(s, "p1", ULT4, 1) // 極シンボル
    const before = countSymbols(s.players.p1, ["red"])
    attachBrave(s, "p1", host, createInstance(HINOKO, s.turn, 0))
    assert(countSymbols(s.players.p1, ["red"]) === before + 1, "合体中は極シンボルが赤としても数えられる")
}
{
    const s = game("u10-cp14x16-3")
    const host = put(s, "p1", SP3, 1)
    put(s, "p1", ULT4, 1)
    const before = countSymbols(s.players.p1, ["purple"])
    attachBrave(s, "p1", host, createInstance(DAVID, s.turn, 0))
    assert(countSymbols(s.players.p1, ["purple"]) === before + 1, "合体中は極シンボルが紫としても数えられる")
}

console.log("=== CP14X15-4 動く：アルティメット合体アタック時、BP5000以下の相手アルティメットを破壊 ===")
{
    const s = game("u10-cp14x15-4")
    const host = put(s, "p1", ULT4, 1)
    attachBrave(s, "p1", host, createInstance(HINOKO, s.turn, 0))
    const small = put(s, "p2", ULT4, 1) // BP4000
    const big = put(s, "p2", ULT6, 1) // BP6000
    const sp = put(s, "p2", SP3, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", small), "BP5000以下の相手アルティメットが破壊される")
    assert(onField(s, "p2", big), "BP6000の相手アルティメットは残る")
    assert(onField(s, "p2", sp), "相手スピリットは対象でない")
}
console.log("=== CP14X15-4 動かない：スピリット合体では発揮しない ===")
{
    const s = game("u10-cp14x15-4-sp")
    const host = put(s, "p1", SP3, 1)
    attachBrave(s, "p1", host, createInstance(HINOKO, s.turn, 0))
    const small = put(s, "p2", ULT4, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", small), "スピリット合体では破壊しない")
}

console.log("=== CP14X16-4 動く：アルティメット合体アタック時、トラッシュの紫スピリットカードを手札へ ===")
{
    const s = game("u10-cp14x16-4")
    const host = put(s, "p1", ULT4, 1)
    attachBrave(s, "p1", host, createInstance(DAVID, s.turn, 0))
    s.players.p1.trashCards = [PURPLE_SP3, PURPLE_MAGIC, SP3]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(s.players.p1.hand.includes(PURPLE_SP3), "紫のスピリットカードが手札に戻る")
    assert(!s.players.p1.hand.includes(PURPLE_MAGIC), "紫のマジックは戻らない")
    assert(!s.players.p1.hand.includes(SP3), "紫でないスピリットは戻らない")
}
console.log("=== CP14X16-4 動かない：スピリット合体では発揮しない ===")
{
    const s = game("u10-cp14x16-4-sp")
    const host = put(s, "p1", SP3, 1)
    attachBrave(s, "p1", host, createInstance(DAVID, s.turn, 0))
    s.players.p1.trashCards = [PURPLE_SP3]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(!s.players.p1.hand.includes(PURPLE_SP3), "スピリット合体では戻らない")
}

console.log("=== 012-1 動く：召喚時デッキ6枚破棄し、トラッシュの剣刃ブレイヴを好きなだけ無償召喚 ===")
{
    const s = game("u10-012-1")
    s.players.p1.deck = [SABIKU, BASE, BASE, BASE, BASE, BASE, ...Array.from({ length: 34 }, () => BASE)]
    s.players.p1.trashCards = [PLAIN_BRAVE, SP3]
    s.players.p1.hand = [COUNT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ダークネス・カウントを召喚する")
    answerPending(s, "p1")
    assert(s.players.p1.deck.length === 34, `デッキを6枚破棄する（残り ${s.players.p1.deck.length}）`)
    assert(fieldHas(s, "p1", SABIKU), "破棄した中の剣刃ブレイヴも召喚できる")
    assert(fieldHas(s, "p1", PLAIN_BRAVE), "トラッシュにあった剣刃ブレイヴも召喚できる")
    assert(!fieldHas(s, "p1", SP3), "ブレイヴでないカードは召喚しない")
}
console.log("=== 012-1 動く：召喚したブレイヴの『このブレイヴの召喚時』は発揮しない ===")
{
    const s = game("u10-012-1-skip")
    const opp = put(s, "p2", SP3, 1) // コスト3・コア1（サビクの召喚時が発揮すれば消滅する）
    s.players.p1.trashCards = [SABIKU]
    s.players.p1.hand = [COUNT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ダークネス・カウントを召喚する")
    answerPending(s, "p1")
    assert(fieldHas(s, "p1", SABIKU), "サビクが召喚される")
    assert(onField(s, "p2", opp) && opp.cores === 1, "サビクの召喚時効果は発揮しない（相手のコアは減らない）")
}

console.log("=== 012-2 動く：Lv2、剣使の自分のスピリットが相手のバトルで破壊されて1枚ドロー（自身も） ===")
{
    const s = game("u10-012-2")
    put(s, "p1", COUNT, 2) // Lv2
    const kenshi = put(s, "p1", KENSHI_SP, 1) // BP4000
    const attacker = put(s, "p2", SP4, 1) // BP9000
    const handBefore = s.players.p1.hand.length
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(act(s, "p1", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p2", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p1", { type: "block", instanceId: kenshi.instanceId }) === null, "剣使スピリットでブロックする")
    assert(act(s, "p1", { type: "pass" }) === null, "ブロック後パス（防御側）")
    assert(act(s, "p2", { type: "pass" }) === null, "ブロック後パス（攻撃側）")
    answerPending(s, "p1")
    assert(!onField(s, "p1", kenshi), "剣使スピリットが破壊される")
    assert(s.players.p1.hand.length === handBefore + 1, "1枚ドローする")
}
{
    const s = game("u10-012-2-self")
    const self = put(s, "p1", COUNT, 2) // Lv2・自身も剣使・BP7000
    const attacker = put(s, "p2", SP4, 1) // BP9000
    const handBefore = s.players.p1.hand.length
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(act(s, "p1", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p2", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p1", { type: "block", instanceId: self.instanceId }) === null, "自身でブロックする")
    assert(act(s, "p1", { type: "pass" }) === null, "ブロック後パス（防御側）")
    assert(act(s, "p2", { type: "pass" }) === null, "ブロック後パス（攻撃側）")
    answerPending(s, "p1")
    assert(!onField(s, "p1", self), "自身が破壊される")
    assert(s.players.p1.hand.length === handBefore + 1, "自身が破壊されても1枚ドローする（Q5204）")
}
console.log("=== 012-2 動かない：Lv1では引かない ===")
{
    const s = game("u10-012-2-lv1")
    put(s, "p1", COUNT, 1) // Lv1
    const kenshi = put(s, "p1", KENSHI_SP, 1)
    const attacker = put(s, "p2", SP4, 1)
    const handBefore = s.players.p1.hand.length
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(act(s, "p1", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p2", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p1", { type: "block", instanceId: kenshi.instanceId }) === null, "剣使スピリットでブロックする")
    assert(act(s, "p1", { type: "pass" }) === null, "ブロック後パス（防御側）")
    assert(act(s, "p2", { type: "pass" }) === null, "ブロック後パス（攻撃側）")
    answerPending(s, "p1")
    assert(s.players.p1.hand.length === handBefore, "Lv1ではドローしない")
}

console.log("=== 057-1 動く：ブレイヴ召喚時、コスト3以下の相手スピリット/アルティメットのコア1個をリザーブへ ===")
{
    const s = game("u10-057-1")
    const opp = put(s, "p2", SP3, 1)
    const opp4 = put(s, "p2", SP4, 1)
    s.players.p1.hand = [SABIKU]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "サビクをスピリット状態で召喚する")
    answerPending(s, "p1")
    assert(!onField(s, "p2", opp), "コスト3相手のコアがリザーブへ置かれ消滅する")
    assert(onField(s, "p2", opp4) && opp4.cores === 1, "コスト4相手は対象でない")
}
console.log("=== 057-3 動く：合体アタックで疲労状態の相手アルティメットを指定できる（回復状態は不可） ===")
{
    const s = game("u10-057-3")
    const host = put(s, "p1", SP3, 1)
    attachBrave(s, "p1", host, createInstance(SABIKU, s.turn, 0))
    const ult = put(s, "p2", ULT4, 1)
    ult.isRested = true
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId, targetSpiritInstanceId: ult.instanceId }) === null,
        "疲労状態の相手アルティメットを指定できる")
}
{
    const s = game("u10-057-3-recovered")
    const host = put(s, "p1", SP3, 1)
    attachBrave(s, "p1", host, createInstance(SABIKU, s.turn, 0))
    const ult = put(s, "p2", ULT4, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId, targetSpiritInstanceId: ult.instanceId }) !== null,
        "回復状態の相手は指定できない")
}

console.log("=== 067-1 動く：ドローステップ、ドローのかわりにトラッシュの紫カード1枚を手札へ（2つでも1枚） ===")
{
    const s = createGame("u10-067-1", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    put(s, "p1", DETECTOR, 0)
    put(s, "p1", DETECTOR, 0)
    s.players.p1.trashCards = [PURPLE_MAGIC, PURPLE_SP3]
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p1.hand = []
    s.interactiveTargets = true
    s.turnPlayer = "p2"
    s.phase = "main"
    assert(act(s, "p2", { type: "endTurn" }) === null, "相手がターンを終え、自分のドローステップへ")
    answerPending(s, "p1")
    const returned = [PURPLE_MAGIC, PURPLE_SP3].filter((id) => s.players.p1.hand.includes(id)).length
    assert(returned === 1, `紫のカードは1枚だけ手札に戻る（実際 ${returned}）`)
    assert(s.players.p1.deck.length === 40, `ドローは行わない（デッキ ${s.players.p1.deck.length}）`)
}
console.log("=== 067-1 動かない：トラッシュに紫が無ければ通常ドロー ===")
{
    const s = createGame("u10-067-1-none", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    put(s, "p1", DETECTOR, 0)
    s.players.p1.trashCards = [SP3]
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p1.hand = []
    s.interactiveTargets = true
    s.turnPlayer = "p2"
    s.phase = "main"
    assert(act(s, "p2", { type: "endTurn" }) === null, "相手がターンを終え、自分のドローステップへ")
    answerPending(s, "p1")
    assert(s.players.p1.deck.length === 39, `通常どおり1枚ドローする（デッキ ${s.players.p1.deck.length}）`)
    assert(!s.players.p1.hand.includes(SP3), "紫でないカードは戻らない")
}

console.log("=== 067-2 動く：Lv2フラッシュ、2枚オープン→剣刃の紫ブレイヴを手札へ、残りはデッキの下 ===")
{
    const s = game("u10-067-2")
    const detector = put(s, "p1", DETECTOR, 1) // Lv2
    const attacker = put(s, "p1", BASE, 1)
    s.players.p1.deck = [SABIKU, RED_BRAVE, ...Array.from({ length: 38 }, () => BASE)]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングを開く")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: detector.instanceId, effectId: "BS30-067-e2" }) === null,
        "フラッシュ効果を起動する")
    answerPending(s, "p1")
    assert(s.players.p1.hand.includes(SABIKU), "剣刃の紫ブレイヴが手札へ")
    assert(!s.players.p1.hand.includes(RED_BRAVE), "剣刃でも紫でないブレイヴは加えない")
    assert(detector.isRested === true, "自身が疲労する")
}
console.log("=== 067-2 動かない：Lv1では起動できない ===")
{
    const s = game("u10-067-2-lv1")
    const detector = put(s, "p1", DETECTOR, 0)
    const attacker = put(s, "p1", BASE, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: detector.instanceId, effectId: "BS30-067-e2" }) !== null,
        "Lv1では起動できない")
}

console.log("=== 074-3 動く：フラッシュで相手の合体ブレイヴ1つを破壊（合体アルティメットも） ===")
{
    const s = game("u10-074-3")
    const hostSp = put(s, "p2", SP3, 1)
    const braveSp = createInstance(PLAIN_BRAVE, s.turn, 0)
    attachBrave(s, "p2", hostSp, braveSp)
    const hostUlt = put(s, "p2", ULT4, 1)
    const braveUlt = createInstance(PLAIN_BRAVE, s.turn, 0)
    attachBrave(s, "p2", hostUlt, braveUlt)
    const attacker = put(s, "p1", BASE, 1)
    s.players.p1.hand = [DARKMATTER]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングを開く")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ダークマターをフラッシュで使う")
    answerPending(s, "p1")
    assert(s.players.p2.field.combinedBraves.length === 1, "合体ブレイヴ1つが破壊される")
    assert(onField(s, "p2", hostSp) && onField(s, "p2", hostUlt), "ホストは残る")
}

console.log("=== 075-2 動く：フラッシュでトラッシュのコスト3以下紫スピリットを無償召喚 ===")
{
    const s = game("u10-075-2")
    const attacker = put(s, "p1", BASE, 1)
    s.players.p1.trashCards = [PURPLE_SP3, SP4]
    s.players.p1.hand = [NECRO]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングを開く")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ネクロブライトをフラッシュで使う")
    answerPending(s, "p1")
    assert(fieldHas(s, "p1", PURPLE_SP3), "コスト3以下の紫スピリットが無償召喚される")
    assert(!fieldHas(s, "p1", SP4), "紫でないカードは召喚しない")
}

console.log("=== 074-1/2 動く：バーストでトラッシュの紫カードをデッキの上に戻して1枚ドロー、コストを払ってフラッシュで合体ブレイヴ破壊 ===")
{
    const s = game("u10-074-burst")
    s.players.p1.burst = DARKMATTER
    s.players.p1.burstSet = true
    const victim = put(s, "p1", PURPLE_SP3, 1) // BP3000・紫シンボル
    put(s, "p1", DETECTOR, 0) // 残る紫シンボル（フラッシュの軽減用）
    const oppSpirit = put(s, "p2", SP4, 1)
    const host = put(s, "p2", SP3, 1)
    const brave = createInstance(PLAIN_BRAVE, s.turn, 0)
    attachBrave(s, "p2", host, brave)
    s.players.p1.trashCards = [PURPLE_MAGIC, PURPLE_SP3, "BS30-075", SP3]
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p1.hand = []
    s.interactiveTargets = true
    resolveAction(s, "p2", oppSpirit, { type: "destroy", count: 1, filter: { maxBp: 4000, color: "purple" } })
    answerPending(s, "p2")
    answerPending(s, "p1")
    assert(!onField(s, "p1", victim), "自分の紫スピリットが相手の効果で破壊される")
    assert(!s.players.p1.trashCards.includes(PURPLE_MAGIC) && !s.players.p1.trashCards.includes("BS30-075"), "トラッシュの紫カードがデッキへ戻る")
    assert(s.players.p1.trashCards.includes(SP3), "紫でないカードはトラッシュに残る")
    assert(s.players.p1.hand.length === 1, `戻したあと1枚ドローする（手札 ${s.players.p1.hand.length}）`)
    assert(!onField(s, "p2", brave), "コストを払ったフラッシュで合体ブレイヴが破壊される")
}

console.log("=== 075-1 動く：トリガーカウンターで相手アルティメットのコア1個をリザーブへ、紫ヒットならガード ===")
{
    const s = game("u10-075-1")
    const ult = put(s, "p2", UTRIG_ULT, 1)
    s.players.p1.hand = [NECRO]
    s.players.p1.deck = [PURPLE_SP3, ...Array.from({ length: 39 }, () => BASE)] // 紫・コスト3＜4＝ヒット
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.interactiveTargets = true
    assert(act(s, "p2", { type: "attack", instanceId: ult.instanceId }) === null, "相手アルティメットがアタックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", ult) || ult.cores === 0, "相手アルティメットのコア1個がリザーブへ置かれる")
}

console.log("すべてのチェックに合格しました 🎉（part1317）")
