// smoke パート2178（BS49 創界神に触れる14枚（既存部品のみ）：特に確かめる所）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { cardHasFamily } from "../../shared/rules"
import { CARD_DB } from "../../server/src/logic/GameState"

const ALLRIC = "BS49-029" // ゴッドシーカー 天騎士オールリィチ（緑・スピリット）
const CARMYLE = "BS49-066" // 波槍の神海賊カーマイル（青・スピリット）
const POSEIDER = "BS49-071" // 神海機兵ポセイダー・ゴレム（青・スピリット）
const DESHERT = "BS49-074" // 聖刻騎兵コマンダー・デシュエルト（白・アルティメット）
const SUSANOO_TEMPLE = "BS49-088" // スサノヲの轟天神殿（青赤・ネクサス）
const CP02 = "BS49-CP02" // 月緑龍ストライク・ジークヴルム（緑・化神）
const CP03 = "BS49-CP03" // 月黄龍ストライク・ジークヴルム（黄・スピリット）
const CP04 = "BS49-CP04" // 月青龍ストライク・ジークヴルム（青・スピリット）
const ENTERPRISE = "BS49-RV006" // 甲竜戦艦エンタープライズ（白・スピリット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GW_RED = "BS44-X07" // 創界神アポローン（赤・創界神）
const GW_WHITE = "BS44-X09" // 創界神アルテミス（白1色・創界神）
const GW_PURPLE = "BS44-X08" // 創界神オシリス（紫・創界神）
const NEXUS = "BS44-077" // オリンの黄金街道（通常ネクサス）
const FIELD_MAGIC = "BS48-093" // クローバーフィールド（黄・マジック・華）
const HAND_IMMUNE = "BS49-037" // 手札で相手の効果を受けないスピリット
const BURST_SPIRIT = "BS18-X04" // 爆氷の覇王ロード・ドラゴン・グレイザー（スピリット・バースト）
const MAGIC_CARD = "BS44-086" // マグネティックフレイム（マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ALLRIC).name === "ゴッドシーカー 天騎士オールリィチ", "ALLRICはBS49-029")
    assert(getCard(CARMYLE).name === "波槍の神海賊カーマイル", "CARMYLEはBS49-066")
    assert(getCard(POSEIDER).name === "神海機兵ポセイダー・ゴレム", "POSEIDERはBS49-071")
    assert(getCard(DESHERT).name === "聖刻騎兵コマンダー・デシュエルト", "DESHERTはBS49-074")
    assert(getCard(SUSANOO_TEMPLE).name === "スサノヲの轟天神殿", "SUSANOO_TEMPLEはBS49-088")
    assert(getCard(CP02).name === "月緑龍ストライク・ジークヴルム" && getCard(CP02).family.includes("化神"), "CP02はBS49-CP02（緑・化神）")
    assert(getCard(CP03).name === "月黄龍ストライク・ジークヴルム", "CP03はBS49-CP03")
    assert(getCard(CP04).name === "月青龍ストライク・ジークヴルム", "CP04はBS49-CP04")
    assert(getCard(ENTERPRISE).name === "甲竜戦艦エンタープライズ", "ENTERPRISEはBS49-RV006")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(GW_RED).name === "創界神アポローン" && getCard(GW_RED).nexusKind === "grandwalker", "GW_REDは創界神アポローン")
    assert(getCard(GW_WHITE).name === "創界神アルテミス" && getCard(GW_WHITE).nexusKind === "grandwalker", "GW_WHITEは創界神アルテミス")
    assert(getCard(GW_PURPLE).name === "創界神オシリス" && getCard(GW_PURPLE).nexusKind === "grandwalker", "GW_PURPLEは創界神オシリス")
    assert(getCard(FIELD_MAGIC).name === "クローバーフィールド" && getCard(FIELD_MAGIC).type === "magic", "FIELD_MAGICはクローバーフィールド")
    assert(getCard(BURST_SPIRIT).type === "spirit" && getCard(MAGIC_CARD).type === "magic", "バースト確認用の種別が一致")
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

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") {
        s.players[pid].field.ultimates.push(inst)
    } else {
        s.players[pid].field.spirits.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).nexusKind === "grandwalker") {
        s.players[pid].field.grandwalkers.push(inst)
    } else {
        s.players[pid].field.nexuses.push(inst)
    }
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 029-2: ドローのかわりに発揮・2体いても1回だけ（Q7790） ===")
{
    // 動く：ドローステップにドローのかわりに4枚オープンして緑の化神を手札へ（通常ドローなし）
    const s = game("029-2-ok")
    putSpirit(s, "p1", ALLRIC, 1)
    s.players.p1.hand = []
    s.players.p1.deck = [CP02, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 30 }, () => VANILLA)]
    const deckBefore = s.players.p1.deck.length
    runTurnStart(s)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === CP02, "029-2: ドローのかわりに4枚オープンから緑の化神1枚を手札に加える")
    assert(s.players.p1.deck.length === deckBefore - 1, "029-2: 通常ドローはされず1枚だけ手札へ移った")

    // 動かない（Q7790）：2体いても1回のドローステップで1回しか発揮できない
    const s2 = game("029-2-two")
    putSpirit(s2, "p1", ALLRIC, 1)
    putSpirit(s2, "p1", ALLRIC, 1)
    s2.players.p1.hand = []
    // デッキ上8枚に緑の化神を2枚仕込む。2回発揮すると2枚手札に入ってしまう
    s2.players.p1.deck = [CP02, VANILLA, VANILLA, VANILLA, CP02, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 20 }, () => VANILLA)]
    runTurnStart(s2)
    assert(s2.players.p1.hand.length === 1, `029-2(Q7790): 2体いても1回のドローステップで1回だけ発揮（実際 ${s2.players.p1.hand.length}枚）`)
}

console.log("=== 2. 066-2・071-3: シンボル0はこのバトルの間のみ ===")
{
    // 066-2 動く：アタック時にシンボル0になりライフを減らさず、BP比べで破壊されない
    const s = game("066-2-ok")
    const carmyle = putSpirit(s, "p1", CARMYLE, 1) // Lv1 BP3000
    const big = putSpirit(s, "p2", ENTERPRISE, 3) // Lv3 BP22000
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: carmyle.instanceId }) === null, "066-2: アタック宣言")
    assert(instanceSymbolCount(carmyle) === 0, "066-2: バトル中はシンボル0")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "自分フラッシュパス")
    declareBlock(s, "p2", big.instanceId)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後相手パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "ブロック後自分パス")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === carmyle.instanceId), "066-2: BP比べで破壊されず場に残る")
    assert(instanceSymbolCount(carmyle) === 1, "066-2: バトル終了後はシンボルが1に戻る")

    // 071-3 動く：Lv2アタック時に相手デッキ上2枚を除外し、バトル中シンボル0→ライフ減らない→バトル後戻る
    const s2 = game("071-3-ok")
    const poseider = putSpirit(s2, "p1", POSEIDER, 4) // Lv2
    const oppDeckBefore = s2.players.p2.deck.length
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: poseider.instanceId }) === null, "071-3: Lv2アタック宣言")
    assert(s2.players.p2.excludedCards.length === 2, "071-3: 相手デッキ上2枚をゲームから除外")
    assert(s2.players.p2.deck.length === oppDeckBefore - 2, "071-3: 相手デッキが2枚減る")
    assert(instanceSymbolCount(poseider) === 0, "071-3: バトル中はシンボル0")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "自分パス")
    takeLifeAndResolve(s2, "p2")
    assert(s2.players.p2.life === 5, "071-3: シンボル0のため相手ライフは減らない")
    assert(instanceSymbolCount(poseider) === 1, "071-3: バトル終了後はシンボルが1に戻る")

    // 071-3 動かない：Lv1では発揮しない
    const s3 = game("071-3-lv1")
    const poseider1 = putSpirit(s3, "p1", POSEIDER, 1) // Lv1
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: poseider1.instanceId }) === null, "071-3: Lv1アタック宣言")
    assert(s3.players.p2.excludedCards.length === 0, "071-3: Lv1では除外しない")
    assert(instanceSymbolCount(poseider1) === 1, "071-3: Lv1ではシンボル0にならない")
}

console.log("=== 3. 074-2: 相手スピリット1体戻しで回復（対象なし／回復不可なら戻せない） ===")
{
    // 動く：相手スピリット1体をデッキ下に戻して回復する
    const s = game("074-2-ok")
    const deshert = putSpirit(s, "p1", DESHERT, 1) // Lv3
    const enemy = putSpirit(s, "p2", VANILLA, 1)
    const oppDeckBefore = s.players.p2.deck.length
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: deshert.instanceId }) === null, "074-2: アタック宣言")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "074-2: 相手スピリットがデッキ下に戻る")
    assert(s.players.p2.deck.length === oppDeckBefore + 1, "074-2: 相手デッキが1枚増える")
    assert(!deshert.isRested, "074-2: 自身が回復する")

    // 動かない①：相手スピリットがいない（アルティメットしかいない）ときは回復しない
    const s2 = game("074-2-no-spirit")
    const deshert2 = putSpirit(s2, "p1", DESHERT, 1)
    const oppUlt = putSpirit(s2, "p2", DESHERT, 1) // アルティメットのみ
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: deshert2.instanceId }) === null, "074-2: 相手スピリット無しでアタック")
    assert(s2.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "074-2: 相手アルティメットは戻せない")
    assert(deshert2.isRested, "074-2: 戻せないので回復しない")

    // 動かない②：回復できない状態のときは戻すこともできない
    const s3 = game("074-2-cant-refresh")
    const deshert3 = putSpirit(s3, "p1", DESHERT, 1)
    const enemy3 = putSpirit(s3, "p2", VANILLA, 1)
    s3.timedEffects.push({
        content: [{ type: "cantRefresh" }],
        target: { kind: "instance", instanceId: deshert3.instanceId },
        until: "turn",
        ownerPid: "p2",
    })
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: deshert3.instanceId }) === null, "074-2: 回復不可状態でアタック")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === enemy3.instanceId), "074-2: 回復できないときは相手スピリットを戻すこともできない")
    assert(deshert3.isRested, "074-2: 疲労のまま")
}

console.log("=== 4. CP03-1: 相手効果で離れるとき場マジック1枚破棄で残る（消滅・バトル破壊不可） ===")
{
    // 動く：相手効果の破壊・手札戻し・手元戻し・デッキ戻しで場マジック破棄して同じ状態で残る
    const leaveActions = [
        ["破壊", { type: "destroy", count: 1 }],
        ["手札戻し", { type: "return", to: "hand", count: 1 }],
        ["手元戻し", { type: "return", to: "tegamoto", count: 1 }],
        ["デッキ戻し", { type: "return", to: "deckBottom", count: 1 }],
    ] as const
    for (const [label, action] of leaveActions) {
        const s = game(`cp03-1-${label}`)
        const cp03 = putSpirit(s, "p1", CP03, 1)
        cp03.isRested = true
        s.players.p1.field.magics.push(createInstance(FIELD_MAGIC, s.turn, 0))
        resolveAction(s, "p2", null, action)
        assert(s.players.p1.field.spirits.some((x) => x.instanceId === cp03.instanceId), `CP03-1(${label}): 場に残る`)
        assert(cp03.isRested === true, `CP03-1(${label}): 同じ状態（疲労）で残る`)
        assert(s.players.p1.field.magics.length === 0 && s.players.p1.trashCards.includes(FIELD_MAGIC), `CP03-1(${label}): 場マジック1枚を破棄した`)
    }

    // 動かない①（Q7886）：消滅（コア0）のときは使えず、場マジックも破棄されない
    const sExt = game("cp03-1-extinguish")
    const cp03Ext = putSpirit(sExt, "p1", CP03, 1)
    sExt.players.p1.field.magics.push(createInstance(FIELD_MAGIC, sExt.turn, 0))
    resolveAction(sExt, "p2", null, { type: "removeCores", side: "opponent", from: ["field"], filter: { kinds: ["spirit"] }, to: "reserve", target: "one", count: 1 })
    assert(!sExt.players.p1.field.spirits.some((x) => x.instanceId === cp03Ext.instanceId), "CP03-1(Q7886): 消滅では残れない")
    assert(sExt.players.p1.field.magics.length === 1, "CP03-1(Q7886): 消滅では場マジックも破棄されない")

    // 動かない②：バトルの破壊では使えない
    const sBat = game("cp03-1-battle")
    const cp03Bat = putSpirit(sBat, "p1", CP03, 1) // Lv1 BP6000
    const bigOpp = putSpirit(sBat, "p2", ENTERPRISE, 3) // Lv3 BP22000
    sBat.players.p1.field.magics.push(createInstance(FIELD_MAGIC, sBat.turn, 0))
    sBat.phase = "attack"
    assert(handleAction(sBat, "p1", { type: "attack", instanceId: cp03Bat.instanceId }) === null, "CP03-1: バトル確認用アタック")
    assert(handleAction(sBat, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(sBat, "p1", { type: "pass" }) === null, "自分パス")
    declareBlock(sBat, "p2", bigOpp.instanceId)
    assert(handleAction(sBat, "p2", { type: "pass" }) === null, "ブロック後相手パス")
    assert(handleAction(sBat, "p1", { type: "pass" }) === null, "ブロック後自分パス")
    assert(!sBat.players.p1.field.spirits.some((x) => x.instanceId === cp03Bat.instanceId), "CP03-1: バトル破壊では残れない")
    assert(sBat.players.p1.field.magics.length === 1, "CP03-1: バトル破壊では場マジックは破棄されない")
}

console.log("=== 5. CP04-2: 手札6枚以上は両文に掛かる・破棄不可でもネクサス破壊（Q7887・Q7888） ===")
{
    // 動く①：相手手札6枚以上＋自分赤創界神あり→全破棄＆相手2ドロー＆相手ネクサス1つ破壊
    const s = game("cp04-2-ok")
    const cp04 = putSpirit(s, "p1", CP04, 3) // Lv2
    putNexus(s, "p1", GW_RED, 0)
    const oppNex = putNexus(s, "p2", NEXUS, 0)
    s.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: cp04.instanceId }) === null, "CP04-2: Lv2アタック")
    assert(s.players.p2.hand.length === 2, `CP04-2: 相手手札全破棄後2枚ドロー（実際 ${s.players.p2.hand.length}）`)
    assert(s.players.p2.trashCards.filter((id) => id === VANILLA).length === 6, "CP04-2: 相手手札6枚がトラッシュへ")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNex.instanceId), "CP04-2: 相手ネクサス1つ破壊")

    // 動く②（Q7887）：相手手札6枚以上で手札耐性カードあり→手札破棄も2ドローも起きないがネクサス破壊は行う
    const s2 = game("cp04-2-immune")
    const cp04b = putSpirit(s2, "p1", CP04, 3)
    putNexus(s2, "p1", GW_RED, 0)
    const oppNex2 = putNexus(s2, "p2", NEXUS, 0)
    s2.players.p2.hand = [HAND_IMMUNE, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: cp04b.instanceId }) === null, "CP04-2(Q7887): 手札耐性ありでアタック")
    assert(s2.players.p2.hand.length === 6, "CP04-2(Q7887): 手札破棄も2ドローも起きない")
    assert(!s2.players.p2.field.nexuses.some((n) => n.instanceId === oppNex2.instanceId), "CP04-2(Q7887): それでも相手ネクサス1つは破壊する")

    // 動かない（Q7888）：相手手札5枚以下なら赤創界神があってもネクサス破壊も行わない
    const s3 = game("cp04-2-5cards")
    const cp04c = putSpirit(s3, "p1", CP04, 3)
    putNexus(s3, "p1", GW_RED, 0)
    const oppNex3 = putNexus(s3, "p2", NEXUS, 0)
    s3.players.p2.hand = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    s3.phase = "attack"
    assert(handleAction(s3, "p1", { type: "attack", instanceId: cp04c.instanceId }) === null, "CP04-2(Q7888): 手札5枚でアタック")
    assert(s3.players.p2.hand.length === 5, "CP04-2(Q7888): 手札はそのまま")
    assert(s3.players.p2.field.nexuses.some((n) => n.instanceId === oppNex3.instanceId), "CP04-2(Q7888): 相手ネクサスも破壊しない")
}

console.log("=== 6. CP04-1: バースト確認破棄（スピリット/アルティメットのみ）・バースト無しでもコア+1 ===")
{
    // 動く①：スピリットバースト破棄＋自分ネクサスありでコア+1
    const s = game("cp04-1-spirit-burst")
    putNexus(s, "p1", NEXUS, 0)
    placeBurst(s, "p2", BURST_SPIRIT)
    s.players.p1.hand = [CP04]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "CP04-1: 召喚")
    const cp04 = s.players.p1.field.spirits.find((x) => x.cardId === CP04)!
    assert(s.players.p2.burst === null && s.players.p2.trashCards.includes(BURST_SPIRIT), "CP04-1: スピリットバーストを破棄する")
    assert(cp04.cores === 2, `CP04-1: 自分ネクサスありでボイドからコア+1（実際 ${cp04.cores}）`)

    // 動く②：バーストが無くても「さらに」のコア+1は行う
    const s2 = game("cp04-1-no-burst")
    putNexus(s2, "p1", NEXUS, 0)
    s2.players.p1.hand = [CP04]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "CP04-1: バースト無しで召喚")
    const cp04b = s2.players.p1.field.spirits.find((x) => x.cardId === CP04)!
    assert(cp04b.cores === 2, "CP04-1: バーストが無くてもコア+1は行う")

    // 動かない：マジックバーストは破棄しない・自分ネクサス無しならコア+1しない
    const s3 = game("cp04-1-magic-burst")
    placeBurst(s3, "p2", MAGIC_CARD)
    s3.players.p1.hand = [CP04]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "CP04-1: マジックバースト・ネクサス無しで召喚")
    const cp04c = s3.players.p1.field.spirits.find((x) => x.cardId === CP04)!
    assert(s3.players.p2.burst === MAGIC_CARD, "CP04-1: マジックバーストは破棄しない")
    assert(cp04c.cores === 1, "CP04-1: 自分ネクサス無しならコアは増えない")
}

console.log("=== 7. RV006-3: 回復を断ってもライフ減少は行う・白1色創界神なしならライフ減らない ===")
{
    // 動く（対話）：回復を断っても、白1色の創界神ネクサスがあれば相手ライフ2個をリザーブへ置く
    const s = game("rv006-3-decline-refresh", true)
    const ent = putSpirit(s, "p1", ENTERPRISE, 2) // Lv2 BP16000
    putNexus(s, "p1", GW_WHITE, 0)
    const weak = putSpirit(s, "p2", VANILLA, 1) // Lv1 BP1000
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: ent.instanceId }) === null, "RV006-3: アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "自分パス")
    declareBlock(s, "p2", weak.instanceId)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後相手パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "ブロック後自分パス")
    assert(s.pendingChoice !== null, "RV006-3: 回復の確認が出る")
    // 回復を断る（confirm: true の任意確認は option 無しで断る）
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "RV006-3: 回復を断る")
    assert(s.pendingChoice === null, "RV006-3: 選択待ちが残らない")
    assert(ent.isRested === true, "RV006-3: 回復を断ったので疲労のまま")
    assert(s.players.p2.life === 3, `RV006-3: 回復を断っても白1色創界神があれば相手ライフが2減る（実際 ${s.players.p2.life}）`)

    // 動かない：白1色の創界神が無い（紫の創界神のみ）ときはライフが減らない（回復はする）
    const s2 = game("rv006-3-no-white-gw")
    const ent2 = putSpirit(s2, "p1", ENTERPRISE, 2)
    putNexus(s2, "p1", GW_PURPLE, 0)
    const weak2 = putSpirit(s2, "p2", VANILLA, 1)
    s2.phase = "attack"
    assert(handleAction(s2, "p1", { type: "attack", instanceId: ent2.instanceId }) === null, "RV006-3: 紫創界神のみでアタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "自分パス")
    declareBlock(s2, "p2", weak2.instanceId)
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "ブロック後相手パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "ブロック後自分パス")
    assert(ent2.isRested === false, "RV006-3: 白1色創界神が無くても回復はする")
    assert(s2.players.p2.life === 5, "RV006-3: 白1色創界神が無ければライフは減らない")
}

console.log("=== 8. 088-3: 創界神スサノヲのコスト破壊上限+2（Lv2・お互いのアタックステップのみ） ===")
{
    // 創界神スサノヲ（BS49-X10）が未収録のため、名前だけ差し替えた創界神ネクサスで確かめる
    const SUSANOO = "TEST-SUSANOO"
    CARD_DB.set(SUSANOO, { ...getCard(GW_RED), cardId: SUSANOO, name: "創界神スサノヲ" })
    const COST5 = "BS03-009" // 火吹きメルト
    const COST6 = "BS02-023" // 双蛇ヒュドラム
    assert(getCard(COST5).cost === 5 && getCard(COST6).cost === 6, "088-3: 対象のコスト")
    // コスト3以下を破壊する創界神ネクサスの効果で、cost の相手スピリットが破壊されるか
    const destroys = (label: string, gwId: string, targetId: string, opt: { phase?: "main"; turn?: PlayerId; templeCores?: number } = {}): boolean => {
        const s = game(`088-3-${label}`)
        putNexus(s, "p1", SUSANOO_TEMPLE, opt.templeCores ?? 1)
        const gw = putNexus(s, "p1", gwId, 0)
        const enemy = putSpirit(s, "p2", targetId, 1)
        s.phase = opt.phase ?? "attack"
        s.turnPlayer = opt.turn ?? "p1"
        resolveAction(s, "p1", gw, { type: "destroy", count: 1, filter: { cost: { max: 3 } } }, undefined, getCard(gwId).colors, "nexus", undefined, undefined, gwId)
        return !s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId)
    }
    assert(destroys("ok", SUSANOO, COST5), "088-3: 自分のアタックステップ、コスト3以下の破壊がコスト5まで届く")
    assert(destroys("opp-turn", SUSANOO, COST5, { turn: "p2" }), "088-3: 相手のアタックステップでも届く")
    assert(!destroys("cost6", SUSANOO, COST6), "088-3: コスト6には届かない")
    assert(!destroys("other-gw", GW_RED, COST5), "088-3: 創界神スサノヲ以外には足されない")
    assert(!destroys("main", SUSANOO, COST5, { phase: "main" }), "088-3: メインステップでは足されない")
    assert(!destroys("lv1", SUSANOO, COST5, { templeCores: 0 }), "088-3: Lv1では足されない")
    CARD_DB.delete(SUSANOO)
}

console.log("=== 9. 074-3: カード名の異なるエジットの創界神ネクサス4つ以上で究極シンボル4つ（Lv4） ===")
{
    const EGYPT = ["BS47-X07", "BS44-X08", "BS45-X09", "BS47-X08"] // ホルス・オシリス・セト・トト
    assert(EGYPT.every((id) => getCard(id).nexusKind === "grandwalker" && getCard(id).family.includes("エジット")), "074-3: 4枚ともエジットの創界神ネクサス")
    const symbols = (label: string, gws: string[], cores: number): number => {
        const s = game(`074-3-${label}`)
        const deshert = putSpirit(s, "p1", DESHERT, cores)
        for (const id of gws) putNexus(s, "p1", id, 0)
        refreshLevelAsOverrides(s)
        return instanceSymbolCount(deshert)
    }
    const base = symbols("base", [], 2)
    assert(symbols("four", EGYPT, 2) === base + 4, "074-3: 名前の違う4つでシンボルが4つ増える")
    assert(symbols("same-name", [...EGYPT.slice(0, 3), EGYPT[0]!], 2) === base, "074-3: 同じ名前を含む4つでは増えない")
    assert(symbols("lv3", EGYPT, 1) === base, "074-3: Lv3では増えない")
}

console.log("=== 10. 088-1: 手札・デッキでも系統「天渡」を持つ ===")
{
    const s = game("088-1")
    assert(!getCard(SUSANOO_TEMPLE).family.includes("天渡"), "088-1: 印刷された系統には無い")
    assert(cardHasFamily(s, "p1", getCard(SUSANOO_TEMPLE), "天渡"), "088-1: 場の外でも系統「天渡」を持つ")
    assert(!cardHasFamily(s, "p1", getCard(NEXUS), "天渡"), "088-1: ほかのネクサスには付かない")
}

console.log("すべてのチェックに合格しました 🎉（part2178）")
