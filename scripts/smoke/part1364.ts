// smoke パート1364（BS31 u02 / F3：BS31-085 尖岩渓谷の大地 killerFilter ＋ 074-1：BS31-074 鎧飛竜オーソデルガー simultaneous + if(destroyBrave)）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const TARGET = "BS31-085" // 尖岩渓谷の大地（赤・ネクサス・コスト3）
const ORTHODERGA = "BS31-074" // 鎧飛竜オーソデルガー（赤・ブレイヴ・コスト5・合体時BP+3000）
const RED_SPIRIT = "BS31-009" // ヨロイステゴ（赤・スピリット・Lv1 BP10000）
const RED_EFFECT_SPIRIT = "BS31-011" // 火将龍ゴウエン（赤・スピリット・Lv2 アタック時 BP5000以下全破壊）
const BLUE_SPIRIT = "BS03-071" // 戦闘獣ブルトップ（青・スピリット・Lv2 BP3000）
const RED_ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・Lv1 BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "尖岩渓谷の大地" && getCard(TARGET).type === "nexus", "TARGETは尖岩渓谷の大地")
    assert(getCard(ORTHODERGA).name === "鎧飛竜オーソデルガー" && getCard(ORTHODERGA).type === "brave", "ORTHODERGAは鎧飛竜オーソデルガー")
    assert(getCard(RED_SPIRIT).name === "ヨロイステゴ" && getCard(RED_SPIRIT).colors.includes("red") && getCard(RED_SPIRIT).type === "spirit", "RED_SPIRITは赤のスピリット")
    assert(getCard(RED_EFFECT_SPIRIT).name === "火将龍ゴウエン" && getCard(RED_EFFECT_SPIRIT).colors.includes("red") && getCard(RED_EFFECT_SPIRIT).type === "spirit", "RED_EFFECT_SPIRITは火将龍ゴウエン")
    assert(getCard(BLUE_SPIRIT).name === "戦闘獣ブルトップ" && getCard(BLUE_SPIRIT).colors.includes("blue") && getCard(BLUE_SPIRIT).type === "spirit", "BLUE_SPIRITは青のスピリット")
    assert(getCard(RED_ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(RED_ULTIMATE).colors.includes("red") && getCard(RED_ULTIMATE).type === "ultimate", "RED_ULTIMATEは赤のアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function battleAndBlock(s: GameState, attackerId: string, blockerId: string): void {
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    declareBlock(s, "p2", blockerId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

console.log("=== 1. 成立する場面（自分の赤のスピリットがバトルで相手のアルティメットを破壊） ===")
{
    const s = game("case1-battle")
    putNexus(s, "p1", TARGET, 1) // Lv2
    const attacker = putSpirit(s, "p1", RED_SPIRIT, 1) // BP10000
    const blocker = putUltimate(s, "p2", RED_ULTIMATE, 1) // BP6000
    const handBefore = s.players.p1.hand.length

    battleAndBlock(s, attacker.instanceId, blocker.instanceId)

    assert(s.players.p2.field.ultimates.length === 0, "相手のアルティメットがバトルで破壊される")
    assert(s.players.p1.hand.length === handBefore + 1, "自分の赤のスピリットがバトル破壊したので1枚ドローする")
}

console.log("=== 2. 成立する場面（自分の赤のスピリットの効果で相手のスピリットを破壊） ===")
{
    const s = game("case2-effect")
    putNexus(s, "p1", TARGET, 1) // Lv2
    const attacker = putSpirit(s, "p1", RED_EFFECT_SPIRIT, 2) // Lv2
    putSpirit(s, "p2", VANILLA, 1) // BP1000
    const handBefore = s.players.p1.hand.length

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })

    assert(s.players.p2.field.spirits.length === 0, "相手のスピリットが効果で破壊される")
    assert(s.players.p1.hand.length === handBefore + 1, "自分の赤のスピリットの効果で破壊したので1枚ドローする")
}

console.log("=== 3. 成立しない場面（青のスピリット／赤のアルティメットでの破壊） ===")
{
    // 3a: 青のスピリット（色不一致）
    const s1 = game("case3a-blue-spirit")
    putNexus(s1, "p1", TARGET, 1) // Lv2
    const attacker1 = putSpirit(s1, "p1", BLUE_SPIRIT, 3) // Lv2 BP3000
    const blocker1 = putSpirit(s1, "p2", VANILLA, 1) // BP1000
    const handBefore1 = s1.players.p1.hand.length

    battleAndBlock(s1, attacker1.instanceId, blocker1.instanceId)

    assert(s1.players.p2.field.spirits.length === 0, "青のスピリットが相手スピリットをバトル破壊する")
    assert(s1.players.p1.hand.length === handBefore1, "青のスピリットでの破壊ではドローしない")

    // 3b: 赤のアルティメット（種別不一致）
    const s2 = game("case3b-red-ultimate")
    putNexus(s2, "p1", TARGET, 1) // Lv2
    const attacker2 = putUltimate(s2, "p1", RED_ULTIMATE, 1) // Lv3 BP6000
    const blocker2 = putSpirit(s2, "p2", VANILLA, 1) // BP1000
    const handBefore2 = s2.players.p1.hand.length

    battleAndBlock(s2, attacker2.instanceId, blocker2.instanceId)

    assert(s2.players.p2.field.spirits.length === 0, "赤のアルティメットが相手スピリットをバトル破壊する")
    assert(s2.players.p1.hand.length === handBefore2, "赤のアルティメットでの破壊ではドローしない")
}

function putCombined(s: GameState, pid: PlayerId, hostCardId: string, braveCardId: string, hostCores = 1) {
    const host = putSpirit(s, pid, hostCardId, hostCores)
    const brave = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.spirits.push(brave)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return { host, brave }
}

console.log("=== 4. 074-1 動く（ソウルコア使用：合体スピリットAと合体ブレイヴBを同時に破壊） ===")
{
    const s = game("case4-074-simultaneous-ab")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [ORTHODERGA]
    // VANILLA (Lv1 BP1000) + ORTHODERGA (合体時BP+3000) = 合体BP4000（BP4000以下の対象）
    putCombined(s, "p2", VANILLA, ORTHODERGA, 1)

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア使用で召喚できる（${err}）`)
    assert(s.players.p2.field.spirits.length === 0, "ホストAも合体ブレイヴBも同時に破壊され場に残らない")
    assert(s.players.p2.trashCards.includes(VANILLA) && s.players.p2.trashCards.includes(ORTHODERGA), "ホストAとブレイヴBの両方がトラッシュにある")
}

console.log("=== 5. 074-1 動く（ソウルコア使用：ホストAは選ばず合体ブレイヴBだけ破壊） ===")
{
    const s = game("case5-074-brave-only")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [ORTHODERGA]
    // RED_SPIRIT (BP10000) + ORTHODERGA (BP+3000) = BP13000（BP4000以下ではないためAは対象外）
    const { host } = putCombined(s, "p2", RED_SPIRIT, ORTHODERGA, 1)

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア使用で召喚できる（${err}）`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === host.instanceId, "ホストAは場に残る")
    assert((s.players.p2.field.spirits[0]!.braveRefs?.length ?? 0) === 0, "合体ブレイヴBは切り離されている")
    assert(s.players.p2.trashCards.includes(ORTHODERGA), "ブレイヴBだけが破壊されトラッシュにある")
}

console.log("=== 6. 074-1 発揮しない（ソウルコア未使用：合体ブレイヴBは破壊されない） ===")
{
    const s = game("case6-074-no-soulcore")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [ORTHODERGA]
    const { host } = putCombined(s, "p2", RED_SPIRIT, ORTHODERGA, 1)

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `通常コアのみで召喚できる（${err}）`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === host.instanceId, "ホストAは場に残る")
    assert((s.players.p2.field.spirits[0]!.braveRefs?.length ?? 0) === 1, "ソウルコア未使用のため合体ブレイヴBは破壊されない")
    assert(!s.players.p2.trashCards.includes(ORTHODERGA), "ブレイヴBはトラッシュにない")
}

console.log("すべてのチェックに合格しました 🎉（part1364）")
