// smoke パート2122（BS48 u01：13枚・30エントリの網羅テスト）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"

const C006 = "BS48-006" // 獅子竜トゥリバンガ（赤・4・古竜）
const C007 = "BS48-007" // 星獣竜キュパリッソス（赤・4・星竜）
const C009 = "BS48-009" // 爆焔龍マ・ゼーガ -人態-（赤・5・天渡/古竜）
const C013 = "BS48-013" // 海星龍デルピニオス（赤・7・界渡/星竜）
const C014 = "BS48-014" // 爆心龍マ・オン -龍態-（赤・8・天渡/古竜）
const C016 = "BS48-016" // ベビーエイリゴン（紫・3・死竜）
const C018 = "BS48-018" // 侍女ドール†ソノラ†（紫・3・界渡/呪鬼/魔影）
const C020 = "BS48-020" // ガラフィンスネーク（紫・3・妖蛇）
const C021 = "BS48-021" // エイリゴン（紫・4・死竜）
const C024 = "BS48-024" // 蛇王妃ネフェルーラ（紫・5・妖蛇）
const C028 = "BS48-028" // マザーエイリゴン（紫・6・死竜）
const C031 = "BS48-031" // 原初蛇皇アモン・ケマテラ（紫・7・界渡/妖蛇）
const CRV002 = "BS48-RV002" // 闇騎士ランスロット（紫・5・天渡/覇皇/魔影）

const VANILLA = "BS01-002" // ロクケラトプス（赤・1・バニラ・BP1000/3000）
const GREEN_VANILLA = "BS01-053" // リーヴォルフ（緑・2・剣獣）
const YOJA3 = "BS01-034" // バイ・パイソン（紫・3・妖蛇・BP2000/3000）
const DOLL_JUKI = "BS47-018" // 踊子ドール†ラムレット†（紫・5・呪鬼）
const KOURIN_SEIRYU = "BS41-009" // 星竜・赤・6・煌臨：赤＆コスト3以上
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・4・アルティメット・Lv3 BP6000）

// 系統：「創造」のカードがまだ未収録のためテスト用ダミーを CARD_DB に一時登録する
const TEST_SOZO = "TEST-BS48-SOZO"
const sozoDummy: CardData = {
    cardId: TEST_SOZO,
    name: "テスト創造スピリット",
    type: "spirit",
    colors: ["red"],
    cost: 2,
    reduction: ["red"],
    family: ["創造"],
    levels: [
        { level: 1, cores: 1, bp: 2000 },
        { level: 2, cores: 3, bp: 5000 },
    ],
    symbol: ["red"],
    flash: false,
    rarity: "C",
    limited: false,
    effect: "",
    effects: [],
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C006).name === "獅子竜トゥリバンガ", "C006")
    assert(getCard(C007).name === "星獣竜キュパリッソス", "C007")
    assert(getCard(C009).name === "爆焔龍マ・ゼーガ -人態-", "C009")
    assert(getCard(C013).name === "海星龍デルピニオス", "C013")
    assert(getCard(C014).name === "爆心龍マ・オン -龍態-", "C014")
    assert(getCard(C016).name === "ベビーエイリゴン", "C016")
    assert(getCard(C018).name === "侍女ドール†ソノラ†", "C018")
    assert(getCard(C020).name === "ガラフィンスネーク", "C020")
    assert(getCard(C021).name === "エイリゴン", "C021")
    assert(getCard(C024).name === "蛇王妃ネフェルーラ", "C024")
    assert(getCard(C028).name === "マザーエイリゴン", "C028")
    assert(getCard(C031).name === "原初蛇皇アモン・ケマテラ", "C031")
    assert(getCard(CRV002).name === "闇騎士ランスロット", "CRV002")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA")
    assert(getCard(GREEN_VANILLA).colors.includes("green"), "GREEN_VANILLA")
    assert(getCard(YOJA3).family.includes("妖蛇") && getCard(YOJA3).cost === 3, "YOJA3")
    assert(getCard(DOLL_JUKI).name.includes("ドール") && getCard(DOLL_JUKI).family.includes("呪鬼"), "DOLL_JUKI")
    assert(getCard(KOURIN_SEIRYU).family.includes("星竜"), "KOURIN_SEIRYU")
    assert(getCard(ULT).type === "ultimate", "ULT")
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
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    enableSoulCore(s, { zone: "reserve" })
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const zone = getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"
    s.players[pid].field[zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function toAttack(s: GameState, pid: PlayerId = "p1"): void {
    act(s, pid, { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップへ移行")
}

function inOwnFlash(s: GameState, use: () => string | null): string | null {
    const dummy = put(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId }) === null, "ダミーアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null && s.priorityPlayer === "p1", "p1 に優先権")
    const err = use()
    s.battle = null
    s.isFlashTiming = false
    s.flashCount = 0
    s.priorityPlayer = null as never
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x !== dummy)
    refreshLevelAsOverrides(s)
    return err
}

function destroyByOpp(s: GameState, pid: PlayerId, instanceId: string): void {
    const oppPid: PlayerId = pid === "p1" ? "p2" : "p1"
    destroySpirit(s, pid, instanceId, "destroy", { sourcePid: oppPid, sourceType: "magic" })
}

function destroyBySelf(s: GameState, pid: PlayerId, instanceId: string): void {
    destroySpirit(s, pid, instanceId, "destroy", { sourcePid: pid, sourceType: "spirit" })
}

console.log("=== 1. BS48-006 獅子竜トゥリバンガ（e1: 古竜BP+3000 / e2: Lv2アタック時破壊） ===")
{
    const s = game("bs48-006")
    const me = put(s, "p1", C006, 1) // Lv1 BP3000
    const ally = put(s, "p1", C009, 1) // 古竜 Lv1 BP6000
    const other = put(s, "p1", VANILLA, 1) // 非古竜 Lv1 BP1000
    assert(effectiveBp(s, "p1", me) === 3000, "メイン中はBP+なし")
    toAttack(s, "p1")
    assert(effectiveBp(s, "p1", me) === 6000, "自分アタックステップ中は自身も+3000")
    assert(effectiveBp(s, "p1", ally) === 9000, "他の古竜も+3000")
    assert(effectiveBp(s, "p1", other) === 1000, "古竜以外は+3000されない")

    // Lv1アタックでは e2 は発火しない
    const opp1 = put(s, "p2", C006, 1) // BP3000
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp1.instanceId), "Lv1アタックでは破壊しない")
}
{
    const s = game("bs48-006-lv2")
    const me = put(s, "p1", C006, 3) // Lv2
    const oppSmall = put(s, "p2", C006, 3) // BP6000（対象）
    const oppUlt = put(s, "p2", ULT, 1) // アルティメット BP6000（対象外）
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSmall.instanceId), "Lv2アタックでBP6000以下を破壊")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "アルティメットは破壊されない")
}

console.log("=== 2. BS48-007 星獣竜キュパリッソス（e1: 星竜煌臨時にトラッシュからコア2個） ===")
{
    const s = game("bs48-007-ok")
    const host = put(s, "p1", C007, 1)
    s.players.p1.trashCores = 3
    s.players.p1.hand = [KOURIN_SEIRYU]
    toAttack(s, "p1")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "星竜を煌臨")
    // 1個 + トラッシュから2個 = 3個（ソウルコアはリザーブ→トラッシュで trashCores: 3 + 1 - 2 = 2）
    assert(host.cores === 3, `星竜の煌臨でコア2個が置かれる（実測=${host.cores}）`)
    assert(s.players.p1.trashCores === 2, `トラッシュコアが2個減ってソウルコア1個分増える（実測=${s.players.p1.trashCores}）`)
}
{
    const s = game("bs48-007-non-seiryu")
    const host = put(s, "p1", C007, 1)
    s.players.p1.trashCores = 3
    s.players.p1.hand = [C009] // 古竜（星竜ではない）
    toAttack(s, "p1")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "非星竜を煌臨")
    assert(host.cores === 1, `星竜以外の煌臨ではコアが置かれない（実測=${host.cores}）`)
}

console.log("=== 3. BS48-009 爆焔龍マ・ゼーガ -人態-（e1:煌臨 / e2:煌臨時 / e3:アタック時 / e4:創造召喚） ===")
{
    // e1 + e2：古竜（C006）に煌臨→相手BP10000以下破壊＋1ドロー＋煌臨元の古竜をコスト支払い召喚
    const s = game("bs48-009-kourin")
    const host = put(s, "p1", C006, 1)
    const opp = put(s, "p2", C006, 3) // BP6000
    s.players.p1.hand = [C009]
    const deckBefore = s.players.p1.deck.length
    toAttack(s, "p1")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "e1: 赤コスト3以上に煌臨成功")
    assert(host.cardId === C009, "e1: 重ね替え完了")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "e2: BP10000以下を破壊")
    assert(s.players.p1.deck.length === deckBefore - 1, "e2: 1枚ドロー")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C006), "e2: 煌臨元の古竜を召喚")
}
{
    // e1不成立：赤以外のコスト3（YOJA3）には煌臨不可
    const s = game("bs48-009-kourin-ng")
    const badHost = put(s, "p1", YOJA3, 1)
    s.players.p1.hand = [C009]
    toAttack(s, "p1")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId })) !== null, "e1: 紫スピリットには煌臨できない")
}
{
    // e3：アタック時（煌臨元の古竜を召喚）
    const s = game("bs48-009-attack")
    const me = put(s, "p1", C009, 1)
    me.kourinOrigins = [C006]
    const opp = put(s, "p2", C006, 3)
    const deckBefore = s.players.p1.deck.length
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "e3: アタック時破壊")
    assert(s.players.p1.deck.length === deckBefore - 1, "e3: アタック時1ドロー")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C006), "e3: アタック時に煌臨元の古竜を召喚")
}
{
    // e4：Lv2・3フラッシュ起動で手札・手元の「創造」をターン1回召喚
    CARD_DB.set(TEST_SOZO, sozoDummy)
    try {
        const s = game("bs48-009-e4")
        const me = put(s, "p1", C009, 2) // Lv2
        const attacker = put(s, "p1", VANILLA, 1)
        s.players.p1.hand = [TEST_SOZO]
        s.players.p1.tegamoto = [TEST_SOZO]
        // メインステップでは起動不可
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS48-009-e4" }) !== null, "e4: メインステップでは起動不可")

        toAttack(s, "p1")
        act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
        act(s, "p2", { type: "pass" })
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS48-009-e4" }) === null, "e4: 起動成功")
        assert(s.players.p1.field.spirits.some((x) => x.cardId === TEST_SOZO), "e4: 創造カードを召喚")
        // ターン1回なので2回目は不可
        act(s, "p2", { type: "pass" })
        assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS48-009-e4" }) !== null, "e4: 同一ターン2回目は不可")

        // 手元のみから召喚・Lv1では起動不可の確認
        const s2 = game("bs48-009-e4-tegamoto")
        const me2 = put(s2, "p1", C009, 2)
        const lv1 = put(s2, "p1", C009, 1)
        const atk2 = put(s2, "p1", VANILLA, 1)
        s2.players.p1.hand = []
        s2.players.p1.tegamoto = [TEST_SOZO]
        toAttack(s2, "p1")
        act(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
        act(s2, "p2", { type: "pass" })
        assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: lv1.instanceId, effectId: "BS48-009-e4" }) !== null, "e4: Lv1では起動不可")
        assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS48-009-e4" }) === null, "e4: 手元から起動成功")
        assert(s2.players.p1.field.spirits.some((x) => x.cardId === TEST_SOZO), "e4: 手元からも創造カードを召喚")
        assert(s2.players.p1.tegamoto.length === 0, "e4: 手元から消費")
    } finally {
        CARD_DB.delete(TEST_SOZO)
    }
}

console.log("=== 4. BS48-013 海星龍デルピニオス（e1:煌臨 / e2:煌臨時 / e3:アタック時 / e4:破壊時ドロー） ===")
{
    // e1 + e2 + e4：疲労状態の赤コスト5（C009）に煌臨→相手破壊で回復＆Lv2なのでe4で1ドロー
    const s = game("bs48-013-kourin")
    const host = put(s, "p1", C009, 2) // コスト5・コア2（煌臨後Lv2）
    host.isRested = true
    const opp = put(s, "p2", C006, 3) // BP6000
    s.players.p1.hand = [C013]
    const deckBefore = s.players.p1.deck.length
    toAttack(s, "p1")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "e1: 赤コスト5以上に煌臨")
    assert(host.cardId === C013, "e1: 重ね替え完了")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "e2: 相手破壊を支払う")
    assert(!host.isRested, "e2: 自身が回復する")
    assert(s.players.p1.deck.length === deckBefore - 1, "e4: 自分スピリット効果の破壊で1ドロー")
}
{
    // e1不成立（コスト4）＆ e2不成立（回復状態だと支払えない Q6926）
    const s = game("bs48-013-ng")
    const cost4 = put(s, "p1", C006, 1)
    const refreshedHost = put(s, "p1", C009, 1) // 回復状態・Lv1
    const opp = put(s, "p2", C006, 1)
    s.players.p1.hand = [C013]
    toAttack(s, "p1")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: cost4.instanceId })) !== null, "e1: コスト4には煌臨不可")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: refreshedHost.instanceId })) === null, "回復ホストへ煌臨")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "e2: 回復状態では破壊コストも払えない")
}
{
    // e3：アタック時（破壊して回復）＋ Lv1ではe4不発
    const s = game("bs48-013-attack")
    const me = put(s, "p1", C013, 1) // Lv1
    const opp = put(s, "p2", C006, 1)
    const deckBefore = s.players.p1.deck.length
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "e3: アタック時に相手破壊")
    assert(!me.isRested, "e3: 回復する")
    assert(s.players.p1.deck.length === deckBefore, "e4: Lv1ではドローしない")
}

console.log("=== 5. BS48-014 爆心龍マ・オン -龍態-（e1:セット耐性 / e2:バースト / e3:古竜アタック時subjectBp破壊） ===")
{
    // e1：トラッシュに古竜スピリットあり→相手の効果で破棄されない / なし→破棄される
    const s1 = game("bs48-014-e1-ok")
    placeBurst(s1, "p1", C014)
    s1.players.p1.trashCards = [C006]
    resolveAction(s1, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s1.players.p1.burst === C014, "e1: 古竜がトラッシュにあれば相手効果で破棄されない")

    const s2 = game("bs48-014-e1-ng")
    placeBurst(s2, "p1", C014)
    s2.players.p1.trashCards = [VANILLA]
    resolveAction(s2, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s2.players.p1.burst === null, "e1: 古竜がトラッシュに無ければ破棄される")
}
{
    // e2：相手のアルティメットのアタック後にバースト発動→召喚＋1ドロー＋古竜すべてBP+5000
    const s = game("bs48-014-e2")
    s.turnPlayer = "p2"
    placeBurst(s, "p1", C014)
    const allyKoryu = put(s, "p1", C006, 1) // BP3000
    const oppUlt = put(s, "p2", ULT, 1)
    const deckBefore = s.players.p1.deck.length
    toAttack(s, "p2")
    act(s, "p2", { type: "attack", instanceId: oppUlt.instanceId })
    const summoned = s.players.p1.field.spirits.find((x) => x.cardId === C014)
    assert(summoned !== undefined, "e2: 相手アルティメットのアタック後にバースト召喚")
    assert(s.players.p1.deck.length === deckBefore - 1, "e2: 1枚ドロー")
    assert(effectiveBp(s, "p1", allyKoryu) === 8000, `e2: 自分の古竜すべてBP+5000（実測=${effectiveBp(s, "p1", allyKoryu)}）`)
}
{
    // e3：Lv2で古竜（C006 Lv1、アタックステップ中実効BP6000、Lv1アタック時効果なし）がアタック
    // → subjectBp（6000）以下のみ破壊（selfBp 10000 ではないことを確認）
    const s = game("bs48-014-e3")
    put(s, "p1", C014, 3) // Lv2 BP10000（+3000で13000）
    const atkKoryu = put(s, "p1", C006, 1) // 古竜 Lv1 BP3000 + e1で6000
    const opp8000 = put(s, "p2", C009, 2) // BP8000（subjectBp 6000超、selfBp以下）
    const opp6000 = put(s, "p2", C006, 3) // BP6000（対象）
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: atkKoryu.instanceId })
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp6000.instanceId), "e3: subjectBp以下を破壊")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp8000.instanceId), "e3: subjectBp超は破壊しない（selfBpではない）")
}
{
    // e3不成立：Lv1では発火しない
    const s = game("bs48-014-e3-ng")
    put(s, "p1", C014, 1) // Lv1
    const atkKoryu = put(s, "p1", C006, 1)
    const opp = put(s, "p2", VANILLA, 1)
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: atkKoryu.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "e3: Lv1では発火しない")
}

console.log("=== 6. BS48-016 ベビーエイリゴン（e1:エンドステップ自己召喚 / e2:トラッシュ召喚時ドロー） ===")
{
    const s = game("bs48-016-trash")
    s.players.p1.trashCards = [C016]
    const deckBefore = s.players.p1.deck.length
    endTurn(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C016), "e1: 自分エンドステップにトラッシュから召喚")
    assert(s.players.p1.deck.length === deckBefore - 1, "e2: トラッシュから召喚されたので1ドロー")
}
{
    // 手札から召喚では e2 不発
    const s = game("bs48-016-hand")
    s.players.p1.hand = [C016]
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C016), "手札から召喚成功")
    assert(s.players.p1.deck.length === deckBefore, "e2: 手札からの召喚ではドローしない")
}

console.log("=== 7. BS48-018 侍女ドール†ソノラ†（e1:3枚オープン / e2:他の呪鬼召喚で相手手元破棄） ===")
{
    const s = game("bs48-018-e1")
    s.players.p1.hand = [C018]
    s.players.p1.deck = [C018, DOLL_JUKI, VANILLA, VANILLA]
    s.players.p2.tegamoto = [GREEN_VANILLA, VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.includes(DOLL_JUKI), "e1: ソノラ以外のドールを手札に加える")
    assert(s.players.p1.trashCards.includes(C018), "e1: 同名ソノラは手札に加えず破棄")
    assert(s.players.p2.tegamoto.includes(GREEN_VANILLA), "e2: 自身の召喚では発火しない")

    // 他の呪鬼（DOLL_JUKI）を召喚すると相手手元の緑を破棄
    const idx = s.players.p1.hand.indexOf(DOLL_JUKI)
    act(s, "p1", { type: "summon", handIndex: idx })
    assert(!s.players.p2.tegamoto.includes(GREEN_VANILLA), "e2: 他の呪鬼召喚で相手手元の緑を破棄")
    assert(s.players.p2.tegamoto.includes(VANILLA), "e2: 相手手元の赤は残る")
}

console.log("=== 8. BS48-020 ガラフィンスネーク（e1:アタック時に同名以外のコスト3以下妖蛇を召喚） ===")
{
    const s = game("bs48-020-ok")
    const me = put(s, "p1", C020, 1)
    s.players.p1.trashCards = [C020, C024, YOJA3] // 同名・コスト5は除外、YOJA3のみ対象
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === YOJA3), "e1: コスト3以下の妖蛇をコスト支払い召喚")
    assert(s.players.p1.trashCards.includes(C020) && s.players.p1.trashCards.includes(C024), "e1: 同名とコスト5は残る")
}

console.log("=== 9. BS48-021 エイリゴン（e1:召喚時1ドロー / e2:死竜アタックで相手手元破棄） ===")
{
    const s = game("bs48-021")
    s.players.p1.hand = [C021]
    s.players.p2.tegamoto = [GREEN_VANILLA, VANILLA]
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.deck.length === deckBefore - 1, "e1: 召喚時1ドロー")

    const nonShiryu = put(s, "p1", VANILLA, 1)
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: nonShiryu.instanceId })
    assert(s.players.p2.tegamoto.includes(GREEN_VANILLA), "e2: 死竜以外のアタックでは破棄しない")
}
{
    const s = game("bs48-021-e2-ok")
    const me = put(s, "p1", C021, 1)
    s.players.p2.tegamoto = [GREEN_VANILLA, VANILLA]
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(!s.players.p2.tegamoto.includes(GREEN_VANILLA), "e2: 死竜のアタックで相手手元の緑を破棄")
    assert(s.players.p2.tegamoto.includes(VANILLA), "e2: 赤は残る")
}
{
    const s = game("bs48-021-e2-red-only")
    const me = put(s, "p1", C021, 1)
    s.players.p2.tegamoto = [VANILLA]
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.players.p2.tegamoto.includes(VANILLA), "e2: 緑/白/青が無ければ、赤だけの手元からは破棄しない")
}

console.log("=== 10. BS48-024 蛇王妃ネフェルーラ（e1:召喚時妖蛇破棄→2ドロー / e2:Lv2アタック時コア2個リザーブ） ===")
{
    const s = game("bs48-024-ok")
    s.players.p1.hand = [C024, YOJA3]
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.trashCards.includes(YOJA3), "e1: 手札の妖蛇を破棄")
    assert(s.players.p1.deck.length === deckBefore - 2, "e1: 2枚ドロー")
}
{
    const s = game("bs48-024-ng")
    s.players.p1.hand = [C024, VANILLA] // 妖蛇なし
    const deckBefore = s.players.p1.deck.length
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.deck.length === deckBefore, "e1: 妖蛇が無く払えないので不発")
}
{
    const s = game("bs48-024-e2")
    const me = put(s, "p1", C024, 3) // Lv2
    const oppUlt = put(s, "p2", ULT, 3)
    const oppResBefore = s.players.p2.reserve
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(oppUlt.cores === 1 && s.players.p2.reserve === oppResBefore + 2, "e2: Lv2アタックで相手アルティメットのコア2個をリザーブへ")
}

console.log("=== 11. BS48-028 マザーエイリゴン（e1:召喚時エイリゴン展開 / e2:フラッシュ破壊ドロー / e3:Lv2紫破壊時コアトラッシュ） ===")
{
    const s = game("bs48-028")
    s.players.p1.hand = [C028]
    s.players.p1.trashCards = [C016, C021, C028] // コスト3・4は召喚、コスト6は対象外
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C016), "e1: ベビーエイリゴン無償召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C021), "e1: エイリゴン無償召喚")
    assert(s.players.p1.trashCards.includes(C028), "e1: コスト6のマザーエイリゴンは対象外")

    // e2 + e3：アタックステップのフラッシュで自分の紫を破壊して1ドロー→Lv2なのでe3で相手アルティメットのコア2個をトラッシュへ
    const mother = s.players.p1.field.spirits.find((x) => x.cardId === C028)!
    mother.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    const oppUlt = put(s, "p2", ULT, 3)
    const oppTrashBefore = s.players.p2.trashCores
    const deckBefore = s.players.p1.deck.length
    toAttack(s, "p1")
    act(s, "p1", { type: "attack", instanceId: mother.instanceId })
    act(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: mother.instanceId, effectId: "BS48-028-e2" }) === null, "e2: 起動成功")
    assert(s.players.p1.deck.length === deckBefore - 1, "e2: 紫破壊で1ドロー")
    assert(oppUlt.cores === 1 && s.players.p2.trashCores === oppTrashBefore + 2, "e3: 紫破壊で相手コア2個をトラッシュへ")
}

console.log("=== 12. BS48-031 原初蛇皇アモン・ケマテラ（e1:煌臨 / e2:召喚時 / e3:煌臨時 / e4:Lv3相手による妖蛇破壊時ライフ） ===")
{
    // e2：召喚時（同名ターン1回・手札/トラッシュから合計コスト12まで1コストずつ召喚）
    const s = game("bs48-031-summon")
    s.players.p1.hand = [C031, YOJA3]
    s.players.p1.trashCards = [C024]
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === YOJA3), "e2: 手札の妖蛇を1コスト召喚")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === C024), "e2: トラッシュの妖蛇を1コスト召喚")

    // 同一ターン2枚目は同名ターン1回で不発
    s.players.p1.reserve = 12
    s.players.p1.hand = [C031]
    s.players.p1.trashCards.push(YOJA3)
    const beforeCount = s.players.p1.field.spirits.length
    act(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.field.spirits.length === beforeCount + 1, "e2: 同名ターン1回で2枚目は展開しない")
}
{
    // e1 + e3 + e4：妖蛇コスト5（C024）に煌臨→e3で展開→Lv3で相手の破壊によりライフ-1
    const s = game("bs48-031-kourin")
    const host = put(s, "p1", C024, 4) // コスト5・煌臨後Lv3
    const badHost = put(s, "p1", YOJA3, 1) // コスト3（煌臨不可）
    s.players.p1.hand = [C031]
    s.players.p1.trashCards = [YOJA3]
    toAttack(s, "p1")
    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId })) !== null, "e1: コスト3の妖蛇には煌臨不可")

    assert(inOwnFlash(s, () => handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })) === null, "e1: 妖蛇コスト5以上に煌臨")
    assert(host.cardId === C031, "e1: 重ね替え完了")
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === YOJA3).length === 2, "e3: 煌臨時にトラッシュの妖蛇を展開")

    // e4：相手による破壊で相手ライフ-1、自分の破壊では不発
    const lifeBefore = s.players.p2.life
    const yojaSelf = s.players.p1.field.spirits.find((x) => x.cardId === YOJA3)!
    destroyBySelf(s, "p1", yojaSelf.instanceId)
    assert(s.players.p2.life === lifeBefore, "e4: 自分の効果での破壊ではライフを減らさない")

    const yojaOpp = s.players.p1.field.spirits.find((x) => x.cardId === YOJA3)!
    destroyByOpp(s, "p1", yojaOpp.instanceId)
    assert(s.players.p2.life === lifeBefore - 1, "e4: 相手による妖蛇破壊で相手ライフ-1")
}

console.log("=== 13. BS48-RV002 闇騎士ランスロット（e1:トラッシュ自己召喚 / e2:バースト / e3:召喚時疲労破壊） ===")
{
    // e1：コスト3破壊でトラッシュから1コスト召喚（コスト4では不発）＋ e3：召喚時に疲労状態の相手アルティメットを破壊
    const s = game("bs48-rv002-e1")
    const c4 = put(s, "p1", C021, 1) // コスト4
    const c3 = put(s, "p1", C016, 1) // コスト3
    const oppUlt = put(s, "p2", ULT, 1)
    oppUlt.isRested = true
    s.players.p1.trashCards = [CRV002]

    destroyBySelf(s, "p1", c4.instanceId)
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === CRV002), "e1: コスト4の破壊では召喚されない")

    destroyBySelf(s, "p1", c3.instanceId)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CRV002), "e1: コスト3の破壊でトラッシュから1コスト召喚")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "e3: 召喚時に疲労状態の相手アルティメットを破壊")
}
{
    // e2：相手による自分のスピリット破壊後にバースト発動→紫スピリット回収→settleDerived→バースト召喚
    const s = game("bs48-rv002-e2")
    placeBurst(s, "p1", CRV002)
    s.players.p1.trashCards = [C016]
    const victim = put(s, "p1", VANILLA, 1)
    const oppRefreshed = put(s, "p2", ULT, 1) // 回復状態（e3の対象外）
    destroyByOpp(s, "p1", victim.instanceId)
    assert(s.players.p1.hand.includes(C016), "e2: トラッシュの紫スピリットを手札に戻す")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === CRV002), "e2: この効果発揮後にバースト召喚")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === oppRefreshed.instanceId), "e3: 回復状態は破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part2122）")
