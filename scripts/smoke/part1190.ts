// smoke パート1190（PROMO14 d0：P14-01〜06・08。処理順の表 docs/design/PROMO14_PLAN_P14.md）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    fireSummonTrigger,
    fireTrigger,
    refreshLevelAsOverrides,
    runTurnStart,
    destroySpirit,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const P01 = "P14-01" // ストーンエイジ・ドラグマン（赤・コスト4）
const P02 = "P14-02" // デスデーモン（紫・コスト5）
const P05 = "P14-05" // 天使プロティエル（黄・コスト3）
const P06 = "P14-06" // ローラー・ゴレム（青・コスト4）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（アルティメット）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(P01).name === "ストーンエイジ・ドラグマン" && getCard(P01).type === "spirit", "P01はストーンエイジ・ドラグマン")
    assert(getCard(P02).name === "デスデーモン" && getCard(P02).cost === 5, "P02はデスデーモン（コスト5）")
    assert(getCard(P05).name === "天使プロティエル" && getCard(P05).cost === 3, "P05は天使プロティエル（コスト3）")
    assert(getCard(P06).name === "ローラー・ゴレム" && getCard(P06).cost === 4, "P06はローラー・ゴレム（コスト4）")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(VAN).name === "ロクケラトプス" && getCard(VAN).cost === 1, "VANはロクケラトプス（コスト1）")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState) {
    const inst = createInstance(ULT, s.turn, 3)
    s.players.p1.field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. P14-01：アルティメットがいるとかわりにBP5000以下を破壊 ===")
{
    const s = game("p1190-01a")
    const dragman = put(s, "p1", P01, 1)
    putUlt(s)
    const bp4000 = put(s, "p2", VAN, 3) // Lv3 BP4000
    fireTrigger(s, "p1", dragman, "onAttack")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === bp4000.instanceId), "BP4000が破壊される（上限の置き換え）")
    assert(s.players.p2.trashCards.includes(VAN), "破壊された相手スピリットはトラッシュへ")
}
{
    const s = game("p1190-01b")
    const dragman = put(s, "p1", P01, 1)
    const bp4000 = put(s, "p2", VAN, 3) // Lv3 BP4000
    const bp1000 = put(s, "p2", VAN, 1) // Lv1 BP1000
    fireTrigger(s, "p1", dragman, "onAttack")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === bp4000.instanceId), "アルティメットがいなければBP4000は候補外")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === bp1000.instanceId), "BP3000以下のBP1000は破壊される")
}

console.log("=== 2. P14-02：アルティメットがいるとコアは相手のトラッシュへ ===")
{
    const s = game("p1190-02a")
    const deathdemon = put(s, "p1", P02, 1)
    putUlt(s)
    const a = put(s, "p2", VAN, 2)
    const b = put(s, "p2", VAN, 2)
    const trashBefore = s.players.p2.trashCores
    fireSummonTrigger(s, "p1", deathdemon)
    assert(s.players.p2.trashCores === trashBefore + 2, "コスト3以下2体のコア1個ずつが相手のトラッシュへ")
    assert(
        s.players.p2.field.spirits.some((x) => x.instanceId === a.instanceId) &&
            s.players.p2.field.spirits.some((x) => x.instanceId === b.instanceId),
        "コアを1個残して破壊されない",
    )
}
{
    const s = game("p1190-02b")
    const deathdemon = put(s, "p1", P02, 1)
    put(s, "p2", VAN, 2)
    const reserveBefore = s.players.p2.reserve
    const trashBefore = s.players.p2.trashCores
    fireSummonTrigger(s, "p1", deathdemon)
    assert(s.players.p2.reserve === reserveBefore + 1 && s.players.p2.trashCores === trashBefore, "アルティメットがいなければリザーブへ")
}

console.log("=== 3. P14-05：相手に破壊されたらドローし、アルティメットがいれば手札に戻る ===")
{
    const s = game("p1190-05a")
    const protiel = put(s, "p1", P05, 1)
    putUlt(s)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", protiel.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.length === handBefore + 2, "1枚ドローし、このスピリットも手札に戻る")
    assert(s.players.p1.hand.filter((c) => c === P05).length === 1, "プロティエル自身が手札にある")
    assert(s.players.p1.trashCards.length === 0, "トラッシュへは置かれない")
}
{
    const s = game("p1190-05b")
    const protiel = put(s, "p1", P05, 1)
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", protiel.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.hand.length === handBefore + 1, "ドローはする")
    assert(s.players.p1.trashCards.includes(P05), "アルティメットがいなければトラッシュへ")
}

console.log("=== 4. P14-06：【粉砕】持ちが相手に破壊されたら、そのコストと同じ枚数破棄 ===")
{
    const s = game("p1190-06a")
    const golem = put(s, "p1", P06, 1)
    putUlt(s)
    destroySpirit(s, "p1", golem.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p2.deck.length === 36, "コスト4ぶん相手のデッキを4枚破棄")
    assert(s.players.p2.trashCards.filter((c) => c === VAN).length >= 4, "破棄した札は相手のトラッシュへ")
}
{
    const s = game("p1190-06b")
    const golem = put(s, "p1", P06, 1)
    destroySpirit(s, "p1", golem.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p2.deck.length === 40, "アルティメットがいなければ破棄しない")
}

console.log("=== 5. P14-03：アルティメットにコアを置き、赤シンボルがあれば連鎖で破壊 ===")
{
    const s = game("p1190-03a")
    const leaf = put(s, "p1", "P14-03", 1)
    const ult = putUlt(s)
    put(s, "p1", VAN, 1) // 赤シンボル
    const foe = put(s, "p2", VAN, 2) // Lv2 BP3000
    const before = ult.cores
    fireTrigger(s, "p1", leaf, "onAttack")
    assert(ult.cores === before + 1, "ボイドからコア1個がアルティメットへ")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "赤シンボルがあるのでBP4000以下を破壊")
}
{
    const s = game("p1190-03b")
    const leaf = put(s, "p1", "P14-03", 1)
    const foe = put(s, "p2", VAN, 2)
    fireTrigger(s, "p1", leaf, "onAttack")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "赤シンボルが無ければ連鎖しない")
}

console.log("すべてのチェックに合格しました 🎉（part1190）")
