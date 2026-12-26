// smoke パート1956（P17-EXG01〜06：【EXドライブ】6枚 ＋ excludeDeckAndTrash / oncePerGameByKeyword / draw.upTo / cantRefresh duration:"game"）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbilities, instanceSymbolCount } from "../../shared/rules"

const mk = (cardId: string, cores = 1) => createInstance(cardId, 1, cores)

function runRefresh(s: GameState, pid: PlayerId): void {
    s.turnPlayer = pid
    s.battle = null
    s.isFlashTiming = false
    runTurnStart(s)
}

const EXG01 = "P17-EXG01" // 極限龍神エクストリームドラゴン（赤・Lv2=3・残り8枚）
const EXG02 = "P17-EXG02" // 極限伯爵プレーヌス（紫・Lv2=4・残り3枚）
const EXG03 = "P17-EXG03" // 極限王虎ジウ・デアン（緑・Lv2=3・残り5枚）
const EXG04 = "P17-EXG04" // 極限機神クライ・ノーティス（白・Lv2=3・残り3枚）
const EXG05 = "P17-EXG05" // 極限聖霊アークレオー（黄・Lv2=4・残り6枚）
const EXG06 = "P17-EXG06" // 極限巨人エクスドレモン（青・Lv2=4・残り3枚）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP2000）
const HIGH_COST = "BS01-X01" // 龍皇ジークフリード（赤・コスト6・Lv1 BP4000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3 BP6000）
const MAGIC = "BS01-117" // ダブルドロー（赤・マジック）
const NEXUS = "BS01-101" // 百識の谷（赤・ネクサス）
const BRAVE = "BS10-061" // 剣鎧竜バスター・ドラゴン（赤・ブレイヴ）
const TRASH_IMMUNE = "BS10-108" // ルナティックシール（trashImmunity持ちマジック）
const CHO_ARMOR_GREEN = "BS39-029" // 丁の駆逐獣艦デストリックス（Lv1=1コア、Lv2=2コアで【超装甲：赤/緑】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(EXG01).name === "極限龍神エクストリームドラゴン", "EXG01の名前")
    assert(getCard(EXG02).name === "極限伯爵プレーヌス", "EXG02の名前")
    assert(getCard(EXG03).name === "極限王虎ジウ・デアン", "EXG03の名前")
    assert(getCard(EXG04).name === "極限機神クライ・ノーティス", "EXG04の名前")
    assert(getCard(EXG05).name === "極限聖霊アークレオー", "EXG05の名前")
    assert(getCard(EXG06).name === "極限巨人エクスドレモン", "EXG06の名前")
    assert(getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(MAGIC).type === "magic", "MAGICはマジック")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(getCard(BRAVE).type === "brave", "BRAVEはブレイヴ")
    assert(getCard(TRASH_IMMUNE).effects.some((e) => e.kind === "cardSelfImmunity" && e.zones.includes("trash") && e.from === "any"), "TRASH_IMMUNEはトラッシュ耐性持ち")
    assert(getCard(CHO_ARMOR_GREEN).levels[1]?.cores === 2, "BS39-029はLv2が2コア")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.excludedCards = []
    s.players.p2.excludedCards = []
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p1.field.spirits = []
    s.players.p1.field.ultimates = []
    s.players.p1.field.nexuses = []
    s.players.p1.field.combinedBraves = []
    s.players.p2.field.spirits = []
    s.players.p2.field.ultimates = []
    s.players.p2.field.nexuses = []
    s.players.p2.field.combinedBraves = []
    return s
}

// 相手（p2）のアタックステップ中・フラッシュ優先権が p1 にある状態を作る
function enterOppAttackFlash(s: GameState, attackerPid: PlayerId = "p2"): void {
    const defender: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    s.turnPlayer = attackerPid
    s.phase = "attack"
    s.battle = null
    s.isFlashTiming = false
    const atk = s.players[attackerPid].field.spirits[0] ?? (() => {
        const inst = mk(VANILLA, 1)
        s.players[attackerPid].field.spirits.push(inst)
        return inst
    })()
    atk.isRested = false
    refreshLevelAsOverrides(s)
    const err = handleAction(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `アタック宣言失敗: ${err}`)
    assert(s.isFlashTiming && s.priorityPlayer === defender, "フラッシュ優先権が防御側へ移る")
}

function summonSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): void {
    s.turnPlayer = pid
    s.phase = "main"
    s.players[pid].hand.push(cardId)
    const err = handleAction(s, pid, {
        type: "summon",
        handIndex: s.players[pid].hand.length - 1,
        cores,
    })
    assert(err === null, `summon ${cardId} 失敗: ${err}`)
}

console.log("=== 1. 召喚時効果（全6枚） ===")
{
    // EXG01: BP20000以下の相手のスピリット/アルティメット1体破壊（BP20000超は破壊されない）
    const s1 = game("exg01-summon")
    const target = mk(ULT, 1) // BP6000
    s1.players.p2.field.ultimates.push(target)
    summonSpirit(s1, "p1", EXG01, 1)
    assert(s1.players.p2.field.ultimates.length === 0, "EXG01召喚時: BP20000以下の相手アルティメットが破壊される")

    // EXG02: 2枚ドロー
    const s2 = game("exg02-summon")
    summonSpirit(s2, "p1", EXG02, 1)
    assert(s2.players.p1.hand.length === 2, `EXG02召喚時: 2枚ドロー（実際=${s2.players.p1.hand.length}）`)

    // EXG03: 相手のスピリット/アルティメット3体疲労
    const s3 = game("exg03-summon")
    s3.players.p2.field.spirits.push(mk(VANILLA, 1), mk(VANILLA, 1))
    s3.players.p2.field.ultimates.push(mk(ULT, 1))
    summonSpirit(s3, "p1", EXG03, 1)
    assert(
        s3.players.p2.field.spirits.every((x) => x.isRested) && s3.players.p2.field.ultimates.every((x) => x.isRested),
        "EXG03召喚時: 相手のスピリット/アルティメット3体がすべて疲労",
    )

    // EXG04: 相手のバースト1つ破棄（あり／なし）
    const s4 = game("exg04-summon")
    s4.players.p2.burst = MAGIC
    s4.players.p2.burstSet = true
    summonSpirit(s4, "p1", EXG04, 1)
    assert(s4.players.p2.burst === null && !s4.players.p2.burstSet && s4.players.p2.trashCards.includes(MAGIC), "EXG04召喚時: 相手バーストを破棄")
    const s4b = game("exg04-summon-none")
    summonSpirit(s4b, "p1", EXG04, 1)
    assert(s4b.players.p2.trashCards.length === 0, "EXG04召喚時: バースト無しでもエラーにならない")

    // EXG05: BP-12000してBP0になったものを破壊（BP6000→破壊、BP13000→生存）
    const s5 = game("exg05-summon-kill")
    s5.players.p2.field.ultimates.push(mk(ULT, 1)) // BP6000
    summonSpirit(s5, "p1", EXG05, 1)
    assert(s5.players.p2.field.ultimates.length === 0, `EXG05召喚時: BP-12000でBP0になったアルティメットを破壊（log=${s5.log.slice(-4).join(" / ")}）`)

    const s5b = game("exg05-summon-survive")
    const tough = mk(EXG01, 3) // Lv2 BP13000
    s5b.players.p2.field.spirits.push(tough)
    summonSpirit(s5b, "p1", EXG05, 1)
    assert(s5b.players.p2.field.spirits.length === 1 && effectiveBp(s5b, "p2", tough) === 1000, `EXG05召喚時: BP13000はBP1000になり破壊されない（bp=${effectiveBp(s5b, "p2", tough)}, log=${s5b.log.slice(-4).join(" / ")}）`)

    // EXG06: 最もコストの高い相手のスピリット/アルティメット1体破壊
    const s6 = game("exg06-summon")
    const low = mk(VANILLA, 1) // コスト1
    const high = mk(HIGH_COST, 1) // コスト6
    s6.players.p2.field.spirits.push(low, high)
    summonSpirit(s6, "p1", EXG06, 1)
    assert(
        s6.players.p2.field.spirits.length === 1 && s6.players.p2.field.spirits[0]!.instanceId === low.instanceId,
        "EXG06召喚時: 最高コストのスピリットが破壊され低コストが残る",
    )
}

console.log("=== 2. 【EXドライブ】の共通制約（枚数不足・Lv1・自ターン・ゲーム1回・相手別枠・0枚除外・trashImmunity） ===")
{
    // デッキ不足（N-1 枚）
    const sLow = game("exd-deck-short")
    const ex1 = mk(EXG01, 3) // Lv2, 残り8枚
    sLow.players.p1.field.spirits.push(ex1)
    sLow.players.p1.deck = Array.from({ length: 7 }, () => VANILLA)
    enterOppAttackFlash(sLow, "p2")
    assert(activatableAbilities(sLow, "p1", ex1).length === 0, "デッキ7枚（残り8枚未満）ではEXG01が起動候補に出ない")
    const errShort = handleAction(sLow, "p1", { type: "activateAbility", instanceId: ex1.instanceId, effectId: "P17-EXG01-e2" })
    assert(errShort !== null, "デッキ7枚でEXG01のactivateAbilityは拒否される")

    // Lv1 では使えない
    const sLv1 = game("exd-lv1")
    const exLv1 = mk(EXG01, 1)
    sLv1.players.p1.field.spirits.push(exLv1)
    enterOppAttackFlash(sLv1, "p2")
    assert(activatableAbilities(sLv1, "p1", exLv1).length === 0, "Lv1ではEXドライブ起動不可")

    // 自分のアタックステップでは使えない
    const sOwn = game("exd-own-turn")
    const exOwn = mk(EXG01, 3)
    sOwn.players.p1.field.spirits.push(exOwn)
    enterOppAttackFlash(sOwn, "p1")
    sOwn.priorityPlayer = "p1"
    assert(activatableAbilities(sOwn, "p1", exOwn).length === 0, "自分のアタックステップではEXドライブ起動不可")

    // デッキちょうどN枚・トラッシュ0枚でも使える（除外0枚）
    const sZero = game("exd-zero-exclude")
    const exZero = mk(EXG01, 3)
    sZero.players.p1.field.spirits.push(exZero)
    sZero.players.p1.deck = [MAGIC, NEXUS, BRAVE, HIGH_COST, ULT, VANILLA, VANILLA, VANILLA] // ちょうど8枚
    sZero.players.p1.trashCards = []
    enterOppAttackFlash(sZero, "p2")
    assert(activatableAbilities(sZero, "p1", exZero).some((a) => a.effectId === "P17-EXG01-e2"), "デッキちょうど8枚・トラッシュ0枚でも起動候補に出る")
    const errZero = handleAction(sZero, "p1", { type: "activateAbility", instanceId: exZero.instanceId, effectId: "P17-EXG01-e2" })
    assert(errZero === null, `デッキちょうど8枚で発動できる: ${errZero}`)
    assert(sZero.players.p1.excludedCards.length === 0, "デッキ8枚・トラッシュ0枚なら除外0枚")

    // 2回目（同カード・別EXドライブカード）は不可、相手は別枠で使える（Q18059・Q18060）
    const exOther = mk(EXG02, 4) // Lv2
    sZero.players.p1.field.spirits.push(exOther)
    sZero.priorityPlayer = "p1"
    assert(activatableAbilities(sZero, "p1", exZero).length === 0 && activatableAbilities(sZero, "p1", exOther).length === 0, "1度EXドライブを使うと同じカードも別EXドライブカードも起動不可（Q18059）")
    const err2nd = handleAction(sZero, "p1", { type: "activateAbility", instanceId: exOther.instanceId, effectId: "P17-EXG02-e2" })
    assert(err2nd !== null, "別カードでの2回目EXドライブも拒否される")

    const p2Ex = mk(EXG04, 3) // Lv2
    sZero.players.p2.field.spirits.push(p2Ex)
    enterOppAttackFlash(sZero, "p1")
    assert(activatableAbilities(sZero, "p2", p2Ex).some((a) => a.effectId === "P17-EXG04-e2"), "相手がEXドライブ済みでも自分は使える（Q18060）")

    // デッキ下N枚の順序保持・除外ゾーン公開・trashImmunity もコストとして除外される
    const sOrder = game("exd-order-trash")
    const exOrd = mk(EXG04, 3) // 残り3枚
    sOrder.players.p1.field.spirits.push(exOrd)
    sOrder.players.p1.deck = [VANILLA, VANILLA, MAGIC, NEXUS, BRAVE] // 上2枚除外、下3枚 [MAGIC, NEXUS, BRAVE] が残る
    sOrder.players.p1.trashCards = [TRASH_IMMUNE, HIGH_COST]
    enterOppAttackFlash(sOrder, "p2")
    const errOrd = handleAction(sOrder, "p1", { type: "activateAbility", instanceId: exOrd.instanceId, effectId: "P17-EXG04-e2" })
    assert(errOrd === null, `順序＆trashImmunityテスト発動: ${errOrd}`)
    assert(
        JSON.stringify(sOrder.players.p1.deck) === JSON.stringify([MAGIC, NEXUS, BRAVE]),
        `デッキ下3枚の順序が保たれる（実際=${JSON.stringify(sOrder.players.p1.deck)}）`,
    )
    assert(sOrder.players.p1.trashCards.length === 0, "trashImmunity持ちを含めトラッシュが0枚になる")
    assert(
        sOrder.players.p1.excludedCards.length === 4 && sOrder.players.p1.excludedCards.includes(TRASH_IMMUNE),
        "デッキ上2枚＋トラッシュ2枚＝4枚がexcludedCardsに入る",
    )
    const oppView = viewFor(sOrder, { kind: "player", pid: "p2" })
    assert(oppView.players.p1.excludedCards.length === 4, "除外されたカードは相手ビューからも確認できる（Q18058）")
}

console.log("=== 3. 各カードの【EXドライブ】効果（6枚） ===")
{
    // EXG01: BP30000以下全破壊＋破壊体数までドロー
    const s1 = game("exg01-exd")
    const ex1 = mk(EXG01, 3)
    s1.players.p1.field.spirits.push(ex1)
    s1.players.p1.deck = Array.from({ length: 12 }, () => VANILLA)
    s1.players.p1.trashCards = [MAGIC]
    s1.players.p2.field.spirits.push(mk(VANILLA, 1), mk(HIGH_COST, 1))
    s1.players.p2.field.ultimates.push(mk(ULT, 1))
    enterOppAttackFlash(s1, "p2")
    const err1 = handleAction(s1, "p1", { type: "activateAbility", instanceId: ex1.instanceId, effectId: "P17-EXG01-e2" })
    assert(err1 === null, `EXG01 EXドライブ: ${err1}`)
    assert(s1.players.p2.field.spirits.length === 0 && s1.players.p2.field.ultimates.length === 0, "EXG01: 相手スピリット/アルティメット3体すべて破壊")
    assert(s1.players.p1.hand.length === 3 && s1.players.p1.deck.length === 5, `EXG01: 破壊3体ぶん3枚ドローしてデッキ残り5枚（hand=${s1.players.p1.hand.length}, deck=${s1.players.p1.deck.length}）`)
    assert(s1.players.p1.excludedCards.length === 5, "EXG01: デッキ上4枚＋トラッシュ1枚＝5枚除外")

    // EXG02: 相手手札を2枚になるよう破棄＋破棄枚数ぶん相手コアをリザーブへ（手札5枚→3枚破棄→3コア除去）
    const s2 = game("exg02-exd")
    const ex2 = mk(EXG02, 4)
    s2.players.p1.field.spirits.push(ex2)
    s2.players.p2.hand = [VANILLA, VANILLA, VANILLA, MAGIC, NEXUS]
    const oppSp = mk(HIGH_COST, 4)
    s2.players.p2.field.spirits.push(oppSp)
    const oppResBefore = s2.players.p2.reserve
    enterOppAttackFlash(s2, "p2")
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: ex2.instanceId, effectId: "P17-EXG02-e2" })
    assert(err2 === null, `EXG02 EXドライブ: ${err2}`)
    assert(s2.players.p2.hand.length === 2, `EXG02: 相手手札が2枚になる（実際=${s2.players.p2.hand.length}）`)
    assert(oppSp.cores === 1 && s2.players.p2.reserve === oppResBefore + 3, `EXG02: 3枚破棄でコア3個がリザーブへ（cores=${oppSp.cores}）`)

    // EXG02: 相手手札が2枚以下のとき0枚破棄→コア除去0
    const s2b = game("exg02-exd-le2")
    const ex2b = mk(EXG02, 4)
    s2b.players.p1.field.spirits.push(ex2b)
    s2b.players.p2.hand = [VANILLA, MAGIC]
    const oppSp2 = mk(HIGH_COST, 3)
    s2b.players.p2.field.spirits.push(oppSp2)
    enterOppAttackFlash(s2b, "p2")
    const err2b = handleAction(s2b, "p1", { type: "activateAbility", instanceId: ex2b.instanceId, effectId: "P17-EXG02-e2" })
    assert(err2b === null, `EXG02 手札2枚以下: ${err2b}`)
    assert(s2b.players.p2.hand.length === 2 && oppSp2.cores === 3, "EXG02: 手札2枚以下なら破棄0・コア除去0")

    // EXG03: 好きなだけ疲労→ゲーム中回復不可（離れても継続・新規召喚は回復・超装甲:緑で回復可 Q18076）→相手トラッシュ全除外
    const s3 = game("exg03-exd")
    const ex3 = mk(EXG03, 3)
    s3.players.p1.field.spirits.push(ex3)
    const oppA = mk(VANILLA, 1)
    const oppArmor = mk(CHO_ARMOR_GREEN, 1) // 解決時はLv1（超装甲なし）
    s3.players.p2.field.spirits.push(oppA, oppArmor)
    s3.players.p2.trashCards = [MAGIC, NEXUS]
    enterOppAttackFlash(s3, "p2")
    const err3 = handleAction(s3, "p1", { type: "activateAbility", instanceId: ex3.instanceId, effectId: "P17-EXG03-e2" })
    assert(err3 === null, `EXG03 EXドライブ: ${err3}`)
    assert(oppA.isRested && oppArmor.isRested, "EXG03: 相手スピリットが疲労")
    assert(s3.players.p2.trashCards.length === 0 && s3.players.p2.excludedCards.length === 2, "EXG03: 相手トラッシュすべて除外")

    // EXG03 が場を離れても、次のターンになっても回復しない。後から出たスピリットは回復する
    s3.players.p1.field.spirits = []
    const oppNew = mk(VANILLA, 1)
    oppNew.isRested = true
    s3.players.p2.field.spirits.push(oppNew)
    runRefresh(s3, "p2")
    assert(oppA.isRested, "EXG03: 発生源が場を離れても対象はリフレッシュステップで回復しない")
    assert(oppArmor.isRested, "EXG03: Lv1（超装甲なし）のBS39-029は回復しない")
    assert(!oppNew.isRested, "EXG03: 解決後に場に出たスピリットは回復する")

    // Q18076: BS39-029 がLv2（【超装甲：赤/緑】）を得ている間は回復できる
    oppArmor.cores = 2
    refreshLevelAsOverrides(s3)
    runRefresh(s3, "p2")
    assert(!oppArmor.isRested, "Q18076: 【超装甲：緑】を得たBS39-029は回復できるようになる")

    // 再びLv1に戻すと（超装甲を失うと）回復できなくなる
    oppArmor.isRested = true
    oppArmor.cores = 1
    refreshLevelAsOverrides(s3)
    runRefresh(s3, "p2")
    assert(oppArmor.isRested, "Q18076: 【超装甲：緑】を失うと再び回復できなくなる")

    // EXG04: 相手のスピリット/アルティメット/ネクサス全手札戻し（合体ブレイヴは残せずトラッシュ）→バトル終了
    const s4 = game("exg04-exd")
    const ex4 = mk(EXG04, 3)
    s4.players.p1.field.spirits.push(ex4)
    const oppHost = mk(HIGH_COST, 2)
    const oppBrave = mk(BRAVE, 0)
    oppHost.braveRefs = [{ slot: "single", instanceId: oppBrave.instanceId }]
    s4.players.p2.field.spirits.push(oppHost)
    s4.players.p2.field.combinedBraves.push(oppBrave)
    s4.players.p2.field.ultimates.push(mk(ULT, 1))
    s4.players.p2.field.nexuses.push(mk(NEXUS, 1))
    enterOppAttackFlash(s4, "p2")
    const err4 = handleAction(s4, "p1", { type: "activateAbility", instanceId: ex4.instanceId, effectId: "P17-EXG04-e2" })
    assert(err4 === null, `EXG04 EXドライブ: ${err4}`)
    assert(
        s4.players.p2.field.spirits.length === 0 &&
            s4.players.p2.field.ultimates.length === 0 &&
            s4.players.p2.field.nexuses.length === 0 &&
            s4.players.p2.field.combinedBraves.length === 0,
        "EXG04: 相手のスピリット/アルティメット/ネクサスがすべて場を離れ、ブレイヴも残らない",
    )
    assert(s4.players.p2.hand.includes(BRAVE), "EXG04: 合体ブレイヴはフィールドに残せずホストと一緒に手札に戻る")
    assert(s4.players.p2.hand.includes(HIGH_COST) && s4.players.p2.hand.includes(ULT) && s4.players.p2.hand.includes(NEXUS), "EXG04: スピリット/アルティメット/ネクサスが手札に戻る")
    assert(s4.battle === null, "EXG04: バトルがただちに終了する")

    // EXG05: このターンの間、相手スピリット/アルティメットすべてのシンボル0→自分のライフが5になるようボイドから置く
    const s5 = game("exg05-exd")
    const ex5 = mk(EXG05, 4)
    s5.players.p1.field.spirits.push(ex5)
    s5.players.p1.life = 2
    const oppS = mk(HIGH_COST, 1)
    const oppU = mk(ULT, 1)
    s5.players.p2.field.spirits.push(oppS)
    s5.players.p2.field.ultimates.push(oppU)
    enterOppAttackFlash(s5, "p2")
    const err5 = handleAction(s5, "p1", { type: "activateAbility", instanceId: ex5.instanceId, effectId: "P17-EXG05-e2" })
    assert(err5 === null, `EXG05 EXドライブ: ${err5}`)
    assert(instanceSymbolCount(oppS) === 0 && instanceSymbolCount(oppU) === 0, "EXG05: 相手スピリット/アルティメットのシンボルが0になる")
    assert(s5.players.p1.life === 5, `EXG05: ライフ2→5に回復（実際=${s5.players.p1.life}）`)

    // EXG06: 相手デッキ上から10枚破棄→マジックありでターン終了／なしでターン継続
    const s6Hit = game("exg06-exd-hit")
    const ex6Hit = mk(EXG06, 4)
    s6Hit.players.p1.field.spirits.push(ex6Hit)
    s6Hit.players.p2.deck = [VANILLA, VANILLA, MAGIC, ...Array.from({ length: 12 }, () => VANILLA)]
    enterOppAttackFlash(s6Hit, "p2")
    const turnBefore = s6Hit.turn
    const err6Hit = handleAction(s6Hit, "p1", { type: "activateAbility", instanceId: ex6Hit.instanceId, effectId: "P17-EXG06-e2" })
    assert(err6Hit === null, `EXG06 マジック破棄あり: ${err6Hit}`)
    assert(s6Hit.players.p2.trashCards.length === 10, "EXG06: 相手デッキ上から10枚破棄")
    assert(s6Hit.turn > turnBefore || s6Hit.turnPlayer === "p1", "EXG06: マジックが破棄されたのでターンが終了した")

    const s6Miss = game("exg06-exd-miss")
    const ex6Miss = mk(EXG06, 4)
    s6Miss.players.p1.field.spirits.push(ex6Miss)
    s6Miss.players.p2.deck = Array.from({ length: 15 }, () => VANILLA)
    enterOppAttackFlash(s6Miss, "p2")
    const err6Miss = handleAction(s6Miss, "p1", { type: "activateAbility", instanceId: ex6Miss.instanceId, effectId: "P17-EXG06-e2" })
    assert(err6Miss === null, `EXG06 マジック破棄なし: ${err6Miss}`)
    assert(s6Miss.players.p2.trashCards.length === 10, "EXG06: 相手デッキ上から10枚破棄")
    assert(s6Miss.turnPlayer === "p2" && s6Miss.phase === "attack", "EXG06: マジックが無かったのでターンは終了しない")
}

console.log("=== 4. 対話モード（確認プロンプト・キャンセル巻き戻し・途中選択と再開） ===")
{
    // 確認→キャンセル→何も除外されず使用回数も戻って再発動可能→承認→EXG01のドロー枚数選択（0〜N枚）
    const s = game("exd-interactive-exg01", true)
    const ex1 = mk(EXG01, 3)
    s.players.p1.field.spirits.push(ex1)
    s.players.p1.deck = Array.from({ length: 12 }, () => VANILLA)
    s.players.p1.trashCards = [MAGIC, NEXUS]
    s.players.p2.field.spirits.push(mk(VANILLA, 1), mk(HIGH_COST, 1))
    enterOppAttackFlash(s, "p2")

    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: ex1.instanceId, effectId: "P17-EXG01-e2" })
    assert(err1 === null, `対話EXG01起動: ${err1}`)
    assert(s.pendingChoice !== null && s.pendingChoice.confirm === true, "確認待ちが出る")
    assert(
        s.pendingChoice!.prompt.includes("デッキ4枚・トラッシュ2枚をゲームから除外します"),
        `確認文に除外枚数が表示される（実際=${s.pendingChoice!.prompt}）`,
    )

    // キャンセル
    const errCancel = handleAction(s, "p1", { type: "resolveChoice" })
    assert(errCancel === null, `確認キャンセル: ${errCancel}`)
    assert(s.pendingChoice === null, "キャンセルでpendingChoiceが閉じる")
    assert(s.players.p1.deck.length === 12 && s.players.p1.trashCards.length === 2 && s.players.p1.excludedCards.length === 0, "キャンセル時は何も除外されない")
    assert(!s.players.p1.usedOncePerGameKeywords?.includes("exDrive"), "キャンセル時はゲーム1回が消費されない")

    // 再発動→承認→2体破壊→ドロー枚数選択（0〜2枚）→1枚選ぶ
    s.priorityPlayer = "p1"
    const err2 = handleAction(s, "p1", { type: "activateAbility", instanceId: ex1.instanceId, effectId: "P17-EXG01-e2" })
    assert(err2 === null && s.pendingChoice?.confirm === true, "キャンセル後に再発動できる")
    const errOk = handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    assert(errOk === null, `確認承認: ${errOk}`)
    assert(s.players.p1.excludedCards.length === 6 && s.players.p1.deck.length === 8, "承認でコスト除外が実行された")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option" && s.pendingChoice.options?.join(",") === "0枚,1枚,2枚", `EXG01のドロー枚数選択（0〜2枚）が出る（実際=${s.pendingChoice?.options?.join(",")}）`)

    const errPick = handleAction(s, "p1", { type: "resolveChoice", option: "1枚" })
    assert(errPick === null, `ドロー1枚選択: ${errPick}`)
    assert(s.pendingChoice === null && s.players.p1.hand.length === 1 && s.players.p1.deck.length === 7, "1枚だけドローして解決完了")

    // 対話モード EXG02：承認後にコア除去の配分選択を挟んで再開する
    const s2 = game("exd-interactive-exg02", true)
    const ex2 = mk(EXG02, 4)
    s2.players.p1.field.spirits.push(ex2)
    s2.players.p2.hand = [VANILLA, VANILLA, MAGIC] // 1枚破棄→1コア除去
    const opp1 = mk(VANILLA, 2)
    const opp2 = mk(HIGH_COST, 2)
    s2.players.p2.field.spirits.push(opp1, opp2)
    enterOppAttackFlash(s2, "p2")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: ex2.instanceId, effectId: "P17-EXG02-e2" }) === null, "対話EXG02起動")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "発動する" }) === null, "対話EXG02承認")
    assert(s2.pendingChoice !== null && s2.pendingChoice.candidates.includes(opp2.instanceId), "EXG02: コア除去先選択が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: opp2.instanceId }) === null, "EXG02: コア除去先選択")
    assert(s2.pendingChoice === null && opp2.cores === 1, "EXG02: 選んだ相手スピリットから1コア除去して完了")

    // 対話モード EXG03：承認後に疲労対象の任意選択→完了でゲーム中回復不可＆相手トラッシュ除外まで届く
    const s3 = game("exd-interactive-exg03", true)
    const ex3 = mk(EXG03, 3)
    s3.players.p1.field.spirits.push(ex3)
    const oppRest1 = mk(VANILLA, 1)
    const oppRest2 = mk(HIGH_COST, 1)
    s3.players.p2.field.spirits.push(oppRest1, oppRest2)
    s3.players.p2.trashCards = [MAGIC]
    enterOppAttackFlash(s3, "p2")
    // enterOppAttackFlash が oppRest1 をアタック疲労させるので、oppRest2 が回復状態・さらに回復スピリットをもう1体足す
    const oppRest3 = mk(VANILLA, 1)
    s3.players.p2.field.spirits.push(oppRest3)
    assert(handleAction(s3, "p1", { type: "activateAbility", instanceId: ex3.instanceId, effectId: "P17-EXG03-e2" }) === null, "対話EXG03起動")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: "発動する" }) === null, "対話EXG03承認")
    assert(s3.pendingChoice !== null && s3.pendingChoice.candidates.includes(oppRest2.instanceId), "EXG03: 疲労対象選択が出る")
    assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: oppRest2.instanceId }) === null, "EXG03: 1体目を疲労選択")
    // 2体目の疲労選択で終了して続きへ進める
    if (s3.pendingChoice) {
        assert(handleAction(s3, "p1", { type: "resolveChoice" }) === null, "EXG03: 好きなだけ疲労を終了")
    }
    assert(s3.pendingChoice === null, "EXG03: 解決完了")
    assert(oppRest2.isRested && !oppRest3.isRested, "EXG03: 選んだoppRest2だけ疲労、oppRest3は回復のまま")
    assert(s3.players.p2.trashCards.length === 0 && s3.players.p2.excludedCards.includes(MAGIC), "EXG03: 相手トラッシュ全除外まで完了")
    runRefresh(s3, "p2")
    assert(oppRest1.isRested && oppRest2.isRested, "EXG03: このとき疲労していたoppRest1・oppRest2は回復不可")
}

console.log("part1956 通過 ✅")
