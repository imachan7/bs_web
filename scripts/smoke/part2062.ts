// smoke パート2062（BS47-u09 先行6枚：G47-1【星読】・G47-14 whileEntry手札使用禁止・G47-16【天空封印】・F46-4 revealedAs・F46-12 summonConditionIgnoreSelf）
import { createGame, createInstance, getCard, handleAction, placeBurst, refreshLevelAsOverrides, spiritHasKeyword } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { effectiveCost } from "../../shared/cost"
import { effectiveBp } from "../../shared/rules"
import { handCardBanned } from "../../shared/rules/constraints"
import { summonDenial } from "../../server/src/logic/summonGate"

let failed = 0
function assert(cond: boolean, msg: string) {
    if (!cond) {
        console.error(`  ❌ ${msg}`)
        failed++
    } else {
        console.log(`  ✅ ${msg}`)
    }
}

const DRAG_TAURUS = "BS47-005" // 天星12宮 雷星獣ドラグ・タウラス（赤・コスト4・【星読】アタック時）
const STEIN_GOYLE = "BS47-014" // 天星12宮 魔星人シュタイン・ゴイル（紫・コスト3・【星読】召喚時）
const LEOZARD = "BS47-042" // 天星12宮 氷星獣レオザード（白・コスト4・【星読】アタック時・重装甲）
const SCOR_RITTER = "BS47-074" // 天星12宮 鋼星騎スコルリッター（青・コスト8・バースト・【星読】アタック時）
const HORUS_TEMPLE = "BS47-094" // ホルスの天空神殿（緑・ネクサス・revealedAs・配置時・【天空封印】）
const HOR_AKHTY = "BS47-X03" // 天空鳳凰ホル＝アクティ（緑・アルティメット・F46-12・【界放：3】）

const VANILLA = "BS01-001" // ゴラドン（赤・コスト1・BP1000・光導なし）
const KODO_SPIRIT = "BS47-008" // コスト3以上・系統「光導」
const OPENED_TO_HAND = "SD40-004" // デッキからオープンされたら手札に加えられる（非光導・Q7548用）
const TENKU_SPIRIT = "BS47-026" // 天空鳥ナイルバード（緑・爪鳥・カード名に「天空」を含む）
const DAN = "BS47-10thX02" // 創界神ダン（6色・緑含む創界神、Lv2手札6枚以下で相手効果耐性）
const RED_MAGIC = "BS47-097" // 赤マジック（重装甲確認用）
const WHITE_MAGIC = "BS01-144" // サイレントウォール（白マジック・手札使用禁止確認用）
const BIG_SPIRIT = "BS47-CP02" // コスト12スピリット（最高コスト破壊確認用）

function game(name: string, interactive = false): GameState {
    const s = createGame(name, { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = interactive
    s.turn = 2
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGW(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 前提: カードの機械確認 ===")
for (const id of [DRAG_TAURUS, STEIN_GOYLE, LEOZARD, SCOR_RITTER, HORUS_TEMPLE, HOR_AKHTY, KODO_SPIRIT, OPENED_TO_HAND, TENKU_SPIRIT, DAN]) {
    assert(getCard(id).cardId === id, `${id}確認`)
}
assert(getCard(OPENED_TO_HAND).family.every((f) => f !== "光導"), "SD40-004は非光導")
assert(getCard(TENKU_SPIRIT).name.includes("天空") && getCard(TENKU_SPIRIT).family.includes("爪鳥"), "BS47-026は天空・爪鳥")

console.log("=== 1. BS47-005 天星12宮 雷星獣ドラグ・タウラス（軽減6色・【星読】・Q7548・バウンス耐性） ===")
{
    // 1a: 軽減シンボルは6色としても扱う（赤スピリット2体で軽減2）
    const s = game("bs47-005-1a")
    putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VANILLA, 1)
    const cost = effectiveCost(s, "p1", getCard(DRAG_TAURUS))
    assert(cost === 2, `1a: 6色軽減でコスト4→2（実値:${cost}）`)

    // 1a2: 同じ節を持つほかの3枚も、赤のシンボルで軽減できる
    for (const id of [STEIN_GOYLE, LEOZARD, SCOR_RITTER]) {
        const sr = game(`bs47-reduction-${id}`)
        const before = effectiveCost(sr, "p1", getCard(id))
        putSpirit(sr, "p1", VANILLA, 1)
        assert(effectiveCost(sr, "p1", getCard(id)) === before - 1, `1a2: ${id} は赤のシンボル1つでコスト-1`)
    }

    // 1b: 【星読】光導オープン→手札回収＋BP+5000(4000→9000)＋自BP以下の相手破壊
    const s2 = game("bs47-005-1b")
    const atk = putSpirit(s2, "p1", DRAG_TAURUS, 1) // Lv1 BP4000
    assert(spiritHasKeyword(s2, "p1", atk, "seidoku"), "1b: 【星読】ラベルを持つ")
    const oppSp = putSpirit(s2, "p2", SCOR_RITTER, 1) // Lv1 BP7000（4000では不可、+5000の9000以下で破壊可）
    s2.players.p1.deck = [KODO_SPIRIT, VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s2.players.p1.hand.includes(KODO_SPIRIT), "1b: 光導を手札に加えた")
    assert(effectiveBp(s2, "p1", atk) === 9000, `1b: BP+5000で9000（実値:${effectiveBp(s2, "p1", atk)}）`)
    assert(s2.players.p2.field.spirits.every((x) => x.instanceId !== oppSp.instanceId), "1b: BP9000以下の相手を破壊")

    // 1c: 【星読】非光導（オープン時回収なし）→デッキ下へ、BP+5000も破壊も起きない
    const s3 = game("bs47-005-1c")
    const atk3 = putSpirit(s3, "p1", DRAG_TAURUS, 1)
    putSpirit(s3, "p2", VANILLA, 1) // BP1000
    s3.players.p1.deck = [BIG_SPIRIT, VANILLA, VANILLA]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    assert(!s3.players.p1.hand.includes(BIG_SPIRIT), "1c: 非光導は手札に加わらない")
    assert(s3.players.p1.deck[s3.players.p1.deck.length - 1] === BIG_SPIRIT, "1c: 非光導はデッキの下へ")
    assert(effectiveBp(s3, "p1", atk3) === 4000, "1c: BP増加しない")
    assert(s3.players.p2.field.spirits.length === 1, "1c: 相手破壊されない")

    // 1d: Q7548：非光導だがオープン時効果（openedBy）で手札に加えたときも追加効果が発揮する
    const s4 = game("bs47-005-1d")
    const atk4 = putSpirit(s4, "p1", DRAG_TAURUS, 1)
    putSpirit(s4, "p2", VANILLA, 1)
    s4.players.p1.deck = [OPENED_TO_HAND, VANILLA, VANILLA]
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    assert(s4.players.p1.hand.includes(OPENED_TO_HAND), "1d(Q7548): openedByで手札に加えた")
    assert(effectiveBp(s4, "p1", atk4) === 9000, "1d(Q7548): BP+5000が発揮")
    assert(s4.players.p2.field.spirits.length === 0, "1d(Q7548): 相手破壊も発揮")

    // 1e: 光導スピリットは相手の効果で手札/デッキに戻らない（e3）
    const s5 = game("bs47-005-1e")
    putSpirit(s5, "p1", DRAG_TAURUS, 1)
    const nonKodo = putSpirit(s5, "p1", VANILLA, 1)
    resolveAction(s5, "p2", null, { type: "return", to: "hand", count: 1, all: true, filter: { kinds: ["spirit"] } }, undefined, ["white"], "magic")
    assert(s5.players.p1.field.spirits.some((x) => x.cardId === DRAG_TAURUS), "1e: 光導スピリットはバウンスされない")
    assert(s5.players.p1.field.spirits.every((x) => x.instanceId !== nonKodo.instanceId), "1e: 非光導スピリットはバウンスされる")
    resolveAction(s5, "p2", null, { type: "return", to: "deckBottom", count: 1, all: true, filter: { kinds: ["spirit"] } }, undefined, ["white"], "magic")
    assert(s5.players.p1.field.spirits.some((x) => x.cardId === DRAG_TAURUS), "1e: 光導スピリットはデッキ戻しもされない")
}

console.log("=== 2. BS47-014 天星12宮 魔星人シュタイン・ゴイル（【星読】召喚時アルティメット対応・ブロック破壊） ===")
{
    // 2a: 召喚時【星読】光導オープン→相手アルティメットのコア1個をリザーブへ
    const s = game("bs47-014-2a")
    const oppUlt = putUltimate(s, "p2", HOR_AKHTY, 3)
    s.players.p1.deck = [KODO_SPIRIT, VANILLA]
    s.players.p1.hand = [STEIN_GOYLE]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.includes(KODO_SPIRIT), "2a: 召喚時【星読】で光導回収")
    assert(oppUlt.cores === 2, `2a: 相手アルティメットのコア1個をリザーブへ（残:${oppUlt.cores}）`)

    // 2b: 召喚時【星読】非光導→コア除去なし
    const s2 = game("bs47-014-2b")
    const oppUlt2 = putUltimate(s2, "p2", HOR_AKHTY, 3)
    s2.players.p1.deck = [VANILLA, VANILLA]
    s2.players.p1.hand = [STEIN_GOYLE]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(oppUlt2.cores === 3, "2b: 非光導ならコア除去なし")

    // 2c: Lv2以上アタック時、ブロックした相手スピリット/アルティメットを破壊（e3）
    const s3 = game("bs47-014-2c")
    const atk = putSpirit(s3, "p1", STEIN_GOYLE, 3) // Lv2
    const blk = putUltimate(s3, "p2", HOR_AKHTY, 3) // BP16000だがブロック時効果で破壊
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s3)
    handleAction(s3, "p2", { type: "block", instanceId: blk.instanceId })
    assert(s3.players.p2.field.ultimates.length === 0, "2c: Lv2でブロックした相手アルティメットを破壊")

    // 2d: Lv1ではブロック時破壊は発揮しない
    const s4 = game("bs47-014-2d")
    const atk4 = putSpirit(s4, "p1", STEIN_GOYLE, 1) // Lv1
    const blk4 = putUltimate(s4, "p2", HOR_AKHTY, 3)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    closeFlash(s4)
    handleAction(s4, "p2", { type: "block", instanceId: blk4.instanceId })
    assert(s4.players.p2.field.ultimates.length === 1, "2d: Lv1ではブロック破壊なし")
}

console.log("=== 3. BS47-042 天星12宮 氷星獣レオザード（【星読】ターン1回回復・重装甲） ===")
{
    // 3a: 1回目アタックで光導回収→回復、2回目アタックで光導回収しても2回目は回復しない
    const s = game("bs47-042-3a")
    const atk = putSpirit(s, "p1", LEOZARD, 2) // Lv2
    s.players.p1.deck = [KODO_SPIRIT, KODO_SPIRIT, VANILLA]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(!atk.isRested, "3a: 1回目光導回収で回復した")
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    // 2回目アタック
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.players.p1.hand.length === 2, "3a: 2回目も【星読】自体は発揮して手札回収")
    assert(atk.isRested, "3a: ターンに1回なので2回目は回復しない")

    // 3b: 1回目非光導ではターン1回枠を使わず、回復しない
    const s2 = game("bs47-042-3b")
    const atk2 = putSpirit(s2, "p1", LEOZARD, 2)
    s2.players.p1.deck = [VANILLA, KODO_SPIRIT]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(atk2.isRested, "3b: 非光導なので回復しない")

    // 3c: Lv2重装甲：赤/紫/緑（赤マジック破壊を受けない）
    const s3 = game("bs47-042-3c")
    putSpirit(s3, "p1", LEOZARD, 2) // Lv2 BP6000
    s3.players.p2.hand = [RED_MAGIC]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: s3.players.p1.field.spirits[0]!.instanceId })
    handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s3.players.p1.field.spirits.length === 1, "3c: Lv2重装甲で赤マジックを受けない")
}

console.log("=== 4. BS47-074 天星12宮 鋼星騎スコルリッター（バースト・【星読】whileEntry手札使用禁止） ===")
{
    // 4a: ライフ減少後バースト→最高コスト破壊＋無償召喚
    const s = game("bs47-074-4a")
    placeBurst(s, "p2", SCOR_RITTER)
    const atk = putSpirit(s, "p1", VANILLA, 1) // コスト1
    const big = putSpirit(s, "p1", BIG_SPIRIT, 1) // コスト12
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p1.field.spirits.every((x) => x.instanceId !== big.instanceId), "4a: 最高コストの相手を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === SCOR_RITTER), "4a: 自身を無償召喚")

    // 4b: Lv2アタック時【星読】光導回収→アタック中相手手札使用禁止、Lv1化で解除、Lv2復帰で再有効（Q7633）
    const s2 = game("bs47-074-4b")
    const atk2 = putSpirit(s2, "p1", SCOR_RITTER, 2) // Lv2
    s2.players.p1.deck = [KODO_SPIRIT, VANILLA]
    s2.players.p2.hand = [WHITE_MAGIC]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(handCardBanned(s2, "p2", WHITE_MAGIC) !== null, "4b: Lv2【星読】回収後、相手手札使用禁止")
    // Lv1 に下がると無効（Q7633）
    atk2.cores = 1
    refreshLevelAsOverrides(s2)
    assert(handCardBanned(s2, "p2", WHITE_MAGIC) === null, "4b(Q7633): Lv1に下がると手札使用禁止が無効になる")
    // Lv2 に戻ると再有効（Q7633）
    atk2.cores = 2
    refreshLevelAsOverrides(s2)
    assert(handCardBanned(s2, "p2", WHITE_MAGIC) !== null, "4b(Q7633): Lv2に戻ると手札使用禁止が再有効")

    // 4c: 相手の手札保護（創界神ダンLv2・手札6枚以下）があるときは使用できる（Q7632）
    const s3 = game("bs47-074-4c")
    const atk3 = putSpirit(s3, "p1", SCOR_RITTER, 2)
    putGW(s3, "p2", DAN, 1) // Lv2手札保護
    s3.players.p1.deck = [KODO_SPIRIT, VANILLA]
    s3.players.p2.hand = [WHITE_MAGIC]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    assert(handCardBanned(s3, "p2", WHITE_MAGIC) === null, "4c(Q7632): 相手手札保護があれば使用可能")

    // 4d: 非光導オープン時は相手手札使用禁止にならない
    const s4 = game("bs47-074-4d")
    const atk4 = putSpirit(s4, "p1", SCOR_RITTER, 2)
    s4.players.p1.deck = [VANILLA, VANILLA]
    s4.players.p2.hand = [WHITE_MAGIC]
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    assert(handCardBanned(s4, "p2", WHITE_MAGIC) === null, "4d: 非光導オープン時は手札使用禁止なし")
}

console.log("=== 5. BS47-094 ホルスの天空神殿（F46-4 revealedAs・配置時・【天空封印】） ===")
{
    // 5a: F46-4 緑の効果でオープン時に系統「界渡」ブレイヴカードとして回収可／他色では不可／召喚不可
    const s = game("bs47-094-5a")
    s.players.p1.deck = [HORUS_TEMPLE, VANILLA]
    resolveAction(
        s,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["green"],
        "magic",
    )
    assert(s.players.p1.hand.includes(HORUS_TEMPLE), "5a: 緑の効果で界渡ブレイヴとして回収可")

    const sBlue = game("bs47-094-5a-blue")
    sBlue.players.p1.deck = [HORUS_TEMPLE, VANILLA]
    resolveAction(
        sBlue,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "hand", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["blue"],
        "magic",
    )
    assert(!sBlue.players.p1.hand.includes(HORUS_TEMPLE), "5a: 青の効果ではブレイヴ扱いにならない")

    const sSum = game("bs47-094-5a-sum")
    sSum.players.p1.deck = [HORUS_TEMPLE, VANILLA]
    resolveAction(
        sSum,
        "p1",
        null,
        {
            type: "sequence",
            actions: [
                { type: "revealOpen", from: "ownDeck", count: 1 },
                { type: "moveCards", from: "revealed", dest: "summon", pay: "free", count: 1, pick: { cardType: "brave", family: "界渡" } },
            ],
        },
        undefined,
        ["green"],
        "magic",
    )
    assert(sSum.players.p1.field.spirits.length === 0, "5a: ネクサスなので召喚はできない")

    // 5b: 配置時（e2）カード名に「天空」を含む自スピリット/アルティメットへボイドから+2コア
    const s2 = game("bs47-094-5b")
    const tenku = putUltimate(s2, "p1", HOR_AKHTY, 1)
    s2.players.p1.hand = [HORUS_TEMPLE]
    handleAction(s2, "p1", { type: "setNexus", handIndex: 0 })
    assert(tenku.cores === 3, `5b: 配置時で「天空」アルティメットに+2コア（実値:${tenku.cores}）`)

    // 5b2: 体数の指定が無いので、2個を2体に1個ずつ分けて置ける（BS33-070 と同じ読み）
    const sp = game("bs47-094-5b2", true)
    const t1 = putUltimate(sp, "p1", HOR_AKHTY, 1)
    const t2 = putSpirit(sp, "p1", TENKU_SPIRIT, 1)
    sp.players.p1.hand = [HORUS_TEMPLE]
    handleAction(sp, "p1", { type: "setNexus", handIndex: 0 })
    for (const t of [t1, t2]) {
        assert(sp.pendingChoice !== null, "5b2: 置き先を1個ずつ選ぶ")
        handleAction(sp, "p1", { type: "resolveChoice", instanceId: t.instanceId })
    }
    assert(t1.cores === 2 && t2.cores === 2, `5b2: 1個ずつ分けて置けた（${t1.cores}・${t2.cores}）`)

    // 5c: Lv2【天空封印】（e3）自ターンに「天空」召喚でリザーブのソウルコアをライフへ（ターン1回）
    const s3 = game("bs47-094-5c")
    const nex = putNexus(s3, "p1", HORUS_TEMPLE, 2) // Lv2
    assert(spiritHasKeyword(s3, "p1", nex, "tenkuFuuin"), "5c: 【天空封印】ラベルを持つ")
    s3.players.p1.soulCore = { zone: "reserve" }
    s3.players.p1.hand = [TENKU_SPIRIT]
    handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: false, placeSoulCoreFromReserve: false })
    const scZone: string | undefined = s3.players.p1.soulCore?.zone
    assert(scZone === "life", `5c: ソウルコアがライフへ移動（zone:${scZone}）`)
    assert(s3.players.p1.life === 6, `5c: ライフ+1（実値:${s3.players.p1.life}）`)

    // 5d: Lv1では【天空封印】不発
    const s4 = game("bs47-094-5d")
    putNexus(s4, "p1", HORUS_TEMPLE, 0) // Lv1
    s4.players.p1.soulCore = { zone: "reserve" }
    s4.players.p1.hand = [TENKU_SPIRIT]
    handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: false, placeSoulCoreFromReserve: false })
    assert(s4.players.p1.soulCore?.zone === "reserve", "5d: Lv1では【天空封印】不発")
}

console.log("=== 6. BS47-X03 天空鳳凰ホル＝アクティ（F46-12・【界放：3】アタック時） ===")
{
    // 6a: 通常召喚は爪鳥0体で不可、爪鳥ありで可。オープン中からの召喚は爪鳥0体でも召喚条件無視（F46-12）
    const s = game("bs47-x03-6a")
    assert(summonDenial(s, { pid: "p1", cardId: HOR_AKHTY, from: "hand", cause: "normal", paid: true }) !== null, "6a: 手札通常召喚は爪鳥0体で不可")
    assert(summonDenial(s, { pid: "p1", cardId: HOR_AKHTY, from: "revealed", cause: "effect", paid: true }) === null, "6a: オープン中召喚は爪鳥0体でも召喚条件無視")
    assert(summonDenial(s, { pid: "p1", cardId: HOR_AKHTY, from: "tegamoto", cause: "normal", paid: true }) !== null, "6a(Q19548): 手元召喚は召喚条件を無視できない")

    // 6b: Lv3アタック時：爪鳥アルティメットを1コスト召喚→残りデッキ下→相手ライフ-1→緑創界神3コア自身へ置いて回復
    const s2 = game("bs47-x03-6b")
    const atk = putUltimate(s2, "p1", HOR_AKHTY, 1) // Lv3
    const gw = putGW(s2, "p1", DAN, 4) // 緑含む創界神
    s2.players.p1.deck = [HOR_AKHTY, VANILLA, VANILLA, VANILLA]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s2.players.p1.field.ultimates.length === 2, "6b: 爪鳥アルティメットを1コスト召喚")
    assert(s2.players.p2.life === 4, `6b: アルティメット召喚で相手ライフ-1（実値:${s2.players.p2.life}）`)
    assert(gw.cores === 1, `6b: 緑創界神から3コア移動（残:${gw.cores}）`)
    assert(atk.cores === 4, `6b: 自身に+3コア（実値:${atk.cores}）`)
    assert(!atk.isRested, "6b: 【界放：3】で自身が回復")

    // 6c: Q19551：爪鳥スピリットを召喚したときはライフ減少も【界放】回復も起きない
    const s3 = game("bs47-x03-6c")
    const atk3 = putUltimate(s3, "p1", HOR_AKHTY, 1)
    const gw3 = putGW(s3, "p1", DAN, 4)
    s3.players.p1.deck = [TENKU_SPIRIT, VANILLA, VANILLA, VANILLA]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    assert(s3.players.p1.field.spirits.some((x) => x.cardId === TENKU_SPIRIT), "6c: 爪鳥スピリットを召喚")
    assert(s3.players.p2.life === 5, "6c(Q19551): スピリット召喚時は相手ライフ減らない")
    assert(gw3.cores === 4, "6c(Q19551): スピリット召喚時は【界放】不可")
    assert(atk3.isRested, "6c(Q19551): スピリット召喚時は回復しない")

    // 6e: 残りを戻す順番を選んだあとでも、召喚したアルティメットを見てライフを減らす（6d と逆の側）
    const s5 = game("bs47-x03-6e", true)
    const atk5 = putUltimate(s5, "p1", HOR_AKHTY, 1)
    putGW(s5, "p1", DAN, 4)
    s5.players.p1.deck = [HOR_AKHTY, VANILLA, VANILLA, VANILLA]
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId })
    for (let i = 0; i < 12 && s5.pendingChoice !== null; i++) {
        const c = s5.pendingChoice
        const err = handleAction(s5, "p1", c.orderPick !== undefined
            ? { type: "resolveChoice", order: c.orderPick.keys }
            : c.kind === "option" ? { type: "resolveChoice", option: c.options![0]! }
            : c.kind === "card" ? { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 }
            : { type: "resolveChoice", instanceId: c.candidates[0]! })
        assert(err === null, `6e: 選択が通る（${c.prompt}：${err}）`)
        if (err !== null) break
    }
    assert(s5.players.p1.field.ultimates.length === 2 && s5.players.p2.life === 4, `6e: 召喚してライフ-1（ライフ${s5.players.p2.life}）`)
    assert(!atk5.isRested, "6e: 【界放：3】で回復")

    // 6d: アルティメットがめくれても召喚しなければ、ライフ減少も【界放】も起きない
    const s4 = game("bs47-x03-6d", true)
    const atk4 = putUltimate(s4, "p1", HOR_AKHTY, 1)
    const gw4 = putGW(s4, "p1", DAN, 4)
    s4.players.p1.deck = [HOR_AKHTY, VANILLA, VANILLA, VANILLA]
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    handleAction(s4, "p1", { type: "resolveChoice", option: s4.pendingChoice!.options![0]! }) // 3枚オープンする
    assert(s4.pendingChoice?.kind === "card", `6d: 召喚するカードの選択が立つ（${s4.pendingChoice?.prompt}）`)
    for (let i = 0; i < 6 && s4.pendingChoice !== null; i++) {
        const c = s4.pendingChoice
        const err = handleAction(s4, "p1", c.orderPick !== undefined ? { type: "resolveChoice", order: c.orderPick.keys } : { type: "resolveChoice" }) // 選ばない
        assert(err === null, `6d: 選ばない操作が通る（${err}）`)
        if (err !== null) break
    }
    assert(s4.pendingChoice === null && s4.players.p1.deck.length === 4, "6d: 3枚はデッキの下に戻った")
    assert(s4.players.p1.field.ultimates.length === 1, "6d: 召喚しなかった")
    assert(s4.players.p2.life === 5 && gw4.cores === 4 && atk4.isRested, `6d: 召喚しなければ何も起きない（ライフ${s4.players.p2.life}・創界神${gw4.cores}）`)
}

if (failed > 0) {
    console.error(`\n❌ ${failed} 件の失敗があります（part2062）`)
    process.exit(1)
}
console.log("すべてのチェックに合格しました 🎉（part2062）")
