// smoke パート2046（BS47 u06・u07：23枚の全効果エントリ実動作テスト）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    enableSoulCore,
    endTurn,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { instBaseCost } from "../../shared/rules/level"
import { countSymbols } from "../../shared/rules/symbols"
import { hasGlobalConstraint } from "../../shared/rules/constraints"
import type { CardData } from "../../server/src/type"

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（赤）
const GW_OSIRIS = "BS44-X08" // 創界神オシリス（紫）
const GW_HERMES = "BS45-X07" // 創界神ヘルメス（緑）
const GW_SETH = "BS45-X09" // 創界神セト（青・エジット）
const ULT_ISHTAR = "BS45-X05" // 星天使女神イシスター（黄・コスト8・天霊アルティメット）
const BURST_CARD = "SD39-006" // 戦乙女機シュベルトラウテ（バースト持ち）

// テスト補助用ダミーカード（BS47本弾の未実装創界神・BP/コスト/系統調整用）
const D_HORUS = "ZTEST2046-HORUS"
const D_THOTH = "ZTEST2046-THOTH"
const D_DAN = "ZTEST2046-DAN"
const D_POSEIDON = "ZTEST2046-POSEIDON"
const D_BLUE_KAITO_SP = "ZTEST2046-BLUE-SP"
const D_BLUE_KAITO_BR = "ZTEST2046-BLUE-BR"
const D_NEXUS = "ZTEST2046-NEXUS"
const D_MAGIC = "ZTEST2046-MAGIC"
const D_FOE_BP3000 = "ZTEST2046-FOE3000"
const D_FOE_BP5000 = "ZTEST2046-FOE5000"
const D_FOE_BP6000 = "ZTEST2046-FOE6000"
const D_FOE_BP10000 = "ZTEST2046-FOE10000"
const D_FOE_BP16000 = "ZTEST2046-FOE16000"
const D_FOE_COST5 = "ZTEST2046-FOEC5"
const D_COST4_SP = "ZTEST2046-COST4"
const D_KIJU_SP = "ZTEST2046-KIJU"
const D_KOJU_BURST = "ZTEST2046-KOJU-BURST"
const D_YODA_COST5 = "ZTEST2046-YODA5"
const D_FOE_ULT = "ZTEST2046-FOE-ULT"

function regSpirit(
    cardId: string,
    name: string,
    color: "red" | "purple" | "green" | "white" | "yellow" | "blue",
    cost: number,
    bp: number,
    family: string[] = [],
    effects: CardData["effects"] = [],
): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "spirit",
        colors: [color],
        cost,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol: [color],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    })
}

function regGw(cardId: string, name: string, color: "red" | "purple" | "green" | "white" | "yellow" | "blue", family: string[]): void {
    CARD_DB.set(cardId, {
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        colors: [color],
        cost: 2,
        reduction: [],
        family: ["創界神", ...family],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["god"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        oracle: { targets: [], limit: null },
        coreLimit: null,
        effects: [],
    })
}

regGw(D_HORUS, "創界神ホルス", "green", ["エジット"])
regGw(D_THOTH, "創界神トト", "white", ["エジット"])
regGw(D_DAN, "創界神ダン", "red", ["光導"])
regGw(D_POSEIDON, "創界神ポセイドン", "blue", ["オリン"])
regSpirit(D_BLUE_KAITO_SP, "テスト青海渡スピリット", "blue", 3, 3000, ["界渡"])
CARD_DB.set(D_BLUE_KAITO_BR, {
    cardId: D_BLUE_KAITO_BR,
    name: "テスト青海渡ブレイヴ",
    type: "brave",
    colors: ["blue"],
    cost: 4,
    reduction: [],
    family: ["界渡"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    braveCondition: { minCost: 1 },
    braveKind: "normal",
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
CARD_DB.set(D_NEXUS, {
    cardId: D_NEXUS,
    name: "テストネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
CARD_DB.set(D_MAGIC, {
    cardId: D_MAGIC,
    name: "テストフラッシュマジック",
    type: "magic",
    colors: ["red"],
    cost: 1,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [{ id: `${D_MAGIC}-e1`, kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }],
})
regSpirit(D_FOE_BP3000, "相手BP3000", "red", 2, 3000)
regSpirit(D_FOE_BP5000, "相手BP5000", "red", 3, 5000)
regSpirit(D_FOE_BP6000, "相手BP6000", "red", 4, 6000)
regSpirit(D_FOE_BP10000, "相手BP10000", "red", 6, 10000)
regSpirit(D_FOE_BP16000, "相手BP16000", "red", 7, 16000)
regSpirit(D_FOE_COST5, "相手コスト5", "red", 5, 5000)
regSpirit(D_COST4_SP, "テストコスト4スピリット", "green", 4, 4000)
regSpirit(D_KIJU_SP, "テスト機獣スピリット", "white", 3, 3000, ["機獣"])
regSpirit(D_KOJU_BURST, "テスト皇獣バースト", "red", 4, 4000, ["皇獣"], [
    { id: `${D_KOJU_BURST}-e1`, kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 2 } },
])
regSpirit(D_YODA_COST5, "テスト妖蛇コスト5", "purple", 5, 4000, ["妖蛇"])
CARD_DB.set(D_FOE_ULT, {
    cardId: D_FOE_ULT,
    name: "相手アルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 15000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "R",
    limited: false,
    effect: "",
    effects: [],
})

function mustAct(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = act(s, pid, action)
    assert(err === null, `${label} 失敗: ${err ?? ""}`)
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_RED)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function summonFromHand(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const handIndex = s.players[pid].hand.length
    s.players[pid].hand.push(cardId)
    const before = new Set([
        ...s.players[pid].field.spirits.map((x) => x.instanceId),
        ...s.players[pid].field.ultimates.map((x) => x.instanceId),
    ])
    mustAct(s, pid, { type: "summon", handIndex, cores }, `${cardId} 召喚`)
    const found = [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].find(
        (x) => !before.has(x.instanceId) && x.cardId === cardId,
    )
    assert(found !== undefined, `${cardId} が場に出ていない`)
    if (found === undefined) throw new Error(`${cardId} が場に出ていない`)
    return found
}

// ============================================================================
// シーン1: BS47-001 ブレイドラX (e1: onAttack, e2: onBlock)
// ============================================================================
console.log("=== シーン1: BS47-001 ===")
{
    const s = game("bs47-001-atk")
    const gw = putNexus(s, "p1", GW_APOLLO, 0)
    const sp = putSpirit(s, "p1", "BS47-001", 3) // Lv3
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-001アタック")
    assert(gw.cores === 1, "e1: アタック時赤1色創界神に+1コア")

    const s2 = game("bs47-001-blk")
    const gw2 = putNexus(s2, "p2", GW_APOLLO, 0)
    const atk = putSpirit(s2, "p1", D_FOE_BP6000, 1)
    const blk = putSpirit(s2, "p2", "BS47-001", 3) // Lv3
    toAttackPhase(s2)
    mustAct(s2, "p1", { type: "attack", instanceId: atk.instanceId }, "相手アタック")
    mustAct(s2, "p2", { type: "pass" }, "p2フラッシュパス")
    mustAct(s2, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s2, "p2", { type: "block", instanceId: blk.instanceId }, "BS47-001ブロック")
    assert(gw2.cores === 1, "e2: ブロック時赤1色創界神に+1コア")
}

// ============================================================================
// シーン2: BS47-003 月桂竜ダプネドラゴン (e1: shoKaihou, e2: onDestroy)
// ============================================================================
console.log("=== シーン2: BS47-003 ===")
{
    const s = game("bs47-003")
    const gw = putNexus(s, "p1", GW_APOLLO, 3)
    const sp = putSpirit(s, "p1", "BS47-003", 2) // Lv2
    const foe1 = putSpirit(s, "p2", D_FOE_BP5000, 1)
    const foe2 = putSpirit(s, "p2", D_FOE_BP6000, 1)
    const trashBefore = s.players.p1.trashCores
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-003アタック")
    assert(s.players.p1.trashCores === trashBefore + 1, `e1: 小界放でアポローン1コアをトラッシュへ (gw=${gw.cores}, trash=${s.players.p1.trashCores}/${trashBefore})`)
    assert(s.players.p2.field.spirits.length === 1, `e1: アポローン【神技】発揮で相手破壊 (rem=${s.players.p2.field.spirits.length})`)
    // e2: 相手による破壊時、BP6000以下破壊＋1ドロー
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(s.players.p2.field.spirits.length === 0, `e2: 破壊時BP6000以下破壊 (rem=${s.players.p2.field.spirits.length})`)
    assert(s.players.p1.hand.length === handBefore + 1, `e2: 破壊時1ドロー (hand=${s.players.p1.hand.length}/${handBefore})`)
    assert(foe1.cardId === D_FOE_BP5000 && foe2.cardId === D_FOE_BP6000, "参照確認")
}

// ============================================================================
// シーン3: BS47-006 サンダー・Z・ホース (e1: onAttack burst, e2: onAttack BP+10000 & directAttack)
// ============================================================================
console.log("=== シーン3: BS47-006 ===")
{
    const s = game("bs47-006")
    const gw = putNexus(s, "p1", GW_APOLLO, 2)
    const sp = putSpirit(s, "p1", "BS47-006", 3) // Lv2 (BP6000)
    const foe = putSpirit(s, "p2", D_FOE_BP3000, 1)
    s.players.p1.burst = D_KOJU_BURST
    s.players.p1.burstSet = true
    const handBefore = s.players.p1.hand.length
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-006アタック")
    assert(gw.cores === 1, "e1: 赤1色創界神コア1ボイド送り")
    assert(!s.players.p1.burstSet && s.players.p1.hand.length === handBefore + 2, "e1: 皇獣バースト即時発動(2ドロー)")
    assert(effectiveBp(s, "p1", sp) === 16000, `e2: バトル中BP+10000 (bp=${effectiveBp(s, "p1", sp)})`)
    assert(s.battle?.directed === true && s.battle?.blockerInstanceId === foe.instanceId, `e2: 指定アタック実行 (directed=${String(s.battle?.directed)}, blocker=${String(s.battle?.blockerInstanceId)})`)
}

// ============================================================================
// シーン4: BS47-007 嘴槍竜スピアヘッドフォドン (e1: selfRested immune, e2: onAttack chooseActionMode)
// ============================================================================
console.log("=== シーン4: BS47-007 ===")
{
    const s = game("bs47-007")
    const gw = putNexus(s, "p1", GW_APOLLO, 2)
    const sp = putSpirit(s, "p1", "BS47-007", 3) // Lv2
    const f1 = putSpirit(s, "p2", D_FOE_BP3000, 1)
    const f2 = putSpirit(s, "p2", D_FOE_BP5000, 1)
    // e1: 疲労状態は相手スピリット/ネクサスの効果を受けない
    sp.isRested = true
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "e1: 疲労中は相手スピリット効果を受けない")
    // e2: Lv2アタック時、対話モードで赤1色創界神コア1ボイド送り→2体破壊
    sp.isRested = false
    toAttackPhase(s)
    s.interactiveTargets = true
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-007アタック")
    assert(s.pendingChoice?.kind === "option", "e2: モード選択提示")
    const opt2 = s.pendingChoice?.options?.[1]
    assert(opt2 !== undefined, "e2: モード2あり")
    if (opt2 !== undefined) mustAct(s, "p1", { type: "resolveChoice", option: opt2 }, "e2: コア支払いモード選択")
    for (let step = 0; step < 10 && s.pendingChoice !== null; step++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o === "1" || o.includes("1")) ?? pc.options[0]
            if (pick !== undefined) mustAct(s, "p1", { type: "resolveChoice", option: pick }, "e2: オプション選択")
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            const first = pc.candidates[0]
            if (first !== undefined) mustAct(s, "p1", { type: "resolveChoice", instanceId: first }, "e2: 対象選択")
        } else {
            break
        }
    }
    assert(gw.cores === 1, `e2: 赤創界神コア1ボイド送り (cores=${gw.cores})`)
    assert(
        !s.players.p2.field.spirits.some((x) => x.instanceId === f1.instanceId || x.instanceId === f2.instanceId),
        "e2: BP5000以下2体破壊",
    )
}

// ============================================================================
// シーン5: BS47-009 美竜士ヒュアキントス (e1: freeSummonFromHand, e2: onSummon, e3: flash activated)
// ============================================================================
console.log("=== シーン5: BS47-009 ===")
{
    const s = game("bs47-009")
    const gw = putNexus(s, "p1", GW_APOLLO, 3)
    const foeUlt = putSpirit(s, "p2", D_FOE_ULT, 1) // BP15000
    const foe10k = putSpirit(s, "p2", D_FOE_BP10000, 1)
    s.players.p1.hand.push("BS47-009") // 手札に控える
    // 星竜(BS47-003)を召喚→e1でBS47-009がコスト4として召喚→e2で相手アルティメット破壊
    summonFromHand(s, "p1", "BS47-003", 1)
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === "BS47-009")
    assert(sp !== undefined, "e1: 星竜召喚時に手札からコスト4として召喚")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === foeUlt.instanceId), "e2: 召喚時BP20000以下相手アルティメット破壊")
    if (sp === undefined) throw new Error("BS47-009 が場に出ていない")
    // e3: Lv2自分のアタックステップ・フラッシュ起動
    sp.cores = 2
    refreshLevelAsOverrides(s)
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-009アタック")
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    const gwBefore = gw.cores
    mustAct(s, "p1", { type: "activateAbility", instanceId: sp.instanceId, effectId: "BS47-009-e3" }, "e3フラッシュ起動")
    assert(gw.cores === gwBefore - 2, `e3: 創界神アポローン2コアボイド送り (gw=${gw.cores}, before=${gwBefore})`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe10k.instanceId), "e3: BP10000以下破壊")
}

// ============================================================================
// シーン6: BS47-010 火山頭竜ボルケファロサウルス (e1: onSummon chooseActionMode, e2: selfRested immune)
// ============================================================================
console.log("=== シーン6: BS47-010 ===")
{
    const s = game("bs47-010")
    const gw = putNexus(s, "p1", GW_APOLLO, 2)
    putSpirit(s, "p2", D_FOE_BP5000, 1) // モード1も成立させて選択提示を確認
    const foe16k = putSpirit(s, "p2", D_FOE_BP16000, 1)
    s.interactiveTargets = true
    const handIndex = s.players.p1.hand.length
    s.players.p1.hand.push("BS47-010")
    mustAct(s, "p1", { type: "summon", handIndex, cores: 3 }, "BS47-010召喚") // Lv2
    assert(s.pendingChoice?.kind === "option", "e1: モード選択提示")
    const opt2 = s.pendingChoice?.options?.[1]
    assert(opt2 !== undefined, "e1: モード2あり")
    if (opt2 !== undefined) mustAct(s, "p1", { type: "resolveChoice", option: opt2 }, "e1: 上限+5000モード選択")
    for (let step = 0; step < 10 && s.pendingChoice !== null; step++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            const pick = pc.options.find((o) => o === "1" || o.includes("1")) ?? pc.options[0]
            if (pick !== undefined) mustAct(s, "p1", { type: "resolveChoice", option: pick }, "e1: 数量選択")
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            const pick = pc.candidates.includes(foe16k.instanceId) ? foe16k.instanceId : pc.candidates[0]
            if (pick !== undefined) mustAct(s, "p1", { type: "resolveChoice", instanceId: pick }, "e1: 対象選択")
        } else {
            break
        }
    }
    assert(gw.cores === 1, `e1: 赤創界神コア1ボイド送り (cores=${gw.cores})`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe16k.instanceId), "e1: BP17000以下(BP16000)破壊")
    // e2: Lv2疲労状態は相手スピリット/ネクサスの効果を受けない
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === "BS47-010")
    assert(sp !== undefined, "BS47-010着地")
    if (sp === undefined) throw new Error("BS47-010 が場に出ていない")
    sp.isRested = true
    s.interactiveTargets = false
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "nexus")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "e2: Lv2疲労中は相手ネクサス効果を受けない")
}

// ============================================================================
// シーン7: BS47-015 さまよう骨蛇 (e1: shoKaihou, e2: onAttack)
// ============================================================================
console.log("=== シーン7: BS47-015 ===")
{
    const s = game("bs47-015")
    const gw = putNexus(s, "p1", GW_OSIRIS, 3)
    const sp = putSpirit(s, "p1", "BS47-015", 3) // Lv2
    const foe1 = putSpirit(s, "p2", D_FOE_BP3000, 1) // コア1個
    const trashBefore = s.players.p1.trashCores
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-015アタック")
    assert(gw.cores === 2 && s.players.p1.trashCores === trashBefore + 1, "e1: 小界放でオシリス1コアをトラッシュへ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe1.instanceId), "e2: 自ネクサスありでコア1個の相手破壊")
}

// ============================================================================
// シーン8: BS47-023 蛇翼王メンコブラー (e1: kourin, e2: onKourin, e3: onAttack)
// ============================================================================
console.log("=== シーン8: BS47-023 ===")
{
    const s = game("bs47-023")
    enableSoulCore(s, { zone: "reserve" })
    const ownGw = putNexus(s, "p1", GW_OSIRIS, 0)
    const oppGw = putNexus(s, "p2", GW_APOLLO, 3)
    const host = putSpirit(s, "p1", D_YODA_COST5, 3) // 妖蛇・コスト5 (煌臨後Lv2)
    const atkDummy = putSpirit(s, "p1", D_COST4_SP, 1)
    const foe = putSpirit(s, "p2", D_FOE_BP5000, 3)
    const handIndex = s.players.p1.hand.length
    s.players.p1.hand.push("BS47-023")
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: atkDummy.instanceId }, "ダミーアタック")
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    mustAct(s, "p1", { type: "kourin", handIndex, targetInstanceId: host.instanceId }, "e1煌臨")
    assert(oppGw.cores === 1 && ownGw.cores >= 2, `e2: 相手創界神2コアボイド送り→自オシリス+2コア (opp=${oppGw.cores}, own=${ownGw.cores})`)
    // バトル終了後、メンコブラー自身でアタックしてe3確認
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス2")
    mustAct(s, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s, "p2", { type: "takeLife" }, "ライフで受ける")
    mustAct(s, "p1", { type: "attack", instanceId: host.instanceId }, "BS47-023アタック")
    assert(foe.cores === 2 && !host.isRested, "e3: 相手トラッシュ6個以下で1コア相手トラッシュ送り→自身回復")
}

// ============================================================================
// シーン9: BS47-025 ベリースズメ (e1: soku, e2: onDestroy, e3: onVanish)
// ============================================================================
console.log("=== シーン9: BS47-025 ===")
{
    const s = game("bs47-025")
    const gw = putNexus(s, "p1", GW_HERMES, 0)
    const atk = putSpirit(s, "p2", D_FOE_BP3000, 1)
    const opp2 = putSpirit(s, "p2", D_FOE_BP5000, 1)
    s.turnPlayer = "p2"
    toAttackPhase(s)
    const handIndex = s.players.p1.hand.length
    s.players.p1.hand.push("BS47-025")
    mustAct(s, "p2", { type: "attack", instanceId: atk.instanceId }, "p2アタック")
    mustAct(s, "p1", { type: "summon", handIndex, mode: { kind: "soku" }, cores: 1 }, "e1神速召喚")
    const sp = s.players.p1.field.spirits.find((x) => x.cardId === "BS47-025")
    assert(sp !== undefined, "e1: 神速で着地")
    // e2: 相手による破壊時→相手1体疲労＋緑1色創界神+1コア
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(opp2.isRested && gw.cores === 1, "e2: 相手破壊時 相手1体疲労＋緑1色創界神+1コア")

    // e3: 相手による消滅時→相手1体疲労＋緑1色創界神+1コア
    const s2 = game("bs47-025-vanish")
    const gw2 = putNexus(s2, "p1", GW_HERMES, 0)
    putSpirit(s2, "p1", "BS47-025", 1)
    const opp3 = putSpirit(s2, "p2", D_FOE_BP5000, 1)
    resolveAction(
        s2,
        "p2",
        null,
        { type: "removeCores", side: "opponent", from: ["spirit"], filter: { kinds: ["spirit"] }, to: "reserve", count: 1, target: "one" },
        undefined,
        ["purple"],
        "spirit",
    )
    assert(opp3.isRested && gw2.cores === 1, "e3: 相手消滅時 相手1体疲労＋緑1色創界神+1コア")
}

// ============================================================================
// シーン10: BS47-026 天空鳥ナイルバード (e1: onSummon, e2: reviveOnDestroy)
// ============================================================================
console.log("=== シーン10: BS47-026 ===")
{
    const s = game("bs47-026")
    s.players.p1.deck.unshift(VANILLA_RED, VANILLA_RED, D_HORUS, VANILLA_RED, D_HORUS)
    const sp = summonFromHand(s, "p1", "BS47-026", 1)
    assert(s.players.p1.hand.filter((c) => c === D_HORUS).length === 2, "e1: 上5枚オープンから創界神ホルスすべて回収")
    // e2: 相手効果で破壊時、ボイドから1コア置いて疲労状態で残る
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId) && sp.isRested && sp.cores === 2, "e2: 破壊時+1コアで疲労残存")
}

// ============================================================================
// シーン11: BS47-028 刃獣キツネッキー (e1: onSummon, e2: onAttack, e3: noBurst)
// ============================================================================
console.log("=== シーン11: BS47-028 ===")
{
    const s = game("bs47-028")
    s.players.p1.deck.unshift(VANILLA_RED, GW_HERMES, GW_HERMES)
    const sp = summonFromHand(s, "p1", "BS47-028", 3) // Lv2
    assert(s.players.p1.hand.filter((c) => c === GW_HERMES).length === 2, "e1: 召喚時 創界神ヘルメス2枚回収")
    s.players.p1.deck.unshift(VANILLA_RED, VANILLA_RED, GW_HERMES)
    s.players.p2.burst = BURST_CARD
    s.players.p2.burstSet = true
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-028アタック")
    assert(s.players.p1.hand.filter((c) => c === GW_HERMES).length === 3, "e2: アタック時 創界神ヘルメス追加回収")
    assert(hasGlobalConstraint(s, "noBurstActivation"), "e3: Lv2アタック中は相手バースト発動不可")
}

// ============================================================================
// シーン12: BS47-036 天空勇士ケム・カイト (e1: onSummon, e2: aura BP+3000)
// ============================================================================
console.log("=== シーン12: BS47-036 ===")
{
    const s = game("bs47-036")
    const horus = putNexus(s, "p1", D_HORUS, 0)
    const sp = summonFromHand(s, "p1", "BS47-036", 1) // 召喚時+2で計3コア(Lv2)
    assert(sp.cores === 3, "e1: ボイドから自身に+2コア")
    assert(horus.cores === 1, "e1: 創界神ホルスに+1コア")
    assert(effectiveBp(s, "p1", sp) === 7000, "e2: メインステップ中はBP+3000されない")
    toAttackPhase(s)
    assert(effectiveBp(s, "p1", sp) === 10000, "e2: 自分のアタックステップ中は「天空」BP+3000")
}

// ============================================================================
// シーン13: BS47-037 甲殻騎士カンター (e1: onBattleWin, e2: onAttack refresh, e3: onBlock refresh)
// ============================================================================
console.log("=== シーン13: BS47-037 ===")
{
    const s = game("bs47-037")
    const gw = putNexus(s, "p1", GW_HERMES, 3)
    const sp = putSpirit(s, "p1", "BS47-037", 3) // Lv2 BP8000
    const foe = putSpirit(s, "p2", D_FOE_BP3000, 1)
    const lifeBefore = s.players.p2.life
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-037アタック")
    assert(!sp.isRested && gw.cores === 2, "e2: アタック時緑創界神コア1ボイド送りで回復")
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    mustAct(s, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s, "p2", { type: "block", instanceId: foe.instanceId }, "相手ブロック")
    mustAct(s, "p2", { type: "pass" }, "p2ブロック後フラッシュパス")
    mustAct(s, "p1", { type: "pass" }, "p1ブロック後フラッシュパス")
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.trashCores >= 1, "e1: BP比べ勝利で相手ライフ1をトラッシュへ")

    const s2 = game("bs47-037-blk")
    const gw2 = putNexus(s2, "p2", GW_HERMES, 2)
    const blk = putSpirit(s2, "p2", "BS47-037", 3) // Lv2
    const atk = putSpirit(s2, "p1", D_FOE_BP3000, 1)
    toAttackPhase(s2)
    mustAct(s2, "p1", { type: "attack", instanceId: atk.instanceId }, "相手アタック")
    mustAct(s2, "p2", { type: "pass" }, "p2フラッシュパス")
    mustAct(s2, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s2, "p2", { type: "block", instanceId: blk.instanceId }, "BS47-037ブロック")
    assert(!blk.isRested && gw2.cores === 1, "e3: ブロック時緑創界神コア1ボイド送りで回復")
}

// ============================================================================
// シーン14: BS47-043 聖刻兵サージェント・メシュア (e1: onSummon, e2: onAttack, e3: draw step, e4: heavyArmor)
// ============================================================================
console.log("=== シーン14: BS47-043 ===")
{
    const s = game("bs47-043")
    const thoth = putNexus(s, "p1", D_THOTH, 3)
    const foe1 = putSpirit(s, "p2", D_FOE_BP3000, 3)
    const foe2 = putSpirit(s, "p2", D_FOE_BP5000, 2)
    const sp = summonFromHand(s, "p1", "BS47-043", 3) // Lv2
    assert(s.players.p2.field.spirits.length === 1, "e1: 召喚時コア3以下1体手札戻し")
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-043アタック")
    assert(s.players.p2.field.spirits.length === 0, "e2: アタック時コア3以下1体手札戻し")
    assert(foe1.cardId === D_FOE_BP3000 && foe2.cardId === D_FOE_BP5000, "参照確認")
    // e4: 重装甲:赤/紫
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "e4: Lv2重装甲:赤/紫で赤効果を受けない")
    // バトル終了→自分のドローステップにコア4以下の創界神トト+1コア
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    mustAct(s, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s, "p2", { type: "takeLife" }, "ライフで受ける")
    endTurn(s) // p2ターン開始
    endTurn(s) // p1ターン開始（ドローステップ含む）
    assert(thoth.cores === 4, `e3: ドローステップに創界神トト+1コア (cores=${thoth.cores})`)
}

// ============================================================================
// シーン15: BS47-047 セブンシスターズ ケライノー (e1: fieldEvent coresGainedFromVoid, e2: keywordGrant heavyArmor)
// ============================================================================
console.log("=== シーン15: BS47-047 ===")
{
    const s = game("bs47-047")
    const sp = putSpirit(s, "p1", "BS47-047", 2) // Lv2
    const kiju = putSpirit(s, "p1", D_KIJU_SP, 1)
    const foe4 = putSpirit(s, "p2", D_FOE_BP6000, 1) // cost 4
    const foe5 = putSpirit(s, "p2", D_FOE_COST5, 1) // cost 5
    // e2: 機獣スピリットに重装甲:赤/紫付与
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["purple"], "spirit")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === kiju.instanceId), "e2: 機獣に重装甲:赤/紫付与")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "e2: 自身(機獣)にも付与")
    // e1: 自効果でボイドからコア増加→コスト4以下破壊
    resolveAction(s, "p1", sp, { type: "placeCores", from: "void", to: "reserve", count: 1 }, undefined, ["white"], "spirit")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe4.instanceId), "e1: コスト4以下相手スピリット破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === foe5.instanceId), "e1: コスト5は残る")
}

// ============================================================================
// シーン16: BS47-056 天星12宮 光星姫ヴァージニア (e1: reductionAlsoColor, e2: onSummon, e3: constraintGrant)
// ============================================================================
console.log("=== シーン16: BS47-056 ===")
{
    const s = game("bs47-056")
    putSpirit(s, "p1", VANILLA_RED, 1) // 赤シンボル1つ
    s.players.p1.deck.unshift(VANILLA_RED, "BS47-071", D_DAN)
    const resBefore = s.players.p1.reserve
    const sp = summonFromHand(s, "p1", "BS47-056", 2) // Lv2。コスト3・軽減god1→赤シンボルで1軽減＝支払2＋配置2＝-4
    assert(s.players.p1.reserve === resBefore - 4, `e1: 赤シンボルで神軽減1適用 (res=${s.players.p1.reserve}, before=${resBefore})`)
    assert(s.players.p1.hand.includes(D_DAN), "e2: 創界神ダン回収")
    assert(s.players.p1.hand.includes("BS47-071"), "e2: 自身以外の光導回収")
    // e3: 光導自スピリットは相手ネクサス効果を受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "nexus")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "e3: 相手ネクサス効果を受けない")
}

// ============================================================================
// シーン17: BS47-062 ゴッドシーカー 神海賊バンドウス (e1: onSummon, e2: onAttack)
// ============================================================================
console.log("=== シーン17: BS47-062 ===")
{
    const s = game("bs47-062")
    s.players.p1.deck.unshift(VANILLA_RED, D_BLUE_KAITO_BR, D_BLUE_KAITO_SP, D_POSEIDON)
    const sp = summonFromHand(s, "p1", "BS47-062", 2) // Lv2
    assert(s.players.p1.hand.includes(D_POSEIDON), "e1: 創界神ポセイドン回収")
    assert(s.players.p1.hand.includes(D_BLUE_KAITO_SP), "e1: 青界渡スピリット回収")
    assert(s.players.p1.hand.includes(D_BLUE_KAITO_BR), "e1: 青界渡ブレイヴ回収")
    const oppDeckBefore = s.players.p2.deck.length
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-062アタック")
    assert(s.players.p2.deck.length === oppDeckBefore - 2, "e2: 相手デッキ上2枚破棄")
}

// ============================================================================
// シーン18: BS47-067 神海造兵コーラル・ゴレム (e1: kyoshu, e2: battleLockWhileBattling)
// ============================================================================
console.log("=== シーン18: BS47-067 ===")
{
    const s = game("bs47-067")
    putNexus(s, "p1", GW_SETH, 3) // 青1色創界神コア3
    const nex = putNexus(s, "p1", D_NEXUS, 0) // 強襲用通常ネクサス
    const sp = putSpirit(s, "p1", "BS47-067", 2) // Lv2
    const handIndex = s.players.p2.hand.length
    s.players.p2.hand.push(D_MAGIC)
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-067アタック")
    assert(nex.isRested && !sp.isRested, "e1: 強襲:1でネクサス疲労し回復")
    const err = act(s, "p2", { type: "castMagic", handIndex, timing: "flash" })
    assert(err !== null, "e2: 青1色創界神コア3以上のアタック中は相手マジック使用不可")
}

// ============================================================================
// シーン19: BS47-070 海賊船ハイドラ (e1: onSummon, e2: onAttack)
// ============================================================================
console.log("=== シーン19: BS47-070 ===")
{
    const s = game("bs47-070")
    const gw = putNexus(s, "p1", GW_SETH, 3)
    const f1 = putSpirit(s, "p2", D_FOE_BP3000, 1)
    const f2 = putSpirit(s, "p2", D_FOE_BP5000, 1)
    const f3 = putSpirit(s, "p2", D_FOE_BP6000, 1)
    const f5 = putSpirit(s, "p2", D_FOE_COST5, 1)
    const sp = summonFromHand(s, "p1", "BS47-070", 4) // Lv2
    assert(gw.cores === 1, "e1: 青創界神コア2ボイド送り")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 2, "e1: 3ドロー2破棄")
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: sp.instanceId }, "BS47-070アタック")
    assert(
        !s.players.p2.field.spirits.some((x) => x.instanceId === f1.instanceId || x.instanceId === f2.instanceId || x.instanceId === f3.instanceId),
        "e2: コスト4以下3体破壊",
    )
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === f5.instanceId), "e2: コスト5は残る")
}

// ============================================================================
// シーン20: BS47-071 天星12宮 地星兵リブライヴァ (e1: kourin, e2: reductionAlsoColor, e3: onKourin, e4: onAttack)
// ============================================================================
console.log("=== シーン20: BS47-071 ===")
{
    // e2: 軽減6色扱い確認
    const s0 = game("bs47-071-red")
    putSpirit(s0, "p1", VANILLA_RED, 1)
    const resBefore = s0.players.p1.reserve
    summonFromHand(s0, "p1", "BS47-071", 1) // コスト6 - 赤1軽減 = 5 + 配置1 = 6
    assert(s0.players.p1.reserve === resBefore - 6, "e2: 赤シンボルで神軽減適用")

    // e1 & e3 & e4: 煌臨→煌臨時破壊→アタック時
    const s = game("bs47-071-kourin")
    enableSoulCore(s, { zone: "reserve" })
    const host = putSpirit(s, "p1", "BS47-056", 2) // 光導・コスト3
    const atkDummy = putSpirit(s, "p1", D_COST4_SP, 1)
    const foeLow = putSpirit(s, "p2", D_FOE_BP3000, 1) // cost 2
    const foeHigh = putSpirit(s, "p2", D_FOE_COST5, 1) // cost 5
    const oppGw = putNexus(s, "p2", GW_APOLLO, 3)
    const handIndex = s.players.p1.hand.length
    s.players.p1.hand.push("BS47-071")
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: atkDummy.instanceId }, "ダミーアタック")
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    mustAct(s, "p1", { type: "kourin", handIndex, targetInstanceId: host.instanceId }, "e1煌臨")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foeLow.instanceId), "e3: 煌臨時 最低コスト1体破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === foeHigh.instanceId), "e3: 高コストは残る")
    // バトル終了後、リブライヴァ自身でアタックして e4 発火（対話でモード2選択）
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス2")
    mustAct(s, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s, "p2", { type: "takeLife" }, "ライフで受ける")
    s.interactiveTargets = true
    mustAct(s, "p1", { type: "attack", instanceId: host.instanceId }, "BS47-071アタック")
    const firstConfirmOpt = s.pendingChoice?.kind === "option" && s.pendingChoice.confirm ? s.pendingChoice.options?.[0] : undefined
    if (firstConfirmOpt !== undefined) {
        mustAct(s, "p1", { type: "resolveChoice", option: firstConfirmOpt }, "e4: 発動確認")
    }
    assert(s.pendingChoice?.kind === "option", "e4: モード選択提示")
    const opt2 = s.pendingChoice?.options?.[1]
    assert(opt2 !== undefined, `e4: モード2あり (opts=${JSON.stringify(s.pendingChoice?.options)})`)
    s.interactiveTargets = false
    if (opt2 !== undefined) mustAct(s, "p1", { type: "resolveChoice", option: opt2 }, "e4: モード2選択")
    assert(oppGw.cores === 2, `e4: 相手創界神コア1個ボイド送り (cores=${oppGw.cores})`)
}

// ============================================================================
// シーン21: BS47-079 ゴッドシーカー 聖刻騎兵スポッター・シェネウト (e1: onSummon, e2: symbolAddGrant)
// ============================================================================
console.log("=== シーン21: BS47-079 ===")
{
    const s = game("bs47-079")
    s.players.p1.deck.unshift(VANILLA_RED, VANILLA_RED, "BS47-047", D_THOTH)
    const ult = summonFromHand(s, "p1", "BS47-079", 2) // Lv4
    assert(s.players.p1.hand.includes(D_THOTH), "e1: 創界神トト回収")
    assert(s.players.p1.hand.includes("BS47-047"), "e1: 白の界渡カード回収")
    assert(countSymbols(s.players.p1, ["white"]) === 1, "e2: Lv4自メインステップで白シンボル+1")
    toAttackPhase(s)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["white"]) === 0, "e2: アタックステップでは白シンボル追加なし")
    assert(ult.cardId === "BS47-079", "参照確認")
}

// ============================================================================
// シーン22: BS47-084 エジットの天使アセティエル (e1: kourin, e2: onKourin, e3: onAttack)
// ============================================================================
console.log("=== シーン22: BS47-084 ===")
{
    const s = game("bs47-084")
    enableSoulCore(s, { zone: "reserve" })
    const host = putSpirit(s, "p1", ULT_ISHTAR, 2) // 天霊アルティメット・コスト8
    const atkDummy = putSpirit(s, "p1", D_COST4_SP, 1)
    const oppGw = putNexus(s, "p2", GW_APOLLO, 4)
    const foe = putSpirit(s, "p2", D_FOE_BP3000, 1)
    const handIndex = s.players.p1.hand.length
    s.players.p1.hand.push("BS47-084")
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: atkDummy.instanceId }, "ダミーアタック")
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    mustAct(s, "p1", { type: "kourin", handIndex, targetInstanceId: host.instanceId }, "e1煌臨")
    assert(s.players.p1.field.ultimates.some((x) => x.cardId === ULT_ISHTAR), "e2: 煌臨元イシスターを1コスト召喚")
    assert(oppGw.cores === 1, `e2: 相手創界神コア3個ボイド送り (cores=${oppGw.cores})`)
    // バトル終了後、アセティエル自身でアタックしてe3確認
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス2")
    mustAct(s, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s, "p2", { type: "takeLife" }, "ライフで受ける")
    mustAct(s, "p1", { type: "attack", instanceId: host.instanceId }, "BS47-084アタック")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "e3: Lv4アタック時相手スピリット1体手札戻し")
}

// ============================================================================
// シーン23: BS47-089 天空鳥鎧ファルコーム (e1: onSummon, e2: costDelta 0, e3: flash activated)
// ============================================================================
console.log("=== シーン23: BS47-089 ===")
{
    const s = game("bs47-089")
    const seth = putNexus(s, "p1", GW_SETH, 0) // エジット創界神
    const host = putSpirit(s, "p1", D_COST4_SP, 2) // コスト4
    const foeRested = putSpirit(s, "p2", D_FOE_BP3000, 1)
    foeRested.isRested = true
    const handIndex = s.players.p1.hand.length
    s.players.p1.hand.push("BS47-089")
    mustAct(s, "p1", { type: "summon", handIndex, cores: 0, braveTargetInstanceId: host.instanceId }, "BS47-089直接合体召喚")
    assert(seth.cores === 1, "e1: エジット創界神に+1コア")
    assert(instBaseCost(host) === 4, `e2: 合体中ブレイヴコスト0扱いで合計4 (cost=${instBaseCost(host)})`)
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: host.instanceId }, "合体スピリットアタック")
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    const braveId = host.braveRefs?.[0]?.instanceId ?? ""
    assert(braveId !== "", "合体ブレイヴ取得")
    mustAct(s, "p1", { type: "activateAbility", instanceId: braveId, effectId: "BS47-089-e3" }, "e3フラッシュ起動")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foeRested.instanceId), "e3: 疲労相手スピリット1体手札戻し")
}

summary()
