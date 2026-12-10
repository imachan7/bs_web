// smoke パート1313（BS30 u06：F11 withUTriggerHits の bp・F12 symbolFix の summonedPick）
// 新しく足した部品だけを確かめる（既存の部品だけの節は書かない。#937）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolCount } from "../../shared/rules"

const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TIMITE = "BS30-046" // 甲要塞タイマイト（コスト4・Lv3 BP5000／Lv4 BP7000・WUトリガー）
const DETECTOR = "BS30-068" // 結晶の剣刃探知機（ネクサス・白シンボル1つ）
const GRAVITY = "BS08-062" // 超時空重力炉（pick の無い既存 symbolFix。Lv2 で白3つ固定）

const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, ...extra })
    return id
}
const D = (n: number): string => vanilla(`TEST-U06-D${n}`, n)
const GUARD = vanilla("TEST-U06-GUARD", 2, { effects: [{ id: "TEST-U06-GUARD-e1", kind: "uTriggerGuard", levels: null }] })
// アタッカー（BP1000。タイマイトにブロックされれば破壊される）
const ATTACKER = vanilla("TEST-U06-ATK", 3, { levels: [{ level: 1, cores: 1, bp: 1000 }] })
// 軽減の確認用カード（コスト6・白の軽減シンボル3つ）
const WHITE_ULT = vanilla("TEST-U06-WULT", 6, {
    type: "ultimate", colors: ["white"], levels: [{ level: 3, cores: 1, bp: 6000 }],
    symbol: ["ultimate"], reduction: ["white", "white", "white"], effects: [],
})
const WHITE_SPIRIT = vanilla("TEST-U06-WSP", 6, {
    colors: ["white"], levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["white"], reduction: ["white", "white", "white"], effects: [],
})
const RED_SPIRIT = vanilla("TEST-U06-RSP", 6, {
    colors: ["red"], levels: [{ level: 1, cores: 1, bp: 4000 }],
    symbol: ["red"], reduction: ["white", "white", "white"], effects: [],
})
const WHITE_MAGIC = vanilla("TEST-U06-WMAG", 6, {
    type: "magic", colors: ["white"], levels: [], symbol: [],
    reduction: ["white", "white", "white"], effects: [],
})

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// p2 のアタックを p1 のタイマイト（Lv4・コア2）でブロックし、ブロック直後の盤面を返す。
// tops は p2 のデッキの上から置かれる2枚
function blockScene(seed: string, tops: string[]): { s: GameState; timite: ReturnType<typeof createInstance> } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p2.deck = [...tops, ...Array.from({ length: 38 }, () => BASE)]
    s.players.p1.hand = []
    s.players.p2.hand = []
    const attacker = put(s, "p2", ATTACKER, 1)
    const timite = put(s, "p1", TIMITE, 2)
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言が通る")
    assert(act(s, "p1", { type: "pass" }) === null, "防御側パス")
    assert(act(s, "p2", { type: "pass" }) === null, "攻撃側パス")
    assert(act(s, "p1", { type: "block", instanceId: timite.instanceId }) === null, "タイマイトでブロック")
    return { s, timite }
}

console.log("=== F11：WU の2枚ともヒットで BP+10000＋回復、バトルが終われば戻る ===")
{
    const { s, timite } = blockScene("u06-f11-double", [D(3), D(2)])
    assert(effectiveBp(s, "p1", timite) === 17000, `2枚ヒットで BP7000+10000（実際 ${effectiveBp(s, "p1", timite)}）`)
    assert(timite.isRested === false, "ダブルヒットで回復する")
    assert(act(s, "p1", { type: "pass" }) === null, "ブロック後パス（防御側）")
    assert(act(s, "p2", { type: "pass" }) === null, "ブロック後パス（攻撃側）")
    assert(!s.battle, "バトルが終わった")
    assert(effectiveBp(s, "p1", timite) === 7000, "バトルが終われば BP は元に戻る")
}

console.log("=== F11：1枚だけヒットで BP+5000、回復しない ===")
{
    const { s, timite } = blockScene("u06-f11-single", [D(3), D(5)])
    assert(effectiveBp(s, "p1", timite) === 12000, `1枚ヒットで BP7000+5000（実際 ${effectiveBp(s, "p1", timite)}）`)
    assert(timite.isRested === true, "1枚だけでは回復しない")
}

console.log("=== F11：ヒットなしでは BP は増えない ===")
{
    const { s, timite } = blockScene("u06-f11-none", [D(4), D(5)])
    assert(effectiveBp(s, "p1", timite) === 7000, "コスト4以上はヒットせず BP は増えない")
    assert(timite.isRested === true, "回復もしない")
}

console.log("=== F11：ガード札はヒットに数えない（ガード＋ヒットで +5000、ダブルヒットなし） ===")
{
    const { s, timite } = blockScene("u06-f11-guard", [GUARD, D(2)])
    assert(effectiveBp(s, "p1", timite) === 12000, `ガード札は数えず1枚ぶん +5000（実際 ${effectiveBp(s, "p1", timite)}）`)
    assert(timite.isRested === true, "ガード札が混じればダブルヒットは出ない")
}

// 自分のメインステップで 068 がある盤面
function detectorScene(seed: string): { s: GameState; detector: ReturnType<typeof createInstance> } {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "main"
    const detector = put(s, "p1", DETECTOR, 0)
    return { s, detector }
}

console.log("=== F12：白のアルティメット／スピリットカードの召喚でシンボルが白3つに固定される ===")
{
    const { s, detector } = detectorScene("u06-f12-hit")
    assert(instanceSymbolCount(detector) === 1, "通常のシンボル数は白1つのまま")
    assert(effectiveCost(s, "p1", getCard(WHITE_ULT)) === 3, `白のアルティメットは白3つぶん軽減（実際 ${effectiveCost(s, "p1", getCard(WHITE_ULT))}）`)
    assert(effectiveCost(s, "p1", getCard(WHITE_SPIRIT)) === 3, "白のスピリットカードでも同じ")
    assert(instanceSymbolCount(detector) === 1, "召喚の計算の外では白1つに戻る")
}

console.log("=== F12：白でないカード・マジック・メインステップ以外では固定しない ===")
{
    const { s } = detectorScene("u06-f12-miss")
    assert(effectiveCost(s, "p1", getCard(RED_SPIRIT)) === 5, "赤だけのスピリットカードでは固定せず白1つぶんだけ")
    assert(effectiveCost(s, "p1", getCard(WHITE_MAGIC)) === 5, "白のマジックの使用では固定しない")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(WHITE_ULT)) === 5, "自分のアタックステップでは固定しない")
    s.phase = "main"
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p1", getCard(WHITE_ULT)) === 5, "相手のターンでは固定しない")
}

console.log("=== F12：pick の無い既存の刻印（BS08-062）は従来どおりスピリット召喚でのみ読む ===")
{
    const s = createGame("u06-f12-legacy", { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "main"
    put(s, "p1", GRAVITY, 1) // Lv2
    assert(effectiveCost(s, "p1", getCard(WHITE_SPIRIT)) === 3, "白のスピリットカードでは白3つに固定される（従来どおり）")
    assert(effectiveCost(s, "p1", getCard(WHITE_ULT)) === 5, "白のアルティメットカードでは固定されない（従来どおり）")
}


// 025-3（合体中・相手のアタックステップ・疲労状態でブロックできる）の実行確認。
// 新部品ではないが、カバレッジの未実行を増やさないためにここで1場面だけ置く
console.log("=== BS30-025-3：合体中は疲労状態でもブロックできる（未合体ではできない） ===")
{
    const BRAVE = "BS19-074" // 砲獣アークィドリー（白ブレイヴ。合体条件コスト4以上）
    const setup = (seed: string, combine: boolean) => {
        const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
        runTurnStart(s)
        s.turn = 3
        s.players.p1.reserve = 10
        s.players.p2.reserve = 10
        s.players.p1.hand = []
        s.players.p2.hand = []
        const blizzard = put(s, "p1", "BS30-025", 2) // Lv2
        if (combine) {
            // 合体は自分のメインステップで行い、その後相手のアタックステップへ移す
            s.turnPlayer = "p1"
            s.phase = "main"
            const brave = put(s, "p1", BRAVE, 1)
            handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: blizzard.instanceId })
            assert(s.players.p1.field.combinedBraves.length === 1, "合体できた")
        }
        s.turnPlayer = "p2"
        s.phase = "attack"
        blizzard.isRested = true
        const attacker = put(s, "p2", ATTACKER, 1)
        assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言が通る")
        assert(act(s, "p1", { type: "pass" }) === null, "防御側パス")
        assert(act(s, "p2", { type: "pass" }) === null, "攻撃側パス")
        return { s, blizzard }
    }
    const combined = setup("u06-025-3-combined", true)
    assert(act(combined.s, "p1", { type: "block", instanceId: combined.blizzard.instanceId }) === null, "合体中は疲労状態でもブロックできる")
    const plain = setup("u06-025-3-plain", false)
    assert(act(plain.s, "p1", { type: "block", instanceId: plain.blizzard.instanceId }) !== null, "未合体では疲労状態でブロックできない")
}

console.log("すべてのチェックに合格しました 🎉（part1313）")
