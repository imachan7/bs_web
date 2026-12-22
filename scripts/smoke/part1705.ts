// smoke パート1705（BS38 u05：F9 SoulCoreZoneCond:"removed"／F10 TargetFilter.keywordNameContains／if.onceScope:"name"）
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

const INFERNAL = "BS38-071" // インファナルウィンド（緑・マジック・コスト6）
const KURUBIDENS = "BS38-052" // 獄風極天クルビデンス（緑・アルティメット・コスト5）
const COROCONE = "BS38-RV009" // コロコーン（緑・スピリット・コスト4）
const HERCULE = "BS38-RV010" // 星騎士ハーキュリーΩ（緑・スピリット・コスト7・【ソウル神速】）
const ALPINE = "BS38-X03" // 乙の白騎士アルパイン・ビット（緑・スピリット・コスト4・【神速】）
const MISTRAL = "SD35-X01" // 卯の十二神皇ミストラル・ビット（緑・スピリット・コスト5・【神速封印】）
const GALE = "BS35-X03" // 酉の十二神皇ゲイル・フェニックス（緑・スピリット・コスト7・通常の【封印】のみ）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(INFERNAL).name === "インファナルウィンド" && getCard(INFERNAL).type === "magic", "BS38-071はマジック")
    assert(getCard(KURUBIDENS).name === "獄風極天クルビデンス" && getCard(KURUBIDENS).type === "ultimate", "BS38-052はアルティメット")
    assert(getCard(COROCONE).name === "コロコーン" && getCard(COROCONE).type === "spirit", "BS38-RV009はスピリット")
    assert(getCard(HERCULE).name === "星騎士ハーキュリーΩ" && getCard(HERCULE).type === "spirit", "BS38-RV010はスピリット")
    assert(getCard(ALPINE).name === "乙の白騎士アルパイン・ビット" && getCard(ALPINE).type === "spirit", "BS38-X03はスピリット")
    assert(getCard(MISTRAL).name === "卯の十二神皇ミストラル・ビット" && getCard(MISTRAL).type === "spirit", "SD35-X01は神速封印持ち")
    assert(getCard(GALE).name === "酉の十二神皇ゲイル・フェニックス" && getCard(GALE).type === "spirit", "BS35-X03は通常封印持ち")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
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
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackFlash(s: GameState, attackerId: string): void {
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップに入った")
    handleAction(s, "p1", { type: "attack", instanceId: attackerId })
    assert(s.battle !== null, "バトル（フラッシュタイミング）が開いた")
    // アタック宣言直後のフラッシュ優先権は非ターン側（p2）なのでパスして p1 へ回す
    handleAction(s, "p2", { type: "pass" })
}

console.log("=== 1. F9（SoulCoreZoneCond: removed）BS38-071 成立する場面 ===")
{
    const s = game("f9-removed")
    const atk = put(s, "p1", VANILLA, 1)
    const ult = put(s, "p1", KURUBIDENS, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const opp3 = put(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "removed" }
    s.players.p1.hand = [INFERNAL]

    enterAttackFlash(s, atk.instanceId)
    const res = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(res === null, `BS38-071 をフラッシュ使用できた（error: ${res}）`)
    const restedCount = [opp1, opp2, opp3].filter((x) => x.isRested).length
    assert(restedCount === 3, `自分のソウルコアが除外中なら相手スピリットすべて（3体）を疲労（実際: ${restedCount}）`)
    assert(ult.cores === 4, `自分のアルティメットにボイドからコア+3（1→4、実際: ${ult.cores}）`)
}

console.log("=== 2. F9 BS38-071 成立しない場面（自分のソウルコアがリザーブ） ===")
{
    const s = game("f9-reserve")
    const atk = put(s, "p1", VANILLA, 1)
    const ult = put(s, "p1", KURUBIDENS, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const opp3 = put(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [INFERNAL]

    enterAttackFlash(s, atk.instanceId)
    const res = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(res === null, `BS38-071 を通常使用できた（error: ${res}）`)
    const restedCount = [opp1, opp2, opp3].filter((x) => x.isRested).length
    assert(restedCount === 2, `ソウルコア除外中でないなら相手スピリット2体だけ疲労（実際: ${restedCount}）`)
    assert(ult.cores === 2, `自分のアルティメットにボイドからコア+1（1→2、実際: ${ult.cores}）`)
}

console.log("=== 3. F9 BS38-071 成立しない場面（相手のソウルコアのみ除外） ===")
{
    const s = game("f9-opp-removed")
    const atk = put(s, "p1", VANILLA, 1)
    const ult = put(s, "p1", KURUBIDENS, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const opp3 = put(s, "p2", VANILLA, 1)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "removed" }
    s.players.p1.hand = [INFERNAL]

    enterAttackFlash(s, atk.instanceId)
    const res = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(res === null, `BS38-071 を使用できた（error: ${res}）`)
    const restedCount = [opp1, opp2, opp3].filter((x) => x.isRested).length
    assert(restedCount === 2, `相手のソウルコアだけ除外では追加条件を満たさず2体疲労（実際: ${restedCount}）`)
    assert(ult.cores === 2, `コア増加も+1のまま（1→2、実際: ${ult.cores}）`)
}

console.log("=== 4. F10（keywordNameContains: 神速）BS38-RV009 成立する場面（神速／ソウル神速／神速封印） ===")
{
    for (const [label, targetCard] of [
        ["神速", ALPINE],
        ["ソウル神速", HERCULE],
        ["神速封印", MISTRAL],
    ] as const) {
        const s = game(`f10-rv009-${label}`)
        const atk = put(s, "p1", VANILLA, 1)
        const coro = put(s, "p1", COROCONE, 1)
        coro.isRested = true
        put(s, "p1", targetCard, 1)

        enterAttackFlash(s, atk.instanceId)
        const res = handleAction(s, "p1", { type: "activateAbility", instanceId: coro.instanceId, effectId: "BS38-RV009-e1" })
        assert(res === null, `${label} 持ちを対象にコロコーンのフラッシュ効果を使えた（error: ${res}）`)
        assert(!coro.isRested, `${label} 持ちを手札に戻してコロコーンが回復した`)
        assert(s.players.p1.hand.includes(targetCard), `${label} 持ちが手札に戻った`)
    }
}

console.log("=== 5. F10 BS38-RV009 成立しない場面（通常《封印》やバニラは対象外） ===")
{
    const s = game("f10-rv009-fail")
    const atk = put(s, "p1", VANILLA, 1)
    const coro = put(s, "p1", COROCONE, 1)
    coro.isRested = true
    const gale = put(s, "p1", GALE, 1) // 通常の【封印】のみ（神速封印ではない）

    enterAttackFlash(s, atk.instanceId)
    const res = handleAction(s, "p1", { type: "activateAbility", instanceId: coro.instanceId, effectId: "BS38-RV009-e1" })
    assert(res !== null || coro.isRested, "通常の【封印】とバニラしかいないときはコロコーンは回復できない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === gale.instanceId), "通常【封印】スピリットは手札に戻らない")
}

console.log("=== 6. F10 BS38-RV010 アタック/ブロック共通ターン1回（神速封印も回復） ===")
{
    const s = game("f10-rv010", true)
    const mistral = put(s, "p1", MISTRAL, 1)
    const gale = put(s, "p1", GALE, 1)
    const hercule = put(s, "p1", HERCULE, 3) // Lv2（必要コア3）
    mistral.isRested = true
    gale.isRested = true

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: hercule.instanceId })
    assert(s.pendingChoice !== null, "BS38-RV010 アタック時に回復対象の選択が出た")
    const cands = s.pendingChoice?.candidates ?? []
    assert(cands.includes(mistral.instanceId), "回復候補に《神速封印》持ち（SD35-X01）が含まれる")
    assert(!cands.includes(gale.instanceId), "回復候補に通常【封印】持ち（BS35-X03）は含まれない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: mistral.instanceId })
    assert(!mistral.isRested, "BS38-RV010 アタック時に《神速封印》持ちが回復した")
    assert(gale.isRested, "通常の【封印】持ちは回復しない")

    // バトル終了後にもう一度アタックしてもターン1回で再発動しない
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    hercule.isRested = false
    mistral.isRested = true
    handleAction(s, "p1", { type: "attack", instanceId: hercule.instanceId })
    assert(s.pendingChoice === null && mistral.isRested, "同一ターン2回目のアタックではターン1回により再発動しない")
}

console.log("=== 7. F10＋onceScope:name BS38-X03 対話選択と同名ターン1回・非神速で不発 ===")
{
    const s = game("f10-x03-interactive", true)
    const alpineA = put(s, "p1", ALPINE, 1)
    const alpineB = put(s, "p1", ALPINE, 1)
    const greenAlly = put(s, "p1", COROCONE, 1)
    s.players.p1.trashCores = 3
    const reserveBefore = s.players.p1.reserve

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: alpineA.instanceId })
    // 1つ目の placeCores（緑スピリットへ配分）の対話選択が来る
    assert(s.pendingChoice !== null, "BS38-X03 誘発後に対話選択（緑スピリットへ置く）が出た")
    // 1個だけ greenAlly に置く
    handleAction(s, "p1", { type: "resolveChoice", instanceId: greenAlly.instanceId })
    // 残り2個目を置くかスキップするか聞かれるのでスキップして次（リザーブへ）へ進める
    if (s.pendingChoice) {
        handleAction(s, "p1", { type: "resolveChoice", option: "skip" })
    }
    // 2つ目の placeCores（残りをリザーブへ好きなだけ）が来る
    assert(s.pendingChoice !== null, "2段目の対話選択（リザーブへ置く個数）が出た")
    handleAction(s, "p1", { type: "resolveChoice", option: "1" })
    assert(s.pendingChoice === null, "選択がすべて完了した")
    assert(greenAlly.cores === 2, `緑スピリットにトラッシュからコア+1（1→2、実際: ${greenAlly.cores}）`)
    assert(s.players.p1.reserve === reserveBefore + 1, `リザーブにトラッシュからコア+1（実際: ${s.players.p1.reserve - reserveBefore}）`)
    assert(s.players.p1.trashCores === 1, `トラッシュに残り1個（実際: ${s.players.p1.trashCores}）`)

    // バトルを終わらせて2体目の BS38-X03（alpineB）でアタック → 同名ターン1回のため誘発しない
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    handleAction(s, "p1", { type: "attack", instanceId: alpineB.instanceId })
    assert(s.pendingChoice === null, "2体目の BS38-X03 がアタックしても同名ターン1回のため再発動しない")
    assert(s.players.p1.trashCores === 1, "トラッシュのコア数は変わらない")

    // 非神速（通常封印）スピリットのアタックでは BS38-X03 の効果は誘発しない
    const s2 = game("f10-x03-no-trigger")
    put(s2, "p1", ALPINE, 1)
    const gale = put(s2, "p1", GALE, 1)
    s2.players.p1.trashCores = 3
    const resBefore2 = s2.players.p1.reserve
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: gale.instanceId })
    assert(s2.players.p1.trashCores === 3 && s2.players.p1.reserve === resBefore2, "通常【封印】のアタックでは BS38-X03 は誘発しない")
}

console.log("=== 【ソウル神速】（BS38-RV010-1）：相手のアタック中にフラッシュで召喚できる／ソウルコアが無ければできない ===")
{
    const s = game("rv010-soulsoku")
    const atk = put(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.isFlashTiming && s.priorityPlayer === "p2", "p2にフラッシュ優先権")
    s.players.p2.hand = [HERCULE]
    s.players.p2.soulCore = { zone: "reserve" }
    const err = handleAction(s, "p2", { type: "summon", mode: { kind: "soulSoku" }, handIndex: 0, level: 1 })
    assert(err === null, `【ソウル神速】で召喚できる: ${err}`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === HERCULE && sp.summonedBy === "soulSoku"), "ハーキュリーΩが【ソウル神速】で召喚された")
}
{
    const s = game("rv010-no-soulcore")
    const atk = put(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    s.players.p2.hand = [HERCULE]
    s.players.p2.soulCore = { zone: "trash" }
    const err = handleAction(s, "p2", { type: "summon", mode: { kind: "soulSoku" }, handIndex: 0, level: 1 })
    assert(err !== null, "リザーブにソウルコアが無ければフラッシュで召喚できない")
}

console.log("すべてのチェックに合格しました 🎉（part1705）")
