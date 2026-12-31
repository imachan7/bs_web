// smoke パート2176（SD53 u09：【トランザム】4枚・F5054-14・F5054-16・SD53-005/006/007/X02）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    fireStepTriggers,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"
import { flashSummonOwnCost } from "../../shared/rules/flashSummon"
import { returnSpiritToTrash } from "../../server/src/logic/bounce"

setCardLookup(getCard)

function registerCard(card: CardData): void {
    CARD_DB.set(card.cardId, card)
}

const KYRIOS_TR = "SD53-005" // ガンダムキュリオス［トランザム］（青・コスト5・軽減2）
const VIRTUE_TR = "SD53-006" // ガンダムヴァーチェ［トランザム］（青・コスト5・軽減3）
const DYNAMES_TR = "SD53-007" // ガンダムデュナメス［トランザム］（青・コスト6・軽減4）
const EXIA_TR = "SD53-X02" // ガンダムエクシア［トランザム］（青・コスト7・軽減3）
const KYRIOS = "SD53-001" // ガンダムキュリオス（青・コスト3・軽減1・武力介入4(2)）
const VIRTUE = "SD53-002" // ガンダムヴァーチェ（青・コスト3・軽減2・武力介入4(3)）
const ARCHANGEL = "SD52-014" // アークエンジェル（母艦ネクサス・弾幕コスト5以下）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（創界神ネクサス）
const PLAIN_NEXUS = "BS01-099" // 母艦でないネクサス
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

// テスト専用カード（合体ブレイヴ・破壊時効果・コスト5/7/8スピリット・バースト等）
const T_BRAVE = "TEST-SD53U09-BRAVE"
const T_SPIRIT_5 = "TEST-SD53U09-SP5"
const T_SPIRIT_7 = "TEST-SD53U09-SP7"
const T_SPIRIT_8 = "TEST-SD53U09-SP8"
const T_DESTROY_TRIGGER = "TEST-SD53U09-ONDES"
const T_BURST_SPIRIT = "TEST-SD53U09-BSP"
const T_BURST_MAGIC = "TEST-SD53U09-BMG"

registerCard({
    cardId: T_BRAVE,
    name: "テストブレイヴC3",
    type: "brave",
    braveKind: "normal",
    colors: ["blue"],
    cost: 3,
    reduction: [],
    family: ["武装"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "合体条件：コスト3以上",
    braveCondition: { minCost: 3 },
    braveLevels: [{ level: 1, cores: 0, bp: 3000 }],
    effects: [],
})

registerCard({
    cardId: T_SPIRIT_5,
    name: "テストスピリットC5",
    type: "spirit",
    colors: ["red"],
    cost: 5,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 5000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_SPIRIT_7,
    name: "テストスピリットC7",
    type: "spirit",
    colors: ["red"],
    cost: 7,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 7000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_SPIRIT_8,
    name: "テストスピリットC8",
    type: "spirit",
    colors: ["red"],
    cost: 8,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 8000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
})

registerCard({
    cardId: T_DESTROY_TRIGGER,
    name: "テスト破壊時ドロー",
    type: "spirit",
    colors: ["blue"],
    cost: 4,
    reduction: [],
    family: ["CB"],
    levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["blue"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "Lv1『このスピリットの破壊時』自分はデッキから1枚ドローする。",
    effects: [
        {
            id: "TEST-ONDES-e1",
            kind: "triggered",
            trigger: "onDestroy",
            levels: [1],
            optional: false,
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_BURST_SPIRIT,
    name: "テストスピリットバースト",
    type: "spirit",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: ["地竜"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "【バースト：相手のアタック後】自分はデッキから1枚ドローする。",
    effects: [
        {
            id: "TEST-BSP-e1",
            kind: "burst",
            event: "anySpiritAttacked",
            subjectSide: "opponent",
            action: { type: "draw", count: 1 },
        },
    ],
})

registerCard({
    cardId: T_BURST_MAGIC,
    name: "テストマジックバースト",
    type: "magic",
    colors: ["red"],
    cost: 3,
    reduction: [],
    family: [],
    levels: [],
    symbol: [],
    flash: true,
    rarity: "C",
    limited: false,
    effect: "【バースト：相手のアタック後】自分はデッキから1枚ドローする。",
    effects: [
        {
            id: "TEST-BMG-e1",
            kind: "burst",
            event: "anySpiritAttacked",
            subjectSide: "opponent",
            action: { type: "draw", count: 1 },
        },
    ],
})

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KYRIOS_TR).name === "ガンダムキュリオス［トランザム］" && getCard(KYRIOS_TR).cost === 5, "SD53-005")
    assert(getCard(VIRTUE_TR).name === "ガンダムヴァーチェ［トランザム］" && getCard(VIRTUE_TR).cost === 5, "SD53-006")
    assert(getCard(DYNAMES_TR).name === "ガンダムデュナメス［トランザム］" && getCard(DYNAMES_TR).cost === 6, "SD53-007")
    assert(getCard(EXIA_TR).name === "ガンダムエクシア［トランザム］" && getCard(EXIA_TR).cost === 7, "SD53-X02")
    assert(getCard(ARCHANGEL).name === "アークエンジェル" && getCard(ARCHANGEL).family.includes("母艦"), "SD52-014")
    assert(getCard(GW_APOLLO).nexusKind === "grandwalker", "BS44-X07 は創界神")
    assert(getCard(PLAIN_NEXUS).type === "nexus" && !getCard(PLAIN_NEXUS).family.includes("母艦"), "BS01-099 は非母艦ネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") {
        s.players[pid].field.grandwalkers.push(inst)
    } else {
        s.players[pid].field.nexuses.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function startOpponentAttackFlash(s: GameState, attackerPid: PlayerId = "p1"): void {
    s.turnPlayer = attackerPid
    s.phase = "attack"
    const atk = putSpirit(s, attackerPid, VANILLA, 1)
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `アタック宣言が通る（${err}）`)
    assert(s.isFlashTiming === true, "フラッシュタイミングに入る")
}

console.log("=== 1. F5054-14：トラッシュの1枚・2枚で【武力介入】が軽くなる／通常召喚・相手トラッシュでは軽くならない ===")
{
    // 相手(p1)アタックステップのフラッシュ中、p2が【武力介入】でキュリオス(4(2))/ヴァーチェ(4(3))を召喚
    const s = game("f5054-14")
    startOpponentAttackFlash(s, "p1")
    s.players.p2.hand = [KYRIOS, VIRTUE]
    s.players.p2.reserve = 5

    // 0枚：武力介入 4(2) -> 4、通常召喚なら3
    assert(flashSummonOwnCost(s, "p2", VIRTUE) !== undefined, "相手アタックフラッシュで武力介入が有効")
    assert(effectiveCost(s, "p2", getCard(VIRTUE), true) === 4, "トラッシュ0枚: ヴァーチェ武力介入=4")
    assert(effectiveCost(s, "p2", getCard(KYRIOS), true) === 4, "トラッシュ0枚: キュリオス武力介入=4")

    // 自分のトラッシュに1枚 -> ヴァーチェ=3、キュリオス=3
    s.players.p2.trashCards = [KYRIOS_TR]
    assert(effectiveCost(s, "p2", getCard(VIRTUE), true) === 3, "トラッシュ1枚: ヴァーチェ武力介入=3")
    assert(effectiveCost(s, "p2", getCard(KYRIOS), true) === 3, "トラッシュ1枚: キュリオス武力介入=3")

    // 4枚とも、1枚だけで軽くなる
    for (const id of [KYRIOS_TR, VIRTUE_TR, DYNAMES_TR, EXIA_TR]) {
        s.players.p2.trashCards = [id]
        assert(effectiveCost(s, "p2", getCard(VIRTUE), true) === 3, `トラッシュに ${getCard(id).name} 1枚: ヴァーチェ武力介入=3`)
    }

    // 自分のトラッシュに2枚 -> ヴァーチェ=2、キュリオス=2
    s.players.p2.trashCards = [KYRIOS_TR, VIRTUE_TR]
    assert(effectiveCost(s, "p2", getCard(VIRTUE), true) === 2, "トラッシュ2枚: ヴァーチェ武力介入=2")
    assert(effectiveCost(s, "p2", getCard(KYRIOS), true) === 2, "トラッシュ2枚: キュリオス武力介入=2")

    // 画面表示のコスト（viewFor 経由の effectiveCost）とサーバーの支払いが同じ
    const viewCost = effectiveCost(viewFor(s, { kind: "player", pid: "p2" }), "p2", getCard(VIRTUE), true)
    assert(viewCost === 2, "画面コストもヴァーチェ=2")
    const beforeTrash = s.players.p2.trashCores
    const err = handleAction(s, "p2", { type: "summon", handIndex: 1, cores: 1, mode: { kind: "flashSummon", effectId: "SD53-002-e1" } })
    assert(err === null, `ヴァーチェを武力介入で召喚できる（${err}）`)
    assert(s.players.p2.trashCores === beforeTrash + 2, "実際の支払いも2コア（トラッシュ2枚軽減）")

    // 同じ盤面（自分のトラッシュに2枚）でも通常召喚（メインステップ）は軽くならない
    const sMain = game("f5054-14-main")
    sMain.turnPlayer = "p2"
    sMain.phase = "main"
    sMain.isFlashTiming = false
    sMain.players.p2.trashCards = [KYRIOS_TR, VIRTUE_TR]
    assert(effectiveCost(sMain, "p2", getCard(VIRTUE), true) === 3, "通常召喚ではトラッシュのシンボルは数えずコスト3のまま")

    // 相手のトラッシュに2枚あっても自分の【武力介入】は軽くならない
    const sOpp = game("f5054-14-opp")
    sOpp.turnPlayer = "p1"
    sOpp.phase = "attack"
    sOpp.isFlashTiming = true
    sOpp.players.p1.trashCards = [DYNAMES_TR, EXIA_TR]
    assert(effectiveCost(sOpp, "p2", getCard(VIRTUE), true) === 4, "相手のトラッシュのトランザムでは軽くならない")
}

console.log("=== 2. SD53-005 召喚時：ボイドからコア1個ずつを CB スピリット1体と母艦ネクサス1つに置ける ===")
{
    const s = game("sd53-005-summon")
    const sp = putSpirit(s, "p1", KYRIOS_TR, 1)
    const nx = putNexus(s, "p1", ARCHANGEL, 0)
    fireSummonTrigger(s, "p1", sp)
    assert(sp.cores === 2, "CB スピリットにコア+1")
    assert(nx.cores === 1, "母艦ネクサスにコア+1")
}

console.log("=== 3. F5054-16：自分のエンドステップにトラッシュ行き（コア＆ソウルコアはリザーブ・破壊時は働かない・相手エンドでは起きない） ===")
{
    const s = game("f5054-16-basic")
    const sp = putSpirit(s, "p1", KYRIOS_TR, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: sp.instanceId }
    const reserveBefore = s.players.p1.reserve
    const handBefore = s.players.p1.hand.length

    // 相手のエンドステップでは何も起きない
    s.turnPlayer = "p2"
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "相手のエンドステップではトラッシュへ行かない")

    // 自分のエンドステップでトラッシュへ行き、コア3個（ソウルコア含む）がリザーブへ
    s.turnPlayer = "p1"
    s.phase = "end"
    fireStepTriggers(s, "end")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === sp.instanceId), "自分のエンドステップでフィールドから離れる")
    assert(s.players.p1.trashCards.includes(KYRIOS_TR), "トラッシュに置かれる")
    assert(s.players.p1.reserve === reserveBefore + 3, "コアすべて（ソウルコア含む）がリザーブに置かれる")
    assert((s.players.p1.soulCore as { zone: string } | undefined)?.zone === "reserve", "ソウルコアがリザーブへ移動")
    assert(s.players.p1.hand.length === handBefore, "破壊ではないのでドロー等は起きない")

    // 合体ブレイヴを残す／残さない（対話あり）
    for (const keep of [true, false]) {
        const sb = game(`f5054-16-brave-${keep}`, true)
        const host = putSpirit(sb, "p1", VIRTUE_TR, 2)
        const brave = createInstance(T_BRAVE, sb.turn, 0)
        sb.players.p1.field.combinedBraves.push(brave)
        host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
        sb.turnPlayer = "p1"
        sb.phase = "end"
        fireStepTriggers(sb, "end")
        assert(sb.pendingChoice !== null && sb.pendingChoice !== undefined, "ブレイヴを残すかの確認が立つ")
        const opt = sb.pendingChoice?.options?.find((o) => (keep ? o.includes("残") : o.includes("トラッシュ") || o.includes("離"))) ?? sb.pendingChoice?.options?.[keep ? 0 : 1]
        const err = handleAction(sb, "p1", opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
        assert(err === null, `ブレイヴ残し選択(${keep})が通る（${err}）`)
        if (keep) {
            assert(sb.players.p1.field.spirits.some((x) => x.cardId === T_BRAVE), "ブレイヴを残す選択でフィールドに残る")
        } else {
            assert(!sb.players.p1.field.spirits.some((x) => x.cardId === T_BRAVE) && sb.players.p1.trashCards.includes(T_BRAVE), "残さない選択でトラッシュへ")
        }
        assert(sb.players.p1.trashCards.includes(VIRTUE_TR), "ホストはトラッシュへ")
    }

    // 破壊時効果持ち（同型検証：return to trash は onDestroy を起こさない）
    const sd = game("f5054-16-no-destroy")
    const spDes = putSpirit(sd, "p1", T_DESTROY_TRIGGER, 1)
    const h0 = sd.players.p1.hand.length
    sd.players.p1.field.spirits = [spDes]
    returnSpiritToTrash(sd, "p1", spDes, "テスト")
    assert(sd.players.p1.trashCards.includes(T_DESTROY_TRIGGER), "トラッシュへ移動")
    assert(sd.players.p1.hand.length === h0, "破壊時効果（ドロー）は発揮しない")
}

console.log("=== 4. SD53-006：【弾幕】母艦破壊／非母艦は対象外／創界神のコア4個 ===")
{
    // 【弾幕：コスト5以下】を持つ母艦を破壊できる
    const s = game("sd53-006-danmaku", true)
    const me = putSpirit(s, "p1", VIRTUE_TR, 1)
    const mother = putNexus(s, "p2", ARCHANGEL, 0)
    const plain = putNexus(s, "p2", PLAIN_NEXUS, 0)
    fireSummonTrigger(s, "p1", me)
    assert(s.pendingChoice !== null, "モード選択が出る")
    const m0 = s.pendingChoice?.options?.[0]
    if (m0 !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: m0 })
    // もし非母艦が候補に入っていなければ、母艦だけが自動または候補になる
    if (s.pendingChoice?.kind === "target") {
        assert(s.pendingChoice.candidates.includes(mother.instanceId), "母艦が候補に入る")
        assert(!s.pendingChoice.candidates.includes(plain.instanceId), "非母艦は候補に入らない")
        handleAction(s, "p1", { type: "resolveChoice", instanceId: mother.instanceId })
    }
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === mother.instanceId), "【弾幕】を持つ母艦を破壊できる")
    assert(s.players.p2.field.nexuses.some((n) => n.instanceId === plain.instanceId), "非母艦は残る")

    // モード2：創界神ネクサスのコア4個をボイドへ
    const sg = game("sd53-006-gw", true)
    const me2 = putSpirit(sg, "p1", VIRTUE_TR, 1)
    putNexus(sg, "p2", ARCHANGEL, 0)
    const gw = putNexus(sg, "p2", GW_APOLLO, 5)
    fireSummonTrigger(sg, "p1", me2)
    const m1 = sg.pendingChoice?.options?.[1]
    if (m1 !== undefined) handleAction(sg, "p1", { type: "resolveChoice", option: m1 })
    assert(gw.cores === 1, `創界神ネクサスのコアが4個ボイドに置かれて残り1個（実際:${gw.cores}）`)
}

console.log("=== 5. SD53-007：ブレイヴのコストを無視してコスト7以下破壊／8以上は破壊できない ===")
{
    const s = game("sd53-007", true)
    const me = putSpirit(s, "p1", DYNAMES_TR, 1)
    const targetOk = putSpirit(s, "p2", T_SPIRIT_5, 1)
    const br = createInstance(T_BRAVE, s.turn, 0)
    s.players.p2.field.combinedBraves.push(br)
    targetOk.braveRefs = [{ slot: "single", instanceId: br.instanceId }] // 合計コスト8だが本体5
    const targetNg = putSpirit(s, "p2", T_SPIRIT_8, 1) // 本体コスト8
    fireSummonTrigger(s, "p1", me)
    if (s.pendingChoice?.kind === "target") {
        assert(s.pendingChoice.candidates.includes(targetOk.instanceId), "合体込み8・素コスト5は破壊候補")
        assert(!s.pendingChoice.candidates.includes(targetNg.instanceId), "素コスト8は破壊候補外")
        handleAction(s, "p1", { type: "resolveChoice", instanceId: targetOk.instanceId })
    }
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === targetOk.instanceId), "合体込み8・素コスト5は破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === targetNg.instanceId), "素コスト8は残る")
}

console.log("=== 6. SD53-X02：Lv2以上で2回まで回復（Lv1は1回）／断れる／スピリットバーストのみ発揮不可 ===")
{
    // Lv1 では1回だけ回復
    const s1 = game("sd53-x02-lv1")
    const x1 = putSpirit(s1, "p1", EXIA_TR, 1) // Lv1
    x1.isRested = true
    fireTrigger(s1, "p1", x1, "onAttack")
    assert(!x1.isRested, "Lv1アタック時1回目で回復")
    x1.isRested = true
    fireTrigger(s1, "p1", x1, "onAttack")
    assert(x1.isRested, "Lv1では2回目は回復しない")

    // Lv2 では1ターンに2回まで回復（e2・e5 それぞれ1回ずつ。1回目のアタックで1回だけ使い、2回目でもう1回使う）
    const s2 = game("sd53-x02-lv2", true)
    const x2 = putSpirit(s2, "p1", EXIA_TR, 3) // Lv2
    x2.isRested = true
    fireTrigger(s2, "p1", x2, "onAttack")
    // 1つ目の回復効果を確認して受ける、残りの確認（2つ目）は断る
    let accepted1 = false
    for (let i = 0; i < 10 && s2.pendingChoice; i++) {
        const pc = s2.pendingChoice
        const opt = pc.options?.[0]
        if (pc.kind === "option" && !pc.confirm && opt !== undefined) {
            handleAction(s2, "p1", { type: "resolveChoice", option: opt })
        } else if (pc.kind === "option" && pc.confirm && !accepted1 && opt !== undefined) {
            handleAction(s2, "p1", { type: "resolveChoice", option: opt })
            accepted1 = true
        } else {
            handleAction(s2, "p1", { type: "resolveChoice" })
        }
    }
    assert(!x2.isRested, "Lv2アタック時で回復（1回目）")
    const usedAfter1 = JSON.stringify(x2.triggeredUsedTurn ?? {})
    x2.isRested = true
    fireTrigger(s2, "p1", x2, "onAttack")
    let t2count = 0
    for (let i = 0; i < 10 && s2.pendingChoice; i++) {
        t2count++
        const pc = s2.pendingChoice
        const opt = pc.options?.[0]
        if (pc.kind === "option" && opt !== undefined) {
            handleAction(s2, "p1", { type: "resolveChoice", option: opt })
        } else {
            handleAction(s2, "p1", { type: "resolveChoice" })
        }
    }
    assert(!x2.isRested, "Lv2アタック時で回復（2回目）")
    x2.isRested = true
    fireTrigger(s2, "p1", x2, "onAttack")
    for (let i = 0; i < 10 && s2.pendingChoice; i++) {
        handleAction(s2, "p1", { type: "resolveChoice" })
    }
    assert(x2.isRested, "Lv2でも3回目は回復しない")

    // 断れる（対話あり）
    const sDecline = game("sd53-x02-decline", true)
    const xd = putSpirit(sDecline, "p1", EXIA_TR, 3)
    xd.isRested = true
    fireTrigger(sDecline, "p1", xd, "onAttack")
    if (sDecline.pendingChoice) {
        handleAction(sDecline, "p1", { type: "resolveChoice" })
    }
    assert(xd.isRested === true, "任意の回復は断れる")

    // スピリットカードのバースト効果だけが止まり、マジックのバーストは止まらない
    const sb = game("sd53-x02-burst-spirit")
    const xb = putSpirit(sb, "p1", EXIA_TR, 3)
    sb.phase = "attack"
    sb.turnPlayer = "p1"
    sb.turn = Math.max(sb.turn, 3)
    assert(handleAction(sb, "p1", { type: "attack", instanceId: xb.instanceId }) === null, "アタック")
    const hasSpiritBlock = sb.timedEffects.some((t) =>
        t.target.kind === "player" && t.target.pid === "p2" && t.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstEffectForPid" && c.rule.cardType === "spirit"),
    )
    assert(hasSpiritBlock, "相手にスピリットカードのバースト発揮不可が掛かる")
    const hasMagicBlock = sb.timedEffects.some((t) =>
        t.target.kind === "player" && t.target.pid === "p2" && t.content.some((c) => c.type === "playerRule" && c.rule.type === "noBurstEffectForPid" && (c.rule.cardType === undefined || c.rule.cardType === "magic")),
    )
    assert(!hasMagicBlock, "マジックのバーストは止めない")
}

console.log("すべてのチェックに合格しました 🎉（part2176）")
