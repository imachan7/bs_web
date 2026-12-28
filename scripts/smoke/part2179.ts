// smoke パート2179（BS49 gw-u02：W49-3・W49-16・W49-17 と 7枚のカード効果）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    fireTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardData, CardInstance } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { destroyTargetsBatch } from "../../server/src/logic/removal"
import { millDeck } from "../../server/src/logic/zones/mill"
import { instanceSymbolCount, nexusKindRules } from "../../shared/rules"
import { KEYWORD_REGISTRY } from "../../shared/keywords"

const ARGYROS = "BS49-008" // 星弓龍アリギュロスドラゴン（赤・スピリット）
const KUSANAGI = "BS49-089" // 草薙ノ轟炎（赤・マジック）
const TAURUS_X = "BS49-10thX01" // 金牛龍神ドラゴニック・タウラスX（赤・スピリット）
const CANCER_X = "BS49-10thX02" // 巨蟹武神キャンサードX（白・スピリット）
const MURAKUMO = "BS49-X01" // 恐龍武神ムラクモレックス（赤・スピリット）
const JUGGERNAUT = "BS49-X04" // 神撃甲龍ジャガンナート（白・スピリット）
const YAMATA = "BS49-X06" // 轟海覇神ヤマタハイドラノカミ（青・スピリット）

const HIGH_BP = "BS49-012" // 鎧要塞バロザウルノヌシ（地竜）
const CHIRYU = "BS49-003" // ディモルフォノスケ（地竜）
const KAISHU = "BS49-065" // 海爪竜ツバサノジョウ（海首）
const NON_CHIRYU_LOW = "BS01-001" // ゴラドン（コスト0・赤・BP1000・非地竜/非海首）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス
const FLASH_MAGIC = "BS01-120" // バスターファランクス（赤・フラッシュ）

const GW_RED = "BS44-X07" // 創界神アポローン（赤）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫）
const GW_WHITE = "BS44-X09" // 創界神アルテミス（白）
const GW_BLUE = "BS47-X09" // 創界神ポセイドン（青）
const GW_6COLOR = "BS47-10thX02" // 創界神ダン（6色）

const HEAVY_ARMOR_BLUE = "BS17-029" // Lv2【重装甲：白/青】
const FULL_IMMUNE = "BS04-043" // 相手のスピリット/マジックの効果を受けない
const REMAIN_SPIRIT = "BS41-030" // フィールドを離れるときボイドからコア1個置いて疲労状態で残る

console.log("=== 前提: カードとキーワードの機械確認 ===")
{
    assert(getCard(ARGYROS).name === "星弓龍アリギュロスドラゴン" && getCard(ARGYROS).type === "spirit", "BS49-008")
    assert(getCard(KUSANAGI).name === "草薙ノ轟炎" && getCard(KUSANAGI).type === "magic", "BS49-089")
    assert(getCard(TAURUS_X).name === "金牛龍神ドラゴニック・タウラスX" && getCard(TAURUS_X).type === "spirit", "BS49-10thX01")
    assert(getCard(CANCER_X).name === "巨蟹武神キャンサードX" && getCard(CANCER_X).type === "spirit", "BS49-10thX02")
    assert(getCard(MURAKUMO).name === "恐龍武神ムラクモレックス" && getCard(MURAKUMO).type === "spirit", "BS49-X01")
    assert(getCard(JUGGERNAUT).name === "神撃甲龍ジャガンナート" && getCard(JUGGERNAUT).type === "spirit", "BS49-X04")
    assert(getCard(YAMATA).name === "轟海覇神ヤマタハイドラノカミ" && getCard(YAMATA).type === "spirit", "BS49-X06")
    assert(getCard(GW_6COLOR).colors.length === 6, "創界神ダンは6色")
    assert(getCard(GW_RED).colors.includes("red") && getCard(GW_BLUE).colors.includes("blue") && getCard(GW_WHITE).colors.includes("white"), "各色創界神")
    assert(getCard(ULTIMATE).type === "ultimate", "アルティメット確認")
    assert(getCard(CHIRYU).family.includes("地竜") && getCard(KAISHU).family.includes("海首"), "地竜/海首確認")
    assert(!getCard(NON_CHIRYU_LOW).family.includes("地竜") && !getCard(NON_CHIRYU_LOW).family.includes("海首"), "非地竜/非海首確認")
    // W49-16: 星界放・天界放は独立キーワードで界放を含まない
    assert(KEYWORD_REGISTRY.seikaihou.label === "星界放" && KEYWORD_REGISTRY.tenkaihou.label === "天界放", "W49-16: キーワード登録")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.tegamoto = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => NON_CHIRYU_LOW)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "ultimate" ? f.ultimates : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 3): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function withSyntheticCards<T>(cards: CardData[], fn: () => T): T {
    for (const c of cards) CARD_DB.set(c.cardId, c)
    try {
        return fn()
    } finally {
        for (const c of cards) CARD_DB.delete(c.cardId)
    }
}

console.log("=== 1. W49-3 & BS49-008（星弓龍アリギュロスドラゴン） ===")
{
    // 1a. 召喚時: BP5000以下破壊（超過は残る）→ 相手創界神1コアボイド → 手元3枚破棄
    const s = game("bs49-008-e1")
    const low = putSpirit(s, "p2", NON_CHIRYU_LOW, 1) // BP1000
    const high = putSpirit(s, "p2", TAURUS_X, 1) // BP8000 (>5000)
    const oppGw = putGw(s, "p2", GW_PURPLE, 3)
    s.players.p2.tegamoto = [NON_CHIRYU_LOW, NON_CHIRYU_LOW, NON_CHIRYU_LOW, NON_CHIRYU_LOW]
    s.players.p1.hand = [ARGYROS]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === low.instanceId), "008-e1: BP5000以下を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === high.instanceId), "008-e1: BP5000超過は破壊しない")
    assert(oppGw.cores === 2, "008-e1: 相手創界神コアを1個ボイドへ")
    assert(s.players.p2.tegamoto.length === 1, "008-e1: 相手手元3枚破棄（4→1）")
}
{
    // 1b. W49-3: 相手手元0枚でも創界神のコア1個をボイドに置ける
    const s = game("bs49-008-e1-empty-tegamoto")
    const oppGw = putGw(s, "p2", GW_PURPLE, 2)
    s.players.p2.tegamoto = []
    s.players.p1.hand = [ARGYROS]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(oppGw.cores === 1, "008-e1(W49-3): 相手手元0枚でも創界神コアをボイドへ置ける")
}
{
    // 1c. W49-3: interactiveTargets=true で任意を断るとコアも手元も動かない
    const s = game("bs49-008-e1-decline", true)
    const oppGw = putGw(s, "p2", GW_PURPLE, 2)
    s.players.p2.tegamoto = [NON_CHIRYU_LOW, NON_CHIRYU_LOW, NON_CHIRYU_LOW]
    s.players.p1.hand = [ARGYROS]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.confirm === true, "008-e1(対話): 創界神コア除去の確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(oppGw.cores === 2, "008-e1(対話): 断ると創界神コアは減らない")
    assert(s.players.p2.tegamoto.length === 3, "008-e1(対話): 断ると手元も破棄されない")
}
{
    // 1d. Lv2 lifeGuard: 相手アルティメット1体からターンに1しか減らない（同個体の2回目アタックは0、別個体のアルティメットとスピリットは減る）
    const s = game("bs49-008-e2-lv2")
    putSpirit(s, "p2", ARGYROS, 3) // Lv2 (3コア)
    const u1 = putSpirit(s, "p1", ULTIMATE, 1)
    const u2 = putSpirit(s, "p1", ULTIMATE, 1)
    const sp = putSpirit(s, "p1", NON_CHIRYU_LOW, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: u1.instanceId })
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 4, `008-e2: 1体目のアルティメット1回目でライフ1減る(life=${s.players.p2.life})`)
    u1.isRested = false
    handleAction(s, "p1", { type: "attack", instanceId: u1.instanceId })
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 4, `008-e2: 同アルティメット2回目ではライフが減らない（上限1、life=${s.players.p2.life}）`)
    handleAction(s, "p1", { type: "attack", instanceId: u2.instanceId })
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 3, `008-e2: 別アルティメットからは1減る(life=${s.players.p2.life})`)
    handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId })
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 2, `008-e2: スピリットによるライフ減少は制限されない(life=${s.players.p2.life})`)
}
{
    // 1e. Lv1 では lifeGuard が働かない（同アルティメット2回目でも減る）
    const s = game("bs49-008-e2-lv1")
    putSpirit(s, "p2", ARGYROS, 1) // Lv1
    const u1 = putSpirit(s, "p1", ULTIMATE, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: u1.instanceId })
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    u1.isRested = false
    handleAction(s, "p1", { type: "attack", instanceId: u1.instanceId })
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 3, `008-e2(Lv1): 同アルティメット2回目でもライフが減る(life=${s.players.p2.life})`)
}

console.log("=== 2. BS49-089（草薙ノ轟炎） ===")
{
    const PARASANO: CardData = {
        cardId: "TEST-PARASANO",
        name: "ゴッドシーカー パラサノカンナギ",
        type: "spirit",
        colors: ["red"],
        cost: 3,
        reduction: [],
        family: ["地竜"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    }
    const SUSANO: CardData = {
        ...getCard(GW_RED),
        cardId: "TEST-SUSANO",
        name: "創界神スサノヲ",
        colors: ["red", "blue"],
        family: ["創界神", "アマハラ"],
        effects: [],
    }
    withSyntheticCards([PARASANO, SUSANO], () => {
        // 2a. e1: パラサノカンナギのオープンで手札に加わり、創界神にコア+1
        const s1 = game("bs49-089-e1")
        const ownGw = putGw(s1, "p1", "TEST-SUSANO", 1)
        const parasano = putSpirit(s1, "p1", "TEST-PARASANO", 1)
        s1.players.p1.deck = [KUSANAGI, NON_CHIRYU_LOW, NON_CHIRYU_LOW]
        resolveAction(s1, "p1", parasano, { type: "revealOpen", count: 1 }, undefined, ["red"], "spirit", undefined, undefined, "TEST-PARASANO")
        assert(s1.players.p1.hand.includes(KUSANAGI), "089-e1: パラサノカンナギのオープンで手札に加わる")
        assert(ownGw.cores === 2, "089-e1: 創界神にボイドからコア+1")

        // 2b. e1 否定: 別カードでオープンされても手札に加わらない
        const s1n = game("bs49-089-e1-neg")
        const other = putSpirit(s1n, "p1", NON_CHIRYU_LOW, 1)
        s1n.players.p1.deck = [KUSANAGI, NON_CHIRYU_LOW]
        resolveAction(s1n, "p1", other, { type: "revealOpen", count: 1 }, undefined, ["red"], "spirit", undefined, undefined, NON_CHIRYU_LOW)
        assert(!s1n.players.p1.hand.includes(KUSANAGI), "089-e1(非該当): 別カードのオープンでは手札に加わらない")

        // 2c. e2: 創界神スサノヲのデッキ破棄で手札に加わり、創界神にコア+1
        const s2 = game("bs49-089-e2")
        const susano = putGw(s2, "p1", "TEST-SUSANO", 1)
        s2.players.p1.deck = [KUSANAGI, NON_CHIRYU_LOW]
        millDeck(s2, "p1", 1, "p1", { sourceType: "nexus", sourceCardId: "TEST-SUSANO", sourceInstanceId: susano.instanceId })
        assert(s2.players.p1.hand.includes(KUSANAGI), "089-e2: 創界神スサノヲの破棄で手札に加わる")
        assert(susano.cores === 2, "089-e2: 創界神にボイドからコア+1")

        // 2d. e3: フラッシュ破壊 + スサノヲ2つから計3コア(spread) → 相手創界神すべて-3
        const s3 = game("bs49-089-e3-spread")
        const su1 = putGw(s3, "p1", "TEST-SUSANO", 2)
        const su2 = putGw(s3, "p1", "TEST-SUSANO", 1)
        const oppSp = putSpirit(s3, "p2", TAURUS_X, 1) // BP8000 <= 30000
        const oppGw1 = putGw(s3, "p2", GW_PURPLE, 5)
        const oppGw2 = putGw(s3, "p2", GW_RED, 2)
        s3.players.p1.hand = [KUSANAGI]
        handleAction(s3, "p1", { type: "castMagic", handIndex: 0 })
        assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "089-e3: BP30000以下を破壊")
        assert(su1.cores === 0 && su2.cores === 0, "089-e3: スサノヲ2つから合計3コアをボイドへ(spread)")
        assert(oppGw1.cores === 2 && oppGw2.cores === 0, "089-e3: 相手創界神すべてから3個ずつボイドへ")

        // 2e. e3 (W49-3 Q7849): スサノヲに2コアしかない → 2コアはボイドへ行くが3個未満なので相手創界神は減らない
        const s3low = game("bs49-089-e3-short")
        const suLow = putGw(s3low, "p1", "TEST-SUSANO", 2)
        const oppGwKeep = putGw(s3low, "p2", GW_PURPLE, 4)
        s3low.players.p1.hand = [KUSANAGI]
        handleAction(s3low, "p1", { type: "castMagic", handIndex: 0 })
        assert(suLow.cores === 0, "089-e3(Q7849): 3個未満でも置ける2個はボイドへ置く")
        assert(oppGwKeep.cores === 4, "089-e3(Q7849): 3個置いていないので相手創界神のコアは減らない")

        // 2f. e3 (対話): 任意を断るとスサノヲも相手創界神も減らない
        const s3dec = game("bs49-089-e3-decline", true)
        const suDec = putGw(s3dec, "p1", "TEST-SUSANO", 3)
        const oppGwDec = putGw(s3dec, "p2", GW_PURPLE, 4)
        s3dec.players.p1.hand = [KUSANAGI]
        handleAction(s3dec, "p1", { type: "castMagic", handIndex: 0 })
        assert(s3dec.pendingChoice?.kind === "option" && s3dec.pendingChoice.confirm === true, "089-e3(対話): 創界神コアボイドの確認が出る")
        handleAction(s3dec, "p1", { type: "resolveChoice" })
        assert(suDec.cores === 3 && oppGwDec.cores === 4, "089-e3(対話): 断ると双方の創界神コアは動かない")
    })
}

console.log("=== 3. W49-16/17 & BS49-10thX01（金牛龍神ドラゴニック・タウラスX） ===")
{
    // 3a. e1: 6色軽減が効く（白シンボルで軽減）
    const s = game("bs49-10thx01-e1")
    putSpirit(s, "p1", CANCER_X, 1) // 白シンボル1
    const base = getCard(TAURUS_X).cost
    assert(effectiveCost(s, "p1", getCard(TAURUS_X)) === base - 1, "10thX01-e1: 白シンボルでも軽減される")
}
{
    // 3b. W49-16: Lv3で【星界放】を持ち、【界放】は持たない（Lv1では【星界放】も持たない）
    const s = game("bs49-10thx01-kw")
    const spLv1 = putSpirit(s, "p1", TAURUS_X, 1)
    const spLv3 = putSpirit(s, "p1", TAURUS_X, 5)
    assert(!spiritHasKeyword(s, "p1", spLv1, "seikaihou"), "10thX01(W49-16): Lv1では【星界放】を持たない")
    assert(spiritHasKeyword(s, "p1", spLv3, "seikaihou"), "10thX01(W49-16): Lv3で【星界放】を持つ")
    assert(!spiritHasKeyword(s, "p1", spLv3, "kaihou"), "10thX01(W49-16): 【星界放】は【界放】として数えない")
}
{
    // 3c. e2・e3・e4 (W49-17 countMax: 3): 6色創界神から2コア → 光導/化神が4体いても赤シンボル追加は最大3つ、BP比べで破壊されず、ブロック時シンボル差でライフ減少
    const s = game("bs49-10thx01-e4")
    const taurus = putSpirit(s, "p1", TAURUS_X, 5) // Lv3 (光導/化神 #1, BP17000, 元シンボル赤1)
    putSpirit(s, "p1", JUGGERNAUT, 1) // 化神 #2
    putSpirit(s, "p1", JUGGERNAUT, 1) // 化神 #3
    putSpirit(s, "p1", TAURUS_X, 1) // 光導/化神 #4
    const dan = putGw(s, "p1", GW_6COLOR, 3)
    const oppBlocker = putSpirit(s, "p2", YAMATA, 4) // Lv2 BP21000 (>17000)、シンボル2
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: taurus.instanceId })
    assert(dan.cores === 1, "10thX01-e4: 6色創界神から2コア移動")
    // 元シンボル1 + 追加上限3 = 合計4（4体いるので上限3が効いている）
    assert(instanceSymbolCount(taurus) === 4, `10thX01-e4(W49-17): シンボル追加上限3（計4、実測=${instanceSymbolCount(taurus)}）`)
    passFlash(s)
    // ブロック強制のため takeLife は拒否される
    const beforeLife = s.players.p2.life
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.battle !== null && s.players.p2.life === beforeLife, "10thX01-e2: 相手は可能ならブロックしなければならない")
    // ブロック実行 → シンボル差 (4 - 2 = 2) 個ライフがリザーブへ、さらに相手BP21000相手でも自分はBP比べで破壊されない
    const resBefore = s.players.p2.reserve
    handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    passFlash(s)
    assert(s.players.p2.life === 3, `10thX01-e3: シンボル差2個ライフ減少（残=${s.players.p2.life}）`)
    assert(s.players.p2.reserve === resBefore + 2, `10thX01-e3: ライフはリザーブへ置かれる(${resBefore}→${s.players.p2.reserve})`)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === taurus.instanceId), "10thX01-e4: BP比べで負けても自身は破壊されない")
}
{
    // 3d. e4 非該当: 6色創界神が無く赤創界神だけでは払えず、シンボル追加されない
    const s = game("bs49-10thx01-e4-no6c")
    const taurus = putSpirit(s, "p1", TAURUS_X, 5)
    const redGw = putGw(s, "p1", GW_RED, 3)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: taurus.instanceId })
    assert(redGw.cores === 3, "10thX01-e4(非6色): 赤創界神からはコアを動かせない")
    assert(instanceSymbolCount(taurus) === 1, "10thX01-e4(非6色): シンボル追加されない")
}

console.log("=== 4. BS49-10thX02（巨蟹武神キャンサードX） ===")
{
    // 4a. e1: 6色軽減
    const s = game("bs49-10thx02-e1")
    putSpirit(s, "p1", NON_CHIRYU_LOW, 1) // 赤シンボル1
    assert(effectiveCost(s, "p1", getCard(CANCER_X)) === getCard(CANCER_X).cost - 1, "10thX02-e1: 赤シンボルで白スピリットが軽減される")
}
{
    // 4b. e2 (Q7875-7878): 光導/化神のアタックは相手スピリット2体でしかブロックできず、アルティメット不可、バトルする1体はアタック側が選ぶ
    const s = game("bs49-10thx02-e2", true)
    const cancer = putSpirit(s, "p1", CANCER_X, 1) // Lv1 (光導/化神)
    const b1 = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    const u1 = putSpirit(s, "p2", ULTIMATE, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: cancer.instanceId })
    passFlash(s)
    // スピリット1体 + アルティメット1体ではブロック不可（アルティメット不可のため）
    handleAction(s, "p2", { type: "block", instanceId: b1.instanceId })
    assert(s.battle?.blockerInstanceId === null, "10thX02-e2: スピリット1体+アルティメットでは2体ブロック不可")
    handleAction(s, "p2", { type: "block", instanceId: u1.instanceId })
    assert(s.battle?.blockerInstanceId === null, "10thX02-e2: アルティメットはブロック不可")

    // スピリットをもう1体追加して2体でブロック → 攻撃側がバトル相手を選ぶ
    const b2 = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    handleAction(s, "p2", { type: "block", instanceId: b1.instanceId })
    assert(s.battle?.blockerInstanceId === null, "10thX02-e2: 1体目宣言時点ではまだブロック未完了")
    handleAction(s, "p2", { type: "block", instanceId: b2.instanceId })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.pid === "p1", `10thX02-e2(Q7875): 攻撃側がバトルする1体を選ぶ(choice=${s.pendingChoice?.kind}/${s.pendingChoice?.pid})`)
    handleAction(s, "p1", { type: "resolveChoice", instanceId: b1.instanceId })
    assert(s.battle?.blockerInstanceId === b1.instanceId, "10thX02-e2: 選んだ1体とバトルする")
    assert(b2.isRested === true, "10thX02-e2: 選ばれなかった1体も疲労している")
}
{
    // 4c. e3 & e4 (Lv2 【星界放】): ターンに1回6色創界神2コアで回復、ライフ減少時さらに1個トラッシュへ
    const s = game("bs49-10thx02-e3-e4")
    const cancer = putSpirit(s, "p1", CANCER_X, 3) // Lv2
    const dan = putGw(s, "p1", GW_6COLOR, 4)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: cancer.instanceId })
    assert(dan.cores === 2 && cancer.isRested === false, "10thX02-e4: 6色創界神2コアで回復する")
    passFlash(s)
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p2", { type: "takeLife" })
    // 元シンボル1個減 + e3 でさらに1個トラッシュ = 計2個減（5 → 3）
    assert(s.players.p2.life === 3, `10thX02-e3: ライフ減少時さらに1個減る（残=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === trashBefore + 1, "10thX02-e3: 追加1個はトラッシュへ置かれる")
    // 2回目アタック: oncePerTurn で回復しない
    handleAction(s, "p1", { type: "attack", instanceId: cancer.instanceId })
    assert(dan.cores === 2 && cancer.isRested === true, "10thX02-e4: ターンに1回のため2回目は回復しない")
}

console.log("=== 5. BS49-X01（恐龍武神ムラクモレックス） ===")
{
    // 5a. W49-16: 【天界放】を持ち【界放】は持たない
    const s = game("bs49-x01-kw")
    const mura = putSpirit(s, "p1", MURAKUMO, 1)
    assert(spiritHasKeyword(s, "p1", mura, "tenkaihou"), "X01(W49-16): 【天界放】を持つ")
    assert(!spiritHasKeyword(s, "p1", mura, "kaihou"), "X01(W49-16): 【天界放】は【界放】に含まれない")
}
{
    // 5b. e1 (W49-3): 1コアしか無い赤創界神 → 1コアは自身に置くが2個未満なので破壊・相手創界神除去は起きない（Q7849）
    const s = game("bs49-x01-e1-short")
    const mura = putSpirit(s, "p1", MURAKUMO, 1)
    const redGw = putGw(s, "p1", GW_RED, 1)
    const oppSp = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: mura.instanceId })
    assert(redGw.cores === 0 && mura.cores === 2, "X01-e1(Q7849): 2個未満でも1個は自身に置く")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "X01-e1(Q7849): 2個置いていないので破壊は起きない")
}
{
    // 5c. e1 (W49-3 色配列 red/blue + 青シンボルあり + 回復ターン1回) & e3 (Lv2 効果破壊でライフ-1)
    const s = game("bs49-x01-e1-e3")
    const mura = putSpirit(s, "p1", MURAKUMO, 3) // Lv2
    const blueGw = putGw(s, "p1", GW_BLUE, 4) // 青創界神
    putSpirit(s, "p1", KAISHU, 1) // 青シンボル
    const oppSp1 = putSpirit(s, "p2", NON_CHIRYU_LOW, 1) // BP1000
    const oppSp2 = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    const oppGw = putGw(s, "p2", GW_PURPLE, 5)
    s.phase = "attack"
    // 1回目アタック: 青創界神から2コア → oppSp1破壊(→e3でライフ-1) → 相手創界神-2 → 自身回復
    handleAction(s, "p1", { type: "attack", instanceId: mura.instanceId })
    assert(blueGw.cores === 2 && mura.cores === 5, "X01-e1: 青創界神から2コアを自身に置く")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "X01-e1: 自身BP以下の相手スピリットを破壊")
    assert(oppGw.cores === 3, "X01-e1: 青シンボルありで相手創界神コア2個をボイドへ")
    assert(mura.isRested === false, "X01-e1: 自身を回復する")
    assert(s.players.p2.life === 4, "X01-e3: 効果破壊で相手ライフ1個リザーブへ")
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" }) // バトル終了
    // 2回目アタック: 破壊と相手創界神-2はもう一度起きるが、回復はターン1回のため起きない
    handleAction(s, "p1", { type: "attack", instanceId: mura.instanceId })
    assert(blueGw.cores === 0, "X01-e1(2回目): 再び2コア移動")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp2.instanceId), "X01-e1(2回目): 再び破壊")
    assert(oppGw.cores === 1, "X01-e1(2回目): 再び相手創界神コア2個ボイド")
    assert(mura.isRested === true, "X01-e1(2回目): 回復はターンに1回なので疲労のまま")
}
{
    // 5d. e1 非該当: 紫創界神からは取れない／青シンボル無しでは相手創界神コアは減らない
    const s = game("bs49-x01-e1-noblue")
    const mura = putSpirit(s, "p1", MURAKUMO, 1) // Lv1
    const purpGw = putGw(s, "p1", GW_PURPLE, 4)
    const redGw = putGw(s, "p1", GW_RED, 2)
    const oppGw = putGw(s, "p2", GW_PURPLE, 4)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: mura.instanceId })
    assert(purpGw.cores === 4 && redGw.cores === 0, "X01-e1: 赤/青以外の紫創界神からは取らず赤から取る")
    assert(oppGw.cores === 4 && mura.isRested === true, "X01-e1: 青シンボル無しなら相手創界神除去も回復も起きない")
}
{
    // 5e. e2 (バトル破壊でライフ-1) と e3 (同時2体破壊でライフ-1は1回だけ)
    const s = game("bs49-x01-e2-battle")
    const mura = putSpirit(s, "p1", MURAKUMO, 3) // Lv2
    const oppBlocker = putSpirit(s, "p2", NON_CHIRYU_LOW, 1) // BP1000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: mura.instanceId })
    passFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
    passFlash(s)
    assert(s.players.p2.life === 4, `X01-e2: Lv2バトル破壊で相手ライフ1個リザーブへ(life=${s.players.p2.life}, battle=${Boolean(s.battle)}, opp=${s.players.p2.field.spirits.length})`)

    // 同時2体効果破壊 → e2 は1回だけ発火
    const sBatch = game("bs49-x01-e2-batch")
    const muraB = putSpirit(sBatch, "p1", MURAKUMO, 3)
    putSpirit(sBatch, "p2", NON_CHIRYU_LOW, 1)
    putSpirit(sBatch, "p2", NON_CHIRYU_LOW, 1)
    sBatch.phase = "attack"
    handleAction(sBatch, "p1", { type: "attack", instanceId: muraB.instanceId })
    resolveAction(sBatch, "p1", muraB, { type: "destroy", count: 2, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit", undefined, undefined, MURAKUMO)
    assert(sBatch.players.p2.life === 4, "X01-e2: 同時2体破壊でもライフ減少は1回だけ")
}

console.log("=== 6. W49-17 & BS49-X04（神撃甲龍ジャガンナート） ===")
{
    // 6a. e1 (W49-17): 相手手札+手元=9枚(÷3=3 → countMax:2 で上限2) → バウンス + 白創界神3コア → 白シンボル+2
    const s = game("bs49-x04-e1-cap")
    const jug = putSpirit(s, "p1", JUGGERNAUT, 1) // 元シンボル白1
    const whiteGw = putGw(s, "p1", GW_WHITE, 4)
    const opp1 = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    s.players.p2.hand = [NON_CHIRYU_LOW, NON_CHIRYU_LOW, NON_CHIRYU_LOW, NON_CHIRYU_LOW, NON_CHIRYU_LOW]
    s.players.p2.tegamoto = [NON_CHIRYU_LOW, NON_CHIRYU_LOW, NON_CHIRYU_LOW] // バウンス後 hand 6 + tegamoto 3 = 9
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: jug.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "X04-e1: 相手スピリットを手札に戻す")
    // 白創界神から3コア移動(1→4でLv2到達) → 続けてe2が発動し自身に+2コア(計6)
    assert(whiteGw.cores === 1 && jug.cores === 6, `X04-e1: 白創界神から3コアを自身に置く(gw=${whiteGw.cores}, jug=${jug.cores})`)
    assert(instanceSymbolCount(jug) === 3, `X04-e1(W49-17): シンボル追加上限2（元1+追加2=3、実測=${instanceSymbolCount(jug)}）`)
}
{
    // 6b. e1 (W49-17 payResolve): 相手手札+手元=2枚以下(÷3=0) → 後半が解決できないため払えない（コアが動かない）
    const s = game("bs49-x04-e1-zero")
    const jug = putSpirit(s, "p1", JUGGERNAUT, 1)
    const whiteGw = putGw(s, "p1", GW_WHITE, 4)
    s.players.p2.hand = [NON_CHIRYU_LOW]
    s.players.p2.tegamoto = [NON_CHIRYU_LOW] // 合計2枚 → 追加0
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: jug.instanceId })
    assert(whiteGw.cores === 4 && jug.cores === 1, "X04-e1(W49-17): 手札+手元2枚以下では追加0のため払えず、創界神コアが動かない")
    assert(instanceSymbolCount(jug) === 1, "X04-e1(W49-17): シンボルも増えない")
}
{
    // 6c. e2・e3 (個体ごとターン1回共有、アタック時のみブロックされない)
    const INDIDA_GW: CardData = {
        ...getCard(GW_WHITE),
        cardId: "TEST-INDIDA",
        name: "創界神インディーダ",
        colors: ["white"],
        family: ["創界神", "インディーダ"],
        effects: [],
    }
    withSyntheticCards([INDIDA_GW], () => {
        const s = game("bs49-x04-e2-e3")
        const jug1 = putSpirit(s, "p1", JUGGERNAUT, 3) // Lv2
        const jug2 = putSpirit(s, "p1", JUGGERNAUT, 3) // 2体目（別個体）
        const indida = putGw(s, "p1", "TEST-INDIDA", 0)
        const oppBlocker = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
        s.phase = "attack"
        handleAction(s, "p1", { type: "attack", instanceId: jug1.instanceId })
        assert(jug1.cores + indida.cores === 5, `X04-e2: 自身かインディーダ創界神にボイドからコア+2(jug1=${jug1.cores}, indida=${indida.cores})`)
        passFlash(s)
        // ブロックされないためブロック不可
        handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId })
        assert(s.battle?.blockerInstanceId === null, "X04-e2: アタック時はブロックされない")
        handleAction(s, "p2", { type: "takeLife" })
        // 同じ個体のブロック時(e3)は同ターン内では発火しない（e2と共有）
        const totalBefore = jug1.cores + indida.cores
        fireTrigger(s, "p1", jug1, "onBlock")
        assert(jug1.cores + indida.cores === totalBefore, "X04-e2/e3: 同個体は同ターン内に再度使えない")
        // 2体目（別個体）は同ターン内でも使える（onceScope: "name" ではない）
        const totalBefore2 = jug2.cores + indida.cores
        fireTrigger(s, "p1", jug2, "onBlock")
        assert(jug2.cores + indida.cores === totalBefore2 + 2, "X04-e3: 別個体なら同ターン内でも使える")
        assert(!s.timedEffects.some((t) => t.target.kind === "instance" && t.target.instanceId === jug2.instanceId && t.content.some((c) => c.type === "unblockable")), "X04-e3: ブロック時はブロックされないが付かない")
    })
}

console.log("=== 7. BS49-X06（轟海覇神ヤマタハイドラノカミ） ===")
{
    const ARMOR_BLUE: CardData = {
        cardId: "TEST-ARMOR-BLUE",
        name: "テスト装甲青",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "TEST-ARMOR-BLUE-e1", kind: "keyword", levels: [1], keyword: "armor", colors: ["blue"] }],
    }
    const SUPER_ARMOR_BLUE: CardData = {
        cardId: "TEST-SUPER-ARMOR-BLUE",
        name: "テスト超装甲青",
        type: "spirit",
        colors: ["white"],
        cost: 3,
        reduction: [],
        family: ["武装"],
        levels: [{ level: 1, cores: 1, bp: 3000 }],
        symbol: ["white"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [{ id: "TEST-SUPER-ARMOR-BLUE-e1", kind: "keyword", levels: [1], keyword: "superArmor", colors: ["blue"] }],
    }
    withSyntheticCards([ARMOR_BLUE, SUPER_ARMOR_BLUE], () => {
        // 7a. e1 (召喚時【天界放】): 地竜/海首を除外し、赤シンボルありで非装甲耐性・装甲を貫通し、重装甲・超装甲は防がれる
        const s = game("bs49-x06-e1-pierce")
        putGw(s, "p1", GW_BLUE, 3) // 青創界神から取れる（color: ["red", "blue"]）
        putSpirit(s, "p1", NON_CHIRYU_LOW, 1) // 自分の赤シンボル
        const oppChiryu = putSpirit(s, "p2", CHIRYU, 1)
        const oppKaishu = putSpirit(s, "p2", KAISHU, 1)
        const oppImmune = putSpirit(s, "p2", FULL_IMMUNE, 1)
        const oppArmor = putSpirit(s, "p2", "TEST-ARMOR-BLUE", 1)
        const oppHeavy = putSpirit(s, "p2", HEAVY_ARMOR_BLUE, 3) // Lv2で【重装甲：白/青】
        const oppSuper = putSpirit(s, "p2", "TEST-SUPER-ARMOR-BLUE", 1)
        s.players.p1.hand = [YAMATA]
        handleAction(s, "p1", { type: "summon", handIndex: 0 })
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppChiryu.instanceId), "X06-e1: 地竜は破壊しない")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppKaishu.instanceId), "X06-e1: 海首は破壊しない")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppImmune.instanceId), "X06-e1: 赤シンボルありで非装甲耐性を貫通破壊")
        assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppArmor.instanceId), "X06-e1: 赤シンボルありで【装甲：青】を貫通破壊")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppHeavy.instanceId), "X06-e1: 【重装甲：青】には防がれる")
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppSuper.instanceId), "X06-e1: 【超装甲：青】には防がれる")
    })
}
{
    // 7b. e2 (Q7869): 破壊後の残存効果（BS41-030）は貫通で止められない
    const s = game("bs49-x06-e2-q7869")
    const y = putSpirit(s, "p1", YAMATA, 1)
    putSpirit(s, "p1", NON_CHIRYU_LOW, 1) // 自分の赤シンボル
    putGw(s, "p1", GW_RED, 3)
    const remain = putSpirit(s, "p2", REMAIN_SPIRIT, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: y.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === remain.instanceId) && remain.isRested, "X06-e2(Q7869): 破壊後にフィールドに残る効果は防げない")
}
{
    // 7c. e2 非該当: 赤シンボルが無いとき（ヤマタ自身は青のみ）は貫通せず、非装甲耐性に防がれる
    const s = game("bs49-x06-e2-nored")
    const y = putSpirit(s, "p1", YAMATA, 1)
    putGw(s, "p1", GW_BLUE, 3)
    const oppImmune = putSpirit(s, "p2", FULL_IMMUNE, 1)
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: y.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppImmune.instanceId), "X06-e2(赤シンボル無し): 貫通せず非装甲耐性に防がれる")
}
{
    // 7d. e3 (Lv2 自分のアタックステップ): 地竜/海首のバトル中は相手マジック不可、非地竜/海首・Lv1なら可
    const s = game("bs49-x06-e3-lock")
    const yLv2 = putSpirit(s, "p1", YAMATA, 4) // Lv2 (4コア)
    const chiryu = putSpirit(s, "p1", CHIRYU, 1)
    const kaishu = putSpirit(s, "p1", KAISHU, 1)
    const nonFamily = putSpirit(s, "p1", NON_CHIRYU_LOW, 1)
    putSpirit(s, "p2", NON_CHIRYU_LOW, 1) // マジック対象
    s.players.p2.hand = [FLASH_MAGIC]
    s.phase = "attack"
    // 地竜アタック → 相手フラッシュ不可
    handleAction(s, "p1", { type: "attack", instanceId: chiryu.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.hand.includes(FLASH_MAGIC), "X06-e3: Lv2で地竜バトル中は相手マジック使用不可")
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    // 海首アタック → 相手フラッシュ不可
    handleAction(s, "p1", { type: "attack", instanceId: kaishu.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p2.hand.includes(FLASH_MAGIC), "X06-e3: Lv2で海首バトル中は相手マジック使用不可")
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    // 非地竜/海首がアタック → マジック使用可
    handleAction(s, "p1", { type: "attack", instanceId: nonFamily.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.hand.includes(FLASH_MAGIC), "X06-e3: 非地竜/海首バトル中は相手マジック使用可")
    passFlash(s)
    handleAction(s, "p2", { type: "takeLife" })

    // Lv1 に下がった状態では地竜バトル中でもマジック使用可
    yLv2.cores = 1
    refreshLevelAsOverrides(s)
    chiryu.isRested = false
    s.players.p2.hand = [FLASH_MAGIC]
    handleAction(s, "p1", { type: "attack", instanceId: chiryu.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.hand.includes(FLASH_MAGIC), "X06-e3(Lv1): Lv1では相手マジック使用可")
}

console.log("すべてのチェックに合格しました 🎉（part2179）")
