// smoke パート1312（BS30 u05：F8 braveCostAs・F9 combinedEffectsUsable・F10 costDelta uncombinedOnly）
// 新しく足した部品だけを確かめる（既存の部品だけの節は書かない。#936）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    runTurnStart,
    refreshLevelAsOverrides,
    effectiveBp,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instBaseCost, instIsCombined } from "../../shared/rules"

const X08 = "BS30-X08" // 木星神剣ジュピターセイバー（X08-3 コスト2として扱う／X08-4 合体していないアルティメットすべてコスト+2・BP+5000・効果を使える）
const VENUS = "BS29-063" // 金星神剣ヴィーナスサーベル（既存 braveCostZero→braveCostAs value:0 の移行確認）
const BASE_SPIRIT = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE_SPIRIT), cardId: id, cost, ...extra })
    return id
}
// 合体先のアルティメット（コスト4）
const HOST_ULT = vanilla("TEST-U05-HOST", 4, {
    type: "ultimate",
    colors: ["green"],
    levels: [{ level: 3, cores: 1, bp: 6000 }],
    symbol: ["ultimate"],
    reduction: [],
    effects: [],
})
// 効果を持つアルティメット（コスト3）。常時BP+2000・・Lv4だけのBP+3000・『合体アタック時』ドロー
const TARGET_ULT = vanilla("TEST-U05-ULT", 3, {
    type: "ultimate",
    colors: ["green"],
    levels: [
        { level: 3, cores: 1, bp: 6000 },
        { level: 4, cores: 3, bp: 8000 },
    ],
    symbol: ["ultimate"],
    reduction: [],
    effect: "Lv3･Lv4\nこのアルティメットをBP+2000する。\n\nLv4\nこのアルティメットをBP+3000する。\n『このアルティメットの合体アタック時』\n1枚ドローする。",
    effects: [
        { id: "TEST-U05-ULT-e1", kind: "aura", levels: null, whileCombined: true, aura: { type: "bp", target: "self", amount: 2000 } },
        { id: "TEST-U05-ULT-e2", kind: "keyword", keyword: "soku", levels: [3, 4], whileCombined: true },
        { id: "TEST-U05-ULT-e3", kind: "aura", levels: [4], whileCombined: true, aura: { type: "bp", target: "self", amount: 3000 } },
        { id: "TEST-U05-ULT-e4", kind: "triggered", trigger: "onAttack", levels: null, whileCombined: true, optional: false, action: { type: "draw", count: 1 } },
    ],
})
// 効果を持つスピリット（X08-4 の対象外）
const TARGET_SPIRIT = vanilla("TEST-U05-SP", 3, {
    colors: ["green"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["green"],
    effects: [
        { id: "TEST-U05-SP-e1", kind: "aura", levels: null, whileCombined: true, aura: { type: "bp", target: "self", amount: 2000 } },
    ],
})

function fieldUltimate(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    return inst
}
function fieldSpirit(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}
function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "blue" })
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

console.log("=== F8：X08-3 合体中はこのブレイヴをコスト2として扱う（Q20531） ===")
{
    const s = game("t1312-f8")
    const host = fieldUltimate(s, "p1", HOST_ULT, 1)
    refreshLevelAsOverrides(s)
    assert(instBaseCost(host) === 4, "合体前はコスト4")
    const brave = combine(s, "p1", host, X08)
    assert(instBaseCost(host) === 6, "合体中はホスト4＋ブレイヴ分2＝コスト6（印刷6ではない）")
    // 分離すると戻る
    s.players.p1.field.combinedBraves = s.players.p1.field.combinedBraves.filter((b) => b.instanceId !== brave.instanceId)
    host.braveRefs = []
    refreshLevelAsOverrides(s)
    assert(instBaseCost(host) === 4, "分離後はコスト4に戻る")
    // スピリット状態の X08 は印刷コスト6のまま
    const solo = fieldSpirit(s, "p1", X08, 1)
    refreshLevelAsOverrides(s)
    assert(instBaseCost(solo) === 6, "スピリット状態の X08 はコスト6")
}
{
    // 既存の braveCostAs value:0（移行分）は従来どおりブレイヴ分0
    const s = game("t1312-f8-zero")
    const host = fieldUltimate(s, "p1", HOST_ULT, 1)
    combine(s, "p1", host, VENUS)
    assert(instBaseCost(host) === 4, "BS29-063 合体中はブレイヴ分0でコスト4のまま")
}

console.log("=== F9・F10：X08-4 合体していない自分のアルティメットすべてがコスト+2・BP+5000・効果を使える ===")
{
    const s = game("t1312-f9")
    const host = fieldUltimate(s, "p1", HOST_ULT, 1)
    const target = fieldUltimate(s, "p1", TARGET_ULT, 1) // Lv3
    const spirit = fieldSpirit(s, "p1", TARGET_SPIRIT, 1)
    const oppUlt = fieldUltimate(s, "p2", TARGET_ULT, 1)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", target) === 6000, "合体前はBP+2000が効かない")
    assert(!spiritHasKeyword(s, "p1", target, "soku"), "合体前はを持たない")
    assert(instBaseCost(target) === 3, "合体前はコスト3")

    combine(s, "p1", host, X08)
    // F10：合体していない自分のアルティメットだけコスト+2
    assert(instBaseCost(target) === 5, "合体していない自分のアルティメットはコスト+2で5")
    assert(instBaseCost(host) === 6, "合体しているホストは+2されず、ブレイヴ分2込みで6")
    assert(instBaseCost(spirit) === 3, "自分のスピリットはコスト+2されない")
    assert(instBaseCost(oppUlt) === 3, "相手のアルティメットはコスト+2されない")
    // BP+5000（X08-4）＋自身のBP+2000。Lv4だけの+3000は Lv3 では使えない（Q20532：Lvは無視できない）
    assert(effectiveBp(s, "p1", target) === 6000 + 5000 + 2000, "BP+5000と自身のBP+2000が効き、Lv4の+3000は効かない")
    assert(spiritHasKeyword(s, "p1", target, "soku"), "キーワードを使える")
    assert(effectiveBp(s, "p1", spirit) === 4000, "自分のスピリットの効果は使えるようにならない")
    assert(effectiveBp(s, "p2", oppUlt) === 6000, "相手のアルティメットの効果は使えるようにならない")
    assert(!instIsCombined(target), "対象は合体している扱いにはならない（Q20532）")

    // 後から場に出たアルティメットにも効く
    const late = fieldUltimate(s, "p1", TARGET_ULT, 3) // Lv4
    refreshLevelAsOverrides(s)
    assert(instBaseCost(late) === 5, "後から出たアルティメットもコスト+2")
    assert(effectiveBp(s, "p1", late) === 8000 + 5000 + 2000 + 3000, "Lv4なら Lv4のBP+3000も使える")

    // X08 が離れれば戻る
    s.players.p1.field.combinedBraves = []
    host.braveRefs = []
    refreshLevelAsOverrides(s)
    assert(instBaseCost(target) === 3, "X08が離れればコストは3に戻る")
    assert(effectiveBp(s, "p1", target) === 6000, "X08が離れればBPも戻る")
    assert(!spiritHasKeyword(s, "p1", target, "soku"), "X08が離れればも持たなくなる")
}

console.log("=== F9：『合体アタック時』は付与を受けても発火しない（Q20532） ===")
{
    const s = game("t1312-f9-attack")
    const host = fieldUltimate(s, "p1", HOST_ULT, 1)
    const target = fieldUltimate(s, "p1", TARGET_ULT, 1)
    combine(s, "p1", host, X08)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "attack", instanceId: target.instanceId }) === null, "合体していないアルティメットでアタックする")
    assert(s.players.p1.hand.length === handBefore, "『合体アタック時』のドローは発火しない")
}

console.log("=== CP14X17-1：コスト7以下の自分のアルティメットカードの召喚条件を無視する ===")
{
    // 召喚条件（コスト99以上の自分のスピリット1体以上）を満たせないアルティメットでも、
    // CP14-X17 が Lv1 で場にいれば召喚できる
    const COND_ULT = vanilla("TEST-U05-CONDULT", 7, {
        type: "ultimate",
        colors: ["green"],
        levels: [{ level: 3, cores: 1, bp: 9000 }],
        symbol: ["ultimate"],
        reduction: [],
        effects: [],
        summonCondition: { count: { ownSpirits: { cost: { min: 99 } } }, atLeast: 1 },
    })
    const s = game("t1312-cp14")
    s.players.p1.hand = [COND_ULT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) !== null, "CP14-X17 がいなければ召喚条件を満たせず召喚できない")
    fieldSpirit(s, "p1", "CP14-X17", 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "CP14-X17 Lv1 がいれば召喚条件を無視して召喚できる")
    assert(s.players.p1.field.ultimates.some((i) => i.cardId === COND_ULT), "アルティメットが場に出ている")
}

console.log("=== F8：全体版 braveCostAs は合体スピリットだけ（アイヴァン×X08） ===")
{
    // BS22-050 海皇帝アイヴァン Lv1「お互いの合体スピリットのブレイヴすべてをコスト0として扱う」は
    // 合体アルティメットのブレイヴには効かない（確定規則227行目・Q358〜Q364）
    const PLAIN_BRAVE = vanilla("TEST-U05-BRAVE", 3, {
        type: "brave",
        colors: ["green"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        symbol: ["green"],
        reduction: [],
        effects: [],
    })
    const s = game("t1312-f8-global")
    fieldSpirit(s, "p1", "BS22-050", 1)
    const host = fieldUltimate(s, "p1", HOST_ULT, 1)
    combine(s, "p1", host, X08)
    assert(instBaseCost(host) === 6, "アイヴァンがいても X08 と合体したアルティメットはブレイヴ分2でコスト6")
    const spiritHost = fieldSpirit(s, "p1", TARGET_SPIRIT, 1) // コスト3
    combine(s, "p1", spiritHost, PLAIN_BRAVE) // コスト3の素のブレイヴ
    assert(instBaseCost(spiritHost) === 3, "合体スピリットのブレイヴはアイヴァンで0になりコスト3のまま")
}

console.log("すべてのチェックに合格しました 🎉（part1312）")
