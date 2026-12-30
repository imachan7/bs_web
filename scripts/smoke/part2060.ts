// smoke パート2060（BS46 u09 全12枚：BS46-005・010・020・021・023・024・025・041・044・056・073・076）
import { assert, createGame, createInstance, enableSoulCore, getCard, handleAction, resolveAction } from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost } from "../../shared/cost"
import { effectiveBp } from "../../shared/rules/bp"
import { countSymbols, instanceSymbolCount } from "../../shared/rules/symbols"
import { summonDenial } from "../../shared/rules/summonGate"
import { cardHasFamily, spiritHasFamily } from "../../shared/rules/keywordState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const HIGH_BP = "BS01-X01" // 龍皇ジークフリード（赤・高BP）
const BLUE_NEXUS = "BS03-116" // 英雄の喪失（青1色・通常ネクサス）
const RED_NEXUS = "BS01-096" // 燃えさかる戦場（赤1色・通常ネクサス）
const SEIRYU = "BS46-004" // 星の神託者オーレーン（赤・星竜スピリット）
const APOLLON = "BS44-X07" // 創界神アポローン（赤・オリン）
const OSIRIS = "BS44-X08" // 創界神オシリス（紫・エジット）
const ARTEMIS = "BS44-X09" // 創界神アルテミス（白・オリン）
const RORO = "BS44-XX02" // 創界神ロロ（全色・コスト3以上すべてで《神託》）
const SET = "BS45-X09" // 創界神セト（青1色・エジット）
const ELECTRA = "BS44-043" // セブンシスターズ エレクトラー
const KOJUU_Z = "BS46-002" // ゴッドシーカー サンダー・Z・ウィゼル（赤・皇獣・「Z」）
const PURPLE_KAIWATARI = "BS46-023" // 謎神メジェド（紫・界渡スピリット）
const BURST_GREEN = "BS46-037" // 七大英雄獣 覇王獣テセウス（緑・相手アタック後バースト無償召喚）
const ACCEL_WHITE = "BS46-049" // 鋼鉄機空士ライサンダー（白・アクセル2(1)でデッキトップ2枚から「鋼鉄」1枚を1コスト召喚）
const KOUTETSU = "BS46-042" // ゴッドシーカー 鋼鉄乙女005シビュラ（白・カード名に「鋼鉄」）
const MAGIC_BLUE_SUMMON = "BS42-094" // クイックドロウ（青・フラッシュで手札の「神銃」ブレイヴを無償召喚）
const SHINJU_BRAVE = "BS42-072" // 神銃ブレイヴ
const JUKI_C6 = "BS46-028" // 呪鬼・コスト6
const TSUME_SP = "BS46-034" // 爪鳥スピリット
const KOURIN_RED = "BS40-008" // 煌速龍マッハドラゴン（赤・フラッシュ《煌臨：コスト3以上》）
const SOKU_SP = "BS01-053" // スタッグビートル（緑・【神速】フラッシュ召喚スピリット）

const GORILLA = "BS46-005"
const LOXIAS = "BS46-010"
const RENA = "BS46-020"
const DEATH_WARRIOR = "BS46-021"
const MEDJED = "BS46-023"
const DEATH_HARPY = "BS46-024"
const DEATH_CURSE = "BS46-025"
const MEROPE = "BS46-041"
const XENOPHON = "BS46-044"
const KHEPRI = "BS46-056"
const DAMASCUS = "BS46-073"
const GRYPH = "BS46-076"

function game(seed: string, phase: "main" | "attack" = "main"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 12
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 25 }, () => VANILLA)
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 2) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function costOf(s: GameState, pid: PlayerId, cardId: string): number {
    return effectiveCost(s, pid, getCard(cardId))
}

// =========================================================================
// 1. BS46-005 サンダー・Z・ゴリラ（e1 皇獣バウンス耐性 / e2 Z BP+5000 / e3 G46-1 相手創界神シンボル0）
// =========================================================================
console.log("=== 1. BS46-005 サンダー・Z・ゴリラ（e1・e2・e3 G46-1） ===")
{
    // e1: 皇獣バウンス耐性（手札・デッキとも戻らない、非皇獣は戻る）
    const s = game("u09-005-e1")
    const g = putSpirit(s, "p1", GORILLA, 1)
    const nonKojuu = putSpirit(s, "p1", VANILLA, 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, g.instanceId, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === g.instanceId), "005-e1: 皇獣は相手の手札戻しを受けない")
    resolveAction(s, "p2", null, { type: "return", to: "deckBottom", count: 1 }, g.instanceId, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === g.instanceId), "005-e1: 皇獣は相手のデッキ戻しを受けない")
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, nonKojuu.instanceId, ["white"], "magic")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === nonKojuu.instanceId), "005-e1: 非皇獣は通常どおり戻る")
}
{
    // e2: Lv2-3 自分アタックステップ中、「Z」を含む自分スピリット BP+5000
    const s = game("u09-005-e2", "main")
    const g = putSpirit(s, "p1", GORILLA, 2) // Lv2: 5000
    const zSp = putSpirit(s, "p1", KOJUU_Z, 1)
    const zSpBase = effectiveBp(s, "p1", zSp)
    const other = putSpirit(s, "p1", VANILLA, 1) // 1000
    assert(effectiveBp(s, "p1", g) === 5000, "005-e2: メインステップはBP+5000しない")
    s.phase = "attack"
    assert(effectiveBp(s, "p1", g) === 10000, "005-e2: 自分アタックステップで自身(Z)がBP+5000")
    assert(effectiveBp(s, "p1", zSp) === zSpBase + 5000, "005-e2: 味方「Z」スピリットもBP+5000")
    assert(effectiveBp(s, "p1", other) === 1000, "005-e2: 「Z」を含まないスピリットは上がらない")
    s.turnPlayer = "p2"
    assert(effectiveBp(s, "p1", g) === 5000, "005-e2: 相手アタックステップは上がらない")
}
{
    // e3 (G46-1): Lv3 相手の創界神ネクサスのシンボルを0にする（軽減・シンボル数え・ライフ減少・場離れ即時復帰）
    const s = game("u09-005-e3", "main")
    const g = putSpirit(s, "p1", GORILLA, 2) // Lv2（まだ無効）
    const oppGw = putGw(s, "p2", APOLLON, 3) // 神シンボル1
    const ownGw = putGw(s, "p1", APOLLON, 3) // 自分の創界神は対象外
    assert(instanceSymbolCount(oppGw) === 1, "005-e3: Lv2時は相手創界神のシンボルは1")
    assert(countSymbols(s.players.p2, ["god"]) === 1, "005-e3: Lv2時はシンボル数えに神1が含まれる")
    assert(costOf(s, "p2", LOXIAS) === 4, "005-e3: Lv2時は相手創界神の神シンボルで軽減される")

    // Lv3 に上げる（コア4）
    g.cores = 4
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppGw) === 0, "005-e3: Lv3で相手創界神のシンボルが0になる")
    assert(countSymbols(s.players.p2, ["god"]) === 0, "005-e3: シンボル数えでも0になる")
    assert(costOf(s, "p2", LOXIAS) === 5, "005-e3: 軽減でも0として扱われる（5→5）")
    assert(instanceSymbolCount(ownGw) === 1, "005-e3: 自分の創界神のシンボルは0にならない")

    // ライフ減少：相手創界神のシンボル数(selfSymbols)ぶんライフを減らす効果（Lv2時は1減り、Lv3時は0減る）
    const sLife = game("u09-005-life", "attack")
    sLife.turnPlayer = "p2"
    const gLife = putSpirit(sLife, "p1", GORILLA, 2) // Lv2
    const gwAtk = putGw(sLife, "p2", APOLLON, 3)
    const p1LifeBefore = sLife.players.p1.life
    resolveAction(sLife, "p2", gwAtk, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1, countCounter: "selfSymbols" })
    assert(sLife.players.p1.life === p1LifeBefore - 1, "005-e3: Lv2時は相手創界神のシンボル1つぶんライフが減る")
    gLife.cores = 4
    refreshLevelAsOverrides(sLife)
    const p1LifeAtLv3 = sLife.players.p1.life
    resolveAction(sLife, "p2", gwAtk, { type: "removeCores", side: "opponent", from: ["life"], to: "reserve", count: 1, countCounter: "selfSymbols" })
    assert(sLife.players.p1.life === p1LifeAtLv3, "005-e3: Lv3時は相手創界神のシンボルが0になりライフが減らない")

    // 発生源が場を離れたら、その場で戻る
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, g.instanceId, ["purple"], "magic")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === g.instanceId), "005-e3: ゴリラが場を離れた")
    assert(instanceSymbolCount(oppGw) === 1, "005-e3: 場離れ直後に相手創界神のシンボルが1に戻る")
    assert(countSymbols(s.players.p2, ["god"]) === 1, "005-e3: 場離れ直後にシンボル数えも1に戻る")
    assert(costOf(s, "p2", LOXIAS) === 4, "005-e3: 場離れ直後に軽減も復活する")
}

// =========================================================================
// 2. BS46-010 龍星の狩人ロクシアース（e1 星竜召喚時コスト3召喚 / e2 アタック時BP4000破壊 / e3 G46-2 オリン創界神コア上限+1000）
// =========================================================================
console.log("=== 2. BS46-010 龍星の狩人ロクシアース（e1・e2・e3 G46-2） ===")
{
    // e1: 自分の星竜スピリット召喚時、手札のロクシアースをコスト3として召喚できる（非星竜では誘発しない）
    const s = game("u09-010-e1", "main")
    s.players.p1.hand = [VANILLA, SEIRYU, LOXIAS]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "010-e1: 非星竜召喚")
    assert(s.players.p1.hand.includes(LOXIAS), "010-e1: 非星竜の召喚ではロクシアースは出ない")

    const resBefore = s.players.p1.reserve
    const idxSeiryu = s.players.p1.hand.indexOf(SEIRYU)
    assert(handleAction(s, "p1", { type: "summon", handIndex: idxSeiryu }) === null, "010-e1: 星竜召喚")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === LOXIAS), "010-e1: 星竜召喚でロクシアースが手札から召喚された")
    assert(s.players.p1.reserve < resBefore, "010-e1: コスト3（軽減適用後）＋維持コアを支払った")
}
{
    // e2 & e3 (G46-2): Lv1はBP4000以下のみ、Lv2＋オリン創界神コア3個で上限+3000→BP7000破壊可（非オリンは数えない）
    const s = game("u09-010-e23", "attack")
    const lox = putSpirit(s, "p1", LOXIAS, 1) // Lv1
    putGw(s, "p1", APOLLON, 3) // オリン・コア3
    putGw(s, "p1", OSIRIS, 5) // エジット・コア5（対象外）
    const opp7k = putSpirit(s, "p2", GORILLA, 4) // Lv3: BP7000
    const opp4k = putSpirit(s, "p2", VANILLA, 1) // BP1000
    assert(handleAction(s, "p1", { type: "attack", instanceId: lox.instanceId }) === null, "010-e2: Lv1アタック")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp4k.instanceId), "010-e2: Lv1でBP1000を破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp7k.instanceId), "010-e3: Lv1ではBP7000を破壊できない")

    const s2 = game("u09-010-e3-lv2", "attack")
    const lox2 = putSpirit(s2, "p1", LOXIAS, 3) // Lv2
    putGw(s2, "p1", APOLLON, 3) // オリン・コア3（+3000 → 7000）
    putGw(s2, "p1", OSIRIS, 5) // エジット・コア5（数えない → 9000は届かない）
    const opp7k2 = putSpirit(s2, "p2", GORILLA, 4) // BP7000
    const opp9k = putSpirit(s2, "p2", DAMASCUS, 2) // Lv2: BP9000
    assert(handleAction(s2, "p1", { type: "attack", instanceId: lox2.instanceId }) === null, "010-e3: Lv2アタック")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp7k2.instanceId), "010-e3: オリン創界神コア3個で上限7000になりBP7000を破壊")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp9k.instanceId), "010-e3: 非オリン(エジット)のコアは数えないのでBP9000は残る")
}

// =========================================================================
// 3. BS46-020 ゴッドシーカー 司書ドール†レナ†（e1 召喚時3枚オープン / e2 G46-3 緑/白/青の効果召喚+3コスト）
// =========================================================================
console.log("=== 3. BS46-020 ゴッドシーカー 司書ドール†レナ†（e1・e2 G46-3） ===")
{
    // e1: 3枚オープンして紫界渡スピリットを手札に加え、残りをデッキの下へ
    const s = game("u09-020-e1", "main")
    s.players.p1.hand = [RENA]
    s.players.p1.deck.unshift(PURPLE_KAIWATARI, VANILLA, VANILLA)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "020-e1: レナ召喚")
    assert(s.players.p1.hand.includes(PURPLE_KAIWATARI), "020-e1: オープンから紫の界渡スピリットを手札に加えた")
    assert(!s.players.p1.hand.includes(VANILLA), "020-e1: 対象外カードは手札に加わらずデッキ下へ戻った")
}
{
    // e2 (G46-3) (a) バースト（緑 BS46-037）：アタックステップ中は+3余分コストが必要
    const sShort = game("u09-020-burst-short", "attack")
    putSpirit(sShort, "p1", RENA, 1)
    const atk = putSpirit(sShort, "p1", VANILLA, 1)
    sShort.players.p2.burst = BURST_GREEN
    sShort.players.p2.reserve = 3 // +3余分＋維持1=4必要なので足りない
    assert(handleAction(sShort, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "020-e2(burst): コア不足時アタック")
    assert(!sShort.players.p2.field.spirits.some((sp) => sp.cardId === BURST_GREEN), "020-e2(burst): 緑バースト召喚は3コスト払えないと召喚できない")

    const sOk = game("u09-020-burst-ok", "attack")
    putSpirit(sOk, "p1", RENA, 1)
    const atkOk = putSpirit(sOk, "p1", VANILLA, 1)
    sOk.players.p2.burst = BURST_GREEN
    sOk.players.p2.reserve = 6 // 3余分＋1維持＝4消費 → 残り2
    assert(handleAction(sOk, "p1", { type: "attack", instanceId: atkOk.instanceId }) === null, "020-e2(burst): コア十分時アタック")
    assert(sOk.players.p2.field.spirits.some((sp) => sp.cardId === BURST_GREEN), "020-e2(burst): 緑バースト召喚は3コスト払えば召喚できる")
    assert(sOk.players.p2.reserve === 2, `020-e2(burst): 余分3+維持1=4消費（実残=${sOk.players.p2.reserve}）`)
}
{
    // e2 (G46-3) (b) 【アクセル】（白 BS46-049）：1固定コスト＋3余分＝4コスト支払い
    const s = game("u09-020-accel", "attack")
    putSpirit(s, "p1", RENA, 1)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [ACCEL_WHITE]
    s.players.p2.deck.unshift(KOUTETSU, VANILLA)
    s.players.p2.reserve = 12
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "020-e2(accel): アタック宣言")
    const resBefore = s.players.p2.reserve
    const err = handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS46-049-e1" })
    assert(err === null, `020-e2(accel): 白アクセル使用 (${err})`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === KOUTETSU), "020-e2(accel): 白アクセルから鋼鉄スピリットを召喚")
    // BS46-049 アクセルコスト2（軽減なし）+ 固定1 + 余分3 + 維持1 = 7消費
    assert(resBefore - s.players.p2.reserve === 7, `020-e2(accel): 白アクセル召喚で+3余分コストを支払った（消費=${resBefore - s.players.p2.reserve}）`)
}
{
    // e2 (G46-3) (c) マジック（青 BS42-094 クイックドロウ）：ブレイヴ無償召喚に+3余分コスト
    const s = game("u09-020-magic", "attack")
    putSpirit(s, "p1", RENA, 1)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [MAGIC_BLUE_SUMMON, SHINJU_BRAVE]
    s.players.p2.reserve = 10
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "020-e2(magic): アタック宣言")
    const magicCost = costOf(s, "p2", MAGIC_BLUE_SUMMON) // 3
    const resBefore = s.players.p2.reserve
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `020-e2(magic): 青マジック使用 (${err})`)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === SHINJU_BRAVE), "020-e2(magic): 青マジックでブレイヴ召喚成功")
    // マジック3 + 余分3 + 維持1 = 7消費
    assert(resBefore - s.players.p2.reserve === magicCost + 3 + 1, `020-e2(magic): 青マジックのブレイヴ召喚で+3余分コストを支払った（消費=${resBefore - s.players.p2.reserve}）`)
}
{
    // e2 (G46-3) (d) 創界神ネクサスの効果（白 BS44-X09 創界神アルテミス）＋ (e) 多色（赤＋緑）＋ (f) 対象外色（赤）＋ (g) メインステップ
    const s = game("u09-020-gw", "attack")
    putSpirit(s, "p1", RENA, 1)
    const gw = putGw(s, "p2", ARTEMIS, 4)
    s.players.p2.hand = [VANILLA]
    s.players.p2.reserve = 6
    resolveAction(s, "p2", gw, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["white"], "nexus")
    assert(s.players.p2.field.spirits.length === 1, "020-e2(gw): 白創界神の効果で召喚成功")
    assert(s.players.p2.reserve === 2, `020-e2(gw): 白創界神の効果召喚で+3余分+1維持=4消費（実残=${s.players.p2.reserve}）`)

    // 多色（赤＋緑）：緑を含むので+3余分コストが掛かる
    s.players.p2.hand = [VANILLA]
    s.players.p2.reserve = 6
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["red", "green"], "spirit")
    assert(s.players.p2.field.spirits.length === 2, "020-e2(multi): 多色(赤+緑)の効果で召喚成功")
    assert(s.players.p2.reserve === 2, `020-e2(multi): 緑を含む多色で+3余分+1維持=4消費（実残=${s.players.p2.reserve}）`)

    // 対象外色（赤のみ）：余分コスト0
    s.players.p2.hand = [VANILLA]
    s.players.p2.reserve = 6
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["red"], "spirit")
    assert(s.players.p2.field.spirits.length === 3, "020-e2(red): 赤の効果で召喚成功")
    assert(s.players.p2.reserve === 5, `020-e2(red): 赤の効果は余分0（維持1のみ消費、実残=${s.players.p2.reserve}）`)

    // メインステップ：白の効果でも余分コスト0
    s.phase = "main"
    s.players.p2.hand = [VANILLA]
    s.players.p2.reserve = 6
    resolveAction(s, "p2", gw, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["white"], "nexus")
    assert(s.players.p2.reserve === 5, `020-e2(main): メインステップは余分0（実残=${s.players.p2.reserve}）`)
}
{
    // e2 (G46-3) (h) 【不死】で3コスト余分が掛かる（fushi.ts の実経路）
    const FUSHI_ID = "SD41-001" // デスリターナー（コスト2・【不死：0/3】）
    const COST0_SP = "BS01-001" // ゴドラ（コスト0）
    const fushiCard = getCard(FUSHI_ID)
    const origColors = [...fushiCard.colors]
    try {
        fushiCard.colors = ["purple", "white"]
        // コア不足（リザーブ4＋破壊戻り1=5 < コスト2+余分3+維持1=6）→ 不死召喚できない
        const sNo = game("u09-020-fushi-no", "attack")
        putSpirit(sNo, "p1", RENA, 1)
        const victimNo = putSpirit(sNo, "p2", COST0_SP, 1) // コスト0
        sNo.players.p2.trashCards = [FUSHI_ID]
        sNo.players.p2.reserve = 4
        resolveAction(sNo, "p1", null, { type: "destroy", count: 1 }, victimNo.instanceId, ["red"], "magic")
        assert(!sNo.players.p2.field.spirits.some((sp) => sp.cardId === FUSHI_ID), "020-e2(fushi): コア不足だと【不死】で3コスト余分を払えず召喚されない")

        // コア十分（リザーブ6＋破壊戻り1=7 → 2+3+1=6消費で残り1）
        const sOk = game("u09-020-fushi-ok", "attack")
        putSpirit(sOk, "p1", RENA, 1)
        const victimOk = putSpirit(sOk, "p2", COST0_SP, 1)
        sOk.players.p2.trashCards = [FUSHI_ID]
        sOk.players.p2.reserve = 6
        resolveAction(sOk, "p1", null, { type: "destroy", count: 1 }, victimOk.instanceId, ["red"], "magic")
        assert(sOk.players.p2.field.spirits.some((sp) => sp.cardId === FUSHI_ID), "020-e2(fushi): 3コスト余分を払って【不死】召喚できた")
        assert(sOk.players.p2.reserve === 1, `020-e2(fushi): コスト2+余分3+維持1=6消費（実残=${sOk.players.p2.reserve}）`)
    } finally {
        fushiCard.colors = origColors
    }
}
{
    // e2 (G46-3) (i) トラッシュからの召喚で3コスト余分が掛かる
    const sNo = game("u09-020-trash-no", "attack")
    putSpirit(sNo, "p1", RENA, 1)
    const whiteSpNo = putSpirit(sNo, "p2", "BS45-035", 1)
    sNo.players.p2.trashCards = [VANILLA]
    sNo.players.p2.reserve = 2 // 場の1コア込みでも計3 < 余分3+維持1=4
    resolveAction(sNo, "p2", whiteSpNo, { type: "moveCards", from: "trash", dest: "summon", count: 1, pay: "free" })
    assert(!sNo.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "020-e2(trash): 3コスト余分が足りずトラッシュから召喚できない")

    const sOk = game("u09-020-trash-ok", "attack")
    putSpirit(sOk, "p1", RENA, 1)
    const whiteSpOk = putSpirit(sOk, "p2", "BS45-035", 1)
    sOk.players.p2.trashCards = [VANILLA]
    sOk.players.p2.reserve = 6
    resolveAction(sOk, "p2", whiteSpOk, { type: "moveCards", from: "trash", dest: "summon", count: 1, pay: "free" })
    assert(sOk.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "020-e2(trash): 3コスト余分を払ってトラッシュから召喚できた")
    assert(sOk.players.p2.reserve === 2, `020-e2(trash): 余分3+維持1=4消費（実残=${sOk.players.p2.reserve}）`)
}
{
    // e2 (G46-3) (j) デッキからオープンした召喚で3コスト余分が掛かる
    const sNo = game("u09-020-open-no", "attack")
    putSpirit(sNo, "p1", RENA, 1)
    const whiteSpNo = putSpirit(sNo, "p2", "BS45-035", 1)
    sNo.players.p2.deck.unshift(VANILLA)
    sNo.players.p2.reserve = 2 // 場の1コア込みでも計3 < 余分3+維持1=4
    resolveAction(sNo, "p2", whiteSpNo, { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "summon", count: 1, pay: "free" }] })
    assert(!sNo.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "020-e2(open): 3コスト余分が足りずオープンから召喚できない")

    const sOk = game("u09-020-open-ok", "attack")
    putSpirit(sOk, "p1", RENA, 1)
    const whiteSpOk = putSpirit(sOk, "p2", "BS45-035", 1)
    sOk.players.p2.deck.unshift(VANILLA)
    sOk.players.p2.reserve = 6
    resolveAction(sOk, "p2", whiteSpOk, { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "summon", count: 1, pay: "free" }] })
    assert(sOk.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "020-e2(open): 3コスト余分を払ってオープンから召喚できた")
    assert(sOk.players.p2.reserve === 2, `020-e2(open): 余分3+維持1=4消費（実残=${sOk.players.p2.reserve}）`)
}
{
    // e2 (G46-3) (k) 復活（BS45-035 白 reviveOnDestroy + summonSpiritFromHand fixed:1）で3コスト余分が掛かる
    const REVIVE_SRC = "BS45-035"
    const KIJUU_6 = "BS45-040"
    // コア不足（リザーブ3 + 場の1コア=4 < fixed:1 + 余分3 + 維持1 = 5）→ 復活召喚できない
    const sNo = game("u09-020-revive-no", "attack")
    putSpirit(sNo, "p1", RENA, 1)
    const revNo = putSpirit(sNo, "p2", REVIVE_SRC, 1)
    sNo.players.p2.hand = [KIJUU_6]
    sNo.players.p2.reserve = 3
    resolveAction(sNo, "p1", null, { type: "destroy", count: 1 }, revNo.instanceId, ["red"], "magic")
    assert(!sNo.players.p2.field.spirits.some((sp) => sp.cardId === KIJUU_6), "020-e2(revive): 3コスト余分が足りず復活召喚できない")

    // コア十分（リザーブ6、BS45-035は手札へ戻りコア1がリザーブへ→ 6+1 - (fixed1+余分3+維持1) = 2）
    const sOk = game("u09-020-revive-ok", "attack")
    putSpirit(sOk, "p1", RENA, 1)
    const revOk = putSpirit(sOk, "p2", REVIVE_SRC, 1)
    sOk.players.p2.hand = [KIJUU_6]
    sOk.players.p2.reserve = 6
    resolveAction(sOk, "p1", null, { type: "destroy", count: 1 }, revOk.instanceId, ["red"], "magic")
    assert(sOk.players.p2.field.spirits.some((sp) => sp.cardId === KIJUU_6), "020-e2(revive): 3コスト余分を払って復活召喚できた")
    assert(sOk.players.p2.hand.includes(REVIVE_SRC), "020-e2(revive): 復活元は手札へ戻った")
    assert(sOk.players.p2.reserve === 2, `020-e2(revive): fixed1+余分3+維持1=5消費・戻り+1で残り2（実残=${sOk.players.p2.reserve}）`)
}

// =========================================================================
// 4. BS46-021 デスウォーリアー（e1 G46-4 破壊時トラッシュから呪鬼コスト4召喚＋《神託》不発）
// =========================================================================
console.log("=== 4. BS46-021 デスウォーリアー（e1 G46-4） ===")
{
    const s = game("u09-021", "main")
    s.interactiveTargets = true
    const gw = putGw(s, "p1", RORO, 1) // コスト3以上すべての召喚で《神託》する
    const van = putSpirit(s, "p1", VANILLA, 1) // デスハーピィ召喚時の強制自壊の身代わり
    const dw = putSpirit(s, "p1", DEATH_WARRIOR, 1)
    s.players.p1.trashCards = [DEATH_HARPY] // 呪鬼・コスト4
    s.players.p1.reserve = 5
    const gwCoresBefore = gw.cores
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, dw.instanceId, ["red"], "magic")
    for (let i = 0; i < 15 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "option" && c.options) {
            const pick = c.options.find((o) => o.includes("1個")) ?? c.options[0]!
            assert(handleAction(s, c.pid, { type: "resolveChoice", option: pick }) === null, "021-e1: option 処理")
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }) === null, "021-e1: トラッシュのデスハーピィ選択")
        } else if (c.candidates.includes(van.instanceId)) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", instanceId: van.instanceId }) === null, "021-e1: 身代わりバニラを破壊")
        } else if (c.candidates.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", instanceId: c.candidates[0]! }) === null, "021-e1: 候補選択")
        } else {
            assert(handleAction(s, c.pid, { type: "resolveChoice" }) === null, "021-e1: 選択完了")
        }
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DEATH_HARPY), "021-e1: 破壊時にトラッシュの呪鬼コスト4を1コストで召喚")
    assert(gw.cores === gwCoresBefore, `021-e1: この効果で《神託》は発揮されない（cores=${gw.cores}）`)
    // デスウォーリアー破壊(+1) - 1コスト召喚(-1) - 維持1(-1) + デスハーピィ召喚時で身代わりバニラ破壊(+1) = 5
    assert(s.players.p1.reserve === 5, `021-e1: 1コスト+維持1消費（実残=${s.players.p1.reserve}）`)
}

// =========================================================================
// 5. BS46-023 謎神メジェド（e1〜e9 9系統付与 / e10 G46-5 1ドロー任意＋相手創界神同名1つ残し破壊）
// =========================================================================
console.log("=== 5. BS46-023 謎神メジェド（e1〜e9・e10 G46-5） ===")
{
    // e1〜e9: 9系統の付与（場・カードとも）
    const s = game("u09-023-fam", "main")
    const m = putSpirit(s, "p1", MEDJED, 1)
    const cardData = getCard(MEDJED)
    for (const f of ["界渡", "魔影", "幽魔", "夜族", "呪鬼", "冥主", "死竜", "妖蛇", "無魔", "魔神"]) {
        assert(spiritHasFamily(s, "p1", m, f), `023-e1..e9: 場のスピリットが系統「${f}」を持つ`)
        assert(cardHasFamily(s, "p1", cardData, f), `023-e1..e9: 場外のカードも系統「${f}」を持つ`)
    }
}
{
    // e10 (a): 対話モードで「1ドローを断る」→「破壊を実行」→ 使用者(p1)が残す1つを選ぶ
    // 破壊された創界神の通常コア→ボイド、[ソウルコア]→リザーブ、カード→トラッシュ
    const s = game("u09-023-e10-a", "main")
    enableSoulCore(s)
    s.interactiveTargets = true
    const gwKeep = putGw(s, "p2", APOLLON, 3)
    const gwDrop = putGw(s, "p2", APOLLON, 2) // 通常1＋ソウルコア1
    s.players.p2.soulCore = { zone: "instance", instanceId: gwDrop.instanceId }
    const gwSolo = putGw(s, "p2", OSIRIS, 2) // 同名1つなので対象外
    s.players.p1.hand = [MEDJED]
    const p2ResBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "023-e10(a): メジェド召喚")
    // 1. ドロー確認 → 断る（option 省略で断る）
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", `023-e10(a): ドロー確認が出る（kind=${s.pendingChoice?.kind}）`)
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "023-e10(a): 1ドローを断る")
    assert(s.players.p1.hand.length === 0, "023-e10(a): ドローを断ったので手札は増えない")
    // 2. 創界神破壊の確認 → 受ける
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", `023-e10(a): 創界神破壊の確認が出る（kind=${s.pendingChoice?.kind}）`)
    const destYes = s.pendingChoice!.options![0]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: destYes }) === null, "023-e10(a): 創界神破壊を受ける")
    // 3. 残す1つを使用者(p1)が選ぶ → gwKeep を残す
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "023-e10(a): 残す1つを使用者(p1)が選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: gwKeep.instanceId }) === null, "023-e10(a): gwKeepを残す")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === gwKeep.instanceId), "023-e10(a): 選んだgwKeepが残った")
    assert(!s.players.p2.field.grandwalkers.some((g) => g.instanceId === gwDrop.instanceId), "023-e10(a): gwDropが破壊された")
    assert(s.players.p2.field.grandwalkers.some((g) => g.instanceId === gwSolo.instanceId), "023-e10(a): 同名1つのオシリスは残った")
    assert(s.players.p2.trashCards.includes(APOLLON), "023-e10(a): 破壊された創界神カードはトラッシュへ")
    const p2SoulZone = (s.players.p2.soulCore as { zone: string } | null)?.zone
    assert(p2SoulZone === "reserve", "023-e10(a): Q22727 創界神上の[ソウルコア]はリザーブへ戻る")
    assert(s.players.p2.reserve === p2ResBefore + 1, `023-e10(a): Q629 通常コアはボイドへ行き、リザーブは[ソウルコア]の1個だけ増える（実=${s.players.p2.reserve - p2ResBefore}）`)
}
{
    // e10 (b): 対話モードで「1ドローを受ける」→「破壊を断る」
    const s = game("u09-023-e10-b", "main")
    s.interactiveTargets = true
    putGw(s, "p2", APOLLON, 2)
    putGw(s, "p2", APOLLON, 2)
    s.players.p1.hand = [MEDJED]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "023-e10(b): メジェド召喚")
    const drawYes = s.pendingChoice!.options![0]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: drawYes }) === null, "023-e10(b): 1ドローを受ける")
    assert(s.players.p1.hand.length === 1, "023-e10(b): 1枚ドローした")
    const destNo = s.pendingChoice!.options![s.pendingChoice!.options!.length - 1]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: destNo }) === null, "023-e10(b): 創界神破壊を断る")
    assert(s.players.p2.field.grandwalkers.length === 2, "023-e10(b): 破壊を断ったので相手創界神は2つとも残る")
}

// =========================================================================
// 6. BS46-024 デスハーピィ（e1 召喚時自分1体破壊→相手が相手1体破壊 / e2 G46-4 破壊時手札/トラッシュから呪鬼コスト5召喚＋《神託》不発）
// =========================================================================
console.log("=== 6. BS46-024 デスハーピィ（e1・e2 G46-4） ===")
{
    const s = game("u09-024", "main")
    const gw = putGw(s, "p1", RORO, 1)
    putSpirit(s, "p1", VANILLA, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DEATH_HARPY, DEATH_CURSE] // DEATH_CURSE = 呪鬼・コスト5
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "024-e1: デスハーピィ召喚")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "024-e1: 自分1体破壊→相手が相手1体を破壊した")

    const harpy = s.players.p1.field.spirits.find((sp) => sp.cardId === DEATH_HARPY) ?? putSpirit(s, "p1", DEATH_HARPY, 1)
    const gwBeforeDestroy = gw.cores
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, harpy.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DEATH_CURSE), "024-e2: 破壊時に手札の呪鬼コスト5を1コスト召喚")
    assert(gw.cores === gwBeforeDestroy, `024-e2: この効果で《神託》は発揮されない（before=${gwBeforeDestroy}, after=${gw.cores}）`)
}

// =========================================================================
// 7. BS46-025 デスカースメーカー（e1a/e1b 召喚・アタック時コア除去or手元破棄 / e2 G46-4 破壊時呪鬼コスト6召喚＋《神託》不発）
// =========================================================================
console.log("=== 7. BS46-025 デスカースメーカー（e1a・e1b・e2 G46-4） ===")
{
    const s = game("u09-025", "main")
    s.interactiveTargets = true
    const gw = putGw(s, "p1", RORO, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    s.players.p2.tegamoto = [VANILLA]
    s.players.p1.hand = [DEATH_CURSE]
    s.players.p1.trashCards = [JUKI_C6]
    // 召喚時（e1a）：モード0（コア1個リザーブ）
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "025-e1a: デスカースメーカー召喚")
    for (let i = 0; i < 15 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "option" && c.options) {
            const isOracle = c.prompt.includes("神託")
            const opt = isOracle ? c.options[c.options.length - 1]! : c.options[0]!
            assert(handleAction(s, c.pid, { type: "resolveChoice", option: opt }) === null, "025-e1a: option 処理")
        } else if (c.candidates && c.candidates.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", instanceId: oppSp.instanceId }) === null, "025-e1a: コア除去対象選択")
        } else {
            break
        }
    }
    assert(oppSp.cores === 1, "025-e1a: 召喚時モード0で相手スピリットのコア1個をリザーブへ")

    // アタック時（e1b）：モード1（相手手元1枚破棄）
    s.phase = "attack"
    const curse = s.players.p1.field.spirits.find((sp) => sp.cardId === DEATH_CURSE)!
    assert(handleAction(s, "p1", { type: "attack", instanceId: curse.instanceId }) === null, "025-e1b: アタック宣言")
    for (let i = 0; i < 15 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "option" && c.options) {
            const opt = c.options.find((o) => o.includes("手元")) ?? c.options[0]!
            assert(handleAction(s, c.pid, { type: "resolveChoice", option: opt }) === null, "025-e1b: option 処理")
        } else {
            break
        }
    }
    assert(s.players.p2.tegamoto.length === 0, "025-e1b: アタック時モード1で相手手元1枚を破棄")

    // 破壊時（e2）：トラッシュから呪鬼コスト6召喚＆《神託》不発
    s.interactiveTargets = false
    const gwBefore = gw.cores
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, curse.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === JUKI_C6), "025-e2: 破壊時にトラッシュの呪鬼コスト6を1コスト召喚")
    assert(gw.cores === gwBefore, "025-e2: この効果で《神託》は発揮されない")
}

// =========================================================================
// 8. BS46-041 セブンシスターズ メロペー（e1 G46-8 自分の《神託》か効果でコア増→1コスト召喚 / e2 Lv2ブロック時コア増＋セブンシスターズ召喚）
// =========================================================================
console.log("=== 8. BS46-041 セブンシスターズ メロペー（e1 G46-8・e2） ===")
{
    // e1 (a): 自分の《神託》でボイドからコアが増えたとき、手札のメロペーを1コスト召喚
    const s = game("u09-041-oracle", "main")
    putGw(s, "p1", RORO, 0)
    s.players.p1.hand = [GORILLA, MEROPE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "041-e1(oracle): ゴリラ召喚→《神託》")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MEROPE), "041-e1(oracle): 自分の《神託》でボイドからコアが増え、手札のメロペーが1コスト召喚された")
}
{
    // e1 (b): 自分の効果でボイドからコアが増えたときも誘発、相手の効果では誘発しない
    const s = game("u09-041-effect", "main")
    s.players.p1.hand = [MEROPE]
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSp, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p1.hand.includes(MEROPE), "041-e1(opp): 相手の効果でコアが増えてもメロペーは誘発しない")

    const ownSp = putSpirit(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", ownSp, { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MEROPE), "041-e1(own): 自分の効果でボイドからコアが増え、手札のメロペーが召喚された")
}
{
    // e2: Lv2 ブロック時、ボイドから自身に1コア＋手札の「セブンシスターズ」1枚を1コスト召喚
    const s = game("u09-041-e2", "attack")
    s.turnPlayer = "p2"
    const atk = putSpirit(s, "p2", VANILLA, 1)
    const merope = putSpirit(s, "p1", MEROPE, 2) // Lv2
    s.players.p1.hand = [ELECTRA]
    assert(handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId }) === null, "041-e2: 相手アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "041-e2: p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "041-e2: p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "block", instanceId: merope.instanceId }) === null, "041-e2: メロペーでブロック")
    assert(merope.cores >= 3, `041-e2: ブロック時ボイドから自身に1コア置いた（cores=${merope.cores}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ELECTRA), "041-e2: 手札のセブンシスターズを1コスト召喚した")
}

// =========================================================================
// 9. BS46-044 鋼鉄機士クセノフォン（e1 機人【重装甲：赤/白】 / e2 G46-9 アタックステップ中スピリットカード召喚制限）
// =========================================================================
console.log("=== 9. BS46-044 鋼鉄機士クセノフォン（e1・e2 G46-9） ===")
{
    // e1: 自分の機人スピリットすべてに【重装甲：赤/白】
    const s = game("u09-044-e1", "main")
    const xeno = putSpirit(s, "p1", XENOPHON, 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, xeno.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === xeno.instanceId), "044-e1: 赤の効果を受けない")
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, xeno.instanceId, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === xeno.instanceId), "044-e1: 白の効果を受けない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, xeno.instanceId, ["purple"], "magic")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === xeno.instanceId), "044-e1: 紫の効果は受ける")
}
{
    // e2 (G46-9): Lv2 お互いのアタックステップ中、バースト/【アクセル】/創界神ネクサス以外でのスピリットカード召喚を禁止
    const s = game("u09-044-e2", "attack")
    const xeno = putSpirit(s, "p1", XENOPHON, 2) // Lv2
    assert(summonDenial(s, { pid: "p2", cardId: SOKU_SP, from: "hand", cause: "normal" }) !== null, "044-e2: 共有判定 summonDenial が通常/フラッシュスピリット召喚を止める（ボタン非表示）")
    assert(summonDenial(s, { pid: "p2", cardId: VANILLA, from: "hand", cause: "effect" }) !== null, "044-e2: 共有判定がスピリット/マジック効果によるスピリット召喚を止める")
    assert(summonDenial(s, { pid: "p2", cardId: SHINJU_BRAVE, from: "hand", cause: "effect" }) === null, "044-e2: ブレイヴカード召喚は止めない")
    // アルティメットの召喚条件（爪鳥スピリット1体以上）を満たしたうえで、アルティメット召喚を止めないことを確認
    const tsumeCond = putSpirit(s, "p2", TSUME_SP, 1)
    assert(summonDenial(s, { pid: "p2", cardId: GRYPH, from: "hand", cause: "effect" }) === null, "044-e2: アルティメットカード召喚は止めない")

    // スピリット効果・マジック効果によるスピリット召喚が実際に止まる
    s.players.p2.hand = [VANILLA]
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["red"], "spirit")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "044-e2: スピリット効果でのスピリット召喚は止まる")
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["red"], "magic")
    assert(!s.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "044-e2: マジック効果でのスピリット召喚は止まる")

    // ブレイヴ召喚は通る
    s.players.p2.hand = [SHINJU_BRAVE]
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["blue"], "magic")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === SHINJU_BRAVE), "044-e2: ブレイヴの召喚は通る")

    // アルティメット召喚は通る（上の爪鳥スピリットで召喚条件を満たしている）
    assert(tsumeCond.cardId === TSUME_SP, "044-e2: 召喚条件用爪鳥あり")
    s.players.p2.hand = [GRYPH]
    resolveAction(s, "p2", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["green"], "spirit")
    assert(s.players.p2.field.ultimates.some((u) => u.cardId === GRYPH), "044-e2: アルティメットの召喚は通る")

    // 《煌臨》は止めない
    const sKourin = game("u09-044-kourin", "attack")
    enableSoulCore(sKourin)
    putSpirit(sKourin, "p1", XENOPHON, 2)
    const host = putSpirit(sKourin, "p1", LOXIAS, 1) // 赤・コスト5
    sKourin.players.p1.hand = [KOURIN_RED]
    assert(handleAction(sKourin, "p1", { type: "attack", instanceId: host.instanceId }) === null, "044-e2(kourin): アタック宣言")
    assert(handleAction(sKourin, "p2", { type: "pass" }) === null, "044-e2(kourin): p2パス")
    assert(handleAction(sKourin, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "044-e2(kourin): 《煌臨》は止めない")
    assert(sKourin.players.p1.field.spirits.some((sp) => sp.cardId === KOURIN_RED), "044-e2(kourin): 《煌臨》成功")

    // バースト・【アクセル】・創界神ネクサス【神技】のスピリット召喚は通る
    const sBurst = game("u09-044-burst", "attack")
    putSpirit(sBurst, "p1", XENOPHON, 2)
    const a1 = putSpirit(sBurst, "p1", VANILLA, 1)
    sBurst.players.p2.burst = BURST_GREEN
    assert(handleAction(sBurst, "p1", { type: "attack", instanceId: a1.instanceId }) === null, "044-e2(burst): アタック")
    assert(sBurst.players.p2.field.spirits.some((sp) => sp.cardId === BURST_GREEN), "044-e2(burst): バーストによるスピリット召喚は通る")

    const sAccel = game("u09-044-accel", "attack")
    putSpirit(sAccel, "p1", XENOPHON, 2)
    const a2 = putSpirit(sAccel, "p1", VANILLA, 1)
    sAccel.players.p2.hand = [ACCEL_WHITE]
    sAccel.players.p2.deck.unshift(KOUTETSU, VANILLA)
    assert(handleAction(sAccel, "p1", { type: "attack", instanceId: a2.instanceId }) === null, "044-e2(accel): アタック")
    assert(handleAction(sAccel, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS46-049-e1" }) === null, "044-e2(accel): アクセル使用")
    assert(sAccel.players.p2.field.spirits.some((sp) => sp.cardId === KOUTETSU), "044-e2(accel): 【アクセル】によるスピリット召喚は通る")

    const sGw = game("u09-044-gw", "attack")
    putSpirit(sGw, "p1", XENOPHON, 2)
    const gw = putGw(sGw, "p2", APOLLON, 4)
    sGw.players.p2.hand = [VANILLA]
    resolveAction(sGw, "p2", gw, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "free" }, undefined, ["red"], "nexus")
    assert(sGw.players.p2.field.spirits.some((sp) => sp.cardId === VANILLA), "044-e2(gw): 創界神ネクサス【神技】によるスピリット召喚は通る")

    // Lv1 やメインステップでは止めない
    xeno.cores = 1
    assert(summonDenial(s, { pid: "p2", cardId: SOKU_SP, from: "hand", cause: "normal" }) === null, "044-e2: Lv1では止めない")
    xeno.cores = 2
    s.phase = "main"
    assert(summonDenial(s, { pid: "p2", cardId: SOKU_SP, from: "hand", cause: "normal" }) === null, "044-e2: メインステップでは止めない")
}

// =========================================================================
// 10. BS46-056 太陽の守護蟲ケプリ（e1 想獣コスト2/8ライフ残存 / e2 G46-1 相手メイン時相手ネクサス/創界神シンボル0）
// =========================================================================
console.log("=== 10. BS46-056 太陽の守護蟲ケプリ（e1・e2 G46-1） ===")
{
    const s = game("u09-056-e1", "main")
    const khepri = putSpirit(s, "p1", KHEPRI, 1) // 想獣・コスト2
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, khepri.instanceId, ["red"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === khepri.instanceId), "056-e1: ライフから1コア置いて破壊を免れ残った")
    assert(s.players.p1.life === lifeBefore - 1, "056-e1: ライフが1減った")
    assert(khepri.cores === 2, "056-e1: ライフのコア1個がケプリに置かれた")

    const lifeBefore2 = s.players.p1.life
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 }, khepri.instanceId, ["white"], "magic")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === khepri.instanceId), "056-e1: 相手バウンスからも残る")
    assert(s.players.p1.life === lifeBefore2 - 1, "056-e1: バウンス残存でもライフ1消費")
}
{
    // e2 (G46-1): Lv2-3『相手のメインステップ』相手の通常ネクサス＋創界神ネクサスすべてのシンボルを0にする
    const s = game("u09-056-e2", "main")
    s.turnPlayer = "p2"
    putSpirit(s, "p1", KHEPRI, 2) // Lv2
    const oppNex = putNexus(s, "p2", BLUE_NEXUS, 1)
    const oppGw = putGw(s, "p2", APOLLON, 2)
    assert(instanceSymbolCount(oppNex) === 0, "056-e2: 相手メインステップで相手通常ネクサスのシンボルが0")
    assert(instanceSymbolCount(oppGw) === 0, "056-e2: 相手メインステップで相手創界神ネクサスのシンボルが0")
    assert(countSymbols(s.players.p2, ["blue"]) === 0 && countSymbols(s.players.p2, ["god"]) === 0, "056-e2: シンボル数えも両方0")
    assert(costOf(s, "p2", LOXIAS) === 5, "056-e2: 神軽減も0として扱われる")

    // 相手アタックステップでは戻る
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppNex) === 1 && instanceSymbolCount(oppGw) === 1, "056-e2: 相手アタックステップではシンボルが1に戻る")

    // 相手メインステップに戻し、ケプリが場を離れたら即座に戻る
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppNex) === 0, "056-e2: 再び相手メインで0")
    s.players.p1.field.spirits = []
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(oppNex) === 1 && instanceSymbolCount(oppGw) === 1, "056-e2: 場離れ直後に通常ネクサス・創界神ともシンボル1に戻る")
}

// =========================================================================
// 11. BS46-073 ダマスカス・ゴレム（e1 ネクサス有りコスト4 / e2 トラッシュ青1色ネクサス回収 / e3 Lv2青1色ネクサスコア増 / e4 Lv3ネクサス/創界神疲労回復）
// =========================================================================
console.log("=== 11. BS46-073 ダマスカス・ゴレム（e1・e2・e3・e4） ===")
{
    const s = game("u09-073", "main")
    s.players.p1.hand = [DAMASCUS]
    assert(costOf(s, "p1", DAMASCUS) === 7, "073-e1: ネクサス無しはコスト7")
    const redNex = putNexus(s, "p1", RED_NEXUS, 1)
    assert(costOf(s, "p1", DAMASCUS) === 4, "073-e1: 自分のネクサスがあると手札コスト4（赤ネクサスで軽減0→4）")
    const blueNex = putNexus(s, "p1", BLUE_NEXUS, 1)
    assert(costOf(s, "p1", DAMASCUS) === 3, "073-e1: 青ネクサス追加で軽減1が効き3")

    s.phase = "attack"
    const dam = putSpirit(s, "p1", DAMASCUS, 4) // Lv3
    const gw = putGw(s, "p1", SET, 1)
    s.players.p1.trashCards = [RED_NEXUS, BLUE_NEXUS]
    redNex.isRested = true
    blueNex.isRested = true
    const nexCoresBefore = blueNex.cores
    assert(handleAction(s, "p1", { type: "attack", instanceId: dam.instanceId }) === null, "073-e234: Lv3アタック")
    assert(s.players.p1.hand.includes(BLUE_NEXUS), "073-e2: トラッシュの青1色ネクサスを回収")
    assert(!s.players.p1.hand.includes(RED_NEXUS), "073-e2: 赤ネクサスは回収しない")
    assert(blueNex.cores === nexCoresBefore + 1, "073-e3: 青1色ネクサスにボイドから1コア置いた")
    assert(gw.isRested === true, "073-e4: 自分の創界神ネクサスを疲労させた")
    assert(dam.isRested === false, "073-e4: ダマスカス・ゴレムが回復した")
}

// =========================================================================
// 12. BS46-076 天空の双璧グリフ・ヴァルチャー（e1 オープン時召喚条件無視 / e2 G46-4 召喚時3枚オープン爪鳥1コスト召喚＋《神託》不発 / e3 Lv4 爪鳥BP比べ破壊されない）
// =========================================================================
console.log("=== 12. BS46-076 天空の双璧グリフ・ヴァルチャー（e1・e2 G46-4・e3） ===")
{
    // e1: 爪鳥スピリット無しだと手札からの通常召喚は不可、オープンからの召喚は条件無視で可能
    const s = game("u09-076-e1", "main")
    assert(summonDenial(s, { pid: "p1", cardId: GRYPH, from: "hand", cause: "normal" }) !== null, "076-e1: 爪鳥スピリット無しでは通常召喚不可")
    s.revealedCards = { pid: "p1", cardIds: [GRYPH] }
    resolveAction(s, "p1", null, { type: "moveCards", from: "revealed", dest: "summon", count: 1, pay: "free" })
    assert(s.players.p1.field.ultimates.some((u) => u.cardId === GRYPH), "076-e1: オープンからの召喚では召喚条件を無視して召喚できる")
}
{
    // e2 (G46-4): 召喚時3枚オープン→爪鳥を1コストずつ好きなだけ召喚→残り破棄＆《神託》不発
    const s = game("u09-076-e2", "main")
    const gw = putGw(s, "p1", RORO, 1)
    putSpirit(s, "p1", TSUME_SP, 1) // 召喚条件用
    s.players.p1.hand = [GRYPH]
    s.players.p1.deck.unshift(TSUME_SP, VANILLA, VANILLA)
    s.interactiveTargets = true
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "076-e2: グリフ召喚")
    let oracleCountAfterE2 = 0
    let e2Started = false
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        if (c.kind === "option" && c.options) {
            const isOracle = c.prompt.includes("神託")
            if (isOracle && e2Started) oracleCountAfterE2++
            if (!isOracle) e2Started = true
            const opt = isOracle ? c.options[c.options.length - 1]! : c.options[0]!
            assert(handleAction(s, c.pid, { type: "resolveChoice", option: opt }) === null, "076-e2: option 処理")
        } else if (c.kind === "card" && c.cardIndices && c.cardIndices.length > 0) {
            assert(handleAction(s, c.pid, { type: "resolveChoice", cardIndex: c.cardIndices[0]! }) === null, "076-e2: 爪鳥カード選択")
        } else {
            break
        }
    }
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === TSUME_SP).length === 2, "076-e2: オープンから爪鳥を1コスト召喚した")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 2, "076-e2: 残った2枚を破棄した")
    assert(oracleCountAfterE2 === 0 && gw.cores === 1, `076-e2: この効果で召喚した爪鳥では《神託》が発揮されない（cores=${gw.cores}）`)
}
{
    // e3: Lv4 アタック時、このターンの間、自分の爪鳥スピリット/アルティメットはBP比べで破壊されない
    const s = game("u09-076-e3", "attack")
    const gryph = putUlt(s, "p1", GRYPH, 3) // Lv4: BP18000
    const tsume = putSpirit(s, "p1", TSUME_SP, 1) // BP1000
    const oppBig = putSpirit(s, "p2", HIGH_BP, 5)
    resolveAction(s, "p2", oppBig, { type: "timedEffect", duration: "turn", side: "own", target: "self", content: [{ type: "bp", amount: 20000 }] })
    assert(handleAction(s, "p1", { type: "attack", instanceId: gryph.instanceId }) === null, "076-e3: グリフLv4アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "076-e3: p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "076-e3: p1パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppBig.instanceId }) === null, "076-e3: 高BPでブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "076-e3: flash2 p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "076-e3: flash2 p1パス")
    assert(s.players.p1.field.ultimates.some((u) => u.instanceId === gryph.instanceId), "076-e3: グリフはBP比べで破壊されない")

    oppBig.isRested = false
    assert(handleAction(s, "p1", { type: "attack", instanceId: tsume.instanceId }) === null, "076-e3: 味方爪鳥スピリットでアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "076-e3: p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "076-e3: p1パス")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppBig.instanceId }) === null, "076-e3: 高BPでブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "076-e3: flash2 p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "076-e3: flash2 p1パス")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === tsume.instanceId), "076-e3: 味方爪鳥スピリットもこのターンBP比べで破壊されない")
}

console.log("✅ part2060 全検証通過")
