// smoke パート1983（CB02・CB03 u04：割り込み・置き換えのある8枚と FC2-1b/1c/3/5b/8c/9/10 の検証）
import { effectiveCost } from "../../shared/cost"
import {
    act as rawAct,
    assert,
    createGame,
    createInstance as engineCreateInstance,
    destroySpirit,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { matchesPick } from "../../server/src/logic/actions/revealAction"
import { millDeck } from "../../server/src/logic/zones/mill"

function act(state: GameState, pid: PlayerId, action: Parameters<typeof rawAct>[2], label: string): void {
    const err = rawAct(state, pid, action)
    assert(err === null, `${label}（失敗: ${err ?? ""}）`)
}

function createInstance(cardId: string, cores: number) {
    return engineCreateInstance(cardId, 1, cores)
}

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

function makeSpirit(
    cardId: string,
    name: string,
    colors: CardData["colors"],
    cost: number,
    family: string[],
    bp1 = 3000,
    effects: CardData["effects"] = [],
    bp2?: number,
    bp3?: number,
): CardData {
    return {
        cardId,
        name,
        type: "spirit",
        colors,
        cost,
        reduction: [],
        family,
        levels: [
            { level: 1, cores: 1, bp: bp1 },
            { level: 2, cores: 3, bp: bp2 ?? bp1 + 3000 },
            { level: 3, cores: 5, bp: bp3 ?? bp1 + 6000 },
        ],
        symbol: [colors[0]!],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects,
    }
}

const D_DESTROY_DRAW = "ZTEST1983-DESTROY-DRAW"
const D_DESTROY_OWN_MAGIC = "ZTEST1983-DESTROY-MAGIC"
const D_BOUNCE_ALL_MAGIC = "ZTEST1983-BOUNCE-ALL"
const D_CORE_REMOVE_MAGIC = "ZTEST1983-CORE-REMOVE"
const D_TRASH_FREEZE_NEXUS = "ZTEST1983-TRASH-FREEZE"
const D_TENREI = "ZTEST1983-TENREI"
const D_NON_TENREI = "ZTEST1983-NON-TENREI"
const D_LIFE_BURST = "ZTEST1983-LIFE-BURST"
const D_BURST_CARD = "ZTEST1983-BURST-CARD"
const D_VANILLA = "ZTEST1983-VANILLA"
const D_ULTIMATE = "ZTEST1983-ULTIMATE"
const D_KOURIN_COST9 = "ZTEST1983-KOURIN-9"
const D_KOURIN_COST8 = "ZTEST1983-KOURIN-8"
const D_LOW_COST_PERF = "ZTEST1983-LOW-PERF"
const D_CHOSHINKA_HOST = "ZTEST1983-CHOSHINKA-HOST"
const D_MATURE_DESTROYER = "ZTEST1983-MATURE-DESTROYER"
const D_PERF_DESTROYER = "ZTEST1983-PERF-DESTROYER"
const D_PERF_SUMMON_DRAW = "ZTEST1983-PERF-SUMMON-DRAW"

registerCard(
    makeSpirit(D_DESTROY_DRAW, "テスト破壊時ドロー", ["red"], 3, ["成長期"], 3000, [
        {
            id: `${D_DESTROY_DRAW}-e1`,
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ]),
)
registerCard({
    cardId: D_DESTROY_OWN_MAGIC,
    name: "テスト全体破壊マジック",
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
            id: `${D_DESTROY_OWN_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "destroy", all: true },
        },
    ],
})
registerCard({
    cardId: D_BOUNCE_ALL_MAGIC,
    name: "テスト全体バウンスマジック",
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
            id: `${D_BOUNCE_ALL_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "return", to: "hand", all: true },
        },
    ],
})
registerCard({
    cardId: D_CORE_REMOVE_MAGIC,
    name: "テストコア除去マジック",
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
            id: `${D_CORE_REMOVE_MAGIC}-e1`,
            kind: "magic",
            timing: "flash",
            action: { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "all", count: 1 },
        },
    ],
})
registerCard({
    cardId: D_TRASH_FREEZE_NEXUS,
    name: "テストトラッシュ凍結ネクサス",
    type: "nexus",
    nexusKind: "normal",
    colors: ["blue"],
    cost: 3,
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
            id: `${D_TRASH_FREEZE_NEXUS}-e1`,
            kind: "globalConstraint",
            levels: [1],
            constraint: { type: "trashFrozen" },
        },
    ],
})
registerCard(makeSpirit(D_TENREI, "テスト天霊", ["yellow"], 4, ["天霊"], 4000))
registerCard(makeSpirit(D_NON_TENREI, "テスト非天霊", ["red"], 4, ["地竜"], 4000))
registerCard(
    makeSpirit(D_LIFE_BURST, "テストライフ減少バースト", ["yellow"], 4, ["天霊"], 4000, [
        {
            id: `${D_LIFE_BURST}-e1`,
            kind: "burst",
            event: "ownLifeDamaged",
            action: { type: "draw", count: 2 },
        },
    ]),
)
registerCard(
    makeSpirit(D_BURST_CARD, "テストバースト持ち", ["red"], 3, ["地竜"], 3000, [
        {
            id: `${D_BURST_CARD}-e1`,
            kind: "burst",
            event: "ownLifeDamaged",
            action: { type: "draw", count: 1 },
        },
    ]),
)
registerCard(makeSpirit(D_VANILLA, "テストバニラ", ["red"], 3, ["地竜"], 3000, [], 15000, 25000))
registerCard({
    cardId: D_ULTIMATE,
    name: "テストアルティメット",
    type: "ultimate",
    colors: ["red"],
    cost: 8,
    reduction: [],
    family: ["究極体"],
    levels: [
        { level: 3, cores: 1, bp: 10000 },
        { level: 4, cores: 3, bp: 15000 },
    ],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})
registerCard(
    makeSpirit(D_KOURIN_COST9, "テスト煌臨コスト9", ["red"], 9, ["究極体"], 10000, [
        {
            id: `${D_KOURIN_COST9}-e1`,
            kind: "kourin",
            kourinKind: "normal",
            from: ["hand"],
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: {},
            window: { phase: "attack", turn: "both", timing: "flash" },
        },
    ]),
)
registerCard(
    makeSpirit(D_KOURIN_COST8, "テスト煌臨コスト8", ["red"], 8, ["究極体"], 9000, [
        {
            id: `${D_KOURIN_COST8}-e1`,
            kind: "kourin",
            kourinKind: "normal",
            from: ["hand"],
            levels: null,
            soul: "trash",
            onto: "spirit",
            filter: {},
            window: { phase: "attack", turn: "both", timing: "flash" },
        },
    ]),
)
registerCard(makeSpirit(D_LOW_COST_PERF, "テスト低コスト完全体", ["red"], 3, ["完全体"], 4000))
registerCard(
    makeSpirit(D_CHOSHINKA_HOST, "テスト超進化元", ["red"], 4, ["成熟期"], 4000, [
        {
            id: `${D_CHOSHINKA_HOST}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            keyword: "choshinka",
            levels: [1, 2, 3],
            optional: false,
            action: {
                type: "pay",
                cost: { type: "return", to: "hand", target: "self" },
                then: {
                    type: "moveCards",
                    from: "hand",
                    dest: "summon",
                    pay: "free",
                    count: 1,
                    pick: { cardType: "spirit", family: "完全体" },
                    summonedBy: "choshinka",
                },
            },
        },
    ]),
)
registerCard(
    makeSpirit(D_MATURE_DESTROYER, "テスト成熟期破壊", ["blue"], 4, ["成熟期"], 4000, [
        {
            id: `${D_MATURE_DESTROYER}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "destroy", count: 1 },
        },
    ]),
)
registerCard(
    makeSpirit(D_PERF_DESTROYER, "テスト完全体破壊", ["blue"], 6, ["完全体"], 6000, [
        {
            id: `${D_PERF_DESTROYER}-e1`,
            kind: "triggered",
            trigger: "onAttack",
            levels: [1, 2, 3],
            optional: false,
            action: { type: "destroy", count: 1 },
        },
    ]),
)
registerCard(
    makeSpirit(D_PERF_SUMMON_DRAW, "テスト召喚時合体確認完全体", ["red"], 5, ["完全体"], 5000, [
        {
            id: `${D_PERF_SUMMON_DRAW}-e1`,
            kind: "triggered",
            trigger: "onSummon",
            levels: [1, 2, 3],
            optional: false,
            action: {
                type: "if",
                cond: { self: { combined: true } },
                then: { type: "draw", count: 1 },
            },
        },
    ]),
)

function newState(phase: GameState["phase"] = "main", interactive = false): GameState {
    const s = createGame("part1983", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.turn = 2
    s.turnPlayer = "p1"
    s.phase = phase
    s.interactiveTargets = interactive
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    s.players.p1.field.combinedBraves = []
    s.players.p2.field.combinedBraves = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array(20).fill(D_VANILLA)
    s.players.p2.deck = Array(20).fill(D_VANILLA)
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.life = 5
    s.players.p2.life = 5
    return s
}

function chooseOption(s: GameState, pid: PlayerId, label: string, msg: string): void {
    const pc = s.pendingChoice
    assert(pc !== null, `${msg}: pendingChoice が出ている`)
    assert((pc?.options ?? []).includes(label), `${msg}: 選択肢「${label}」がある（候補: ${(pc?.options ?? []).join(" / ")}）`)
    act(s, pid, { type: "resolveChoice", option: label }, msg)
}

// =========================================================================
// 1. CB02-053 ケラモン（FC2-3 handSelfColorless / reviveOnDestroy drawOwn / 超進化）
// =========================================================================
console.log("=== 1. CB02-053 ケラモン ===")
{
    const s = newState("main", false)
    // FC2-3: 手札にあるときは無色扱い（Q12978）
    assert(!matchesPick("CB02-053", { color: "purple" }, undefined, undefined, s, "p1", undefined, "hand"), "053-e1: 手札では紫指定に合致しない")
    assert(!matchesPick("CB02-053", { color: "red" }, undefined, undefined, s, "p1", undefined, "hand"), "053-e1: 手札では赤指定に合致しない")
    assert(matchesPick("CB02-053", { family: "成長期" }, undefined, undefined, s, "p1", undefined, "hand"), "053-e1: 系統指定には合致する")
    assert(matchesPick("CB02-053", { color: "purple" }, undefined, undefined, s, "p1", undefined, "other"), "053-e1: 手札以外では紫として扱われる")

    // e2: 破壊時に1ドローして同じ状態（疲労のまま）で残る・ターン1回
    const kera = createInstance("CB02-053", 1)
    kera.isRested = true
    s.players.p1.field.spirits.push(kera)
    destroySpirit(s, "p1", kera.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === kera.instanceId), "053-e2: 1回目破壊で場に残る")
    assert(kera.isRested === true, "053-e2: 疲労状態のまま同じ状態で残る")
    assert(s.players.p1.hand.length === 1, `053-e2: 1枚ドローした（実測: ${s.players.p1.hand.length}）`)
    // 同一ターン2回目の破壊では oncePerTurn で残らない
    destroySpirit(s, "p1", kera.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === kera.instanceId), "053-e2: 同一ターン2回目破壊では残らない")
    assert(s.players.p1.hand.length === 2, `053-e2: 「ターンに1回」は残る所だけなので、2回目もドローはする（実測: ${s.players.p1.hand.length}）`)

    // e1: 手札では色が無いので、「白のカードのコスト+1」に当たらない（白のスピリットカードは当たる。Q12978）
    const sCost = newState("main", false)
    const costs = (): number[] => ["CB02-053", "CB02-029"].map((id) => effectiveCost(sCost, "p1", getCard(id)))
    const before = costs()
    sCost.players.p2.field.nexuses.push(createInstance("BS01-100", 1))
    const after = costs()
    assert(after[0] === before[0] && after[1] === before[1]! + 1, `053-e1: 白のコスト+1は手札のケラモンに掛からない（${before.join()} → ${after.join()}）`)

    // e2(対話辞退): 任意なので断ればドローせずトラッシュへ
    const sDecline = newState("main", true)
    const keraD = createInstance("CB02-053", 1)
    sDecline.players.p1.field.spirits.push(keraD)
    destroySpirit(sDecline, "p1", keraD.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(sDecline.pendingChoice !== null, "053-e2(対話辞退): 確認が出る")
    act(sDecline, "p1", { type: "resolveChoice" }, "053-e2(対話辞退)")
    assert(!sDecline.players.p1.field.spirits.some((sp) => sp.instanceId === keraD.instanceId), "053-e2(辞退): 断ったので場に残らない")
    assert(sDecline.players.p1.hand.length === 0, "053-e2(辞退): 断ったのでドローしない")

    // e3: Lv2アタック時【超進化：「インフェルモン」】
    const s2 = newState("attack", false)
    const keraLv2 = createInstance("CB02-053", 3)
    s2.players.p1.field.spirits.push(keraLv2)
    s2.players.p1.hand.push("CB02-057")
    act(s2, "p1", { type: "attack", instanceId: keraLv2.instanceId }, "053 Lv2アタック")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-057"), "053-e3: 【超進化】でインフェルモンを無償召喚")
    assert(s2.players.p1.hand.includes("CB02-053"), "053-e3: ケラモンが手札に戻った")

    // Lv1不発確認
    const s3 = newState("attack", false)
    const keraLv1 = createInstance("CB02-053", 1)
    s3.players.p1.field.spirits.push(keraLv1)
    s3.players.p1.hand.push("CB02-057")
    act(s3, "p1", { type: "attack", instanceId: keraLv1.instanceId }, "053 Lv1アタック")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-057"), "053-e3(不発): Lv1では【超進化】しない")
}

// =========================================================================
// 2. CB02-056 クリサリモン（FC2-3 / 召喚時トラッシュ回収 / 超進化）
// =========================================================================
console.log("=== 2. CB02-056 クリサリモン ===")
{
    const s = newState("main", false)
    assert(!matchesPick("CB02-056", { color: "purple" }, undefined, undefined, s, "p1", undefined, "hand"), "056-e1: 手札では無色扱い")
    s.players.p1.hand.push("CB02-056")
    s.players.p1.trashCards.push("CB02-057", "CB02-060", "CB02-053")
    act(s, "p1", { type: "summon", handIndex: 0 }, "056 召喚")
    assert(s.players.p1.hand.includes("CB02-057") && s.players.p1.hand.includes("CB02-060"), "056-e2: トラッシュのインフェルモンとディアボロモンを手札に戻す")
    assert(!s.players.p1.hand.includes("CB02-053") && s.players.p1.trashCards.includes("CB02-053"), "056-e2: ケラモンは対象外なのでトラッシュに残る")

    // e3: Lv2【超進化】
    const s2 = newState("attack", false)
    const chry = createInstance("CB02-056", 2)
    s2.players.p1.field.spirits.push(chry)
    s2.players.p1.hand.push("CB02-057")
    act(s2, "p1", { type: "attack", instanceId: chry.instanceId }, "056 Lv2アタック")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-057"), "056-e3: 【超進化】でインフェルモン召喚")
}

// =========================================================================
// 3. CB02-057 インフェルモン（FC2-3 / 召喚時コア除去 / 破壊耐性 / FC2-1b beforeKeywordPay）
// =========================================================================
console.log("=== 3. CB02-057 インフェルモン ===")
{
    const s = newState("main", false)
    assert(!matchesPick("CB02-057", { color: "purple" }, undefined, undefined, s, "p1", undefined, "hand"), "057-e1: 手札では無色扱い")
    const oppSp = createInstance(D_VANILLA, 3)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p1.hand.push("CB02-057")
    act(s, "p1", { type: "summon", handIndex: 0 }, "057 召喚")
    assert(oppSp.cores === 1 && s.players.p2.reserve === 14, `057-e2: 相手スピリットから2コアをリザーブへ（cores=${oppSp.cores}, reserve=${s.players.p2.reserve}）`)

    // e3: 相手の効果で破壊されない（相手の全体破壊マジックで検証）
    const inf = s.players.p1.field.spirits.find((sp) => sp.cardId === "CB02-057")!
    s.phase = "attack"
    s.turnPlayer = "p2"
    const p2Atk = createInstance(D_VANILLA, 1)
    s.players.p2.field.spirits.push(p2Atk)
    s.players.p2.hand.push(D_DESTROY_OWN_MAGIC)
    act(s, "p2", { type: "attack", instanceId: p2Atk.instanceId }, "057-e3 相手アタック")
    act(s, "p1", { type: "pass" }, "057-e3 p1パス")
    act(s, "p2", { type: "castMagic", handIndex: 0 }, "057-e3 相手全体破壊マジック")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === inf.instanceId), "057-e3: 相手の効果で破壊されない")

    // e4 (FC2-1b) Q12996: コア1個の相手スピリットが【超進化】するとき、コア1個トラッシュ→消滅→【超進化】不発
    const s2 = newState("attack", false)
    s2.turnPlayer = "p2"
    const infLv2 = createInstance("CB02-057", 3) // Lv2
    s2.players.p1.field.spirits.push(infLv2)
    const oppHost1 = createInstance(D_CHOSHINKA_HOST, 1) // コア1個
    s2.players.p2.field.spirits.push(oppHost1)
    s2.players.p2.hand.push(D_PERF_DESTROYER)
    act(s2, "p2", { type: "attack", instanceId: oppHost1.instanceId }, "057-e4 Q12996 相手コア1個で超進化")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.cardId === D_PERF_DESTROYER), "057-e4(Q12996): 消滅したので【超進化】が不発")
    assert(s2.players.p2.trashCards.includes(D_CHOSHINKA_HOST), "057-e4(Q12996): コア0で消滅しトラッシュへ")
    assert(s2.players.p2.trashCores === 1, `057-e4(Q12996): コア1個がトラッシュに置かれた（trashCores=${s2.players.p2.trashCores}）`)

    // e4 (FC2-1b) Q12997: コア3個（Lv2）のケラモンが【超進化】するとき、コア1個トラッシュでLv1に下がるが続行して召喚される
    const s3 = newState("attack", false)
    s3.turnPlayer = "p2"
    const infLv2b = createInstance("CB02-057", 3) // Lv2
    s3.players.p1.field.spirits.push(infLv2b)
    const oppKera = createInstance("CB02-053", 3) // Lv2 (3コア)
    s3.players.p2.field.spirits.push(oppKera)
    s3.players.p2.hand.push("CB02-057")
    act(s3, "p2", { type: "attack", instanceId: oppKera.instanceId }, "057-e4 Q12997 相手コア3個で超進化")
    assert(s3.players.p2.field.spirits.some((sp) => sp.cardId === "CB02-057"), "057-e4(Q12997): Lv1に下がっても消滅していないので【超進化】続行")
    assert(s3.players.p2.trashCores === 1, `057-e4(Q12997): 相手トラッシュにコア1個（trashCores=${s3.players.p2.trashCores}）`)

    // e4 Lv1不発確認
    const s4 = newState("attack", false)
    s4.turnPlayer = "p2"
    const infLv1 = createInstance("CB02-057", 1) // Lv1
    s4.players.p1.field.spirits.push(infLv1)
    const oppHost1b = createInstance(D_CHOSHINKA_HOST, 1)
    s4.players.p2.field.spirits.push(oppHost1b)
    s4.players.p2.hand.push(D_PERF_DESTROYER)
    act(s4, "p2", { type: "attack", instanceId: oppHost1b.instanceId }, "057-e4 Lv1不発テスト")
    assert(s4.players.p2.field.spirits.some((sp) => sp.cardId === D_PERF_DESTROYER), "057-e4(不発): Lv1ではコア除去せず【超進化】成功")
    assert(s4.players.p2.trashCores === 0, "057-e4(不発): 相手トラッシュにコアは置かれない")

    // e4 (FC2-1b) 【進化】でも発火することを確認（コア1個のズバモンがアタックステップ開始時に進化→消滅→不発）
    const s5 = newState("main", false)
    s5.turnPlayer = "p2"
    s5.players.p1.field.spirits.push(createInstance("CB02-057", 3))
    s5.players.p2.field.spirits.push(createInstance("CB03-CP01", 1))
    s5.players.p2.hand.push("CB02-056")
    act(s5, "p2", { type: "nextPhase" }, "057-e4 相手【進化】割り込み")
    assert(!s5.players.p2.field.spirits.some((sp) => sp.cardId === "CB02-056"), "057-e4(進化): コア0消滅で【進化】も不発")
    assert(s5.players.p2.trashCores === 1, `057-e4(進化): 相手トラッシュにコア1個（trashCores=${s5.players.p2.trashCores}）`)
}

// =========================================================================
// 4. CB02-069 グレイソード（FC2-9 onMilledFromDeck intercept / フラッシュ）
// =========================================================================
console.log("=== 4. CB02-069 グレイソード ===")
{
    // Q26256 + 決まったこと#5 + Q26257（トラッシュ凍結下でも手札加入）
    const s = newState("main", false)
    s.players.p2.field.nexuses.push(createInstance(D_TRASH_FREEZE_NEXUS, 1))
    s.players.p1.deck = [D_VANILLA, "CB02-069", D_VANILLA, D_VANILLA, D_VANILLA]
    const milledCount = millDeck(s, "p1", 5, "p2", { sourceType: "spirit" })
    assert(milledCount === 1, `069-e1(決まったこと#5): 破棄枚数にグレイソードを含まない（実測: ${milledCount}）`)
    assert(s.players.p1.hand.includes("CB02-069"), "069-e1(Q26257): トラッシュ凍結中でも直接手札に加わる")
    assert(!s.players.p1.trashCards.includes("CB02-069"), "069-e1: トラッシュには置かれない")
    assert(s.players.p1.deck.length === 3, `069-e1(Q26256): 残り3枚の破棄が止まった（deck=${s.players.p1.deck.length}）`)
    // 同ターンの後続の相手破棄も0枚
    const secondMill = millDeck(s, "p1", 3, "p2", { sourceType: "spirit" })
    assert(secondMill === 0 && s.players.p1.deck.length === 3, "069-e1(Q26256): 同ターンの後続デッキ破棄も止まる")

    // 自分の効果による破棄では発火しない
    const sSelf = newState("main", false)
    sSelf.players.p1.deck = ["CB02-069", D_VANILLA]
    const selfMill = millDeck(sSelf, "p1", 2, "p1", { sourceType: "spirit" })
    assert(selfMill === 2 && sSelf.players.p1.trashCards.includes("CB02-069"), "069-e1(不発): 自分の破棄では通常どおりトラッシュへ")

    // e2: フラッシュで相手1体をデッキ上へ戻し、完全体/究極体のアタックではライフが減らない
    const s2 = newState("attack", true)
    s2.turnPlayer = "p2"
    const oppPerf = createInstance(D_PERF_DESTROYER, 1)
    const oppMature = createInstance(D_NON_TENREI, 1)
    const oppExtra = createInstance(D_VANILLA, 1)
    s2.players.p2.field.spirits.push(oppExtra, oppPerf, oppMature)
    s2.players.p1.hand.push("CB02-069")
    act(s2, "p2", { type: "attack", instanceId: oppPerf.instanceId }, "相手完全体アタック")
    act(s2, "p1", { type: "castMagic", handIndex: 0 }, "069 フラッシュ使用")
    if (s2.pendingChoice?.kind === "target") {
        act(s2, "p1", { type: "resolveChoice", instanceId: oppExtra.instanceId }, "069 戻す対象選択")
    }
    assert(s2.players.p2.deck[0] === D_VANILLA, "069-e2: 相手スピリット1体をデッキの上に戻した")
    act(s2, "p2", { type: "pass" }, "フラッシュパス(p2)")
    act(s2, "p1", { type: "pass" }, "フラッシュパス(p1)")
    act(s2, "p1", { type: "takeLife" }, "完全体アタックをライフで受ける")
    assert(s2.players.p1.life === 5, `069-e2: 完全体のアタックではライフが減らない（life=${s2.players.p1.life}）`)
    // 非完全体（地竜）のアタックではライフが減る
    act(s2, "p2", { type: "attack", instanceId: oppMature.instanceId }, "相手非完全体アタック")
    act(s2, "p1", { type: "pass" }, "フラッシュパス(p1)")
    act(s2, "p2", { type: "pass" }, "フラッシュパス(p2)")
    act(s2, "p1", { type: "takeLife" }, "非完全体アタックをライフで受ける")
    assert(s2.players.p1.life === 4, `069-e2(不発): 非完全体のアタックではライフが減る（life=${s2.players.p1.life}）`)
}

// =========================================================================
// 5. CB02-X06 エンジェウーモン（召喚時Lv1全戻し＋ライフ増 / FC2-5b ownLifeAnyToLeaving）
// =========================================================================
console.log("=== 5. CB02-X06 エンジェウーモン ===")
{
    // e1: 召喚時Lv1相手すべてを手札に戻し、戻した体数ぶんライフ+1
    const s = newState("main", false)
    const oppLv1a = createInstance(D_VANILLA, 1)
    const oppLv1b = createInstance(D_VANILLA, 1)
    const oppLv2 = createInstance(D_VANILLA, 3) // Lv2
    s.players.p2.field.spirits.push(oppLv1a, oppLv1b, oppLv2)
    s.players.p1.hand.push("CB02-X06")
    act(s, "p1", { type: "summon", handIndex: 0 }, "X06 召喚")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === oppLv2.instanceId, "X06-e1: Lv1の2体だけ手札に戻しLv2は残る")
    assert(s.players.p1.life === 7, `X06-e1: 戻した2体ぶんライフ+2（life=${s.players.p1.life}）`)

    // e2 (FC2-5b) 対話：相手効果による天霊2体の同時破壊→1体目だけにライフ1個置いて完了→1体だけ同状態で残り、バーストも発動可能（決まったこと#4）
    const s2 = newState("attack", true)
    s2.turnPlayer = "p2"
    const ange = createInstance("CB02-X06", 1)
    const t1 = createInstance(D_TENREI, 1)
    t1.isRested = true
    const t2 = createInstance(D_TENREI, 1)
    s2.players.p1.field.spirits.push(ange, t1, t2)
    placeBurst(s2, "p1", D_LIFE_BURST)
    s2.players.p2.hand.push(D_DESTROY_OWN_MAGIC)
    const oppAtk = createInstance(D_VANILLA, 1)
    s2.players.p2.field.spirits.push(oppAtk)
    act(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId }, "X06-e2 相手アタック")
    act(s2, "p1", { type: "pass" }, "p1フラッシュパス")
    act(s2, "p2", { type: "castMagic", handIndex: 0 }, "相手全体破壊マジック")
    assert(s2.pendingChoice?.reviveLifeDistribute !== undefined, "X06-e2(対話): ライフ配分選択待ちが出る")
    assert(s2.pendingChoice?.candidates.length === 3, `X06-e2(対話): 天霊3体すべてが候補（実測: ${s2.pendingChoice?.candidates.length}）`)
    // t1 に1個置いて完了
    act(s2, "p1", { type: "resolveChoice", instanceId: t1.instanceId }, "t1にライフ1個配置")
    assert(s2.pendingChoice?.reviveLifeDistribute?.placedTotal === 1, "X06-e2(対話): 1個配置済みで継続選択")
    act(s2, "p1", { type: "resolveChoice" }, "これで完了")
    // ライフ減少後バーストが発動確認に出る（決まったこと#4）
    if (s2.pendingChoice?.kind === "option" && (s2.pendingChoice.options ?? []).includes("発動する")) {
        chooseOption(s2, "p1", "発動する", "X06-e2(決まったこと#4) ライフ減少後バースト発動")
    }
    assert(s2.players.p1.field.spirits.some((sp) => sp.instanceId === t1.instanceId), "X06-e2: コアを置いたt1は場に残る")
    assert(t1.isRested === true && t1.cores === 2, `X06-e2: t1は疲労状態のまま2コア（rested=${t1.isRested}, cores=${t1.cores}）`)
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === t2.instanceId), "X06-e2: 置かなかったt2は破壊された")
    assert(s2.players.p1.hand.length === 2, `X06-e2(決まったこと#4): ライフ減少後バーストで2ドロー（hand=${s2.players.p1.hand.length}）`)

    // e2 (Q13022) 相手効果による消滅→ライフ1個置いて場に残る
    const s3 = newState("attack", false)
    s3.turnPlayer = "p2"
    const ange3 = createInstance("CB02-X06", 3)
    const t3 = createInstance(D_TENREI, 1) // 1コア→除去で消滅
    s3.players.p1.field.spirits.push(ange3, t3)
    s3.players.p2.hand.push(D_CORE_REMOVE_MAGIC)
    const oppAtk3 = createInstance(D_VANILLA, 1)
    s3.players.p2.field.spirits.push(oppAtk3)
    act(s3, "p2", { type: "attack", instanceId: oppAtk3.instanceId }, "X06-e2 消滅テストアタック")
    act(s3, "p1", { type: "pass" }, "p1パス")
    act(s3, "p2", { type: "castMagic", handIndex: 0 }, "相手コア除去マジック")
    assert(s3.players.p1.field.spirits.some((sp) => sp.instanceId === t3.instanceId), "X06-e2(Q13022): 相手効果による消滅でもライフからコアを置いて残る")
    assert(t3.cores === 1 && s3.players.p1.life === 4, `X06-e2(Q13022): ライフから1個置かれた（cores=${t3.cores}, life=${s3.players.p1.life}）`)

    // e2 (Q13022) 相手効果によるバウンス（対話）→1体だけ残してもう1体は手札へ
    const s4 = newState("attack", true)
    s4.turnPlayer = "p2"
    const ange4 = createInstance("CB02-X06", 1)
    const t4 = createInstance(D_TENREI, 1)
    s4.players.p1.field.spirits.push(ange4, t4)
    s4.players.p2.hand.push(D_BOUNCE_ALL_MAGIC)
    const oppAtk4 = createInstance(D_VANILLA, 1)
    s4.players.p2.field.spirits.push(oppAtk4)
    act(s4, "p2", { type: "attack", instanceId: oppAtk4.instanceId }, "X06-e2 バウンステストアタック")
    act(s4, "p1", { type: "pass" }, "p1パス")
    act(s4, "p2", { type: "castMagic", handIndex: 0 }, "相手全体バウンス")
    assert(s4.pendingChoice?.reviveLifeDistribute?.mode === "bounce", "X06-e2(Q13022): バウンスでもライフ配分選択が出る")
    act(s4, "p1", { type: "resolveChoice", instanceId: ange4.instanceId }, "エンジェウーモンだけ残す")
    act(s4, "p1", { type: "resolveChoice" }, "これで完了")
    assert(s4.players.p1.field.spirits.some((sp) => sp.instanceId === ange4.instanceId), "X06-e2(Q13022): 選んだエンジェウーモンは場に残る")
    assert(s4.players.p1.hand.includes(D_TENREI), "X06-e2(Q13022): 選ばなかった天霊は手札へ戻った")

    // 不発：非天霊は対象外
    const s5 = newState("main", false)
    s5.players.p1.field.spirits.push(createInstance("CB02-X06", 1))
    const nonT = createInstance(D_NON_TENREI, 1)
    s5.players.p1.field.spirits.push(nonT)
    destroySpirit(s5, "p1", nonT.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(!s5.players.p1.field.spirits.some((sp) => sp.instanceId === nonT.instanceId), "X06-e2(不発): 天霊以外は残せない")
}

// =========================================================================
// 6. CB02-X08 ズドモン（大粉砕 / FC2-8c destroyedByOwnEffectSuppressed.sourceFilter）
// =========================================================================
console.log("=== 6. CB02-X08 ズドモン ===")
{
    // e1/e2: Lv1大粉砕（5枚破棄＋バースト有りで相手破壊）
    const s = newState("attack", false)
    const zudo = createInstance("CB02-X08", 1)
    s.players.p1.field.spirits.push(zudo)
    const oppSp = createInstance(D_VANILLA, 1)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p2.deck = [D_VANILLA, D_BURST_CARD, D_VANILLA, D_VANILLA, D_VANILLA, D_VANILLA]
    act(s, "p1", { type: "attack", instanceId: zudo.instanceId }, "X08 Lv1アタック（大粉砕バーストあり）")
    assert(s.players.p2.deck.length === 1, `X08-e2: Lv1で5枚破棄（残deck=${s.players.p2.deck.length}）`)
    assert(s.players.p2.field.spirits.length === 0, "X08-e2: バースト持ちを破棄したので相手1体破壊")

    // e2(不発): バースト持ちが破棄されなければ破壊しない
    const sNoBurst = newState("attack", false)
    const zudoNb = createInstance("CB02-X08", 1)
    sNoBurst.players.p1.field.spirits.push(zudoNb)
    sNoBurst.players.p2.field.spirits.push(createInstance(D_VANILLA, 1))
    sNoBurst.players.p2.deck = Array(6).fill(D_VANILLA)
    act(sNoBurst, "p1", { type: "attack", instanceId: zudoNb.instanceId }, "X08 Lv1アタック（バーストなし）")
    assert(sNoBurst.players.p2.deck.length === 1, "X08-e2(不発): 5枚破棄自体は行われる")
    assert(sNoBurst.players.p2.field.spirits.length === 1, "X08-e2(不発): バースト持ちが無ければ破壊しない")

    // e3 (FC2-8c): Lv2自分のアタックステップ、完全体スピリットの効果で破壊した相手スピリットの破壊時効果は発揮されない
    const s2 = newState("attack", false)
    const zudoLv2 = createInstance("CB02-X08", 3) // Lv2
    const perfAtk = createInstance(D_PERF_DESTROYER, 1)
    s2.players.p1.field.spirits.push(zudoLv2, perfAtk)
    s2.players.p2.field.spirits.push(createInstance(D_DESTROY_DRAW, 1))
    act(s2, "p1", { type: "attack", instanceId: perfAtk.instanceId }, "X08-e3 完全体効果で破壊")
    assert(s2.players.p2.field.spirits.length === 0, "X08-e3: 相手スピリット破壊")
    assert(s2.players.p2.hand.length === 0, `X08-e3: 完全体の効果破壊なので破壊時ドローは抑止される（hand=${s2.players.p2.hand.length}）`)

    // e3 (不発): 成熟期スピリットの効果破壊は sourceFilter 非該当のため破壊時効果が発揮される
    const s3 = newState("attack", false)
    const zudoLv2b = createInstance("CB02-X08", 3)
    const matAtk = createInstance(D_MATURE_DESTROYER, 1)
    s3.players.p1.field.spirits.push(zudoLv2b, matAtk)
    s3.players.p2.field.spirits.push(createInstance(D_DESTROY_DRAW, 1))
    act(s3, "p1", { type: "attack", instanceId: matAtk.instanceId }, "X08-e3 成熟期効果で破壊")
    assert(s3.players.p2.hand.length === 1, `X08-e3(不発): 成熟期は対象外なので破壊時ドローが発揮される（hand=${s3.players.p2.hand.length}）`)
}

// =========================================================================
// 7. CB02-XX01 オメガモン（煌臨：煌臨中 / 煌臨・アタック時破壊＋ターン1回復 / FC2-10 lifeCrush upTo）
// =========================================================================
console.log("=== 7. CB02-XX01 オメガモン ===")
{
    const s = newState("attack", true)
    enableSoulCore(s)
    const base = createInstance(D_KOURIN_COST9, 2) // 煌臨持ちコスト9を煌臨中状態にする
    base.kourinOrigins = [D_VANILLA]
    base.isRested = true
    const nonKourin = createInstance(D_VANILLA, 2)
    s.players.p1.field.spirits.push(base, nonKourin)
    s.players.p1.hand.push("CB02-XX01")
    const oppUlt = createInstance(D_ULTIMATE, 1) // BP10000（オメガモンLv2 BP17000以下）
    const oppBig = createInstance(D_VANILLA, 5) // BP25000（超え）
    s.players.p2.field.ultimates.push(oppUlt)
    s.players.p2.field.spirits.push(oppBig)

    // まず非煌臨スピリットへの煌臨は不可
    const badKourin = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonKourin.instanceId })
    assert(badKourin !== null, "XX01-e1(不発): 煌臨中でないスピリットには煌臨できない")

    // 煌臨中の base に煌臨（フラッシュタイミングを作るため nonKourin でアタック）
    act(s, "p1", { type: "attack", instanceId: nonKourin.instanceId }, "フラッシュ作成用アタック")
    act(s, "p2", { type: "pass" }, "p2フラッシュパス")
    act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }, "XX01-e1 煌臨中に煌臨")
    // 煌臨時：oppUlt（BP10000 <= 17000）のみ候補なので自動破壊＋ターン1回復
    assert(s.players.p2.field.ultimates.length === 0, "XX01-e2a: 煌臨時に自身BP以下の相手アルティメットを破壊")
    const refreshedBase = s.players.p1.field.spirits.find((sp) => sp.instanceId === base.instanceId)!
    assert(refreshedBase.isRested === false, "XX01-e2a: 煌臨時にターン1回回復")

    // 前のバトルを終える
    act(s, "p2", { type: "pass" }, "p2パス")
    act(s, "p1", { type: "pass" }, "p1パス")
    act(s, "p2", { type: "takeLife" }, "p2ライフ受け")

    // 同ターン、オメガモンでアタック（e2b：2回目なので回復しない）
    const oppSmall = createInstance(D_VANILLA, 1)
    s.players.p2.field.spirits.push(oppSmall)
    act(s, "p1", { type: "attack", instanceId: base.instanceId }, "XX01-e2b アタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSmall.instanceId), "XX01-e2b: アタック時にも相手を破壊")
    assert(base.isRested === true, "XX01-e2b: 同一ターン2回目のため回復しない")

    // e3 (FC2-10): Lv2アタック中フラッシュで煌臨元コスト9を破棄→2個まで選択（1個を選ぶ）
    act(s, "p2", { type: "pass" }, "p2フラッシュパス")
    const lifeBefore = s.players.p2.life
    act(s, "p1", { type: "activateAbility", instanceId: base.instanceId, effectId: "CB02-XX01-e3" }, "XX01-e3 フラッシュ起動")
    chooseOption(s, "p1", "1", "XX01-e3(FC2-10) 1個を選択")
    assert(s.players.p2.life === lifeBefore - 1, `XX01-e3(FC2-10): 選んだ1個だけライフ減少（前=${lifeBefore}, 後=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === 1, `XX01-e3: トラッシュに1個置かれた（trashCores=${s.players.p2.trashCores}）`)

    // 決まったこと#6: 0個を選ぶこともできる
    const sZero = newState("attack", true)
    const omegaZero = createInstance("CB02-XX01", 2)
    omegaZero.kourinOrigins = [D_KOURIN_COST9]
    sZero.players.p1.field.spirits.push(omegaZero)
    act(sZero, "p1", { type: "attack", instanceId: omegaZero.instanceId }, "XX01 0個選択用アタック")
    act(sZero, "p2", { type: "pass" }, "p2パス")
    act(sZero, "p1", { type: "activateAbility", instanceId: omegaZero.instanceId, effectId: "CB02-XX01-e3" }, "XX01-e3 起動(0個テスト)")
    chooseOption(sZero, "p1", "0", "XX01-e3(決まったこと#6) 0個を選択")
    assert(sZero.players.p2.life === 5, "XX01-e3(決まったこと#6): 0個選択時はライフ変化なし")

    // コスト8の煌臨元だけでは起動できない
    const sBad = newState("attack", false)
    const omegaBad = createInstance("CB02-XX01", 2)
    omegaBad.kourinOrigins = [D_KOURIN_COST8]
    sBad.players.p1.field.spirits.push(omegaBad)
    act(sBad, "p1", { type: "attack", instanceId: omegaBad.instanceId }, "XX01 コスト8不発用アタック")
    act(sBad, "p2", { type: "pass" }, "p2パス")
    const badAct = handleAction(sBad, "p1", { type: "activateAbility", instanceId: omegaBad.instanceId, effectId: "CB02-XX01-e3" })
    assert(badAct !== null, "XX01-e3(不発): コスト8の煌臨元では起動できない")
}

// =========================================================================
// 8. CB03-CP01 ズバモン（スピリット状態【進化：全色】/ FC2-1c 合体時【超進化】追従合体）
// =========================================================================
console.log("=== 8. CB03-CP01 ズバモン ===")
{
    // e1: スピリット状態でアタックステップ開始時に【進化：全色】
    const s = newState("main", false)
    const zuba = createInstance("CB03-CP01", 1)
    s.players.p1.field.spirits.push(zuba)
    s.players.p1.hand.push("CB02-056") // 成熟期
    act(s, "p1", { type: "nextPhase" }, "CP01-e1 アタックステップ開始")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-056"), "CP01-e1: 進化：全色で成熟期を召喚")
    assert(s.players.p1.hand.includes("CB03-CP01"), "CP01-e1: ズバモンが手札へ戻った")

    // Q20989: 合体中は【進化】を発揮しない
    const sComb = newState("main", false)
    const host = createInstance(D_CHOSHINKA_HOST, 1)
    const zubaC = createInstance("CB03-CP01", 0)
    sComb.players.p1.field.spirits.push(host)
    attachBrave(sComb, "p1", host, zubaC)
    sComb.players.p1.hand.push("CB02-056")
    act(sComb, "p1", { type: "nextPhase" }, "CP01-e1(Q20989) 合体中アタックステップ開始")
    assert(!sComb.players.p1.field.spirits.some((sp) => sp.cardId === "CB02-056"), "CP01-e1(Q20989): 合体中は【進化】を発揮しない")

    // e2 (FC2-1c) Q20986/Q20987/Q20988: 合体スピリットが【超進化】→対話で「合体させる」→召喚時効果より前に合体完了＆回復状態
    const s2 = newState("attack", true)
    const host2 = createInstance(D_CHOSHINKA_HOST, 2)
    const zuba2 = createInstance("CB03-CP01", 0)
    s2.players.p1.field.spirits.push(host2)
    attachBrave(s2, "p1", host2, zuba2)
    s2.players.p1.hand.push(D_PERF_SUMMON_DRAW) // コスト5完全体・召喚時に「合体中なら1ドロー」
    act(s2, "p1", { type: "attack", instanceId: host2.instanceId }, "CP01-e2 超進化アタック")
    chooseOption(s2, "p1", "発動する", "CP01-e2 超進化承諾")
    // 置くコア選択（コア1個）
    const coreOpt = (s2.pendingChoice?.options ?? []).find((o) => o.startsWith("コア1個"))
    assert(coreOpt !== undefined, "CP01-e2: 置くコア選択が出る")
    act(s2, "p1", { type: "resolveChoice", option: coreOpt! }, "コア1個配置")
    // ズバモンの追従合体確認が出る
    chooseOption(s2, "p1", "合体させる", "CP01-e2(FC2-1c) 追従合体承諾")
    const summoned = s2.players.p1.field.spirits.find((sp) => sp.cardId === D_PERF_SUMMON_DRAW)
    assert(summoned !== undefined, "CP01-e2: 完全体が召喚された")
    assert((summoned?.braveRefs ?? []).some((r) => r.instanceId === zuba2.instanceId), "CP01-e2(Q20986): スピリット状態を経由せず直接合体した")
    assert(summoned?.isRested === false, "CP01-e2: 合体後回復状態")
    assert(s2.players.p1.hand.includes(D_VANILLA), "CP01-e2(Q20987/Q20988): 召喚時効果より前に合体完了し、合体中条件の召喚時1ドローが発揮された")

    // e2 (FC2-1c) 合体条件不一致（コスト3以下）では追従合体しない（Q20987）
    const s3 = newState("attack", false)
    const host3 = createInstance(D_CHOSHINKA_HOST, 2)
    const zuba3 = createInstance("CB03-CP01", 0)
    s3.players.p1.field.spirits.push(host3)
    attachBrave(s3, "p1", host3, zuba3)
    s3.players.p1.hand.push(D_LOW_COST_PERF) // コスト3完全体（合体条件コスト4以上を満たさない）
    act(s3, "p1", { type: "attack", instanceId: host3.instanceId }, "CP01-e2 コスト3超進化")
    const summonedLow = s3.players.p1.field.spirits.find((sp) => sp.cardId === D_LOW_COST_PERF)
    assert(summonedLow !== undefined, "CP01-e2(Q20987): コスト3完全体は召喚された")
    assert((summonedLow?.braveRefs ?? []).length === 0, "CP01-e2(Q20987): 合体条件を満たさないため合体しない")

    // e2 (FC2-1c) 対話辞退：「合体させない」を選ぶと合体しない
    const s4 = newState("attack", true)
    const host4 = createInstance(D_CHOSHINKA_HOST, 2)
    const zuba4 = createInstance("CB03-CP01", 0)
    s4.players.p1.field.spirits.push(host4)
    attachBrave(s4, "p1", host4, zuba4)
    s4.players.p1.hand.push(D_PERF_SUMMON_DRAW)
    act(s4, "p1", { type: "attack", instanceId: host4.instanceId }, "CP01-e2 辞退用超進化アタック")
    chooseOption(s4, "p1", "発動する", "CP01-e2 辞退用超進化承諾")
    const coreOpt4 = (s4.pendingChoice?.options ?? []).find((o) => o.startsWith("コア1個"))
    act(s4, "p1", { type: "resolveChoice", option: coreOpt4! }, "コア1個配置(辞退)")
    chooseOption(s4, "p1", "合体させない", "CP01-e2(対話辞退) 合体させないを選択")
    const summonedNoComb = s4.players.p1.field.spirits.find((sp) => sp.cardId === D_PERF_SUMMON_DRAW)
    assert(summonedNoComb !== undefined && (summonedNoComb.braveRefs ?? []).length === 0, "CP01-e2(辞退): 合体させないを選んだので合体していない")
}

summary()
