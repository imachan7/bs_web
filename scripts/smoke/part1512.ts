// smoke パート1512（BSC20_24 u03：F3 simultaneous の return{to:"deckBottom", nexus:"only", count}・F4 seimeiCoreCount）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const YOROI = "BSC20-013" // 機巧獣ヨロイファント（白・スピリット・コスト5・Lv2コア2）
const TSUKI = "BSC20-016" // ツキウサギ（黄・スピリット・コスト4・Lv2コア3・【聖命】）
const YURI = "BS07-040" // 百合の妖精ユリィ（黄・スピリット・コスト3・Lv2コア2・【聖命】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const COST6 = "BS01-020" // 翼刃竜スティラノドン（赤・スピリット・コスト6）
const NEX1 = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const NEX2 = "BS01-099" // 百識の谷（赤・ネクサス・コスト4）
const ULT4 = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const ULT5 = "BS24-059" // アルティメット・プテラトマホーク（赤・アルティメット・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(YOROI).name === "機巧獣ヨロイファント" && getCard(YOROI).type === "spirit" && getCard(YOROI).cost === 5, "YOROIは機巧獣ヨロイファント")
    assert(getCard(TSUKI).name === "ツキウサギ" && getCard(TSUKI).type === "spirit" && getCard(TSUKI).cost === 4, "TSUKIはツキウサギ")
    assert(getCard(YURI).name === "百合の妖精ユリィ" && getCard(YURI).type === "spirit", "YURIは百合の妖精ユリィ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(COST6).name === "翼刃竜スティラノドン" && getCard(COST6).cost === 6, "COST6はコスト6")
    assert(getCard(NEX1).name === "燃えさかる戦場" && getCard(NEX1).type === "nexus", "NEX1はネクサス")
    assert(getCard(NEX2).name === "百識の谷" && getCard(NEX2).type === "nexus", "NEX2はネクサス")
    assert(getCard(ULT4).name === "アルティメット・ドラグサウルス" && getCard(ULT4).type === "ultimate" && getCard(ULT4).cost === 4, "ULT4はコスト4アルティメット")
    assert(getCard(ULT5).name === "アルティメット・プテラトマホーク" && getCard(ULT5).type === "ultimate" && getCard(ULT5).cost === 5, "ULT5はコスト5アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, hasSoulCore = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (hasSoulCore) {
        inst.soulCoreOn = true
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    }
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attackUnblocked(s: GameState, attackerId: string): void {
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
}

console.log("=== 1. F3 動く（対話あり）：ソウルコア付き Lv2 ヨロイファントでネクサスとコスト5以下アルティメットを同時選択・同時戻し ===")
{
    const s = game("f3-interactive", true)
    const yoroi = putSpirit(s, "p1", YOROI, 2, true)
    const n1 = putNexus(s, "p2", NEX1, 0)
    const n2 = putNexus(s, "p2", NEX2, 0)
    const u4 = putUltimate(s, "p2", ULT4, 1)
    const u5 = putUltimate(s, "p2", ULT5, 1)
    const c6 = putSpirit(s, "p2", COST6, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: yoroi.instanceId })

    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1つ目：ネクサス選択の PendingChoice が立つ")
    assert(
        s.pendingChoice!.candidates.includes(n1.instanceId) && s.pendingChoice!.candidates.includes(n2.instanceId) && s.pendingChoice!.candidates.length === 2,
        "1つ目の候補は相手ネクサス2つ",
    )
    handleAction(s, "p1", { type: "resolveChoice", instanceId: n2.instanceId })

    assert(s.players.p2.field.nexuses.some((n) => n.instanceId === n2.instanceId), "同時指定：1つ目を選んだ直後はまだネクサスが場から離れていない")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2つ目：手札戻し選択の PendingChoice が立つ")
    assert(
        s.pendingChoice!.candidates.includes(u4.instanceId) &&
            s.pendingChoice!.candidates.includes(u5.instanceId) &&
            !s.pendingChoice!.candidates.includes(c6.instanceId),
        "2つ目の候補はコスト5以下のアルティメット2体で、コスト6は含まれない",
    )
    handleAction(s, "p1", { type: "resolveChoice", instanceId: u5.instanceId })

    assert(s.pendingChoice === null, "両方選び終えて解決が完了する")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === n2.instanceId), "選んだネクサスが場から離れた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === NEX2, "選んだネクサスが相手デッキの一番下に戻った")
    assert(s.players.p2.field.nexuses.some((n) => n.instanceId === n1.instanceId), "選ばなかったネクサスは残る")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === u5.instanceId), "選んだコスト5アルティメットが場から離れた")
    assert(s.players.p2.hand.includes(ULT5), "選んだコスト5アルティメットが相手手札に戻った")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === u4.instanceId), "選ばなかったアルティメットは残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === c6.instanceId), "コスト6スピリットは残る")
}

console.log("=== 2. F3 動かない：ソウルコア無しでは手札戻ししない／Lv1では発揮しない ===")
{
    const s1 = game("f3-no-soul", false)
    const yoroi = putSpirit(s1, "p1", YOROI, 2, false)
    putNexus(s1, "p2", NEX1, 0)
    const u4 = putUltimate(s1, "p2", ULT4, 1)
    s1.phase = "attack"
    handleAction(s1, "p1", { type: "attack", instanceId: yoroi.instanceId })
    assert(s1.players.p2.field.nexuses.length === 0 && s1.players.p2.deck[s1.players.p2.deck.length - 1] === NEX1, "ソウルコア無しでもネクサスはデッキ下へ戻る")
    assert(s1.players.p2.field.ultimates.some((u) => u.instanceId === u4.instanceId), "ソウルコア無しなので手札戻しはしない")

    const s2 = game("f3-lv1", false)
    const yoroiLv1 = putSpirit(s2, "p1", YOROI, 1, true)
    putNexus(s2, "p2", NEX1, 0)
    const u4b = putUltimate(s2, "p2", ULT4, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: yoroiLv1.instanceId })
    assert(s2.players.p2.field.nexuses.length === 1 && s2.players.p2.field.ultimates.some((u) => u.instanceId === u4b.instanceId), "Lv1では効果自体が発揮しない")
}

console.log("=== 3. F4 動く：ソウルコア付き Lv2 ツキウサギの【聖命】でライフにコア2個を置く（他スピリット・2体重複含む） ===")
{
    const s1 = game("f4-self", false)
    const tsuki = putSpirit(s1, "p1", TSUKI, 3, true)
    const lifeBefore = s1.players.p1.life
    attackUnblocked(s1, tsuki.instanceId)
    assert(s1.players.p1.life === lifeBefore + 2, `ソウルコア付きLv2ツキウサギ自身の【聖命】でライフ+2（実際:${s1.players.p1.life - lifeBefore}）`)

    const s2 = game("f4-other-and-dup", false)
    putSpirit(s2, "p1", TSUKI, 3, true)
    putSpirit(s2, "p1", TSUKI, 3, false)
    const yuri = putSpirit(s2, "p1", YURI, 2, false)
    const lifeBefore2 = s2.players.p1.life
    attackUnblocked(s2, yuri.instanceId)
    assert(s2.players.p1.life === lifeBefore2 + 2, `他の自分のスピリットの【聖命】も2個（重複しても2個のまま。実際:${s2.players.p1.life - lifeBefore2}）`)
}

console.log("=== 4. F4 動かない：ソウルコア無し・Lv1・相手ターンでは【聖命】は1個のまま ===")
{
    const s1 = game("f4-no-soul", false)
    const tsuki = putSpirit(s1, "p1", TSUKI, 3, false)
    const lifeBefore = s1.players.p1.life
    attackUnblocked(s1, tsuki.instanceId)
    assert(s1.players.p1.life === lifeBefore + 1, `ソウルコア無しでは【聖命】+1（実際:${s1.players.p1.life - lifeBefore}）`)

    const s2 = game("f4-lv1", false)
    const tsukiLv1 = putSpirit(s2, "p1", TSUKI, 1, true)
    const lifeBefore2 = s2.players.p1.life
    attackUnblocked(s2, tsukiLv1.instanceId)
    assert(s2.players.p1.life === lifeBefore2 + 1, `Lv1では【聖命】+1（実際:${s2.players.p1.life - lifeBefore2}）`)

    const s3 = game("f4-opp-turn", false)
    const tsukiOpp = putSpirit(s3, "p1", TSUKI, 3, true)
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    const lifeBefore3 = s3.players.p1.life
    resolveAction(s3, "p1", tsukiOpp, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s3.players.p1.life === lifeBefore3 + 1, `相手ターンでは【聖命】+1（実際:${s3.players.p1.life - lifeBefore3}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1512）")
