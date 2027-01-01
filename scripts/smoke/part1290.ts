// smoke パート1290（BS29 u01：F1 ignoreBraveCondition の braveFamily・kind:"keyword" の hostKinds・
// braveExtraMinCostFor のブレイヴごと判定、F2 combineOwnBrave の付け替え拡張と pay の CHECKER、
// F3 EffectCounter の ownBraves・ownColorSymbols の SymbolMark 化・fireEffect の includeCombinedBraves。issue #855）
// 新しく足した部品だけを、動く場面と動かない場面で確認する
import { assert, createGame, createInstance, fireFieldEventTriggers, getCard, refreshLevelAsOverrides, resolveAction, resolveMagic, runTurnStart, spiritHasKeyword } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { braveCombineOntoSelfCandidates, countSymbols, currentLevel, matchesBraveCondition } from "../../shared/rules"
import { braveCombineCandidates as braveCombineCandidatesFromSummon } from "../../shared/summon"
import { braveExtraMinCostFor } from "../../shared/rules/constraints"
import { countEffectCounter } from "../../server/src/logic/EffectModules"
import { unpayablePayReason } from "../../server/src/logic/actions/pay"
import { kyoshuLimitOf } from "../../server/src/logic/keywords/kyoshu"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KENSEI = "BS29-004" // 熱血剣聖リューマン・バーンカラー（剣聖・コスト4）
const SIGURD = "BS29-025" // 英雄剣聖シグルド
const OLIVIEL = "BS29-032" // 剣聖楽師オリヴィエル
const HYDRA = "BS29-039" // 剣聖海獣ソードハイドラ
const TENAGA = "BS29-019" // 剣聖甲蟲テナガコガネ
const MERCURY = "BS29-065" // 水星神剣マーキュリーブレイド（剣刃ブレイヴ。合体条件：コスト5以上のアルティメット）
const ISHIKEN = "BS29-066" // 大地穿つ石剣（ネクサス）
const DIST = "BS21-X06" // 異海神ディスト・ルクシオン（Lv2：相手のブレイヴの合体条件にコスト7以上を追加）

const BRAVE_A = "TEST-U01-BRAVE-A" // 剣刃・シンボルなし・合体条件コスト5以上
const BRAVE_B = "TEST-U01-BRAVE-B" // 剣刃・青シンボル・合体条件コスト3以上のアルティメット
const BRAVE_C = "TEST-U01-BRAVE-C" // 甲竜（剣刃でない）・シンボルなし・合体条件コスト5以上・召喚時ドロー5
const BRAVE_D = "TEST-U01-BRAVE-D" // 剣刃・赤シンボル・召喚時 Lv1=ドロー1／Lv2=ドロー3
const ULT7 = "TEST-U01-ULT7" // アルティメット・コスト7・極シンボル1つ
const ULTW = "TEST-U01-ULTW" // アルティメット・極シンボル2つ
const ULT3 = "TEST-U01-ULT3" // アルティメット・コスト3
const ULT2 = "TEST-U01-ULT2" // アルティメット・コスト2
const HOST = "TEST-U01-HOST" // シンボルなしのスピリット（ホスト用）
const GREEN = "TEST-U01-GREEN" // 緑シンボルのスピリット
const RENSA_SP = "TEST-U01-RENSA" // 【連鎖】持ちのスピリット

function braveBase(id: string, name: string, family: string[], symbol: string[], braveCondition: unknown, extra: Record<string, unknown> = {}): never {
    return {
        ...getCard(MERCURY),
        cardId: id,
        name,
        family,
        symbol,
        cost: 3,
        reduction: [],
        braveCondition,
        braveConditionText: "",
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        effects: [],
        ...extra,
    } as never
}
CARD_DB.set(BRAVE_A, braveBase(BRAVE_A, "剣刃テストA", ["剣刃"], [], { minCost: 5 }))
CARD_DB.set(BRAVE_B, braveBase(BRAVE_B, "剣刃テストB", ["剣刃"], ["blue"], { kind: "ultimate", minCost: 3 }))
CARD_DB.set(BRAVE_C, braveBase(BRAVE_C, "甲竜テストC", ["甲竜"], [], { minCost: 5 }, {
    effects: [{ id: "TEST-U01-BRAVE-C-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 5 } }],
}))
CARD_DB.set(BRAVE_D, braveBase(BRAVE_D, "剣刃テストD", ["剣刃"], ["red"], { minCost: 5 }, {
    levels: [{ level: 1, cores: 1, bp: 3000 }, { level: 2, cores: 3, bp: 5000 }],
    effects: [
        { id: "TEST-U01-BRAVE-D-e1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } },
        { id: "TEST-U01-BRAVE-D-e2", kind: "triggered", trigger: "onSummon", levels: [2], optional: false, action: { type: "draw", count: 3 } },
    ],
}))
function ultBase(id: string, name: string, cost: number, symbol: string[]): never {
    return {
        ...getCard("SD25-X02"),
        cardId: id,
        name,
        cost,
        reduction: [],
        family: [],
        symbol,
        levels: [
            { level: 3, cores: 1, bp: 9000 },
            { level: 4, cores: 3, bp: 11000 },
            { level: 5, cores: 5, bp: 13000 },
        ],
        effects: [],
    } as never
}
CARD_DB.set(ULT7, ultBase(ULT7, "アルティメットテスト7", 7, ["ultimate"]))
CARD_DB.set(ULTW, ultBase(ULTW, "アルティメットテストW", 9, ["ultimate", "ultimate"]))
CARD_DB.set(ULT3, ultBase(ULT3, "アルティメットテスト3", 3, ["ultimate"]))
CARD_DB.set(ULT2, ultBase(ULT2, "アルティメットテスト2", 2, ["ultimate"]))
CARD_DB.set(HOST, { ...getCard(VANILLA), cardId: HOST, name: "ホストテスト", cost: 4, reduction: [], symbol: [], effects: [] } as never)
CARD_DB.set(GREEN, { ...getCard(VANILLA), cardId: GREEN, name: "緑テスト", colors: ["green"], cost: 1, reduction: ["green"], symbol: ["green"], effects: [] } as never)
CARD_DB.set(RENSA_SP, {
    ...getCard(VANILLA),
    cardId: RENSA_SP,
    name: "連鎖テスト",
    effects: [{ id: "TEST-U01-RENSA-e1", kind: "triggered", keyword: "rensa", trigger: "onSummon", levels: [1, 2, 3], optional: false, action: { type: "draw", count: 1 } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KENSEI).name === "熱血剣聖リューマン・バーンカラー" && getCard(KENSEI).type === "spirit", "004")
    assert(getCard(MERCURY).type === "brave" && JSON.stringify(getCard(MERCURY).braveCondition) === JSON.stringify({ kind: "ultimate", minCost: 5 }), "065 の合体条件")
    const e2 = getCard(KENSEI).effects.find((e) => e.id === "BS29-004-e2")
    assert(e2 !== undefined && e2.kind === "constraint" && e2.constraint.type === "ignoreBraveCondition" && e2.constraint.braveFamily === "剣刃", "004-2 は braveFamily 付き ignoreBraveCondition")
    const m2 = getCard(MERCURY).effects.find((e) => e.id === "BS29-065-e2")
    assert(m2 !== undefined && m2.kind === "keyword" && m2.keyword === "kyoshu" && m2.hostKinds?.includes("ultimate") === true, "065-2(強襲) は hostKinds:[ultimate]")
    const i1 = getCard(ISHIKEN).effects.find((e) => e.id === "BS29-066-e1")
    assert(i1 !== undefined && i1.kind === "symbolAddGrant" && typeof i1.counter === "object" && i1.counter !== null && "ownBraves" in i1.counter && i1.counter.ownBraves.symbolCount === 0, "066-1 は ownBraves カウンタ")
    const t3 = getCard(TENAGA).effects.find((e) => e.id === "BS29-019-e3")
    assert(t3 !== undefined && t3.kind === "activated" && t3.action.type === "combineOwnBrave" && t3.action.alsoCombinedBraves === true && t3.action.hostUncombinedOnly === true, "019-3 は付け替え拡張")
    const s3 = getCard(SIGURD).effects.find((e) => e.id === "BS29-025-e3")
    assert(s3 !== undefined && s3.kind === "triggered" && s3.action.type === "pay" && s3.action.cost.type === "combineOwnBrave" && s3.action.cost.hostSelf === true, "025-3 は pay の cost が combineOwnBrave")
    const o2 = getCard(OLIVIEL).effects.find((e) => e.id === "BS29-032-e2")
    assert(o2 !== undefined && o2.kind === "triggered" && o2.action.type === "fireEffect" && o2.action.includeCombinedBraves === true, "032-2 は includeCombinedBraves")
    const x1 = getCard("BS29-X02").effects.find((e) => e.id === "BS29-X02-e1")
    assert(x1 !== undefined && x1.kind === "triggered" && JSON.stringify(x1.action).includes("ignoreSummonCondition") && JSON.stringify(x1.action).includes("noSummonEffects"), "X02-1 は召喚条件無視・召喚時効果なし")
    const b1 = getCard("BS29-083").effects.find((e) => e.id === "BS29-083-e1")
    assert(b1 !== undefined && b1.kind === "burst" && b1.event === "opponentHandAdded" && b1.thenPay === "flash", "083-1 はバースト＋thenPay")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.ultimates = []
        p.field.combinedBraves = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putCombined(s: GameState, pid: PlayerId, hostId: string, hostCores: number, braveId: string, hostIsUltimate = false) {
    const h = createInstance(hostId, s.turn - 1, hostCores)
    if (hostIsUltimate) s.players[pid].field.ultimates.push(h)
    else s.players[pid].field.spirits.push(h)
    const brave = createInstance(braveId, s.turn - 1, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    h.braveRefs = [{ slot: "single", instanceId: brave.instanceId } as never]
    refreshLevelAsOverrides(s)
    return { host: h, brave }
}
function restedOf(x: { isRested: boolean }): boolean {
    return x.isRested
}
function actionOf(e: unknown): EffectAction {
    return (e as { action: EffectAction }).action
}

console.log("=== F1-1 braveFamily：剣聖は系統「剣刃」のブレイヴだけ合体条件を無視できる ===")
{
    const s = game("f1-1")
    const kensei = put(s, "p1", KENSEI, 1) // コスト4
    assert(matchesBraveCondition(s, "p1", kensei, BRAVE_A) === true, "剣刃（条件コスト5以上）をコスト4で無視できる")
    assert(matchesBraveCondition(s, "p1", kensei, BRAVE_C) === false, "剣刃でないブレイヴの条件は無視できない")
    const plain = put(s, "p1", HOST, 1) // コスト4・無視なし
    assert(matchesBraveCondition(s, "p1", plain, BRAVE_A) === false, "無視を持たないスピリットはコスト5以上を満たせない")
    assert(braveCombineCandidatesFromSummon(s, "p1", BRAVE_A).includes(kensei.instanceId), "メインステップの合体候補にも剣聖が入る")
    assert(!braveCombineCandidatesFromSummon(s, "p1", BRAVE_C).includes(kensei.instanceId), "剣刃でないブレイヴの合体候補には入らない")
}

console.log("=== F1-2 braveExtraMinCostFor：無視はブレイヴごとに判定する（承認の回答1） ===")
{
    const s = game("f1-2")
    const kensei = put(s, "p1", KENSEI, 1)
    put(s, "p2", DIST, 2) // Lv2：相手の合体条件にコスト7以上を追加
    assert(braveExtraMinCostFor(s, "p1", kensei, BRAVE_A) === null, "剣刃ブレイヴには追加コストが付かない")
    const extra = braveExtraMinCostFor(s, "p1", kensei, BRAVE_C)
    assert(extra !== null && extra.minCost === 7, "剣刃でないブレイヴには追加コスト7が付く")
    assert(matchesBraveCondition(s, "p1", kensei, BRAVE_A) === true, "剣刃は追加コストも無視して合体できる")
    assert(matchesBraveCondition(s, "p1", kensei, BRAVE_C) === false, "剣刃でないブレイヴはコスト4＜7で合体できない")
    const t = game("f1-2b")
    const k2 = put(t, "p1", KENSEI, 1)
    assert(braveExtraMinCostFor(t, "p1", k2, BRAVE_C) === null, "発生源が無ければ追加コストは付かない")
}

console.log("=== F1-3 hostKinds：065 の【強襲】はアルティメットに合体したときだけ（Q20486） ===")
{
    const s = game("f1-3a")
    const { host: ult } = putCombined(s, "p1", ULT7, 3, MERCURY, true)
    assert(spiritHasKeyword(s, "p1", ult, "kyoshu") === true, "アルティメットは【強襲】を持つ")
    const nexus = createInstance("BS07-065", s.turn, 0)
    s.players.p1.field.nexuses.push(nexus)
    const e3 = getCard(MERCURY).effects.find((e) => e.id === "BS29-065-e3")
    if (e3?.kind !== "triggered") throw new Error("065-e3 が無い")
    ult.isRested = true
    resolveAction(s, "p1", ult, e3.action)
    assert(nexus.isRested && !ult.isRested, "疲労状態のアルティメットは、ネクサスを疲労させて回復する")
    assert(kyoshuLimitOf(s, "p1", ult) === 1, "pay の上限も1")
    const t = game("f1-3b")
    const { host: hydra } = putCombined(t, "p1", HYDRA, 3, MERCURY) // 039 は条件無視でスピリットに合体できる
    assert(spiritHasKeyword(t, "p1", hydra, "kyoshu") === false, "スピリットは【強襲】を持たない")
    assert(kyoshuLimitOf(t, "p1", hydra) === 0, "pay の上限も0")
}

console.log("=== F2-1 019-3：スピリット状態の剣刃ブレイヴを、合体していないアルティメットへ合体できる ===")
{
    const s = game("f2-1")
    const tenaga = put(s, "p1", TENAGA, 3) // Lv2
    const brave = put(s, "p1", BRAVE_B, 1)
    const ult = put(s, "p1", ULT3, 1)
    const e3 = getCard(TENAGA).effects.find((e) => e.id === "BS29-019-e3")!
    resolveAction(s, "p1", tenaga, actionOf(e3))
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), "ブレイヴはスピリット状態を離れる")
    assert(s.players.p1.field.combinedBraves.some((x) => x.instanceId === brave.instanceId), "ブレイヴは合体中になる")
    assert((ult.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId), "アルティメットに合体している")
}

console.log("=== F2-2 019-3：合体中の剣刃ブレイヴを付け替えられる（元のホストは状態を変えない） ===")
{
    const s = game("f2-2")
    const tenaga = put(s, "p1", TENAGA, 3)
    const { host: oldHost, brave } = putCombined(s, "p1", HOST, 1, BRAVE_B)
    oldHost.isRested = true
    const ult = put(s, "p1", ULT3, 1)
    const e3 = getCard(TENAGA).effects.find((e) => e.id === "BS29-019-e3")!
    resolveAction(s, "p1", tenaga, actionOf(e3))
    assert((oldHost.braveRefs ?? []).length === 0, "元のホストから外れる")
    assert(oldHost.isRested === true, "元のホストの疲労は変わらない")
    assert((ult.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId), "アルティメットへ付け替わる")
    assert(ult.isRested === false, "付け替え先は疲労しない（attachBrave の合成どおり）")
}

console.log("=== F2-3 019-3 動かない：合体条件を満たさない／合体済みのアルティメット ===")
{
    const s = game("f2-3a")
    const tenaga = put(s, "p1", TENAGA, 3)
    const brave = put(s, "p1", BRAVE_B, 1)
    put(s, "p1", ULT2, 1) // コスト2＜条件3。019 の無視は 019 自身にしか効かない（Q5136）
    const e3 = getCard(TENAGA).effects.find((e) => e.id === "BS29-019-e3")!
    resolveAction(s, "p1", tenaga, actionOf(e3))
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), "条件を満たさないアルティメットには合体できない")
    const t = game("f2-3b")
    const t2 = put(t, "p1", TENAGA, 3)
    const brave2 = put(t, "p1", BRAVE_B, 1)
    putCombined(t, "p1", ULT3, 1, BRAVE_C, true) // すでに合体しているアルティメット
    resolveAction(t, "p1", t2, actionOf(e3))
    assert(t.players.p1.field.spirits.some((x) => x.instanceId === brave2.instanceId), "合体済みのアルティメットには合体できない")
}

console.log("=== F2-4 025-3：ブレイヴを合体させることで回復する（スピリット状態／付け替え） ===")
{
    const e3 = getCard(SIGURD).effects.find((e) => e.id === "BS29-025-e3")!
    const s = game("f2-4a")
    const sigurd = put(s, "p1", SIGURD, 3) // Lv2
    sigurd.isRested = true
    const brave = put(s, "p1", BRAVE_A, 1) // 条件コスト5以上。025 の無視が効く
    resolveAction(s, "p1", sigurd, actionOf(e3))
    assert((sigurd.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId), "ブレイヴが合体する")
    assert(restedOf(sigurd) === false, "合体できたので回復する")
    const t = game("f2-4b")
    const sg2 = put(t, "p1", SIGURD, 3)
    sg2.isRested = true
    const { brave: cb } = putCombined(t, "p1", HOST, 1, BRAVE_A) // ほかのスピリットに合体中
    resolveAction(t, "p1", sg2, actionOf(e3))
    assert((sg2.braveRefs ?? []).some((r) => r.instanceId === cb.instanceId), "合体中のブレイヴを付け替えて合体する")
    assert(restedOf(sg2) === false, "付け替えでも回復する")
    const u = game("f2-4c")
    const sg3 = put(u, "p1", SIGURD, 3)
    sg3.isRested = true
    assert(unpayablePayReason(u, "p1", actionOf(e3) as Extract<EffectAction, { type: "pay" }>, getCard(SIGURD), sg3) !== null, "剣刃ブレイヴが無ければ pay は成立しない")
    resolveAction(u, "p1", sg3, actionOf(e3))
    assert(sg3.isRested === true, "合体できなければ回復しない")
}

console.log("=== F2-5 039-3 の pay の成立：合体できるブレイヴと【連鎖】持ちの相手が両方要る ===")
{
    const e3 = getCard(HYDRA).effects.find((e) => e.id === "BS29-039-e3")!
    const payAction = actionOf(e3) as Extract<EffectAction, { type: "pay" }>
    const s = game("f2-5a")
    const hydra = put(s, "p1", HYDRA, 3)
    put(s, "p1", BRAVE_A, 1)
    put(s, "p2", RENSA_SP, 1)
    assert(unpayablePayReason(s, "p1", payAction, getCard(HYDRA), hydra) === null, "両方あれば成立する")
    const t = game("f2-5b")
    const h2 = put(t, "p1", HYDRA, 3)
    put(t, "p1", BRAVE_A, 1)
    assert(unpayablePayReason(t, "p1", payAction, getCard(HYDRA), h2) !== null, "【連鎖】持ちの相手がいなければ成立しない")
    const u = game("f2-5c")
    const h3 = put(u, "p1", HYDRA, 3)
    put(u, "p2", RENSA_SP, 1)
    assert(unpayablePayReason(u, "p1", payAction, getCard(HYDRA), h3) !== null, "ブレイヴが無ければ成立しない")
    const v = game("f2-5d")
    const { host: h4 } = putCombined(v, "p1", HYDRA, 3, BRAVE_A) // すでに合体している
    put(v, "p1", BRAVE_A, 1)
    put(v, "p2", RENSA_SP, 1)
    assert(unpayablePayReason(v, "p1", payAction, getCard(HYDRA), h4) !== null, "すでに合体していれば成立しない")
    assert(braveCombineOntoSelfCandidates(v, "p1", h4, { alsoCombinedBraves: true, braveFamily: "剣刃" }).length === 0, "候補関数も0を返す")
}

console.log("=== F3-1 ownBraves：スピリット状態＋合体スピリット＋合体アルティメットのブレイヴを数える ===")
{
    const s = game("f3-1")
    put(s, "p1", BRAVE_A, 1) // スピリット状態・シンボル0
    putCombined(s, "p1", HOST, 1, BRAVE_A) // 合体スピリット・シンボル0
    putCombined(s, "p1", ULT7, 1, BRAVE_A, true) // 合体アルティメット・シンボル0
    put(s, "p1", BRAVE_B, 1) // スピリット状態・剣刃・シンボル1
    put(s, "p1", BRAVE_C, 1) // スピリット状態・甲竜・シンボル0
    put(s, "p2", BRAVE_A, 1) // 相手のブレイヴは数えない
    assert(countEffectCounter(s, "p1", "p2", null, { ownBraves: { symbolCount: 0 } }, undefined) === 4, "シンボル0は4つ（相手を除く）")
    assert(countEffectCounter(s, "p1", "p2", null, { ownBraves: { family: "剣刃" } }, undefined) === 4, "剣刃は4つ")
    assert(countEffectCounter(s, "p1", "p2", null, { ownBraves: { family: "甲竜" } }, undefined) === 1, "甲竜は1つ")
    assert(countEffectCounter(s, "p1", "p2", null, { ownBraves: {} }, undefined) === 5, "絞りなしは5つ")
}

console.log("=== F3-2 066-1：シンボルを持たない自分のブレイヴ1つにつき赤シンボル1つ ===")
{
    const s = game("f3-2a")
    put(s, "p1", ISHIKEN, 1)
    put(s, "p1", BRAVE_A, 1)
    putCombined(s, "p1", HOST, 1, BRAVE_A)
    putCombined(s, "p1", ULT7, 1, BRAVE_A, true)
    assert(countSymbols(s.players.p1, ["red"]) === 4, "ネクサス自身の1つ＋ブレイヴ3つぶん")
    const t = game("f3-2b")
    put(t, "p1", ISHIKEN, 1)
    put(t, "p1", BRAVE_B, 1) // シンボルを持つブレイヴは数えない
    assert(countSymbols(t.players.p1, ["red"]) === 1, "シンボル持ちだけなら追加なし")
}

console.log("=== F3-3 ownColorSymbols の SymbolMark 化：究極シンボルを数え、色と混ざらない ===")
{
    const s = game("f3-3a")
    put(s, "p1", ULTW, 1) // 極シンボル2つ
    assert(countEffectCounter(s, "p1", "p2", null, { ownColorSymbols: "ultimate" }, undefined) === 2, "ダブルシンボルのアルティメットは極2つ（X02-2 の読み）")
    assert(countEffectCounter(s, "p1", "p2", null, { ownColorSymbols: "green" }, undefined) === 0, "極は緑に数えない")
    const t = game("f3-3b")
    put(t, "p1", GREEN, 1)
    assert(countEffectCounter(t, "p1", "p2", null, { ownColorSymbols: "ultimate" }, undefined) === 0, "緑シンボルは極に数えない")
    assert(countEffectCounter(t, "p1", "p2", null, { ownColorSymbols: "green" }, undefined) === 1, "緑は緑に数える")
}

console.log("=== F3-4 072 の連鎖：緑＋究極シンボルがあるときだけ BP+10000 が続く ===")
{
    const s = game("f3-4a")
    s.interactiveTargets = false
    put(s, "p1", GREEN, 1)
    put(s, "p1", ULT7, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    resolveMagic(s, "p1", "BS29-072", "flash")
    assert(s.players.p2.field.spirits.length === 0, "BP4000以下の2体を破壊する")
    assert(s.log.some((l) => l.includes("BP+10000")), "連鎖の BP+10000 が解決した")
    const t = game("f3-4b")
    t.interactiveTargets = false
    put(t, "p1", GREEN, 1) // 緑だけ（究極シンボルなし）
    put(t, "p2", VANILLA, 1)
    resolveMagic(t, "p1", "BS29-072", "flash")
    assert(t.players.p2.field.spirits.length === 0, "破壊はする")
    assert(!t.log.some((l) => l.includes("BP+10000")), "究極シンボルが無ければ連鎖しない")
}

console.log("=== F3-5 032-2 fireEffect：合体中のブレイヴの『召喚時』を Lv1 として発揮する ===")
{
    const e2 = getCard(OLIVIEL).effects.find((e) => e.id === "BS29-032-e2")!
    const s = game("f3-5a")
    const oliviel = put(s, "p1", OLIVIEL, 1)
    const { brave } = putCombined(s, "p1", HOST, 3, BRAVE_D)
    assert(currentLevel(brave).level === 1, "合体中のブレイヴの Lv は1（ホストの Lv は見ない）")
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", oliviel, actionOf(e2))
    assert(s.players.p1.hand.length === handBefore + 1, "Lv1 の召喚時（ドロー1）が発揮する。Lv2 の効果は発揮しない")
    const t = game("f3-5b")
    const ol2 = put(t, "p1", OLIVIEL, 1)
    put(t, "p1", BRAVE_D, 3) // スピリット状態 Lv2
    const hand2 = t.players.p1.hand.length
    resolveAction(t, "p1", ol2, actionOf(e2))
    assert(t.players.p1.hand.length === hand2 + 3, "スピリット状態では今の Lv（Lv2＝ドロー3）で発揮する")
    const u = game("f3-5c")
    const ol3 = put(u, "p1", OLIVIEL, 1)
    put(u, "p1", BRAVE_C, 1) // 剣刃でないブレイヴの召喚時は選べない
    const hand3 = u.players.p1.hand.length
    resolveAction(u, "p1", ol3, actionOf(e2))
    assert(u.players.p1.hand.length === hand3, "系統「剣刃」でないブレイヴは発揮しない")
}

console.log("=== F3-6 066-2：剣刃ブレイヴと合体したアルティメットの U トリガーヒットで2枚ドロー（ターンに1回・同名） ===")
{
    const s = game("f3-6a")
    s.phase = "attack"
    put(s, "p1", ISHIKEN, 1) // Lv2
    const { host: ult } = putCombined(s, "p1", ULT7, 3, BRAVE_B, true)
    const before = s.players.p1.hand.length
    fireFieldEventTriggers(s, "p1", "ownUTriggerHit", { pid: "p1", inst: ult }, [])
    assert(s.players.p1.hand.length === before + 2, "ヒットで2枚引く")
    fireFieldEventTriggers(s, "p1", "ownUTriggerHit", { pid: "p1", inst: ult }, [])
    assert(s.players.p1.hand.length === before + 2, "同じターンに2回目は引かない")
    const t = game("f3-6b")
    t.phase = "attack"
    put(t, "p1", ISHIKEN, 1)
    const { host: ult2 } = putCombined(t, "p1", ULT7, 3, BRAVE_C, true) // 剣刃でないブレイヴ
    const before2 = t.players.p1.hand.length
    fireFieldEventTriggers(t, "p1", "ownUTriggerHit", { pid: "p1", inst: ult2 }, [])
    assert(t.players.p1.hand.length === before2, "剣刃でないブレイヴとの合体では引かない")
}

console.log("=== レビュー修正 BS11-078：hostKinds が無い combineOwnBrave ではアルティメットが合体先に出ない ===")
{
    const s = game("fix-078")
    const brave = put(s, "p1", BRAVE_B, 1) // 合体条件：コスト3以上のアルティメット
    const ult = put(s, "p1", ULT3, 1) // 合体条件を満たす合体先はこのアルティメットだけ
    resolveMagic(s, "p1", "BS11-078", "flash")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), "ブレイヴはスピリット状態のまま")
    assert(s.players.p1.field.combinedBraves.length === 0, "合体していない")
    assert((ult.braveRefs ?? []).length === 0, "アルティメットは合体先にならない（「スピリット1体に合体させる」）")
}

console.log("すべてのチェックに合格しました 🎉（part1290）")
