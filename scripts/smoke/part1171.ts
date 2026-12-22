// smoke パート1171（BS25 U01・【招雷】：バトル終了時の自己破壊での手札召喚・破壊済みの発揮・
// Q4813 の召喚→破壊の順・reviveOnDestroy の destroySelf・トラッシュのサポートフラッグの帰還）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    act,
    declareBlock,
    takeLifeAndResolve,
    destroySpirit,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const TERRY = "BS25-045" // 見習い海賊テリー（青・コスト2・闘神・【招雷：3/4】）
const BUDDY = "BS25-046" // 生還者バディ（青・コスト3・護将/闘神・【招雷：5/6】）
const ARCHIBOLD = "BS25-047" // 巨人剣士アーチボルド（青・コスト4・闘神）
const FLAG = "BS25-070" // 三つ首竜の海賊旗（青・コスト3・ネクサス）
const SUPPORT = "BS25-082" // サポートフラッグ（青・コスト3・マジック）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TERRY).name === "見習い海賊テリー" && getCard(TERRY).cost === 2, "TERRYはコスト2の見習い海賊テリー")
    assert(getCard(BUDDY).name === "生還者バディ" && getCard(BUDDY).cost === 3, "BUDDYはコスト3の生還者バディ")
    assert(getCard(ARCHIBOLD).name === "巨人剣士アーチボルド" && getCard(ARCHIBOLD).cost === 4, "ARCHIBOLDはコスト4の巨人剣士アーチボルド")
    assert(getCard(FLAG).name === "三つ首竜の海賊旗" && getCard(FLAG).type === "nexus", "FLAGはネクサスの三つ首竜の海賊旗")
    assert(getCard(SUPPORT).name === "サポートフラッグ" && getCard(SUPPORT).type === "magic", "SUPPORTはマジックのサポートフラッグ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance>[] {
    return s.players[pid].field.spirits.filter((i) => i.cardId === cardId)
}

console.log("=== 1. 045-1【招雷】: アタックが通ってバトル終了時に自己破壊し手札のバディを無償召喚 ===")
{
    const s = game("shorai1")
    const terry = put(s, "p1", TERRY, 1)
    s.players.p1.hand = [BUDDY, VANILLA]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(act(s, "p1", { type: "attack", instanceId: terry.instanceId }) === null, "テリーでアタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p1.trashCards.includes(TERRY), "テリーは【招雷】の自己破壊でトラッシュへ")
    const buddy = onField(s, "p1", BUDDY)
    assert(buddy.length === 1 && buddy[0]!.summonedBy === "shorai", "手札のバディが【招雷】で無償召喚される")
    assert(!s.players.p1.hand.includes(BUDDY), "手札のバディは消えている")
    // Q4813: 召喚が先、テリーの破壊時効果（ドロー）が後
    const summonIdx = s.log.findIndex((l) => l.includes("生還者バディ") && l.includes("召喚した"))
    const drawIdx = s.log.lastIndexOf("アキラは1枚ドローした。")
    assert(summonIdx >= 0 && drawIdx > summonIdx, "Q4813: 召喚のログがテリーの破壊時ドローより前")
}

console.log("=== 2. 045-1【招雷】不成立: 手札に同じ系統の指定コストが無ければ破壊もしない ===")
{
    const s = game("shorai2")
    const terry = put(s, "p1", TERRY, 1)
    s.players.p1.hand = [VANILLA, VANILLA] // 地竜・コスト1 は候補外
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(act(s, "p1", { type: "attack", instanceId: terry.instanceId }) === null, "テリーでアタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(onField(s, "p1", TERRY).length === 1, "テリーは破壊されず場に残る")
    assert(!s.players.p1.trashCards.includes(TERRY), "トラッシュにテリーは無い")
    assert(onField(s, "p1", BUDDY).length === 0, "召喚も起きない")
}

console.log("=== 3. 070-1: バトルで破壊されたテリーの【招雷】を海賊旗が発揮する（自己破壊なし） ===")
{
    const s = game("flag1")
    const terry = put(s, "p1", TERRY, 1)
    put(s, "p1", FLAG, 1) // Lv1: e1（破壊されたときの【招雷】発揮）のみ
    s.players.p1.hand = [BUDDY, VANILLA]
    const blocker = put(s, "p2", VANILLA, 2) // Lv2 BP3000 > テリー BP2000
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(act(s, "p1", { type: "attack", instanceId: terry.instanceId }) === null, "テリーでアタック宣言")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ロクケラトプスでブロック")
    while (s.isFlashTiming && s.battle) assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュ②を閉じてバトル解決")
    assert(s.players.p1.trashCards.includes(TERRY), "テリーはバトルで破壊されトラッシュへ")
    const buddy = onField(s, "p1", BUDDY)
    assert(buddy.length === 1 && buddy[0]!.summonedBy === "shorai", "海賊旗が破壊済みテリーの【招雷】でバディを召喚")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === FLAG), "海賊旗は場に残る")
}

console.log("=== 4. 070-1 不成立: 効果による破壊では発揮しない（byBattleOnly） ===")
{
    const s = game("flag2")
    const terry = put(s, "p1", TERRY, 1)
    put(s, "p1", FLAG, 1)
    s.players.p1.hand = [BUDDY, VANILLA, VANILLA]
    destroySpirit(s, "p1", terry.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    assert(s.players.p1.trashCards.includes(TERRY), "テリーは効果で破壊されトラッシュへ")
    assert(onField(s, "p1", BUDDY).length === 0, "効果破壊では【招雷】は発揮されない")
    assert(s.players.p1.field.spirits.every((i) => i.summonedBy !== "shorai"), "召喚された個体は無い")
}

console.log("=== 5. 047-2: 闘神の破壊時にアーチボルドが自分を破壊してテリーを疲労状態で復活 ===")
{
    const s = game("revive1")
    const terry = put(s, "p1", TERRY, 1)
    put(s, "p1", ARCHIBOLD, 3) // Lv2: e2（破壊されたとき自分を破壊して復活）が見える
    s.players.p1.hand = [VANILLA, VANILLA]
    const blocker = put(s, "p2", VANILLA, 2)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(act(s, "p1", { type: "attack", instanceId: terry.instanceId }) === null, "テリーでアタック宣言")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ロクケラトプスでブロック")
    while (s.isFlashTiming && s.battle) assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュ②を閉じてバトル解決")
    const revived = onField(s, "p1", TERRY)
    assert(revived.length === 1 && revived[0]!.isRested === true, "テリーは疲労状態で場に復活している")
    assert(!s.players.p1.trashCards.includes(TERRY), "テリーはトラッシュに無い")
    assert(s.players.p1.trashCards.includes(ARCHIBOLD), "アーチボルドはコストの自己破壊でトラッシュへ")
}

console.log("=== 6. 047-2 不成立: アーチボルドLv1では復活しない ===")
{
    const s = game("revive2")
    const terry = put(s, "p1", TERRY, 1)
    put(s, "p1", ARCHIBOLD, 1) // Lv1: e2 は Lv2 から
    s.players.p1.hand = [VANILLA, VANILLA]
    const blocker = put(s, "p2", VANILLA, 2)
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(act(s, "p1", { type: "attack", instanceId: terry.instanceId }) === null, "テリーでアタック宣言")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ロクケラトプスでブロック")
    while (s.isFlashTiming && s.battle) assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュ②を閉じてバトル解決")
    assert(s.players.p1.trashCards.includes(TERRY), "テリーは破壊されたまま")
    assert(onField(s, "p1", TERRY).length === 0, "テリーは復活しない")
    assert(onField(s, "p1", ARCHIBOLD).length === 1, "アーチボルドは場に残る")
}

console.log("=== 7. 082-1: 【招雷】で召喚されたときトラッシュのサポートフラッグがコア1個で手札に戻る ===")
{
    const s = game("support1")
    const terry = put(s, "p1", TERRY, 2) // コアを1個失っても破壊（でなく消滅）になるように
    s.players.p1.hand = [BUDDY, VANILLA]
    s.players.p1.trashCards = [SUPPORT]
    const trashCoresBefore = s.players.p1.trashCores
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ進める")
    assert(act(s, "p1", { type: "attack", instanceId: terry.instanceId }) === null, "テリーでアタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(onField(s, "p1", BUDDY).length === 1, "バディが【招雷】で召喚されている")
    assert(s.players.p1.hand.includes(SUPPORT), "サポートフラッグは手札に戻っている")
    assert(!s.players.p1.trashCards.includes(SUPPORT), "トラッシュにサポートフラッグは無い")
    assert(s.players.p1.trashCores === trashCoresBefore + 1, "フィールドのコア1個がトラッシュへ置かれた")
    assert(s.players.p1.trashCards.includes(TERRY), "テリーは【招雷】の自己破壊でトラッシュへ")
}

console.log("=== 8. 082-1 不成立: 通常召喚ではサポートフラッグは戻らない ===")
{
    const s = game("support2")
    s.players.p1.hand = [BUDDY, VANILLA]
    s.players.p1.trashCards = [SUPPORT]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "バディを通常召喚")
    assert(onField(s, "p1", BUDDY).length === 1, "バディは召喚されている")
    assert(s.players.p1.trashCards.includes(SUPPORT), "サポートフラッグはトラッシュのまま")
    assert(!s.players.p1.hand.includes(SUPPORT), "手札に戻っていない")
}

console.log("すべてのチェックに合格しました 🎉（part1171）")
