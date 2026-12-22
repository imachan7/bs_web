// smoke パート1318（BS30 u11：白・黄の残り）
// 047-1/2/3・060-1/2/3/4・061-1/2/3・078-1・079-1/2/3・X03-1/2/3・CP14X18-1/2/3/4/5・033-1/2/3
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    effectiveCost,
    fireFieldEventTriggers,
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
import { instBaseCost } from "../../shared/rules/level"

const DERING = "BS30-047" // 夜明けの機神デリング
const ALGIEBA = "BS30-060" // 星戦棍アルギエバ
const LUNA = "BS30-061" // 月光神剣ウィングオブルナ
const FUSE = "BS30-078" // フュージブラスト
const GLACIA = "BS30-079" // ドリームグレイシア
const JORM = "BS30-X03" // 機界蛇竜ヨルムンガンド
const LANCE = "CP14-X18" // 電神槍トレインランス
const LEVI = "BS30-033" // 海神獣レヴィアード
const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, effects: [], ...extra })
    return id
}
const WHITE_SP = vanilla("TEST-U11-WSP", 2, { colors: ["white"], symbol: ["white"], levels: [{ level: 1, cores: 1, bp: 3000 }] })
const RED_SP = vanilla("TEST-U11-RSP", 3, { levels: [{ level: 1, cores: 1, bp: 3000 }] })
const COST0_SP = vanilla("TEST-U11-C0", 0, { levels: [{ level: 1, cores: 1, bp: 1000 }] })
const SP3 = vanilla("TEST-U11-SP3", 3, { levels: [{ level: 1, cores: 1, bp: 3000 }] })
const SP4 = vanilla("TEST-U11-SP4", 4, { levels: [{ level: 1, cores: 1, bp: 4000 }] })
const SP8 = vanilla("TEST-U11-SP8", 8, { levels: [{ level: 1, cores: 1, bp: 8000 }] })
const BP2000 = vanilla("TEST-U11-BP2000", 2, { levels: [{ level: 1, cores: 1, bp: 2000 }] })
const BP3000 = vanilla("TEST-U11-BP3000", 3, { levels: [{ level: 1, cores: 1, bp: 3000 }] })
const BP6000 = vanilla("TEST-U11-BP6000", 4, { levels: [{ level: 1, cores: 1, bp: 6000 }] })
const BP10000 = vanilla("TEST-U11-BP10000", 5, { levels: [{ level: 1, cores: 1, bp: 10000 }] })
const KORYU = vanilla("TEST-U11-KORYU", 3, { family: ["甲竜"], levels: [{ level: 1, cores: 1, bp: 3000 }] })
const ULT4 = vanilla("TEST-U11-ULT4", 4, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
})
const ULT5 = vanilla("TEST-U11-ULT5", 5, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: [],
})
const ULT_BP7000 = vanilla("TEST-U11-ULT7000", 6, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 7000 }], symbol: ["ultimate"], reduction: [],
})
const ULT_BP8000 = vanilla("TEST-U11-ULT8000", 6, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
})
const ULT_BP10000 = vanilla("TEST-U11-ULT10000", 6, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 10000 }], symbol: ["ultimate"], reduction: [],
})
// 召喚条件つきアルティメット（CP14X18-1 用。コスト7と8）
const condUlt = (id: string, cost: number): string =>
    vanilla(id, cost, {
        type: "ultimate", levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: [],
        summonConditionText: "コスト5以上の自分のスピリット1体以上",
        summonCondition: { count: { ownSpirits: { cost: { min: 5 } } }, atLeast: 1 },
    })
const COND_ULT7 = condUlt("TEST-U11-COND7", 7)
const COND_ULT8 = condUlt("TEST-U11-COND8", 8)
const PLAIN_BRAVE = vanilla("TEST-U11-BRAVE", 2, {
    type: "brave", levels: [{ level: 1, cores: 1, bp: 2000 }], braveLevels: [{ level: 1, cores: 0, bp: 2000 }], symbol: [],
    braveCondition: { kind: ["spirit", "ultimate"], minCost: 1 },
})
const NEXUS = vanilla("TEST-U11-NEXUS", 3, {
    type: "nexus", levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }], symbol: ["red"],
})
// アタック時Uトリガー（ヒット効果なし）を持つアルティメット（033-1 のUトリガー経路）
const UTRIG_ULT = vanilla("TEST-U11-UTRIG", 4, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 8000 }], symbol: ["ultimate"], reduction: [],
    effects: [{ id: "TEST-U11-UTRIG-e1", kind: "triggered", trigger: "onAttack", levels: [3], optional: false, action: { type: "uTrigger", count: 1, hit: [] } }],
})
// 047-3 用：コスト4の白マジック／赤マジック／白スピリット（軽減は白1。場に白シンボルが無ければ軽減されない）
const WHITE_MAGIC4 = vanilla("TEST-U11-WMAG4", 4, { type: "magic", colors: ["white"], symbol: [], reduction: ["white"], levels: [] })
const RED_MAGIC4 = vanilla("TEST-U11-RMAG4", 4, { type: "magic", colors: ["red"], symbol: [], reduction: ["red"], levels: [] })
const WHITE_SP4 = vanilla("TEST-U11-WSP4", 4, { colors: ["white"], symbol: ["white"], reduction: ["white"], levels: [{ level: 1, cores: 1, bp: 4000 }] })
// X03-2 用：Lv3〜6 のアルティメットと、白装甲つきアルティメット
const ULT_LV6 = vanilla("TEST-U11-ULTLV6", 6, {
    type: "ultimate", symbol: ["ultimate"], reduction: [],
    levels: [{ level: 3, cores: 1, bp: 8000 }, { level: 4, cores: 2, bp: 10000 }, { level: 5, cores: 3, bp: 12000 }, { level: 6, cores: 4, bp: 15000 }],
})
const ULT_ARMOR_WHITE = vanilla("TEST-U11-ULTARM", 6, {
    type: "ultimate", levels: [{ level: 3, cores: 1, bp: 10000 }], symbol: ["ultimate"], reduction: [],
    effects: [{ id: "TEST-U11-ULTARM-e1", kind: "keyword", keyword: "armor", levels: [3], colors: ["white"] }],
})

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "white" })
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

// 選択待ちに答え続ける。optionPref があればその文字列を含む選択肢を優先する
function answerPending(s: GameState, pid: PlayerId, optionPref?: string): void {
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options) {
            const pref = optionPref ? pc.options.find((o) => o.includes(optionPref)) : undefined
            const yes = pc.options.find((o) => /はい|する/.test(o) && !/しない/.test(o))
            act(s, pid, { type: "resolveChoice", option: pref ?? yes ?? pc.options[0] ?? "" })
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
        [DERING, "夜明けの機神デリング"], [ALGIEBA, "星戦棍アルギエバ"], [LUNA, "月光神剣ウィングオブルナ"],
        [FUSE, "フュージブラスト"], [GLACIA, "ドリームグレイシア"], [JORM, "機界蛇竜ヨルムンガンド"],
        [LANCE, "電神槍トレインランス"], [LEVI, "海神獣レヴィアード"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id}は${name}`)
}

console.log("=== 047-1 召喚条件：コスト1以上の自分のスピリット1体以上 ===")
{
    const s = game("u11-047-1-ok")
    put(s, "p1", BASE, 1) // コスト1スピリット
    s.players.p1.hand = [DERING]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "コスト1スピリットがいれば召喚できる")
    answerPending(s, "p1")
    const s2 = game("u11-047-1-ult")
    put(s2, "p1", ULT4, 1) // アルティメットだけ
    s2.players.p1.hand = [DERING]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "アルティメットだけでは召喚できない")
    const s3 = game("u11-047-1-c0")
    put(s3, "p1", COST0_SP, 1) // コスト0スピリットだけ
    s3.players.p1.hand = [DERING]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) !== null, "コスト0スピリットだけでは召喚できない")
}

console.log("=== 047-2 動く：召喚時、自分の白のスピリットにボイドからコア1個 ===")
{
    const s = game("u11-047-2")
    const white = put(s, "p1", WHITE_SP, 1)
    const red = put(s, "p1", RED_SP, 1)
    s.players.p1.hand = [DERING]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "デリングを召喚する")
    answerPending(s, "p1")
    assert(white.cores === 2, `白のスピリットにコア1個が置かれる（実際 ${white.cores}）`)
    assert(red.cores === 1, "白でないスピリットには置かれない")
}
console.log("=== 047-2 動かない：白のアルティメットだけでは置けない ===")
{
    const s = game("u11-047-2-ult")
    put(s, "p1", BASE, 1) // 召喚条件用（赤）
    const ult = put(s, "p1", ULT4, 1)
    // 白のアルティメットにする
    CARD_DB.set("TEST-U11-WULT", { ...getCard(ULT4), cardId: "TEST-U11-WULT", colors: ["white"] })
    ult.cardId = "TEST-U11-WULT"
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [DERING]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "デリングを召喚する")
    answerPending(s, "p1")
    assert(ult.cores === 1, "白のアルティメットには置かれない")
}

console.log("=== 060-1 合体条件：コスト4以上のスピリット/アルティメット ===")
{
    const s = game("u11-060-1-sp")
    const host = put(s, "p1", SP4, 1)
    s.players.p1.hand = [ALGIEBA]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト4スピリットに合体できる")
    const s2 = game("u11-060-1-ult")
    const host2 = put(s2, "p1", ULT4, 1)
    s2.players.p1.hand = [ALGIEBA]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId }) === null,
        "コスト4アルティメットに合体できる")
    const s3 = game("u11-060-1-low")
    const host3 = put(s3, "p1", SP3, 1)
    s3.players.p1.hand = [ALGIEBA]
    assert(act(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host3.instanceId }) !== null,
        "コスト3スピリットには合体できない")
}

console.log("=== 060-2 動く：スピリットホストが相手のアルティメットとバトルしてBP+5000 ===")
{
    const s = game("u11-060-2")
    const host = put(s, "p1", SP4, 1) // BP4000＋ブレイヴ3000＝7000、+5000で12000
    attachBrave(s, "p1", host, createInstance(ALGIEBA, s.turn, 0))
    const ult = put(s, "p2", ULT_BP10000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(declareBlock(s, "p2", ult.instanceId) === null, "相手のアルティメットがブロックする")
    answerPending(s, "p2")
    answerPending(s, "p1")
    assert(effectiveBp(s, "p1", host) === 12000, `バトル中BP+5000（実際 ${effectiveBp(s, "p1", host)}）`)
    closeFlash(s)
    assert(!onField(s, "p2", ult), "BP10000のアルティメットを破壊する")
    assert(onField(s, "p1", host), "ホストは残る")
}
console.log("=== 060-2 動かない：相手がスピリットならBP+5000しない ===")
{
    const s = game("u11-060-2-sp")
    const host = put(s, "p1", SP4, 1)
    attachBrave(s, "p1", host, createInstance(ALGIEBA, s.turn, 0))
    const sp = put(s, "p2", BP10000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(declareBlock(s, "p2", sp.instanceId) === null, "相手のスピリットがブロックする")
    answerPending(s, "p2")
    answerPending(s, "p1")
    assert(effectiveBp(s, "p1", host) === 7000, `相手がスピリットならBPは7000のまま（実際 ${effectiveBp(s, "p1", host)}）`)
    closeFlash(s)
    assert(!onField(s, "p1", host), "BP10000のスピリットに破壊される")
}

console.log("=== 060-3 動く：アルティメットホストがバトルに入るとボイドからコア1個 ===")
{
    const s = game("u11-060-3")
    const host = put(s, "p1", ULT4, 1)
    attachBrave(s, "p1", host, createInstance(ALGIEBA, s.turn, 0))
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(host.cores === 2, `バトル時にコア1個が置かれる（実際 ${host.cores}）`)
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}
console.log("=== 060-3 動かない：スピリットホストではコアは置かれない ===")
{
    const s = game("u11-060-3-sp")
    const host = put(s, "p1", SP4, 1)
    attachBrave(s, "p1", host, createInstance(ALGIEBA, s.turn, 0))
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(host.cores === 1, "スピリットホストにはコアは置かれない")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}

console.log("=== 061-1 合体条件：コスト5以上のアルティメットのみ ===")
{
    const s = game("u11-061-1-ok")
    const host = put(s, "p1", ULT5, 1)
    s.players.p1.hand = [LUNA]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト5アルティメットに合体できる")
    const s2 = game("u11-061-1-sp")
    const sp = put(s2, "p1", SP8, 1)
    s2.players.p1.hand = [LUNA]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: sp.instanceId }) !== null,
        "コスト8スピリットには合体できない")
    const s3 = game("u11-061-1-low")
    const low = put(s3, "p1", ULT4, 1)
    s3.players.p1.hand = [LUNA]
    assert(act(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: low.instanceId }) !== null,
        "コスト4アルティメットには合体できない")
}

console.log("=== 061-2 動く：合体中このブレイヴをコスト2として扱う（ホスト+2） ===")
{
    const s = game("u11-061-2")
    const host = put(s, "p1", ULT5, 1) // コスト5
    attachBrave(s, "p1", host, createInstance(LUNA, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(instBaseCost(host) === 7, `合体後のコストは5+2=7（実際 ${instBaseCost(host)}）`)
}

console.log("=== 061-3 動く：バーストが無ければ相手のスピリット1体を手札に戻す ===")
{
    const s = game("u11-061-3-hand")
    const host = put(s, "p1", ULT5, 1)
    attachBrave(s, "p1", host, createInstance(LUNA, s.turn, 0))
    const sp = put(s, "p2", BP3000, 1)
    const ult = put(s, "p2", ULT4, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", sp) && s.players.p2.hand.includes(BP3000), "相手のスピリットが手札に戻る")
    assert(onField(s, "p2", ult), "相手のアルティメットは選ばれない")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}
console.log("=== 061-3 動く：バーストがあれば破棄し、相手のスピリット1体をデッキの上に戻す ===")
{
    const s = game("u11-061-3-burst")
    const host = put(s, "p1", ULT5, 1)
    attachBrave(s, "p1", host, createInstance(LUNA, s.turn, 0))
    const sp = put(s, "p2", BP3000, 1)
    s.players.p2.burst = BASE
    s.players.p2.burstSet = true
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(s.players.p2.burst === null && !s.players.p2.burstSet, "相手のバーストが破棄される")
    assert(!onField(s, "p2", sp), "相手のスピリットが場を離れる")
    assert(s.players.p2.deck[0] === BP3000, "相手のスピリットはデッキの上に戻る")
    assert(!s.players.p2.hand.includes(BP3000), "手札には戻らない")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}
console.log("=== 061-3 動かない：相手のスピリットがいなくてもバーストだけ破棄する ===")
{
    const s = game("u11-061-3-burstonly")
    const host = put(s, "p1", ULT5, 1)
    attachBrave(s, "p1", host, createInstance(LUNA, s.turn, 0))
    put(s, "p2", ULT4, 1)
    s.players.p2.burst = BASE
    s.players.p2.burstSet = true
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(s.players.p2.burst === null, "バーストだけ破棄される")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}

console.log("=== 078-1 動く：フラッシュで相手のネクサス1つをデッキの上に戻す ===")
{
    const s = game("u11-078-1-nexus")
    const attacker = put(s, "p2", BP3000, 1)
    const nexus = put(s, "p2", NEXUS, 0)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    s.players.p1.hand = [FUSE]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでフュージブラストを使う")
    answerPending(s, "p1", "ネクサス")
    assert(!onField(s, "p2", nexus), "相手のネクサスが場を離れる")
    assert(s.players.p2.deck[0] === NEXUS, "ネクサスはデッキの上に戻る")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
}
console.log("=== 078-1 動く：フラッシュで相手の合体スピリットのブレイヴ1つをデッキの上に戻す ===")
{
    const s = game("u11-078-1-brave")
    const attacker = put(s, "p2", BP3000, 1)
    const host = put(s, "p2", SP4, 1)
    attachBrave(s, "p2", host, createInstance(PLAIN_BRAVE, s.turn, 0))
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    s.players.p1.hand = [FUSE]
    s.interactiveTargets = true
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでフュージブラストを使う")
    answerPending(s, "p1", "ブレイヴ")
    assert(s.players.p2.deck[0] === PLAIN_BRAVE, "ブレイヴはデッキの上に戻る")
    assert(onField(s, "p2", host), "ホストは場に残る")
    assert(s.players.p2.field.combinedBraves.length === 0, "合体は解ける")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
}

console.log("=== 079-3 動く：フラッシュで自分のスピリット1体を回復（アルティメットは選べない） ===")
{
    const s = game("u11-079-3")
    const attacker = put(s, "p2", BP3000, 1)
    const sp = put(s, "p1", BP3000, 1)
    sp.isRested = true
    const ult = put(s, "p1", ULT4, 1)
    ult.isRested = true
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    s.players.p1.hand = [GLACIA]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでドリームグレイシアを使う")
    answerPending(s, "p1")
    assert(!sp.isRested, "自分のスピリットが回復する")
    assert(ult.isRested === true, "自分のアルティメットは回復しない")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
}
console.log("=== 079-2 動く：バースト発動後、コストを払ってフラッシュ効果を発揮する ===")
{
    const s = game("u11-079-2")
    const sp = put(s, "p1", BP3000, 1)
    sp.isRested = true
    s.players.p1.burst = GLACIA
    s.players.p1.burstSet = true
    const reserveBefore = s.players.p1.reserve
    resolveAction(s, "p2", null, { type: "draw", count: 2 })
    answerPending(s, "p1")
    assert(s.players.p1.reserve === reserveBefore - 4, `thenPay のコスト4を支払う（${reserveBefore}→${s.players.p1.reserve}）`)
    assert(!sp.isRested, "フラッシュ効果で自分のスピリットが回復する")
    assert(s.players.p1.burst === null, "バーストは消費された")
}

console.log("=== X03-1 動く：バトル時BP合計5000まで戻し、戻した数だけ甲竜を回復 ===")
{
    const s = game("u11-x03-1")
    const jorm = put(s, "p1", JORM, 1) // Lv1 BP7000
    const a = put(s, "p1", KORYU, 1)
    a.isRested = true
    const b = put(s, "p1", KORYU, 1)
    b.isRested = true
    const small1 = put(s, "p2", BP3000, 1)
    const small2 = put(s, "p2", BP2000, 1)
    const big = put(s, "p2", BP6000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: jorm.instanceId }) === null, "ヨルムンガンドがアタックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", small1) && !onField(s, "p2", small2), "BP3000とBP2000（合計5000）が手札に戻る")
    assert(onField(s, "p2", big), "BP6000は合計を超えるので戻らない")
    const refreshed = [jorm, a, b].filter((i) => !i.isRested).length
    assert(refreshed === 2, `戻した2体ぶん甲竜が回復する（実際 ${refreshed}体）`)
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}
console.log("=== X03-1 動かない：戻せる相手がいなければ回復もしない ===")
{
    const s = game("u11-x03-1-none")
    const jorm = put(s, "p1", JORM, 1)
    const a = put(s, "p1", KORYU, 1)
    a.isRested = true
    const big = put(s, "p2", BP6000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: jorm.instanceId }) === null, "ヨルムンガンドがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", big), "BP6000だけでは戻せない")
    assert(a.isRested === true, "0体戻したので回復しない")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}

console.log("=== X03-3 動く：Lv3は相手のスピリット/マジックの効果を受けない ===")
{
    const s = game("u11-x03-3-sp")
    const jorm = put(s, "p1", JORM, 5) // Lv3
    const src = put(s, "p2", BP3000, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { minBp: 10000 } })
    assert(onField(s, "p1", jorm), "相手のスピリットの破壊効果を受けない")
}
{
    const s = game("u11-x03-3-magic")
    const jorm = put(s, "p1", JORM, 5)
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { minBp: 10000 } }, undefined, ["white"], "magic")
    assert(onField(s, "p1", jorm), "相手のマジックの破壊効果を受けない")
}
console.log("=== X03-3 動かない：相手のアルティメットの効果は受ける／Lv2では受ける ===")
{
    const s = game("u11-x03-3-ult")
    const jorm = put(s, "p1", JORM, 5)
    const src = put(s, "p2", ULT4, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { minBp: 10000 } })
    assert(!onField(s, "p1", jorm), "相手のアルティメットの効果は受ける")
}
{
    const s = game("u11-x03-3-lv2")
    const jorm = put(s, "p1", JORM, 2) // Lv2 BP11000
    const src = put(s, "p2", BP3000, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { minBp: 10000 } })
    assert(!onField(s, "p1", jorm), "Lv2では相手のスピリットの効果を受ける")
}

console.log("=== CP14X18-1 動く：コスト7以下のアルティメットカードの召喚条件を無視する ===")
{
    const s = game("u11-cp18-1")
    put(s, "p1", LANCE, 1) // スピリット状態
    s.players.p1.hand = [COND_ULT7]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "条件を満たさなくてもコスト7アルティメットを召喚できる")
    answerPending(s, "p1")
    const s2 = game("u11-cp18-1-cost8")
    put(s2, "p1", LANCE, 1)
    s2.players.p1.hand = [COND_ULT8]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "コスト8アルティメットは条件が要る")
}

console.log("=== CP14X18-4 動く：合体中、自分の究極シンボルを白のシンボルとしても扱う ===")
{
    const s = game("u11-cp18-4")
    const host = put(s, "p1", SP4, 1) // 赤シンボル
    put(s, "p1", ULT4, 1) // 究極シンボル
    const before = countSymbols(s.players.p1, ["white"])
    attachBrave(s, "p1", host, createInstance(LANCE, s.turn, 0))
    refreshLevelAsOverrides(s)
    const after = countSymbols(s.players.p1, ["white"])
    assert(after === before + 1, `合体で白シンボルが1つ増える（${before}→${after}）`)
}

console.log("=== CP14X18-5 動く：合体アルティメットのブロック時、BP7000以下の相手のアルティメットを手札に戻す ===")
{
    const s = game("u11-cp18-5")
    const attacker = put(s, "p2", BP3000, 1)
    const host = put(s, "p1", ULT5, 1)
    attachBrave(s, "p1", host, createInstance(LANCE, s.turn, 0))
    const target = put(s, "p2", ULT_BP7000, 1)
    const big = put(s, "p2", ULT_BP8000, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    answerPending(s, "p2")
    assert(declareBlock(s, "p1", host.instanceId) === null, "合体アルティメットがブロックする")
    answerPending(s, "p1")
    assert(!onField(s, "p2", target) && s.players.p2.hand.includes(ULT_BP7000), "BP7000の相手のアルティメットが手札に戻る")
    assert(onField(s, "p2", big), "BP8000のアルティメットは戻らない")
}
console.log("=== CP14X18-5 動かない：アタック時には発揮しない ===")
{
    const s = game("u11-cp18-5-attack")
    const host = put(s, "p1", ULT5, 1)
    attachBrave(s, "p1", host, createInstance(LANCE, s.turn, 0))
    const target = put(s, "p2", ULT_BP7000, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", target), "アタック時には戻さない")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}

console.log("=== 033-1 動く：相手のデッキ破棄で置かれたら相手のアルティメットをデッキの下へ、残りの破棄は止まる ===")
{
    const s = game("u11-033-1")
    const ult = put(s, "p2", ULT4, 1)
    s.players.p1.deck = [BASE, BASE, LEVI, BASE, BASE, ...Array.from({ length: 35 }, () => BASE)]
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    answerPending(s, "p1")
    assert(!onField(s, "p2", ult), "相手のアルティメットが場を離れる")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === ULT4, "相手のデッキの下に戻る")
    assert(s.players.p1.trashCards.filter((id) => id === BASE).length === 2, "3枚目で置かれたので残り2枚は破棄されない")
    assert(s.players.p1.trashCards.includes(LEVI), "レヴィアード自身はトラッシュに残る")
    // このターンの間、自分のデッキは破棄されない
    const deckBefore = s.players.p1.deck.length
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 3 })
    answerPending(s, "p1")
    assert(s.players.p1.deck.length === deckBefore, "このターンの間は続けて破棄されない")
}
console.log("=== 033-1 動かない：相手のUトリガーで置かれても誘発しない ===")
{
    const s = game("u11-033-1-utrig")
    const ult = put(s, "p2", UTRIG_ULT, 1)
    s.players.p1.deck = [LEVI, ...Array.from({ length: 39 }, () => BASE)]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: ult.instanceId }) === null, "相手のアルティメットがアタックする")
    answerPending(s, "p2")
    assert(s.players.p1.trashCards.includes(LEVI), "Uトリガーでレヴィアードがトラッシュに置かれる")
    assert(onField(s, "p2", ult), "Uトリガーでは誘発せず、相手のアルティメットは残る")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
}

console.log("=== 033-2 動く：場にいる間お互いのデッキは破棄されない ===")
{
    const s = game("u11-033-2")
    put(s, "p1", LEVI, 1)
    const d1 = s.players.p1.deck.length
    const d2 = s.players.p2.deck.length
    resolveAction(s, "p2", null, { type: "discard", from: "deck", side: "opponent", count: 3 })
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 3 })
    assert(s.players.p1.deck.length === d1, "自分のデッキは破棄されない")
    assert(s.players.p2.deck.length === d2, "相手のデッキも破棄されない")
}
console.log("=== 033-3 黄のシンボル2つ ===")
{
    const s = game("u11-033-3")
    put(s, "p1", LEVI, 1)
    assert(countSymbols(s.players.p1, ["yellow"]) === 2, "黄のシンボルを2つ持つ")
}


console.log("=== 047-3 動く：合体したLv4のバトルでUトリガーがヒットし、手札の白マジックがコスト1 ===")
{
    const s = game("u11-047-3-hit")
    const dering = put(s, "p1", DERING, 2) // Lv4
    attachBrave(s, "p1", dering, createInstance(PLAIN_BRAVE, s.turn, 0))
    s.players.p1.hand = [WHITE_MAGIC4, RED_MAGIC4, WHITE_SP4]
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard(WHITE_MAGIC4)) === 4, "バトル前は白マジックはコスト4")
    assert(act(s, "p1", { type: "attack", instanceId: dering.instanceId }) === null, "合体したデリングがアタックする")
    answerPending(s, "p1")
    answerPending(s, "p2")
    assert(effectiveCost(s, "p1", getCard(WHITE_MAGIC4)) === 1, "ヒット後、手札の白マジックはコスト1")
    assert(effectiveCost(s, "p1", getCard(RED_MAGIC4)) === 4, "赤のマジックは変わらない")
    assert(effectiveCost(s, "p1", getCard(WHITE_SP4)) === 4, "白のスピリットは変わらない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(effectiveCost(s, "p1", getCard(WHITE_MAGIC4)) === 4, "バトルが終われば元のコストに戻る")
}
console.log("=== 047-3 動かない：合体していない／Lv3ではUトリガーが無い ===")
{
    const s = game("u11-047-3-uncombined")
    const dering = put(s, "p1", DERING, 2) // Lv4・合体なし
    s.players.p1.hand = [WHITE_MAGIC4]
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: dering.instanceId }) === null, "合体していないデリングがアタックする")
    answerPending(s, "p1")
    assert(effectiveCost(s, "p1", getCard(WHITE_MAGIC4)) === 4, "合体していなければコストは変わらない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}
{
    const s = game("u11-047-3-lv3")
    const dering = put(s, "p1", DERING, 1) // Lv3
    attachBrave(s, "p1", dering, createInstance(PLAIN_BRAVE, s.turn, 0))
    s.players.p1.hand = [WHITE_MAGIC4]
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: dering.instanceId }) === null, "合体したLv3のデリングがアタックする")
    answerPending(s, "p1")
    assert(effectiveCost(s, "p1", getCard(WHITE_MAGIC4)) === 4, "Lv3ではコストは変わらない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}
console.log("=== 047-3 動かない：Uトリガーがヒットしなければコストは変わらない ===")
{
    const s = game("u11-047-3-miss")
    const dering = put(s, "p1", DERING, 2) // Lv4、合体コストは4+2=6
    attachBrave(s, "p1", dering, createInstance(PLAIN_BRAVE, s.turn, 0))
    s.players.p1.hand = [WHITE_MAGIC4]
    s.players.p2.deck[0] = SP8 // コスト8はヒットしない
    s.turnPlayer = "p1"
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: dering.instanceId }) === null, "合体したデリングがアタックする")
    answerPending(s, "p1")
    assert(effectiveCost(s, "p1", getCard(WHITE_MAGIC4)) === 4, "ヒットしなければコストは変わらない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}

console.log("=== 078-1 動く：フラッシュで相手の合体アルティメットのブレイヴ1つをデッキの上に戻す ===")
{
    const s = game("u11-078-1-ult-brave")
    const attacker = put(s, "p2", BP3000, 1)
    const host = put(s, "p2", ULT5, 1)
    attachBrave(s, "p2", host, createInstance(PLAIN_BRAVE, s.turn, 0))
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    s.players.p1.hand = [FUSE]
    s.interactiveTargets = true
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでフュージブラストを使う")
    answerPending(s, "p1", "ブレイヴ")
    assert(s.players.p2.deck[0] === PLAIN_BRAVE, "合体アルティメットのブレイヴはデッキの上に戻る")
    assert(onField(s, "p2", host), "アルティメットのホストは場に残る")
    assert(s.players.p2.field.combinedBraves.length === 0, "合体は解ける")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
}

console.log("=== 079-1 動く：相手の効果で相手の手札が2枚増えたら、相手のスピリット2体を手札に戻す ===")
{
    const s = game("u11-079-1")
    const own = put(s, "p1", BP3000, 1)
    own.isRested = true // thenPay のフラッシュ回復の対象
    const a = put(s, "p2", BP3000, 1)
    const b = put(s, "p2", BP3000, 1)
    const c = put(s, "p2", BP6000, 1)
    s.players.p1.burst = GLACIA
    s.players.p1.burstSet = true
    resolveAction(s, "p2", null, { type: "draw", count: 2 })
    answerPending(s, "p1")
    const returned = [a, b, c].filter((i) => !onField(s, "p2", i))
    assert(returned.length === 2, `増えた2枚ぶん、相手のスピリット2体が手札に戻る（実際 ${returned.length}体）`)
    assert(s.players.p2.hand.filter((id) => id === BP3000 || id === BP6000).length === 2, "戻った2体は相手の手札にある")
    assert(s.players.p1.burst === null, "バーストは消費された")
}

console.log("=== X03-2 動く：Lv2でお互いのアルティメット（Lv3〜5）のBPが1000になる ===")
{
    const s = game("u11-x03-2")
    const ownUlt = put(s, "p1", ULT_BP10000, 1)
    attachBrave(s, "p1", ownUlt, createInstance(PLAIN_BRAVE, s.turn, 0))
    const oppUlt = put(s, "p2", ULT_BP10000, 1)
    const oppSp = put(s, "p2", BP6000, 1)
    put(s, "p1", JORM, 2) // Lv2
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ownUlt) === 1000, "自分のアルティメットは合体時BP+込みで1000（Q5254）")
    assert(effectiveBp(s, "p2", oppUlt) === 1000, "相手のアルティメットも1000")
    assert(effectiveBp(s, "p2", oppSp) === 6000, "スピリットのBPは変わらない")
}
console.log("=== X03-2 動かない：Lv6のアルティメットは変えない／Lv5は1000 ===")
{
    const s = game("u11-x03-2-lv6")
    const lv6 = put(s, "p2", ULT_LV6, 4) // Lv6 BP15000
    const lv5 = put(s, "p2", ULT_LV6, 3) // Lv5 BP12000
    put(s, "p1", JORM, 2) // Lv2
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", lv6) === 15000, "Lv6のアルティメットは変えない")
    assert(effectiveBp(s, "p2", lv5) === 1000, "Lv5のアルティメットは1000")
}
console.log("=== X03-2 動かない：白装甲の相手アルティメットには届かない／自分のLv1では働かない ===")
{
    const s = game("u11-x03-2-armor")
    const armored = put(s, "p2", ULT_ARMOR_WHITE, 1)
    put(s, "p1", JORM, 2) // Lv2・白
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", armored) === 10000, "【装甲：白】の相手アルティメットは1000にならない")
}
{
    const s = game("u11-x03-2-lv1")
    const oppUlt = put(s, "p2", ULT_BP10000, 1)
    put(s, "p1", JORM, 1) // Lv1
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", oppUlt) === 10000, "ヨルムンガンドがLv1では働かない")
}

console.log("すべてのチェックに合格しました 🎉（part1318）")
