// smoke パート2416（転醒編 SD55 片面8枚＋部品 FTS-1・FTS-2）
// 対象：SD55-001・SD55-005・SD55-006・SD55-007・SD55-009・SD55-012・SD55-013・SD55-X01
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    createInstance,
    getCard,
    giveBp,
    giveTimed,
    giveTimedToPlayer,
    placeBurst,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { addCount, countOf } from "../../server/src/logic/count"
import { destroySpirit } from "../../server/src/logic/removal"
import { effectiveBp } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { matchesPick } from "../../shared/rules/cardPick"
import type { CardData, Color, EffectDef, RebirthDef } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000・非起幻）
const RED_BIG = "BS01-017" // ランスラプトル（赤・コスト5・赤2軽減・非起幻）
const NORMAL_NEXUS = "BS01-098" // 燃えさかる戦場（赤・通常ネクサス・コスト3）

// テスト用の両面カード組を CARD_DB へ登録する補助（part2390 と同形）
function registerPair(
    id: string,
    opts: {
        frontType: "spirit" | "nexus"
        backType: "spirit" | "nexus"
        color?: Color
        cost?: number
        family?: string[]
        frontLevels?: CardData["levels"]
        backLevels?: CardData["levels"]
        frontEffects?: EffectDef[]
        backEffects?: EffectDef[]
    },
): { frontId: string; backId: string } {
    const frontId = `TEST-P2416-${id}(A)`
    const backId = `TEST-P2416-${id}(B)`
    const color = opts.color ?? "red"
    const rebirth: RebirthDef = {
        name: "転醒",
        levels: [1, 2],
        countMax: 3,
        when: [{ on: "lifeReduced", side: "opponent" }],
        cores: { type: "none" },
        pay: null,
    }
    const front: CardData = {
        cardId: frontId,
        name: `テスト転醒表${id}`,
        type: opts.frontType,
        colors: [color],
        cost: opts.cost ?? 1,
        reduction: [],
        family: opts.family ?? ["獣頭"],
        levels: opts.frontLevels ?? (opts.frontType === "nexus"
            ? [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 2, bp: 0 }]
            : [{ level: 1, cores: 1, bp: 3000 }, { level: 2, cores: 3, bp: 5000 }]),
        symbol: [color],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: opts.frontEffects ?? [],
        face: "front",
        backFace: backId,
        rebirth: [rebirth],
    } as CardData
    const back: CardData = {
        cardId: backId,
        name: `テスト転醒裏${id}`,
        type: opts.backType,
        colors: [color],
        cost: 5,
        reduction: [],
        family: opts.family ?? ["獣頭"],
        levels: opts.backLevels ?? (opts.backType === "nexus"
            ? [{ level: 1, cores: 0, bp: 0 }]
            : [{ level: 1, cores: 1, bp: 7000 }, { level: 2, cores: 3, bp: 10000 }]),
        symbol: [color],
        flash: false,
        rarity: "R",
        limited: false,
        effect: "",
        effects: opts.backEffects ?? [],
        face: "back",
        frontFace: frontId,
        countOnFlip: 1,
    } as CardData
    CARD_DB.set(frontId, front)
    CARD_DB.set(backId, back)
    return { frontId, backId }
}

// 系統が道化/起幻でなくコスト1の両面スピリット（SD55-X01《神託》で doubleFaced:true のみに当たる）
const DF_SPIRIT = registerPair("SP", {
    frontType: "spirit",
    backType: "spirit",
    cost: 1,
    family: ["獣頭"],
})

// 両面ネクサス（裏面はスピリット・転醒時1��ロー。コア不足消滅で転醒時・カウント+1が出ないことの検証用）
const DF_NEXUS = registerPair("NX", {
    frontType: "nexus",
    backType: "spirit",
    cost: 3,
    family: ["起幻"],
    frontLevels: [{ level: 1, cores: 0, bp: 0 }],
    backLevels: [{ level: 1, cores: 1, bp: 7000 }],
    backEffects: [
        {
            id: "TEST-P2416-NX-B-e1",
            kind: "triggered",
            trigger: "onFlip",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

function makeState(phase: "main" | "attack" = "main", interactive = false): GameState {
    const s = createGame("sd55-t2", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 10 }, p2: { [VANILLA]: 10 } })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = phase
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

// ============================================================
// 0. FTS-1: CardPick.doubleFaced 単体検証（Q1260・Q1262）
// ============================================================
{
    assert(matchesPick(DF_SPIRIT.frontId, { doubleFaced: true }) === true, "FTS-1: 転醒前カードは doubleFaced:true に一致")
    assert(matchesPick(DF_SPIRIT.backId, { doubleFaced: true }) === true, "FTS-1: 転醒後カードも doubleFaced:true に一致")
    assert(matchesPick(DF_NEXUS.frontId, { doubleFaced: true }) === true, "FTS-1: 転醒前ネクサスも doubleFaced:true に一致")
    assert(matchesPick(VANILLA, { doubleFaced: true }) === false, "FTS-1: 通常片面カードは doubleFaced:true に不一致")
    assert(matchesPick("SD55-001", { doubleFaced: true }) === false, "FTS-1: 片面起幻カードも doubleFaced:true に不一致")
}

// ============================================================
// 1. SD55-001 ゴッドシーカー ロロドラ
// ============================================================
{
    // e1 動く：3枚にロロ＋転醒カードがあり両方回収し残り1枚破棄
    const s = makeState("main", false)
    s.players.p1.hand = ["SD55-001"]
    s.players.p1.deck = ["SD55-X01", DF_SPIRIT.frontId, VANILLA, VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes("SD55-X01"), "SD55-001-e1: 放浪の創界神ロロを回収")
    assert(s.players.p1.hand.includes(DF_SPIRIT.frontId), "SD55-001-e1: 転醒カード（FTS-1）を回収")
    assert(s.players.p1.trashCards.includes(VANILLA), "SD55-001-e1: 残った1枚を破棄")
    assert(checkNoBackFaceOffField(s) === null, "SD55-001-e1: 場外に裏面が無い（Q1262）")
}
{
    // e1 動く：ロロ＋道化竜でも両方回収
    const s = makeState("main", false)
    s.players.p1.hand = ["SD55-001"]
    s.players.p1.deck = ["SD55-X01", "SD55-005", VANILLA, VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes("SD55-X01") && s.players.p1.hand.includes("SD55-005"), "SD55-001-e1: ロロ＋道化竜を両方回収")
    assert(s.players.p1.trashCards.length === 1, "SD55-001-e1: 残り1枚破棄")
}
{
    // e1 動く：転醒カードのみ1枚回収し残り2枚破棄
    const s = makeState("main", false)
    s.players.p1.hand = ["SD55-001"]
    s.players.p1.deck = [DF_NEXUS.frontId, VANILLA, VANILLA, VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === DF_NEXUS.frontId, "SD55-001-e1: 転醒ネクサスのみ1枚回収")
    assert(s.players.p1.trashCards.length === 2, "SD55-001-e1: 残り2枚破棄")
}
{
    // e1 動かない：任意を断るとデッキが減らない／通常カードのみなら回収0・3枚破棄
    const s1 = makeState("main", true)
    s1.players.p1.hand = ["SD55-001"]
    s1.players.p1.deck = ["SD55-X01", DF_SPIRIT.frontId, VANILLA]
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.pendingChoice?.kind === "option", "SD55-001-e1: 任意確認が出る")
    act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![1]! })
    assert(s1.players.p1.deck.length === 3 && s1.players.p1.hand.length === 0, "SD55-001-e1: 断るとオープンせずデッキが減らない")

    const s2 = makeState("main", false)
    s2.players.p1.hand = ["SD55-001"]
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.trashCards.length === 3, "SD55-001-e1: 通常カードのみは回収不可で3枚破棄")
}
{
    // e2 動く／動かない：Lv2・自分メイン・起幻コスト5以上で赤シンボル+1
    const s = makeState("main", false)
    const rorodora = putSpirit(s, "p1", "SD55-001", 2) // Lv2
    assert(effectiveCost(s, "p1", getCard("SD55-006")) === 3, "SD55-001-e2: Lv2・自分メインで起幻コスト5（赤3軽減）に赤2軽減が効く（5-2=3）")
    assert(effectiveCost(s, "p1", getCard("SD55-005")) === 3, "SD55-001-e2: コスト4の起幻では追加されず赤1軽減（4-1=3）")
    assert(effectiveCost(s, "p1", getCard(RED_BIG)) === 4, "SD55-001-e2: 非起幻コスト5では追加されず赤1軽減（5-1=4）")

    s.turnPlayer = "p2"
    assert(effectiveCost(s, "p1", getCard("SD55-006")) === 4, "SD55-001-e2: 相手ターンでは追加されず赤1軽減（5-1=4）")

    s.turnPlayer = "p1"
    rorodora.cores = 1 // Lv1
    assert(effectiveCost(s, "p1", getCard("SD55-006")) === 4, "SD55-001-e2: Lv1では追加されず赤1軽減（5-1=4）")
}

// ============================================================
// 2. SD55-005 道化竜ポルドラ＆カスタードラ
// ============================================================
{
    // e1 動く：召喚時にBP5000以下を破壊するとボイドから自身に1個増える
    const s = makeState("main", false)
    putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = ["SD55-005"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p2.field.spirits.length === 0, "SD55-005-e1: BP5000以下を破壊")
    assert(s.players.p1.field.spirits[0]?.cores === 2, "SD55-005-e1: 破壊したときボイドから自身にコア+1（1→2）")
}
{
    // e1 動かない：BP6000以上／破壊耐性／任意を断る
    const s1 = makeState("main", false)
    const big = putSpirit(s1, "p2", VANILLA, 1) // BP1000
    giveBp(s1, big, 5000) // BP6000
    s1.players.p1.hand = ["SD55-005"]
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p1.field.spirits[0]?.cores === 1, "SD55-005-e1: BP6000以上は破壊できずコアも増えない")

    const s2 = makeState("main", false)
    const immune = putSpirit(s2, "p2", VANILLA, 1)
    giveTimed(s2, immune, { type: "immune", from: "opponent", against: ["spirit"] }, "turn", "p2")
    s2.players.p1.hand = ["SD55-005"]
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p1.field.spirits[0]?.cores === 1, "SD55-005-e1: 耐性で破壊できなければコアは増えない")

    const s3 = makeState("main", true)
    putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = ["SD55-005"]
    act(s3, "p1", { type: "summon", handIndex: 0 })
    assert(s3.pendingChoice?.kind === "option", "SD55-005-e1: 任意確認が出る")
    act(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![1]! })
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p1.field.spirits[0]?.cores === 1, "SD55-005-e1: 任意を断れば破壊もコア増加も起きない")
}
{
    // e2 動く／動かない：Lv2アタック時・カウント1以上でボイドから自スピリットに+1
    const s1 = makeState("attack", false)
    addCount(s1, "p1", 1)
    const sp = putSpirit(s1, "p1", "SD55-005", 3) // Lv2
    act(s1, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(sp.cores === 4, "SD55-005-e2: Lv2・カウント1以上でアタック時にコア+1（3→4）")

    const s2 = makeState("attack", false)
    const sp0 = putSpirit(s2, "p1", "SD55-005", 3) // Lv2・カウント0
    act(s2, "p1", { type: "attack", instanceId: sp0.instanceId })
    assert(sp0.cores === 3, "SD55-005-e2: カウント0ではコアが増えない")

    const s3 = makeState("attack", false)
    addCount(s3, "p1", 1)
    const spLv1 = putSpirit(s3, "p1", "SD55-005", 1) // Lv1
    act(s3, "p1", { type: "attack", instanceId: spLv1.instanceId })
    assert(spLv1.cores === 1, "SD55-005-e2: Lv1ではコアが増えない")
}

// ============================================================
// 3. SD55-006 時砂の龍子サンドラグラス
// ============================================================
{
    // e1 動く／動かない：召喚時にBP10000以下を任意破壊
    const s1 = makeState("main", false)
    putSpirit(s1, "p2", "SD55-009", 3) // Lv2 BP10000
    s1.players.p1.hand = ["SD55-006"]
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.field.spirits.length === 0, "SD55-006-e1: BP10000を破壊できる")

    const s2 = makeState("main", false)
    const big = putSpirit(s2, "p2", "SD55-009", 3)
    giveBp(s2, big, 1000) // BP11000
    s2.players.p1.hand = ["SD55-006"]
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p2.field.spirits.length === 1, "SD55-006-e1: BP11000以上は選べない")

    const s3 = makeState("main", true)
    putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.hand = ["SD55-006"]
    act(s3, "p1", { type: "summon", handIndex: 0 })
    act(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![1]! })
    assert(s3.players.p2.field.spirits.length === 1, "SD55-006-e1: 任意を断ると破壊しない")
}
{
    // e2 + e3 動く：カウント0から e2 で+1した直後に同アタックの e3（カウント1以上）で回復
    const s = makeState("attack", false)
    const sp = putSpirit(s, "p1", "SD55-006", 3) // Lv2（起幻）
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(countOf(s, "p1") === 1, "SD55-006-e2: カウント0→1に増えた")
    assert(sp.isRested === false, "SD55-006-e3: 同アタック内でカウント1以上を満たし自身（起幻）が回復")

    // バトルを終わらせて同ターン2回目のアタック：e2 はカウント1→2になるが、e3 はターン1回のため回復しない
    s.battle = null
    s.phase = "attack"
    s.priorityPlayer = "p1"
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(countOf(s, "p1") === 2, "SD55-006-e2: 2回目のアタックでカウント1→2")
    assert(sp.isRested === true, "SD55-006-e3: ターンに1回のため同ターン2回目は回復しない")
}
{
    // e2 動かない：カウント3以上では増えない／任意を断ると増えず e3 も不発
    const s1 = makeState("attack", false)
    addCount(s1, "p1", 3)
    const sp1 = putSpirit(s1, "p1", "SD55-006", 3)
    act(s1, "p1", { type: "attack", instanceId: sp1.instanceId })
    assert(countOf(s1, "p1") === 3, "SD55-006-e2: カウント3以上では増えない")

    const s2 = makeState("attack", true)
    const sp2 = putSpirit(s2, "p1", "SD55-006", 3)
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(s2.pendingChoice?.kind === "option", "SD55-006-e2: 任意確認が出る")
    act(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![1]! })
    assert(countOf(s2, "p1") === 0 && sp2.isRested === true, "SD55-006-e2/e3: e2を断るとカウント0のままでe3も回復しない")

    // e3 動かない：非起幻スピリットは回復できない
    const s3 = makeState("attack", false)
    addCount(s3, "p1", 3)
    const sp3 = putSpirit(s3, "p1", "SD55-006", 3)
    const nonKigen = putSpirit(s3, "p1", VANILLA, 1)
    nonKigen.isRested = true
    act(s3, "p1", { type: "attack", instanceId: sp3.instanceId })
    assert(nonKigen.isRested === true, "SD55-006-e3: 非起幻スピリットは回復対象にならない")
}

// ============================================================
// 4. SD55-007 道化竜トリックスタードラゴン
// ============================================================
{
    // e1 動く：自分アタックステップ開始時、トラッシュの通常コア3個を起幻へ置き、ソウルコアは残る
    const s = makeState("main", false)
    const sp = putSpirit(s, "p1", "SD55-007", 1)
    s.players.p1.trashCores = 4
    s.players.p1.soulCore = { zone: "trash" }
    act(s, "p1", { type: "nextPhase" }) // main -> attack
    assert(sp.cores === 4, "SD55-007-e1: トラッシュの通常コア3個を起幻スピリットに置いた（1→4）")
    assert(s.players.p1.trashCores === 1 && s.players.p1.soulCore.zone === "trash", "SD55-007-e1: ソウルコアはトラッシュに残る")
}
{
    // e1 動く／動かない：通常コア2個のみなら2個／ソウルコアのみなら0個／相手アタックステップ開始は不発
    const s1 = makeState("main", false)
    const sp1 = putSpirit(s1, "p1", "SD55-007", 1)
    s1.players.p1.trashCores = 2
    s1.players.p1.soulCore = { zone: "reserve" }
    act(s1, "p1", { type: "nextPhase" })
    assert(sp1.cores === 3 && s1.players.p1.trashCores === 0, "SD55-007-e1: 通常コア2個だけなら2個置かれる")

    const s2 = makeState("main", false)
    const sp2 = putSpirit(s2, "p1", "SD55-007", 1)
    s2.players.p1.trashCores = 1
    s2.players.p1.soulCore = { zone: "trash" }
    act(s2, "p1", { type: "nextPhase" })
    assert(sp2.cores === 1 && s2.players.p1.trashCores === 1, "SD55-007-e1: ソウルコアだけは動かない")

    const s3 = makeState("main", false)
    s3.turnPlayer = "p2"
    s3.priorityPlayer = "p2"
    const sp3 = putSpirit(s3, "p1", "SD55-007", 1)
    s3.players.p1.trashCores = 3
    act(s3, "p2", { type: "nextPhase" })
    assert(sp3.cores === 1 && s3.players.p1.trashCores === 3, "SD55-007-e1: 相手アタックステップ開始時は発揮しない")
}
{
    // e2 動く／動かない：Lv3アタック時にトラッシュの転醒カード1枚を手札に戻して回復（FTS-1・ターン1回）
    const s = makeState("attack", false)
    const sp = putSpirit(s, "p1", "SD55-007", 4) // Lv3
    s.players.p1.trashCards = [VANILLA, DF_SPIRIT.frontId]
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s.players.p1.hand.includes(DF_SPIRIT.frontId), "SD55-007-e2: トラッシュの転醒カードを手札に戻した（FTS-1）")
    assert(!s.players.p1.hand.includes(VANILLA), "SD55-007-e2: 通常カードは戻らない")
    assert(sp.isRested === false, "SD55-007-e2: コスト支払いで自身が回復")

    // 同ターン2回目のアタック：ターンに1回のため不可
    s.battle = null
    s.phase = "attack"
    s.priorityPlayer = "p1"
    s.players.p1.trashCards.push(DF_NEXUS.frontId)
    act(s, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(sp.isRested === true && s.players.p1.trashCards.includes(DF_NEXUS.frontId), "SD55-007-e2: 同ターン2回目は不可")

    // Lv2では不可／通常カードのみでは不可
    const s2 = makeState("attack", false)
    const spLv2 = putSpirit(s2, "p1", "SD55-007", 3) // Lv2
    s2.players.p1.trashCards = [DF_SPIRIT.frontId]
    act(s2, "p1", { type: "attack", instanceId: spLv2.instanceId })
    assert(spLv2.isRested === true && s2.players.p1.trashCards.includes(DF_SPIRIT.frontId), "SD55-007-e2: Lv2では発揮しない")

    const s3 = makeState("attack", false)
    const spNoDf = putSpirit(s3, "p1", "SD55-007", 4) // Lv3
    s3.players.p1.trashCards = [VANILLA]
    act(s3, "p1", { type: "attack", instanceId: spNoDf.instanceId })
    assert(spNoDf.isRested === true && s3.players.p1.hand.length === 0, "SD55-007-e2: 通常カードのみでは払えず回復しない")
}

// ============================================================
// 5. SD55-009 道化竜フール・ジョーカードラゴン
// ============================================================
{
    // e1 動く／動かない（カウント増加バースト・Q17228：場の効果解決後に発動）
    const s = makeState("main", true)
    placeBurst(s, "p1", "SD55-009")
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", "SD55-009", 3) // BP10000
    // カウント0→1では条件無視発動できない
    addCount(s, "p1", 1)
    assert(s.pendingChoice === null && s.players.p1.burst === "SD55-009", "SD55-009-e1: カウント0→1では条件無視発動できない")

    // カウント1→2（SD55-X01 で DF_NEXUS を裏返して転醒時1ドロー＋カウント+1）→ 転醒時ドローがバースト効果より先に解決（Q17228）
    const roro = putGrandwalker(s, "p1", "SD55-X01", 3)
    putNexus(s, "p1", DF_NEXUS.frontId, 1)
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "activateAbility", instanceId: roro.instanceId, effectId: "SD55-X01-e2" })
    assert(s.pendingChoice?.kind === "option", "SD55-009-e1(Q17228): ロロの神技モード選択が出る")
    act(s, "p1", { type: "resolveChoice", option: "自分の転醒前ネクサス1つを裏返す" })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("バースト"), "SD55-009-e1(Q17228): カウント1→2でバースト発動確認が出る")
    act(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    // 残りの選択待ち（破壊対象・無償召喚のLv等）を先頭で進める
    while (s.pendingChoice) {
        const pc = s.pendingChoice
        if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        else if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates![0]! })
        else break
    }
    const drawLogIdx = s.log.findIndex((l) => String(l).includes("1枚ドロー"))
    const burstLogIdx = s.log.findIndex((l) => String(l).includes("道化竜フール・ジョーカードラゴン") && String(l).includes("バースト効果"))
    assert(s.players.p1.deck.length === deckBefore - 1 && drawLogIdx >= 0 && (burstLogIdx < 0 || drawLogIdx < burstLogIdx), "SD55-009-e1(Q17228): 場の転醒時効果（1ドロー）がバースト効果より先に解決")
    assert(s.players.p2.field.spirits.length === 0, "SD55-009-e1: BP12000以下を2体破壊")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "SD55-009"), "SD55-009-e1: 効果発揮後に無償召喚された")
}
{
    // e1 動く／動かない（通常バースト条件：相手による破壊・消滅後／自分効果は不可）
    const s1 = makeState("main", false)
    s1.turnPlayer = "p2"
    s1.priorityPlayer = "p2"
    placeBurst(s1, "p1", "SD55-009")
    putSpirit(s1, "p1", VANILLA, 1) // BP1000（相手 SD55-005 に破壊される）
    s1.players.p2.hand = ["SD55-005"]
    act(s1, "p2", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === "SD55-009"), "SD55-009-e1: 相手効果による破壊後に発動し召喚")

    const s2 = makeState("main", false)
    placeBurst(s2, "p1", "SD55-009")
    const selfVictim = putSpirit(s2, "p1", VANILLA, 1)
    destroySpirit(s2, "p1", selfVictim.instanceId, "destroy", { sourceType: "spirit", sourcePid: "p1" })
    assert(s2.players.p1.burst === "SD55-009", "SD55-009-e1: 自分の効果による破壊では発動しない")
}
{
    // e2 動く／動かない：Lv2アタック時、自身BP以下を任意破壊し破壊したら1ドロー
    const s1 = makeState("attack", false)
    const sp = putSpirit(s1, "p1", "SD55-009", 3) // Lv2 BP10000
    putSpirit(s1, "p2", "SD55-009", 3) // BP10000
    const handBefore = s1.players.p1.hand.length
    act(s1, "p1", { type: "attack", instanceId: sp.instanceId })
    assert(s1.players.p2.field.spirits.length === 0, "SD55-009-e2: 自身BP（10000）以下を破壊")
    assert(s1.players.p1.hand.length === handBefore + 1, "SD55-009-e2: 破壊したとき1ドロー")

    const s2 = makeState("attack", false)
    const sp2 = putSpirit(s2, "p1", "SD55-009", 3) // Lv2 BP10000
    const big = putSpirit(s2, "p2", "SD55-009", 3)
    giveBp(s2, big, 1000) // BP11000
    act(s2, "p1", { type: "attack", instanceId: sp2.instanceId })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p1.hand.length === 0, "SD55-009-e2: BP11000以上は対象外でドローなし")

    const s3 = makeState("attack", false)
    const spLv1 = putSpirit(s3, "p1", "SD55-009", 1) // Lv1
    putSpirit(s3, "p2", VANILLA, 1)
    act(s3, "p1", { type: "attack", instanceId: spLv1.instanceId })
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p1.hand.length === 0, "SD55-009-e2: Lv1では発揮しない")
}

// ============================================================
// 6. SD55-012 クリメイションフレイム ＋ FTS-2
// ============================================================
{
    // e2（FTS-2）動く：カウント1以上でフラッシュ使用→破壊後任意で手札に戻せる＋同ターン2回目はトラッシュへ
    const s = makeState("attack", true)
    addCount(s, "p1", 1)
    const attacker = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = ["SD55-012"]
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    // フラッシュタイミング（相手パス→自分フラッシュ）
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(s.pendingChoice?.kind === "option", "FTS-2: 手札に戻す任意確認が出る")
    assert(s.pendingChoice?.sourceCardId === "SD55-012", "FTS-2: 選択待ちに sourceCardId が載っている")
    act(s, "p1", { type: "resolveChoice", option: "手札に戻す" })
    assert(s.players.p2.field.spirits.length === 0, "SD55-012-e2: BP6000以下を破壊")
    assert(s.players.p1.hand.includes("SD55-012"), "SD55-012-e2(FTS-2): 手札に戻った")
    assert(!s.players.p1.trashCards.includes("SD55-012"), "SD55-012-e2(FTS-2): トラッシュに行っていない")

    // 同ターン2回目のフラッシュ使用：破壊は発揮するが、手札に戻す確認は出ずトラッシュへ
    putSpirit(s, "p2", VANILLA, 1)
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(s.pendingChoice === null, "SD55-012-e2(FTS-2): 同ターン2回目は戻す確認が出ない")
    assert(s.players.p2.field.spirits.length === 0, "SD55-012-e2(FTS-2): 同ターン2回目もBP6000以下破壊は発揮")
    assert(s.players.p1.trashCards.includes("SD55-012") && !s.players.p1.hand.includes("SD55-012"), "SD55-012-e2(FTS-2): 同ターン2回目はトラッシュへ行く")
}
{
    // e2（FTS-2）動かない：任意を断るとトラッシュへ／カウント0では戻せない／手札増加禁止では戻せない
    const s1 = makeState("attack", true)
    addCount(s1, "p1", 1)
    const atk1 = putSpirit(s1, "p1", VANILLA, 1)
    s1.players.p1.hand = ["SD55-012"]
    act(s1, "p1", { type: "attack", instanceId: atk1.instanceId })
    act(s1, "p2", { type: "pass" })
    // 対象不在でも「その後」で手札に戻す確認が出る（CONJUNCTION.md）
    act(s1, "p1", { type: "castMagic", handIndex: 0 })
    assert(s1.pendingChoice?.kind === "option", "SD55-012-e2: 破壊対象不在でもカウント1以上なら戻す確認が出る")
    act(s1, "p1", { type: "resolveChoice", option: "トラッシュに置く" })
    assert(s1.players.p1.trashCards.includes("SD55-012") && s1.players.p1.hand.length === 0, "SD55-012-e2(FTS-2): 断るとトラッシュへ行く")

    const s2 = makeState("attack", true)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = ["SD55-012"]
    act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(s2.pendingChoice === null && s2.players.p1.trashCards.includes("SD55-012"), "SD55-012-e2: カウント0では戻せずトラッシュへ")

    const s3 = makeState("attack", true)
    addCount(s3, "p1", 1)
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    giveTimedToPlayer(s3, "p1", { type: "playerRule", rule: { type: "noHandGain" } }, "turn")
    s3.players.p1.hand = ["SD55-012"]
    act(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "castMagic", handIndex: 0 })
    assert(s3.pendingChoice === null && s3.players.p1.trashCards.includes("SD55-012"), "SD55-012-e2(FTS-2): 手札増加制限中は戻せずトラッシュへ")
}
{
    // e1 + FTS-2（バースト発動→thenPay: "flash"→手札に戻す）＋通常バースト条件（相手スピリット召喚時）
    const s1 = makeState("main", true)
    placeBurst(s1, "p1", "SD55-012")
    const oppBig = putSpirit(s1, "p2", "SD55-009", 3) // BP10000（<=15000）
    putSpirit(s1, "p2", VANILLA, 1) // BP1000（<=6000）
    // カウント0→1でバースト発動（Q26662）
    addCount(s1, "p1", 1)
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.prompt.includes("バースト"), "SD55-012-e1: カウント0→1でバースト発動確認が出る")
    act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    // 1体目破壊対象選択（BP10000 の SD55-009 を選ぶ）
    if (s1.pendingChoice?.kind === "target") {
        act(s1, "p1", { type: "resolveChoice", instanceId: oppBig.instanceId })
    }
    // thenPay 確認（コストを支払ってフラッシュ効果を発揮する）
    assert(s1.pendingChoice?.kind === "option" && s1.pendingChoice.burstThenPay !== undefined, "SD55-012-e1: thenPay 確認が出る")
    act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice!.options![0]! })
    // 支払い確認が残っていれば先頭で払う
    if (s1.pendingChoice?.effectCostPay !== undefined) {
        act(s1, "p1", { type: "resolveChoice", option: s1.pendingChoice.options![0]! })
    }
    // フラッシュ効果で残り1体（BP1000）が破壊され、FTS-2 の手札回収確認が出る
    assert(s1.pendingChoice?.kind === "option" && (s1.pendingChoice.options?.includes("手札に戻す") ?? false), "SD55-012-e1(FTS-2): バーストの thenPay 経由でも手札に戻す確認が出る")
    act(s1, "p1", { type: "resolveChoice", option: "手札に戻す" })
    assert(s1.players.p2.field.spirits.length === 0, "SD55-012-e1/e2: バースト破壊＋thenPayフラッシュ破壊の両方が解決")
    assert(s1.players.p1.hand.includes("SD55-012") && s1.players.p1.burst === null && !s1.players.p1.trashCards.includes("SD55-012"), "SD55-012-e1(FTS-2): バーストから直接手札に戻った")

    // 通常条件：相手の『このスピリットの召喚時』発揮後に発動する／ネクサス配置では発動しない
    const s2 = makeState("main", false)
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    placeBurst(s2, "p1", "SD55-012")
    s2.players.p2.hand = [NORMAL_NEXUS]
    act(s2, "p2", { type: "setNexus", handIndex: 0 })
    assert(s2.players.p1.burst === "SD55-012", "SD55-012-e1: 相手のネクサス配置では通常バースト条件を満たさない")

    s2.players.p2.hand = ["SD55-001"]
    s2.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    act(s2, "p2", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.burst === null && s2.players.p2.field.spirits.length === 0, "SD55-012-e1: 相手のスピリット召喚時発揮後に発動しBP15000以下を破壊")
}

// ============================================================
// 7. SD55-013 フォースブライトドロー（Q26663）
// ============================================================
{
    // カウント0・残り手札1枚 → 3枚ドローして手札4枚
    const s1 = makeState("main", false)
    s1.players.p1.hand = ["SD55-013", VANILLA]
    act(s1, "p1", { type: "castMagic", handIndex: 0 })
    assert(s1.players.p1.hand.length === 4, "SD55-013-e1: カウント0・残り手札1枚で手札4枚になるまで3枚ドロー")

    // カウント1・残り手札4枚 → 0枚ドロー
    const s2 = makeState("main", false)
    addCount(s2, "p1", 1)
    s2.players.p1.hand = ["SD55-013", VANILLA, VANILLA, VANILLA, VANILLA]
    act(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(s2.players.p1.hand.length === 4, "SD55-013-e1: カウント1・残り手札4枚以上では0枚ドロー")

    // カウント2・残り手札4枚 → 強制3枚ドローで手札7枚（Q26663）
    const s3 = makeState("main", false)
    addCount(s3, "p1", 2)
    s3.players.p1.hand = ["SD55-013", VANILLA, VANILLA, VANILLA, VANILLA]
    act(s3, "p1", { type: "castMagic", handIndex: 0 })
    assert(s3.players.p1.hand.length === 7, "SD55-013-e1(Q26663): カウント2・残り手札4枚でも必ず3枚ドロー（4→7）")

    // カウント2・残り手札0枚 → 強制3枚ドローで手札3枚（4枚にならない：Q26663）
    const s4 = makeState("main", false)
    addCount(s4, "p1", 2)
    s4.players.p1.hand = ["SD55-013"]
    act(s4, "p1", { type: "castMagic", handIndex: 0 })
    assert(s4.players.p1.hand.length === 3, "SD55-013-e1(Q26663): カウント2・残り手札0枚でも4枚ではなく必ず3枚ドロー")
}
{
    // e2 フラッシュ：自分または相手のスピリット1体をターン終了までBP+3000
    const s = makeState("attack", true)
    const own = putSpirit(s, "p1", VANILLA, 1) // BP1000
    const opp = putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = ["SD55-013"]
    act(s, "p1", { type: "attack", instanceId: own.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(s.pendingChoice?.kind === "target", "SD55-013-e2: 自分・相手のスピリット選択が出る")
    assert(s.pendingChoice!.candidates!.includes(own.instanceId) && s.pendingChoice!.candidates!.includes(opp.instanceId), "SD55-013-e2: 自分も相手も候補に入る")
    act(s, "p1", { type: "resolveChoice", instanceId: own.instanceId })
    assert(effectiveBp(s, "p1", own) === 4000, "SD55-013-e2: 選んだスピリットがBP+3000（1000→4000）")
}

// ============================================================
// 8. SD55-X01 放浪の創界神ロロ（FTS-1・Q1273・Q1278・Q1283・Q24282・Q30229）
// ============================================================
{
    // 《神託》：配置時3枚落とし（転醒スピリット・転醒ネクサスに反応）／同名2枚目は落とし不可
    const s = makeState("main", false)
    s.players.p1.hand = ["SD55-X01", "SD55-X01"]
    s.players.p1.deck = [DF_SPIRIT.frontId, DF_NEXUS.frontId, VANILLA, DF_SPIRIT.frontId, DF_NEXUS.frontId, VANILLA]
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    const roro1 = s.players.p1.field.grandwalkers[0]!
    assert(roro1.cores === 2, "SD55-X01《神託》: 配置時3枚落としで転醒スピリット＋転醒ネクサスに反応しコア+2（FTS-1）")
    assert(s.players.p1.deck.length === 3, "SD55-X01《神託》: デッキから3枚落とした")

    // 同名2枚目配置：3枚落とし不可
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(s.players.p1.deck.length === 3, "SD55-X01《神託》: 同名2枚目配置時は3枚落とし不可")
}
{
    // 《神託》：召喚・配置時反応（道化/起幻コスト3以上・転醒スピリット・転醒ネクサスは乗る／コスト1通常や通常ネクサスは乗らない）
    const s = makeState("main", false)
    const roro = putGrandwalker(s, "p1", "SD55-X01", 0)
    s.players.p1.hand = ["SD55-001", DF_SPIRIT.frontId, DF_NEXUS.frontId, VANILLA, NORMAL_NEXUS]
    // 1. 道化/起幻コスト3以上（SD55-001）→ +1
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(roro.cores === 1, "SD55-X01《神託》: 道化/起幻コスト3以上召喚で+1")
    // 2. 転醒スピリット（コスト1・非道化/非起幻・効果無効でも両面カードなら対象：Q1273）→ +1
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(roro.cores === 2, "SD55-X01《神託》: コスト1非起幻の転醒スピリット召喚でも+1（FTS-1・Q1273）")
    // 3. 転醒ネクサス配置 → +1
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(roro.cores === 3, "SD55-X01《神託》: 転醒ネクサス配置で+1（FTS-1）")
    // 4. 通常スピリット（コスト1・非起幻）→ 乗らない
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(roro.cores === 3, "SD55-X01《神託》: コスト1通常スピリットでは乗らない")
    // 5. 通常ネクサス配置 → 乗らない
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(roro.cores === 3, "SD55-X01《神託》: 通常ネクサス配置では乗らない")
}
{
    // 【神域】e1：自分メインで起幻スピリット召喚時、6色の任意1色軽減を満たせる／非起幻・相手ターンは神のまま
    const s = makeState("main", false)
    putGrandwalker(s, "p1", "SD55-X01", 0)
    // SD55-005（コスト4・赤2緑1・起幻）：神シンボル1つが赤または緑として1軽減（4-1=3）
    assert(effectiveCost(s, "p1", getCard("SD55-005")) === 3, "SD55-X01-e1: 自分メインで起幻スピリット召喚時に6色軽減1つを満たす（4-1=3）")
    // 非起幻（RED_BIG：コスト5・赤2軽減）には効かない
    assert(effectiveCost(s, "p1", getCard(RED_BIG)) === 5, "SD55-X01-e1: 非起幻スピリットには色シンボルにならない")
    // 相手ターンでは効かない
    s.turnPlayer = "p2"
    assert(effectiveCost(s, "p1", getCard("SD55-005")) === 4, "SD55-X01-e1: 相手ターンでは色シンボルにならない")
}
{
    // 【神技：3】e2：コア3個払って1ドロー／同ターン2回目不可／コア2個以下起動不可
    const s = makeState("main", true)
    const roro = putGrandwalker(s, "p1", "SD55-X01", 2) // Lv1（コア2）
    const resFail = act(s, "p1", { type: "activateAbility", instanceId: roro.instanceId, effectId: "SD55-X01-e2" })
    assert(resFail !== null, "SD55-X01-e2: コア2個以下（Lv1）では起動不可")

    roro.cores = 6
    const handBefore = s.players.p1.hand.length
    // 転醒前ネクサスが場に無いのでドロー1だけが成立→自動で1ドロー
    act(s, "p1", { type: "activateAbility", instanceId: roro.instanceId, effectId: "SD55-X01-e2" })
    assert(roro.cores === 3 && s.players.p1.hand.length === handBefore + 1, "SD55-X01-e2: コア3個払って1ドロー")

    // 同ターン2回目は起動不可
    const resAgain = act(s, "p1", { type: "activateAbility", instanceId: roro.instanceId, effectId: "SD55-X01-e2" })
    assert(resAgain !== null, "SD55-X01-e2: ターンに1回のため同ターン2回目は起動不可")
}
{
    // 【神技：3】e2：コア1個以上乗った転醒前ネクサスを裏返すとカウント+1＆転醒時効果発揮（Q1278）
    const s = makeState("main", true)
    const roro = putGrandwalker(s, "p1", "SD55-X01", 3)
    putNexus(s, "p1", DF_NEXUS.frontId, 1)
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "activateAbility", instanceId: roro.instanceId, effectId: "SD55-X01-e2" })
    assert(s.pendingChoice?.kind === "option", "SD55-X01-e2: 転醒前ネクサスがありカウント2以下なら2択が出る")
    act(s, "p1", { type: "resolveChoice", option: "自分の転醒前ネクサス1つを裏返す" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DF_NEXUS.backId && sp.cores === 1), "SD55-X01-e2(Q1278): 転醒後スピリットとしてフィールドに残る")
    assert(countOf(s, "p1") === 1, "SD55-X01-e2(Q1278): カウント+1される")
    assert(s.players.p1.hand.length === handBefore + 1, "SD55-X01-e2(Q1278): 転醒時効果（1ドロー）が発揮する")
}
{
    // 【神技：3】e2（Q24282・Q1283）：コア0個の転醒前ネクサスを裏返すとコア移動不可→維持コア不足で消滅しカウント+1なし・転醒時なし
    const s = makeState("main", true)
    const roro = putGrandwalker(s, "p1", "SD55-X01", 3)
    putNexus(s, "p1", DF_NEXUS.frontId, 0)
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "activateAbility", instanceId: roro.instanceId, effectId: "SD55-X01-e2" })
    assert(s.pendingChoice?.kind === "option", "SD55-X01-e2(Q24282): コア0の転醒前ネクサスでも裏返しを選べる")
    act(s, "p1", { type: "resolveChoice", option: "自分の転醒前ネクサス1つを裏返す" })
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.field.nexuses.length === 0, "SD55-X01-e2(Q24282): 維持コア不足で消滅し場から離れる")
    assert(s.players.p1.trashCards.includes(DF_NEXUS.frontId), "SD55-X01-e2(Q24282): 消滅したカードは表向き（A面）でトラッシュへ（Q1262）")
    assert(countOf(s, "p1") === 0, "SD55-X01-e2(Q24282): 消滅したためカウントは増えない")
    assert(s.players.p1.hand.length === handBefore, "SD55-X01-e2(Q24282): 消滅したため転醒時効果は発揮しない")
    assert(checkNoBackFaceOffField(s) === null, "SD55-X01-e2(Q24282): 場外に裏面が無い")
}
{
    // 【神技：3】e2（Q30229）：創界神ネクサス（通常ネクサス以外）は裏返し対象外／カウント3以上では裏返しを選べない
    const s1 = makeState("main", true)
    const roro1 = putGrandwalker(s1, "p1", "SD55-X01", 3)
    // 創界神ネクサスしかない（通常転醒前ネクサスが無い）→ 裏返しは成立せず自動で1ドローのみ
    const handBefore1 = s1.players.p1.hand.length
    act(s1, "p1", { type: "activateAbility", instanceId: roro1.instanceId, effectId: "SD55-X01-e2" })
    assert(s1.pendingChoice === null && s1.players.p1.hand.length === handBefore1 + 1, "SD55-X01-e2(Q30229): 創界神ネクサスは裏返し対象にならずドローのみ成立")

    const s2 = makeState("main", true)
    addCount(s2, "p1", 3)
    const roro2 = putGrandwalker(s2, "p1", "SD55-X01", 3)
    putNexus(s2, "p1", DF_NEXUS.frontId, 1)
    const handBefore2 = s2.players.p1.hand.length
    act(s2, "p1", { type: "activateAbility", instanceId: roro2.instanceId, effectId: "SD55-X01-e2" })
    assert(s2.pendingChoice === null && s2.players.p1.hand.length === handBefore2 + 1, "SD55-X01-e2: カウント3以上では裏返しを選べずドローのみ成立")
}

// 「裏返す」だけの効果はコアを動かせない（Q24282）ので、コアが足りないネクサスは消滅する。選ぶ画面で名前を出して知らせる
{
    const s = makeState("main", true)
    s.players.p1.deck = [VANILLA, VANILLA]
    const roro = putGrandwalker(s, "p1", "SD55-X01", 5)
    const none = putNexus(s, "p1", "BS52-060", 0) // 決闘者たちの戦場
    const one = putNexus(s, "p1", "BS52-065", 1) // 大海門
    act(s, "p1", { type: "activateAbility", instanceId: roro.instanceId, effectId: "SD55-X01-e2" })
    const modePrompt = s.pendingChoice?.prompt ?? ""
    assert(modePrompt.includes("裏返すと消滅します：決闘者たちの戦場［コア0個］") && !modePrompt.includes("大海門"), `効果を選ぶ画面に、消滅するネクサスだけ名前が出る（${modePrompt}）`)
    act(s, "p1", { type: "resolveChoice", option: "自分の転醒前ネクサス1つを裏返す" })
    const pickPrompt = s.pendingChoice?.prompt ?? ""
    assert(pickPrompt.includes("裏返すと消滅します：決闘者たちの戦場［コア0個］"), `裏返すネクサスを選ぶ画面にも出る（${pickPrompt}）`)
    act(s, "p1", { type: "resolveChoice", instanceId: one.instanceId })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === one.instanceId), "コア1個の大海門はスピリットとして残る")
    assert(s.players.p1.field.nexuses.some((x) => x.instanceId === none.instanceId), "選ばなかった方はそのまま")

    // 全部足りていれば、余計な文は出さない
    const ok = makeState("main", true)
    ok.players.p1.deck = [VANILLA]
    const roro2 = putGrandwalker(ok, "p1", "SD55-X01", 5)
    putNexus(ok, "p1", "BS52-060", 1)
    act(ok, "p1", { type: "activateAbility", instanceId: roro2.instanceId, effectId: "SD55-X01-e2" })
    assert(ok.pendingChoice !== null && !ok.pendingChoice.prompt.includes("消滅"), "コアが足りていれば注意は出ない")
}
