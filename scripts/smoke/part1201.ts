// smoke パート1201（PROMO14 u03 続き：Lvコスト上昇でのネクサス消滅（Q19858）・P14-32 のクリティカル・後から出たスピリットへの【装甲】・P14-30 のバトル破壊）
import { act, assert, giveBp, createGame, createInstance, getCard, runTurnStart, refreshLevelAsOverrides } from "./helpers"
import { summonMinCores } from "../../shared/rules/summonLevelCost"
import type { GameState, PlayerId } from "./helpers"

const WISTERIA = "P14-32" // 咲月帝アルティメット・ウィステリア（紫・コスト7・Lv3以上のアタック時Uトリガー）
const ARMOR = "P14-10" // タンク・モービル・チャーチル（白・【超装甲：紫】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const SRC = "BS15-015" // 吸血令嬢エサルフリーダ（相手のネクサスすべてのLvコスト+1）
const NEXUS = "BS01-099" // 百識の谷（Lv1コスト0・Lv2コスト3）
const MAGIC = "BS01-114" // バスタースピア（マジック）
const RETURN = "P14-30" // アルティメットリターン
const ULT = "SD23-008" // アルティメット・クレイオ（Lv1 BP3000）
const BIG = "BS01-001" // 大きなBPのスピリット（バースト場面の攻撃側）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WISTERIA).type === "ultimate", "WISTERIAはアルティメット")
    assert(getCard(ARMOR).name === "タンク・モービル・チャーチル", "ARMORは【超装甲：紫】持ち")
    assert(getCard(NEXUS).type === "nexus" && getCard(NEXUS).levels[0]!.cores === 0 && getCard(MAGIC).type === "magic" && getCard(SRC).effects.some((e) => e.kind === "levelCostMod" && e.target === "opponentNexusesAll"), "NEXUSはopponentNexusesAllのlevelCostMod")
    assert(getCard(RETURN).name === "アルティメットリターン", "RETURNはP14-30")
    assert(getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(VANILLA).cost === 1, "VANILLAはコスト1")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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
    const f = s.players[pid].field
    if (getCard(cardId).type === "ultimate") f.ultimates.push(inst)
    else if (getCard(cardId).type === "nexus") f.nexuses.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attackWith(s: GameState, instanceId: string, top: string): void {
    s.players.p2.deck = [top, ...Array.from({ length: 39 }, () => VANILLA)]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId })
}

console.log("=== 1. 32：クリティカル（ヒット札がスピリット）で相手のネクサスのLvコスト+1 ===")
{
    const s = game("p1201a")
    const ult = put(s, "p1", WISTERIA, 1)
    const empty = put(s, "p2", NEXUS, 0)
    const held = put(s, "p2", NEXUS, 1)
    attackWith(s, ult.instanceId, VANILLA)
    assert(!s.players.p2.field.nexuses.includes(empty), "コア0のネクサスは消滅する")
    assert(s.players.p2.field.nexuses.includes(held), "コア1のネクサスは残る")
    assert(s.players.p2.trashCards.includes(NEXUS), "消滅したネクサスはトラッシュへ")
}

console.log("=== 1b. 32：ヒット札がスピリットでなければ（マジック）ネクサスは消えない ===")
{
    const s = game("p1201b")
    const ult = put(s, "p1", WISTERIA, 1)
    const empty = put(s, "p2", NEXUS, 0)
    attackWith(s, ult.instanceId, MAGIC)
    assert(s.players.p2.field.nexuses.includes(empty), "ヒット札がスピリットでなければネクサスのLvコストは変わらない")
}

console.log("=== 2. 既存の levelCostMod（opponentNexusesAll）でもコア不足のネクサスが消滅する ===")
{
    const s = game("p1201c")
    put(s, "p1", SRC, 2)
    const empty = put(s, "p2", NEXUS, 0)
    const held = put(s, "p2", NEXUS, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(!s.players.p2.field.nexuses.includes(empty), "コア0のネクサスは消滅する")
    assert(s.players.p2.field.nexuses.includes(held), "コア1のネクサスは残る")
}

console.log("=== 3. 32-2：後から出るスピリットは【装甲：紫】持ちだけLvコストが上がらない ===")
{
    const s = game("p1201d")
    const ult = put(s, "p1", WISTERIA, 1)
    attackWith(s, ult.instanceId, VANILLA)
    assert(summonMinCores(s, "p2", getCard(ARMOR)) === 1, "装甲：紫のスピリットは+2されない")
    assert(summonMinCores(s, "p2", getCard(VANILLA)) === 3, "装甲の無いスピリットは1+2")
}

console.log("=== 4. P14-30：バトル破壊でもバーストが発動する ===")
{
    const s = game("p1201e")
    s.interactiveTargets = true
    const atk = put(s, "p1", BIG, 1)
    const ult = put(s, "p2", ULT, 1)
    s.players.p2.burst = RETURN
    s.players.p2.burstSet = true
    giveBp(s, atk, 10000)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: atk.instanceId })
    while (s.isFlashTiming && s.battle) act(s, s.priorityPlayer, { type: "pass" })
    act(s, "p2", { type: "block", instanceId: ult.instanceId })
    while (s.isFlashTiming && s.battle && !s.pendingChoice) act(s, s.priorityPlayer, { type: "pass" })
    assert(!s.players.p2.field.ultimates.includes(ult), "アルティメットがバトルで破壊された")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && JSON.stringify(s.pendingChoice).includes(RETURN), "p2のバーストが発動確認に進む")
}

console.log("すべてのチェックに合格しました 🎉（part1201）")
