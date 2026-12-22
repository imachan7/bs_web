// smoke パート1556（【封印】2b：ライフを減らすときの[ソウルコア]選択とボイド行き。TWELVE_GODS.md §1・Q990・Q991・Q22727・Q22728）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { setCardLookup } from "../../shared/cardDb"

// 全体の smoke では先に読まれる画面側のコードがカードの引き先を差し替えるので、テスト用カードを足したサーバー側に戻す（part1552 と同じ）
setCardLookup(getCard)

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・シンボル1・バニラ）
const TEST_DOUBLE = "TEST-FUUIN-DOUBLE-DMG"
const TEST_VOID_ATK = "TEST-FUUIN-VOID-ATK"

function registerTestCards(): void {
    const base = getCard(VANILLA)
    CARD_DB.set(TEST_DOUBLE, {
        ...base,
        cardId: TEST_DOUBLE,
        name: "テスト用2ダメージ",
        effects: [
            {
                id: `${TEST_DOUBLE}-e1`,
                kind: "constraint",
                levels: null,
                constraint: { type: "lifeDamageBonus", amount: 1 },
            },
        ],
    })
    CARD_DB.set(TEST_VOID_ATK, {
        ...base,
        cardId: TEST_VOID_ATK,
        name: "テスト用ライフボイド送り",
        effects: [
            {
                id: `${TEST_VOID_ATK}-e1`,
                kind: "constraint",
                levels: null,
                constraint: { type: "lifeDamageToVoid" },
            },
        ],
    })
}

registerTestCards()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function setLifeWithSoul(s: GameState, pid: PlayerId, totalLife: number, soulInLife: boolean): void {
    const p = s.players[pid]
    p.life = totalLife
    p.soulCore = soulInLife ? { zone: "life" } : { zone: "reserve" }
}

function attackAndTakeLife(s: GameState, attackerId: string): void {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃側フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
}

console.log("=== 1. アタックのライフダメージ（Q990：両方あるとき防御側が選ぶ） ===")
{
    // 1a: ソウルコアを含める → ソウルコアがリザーブへ、バトル終了まで完走
    const s = game("atk-soul-include", true)
    const atk = put(s, "p1", VANILLA, 1)
    setLifeWithSoul(s, "p2", 3, true)
    const resBefore = s.players.p2.reserve
    attackAndTakeLife(s, atk.instanceId)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.kind === "option", "1a: 防御側に選択肢が出る")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "1a: ソウルコアを含めるを選択")
    assert(s.pendingChoice === null, "1a: 選択待ち解消")
    assert(s.battle === null, "1a: バトル終了まで完走")
    assert(s.players.p2.life === 2, "1a: ライフ3→2")
    assert(s.players.p2.reserve === resBefore + 1, "1a: リザーブ+1")
    assert(s.players.p2.soulCore?.zone === "reserve", "1a: ソウルコアがリザーブへ移動")

    // 1b: ソウルコアは残す → 通常コアがリザーブへ、ソウルコアはライフに残る
    const s2 = game("atk-soul-keep", true)
    const atk2 = put(s2, "p1", VANILLA, 1)
    setLifeWithSoul(s2, "p2", 3, true)
    const resBefore2 = s2.players.p2.reserve
    attackAndTakeLife(s2, atk2.instanceId)
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p2", "1b: 防御側に選択肢が出る")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "[ソウルコア]は残す" }) === null, "1b: 残すを選択")
    assert(s2.battle === null, "1b: バトル終了まで完走")
    assert(s2.players.p2.life === 2, "1b: ライフ3→2")
    assert(s2.players.p2.reserve === resBefore2 + 1, "1b: リザーブ+1")
    assert(s2.players.p2.soulCore?.zone === "life", "1b: ソウルコアはライフに残る")
}

console.log("=== 2. アタックのライフダメージ（聞かない場面：ソウルのみ／全減／通常のみ） ===")
{
    // 2a: ソウルコアのみ（life=1）→ 聞かずに外れて敗北
    const s = game("atk-soul-only", true)
    const atk = put(s, "p1", VANILLA, 1)
    setLifeWithSoul(s, "p2", 1, true)
    attackAndTakeLife(s, atk.instanceId)
    assert(s.pendingChoice === null, "2a: ソウルコアのみなら聞かない")
    assert(s.players.p2.life === 0 && s.players.p2.soulCore?.zone === "reserve", "2a: ソウルコアがリザーブへ外れライフ0")
    assert(s.winner === "p1", "2a: ライフ0で勝敗確定")

    // 2b: ライフ2（通常1＋ソウル1）に2ダメージ → normal < n なので聞かずに両方外れる
    const s2 = game("atk-all-taken", true)
    const atk2 = put(s2, "p1", TEST_DOUBLE, 1)
    setLifeWithSoul(s2, "p2", 2, true)
    attackAndTakeLife(s2, atk2.instanceId)
    assert(s2.pendingChoice === null, "2b: 通常コアで足りないときは聞かない")
    assert(s2.players.p2.life === 0 && s2.players.p2.soulCore?.zone === "reserve", "2b: 両方外れてソウルコアもリザーブへ")
    assert(s2.winner === "p1", "2b: ライフ0で勝敗確定")

    // 2c: 通常コアのみ → 聞かない
    const s3 = game("atk-normal-only", true)
    const atk3 = put(s3, "p1", VANILLA, 1)
    setLifeWithSoul(s3, "p2", 3, false)
    attackAndTakeLife(s3, atk3.instanceId)
    assert(s3.pendingChoice === null, "2c: 通常コアのみなら聞かない")
    assert(s3.players.p2.life === 2 && s3.battle === null, "2c: そのままライフ-1でバトル終了")
}

console.log("=== 3. アタック＋行き先変更ボイド（Q22727・Q22728） ===")
{
    // 3a: 両方あり＋lifeDamageToVoid → 「含める」でソウルコアはリザーブへ（ボイドへ行かない）
    const s = game("atk-void-include", true)
    const atk = put(s, "p1", TEST_VOID_ATK, 1)
    setLifeWithSoul(s, "p2", 3, true)
    const resBefore = s.players.p2.reserve
    attackAndTakeLife(s, atk.instanceId)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "3a: 行き先変更ボイドでも両方あれば防御側に聞く（Q22728）")
    const incOpt = (s.pendingChoice!.options ?? []).find((o) => o.includes("[ソウルコア]を含める"))!
    assert(handleAction(s, "p2", { type: "resolveChoice", option: incOpt }) === null, "3a: ソウルコアを含めるを選択")
    assert(s.players.p2.life === 2, "3a: ライフ3→2")
    assert(s.players.p2.reserve === resBefore + 1, "3a: ソウルコアはボイドでなくリザーブへ（Q22727）")
    assert(s.players.p2.soulCore?.zone === "reserve", "3a: ソウルコア所在はリザーブ")

    // 3b: 両方あり＋lifeDamageToVoid → 「残す」で通常コアがボイドへ（リザーブ増えない）
    const s2 = game("atk-void-keep", true)
    const atk2 = put(s2, "p1", TEST_VOID_ATK, 1)
    setLifeWithSoul(s2, "p2", 3, true)
    const resBefore2 = s2.players.p2.reserve
    attackAndTakeLife(s2, atk2.instanceId)
    const keepOpt = (s2.pendingChoice!.options ?? []).find((o) => o.includes("[ソウルコア]は残す"))!
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: keepOpt }) === null, "3b: 残すを選択")
    assert(s2.players.p2.life === 2, "3b: ライフ3→2")
    assert(s2.players.p2.reserve === resBefore2, "3b: 通常コアはボイドへ行きリザーブは増えない")
    assert(s2.players.p2.soulCore?.zone === "life", "3b: ソウルコアはライフに残る")

    // 3c: ソウルコアのみ＋lifeDamageToVoid → 聞かずにソウルコアがリザーブへ置かれライフが減る（Q22727）
    const s3 = game("atk-void-soul-only", true)
    const atk3 = put(s3, "p1", TEST_VOID_ATK, 1)
    setLifeWithSoul(s3, "p2", 1, true)
    const resBefore3 = s3.players.p2.reserve
    attackAndTakeLife(s3, atk3.instanceId)
    assert(s3.pendingChoice === null, "3c: ソウルコアのみなら聞かない")
    assert(s3.players.p2.life === 0, "3c: ライフが減る（Q22727）")
    assert(s3.players.p2.reserve === resBefore3 + 1 && s3.players.p2.soulCore?.zone === "reserve", "3c: ソウルコアはリザーブへ")
    assert(s3.winner === "p1", "3c: ライフ0で勝敗確定")
}

console.log("=== 4. 効果でライフを減らす（lifeCrush / opponentLifeToReserve / removeCores / placeCores / placeCoresGather） ===")
{
    // 4a: lifeCrush（reserve）→ 相手に聞き、答えを action に載せて再開
    const s = game("eff-lifecrush", true)
    const me = put(s, "p1", VANILLA, 1)
    setLifeWithSoul(s, "p2", 3, true)
    const resBefore = s.players.p2.reserve
    resolveAction(s, "p1", me, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "4a: lifeCrush で相手に聞く")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "4a: 含めるを選択")
    assert(s.players.p2.life === 2 && s.players.p2.reserve === resBefore + 1 && s.players.p2.soulCore?.zone === "reserve", "4a: ソウルコアがリザーブへ")

    // 4b: opponentLifeToReserve → 相手に聞く
    const s2 = game("eff-opp-life", true)
    const me2 = put(s2, "p1", VANILLA, 1)
    setLifeWithSoul(s2, "p2", 3, true)
    resolveAction(s2, "p1", me2, { type: "opponentLifeToReserve", count: 1 })
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p2", "4b: opponentLifeToReserve で相手に聞く")
    assert(handleAction(s2, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "4b: 含めるを選択")
    assert(s2.players.p2.life === 2 && s2.players.p2.soulCore?.zone === "reserve", "4b: ソウルコアがリザーブへ")

    // 4c: removeCores（from:["life"], side:"opponent"）→ 相手に聞く
    const s3 = game("eff-remove-opp-life", true)
    const me3 = put(s3, "p1", VANILLA, 1)
    setLifeWithSoul(s3, "p2", 3, true)
    resolveAction(s3, "p1", me3, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1 })
    assert(s3.pendingChoice !== null && s3.pendingChoice.pid === "p2", "4c: removeCores で相手に聞く")
    assert(handleAction(s3, "p2", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "4c: 含めるを選択")
    assert(s3.players.p2.life === 2 && s3.players.p2.soulCore?.zone === "reserve", "4c: ソウルコアがリザーブへ")

    // 4d: placeCoresGather（from:["life"], to:"self"）→ 持ち主に聞き、スピリットへ移す
    const s4 = game("eff-gather-life", true)
    const me4 = put(s4, "p1", VANILLA, 1)
    setLifeWithSoul(s4, "p1", 3, true)
    resolveAction(s4, "p1", me4, { type: "placeCores", from: ["life"], to: "self", count: 1 })
    assert(s4.pendingChoice !== null && s4.pendingChoice.pid === "p1", "4d: placeCoresGather で持ち主に聞く")
    assert(handleAction(s4, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "4d: 含めるを選択")
    assert(s4.players.p1.life === 2 && me4.cores === 2 && me4.soulCoreOn === true && s4.players.p1.soulCore?.zone === "instance", "4d: ソウルコアが自身へ移動")

    // 4d2: placeCores（from:"life", downTo:2, to:"spirit", target:"self"）→ 持ち主に聞き、スピリットへ移す
    const s4b = game("eff-place-life-downto", true)
    const me4b = put(s4b, "p1", VANILLA, 1)
    setLifeWithSoul(s4b, "p1", 3, true)
    resolveAction(s4b, "p1", me4b, { type: "placeCores", from: "life", downTo: 2, to: "spirit", target: "self", count: "all" })
    assert(s4b.pendingChoice !== null && s4b.pendingChoice.pid === "p1", "4d2: placeCores downTo で持ち主に聞く")
    assert(handleAction(s4b, "p1", { type: "resolveChoice", option: "[ソウルコア]を含める" }) === null, "4d2: 含めるを選択")
    assert(s4b.players.p1.life === 2 && me4b.cores === 2 && me4b.soulCoreOn === true && s4b.players.p1.soulCore?.zone === "instance", "4d2: ソウルコアが自身へ移動")

    // 4e: lifeCrush（dest:"void"）Q991：ソウルコアのみなら減らない／両方あっても聞かずに通常コアのみボイドへ
    const s5 = game("eff-void-soul-only", true)
    const me5 = put(s5, "p1", VANILLA, 1)
    setLifeWithSoul(s5, "p2", 1, true)
    resolveAction(s5, "p1", me5, { type: "lifeCrush", count: 1, dest: "void" })
    assert(s5.pendingChoice === null, "4e1: 元からボイド行きは聞かない")
    assert(s5.players.p2.life === 1 && s5.players.p2.soulCore?.zone === "life", "4e1: ソウルコアのみなら減らない（Q991）")

    const s6 = game("eff-void-both", true)
    const me6 = put(s6, "p1", VANILLA, 1)
    setLifeWithSoul(s6, "p2", 3, true)
    resolveAction(s6, "p1", me6, { type: "lifeCrush", count: 1, dest: "void" })
    assert(s6.pendingChoice === null, "4e2: 元からボイド行きは両方あっても聞かない（Q991）")
    assert(s6.players.p2.life === 2 && s6.players.p2.soulCore?.zone === "life", "4e2: 通常コアのみボイドへ行きソウルコアはライフに残る")

    // 4f: voidGainedCores Q991：ソウルコアのみならライフは減らない
    const s7 = game("eff-void-gained", true)
    const me7 = put(s7, "p1", VANILLA, 1)
    setLifeWithSoul(s7, "p2", 1, true)
    s7.lastCoresGained = { gainerPid: "p2", places: [{ where: "life", n: 1 }] }
    resolveAction(s7, "p1", me7, { type: "voidGainedCores" })
    assert(s7.pendingChoice === null && s7.players.p2.life === 1 && s7.players.p2.soulCore?.zone === "life", "4f: voidGainedCores でもソウルコアのみなら減らない（Q991）")
}

console.log("=== 5. コスト不可（Q991：ライフがソウルコアのみのときボイド行きコストは払えない） ===")
{
    const s = game("cost-void-soul-only", true)
    const me = put(s, "p1", VANILLA, 1)
    setLifeWithSoul(s, "p1", 1, true)
    delete s.effectFizzled
    resolveAction(s, "p1", me, { type: "removeCores", side: "own", from: ["life"], to: "void", count: 1 })
    assert(s.pendingChoice === null, "5: 聞かない")
    assert(s.effectFizzled === true && s.players.p1.life === 1 && s.players.p1.soulCore?.zone === "life", "5: ソウルコアのみではボイド行きコストを払えず不発（Q991）")
}

CARD_DB.delete(TEST_DOUBLE)
CARD_DB.delete(TEST_VOID_ATK)

console.log("すべてのチェックに合格しました 🎉（part1556）")
