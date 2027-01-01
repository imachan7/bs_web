// smoke パート2420（BS52-t2 10枚・17面＋部品 F52B-3/6/7/8/9/10・notOnlyColor）
import {
    act,
    assert,
    checkNoBackFaceOffField,
    createGame,
    createInstance,
    getCard,
    placeBurst,
    putOnField,
    type CardInstance,
    type GameState,
    type PlayerId,
} from "./helpers"
import { addCount, countOf } from "../../server/src/logic/count"
import { applyDeclaredBursts } from "../../server/src/logic/keywords/burst"
import { attachBrave, detachBraveByEffect } from "../../server/src/logic/brave"
import { exhaustSpirit, refreshSpirit } from "../../server/src/logic/state/exhaust"
import { destroySpirit, removeCores } from "../../server/src/logic/removal"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { recordTimed, refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { effectiveBp, instanceSymbolCount, canPayGrandwalkerSkill } from "../../shared/rules"
import { effectiveCost } from "../../shared/cost"
import { validateActivateAbility, validateAttack } from "../../server/src/logic/RuleValidator"
import { coreProtectedBy, grandwalkerCoresProtected } from "../../shared/rules/coreGate"

const RED_VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・非起幻・BP1000）
const RED_C3 = "BS01-008" // リザードマン（赤・コスト3・非起幻）
const RED_KIGEN_C3 = "SD55-002" // 道化竜メルトドラゴン（赤・コスト3・起幻）
const BLUE_VANILLA = "BS03-071" // 戦闘獣ブルトップ（青・コスト0・非起幻）
const BLUE_NEXUS = "BS03-113" // 力奪う凱旋門（青・コスト3・ネクサス）
const RED_NEXUS_C3 = "BS01-098" // 燃えさかる戦場（赤・コスト3・軽減あり・非起幻）
const GREEN_VANILLA = "BS01-050" // ビートビートル（緑・コスト0・BP1000）
const KIGEN_WHITE_SPIRIT = "BS52-032" // 小氷姫クラーラ（白・コスト4・起幻）
const KIGEN_YELLOW_SPIRIT = "BS52-039" // ピュア・ペンタン（黄・コスト2・起幻）
const DOUMA_CARD = "BS08-X33" // 堕天使ミカファール（黄・導魔）
const RED_BLUE_SPIRIT = "BS49-067" // カイエンハイドラ（青+赤・コスト5）
const RED_WHITE_CARD = "BS05-X19" // 聖皇ジークフリーデン（赤+白）
const PURPLE_WHITE_CARD = "BS22-070" // 水銀海に浮かぶ工場島（白+紫）
const RED_ARMOR_SPIRIT = "BS02-040" // ロブスターク（白・装甲:赤）
const PURPLE_GREEN_ARMOR_SPIRIT = "BS02-045" // 装甲機竜ファーブニル（白・装甲:紫/緑）
const ZERO_SYM_SPIRIT = "CB10-013" // ユルセン（紫・シンボル0）
const RED_BRAVE = "BS10-065" // ヘッジボルグ（紫・コスト4・合体条件コスト4以上・シンボル紫）
const GW_APOLLO = "BS44-X07" // 創界神アポローン（シンボル神・神技あり）
const ULTIMATE_RED = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const HAKUSHO = "BS33-079" // 白晶防壁（白マジック・ライフ1ガード）
const WHITE_FIELD_MAGIC = "BS49-095" // ガーデニアフィールド（白フィールドマジック）
const RED_MAGIC = "BS01-118" // フレイムテンペスト（赤マジック）
const PURPLE_VANILLA = "BS01-029" // スカルピオーネ（紫・コスト1）

function setup(phase: GameState["phase"] = "attack", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("bs52t2", { p1: "P1", p2: "P2" }, { p1: { [RED_VANILLA]: 15 }, p2: { [RED_VANILLA]: 15 } })
    s.turn = 2
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.players.p1.deck = Array.from({ length: 15 }, () => RED_VANILLA)
    s.players.p2.deck = Array.from({ length: 15 }, () => RED_VANILLA)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    return s
}

function canActivate(s: GameState, pid: PlayerId, instanceId: string, effectId: string): boolean {
    return validateActivateAbility(s, pid, instanceId, effectId) === null
}

function dealEffectLife(s: GameState, attackerPid: PlayerId, count: number): void {
    resolveAction(s, attackerPid, null, { type: "lifeCrush", count, dest: "reserve" })
}

function dealAttackLife(s: GameState, attackerPid: PlayerId): void {
    const atk = putOnField(s, attackerPid, RED_VANILLA, 1)
    const defPid: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    act(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
    act(s, defPid, { type: "pass" })
    act(s, attackerPid, { type: "pass" })
    act(s, defPid, { type: "takeLife" })
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const gw = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(gw)
    refreshLevelAsOverrides(s)
    return gw
}

// =====================================================================
// 1. BS52-057 巨人少年アルヴァ / BS52-057_B 英雄巨人ガイア・タイタス（F52B-3・Q8237〜Q8239）
// =====================================================================
console.log("=== 1. BS52-057 / BS52-057_B ===")
{
    // 1a: アタック時に自身＋青ネクサスへ各1個コア増加、Lv2【強襲：1】で回復（Q8239）
    const s = setup("attack", "p1")
    const alva = putOnField(s, "p1", "BS52-057", 4) // Lv2
    const bNex = putOnField(s, "p1", BLUE_NEXUS, 0)
    // カウント4にして転醒は起こさずアタック時＋強襲のみ確認
    addCount(s, "p1", 4)
    act(s, "p1", { type: "attack", instanceId: alva.instanceId })
    assert(alva.cardId === "BS52-057", "カウント4では転醒しない")
    assert(alva.cores === 5, `アタック時で自身に+1コア（期待5, 実測${alva.cores}）`)
    assert(bNex.cores === 1, `アタック時で青ネクサスに+1コア（期待1, 実測${bNex.cores}）`)
    assert(bNex.isRested, "Lv2【強襲：1】でネクサスが疲労する")
    assert(!alva.isRested, "Lv2【強襲：1】で自身が回復する（Q8239）")

    // 1b: 転醒（カウント3以下）＋カウント+1＋転醒時（相手ライフ2以下でデッキ残り5枚まで破棄：F52B-3）
    const s2 = setup("attack", "p1")
    const alva2 = putOnField(s2, "p1", "BS52-057", 2)
    s2.players.p2.life = 2
    s2.players.p2.deck = Array.from({ length: 12 }, () => RED_VANILLA)
    s2.interactiveTargets = false
    act(s2, "p1", { type: "attack", instanceId: alva2.instanceId })
    assert(alva2.cardId === "BS52-057_B", "カウント3以下でアタック時に転醒する（Q8237・Q8238）")
    assert(countOf(s2, "p1") === 1, "転醒でカウント+1される")
    assert(s2.players.p2.deck.length === 5, `F52B-3：相手ライフ2以下でデッキ残り5枚になるよう破棄（期待5, 実測${s2.players.p2.deck.length}）`)
    checkNoBackFaceOffField(s2)

    // 1c: 相手デッキすでに5枚以下なら0枚破棄
    const s3 = setup("attack", "p1")
    const alva3 = putOnField(s3, "p1", "BS52-057", 2)
    s3.players.p2.life = 2
    s3.players.p2.deck = Array.from({ length: 4 }, () => RED_VANILLA)
    act(s3, "p1", { type: "attack", instanceId: alva3.instanceId })
    assert(alva3.cardId === "BS52-057_B", "転醒する")
    assert(s3.players.p2.deck.length === 4, "デッキ5枚以下なら破棄しない")

    // 1d: 相手ライフ3以上ではデッキ破棄しない
    const s4 = setup("attack", "p1")
    const alva4 = putOnField(s4, "p1", "BS52-057", 2)
    s4.players.p2.life = 3
    s4.players.p2.deck = Array.from({ length: 10 }, () => RED_VANILLA)
    act(s4, "p1", { type: "attack", instanceId: alva4.instanceId })
    assert(alva4.cardId === "BS52-057_B", "転醒する")
    assert(s4.players.p2.deck.length === 10, "相手ライフ3以上では破棄しない")
}

// =====================================================================
// 2. BS52-059 フォッシル・ゴレム（Q8246・Q8247）
// =====================================================================
console.log("=== 2. BS52-059 ===")
{
    // 2a: カウント1→2でバースト条件無視発動→トラッシュの青ネクサス配置→相手2体疲労→自身召喚（Q8246・Q8247）
    const s = setup("attack", "p1")
    placeBurst(s, "p1", "BS52-059")
    s.players.p1.trashCards.push(BLUE_NEXUS)
    const opp1 = putOnField(s, "p2", RED_VANILLA, 1)
    const opp2 = putOnField(s, "p2", RED_VANILLA, 1)
    addCount(s, "p1", 1)
    assert(s.players.p1.burst === "BS52-059", "カウント0→1ではバースト条件無視で発動しない")
    addCount(s, "p1", 1)
    applyDeclaredBursts(s)
    assert(s.players.p1.burst === null, "カウント1→2でバースト発動（Q8247）")
    assert(s.players.p1.field.nexuses.some((n) => n.cardId === BLUE_NEXUS), "トラッシュの青ネクサスを無償配置")
    assert(opp1.isRested && opp2.isRested, "配置できたので相手スピリット2体が疲労する")
    const fossil = s.players.p1.field.spirits.find((sp) => sp.cardId === "BS52-059")
    assert(fossil !== undefined, "バースト効果発揮後に自身を無償召喚")

    // 2b: トラッシュに青ネクサスが無いとき相手は疲労せず自身のみ召喚
    const s2 = setup("attack", "p1")
    placeBurst(s2, "p1", "BS52-059")
    const opp3 = putOnField(s2, "p2", RED_VANILLA, 1)
    addCount(s2, "p1", 2)
    applyDeclaredBursts(s2)
    assert(s2.players.p1.burst === null, "バースト発動")
    assert(!opp3.isRested, "青ネクサス配置不成立のため相手は疲労しない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === "BS52-059"), "自身は召喚される")

    // 2c: Lv2ブロック時ターン1回回復／Lv1は回復しない
    const s3 = setup("attack", "p2")
    const atk1 = putOnField(s3, "p2", RED_VANILLA, 1)
    const atk2 = putOnField(s3, "p2", RED_VANILLA, 1)
    const fLv2 = putOnField(s3, "p1", "BS52-059", 2) // Lv2
    act(s3, "p2", { type: "attack", instanceId: atk1.instanceId })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "block", instanceId: fLv2.instanceId })
    assert(!fLv2.isRested, "Lv2ブロック時に回復する")
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "pass" })
    // 2回目のブロックでは回復しない
    act(s3, "p2", { type: "attack", instanceId: atk2.instanceId })
    act(s3, "p1", { type: "pass" })
    act(s3, "p2", { type: "pass" })
    act(s3, "p1", { type: "block", instanceId: fLv2.instanceId })
    assert(fLv2.isRested, "同ターン2回目のブロック時は回復しない")
}

// =====================================================================
// 3. BS52-060 決闘者たちの戦場 / BS52-060_B 燃え盛るドラグノ決闘者（F52B-6・Q23060〜Q23065）
// =====================================================================
console.log("=== 3. BS52-060 / BS52-060_B ===")
{
    // 3a: 表 Lv1 自分アタックステップ：起幻赤BP+3000・コスト3以上起幻赤の指定アタック（Q23062）
    const s = setup("attack", "p1")
    const nex = putOnField(s, "p1", "BS52-060", 0)
    const redKigen = putOnField(s, "p1", RED_KIGEN_C3, 1) // コスト3・起幻・赤・BP3000
    const redNonKigen = putOnField(s, "p1", RED_VANILLA, 1) // 非起幻・BP1000
    const oppRested = putOnField(s, "p2", RED_VANILLA, 1)
    exhaustSpirit(s, "p2", oppRested, { kind: "declaration", actorPid: "p2" })
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", redKigen) === 6000, `起幻赤BP+3000（期待6000, 実測${effectiveBp(s, "p1", redKigen)}）`)
    assert(effectiveBp(s, "p1", redNonKigen) === 1000, "非起幻赤はBP上昇しない")
    assert(validateAttack(s, "p1", redKigen.instanceId, oppRested.instanceId) === null, "コスト3以上起幻赤は疲労状態の相手スピリットを指定アタックできる（Q23062）")
    assert(validateAttack(s, "p1", redNonKigen.instanceId, oppRested.instanceId) !== null, "非起幻赤は指定アタックできない")

    // 3b: 赤スピリットで相手スピリット破壊時に転醒＋コア1個置いて維持＋カウント+1→裏BP+5000へ切替（Q23060・Q23061）
    destroySpirit(s, "p2", oppRested.instanceId, "destroy", { sourceType: "spirit", sourcePid: "p1", sourceInstanceId: redKigen.instanceId })
    assert(nex.cardId === "BS52-060_B", "赤スピリットによる相手破壊で転醒する（Q23060・Q23061）")
    assert(nex.cores >= 1, "リザーブからコア1個を置いてLv1維持")
    assert(countOf(s, "p1") === 1, "カウント+1")
    assert(effectiveBp(s, "p1", redKigen) === 8000, `裏面BP+5000（期待8000, 実測${effectiveBp(s, "p1", redKigen)}）`)

    // 3c: F52B-6：裏面フラッシュ『自分のアタックステップ』でフィールド以外で効果発揮中の相手白マジック（白晶防壁）を無効化（Q23063〜Q23065）
    const s2 = setup("attack", "p1")
    const back = putOnField(s2, "p1", "BS52-060_B", 1)
    const atk = putOnField(s2, "p1", RED_KIGEN_C3, 1)
    // 相手が白晶防壁（BS33-079）を使用してライフ1ガードが発揮中
    recordTimed(s2, {
        content: [{ type: "playerRule", rule: { type: "lifeGuard", max: 1, per: "turnTotal", from: "attack" } }],
        target: { kind: "player", pid: "p2" },
        until: "turn",
        ownerPid: "p2",
        sourceCardId: HAKUSHO,
        sourceType: "magic",
        sourceColors: ["white"],
    })
    s2.players.p2.trashCards.push(HAKUSHO)
    // 相手のフィールドに置かれている白マジック（フィールドなので対象外）
    const fieldMagic = createInstance(WHITE_FIELD_MAGIC, s2.turn, 0)
    s2.players.p2.field.magics.push(fieldMagic)
    recordTimed(s2, {
        content: [{ type: "bp", amount: 1000 }],
        target: { kind: "player", pid: "p2" },
        until: "game",
        ownerPid: "p2",
        sourceCardId: WHITE_FIELD_MAGIC,
        sourceInstanceId: fieldMagic.instanceId,
        sourceType: "magic",
        sourceColors: ["white"],
    })
    // 相手の赤マジック（白ではないので対象外）
    recordTimed(s2, {
        content: [{ type: "bp", amount: 1000 }],
        target: { kind: "player", pid: "p2" },
        until: "turn",
        ownerPid: "p2",
        sourceCardId: RED_MAGIC,
        sourceType: "magic",
        sourceColors: ["red"],
    })
    assert(s2.timedEffects.some((r) => r.sourceCardId === HAKUSHO), "白晶防壁の効果が発揮中")
    act(s2, "p1", { type: "attack", instanceId: atk.instanceId })
    act(s2, "p2", { type: "pass" })
    // 対話モードでも白晶防壁のみ候補なので起動して無効化される
    act(s2, "p1", { type: "activateAbility", instanceId: back.instanceId, effectId: "BS52-060_B-e2" })
    assert(!s2.timedEffects.some((r) => r.sourceCardId === HAKUSHO), "F52B-6：相手の白マジック（白晶防壁）の効果が無効化された（Q23063・Q23065）")
    assert(s2.players.p2.trashCards.includes(HAKUSHO), "無効化してもカード自体はトラッシュに残る（Q23064）")
    assert(s2.timedEffects.some((r) => r.sourceCardId === WHITE_FIELD_MAGIC), "フィールドの白マジックは無効化されない")
    assert(s2.timedEffects.some((r) => r.sourceCardId === RED_MAGIC), "白以外のマジックは無効化されない")
    assert(!canActivate(s2, "p1", back.instanceId, "BS52-060_B-e2"), "ターン1回なので2回目は使えない")

    // 相手アタックステップでは使えない
    const s3 = setup("attack", "p2")
    const back3 = putOnField(s3, "p1", "BS52-060_B", 1)
    assert(!canActivate(s3, "p1", back3.instanceId, "BS52-060_B-e2"), "相手アタックステップでは起動できない")
}

// =====================================================================
// 4. BS52-061 魔界の決戦場 / BS52-061_B 千槍将軍デスバゼラード（Q23066〜Q23068）
// =====================================================================
console.log("=== 4. BS52-061 / BS52-061_B ===")
{
    // 4a: お互いのアタックステップで相手スピリット疲労時に1ドロー／メインステップではドローしない
    const s = setup("main", "p1")
    putOnField(s, "p1", "BS52-061", 0)
    const opp = putOnField(s, "p2", RED_VANILLA, 2)
    const h0 = s.players.p1.hand.length
    exhaustSpirit(s, "p2", opp, { kind: "declaration", actorPid: "p2" })
    assert(s.players.p1.hand.length === h0, "メインステップでは疲労時ドローしない")
    refreshSpirit(s, "p2", opp)
    s.phase = "attack"
    exhaustSpirit(s, "p2", opp, { kind: "declaration", actorPid: "p2" })
    assert(s.players.p1.hand.length === h0 + 1, "アタックステップで相手疲労時に1ドロー")

    // 4b: 相手が自分のスピリットを消滅させたときでも転醒できる（Q23068）→転醒時コア3個をリザーブへ
    const s2 = setup("attack", "p2")
    const makai = putOnField(s2, "p1", "BS52-061", 0)
    const oppVan = putOnField(s2, "p2", RED_VANILLA, 1)
    const oppKeep = putOnField(s2, "p2", RED_C3, 4)
    removeCores(s2, "p2", oppVan, 1, { kind: "ownMove", actorPid: "p2" }) // 相手自身による消滅
    assert(makai.cardId === "BS52-061_B", "相手自身による相手スピリット消滅でも転醒する（Q23066〜Q23068）")
    assert(countOf(s2, "p1") === 1, "カウント+1")
    assert(oppKeep.cores === 1, `転醒時で相手スピリットからコア3個除去（期待1, 実測${oppKeep.cores}）`)

    // 4c: 裏面Lv2アタック時：1ドロー→自分のカウント1につき疲労相手1体破壊
    const s3 = setup("attack", "p1")
    const des = putOnField(s3, "p1", "BS52-061_B", 3) // Lv2
    addCount(s3, "p1", 2)
    const r1 = putOnField(s3, "p2", RED_VANILLA, 1)
    const r2 = putOnField(s3, "p2", RED_VANILLA, 1)
    const fresh = putOnField(s3, "p2", RED_VANILLA, 1)
    exhaustSpirit(s3, "p2", r1, { kind: "declaration", actorPid: "p2" })
    exhaustSpirit(s3, "p2", r2, { kind: "declaration", actorPid: "p2" })
    const hb = s3.players.p1.hand.length
    act(s3, "p1", { type: "attack", instanceId: des.instanceId })
    assert(s3.players.p1.hand.length === hb + 1, "Lv2アタック時で1ドロー")
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p2.field.spirits[0]!.instanceId === fresh.instanceId, "カウント2で疲労相手2体破壊・回復相手は残る")
}

// =====================================================================
// 5. BS52-062 命の果実 -原種- / BS52-062_B 命の果実の精ドライアッド（F52B-7・Q23069〜Q23075）
// =====================================================================
console.log("=== 5. BS52-062 / BS52-062_B ===")
{
    // 5a: 表 Lv1 相手アタックステップ：相手効果ライフ減少不可＋アタック減少で1ドロー
    const s = setup("attack", "p2")
    const fruit = putOnField(s, "p1", "BS52-062", 0)
    // カウント4にして転醒させずに表の効果を検証
    addCount(s, "p1", 4)
    const lifeBefore = s.players.p1.life
    dealEffectLife(s, "p2", 1)
    assert(s.players.p1.life === lifeBefore, "相手アタックステップ中、相手の効果でライフが減らない")
    const handBefore = s.players.p1.hand.length
    dealAttackLife(s, "p2")
    assert(s.players.p1.life === lifeBefore - 1, "アタックによるライフ減少は通る")
    assert(s.players.p1.hand.length === handBefore + 1, "相手によるライフ減少で1ドロー")
    assert(fruit.cardId === "BS52-062", "カウント4では転醒しない")

    // 5b: 相手スピリットのアタックによる疲労で転醒（Q23071）＋ボイドコア1個配置（元コア0でも維持）
    const s2 = setup("attack", "p2")
    const fruit2 = putOnField(s2, "p1", "BS52-062", 0)
    const oppAtk = putOnField(s2, "p2", RED_VANILLA, 1)
    act(s2, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    assert(fruit2.cardId === "BS52-062_B", "相手スピリットのアタック疲労で転醒する（Q23069〜Q23071）")
    assert(fruit2.cores === 1, "ボイドからコア1個置かれて元コア0でも維持")
    assert(countOf(s2, "p1") === 1, "カウント+1")

    // 5c: F52B-7：裏面 Lv1-2 自分緑スピリットアタック中、相手スピリット/創界神のソウルコア以外のコア移動不可（Q23072〜Q23075）
    const s3 = setup("attack", "p1")
    const dryad = putOnField(s3, "p1", "BS52-062_B", 3) // Lv2・緑
    const oppSp = putOnField(s3, "p2", RED_VANILLA, 3)
    s3.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    oppSp.soulCoreOn = true
    const oppGw = putGw(s3, "p2", GW_APOLLO, 4)
    const oppUlt = putOnField(s3, "p2", ULTIMATE_RED, 3)
    // アタック前は保護されていない
    assert(!coreProtectedBy(s3, { ownerPid: "p2", target: oppSp, amount: 1, cause: "cost", actorPid: "p2" }), "アタック前は相手スピリットコア移動可")
    assert(!grandwalkerCoresProtected(s3, "p2", oppGw, "p2", "effect"), "アタック前は相手創界神コア移動可")

    // 緑スピリットでアタック開始
    act(s3, "p1", { type: "attack", instanceId: dryad.instanceId })
    assert(coreProtectedBy(s3, { ownerPid: "p2", target: oppSp, amount: 1, cause: "cost", actorPid: "p2" }), "F52B-7：緑アタック中、相手スピリットの通常コアはコスト支払い不可（Q23072）")
    assert(!coreProtectedBy(s3, { ownerPid: "p2", target: oppSp, amount: 1, cause: "cost", actorPid: "p2", soulMode: "soulOnly" }), "F52B-7：[ソウルコア]は移動できる（Q23073）")
    assert(grandwalkerCoresProtected(s3, "p2", oppGw, "p2", "effect"), "F52B-7：相手創界神の通常コア移動不可（Q23074）")
    assert(!canPayGrandwalkerSkill(s3, "p2", oppGw, 2), "F52B-7：相手創界神の【神技】が発揮できない（Q23074）")
    assert(!coreProtectedBy(s3, { ownerPid: "p2", target: oppUlt, amount: 1, cause: "cost", actorPid: "p2" }), "F52B-7：アルティメットは対象外")

    // Q23075：場を離れるときは通常どおりコアがリザーブへ移動する
    const p2ResBefore = s3.players.p2.reserve
    destroySpirit(s3, "p2", oppSp.instanceId)
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "相手スピリットが破壊される")
    assert(s3.players.p2.reserve === p2ResBefore + 3, "Q23075：場を離れるときはコアが通常どおりリザーブへ移る")

    // 5d: 裏面 Lv2 自分緑スピリットがBP比べで相手スピリットだけ破壊→相手ライフ1個リザーブへ
    const s4 = setup("attack", "p1")
    const dryad4 = putOnField(s4, "p1", "BS52-062_B", 3) // Lv2 BP10000
    const oppWeak = putOnField(s4, "p2", RED_VANILLA, 1) // BP1000
    const oppLifeBefore = s4.players.p2.life
    act(s4, "p1", { type: "attack", instanceId: dryad4.instanceId })
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "pass" })
    act(s4, "p2", { type: "block", instanceId: oppWeak.instanceId })
    act(s4, "p2", { type: "pass" })
    act(s4, "p1", { type: "pass" })
    assert(s4.players.p2.life === oppLifeBefore - 1, "Lv2：緑スピリットがBP比べ勝利で相手ライフ-1")
}

// =====================================================================
// 6. BS52-063 千年雪の裂け目 / BS52-063_B 尖塔大亀サウザンタイマイ（Q23076・Q23077）
// =====================================================================
console.log("=== 6. BS52-063 / BS52-063_B ===")
{
    // 6a: 表 自分の起幻・白スピリットが効果で回復したとき転醒→転醒時デッキ上2枚オープンし起幻白スピリット無償召喚
    const s = setup("main", "p1")
    const snow = putOnField(s, "p1", "BS52-063", 0)
    const wSp = putOnField(s, "p1", KIGEN_WHITE_SPIRIT, 1)
    exhaustSpirit(s, "p1", wSp, { kind: "declaration", actorPid: "p1" })
    s.players.p1.deck = [KIGEN_WHITE_SPIRIT, RED_VANILLA, RED_VANILLA]
    refreshSpirit(s, "p1", wSp, "magic") // 効果による回復
    assert(snow.cardId === "BS52-063_B", "起幻・白スピリットの効果回復で転醒する（Q23076・Q23077）")
    assert(countOf(s, "p1") === 1, "カウント+1")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === KIGEN_WHITE_SPIRIT).length === 2, "転醒時オープンから起幻白スピリットを無償召喚")

    // 6b: 表 自分アタックステップ開始時〔重複不可〕：2枚並んでも1回だけ発動
    const s2 = setup("main", "p1")
    putOnField(s2, "p1", "BS52-063", 0)
    putOnField(s2, "p1", "BS52-063", 0)
    const opp1 = putOnField(s2, "p2", RED_VANILLA, 1)
    const opp2 = putOnField(s2, "p2", RED_VANILLA, 1)
    act(s2, "p1", { type: "nextPhase" }) // main -> attack
    assert(s2.players.p2.field.spirits.length === 1, `〔重複不可〕2枚あっても相手スピリット1体だけバウンス（残${s2.players.p2.field.spirits.length}）`)
    assert(opp1 !== undefined && opp2 !== undefined, "確認用")

    // 6c: 裏面 Lv2 アタック時：相手のスピリット/ネクサス1つをデッキ下へ（創界神は対象外）
    const s3 = setup("attack", "p1")
    const turtle = putOnField(s3, "p1", "BS52-063_B", 2) // Lv2
    const oppNex = putOnField(s3, "p2", BLUE_NEXUS, 0)
    const oppGw = putGw(s3, "p2", GW_APOLLO, 2)
    act(s3, "p1", { type: "attack", instanceId: turtle.instanceId })
    assert(!s3.players.p2.field.nexuses.some((n) => n.instanceId === oppNex.instanceId), "Lv2アタック時で相手通常ネクサスをデッキ下へ戻す")
    assert(s3.players.p2.field.grandwalkers.some((g) => g.instanceId === oppGw.instanceId), "相手の創界神ネクサスは戻されない")
}

// =====================================================================
// 7. BS52-064 デメテールの魔導神殿 / BS52-064_B ドルイドの巫女ジェニファ（F52B-8・F52B-9・Q23078〜Q23085）
// =====================================================================
console.log("=== 7. BS52-064 / BS52-064_B ===")
{
    // 7a: F52B-8：表 Lv1 お互いのメインステップ：起幻を持たないコスト3以下のスピリット/ネクサスは軽減不可・起幻ありは軽減可・アタックステップは可
    const s = setup("main", "p1")
    putOnField(s, "p1", "BS52-064", 0)
    // 赤シンボル2つを場に用意
    putOnField(s, "p1", RED_VANILLA, 1)
    putOnField(s, "p1", RED_VANILLA, 1)
    // 非起幻コスト3スピリット（BS01-008：コスト3・赤軽減2）→メイン中は軽減不可でコスト3
    assert(effectiveCost(s, "p1", getCard(RED_C3)) === 3, `F52B-8：非起幻コスト3スピリットは軽減不可（期待3, 実測${effectiveCost(s, "p1", getCard(RED_C3))}）`)
    // 非起幻コスト3ネクサス（BS01-098：コスト3・赤軽減2）→メイン中は軽減不可でコスト3
    assert(effectiveCost(s, "p1", getCard(RED_NEXUS_C3)) === 3, `F52B-8：非起幻コスト3ネクサスは軽減不可（期待3, 実測${effectiveCost(s, "p1", getCard(RED_NEXUS_C3))}）`)
    // 起幻コスト3スピリット（SD55-002：コスト3・赤軽減2）→軽減可でコスト1
    assert(effectiveCost(s, "p1", getCard(RED_KIGEN_C3)) === 1, `F52B-8：起幻コスト3スピリットは軽減可（期待1, 実測${effectiveCost(s, "p1", getCard(RED_KIGEN_C3))}）`)
    // アタックステップでは制限なし
    s.phase = "attack"
    assert(effectiveCost(s, "p1", getCard(RED_C3)) === 2, "アタックステップでは非起幻コスト3も軽減可（コスト3-軽減1=2）")

    // 7b: 表 転醒：自分のトラッシュに起幻・黄のカードが増えたとき（破壊・破棄含む：Q23078〜Q23080）
    const s2 = setup("main", "p1")
    const temple = putOnField(s2, "p1", "BS52-064", 0)
    const yKigen = putOnField(s2, "p1", KIGEN_YELLOW_SPIRIT, 1)
    destroySpirit(s2, "p1", yKigen.instanceId)
    assert(temple.cardId === "BS52-064_B", "起幻・黄カードがトラッシュに増えて転醒する（Q23078〜Q23080）")
    assert(countOf(s2, "p1") === 1, "カウント+1")

    // 7c: F52B-9：裏面フラッシュ『相手のアタックステップ』導魔手札1枚破棄→相手スピリット/創界神のシンボル1つを-1（Q23081〜Q23084）
    const s3 = setup("attack", "p2")
    const jennifer = putOnField(s3, "p1", "BS52-064_B", 2) // Lv2
    s3.players.p1.hand.push(DOUMA_CARD)
    const oppHost = putOnField(s3, "p2", "BS01-012", 1) // コスト4・赤シンボル1
    const oppBrave = createInstance(RED_BRAVE, s3.turn, 0) // 赤シンボル1
    attachBrave(s3, "p2", oppHost, oppBrave)
    const oppZero = putOnField(s3, "p2", ZERO_SYM_SPIRIT, 1) // シンボル0（Q23083：選べない）
    const oppGw = putGw(s3, "p2", GW_APOLLO, 2) // 神シンボル1
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(oppHost) === 2, "合体スピリットはシンボル2")
    assert(instanceSymbolCount(oppZero) === 0, "シンボル0スピリット確認")
    assert(instanceSymbolCount(oppGw) === 1, "創界神はシンボル1")

    // 対話モードで2段階選択（対象選択→シンボル選択）＋sourceCardId/effectDefId 検証
    act(s3, "p2", { type: "attack", instanceId: oppHost.instanceId })
    s3.interactiveTargets = true
    act(s3, "p1", { type: "activateAbility", instanceId: jennifer.instanceId, effectId: "BS52-064_B-e1" })
    // 起動コスト（導魔手札1枚破棄）で選択待ちが立った場合は先に解決する
    if (s3.pendingChoice !== null && s3.pendingChoice.kind === "card") {
        const firstIdx = s3.pendingChoice.cardIndices?.[0]
        assert(firstIdx !== undefined, "導魔手札の候補が存在する")
        if (firstIdx === undefined) throw new Error("導魔手札の候補が無い")
        act(s3, "p1", { type: "resolveChoice", cardIndex: firstIdx })
    }
    const c1 = s3.pendingChoice
    assert(c1 !== null && c1.kind === "target", "F52B-9：対象選択待ちが立つ（Q23081）")
    if (c1 === null || c1.kind !== "target") throw new Error("対象選択待ちが立たなかった")
    assert(c1.sourceCardId === "BS52-064_B", `sourceCardId が載っている（実測${c1.sourceCardId}）`)
    assert(c1.effectDefId === "BS52-064_B-e1", `effectDefId が載っている（実測${c1.effectDefId}）`)
    assert(!c1.candidates.includes(oppZero.instanceId), "Q23083：シンボル0のスピリットは候補に入らない")
    assert(c1.candidates.includes(oppHost.instanceId) && c1.candidates.includes(oppGw.instanceId), "スピリットと創界神が候補に入る")
    // 合体スピリットを選択
    act(s3, "p1", { type: "resolveChoice", instanceId: oppHost.instanceId })
    const c2 = s3.pendingChoice
    assert(c2 !== null && c2.kind === "option", "F52B-9：複数シンボルのうちどれを-1するか選択待ちが立つ（Q23081）")
    if (c2 === null || c2.kind !== "option") throw new Error("シンボル選択待ちが立たなかった")
    assert(c2.sourceCardId === "BS52-064_B" && c2.effectDefId === "BS52-064_B-e1", "2段目選択にも sourceCardId/effectDefId が載る")
    const c2Opts = c2.options
    assert(c2Opts !== undefined, "選択肢一覧がある")
    if (c2Opts === undefined) throw new Error("選択肢一覧が無い")
    const braveOpt = c2Opts.find((o) => o.includes("ブレイヴ"))
    assert(braveOpt !== undefined, "ブレイヴのシンボル選択肢がある")
    if (braveOpt === undefined) throw new Error("ブレイヴのシンボル選択肢が無い")
    // ブレイヴのシンボルを選んで-1する
    act(s3, "p1", { type: "resolveChoice", option: braveOpt })
    assert(s3.pendingChoice === null, "選択完了")
    assert(instanceSymbolCount(oppHost) === 1, "Q23081：合体スピリットのシンボルが2→1になった")

    // Q23082：固定効果ではないので後からシンボル追加されると増える
    recordTimed(s3, {
        content: [{ type: "symbolAdd", color: "red", count: 1 }],
        target: { kind: "instance", instanceId: oppHost.instanceId },
        until: "turn",
        ownerPid: "p2",
    })
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(oppHost) === 2, `Q23082：後から追加されたシンボルは増える（1→2, 実測${instanceSymbolCount(oppHost)}）`)

    // Q23084：ブレイヴを分離すると、ブレイヴのシンボルは元に戻り、ホストの他のシンボルは減らない
    detachBraveByEffect(s3, "p2", oppHost, oppBrave)
    refreshLevelAsOverrides(s3)
    assert(instanceSymbolCount(oppBrave) === 1, "Q23084：分離したブレイヴのシンボルは1に戻る")
    assert(instanceSymbolCount(oppHost) === 2, "Q23084：ホスト側の元シンボル＋追加シンボルは減らない（2のまま）")

    // Q23083：シンボル0の相手しかいないときは起動できない
    const s3Zero = setup("attack", "p2")
    const jenZero = putOnField(s3Zero, "p1", "BS52-064_B", 1)
    s3Zero.players.p1.hand.push(DOUMA_CARD)
    putOnField(s3Zero, "p2", ZERO_SYM_SPIRIT, 1)
    assert(!canActivate(s3Zero, "p1", jenZero.instanceId, "BS52-064_B-e1"), "Q23083：シンボル0の相手しかいないときは起動不可")

    // 7d: 裏面 Lv2 相手効果場離れ時に手札1枚破棄で疲労残存／消滅時は残れない（Q23085）
    const s4 = setup("main", "p2")
    const jen4 = putOnField(s4, "p1", "BS52-064_B", 2) // Lv2
    s4.players.p1.hand = [RED_VANILLA]
    destroySpirit(s4, "p1", jen4.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
    assert(s4.players.p1.field.spirits.some((x) => x.instanceId === jen4.instanceId), "Lv2相手効果破壊時に手札1枚破棄して残る（Q23085）")
    assert(jen4.isRested, "疲労状態で残る")
    assert(s4.players.p1.hand.length === 0, "手札1枚が破棄された")

    // 消滅時はLv1維持コアが無いため手札があっても残れず破棄もしない（Q23085）
    s4.players.p1.hand = [RED_VANILLA]
    removeCores(s4, "p1", jen4, jen4.cores, { kind: "effect", actorPid: "p2", sourceType: "magic", sourceColors: ["purple"], sourceInstanceId: undefined, sourceCardId: undefined, extraSourceTypes: undefined, scope: "targeted" })
    assert(!s4.players.p1.field.spirits.some((x) => x.instanceId === jen4.instanceId), "Q23085：消滅時は残れない")
    assert(s4.players.p1.hand.length === 1, "Q23085：消滅時は手札を破棄しない")
}

// =====================================================================
// 8. BS52-065 大海門 / BS52-065_B 海門機兵オーシャンゲート・ゴレム（notOnlyColor・Q23086〜Q23090）
// =====================================================================
console.log("=== 8. BS52-065 / BS52-065_B ===")
{
    // 8a: notOnlyColor:"blue"：赤単色・赤+青多色（Q23089）・耐性持ち赤（Q23088）はリザーブ1個必要、青単色は不要、2枚重複不可
    const s = setup("attack", "p2")
    putOnField(s, "p1", "BS52-065", 0)
    putOnField(s, "p1", "BS52-065", 0) // 2枚でも〔重複不可〕で1個のみ
    const redSp = putOnField(s, "p2", RED_VANILLA, 1)
    const redBlueSp = putOnField(s, "p2", RED_BLUE_SPIRIT, 1) // 青+赤多色（Q23089）
    const blueSp = putOnField(s, "p2", BLUE_VANILLA, 1) // 青1色
    const immuneRed = putOnField(s, "p2", RED_VANILLA, 1)
    recordTimed(s, { content: [{ type: "immune" }], target: { kind: "instance", instanceId: immuneRed.instanceId }, until: "turn", ownerPid: "p2" })

    // リザーブ0のとき：赤単・青赤多色・耐性赤はアタック不可、青単はアタック可
    s.players.p2.reserve = 0
    assert(validateAttack(s, "p2", redSp.instanceId) !== null, "リザーブ0で赤単色はアタック不可")
    assert(validateAttack(s, "p2", redBlueSp.instanceId) !== null, "Q23089：リザーブ0で青+赤多色もアタック不可")
    assert(validateAttack(s, "p2", immuneRed.instanceId) !== null, "Q23088：効果を受けない赤スピリットでもリザーブ0ならアタック不可")
    const blueReason = validateAttack(s, "p2", blueSp.instanceId)
    assert(blueReason === null, `青1色はリザーブ0でもアタック可（実測: ${blueReason}）`)

    // リザーブ2で青+赤多色がアタック→大海門2枚でも1個のみトラッシュへ
    s.players.p2.reserve = 2
    s.players.p2.trashCores = 0
    act(s, "p2", { type: "attack", instanceId: redBlueSp.instanceId })
    assert(s.players.p2.reserve === 1 && s.players.p2.trashCores === 1, "Q23089＋重複不可：青+赤多色アタックでリザーブ1個のみトラッシュへ")

    // 8b: ライフ減少で転醒（Q23086・Q23087）→転醒時ブレイヴコスト無視でコスト合計6まで破壊
    const s2 = setup("attack", "p1")
    const gate = putOnField(s2, "p1", "BS52-065", 0)
    const oppA = putOnField(s2, "p2", "BS01-012", 1) // 本体コスト4＋ブレイヴコスト5＝合体9、本体4
    attachBrave(s2, "p2", oppA, createInstance(RED_BRAVE, s2.turn, 0))
    const oppB = putOnField(s2, "p2", RED_VANILLA, 1) // 本体コスト0 → 合計4 <= 6
    dealAttackLife(s2, "p1")
    assert(gate.cardId === "BS52-065_B", "ライフ減少で転醒する（Q23086・Q23087）")
    assert(countOf(s2, "p1") === 1, "カウント+1")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppA.instanceId || x.instanceId === oppB.instanceId), `転醒時：ブレイヴのコストを無視して本体コスト合計6以下の2体を破壊（残: ${s2.players.p2.field.spirits.map((x) => x.cardId).join(",")}）`)
}

// =====================================================================
// 9. BS52-067 ペネトレイトフレイム / BS52-069 デスタメント（F52B-10・Q25693・Q25695）
// =====================================================================
console.log("=== 9. BS52-067 / BS52-069 ===")
{
    // 9a: F52B-10（BS52-067）：トラッシュに赤+白多色のみでは無償使用不可／赤1色があれば無償使用可
    const s = setup("attack", "p2")
    s.players.p1.hand = ["BS52-067"]
    s.players.p1.trashCards = [RED_WHITE_CARD] // 多色のみ
    const opp1 = putOnField(s, "p2", RED_VANILLA, 1)
    dealAttackLife(s, "p2")
    assert(s.players.p1.hand.includes("BS52-067"), "F52B-10：トラッシュが赤+白多色のみではBS52-067を無償使用できない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "相手スピリットは無傷")

    // 赤1色をトラッシュへ追加→無償使用＋カウント1以上で赤装甲貫通（Q25693）
    const s2 = setup("attack", "p2")
    s2.players.p1.hand = ["BS52-067"]
    s2.players.p1.trashCards = [RED_VANILLA] // 赤1色
    addCount(s2, "p1", 1)
    const oppRedArmor = putOnField(s2, "p2", RED_ARMOR_SPIRIT, 2) // 装甲:赤・BP3000
    const oppExtra = putOnField(s2, "p2", RED_KIGEN_C3, 1) // BP3000（合計6000 <= 12000 なので同時に破壊）
    dealAttackLife(s2, "p2")
    assert(!s2.players.p1.hand.includes("BS52-067"), "F52B-10：トラッシュに赤1色ありでBS52-067を無償使用")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppRedArmor.instanceId), "Q25693：カウント1以上で装甲:赤を貫通して破壊")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === oppExtra.instanceId), "BS52-067：BP合計12000まで複数体を破壊")

    // カウント0では装甲:赤に防がれる
    const s2b = setup("attack", "p2")
    s2b.players.p1.hand = ["BS52-067"]
    s2b.players.p1.trashCards = [RED_VANILLA]
    const oppRedArmor2 = putOnField(s2b, "p2", RED_ARMOR_SPIRIT, 2)
    dealAttackLife(s2b, "p2")
    assert(s2b.players.p2.field.spirits.some((x) => x.instanceId === oppRedArmor2.instanceId), "カウント0では装甲:赤に防がれる")

    // 9b: F52B-10（BS52-069）：トラッシュに紫+白多色のみでは無償使用不可／紫1色あり＋カウント1以上で紫装甲貫通破壊（Q25695）
    const s3 = setup("attack", "p2")
    s3.players.p1.hand = ["BS52-069"]
    s3.players.p1.trashCards = [PURPLE_WHITE_CARD] // 多色のみ
    const opp3Core = putOnField(s3, "p2", PURPLE_GREEN_ARMOR_SPIRIT, 3) // コア3個・装甲:紫
    dealAttackLife(s3, "p2")
    assert(s3.players.p1.hand.includes("BS52-069"), "F52B-10：トラッシュが紫+白多色のみではBS52-069を無償使用できない")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === opp3Core.instanceId), "相手スピリットは無傷")

    const s4 = setup("attack", "p2")
    s4.players.p1.hand = ["BS52-069"]
    s4.players.p1.trashCards = [PURPLE_VANILLA] // 紫1色
    addCount(s4, "p1", 1)
    const opp3Core2 = putOnField(s4, "p2", PURPLE_GREEN_ARMOR_SPIRIT, 3) // コア3個・装甲:紫
    const opp2Core = putOnField(s4, "p2", RED_VANILLA, 2) // コア2個（対象外）
    dealAttackLife(s4, "p2")
    assert(!s4.players.p1.hand.includes("BS52-069"), "F52B-10：トラッシュに紫1色ありでBS52-069を無償使用")
    assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === opp3Core2.instanceId), "Q25695：カウント1以上で装甲:紫を貫通してコア3個以上を破壊")
    assert(s4.players.p2.field.spirits.some((x) => x.instanceId === opp2Core.instanceId), "BS52-069：コア2個以下の相手スピリットは破壊されない")
}

console.log("✅ part2420 全テスト合格")
