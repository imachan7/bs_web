// smoke パート1319（BS30 u12：黄・青の残り）
// 062-1/2/3・063-1/2/3・069-1/2・080-1・081-1・CP14X19-1/2/3/4・051-1/2/3/4・052-1/2/3
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    effectiveCost,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"
import { destroySpirit } from "../../server/src/logic/removal"
import { countSymbols } from "../../shared/rules"

const SHEDAR = "BS30-062" // 天星刃シェダル
const VEGA = "BS30-063" // 星琴扇ベガ
const DETECTOR = "BS30-069" // 天翼の剣刃探知機
const BURN = "BS30-080" // エレメンタルバーン
const LOCK = "BS30-081" // フェザーロック
const SKYROD = "CP14-X19" // 聖天杖スカイロッド
const BURSTED = "BS30-051" // バーステッド
const RLYEH = "BS30-052" // ルルイエ・ゴレム
const ARCTURUS = "BS30-055" // 星盾剣アークトゥルス（剣刃・赤）
const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, effects: [], ...extra })
    return id
}
const SP2 = vanilla("TEST-U12-SP2", 2, { levels: [{ level: 1, cores: 1, bp: 2000 }] })
const SP3 = vanilla("TEST-U12-SP3", 3, { levels: [{ level: 1, cores: 1, bp: 3000 }] })
const SP4 = vanilla("TEST-U12-SP4", 4, { levels: [{ level: 1, cores: 1, bp: 4000 }] })
const BP8000 = vanilla("TEST-U12-BP8000", 4, { levels: [{ level: 1, cores: 1, bp: 8000 }] })
const COST0_SP = vanilla("TEST-U12-C0", 0, { levels: [{ level: 1, cores: 1, bp: 1000 }] })
const COST7 = vanilla("TEST-U12-COST7", 7) // Uトリガーのミス札
const ULT4 = vanilla("TEST-U12-ULT4", 4, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
})
const ULT_BP8000 = vanilla("TEST-U12-ULT8000", 6, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
})
const ULT_BP12000 = vanilla("TEST-U12-ULT12000", 6, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 12000 }], symbol: ["ultimate"], reduction: [],
})
// Lv1〜4 のスピリット（CP14X19-4 の Lv3 ブロック確認）
const SP_LV = vanilla("TEST-U12-SPLV", 4, {
    levels: [
        { level: 1, cores: 1, bp: 4000 }, { level: 2, cores: 2, bp: 6000 },
        { level: 3, cores: 3, bp: 8000 }, { level: 4, cores: 4, bp: 10000 },
    ],
})
// Lv3〜5 のアルティメット（CP14X19-4 の Lv5 ブロック確認）
const ULT_LV = vanilla("TEST-U12-ULTLV", 6, {
    type: "ultimate", symbol: ["ultimate"], reduction: [],
    levels: [{ level: 3, cores: 1, bp: 8000 }, { level: 4, cores: 2, bp: 10000 }, { level: 5, cores: 3, bp: 12000 }],
})
// 黄の軽減2つを持つアルティメット／スピリット（062-1 の軽減確認）
const YELLOW_ULT = vanilla("TEST-U12-YULT", 6, {
    type: "ultimate", colors: ["yellow"], levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: ["yellow", "yellow"],
})
const YELLOW_SP = vanilla("TEST-U12-YSP", 6, { colors: ["yellow"], levels: [{ level: 1, cores: 1, bp: 6000 }], reduction: ["yellow", "yellow"] })
// 自身BP+3000のオーラを持つスピリット（063-1 の効果喪失確認）
const AURA_SP = vanilla("TEST-U12-AURA", 3, {
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    effects: [{ id: "TEST-U12-AURA-e1", kind: "aura", levels: [1], aura: { type: "bp", target: "self", amount: 3000 } }],
})
// 系統「天霊」のアルティメット（081-1）
const TENREI_ULT = vanilla("TEST-U12-TENREI", 5, {
    type: "ultimate", family: ["天霊"], levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: [],
})
// 召喚条件つきアルティメット（CP14X19-1 用。コスト7と8）
const condUlt = (id: string, cost: number, extra: object = {}): string =>
    vanilla(id, cost, {
        type: "ultimate", levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: [],
        summonConditionText: "コスト5以上の自分のスピリット1体以上",
        summonCondition: { count: { ownSpirits: { cost: { min: 5 } } }, atLeast: 1 },
        ...extra,
    })
const COND_ULT7 = condUlt("TEST-U12-COND7", 7)
const COND_ULT8 = condUlt("TEST-U12-COND8", 8)
// 系統「異合」の召喚条件つきアルティメット（051-2 用）と、異合でないもの
const IKOU_COND_ULT = condUlt("TEST-U12-IKOUCOND", 5, { family: ["異合"] })
const PLAIN_COND_ULT = condUlt("TEST-U12-PLAINCOND", 5)
// 青／赤のアルティメット（051-3）
const BLUE_ULT = vanilla("TEST-U12-BULT", 5, {
    type: "ultimate", colors: ["blue"], levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: [],
})
const RED_ULT = vanilla("TEST-U12-RULT", 5, {
    type: "ultimate", colors: ["red"], levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: [],
})
// 系統「異合」の青シンボル1つスピリット（052-3）と、異合でない青スピリット
const IKOU_SP = vanilla("TEST-U12-IKOUSP", 3, {
    colors: ["blue"], family: ["異合"], symbol: ["blue"], levels: [{ level: 1, cores: 1, bp: 3000 }],
})
const BLUE_SP = vanilla("TEST-U12-BSP", 3, {
    colors: ["blue"], symbol: ["blue"], levels: [{ level: 1, cores: 1, bp: 3000 }],
})
const PLAIN_BRAVE = vanilla("TEST-U12-BRAVE", 2, {
    type: "brave", levels: [{ level: 1, cores: 1, bp: 2000 }], braveLevels: [{ level: 1, cores: 0, bp: 2000 }], symbol: [],
    braveCondition: { kind: ["spirit", "ultimate"], minCost: 1 },
})
const NEXUS_CARD = vanilla("TEST-U12-NEXCARD", 3, {
    type: "nexus", levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }], symbol: ["blue"],
})

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "yellow" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 30
    s.players.p2.reserve = 30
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

// 選択待ちに先頭候補／「はい」で答え続ける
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

// フラッシュタイミングを両者パスで閉じてバトルを解決させる
function closeFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
        answerPending(s, "p1")
        answerPending(s, "p2")
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [SHEDAR, "天星刃シェダル"], [VEGA, "星琴扇ベガ"], [DETECTOR, "天翼の剣刃探知機"],
        [BURN, "エレメンタルバーン"], [LOCK, "フェザーロック"], [SKYROD, "聖天杖スカイロッド"],
        [BURSTED, "バーステッド"], [RLYEH, "ルルイエ・ゴレム"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id}は${name}`)
}

console.log("=== 062-1 動く：スピリットソウル：黄（アルティメット召喚時だけ黄シンボル1つとして扱う） ===")
{
    const s = game("u12-062-1")
    assert(effectiveCost(s, "p1", getCard(YELLOW_ULT)) === 6, "シェダルがいなければ軽減なし")
    put(s, "p1", SHEDAR, 1)
    assert(effectiveCost(s, "p1", getCard(YELLOW_ULT)) === 5, "アルティメットの召喚では黄シンボル1つぶん軽減する")
    assert(effectiveCost(s, "p1", getCard(YELLOW_SP)) === 6, "スピリットの召喚では軽減しない")
}
console.log("=== 062-1 動かない：合体中は足されない ===")
{
    const s = game("u12-062-1-combined")
    const host = put(s, "p1", SP3, 1)
    attachBrave(s, "p1", host, createInstance(SHEDAR, s.turn, 0))
    assert(effectiveCost(s, "p1", getCard(YELLOW_ULT)) === 6, "合体中は黄シンボルを足さない")
}

console.log("=== 062-2 合体条件：コスト3以上のスピリット/アルティメット ===")
{
    const s = game("u12-062-2-sp")
    const host = put(s, "p1", SP3, 1)
    s.players.p1.hand = [SHEDAR]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト3スピリットに合体できる")
    const s2 = game("u12-062-2-ult")
    const host2 = put(s2, "p1", ULT4, 1)
    s2.players.p1.hand = [SHEDAR]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId }) === null,
        "コスト4アルティメットに合体できる")
    const s3 = game("u12-062-2-low")
    const low = put(s3, "p1", SP2, 1)
    s3.players.p1.hand = [SHEDAR]
    assert(act(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: low.instanceId }) !== null,
        "コスト2スピリットには合体できない")
}

console.log("=== 062-3 動く：合体アタックがブロックされ、ブロッカーがBP-4000 ===")
{
    const s = game("u12-062-3")
    const host = put(s, "p1", SP4, 1) // BP4000＋ブレイヴ2000＝6000
    attachBrave(s, "p1", host, createInstance(SHEDAR, s.turn, 0))
    const blocker = put(s, "p2", BP8000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手のスピリットがブロックする")
    answerPending(s, "p2")
    answerPending(s, "p1")
    assert(effectiveBp(s, "p2", blocker) === 4000, `ブロッカーはBP-4000（実際 ${effectiveBp(s, "p2", blocker)}）`)
    closeFlash(s)
    assert(onField(s, "p1", host), "BP6000のホストは残る")
}
console.log("=== 062-3 動く：ブロッカーがアルティメットでもBP-4000、BP0でも場に残る ===")
{
    const s = game("u12-062-3-ult")
    const host = put(s, "p1", ULT4, 1) // BP8000＋ブレイヴ2000＝10000
    attachBrave(s, "p1", host, createInstance(SHEDAR, s.turn, 0))
    const blocker = put(s, "p2", SP3, 1) // BP3000
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手のスピリットがブロックする")
    answerPending(s, "p2")
    answerPending(s, "p1")
    assert(effectiveBp(s, "p2", blocker) === 0, `BP3000-4000でBP0（実際 ${effectiveBp(s, "p2", blocker)}）`)
    assert(onField(s, "p2", blocker), "BP0になっても破壊されず場に残る")
    closeFlash(s)
}
console.log("=== 062-3 動かない：ブロックされなければ何も起きない ===")
{
    const s = game("u12-062-3-noblock")
    const host = put(s, "p1", SP4, 1)
    attachBrave(s, "p1", host, createInstance(SHEDAR, s.turn, 0))
    const bystander = put(s, "p2", BP8000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
    assert(effectiveBp(s, "p2", bystander) === 8000, "ブロックしていない相手のBPは変わらない")
}

console.log("=== 063-1 動く：召喚時、相手のスピリット1体は効果すべてを失う ===")
{
    const s = game("u12-063-1")
    const target = put(s, "p2", AURA_SP, 1)
    assert(effectiveBp(s, "p2", target) === 6000, "オーラでBP6000")
    s.players.p1.hand = [VEGA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ベガを召喚する")
    answerPending(s, "p1")
    assert(effectiveBp(s, "p2", target) === 3000, `効果を失ってBP3000（実際 ${effectiveBp(s, "p2", target)}）`)
}
console.log("=== 063-1 動く：相手のアルティメットも選べる／自分のスピリットは選べない ===")
{
    const s = game("u12-063-1-ult")
    const own = put(s, "p1", AURA_SP, 1)
    const ult = put(s, "p2", ULT_BP8000, 1)
    s.players.p1.hand = [VEGA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ベガを召喚する")
    answerPending(s, "p1")
    assert(s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === ult.instanceId),
        "相手のアルティメットが効果喪失の対象になる")
    assert(!s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === own.instanceId),
        "自分のスピリットは対象にならない")
    assert(effectiveBp(s, "p1", own) === 6000, "自分のスピリットの効果は失われない")
}
console.log("=== 063-1 動かない：相手がいなければ不発 ===")
{
    const s = game("u12-063-1-none")
    s.players.p1.hand = [VEGA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "相手がいなくても召喚できる")
    answerPending(s, "p1")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === VEGA), "ベガは場にいる")
}

console.log("=== 063-2 合体条件：コスト4以上のスピリット/アルティメット ===")
{
    const s = game("u12-063-2-sp")
    const host = put(s, "p1", SP4, 1)
    s.players.p1.hand = [VEGA]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト4スピリットに合体できる")
    const s2 = game("u12-063-2-low")
    const low = put(s2, "p1", SP3, 1)
    s2.players.p1.hand = [VEGA]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: low.instanceId }) !== null,
        "コスト3スピリットには合体できない")
}

console.log("=== 063-3 動く：相手とのバトルで破壊されるとき、ベガを手札に戻して疲労状態で残る ===")
{
    const s = game("u12-063-3-battle")
    const host = put(s, "p1", SP4, 1) // BP4000＋ベガ3000＝7000
    attachBrave(s, "p1", host, createInstance(VEGA, s.turn, 0))
    const attacker = put(s, "p2", BP8000, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手のスピリットがアタックする")
    answerPending(s, "p2")
    assert(declareBlock(s, "p1", host.instanceId) === null, "合体スピリットがブロックする")
    answerPending(s, "p1")
    answerPending(s, "p2")
    closeFlash(s)
    assert(onField(s, "p1", host) && host.isRested, "ホストは疲労状態でフィールドに残る")
    assert(s.players.p1.hand.includes(VEGA), "ベガは手札に戻る")
    assert(s.players.p1.field.combinedBraves.length === 0, "合体は解けている")
    assert(onField(s, "p2", attacker), "アタッカーは場に残る")
}
console.log("=== 063-3 動く：相手のマジックで破壊されるとき、確認して残る ===")
{
    const s = game("u12-063-3-magic")
    const host = put(s, "p1", SP4, 1)
    attachBrave(s, "p1", host, createInstance(VEGA, s.turn, 0))
    s.interactiveTargets = true
    destroySpirit(s, "p1", host.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice?.reviveConfirm?.instanceId === host.instanceId, "残すかの確認が出る")
    act(s, "p1", { type: "resolveChoice", option: "復活させる" })
    assert(onField(s, "p1", host) && host.isRested, "ホストは疲労状態でフィールドに残る")
    assert(s.players.p1.hand.includes(VEGA), "ベガは手札に戻る")
    assert(s.players.p1.field.combinedBraves.length === 0, "合体は解けている")
}
console.log("=== 063-3 動かない：自分の効果で破壊されるときは発揮しない ===")
{
    const s = game("u12-063-3-own")
    const host = put(s, "p1", SP4, 1)
    attachBrave(s, "p1", host, createInstance(VEGA, s.turn, 0))
    s.interactiveTargets = true
    destroySpirit(s, "p1", host.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s.pendingChoice?.reviveConfirm === undefined, "残すかの確認は出ない")
    assert(!onField(s, "p1", host), "ホストは破壊される")
    assert(!s.players.p1.hand.includes(VEGA), "ベガは手札に戻らない")
}
console.log("=== 063-3 動かない：断れば破壊される ===")
{
    const s = game("u12-063-3-decline")
    const host = put(s, "p1", SP4, 1)
    attachBrave(s, "p1", host, createInstance(VEGA, s.turn, 0))
    s.interactiveTargets = true
    destroySpirit(s, "p1", host.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice?.reviveConfirm?.instanceId === host.instanceId, "残すかの確認が出る")
    act(s, "p1", { type: "resolveChoice" })
    assert(!onField(s, "p1", host), "断ればホストは破壊される")
    assert(!s.players.p1.hand.includes(VEGA), "断ればベガは手札に戻らない")
}
console.log("=== 063-3 動かない：合体していなければ発揮しない ===")
{
    const s = game("u12-063-3-uncombined")
    const host = put(s, "p1", SP4, 1)
    const vega = put(s, "p1", VEGA, 1) // スピリット状態で別にいる
    s.interactiveTargets = true
    destroySpirit(s, "p1", host.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice?.reviveConfirm === undefined, "残すかの確認は出ない")
    assert(!onField(s, "p1", host), "ホストは破壊される")
    assert(onField(s, "p1", vega), "合体していないベガは場に残る")
}

console.log("=== 069-1 動く：自分のターンに剣刃ブレイヴを召喚して1枚ドロー、同名共通でターン1回 ===")
{
    const s = game("u12-069-1")
    put(s, "p1", DETECTOR, 0)
    put(s, "p1", DETECTOR, 0) // 同名2つ
    s.players.p1.hand = [SHEDAR, VEGA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "剣刃ブレイヴ（シェダル）を召喚する")
    answerPending(s, "p1")
    assert(s.players.p1.hand.length === 2, `召喚で1枚減って1枚ドローする（実際 ${s.players.p1.hand.length}）`)
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "2体目の剣刃ブレイヴ（ベガ）を召喚する")
    answerPending(s, "p1")
    assert(s.players.p1.hand.length === 1, "同じターンの2体目では引かない")
}
console.log("=== 069-1 動かない：剣刃でないブレイヴ・相手の剣刃ブレイヴでは引かない ===")
{
    const s = game("u12-069-1-plain")
    put(s, "p1", DETECTOR, 0)
    s.players.p1.hand = [PLAIN_BRAVE]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "剣刃でないブレイヴを召喚する")
    answerPending(s, "p1")
    assert(s.players.p1.hand.length === 0, "引かない")
    const s2 = game("u12-069-1-opp")
    put(s2, "p1", DETECTOR, 0)
    s2.turnPlayer = "p2"
    s2.players.p2.hand = [SHEDAR]
    assert(act(s2, "p2", { type: "summon", handIndex: 0 }) === null, "相手が剣刃ブレイヴを召喚する")
    answerPending(s2, "p2")
    assert(s2.players.p1.hand.length === 0, "相手の召喚では引かない")
}

console.log("=== 069-2 動く：Lv2フラッシュ、自身疲労で2枚オープン→剣刃の黄ブレイヴを手札へ、残りはデッキの下 ===")
{
    const s = game("u12-069-2")
    const detector = put(s, "p1", DETECTOR, 1) // Lv2
    const attacker = put(s, "p1", BASE, 1)
    s.players.p1.deck = [SHEDAR, BASE, ...Array.from({ length: 38 }, () => BASE)]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングを開く")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: detector.instanceId, effectId: "BS30-069-e2" }) === null,
        "フラッシュ効果を起動する")
    answerPending(s, "p1")
    assert(s.players.p1.hand.includes(SHEDAR), "剣刃の黄ブレイヴが手札へ")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === BASE, "残りはデッキの下へ")
    assert(detector.isRested === true, "自身が疲労する")
}
console.log("=== 069-2 動かない：Lv1では起動できない／剣刃だが黄でないブレイヴは加えられない ===")
{
    const s = game("u12-069-2-lv1")
    const detector = put(s, "p1", DETECTOR, 0) // Lv1
    const attacker = put(s, "p1", BASE, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングを開く")
    assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p1", { type: "activateAbility", instanceId: detector.instanceId, effectId: "BS30-069-e2" }) !== null,
        "Lv1では起動できない")
    const s2 = game("u12-069-2-red")
    const detector2 = put(s2, "p1", DETECTOR, 1)
    const attacker2 = put(s2, "p1", BASE, 1)
    s2.players.p1.deck = [ARCTURUS, BASE, ...Array.from({ length: 38 }, () => BASE)]
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "アタックしてフラッシュタイミングを開く")
    assert(act(s2, "p2", { type: "pass" }) === null, "防御側パス")
    assert(act(s2, "p1", { type: "activateAbility", instanceId: detector2.instanceId, effectId: "BS30-069-e2" }) === null,
        "フラッシュ効果を起動する")
    answerPending(s2, "p1")
    assert(!s2.players.p1.hand.includes(ARCTURUS), "剣刃の赤ブレイヴは手札に加えられない")
}

console.log("=== 080-1 動く：BP8000の相手アルティメットをBP-10000して破壊する ===")
{
    const s = game("u12-080-1-ult")
    const ult = put(s, "p2", ULT_BP8000, 1)
    s.players.p1.hand = [BURN]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "エレメンタルバーンを使う")
    answerPending(s, "p1")
    assert(!onField(s, "p2", ult), "BP0になったアルティメットが破壊される")
}
console.log("=== 080-1 動かない：BP12000のアルティメットはBP2000で残る／スピリットはBP0でも破壊されない ===")
{
    const s = game("u12-080-1-big")
    const ult = put(s, "p2", ULT_BP12000, 1)
    s.players.p1.hand = [BURN]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "エレメンタルバーンを使う")
    answerPending(s, "p1")
    assert(onField(s, "p2", ult) && effectiveBp(s, "p2", ult) === 2000,
        `BP12000-10000でBP2000、破壊されない（実際 ${effectiveBp(s, "p2", ult)}）`)
    const s2 = game("u12-080-1-sp")
    const sp = put(s2, "p2", BP8000, 1)
    s2.players.p1.hand = [BURN]
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "エレメンタルバーンを使う")
    answerPending(s2, "p1")
    assert(onField(s2, "p2", sp) && effectiveBp(s2, "p2", sp) === 0, "スピリットはBP0になっても破壊されない")
    const s3 = game("u12-080-1-none")
    s3.players.p1.hand = [BURN]
    assert(act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) !== null, "相手の場に何も無ければ使えない")
}

console.log("=== 081-1 動く：天霊でないアルティメットすべて（自分も含む）はアタックできない ===")
{
    const s = game("u12-081-1")
    const ownUlt = put(s, "p1", ULT4, 1)
    const tenrei = put(s, "p1", TENREI_ULT, 1)
    const sp = put(s, "p1", SP3, 1)
    s.players.p1.hand = [LOCK]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フェザーロックを使う")
    answerPending(s, "p1")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: ownUlt.instanceId }) !== null, "天霊でない自分のアルティメットはアタックできない")
    assert(act(s, "p1", { type: "attack", instanceId: tenrei.instanceId }) === null, "天霊のアルティメットはアタックできる")
    answerPending(s, "p1")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
    assert(act(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "スピリットはアタックできる")
}
console.log("=== 081-1 動く：天霊でないアルティメットはブロックできない ===")
{
    const s = game("u12-081-1-block")
    const attacker = put(s, "p2", SP3, 1)
    const ownUlt = put(s, "p1", ULT4, 1)
    const tenrei = put(s, "p1", TENREI_ULT, 1)
    s.players.p1.hand = [LOCK]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フェザーロックを使う")
    answerPending(s, "p1")
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    answerPending(s, "p2")
    assert(declareBlock(s, "p1", ownUlt.instanceId) !== null, "天霊でないアルティメットはブロックできない")
    assert(declareBlock(s, "p1", tenrei.instanceId) === null, "天霊のアルティメットはブロックできる")
}

console.log("=== CP14X19-1 動く：コスト7以下のアルティメットカードの召喚条件を無視する ===")
{
    const s = game("u12-cp19-1")
    put(s, "p1", SKYROD, 1) // スピリット状態
    s.players.p1.hand = [COND_ULT7]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "条件を満たさなくてもコスト7アルティメットを召喚できる")
    answerPending(s, "p1")
    const s2 = game("u12-cp19-1-cost8")
    put(s2, "p1", SKYROD, 1)
    s2.players.p1.hand = [COND_ULT8]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "コスト8アルティメットは条件が要る")
}

console.log("=== CP14X19-2 合体条件：コスト3以上のスピリット/アルティメット ===")
{
    const s = game("u12-cp19-2")
    const host = put(s, "p1", SP3, 1)
    s.players.p1.hand = [SKYROD]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト3スピリットに合体できる")
    const s2 = game("u12-cp19-2-low")
    const low = put(s2, "p1", SP2, 1)
    s2.players.p1.hand = [SKYROD]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: low.instanceId }) !== null,
        "コスト2スピリットには合体できない")
}

console.log("=== CP14X19-3 動く：合体中、自分の究極シンボルを黄のシンボルとしても扱う ===")
{
    const s = game("u12-cp19-3")
    const host = put(s, "p1", ULT4, 1) // 究極シンボル
    const before = countSymbols(s.players.p1, ["yellow"])
    attachBrave(s, "p1", host, createInstance(SKYROD, s.turn, 0))
    refreshLevelAsOverrides(s)
    const after = countSymbols(s.players.p1, ["yellow"])
    assert(after === before + 1, `合体中は究極シンボルが黄に数えられる（${before}→${after}）`)
    const s2 = game("u12-cp19-3-uncombined")
    put(s2, "p1", ULT4, 1)
    put(s2, "p1", SKYROD, 1) // スピリット状態
    assert(countSymbols(s2.players.p1, ["yellow"]) === 0, "合体していなければ究極シンボルは黄にならない")
}

console.log("=== CP14X19-4 動く：合体アタック時、Lv3の相手スピリットとLv5の相手アルティメットからブロックされない ===")
{
    const s = game("u12-cp19-4-sp3")
    const host = put(s, "p1", ULT4, 1)
    attachBrave(s, "p1", host, createInstance(SKYROD, s.turn, 0))
    const lv3sp = put(s, "p2", SP_LV, 3) // Lv3
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(declareBlock(s, "p2", lv3sp.instanceId) !== null, "Lv3の相手スピリットはブロックできない")
    const s2 = game("u12-cp19-4-ult5")
    const host2 = put(s2, "p1", ULT4, 1)
    attachBrave(s2, "p1", host2, createInstance(SKYROD, s2.turn, 0))
    const lv5ult = put(s2, "p2", ULT_LV, 3) // Lv5
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s2, "p1")
    assert(declareBlock(s2, "p2", lv5ult.instanceId) !== null, "Lv5の相手アルティメットはブロックできない")
}
console.log("=== CP14X19-4 動かない：Lv2のスピリット・Lv3のアルティメットはブロックできる／スピリットホストでは発揮しない ===")
{
    const s = game("u12-cp19-4-sp2")
    const host = put(s, "p1", ULT4, 1)
    attachBrave(s, "p1", host, createInstance(SKYROD, s.turn, 0))
    const lv2sp = put(s, "p2", SP_LV, 2) // Lv2
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(declareBlock(s, "p2", lv2sp.instanceId) === null, "Lv2の相手スピリットはブロックできる")
    const s2 = game("u12-cp19-4-ult3")
    const host2 = put(s2, "p1", ULT4, 1)
    attachBrave(s2, "p1", host2, createInstance(SKYROD, s2.turn, 0))
    const lv3ult = put(s2, "p2", ULT_LV, 1) // Lv3
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s2, "p1")
    assert(declareBlock(s2, "p2", lv3ult.instanceId) === null, "Lv3の相手アルティメットはブロックできる")
    const s3 = game("u12-cp19-4-sphost")
    const host3 = put(s3, "p1", SP4, 1)
    attachBrave(s3, "p1", host3, createInstance(SKYROD, s3.turn, 0))
    const lv3sp3 = put(s3, "p2", SP_LV, 3) // Lv3
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: host3.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s3, "p1")
    assert(declareBlock(s3, "p2", lv3sp3.instanceId) === null, "スピリットホストではLv3スピリットがブロックできる")
}

console.log("=== 051-1 召喚条件：コスト1以上の自分のスピリット1体以上 ===")
{
    const s = game("u12-051-1-ok")
    put(s, "p1", BASE, 1) // コスト1スピリット
    s.players.p1.hand = [BURSTED]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "コスト1スピリットがいれば召喚できる")
    answerPending(s, "p1")
    const s2 = game("u12-051-1-c0")
    put(s2, "p1", COST0_SP, 1)
    s2.players.p1.hand = [BURSTED]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "コスト0スピリットだけでは召喚できない")
}

console.log("=== 051-2 動く：系統「異合」の自分のアルティメットカードの召喚条件を無視する ===")
{
    const s = game("u12-051-2")
    put(s, "p1", BURSTED, 1)
    s.players.p1.hand = [IKOU_COND_ULT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "スピリットが0体でも異合のアルティメットを召喚できる")
    answerPending(s, "p1")
    const s2 = game("u12-051-2-plain")
    put(s2, "p1", BURSTED, 1)
    s2.players.p1.hand = [PLAIN_COND_ULT]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "異合でないアルティメットは条件が要る")
}

console.log("=== 051-3 動く：自分の青のアルティメットの究極シンボルを青としても扱う ===")
{
    const s = game("u12-051-3")
    put(s, "p1", BURSTED, 1) // 青のアルティメット（自身）
    put(s, "p1", BLUE_ULT, 1)
    put(s, "p1", RED_ULT, 1)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["blue"]) === 2,
        `青のアルティメット2体の究極シンボルが青に数えられる（実際 ${countSymbols(s.players.p1, ["blue"])}）`)
    const s2 = game("u12-051-3-none")
    put(s2, "p1", BLUE_ULT, 1)
    assert(countSymbols(s2.players.p1, ["blue"]) === 0, "バーステッドがいなければ究極シンボルは青にならない")
}

console.log("=== 051-4 動く：Lv4アタック時Uトリガーヒットでトラッシュのネクサス2枚を手札へ ===")
{
    const s = game("u12-051-4-hit")
    const bursted = put(s, "p1", BURSTED, 2) // Lv4
    s.players.p1.trashCards = [NEXUS_CARD, NEXUS_CARD, BASE]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: bursted.instanceId }) === null, "バーステッドがアタックする")
    answerPending(s, "p1")
    assert(s.players.p1.hand.filter((id) => id === NEXUS_CARD).length === 2, "トラッシュのネクサス2枚が手札へ")
    assert(s.players.p1.trashCards.includes(BASE), "ネクサス以外は戻らない")
}
console.log("=== 051-4 動かない：Lv3では発揮しない／ミスでは戻らない ===")
{
    const s = game("u12-051-4-lv3")
    const bursted = put(s, "p1", BURSTED, 1) // Lv3
    s.players.p1.trashCards = [NEXUS_CARD, NEXUS_CARD]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: bursted.instanceId }) === null, "バーステッドがアタックする")
    answerPending(s, "p1")
    assert(s.players.p1.hand.length === 0, "Lv3ではUトリガーは発揮しない")
    const s2 = game("u12-051-4-miss")
    const bursted2 = put(s2, "p1", BURSTED, 2) // Lv4
    s2.players.p1.trashCards = [NEXUS_CARD, NEXUS_CARD]
    s2.players.p2.deck = [COST7, ...Array.from({ length: 39 }, () => BASE)]
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: bursted2.instanceId }) === null, "バーステッドがアタックする")
    answerPending(s2, "p1")
    assert(s2.players.p1.hand.length === 0, "ミスでは戻らない")
}

console.log("=== 052-1 召喚条件：コスト1以上の自分のスピリット1体以上か、自分のネクサス1つ以上 ===")
{
    const s = game("u12-052-1-nexus")
    put(s, "p1", NEXUS_CARD, 0)
    s.players.p1.hand = [RLYEH]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "スピリットが0体でもネクサスがあれば召喚できる")
    answerPending(s, "p1")
    const s2 = game("u12-052-1-sp")
    put(s2, "p1", BASE, 1)
    s2.players.p1.hand = [RLYEH]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) === null, "ネクサスが無くてもコスト1以上のスピリットがいれば召喚できる")
    answerPending(s2, "p1")
    const s3 = game("u12-052-1-none")
    put(s3, "p1", COST0_SP, 1)
    s3.players.p1.hand = [RLYEH]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) !== null, "コスト0スピリットだけでネクサスも無ければ召喚できない")
    const s4 = game("u12-052-1-oppnexus")
    put(s4, "p2", NEXUS_CARD, 0)
    s4.players.p1.hand = [RLYEH]
    assert(act(s4, "p1", { type: "summon", handIndex: 0 }) !== null, "相手のネクサスは数えない")
}

console.log("=== 052-2 動く：合体時バトル時Uトリガーヒットでコスト6以下の相手1体を破壊 ===")
{
    const s = game("u12-052-2-hit")
    const rlyeh = put(s, "p1", RLYEH, 1) // Lv3・コスト4
    attachBrave(s, "p1", rlyeh, createInstance(PLAIN_BRAVE, s.turn, 0))
    const small = put(s, "p2", SP4, 1) // コスト4
    const big = put(s, "p2", COST7, 1) // コスト7
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: rlyeh.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", small), "コスト6以下の相手スピリットが破壊される")
    assert(onField(s, "p2", big), "コスト7の相手は選べない")
}
console.log("=== 052-2 動く：ブロックしたときも発揮する ===")
{
    const s = game("u12-052-2-block")
    const attacker = put(s, "p2", SP3, 1)
    const rlyeh = put(s, "p1", RLYEH, 1)
    attachBrave(s, "p1", rlyeh, createInstance(PLAIN_BRAVE, s.turn, 0))
    const small = put(s, "p2", SP4, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    answerPending(s, "p2")
    assert(declareBlock(s, "p1", rlyeh.instanceId) === null, "合体アルティメットがブロックする")
    answerPending(s, "p1")
    answerPending(s, "p2")
    assert(!onField(s, "p2", small), "ブロック時もUトリガーがヒットしてコスト6以下を破壊する")
}
console.log("=== 052-2 動かない：合体していなければ発揮しない／ミスでは破壊しない ===")
{
    const s = game("u12-052-2-uncombined")
    const rlyeh = put(s, "p1", RLYEH, 1)
    const small = put(s, "p2", SP4, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: rlyeh.instanceId }) === null, "アルティメットがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", small), "合体していなければUトリガーは発揮しない")
    const s2 = game("u12-052-2-miss")
    const rlyeh2 = put(s2, "p1", RLYEH, 1)
    attachBrave(s2, "p1", rlyeh2, createInstance(PLAIN_BRAVE, s2.turn, 0))
    const small2 = put(s2, "p2", SP4, 1)
    s2.players.p2.deck = [COST7, ...Array.from({ length: 39 }, () => BASE)]
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: rlyeh2.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s2, "p1")
    assert(onField(s2, "p2", small2), "ミスでは破壊しない")
}

console.log("=== 052-3 動く：Lv4、系統「異合」の自分のスピリットすべてのシンボルを同じ色2つに固定 ===")
{
    const s = game("u12-052-3")
    put(s, "p1", RLYEH, 3) // Lv4
    put(s, "p1", IKOU_SP, 1)
    put(s, "p1", BLUE_SP, 1)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["blue"]) === 3,
        `異合スピリットは青2つ、異合でない青スピリットは青1つ（実際 ${countSymbols(s.players.p1, ["blue"])}）`)
}
console.log("=== 052-3 動かない：Lv3では変わらない／2体いても4つにならない ===")
{
    const s = game("u12-052-3-lv3")
    put(s, "p1", RLYEH, 1) // Lv3
    put(s, "p1", IKOU_SP, 1)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["blue"]) === 1, "Lv3ではシンボルは変わらない")
    const s2 = game("u12-052-3-two")
    put(s2, "p1", RLYEH, 3)
    put(s2, "p1", RLYEH, 3)
    put(s2, "p1", IKOU_SP, 1)
    refreshLevelAsOverrides(s2)
    assert(countSymbols(s2.players.p1, ["blue"]) === 2, "ルルイエ・ゴレムが2体でも青2つのまま")
}

console.log("すべてのチェックに合格しました 🎉（part1319）")
