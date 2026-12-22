// smoke パート1511（BSC20_24 u25：F15 placeCores 通常経路のトラッシュソウルコア移動・F34 destroyOpponentAtBattleEnd の自分当事者スピリット判定・BSC22-097 消滅時発揮）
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

const VALKYRIUS = "BSC22-097" // 飛龍ヴァルキュリウス（白・スピリット・コスト8）
const DIAMOND_MOON = "BSC22-111" // ダイヤモンドの月（白・ネクサス・コスト5・Lv2 コア3）
const SILVER_WORLD = "BSC22-113" // 侵食されゆく銀世界（白・ネクサス・コスト5）
const DOKI = "BS01-074" // バーサーカー・ガン（白・スピリット・コスト1・動器・Lv1 BP1000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・地竜・Lv1 BP1000）
const HAMMA = "BS01-007" // ハンマドレイク（赤・スピリット・コスト2・Lv3 コア7 BP9000）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3 コア1 BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VALKYRIUS).name === "飛龍ヴァルキュリウス" && getCard(VALKYRIUS).type === "spirit", "VALKYRIUSは飛龍ヴァルキュリウス")
    assert(getCard(DIAMOND_MOON).name === "ダイヤモンドの月" && getCard(DIAMOND_MOON).type === "nexus", "DIAMOND_MOONはダイヤモンドの月")
    assert(getCard(SILVER_WORLD).name === "侵食されゆく銀世界" && getCard(SILVER_WORLD).type === "nexus", "SILVER_WORLDは侵食されゆく銀世界")
    assert(getCard(DOKI).name === "バーサーカー・ガン" && getCard(DOKI).family.includes("動器"), "DOKIは動器スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).colors.includes("red"), "VANILLAは赤スピリット")
    assert(getCard(HAMMA).name === "ハンマドレイク" && getCard(HAMMA).colors.includes("red"), "HAMMAは赤スピリット")
    assert(getCard(RED_ULT).name === "アルティメット・ドラグサウルス" && getCard(RED_ULT).type === "ultimate", "RED_ULTは赤アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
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

function soulZone(s: GameState, pid: PlayerId): string | undefined {
    return s.players[pid].soulCore?.zone
}

function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && s.battle && !s.pendingChoice && guard++ < 20) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じられない: ${err}`)
    }
}

console.log("=== 1. F15 動く場面: トラッシュの通常コア＋ソウルコアすべてがリザーブへ移り動器が回復する ===")
{
    const s = game("f15-move-both")
    putNexus(s, "p2", SILVER_WORLD, 0)
    const doki = putSpirit(s, "p2", DOKI, 1, true)
    const nonDoki = putSpirit(s, "p2", VANILLA, 1, true)
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 3
    s.players.p2.soulCore = { zone: "trash" }

    // p1（相手）のアタックステップ開始時へ進める
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p2.trashCores === 0, `トラッシュが空になること（実際=${s.players.p2.trashCores}）`)
    assert(s.players.p2.reserve === 5, `リザーブが2+3=5になること（実際=${s.players.p2.reserve}）`)
    assert(soulZone(s, "p2") === "reserve", `ソウルコアがリザーブへ移ること（実際=${soulZone(s, "p2")}）`)
    assert(doki.isRested === false, "動器スピリットが回復すること")
    assert(nonDoki.isRested === true, "動器でないスピリットは回復しないこと")
}

console.log("=== 2. F15 動く場面: トラッシュにソウルコア1個のみでもリザーブへ移り動器が回復する ===")
{
    const s = game("f15-soul-only")
    putNexus(s, "p2", SILVER_WORLD, 0)
    const doki = putSpirit(s, "p2", DOKI, 1, true)
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 1
    s.players.p2.soulCore = { zone: "trash" }

    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p2.trashCores === 0, `トラッシュが空になること（実際=${s.players.p2.trashCores}）`)
    assert(s.players.p2.reserve === 3, `リザーブが2+1=3になること（実際=${s.players.p2.reserve}）`)
    assert(soulZone(s, "p2") === "reserve", `ソウルコアがリザーブへ移ること（実際=${soulZone(s, "p2")}）`)
    assert(doki.isRested === false, "ソウルコアのみの移動でも動器スピリットが回復すること")
}

console.log("=== 3. F15 動かない場面: ソウルコアがトラッシュに無ければ動器は回復しない ===")
{
    const s = game("f15-no-soul-in-trash")
    putNexus(s, "p2", SILVER_WORLD, 0)
    const doki = putSpirit(s, "p2", DOKI, 1, true)
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 2
    s.players.p2.soulCore = { zone: "reserve" }

    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.players.p2.trashCores === 0, `通常コア2個は移動すること（実際=${s.players.p2.trashCores}）`)
    assert(s.players.p2.reserve === 4, `リザーブが2+2=4になること（実際=${s.players.p2.reserve}）`)
    assert(doki.isRested === true, "ソウルコアが元からリザーブにあるため動器は回復しないこと")
}

console.log("=== 4. F34 動く場面: 自分のスピリットとバトルした相手赤スピリットがバトル終了時に破壊される ===")
{
    const s = game("f34-own-spirit")
    putNexus(s, "p1", DIAMOND_MOON, 3) // Lv2
    const ownSpirit = putSpirit(s, "p1", DOKI, 1) // Lv1 BP1000（+3000=4000）
    const oppRed = putSpirit(s, "p2", HAMMA, 7) // Lv3 BP9000（BP比較で生き残る）

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ownSpirit.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: oppRed.instanceId })
    closeFlash(s)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppRed.instanceId), "BP比較で生き残った相手赤スピリットがバトル終了時に破壊されること")
}

console.log("=== 5. F34 動かない場面: 自分のアルティメットとバトルした相手赤スピリットは破壊されない ===")
{
    const s = game("f34-own-ultimate")
    putNexus(s, "p1", DIAMOND_MOON, 3) // Lv2
    const ownUlt = putUltimate(s, "p1", RED_ULT, 1) // Lv3 BP6000
    const oppRed = putSpirit(s, "p2", HAMMA, 7) // Lv3 BP9000

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ownUlt.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: oppRed.instanceId })
    closeFlash(s)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppRed.instanceId), "自分のアルティメットとバトルした相手赤スピリットは破壊されないこと")
}

console.log("=== 6. F34 動かない場面: 相手の赤アルティメットは破壊されない ===")
{
    const s = game("f34-opp-ultimate")
    putNexus(s, "p1", DIAMOND_MOON, 3) // Lv2
    const ownSpirit = putSpirit(s, "p1", DOKI, 1) // Lv1 BP1000
    const oppUlt = putUltimate(s, "p2", RED_ULT, 1) // Lv3 BP6000

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ownSpirit.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId })
    closeFlash(s)
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "相手の赤アルティメットは破壊されないこと")
}

console.log("=== 7. BSC22-097: ソウルコアが唯一のコアのとき、払って消滅しても相手2体（アルティメット含む）は戻る（対話あり） ===")
{
    const s = game("valkyrius-sole-soulcore", true)
    const valk = putSpirit(s, "p1", VALKYRIUS, 1)
    valk.soulCoreOn = true
    s.players.p1.soulCore = { zone: "instance", instanceId: valk.instanceId }
    const oppSpirit = putSpirit(s, "p2", VANILLA, 1) // BP1000
    const oppUlt = putUltimate(s, "p2", RED_ULT, 1) // BP6000

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: valk.instanceId })
    assert(s.pendingChoice?.kind === "option", `バトル時効果の任意確認が出ること（実際=${s.pendingChoice?.kind}）`)
    const acceptOpt = s.pendingChoice?.kind === "option" ? s.pendingChoice.options?.[0] : undefined
    if (acceptOpt !== undefined) {
        handleAction(s, "p1", { type: "resolveChoice", option: acceptOpt })
    }
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSpirit.instanceId })
    }
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: oppUlt.instanceId })
    }
    assert(soulZone(s, "p1") === "trash", `ソウルコアがトラッシュに置かれること（実際=${soulZone(s, "p1")}）`)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === valk.instanceId), "コア0になった飛龍ヴァルキュリウスは消滅すること")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0, "相手のスピリットとアルティメット2体が場から離れること")
    assert(s.players.p2.hand.includes(VANILLA) && s.players.p2.hand.includes(RED_ULT), "相手2体が手札に戻ること")
}

console.log("すべてのチェックに合格しました 🎉（part1511）")
