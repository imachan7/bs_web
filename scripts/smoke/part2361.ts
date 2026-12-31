// smoke パート2361（配布カード P19 u03：新しい部品 PR19-1・PR19-2・PR19-3。PROMO19_PARTS.md・PROMO19_PLAN.md）
import { assert, createGame, getCard, handleAction, putOnField, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { offerMilledSourceToHand } from "../../server/src/logic/zones/mill"
import { activatableAbilities } from "../../shared/rules/activation"
import { cardFamilies } from "../../shared/rules/keywordState"
import { countSymbols } from "../../shared/rules/symbols"

const DAN = "BS47-10thX02" // 創界神ダン（光導・創界神ネクサス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv2 BP3000）
const COST5 = "BS01-016" // スケルトン・ジョウ（Lv1 BP5000）
const UTAHIME = "BS26-035" // ［歌姫令嬢］グリーフィア・ダルク（詩姫・召喚時3枚オープン）
const PRODUCER = "BSC33-CP01" // プロデューサーアレックス（創界神ネクサス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DAN).family.includes("光導") && getCard(DAN).nexusKind === "grandwalker", "DANは光導の創界神")
    assert(getCard(UTAHIME).family.includes("詩姫"), "UTAHIMEは詩姫")
    assert(getCard(PRODUCER).name.includes("プロデューサー"), "PRODUCERは名前にプロデューサーを含む")
    assert(getCard("PX19-01").nexusKind === "grandwalker" && getCard("PX19-01").oracle !== undefined, "PX19-01は神託を持つ創界神")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. PR19-1 P19-17：神託で置かれたら光導創界神のコア1個を払って手札へ ===")
{
    const s = game("p19-17-pay")
    const dan = putOnField(s, "p1", DAN, 3)
    s.players.p1.trashCards = ["P19-17"]
    offerMilledSourceToHand(s, "p1", ["P19-17"], { actorPid: "p1", instance: dan, cardId: DAN, type: "nexus" }, true, "deck")
    assert(s.players.p1.hand.includes("P19-17"), "1: コア1個を払って手札に加わる")
    assert(dan.cores === 2, "1: 光導の創界神のコアが1個減る（ボイドへ）")
    assert(!s.players.p1.trashCards.includes("P19-17"), "1: トラッシュには残らない")
}
{
    const s = game("p19-17-nocore")
    const dan = putOnField(s, "p1", DAN, 0)
    s.players.p1.trashCards = ["P19-17"]
    offerMilledSourceToHand(s, "p1", ["P19-17"], { actorPid: "p1", instance: dan, cardId: DAN, type: "nexus" }, true, "deck")
    assert(!s.players.p1.hand.includes("P19-17") && s.players.p1.trashCards.includes("P19-17"), "1: 払えるコアが無ければトラッシュに残る")
}
{
    const s = game("p19-17-decline", true)
    const dan = putOnField(s, "p1", DAN, 3)
    s.players.p1.trashCards = ["P19-17"]
    offerMilledSourceToHand(s, "p1", ["P19-17"], { actorPid: "p1", instance: dan, cardId: DAN, type: "nexus" }, true, "deck")
    assert(s.pendingChoice !== null && s.pendingChoice !== undefined, "1: 対話では払って加えるか聞く")
    handleAction(s, "p1", { type: "resolveChoice", option: "手札に加えない" })
    assert(s.players.p1.trashCards.includes("P19-17") && dan.cores === 3, "1: 断ればトラッシュに残り、コアも減らない")
}
{
    const s = game("p19-17-notoracle")
    const dan = putOnField(s, "p1", DAN, 3)
    s.players.p1.trashCards = ["P19-17"]
    offerMilledSourceToHand(s, "p1", ["P19-17"], { actorPid: "p1", instance: dan, cardId: DAN, type: "nexus" }, false, "deck")
    assert(s.players.p1.trashCards.includes("P19-17"), "1: 神託以外の創界神の効果では回収できない")
}
{
    const s = game("p19-17-flash")
    assert(cardFamilies(s, "p1", getCard("P19-17")).includes("光導"), "1: P19-17 は系統：光導を持つ")
    const attacker = putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", COST5, 1)
    putOnField(s, "p1", COST5, 1)
    putOnField(s, "p1", COST5, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "1: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "1: アタック宣言")
    s.players.p2.hand = ["P19-17"]
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "1: P19-17 を使用")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === COST5).length === 1, "1: BP合計10000まで相手スピリットを破壊（5000×2）")
}

console.log("=== 2. PR19-2 P19-22：オープン回収は同名ターン1回 ===")
{
    const s = game("p19-22-open")
    s.players.p1.deck = ["P19-22", "P19-22", VANILLA, ...s.players.p1.deck]
    s.players.p1.hand = [UTAHIME]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "2: 詩姫を召喚して3枚オープン")
    assert(s.players.p1.hand.filter((c) => c === "P19-22").length === 1, "2: 1枚目は手札に加わる")
    assert(s.players.p1.deck.includes("P19-22"), "2: 同じターンの2枚目は加わらずデッキに戻る")
}
{
    const s = game("p19-22-flash")
    const attacker = putOnField(s, "p1", VANILLA, 1)
    const blocker = putOnField(s, "p2", COST5, 1)
    putOnField(s, "p2", PRODUCER, 2)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "2: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "2: アタック宣言")
    s.players.p2.hand = ["P19-22"]
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "2: P19-22 を使用")
    assert(s.battle === null || s.battle === undefined, "2: ただちにバトルが終了する")
    assert(s.players.p2.life === lifeBefore, "2: ライフは減らない")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "cantAttack")), "2: プロデューサーのコア2個を払い、相手スピリット1体はアタックできない")
    assert(s.players.p2.field.spirits.includes(blocker), "2: 対象のスピリットは場に残る")
}

console.log("=== 3. PR19-3 PX19-01：指定した個体のBP以下を破壊 ===")
{
    const s = game("px19-01-skill")
    const zero = putOnField(s, "p1", "PX19-01", 3)
    const mine = putOnField(s, "p1", VANILLA, 2)
    putOnField(s, "p2", VANILLA, 2)
    putOnField(s, "p2", COST5, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "3: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mine.instanceId }) === null, "3: 赤スピリットがアタックしてフラッシュを開く")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "3: 相手がパス")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: zero.instanceId, effectId: "PX19-01-e1" })
    assert(err === null, `3: 【神技：2】を発揮できる（${err ?? "ok"}）`)
    assert(zero.cores === 1, "3: このネクサスのコア2個をボイドに置く")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]?.cardId === COST5, "3: 指定した個体と同BP（3000）の相手だけ破壊し、BP5000は残る")
}
{
    const s = game("px19-01-toobig")
    const zero = putOnField(s, "p1", "PX19-01", 3)
    const mine = putOnField(s, "p1", VANILLA, 2)
    putOnField(s, "p2", COST5, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "3: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mine.instanceId }) === null, "3: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "3: 相手がパス")
    assert(!activatableAbilities(s, "p1", zero).some((a) => a.effectId === "PX19-01-e1"), "3: 破壊できる組が無ければ【神技】のボタンが出ない")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: zero.instanceId, effectId: "PX19-01-e1" })
    assert(err !== null, "3: 破壊できる組が無ければ発揮そのものが断られる")
    assert(zero.cores === 3, "3: 断られたときコアは減らない")
    assert(s.players.p2.field.spirits.length === 1, "3: 指定した個体よりBPが高い相手は破壊できない")
}
{
    // 自分の赤が2体いて、片方（BP5000）だけ相手（BP5000）と組めるなら使える
    const s = game("px19-01-pair")
    const zero = putOnField(s, "p1", "PX19-01", 3)
    const small = putOnField(s, "p1", VANILLA, 2)
    putOnField(s, "p1", COST5, 1)
    putOnField(s, "p2", COST5, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "3: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: small.instanceId }) === null, "3: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "3: 相手がパス")
    assert(activatableAbilities(s, "p1", zero).some((a) => a.effectId === "PX19-01-e1"), "3: 片方だけ条件に合う組があれば【神技】のボタンが出る")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: zero.instanceId, effectId: "PX19-01-e1" })
    assert(err === null, `3: 片方だけ条件に合えば発揮できる（${err ?? "ok"}）`)
    assert(zero.cores === 1, "3: 発揮したらコア2個をボイドに置く")
}
{
    const s = game("px19-01-domain")
    putOnField(s, "p1", "PX19-01", 3)
    assert(countSymbols(s.players.p1, ["red"]) >= 1, "3: 【神域】Lv2で赤シンボル1つを追加する")
}


console.log("=== 4. SJ15-17：相手が1体だけでも「2体まで破壊」を使える（#2603 の直しの回帰） ===")
{
    const s = game("sj15-17-one")
    const self = putOnField(s, "p1", "SJ15-17", 3)
    self.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: self.instanceId }
    putOnField(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "4: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: self.instanceId }) === null, "4: SJ15-17 がアタック")
    assert(s.players.p2.field.spirits.length === 0, "4: 相手が1体だけでもソウルコアを払って破壊できる")
}

console.log("すべてのチェックに合格しました 🎉（part2361）")
