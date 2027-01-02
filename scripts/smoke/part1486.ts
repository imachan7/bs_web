// smoke パート1486（PROMO15 u07：F9 battleLockWhileBattling lock:"magic" の colors 絞り、F10 costMod cardName の selfInZones 名前扱い、SJ15-17/SJ15-20 の動作）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { timedMagicLocked } from "../../shared/rules"
import { zoneCardCostAs } from "../../shared/cost"
import { magicUseRestriction } from "../../server/src/logic/magicUseRestriction"
import { validateDeckCards } from "../../server/src/logic/GameState"

const USHIO = "SJ15-17" // 戦国海皇ソウルドラゴン・潮（青・スピリット・コスト7）
const ZEX_SD = "SJ15-20" // 天魔王ゴッド・ゼクス -ソウルドラゴンノ型-（紫/赤・スピリット・コスト9）
const ICHIBAN = "SD32-002" // イチバンスピアー（白・スピリット・コスト2）
const ZEX_ORIG = "SD32-X02" // 天魔王ゴッド・ゼクス（6色・スピリット・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

const MAGIC_PURPLE = "BS01-126" // シャドウエリクサー（紫）
const MAGIC_WHITE = "BS01-144" // サイレントウォール（白）
const MAGIC_YELLOW = "BS02-104" // アディショナルカラー（黄）
const MAGIC_RED = "BS01-117" // ダブルドロー（赤）
const MAGIC_GREEN = "BS01-136" // ギャザーフォース（緑）
const MAGIC_BLUE = "BS03-145" // スクランブル（青）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(USHIO).name === "戦国海皇ソウルドラゴン・潮" && getCard(USHIO).cost === 7, "USHIO確認")
    assert(getCard(ZEX_SD).name === "天魔王ゴッド・ゼクス -ソウルドラゴンノ型-" && getCard(ZEX_SD).cost === 9, "ZEX_SD確認")
    assert(getCard(ICHIBAN).name === "イチバンスピアー" && getCard(ICHIBAN).type === "spirit", "ICHIBAN確認")
    assert(getCard(ZEX_ORIG).name === "天魔王ゴッド・ゼクス" && getCard(ZEX_ORIG).type === "spirit", "ZEX_ORIG確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA確認")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULT確認")
    assert(getCard(MAGIC_PURPLE).colors.includes("purple") && getCard(MAGIC_PURPLE).type === "magic", "紫マジック確認")
    assert(getCard(MAGIC_WHITE).colors.includes("white") && getCard(MAGIC_WHITE).type === "magic", "白マジック確認")
    assert(getCard(MAGIC_YELLOW).colors.includes("yellow") && getCard(MAGIC_YELLOW).type === "magic", "黄マジック確認")
    assert(getCard(MAGIC_RED).colors.includes("red") && getCard(MAGIC_RED).type === "magic", "赤マジック確認")
    assert(getCard(MAGIC_GREEN).colors.includes("green") && getCard(MAGIC_GREEN).type === "magic", "緑マジック確認")
    assert(getCard(MAGIC_BLUE).colors.includes("blue") && getCard(MAGIC_BLUE).type === "magic", "青マジック確認")
}

function game(seed: string, interactive = false): GameState {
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

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setSoulCoreOn(s: GameState, pid: PlayerId, instanceId: string): void {
    s.players[pid].soulCore = { zone: "instance", instanceId }
}

console.log("=== 1. F9（SJ15-17-2）: Lv2アタック中に紫/白/黄マジックのみ禁止、赤/緑/青は可 ===")
{
    const s = game("f9-active")
    const ushio = put(s, "p1", USHIO, 3)
    setSoulCoreOn(s, "p1", ushio.instanceId)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    const oppUlt = putUlt(s, "p2", ULT, 3)

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: ushio.instanceId })

    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアをトラッシュに置いてアタック時破壊を発揮した")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "コスト6以下の相手スピリット1体目が破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "コスト6以下の相手スピリット2体目が破壊された")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "相手のアルティメットは破壊されない")

    // ソウルコア1個をトラッシュに置くとコア2個（Lv1）に下がるので、コア3個に戻してLv2維持中の制限を検証する
    ushio.cores = 3
    refreshLevelAsOverrides(s)

    assert(timedMagicLocked(s, "p2", true, MAGIC_PURPLE), "紫マジックはバトル中ロックされる")
    assert(timedMagicLocked(s, "p2", true, MAGIC_WHITE), "白マジックはバトル中ロックされる")
    assert(timedMagicLocked(s, "p2", true, MAGIC_YELLOW), "黄マジックはバトル中ロックされる")
    assert(magicUseRestriction(s, "p2", getCard(MAGIC_PURPLE), "flash", undefined, true) !== null, "紫マジックは使用制限で拒否される")
    assert(magicUseRestriction(s, "p2", getCard(MAGIC_WHITE), "flash", undefined, true) !== null, "白マジックは使用制限で拒否される")
    assert(magicUseRestriction(s, "p2", getCard(MAGIC_YELLOW), "flash", undefined, true) !== null, "黄マジックは使用制限で拒否される")

    assert(!timedMagicLocked(s, "p2", true, MAGIC_RED), "赤マジックはロックされない")
    assert(!timedMagicLocked(s, "p2", true, MAGIC_GREEN), "緑マジックはロックされない")
    assert(!timedMagicLocked(s, "p2", true, MAGIC_BLUE), "青マジックはロックされない")
    assert(magicUseRestriction(s, "p2", getCard(MAGIC_RED), "flash", undefined, true) === null, "赤マジックは使用できる")
    assert(magicUseRestriction(s, "p2", getCard(MAGIC_GREEN), "flash", undefined, true) === null, "緑マジックは使用できる")
    assert(magicUseRestriction(s, "p2", getCard(MAGIC_BLUE), "flash", undefined, true) === null, "青マジックは使用できる")

    // 自分側（p1）には掛からない
    assert(!timedMagicLocked(s, "p1", true, MAGIC_PURPLE), "自分側の紫マジックはロックされない")

    // Lv1に下がると禁止が止まる
    ushio.cores = 1
    refreshLevelAsOverrides(s)
    assert(!timedMagicLocked(s, "p2", true, MAGIC_PURPLE), "Lv1に下がると紫マジックのロックが止まる")
    assert(magicUseRestriction(s, "p2", getCard(MAGIC_WHITE), "flash", undefined, true) === null, "Lv1に下がると白マジックが使用できる")
}

console.log("=== 2. F9（SJ15-17-2）: ソウルコア無しでもアタック時マジック禁止は効き、破壊は不発 ===")
{
    const s = game("f9-no-sc")
    const ushio = put(s, "p1", USHIO, 3)
    s.players.p1.soulCore = { zone: "reserve" }
    const opp1 = put(s, "p2", VANILLA, 1)

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: ushio.instanceId })

    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "ソウルコアが無ければ破壊は不発")
    assert(timedMagicLocked(s, "p2", true, MAGIC_PURPLE), "ソウルコアが無くてもLv2アタック中なら紫マジック禁止は効く")
}

console.log("=== 3. F10（SJ15-20-1）: SD32-002 の cardName 照合で SJ15-20 がコスト6になる ===")
{
    const s = game("f10-cost6")
    s.players.p1.hand = [ZEX_SD, USHIO]
    put(s, "p1", ICHIBAN, 1)

    assert(zoneCardCostAs(s, "p1", getCard(ZEX_SD), "hand") === 6, "手札のSJ15-20はイチバンスピアーの効果でコスト6として扱われる")
    // 白シンボル1（イチバンスピアー）があるのでコスト6 - 白軽減1 = 5
    assert(effectiveCost(s, "p1", getCard(ZEX_SD)) === 5, "召喚コストもコスト6から白軽減1で5になる")
    assert(zoneCardCostAs(s, "p1", getCard(USHIO), "hand") === undefined, "名前扱いのない別カードは置換されない")
}

console.log("=== 4. F10（SJ15-20-1）: イチバンスピアー不在／相手側ではコスト9のまま、デッキ枚数制限 ===")
{
    const s = game("f10-none")
    s.players.p1.hand = [ZEX_SD]
    put(s, "p2", ICHIBAN, 1)

    assert(zoneCardCostAs(s, "p1", getCard(ZEX_SD), "hand") === undefined, "相手側のイチバンスピアーではコスト置換されない")
    assert(effectiveCost(s, "p1", getCard(ZEX_SD)) === 9, "召喚コストも元のコスト9のまま")

    // Q18700: SJ15-20 3枚 + SD32-X02 3枚の計6枚はデッキ可、SJ15-20 4枚は不可
    const okDeck: Record<string, number> = {
        [ZEX_SD]: 3,
        [ZEX_ORIG]: 3,
        [VANILLA]: 3,
        [ICHIBAN]: 3,
        [USHIO]: 3,
        [MAGIC_PURPLE]: 3,
        [MAGIC_WHITE]: 3,
        [MAGIC_YELLOW]: 3,
        [MAGIC_RED]: 3,
        [MAGIC_GREEN]: 3,
        [MAGIC_BLUE]: 3,
        "SJ15-15": 3,
        "SJ15-16": 3,
        "SJ15-18": 1,
    }
    assert(validateDeckCards(okDeck) === null, "SJ15-20 3枚＋SD32-X02 3枚の計6枚デッキは通る")
    assert(validateDeckCards({ ...okDeck, [ZEX_SD]: 4 }) !== null, "SJ15-20 4枚デッキは不可")
}

console.log("=== 5. SJ15-20-2（ソウルコアあり場面）: 2体からコア2個ずつトラッシュ→3色以上で消滅体数ぶんライフ減 ===")
{
    const s = game("sj15-20-rokuten")
    const zex = put(s, "p1", ZEX_SD, 3) // 紫・赤シンボル（2色）
    put(s, "p1", ICHIBAN, 1) // 白シンボル（計3色）
    const opp1 = put(s, "p2", VANILLA, 2) // ソウルコア含む2個 → 消滅
    const opp2 = put(s, "p2", VANILLA, 2) // 通常コア2個 → 消滅
    setSoulCoreOn(s, "p2", opp1.instanceId)
    const oppUlt = putUlt(s, "p2", ULT, 2)
    const lifeBefore = s.players.p2.life

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zex.instanceId })

    assert(s.players.p2.soulCore?.zone === "trash", "相手のソウルコアもトラッシュへ置かれる")
    assert(s.players.p2.field.spirits.length === 0, "相手のスピリット2体が消滅した")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId) && oppUlt.cores === 2, "相手のアルティメットはコアを置かれない")
    assert(s.players.p2.life === lifeBefore - 2, "3色以上なので消滅2体ぶん相手ライフが2減る")
}

console.log("=== 6. SJ15-20-2: 2色以下ではライフは減らない ===")
{
    const s = game("sj15-20-2colors")
    const zex = put(s, "p1", ZEX_SD, 3) // 紫・赤の2色のみ
    put(s, "p2", VANILLA, 2)
    put(s, "p2", VANILLA, 2)
    const lifeBefore = s.players.p2.life

    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: zex.instanceId })

    assert(s.players.p2.field.spirits.length === 0, "相手のスピリット2体は消滅する")
    assert(s.players.p2.life === lifeBefore, "シンボルが2色以下なので相手ライフは減らない")
}

console.log("すべてのチェックに合格しました 🎉（part1486）")
