// smoke パート1367（BS31 u05：F1 の続き symbolAddGrant の selfHasSoulCore 条件＋F4 subjectBlockingSelf。issue #1149）
// SD30-X01-3 はソウルコアが置かれている間だけ赤シンボルが1つ増える。
// SD29-X01-3 はソウルコアが置かれている間、今のバトルのブロッカーが消滅/破壊されたとき相手のライフが1減る（Q16752）。
// 同時破壊でも発揮は1回（Q22359）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"
import { instanceSymbolCount } from "../../shared/rules"

const EAST = "SD29-012" // No.13 イーストキャピタル（赤・ネクサス）
const SENGOKU = "SD29-X01" // センゴク・グレンドラゴン（赤・Lv2 BP7000）
const SIEGFRIED = "SD30-X01" // 戦国ジークフリード（赤・Lv2 BP10000）
const DABUHORN = "SD30-002" // 双角竜ダブホーン（赤・Lv2 BP7000）
const DRAW_MAGIC = "SD29-014" // 陀武竜ドロー（赤・マジック・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・Lv1 BP1000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(EAST).name === "No.13 イーストキャピタル" && getCard(EAST).type === "nexus", "EASTはNo.13 イーストキャピタル")
    assert(getCard(SENGOKU).name === "センゴク・グレンドラゴン" && getCard(SIEGFRIED).name === "戦国ジークフリード", "SENGOKU/SIEGFRIED")
    assert(getCard(DABUHORN).name === "双角竜ダブホーン" && getCard(DRAW_MAGIC).type === "magic", "DABUHORN/DRAW_MAGIC")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(ULT).type === "ultimate", "VANILLA/ULT")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = false
    enableSoulCore(s)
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

// cores は通常コア数。soul=true ならソウルコアも載せる（合計 cores+1）
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    if (soul) {
        moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
        refreshLevelAsOverrides(s)
    }
    return inst
}

function attack(s: GameState, attackerId: string): void {
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
}

function closeFlash(s: GameState): void {
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === inst.instanceId)

console.log("=== 1. SD30-X01-3：ソウルコアが置かれていると赤シンボルが1つ増える ===")
{
    const s = game("siegfried-soul-symbol")
    const inst = put(s, "p1", SIEGFRIED, 2, true) // 合計3コア Lv2
    assert(instanceSymbolCount(inst) === 2, "ソウルコアが置かれている間、赤シンボルは2つ")
}
{
    const s = game("siegfried-no-soul-symbol")
    const inst = put(s, "p1", SIEGFRIED, 3) // Lv2
    assert(instanceSymbolCount(inst) === 1, "ソウルコアがなければ赤シンボルは1つのまま")
}

console.log("=== 2. SD29-X01-3：ソウルコアありでブロッカーをBP比較で破壊するとライフ-1 ===")
{
    const s = game("sengoku-soul-blocker-destroyed")
    const atk = put(s, "p1", SENGOKU, 2, true) // 合計3コア Lv2 BP7000
    const blk = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    closeFlash(s)
    assert(!onField(s, "p2", blk) && onField(s, "p1", atk), "ブロッカーが破壊され、アタッカーは残る")
    assert(s.players.p2.life === 4, "相手のライフのコア1個がリザーブに置かれる")
}

console.log("=== 3. SD29-X01-3：ソウルコアがなければライフは減らない ===")
{
    const s = game("sengoku-no-soul")
    const atk = put(s, "p1", SENGOKU, 3) // Lv2 BP7000
    const blk = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    closeFlash(s)
    assert(!onField(s, "p2", blk), "ブロッカーは破壊される")
    assert(s.players.p2.life === 5, "ソウルコアがなければライフは減らない")
}

console.log("=== 4. SD29-X01-3：ブロック後のフラッシュでコスト支払いによりブロッカーが消滅しても発揮する（Q16752） ===")
{
    const s = game("sengoku-flash-vanish")
    const atk = put(s, "p1", SENGOKU, 2, true) // 合計3コア Lv2
    const blk = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [DRAW_MAGIC]
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    const err = handleAction(s, "p2", {
        type: "castMagic",
        handIndex: 0,
        timing: "flash",
        paySources: [{ instanceId: blk.instanceId, count: 1 }],
    })
    assert(err === null, "ブロッカーのコアでマジックのコストを払える")
    assert(!onField(s, "p2", blk), "ブロッカーは消滅する")
    assert(s.players.p2.life === 4, "消滅でも相手のライフが1減る")
    closeFlash(s)
    assert(onField(s, "p1", atk) && s.players.p2.life === 4, "ブロック成立のままバトルが終わり、ライフはさらに減らない")
}

console.log("=== 5. SD29-X01-3：別の自分のスピリットのアタックでは発揮しない ===")
{
    const s = game("sengoku-not-attacker")
    put(s, "p1", SENGOKU, 2, true) // 合計3コア Lv2。アタックしない
    const atk = put(s, "p1", VANILLA, 1)
    const blk = put(s, "p2", VANILLA, 1)
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    closeFlash(s)
    assert(!onField(s, "p2", blk), "ブロッカーは相打ちで破壊される")
    assert(s.players.p2.life === 5, "発生源がアタッカーでなければライフは減らない")
}

console.log("=== 6. SD29-X01-3：相打ちでも発揮する ===")
{
    const s = game("sengoku-mutual")
    const atk = put(s, "p1", SENGOKU, 2, true) // 合計3コア Lv2 BP7000
    const blk = put(s, "p2", DABUHORN, 3) // Lv2 BP7000
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    closeFlash(s)
    assert(!onField(s, "p1", atk) && !onField(s, "p2", blk), "相打ちで両方破壊される")
    assert(s.players.p2.life === 4, "相打ちでも相手のライフが1減る")
}

console.log("=== 7. SD29-X01-3：ブロックしたのがアルティメットなら発揮しない ===")
{
    const s = game("sengoku-ultimate-blocker")
    const atk = put(s, "p1", SENGOKU, 2, true) // 合計3コア Lv2 BP7000
    const blk = put(s, "p2", ULT, 1) // Lv3 BP6000
    attack(s, atk.instanceId)
    declareBlock(s, "p2", blk.instanceId)
    closeFlash(s)
    assert(!onField(s, "p2", blk), "アルティメットのブロッカーは破壊される")
    assert(s.players.p2.life === 5, "相手のスピリットでなければライフは減らない")
}

console.log("すべてのチェックに合格しました 🎉（part1367）")
