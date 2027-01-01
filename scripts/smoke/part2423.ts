// smoke パート2423（BS52A 2組目：部品 F52A-5・F52A-6・F52A-7・F52A-8 ＋ BS52-t3 12枚15面）
// 対象：BS52-025(A/B)・028・031・034(A/B)・037・038・046(A/B)・047・048・RV004・RV006・RV008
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
import { CARD_DB } from "../../server/src/logic/GameState"
import { addCount, countOf } from "../../server/src/logic/count"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { destroySpirit } from "../../server/src/logic/removal"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { placeNexusOnField } from "../../server/src/logic/nexusZone"
import { nexusInstances } from "../../shared/rules/grandwalker"
import type { CardData, Color } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const DRAW_FLASH = "BS01-115" // アウェイクン（赤・フラッシュ：コア置き＋1ドロー）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const GW_NON_KIGEN = "BS44-X07" // 創界神アポローン（赤・創界神・非起幻）
const GW_KIGEN = "SD55-X01" // 放浪の創界神ロロ（6色・創界神・起幻）
const BLUE_REBIRTH_NEXUS = "SD55-011" // 新しき世界（6色・転醒前ネクサス）
const REVIVE_VOID_CORE = "BS41-030" // 破壊/消滅時にボイドコア1個を自身に置いて残るスピリット
const REPEAT_VOID_CORE = "BS42-XX02" // 道化神ポルック＆カスター（voidCoreEffectRepeat）

function createGame(): GameState {
    const s = rawCreateGame("p2423", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 2
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
    return s
}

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
                : card.type === "nexus"
                  ? [
                        { level: 1, cores: 0, bp: 0 },
                        { level: 2, cores: 2, bp: 0 },
                    ]
                  : []),
        symbol: card.symbol ?? (card.type === "magic" ? [] : [card.colors[0]]),
        flash: card.flash ?? card.type === "magic",
        rarity: "C",
        limited: false,
        effect: card.effect ?? "",
        effects: card.effects ?? [],
        ...(card.nexusKind ? { nexusKind: card.nexusKind } : {}),
    } as CardData
    CARD_DB.set(card.cardId, base)
    return card.cardId
}

// テスト用：緑の世界相当の任意 voidCoreGainToDraw ネクサス（Q23127〜Q23132 検証用。data/cards には入れない）
const OPT_GREEN_WORLD = regCard({
    cardId: "TEST-P2423-GWORLD",
    name: "テスト緑の世界相当",
    type: "nexus",
    nexusKind: "normal",
    colors: ["green"],
    family: ["起幻"],
    effects: [
        {
            id: "TP2423-GW-e1",
            kind: "voidCoreGainToDraw",
            levels: [1, 2],
            drawCount: 1,
            optional: true,
            sourceFilter: { color: "green", family: "起幻" },
            excludeSelf: true,
        },
    ],
})

// テスト用：緑・起幻のコア+1スピリット（緑の世界のフィルタに一致）
const GREEN_KIGEN_RAMP = regCard({
    cardId: "TEST-P2423-GKR",
    name: "テスト緑起幻コア増",
    type: "spirit",
    colors: ["green"],
    family: ["起幻"],
    effects: [
        {
            id: "TP2423-GKR-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2],
            optional: false,
            action: { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 },
        },
    ],
})

// テスト用：赤・非起幻のコア+1スピリット（緑の世界のフィルタに不一致）
const RED_NON_KIGEN_RAMP = regCard({
    cardId: "TEST-P2423-RNR",
    name: "テスト赤非起幻コア増",
    type: "spirit",
    colors: ["red"],
    family: ["地竜"],
    effects: [
        {
            id: "TP2423-RNR-e1",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2],
            optional: false,
            action: { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 },
        },
    ],
})

// テスト用：緑・起幻の BS41-030 相当（破壊/消滅時にボイドコア1個を自身に置いて残る）
const GREEN_KIGEN_REVIVE = regCard({
    cardId: "TEST-P2423-GKREV",
    name: "テスト緑起幻コア残存",
    type: "spirit",
    colors: ["green"],
    family: ["起幻"],
    effects: [
        {
            id: "TP2423-GKREV-e1",
            kind: "reviveOnDestroy",
            levels: [1, 2],
            scope: "self",
            optional: true,
            when: { byOpponentEffect: true },
            alsoOnVanishByOpponent: true,
            cost: { voidOneToSelf: true },
            revived: { rested: true },
        },
    ],
})

// テスト用：緑・起幻の1効果2段ボイドコア増加スピリット（任意置換1回だけ確認の検証用）
const DOUBLE_VOID_CORE_GK = regCard({
    cardId: "TEST-P2423-DVG",
    name: "テスト緑起幻2段コア増",
    type: "spirit",
    colors: ["green"],
    family: ["起幻"],
    effects: [
        {
            id: "TP2423-DVG-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1, 2],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 },
                    { type: "placeCores", from: "void", to: "reserve", count: 1 },
                ],
            },
        },
    ],
})

// テスト用：BS52-057 未マージ時用の同構造カード（1効果で自身と青ネクサスにボイドから1個ずつ置く）
const DOUBLE_VOID_CORE_BLUE = regCard({
    cardId: "TEST-P2423-DVB",
    name: "テスト青2段コア増",
    type: "spirit",
    colors: ["blue"],
    family: ["起幻"],
    effects: [
        {
            id: "TP2423-DVB-e1",
            kind: "triggered",
            trigger: "onAttack",
            levels: [1, 2],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "placeCores", from: "void", to: "spirit", target: "self", count: 1 },
                    { type: "placeCores", from: "void", to: "nexus", count: 1, filter: { color: "blue" } },
                ],
            },
        },
    ],
})

// テスト用：ライフ減少後ドローバースト（バースト効果発揮不可の検証用）
const LIFE_DRAW_BURST = regCard({
    cardId: "TEST-P2423-LDB",
    name: "テストライフ減少ドローバースト",
    type: "magic",
    colors: ["white"],
    effects: [
        { id: "TP2423-LDB-e1", kind: "burst", event: "ownLifeDamaged", action: { type: "draw", count: 1 } },
    ],
})

// テスト用：相手効果でライフを2個減らすマジック
const LIFE_CRUSH_2 = regCard({
    cardId: "TEST-P2423-LC2",
    name: "テストライフ2減マジック",
    type: "magic",
    colors: ["red"],
    cost: 0,
    effects: [{ id: "TP2423-LC2-e1", kind: "magic", timing: "main", action: { type: "lifeCrush", count: 2, dest: "reserve" } }],
})

// テスト用：相手スピリット1体破壊フラッシュマジック（赤・白）
const RED_KILL_FLASH = regCard({
    cardId: "TEST-P2423-RKF",
    name: "テスト赤破壊フラッシュ",
    type: "magic",
    colors: ["red"],
    cost: 0,
    effects: [{ id: "TP2423-RKF-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
})
const WHITE_KILL_FLASH = regCard({
    cardId: "TEST-P2423-WKF",
    name: "テスト白破壊フラッシュ",
    type: "magic",
    colors: ["white"],
    cost: 0,
    effects: [{ id: "TP2423-WKF-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
})

// テスト用：コスト4の相手スピリット
const COST4_SPIRIT = regCard({
    cardId: "TEST-P2423-C4",
    name: "テストコスト4スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 4,
    levels: [{ level: 1, cores: 1, bp: 6000 }],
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    placeNexusOnField(s.players[pid], inst)
    refreshLevelAsOverrides(s)
    return inst
}

function pickOption(s: GameState, pid: PlayerId, index = 0): void {
    const opt = s.pendingChoice?.options?.[index]
    assert(opt !== undefined, `選択肢[${index}]があること（kind=${s.pendingChoice?.kind}）`)
    const err = act(s, pid, { type: "resolveChoice", option: opt! })
    assert(err === null, `選択肢[${index}]の応答が通ること（err=${err}）`)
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

// ── 前提確認 ──
console.log("=== 前提 ===")
{
    const expected: [string, string, number][] = [
        ["BS52-025", "狼王ガウルシード", 4],
        ["BS52-025_B", "剣狼王獣ガウルシード", 6],
        ["BS52-028", "翼王クラウンイーグル", 8],
        ["BS52-031", "盾甲機レイド・キャバリアー", 3],
        ["BS52-034", "醒皇機ラグナ・セイヴァー -飛行形態-", 5],
        ["BS52-034_B", "醒皇機ラグナ・セイヴァー -戦闘形態-", 7],
        ["BS52-037", "銀竜アルジェニカ", 7],
        ["BS52-038", "浮遊要塞サルファ・ボトム", 8],
        ["BS52-046", "ドルイドの見習い魔女エルネーゼ", 5],
        ["BS52-046_B", "大地の魔女エルネーゼ", 7],
        ["BS52-047", "ドルイドの魔術師キテラ", 6],
        ["BS52-048", "森の魔女エルヴィラ", 7],
        ["BS52-RV004", "鎧装獣スコール", 5],
        ["BS52-RV006", "海帝竜騎ヴァン・ソロミュー", 5],
        ["BS52-RV008", "白晶防壁", 4],
    ]
    for (const [id, name, cost] of expected) {
        const c = getCard(id)
        assert(c.name === name, `${id} name: ${c.name}`)
        assert(c.cost === cost, `${id} cost: ${c.cost}`)
    }
    console.log("  前提 OK (15面)")
}

// ── 1. BS52-025 / BS52-025_B 狼王ガウルシード (Q591, Q8202, Q8203) ──
console.log("=== 1. BS52-025 / BS52-025_B 狼王ガウルシード ===")
{
    // 召喚時ボイドコア+1、同ターンアタック時はターン1回共有で増えない
    const s = createGame()
    s.players.p1.hand.push("BS52-025")
    assert(act(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 }) === null, "025召喚")
    const gaul = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-025")!
    assert(gaul.cores === 2, `025-e1a(動く): 召喚時ボイドからコア+1 (cores=${gaul.cores})`)

    // Lv2にしてアタック → 召喚時と同じターンなのでコア+1しないが、Lv2アタック時で相手疲労→転醒→B面（カウント+1・コア+1・回復）
    gaul.cores = 3
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    s.interactiveTargets = true
    assert(act(s, "p1", { type: "attack", instanceId: gaul.instanceId }) === null, "025 Lv2アタック")
    let guard = 0
    while (s.pendingChoice && guard++ < 8) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.length) {
            const rb = pc.options.find((o) => o.includes("転醒") || o.includes("裏返") || o.includes("使う") || o.includes("はい")) ?? pc.options[0]!
            act(s, pc.pid, { type: "resolveChoice", option: rb })
        } else if (pc.kind === "target" && pc.candidates?.length) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else break
    }
    assert(opp.isRested, "025-e2(動く): Lv2アタック時で相手スピリット疲労")
    assert(gaul.cardId === "BS52-025_B", `025転醒(動く): B面へ裏返る (id=${gaul.cardId})`)
    assert(countOf(s, "p1") === 1, `025_B(動く): カウント+1 (count=${countOf(s, "p1")})`)
    assert(gaul.cores === 4, `025_B-e1(動く): 召喚時ターン1回共有でA面アタック時は増えず、B面転醒時のみ+1 (cores=${gaul.cores})`)
    assert(!gaul.isRested, "025_B-e1(動く): 転醒時に回復")

    // Q8203: B面Lv2で緑・起幻スピリットアタック中、相手バーストは効果を発揮せずトラッシュへ
    placeBurst(s, "p2", LIFE_DRAW_BURST)
    const p2HandBefore = s.players.p2.hand.length
    finishBattleNoBlock(s, "p1")
    // ライフ減少バーストが発揮できないことを確認（p2手札は増えない）
    assert(s.players.p2.hand.length === p2HandBefore, "025_B-e2 / Q8203(動く): 緑・起幻アタック中は相手バースト効果を発揮できない")

    // Q8202: 相手アタックによる疲労で転醒可能 / カウント4以上では転醒不可
    const s4 = createGame()
    const g4 = putSpirit(s4, "p1", "BS52-025", 1)
    const o4 = putSpirit(s4, "p2", VANILLA, 1)
    addCount(s4, "p1", 4)
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    assert(act(s4, "p2", { type: "attack", instanceId: o4.instanceId }) === null, "相手アタック(count4)")
    assert(g4.cardId === "BS52-025", "025転醒(動かない): カウント4以上では転醒できない")

    const s3 = createGame()
    const g3 = putSpirit(s3, "p1", "BS52-025", 1)
    const o3 = putSpirit(s3, "p2", VANILLA, 1)
    addCount(s3, "p1", 3)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    s3.interactiveTargets = true
    assert(act(s3, "p2", { type: "attack", instanceId: o3.instanceId }) === null, "相手アタック(count3)")
    assert(s3.pendingChoice?.kind === "option", "025転醒 / Q8202(動く): 相手アタック疲労で転醒確認が出る")
    pickOption(s3, "p1", 0)
    assert(g3.cardId === "BS52-025_B", "025転醒 / Q8202(動く): 相手アタック疲労でB面へ")

    // Q591: 疲労状態の相手スピリットを重疲労させても転醒可能
    const s591 = createGame()
    const g591 = putSpirit(s591, "p1", "BS52-025", 1)
    const o591 = putSpirit(s591, "p2", VANILLA, 1, true)
    s591.interactiveTargets = true
    resolveAction(s591, "p1", g591, { type: "heavyExhaust", count: 1, pierce: null })
    assert(o591.heavyRested === true, "Q591前提: 疲労→重疲労")
    assert(s591.pendingChoice?.kind === "option", "025転醒 / Q591(動く): 疲労→重疲労でも転醒確認が出る")
    pickOption(s591, "p1", 0)
    assert(g591.cardId === "BS52-025_B", "025転醒 / Q591(動く): 重疲労トリガーでB面へ")

    // BS52-025-e1b: アタック時ボイドコア+1（召喚時と別ターン）
    const sAtk = createGame()
    const gAtk = putSpirit(sAtk, "p1", "BS52-025", 1)
    sAtk.phase = "attack"
    assert(act(sAtk, "p1", { type: "attack", instanceId: gAtk.instanceId }) === null, "025アタック(e1b)")
    assert(gAtk.cores === 2, `025-e1b(動く): アタック時ボイドからコア+1 (cores=${gAtk.cores})`)
    console.log("  BS52-025 / BS52-025_B OK")
}

// ── 2. BS52-028 翼王クラウンイーグル (Q8205-Q8208) ──
console.log("=== 2. BS52-028 翼王クラウンイーグル ===")
{
    // カウント0→1でバースト条件無視発動 → 相手2体重疲労＋無償召喚
    const s = createGame()
    s.interactiveTargets = true
    placeBurst(s, "p1", "BS52-028")
    const o1 = putSpirit(s, "p2", VANILLA, 1)
    const o2 = putSpirit(s, "p2", VANILLA, 1)
    addCount(s, "p1", 1)
    assert(s.pendingChoice?.burstActivate?.cardId === "BS52-028", "028-e1 / Q8205-8206(動く): カウント0→1でバースト発動確認")
    pickOption(s, "p1", 0)
    while (s.pendingChoice) {
        if (s.pendingChoice.kind === "option") pickOption(s, "p1", 0)
        else if (s.pendingChoice.kind === "target") act(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates![0]! })
        else break
    }
    assert(Boolean(o1.heavyRested && o2.heavyRested), "028-e1 / Q8207(動く): 相手スピリット2体を重疲労")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS52-028"), "028-e1(動く): 効果発揮後に無償召喚")

    // 相手効果で相手の手札が増えた後バースト
    const s2 = createGame()
    placeBurst(s2, "p1", "BS52-028")
    const o3 = putSpirit(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    s2.players.p2.hand.push(DRAW_FLASH)
    assert(act(s2, "p2", { type: "attack", instanceId: o3.instanceId }) === null, "p2アタック")
    assert(act(s2, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(act(s2, "p2", { type: "castMagic", handIndex: s2.players.p2.hand.length - 1, timing: "flash" }) === null, "p2アウェイクン使用")
    assert(s2.players.p1.field.spirits.some((x) => x.cardId === "BS52-028"), "028-e1(動く): 相手手札増加後バーストで無償召喚")

    // Q8208: Lv2アタック/ブロック時に相手はバースト効果を発揮できない（Lv1は不可）
    const s3 = createGame()
    const cr = putSpirit(s3, "p1", "BS52-028", 3) // Lv2
    placeBurst(s3, "p2", LIFE_DRAW_BURST)
    const p2H = s3.players.p2.hand.length
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: cr.instanceId }) === null, "028 Lv2アタック")
    finishBattleNoBlock(s3, "p1")
    assert(s3.players.p2.hand.length === p2H, "028-e2a / Q8208(動く): Lv2アタック中は相手バースト効果を発揮できない")

    // Lv2ブロック時も発揮
    const s4 = createGame()
    const cr4 = putSpirit(s4, "p1", "BS52-028", 3)
    const atk4 = putSpirit(s4, "p2", VANILLA, 1)
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    assert(act(s4, "p2", { type: "attack", instanceId: atk4.instanceId }) === null, "p2アタック")
    act(s4, "p1", { type: "pass" })
    act(s4, "p2", { type: "pass" })
    assert(act(s4, "p1", { type: "block", instanceId: cr4.instanceId }) === null, "028 Lv2ブロック")
    assert(s4.timedEffects.some((te) => te.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstEffectForPid")), "028-e2b(動く): Lv2ブロック時にバースト効果発揮不可を付与")
    console.log("  BS52-028 OK")
}

// ── 3. BS52-031 盾甲機レイド・キャバリアー (F52A-5, F52A-6, Q8209-8213, Q23127-23132) ──
console.log("=== 3. BS52-031 盾甲機レイド・キャバリアー (F52A-5 / F52A-6) ===")
{
    // F52A-5: ソウルコア無し＆カウント1以下 → 残れない
    const s0 = createGame()
    const r0 = putSpirit(s0, "p1", "BS52-031", 1, false, false)
    addCount(s0, "p1", 1)
    destroySpirit(s0, "p1", r0.instanceId, "destroy", { sourcePid: "p2" })
    assert(!s0.players.p1.field.spirits.some((x) => x.instanceId === r0.instanceId), "031-e1 / F52A-5(動かない): ソウルコア無＆カウント1以下は残れない")

    // F52A-5: ソウルコアあり（カウント0） → 残る
    const s1 = createGame()
    const r1 = putSpirit(s1, "p1", "BS52-031", 1, false, true)
    destroySpirit(s1, "p1", r1.instanceId, "destroy", { sourcePid: "p2" })
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === r1.instanceId), "031-e1 / F52A-5(動く): ソウルコアありで相手効果破壊に残存")

    // F52A-5: ソウルコア無し＆カウント2以上 → 残る（バトル破壊は残れない）
    const s2 = createGame()
    const r2 = putSpirit(s2, "p1", "BS52-031", 1, false, false)
    addCount(s2, "p1", 2)
    destroySpirit(s2, "p1", r2.instanceId, "destroy", { sourcePid: "p2" })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === r2.instanceId), "031-e1 / F52A-5(動く): カウント2以上で相手効果破壊に残存")
    destroySpirit(s2, "p1", r2.instanceId, "destroy", { sourcePid: "p2", bpCompare: true })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === r2.instanceId), "031-e1(動かない): バトル破壊では残れない")

    // F52A-6 (Q8209, Q8212): Lv1は置換しない、Lv2はボイドコア+2でも強制で1ドロー置換
    const s3 = createGame()
    const r3 = putSpirit(s3, "p1", "BS52-031", 1) // Lv1
    const hBefore1 = s3.players.p1.hand.length
    const resBefore1 = s3.players.p1.reserve
    resolveAction(s3, "p1", r3, { type: "placeCores", from: "void", to: "reserve", count: 2 })
    assert(s3.players.p1.reserve === resBefore1 + 2 && s3.players.p1.hand.length === hBefore1, "031-e2(動かない): Lv1ではコア増加を置換しない")

    r3.cores = 2 // Lv2
    const hBefore2 = s3.players.p1.hand.length
    const resBefore2 = s3.players.p1.reserve
    resolveAction(s3, "p1", r3, { type: "placeCores", from: "void", to: "reserve", count: 2 })
    assert(s3.players.p1.reserve === resBefore2, "031-e2 / F52A-6 / Q8209(動く): Lv2ではコアが増えない")
    assert(s3.players.p1.hand.length === hBefore2 + 1, "031-e2 / F52A-6 / Q8212(動く): 2個増加でも1ドローに置換")

    // Q8211: 2体いても1枚しかドローしない
    putSpirit(s3, "p1", "BS52-031", 2)
    const hBefore3 = s3.players.p1.hand.length
    resolveAction(s3, "p1", r3, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s3.players.p1.hand.length === hBefore3 + 1, "031-e2 / Q8211(動く): 2体いても1ドローのみ")

    // Q8210: 創界神ネクサスへのコア置きは置換されない
    const gw = putNexus(s3, "p1", GW_KIGEN, 0)
    const hBefore4 = s3.players.p1.hand.length
    resolveAction(
        s3,
        "p1",
        r3,
        { type: "placeGrandwalkerCores", pick: { side: "own", color: "yellow" }, from: "void", count: 1, share: "one" },
    )
    assert(gw.cores === 1 && s3.players.p1.hand.length === hBefore4, "031-e2 / Q8210(動かない): 創界神コア置きは置換されない")

    // Q8213: BS41-030 の破壊時 voidOneToSelf は1ドロー置換で残存、消滅時は残れずドローもしない
    const sQ8213a = createGame()
    putSpirit(sQ8213a, "p1", "BS52-031", 2)
    const revA = putSpirit(sQ8213a, "p1", REVIVE_VOID_CORE, 1)
    const hA = sQ8213a.players.p1.hand.length
    destroySpirit(sQ8213a, "p1", revA.instanceId, "destroy", { sourcePid: "p2" })
    assert(sQ8213a.players.p1.field.spirits.some((x) => x.instanceId === revA.instanceId), "Q8213(動く): 破壊時は1ドロー置換で残存")
    assert(sQ8213a.players.p1.hand.length === hA + 1 && revA.cores === 1, "Q8213(動く): 1ドローしてコアは増えない")

    const sQ8213b = createGame()
    sQ8213b.interactiveTargets = true
    putSpirit(sQ8213b, "p1", "BS52-031", 2)
    const revB = putSpirit(sQ8213b, "p1", REVIVE_VOID_CORE, 1)
    const oppQ8213 = putSpirit(sQ8213b, "p2", VANILLA, 1)
    const hB = sQ8213b.players.p1.hand.length
    resolveAction(sQ8213b, "p2", oppQ8213, { type: "removeCores", from: ["spirit"], side: "opponent", to: "trash", count: 1 })
    if (sQ8213b.pendingChoice?.kind === "target" && sQ8213b.pendingChoice.pid === "p2") {
        act(sQ8213b, "p2", { type: "resolveChoice", instanceId: revB.instanceId })
    }
    assert(!sQ8213b.players.p1.field.spirits.some((x) => x.instanceId === revB.instanceId), "Q8213(動かない): 消滅時は残れず消滅")
    assert(sQ8213b.players.p1.hand.length === hB, "Q8213(動かない): 消滅時はドローもしない")

    // Q23127〜Q23132: 任意 voidCoreGainToDraw（緑の世界相当: optional:true, sourceFilter:{color:"green",family:"起幻"}, excludeSelf:true）
    const sOpt = createGame()
    sOpt.interactiveTargets = true
    putNexus(sOpt, "p1", OPT_GREEN_WORLD, 0)
    // フィルタ一致（緑・起幻）→ 任意確認が出る（sourceCardId / effectDefId あり）→ ドローを選択
    sOpt.players.p1.hand.push(GREEN_KIGEN_RAMP)
    const hOpt1 = sOpt.players.p1.hand.length
    assert(act(sOpt, "p1", { type: "summon", handIndex: sOpt.players.p1.hand.length - 1, cores: 1 }) === null, "緑起幻召喚")
    assert(sOpt.pendingChoice?.kind === "option", "F52A-6(任意): 置換確認の選択待ちが出る")
    assert(sOpt.pendingChoice?.sourceCardId === OPT_GREEN_WORLD && sOpt.pendingChoice?.effectDefId === "TP2423-GW-e1", "F52A-6(任意): sourceCardId / effectDefId が設定されている")
    pickOption(sOpt, "p1", 0) // ドローを選ぶ
    const gkr = sOpt.players.p1.field.spirits.find((x) => x.cardId === GREEN_KIGEN_RAMP)!
    assert(gkr.cores === 1 && sOpt.players.p1.hand.length === hOpt1, "F52A-6(任意): コア+1のかわりに1ドロー（手札-1+1で同数）")

    // フィルタ不一致（赤・非起幻）→ 確認が出ずにそのままコア+1
    sOpt.players.p1.hand.push(RED_NON_KIGEN_RAMP)
    assert(act(sOpt, "p1", { type: "summon", handIndex: sOpt.players.p1.hand.length - 1, cores: 1 }) === null, "赤非起幻召喚")
    assert(!sOpt.pendingChoice, "F52A-6(sourceFilter): 非対象の色・系統では置換確認が出ない")
    const rnr = sOpt.players.p1.field.spirits.find((x) => x.cardId === RED_NON_KIGEN_RAMP)!
    assert(rnr.cores === 2, "F52A-6(sourceFilter): 非対象は通常通りコア+1")

    // Q23130: 任意置換＋緑起幻 voidOneToSelf（破壊時は残す選択後にドロー置換を選べる / 消滅時は通常コア置きで残存）
    const s23130a = createGame()
    s23130a.interactiveTargets = true
    putNexus(s23130a, "p1", OPT_GREEN_WORLD, 0)
    const gkRev = putSpirit(s23130a, "p1", GREEN_KIGEN_REVIVE, 1)
    const h30a = s23130a.players.p1.hand.length
    destroySpirit(s23130a, "p1", gkRev.instanceId, "destroy", { sourcePid: "p2" })
    assert(s23130a.pendingChoice?.kind === "option", "Q23130(破壊): 残存確認が出る")
    pickOption(s23130a, "p1", 0) // 残すを選ぶ
    assert(s23130a.pendingChoice?.kind === "option", "Q23130(破壊): ドロー置換かコア置きかの選択が出る")
    assert(s23130a.pendingChoice?.effectDefId === "TP2423-GW-e1" && s23130a.pendingChoice?.effectId === undefined, "Q23130(破壊): suspendReviveVoidCoreDrawChoice に正しい effectDefId が入っている")
    const drawOpt = s23130a.pendingChoice!.options!.find((o) => o.includes("ドロー"))!
    assert(Boolean(drawOpt), "Q23130: ドロー置換の選択肢がある")
    assert(act(s23130a, "p1", { type: "resolveChoice", option: drawOpt }) === null, "Q23130: ドロー置換を選択")
    assert(s23130a.players.p1.field.spirits.some((x) => x.instanceId === gkRev.instanceId), "Q23130(破壊): ドロー置換で残存")
    assert(s23130a.players.p1.hand.length === h30a + 1 && gkRev.cores === 1, "Q23130(破壊): 1ドローしてコアは増えない")

    const s23130b = createGame()
    s23130b.interactiveTargets = true
    putNexus(s23130b, "p1", OPT_GREEN_WORLD, 0)
    const gkRevB = putSpirit(s23130b, "p1", GREEN_KIGEN_REVIVE, 1)
    const opp30b = putSpirit(s23130b, "p2", VANILLA, 1)
    const h30b = s23130b.players.p1.hand.length
    resolveAction(s23130b, "p2", opp30b, { type: "removeCores", from: ["spirit"], side: "opponent", to: "trash", count: 1 })
    if (s23130b.pendingChoice?.kind === "target" && s23130b.pendingChoice.pid === "p2") {
        act(s23130b, "p2", { type: "resolveChoice", instanceId: gkRevB.instanceId })
    }
    if (s23130b.pendingChoice?.kind === "option") {
        assert(!s23130b.pendingChoice.options!.some((o) => o.includes("ドロー")), "Q23130(消滅): 消滅時はドロー置換の選択肢が出ない")
        pickOption(s23130b, "p1", 0) // 通常コア置きで残存
    }
    assert(!s23130b.pendingChoice, "Q23130(消滅): ドロー置換確認は出ずに完了")
    assert(s23130b.players.p1.field.spirits.some((x) => x.instanceId === gkRevB.instanceId), "Q23130(消滅): 任意なので通常コア置きで残存できる")
    assert(gkRevB.cores === 1 && s23130b.players.p1.hand.length === h30b, "Q23130(消滅): ドローせずコア1個で残存")

    // Q23131 & Q23132: BS42-XX02（voidCoreEffectRepeat, Lv2=コア3個）との相互作用
    // 1回目をドロー置換したら再発揮しない（Q23131）
    const s23131 = createGame()
    s23131.interactiveTargets = true
    putNexus(s23131, "p1", OPT_GREEN_WORLD, 0)
    putSpirit(s23131, "p1", REPEAT_VOID_CORE, 3)
    s23131.players.p1.hand.push(GREEN_KIGEN_RAMP)
    const h31 = s23131.players.p1.hand.length
    assert(act(s23131, "p1", { type: "summon", handIndex: s23131.players.p1.hand.length - 1, cores: 1 }) === null, "Q23131召喚")
    assert(s23131.pendingChoice?.kind === "option", "Q23131: 1回目の置換確認")
    pickOption(s23131, "p1", 0) // 1回目をドロー置換
    assert(!s23131.pendingChoice, "Q23131(動かない): 1回目をドロー置換したらポルック＆カスターは再発揮しない")
    assert(s23131.players.p1.hand.length === h31, "Q23131: 1ドローのみで完了")

    // 1回目を断ってコア+1 → 再発揮した2回目でドロー置換できる（Q23132）
    const s23132 = createGame()
    s23132.interactiveTargets = true
    putNexus(s23132, "p1", OPT_GREEN_WORLD, 0)
    putSpirit(s23132, "p1", REPEAT_VOID_CORE, 3)
    s23132.players.p1.hand.push(GREEN_KIGEN_RAMP)
    const h32 = s23132.players.p1.hand.length
    assert(act(s23132, "p1", { type: "summon", handIndex: s23132.players.p1.hand.length - 1, cores: 1 }) === null, "Q23132召喚")
    assert(s23132.pendingChoice?.kind === "option", "Q23132: 1回目の置換確認")
    pickOption(s23132, "p1", 1) // 1回目は置換せずコア+1
    if (s23132.pendingChoice?.kind === "option" && !s23132.pendingChoice.options!.some((o) => o.includes("ドロー"))) {
        pickOption(s23132, "p1", 0) // ポルック＆カスターの再発揮確認を承認
    }
    assert(s23132.pendingChoice?.kind === "option" && s23132.pendingChoice.options!.some((o) => o.includes("ドロー")), "Q23132(動く): ポルック＆カスターで再発揮し2回目の置換確認が出る")
    pickOption(s23132, "p1", 0) // 2回目はドロー置換
    const gkr32 = s23132.players.p1.field.spirits.find((x) => x.cardId === GREEN_KIGEN_RAMP)!
    assert(gkr32.cores === 2 && s23132.players.p1.hand.length === h32, "Q23132(動く): 1回目コア+1＋2回目1ドロー")

    // F52A-6 追加1: BS52-031(Lv2)＋1効果に2つの placeCores（BS52-057 等）→ コア増えず、ドローは1枚だけ
    const sMulti = createGame()
    putSpirit(sMulti, "p1", "BS52-031", 2)
    const multiCardId = CARD_DB.has("BS52-057") ? "BS52-057" : DOUBLE_VOID_CORE_BLUE
    const multiSp = putSpirit(sMulti, "p1", multiCardId, 1)
    const blueNex = putNexus(sMulti, "p1", BLUE_REBIRTH_NEXUS, 0)
    const hMulti = sMulti.players.p1.hand.length
    sMulti.phase = "attack"
    assert(act(sMulti, "p1", { type: "attack", instanceId: multiSp.instanceId }) === null, "2段コア増アタック")
    assert(multiSp.cores === 1 && blueNex.cores === 0, "F52A-6(1効果2placeCores): コアは1個も増えない")
    assert(sMulti.players.p1.hand.length === hMulti + 1, `F52A-6(1効果2placeCores): ドローは1枚だけ (hand=${sMulti.players.p1.hand.length - hMulti})`)

    // F52A-6 追加2: BS52-031(Lv2)＋voidCoreToSelfPerDestroyed（2体破壊→コア増えず1ドロー / 0体破壊→ドローもしない）
    const sPerDest2 = createGame()
    putSpirit(sPerDest2, "p1", "BS52-031", 2)
    const killer2 = putSpirit(sPerDest2, "p1", VANILLA, 1)
    putSpirit(sPerDest2, "p2", VANILLA, 1)
    putSpirit(sPerDest2, "p2", VANILLA, 1)
    const hPer2 = sPerDest2.players.p1.hand.length
    resolveAction(sPerDest2, "p1", killer2, { type: "destroy", all: true, filter: { maxBp: 3000 }, voidCoreToSelfPerDestroyed: true })
    assert(sPerDest2.players.p2.field.spirits.length === 0, "voidCoreToSelfPerDestroyed(2体): 2体破壊")
    assert(killer2.cores === 1 && sPerDest2.players.p1.hand.length === hPer2 + 1, "F52A-6(voidCoreToSelfPerDestroyed 2体): コア増えず1ドローのみ")

    const sPerDest0 = createGame()
    putSpirit(sPerDest0, "p1", "BS52-031", 2)
    const killer0 = putSpirit(sPerDest0, "p1", VANILLA, 1)
    const hPer0 = sPerDest0.players.p1.hand.length
    resolveAction(sPerDest0, "p1", killer0, { type: "destroy", all: true, filter: { maxBp: 3000 }, voidCoreToSelfPerDestroyed: true })
    assert(killer0.cores === 1 && sPerDest0.players.p1.hand.length === hPer0, "F52A-6(voidCoreToSelfPerDestroyed 0体): 0体破壊ならドローもしない")

    // F52A-6 追加3: 任意置換＋1効果2段 placeCores（聞かれるのは1度だけ：ドロー選択→両方増えず1ドロー / コア選択→両方増える）
    const sOptMultiDraw = createGame()
    sOptMultiDraw.interactiveTargets = true
    putNexus(sOptMultiDraw, "p1", OPT_GREEN_WORLD, 0)
    const dvg1 = putSpirit(sOptMultiDraw, "p1", DOUBLE_VOID_CORE_GK, 1)
    const res1 = sOptMultiDraw.players.p1.reserve
    const hDvg1 = sOptMultiDraw.players.p1.hand.length
    sOptMultiDraw.phase = "attack"
    assert(act(sOptMultiDraw, "p1", { type: "attack", instanceId: dvg1.instanceId }) === null, "任意2段コア増アタック(ドロー)")
    assert(sOptMultiDraw.pendingChoice?.kind === "option", "F52A-6(任意2段): 1回目の確認が出る")
    pickOption(sOptMultiDraw, "p1", 0) // ドローを選ぶ
    assert(!sOptMultiDraw.pendingChoice, "F52A-6(任意2段・ドロー): 2段目では聞かれない")
    assert(dvg1.cores === 1 && sOptMultiDraw.players.p1.reserve === res1 && sOptMultiDraw.players.p1.hand.length === hDvg1 + 1, "F52A-6(任意2段・ドロー): コア増えず1ドローのみ")

    const sOptMultiCore = createGame()
    sOptMultiCore.interactiveTargets = true
    putNexus(sOptMultiCore, "p1", OPT_GREEN_WORLD, 0)
    const dvg2 = putSpirit(sOptMultiCore, "p1", DOUBLE_VOID_CORE_GK, 1)
    const res2 = sOptMultiCore.players.p1.reserve
    const hDvg2 = sOptMultiCore.players.p1.hand.length
    sOptMultiCore.phase = "attack"
    assert(act(sOptMultiCore, "p1", { type: "attack", instanceId: dvg2.instanceId }) === null, "任意2段コア増アタック(コア)")
    assert(sOptMultiCore.pendingChoice?.kind === "option", "F52A-6(任意2段・コア): 1回目の確認が出る")
    pickOption(sOptMultiCore, "p1", 1) // コアを増やすを選ぶ
    assert(!sOptMultiCore.pendingChoice, "F52A-6(任意2段・コア): 2段目では聞かれず最後まで通る")
    assert(dvg2.cores === 2 && sOptMultiCore.players.p1.reserve === res2 + 1 && sOptMultiCore.players.p1.hand.length === hDvg2, "F52A-6(任意2段・コア): 両方ともコアが増える")
    console.log("  BS52-031 + F52A-5/F52A-6 OK")
}

// ── 4. BS52-034 / BS52-034_B 醒皇機ラグナ・セイヴァー (Q8215-8217, Q26942) ──
console.log("=== 4. BS52-034 / BS52-034_B 醒皇機ラグナ・セイヴァー ===")
{
    // 相手スピリットのアタック時に手札からコスト支払い召喚可能 / アルティメットでは不可 (Q26942)
    const s = createGame()
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.hand.push("BS52-034")
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.interactiveTargets = true
    assert(act(s, "p2", { type: "attack", instanceId: oppSp.instanceId }) === null, "p2スピリットアタック")
    assert(s.pendingChoice?.kind === "option", "034-e1(動く): 相手スピリットアタック時に手札召喚確認が出る")
    pickOption(s, "p1", 0)
    while (s.pendingChoice) {
        if (s.pendingChoice.kind === "option") pickOption(s, "p1", 0)
        else break
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS52-034"), "034-e1(動く): 手札からコスト支払い召喚成功")

    const sU = createGame()
    sU.turnPlayer = "p2"
    sU.phase = "attack"
    sU.players.p1.hand.push("BS52-034")
    const oppUlt = putUltimate(sU, "p2", ULT_RED, 1)
    sU.interactiveTargets = true
    assert(act(sU, "p2", { type: "attack", instanceId: oppUlt.instanceId }) === null, "p2アルティメットアタック")
    assert(!sU.pendingChoice, "034-e1 / Q26942(動かない): 相手アルティメットアタックでは提示不可")

    // フラッシュ1コスト転醒 → 非起幻創界神破壊＆バトル終了時アタックステップ終了（起幻創界神は破壊不可）
    const s2 = createGame()
    const ragna = putSpirit(s2, "p1", "BS52-034", 3) // Lv2
    const gwNon = putNexus(s2, "p2", GW_NON_KIGEN, 0)
    const gwKigen = putNexus(s2, "p2", GW_KIGEN, 0)
    const atkSp = putSpirit(s2, "p2", VANILLA, 1)
    s2.turnPlayer = "p2"
    s2.phase = "attack"
    assert(act(s2, "p2", { type: "attack", instanceId: atkSp.instanceId }) === null, "p2アタック")
    assert(act(s2, "p1", { type: "rebirthFlash", instanceId: ragna.instanceId }) === null, "034フラッシュ1コスト転醒")
    assert(ragna.cardId === "BS52-034_B", "034転醒(動く): BS52-034_B へ裏返る")
    assert(countOf(s2, "p1") === 1, "034_B(動く): カウント+1")
    const p2Nex = nexusInstances(s2.players.p2)
    assert(!p2Nex.some((x) => x.instanceId === gwNon.instanceId), "034_B-e1(動く): 非起幻創界神を破壊")
    assert(p2Nex.some((x) => x.instanceId === gwKigen.instanceId), "034_B-e1(動かない): 起幻創界神は破壊されない")
    // B面は相手スピリット・ネクサス効果耐性
    resolveAction(s2, "p2", atkSp, { type: "destroy", count: 1 })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === ragna.instanceId), "034_B-e2(動く): 相手スピリット効果を受けない")
    finishBattleNoBlock(s2, "p2")
    assert(s2.phase !== "attack", `034_B-e1(動く): バトル終了時にアタックステップ終了 (phase=${s2.phase})`)

    // BS52-034-e2b / BS52-034_B-e3b: ブロック時回復
    const sBlkA = createGame()
    const rA = putSpirit(sBlkA, "p1", "BS52-034", 3) // Lv2
    const atkA = putSpirit(sBlkA, "p2", VANILLA, 1)
    sBlkA.turnPlayer = "p2"
    sBlkA.phase = "attack"
    assert(act(sBlkA, "p2", { type: "attack", instanceId: atkA.instanceId }) === null, "p2アタック(034-e2b)")
    act(sBlkA, "p1", { type: "pass" })
    act(sBlkA, "p2", { type: "pass" })
    assert(act(sBlkA, "p1", { type: "block", instanceId: rA.instanceId }) === null, "034-e2b: ブロックできる")
    assert(rA.isRested === false, "034-e2b(動く): ブロックして疲労した後、ブロック時効果で回復する")

    const sBlkB = createGame()
    const rB = putSpirit(sBlkB, "p1", "BS52-034_B", 3) // Lv2
    const atkB = putSpirit(sBlkB, "p2", VANILLA, 1)
    sBlkB.turnPlayer = "p2"
    sBlkB.phase = "attack"
    assert(act(sBlkB, "p2", { type: "attack", instanceId: atkB.instanceId }) === null, "p2アタック(034_B-e3b)")
    act(sBlkB, "p1", { type: "pass" })
    act(sBlkB, "p2", { type: "pass" })
    assert(act(sBlkB, "p1", { type: "block", instanceId: rB.instanceId }) === null, "034_B-e3b: ブロックできる")
    assert(rB.isRested === false, "034_B-e3b(動く): ブロックして疲労した後、ブロック時効果で回復する")

    // Lv1 では回復しない（疲労したまま）
    const sBlkC = createGame()
    const rC = putSpirit(sBlkC, "p1", "BS52-034_B", 1)
    const atkC = putSpirit(sBlkC, "p2", VANILLA, 1)
    sBlkC.turnPlayer = "p2"
    sBlkC.phase = "attack"
    act(sBlkC, "p2", { type: "attack", instanceId: atkC.instanceId })
    act(sBlkC, "p1", { type: "pass" })
    act(sBlkC, "p2", { type: "pass" })
    assert(act(sBlkC, "p1", { type: "block", instanceId: rC.instanceId }) === null, "034_B-e3b: Lv1でもブロックはできる")
    assert(rC.isRested === true, "034_B-e3b(動かない): Lv1では回復しない")
    console.log("  BS52-034 / BS52-034_B OK")
}

// ── 5. BS52-037 銀竜アルジェニカ (Q8219) ──
console.log("=== 5. BS52-037 銀竜アルジェニカ ===")
{
    // Q8219: 重装甲：赤/紫/緑 → 赤フラッシュは受けず、白フラッシュは受ける
    const sArm = createGame()
    const argA = putSpirit(sArm, "p1", "BS52-037", 1)
    sArm.phase = "attack"
    assert(act(sArm, "p1", { type: "attack", instanceId: argA.instanceId }) === null, "037アタック")
    sArm.players.p2.hand.push(RED_KILL_FLASH, WHITE_KILL_FLASH)
    assert(act(sArm, "p2", { type: "castMagic", handIndex: sArm.players.p2.hand.length - 2, timing: "flash" }) !== null, "037-e1 / Q8219(動く): 赤フラッシュマジックは重装甲で対象外")
    assert(act(sArm, "p2", { type: "castMagic", handIndex: sArm.players.p2.hand.length - 1, timing: "flash" }) === null, "037-e1 / Q8219(動かない): 白フラッシュマジックは受ける")
    assert(!sArm.players.p1.field.spirits.some((x) => x.instanceId === argA.instanceId), "037-e1: 白マジックで破壊")

    // Lv2・カウント2以下は白1シンボル、カウント3以上は白2シンボル（ライフ2点減）
    const s2 = createGame()
    const arg2 = putSpirit(s2, "p1", "BS52-037", 3) // Lv2
    addCount(s2, "p1", 2)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: arg2.instanceId }) === null, "037 Lv2アタック(count2)")
    finishBattleNoBlock(s2, "p1")
    assert(s2.players.p2.life === 4, `037-e3(動かない): カウント2以下は白1シンボル (life=${s2.players.p2.life})`)

    const s3 = createGame()
    const arg3 = putSpirit(s3, "p1", "BS52-037", 3) // Lv2
    addCount(s3, "p1", 3)
    s3.phase = "attack"
    assert(act(s3, "p1", { type: "attack", instanceId: arg3.instanceId }) === null, "037 Lv2アタック(count3)")
    finishBattleNoBlock(s3, "p1")
    assert(s3.players.p2.life === 3, `037-e3(動く): カウント3以上Lv2は白2シンボル (life=${s3.players.p2.life})`)
    assert(!arg3.isRested, "037-e2(動く): アタック時ターン1回回復")
    console.log("  BS52-037 OK")
}

// ── 6. BS52-038 浮遊要塞サルファ・ボトム (F52A-7, Q8220-8221, Q27527) ──
console.log("=== 6. BS52-038 浮遊要塞サルファ・ボトム (F52A-7 / Q27527) ===")
{
    // Q27527: カウント2以上・相手3体で「Aを手札、AとBをデッキ下」重複指定 → Aは手札・Bはデッキ下・Cは場に残る
    const s = createGame()
    s.interactiveTargets = true
    placeBurst(s, "p1", "BS52-038")
    const a = putSpirit(s, "p2", VANILLA, 1)
    const b = putSpirit(s, "p2", VANILLA, 1)
    const c = putSpirit(s, "p2", VANILLA, 1)
    addCount(s, "p1", 2)
    assert(s.pendingChoice?.burstActivate?.cardId === "BS52-038", "038-e1 / Q8220-8221(動く): カウント増加でバースト発動確認")
    pickOption(s, "p1", 0)
    // 1段目：手札に戻す1体（Aを選ぶ）
    assert(s.pendingChoice?.kind === "target", "F52A-7: 1段目(手札戻し)の対象選択")
    assert(s.pendingChoice?.sourceCardId === "BS52-038", "F52A-7: sourceCardId = BS52-038")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: a.instanceId }) === null, "1段目でAを選択")
    // 2段目：デッキ下に戻す2体の1体目（Aも候補に残っていること！）
    assert(s.pendingChoice?.kind === "target", "F52A-7: 2段目(デッキ下1体目)の対象選択")
    assert(Boolean(s.pendingChoice?.candidates?.includes(a.instanceId)), "F52A-7 / Q27527(動く): 1段目で選んだAが2段目の候補に含まれる")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: a.instanceId }) === null, "2段目1体目でAを重複選択")
    assert(s.pendingChoice?.kind === "target", "F52A-7: 2段目(デッキ下2体目)の対象選択")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: b.instanceId }) === null, "2段目2体目でBを選択")
    if (s.pendingChoice?.kind === "option") pickOption(s, "p1", 0)
    assert(s.players.p2.hand.includes(VANILLA), "F52A-7 / Q27527(動く): 重複指定したAは前段優先で手札へ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === a.instanceId), "Aは場を離れた")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === b.instanceId), "Bはデッキ下へ")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === c.instanceId), "F52A-7 / Q27527(動く): Cはフィールドに残る")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS52-038"), "038-e1(動く): 効果発揮後に無償召喚")

    // BS52-038-e2b: Lv2ブロック時回復
    const sBlk38 = createGame()
    const sb = putSpirit(sBlk38, "p1", "BS52-038", 3) // Lv2
    const atk38 = putSpirit(sBlk38, "p2", VANILLA, 1)
    sBlk38.turnPlayer = "p2"
    sBlk38.phase = "attack"
    assert(act(sBlk38, "p2", { type: "attack", instanceId: atk38.instanceId }) === null, "p2アタック(038-e2b)")
    act(sBlk38, "p1", { type: "pass" })
    act(sBlk38, "p2", { type: "pass" })
    assert(act(sBlk38, "p1", { type: "block", instanceId: sb.instanceId }) === null, "038-e2b: ブロックできる")
    assert(sb.isRested === false, "038-e2b(動く): Lv2ブロック時効果で回復する")
    console.log("  BS52-038 OK")
}

// ── 7. BS52-046 / BS52-046_B ドルイドの見習い魔女エルネーゼ (Q8228-8229) ──
console.log("=== 7. BS52-046 / BS52-046_B ドルイドの見習い魔女エルネーゼ ===")
{
    const s = createGame()
    const eln = putSpirit(s, "p1", "BS52-046", 3) // Lv2
    const gwY = putNexus(s, "p1", GW_KIGEN, 0)
    const opp = putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.trashCards.push("BS52-047") // 導魔
    s.players.p1.life = 5
    s.phase = "attack"
    s.interactiveTargets = true
    assert(act(s, "p1", { type: "attack", instanceId: eln.instanceId }) === null, "046 Lv2アタック")
    let guard = 0
    while (s.pendingChoice && guard++ < 12) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.length) {
            // ライフ+1を先に解決し、次に転醒する
            const lifeOpt = pc.options.find((o) => o.includes("ライフ"))
            const rbOpt = pc.options.find((o) => o.includes("転醒") || o.includes("裏返") || o.includes("使う") || o.includes("はい"))
            act(s, pc.pid, { type: "resolveChoice", option: lifeOpt ?? rbOpt ?? pc.options[0]! })
        } else if (pc.kind === "card" && pc.cardIndices?.length) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else if (pc.kind === "target" && pc.candidates?.length) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else break
    }
    assert(s.players.p1.life === 6, `046-e1(動く): Lv2アタック時ライフ+1 (life=${s.players.p1.life})`)
    assert(eln.cardId === "BS52-046_B", `046転醒(動く): B面へ裏返る (id=${eln.cardId})`)
    assert(countOf(s, "p1") === 1, "046_B(動く): カウント+1")
    assert(s.players.p1.excludedCards.includes("BS52-047"), "046転醒(動く): トラッシュの導魔1枚を除外")
    assert(gwY.cores === 1, `046_B-e1a(動く): 黄の創界神にコア+1 (cores=${gwY.cores})`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "046_B-e1a(動く): BP-10000でBP0破壊")
    finishBattleNoBlock(s, "p1")
    assert(!eln.isRested, "046_B-e2(動く): A面アタック時転醒バトル終了時にLv2回復")
    console.log("  BS52-046 / BS52-046_B OK")
}

// ── 8. BS52-047 ドルイドの魔術師キテラ (Q8230-8231) ──
console.log("=== 8. BS52-047 ドルイドの魔術師キテラ ===")
{
    const s = createGame()
    s.interactiveTargets = true
    placeBurst(s, "p1", "BS52-047")
    const o1 = putSpirit(s, "p2", VANILLA, 1)
    addCount(s, "p1", 1)
    assert(s.pendingChoice?.burstActivate?.cardId === "BS52-047", "047-e1 / Q8230-8231(動く): カウント0→1でバースト発動確認")
    pickOption(s, "p1", 0)
    while (s.pendingChoice) {
        if (s.pendingChoice.kind === "option") pickOption(s, "p1", 0)
        else if (s.pendingChoice.kind === "target") act(s, "p1", { type: "resolveChoice", instanceId: s.pendingChoice.candidates![0]! })
        else break
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === o1.instanceId), "047-e1(動く): 相手スピリット1体をデッキ上へ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS52-047"), "047-e1(動く): 効果発揮後に無償召喚")

    const s2 = createGame()
    const kit = putSpirit(s2, "p1", "BS52-047", 2) // Lv2
    const opp = putSpirit(s2, "p2", VANILLA, 1) // BP1000
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: kit.instanceId }) === null, "047 Lv2アタック")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "047-e2a(動く): Lv2アタック時BP-5000でBP0破壊")
    console.log("  BS52-047 OK")
}

// ── 9. BS52-048 森の魔女エルヴィラ (Q8232) ──
console.log("=== 9. BS52-048 森の魔女エルヴィラ ===")
{
    const s = createGame()
    const elv = putSpirit(s, "p1", "BS52-048", 2) // Lv2
    addCount(s, "p1", 3)
    s.players.p1.trashCards.push("BS52-047", "BS52-047", "BS52-047", "BS52-047")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: elv.instanceId }) === null, "048 Lv2アタック")
    assert(act(s, "p2", { type: "pass" }) !== null, "048-e2 / Q8232(動く): 相手からフラッシュは不可（自分先行）")
    assert(act(s, "p1", { type: "activateAbility", instanceId: elv.instanceId, effectId: "BS52-048-e1" }) === null, "048-e1(動く): フラッシュ導魔4枚除外")
    assert(s.players.p1.excludedCards.length === 4, "048-e1: 導魔4枚除外")
    assert(s.players.p2.life === 4, "048-e1: 相手ライフ-1")
    assert(!elv.isRested, "048-e1: 自身回復")

    // カウント2以下では相手からフラッシュ先行
    const s2 = createGame()
    const elv2 = putSpirit(s2, "p1", "BS52-048", 2)
    addCount(s2, "p1", 2)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: elv2.instanceId }) === null, "048 Lv2アタック(count2)")
    assert(act(s2, "p1", { type: "pass" }) !== null && act(s2, "p2", { type: "pass" }) === null, "048-e2(動かない): カウント2以下は相手からフラッシュ")
    console.log("  BS52-048 OK")
}

// ── 10. BS52-RV004 鎧装獣スコール ──
console.log("=== 10. BS52-RV004 鎧装獣スコール ===")
{
    const s = createGame()
    const sq = putSpirit(s, "p1", "BS52-RV004", 2) // アタック時コア+1で3個(Lv2)→回復
    addCount(s, "p1", 2)
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: sq.instanceId }) === null, "RV004アタック")
    assert(sq.cores === 3, `RV004-e1b(動く): アタック時コア+1 (cores=${sq.cores})`)
    assert(!sq.isRested, "RV004-e3(動く): Lv2到達でアタック時回復")
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSp, { type: "destroy", count: 1 })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sq.instanceId), "RV004-e2(動く): カウント2以上で相手スピリット効果耐性")
    console.log("  BS52-RV004 OK")
}

// ── 11. BS52-RV006 海帝竜騎ヴァン・ソロミュー (Q8257) ──
console.log("=== 11. BS52-RV006 海帝竜騎ヴァン・ソロミュー (Q8257) ===")
{
    // Q8257: トラッシュの青ネクサス回収 → コア0個の青転醒前ネクサス裏返しは消滅＆カウント増加なし
    const s = createGame()
    const nex0 = putNexus(s, "p1", BLUE_REBIRTH_NEXUS, 0)
    s.players.p1.trashCards.push(BLUE_REBIRTH_NEXUS)
    s.players.p1.hand.push("BS52-RV006")
    assert(act(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores: 1 }) === null, "RV006召喚(Q8257)")
    assert(!nexusInstances(s.players.p1).some((x) => x.instanceId === nex0.instanceId) && !s.players.p1.field.spirits.some((x) => x.instanceId === nex0.instanceId), "RV006-e1 / Q8257(動く): コア0の青転醒前ネクサスは裏返って消滅")
    assert(countOf(s, "p1") === 0, "RV006-e1 / Q8257(動かない): 消滅時はカウント増加なし")

    // コア1個以上あれば裏返って残りカウント+1、さらにLv2なら青転醒スピリットアタックでコスト合計6まで破壊
    const s2 = createGame()
    const nex1 = putNexus(s2, "p1", BLUE_REBIRTH_NEXUS, 1)
    s2.players.p1.trashCards.push(BLUE_REBIRTH_NEXUS)
    s2.players.p1.hand.push("BS52-RV006")
    assert(act(s2, "p1", { type: "summon", handIndex: s2.players.p1.hand.length - 1, cores: 4 }) === null, "RV006 Lv2召喚")
    const flippedSp = s2.players.p1.field.spirits.find((x) => x.cardId === "SD55-011_B")
    assert(Boolean(flippedSp), "RV006-e1(動く): コア1個以上の青転醒前ネクサスは裏返ってスピリットとして残る")
    assert(countOf(s2, "p1") === 1, "RV006-e1(動く): 裏返って残りカウント+1")
    putSpirit(s2, "p2", COST4_SPIRIT, 1) // cost 4
    putSpirit(s2, "p2", VANILLA, 1) // cost 1 (計5 <= 6)
    s2.phase = "attack"
    assert(act(s2, "p1", { type: "attack", instanceId: flippedSp!.instanceId }) === null, "青転醒スピリットアタック")
    assert(s2.players.p2.field.spirits.length === 0, `RV006-e2(動く): コスト合計6まで破壊 (残=${s2.players.p2.field.spirits.length})`)
    void nex1
    console.log("  BS52-RV006 OK")
}

// ── 12. BS52-RV008 白晶防壁 (F52A-8, Q25704) ──
console.log("=== 12. BS52-RV008 白晶防壁 (F52A-8 / Q25704) ===")
{
    // F52A-8: 相手効果でライフ2減るとき、手札1枚破棄で1減、2枚破棄で0減
    const s = createGame()
    s.interactiveTargets = true
    s.players.p1.hand.push("BS52-RV008", "BS52-RV008")
    s.players.p2.hand.push(LIFE_CRUSH_2)
    s.turnPlayer = "p2"
    assert(act(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.length - 1, timing: "main" }) === null, "ライフ2減マジック使用")
    assert(s.pendingChoice?.kind === "option", "F52A-8: 1枚目の手札破棄確認が出る")
    assert(s.pendingChoice?.sourceCardId === "BS52-RV008", "F52A-8: sourceCardId が設定されている")
    pickOption(s, "p1", 0) // 1枚目破棄
    assert(s.pendingChoice?.kind === "option", "F52A-8: 2枚目の重ね破棄確認が出る")
    pickOption(s, "p1", 0) // 2枚目破棄
    assert(s.players.p1.life === 5, `F52A-8(動く): 2枚破棄でライフ減少2->0 (life=${s.players.p1.life})`)
    assert(s.players.p1.trashCards.filter((c) => c === "BS52-RV008").length === 2, "F52A-8: 2枚がトラッシュへ")

    // 1枚だけ破棄すれば2->1減
    const s2 = createGame()
    s2.interactiveTargets = true
    s2.players.p1.hand.push("BS52-RV008")
    s2.players.p2.hand.push(LIFE_CRUSH_2)
    s2.turnPlayer = "p2"
    assert(act(s2, "p2", { type: "castMagic", handIndex: s2.players.p2.hand.length - 1, timing: "main" }) === null, "ライフ2減マジック(1枚)")
    pickOption(s2, "p1", 0)
    assert(s2.players.p1.life === 4, `F52A-8(動く): 1枚破棄でライフ減少2->1 (life=${s2.players.p1.life})`)

    // バトルのライフダメージでは手札破棄は誘発しない
    const sBat = createGame()
    sBat.interactiveTargets = true
    sBat.players.p1.hand.push("BS52-RV008")
    const batAtk = putSpirit(sBat, "p2", VANILLA, 1)
    sBat.turnPlayer = "p2"
    sBat.phase = "attack"
    assert(act(sBat, "p2", { type: "attack", instanceId: batAtk.instanceId }) === null, "p2バトルアタック")
    finishBattleNoBlock(sBat, "p2")
    assert(sBat.players.p1.life === 4 && sBat.players.p1.hand.includes("BS52-RV008"), "F52A-8(動かない): バトルのライフダメージでは手札破棄できない")

    // Q25704: 発動前に1点減っていても、カウント1以上でモード2発動後さらに1点は減り、それ以降は減らない
    const s3 = createGame()
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    addCount(s3, "p1", 1)
    // 発動前に1点減少（白晶防壁を手札に入れる前に実行）
    resolveAction(s3, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s3.players.p1.life === 4, "Q25704前提: 発動前に1点減少")
    s3.players.p1.hand.push("BS52-RV008")
    const atk3 = putSpirit(s3, "p2", "BS52-037", 3)
    addCount(s3, "p2", 3) // 白2シンボル
    assert(act(s3, "p2", { type: "attack", instanceId: atk3.instanceId }) === null, "p2 2シンボルアタック")
    assert(act(s3, "p1", { type: "castMagic", handIndex: s3.players.p1.hand.length - 1, timing: "flash" }) === null, "白晶防壁フラッシュ使用")
    finishBattleNoBlock(s3, "p2")
    assert(s3.players.p1.life === 3, `RV008-e2 / Q25704(動く): 発動後2点ダメージが1点に抑えられる(4->3, life=${s3.players.p1.life})`)
    resolveAction(s3, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s3.players.p1.life === 3, "RV008-e2 / Q25704(動く): 同ターンそれ以上は減らない")
    console.log("  BS52-RV008 OK")
}

console.log("=== ALL PART2423 TESTS PASSED ===")
