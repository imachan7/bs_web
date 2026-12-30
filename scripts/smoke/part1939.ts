// smoke パート1939（BS43 u10：欄を足すだけの15枚＋全13部品・必須5場面・対話選択再開）
import {
    act,
    applyDeclaredBursts,
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { resolveAction } from "../../server/src/logic/EffectModules"
import { effectiveCost, hasMagicFreeGrant } from "../../shared/cost"
import { effectiveBp, instBaseCost, instanceSymbolCount, matchesTarget } from "../../shared/rules"
import { canCombineBraveCount } from "../../shared/summon"

import { handUsageOptions } from "../../shared/rules/handUsage"
const KABUTO = "SD42-008" // 仮面ライダーカブト ライダーフォーム
const WALRUS = "BS43-X06" // 海賊艦隊キャプテン・ウォルラス
const TSUBAME = "BS43-RV010" // ムシャツバメ
const AVRIEL = "BS43-RV025" // 大天使アヴリエル
const MIRAEL = "BS43-051" // 天使ミラエル
const PLUMIER = "BS43-054" // 煌天使プルミエル
const ASMODEUS = "BS43-RVX03" // 魔界七将アスモディオス
const NOVA = "BS43-RVXX01" // 超神星龍ジークヴルム・ノヴァ
const DESTAUROS = "BS43-RVX04" // 大甲帝デスタウロス
const SIX_GUIDE = "BS43-078" // 六色の導き
const HYDRAMAN = "BS43-060" // ジャイアントヒーロー ハイドラマン
const BERSERKUS = "BS43-RV026" // 豹人ベルセルカス
const GENO = "BS43-015" // 魔界遺産ジェノ・レガシー
const DARKWURM = "BS43-RV004" // 黒皇龍ダークヴルム
const AMON = "BS43-RV008" // 冥将アマイモン

// 補助カード
const RED_SP1 = "BS01-002" // ロクケラトプス（コスト1・赤・BP1000）
const RED_SP4 = "BS01-013" // タウロスナイト（コスト4・赤・BP3000/5000/7000）
const RED_NEXUS = "BS01-101" // 燃えさかる戦場（コスト3・赤ネクサス）
const BLUE_SP3 = "BS03-079" // 作戦参謀フォクシン（コスト3・青）
const YELLOW_SP2 = "BS01-058" // 黄スピリット
const MAGIC_FLASH = "BS01-119" // バーストファイア（赤フラッシュマジック・コスト4）
const ORICHALCON = "BS08-X34" // 神造巨兵オリハルコン・ゴレム（コスト7・青）
const SHIN_SIEGFRIED = "BS40-X01" // 煌龍皇シン・ジークフリード（赤・古竜・煌臨）
const SPHINX = "BS41-RV010" // 神帝獣スフィン・クロス（虚神・煌臨：コスト6以上＆Lv3）
const SHINJU_BRAVE = "BS42-072" // 甲殻銃クワガシマ（コスト4・緑・神銃ブレイヴ）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット）

console.log("=== 前提: 15枚と補助カードの機械確認 ===")
{
    const ids = [
        KABUTO, WALRUS, TSUBAME, AVRIEL, MIRAEL, PLUMIER, ASMODEUS, NOVA,
        DESTAUROS, SIX_GUIDE, HYDRAMAN, BERSERKUS, GENO, DARKWURM, AMON,
    ]
    for (const id of ids) {
        assert(getCard(id).effects.length > 0, `${id} に効果がある`)
    }
    assert(getCard(BLUE_SP3).colors.includes("blue") && getCard(BLUE_SP3).cost === 3, "作戦参謀フォクシンは青コスト3")
    assert(getCard(ORICHALCON).name === "神造巨兵オリハルコン・ゴレム", "オリハルコン")
    assert(getCard(SHIN_SIEGFRIED).name.includes("ジークフリード") && getCard(SHIN_SIEGFRIED).colors.includes("red"), "シン・ジークフリード")
    assert(getCard(SPHINX).family.includes("虚神"), "スフィン・クロスは虚神")
    assert(getCard(SHINJU_BRAVE).type === "brave" && getCard(SHINJU_BRAVE).family.includes("神銃"), "甲殻銃クワガシマは神銃ブレイヴ")
    assert(getCard(ULT_RED).type === "ultimate" && getCard(ULT_RED).colors.includes("red"), "赤アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => RED_SP1)
    s.players.p2.deck = Array.from({ length: 30 }, () => RED_SP1)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, isRested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = isRested
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function totalCores(s: GameState, pid: PlayerId): number {
    const p = s.players[pid]
    return (
        p.life +
        p.reserve +
        p.trashCores +
        p.field.spirits.reduce((sum, sp) => sum + sp.cores, 0) +
        p.field.nexuses.reduce((sum, nx) => sum + nx.cores, 0) +
        p.field.combinedBraves.reduce((sum, b) => sum + b.cores, 0)
    )
}

function setAttackFlash(s: GameState, turnPid: PlayerId, flashPid: PlayerId = turnPid, attackerInstanceId?: string) {
    s.turnPlayer = turnPid
    s.priorityPlayer = flashPid
    s.phase = "attack"
    s.isFlashTiming = true
    s.flashCount = 0
    s.battle = {
        attackerInstanceId: attackerInstanceId ?? s.players[turnPid].field.spirits[0]?.instanceId ?? "dummy",
        blockerInstanceId: null,
        directed: false,
    }
}

// =========================================================================
// 1. SD42-008（仮面ライダーカブト）＆ BS43-X06（キャプテン・ウォルラス）
// =========================================================================
console.log("=== 1. SD42-008 & BS43-X06: 相手による消滅/破壊時の無償召喚（必須場面#1） ===")
{
    // SD42-008: 自分の効果で破壊・消滅しても出ない
    const sOwnDest = game("1939-sd42-own-dest")
    sOwnDest.players.p1.hand = [KABUTO]
    const victim1 = put(sOwnDest, "p1", RED_SP1, 1)
    resolveAction(sOwnDest, "p1", null, { type: "sequence", actions: [{ type: "destroy", side: "own", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", victim1.instanceId)
    assert(sOwnDest.players.p1.hand.includes(KABUTO), "SD42-008: 自分の効果の破壊では召喚されない")

    const sOwnVan = game("1939-sd42-own-van")
    sOwnVan.players.p1.hand = [KABUTO]
    const victim2 = put(sOwnVan, "p1", RED_SP1, 1)
    resolveAction(sOwnVan, "p1", null, { type: "sequence", actions: [{ type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "one", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", victim2.instanceId)
    assert(sOwnVan.players.p1.hand.includes(KABUTO), "SD42-008: 自分の効果の消滅では召喚されない")

    // SD42-008: 相手の効果で消滅したら手札から無償召喚できる
    const sOppVan = game("1939-sd42-opp-van")
    sOppVan.players.p1.hand = [KABUTO]
    const victim3 = put(sOppVan, "p1", RED_SP1, 1)
    resolveAction(sOppVan, "p2", null, { type: "sequence", actions: [{ type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", victim3.instanceId)
    assert(sOppVan.players.p1.field.spirits.some((sp) => sp.cardId === KABUTO), "SD42-008: 相手の効果による消滅で手札から無償召喚された")

    // SD42-008: 相手の効果で破壊されても手札から無償召喚できる
    const sOppDest = game("1939-sd42-opp-dest")
    sOppDest.players.p1.hand = [KABUTO]
    const victim4 = put(sOppDest, "p1", RED_SP1, 1)
    resolveAction(sOppDest, "p2", null, { type: "sequence", actions: [{ type: "destroy", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", victim4.instanceId)
    assert(sOppDest.players.p1.field.spirits.some((sp) => sp.cardId === KABUTO), "SD42-008: 相手の効果による破壊で手札から無償召喚された")

    // BP比べで相手に破壊されたとき：SD42-008 は出ず、BS43-X06 は出る
    const sBpKabuto = game("1939-sd42-bp")
    sBpKabuto.phase = "attack"
    sBpKabuto.players.p1.hand = [KABUTO]
    const atkRed = put(sBpKabuto, "p1", RED_SP1, 1) // BP1000
    const blkHigh = put(sBpKabuto, "p2", RED_SP4, 1) // BP3000
    assert(act(sBpKabuto, "p1", { type: "attack", instanceId: atkRed.instanceId }) === null, "BP負けテスト: アタック")
    assert(act(sBpKabuto, "p2", { type: "pass" }) === null && act(sBpKabuto, "p1", { type: "pass" }) === null, "flash前")
    assert(act(sBpKabuto, "p2", { type: "block", instanceId: blkHigh.instanceId }) === null, "ブロック")
    assert(act(sBpKabuto, "p2", { type: "pass" }) === null && act(sBpKabuto, "p1", { type: "pass" }) === null, "BP解決")
    assert(!sBpKabuto.players.p1.field.spirits.some((sp) => sp.cardId === KABUTO) && sBpKabuto.players.p1.hand.includes(KABUTO), "SD42-008: BP比べによる破壊では召喚されない")

    const sBpWalrus = game("1939-x06-bp")
    sBpWalrus.phase = "attack"
    sBpWalrus.players.p1.tegamoto = [WALRUS]
    const atkBlue = put(sBpWalrus, "p1", BLUE_SP3, 1) // 青 BP2000
    const blkBig = put(sBpWalrus, "p2", RED_SP4, 3) // BP5000
    assert(act(sBpWalrus, "p1", { type: "attack", instanceId: atkBlue.instanceId }) === null, "X06 BP負けテスト: アタック")
    assert(act(sBpWalrus, "p2", { type: "pass" }) === null && act(sBpWalrus, "p1", { type: "pass" }) === null, "flash前")
    assert(act(sBpWalrus, "p2", { type: "block", instanceId: blkBig.instanceId }) === null, "ブロック")
    assert(act(sBpWalrus, "p2", { type: "pass" }) === null && act(sBpWalrus, "p1", { type: "pass" }) === null, "BP解決")
    assert(sBpWalrus.players.p1.field.spirits.some((sp) => sp.cardId === WALRUS) && sBpWalrus.players.p1.tegamoto.length === 0, "BS43-X06: BP比べによる破壊でも手元から無償召喚される")

    // SD42-008-e2: Lv2-3 アタック時（1ドロー＋BP5000以下破壊）。Lv1では出ない
    const sAtk1 = game("1939-sd42-atk1")
    sAtk1.phase = "attack"
    const k1 = put(sAtk1, "p1", KABUTO, 1) // Lv1
    put(sAtk1, "p2", RED_SP1, 1)
    const hBefore1 = sAtk1.players.p1.hand.length
    assert(act(sAtk1, "p1", { type: "attack", instanceId: k1.instanceId }) === null, "Lv1アタック")
    assert(sAtk1.players.p1.hand.length === hBefore1 && sAtk1.players.p2.field.spirits.length === 1, "SD42-008-e2: Lv1ではドローも破壊もしない")

    const sAtk2 = game("1939-sd42-atk2")
    sAtk2.phase = "attack"
    const k2 = put(sAtk2, "p1", KABUTO, 3) // Lv2 (cores:3)
    put(sAtk2, "p2", RED_SP1, 1) // BP1000
    const hBefore2 = sAtk2.players.p1.hand.length
    assert(act(sAtk2, "p1", { type: "attack", instanceId: k2.instanceId }) === null, "Lv2アタック")
    assert(sAtk2.players.p1.hand.length === hBefore2 + 1 && sAtk2.players.p2.field.spirits.length === 0, "SD42-008-e2: Lv2アタック時で1ドロー＋BP5000以下破壊")

    // BS43-X06: 手札からは出ない（手元限定）
    const sX06Hand = game("1939-x06-hand")
    sX06Hand.players.p1.hand = [WALRUS]
    const blue1 = put(sX06Hand, "p1", BLUE_SP3, 1)
    resolveAction(sX06Hand, "p2", null, { type: "sequence", actions: [{ type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", blue1.instanceId)
    assert(sX06Hand.players.p1.hand.includes(WALRUS) && !sX06Hand.players.p1.field.spirits.some((sp) => sp.cardId === WALRUS), "BS43-X06: 手札からは召喚されない")

    // BS43-X06: 手元からは相手による青スピリット消滅で無償召喚（自分の効果消滅や非青では出ない）
    const sX06Own = game("1939-x06-own")
    sX06Own.players.p1.tegamoto = [WALRUS]
    const blueOwn = put(sX06Own, "p1", BLUE_SP3, 1)
    resolveAction(sX06Own, "p1", null, { type: "sequence", actions: [{ type: "removeCores", side: "own", from: ["spirit"], to: "reserve", target: "one", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", blueOwn.instanceId)
    assert(sX06Own.players.p1.tegamoto.includes(WALRUS), "BS43-X06: 自分の効果の消滅では出ない")

    const sX06Red = game("1939-x06-red")
    sX06Red.players.p1.tegamoto = [WALRUS]
    const redVic = put(sX06Red, "p1", RED_SP1, 1)
    resolveAction(sX06Red, "p2", null, { type: "sequence", actions: [{ type: "destroy", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", redVic.instanceId)
    assert(sX06Red.players.p1.tegamoto.includes(WALRUS), "BS43-X06: 青以外では出ない")

    const sX06Ok = game("1939-x06-ok")
    sX06Ok.players.p1.tegamoto = [WALRUS]
    const blueOk = put(sX06Ok, "p1", BLUE_SP3, 1)
    resolveAction(sX06Ok, "p2", null, { type: "sequence", actions: [{ type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", blueOk.instanceId)
    assert(sX06Ok.players.p1.field.spirits.some((sp) => sp.cardId === WALRUS) && sX06Ok.players.p1.tegamoto.length === 0, "BS43-X06: 相手による青スピリット消滅で手元から無償召喚")

    // BS43-X06-e2: アクセル（コスト3以下すべて＋コスト5以上1体破壊→手元へ）
    const sAccel = game("1939-x06-accel")
    sAccel.players.p1.hand = [WALRUS]
    put(sAccel, "p1", RED_SP1, 1)
    put(sAccel, "p2", RED_SP1, 1) // コスト1
    put(sAccel, "p2", RED_SP4, 1) // コスト4（残る）
    put(sAccel, "p2", ORICHALCON, 1) // コスト7（破壊）
    setAttackFlash(sAccel, "p1", "p1")
    assert(act(sAccel, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS43-X06-e2" }) === null, "BS43-X06-e2: アクセル使用")
    assert(sAccel.players.p1.tegamoto.includes(WALRUS), "BS43-X06-e2: アクセル後に手元へ置かれる")
    assert(sAccel.players.p2.field.spirits.length === 1 && sAccel.players.p2.field.spirits[0]?.cardId === RED_SP4, "BS43-X06-e2: コスト3以下すべてとコスト5以上1体を破壊しコスト4が残る")

    // BS43-X06-e3: Lv2アタック時バースト確認→スピリット/マジックなら破棄、ネクサスなら残る
    const sBurstSp = game("1939-x06-burst-sp")
    sBurstSp.phase = "attack"
    const w2 = put(sBurstSp, "p1", WALRUS, 2)
    sBurstSp.players.p2.burst = DESTAUROS // スピリット
    assert(act(sBurstSp, "p1", { type: "attack", instanceId: w2.instanceId }) === null, "Lv2アタック")
    assert(sBurstSp.players.p2.burst === null, "BS43-X06-e3: スピリットバーストは破棄される")

    const sBurstNx = game("1939-x06-burst-nx")
    sBurstNx.phase = "attack"
    const w2n = put(sBurstNx, "p1", WALRUS, 2)
    sBurstNx.players.p2.burst = RED_NEXUS // ネクサス
    assert(act(sBurstNx, "p1", { type: "attack", instanceId: w2n.instanceId }) === null, "Lv2アタック(ネクサス)")
    assert(sBurstNx.players.p2.burst === RED_NEXUS, "BS43-X06-e3: ネクサスバーストは破棄されない")
}

// =========================================================================
// 2. BS43-RV010（ムシャツバメ）
// =========================================================================
console.log("=== 2. BS43-RV010: 【神速】＋Lv3アタックステップ中コスト+4 ===")
{
    const s = game("1939-rv010")
    const sp = put(s, "p1", TSUBAME, 5) // Lv3 (cores:5)
    assert(instBaseCost(sp) === 1, "メインステップではコスト1")
    s.phase = "attack"
    s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    assert(instBaseCost(sp) === 5, "自分アタックステップLv3でコスト+4 (=5)")
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(instBaseCost(sp) === 5, "相手アタックステップLv3でもコスト+4 (=5)")
    sp.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    assert(instBaseCost(sp) === 1, "Lv2ではコスト1のまま")
}

// =========================================================================
// 3. BS43-RV025（大天使アヴリエル）
// =========================================================================
console.log("=== 3. BS43-RV025: costMod replace / 神銃2つ合体 / 合体スピリットアタック時バウンス ===")
{
    const s = game("1939-rv025")
    const avr = put(s, "p1", AVRIEL, 2) // Lv2 (cost 5, yellow symbol 1)
    // e1: 自分の手札のブレイヴ（コスト4・緑3軽減）がコスト2[黄]になる→黄シンボル1で実効コスト1
    // 相手の手札のブレイヴは変わらない
    const braveCard = getCard(SHINJU_BRAVE)
    assert(effectiveCost(s, "p1", braveCard, true) === 1, "BS43-RV025-e1: 自分の手札ブレイヴがコスト2[黄]になり黄1軽減で実効コスト1")
    assert(effectiveCost(s, "p2", braveCard, true) === braveCard.cost, "BS43-RV025-e1: 相手の手札ブレイヴのコストは変わらない")
    assert(effectiveCost(s, "p1", getCard(RED_SP4), true) === 4, "BS43-RV025-e1: スピリットカードには効かない")

    // e2: 《煌臨》持ちスピリットに神銃ブレイヴを2つ合体できる（非煌臨には不可）
    const kHost = put(s, "p1", PLUMIER, 1) // 煌臨持ち
    const b1 = put(s, "p1", SHINJU_BRAVE, 1)
    const b2 = put(s, "p1", SHINJU_BRAVE, 1)
    attachBrave(s, "p1", kHost, b1)
    assert(canCombineBraveCount(s, "p1", kHost, SHINJU_BRAVE), "BS43-RV025-e2: 煌臨持ちは神銃ブレイヴ2つ目と合体できる")
    attachBrave(s, "p1", kHost, b2)
    assert(kHost.braveRefs?.length === 2, "BS43-RV025-e2: 2つ合体完了")
    const nonKHost = put(s, "p1", RED_SP4, 1)
    const b3 = put(s, "p1", SHINJU_BRAVE, 1)
    attachBrave(s, "p1", nonKHost, b3)
    assert(!canCombineBraveCount(s, "p1", nonKHost, SHINJU_BRAVE), "BS43-RV025-e2: 非煌臨スピリットは2つ目合体不可")

    // e3: 合体中のBS43-RV025(Lv2, コスト5+4=9)がいるときに、別の合体スピリット(コスト1+4=5)がアタック
    // → アタックしたスピリットのコスト5以下の相手スピリットだけをデッキ下へ（コスト7は戻らない）
    const bAvr = put(s, "p1", SHINJU_BRAVE, 1)
    attachBrave(s, "p1", avr, bAvr)
    const otherCombined = put(s, "p1", RED_SP1, 1) // コスト1
    const bOther = put(s, "p1", SHINJU_BRAVE, 1) // コスト4 → 合計コスト5
    attachBrave(s, "p1", otherCombined, bOther)
    const oppCost7 = put(s, "p2", ORICHALCON, 1) // コスト7（アヴリエル9以下だがアタックした5超なので対象外）
    const oppCost4 = put(s, "p2", RED_SP4, 1) // コスト4 <= 5（対象）
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: otherCombined.instanceId }) === null, "別合体スピリットがアタック")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost7.instanceId), "BS43-RV025-e3: アタックしたスピリットのコスト(5)を超えるコスト7は戻らない")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppCost4.instanceId), "BS43-RV025-e3: コスト5以下の相手スピリットがデッキ下へ戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === RED_SP4, "BS43-RV025-e3: デッキの一番下にある")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === otherCombined.instanceId), "BS43-RV025-e3: アタックした自分のスピリット自身は戻らない")
}

// =========================================================================
// 4. BS43-051（天使ミラエル）
// =========================================================================
console.log("=== 4. BS43-051: マジック扱い＋フラッシュ効果＋magicAsSpiritOnlyコスト-1 ===")
{
    const s = game("1939-051")
    const m1 = put(s, "p1", MIRAEL, 1) // Lv1 (cost 3, yellow symbol 1)
    // e3: magicAsSpiritOnly により手札のミラエル(コスト3・黄2軽減)がコスト2→黄1軽減で実効コスト1
    assert(effectiveCost(s, "p1", getCard(MIRAEL), true) === 1, "BS43-051-e3: マジック扱いスピリットはコスト-1")
    // 通常の黄スピリットや通常マジックは下がらない
    const ySp = getCard(YELLOW_SP2)
    assert(effectiveCost(s, "p1", ySp, true) === Math.max(0, ySp.cost - Math.min(1, ySp.reduction.filter((c) => c === "yellow").length)), "BS43-051-e3: 通常スピリットには効かない")
    const mCard = getCard(MAGIC_FLASH)
    assert(effectiveCost(s, "p1", mCard, true) === mCard.cost, "BS43-051-e3: 通常マジックには効かない")

    // e1/e2: 手札からマジックとして使用→天霊すべてBP+1000＋1ドロー
    s.players.p1.hand = [MIRAEL]
    setAttackFlash(s, "p1", "p1")
    const bpBefore = effectiveBp(s, "p1", m1)
    const hBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "BS43-051-e2: マジックとして使用")
    assert(effectiveBp(s, "p1", m1) === bpBefore + 1000, "BS43-051-e2: 天霊スピリットBP+1000")
    assert(s.players.p1.hand.length === hBefore, "BS43-051-e2: 使用で-1、ドローで+1")
}

// =========================================================================
// 5. BS43-054（煌天使プルミエル）
// =========================================================================
console.log("=== 5. BS43-054: 手札《煌臨》＋召喚/煌臨時＋煌臨中マジック無償 ===")
{
    // 手札から《煌臨》（天霊の上に重ねる→コスト6以下バウンス＋トラッシュからスピリット回収）
    const s = game("1939-054")
    enableSoulCore(s)
    const host = put(s, "p1", MIRAEL, 2) // 黄・天霊・コア2(Lv2)
    s.players.p1.hand = [PLUMIER, MAGIC_FLASH, MAGIC_FLASH]
    s.players.p1.trashCards = [RED_SP1]
    const oppSp = put(s, "p2", RED_SP4, 1) // コスト4 <= 6
    setAttackFlash(s, "p1", "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "BS43-054-e1: 黄スピリットへ手札《煌臨》")
    assert(host.cardId === PLUMIER, "煌臨完了")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId) && s.players.p2.hand.includes(RED_SP4), "BS43-054-e3: コスト6以下を手札に戻した")
    assert(s.players.p1.hand.includes(RED_SP1), "BS43-054-e3: 天霊に煌臨したのでトラッシュからスピリット回収")

    // e4: 煌臨中・Lv2アタック中ならマジック1枚無償（2枚目は通常コスト、非煌臨やLv1では無償にならない）
    setAttackFlash(s, "p1", "p1", host.instanceId)
    assert(hasMagicFreeGrant(s, "p1", getCard(MAGIC_FLASH)), "BS43-054-e4: 煌臨中Lv2アタック中でマジック無償")
    const rBefore = s.players.p1.reserve
    const magicIdx = s.players.p1.hand.indexOf(MAGIC_FLASH)
    assert(magicIdx >= 0, "手札にマジックがある")
    assert(act(s, "p1", { type: "castMagic", handIndex: magicIdx, timing: "flash" }) === null, "1枚目を無償使用")
    assert(s.players.p1.reserve === rBefore, "コスト0で支払われた")
    assert(!hasMagicFreeGrant(s, "p1", getCard(MAGIC_FLASH)), "BS43-054-e4: 同じバトル2枚目は無償にならない")

    // 非煌臨の素召喚ではマジック無償にならない（召喚時バウンスは動く）
    const sRaw = game("1939-054-raw")
    sRaw.players.p1.hand = [PLUMIER, MAGIC_FLASH]
    put(sRaw, "p2", RED_SP4, 1)
    assert(act(sRaw, "p1", { type: "summon", handIndex: 0 }) === null, "素召喚")
    assert(sRaw.players.p2.field.spirits.length === 0, "BS43-054-e2: 召喚時バウンス")
    const rawPlu = sRaw.players.p1.field.spirits[0]!
    rawPlu.cores = 2 // Lv2
    setAttackFlash(sRaw, "p1", "p1", rawPlu.instanceId)
    assert(!hasMagicFreeGrant(sRaw, "p1", getCard(MAGIC_FLASH)), "BS43-054-e4: 非煌臨では無償にならない")
}

// =========================================================================
// 6. BS43-RVX03（魔界七将アスモディオス）＆ BS43-RVXX01（ジークヴルム・ノヴァ）
// =========================================================================
console.log("=== 6. BS43-RVX03 & BS43-RVXX01: 煌臨＋個体ごとゲーム1回（必須場面#6・対話選択） ===")
{
    // BS43-RVX03: 魔界七将の上に煌臨→相手全体-2コア＋2枚ハンデス、Lv2アタック時1コアボイド
    const s = game("1939-rvx03")
    enableSoulCore(s)
    const host = put(s, "p1", ASMODEUS, 3) // 紫・コスト8・名前に「魔界七将」
    s.players.p1.hand = [ASMODEUS]
    const opp1 = put(s, "p2", RED_SP4, 3)
    s.players.p2.hand = [RED_SP1, RED_SP1, RED_SP1]
    setAttackFlash(s, "p1", "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "BS43-RVX03-e1: 煌臨")
    assert(opp1.cores === 1, "BS43-RVX03-e2: 相手スピリットから2コア除去")
    assert(s.players.p2.hand.length === 1, "BS43-RVX03-e2: 魔界七将に煌臨したので2枚破棄")

    // Lv2アタック時→ボイドへ1コア
    s.battle = null
    s.isFlashTiming = false
    const opp2 = put(s, "p2", ULT_RED, 3)
    const oppCoresBefore = totalCores(s, "p2")
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "Lv2アタック")
    assert(totalCores(s, "p2") === oppCoresBefore - 1, "BS43-RVX03-e3: 相手のスピリット/アルティメットから1コアをボイドへ")
    assert(opp1.cores + opp2.cores === 3, "合計1コア減った")

    // BS43-RVXX01: ヴルム星竜コスト6以上へ煌臨→トラッシュ全コア回収＋ライフ5に回復
    const sNova = game("1939-rvxx01", true)
    enableSoulCore(sNova)
    const wurmHost = put(sNova, "p1", DARKWURM, 3) // 星竜・コスト6・「ヴルム」
    sNova.players.p1.trashCores = 3
    sNova.players.p1.life = 2
    sNova.players.p1.hand = [NOVA, RED_SP1]
    sNova.players.p1.tegamoto = [RED_SP4]
    sNova.players.p2.hand = [RED_SP1, RED_SP4]
    sNova.players.p2.tegamoto = [RED_SP1]
    setAttackFlash(sNova, "p1", "p1")
    assert(handleAction(sNova, "p1", { type: "kourin", handIndex: 0, targetInstanceId: wurmHost.instanceId }) === null, "BS43-RVXX01-e1: ヴルム星竜コスト6に煌臨")
    assert(sNova.players.p1.trashCores === 0 && wurmHost.cores >= 6, "BS43-RVXX01-e2: トラッシュのコアすべてを自身に置いた")
    assert(sNova.players.p1.life === 5, "BS43-RVXX01-e2: ヴルムに煌臨したのでライフが5になった")

    // 必須場面#6: 対話選択でモード2（お互い手札/手元全破棄）を選ぶ→同一個体にさらに《煌臨》しても2回目は選べない／別個体は選べる
    sNova.battle = null
    sNova.isFlashTiming = false
    assert(act(sNova, "p1", { type: "attack", instanceId: wurmHost.instanceId }) === null, "1回目アタック（選択待ちになる）")
    assert(sNova.pendingChoice?.kind === "option" && sNova.pendingChoice.options?.length === 2, "BS43-RVXX01-e3: 対話選択で2モード提示")
    assert(act(sNova, "p1", { type: "resolveChoice", option: sNova.pendingChoice!.options![1]! }) === null, "モード2（手札/手元全破棄）を選択")
    assert(sNova.players.p1.hand.length === 0 && sNova.players.p1.tegamoto.length === 0, "自分の手札/手元がすべて破棄された")
    assert(sNova.players.p2.hand.length === 0 && sNova.players.p2.tegamoto.length === 0, "相手の手札/手元がすべて破棄された")

    // 同じ個体に別ノヴァを《煌臨》し直しても、ゲームに1回が引き継がれてモード2は出ない
    wurmHost.isRested = false
    sNova.players.p1.hand = [NOVA, RED_SP1]
    sNova.players.p1.soulCore = { zone: "reserve" }
    sNova.players.p1.reserve = 5
    setAttackFlash(sNova, "p1", "p1")
    assert(handleAction(sNova, "p1", { type: "kourin", handIndex: 0, targetInstanceId: wurmHost.instanceId }) === null, "同一個体に2枚目のノヴァを煌臨")
    sNova.battle = null
    sNova.isFlashTiming = false
    put(sNova, "p2", RED_SP1, 1)
    assert(act(sNova, "p1", { type: "attack", instanceId: wurmHost.instanceId }) === null, "同一個体で2回目アタック")
    // モード2が消えてモード1だけになる（自動でモード1が走るか、選択肢にモード2がない）
    if (sNova.pendingChoice?.kind === "option") {
        assert(sNova.pendingChoice.options?.length === 1, "同一個体はモード2を選べない")
        assert(act(sNova, "p1", { type: "resolveChoice", option: sNova.pendingChoice.options![0]! }) === null, "モード1を選択")
    }
    if (sNova.pendingChoice?.kind === "target") {
        assert(act(sNova, "p1", { type: "resolveChoice" }) === null, "破壊対象スキップ")
    }
    assert(sNova.players.p1.hand.includes(RED_SP1), "同一個体ではモード2は使えないので手札が残る")

    // 別個体のノヴァならモード2を使える
    const otherHost = put(sNova, "p1", DARKWURM, 3)
    sNova.players.p1.hand = [NOVA, RED_SP1]
    sNova.players.p1.soulCore = { zone: "reserve" }
    setAttackFlash(sNova, "p1", "p1")
    assert(handleAction(sNova, "p1", { type: "kourin", handIndex: 0, targetInstanceId: otherHost.instanceId }) === null, "別個体にノヴァ煌臨")
    sNova.battle = null
    sNova.isFlashTiming = false
    assert(act(sNova, "p1", { type: "attack", instanceId: otherHost.instanceId }) === null, "別個体でアタック")
    assert(sNova.pendingChoice?.kind === "option" && sNova.pendingChoice.options?.length === 2, "別個体ではモード2も提示される")
    assert(act(sNova, "p1", { type: "resolveChoice", option: sNova.pendingChoice!.options![1]! }) === null, "別個体でモード2を実行")
    assert(sNova.players.p1.hand.length === 0, "別個体では手札全破棄が実行された")
}

// =========================================================================
// 7. BS43-RVX04（大甲帝デスタウロス）
// =========================================================================
console.log("=== 7. BS43-RVX04: Sバースト＋アタック時BP勝ちでスピリット＆ライフから2コアずつボイド ===")
{
    // e1: Sバースト（ライフ3以下で無償召喚）
    const s = game("1939-rvx04")
    s.players.p1.burst = DESTAUROS
    s.players.p1.life = 4 // 1減って3以下になる
    put(s, "p2", RED_SP1, 1, false) // 疲労させる→破壊
    put(s, "p2", RED_SP4, 1, true) // すでに疲労→破壊
    const resBefore = s.players.p1.reserve
    resolveAction(s, "p2", null, { type: "sequence", actions: [{ type: "lifeCrush", dest: "reserve", count: 1 }, { type: "settleDerived" }] }, undefined)
    applyDeclaredBursts(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DESTAUROS), "BS43-RVX04-e1: ライフ3以下でバーストから無償召喚")
    assert(s.players.p2.field.spirits.length === 0, "BS43-RVX04-e1: 疲労状態の相手スピリットすべてを破壊")
    assert(s.players.p1.reserve >= resBefore + 1, "BS43-RVX04-e1: 破壊数ぶんコアがリザーブに増えた（召喚コア1個ぶん消費後+1）")

    // e2: Lv2アタック時BP勝ち→相手スピリット2コアと相手ライフ2コアをボイドへ
    const sWin = game("1939-rvx04-win")
    sWin.phase = "attack"
    const dest = put(sWin, "p1", DESTAUROS, 3) // Lv2 BP12000
    const blocker = put(sWin, "p2", RED_SP1, 1) // BP1000
    const bystander = put(sWin, "p2", RED_SP4, 3)
    sWin.players.p2.life = 5
    const oppCoresBefore = totalCores(sWin, "p2")
    assert(act(sWin, "p1", { type: "attack", instanceId: dest.instanceId }) === null, "アタック")
    assert(act(sWin, "p2", { type: "pass" }) === null, "flash1")
    assert(act(sWin, "p1", { type: "pass" }) === null, "flash2")
    assert(act(sWin, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック")
    assert(act(sWin, "p2", { type: "pass" }) === null, "flash3")
    assert(act(sWin, "p1", { type: "pass" }) === null, "flash4（バトル解決）")
    assert(bystander.cores === 1, "BS43-RVX04-e2: 相手スピリットから2コア除去")
    assert(sWin.players.p2.life === 3, "BS43-RVX04-e2: 相手ライフから2コア除去")
    assert(totalCores(sWin, "p2") === oppCoresBefore - 4, "BS43-RVX04-e2: 合計4コアがボイドへ")
}

// =========================================================================
// 8. BS43-078（六色の導き）
// =========================================================================
console.log("=== 8. BS43-078: ジークフリード煌臨で同色S/U/N破壊＋Lv2古竜で破壊耐性 ===")
{
    const s = game("1939-078", true)
    enableSoulCore(s)
    const nx = putNexus(s, "p1", SIX_GUIDE, 2) // Lv2
    const host = put(s, "p1", DARKWURM, 2) // コスト6（シン・ジークフリードの煌臨対象）
    s.players.p1.hand = [SHIN_SIEGFRIED] // 赤・古竜・名前にジークフリード
    const oppBlue = put(s, "p2", BLUE_SP3, 1) // 青（対象外）
    const oppUltRed = put(s, "p2", ULT_RED, 3) // 赤アルティメット（対象）
    const oppNxRed = putNexus(s, "p2", RED_NEXUS, 0) // 赤ネクサス（対象）
    setAttackFlash(s, "p1", "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "シン・ジークフリードを煌臨")
    // 対話選択で赤アルティメットと赤ネクサスの2つが候補（青スピリットは含まれない）
    assert(s.pendingChoice !== null, "BS43-078-e1: 対話選択待ちになる")
    assert(s.pendingChoice!.candidates.includes(oppUltRed.instanceId) && s.pendingChoice!.candidates.includes(oppNxRed.instanceId), "赤アルティメットと赤ネクサスが候補")
    assert(!s.pendingChoice!.candidates.includes(oppBlue.instanceId), "別色の青スピリットは候補外")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: oppUltRed.instanceId }) === null, "赤アルティメットを破壊選択")
    assert(!s.players.p2.field.ultimates.some((sp) => sp.instanceId === oppUltRed.instanceId), "赤アルティメットが破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppBlue.instanceId), "青スピリットは無傷")

    // e2: 古竜がいるときに相手破壊→疲労状態で残る（Lv1では残らない）
    resolveAction(s, "p2", null, { type: "sequence", actions: [{ type: "destroy", nexus: "only", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", nx.instanceId)
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === nx.instanceId) && nx.isRested, "BS43-078-e2: 古竜がいるのでLv2で疲労状態で残った")
    nx.cores = 0 // Lv1
    nx.isRested = false
    resolveAction(s, "p2", null, { type: "sequence", actions: [{ type: "destroy", nexus: "only", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", nx.instanceId)
    assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === nx.instanceId), "BS43-078-e2: Lv1では残らない")
}

// =========================================================================
// 9a. 「最もコストの高い」の数え方：破壊は効果を受けるものだけ（Q6149）、ライフの制限は受けないものも含む（Q6988）
// =========================================================================
{
    const ARMOR = "BS29-026" // シールドライノス（コスト4・【超装甲：赤/黄/青】）
    assert(getCard(ARMOR).cost === 4 && getCard("BS35-X06").colors.includes("blue"), "前提：装甲のカード")
    const d = game("1939-edge-destroy")
    const armored = put(d, "p2", ARMOR, 1)
    const normal = put(d, "p2", BLUE_SP3, 1) // コスト3
    const low = put(d, "p2", RED_SP1, 1) // コスト1
    resolveAction(d, "p1", null, { type: "destroy", count: 1, filter: { highestCost: true } }, undefined, ["blue"], "spirit")
    const left = d.players.p2.field.spirits.map((x) => x.instanceId)
    assert(left.includes(armored.instanceId) && !left.includes(normal.instanceId) && left.includes(low.instanceId), "破壊：効果を受けないスピリットを除いた中で最もコストの高い1体")

    const g = game("1939-edge-guard")
    g.turnPlayer = "p2"
    g.phase = "attack"
    put(g, "p1", HYDRAMAN, 1)
    put(g, "p2", ARMOR, 1)
    const second = put(g, "p2", BLUE_SP3, 1)
    assert(!matchesTarget(g, "p2", second, { highestCost: true }), "ライフの制限：効果を受けないスピリットも含めて数える")
}

// =========================================================================
// 9. BS43-060（ジャイアントヒーロー ハイドラマン）
// =========================================================================
console.log("=== 9. BS43-060: 最もコストの高い相手スピリットのアタックは1点制限（必須場面#9: 同率2体） ===")
{
    const s = game("1939-060")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    put(s, "p1", HYDRAMAN, 1) // Lv1
    s.players.p1.life = 10
    // 相手にコスト9（ダブルシンボル）を2体同率で並べる＋コスト8（ダブルシンボル）を1体
    const top1 = put(s, "p2", NOVA, 1) // コスト9・シンボル2
    const top2 = put(s, "p2", DESTAUROS, 1) // コスト9・シンボル2
    const lower = put(s, "p2", ASMODEUS, 1) // コスト8・シンボル2

    // 同率最高コスト1体目のアタック→1点しか減らない
    assert(act(s, "p2", { type: "attack", instanceId: top1.instanceId }) === null, "最高コスト1体目アタック")
    assert(act(s, "p1", { type: "pass" }) === null && act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "takeLife" }) === null, "ライフで受ける1")
    assert(s.players.p1.life === 9, "BS43-060-e1: 同率最高コスト1体目は1点しか減らない")

    // 同率最高コスト2体目のアタック→こちらも1点しか減らない
    assert(act(s, "p2", { type: "attack", instanceId: top2.instanceId }) === null, "最高コスト2体目アタック")
    assert(act(s, "p1", { type: "pass" }) === null && act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "takeLife" }) === null, "ライフで受ける2")
    assert(s.players.p1.life === 8, "BS43-060-e1: 同率最高コスト2体目も1点しか減らない")

    // 最高コスト未満（コスト8）のアタック→そのまま2点減る
    assert(act(s, "p2", { type: "attack", instanceId: lower.instanceId }) === null, "コスト8アタック")
    assert(act(s, "p1", { type: "pass" }) === null && act(s, "p2", { type: "pass" }) === null && act(s, "p1", { type: "takeLife" }) === null, "ライフで受ける3")
    assert(s.players.p1.life === 6, "BS43-060-e1: 最高コスト未満は通常どおり2点減る")
}

// =========================================================================
// 10. BS43-RV026（豹人ベルセルカス）
// =========================================================================
console.log("=== 10. BS43-RV026: オリハルコン・ゴレムがアタック中のみ青シンボル3つ ===")
{
    const s = game("1939-rv026")
    const ber = put(s, "p1", BERSERKUS, 1)
    const ori = put(s, "p1", ORICHALCON, 1)
    const other = put(s, "p1", RED_SP1, 1)
    assert(instanceSymbolCount(ber) === 1, "メインステップではシンボル1")
    s.phase = "attack"
    assert(act(s, "p1", { type: "attack", instanceId: ori.instanceId }) === null, "オリハルコンアタック")
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(ber) === 3, "BS43-RV026-e1: オリハルコン・ゴレムがアタック中は青シンボル3つ")
    s.battle = { attackerInstanceId: other.instanceId, blockerInstanceId: null, directed: false }
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(ber) === 1, "別スピリットがアタック中はシンボル1")
}

// =========================================================================
// 11. BS43-015（魔界遺産ジェノ・レガシー）
// =========================================================================
console.log("=== 11. BS43-015: 魔界煌臨＋召喚/煌臨時コスト3以下コア除去＋煌臨中Lv2魔界アタック時 ===")
{
    const s = game("1939-015")
    enableSoulCore(s)
    const host = put(s, "p1", ASMODEUS, 3) // 名前に「魔界」を含む・Lv2(コア3)
    s.players.p1.hand = [GENO]
    const oppLow = put(s, "p2", RED_SP1, 2) // コスト1 <= 3
    const oppHigh = put(s, "p2", RED_SP4, 2) // コスト4 > 3
    setAttackFlash(s, "p1", "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "BS43-015-e1: 魔界スピリットに煌臨")
    assert(oppLow.cores === 1 && oppHigh.cores === 2, "BS43-015-e3: コスト3以下のみ1コア除去")

    // e4: 煌臨中Lv2で魔界スピリットがアタック→相手スピリット1コア除去
    s.battle = null
    s.isFlashTiming = false
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "魔界スピリットでアタック")
    assert(oppLow.cores + oppHigh.cores === 2, "BS43-015-e4: 煌臨中Lv2で相手スピリット1コア除去")

    // 素召喚（非煌臨）ではe2は動くがe4は動かない
    const sRaw = game("1939-015-raw")
    sRaw.players.p1.hand = [GENO]
    const oppL2 = put(sRaw, "p2", RED_SP1, 2)
    assert(act(sRaw, "p1", { type: "summon", handIndex: 0 }) === null, "素召喚")
    assert(oppL2.cores === 1, "BS43-015-e2: 召喚時コア除去")
    const rawGeno = sRaw.players.p1.field.spirits[0]!
    rawGeno.cores = 3 // Lv2
    sRaw.phase = "attack"
    assert(act(sRaw, "p1", { type: "attack", instanceId: rawGeno.instanceId }) === null, "非煌臨でアタック")
    assert(oppL2.cores === 1, "BS43-015-e4: 非煌臨では発火しない")
}

// =========================================================================
// 12. BS43-RV004（黒皇龍ダークヴルム）
// =========================================================================
console.log("=== 12. BS43-RV004: ライフ1トラッシュでコスト-3＋自バースト不可（必須場面#12）＋星竜煌臨で相手ライフ減 ===")
{
    // ライフを減らさずに通常召喚できる（preludeTargets なし）
    const sSkip = game("1939-rv004-skip", true)
    sSkip.players.p1.hand = [DARKWURM]
    sSkip.players.p1.life = 5
    const r0 = sSkip.players.p1.reserve
    assert(act(sSkip, "p1", { type: "summon", handIndex: 0 }) === null, "ライフを減らさずに通常召喚")
    assert(sSkip.players.p1.life === 5, "ライフは減らない")
    assert(sSkip.players.p1.field.spirits.some((sp) => sp.cardId === DARKWURM), "通常どおり召喚できた")
    assert(sSkip.players.p1.reserve === r0 - 7, "通常コスト6＋召喚コア1＝7コア消費")

    // 本来のコストを払えなくても、ライフで減らせば払えるなら、手札から選べる（#2140）。リザーブ3では払えない
    for (const reserve of [4, 3]) {
        const sShort = game(`1939-rv004-short-${reserve}`, true)
        sShort.players.p1.hand = [DARKWURM]
        sShort.players.p1.life = 5
        sShort.players.p1.reserve = reserve
        const summonOpt = handUsageOptions(sShort, "p1", 0).find((o) => o.kind === "summon")
        assert(summonOpt?.usable === (reserve === 4), `リザーブ${reserve}：召喚を${reserve === 4 ? "選べる" : "選べない"} (${summonOpt?.usable} 必要${summonOpt?.minNeed})`)
        const err = act(sShort, "p1", { type: "summon", handIndex: 0, preludeTargets: [{ effectId: "BS43-RV004-e1", instanceIds: ["life:1"] }] })
        assert((err === null) === (reserve === 4), `リザーブ${reserve}：画面とサーバーの判定が同じ (err=${err})`)
    }

    // ライフ1個をトラッシュに置いてコスト-3、かつ自分のバーストは発動しない（ライフ減少は記録される）
    const sPay = game("1939-rv004-pay", true)
    sPay.players.p1.hand = [DARKWURM]
    sPay.players.p1.life = 4
    sPay.players.p1.burst = DESTAUROS // 自分のライフ減少後バースト
    const r1 = sPay.players.p1.reserve
    assert(act(sPay, "p1", { type: "summon", handIndex: 0, preludeTargets: [{ effectId: "BS43-RV004-e1", instanceIds: ["life:1"] }] }) === null, "ライフ1個をトラッシュに置いて召喚")
    assert(sPay.players.p1.life === 3, "BS43-RV004-e1: ライフが1減った")
    assert(sPay.players.p1.trashCores >= 1, "BS43-RV004-e1: ライフのコアがトラッシュに置かれた")
    assert(sPay.players.p1.burst === DESTAUROS, "BS43-RV004-e1: この効果で自分のバーストは発動しない")
    assert(sPay.players.p1.field.spirits.some((sp) => sp.cardId === DARKWURM), "コスト-3で召喚できた")
    assert(sPay.players.p1.reserve === r1 - 4, "コスト6-3=3＋召喚コア1＝4コア消費")
    assert(sPay.lifeLostThisTurn?.p1 === true, "ライフ減少として記録されている")

    // e2: アタック時BP5000以下破壊 ＆ e3: Lv2-3 自分アタックステップに星竜を《煌臨》すると相手ライフ-1
    const sK = game("1939-rv004-kourin")
    enableSoulCore(sK)
    const dw = put(sK, "p1", DARKWURM, 3) // Lv2
    const oppSp = put(sK, "p2", RED_SP1, 1) // BP1000
    sK.players.p1.hand = [NOVA] // 星竜
    sK.players.p2.life = 5
    sK.phase = "attack"
    assert(act(sK, "p1", { type: "attack", instanceId: dw.instanceId }) === null, "ダークヴルムアタック")
    assert(!sK.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "BS43-RV004-e2: BP5000以下破壊")
    assert(act(sK, "p2", { type: "pass" }) === null, "相手パスで自分フラッシュへ")
    assert(handleAction(sK, "p1", { type: "kourin", handIndex: 0, targetInstanceId: dw.instanceId }) === null, "星竜を煌臨")
    assert(sK.players.p2.life === 4, "BS43-RV004-e3: 星竜《煌臨》時に相手ライフ1減")
}

// =========================================================================
// 13. BS43-RV008（冥将アマイモン）
// =========================================================================
console.log("=== 13. BS43-RV008: 上限6枚オープン（必須場面#13: 6枚以内ヒット＆0ヒット）＋虚神煌臨置換 ===")
{
    // 3枚目に虚神がいる場合→3枚開いて虚神を手札、残り2枚破棄
    const sHit = game("1939-rv008-hit")
    sHit.players.p1.hand = [AMON]
    sHit.players.p1.deck = [RED_SP1, RED_SP4, SPHINX, BLUE_SP3, RED_SP1, RED_SP1, RED_SP1]
    assert(act(sHit, "p1", { type: "summon", handIndex: 0 }) === null, "アマイモン召喚（3枚目に虚神）")
    assert(sHit.players.p1.hand.includes(SPHINX), "BS43-RV008-e1: 3枚目の虚神を手札に加えた")
    assert(sHit.players.p1.trashCards.length === 2, "BS43-RV008-e1: 残りの2枚は破棄された")
    assert(sHit.players.p1.deck.length === 4, "BS43-RV008-e1: 4枚目以降は開かずデッキに残る")

    // 必須場面#13: 上から6枚に虚神がなく、7枚目に虚神がいる場合→6枚で打ち切り、手札0枚、6枚破棄、7枚目はデッキに残る
    const sMiss = game("1939-rv008-miss")
    sMiss.players.p1.hand = [AMON]
    sMiss.players.p1.deck = [RED_SP1, RED_SP1, RED_SP1, RED_SP1, RED_SP1, RED_SP1, SPHINX, RED_SP4]
    assert(act(sMiss, "p1", { type: "summon", handIndex: 0 }) === null, "アマイモン召喚（6枚ヒットなし）")
    assert(!sMiss.players.p1.hand.includes(SPHINX), "BS43-RV008-e1: 7枚目の虚神には届かず手札に加わらない")
    assert(sMiss.players.p1.trashCards.length === 6, "BS43-RV008-e1: 上限6枚すべて破棄された")
    assert(sMiss.players.p1.deck[0] === SPHINX, "BS43-RV008-e1: 7枚目の虚神がデッキトップに残る")

    // e2: 破壊時も同様に動く
    const amonInst = sMiss.players.p1.field.spirits[0]!
    resolveAction(sMiss, "p2", null, { type: "sequence", actions: [{ type: "destroy", count: 1 }, { type: "settleDerived" }] }, undefined, undefined, "spirit", amonInst.instanceId)
    assert(sMiss.players.p1.hand.includes(SPHINX), "BS43-RV008-e2: 破壊時で1枚目の虚神を手札に加えた")

    // e3: Lv2で虚神の《煌臨》条件を《コスト3以上＆Lv1以上》に置換できる（Lv1では置換不可）
    const sRep = game("1939-rv008-rep")
    enableSoulCore(sRep)
    const amonLv2 = put(sRep, "p1", AMON, 3) // Lv2
    const cost3Lv1 = put(sRep, "p1", BLUE_SP3, 1) // コスト3・Lv1（スフィン・クロスの元条件はコスト6以上＆Lv3）
    sRep.players.p1.hand = [SPHINX]
    setAttackFlash(sRep, "p1", "p1")
    assert(handleAction(sRep, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost3Lv1.instanceId }) === null, "BS43-RV008-e3: Lv2でコスト3・Lv1に虚神を煌臨できた")

    const sRepLv1 = game("1939-rv008-rep-lv1")
    enableSoulCore(sRepLv1)
    put(sRepLv1, "p1", AMON, 1) // Lv1
    const cost3Lv1b = put(sRepLv1, "p1", BLUE_SP3, 1)
    sRepLv1.players.p1.hand = [SPHINX]
    setAttackFlash(sRepLv1, "p1", "p1")
    assert(handleAction(sRepLv1, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost3Lv1b.instanceId }) !== null, "BS43-RV008-e3: Lv1では置換できない")
    assert(amonLv2.cardId === AMON, "確認")
}

console.log("すべてのチェックに合格しました 🎉（part1939）")
