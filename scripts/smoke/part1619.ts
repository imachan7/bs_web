// smoke パート1619（#1608 封印3枚 BS38-RVX02・BS39-RV006・BS39-RVX01：removeCores の soulCore 判別共用体／burst セット中破棄耐性／lifeCoresBySymbolDiff.dest／symbolAdd countCounter 一般化。FUUIN_REMAINING_B.md §1・BS39_QA.md Q6321）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules"

const BORG = "BS38-RVX02" // 魔羯邪神シュタイン・ボルグ（紫・コスト6・神皇/光導/冥主）
const ASKLEPIOS = "BS39-RV006" // 蛇皇神帝アスクレピオーズ（紫・コスト9・神皇/光導/魔神）
const TAURUS = "BS39-RVX01" // 金牛龍神ドラゴニック・タウラス（赤・コスト7・神皇/光導/古竜）
const SHINOU = "BS38-X05" // 子の十二神皇マウチュー（黄・コスト2・神皇）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BORG).name === "魔羯邪神シュタイン・ボルグ" && getCard(BORG).family.includes("神皇"), "BORGは魔羯邪神シュタイン・ボルグ")
    assert(getCard(ASKLEPIOS).name === "蛇皇神帝アスクレピオーズ" && getCard(ASKLEPIOS).type === "spirit", "ASKLEPIOSは蛇皇神帝アスクレピオーズ")
    assert(getCard(TAURUS).name === "金牛龍神ドラゴニック・タウラス" && getCard(TAURUS).family.includes("光導"), "TAURUSは金牛龍神ドラゴニック・タウラス")
    assert(getCard(SHINOU).name === "子の十二神皇マウチュー" && getCard(SHINOU).family.includes("神皇"), "SHINOUは系統：神皇")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function soulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 1. removeCores soulCore nonSoulTo：通常コアはボイド、[ソウルコア]はトラッシュ（BS38-RVX02《封印中》） ===")
{
    const s = game("nonsoul-void")
    const opp = put(s, "p2", VANILLA, 3)
    soulOn(s, "p2", opp)
    s.players.p2.trashCores = 0
    resolveAction(s, "p1", null, { type: "removeCores", from: ["field"], target: "spread", count: 1, to: "trash", filter: { kinds: ["spirit", "ultimate"] }, soulCore: { nonSoulTo: "void" } })
    assert(opp.cores === 2, "通常コア1個が取り除かれる")
    assert(s.players.p2.trashCores === 0, "通常コアはトラッシュでなくボイドへ")
    assert(s.players.p2.soulCore?.zone === "instance", "[ソウルコア]はその場に残る（非対話は含めない）")

    // 対話で[ソウルコア]を含める答え：[ソウルコア]だけトラッシュへ
    const s2 = game("nonsoul-soul-trash", true)
    const opp2 = put(s2, "p2", VANILLA, 3)
    soulOn(s2, "p2", opp2)
    s2.players.p2.trashCores = 0
    resolveAction(s2, "p1", null, { type: "removeCores", from: ["field"], target: "spread", count: 1, to: "trash", filter: { kinds: ["spirit", "ultimate"] }, soulCore: { nonSoulTo: "void" } })
    assert(s2.pendingChoice !== null, "[ソウルコア]を含めるか聞かれる")
    const choice = s2.pendingChoice!
    const include = choice.options?.find((o) => o.includes("含める"))
    assert(include !== undefined, "含める選択肢がある")
    handleAction(s2, choice.pid, { type: "resolveChoice", option: include! })
    assert(s2.players.p2.soulCore?.zone === "trash", "[ソウルコア]はトラッシュへ置かれる")
    assert(s2.players.p2.trashCores === 1, "トラッシュのコアは[ソウルコア]1個だけ（通常コアはボイド）")

    // 振り替え無し（《封印中》でない側）：通常コアはトラッシュへ
    const s3 = game("nonsoul-plain")
    const opp3 = put(s3, "p2", VANILLA, 3)
    soulOn(s3, "p2", opp3)
    s3.players.p2.trashCores = 0
    resolveAction(s3, "p1", null, { type: "removeCores", from: ["field"], target: "spread", count: 1, to: "trash", filter: { kinds: ["spirit", "ultimate"] } })
    assert(opp3.cores === 2 && s3.players.p2.trashCores === 1, "振り替え無しなら通常コアはトラッシュへ")
}

console.log("=== 2. removeCores soulCore exclude：[ソウルコア]以外すべてボイド、[ソウルコア]は残る（BS39-RV006②） ===")
{
    const s = game("exclude-all")
    const opp = put(s, "p2", VANILLA, 3)
    soulOn(s, "p2", opp)
    resolveAction(s, "p1", null, { type: "removeCores", from: ["field"], target: "one", count: "all", to: "void", filter: { kinds: ["spirit", "ultimate"] }, soulCore: { exclude: true } }, opp.instanceId)
    assert(opp.cores === 1, "通常コアすべてがボイドへ、[ソウルコア]1個だけ残る")
    assert(s.players.p2.soulCore?.zone === "instance", "[ソウルコア]はその場に残る")
    assert(s.players.p2.field.spirits.includes(opp), "維持コアが残るので消滅しない")

    // [ソウルコア]だけの個体は候補にならない
    const s2 = game("exclude-candidate", true)
    const soulOnly = put(s2, "p2", VANILLA, 1)
    soulOn(s2, "p2", soulOnly)
    const other = put(s2, "p2", SHINOU, 2)
    resolveAction(s2, "p1", null, { type: "removeCores", from: ["field"], target: "one", count: "all", to: "void", filter: { kinds: ["spirit", "ultimate"] }, soulCore: { exclude: true } })
    assert(s2.pendingChoice === null || !s2.pendingChoice.candidates.includes(soulOnly.instanceId), "[ソウルコア]だけの個体は候補に出ない")
    assert(other.cores === 0 || s2.pendingChoice !== null, "通常コアのある個体が対象になる")
}

console.log("=== 3. burstSetDiscardImmunity：《封印中》セット中は相手に破棄されない（BS39-RV006① Q6321） ===")
{
    const s = game("burst-immune")
    s.players.p2.burst = ASKLEPIOS
    s.players.p2.burstSet = true
    s.players.p2.soulCore = { zone: "life" }
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p2.burst === ASKLEPIOS, "《封印中》は相手の破棄効果で破棄されずセットのまま")
    assert(!s.players.p2.trashCards.includes(ASKLEPIOS), "トラッシュへ行かない")

    const s2 = game("burst-not-immune")
    s2.players.p2.burst = ASKLEPIOS
    s2.players.p2.burstSet = true
    s2.players.p2.soulCore = { zone: "reserve" }
    resolveAction(s2, "p1", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s2.players.p2.burst === null && s2.players.p2.trashCards.includes(ASKLEPIOS), "《封印中》でなければ破棄される")

    const s3 = game("burst-own-discard")
    s3.players.p2.burst = ASKLEPIOS
    s3.players.p2.burstSet = true
    s3.players.p2.soulCore = { zone: "life" }
    resolveAction(s3, "p2", null, { type: "discard", from: "burst", side: "own", count: 1 })
    assert(s3.players.p2.burst === null, "自分の効果での破棄は止めない")
}

console.log("=== 4. BS38-RVX02① 召喚時：神皇/十冠1体につきトラッシュの紫カード1枚回収 ===")
{
    const s = game("borg-recover")
    put(s, "p1", SHINOU, 1)
    const me = put(s, "p1", BORG, 1)
    s.players.p1.trashCards = [BORG, ASKLEPIOS, VANILLA]
    s.players.p1.hand = []
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.hand.length === 2, "神皇2体（自身＋マウチュー）で紫カード2枚を回収する")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === VANILLA, "赤のカードは回収しない")
}

console.log("=== 5. BS39-RVX01③《封印中》アタック時シンボル追加＋②シンボル差で相手ライフ→トラッシュ ===")
{
    const s = game("taurus-symbols")
    const me = put(s, "p1", TAURUS, 5) // Lv3
    put(s, "p1", BORG, 1) // 光導
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "life" }
    s.players.p2.life = 5
    s.players.p2.trashCores = 0
    s.players.p2.reserve = 10
    fireTrigger(s, "p1", me, "onAttack")
    assert(instanceSymbolCount(me) === 3, "光導2体（自身＋ボルグ）で赤シンボル+2＝合計3")
    resolveAction(s, "p1", me, { type: "lifeCoresBySymbolDiff", dest: "trash" }, blocker.instanceId)
    assert(s.players.p2.life === 3, "シンボル差2で相手ライフ-2")
    assert(s.players.p2.trashCores === 2, "ライフのコアは相手トラッシュへ")
    assert(s.players.p2.reserve === 10, "相手リザーブは増えない")

    // 《封印中》でない：シンボルは増えない
    const s2 = game("taurus-no-fuuin")
    const me2 = put(s2, "p1", TAURUS, 5)
    put(s2, "p1", BORG, 1)
    s2.players.p1.soulCore = { zone: "reserve" }
    fireTrigger(s2, "p1", me2, "onAttack")
    assert(instanceSymbolCount(me2) === 1, "《封印中》でなければシンボルは増えない")
}

console.log("すべてのチェックに合格しました 🎉（part1619）")
