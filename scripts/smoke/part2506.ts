// smoke パート2506（CB17 u01：CB17-001〜CB17-018・C17A-1・C17A-2）
import { CARD_DB, createGame, createInstance } from "../../server/src/logic/GameState"
import { handleAction } from "../../server/src/logic/GameEngine"
import { effectiveCost } from "../../shared/cost"
import { summonModesFor } from "../../shared/rules/summonModes"
import type { CardData, GameAction, GameState, PlayerId } from "../../server/src/type"
import { assert } from "./helpers"

const CB17_001 = "CB17-001"
const CB17_002 = "CB17-002"
const CB17_003 = "CB17-003"
const CB17_004 = "CB17-004"
const CB17_005 = "CB17-005"
const CB17_006 = "CB17-006"
const CB17_007 = "CB17-007"
const CB17_008 = "CB17-008"
const CB17_009 = "CB17-009"
const CB17_010 = "CB17-010"
const CB17_011 = "CB17-011"
const CB17_012 = "CB17-012"
const CB17_013 = "CB17-013"
const CB17_014 = "CB17-014"
const CB17_015 = "CB17-015"
const CB17_016 = "CB17-016"
const CB17_017 = "CB17-017"
const CB17_018 = "CB17-018"

const T_SP_3000 = "T2506-SP3000"
const T_SP_6000 = "T2506-SP6000"
const T_SP_10000 = "T2506-SP10000"
const T_SP_13000 = "T2506-SP13000"
const T_SP_2SYM = "T2506-SP2SYM"
const T_SP_YELLOW = "T2506-YELLOW"
const T_SP_ONDESTROY = "T2506-ONDESTROY"
const T_SP_METSU = "T2506-METSU"
const T_SP_JIN = "T2506-JIN"
const T_SP_KAMEN_JUKI = "T2506-KAMEN-JUKI"
const T_SP_DOUKI = "T2506-DOUKI"
const T_SP_KAMEN_DOMA = "T2506-KAMEN-DOMA"
const T_NEXUS = "T2506-NEXUS"
const T_NEXUS_TACHIBANA = "T2506-TACHIBANA"
const T_GW_WIZARD = "T2506-GW-WIZARD"
const T_GW_HIBIKI = "T2506-GW-HIBIKI"
const T_BRAVE_KENJIN = "T2506-BRAVE-KENJIN"
const T_ULT_10000 = "T2506-ULT10000"
const T_MAG_BURST_DISC = "T2506-MAG-BDISC"
const T_MAG_TEGA_DISC = "T2506-MAG-TDISC"
const T_MAG_RETURN_TRASH = "T2506-MAG-RET-TRASH"
const T_MAG_RETURN_TEGA = "T2506-MAG-RET-TEGA"
const T_MAG_DESTROY = "T2506-MAG-DESTROY"
const T_MAG_BOUNCE_HAND = "T2506-MAG-BOUNCE-HAND"
const T_MAG_BOUNCE_DECK = "T2506-MAG-BOUNCE-DECK"

function registerTestCards(): void {
    const defs: CardData[] = [
        {
            cardId: T_SP_3000, name: "テスト3000", type: "spirit", colors: ["red"], cost: 2, reduction: [],
            family: ["剣使"], levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["red"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_6000, name: "テスト6000", type: "spirit", colors: ["red"], cost: 4, reduction: [],
            family: ["地竜"], levels: [{ level: 1, cores: 1, bp: 6000 }], symbol: ["red"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_10000, name: "テスト10000", type: "spirit", colors: ["red"], cost: 6, reduction: [],
            family: ["地竜"], levels: [{ level: 1, cores: 1, bp: 10000 }], symbol: ["red"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_13000, name: "テスト13000", type: "spirit", colors: ["red"], cost: 7, reduction: [],
            family: ["地竜"], levels: [{ level: 1, cores: 1, bp: 13000 }], symbol: ["red"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_2SYM, name: "テスト2シンボル", type: "spirit", colors: ["red"], cost: 5, reduction: [],
            family: ["地竜"], levels: [{ level: 1, cores: 1, bp: 8000 }], symbol: ["red", "red"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_YELLOW, name: "テスト黄シンボル", type: "spirit", colors: ["yellow"], cost: 2, reduction: [],
            family: ["想獣"], levels: [{ level: 1, cores: 1, bp: 2000 }], symbol: ["yellow"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_ONDESTROY, name: "テスト破壊時ドロー", type: "spirit", colors: ["red"], cost: 3, reduction: [],
            family: ["地竜"], levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["red"],
            flash: false, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2506-OD-e1", kind: "triggered", trigger: "onDestroy", levels: [1], optional: false, action: { type: "draw", count: 1 } }],
        },
        {
            cardId: T_SP_METSU, name: "仮面ライダー滅 テスト", type: "spirit", colors: ["purple"], cost: 2, reduction: [],
            family: ["仮面", "冥主"], levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["purple"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_JIN, name: "仮面ライダー迅 テスト", type: "spirit", colors: ["purple"], cost: 2, reduction: [],
            family: ["仮面", "冥主"], levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["purple"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_KAMEN_JUKI, name: "テスト仮面呪鬼", type: "spirit", colors: ["purple"], cost: 2, reduction: [],
            family: ["仮面", "呪鬼"], levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["purple"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_DOUKI, name: "テスト動器機獣", type: "spirit", colors: ["purple"], cost: 2, reduction: [],
            family: ["動器", "機獣"], levels: [{ level: 1, cores: 1, bp: 2000 }], symbol: ["purple"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_SP_KAMEN_DOMA, name: "テスト仮面導魔", type: "spirit", colors: ["red"], cost: 3, reduction: [],
            family: ["仮面", "導魔"], levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["yellow"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_NEXUS, name: "テストネクサス", type: "nexus", nexusKind: "normal", colors: ["red"], cost: 3, reduction: [],
            family: [], levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["red"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_NEXUS_TACHIBANA, name: "甘味処「たちばな」", type: "nexus", nexusKind: "normal", colors: ["purple"], cost: 3, reduction: [],
            family: [], levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["purple"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_GW_WIZARD, name: "変身!! 仮面ライダーウィザード", type: "nexus", nexusKind: "grandwalker",
            oracle: { targets: [], limit: null }, coreLimit: null,
            colors: ["red"], cost: 2, reduction: [], family: ["創界神", "仮面"],
            levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["red"],
            flash: false, rarity: "CP", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_GW_HIBIKI, name: "変身!! 仮面ライダー響鬼", type: "nexus", nexusKind: "grandwalker",
            oracle: { targets: [], limit: null }, coreLimit: null,
            colors: ["purple"], cost: 2, reduction: [], family: ["創界神", "仮面"],
            levels: [{ level: 1, cores: 0, bp: 0 }], symbol: ["purple"],
            flash: false, rarity: "CP", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_BRAVE_KENJIN, name: "テスト剣刃ブレイヴ", type: "brave", braveKind: "normal", colors: ["red"], cost: 4, reduction: [],
            family: ["剣刃"], levels: [{ level: 1, cores: 1, bp: 3000 }], symbol: ["red"],
            braveCondition: { minCost: 3 }, braveLevels: [{ level: 1, cores: 0, bp: 4000 }],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_ULT_10000, name: "テストアルティメット", type: "ultimate", colors: ["red"], cost: 6, reduction: [],
            family: ["新生"], levels: [{ level: 3, cores: 1, bp: 10000 }], symbol: ["ultimate"],
            flash: false, rarity: "C", limited: false, effect: "", effects: [],
        },
        {
            cardId: T_MAG_BURST_DISC, name: "バースト破棄マジック", type: "magic", colors: ["red"], cost: 0, reduction: [],
            family: [], levels: [], symbol: [], flash: true, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2506-MBD-e1", kind: "magic", timing: "main", action: { type: "discard", side: "opponent", from: "burst", count: 1 } }],
        },
        {
            cardId: T_MAG_TEGA_DISC, name: "手元破棄マジック", type: "magic", colors: ["red"], cost: 0, reduction: [],
            family: [], levels: [], symbol: [], flash: true, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2506-MTD-e1", kind: "magic", timing: "main", action: { type: "discard", side: "opponent", from: "tegamoto", count: 1 } }],
        },
        {
            cardId: T_MAG_RETURN_TRASH, name: "トラッシュ回収マジック", type: "magic", colors: ["purple"], cost: 0, reduction: [],
            family: [], levels: [], symbol: [], flash: false, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2506-MRT-e1", kind: "magic", timing: "main", action: { type: "moveCards", from: "trash", dest: "hand", count: 1 } }],
        },
        {
            cardId: T_MAG_RETURN_TEGA, name: "手元回収マジック", type: "magic", colors: ["purple"], cost: 0, reduction: [],
            family: [], levels: [], symbol: [], flash: false, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2506-MRTG-e1", kind: "magic", timing: "main", action: { type: "moveCards", from: "tegamoto", dest: "hand", count: 1 } }],
        },
        {
            cardId: T_MAG_DESTROY, name: "破壊マジック", type: "magic", colors: ["red"], cost: 0, reduction: [],
            family: [], levels: [], symbol: [], flash: true, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2506-MD-e1", kind: "magic", timing: "main", action: { type: "destroy", count: 1, filter: { kinds: ["spirit"] } } }],
        },
        {
            cardId: T_MAG_BOUNCE_HAND, name: "手札バウンスマジック", type: "magic", colors: ["white"], cost: 0, reduction: [],
            family: [], levels: [], symbol: [], flash: true, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2506-MBH-e1", kind: "magic", timing: "main", action: { type: "return", to: "hand", count: 1 } }],
        },
        {
            cardId: T_MAG_BOUNCE_DECK, name: "デッキバウンスマジック", type: "magic", colors: ["white"], cost: 0, reduction: [],
            family: [], levels: [], symbol: [], flash: true, rarity: "C", limited: false, effect: "",
            effects: [{ id: "T2506-MBD2-e1", kind: "magic", timing: "main", action: { type: "return", to: "deckBottom", count: 1 } }],
        },
    ]
    for (const d of defs) CARD_DB.set(d.cardId, d)
}

function makeState(phase: GameState["phase"] = "main", turnPlayer: PlayerId = "p1"): GameState {
    const deck = { [T_SP_6000]: 40 }
    const s = createGame("cb17u01", { p1: "P1", p2: "P2" }, { p1: deck, p2: deck })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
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

function attachBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const b = createInstance(braveCardId, 1, 0)
    b.braveCombined = true
    ;(host.braveRefs ??= []).push({ instanceId: b.instanceId, slot: "single" })
    s.players[pid].field.combinedBraves.push(b)
    return b
}

function drainChoices(s: GameState, picker?: (pc: NonNullable<GameState["pendingChoice"]>) => GameAction | null): void {
    for (let i = 0; i < 25 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const custom = picker?.(pc)
        if (custom) {
            act(s, pc.pid, custom)
            continue
        }
        if (pc.options?.length) {
            const pref = pc.options.find((o) => o === "発動する" || o === "発揮する" || o === "アタックする" || o === "はい" || o === "手札に戻す" || o === "召喚する") ?? pc.options[0]!
            act(s, pc.pid, { type: "resolveChoice", option: pref })
        } else if (pc.candidates?.length) {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else if (pc.cardIndices?.length) {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        } else {
            act(s, pc.pid, { type: "resolveChoice" })
        }
    }
}

function testCB17_001(): void {
    // 動く：召喚時相手ネクサス破壊→1ドロー
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_001)
    s1.players.p2.field.nexuses.push(createInstance(T_NEXUS, 1, 0))
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.field.nexuses.length === 0, "CB17-001 e1: opponent nexus destroyed")
    assert(s1.players.p1.hand.length === 1, "CB17-001 e1: drew 1 after destroy")

    // 動かない：相手ネクサス無し→ドローなし
    const s2 = makeState()
    s2.players.p1.hand.push(CB17_001)
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.hand.length === 0, "CB17-001 e1: no draw when no nexus")

    // Lv2耐性（破壊・手札戻し・デッキ戻し） vs Lv1は破壊される
    const s3 = makeState("main", "p2")
    s3.players.p1.field.spirits.push(createInstance(CB17_001, 2, 3))
    s3.players.p2.hand.push(T_MAG_DESTROY, T_MAG_BOUNCE_HAND, T_MAG_BOUNCE_DECK)
    act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s3.players.p1.field.spirits.length === 1, "CB17-001 e2a: Lv2 immune to opponent destroy")
    act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s3.players.p1.field.spirits.length === 1, "CB17-001 e2b: Lv2 immune to opponent hand bounce")
    act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s3.players.p1.field.spirits.length === 1, "CB17-001 e2b: Lv2 immune to opponent deck bounce")

    const s4 = makeState("main", "p2")
    s4.players.p1.field.spirits.push(createInstance(CB17_001, 1, 1))
    s4.players.p2.hand.push(T_MAG_DESTROY)
    act(s4, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s4.players.p1.field.spirits.length === 0, "CB17-001 e2: Lv1 not immune")
}

function testCB17_002(): void {
    // Q14684：同名「仮面ライダーブレイズ ライオン戦記」［2］は拾えない、剣使/剣刃は拾える
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_002)
    s1.players.p1.deck = [CB17_002, T_SP_6000, T_BRAVE_KENJIN, T_SP_6000]
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.length === 1 && s1.players.p1.hand[0] === T_BRAVE_KENJIN, "CB17-002 e1: picked 剣刃, skipped 同名")
    assert(s1.players.p1.trashCards.includes(CB17_002), "CB17-002 e1: same-name trashed")

    // Q14684：3枚中に同名ブレイズしかないなら拾えず全破棄
    const s1b = makeState()
    s1b.players.p1.hand.push(CB17_002)
    s1b.players.p1.deck = [CB17_002, T_SP_6000, T_SP_6000, T_SP_6000]
    act(s1b, "p1", { type: "summon", handIndex: 0 })
    assert(s1b.players.p1.hand.length === 0, "CB17-002 Q14684: cannot pick ［2］ same name")

    // e2：Lv2アタック時 BP5000以下破壊（6000は対象外）
    const s2 = makeState("attack", "p1")
    const self = createInstance(CB17_002, 2, 3)
    s2.players.p1.field.spirits.push(self)
    s2.players.p2.field.spirits.push(createInstance(T_SP_3000, 1, 1), createInstance(T_SP_6000, 1, 1))
    act(s2, "p1", { type: "attack", instanceId: self.instanceId })
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.cardId === T_SP_6000, "CB17-002 e2: destroyed BP<=5000 only")
}

function testCB17_003(): void {
    // C17A-1：黄シンボルでマジック使用の赤軽減を満たす（コスト4・赤2軽減、黄シンボル2つ → 2コスト）
    const s1 = makeState("attack", "p1")
    s1.players.p1.field.spirits.push(createInstance(T_SP_YELLOW, 1, 1), createInstance(T_SP_YELLOW, 1, 1))
    const att = createInstance(T_SP_3000, 1, 1)
    s1.players.p1.field.spirits.push(att)
    s1.players.p2.field.spirits.push(createInstance(T_SP_2SYM, 1, 1), createInstance(T_SP_3000, 1, 1))
    s1.players.p1.hand.push(CB17_003)
    const cData = CARD_DB.get(CB17_003)!
    assert(effectiveCost(s1, "p1", cData, false, [], false, true, false, undefined, undefined, true) === 2, "CB17-003 C17A-1: magic cost reduced by yellow symbols (4->2)")
    assert(effectiveCost(s1, "p1", cData) === 2, "CB17-003 C17A-1: summon cost reduced by yellow symbols (4->2)")
    s1.players.p1.reserve = 2
    s1.players.p1.soulCore = { zone: "trash" }
    act(s1, "p1", { type: "attack", instanceId: att.instanceId })
    act(s1, "p2", { type: "pass" })
    act(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s1.players.p1.reserve === 0, "CB17-003 e2: paid 2 via yellow symbols")
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.field.spirits[0]!.cardId === T_SP_3000, "CB17-003 e2: destroyed 2-symbol spirit only")

    // e3：召喚時3枚オープン（変身ウィザード + 仮面/導魔スピリット）
    const s2 = makeState()
    s2.players.p1.hand.push(CB17_003)
    s2.players.p1.deck = [T_GW_WIZARD, T_SP_KAMEN_DOMA, T_SP_6000, T_SP_6000]
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.hand.includes(T_GW_WIZARD) && s2.players.p1.hand.includes(T_SP_KAMEN_DOMA), "CB17-003 e3: picked wizard GW + 仮面/導魔 spirit")
    assert(s2.players.p1.trashCards.includes(T_SP_6000), "CB17-003 e3: rest trashed")
}

function testCB17_004(): void {
    // e1：トラッシュから同名以外の剣使/剣刃回収
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_004)
    s1.players.p1.trashCards.push(CB17_004, T_BRAVE_KENJIN)
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.length === 1 && s1.players.p1.hand[0] === T_BRAVE_KENJIN, "CB17-004 e1: picked 剣刃, skipped self name")

    // e2：Lv2アタック時 モード0=指定アタック、モード1=BP7000以下破壊
    const s2 = makeState("attack", "p1")
    s2.interactiveTargets = true
    const self = createInstance(CB17_004, 2, 2)
    s2.players.p1.field.spirits.push(self)
    s2.players.p2.field.spirits.push(createInstance(T_SP_6000, 1, 1))
    act(s2, "p1", { type: "attack", instanceId: self.instanceId })
    drainChoices(s2, (pc) => (pc.options?.some((o) => o.includes("破壊")) ? { type: "resolveChoice", option: pc.options.find((o) => o.includes("破壊"))! } : null))
    assert(s2.players.p2.field.spirits.length === 0, "CB17-004 e2 mode1: destroyed BP<=7000")

    const s3 = makeState("attack", "p1")
    s3.interactiveTargets = true
    const self3 = createInstance(CB17_004, 2, 2)
    const opp3 = createInstance(T_SP_10000, 1, 1)
    s3.players.p1.field.spirits.push(self3)
    s3.players.p2.field.spirits.push(opp3)
    act(s3, "p1", { type: "attack", instanceId: self3.instanceId })
    drainChoices(s3, (pc) => (pc.options?.some((o) => o.startsWith("相手のスピリット1体を指定")) ? { type: "resolveChoice", option: pc.options.find((o) => o.startsWith("相手のスピリット1体を指定"))! } : null))
    assert(s3.battle?.directed === true && s3.battle?.blockerInstanceId === opp3.instanceId, "CB17-004 e2 mode0: direct attacked opponent spirit")
}

function testCB17_005(): void {
    // e1：召喚時3枚オープン（セイバー含む + 剣使/剣刃）
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_005)
    s1.players.p1.deck = [CB17_009, T_BRAVE_KENJIN, T_SP_6000, T_SP_6000]
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.includes(CB17_009) && s1.players.p1.hand.includes(T_BRAVE_KENJIN), "CB17-005 e1: picked セイバー + 剣刃")

    // e2：Lv2フラッシュアタック時 剣刃ブレイヴ無償召喚→召喚時再発揮
    const s2 = makeState("attack", "p1")
    const self = createInstance(CB17_005, 2, 3)
    s2.players.p1.field.spirits.push(self)
    s2.players.p1.hand.push(T_BRAVE_KENJIN)
    s2.players.p1.deck = [CB17_009, T_SP_3000, T_SP_6000, T_SP_6000]
    act(s2, "p1", { type: "attack", instanceId: self.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "activateAbility", instanceId: self.instanceId, effectId: "CB17-005-e2" })
    assert(s2.players.p1.hand.includes(CB17_009) && s2.players.p1.hand.includes(T_SP_3000), "CB17-005 e2: fired own onSummon after brave summon")

    // Q14690：コア移動でLv1に下がったら召喚時は再発揮しない
    const s3 = makeState("attack", "p1")
    s3.interactiveTargets = true
    const self3 = createInstance(CB17_005, 2, 3)
    s3.players.p1.field.spirits.push(self3)
    s3.players.p1.reserve = 0
    s3.players.p1.soulCore = { zone: "trash" }
    s3.players.p1.hand.push(T_BRAVE_KENJIN)
    s3.players.p1.deck = [CB17_009, T_SP_3000, T_SP_6000, T_SP_6000]
    act(s3, "p1", { type: "attack", instanceId: self3.instanceId })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "activateAbility", instanceId: self3.instanceId, effectId: "CB17-005-e2" })
    drainChoices(s3, (pc) => {
        if (pc.kind === "target" && pc.optional) return { type: "resolveChoice" } // 合体先を選ばずスピリット状態で召喚
        if (pc.effectCostPay) {
            const opt = pc.options?.find((o) => o.includes("1個")) ?? pc.options![0]!
            return { type: "resolveChoice", option: opt, paySources: [{ instanceId: self3.instanceId, count: 1 }] }
        }
        return null
    })
    assert(self3.cores === 2, `CB17-005 Q14690: self dropped to Lv1 (cores=${self3.cores})`)
    assert(s3.players.p1.hand.length === 0, "CB17-005 Q14690: onSummon did NOT fire at Lv1")
}

function testCB17_006(): void {
    // e1：召喚時 BP4000以下2体破壊
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_006)
    s1.players.p2.field.spirits.push(createInstance(T_SP_3000, 1, 1), createInstance(T_SP_3000, 1, 1), createInstance(T_SP_6000, 1, 1))
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.field.spirits.length === 1 && s1.players.p2.field.spirits[0]!.cardId === T_SP_6000, "CB17-006 e1: destroyed 2 BP<=4000 spirits")

    // e2：Lv2アタック時 ターン1回回復
    const s2 = makeState("attack", "p1")
    const self = createInstance(CB17_006, 2, 4)
    s2.players.p1.field.spirits.push(self)
    act(s2, "p1", { type: "attack", instanceId: self.instanceId })
    assert(!self.isRested, "CB17-006 e2: refreshed on 1st attack")
    passFlashBoth(s2)
    act(s2, "p2", { type: "takeLife" })
    act(s2, "p1", { type: "attack", instanceId: self.instanceId })
    assert(self.isRested, "CB17-006 e2: oncePerTurn - did not refresh on 2nd attack")
}

function testCB17_007(): void {
    // e1a：召喚時 剣刃ブレイヴ召喚→1ドロー
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_007, T_BRAVE_KENJIN)
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.length === 1, "CB17-007 e1a: drew 1 after brave summon")

    // Q14691：召喚時ブレイヴ召喚で自身のコアを取って消滅→ドロー不可
    const s2 = makeState()
    s2.interactiveTargets = true
    s2.players.p1.hand.push(CB17_007, T_BRAVE_KENJIN)
    s2.players.p1.reserve = 6 // cost 5 + 1 core = 6, reserve becomes 0
    s2.players.p1.soulCore = { zone: "trash" }
    act(s2, "p1", { type: "summon", handIndex: 0 })
    const self2 = s2.players.p1.field.spirits[0]!
    drainChoices(s2, (pc) => {
        if (pc.options?.includes("スピリット状態で召喚")) return { type: "resolveChoice", option: "スピリット状態で召喚" }
        if (pc.effectCostPay) {
            const opt = pc.options?.find((o) => o.includes("1個")) ?? pc.options![0]!
            return { type: "resolveChoice", option: opt, paySources: [{ instanceId: self2.instanceId, count: 1 }] }
        }
        return null
    })
    assert(!s2.players.p1.field.spirits.some((f) => f.cardId === CB17_007), "CB17-007 Q14691: self vanished")
    assert(s2.players.p1.hand.length === 0, "CB17-007 Q14691: no draw when self vanished")

    // e1b：破壊時 剣刃ブレイヴ召喚→1ドロー（Q14692：破壊された自身に直接合体不可）
    const s3 = makeState("main", "p2")
    s3.players.p1.field.spirits.push(createInstance(CB17_007, 1, 1))
    s3.players.p1.hand.push(T_BRAVE_KENJIN)
    s3.players.p2.hand.push(T_MAG_DESTROY)
    act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s3.players.p1.field.spirits.some((f) => f.cardId === T_BRAVE_KENJIN), "CB17-007 e1b: brave summoned onDestroy")
    assert(s3.players.p1.hand.length === 1, "CB17-007 e1b: drew 1 onDestroy")

    // e2：【合体中】Lv2アタック時 BP12000以下破壊
    const s4 = makeState("attack", "p1")
    const self4 = createInstance(CB17_007, 2, 3)
    attachBrave(s4, "p1", self4, T_BRAVE_KENJIN)
    s4.players.p1.field.spirits.push(self4)
    s4.players.p2.field.spirits.push(createInstance(T_SP_10000, 1, 1), createInstance(T_SP_13000, 1, 1))
    act(s4, "p1", { type: "attack", instanceId: self4.instanceId })
    assert(s4.players.p2.field.spirits.length === 1 && s4.players.p2.field.spirits[0]!.cardId === T_SP_13000, "CB17-007 e2: destroyed BP<=12000 while combined")
}

function testCB17_008(): void {
    // e1：トラッシュに剣刃ブレイヴがある間はセット中耐性、無ければ破棄される
    const s1 = makeState("main", "p2")
    s1.players.p1.burst = CB17_008
    s1.players.p1.burstSet = true
    s1.players.p1.trashCards.push(T_BRAVE_KENJIN)
    s1.players.p2.hand.push(T_MAG_BURST_DISC)
    act(s1, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s1.players.p1.burst === CB17_008, "CB17-008 e1: burst immune while 剣刃 brave in trash")

    const s1b = makeState("main", "p2")
    s1b.players.p1.burst = CB17_008
    s1b.players.p1.burstSet = true
    s1b.players.p2.hand.push(T_MAG_BURST_DISC)
    act(s1b, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s1b.players.p1.burst === null, "CB17-008 e1: burst discarded without 剣刃 brave in trash")

    // e2：ライフ減少後バースト→未合体S/U破壊（効果封じ）→自身無償召喚
    const s2 = makeState("attack", "p2")
    s2.players.p1.burst = CB17_008
    s2.players.p1.burstSet = true
    const oppComb = createInstance(T_SP_6000, 1, 1)
    attachBrave(s2, "p2", oppComb, T_BRAVE_KENJIN)
    const oppOD = createInstance(T_SP_ONDESTROY, 1, 1)
    s2.players.p2.field.spirits.push(oppComb, oppOD)
    act(s2, "p2", { type: "attack", instanceId: oppComb.instanceId })
    passFlashBoth(s2)
    act(s2, "p1", { type: "takeLife" })
    drainChoices(s2)
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.instanceId === oppComb.instanceId, `CB17-008 e2: destroyed uncombined spirit only (ids=${s2.players.p2.field.spirits.map((x) => x.cardId).join(",")})`)
    assert(s2.players.p2.hand.length === 0, "CB17-008 e2 Q14694: destroyed spirit's onDestroy suppressed")
    assert(s2.players.p1.field.spirits.some((f) => f.cardId === CB17_008), "CB17-008 e2: summoned self from burst")

    // e3：【合体中】Lv2アタック時バトル終了時、相手ライフ1個をリザーブへ
    const s3 = makeState("attack", "p1")
    const self3 = createInstance(CB17_008, 2, 2)
    attachBrave(s3, "p1", self3, T_BRAVE_KENJIN)
    s3.players.p1.field.spirits.push(self3)
    const oppBlocker = createInstance(T_SP_3000, 1, 1)
    s3.players.p2.field.spirits.push(oppBlocker)
    act(s3, "p1", { type: "attack", instanceId: self3.instanceId })
    passFlashBoth(s3)
    act(s3, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    passFlashBoth(s3)
    assert(s3.players.p2.life === 4, "CB17-008 e3: life crushed 1 to reserve at battle end")
}

function testCB17_009(): void {
    // e1：相手による自スピリット破壊後バースト→自身召喚→剣刃ブレイヴ召喚→BP12000以下S/U破壊
    const s1 = makeState("main", "p2")
    s1.players.p1.burst = CB17_009
    s1.players.p1.burstSet = true
    s1.players.p1.field.spirits.push(createInstance(T_SP_3000, 1, 1))
    s1.players.p1.hand.push(T_BRAVE_KENJIN)
    s1.players.p2.field.ultimates.push(createInstance(T_ULT_10000, 3, 1))
    s1.players.p2.hand.push(T_MAG_DESTROY)
    act(s1, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    drainChoices(s1)
    assert(s1.players.p1.field.spirits.some((f) => f.cardId === CB17_009), "CB17-009 e1: summoned self from burst")
    assert(s1.players.p2.field.ultimates.length === 0, "CB17-009 e1: destroyed opponent ultimate BP<=12000")

    // e2：【合体中】Lv2アタック時 自身BP以下破壊＋1ドロー
    const s2 = makeState("attack", "p1")
    const self2 = createInstance(CB17_009, 2, 3)
    attachBrave(s2, "p1", self2, T_BRAVE_KENJIN)
    s2.players.p1.field.spirits.push(self2)
    s2.players.p2.field.spirits.push(createInstance(T_SP_10000, 1, 1))
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "CB17-009 e2: destroyed opponent spirit BP<=selfBp")
    assert(s2.players.p1.hand.length === 1, "CB17-009 e2: drew 1")
}

function testCB17_010(): void {
    // e1：召喚時 剣刃ブレイヴ召喚→相手ネクサス破壊
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_010, T_BRAVE_KENJIN)
    s1.players.p2.field.nexuses.push(createInstance(T_NEXUS, 1, 0))
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.field.nexuses.length === 0, "CB17-010 e1: destroyed opponent nexus")

    // e2：相手によって離れるとき[ソウルコア]をトラッシュへ→手札に戻る
    const s2 = makeState("main", "p2")
    s2.players.p1.field.spirits.push(createInstance(CB17_010, 1, 1))
    s2.players.p2.hand.push(T_MAG_DESTROY)
    act(s2, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    drainChoices(s2)
    assert(s2.players.p1.hand.includes(CB17_010), "CB17-010 e2: returned to hand via soulCore->trash")
    assert(s2.players.p1.soulCore?.zone === "trash", "CB17-010 e2: soulCore moved to trash")

    // e3：Lv2アタック時 BP10000以下破壊→回復（ターン1回）
    const s3 = makeState("attack", "p1")
    const self3 = createInstance(CB17_010, 2, 3)
    s3.players.p1.field.spirits.push(self3)
    s3.players.p2.field.spirits.push(createInstance(T_SP_10000, 1, 1))
    act(s3, "p1", { type: "attack", instanceId: self3.instanceId })
    assert(s3.players.p2.field.spirits.length === 0 && !self3.isRested, "CB17-010 e3: destroyed BP<=10000 and refreshed")
}

function testCB17_011(): void {
    // e1：アタック時 合体ブレイヴ破壊→その後BP10000以下破壊（ブレイヴ破壊でBPが下がったホストも破壊）
    const s1 = makeState("attack", "p1")
    const self1 = createInstance(CB17_011, 1, 1)
    s1.players.p1.field.spirits.push(self1)
    const opp = createInstance(T_SP_10000, 1, 1)
    attachBrave(s1, "p2", opp, T_BRAVE_KENJIN)
    s1.players.p2.field.spirits.push(opp)
    act(s1, "p1", { type: "attack", instanceId: self1.instanceId })
    assert(s1.players.p2.field.spirits.length === 0, "CB17-011 e1: destroyed combined brave then host BP<=10000")

    // e2：【合体中】Lv2アタック時 2枚オープン→剣使/剣刃1枚につき相手ライフ1個リザーブへ→破棄
    const s2 = makeState("attack", "p1")
    const self2 = createInstance(CB17_011, 2, 3)
    attachBrave(s2, "p1", self2, T_BRAVE_KENJIN)
    s2.players.p1.field.spirits.push(self2)
    s2.players.p1.deck = [T_SP_3000, T_BRAVE_KENJIN, T_SP_6000]
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    assert(s2.players.p2.life === 3, "CB17-011 e2: crushed 2 life for 2 剣使/剣刃 revealed")
    assert(s2.players.p1.trashCards.length === 2, "CB17-011 e2: revealed cards trashed")
}

function testCB17_012(): void {
    // e1：トラッシュ・手元から手札に戻せない
    const s1 = makeState()
    s1.players.p1.trashCards.push(CB17_012)
    s1.players.p1.tegamoto.push(CB17_012)
    s1.players.p1.hand.push(T_MAG_RETURN_TRASH, T_MAG_RETURN_TEGA)
    act(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s1.players.p1.trashCards.includes(CB17_012), "CB17-012 e1: cannot return from trash to hand")
    act(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s1.players.p1.tegamoto.includes(CB17_012), "CB17-012 e1: cannot return from tegamoto to hand")

    // e2：【アクセル】トラッシュに仮面+呪鬼/動器+機獣スピリット3枚以上→コア3個以上の相手アタックでライフ減らず＋手元へ
    const s2 = makeState("attack", "p2")
    s2.players.p1.hand.push(CB17_012)
    s2.players.p1.trashCards.push(T_SP_KAMEN_JUKI, T_SP_DOUKI, T_SP_DOUKI)
    const opp3 = createInstance(T_SP_3000, 1, 3)
    const opp2 = createInstance(T_SP_3000, 1, 2)
    s2.players.p2.field.spirits.push(opp3, opp2)
    act(s2, "p2", { type: "attack", instanceId: opp3.instanceId })
    act(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB17-012-e2" })
    passFlashBoth(s2)
    act(s2, "p1", { type: "takeLife" })
    assert(s2.players.p1.tegamoto.includes(CB17_012), "CB17-012 e2: moved to tegamoto")
    assert(s2.players.p1.life === 5, "CB17-012 e2: life guarded from 3-core spirit attack")
    // コア2個のアタックではライフが減る
    act(s2, "p2", { type: "attack", instanceId: opp2.instanceId })
    passFlashBoth(s2)
    act(s2, "p1", { type: "takeLife" })
    assert(s2.players.p1.life === 4, "CB17-012 e2: 2-core spirit attack still reduces life")

    // 動かない：トラッシュ2枚以下ではライフガードも手元移動もしない（Q17104）
    const s2b = makeState("attack", "p2")
    s2b.players.p1.hand.push(CB17_012)
    s2b.players.p1.trashCards.push(T_SP_KAMEN_JUKI, T_SP_DOUKI)
    const opp3b = createInstance(T_SP_3000, 1, 3)
    s2b.players.p2.field.spirits.push(opp3b)
    act(s2b, "p2", { type: "attack", instanceId: opp3b.instanceId })
    act(s2b, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB17-012-e2" })
    passFlashBoth(s2b)
    act(s2b, "p1", { type: "takeLife" })
    assert(s2b.players.p1.tegamoto.length === 0 && s2b.players.p1.trashCards.includes(CB17_012), "CB17-012 e2 Q17104: went to trash when <3 in trash")
    assert(s2b.players.p1.life === 4, "CB17-012 e2: no lifeGuard when <3 in trash")

    // e3：Lv1 自分の手元すべては相手の効果を受けない
    const s3 = makeState("main", "p2")
    s3.players.p1.field.spirits.push(createInstance(CB17_012, 1, 1))
    s3.players.p1.tegamoto.push(T_SP_3000)
    s3.players.p2.hand.push(T_MAG_TEGA_DISC)
    act(s3, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s3.players.p1.tegamoto.length === 1, "CB17-012 e3: tegamoto immune to opponent discard")
}

function testCB17_013(): void {
    // e2：【アクセル】相手スピリット1体のコア2個をリザーブへ＋手元へ
    const s1 = makeState("attack", "p2")
    s1.players.p1.hand.push(CB17_013)
    const opp = createInstance(T_SP_3000, 1, 3)
    s1.players.p2.field.spirits.push(opp)
    act(s1, "p2", { type: "attack", instanceId: opp.instanceId })
    act(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB17-013-e2" })
    assert(opp.cores === 1, "CB17-013 e2: removed 2 cores to reserve")
    assert(s1.players.p1.tegamoto.includes(CB17_013), "CB17-013 e2: moved to tegamoto")

    // e1（C17A-2 anyOf）：条件①「変身!! 仮面ライダー響鬼」で手元からフラッシュ召喚可
    const s2 = makeState("attack", "p2")
    s2.players.p1.tegamoto.push(CB17_013)
    s2.players.p1.field.grandwalkers.push(createInstance(T_GW_HIBIKI, 1, 1))
    const opp2 = createInstance(T_SP_3000, 1, 1)
    s2.players.p2.field.spirits.push(opp2)
    act(s2, "p2", { type: "attack", instanceId: opp2.instanceId })
    const modes2 = summonModesFor(s2, "p1", CB17_013, "tegamoto")
    assert(modes2.length > 0, "CB17-013 e1 C17A-2: flash summon mode available with 変身響鬼 GW")
    act(s2, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: modes2[0]!.mode })
    assert(s2.players.p1.field.spirits.some((f) => f.cardId === CB17_013), "CB17-013 e1 C17A-2: summoned from tegamoto with 変身響鬼 GW")

    // e1（C17A-2 anyOf）：条件②「仮面」と「呪鬼」スピリットで手元からフラッシュ召喚可
    const s3 = makeState("attack", "p2")
    s3.players.p1.tegamoto.push(CB17_013)
    s3.players.p1.field.spirits.push(createInstance(T_SP_KAMEN_JUKI, 1, 1))
    const opp3 = createInstance(T_SP_3000, 1, 1)
    s3.players.p2.field.spirits.push(opp3)
    act(s3, "p2", { type: "attack", instanceId: opp3.instanceId })
    const modes3 = summonModesFor(s3, "p1", CB17_013, "tegamoto")
    assert(modes3.length > 0, "CB17-013 e1 C17A-2: flash summon mode available with 仮面/呪鬼 spirit")
    act(s3, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: modes3[0]!.mode })
    assert(s3.players.p1.field.spirits.some((f) => f.cardId === CB17_013), "CB17-013 e1 C17A-2: summoned from tegamoto with 仮面/呪鬼 spirit")

    // 動かない：どちらも居なければ手元から召喚不可
    const s4 = makeState("attack", "p2")
    s4.players.p1.tegamoto.push(CB17_013)
    const opp4 = createInstance(T_SP_3000, 1, 1)
    s4.players.p2.field.spirits.push(opp4)
    act(s4, "p2", { type: "attack", instanceId: opp4.instanceId })
    const modes4 = summonModesFor(s4, "p1", CB17_013, "tegamoto")
    assert(modes4.length === 0, "CB17-013 e1 C17A-2: no flash summon mode when neither condition met")
}

function testCB17_014(): void {
    // e1：滅/亡/迅スピリット召喚でトラッシュから回収（ターン1回同名）、無関係スピリットは不可
    const s1 = makeState()
    s1.players.p1.trashCards.push(CB17_014, CB17_014)
    s1.players.p1.hand.push(T_SP_3000, T_SP_METSU, T_SP_JIN)
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(!s1.players.p1.hand.includes(CB17_014), "CB17-014 e1: unrelated spirit did not return CB17-014")
    act(s1, "p1", { type: "summon", handIndex: 0 }) // 滅
    drainChoices(s1)
    assert(s1.players.p1.hand.includes(CB17_014), "CB17-014 e1: 滅 returned CB17-014 from trash")
    const idxJin = s1.players.p1.hand.indexOf(T_SP_JIN)
    act(s1, "p1", { type: "summon", handIndex: idxJin })
    drainChoices(s1)
    assert(s1.players.p1.trashCards.includes(CB17_014), "CB17-014 e1: oncePerTurn by name blocked 2nd return")

    // e2：召喚時1ドロー
    const s2 = makeState()
    s2.players.p1.hand.push(CB17_014)
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.hand.length === 1, "CB17-014 e2: drew 1 onSummon")
}

function testCB17_015(): void {
    // e1：召喚時3枚オープン（響鬼含む + 動器/機獣スピリット or 甘味処たちばな）
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_015)
    s1.players.p1.deck = [T_GW_HIBIKI, T_NEXUS_TACHIBANA, T_SP_6000, T_SP_6000]
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.includes(T_GW_HIBIKI) && s1.players.p1.hand.includes(T_NEXUS_TACHIBANA), "CB17-015 e1: picked 響鬼 + たちばな")

    // e2：Lv2アタック時 コア1個リザーブへ→コア1個になったとき破壊（元2個→1個で破壊、元3個→2個で不発）
    const s2 = makeState("attack", "p1")
    const self2 = createInstance(CB17_015, 2, 3)
    s2.players.p1.field.spirits.push(self2)
    s2.players.p2.field.spirits.push(createInstance(T_SP_3000, 1, 2))
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    assert(s2.players.p2.field.spirits.length === 0, "CB17-015 e2: 2->1 core destroyed")

    const s3 = makeState("attack", "p1")
    const self3 = createInstance(CB17_015, 2, 3)
    const opp3 = createInstance(T_SP_3000, 1, 3)
    s3.players.p1.field.spirits.push(self3)
    s3.players.p2.field.spirits.push(opp3)
    act(s3, "p1", { type: "attack", instanceId: self3.instanceId })
    assert(s3.players.p2.field.spirits.length === 1 && opp3.cores === 2, "CB17-015 e2: 3->2 cores NOT destroyed")
}

function testCB17_016(): void {
    // e1：メイン【アクセル】2枚オープン→仮面+呪鬼/動器+機獣1枚手札→残りデッキ上/下→手元へ
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_016)
    s1.players.p1.deck = [T_SP_KAMEN_JUKI, T_SP_6000, T_SP_6000]
    act(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB17-016-e1" })
    assert(s1.players.p1.hand.includes(T_SP_KAMEN_JUKI), "CB17-016 e1: picked 仮面/呪鬼 card")
    assert(s1.players.p1.tegamoto.includes(CB17_016), "CB17-016 e1: moved to tegamoto")

    // e2：手元から召喚で1ドロー、手札から召喚ではドローしない
    act(s1, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(s1.players.p1.hand.length === 2, "CB17-016 e2: drew 1 when summoned from tegamoto")

    const s2 = makeState()
    s2.players.p1.hand.push(CB17_016)
    act(s2, "p1", { type: "summon", handIndex: 0 })
    assert(s2.players.p1.hand.length === 0, "CB17-016 e2: no draw when summoned from hand")
}

function testCB17_017(): void {
    // e1：召喚時 相手コア1個リザーブへ→消滅したらこのターンブロックされない
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_017)
    s1.players.p2.field.spirits.push(createInstance(T_SP_3000, 1, 1))
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p2.field.spirits.length === 0, "CB17-017 e1: opponent spirit vanished")
    s1.phase = "attack"
    const self1 = s1.players.p1.field.spirits[0]!
    const oppBlocker = createInstance(T_SP_3000, 1, 1)
    s1.players.p2.field.spirits.push(oppBlocker)
    act(s1, "p1", { type: "attack", instanceId: self1.instanceId })
    passFlashBoth(s1)
    const err = handleAction(s1, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    assert(err !== null, "CB17-017 e1: unblockable after vanish")

    // e2：Lv3アタックによってライフ減少→追加で相手ライフ1個をトラッシュへ
    const s2 = makeState("attack", "p1")
    const self2 = createInstance(CB17_017, 3, 4)
    s2.players.p1.field.spirits.push(self2)
    s2.players.p2.trashCores = 0
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    passFlashBoth(s2)
    act(s2, "p2", { type: "takeLife" })
    assert(s2.players.p2.life === 3, "CB17-017 e2: reduced 1 by attack + 1 by e2")
    assert(s2.players.p2.trashCores === 1, `CB17-017 e2: extra life core sent to opponent trash (trashCores=${s2.players.p2.trashCores})`)
}

function testCB17_018(): void {
    // e1：召喚時 トラッシュから仮面+呪鬼/動器+機獣スピリット回収（同名ターン1回）
    const s1 = makeState()
    s1.players.p1.hand.push(CB17_018, CB17_018)
    s1.players.p1.trashCards.push(T_SP_DOUKI, T_SP_KAMEN_JUKI)
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.length === 2, "CB17-018 e1: returned 1 spirit from trash")
    act(s1, "p1", { type: "summon", handIndex: 0 })
    assert(s1.players.p1.hand.length === 1, "CB17-018 e1: oncePerTurn by name blocked 2nd return")

    // e2：Lv2 自分のアタックステップ フラッシュ（ターン1回）コア1個リザーブ→コア1個になったら破壊
    const s2 = makeState("attack", "p1")
    const self2 = createInstance(CB17_018, 2, 3)
    s2.players.p1.field.spirits.push(self2)
    s2.players.p2.field.spirits.push(createInstance(T_SP_3000, 1, 2))
    act(s2, "p1", { type: "attack", instanceId: self2.instanceId })
    act(s2, "p2", { type: "pass" })
    act(s2, "p1", { type: "activateAbility", instanceId: self2.instanceId, effectId: "CB17-018-e2" })
    assert(s2.players.p2.field.spirits.length === 0, "CB17-018 e2: 2->1 core destroyed")
}

function run(): void {
    registerTestCards()
    testCB17_001()
    testCB17_002()
    testCB17_003()
    testCB17_004()
    testCB17_005()
    testCB17_006()
    testCB17_007()
    testCB17_008()
    testCB17_009()
    testCB17_010()
    testCB17_011()
    testCB17_012()
    testCB17_013()
    testCB17_014()
    testCB17_015()
    testCB17_016()
    testCB17_017()
    testCB17_018()
    console.log("part2506: CB17-001〜CB17-018 全18枚・C17A-1・C17A-2 OK ✅")
}

run()
