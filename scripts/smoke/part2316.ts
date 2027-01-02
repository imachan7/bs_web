// smoke パート2316（超煌臨編の残り6枚。docs/design/REST_PARTS_gw8.md）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    endTurn,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    giveTimedToPlayer,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { COST_PAYMENT, settleDerived } from "../../server/src/logic/derivedSettle"
import { swapCardWithFieldSpirit } from "../../server/src/logic/handSwap"
import { summonFreeFromHandIndex, summonFreeFromTrashIndex } from "../../server/src/logic/summon"
import { opponentDeckMillBonus } from "../../server/src/logic/deckMillBonus"
import { costRemovalAllowedOn } from "../../shared/rules/coreGate"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1）
const S2 = "BS40-001" // ディノラゴン（赤・コスト1）

console.log("=== 前提: カードの機械確認 ===")
for (const [id, name] of [
    ["BS50-RV011", "タービュランス"], ["BS51-CP01", "裁きの神剣リ・ジェネシス"], ["BS51-CP06", "蒼海の大剣メイルシュトロム"],
    ["CB10-053", "パワーダイザー ダイザーモード"], ["CB12-014", "ホースオルフェノク 激情態"], ["CB12-CP03", "変身!! 仮面ライダーゼロワン"],
    ["BS01-098", "燃えさかる戦場"], ["BS14-042", "鉄の機人モージ"], [VAN, "ロクケラトプス"], [S2, "ディノラゴン"], ["BS31-026", "ウズラッキー"], ["BS20-050", "トライデントのデータス"], ["GX26", "ギャラクシーバースト"],
    ["CB09-047", "仮面ライダーフォーゼ ベースステイツ ［2］"], ["CB09-049", "仮面ライダーフォーゼ エレキステイツ"], ["CB09-066", "ランチャーモジュール"],
    ["CB09-CP02", "変身!! 仮面ライダーフォーゼ"], ["BS44-X09", "創界神アルテミス"], ["BS17-007", "ヴァジュランガ"], ["BS01-043", "ドラキュリウス"],
    ["SD06-001", "オードラン"], ["BS10-028", "マタンゴル"], ["BS36-019", "フローライト・ドラゴン"], ["BS01-116", "オフェンシブオーラ"], ["BS51-066", "古代想機ヌム"], ["X13-12", "裁きの神剣リ・ジェネシス"], ["CB06-041", "ゲムデウスバグスター"], ["P15-19", "スピリットサンタ"], ["BS43-071", "選ばれし探索者アレックス"],
] as const) assert((getCard(id).deckName ?? getCard(id).name) === name, `${id}は${name}`)

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const f = s.players[pid].field
    ;(getCard(cardId).type === "nexus" ? (getCard(cardId).nexusKind === "grandwalker" ? f.grandwalkers : f.nexuses) : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const onField = (s: GameState, pid: PlayerId, id: string) => [...s.players[pid].field.spirits, ...s.players[pid].field.combinedBraves].some((i) => i.cardId === id)
const attackStep = (s: GameState) => { s.phase = "attack" }
// p1 がアタックして、p1 にフラッシュの優先権がある状態にする
function flashFor(s: GameState, attacker = put(s, "p1", VAN)) {
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    answerAll(s)
    handleAction(s, "p2", { type: "pass" })
}
const answerOne = (s: GameState) => {
    const c = s.pendingChoice
    if (c === null) return
    handleAction(s, c.pid, {
        type: "resolveChoice",
        ...(c.kind === "option" ? { option: c.options![0]! } : c.kind === "card" ? { cardIndex: c.cardIndices![0]! } : { targetInstanceId: c.candidates[0]! }),
    })
}
const answerAll = (s: GameState) => {
    for (let n = 0; s.pendingChoice && n < 30; n++) answerOne(s)
}

console.log("=== CP01: 召喚の追加コスト＝手札のスピリット1枚を除外 ===")
{
    const s = game("cp01a")
    const p = s.players.p1
    p.hand = ["BS51-CP01", VAN]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "手札のスピリットを除外して召喚できる")
    assert(onField(s, "p1", "BS51-CP01") && p.excludedCards.includes(VAN) && !p.trashCards.includes(VAN) && p.hand.length === 0, "除外された（破棄ではない）")
}
{
    const s = game("cp01b")
    s.players.p1.hand = ["BS51-CP01", "BS01-116"]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null && !onField(s, "p1", "BS51-CP01"), "手札にスピリットが無ければ召喚できない")
}
{
    const s = game("cp01c")
    const p = s.players.p1
    p.hand = ["BS51-CP01", VAN, S2]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, extraDiscardHandIndices: [1] }) === null && p.excludedCards.join() === VAN && p.hand.join() === S2, "どれを除外するかは指定できる")
}
{
    const s = game("cp01t")
    const p = s.players.p1
    p.tegamoto = ["BS51-CP01"]
    p.hand = []
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true }) !== null && p.tegamoto.length === 1, "手元からの召喚も除外できなければ不可")
}
{
    const s = game("cp01e", true)
    const p = s.players.p1
    p.hand = ["BS51-CP01", VAN, S2]
    summonFreeFromHandIndex(s, "p1", "テスト", 0, undefined, { braveChoice: "spirit" })
    assert(s.pendingChoice?.cardZone === "hand" && s.pendingChoice.cardIndices!.join() === "1,2", "効果による召喚：除外する手札を選ばせる")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 2 })
    answerAll(s) // 置くコアの数
    assert(onField(s, "p1", "BS51-CP01") && p.excludedCards.join() === S2 && p.hand.join() === VAN, "効果による召喚：選んだカードを除外して召喚")
}
{
    const s = game("cp01f", true)
    s.players.p1.hand = ["BS51-CP01"]
    summonFreeFromHandIndex(s, "p1", "テスト", 0, undefined, { braveChoice: "spirit" })
    assert(!s.pendingChoice && !onField(s, "p1", "BS51-CP01") && s.players.p1.hand.length === 1, "効果による召喚：スピリットが無ければ召喚されない")
}
{
    const s = game("cp01g", true)
    const p = s.players.p1
    p.trashCards = ["BS51-CP01"]
    p.hand = [VAN, S2]
    summonFreeFromTrashIndex(s, "p1", "テスト", 0, { braveChoice: "spirit" })
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", "BS51-CP01") && p.excludedCards.join() === VAN && p.hand.join() === S2, "トラッシュからの効果召喚でも除外する")
}
{
    const s = game("cp01h")
    s.players.p1.hand = ["BS51-CP01"]
    const gw = put(s, "p2", "BS44-X09", 5)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP01-e2" }) === null, "アクセルは除外なしで使える")
    answerAll(s)
    assert(gw.cores === 2 && s.players.p1.tegamoto.includes("BS51-CP01"), "相手の創界神ネクサスのコア3個をボイドに置き、手元へ")
}

console.log("=== CP06: デッキ破棄/除外の枚数+1 ===")
{
    const s = game("cp06")
    const p = s.players.p1
    p.hand = ["BS51-CP06", "BS51-CP06"]
    const atk = put(s, "p1", "BS20-050", 1)
    const bonus = () => opponentDeckMillBonus(s, "p1", "spirit", { inst: atk })
    assert(bonus() === 0, "使う前は0")
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP06-e1" })
    answerAll(s)
    assert(bonus() === 1 && p.tegamoto.includes("BS51-CP06"), "自分のスピリットは+1し、手元へ")
    assert(opponentDeckMillBonus(s, "p1", "magic", { cardId: "BS01-116" }) === 0, "スピリット以外の効果には乗らない（Q25601）")
    const other = put(s, "p2", VAN)
    assert(opponentDeckMillBonus(s, "p2", "spirit", { inst: other }) === 0, "相手のスピリットには乗らない")
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP06-e1" })
    answerAll(s)
    assert(bonus() === 2, "2枚使うと+2（重複する）")
    giveTimedToPlayer(s, "p1", { type: "playerRule", rule: { type: "deckMillToExclude", sourceFilter: { cardType: "spirit", family: ["闘神"] } } }, "turn")
    assert(bonus() === 2, "デッキ除外効果に変わっても+2（alsoExclude）")
    const before = s.players.p2.deck.length
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    assert(before - s.players.p2.deck.length === 3, `粉砕Lv1の1枚＋2枚（実際 ${before - s.players.p2.deck.length}）`)
    s.battle = null
    endTurn(s)
    assert(opponentDeckMillBonus(s, "p1", "spirit", { inst: atk }) === 0, "次のターンには残らない")
}
{
    // 最初から「相手のデッキを除外する」効果（トリトーンの召喚時2枚）にも+1する
    const s = game("cp06-exclude")
    const p = s.players.p1
    const triton = put(s, "p1", "BS48-X06", 1)
    const exclude = (): number => {
        const before = s.players.p2.excludedCards.length
        fireTrigger(s, "p1", triton, "onSummon")
        answerAll(s)
        return s.players.p2.excludedCards.length - before
    }
    assert(exclude() === 2, "使う前は2枚")
    p.hand = ["BS51-CP06"]
    handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS51-CP06-e1" })
    answerAll(s)
    assert(exclude() === 3, "除外効果も+1")
    const before = s.players.p2.excludedCards.length
    resolveAction(s, "p1", null, { type: "moveCards", side: "opponent", from: "deck", dest: "excluded", count: 2 }, undefined, ["blue"], "magic")
    assert(s.players.p2.excludedCards.length - before === 2, "スピリット以外の除外効果には乗らない")
}
console.log("=== 煌臨元からの召喚（BS40-091）でも、CB06-041 の除外13枚を選んで払う ===")
{
    const s = game("cb06-041-origin")
    s.interactiveTargets = true
    const p = s.players.p1
    const host = put(s, "p1", VAN, 1)
    host.kourinOrigins = ["CB06-041"]
    p.trashCards = [...Array.from({ length: 13 }, () => VAN), "BS48-X06"]
    p.hand = ["BS40-091"]
    s.phase = "main"
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    let asked = false
    for (let i = 0; i < 30 && s.pendingChoice !== null; i++) {
        const c = s.pendingChoice
        if (c.cardIndices !== undefined && c.cardZone === "trash") {
            asked = true
            const pick = c.cardIndices.find((k) => s.players.p1.trashCards[k] === "BS48-X06") ?? c.cardIndices[0]!
            handleAction(s, c.pid, { type: "resolveChoice", cardIndex: pick })
        } else answerOne(s)
    }
    assert(asked, "除外するカードを選ばせる")
    assert(p.field.spirits.some((x) => x.cardId === "CB06-041"), "召喚した")
    assert(p.excludedCards.length === 13 && p.excludedCards.includes("BS48-X06"), "選んだカードを含む13枚を除外")
}
{
    const s = game("cp06k")
    const p = s.players.p1
    const host = put(s, "p1", "BS17-007", 1)
    p.hand = ["BS51-CP06"]
    p.hand.push(VAN)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "コスト5以上に合体できる")
    assert(getCard("BS51-CP06").effects.some((e) => e.kind === "keyword" && e.keyword === "kyoshu" && e.count === 2 && e.whileCombined === true), "合体中の【強襲：2】")
    put(s, "p1", "BS01-098", 0)
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    answerAll(s)
    assert(!host.isRested, "【強襲】でネクサスを疲労させて回復する")
}

console.log("=== CB12-014 ===")
for (const [host, ok] of [["BS17-007", true], ["BS01-043", true], ["SD06-001", false], ["BS10-028", false]] as const) {
    const s = game(`cb014k-${host}`)
    s.players.p1.hand = ["CB12-014"]
    enableSoulCore(s)
    const h = put(s, "p1", host, 1)
    flashFor(s)
    const r = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: h.instanceId })
    assert((r === null) === ok, `煌臨 ${host} は ${ok ? "できる" : "できない"}（${r}）`)
}
{
    const s = game("cb014a", true)
    const me = put(s, "p1", "CB12-014", 4)
    const gw = put(s, "p2", "BS44-X09", 4)
    const one = put(s, "p2", VAN)
    const two = put(s, "p2", "BS36-019", 1)
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(gw.cores === 2, `創界神のコア2個をボイドに置いた（${gw.cores}）`)
    assert(!me.isRested, "そうしたとき回復する")
    assert(!s.players.p2.field.spirits.includes(one) && s.players.p2.field.spirits.includes(two), "シンボル1つのスピリットだけ破壊（2つは残る）")
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "symbolAdd" && c.color === "purple")), "破壊したので紫シンボル追加")
    s.battle = null
    put(s, "p2", "BS36-019", 1)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(gw.cores === 0 && me.isRested, "2回目：コアは取り除けるが、ターンに1回なので回復しない（Q14049）")
}
{
    const s = game("cb014b", true)
    const me = put(s, "p1", "CB12-014", 4)
    const gw = put(s, "p2", "BS44-X09", 1)
    put(s, "p2", "BS36-019")
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s)
    assert(gw.cores === 1 && me.isRested, "1個しか無ければ置けず、回復しない")
    assert(!s.timedEffects.some((t) => t.content.some((c) => c.type === "symbolAdd")), "破壊していないのでシンボル追加なし")
}
{
    // 《煌臨》時も同じ節が働く。Q14049（同じスピリットに別のカードが《煌臨》しても再発しない）は未実装＝kourin.ts が使用済み記録を消す
    const s = game("cb014c", true)
    const p = s.players.p1
    enableSoulCore(s)
    const host = put(s, "p1", "BS17-007", 4)
    const gw = put(s, "p2", "BS44-X09", 4)
    p.hand = ["CB12-014"]
    flashFor(s)
    host.isRested = true
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨")
    answerAll(s)
    const me = s.players.p1.field.spirits.find((i) => i.cardId === "CB12-014")!
    assert(gw.cores === 2 && !me.isRested, "煌臨時にコアを取り除いて回復")
}

console.log("=== CB12-CP03 ===")
{
    const s = game("cp03a", true)
    const nx = put(s, "p1", "CB12-CP03", 5)
    const enemy = put(s, "p2", VAN, 3)
    flashFor(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: nx.instanceId, effectId: "CB12-CP03-e1" }) === null, "神技を起動できる")
    answerAll(s)
    assert(nx.cores === 2 && enemy.isRested && enemy.heavyRested === true, "コア3個をボイドに置いて重疲労")
}
{
    const s = game("cp03b")
    put(s, "p1", "CB12-CP03", 5)
    const rested = put(s, "p2", VAN, 3)
    const standing = put(s, "p2", S2, 3)
    const green = put(s, "p2", "BS10-028", 3)
    rested.isRested = true
    green.isRested = true
    attackStep(s)
    const n = (i: typeof rested) => costRemovalAllowedOn(s, "p2", i)
    assert(n(rested) === 0, `疲労状態の相手スピリットは取り除けない（${n(rested)}）`)
    assert(n(standing) === 3 && n(green) === 0, "回復状態は取り除ける／緑の装甲なしは止まる")
    const armored = put(s, "p2", "BS14-042", 3)
    armored.isRested = true
    assert(n(armored) === 3, "【重装甲：緑】は取り除ける（Q23834）")
    s.players.p2.soulCore = { zone: "instance", instanceId: rested.instanceId }
    assert(n(rested) === 1, "[ソウルコア]は取り除ける")
    s.players.p2.soulCore = null
    s.turnPlayer = "p2"
    assert(n(rested) === 3, "自分のアタックステップでなければ止めない")
    s.turnPlayer = "p1"
    s.phase = "main"
    assert(n(rested) === 3, "アタックステップ以外は止めない")
}
{
    const s = game("cp03c")
    const nx = put(s, "p1", "CB12-CP03", 4)
    const rested = put(s, "p2", VAN, 3)
    rested.isRested = true
    attackStep(s)
    assert(costRemovalAllowedOn(s, "p2", rested) === 3, "Lv1（コア4）では働かない")
    void nx
}

for (const [rest, ok] of [[true, false], [false, true]] as const) {
    // 実際の支払い操作：相手がフラッシュでマジックのコストをスピリットのコアから払う
    const s = game(`cp03d-${rest}`)
    put(s, "p1", "CB12-CP03", 5)
    const payer = put(s, "p2", VAN, 5)
    payer.isRested = rest
    const atk = put(s, "p1", VAN)
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    s.players.p2.hand = ["BS01-116"]
    const r = handleAction(s, "p2", { type: "castMagic", handIndex: 0, paySources: [{ instanceId: payer.instanceId, count: 1 }] })
    assert((r === null) === ok, `${rest ? "疲労" : "回復"}状態のスピリットのコアで支払うと${ok ? "通る" : "通らない"}（${r}）`)
}

console.log("=== CB10-053 ===")
for (const [host, ok] of [["CB09-047", true], [VAN, false]] as const) {
    const s = game(`cb053a-${host}`)
    s.players.p1.hand = [host, "CB10-053"]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", "CB10-053") === ok, `${host} の召喚で無償召喚${ok ? "できる" : "できない"}`)
}
{
    const s = game("cb053b", true)
    const p = s.players.p1
    const t = put(s, "p1", "CB09-047", 1)
    const enemy = put(s, "p2", VAN)
    p.hand = ["CB10-053"]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(t.cores === 2 && !s.players.p2.field.spirits.includes(enemy) && s.players.p2.hand.includes(VAN), "フォーゼにコア+1し、相手のスピリットを手札に戻す")
}
{
    const s = game("cb053c", true)
    const p = s.players.p1
    const gw = put(s, "p1", "CB09-CP02", 0)
    const enemy = put(s, "p2", VAN)
    p.hand = ["CB10-053"]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    for (let n = 0; s.pendingChoice && n < 6; n++) {
        const c = s.pendingChoice
        handleAction(s, "p1", { type: "resolveChoice", ...(c.options?.length ? { option: c.options.find((o) => o.includes("創界神")) ?? c.options[0]! } : { targetInstanceId: c.candidates[0]! }) })
    }
    assert(gw.cores >= 1 && !s.players.p2.field.spirits.includes(enemy), "創界神ネクサスに置いても手札に戻す")
}
{
    const s = game("cb053d", true)
    const enemy = put(s, "p2", VAN)
    s.players.p1.hand = ["CB10-053"]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p2.field.spirits.includes(enemy), "置く先が無ければ手札に戻さない")
}
{
    const s = game("cb053e", true)
    const p = s.players.p1
    const me = put(s, "p1", "CB10-053", 2)
    p.hand = ["CB09-066"]
    flashFor(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB10-053-e3" }) === null, "Lv2の起動")
    answerAll(s)
    assert(onField(s, "p1", "CB09-066") && p.hand.includes("CB10-053") && !onField(s, "p1", "CB10-053"), "自身を手札に戻しモジュールを召喚")
}
for (const [cardId, ok] of [["CB09-047", true], [VAN, false]] as const) {
    const s = game(`cb053f-${cardId}`)
    const old = put(s, "p1", S2)
    s.players.p1.hand = [cardId, "CB10-053"]
    swapCardWithFieldSpirit(s, "p1", cardId, old, "keep", "hand", "hand")
    settleDerived(s, COST_PAYMENT)
    answerAll(s)
    assert(onField(s, "p1", "CB10-053") === ok, `手札から ${cardId} に入れ替わったとき無償召喚${ok ? "できる" : "できない"}`)
}

console.log("=== RV011 ===")
for (const [atkId, ok] of [["BS31-026", true], [VAN, false]] as const) {
    const s = game(`rv011-${atkId}`)
    const p1 = s.players.p1
    const p2 = s.players.p2
    p1.hand = ["BS50-RV011"]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "メインで使える")
    answerAll(s)
    const atk = put(s, "p1", atkId, 1) // 使った後に出たスピリットにも付く
    p2.burst = "GX26"
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    answerAll(s)
    assert(p2.burst === null && (p2.hand.length < 7) === ok, `${atkId}：バーストは発動するが効果は${ok ? "出ない" : "出る"}（手札${p2.hand.length}）`)
}
{
    const s = game("rv011f")
    const me = put(s, "p1", VAN, 1)
    s.players.p1.hand = ["BS50-RV011"]
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0 }) === null, "フラッシュで使える")
    answerAll(s)
    assert(s.timedEffects.some((t) => t.content.some((c) => c.type === "bp" && c.amount === 2000)), "BP+2000")
}

console.log("=== 召喚の追加コスト（手札・トラッシュ）は効果による召喚の経路でも選ばせて払う ===")
// 手札のコストを聞かれるまで答えを進める
function answerUntilHandCost(s: GameState): boolean {
    for (let n = 0; s.pendingChoice && n < 30; n++) {
        const c = s.pendingChoice
        if (c.kind === "card" && c.cardZone === "hand") return true
        handleAction(s, c.pid, {
            type: "resolveChoice",
            ...(c.kind === "option" ? { option: c.options![0]! } : c.kind === "card" ? { cardIndex: c.cardIndices![0]! } : { targetInstanceId: c.candidates[0]! }),
        })
    }
    return false
}
const pickHand = (s: GameState, cardId: string) =>
    handleAction(s, s.pendingChoice!.pid, { type: "resolveChoice", cardIndex: s.players.p1.hand.indexOf(cardId) })

// 公開からの召喚（BS51-066 ヌム）。CP01 は除外、X13-12 は破棄
for (const [cardId, zone] of [["BS51-CP01", "excludedCards"], ["X13-12", "trashCards"]] as const) {
    for (const pick of [VAN, S2]) {
        const s = game(`reveal-${cardId}-${pick}`, true)
        const p = s.players.p1
        p.hand = ["BS51-066", VAN, S2]
        p.deck.unshift(cardId)
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "ヌムを召喚")
        assert(answerUntilHandCost(s), `${cardId}：公開からの召喚で払う手札を聞く`)
        assert(!onField(s, "p1", cardId), "聞いている間はまだ出ていない")
        assert(pickHand(s, pick) === null, "手札を選ぶ")
        answerAll(s)
        assert(onField(s, "p1", cardId) && p[zone].length === 1 && p[zone][0] === pick && p.hand.length === 1, `${cardId}：選んだ${pick}が${zone}へ`)
    }
    const s = game(`reveal-none-${cardId}`, true)
    s.players.p1.hand = ["BS51-066"]
    s.players.p1.deck.unshift(cardId)
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(!onField(s, "p1", cardId), `${cardId}：手札にスピリットが無ければ公開から出ない`)
}

// X13-12 を手札から効果で召喚
for (const [hand, ok] of [[["X13-12", S2], true], [["X13-12"], false]] as const) {
    const s = game(`x13-12-${ok}`)
    const p = s.players.p1
    p.hand = [...hand]
    summonFreeFromHandIndex(s, "p1", "テスト", 0)
    assert(onField(s, "p1", "X13-12") === ok && p.trashCards.includes(S2) === ok, `X13-12の効果召喚：手札にスピリットが${ok ? "あれば破棄して出る" : "無ければ出ない"}`)
}

// CB06-041：両者公開（P15-19 スピリットサンタ）
for (const [n, ok] of [[13, true], [12, false]] as const) {
    const s = game(`cb06-041-${n}`, true)
    const p = s.players.p1
    const santa = put(s, "p1", "P15-19")
    enableSoulCore(s)
    p.soulCore = { zone: "instance", instanceId: santa.instanceId }
    santa.soulCoreOn = true
    santa.cores = 2
    p.trashCards = Array.from({ length: n }, () => VAN)
    p.deck.unshift("CB06-041")
    attackStep(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: santa.instanceId }) === null, "アタック")
    answerAll(s)
    assert(onField(s, "p1", "CB06-041") === ok && p.excludedCards.length === (ok ? 13 : 0), `CB06-041：トラッシュ${n}枚なら両者公開から${ok ? "13枚除外して出る" : "出ない"}`)
}

// Q13917：コアすべてを召喚先へ置いて消滅しても、手札に戻る
{
    const s = game("q13917", true)
    const p = s.players.p1
    const me = put(s, "p1", "CB10-053", 2)
    p.reserve = 0
    p.hand = ["CB09-066"]
    flashFor(s)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB10-053-e3" }) === null, "Lv2の起動")
    answerAll(s)
    assert(p.hand.includes("CB10-053") && !p.trashCards.includes("CB10-053"), "消滅してもトラッシュへ行かず手札に戻る")
}

// Q25679：「セットしているこのカードは相手の効果を受けない」バーストも効果は出ない
{
    const s = game("q25679")
    const p1 = s.players.p1
    const p2 = s.players.p2
    p1.hand = ["BS50-RV011"]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    answerAll(s)
    const atk = put(s, "p1", "BS31-026", 1)
    p2.burst = "BS43-071"
    attackStep(s)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    answerAll(s)
    assert(p2.burst === null && !onField(s, "p2", "BS43-071") && p2.trashCards.includes("BS43-071"), "アレックスは発動してもトラッシュへ置かれる")
}

console.log("すべてのチェックに合格しました 🎉（partN）".replace("partN", "part2316"))
