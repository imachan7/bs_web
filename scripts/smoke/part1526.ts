// smoke パート1526（BSC20_24 u05：F7 freeSummonFromHand opponentBurstActivated / F8 globalConstraint ownSetBurstAlsoOn / N2 moveCoresFromSpirit exactCount＋pay）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const AGNIAS = "BSC20-X03" // 蒼炎明王アグニアス（青・スピリット・コスト8）
const MURASAME = "BSC21-005" // 妖刀ムラサメ（紫・ブレイヴ・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BURST_LIFE = "BS14-092" // 烈光閃刃（赤・マジック・ライフ減少後バースト）
const BURST_SUMMON = "BS14-010" // 皇牙獣キンタローグ・ベアー（赤・コスト6・相手召喚時後バースト）
const BURST_ATTACK = "BS34-074" // 命操呪（紫・マジック・相手アタック後Sバースト）
const UHAND_RED = "BS28-054" // 炎極天リューマン・バースト（赤・アルティメット・Uハンド赤）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AGNIAS).name === "蒼炎明王アグニアス" && getCard(AGNIAS).type === "spirit", "AGNIAS確認")
    assert(getCard(MURASAME).name === "妖刀ムラサメ" && getCard(MURASAME).type === "brave", "MURASAME確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(BURST_LIFE).name === "烈光閃刃", "BURST_LIFE確認")
    assert(getCard(BURST_SUMMON).name === "皇牙獣キンタローグ・ベアー" && getCard(BURST_SUMMON).cost === 6, "BURST_SUMMON確認")
    assert(getCard(BURST_ATTACK).name === "命操呪", "BURST_ATTACK確認")
    assert(getCard(UHAND_RED).name === "炎極天リューマン・バースト" && getCard(UHAND_RED).type === "ultimate", "UHAND_RED確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "purple" })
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

function acceptConfirm(s: GameState, pid: PlayerId): void {
    const opt = s.pendingChoice?.options?.[0]
    assert(handleAction(s, pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) }) === null, `${pid}の確認受諾が成功`)
}

console.log("=== 1. F7（動く・対話あり）：相手バースト解決後、手札の蒼炎明王アグニアス2枚を1枚ずつ無償召喚 ===")
{
    const s = game("f7-ok", true)
    s.players.p1.hand = [AGNIAS, AGNIAS]
    placeBurst(s, "p2", BURST_LIFE)
    // p1の効果でp2のライフを減らす → p2のバースト発動確認が出る
    resolveAction(s, "p1", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.burstActivate?.cardId === BURST_LIFE, "p2のバースト発動確認が出る")
    // 宣言時点（解決前）ではまだp1の場にアグニアスは出ない
    assert(s.players.p1.field.spirits.length === 0, "バースト宣言前/時点では召喚されない")
    // p2がバーストを発動する（烈光閃刃のthenPayが出たらスキップ）
    acceptConfirm(s, "p2")
    if (s.pendingChoice?.pid === "p2") handleAction(s, "p2", { type: "resolveChoice" })
    // 解決後、p1にアグニアス1枚目の召喚確認が出る
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.prompt.includes("蒼炎明王アグニアス"), "1枚目の召喚確認が出る")
    acceptConfirm(s, "p1")
    // 維持コア選択（1個）
    if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option") acceptConfirm(s, "p1")
    // 2枚目の召喚確認が出る
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.prompt.includes("蒼炎明王アグニアス"), "2枚目の召喚確認が出る")
    acceptConfirm(s, "p1")
    if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option") acceptConfirm(s, "p1")
    assert(s.pendingChoice === null, "すべての確認が終了")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === AGNIAS).length === 2, "手札のアグニアス2枚が召喚された")
    assert(s.players.p1.hand.length === 0, "手札から2枚消費された")
}

console.log("=== 2. F7（動かない）：自分のバースト発動後では召喚できない ===")
{
    const s = game("f7-ng", false)
    s.players.p1.hand = [AGNIAS]
    placeBurst(s, "p1", BURST_LIFE)
    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p1.burst === null, "p1のバースト自体は発動した")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === AGNIAS).length === 0, "自分のバースト発動後では召喚されない")
    assert(s.players.p1.hand.includes(AGNIAS), "アグニアスは手札に残る")
}

console.log("=== 3. F8（動く・対話あり）：相手召喚時後・相手アタック後のセット中バーストをライフ減少後／相手による消滅後に発動 ===")
{
    // (a) 相手召喚時後バーストを自分のライフ減少後に発動（対話あり）
    const s = game("f8-life", true)
    put(s, "p1", AGNIAS, 1)
    placeBurst(s, "p1", BURST_SUMMON)
    resolveAction(s, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.burstActivate?.cardId === BURST_SUMMON, "ライフ減少後に相手召喚時後バーストの発動確認が出る")
    const handBefore = s.players.p1.hand.length
    acceptConfirm(s, "p1")
    assert(s.players.p1.burst === null && s.players.p1.hand.length === handBefore + 1, "バーストが解決されて1枚ドローした")

    // (b) 相手召喚時後バーストを相手の効果による自分のスピリット消滅後に発動（対話あり）
    const s2 = game("f8-vanish", true)
    put(s2, "p1", AGNIAS, 1)
    const victim = put(s2, "p1", VANILLA, 1)
    placeBurst(s2, "p1", BURST_SUMMON)
    destroySpirit(s2, "p1", victim.instanceId, "deplete", { sourcePid: "p2", sourceType: "magic" })
    assert(s2.pendingChoice?.pid === "p1" && s2.pendingChoice.burstActivate?.cardId === BURST_SUMMON, "相手による消滅後に相手召喚時後バーストの発動確認が出る")
    acceptConfirm(s2, "p1")
    assert(s2.players.p1.burst === null, "消滅後の代替条件でバーストが発動した")

    // (c) 本来の条件が subjectSide:"opponent"（相手アタック後）のバーストも自分のライフ減少後に発動できる
    const s3 = game("f8-atk", true)
    put(s3, "p1", AGNIAS, 1)
    placeBurst(s3, "p1", BURST_ATTACK)
    resolveAction(s3, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s3.pendingChoice?.pid === "p1" && s3.pendingChoice.burstActivate?.cardId === BURST_ATTACK, "相手アタック後バーストもライフ減少後に発動確認が出る")
}

console.log("=== 4. F8（動かない）：相手バースト・自分起因の消滅・手札バースト（Uハンド）には効かない ===")
{
    // (a) 相手のセット中バーストには効かない
    const s = game("f8-opp", false)
    put(s, "p1", AGNIAS, 1)
    placeBurst(s, "p2", BURST_SUMMON)
    resolveAction(s, "p1", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.players.p2.burst === BURST_SUMMON, "相手のバーストには効かない")

    // (b) 自分の効果による自分のスピリット消滅では発動できない
    const s2 = game("f8-own-vanish", false)
    put(s2, "p1", AGNIAS, 1)
    const victim = put(s2, "p1", VANILLA, 1)
    placeBurst(s2, "p1", BURST_SUMMON)
    destroySpirit(s2, "p1", victim.instanceId, "deplete", { sourcePid: "p1", sourceType: "magic" })
    assert(s2.players.p1.burst === BURST_SUMMON, "自分の効果による消滅では発動しない")

    // (c) 手札のバースト（Uハンド赤あり）には効かない（Q11699）
    const s3 = game("f8-uhand", false)
    put(s3, "p1", AGNIAS, 1)
    putUltimate(s3, "p1", UHAND_RED, 1)
    s3.players.p1.hand = [BURST_SUMMON]
    resolveAction(s3, "p2", null, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s3.players.p1.hand.includes(BURST_SUMMON), "手札のバースト（Uハンド）には効かない（Q11699）")
}

console.log("=== 5. N2（動く・対話あり・ソウルコア確認あり）：合体中アタック時フラッシュで相手スピリット間のコア移動＋1枚ドロー ===")
{
    const s = game("n2-ok", true)
    const host = put(s, "p1", BURST_SUMMON, 1)
    const brave = createInstance(MURASAME, s.turn, 0)
    attachBrave(s, "p1", host, brave)
    const oppA = put(s, "p2", VANILLA, 2)
    const oppB = put(s, "p2", VANILLA, 1)
    // oppA にソウルコアを置く（通常コア1個＋ソウルコア1個）
    s.players.p2.soulCore = { zone: "instance", instanceId: oppA.instanceId }
    refreshLevelAsOverrides(s)

    s.phase = "attack"
    s.turnPlayer = "p1"
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "アタック宣言が成功")
    assert(s.isFlashTiming === true, "アタック宣言後のフラッシュに入った")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側がフラッシュをパスしてp1へ優先権")
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC21-005-e2" }) === null, "妖刀ムラサメのフラッシュ起動が成功")
    // ① p1が移動元を選ぶ（oppA を選択）
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.candidates.includes(oppA.instanceId), "p1に移し元スピリットの選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) === null, "oppAを移し元に選択")
    // ② exactCount なので個数選択は出ず、持ち主（p2）にソウルコア確認が出る
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.prompt.includes("ソウルコア"), "持ち主p2にソウルコアを含めるか確認が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "持ち主p2がソウルコアを含めるを選択")
    assert(s.pendingChoice === null, "移し先が1体のみなので自動確定して完了")
    assert(oppA.cores === 1 && oppB.cores === 2, "コア1個がoppAからoppBへ移動した")
    assert(s.players.p2.soulCore.zone === "instance" && s.players.p2.soulCore.instanceId === oppB.instanceId, "ソウルコアがoppBへ移動した")
    assert(s.players.p1.hand.length === handBefore + 1, "p1が1枚ドローした")

    // 同ターン2回目は起動できない（ターンに1回）
    assert(handleAction(s, "p2", { type: "pass" }) === null, "再びp1へ優先権")
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC21-005-e2" })
    assert(err2 !== null, "ターンに1回のため2回目は起動できない")
}

console.log("=== 6. N2（動かない）：相手スピリット1体のみ／相手がスピリット1＋アルティメット1のときは起動・ドロー不可 ===")
{
    // (a) 相手スピリット1体のみ
    const s = game("n2-one", false)
    const host = put(s, "p1", BURST_SUMMON, 1)
    const brave = createInstance(MURASAME, s.turn, 0)
    attachBrave(s, "p1", host, brave)
    put(s, "p2", VANILLA, 2)
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    s.turnPlayer = "p1"
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const handBefore = s.players.p1.hand.length
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: brave.instanceId, effectId: "BSC21-005-e2" })
    assert(err1 !== null && s.players.p1.hand.length === handBefore, "相手スピリットが1体だけなら起動・ドローできない")

    // (b) 相手がスピリット1体＋アルティメット1体（アルティメットは移動元・移動先にならない）
    const s2 = game("n2-ult", false)
    const host2 = put(s2, "p1", BURST_SUMMON, 1)
    const brave2 = createInstance(MURASAME, s2.turn, 0)
    attachBrave(s2, "p1", host2, brave2)
    put(s2, "p2", VANILLA, 2)
    putUltimate(s2, "p2", UHAND_RED, 2)
    refreshLevelAsOverrides(s2)
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const handBefore2 = s2.players.p1.hand.length
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: brave2.instanceId, effectId: "BSC21-005-e2" })
    assert(err2 !== null && s2.players.p1.hand.length === handBefore2, "アルティメットは移し先にならず起動・ドローできない")
}

console.log("すべてのチェックに合格しました 🎉（part1526）")
