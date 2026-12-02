// smoke パート1139（BS24 赤：002-1 いる間／003-1 BP絞り込みバースト抑止／005-2・005-3 連鎖／009-1 かわりに／010-1 コスト置換／010-3 シンボル追加。docs/design/BS24_PLAN_red.md）
import {
    act,
    answerCoreLevel,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    fireSummonTrigger,
    getCard,
    giveBp,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance } from "../../server/src/type"
import type { GameState, PlayerId } from "./helpers"

const BAZI = "BS24-002" // バジリアックス（赤・コスト1）
const KING = "BS24-003" // 拳獣キングルー（赤・コスト2）
const AROKA = "BS24-005" // アロカノンサウルス（赤・コスト3）
const GAND = "BS24-009" // フレイム・ガンドラグナー（赤・コスト7）
const BLADE = "BS24-010" // リューマン・ブレイド（赤・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN1 = "BS01-051" // フライングミラージュ（緑・コスト1・バニラ）
const GREEN2 = "BS01-054" // ショックイーター（緑・コスト2・バニラ・BP3000）
const ULT = "SD19-010" // アルティメット・マ・グー（赤・アルティメット）
const BURST = "BS17-022" // ターザニア・グレート（【相手による自分のスピリット破壊後】召喚バースト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BAZI).name === "バジリアックス" && getCard(BAZI).type === "spirit", "BAZIはバジリアックス")
    assert(getCard(KING).name === "拳獣キングルー" && getCard(KING).type === "spirit", "KINGは拳獣キングルー")
    assert(getCard(AROKA).name === "アロカノンサウルス" && getCard(AROKA).type === "spirit", "AROKAはアロカノンサウルス")
    assert(getCard(GAND).name === "フレイム・ガンドラグナー" && getCard(GAND).type === "spirit", "GANDはフレイム・ガンドラグナー")
    assert(getCard(BLADE).name === "リューマン・ブレイド" && getCard(BLADE).type === "spirit", "BLADEはリューマン・ブレイド")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT).name === "アルティメット・マ・グー", "ULTはアルティメット")
    assert(getCard(BURST).name === "ターザニア・グレート", "BURSTはターザニア・グレート")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(GREEN1).colors.includes("green") && getCard(GREEN2).colors.includes("green"), "GREENは緑スピリット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cores = 3): CardInstance {
    const inst = createInstance(ULT, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 002-1 自分のアルティメットがいる間、アタック時BP+4000 ===")
{
    // 動く：アルティメットがいてアタック → 1000+2000+2000
    const s = game("002a")
    const me = put(s, "p1", BAZI, 1)
    putUlt(s, "p1")
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(effectiveBp(s, "p1", me) === 5000, `アルティメットがいる間はBP+4000（実際: ${effectiveBp(s, "p1", me)}）`)
    takeLifeAndResolve(s, "p2")
}
{
    // 動かない：アルティメットがいなければ +2000 だけ
    const s = game("002b")
    const me = put(s, "p1", BAZI, 1)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(effectiveBp(s, "p1", me) === 3000, `アルティメットがいなければBP+2000（実際: ${effectiveBp(s, "p1", me)}）`)
    takeLifeAndResolve(s, "p2")
}

console.log("=== 2. 003-1 BP5000以下の破壊では【相手による自分のスピリット破壊後】バーストなし ===")
{
    // 動く：BP1000の相手スピリットを破壊 → 相手のバーストは発動できない（セットされたまま）
    const s = game("003a")
    put(s, "p1", KING, 1)
    const victim = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", BURST)
    destroySpirit(s, "p2", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p2.burst === BURST, "BP5000以下の破壊では相手のバーストは発動できない")
    assert(s.players.p2.field.spirits.length === 0, "破壊自体は成立している")
}
{
    // 動く（お互い）：キングルーの持ち主自身のバーストも発動できない
    const s = game("003b")
    put(s, "p1", KING, 1)
    const mine = put(s, "p1", VANILLA, 1)
    placeBurst(s, "p1", BURST)
    destroySpirit(s, "p1", mine.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.burst === BURST, "お互いが発動できないので、自分のバーストも発動できない")
}
{
    // 動かない：BP6000の破壊では発動できる（ターザニア・グレートが召喚される）
    const s = game("003c")
    put(s, "p1", KING, 1)
    const victim = put(s, "p2", VANILLA, 1)
    giveBp(s, victim, 5000) // BP1000+5000=6000
    placeBurst(s, "p2", BURST)
    destroySpirit(s, "p2", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    answerCoreLevel(s, "p2")
    assert(s.players.p2.burst === null, "BP6000の破壊ではバーストが発動できる")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === BURST), "バーストのスピリットが召喚されている")
}

console.log("=== 3. 005-2/005-3 連鎖：緑シンボルの数で疲労とコア置きが段階的に発揮 ===")
{
    // 動く：緑シンボル2つ → 疲労とボイドからコア1個の両方
    const s = game("005a")
    const aroka = put(s, "p1", AROKA, 1)
    put(s, "p1", GREEN1, 1)
    put(s, "p1", GREEN1, 1)
    const foe = put(s, "p2", GREEN2, 1) // BP3000：005-1（BP2000以下）は不発
    fireSummonTrigger(s, "p1", aroka)
    assert(foe.isRested === true, "緑シンボル1つ以上で相手の合体していないスピリットを疲労させる")
    assert(aroka.cores === 2, "緑シンボル2つでボイドからコア1個を自分の赤のスピリットに置く")
}
{
    // 動かない（005-3 の段）：緑シンボル1つ → 疲労だけ
    const s = game("005b")
    const aroka = put(s, "p1", AROKA, 1)
    put(s, "p1", GREEN1, 1)
    const foe = put(s, "p2", GREEN2, 1)
    fireSummonTrigger(s, "p1", aroka)
    assert(foe.isRested === true, "緑シンボル1つでも疲労は発揮する")
    assert(aroka.cores === 1, "緑シンボル1つではコアは置けない")
}
{
    // 動かない（005-2 の段）：緑シンボル0 → 連鎖なし
    const s = game("005c")
    const aroka = put(s, "p1", AROKA, 1)
    const foe = put(s, "p2", GREEN2, 1)
    fireSummonTrigger(s, "p1", aroka)
    assert(foe.isRested === false, "緑シンボルがなければ連鎖は発揮しない")
    assert(aroka.cores === 1, "緑シンボルがなければコアも置かない")
}

console.log("=== 4. 009-1 自分のアルティメットがいるとき、かわりにBP12000以下を破壊 ===")
{
    // 動く：アルティメットがいてBP10000の相手を破壊
    const s = game("009a")
    const gand = put(s, "p1", GAND, 1)
    putUlt(s, "p1")
    const foe = put(s, "p2", BLADE, 5) // Lv3・BP10000
    fireSummonTrigger(s, "p1", gand)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "アルティメットがいるときはBP12000以下を破壊する")
}
{
    // 動かない：アルティメットがいなければBP10000は破壊されない
    const s = game("009b")
    const gand = put(s, "p1", GAND, 1)
    const foe = put(s, "p2", BLADE, 5)
    fireSummonTrigger(s, "p1", gand)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "アルティメットがいなければBP10000は対象外")
}

console.log("=== 5. 010-1 自分のアルティメットがいる間、手札のこのカードをコスト5にする ===")
{
    // 動く：アルティメットがいてコスト5
    const s = game("010a")
    putUlt(s, "p1")
    assert(effectiveCost(s, "p1", getCard(BLADE)) === 5, "アルティメットがいる間はコスト5")
}
{
    // 動かない：アルティメットがいなければコスト8
    const s = game("010b")
    assert(effectiveCost(s, "p1", getCard(BLADE)) === 8, "アルティメットがいなければコスト8")
}

console.log("=== 6. 010-3 Lv3アタック時：赤シンボル1つを追加し、シンボル数×BP+5000 ===")
{
    // 動く：Lv3でアタック → シンボル2つでBP+10000
    const s = game("010c")
    const me = put(s, "p1", BLADE, 5) // Lv3・BP10000
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(effectiveBp(s, "p1", me) === 20000, `追加した分も数えてBP+10000（実際: ${effectiveBp(s, "p1", me)}）`)
    takeLifeAndResolve(s, "p2")
}
{
    // 動かない：Lv2では発揮しない
    const s = game("010d")
    const me = put(s, "p1", BLADE, 3) // Lv2・BP7000
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(effectiveBp(s, "p1", me) === 7000, `Lv2ではBPもシンボルも変わらない（実際: ${effectiveBp(s, "p1", me)}）`)
    takeLifeAndResolve(s, "p2")
}

console.log("すべてのチェックに合格しました 🎉（part1169）")
