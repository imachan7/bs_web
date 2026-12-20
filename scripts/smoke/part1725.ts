// smoke パート1725（#1715 支払い入口の漏れ3件：相手リザーブ払いの充当数・fieldCoreToTrash ブロックのAI列挙・「ソウルコア使わない」の明示）
import {
    act,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const WHITE_RIDER = "BS36-016" // 戊の四騎龍ホワイトライダー（紫・スピリット・コスト5）
const SKULL_DRAGON = "BS36-017" // スカルドラゴン（紫・スピリット・コスト6・死竜）
const MORAX = "BS25-015" // 冥闘牛モラックス（紫・スピリット・コスト6）
const BAKURUS = "BS25-054" // アルティメット・バクルス（新生/冥主のアルティメット・コスト5）
const BELL = "BS01-089" // デュアルキャノン・ベル（白・スピリット・コスト4）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3・Lv2は2コア）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WHITE_RIDER).name === "戊の四騎龍ホワイトライダー" && getCard(WHITE_RIDER).cost === 5, "BS36-016")
    assert(getCard(SKULL_DRAGON).name === "スカルドラゴン" && getCard(SKULL_DRAGON).family.includes("死竜"), "BS36-017は死竜")
    assert(getCard(MORAX).name === "冥闘牛モラックス" && getCard(MORAX).type === "spirit", "BS25-015")
    assert(getCard(BAKURUS).type === "ultimate" && (getCard(BAKURUS).family ?? []).includes("冥主"), "BS25-054は冥主のアルティメット")
    assert(getCard(BELL).name === "デュアルキャノン・ベル" && getCard(BELL).type === "spirit", "BS01-089")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus" && getCard(NEXUS).cost === 3, "BS01-098はコスト3のネクサス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002はコスト1")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = null
    s.players.p2.soulCore = null
    s.players.p1.hand = []
    s.players.p2.hand = []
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

console.log("=== 1. 相手リザーブ払い：充当数を選んで自分のコアを温存できる ===")
{
    // 動く：自分のコアで足りていても相手リザーブから2個充当する（シートのステッパーで選んだ形）
    const s = game("opp-choice")
    put(s, "p1", WHITE_RIDER, 2) // Lv2
    s.players.p1.hand = [SKULL_DRAGON] // 実効コスト5（紫軽減1）＋維持1
    s.players.p1.reserve = 10
    s.players.p2.reserve = 4
    s.players.p2.trashCores = 0
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, oppReserveCores: 2 })
    assert(err === null, `充当2で召喚成功: ${String(err)}`)
    assert(s.players.p2.reserve === 2 && s.players.p2.trashCores === 2, "相手リザーブから2個が相手トラッシュへ")
    assert(s.players.p1.reserve === 6, `自分はコスト残り3＋維持1の4個だけ払う（実際 ${s.players.p1.reserve}）`)

    // 動かない：0を明示したら不足分を自動充当しない（省略時の自動充当と区別できる）
    const s0 = game("opp-zero")
    put(s0, "p1", WHITE_RIDER, 2)
    s0.players.p1.hand = [SKULL_DRAGON]
    s0.players.p1.reserve = 3 // コスト5＋維持1に足りない
    s0.players.p2.reserve = 10
    const err0 = handleAction(s0, "p1", { type: "summon", handIndex: 0, oppReserveCores: 0 })
    assert(err0 !== null, "oppReserveCores: 0 では自動充当されず召喚できない")
    assert(s0.players.p2.reserve === 10, "相手リザーブは減っていない")
}

console.log("=== 2. fieldCoreToTrash ブロック：AI列挙が paySources を渡す ===")
{
    // 動く：AI（p2）のブロック手にフィールドのコア1個ぶんの paySources が付いて、実際にブロックできる
    const s = game("field-toll-ai")
    put(s, "p1", MORAX, 3) // Lv2
    const bakurus = put(s, "p1", BAKURUS, 1)
    const blocker = put(s, "p2", BELL, 1)
    const donor = put(s, "p2", VANILLA, 2)
    act(s, "p1", { type: "nextPhase" })
    act(s, "p1", { type: "attack", instanceId: bakurus.instanceId })
    while (s.isFlashTiming && s.battle) act(s, s.priorityPlayer, { type: "pass" })
    const blockMove = enumerateLegalMoves(s, "p2").find((m) => m.action.type === "block")
    assert(blockMove !== undefined, "AIの手にブロックが列挙される")
    const action = blockMove?.action
    assert(action?.type === "block" && (action.paySources ?? []).reduce((n, src) => n + src.count, 0) >= 1, "ブロック手に paySources が付いている")
    const trashBefore = s.players.p2.trashCores
    const err = action ? act(s, "p2", action) : "no move"
    assert(err === null, `列挙された手でブロックできる: ${String(err)}`)
    assert(s.players.p2.trashCores === trashBefore + 1, "フィールドのコア1個がトラッシュに置かれた")
    assert(blocker.cores === 1 && donor.cores === 1, "ブロッカーの維持コアではなく余裕のある個体から払う")

    // 動かない：場に余分なコアが無ければリザーブがあってもブロック手は出ない
    const s2 = game("field-toll-ai-none")
    put(s2, "p1", MORAX, 3)
    const bakurus2 = put(s2, "p1", BAKURUS, 1)
    put(s2, "p2", BELL, 1) // 維持コアだけ
    s2.players.p2.reserve = 10
    act(s2, "p1", { type: "nextPhase" })
    act(s2, "p1", { type: "attack", instanceId: bakurus2.instanceId })
    while (s2.isFlashTiming && s2.battle) act(s2, s2.priorityPlayer, { type: "pass" })
    assert(!enumerateLegalMoves(s2, "p2").some((m) => m.action.type === "block"), "フィールドのコアで払えないとブロック手は出ない（リザーブでは払えない）")
}

console.log("=== 3. 「ソウルコア使わない」：明示falseで維持コアに回らない ===")
{
    // 動く（召喚）：リザーブだけで払う形でも false 明示ならソウルコアはリザーブに残る
    const s = game("soul-none-summon")
    enableSoulCore(s)
    s.players.p1.hand = [VANILLA] // コスト1＋維持1
    s.players.p1.reserve = 3 // 通常2＋ソウルコア1
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: false, placeSoulCoreFromReserve: false })
    assert(err === null, `使わない明示で召喚成功: ${String(err)}`)
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに残る")
    assert(s.players.p1.reserve === 1, `通常コア2個を払ってソウルコア1個が残る（実際 ${s.players.p1.reserve}）`)

    // 対照：省略（自動支払い）では従来どおり維持コアにソウルコアが優先配置される
    const sAuto = game("soul-auto-summon")
    enableSoulCore(sAuto)
    sAuto.players.p1.hand = [VANILLA]
    sAuto.players.p1.reserve = 3
    const errAuto = handleAction(sAuto, "p1", { type: "summon", handIndex: 0 })
    assert(errAuto === null, `省略でも召喚成功: ${String(errAuto)}`)
    assert(sAuto.players.p1.soulCore?.zone === "instance", "省略時は自動で維持コアにソウルコアが置かれる（従来どおり）")

    // 動く（ネクサス配置）：Lv2（コスト3＋置くコア2）でも false 明示ならソウルコアは残る
    const sNx = game("soul-none-nexus")
    enableSoulCore(sNx)
    sNx.players.p1.hand = [NEXUS]
    sNx.players.p1.reserve = 6 // 通常5＋ソウルコア1
    const errNx = handleAction(sNx, "p1", { type: "setNexus", handIndex: 0, level: 2, paySoulCoreFromReserve: false, placeSoulCoreFromReserve: false })
    assert(errNx === null, `使わない明示で配置成功: ${String(errNx)}`)
    assert(sNx.players.p1.soulCore?.zone === "reserve", "配置でもソウルコアはリザーブに残る")
    assert(sNx.players.p1.reserve === 1, `通常コア5個を払ってソウルコア1個が残る（実際 ${sNx.players.p1.reserve}）`)
    assert(sNx.players.p1.field.nexuses[0]?.cores === 2, "ネクサスには通常コア2個が置かれる")
}
