// smoke パート1852（BS40 u16：BS40-003・010・011・035・066・078・079・080・RV001 の9枚）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    effectiveBp,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolColors } from "../../shared/rules/symbols"
import type { CardData } from "../../server/src/type"

const C003 = "BS40-003" // 勇輝ヒートホーンドラゴン（赤・コスト3・輝属/翼竜）
const C010 = "BS40-010" // 鉄騎魔龍ヴァ・ドー（赤・コスト7・古竜/竜人）
const C011 = "BS40-011" // 大煌竜スピノザーク（赤・コスト8・地竜・BP15000）
const C035 = "BS40-035" // 勇輝クリアノドン（白・コスト3・輝属/機獣）
const C066 = "BS40-066" // 竜の尻尾奇岩（赤・ネクサス・コスト3）
const C078 = "BS40-078" // ダイナパワー（赤・マジック・コスト3）
const C079 = "BS40-079" // ジュライドロー（赤・マジック・コスト4）
const C080 = "BS40-080" // セイントフレイム（赤・マジック・コスト5）
const CRV1 = "BS40-RV001" // 曲刀竜パラサウル（赤・コスト4・地竜）

const NON_DRAGON = "BS01-001" // ゴラドン（赤・コスト0・爬獣・バニラ）
const CHIRYU_1 = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・BP1000）
const CHIRYU_4 = "BS01-015" // スピノアックス（赤・コスト4・地竜・BP3000）
const RED_6 = "BS01-022" // 大鎌フール・ジョーカー（赤・コスト6・道化・BP3000）
const GREEN_1 = "BS01-051" // フライングミラージュ（緑・コスト1・殻虫）
const WHITE_2 = "BS01-077" // ベビー・ロキ（白・コスト2・動器）
const WHITE_5 = "BS01-091" // 機人ラグーナ（白・コスト5）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const BRAVE_R = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ・合体BP+2000）
const ULT_R = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・BP6000/10000）

const KISEKI_ID = "ZTEST1852-KISEKI"

function registerKiseki(): void {
    const c: CardData = {
        cardId: KISEKI_ID,
        name: "輝石十二晶テスト",
        type: "spirit",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: ["輝石"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    }
    CARD_DB.set(KISEKI_ID, c)
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C003).name === "勇輝ヒートホーンドラゴン" && getCard(C003).type === "spirit", "BS40-003")
    assert(getCard(C010).name === "鉄騎魔龍ヴァ・ドー" && getCard(C010).type === "spirit", "BS40-010")
    assert(getCard(C011).name === "大煌竜スピノザーク" && getCard(C011).type === "spirit", "BS40-011")
    assert(getCard(C035).name === "勇輝クリアノドン" && getCard(C035).type === "spirit", "BS40-035")
    assert(getCard(C066).name === "竜の尻尾奇岩" && getCard(C066).type === "nexus", "BS40-066")
    assert(getCard(C078).name === "ダイナパワー" && getCard(C078).type === "magic", "BS40-078")
    assert(getCard(C079).name === "ジュライドロー" && getCard(C079).type === "magic", "BS40-079")
    assert(getCard(C080).name === "セイントフレイム" && getCard(C080).type === "magic", "BS40-080")
    assert(getCard(CRV1).name === "曲刀竜パラサウル" && getCard(CRV1).type === "spirit", "BS40-RV001")
    assert(getCard(CHIRYU_1).family.includes("地竜") && getCard(CHIRYU_1).cost === 1, "CHIRYU_1は地竜")
    assert(getCard(RED_6).cost === 6 && getCard(RED_6).colors.includes("red"), "RED_6は赤コスト6")
    assert(getCard(WHITE_5).cost === 5 && getCard(WHITE_5).colors.includes("white"), "WHITE_5は白コスト5")
    assert(getCard(ULT_R).type === "ultimate", "ULT_Rはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => CHIRYU_1)
    s.players.p2.deck = Array.from({ length: 40 }, () => CHIRYU_1)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function advanceToPhase(s: GameState, target: "main" | "attack" | "end"): void {
    let guard = 0
    while (s.phase !== target && guard < 10) {
        const err = handleAction(s, s.turnPlayer, { type: "nextPhase" })
        assert(err === null, `nextPhase失敗: ${err}`)
        guard++
    }
    assert(s.phase === target, `フェーズ ${target} に到達した（現在: ${s.phase}）`)
}

registerKiseki()

console.log("=== 1. BS40-003 勇輝ヒートホーンドラゴン ===")
{
    // e1: トラッシュに2枚あるとき「輝石十二晶」を含む自分のスピリット召喚で2枚とも手札に戻る（Q6359）
    const s = game("c003-e1")
    advanceToPhase(s, "main")
    s.players.p1.trashCards = [C003, C003]
    s.players.p1.hand = [KISEKI_ID]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `輝石十二晶を召喚: ${err}`)
    assert(s.players.p1.hand.filter((c) => c === C003).length === 2, "トラッシュのBS40-003が2枚とも手札に戻る")
    assert(s.players.p1.trashCards.length === 0, "トラッシュが空になる")

    // e1 動かない場面: 「輝石十二晶」を含まないスピリット召喚では戻らない
    const s2 = game("c003-e1-no")
    advanceToPhase(s2, "main")
    s2.players.p1.trashCards = [C003]
    s2.players.p1.hand = [CHIRYU_1]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "通常スピリット召喚")
    assert(s2.players.p1.trashCards.includes(C003), "条件外なのでトラッシュに残る")

    // e2: 召喚時に相手のネクサス1つを破壊する
    const s3 = game("c003-e2")
    advanceToPhase(s3, "main")
    putNexus(s3, "p2", RED_NEXUS, 0)
    s3.players.p1.hand = [C003]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "BS40-003を召喚")
    assert(s3.players.p2.field.nexuses.length === 0, "相手のネクサス1つが破壊された")
    assert(s3.players.p2.trashCards.includes(RED_NEXUS), "破壊されたネクサスが相手トラッシュへ")
}

console.log("=== 2. BS40-010 鉄騎魔龍ヴァ・ドー ===")
{
    // e1: ライフ4→3 でバースト発動 → BP10000以下3体(スピリット/アルティメット)破壊 + ライフ3以下なので手札のコスト6以下赤2体無償召喚 + 自身召喚
    const s = game("c010-e1")
    advanceToPhase(s, "attack")
    s.players.p2.life = 4
    placeBurst(s, "p2", C010)
    const atk = putSpirit(s, "p1", CHIRYU_1, 1) // BP1000
    const ult = putSpirit(s, "p1", ULT_R, 1) // BP6000 (ultimate)
    const big = putSpirit(s, "p1", C011, 1) // BP15000 (対象外)
    s.players.p2.hand = [CHIRYU_1, RED_6, WHITE_2, C011] // 赤コスト1・赤コスト6は召喚可、白・赤コスト8は不可
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")
    assert(s.players.p2.life === 3, "p2ライフが3になった")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === big.instanceId), "BP15000は破壊されない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === atk.instanceId), "BP1000スピリット破壊")
    assert(!s.players.p1.field.ultimates.some((sp) => sp.instanceId === ult.instanceId), "BP6000アルティメット破壊")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === C010), "バースト自身が無償召喚された")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === CHIRYU_1), "手札の赤コスト1が無償召喚された")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === RED_6), "手札の赤コスト6が無償召喚された")
    assert(s.players.p2.hand.includes(WHITE_2) && s.players.p2.hand.includes(C011), "条件外の白とコスト8は手札に残る")

    // e1 ライフ4以上の分岐: ライフ5→4 では手札召喚が起きないが自身召喚は起きる
    const s2 = game("c010-e1-life4")
    advanceToPhase(s2, "attack")
    s2.players.p2.life = 5
    placeBurst(s2, "p2", C010)
    const atk2 = putSpirit(s2, "p1", CHIRYU_1, 1)
    s2.players.p2.hand = [RED_6]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "p1アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s2, "p2", { type: "takeLife" }) === null, "p2ライフ受け")
    assert(s2.players.p2.life === 4, "ライフ4")
    assert(s2.players.p2.field.spirits.some((sp) => sp.cardId === C010), "自身は召喚される")
    assert(s2.players.p2.hand.includes(RED_6), "ライフ4なので手札からは召喚されない")

    // e2: Lv2アタック時、このターンの間コスト5以上の自分の赤スピリットすべてに赤シンボル+1（自身含む・Q6369）
    const s3 = game("c010-e2")
    advanceToPhase(s3, "attack")
    const vado = putSpirit(s3, "p1", C010, 3) // Lv2・コスト7・赤
    const red6 = putSpirit(s3, "p1", RED_6, 1) // コスト6・赤
    const red4 = putSpirit(s3, "p1", CHIRYU_4, 1) // コスト4・赤（対象外）
    const w5 = putSpirit(s3, "p1", WHITE_5, 1) // コスト5・白（対象外）
    assert(instanceSymbolColors(vado).filter((c) => c === "red").length === 1, "アタック前は赤1")
    assert(handleAction(s3, "p1", { type: "attack", instanceId: vado.instanceId }) === null, "ヴァ・ドーLv2アタック")
    assert(instanceSymbolColors(vado).filter((c) => c === "red").length === 2, "自身に赤シンボル+1（Q6369）")
    assert(instanceSymbolColors(red6).filter((c) => c === "red").length === 2, "コスト6赤にも赤シンボル+1")
    assert(instanceSymbolColors(red4).filter((c) => c === "red").length === 1, "コスト4赤には付かない")
    assert(instanceSymbolColors(w5).filter((c) => c === "red").length === 0, "コスト5白には付かない")
    // 解決後に場に出たコスト6赤にも効く
    const later = putSpirit(s3, "p1", RED_6, 1)
    assert(instanceSymbolColors(later).filter((c) => c === "red").length === 2, "後から出たコスト6赤にも効く")

    // e2 動かない場面: Lv1 では発揮しない
    const s4 = game("c010-e2-lv1")
    advanceToPhase(s4, "attack")
    const vado1 = putSpirit(s4, "p1", C010, 1) // Lv1
    assert(handleAction(s4, "p1", { type: "attack", instanceId: vado1.instanceId }) === null, "Lv1アタック")
    assert(instanceSymbolColors(vado1).filter((c) => c === "red").length === 1, "Lv1ではシンボル増えない")
}

console.log("=== 3. BS40-011 大煌竜スピノザーク ===")
{
    // e1: お互いのアタックステップに系統「地竜」の自分スピリットへ煌臨できる
    const s = game("c011-ok")
    enableSoulCore(s, { zone: "reserve" })
    advanceToPhase(s, "attack")
    const target = putSpirit(s, "p1", CHIRYU_1, 1)
    const nonTarget = putSpirit(s, "p1", NON_DRAGON, 1)
    s.players.p1.hand = [C011]
    assert(handleAction(s, "p1", { type: "attack", instanceId: target.instanceId }) === null, "地竜でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    // 非地竜には煌臨不可
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: nonTarget.instanceId }) !== null, "非地竜には煌臨できない")
    // 地竜には煌臨可
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: target.instanceId })
    assert(err === null, `地竜へ煌臨成功: ${err}`)
    assert(target.cardId === C011, "カードIDがスピノザークに入れ替わった")
    assert(target.kourinOrigins?.[0] === CHIRYU_1, "煌臨元カードに元の地竜が入った")

    // 動かない場面: メインステップでは煌臨できない
    const s2 = game("c011-main")
    enableSoulCore(s2, { zone: "reserve" })
    advanceToPhase(s2, "main")
    const t2 = putSpirit(s2, "p1", CHIRYU_1, 1)
    s2.players.p1.hand = [C011]
    assert(handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: t2.instanceId }) !== null, "メインステップは煌臨不可")
}

console.log("=== 4. BS40-035 勇輝クリアノドン ===")
{
    // e1a・e1b・e2: 相手のアタックステップ中、相手の効果を受けず疲労状態でもブロックでき、Lv2ブロック時に「輝石十二晶」がいればボイドからコア+1
    const s = game("c035-ok")
    advanceToPhase(s, "attack")
    const atk = putSpirit(s, "p1", CHIRYU_1, 1) // BP1000
    const clear = putSpirit(s, "p2", C035, 2) // Lv2・BP6000
    clear.isRested = true // 疲労状態
    // 相手アタックステップ中：相手の効果を受けない
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    resolveAction(s, "p1", atk, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === clear.instanceId), "相手アタックステップ中は相手効果で破壊されない")
    putSpirit(s, "p2", KISEKI_ID, 1) // 輝石十二晶
    const coresBefore = s.players.p2.field.spirits.reduce((sum, sp) => sum + sp.cores, 0)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    // 疲労状態でブロックできる
    const blkErr = handleAction(s, "p2", { type: "block", instanceId: clear.instanceId })
    assert(blkErr === null, `疲労状態でブロック成功: ${blkErr}`)
    const coresAfter = s.players.p2.field.spirits.reduce((sum, sp) => sum + sp.cores, 0)
    assert(coresAfter === coresBefore + 1, "Lv2ブロック時に輝石十二晶がいるのでボイドからコア+1")

    // 動かない場面: 輝石十二晶がいないとブロック時コア増加は発揮しない
    const s2 = game("c035-no-kiseki")
    advanceToPhase(s2, "attack")
    const atk2 = putSpirit(s2, "p1", CHIRYU_1, 1)
    const clear2 = putSpirit(s2, "p2", C035, 2) // Lv2
    const coresBefore2 = clear2.cores
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "p1アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s2, "p2", { type: "block", instanceId: clear2.instanceId }) === null, "ブロック")
    assert(clear2.cores === coresBefore2, "輝石十二晶がいないのでコアは増えない")

    // 動かない場面: メインステップ中は耐性が効かない（破壊される）
    const s3 = game("c035-main")
    advanceToPhase(s3, "main")
    const src3 = putSpirit(s3, "p1", CHIRYU_1, 1)
    const clear3 = putSpirit(s3, "p2", C035, 1)
    resolveAction(s3, "p1", src3, { type: "destroy", count: 1, filter: { maxBp: 10000 } })
    assert(!s3.players.p2.field.spirits.some((sp) => sp.instanceId === clear3.instanceId), "メインステップ中は相手効果で破壊される")
}

console.log("=== 5. BS40-066 竜の尻尾奇岩 ===")
{
    // e1: 地竜/翼竜/古竜の自分スピリットは相手の効果で手札/デッキに戻らない
    const s = game("c066-e1")
    advanceToPhase(s, "main")
    putNexus(s, "p1", C066, 0) // Lv1
    const dragon = putSpirit(s, "p1", CHIRYU_1, 1) // 地竜
    const oppSrc = putSpirit(s, "p2", WHITE_2, 1)
    resolveAction(s, "p2", oppSrc, { type: "return", to: "hand", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === dragon.instanceId), "地竜は相手効果で手札に戻らない")
    resolveAction(s, "p2", oppSrc, { type: "return", to: "deckBottom", count: 1 })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === dragon.instanceId), "地竜は相手効果でデッキに戻らない")
    // 非対象系統は戻る
    const sOther = game("c066-e1-other")
    advanceToPhase(sOther, "main")
    putNexus(sOther, "p1", C066, 0)
    const other = putSpirit(sOther, "p1", NON_DRAGON, 1)
    const oppSrcOther = putSpirit(sOther, "p2", WHITE_2, 1)
    resolveAction(sOther, "p2", oppSrcOther, { type: "return", to: "hand", count: 1 })
    assert(!sOther.players.p1.field.spirits.some((sp) => sp.instanceId === other.instanceId), "爬獣は相手効果で手札に戻る")

    // e2: Lv2 自分のアタックステップ中、地竜/翼竜/古竜の自分スピリットすべてBP+3000
    const s2 = game("c066-e2")
    advanceToPhase(s2, "main")
    const nx = putNexus(s2, "p1", C066, 1) // Lv2
    const dr = putSpirit(s2, "p1", CHIRYU_1, 1) // BP1000
    const nd = putSpirit(s2, "p1", NON_DRAGON, 1) // BP1000
    assert(effectiveBp(s2, "p1", dr) === 1000, "メインステップ中はBP+されない")
    advanceToPhase(s2, "attack")
    assert(effectiveBp(s2, "p1", dr) === 4000, "自分アタックステップ中Lv2で地竜BP+3000")
    assert(effectiveBp(s2, "p1", nd) === 1000, "非対象系統はBP+されない")
    nx.cores = 0
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p1", dr) === 1000, "Lv1になるとBP+3000が消える")
}

console.log("=== 6. BS40-078 ダイナパワー ===")
{
    // e1: 自分のエンドステップに地竜がいればトラッシュのダイナパワー1枚だけ手札に戻る（ターン1回・Q25523）
    const s = game("c078-e1")
    advanceToPhase(s, "attack")
    putSpirit(s, "p1", CHIRYU_1, 1)
    s.players.p1.trashCards = [C078, C078]
    s.players.p1.hand = []
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "ターン終了でエンドステップを通る")
    assert(s.players.p1.hand.filter((c) => c === C078).length === 1, "トラッシュに2枚あっても1枚だけ手札に戻る（Q25523）")
    assert(s.players.p1.trashCards.filter((c) => c === C078).length === 1, "残り1枚はトラッシュに残る")

    // e1 動かない場面: 地竜がいないと戻らない
    const s2 = game("c078-e1-no")
    advanceToPhase(s2, "attack")
    putSpirit(s2, "p1", NON_DRAGON, 1)
    s2.players.p1.trashCards = [C078]
    s2.players.p1.hand = []
    assert(handleAction(s2, "p1", { type: "endTurn" }) === null, "ターン終了")
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.trashCards.includes(C078), "地竜がいないので戻らない")

    // e2 + e2a + e2b: メイン効果で地竜すべてBP+3000＆相手スピリット/アルティメット指定アタック（疲労状態も可・Q25524）
    const s3 = game("c078-main")
    advanceToPhase(s3, "main")
    const dr = putSpirit(s3, "p1", CHIRYU_1, 1) // BP1000
    const nd = putSpirit(s3, "p1", NON_DRAGON, 1) // BP1000
    const oppRested = putSpirit(s3, "p2", WHITE_2, 1)
    oppRested.isRested = true
    s3.players.p1.hand = [C078]
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ダイナパワーをメインで使用")
    assert(effectiveBp(s3, "p1", dr) === 4000, "地竜がBP+3000")
    assert(effectiveBp(s3, "p1", nd) === 1000, "非地竜はBP+されない")
    advanceToPhase(s3, "attack")
    // 疲労状態の相手スピリットを指定アタックできる（Q25524）
    const daErr = handleAction(s3, "p1", { type: "attack", instanceId: dr.instanceId, targetSpiritInstanceId: oppRested.instanceId })
    assert(daErr === null, `疲労状態の相手スピリットへ指定アタック成功: ${daErr}`)

    // e2b: アルティメットにも指定アタックできる
    const s3u = game("c078-main-ult")
    advanceToPhase(s3u, "main")
    const drU = putSpirit(s3u, "p1", CHIRYU_1, 1)
    const oppUlt = putSpirit(s3u, "p2", ULT_R, 1)
    s3u.players.p1.hand = [C078]
    assert(handleAction(s3u, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "メイン使用")
    advanceToPhase(s3u, "attack")
    assert(handleAction(s3u, "p1", { type: "attack", instanceId: drU.instanceId, targetSpiritInstanceId: oppUlt.instanceId }) === null, "相手アルティメットへ指定アタック成功")

    // e3: フラッシュ効果でスピリット1体をBP+3000
    const s4 = game("c078-flash")
    advanceToPhase(s4, "main")
    const sp4 = putSpirit(s4, "p1", NON_DRAGON, 1) // BP1000
    s4.players.p1.hand = [C078]
    assert(handleAction(s4, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ダイナパワーをフラッシュで使用")
    assert(effectiveBp(s4, "p1", sp4) === 4000, "フラッシュでBP+3000")
}

console.log("=== 7. BS40-079 ジュライドロー ===")
{
    // e1: 赤シンボル4個以上（ネクサス含む）なら3枚ドロー
    const s = game("c079-draw3")
    advanceToPhase(s, "main")
    putSpirit(s, "p1", CHIRYU_1, 1)
    putSpirit(s, "p1", CHIRYU_1, 1)
    putSpirit(s, "p1", CHIRYU_1, 1)
    putNexus(s, "p1", RED_NEXUS, 0) // 赤シンボル計4
    s.players.p1.hand = [C079]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ジュライドローをメインで使用")
    assert(s.players.p1.hand.length === 3, "赤シンボル4個以上で3枚ドロー")

    // e1 分岐: 赤シンボル3個以下なら2枚ドロー
    const s2 = game("c079-draw2")
    advanceToPhase(s2, "main")
    putSpirit(s2, "p1", CHIRYU_1, 1)
    putSpirit(s2, "p1", CHIRYU_1, 1)
    putNexus(s2, "p1", RED_NEXUS, 0) // 赤シンボル計3
    s2.players.p1.hand = [C079]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "ジュライドローをメインで使用")
    assert(s2.players.p1.hand.length === 2, "赤シンボル3個なので2枚ドロー")

    // e2: フラッシュ効果でスピリット1体をBP+3000
    const s3 = game("c079-flash")
    advanceToPhase(s3, "main")
    const sp3 = putSpirit(s3, "p1", NON_DRAGON, 1) // BP1000
    s3.players.p1.hand = [C079]
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ジュライドローをフラッシュで使用")
    assert(effectiveBp(s3, "p1", sp3) === 4000, "フラッシュでBP+3000")
}

console.log("=== 8. BS40-080 セイントフレイム ===")
{
    // e1: 合体ブレイヴ破壊後、BPが下がったホスト（合計BP10000以下）も破壊できる（Q25525）
    const s = game("c080-ok")
    advanceToPhase(s, "main")
    // 相手の合体スピリット：BS40-010 Lv2 (BP10000) + BRAVE_R (BP+2000) = 12000
    const host = putSpirit(s, "p2", C010, 3)
    const brave = createInstance(BRAVE_R, s.turn, 0)
    brave.braveCombined = true
    s.players.p2.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", host) === 12000, "合体中はBP12000")
    s.players.p1.hand = [C080]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "セイントフレイム使用")
    assert(s.players.p2.trashCards.includes(BRAVE_R), "合体していたブレイヴが破壊された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === host.instanceId), "BP10000に下がったホストも破壊された（Q25525）")

    // 動かない場面: 合体しておらずBP15000の相手スピリットは破壊されない
    const s2 = game("c080-no")
    advanceToPhase(s2, "main")
    const big = putSpirit(s2, "p2", C011, 1) // BP15000
    s2.players.p1.hand = [C080]
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "セイントフレイム使用（好きなだけ＝0体可）")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === big.instanceId), "BP15000は破壊されない")
}

console.log("=== 9. BS40-RV001 曲刀竜パラサウル ===")
{
    // e1 + e2: 緑シンボルあり・ターン最初のアタック → 1ドロー＆回復。Lv2アタック中は地竜1体につきBP+2000
    const s = game("crv1-ok")
    advanceToPhase(s, "attack")
    const para = putSpirit(s, "p1", CRV1, 3) // Lv2・BP6000・地竜
    putSpirit(s, "p1", CHIRYU_1, 1) // 地竜2体目
    putSpirit(s, "p1", GREEN_1, 1) // 緑シンボル
    s.players.p1.hand = []
    assert(effectiveBp(s, "p1", para) === 6000, "アタック前はBP6000")
    assert(handleAction(s, "p1", { type: "attack", instanceId: para.instanceId }) === null, "最初のアタック")
    assert(s.players.p1.hand.length === 1, "アタック時1枚ドロー")
    assert(para.isRested === false, "連鎖[緑]＋最初のアタックで回復する")
    assert(effectiveBp(s, "p1", para) === 10000, "Lv2アタック中：地竜2体でBP6000+4000=10000")
    // バトル終了後、2回目のアタックでは回復しない
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2ライフ受け")
    assert(handleAction(s, "p1", { type: "attack", instanceId: para.instanceId }) === null, "2回目のアタック")
    assert(s.players.p1.hand.length === 2, "2回目も1枚ドロー")
    assert(para.isRested === true, "2回目のアタックなので回復しない")

    // 動かない場面: 緑シンボル無し・Lv1 では回復せずBP+も無し
    const s2 = game("crv1-no-green")
    advanceToPhase(s2, "attack")
    const para2 = putSpirit(s2, "p1", CRV1, 1) // Lv1・BP4000
    s2.players.p1.hand = []
    assert(handleAction(s2, "p1", { type: "attack", instanceId: para2.instanceId }) === null, "緑シンボル無しでアタック")
    assert(s2.players.p1.hand.length === 1, "1枚ドローは発揮")
    assert(para2.isRested === true, "緑シンボルが無いので回復しない")
    assert(effectiveBp(s2, "p1", para2) === 4000, "Lv1なのでBP+されない")
}

CARD_DB.delete(KISEKI_ID)

console.log("すべてのチェックに合格しました 🎉（part1852）")
