// smoke パート2167（SD54 u12：F5054-21【NT-D】・F5054-23 lowestBp・F5054-24 selfSummonCost.ownInBattleMatches と4枚 SD54-006・007・008・016）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { activatableAbilities } from "../../shared/rules/activation"
import { bounceDenial } from "../../shared/rules/bounceGate"

const DELTA_PLUS = "SD54-006" // デルタプラス（赤・スピリット・コスト5）
const UNICORN_UM = "SD54-007" // ユニコーンガンダム［ユニコーンモード］（赤・スピリット・コスト5）
const BANSHEE_UM = "SD54-008" // ユニコーンガンダム2号機バンシィ［ユニコーンモード］（赤・スピリット・コスト5）
const BEAM_MAGNUM = "SD54-016" // ビーム・マグナム（赤・マジック・コスト6・軽減赤4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// 「デストロイモード」の仮カード（data/cards 未登録のため part1553 と同形式で登録）
const TEST_DM_SPIRIT = "TEST-SD54-DM-SPIRIT"
const TEST_DM_SPIRIT_2 = "TEST-SD54-DM-SPIRIT-2"
const TEST_DM_BRAVE = "TEST-SD54-DM-BRAVE"
const TEST_TWO_SYM = "TEST-SD54-TWO-SYM"
const TEST_TWO_SYM_ULT = "TEST-SD54-TWO-SYM-ULT"
const TEST_BP_2000 = "TEST-SD54-BP-2000"
const TEST_BP_2000_B = "TEST-SD54-BP-2000-B"
const TEST_BP_5000 = "TEST-SD54-BP-5000"
const TEST_BP_15000 = "TEST-SD54-BP-15000"
const TEST_BP_1000_IMMUNE = "TEST-SD54-BP-1000-IMMUNE"
const TEST_BRAVE_BP5000 = "TEST-SD54-BRAVE-BP5000"
const TEST_NEXUS = "TEST-SD54-NEXUS"

{
    const baseSpirit = {
        type: "spirit" as const,
        colors: ["red" as const],
        cost: 3,
        reduction: ["red" as const],
        family: ["MS"],
        symbol: ["red" as const],
        flash: false,
        rarity: "C" as const,
        limited: false,
        effect: "",
        effects: [],
    }
    CARD_DB.set(TEST_DM_SPIRIT, {
        ...baseSpirit,
        cardId: TEST_DM_SPIRIT,
        name: "テスト［デストロイモード］",
        cost: 8,
        levels: [
            { level: 1, cores: 1, bp: 8000 },
            { level: 2, cores: 3, bp: 12000 },
        ],
        symbol: ["red", "red"],
    })
    CARD_DB.set(TEST_DM_SPIRIT_2, {
        ...baseSpirit,
        cardId: TEST_DM_SPIRIT_2,
        name: "テスト2［デストロイモード］",
        cost: 8,
        levels: [
            { level: 1, cores: 1, bp: 8000 },
            { level: 2, cores: 3, bp: 12000 },
        ],
        symbol: ["red", "red"],
    })
    CARD_DB.set(TEST_DM_BRAVE, {
        ...baseSpirit,
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 0 },
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
        cardId: TEST_DM_BRAVE,
        name: "テストブレイヴ［デストロイモード］",
        cost: 4,
        levels: [{ level: 1, cores: 1, bp: 3000 }],
    })
    CARD_DB.set(TEST_TWO_SYM, {
        ...baseSpirit,
        cardId: TEST_TWO_SYM,
        name: "テスト2シンボルスピリット",
        cost: 6,
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["red", "red"],
    })
    CARD_DB.set(TEST_TWO_SYM_ULT, {
        ...baseSpirit,
        type: "ultimate",
        cardId: TEST_TWO_SYM_ULT,
        name: "テスト2シンボルアルティメット",
        cost: 6,
        levels: [{ level: 3, cores: 1, bp: 10000 }],
        symbol: ["ultimate", "ultimate"],
    })
    CARD_DB.set(TEST_BP_2000, {
        ...baseSpirit,
        cardId: TEST_BP_2000,
        name: "テストBP2000",
        levels: [{ level: 1, cores: 1, bp: 2000 }],
    })
    CARD_DB.set(TEST_BP_2000_B, {
        ...baseSpirit,
        cardId: TEST_BP_2000_B,
        name: "テストBP2000B",
        levels: [{ level: 1, cores: 1, bp: 2000 }],
    })
    CARD_DB.set(TEST_BP_5000, {
        ...baseSpirit,
        cardId: TEST_BP_5000,
        name: "テストBP5000",
        levels: [{ level: 1, cores: 1, bp: 5000 }],
    })
    CARD_DB.set(TEST_BP_15000, {
        ...baseSpirit,
        cardId: TEST_BP_15000,
        name: "テストBP15000",
        levels: [{ level: 1, cores: 1, bp: 15000 }],
    })
    CARD_DB.set(TEST_BP_1000_IMMUNE, {
        ...baseSpirit,
        cardId: TEST_BP_1000_IMMUNE,
        name: "テスト耐性BP1000",
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        effects: [
            {
                id: `${TEST_BP_1000_IMMUNE}-e1`,
                kind: "constraint",
                levels: [1],
                constraint: { type: "immuneToEffects", from: "opponent" },
            },
        ],
    })
    CARD_DB.set(TEST_BRAVE_BP5000, {
        ...baseSpirit,
        type: "brave",
        braveKind: "normal",
        braveCondition: { minCost: 0 },
        braveLevels: [{ level: 1, cores: 0, bp: 5000 }],
        cardId: TEST_BRAVE_BP5000,
        name: "テストBP+5000ブレイヴ",
        cost: 3,
        levels: [{ level: 1, cores: 1, bp: 2000 }],
    })
    CARD_DB.set(TEST_NEXUS, {
        ...baseSpirit,
        type: "nexus",
        nexusKind: "normal",
        cardId: TEST_NEXUS,
        name: "テストネクサス",
        cost: 3,
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 2, bp: 0 },
        ],
    })
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DELTA_PLUS).name === "デルタプラス" && getCard(DELTA_PLUS).effects.length === 3, "SD54-006 は3節")
    assert(getCard(UNICORN_UM).name === "ユニコーンガンダム［ユニコーンモード］" && getCard(UNICORN_UM).effects.length === 2, "SD54-007 は2節")
    assert(getCard(BANSHEE_UM).name === "ユニコーンガンダム2号機バンシィ［ユニコーンモード］" && getCard(BANSHEE_UM).effects.length === 2, "SD54-008 は2節")
    assert(getCard(BEAM_MAGNUM).name === "ビーム・マグナム" && getCard(BEAM_MAGNUM).effects.length === 2, "SD54-016 は2節")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = isRested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return brave
}

console.log("=== 1. SD54-006-e1: 召喚時 BP10000以下破壊 ===")
{
    const s = game("s006-e1")
    const me = put(s, "p1", DELTA_PLUS, 1)
    const opp = put(s, "p2", TEST_BP_5000, 1)
    const oppBig = put(s, "p2", TEST_BP_15000, 1)
    fireSummonTrigger(s, "p1", me)
    assert(!s.players.p2.field.spirits.includes(opp), "BP5000は破壊される")
    assert(s.players.p2.field.spirits.includes(oppBig), "BP15000は破壊されない")
}

console.log("=== 2. SD54-006-e2: 手札/デッキ戻し耐性（手元・自分効果は防がない） ===")
{
    // 2a. 相手の効果による手札戻し
    const s = game("s006-e2-hand")
    const dp = put(s, "p1", DELTA_PLUS, 1)
    const uni = put(s, "p1", UNICORN_UM, 1)
    const other = put(s, "p1", TEST_BP_2000, 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", all: true }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.includes(dp), "相手の手札戻しから自身を守る")
    assert(s.players.p1.field.spirits.includes(uni), "相手の手札戻しからユニコーンガンダムを守る")
    assert(!s.players.p1.field.spirits.includes(other), "別名のスピリットは手札に戻る")

    // 2b. 相手の効果によるデッキ戻し
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", all: true }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.includes(dp), "相手のデッキ戻しから自身を守る")
    assert(s.players.p1.field.spirits.includes(uni), "相手のデッキ戻しからユニコーンガンダムを守る")

    // 2c. 相手の効果による手元に置く：防がない
    resolveAction(s, "p2", null, { type: "return", to: "tegamoto", count: 1, filter: { nameContains: "ユニコーンガンダム" } }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.includes(uni), "相手の手元に置く効果は防がない")

    // 2d. 自分の効果による手札戻し：防がない
    assert(bounceDenial(s, "p1", dp, "hand", true) === null, "自分の手札戻し効果は防がない（bounceDenial）")
    resolveAction(s, "p1", dp, { type: "return", to: "hand", target: "self" }, undefined, ["red"], "spirit")
    assert(!s.players.p1.field.spirits.includes(dp), "自分の手札戻し効果は防がない")
}

console.log("=== 3. SD54-006-e3: F5054-23 lowestBp（最もBPの低い・同値選択・耐性除外） ===")
{
    // 3a. 最低BP1体だけが候補になり破壊される
    const s = game("s006-e3-single", true)
    const me = put(s, "p1", DELTA_PLUS, 3) // Lv2
    const low = put(s, "p2", TEST_BP_2000, 1)
    const mid = put(s, "p2", TEST_BP_5000, 1)
    const high = put(s, "p2", TEST_BP_15000, 1)
    resolveAction(s, "p1", me, { type: "destroy", count: 1, filter: { lowestBp: true } }, undefined, ["red"], "spirit")
    assert(!s.players.p2.field.spirits.includes(low), "最もBPの低い2000だけが破壊される")
    assert(s.players.p2.field.spirits.includes(mid) && s.players.p2.field.spirits.includes(high), "5000と15000は残る")

    // 3b. 同値が2体なら対話で選べる
    const s2 = game("s006-e3-tie", true)
    const me2 = put(s2, "p1", DELTA_PLUS, 3)
    const lowA = put(s2, "p2", TEST_BP_2000, 1)
    const lowB = put(s2, "p2", TEST_BP_2000_B, 1)
    const mid2 = put(s2, "p2", TEST_BP_5000, 1)
    resolveAction(s2, "p1", me2, { type: "destroy", count: 1, filter: { lowestBp: true } }, undefined, ["red"], "spirit")
    assert(s2.pendingChoice !== null, "最低BPが2体なら選択待ちになる")
    assert(s2.pendingChoice!.candidates.includes(lowA.instanceId) && s2.pendingChoice!.candidates.includes(lowB.instanceId), "同値2体が両方候補")
    assert(!s2.pendingChoice!.candidates.includes(mid2.instanceId), "BP5000は候補に入らない")
    handleAction(s2, "p1", { type: "resolveChoice", instanceId: lowB.instanceId })
    assert(s2.players.p2.field.spirits.includes(lowA) && !s2.players.p2.field.spirits.includes(lowB), "選んだlowBだけが破壊される")

    // 3c. Q17211: 効果を受けない最低BPを除いて次の最低BPを破壊する
    const s3 = game("s006-e3-immune", true)
    const me3 = put(s3, "p1", DELTA_PLUS, 3)
    const imm = put(s3, "p2", TEST_BP_1000_IMMUNE, 1)
    const low3 = put(s3, "p2", TEST_BP_2000, 1)
    const mid3 = put(s3, "p2", TEST_BP_5000, 1)
    resolveAction(s3, "p1", me3, { type: "destroy", count: 1, filter: { lowestBp: true } }, undefined, ["red"], "spirit")
    assert(s3.players.p2.field.spirits.includes(imm), "耐性持ちBP1000は残る")
    assert(!s3.players.p2.field.spirits.includes(low3), "耐性持ちを除いた最低BP2000が破壊される")
    assert(s3.players.p2.field.spirits.includes(mid3), "BP5000は残る")
}

console.log("=== 4. SD54-007-e1・008-e1: 召喚時5枚オープン（あり／なし／任意で断る） ===")
{
    // 4a. デストロイモード2枚を手札へ、残り3枚をデッキの下へ
    const s = game("s007-e1")
    s.players.p1.deck = [TEST_DM_SPIRIT, VANILLA, TEST_DM_BRAVE, VANILLA, VANILLA, VANILLA]
    const me = put(s, "p1", UNICORN_UM, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.includes(TEST_DM_SPIRIT) && s.players.p1.hand.includes(TEST_DM_BRAVE), "デストロイモードすべてが手札に加わる")
    assert(s.players.p1.deck.length === 4, "残りの3枚はデッキの下へ戻り合計4枚")

    // 4b. SD54-008-e1 任意で断れる（対話モード）
    const s2 = game("s008-e1-decline", true)
    s2.players.p1.deck = [TEST_DM_SPIRIT, VANILLA, VANILLA, VANILLA, VANILLA]
    const me2 = put(s2, "p1", BANSHEE_UM, 1)
    fireSummonTrigger(s2, "p1", me2)
    assert(s2.pendingChoice !== null && s2.pendingChoice.optional === true, "任意確認が立つ")
    handleAction(s2, "p1", { type: "resolveChoice" })
    assert(s2.players.p1.hand.length === 4 && s2.players.p1.deck.length === 5, "断るとオープンされない（初期手札4枚のまま）")

    // 4c. 該当カードが0枚のとき
    const s3 = game("s008-e1-none")
    const me3 = put(s3, "p1", BANSHEE_UM, 1)
    const handBefore3 = s3.players.p1.hand.length
    fireSummonTrigger(s3, "p1", me3)
    assert(s3.players.p1.hand.length === handBefore3 && s3.players.p1.deck.length === 40, "該当なしなら全部デッキの下へ戻る")
}

console.log("=== 5. SD54-007-e2: F5054-21【NT-D】 ===")
{
    // 5a. 条件なし（シンボル2つ以上のスピリットがいない。アルティメットのみ）→ 使えない
    const sNone = game("ntd-no-sym")
    const u0 = put(sNone, "p1", UNICORN_UM, 1)
    putUlt(sNone, "p2", TEST_TWO_SYM_ULT, 1)
    sNone.players.p1.hand = [TEST_DM_SPIRIT]
    assert(activatableAbilities(sNone, "p1", u0).length === 0, "シンボル2以上のスピリットがいない（アルティメットのみ）ときは使えない")

    // 5b. 手札にデストロイモード無し／ブレイヴのみ → 使えない
    const sNoHand = game("ntd-no-hand")
    const u1 = put(sNoHand, "p1", UNICORN_UM, 1)
    put(sNoHand, "p2", TEST_TWO_SYM, 1)
    sNoHand.players.p1.hand = [TEST_DM_BRAVE]
    assert(activatableAbilities(sNoHand, "p1", u1).length === 0, "ブレイヴしか無いときは使えない")

    // 5c. 相手の場だけにシンボル2つ以上・自分のメインステップ・疲労状態から回復状態で入れ替え＋先に破壊
    const sOppOnly = game("ntd-opp-only", true)
    const u2 = put(sOppOnly, "p1", UNICORN_UM, 2, true) // 疲労状態
    const oppTwoSym = put(sOppOnly, "p2", TEST_TWO_SYM, 1)
    const oppSmall = put(sOppOnly, "p2", TEST_BP_2000, 1)
    sOppOnly.players.p1.hand = [TEST_DM_SPIRIT]
    const btns = activatableAbilities(sOppOnly, "p1", u2)
    assert(btns.some((b) => b.effectId === "SD54-007-e2" && b.costLabel === "【NT-D】"), "メインステップで【NT-D】が起動できる（Q1248）")
    const err = handleAction(sOppOnly, "p1", { type: "activateAbility", instanceId: u2.instanceId, effectId: "SD54-007-e2" })
    assert(err === null, "サーバーが【NT-D】を受理する")
    // 破壊が入れ替えより先：この時点ではまだ入れ替わっておらず、破壊対象選択待ち
    assert(sOppOnly.pendingChoice !== null, "破壊対象が2体いるので先に破壊の選択待ちになる")
    assert(u2.cardId === UNICORN_UM, "破壊の選択中はまだ入れ替わっていない（Q17213）")
    // 条件のシンボル2以上スピリット自身を破壊しても、入れ替えは完了する
    handleAction(sOppOnly, "p1", { type: "resolveChoice", instanceId: oppTwoSym.instanceId })
    assert(!sOppOnly.players.p2.field.spirits.includes(oppTwoSym), "選んだ相手スピリットが破壊される")
    assert(sOppOnly.players.p2.field.spirits.includes(oppSmall), "選ばなかった相手スピリットは残る")
    assert(u2.cardId === TEST_DM_SPIRIT, "破壊後に入れ替えが完了する")
    assert(u2.isRested === false, "疲労状態から回復状態で入れ替わる（Q1259）")
    assert(sOppOnly.players.p1.hand.includes(UNICORN_UM), "元のスピリットが手札に戻る")

    // 5d. 自分の場だけにシンボル2つ以上・破壊対象なしでも入れ替え可能
    const sOwnOnly = game("ntd-own-only")
    const u3 = put(sOwnOnly, "p1", UNICORN_UM, 1, true)
    put(sOwnOnly, "p1", TEST_TWO_SYM, 1)
    sOwnOnly.players.p1.hand = [TEST_DM_SPIRIT]
    const errOwn = handleAction(sOwnOnly, "p1", { type: "activateAbility", instanceId: u3.instanceId, effectId: "SD54-007-e2" })
    assert(errOwn === null, "自分の場だけにシンボル2以上でも使える")
    assert(u3.cardId === TEST_DM_SPIRIT && u3.isRested === false, "破壊対象が無くても回復状態で入れ替わる")

    // 5e. 手札候補2枚以上で断れる
    const sSkip = game("ntd-skip", true)
    const u4 = put(sSkip, "p1", UNICORN_UM, 1, true)
    put(sSkip, "p1", TEST_TWO_SYM, 1)
    sSkip.players.p1.hand = [TEST_DM_SPIRIT, TEST_DM_SPIRIT_2]
    handleAction(sSkip, "p1", { type: "activateAbility", instanceId: u4.instanceId, effectId: "SD54-007-e2" })
    assert(sSkip.pendingChoice !== null && sSkip.pendingChoice.kind === "card" && sSkip.pendingChoice.optional === true, "候補2枚なら手札選択待ち")
    handleAction(sSkip, "p1", { type: "resolveChoice" })
    assert(u4.cardId === UNICORN_UM && u4.isRested === true, "断ると入れ替わらない")
}

console.log("=== 6. SD54-008-e2: 【NT-D】コア3個トラッシュ→回復入れ替え ===")
{
    const s = game("s008-e2", false)
    const u = put(s, "p1", BANSHEE_UM, 2, true)
    const opp = put(s, "p2", TEST_TWO_SYM, 4)
    const oppTrashBefore = s.players.p2.trashCores
    s.players.p1.hand = [TEST_DM_SPIRIT]
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: u.instanceId, effectId: "SD54-008-e2" })
    assert(err === null, "SD54-008-e2 の【NT-D】が受理される")
    assert(opp.cores === 1 && s.players.p2.trashCores === oppTrashBefore + 3, "相手のスピリットのコア3個がトラッシュに置かれる")
    assert(u.cardId === TEST_DM_SPIRIT && u.isRested === false, "回復状態で入れ替わる")
}

console.log("=== 7. SD54-016: F5054-24 バトル中全軽減＋同時破壊（BP+無視） ===")
{
    // 7a. バトルしていない → 通常軽減（赤2つ→6-2=4）
    const s = game("s016-cost")
    const uni = put(s, "p1", UNICORN_UM, 1) // 赤シンボル1
    const other = put(s, "p1", TEST_BP_2000, 1) // 赤シンボル1
    const oppUni = put(s, "p2", UNICORN_UM, 1) // 相手のユニコーンガンダム
    assert(effectiveCost(s, "p1", getCard(BEAM_MAGNUM)) === 4, "バトルしていないときは通常軽減（赤2つ→6-2=4）")

    // 7b. 別名のスピリットがアタック中 → 満たさない
    s.phase = "attack"
    s.battle = { attackerInstanceId: other.instanceId, blockerInstanceId: null, directed: false }
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    assert(effectiveCost(s, "p1", getCard(BEAM_MAGNUM)) === 4, "別名のスピリットのバトルでは満たさない")

    // 7c. 自分のユニコーンガンダムがアタック中 → 軽減すべて満たす（6-4=2）、画面表示とサーバー支払い一致
    s.battle = { attackerInstanceId: uni.instanceId, blockerInstanceId: null, directed: false }
    const shownCost = effectiveCost(viewFor(s, { kind: "player", pid: "p1" }), "p1", getCard(BEAM_MAGNUM))
    assert(shownCost === 2, "アタック中は軽減すべてを満たしコスト2と表示される")
    s.players.p1.hand = [BEAM_MAGNUM]
    s.players.p1.reserve = 2
    const oppBig = put(s, "p2", TEST_BP_15000, 1)
    attachBrave(s, "p2", oppBig, TEST_BRAVE_BP5000)
    assert(effectiveBp(s, "p2", oppBig) === 20000, "合体BPは20000")
    const oppSmall1 = put(s, "p2", TEST_BP_2000, 1)
    const oppSmall2 = put(s, "p2", TEST_BP_2000_B, 1)
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(castErr === null && s.players.p1.reserve === 0, "サーバーでもコスト2で支払える")
    // モード1（非対話で先頭モード）が選ばれ、BP+5000を無視して15000以下1体＋3000以下2体を破壊
    assert(!s.players.p2.field.spirits.includes(oppBig), "BP+5000を無視してBP15000の合体スピリットを破壊できる（Q26660）")
    assert(!s.players.p2.field.spirits.includes(oppSmall1) && !s.players.p2.field.spirits.includes(oppSmall2), "BP3000以下2体も破壊される")

    // 7d. ブロック中でも満たす＋相手のユニコーンガンダムだけでは満たさない
    const sBlk = game("s016-block")
    const myUni = put(sBlk, "p1", UNICORN_UM, 1)
    const oppAtt = put(sBlk, "p2", oppUni.cardId, 1)
    sBlk.phase = "attack"
    sBlk.turnPlayer = "p2"
    sBlk.battle = { attackerInstanceId: oppAtt.instanceId, blockerInstanceId: null, directed: false }
    sBlk.isFlashTiming = true
    sBlk.priorityPlayer = "p1"
    assert(effectiveCost(sBlk, "p1", getCard(BEAM_MAGNUM)) === 5, "相手のユニコーンガンダムだけのバトルでは満たさない")
    sBlk.battle = { attackerInstanceId: oppAtt.instanceId, blockerInstanceId: myUni.instanceId, directed: false }
    assert(effectiveCost(sBlk, "p1", getCard(BEAM_MAGNUM)) === 2, "自分のユニコーンガンダムがブロック中も軽減すべてを満たす")

    // 7e. モード2（対話で選択）：ネクサス1つ＋BP3000以下2体を同時破壊
    const sM2 = game("s016-mode2", true)
    const nx = putNexus(sM2, "p2", TEST_NEXUS, 0)
    const s1 = put(sM2, "p2", TEST_BP_2000, 1)
    const s2 = put(sM2, "p2", TEST_BP_2000_B, 1)
    attachBrave(sM2, "p2", s1, TEST_BRAVE_BP5000)
    const beamEffect = getCard(BEAM_MAGNUM).effects[1]!
    assert(beamEffect.kind === "magic", "SD54-016-e2 は magic")
    if (beamEffect.kind === "magic") {
        resolveAction(sM2, "p1", null, beamEffect.action, undefined, ["red"], "magic")
    }
    assert(sM2.pendingChoice !== null && sM2.pendingChoice.kind === "option", "モード選択が立つ")
    const mode2Label = sM2.pendingChoice!.options![1]!
    const m2Err = handleAction(sM2, "p1", { type: "resolveChoice", option: mode2Label })
    assert(m2Err === null, `モード2選択が受理される (${m2Err})`)
    while (sM2.pendingChoice !== null) {
        const pc = sM2.pendingChoice
        if (pc.kind === "target") {
            handleAction(sM2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            handleAction(sM2, pc.pid, { type: "resolveChoice", option: pc.options[pc.options.length - 1]! })
        } else {
            break
        }
    }
    assert(!sM2.players.p2.field.nexuses.includes(nx), `相手のネクサス1つが破壊される (pending=${sM2.pendingChoice?.kind ?? "none"}:${sM2.pendingChoice?.prompt ?? ""})`)
    assert(!sM2.players.p2.field.spirits.includes(s1) && !sM2.players.p2.field.spirits.includes(s2), "BP+5000を無視してBP3000以下2体が破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part2167）")
