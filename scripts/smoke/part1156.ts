// smoke パート1156（BS24緑 G3：分身コアのボイド置き換え・バトル終了時のマジック回収予約・相手アルティメットのアタック誘発。docs/design/BS24_PLAN_green.md 089-1・103-2/3・X03-3・X05-3・105-3）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    handleAction,
    declareBlock,
    endTurn,
    refreshLevelAsOverrides,
    runTurnStart,
    resolveAction,
    takeLifeAndResolve,
    timedHas,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"

const MOUNTAIN = "BS24-089" // 巻き上がるダンガロ山脈（緑ネクサス・コスト3）
const CYCLE = "BS24-103" // サイクルパワー（緑マジック・コスト3・連鎖：黄）
const SHADOW = "BS24-105" // シャドーリーフ（緑マジック・コスト5・バースト）
const SIEG = "BS24-X03" // アルティメット・ジークフリーデン（赤白・コスト7）
const ATLAS = "BS24-X05" // アルティメット・カイザーアトラス（緑・コスト6）
const WASP = "BS24-065" // アルティメット・ジガワスプ（緑・コスト3・アルティメット）
const BEHEMOS = "BS24-029" // 千年獣ベヒモス・シダー（緑黄・シンボル2つ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MOUNTAIN).name === "巻き上がるダンガロ山脈" && getCard(MOUNTAIN).type === "nexus", "MOUNTAINはネクサス")
    assert(getCard(CYCLE).name === "サイクルパワー" && getCard(CYCLE).type === "magic", "CYCLEはマジック")
    assert(getCard(SHADOW).name === "シャドーリーフ" && getCard(SHADOW).type === "magic", "SHADOWはマジック")
    assert(getCard(SIEG).name === "アルティメット・ジークフリーデン" && getCard(SIEG).type === "ultimate" && getCard(SIEG).cost === 7, "SIEGはコスト7のアルティメット")
    assert(getCard(ATLAS).name === "アルティメット・カイザーアトラス" && getCard(ATLAS).type === "ultimate" && getCard(ATLAS).cost === 6, "ATLASはコスト6のアルティメット")
    assert(getCard(WASP).type === "ultimate", "WASPはアルティメット")
    assert(getCard(BEHEMOS).symbol.includes("yellow"), "BEHEMOSは黄シンボルを持つ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const bunshinCount = (s: GameState, pid: PlayerId): number => s.players[pid].field.spirits.filter((x) => x.bunshinOf !== undefined).length

console.log("=== 1. BS24-089 リザーブ0でもボイドからコアを置いて分身が出る（Q22562） ===")
{
    const s = game("case1")
    putNexus(s, "p1", MOUNTAIN, 0) // Lv1
    s.players.p1.reserve = 0
    resolveAction(s, "p1", null, { type: "bunshin", max: 1 })
    assert(bunshinCount(s, "p1") === 1, "分身スピリットが1体出る")
    assert(s.players.p1.field.spirits.filter((x) => x.bunshinOf !== undefined).every((x) => x.cores === 1), "分身のコアはボイドから1個")
    assert(s.players.p1.reserve === 0, "リザーブのコアは減らない")
    // ターン中何度でも（Q22570）
    resolveAction(s, "p1", null, { type: "bunshin", max: 1 })
    assert(bunshinCount(s, "p1") === 2, "同じターンの2回目もボイドから置ける")
}

console.log("=== 2. BS24-089 が無ければリザーブ0では分身は出ない ===")
{
    const s = game("case2")
    s.players.p1.reserve = 0
    resolveAction(s, "p1", null, { type: "bunshin", max: 1 })
    assert(bunshinCount(s, "p1") === 0, "ネクサスが無ければリザーブ0では分身は出ない")
}

console.log("=== 3. BS24-089 確認で断ればリザーブから払う（Q22573） ===")
{
    const s = game("case3", true)
    putNexus(s, "p1", MOUNTAIN, 0)
    s.players.p1.reserve = 3
    resolveAction(s, "p1", null, { type: "bunshin", max: 1 })
    assert(s.pendingChoice?.options?.includes("ボイドから置く") === true, "ボイドから置くかの確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "リザーブから置く" })
    handleAction(s, "p1", { type: "resolveChoice", option: "1" }) // 枚数
    handleAction(s, "p1", { type: "resolveChoice", option: "1" }) // 1体に置くコアの数
    assert(bunshinCount(s, "p1") === 1, "断ってもリザーブから払えば分身は出る")
    assert(s.players.p1.reserve === 2, "リザーブから1個払っている")
}

console.log("=== 4. BS24-103 アタックステップのバトルで使えばバトル終了時に手札へ戻る ===")
{
    const s = game("case4")
    const behemos = put(s, "p1", BEHEMOS, 1) // 黄シンボル（連鎖の条件）
    const enemy = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CYCLE]
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: behemos.instanceId }) === null, "アタック宣言できる")
    while (s.isFlashTiming && s.priorityPlayer === "p2") act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: behemos.instanceId }) === null, "フラッシュでサイクルパワーを使える")
    assert(timedHas(s, behemos, "bp"), "BP+2000が付く")
    while (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
    takeLifeAndResolve(s, "p2")
    assert(s.battle === null, "バトルが終わっている")
    assert(s.players.p1.hand.includes(CYCLE), "バトル終了時にトラッシュから手札へ戻る")
    assert(!s.players.p1.trashCards.includes(CYCLE), "トラッシュに残っていない")
    assert(s.players.p2.life === 3, "バトルは通常どおり解決している（ベヒモスのシンボル2つぶんライフが減る）")
}

console.log("=== 5. BS24-103 メインステップで使えば戻らない（BP+2000は発揮する） ===")
{
    const s = game("case5")
    const behemos = put(s, "p1", BEHEMOS, 1)
    s.players.p1.hand = [CYCLE]
    const r = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: behemos.instanceId })
    assert(r === null, `メインステップでもフラッシュ効果は使える（${String(r)}）`)
    assert(timedHas(s, behemos, "bp"), "BP+2000は発揮する")
    assert(!s.players.p1.hand.includes(CYCLE) && s.players.p1.trashCards.includes(CYCLE), "メインステップではバトル終了時の回収は発揮せずトラッシュへ行く")
}

console.log("=== 6. BS24-103 黄シンボルが無ければ戻らない ===")
{
    const s = game("case6")
    const attacker = put(s, "p1", VANILLA, 1) // 黄シンボル無し
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [CYCLE]
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック宣言できる")
    while (s.isFlashTiming && s.priorityPlayer === "p2") act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: attacker.instanceId }) === null, "フラッシュでサイクルパワーを使える")
    while (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
    takeLifeAndResolve(s, "p2")
    assert(!s.players.p1.hand.includes(CYCLE) && s.players.p1.trashCards.includes(CYCLE), "黄シンボルが無ければ手札へ戻らない")
}

console.log("=== 7. BS24-X03 相手のアルティメットのアタックで手札のアルティメットを破棄して回復する ===")
{
    const s = game("case7")
    const sieg = put(s, "p1", SIEG, 3) // Lv4
    sieg.isRested = true
    s.players.p1.hand = [WASP]
    const wasp = put(s, "p2", WASP, 1) // Lv3
    endTurn(s)
    act(s, "p2", { type: "nextPhase" })
    assert(act(s, "p2", { type: "attack", instanceId: wasp.instanceId }) === null, "相手のアルティメットがアタックできる")
    while (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
    assert(!sieg.isRested, "手札のアルティメットを破棄して回復する")
    assert(!s.players.p1.hand.includes(WASP) && s.players.p1.trashCards.includes(WASP), "手札のアルティメットカードを破棄している")
}

console.log("=== 8. BS24-X03 相手のスピリットのアタックでは発揮しない ===")
{
    const s = game("case8")
    const sieg = put(s, "p1", SIEG, 3)
    sieg.isRested = true
    s.players.p1.hand = [WASP]
    const enemy = put(s, "p2", VANILLA, 1)
    endTurn(s)
    act(s, "p2", { type: "nextPhase" })
    assert(act(s, "p2", { type: "attack", instanceId: enemy.instanceId }) === null, "相手のスピリットがアタックできる")
    while (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
    assert(sieg.isRested, "スピリットのアタックでは回復しない")
    assert(s.players.p1.hand.includes(WASP), "手札のアルティメットも破棄しない")
}

console.log("=== 9. BS24-X05 アルティメットがBPを比べて相手だけを破壊したときライフのコアがボイドへ ===")
{
    const s = game("case9")
    const atlas = put(s, "p1", ATLAS, 3) // Lv4・BP15000
    s.players.p2.deck[0] = BEHEMOS // コスト9＝Uトリガーはヒットしない（ヒット効果でブロッカーが疲労しないように）
    const blocker = put(s, "p2", VANILLA, 1) // BP1000
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: atlas.instanceId }) === null, "アタック宣言できる")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロックできる")
    while (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "ブロッカーは破壊されている")
    assert(s.players.p2.life === 4, "相手のライフが減る")
    assert(s.players.p2.reserve === 11, "減ったコアはボイドへ行く（増えるのは破壊されたブロッカーのコア1個ぶんだけ）")
}

console.log("=== 10. BS24-X05 Lv3では発揮しない ===")
{
    const s = game("case10")
    const atlas = put(s, "p1", ATLAS, 1) // Lv3
    s.players.p2.deck[0] = BEHEMOS // コスト9＝Uトリガーはヒットしない
    const blocker = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: atlas.instanceId }) === null, "アタック宣言できる")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロックできる")
    while (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
    assert(s.players.p2.life === 5, "Lv3ではライフは減らない")
}

console.log("=== 11. BS24-105 分身2体なら相手のスピリット3体を同時に疲労させる（Q25270） ===")
{
    const s = game("case11")
    s.players.p1.reserve = 10
    resolveAction(s, "p1", null, { type: "bunshin", max: 2 })
    assert(bunshinCount(s, "p1") === 2, "分身が2体いる")
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    const c = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "exhaust", count: 1, countCounter: { plus: [{ ownSpirits: { bunshin: true } }, 1] } })
    assert(a.isRested && b.isRested && c.isRested, "1体＋分身2体ぶんの3体が疲労する")
}

console.log("=== 12. BS24-105 分身が0体なら1体だけ疲労させる ===")
{
    const s = game("case12")
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", null, { type: "exhaust", count: 1, countCounter: { plus: [{ ownSpirits: { bunshin: true } }, 1] } })
    assert(a.isRested !== b.isRested, "1体だけ疲労する")
}

console.log("=== 13. BS24-103 の回収は同じバトルの【光芒】より先に解決される ===")
{
    const s = game("case13")
    const KOBO = "BS17-039" // イラス・バード（黄・Lv1から【光芒】）
    const bird = put(s, "p1", KOBO, 1) // Lv1・BP3000・黄シンボル（連鎖の条件）
    const blocker = put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [CYCLE]
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: bird.instanceId }) === null, "アタック宣言できる")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロックできる")
    while (s.isFlashTiming && s.priorityPlayer === "p2") act(s, "p2", { type: "pass" })
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: bird.instanceId }) === null, "フラッシュ②でサイクルパワーを使える")
    while (s.isFlashTiming) act(s, s.priorityPlayer, { type: "pass" })
    assert(s.battle === null, "バトルが終わっている")
    assert(s.players.p1.hand.includes(CYCLE), "バトル終了時にトラッシュから手札へ戻る")
    const cycleLine = s.log.findIndex((l) => l.includes("サイクルパワーをトラッシュから手札に戻した"))
    assert(cycleLine !== -1, "103の回収のログがある")
    // 【光芒】が先に解決されていたら【光芒】のログで戻り、103は「トラッシュになかった」になる。
    // 103が先なら【光芒】はトラッシュに戻すカードが無く、ログを出さない
    assert(!s.log.some((l) => l.includes("【光芒】") && l.includes("手札に戻した")), "【光芒】の出番は無い（103が先に戻している）")
}

console.log("すべてのチェックに合格しました 🎉（part1156）")
