// smoke パート2078（BSC33 残り13枚：data/cards/BSC33-u04.json）
// 設計参照: docs/design/BSC3233_PLAN_gw.md
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { canBlock } from "../../shared/block"
import { combinedSpiritSymbolColors } from "../../shared/rules/symbols"
import { matchesTarget } from "../../shared/rules/targetFilter"

const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const VANILLA_YELLOW = "BS01-077" // ミケネ（黄・コスト1・BP1000）

// テスト用ダミーカード
const D_YELLOW_GW_1 = "ZTEST2078-YELLOW-GW-1" // 黄1色創界神「プロデューサーリリ風」
const D_YELLOW_GW_2 = "ZTEST2078-YELLOW-GW-2" // 黄1色創界神2「プロデューサーサブ」
const D_MULTI_GW = "ZTEST2078-MULTI-GW" // 赤/黄の多色創界神
const D_PENTAN_SP = "ZTEST2078-PENTAN-SP" // 「ペンタン」黄スピリット
const D_UTAHIME_C3 = "ZTEST2078-UTAHIME-C3" // 詩姫・コスト3・BP3000・グランシエスタ
const D_UTAHIME_C4 = "ZTEST2078-UTAHIME-C4" // 詩姫・コスト4・BP4000
const D_UTAHIME_C5 = "ZTEST2078-UTAHIME-C5" // 詩姫・コスト5・BP5000・シャイニーハーツ
const D_UTAHIME_C6 = "ZTEST2078-UTAHIME-C6" // 詩姫・コスト6・グランシエスタ
const D_SHINISHO_SP = "ZTEST2078-SHINISHO-SP" // 詩姫・神衣装・コスト5
const D_SANDY_BASE = "ZTEST2078-SANDY-BASE" // 「サンディ・Z・レオノーラ」ベース
const D_FUYU_SP = "ZTEST2078-FUYU-SP" // 「冬の装い」・シャイニーハーツ
const D_UTAHIME_REVEAL = "ZTEST2078-UTAHIME-REVEAL" // 召喚時にデッキ上1枚オープンする詩姫
const D_OPP_BP10000 = "ZTEST2078-OPP-BP10000" // BP10000 相手スピリット
const D_OPP_BP12000 = "ZTEST2078-OPP-BP12000" // BP12000 相手スピリット
const D_OPP_ULT = "ZTEST2078-OPP-ULT" // 相手アルティメット
const D_OPP_DESTROY_MAGIC = "ZTEST2078-OPP-DESTROY-MAGIC" // フラッシュ：相手スピリット1体破壊
const D_OPP_VANISH_MAGIC = "ZTEST2078-OPP-VANISH-MAGIC" // フラッシュ：相手スピリット1体のコアすべてリザーブ
const D_OPP_BOUNCE_MAGIC = "ZTEST2078-OPP-BOUNCE-MAGIC" // フラッシュ：相手スピリット1体デッキ下戻し
const D_OPP_DETACH_MAGIC = "ZTEST2078-OPP-DETACH-MAGIC" // フラッシュ：相手の合体スピリットのブレイヴ破壊
const D_MULTI_CARD = "ZTEST2078-MULTI-CARD" // 赤/黄多色スピリット

function mkSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp: number,
    effects: CardData["effects"] = [],
    extra: { team?: string[] } = {},
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [{ level: 1, cores: 1, bp }],
        symbol: [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
        ...(extra.team ? { team: extra.team } : {}),
    }
}

function mkGrandwalker(cardId: string, name: string, colors: CardData["colors"]): CardData {
    return {
        cardId,
        name,
        type: "nexus",
        nexusKind: "grandwalker",
        coreLimit: null,
        colors,
        cost: 2,
        reduction: [],
        family: ["創界神"],
        levels: [
            { level: 1, cores: 0, bp: 0 },
            { level: 2, cores: 3, bp: 0 },
        ],
        symbol: ["god"],
        flash: false,
        rarity: "CP",
        limited: false,
        effect: "",
        oracle: { targets: [{ cardType: "spirit", family: "詩姫" }], limit: null },
        effects: [],
    }
}

CARD_DB.set(D_YELLOW_GW_1, mkGrandwalker(D_YELLOW_GW_1, "テストプロデューサー1", ["yellow"]))
CARD_DB.set(D_YELLOW_GW_2, mkGrandwalker(D_YELLOW_GW_2, "テストプロデューサー2", ["yellow"]))
CARD_DB.set(D_MULTI_GW, mkGrandwalker(D_MULTI_GW, "テスト多色創界神", ["red", "yellow"]))
CARD_DB.set(D_PENTAN_SP, mkSpirit(D_PENTAN_SP, "テストペンタン", ["yellow"], 3, ["歌鳥"], 3000))
CARD_DB.set(D_UTAHIME_C3, mkSpirit(D_UTAHIME_C3, "テスト詩姫C3", ["yellow"], 3, ["詩姫"], 3000, [], { team: ["グランシエスタ"] }))
CARD_DB.set(D_UTAHIME_C4, mkSpirit(D_UTAHIME_C4, "テスト詩姫C4", ["yellow"], 4, ["詩姫"], 4000))
CARD_DB.set(D_UTAHIME_C5, mkSpirit(D_UTAHIME_C5, "テスト詩姫C5", ["yellow"], 5, ["詩姫"], 5000, [], { team: ["シャイニーハーツ"] }))
CARD_DB.set(D_UTAHIME_C6, mkSpirit(D_UTAHIME_C6, "テスト詩姫C6", ["yellow"], 6, ["詩姫"], 6000, [], { team: ["グランシエスタ"] }))
CARD_DB.set(D_SHINISHO_SP, mkSpirit(D_SHINISHO_SP, "テスト神衣装", ["yellow"], 5, ["詩姫", "神衣装"], 5000))
CARD_DB.set(D_SANDY_BASE, mkSpirit(D_SANDY_BASE, "［テスト］サンディ・Z・レオノーラ", ["yellow"], 5, ["詩姫"], 5000, [], { team: ["グランシエスタ"] }))
CARD_DB.set(D_FUYU_SP, mkSpirit(D_FUYU_SP, "［冬の装い］テスト詩姫", ["yellow"], 3, ["詩姫"], 3000, [], { team: ["シャイニーハーツ"] }))
CARD_DB.set(
    D_UTAHIME_REVEAL,
    mkSpirit(D_UTAHIME_REVEAL, "テスト詩姫オープン", ["yellow"], 2, ["詩姫"], 2000, [
        {
            id: `${D_UTAHIME_REVEAL}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: {
                type: "sequence",
                actions: [
                    { type: "revealOpen", count: 1 },
                    { type: "moveCards", from: "revealed", dest: "deckBottom", count: "all" },
                ],
            },
        },
    ]),
)
CARD_DB.set(D_OPP_BP10000, mkSpirit(D_OPP_BP10000, "テストBP10000", ["red"], 5, ["地竜"], 10000))
CARD_DB.set(D_OPP_BP12000, mkSpirit(D_OPP_BP12000, "テストBP12000", ["red"], 6, ["地竜"], 12000))
CARD_DB.set(D_OPP_ULT, {
    cardId: D_OPP_ULT,
    name: "テスト相手アルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 6,
    reduction: [],
    family: ["新生"],
    levels: [{ level: 3, cores: 1, bp: 10000 }],
    symbol: ["ultimate"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
CARD_DB.set(D_OPP_DESTROY_MAGIC, {
    cardId: D_OPP_DESTROY_MAGIC,
    name: "テスト破壊マジック",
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
    effects: [
        {
            id: `${D_OPP_DESTROY_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "destroy", count: 1 },
        },
    ],
})
CARD_DB.set(D_OPP_VANISH_MAGIC, {
    cardId: D_OPP_VANISH_MAGIC,
    name: "テスト消滅マジック",
    type: "magic",
    colors: ["purple"],
    cost: 1,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${D_OPP_VANISH_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: "all" },
        },
    ],
})
CARD_DB.set(D_OPP_BOUNCE_MAGIC, {
    cardId: D_OPP_BOUNCE_MAGIC,
    name: "テストバウンスマジック",
    type: "magic",
    colors: ["white"],
    cost: 1,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [
        {
            id: `${D_OPP_BOUNCE_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "return", to: "deckBottom", count: 1 },
        },
    ],
})
CARD_DB.set(D_OPP_DETACH_MAGIC, {
    cardId: D_OPP_DETACH_MAGIC,
    name: "テストブレイヴ破壊マジック",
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
    effects: [
        {
            id: `${D_OPP_DETACH_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "destroyBrave" },
        },
    ],
})
CARD_DB.set(D_MULTI_CARD, mkSpirit(D_MULTI_CARD, "テスト赤黄多色", ["red", "yellow"], 3, ["詩姫"], 3000))

function setup(
    opts: {
        phase?: "main" | "attack"
        turn?: PlayerId
        p1Reserve?: number
        p2Reserve?: number
        interactive?: boolean
    } = {},
): GameState {
    const s = createGame("r1", { p1: "p1", p2: "p2" }, { p1: "yellow", p2: "red" })
    s.turnPlayer = opts.turn ?? "p1"
    s.phase = opts.phase ?? "main"
    s.turn = 3
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array(20).fill(VANILLA_YELLOW)
    s.players.p2.deck = Array(20).fill(VANILLA_RED)
    s.players.p1.reserve = opts.p1Reserve ?? 15
    s.players.p2.reserve = opts.p2Reserve ?? 15
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p2.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.grandwalkers = []
    s.players.p2.field.grandwalkers = []
    s.players.p1.soulCore = null
    s.players.p2.soulCore = null
    if (opts.interactive) s.interactiveTargets = true
    return s
}

function addSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    return inst
}

function addUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    return inst
}

function addGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    return inst
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `action ${action.type} failed: ${err ?? ""}`)
}

function openAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    const defender: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    s.phase = "attack"
    s.turnPlayer = attackerPid
    act(s, attackerPid, { type: "attack", instanceId: attackerId })
    if (s.battle && s.isFlashTiming && s.priorityPlayer === defender) {
        act(s, defender, { type: "pass" })
    }
}

// =====================================================================
// 1. BSC33-041 ［冬の装い］ペンタンコートのラクェル
// =====================================================================
{
    // 動1: 召喚時に自身疲労→次の自スタートまで相手効果耐性
    const s = setup({ phase: "main" })
    s.players.p1.hand.push("BSC33-041")
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    const rakuel = s.players.p1.field.spirits.find((x) => x.cardId === "BSC33-041")!
    assert(rakuel.isRested, "BSC33-041-e1: 召喚時に自身疲労")
    // 相手ターンに破壊マジックを使ってもラクェルは対象にできず、別のスピリットだけが破壊される
    const otherSp = addSpirit(s, "p1", VANILLA_YELLOW, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const p2Att = addSpirit(s, "p2", VANILLA_RED, 1)
    s.players.p2.hand.push(D_OPP_DESTROY_MAGIC)
    act(s, "p2", { type: "attack", instanceId: p2Att.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === rakuel.instanceId), "BSC33-041-e1: 相手効果を受けない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === otherSp.instanceId), "BSC33-041-e1: 耐性のない別スピリットは破壊される")

    // 動2: e2 黄1色創界神2つから合計3コア支払い→ペンタン回復
    const s2 = setup({ phase: "main" })
    const r2 = addSpirit(s2, "p1", "BSC33-041", 3) // Lv2
    const gw1 = addGw(s2, "p1", D_YELLOW_GW_1, 2)
    const gw2 = addGw(s2, "p1", D_YELLOW_GW_2, 1)
    const pentan = addSpirit(s2, "p1", D_PENTAN_SP, 1, true)
    const att = addSpirit(s2, "p1", VANILLA_YELLOW, 1)
    openAttackFlash(s2, "p1", att.instanceId)
    act(s2, "p1", { type: "activateAbility", instanceId: r2.instanceId, effectId: "BSC33-041-e2" })
    assert(!pentan.isRested, "BSC33-041-e2: 黄1色創界神2つから合計3コア支払い→ペンタン回復")
    assert(gw1.cores + gw2.cores === 0, "BSC33-041-e2: コア3個消費")

    // 不動2: Lv1では e2 不可
    const s3 = setup({ phase: "attack" })
    const r3 = addSpirit(s3, "p1", "BSC33-041", 1) // Lv1
    addGw(s3, "p1", D_YELLOW_GW_1, 3)
    addSpirit(s3, "p1", D_PENTAN_SP, 1, true)
    const att3 = addSpirit(s3, "p1", VANILLA_YELLOW, 1)
    openAttackFlash(s3, "p1", att3.instanceId)
    const errLv1 = handleAction(s3, "p1", { type: "activateAbility", instanceId: r3.instanceId, effectId: "BSC33-041-e2" })
    assert(errLv1 !== null, "BSC33-041-e2: Lv1では起動不可")
}

// =====================================================================
// 2. BSC33-045 ［学園の熾天使］ラムディエル
// =====================================================================
{
    const s = setup({ phase: "main" })
    s.players.p1.hand.push("BSC33-045")
    const beforeHand = s.players.p1.hand.length
    act(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) // Lv2
    assert(s.players.p1.hand.length === beforeHand, "BSC33-045-e2: 召喚時1ドロー（手札-1+1）")
    const ram = s.players.p1.field.spirits.find((x) => x.cardId === "BSC33-045")!
    assert(matchesTarget(s, "p1", ram, { team: "シャイニーハーツ" }), "BSC33-045-e1: 全チーム一致（シャイニーハーツ）")
    assert(matchesTarget(s, "p1", ram, { team: "グランシエスタ" }), "BSC33-045-e1: 全チーム一致（グランシエスタ）")

    const gw = addGw(s, "p1", D_YELLOW_GW_1, 3)
    addSpirit(s, "p2", D_OPP_BP10000, 1)
    addSpirit(s, "p2", D_OPP_BP12000, 1)
    const att = addSpirit(s, "p1", VANILLA_YELLOW, 1)
    openAttackFlash(s, "p1", att.instanceId)
    act(s, "p1", { type: "activateAbility", instanceId: ram.instanceId, effectId: "BSC33-045-e3" })
    assert(gw.cores === 2, "BSC33-045-e3: 創界神コア1個消費")

    // BP10000単体ならBP0破壊
    const s2 = setup({ phase: "attack" })
    const ram2 = addSpirit(s2, "p1", "BSC33-045", 2)
    addGw(s2, "p1", D_YELLOW_GW_1, 2)
    addSpirit(s2, "p2", D_OPP_BP10000, 1)
    const att2 = addSpirit(s2, "p1", VANILLA_YELLOW, 1)
    openAttackFlash(s2, "p1", att2.instanceId)
    act(s2, "p1", { type: "activateAbility", instanceId: ram2.instanceId, effectId: "BSC33-045-e3" })
    assert(s2.players.p2.field.spirits.length === 0, "BSC33-045-e3: BP-10000でBP0破壊")
    // 同一ターン2回目は不可
    addSpirit(s2, "p2", D_OPP_BP10000, 1)
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: ram2.instanceId, effectId: "BSC33-045-e3" })
    assert(err2 !== null, "BSC33-045-e3: ターン2回目は起動不可")
}

// =====================================================================
// 3. BSC33-046 ［学園の熾天使］エアリフェル
// =====================================================================
{
    const s = setup({ phase: "attack" })
    const aeri = addSpirit(s, "p1", "BSC33-046", 2) // Lv2
    assert(matchesTarget(s, "p1", aeri, { team: "レジェンドール" }), "BSC33-046-e1: 全チーム一致")
    addGw(s, "p1", D_YELLOW_GW_1, 1)
    const blocker = addSpirit(s, "p2", VANILLA_RED, 1)
    act(s, "p1", { type: "attack", instanceId: aeri.instanceId })
    assert(s.priorityPlayer === "p1", "BSC33-046-e2: 自アタックステップで自分が先にフラッシュ（Q12290）")
    assert(!aeri.isRested, "BSC33-046-e3b: 黄1色創界神ありでターン1回回復")
    assert(canBlock(s, "p2", blocker, "p1", aeri) !== null, "BSC33-046-e3a: バトル中ブロックされない")

    // 不動: 黄1色創界神なし（多色のみ）ではアンブロも回復も不発
    const s2 = setup({ phase: "attack" })
    const aeri2 = addSpirit(s2, "p1", "BSC33-046", 2)
    addGw(s2, "p1", D_MULTI_GW, 1)
    const blocker2 = addSpirit(s2, "p2", VANILLA_RED, 1)
    act(s2, "p1", { type: "attack", instanceId: aeri2.instanceId })
    assert(aeri2.isRested, "BSC33-046-e3b: 多色創界神のみでは回復不発")
    assert(canBlock(s2, "p2", blocker2, "p1", aeri2) === null, "BSC33-046-e3a: 多色創界神のみではアンブロ不発")
}

// =====================================================================
// 4. BSC33-048 ［学園の熾天使］ミレディエル
// =====================================================================
{
    // 動1: e2 ゲーム中1回（同名別個体でも不可）、e3 ライフ/創界神1コアボイドでバウンス＋回復（対話あり）
    const s = setup({ phase: "attack", interactive: true })
    const m1 = addSpirit(s, "p1", "BSC33-048", 3) // Lv2
    const m2 = addSpirit(s, "p1", "BSC33-048", 1) // 同名2体目
    const gw = addGw(s, "p1", D_YELLOW_GW_1, 2)
    const opp = addSpirit(s, "p2", VANILLA_RED, 1)
    assert(matchesTarget(s, "p1", m1, { team: "トワイライトゴシック" }), "BSC33-048-e1: 全チーム一致")
    act(s, "p1", { type: "attack", instanceId: m1.instanceId })
    // 対話待ち: e2（強制・モード選択）と e3（任意）が並ぶ。解決順で答えていく
    let guard = 0
    while (s.pendingChoice && guard++ < 15) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            // 「発動する」があれば承認、創界神に関する選択肢があればそれを優先
            const yesOpt = opts.find((o) => o.includes("発動") || o.includes("使う") || o.includes("はい"))
            const gwOpt = opts.find((o) => o.includes("創界神"))
            const chosen = yesOpt ?? gwOpt ?? opts[0]!
            act(s, pc.pid, { type: "resolveChoice", option: chosen })
        } else if (pc.kind === "target") {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(gw.cores === 3, `BSC33-048: 創界神2+2-1=3（実測 ${gw.cores}）`)
    assert(!m1.isRested, "BSC33-048-e3: 自身回復")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA_RED), "BSC33-048-e3: 相手スピリット1体手札戻し")
    void opp

    // バトルを終わらせて同名2体目 m2 でアタック → e2 はゲーム中1回のため不発（Q12294）
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    const lifeBefore = s.players.p1.life
    const gwBefore = gw.cores
    act(s, "p1", { type: "attack", instanceId: m2.instanceId })
    assert(s.players.p1.life === lifeBefore && gw.cores === gwBefore, "BSC33-048-e2: 同名別個体の2回目は不発（Q12294）")
}

// =====================================================================
// 5. BSC33-049 ウィンディスケートシューズ
// =====================================================================
{
    const s = setup({ phase: "main" })
    const gw = addGw(s, "p1", D_YELLOW_GW_1, 2)
    const host = addSpirit(s, "p1", D_UTAHIME_C4, 1) // コスト4
    s.players.p1.hand.push("BSC33-049")
    act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(gw.cores === 3, "BSC33-049-e1: 召喚時プロデューサー創界神+1コア")

    const oppSp = addSpirit(s, "p2", VANILLA_RED, 1)
    const oppUlt = addUlt(s, "p2", D_OPP_ULT, 1)
    s.players.p2.hand.push(D_OPP_DETACH_MAGIC)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(gw.cores === 1, "BSC33-049-e2: 合体アタック時に2コア支払い")
    assert(canBlock(s, "p2", oppSp, "p1", host) !== null, "BSC33-049-e2: 相手スピリットからブロックされない")
    assert(canBlock(s, "p2", oppUlt, "p1", host) === null, "BSC33-049-e2: 相手アルティメットはブロック可能")

    // Q20974: フラッシュでブレイヴを破壊するとブロック可能に戻る
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.combinedBraves.length === 0, "BSC33-049: ブレイヴ破壊完了")
    assert(canBlock(s, "p2", oppSp, "p1", host) === null, "BSC33-049-e2: ブレイヴ離脱でブロック可能に戻る（Q20974）")
}

// =====================================================================
// 6. BSC33-050 お願い絵馬
// =====================================================================
{
    const s = setup({ phase: "main" })
    const gw = addGw(s, "p1", D_YELLOW_GW_1, 0)
    const host = addSpirit(s, "p1", D_UTAHIME_C4, 1)
    s.players.p1.hand.push("BSC33-050")
    act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(gw.cores === 1, "BSC33-050-e1: 召喚時プロデューサー創界神+1コア")

    // 合体アタック時：デッキトップが黄1色なら手札回収
    s.players.p1.deck.unshift(D_UTAHIME_C3)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.players.p1.hand.includes(D_UTAHIME_C3), "BSC33-050-e2a: 黄1色カードを手札に加える")

    // 合体破壊時：デッキトップが多色（赤/黄）なら手札に加えずデッキ下
    s.players.p1.deck.unshift(D_MULTI_CARD)
    s.players.p2.hand.push(D_OPP_DESTROY_MAGIC)
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p1.hand.includes(D_MULTI_CARD), "BSC33-050-e2b: 多色カードは手札に加えずデッキ下")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === D_MULTI_CARD, "BSC33-050-e2b: 残ったカードはデッキ下")
}

// =====================================================================
// 7. BSC33-051 暴走ソリ
// =====================================================================
{
    const s = setup({ phase: "main" })
    const gw = addGw(s, "p1", D_YELLOW_GW_1, 0)
    const host = addSpirit(s, "p1", D_UTAHIME_C3, 1) // 詩姫＆コスト3
    s.players.p1.hand.push("BSC33-051")
    act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(gw.cores === 1, "BSC33-051-e1: 召喚時プロデューサー創界神+1コア")

    // ブロックされたら相手スピリットをデッキ下へ
    const oppSp = addSpirit(s, "p2", VANILLA_RED, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: host.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "block", instanceId: oppSp.instanceId })
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA_RED, "BSC33-051-e2a: ブロックした相手スピリットをデッキ下戻し")

    // ブロックされなかったらターン1回回復
    const s2 = setup({ phase: "main" })
    const host2 = addSpirit(s2, "p1", D_UTAHIME_C3, 1)
    s2.players.p1.hand.push("BSC33-051")
    act(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId })
    s2.phase = "attack"
    act(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    assert(!host2.isRested, "BSC33-051-e2b: ブロックされなかったときターン1回回復")
    // 2回目は回復しない
    act(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    assert(host2.isRested, "BSC33-051-e2b: 同一ターン2回目は回復しない")
}

// =====================================================================
// 8. BSC33-053 みんなで作ったかまくら
// =====================================================================
{
    const s = setup({ phase: "main" })
    s.players.p1.hand.push("BSC33-053", D_UTAHIME_C3, D_UTAHIME_C4)
    act(s, "p1", { type: "setNexus", handIndex: 0, cores: 1 }) // Lv2
    assert(s.players.p1.field.spirits.some((x) => x.cardId === D_UTAHIME_C3), "BSC33-053-e1: 配置時にコスト3以下詩姫を1コスト召喚")
    assert(s.players.p1.hand.includes(D_UTAHIME_C4), "BSC33-053-e1: コスト4は対象外")

    // Lv2 相手アタックステップフラッシュ：相手のプロデューサー創界神コア1個ボイド→自詩姫回復
    const kama = s.players.p1.field.nexuses.find((x) => x.cardId === "BSC33-053")!
    const ownUta = s.players.p1.field.spirits.find((x) => x.cardId === D_UTAHIME_C3)!
    ownUta.isRested = true
    const oppGw = addGw(s, "p2", D_YELLOW_GW_1, 2)
    const p2Att = addSpirit(s, "p2", VANILLA_RED, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    act(s, "p2", { type: "attack", instanceId: p2Att.instanceId })
    act(s, "p1", { type: "activateAbility", instanceId: kama.instanceId, effectId: "BSC33-053-e2" })
    assert(oppGw.cores === 1, "BSC33-053-e2: 相手のプロデューサー創界神からもコア1個ボイド送り")
    assert(!ownUta.isRested, "BSC33-053-e2: 自詩姫1体回復")
}

// =====================================================================
// 9. BSC33-055 学園神話
// =====================================================================
{
    // e1a: 自詩姫スピリット効果でオープン→手札回収
    const s = setup({ phase: "main" })
    s.players.p1.deck.unshift("BSC33-055")
    s.players.p1.hand.push(D_UTAHIME_REVEAL)
    act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes("BSC33-055"), "BSC33-055-e1a: 自詩姫効果オープンで手札回収")

    // e1b: 自プロデューサー創界神の《神託》でトラッシュに置かれたとき→手札回収
    const s2 = setup({ phase: "main" })
    s2.players.p1.deck.unshift("BSC33-055")
    s2.players.p1.hand.push(D_YELLOW_GW_1)
    act(s2, "p1", { type: "setNexus", handIndex: 0 })
    assert(s2.players.p1.hand.includes("BSC33-055"), "BSC33-055-e1b: 自プロデューサー創界神《神託》破棄で手札回収")

    // e2: フラッシュで詩姫回復＋プロデューサー1つから10コアボイド→黄シンボル5つ固定→フィールド置き
    const s3 = setup({ phase: "attack" })
    const gw = addGw(s3, "p1", D_YELLOW_GW_1, 10)
    const uta = addSpirit(s3, "p1", D_UTAHIME_C3, 1, true)
    const att = addSpirit(s3, "p1", VANILLA_YELLOW, 1)
    s3.players.p1.hand.push("BSC33-055")
    openAttackFlash(s3, "p1", att.instanceId)
    act(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!uta.isRested, "BSC33-055-e2: 自詩姫1体回復")
    assert(gw.cores === 0, "BSC33-055-e2: プロデューサー1つから10コア支払い")
    const syms = combinedSpiritSymbolColors(s3, "p1", uta)
    assert(syms.length === 5 && syms.every((c) => c === "yellow"), `BSC33-055-e2: 黄シンボル5つ固定（実測 ${syms.join(",")}）`)
    assert(s3.players.p1.field.magics.some((m) => m.cardId === "BSC33-055"), "BSC33-055-e2: 使用後フィールドに置く")
}

// =====================================================================
// 10. BSC33-CP01 プロデューサーアレックス
// =====================================================================
{
    const s = setup({ phase: "main" })
    // デッキ上にグランシエスタ1枚・詩姫コスト5を1枚・関係ないカード1枚
    s.players.p1.deck.unshift(D_UTAHIME_C3, D_UTAHIME_C5, VANILLA_RED)
    s.players.p1.hand.push("BSC33-CP01")
    act(s, "p1", { type: "setNexus", handIndex: 0 })
    const alex = s.players.p1.field.grandwalkers.find((x) => x.cardId === "BSC33-CP01")!
    assert(alex.cores === 2, `BSC33-CP01: 配置時神託で2コア（実測 ${alex.cores}）`)

    // 【神技：2】で手札のコスト5以下グランシエスタを1コスト召喚（《神託》は発揮されない）
    alex.cores = 6 // Lv2
    s.players.p1.hand.push(D_UTAHIME_C3, D_UTAHIME_C6)
    const shin = addSpirit(s, "p1", D_SHINISHO_SP, 1)
    const oppBlocker = addSpirit(s, "p2", VANILLA_RED, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: shin.instanceId })
    // Lv2【神域】e2a: 神衣装はブロックされない
    assert(canBlock(s, "p2", oppBlocker, "p1", shin) !== null, "BSC33-CP01-e2a: 神衣装はブロックされない")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "activateAbility", instanceId: alex.instanceId, effectId: "BSC33-CP01-e1" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === D_UTAHIME_C3), "BSC33-CP01-e1: コスト5以下グランシエスタ1コスト召喚")
    assert(alex.cores === 4, `BSC33-CP01-e1: 2コア消費し《神託》不発で残り4コア（実測 ${alex.cores}）`)

    // Lv2【神域】e2b: 相手の効果で破壊・バウンスされるとき手札に戻る（Q23683）
    alex.cores = 6
    s.players.p2.hand.push(D_OPP_DESTROY_MAGIC)
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.hand.includes(D_SHINISHO_SP), "BSC33-CP01-e2b: 相手効果破壊で手札に戻る")

    // バウンスでも手札に戻る（神衣装だけ残して確実に対象にする）
    s.players.p1.field.spirits = []
    addSpirit(s, "p1", D_SHINISHO_SP, 1)
    s.players.p1.hand = s.players.p1.hand.filter((id) => id !== D_SHINISHO_SP)
    s.players.p2.hand.push(D_OPP_BOUNCE_MAGIC)
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.hand.includes(D_SHINISHO_SP), "BSC33-CP01-e2b: 相手効果デッキ下戻しで手札に戻る")
}

// =====================================================================
// 11. BSC33-RV002 ディーバメドレー
// =====================================================================
{
    // モード1: 相手スピリット1体デッキ下＋フィールド置き
    const s = setup({ phase: "attack", interactive: true })
    addSpirit(s, "p2", VANILLA_RED, 1)
    const att = addSpirit(s, "p1", VANILLA_YELLOW, 1)
    s.players.p1.hand.push("BSC33-RV002")
    openAttackFlash(s, "p1", att.instanceId)
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    let g1 = 0
    while (s.pendingChoice && g1++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            const chosen = opts.find((o) => o.includes("スピリット") || o.includes("置く") || o.includes("はい")) ?? opts[0]!
            act(s, pc.pid, { type: "resolveChoice", option: chosen })
        } else if (pc.kind === "target") {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA_RED, "BSC33-RV002: 相手スピリット1体デッキ下")
    assert(s.players.p1.field.magics.some((m) => m.cardId === "BSC33-RV002"), "BSC33-RV002: フィールド置き")

    // モード2: このマジックのコストでトラッシュに置いたコア2個をボイドへ→相手アルティメット1体デッキ下（Q26217）
    const s2 = setup({ phase: "attack", interactive: true })
    addUlt(s2, "p2", D_OPP_ULT, 1)
    const att2 = addSpirit(s2, "p1", VANILLA_YELLOW, 1)
    s2.players.p1.hand.push("BSC33-RV002")
    s2.players.p1.trashCores = 0
    openAttackFlash(s2, "p1", att2.instanceId)
    act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    let g2 = 0
    while (s2.pendingChoice && g2++ < 10) {
        const pc = s2.pendingChoice
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            const chosen = opts.find((o) => o.includes("アルティメット") || o.includes("置く") || o.includes("はい")) ?? opts[0]!
            act(s2, pc.pid, { type: "resolveChoice", option: chosen })
        } else if (pc.kind === "target") {
            act(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            act(s2, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(s2.players.p2.field.ultimates.length === 0 && s2.players.p2.deck[s2.players.p2.deck.length - 1] === D_OPP_ULT, "BSC33-RV002: 支払いコア使用で相手アルティメット1体デッキ下（Q26217）")
}

// =====================================================================
// 12. BSC33-X01 ［冬の装い］レイ・オーバ
// =====================================================================
{
    // e1: 相手による自スピリット消滅後にバースト発動→手札のシャイニーハーツ2枚無償召喚→自身無償召喚
    const s = setup({ phase: "attack", turn: "p2" })
    s.players.p1.burst = "BSC33-X01"
    s.players.p1.burstSet = true
    s.players.p1.hand.push(D_UTAHIME_C5, D_FUYU_SP)
    addSpirit(s, "p1", VANILLA_YELLOW, 1)
    const p2Att = addSpirit(s, "p2", VANILLA_RED, 1)
    s.players.p2.hand.push(D_OPP_VANISH_MAGIC)
    act(s, "p2", { type: "attack", instanceId: p2Att.instanceId })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BSC33-X01"), "BSC33-X01-e1: 消滅後バーストで自身無償召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === D_UTAHIME_C5), "BSC33-X01-e1: 手札のシャイニーハーツ1枚目無償召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === D_FUYU_SP), "BSC33-X01-e1: 手札のシャイニーハーツ2枚目無償召喚")

    // e2: Lv2フラッシュで黄創界神1コアトラッシュ→「冬の装い」自スピリット回復
    const ray = s.players.p1.field.spirits.find((x) => x.cardId === "BSC33-X01")!
    ray.cores = 2 // Lv2
    const gw = addGw(s, "p1", D_MULTI_GW, 2) // 「黄の創界神」なので多色も可
    const fuyu = s.players.p1.field.spirits.find((x) => x.cardId === D_FUYU_SP)!
    fuyu.isRested = true
    const trashBefore = s.players.p1.trashCores
    act(s, "p1", { type: "activateAbility", instanceId: ray.instanceId, effectId: "BSC33-X01-e2" })
    assert(gw.cores === 1 && s.players.p1.trashCores === trashBefore + 1, "BSC33-X01-e2: 黄創界神1コアをトラッシュへ")
    assert(!fuyu.isRested, "BSC33-X01-e2: 「冬の装い」自スピリット1体回復")
}

// =====================================================================
// 13. BSC33-X06 ［雷神乙女］サンディ・Z・レオノーラ
// =====================================================================
{
    // e1: 自ターンメインフラッシュで自創界神1コアをスピリットへ置いて《神煌臨》
    // （D_YELLOW_GW_1 の《神託》が詩姫の煌臨で+1するため、コアは 2-1+1=2、スピリットは 1+1=2）
    const s = setup({ phase: "main" })
    const base = addSpirit(s, "p1", D_SANDY_BASE, 1)
    const gw = addGw(s, "p1", D_YELLOW_GW_1, 2)
    s.players.p1.hand.push("BSC33-X06", D_UTAHIME_C3)
    act(s, "p1", {
        type: "kourin",
        handIndex: 0,
        targetInstanceId: base.instanceId,
    })
    assert(base.cardId === "BSC33-X06" && base.cores === 2 && gw.cores === 2, `BSC33-X06-e1: 《神煌臨》で創界神1コアをスピリットへ＋神託+1 (cardId=${base.cardId}, gw=${gw.cores}, base=${base.cores})`)

    // e2: アタック時→バトル終了時に手札のグランシエスタを煌臨元追加で回復＋ライフ3以下で相手ライフ1点リザーブへ
    s.players.p1.life = 3
    s.players.p2.life = 5
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: base.instanceId })
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    act(s, "p2", { type: "takeLife" })
    assert(!base.isRested, "BSC33-X06-e2: バトル終了時に煌臨元追加で自身回復")
    assert((base.kourinOrigins ?? []).includes(D_UTAHIME_C3), "BSC33-X06-e2: 手札のグランシエスタを煌臨元追加")
    assert(s.players.p2.life === 3, `BSC33-X06-e2: アタック1点＋バトル終了時1点で相手ライフ3（実測 ${s.players.p2.life}）`)

    // Q12317: 煌臨元追加しなくてもライフ3以下なら相手ライフ1点減る
    const s2 = setup({ phase: "attack" })
    const sandy2 = addSpirit(s2, "p1", "BSC33-X06", 1)
    s2.players.p1.life = 3
    s2.players.p2.life = 5
    act(s2, "p1", { type: "attack", instanceId: sandy2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "pass" })
    act(s2, "p2", { type: "takeLife" })
    assert(sandy2.isRested, "BSC33-X06-e2: 手札なし時は回復しない")
    assert(s2.players.p2.life === 3, "BSC33-X06-e2: 煌臨元追加しなくてもライフ3以下なら相手ライフ-1（Q12317）")
}

summary()
