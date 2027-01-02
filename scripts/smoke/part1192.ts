// smoke パート1192（PROMO14 単位u03：P14-32-2 の期間つきLvコスト+・P14-32/P14-44 の「破壊されない」。constraint indestructible と timed levelCostUp）
import { assert, createGame, createInstance, getCard, act, runTurnStart, refreshLevelAsOverrides, destroySpirit } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const WISTERIA = "P14-32" // 咲月帝アルティメット・ウィステリア（紫・アルティメット・コスト7）
const GODZILLA = "P14-44" // ゴジラ［2000］（赤・コスト8・破壊されない）
const ARMOR = "P14-10" // タンク・モービル・チャーチル（白・【超装甲：紫】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1。Lv1必要コア1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WISTERIA).name === "咲月帝アルティメット・ウィステリア" && getCard(WISTERIA).type === "ultimate", "WISTERIAはアルティメット")
    assert(getCard(GODZILLA).deckName === "ゴジラ［2000］" && getCard(GODZILLA).cost === 8, "GODZILLAはコスト8")
    assert(getCard(ARMOR).name === "タンク・モービル・チャーチル" && getCard(ARMOR).colors.includes("white"), "ARMORは白")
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
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function attackWith(s: GameState, instanceId: string, top: string): void {
    s.players.p2.deck = [top, ...Array.from({ length: 39 }, () => VANILLA)]
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId })
}

console.log("=== 1. 32：ヒット → 相手のスピリットすべてのLvコスト+2 ===")
{
    const s = game("wis1")
    const ult = put(s, "p1", WISTERIA, 1) // Lv3
    const weak = put(s, "p2", VANILLA, 2) // Lv1コスト1→3で足りず消滅
    const strong = put(s, "p2", VANILLA, 3) // 3個あれば維持できる
    put(s, "p1", VANILLA, 1) // 自分のスピリットは対象外（コスト3以上の召喚条件は召喚時のみ）
    attackWith(s, ult.instanceId, VANILLA)
    assert(!s.players.p2.field.spirits.includes(weak), "コア2個の相手スピリットはLvコスト+2で消滅する")
    assert(s.players.p2.field.spirits.includes(strong), "コア3個の相手スピリットは残る")
    assert(s.players.p1.field.spirits.length === 1, "自分のスピリットは消えない")
    assert(s.players.p1.field.ultimates.length === 1, "アルティメット自身のLvコストは変わらない")
}

console.log("=== 2. 32：ガード（ヒット札のコストがアルティメット以上）なら何も起きない ===")
{
    const s = game("wis3")
    const ult = put(s, "p1", WISTERIA, 1)
    const weak = put(s, "p2", VANILLA, 2)
    attackWith(s, ult.instanceId, GODZILLA) // コスト8 ≥ 7
    assert(s.players.p2.field.spirits.includes(weak), "ガードならLvコストは変わらない")
}

console.log("=== 3. 32：【超装甲：紫】持ちはLvコスト+2を防ぐ ===")
{
    const s = game("wis4")
    const ult = put(s, "p1", WISTERIA, 1)
    const armored = put(s, "p2", ARMOR, 1) // 素ならLv1コスト1→3で消滅する
    const plain = put(s, "p2", VANILLA, 1)
    attackWith(s, ult.instanceId, VANILLA)
    assert(s.players.p2.field.spirits.includes(armored), "紫の発生源の効果を受けない")
    assert(!s.players.p2.field.spirits.includes(plain), "【装甲】を持たないスピリットは消滅する")
}

console.log("=== 4. 44：破壊されない（相手の効果・BP比べ）。消滅は防げない ===")
{
    const s = game("gz1")
    const gz = put(s, "p2", GODZILLA, 1)
    const other = put(s, "p2", VANILLA, 1)
    destroySpirit(s, "p2", gz.instanceId)
    destroySpirit(s, "p2", other.instanceId)
    assert(s.players.p2.field.spirits.includes(gz), "効果による破壊を受けない")
    assert(!s.players.p2.field.spirits.includes(other), "ほかのスピリットは破壊される")
    destroySpirit(s, "p2", gz.instanceId, "deplete")
    assert(!s.players.p2.field.spirits.includes(gz), "消滅（コア0）は防げない")
}
{
    const s = game("gz2")
    const ult = put(s, "p1", WISTERIA, 6) // Lv5 BP22000
    const gz = put(s, "p2", GODZILLA, 1) // Lv1 BP10000
    s.players.p2.deck = [GODZILLA, ...Array.from({ length: 39 }, () => VANILLA)] // ガードにして Lvコスト+2 を起こさない
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: ult.instanceId })
    while (s.isFlashTiming && s.battle) act(s, s.priorityPlayer, { type: "pass" })
    act(s, "p2", { type: "block", instanceId: gz.instanceId })
    while (s.isFlashTiming && s.battle) act(s, s.priorityPlayer, { type: "pass" })
    assert(s.players.p2.field.spirits.includes(gz), "BP比べに負けても破壊されない")
}

console.log("=== 5. 32-4：Lv5だけ破壊されない（Lv4は破壊される） ===")
{
    const s = game("wis5")
    const lv5 = put(s, "p1", WISTERIA, 6)
    destroySpirit(s, "p1", lv5.instanceId)
    assert(s.players.p1.field.ultimates.includes(lv5), "Lv5は破壊されない")
    const t = game("wis6")
    const lv4 = put(t, "p1", WISTERIA, 3)
    destroySpirit(t, "p1", lv4.instanceId)
    assert(!t.players.p1.field.ultimates.includes(lv4), "Lv4は破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part1192）")
