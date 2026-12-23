// smoke パート1904（煌臨編 段2 u21：BS41-067・BS41-095・SD39-012・SD39-014・SD39-X01 と部品5つ。issue #1968）
import {
    assert,
    createGame,
    createInstance,
    fireStepTriggers,
    fireSummonTrigger,
    getCard,
    handleAction,
    lockedFor,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { instanceSymbolColors } from "../../shared/rules/symbols"

const JINBEI = "BS41-067" // 大海賊ジンベイダー（青・スピリット・コスト5）
const WAVE = "BS41-095" // ジャイアントタイダルウェーブ（青・マジック・コスト5）
const GOLD = "SD39-012" // ラインの黄金（白・ネクサス・コスト3）
const BALMUNG = "SD39-014" // バルムンクショット（白・マジック・コスト5）
const SIEG = "SD39-X01" // 秩序龍機νジークフリード（白・スピリット・コスト9・古竜/武装）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const KAIZOKU = "BS11-042" // 海賊ラッコルセア（青・コスト2・名前に「海賊」）
const PIRATE5 = "BS26-043" // 星海の海賊ペルセース（コスト5・名前に「海賊」）
const PIRATE7 = "BS12-X06" // 海賊王レヴィアダン（コスト7）
const BRAVE3 = "BS10-061" // 剣鎧竜バスター・ドラゴン（ブレイヴ・コスト3）
const ULT1 = "BSC17-001" // アルティメット・ブレイドラ（アルティメット・コスト1）
const DRAW = "BS01-038" // スケル・バイパー（妖蛇・召喚時1ドロー）
const BUSOU = "SD39-003" // 秩序軍ソルダー・アズール（武装のみ・召喚時バウンス／破棄時無償召喚）
const BUSOU_KIJIN = "SD39-005" // 白の探索者WG-7（武装・機人・召喚時オープン）
const BRAVE_BUSOU = "BS10-070" // 鎧馬アルファズル（ブレイヴ・武装・召喚時バウンス）
const IMAJIN = "BS35-067" // 武龍魔神（異魔神ブレイヴ・コスト5）
const HOST6 = "BS41-069" // ジャイアントヒーロー マーベラス（コスト6）
const BRAVE_WHITE = "BS21-061" // 衛星機パイオニア・V（ブレイヴ・白シンボル合体条件）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(JINBEI).name === "大海賊ジンベイダー" && getCard(JINBEI).cost === 5, "BS41-067確認")
    assert(getCard(WAVE).name === "ジャイアントタイダルウェーブ" && getCard(WAVE).type === "magic", "BS41-095確認")
    assert(getCard(GOLD).name === "ラインの黄金" && getCard(GOLD).type === "nexus", "SD39-012確認")
    assert(getCard(BALMUNG).name === "バルムンクショット" && getCard(BALMUNG).type === "magic", "SD39-014確認")
    assert(getCard(SIEG).name === "秩序龍機νジークフリード" && getCard(SIEG).family.includes("武装"), "SD39-X01確認")
    assert(getCard(KAIZOKU).name.includes("海賊") && getCard(PIRATE5).cost === 5, "海賊フィクスチャ確認")
    assert(getCard(BRAVE3).type === "brave" && getCard(BRAVE3).cost === 3, "ブレイヴコスト3確認")
    assert(getCard(ULT1).type === "ultimate" && getCard(ULT1).cost === 1, "アルティメットコスト1確認")
    assert(getCard(BUSOU).family.join() === "武装" && getCard(BUSOU_KIJIN).family.includes("機人"), "武装フィクスチャ確認")
    assert(getCard(IMAJIN).family.includes("異魔神"), "異魔神確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, brave)
    refreshLevelAsOverrides(s)
    return brave
}

function drain(s: GameState): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 50) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options?.[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        else if (ch.candidates[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        else break
    }
}

// ============================================================
// 1. BS41-095 ジャイアントタイダルウェーブ
// ============================================================
console.log("=== 1a. BS41-095: ブレイヴのコストを無視した合計6まで破壊＋バースト封じ ===")
{
    const s = game("095-1a")
    const attacker = put(s, "p1", VANILLA, 1)
    const host = put(s, "p2", PIRATE5, 1) // コスト5
    combine(s, "p2", host, BRAVE3) // 合体後コスト8だが重みは5
    const ult = put(s, "p2", ULT1, 1) // コスト1（5+1=6ちょうど）
    s.players.p1.hand = [WAVE]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `フラッシュ使用が通る（${String(err)}）`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === host.instanceId), "合体ホスト（重み5）が破壊された")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId), "アルティメット（重み1）も破壊された")
    assert(lockedFor(s, "p2", "burst"), "破壊したのでこのバトル相手はバーストを発動できない")
}

console.log("=== 1b. BS41-095: 合計6を超える対象だけでは破壊できず封じもしない ===")
{
    const s = game("095-1b")
    const attacker = put(s, "p1", VANILLA, 1)
    const big = put(s, "p2", PIRATE7, 1) // コスト7 > 6
    s.players.p1.hand = [WAVE]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === big.instanceId), "コスト7は破壊されない")
    assert(!lockedFor(s, "p2", "burst"), "破壊していないのでバースト封じは掛からない")
}

// ============================================================
// 2. BS41-067 大海賊ジンベイダー
// ============================================================
console.log("=== 2a. BS41-067: 《煌臨：「海賊」》は「海賊」スピリットにだけ重ねられる ===")
{
    const s = game("067-2a")
    const base = put(s, "p1", KAIZOKU, 1)
    s.players.p1.hand = [JINBEI]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(err === null && base.cardId === JINBEI, `「海賊」に《煌臨》できる（${String(err)}）`)
    assert((base.kourinOrigins ?? []).includes(KAIZOKU), "煌臨元に海賊ラッコルセアが入る")

    const s2 = game("067-2a-ng")
    const vanilla = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [JINBEI]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: vanilla.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const err2 = handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: vanilla.instanceId })
    assert(err2 !== null && vanilla.cardId === VANILLA, "「海賊」でないスピリットには《煌臨》できない")
}

console.log("=== 2b. BS41-067 Lv2: 「海賊」すべて青シンボル2＋相手効果破壊無効（後から出たものにも） ===")
{
    const s = game("067-2b")
    const jinbei = put(s, "p1", JINBEI, 4) // Lv2
    jinbei.kourinOrigins = [KAIZOKU]
    const pirate = put(s, "p1", PIRATE5, 1)
    const plain = put(s, "p1", VANILLA, 1)
    const oppPirate = put(s, "p2", KAIZOKU, 1)
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: jinbei.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: jinbei.instanceId, effectId: "BS41-067-e2" })
    assert(err === null, `アタック時フラッシュ起動が通る（${String(err)}）`)
    assert(s.players.p1.trashCards.includes(KAIZOKU), "煌臨元1枚を破棄した")
    assert(instanceSymbolColors(pirate).join() === "blue,blue", `「海賊」は青シンボル2つ（実際: ${instanceSymbolColors(pirate).join()}）`)
    assert(instanceSymbolColors(jinbei).join() === "blue,blue", "自身も青シンボル2つ")
    assert(instanceSymbolColors(plain).join() === "red", "「海賊」でない自分のスピリットは変わらない")
    assert(instanceSymbolColors(oppPirate).length === 1, "相手の「海賊」は変わらない")
    // 後から出た「海賊」にも効く（対象固定でない）
    const late = put(s, "p1", KAIZOKU, 1)
    assert(instanceSymbolColors(late).join() === "blue,blue", "後から出た「海賊」も青シンボル2つ")
    // 相手の効果では破壊されない
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, pirate.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === pirate.instanceId), "相手の効果で破壊されない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, late.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === late.instanceId), "後から出た「海賊」も相手の効果で破壊されない")
    // 自分の効果では破壊される
    resolveAction(s, "p1", null, { type: "destroy", count: 1, side: "own" }, pirate.instanceId, ["blue"], "magic")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === pirate.instanceId), "自分の効果では破壊される")
}

console.log("=== 2c. BS41-067: Lv1／煌臨元なしでは起動できない ===")
{
    const s = game("067-2c-lv1")
    const jinbei = put(s, "p1", JINBEI, 1) // Lv1
    jinbei.kourinOrigins = [KAIZOKU]
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: jinbei.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: jinbei.instanceId, effectId: "BS41-067-e2" }) !== null, "Lv1では起動できない")

    const s2 = game("067-2c-noorigin")
    const jinbei2 = put(s2, "p1", JINBEI, 4) // Lv2・煌臨元なし
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: jinbei2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: jinbei2.instanceId, effectId: "BS41-067-e2" }) !== null, "煌臨元が無ければ起動できない")
}

// ============================================================
// 3. SD39-012 ラインの黄金
// ============================================================
console.log("=== 3a. SD39-012: 「武装」以外を持つスピリットの召喚時だけ止まる ===")
{
    const s = game("012-3a")
    put(s, "p1", GOLD, 0) // Lv1
    const draw = put(s, "p1", DRAW, 1) // 妖蛇
    const handBefore = s.players.p1.hand.length
    fireSummonTrigger(s, "p1", draw)
    assert(s.players.p1.hand.length === handBefore, "「武装」以外（妖蛇）の召喚時は発揮されない")

    const busouKijin = put(s, "p2", BUSOU_KIJIN, 1) // 武装・機人（Q24218）
    const deckBefore = s.players.p2.deck.length
    fireSummonTrigger(s, "p2", busouKijin)
    assert(s.players.p2.deck.length === deckBefore && !s.pendingChoice, "「武装・機人」も止まる（相手側も）")

    const busou = put(s, "p1", BUSOU, 1) // 武装のみ
    const opp = put(s, "p2", VANILLA, 1)
    const p2Before = s.players.p2.field.spirits.length
    fireSummonTrigger(s, "p1", busou)
    assert(s.players.p2.field.spirits.length === p2Before - 1 && s.players.p2.hand.length === 1, "「武装」のみの召喚時は発揮される")
    void opp

    const brave = put(s, "p1", BRAVE_BUSOU, 1) // ブレイヴは「スピリット」でない
    put(s, "p2", VANILLA, 1)
    const p2Before2 = s.players.p2.field.spirits.length
    fireSummonTrigger(s, "p1", brave)
    assert(s.players.p2.field.spirits.length === p2Before2 - 1, "ブレイヴの召喚時は止まらない")
}

console.log("=== 3b. SD39-012 Lv2 相手エンド: ライフが減っていなければドローかコア ===")
{
    const s = game("012-3b")
    put(s, "p1", GOLD, 2) // Lv2
    const handBefore = s.players.p1.hand.length
    s.turnPlayer = "p2"
    fireStepTriggers(s, "end")
    drain(s)
    assert(s.players.p1.hand.length === handBefore + 1, "相手エンドに1枚ドローした（自動選択）")

    const s2 = game("012-3b-lost")
    put(s2, "p1", GOLD, 2)
    s2.lifeLostThisTurn = { p1: true }
    const handBefore2 = s2.players.p1.hand.length
    const reserveBefore2 = s2.players.p1.reserve
    s2.turnPlayer = "p2"
    fireStepTriggers(s2, "end")
    drain(s2)
    assert(s2.players.p1.hand.length === handBefore2 && s2.players.p1.reserve === reserveBefore2, "ライフが減ったターンは発揮しない")

    const s3 = game("012-3b-lv1")
    put(s3, "p1", GOLD, 0) // Lv1
    const handBefore3 = s3.players.p1.hand.length
    s3.turnPlayer = "p2"
    fireStepTriggers(s3, "end")
    drain(s3)
    assert(s3.players.p1.hand.length === handBefore3, "Lv1ではエンド効果は発揮しない")
}

// ============================================================
// 4. SD39-014 バルムンクショット
// ============================================================
console.log("=== 4a. SD39-014: バウンス→好きなだけ分離→分離数だけデッキ下 ===")
{
    const s = game("014-4a")
    const attacker = put(s, "p1", VANILLA, 1)
    const host1 = put(s, "p1", VANILLA, 1)
    combine(s, "p1", host1, BRAVE3)
    const host2 = put(s, "p1", VANILLA, 1)
    combine(s, "p1", host2, BRAVE_BUSOU)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", KAIZOKU, 1)
    const opp3 = put(s, "p2", DRAW, 1)
    s.players.p1.hand = [BALMUNG]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `フラッシュ使用が通る（${String(err)}）`)
    assert(s.players.p1.field.combinedBraves.length === 0, "合体ブレイヴ2つとも分離された")
    // ①手札1体＋③デッキ下2体で相手の場は0体
    assert(s.players.p2.field.spirits.length === 0, `相手スピリット3体すべて場を離れた（残り${s.players.p2.field.spirits.length}）`)
    assert(s.players.p2.hand.length === 1, "1体は手札に戻った")
    void opp1; void opp2; void opp3
}

console.log("=== 4b. SD39-014: 異魔神は1つと数え両方から分離（Q26630）／0分離なら③は0 ===")
{
    const s = game("014-4b", true)
    const attacker = put(s, "p1", VANILLA, 1)
    const left = put(s, "p1", PIRATE5, 1)
    const right = put(s, "p1", HOST6, 1)
    const imajin = createInstance(IMAJIN, s.turn, 0)
    attachBrave(s, "p1", left, imajin, { slot: "left" })
    attachBrave(s, "p1", right, imajin, { slot: "right" })
    refreshLevelAsOverrides(s)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", KAIZOKU, 1)
    s.players.p1.hand = [BALMUNG]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    // ①の対象選択→分離選択（異魔神1候補）→③の順
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const ch = s.pendingChoice
        if (ch.candidates.includes(imajin.instanceId)) {
            assert(ch.candidates.filter((id) => id === imajin.instanceId).length === 1, "異魔神は候補に1つだけ出る")
            handleAction(s, ch.pid, { type: "resolveChoice", instanceId: imajin.instanceId })
        } else if (ch.candidates[0] !== undefined) {
            handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        } else if (ch.options?.[0] !== undefined) {
            handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        } else break
    }
    assert(s.players.p1.field.combinedBraves.length === 0, "異魔神が両ホストから分離された")
    assert((left.braveRefs ?? []).length === 0 && (right.braveRefs ?? []).length === 0, "左右どちらの合体も解けた")
    // ①手札1＋③デッキ下1（分離1つ分）で相手は0体
    assert(s.players.p2.field.spirits.length === 0, "分離1つ分だけデッキ下に戻した")

    // 0分離：①で戻した記録に引っ張られず③は0体
    const s2 = game("014-4b-zero", true)
    const attacker2 = put(s2, "p1", VANILLA, 1)
    const host = put(s2, "p1", VANILLA, 1)
    combine(s2, "p1", host, BRAVE3)
    put(s2, "p2", VANILLA, 1)
    const stay = put(s2, "p2", KAIZOKU, 1)
    s2.players.p1.hand = [BALMUNG]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: attacker2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    guard = 0
    while (s2.pendingChoice && guard++ < 20) {
        const ch = s2.pendingChoice
        const braveCand = ch.candidates.find((id) => s2.players.p1.field.combinedBraves.some((b) => b.instanceId === id))
        if (braveCand !== undefined) handleAction(s2, ch.pid, { type: "resolveChoice" }) // 分離しない
        else if (ch.candidates[0] !== undefined) handleAction(s2, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        else if (ch.options?.[0] !== undefined) handleAction(s2, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        else break
    }
    assert(s2.players.p1.field.combinedBraves.length === 1, "分離しなかったブレイヴは合体のまま")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === stay.instanceId), "0分離ならデッキ下は0体")
}

console.log("=== 4c. SD39-014: メインステップでは使えない ===")
{
    const s = game("014-4c")
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BALMUNG]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err !== null && s.players.p1.hand.includes(BALMUNG), "メインステップでは使用できない")
}

// ============================================================
// 5. SD39-X01 秩序龍機νジークフリード
// ============================================================
console.log("=== 5a. SD39-X01 【煌転装】: 系統指定→出るまで破棄→無償召喚、途中破棄の効果は後（Q16872） ===")
{
    const s = game("x01-5a", true)
    const host = put(s, "p1", HOST6, 1) // コスト6
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SIEG]
    // デッキ上から: SD39-003（破棄時無償召喚）→バニラ→武装ブレイヴ
    s.players.p1.deck = [BUSOU, VANILLA, BRAVE_BUSOU, ...Array.from({ length: 37 }, () => VANILLA)]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null && host.cardId === SIEG, `コスト6に《煌臨》できる（${String(err)}）`)
    // 系統指定の選択が出る
    assert(s.pendingChoice !== null && (s.pendingChoice.options ?? []).includes("武装"), "系統を自由に指定できる")
    handleAction(s, "p1", { type: "resolveChoice", option: "武装" })
    // ブレイヴ召喚（合体選択等）が先で、SD39-003 の召喚確認はまだ
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === BUSOU), "途中で破棄されたSD39-003はブレイヴ召喚より先に召喚されない")
    drain(s)
    const braveSummoned = s.players.p1.field.combinedBraves.some((b) => b.cardId === BRAVE_BUSOU)
        || s.players.p1.field.spirits.some((x) => x.cardId === BRAVE_BUSOU)
    assert(braveSummoned, "指定系統のブレイヴがコストを支払わずに召喚された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === BUSOU), "その後でSD39-003が召喚された")
    assert(s.players.p1.trashCards.includes(VANILLA), "途中のカードは破棄された")
}

console.log("=== 5b. SD39-X01: 指定を断れば破棄しない（Q29482）／該当なしはデッキが尽きるまで ===")
{
    const s = game("x01-5b-decline", true)
    const host = put(s, "p1", HOST6, 1)
    s.players.p1.hand = [SIEG]
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(s.pendingChoice !== null, "系統指定の選択が出る")
    handleAction(s, "p1", { type: "resolveChoice" }) // 断る
    drain(s)
    assert(s.players.p1.deck.length === deckBefore, "断れば系統指定も破棄もしない")

    const s2 = game("x01-5b-none", true)
    const host2 = put(s2, "p1", HOST6, 1)
    s2.players.p1.hand = [SIEG]
    s2.players.p1.deck = [VANILLA, VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId })
    handleAction(s2, "p1", { type: "resolveChoice", option: "武装" })
    drain(s2)
    assert(s2.players.p1.deck.length === 0, "該当ブレイヴが無ければデッキが尽きるまで破棄する")
    assert(!s2.players.p1.field.combinedBraves.some((b) => b.cardId === BRAVE_BUSOU), "召喚は起きない")
}

console.log("=== 5c. SD39-X01 Lv2 合体中アタック時: 相手の効果を受けない／バトル終了時回復 ===")
{
    const s = game("x01-5c")
    const sieg = put(s, "p1", SIEG, 3) // Lv2
    combine(s, "p1", sieg, BRAVE_WHITE)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: sieg.instanceId })
    // 相手マジック相当の破壊・バウンスを受けない
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, sieg.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sieg.instanceId), "合体中アタック時は相手の効果で破壊されない")
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, sieg.instanceId, ["red"], "nexus")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === sieg.instanceId), "ネクサスの効果も受けない（Q16877）")
    // バトル終了（ライフを受ける）で回復できる
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    drain(s)
    assert(sieg.isRested === false, "バトル終了時に回復した")

    // 合体していない／Lv1 では受けない、にならない
    const s2 = game("x01-5c-ng")
    const sieg2 = put(s2, "p1", SIEG, 3) // Lv2・非合体
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: sieg2.instanceId })
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, sieg2.instanceId, ["red"], "magic")
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === sieg2.instanceId), "合体していなければ相手の効果を受ける")
}

console.log("すべてのチェックに合格しました 🎉（part1904）")
