// smoke パート2048（BS47-002 removeOneOfAnyType pay 対応 ＋ BS47-u08 全10枚の全効果検証）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import { instBaseCost } from "../../shared/rules"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const COST4_SPIRIT = "BS01-014" // ドラグノ祈祷師（赤・コスト4）
const ON_DESTROY_SPIRIT = "BS01-032" // Lv2破壊時に手札へ戻る紫スピリット
const ON_SUMMON_DISCARD = "BS01-056" // 召喚時に相手手札1枚破棄する緑スピリット
const SILENT_WALL = "BS01-144" // サイレントウォール（バトル終了時にアタックステップ終了）
const ARMOR_BRAVE = "BS10-071" // フェンリルキャノンType-B（白・コスト4・合体時【装甲：赤/紫】）
const APOLLO = "BS44-X07" // 創界神アポローン（赤・創界神）
const KODO_SPIRIT = "BS47-008" // 天星12宮 炎星竜サジタリアス・ドラゴン（光導・コスト3以上スピリット）
const IGOU_SPIRIT = "BS03-081" // 人馬巨兵ダンストン（異合スピリット・バニラ）

const WOLVERINE = "BS47-002" // サンダー・Z・ウルヴァリン
const IBIS = "BS47-091" // 聖刻鳥鎧イビスバード
const POSEID = "BS47-093" // 神海鎧ガン・ポセイド
const SAGITTARIUS_DRAW = "BS47-097" // サジタリアスドロー
const CAPRICORN_HOLE = "BS47-098" // カプリコンホール
const CLOSED_GEMINI = "BS47-101" // クローズドジェミニ
const DAN = "BS47-10thX02" // 創界神ダン
const YAMATO = "BS47-CP01" // 龍の覇王ジーク・ヤマト・フリード
const ARTHUR = "BS47-CP02" // 騎士の覇王ソーディアス・アーサー
const MIBLOCK = "BS47-CP04" // 魁の覇王ミブロック・ブレイヴァー
const SAIGORD = "BS47-CP06" // 鉄の覇王サイゴード・ゴレム

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WOLVERINE).name === "サンダー・Z・ウルヴァリン", "BS47-002確認")
    assert(getCard(IBIS).name === "聖刻鳥鎧イビスバード", "BS47-091確認")
    assert(getCard(POSEID).name === "神海鎧ガン・ポセイド", "BS47-093確認")
    assert(getCard(SAGITTARIUS_DRAW).name === "サジタリアスドロー", "BS47-097確認")
    assert(getCard(CAPRICORN_HOLE).name === "カプリコンホール", "BS47-098確認")
    assert(getCard(CLOSED_GEMINI).name === "クローズドジェミニ", "BS47-101確認")
    assert(getCard(DAN).name === "創界神ダン", "BS47-10thX02確認")
    assert(getCard(YAMATO).name === "龍の覇王ジーク・ヤマト・フリード", "BS47-CP01確認")
    assert(getCard(ARTHUR).name === "騎士の覇王ソーディアス・アーサー", "BS47-CP02確認")
    assert(getCard(MIBLOCK).name === "魁の覇王ミブロック・ブレイヴァー", "BS47-CP04確認")
    assert(getCard(SAIGORD).name === "鉄の覇王サイゴード・ゴレム", "BS47-CP06確認")
    assert(getCard(APOLLO).name === "創界神アポローン", "BS44-X07確認")
    assert(getCard(SILENT_WALL).name === "サイレントウォール", "BS01-144確認")
    assert(getCard(ARMOR_BRAVE).type === "brave", "BS10-071確認")
    assert(getCard(IGOU_SPIRIT).family.includes("異合"), "BS03-081は異合")
    assert(getCard(KODO_SPIRIT).family.includes("光導") && getCard(KODO_SPIRIT).cost >= 3, "BS47-008はコスト3以上の光導")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGW(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

console.log("=== 1. BS47-002 サンダー・Z・ウルヴァリン（removeOneOfAnyType pay） ===")
{
    // 1a: 相手のスピリット状態のブレイヴを破壊して赤の創界神にコア+1（召喚時）
    const s = game("bs47-002-1a")
    const gw = putGW(s, "p1", APOLLO, 0)
    putSpirit(s, "p2", ARMOR_BRAVE, 1) // スピリット状態なので【合体時】装甲なし
    s.players.p1.hand = [WOLVERINE]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p2.field.spirits.length === 0, "1a: 相手のスピリット状態ブレイヴが破壊された")
    assert(gw.cores === 1, "1a: 赤の創界神にコア+1")

    // 1b: 相手の合体中ブレイヴを破壊して赤の創界神にコア+1（ホストは残る）
    const s2 = game("bs47-002-1b")
    const gw2 = putGW(s2, "p1", APOLLO, 0)
    const host = putSpirit(s2, "p2", COST4_SPIRIT, 1)
    combineBrave(s2, "p2", host, IBIS)
    s2.players.p1.hand = [WOLVERINE]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p2.field.combinedBraves.length === 0, "1b: 合体中ブレイヴが破壊された")
    assert(s2.players.p2.field.spirits.length === 1, "1b: 合体ホストは残る")
    assert(gw2.cores === 1, "1b: 赤の創界神にコア+1")

    // 1c: 相手の合体中ブレイヴが赤装甲で破壊できない→払えずコアは増えない
    const s3 = game("bs47-002-1c")
    const gw3 = putGW(s3, "p1", APOLLO, 0)
    const host3 = putSpirit(s3, "p2", COST4_SPIRIT, 1)
    combineBrave(s3, "p2", host3, ARMOR_BRAVE) // 合体時【装甲：赤/紫】
    s3.players.p1.hand = [WOLVERINE]
    handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3.players.p2.field.combinedBraves.length === 1, "1c: 赤装甲のブレイヴは破壊されない")
    assert(gw3.cores === 0, "1c: 破壊できなかったためコアは増えない")

    // 1d: 相手にブレイヴがいない→払えずコアは増えない
    const s4 = game("bs47-002-1d")
    const gw4 = putGW(s4, "p1", APOLLO, 0)
    putSpirit(s4, "p2", VANILLA, 1)
    s4.players.p1.hand = [WOLVERINE]
    handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(gw4.cores === 0, "1d: ブレイヴ不在のためコアは増えない")

    // 1e: 破壊時（BS47-002-e2）も相手ブレイヴを破壊して赤の創界神にコア+1（相手フラッシュマジックで破壊）
    const s5 = game("bs47-002-1e")
    const gw5 = putGW(s5, "p1", APOLLO, 0)
    const wolv = putSpirit(s5, "p1", WOLVERINE, 1)
    putSpirit(s5, "p2", ARMOR_BRAVE, 1)
    s5.players.p2.hand = [SAGITTARIUS_DRAW]
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: wolv.instanceId })
    handleAction(s5, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s5.players.p2.field.spirits.length === 0, "1e: 破壊時効果で相手ブレイヴを破壊")
    assert(gw5.cores === 1, "1e: 破壊時効果で赤の創界神にコア+1")
}

console.log("=== 2. BS47-091 聖刻鳥鎧イビスバード ===")
{
    // 2a: バースト（相手スピリット召喚時発揮後）→デッキ下バウンス＋自身召喚
    const s = game("bs47-091-2a")
    placeBurst(s, "p2", IBIS)
    s.players.p1.hand = [ON_SUMMON_DISCARD]
    s.players.p2.hand = [VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.field.spirits.length === 0, "2a: 相手スピリットをデッキ下へ戻した")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === ON_SUMMON_DISCARD, "2a: デッキの一番下にある")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === IBIS), "2a: 自身を無償召喚した")

    // 2b: 合体中このブレイヴをコスト0として扱う
    const s2 = game("bs47-091-2b")
    const host = putSpirit(s2, "p1", COST4_SPIRIT, 1)
    combineBrave(s2, "p1", host, IBIS)
    assert(instBaseCost(host) === 4, `2b: 合体スピリットのコストが4のまま（実値:${instBaseCost(host)}）`)
}

console.log("=== 3. BS47-093 神海鎧ガン・ポセイド ===")
{
    // 3a: 召喚時（e1）＋ 合体中アタック時（e2）コスト4以下破壊→2枚破棄
    const s = game("bs47-093-3a")
    const host = putSpirit(s, "p1", IGOU_SPIRIT, 2)
    s.players.p1.hand = [POSEID]
    handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert((host.braveRefs?.length ?? 0) === 1, "3a: 異合スピリットに合体して召喚")
    putSpirit(s, "p2", VANILLA, 1)
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(s.players.p2.field.spirits.length === 0, "3a: コスト4以下の相手スピリットを破壊")
    assert(s.players.p2.deck.length === deckBefore - 2, "3a: 破壊したので相手デッキを2枚破棄")

    // 3b: コスト5以上の相手しかいない→破壊できずデッキ破棄なし
    const s2 = game("bs47-093-3b")
    const host2 = putSpirit(s2, "p1", IGOU_SPIRIT, 2)
    combineBrave(s2, "p1", host2, POSEID)
    putSpirit(s2, "p2", YAMATO, 1) // コスト8
    const deckBefore2 = s2.players.p2.deck.length
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: host2.instanceId })
    assert(s2.players.p2.field.spirits.length === 1, "3b: コスト8は破壊されない")
    assert(s2.players.p2.deck.length === deckBefore2, "3b: 破壊していないのでデッキ破棄なし")
}

console.log("=== 4. BS47-097 サジタリアスドロー ===")
{
    // 4a: メイン：2ドロー→4枚オープン→創界神ダン1枚手札・残りデッキ下
    const s = game("bs47-097-4a")
    s.players.p1.deck = [VANILLA, VANILLA, COST4_SPIRIT, DAN, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    s.players.p1.hand = [SAGITTARIUS_DRAW]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.hand.includes(DAN), "4a: オープンした中から創界神ダンを手札に加えた")
    assert(s.players.p1.hand.length === 3, `4a: 2ドロー＋ダン1枚＝3枚（実値:${s.players.p1.hand.length}）`)

    // 4b: フラッシュ：ダンなしではBP13000は破壊不可・ダンありでBP13000を破壊可
    const s2 = game("bs47-097-4b-no-dan")
    putSpirit(s2, "p2", YAMATO, 3) // Lv2 BP13000
    s2.players.p1.hand = [SAGITTARIUS_DRAW]
    handleAction(s2, "p1", { type: "nextPhase" })
    const atk = putSpirit(s2, "p1", VANILLA, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p2.field.spirits.length === 1, "4b: ダンなしではBP13000は破壊されない")

    const s3 = game("bs47-097-4b-with-dan")
    putGW(s3, "p1", DAN, 0)
    putSpirit(s3, "p2", YAMATO, 3) // Lv2 BP13000
    s3.players.p1.hand = [SAGITTARIUS_DRAW]
    handleAction(s3, "p1", { type: "nextPhase" })
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s3.players.p2.field.spirits.length === 0, "4b: ダンありならBP20000以下となりBP13000を破壊")
}

console.log("=== 5. BS47-098 カプリコンホール ===")
{
    // 5a: ダンなし＝2コア除去
    const s = game("bs47-098-5a")
    const target = putSpirit(s, "p2", VANILLA, 5)
    s.players.p1.hand = [CAPRICORN_HOLE]
    handleAction(s, "p1", { type: "nextPhase" })
    const atk = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(target.cores === 3, `5a: ダンなしは2コア除去（残:${target.cores}）`)

    // 5b: ダンあり＝合計4コア除去
    const s2 = game("bs47-098-5b")
    putGW(s2, "p1", DAN, 0)
    const target2 = putSpirit(s2, "p2", VANILLA, 5)
    s2.players.p1.hand = [CAPRICORN_HOLE]
    handleAction(s2, "p1", { type: "nextPhase" })
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(target2.cores === 1, `5b: ダンありは追加2コアで計4コア除去（残:${target2.cores}）`)
}

console.log("=== 6. BS47-101 クローズドジェミニ ===")
{
    // 6a: フラッシュでただちにバトル終了＋ダンありでターン中ライフは合計1しか減らない
    const s = game("bs47-101-6a")
    putGW(s, "p2", DAN, 0)
    const a1 = putSpirit(s, "p1", VANILLA, 1)
    const a2 = putSpirit(s, "p1", VANILLA, 1)
    const a3 = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.hand = [CLOSED_GEMINI]
    handleAction(s, "p1", { type: "nextPhase" })
    // 1回目アタック：クローズドジェミニで即バトル終了（ライフ減らず）
    handleAction(s, "p1", { type: "attack", instanceId: a1.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.battle === null, "6a: ただちにバトル終了した")
    assert(s.players.p2.life === 5, "6a: バトル終了でライフは減っていない")
    // 2回目アタック：ライフ1点減る（5→4）
    handleAction(s, "p1", { type: "attack", instanceId: a2.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 4, `6a: 1点目は減る（残:${s.players.p2.life}）`)
    // 3回目アタック：既に1減ったのでもう減らない（4→4）
    handleAction(s, "p1", { type: "attack", instanceId: a3.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 4, `6a: 2点目はlifeGuardで減らない（残:${s.players.p2.life}）`)
}

console.log("=== 7. BS47-10thX02 創界神ダン（神託＋回収＋神技4＋神域＋光導マジック耐性） ===")
{
    // 7a: 配置時神託：光導スピリットのみでコア+1（マジックでは増えない）、光導カード回収（クローズドジェミニはトラッシュ耐性で回収されない）
    const s = game("bs47-10thX02-7a")
    s.players.p1.deck = [KODO_SPIRIT, SAGITTARIUS_DRAW, CLOSED_GEMINI, ...Array.from({ length: 20 }, () => VANILLA)]
    s.players.p1.hand = [DAN]
    handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    const dan = s.players.p1.field.grandwalkers.find((g) => g.cardId === DAN)!
    assert(dan !== undefined, "7a: 創界神ダンを配置")
    assert(dan.cores === 1, `7a: 神託コアはスピリット1枚分のみ+1（実値:${dan.cores}）`)
    assert(s.players.p1.hand.includes(KODO_SPIRIT), "7a: 光導スピリットを手札に回収")
    assert(s.players.p1.hand.includes(SAGITTARIUS_DRAW), "7a: 光導マジック(BS47-097)を手札に回収")
    assert(!s.players.p1.hand.includes(CLOSED_GEMINI) && s.players.p1.trashCards.includes(CLOSED_GEMINI), "7a: トラッシュ耐性のクローズドジェミニは回収されない")

    // 7b: カプリコンホール(BS47-098)も光導として回収される
    const s2 = game("bs47-10thX02-7b")
    s2.players.p1.deck = [CAPRICORN_HOLE, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    s2.players.p1.hand = [DAN]
    handleAction(s2, "p1", { type: "setNexus", handIndex: 0 })
    assert(s2.players.p1.hand.includes(CAPRICORN_HOLE), "7b: カプリコンホールも光導として回収")

    // 7c: 【神技：4】BP10000以下破壊＋相手のアタックステップ終了効果を無効化（ターン1回）
    const s3 = game("bs47-10thX02-7c")
    const dan3 = putGW(s3, "p1", DAN, 8)
    const atk = putSpirit(s3, "p1", VANILLA, 1)
    putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p2.hand = [SILENT_WALL]
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId })
    // 相手がサイレントウォール使用→その後こちらが創界神ダンの神技4を使用
    handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    handleAction(s3, "p1", { type: "activateAbility", instanceId: dan3.instanceId, effectId: "BS47-10thX02-e2" })
    assert(dan3.cores === 4, "7c: コア4個をボイドへ")
    assert(s3.players.p2.field.spirits.length === 0, "7c: 相手BP10000以下を破壊")
    // ターン1回なので2回目は使えない
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "activateAbility", instanceId: dan3.instanceId, effectId: "BS47-10thX02-e2" })
    assert(dan3.cores === 4, "7c: ターンに1回なので2回目は発動できない")
    closeFlash(s3)
    handleAction(s3, "p2", { type: "takeLife" })
    assert(s3.phase === "attack", `7c: サイレントウォールでもアタックステップが終了しない（phase:${s3.phase}）`)

    // 7d: 【神域】Lv2かつ手札6枚以下で相手の手札破棄を受けない／7枚なら受ける
    const s4 = game("bs47-10thX02-7d")
    putGW(s4, "p2", DAN, 1) // Lv2
    s4.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA] // 6枚
    s4.players.p1.hand = [ON_SUMMON_DISCARD]
    handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s4.players.p2.hand.length === 6, "7d: 手札6枚以下なら相手の手札破棄を受けない")

    const s5 = game("bs47-10thX02-7e")
    putGW(s5, "p2", DAN, 1) // Lv2
    s5.players.p2.hand = Array.from({ length: 7 }, () => VANILLA) // 7枚
    s5.players.p1.hand = [ON_SUMMON_DISCARD]
    handleAction(s5, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s5.players.p2.hand.length === 6, "7e: 手札7枚なら相手の手札破棄を受ける")
}

console.log("=== 8. BS47-CP01 龍の覇王ジーク・ヤマト・フリード ===")
{
    // 8a: ライフ減少後バースト（e1）→BP30000以下を破壊時効果封じで破壊＋召喚
    const s = game("bs47-cp01-8a")
    placeBurst(s, "p2", YAMATO)
    const atk = putSpirit(s, "p1", ON_DESTROY_SPIRIT, 3) // Lv2破壊時手札戻し
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p1.field.spirits.length === 0, "8a: 相手スピリットを破壊")
    assert(s.players.p1.trashCards.includes(ON_DESTROY_SPIRIT) && !s.players.p1.hand.includes(ON_DESTROY_SPIRIT), "8a: 破壊時効果を発揮させずトラッシュへ")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === YAMATO), "8a: 自身を無償召喚")

    // 8b: 相手【神技】発揮後バースト（e2）
    const s2 = game("bs47-cp01-8b")
    placeBurst(s2, "p2", YAMATO)
    putSpirit(s2, "p2", VANILLA, 1)
    const dan = putGW(s2, "p1", DAN, 4)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "activateAbility", instanceId: dan.instanceId, effectId: "BS47-10thX02-e2" })
    assert(s2.players.p2.field.spirits.some((x) => x.cardId === YAMATO), "8b: 相手神技発揮後バーストで召喚")

    // 8c: Lv2アタック時（e3）：自BP(13000)以下破壊＋バーストセット中なら指定アタック可
    const s3 = game("bs47-cp01-8c", true)
    const y = putSpirit(s3, "p1", YAMATO, 3) // Lv2 BP13000
    placeBurst(s3, "p1", VANILLA)
    const e1 = putSpirit(s3, "p2", VANILLA, 1) // BP1000（破壊対象）
    const e2 = putSpirit(s3, "p2", ARTHUR, 3) // Lv2 BP16000（破壊不可→指定アタック対象）
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: y.instanceId })
    if (s3.pendingChoice && s3.pendingChoice.candidates.includes(e1.instanceId) && !s3.pendingChoice.candidates.includes(e2.instanceId)) {
        handleAction(s3, "p1", { type: "resolveChoice", instanceId: e1.instanceId })
    }
    assert(s3.pendingChoice !== null && s3.pendingChoice.candidates.includes(e2.instanceId), "8c: バーストセット中なので指定アタック選択が出る")
    handleAction(s3, "p1", { type: "resolveChoice", instanceId: e2.instanceId })
    if (s3.pendingChoice?.options && s3.pendingChoice.options.length > 0) {
        handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice.options[0]! })
    }
    assert(s3.players.p2.field.spirits.every((x) => x.instanceId !== e1.instanceId), "8c: 自BP以下のe1を破壊")
    assert(s3.battle?.directed === true && s3.battle?.blockerInstanceId === e2.instanceId, "8c: e2を指定アタックしてブロック成立")

    // 8d: バースト未セット時は指定アタックできない
    const s4 = game("bs47-cp01-8d", true)
    const y4 = putSpirit(s4, "p1", YAMATO, 3)
    putSpirit(s4, "p2", ARTHUR, 3) // BP16000（破壊対象外）
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: y4.instanceId })
    assert(s4.pendingChoice === null && s4.battle?.directedTargetInstanceId === undefined, "8d: バースト未セット時は指定アタック選択が出ない")
}

console.log("=== 9. BS47-CP02 騎士の覇王ソーディアス・アーサー ===")
{
    // 9a: ライフ減少後バースト（e1）→相手3コアをトラッシュ＋召喚
    const s = game("bs47-cp02-9a")
    placeBurst(s, "p2", ARTHUR)
    const atk = putSpirit(s, "p1", VANILLA, 4)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "takeLife" })
    assert(atk.cores === 1, `9a: 相手スピリットから3コア除去（残:${atk.cores}）`)
    assert(s.players.p1.trashCores >= 3, "9a: 除去コアが相手トラッシュへ")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === ARTHUR), "9a: 自身を無償召喚")

    // 9b: 相手【神技】発揮後バースト（e2）
    const s2 = game("bs47-cp02-9b")
    placeBurst(s2, "p2", ARTHUR)
    putSpirit(s2, "p2", VANILLA, 1)
    const dan = putGW(s2, "p1", DAN, 4)
    const atk2 = putSpirit(s2, "p1", VANILLA, 4)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "activateAbility", instanceId: dan.instanceId, effectId: "BS47-10thX02-e2" })
    assert(s2.players.p2.field.spirits.some((x) => x.cardId === ARTHUR), "9b: 相手神技発揮後バーストで召喚")

    // 9c: Lv2アタック時（e3）：疲労相手破壊→自ライフ3以下なら相手ライフ/スピリットから1コアをボイドへ
    const s3 = game("bs47-cp02-9c")
    s3.players.p1.life = 3
    const a = putSpirit(s3, "p1", ARTHUR, 3) // Lv2
    putSpirit(s3, "p2", VANILLA, 1, true) // 疲労
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: a.instanceId })
    assert(s3.players.p2.field.spirits.length === 0, "9c: 疲労相手を破壊")
    assert(s3.players.p2.life === 4, `9c: 自ライフ3以下なので相手ライフ1コアをボイドへ（残:${s3.players.p2.life}）`)

    // 9d: 自ライフ4以上ならボイド送りなし
    const s4 = game("bs47-cp02-9d")
    s4.players.p1.life = 4
    const a4 = putSpirit(s4, "p1", ARTHUR, 3)
    putSpirit(s4, "p2", VANILLA, 1, true)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: a4.instanceId })
    assert(s4.players.p2.field.spirits.length === 0, "9d: 疲労相手を破壊")
    assert(s4.players.p2.life === 5, "9d: 自ライフ4以上なので相手ライフは減らない")
}

console.log("=== 10. BS47-CP04 魁の覇王ミブロック・ブレイヴァー ===")
{
    // 10a: 相手による自スピリット破壊後バースト（e1）→相手バースト破棄＋相手スピリットデッキ下＋召喚
    const s = game("bs47-cp04-10a")
    placeBurst(s, "p2", MIBLOCK)
    placeBurst(s, "p1", VANILLA)
    const opp = putSpirit(s, "p1", COST4_SPIRIT, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SAGITTARIUS_DRAW]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: opp.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.burst === null, "10a: 相手バーストを破棄")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === opp.instanceId), "10a: 相手スピリットをデッキ下へ")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === MIBLOCK), "10a: 自身を無償召喚")

    // 10b: 相手【神技】発揮後バースト（e2）
    const s2 = game("bs47-cp04-10b")
    placeBurst(s2, "p2", MIBLOCK)
    // 破壊される役はアルティメット（スピリットだと「自分のスピリットの破壊後」の側（e1）で発動してしまう）
    const ult = createInstance("BS24-058", s2.turn, 1) // アルティメット・ドラグサウルス
    s2.players.p2.field.ultimates.push(ult)
    const dan = putGW(s2, "p1", DAN, 4)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "activateAbility", instanceId: dan.instanceId, effectId: "BS47-10thX02-e2" })
    assert(s2.players.p2.field.spirits.some((x) => x.cardId === MIBLOCK), "10b: 相手神技発揮後バーストで召喚")
    assert(s2.players.p2.field.ultimates.length === 0, "10b: 【神技】で破壊されたのはアルティメットだけ")

    // 10c: 相手アタックステップ終了時（e3）：相手未アタックならライフ1をリザーブへ
    const s3 = game("bs47-cp04-10c")
    putSpirit(s3, "p2", MIBLOCK, 1)
    handleAction(s3, "p1", { type: "nextPhase" }) // attack
    const resBefore = s3.players.p1.reserve
    handleAction(s3, "p1", { type: "endTurn" }) // attack終了→end (未アタックで終了)
    assert(s3.players.p1.life === 4, `10c: 未アタック終了で相手ライフ-1（残:${s3.players.p1.life}）`)
    assert(s3.players.p1.reserve === resBefore + 1, "10c: リザーブへ移動")

    // 10d: 相手がアタックしていれば発火しない
    const s4 = game("bs47-cp04-10d")
    putSpirit(s4, "p2", MIBLOCK, 1)
    const atk4 = putSpirit(s4, "p1", VANILLA, 1)
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    closeFlash(s4)
    handleAction(s4, "p2", { type: "takeLife" })
    handleAction(s4, "p1", { type: "endTurn" })
    assert(s4.players.p1.life === 5, "10d: 相手がアタックしたのでライフは減らない")
}

console.log("=== 11. BS47-CP06 鉄の覇王サイゴード・ゴレム ===")
{
    // 11a: 相手召喚時発揮後バースト（e1）：コスト4が落ちた→召喚
    const s = game("bs47-cp06-11a")
    placeBurst(s, "p2", SAIGORD)
    s.players.p1.deck = [VANILLA, COST4_SPIRIT, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    s.players.p1.hand = [ON_SUMMON_DISCARD]
    s.players.p2.hand = [VANILLA]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.deck.length === 20, "11a: 相手デッキを5枚破棄")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === SAIGORD), "11a: コスト4が破棄されたので召喚")

    // 11b: コスト4/7が落ちなかった→召喚されない
    const s2 = game("bs47-cp06-11b")
    placeBurst(s2, "p2", SAIGORD)
    s2.players.p1.deck = Array.from({ length: 25 }, () => VANILLA) // コスト1のみ
    s2.players.p1.hand = [ON_SUMMON_DISCARD]
    s2.players.p2.hand = [VANILLA]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p1.deck.length === 20, "11b: 相手デッキを5枚破棄")
    assert(!s2.players.p2.field.spirits.some((x) => x.cardId === SAIGORD), "11b: コスト4/7が破棄されなかったので召喚されない")

    // 11c: 相手【神技】発揮後バースト（e2）
    const s3 = game("bs47-cp06-11c")
    placeBurst(s3, "p2", SAIGORD)
    putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.deck = [COST4_SPIRIT, ...Array.from({ length: 24 }, () => VANILLA)]
    const dan = putGW(s3, "p1", DAN, 4)
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "activateAbility", instanceId: dan.instanceId, effectId: "BS47-10thX02-e2" })
    assert(s3.players.p2.field.spirits.some((x) => x.cardId === SAIGORD), "11c: 相手神技発揮後バーストでコスト4破棄→召喚")

    // 11d: 【大粉砕】（e3・e4）：Lv2アタックで10枚破棄＋バースト持ち破棄で相手スピリット破壊
    const s4 = game("bs47-cp06-11d")
    const sg = putSpirit(s4, "p1", SAIGORD, 4) // Lv2
    assert(spiritHasKeyword(s4, "p1", sg, "daifunsai"), "11d: 【大粉砕】を持つ")
    putSpirit(s4, "p2", VANILLA, 1)
    s4.players.p2.deck = [YAMATO, ...Array.from({ length: 24 }, () => VANILLA)]
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: sg.instanceId })
    assert(s4.players.p2.deck.length === 15, `11d: Lv2なので10枚破棄（残:${s4.players.p2.deck.length}）`)
    assert(s4.players.p2.field.spirits.length === 0, "11d: バースト持ちが破棄されたので相手スピリット1体破壊")

    // 11e: バースト持ちが破棄されなければ破壊なし
    const s5 = game("bs47-cp06-11e")
    const sg5 = putSpirit(s5, "p1", SAIGORD, 1) // Lv1
    putSpirit(s5, "p2", VANILLA, 1)
    s5.players.p2.deck = Array.from({ length: 25 }, () => VANILLA)
    handleAction(s5, "p1", { type: "nextPhase" })
    handleAction(s5, "p1", { type: "attack", instanceId: sg5.instanceId })
    assert(s5.players.p2.deck.length === 20, "11e: Lv1なので5枚破棄")
    assert(s5.players.p2.field.spirits.length === 1, "11e: バースト持ちが落ちなかったので破壊なし")
}

console.log("すべてのチェックに合格しました 🎉（part2048）")
