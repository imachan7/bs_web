// smoke パート1273（BS28 u04：N5 自分の手札の破棄枚数-1・F13① pay のドロー・F13② バーストのオープン・F13③ ブレイヴ破壊の記録。issue #844）
// 新しく足した部品だけを、動く場面と動かない場面で確認する
import { act, assert, createGame, createInstance, destroySpirit, fireSummonTrigger, getCard, placeBurst, refreshLevelAsOverrides, runTurnStart, timedHas } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const TREASURE = "BS28-071" // 海帝国の秘宝（青ネクサス・Lv2：自分のアタックステップに青のスピリット/アルティメットの効果で破棄する手札-1枚）
const DAIKOKU = "BS28-025" // 四甲天ダイコク（緑スピリット・コスト5。『召喚時』手札すべてを破棄して相手の手札と同じ枚数ドロー）
const PEACOCK = "BS28-034" // 重巡機ピーコックルーザー（白スピリット・コスト7。バースト：デッキを上から3枚オープンして機獣を召喚）
const WAVE = "BS28-083" // ゴルディアスウェーブ（青マジック・コスト3。ブレイヴ1つを破壊し、そのホストの効果をこのバトルの間発揮させない）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const KIGU = "BS03-037" // ラタトスカ（白・コスト1・系統：機獣）
const HOST = "SD01-007" // スティラホーン（赤・コスト5・効果なし）。ブレイヴの合体条件コスト4以上を満たす
const PANDA = "BS21-063" // ぐるみパンダ（黄ブレイヴ・コスト4）
const SCORPION = "BS26-063" // 天蠍星鎧ブレイヴスコーピオン（青ブレイヴ・コスト6。『このスピリットの破壊時』にトラッシュの青ネクサス3枚を配置）
const DRAWBURST = "BS15-076" // 妖華吸血爪（バースト：2枚ドロー。083 の場面で「自分のバーストをセットしている」側に使う）
const DISCARD_SPIRIT = "TEST-U04-DISCARD-SPIRIT" // テスト用青スピリット：『召喚時』に自分の手札2枚を破棄する
const DISCARD_GREEN = "TEST-U04-DISCARD-GREEN" // テスト用緑スピリット：『召喚時』に自分の手札2枚を破棄する（青ではないので減らない）
const DISCARD_OPP = "TEST-U04-DISCARD-OPP" // テスト用青スピリット：『召喚時』に相手の手札2枚を破棄する（自分の手札ではないので減らない）
const PAY_DISCARD_SPIRIT = "TEST-U04-PAY-DISCARD-SPIRIT" // テスト用青スピリット：『召喚時』に手札1枚を破棄するコストで1枚ドローする
const PAY_MOVECARDS_SPIRIT = "TEST-U04-PAY-MOVECARDS-SPIRIT" // テスト用青スピリット：『召喚時』に手札2枚をトラッシュへ置くコストで1枚ドローする
const REVIVE_SPIRIT = "TEST-U04-REVIVE" // テスト用青スピリット：自分のスピリットが破壊されたとき、手札1枚を破棄して疲労せずに場に戻す
const ARMOR_BRAVE = "TEST-U04-ARMOR-BRAVE" // テスト用ブレイヴ：合体中は青の効果を受けない【装甲：青】
const DESTROY_MAGIC = "TEST-U04-DESTROY" // テスト用マジック：スピリット1体を破壊する（034 のバーストを誘発させるため）

CARD_DB.set(DISCARD_SPIRIT, {
    ...getCard(VANILLA),
    cardId: DISCARD_SPIRIT,
    name: "手札破棄テスト（青）",
    colors: ["blue"],
    cost: 1,
    reduction: ["blue"],
    effects: [{ id: "TEST-U04-DISCARD-SPIRIT-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2, 3], action: { type: "discard", from: "hand", side: "own", count: 2 } }],
} as never)
CARD_DB.set(DISCARD_GREEN, {
    ...getCard(VANILLA),
    cardId: DISCARD_GREEN,
    name: "手札破棄テスト（緑）",
    colors: ["green"],
    cost: 1,
    reduction: ["green"],
    effects: [{ id: "TEST-U04-DISCARD-GREEN-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2, 3], action: { type: "discard", from: "hand", side: "own", count: 2 } }],
} as never)
CARD_DB.set(DISCARD_OPP, {
    ...getCard(VANILLA),
    cardId: DISCARD_OPP,
    name: "手札破棄テスト（相手）",
    colors: ["blue"],
    cost: 1,
    reduction: ["blue"],
    effects: [{ id: "TEST-U04-DISCARD-OPP-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2, 3], action: { type: "discard", from: "hand", side: "opponent", count: 2 } }],
} as never)
CARD_DB.set(PAY_DISCARD_SPIRIT, {
    ...getCard(VANILLA),
    cardId: PAY_DISCARD_SPIRIT,
    name: "破棄コストテスト（青）",
    colors: ["blue"],
    cost: 1,
    reduction: ["blue"],
    effects: [{ id: "TEST-U04-PAY-DISCARD-SPIRIT-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2, 3], action: { type: "pay", cost: { type: "discard", from: "hand", side: "own", count: 1 }, then: { type: "draw", count: 1 } } }],
} as never)
CARD_DB.set(PAY_MOVECARDS_SPIRIT, {
    ...getCard(VANILLA),
    cardId: PAY_MOVECARDS_SPIRIT,
    name: "手札置きコストテスト（青）",
    colors: ["blue"],
    cost: 1,
    reduction: ["blue"],
    effects: [{ id: "TEST-U04-PAY-MOVECARDS-SPIRIT-e1", kind: "triggered", trigger: "onSummon", levels: [1, 2, 3], action: { type: "pay", cost: { type: "moveCards", from: "hand", count: 2, dest: "trash" }, then: { type: "draw", count: 1 } } }],
} as never)
CARD_DB.set(REVIVE_SPIRIT, {
    ...getCard(VANILLA),
    cardId: REVIVE_SPIRIT,
    name: "復活コストテスト（青）",
    colors: ["blue"],
    cost: 1,
    reduction: ["blue"],
    effects: [{ id: "TEST-U04-REVIVE-e1", kind: "reviveOnDestroy", levels: [1, 2, 3], scope: "ownAll", optional: true, when: {}, revived: { rested: false }, cost: { handDiscardOne: true } }],
} as never)
CARD_DB.set(ARMOR_BRAVE, {
    ...getCard(PANDA),
    cardId: ARMOR_BRAVE,
    name: "装甲ブレイヴテスト",
    colors: ["blue"],
    cost: 1,
    reduction: ["blue"],
    effects: [{ id: "TEST-U04-ARMOR-BRAVE-e1", kind: "keyword", keyword: "armor", levels: null, whileCombined: true, colors: ["blue"] }],
} as never)
CARD_DB.set(DESTROY_MAGIC, {
    ...getCard("BS01-115"),
    cardId: DESTROY_MAGIC,
    name: "破壊テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-U04-DESTROY-e1", kind: "magic", timing: "main", action: { type: "destroy", count: 1, anySide: true } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TREASURE).name === "海帝国の秘宝" && getCard(TREASURE).type === "nexus", "TREASURE")
    assert(getCard(DAIKOKU).name === "四甲天ダイコク" && getCard(DAIKOKU).type === "spirit", "DAIKOKU")
    assert(getCard(PEACOCK).name === "重巡機ピーコックルーザー" && getCard(PEACOCK).type === "spirit", "PEACOCK")
    assert(getCard(WAVE).name === "ゴルディアスウェーブ" && getCard(WAVE).type === "magic", "WAVE")
    const t2 = getCard(TREASURE).effects.find((e) => e.id === "BS28-071-e2")
    assert(t2 !== undefined && t2.kind === "ownHandDiscardMod" && t2.amount === 1 && t2.color === "blue", "071-2 は ownHandDiscardMod（青・-1枚）")
    const d1 = getCard(DAIKOKU).effects.find((e) => e.id === "BS28-025-e1")
    assert(d1 !== undefined && d1.kind === "triggered" && d1.trigger === "onSummon", "025-1 は『召喚時』")
    const p1 = getCard(PEACOCK).effects.find((e) => e.id === "BS28-034-e1")
    assert(p1 !== undefined && p1.kind === "burst", "034-1 はバースト")
    const w1 = getCard(WAVE).effects.find((e) => e.id === "BS28-083-e1")
    assert(w1 !== undefined && w1.kind === "magic", "083-1 はマジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 10
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.field.spirits = []
        p.field.nexuses = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
// 相手（p2）の合体スピリット：ホストにブレイヴを合体させる
function hostWith(s: GameState, host: string, braves: string[]) {
    const h = createInstance(host, s.turn - 1, 3)
    s.players.p2.field.spirits.push(h)
    h.braveRefs = braves.map((b, i) => {
        const inst = createInstance(b, s.turn - 1, 0)
        inst.braveCombined = true
        s.players.p2.field.combinedBraves.push(inst)
        return { slot: i === 0 ? "single" : "double", instanceId: inst.instanceId } as never
    })
    refreshLevelAsOverrides(s)
    return h
}

console.log("=== N5-1 BS28-071-2：自分のアタックステップに青のスピリットの効果で自分の手札2枚を破棄すると、1枚になる ===")
{
    const s = game("n5-1")
    s.phase = "attack"
    putNexus(s, "p1", TREASURE, 1) // Lv2
    const src = put(s, "p1", DISCARD_SPIRIT, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p1.hand.length === 2, "破棄されるのは1枚だけ")
    assert(s.players.p1.trashCards.length === 1, "トラッシュへ行くのは1枚だけ")
}

console.log("=== N5-1b：メインステップでは 071-2 は働かず、2枚とも破棄される ===")
{
    const s = game("n5-1b")
    putNexus(s, "p1", TREASURE, 1) // Lv2 だがメインステップ
    const src = put(s, "p1", DISCARD_SPIRIT, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p1.hand.length === 1, "破棄されるのは2枚")
    assert(s.players.p1.trashCards.length === 2, "トラッシュへ行くのは2枚")
}

console.log("=== N5-1c：Lv2 の海帝国の秘宝が2つあると、2枚破棄が0枚になる ===")
{
    const s = game("n5-1c")
    s.phase = "attack"
    putNexus(s, "p1", TREASURE, 1)
    putNexus(s, "p1", TREASURE, 1)
    const src = put(s, "p1", DISCARD_SPIRIT, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p1.hand.length === 3, "0枚になるので手札は減らない")
    assert(s.players.p1.trashCards.length === 0, "トラッシュへ行くカードはない")
}

console.log("=== N5-1d：緑のスピリットの効果による自分の手札の破棄は、青ではないので減らない ===")
{
    const s = game("n5-1d")
    s.phase = "attack"
    putNexus(s, "p1", TREASURE, 1) // Lv2
    const src = put(s, "p1", DISCARD_GREEN, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p1.hand.length === 1, "緑の効果の破棄は2枚のまま")
    assert(s.players.p1.trashCards.length === 2, "トラッシュへ行くのは2枚")
}

console.log("=== N5-1e：相手の手札の破棄は、自分の手札ではないので減らない ===")
{
    const s = game("n5-1e")
    s.phase = "attack"
    putNexus(s, "p1", TREASURE, 1) // Lv2
    const src = put(s, "p1", DISCARD_OPP, 1)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p2.hand.length === 1, "相手の手札の破棄は2枚のまま")
    assert(s.players.p2.trashCards.length === 2, "トラッシュへ行くのは2枚")
}

console.log("=== N5-2：自分のアタックステップに青のスピリットの「手札1枚を破棄するコスト」は0枚になるので払えず、pay 全体が不発になる ===")
{
    const s = game("n5-2")
    s.phase = "attack"
    putNexus(s, "p1", TREASURE, 1) // Lv2
    const src = put(s, "p1", PAY_DISCARD_SPIRIT, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p1.hand.length === 2, "コストが払えないので手札は減らない")
    assert(s.players.p1.deck.length === 40, "then のドローも起きない")
    assert(s.players.p1.trashCards.length === 0, "破棄されるカードはない")
}

console.log("=== N5-2b：メインステップでは破棄コストが払えて、1枚破棄して1枚ドローする ===")
{
    const s = game("n5-2b")
    putNexus(s, "p1", TREASURE, 1) // Lv2 だがメインステップ
    const src = put(s, "p1", PAY_DISCARD_SPIRIT, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p1.hand.length === 2, "1枚破棄して1枚ドローするので手札は2枚のまま")
    assert(s.players.p1.deck.length === 39, "ドローでデッキが1枚減る")
    assert(s.players.p1.trashCards.length === 1, "破棄されるのは1枚")
}

console.log("=== N5-3：自分のアタックステップに青のスピリットの「手札2枚をトラッシュへ置くコスト」は1枚になる ===")
{
    const s = game("n5-3")
    s.phase = "attack"
    putNexus(s, "p1", TREASURE, 1) // Lv2
    const src = put(s, "p1", PAY_MOVECARDS_SPIRIT, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p1.hand.length === 3, "1枚置いて1枚ドローするので手札は3枚のまま")
    assert(s.players.p1.deck.length === 39, "ドローでデッキが1枚減る")
    assert(s.players.p1.trashCards.length === 1, "置かれるのは1枚だけ")
}

console.log("=== N5-3b：メインステップでは手札2枚を置くコストのまま ===")
{
    const s = game("n5-3b")
    putNexus(s, "p1", TREASURE, 1) // Lv2 だがメインステップ
    const src = put(s, "p1", PAY_MOVECARDS_SPIRIT, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", src)
    assert(s.players.p1.hand.length === 2, "2枚置いて1枚ドローするので手札は2枚になる")
    assert(s.players.p1.deck.length === 39, "ドローでデッキが1枚減る")
    assert(s.players.p1.trashCards.length === 2, "置かれるのは2枚")
}

console.log("=== N5-4：自分のアタックステップに青のスピリットの復活コスト「手札1枚を破棄」は0枚になるので、復活できない ===")
{
    const s = game("n5-4")
    s.phase = "attack"
    putNexus(s, "p1", TREASURE, 1) // Lv2
    put(s, "p1", REVIVE_SPIRIT, 1)
    const victim = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    destroySpirit(s, "p1", victim.instanceId, "destroy")
    assert(!s.players.p1.field.spirits.includes(victim), "手札の破棄コストが払えないので場に戻らない")
    assert(s.players.p1.hand.length === 1, "手札は減らない")
}

console.log("=== N5-4b：メインステップでは手札1枚を破棄して復活できる ===")
{
    const s = game("n5-4b")
    putNexus(s, "p1", TREASURE, 1) // Lv2 だがメインステップ
    put(s, "p1", REVIVE_SPIRIT, 1)
    const victim = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    destroySpirit(s, "p1", victim.instanceId, "destroy")
    assert(s.players.p1.field.spirits.includes(victim), "破棄コストを払って場に戻る")
    assert(victim.isRested === false, "戻るのは回復状態")
    assert(s.players.p1.hand.length === 0, "手札の1枚が破棄される")
}

console.log("=== F13①-1 BS28-025-1：相手の手札が2枚なら、手札すべてを破棄して2枚ドローする ===")
{
    const s = game("f13a-1")
    const d = put(s, "p1", DAIKOKU, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.hand = [VANILLA, VANILLA]
    fireSummonTrigger(s, "p1", d)
    assert(s.players.p1.hand.length === 2, "3枚破棄して2枚ドローする")
    assert(s.players.p1.deck.length === 38, "ドローでデッキが2枚減る")
    assert(s.players.p1.trashCards.length === 3, "破棄した手札3枚がトラッシュへ")
    assert(s.players.p2.hand.length === 2, "相手の手札は変わらない")
}

console.log("=== F13①-2 BS28-025-1：相手の手札が0枚なら、ドローが0枚で pay 全体が不発になり、手札は破棄されない ===")
{
    const s = game("f13a-2")
    const d = put(s, "p1", DAIKOKU, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.hand = []
    fireSummonTrigger(s, "p1", d)
    assert(s.players.p1.hand.length === 3, "コストの手札破棄が払われない")
    assert(s.players.p1.deck.length === 40, "ドローも起きない")
    assert(s.players.p1.trashCards.length === 0, "破棄されるカードはない")
}

console.log("=== F13②-1 BS28-034-1：バーストが発動し、デッキを3枚オープンして機獣を召喚し、残りを破棄してこのスピリットを召喚する ===")
{
    const s = game("f13b-1")
    placeBurst(s, "p2", PEACOCK)
    const victim = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DESTROY_MAGIC]
    s.players.p2.deck = [KIGU, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破壊マジックを使用する")
    assert(!s.players.p2.field.spirits.includes(victim), "破壊されたスピリットは場にない")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === KIGU), "オープンした機獣が召喚される")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === PEACOCK), "ピーコックルーザーがバーストから召喚される")
    assert(s.players.p2.trashCards.filter((c) => c === VANILLA).length === 3, "破壊された1枚とオープンして残った2枚がトラッシュへ")
    assert(s.players.p2.deck.length === 37, "デッキは3枚減る")
    assert(s.players.p2.burst === null, "バースト枠は空")
}

console.log("=== F13②-2 BS28-034-1：発動したがオープンしないと、何も召喚されない（対話） ===")
{
    const s = game("f13b-2", true)
    placeBurst(s, "p2", PEACOCK)
    const victim = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DESTROY_MAGIC]
    s.players.p2.deck = [KIGU, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破壊マジックを使用する")
    assert(s.pendingChoice?.pid === "p2", "バースト発動の確認はバーストの持ち主に出る")
    assert(act(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バーストを発動する")
    assert(s.pendingChoice?.pid === "p2", "オープンの確認はバーストの持ち主に出る")
    assert((s.pendingChoice?.prompt ?? "").includes("オープン"), "確認はデッキのオープン")
    assert(act(s, "p2", { type: "resolveChoice" }) === null, "オープンを断る（選ばない）")
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === PEACOCK), "オープンしなければこのスピリットは召喚されない")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === KIGU), "機獣も召喚されない")
    assert(s.players.p2.deck.length === 40, "デッキは減らない")
    assert(s.players.p2.trashCards.includes(PEACOCK), "発動したバーストはトラッシュへ")
    assert(!s.players.p2.field.spirits.includes(victim), "破壊されたスピリットは場にない")
}

console.log("=== F13②-3 BS28-034-1：オープンした中に召喚できる機獣がなくても、このスピリットは召喚される ===")
{
    const s = game("f13b-3")
    placeBurst(s, "p2", PEACOCK)
    const victim = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DESTROY_MAGIC]
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破壊マジックを使用する")
    assert(!s.players.p2.field.spirits.includes(victim), "破壊されたスピリットは場にない")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === PEACOCK), "召喚できる機獣がなくてもこのスピリットは召喚される")
    assert(s.players.p2.trashCards.filter((c) => c === VANILLA).length === 4, "破壊された1枚とオープンした3枚がトラッシュへ")
    assert(s.players.p2.deck.length === 37, "デッキは3枚減る")
}

console.log("=== F13②-4 BS28-034-1：まとめて召喚する確認を断ると、オープンした機獣は召喚されず破棄されるが、このスピリットは召喚される（対話） ===")
{
    const s = game("f13b-4", true)
    placeBurst(s, "p2", PEACOCK)
    const victim = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DESTROY_MAGIC]
    s.players.p2.deck = [KIGU, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破壊マジックを使用する")
    assert(s.pendingChoice?.pid === "p2", "バースト発動の確認はバーストの持ち主に出る")
    assert(act(s, "p2", { type: "resolveChoice", option: "発動する" }) === null, "バーストを発動する")
    assert(s.pendingChoice?.pid === "p2", "オープンの確認はバーストの持ち主に出る")
    assert(act(s, "p2", { type: "resolveChoice", option: "オープンする" }) === null, "デッキをオープンする")
    assert(s.pendingChoice?.pid === "p2", "まとめて召喚する確認はバーストの持ち主に出る")
    assert((s.pendingChoice?.prompt ?? "").includes("召喚"), "確認は公開中のカードの召喚")
    assert(act(s, "p2", { type: "resolveChoice" }) === null, "まとめて召喚を断る（選ばない）")
    assert(s.pendingChoice?.pid === "p2", "このスピリットの召喚で置くコアの数を聞かれる")
    assert(act(s, "p2", { type: "resolveChoice", option: "コア1個（Lv1）" }) === null, "コア1個で Lv1 で召喚する")
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === KIGU), "断れば機獣は召喚されない")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === PEACOCK), "このスピリットは召喚される")
    assert(s.players.p2.trashCards.includes(KIGU), "召喚しなかった機獣は破棄される")
    assert(s.players.p2.deck.length === 37, "デッキは3枚減る")
}

console.log("=== F13③-1 BS28-083-1：バトル中にブレイヴを破壊すると、そのホストの効果はこのバトルの間発揮しない（バーストなしではコスト3以下の破壊は起きない） ===")
{
    const s = game("f13c-1")
    const h = hostWith(s, HOST, [PANDA])
    const atk = put(s, "p1", VANILLA, 1)
    const cheap = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [WAVE]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックを宣言する")
    assert(act(s, "p2", { type: "pass" }) === null, "相手がパスしてフラッシュの優先権が回る")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュタイミングでゴルディアスウェーブを使う")
    assert(s.players.p2.field.combinedBraves.length === 0, "ブレイヴが破壊される")
    assert(s.players.p2.field.spirits.includes(h), "ホストは場に残る")
    assert(timedHas(s, h, "effectsDisabled"), "ホストの効果はこのバトルの間発揮しない")
    assert(s.players.p2.field.spirits.includes(cheap), "バーストをセットしていないのでコスト3以下の破壊は起きない")
}

console.log("=== F13③-2 BS28-083-1：バーストをセットしているときは、ブレイヴを破壊したホストの効果を止めたうえでコスト3以下のスピリット1体を破壊する ===")
{
    const s = game("f13c-2")
    placeBurst(s, "p1", DRAWBURST)
    const h = hostWith(s, HOST, [PANDA])
    const atk = put(s, "p1", VANILLA, 1)
    const cheap = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [WAVE]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックを宣言する")
    assert(act(s, "p2", { type: "pass" }) === null, "相手がパスしてフラッシュの優先権が回る")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュタイミングでゴルディアスウェーブを使う")
    assert(s.players.p2.field.combinedBraves.length === 0, "ブレイヴが破壊される")
    assert(timedHas(s, h, "effectsDisabled"), "ホストの効果はこのバトルの間発揮しない")
    assert(!s.players.p2.field.spirits.includes(cheap), "コスト3以下のスピリットが破壊される")
    assert(s.players.p2.trashCards.includes(VANILLA), "破壊されたスピリットはトラッシュへ")
}

console.log("=== F13③-3 BS28-083-1：ブレイヴが【装甲：青】で破壊できないときは、ホストの効果は止まらず、バーストをセットしていてもコスト3以下の破壊は起きない ===")
{
    const s = game("f13c-3")
    placeBurst(s, "p1", DRAWBURST)
    const h = hostWith(s, HOST, [ARMOR_BRAVE])
    const atk = put(s, "p1", VANILLA, 1)
    const cheap = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [WAVE]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックを宣言する")
    assert(act(s, "p2", { type: "pass" }) === null, "相手がパスしてフラッシュの優先権が回る")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュタイミングでゴルディアスウェーブを使う")
    assert(s.players.p2.field.combinedBraves.length === 1, "【装甲：青】のブレイヴは破壊されない")
    assert(s.players.p2.field.spirits.includes(h), "ホストは場に残る")
    assert(!timedHas(s, h, "effectsDisabled"), "ブレイヴが破壊されなければホストの効果は止まらない")
    assert(s.players.p2.field.spirits.includes(cheap), "ブレイヴが破壊されなければコスト3以下の破壊も起きない")
}

console.log("=== F13③-4 BS28-083-1：バトル外で使うと「このバトルの間」の効果は記録に残らない ===")
{
    const s = game("f13c-4")
    const h = hostWith(s, HOST, [PANDA])
    const cheap = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [WAVE]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "メインステップでゴルディアスウェーブを使う")
    assert(s.players.p2.field.combinedBraves.length === 0, "ブレイヴが破壊される")
    assert(!timedHas(s, h, "effectsDisabled"), "バトル外では「このバトルの間」の記録は置かれない")
    assert(s.players.p2.field.spirits.includes(cheap), "バーストをセットしていないのでコスト3以下の破壊は起きない")
}

console.log("=== F13③-5 BS28-083-1：ブレイヴの破壊で誘発した効果は、コスト3以下の破壊より先に解決される ===")
{
    const s = game("f13c-5")
    placeBurst(s, "p1", DRAWBURST)
    const h = hostWith(s, HOST, [SCORPION])
    const atk = put(s, "p1", VANILLA, 1)
    const cheap = put(s, "p2", VANILLA, 1)
    s.players.p2.trashCards = [TREASURE, TREASURE, TREASURE]
    s.players.p1.hand = [WAVE]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックを宣言する")
    assert(act(s, "p2", { type: "pass" }) === null, "相手がパスしてフラッシュの優先権が回る")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュタイミングでゴルディアスウェーブを使う")
    assert(s.players.p2.field.combinedBraves.length === 0, "ブレイヴが破壊される")
    assert(timedHas(s, h, "effectsDisabled"), "ホストの効果はこのバトルの間発揮しない")
    assert(!s.players.p2.field.spirits.includes(cheap), "コスト3以下のスピリットが破壊される")
    assert(s.players.p2.field.nexuses.filter((x) => x.cardId === TREASURE).length === 3, "破壊されたブレイヴの効果でネクサス3枚が配置される")
    const placeIdx = s.log.findIndex((m) => m.includes("天蠍星鎧ブレイヴスコーピオンの効果で"))
    const destroyIdx = s.log.findIndex((m) => m.includes("ユウキのロクケラトプスは破壊された"))
    assert(placeIdx !== -1 && destroyIdx !== -1 && placeIdx < destroyIdx, "ブレイヴの破壊で誘発した効果がコスト3以下の破壊より先に解決される（ログ順）")
}
