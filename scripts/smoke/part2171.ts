// smoke パート2171（SD52-u04・SD54-u04 の9枚と、F5054-6【PS装甲】【弾幕】・F5054-12・F5054-25）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbilities } from "../../shared/rules/activation"
import { resolveSourceCosts } from "../../shared/rules/immunity"
import { attachBrave } from "../../server/src/logic/brave"
import { boardResistanceAgainst } from "../../shared/rules/resistance"

function canActivateAbility(s: GameState, pid: PlayerId, instanceId: string, effectId: string): boolean {
    const f = s.players[pid].field
    const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === instanceId)
    if (!inst) return false
    return activatableAbilities(s, pid, inst).some((a) => a.effectId === effectId)
}

const DUEL = "SD52-002"       // デュエルガンダム（白・スピリット・コスト3）
const BLITZ = "SD52-003"      // ブリッツガンダム（白・スピリット・コスト3）
const STRIKE = "SD52-005"     // ストライクガンダム（白・スピリット・コスト4）
const AEGIS = "SD52-009"      // イージスガンダム（白・スピリット・コスト5）
const BUSTER = "SD52-010"     // バスターガンダム（白・スピリット・コスト5）
const ARCHANGEL = "SD52-014"  // アークエンジェル（白・ネクサス・コスト4）
const JUSTICE = "SD52-X01"    // ジャスティスガンダム（白・スピリット・コスト7）
const FREEDOM = "SD52-X02"    // フリーダムガンダム（白・スピリット・コスト7）
const NAHEL = "SD54-014"      // ネェル・アーガマ［UC］（赤・ネクサス・コスト5）

const VANILLA = "BS01-002"    // ロクケラトプス（赤・コスト1・バニラ）
const COST4_ATKER = "BS02-006" // プテラトマホーク（赤・コスト4・アタック時同BP破壊）
const COST4_MAGIC = "BS01-146" // ドリームリボン（白・コスト4・フラッシュ1体手札戻し）
const COST5_MAGIC = "BS01-121" // フレイムダンス（赤・コスト5・フラッシュBP4000以下破壊）
const COST4_BURST = "BS14-096" // 紫・コスト4・ライフ減少後バースト（疲労コスト5以下破壊）
const BRAVE4 = "BS10-068"     // ビーム・ビートル（緑・コスト4・合体条件コスト4以上・合体アタック時疲労）
const BRAVE5 = "BS10-062"     // 砲凰竜フェニック・キャノン（赤・コスト5・合体条件コスト3以上）
const BP_MINUS2 = "BS46-059"  // ペストコス（黄・コスト2・常時相手スピリットBP-2000）
const ARMOR_OFF = "BS11-049"  // ジャンビ・オレピス（赤・コスト4ブレイヴ・召喚時【装甲】無効）
const NEXUS_DESTROY5 = "BS01-120" // バスターファランクス（赤・コスト5・メイン全ネクサス破壊）
const NEXUS_STOP4 = "BS16-041"    // グリムの天使赤ずきん（黄・コスト4・アタックステップLv1相手ネクサス無効）
const NEXUS_GUARD = "BS09-062"    // 白ネクサス（コスト3・Lv2白/黄ネクサス破壊されない）
const CANT_BOUNCE = "BS45-007"    // 古龍エン・フレイバー（赤・コスト7・相手の効果で手札/デッキに戻らない）
const REMAIN_SPIRIT = "BS49-041"  // 障壁のクリシュナーガ・サッタル（白・コスト3・離れるとき疲労で残る）
const IMMUNE_SPIRIT = "BS46-RV004" // 白・系統「調査員」相手スピリット/マジック耐性

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DUEL).name === "デュエルガンダム" && getCard(DUEL).cost === 3, "SD52-002")
    assert(getCard(BLITZ).name === "ブリッツガンダム" && getCard(BLITZ).cost === 3, "SD52-003")
    assert(getCard(STRIKE).name === "ストライクガンダム" && getCard(STRIKE).cost === 4, "SD52-005")
    assert(getCard(AEGIS).name === "イージスガンダム" && getCard(AEGIS).cost === 5, "SD52-009")
    assert(getCard(BUSTER).name === "バスターガンダム" && getCard(BUSTER).cost === 5, "SD52-010")
    assert(getCard(ARCHANGEL).name === "アークエンジェル" && getCard(ARCHANGEL).type === "nexus" && getCard(ARCHANGEL).cost === 4, "SD52-014")
    assert(getCard(JUSTICE).name === "ジャスティスガンダム" && getCard(JUSTICE).cost === 7, "SD52-X01")
    assert(getCard(FREEDOM).name === "フリーダムガンダム" && getCard(FREEDOM).cost === 7, "SD52-X02")
    assert(getCard(NAHEL).name === "ネェル・アーガマ［UC］" && getCard(NAHEL).type === "nexus" && getCard(NAHEL).cost === 5, "SD54-014")
    assert(getCard(COST4_MAGIC).cost === 4 && getCard(COST5_MAGIC).cost === 5 && getCard(COST4_BURST).cost === 4, "補助マジック/バースト")
    assert(getCard(BP_MINUS2).cost === 2 && getCard(NEXUS_DESTROY5).cost === 5 && getCard(NEXUS_STOP4).cost === 4, "補助カード2")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = isRested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const br = createInstance(braveId, s.turn, 0)
    attachBrave(s, pid, host, br)
    refreshLevelAsOverrides(s)
    return br
}

function toAttack(s: GameState, pid: PlayerId) {
    if (s.phase === "main") handleAction(s, pid, { type: "nextPhase" })
}

// ============================================================
// 1. F5054-6【PS装甲：コストN以下】
// ============================================================
console.log("=== 1. 【PS装甲：コスト4以下】耐性・貫通・合体・常時BP-・Lv不足 ===")
{
    // 1a. コスト4の相手スピリット効果を防ぐ（プテラトマホーク Lv2 BP4000 → ブリッツ Lv2 BP4000）
    const s = game("ps-spirit4")
    const atk = putSpirit(s, "p1", COST4_ATKER, 3) // Lv2 BP4000, cost 4
    const def = putSpirit(s, "p2", BLITZ, 2)       // Lv2 BP4000, PS装甲:コスト4以下
    toAttack(s, "p1")
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === def.instanceId), "コスト4相手スピリットのアタック時破壊を防ぐ")

    // 1b. コスト4の相手マジックを防ぎ、Lv1(Lv不足)では受ける
    const s2 = game("ps-magic4")
    const lv2 = putSpirit(s2, "p2", DUEL, 2) // Lv2: PS装甲4
    const lv1 = putSpirit(s2, "p2", DUEL, 1) // Lv1: PS装甲なし
    const dummy = putSpirit(s2, "p1", VANILLA, 1)
    s2.players.p1.hand.push(COST4_MAGIC)
    toAttack(s2, "p1")
    handleAction(s2, "p1", { type: "attack", instanceId: dummy.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const mErr = handleAction(s2, "p1", { type: "castMagic", handIndex: 0 })
    assert(mErr === null, "ドリームリボンを使用できる")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === lv2.instanceId), "Lv2デュエルはコスト4ドリームリボンを防ぐ")
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === lv1.instanceId), "Lv1デュエル(Lv不足)はコスト4ドリームリボンで手札に戻る")

    // 1c. コスト5の相手マジックは受ける
    const s3 = game("ps-magic5")
    const def3 = putSpirit(s3, "p2", BLITZ, 2) // Lv2 BP4000, PS装甲4
    const dummy3 = putSpirit(s3, "p1", VANILLA, 1)
    s3.players.p1.hand.push(COST5_MAGIC)
    toAttack(s3, "p1")
    handleAction(s3, "p1", { type: "attack", instanceId: dummy3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    const mErr3 = handleAction(s3, "p1", { type: "castMagic", handIndex: 0 })
    assert(mErr3 === null, "フレイムダンスを使用できる")
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === def3.instanceId), "コスト5フレイムダンスは【PS装甲：コスト4以下】に効く")

    // 1d. コスト4の相手バーストを防ぐ（BS14-096: ライフ減少後、疲労コスト5以下破壊）
    const s4 = game("ps-burst4")
    const atk4 = putSpirit(s4, "p1", DUEL, 2) // Lv2 PS装甲4、アタックで疲労
    placeBurst(s4, "p2", COST4_BURST)
    toAttack(s4, "p1")
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    handleAction(s4, "p2", { type: "takeLife" })
    assert(s4.players.p1.field.spirits.some((x) => x.instanceId === atk4.instanceId), "コスト4相手バーストの破壊を【PS装甲：コスト4以下】で防ぐ")

    // 1e. コスト4スピリット＋コスト4ブレイヴ（合計コスト8）の効果は受ける（Q1214/Q1215）
    const s5 = game("ps-combined")
    const atk5 = putSpirit(s5, "p1", COST4_ATKER, 3) // cost 4 + brave cost 4 = 8
    combine(s5, "p1", atk5, BRAVE4)
    const def5 = putSpirit(s5, "p2", DUEL, 2) // Lv2 PS装甲4, 回復状態
    toAttack(s5, "p1")
    handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId })
    assert(def5.isRested === true, "合体スピリット(4+4=コスト8)の合体アタック時疲労は【PS装甲：コスト4以下】に効く")

    // 1f. 自分のコスト3以下の効果は受ける（自分のデュエルのアタック時BP+3000）
    const s6 = game("ps-own-effect")
    const ownDuel = putSpirit(s6, "p1", DUEL, 2) // Lv2 BP5000, cost 3、自身のアタック時BP+3000
    toAttack(s6, "p1")
    handleAction(s6, "p1", { type: "attack", instanceId: ownDuel.instanceId })
    assert(effectiveBp(s6, "p1", ownDuel) === 8000, "自分のコスト3効果(BP+3000)は【PS装甲：コスト4以下】で防がない")

    // 1g. 相手の常時全体BP-(コスト2 ペストコス)を【PS装甲：コスト4以下】で防ぐ／Lv1は受ける
    const s7 = game("ps-area-bp-minus")
    const duelLv2 = putSpirit(s7, "p1", DUEL, 2) // Lv2 BP5000, PS装甲4
    const duelLv1 = putSpirit(s7, "p1", DUEL, 1) // Lv1 BP3000, PS装甲なし
    putSpirit(s7, "p2", BP_MINUS2, 1)            // コスト2: 相手スピリットすべてBP-2000
    assert(effectiveBp(s7, "p1", duelLv2) === 5000, "Lv2【PS装甲：コスト4以下】は相手コスト2の常時BP-2000を受けない")
    assert(effectiveBp(s7, "p1", duelLv1) === 1000, "Lv1(PS装甲なし)は相手コスト2の常時BP-2000を受ける")

    // 1h. 【装甲】を無いものとして扱う効果(armorDisabled)では【PS装甲】は消えない
    const s8 = game("ps-armor-disabled")
    const def8 = putSpirit(s8, "p2", DUEL, 2) // Lv2 PS装甲4
    s8.players.p1.hand.push(ARMOR_OFF, COST4_MAGIC)
    handleAction(s8, "p1", { type: "summon", handIndex: 0, cores: 1 }) // ジャンビ・オレピス召喚 → armorDisabled
    const atk8 = putSpirit(s8, "p1", VANILLA, 1)
    toAttack(s8, "p1")
    handleAction(s8, "p1", { type: "attack", instanceId: atk8.instanceId })
    handleAction(s8, "p2", { type: "pass" })
    handleAction(s8, "p1", { type: "castMagic", handIndex: 0 }) // ドリームリボン(コスト4)
    assert(s8.players.p2.field.spirits.some((x) => x.instanceId === def8.instanceId), "armorDisabled 中でも【PS装甲】は消えずコスト4ドリームリボンを防ぐ")
}

// ============================================================
// 2. F5054-6【弾幕：コスト5以下】・SD54-014-e2(貫通・Q24274)・F5054-25(ゲーム中1回)
// ============================================================
console.log("=== 2. 【弾幕：コスト5以下】・貫通(Q24274)・oncePerGameByName ===")
{
    // 2a. コスト5破壊(バスターファランクス)を【弾幕：コスト5以下】で防ぐ
    const s = game("danmaku-block5")
    const ark = putNexus(s, "p2", ARCHANGEL, 0) // Lv1 弾幕:コスト5以下
    const normalNx = putNexus(s, "p2", NEXUS_GUARD, 0) // Lv1 耐性なし
    s.players.p1.hand.push(NEXUS_DESTROY5)
    handleAction(s, "p1", { type: "castMagic", handIndex: 0 })
    assert(s.players.p2.field.nexuses.some((x) => x.instanceId === ark.instanceId), "【弾幕：コスト5以下】はコスト5バスターファランクスを防ぐ")
    assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === normalNx.instanceId), "対照：弾幕の無いネクサスは破壊される")

    // 2b. コスト4のネクサス効果無効(グリムの天使赤ずきん)を【弾幕：コスト5以下】で防ぐ
    const s2 = game("danmaku-nexus-disable")
    const ark2 = putNexus(s2, "p1", ARCHANGEL, 0) // Lv1 弾幕5
    putSpirit(s2, "p2", NEXUS_STOP4, 1)           // コスト4: アタックステップLv1相手ネクサス無効
    const oppSp = putSpirit(s2, "p2", VANILLA, 1)
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    toAttack(s2, "p1")
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(canActivateAbility(s2, "p1", ark2.instanceId, "SD52-014-e2"), "コスト4のネクサス効果無効を【弾幕：コスト5以下】で防ぎ、SD52-014-e2が使える")
    handleAction(s2, "p1", { type: "activateAbility", instanceId: ark2.instanceId, effectId: "SD52-014-e2" })
    assert(s2.players.p2.field.spirits.length === 1, "実際に起動して相手スピリット1体を戻せる")

    // 2c. SD54-014-e2: 【弾幕】を貫通して相手の弾幕ネクサスを破壊し、同じ破壊で別耐性の白ネクサスは残る(Q24274)
    //     さらに同名2枚目の SD54-014 は同じゲーム中に2回目を使えない(F5054-25)
    const s3 = game("danmaku-pierce-once-game")
    const myNahel1 = putNexus(s3, "p1", NAHEL, 0)
    const myNahel2 = putNexus(s3, "p1", NAHEL, 0)
    const oppNahel = putNexus(s3, "p2", NAHEL, 0)       // 赤・弾幕5
    const oppGuard = putNexus(s3, "p2", NEXUS_GUARD, 1) // 白・Lv2: 白/黄ネクサス破壊されない
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    toAttack(s3, "p1")
    handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    assert(canActivateAbility(s3, "p1", myNahel1.instanceId, "SD54-014-e2"), "1回目は起動可能")
    const vBefore = viewFor(s3, { kind: "player", pid: "p1" })
    assert(!(vBefore.players.p1.usedOncePerGameNames ?? []).includes("ネェル・アーガマ［UC］"), "使用前は記録なし")
    handleAction(s3, "p1", { type: "activateAbility", instanceId: myNahel1.instanceId, effectId: "SD54-014-e2" })
    assert(!s3.players.p2.field.nexuses.some((x) => x.instanceId === oppNahel.instanceId), "【弾幕】では防げない破壊で相手のネェル・アーガマは破壊される")
    assert(s3.players.p2.field.nexuses.some((x) => x.instanceId === oppGuard.instanceId), "Q24274: 同じ破壊で【弾幕】以外の耐性を持つ白ネクサスは残る")
    assert(myNahel1.isRested === true, "コストとして疲労した")
    // 2枚目の同名ネェル・アーガマは起動不可（shared と server 両方）
    const oppArk = putNexus(s3, "p2", ARCHANGEL, 0)
    handleAction(s3, "p2", { type: "pass" })
    assert(!canActivateAbility(s3, "p1", myNahel2.instanceId, "SD54-014-e2"), "ゲーム中1回: 同名2枚目はshared判定で起動不可")
    const vAfter = viewFor(s3, { kind: "player", pid: "p1" })
    assert((vAfter.players.p1.usedOncePerGameNames ?? []).includes("ネェル・アーガマ［UC］"), "PlayerView に使用済みカード名が載る")
    const err2 = handleAction(s3, "p1", { type: "activateAbility", instanceId: myNahel2.instanceId, effectId: "SD54-014-e2" })
    assert(err2 !== null, "ゲーム中1回: 同名2枚目はサーバー側でも拒否")
    assert(s3.players.p2.field.nexuses.some((x) => x.instanceId === oppArk.instanceId), "拒否されたので相手ネクサスは残る")

    // 2d. SD54-014-e3: Lv2メインステップでトラッシュの系統「MS」スピリットを手札に戻す／該当なしは不可
    const s4 = game("nahel-e3")
    const nx4 = putNexus(s4, "p1", NAHEL, 3) // Lv2
    s4.players.p1.trashCards.push(VANILLA) // MSなし
    assert(!canActivateAbility(s4, "p1", nx4.instanceId, "SD54-014-e3"), "トラッシュにMSスピリットが無いときは起動不可")
    s4.players.p1.trashCards.push(DUEL) // MSスピリット
    assert(canActivateAbility(s4, "p1", nx4.instanceId, "SD54-014-e3"), "トラッシュにMSスピリットがあれば起動可能")
    handleAction(s4, "p1", { type: "activateAbility", instanceId: nx4.instanceId, effectId: "SD54-014-e3" })
    assert(s4.players.p1.hand.includes(DUEL) && nx4.isRested, "トラッシュのMSスピリットを手札に戻し疲労した")
}

// ============================================================
// 3. F5054-12: SD52-X02 フリーダムガンダム（召喚/煌臨時・Q17164・耐性・アタック時）
// ============================================================
console.log("=== 3. SD52-X02 フリーダムガンダム（negate+deckBottom・Q17164・煌臨・バトル終了時） ===")
{
    // 3a. 召喚時：「デッキに戻らない」を持つ古龍エン・フレイバーを無効にしてデッキ下に戻せる
    const s = game("freedom-summon-cantbounce")
    const cb = putSpirit(s, "p2", CANT_BOUNCE, 1)
    const v2 = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(FREEDOM)
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === cb.instanceId), "「デッキに戻らない」を無効にしてデッキ下に戻した")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === v2.instanceId), "2体目もデッキ下に戻した")
    assert(s.players.p2.deck.slice(-2).includes(CANT_BOUNCE), "デッキの下に置かれた")

    // 3b. Q17164: フィールドを離れるときに残る効果(BS49-041)は発揮して疲労状態で残る
    const s2 = game("freedom-q17164-remain")
    const rem = putSpirit(s2, "p2", REMAIN_SPIRIT, 1, false)
    s2.players.p1.hand.push(FREEDOM)
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === rem.instanceId), "Q17164: 残る効果は発揮してフィールドに残る")
    assert(rem.isRested === true, "Q17164: 疲労状態で残る")

    // 3c. 耐性持ち(BS46-RV004: 相手スピリット効果を受けない)と、時限の「このターンの間デッキに戻らない」は戻らない
    const s3 = game("freedom-immune-and-timed")
    const imm = putSpirit(s3, "p2", IMMUNE_SPIRIT, 1)
    const timedSp = putSpirit(s3, "p2", VANILLA, 1)
    s3.timedEffects.push({
        ownerPid: "p2",
        sourceCardId: VANILLA,
        target: { kind: "instance", instanceId: timedSp.instanceId },
        until: "turn",
        content: [{ type: "effectUnbounceable", by: "opponent", to: ["hand", "deck"] }],
    })
    s3.players.p1.hand.push(FREEDOM)
    handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === imm.instanceId), "相手スピリット耐性持ちは戻らない")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === timedSp.instanceId), "時限の『このターンの間デッキに戻らない』は消されず戻らない")

    // 3d. 煌臨(e1)＋煌臨時(e2b)＋Lv2アタック時バトル終了時ライフ1個トラッシュ(e4)＋PS装甲7(e3)
    const s4 = game("freedom-kourin-and-attack")
    const base = putSpirit(s4, "p1", AEGIS, 2) // 白・コスト5
    const oppCb = putSpirit(s4, "p2", CANT_BOUNCE, 1)
    s4.players.p1.hand.push(FREEDOM)
    toAttack(s4, "p1")
    handleAction(s4, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    const kErr = handleAction(s4, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kErr === null, "フリーダムガンダムを白コスト5に煌臨できる")
    assert(base.cardId === FREEDOM, "煌臨してフリーダムガンダムになった")
    assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === oppCb.instanceId), "煌臨時(e2b)で相手のデッキ戻し耐性持ちをデッキ下に戻した")
    // アタック時効果(e4)を確かめるため、次のアタックをフリーダム自身で行う
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    handleAction(s4, "p2", { type: "takeLife" })
    base.isRested = false
    const lifeBefore2 = s4.players.p2.life
    const trashBefore2 = s4.players.p2.trashCores
    handleAction(s4, "p1", { type: "attack", instanceId: base.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    handleAction(s4, "p2", { type: "takeLife" })
    assert(s4.players.p2.life === lifeBefore2 - 2, "アタックの1点＋バトル終了時e4の1点でライフ-2")
    assert(s4.players.p2.trashCores === trashBefore2 + 1, "e4の1個は相手トラッシュへ")
}

// ============================================================
// 4. SD52-014 アークエンジェル（コスト5扱い・e3a/e3b）
// ============================================================
console.log("=== 4. SD52-014 アークエンジェル（コスト5扱い・MSアタック/ブロック時コア+1） ===")
{
    // 4a. SD52-014-e2: コスト5として扱うので相手の【PS装甲：コスト4以下】を戻せる／【PS装甲：コスト7以下】しかいないと起動不可
    const s = game("ark-cost5-override")
    const ark = putNexus(s, "p1", ARCHANGEL, 0)
    const oppPs4 = putSpirit(s, "p2", DUEL, 2) // Lv2 PS装甲:コスト4以下
    const atk = putSpirit(s, "p1", VANILLA, 1)
    toAttack(s, "p1")
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    assert(canActivateAbility(s, "p1", ark.instanceId, "SD52-014-e2"), "コスト5扱いなので【PS装甲：コスト4以下】を対象に起動できる")
    handleAction(s, "p1", { type: "activateAbility", instanceId: ark.instanceId, effectId: "SD52-014-e2" })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppPs4.instanceId), "コスト5扱いで相手の【PS装甲：コスト4以下】を手札に戻した")
    assert(resolveSourceCosts(s, undefined, ark.instanceId, ark.cardId)?.[0] === 4, "効果解決後、アークエンジェルのコストは4に戻る")
    // ターンに1回なので2回目は不可
    putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p2", { type: "pass" })
    assert(!canActivateAbility(s, "p1", ark.instanceId, "SD52-014-e2"), "ターンに1回で2回目は起動不可")

    // 4b. 相手に【PS装甲：コスト7以下】しかいないときはコスト5扱いでも戻せないため起動不可
    const s2 = game("ark-blocked-by-ps7")
    const ark2 = putNexus(s2, "p1", ARCHANGEL, 0)
    putSpirit(s2, "p2", JUSTICE, 1) // PS装甲:コスト7以下
    const atk2 = putSpirit(s2, "p1", VANILLA, 1)
    toAttack(s2, "p1")
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    assert(!canActivateAbility(s2, "p1", ark2.instanceId, "SD52-014-e2"), "【PS装甲：コスト7以下】しかいないときは起動不可")

    // 4c. Lv2 e3a/e3b: 系統「MS」のアタック/ブロック時にボイドからコア+1／非MSでは増えない
    const s3 = game("ark-ms-core")
    putNexus(s3, "p1", ARCHANGEL, 2) // Lv2
    const ms = putSpirit(s3, "p1", DUEL, 1) // MS
    const nonMs = putSpirit(s3, "p1", VANILLA, 1)
    toAttack(s3, "p1")
    const totalBefore1 = s3.players.p1.field.spirits.reduce((sum, x) => sum + x.cores, 0)
    handleAction(s3, "p1", { type: "attack", instanceId: nonMs.instanceId })
    const totalAfterNonMs = s3.players.p1.field.spirits.reduce((sum, x) => sum + x.cores, 0)
    assert(totalAfterNonMs === totalBefore1, "非MSスピリットのアタックではアークエンジェルe3aは発揮しない")
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "takeLife" })
    handleAction(s3, "p1", { type: "attack", instanceId: ms.instanceId })
    const totalAfterMs = s3.players.p1.field.spirits.reduce((sum, x) => sum + x.cores, 0)
    assert(totalAfterMs === totalAfterNonMs + 1, "MSスピリットのアタックでアークエンジェルe3aによりコア+1")

    // ブロック時(e3b)
    const s4 = game("ark-ms-block")
    putNexus(s4, "p2", ARCHANGEL, 2) // Lv2
    const defMs = putSpirit(s4, "p2", DUEL, 1) // MS (BP3000+3000=6000)
    const atk4 = putSpirit(s4, "p1", VANILLA, 1) // BP1000
    toAttack(s4, "p1")
    handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId })
    handleAction(s4, "p2", { type: "pass" })
    handleAction(s4, "p1", { type: "pass" })
    const coresBeforeBlk = defMs.cores
    handleAction(s4, "p2", { type: "block", instanceId: defMs.instanceId })
    assert(defMs.cores === coresBeforeBlk + 1, "MSスピリットのブロックでアークエンジェルe3bによりコア+1")
}

// ============================================================
// 5. SD52-002 / 003 / 005 / 009 / 010 / X01 の各効果と任意辞退・対象なし
// ============================================================
console.log("=== 5. SD52-002・003・005・009・010・X01 の各効果 ===")
{
    // 5a. SD52-002 デュエルガンダム: 疲労状態でブロックできる(e1)＋ブロック時BP+3000(e2)
    const s = game("duel-rested-block")
    const def = putSpirit(s, "p2", DUEL, 1, true) // Lv1 BP3000、疲労状態
    const atk = putSpirit(s, "p1", VANILLA, 1)    // BP1000
    toAttack(s, "p1")
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const bErr = handleAction(s, "p2", { type: "block", instanceId: def.instanceId })
    assert(bErr === null, "デュエルガンダムは相手アタックステップに疲労状態でブロックできる")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === def.instanceId), "BP+3000でバトル勝利して残る")

    // 5b. SD52-003 ブリッツガンダム: 相手による破壊時トラッシュ/手札からイージス無料召喚(e1・任意辞退も)＋Lv3アタック時2コスト支払い回復＆ブロックされない(e3)
    const s2 = game("blitz-destroy-summon", true)
    const blitz = putSpirit(s2, "p2", BLITZ, 1)
    s2.players.p2.trashCards.push(AEGIS)
    destroySpirit(s2, "p2", blitz.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic", sourceCardId: COST5_MAGIC })
    assert(s2.pendingChoice !== null, "ブリッツ破壊時(e1)の任意確認/対象選択が出る")
    while (s2.pendingChoice) {
        const pc = s2.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) handleAction(s2, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        else if (pc.kind === "target" && pc.candidates.length > 0) handleAction(s2, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.kind === "card" && pc.cardIndices && pc.cardIndices.length > 0) handleAction(s2, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        else handleAction(s2, pc.pid, { type: "resolveChoice" })
    }
    assert(s2.players.p2.field.spirits.some((x) => x.cardId === AEGIS), "トラッシュからイージスガンダムを無料召喚した")

    // 任意を断る場面
    const s2d = game("blitz-destroy-decline", true)
    const blitzD = putSpirit(s2d, "p2", BLITZ, 1)
    s2d.players.p2.hand.push(AEGIS)
    destroySpirit(s2d, "p2", blitzD.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic", sourceCardId: COST5_MAGIC })
    assert(s2d.pendingChoice !== null, "手札にイージスがあるとき任意確認が出る")
    const declineOpt = s2d.pendingChoice?.kind === "option" ? s2d.pendingChoice.options?.[1] : undefined
    handleAction(s2d, "p2", declineOpt !== undefined ? { type: "resolveChoice", option: declineOpt } : { type: "resolveChoice" })
    assert(!s2d.players.p2.field.spirits.some((x) => x.cardId === AEGIS), "任意を断ったので召喚されない")

    // e3: Lv3アタック時2コスト支払いで回復＆ブロックされない
    const s2e = game("blitz-e3")
    const blitz3 = putSpirit(s2e, "p1", BLITZ, 3) // Lv3
    const oppBlk = putSpirit(s2e, "p2", VANILLA, 1)
    const resBefore = s2e.players.p1.reserve
    toAttack(s2e, "p1")
    handleAction(s2e, "p1", { type: "attack", instanceId: blitz3.instanceId })
    assert(blitz3.isRested === false, "2コスト支払って回復した")
    assert(s2e.players.p1.reserve === resBefore - 2, "リザーブから2コスト支払った")
    handleAction(s2e, "p2", { type: "pass" })
    handleAction(s2e, "p1", { type: "pass" })
    const blkErr = handleAction(s2e, "p2", { type: "block", instanceId: oppBlk.instanceId })
    assert(blkErr !== null, "ブロックされないため相手はブロックできない")

    // 5c. SD52-005 ストライクガンダム: 召喚時バースト破棄(e1)・アタック/ブロック時コア+1(e2a/e2b)・Lv2コスト+1(e4)
    const s3 = game("strike-all")
    placeBurst(s3, "p2", COST4_BURST)
    s3.players.p1.hand.push(STRIKE)
    handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3.players.p2.burst === null, "ストライク召喚時(e1)で相手バーストを破棄した")
    const strike = s3.players.p1.field.spirits.find((x) => x.cardId === STRIKE)!
    assert(resolveSourceCosts(s3, undefined, strike.instanceId, strike.cardId)?.[0] === 4, "Lv1ではコスト4")
    toAttack(s3, "p1")
    handleAction(s3, "p1", { type: "attack", instanceId: strike.instanceId })
    assert(strike.cores === 2, "アタック時(e2a)でボイドからコア+1され2個(Lv2)")
    assert(resolveSourceCosts(s3, undefined, strike.instanceId, strike.cardId)?.[0] === 5, "Lv2になったのでe4でコスト+1され5になる")
    // ブロック時(e2b)
    const s3b = game("strike-block")
    const strikeDef = putSpirit(s3b, "p2", STRIKE, 1) // BP4000
    const atk3b = putSpirit(s3b, "p1", VANILLA, 1)    // BP1000
    toAttack(s3b, "p1")
    handleAction(s3b, "p1", { type: "attack", instanceId: atk3b.instanceId })
    handleAction(s3b, "p2", { type: "pass" })
    handleAction(s3b, "p1", { type: "pass" })
    handleAction(s3b, "p2", { type: "block", instanceId: strikeDef.instanceId })
    assert(strikeDef.cores === 2, "ストライクブロック時(e2b)でコア+1")

    // 5d. SD52-009 イージスガンダム: ブレイヴコスト無視でコスト5以下手札戻し(e1a召喚時/e1bアタック時)＋対象なし
    const s4 = game("aegis-ignore-brave")
    const oppSp5 = putSpirit(s4, "p2", BUSTER, 1) // コスト5
    combine(s4, "p2", oppSp5, BRAVE5)             // +コスト5=合計10だがブレイヴ無視でコスト5
    const oppSp7 = putSpirit(s4, "p2", CANT_BOUNCE, 1) // コスト7
    s4.players.p1.hand.push(AEGIS)
    handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!s4.players.p2.field.spirits.some((x) => x.instanceId === oppSp5.instanceId), "e1a: ブレイヴのコストを無視してコスト5を手札に戻した")
    assert(s4.players.p2.field.spirits.some((x) => x.instanceId === oppSp7.instanceId), "コスト7は対象外で残る")
    // アタック時(e1b): コスト7しかいなければ何も戻らない
    const aegis = s4.players.p1.field.spirits.find((x) => x.cardId === AEGIS)!
    toAttack(s4, "p1")
    handleAction(s4, "p1", { type: "attack", instanceId: aegis.instanceId })
    assert(s4.players.p2.field.spirits.some((x) => x.instanceId === oppSp7.instanceId), "e1b: コスト5以下が無いのでコスト7は残る")

    // 5e. SD52-010 バスターガンダム: 召喚時1体戻し(e1)＋フラッシュ疲労でコア1個を2体まで戻し(e3・1体だけでも可Q17155・対象なしは不可)
    const s5 = game("buster-all")
    const oppA = putSpirit(s5, "p2", VANILLA, 2)
    s5.players.p1.hand.push(BUSTER)
    handleAction(s5, "p1", { type: "summon", handIndex: 0, cores: 2 }) // Lv2
    assert(!s5.players.p2.field.spirits.some((x) => x.instanceId === oppA.instanceId), "バスター召喚時(e1)で相手1体を手札に戻した")
    const buster = s5.players.p1.field.spirits.find((x) => x.cardId === BUSTER)!
    const oppCore2 = putSpirit(s5, "p2", VANILLA, 2) // コア2個のみ
    const atk5 = putSpirit(s5, "p1", VANILLA, 1)
    toAttack(s5, "p1")
    handleAction(s5, "p1", { type: "attack", instanceId: atk5.instanceId })
    handleAction(s5, "p2", { type: "pass" })
    assert(!canActivateAbility(s5, "p1", buster.instanceId, "SD52-010-e3"), "コア1個の相手スピリットが無いときはe3起動不可")
    const oppCore1 = putSpirit(s5, "p2", VANILLA, 1) // コア1個が1体だけ
    assert(canActivateAbility(s5, "p1", buster.instanceId, "SD52-010-e3"), "Q17155: コア1個が1体だけでも『2体まで』なので起動可能")
    handleAction(s5, "p1", { type: "activateAbility", instanceId: buster.instanceId, effectId: "SD52-010-e3" })
    assert(!s5.players.p2.field.spirits.some((x) => x.instanceId === oppCore1.instanceId), "コア1個の相手を手札に戻した")
    assert(s5.players.p2.field.spirits.some((x) => x.instanceId === oppCore2.instanceId), "コア2個の相手は残る")

    // 5f. SD52-X01 ジャスティスガンダム: 自分ターン煌臨(e1)＋ブロック時デッキ下戻し＆任意回復(e3・1エントリ・ターン1回・戻せなくても回復Q17158/Q17159)
    const s6 = game("justice-all", true)
    const host6 = putSpirit(s6, "p1", BUSTER, 2) // 白コスト5（アタック時効果なし）
    const blk6 = putSpirit(s6, "p2", VANILLA, 1)
    const blk6b = putSpirit(s6, "p2", VANILLA, 1)
    s6.players.p1.hand.push(JUSTICE)
    toAttack(s6, "p1")
    handleAction(s6, "p1", { type: "attack", instanceId: host6.instanceId })
    handleAction(s6, "p2", { type: "pass" })
    const jkErr = handleAction(s6, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host6.instanceId })
    assert(jkErr === null && host6.cardId === JUSTICE, "自分ターンフラッシュでジャスティスを煌臨できる(e1)")
    handleAction(s6, "p2", { type: "pass" })
    handleAction(s6, "p1", { type: "pass" })
    handleAction(s6, "p2", { type: "block", instanceId: blk6.instanceId })
    // ブロックされたので e3(デッキ下戻し → その後、ターンに1回任意回復)
    let sawConfirm = false
    while (s6.pendingChoice) {
        const pc = s6.pendingChoice
        if (pc.kind === "option" && pc.options && pc.options.length > 0) {
            sawConfirm = true
            handleAction(s6, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        } else if (pc.kind === "target" && pc.candidates.length > 0) {
            handleAction(s6, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        } else {
            handleAction(s6, pc.pid, { type: "resolveChoice" })
        }
    }
    assert(sawConfirm, "e3の任意回復確認が出た")
    assert(!s6.players.p2.field.spirits.some((x) => x.instanceId === blk6.instanceId), "e3: ブロックした相手をデッキ下に戻した")
    assert(host6.isRested === false, "e3: 回復した")
    // 1回目のバトルを終了させてから、同じターンの2回目のブロックでは戻すだけで回復の確認は出ない
    handleAction(s6, "p2", { type: "pass" })
    handleAction(s6, "p1", { type: "pass" })
    handleAction(s6, "p1", { type: "attack", instanceId: host6.instanceId })
    handleAction(s6, "p2", { type: "pass" })
    handleAction(s6, "p1", { type: "pass" })
    handleAction(s6, "p2", { type: "block", instanceId: blk6b.instanceId })
    assert(s6.pendingChoice === null, "同じターンの2回目は回復の確認が聞かれない")
    assert(!s6.players.p2.field.spirits.some((x) => x.instanceId === blk6b.instanceId), "2回目もブロックした相手はデッキ下に戻る")
    assert(host6.isRested === true, "2回目は回復せず疲労のまま")

    // Q17159: ブロックした相手が耐性で戻せなくても、e3bで回復できる
    const s6b = game("justice-q17159")
    const just = putSpirit(s6b, "p1", JUSTICE, 2) // Lv2
    const immBlk = putSpirit(s6b, "p2", IMMUNE_SPIRIT, 1) // 相手スピリット耐性
    toAttack(s6b, "p1")
    handleAction(s6b, "p1", { type: "attack", instanceId: just.instanceId })
    handleAction(s6b, "p2", { type: "pass" })
    handleAction(s6b, "p1", { type: "pass" })
    handleAction(s6b, "p2", { type: "block", instanceId: immBlk.instanceId })
    assert(s6b.players.p2.field.spirits.some((x) => x.instanceId === immBlk.instanceId), "耐性持ちブロッカーは戻せない")
    assert(just.isRested === false, "Q17159: 戻せなくてもその後で回復する")
}

console.log("=== 6. 残りの【PS装甲】【弾幕】持ちが、範囲のコストだけを防ぐ ===")
{
    const denied = (id: string, cores: number, srcCost: number): boolean => {
        const s = game(`armor-${id}-${srcCost}`)
        const nexus = getCard(id).type === "nexus"
        const inst = nexus ? putNexus(s, "p2", id, cores) : putSpirit(s, "p2", id, cores)
        return boardResistanceAgainst(s, "p2", inst, { op: "destroy", scope: "targeted", actorPid: "p1", sourceType: "spirit", sourceCost: srcCost }) !== null
    }
    for (const [id, cores, max] of [["SD52-005", 2, 4], [AEGIS, 2, 4], [FREEDOM, 1, 7], [NAHEL, 0, 5]] as const) {
        assert(denied(id, cores, max), `${getCard(id).name}：コスト${max}の相手の効果を防ぐ`)
        assert(!denied(id, cores, max + 1), `${getCard(id).name}：コスト${max + 1}の相手の効果は防がない`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part2171）")
