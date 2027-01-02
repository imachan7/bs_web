// smoke パート2501（CB16 u04：CB16-031〜CB16-040・C16A-15・C16A-16）
import { CARD_DB, createGame, createInstance, viewFor } from "../../server/src/logic/GameState"
import { handleAction } from "../../server/src/logic/GameEngine"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { returnSpiritToHand, returnSpiritToDeckBottom } from "../../server/src/logic/bounce"
import { matchesBraveCondition } from "../../shared/rules/level"
import { cantCombineWithBrave } from "../../shared/rules/constraints"
import type { CardData, GameAction, GameState, PlayerId } from "../../server/src/type"
import { assert } from "./helpers"

const CB16_031 = "CB16-031"
const CB16_032 = "CB16-032"
const CB16_033 = "CB16-033"
const CB16_033_B = "CB16-033_B"
const CB16_034 = "CB16-034"
const CB16_035 = "CB16-035"
const CB16_036 = "CB16-036"
const CB16_037 = "CB16-037"
const CB16_038 = "CB16-038"
const CB16_039 = "CB16-039"
const CB16_040 = "CB16-040"
const CB16_040_B = "CB16-040_B"
const CB16_T001 = "CB16-T001"

const T_SPIRIT_C3 = "T2501-SP3"
const T_SPIRIT_C5 = "T2501-SP5"
const T_SPIRIT_C6 = "T2501-SP6"
const T_SPIRIT_C8 = "T2501-SP8"
const T_SPIRIT_LV3 = "T2501-LV3"
const T_STRIKE = "T2501-STRIKE"
const T_IMPULSE = "T2501-IMPULSE"
const T_ZAFT_GW = "T2501-ZAFT-GW"
const T_NEXUS_MOTHERSHIP = "T2501-MOTHERSHIP"
const T_NEXUS_OTHER = "T2501-NEXUS-OTHER"
const T_BRAVE = "T2501-BRAVE"
const T_CB_BLUE = "T2501-CB-BLUE"
const T_CB_MULTI = "T2501-CB-MULTI"
const T_TRINITY = "T2501-TRINITY"
const T_MAGIC_C4 = "T2501-MAG4"
const T_MAGIC_C5 = "T2501-MAG5"
const T_MAGIC_C6 = "T2501-MAG6"
const T_MAGIC_C8 = "T2501-MAG8"
const T_SEAL_SUMMON = "T2501-SEAL-SUMMON"
const T_BURST_ON_SUMMON = "T2501-BURST-SUMMON"
const T_BURST_ON_DESTROY = "T2501-BURST-DESTROY"
const T_SWAP_FROM_HAND = "T2501-SWAP-HAND"

function registerTestCards(): void {
    const defs: CardData[] = [
        {
            cardId: T_SPIRIT_C3,
            name: "テストスピリットC3",
            type: "spirit",
            colors: ["blue"],
            cost: 3,
            reduction: [],
            family: ["MS"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            symbol: ["blue"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_SPIRIT_C5,
            name: "テストスピリットC5",
            type: "spirit",
            colors: ["white"],
            cost: 5,
            reduction: [],
            family: ["MS"],
            levels: [
                { level: 1, cores: 1, bp: 5000 },
                { level: 2, cores: 2, bp: 7000 },
            ],
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_SPIRIT_C6,
            name: "テストスピリットC6",
            type: "spirit",
            colors: ["red"],
            cost: 6,
            reduction: [],
            family: ["MS"],
            levels: [{ level: 1, cores: 1, bp: 15000 }],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_SPIRIT_C8,
            name: "テストスピリットC8",
            type: "spirit",
            colors: ["red"],
            cost: 8,
            reduction: [],
            family: ["MS"],
            levels: [{ level: 1, cores: 1, bp: 20000 }],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_SPIRIT_LV3,
            name: "テストLv3スピリット",
            type: "spirit",
            colors: ["red"],
            cost: 4,
            reduction: [],
            family: ["MS"],
            levels: [
                { level: 1, cores: 1, bp: 3000 },
                { level: 2, cores: 2, bp: 5000 },
                { level: 3, cores: 3, bp: 8000 },
            ],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_STRIKE,
            name: "ストライクガンダムテスト",
            type: "spirit",
            colors: ["white"],
            cost: 4,
            reduction: [],
            family: ["MS", "オーブ"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_IMPULSE,
            name: "インパルスダミー",
            type: "spirit",
            colors: ["white"],
            cost: 4,
            reduction: [],
            family: ["MS", "ザフト"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_ZAFT_GW,
            name: "テストザフト創界神",
            type: "nexus",
            nexusKind: "grandwalker",
            oracle: { targets: [], limit: null },
            coreLimit: null,
            colors: ["white"],
            cost: 2,
            reduction: [],
            family: ["創界神", "ザフト"],
            levels: [{ level: 1, cores: 0, bp: 0 }],
            symbol: ["white"],
            flash: false,
            rarity: "X",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_NEXUS_MOTHERSHIP,
            name: "テスト母艦ネクサス",
            type: "nexus",
            nexusKind: "normal",
            colors: ["white"],
            cost: 3,
            reduction: [],
            family: ["母艦"],
            levels: [{ level: 1, cores: 0, bp: 0 }],
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_NEXUS_OTHER,
            name: "テストその他ネクサス",
            type: "nexus",
            nexusKind: "normal",
            colors: ["red"],
            cost: 3,
            reduction: [],
            family: ["その他"],
            levels: [{ level: 1, cores: 0, bp: 0 }],
            symbol: ["red"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_BRAVE,
            name: "テストブレイヴ",
            type: "brave",
            braveKind: "normal",
            colors: ["white"],
            cost: 4,
            reduction: [],
            family: ["パイロット"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
            braveCondition: { minCost: 4 },
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_CB_BLUE,
            name: "テストCB青1色",
            type: "spirit",
            colors: ["blue"],
            cost: 3,
            reduction: [],
            family: ["CB"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            symbol: ["blue"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_CB_MULTI,
            name: "テストCB青白混色",
            type: "spirit",
            colors: ["blue", "white"],
            cost: 3,
            reduction: [],
            family: ["CB"],
            levels: [{ level: 1, cores: 1, bp: 3000 }],
            symbol: ["blue"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_TRINITY,
            name: "テストトリニティ",
            type: "spirit",
            colors: ["blue"],
            cost: 4,
            reduction: [],
            family: ["MS"],
            levels: [{ level: 1, cores: 1, bp: 4000 }],
            symbol: ["blue"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [],
        },
        {
            cardId: T_MAGIC_C4,
            name: "テストC4破壊マジック",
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
                    id: `${T_MAGIC_C4}-e1`,
                    kind: "magic",
                    timing: "flash",
                    action: { type: "destroy", count: 1 },
                },
            ],
        },
        {
            cardId: T_MAGIC_C5,
            name: "テストC5破壊マジック",
            type: "magic",
            colors: ["red"],
            cost: 5,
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
                    id: `${T_MAGIC_C5}-e1`,
                    kind: "magic",
                    timing: "flash",
                    action: { type: "destroy", count: 1 },
                },
            ],
        },
        {
            cardId: T_MAGIC_C6,
            name: "テストC6破壊マジック",
            type: "magic",
            colors: ["red"],
            cost: 6,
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
                    id: `${T_MAGIC_C6}-e1`,
                    kind: "magic",
                    timing: "flash",
                    action: { type: "destroy", count: 1 },
                },
            ],
        },
        {
            cardId: T_MAGIC_C8,
            name: "テストC8破壊マジック",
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
                    id: `${T_MAGIC_C8}-e1`,
                    kind: "magic",
                    timing: "flash",
                    action: { type: "destroy", count: 1 },
                },
            ],
        },
        {
            cardId: T_SEAL_SUMMON,
            name: "テスト召喚時封じネクサス",
            type: "nexus",
            nexusKind: "normal",
            colors: ["blue"],
            cost: 6,
            reduction: [],
            family: [],
            levels: [{ level: 1, cores: 0, bp: 0 }],
            symbol: ["blue"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [
                {
                    id: `${T_SEAL_SUMMON}-e1`,
                    kind: "globalConstraint",
                    levels: [1],
                    constraint: { type: "noSummonTriggerByCost", maxCost: 99 },
                },
            ],
        },
        {
            cardId: T_BURST_ON_SUMMON,
            name: "テスト召喚時バースト",
            type: "magic",
            colors: ["red"],
            cost: 4,
            reduction: [],
            family: [],
            levels: [],
            symbol: [],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [
                {
                    id: `${T_BURST_ON_SUMMON}-e1`,
                    kind: "burst",
                    event: "opponentSummonEffectResolved",
                    action: { type: "draw", count: 1 },
                },
            ],
        },
        {
            cardId: T_BURST_ON_DESTROY,
            name: "テスト破壊後バースト",
            type: "magic",
            colors: ["red"],
            cost: 4,
            reduction: [],
            family: [],
            levels: [],
            symbol: [],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [
                {
                    id: `${T_BURST_ON_DESTROY}-e1`,
                    kind: "burst",
                    event: "ownSpiritDestroyed",
                    action: { type: "draw", count: 1 },
                },
            ],
        },
        {
            cardId: T_SWAP_FROM_HAND,
            name: "テスト裏向き入れ替え",
            type: "spirit",
            colors: ["white"],
            cost: 5,
            reduction: [],
            family: ["オーブ"],
            levels: [{ level: 1, cores: 1, bp: 5000 }],
            symbol: ["white"],
            flash: false,
            rarity: "C",
            limited: false,
            effect: "",
            effects: [
                {
                    id: `${T_SWAP_FROM_HAND}-e1`,
                    kind: "handSwapWithField",
                    levels: null,
                    timing: "flash",
                    phaseTurn: { phase: "attack", turn: "both" },
                    targetFilter: { family: "オーブ" },
                },
            ],
        },
    ]
    for (const d of defs) CARD_DB.set(d.cardId, d)
}

function makeState(): GameState {
    const deck = { [T_SPIRIT_C3]: 40 }
    const s = createGame("cb16u04", { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function act(s: GameState, pid: PlayerId, action: GameAction): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `行動が拒否された(${action.type}): ${err}`)
}

function passFlashBoth(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && !s.pendingChoice && !s.winner; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}

function run(): void {
    registerTestCards()

    // =========================================================================
    // 1. CB16-031 ソードインパルスガンダム（e1バースト・e2召喚時&換装割り込み・e3 VPS装甲）
    // =========================================================================
    {
        // 1a. バースト：「ザフト」創界神あり → ライフ+1して無償召喚（Q14600）
        const s = makeState()
        s.turnPlayer = "p2"
        s.phase = "attack"
        s.players.p1.field.grandwalkers.push(createInstance(T_ZAFT_GW, 1, 0))
        s.players.p1.burst = CB16_031
        s.players.p1.burstSet = true
        s.players.p1.life = 5
        const att = createInstance(T_SPIRIT_C5, 1, 1)
        s.players.p2.field.spirits.push(att)
        s.players.p2.field.spirits.push(createInstance(T_SPIRIT_C6, 1, 1))
        act(s, "p2", { type: "attack", instanceId: att.instanceId })
        passFlashBoth(s)
        act(s, "p1", { type: "takeLife" })
        for (let i = 0; i < 6 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            act(s, pc.pid, { type: "resolveChoice", option: pc.options?.includes("発動する") ? "発動する" : (pc.options?.[0] ?? "") })
        }
        assert(s.players.p1.life === 5, `ザフト創界神ありでライフ+1（5→4→5）: ${s.players.p1.life}`)
        assert(s.players.p1.field.spirits.some((sp) => sp.cardId === CB16_031), "バーストでCB16-031が無償召喚される")
        // e2召喚時：本来のコスト5以下の相手スピリット(C5)のみ手札に戻り、C6は場に残る
        assert(s.players.p2.hand.includes(T_SPIRIT_C5), "本来のコスト5以下の相手スピリットが手札に戻る")
        assert(s.players.p2.field.spirits.some((sp) => sp.cardId === T_SPIRIT_C6), "本来のコスト6以上は戻らない")
    }
    {
        // 1b. バースト：「ザフト」スピリット/ネクサス0個 → ライフ増えず召喚もできない（Q14601）
        const s = makeState()
        s.turnPlayer = "p2"
        s.phase = "attack"
        s.players.p1.burst = CB16_031
        s.players.p1.burstSet = true
        s.players.p1.life = 5
        const att = createInstance(T_SPIRIT_C5, 1, 1)
        s.players.p2.field.spirits.push(att)
        act(s, "p2", { type: "attack", instanceId: att.instanceId })
        passFlashBoth(s)
        act(s, "p1", { type: "takeLife" })
        for (let i = 0; i < 6 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            act(s, pc.pid, { type: "resolveChoice", option: pc.options?.includes("発動する") ? "発動する" : (pc.options?.[0] ?? "") })
        }
        assert(s.players.p1.life === 4, `ザフト0個時はライフが増えない: ${s.players.p1.life}`)
        assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === CB16_031), "ザフト0個時は召喚できない（Q14601）")
    }
    {
        // 1c. C16A-15：CB16-031 を【換装】(CB16-032)の対象に指定→手札戻り前に召喚時効果割り込み＆相手召喚時バースト発動（Q14602・Q14604）
        const s = makeState()
        s.interactiveTargets = true
        s.phase = "attack"
        const sp31 = createInstance(CB16_031, 1, 2)
        s.players.p1.field.spirits.push(sp31)
        s.players.p1.hand.push(CB16_032)
        s.players.p2.field.spirits.push(createInstance(T_SPIRIT_C5, 1, 1))
        s.players.p2.burst = T_BURST_ON_SUMMON
        s.players.p2.burstSet = true
        const p2HandBefore = s.players.p2.hand.length
        act(s, "p1", { type: "attack", instanceId: sp31.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: `${CB16_032}-e1`, targetInstanceId: sp31.instanceId })
        // 換装のコスト（ボイドから1コア）が先に置かれている（2→3）
        assert(sp31.cores === 3, `換装でボイドから1コア置かれている: ${sp31.cores}`)
        assert(Boolean(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("発揮する")), "手札戻り前に召喚時効果の発揮確認が出る（Q14602）")
        act(s, "p1", { type: "resolveChoice", option: "発揮する" })
        // 相手バースト発動確認（Q14604）
        let burstSaw = false
        for (let i = 0; i < 6 && s.pendingChoice; i++) {
            if (s.pendingChoice.pid === "p2" && s.pendingChoice.options?.includes("発動する")) {
                burstSaw = true
                act(s, "p2", { type: "resolveChoice", option: "発動する" })
            } else {
                act(s, s.pendingChoice.pid, { type: "resolveChoice", option: s.pendingChoice.options?.[0] ?? "" })
            }
        }
        assert(burstSaw, "換装時の召喚時効果発揮で相手の召喚時バーストが反応する（Q14604）")
        assert(s.players.p2.hand.includes(T_SPIRIT_C5), "割り込み召喚時効果でコスト5以下の相手スピリットが手札に戻った")
        assert(s.players.p2.hand.length === p2HandBefore + 2, "手札戻し1枚＋バースト1ドロー")
        assert(sp31.cardId === CB16_032, "入れ替え後はCB16-032になっている")
        assert(s.players.p1.hand.includes(CB16_031), "元のCB16-031は手札に戻った")
    }
    {
        // 1d. C16A-15：召喚時封じ中、CB16-031 の【換装】割り込み召喚時効果は発揮できない（Q14605）
        const s = makeState()
        s.phase = "attack"
        const sp31 = createInstance(CB16_031, 1, 2)
        s.players.p1.field.spirits.push(sp31)
        s.players.p1.hand.push(CB16_032)
        s.players.p2.field.nexuses.push(createInstance(T_SEAL_SUMMON, 1, 0))
        s.players.p2.field.spirits.push(createInstance(T_SPIRIT_C5, 1, 1))
        act(s, "p1", { type: "attack", instanceId: sp31.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: `${CB16_032}-e1`, targetInstanceId: sp31.instanceId })
        assert(sp31.cardId === CB16_032, "換装自体は成立する")
        assert(s.players.p2.field.spirits.some((sp) => sp.cardId === T_SPIRIT_C5), "召喚時封じ中は換装割り込みの召喚時効果が発揮しない（Q14605）")
    }
    {
        // 1e. CB16-031 e3【VPS装甲：コスト5以下】：Lv2で本来のコスト5以下を受けない、Lv1・コスト6以上は受ける
        const s = makeState()
        const sp31Lv2 = createInstance(CB16_031, 1, 2)
        s.players.p1.field.spirits.push(sp31Lv2)
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C5)
        assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === sp31Lv2.instanceId), "Lv2は本来のコスト5以下を受けない")
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C6)
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === sp31Lv2.instanceId), "本来のコスト6以上は受ける")
        const sp31Lv1 = createInstance(CB16_031, 1, 1)
        s.players.p1.field.spirits.push(sp31Lv1)
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C5)
        assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === sp31Lv1.instanceId), "Lv1は受ける")
    }

    // =========================================================================
    // 2. CB16-032 フォースインパルスガンダム（e1換装ターン1回制限・e2 VPS装甲・e3 ブロック時回復）
    // =========================================================================
    {
        const s = makeState()
        s.phase = "attack"
        const sp = createInstance(T_IMPULSE, 1, 1)
        s.players.p1.field.spirits.push(sp)
        s.players.p1.hand.push(CB16_032, CB16_034)
        const blocker = createInstance(T_SPIRIT_C3, 1, 1)
        s.players.p2.field.spirits.push(blocker)
        act(s, "p1", { type: "attack", instanceId: sp.instanceId })
        act(s, "p2", { type: "pass" })
        // 1回目の【換装】は通る（コア1→2でLv2に上がる）
        act(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: `${CB16_032}-e1`, targetInstanceId: sp.instanceId })
        assert(sp.cardId === CB16_032 && sp.cores === 2 && sp.isRested, "同じ状態（疲労）＋コア+1でCB16-032へ入れ替わった")
        // 同ターン2回目の【換装】（CB16-034）は拒否される（Q1220）
        act(s, "p2", { type: "pass" })
        const err2 = handleAction(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: `${CB16_034}-e1`, targetInstanceId: sp.instanceId })
        assert(err2 !== null, "同ターン2回目の【換装】は使えない（Q1220）")
        // e2 VPS装甲テスト（Lv2）
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C5)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "CB16-032 Lv2はVPS装甲でコスト5以下を受けない")
        // e3 ブロックされたとき回復（Lv2）
        passFlashBoth(s)
        act(s, "p2", { type: "block", instanceId: blocker.instanceId })
        assert(!sp.isRested, "CB16-032 Lv2はブロックされたとき回復する")
    }

    // =========================================================================
    // 3. CB16-033(A)/(B) フォースインパルスガンダム / ソードインパルスガンダム
    // =========================================================================
    {
        // 3a. (A) e1 フラッシュ召喚（ザフト創界神あり・相手バースト破棄・同名ターン1回）＋ e2 VPS装甲 ＋ 零転醒 → (B) e1/e2/e3a/e3b
        const s = makeState()
        s.phase = "attack"
        s.players.p1.field.grandwalkers.push(createInstance(T_ZAFT_GW, 1, 0))
        s.players.p1.hand.push(CB16_033, CB16_033)
        const att = createInstance(T_SPIRIT_C3, 1, 1)
        s.players.p1.field.spirits.push(att)
        s.players.p2.burst = T_BURST_ON_SUMMON
        s.players.p2.burstSet = true
        act(s, "p1", { type: "attack", instanceId: att.instanceId })
        act(s, "p2", { type: "pass" })
        // 1枚目フラッシュ召喚（コア2個置いてLv2）
        act(s, "p1", { type: "summon", handIndex: 0, cores: 2, mode: { kind: "flashSummon", effectId: `${CB16_033}-e1` } })
        assert(s.players.p2.burst === null && !s.players.p2.burstSet, "フラッシュ召喚に成功し相手バースト1つを破棄した（Q14610）")
        const sp33 = s.players.p1.field.spirits.find((x) => x.cardId === CB16_033)!
        assert(sp33 !== undefined, "CB16-033が場に出た")
        // 同ターン2枚目は不可（Q14611）
        act(s, "p2", { type: "pass" })
        const errDup = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: `${CB16_033}-e1` } })
        assert(errDup !== null, "同ターン2枚目のCB16-033はフラッシュ召喚できない（Q14611）")
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        // (A) e2 VPS装甲（Lv2）
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C5)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp33.instanceId), "CB16-033(A) Lv2はVPS装甲でコスト5以下を受けない")
        // 次のバトル：CB16-033(A) Lv2・カウント0でアタック → 零転醒（カウント0のまま）→ (B) e1回復選択＆e3aアタック時バウンス
        s.interactiveTargets = true
        const oppSp1 = createInstance(T_SPIRIT_C5, 1, 1) // BP5000 <= 9000
        const oppSp2 = createInstance(T_SPIRIT_C6, 1, 1) // BP15000 > 9000
        const oppNx = createInstance(T_NEXUS_OTHER, 1, 0)
        s.players.p2.field.spirits.push(oppSp1, oppSp2)
        s.players.p2.field.nexuses.push(oppNx)
        act(s, "p1", { type: "attack", instanceId: sp33.instanceId })
        for (let i = 0; i < 10 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.options?.includes("裏返す")) act(s, pc.pid, { type: "resolveChoice", option: "裏返す" })
            else if (pc.options?.includes("このスピリットは回復する")) act(s, pc.pid, { type: "resolveChoice", option: "このスピリットは回復する" })
            else if (pc.options && pc.options.length > 0) act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
            else if (pc.candidates.length > 0) act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
        assert(sp33.cardId === CB16_033_B, "零転醒でCB16-033(B)へ裏返った")
        assert((s.players.p1.count ?? 0) === 0, "零転醒なのでカウントは0のまま（Q14609）")
        assert(!sp33.isRested, "(B)転醒時で自身回復を選んだ")
        assert(s.players.p2.field.nexuses.length === 1, "二者択一なので相手ネクサスは戻していない")
        // (B) e2 VPS装甲（Lv2）
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C5)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp33.instanceId), "CB16-033(B) Lv2はVPS装甲でコスト5以下を受けない")
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        // (B) e3a アタック時（ターン1回：BP9000以下のoppSp1をデッキ下へ、BP15000のoppSp2は残る）
        s.interactiveTargets = false
        act(s, "p1", { type: "attack", instanceId: sp33.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "(B)アタック時でBP以下の相手スピリットをデッキ下へ")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "自身BP超の相手は戻せない")
        // 同ターン2回目のアタックでは e3a は発動しない（ターン1回）
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        sp33.isRested = false
        const oppSp3 = createInstance(T_SPIRIT_C3, 1, 1)
        s.players.p2.field.spirits.push(oppSp3)
        act(s, "p1", { type: "attack", instanceId: sp33.instanceId })
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp3.instanceId), "同ターン2回目のアタックではe3a不発")
    }
    {
        // 3b. (B) e3b ブロック時バウンス＆(A)カウント1では零転醒不可
        const s = makeState()
        s.turnPlayer = "p2"
        s.phase = "attack"
        const sp33b = createInstance(CB16_033_B, 1, 2)
        const sp33a = createInstance(CB16_033, 1, 2)
        s.players.p1.count = 1
        s.players.p1.field.spirits.push(sp33b, sp33a)
        const oppAtt = createInstance(T_SPIRIT_C5, 1, 1)
        const oppOther = createInstance(T_SPIRIT_C3, 1, 1)
        s.players.p2.field.spirits.push(oppAtt, oppOther)
        act(s, "p2", { type: "attack", instanceId: oppAtt.instanceId })
        passFlashBoth(s)
        act(s, "p1", { type: "block", instanceId: sp33b.instanceId })
        assert(s.players.p2.field.spirits.length === 1, "(B)ブロック時でBP以下の相手1体をデッキ下へ")
        // カウント1で(A)がブロックしても零転醒しない
        passFlashBoth(s)
        const rem = s.players.p2.field.spirits[0]!
        rem.isRested = false
        act(s, "p2", { type: "attack", instanceId: rem.instanceId })
        passFlashBoth(s)
        act(s, "p1", { type: "block", instanceId: sp33a.instanceId })
        assert(sp33a.cardId === CB16_033, "カウント1以上では零転醒できない")
    }

    // =========================================================================
    // 4. CB16-034 ブラストインパルスガンダム（C16A-15：換装＋手札入れ替え時onAttack＋VPS装甲）
    // =========================================================================
    {
        const s = makeState()
        s.interactiveTargets = true
        s.phase = "attack"
        const sp = createInstance(T_IMPULSE, 1, 1)
        s.players.p1.field.spirits.push(sp)
        s.players.p1.hand.push(CB16_034)
        const oppLv1 = createInstance(T_SPIRIT_C3, 1, 1)
        const oppLv2 = createInstance(T_SPIRIT_C5, 1, 2)
        const oppLv3 = createInstance(T_SPIRIT_LV3, 1, 3) // Lv3は対象外
        s.players.p2.field.spirits.push(oppLv1, oppLv2, oppLv3)
        act(s, "p1", { type: "attack", instanceId: sp.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "handSwapWithField", handIndex: 0, effectId: `${CB16_034}-e1`, targetInstanceId: sp.instanceId })
        assert(sp.cardId === CB16_034 && sp.cores === 2, "CB16-034へ入れ替わりコア+1")
        // alsoOnSwapFrom:["hand"] により e2(onAttack) が派生発揮！疲労モードを選ぶ
        for (let i = 0; i < 8 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.options?.includes("Lv1/Lv2の相手のスピリット2体を疲労させる")) {
                act(s, pc.pid, { type: "resolveChoice", option: "Lv1/Lv2の相手のスピリット2体を疲労させる" })
            } else if (pc.candidates.length > 0) {
                act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            } else if (pc.options && pc.options.length > 0) {
                act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
            }
        }
        assert(oppLv1.isRested && oppLv2.isRested, "手札からの換装入れ替え時にLv1/Lv2の相手2体を疲労させた")
        assert(!oppLv3.isRested, "Lv3の相手スピリットは対象外")
        // e3 VPS装甲（Lv2）
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C5)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "CB16-034 Lv2はVPS装甲でコスト5以下を受けない")
        // アタック時でも発揮（手札戻しモード）
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        sp.isRested = false
        s.interactiveTargets = false
        act(s, "p1", { type: "attack", instanceId: sp.instanceId })
        assert(s.players.p2.hand.includes(T_SPIRIT_C3) && s.players.p2.hand.includes(T_SPIRIT_C5), "アタック時にLv1/Lv2の相手2体を手札に戻した")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppLv3.instanceId), "Lv3は手札戻し対象外")
    }

    // =========================================================================
    // 5. CB16-035 ストライクガンダムI.W.S.P.（換装・PS装甲4・バトル終了時バウンス＆自コア2トラッシュ）
    // =========================================================================
    {
        const s = makeState()
        s.phase = "attack"
        const st = createInstance(T_STRIKE, 1, 3)
        s.players.p1.field.spirits.push(st)
        s.players.p1.hand.push(CB16_035)
        const opp = createInstance(T_SPIRIT_C3, 1, 1)
        s.players.p2.field.spirits.push(opp)
        act(s, "p1", { type: "attack", instanceId: st.instanceId })
        assert(st.cardId === CB16_035 && !st.isRested, "ストライクガンダムのアタック時にCB16-035へ回復状態で入れ替わった")
        // e2 PS装甲：コスト4以下を受けない（Lv2＝コア3）
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C4)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === st.instanceId), "CB16-035 Lv2はコスト4以下を受けない")
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        // e3a アタック時バトル終了時：相手1体をデッキ下へ戻し、自身コア2個をトラッシュへ（3→1）
        act(s, "p1", { type: "attack", instanceId: st.instanceId })
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        assert(s.players.p2.field.spirits.length === 0, "バトル終了時に相手スピリット1体をデッキ下へ戻した")
        assert(st.cores === 1 && s.players.p1.trashCores === 2, `戻したとき自身コア2個をトラッシュへ: cores=${st.cores}, trash=${s.players.p1.trashCores}`)
        // 相手0体で戻せなければ自身コアは減らない
        st.cores = 3
        st.isRested = false
        act(s, "p1", { type: "attack", instanceId: st.instanceId })
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        assert(st.cores === 3, "相手0体で戻せなければ自身コアは減らない")
    }
    {
        // CB16-035 e3b ブロック時
        const s = makeState()
        s.turnPlayer = "p2"
        s.phase = "attack"
        const sp35 = createInstance(CB16_035, 1, 3)
        s.players.p1.field.spirits.push(sp35)
        const oppAtt = createInstance(T_SPIRIT_C3, 1, 1)
        const oppOther = createInstance(T_SPIRIT_C5, 1, 1)
        s.players.p2.field.spirits.push(oppAtt, oppOther)
        act(s, "p2", { type: "attack", instanceId: oppAtt.instanceId })
        passFlashBoth(s)
        act(s, "p1", { type: "block", instanceId: sp35.instanceId })
        passFlashBoth(s)
        assert(s.players.p2.field.spirits.length === 0, "ブロック時バトル終了時にも相手をデッキ下へ戻す")
        assert(sp35.cores === 1, "ブロック時にも戻したので自身コア2個がトラッシュへ")
    }

    // =========================================================================
    // 6. CB16-036 ジャスティスガンダム［ファトゥム-00搭乗］（PS装甲7・C16A-16 裏向きスピリット）
    // =========================================================================
    {
        const s = makeState()
        const sp36 = createInstance(CB16_036, 1, 2)
        s.players.p1.field.spirits.push(sp36)
        // e1 PS装甲：コスト7以下を受けない、コスト8以上は受ける
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C6)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp36.instanceId), "CB16-036はコスト7以下を受けない")
        // e2 アタックステップ開始時：裏向きスピリットを1体置く（デッキトップはT_MAGIC_C4にしておく）
        s.players.p1.deck.unshift(T_MAGIC_C4)
        const reserveBefore = s.players.p1.reserve
        act(s, "p1", { type: "nextPhase" }) // main -> attack
        const fdOpt = s.players.p1.field.spirits.find((x) => x.cardId === CB16_T001)
        assert(fdOpt !== undefined, "アタックステップ開始時に裏向きスピリットが置かれた")
        const fd = fdOpt!
        assert(fd.faceDownCardId === T_MAGIC_C4, "元のカードIDが保持されている")
        assert(s.players.p1.reserve === reserveBefore - 1 && fd.cores === 1, "リザーブから1コア置かれた")
        // Q14618: 自分視点では確認でき、相手視点では隠れる
        const vOwn = viewFor(s, { kind: "player", pid: "p1" })
        const vOpp = viewFor(s, { kind: "player", pid: "p2" })
        assert(vOwn.players.p1.field.spirits.find((x) => x.instanceId === fd.instanceId)?.faceDownCardId === T_MAGIC_C4, "自分は表面を確認できる（Q14618）")
        assert(vOpp.players.p1.field.spirits.find((x) => x.instanceId === fd.instanceId)?.faceDownCardId === undefined, "相手からは見えない（Q14618）")
        // PS装甲：コスト7以下（CB16-T001-e1）
        resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "magic", undefined, undefined, T_MAGIC_C6)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === fd.instanceId), "裏向きスピリットも【PS装甲：コスト7以下】を持つ")
        // Q14622: 合体できない
        const brave = createInstance(T_BRAVE, 1, 1)
        assert(!matchesBraveCondition(s, "p1", fd, brave.cardId), "裏向きスピリットは合体できない（Q14622）")
        assert(cantCombineWithBrave(s, "p1", fd, brave.cardId), "cantCombineWithBraveもtrue")
        // Q14619: エンドステップに手札に戻る
        act(s, "p1", { type: "endTurn" })
        assert(!s.players.p1.field.spirits.some((x) => x.instanceId === fd.instanceId), "エンドステップに裏向きスピリットが場から離れた")
        assert(s.players.p1.hand.includes(T_MAGIC_C4), "エンドステップに元のカードが手札に戻った（Q14619）")
    }
    {
        // 6b. Q14620（破壊時表向きトラッシュ＆非スピリットでも破壊後バースト発動）・Q14621（バウンスで破棄されず戻る）・Q14622/23（入れ替え後は合体可＆エンドステップ戻り解除）・Q14625（既存裏向きありでは出せない）
        const s = makeState()
        const sp36 = createInstance(CB16_036, 1, 1)
        s.players.p1.field.spirits.push(sp36)
        s.players.p1.deck.unshift(T_MAGIC_C4)
        s.players.p1.burst = T_BURST_ON_DESTROY
        s.players.p1.burstSet = true
        act(s, "p1", { type: "nextPhase" })
        const fd = s.players.p1.field.spirits.find((x) => x.cardId === CB16_T001)!
        // コスト8の相手効果で破壊 → 表向きトラッシュ＆破壊後バースト発動（Q14620）
        const handBefore = s.players.p1.hand.length
        s.players.p2.hand.push(T_MAGIC_C8)
        act(s, "p1", { type: "attack", instanceId: fd.instanceId })
        s.interactiveTargets = true
        act(s, "p2", { type: "castMagic", handIndex: 0 })
        for (let i = 0; i < 6 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.kind === "target" && pc.candidates.includes(fd.instanceId)) {
                act(s, pc.pid, { type: "resolveChoice", instanceId: fd.instanceId })
            } else if (pc.options?.includes("発動する")) {
                act(s, pc.pid, { type: "resolveChoice", option: "発動する" })
            } else {
                act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            }
        }
        s.interactiveTargets = false
        assert(s.players.p1.trashCards.includes(T_MAGIC_C4), "破壊時は元のカードが表向きでトラッシュへ（Q14620）")
        assert(s.players.p1.hand.length === handBefore + 1, "スピリット以外のカードでも破壊後バースト発動（Q14620）")
        passFlashBoth(s)

        // Q14621: デッキ下バウンスで破棄されずデッキ下へ戻る
        s.phase = "main"
        s.players.p1.deck.unshift(T_SPIRIT_C6)
        act(s, "p1", { type: "nextPhase" })
        const fd2 = s.players.p1.field.spirits.find((x) => x.cardId === CB16_T001)!
        returnSpiritToDeckBottom(s, "p1", fd2)
        assert(s.players.p1.deck[s.players.p1.deck.length - 1] === T_SPIRIT_C6, "バウンス時は破棄されず元のカードがデッキ下に戻る（Q14621）")

        // Q14622/Q14623: 裏向きのまま入れ替え可能、入れ替え後は合体可＆エンドステップ手札戻り解除
        s.phase = "main"
        s.players.p1.deck.unshift(T_SPIRIT_C8)
        act(s, "p1", { type: "nextPhase" })
        const fd3 = s.players.p1.field.spirits.find((x) => x.cardId === CB16_T001)!
        s.players.p1.hand.push(T_SWAP_FROM_HAND)
        act(s, "p1", { type: "attack", instanceId: sp36.instanceId })
        act(s, "p2", { type: "pass" })
        act(s, "p1", { type: "handSwapWithField", handIndex: s.players.p1.hand.indexOf(T_SWAP_FROM_HAND), effectId: `${T_SWAP_FROM_HAND}-e1`, targetInstanceId: fd3.instanceId })
        assert(fd3.cardId === T_SWAP_FROM_HAND && fd3.faceDownCardId === undefined, "裏向きスピリットを効果で入れ替えできた（Q14622）")
        assert(s.players.p1.hand.includes(T_SPIRIT_C8), "元のカードが手札に戻った（Q14622）")
        assert(matchesBraveCondition(s, "p1", fd3, T_BRAVE), "入れ替え後は合体できる（Q14623）")
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        act(s, "p1", { type: "endTurn" })
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === fd3.instanceId), "入れ替え後はエンドステップに手札に戻らない（Q14623）")
    }
    {
        // 6c. Q14625: 既に裏向きスピリット（分身含む）がいるときは出せない
        const s = makeState()
        const sp36 = createInstance(CB16_036, 1, 1)
        const existingBunshin = createInstance(T_SPIRIT_C3, 1, 1)
        existingBunshin.bunshinOf = T_SPIRIT_C5
        s.players.p1.field.spirits.push(sp36, existingBunshin)
        act(s, "p1", { type: "nextPhase" })
        assert(!s.players.p1.field.spirits.some((x) => x.cardId === CB16_T001), "分身がいるときは裏向きスピリットを出せない（Q14625）")
    }

    // =========================================================================
    // 7. CB16-037 ティエレン高機動型（アタック時1枚破棄→コスト1/3/5/7なら1コア）
    // =========================================================================
    {
        const s = makeState()
        s.phase = "attack"
        const sp37 = createInstance(CB16_037, 1, 1)
        s.players.p1.field.spirits.push(sp37)
        s.players.p2.deck.unshift(T_SPIRIT_C3) // コスト3 → 該当
        act(s, "p1", { type: "attack", instanceId: sp37.instanceId })
        assert(sp37.cores === 2, "相手デッキ上コスト3破棄でボイドから自身へ1コア")
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        sp37.isRested = false
        s.players.p2.deck.unshift(T_SPIRIT_C6) // コスト6 → 非該当
        act(s, "p1", { type: "attack", instanceId: sp37.instanceId })
        assert(sp37.cores === 2, "コスト6破棄ではコアが増えない")
    }

    // =========================================================================
    // 8. CB16-038 ユニオンフラッグ（トップガン1(1)＋アタック/ブロック時バトル終了時2ドロー1破棄）
    // =========================================================================
    {
        const s = makeState()
        s.players.p1.hand.push(CB16_038)
        // ブレイヴ以外の自スピリット0体 → メインステップでもトップガン召喚可（Q1415）
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: `${CB16_038}-e1` } })
        const sp38 = s.players.p1.field.spirits.find((x) => x.cardId === CB16_038)!
        assert(sp38 !== undefined, "自スピリット0体時にトップガン召喚成功")
        // 2体目：通常スピリットがいるのでフラッシュ（アタックステップ）ではトップガン不可
        s.phase = "attack"
        s.players.p1.hand.push(CB16_038)
        act(s, "p1", { type: "attack", instanceId: sp38.instanceId })
        act(s, "p2", { type: "pass" })
        const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: `${CB16_038}-e1` } })
        assert(err !== null, "通常スピリットがいるとトップガン召喚不可")
        const handBefore = s.players.p1.hand.length
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        assert(s.players.p1.hand.length === handBefore + 1, "バトル終了時に2ドローして1枚破棄（差し引き+1）")
        // e2b ブロック時
        s.turnPlayer = "p2"
        sp38.isRested = false
        const oppAtt = createInstance(T_SPIRIT_C3, 1, 1)
        s.players.p2.field.spirits.push(oppAtt)
        const handBefore2 = s.players.p1.hand.length
        act(s, "p2", { type: "attack", instanceId: oppAtt.instanceId })
        passFlashBoth(s)
        act(s, "p1", { type: "block", instanceId: sp38.instanceId })
        passFlashBoth(s)
        // BP2000 vs BP3000 で sp38 は破壊されるが、BP上げれば生き残って解決
        assert(s.players.p1.hand.length === handBefore2, "バトル中に破壊されて場を離れていた場合はバトル終了時効果不発")
        // 生き残るブロック時（Lv2 BP3000 vs Lv1 BP2000）
        const sp38Surv = createInstance(CB16_038, 1, 3) // Lv2 BP3000
        s.players.p1.field.spirits.push(sp38Surv)
        const oppWeak = createInstance(CB16_038, 1, 1) // Lv1 BP2000
        oppWeak.tempBpBuff = -1000
        s.players.p2.field.spirits.push(oppWeak)
        const handBefore3 = s.players.p1.hand.length
        act(s, "p2", { type: "attack", instanceId: oppWeak.instanceId })
        passFlashBoth(s)
        act(s, "p1", { type: "block", instanceId: sp38Surv.instanceId })
        passFlashBoth(s)
        assert(s.players.p1.hand.length === handBefore3 + 1, "ブロック時バトル終了時にも2ドロー1破棄")
    }

    // =========================================================================
    // 9. CB16-039 オーバーフラッグ（トップガン2(1)＋召喚時1ドロー→破棄orフラッグ無償召喚・同名ターン1回）
    // =========================================================================
    {
        const s = makeState()
        s.interactiveTargets = true
        s.players.p1.hand.push(CB16_039, CB16_038, CB16_039)
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: `${CB16_039}-e1` } })
        // e2 任意発動 → 1ドロー → 「フラッグ」無償召喚を選ぶ
        for (let i = 0; i < 8 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.options?.includes("発動する") || pc.options?.includes("発揮する")) {
                act(s, pc.pid, { type: "resolveChoice", option: pc.options.includes("発動する") ? "発動する" : "発揮する" })
            } else if (pc.options?.includes("手札の「フラッグ」スピリット1枚を無償召喚する")) {
                act(s, pc.pid, { type: "resolveChoice", option: "手札の「フラッグ」スピリット1枚を無償召喚する" })
            } else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) {
                const hand = s.players[pc.pid].hand
                const idx = pc.cardIndices.find((ci) => hand[ci] === CB16_038)
                act(s, pc.pid, { type: "resolveChoice", cardIndex: idx ?? pc.cardIndices[0]! })
            } else if (pc.options && pc.options.length > 0) {
                act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
            }
        }
        assert(s.players.p1.field.spirits.some((x) => x.cardId === CB16_038), "召喚時1ドローから手札のユニオンフラッグを無償召喚した")
        // 同ターン2体目のオーバーフラッグ召喚時：同名ターン1回制限で不発（Q14628）
        const idx2 = s.players.p1.hand.indexOf(CB16_039)
        const deckBefore = s.players.p1.deck.length
        act(s, "p1", { type: "summon", handIndex: idx2, cores: 1 })
        assert(s.pendingChoice === null && s.players.p1.deck.length === deckBefore, "同ターン2体目の召喚時は不発（Q14628）")
    }

    // =========================================================================
    // 10. CB16-040(A)/(B) リィアン / ガンダムスローネドライ
    // =========================================================================
    {
        const s = makeState()
        s.players.p1.deck.unshift(T_CB_MULTI, T_CB_BLUE, T_TRINITY)
        s.players.p1.hand.push(CB16_040)
        act(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
        assert(s.players.p1.hand.includes(T_CB_BLUE), "青1色「CB」を手札に加えた")
        assert(s.players.p1.hand.includes(T_TRINITY), "「トリニティ」を手札に加えた")
        assert(s.players.p1.trashCards.includes(T_CB_MULTI), "青白混色「CB」は対象外でトラッシュへ破棄")

        // (A) 零転醒：相手ライフ減少時にカウント0のまま裏返る → (B) 転醒時で相手スピリット＆母艦ネクサス破壊
        const sp40 = s.players.p1.field.spirits.find((x) => x.cardId === CB16_040)!
        const oppSpOk = createInstance(T_SPIRIT_C5, 1, 1) // コスト5 <= 5
        const oppSpBig = createInstance(T_SPIRIT_C6, 1, 1) // コスト6 > 5
        const oppNxOk = createInstance(T_NEXUS_MOTHERSHIP, 1, 0)
        const oppNxOther = createInstance(T_NEXUS_OTHER, 1, 0)
        s.players.p2.field.spirits.push(oppSpOk, oppSpBig)
        s.players.p2.field.nexuses.push(oppNxOk, oppNxOther)
        resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
        assert(sp40.cardId === CB16_040_B && (s.players.p1.count ?? 0) === 0, "相手ライフ減少時に零転醒しカウント0のまま（Q14630）")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSpOk.instanceId), "転醒時でコスト5以下スピリット破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSpBig.instanceId), "コスト6以上スピリットは破壊できない")
        assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === oppNxOk.instanceId), "転醒時で母艦ネクサス破壊")
        assert(s.players.p2.field.nexuses.some((x) => x.instanceId === oppNxOther.instanceId), "非該当ネクサスは破壊できない")

        // (B) アタック時(e1b)＆Lv2 fieldEvent(e2)：トラッシュ該当4枚 → 追加で相手ライフ2個リザーブへ
        s.phase = "attack"
        s.players.p1.trashCards.push(T_TRINITY, T_TRINITY, T_TRINITY, T_TRINITY)
        const oppSp3 = createInstance(T_SPIRIT_C3, 1, 1)
        s.players.p2.field.spirits.push(oppSp3)
        s.players.p2.life = 5
        act(s, "p1", { type: "attack", instanceId: sp40.instanceId })
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp3.instanceId), "(B)アタック時でもコスト以下スピリット破壊")
        passFlashBoth(s)
        act(s, "p2", { type: "takeLife" })
        assert(s.players.p2.life === 2, `アタックダメージ1＋トラッシュ4枚÷2=2で計3点減（5→2）: ${s.players.p2.life}`)
    }

    // CB16-039：手札に「フラッグ」が無ければ、召喚を選んで破棄を逃れることはできない
    {
        const s = makeState()
        s.turnPlayer = "p1"
        s.phase = "main"
        s.isFlashTiming = false
        s.interactiveTargets = true
        s.players.p1.reserve = 10
        s.players.p1.hand = [CB16_039]
        s.players.p1.deck = Array.from({ length: 20 }, () => "BS01-002")
        act(s, "p1", { type: "summon", handIndex: 0 })
        let offered = false
        for (let i = 0; i < 10 && s.pendingChoice; i++) {
            const pc = s.pendingChoice
            if (pc.options?.some((o) => o.includes("無償召喚"))) offered = true
            act(s, pc.pid, pc.options?.length ? { type: "resolveChoice", option: pc.options[0]! } : { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        }
        assert(!offered && s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes("BS01-002"), "039: 「フラッグ」が無ければ、ドローした後に手札1枚を破棄する")
    }

    console.log("part2501 PASS ✅")
}

run()
