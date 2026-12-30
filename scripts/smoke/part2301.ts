// smoke パート2301（BSC34 の deck 単位：002・005・006・010。設計 docs/design/BSC34_PARTS_gw.md）
// 効果節ごとに、動く場面と動かない場面を1つずつ置く。期待値は効果文から書いた。
import { assert, createGame, createInstance, endTurn, fireStepTriggers, fireSummonTrigger, fireTrigger, getCard, giveBp, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { millDeck } from "../../server/src/logic/zones/mill"

const G002 = "BSC34-002" // 古王龍マ・ドゥーラ -人態-（赤・コスト5）
const G005 = "BSC34-005" // 神蛇王スネフェル（紫・コスト5）
const G006 = "BSC34-006" // 破壊魔龍ナトゥ・ヴァンガー（紫・コスト5）
const G010 = "BSC34-010" // 神華の妖精ナデシコ（黄・コスト4）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・効果なし）
const CREATE = "BS48-001" // アバタードラゴン・レッド（赤・系統「創造」・コスト3）
const SAGA = "BS48-073" // 聖蓮神剣リグ・ヴェーダ（赤・神話ブレイヴ・コスト5）
const BRAHMA = "SD48-X03" // 創界神ブラフマー
const ULTIMATE = "BS28-X08" // アルティメット・ドライアン
const RAKU = "BS48-094" // アイリスフィールド（黄・系統「楽族」マジック）
const OTHER_MAGIC = "BS17-077" // 系統「楽族」でないマジック
const NEXUS_NOT_BRAHMA = "BS01-098"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(G002).name === "古王龍マ・ドゥーラ -人態-" && getCard(G002).cost === 5 && getCard(G002).type === "spirit", "G002 は古王龍マ・ドゥーラ")
    assert(getCard(G005).name === "神蛇王スネフェル" && getCard(G005).cost === 5, "G005 は神蛇王スネフェル")
    assert(getCard(G006).name === "破壊魔龍ナトゥ・ヴァンガー" && getCard(G006).cost === 5, "G006 は破壊魔龍ナトゥ・ヴァンガー")
    assert(getCard(G010).name === "神華の妖精ナデシコ" && getCard(G010).cost === 4, "G010 は神華の妖精ナデシコ")
    assert(getCard(VAN).name === "ロクケラトプス" && getCard(VAN).cost === 1, "VAN はコスト1のバニラ")
    assert(getCard(CREATE).family?.includes("創造") === true && getCard(CREATE).colors?.[0] === "red", "CREATE は赤の創造")
    assert(getCard(SAGA).type === "brave" && getCard(SAGA).braveKind === "saga", "SAGA は神話ブレイヴ")
    assert(getCard(RAKU).type === "magic" && getCard(RAKU).family?.includes("楽族") === true, "RAKU は楽族のマジック")
    assert(getCard(OTHER_MAGIC).type === "magic" && getCard(OTHER_MAGIC).family?.includes("楽族") !== true, "OTHER_MAGIC は楽族でないマジック")
    assert(getCard(NEXUS_NOT_BRAHMA).type === "nexus" && !getCard(NEXUS_NOT_BRAHMA).name.includes("ブラフマー"), "NEXUS_NOT_BRAHMA は名前に「ブラフマー」を含まないネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 002-1・005-1：相手のデッキ破棄で落ちたら、残りの破棄が止まり、ゲームの間デッキは守られる ===")
{
    const s = game("g002-move")
    s.players.p2.deck = [VAN, VAN, G002, ...Array.from({ length: 37 }, () => VAN)]
    const n = millDeck(s, "p2", 10, "p1", { sourceType: "magic" })
    assert(n === 3, `002-1：破棄の途中で落ちた時点で残りは止まる（3枚で止まる。実際 ${n}）`)
    endTurn(s)
    endTurn(s)
    const later = millDeck(s, "p2", 5, "p1", { sourceType: "magic" })
    assert(later === 0, `002-1：次の次のターンも相手のデッキ破棄効果では破棄されない（実際 ${later}）`)
}
{
    const s = game("g005-move")
    s.players.p2.deck = [VAN, G005, ...Array.from({ length: 38 }, () => VAN)]
    const n = millDeck(s, "p2", 10, "p1", { sourceType: "magic" })
    assert(n === 2, `005-1：破棄の途中で落ちたら残りが止まる（2枚で止まる。実際 ${n}）`)
    endTurn(s)
    endTurn(s)
    assert(millDeck(s, "p2", 5, "p1", { sourceType: "magic" }) === 0, "005-1：召喚を断っていなくても、次の次のターンも相手のデッキ破棄で減らない")
    assert(millDeck(s, "p2", 3, "p2") === 3, "005-1：保護中でも、自分の効果での破棄は止めない")
}
{
    const s = game("g002-own")
    s.players.p2.deck = [G002, ...Array.from({ length: 39 }, () => VAN)]
    assert(millDeck(s, "p2", 3, "p2") === 3, "002-1 動かない：自分の効果での破棄では保護は付かない")
    assert(millDeck(s, "p2", 3, "p1", { sourceType: "magic" }) === 3, "002-1 動かない：自分の効果で破棄されたあとは、相手の破棄で保護が付いていない")
}

console.log("=== 2. 002-2：系統「創造」の赤を戻すか召喚する。それ以外は戻すだけ ===")
{
    const s = game("g002-ret")
    s.players.p1.trashCards = [VAN]
    s.players.p1.hand = []
    const inst = put(s, "p1", G002, 2)
    fireSummonTrigger(s, "p1", inst)
    assert(s.players.p1.hand.includes(VAN) && !s.players.p1.trashCards.includes(VAN), "002-2：創造でない赤は、トラッシュから手札に戻すだけ")
}
{
    const s = game("g002-nexus")
    s.players.p1.trashCards = [NEXUS_NOT_BRAHMA]
    s.players.p1.hand = []
    const inst = put(s, "p1", G002, 2)
    fireSummonTrigger(s, "p1", inst)
    assert(!s.players.p1.hand.includes(NEXUS_NOT_BRAHMA), "002-2 動かない：名前に「ブラフマー」を含まないネクサスは選べない")
}
{
    const s = game("g002-create", true)
    s.players.p1.trashCards = [CREATE]
    s.players.p1.hand = []
    const inst = put(s, "p1", G002, 2)
    fireSummonTrigger(s, "p1", inst)
    assert(s.pendingChoice !== null && s.pendingChoice !== undefined, "002-2：創造の赤があるとき、戻すか召喚するかを選ぶ待ちになる")
}

console.log("=== 3. 005-2：神話ブレイヴを1コストで召喚し、相手の手元を1枚破棄して1枚ドロー ===")
{
    const s = game("g005-sum")
    s.players.p1.hand = [SAGA]
    s.players.p2.tegamoto = [VAN]
    const inst = put(s, "p1", G005, 1)
    const before = s.players.p1.reserve
    fireSummonTrigger(s, "p1", inst)
    assert(!s.players.p1.hand.includes(SAGA), "005-2：神話ブレイヴが召喚された（手札から消えた）")
    assert(s.players.p1.reserve < before, "005-2：1コストを支払った（リザーブが減る）")
    assert(s.players.p2.tegamoto.length === 0 && s.players.p2.trashCards.includes(VAN), "005-2：相手の手元の1枚を破棄した")
    assert(s.players.p1.hand.length === 1, "005-2：デッキから1枚ドローした")
}
{
    const s = game("g005-empty")
    s.players.p1.hand = [SAGA]
    s.players.p2.tegamoto = []
    const inst = put(s, "p1", G005, 1)
    fireSummonTrigger(s, "p1", inst)
    assert(s.players.p1.hand.length === 1, "005-2：相手の手元が無くてもドローする")
}
{
    const s = game("g005-none")
    s.players.p1.hand = [CREATE]
    s.players.p2.tegamoto = [VAN]
    const inst = put(s, "p1", G005, 1)
    fireSummonTrigger(s, "p1", inst)
    assert(s.players.p2.tegamoto.length === 1 && s.players.p1.hand.length === 1 && s.players.p1.hand[0] === CREATE, "005-2 動かない：神話ブレイヴが無ければ、破棄もドローもしない")
}

console.log("=== 4. 006-1：裏向き4枚を破棄して、相手のコア1個をボイドへ。裏向き3枚＋表向き1枚では発揮しない ===")
{
    const s = game("g006-pay")
    s.players.p1.tegamotoFaceDown = [VAN, VAN, VAN, VAN]
    const target = put(s, "p2", VAN, 2)
    const inst = put(s, "p1", G006, 1)
    fireSummonTrigger(s, "p1", inst)
    assert(s.players.p1.tegamotoFaceDown.length === 0, "006-1：裏向きの手元4枚を破棄した")
    assert(target.cores === 1, `006-1：相手のスピリットのコア1個を取り除いた（実際 ${target.cores}）`)
}
{
    const s = game("g006-short")
    s.players.p1.tegamotoFaceDown = [VAN, VAN, VAN]
    s.players.p1.tegamoto = [VAN]
    const target = put(s, "p2", VAN, 2)
    const inst = put(s, "p1", G006, 1)
    fireSummonTrigger(s, "p1", inst)
    assert(s.players.p1.tegamotoFaceDown.length === 3 && s.players.p1.tegamoto.length === 1, "006-1 動かない：裏向き3枚＋表向き1枚では破棄しない")
    assert(target.cores === 2, "006-1 動かない：支払えないので相手のコアは減らない")
}

console.log("=== 5. 006-2：2枚オープンし、1枚を裏向きで手元に、残りを破棄する ===")
{
    const s = game("g006-open")
    s.players.p1.deck = [CREATE, VAN, ...Array.from({ length: 36 }, () => VAN)]
    const inst = put(s, "p1", G006, 2)
    fireTrigger(s, "p1", inst, "onAttack", "attacker")
    assert(s.players.p1.tegamotoFaceDown.length === 1, "006-2：オープンした1枚を裏向きで手元に置いた")
    assert(s.players.p1.trashCards.length === 1 && !s.revealedCards, "006-2：残りの1枚はトラッシュへ")
}

console.log("=== 6. 010-1：自分のエンドステップ、楽族のマジックが場にあれば1枚ドロー（同名は重複しない） ===")
{
    const s = game("g010-draw")
    put(s, "p1", G010, 2)
    const m = createInstance(RAKU, s.turn, 0)
    s.players.p1.field.magics.push(m)
    s.players.p1.hand = []
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.length === 1, "010-1：楽族のマジックが場にあるので1枚ドローした")
}
{
    const s = game("g010-twice")
    put(s, "p1", G010, 2)
    put(s, "p1", G010, 2)
    s.players.p1.field.magics.push(createInstance(RAKU, s.turn, 0))
    s.players.p1.hand = []
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.length === 1, "010-1：010 が2体いても1枚だけ")
}
{
    const s = game("g010-other")
    put(s, "p1", G010, 2)
    s.players.p1.field.magics.push(createInstance(OTHER_MAGIC, s.turn, 0))
    s.players.p1.hand = []
    fireStepTriggers(s, "end")
    assert(s.players.p1.hand.length === 0, "010-1 動かない：楽族でないマジックだけならドローしない")
}

console.log("=== 7. 010-2：場の回復状態のマジックを疲労させて BP-7000。BP0なら破壊 ===")
{
    const s = game("g010-atk")
    const m = createInstance(RAKU, s.turn, 0)
    s.players.p1.field.magics.push(m)
    const self = put(s, "p1", G010, 2)
    const target = put(s, "p2", VAN, 1)
    fireTrigger(s, "p1", self, "onAttack", "attacker")
    assert(m.isRested === true, "010-2：場のマジック1枚を疲労させた")
    assert(!s.players.p2.field.spirits.includes(target), "010-2：BP0になった相手を破壊した（アタック時）")
}
{
    const s = game("g010-blk")
    s.players.p1.field.magics.push(createInstance(RAKU, s.turn, 0))
    const self = put(s, "p1", G010, 2)
    const target = put(s, "p2", VAN, 1)
    giveBp(s, target, 9000)
    fireTrigger(s, "p1", self, "onBlock", "blocker")
    assert(s.players.p2.field.spirits.includes(target), "010-2：BP0にならなければ破壊しない（ブロック時）")
}
{
    const s = game("g010-exh")
    const m = createInstance(RAKU, s.turn, 0)
    m.isRested = true
    s.players.p1.field.magics.push(m)
    const self = put(s, "p1", G010, 2)
    const target = put(s, "p2", VAN, 1)
    fireTrigger(s, "p1", self, "onAttack", "attacker")
    assert(s.players.p2.field.spirits.includes(target), "010-2 動かない：疲労済みのマジックしか無ければ発揮できない")
}

console.log("=== 8. 対話で答える場面 ===")
// 選択待ちが無くなるまで答える。want に合う選択肢・カードがあればそれを、無ければ見送る。出た選択の数を返す
function answerAll(s: GameState, want: string[], cardWant?: string): number {
    let n = 0
    for (; n < 12 && s.pendingChoice; n++) {
        const pc = s.pendingChoice
        const option = pc.options?.find((o) => want.some((w) => o.includes(w)))
        if (option !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option })
        else if (pc.kind === "card" && cardWant !== undefined) {
            const zone = pc.cardZone === "hand" ? s.players[pc.pid].hand : pc.cardZone === "reveal" ? (s.revealedCards?.cardIds ?? []) : s.players[pc.pid].trashCards
            const cardIndex = pc.cardIndices?.find((i) => zone[i] === cardWant)
            handleAction(s, pc.pid, cardIndex !== undefined ? { type: "resolveChoice", cardIndex } : { type: "resolveChoice" })
        } else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
    return n
}
for (const G of [G002, G005]) {
    const s = game(`decline-${G}`, true)
    s.players.p2.deck = [VAN, G, ...Array.from({ length: 38 }, () => VAN)]
    millDeck(s, "p2", 10, "p1", { sourceType: "magic" })
    answerAll(s, [])
    assert(s.players.p2.trashCards.includes(G) && s.players.p2.field.spirits.length === 0, `${G}：召喚を断ったのでトラッシュに残る`)
    endTurn(s)
    endTurn(s)
    assert(millDeck(s, "p2", 5, "p1", { sourceType: "magic" }) === 0, `${G}：召喚を断っても、ゲームの間デッキは破棄されない（Q12319・Q12323）`)
}
for (const G of [G002, "BS13-034"]) {
    const s = game(`frozen-${G}`)
    s.players.p1.field.nexuses.push(createInstance("BS44-083", s.turn, 0))
    refreshLevelAsOverrides(s)
    s.players.p2.deck = [VAN, G, ...Array.from({ length: 38 }, () => VAN)]
    assert(millDeck(s, "p2", 10, "p1", { sourceType: "magic" }) === 10, `${G} 動かない：トラッシュのカードの効果を使えない間は、残りの破棄も止まらない（Q12320）`)
    assert(s.players.p2.field.spirits.length === 0, `${G} 動かない：召喚もできない`)
}
for (const G of ["BS41-001", "BS41-092"]) {
    const s = game(`before-${G}`)
    s.players.p1.field.nexuses.push(createInstance("BS44-083", s.turn, 0))
    refreshLevelAsOverrides(s)
    s.players.p2.deck = [VAN, G, ...Array.from({ length: 38 }, () => VAN)]
    assert(millDeck(s, "p2", 10, "p1", { sourceType: "magic" }) === 2, `${G}：トラッシュに置かれる前に発揮するので、トラッシュの効果を使えない間も残りの破棄を止める（Q6491・Q25546）`)
}
{
    const setup = (seed: string) => {
        const s = game(seed, true)
        s.players.p1.trashCards = [CREATE, BRAHMA]
        s.players.p1.hand = []
        fireSummonTrigger(s, "p1", put(s, "p1", G002, 2))
        return s
    }
    const a = setup("g002-brahma")
    answerAll(a, ["手札に戻す"], BRAHMA)
    assert(a.players.p1.hand.includes(BRAHMA) && a.players.p1.trashCards.includes(CREATE), "002-2：創界神ブラフマーを手札に戻せる")
    const b = setup("g002-summon")
    answerAll(b, ["召喚する", "コア1個"], CREATE)
    assert(b.players.p1.field.spirits.some((x) => x.cardId === CREATE) && !b.players.p1.hand.includes(CREATE), "002-2：系統「創造」は手札に戻すかわりに召喚できる")
}
{
    const s = game("g005-trash", true)
    s.players.p1.hand = []
    s.players.p1.trashCards = [SAGA]
    s.players.p2.tegamoto = [VAN]
    fireSummonTrigger(s, "p1", put(s, "p1", G005, 1))
    answerAll(s, ["コア1個"], SAGA)
    assert(!s.players.p1.trashCards.includes(SAGA) && s.players.p2.tegamoto.length === 0 && s.players.p1.hand.length === 1, "005-2：トラッシュの神話ブレイヴでも、召喚・破棄・ドローする")
    const d = game("g005-decline", true)
    d.players.p1.hand = [SAGA]
    d.players.p2.tegamoto = [VAN]
    fireSummonTrigger(d, "p1", put(d, "p1", G005, 1))
    const asked = answerAll(d, [])
    assert(asked === 1, `005-2：断るときの確認は1回だけ（実際 ${asked}）`)
    assert(d.players.p1.hand.length === 1 && d.players.p2.tegamoto.length === 1, "005-2 動かない：断ったら破棄もドローもしない")
}
{
    const s = game("g006-ult")
    s.players.p1.tegamotoFaceDown = [VAN, VAN, VAN, VAN]
    const ult = createInstance(ULTIMATE, s.turn, 2)
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    const reserve = s.players.p2.reserve
    fireSummonTrigger(s, "p1", put(s, "p1", G006, 1))
    assert(ult.cores === 1 && s.players.p2.reserve === reserve, "006-1：相手のアルティメットのコアもボイドに置ける（リザーブには行かない）")
}
{
    const s = game("g006-choose", true)
    s.players.p1.deck = [CREATE, VAN, ...Array.from({ length: 36 }, () => VAN)]
    fireTrigger(s, "p1", put(s, "p1", G006, 2), "onAttack", "attacker")
    answerAll(s, ["発動する"], VAN)
    assert(s.players.p1.tegamotoFaceDown.join() === VAN && s.players.p1.trashCards.includes(CREATE), "006-2：裏向きで置く1枚を自分で選べる")
}
{
    const s = game("g010-blk-destroy")
    s.players.p1.field.magics.push(createInstance(RAKU, s.turn, 0))
    const target = put(s, "p2", VAN, 1)
    fireTrigger(s, "p1", put(s, "p1", G010, 2), "onBlock", "blocker")
    assert(!s.players.p2.field.spirits.includes(target), "010-2：ブロック時も、BP0になった相手を破壊する")
}

console.log("すべてのチェックに合格しました 🎉（part2301）")
