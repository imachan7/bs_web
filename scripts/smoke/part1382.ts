// smoke パート1382（BS31 u20：F22 milledPick／070-2 asMany／095-2 手札のコスト置換。issue #1170）
// 新しい部品と処理順を変えた所だけを入れる（既存の部品だけの節は書かない）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { millDeck } from "../../server/src/logic/zones/mill"
import { effectiveCost, zoneCardCostAs } from "../../shared/cost"

const MYO = "BS31-070" // 蒼海明王（青スピリット・コスト6）
const SAVIOR = "BS31-072" // 救世明王（青スピリット・コスト10）
const ISLAND = "BS31-095" // No.34 ラージアイランド（青ネクサス・コスト3）
const NAUTILUS = "BS31-069" // ノーチラス・ゴレム（青スピリット・コスト5・明王を含まない）
const STEGO = "PB15-03" // ステゴレムサウルス（マジック破棄で手札から無償召喚）
const FALCHION = "BS30-005" // 神剣龍ファルシオン（手札/デッキのイーグレンをコスト4にする）
const IGREN = "BS29-X02" // 大剣聖イーグレン（スピリット・コスト9）
const BURST_SPIRIT = "BS14-010" // 皇牙獣キンタローグ・ベアー（バースト効果を持つスピリット）
const MAGIC = "BS01-123" // リターンドロー（マジック・バースト効果なし）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MYO).name === "蒼海明王" && getCard(MYO).type === "spirit", "070は蒼海明王")
    assert(getCard(SAVIOR).name === "救世明王" && getCard(SAVIOR).cost === 10, "072は救世明王・コスト10")
    assert(getCard(ISLAND).name === "No.34 ラージアイランド" && getCard(ISLAND).type === "nexus", "095はラージアイランド")
    assert(getCard(NAUTILUS).name === "ノーチラス・ゴレム" && !getCard(NAUTILUS).name.includes("明王"), "069は明王を含まない")
    assert(getCard(STEGO).name === "ステゴレムサウルス", "PB15-03はステゴレムサウルス")
    assert(getCard(FALCHION).name === "神剣龍ファルシオン", "BS30-005は神剣龍ファルシオン")
    assert(getCard(IGREN).name === "大剣聖イーグレン" && getCard(IGREN).cost === 9, "イーグレンはコスト9")
    assert(getCard(BURST_SPIRIT).type === "spirit" && getCard(BURST_SPIRIT).effects.some((e) => e.kind === "burst"), "BURST_SPIRITはバースト効果を持つスピリット")
    assert(getCard(MAGIC).type === "magic" && !getCard(MAGIC).effects.some((e) => e.kind === "burst"), "MAGICはバースト効果を持たないマジック")
    const e072 = getCard(SAVIOR).effects.find((e) => e.id === "BS31-072-e1")
    assert(e072 !== undefined && JSON.stringify(e072).includes("\"milledPick\":{\"hasBurst\":true}"), "072-1は milledPick hasBurst")
    const ePb = getCard(STEGO).effects.find((e) => e.id === "PB15-03-e1")
    assert(ePb !== undefined && JSON.stringify(ePb).includes("\"milledPick\":{\"cardType\":\"magic\"}"), "PB15-03は milledPick cardType magic へ移行")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    enableSoulCore(s, { zone: "reserve" })
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== F22-1. 動く場面（バースト効果を持つカードが破棄されたら072を無償召喚） ===")
{
    const s = game("f22-1")
    s.phase = "attack"
    s.players.p1.hand = [SAVIOR]
    s.players.p2.deck = [BURST_SPIRIT, VANILLA, VANILLA]
    millDeck(s, "p2", 2, "p1", { sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SAVIOR) && s.players.p1.hand.length === 0, "手札の救世明王がコスト不払いで召喚される")
}

console.log("=== F22-2. 動かない場面（マジックだけでは072は出ない） ===")
{
    const s = game("f22-2")
    s.phase = "attack"
    s.players.p1.hand = [SAVIOR]
    s.players.p2.deck = [MAGIC, VANILLA, VANILLA]
    millDeck(s, "p2", 2, "p1", { sourceType: "spirit" })
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.hand.length === 1, "バースト効果を持つカードが無ければ召喚されない")
}

console.log("=== F22-3. PB15-03移行確認（マジックで出て、バースト持ちスピリットだけでは出ない） ===")
{
    const s = game("f22-3a")
    s.phase = "attack"
    s.players.p1.hand = [STEGO]
    s.players.p2.deck = [MAGIC, VANILLA, VANILLA]
    millDeck(s, "p2", 2, "p1", { sourceType: "spirit" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === STEGO), "マジックが破棄されたら無償召喚（移行前と同じ）")
}
{
    const s = game("f22-3b")
    s.phase = "attack"
    s.players.p1.hand = [STEGO]
    s.players.p2.deck = [BURST_SPIRIT, VANILLA, VANILLA]
    millDeck(s, "p2", 2, "p1", { sourceType: "spirit" })
    assert(s.players.p1.field.spirits.length === 0 && s.players.p1.hand.length === 1, "マジックが無ければ召喚されない（移行前と同じ）")
}

console.log("=== asMany-1. 動く場面（070 Lv2、残り3枚でもソウルコアを払って可能な限り破棄） ===")
{
    const s = game("asmany-1")
    s.phase = "attack"
    const me = put(s, "p1", MYO, 4) // Lv2
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    s.players.p2.deck = Array.from({ length: 10 }, () => VANILLA)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(s.players.p2.deck.length === 0, `070-1の7枚＋070-2の残り3枚を破棄（実際: 残り${s.players.p2.deck.length}枚）`)
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュへ置かれた")
}

console.log("=== asMany-2. 動かない場面（070-1でデッキが0枚になったら払えない） ===")
{
    const s = game("asmany-2")
    s.phase = "attack"
    const me = put(s, "p1", MYO, 4) // Lv2
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: me.instanceId })
    s.players.p2.deck = Array.from({ length: 7 }, () => VANILLA)
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(s.players.p2.deck.length === 0, "070-1の7枚だけ破棄")
    assert(s.players.p1.soulCore?.zone === "instance", "1枚も破棄できないのでソウルコアは払われない（Q5327）")
}

console.log("=== 095-2-1. 動く場面（自分のメイン、095 Lv2、手札の明王スピリットがコスト6） ===")
{
    const s = game("hand-cost-1")
    s.phase = "main"
    put(s, "p1", ISLAND, 1) // Lv2
    s.players.p1.hand = [SAVIOR]
    assert(zoneCardCostAs(s, "p1", getCard(SAVIOR), "hand") === 6, "手札の救世明王はコスト6として扱われる")
    // 召喚コスト：総コスト6から、095の青シンボル1つでさらに軽減できる
    assert(effectiveCost(s, "p1", getCard(SAVIOR)) === 5, `召喚コストは6から軽減して5（実際: ${effectiveCost(s, "p1", getCard(SAVIOR))}）`)
    // 候補判定：コスト6以下を選ぶ効果の候補に入る
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "trash", count: 1, pick: { cost: { max: 6 } } })
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(SAVIOR), "コスト6以下を選ぶ効果の候補に入る")
}

console.log("=== 095-2-2. 動かない場面（相手の手札／アタックステップ／明王でない名前／095 Lv1） ===")
{
    const s = game("hand-cost-2a")
    s.phase = "main"
    put(s, "p1", ISLAND, 1) // Lv2
    assert(zoneCardCostAs(s, "p2", getCard(SAVIOR), "hand") === undefined, "相手の手札の明王カードは扱わない")
    assert(zoneCardCostAs(s, "p1", getCard(NAUTILUS), "hand") === undefined, "名前に明王が入っていないカードは扱わない")
    s.phase = "attack"
    assert(zoneCardCostAs(s, "p1", getCard(SAVIOR), "hand") === undefined, "自分のアタックステップでは扱わない")
}
{
    const s = game("hand-cost-2b")
    s.phase = "main"
    put(s, "p1", ISLAND, 0) // Lv1
    assert(zoneCardCostAs(s, "p1", getCard(SAVIOR), "hand") === undefined, "095 Lv1では扱わない")
}

console.log("=== 波及. BS30-005の手札のイーグレンがコスト4以下を選ぶ効果の候補に入る ===")
{
    const s = game("hand-cost-3")
    s.phase = "main"
    put(s, "p1", FALCHION, 1) // Lv1
    s.players.p1.hand = [IGREN]
    assert(zoneCardCostAs(s, "p1", getCard(IGREN), "hand") === 4, "手札の大剣聖イーグレンはコスト4として扱われる")
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "trash", count: 1, pick: { cost: { max: 4 } } })
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(IGREN), "コスト4以下を選ぶ効果の候補に入る")
}

summary()
console.log("すべてのチェックに合格しました 🎉（part1382）")
