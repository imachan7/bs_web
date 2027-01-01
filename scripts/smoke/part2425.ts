// smoke パート2425（転醒編 u10：手札から誘発して召喚するカード7枚。issue #2633）
// BS52-058・BS52-X05・BS52-XX01/02/03・BS53-X01・BS53-XX01
import {
    act,
    assert,
    createGame,
    effectiveBp,
    enableSoulCore,
    fireFieldEventTriggers,
    fireTrigger,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { addCount } from "../../server/src/logic/count"
import { flipCard } from "../../server/src/logic/flip"
import { effectiveCost } from "../../shared/cost"
import type { CardData, Color } from "../../server/src/type"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GRANATO = "BS52-058"
const TESMO = "BS52-X05"
const HORMIS = "BS52-XX01"
const LARVA = "BS52-XX02"
const GUSHU = "BS52-XX03"
const TIZA = "BS53-X01"
const BEHI = "BS53-XX01"

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [GRANATO, "グラナート・ゴレム"], [TESMO, "豊穣の女王神テスモポロス"],
        [HORMIS, "三賢神ホルミス"], [LARVA, "三賢神ラルヴァンダード"], [GUSHU, "三賢神グシュナサフ"],
        [TIZA, "天醒駆龍ティザーロア"], [BEHI, "三災獣・地災ビヒモドス"], [VANILLA, "ロクケラトプス"],
        ["BS52-064", "デメテールの魔導神殿"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は ${name}`)
}

// テスト用カード登録（転醒する導魔スピリット／起幻・赤1色／多色／煌臨）
function regCard(card: Partial<CardData> & { cardId: string; name: string; type: CardData["type"]; colors: Color[] }): string {
    const base = {
        cardId: card.cardId, name: card.name, type: card.type, colors: card.colors,
        cost: card.cost ?? 3, reduction: card.reduction ?? [], family: card.family ?? [],
        levels: card.levels ?? (card.type === "spirit" ? [{ level: 1, cores: 1, bp: 4000 }, { level: 2, cores: 3, bp: 8000 }] : [{ level: 1, cores: 0, bp: 0 }]),
        symbol: card.symbol ?? [card.colors[0]], flash: false, rarity: "C", limited: false,
        effect: "", effects: card.effects ?? [],
        ...(card.face ? { face: card.face } : {}),
        ...(card.backFace ? { backFace: card.backFace } : {}),
        ...(card.frontFace ? { frontFace: card.frontFace } : {}),
        ...(card.countOnFlip ? { countOnFlip: card.countOnFlip } : {}),
    } as CardData
    CARD_DB.set(card.cardId, base)
    return card.cardId
}
function regDouble(id: string, colors: Color[], family: string[], type: "spirit" | "nexus" = "spirit", backColors?: Color[]): string {
    regCard({
        cardId: `TEST-P2425-${id}_B`, name: `テスト転醒裏${id}`, type: "spirit", colors: backColors ?? colors, family,
        face: "back", frontFace: `TEST-P2425-${id}_A`, countOnFlip: 1,
        effects: [{ id: `TEST-P2425-${id}-flip`, kind: "triggered", trigger: "onFlip", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } }] as CardData["effects"],
    })
    return regCard({
        cardId: `TEST-P2425-${id}_A`, name: `テスト転醒${id}`, type, colors, family,
        face: "front", backFace: `TEST-P2425-${id}_B`,
    })
}
const DOUMA_FLIP = regDouble("DOUMA", ["yellow"], ["導魔"])
const KIGEN_RED = regDouble("KRED", ["red"], ["起幻"])
const KIGEN_RED_NEXUS = regDouble("KREDN", ["red"], ["起幻"], "nexus")
const KIGEN_MULTI = regDouble("KMULTI", ["red", "blue"], ["起幻"], "spirit", ["red"])
const KOURIN_CARD = regCard({
    cardId: "TEST-P2425-KOURIN", name: "テスト煌臨", type: "spirit", colors: ["blue"], cost: 4,
    effects: [
        { id: "TEST-P2425-KOURIN-e1", kind: "kourin", from: ["hand"], kourinKind: "normal", levels: null, soul: "trash", onto: "spirit", filter: { cost: { min: 1 } }, window: { phase: "main", turn: "both", timing: "main" } },
        { id: "TEST-P2425-KOURIN-e2", kind: "triggered", trigger: "onKourin", levels: [1, 2], optional: false, action: { type: "draw", count: 1 } },
    ] as CardData["effects"],
})
const KOURIN_VANISH = regCard({
    cardId: "TEST-P2425-KOURINV", name: "テスト煌臨消滅", type: "spirit", colors: ["blue"], cost: 4,
    effects: [
        { id: "TEST-P2425-KOURINV-e1", kind: "kourin", from: ["hand"], kourinKind: "normal", levels: null, soul: "trash", onto: "spirit", filter: { cost: { min: 1 } }, window: { phase: "main", turn: "both", timing: "main" } },
        { id: "TEST-P2425-KOURINV-e2", kind: "triggered", trigger: "onKourin", levels: [1, 2], optional: false, action: { type: "removeCores", from: ["spirit"], to: "void", target: "self", count: 99 } },
    ] as CardData["effects"],
})
const ARMOR_YELLOW = regCard({
    cardId: "TEST-P2425-ARMOR", name: "テスト黄装甲", type: "spirit", colors: ["yellow"], cost: 9,
    effects: [{ id: "TEST-P2425-ARMOR-e1", kind: "keyword", keyword: "armor", levels: [1, 2], colors: ["yellow"] }] as CardData["effects"],
})
const ULT_BLOCKER = regCard({ cardId: "TEST-P2425-ULT", name: "テストアルティメット", type: "ultimate", colors: ["blue"], cost: 6, levels: [{ level: 3, cores: 1, bp: 20000 }] })
const COST8_KIGEN = regCard({ cardId: "TEST-P2425-C8", name: "テスト起幻8", type: "spirit", colors: ["red"], cost: 8, family: ["起幻"] })
const RETURN_DESTROY = regCard({
    cardId: "TEST-P2425-RETDESTROY", name: "テスト戻り破壊", type: "nexus", colors: ["yellow"], cost: 3,
    effects: [{ id: "TEST-P2425-RETDESTROY-e1", kind: "fieldEvent", event: "ownSpiritReturnedToHand", levels: [1, 2], action: { type: "destroy", count: 1 } }] as CardData["effects"],
})

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.count = 0
    }
    return s
}
function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses, ...f.grandwalkers].some((i) => i.cardId === cardId)
}
function answerAll(s: GameState, prefer?: string): void {
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = (prefer && pc.options?.find((o) => o.includes(prefer))) ?? pc.options?.find((o) => o.includes("発動する") || o.includes("はい")) ?? pc.options?.[0]
            act(s, pc.pid, { type: "resolveChoice", option: opt! })
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

console.log("=== 1. BS52-058-1：相手の《煌臨》で1コスト召喚、ターン終了予約＋カウント2以上で煌臨スピリット破壊（Q8240・Q8241・Q8242） ===")
{
    const s = game("058a", true)
    enableSoulCore(s)
    const host = putOnField(s, "p2", VANILLA, 2)
    s.players.p2.hand = [KOURIN_CARD]
    s.players.p1.hand = [GRANATO]
    s.players.p1.count = 2
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    // 提示：『煌臨時』とグラナートが同じ列に並び、ターンプレイヤーが順を決める
    assert(s.pendingChoice !== undefined, "058: 順番選択が立つ")
    answerAll(s, "手札の効果")
    assert(onField(s, "p1", GRANATO), "058: 1コストで召喚できた")
    assert(!onField(s, "p2", KOURIN_CARD), "058: カウント2以上で煌臨したスピリットを破壊した")
    assert(s.players.p2.deck.length === deckBefore, "058: 先に破壊されたので『煌臨時』（ドロー）は発揮しない（Q8241）")
    assert((s.turnPlayer as PlayerId) === "p1" && s.turn === 4, "058: 残りの効果解決後にターンが終了した（Q8242）")
}
{
    // カウント1以下：破壊はせず、ターン終了予約だけ
    const s = game("058b")
    enableSoulCore(s)
    const host = putOnField(s, "p2", VANILLA, 2)
    s.players.p2.hand = [KOURIN_CARD]
    s.players.p1.hand = [GRANATO]
    s.players.p1.count = 1
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    answerAll(s)
    assert(onField(s, "p1", GRANATO) && onField(s, "p2", KOURIN_CARD), "058: カウント1では煌臨スピリットは残る")
    assert((s.turnPlayer as PlayerId) === "p1" && s.turn === 4, "058: ターンは終了する")
}
{
    // 払えない（1コスト＋維持コア不足）：召喚できない
    const s = game("058c")
    enableSoulCore(s)
    const host = putOnField(s, "p2", VANILLA, 2)
    s.players.p2.hand = [KOURIN_CARD]
    s.players.p1.hand = [GRANATO]
    s.players.p1.reserve = 1
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    answerAll(s)
    assert(!onField(s, "p1", GRANATO) && s.players.p1.hand.includes(GRANATO), "058: 払えなければ手札に残る")
}

console.log("=== 2. BS52-058-2：Lv2/3 アタック/ブロック時、最もコストの高い相手スピリットを破壊して回復（Q8244） ===")
{
    const s = game("058d", true)
    const me = putOnField(s, "p1", GRANATO, 2) // Lv2
    me.isRested = true
    const armor = putOnField(s, "p2", ARMOR_YELLOW, 1) // コスト9・【装甲：黄】…グラナートは青なので受ける
    const low = putOnField(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    answerAll(s)
    assert(!onField(s, "p2", ARMOR_YELLOW) && onField(s, "p2", VANILLA), "058-2: 最もコストの高い相手スピリットを破壊")
    assert(me.isRested !== true, "058-2: 回復した")
    void armor; void low
    // ターンに1回：もう一度アタック時でも発揮しない
    me.isRested = true
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    answerAll(s)
    assert(onField(s, "p2", VANILLA) && me.isRested === true, "058-2: ターンに1回だけ")
}
{
    // Lv1では発揮しない
    const s = game("058e")
    const me = putOnField(s, "p1", GRANATO, 1)
    me.isRested = true
    putOnField(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    answerAll(s)
    assert(onField(s, "p2", VANILLA) && me.isRested === true, "058-2: Lv1では発揮しない")
}

console.log("=== 3. BS52-X05-1：導魔スピリットの転醒で、相手1体をデッキの下に戻して1コスト召喚（Q8266）／ネクサス転醒は不可（Q8267） ===")
{
    const s = game("x05a", true)
    const flipper = putOnField(s, "p1", DOUMA_FLIP, 1)
    const opp = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TESMO]
    flipCard(s, "p1", flipper)
    assert(s.pendingChoice !== undefined, "X05: 『転醒時』と同時に提示され順番選択が立つ（Q8266）")
    answerAll(s, "テスモポロス")
    assert(onField(s, "p1", TESMO), "X05: 1コストで召喚できた")
    assert(!onField(s, "p2", VANILLA) && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "X05: 相手スピリットはデッキの下へ")
    void opp
}
{
    // BS52-064 デメテールの魔導神殿（ネクサス）が転醒して導魔スピリットになっても召喚できない（Q8267）
    const s = game("x05b")
    const nx = putOnField(s, "p1", "BS52-064", 1)
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TESMO]
    flipCard(s, "p1", nx)
    answerAll(s)
    assert(!onField(s, "p1", TESMO) && s.players.p1.hand.includes(TESMO), "X05: 転醒前がネクサスなら召喚できない（Q8267）")
    assert(onField(s, "p2", VANILLA), "X05: 相手スピリットも戻らない")
}
{
    // 戻す相手がいなければ召喚もできない（両方行うか、どちらも行わないか）
    const s = game("x05c")
    const flipper = putOnField(s, "p1", DOUMA_FLIP, 1)
    s.players.p1.hand = [TESMO]
    flipCard(s, "p1", flipper)
    answerAll(s)
    assert(!onField(s, "p1", TESMO), "X05: 戻す相手がいなければ召喚できない")
}
{
    // 重複しない：手札に2枚あっても1枚だけ
    const s = game("x05d")
    const flipper = putOnField(s, "p1", DOUMA_FLIP, 1)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TESMO, TESMO]
    flipCard(s, "p1", flipper)
    answerAll(s)
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === TESMO).length === 1, "X05: 重複しないので1枚だけ召喚")
}

console.log("=== 4. BS52-X05-1：導魔スピリットが相手によって場を離れたとき／自身が手札に戻ったとき（Q8269） ===")
{
    const s = game("x05e", true)
    const douma = putOnField(s, "p1", "BS52-042", 1) // ドルイドの少女マリン（導魔）
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TESMO]
    const src = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "destroy", count: 1, filter: { nameContains: "マリン" } })
    answerAll(s, "テスモポロス")
    assert(onField(s, "p1", TESMO), "X05: 相手に破壊されたとき召喚できる")
    void douma
}
{
    // 「相手によって」はバトルで破壊されたときも含む（CONFIRMED_RULES：相手によって＝効果とバトルの両方）
    const s = game("x05e-battle", true)
    const douma = putOnField(s, "p1", "BS52-042", 1)
    const wall = putOnField(s, "p2", COST8_KIGEN, 1)
    wall.cores = 6
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TESMO]
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: douma.instanceId }) === null, "導魔のスピリットでアタック")
    let blocked = false
    for (let i = 0; i < 30 && (s.battle || s.pendingChoice); i++) {
        if (s.pendingChoice) answerAll(s, "テスモポロス")
        else if (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
        else if (!blocked) blocked = act(s, "p2", { type: "block", instanceId: wall.instanceId }) === null
        else break
    }
    assert(blocked && !onField(s, "p1", "BS52-042"), "バトルで破壊された")
    assert(onField(s, "p1", TESMO), "X05: 相手とのバトルで破壊されたときも召喚できる")
}
{
    // 自身が相手の効果で手札に戻ったとき、そのカードを提示して召喚できる（Q8269）
    const s = game("x05f", true)
    const me = putOnField(s, "p1", TESMO, 1)
    putOnField(s, "p2", VANILLA, 1)
    const src = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "return", to: "hand", count: 1, filter: { nameContains: "テスモポロス" } })
    answerAll(s, "テスモポロス")
    assert(onField(s, "p1", TESMO), "X05: 手札に戻った自身を提示して召喚できる（Q8269）")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "X05: 相手スピリットはデッキの下へ")
    void me
}
{
    // 自分の効果で破壊したときは発揮しない
    const s = game("x05g")
    putOnField(s, "p1", "BS52-042", 1)
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TESMO]
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { nameContains: "マリン" }, anySide: true })
    answerAll(s)
    assert(!onField(s, "p1", TESMO), "X05: 自分による破壊では召喚できない")
}

{
    // 導魔が相手の効果で手札に戻るとき、ほかの「手札に戻ったとき」と同じ列に並び、順番で結果が変わる
    for (const x05First of [true, false]) {
        const s = game(x05First ? "x05-order-x05" : "x05-order-other", true)
        putOnField(s, "p1", "BS52-042", 1)
        putOnField(s, "p1", RETURN_DESTROY, 0)
        putOnField(s, "p2", VANILLA, 1)
        s.players.p1.hand = [TESMO]
        resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { nameContains: "マリン" } })
        // マリン自身の「フィールドに残る」確認は残らない側で進める
        if (s.pendingChoice?.options?.includes("残らない")) act(s, s.pendingChoice.pid, { type: "resolveChoice", option: "残らない" })
        assert(s.pendingChoice?.prompt === "同時に発揮する効果があります。どれから解決しますか？", "X05戻り: 順番選択が立つ")
        const options = s.pendingChoice?.options ?? []
        const x05Option = options.find((o) => o.includes("テスモポロス"))
        const otherOption = options.find((o) => o.includes("テスト戻り破壊"))
        assert(x05Option !== undefined && otherOption !== undefined, `X05戻り: 両方選べる（${options.join(" / ")}）`)
        act(s, "p1", { type: "resolveChoice", option: (x05First ? x05Option : otherOption)! })
        answerAll(s, "テスモポロス")
        assert(s.players.p1.hand.includes("BS52-042"), "X05戻り: 導魔は手札に戻った")
        if (x05First) {
            assert(onField(s, "p1", TESMO), "X05戻り: X05先行なら相手をデッキの下へ戻して召喚できる")
            assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA && !s.players.p2.trashCards.includes(VANILLA), "X05戻り: X05先行なら相手はデッキの下")
        } else {
            assert(!onField(s, "p1", TESMO) && s.players.p1.hand.includes(TESMO), "X05戻り: 破壊先行なら戻す相手がいなくなり召喚できない")
            assert(s.players.p2.trashCards.includes(VANILLA), "X05戻り: 破壊先行なら相手はトラッシュ")
        }
    }
}
{
    // 同時に2体の導魔が手札に戻っても提示は1回だけ
    const s = game("x05-return-two", true)
    putOnField(s, "p1", "BS52-042", 1)
    putOnField(s, "p1", "BS52-042", 1)
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [TESMO, TESMO]
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 2, filter: { nameContains: "マリン" } })
    for (let i = 0; i < 4 && s.pendingChoice?.options?.includes("残らない"); i++) act(s, s.pendingChoice.pid, { type: "resolveChoice", option: "残らない" })
    answerAll(s, "テスモポロス")
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === TESMO).length === 1, "X05戻り: 同時2体でも1枚だけ召喚")
    assert(s.players.p1.hand.filter((id) => id === TESMO).length === 1, "X05戻り: 同時2体でも提示は1回だけ")
    assert(s.players.p1.hand.filter((id) => id === "BS52-042").length === 2, "X05戻り: 導魔2体とも手札に戻った")
}

console.log("=== 5. BS52-X05-2：Lv2/3 アタック時、カウント1以上で手札/トラッシュから導魔コスト6〜8を2枚まで無償召喚（Q8268） ===")
{
    const s = game("x05h", true)
    const me = putOnField(s, "p1", TESMO, 2) // Lv2
    s.players.p1.count = 1
    s.players.p1.hand = ["BS52-RV005"] // 魔導女皇アンブロシウス（導魔・コスト7）
    s.players.p1.trashCards = ["BS53-053"] // ドルイドの怪力神官ベルネリタ（導魔・コスト8）
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    answerAll(s)
    assert(onField(s, "p1", "BS52-RV005") && onField(s, "p1", "BS53-053"), "X05-2: 手札とトラッシュから2枚召喚")
}
{
    // カウント0では発揮しない
    const s = game("x05i")
    const me = putOnField(s, "p1", TESMO, 2)
    s.players.p1.count = 0
    s.players.p1.hand = ["BS52-RV005"]
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    answerAll(s)
    assert(!onField(s, "p1", "BS52-RV005"), "X05-2: カウント0では召喚できない")
}
{
    // 同名2体でもターンに1回だけ（Q8268）
    const s = game("x05j", true)
    const a = putOnField(s, "p1", TESMO, 2)
    const b = putOnField(s, "p1", TESMO, 2)
    s.players.p1.count = 1
    s.players.p1.hand = ["BS52-RV005", "BS53-053"]
    fireTrigger(s, "p1", a, "onAttack", "attacker")
    answerAll(s)
    const summoned = s.players.p1.field.spirits.length
    fireTrigger(s, "p1", b, "onAttack", "attacker")
    answerAll(s)
    assert(s.players.p1.field.spirits.length === summoned, "X05-2: 同名でもターンに1回だけ（Q8268）")
}

console.log("=== 6. 三賢神-1：カウント増加で1コスト召喚（Q8272〜Q8274） ===")
{
    const s = game("xx01a", true)
    const flipper = putOnField(s, "p1", KIGEN_RED, 1)
    s.players.p1.hand = [HORMIS]
    const handBefore = s.players.p1.hand.length
    flipCard(s, "p1", flipper)
    assert(s.pendingChoice !== undefined, "XX01: 『転醒時』と同時に提示され順番選択が立つ（Q8272）")
    answerAll(s, "ホルミス")
    assert(onField(s, "p1", HORMIS), "XX01: カウント増加で1コスト召喚")
    assert(s.players.p1.hand.length >= handBefore, "XX01: 召喚後に1枚ドロー（転醒時ドローと合わせて手札が減らない）")
}
{
    // XX02 はカウント2以上でのみ（0→1では発揮しない）
    const s = game("xx02a")
    s.players.p1.hand = [LARVA]
    addCount(s, "p1", 1)
    answerAll(s)
    assert(!onField(s, "p1", LARVA), "XX02: カウント1では召喚できない")
    addCount(s, "p1", 1)
    answerAll(s)
    assert(onField(s, "p1", LARVA), "XX02: カウント2で召喚できる")
}
{
    // このターン三賢神を召喚済みなら発揮しない／同じ増加で2枚提示されても2枚目は召喚できない
    const s = game("xx03a", true)
    s.players.p1.hand = [HORMIS, GUSHU]
    addCount(s, "p1", 1)
    answerAll(s)
    const summoned = [HORMIS, GUSHU].filter((id) => onField(s, "p1", id))
    assert(summoned.length === 1, "三賢神: 同じカウント増加では1体だけ召喚できる")
    s.players.p1.hand.push(LARVA)
    addCount(s, "p1", 1)
    answerAll(s)
    assert(!onField(s, "p1", LARVA), "三賢神: このターン召喚済みなら次の増加でも召喚できない")
}

console.log("=== 7. 三賢神-2：6色シンボルと継続効果 ===")
{
    // XX01 Lv2：カウント1以上の間、起幻スピリットのコアは相手の効果で1個より少なくならない
    const s = game("xx01b")
    putOnField(s, "p1", HORMIS, 2)
    const ally = putOnField(s, "p1", COST8_KIGEN, 1)
    s.players.p1.count = 1
    const src = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "removeCores", from: ["spirit"], to: "void", count: 1, filter: { nameContains: "テスト起幻8" } })
    answerAll(s)
    assert(onField(s, "p1", COST8_KIGEN) && ally.cores >= 1, "XX01-2: 最後の1個は相手の効果で除去できない")
}
{
    // カウント0では守られない
    const s = game("xx01c")
    putOnField(s, "p1", HORMIS, 2)
    putOnField(s, "p1", COST8_KIGEN, 1)
    s.players.p1.count = 0
    const src = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "removeCores", from: ["spirit"], to: "void", count: 1, filter: { nameContains: "テスト起幻8" } })
    answerAll(s)
    assert(!onField(s, "p1", COST8_KIGEN), "XX01-2: カウント0では守られない")
}
{
    // XX02：手札6枚以下なら手札は相手の効果を受けない／7枚以上では受ける
    const s = game("xx02b")
    putOnField(s, "p1", LARVA, 1)
    s.players.p1.hand = [VANILLA, VANILLA]
    const src = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "discard", from: "hand", side: "opponent", count: 1 })
    answerAll(s)
    assert(s.players.p1.hand.length === 2, "XX02-2: 手札6枚以下では相手の効果を受けない")
    s.players.p1.hand = Array.from({ length: 7 }, () => VANILLA)
    resolveAction(s, "p2", src, { type: "discard", from: "hand", side: "opponent", count: 1 })
    answerAll(s)
    assert(s.players.p1.hand.length === 6, "XX02-2: 手札7枚以上では受ける")
}
{
    // XX03 Lv2：カウント1以上の間、起幻スピリットは相手の効果で手札/デッキに戻るとき同じ状態で残せる
    const s = game("xx03b", true)
    putOnField(s, "p1", GUSHU, 2)
    const ally = putOnField(s, "p1", COST8_KIGEN, 2)
    ally.isRested = true
    s.players.p1.count = 1
    const src = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", src, { type: "return", to: "hand", count: 1, filter: { nameContains: "テスト起幻8" } })
    answerAll(s, "残")
    assert(onField(s, "p1", COST8_KIGEN) && ally.isRested === true && ally.cores === 2, "XX03-2: 同じ状態でフィールドに残せる")
}
{
    // XX02-3：Lv3 アタック時、カウント5以上で相手ライフ1個をボイドへ
    const s = game("xx02c")
    const me = putOnField(s, "p1", LARVA, 5) // Lv3
    s.players.p1.count = 5
    fireTrigger(s, "p1", me, "onAttack", "attacker")
    answerAll(s)
    assert(s.players.p2.life === 4, "XX02-3: 相手ライフのコア1個をボイドへ")
    const s2 = game("xx02d")
    const me2 = putOnField(s2, "p1", LARVA, 5)
    s2.players.p1.count = 4
    fireTrigger(s2, "p1", me2, "onAttack", "attacker")
    answerAll(s2)
    assert(s2.players.p2.life === 5, "XX02-3: カウント4では発揮しない")
}

console.log("=== 8. BS53-X01-1：自分のアタックステップに起幻・赤1色の転醒前が転醒したとき通常コストで召喚（Q8416・Q8417） ===")
{
    const s = game("x01a", true)
    s.phase = "attack"
    const flipper = putOnField(s, "p1", KIGEN_RED, 1)
    s.players.p1.hand = [TIZA]
    flipCard(s, "p1", flipper)
    assert(s.pendingChoice !== undefined, "X01: 『転醒時』と同時に提示され順番選択が立つ（Q8416）")
    answerAll(s, "ティザーロア")
    assert(onField(s, "p1", TIZA), "X01: 通常コストで召喚できた")
    assert(s.players.p2.life === 4, "X01: 相手ライフのコア1個をリザーブへ")
}
{
    // 転醒前が多色なら、転醒後が赤1色でも召喚できない（Q8417）
    const s = game("x01b")
    s.phase = "attack"
    const flipper = putOnField(s, "p1", KIGEN_MULTI, 1)
    s.players.p1.hand = [TIZA]
    flipCard(s, "p1", flipper)
    answerAll(s)
    assert(!onField(s, "p1", TIZA) && s.players.p2.life === 5, "X01: 転醒前が赤1色でなければ召喚できない（Q8417）")
}
{
    // 自分のメインステップでは発揮しない／転醒前ネクサスでもよい
    const s = game("x01c")
    s.phase = "main"
    const flipper = putOnField(s, "p1", KIGEN_RED, 1)
    s.players.p1.hand = [TIZA]
    flipCard(s, "p1", flipper)
    answerAll(s)
    assert(!onField(s, "p1", TIZA), "X01: アタックステップ以外では召喚できない")
    const s2 = game("x01d")
    s2.phase = "attack"
    const nx = putOnField(s2, "p1", KIGEN_RED_NEXUS, 1)
    s2.players.p1.hand = [TIZA]
    flipCard(s2, "p1", nx)
    answerAll(s2)
    assert(onField(s2, "p1", TIZA), "X01: 転醒前ネクサスでも召喚できる")
}

console.log("=== 9. BS53-X01-2/3：指定アタック・指定アルティメットにブロックでBP+15000／バトル終了時に手札へ戻れる ===")
{
    const s = game("x01e", true)
    const me = putOnField(s, "p1", TIZA, 2) // Lv2
    const opp = putOnField(s, "p2", VANILLA, 1)
    opp.isRested = true
    s.phase = "attack"
    const bpBefore = effectiveBp(s, "p1", me)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: opp.instanceId })
    answerAll(s)
    assert(effectiveBp(s, "p1", me) === bpBefore, "X01-2: スピリット指定ではBPは上がらない")
    void bpBefore
}

for (const directed of [true, false]) {
    // 実際のバトル：指定したアルティメットにブロックされたらBP+15000。指定していないアルティメットのブロックでは上がらない
    const s = game(`x01-ult-${directed}`, true)
    const me = putOnField(s, "p1", TIZA, 1)
    const ult = putOnField(s, "p2", ULT_BLOCKER, 3)
    s.phase = "attack"
    const before = effectiveBp(s, "p1", me)
    const err = handleAction(s, "p1", { type: "attack", instanceId: me.instanceId, ...(directed ? { targetSpiritInstanceId: ult.instanceId } : {}) })
    assert(err === null, `X01-2: アルティメットを${directed ? "指定して" : "指定せずに"}アタックできる（${err ?? ""}）`)
    let peak = before
    for (let i = 0; i < 30 && s.battle; i++) {
        if (s.pendingChoice) answerAll(s)
        else if (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
        else if (act(s, "p2", { type: "block", instanceId: ult.instanceId }) !== null) break
        if (onField(s, "p1", TIZA)) peak = Math.max(peak, effectiveBp(s, "p1", me))
    }
    assert(peak === before + (directed ? 15000 : 0), `X01-2: ${directed ? "指定したアルティメットにブロックされてBP+15000" : "指定していなければ上がらない"}（${before}→${peak}）`)
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === ult.instanceId) === !directed, "X01-2: BPを比べた結果も変わる")
}

console.log("=== 10. BS53-XX01：カウント比例コスト減／召喚時破壊／バトル終了時ライフ削り ===")
{
    const s = game("xx01x")
    s.players.p1.count = 0
    assert(effectiveCost(s, "p1", getCard(BEHI)) === 12, "XX01-1: カウント0でコスト12")
    s.players.p1.count = 3
    assert(effectiveCost(s, "p1", getCard(BEHI)) === 6, "XX01-1: カウント3でコスト6（-2×3）")
    s.players.p1.count = 6
    assert(effectiveCost(s, "p1", getCard(BEHI)) === 0, "XX01-1: カウント6でコスト0")
    s.players.p1.count = 9
    assert(effectiveCost(s, "p1", getCard(BEHI)) === 0, "XX01-1: カウント9でも0未満にならない")
}
{
    const s = game("xx01y", true)
    s.players.p1.count = 2
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BEHI]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", BEHI), "XX01: 召喚できた")
    assert(s.players.p2.field.spirits.length === 1, "XX01-2: カウント2でBP30000以下の相手2体を破壊")
}
{
    // カウント0では破壊しない
    const s = game("xx01z")
    s.players.p1.count = 0
    putOnField(s, "p2", VANILLA, 1)
    const me = putOnField(s, "p1", BEHI, 1)
    fireTrigger(s, "p1", me, "onSummon")
    answerAll(s)
    assert(onField(s, "p2", VANILLA), "XX01-2: カウント0では破壊しない")
}


console.log("=== 11. 追加場面：Q8245／装甲で戻せない／バトル終了時／ビヒモドス-3 ===")
{
    // Q8245：『煌臨時』を先に解決して煌臨スピリットが消滅したら、グラナートは召喚できない
    const s = game("058f", true)
    enableSoulCore(s)
    const host = putOnField(s, "p2", VANILLA, 2)
    s.players.p2.hand = [KOURIN_VANISH]
    s.players.p1.hand = [GRANATO]
    s.players.p1.count = 2
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    const pc = s.pendingChoice
    if (pc?.kind === "option") {
        const opt = pc.options?.find((o) => o.includes("テスト煌臨消滅")) ?? pc.options?.[0]
        act(s, pc.pid, { type: "resolveChoice", option: opt! })
    }
    answerAll(s)
    assert(!onField(s, "p1", GRANATO) && s.players.p1.hand.includes(GRANATO), "058: 煌臨スピリットが場を離れた後は召喚できない（Q8245）")
}
{
    // X05：戻す相手が【装甲：黄】でこの効果を受けないときは召喚もできない
    const s = game("x05k")
    const flipper = putOnField(s, "p1", DOUMA_FLIP, 1)
    putOnField(s, "p2", ARMOR_YELLOW, 1)
    s.players.p1.hand = [TESMO]
    flipCard(s, "p1", flipper)
    answerAll(s)
    assert(!onField(s, "p1", TESMO) && onField(s, "p2", ARMOR_YELLOW), "X05: 効果を受けない相手しかいなければ召喚できない")
}
{
    // X01-3：Lv2/3 バトル終了時、手札に戻ることができる／Lv1では戻らない
    const s = game("x01f", true)
    const me = putOnField(s, "p1", TIZA, 2)
    s.phase = "attack"
    fireTrigger(s, "p1", me, "onBattleEnd", "attacker")
    answerAll(s)
    assert(!onField(s, "p1", TIZA) && s.players.p1.hand.includes(TIZA), "X01-3: バトル終了時に手札に戻れる")
    const s2 = game("x01g")
    const me2 = putOnField(s2, "p1", TIZA, 1)
    s2.phase = "attack"
    fireTrigger(s2, "p1", me2, "onBattleEnd", "attacker")
    answerAll(s2)
    assert(onField(s2, "p1", TIZA), "X01-3: Lv1では戻らない")
}
{
    // BS53-XX01-3：Lv2/3 自分のアタックステップ、起幻コスト8以上の自分のスピリットのバトル終了時、相手ライフ1個をボイドへ
    const s = game("xx01w")
    putOnField(s, "p1", BEHI, 2)
    const ally = putOnField(s, "p1", COST8_KIGEN, 1)
    s.phase = "attack"
    fireFieldEventTriggers(s, "p1", "ownSpiritBattleEnded", { pid: "p1", inst: ally })
    answerAll(s)
    assert(s.players.p2.life === 4, "XX01-3: 相手ライフのコア1個をボイドへ")
    const s2 = game("xx01v")
    putOnField(s2, "p1", BEHI, 1) // Lv1
    const ally2 = putOnField(s2, "p1", COST8_KIGEN, 1)
    s2.phase = "attack"
    fireFieldEventTriggers(s2, "p1", "ownSpiritBattleEnded", { pid: "p1", inst: ally2 })
    answerAll(s2)
    assert(s2.players.p2.life === 5, "XX01-3: Lv1では発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part2425）")
