// smoke パート2009（BS44 u07・BS45 u04・BS46 u03：S5/S6/F44-3/F44-4/F44-7/F44-12/F44-14 と全12枚28エントリ）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { directAttackFilter, instanceSymbolMarks } from "../../shared/rules"
import { matchesDirectedAttackFilter } from "../../shared/block"
import { summonMinCores } from "../../shared/rules/summonLevelCost"
import type { Color, CardType } from "../../server/src/type"

// 対象12枚
const BS44_002 = "BS44-002" // ウィンター・トライアングル・ドラゴン
const BS44_008 = "BS44-008" // 噴火恐龍ステゴ・イラプト
const BS44_011 = "BS44-011" // クリスタル・ジークフリードラゴン
const BS44_020 = "BS44-020" // エジット・グラデュエーター
const BS44_028 = "BS44-028" // ストレチア・バンディクー
const BS44_032 = "BS44-032" // 英雄獣 弓将パンダロ・クロス
const BS44_089 = "BS44-089" // 英雄獣の雄叫び
const BS45_004 = "BS45-004" // サンダー・Z・バイソン
const BS46_006 = "BS46-006" // サンダー・Z・ウルフ
const BS46_007 = "BS46-007" // 高速の壬獣皇ライガルド
const BS46_008 = "BS46-008" // サンダー・Z・クレイン
const BS46_011 = "BS46-011" // サンダー・Z・フォックス

// 補助カード
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const ON_DESTROY_SPIRIT = "BS01-032" // Lv2破壊時に自身を手札に戻す（紫・Lv2 BP5000）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス）
const OWN_HAND_DISCARD_MAGIC = "BS01-138" // メイン：自分の手札すべてを破棄
const ARMOR_RED = "BS02-040" // 【装甲：赤】
const HEAVY_ARMOR_RED = "BS36-031" // 【重装甲：赤/黄】
const SUPER_ARMOR_RED = "BS25-033" // 【超装甲：赤/紫】
const FULL_IMMUNE = "BS04-043" // 相手のスピリット/マジックの効果を受けない
const KOURIN_SIEGFRIED = "BS40-X01" // 煌龍皇シン・ジークフリード（《煌臨》・カード名に「ジークフリード」）
const KOURIN_OTHER = "BS43-003" // 星竜・《煌臨》（「ジークフリード」を含まない）
const KOURIN_EARTH_DRAGON = "BS43-008" // 恐龍同盟アクロカントレックス（地竜・《煌臨》）
const ON_DESTROY_ULTIMATE = "BS25-055" // アルティメット・ベリト（アルティメット・Lv4 BP12000・破壊時Uトリガー）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BS44_002).name === "ウィンター・トライアングル・ドラゴン", "BS44-002確認")
    assert(getCard(BS44_008).name === "噴火恐龍ステゴ・イラプト", "BS44-008確認")
    assert(getCard(BS44_011).name === "クリスタル・ジークフリードラゴン", "BS44-011確認")
    assert(getCard(BS44_020).name === "エジット・グラデュエーター", "BS44-020確認")
    assert(getCard(BS44_028).name === "ストレチア・バンディクー", "BS44-028確認")
    assert(getCard(BS44_032).name === "英雄獣 弓将パンダロ・クロス", "BS44-032確認")
    assert(getCard(BS44_089).name === "英雄獣の雄叫び", "BS44-089確認")
    assert(getCard(BS45_004).name === "サンダー・Z・バイソン", "BS45-004確認")
    assert(getCard(BS46_006).name === "サンダー・Z・ウルフ", "BS46-006確認")
    assert(getCard(BS46_007).name === "高速の壬獣皇ライガルド", "BS46-007確認")
    assert(getCard(BS46_008).name === "サンダー・Z・クレイン", "BS46-008確認")
    assert(getCard(BS46_011).name === "サンダー・Z・フォックス", "BS46-011確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 2, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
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

function closeFlash(s: GameState) {
    let guard = 0
    while (s.isFlashTiming && s.battle && guard++ < 10) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
}

function withSource(
    s: GameState,
    src: { pid: PlayerId; type: CardType; colors: Color[]; instanceId?: string },
    fn: () => void,
) {
    const prev = s.currentEffectSource
    s.currentEffectSource = src
    try {
        fn()
    } finally {
        if (prev === undefined) delete s.currentEffectSource
        else s.currentEffectSource = prev
    }
}

console.log("=== 1. S5: 指定アタックの装甲無視（BS45-004 / BS46-006 / BS46-007） ===")
{
    // 1a. BS45-004: Lv2で【装甲：赤】【重装甲：赤】【超装甲：赤】を貫通、Lv1では防がれる、一般耐性はLv2でも防がれる
    const s = game("s5-bs45-004")
    const bison = putSpirit(s, "p1", BS45_004, 2) // Lv2
    const oppArmor = putSpirit(s, "p2", ARMOR_RED, 1)
    const oppHeavy = putSpirit(s, "p2", HEAVY_ARMOR_RED, 1)
    const oppSuper = putSpirit(s, "p2", SUPER_ARMOR_RED, 1)
    const oppImmune = putSpirit(s, "p2", FULL_IMMUNE, 1)
    s.phase = "attack"
    refreshLevelAsOverrides(s)

    const fLv2 = directAttackFilter(s, "p1", bison)
    assert(fLv2 !== null && fLv2.ignoresArmor === true, "BS45-004 Lv2でignoresArmorが立つ")
    assert(matchesDirectedAttackFilter(fLv2!, oppArmor, s, "p2", { pid: "p1", inst: bison }) === null, "BS45-004 Lv2は【装甲：赤】を指定できる")
    assert(matchesDirectedAttackFilter(fLv2!, oppHeavy, s, "p2", { pid: "p1", inst: bison }) === null, "BS45-004 Lv2は【重装甲：赤】を指定できる")
    assert(matchesDirectedAttackFilter(fLv2!, oppSuper, s, "p2", { pid: "p1", inst: bison }) === null, "BS45-004 Lv2は【超装甲：赤】を指定できる")
    assert(matchesDirectedAttackFilter(fLv2!, oppImmune, s, "p2", { pid: "p1", inst: bison }) !== null, "BS45-004 Lv2でも「効果を受けない」は指定できない")

    // デッキの下から1枚ドロー（BS45-004-e1）と実アタック（BS45-004-e2・e3）
    s.players.p1.deck = [VANILLA, VANILLA, BS44_089]
    const atkRes = handleAction(s, "p1", { type: "attack", instanceId: bison.instanceId, targetSpiritInstanceId: oppArmor.instanceId })
    assert(atkRes === null, "BS45-004 Lv2が【装甲：赤】を指定アタック成功")
    assert(s.players.p1.hand.includes(BS44_089), "BS45-004-e1：デッキの下のカードを1枚ドローした")

    // Lv1では【装甲：赤】に防がれる（条件を1つ外す）
    const sLv1 = game("s5-bs45-004-lv1")
    const bisonLv1 = putSpirit(sLv1, "p1", BS45_004, 1) // Lv1
    const oppArmor1 = putSpirit(sLv1, "p2", ARMOR_RED, 1)
    sLv1.phase = "attack"
    refreshLevelAsOverrides(sLv1)
    const fLv1 = directAttackFilter(sLv1, "p1", bisonLv1)
    assert(fLv1 !== null && fLv1.ignoresArmor !== true, "BS45-004 Lv1ではignoresArmorが立たない")
    assert(matchesDirectedAttackFilter(fLv1!, oppArmor1, sLv1, "p2", { pid: "p1", inst: bisonLv1 }) !== null, "BS45-004 Lv1は【装甲：赤】を指定できない")
}

{
    // 1b. BS46-006: 皇獣すべてに directAttackIgnoresArmor 付与（指定アタック自体は付与しない）＋ Lv2アタック時ドロー＆ターン1回復
    const s = game("s5-bs46-006")
    const wolf = putSpirit(s, "p1", BS46_006, 3) // Lv2 (BP6000)
    const bisonLv1 = putSpirit(s, "p1", BS45_004, 1) // 皇獣・Lv1（本来は装甲貫通なし）
    const noDirectBeast = putSpirit(s, "p1", BS46_008, 1) // 皇獣だが指定アタックなし
    const oppArmor = putSpirit(s, "p2", ARMOR_RED, 1)
    const oppLow = putSpirit(s, "p2", VANILLA, 1)
    s.phase = "attack"
    refreshLevelAsOverrides(s)

    const fBison = directAttackFilter(s, "p1", bisonLv1)
    assert(fBison !== null && fBison.ignoresArmor === true, "BS46-006-e1によりLv1バイソンもignoresArmorを得る")
    assert(matchesDirectedAttackFilter(fBison!, oppArmor, s, "p2", { pid: "p1", inst: bisonLv1 }) === null, "BS46-006-e1によりLv1バイソンが【装甲：赤】を指定できる")
    assert(directAttackFilter(s, "p1", noDirectBeast) === null, "指定アタックを持たない皇獣には指定アタック自体は付かない")

    // BS46-006 自身のアタック：指定アタック（e2）＋1ドロー＆ターン1回復（e3）
    const handBefore = s.players.p1.hand.length
    const r1 = handleAction(s, "p1", { type: "attack", instanceId: wolf.instanceId, targetSpiritInstanceId: oppLow.instanceId })
    assert(r1 === null, "BS46-006 指定アタック1回目成功")
    assert(s.players.p1.hand.length === handBefore + 1, "BS46-006-e3：1回目アタックで1枚ドロー")
    assert(wolf.isRested === false, "BS46-006-e3：1回目アタックで回復した")
    closeFlash(s)
    // バトル終了後、2回目のアタック：ドローはできるが回復はしない（ターンに1回）
    const r2 = handleAction(s, "p1", { type: "attack", instanceId: wolf.instanceId })
    assert(r2 === null, "BS46-006 2回目アタック成功")
    assert(s.players.p1.hand.length === handBefore + 2, "BS46-006-e3：2回目アタックでも1枚ドロー")
    assert(wolf.isRested === true, "BS46-006-e3：2回目アタックでは回復しない（ターンに1回）")
}

{
    // 1c. BS46-007: 皇獣1体につきBP+2000（e1）＋装甲無視指定アタック（e2）＋Lv2アタック時BP5000以下破壊（e3、装甲には防がれる）
    const s = game("s5-bs46-007")
    const raigard = putSpirit(s, "p1", BS46_007, 3) // Lv2 (素BP5000)
    putSpirit(s, "p1", BS45_004, 1) // 皇獣2体目
    const oppArmor = putSpirit(s, "p2", ARMOR_RED, 1) // BP3000・【装甲：赤】
    const oppLow = putSpirit(s, "p2", VANILLA, 1) // BP1000
    s.phase = "attack"
    refreshLevelAsOverrides(s)

    assert(effectiveBp(s, "p1", raigard) === 5000 + 2000 * 2, "BS46-007-e1：皇獣2体でBP+4000（9000）")
    const fRaigard = directAttackFilter(s, "p1", raigard)
    assert(fRaigard !== null && fRaigard.ignoresArmor === true, "BS46-007-e2：ignoresArmorあり")
    assert(matchesDirectedAttackFilter(fRaigard!, oppArmor, s, "p2", { pid: "p1", inst: raigard }) === null, "BS46-007-e2：【装甲：赤】を指定できる")
    const r = handleAction(s, "p1", { type: "attack", instanceId: raigard.instanceId, targetSpiritInstanceId: oppArmor.instanceId })
    assert(r === null, "BS46-007 指定アタック成功")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppLow.instanceId), "BS46-007-e3：BP5000以下の相手スピリットを破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === oppArmor.instanceId), "BS46-007-e3：指定アタック以外の破壊効果は【装甲：赤】で防がれる")
}

console.log("=== 2. S6: 破壊した相手スピリット/アルティメットの効果無効（BS44-002 / BS46-008 / BS46-011） ===")
{
    // 2a. BS44-002: 召喚時（ネクサス破壊＋他星竜ありでBP5000以下2体破壊）＋Lv2自身の効果/バトル破壊で相手破壊時無効
    const s = game("s6-bs44-002-effect")
    putSpirit(s, "p1", KOURIN_OTHER, 1) // 星竜の他スピリット
    const oppNex = putNexus(s, "p2", NEXUS, 0)
    const oppOnDest = putSpirit(s, "p2", ON_DESTROY_SPIRIT, 3) // Lv2 BP5000（破壊時：手札に戻る）
    const oppVan = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(BS44_002)
    const sumRes = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) // Lv2で召喚
    assert(sumRes === null, "BS44-002 Lv2召喚成功")
    assert(!s.players.p2.field.nexuses.some((n) => n.instanceId === oppNex.instanceId), "BS44-002-e1：相手ネクサス破壊")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppVan.instanceId), "BS44-002-e1：他星竜ありで相手スピリット破壊")
    assert(!s.players.p2.hand.includes(ON_DESTROY_SPIRIT) && s.players.p2.trashCards.includes(ON_DESTROY_SPIRIT), "BS44-002-e2：Lv2召喚時効果で破壊した相手の破壊時効果は発揮されずトラッシュへ")

    // バトル破壊でも無効（Lv3 BP5000で相手Lv2 BP5000と相打ち）
    const sBat = game("s6-bs44-002-battle")
    const tri = putSpirit(sBat, "p1", BS44_002, 4) // Lv3 BP5000
    const oppD = putSpirit(sBat, "p2", ON_DESTROY_SPIRIT, 3) // Lv2 BP5000
    sBat.phase = "attack"
    handleAction(sBat, "p1", { type: "attack", instanceId: tri.instanceId })
    closeFlash(sBat)
    handleAction(sBat, "p2", { type: "block", instanceId: oppD.instanceId })
    closeFlash(sBat)
    assert(!sBat.players.p2.hand.includes(ON_DESTROY_SPIRIT) && sBat.players.p2.trashCards.includes(ON_DESTROY_SPIRIT), "BS44-002-e2：バトル破壊でも相手の破壊時効果を発揮させない")

    // 負例：Lv1では無効化しない（破壊時効果が働いて手札に戻る）
    const sLv1 = game("s6-bs44-002-lv1")
    putSpirit(sLv1, "p1", KOURIN_OTHER, 1)
    putSpirit(sLv1, "p2", ON_DESTROY_SPIRIT, 3)
    sLv1.players.p1.hand.push(BS44_002)
    handleAction(sLv1, "p1", { type: "summon", handIndex: 0, cores: 1 }) // Lv1で召喚
    assert(sLv1.players.p2.hand.includes(ON_DESTROY_SPIRIT), "BS44-002 Lv1では相手の破壊時効果は通常どおり発揮する")
}

{
    // 2b. BS46-008: 召喚時（BP7000以下スピリット/BP12000以下アルティメット破壊→トラッシュ非ソウルコア3個まで）＋自分ターン皇獣の破壊で効果無効
    const s = game("s6-bs46-008")
    putNexus(s, "p1", NEXUS, 0)
    putNexus(s, "p1", NEXUS, 0)
    putNexus(s, "p1", NEXUS, 0) // 赤軽減3つ→コスト5を2で支払い、通常コア2個がトラッシュへ
    s.players.p1.trashCores = 1 // 召喚前はソウルコア1個のみ
    s.players.p1.soulCore = { zone: "trash" }
    const oppUlt = putUltimate(s, "p2", ON_DESTROY_ULTIMATE, 2) // Lv4 BP12000
    s.players.p1.hand.push(BS46_008)
    const sumRes = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sumRes === null, "BS46-008 召喚成功")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "BS46-008-e1：BP12000以下の相手アルティメットを破壊")
    const crane = s.players.p1.field.spirits.find((x) => x.cardId === BS46_008)!
    assert(crane.cores === 3 && s.players.p1.soulCore?.zone === "trash", "BS46-008-e1：トラッシュのソウルコア以外のコア2個を自身に置いた")

    // 自分ターン：別の皇獣スピリット（BS45-004 Lv3 BP8000）がバトル破壊した相手スピリットの破壊時効果を抑止
    const bison = putSpirit(s, "p1", BS45_004, 6) // 皇獣・Lv3 BP8000
    const oppD = putSpirit(s, "p2", ON_DESTROY_SPIRIT, 3) // Lv2 BP5000
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: bison.instanceId })
    closeFlash(s)
    handleAction(s, "p2", { type: "block", instanceId: oppD.instanceId })
    closeFlash(s)
    assert(!s.players.p2.hand.includes(ON_DESTROY_SPIRIT) && s.players.p2.trashCards.includes(ON_DESTROY_SPIRIT), "BS46-008-e2：自分ターンに皇獣スピリットがバトル破壊した相手の効果を発揮させない")

    // 負例1：相手ターンでは働かない
    const sOpp = game("s6-bs46-008-opp-turn")
    putSpirit(sOpp, "p1", BS46_008, 1)
    const bisonDef = putSpirit(sOpp, "p1", BS45_004, 6) // Lv3 BP8000
    const oppAtk = putSpirit(sOpp, "p2", ON_DESTROY_SPIRIT, 3) // Lv2 BP5000
    sOpp.turnPlayer = "p2"
    sOpp.phase = "attack"
    handleAction(sOpp, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    closeFlash(sOpp)
    handleAction(sOpp, "p1", { type: "block", instanceId: bisonDef.instanceId })
    closeFlash(sOpp)
    assert(sOpp.players.p2.hand.includes(ON_DESTROY_SPIRIT), "BS46-008-e2：相手ターンでは相手の破壊時効果を抑止しない")

    // 負例2（Q7441）：手札からのアクセル（sourceType: "magic"、盤面個体なし）による破壊は皇獣スピリットの効果ではないので抑止しない
    const sAcc = game("s6-bs46-008-q7441")
    putSpirit(sAcc, "p1", BS46_008, 1)
    const oppD2 = putSpirit(sAcc, "p2", ON_DESTROY_SPIRIT, 3)
    withSource(sAcc, { pid: "p1", type: "magic", colors: ["red"] }, () => {
        destroySpirit(sAcc, "p2", oppD2.instanceId, "destroy", { sourcePid: "p1", sourceType: "magic", sourceColors: ["red"] })
    })
    assert(sAcc.players.p2.hand.includes(ON_DESTROY_SPIRIT), "BS46-008-e2：手札アクセル等マジック扱いの破壊は抑止しない（Q7441）")
}

{
    // 2c. BS46-011: 自身が破壊したスピリット/アルティメットの効果無効（e1）＋指定アタック（e2）＋Lv2アタック中BP+5000（e3）
    const s = game("s6-bs46-011")
    const fox = putSpirit(s, "p1", BS46_011, 3) // Lv2 素BP8000（アタック中BP13000）
    const oppUlt = putUltimate(s, "p2", ON_DESTROY_ULTIMATE, 2) // Lv4 BP12000（破壊時Uトリガー）
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const r = handleAction(s, "p1", { type: "attack", instanceId: fox.instanceId, targetSpiritInstanceId: oppUlt.instanceId })
    assert(r === null, "BS46-011-e2：相手アルティメットを指定してアタック成功")
    assert(effectiveBp(s, "p1", fox) === 13000, "BS46-011-e3：Lv2アタック中BP+5000（13000）")
    const deckBefore = s.players.p1.deck.length
    closeFlash(s)
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "BS46-011がバトルでアルティメットを破壊")
    assert(s.players.p1.deck.length === deckBefore, "BS46-011-e1：破壊したアルティメットの破壊時Uトリガーが発揮されなかった")
}

console.log("=== 3. F44-7: 自身のLv1コスト0（BS44-020） ===")
{
    const s = game("f44-7-bs44-020")
    // 負例（Q7182）：召喚時は維持コア1個以上必要（コスト4ぴったりだと置けるコアが0個で召喚不可）
    assert(summonMinCores(s, "p1", getCard(BS44_020)) === 1, "BS44-020：召喚時は維持コア1個以上必要（Q7182）")
    s.players.p1.reserve = 4
    s.players.p1.hand.push(BS44_020)
    const failZero = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 0 })
    assert(failZero !== null, "BS44-020：コア0個では召喚できない")

    // 正例（Q7183）：召喚後にコアを0個にしても消滅せずLv1で残る
    s.players.p1.reserve = 12
    const okSum = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(okSum === null, "BS44-020：コア1個で召喚成功")
    const glad = s.players.p1.field.spirits.find((x) => x.cardId === BS44_020)!
    const moveRes = handleAction(s, "p1", { type: "moveCore", instanceId: glad.instanceId, direction: "remove" })
    assert(moveRes === null, "BS44-020からコア1個をリザーブへ移動")
    assert(glad.cores === 0, "コアが0個になった")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === glad.instanceId), "BS44-020-e1：コア0個でも消滅しない（Q7183）")
    assert(currentLevel(glad).level === 1, "BS44-020-e1：コア0個でもLv1")

    // BS44-020-e2：エンドステップにコア0個なら破壊される
    s.phase = "attack"
    handleAction(s, "p1", { type: "endTurn" }) // end step
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === glad.instanceId), "BS44-020-e2：エンドステップにコア0個で破壊された")

    // コア1個あるときはエンドステップでも破壊されない
    const sStay = game("f44-7-bs44-020-stay")
    const gladStay = putSpirit(sStay, "p1", BS44_020, 1)
    sStay.phase = "attack"
    handleAction(sStay, "p1", { type: "endTurn" })
    assert(sStay.players.p1.field.spirits.some((x) => x.instanceId === gladStay.instanceId), "BS44-020-e2：コア1個あればエンドステップで破壊されない")
}

console.log("=== 4. BS44-028: 相手の効果でフィールドを離れるとき2体疲労 ===")
{
    // 正例1：相手の効果による破壊
    const s1 = game("bs44-028-destroy")
    const bandi = putSpirit(s1, "p1", BS44_028, 1)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    const opp2 = putSpirit(s1, "p2", VANILLA, 1)
    withSource(s1, { pid: "p2", type: "spirit", colors: ["red"] }, () => {
        destroySpirit(s1, "p1", bandi.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    })
    assert(opp1.isRested && opp2.isRested, "BS44-028-e1：相手の効果による破壊で相手2体を疲労")

    // 正例2：相手の効果による消滅
    const s2 = game("bs44-028-vanish")
    putSpirit(s2, "p1", BS44_028, 1)
    const opp2a = putSpirit(s2, "p2", VANILLA, 1)
    const opp2b = putSpirit(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2a, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(opp2a.isRested && opp2b.isRested, "BS44-028-e1：相手の効果による消滅で相手2体を疲労")

    // 正例3：相手の効果による手札戻し
    const s3 = game("bs44-028-return")
    putSpirit(s3, "p1", BS44_028, 1)
    const opp3a = putSpirit(s3, "p2", VANILLA, 1)
    const opp3b = putSpirit(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp3a, { type: "return", to: "hand", count: 1 })
    assert(opp3a.isRested && opp3b.isRested, "BS44-028-e1：相手の効果によるバウンスで相手2体を疲労")

    // 負例：バトル破壊では発火しない
    const s4 = game("bs44-028-battle")
    const bandi4 = putSpirit(s4, "p1", BS44_028, 1) // BP1000
    const opp4a = putSpirit(s4, "p2", BS44_002, 2) // BP4000
    const opp4b = putSpirit(s4, "p2", VANILLA, 1)
    s4.phase = "attack"
    handleAction(s4, "p1", { type: "attack", instanceId: bandi4.instanceId })
    closeFlash(s4)
    handleAction(s4, "p2", { type: "block", instanceId: opp4a.instanceId })
    closeFlash(s4)
    assert(!opp4b.isRested, "BS44-028-e1：バトル破壊では発火しない")
}

console.log("=== 5. F44-12: 手札から相手の効果で破棄されたとき3枚までドロー（BS44-032） ===")
{
    // 正例（対話あり：発揮する）
    const s = game("f44-12-interactive-yes", true)
    s.players.p1.hand = [BS44_032]
    const oppSrc = putSpirit(s, "p2", VANILLA, 1)
    withSource(s, { pid: "p2", type: "spirit", colors: ["purple"], instanceId: oppSrc.instanceId }, () => {
        resolveAction(s, "p2", oppSrc, { type: "discard", from: "hand", side: "opponent", count: 1 })
    })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "BS44-032-e1：対話時に発揮確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "発揮する" })
    // upTo:3 の枚数選択が出たら 3 を選ぶ
    if (s.pendingChoice?.kind === "option") {
        handleAction(s, "p1", { type: "resolveChoice", option: "3枚" })
    }
    assert(s.players.p1.hand.length === 3, "BS44-032-e1：相手の効果で破棄されたとき3枚ドローした")

    // 正例（対話あり：断る）
    const sNo = game("f44-12-interactive-no", true)
    sNo.players.p1.hand = [BS44_032]
    const oppSrc2 = putSpirit(sNo, "p2", VANILLA, 1)
    withSource(sNo, { pid: "p2", type: "spirit", colors: ["purple"], instanceId: oppSrc2.instanceId }, () => {
        resolveAction(sNo, "p2", oppSrc2, { type: "discard", from: "hand", side: "opponent", count: 1 })
    })
    assert(sNo.pendingChoice?.kind === "option", "BS44-032-e1：断る確認が出る")
    handleAction(sNo, "p1", { type: "resolveChoice", option: "発揮しない" })
    assert(sNo.players.p1.hand.length === 0, "BS44-032-e1：断ったときはドローしない")

    // 負例：自分の効果（BS01-138）で手札から破棄しても発火しない
    const sOwn = game("f44-12-own-discard")
    sOwn.players.p1.hand = [OWN_HAND_DISCARD_MAGIC, BS44_032]
    sOwn.players.p2.hand = []
    handleAction(sOwn, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(sOwn.players.p1.hand.length === 0, "BS44-032-e1：自分の効果による破棄では発火しない")

    // BS44-032-e2（召喚時疲労）＋ BS44-032-e3（Lv2アタック時：相手トラッシュ1枚除外→疲労相手1体バウンス）
    const sCard = game("bs44-032-e2-e3")
    const oppTarget = putSpirit(sCard, "p2", VANILLA, 1)
    sCard.players.p2.trashCards.push(NEXUS)
    sCard.players.p1.hand.push(BS44_032)
    handleAction(sCard, "p1", { type: "summon", handIndex: 0, cores: 3 }) // Lv2
    assert(oppTarget.isRested === true, "BS44-032-e2：召喚時に相手スピリット1体を疲労")
    const panda = sCard.players.p1.field.spirits.find((x) => x.cardId === BS44_032)!
    sCard.phase = "attack"
    handleAction(sCard, "p1", { type: "attack", instanceId: panda.instanceId })
    assert(sCard.players.p2.excludedCards.includes(NEXUS), "BS44-032-e3：相手トラッシュのカード1枚を除外")
    assert(!sCard.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId) && sCard.players.p2.hand.includes(VANILLA), "BS44-032-e3：除外したので疲労相手1体を手札に戻した")
}

console.log("=== 6. F44-14: トラッシュ回収拡張（BS44-089） ===")
{
    // 正例1：相手による剣獣の破壊で1枚のみ手札に戻る（トラッシュに2枚あっても同名ターン1回：Q25560）
    const s = game("f44-14-destroy-once", true)
    const kenju = putSpirit(s, "p1", BS44_028, 1) // 剣獣
    s.players.p1.trashCards = [BS44_089, BS44_089]
    withSource(s, { pid: "p2", type: "spirit", colors: ["red"] }, () => {
        destroySpirit(s, "p1", kenju.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    })
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "BS44-089-e1：対話で戻す確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "戻す" })
    assert(s.pendingChoice === null, "BS44-089-e1：同名ターン1回のため2枚目の確認は出ない（Q25560）")
    assert(s.players.p1.hand.filter((id) => id === BS44_089).length === 1, "BS44-089-e1：手札に戻ったのは1枚だけ")
    assert(s.players.p1.trashCards.filter((id) => id === BS44_089).length === 1, "BS44-089-e1：2枚目はトラッシュに残る")

    // 正例2：相手による剣獣の消滅でも戻る
    const sVan = game("f44-14-vanish")
    putSpirit(sVan, "p1", BS44_028, 1)
    const oppP = putSpirit(sVan, "p2", VANILLA, 1)
    sVan.players.p1.trashCards = [BS44_089]
    resolveAction(sVan, "p2", oppP, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1 })
    assert(sVan.players.p1.hand.includes(BS44_089), "BS44-089-e1：相手による剣獣の消滅でも手札に戻る")

    // 負例1：自分の効果による剣獣の破壊では戻らない
    const sOwn = game("f44-14-own-destroy")
    const kenjuOwn = putSpirit(sOwn, "p1", BS44_028, 1)
    sOwn.players.p1.trashCards = [BS44_089]
    destroySpirit(sOwn, "p1", kenjuOwn.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit", sourceColors: ["red"] })
    assert(!sOwn.players.p1.hand.includes(BS44_089), "BS44-089-e1：自分の効果による破壊では戻らない")

    // 負例2：剣獣以外の破壊では戻らない
    const sOther = game("f44-14-non-kenju")
    const nonKenju = putSpirit(sOther, "p1", VANILLA, 1)
    sOther.players.p1.trashCards = [BS44_089]
    withSource(sOther, { pid: "p2", type: "spirit", colors: ["red"] }, () => {
        destroySpirit(sOther, "p1", nonKenju.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    })
    assert(!sOther.players.p1.hand.includes(BS44_089), "BS44-089-e1：剣獣以外の破壊では戻らない")

    // BS44-089-e2：フラッシュで疲労状態の相手スピリット1体を手札に戻す
    const sFlash = game("bs44-089-e2")
    const oppRested = putSpirit(sFlash, "p2", VANILLA, 1, true)
    sFlash.players.p1.hand = [BS44_089]
    const atkMe = putSpirit(sFlash, "p1", VANILLA, 1)
    sFlash.phase = "attack"
    handleAction(sFlash, "p1", { type: "attack", instanceId: atkMe.instanceId })
    handleAction(sFlash, "p2", { type: "pass" })
    const castRes = handleAction(sFlash, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castRes === null, "BS44-089-e2：フラッシュ使用成功")
    assert(!sFlash.players.p2.field.spirits.some((x) => x.instanceId === oppRested.instanceId) && sFlash.players.p2.hand.includes(VANILLA), "BS44-089-e2：疲労状態の相手スピリットを手札に戻した")
}

console.log("=== 7. F44-4: 自分の《煌臨》時に手札から煌臨元追加（BS44-011） ===")
{
    // 正例（対話あり：追加する）
    const s = game("f44-4-kourin-yes", true)
    const base = putSpirit(s, "p1", KOURIN_EARTH_DRAGON, 2) // コスト6赤（煌龍皇シン・ジークフリードの煌臨条件：コスト6以上）
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [KOURIN_SIEGFRIED, BS44_011]
    s.phase = "attack"
    const atk = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const kRes = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kRes === null, "BS40-X01の《煌臨》成功")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("煌臨元カードとして追加"), "BS44-011-e1：煌臨元追加の任意確認が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "追加する" })
    assert(base.kourinOrigins?.includes(BS44_011) === true, "BS44-011-e1：手札のBS44-011が煌臨元カードとして追加された")
    assert(!s.players.p1.hand.includes(BS44_011), "BS44-011-e1：手札から消費された")

    // 負例：「ジークフリード」を含まないスピリットの《煌臨》では誘発しない
    const sNeg = game("f44-4-kourin-neg")
    const base2 = putSpirit(sNeg, "p1", VANILLA, 1) // 赤スピリット（BS43-003の煌臨条件：赤）
    sNeg.players.p1.soulCore = { zone: "reserve" }
    sNeg.players.p1.hand = [KOURIN_OTHER, BS44_011]
    sNeg.phase = "attack"
    const atk2 = putSpirit(sNeg, "p1", VANILLA, 1)
    handleAction(sNeg, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(sNeg, "p2", { type: "pass" })
    handleAction(sNeg, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base2.instanceId })
    assert(!base2.kourinOrigins?.includes(BS44_011) && sNeg.players.p1.hand.includes(BS44_011), "BS44-011-e1：「ジークフリード」を含まない《煌臨》では誘発しない")

    // BS44-011-e2：召喚時BP15000以下破壊
    const sSum = game("bs44-011-e2")
    const oppBig = putSpirit(sSum, "p2", KOURIN_SIEGFRIED, 1) // BP11000
    sSum.players.p1.hand = [BS44_011]
    handleAction(sSum, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(!sSum.players.p2.field.spirits.some((x) => x.instanceId === oppBig.instanceId), "BS44-011-e2：召喚時にBP15000以下の相手スピリットを破壊")
}

console.log("=== 8. F44-3: アクセル発揮後に煌臨元カードとして追加（BS44-008） ===")
{
    // 正例（対話あり：追加する）
    const s = game("f44-3-accel-stack-yes", true)
    const earthKourin = putSpirit(s, "p1", KOURIN_EARTH_DRAGON, 1) // 地竜＋《煌臨》
    const oppTarget = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BS44_008]
    s.phase = "attack"
    const atk = putSpirit(s, "p1", VANILLA, 1)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const accRes = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS44-008-e1" })
    assert(accRes === null, "BS44-008-e1：アクセル使用成功")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppTarget.instanceId), "BS44-008-e1：BP12000以下の相手スピリット破壊")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.includes("煌臨元カードとして追加する") === true, "BS44-008-e1：煌臨元追加か手元置きかの選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", option: "煌臨元カードとして追加する" })
    assert(earthKourin.kourinOrigins?.includes(BS44_008) === true, "BS44-008-e1：地竜・《煌臨》スピリットの煌臨元カードに追加された")
    assert(!s.players.p1.tegamoto.includes(BS44_008), "BS44-008-e1：手元には置かれない")

    // 正例（対話あり：手元に置くを選ぶ）
    const sTeg = game("f44-3-accel-stack-no", true)
    const earthKourin2 = putSpirit(sTeg, "p1", KOURIN_EARTH_DRAGON, 1)
    putSpirit(sTeg, "p2", VANILLA, 1)
    sTeg.players.p1.hand = [BS44_008]
    sTeg.phase = "attack"
    const atk2 = putSpirit(sTeg, "p1", VANILLA, 1)
    handleAction(sTeg, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(sTeg, "p2", { type: "pass" })
    handleAction(sTeg, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS44-008-e1" })
    handleAction(sTeg, "p1", { type: "resolveChoice", option: "手元に置く" })
    assert(sTeg.players.p1.tegamoto.includes(BS44_008) && !earthKourin2.kourinOrigins?.includes(BS44_008), "BS44-008-e1：断ったときは通常どおり手元に置く")

    // 負例：条件に合うスピリットがいないときはそのまま手元に置く
    const sNone = game("f44-3-accel-no-target")
    putSpirit(sNone, "p1", KOURIN_OTHER, 1) // 《煌臨》だが星竜（地竜ではない）
    putSpirit(sNone, "p2", VANILLA, 1)
    sNone.players.p1.hand = [BS44_008]
    sNone.phase = "attack"
    const atk3 = putSpirit(sNone, "p1", VANILLA, 1)
    handleAction(sNone, "p1", { type: "attack", instanceId: atk3.instanceId })
    handleAction(sNone, "p2", { type: "pass" })
    handleAction(sNone, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS44-008-e1" })
    assert(sNone.players.p1.tegamoto.includes(BS44_008), "BS44-008-e1：対象がいなければ通常どおり手元に置く")

    // BS44-008-e2：《煌臨》を持つ自スピリットがいる間、赤シンボル+1
    const sSym = game("bs44-008-e2")
    const stego = putSpirit(sSym, "p1", BS44_008, 1)
    assert(instanceSymbolMarks(stego).length === 1, "BS44-008-e2：《煌臨》持ちがいなければ赤シンボル1つ")
    putSpirit(sSym, "p1", KOURIN_EARTH_DRAGON, 1)
    assert(instanceSymbolMarks(stego).length === 2, "BS44-008-e2：《煌臨》持ちがいる間は赤シンボル2つ")
}

console.log("すべてのチェックに合格しました 🎉（part2009）")
