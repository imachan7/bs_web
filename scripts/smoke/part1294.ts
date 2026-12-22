// smoke パート1294（BS29 u04：N4 068-1/071-1・F6 handAsSpiritCard/nameAsGrant・F7 levelAs combinedOnly / timedEffect level min。issue #877）
// 新しく足した部品だけを、動く場面と動かない場面で確認する
import {
    act,
    assert,
    createGame,
    createInstance,
    currentLevel,
    destroySpirit,
    fireBurstOnEvent,
    getCard,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId} from "./helpers"
import { cardNameContains} from "../../shared/rules"

const N068 = "BS29-068" // 翡翠の老木（緑ネクサス。Lv1･Lv2：相手の効果の1回の発揮で引けるのは1枚まで。Lv2：殻人を「四甲天」として扱う）
const N071 = "BS29-071" // 剣帝眠る霊廟（青ネクサス。Lv1･Lv2：青以外のバースト効果ではドローできない）
const BEH = "BS29-051" // アルティメット・ベヒモス（黄アルティメット・コスト8。手札ではスピリットカードとして扱う）
const BRA = "BS29-054" // 次代巨神ブライバー（青アルティメット・コスト8。【招雷】のときだけ手札ではスピリットカードとして扱う）
const GAGA = "BS29-036" // 竜人職人ガガ（青スピリット・コスト3。合体している剣使を最高Lvとして扱う）
const SEIMEI = "BS14-X02" // 呪の覇王カオティック・セイメイ（紫スピリット。バースト：コア除去＋紫が破壊されたらさらに1枚ドロー）
const SDBL = "SD06-013" // 双翼乱舞（赤マジック・コスト4。バースト：2枚ドロー。その後コストを支払うことでメイン：2枚ドロー）
const BURST_DRAW2 = "BS15-074" // 三札之術（赤マジック・コスト5。バースト：BP4000以下の相手のスピリット1体を破壊。その後コストを支払うことでメイン：2枚ドロー＋1枚めくって赤のスピリットを手札へ）
const CASTLE = "BS14-075" // 焔竜の城塞都市（赤ネクサス。Lv1：相手のスピリットが破壊されたとき、1枚ドロー）
const KCMD = "SD24-013" // キングスコマンド（青マジック・コスト4。バースト：3枚ドローして1枚破棄）
const LIB = "BS24-094" // 封印されし魔導書図書館（黄ネクサス。Lv2：自分のマジックの効果のドローを疲労で倍にする）
const WIL = "BS01-027" // ウィル・オーブ（紫スピリット・コスト1）
const EME = "BS08-019" // エメアントマン（緑スピリット・コスト1。系統：怪虫/殻人。名前は「四甲天」を含まない）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const YELLOW1 = "BS02-053" // 黄スピリット・コスト1（ベヒモスの召喚条件「自分の黄のスピリット1体以上」を満たす）
const CLIFF = "BS25-049" // 巨人銃士クリフォード（青スピリット・コスト5。闘神・【招雷：7/8】）
const DAMAS = "BS19-009" // 流星の剣使いダマスクス（赤スピリット・コスト5。系統：剣使。Lv1:1コア/Lv2:3コア/Lv3:5コア）
const ALT = "SD26-009" // 火槍アルタイル（赤ブレイヴ・コスト2）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "white", p2: "red"})
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putCombined(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs?? []), { slot: "single", instanceId: brave.instanceId}]
    refreshLevelAsOverrides(s)
    return brave
}
function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    assert(act(s, pid, { type: "attack", instanceId: inst.instanceId}) === null, "アタック宣言が通る")
}

console.log("=== N4 068-1：1回の発揮で引けるのは1枚まで（同じ発揮の2回目のドローは0枚） ===")
{
    const s = game("part1294-068a")
    put(s, "p2", N068, 2) // Lv2
    resolveAction(s, "p1", null, { type: "sequence", actions: [{ type: "draw", count: 3}, { type: "draw", count: 2}]})
    assert(s.players.p1.hand.length === 1, "同じ発揮のドロー3＋ドロー2は合計1枚まで")
    assert(s.players.p1.deck.length === 39, "デッキは1枚だけ減る")
    resolveAction(s, "p1", null, { type: "draw", count: 1})
    assert(s.players.p1.hand.length === 2, "別の発揮ならまた1枚引ける")
    resolveAction(s, "p2", null, { type: "draw", count: 3})
    assert(s.players.p2.hand.length === 3, "老木の持ち主自身のドローは制限されない")
}
{
    const s = game("part1294-068a-ctrl")
    resolveAction(s, "p1", null, { type: "sequence", actions: [{ type: "draw", count: 3}, { type: "draw", count: 2}]})
    assert(s.players.p1.hand.length === 5, "老木が無ければ5枚引ける（対照）")
}

console.log("=== N4 068-1 #877 の回答①：ドロー2倍は2倍後の実際に引いた枚数で切る ===")
{
    const s = game("part1294-068b")
    put(s, "p2", N068, 2)
    const lib = put(s, "p1", LIB, 1) // Lv2
    resolveAction(s, "p1", null, { type: "draw", count: 1}, undefined, undefined, "magic")
    assert(s.players.p1.hand.length === 1, "1枚ドローが倍で2枚になっても上限1枚で切れる")
    assert(s.players.p1.deck.length === 39, "デッキは1枚だけ減る")
    assert(lib.isRested === true, "倍にするため図書館は疲労した")
}
{
    const s = game("part1294-068b-ctrl")
    put(s, "p1", LIB, 1)
    resolveAction(s, "p1", null, { type: "draw", count: 1}, undefined, undefined, "magic")
    assert(s.players.p1.hand.length === 2, "老木が無ければ倍の2枚引ける（対照）")
}

console.log("=== N4 071-1＋#877 の回答②：バーストの alsoDraw は同じ1回の発揮で、青以外なら止まる ===")
{
    const s = game("part1294-071a")
    put(s, "p2", N071, 2) // Lv2
    placeBurst(s, "p1", SEIMEI)
    const wil = put(s, "p1", WIL, 1)
    const opp = put(s, "p2", VANILLA, 2)
    destroySpirit(s, "p1", wil.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit"})
    assert(s.players.p1.trashCards.includes(WIL), "紫のスピリットが相手の効果で破壊された")
    assert(opp.cores === 1, "バーストのコア除去は発揮された")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === SEIMEI, "alsoDraw は止まる（手札は戻ってきたセイメイだけ）")
    assert(s.players.p1.deck.length === 40, "デッキは減らない")
}
{
    const s = game("part1294-071a-ctrl")
    placeBurst(s, "p1", SEIMEI)
    const wil = put(s, "p1", WIL, 1)
    put(s, "p2", VANILLA, 2)
    destroySpirit(s, "p1", wil.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit"})
    assert(s.players.p1.hand.length === 2 && s.players.p1.hand.includes(SEIMEI), "霊廟が無ければ alsoDraw で1枚引ける（対照）")
}

console.log("=== N4 068-1＋#877 の回答②：alsoDraw はその発揮のドローとして数える ===")
{
    const s = game("part1294-068c")
    put(s, "p2", N068, 2)
    placeBurst(s, "p1", SEIMEI)
    const wil = put(s, "p1", WIL, 1)
    const opp = put(s, "p2", VANILLA, 2)
    destroySpirit(s, "p1", wil.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit"})
    assert(opp.cores === 1, "バーストのコア除去は発揮された")
    assert(s.players.p1.hand.length === 2 && s.players.p1.hand.includes(SEIMEI), "alsoDraw はその発揮の1枚として引ける（上限ちょうど1枚）")
    assert(s.players.p1.deck.length === 39, "デッキは1枚だけ減る")
}

console.log("=== N4 バースト→その後コスト支払い（Q22650）：バーストのドローとその後のドローを合算して1枚まで ===")
{
    const s = game("part1294-thenpay")
    put(s, "p2", N068, 2)
    placeBurst(s, "p1", SDBL)
    fireBurstOnEvent(s, "p1", "opponentSummonEffectResolved", undefined, undefined, undefined)
    assert(s.players.p1.hand.length === 1, "バーストの2枚ドロー＋その後の2枚ドローは合算で1枚まで")
    assert(s.players.p1.deck.length === 39, "デッキは1枚だけ減る")
    assert(s.players.p1.reserve === 6, "その後のコスト4は支払われた（その後の効果は解決された）")
}
{
    const s = game("part1294-thenpay-ctrl")
    placeBurst(s, "p1", SDBL)
    fireBurstOnEvent(s, "p1", "opponentSummonEffectResolved", undefined, undefined, undefined)
    assert(s.players.p1.hand.length === 4, "老木が無ければ2＋2の4枚引ける（対照）")
    assert(s.players.p1.reserve === 6, "その後のコスト4は支払われた")
}

console.log("=== N4 068-1＋#877 の回答③：派生効果のドローは別枠で、thenPay の上限を減らさない ===")
{
    const s = game("part1294-thenpay-derived")
    put(s, "p2", N068, 2)
    put(s, "p2", VANILLA, 1)
    put(s, "p1", CASTLE, 1)
    placeBurst(s, "p1", BURST_DRAW2)
    fireBurstOnEvent(s, "p1", "ownLifeDamaged", undefined, undefined, undefined)
    // バースト：p2 の VANILLA を破壊（0ドロー）。その破壊で城塞都市が1枚引く（派生・別枠）。
    // thenPay：コスト5−赤2＝3、ドロー2を上限1で1枚引き、めくった VANILLA を手札へ。
    // 手札：派生1＋thenPay のドロー1＋めくった1＝3枚。デッキ：40−派生1−thenPay1−めくった1＝37枚
    assert(s.players.p1.hand.length === 3, "派生のドローは thenPay の上限を減らさない（手札3枚）")
    assert(s.players.p1.deck.length === 37, "派生のドローは thenPay の上限を減らさない（デッキ37枚）")
    assert(s.players.p1.reserve === 7, "thenPay のコストは 5−赤シンボル2＝3（リザーブ7）")
}
{
    const s = game("part1294-thenpay-derived-ctrl")
    put(s, "p2", N068, 2)
    put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", BURST_DRAW2)
    fireBurstOnEvent(s, "p1", "ownLifeDamaged", undefined, undefined, undefined)
    // 派生なし：バーストは0ドロー。thenPay：コスト5（赤シンボルなし）、ドロー2を上限1で1枚引き、めくった VANILLA を手札へ。
    // 手札：thenPay のドロー1＋めくった1＝2枚。デッキ：40−thenPay1−めくった1＝38枚
    assert(s.players.p1.hand.length === 2, "派生なし：thenPay は1枚引く（手札2枚）")
    assert(s.players.p1.deck.length === 38, "派生なし：デッキ38枚")
    assert(s.players.p1.reserve === 5, "thenPay のコストは赤シンボルなしで5（リザーブ5）")
}

console.log("=== N4 071-1：青のバースト効果のドローは止まらない ===")
{
    const s = game("part1294-071b")
    put(s, "p2", N071, 2)
    placeBurst(s, "p1", KCMD)
    fireBurstOnEvent(s, "p1", "opponentSummonEffectResolved", undefined, undefined, undefined)
    assert(s.players.p1.hand.length === 2, "青のバーストは3枚引いて1枚破棄する（手札＋2）")
    assert(s.players.p1.reserve === 6, "その後のコスト4は支払われた")
}

console.log("=== F6① 068-2：殻人のスピリットはフィールド・公開・トラッシュで「四甲天」として扱う ===")
{
    const s = game("part1294-f6a-field")
    put(s, "p1", N068, 2) // Lv2
    const eme = put(s, "p1", EME, 1)
    const vanilla = put(s, "p1", VANILLA, 1)
    assert(cardNameContains(eme, "四甲天"), "殻人のエメアントマンは場で「四甲天」として扱う")
    assert(!cardNameContains(vanilla, "四甲天"), "殻人でないロクケラトプスは「四甲天」にならない")
}
{
    const s = game("part1294-f6a-revealed")
    put(s, "p1", N068, 2)
    s.revealedCards = { pid: "p1", cardIds: [EME, VANILLA]}
    resolveAction(s, "p1", null, { type: "moveCards", from: "revealed", count: 1, dest: "hand", pick: { cardType: "spirit", nameIncludes: "四甲天"}})
    assert(s.players.p1.hand.includes(EME), "公開中の殻人スピリットを「四甲天」として手札に加えられる")
    assert(!s.players.p1.hand.includes(VANILLA), "殻人でないカードは選ばれない")
    assert(s.revealedCards?.cardIds.includes(VANILLA) === true, "選ばれなかったカードは公開ゾーンに残る")
}
{
    const s = game("part1294-f6a-trash")
    put(s, "p1", N068, 2)
    s.players.p1.trashCards = [EME, VANILLA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", count: 1, dest: "hand", pick: { cardType: "spirit", nameIncludes: "四甲天"}})
    assert(s.players.p1.hand.includes(EME), "トラッシュの殻人スピリットを「四甲天」として手札に加えられる")
    assert(s.players.p1.trashCards.includes(VANILLA), "殻人でないカードはトラッシュに残る")
    assert(!s.players.p1.trashCards.includes(EME), "選んだカードはトラッシュから減る")
}

console.log("=== F6② 051-2：ベヒモスは手札ではスピリットカードとして扱う（moveCards／召喚アクション） ===")
{
    const s = game("part1294-f6b-move")
    put(s, "p1", YELLOW1, 1) // 召喚条件：自分の黄のスピリット1体以上
    s.players.p1.hand = [BEH]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { cardType: "spirit"}})
    assert(s.players.p1.field.ultimates.some((i) => i.cardId === BEH), "手札のベヒモスをスピリットとして召喚できる")
    assert(!s.players.p1.hand.includes(BEH), "手札から減る")
}
{
    const s = game("part1294-f6b-summon")
    put(s, "p1", YELLOW1, 1)
    s.players.p1.hand = [BEH]
    resolveAction(s, "p1", null, { type: "summon", from: "hand"})
    assert(s.players.p1.field.ultimates.some((i) => i.cardId === BEH), "召喚アクションでも手札のベヒモスをスピリットとして召喚できる")
    assert(!s.players.p1.hand.includes(BEH), "手札から減る")
}
{
    const s = game("part1294-f6b-braiver")
    put(s, "p1", YELLOW1, 1)
    s.players.p1.hand = [BRA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { cardType: "spirit"}})
    assert(s.players.p1.hand.includes(BRA), "ブライバーは【招雷】のときだけなので通常の手札 pick では選ばれない")
    assert(s.players.p1.field.ultimates.length === 0, "召喚されない")
}

console.log("=== F6② 054-2：ブライバーは【招雷】のとき手札ではスピリットカードとして扱う ===")
{
    const s = game("part1294-f6b-shorai")
    const cliff = put(s, "p1", CLIFF, 1)
    s.players.p1.hand = [BRA]
    attack(s, "p1", cliff)
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    const bra = s.players.p1.field.ultimates.find((i) => i.cardId === BRA)
    assert(bra!== undefined && bra.summonedBy === "shorai", "手札のブライバーが【招雷】で無償召喚される")
    assert(!s.players.p1.hand.includes(BRA), "手札のブライバーは消えている")
    assert(s.players.p1.trashCards.includes(CLIFF), "クリフォードは【招雷】の自己破壊でトラッシュへ")
}

console.log("=== F7 036-1：ガガは合体している剣使だけを最高Lvとして扱う ===")
{
    const s = game("part1294-f7a")
    put(s, "p1", GAGA, 1)
    const combined = put(s, "p1", DAMAS, 1)
    putCombined(s, "p1", combined, ALT)
    const single = put(s, "p1", DAMAS, 1)
    assert(currentLevel(combined).level === 3, "合体している剣使は最高Lv3として扱う")
    assert(currentLevel(single).level === 1, "合体していない剣使はLv1のまま")
}

console.log("=== F7 051-3：Uトリガーヒットで相手のスピリット／アルティメットを最低Lvとして扱う（051-4：ヒット札コスト3以下でブロックされない） ===")
{
    const s = game("part1294-f7b-hit")
    const beh = put(s, "p1", BEH, 4) // Lv5
    const oppUlt = put(s, "p2", BRA, 6) // Lv5
    const oppSpi = put(s, "p2", VANILLA, 2) // Lv2
    s.players.p2.deck = [VANILLA,...Array.from({ length: 39}, () => VANILLA)] // ヒット札コスト1（8未満でヒット、3以下で051-4）
    attack(s, "p1", beh)
    assert(currentLevel(oppUlt).level === 3, "相手のアルティメットは最低Lv3として扱う")
    assert(currentLevel(oppSpi).level === 1, "相手のスピリットは最低Lv1として扱う")
    assert(timedHas(s, beh, "unblockable"), "ヒット札コスト3以下なのでベヒモスはこのターンブロックされない")
}
{
    const s = game("part1294-f7b-miss")
    const beh = put(s, "p1", BEH, 4) // Lv5
    const oppUlt = put(s, "p2", BRA, 6) // Lv5
    const oppSpi = put(s, "p2", VANILLA, 2) // Lv2
    s.players.p2.deck = [SEIMEI,...Array.from({ length: 39}, () => VANILLA)] // ヒット札コスト8（8未満でないのでミス）
    attack(s, "p1", beh)
    assert(currentLevel(oppUlt).level === 5, "ミスなら相手のアルティメットはLv5のまま")
    assert(currentLevel(oppSpi).level === 2, "ミスなら相手のスピリットはLv2のまま")
    assert(!timedHas(s, beh, "unblockable"), "ミスならブロックされない印は付かない")
}

console.log("すべてのチェックに合格しました 🎉（part1294）")
