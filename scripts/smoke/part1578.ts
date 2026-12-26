// smoke パート1578（BS35-X03 酉の十二神皇ゲイル・フェニックス：【封印】・【封印中】【飛翔】blockableWhileRested＋バトル終了時1コスト支払いで回復・Lv2アタック時BP+5000。STAGE4_KEYWORDS.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { spiritHasLabeledKeyword } from "../../shared/rules/keywordState"

const TARGET = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・スピリット・コスト7・系統：神皇/爪鳥・Lv1:1/10000, Lv2:3/13000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const ARMOR_GREEN = "BS26-026" // 運命姫神スクルド（白・スピリット・コスト4・【超装甲：緑/白】）
const ULT = "BS25-052" // アルティメット・ジークヴルム（赤・アルティメット・コスト6）
const JUKKAN = "BS35-031" // 辛騎士ヴァン・イーグル（緑・スピリット・コスト5・系統：十冠/爪鳥）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "酉の十二神皇ゲイル・フェニックス" && getCard(TARGET).type === "spirit", "TARGETは酉の十二神皇ゲイル・フェニックス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ARMOR_GREEN).name === "運命姫神スクルド" && getCard(ARMOR_GREEN).type === "spirit", "ARMOR_GREENは運命姫神スクルド")
    assert(getCard(ULT).name === "アルティメット・ジークヴルム" && getCard(ULT).type === "ultimate", "ULTはアルティメット・ジークヴルム")
    assert(getCard(JUKKAN).name === "辛騎士ヴァン・イーグル" && getCard(JUKKAN).family.includes("十冠"), "JUKKANは十冠を持つ")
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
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

function placeSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    inst.soulCoreOn = true
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}

function sealOwnLife(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "life" }
}

function closeFlash(s: GameState): void {
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃フラッシュパス")
}

console.log("=== 1. ラベルキーワード保持（【封印】【飛翔】） ===")
{
    const s = game("labels")
    const me = put(s, "p1", TARGET, 1)
    assert(spiritHasLabeledKeyword(s, "p1", me, "fuuin"), "【封印】ラベルを持つ")
    assert(spiritHasLabeledKeyword(s, "p1", me, "hishou"), "【飛翔】ラベルを持つ")
}

console.log("=== 2. 【封印】アタック時：ソウルコアを自分のライフに置ける ===")
{
    const s = game("fuuin-exec")
    const me = put(s, "p1", TARGET, 2)
    placeSoulOn(s, "p1", me)
    const lifeBefore = s.players.p1.life
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック宣言")
    assert(s.players.p1.soulCore?.zone === "life", "ソウルコアがライフへ移動する")
    assert(s.players.p1.life === lifeBefore + 1, "ライフが1増える")
    assert(me.cores === 1 && !me.soulCoreOn, "自身からソウルコアが1個減る")
}

console.log("=== 3. 【封印中】【飛翔】アタック時：疲労状態のスピリット・超装甲：緑・アルティメットでブロックできる（Q5829・Q5830） ===")
{
    const s = game("hishou-block-rested")
    const me = put(s, "p1", TARGET, 1)
    sealOwnLife(s, "p1")
    const restedSpirit = put(s, "p2", VANILLA, 1)
    restedSpirit.isRested = true
    const restedArmor = put(s, "p2", ARMOR_GREEN, 1)
    restedArmor.isRested = true
    const restedUlt = putUltimate(s, "p2", ULT, 1)
    restedUlt.isRested = true

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "封印中でアタック宣言")
    assert(timedHas(s, me, "blockableWhileRested"), "自身に blockableWhileRested が付く")
    closeFlash(s)

    assert(canBlock(s, "p2", restedSpirit, "p1", me) === null, "疲労状態のスピリットがブロック可能と判定される")
    assert(canBlock(s, "p2", restedArmor, "p1", me) === null, "【超装甲：緑/白】を持つ疲労スピリットもブロック可能と判定される（Q5830）")
    assert(canBlock(s, "p2", restedUlt, "p1", me) === null, "疲労状態のアルティメットもブロック可能と判定される（Q5829）")
    // 実際に疲労スピリットでブロック宣言が受理される
    assert(handleAction(s, "p2", { type: "block", instanceId: restedSpirit.instanceId }) === null, "疲労状態のスピリットでブロック宣言が受理される")
}

console.log("=== 4. 【封印中】【飛翔】動かない場面：封印していなければ疲労ブロック不可 ===")
{
    const s = game("hishou-not-sealed")
    const me = put(s, "p1", TARGET, 1)
    // ソウルコアはリザーブのまま（封印中でない）
    const restedSpirit = put(s, "p2", VANILLA, 1)
    restedSpirit.isRested = true
    const restedUlt = putUltimate(s, "p2", ULT, 1)
    restedUlt.isRested = true

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "非封印でアタック宣言")
    assert(!timedHas(s, me, "blockableWhileRested"), "非封印では blockableWhileRested が付かない")
    closeFlash(s)

    assert(canBlock(s, "p2", restedSpirit, "p1", me) !== null, "非封印なら疲労スピリットはブロック不可")
    assert(canBlock(s, "p2", restedUlt, "p1", me) !== null, "非封印なら疲労アルティメットはブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: restedSpirit.instanceId }) !== null, "非封印で疲労ブロック宣言は拒否される")
}

console.log("=== 5. 【封印中】【飛翔】動かない場面：ほかのスピリットのアタックは疲労ブロック不可 ===")
{
    const s = game("hishou-other-attacker")
    put(s, "p1", TARGET, 1)
    const other = put(s, "p1", VANILLA, 1)
    sealOwnLife(s, "p1")
    const restedSpirit = put(s, "p2", VANILLA, 1)
    restedSpirit.isRested = true

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: other.instanceId }) === null, "別スピリットでアタック宣言")
    closeFlash(s)

    assert(canBlock(s, "p2", restedSpirit, "p1", other) !== null, "別スピリットのアタックは疲労スピリットでブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: restedSpirit.instanceId }) !== null, "別スピリットへの疲労ブロック宣言は拒否される")
}

console.log("=== 6. バトル終了時（対話あり）：1コスト払うと回復、払わなければ疲労のまま ===")
{
    // 6-a: 1コスト払う → 回復する
    const s1 = game("battle-end-pay", true)
    const me1 = put(s1, "p1", TARGET, 1)
    sealOwnLife(s1, "p1")
    const reserveBefore = s1.players.p1.reserve
    const trashBefore = s1.players.p1.trashCores

    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId }) === null, "アタック宣言")
    assert(s1.pendingChoice === null, "【飛翔】アタック時（blockableWhileRested）は強制発揮で確認なし")
    closeFlash(s1)
    assert(handleAction(s1, "p2", { type: "takeLife" }) === null, "ライフで受ける")

    // バトル終了時に確認が出る（1コスト支払うか）
    assert(s1.pendingChoice !== null && s1.pendingChoice.pid === "p1", "バトル終了時に1コスト支払いの確認が出る")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動確認で「発動する」を選ぶ")
    if (s1.pendingChoice?.effectCostPay !== undefined) {
        assert(handleAction(s1, "p1", { type: "resolveChoice", option: "支払う" }) === null, "リザーブから1コスト支払う")
    }
    // 「1コスト支払う」は場のコアからも払えるので、出どころを聞かれる（COST_MODEL.md）
    assert(s1.pendingChoice?.candidates.includes(me1.instanceId) === true, "場のコアからも払える")
    assert(handleAction(s1, "p1", { type: "resolveChoice", instanceId: "__reserve__p1" }) === null, "リザーブから払う")
    assert(s1.pendingChoice === null, "選択が完了する")
    assert(!me1.isRested, "1コスト支払ったので回復する")
    assert(
        s1.players.p1.reserve === reserveBefore - 1 && s1.players.p1.trashCores === trashBefore + 1,
        `リザーブから1コアがトラッシュへ移る（reserve: ${reserveBefore}→${s1.players.p1.reserve}, trashCores: ${trashBefore}→${s1.players.p1.trashCores}）`,
    )
    assert(!timedHas(s1, me1, "blockableWhileRested"), "バトル終了後に blockableWhileRested が消える")

    // 6-b: 確認で払わない → 疲労のまま
    const s2 = game("battle-end-decline", true)
    const me2 = put(s2, "p1", TARGET, 1)
    sealOwnLife(s2, "p1")
    const reserveBefore2 = s2.players.p1.reserve
    const trashBefore2 = s2.players.p1.trashCores

    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId }) === null, "アタック宣言")
    closeFlash(s2)
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "ライフで受ける")

    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "バトル終了時に確認が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "払わない（スキップ）を選ぶ")
    assert(s2.pendingChoice === null, "選択が完了する")
    assert(me2.isRested, "払わなかったので疲労のまま")
    assert(s2.players.p1.reserve === reserveBefore2 && s2.players.p1.trashCores === trashBefore2, "コアが減らない")

    // 6-c: 封印していなければバトル終了時に確認も出ず疲労のまま
    const s3 = game("battle-end-unsealed", true)
    const me3 = put(s3, "p1", TARGET, 1)
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId }) === null, "非封印でアタック宣言")
    closeFlash(s3)
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s3.pendingChoice === null, "非封印ではバトル終了時の回復確認は出ない")
    assert(me3.isRested, "非封印では疲労のまま")
}

console.log("=== 7. Lv2 アタック時：系統「神皇」/「十冠」の自分スピリット1体につきBP+5000 ===")
{
    const s = game("lv2-bp")
    const me = put(s, "p1", TARGET, 3) // Lv2 (BP13000)
    put(s, "p1", JUKKAN, 1) // 十冠
    put(s, "p1", VANILLA, 1) // 対象外
    assert(effectiveBp(s, "p1", me) === 13000, "アタック前は基本BP13000")

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "Lv2でアタック宣言")
    assert(effectiveBp(s, "p1", me) === 23000, "神皇(自身1)+十冠(1)=2体でBP+10000され23000になる")

    // Lv1では加算されない
    const sLv1 = game("lv1-bp")
    const meLv1 = put(sLv1, "p1", TARGET, 1) // Lv1 (BP10000)
    put(sLv1, "p1", JUKKAN, 1)
    assert(handleAction(sLv1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(sLv1, "p1", { type: "attack", instanceId: meLv1.instanceId }) === null, "Lv1でアタック宣言")
    assert(effectiveBp(sLv1, "p1", meLv1) === 10000, "Lv1ではBP+5000されない")
}

console.log("すべてのチェックに合格しました 🎉（part1578）")
