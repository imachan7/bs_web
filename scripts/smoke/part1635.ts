// smoke パート1635（ターンとアタックの流れ：BS37-X06 維持神ヴィシューテン・BS39-032 癸の獣戦艦キングオックス5世・BS39-RVX02 双魚賊神ピスケガレオン）
import { act, assert, createGame, createInstance, endTurn, getCard, resolveAction, runTurnStart } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { destroySpirit } from "../../server/src/logic/EffectModules"
import { hasMagicCostLock } from "../../shared/cost"
import { canBlock } from "../../shared/block"

const VISHU = "BS37-X06"
const KINGOX = "BS39-032"
const PISCES = "BS39-RVX02"
const V = "BS01-002"
const ULT_BASE = "SD28-008"

// テスト用フィクスチャ
const SUMMON_TRIG_S = "TEST-1635-SUMMON-S"
const SUMMON_TRIG_B = "TEST-1635-SUMMON-B"
const END_STEP_NEXUS = "TEST-1635-END-NEXUS"
const OPP_SUMMON_DRAW_S = "TEST-1635-OPP-SUMMON-DRAW"
const DRAW_BEFORE_NEXUS = "TEST-1635-DRAW-BEFORE-NEXUS"
const BLUE_ACCEL = "TEST-1635-BLUE-ACCEL"
const RED_ACCEL = "TEST-1635-RED-ACCEL"
const MAGIC_0 = "TEST-1635-MAGIC-0"
const MAGIC_1 = "TEST-1635-MAGIC-1"
const MAGIC_2 = "TEST-1635-MAGIC-2"
const MAGIC_3 = "TEST-1635-MAGIC-3"
const SHINO_S = "TEST-1635-SHINO"
const SEIKON_S = "TEST-1635-SEIKON"
const SYM2_S = "TEST-1635-SYM2"
const ULT_C10 = "TEST-1635-ULT-C10"

CARD_DB.set(SUMMON_TRIG_S, {
    ...getCard(V), cardId: SUMMON_TRIG_S, name: "召喚時ドローS", cost: 2, reduction: [],
    effects: [{ id: "t1635-s1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
} as never)
CARD_DB.set(SUMMON_TRIG_B, {
    ...getCard(V), cardId: SUMMON_TRIG_B, name: "召喚時ドローB", type: "brave", cost: 2, reduction: [],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    effects: [{ id: "t1635-b1", kind: "triggered", trigger: "onSummon", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
} as never)
CARD_DB.set(END_STEP_NEXUS, {
    ...getCard("BS01-097"), cardId: END_STEP_NEXUS, name: "エンドステップ監視N", type: "nexus", nexusKind: "normal",
    effects: [{ id: "t1635-n1", kind: "step", step: "end", turn: "own", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } }],
} as never)
CARD_DB.set(OPP_SUMMON_DRAW_S, {
    ...getCard(V), cardId: OPP_SUMMON_DRAW_S, name: "相手召喚監視S",
    effects: [{ id: "t1635-os1", kind: "fieldEvent", event: "anySpiritSummoned", subjectSide: "opponent", selfMode: "source", levels: [1], action: { type: "draw", count: 1 } }],
} as never)
CARD_DB.set(DRAW_BEFORE_NEXUS, {
    ...getCard("BS01-097"), cardId: DRAW_BEFORE_NEXUS, name: "ドロー前召喚N", type: "nexus", nexusKind: "normal",
    effects: [{
        id: "t1635-db1", kind: "step", step: "draw", turn: "own", beforeStepAction: true, levels: [1, 2], optional: false,
        action: { type: "summon", from: "hand", pick: { nameContains: "召喚時ドローS" } },
    }],
} as never)
CARD_DB.set(BLUE_ACCEL, {
    ...getCard(V), cardId: BLUE_ACCEL, name: "青アクセルS", colors: ["blue"],
    effects: [{ id: "t1635-ba1", kind: "handActivated", timing: "flash", cost: { pay: 2, reduction: [] }, toTegamoto: true, keyword: "accel", action: { type: "draw", count: 1 } }],
} as never)
CARD_DB.set(RED_ACCEL, {
    ...getCard(V), cardId: RED_ACCEL, name: "赤アクセルS", colors: ["red"],
    effects: [{ id: "t1635-ra1", kind: "handActivated", timing: "flash", cost: { pay: 2, reduction: [] }, toTegamoto: true, keyword: "accel", action: { type: "draw", count: 1 } }],
} as never)
for (const [id, cost] of [[MAGIC_0, 0], [MAGIC_1, 1], [MAGIC_2, 2], [MAGIC_3, 3]] as const) {
    CARD_DB.set(id, {
        ...getCard("BS01-125"), cardId: id, name: `コスト${cost}マジック`, cost, reduction: [], flash: true,
        effects: [{ id: `t1635-m${cost}`, kind: "magic", timing: "main", action: { type: "draw", count: 1 } }],
    } as never)
}
CARD_DB.set(SHINO_S, {
    ...getCard(V), cardId: SHINO_S, name: "神皇テストS", family: ["神皇"], effects: [],
} as never)
CARD_DB.set(SEIKON_S, {
    ...getCard(V), cardId: SEIKON_S, name: "星魂テストS", family: ["星魂"], effects: [],
} as never)
CARD_DB.set(SYM2_S, {
    ...getCard(V), cardId: SYM2_S, name: "2シンボルS", symbol: ["white", "white"], effects: [],
} as never)
CARD_DB.set(ULT_C10, {
    ...getCard(ULT_BASE), cardId: ULT_C10, name: "コスト10アルティメット", cost: 10, reduction: [],
    summonCondition: undefined,
    levels: [{ level: 3, cores: 1, bp: 10000 }], effects: [],
} as never)

assert(getCard(VISHU).name === "維持神ヴィシューテン", "BS37-X06 カード確認")
assert(getCard(KINGOX).name === "癸の獣戦艦キングオックス5世", "BS39-032 カード確認")
assert(getCard(PISCES).name === "双魚賊神ピスケガレオン", "BS39-RVX02 カード確認")

function setup(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 15
        p.trashCores = 0
        p.life = 5
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.burst = null
        p.deck = Array.from({ length: 40 }, () => V)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.soulCore = { zone: "reserve" }
    }
    return s
}

// ============================================================
// 1. BS37-X06 維持神ヴィシューテン
// ============================================================

// 1a. 相手メインステップにSバースト発動→召喚＋派生効果処理後、エンドステップを行わずターン終了（Q6077・Q6078）
{
    const s = setup("p1635-1a")
    s.players.p2.burst = VISHU
    s.players.p1.hand = [SUMMON_TRIG_S]
    s.players.p1.field.nexuses.push(createInstance(END_STEP_NEXUS, 1, 1))
    s.players.p1.field.spirits.push(createInstance(OPP_SUMMON_DRAW_S, 1, 1))
    const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `1a summon ok: ${err}`)
    // p2にヴィシューテンが召喚され、p1の派生効果（相手召喚時ドロー）は解決し、エンドステップ誘発は飛ばされてp2のターンへ移る
    assert(s.players.p2.field.spirits.some((i) => i.cardId === VISHU), "1a: ヴィシューテンが召喚されている")
    assert(s.turnPlayer === "p2" && s.turn === 4 && s.phase === "main", `1a: ターン終了してp2のメインへ (${s.turnPlayer} T${s.turn} ${s.phase})`)
    // p1の手札: 召喚時ドロー(+1) + 相手召喚監視ドロー(+1) = 2枚（エンドステップ監視Nが発動していれば3枚になる）
    assert(s.players.p1.hand.length === 2, `1a: 派生効果は解決しエンドステップ誘発は飛ばされる (hand=${s.players.p1.hand.length})`)
}

// 1b. 自分のターンでは endTurn(onlyOpponentTurn:true) がターンを終了しない
{
    const s = setup("p1635-1b")
    resolveAction(s, "p1", null, { type: "endTurn", onlyOpponentTurn: true })
    assert(!s.endTurnPending && s.turnPlayer === "p1" && s.turn === 3, "1b: 自分のターンでは終了予約されない")
}

// 1c. Q6081: 相手ドローステップの通常ドロー前にバースト発動→通常ドロー後にリフレッシュを飛ばしてターン終了
{
    const s = setup("p1635-1c")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.burst = VISHU
    s.players.p1.hand = [SUMMON_TRIG_S]
    s.players.p1.field.nexuses.push(createInstance(DRAW_BEFORE_NEXUS, 1, 1))
    const rested = createInstance(V, 1, 1)
    rested.isRested = true
    s.players.p1.field[fieldZoneOf(rested.cardId)].push(rested)
    endTurn(s) // p2終了→p1スタート→コア→ドロー前(召喚→ヴィシューテンSバースト)→通常ドロー→ターン終了→p2ターン
    assert(s.players.p2.field.spirits.some((i) => i.cardId === VISHU), "1c: ヴィシューテンが召喚されている")
    assert(s.turnPlayer === "p2" && s.turn === 5, `1c: p1のターンが通常ドロー後に終了しp2へ (${s.turnPlayer} T${s.turn})`)
    // p1の手札: 召喚時ドロー(+1) + 通常ドロー(+1) = 2枚
    assert(s.players.p1.hand.length === 2, `1c: 通常ドローは行われる (hand=${s.players.p1.hand.length})`)
    // リフレッシュステップは飛ばされるので疲労スピリットは回復していない
    assert(rested.isRested === true, "1c: リフレッシュステップ前に終了するため疲労したまま")
}

// 1d. 相手のブレイヴの召喚時効果では BS37-X06 のSバーストは発動しない（summonSourceTypes:["spirit"]）
{
    const s = setup("p1635-1d")
    s.players.p2.burst = VISHU
    s.players.p1.hand = [SUMMON_TRIG_B]
    const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `1d brave summon ok: ${err}`)
    assert(s.players.p2.burst === VISHU && s.turnPlayer === "p1", "1d: ブレイヴの召喚時効果では発動しない")
}

// 1e. Lv1-2 手元の【アクセル】スピリット枚数以下のコストのマジックをお互い使用不可（＋Q6080 手札保護）
{
    const s = setup("p1635-1e")
    s.players.p1.field.spirits.push(createInstance(VISHU, 1, 1))
    s.players.p1.tegamoto = [BLUE_ACCEL, RED_ACCEL]
    assert(hasMagicCostLock(s, getCard(MAGIC_2), "p1") === true, "1e: 手元2枚でコスト2マジックは自分も不可")
    assert(hasMagicCostLock(s, getCard(MAGIC_2), "p2") === true, "1e: 手元2枚でコスト2マジックは相手も不可")
    assert(hasMagicCostLock(s, getCard(MAGIC_3), "p1") === false, "1e: コスト3マジックは使用可")
    // 実際に castMagic が拒否されること
    s.players.p1.hand = [MAGIC_2, MAGIC_3]
    const err2 = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err2 !== null, "1e: コスト2マジックの実行が拒否される")
    const err3 = act(s, "p1", { type: "castMagic", handIndex: 1, timing: "main" })
    assert(err3 === null, `1e: コスト3マジックは実行できる: ${err3}`)
    // Q6080: 手札保護（BS14-082 五角形の砦）がある相手はコスト2以下でも手札から使用できる
    s.players.p2.field.nexuses.push(createInstance("BS14-082", 1, 1))
    assert(hasMagicCostLock(s, getCard(MAGIC_2), "p2") === false, "1e Q6080: 手札保護の相手はコスト2以下も使用可")
    // 手元0枚ならコスト1は可・コスト0は不可
    s.players.p1.tegamoto = []
    assert(hasMagicCostLock(s, getCard(MAGIC_1), "p1") === false, "1e: 手元0枚でコスト1は使用可")
    assert(hasMagicCostLock(s, getCard(MAGIC_0), "p1") === true, "1e: 手元0枚でコスト0は不可")
}

// 1f. Lv2 アタック時：手元の青アクセルスピリット1枚を手札に戻すことで回復（赤のみでは不可）
{
    const s = setup("p1635-1f")
    s.phase = "attack"
    const vishu = createInstance(VISHU, 1, 4) // Lv2
    s.players.p1.field[fieldZoneOf(vishu.cardId)].push(vishu)
    s.players.p1.tegamoto = [BLUE_ACCEL]
    const err = act(s, "p1", { type: "attack", instanceId: vishu.instanceId })
    assert(err === null, `1f attack ok: ${err}`)
    assert(vishu.isRested === false, "1f: 青アクセルを手札に戻して回復")
    assert(s.players.p1.tegamoto.length === 0 && s.players.p1.hand.includes(BLUE_ACCEL), "1f: 手元から手札へ移動")

    // 赤アクセルのみでは戻せず回復しない
    const s2 = setup("p1635-1f-ng")
    s2.phase = "attack"
    const vishu2 = createInstance(VISHU, 1, 4)
    s2.players.p1.field[fieldZoneOf(vishu2.cardId)].push(vishu2)
    s2.players.p1.tegamoto = [RED_ACCEL]
    const errNg = act(s2, "p1", { type: "attack", instanceId: vishu2.instanceId })
    assert(errNg === null, `1f-ng attack ok: ${errNg}`)
    assert(vishu2.isRested === true && s2.players.p1.tegamoto.includes(RED_ACCEL), "1f-ng: 赤アクセルでは回復しない")
}

// ============================================================
// 2. BS39-032 癸の獣戦艦キングオックス5世
// ============================================================

// 2a. Q6249: ターン最初のアタックで神皇が疲労せず、2回目のアタック（十冠）は疲労する
{
    const s = setup("p1635-2a")
    s.phase = "attack"
    const ox = createInstance(KINGOX, 1, 1) // 十冠
    const shino = createInstance(SHINO_S, 1, 1) // 神皇
    s.players.p1.field.spirits.push(ox, shino)
    // 1回目のアタック（神皇）→ 疲労しない
    assert(act(s, "p1", { type: "attack", instanceId: shino.instanceId }) === null, "2a: 1回目アタック宣言")
    assert(shino.isRested === false, "2a: ターン最初の神皇アタックは疲労しない")
    // バトルを終わらせる（フラッシュパス×2→ライフ受け）
    assert(act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "pass" }) === null, "2a: フラッシュ終了")
    assert(act(s, "p2", { type: "takeLife" }) === null, "2a: ライフ受け")
    assert(s.battle === null, "2a: バトル終了")
    // 2回目のアタック（十冠）→ 疲労する
    assert(act(s, "p1", { type: "attack", instanceId: ox.instanceId }) === null, "2a: 2回目アタック宣言")
    assert(ox.isRested === true, "2a: 2回目のアタックは疲労する")
}

// 2b. Q6324: 神皇/十冠以外が先にアタックした後は、十冠のアタックも疲労する
{
    const s = setup("p1635-2b")
    s.phase = "attack"
    const ox = createInstance(KINGOX, 1, 1)
    const vanilla = createInstance(V, 1, 1)
    s.players.p1.field.spirits.push(ox, vanilla)
    assert(act(s, "p1", { type: "attack", instanceId: vanilla.instanceId }) === null, "2b: バニラで1回目アタック")
    assert(vanilla.isRested === true, "2b: バニラは疲労する")
    assert(act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "pass" }) === null, "2b: フラッシュ終了")
    assert(act(s, "p2", { type: "takeLife" }) === null, "2b: ライフ受け")
    assert(act(s, "p1", { type: "attack", instanceId: ox.instanceId }) === null, "2b: 十冠で2回目アタック")
    assert(ox.isRested === true, "2b Q6324: ターンの最初ではないので疲労する")
}

// 2c. Lv2-3: シンボル2つ以上はアルティメットからブロックされない。《封印時》スピリットからもブロックされない
{
    const s = setup("p1635-2c")
    s.phase = "attack"
    const ox = createInstance(KINGOX, 1, 3) // Lv2
    const sym2 = createInstance(SYM2_S, 1, 1)
    const oppSpirit = createInstance(V, 1, 1)
    const oppUlt = createInstance(ULT_C10, 1, 1)
    s.players.p1.field.spirits.push(ox, sym2)
    s.players.p2.field[fieldZoneOf(oppSpirit.cardId)].push(oppSpirit)
    s.players.p2.field[fieldZoneOf(oppUlt.cardId)].push(oppUlt)
    assert(canBlock(s, "p2", oppUlt, "p1", sym2) !== null, "2c: 非封印でもアルティメットからブロックされない")
    assert(canBlock(s, "p2", oppSpirit, "p1", sym2) === null, "2c: 非封印ならスピリットからブロックされる")
    // 封印時（ソウルコアがライフ）
    s.players.p1.soulCore = { zone: "life" }
    assert(canBlock(s, "p2", oppSpirit, "p1", sym2) !== null, "2c: 封印時はスピリットからもブロックされない")
}

// ============================================================
// 3. BS39-RVX02 双魚賊神ピスケガレオン
// ============================================================

// 3a. 召喚時：相手スピリット/アルティメット全コア1個トラッシュ＋《封印中》次の自分のスタートステップまで相手アルティメット召喚不可
{
    const s = setup("p1635-3a")
    s.players.p1.soulCore = { zone: "life" } // 封印中
    s.players.p1.hand = [PISCES]
    const oppS = createInstance(V, 1, 2)
    const oppU = createInstance(ULT_C10, 1, 2)
    s.players.p2.field[fieldZoneOf(oppS.cardId)].push(oppS)
    s.players.p2.field[fieldZoneOf(oppU.cardId)].push(oppU)
    s.players.p2.hand = [ULT_C10, V]

    const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `3a summon ok: ${err}`)
    assert(oppS.cores === 1 && oppU.cores === 1 && s.players.p2.trashCores === 2, `3a: 相手S/Uすべてからコア1個ずつトラッシュ (oppS=${oppS.cores}, oppU=${oppU.cores}, trash=${s.players.p2.trashCores})`)
    assert(s.timedEffects.some((r) => r.until === "nextOwnStart"), "3a: nextOwnStart 記録が置かれた")

    // p2のターンへ：アルティメットは召喚不可・通常スピリットは召喚可
    endTurn(s)
    assert(s.turnPlayer === "p2" && s.phase === "main", "3a: p2のメインステップ")
    const ultIdx = s.players.p2.hand.indexOf(ULT_C10)
    const errUlt = act(s, "p2", { type: "summon", handIndex: ultIdx, cores: 1 })
    assert(errUlt !== null, "3a: 相手ターン中はアルティメット召喚不可")
    const spIdx = s.players.p2.hand.indexOf(V)
    const errSp = act(s, "p2", { type: "summon", handIndex: spIdx, cores: 1 })
    assert(errSp === null, `3a: 通常スピリットは召喚できる: ${errSp}`)

    // p1のスタートステップで解除される→次のp2のターンではアルティメット召喚可
    endTurn(s)
    assert(s.turnPlayer === "p1" && !s.timedEffects.some((r) => r.until === "nextOwnStart"), "3a: 次の自分のスタートステップで解除")
    endTurn(s)
    assert(s.turnPlayer === "p2", "3a: 次のp2ターン")
    const ultIdx2 = s.players.p2.hand.indexOf(ULT_C10)
    const errUlt2 = act(s, "p2", { type: "summon", handIndex: ultIdx2, cores: 1 })
    assert(errUlt2 === null, `3a: 解除後はアルティメットを召喚できる: ${errUlt2}`)
}

// 3b. 非封印時は召喚時コア除去のみ（アルティメット召喚禁止は掛からない）
{
    const s = setup("p1635-3b")
    s.players.p1.soulCore = { zone: "reserve" } // 非封印
    s.players.p1.hand = [PISCES]
    const oppS = createInstance(V, 1, 2)
    s.players.p2.field[fieldZoneOf(oppS.cardId)].push(oppS)
    assert(act(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "3b: 召喚成功")
    assert(oppS.cores === 1, "3b: コア1個はトラッシュへ")
    assert(!s.timedEffects.some((r) => r.until === "nextOwnStart"), "3b: 非封印なのでアルティメット禁止は掛からない")
}

// 3c. Lv2: 系統「神皇/十冠/星魂」の自分スピリット破壊で相手手札1枚破棄（別系統では不発）
{
    const s = setup("p1635-3c")
    const pisces = createInstance(PISCES, 1, 3) // Lv2
    const seikon = createInstance(SEIKON_S, 1, 1)
    const other = createInstance(V, 1, 1)
    s.players.p1.field.spirits.push(pisces, seikon, other)
    s.players.p2.hand = [V, V]

    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { nameContains: getCard(V).name } })
    assert(s.players.p2.hand.length === 2, "3c: 対象外系統の破壊では破棄しない")

    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { nameContains: "星魂テストS" } })
    assert(s.players.p2.hand.length === 1, `3c: 星魂スピリット破壊で相手手札1枚破棄 (hand=${s.players.p2.hand.length})`)
}

console.log("✅ part1635 すべて通過")
