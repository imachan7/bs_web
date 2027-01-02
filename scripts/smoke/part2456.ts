// smoke パート2456（BS54 u12：BS54-016/046/TCP02/TCP03/X01/X02・F54B-6 costNotIn・【大追撃】・F54C-9 addCount/spendCount・placeCoresOrGrandwalker spread・destroyGrandwalker filter:null）
import {
    act,
    assert,
    createGame as rawCreateGame,
    putOnField,
    resolveAction,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { handleAction } from "../../server/src/logic/GameEngine"
import { addCount, countOf, spendCount } from "../../server/src/logic/count"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { effectiveBp, instanceSymbolCount } from "../../shared/rules"
import { cardNameContains } from "../../shared/rules/targetFilter"
import type { CardData } from "../../server/src/type"

const C016 = "BS54-016"
const C016_B = "BS54-016_B"
const C046 = "BS54-046"
const C046_B = "BS54-046_B"
const CTCP02 = "BS54-TCP02"
const CTCP02_B = "BS54-TCP02_B"
const CTCP03 = "BS54-TCP03"
const CTCP03_B = "BS54-TCP03_B"
const CX01 = "BS54-X01"
const CX02 = "BS54-X02"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const DECK: Record<string, number> = { [VANILLA]: 40 }

// テスト用架空カード（必須欄を本物どおり揃える）
const T_RYUKISHI_C4 = "TEST-P2456-RK-C4"
const T_RYUKISHI_C5 = "TEST-P2456-RK-C5"
const T_RYUKISHI_C6 = "TEST-P2456-RK-C6"
const T_KAKUJIN = "TEST-P2456-KAKUJIN"
const T_NON_KAKUJIN = "TEST-P2456-NON-KAKUJIN"
const T_GREEN_SP = "TEST-P2456-GREEN-SP"
const T_YELLOW_SP = "TEST-P2456-YELLOW-SP"
const T_YELLOW_KIGEN = "TEST-P2456-Y-KIGEN"
const T_MULTI_KIGEN = "TEST-P2456-MULTI-KIGEN"
const T_DEMETER_GW = "TEST-P2456-DEMETER-GW"
const T_OTHER_GW = "TEST-P2456-OTHER-GW"
const T_DRAGNO = "TEST-P2456-DRAGNO"
const T_BP15000 = "TEST-P2456-BP15000"
const T_ULT16000 = "TEST-P2456-ULT16000"
const T_DESTROY_MAGIC = "TEST-P2456-DESTROY-MAGIC"
const T_CORE_IMMUNE_NX = "TEST-P2456-CORE-IMMUNE-NX"
const T_COUNT_SPY = "TEST-P2456-COUNT-SPY"

function registerTestCards(): void {
    const mkSpirit = (
        cardId: string,
        name: string,
        colors: CardData["colors"],
        cost: number,
        family: string[],
        bp: number,
        effects: CardData["effects"] = [],
    ): CardData => ({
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
    })

    // 召喚時効果持ち竜騎士（召喚時効果不発の検査も兼ねる）
    const summonDraw: CardData["effects"] = [
        {
            id: "summon-draw",
            kind: "triggered",
            trigger: "onSummon",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ]

    CARD_DB.set(T_RYUKISHI_C4, mkSpirit(T_RYUKISHI_C4, "竜騎士C4", ["purple"], 4, ["起幻", "竜騎士"], 4000, summonDraw))
    CARD_DB.set(T_RYUKISHI_C5, mkSpirit(T_RYUKISHI_C5, "竜騎士C5", ["purple"], 5, ["起幻", "竜騎士"], 5000, summonDraw))
    CARD_DB.set(T_RYUKISHI_C6, mkSpirit(T_RYUKISHI_C6, "竜騎士C6", ["purple"], 6, ["起幻", "竜騎士"], 6000, summonDraw))
    CARD_DB.set(T_KAKUJIN, mkSpirit(T_KAKUJIN, "殻人テスト", ["green"], 3, ["殻人"], 3000))
    CARD_DB.set(T_NON_KAKUJIN, mkSpirit(T_NON_KAKUJIN, "非殻人テスト", ["green"], 3, ["剣獣"], 3000))
    CARD_DB.set(T_GREEN_SP, mkSpirit(T_GREEN_SP, "緑スピリット", ["green"], 1, ["殻人"], 2000))
    CARD_DB.set(T_YELLOW_SP, mkSpirit(T_YELLOW_SP, "黄スピリット", ["yellow"], 1, ["導魔"], 2000))
    CARD_DB.set(T_YELLOW_KIGEN, mkSpirit(T_YELLOW_KIGEN, "黄起幻テスト", ["yellow"], 3, ["起幻", "想獣"], 3000))
    CARD_DB.set(T_MULTI_KIGEN, mkSpirit(T_MULTI_KIGEN, "混色起幻テスト", ["yellow", "red"], 3, ["起幻", "想獣"], 3000))
    CARD_DB.set(T_DRAGNO, mkSpirit(T_DRAGNO, "ドラグノテスト", ["red"], 2, ["ドラグノ"], 2000))
    CARD_DB.set(T_BP15000, mkSpirit(T_BP15000, "BP15000テスト", ["red"], 6, ["古竜"], 15000))
    CARD_DB.set(T_ULT16000, {
        cardId: T_ULT16000,
        name: "アルティメット16000",
        type: "ultimate",
        colors: ["red"],
        cost: 6,
        reduction: [],
        family: ["新生"],
        levels: [{ level: 3, cores: 1, bp: 16000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(T_DEMETER_GW, {
        cardId: T_DEMETER_GW,
        name: "創界神デメテール",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit", color: "yellow" }], limit: null },
        coreLimit: null,
        colors: ["yellow"],
        cost: 2,
        reduction: [],
        family: ["創界神", "ウル"],
        levels: [{ level: 1, cores: 0, bp: 0 }, { level: 2, cores: 3, bp: 0 }],
        symbol: ["yellow"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(T_OTHER_GW, {
        cardId: T_OTHER_GW,
        name: "創界神ダミー",
        type: "nexus",
        nexusKind: "grandwalker",
        oracle: { targets: [{ cardType: "spirit", color: "yellow" }], limit: null },
        coreLimit: null,
        colors: ["blue"],
        cost: 2,
        reduction: [],
        family: ["創界神", "オリン"],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["blue"],
        flash: false,
        rarity: "X",
        limited: false,
        effect: "",
        effects: [],
    })
    CARD_DB.set(T_DESTROY_MAGIC, {
        cardId: T_DESTROY_MAGIC,
        name: "破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 0,
        reduction: [],
        family: [],
        levels: [],
        symbol: [],
        flash: true,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: `${T_DESTROY_MAGIC}-e1`, kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }],
    })
    CARD_DB.set(T_CORE_IMMUNE_NX, {
        cardId: T_CORE_IMMUNE_NX,
        name: "コア除去耐性テスト",
        type: "nexus",
        nexusKind: "normal",
        colors: ["green"],
        cost: 2,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 0, bp: 0 }],
        symbol: ["green"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_CORE_IMMUNE_NX}-e1`,
                kind: "globalConstraint",
                levels: [1],
                constraint: { type: "coresProtected", side: "own" },
            },
        ],
    })
    CARD_DB.set(T_COUNT_SPY, {
        cardId: T_COUNT_SPY,
        name: "カウント増加監視",
        type: "spirit",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: [],
        levels: [{ level: 1, cores: 1, bp: 1000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_COUNT_SPY}-e1`,
                kind: "fieldEvent",
                event: "ownCountIncreased",
                levels: [1],
                action: { type: "draw", count: 1 },
            },
        ],
    })
}

function createGame(opts: {
    interactiveTargets?: boolean
    phase?: GameState["phase"]
    turnPlayer?: PlayerId
} = {}): GameState {
    const turnPlayer = opts.turnPlayer ?? "p1"
    const s = rawCreateGame("p2456", { p1: "P1", p2: "P2" }, { p1: DECK, p2: DECK }, turnPlayer)
    s.interactiveTargets = opts.interactiveTargets ?? false
    s.phase = opts.phase ?? "main"
    s.turnPlayer = turnPlayer
    s.turn = 2
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}

function endBattle(s: GameState): void {
    for (let i = 0; i < 12 && s.battle; i++) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" }) === null) continue
        const def: PlayerId = s.turnPlayer === "p1" ? "p2" : "p1"
        if (handleAction(s, def, { type: "takeLife" }) === null) continue
        break
    }
}

function pickOptionMatching(s: GameState, pid: PlayerId, pattern: string, label: string): void {
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options !== undefined, `${label}: option 待ちのはず (${s.pendingChoice?.kind})`)
    const pick = s.pendingChoice!.options!.find((o) => o.includes(pattern))
    assert(pick !== undefined, `${label}: "${pattern}" を含む選択肢が見つからない (${s.pendingChoice!.options!.join(" / ")})`)
    assert(act(s, pid, { type: "resolveChoice", option: pick! }) === null, `${label}: resolveChoice 失敗`)
}

registerTestCards()

// =========================================================================
// 1. BS54-016 竜騎士長ジャンヴァルジャン / BS54-016_B 飛電の竜騎士長ジャンヴァルジャン
// =========================================================================
console.log("=== 1. BS54-016 / BS54-016_B（F54B-5 opponentLife・F54B-6 costNotIn） ===")
{
    // 1-1. 召喚時2ドロー
    const s = createGame({ phase: "main" })
    s.players.p1.hand = [C016]
    const deck0 = s.players.p1.deck.length
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "016-e1: 召喚")
    assert(s.players.p1.hand.length === 2 && s.players.p1.deck.length === deck0 - 2, "016-e1 動く: 召喚時に2ドロー")

    // 1-2. Lv2アタック時：トラッシュのソウルコア以外のコア1個をライフへ（ターン1回）
    const sAtk = createGame({ phase: "attack" })
    addCount(sAtk, "p1", 4) // 転醒不可にしてe2単体を確認
    const c = putOnField(sAtk, "p1", C016, 3) // Lv2
    sAtk.players.p1.life = 3
    sAtk.players.p1.trashCores = 2
    sAtk.players.p1.soulCore = { zone: "reserve" }
    assert(act(sAtk, "p1", { type: "attack", instanceId: c.instanceId }) === null, "016-e2: 1回目アタック")
    assert(sAtk.players.p1.life === 4 && sAtk.players.p1.trashCores === 1, "016-e2 動く: トラッシュの通常コア1個をライフへ")
    endBattle(sAtk)
    // 同ターン2回目アタック（回復させて再アタック）：ターン1回なので増えない
    c.isRested = false
    assert(act(sAtk, "p1", { type: "attack", instanceId: c.instanceId }) === null, "016-e2: 2回目アタック")
    assert(sAtk.players.p1.life === 4 && sAtk.players.p1.trashCores === 1, "016-e2 動かない: ターン1回なので2回目は増えない")

    // 1-3. トラッシュにソウルコアしかないときは動かない・Lv1でも動かない
    const sSoul = createGame({ phase: "attack" })
    addCount(sSoul, "p1", 4)
    const cSoul = putOnField(sSoul, "p1", C016, 3)
    sSoul.players.p1.life = 3
    sSoul.players.p1.trashCores = 1
    sSoul.players.p1.soulCore = { zone: "trash" }
    assert(act(sSoul, "p1", { type: "attack", instanceId: cSoul.instanceId }) === null, "016-e2: ソウルコアのみアタック")
    assert(sSoul.players.p1.life === 3 && sSoul.players.p1.trashCores === 1, "016-e2 動かない: ソウルコア以外は0個なのでライフが増えない")

    const sLv1 = createGame({ phase: "attack" })
    addCount(sLv1, "p1", 4)
    const cLv1 = putOnField(sLv1, "p1", C016, 1) // Lv1
    sLv1.players.p1.life = 3
    sLv1.players.p1.trashCores = 2
    assert(act(sLv1, "p1", { type: "attack", instanceId: cLv1.instanceId }) === null, "016-e2: Lv1アタック")
    assert(sLv1.players.p1.life === 3, "016-e2 動かない: Lv1では発火しない")

    // 1-4. 転醒条件：自分ライフ3・相手ライフ5から、e2（ライフ+1）を先に解決してライフ4にしてから転醒！
    const sOrder = createGame({ phase: "attack", interactiveTargets: true })
    const cOrd = putOnField(sOrder, "p1", C016, 3) // Lv2
    sOrder.players.p1.life = 3
    sOrder.players.p2.life = 5
    sOrder.players.p1.trashCores = 2
    sOrder.players.p1.soulCore = { zone: "reserve" }
    assert(act(sOrder, "p1", { type: "attack", instanceId: cOrd.instanceId }) === null, "016 転醒: ライフ3→4経路アタック")
    // 選択肢を順に解決（e2の任意確認→ライフ4→転醒確認）
    for (let i = 0; i < 6 && sOrder.pendingChoice !== null; i++) {
        const opts = sOrder.pendingChoice.options ?? []
        const pick = opts.find((o) => !o.includes("使わない") && !o.includes("しない") && !o.includes("転醒しない")) ?? opts[0]!
        assert(act(sOrder, "p1", { type: "resolveChoice", option: pick }) === null, `016 転醒 step ${i}`)
    }
    assert(sOrder.players.p1.life === 4, "016: e2解決で自分ライフが4になった")
    assert(cOrd.cardId === C016_B && countOf(sOrder, "p1") === 1, "016 動く: e2解決後に条件を満たして転醒できた")

    // 1-5. 転醒条件：自分ライフ3・相手ライフ4以下でも転醒できる（F54B-5 opponentLife）
    const sOpp4 = createGame({ phase: "attack" })
    const cOpp4 = putOnField(sOpp4, "p1", C016, 3)
    sOpp4.players.p1.life = 3
    sOpp4.players.p2.life = 4
    sOpp4.players.p1.trashCores = 0
    assert(act(sOpp4, "p1", { type: "attack", instanceId: cOpp4.instanceId }) === null, "016 転醒: 相手ライフ4以下アタック")
    assert(cOpp4.cardId === C016_B, "016 動く: 自分ライフ3でも相手ライフ4以下なら転醒")

    // 1-6. 転醒しない条件：自分ライフ3・相手ライフ5（トラッシュコア0）／カウント4以上／Lv1
    const sNoLife = createGame({ phase: "attack" })
    const cNoLife = putOnField(sNoLife, "p1", C016, 3)
    sNoLife.players.p1.life = 3
    sNoLife.players.p2.life = 5
    sNoLife.players.p1.trashCores = 0
    assert(act(sNoLife, "p1", { type: "attack", instanceId: cNoLife.instanceId }) === null, "016 転醒不可: ライフ条件不足")
    assert(cNoLife.cardId === C016, "016 動かない: 自分ライフ3かつ相手ライフ5では転醒不可")

    const sC4 = createGame({ phase: "attack" })
    addCount(sC4, "p1", 4)
    const cC4 = putOnField(sC4, "p1", C016, 3)
    sC4.players.p1.life = 5
    assert(act(sC4, "p1", { type: "attack", instanceId: cC4.instanceId }) === null, "016 転醒不可: カウント4")
    assert(cC4.cardId === C016, "016 動かない: カウント4以上では転醒不可")

    // 1-7. BS54-016_B 転醒時：手札/トラッシュからコスト5以外の「竜騎士」最大2体を召喚時不発で召喚＋自分アタックステップなら同数コアを相手場からトラッシュへ（F54B-6 costNotIn）
    const sBack = createGame({ phase: "attack" })
    const cB = putOnField(sBack, "p1", C016, 3)
    sBack.players.p1.life = 5
    sBack.players.p1.hand = [T_RYUKISHI_C4, T_RYUKISHI_C5] // C4は対象、C5はコスト5で除外
    sBack.players.p1.trashCards = [T_RYUKISHI_C6] // C6は対象
    const oppSp = putOnField(sBack, "p2", VANILLA, 3)
    const deckB0 = sBack.players.p1.deck.length
    assert(act(sBack, "p1", { type: "attack", instanceId: cB.instanceId }) === null, "016_B-e1: アタック転醒")
    assert(cB.cardId === C016_B, "016_B: 転醒完了")
    const summonedIds = sBack.players.p1.field.spirits.map((x) => x.cardId)
    assert(summonedIds.includes(T_RYUKISHI_C4) && summonedIds.includes(T_RYUKISHI_C6), "016_B-e1 動く: 手札のC4とトラッシュのC6を2体召喚")
    assert(!summonedIds.includes(T_RYUKISHI_C5) && sBack.players.p1.hand.includes(T_RYUKISHI_C5), "016_B-e1(F54B-6) 動かない: コスト5の竜騎士は召喚できない")
    assert(sBack.players.p1.deck.length === deckB0, "016_B-e1 動く: 召喚時効果は発揮されない")
    assert(oppSp.cores === 1 && sBack.players.p2.trashCores === 2, "016_B-e1 動く: 2体召喚したので相手場のコア2個をトラッシュへ")

    // 1-8. BS54-016_B：召喚0体ならコアはトラッシュへ置かれない／自分アタックステップ以外なら置かれない
    const sZero = createGame({ phase: "attack" })
    const cZ = putOnField(sZero, "p1", C016, 3)
    sZero.players.p1.life = 5
    sZero.players.p1.hand = [T_RYUKISHI_C5] // コスト5のみ→召喚0体
    const oppSpZ = putOnField(sZero, "p2", VANILLA, 3)
    assert(act(sZero, "p1", { type: "attack", instanceId: cZ.instanceId }) === null, "016_B-e1: コスト5のみアタック転醒")
    assert(oppSpZ.cores === 3 && sZero.players.p2.trashCores === 0, "016_B-e1 動かない: 0体召喚なら相手コアは減らない")

    const sMain = createGame({ phase: "main" })
    const cMain = putOnField(sMain, "p1", C016_B, 3)
    sMain.players.p1.hand = [T_RYUKISHI_C4]
    const oppSpM = putOnField(sMain, "p2", VANILLA, 3)
    const e1 = CARD_DB.get(C016_B)!.effects[0]!
    if (e1.kind === "triggered") resolveAction(sMain, "p1", cMain, e1.action)
    assert(sMain.players.p1.field.spirits.some((x) => x.cardId === T_RYUKISHI_C4), "016_B-e1 メイン: 召喚は行われる")
    assert(oppSpM.cores === 3 && sMain.players.p2.trashCores === 0, "016_B-e1 動かない: 自分アタックステップ以外はコアを置かない")
}

// =========================================================================
// 2. BS54-046 天使ミニエル / BS54-046_B 主天使ドミニエル
// =========================================================================
console.log("=== 2. BS54-046 / BS54-046_B ===")
{
    // 2-1. 召喚時：デッキの下から1枚ドロー
    const s = createGame({ phase: "main" })
    s.players.p1.hand = [C046]
    s.players.p1.deck = [VANILLA, VANILLA, T_YELLOW_SP] // 一番下が T_YELLOW_SP
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "046-e1: 召喚")
    assert(s.players.p1.hand.includes(T_YELLOW_SP), "046-e1 動く: デッキの下から1枚ドロー")

    // 2-2. Lv3アタック時：手札3枚からボトムドローで4枚にしてから転醒できる！
    const sOrd = createGame({ phase: "attack", interactiveTargets: true })
    const c = putOnField(sOrd, "p1", C046, 3) // Lv3
    sOrd.players.p1.hand = [VANILLA, VANILLA, VANILLA] // 3枚
    sOrd.players.p1.deck = [VANILLA, VANILLA, T_YELLOW_SP]
    assert(act(sOrd, "p1", { type: "attack", instanceId: c.instanceId }) === null, "046: 手札3枚からLv3アタック")
    for (let i = 0; i < 6 && sOrd.pendingChoice !== null; i++) {
        const opts = sOrd.pendingChoice.options ?? []
        const pick = opts.find((o) => !o.includes("使わない") && !o.includes("しない") && !o.includes("転醒しない")) ?? opts[0]!
        assert(act(sOrd, "p1", { type: "resolveChoice", option: pick }) === null, `046 step ${i}`)
    }
    assert(sOrd.players.p1.hand.length === 4 && sOrd.players.p1.hand.includes(T_YELLOW_SP), "046-e2 動く: Lv3アタック時にデッキ下から1ドロー")
    assert(c.cardId === C046_B && countOf(sOrd, "p1") === 1, "046 動く: 手札3枚からドローで4枚にして転醒できた")
    assert(sOrd.players.p1.life === 6, "046_B-e1 動く: 転醒時ボイドからライフ+1")
    // ブロックできない確認（フラッシュ優先権は防御側p2から）
    const oppBlk = putOnField(sOrd, "p2", VANILLA, 1)
    assert(act(sOrd, "p2", { type: "pass" }) === null, "046_B: 防御側フラッシュパス")
    assert(act(sOrd, "p1", { type: "pass" }) === null, "046_B: 攻撃側フラッシュパス")
    assert(act(sOrd, "p2", { type: "block", instanceId: oppBlk.instanceId }) !== null, "046_B-e1 動く: ライフ+1したのでこのターンブロックされない")

    // 2-3. Lv2アタック時はボトムドロー不可／手札3枚のままでは転醒不可
    const sLv2 = createGame({ phase: "attack" })
    const c2 = putOnField(sLv2, "p1", C046, 2) // Lv2
    sLv2.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    assert(act(sLv2, "p1", { type: "attack", instanceId: c2.instanceId }) === null, "046: Lv2・手札3枚アタック")
    assert(sLv2.players.p1.hand.length === 3 && c2.cardId === C046, "046-e2 / 転醒 動かない: Lv2ではドローできず手札3枚で転醒不可")

    // 2-4. BS54-046_B 転醒時を断ればライフ+1もアンブロッカブルも起きない
    const sDecl = createGame({ phase: "attack", interactiveTargets: true })
    const cDecl = putOnField(sDecl, "p1", C046, 2) // Lv2（e2無し）
    sDecl.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA] // 4枚
    const oppBlk2 = putOnField(sDecl, "p2", VANILLA, 1)
    assert(act(sDecl, "p1", { type: "attack", instanceId: cDecl.instanceId }) === null, "046: 転醒時断るテスト")
    pickOptionMatching(sDecl, "p1", "を転醒", "046 転醒確認")
    // onFlip の任意確認を断る
    assert(sDecl.pendingChoice?.kind === "option" && sDecl.pendingChoice.options !== undefined, "046_B onFlip 確認")
    const noOpt = sDecl.pendingChoice!.options!.find((o) => o.includes("しない") || o.includes("使わない"))!
    assert(act(sDecl, "p1", { type: "resolveChoice", option: noOpt }) === null, "046_B onFlip 断る")
    assert(cDecl.cardId === C046_B && sDecl.players.p1.life === 5, "046_B-e1 動かない: 断ればライフは増えない")
    assert(act(sDecl, "p2", { type: "pass" }) === null, "046_B decl: pass p2")
    assert(act(sDecl, "p1", { type: "pass" }) === null, "046_B decl: pass p1")
    assert(act(sDecl, "p2", { type: "block", instanceId: oppBlk2.instanceId }) === null, "046_B-e1 動かない: 断れば普通にブロックされる")

    // 2-5. BS54-046_B Lv3：手札7枚以上で黄シンボル3つ（手札6枚・Lv2は1つ）
    const sSym = createGame({ phase: "main" })
    const cSym = putOnField(sSym, "p1", C046_B, 3) // Lv3
    sSym.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 6枚
    refreshLevelAsOverrides(sSym)
    assert(instanceSymbolCount(cSym) === 1, "046_B-e2 動かない: 手札6枚ではシンボル1")
    sSym.players.p1.hand.push(VANILLA) // 7枚
    refreshLevelAsOverrides(sSym)
    assert(instanceSymbolCount(cSym) === 3, "046_B-e2 動く: Lv3・手札7枚以上でシンボル3")
    cSym.cores = 2 // Lv2
    refreshLevelAsOverrides(sSym)
    assert(instanceSymbolCount(cSym) === 1, "046_B-e2 動かない: Lv2では手札7枚でもシンボル1")
}

// =========================================================================
// 3. BS54-TCP02 アレス・パスト / BS54-TCP02_B アレス・フューチャー
// =========================================================================
console.log("=== 3. BS54-TCP02 / BS54-TCP02_B（spread コア配置・Q8575） ===")
{
    // 3-1. nameAsGrant「創界神アレス」＋アタック時重疲労＆ボイドコア+1
    const s = createGame({ phase: "attack" })
    addCount(s, "p1", 6) // 転醒不可にしてe2単体を確認
    const c = putOnField(s, "p1", CTCP02, 1) // Lv1
    refreshLevelAsOverrides(s)
    assert(cardNameContains(c, "創界神アレス"), "TCP02-e1 動く: カード名「創界神アレス」としても扱う")
    const opp = putOnField(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: c.instanceId }) === null, "TCP02-e2: アタック")
    assert(opp.heavyRested === true && c.cores === 2, "TCP02-e2 動く: 相手スピリット1体を重疲労させ自分にボイド+1コア")

    // すでに重疲労の相手には重疲労させられず、コアも増えない
    const sHeavy = createGame({ phase: "attack" })
    addCount(sHeavy, "p1", 6)
    const cH = putOnField(sHeavy, "p1", CTCP02, 1)
    const oppH = putOnField(sHeavy, "p2", VANILLA, 1)
    oppH.isRested = true
    oppH.heavyRested = true
    assert(act(sHeavy, "p1", { type: "attack", instanceId: cH.instanceId }) === null, "TCP02-e2: 相手すでに重疲労")
    assert(cH.cores === 1, "TCP02-e2 動かない: 重疲労させられなかったのでコアは増えない")

    // 3-2. 転醒（allToReserve：コア除去耐性があっても転醒可 Q8575）＋裏面onFlip（ボイド2コアを自分or殻人に1個ずつ振り分け）
    const sFlip = createGame({ phase: "main", turnPlayer: "p2", interactiveTargets: true })
    putOnField(sFlip, "p1", T_CORE_IMMUNE_NX, 0) // 自分のスピリットにコア除去耐性
    const cF = putOnField(sFlip, "p1", CTCP02, 3) // Lv2
    const kaku = putOnField(sFlip, "p1", T_KAKUJIN, 1)
    const nonKaku = putOnField(sFlip, "p1", T_NON_KAKUJIN, 1)
    const res0 = sFlip.players.p1.reserve
    // 相手効果（破壊マジック）でフィールドを離れるときに転醒
    sFlip.players.p2.hand = [T_DESTROY_MAGIC]
    assert(act(sFlip, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "TCP02 転醒: p2破壊マジック使用")
    assert(sFlip.pendingChoice?.kind === "target", "TCP02 転醒: p2の破壊対象選択")
    assert(act(sFlip, "p2", { type: "resolveChoice", instanceId: cF.instanceId }) === null, "TCP02: cFを対象に選択")
    pickOptionMatching(sFlip, "p1", "を転醒", "TCP02 転醒確認")
    assert(cF.cardId === CTCP02_B && countOf(sFlip, "p1") === 1, "TCP02(Q8575) 動く: コア除去耐性があっても全コアをリザーブへ置いて転醒できた")
    assert(sFlip.players.p1.reserve === res0 + 3, "TCP02 動く: 転醒前の全コア3個がリザーブへ移った")
    // 同時誘発（onFlip と 転醒時神託）がある場合は onFlip を選んで解決
    if (sFlip.pendingChoice?.kind === "option" && sFlip.pendingChoice.options) {
        const pid = sFlip.pendingChoice.pid
        const flipOpt = sFlip.pendingChoice.options.find((o) => o.includes("転醒時")) ?? sFlip.pendingChoice.options[0]!
        assert(act(sFlip, pid, { type: "resolveChoice", option: flipOpt }) === null, "TCP02_B: 同時誘発選択")
    }
    // 裏面onFlip：1個目を創界神（自身）、2個目を殻人スピリットに置く（非殻人は候補外）
    assert(sFlip.pendingChoice?.kind === "target", `TCP02_B-e1: 1個目のコア配置先選択 (${sFlip.pendingChoice?.kind})`)
    assert(
        !sFlip.pendingChoice!.candidates.includes(nonKaku.instanceId),
        "TCP02_B-e1 動かない: 非殻人スピリットは配置候補に入らない",
    )
    assert(act(sFlip, sFlip.pendingChoice!.pid, { type: "resolveChoice", instanceId: cF.instanceId }) === null, "TCP02_B-e1: 1個目を自身へ")
    assert(sFlip.pendingChoice?.kind === "target", "TCP02_B-e1: 2個目のコア配置先選択")
    assert(act(sFlip, sFlip.pendingChoice!.pid, { type: "resolveChoice", instanceId: kaku.instanceId }) === null, "TCP02_B-e1: 2個目を殻人へ")
    // 転醒時神託が残っていれば断って純粋にonFlipの2個だけ確認
    if (sFlip.pendingChoice?.kind === "option" && sFlip.pendingChoice.options) {
        const noOpt = sFlip.pendingChoice.options.find((o) => o.includes("しない") || o.includes("使わない")) ?? sFlip.pendingChoice.options[sFlip.pendingChoice.options.length - 1]!
        assert(act(sFlip, sFlip.pendingChoice.pid, { type: "resolveChoice", option: noOpt }) === null, "TCP02_B: 転醒時神託スキップ")
    }
    assert(cF.cores === 1 && kaku.cores === 2, "TCP02_B-e1 動く: ボイド2コアを自身1個＋殻人1個に分けて配置できた")

    // 3-3. TCP02 転醒しない条件：Lv1では不可、カウント6では不可
    const sLv1 = createGame({ phase: "main" })
    putOnField(sLv1, "p1", CTCP02, 1) // Lv1
    resolveAction(sLv1, "p2", null, { type: "destroy", count: 1 })
    assert(!sLv1.players.p1.field.grandwalkers.some((x) => x.cardId === CTCP02_B), "TCP02 動かない: Lv1では転醒不可")
    assert(sLv1.players.p1.trashCards.includes(CTCP02), "TCP02: Lv1はそのまま破壊")

    const sC6 = createGame({ phase: "main" })
    addCount(sC6, "p1", 6)
    putOnField(sC6, "p1", CTCP02, 3)
    resolveAction(sC6, "p2", null, { type: "destroy", count: 1 })
    assert(!sC6.players.p1.field.grandwalkers.some((x) => x.cardId === CTCP02_B), "TCP02 動かない: カウント6では転醒不可")

    // 3-4. TCP02_B 神託（緑スピリット召喚で1/ターン）＋【神技：2】フラッシュ（お互いのアタックステップに疲労状態の相手スピリット1体を手札へ）
    const sB = createGame({ phase: "main" })
    const gw = putOnField(sB, "p1", CTCP02_B, 1)
    sB.players.p1.hand = [T_GREEN_SP, T_GREEN_SP]
    assert(act(sB, "p1", { type: "summon", handIndex: 0 }) === null, "TCP02_B 神託: 緑スピリット1体目召喚")
    assert(gw.cores === 2, "TCP02_B 神託 動く: 緑スピリット召喚でコア+1")
    assert(act(sB, "p1", { type: "summon", handIndex: 0 }) === null, "TCP02_B 神託: 緑スピリット2体目召喚")
    assert(gw.cores === 2, "TCP02_B 神託 動かない: ターン1回なので2体目では増えない")

    // 【神技：2】動く（相手アタックステップでも可・疲労状態の相手スピリットをバウンス。防御側p1が先にフラッシュ優先権）
    sB.phase = "attack"
    sB.turnPlayer = "p2"
    const oppAtk = putOnField(sB, "p2", VANILLA, 1)
    assert(act(sB, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "TCP02_B 神技: 相手アタック")
    assert(
        act(sB, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS54-TCP02_B-e2" }) === null,
        "TCP02_B-e2 動く: 【神技：2】発動",
    )
    assert(gw.cores === 0 && sB.players.p2.hand.includes(VANILLA), "TCP02_B-e2 動く: コア2個支払って疲労相手スピリットを手札へ戻した")

    // 【神技：2】動かない（コア不足／相手が回復状態）
    const sBNo = createGame({ phase: "attack" })
    const gwNo = putOnField(sBNo, "p1", CTCP02_B, 1) // コア1個（Lv1）
    const myAtk = putOnField(sBNo, "p1", VANILLA, 1)
    const oppRef = putOnField(sBNo, "p2", VANILLA, 1) // 回復状態
    assert(act(sBNo, "p1", { type: "attack", instanceId: myAtk.instanceId }) === null, "TCP02_B 神技不可: アタック")
    assert(
        act(sBNo, "p1", { type: "activateAbility", instanceId: gwNo.instanceId, effectId: "BS54-TCP02_B-e2" }) !== null,
        "TCP02_B-e2 動かない: コア1個では【神技：2】不可",
    )
    gwNo.cores = 2
    assert(
        act(sBNo, "p1", { type: "activateAbility", instanceId: gwNo.instanceId, effectId: "BS54-TCP02_B-e2" }) !== null,
        "TCP02_B-e2 動かない: 疲労相手スピリットがいないので不可",
    )
    assert(oppRef.cores === 1, "TCP02_B-e2: 相手は場に残る")
}

// =========================================================================
// 4. BS54-TCP03 デメテール・パスト / BS54-TCP03_B デメテール・フューチャー
// =========================================================================
console.log("=== 4. BS54-TCP03 / BS54-TCP03_B ===")
{
    // 4-1. nameAsGrant「創界神デメテール」＋Lv2アタック時ボトムドロー（Lv1不可）
    const s = createGame({ phase: "attack" })
    addCount(s, "p1", 6)
    const c = putOnField(s, "p1", CTCP03, 2) // Lv2
    refreshLevelAsOverrides(s)
    assert(cardNameContains(c, "創界神デメテール"), "TCP03-e1 動く: カード名「創界神デメテール」としても扱う")
    s.players.p1.deck = [VANILLA, VANILLA, T_YELLOW_SP]
    assert(act(s, "p1", { type: "attack", instanceId: c.instanceId }) === null, "TCP03-e2: Lv2アタッ���")
    assert(s.players.p1.hand.includes(T_YELLOW_SP), "TCP03-e2 動く: Lv2アタック時にデッキ下から1ドロー")

    const sLv1 = createGame({ phase: "attack" })
    addCount(sLv1, "p1", 6)
    const c1 = putOnField(sLv1, "p1", CTCP03, 1) // Lv1
    const h0 = sLv1.players.p1.hand.length
    assert(act(sLv1, "p1", { type: "attack", instanceId: c1.instanceId }) === null, "TCP03-e2: Lv1アタック")
    assert(sLv1.players.p1.hand.length === h0, "TCP03-e2 動かない: Lv1ではドローしない")

    // 4-2. Lv1転醒（allToReserve）＋裏面onFlip（自分デッキ2枚破棄＋「デメテール」創界神1つにボイド+2コア）
    const sFlip = createGame({ phase: "main", turnPlayer: "p2" })
    const cF = putOnField(sFlip, "p1", CTCP03, 1) // Lv1でも転醒可
    const demGw = putOnField(sFlip, "p1", T_DEMETER_GW, 0)
    const otherGw = putOnField(sFlip, "p1", T_OTHER_GW, 0)
    const deck0 = sFlip.players.p1.deck.length
    sFlip.players.p2.hand = [T_DESTROY_MAGIC]
    assert(act(sFlip, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "TCP03: 相手破壊マジック")
    assert(cF.cardId === CTCP03_B && countOf(sFlip, "p1") === 1, "TCP03 動く: Lv1で相手効果離脱時に転醒")
    assert(sFlip.players.p1.deck.length <= deck0 - 2 && sFlip.players.p1.trashCards.length >= 2, "TCP03_B-e1 動く: デッキ上から2枚破棄")
    assert(cF.cores + demGw.cores >= 2 && otherGw.cores === 0, "TCP03_B-e1 動く: 「デメテール」創界神へボイド2コア、非デメテール創界神には置かれない")

    // 4-3. TCP03_B 神託（黄スピリット1/ターン）＋【神技：3】自分アタックステップに起幻＆黄1色の自分スピリット1体を回復
    const sB = createGame({ phase: "main" })
    const gw = putOnField(sB, "p1", CTCP03_B, 2)
    sB.players.p1.hand = [T_YELLOW_SP, T_YELLOW_SP]
    assert(act(sB, "p1", { type: "summon", handIndex: 0 }) === null, "TCP03_B 神託: 黄スピリット1体目")
    assert(gw.cores === 3, "TCP03_B 神託 動く: 黄スピリット召喚でコア+1（計3）")
    assert(act(sB, "p1", { type: "summon", handIndex: 0 }) === null, "TCP03_B 神託: 黄スピリット2体目")
    assert(gw.cores === 3, "TCP03_B 神託 動かない: ターン1回")

    sB.phase = "attack"
    const yKigen = putOnField(sB, "p1", T_YELLOW_KIGEN, 1)
    const mKigen = putOnField(sB, "p1", T_MULTI_KIGEN, 1)
    mKigen.isRested = true
    assert(act(sB, "p1", { type: "attack", instanceId: yKigen.instanceId }) === null, "TCP03_B 神技: 黄起幻アタック")
    assert(yKigen.isRested === true, "TCP03_B: アタックで疲労")
    assert(act(sB, "p2", { type: "pass" }) === null, "TCP03_B 神技: 防御側フラッシュパス")
    assert(
        act(sB, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS54-TCP03_B-e2" }) === null,
        "TCP03_B-e2 動く: 【神技：3】で黄1色起幻を回復",
    )
    assert(gw.cores === 0 && yKigen.isRested === false && mKigen.isRested === true, "TCP03_B-e2 動く: 黄1色起幻が回復し混色起幻は対象外")

    // 混色起幻しか疲労していないときは【神技：3】不可
    const sBMulti = createGame({ phase: "attack" })
    const gwM = putOnField(sBMulti, "p1", CTCP03_B, 3)
    const mK2 = putOnField(sBMulti, "p1", T_MULTI_KIGEN, 1)
    assert(act(sBMulti, "p1", { type: "attack", instanceId: mK2.instanceId }) === null, "TCP03_B 神技不可: 混色アタック")
    assert(
        act(sBMulti, "p1", { type: "activateAbility", instanceId: gwM.instanceId, effectId: "BS54-TCP03_B-e2" }) !== null,
        "TCP03_B-e2 動かない: 混色起幻しかいないため【神技：3】不可",
    )
}

// =========================================================================
// 5. BS54-X01 ドラグノ王（【大追撃】Q8546・BP+後のBP以下破壊）
// =========================================================================
console.log("=== 5. BS54-X01 ドラグノ王（【大追撃】） ===")
{
    // 5-1. 【大追撃】回復中は相手効果を受ける／疲労・重疲労中は相手効果を受けない（自分効果は受ける）／疲労から重疲労アタック可、重疲労からは不可
    const s = createGame({ phase: "attack" })
    const king = putOnField(s, "p1", CX01, 1) // Lv1（BP6000）
    s.players.p2.hand = [T_DESTROY_MAGIC]
    resolveAction(s, "p2", null, { type: "destroy", count: 1 })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === king.instanceId), "X01-e1(大追撃) 動かない: 回復状態では相手効果で破壊される")

    // 疲労中・重疲労中：相手効果を受けない＋疲労から重疲労アタック可
    const s2 = createGame({ phase: "attack" })
    const king2 = putOnField(s2, "p1", CX01, 1) // Lv1
    assert(act(s2, "p1", { type: "attack", instanceId: king2.instanceId }) === null, "X01: 1回目アタック")
    endBattle(s2)
    assert(king2.isRested && !king2.heavyRested, "X01: 1回目アタック後は疲労状態")
    // 疲労中に相手破壊効果 → 耐性で残る
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === king2.instanceId), "X01-e1(Q8546) 動く: 疲労状態では相手の効果を受けない")
    // 疲労中でも自分のBP+効果は受ける
    const bpBeforeOwn = effectiveBp(s2, "p1", king2)
    resolveAction(s2, "p1", king2, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "bp", amount: 3000 }] })
    assert(effectiveBp(s2, "p1", king2) === bpBeforeOwn + 3000, "X01-e1 動く: 疲労状態でも自分の効果は受ける")
    // 疲労状態から【大追撃】で重疲労アタック
    assert(act(s2, "p1", { type: "attack", instanceId: king2.instanceId }) === null, "X01-e1(Q8546) 動く: 疲労状態から【大追撃】でアタック")
    assert(king2.heavyRested === true, "X01-e1 動く: 重疲労状態になる")
    endBattle(s2)
    // 重疲労中も相手効果を受けない
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === king2.instanceId), "X01-e1(Q8546) 動く: 重疲労状態でも相手の効果を受けない")
    // 重疲労状態からは再アタック不可
    assert(act(s2, "p1", { type: "attack", instanceId: king2.instanceId }) !== null, "X01-e1 動かない: 重疲労状態からはアタック不可")

    // 5-2. Lv2アタック時：自分の「ドラグノ」1体につきBP+5000（このアタックの間）→ BP+後の自分のBP以下の相手スピリット/アルティメット1体破壊
    const sAtk = createGame({ phase: "attack" })
    const k2 = putOnField(sAtk, "p1", CX01, 3) // Lv2（素BP11000）
    putOnField(sAtk, "p1", T_DRAGNO, 1) // ドラグノ計2体 → BP+10000 → BP21000（このアタックの間）
    const oppUlt = putOnField(sAtk, "p2", T_ULT16000, 1) // BP16000（素BP11000では不可、BP+後21000なら破壊可）
    assert(act(sAtk, "p1", { type: "attack", instanceId: k2.instanceId }) === null, "X01-e2: Lv2アタック")
    assert(effectiveBp(sAtk, "p1", k2) === 21000, "X01-e2 動く: ドラグノ2体でBP+10000（21000）")
    assert(!sAtk.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "X01-e2 動く: BP+後のBP21000以下の相手アルティメット（16000）を破壊")
    // アタックしている間は数え直す（CONFIRMED_RULES。途中で「ドラグノ」が増減したら変わる）
    const late = putOnField(sAtk, "p1", T_DRAGNO, 1)
    assert(effectiveBp(sAtk, "p1", k2) === 26000, "X01-e2a 動く: アタック中に「ドラグノ」が増えたらBP+も増える（26000）")
    sAtk.players.p1.field.spirits = sAtk.players.p1.field.spirits.filter((x) => x.instanceId !== late.instanceId)
    assert(effectiveBp(sAtk, "p1", k2) === 21000, "X01-e2a 動く: 減ったらBP+も減る（21000）")
    endBattle(sAtk)
    assert(effectiveBp(sAtk, "p1", k2) === 11000, "X01-e2 動く: アタック終了後にBP+が戻る")

    // Lv1アタック時はBP+も破壊も起きない
    const sLv1 = createGame({ phase: "attack" })
    const k1 = putOnField(sLv1, "p1", CX01, 1) // Lv1（BP6000）
    const oppSmall = putOnField(sLv1, "p2", VANILLA, 1) // BP1000
    assert(act(sLv1, "p1", { type: "attack", instanceId: k1.instanceId }) === null, "X01-e2: Lv1アタック")
    assert(effectiveBp(sLv1, "p1", k1) === 6000 && sLv1.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "X01-e2 動かない: Lv1では発火しない")
}

// =========================================================================
// 6. BS54-X02 無限機導ヴェルゲン・ツァイト（F54C-9 addCount / spendCount・Q8548）
// =========================================================================
console.log("=== 6. BS54-X02 無限機導ヴェルゲン・ツァイト（F54C-9） ===")
{
    // 6-1. 召喚時：自分カウント1以上なら任意で自分か相手のカウント+1（上限6）→そうしたとき相手創界神1つ破壊（相手+1で相手のownCountIncreasedが発火 Q8548）
    const s = createGame({ phase: "main", interactiveTargets: true })
    addCount(s, "p1", 1)
    putOnField(s, "p2", T_COUNT_SPY, 1) // 相手の「自分のカウントが増えたとき」1ドロー
    const oppGw = putOnField(s, "p2", T_OTHER_GW, 0)
    const p2Hand0 = s.players.p2.hand.length
    s.players.p1.hand = [CX02]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "X02-e1: 召喚")
    // 任意効果を使う（confirmオプション）
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options && !s.pendingChoice.options.includes("相手のカウントを+1する")) {
        const yes = s.pendingChoice.options.find((o) => !o.includes("しない") && !o.includes("使わない"))!
        assert(act(s, "p1", { type: "resolveChoice", option: yes }) === null, "X02-e1: 任意確認はい")
    }
    assert(s.pendingChoice?.kind === "option", "X02-e1: 自分/相手のカウント選択")
    assert(act(s, "p1", { type: "resolveChoice", option: "相手のカウントを+1する" }) === null, "X02-e1: 相手のカウントを+1選択")
    // 破壊対象選択があれば oppGw を選ぶ
    if (s.pendingChoice?.kind === "target") {
        assert(act(s, "p1", { type: "resolveChoice", instanceId: oppGw.instanceId }) === null, "X02-e1: 相手創界神を選択")
    }
    assert(countOf(s, "p2") === 1, "X02-e1 動く: 相手のカウントが+1された")
    assert(s.players.p2.hand.length === p2Hand0 + 1, "X02-e1(Q8548) 動く: 相手カウント+1で相手のownCountIncreasedが発火")
    assert(!s.players.p2.field.grandwalkers.some((x) => x.instanceId === oppGw.instanceId), "X02-e1 動く: カウントを増やしたので相手創界神1つを破壊")

    // 6-2. 召喚時動かない：自分カウント0では不発／両者のカウントが6なら増やせず「そうしたとき」も不発
    const sC0 = createGame({ phase: "main" })
    const oppGw0 = putOnField(sC0, "p2", T_OTHER_GW, 0)
    sC0.players.p1.hand = [CX02]
    assert(act(sC0, "p1", { type: "summon", handIndex: 0 }) === null, "X02-e1: カウント0召喚")
    assert(countOf(sC0, "p1") === 0 && countOf(sC0, "p2") === 0 && sC0.players.p2.field.grandwalkers.some((x) => x.instanceId === oppGw0.instanceId), "X02-e1 動かない: 自分カウント0では不発")

    const sC6 = createGame({ phase: "main" })
    addCount(sC6, "p1", 6)
    addCount(sC6, "p2", 6)
    const oppGw6 = putOnField(sC6, "p2", T_OTHER_GW, 0)
    sC6.players.p1.hand = [CX02]
    assert(act(sC6, "p1", { type: "summon", handIndex: 0 }) === null, "X02-e1: 両者カウント6召喚")
    assert(countOf(sC6, "p1") === 6 && countOf(sC6, "p2") === 6 && sC6.players.p2.field.grandwalkers.some((x) => x.instanceId === oppGw6.instanceId), "X02-e1 動かない: 両者カウント6では増やせず創界神も破壊しない")

    // 6-3. Lv2アタック時（ターン1回）：自分か相手のカウント-1→そうしたとき疲労状態の相手スピリット/アルティメット2体破壊
    const sAtk = createGame({ phase: "attack", interactiveTargets: true })
    addCount(sAtk, "p1", 2)
    addCount(sAtk, "p2", 2)
    const x2 = putOnField(sAtk, "p1", CX02, 3) // Lv2
    const oppR1 = putOnField(sAtk, "p2", VANILLA, 1)
    const oppR2 = putOnField(sAtk, "p2", T_ULT16000, 1)
    const oppFresh = putOnField(sAtk, "p2", T_BP15000, 1)
    oppR1.isRested = true
    oppR2.isRested = true
    assert(act(sAtk, "p1", { type: "attack", instanceId: x2.instanceId }) === null, "X02-e2: Lv2アタック")
    if (sAtk.pendingChoice?.kind === "option" && sAtk.pendingChoice.options && !sAtk.pendingChoice.options.includes("相手のカウントを-1する")) {
        const yes = sAtk.pendingChoice.options.find((o) => !o.includes("しない") && !o.includes("使わない"))!
        assert(act(sAtk, "p1", { type: "resolveChoice", option: yes }) === null, "X02-e2: 任意確認はい")
    }
    assert(sAtk.pendingChoice?.kind === "option", "X02-e2: 自分/相手のカウント-1選択")
    assert(act(sAtk, "p1", { type: "resolveChoice", option: "相手のカウントを-1する" }) === null, "X02-e2: 相手カウント-1選択")
    while (sAtk.pendingChoice?.kind === "target") {
        assert(act(sAtk, "p1", { type: "resolveChoice", instanceId: sAtk.pendingChoice.candidates[0]! }) === null, "X02-e2: 破壊対象選択")
    }
    assert(countOf(sAtk, "p2") === 1 && countOf(sAtk, "p1") === 2, "X02-e2 動く: 相手カウントが-1された")
    assert(
        !sAtk.players.p2.field.spirits.some((x) => x.instanceId === oppR1.instanceId) &&
            !sAtk.players.p2.field.ultimates.some((x) => x.instanceId === oppR2.instanceId) &&
            sAtk.players.p2.field.spirits.some((x) => x.instanceId === oppFresh.instanceId),
        "X02-e2 動く: 疲労状態の相手スピリット/アルティメット2体を破壊し回復状態は残る",
    )
    endBattle(sAtk)
    // 同ターン2回目アタック（ターン1回で不発）
    x2.isRested = false
    oppFresh.isRested = true
    assert(act(sAtk, "p1", { type: "attack", instanceId: x2.instanceId }) === null, "X02-e2: 同ターン2回目アタック")
    assert(countOf(sAtk, "p2") === 1 && sAtk.players.p2.field.spirits.some((x) => x.instanceId === oppFresh.instanceId), "X02-e2 動かない: ターン1回なので2回目は不発")

    // 6-4. Lv2アタック時動かない：両者カウント0では減らせず破壊しない／Lv1では不発
    const sZero = createGame({ phase: "attack" })
    const x2z = putOnField(sZero, "p1", CX02, 3)
    const oppZ = putOnField(sZero, "p2", VANILLA, 1)
    oppZ.isRested = true
    assert(act(sZero, "p1", { type: "attack", instanceId: x2z.instanceId }) === null, "X02-e2: 両者カウント0アタック")
    assert(sZero.players.p2.field.spirits.some((x) => x.instanceId === oppZ.instanceId), "X02-e2 動かない: 両者カウント0では減らせず破壊もしない")
    assert(spendCount(sZero, "p1", 1) === 0, "spendCount 動かない: カウント0からは減らせない")

    const sLv1 = createGame({ phase: "attack" })
    addCount(sLv1, "p1", 2)
    const x2l1 = putOnField(sLv1, "p1", CX02, 1) // Lv1
    const oppL1 = putOnField(sLv1, "p2", VANILLA, 1)
    oppL1.isRested = true
    assert(act(sLv1, "p1", { type: "attack", instanceId: x2l1.instanceId }) === null, "X02-e2: Lv1アタック")
    assert(countOf(sLv1, "p1") === 2 && sLv1.players.p2.field.spirits.some((x) => x.instanceId === oppL1.instanceId), "X02-e2 動かない: Lv1では発火しない")
}

console.log("✅ part2456 完了")
