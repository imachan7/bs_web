// smoke パート2418（BS52A 1組目：部品 F52A-1・F52A-2・F52A-4 ＋ BS52-t1 12枚14面）
// 対象：BS52-006・007(A/B)・009・010・014・015(A/B)・016・019・022・024・026・029
import {
    act,
    assert,
    createGame as rawCreateGame,
    createInstance,
    getCard,
    placeBurst,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"
import { addCount, countOf } from "../../server/src/logic/count"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { destroySpirit } from "../../server/src/logic/removal"
import { runTurnStart } from "../../server/src/logic/PhaseManager"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { countAuraCounter } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { refreshTrashCoreReturnBlocked } from "../../shared/rules/constraints"
import { instColors } from "../../shared/rules/level"
import type { CardData, Color, RebirthDef } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const NORMAL_NEXUS = "BS01-098" // 燃えさかる戦場（赤・通常ネクサス）
const ZEKKOU = "SD06-016" // 絶甲氷盾（白・コスト4・フラッシュ：バトル終了時アタックステップ終了）

function createGame(): GameState {
    const s = rawCreateGame("p2418", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 2
    s.phase = "main"
    s.turnPlayer = "p1"
    return s
}

// テスト用カード登録補助
function regCard(card: Partial<CardData> & { cardId: string; name: string; type: CardData["type"]; colors: Color[] }): string {
    const base: CardData = {
        cardId: card.cardId,
        name: card.name,
        type: card.type,
        colors: card.colors,
        cost: card.cost ?? 3,
        reduction: card.reduction ?? [],
        family: card.family ?? [],
        levels:
            card.levels ??
            (card.type === "spirit"
                ? [
                      { level: 1, cores: 1, bp: 4000 },
                      { level: 2, cores: 3, bp: 8000 },
                  ]
                : []),
        symbol: card.symbol ?? (card.type === "magic" ? [] : [card.colors[0]]),
        flash: card.flash ?? card.type === "magic",
        rarity: "C",
        limited: false,
        effect: card.effect ?? "",
        effects: card.effects ?? [],
        ...(card.face ? { face: card.face } : {}),
        ...(card.backFace ? { backFace: card.backFace } : {}),
        ...(card.frontFace ? { frontFace: card.frontFace } : {}),
        ...(card.rebirth ? { rebirth: card.rebirth } : {}),
        ...(card.countOnFlip ? { countOnFlip: card.countOnFlip } : {}),
    } as CardData
    CARD_DB.set(card.cardId, base)
    return card.cardId
}

// テスト用両面カード対
function regDouble(id: string, color: Color, family: string[] = ["起幻"]): { frontId: string; backId: string } {
    const frontId = `TEST-P2418-${id}_A`
    const backId = `TEST-P2418-${id}_B`
    const rebirth: RebirthDef = {
        name: "転醒",
        levels: [1],
        countMax: 3,
        when: [{ on: "lifeReduced", side: "opponent" }],
        cores: { type: "none" },
        pay: null,
    }
    regCard({
        cardId: frontId,
        name: `テスト転醒${id}`,
        type: "spirit",
        colors: [color],
        family,
        face: "front",
        backFace: backId,
        rebirth: [rebirth],
    })
    regCard({
        cardId: backId,
        name: `テスト転醒裏${id}`,
        type: "spirit",
        colors: [color],
        family,
        face: "back",
        frontFace: frontId,
        countOnFlip: 1,
    })
    return { frontId, backId }
}

const W_DF1 = regDouble("W1", "white", ["甲獣"])
const W_DF2 = regDouble("W2", "white", ["甲獣"])
const W_DF3 = regDouble("W3", "white", ["甲獣"])
const R_DF = regDouble("R1", "red", ["戦竜"])

// テスト用：導きの少女ヴィーナ（通常カード）
const VINA = regCard({
    cardId: "TEST-P2418-VINA",
    name: "導きの少女ヴィーナ",
    type: "nexus",
    colors: ["white"],
    family: ["創界神", "起幻"],
})
// テスト用：白・起幻（非両面）
const WHITE_KIGEN = regCard({
    cardId: "TEST-P2418-WK",
    name: "テスト白起幻",
    type: "spirit",
    colors: ["white"],
    family: ["起幻"],
})

// テスト用：BP帯ダミー（4000/5000/6000/7000/8000/9000/10000）
function regBpDummy(bp: number): string {
    return regCard({
        cardId: `TEST-P2418-BP${bp}`,
        name: `ダミーBP${bp}`,
        type: "spirit",
        colors: ["white"],
        levels: [{ level: 1, cores: 1, bp }],
    })
}
const BP4000 = regBpDummy(4000)
const BP5000 = regBpDummy(5000)
const BP6000 = regBpDummy(6000)
const BP7000 = regBpDummy(7000)
const BP8000 = regBpDummy(8000)
const BP9000 = regBpDummy(9000)
const BP10000 = regBpDummy(10000)

// テスト用：重装甲：紫を持つスピリット
const ARMOR_PURPLE = regCard({
    cardId: "TEST-P2418-ARMOR-P",
    name: "テスト重装甲紫",
    type: "spirit",
    colors: ["white"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    effects: [{ id: "TP2418-AP-e1", kind: "keyword", keyword: "heavyArmor", levels: [1], colors: ["purple"] }],
})

// テスト用：ライフ減少後ドローバースト
const LIFE_DRAW_BURST = regCard({
    cardId: "TEST-P2418-LDB",
    name: "テストライフ減少ドローバースト",
    type: "magic",
    colors: ["white"],
    effects: [
        { id: "TP2418-LDB-e1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } },
    ],
})

// テスト用：相手スピリット1体破壊フラッシュマジック（BS52-026耐性検証用）
const KILL_FLASH = regCard({
    cardId: "TEST-P2418-KF",
    name: "テスト破壊フラッシュ",
    type: "magic",
    colors: ["red"],
    cost: 0,
    effects: [{ id: "TP2418-KF-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
})

// テスト用：相手スピリット1体を手札に戻す／デッキ下に戻すマジック（BS52-022検証用）
const BOUNCE_HAND = regCard({
    cardId: "TEST-P2418-BH",
    name: "テスト手札戻し",
    type: "magic",
    colors: ["white"],
    cost: 0,
    effects: [{ id: "TP2418-BH-e1", kind: "magic", timing: "main", action: { type: "return", to: "hand", count: 1 } }],
})
const BOUNCE_DECK = regCard({
    cardId: "TEST-P2418-BD",
    name: "テストデッキ下戻し",
    type: "magic",
    colors: ["white"],
    cost: 0,
    effects: [{ id: "TP2418-BD-e1", kind: "magic", timing: "main", action: { type: "return", to: "deckBottom", count: 1 } }],
})

// テスト用：F52A-1 symbolFix.condition に ownCount を使うスピリット
const SYMBOL_FIX_TEST = regCard({
    cardId: "TEST-P2418-SF",
    name: "テストシンボル固定",
    type: "spirit",
    colors: ["blue"],
    symbol: ["blue"],
    effects: [
        {
            id: "TP2418-SF-e1",
            kind: "symbolFix",
            levels: [1, 2],
            target: "self",
            count: 2,
            color: "blue",
            condition: { count: "ownCount", atLeast: 2 },
        },
    ],
})

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false, hasSoulCore = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    if (hasSoulCore) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    refreshLevelAsOverrides(s)
    return inst
}

function setupBattle(s: GameState, attackerPid: PlayerId, attacker: CardInstance): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const err = act(s, attackerPid, { type: "attack", instanceId: attacker.instanceId })
    assert(err === null, `アタック宣言が成功すること（実際=${err}）`)
}

function finishBattleNoBlock(s: GameState, attackerPid: PlayerId): void {
    const defenderPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    if (s.battle) {
        if (act(s, defenderPid, { type: "pass" }) !== null) act(s, attackerPid, { type: "pass" })
        if (s.battle) {
            if (act(s, attackerPid, { type: "pass" }) !== null) act(s, defenderPid, { type: "pass" })
        }
        if (s.battle) act(s, defenderPid, { type: "takeLife" })
    }
}

function pickFirstOption(s: GameState, pid: PlayerId): void {
    const opt = s.pendingChoice?.options?.[0]
    assert(opt !== undefined, "選択肢が存在すること")
    act(s, pid, { type: "resolveChoice", option: opt! })
}

function pickFirstCard(s: GameState, pid: PlayerId): void {
    const idx = s.pendingChoice?.cardIndices?.[0]
    assert(idx !== undefined, "カード候補が存在すること")
    act(s, pid, { type: "resolveChoice", cardIndex: idx! })
}

function soulZoneOf(s: GameState, pid: PlayerId): string | undefined {
    return s.players[pid].soulCore?.zone
}

// ── 1. F52A-1：AuraCounter "ownCount"（サーバー・画面共有）＋ symbolFix.condition ──
console.log("=== 1. F52A-1：AuraCounter ownCount（サーバー/GameView 一致）＋ symbolFix.condition ===")
{
    const s = createGame()
    const sf = putSpirit(s, "p1", SYMBOL_FIX_TEST, 1)
    assert(countAuraCounter(s, "p1", "ownCount", sf) === 0, "F52A-1: 初期サーバー count=0")
    assert(countAuraCounter(viewFor(s, { kind: "player", pid: "p1" }), "p1", "ownCount", sf) === 0, "F52A-1: 初期GameView count=0")
    assert((sf.symbolsOverrideContinuous?.length ?? 0) === 0, "F52A-1: count 0 で symbolFix 未発")

    addCount(s, "p1", 1)
    refreshLevelAsOverrides(s)
    assert(countAuraCounter(s, "p1", "ownCount", sf) === 1, "F52A-1: サーバー count=1")
    assert(countAuraCounter(viewFor(s, { kind: "player", pid: "p1" }), "p1", "ownCount", sf) === 1, "F52A-1: GameView count=1")
    assert((sf.symbolsOverrideContinuous?.length ?? 0) === 0, "F52A-1: count 1 で symbolFix 未発")

    addCount(s, "p1", 1)
    refreshLevelAsOverrides(s)
    assert(countAuraCounter(s, "p1", "ownCount", sf) === 2, "F52A-1: サーバー count=2")
    assert(countAuraCounter(viewFor(s, { kind: "player", pid: "p1" }), "p1", "ownCount", sf) === 2, "F52A-1: GameView count=2")
    assert((sf.symbolsOverrideContinuous?.length ?? 0) === 2, "F52A-1: count 2 で symbolFix 発動（シンボル2固定）")
}

// ── 2. BS52-006 ウィザード・ドラゴン ──
console.log("=== 2. BS52-006 ウィザード・ドラゴン ===")
{
    const s = createGame()
    s.players.p1.hand.push("BS52-006")
    s.players.p1.reserve = 10
    putSpirit(s, "p2", BP6000, 1)
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 }) === null, "006召喚")
    assert(s.players.p2.field.spirits.length === 1, "006-e1a(動かない): カウント0でBP6000は破壊不可")
    assert(s.players.p1.hand.length === handBefore, "006-e1a(動く): 破壊対象不在でも1ドロー（-1召喚+1ドロー）")

    addCount(s, "p1", 2)
    putSpirit(s, "p2", BP9000, 1)
    const wiz = s.players.p1.field.spirits[0]!
    const h2 = s.players.p1.hand.length
    setupBattle(s, "p1", wiz)
    assert(s.players.p2.field.spirits.length === 1, "006-e1b(動く): カウント2でBP9000以下1体破壊")
    assert(s.players.p1.hand.length === h2 + 1, "006-e1b(動く): アタック時1ドロー")

    // フラッシュ（お互いのアタックステップ）：1コスト支払ってBP4000破壊、同ターン2回可、BP5000不可
    const s2 = createGame()
    const wiz2 = putSpirit(s2, "p1", "BS52-006", 1)
    const atk = putSpirit(s2, "p1", VANILLA, 1) // 006-e1bを発動させないため別スピリットでアタック
    const t4a = putSpirit(s2, "p2", BP4000, 1)
    const t4b = putSpirit(s2, "p2", BP4000, 1)
    const t5 = putSpirit(s2, "p2", BP5000, 1)
    s2.players.p1.reserve = 5
    const mainErr = act(s2, "p1", { type: "activateAbility", instanceId: wiz2.instanceId, effectId: "BS52-006-e2" })
    assert(mainErr !== null, "006-e2(動かない): メインステップでは使えない")
    setupBattle(s2, "p1", atk)
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: wiz2.instanceId, effectId: "BS52-006-e2" }) === null, "006-e2 1回目")
    act(s2, "p2", { type: "pass" })
    assert(act(s2, "p1", { type: "activateAbility", instanceId: wiz2.instanceId, effectId: "BS52-006-e2" }) === null, "006-e2 2回目")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === t4a.instanceId || x.instanceId === t4b.instanceId), "006-e2(動く): 同ターン2回使ってBP4000を2体破壊")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === t5.instanceId), "006-e2(動かない): BP5000は破壊不可")
}

// ── 3. BS52-007(A/B) ファイター・ドラゴン／ブレイバー・ドラゴン ──
console.log("=== 3. BS52-007(A/B) ファイター・ドラゴン／ブレイバー・ドラゴン ===")
{
    const sF = createGame()
    addCount(sF, "p1", 4) // カウント4で転醒不可
    const f2 = putSpirit(sF, "p1", "BS52-007", 1)
    putSpirit(sF, "p2", BP7000, 1)
    putSpirit(sF, "p2", BP8000, 1)
    sF.players.p1.trashCores = 1
    sF.players.p1.soulCore = { zone: "trash" }
    setupBattle(sF, "p1", f2)
    assert(f2.cardId === "BS52-007", "007(A)(動かない): カウント4では転醒できない")
    act(sF, "p2", { type: "pass" })
    const onlySoulErr = act(sF, "p1", { type: "activateAbility", instanceId: f2.instanceId, effectId: "BS52-007-e1" })
    assert(onlySoulErr !== null, "007-e1(動かない): トラッシュにソウルコアしかないときは使えない")
    sF.players.p1.trashCores = 2
    assert(act(sF, "p1", { type: "activateAbility", instanceId: f2.instanceId, effectId: "BS52-007-e1" }) === null, "007-e1実行")
    assert(f2.cores === 2 && sF.players.p1.trashCores === 1 && soulZoneOf(sF, "p1") === "trash", "007-e1(動く): 通常コア1個を自身に置きソウルコアは残る")
    assert(sF.players.p2.field.spirits.length === 1 && sF.players.p2.field.spirits[0]!.cardId === BP8000, "007-e1(動く): BP7000破壊・BP8000は残る")
    act(sF, "p2", { type: "pass" })
    sF.players.p1.trashCores = 3
    putSpirit(sF, "p2", BP7000, 1)
    const twiceErr = act(sF, "p1", { type: "activateAbility", instanceId: f2.instanceId, effectId: "BS52-007-e1" })
    assert(twiceErr !== null, "007-e1(動かない): 同一ターン2回目は使えない")

    // A面アタック時転醒→B面：カウント+1・BP10000破壊・相手効果でアタックステップ終了不可・バトル終了時Lv2で1ドロー（Q8177）
    const sB = createGame()
    sB.interactiveTargets = true
    addCount(sB, "p1", 3) // カウント3以下で転醒可
    const f3 = putSpirit(sB, "p1", "BS52-007", 3) // Lv2
    putSpirit(sB, "p2", BP10000, 1)
    sB.players.p2.hand.push(ZEKKOU)
    sB.players.p2.reserve = 6
    const hand0 = sB.players.p1.hand.length
    setupBattle(sB, "p1", f3)
    let guard = 0
    while (sB.pendingChoice && guard++ < 10) {
        const pc = sB.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            const rbOpt = pc.options.find((o) => o.includes("転醒")) ?? pc.options[0]!
            act(sB, pc.pid, { type: "resolveChoice", option: rbOpt })
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            act(sB, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else break
    }
    assert(f3.cardId === "BS52-007_B", "007(A)→(B)(動く): カウント3でアタック時転醒")
    assert(countOf(sB, "p1") === 4, "007(B)(動く): 転醒でカウント+1（3→4）")
    assert(sB.players.p2.field.spirits.length === 0, "007_B-e1(動く): 転醒時BP10000破壊")
    const handBeforeBattleEnd = sB.players.p1.hand.length
    // フラッシュで相手が絶甲氷盾を使う→アタックステップ終了不可が効いている
    const zIdx = sB.players.p2.hand.indexOf(ZEKKOU)
    assert(act(sB, "p2", { type: "castMagic", handIndex: zIdx, timing: "flash" }) === null, "絶甲氷盾使用")
    finishBattleNoBlock(sB, "p1")
    assert(sB.phase === "attack", "007_B-e1(動く): 相手効果（絶甲氷盾）でアタックステップを終了できない")
    assert(sB.players.p1.hand.length === handBeforeBattleEnd + 1, "007_B-e2(動く): A面アタック時転醒したバトルでもLv2でバトル終了時1ドロー（Q8177）")
}

// ── 4. BS52-009 道化竜MCパンサードラゴン ──
console.log("=== 4. BS52-009 道化竜MCパンサードラゴン ===")
{
    const s = createGame()
    const mc = putSpirit(s, "p1", "BS52-009", 2) // Lv2
    putSpirit(s, "p1", W_DF1.frontId, 1) // 転醒前（A面）のみ
    putSpirit(s, "p2", BP7000, 1)
    const lifeBefore = s.players.p2.life
    setupBattle(s, "p1", mc)
    assert(s.players.p2.field.spirits.length === 0, "009-e1(動く): BP7000以下破壊")
    assert(s.players.p2.life === lifeBefore, "009-e1(動かない): 転醒前スピリットのみではライフを減らさない")
    assert(!mc.isRested, "009-e2(動く): Lv2アタック時に自身（系統：道化）を回復")

    putSpirit(s, "p1", W_DF1.backId, 1) // 転醒後（B面）
    finishBattleNoBlock(s, "p1")
    const life2 = s.players.p2.life
    assert(act(s, "p1", { type: "attack", instanceId: mc.instanceId }) === null, "009 2回目アタック")
    assert(s.players.p2.life === life2 - 1, "009-e1(動く): 転醒後スピリットがいれば破壊対象不在でもライフ1個リザーブ")
    assert(mc.isRested, "009-e2(動かない): 同ターン2回目のアタックでは回復しない")
}

// ── 5. BS52-010 エンシェントドラゴン・フェブラーニ ──
console.log("=== 5. BS52-010 エンシェントドラゴン・フェブラーニ ===")
{
    const s = createGame()
    s.interactiveTargets = true
    placeBurst(s, "p1", "BS52-010")
    putSpirit(s, "p1", VANILLA, 1) // 赤シンボルあり
    s.players.p1.reserve = 5
    addCount(s, "p1", 1)
    assert(s.players.p1.burst === "BS52-010" && !s.pendingChoice, "010-e1(動かない): カウント0→1では発動できない")
    const h0 = s.players.p1.hand.length
    addCount(s, "p1", 1)
    assert(s.pendingChoice?.burstActivate?.cardId === "BS52-010", "010-e1(動く): カウント1→2でバースト発動確認")
    pickFirstOption(s, "p1")
    if (s.pendingChoice?.kind === "option") pickFirstOption(s, "p1")
    assert(s.players.p1.hand.length === h0 + 2, "010-e1(動く): 赤シンボルありで2ドロー")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS52-010"), "010-e1(動く): 効果発揮後に無償召喚")

    const sNoRed = createGame()
    sNoRed.interactiveTargets = true
    placeBurst(sNoRed, "p1", "BS52-010")
    sNoRed.players.p1.reserve = 5
    addCount(sNoRed, "p1", 2)
    const hNoRed = sNoRed.players.p1.hand.length
    assert(sNoRed.pendingChoice?.burstActivate?.cardId === "BS52-010", "010-e1: 赤シンボルなしでも発動宣言は可能")
    pickFirstOption(sNoRed, "p1")
    assert(sNoRed.players.p1.hand.length === hNoRed, "010-e1(動かない): 赤シンボルなしでドローしない")
    assert(!sNoRed.players.p1.field.spirits.some((x) => x.cardId === "BS52-010"), "010-e1(動かない): 赤シンボルなしで召喚もしない（Q17104）")

    const sNx = createGame()
    const fev1 = putSpirit(sNx, "p1", "BS52-010", 1) // Lv1
    sNx.players.p2.field.nexuses.push(createInstance(NORMAL_NEXUS, sNx.turn, 0))
    setupBattle(sNx, "p1", fev1)
    assert(sNx.players.p2.field.nexuses.length === 1, "010-e2(動かない): Lv1ではネクサス破壊しない")
    finishBattleNoBlock(sNx, "p1")
    const fev2 = putSpirit(sNx, "p1", "BS52-010", 3) // Lv2
    assert(act(sNx, "p1", { type: "attack", instanceId: fev2.instanceId }) === null, "010 Lv2アタック")
    assert(sNx.players.p2.field.nexuses.length === 0, "010-e2(動く): Lv2アタック時相手ネクサス1つ破壊")
}

// ── 6. BS52-014 吸血男爵レザールード ──
console.log("=== 6. BS52-014 吸血男爵レザールード ===")
{
    const s = createGame()
    putSpirit(s, "p1", "BS52-014", 2) // Lv2
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 2)
    const oppResBefore = s.players.p2.reserve
    addCount(s, "p1", 1)
    assert(s.players.p2.reserve === oppResBefore + 1, "014-e1(動く): カウント増加時（1以上）に相手スピリットのコア1個リザーブ")

    const sAtk = createGame()
    putSpirit(sAtk, "p1", "BS52-014", 2) // Lv2
    const c1 = putSpirit(sAtk, "p2", VANILLA, 1)
    const c2 = putSpirit(sAtk, "p2", VANILLA, 2)
    sAtk.turnPlayer = "p2"
    sAtk.phase = "attack"
    assert(act(sAtk, "p2", { type: "attack", instanceId: c1.instanceId }) !== null, "014-e2(動く): Lv2で相手コア1個スピリットはアタック不可")
    assert(act(sAtk, "p2", { type: "attack", instanceId: c2.instanceId }) === null, "014-e2(動かない): コア2個の相手スピリットはアタック可")

    const sLv1 = createGame()
    putSpirit(sLv1, "p1", "BS52-014", 1) // Lv1
    const c1b = putSpirit(sLv1, "p2", VANILLA, 1)
    sLv1.turnPlayer = "p2"
    sLv1.phase = "attack"
    assert(act(sLv1, "p2", { type: "attack", instanceId: c1b.instanceId }) === null, "014-e2(動かない): Lv1ではコア1個もアタック可")
}

// ── 7. BS52-015(A/B) 影騎士デュラザール／暗黒騎士デュラザール ＋ F52A-2 ──
console.log("=== 7. BS52-015(A/B) ＋ F52A-2（リフレッシュでソウルコアのみ戻せない） ===")
{
    const s = createGame()
    s.players.p1.hand.push("BS52-015")
    s.players.p1.reserve = 10
    putSpirit(s, "p2", VANILLA, 1, false, false) // 消滅用（先に置くので召喚時対象になる）
    const oppSoulHolder = putSpirit(s, "p2", VANILLA, 1, false, true) // ソウルコア1個のみ
    assert(act(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 3 }) === null, "015召喚")
    const dura = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-015_B")
    assert(dura !== undefined, "015(A)→(B)(動く): 召喚時コア除去で相手消滅→転醒してB面へ")
    assert(countOf(s, "p1") === 1, "015(B)(動く): 転醒でカウント+1")
    assert(soulZoneOf(s, "p2") === "trash", "015_B-e1(動く): 転醒時に相手フィールドの[ソウルコア]をトラッシュへ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSoulHolder.instanceId), "015_B-e1(動く): ソウルコア1個のみの相手スピリットは消滅")

    // F52A-2：相手リフレッシュステップで通常コアは戻るが[ソウルコア]だけトラッシュに残る
    s.players.p2.trashCores = 3 // 通常2 + ソウル1
    s.players.p2.soulCore = { zone: "trash" }
    s.players.p2.reserve = 0
    s.turnPlayer = "p2"
    s.phase = "core"
    assert(refreshTrashCoreReturnBlocked(s, "p2") === null, "F52A-2: コアステップでは未発")
    runTurnStart(s)
    assert(s.players.p2.trashCores === 1 && soulZoneOf(s, "p2") === "trash", `015_B-e2 / F52A-2(動く): リフレッシュステップで[ソウルコア]だけトラッシュに残る（残=${s.players.p2.trashCores}）`)
    assert(s.players.p2.reserve >= 2, `015_B-e2 / F52A-2(動く): 通常コア2個はリザーブに戻る（reserve=${s.players.p2.reserve}）`)

    // Q8188：リフレッシュステップ以外（または効果）では相手がトラッシュの[ソウルコア]をリザーブに戻せる
    resolveAction(s, "p2", null, { type: "placeCores", from: "trash", to: "reserve", count: "all" })
    assert(soulZoneOf(s, "p2") === "reserve", "015_B-e2(動かない): 効果ではトラッシュのソウルコアをリザーブに戻せる（Q8188）")

    // 既存 BSC24-X05（scope: "all"）の回帰確認：全コア戻せない
    const sAll = createGame()
    putSpirit(sAll, "p1", "BSC24-X05", 1)
    sAll.players.p2.soulCore = { zone: "reserve" }
    sAll.players.p2.trashCores = 3
    sAll.turnPlayer = "p2"
    runTurnStart(sAll)
    assert(sAll.players.p2.trashCores === 3, "F52A-2(回帰): scope:\"all\" はトラッシュの全コアが戻らない")

    // B面 Lv2-3 破壊時：手札1枚破棄して疲労状態で残る／手札0は不可
    const sRev = createGame()
    const d2 = putSpirit(sRev, "p1", "BS52-015_B", 3, false) // Lv2
    sRev.players.p1.hand = [VANILLA]
    destroySpirit(sRev, "p1", d2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(sRev.players.p1.field.spirits.some((x) => x.instanceId === d2.instanceId && x.isRested), "015_B-e3(動く): Lv2相手破壊時に手札1枚破棄して疲労状態で残る")
    assert(sRev.players.p1.hand.length === 0, "015_B-e3(動く): 手札1枚が破棄された")
    destroySpirit(sRev, "p1", d2.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!sRev.players.p1.field.spirits.some((x) => x.instanceId === d2.instanceId), "015_B-e3(動かない): 手札0では残れない")
}

// ── 8. BS52-016 竜騎士ヴァレンバラン ──
console.log("=== 8. BS52-016 竜騎士ヴァレンバラン ===")
{
    const s = createGame()
    addCount(s, "p1", 2)
    s.players.p1.hand.push("BS52-016")
    s.players.p1.reserve = 10
    const opp2c = putSpirit(s, "p2", VANILLA, 2)
    const opp3c = putSpirit(s, "p2", VANILLA, 3)
    assert(act(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 3 }) === null, "016召喚")
    const val = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-016")!
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp3c.instanceId), "016-e1(動く): 召喚時コア3個以上破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp2c.instanceId), "016-e1(動かない): コア2個以下は破壊不可")
    assert(instColors(val).length === 0, "016-e1(動く): カウント1以上で無色扱い")
    assert(effectiveCost(s, "p1", getCard("BS52-016")) === 4, "016-e1(動く): 無色化してもシンボル色（紫）は軽減に使える（Q8189）")

    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.reserve = 2
    const arm = putSpirit(s, "p2", ARMOR_PURPLE, 4) // 最多コア4・重装甲：紫
    setupBattle(s, "p1", val)
    assert(soulZoneOf(s, "p2") === "trash", "016-e2(動く): アタック時相手リザーブの[ソウルコア]をトラッシュへ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === arm.instanceId), "016-e2(動く): 無色化中なら重装甲：紫の最多コアも破壊")

    // 無色でないとき：最多コアが重装甲：紫なら次点の最多コアを破壊（Q8190）
    const s2 = createGame()
    addCount(s2, "p1", 2)
    const val2 = putSpirit(s2, "p1", "BS52-016", 3) // 紫のまま
    const arm2 = putSpirit(s2, "p2", ARMOR_PURPLE, 5)
    const nextHigh = putSpirit(s2, "p2", VANILLA, 3)
    const low = putSpirit(s2, "p2", VANILLA, 1)
    setupBattle(s2, "p1", val2)
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === arm2.instanceId), "016-e2(動く): 紫のままなら重装甲：紫は残る（Q8190）")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === nextHigh.instanceId), "016-e2(動く): 効果を受ける中で最多コアの次点を破壊（Q8190）")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "016-e2(動かない): コアが少ない方は残る")
}

// ── 9. BS52-019 吸血伯爵エル・サルバトール ──
console.log("=== 9. BS52-019 吸血伯爵エル・サルバトール ===")
{
    const s1 = createGame()
    s1.interactiveTargets = true
    placeBurst(s1, "p1", "BS52-019")
    s1.players.p1.reserve = 5
    const oppA = putSpirit(s1, "p2", VANILLA, 5)
    addCount(s1, "p1", 1)
    assert(s1.pendingChoice?.burstActivate?.cardId === "BS52-019", "019-e1: カウント0→1でバースト発動確認")
    pickFirstOption(s1, "p1")
    while (s1.pendingChoice) {
        if (s1.pendingChoice.kind === "option") pickFirstOption(s1, "p1")
        else if (s1.pendingChoice.kind === "target") act(s1, "p1", { type: "resolveChoice", instanceId: s1.pendingChoice.candidates[0]! })
        else break
    }
    assert(oppA.cores === 3 && s1.players.p2.trashCores === 2, "019-e1(動く): カウント1で2個トラッシュ")
    assert(s1.players.p1.field.spirits.some((x) => x.cardId === "BS52-019"), "019-e1(動く): 無償召喚")

    const s2 = createGame()
    s2.interactiveTargets = true
    addCount(s2, "p1", 1)
    placeBurst(s2, "p1", "BS52-019")
    s2.players.p1.reserve = 5
    const oppB = putSpirit(s2, "p2", VANILLA, 5)
    addCount(s2, "p1", 1)
    assert(s2.pendingChoice?.burstActivate?.cardId === "BS52-019", "019-e1: カウント1→2でバースト発動確認")
    pickFirstOption(s2, "p1")
    while (s2.pendingChoice) {
        if (s2.pendingChoice.kind === "option") pickFirstOption(s2, "p1")
        else if (s2.pendingChoice.kind === "target") act(s2, "p1", { type: "resolveChoice", instanceId: s2.pendingChoice.candidates[0]! })
        else break
    }
    assert(oppB.cores === 1 && s2.players.p2.trashCores === 4, "019-e1(動く): カウント2以上で計4個トラッシュ")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === "BS52-019"), "019-e1(動く): 無償召喚")
}

// ── 10. BS52-022 アイビーテイル ──
console.log("=== 10. BS52-022 アイビーテイル ===")
{
    const s0 = createGame()
    s0.players.p1.hand.push("BS52-022")
    s0.players.p1.reserve = 5
    assert(act(s0, "p1", { type: "summon", handIndex: s0.players.p1.hand.length - 1, cores: 1 }) === null, "022召喚(count0)")
    const ivy0 = s0.players.p1.field.spirits[0]!
    assert(ivy0.cores === 2, "022-e1(動く): カウント0召喚で自身に+1個（1→2）")

    const s1 = createGame()
    addCount(s1, "p1", 1)
    s1.players.p1.hand.push("BS52-022")
    s1.players.p1.reserve = 5
    assert(act(s1, "p1", { type: "summon", handIndex: s1.players.p1.hand.length - 1, cores: 1 }) === null, "022召喚(count1)")
    const ivy1 = s1.players.p1.field.spirits[0]!
    assert(ivy1.cores === 3, "022-e1(動く): カウント1召喚で自身に+2個（1→3・Lv2）")

    s1.turnPlayer = "p2"
    s1.phase = "main"
    s1.players.p2.hand.push(BOUNCE_HAND, BOUNCE_DECK)
    assert(act(s1, "p2", { type: "castMagic", handIndex: s1.players.p2.hand.length - 2, timing: "main" }) === null, "手札戻し使用")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === ivy1.instanceId && !x.isRested), "022-e2(動く): Lv2相手手札戻しで同じ状態のまま残る")
    assert(act(s1, "p2", { type: "castMagic", handIndex: s1.players.p2.hand.length - 1, timing: "main" }) === null, "デッキ下戻し使用")
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === ivy1.instanceId && !x.isRested), "022-e2(動く): Lv2相手デッキ下戻しで同じ状態のまま残る")
    destroySpirit(s1, "p1", ivy1.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === ivy1.instanceId), "022-e2(動かない): 破壊では残れない")
}

// ── 11. BS52-024 ブーストリッチ ──
console.log("=== 11. BS52-024 ブーストリッチ ===")
{
    const s = createGame()
    addCount(s, "p1", 1)
    const br = putSpirit(s, "p1", "BS52-024", 3) // Lv2
    const oppRested = putSpirit(s, "p2", VANILLA, 1, true)
    const oppReady = putSpirit(s, "p2", VANILLA, 1, false)
    placeBurst(s, "p2", LIFE_DRAW_BURST)
    const oppHand0 = s.players.p2.hand.length
    setupBattle(s, "p1", br)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId), "024-e1(動く): カウント1以上で疲労相手スピリット1体を手札へ")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppReady.instanceId), "024-e1(動かない): 回復相手スピリットは戻せない")
    assert(!br.isRested, "024-e2(動く): Lv2で自分ターン最初のアタックなら回復")
    const oppHandAfterBounce = s.players.p2.hand.length
    finishBattleNoBlock(s, "p1")
    assert(s.players.p2.hand.length === oppHandAfterBounce, "024-e1(動く): バトル中相手バースト効果を発揮できない（Q8199）")
    assert(oppHandAfterBounce === oppHand0 + 1, "024-e1: 戻されたスピリット1枚のみ手札増加")
    assert(act(s, "p1", { type: "attack", instanceId: br.instanceId }) === null, "024 2回目アタック")
    assert(br.isRested, "024-e2(動かない): 2回目のアタックでは回復しない")
}

// ── 12. BS52-026 殻闘士ノコギリアームド ＋ F52A-1 ──
console.log("=== 12. BS52-026 殻闘士ノコギリアームド ＋ F52A-1 ===")
{
    const s0 = createGame()
    const nk0 = putSpirit(s0, "p1", "BS52-026", 2) // 攻撃時+1で3（Lv2）になる
    placeBurst(s0, "p2", LIFE_DRAW_BURST)
    s0.players.p2.hand.push(KILL_FLASH)
    setupBattle(s0, "p1", nk0)
    assert(nk0.cores === 3 && !nk0.isRested, "026-e1(動く): 1回目アタックでコア+1（2→3・Lv2）かつ回復")
    assert(act(s0, "p2", { type: "castMagic", handIndex: s0.players.p2.hand.length - 1, timing: "flash" }) === null, "破壊フラッシュ使用")
    assert(!s0.players.p1.field.spirits.some((x) => x.instanceId === nk0.instanceId), "026-e3(動かない): カウント0では耐性なし・破壊される")

    const s3 = createGame()
    addCount(s3, "p1", 3)
    const nk3 = putSpirit(s3, "p1", "BS52-026", 2) // アタック時+1でLv2
    placeBurst(s3, "p2", LIFE_DRAW_BURST)
    s3.players.p2.hand.push(KILL_FLASH)
    setupBattle(s3, "p1", nk3)
    assert(nk3.cores === 3 && !nk3.isRested, "026-e1(動く): 1回目アタックでコア+1＆回復")
    const oppHBefore = s3.players.p2.hand.length
    assert(act(s3, "p2", { type: "castMagic", handIndex: s3.players.p2.hand.length - 1, timing: "flash" }) !== null, "026-e3 / F52A-1(動く): Lv2・カウント3以上でアタック中は対象不在で破壊マジック使用不可")
    assert(s3.players.p1.field.spirits.some((x) => x.instanceId === nk3.instanceId), "026-e3 / F52A-1(動く): 破壊されず場に残る")
    finishBattleNoBlock(s3, "p1")
    assert(s3.players.p2.hand.length === oppHBefore, "026-e2 / F52A-1(動く): カウント1以上でアタック中、相手バーストは効果発揮せず（ドローなし）")
    assert(act(s3, "p1", { type: "attack", instanceId: nk3.instanceId }) === null, "026 2回目アタック")
    assert(nk3.cores === 4 && nk3.isRested, "026-e1(動かない): 2回目アタックはコア+1のみ、回復はしない")
}

// ── 13. BS52-029 パイオニア シルバーオール ＋ F52A-4 ──
console.log("=== 13. BS52-029 パイオニア シルバーオール ＋ F52A-4 ===")
{
    const s1 = createGame()
    s1.players.p1.deck = [VINA, WHITE_KIGEN, W_DF1.frontId, VANILLA]
    s1.players.p1.hand.push("BS52-029")
    s1.players.p1.reserve = 5
    assert(act(s1, "p1", { type: "summon", handIndex: s1.players.p1.hand.length - 1, cores: 1 }) === null, "029 Lv1召喚")
    assert(s1.players.p1.hand.includes(VINA) && s1.players.p1.hand.includes(WHITE_KIGEN), "029-e1(動く): ヴィーナと白・起幻を回収")
    assert(!s1.players.p1.hand.includes(W_DF1.frontId) && s1.players.p1.trashCards.includes(W_DF1.frontId), "029-e2(動かない): Lv1では白の転醒カードは追加回収されない")

    const sC1 = createGame()
    sC1.interactiveTargets = true
    addCount(sC1, "p1", 1)
    sC1.players.p1.deck = [W_DF1.frontId, W_DF2.frontId, W_DF3.frontId, VANILLA]
    sC1.players.p1.hand.push("BS52-029")
    sC1.players.p1.reserve = 5
    assert(act(sC1, "p1", { type: "summon", handIndex: sC1.players.p1.hand.length - 1, cores: 2 }) === null, "029 Lv2召喚(count1)")
    assert(sC1.pendingChoice?.kind === "option", "029-e1: オープン任意確認が出る")
    pickFirstOption(sC1, "p1")
    assert(sC1.pendingChoice?.kind === "card", "029-e2 / F52A-4(動く): 白の転醒カード追加回収の選択待ちが出る")
    assert(sC1.pendingChoice?.sourceCardId === "BS52-029" && sC1.pendingChoice?.effectDefId === "BS52-029-e2", "F52A-4: 選択待ちに sourceCardId と effectDefId が渡る")
    pickFirstCard(sC1, "p1")
    assert(!sC1.pendingChoice, "029-e2(動く): カウント1では1枚だけ回収して終了")
    const added1 = [W_DF1.frontId, W_DF2.frontId, W_DF3.frontId].filter((id) => sC1.players.p1.hand.includes(id)).length
    assert(added1 === 1, `029-e2 / F52A-4(動く): カウント1で白の転醒カード1枚回収（実際=${added1}）`)

    const sC2 = createGame()
    sC2.interactiveTargets = true
    addCount(sC2, "p1", 2)
    sC2.players.p1.deck = [W_DF1.frontId, W_DF2.frontId, W_DF3.frontId, VANILLA]
    sC2.players.p1.hand.push("BS52-029")
    sC2.players.p1.reserve = 5
    assert(act(sC2, "p1", { type: "summon", handIndex: sC2.players.p1.hand.length - 1, cores: 2 }) === null, "029 Lv2召喚(count2)")
    pickFirstOption(sC2, "p1")
    assert(sC2.pendingChoice?.sourceCardId === "BS52-029" && sC2.pendingChoice?.effectDefId === "BS52-029-e2", "F52A-4(1枚目): sourceCardId / effectDefId")
    pickFirstCard(sC2, "p1")
    assert(sC2.pendingChoice?.kind === "card", "029-e2 / F52A-4(動く): カウント2以上で2枚目の選択待ちが出る")
    assert(sC2.pendingChoice?.sourceCardId === "BS52-029" && sC2.pendingChoice?.effectDefId === "BS52-029-e2", "F52A-4(2枚目): sourceCardId / effectDefId")
    pickFirstCard(sC2, "p1")
    assert(!sC2.pendingChoice, "029-e2(動く): 2枚回収後に残り破棄で完了")
    const added2 = [W_DF1.frontId, W_DF2.frontId, W_DF3.frontId].filter((id) => sC2.players.p1.hand.includes(id)).length
    assert(added2 === 2, `029-e2 / F52A-4(動く): カウント2以上で白の転醒カード2枚回収（実際=${added2}）`)

    const sRed = createGame()
    addCount(sRed, "p1", 2)
    sRed.players.p1.deck = [R_DF.frontId, VANILLA, VANILLA, VANILLA]
    sRed.players.p1.hand.push("BS52-029")
    sRed.players.p1.reserve = 5
    assert(act(sRed, "p1", { type: "summon", handIndex: sRed.players.p1.hand.length - 1, cores: 2 }) === null, "029 Lv2召喚(赤転醒)")
    assert(!sRed.players.p1.hand.includes(R_DF.frontId), "029-e2(動かない): 赤の転醒カードは追加回収されない")
}

console.log("✅ part2418 完了（BS52A 1組目：F52A-1・F52A-2・F52A-4 ＋ BS52-t1 12枚14面）")
