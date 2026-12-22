// smoke パート1271（BS28 u02：N2 相手によって破棄されたバーストの発動・F4 fireEffect の『バトル時』と【毒刃】だけ・F5 symbolFix の条件 ownBurstSet。issue #841）
// 新しく足した部品だけを、動く場面と動かない場面で確認する
import { act, assert, createGame, createInstance, getCard, placeBurst, refreshLevelAsOverrides, resolveMagic, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { countSymbols } from "../../shared/rules/symbols"
import { magicTargetMissing } from "../../server/src/logic/magic/targetRequirement"

const GROUND = "BS28-072" // グラウンドブレイク（赤マジック・コスト3。バースト：相手の召喚時効果発揮後）
const VENOM = "BS28-074" // バーストヴェノム（紫マジック・コスト3。バースト：自分のライフ減少後）
const GATE = "BS28-081" // イマジナリーゲート（黄マジック・コスト4。バースト：自分のライフ減少後）
const HACHI = "BS28-040" // プリンセス・ハチカズキ（黄スピリット・コスト4）
const MIREFA = "BS28-043" // 歌姫提督ミレファ（黄スピリット・コスト7・系統：詩姫）
const ORCUS = "BS28-017" // 堕天騎士オルクス（紫スピリット・コスト7・Lv2-3【毒刃】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const GRIP = "BS01-030" // グリプ・ハンズ（『召喚時』に1枚ドロー）
const NEXUS = "BS01-100" // ルビーの太陽（ネクサス）
const DRAWBURST = "BS15-076" // 妖華吸血爪（バースト：2枚ドロー。相手破棄時の旗は無い）
const TIMELEAP = "BS02-107" // タイムリープ（メイン効果は fireEffect だけ）
const ALGO = "BS13-084" // アルゴアタック（メイン効果に配置の部分がある）
const SHADOW = "BS22-077" // シャイニングシャドウ（fireEffect は if の中）
const MEDUSA = "BS06-021" // 蛇后妃メドゥーサ（『バトル時』に1枚ドロー。【毒刃】ではない）
const DISCARD_BURST = "TEST-U02-DISCARD-BURST" // テスト用マジック：相手のセット中のバーストを破棄する
const DISCARD_BURST_OWN = "TEST-U02-DISCARD-BURST-OWN" // テスト用マジック：自分のセット中のバーストを破棄する
const DISCARD_HAND = "TEST-U02-DISCARD-HAND" // テスト用マジック：相手の手札を1枚破棄する

CARD_DB.set(DISCARD_BURST, {
    ...getCard("BS01-115"),
    cardId: DISCARD_BURST,
    name: "バースト破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-U02-DISCARD-BURST-e1", kind: "magic", timing: "main", action: { type: "discard", from: "burst", side: "opponent", count: 1 } }],
} as never)
CARD_DB.set(DISCARD_BURST_OWN, {
    ...getCard("BS01-115"),
    cardId: DISCARD_BURST_OWN,
    name: "自分のバースト破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-U02-DISCARD-BURST-OWN-e1", kind: "magic", timing: "main", action: { type: "discard", from: "burst", side: "own", count: 1 } }],
} as never)
CARD_DB.set(DISCARD_HAND, {
    ...getCard("BS01-115"),
    cardId: DISCARD_HAND,
    name: "手札破棄テスト",
    cost: 0,
    reduction: [],
    flash: false,
    effects: [{ id: "TEST-U02-DISCARD-HAND-e1", kind: "magic", timing: "main", action: { type: "discard", from: "hand", side: "opponent", count: 1 } }],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GROUND).name === "グラウンドブレイク" && getCard(GROUND).type === "magic", "GROUND")
    assert(getCard(VENOM).name === "バーストヴェノム" && getCard(VENOM).type === "magic", "VENOM")
    assert(getCard(GATE).name === "イマジナリーゲート" && getCard(GATE).type === "magic", "GATE")
    assert(getCard(HACHI).name === "プリンセス・ハチカズキ" && getCard(HACHI).type === "spirit", "HACHI")
    assert(getCard(MIREFA).name === "歌姫提督ミレファ" && getCard(MIREFA).type === "spirit", "MIREFA")
    assert(getCard(ORCUS).name === "堕天騎士オルクス" && getCard(ORCUS).type === "spirit", "ORCUS")
    for (const id of [GROUND, VENOM, GATE]) {
        const burst = getCard(id).effects.find((e) => e.kind === "burst")
        assert(burst !== undefined && burst.kind === "burst" && burst.activateWhenDiscardedByOpponent === true, id + " のバーストに相手破棄時の旗がある")
    }
    const drawBurst = getCard(DRAWBURST).effects.find((e) => e.kind === "burst")
    assert(drawBurst !== undefined && drawBurst.kind === "burst" && drawBurst.activateWhenDiscardedByOpponent === undefined, "DRAWBURST には旗が無い")
    const hachi1 = getCard(HACHI).effects.find((e) => e.id === "BS28-040-e1")
    assert(hachi1 !== undefined && hachi1.kind === "fieldEvent" && hachi1.event === "ownBurstDiscardedByOpponent", "040-1 は新しい出来事")
    const mirefa1 = getCard(MIREFA).effects.find((e) => e.id === "BS28-043-e1")
    assert(mirefa1 !== undefined && mirefa1.kind === "fieldEvent" && mirefa1.event === "ownBurstDiscardedByOpponent", "043-1 は新しい出来事")
    const mirefa3 = getCard(MIREFA).effects.find((e) => e.id === "BS28-043-e3")
    assert(mirefa3 !== undefined && mirefa3.kind === "symbolFix" && mirefa3.condition !== undefined && "ownBurstSet" in mirefa3.condition && mirefa3.condition.ownBurstSet === true, "043-3 に ownBurstSet の条件がある")
    const orcus2 = getCard(ORCUS).effects.find((e) => e.id === "BS28-017-e2")
    assert(orcus2 !== undefined && orcus2.kind === "triggered" && orcus2.keyword === "dokuba", "017-2 は【毒刃】")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "yellow" })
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
function putNexus(s: GameState, pid: PlayerId, cardId: string) {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== N2-1 BS28-072：相手の効果でセット中のバーストが破棄されると、そのバーストが発動する（スピリット2体とネクサス1つを破壊） ===")
{
    const s = game("n2-1")
    placeBurst(s, "p2", GROUND)
    const v1 = put(s, "p1", VANILLA)
    const v2 = put(s, "p1", VANILLA)
    putNexus(s, "p1", NEXUS)
    s.players.p1.hand = [DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破棄マジックを使用する")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === v1.instanceId), "スピリット1体目が破壊される")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === v2.instanceId), "スピリット2体目が破壊される")
    assert(s.players.p1.field.nexuses.length === 0, "ネクサスが破壊される")
    assert(s.players.p2.trashCards.includes(GROUND), "グラウンドブレイクはトラッシュにある")
    assert(s.players.p2.burst === null, "バースト枠は空")
}

console.log("=== N2-1b BS28-074：相手の効果で破棄されると発動し、相手のスピリットのコア2個をトラッシュへ ===")
{
    const s = game("n2-1b")
    placeBurst(s, "p2", VENOM)
    const v = put(s, "p1", VANILLA, 3)
    const trash0 = s.players.p1.trashCores
    s.players.p1.hand = [DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破棄マジックを使用する")
    assert(v.cores === 1, "スピリットのコアが2個減る")
    assert(s.players.p1.trashCores === trash0 + 2, "減ったコアはトラッシュへ")
    assert(s.players.p2.trashCards.includes(VENOM), "バーストヴェノムはトラッシュにある")
}

console.log("=== N2-1c BS28-081：相手の効果で破棄されると発動し、手札の黄のスピリットを召喚する ===")
{
    const s = game("n2-1c")
    placeBurst(s, "p2", GATE)
    s.players.p2.hand = [HACHI]
    s.players.p1.hand = [DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破棄マジックを使用する")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === HACHI), "ハチカズキが召喚される")
    assert(s.players.p2.hand.length === 0, "手札は空になる")
}

console.log("=== N2-2：自分の効果で自分のバーストを破棄しても発動しない ===")
{
    const s = game("n2-2")
    s.turnPlayer = "p2"
    placeBurst(s, "p2", GROUND)
    const v1 = put(s, "p1", VANILLA)
    s.players.p2.hand = [DISCARD_BURST_OWN]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "自分のバーストを破棄するマジックを使用する")
    assert(s.players.p2.trashCards.includes(GROUND), "グラウンドブレイクはトラッシュにある")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === v1.instanceId), "スピリットは破壊されない")
}

console.log("=== N2-3：バーストではなく手札から破棄されても発動しない ===")
{
    const s = game("n2-3")
    s.players.p2.hand = [GROUND]
    const v1 = put(s, "p1", VANILLA)
    s.players.p1.hand = [DISCARD_HAND]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "手札破棄マジックを使用する")
    assert(s.players.p2.trashCards.includes(GROUND), "グラウンドブレイクはトラッシュにある")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === v1.instanceId), "スピリットは破壊されない")
}

console.log("=== N2-4：発動の確認を断ると発動しない（対話） ===")
{
    const s = game("n2-4", true)
    placeBurst(s, "p2", GROUND)
    const v1 = put(s, "p1", VANILLA)
    s.players.p1.hand = [DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破棄マジックを使用する")
    assert(s.pendingChoice?.pid === "p2", "発動の確認はバーストの持ち主に出る")
    assert((s.pendingChoice?.prompt ?? "").includes("グラウンドブレイク"), "確認はグラウンドブレイクのバースト")
    assert(act(s, "p2", { type: "resolveChoice" }) === null, "確認を断る（選ばない）")
    assert(s.pendingChoice === null, "選択待ちは残らない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === v1.instanceId), "スピリットは破壊されない")
    assert(s.players.p2.trashCards.includes(GROUND), "グラウンドブレイクはトラッシュにある")
}

console.log("=== N2-5 BS28-040 と旗つきバーストの重なり：発動はカード自身の経路の1回だけ（040 の経路は重ねて発動させない） ===")
{
    const s = game("n2-5")
    put(s, "p2", HACHI, 1)
    placeBurst(s, "p2", GROUND)
    put(s, "p1", VANILLA)
    put(s, "p1", VANILLA)
    const v3 = put(s, "p1", VANILLA)
    s.players.p1.hand = [DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破棄マジックを使用する")
    assert(s.players.p1.field.spirits.length === 1, "破壊は2体まで（3体目は残る）")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === v3.instanceId), "3体目が残る")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}

console.log("=== N2-6a BS28-040：破棄されたのが旗のないマジックのバーストなら、040 の経路で条件を無視して発動する ===")
{
    const s = game("n2-6a")
    put(s, "p2", HACHI, 1)
    placeBurst(s, "p2", DRAWBURST)
    s.players.p1.hand = [DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破棄マジックを使用する")
    assert(s.players.p2.deck.length === 38, "妖華吸血爪のバーストで2枚ドローする")
    assert(s.players.p2.trashCards.includes(DRAWBURST), "妖華吸血爪はトラッシュにある")
}

console.log("=== N2-6b BS28-040：破棄されたバーストがスピリットカードなら発動しない（マジックだけ） ===")
{
    const s = game("n2-6b")
    put(s, "p2", HACHI, 1)
    placeBurst(s, "p2", VANILLA)
    const v1 = put(s, "p1", VANILLA)
    s.players.p1.hand = [DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破棄マジックを使用する")
    assert(s.players.p2.trashCards.includes(VANILLA), "破棄されたスピリットはトラッシュにある")
    assert(s.players.p2.hand.length === 0, "ドローは起きない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === v1.instanceId), "盤面は変わらない")
}

console.log("=== N2-7 BS28-043-1：セットしているこのカードが相手によって破棄されたとき、相手のスピリット1体をデッキの下に戻す ===")
{
    const s = game("n2-7")
    placeBurst(s, "p2", MIREFA)
    const grip = put(s, "p1", GRIP)
    s.players.p1.hand = [DISCARD_BURST]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "破棄マジックを使用する")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === grip.instanceId), "グリプ・ハンズはフィールドを離れる")
    assert(s.players.p1.deck.length === 41, "デッキが1枚増える")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === GRIP, "デッキの一番下に戻る")
    assert(s.players.p2.trashCards.includes(MIREFA), "ミレファはトラッシュにある")
}

console.log("=== N2-8 BS28-043-1：自分の効果で破棄したときは発動しない ===")
{
    const s = game("n2-8")
    s.turnPlayer = "p2"
    placeBurst(s, "p2", MIREFA)
    const grip = put(s, "p1", GRIP)
    s.players.p2.hand = [DISCARD_BURST_OWN]
    assert(act(s, "p2", { type: "castMagic", handIndex: 0 }) === null, "自分のバーストを破棄するマジックを使用する")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === grip.instanceId), "グリプ・ハンズは残る")
}

console.log("=== F4-1 BS28-017-1：相手のアタックでバーストが発動し、召喚された後、自分のスピリットの【毒刃】を発揮させる ===")
{
    const s = game("f4-1")
    placeBurst(s, "p2", ORCUS)
    put(s, "p2", ORCUS, 2)
    const atk = put(s, "p1", VANILLA)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックを宣言する")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.field.spirits.filter((x) => x.cardId === ORCUS).length === 2, "オルクスがバースト召喚される")
    assert((atk.underCards ?? []).length === 1, "場のLv2オルクスの【毒刃】が発揮され、相手のスピリットの下に1枚置かれる")
    assert(s.players.p1.deck.length === 39, "下のカードは相手のデッキから取る")
}

console.log("=== F4-2 BS28-074 フラッシュ効果：自分のスピリットの【毒刃】だけを発揮させる ===")
{
    const s = game("f4-2")
    put(s, "p1", ORCUS, 2)
    const target = put(s, "p2", VANILLA)
    s.players.p1.hand = [VENOM]
    resolveMagic(s, "p1", VENOM, "flash")
    assert((target.underCards ?? []).length === 1, "【毒刃】が発揮され、相手のスピリットの下に1枚置かれる")
    assert(s.players.p2.deck.length === 39, "下のカードは相手のデッキから取る")
}

console.log("=== F4-3：Lv1のオルクスは【毒刃】を持たないので発揮させられない ===")
{
    const s = game("f4-3")
    put(s, "p1", ORCUS, 1)
    const target = put(s, "p2", VANILLA)
    s.players.p1.hand = [VENOM]
    resolveMagic(s, "p1", VENOM, "flash")
    assert((target.underCards ?? []).length === 0, "下に置かれない")
    assert(s.players.p2.deck.length === 40, "相手のデッキは減らない")
}

console.log("=== F4-4 BS28-074：【毒刃】でない『バトル時』効果は発揮させない（dokubaOnly） ===")
{
    const s = game("f4-4")
    put(s, "p1", MEDUSA, 1)
    put(s, "p1", ORCUS, 2)
    const target = put(s, "p2", VANILLA)
    s.players.p1.hand = [VENOM]
    resolveMagic(s, "p1", VENOM, "flash")
    assert((target.underCards ?? []).length === 1, "オルクスの【毒刃】が発揮される")
    assert(s.players.p1.deck.length === 40, "メドゥーサの『バトル時』ドローは発揮されない")
}

console.log("=== F4-5 BS02-107 タイムリープ：発揮させられる『召喚時』効果を持つスピリットがいなければメインで使えない ===")
{
    const s = game("f4-5a")
    s.players.p1.hand = [TIMELEAP]
    assert(magicTargetMissing(s, "p1", getCard(TIMELEAP), "main") === true, "スピリットがいないと対象不足")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) !== null, "スピリットがいないと使用できない")
    assert(s.players.p1.hand.includes(TIMELEAP), "タイムリープは手札に残る")
    const t = game("f4-5b")
    put(t, "p1", VANILLA)
    t.players.p1.hand = [TIMELEAP]
    assert(magicTargetMissing(t, "p1", getCard(TIMELEAP), "main") === true, "バニラだけでも対象不足")
    assert(act(t, "p1", { type: "castMagic", handIndex: 0 }) !== null, "『召喚時』効果を持つスピリットがいないと使用できない")
}

console.log("=== F4-6 BS02-107 タイムリープ：『召喚時』効果を持つスピリットがいれば使える（その効果が発揮される） ===")
{
    const s = game("f4-6")
    put(s, "p1", GRIP)
    s.players.p1.hand = [TIMELEAP]
    assert(magicTargetMissing(s, "p1", getCard(TIMELEAP), "main") === false, "対象不足ではない")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "タイムリープを使用できる")
    assert(s.players.p1.deck.length === 39, "グリプ・ハンズの『召喚時』が発揮され1枚ドローする")
    assert(s.players.p1.hand.length === 1, "ドローした1枚が手札にある")
}

console.log("=== F4-7 BS13-084・BS22-077：対象を取らない部分があるので、スピリットがいなくても使える ===")
{
    const s = game("f4-7")
    assert(magicTargetMissing(s, "p1", getCard(ALGO), "main") === false, "アルゴアタックは対象不足にならない（配置の部分がある）")
    assert(magicTargetMissing(s, "p1", getCard(SHADOW), "flash") === false, "シャイニングシャドウは対象不足にならない（fireEffect は if の中）")
    s.players.p1.hand = [ALGO]
    assert(act(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "アルゴアタックをメインで使用できる")
}

console.log("=== F5-1 BS28-043-3：Lv2で自分のバーストをセットしている間、系統：詩姫のシンボルは黄のシンボル2つになる ===")
{
    const s = game("f5-1")
    put(s, "p2", MIREFA, 2)
    placeBurst(s, "p2", VANILLA)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p2, ["yellow"], true) === 2, "ミレファのシンボルは黄2つになる")
}

console.log("=== F5-2 BS28-043-3：バーストをセットしていないとき・Lv1のときは変わらない ===")
{
    const s = game("f5-2a")
    put(s, "p2", MIREFA, 2)
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p2, ["yellow"], true) === 1, "バースト未セットでは黄1つ")
    const t = game("f5-2b")
    put(t, "p2", MIREFA, 1)
    placeBurst(t, "p2", VANILLA)
    refreshLevelAsOverrides(t)
    assert(countSymbols(t.players.p2, ["yellow"], true) === 1, "Lv1では黄1つ")
}
