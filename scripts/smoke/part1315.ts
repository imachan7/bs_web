// smoke パート1315（BS30 u08：青の F5。035-1・065-1・070-1 の triggerSuppression 形と、
// 035-2 の reviveOnDestroy.cost.opponentHandDiscardRandomOne）
// F5 の基本形は part1311 で確認済み。ここは u08 の3節の形（対象カテゴリ・両陣営・合体中ゲート）と新しいコスト欄だけを見る（#939）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"

const HYDRA = "BS30-035" // アトライア・ハイドラ（035-1 両陣営スピリット召喚時抑制／035-2 相手手札破棄で残る）
const ANTARES = "BS30-065" // 星銃剣アンタレス（065-1 スピリット状態のときだけ両陣営スピリット召喚時抑制）
const DETECTOR = "BS30-070" // 巨海の剣刃探知機（070-1 スピリット/ブレイヴ召喚時＋ネクサス配置時抑制）
const IGOU = "BS30-036" // ビヤーキー（系統：異合。035-2 の対象）
const BASE = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

const drawOnSummon = (id: string, levels: number[]) => [
    { id: `${id}-e1`, kind: "triggered", trigger: "onSummon", levels, optional: false, action: { type: "draw", count: 1 } },
]
const vanilla = (id: string, cost: number, extra: object = {}): string => {
    CARD_DB.set(id, { ...getCard(BASE), cardId: id, cost, effects: [], ...extra })
    return id
}
// 『このスピリットの召喚時』に1枚ドローするスピリット
const DRAW_SPIRIT = vanilla("TEST-U08-DRAW-SP", 1, { effects: drawOnSummon("TEST-U08-DRAW-SP", [1]) })
// 『このアルティメットの召喚時』に1枚ドローするアルティメット
const DRAW_ULT = vanilla("TEST-U08-DRAW-ULT", 3, {
    type: "ultimate",
    levels: [{ level: 3, cores: 1, bp: 6000 }],
    symbol: ["ultimate"],
    reduction: [],
    effects: drawOnSummon("TEST-U08-DRAW-ULT", [3]),
})
// 『このブレイヴの召喚時』に1枚ドローするブレイヴ（合体条件なし＝スピリット状態で召喚できる）
const DRAW_BRAVE = vanilla("TEST-U08-DRAW-BRV", 1, {
    type: "brave",
    levels: [{ level: 1, cores: 1, bp: 2000 }],
    braveLevels: [{ level: 1, cores: 0, bp: 1000 }],
    symbol: [],
    effects: drawOnSummon("TEST-U08-DRAW-BRV", [1]),
})
// 『このネクサスの配置時』に1枚ドローするネクサス
const DRAW_NEXUS = vanilla("TEST-U08-DRAW-NEX", 1, {
    type: "nexus",
    levels: [{ level: 1, cores: 0, bp: 0 }],
    symbol: ["blue"],
    effects: [
        { id: "TEST-U08-DRAW-NEX-e1", kind: "triggered", trigger: "onDeploy", levels: [1], optional: false, action: { type: "draw", count: 1 } },
    ],
})
// 合体先のスピリット（コスト4以上＝アンタレスの合体条件を満たす）
const HOST = vanilla("TEST-U08-HOST", 4, { colors: ["blue"], symbol: ["blue"] })
// 系統を持たないスピリット（035-2 の対象外）
const PLAIN = vanilla("TEST-U08-PLAIN", 2, { family: ["護将"] })

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p2.deck = Array.from({ length: 40 }, () => BASE)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some(
        (i) => i.instanceId === inst.instanceId,
    )

console.log("=== 035-1 動く：両陣営の『このスピリットの召喚時』が発揮されない ===")
{
    const s = game("u08-035-own")
    put(s, "p1", HYDRA, 1)
    s.players.p1.hand = [DRAW_SPIRIT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "自分のドロー持ちスピリットを召喚する")
    assert(s.players.p1.hand.length === 0, "自分の『このスピリットの召喚時』も発揮されずドローしない")
}
{
    const s = game("u08-035-opp")
    put(s, "p1", HYDRA, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [DRAW_SPIRIT]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手がドロー持ちスピリットを召喚する")
    assert(s.players.p2.hand.length === 0, "相手の『このスピリットの召喚時』も発揮されずドローしない")
}

console.log("=== 035-1 効きすぎない：アルティメットの召喚時は発揮する／ハイドラが離れれば戻る ===")
{
    const s = game("u08-035-ult")
    put(s, "p1", HYDRA, 1)
    s.players.p1.hand = [DRAW_ULT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ドロー持ちアルティメットを召喚する")
    assert(s.players.p1.hand.length === 1, "アルティメットの召喚時はカテゴリが違うので発揮してドローする")
}
{
    const s = game("u08-035-gone")
    const hydra = put(s, "p1", HYDRA, 1)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((i) => i.instanceId !== hydra.instanceId)
    s.players.p1.hand = [DRAW_SPIRIT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ハイドラが離れた後に召喚する")
    assert(s.players.p1.hand.length === 1, "抑制が無ければドローする")
}

console.log("=== 065-1 動く：スピリット状態のアンタレスは両陣営のスピリット召喚時を止める ===")
{
    const s = game("u08-065-own")
    put(s, "p1", ANTARES, 1)
    s.players.p1.hand = [DRAW_SPIRIT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "自分のドロー持ちスピリットを召喚する")
    assert(s.players.p1.hand.length === 0, "自分の『このスピリットの召喚時』が発揮されない")
}
{
    const s = game("u08-065-opp")
    put(s, "p1", ANTARES, 1)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [DRAW_SPIRIT]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手がドロー持ちスピリットを召喚する")
    assert(s.players.p2.hand.length === 0, "相手の『このスピリットの召喚時』も発揮されない")
}

console.log("=== 065-1 ゲート：合体中は効かない（entryActive の既存ゲート） ===")
{
    const s = game("u08-065-combined")
    const host = put(s, "p1", HOST, 1)
    const antares = createInstance(ANTARES, s.turn, 0)
    attachBrave(s, "p1", host, antares)
    s.players.p1.hand = [DRAW_SPIRIT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "合体中にドロー持ちスピリットを召喚する")
    assert(s.players.p1.hand.length === 1, "合体中のアンタレスは抑制せずドローする")
}

console.log("=== 070-1 動く：両陣営のブレイヴ召喚時とネクサス配置時が発揮されない ===")
{
    const s = game("u08-070-brave-own")
    put(s, "p1", DETECTOR, 0)
    s.players.p1.hand = [DRAW_BRAVE]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "自分のドロー持ちブレイヴを召喚する")
    assert(s.players.p1.hand.length === 0, "自分の『このブレイヴの召喚時』が発揮されない")
}
{
    const s = game("u08-070-brave-opp")
    put(s, "p1", DETECTOR, 0)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [DRAW_BRAVE]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手がドロー持ちブレイヴを召喚する")
    assert(s.players.p2.hand.length === 0, "相手の『このブレイヴの召喚時』も発揮されない")
}
{
    const s = game("u08-070-nexus-own")
    put(s, "p1", DETECTOR, 0)
    s.players.p1.hand = [DRAW_NEXUS]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "自分のドロー持ちネクサスを配置する")
    assert(s.players.p1.hand.length === 0, "自分の『このネクサスの配置時』が発揮されない")
}
{
    const s = game("u08-070-nexus-opp")
    put(s, "p1", DETECTOR, 0)
    s.turnPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [DRAW_NEXUS]
    assert(act(s, "p2", { type: "setNexus", handIndex: 0 }) === null, "相手がドロー持ちネクサスを配置する")
    assert(s.players.p2.hand.length === 0, "相手の『このネクサスの配置時』も発揮されない")
}

console.log("=== 070-1 効きすぎない：アルティメットの召喚時は発揮する ===")
{
    const s = game("u08-070-ult")
    put(s, "p1", DETECTOR, 0)
    s.players.p1.hand = [DRAW_ULT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "ドロー持ちアルティメットを召喚する")
    assert(s.players.p1.hand.length === 1, "アルティメットの召喚時は発揮してドローする")
}

// 035-2：相手の効果で破壊されたとき、相手の手札1枚を内容を見ないで破棄することで疲労状態で残る
function destroyByOpponentEffect(s: GameState, inst: { instanceId: string }): void {
    s.interactiveTargets = true
    destroySpirit(s, "p1", inst.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
}

console.log("=== 035-2 動く：ハイドラ自身が相手手札1枚の破棄で疲労状態で残る ===")
{
    const s = game("u08-035-2-self")
    const hydra = put(s, "p1", HYDRA, 1)
    s.players.p2.hand = [BASE, BASE]
    destroyByOpponentEffect(s, hydra)
    assert(s.pendingChoice?.reviveConfirm?.instanceId === hydra.instanceId, "残すかの確認が出る")
    act(s, "p1", { type: "resolveChoice", option: "復活させる" })
    assert(onField(s, "p1", hydra) && hydra.isRested, "ハイドラは疲労状態でフィールドに残る")
    assert(s.players.p2.hand.length === 1 && s.players.p2.trashCards.length === 1, "相手の手札1枚が破棄されてトラッシュへ行く")
}

console.log("=== 035-2 動く：他の異合スピリットも残る／断れば破壊される ===")
{
    const s = game("u08-035-2-other")
    put(s, "p1", HYDRA, 1)
    const igou = put(s, "p1", IGOU, 1)
    s.players.p2.hand = [BASE]
    destroyByOpponentEffect(s, igou)
    assert(s.pendingChoice?.reviveConfirm?.instanceId === igou.instanceId, "ビヤーキーを残すかの確認が出る")
    act(s, "p1", { type: "resolveChoice", option: "復活させる" })
    assert(onField(s, "p1", igou) && igou.isRested, "ビヤーキーは疲労状態で残る")
    assert(s.players.p2.hand.length === 0, "相手の手札が1枚破棄される")
}
{
    const s = game("u08-035-2-decline")
    const hydra = put(s, "p1", HYDRA, 1)
    s.players.p2.hand = [BASE]
    destroyByOpponentEffect(s, hydra)
    act(s, "p1", { type: "resolveChoice" })
    assert(!onField(s, "p1", hydra), "断ればハイドラは破壊される")
    assert(s.players.p2.hand.length === 1, "断れば相手の手札は破棄されない")
}

console.log("=== 035-2 効きすぎない：相手手札0枚では残れない／系統外は対象外／バトル破壊では出ない ===")
{
    const s = game("u08-035-2-nohand")
    const hydra = put(s, "p1", HYDRA, 1)
    s.players.p2.hand = []
    destroyByOpponentEffect(s, hydra)
    assert(s.pendingChoice === null && !onField(s, "p1", hydra), "相手の手札が無ければ確認も出ず破壊される")
}
{
    const s = game("u08-035-2-plain")
    put(s, "p1", HYDRA, 1)
    const plain = put(s, "p1", PLAIN, 1)
    s.players.p2.hand = [BASE]
    destroyByOpponentEffect(s, plain)
    assert(s.pendingChoice === null && !onField(s, "p1", plain), "異合/殻人でないスピリットは残れない")
    assert(s.players.p2.hand.length === 1, "相手の手札は破棄されない")
}
{
    const s = game("u08-035-2-battle")
    const hydra = put(s, "p1", HYDRA, 1)
    s.players.p2.hand = [BASE]
    s.interactiveTargets = true
    destroySpirit(s, "p1", hydra.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", battle: { attackerColors: ["red"] } })
    assert(s.pendingChoice === null && !onField(s, "p1", hydra), "バトルによる破壊では確認が出ず破壊される")
}

console.log("=== 039-1：【強襲】で自分のネクサスが疲労したとき2枚ドローして1枚破棄する ===")
{
    const s = game("u08-039")
    const bison = put(s, "p1", "BS30-039", 2) // Lv2（【強襲：1】）
    const nexus = put(s, "p1", DETECTOR, 0)
    s.players.p1.hand = [BASE]
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: bison.instanceId }) === null, "バルカンバイソンでアタックする")
    assert(nexus.isRested && !bison.isRested, "【強襲】でネクサスを疲労させて自身は回復する")
    assert(s.players.p1.hand.length === 2, "2枚ドローして1枚破棄する（手札1→2枚）")
}

console.log("=== 038-1：【招雷】で召喚されたとき、最もコストの高い相手のアルティメット1体を破壊する ===")
{
    const ult = (id: string, cost: number): string =>
        vanilla(id, cost, { type: "ultimate", levels: [{ level: 3, cores: 1, bp: 6000 }], symbol: ["ultimate"], reduction: [] })
    const s = game("u08-038")
    const ult5 = put(s, "p2", ult("TEST-U08-ULT5", 5), 1)
    const ult8 = put(s, "p2", ult("TEST-U08-ULT8", 8), 1)
    s.players.p1.hand = ["BS30-038"]
    // 【招雷】での召喚（summonedBy:"shorai"）を再現する
    resolveAction(s, "p1", null, {
        type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", summonedBy: "shorai",
        pick: { name: "雷鳴の海賊キッド" },
    })
    assert(!onField(s, "p2", ult8) && onField(s, "p2", ult5), "最もコストの高いアルティメットだけが破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part1315）")
