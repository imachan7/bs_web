// smoke パート2482（CB13 u09：C13B-16 anyAttackLifeLostOrSpiritDestroyed・payUpToCostTiers / C13B-17 toTegamoto all open / C13B-18 ownBraveDestroyedByOpponent・returnAllDestroyedBravesToHand・noSummonByEffect opponentOnly、および CB13-049/051/052(A)(B)・X04・X05・X06・XX01 の7枚10面全効果。docs/design/TENSEI_PLAN_CB13B.md・TENSEI_PARTS_CB13B.md・CB13_QA.md）
import {
    assert,
    createGame,
    destroySpirit,
    handleAction,
    putOnField,
    type GameState,
    type PlayerId,
} from "./helpers"
import { CARD_DB, currentLevel } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave, destroyCombinedBraves } from "../../server/src/logic/brave"
import { zoneCardCostAs } from "../../shared/cost"
import { instanceSymbolCount } from "../../shared/rules/symbols"

const CB13_049 = "CB13-049" // セラヴィーガンダム (A)
const CB13_049_B = "CB13-049_B" // セラヴィーガンダム［トランザム］ (B)
const CB13_051 = "CB13-051" // アルヴァトーレ (A)
const CB13_051_B = "CB13-051_B" // アルヴァアロン (B)
const CB13_052 = "CB13-052" // ダブルオーガンダム (A)
const CB13_052_B = "CB13-052_B" // ダブルオーガンダム［トランザム］ (B)
const CB13_X04 = "CB13-X04" // フリーダムガンダム［ハイマットフルバースト］
const CB13_X05 = "CB13-X05" // アルケーガンダム
const CB13_X06 = "CB13-X06" // ダブルオーライザー
const CB13_XX01 = "CB13-XX01" // ユニコーンガンダム［覚醒］

const VANILLA = "BS01-002" // ロクケラトプス（コスト1・BP1000）
const GW_PLAIN = "BS44-CP02" // 創界神ネクサス
const HAND_IMMUNE_SP = "BS40-X04" // 槍煌神機ヴォーダン（手札にあるこのカードは相手の効果を受けない）

// テスト用架空カード（必須欄完備）
const T_CB_SP = "T2482-CB-SP"
const T_KOKUREN_SP = "T2482-KOKUREN-SP"
const T_GUNDAM_CB_SP = "T2482-GUNDAM-CB"
const T_COST4_SP = "T2482-COST4-SP"
const T_COST5_WHITE_SP = "T2482-COST5-WHITE"
const T_COST6_WHITE_SP = "T2482-COST6-WHITE"
const T_COST5_MIX_SP = "T2482-COST5-MIX"
const T_COST7_SP = "T2482-COST7-SP"
const T_COST8_SP = "T2482-COST8-SP"
const T_COST9_SP = "T2482-COST9-SP"
const T_PILOT_BRAVE = "T2482-PILOT-BRAVE"
const T_PLAIN_BRAVE = "T2482-PLAIN-BRAVE"
const T_COST3_BRAVE = "T2482-COST3-BRAVE"
const T_COST7_MAGIC = "T2482-COST7-MAGIC"
const T_COST8_MAGIC = "T2482-COST8-MAGIC"
const T_FLASH_MAGIC = "T2482-FLASH-MAGIC"
const T_SUMMON_MAGIC = "T2482-SUMMON-MAGIC"
const T_SPIRIT_BURST = "T2482-SPIRIT-BURST"
const T_MAGIC_BURST = "T2482-MAGIC-BURST"
const T_LIFE_LOSS_MAGIC = "T2482-LIFE-LOSS-MAGIC"

const fixtures: CardData[] = [
    {
        cardId: T_CB_SP,
        name: "テストCBスピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["MS", "CB"],
        levels: [
            { level: 1, cores: 1, bp: 3000 },
            { level: 2, cores: 3, bp: 5000 },
            { level: 3, cores: 5, bp: 8000 },
        ],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_KOKUREN_SP,
        name: "テスト国連軍スピリット",
        type: "spirit",
        colors: ["blue"],
        cost: 3,
        reduction: [],
        family: ["MS", "国連軍"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_GUNDAM_CB_SP,
        name: "テストガンダムCB",
        type: "spirit",
        colors: ["blue"],
        cost: 4,
        reduction: [],
        family: ["MS", "CB"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["blue"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST4_SP,
        name: "テストコスト4",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST5_WHITE_SP,
        name: "テスト白コスト5",
        type: "spirit",
        colors: ["white"],
        cost: 5,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST6_WHITE_SP,
        name: "テスト白コスト6",
        type: "spirit",
        colors: ["white"],
        cost: 6,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 6000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST5_MIX_SP,
        name: "テスト混色コスト5",
        type: "spirit",
        colors: ["white", "blue"],
        cost: 5,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 5000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST7_SP,
        name: "テストコスト7",
        type: "spirit",
        colors: ["red"],
        cost: 7,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 7000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST8_SP,
        name: "テストコスト8",
        type: "spirit",
        colors: ["red"],
        cost: 8,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 8000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST9_SP,
        name: "テストコスト9",
        type: "spirit",
        colors: ["red"],
        cost: 9,
        reduction: [],
        family: ["古竜"],
        levels: [{ level: 1, cores: 1, bp: 9000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PILOT_BRAVE,
        name: "テストパイロットブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveLevels: [{ level: 1, cores: 1, bp: 3000 }],
        braveCondition: { minCost: 1 },
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["パイロット"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_PLAIN_BRAVE,
        name: "テスト非パイロットブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveLevels: [{ level: 1, cores: 1, bp: 3000 }],
        braveCondition: { minCost: 1 },
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["剣刃"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST3_BRAVE,
        name: "テストコスト3ブレイヴ",
        type: "brave",
        braveKind: "normal",
        braveLevels: [{ level: 1, cores: 1, bp: 2000 }],
        braveCondition: { minCost: 1 },
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    },
    {
        cardId: T_COST7_MAGIC,
        name: "テストコスト7破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 7,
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
                id: `${T_COST7_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1, filter: {} },
            },
        ],
    },
    {
        cardId: T_COST8_MAGIC,
        name: "テストコスト8破壊マジック",
        type: "magic",
        colors: ["red"],
        cost: 8,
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
                id: `${T_COST8_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "destroy", count: 1, filter: {} },
            },
        ],
    },
    {
        cardId: T_FLASH_MAGIC,
        name: "テストフラッシュドローマジック",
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
                id: `${T_FLASH_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_SUMMON_MAGIC,
        name: "テスト効果召喚マジック",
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
                id: `${T_SUMMON_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free", pick: {} },
            },
        ],
    },
    {
        cardId: T_SPIRIT_BURST,
        name: "テストスピリットバースト",
        type: "spirit",
        colors: ["red"],
        cost: 4,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 4000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [
            {
                id: `${T_SPIRIT_BURST}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_MAGIC_BURST,
        name: "テストマジックバースト",
        type: "magic",
        colors: ["red"],
        cost: 4,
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
                id: `${T_MAGIC_BURST}-e1`,
                kind: "burst",
                event: "ownLifeDamaged",
                action: { type: "draw", count: 1 },
            },
        ],
    },
    {
        cardId: T_LIFE_LOSS_MAGIC,
        name: "テストライフ減少マジック",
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
                id: `${T_LIFE_LOSS_MAGIC}-e1`,
                kind: "magic",
                timing: "flash",
                action: { type: "lifeCrush", count: 1, dest: "reserve" },
            },
        ],
    },
]
for (const c of fixtures) CARD_DB.set(c.cardId, c)

function mustAct(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], msg: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${msg}: ${err}`)
}

function mkGame(interactive = false): GameState {
    const s = createGame("part2482", { p1: "P1", p2: "P2" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 2
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.deck = Array(40).fill(VANILLA)
    s.players.p2.deck = Array(40).fill(VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    return s
}

function drainChoices(s: GameState, pick: (c: NonNullable<GameState["pendingChoice"]>) => unknown, max = 20): number {
    let steps = 0
    while (s.pendingChoice && steps < max) {
        steps += 1
        const c = s.pendingChoice
        const ans = pick(c)
        if (ans === "skip") {
            mustAct(s, c.pid, { type: "resolveChoice" }, `skip choice (${c.prompt})`)
        } else if (typeof ans === "number") {
            mustAct(s, c.pid, { type: "resolveChoice", cardIndex: ans }, `cardIndex choice (${c.prompt})`)
        } else if (typeof ans === "string") {
            if (c.kind === "option") {
                mustAct(s, c.pid, { type: "resolveChoice", option: ans }, `option choice (${c.prompt})`)
            } else {
                mustAct(s, c.pid, { type: "resolveChoice", instanceId: ans }, `target choice (${c.prompt})`)
            }
        } else {
            // true/default: 各 kind の先頭候補を選ぶ
            if (c.kind === "option") {
                const opt = c.options?.[0]
                if (opt !== undefined) mustAct(s, c.pid, { type: "resolveChoice", option: opt }, `default option (${c.prompt})`)
                else mustAct(s, c.pid, { type: "resolveChoice" }, `default option skip (${c.prompt})`)
            } else if (c.kind === "card") {
                mustAct(s, c.pid, { type: "resolveChoice", cardIndex: 0 }, `default card (${c.prompt})`)
            } else {
                const first = c.candidates?.[0]
                if (first) mustAct(s, c.pid, { type: "resolveChoice", instanceId: first }, `default target (${c.prompt})`)
                else mustAct(s, c.pid, { type: "resolveChoice" }, `default skip (${c.prompt})`)
            }
        }
    }
    assert(!s.pendingChoice, `pendingChoice remained after ${max} steps: ${s.pendingChoice?.prompt}`)
    return steps
}

// ============================================================
// 1. CB13-049 セラヴィーガンダム / CB13-049_B セラヴィーガンダム［トランザム］
// ============================================================
{
    // 1-1: 相手手札4枚以上でコスト3・3枚以下でコスト5（変更なし=undefined）
    const s = mkGame()
    s.players.p1.hand = [CB13_049]
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    assert(zoneCardCostAs(s, "p1", CARD_DB.get(CB13_049)!, "hand") === undefined, "049: 相手手札3枚ならコスト5のまま")
    s.players.p2.hand.push(VANILLA)
    assert(zoneCardCostAs(s, "p1", CARD_DB.get(CB13_049)!, "hand") === 3, "049: 相手手札4枚ならコスト3")

    // 1-2: CB持ちが相手効果破壊で疲労残存、非CBやバトル破壊では残れない
    const s2 = mkGame()
    putOnField(s2, "p1", CB13_049, 1)
    const cbAlly = putOnField(s2, "p1", T_CB_SP, 1)
    const nonCb = putOnField(s2, "p1", T_COST4_SP, 1)
    destroySpirit(s2, "p1", cbAlly.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === cbAlly.instanceId && sp.isRested), "049: CB持ちは相手効果破壊で疲労残存")
    destroySpirit(s2, "p1", nonCb.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === nonCb.instanceId), "049: 非CBは残れない")

    // 1-3: 零転醒（Lv2・カウント0）→転醒時回復＆相手創界神コア全ボイド→フラッシュコスト4以下全破壊→自エンドで転醒前戻し（コア維持）
    const s3 = mkGame(true)
    const sera = putOnField(s3, "p1", CB13_049, 3) // Lv2
    const oppGw = putOnField(s3, "p2", GW_PLAIN, 4)
    const oppC4 = putOnField(s3, "p2", T_COST4_SP, 1)
    const oppC7 = putOnField(s3, "p2", T_COST7_SP, 1)
    s3.phase = "attack"
    mustAct(s3, "p1", { type: "attack", instanceId: sera.instanceId }, "049: attack")
    drainChoices(s3, () => true)
    assert(sera.cardId === CB13_049_B, "049: 零転醒して裏面に")
    assert(s3.players.p1.count === 0, "049_B: カウントしない")
    assert(!sera.isRested, "049_B: 転醒時回復")
    assert(oppGw.cores === 0, "049_B: 相手創界神コア全ボイド")

    // フラッシュ（相手優先権パス→自分のフラッシュで049_B-e3起動）
    mustAct(s3, "p2", { type: "pass" }, "049_B: p2 pass")
    mustAct(s3, "p1", { type: "activateAbility", instanceId: sera.instanceId, effectId: "CB13-049_B-e3" }, "049_B: バトル中フラッシュ発動")
    drainChoices(s3, () => true)
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppC4.instanceId), "049_B: コスト4以下破壊")
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppC7.instanceId), "049_B: コスト7生存")

    // バトル終えてエンドステップへ
    mustAct(s3, "p2", { type: "pass" }, "p2 pass2")
    mustAct(s3, "p1", { type: "pass" }, "p1 pass2")
    mustAct(s3, "p2", { type: "takeLife" }, "p2 takeLife")
    drainChoices(s3, () => true)
    mustAct(s3, "p1", { type: "endTurn" }, "049_B: to end step")
    drainChoices(s3, () => true)
    assert(sera.cardId === CB13_049 && sera.cores === 3, "049_B: エンドステップでコア維持し転醒前へ戻る")
}

// ============================================================
// 2. CB13-051 アルヴァトーレ / CB13-051_B アルヴァアロン
// ============================================================
{
    // 2-1: 国連軍アタック時2枚破棄→スピリット破棄でコスト5以下破壊
    const s = mkGame()
    putOnField(s, "p1", CB13_051, 1)
    const koku = putOnField(s, "p1", T_KOKUREN_SP, 1)
    const oppC4 = putOnField(s, "p2", T_COST4_SP, 1)
    s.players.p2.deck = [VANILLA, VANILLA, T_FLASH_MAGIC, T_FLASH_MAGIC]
    s.phase = "attack"
    mustAct(s, "p1", { type: "attack", instanceId: koku.instanceId }, "051: 国連軍アタック")
    assert(s.players.p2.deck.length === 2, "051: 相手デッキ2枚破棄")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC4.instanceId), "051: スピリット破棄でコスト5以下破壊")

    // 2-2: 相手効果による場離れで零転醒＋コア1個置き→転醒時最低コスト破壊→アタック時7枚破棄＆手札マジック封じ
    const s2 = mkGame(true)
    const alva = putOnField(s2, "p1", CB13_051, 2) // 転醒＋1コアでLv2(3コア)になる
    const oppLow = putOnField(s2, "p2", T_COST4_SP, 1)
    const oppHigh = putOnField(s2, "p2", T_COST7_SP, 1)
    s2.players.p2.hand = [T_FLASH_MAGIC]
    destroySpirit(s2, "p1", alva.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    drainChoices(s2, () => true)
    assert(alva.cardId === CB13_051_B, "051: 場離れで零転醒")
    assert(s2.players.p1.count === 0, "051_B: カウントしない")
    assert(alva.cores === 3, "051: リザーブからコア1個置きで3コア(Lv2)")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "051_B: 最低コスト破壊")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppHigh.instanceId), "051_B: 高コスト生存")

    const deckBefore = s2.players.p2.deck.length
    s2.phase = "attack"
    mustAct(s2, "p1", { type: "attack", instanceId: alva.instanceId }, "051_B: attack")
    drainChoices(s2, () => true)
    assert(s2.players.p2.deck.length === deckBefore - 7, "051_B: アタック時7枚破棄")
    const castDenied = handleAction(s2, "p2", { type: "castMagic", handIndex: 0 })
    assert(castDenied !== null, "051_B Lv2: アタック中は相手が手札マジック使用不可")
}

// ============================================================
// 3. CB13-052 ダブルオーガンダム / CB13-052_B ダブルオーガンダム［トランザム］
// ============================================================
{
    // 3-1: 武力介入（相手アタックステップのフラッシュ召喚）＆召喚時CB全員最高Lv
    const s = mkGame()
    s.turnPlayer = "p2"
    s.phase = "attack"
    const oppAtk = putOnField(s, "p2", T_COST4_SP, 1)
    const cb1 = putOnField(s, "p1", T_CB_SP, 1) // 本来Lv1
    s.players.p1.hand = [CB13_052]
    mustAct(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }, "052: opp attack")
    mustAct(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB13-052-e1" } }, "052: 武力介入で召喚")
    const oo = s.players.p1.field.spirits.find((sp) => sp.cardId === CB13_052)!
    assert(oo !== undefined, "052: フィールドに召喚された")
    assert(currentLevel(cb1).level === 3, "052: CB味方が最高Lv3扱い")
    assert(currentLevel(oo).level === 3, "052: 自身も最高Lv3扱い")

    // 3-2: アタックで零転醒→転醒時シンボル追加選択→スピリットバースト封じ（マジックバーストは可）→エンドステップ手札戻り
    const s2 = mkGame(true)
    const oo2 = putOnField(s2, "p1", CB13_052, 3) // Lv2
    s2.players.p2.burst = T_SPIRIT_BURST
    s2.phase = "attack"
    mustAct(s2, "p1", { type: "attack", instanceId: oo2.instanceId }, "052: attack")
    drainChoices(s2, (c) => {
        if (c.kind === "option") {
            const sym = c.options?.find((o) => o.includes("シンボル"))
            return sym ?? c.options?.[0] ?? true
        }
        return true
    })
    assert(oo2.cardId === CB13_052_B, "052: 零転醒して裏面に")
    assert(instanceSymbolCount(oo2) === 2, "052_B: 青シンボル+1で計2シンボル")
    const p2HandBefore = s2.players.p2.hand.length
    mustAct(s2, "p2", { type: "pass" }, "052_B: p2 pass")
    mustAct(s2, "p1", { type: "pass" }, "052_B: p1 pass")
    mustAct(s2, "p2", { type: "takeLife" }, "052_B: takeLife")
    // スピリットバーストは発動宣言できても効果を発揮できず（ドローも召喚も起きず）トラッシュへ行く
    drainChoices(s2, () => true)
    assert(s2.players.p2.hand.length === p2HandBefore, "052_B: スピリットバーストのドローは発揮されない")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.cardId === T_SPIRIT_BURST), "052_B: スピリットバーストは召喚されない")

    // エンドステップで手札に戻る
    mustAct(s2, "p1", { type: "endTurn" }, "052_B: to end step")
    drainChoices(s2, () => true)
    assert(s2.players.p1.hand.includes(CB13_052), "052_B: エンドステップで手札に戻る（表面ID）")
}

// ============================================================
// 4. CB13-X04 フリーダムガンダム［ハイマットフルバースト］
// ============================================================
{
    // 4-1: チェンジ（合計40以下バウンス＋ブレイヴコスト無視でコスト5の白1色と回復入替。混色・コスト6は対象外）
    const s = mkGame(true)
    const white5 = putOnField(s, "p1", T_COST5_WHITE_SP, 2)
    white5.isRested = true
    const br3 = putOnField(s, "p1", T_COST3_BRAVE, 0)
    s.players.p1.field.spirits.pop()
    attachBrave(s, "p1", white5, br3) // 合体後コスト8だがブレイヴ無視でコスト5！
    const white6 = putOnField(s, "p1", T_COST6_WHITE_SP, 1)
    const mix5 = putOnField(s, "p1", T_COST5_MIX_SP, 1)
    const opp1 = putOnField(s, "p2", T_COST8_SP, 1)
    const opp2 = putOnField(s, "p2", T_COST9_SP, 1)
    s.players.p1.hand = [CB13_X04]
    s.phase = "main"
    mustAct(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB13-X04-e1" }, "X04: チェンジ使用")
    // 「好きなだけ」：1体ずつ選び、0体でもやめられる
    assert(s.pendingChoice?.optional === true && s.pendingChoice.candidates.length === 2, "X04: 戻すスピリットを選べて、やめることもできる")
    let swapCandidates: string[] = []
    drainChoices(s, (c) => {
        if (c.prompt.includes("入れ替える")) swapCandidates = c.candidates ?? []
        if (c.kind === "target") return c.candidates?.[0] ?? "skip"
        if (c.kind === "option") return c.options?.[0] ?? true
        return true
    })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "X04: 相手コスト8バウンス")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "X04: 相手コスト9バウンス")
    assert(swapCandidates.includes(white5.instanceId), "X04: ブレイヴ合体コスト5白1色は入替候補")
    assert(!swapCandidates.includes(white6.instanceId), "X04: コスト6白1色は入替不可")
    assert(!swapCandidates.includes(mix5.instanceId), "X04: 混色コスト5は入替不可")
    const x04 = s.players.p1.field.spirits.find((sp) => sp.cardId === CB13_X04)!
    assert(x04 !== undefined && !x04.isRested, "X04: 回復状態で入れ替わった")

    // 4-2: PS装甲コスト7以下（コスト7破壊は無効・コスト8破壊は有効）
    const s2 = mkGame()
    const f1 = putOnField(s2, "p1", CB13_X04, 2) // Lv2
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.reserve = 20
    s2.players.p2.hand = [T_COST7_MAGIC, T_COST8_MAGIC]
    mustAct(s2, "p2", { type: "castMagic", handIndex: 0 }, "X04: cost7 magic")
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === f1.instanceId), "X04: PS装甲でコスト7効果を受けない")
    mustAct(s2, "p2", { type: "castMagic", handIndex: 0 }, "X04: cost8 magic")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === f1.instanceId), "X04: コスト8効果は受ける")

    // 4-3: Lv2-3 フラッシュ（お互いのアタックステップ、ターン1回）：回復or白シンボル+1
    const s3 = mkGame(true)
    const f3 = putOnField(s3, "p1", CB13_X04, 2) // Lv2
    s3.phase = "attack"
    mustAct(s3, "p1", { type: "attack", instanceId: f3.instanceId }, "X04: attack")
    mustAct(s3, "p2", { type: "pass" }, "X04: p2 pass")
    mustAct(s3, "p1", { type: "activateAbility", instanceId: f3.instanceId, effectId: "CB13-X04-e3" }, "X04: e3 1回目")
    drainChoices(s3, (c) => (c.kind === "option" ? c.options?.[0] ?? true : true))
    assert(!f3.isRested, "X04: e3で回復")
    mustAct(s3, "p2", { type: "pass" }, "X04: p2 pass 2")
    const second = handleAction(s3, "p1", { type: "activateAbility", instanceId: f3.instanceId, effectId: "CB13-X04-e3" })
    assert(second !== null, "X04: e3はターン1回のため2回目不可")
}

// ============================================================
// 5. CB13-X05 アルケーガンダム (C13B-16)
// ============================================================
{
    // 5-1: スピリットのアタックによるライフ減少で1コスト召喚（効果ライフ減少では不可）
    const s = mkGame(true)
    s.players.p1.hand = [CB13_X05]
    s.players.p2.hand = [T_LIFE_LOSS_MAGIC]
    s.turnPlayer = "p2"
    s.phase = "main"
    mustAct(s, "p2", { type: "castMagic", handIndex: 0 }, "X05: 効果ライフ減少")
    assert(!s.pendingChoice, "X05: 効果によるライフ減少では誘発しない")
    const oppAtk = putOnField(s, "p2", T_COST4_SP, 1)
    s.phase = "attack"
    mustAct(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }, "X05: opp attack")
    mustAct(s, "p1", { type: "pass" }, "p1 pass")
    mustAct(s, "p2", { type: "pass" }, "p2 pass")
    mustAct(s, "p1", { type: "takeLife" }, "X05: スピリットアタックでライフ減少")
    assert(s.pendingChoice !== null, "X05: スピリットアタックのライフ減少で手札召喚確認が出る")
    drainChoices(s, () => true)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB13_X05), "X05: 1コスト支払って召喚成功")

    // 5-2: メインステップのスピリット破壊でも召喚できる
    const s2 = mkGame(true)
    s2.players.p1.hand = [CB13_X05]
    const victim = putOnField(s2, "p2", T_COST4_SP, 1)
    destroySpirit(s2, "p2", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic" })
    assert(s2.pendingChoice !== null, "X05: メインステップのスピリット破壊で手札召喚確認が出る")
    drainChoices(s2, () => true)
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === CB13_X05), "X05: 破壊誘発で召喚成功")

    // 5-3: payUpToCostTiers（1コスト・2コスト・3コスト・ターン1回・相手ターン3段不可・消滅払い不可）
    // (a) 消滅払い不可
    const s3a = mkGame(true)
    const ar0 = putOnField(s3a, "p1", CB13_X05, 1)
    s3a.players.p1.reserve = 0
    s3a.phase = "attack"
    mustAct(s3a, "p1", { type: "attack", instanceId: ar0.instanceId }, "X05: attack 0core")
    mustAct(s3a, "p2", { type: "pass" }, "p2 pass")
    assert(
        handleAction(s3a, "p1", { type: "activateAbility", instanceId: ar0.instanceId, effectId: "CB13-X05-e2" }) !== null,
        "X05: 消滅する支払いは不可",
    )

    // (b) 1コスト支払い：コスト7以下破壊のみ（回復せず・3段なし）
    const s3b = mkGame(true)
    const ar1 = putOnField(s3b, "p1", CB13_X05, 1)
    const opp7 = putOnField(s3b, "p2", T_COST7_SP, 1)
    s3b.players.p2.hand = [VANILLA, VANILLA]
    const oppLifeBefore1 = s3b.players.p2.life
    const oppDeckBefore1 = s3b.players.p2.deck.length
    s3b.phase = "attack"
    mustAct(s3b, "p1", { type: "attack", instanceId: ar1.instanceId }, "X05: attack 1cost")
    mustAct(s3b, "p2", { type: "pass" }, "p2 pass")
    mustAct(s3b, "p1", { type: "activateAbility", instanceId: ar1.instanceId, effectId: "CB13-X05-e2" }, "X05: activate 1cost")
    drainChoices(s3b, (c) => (c.kind === "option" ? (c.effectCostPay ? "支払う" : "1コスト支払う") : c.candidates?.[0] ?? true))
    assert(!s3b.players.p2.field.spirits.some((sp) => sp.instanceId === opp7.instanceId), "X05 1コスト: コスト7以下破壊")
    assert(ar1.isRested, "X05 1コスト: 回復しない")
    assert(s3b.players.p2.life === oppLifeBefore1 && s3b.players.p2.deck.length === oppDeckBefore1, "X05 1コスト: 3段は出ない")

    // (c) 3コスト支払い（1回目：全3段、2回目：3段はターン1回で出ないが1・2段は出る）
    const s3c = mkGame(true)
    const ar3 = putOnField(s3c, "p1", CB13_X05, 1)
    const opp7a = putOnField(s3c, "p2", T_COST7_SP, 1)
    const opp7b = putOnField(s3c, "p2", T_COST7_SP, 1)
    s3c.players.p2.hand = [VANILLA, VANILLA]
    const life0 = s3c.players.p2.life
    const deck0 = s3c.players.p2.deck.length
    s3c.phase = "attack"
    mustAct(s3c, "p1", { type: "attack", instanceId: ar3.instanceId }, "X05: attack 3cost")
    mustAct(s3c, "p2", { type: "pass" }, "p2 pass")
    mustAct(s3c, "p1", { type: "activateAbility", instanceId: ar3.instanceId, effectId: "CB13-X05-e2" }, "X05: activate 3cost #1")
    drainChoices(s3c, (c) => (c.kind === "option" ? (c.effectCostPay ? "支払う" : "3コスト支払う") : c.candidates?.[0] ?? true))
    assert(!s3c.players.p2.field.spirits.some((sp) => sp.instanceId === opp7a.instanceId), "X05 3コスト#1: 1段破壊")
    assert(!ar3.isRested, "X05 3コスト#1: 2段回復")
    assert(s3c.players.p2.life === life0 - 1, "X05 3コスト#1: 3段ライフ-1")
    assert(s3c.players.p2.hand.length === 1, "X05 3コスト#1: 3段ハンデス1枚")
    assert(s3c.players.p2.deck.length === deck0 - 6, "X05 3コスト#1: 3段6枚破棄")

    // 同ターン2回目の3コスト支払い：3段は出ない
    mustAct(s3c, "p2", { type: "pass" }, "p2 pass #2")
    mustAct(s3c, "p1", { type: "activateAbility", instanceId: ar3.instanceId, effectId: "CB13-X05-e2" }, "X05: activate 3cost #2")
    drainChoices(s3c, (c) => (c.kind === "option" ? (c.effectCostPay ? "支払う" : "3コスト支払う") : c.candidates?.[0] ?? true))
    assert(!s3c.players.p2.field.spirits.some((sp) => sp.instanceId === opp7b.instanceId), "X05 3コスト#2: 1段破壊は再発揮")
    assert(s3c.players.p2.life === life0 - 1 && s3c.players.p2.hand.length === 1 && s3c.players.p2.deck.length === deck0 - 6, "X05 3コスト#2: 3段はターン1回のため不発")

    // (d) 相手アタックステップ（ブロック時）での3コスト支払い：3段は自分アタックステップ限定のため不発
    const s3d = mkGame(true)
    const arBlk = putOnField(s3d, "p1", CB13_X05, 1)
    const oppAtk3 = putOnField(s3d, "p2", T_COST7_SP, 1)
    s3d.players.p2.hand = [VANILLA, VANILLA]
    const lifeOpp = s3d.players.p2.life
    const deckOpp = s3d.players.p2.deck.length
    s3d.turnPlayer = "p2"
    s3d.phase = "attack"
    mustAct(s3d, "p2", { type: "attack", instanceId: oppAtk3.instanceId }, "X05 blk: opp attack")
    mustAct(s3d, "p1", { type: "pass" }, "p1 pass")
    mustAct(s3d, "p2", { type: "pass" }, "p2 pass")
    mustAct(s3d, "p1", { type: "block", instanceId: arBlk.instanceId }, "X05 blk: block")
    mustAct(s3d, "p1", { type: "activateAbility", instanceId: arBlk.instanceId, effectId: "CB13-X05-e2" }, "X05 blk: activate 3cost")
    drainChoices(s3d, (c) => (c.kind === "option" ? (c.effectCostPay ? "支払う" : "3コスト支払う") : c.candidates?.[0] ?? true))
    assert(!arBlk.isRested, "X05 blk: 2段回復は発揮")
    assert(s3d.players.p2.life === lifeOpp && s3d.players.p2.hand.length === 2 && s3d.players.p2.deck.length === deckOpp, "X05 blk: 相手ターンは3段不発")

    // (e) 別のスピリットのコアを選んで払う＆自身の最後のコアは選べない（effectCostPay + sourceKeep）
    const s3e = mkGame(true)
    const arE = putOnField(s3e, "p1", CB13_X05, 1)
    const allyE = putOnField(s3e, "p1", VANILLA, 3)
    const opp7E = putOnField(s3e, "p2", T_COST7_SP, 1)
    s3e.players.p1.reserve = 0
    s3e.phase = "attack"
    mustAct(s3e, "p1", { type: "attack", instanceId: arE.instanceId }, "X05 manual: attack")
    mustAct(s3e, "p2", { type: "pass" }, "X05 manual: p2 pass")
    mustAct(s3e, "p1", { type: "activateAbility", instanceId: arE.instanceId, effectId: "CB13-X05-e2" }, "X05 manual: activate")
    assert(s3e.pendingChoice?.kind === "option" && s3e.pendingChoice.effectCostPay === undefined, "X05 manual: まずコスト数選択")
    mustAct(s3e, "p1", { type: "resolveChoice", option: "2コスト支払う" }, "X05 manual: pick 2cost")
    assert(s3e.pendingChoice?.effectCostPay?.need === 2, "X05 manual: effectCostPay(need=2)が立つ")
    assert(
        s3e.pendingChoice?.effectCostPay?.sourceKeep?.instanceId === arE.instanceId,
        "X05 manual: sourceKeep に自身が設定される",
    )
    assert(
        handleAction(s3e, "p1", {
            type: "resolveChoice",
            option: "支払う",
            paySources: [
                { instanceId: arE.instanceId, count: 1 },
                { instanceId: allyE.instanceId, count: 1 },
            ],
        }) !== null,
        "X05 manual: 自身の最後のコアは支払いに選べない",
    )
    mustAct(
        s3e,
        "p1",
        {
            type: "resolveChoice",
            option: "支払う",
            paySources: [{ instanceId: allyE.instanceId, count: 2 }],
        },
        "X05 manual: 別スピリットから2コア支払い",
    )
    drainChoices(s3e, (c) => c.candidates?.[0] ?? true)
    assert(allyE.cores === 1 && arE.cores === 1, "X05 manual: 別スピリットから2コア消費・自身は1コア維持")
    assert(!s3e.players.p2.field.spirits.some((sp) => sp.instanceId === opp7E.instanceId), "X05 manual: 1段破壊")
    assert(!arE.isRested, "X05 manual: 2段回復")

    // (f) 支払いの欄でやめる：何も起きず、ターン1回の回数も減らない
    const s3f = mkGame(true)
    const arF = putOnField(s3f, "p1", CB13_X05, 1)
    const opp7F = putOnField(s3f, "p2", T_COST7_SP, 1)
    s3f.players.p1.reserve = 3
    s3f.players.p2.hand = [VANILLA, VANILLA]
    const lifeF0 = s3f.players.p2.life
    const deckF0 = s3f.players.p2.deck.length
    s3f.phase = "attack"
    mustAct(s3f, "p1", { type: "attack", instanceId: arF.instanceId }, "X05 cancel: attack")
    mustAct(s3f, "p2", { type: "pass" }, "X05 cancel: p2 pass")
    mustAct(s3f, "p1", { type: "activateAbility", instanceId: arF.instanceId, effectId: "CB13-X05-e2" }, "X05 cancel: activate #1")
    mustAct(s3f, "p1", { type: "resolveChoice", option: "3コスト支払う" }, "X05 cancel: pick 3cost")
    assert(s3f.pendingChoice?.effectCostPay?.need === 3 && s3f.pendingChoice.optional === true, "X05 cancel: 支払い画面が任意で立つ")
    mustAct(s3f, "p1", { type: "resolveChoice" }, "X05 cancel: skip payment")
    assert(s3f.pendingChoice === null && s3f.players.p1.reserve === 3, "X05 cancel: コア消費なし")
    assert(arF.isRested && s3f.players.p2.field.spirits.some((sp) => sp.instanceId === opp7F.instanceId), "X05 cancel: 1・2段とも不発")
    assert(
        s3f.players.p2.life === lifeF0 && s3f.players.p2.hand.length === 2 && s3f.players.p2.deck.length === deckF0,
        "X05 cancel: 3段も不発",
    )
    // やめた後、同ターンにもう一度3コスト払えば3段がちゃんと出る（ターン1回が減っていない）
    mustAct(s3f, "p2", { type: "pass" }, "X05 cancel: p2 pass #2")
    mustAct(s3f, "p1", { type: "activateAbility", instanceId: arF.instanceId, effectId: "CB13-X05-e2" }, "X05 cancel: activate #2")
    drainChoices(s3f, (c) => (c.kind === "option" ? (c.effectCostPay ? "支払う" : "3コスト支払う") : c.candidates?.[0] ?? true))
    assert(
        s3f.players.p2.life === lifeF0 - 1 && s3f.players.p2.hand.length === 1 && s3f.players.p2.deck.length === deckF0 - 6,
        "X05 cancel: やめた後はターン1回が残っており3段が発揮する",
    )

    // (g) [ソウルコア]も支払いに使える
    const s3g = mkGame(true)
    const arG = putOnField(s3g, "p1", CB13_X05, 1)
    const opp7G = putOnField(s3g, "p2", T_COST7_SP, 1)
    s3g.players.p1.reserve = 1
    s3g.players.p1.soulCore = { zone: "reserve" }
    s3g.phase = "attack"
    mustAct(s3g, "p1", { type: "attack", instanceId: arG.instanceId }, "X05 soul: attack")
    mustAct(s3g, "p2", { type: "pass" }, "X05 soul: p2 pass")
    mustAct(s3g, "p1", { type: "activateAbility", instanceId: arG.instanceId, effectId: "CB13-X05-e2" }, "X05 soul: activate")
    mustAct(s3g, "p1", { type: "resolveChoice", option: "1コスト支払う" }, "X05 soul: pick 1cost")
    assert(s3g.pendingChoice?.effectCostPay?.need === 1, "X05 soul: effectCostPay(need=1)が立つ")
    mustAct(
        s3g,
        "p1",
        { type: "resolveChoice", option: "支払う", paySoulCoreFromReserve: true },
        "X05 soul: pay with soul core",
    )
    drainChoices(s3g, (c) => c.candidates?.[0] ?? true)
    assert((s3g.players.p1.soulCore.zone as string) === "trash", "X05 soul: ソウルコアがトラッシュへ移動して支払い完了")
    assert(!s3g.players.p2.field.spirits.some((sp) => sp.instanceId === opp7G.instanceId), "X05 soul: 1段破壊が発揮")
}

// ============================================================
// 6. CB13-X06 ダブルオーライザー (C13B-17)
// ============================================================
{
    // 6-1: 召喚時CBコアブ＋ガンダム2体以上で相手手札すべてをオープンして手元へ（手札保護は残る）
    const s = mkGame()
    const g1 = putOnField(s, "p1", T_GUNDAM_CB_SP, 1)
    const g2 = putOnField(s, "p1", T_GUNDAM_CB_SP, 1)
    s.players.p1.hand = [CB13_X06]
    s.players.p2.hand = [VANILLA, T_COST4_SP, HAND_IMMUNE_SP]
    mustAct(s, "p1", { type: "summon", handIndex: 0 }, "X06: summon")
    const riser = s.players.p1.field.spirits.find((sp) => sp.cardId === CB13_X06)!
    assert(g1.cores === 2 && g2.cores === 2 && riser.cores === 2, "X06: CB全員にボイドから1コアずつ")
    assert(s.players.p2.tegamoto.length === 2, "X06: 手札保護以外の2枚が相手手元へ")
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === HAND_IMMUNE_SP, "X06: 手札保護カードは手札に残る")

    // 6-2: ガンダムが1体以下なら手元送りは起きない
    const sNo = mkGame()
    putOnField(sNo, "p1", T_GUNDAM_CB_SP, 1)
    sNo.players.p1.hand = [CB13_X06]
    sNo.players.p2.hand = [VANILLA, T_COST4_SP]
    mustAct(sNo, "p1", { type: "summon", handIndex: 0 }, "X06: summon 1gundam")
    assert(sNo.players.p2.tegamoto.length === 0 && sNo.players.p2.hand.length === 2, "X06: ガンダム1体のみなら手元送りなし")

    // 6-3: アタック時Lv2（手元1枚破棄＋コスト8以下破壊＋バトル終了時トラッシュのガンダム3枚デッキ下で回復）
    riser.cores = 3 // Lv2
    const opp8 = putOnField(s, "p2", T_COST8_SP, 1)
    s.players.p1.trashCards = [T_GUNDAM_CB_SP, T_GUNDAM_CB_SP, T_GUNDAM_CB_SP]
    const tegBefore = s.players.p2.tegamoto.length
    s.phase = "attack"
    mustAct(s, "p1", { type: "attack", instanceId: riser.instanceId }, "X06: attack")
    assert(s.players.p2.tegamoto.length === tegBefore - 1, "X06: 相手手元1枚破棄")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp8.instanceId), "X06: コスト8以下破壊")
    mustAct(s, "p2", { type: "pass" }, "p2 pass")
    mustAct(s, "p1", { type: "pass" }, "p1 pass")
    mustAct(s, "p2", { type: "takeLife" }, "takeLife")
    assert(!riser.isRested, "X06: バトル終了時にガンダム3枚デッキ下で回復")
    assert(s.players.p1.trashCards.length === 0, "X06: トラッシュのガンダム3枚がデッキ下へ戻った")
}

// ============================================================
// 7. CB13-XX01 ユニコーンガンダム［覚醒］ (C13B-18)
// ============================================================
{
    // 7-1: 系統「パイロット」ブレイヴ（合体中）が相手効果破壊→すべて手札に戻して無償召喚
    const s = mkGame(true)
    const host = putOnField(s, "p1", T_COST4_SP, 1)
    const pBr = putOnField(s, "p1", T_PILOT_BRAVE, 0)
    s.players.p1.field.spirits.pop()
    attachBrave(s, "p1", host, pBr)
    s.players.p1.hand = [CB13_XX01]
    destroyCombinedBraves(s, "p1", [{ host, brave: pBr }], { sourcePid: "p2", sourceType: "magic" })
    assert(s.pendingChoice !== null, "XX01: パイロットブレイヴ破壊で召喚確認が出る")
    drainChoices(s, () => true)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB13_XX01), "XX01: 無償召喚成功")
    assert(s.players.p1.hand.includes(T_PILOT_BRAVE), "XX01: 破壊されたパイロットブレイヴが手札に戻った")

    // 7-2: 非パイロットブレイヴや自分の破壊では誘発しない
    const sNo = mkGame(true)
    const host2 = putOnField(sNo, "p1", T_COST4_SP, 1)
    const plainBr = putOnField(sNo, "p1", T_PLAIN_BRAVE, 0)
    sNo.players.p1.field.spirits.pop()
    attachBrave(sNo, "p1", host2, plainBr)
    sNo.players.p1.hand = [CB13_XX01]
    destroyCombinedBraves(sNo, "p1", [{ host: host2, brave: plainBr }], { sourcePid: "p2", sourceType: "magic" })
    assert(!sNo.pendingChoice, "XX01: 非パイロットブレイヴ破壊では誘発しない")

    // 7-3: Lv2-3 お互いのアタックステップで相手の効果/バースト召喚封じ（手札保護は召喚可・自分の効果召喚は可）
    const s3 = mkGame()
    const uni = putOnField(s3, "p1", CB13_XX01, 2) // Lv2
    s3.players.p2.hand = [T_SUMMON_MAGIC, T_COST4_SP]
    s3.players.p2.burst = T_SPIRIT_BURST
    s3.players.p1.hand = [T_SUMMON_MAGIC, T_COST4_SP]
    s3.phase = "attack"
    mustAct(s3, "p1", { type: "attack", instanceId: uni.instanceId }, "XX01: attack")
    // 相手のフラッシュで効果召喚マジック使用→通常スピリットは召喚不可
    mustAct(s3, "p2", { type: "castMagic", handIndex: 0 }, "XX01: p2 summon magic")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.cardId === T_COST4_SP), "XX01: 相手の効果召喚は不可")
    // 自分のフラッシュで効果召喚マジック使用→自分は召喚できる
    mustAct(s3, "p1", { type: "castMagic", handIndex: 0 }, "XX01: p1 summon magic")
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === T_COST4_SP), "XX01: 自分の効果召喚は阻害されない")
    // 手札保護スピリットなら相手でも召喚可
    s3.players.p2.hand = [T_SUMMON_MAGIC, HAND_IMMUNE_SP]
    mustAct(s3, "p2", { type: "castMagic", handIndex: 0 }, "XX01: p2 summon immune magic")
    assert(s3.players.p2.field.spirits.some((sp) => sp.cardId === HAND_IMMUNE_SP), "XX01: 手札保護スピリットは相手でも効果召喚可")
    // ライフ減少で相手のスピリットバーストが発動しても召喚部分は止められる（ドローは実行される）
    const p2HandBeforeBurst = s3.players.p2.hand.length
    mustAct(s3, "p1", { type: "pass" }, "p1 pass")
    mustAct(s3, "p2", { type: "pass" }, "p2 pass")
    mustAct(s3, "p2", { type: "takeLife" }, "takeLife burst")
    assert(s3.players.p2.hand.length === p2HandBeforeBurst + 1, "XX01: バーストのドロー自体は発揮")
    assert(!s3.players.p2.field.spirits.some((sp) => sp.cardId === T_SPIRIT_BURST), "XX01: バーストのスピリット召喚は不可")

    // 7-4: アタック時・ブロック時（ターン1回）：手札のパイロット1枚を1コスト召喚して回復
    const s4 = mkGame(true)
    const uni4 = putOnField(s4, "p1", CB13_XX01, 2) // Lv2
    s4.players.p1.hand = [T_PILOT_BRAVE]
    s4.phase = "attack"
    mustAct(s4, "p1", { type: "attack", instanceId: uni4.instanceId }, "XX01 e3a: attack")
    drainChoices(s4, (c) => (c.kind === "card" ? 0 : c.kind === "target" ? c.candidates?.[0] ?? "skip" : true))
    assert(!uni4.isRested, "XX01 e3a: パイロット1コスト召喚で回復")
    assert(s4.players.p1.hand.length === 0, "XX01 e3a: パイロットを手札から召喚")

    // ブロック時（相手ターン）
    const s5 = mkGame(true)
    const uni5 = putOnField(s5, "p1", CB13_XX01, 2) // Lv2
    const oppAtk5 = putOnField(s5, "p2", T_COST4_SP, 1)
    s5.players.p1.hand = [T_PILOT_BRAVE]
    s5.turnPlayer = "p2"
    s5.phase = "attack"
    mustAct(s5, "p2", { type: "attack", instanceId: oppAtk5.instanceId }, "XX01 e3b: opp attack")
    mustAct(s5, "p1", { type: "pass" }, "p1 pass")
    mustAct(s5, "p2", { type: "pass" }, "p2 pass")
    mustAct(s5, "p1", { type: "block", instanceId: uni5.instanceId }, "XX01 e3b: block")
    drainChoices(s5, (c) => (c.kind === "card" ? 0 : c.kind === "target" ? c.candidates?.[0] ?? "skip" : true))
    assert(!uni5.isRested, "XX01 e3b: ブロック時パイロット1コスト召喚で回復")
}

console.log("✅ part2482: CB13 u09（7枚10面・C13B-16/17/18）全テスト通過")
