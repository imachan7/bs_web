// smoke パート2335（BS51-10thX04：《超煌臨》・REST_PARTS_gw10.md）
import {
    assert,
    createGame,
    getCard,
    handleAction,
    putOnField,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { kourinCheck } from "../../shared/rules/kourin"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { soulCoreOnInstance } from "../../server/src/logic/soulCore"

const GRAN_SAGITT = "BS51-10thX04" // 超龍騎神グラン・サジット・ノヴァ
const SAGITT_X = "BS50-10thX01" // 光龍騎神サジット・アポロドラゴンX（系統：光導）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GRAN_SAGITT).name === "超龍騎神グラン・サジット・ノヴァ" && getCard(GRAN_SAGITT).type === "spirit", "GRAN_SAGITTはBS51-10thX04")
    assert(getCard(SAGITT_X).name === "光龍騎神サジット・アポロドラゴンX" && getCard(SAGITT_X).family.includes("光導"), "SAGITT_Xは光導")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.isFlashTiming = true
    s.players.p1.reserve = 5
    s.players.p2.reserve = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. トラッシュの[ソウルコア]を重ねない「光導」スピリットに置いて《超煌臨》できる＆手札ボタン名は「超煌臨」 ===")
{
    const s = game("super-kourin-trash")
    const host = putOnField(s, "p1", VANILLA, 2)
    host.kourinOrigins = [VANILLA] // 煌臨中
    const dest = putOnField(s, "p1", SAGITT_X, 1) // 重ねる先とは別の光導スピリット
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [GRAN_SAGITT]

    const opts = handUsageOptions(s, "p1", 0)
    const kOpt = opts.find((o) => o.kind === "kourin")
    assert(kOpt !== undefined && kOpt.label === "超煌臨" && kOpt.usable, "手札のボタン名が「超煌臨」で使える")

    const destCoresBefore = dest.cores
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(host.cardId === GRAN_SAGITT, "煌臨中のスピリットに超龍騎神グラン・サジット・ノヴァが重なった")
    assert(soulCoreOnInstance(s.players.p1, dest.instanceId), "トラッシュの[ソウルコア]が光導スピリットに置かれた")
    assert(dest.cores === destCoresBefore + 1, "置き先スピリットのコアが1個増えた")
    assert(s.players.p1.trashCores === 0, "トラッシュのコアが1個減った")
}

console.log("=== 2. [ソウルコア]がライフ・フィールドにあると《超煌臨》できない ===")
{
    const s = game("super-kourin-bad-soul")
    const host = putOnField(s, "p1", VANILLA, 2)
    host.kourinOrigins = [VANILLA]
    const dest = putOnField(s, "p1", SAGITT_X, 1)
    s.players.p1.hand = [GRAN_SAGITT]

    s.players.p1.soulCore = { zone: "life" }
    assert(typeof kourinCheck(s, "p1", 0) === "string", "ライフに[ソウルコア]があると《超煌臨》できない")

    s.players.p1.soulCore = { zone: "instance", instanceId: dest.instanceId }
    assert(typeof kourinCheck(s, "p1", 0) === "string", "フィールドに[ソウルコア]があると《超煌臨》できない")
}

console.log("=== 3. 重ねる先が煌臨中でないと《超煌臨》できない ===")
{
    const s = game("super-kourin-not-kourin")
    putOnField(s, "p1", SAGITT_X, 2) // 光導はあるが煌臨中ではない
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [GRAN_SAGITT]

    assert(typeof kourinCheck(s, "p1", 0) === "string", "煌臨中のスピリットがいなければ《超煌臨》できない")
}

console.log("=== 4. 置き先（「超星」/「光導」スピリット）がいないと《超煌臨》できない ===")
{
    const s = game("super-kourin-no-dest")
    const host = putOnField(s, "p1", VANILLA, 2)
    host.kourinOrigins = [VANILLA] // 煌臨中だが超星/光導ではない
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [GRAN_SAGITT]

    assert(typeof kourinCheck(s, "p1", 0) === "string", "超星/光導のスピリットがいなければ《超煌臨》できない")
}

console.log("=== 5. 置き先が2体なら対話モードで選べる ===")
{
    const s = game("super-kourin-pick-dest", true)
    const host = putOnField(s, "p1", VANILLA, 2)
    host.kourinOrigins = [VANILLA]
    const dest1 = putOnField(s, "p1", SAGITT_X, 1)
    const dest2 = putOnField(s, "p1", SAGITT_X, 1)
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    s.players.p1.hand = [GRAN_SAGITT]

    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "置き先が2体なので対象選択が開く")
    assert(s.pendingChoice!.candidates.includes(dest1.instanceId) && s.pendingChoice!.candidates.includes(dest2.instanceId), "候補に2体とも含まれる")

    handleAction(s, "p1", { type: "resolveChoice", instanceId: dest2.instanceId })
    assert(host.cardId === GRAN_SAGITT, "選んだ後に《超煌臨》が完了した")
    assert(soulCoreOnInstance(s.players.p1, dest2.instanceId), "選んだ2体目に[ソウルコア]が置かれた")
}

console.log("すべてのチェックに合格しました 🎉（part2335）")
