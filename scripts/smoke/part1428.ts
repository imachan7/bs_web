// smoke パート1428（BS33 u16：F36 ownFieldCostTotal / F37 placeCores spread+anyField / F38 ネクサス countAsMultiple）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules"

const SHAMON = "BS33-057" // 波濤の海将シャモン（青・スピリット・コスト6・獣頭）
const KIRISAME = "BS33-053" // 磯武者キリサメ（青・スピリット・コスト3・獣頭）
const SEIJURO = "BS33-054" // 潮武者セイジュウロウ（青・スピリット・コスト4・獣頭）
const BLUE_FOREST = "BS33-070" // No.2 ブルーフォレスト（青・ネクサス・コスト3）
const AMIDA = "BS33-071" // 阿弥陀如来像（青・ネクサス・コスト6・青シンボル2）
const SENJU = "BS32-X06" // 蓮華王センジュ（青・スピリット・コスト8）
const TENSEI = "BS33-029" // 戦国六武将テンセイ（緑・アルティメット・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const COST7 = "BS01-023" // 原始鳥フェニキオス（赤・スピリット・コスト7）
const COST8 = "BS01-025" // 要塞龍ギガ（赤・スピリット・コスト8）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHAMON).name === "波濤の海将シャモン" && getCard(SHAMON).cost === 6, "SHAMONは波濤の海将シャモン")
    assert(getCard(KIRISAME).name === "磯武者キリサメ" && getCard(KIRISAME).cost === 3, "KIRISAMEはコスト3の獣頭")
    assert(getCard(SEIJURO).name === "潮武者セイジュウロウ" && getCard(SEIJURO).cost === 4, "SEIJUROはコスト4の獣頭")
    assert(getCard(BLUE_FOREST).name === "No.2 ブルーフォレスト" && getCard(BLUE_FOREST).type === "nexus", "BLUE_FORESTはネクサス")
    assert(getCard(AMIDA).name === "阿弥陀如来像" && getCard(AMIDA).type === "nexus", "AMIDAは阿弥陀如来像")
    assert(getCard(SENJU).name === "蓮華王センジュ" && getCard(SENJU).type === "spirit", "SENJUは蓮華王センジュ")
    assert(getCard(TENSEI).name === "戦国六武将テンセイ" && getCard(TENSEI).type === "ultimate", "TENSEIはアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(COST7).name === "原始鳥フェニキオス" && getCard(COST7).cost === 7, "COST7はコスト7")
    assert(getCard(COST8).name === "要塞龍ギガ" && getCard(COST8).cost === 8, "COST8はコスト8")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, withSoul ? cores + 1 : cores)
    s.players[pid].field.ultimates.push(inst)
    if (withSoul) s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F36（057-1 動く）：他の獣頭コスト3+4=7で相手のコスト7を破壊 ===")
{
    const s = game("f36-hit")
    const shamon = putSpirit(s, "p1", SHAMON, 1)
    putSpirit(s, "p1", KIRISAME, 1)
    putSpirit(s, "p1", SEIJURO, 1)
    putSpirit(s, "p2", COST7, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: shamon.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "コスト合計7以下の相手コスト7スピリットを破壊した")
}

console.log("=== 2. F36（057-1 動かない）：コスト8は破壊できず、シャモン自身のコスト6も数えない ===")
{
    const s = game("f36-miss-8")
    const shamon = putSpirit(s, "p1", SHAMON, 1)
    putSpirit(s, "p1", KIRISAME, 1)
    putSpirit(s, "p1", SEIJURO, 1)
    putSpirit(s, "p2", COST8, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: shamon.instanceId })
    assert(s.players.p2.field.spirits.length === 1, "コスト8の相手スピリットは破壊されない")

    const s2 = game("f36-miss-self")
    const shamonOnly = putSpirit(s2, "p1", SHAMON, 1)
    putSpirit(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    handleAction(s2, "p1", { type: "attack", instanceId: shamonOnly.instanceId })
    assert(s2.players.p2.field.spirits.length === 1, "シャモン自身のコスト6は合計に数えず、他に獣頭がいなければコスト1も破壊できない")
}

console.log("=== 3. F37（070-1 動く・振り分け＋ソウルコアあり）：ボイドから2個をネクサスとソウルコア付きアルティメットへ1個ずつ置く ===")
{
    const s = game("f37-spread", true)
    const forest = putNexus(s, "p1", BLUE_FOREST, 0)
    const shamon = putSpirit(s, "p1", SHAMON, 1) // 獣頭。アタック時にコスト3以下破壊
    putSpirit(s, "p1", KIRISAME, 1) // コスト3の獣頭
    const tensei = putUltimate(s, "p1", TENSEI, 1, true) // 通常コア1＋ソウルコア1＝計2個
    putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: shamon.instanceId })
    // 相手のスピリットが1体だけなので破壊が自動解決し、070-1 の振り分け選択が立つ
    assert(s.pendingChoice !== null, "070-1の1個目の置き先選択が立った")
    assert(s.pendingChoice!.candidates.includes(forest.instanceId), "候補に自分のネクサスが含まれる")
    assert(s.pendingChoice!.candidates.includes(tensei.instanceId), "候補に自分のアルティメットが含まれる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: forest.instanceId })
    assert(s.pendingChoice !== null, "070-1の2個目の置き先選択が立った")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: tensei.instanceId })
    assert(s.pendingChoice === null, "2個目を置き終えて選択が閉じた")
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットが破壊されトラッシュへ確定した")
    assert(forest.cores === 1, "ブルーフォレストにコア1個が置かれた")
    assert(tensei.cores === 3, "ソウルコア付きアルティメットに通常コア1個が追加され計3個になった")
    const sc = s.players.p1.soulCore
    assert(
        sc !== null && sc.zone === "instance" && sc.instanceId === tensei.instanceId,
        "ソウルコアはアルティメットの上から動いていない",
    )
}

console.log("=== 4. F37（070-1 動かない）：バトルのBP比較破壊ではコアが置かれない ===")
{
    const s = game("f37-battle-miss")
    const forest = putNexus(s, "p1", BLUE_FOREST, 0)
    const kirisame = putSpirit(s, "p1", KIRISAME, 1) // Lv1 BP4000（破壊効果なし）
    const opp = putSpirit(s, "p2", VANILLA, 1) // Lv1 BP1000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: kirisame.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p2.field.spirits.length === 0, "バトルのBP比較で相手を破壊した")
    assert(forest.cores === 0 && kirisame.cores === 1, "バトル破壊では070-1が発揮せずコアは増えない")
}

console.log("=== 5. F38（071-3 動く）：Lv2阿弥陀如来像1つ＋Lv2蓮華王センジュのアタックでシンボル4（ライフ5→1） ===")
{
    const s = game("f38-hit")
    const amida = putNexus(s, "p1", AMIDA, 3) // Lv2
    const senju = putSpirit(s, "p1", SENJU, 2) // Lv2
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    // アタック前は1つとして数える（元1＋1＝2）
    assert(instanceSymbolCount(senju) === 2, "アタック前のセンジュのシンボルは2")
    assert(instanceSymbolCount(amida) === 2, "阿弥陀如来像自身のシンボルは2")

    handleAction(s, "p1", { type: "attack", instanceId: senju.instanceId })
    assert(instanceSymbolCount(senju) === 4, "センジュのアタック中は阿弥陀如来像を3つとして数えシンボル4になる")
    assert(instanceSymbolCount(amida) === 2, "阿弥陀如来像自身のシンボルは2のまま増えない")

    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 1, "ライフが4減って5→1になった")
    assert(instanceSymbolCount(senju) === 2, "バトル終了後は1つに戻りシンボル2になる")
}

console.log("=== 6. F38（071-3 動かない）：Lv1阿弥陀如来像ではアタックしても1つとして数える ===")
{
    const s = game("f38-lv1-miss")
    putNexus(s, "p1", AMIDA, 0) // Lv1
    const senju = putSpirit(s, "p1", SENJU, 2) // Lv2
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "attack", instanceId: senju.instanceId })
    assert(instanceSymbolCount(senju) === 2, "Lv1阿弥陀如来像は1つとして数えるためシンボル2のまま")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 3, "ライフが2減って5→3になった")
}

console.log("すべてのチェックに合格しました 🎉（part1428）")
