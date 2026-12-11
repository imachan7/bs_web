// smoke パート1320（BS30 u13：青の残り）
// 053-1/2/3・064-1/2/3・082-1/2・083-1/2/3・CP14X20-1/2/3/4
// 053-3（sameFamilyAsHitCard）と 083-1（draw side:"opponent"）は #968 の設計承認で部品を足した
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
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

const MOONBEAR = "BS30-053" // 重剣聖ムーンベア
const CANOPUS = "BS30-064" // 竜骨棍カノープス
const ABYSSAL = "BS30-082" // アビサルカウンター
const GREED = "BS30-083" // グリードサンダー
const HAMMER = "CP14-X20" // 青獣鎚パンザーハンマー
const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, effects: [], ...extra } as never)
    return id
}
const SP2 = vanilla("TEST-U13-SP2", 2, { levels: [{ level: 1, cores: 1, bp: 2000 }] })
const SP3 = vanilla("TEST-U13-SP3", 3, { levels: [{ level: 1, cores: 1, bp: 3000 }] })
const SP4 = vanilla("TEST-U13-SP4", 4, { levels: [{ level: 1, cores: 1, bp: 4000 }] })
const SP5 = vanilla("TEST-U13-SP5", 5, { levels: [{ level: 1, cores: 1, bp: 5000 }] })
const SP6 = vanilla("TEST-U13-SP6", 6, { levels: [{ level: 1, cores: 1, bp: 6000 }] })
// Lv1〜3 のスピリット（064-3 のスピリットホスト）
const SP_LV = vanilla("TEST-U13-SPLV", 4, {
    levels: [
        { level: 1, cores: 1, bp: 4000 }, { level: 2, cores: 2, bp: 6000 }, { level: 3, cores: 3, bp: 9000 },
    ],
})
// Lv3〜5 のアルティメット（064-3・CP14X20-4 のアルティメットホスト）
const ULT_LV = vanilla("TEST-U13-ULTLV", 6, {
    type: "ultimate", symbol: ["ultimate"], reduction: [],
    levels: [{ level: 3, cores: 1, bp: 8000 }, { level: 4, cores: 2, bp: 10000 }, { level: 5, cores: 3, bp: 12000 }],
})
const ULT3 = vanilla("TEST-U13-ULT3", 3, {
    type: "ultimate", symbol: ["ultimate"], reduction: [], levels: [{ level: 3, cores: 1, bp: 6000 }],
})
// 青の軽減2つを持つアルティメット／スピリット（064-1）
const BLUE_ULT = vanilla("TEST-U13-BULT", 6, {
    type: "ultimate", colors: ["blue"], levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: ["blue", "blue"],
})
const BLUE_SP = vanilla("TEST-U13-BSP", 6, { colors: ["blue"], levels: [{ level: 1, cores: 1, bp: 6000 }], reduction: ["blue", "blue"] })
// 召喚条件つきアルティメット（CP14X20-1 用。コスト7と8）
const condUlt = (id: string, cost: number): string =>
    vanilla(id, cost, {
        type: "ultimate", levels: [{ level: 3, cores: 1, bp: 9000 }], symbol: ["ultimate"], reduction: [],
        summonConditionText: "コスト5以上の自分のスピリット1体以上",
        summonCondition: { count: { ownSpirits: { cost: { min: 5 } } }, atLeast: 1 },
    })
const COND_ULT7 = condUlt("TEST-U13-COND7", 7)
const COND_ULT8 = condUlt("TEST-U13-COND8", 8)
// 【Uトリガー】ヒットで相手スピリット1体を破壊するアルティメット（082-1 用。コスト9と8）
const uTrigUlt = (id: string, cost: number): string =>
    vanilla(id, cost, {
        type: "ultimate", symbol: ["ultimate"], reduction: [],
        levels: [{ level: 3, cores: 1, bp: 9000 }, { level: 4, cores: 2, bp: 11000 }, { level: 5, cores: 3, bp: 13000 }],
        effects: [{
            id: `${id}-e1`, kind: "triggered", trigger: "onAttack", levels: [3, 4, 5], optional: false,
            action: { type: "uTrigger", count: 1, hit: [{ type: "destroy", count: 1 }] },
        }],
    })
const ULT9 = uTrigUlt("TEST-U13-ULT9", 9)
const ULT8 = uTrigUlt("TEST-U13-ULT8", 8)
// Uトリガーのヒット札（コスト1）
const GREEN_HIT = vanilla("TEST-U13-GHIT", 1, { colors: ["green"], symbol: ["green"] })
const BLUE_HIT = vanilla("TEST-U13-BHIT", 1, { colors: ["blue"], symbol: ["blue"] })
const PLAIN_BRAVE = vanilla("TEST-U13-BRAVE", 2, {
    type: "brave", levels: [{ level: 1, cores: 1, bp: 2000 }], braveLevels: [{ level: 1, cores: 0, bp: 2000 }], symbol: [],
    braveCondition: { kind: ["spirit", "ultimate"], minCost: 1 },
})
// 053-3 用：系統つきのヒット札と対象
const HIT_BEAST = vanilla("TEST-U13-HITBEAST", 2, { name: "獣頭の札", family: ["獣頭"] })
const HIT_NOFAM = vanilla("TEST-U13-HITNOFAM", 1, { name: "系統なしの札", family: [] })
const HIT_FIRE = vanilla("TEST-U13-HITFIRE", 1, { name: "炎竜の札", family: ["炎竜"] })
const HIT_WATER = vanilla("TEST-U13-HITWATER", 2, { name: "水獣の札", family: ["水獣"] })
const BEAST_SP = vanilla("TEST-U13-BEASTSP", 3, { family: ["獣頭"], levels: [{ level: 1, cores: 1, bp: 3000 }] })
const BEAST_ULT = vanilla("TEST-U13-BEASTULT", 4, {
    type: "ultimate", family: ["獣頭"], symbol: ["ultimate"], reduction: [], levels: [{ level: 3, cores: 1, bp: 7000 }],
})
const FIRE_SP = vanilla("TEST-U13-FIRESP", 3, { family: ["炎竜"], levels: [{ level: 1, cores: 1, bp: 3000 }] })
const WATER_SP = vanilla("TEST-U13-WATERSP", 3, { family: ["水獣"], levels: [{ level: 1, cores: 1, bp: 3000 }] })
// 複数枚ヒットの場面用：Uトリガー2枚置きで同じ系統を破壊するアルティメット（WU付与カードがデータに無いため合成）
const ULT_2HIT = vanilla("TEST-U13-ULT2HIT", 6, {
    type: "ultimate", symbol: ["ultimate"], reduction: [],
    levels: [{ level: 3, cores: 1, bp: 9000 }],
    effects: [{
        id: "TEST-U13-ULT2HIT-e1", kind: "triggered", trigger: "onAttack", levels: [3], optional: false,
        action: { type: "uTrigger", count: 2, hit: [{ type: "destroy", count: 1, filter: { kinds: ["spirit", "ultimate"], sameFamilyAsHitCard: true } }] },
    }],
})
const MOON_TOWER = "BS12-067" // 月光集める塔（自分の手札は相手の効果を受けない）
const NEXUS_CARD = vanilla("TEST-U13-NEXCARD", 3, {
    type: "nexus", levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }], symbol: ["blue"],
})

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "blue" })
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

// 選択待ちに「はい」／指定の候補で答え続ける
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

// トグル選択（予算破壊など）で指定の個体だけを選んで確定する
function togglePick(s: GameState, pid: PlayerId, instanceIds: string[]): void {
    for (const id of instanceIds) {
        const pc = s.pendingChoice
        assert(pc !== null && pc.candidates.includes(id), `候補に ${id} が入っている`)
        act(s, pid, { type: "resolveChoice", instanceId: id })
    }
    if (s.pendingChoice) act(s, pid, { type: "resolveChoice" })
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
        [MOONBEAR, "重剣聖ムーンベア"], [CANOPUS, "竜骨棍カノープス"], [ABYSSAL, "アビサルカウンター"],
        [GREED, "グリードサンダー"], [HAMMER, "青獣鎚パンザーハンマー"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id}は${name}`)
}

console.log("=== 053-1 召喚条件：自分のネクサス1つ以上 ===")
{
    const s = game("u13-053-1-none")
    s.players.p1.hand = [MOONBEAR]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) !== null, "ネクサスが無ければ召喚できない")
    const s2 = game("u13-053-1-opp")
    put(s2, "p2", NEXUS_CARD, 0)
    s2.players.p1.hand = [MOONBEAR]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "相手のネクサスだけでは召喚できない")
    const s3 = game("u13-053-1-own")
    put(s3, "p1", NEXUS_CARD, 0)
    s3.players.p1.hand = [MOONBEAR]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) === null, "自分のネクサスがあれば召喚できる")
    answerPending(s3, "p1")
}

console.log("=== 053-2 動く：【強襲：1】自分のネクサス1つを疲労させることで回復し、もう一度アタックできる ===")
{
    const s = game("u13-053-2")
    const bear = put(s, "p1", MOONBEAR, 1) // Lv3
    const nexus = put(s, "p1", NEXUS_CARD, 0)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: bear.instanceId }) === null, "ムーンベアがアタックする")
    answerPending(s, "p1")
    assert(nexus.isRested === true, "自分のネクサスが疲労する")
    assert(!bear.isRested, "ムーンベアが回復する")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
    // 2回目のアタックでは【強襲：1】はもう使えない
    assert(act(s, "p1", { type: "attack", instanceId: bear.instanceId }) === null, "回復したのでもう一度アタックできる")
    answerPending(s, "p1")
    assert(bear.isRested === true, "2回目は回復しない（ターンに1回）")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}
console.log("=== 053-2 動かない：断ればネクサスも疲労せず回復もしない／ネクサスが無ければ聞かれない ===")
{
    const s = game("u13-053-2-decline")
    s.interactiveTargets = true
    const bear = put(s, "p1", MOONBEAR, 1)
    const nexus = put(s, "p1", NEXUS_CARD, 0)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: bear.instanceId }) === null, "ムーンベアがアタックする")
    // pay の確認は「発動する」だけが出て、断るのはスキップ（空の resolveChoice）
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "pay の確認が出る")
    act(s, "p1", { type: "resolveChoice" })
    assert(!nexus.isRested, "断ればネクサスは疲労しない")
    assert(bear.isRested === true, "断れば回復しない")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")

    const s2 = game("u13-053-2-nonexus")
    const bear2 = put(s2, "p1", MOONBEAR, 1)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: bear2.instanceId }) === null, "ネクサス無しでもアタックはできる")
    assert(s2.pendingChoice === null, "疲労させるネクサスが無ければ確認は出ない")
    assert(bear2.isRested === true, "回復しない")
    assert(takeLifeAndResolve(s2, "p2") === null, "相手はライフで受ける")
}

console.log("=== 053-3 動く：ヒットした札と同じ系統の相手スピリット/アルティメット1体を破壊する ===")
{
    const s = game("u13-053-3")
    s.interactiveTargets = true
    const bear = put(s, "p1", MOONBEAR, 2) // Lv4
    attachBrave(s, "p1", bear, createInstance(PLAIN_BRAVE, s.turn, 0))
    const beastSp = put(s, "p2", BEAST_SP, 1) // 系統「獣頭」
    const beastUlt = put(s, "p2", BEAST_ULT, 1) // 系統「獣頭」のアルティメット
    const fireSp = put(s, "p2", FIRE_SP, 1) // 系統「炎竜」
    s.players.p2.deck = [HIT_BEAST, ...Array.from({ length: 39 }, () => BASE)]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: bear.instanceId }) === null, "合体ムーンベアがアタックする")
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "target", "破壊対象の選択が出る（ヒット札1枚なので札は選ばせない）")
    assert(pc!.candidates.includes(beastSp.instanceId), "同じ系統のスピリットが候補に入る")
    assert(pc!.candidates.includes(beastUlt.instanceId), "同じ系統のアルティメットも候補に入る")
    assert(!pc!.candidates.includes(fireSp.instanceId), "違う系統のスピリットは候補に入らない")
    act(s, "p1", { type: "resolveChoice", instanceId: beastSp.instanceId })
    assert(!onField(s, "p2", beastSp), "同じ系統のスピリットが破壊される")
    assert(onField(s, "p2", beastUlt) && onField(s, "p2", fireSp), "選ばなかった相手は残る")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}
console.log("=== 053-3 動かない：系統を持たない札がヒットしたら不発 ===")
{
    const s = game("u13-053-3-nofam")
    s.interactiveTargets = true
    const bear = put(s, "p1", MOONBEAR, 2) // Lv4
    attachBrave(s, "p1", bear, createInstance(PLAIN_BRAVE, s.turn, 0))
    const beastSp = put(s, "p2", BEAST_SP, 1)
    s.players.p2.deck = [HIT_NOFAM, ...Array.from({ length: 39 }, () => BASE)]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: bear.instanceId }) === null, "合体ムーンベアがアタックする")
    assert(s.pendingChoice === null, "対象選択は出ない")
    assert(onField(s, "p2", beastSp), "相手のスピリットは破壊されない")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}
console.log("=== 053-3 動く：複数枚ヒットしたら先にヒット札1枚を選び、その系統で対象を選ぶ ===")
{
    const s = game("u13-053-3-multi")
    s.interactiveTargets = true
    const ult = put(s, "p1", ULT_2HIT, 1)
    const fireSp = put(s, "p2", FIRE_SP, 1)
    const waterSp = put(s, "p2", WATER_SP, 1)
    s.players.p2.deck = [HIT_FIRE, HIT_WATER, ...Array.from({ length: 38 }, () => BASE)]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "Uトリガー2枚置きのアルティメットがアタックする")
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option", "先にヒット札の選択が出る")
    assert(pc!.options!.some((o) => o.includes("炎竜の札")), "炎竜の札が選択肢にある")
    assert(pc!.options!.some((o) => o.includes("水獣の札")), "水獣の札が選択肢にある")
    act(s, "p1", { type: "resolveChoice", option: pc!.options!.find((o) => o.includes("水獣の札"))! })
    const pc2 = s.pendingChoice
    if (pc2 !== null) {
        assert(pc2.candidates.includes(waterSp.instanceId), "選んだ札と同じ系統が候補に入る")
        assert(!pc2.candidates.includes(fireSp.instanceId), "もう一方の札の系統は候補に入らない（和集合ではない）")
        act(s, "p1", { type: "resolveChoice", instanceId: waterSp.instanceId })
    }
    assert(!onField(s, "p2", waterSp), "選んだ系統のスピリットが破壊される")
    assert(onField(s, "p2", fireSp), "選ばなかった系統のスピリットは残る")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}

console.log("=== 064-1 動く：スピリットソウル：青（アルティメット召喚時だけ青シンボル1つとして扱う） ===")
{
    const s = game("u13-064-1")
    assert(effectiveCost(s, "p1", getCard(BLUE_ULT)) === 6, "カノープスがいなければ軽減なし")
    put(s, "p1", CANOPUS, 1)
    assert(effectiveCost(s, "p1", getCard(BLUE_ULT)) === 5, "アルティメットの召喚では青シンボル1つぶん軽減する")
    assert(effectiveCost(s, "p1", getCard(BLUE_SP)) === 6, "スピリットの召喚では軽減しない")
}
console.log("=== 064-1 動かない：合体中は足されない ===")
{
    const s = game("u13-064-1-combined")
    const host = put(s, "p1", SP3, 1)
    attachBrave(s, "p1", host, createInstance(CANOPUS, s.turn, 0))
    assert(effectiveCost(s, "p1", getCard(BLUE_ULT)) === 6, "合体中は青シンボルを足さない")
}

console.log("=== 064-2 合体条件：コスト3以上のスピリット/アルティメット ===")
{
    const s = game("u13-064-2-sp")
    const host = put(s, "p1", SP3, 1)
    s.players.p1.hand = [CANOPUS]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト3スピリットに合体できる")
    const s2 = game("u13-064-2-ult")
    const host2 = put(s2, "p1", ULT_LV, 1)
    s2.players.p1.hand = [CANOPUS]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId }) === null,
        "コスト6アルティメットに合体できる")
    const s3 = game("u13-064-2-low")
    const low = put(s3, "p1", SP2, 1)
    s3.players.p1.hand = [CANOPUS]
    assert(act(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: low.instanceId }) !== null,
        "コスト2スピリットには合体できない")
}

console.log("=== 064-3 動く：合体スピリットのアタック時、ホストは最大Lvとして扱われる ===")
{
    const s = game("u13-064-3-sp")
    const host = put(s, "p1", SP_LV, 1) // Lv1 BP4000
    attachBrave(s, "p1", host, createInstance(CANOPUS, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(currentLevel(host).level === 1, "アタック前はLv1")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(currentLevel(host).level === 3, `アタック中は最大Lv3として扱われる（実際 Lv${currentLevel(host).level}）`)
    assert(effectiveBp(s, "p1", host) === 11000, `BPはLv3の9000＋ブレイヴ2000（実際 ${effectiveBp(s, "p1", host)}）`)
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
    assert(currentLevel(host).level === 1, "バトルが終わればLv1に戻る")
}
console.log("=== 064-3 動く：合体アルティメットのアタック時も最大Lv（Lv3→Lv5） ===")
{
    const s = game("u13-064-3-ult")
    const host = put(s, "p1", ULT_LV, 1) // Lv3 BP8000
    attachBrave(s, "p1", host, createInstance(CANOPUS, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(currentLevel(host).level === 3, "アタック前はLv3")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s, "p1")
    assert(currentLevel(host).level === 5, `アタック中は最大Lv5として扱われる（実際 Lv${currentLevel(host).level}）`)
    assert(effectiveBp(s, "p1", host) === 14000, `BPはLv5の12000＋ブレイヴ2000（実際 ${effectiveBp(s, "p1", host)}）`)
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}
console.log("=== 064-3 動かない：ブロック時・未合体では最大Lvにならない ===")
{
    const s = game("u13-064-3-block")
    const host = put(s, "p1", SP_LV, 1) // Lv1
    attachBrave(s, "p1", host, createInstance(CANOPUS, s.turn, 0))
    const attacker = put(s, "p2", SP4, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    answerPending(s, "p2")
    assert(declareBlock(s, "p1", host.instanceId) === null, "合体スピリットでブロックする")
    answerPending(s, "p1")
    answerPending(s, "p2")
    assert(currentLevel(host).level === 1, `ブロック時はLv1のまま（実際 Lv${currentLevel(host).level}）`)
    closeFlash(s)

    const s2 = game("u13-064-3-alone")
    const alone = put(s2, "p1", CANOPUS, 1) // Lv1 BP2000
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: alone.instanceId }) === null, "未合体のカノープスがアタックする")
    answerPending(s2, "p1")
    assert(currentLevel(alone).level === 1, "未合体ではLvは変わらない")
    assert(takeLifeAndResolve(s2, "p2") === null, "相手はライフで受ける")
}

console.log("=== 082-1 動く：緑でヒットし、バトル中のコスト9アルティメットを破壊してヒット効果を止める ===")
{
    const s = game("u13-082-1-green")
    s.interactiveTargets = true
    const ult = put(s, "p1", ULT9, 1)
    const victim = put(s, "p2", SP3, 1)
    s.players.p2.deck = [GREEN_HIT, ...Array.from({ length: 39 }, () => BASE)]
    s.players.p2.hand = [ABYSSAL]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "コスト9アルティメットがアタックする")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "トリガーカウンターの確認が相手に出る")
    answerPending(s, "p2", "発動する")
    assert(!onField(s, "p1", ult), "バトル中のコスト9アルティメットが破壊される")
    assert(onField(s, "p2", victim), "ヒット効果は発揮されず、自分のスピリットは残る")
    assert(s.players.p2.trashCards.includes(ABYSSAL), "アビサルカウンターは使ってトラッシュへ行く")
}
console.log("=== 082-1 動く：青でヒットしても破壊できる ===")
{
    const s = game("u13-082-1-blue")
    s.interactiveTargets = true
    const ult = put(s, "p1", ULT9, 1)
    const victim = put(s, "p2", SP3, 1)
    s.players.p2.deck = [BLUE_HIT, ...Array.from({ length: 39 }, () => BASE)]
    s.players.p2.hand = [ABYSSAL]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "コスト9アルティメットがアタックする")
    answerPending(s, "p2", "発動する")
    assert(!onField(s, "p1", ult), "青でヒットしても破壊される")
    assert(onField(s, "p2", victim), "ヒット効果は発揮されない")
}
console.log("=== 082-1 動かない：赤でヒットしたら使えても破壊できず、ヒット効果が発揮される ===")
{
    const s = game("u13-082-1-red")
    s.interactiveTargets = true
    const ult = put(s, "p1", ULT9, 1)
    const victim = put(s, "p2", SP3, 1)
    s.players.p2.deck = [BASE, ...Array.from({ length: 39 }, () => BASE)] // 赤コスト1
    s.players.p2.hand = [ABYSSAL]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "コスト9アルティメットがアタックする")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "対象がいれば赤ヒットでも確認は出る")
    answerPending(s, "p2", "発動する")
    assert(onField(s, "p1", ult), "赤ヒットでは破壊されない")
    answerPending(s, "p1") // ヒット効果の対象選択
    assert(!onField(s, "p2", victim), "ヒット効果が発揮され、自分のスピリットが破壊される")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}
console.log("=== 082-1 動かない：バトル中のアルティメットがコスト8なら使えない ===")
{
    const s = game("u13-082-1-cost8")
    s.interactiveTargets = true
    const ult = put(s, "p1", ULT8, 1)
    const victim = put(s, "p2", SP3, 1)
    s.players.p2.deck = [GREEN_HIT, ...Array.from({ length: 39 }, () => BASE)]
    s.players.p2.hand = [ABYSSAL]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "コスト8アルティメットがアタックする")
    assert(!(s.pendingChoice !== null && s.pendingChoice.pid === "p2"), "コスト8ではトリガーカウンターの確認が出ない")
    answerPending(s, "p1") // ヒット効果の対象選択
    assert(onField(s, "p1", ult), "コスト8アルティメットは残る")
    assert(!onField(s, "p2", victim), "ヒット効果が発揮される")
    assert(s.players.p2.hand.includes(ABYSSAL), "アビサルカウンターは手札に残る")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}

console.log("=== 082-2 動く：フラッシュで相手の合体スピリットのブレイヴ1つを破壊する ===")
{
    const s = game("u13-082-2-brave")
    s.interactiveTargets = true
    const attacker = put(s, "p1", SP3, 1)
    const host = put(s, "p2", SP4, 1)
    const brave = createInstance(PLAIN_BRAVE, s.turn, 0)
    attachBrave(s, "p2", host, brave)
    s.players.p1.hand = [ABYSSAL]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    answerPending(s, "p1")
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでアビサルカウンターを使う")
    answerPending(s, "p1", "ブレイヴ1つを破壊する")
    assert(onField(s, "p2", host), "ホストは残る")
    assert((host.braveRefs ?? []).length === 0, "ブレイヴが破壊される")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}
console.log("=== 082-2 動く：フラッシュでコスト3以下の相手のスピリット/アルティメット1体を破壊する ===")
{
    const s = game("u13-082-2-destroy")
    s.interactiveTargets = true
    const attacker = put(s, "p1", SP3, 1)
    const small = put(s, "p2", SP3, 1)
    const big = put(s, "p2", SP4, 1)
    s.players.p1.hand = [ABYSSAL]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    answerPending(s, "p1")
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでアビサルカウンターを使う")
    // モード選択のあと対象選択が出る。対象はコスト3だけが候補のはず
    const pc = s.pendingChoice
    assert(pc !== null && pc.kind === "option", "モード選択が出る")
    const mode = pc!.options!.find((o) => o.includes("コスト3以下"))!
    act(s, "p1", { type: "resolveChoice", option: mode })
    const pc2 = s.pendingChoice
    if (pc2 !== null) {
        assert(pc2.candidates.includes(small.instanceId), "コスト3スピリットが候補に入る")
        assert(!pc2.candidates.includes(big.instanceId), "コスト4スピリットは候補に入らない")
        act(s, "p1", { type: "resolveChoice", instanceId: small.instanceId })
    }
    assert(!onField(s, "p2", small), "コスト3スピリットが破壊される")
    assert(onField(s, "p2", big), "コスト4スピリットは残る")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")

    const s2 = game("u13-082-2-destroy-ult")
    s2.interactiveTargets = true
    const attacker2 = put(s2, "p1", SP3, 1)
    const ult = put(s2, "p2", ULT3, 1)
    s2.players.p1.hand = [ABYSSAL]
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: attacker2.instanceId }) === null, "アタックする")
    answerPending(s2, "p1")
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュで使う")
    answerPending(s2, "p1", "コスト3以下")
    assert(!onField(s2, "p2", ult), "コスト3アルティメットも破壊できる")
    closeFlash(s2)
    takeLifeAndResolve(s2, "p2")
}
console.log("=== 082-2 動かない：どちらの対象もいなければフラッシュで使えない ===")
{
    const s = game("u13-082-2-none")
    const attacker = put(s, "p1", SP3, 1)
    put(s, "p2", SP4, 1) // 未合体・コスト4
    s.players.p1.hand = [ABYSSAL]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    answerPending(s, "p1")
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "対象がいなければ使えない")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}

console.log("=== 083-1/2 動く：相手の手札5枚以上で全破棄→相手2枚ドロー、その後コストを払ってフラッシュ効果 ===")
{
    const s = game("u13-083-1")
    s.interactiveTargets = true
    const a = put(s, "p2", SP2, 1)
    const b = put(s, "p2", SP3, 1)
    s.players.p1.burst = GREED
    s.players.p1.burstSet = true
    s.players.p2.hand = [BASE, BASE, BASE, BASE, BASE]
    const reserveBefore = s.players.p1.reserve
    resolveAction(s, "p2", null, { type: "draw", count: 1 })
    // バースト発動の確認→083-1 の pay 確認→thenPay の確認。予算選択が出たら止める
    for (let i = 0; i < 8 && s.pendingChoice && s.pendingChoice.kind === "option"; i++) {
        const pc = s.pendingChoice
        const yes = pc.options!.find((o) => /はい|する/.test(o) && !/しない/.test(o))
        act(s, "p1", { type: "resolveChoice", option: yes ?? pc.options![0]! })
    }
    assert(s.players.p2.hand.length === 2, `相手の手札は全破棄されて2枚ドロー（実際 ${s.players.p2.hand.length}枚）`)
    assert(s.players.p2.deck.length === 37, `相手のデッキは誘発ドロー1枚＋083-1の2枚で37枚（実際 ${s.players.p2.deck.length}枚）`)
    assert(s.players.p1.reserve === reserveBefore - 5, `thenPay のコスト5を支払う（${reserveBefore}→${s.players.p1.reserve}）`)
    togglePick(s, "p1", [a.instanceId, b.instanceId])
    assert(!onField(s, "p2", a) && !onField(s, "p2", b), "コスト合計5までの相手スピリットが破壊される")
    assert(s.players.p1.burst === null, "バーストは消費された")
}
console.log("=== 083-1 動かない：解決時に相手の手札が5枚未満なら破棄もドローもしない（thenPay は進む） ===")
{
    const s = game("u13-083-1-few")
    s.interactiveTargets = true
    s.players.p1.burst = GREED
    s.players.p1.burstSet = true
    s.players.p2.hand = [BASE, BASE, BASE]
    resolveAction(s, "p2", null, { type: "draw", count: 1 }) // 手札4枚になる
    const prompts: string[] = []
    for (let i = 0; i < 8 && s.pendingChoice && s.pendingChoice.kind === "option"; i++) {
        const pc = s.pendingChoice
        prompts.push(pc.prompt)
        if (pc.prompt.includes("コスト5")) {
            act(s, "p1", { type: "resolveChoice" }) // thenPay は断る
        } else {
            const yes = pc.options!.find((o) => /はい|する/.test(o) && !/しない/.test(o))
            act(s, "p1", { type: "resolveChoice", option: yes ?? pc.options![0]! })
        }
    }
    assert(prompts.length === 2, `確認はバースト発動と thenPay の2つだけ（実際 ${prompts.length}つ）`)
    assert(s.players.p2.hand.length === 4, "相手の手札は破棄されない")
    assert(s.players.p2.deck.length === 39, "相手はドローしない")
}
console.log("=== 083-1 動かない：相手の手札が耐性を持つとき確認を出さず破棄もドローもしない ===")
{
    const s = game("u13-083-1-immune")
    s.interactiveTargets = true
    put(s, "p2", MOON_TOWER, 0) // Lv1：自分の手札は相手の効果を受けない
    s.players.p1.burst = GREED
    s.players.p1.burstSet = true
    s.players.p2.hand = [BASE, BASE, BASE, BASE, BASE]
    resolveAction(s, "p2", null, { type: "draw", count: 1 }) // 手札6枚
    const prompts: string[] = []
    for (let i = 0; i < 8 && s.pendingChoice && s.pendingChoice.kind === "option"; i++) {
        const pc = s.pendingChoice
        prompts.push(pc.prompt)
        if (pc.prompt.includes("コスト5")) {
            act(s, "p1", { type: "resolveChoice" }) // thenPay は断る
        } else {
            const yes = pc.options!.find((o) => /はい|する/.test(o) && !/しない/.test(o))
            act(s, "p1", { type: "resolveChoice", option: yes ?? pc.options![0]! })
        }
    }
    assert(prompts.length === 2, `確認はバースト発動と thenPay の2つだけ（実際 ${prompts.length}つ）`)
    assert(s.players.p2.hand.length === 6, "耐性があるので相手の手札は破棄されない")
    assert(s.players.p2.deck.length === 39, "相手はドローしない")
}
console.log("=== 083-1 動かない：相手のデッキが2枚未満なら破棄もしない ===")
{
    const s = game("u13-083-1-deck")
    s.interactiveTargets = true
    s.players.p1.burst = GREED
    s.players.p1.burstSet = true
    s.players.p2.hand = [BASE, BASE, BASE, BASE, BASE]
    s.players.p2.deck = [BASE]
    resolveAction(s, "p2", null, { type: "draw", count: 1 }) // 手札6枚・デッキ0枚
    const prompts: string[] = []
    for (let i = 0; i < 8 && s.pendingChoice && s.pendingChoice.kind === "option"; i++) {
        const pc = s.pendingChoice
        prompts.push(pc.prompt)
        if (pc.prompt.includes("コスト5")) {
            act(s, "p1", { type: "resolveChoice" }) // thenPay は断る
        } else {
            const yes = pc.options!.find((o) => /はい|する/.test(o) && !/しない/.test(o))
            act(s, "p1", { type: "resolveChoice", option: yes ?? pc.options![0]! })
        }
    }
    assert(prompts.length === 2, `確認はバースト発動と thenPay の2つだけ（実際 ${prompts.length}つ）`)
    assert(s.players.p2.hand.length === 6, "相手の手札は破棄されない")
}

console.log("=== 083-3 動く：フラッシュでコスト合計5まで相手のスピリットを破壊する ===")
{
    const s = game("u13-083-3")
    s.interactiveTargets = true
    const attacker = put(s, "p1", SP3, 1)
    const a = put(s, "p2", SP2, 1)
    const b = put(s, "p2", SP3, 1)
    const big = put(s, "p2", SP5, 1)
    const ult = put(s, "p2", ULT3, 1)
    s.players.p1.hand = [GREED]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    answerPending(s, "p1")
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュでグリードサンダーを使う")
    const pc = s.pendingChoice
    assert(pc !== null && !pc.candidates.includes(ult.instanceId), "アルティメットは候補に入らない（スピリットだけ）")
    togglePick(s, "p1", [a.instanceId, b.instanceId])
    assert(!onField(s, "p2", a) && !onField(s, "p2", b), "コスト2＋コスト3（合計5）が破壊される")
    assert(onField(s, "p2", big), "選ばなかったコスト5は残る")
    assert(onField(s, "p2", ult), "アルティメットは残る")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}
console.log("=== 083-3 動く：破壊できる相手がいなくても使える（0体で確定） ===")
{
    const s = game("u13-083-3-zero")
    s.interactiveTargets = true
    const attacker = put(s, "p1", SP3, 1)
    const big = put(s, "p2", SP6, 1) // コスト6で予算5を超える
    s.players.p1.hand = [GREED]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックする")
    answerPending(s, "p1")
    act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "対象が0体でも使える")
    togglePick(s, "p1", [])
    assert(onField(s, "p2", big), "コスト6は破壊されない")
    assert(s.players.p1.trashCards.includes(GREED), "グリードサンダーは使ってトラッシュへ行く")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}

console.log("=== CP14X20-1 動く：コスト7以下のアルティメットの召喚条件を無視する ===")
{
    const s = game("u13-cpx20-1")
    put(s, "p1", HAMMER, 1)
    s.players.p1.hand = [COND_ULT7]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "条件を満たさなくてもコスト7は召喚できる")
    answerPending(s, "p1")
    const s2 = game("u13-cpx20-1-cost8")
    put(s2, "p1", HAMMER, 1)
    s2.players.p1.hand = [COND_ULT8]
    assert(act(s2, "p1", { type: "summon", handIndex: 0 }) !== null, "コスト8は召喚条件を無視できない")
    const s3 = game("u13-cpx20-1-combined")
    const host = put(s3, "p1", SP2, 1) // 合体コスト4（条件のコスト5以上を満たさない）
    attachBrave(s3, "p1", host, createInstance(HAMMER, s3.turn, 0))
    s3.players.p1.hand = [COND_ULT7]
    assert(act(s3, "p1", { type: "summon", handIndex: 0 }) !== null, "合体中は召喚条件を無視しない")
}

console.log("=== CP14X20-2 合体条件：コスト3以上のスピリット/アルティメット ===")
{
    const s = game("u13-cpx20-2")
    const host = put(s, "p1", SP3, 1)
    s.players.p1.hand = [HAMMER]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null,
        "コスト3スピリットに合体できる")
    const s2 = game("u13-cpx20-2-low")
    const low = put(s2, "p1", SP2, 1)
    s2.players.p1.hand = [HAMMER]
    assert(act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: low.instanceId }) !== null,
        "コスト2スピリットには合体できない")
}

console.log("=== CP14X20-3 動く：合体中、自分の究極シンボルを青のシンボルとしても扱う ===")
{
    const s = game("u13-cpx20-3")
    const host = put(s, "p1", SP4, 1) // 赤シンボル
    put(s, "p1", ULT_LV, 1) // 究極シンボル
    const before = countSymbols(s.players.p1, ["blue"])
    attachBrave(s, "p1", host, createInstance(HAMMER, s.turn, 0))
    refreshLevelAsOverrides(s)
    const after = countSymbols(s.players.p1, ["blue"])
    assert(after === before + 1, `合体で青シンボルが1つ増える（${before}→${after}）`)
}

console.log("=== CP14X20-4 動く：合体アルティメットのアタック時、コスト3以下の相手スピリット1体を破壊する ===")
{
    const s = game("u13-cpx20-4")
    const host = put(s, "p1", ULT_LV, 1)
    attachBrave(s, "p1", host, createInstance(HAMMER, s.turn, 0))
    const small = put(s, "p2", SP3, 1)
    const big = put(s, "p2", SP4, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体アルティメットがアタックする")
    const pc = s.pendingChoice
    if (pc !== null) {
        assert(pc.candidates.includes(small.instanceId), "コスト3スピリットが候補に入る")
        assert(!pc.candidates.includes(big.instanceId), "コスト4スピリットは候補に入らない")
    }
    answerPending(s, "p1")
    assert(!onField(s, "p2", small), "コスト3スピリットが破壊される")
    assert(onField(s, "p2", big), "コスト4スピリットは残る")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")
}
console.log("=== CP14X20-4 動かない：合体スピリットのアタック時・相手がアルティメットだけでは破壊しない ===")
{
    const s = game("u13-cpx20-4-spirit")
    const host = put(s, "p1", SP4, 1)
    attachBrave(s, "p1", host, createInstance(HAMMER, s.turn, 0))
    const small = put(s, "p2", SP3, 1)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットがアタックする")
    answerPending(s, "p1")
    assert(onField(s, "p2", small), "ホストがスピリットなら破壊しない")
    assert(takeLifeAndResolve(s, "p2") === null, "相手はライフで受ける")

    const s2 = game("u13-cpx20-4-ultonly")
    const host2 = put(s2, "p1", ULT_LV, 1)
    attachBrave(s2, "p1", host2, createInstance(HAMMER, s2.turn, 0))
    const ult = put(s2, "p2", ULT3, 1)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "合体アルティメットがアタックする")
    answerPending(s2, "p1")
    assert(onField(s2, "p2", ult), "コスト3アルティメットは破壊されない（スピリットだけ）")
    assert(takeLifeAndResolve(s2, "p2") === null, "相手はライフで受ける")
}

console.log("すべてのチェックに合格しました 🎉（part1320）")
