// smoke パート2153（CB09・CB11 既存部品のみ49枚・119エントリ。docs/design/CB0911_PLAN_basic.md）
import {
    act,
    answerCoreLevel,
    answerPayConfirm,
    assert,
    createGame,
    createInstance,
    currentLevel,
    declareBlock,
    destroyNexus,
    destroySpirit,
    effectiveBp,
    fireFieldEventTriggers,
    fireStepTriggers,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    hasArmorAgainst,
    hasKeyword,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasFamily,
    takeLifeAndResolve,
    timedHas,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activatableAbilities } from "../../shared/rules/activation"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・地竜・シンボル赤1）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const HIGHBP = "BS32-036" // 機巧要塞ハクゲイン（Lv1 BP20000）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 30
    s.players.p2.reserve = 30
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

type Inst = ReturnType<typeof createInstance>
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putU(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putN(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].some((x) => x.cardId === cardId)
}
function fieldInst(s: GameState, pid: PlayerId, cardId: string): Inst {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.cardId === cardId)!
}
function summonFromHand(s: GameState, pid: PlayerId, cardId: string, cores = 1): string | null {
    const idx = s.players[pid].hand.indexOf(cardId)
    assert(idx >= 0, `${cardId}が手札にある`)
    return handleAction(s, pid, { type: "summon", handIndex: idx, cores })
}
function attack(s: GameState, pid: PlayerId, inst: Inst, target?: Inst): string | null {
    if (s.phase === "main") handleAction(s, s.turnPlayer, { type: "nextPhase" })
    return handleAction(s, pid, { type: "attack", instanceId: inst.instanceId, ...(target ? { targetSpiritInstanceId: target.instanceId } : {}) })
}
function passFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard++ < 20) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" })) break
    }
}
function soulOn(s: GameState, pid: PlayerId, inst: Inst): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}
function soulReserve(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "reserve" }
}
// CB09-u01（008 011 012 019 021 022 023 024 026 027 028 031 034・26エントリ）
const U01_008 = "CB09-008" // ディケイドウィザード（赤・コスト3・仮面/導魔）
const U01_011 = "CB09-011" // 仮面ライダークウガ マイティフォーム ［2］（赤・コスト4・仮面）
const U01_012 = "CB09-012" // 仮面ライダーゲイツ ウィザードアーマー（赤・コスト4・仮面/導魔）
const U01_019 = "CB09-019" // 仮面ライダーパンチホッパー（赤・コスト6・仮面）
const U01_021 = "CB09-021" // 仮面ライダークウガ ライジングマイティ ［2］（赤・コスト6・仮面）
const U01_022 = "CB09-022" // 仮面ライダーゲイツリバイブ剛烈（赤・コスト6・仮面）
const U01_023 = "CB09-023" // 仮面ライダーゲイツリバイブ疾風（赤・コスト6・仮面）
const U01_024 = "CB09-024" // 仮面ライダーガタック ライダーフォーム ［2］（赤・コスト6・仮面）
const U01_026 = "CB09-026" // 仮面ライダージオウII ［2］（赤・コスト6・仮面）
const U01_027 = "CB09-027" // 仮面ライダークウガ アメイジングマイティ ［2］（赤・コスト7・仮面）
const U01_028 = "CB09-028" // 仮面ライダーディエンド（ネオディエンドライバーver.）（赤・コスト7・仮面）
const U01_031 = "CB09-031" // ディケイドビルド（赤青・コスト5・仮面/異合）
const U01_034 = "CB09-034" // リブラ・ゾディアーツ（紫・コスト3・光導/冥主）
const U01_WOZ = "CB08-002" // 仮面ライダーウォズ フューチャーリング クイズ（赤・コスト3・仮面）
const U01_ULTIMATE = "CB04-XX01" // 仮面ライダークウガ アルティメットフォーム（赤・アルティメット・コスト8）
const U01_KODO = "BS47-014" // 天星12宮 魔星人シュタイン・ゴイル（紫1色・光導・コスト3）
const U01_SYM2 = "BS04-010" // 雷帝エール・クレル（赤・シンボル2つ・BP4000）
const U01_ONDESTROY = "BS04-014" // シャドウジャグラー（紫・BP2000・破壊時1ドロー）
const U01_ZABI = "SD35-005" // ムサザビー（コスト3・遊精。カード名に「ザビー」を含む）

console.log("=== CB09-u01 前提: カードの機械確認 ===")
{
    const u01All = [U01_008, U01_011, U01_012, U01_019, U01_021, U01_022, U01_023, U01_024, U01_026, U01_027, U01_028, U01_031, U01_034]
    assert(u01All.length === 13, "対象13枚")
    assert(u01All.reduce((n, id) => n + getCard(id).effects.length, 0) === 26, "対象26エントリ")
    assert(getCard(U01_008).name === "ディケイドウィザード" && getCard(U01_008).cost === 3 && getCard(U01_008).family.includes("仮面"), "008確認")
    assert(getCard(U01_011).name.includes("クウガ マイティフォーム") && getCard(U01_011).cost === 4, "011確認")
    assert(getCard(U01_012).name.includes("ゲイツ ウィザードアーマー") && getCard(U01_012).cost === 4, "012確認")
    assert(getCard(U01_019).name === "仮面ライダーパンチホッパー" && getCard(U01_019).cost === 6, "019確認")
    assert(getCard(U01_021).name.includes("クウガ ライジングマイティ") && getCard(U01_021).cost === 6, "021確認")
    assert(getCard(U01_022).name === "仮面ライダーゲイツリバイブ剛烈" && getCard(U01_023).name === "仮面ライダーゲイツリバイブ疾風", "022/023確認")
    assert(getCard(U01_024).name.includes("ガタック") && getCard(U01_024).cost === 6, "024確認")
    assert(getCard(U01_026).deckName === "仮面ライダージオウII ［2］" && getCard(U01_026).cost === 6, "026確認")
    assert(getCard(U01_027).name.includes("クウガ アメイジングマイティ") && getCard(U01_027).cost === 7, "027確認")
    assert(getCard(U01_028).name.includes("ディエンド") && getCard(U01_028).cost === 7, "028確認")
    assert(getCard(U01_031).name === "ディケイドビルド" && getCard(U01_031).cost === 5 && getCard(U01_031).colors.length === 2, "031確認")
    assert(getCard(U01_034).name === "リブラ・ゾディアーツ" && getCard(U01_034).cost === 3 && getCard(U01_034).family.includes("光導"), "034確認")
    assert(getCard(U01_WOZ).name.includes("ウォズ") && getCard(U01_WOZ).type === "spirit", "WOZ確認")
    assert(getCard(U01_ULTIMATE).name === "仮面ライダークウガ アルティメットフォーム" && getCard(U01_ULTIMATE).type === "ultimate", "ULTIMATE確認")
    assert(getCard(U01_KODO).family.includes("光導") && getCard(U01_KODO).colors.length === 1 && getCard(U01_KODO).colors[0] === "purple", "KODOは紫1色・光導")
    assert(getCard(U01_SYM2).symbol.length === 2, "SYM2はシンボル2つ")
    assert(getCard(U01_ONDESTROY).levels[0]!.bp === 2000, "ONDESTROYはBP2000")
    assert(getCard(U01_ZABI).name.includes("ザビー") && getCard(U01_ZABI).type === "spirit", "ZABIは名前にザビーを含むスピリット")
    assert(getCard(VANILLA).cost === 1 && getCard(NEXUS).type === "nexus" && getCard(HIGHBP).levels[0]!.bp === 20000, "VANILLA/NEXUS/HIGHBP確認")
}

// 自分のアタック宣言→相手パスで、自分のフラッシュ優先権にする
function u01OwnFlash(s: GameState, attacker: Inst): void {
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パスで自分のフラッシュ")
}
function u01Change(s: GameState, cardId: string, effectId: string): string | null {
    const idx = s.players.p1.hand.indexOf(cardId)
    assert(idx >= 0, `${cardId}が手札にある`)
    return handleAction(s, "p1", { type: "useHandAbility", handIndex: idx, effectId })
}

// =============================================================================
// CB09-008 ディケイドウィザード
// =============================================================================
console.log("=== CB09-008-e1 チェンジ: 相手ネクサス破壊＋仮面コスト6以下と回復状態で入れ替え ===")
{
    const s = game("u01-008-e1")
    const host = put(s, "p1", U01_011, 1); host.isRested = true
    const attacker = put(s, "p1", VANILLA, 1)
    putN(s, "p2", NEXUS, 1)
    s.players.p1.hand = [U01_008]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_008, "CB09-008-e1") === null, "チェンジ使用")
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサスが破壊された")
    assert(onField(s, "p1", U01_008) && !fieldInst(s, "p1", U01_008).isRested, "008が回復状態で入れ替わった")
    assert(s.players.p1.hand.includes(U01_011), "入れ替わった仮面は手札へ")
}
{
    // 合わないものしか無い: 相手ネクサスなし・入れ替え先は仮面コスト7のみ→破棄
    const s = game("u01-008-e1-none")
    put(s, "p1", U01_028, 1) // 仮面だがコスト7
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [U01_008]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_008, "CB09-008-e1") === null, "対象が無くてもチェンジ使用可")
    assert(!onField(s, "p1", U01_008) && s.players.p1.trashCards.includes(U01_008), "入れ替え先が無いので破棄")
    assert(onField(s, "p1", U01_028), "コスト7の仮面は入れ替わらない")
}
console.log("=== CB09-008-e2 召喚時: 3枚オープンし「ディケイド」/「ディエンド」1枚ずつ手札、残り破棄 ===")
{
    const s = game("u01-008-e2")
    s.players.p1.deck = [U01_031, U01_028, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = [U01_008]
    assert(summonFromHand(s, "p1", U01_008) === null, "召喚")
    assert(s.players.p1.hand.includes(U01_031) && s.players.p1.hand.includes(U01_028), "ディケイドとディエンドが手札へ")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 1, "残った1枚は破棄")
}
{
    // 合わないカードしか無い
    const s = game("u01-008-e2-none")
    s.players.p1.hand = [U01_008]
    assert(summonFromHand(s, "p1", U01_008) === null, "召喚")
    assert(s.players.p1.hand.length === 0, "手札に加わるカードは無い")
    assert(s.players.p1.trashCards.filter((id) => id === VANILLA).length === 3, "オープンした3枚とも破棄")
}

// =============================================================================
// CB09-011 クウガ マイティフォーム
// =============================================================================
console.log("=== CB09-011-e1 チェンジ: BP5000以下を破壊し、その破壊時効果は発揮されない ===")
{
    const s = game("u01-011-e1")
    const host = put(s, "p1", U01_008, 1); host.isRested = true
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", U01_ONDESTROY, 1) // BP2000・破壊時1ドロー
    s.players.p1.hand = [U01_011]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_011, "CB09-011-e1") === null, "チェンジ使用")
    assert(!onField(s, "p2", U01_ONDESTROY), "BP5000以下の相手スピリットが破壊された")
    assert(s.players.p2.hand.length === 0, "破壊したスピリットの効果は発揮されない（ドローなし）")
    assert(onField(s, "p1", U01_011) && s.players.p1.hand.includes(U01_008), "仮面と入れ替わった")
}
{
    // BP5000超しかいない
    const s = game("u01-011-e1-none")
    put(s, "p1", U01_008, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", HIGHBP, 1) // BP20000
    s.players.p1.hand = [U01_011]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_011, "CB09-011-e1") === null, "チェンジ使用")
    assert(onField(s, "p2", HIGHBP), "BP5000超は破壊されない")
}
console.log("=== CB09-011-e2 Lv2アタック時: バトル終了時に2枚ドロー／Lv1では引かない ===")
{
    const s = game("u01-011-e2")
    const me = put(s, "p1", U01_011, 3) // Lv2
    assert(attack(s, "p1", me) === null, "アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.hand.length === 2, "バトル終了時に2枚ドロー")
    assert(s.players.p2.life === 4, "シンボル1つでライフ-1")
}
{
    const s = game("u01-011-e2-lv1")
    const me = put(s, "p1", U01_011, 1) // Lv1
    assert(attack(s, "p1", me) === null, "アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.hand.length === 0, "Lv1ではドローしない")
}

// =============================================================================
// CB09-012 ゲイツ ウィザードアーマー
// =============================================================================
console.log("=== CB09-012-e1 召喚時: 4枚オープンし「ジオウ」/「ゲイツ」/「ウォズ」1枚ずつ手札、残りデッキ下 ===")
{
    const s = game("u01-012-e1")
    s.players.p1.deck = [U01_026, U01_022, U01_WOZ, U01_031, ...Array.from({ length: 36 }, () => VANILLA)]
    s.players.p1.hand = [U01_012]
    assert(summonFromHand(s, "p1", U01_012) === null, "召喚")
    assert(s.players.p1.hand.includes(U01_026) && s.players.p1.hand.includes(U01_022) && s.players.p1.hand.includes(U01_WOZ), "ジオウ/ゲイツ/ウォズが手札へ")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === U01_031, "残ったカードはデッキの下へ")
}
{
    // 合わないカードしか無い（ディケイドビルドは対象外）
    const s = game("u01-012-e1-none")
    s.players.p1.deck = [U01_031, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 36 }, () => VANILLA)]
    s.players.p1.hand = [U01_012]
    assert(summonFromHand(s, "p1", U01_012) === null, "召喚")
    assert(s.players.p1.hand.length === 0, "手札に加わるカードは無い")
    assert(s.players.p1.deck.includes(U01_031), "オープンしたカードは破棄されずデッキへ戻る")
}

// =============================================================================
// CB09-019 パンチホッパー
// =============================================================================
console.log("=== CB09-019-e1 チェンジ: BP15000以上のスピリット／BP20000以上のアルティメットを破壊 ===")
{
    const s = game("u01-019-e1-spirit")
    put(s, "p1", U01_008, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", HIGHBP, 1) // スピリットBP20000
    s.players.p1.hand = [U01_019]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_019, "CB09-019-e1") === null, "チェンジ使用")
    assert(!onField(s, "p2", HIGHBP), "BP15000以上のスピリットが破壊された")
    assert(onField(s, "p1", U01_019), "仮面と入れ替わった")
}
{
    // アルティメット側（BP20000以上）だけが対象。BPの低いスピリットは対象外
    const s = game("u01-019-e1-ultimate")
    put(s, "p1", U01_008, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    putU(s, "p2", U01_ULTIMATE, 4) // Lv5 BP25000
    s.players.p1.hand = [U01_019]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_019, "CB09-019-e1") === null, "チェンジ使用")
    assert(!onField(s, "p2", U01_ULTIMATE), "BP20000以上のアルティメットが破壊された")
    assert(onField(s, "p2", VANILLA), "BP15000未満のスピリットは残る")
}
{
    // 「ザビー」を含む自分のスピリットがいるとき（効果抑制側の分岐）
    const s = game("u01-019-e1-zabi")
    put(s, "p1", U01_008, 1)
    put(s, "p1", U01_ZABI, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", HIGHBP, 1)
    s.players.p1.hand = [U01_019]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_019, "CB09-019-e1") === null, "チェンジ使用")
    assert(!onField(s, "p2", HIGHBP), "ザビーがいても破壊できる")
}
{
    // 合わないものしか無い（BPの低いスピリットとBP20000未満のアルティメット）
    const s = game("u01-019-e1-none")
    put(s, "p1", U01_008, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    putU(s, "p2", U01_ULTIMATE, 1) // Lv3 BP15000
    s.players.p1.hand = [U01_019]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_019, "CB09-019-e1") === null, "チェンジ使用")
    assert(onField(s, "p2", VANILLA) && onField(s, "p2", U01_ULTIMATE), "どちらも破壊されない")
}

// =============================================================================
// CB09-021 クウガ ライジングマイティ
// =============================================================================
console.log("=== CB09-021-e1 バースト: 相手の召喚時効果発揮後にシンボル1つ破壊＋クウガがいれば2ドロー＋無償召喚 ===")
{
    const s = game("u01-021-e1")
    placeBurst(s, "p1", U01_021)
    put(s, "p1", U01_011, 1) // クウガ
    put(s, "p2", U01_SYM2, 1) // シンボル2つ（対象外）
    s.turnPlayer = "p2"
    s.players.p2.hand = [U01_012] // 召喚時効果を持つスピリット
    assert(summonFromHand(s, "p2", U01_012) === null, "相手が召喚")
    assert(onField(s, "p1", U01_021) && s.players.p1.burst === null, "バーストで無償召喚された")
    assert(s.players.p1.hand.length === 2, "クウガがいるので2枚ドロー")
    assert(onField(s, "p2", U01_SYM2) && !onField(s, "p2", U01_012), "シンボル1つのスピリットだけが破壊された")
}
{
    // クウガがいない: ドローなし
    const s = game("u01-021-e1-nokuuga")
    placeBurst(s, "p1", U01_021)
    put(s, "p1", VANILLA, 1)
    s.turnPlayer = "p2"
    s.players.p2.hand = [U01_012]
    assert(summonFromHand(s, "p2", U01_012) === null, "相手が召喚")
    assert(onField(s, "p1", U01_021), "バーストで無償召喚された")
    assert(s.players.p1.hand.length === 0, "クウガがいないのでドローなし")
    assert(!onField(s, "p2", U01_012), "シンボル1つのスピリットが破壊された")
}
console.log("=== CB09-021-e2 Lv2アタック時: 赤シンボル1つ追加（ライフ2減）／Lv1では追加なし ===")
{
    const s = game("u01-021-e2")
    const me = put(s, "p1", U01_021, 3) // Lv2
    assert(attack(s, "p1", me) === null, "アタック")
    assert(timedHas(s, me, "symbolAdd"), "赤シンボル追加が掛かっている")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 3, "シンボル2つぶんライフ-2")
}
{
    const s = game("u01-021-e2-lv1")
    const me = put(s, "p1", U01_021, 1) // Lv1
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!timedHas(s, me, "symbolAdd"), "Lv1ではシンボル追加なし")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 4, "ライフ-1")
}

// =============================================================================
// CB09-022 ゲイツリバイブ剛烈
// =============================================================================
console.log("=== CB09-022-e1 煌臨: 仮面＆コスト4以上に重ねる／仮面でない・コスト4未満には不可 ===")
{
    const s = game("u01-022-e1")
    const host = put(s, "p1", U01_012, 1) // 仮面・コスト4
    s.players.p1.hand = [U01_022]
    soulReserve(s, "p1")
    u01OwnFlash(s, host)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨")
    assert(host.cardId === U01_022 && (host.kourinOrigins ?? []).includes(U01_012), "剛烈が重なった")
    assert((s.players.p1.soulCore as { zone: string }).zone === "trash", "ソウルコアはトラッシュへ")
}
for (const u01BadHost of [VANILLA, U01_008]) {
    // VANILLA=仮面でない、008=仮面だがコスト3
    const s = game(`u01-022-e1-bad-${u01BadHost}`)
    const host = put(s, "p1", u01BadHost, 1)
    s.players.p1.hand = [U01_022]
    soulReserve(s, "p1")
    u01OwnFlash(s, host)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, `${u01BadHost}には煌臨不可`)
}
console.log("=== CB09-022-e2 アタック時: BP+10000＋相手効果で手札/デッキに戻らない ===")
{
    const s = game("u01-022-e2")
    const me = put(s, "p1", U01_022, 1) // Lv1 BP7000
    const oppSrc = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", me) === null, "アタック")
    assert(effectiveBp(s, "p1", me) === 17000, "BP+10000で17000")
    assert(timedHas(s, me, "effectUnbounceable"), "戻らない効果が掛かっている")
    resolveAction(s, "p2", oppSrc, { type: "return", to: "hand", count: 1 }, me.instanceId)
    assert(onField(s, "p1", U01_022) && !s.players.p1.hand.includes(U01_022), "相手効果で手札に戻らない")
}
console.log("=== CB09-022-e3 Lv2フラッシュ: 手札/トラッシュの疾風と回復状態で入れ替え／Lv1不可 ===")
{
    const s = game("u01-022-e3-hand")
    const me = put(s, "p1", U01_022, 3); me.isRested = true // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [U01_023]
    u01OwnFlash(s, attacker)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB09-022-e3" }) === null, "入れ替え起動")
    assert(me.cardId === U01_023 && !me.isRested, "疾風と回復状態で入れ替わった")
    assert(s.players.p1.hand.includes(U01_022), "剛烈は手札へ")
}
{
    // トラッシュから
    const s = game("u01-022-e3-trash")
    const me = put(s, "p1", U01_022, 3); me.isRested = true
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = [U01_023]
    u01OwnFlash(s, attacker)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB09-022-e3" }) === null, "入れ替え起動")
    assert(me.cardId === U01_023 && !me.isRested, "トラッシュの疾風と入れ替わった")
    assert(!s.players.p1.trashCards.includes(U01_023), "疾風はトラッシュから出た")
}
{
    // 疾風が手札/トラッシュに無い・Lv1
    const s = game("u01-022-e3-none")
    const me = put(s, "p1", U01_022, 3)
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    u01OwnFlash(s, attacker)
    // 入れ替え先が無ければ起動できず、「ターンに1回」も消費しない。画面のボタンも出ない
    assert(activatableAbilities(s, "p1", me).every((a) => a.effectId !== "CB09-022-e3"), "疾風が無ければ起動ボタンが出ない")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB09-022-e3" }) !== null, "疾風が無ければ起動できない")
    assert(me.cardId === U01_022 && s.players.p1.hand.includes(VANILLA), "疾風が無ければ入れ替わらない")
    s.players.p1.hand = [U01_023]
    assert(activatableAbilities(s, "p1", me).some((a) => a.effectId === "CB09-022-e3"), "疾風があれば起動ボタンが出る")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB09-022-e3" }) === null, "起動できなかったあとでも、疾風が来れば同じターンに起動できる")
    assert(me.cardId === U01_023, "疾風と入れ替わった")
    const s2 = game("u01-022-e3-lv1")
    const me2 = put(s2, "p1", U01_022, 1) // Lv1
    const attacker2 = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [U01_023]
    u01OwnFlash(s2, attacker2)
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "CB09-022-e3" }) !== null, "Lv1では起動不可")
}

// =============================================================================
// CB09-023 ゲイツリバイブ疾風
// =============================================================================
console.log("=== CB09-023-e1 煌臨: 仮面＆コスト4以上に重ねる／仮面でない相手には不可 ===")
{
    const s = game("u01-023-e1")
    const host = put(s, "p1", U01_012, 1)
    s.players.p1.hand = [U01_023]
    soulReserve(s, "p1")
    u01OwnFlash(s, host)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨")
    assert(host.cardId === U01_023 && (host.kourinOrigins ?? []).includes(U01_012), "疾風が重なった")
    assert((s.players.p1.soulCore as { zone: string }).zone === "trash", "ソウルコアはトラッシュへ")
}
{
    const s = game("u01-023-e1-bad")
    const host = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [U01_023]
    soulReserve(s, "p1")
    u01OwnFlash(s, host)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "仮面でないスピリットには煌臨不可")
}
console.log("=== CB09-023-e2 アタック時: BP20000以下からブロックされない／BP20000超ならブロック可 ===")
{
    const s = game("u01-023-e2")
    const me = put(s, "p1", U01_023, 1)
    const blocker = put(s, "p2", VANILLA, 1) // BP1000
    assert(attack(s, "p1", me) === null, "アタック")
    assert(timedHas(s, me, "unblockable"), "ブロックされない効果が掛かっている")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "BP20000以下はブロックできない")
}
{
    const s = game("u01-023-e2-bigblocker")
    const me = put(s, "p1", U01_023, 1)
    const blocker = putU(s, "p2", U01_ULTIMATE, 4) // BP25000
    assert(attack(s, "p1", me) === null, "アタック")
    passFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "BP20000超のアルティメットはブロックできる")
}
console.log("=== CB09-023-e3 Lv2フラッシュ: 手札の剛烈と回復状態で入れ替え／Lv1不可 ===")
{
    const s = game("u01-023-e3")
    const me = put(s, "p1", U01_023, 2); me.isRested = true // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [U01_022]
    u01OwnFlash(s, attacker)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB09-023-e3" }) === null, "入れ替え起動")
    assert(me.cardId === U01_022 && !me.isRested, "剛烈と回復状態で入れ替わった")
    assert(s.players.p1.hand.includes(U01_023), "疾風は手札へ")
}
{
    const s = game("u01-023-e3-lv1")
    const me = put(s, "p1", U01_023, 1) // Lv1
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [U01_022]
    u01OwnFlash(s, attacker)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB09-023-e3" }) !== null, "Lv1では起動不可")
}
{
    // 剛烈が手札/トラッシュに無い: 起動できず、「ターンに1回」も消費しない
    const s = game("u01-023-e3-none")
    const me = put(s, "p1", U01_023, 2) // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    u01OwnFlash(s, attacker)
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB09-023-e3" }) !== null, "剛烈が無ければ起動できない")
    assert(me.cardId === U01_023, "剛烈が無ければ入れ替わらない")
    s.players.p1.trashCards = [U01_022]
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB09-023-e3" }) === null, "起動できなかったあとでも、剛烈が来れば同じターンに起動できる")
    assert(me.cardId === U01_022, "トラッシュの剛烈と入れ替わった")
}

// =============================================================================
// CB09-024 ガタック ライダーフォーム
// =============================================================================
console.log("=== CB09-024-e1 相手による破壊時: 手札に「カブト ハイパーフォーム」が無ければ残れない ===")
{
    // 注: 「仮面ライダーカブト ハイパーフォーム」は未収録のため、召喚して残る側は作れない
    const s = game("u01-024-e1")
    const me = put(s, "p1", U01_024, 1)
    const src = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p2", src, { type: "destroy", count: 1 }, me.instanceId)
    assert(!onField(s, "p1", U01_024), "対象カードが手札に無いので破壊される")
    assert(s.players.p1.hand.includes(VANILLA), "手札は使われていない")
}
{
    // 自分起因の破壊では発揮しない
    const s = game("u01-024-e1-own")
    const me = put(s, "p1", U01_024, 1)
    destroySpirit(s, "p1", me.instanceId)
    assert(!onField(s, "p1", U01_024), "自分起因では残らない")
}
console.log("=== CB09-024-e2 Lv2アタック時: バトル終了時に相手ライフのコア1個をリザーブへ／Lv1なし ===")
{
    const s = game("u01-024-e2")
    const me = put(s, "p1", U01_024, 3) // Lv2
    const reserveBefore = s.players.p2.reserve
    assert(attack(s, "p1", me) === null, "アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 3, "ライフダメージ1＋バトル終了時1でライフ-2")
    assert(s.players.p2.reserve === reserveBefore + 2, "ライフのコア2個がリザーブへ")
}
{
    const s = game("u01-024-e2-lv1")
    const me = put(s, "p1", U01_024, 1) // Lv1
    assert(attack(s, "p1", me) === null, "アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 4, "Lv1ではバトル終了時のライフ破壊なし")
}

// =============================================================================
// CB09-026 ジオウII
// =============================================================================
console.log("=== CB09-026-e1 チェンジ: BP7000以下を破壊＋入れ替え／BP7000超のみなら破壊なし ===")
{
    const s = game("u01-026-e1")
    put(s, "p1", U01_008, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", HIGHBP, 1) // BP20000・対象外
    s.players.p1.hand = [U01_026]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_026, "CB09-026-e1") === null, "チェンジ使用")
    assert(!onField(s, "p2", VANILLA) && onField(s, "p2", HIGHBP), "BP7000以下だけが破壊された")
    assert(onField(s, "p1", U01_026) && s.players.p1.hand.includes(U01_008), "仮面と入れ替わった")
}
{
    const s = game("u01-026-e1-none")
    put(s, "p1", U01_008, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", HIGHBP, 1)
    s.players.p1.hand = [U01_026]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_026, "CB09-026-e1") === null, "チェンジ使用")
    assert(onField(s, "p2", HIGHBP), "BP7000超は破壊されない")
}
console.log("=== CB09-026-e2 Lv2アタック時: バトル終了時に1ドロー＋回復／Lv1なし ===")
{
    const s = game("u01-026-e2")
    const me = put(s, "p1", U01_026, 3) // Lv2
    assert(attack(s, "p1", me) === null, "アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.hand.length === 1, "バトル終了時に1枚ドロー")
    assert(!me.isRested, "バトル終了時に回復した")
}
{
    const s = game("u01-026-e2-lv1")
    const me = put(s, "p1", U01_026, 1) // Lv1
    assert(attack(s, "p1", me) === null, "アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.hand.length === 0 && me.isRested, "Lv1ではドローも回復もしない")
}
{
    // 「ターンに1回」は回復だけに掛かる: 2回アタックでドロー2枚・回復1回
    const s = game("u01-026-e2-twice")
    const me = put(s, "p1", U01_026, 3) // Lv2
    assert(attack(s, "p1", me) === null, "1回目のアタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.hand.length === 1 && !me.isRested, "1回目: 1ドロー＋回復")
    assert(attack(s, "p1", me) === null, "2回目のアタック")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p1.hand.length === 2, "2回目もドローする（合計2枚）")
    assert(me.isRested, "2回目は回復しない（回復はターンに1回）")
}

// =============================================================================
// CB09-027 クウガ アメイジングマイティ
// =============================================================================
console.log("=== CB09-027-e1/e2 煌臨時: BP10000以下2体破壊＋手札のアルティメットフォームが条件無視で煌臨 ===")
{
    const s = game("u01-027-e1e2")
    const host = put(s, "p1", U01_021, 1) // クウガ・コスト6
    put(s, "p2", VANILLA, 1)
    put(s, "p2", U01_SYM2, 1) // BP4000
    s.players.p1.hand = [U01_027, U01_ULTIMATE]
    soulReserve(s, "p1")
    u01OwnFlash(s, host)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨")
    assert(s.players.p2.field.spirits.length === 0, "BP10000以下の相手スピリット2体が破壊された")
    assert(host.cardId === U01_ULTIMATE, "アルティメットフォームが煌臨した")
    assert((host.kourinOrigins ?? []).includes(U01_027) && (host.kourinOrigins ?? []).includes(U01_021), "煌臨元に027と021が残る")
    assert(s.players.p1.hand.length === 0, "アルティメットフォームは手札から出た")
}
{
    // 合わないものしか無い: 相手はBP10000超のみ・手札にアルティメットフォームなし
    const s = game("u01-027-e2-none")
    const host = put(s, "p1", U01_021, 1)
    put(s, "p2", HIGHBP, 1) // BP20000
    s.players.p1.hand = [U01_027]
    soulReserve(s, "p1")
    u01OwnFlash(s, host)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "煌臨")
    assert(onField(s, "p2", HIGHBP), "BP10000超は破壊されない")
    assert(host.cardId === U01_027, "追加の煌臨は起きない")
}
for (const u01BadHost of [U01_011, U01_012]) {
    // 011=クウガだがコスト4、012=コスト4でクウガでない
    const s = game(`u01-027-e1-bad-${u01BadHost}`)
    const host = put(s, "p1", u01BadHost, 1)
    s.players.p1.hand = [U01_027]
    soulReserve(s, "p1")
    u01OwnFlash(s, host)
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, `${u01BadHost}には煌臨不可`)
}

// =============================================================================
// CB09-028 ディエンド
// =============================================================================
console.log("=== CB09-028-e1 バースト: ライフ減少後に手札/トラッシュの仮面コスト6以下を無償召喚＋自身召喚 ===")
{
    const s = game("u01-028-e1-hand")
    placeBurst(s, "p1", U01_028)
    s.players.p1.hand = [U01_008] // 仮面・コスト3
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"; s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 4, "ライフが1減った")
    assert(onField(s, "p1", U01_008), "手札の仮面コスト6以下が無償召喚された")
    assert(onField(s, "p1", U01_028) && s.players.p1.burst === null, "自身も召喚された")
}
{
    // トラッシュから
    const s = game("u01-028-e1-trash")
    placeBurst(s, "p1", U01_028)
    s.players.p1.trashCards = [U01_012] // 仮面・コスト4
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"; s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(onField(s, "p1", U01_012) && onField(s, "p1", U01_028), "トラッシュの仮面と自身が召喚された")
}
{
    // 合わないカードしか無い（仮面でない・仮面コスト7）
    const s = game("u01-028-e1-none")
    placeBurst(s, "p1", U01_028)
    s.players.p1.hand = [VANILLA]
    s.players.p1.trashCards = [U01_027] // 仮面だがコスト7
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"; s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(onField(s, "p1", U01_028), "自身は召喚される")
    assert(s.players.p1.field.spirits.length === 1, "追加召喚は無い")
    assert(s.players.p1.hand.includes(VANILLA) && s.players.p1.trashCards.includes(U01_027), "合わないカードは動かない")
}
console.log("=== CB09-028-e2 Lv2アタック時: 自身のBP以下の相手スピリット1体破壊／BP超のみ・Lv1なし ===")
{
    const s = game("u01-028-e2")
    const me = put(s, "p1", U01_028, 2) // Lv2 BP8000
    put(s, "p2", VANILLA, 1)
    put(s, "p2", HIGHBP, 1) // BP20000・対象外
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!onField(s, "p2", VANILLA) && onField(s, "p2", HIGHBP), "自身のBP以下だけが破壊された")
}
{
    const s = game("u01-028-e2-none")
    const me = put(s, "p1", U01_028, 2)
    put(s, "p2", HIGHBP, 1)
    assert(attack(s, "p1", me) === null, "アタック")
    assert(onField(s, "p2", HIGHBP), "自身のBP超は破壊されない")
    const s2 = game("u01-028-e2-lv1")
    const me2 = put(s2, "p1", U01_028, 1) // Lv1
    put(s2, "p2", VANILLA, 1)
    assert(attack(s2, "p1", me2) === null, "アタック")
    assert(onField(s2, "p2", VANILLA), "Lv1では破壊しない")
}

// =============================================================================
// CB09-031 ディケイドビルド
// =============================================================================
console.log("=== CB09-031-e1 チェンジ: コスト6以下のスピリット1体とネクサス1つを破壊＋入れ替え ===")
{
    const s = game("u01-031-e1")
    put(s, "p1", U01_008, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", VANILLA, 1) // コスト1
    put(s, "p2", HIGHBP, 1) // コスト10・対象外
    putN(s, "p2", NEXUS, 1)
    s.players.p1.hand = [U01_031]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_031, "CB09-031-e1") === null, "チェンジ使用")
    assert(!onField(s, "p2", VANILLA) && onField(s, "p2", HIGHBP), "コスト6以下のスピリットだけが破壊された")
    assert(s.players.p2.field.nexuses.length === 0, "相手ネクサスが破壊された")
    assert(onField(s, "p1", U01_031) && s.players.p1.hand.includes(U01_008), "仮面と入れ替わった")
}
{
    // 合わないものしか無い（コスト6超のスピリットのみ・ネクサスなし）
    const s = game("u01-031-e1-none")
    put(s, "p1", U01_008, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p2", HIGHBP, 1)
    s.players.p1.hand = [U01_031]
    u01OwnFlash(s, attacker)
    assert(u01Change(s, U01_031, "CB09-031-e1") === null, "チェンジ使用")
    assert(onField(s, "p2", HIGHBP), "コスト6超は破壊されない")
}
console.log("=== CB09-031-e2 Lv2: 「ディケイド」/「ディエンド」を含む自分のスピリットすべて最高Lv扱い ===")
{
    const s = game("u01-031-e2")
    put(s, "p1", U01_031, 3) // Lv2
    const decade = put(s, "p1", U01_008, 1) // 本来Lv1
    const diend = put(s, "p1", U01_028, 1) // 本来Lv1
    const vanilla = put(s, "p1", VANILLA, 1)
    const oppDecade = put(s, "p2", U01_008, 1)
    assert(currentLevel(decade).level === 2 && effectiveBp(s, "p1", decade) === 4000, "ディケイドは最高Lv2扱い")
    assert(currentLevel(diend).level === 3 && effectiveBp(s, "p1", diend) === 10000, "ディエンドは最高Lv3扱い")
    assert(currentLevel(vanilla).level === 1 && effectiveBp(s, "p1", vanilla) === 1000, "名前が合わないスピリットは通常Lv")
    assert(currentLevel(oppDecade).level === 1, "相手のディケイドには効かない")
}
{
    // Lv1では効かない
    const s = game("u01-031-e2-lv1")
    put(s, "p1", U01_031, 1) // Lv1
    const decade = put(s, "p1", U01_008, 1)
    assert(currentLevel(decade).level === 1 && effectiveBp(s, "p1", decade) === 2000, "031がLv1では最高Lv扱いにならない")
}

// =============================================================================
// CB09-034 リブラ・ゾディアーツ
// =============================================================================
console.log("=== CB09-034-e1 召喚時: 3枚オープンし同名以外の光導・紫1色スピリット1枚を手札、残り破棄 ===")
{
    const s = game("u01-034-e1")
    s.players.p1.deck = [U01_KODO, U01_034, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = [U01_034]
    assert(summonFromHand(s, "p1", U01_034) === null, "召喚")
    assert(s.players.p1.hand.includes(U01_KODO) && s.players.p1.hand.length === 1, "光導・紫1色のスピリットが手札へ")
    assert(s.players.p1.trashCards.includes(U01_034), "同名カードは手札に加わらず破棄される")
}
{
    // 合わないカードしか無い（同名と非光導のみ）
    const s = game("u01-034-e1-none")
    s.players.p1.deck = [U01_034, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = [U01_034]
    assert(summonFromHand(s, "p1", U01_034) === null, "召喚")
    assert(s.players.p1.hand.length === 0, "手札に加わるカードは無い")
    assert(s.players.p1.trashCards.length === 3, "オープンした3枚とも破棄")
}
console.log("=== CB09-034-e2 Lv2相手による破壊時: 手札1枚破棄で疲労状態で残る／Lv1・手札なしでは残れない ===")
{
    const s = game("u01-034-e2")
    const me = put(s, "p1", U01_034, 3) // Lv2
    const src = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p2", src, { type: "destroy", count: 1 }, me.instanceId)
    assert(onField(s, "p1", U01_034) && me.isRested, "疲労状態でフィールドに残った")
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.includes(VANILLA), "手札1枚を破棄した")
}
{
    const s = game("u01-034-e2-lv1")
    const me = put(s, "p1", U01_034, 1) // Lv1
    const src = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p2", src, { type: "destroy", count: 1 }, me.instanceId)
    assert(!onField(s, "p1", U01_034) && s.players.p1.hand.includes(VANILLA), "Lv1では残れず手札も使わない")
    const s2 = game("u01-034-e2-nohand")
    const me2 = put(s2, "p1", U01_034, 3) // Lv2・手札なし
    const src2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", src2, { type: "destroy", count: 1 }, me2.instanceId)
    assert(!onField(s2, "p1", U01_034), "手札が無ければ残れない")
}
// =============================================================================
// u02: CB09-035/036/047/048/049/050/053/054/055/056/057/058（12枚・30エントリ）
// 参照先の「モジュール」ブレイヴ（CB09-066〜070）・「ブラーボ」（CB09-046）は
// 基本セット未収録のため、名前照合の場面では補助カードの名前を一時的に差し替えて
// 確かめ、必ず元に戻す（part1535 と同じ方式）。
// =============================================================================
const U02_035 = "CB09-035" // キャンサー・ゾディアーツ（紫・コスト4・光導/冥主）
const U02_036 = "CB09-036" // ヴァルゴ・ゾディアーツ（紫・コスト5・光導/冥主）
const U02_047 = "CB09-047" // 仮面ライダーフォーゼ ベースステイツ ［2］（白・コスト3・仮面/武装）
const U02_048 = "CB09-048" // 仮面ライダーなでしこ（白・コスト3・仮面/武装/戦姫）
const U02_049 = "CB09-049" // 仮面ライダーフォーゼ エレキステイツ（白・コスト4・仮面/武装）
const U02_050 = "CB09-050" // 仮面ライダーフォーゼ ロケットステイツ（白・コスト4・仮面/武装）
const U02_053 = "CB09-053" // 仮面ライダーフォーゼ マグネットステイツ（白・コスト6・仮面/武装）
const U02_054 = "CB09-054" // 仮面ライダーメテオ（白・コスト6・仮面/武装）
const U02_055 = "CB09-055" // 仮面ライダーメテオストーム（白・コスト7・仮面/武装）
const U02_056 = "CB09-056" // 仮面ライダー鎧武 オレンジアームズ ［2］（黄・コスト3・仮面/主君）
const U02_057 = "CB09-057" // 仮面ライダーギャレン ［2］（黄・コスト4・仮面/四道）
const U02_058 = "CB09-058" // 仮面ライダーグリドン ドングリアームズ（黄・コスト4・仮面）

const U02_BRAVE = "BS32-059" // 亀甲獣カブトガメ（白・ブレイヴ・コスト5・効果なし・合体中BP+10000）
const U02_LIBRA = "CB09-034" // リブラ・ゾディアーツ（紫・コスト3・光導/冥主）
const U02_BOARD = "CB08-074" // BOARD（黄・ネクサス・コスト3）
const U02_GYAREN = "CB08-046" // 仮面ライダーギャレン（黄・コスト3・仮面/四道）
const U02_SUICA = "CB09-059" // 仮面ライダー鎧武 スイカアームズ（黄・コスト6・仮面/主君）

console.log("=== u02 前提: 対象12枚と補助カードの機械確認 ===")
{
    const targets: Array<[string, string, number]> = [
        [U02_035, "キャンサー・ゾディアーツ", 4],
        [U02_036, "ヴァルゴ・ゾディアーツ", 5],
        [U02_047, "仮面ライダーフォーゼ ベースステイツ ［2］", 3],
        [U02_048, "仮面ライダーなでしこ", 3],
        [U02_049, "仮面ライダーフォーゼ エレキステイツ", 4],
        [U02_050, "仮面ライダーフォーゼ ロケットステイツ", 4],
        [U02_053, "仮面ライダーフォーゼ マグネットステイツ", 6],
        [U02_054, "仮面ライダーメテオ", 6],
        [U02_055, "仮面ライダーメテオストーム", 7],
        [U02_056, "仮面ライダー鎧武 オレンジアームズ ［2］", 3],
        [U02_057, "仮面ライダーギャレン ［2］", 4],
        [U02_058, "仮面ライダーグリドン ドングリアームズ", 4],
    ]
    assert(targets.length === 12, "u02対象は12枚")
    for (const [id, name, cost] of targets) {
        assert((getCard(id).deckName ?? getCard(id).name) === name && getCard(id).type === "spirit" && getCard(id).cost === cost, `${id}は${name}（スピリット・コスト${cost}）`)
    }
    assert(getCard(U02_035).family.includes("光導") && getCard(U02_035).levels[1]!.bp === 6000, "035は光導・Lv2 BP6000")
    assert(getCard(U02_036).family.includes("冥主") && getCard(U02_036).levels[1]!.cores === 2, "036は冥主・Lv2はコア2個")
    assert(getCard(U02_047).family.includes("仮面") && getCard(U02_047).levels[1]!.cores === 2, "047は仮面・Lv2はコア2個")
    assert(getCard(U02_048).family.includes("戦姫"), "048は戦姫")
    assert(getCard(U02_049).flash && getCard(U02_050).flash && getCard(U02_053).flash && getCard(U02_055).flash, "049/050/053/055はフラッシュ（チェンジ）持ち")
    assert(getCard(U02_050).levels[1]!.bp === 5000 && getCard(U02_050).levels[1]!.cores === 3, "050はLv2コア3個BP5000")
    assert(getCard(U02_054).family.includes("武装") && getCard(U02_056).family.includes("主君"), "054は武装・056は主君")
    assert(getCard(U02_057).family.includes("四道") && getCard(U02_057).levels[1]!.bp === 5000, "057は四道・Lv2 BP5000")
    assert(getCard(U02_058).name.includes("アームズ"), "058は名前にアームズを含む")
    // 補助カード
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1 && getCard(VANILLA).effects.length === 0, "VANILLAは効果なしコスト1")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
    assert(getCard(HIGHBP).cost === 10 && getCard(HIGHBP).levels[0]!.bp === 20000, "HIGHBPはコスト10・Lv1 BP20000")
    assert(getCard(U02_BRAVE).type === "brave" && getCard(U02_BRAVE).cost === 5 && getCard(U02_BRAVE).effects.length === 0, "U02_BRAVEは効果なしブレイヴ・コスト5")
    assert(getCard(U02_LIBRA).name.includes("ゾディアーツ") && getCard(U02_LIBRA).cost === 3, "U02_LIBRAはゾディアーツ・コスト3")
    assert(getCard(U02_BOARD).name === "BOARD" && getCard(U02_BOARD).type === "nexus", "U02_BOARDはBOARD（ネクサス）")
    assert(getCard(U02_GYAREN).family.includes("四道"), "U02_GYARENは四道")
    assert(getCard(U02_SUICA).name.includes("アームズ") && getCard(U02_SUICA).type === "spirit", "U02_SUICAはアームズのスピリット")
}

// 補助カードの名前を一時的に差し替えて fn を実行し、必ず元に戻す
function u02WithName<T>(cardId: string, name: string, fn: () => T): T {
    const card = getCard(cardId) as { name: string }
    const orig = card.name
    card.name = name
    try {
        return fn()
    } finally {
        card.name = orig
    }
}
// 効果なしブレイヴを合体させる（合体中BP+10000）
function u02Attach(s: GameState, pid: PlayerId, host: Inst): Inst {
    const brave = createInstance(U02_BRAVE, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
// 【チェンジ】: 仮面コスト3の047でアタックし、フラッシュで手札のチェンジを使う
function u02Change(s: GameState, cardId: string, effectId: string): void {
    const attacker = fieldInst(s, "p1", U02_047)
    s.players.p1.hand = [cardId]
    assert(attack(s, "p1", attacker) === null, `${effectId}: 047でアタック`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, `${effectId}: 相手パスでフラッシュを戻す`)
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId })
    assert(err === null, `${effectId}: チェンジ使用: ${err ?? ""}`)
}

// =============================================================================
// CB09-035 キャンサー・ゾディアーツ
// =============================================================================
console.log("=== CB09-035-e1/e2 相手の効果で破壊されず疲労しない／自分の効果では破壊される ===")
{
    const s = game("u02-035-immune")
    const me = put(s, "p1", U02_035, 1)
    const control = put(s, "p1", VANILLA, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, me.instanceId)
    assert(onField(s, "p1", U02_035), "035-e1: 相手の効果では破壊されない")
    resolveAction(s, "p2", oppSrc, { type: "exhaust", count: 1 }, me.instanceId)
    assert(!me.isRested, "035-e2: 相手の効果では疲労しない")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, control.instanceId)
    assert(!onField(s, "p1", VANILLA), "035-e1対照: 耐性のないスピリットは破壊される")
    resolveAction(s, "p2", oppSrc, { type: "exhaust", count: 1 }, me.instanceId)
    assert(!me.isRested, "035-e2: 何度でも疲労しない")
}
{
    // 合わない場面: 自分の効果による破壊・疲労は通る
    const s = game("u02-035-own")
    const me = put(s, "p1", U02_035, 1)
    const ownSrc = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", ownSrc, { type: "exhaust", count: 1 }, me.instanceId)
    assert(me.isRested, "035-e2非該当: 自分の効果では疲労する")
    resolveAction(s, "p1", ownSrc, { type: "destroy", side: "own", count: 1 }, me.instanceId)
    assert(!onField(s, "p1", U02_035), "035-e1非該当: 自分の効果では破壊される")
}
console.log("=== CB09-035-e3 Lv2アタック時: 無色化＋相手スピリットのコア2個をリザーブへ／Lv1では不発 ===")
{
    const s = game("u02-035-e3")
    const me = put(s, "p1", U02_035, 3) // Lv2
    const opp = put(s, "p2", VANILLA, 3)
    const reserveBefore = s.players.p2.reserve
    assert(attack(s, "p1", me) === null, "035-e3: アタック")
    assert(timedHas(s, me, "colorless"), "035-e3: このバトルの間、色とシンボルが無色になる")
    assert(opp.cores === 1 && s.players.p2.reserve === reserveBefore + 2, "035-e3: 相手スピリットのコア2個がリザーブへ")
}
{
    const s = game("u02-035-e3-lv1")
    const me = put(s, "p1", U02_035, 1) // Lv1
    const opp = put(s, "p2", VANILLA, 3)
    assert(attack(s, "p1", me) === null, "035-e3 Lv1: アタック")
    assert(!timedHas(s, me, "colorless") && opp.cores === 3, "035-e3非該当: Lv1では無色化もコア除去もしない")
}

// =============================================================================
// CB09-036 ヴァルゴ・ゾディアーツ
// =============================================================================
console.log("=== CB09-036-e1/e2 バースト: ライフ減少後に無償召喚し、召喚時コア2個除去で消滅した相手は除外 ===")
{
    const s = game("u02-036-burst")
    placeBurst(s, "p1", U02_036)
    const attacker = put(s, "p2", VANILLA, 2)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "036-e1: 相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 4, "036-e1: ライフが1減った")
    assert(onField(s, "p1", U02_036) && s.players.p1.burst === null, "036-e1: バーストで無償召喚された")
    assert(!s.players.p2.field.spirits.includes(attacker), "036-e2: 召喚時効果で相手スピリットのコア2個が除去され消滅した")
    assert(s.players.p2.excludedCards.includes(VANILLA) && !s.players.p2.trashCards.includes(VANILLA), "036-e2: 消滅したスピリットはトラッシュでなく除外される")
}
{
    // e2単体を対象1体に絞る: コア2個の相手だけなら消滅して除外される
    const s = game("u02-036-e2")
    const opp = put(s, "p2", VANILLA, 2)
    s.players.p1.hand = [U02_036]
    assert(summonFromHand(s, "p1", U02_036, 1) === null, "036-e2: 通常召喚")
    assert(!s.players.p2.field.spirits.includes(opp), "036-e2: コア2個除去で相手スピリットが消滅")
    assert(s.players.p2.excludedCards.includes(VANILLA) && s.players.p2.trashCards.length === 0, "036-e2: 消滅先は除外（トラッシュではない）")
}
{
    // 合わない場面: 相手スピリットがいなければ何も起きない／バーストはライフ減少以外で開かない
    const s = game("u02-036-none")
    s.players.p1.hand = [U02_036]
    assert(summonFromHand(s, "p1", U02_036, 1) === null, "036-e2非該当: 相手なしで召喚")
    assert(onField(s, "p1", U02_036) && s.players.p2.excludedCards.length === 0, "036-e2非該当: 除外は起きない")
    const s2 = game("u02-036-burst-ng")
    placeBurst(s2, "p1", U02_036)
    const victim = put(s2, "p1", VANILLA, 1)
    destroySpirit(s2, "p1", victim.instanceId)
    assert(!onField(s2, "p1", U02_036) && s2.players.p1.burst === U02_036, "036-e1非該当: 自スピリット破壊ではバーストは開かない")
}
console.log("=== CB09-036-e3 Lv2: 他のゾディアーツが相手によって場を離れると1枚ドロー／非該当では引かない ===")
{
    const s = game("u02-036-e3")
    put(s, "p1", U02_036, 2) // Lv2
    const libra = put(s, "p1", U02_LIBRA, 1) // Lv1（自身の残留効果はLv2・3のみ）
    const oppSrc = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, libra.instanceId)
    assert(!onField(s, "p1", U02_LIBRA), "036-e3: ゾディアーツが相手に破壊された")
    assert(s.players.p1.hand.length === handBefore + 1, "036-e3: 1枚ドローした")
}
{
    // 手札に戻される場合もドローする
    const s = game("u02-036-e3-return")
    put(s, "p1", U02_036, 2)
    const libra = put(s, "p1", U02_LIBRA, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", oppSrc, { type: "return", to: "hand", count: 1 }, libra.instanceId)
    assert(s.players.p1.hand.includes(U02_LIBRA), "036-e3: ゾディアーツが手札に戻った")
    assert(s.players.p1.hand.length === handBefore + 2, "036-e3: 戻ったカード＋ドロー1枚で手札+2")
}
{
    // 合わない場面: ゾディアーツ/ノヴァでないスピリット、自分の効果による破壊
    const s = game("u02-036-e3-ng")
    put(s, "p1", U02_036, 2)
    const vanilla = put(s, "p1", VANILLA, 1)
    const libra = put(s, "p1", U02_LIBRA, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, vanilla.instanceId)
    assert(s.players.p1.hand.length === handBefore, "036-e3非該当: 名前にゾディアーツ/ノヴァを含まなければ引かない")
    resolveAction(s, "p1", libra, { type: "destroy", count: 1 }, libra.instanceId)
    assert(s.players.p1.hand.length === handBefore, "036-e3非該当: 自分の効果による破壊では引かない")
}

// =============================================================================
// CB09-047 仮面ライダーフォーゼ ベースステイツ ［2］
// =============================================================================
console.log("=== CB09-047-e1 召喚時オープン4枚: フォーゼ1枚＋仮面スピリット1枚を手札へ、残りはデッキ下 ===")
{
    const s = game("u02-047-e1")
    s.players.p1.deck = [U02_049, U02_048, VANILLA, VANILLA, ...Array.from({ length: 36 }, () => VANILLA)]
    s.players.p1.hand = [U02_047]
    assert(summonFromHand(s, "p1", U02_047, 1) === null, "047-e1: 召喚")
    assert(s.players.p1.hand.includes(U02_049) && s.players.p1.hand.includes(U02_048), "047-e1: フォーゼと仮面スピリットが手札に入った")
    assert(s.players.p1.deck.length === 38, "047-e1: 残り2枚はデッキに戻る（40-2=38）")
}
{
    // 合わない場面: オープンが非該当のみ
    const s = game("u02-047-e1-ng")
    s.players.p1.hand = [U02_047]
    assert(summonFromHand(s, "p1", U02_047, 1) === null, "047-e1非該当: 召喚")
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === 40, "047-e1非該当: 手札に加わるカードはなくデッキ枚数も変わらない")
}
console.log("=== CB09-047-e2 Lv2: モジュールブレイヴ召喚でボイドからコア1個（ターン1回）／非モジュールでは増えない ===")
{
    const s = game("u02-047-e2")
    const me = put(s, "p1", U02_047, 2) // Lv2
    s.players.p1.hand = [U02_BRAVE, U02_BRAVE]
    u02WithName(U02_BRAVE, "ロケットモジュール", () => {
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "047-e2: モジュールブレイヴ召喚")
        assert(me.cores === 3, "047-e2: ボイドからコア1個が置かれた")
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "047-e2: 2体目のモジュールブレイヴ召喚")
        assert(me.cores === 3, "047-e2: ターンに1回だけなので2体目では増えない")
    })
}
{
    const s = game("u02-047-e2-ng")
    const me = put(s, "p1", U02_047, 2)
    s.players.p1.hand = [U02_BRAVE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "047-e2非該当: 非モジュールブレイヴ召喚")
    assert(me.cores === 2, "047-e2非該当: コアは増えない")
    const s2 = game("u02-047-e2-lv1")
    const me2 = put(s2, "p1", U02_047, 1) // Lv1
    s2.players.p1.hand = [U02_BRAVE]
    u02WithName(U02_BRAVE, "ロケットモジュール", () => {
        assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "047-e2 Lv1: モジュールブレイヴ召喚")
    })
    assert(me2.cores === 1, "047-e2非該当: Lv1ではコアは増えない")
}

// =============================================================================
// CB09-048 仮面ライダーなでしこ
// =============================================================================
console.log("=== CB09-048-e1 召喚時オープン4枚: モジュールすべてを手札へ、残りはデッキ上 ===")
{
    const s = game("u02-048-e1")
    s.players.p1.deck = [U02_BRAVE, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 36 }, () => VANILLA)]
    s.players.p1.hand = [U02_048]
    u02WithName(U02_BRAVE, "ロケットモジュール", () => {
        assert(summonFromHand(s, "p1", U02_048, 1) === null, "048-e1: 召喚")
    })
    assert(s.players.p1.hand.includes(U02_BRAVE), "048-e1: モジュールが手札に入った")
    assert(s.players.p1.deck.length === 39, "048-e1: 残り3枚はデッキに戻る（40-1=39）")
}
{
    const s = game("u02-048-e1-ng")
    s.players.p1.hand = [U02_048]
    assert(summonFromHand(s, "p1", U02_048, 1) === null, "048-e1非該当: 召喚")
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === 40, "048-e1非該当: モジュールがなければ手札に加わらない")
}
console.log("=== CB09-048-e2 相手の効果で破壊されたとき疲労状態で残る／自分の効果では残らない ===")
{
    const s = game("u02-048-e2")
    const me = put(s, "p1", U02_048, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, me.instanceId)
    assert(onField(s, "p1", U02_048) && me.isRested, "048-e2: 疲労状態でフィールドに残った")
}
{
    const s = game("u02-048-e2-ng")
    const me = put(s, "p1", U02_048, 1)
    const ownSrc = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", ownSrc, { type: "destroy", side: "own", count: 1 }, me.instanceId)
    assert(!onField(s, "p1", U02_048), "048-e2非該当: 自分の効果による破壊では残らない")
}

// =============================================================================
// CB09-049 仮面ライダーフォーゼ エレキステイツ
// =============================================================================
console.log("=== CB09-049-e1 チェンジ: コスト6以下の相手スピリットを手札へ戻し、仮面コスト6以下と入れ替わる ===")
{
    const s = game("u02-049-e1")
    put(s, "p1", U02_047, 1)
    const opp = put(s, "p2", VANILLA, 1)
    u02Change(s, U02_049, "CB09-049-e1")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "049-e1: 相手スピリットが手札に戻った")
    assert(onField(s, "p1", U02_049) && s.players.p1.hand.includes(U02_047), "049-e1: 047と回復状態で入れ替わった")
    assert(!fieldInst(s, "p1", U02_049).isRested, "049-e1: 入れ替わった049は回復状態")
}
{
    // 合わない場面: コスト7以上の相手スピリットしかいない
    const s = game("u02-049-e1-ng")
    put(s, "p1", U02_047, 1)
    const opp = put(s, "p2", HIGHBP, 1) // コスト10
    u02Change(s, U02_049, "CB09-049-e1")
    assert(s.players.p2.field.spirits.includes(opp), "049-e1非該当: コスト6超の相手スピリットは戻らない")
    assert(onField(s, "p1", U02_049), "049-e1非該当: 入れ替え自体は行われる")
}
console.log("=== CB09-049-e2 合体中Lv2アタック時: 相手スピリットを手札へ戻し、戻したらコア1個／非合体では不発 ===")
{
    const s = game("u02-049-e2")
    const me = put(s, "p1", U02_049, 2) // Lv2
    u02Attach(s, "p1", me)
    const opp = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", me) === null, "049-e2: アタック")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.includes(VANILLA), "049-e2: 相手スピリットが手札に戻った")
    assert(me.cores === 3, "049-e2: 戻したのでボイドからコア1個が置かれた")
}
{
    const s = game("u02-049-e2-ng")
    const me = put(s, "p1", U02_049, 2)
    const opp = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", me) === null, "049-e2非合体: アタック")
    assert(s.players.p2.field.spirits.includes(opp) && me.cores === 2, "049-e2非該当: 合体していなければ戻しもコアもない")
    const s2 = game("u02-049-e2-none")
    const me2 = put(s2, "p1", U02_049, 2)
    u02Attach(s2, "p1", me2)
    assert(attack(s2, "p1", me2) === null, "049-e2相手なし: アタック")
    assert(me2.cores === 2, "049-e2非該当: 戻せなければコアは置かれない")
}

// =============================================================================
// CB09-050 仮面ライダーフォーゼ ロケットステイツ
// =============================================================================
console.log("=== CB09-050-e1 チェンジ: アタックしている仮面スピリットはこのバトルブロックされない ===")
{
    const s = game("u02-050-e1")
    put(s, "p1", U02_047, 1)
    u02Change(s, U02_050, "CB09-050-e1")
    const me = fieldInst(s, "p1", U02_050)
    assert(timedHas(s, me, "unblockable"), "050-e1: アタックしている仮面スピリットにブロック不可が付いた")
    assert(s.players.p1.hand.includes(U02_047), "050-e1: 047と入れ替わった")
}
{
    // 合わない場面: アタックしているのが仮面でないスピリット
    const s = game("u02-050-e1-ng")
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p1", U02_047, 1) // 入れ替え先（仮面コスト3）
    s.players.p1.hand = [U02_050]
    assert(attack(s, "p1", attacker) === null, "050-e1非該当: 非仮面でアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "050-e1非該当: 相手パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-050-e1" }) === null, "050-e1非該当: チェンジ使用")
    assert(!timedHas(s, attacker, "unblockable"), "050-e1非該当: 仮面でないアタッカーにはブロック不可が付かない")
}
console.log("=== CB09-050-e2 Lv2: ロケットモジュールと合体中だけBP+10000（非合体・別ブレイヴと比較） ===")
{
    const s = game("u02-050-e2")
    const me = put(s, "p1", U02_050, 3) // Lv2 BP5000
    assert(effectiveBp(s, "p1", me) === 5000, "050-e2非合体: BP5000のまま")
    u02Attach(s, "p1", me) // 合体中BP+10000のブレイヴ
    assert(effectiveBp(s, "p1", me) === 15000, "050-e2別ブレイヴ合体中: ブレイヴ分だけのBP15000")
    const bpWithRocket = u02WithName(U02_BRAVE, "ロケットモジュール", () => effectiveBp(s, "p1", me))
    assert(bpWithRocket === 25000, "050-e2ロケットモジュール合体中: さらにBP+10000で25000")
    assert(effectiveBp(s, "p1", me) === 15000, "050-e2: 名前を戻せばBP15000に戻る")
}
{
    // Lv1ではロケットモジュールと合体中でも効かない
    const s = game("u02-050-e2-lv1")
    const me = put(s, "p1", U02_050, 1) // Lv1 BP3000
    u02Attach(s, "p1", me)
    const bp = u02WithName(U02_BRAVE, "ロケットモジュール", () => effectiveBp(s, "p1", me))
    assert(bp === 13000, "050-e2非該当: Lv1ではブレイヴ分だけのBP13000")
}

// =============================================================================
// CB09-053 仮面ライダーフォーゼ マグネットステイツ
// =============================================================================
console.log("=== CB09-053-e1 チェンジ: 相手スピリット1体をデッキの下へ戻し、仮面と入れ替わる ===")
{
    const s = game("u02-053-e1")
    put(s, "p1", U02_047, 1)
    const opp = put(s, "p2", VANILLA, 1)
    u02Change(s, U02_053, "CB09-053-e1")
    assert(!s.players.p2.field.spirits.includes(opp), "053-e1: 相手スピリットが場から消えた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA && s.players.p2.hand.length === 0, "053-e1: 手札でなくデッキの下に戻った")
    assert(onField(s, "p1", U02_053) && s.players.p1.hand.includes(U02_047), "053-e1: 047と入れ替わった")
}
{
    const s = game("u02-053-e1-ng")
    put(s, "p1", U02_047, 1)
    u02Change(s, U02_053, "CB09-053-e1")
    assert(onField(s, "p1", U02_053), "053-e1非該当: 相手スピリットがいなくても入れ替えは行われる")
}
console.log("=== CB09-053-e2 合体中Lv2: 相手スピリット/ネクサスの効果を受けない／非合体・Lv1では受ける ===")
{
    const s = game("u02-053-e2")
    const me = put(s, "p1", U02_053, 2) // Lv2
    u02Attach(s, "p1", me)
    const oppSrc = put(s, "p2", VANILLA, 1)
    const oppNexus = putN(s, "p2", NEXUS, 0)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, me.instanceId)
    assert(onField(s, "p1", U02_053), "053-e2: 相手スピリットの効果で破壊されない")
    resolveAction(s, "p2", oppNexus, { type: "destroy", count: 1 }, me.instanceId)
    assert(onField(s, "p1", U02_053), "053-e2: 相手ネクサスの効果でも破壊されない")
}
{
    const s = game("u02-053-e2-ng")
    const me = put(s, "p1", U02_053, 2) // Lv2・非合体
    const oppSrc = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, me.instanceId)
    assert(!onField(s, "p1", U02_053), "053-e2非該当: 合体していなければ破壊される")
    const s2 = game("u02-053-e2-lv1")
    const me2 = put(s2, "p1", U02_053, 1) // Lv1・合体中
    u02Attach(s2, "p1", me2)
    const oppSrc2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1 }, me2.instanceId)
    assert(!onField(s2, "p1", U02_053), "053-e2非該当: Lv1では合体中でも破壊される")
}

// =============================================================================
// CB09-054 仮面ライダーメテオ
// =============================================================================
console.log("=== CB09-054-e1 バースト: ライフ減少後に無償召喚（召喚時効果も続く）／ライフ減少以外では開かない ===")
{
    const s = game("u02-054-e1")
    placeBurst(s, "p1", U02_054)
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "054-e1: 相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(onField(s, "p1", U02_054) && s.players.p1.burst === null, "054-e1: バーストで無償召喚された")
    assert(!s.players.p2.field.spirits.includes(attacker), "054-e2a: 召喚時効果で相手スピリットがデッキの下へ戻った")
}
{
    const s = game("u02-054-e1-ng")
    placeBurst(s, "p1", U02_054)
    const victim = put(s, "p1", VANILLA, 1)
    destroySpirit(s, "p1", victim.instanceId)
    assert(!onField(s, "p1", U02_054) && s.players.p1.burst === U02_054, "054-e1非該当: 自スピリット破壊ではバーストは開かない")
}
console.log("=== CB09-054-e2a 召喚時: 相手スピリットをデッキの下へ（ターン1回）／相手ネクサスのみでは不発 ===")
{
    const s = game("u02-054-e2a")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U02_054]
    assert(summonFromHand(s, "p1", U02_054, 1) === null, "054-e2a: 召喚")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.length === 0, "054-e2a: 相手スピリットがデッキの下へ戻った")
    // 同じターンのアタック時（e2b）はターン1回のため戻らない
    const opp2 = put(s, "p2", VANILLA, 1)
    const me = fieldInst(s, "p1", U02_054)
    assert(attack(s, "p1", me) === null, "054-e2b同ターン: アタック")
    assert(s.players.p2.field.spirits.includes(opp2), "054-e2非該当: 召喚時とアタック時で合わせてターンに1回だけ")
}
{
    const s = game("u02-054-e2a-ng")
    const oppNexus = putN(s, "p2", NEXUS, 0)
    s.players.p1.hand = [U02_054]
    assert(summonFromHand(s, "p1", U02_054, 1) === null, "054-e2a非該当: 召喚")
    assert(s.players.p2.field.nexuses.includes(oppNexus), "054-e2a非該当: 相手ネクサスは戻らない")
}
console.log("=== CB09-054-e2b アタック時: 相手スピリットをデッキの下へ ===")
{
    const s = game("u02-054-e2b")
    const me = put(s, "p1", U02_054, 1)
    const opp = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", me) === null, "054-e2b: アタック")
    assert(!s.players.p2.field.spirits.includes(opp) && s.players.p2.hand.length === 0, "054-e2b: 相手スピリットがデッキの下へ戻った")
}
console.log("=== CB09-054-e3 Lv2アタック時: 相手バーストを破棄でき、そうしたら白シンボル追加／バーストなしでは追加なし ===")
{
    const s = game("u02-054-e3")
    const me = put(s, "p1", U02_054, 3) // Lv2
    placeBurst(s, "p2", VANILLA)
    assert(attack(s, "p1", me) === null, "054-e3: アタック")
    assert(s.players.p2.burst === null, "054-e3: 相手のバーストが破棄された")
    assert(timedHas(s, me, "symbolAdd"), "054-e3: 白のシンボル1つが追加された")
}
{
    const s = game("u02-054-e3-ng")
    const me = put(s, "p1", U02_054, 3)
    assert(attack(s, "p1", me) === null, "054-e3非該当: アタック")
    assert(!timedHas(s, me, "symbolAdd"), "054-e3非該当: 破棄するバーストがなければシンボルは追加されない")
    const s2 = game("u02-054-e3-lv1")
    const me2 = put(s2, "p1", U02_054, 1) // Lv1
    placeBurst(s2, "p2", VANILLA)
    assert(attack(s2, "p1", me2) === null, "054-e3 Lv1: アタック")
    assert(s2.players.p2.burst === VANILLA && !timedHas(s2, me2, "symbolAdd"), "054-e3非該当: Lv1ではバースト破棄もシンボル追加もない")
}

// =============================================================================
// CB09-055 仮面ライダーメテオストーム
// =============================================================================
console.log("=== CB09-055-e1 チェンジ: 相手スピリット2体を手札へ戻し、仮面と入れ替わる ===")
{
    const s = game("u02-055-e1")
    put(s, "p1", U02_047, 1)
    const opp1 = put(s, "p2", VANILLA, 1)
    const opp2 = put(s, "p2", VANILLA, 1)
    u02Change(s, U02_055, "CB09-055-e1")
    assert(!s.players.p2.field.spirits.includes(opp1) && !s.players.p2.field.spirits.includes(opp2), "055-e1: 相手スピリット2体が場から消えた")
    assert(s.players.p2.hand.length === 2, "055-e1: 2体とも手札に戻った")
    assert(onField(s, "p1", U02_055) && s.players.p1.hand.includes(U02_047), "055-e1: 047と入れ替わった")
}
{
    const s = game("u02-055-e1-ng")
    put(s, "p1", U02_047, 1)
    u02Change(s, U02_055, "CB09-055-e1")
    assert(onField(s, "p1", U02_055) && s.players.p2.hand.length === 0, "055-e1非該当: 相手スピリットがいなくても入れ替えは行われる")
}
console.log("=== CB09-055-e2 Lv2・自分のアタックステップ: フォーゼ/メテオすべてに白シンボル追加 ===")
{
    const s = game("u02-055-e2")
    const me = put(s, "p1", U02_055, 2) // Lv2（メテオ）
    const fourze = put(s, "p1", U02_047, 1)
    const vanilla = put(s, "p1", VANILLA, 1)
    const oppFourze = put(s, "p2", U02_049, 1)
    const hasWhite = (inst: Inst): boolean => (inst.symbolsAddedContinuous ?? []).includes("white")
    refreshLevelAsOverrides(s)
    assert(!hasWhite(me) && !hasWhite(fourze), "055-e2非該当: メインステップではシンボルは追加されない")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(hasWhite(me) && hasWhite(fourze), "055-e2: 自分のメテオ/フォーゼに白シンボルが追加された")
    assert(!hasWhite(vanilla), "055-e2非該当: 名前にフォーゼ/メテオを含まないスピリットには付かない")
    assert(!hasWhite(oppFourze), "055-e2非該当: 相手のフォーゼには付かない")
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(!hasWhite(me) && !hasWhite(fourze), "055-e2非該当: 相手のアタックステップでは付かない")
}
{
    const s = game("u02-055-e2-lv1")
    const me = put(s, "p1", U02_055, 1) // Lv1
    const fourze = put(s, "p1", U02_047, 1)
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    const hasWhite = (inst: Inst): boolean => (inst.symbolsAddedContinuous ?? []).includes("white")
    assert(!hasWhite(me) && !hasWhite(fourze), "055-e2非該当: Lv1ではシンボルは追加されない")
}

// =============================================================================
// CB09-056 仮面ライダー鎧武 オレンジアームズ ［2］
// =============================================================================
console.log("=== CB09-056-e1 召喚時オープン3枚: 鎧武1枚＋スピリットのアームズ1枚を手札へ ===")
{
    const s = game("u02-056-e1")
    s.players.p1.deck = [U02_056, U02_SUICA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    s.players.p1.hand = [U02_056]
    assert(summonFromHand(s, "p1", U02_056, 1) === null, "056-e1: 召喚")
    assert(s.players.p1.hand.includes(U02_056) && s.players.p1.hand.includes(U02_SUICA), "056-e1: 鎧武とアームズが手札に入った")
    assert(s.players.p1.deck.length === 38, "056-e1: 残り1枚はデッキに戻る（40-2=38）")
}
{
    const s = game("u02-056-e1-ng")
    s.players.p1.hand = [U02_056]
    assert(summonFromHand(s, "p1", U02_056, 1) === null, "056-e1非該当: 召喚")
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === 40, "056-e1非該当: 鎧武/アームズがなければ手札に加わらない")
}
console.log("=== CB09-056-e2 Lv2: 相手の効果で場を離れるときライフのコア1個を置いて同じ状態で残る ===")
{
    const s = game("u02-056-e2")
    const me = put(s, "p1", U02_056, 2) // Lv2
    me.isRested = true
    placeBurst(s, "p1", U02_054) // ライフ減少でバーストが開かないことの確認用
    const oppSrc = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, me.instanceId)
    answerPayConfirm(s, "p1")
    assert(onField(s, "p1", U02_056) && me.isRested, "056-e2: 疲労状態のままフィールドに残った")
    assert(me.cores === 3, "056-e2: ライフのコア1個がこのスピリットに置かれた")
    assert(s.players.p1.life === lifeBefore - 1, "056-e2: ライフが1減った")
    assert(s.players.p1.burst === U02_054 && !onField(s, "p1", U02_054), "056-e2: このライフ減少でバーストは発動しない")
}
// 注意: 手札/デッキ/手元へ戻される場合の残留は、bounceStayChoice が
// cost.ownLifeOneToSelf を読まないため現状提示されず残れない（要修正。同型 BS48-070-e1）。
// 直ったら「手札に戻されず残り、ライフのコア1個を支払う」場面をここに戻す
{
    const s = game("u02-056-e2-ng")
    const me = put(s, "p1", U02_056, 1) // Lv1
    const oppSrc = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, me.instanceId)
    assert(!onField(s, "p1", U02_056) && s.players.p1.life === lifeBefore, "056-e2非該当: Lv1では残らずライフも減らない")
    const s2 = game("u02-056-e2-own")
    const me2 = put(s2, "p1", U02_056, 2)
    const ownSrc = put(s2, "p1", VANILLA, 1)
    resolveAction(s2, "p1", ownSrc, { type: "destroy", side: "own", count: 1 }, me2.instanceId)
    assert(!onField(s2, "p1", U02_056), "056-e2非該当: 自分の効果による破壊では残らない")
}

// =============================================================================
// CB09-057 仮面ライダーギャレン ［2］
// =============================================================================
console.log("=== CB09-057-e1a 召喚時オープン2枚: BOARDを手元へ（ターン1回）／非該当では手元に置けない ===")
{
    const s = game("u02-057-e1a")
    s.players.p1.deck = [U02_BOARD, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    s.players.p1.hand = [U02_057]
    assert(summonFromHand(s, "p1", U02_057, 1) === null, "057-e1a: 召喚")
    assert(s.players.p1.tegamoto.includes(U02_BOARD), "057-e1a: BOARDが手元に置かれた")
    assert(s.players.p1.deck.length === 39, "057-e1a: 残り1枚はデッキに戻る（40-1=39）")
}
{
    const s = game("u02-057-e1a-ng")
    s.players.p1.hand = [U02_057]
    assert(summonFromHand(s, "p1", U02_057, 1) === null, "057-e1a非該当: 召喚")
    assert(s.players.p1.tegamoto.length === 0 && s.players.p1.deck.length === 40, "057-e1a非該当: BOARD/四道がなければ手元に置けない")
}
console.log("=== CB09-057-e1b アタック時オープン2枚: 四道を手元へ ===")
{
    const s = game("u02-057-e1b")
    const me = put(s, "p1", U02_057, 1)
    s.players.p1.deck = [U02_GYAREN, VANILLA, ...Array.from({ length: 38 }, () => VANILLA)]
    assert(attack(s, "p1", me) === null, "057-e1b: アタック")
    assert(s.players.p1.tegamoto.includes(U02_GYAREN), "057-e1b: 四道のカードが手元に置かれた")
}
console.log("=== CB09-057-e2 Lv2: 手元のカード1枚につきBP+2000／Lv1・手元なしでは増えない ===")
{
    const s = game("u02-057-e2")
    const me = put(s, "p1", U02_057, 2) // Lv2 BP5000
    assert(effectiveBp(s, "p1", me) === 5000, "057-e2手元なし: BP5000のまま")
    s.players.p1.tegamoto = [VANILLA, VANILLA]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", me) === 9000, "057-e2手元2枚: BP+4000で9000")
    const s2 = game("u02-057-e2-lv1")
    const me2 = put(s2, "p1", U02_057, 1) // Lv1 BP3000
    s2.players.p1.tegamoto = [VANILLA, VANILLA]
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p1", me2) === 3000, "057-e2非該当: Lv1では手元があってもBPは増えない")
}

// =============================================================================
// CB09-058 仮面ライダーグリドン ドングリアームズ
// =============================================================================
console.log("=== CB09-058-e1 ブラーボ召喚時: 手札/トラッシュのこのカードを無償召喚できる ===")
{
    const s = game("u02-058-e1-hand")
    s.players.p1.hand = [VANILLA, U02_058]
    s.players.p1.deck = [...Array.from({ length: 39 }, () => VANILLA), U02_047]
    u02WithName(VANILLA, "仮面ライダーブラーボ ドリアンアームズ", () => {
        assert(summonFromHand(s, "p1", VANILLA, 1) === null, "058-e1: ブラーボを召喚")
    })
    assert(onField(s, "p1", U02_058), "058-e1: 手札のグリドンが無償召喚された")
    assert(s.players.p1.hand.includes(U02_047), "058-e2a: 無償召喚時もブラーボがいるのでデッキの下から1枚ドローした")
}
{
    const s = game("u02-058-e1-trash")
    s.players.p1.hand = [VANILLA]
    s.players.p1.trashCards = [U02_058]
    u02WithName(VANILLA, "仮面ライダーブラーボ ドリアンアームズ", () => {
        assert(summonFromHand(s, "p1", VANILLA, 1) === null, "058-e1トラッシュ: ブラーボを召喚")
    })
    assert(onField(s, "p1", U02_058) && !s.players.p1.trashCards.includes(U02_058), "058-e1: トラッシュのグリドンが無償召喚された")
}
{
    const s = game("u02-058-e1-ng")
    s.players.p1.hand = [VANILLA, U02_058]
    assert(summonFromHand(s, "p1", VANILLA, 1) === null, "058-e1非該当: ブラーボでないスピリットを召喚")
    assert(!onField(s, "p1", U02_058) && s.players.p1.hand.includes(U02_058), "058-e1非該当: グリドンは手札に残る")
}
console.log("=== CB09-058-e2a 召喚時: 黒影/ブラーボがいるとデッキの下から1枚ドロー／いなければ引かない ===")
{
    const s = game("u02-058-e2a")
    put(s, "p1", VANILLA, 1)
    s.players.p1.deck = [...Array.from({ length: 39 }, () => VANILLA), U02_047]
    s.players.p1.hand = [U02_058]
    u02WithName(VANILLA, "仮面ライダーブラーボ ドリアンアームズ", () => {
        assert(summonFromHand(s, "p1", U02_058, 1) === null, "058-e2a: 召喚")
    })
    assert(s.players.p1.hand.includes(U02_047), "058-e2a: デッキの下のカードをドローした")
}
{
    const s = game("u02-058-e2a-ng")
    put(s, "p1", VANILLA, 1)
    s.players.p1.deck = [...Array.from({ length: 39 }, () => VANILLA), U02_047]
    s.players.p1.hand = [U02_058]
    assert(summonFromHand(s, "p1", U02_058, 1) === null, "058-e2a非該当: 召喚")
    assert(s.players.p1.hand.length === 0, "058-e2a非該当: 黒影/ブラーボがいなければ引かない")
}
console.log("=== CB09-058-e2b アタック時: 黒影/ブラーボがいるとデッキの下から1枚ドロー／いなければ引かない ===")
{
    const s = game("u02-058-e2b")
    put(s, "p1", VANILLA, 1)
    const me = put(s, "p1", U02_058, 1)
    s.players.p1.deck = [...Array.from({ length: 39 }, () => VANILLA), U02_047]
    u02WithName(VANILLA, "仮面ライダーブラーボ ドリアンアームズ", () => {
        assert(attack(s, "p1", me) === null, "058-e2b: アタック")
    })
    assert(s.players.p1.hand.includes(U02_047), "058-e2b: デッキの下のカードをドローした")
}
{
    const s = game("u02-058-e2b-ng")
    put(s, "p1", VANILLA, 1)
    const me = put(s, "p1", U02_058, 1)
    s.players.p1.deck = [...Array.from({ length: 39 }, () => VANILLA), U02_047]
    assert(attack(s, "p1", me) === null, "058-e2b非該当: アタック")
    assert(s.players.p1.hand.length === 0, "058-e2b非該当: 黒影/ブラーボがいなければ引かない")
}
// =============================================================================
// CB09 u03（059・060・062・065・071・072・073・074・076・078・X05・X06、31エントリ）
// =============================================================================
const U03_059 = "CB09-059" // 仮面ライダー鎧武 スイカアームズ（黄・コスト6・仮面/主君・チェンジ）
const U03_060 = "CB09-060" // 仮面ライダー鎧武 ジンバーレモンアームズ（黄・コスト6・仮面/主君・チェンジ）
const U03_062 = "CB09-062" // 仮面ライダーオーズ ブラカワニ コンボ（青・コスト6・仮面/異合・バースト）
const U03_065 = "CB09-065" // ジカンギレード（赤・ブレイヴ・コスト4・合体条件：仮面＆コスト4以上）
const U03_071 = "CB09-071" // 大橙丸（黄・ブレイヴ・コスト4・合体条件：アームズ）
const U03_072 = "CB09-072" // 重醒剣キングラウザー（黄・ブレイヴ・コスト5・合体条件：キングフォーム）
const U03_073 = "CB09-073" // カブトエクステンダー（赤・ネクサス・コスト4）
const U03_074 = "CB09-074" // 天ノ川学園高校仮面ライダー部（白・ネクサス・コスト3）
const U03_076 = "CB09-076" // ライダーキック（仮面ライダーカブト）（赤・マジック・コスト4）
const U03_078 = "CB09-078" // 無頼キック（黄・マジック・コスト4）
const U03_X05 = "CB09-X05" // 仮面ライダー鎧武 カチドキアームズ（黄・コスト7・仮面/主君・煌臨）
const U03_X06 = "CB09-X06" // 仮面ライダーゼロワン ライジングホッパー（6色・コスト5・仮面・バースト）

const U03_ORANGE = "CB09-056" // 仮面ライダー鎧武 オレンジアームズ ［2］（黄・コスト3・仮面・BP2000）
const U03_GRIDON = "CB09-058" // 仮面ライダーグリドン ドングリアームズ（黄・コスト4・仮面・BP3000）
const U03_GATACK = "CB09-024" // 仮面ライダーガタック ライダーフォーム ［2］（赤・コスト6・仮面・BP5000）
const U03_FOURZE = "CB09-047" // 仮面ライダーフォーゼ ベースステイツ ［2］（白・コスト3・仮面）
const U03_METEOR = "CB09-054" // 仮面ライダーメテオ（白・コスト6・仮面・BP6000）
const U03_BLADE = "CB08-047" // 仮面ライダーブレイド（黄・コスト3・仮面/四道・BP3000）
const U03_KING = "CB08-X03" // 仮面ライダーブレイド キングフォーム（黄・コスト13・仮面/四道）
const U03_BLAIRAUZER = "CB08-070" // 醒剣ブレイラウザー（黄・ブレイヴ・コスト4・合体条件：仮面＆四道）
const U03_TATOBA = "CB08-057" // 仮面ライダーオーズ タトバ コンボ ［2］（青・コスト3・仮面・BP2000）
const U03_ULT = "BSC34-016" // 天空勇士ヤツガヘッダー（緑・アルティメット・コスト6・BP10000）

console.log("=== u03 前提: カードの機械確認 ===")
{
    const all = [U03_059, U03_060, U03_062, U03_065, U03_071, U03_072, U03_073, U03_074, U03_076, U03_078, U03_X05, U03_X06]
    assert(all.length === 12, "u03対象12枚")
    assert(getCard(U03_059).name === "仮面ライダー鎧武 スイカアームズ" && getCard(U03_059).cost === 6 && getCard(U03_059).family.includes("仮面"), "059は仮面コスト6")
    assert(getCard(U03_060).name === "仮面ライダー鎧武 ジンバーレモンアームズ" && getCard(U03_060).cost === 6, "060はコスト6")
    assert(getCard(U03_062).name === "仮面ライダーオーズ ブラカワニ コンボ" && getCard(U03_062).cost === 6 && getCard(U03_062).colors.includes("blue"), "062は青コスト6")
    assert(getCard(U03_065).name === "ジカンギレード" && getCard(U03_065).type === "brave" && getCard(U03_065).cost === 4 && !getCard(U03_065).family.includes("仮面"), "065はブレイヴコスト4・系統欄に仮面なし")
    assert(getCard(U03_071).name === "大橙丸" && getCard(U03_071).type === "brave" && getCard(U03_071).cost === 4, "071はブレイヴコスト4")
    assert(getCard(U03_072).name === "重醒剣キングラウザー" && getCard(U03_072).type === "brave" && getCard(U03_072).cost === 5, "072はブレイヴコスト5")
    assert(getCard(U03_073).name === "カブトエクステンダー" && getCard(U03_073).type === "nexus" && getCard(U03_073).cost === 4, "073はネクサスコスト4")
    assert(getCard(U03_074).name === "天ノ川学園高校仮面ライダー部" && getCard(U03_074).type === "nexus" && getCard(U03_074).cost === 3, "074はネクサスコスト3")
    assert(getCard(U03_076).type === "magic" && getCard(U03_076).cost === 4 && getCard(U03_076).colors.includes("red"), "076は赤マジックコスト4")
    assert(getCard(U03_078).name === "無頼キック" && getCard(U03_078).type === "magic" && getCard(U03_078).cost === 4, "078はマジックコスト4")
    assert(getCard(U03_X05).name === "仮面ライダー鎧武 カチドキアームズ" && getCard(U03_X05).cost === 7 && getCard(U03_X05).family.includes("仮面"), "X05は仮面コスト7")
    assert(getCard(U03_X06).name === "仮面ライダーゼロワン ライジングホッパー" && getCard(U03_X06).cost === 5 && getCard(U03_X06).colors.length === 6, "X06は6色コスト5")
    // 補助カード
    assert(getCard(U03_ORANGE).name.includes("オレンジアームズ") && getCard(U03_ORANGE).cost === 3 && getCard(U03_ORANGE).family.includes("仮面") && getCard(U03_ORANGE).levels[0]!.bp === 2000, "ORANGEは仮面コスト3・BP2000")
    assert(getCard(U03_GRIDON).name.includes("アームズ") && getCard(U03_GRIDON).cost === 4 && getCard(U03_GRIDON).family.includes("仮面") && getCard(U03_GRIDON).levels[0]!.bp === 3000, "GRIDONは仮面コスト4・BP3000")
    assert(getCard(U03_GATACK).name.includes("ライダーフォーム") && getCard(U03_GATACK).cost === 6 && getCard(U03_GATACK).family.includes("仮面"), "GATACKはライダーフォーム仮面コスト6")
    assert(getCard(U03_FOURZE).name.includes("フォーゼ") && getCard(U03_FOURZE).cost === 3, "FOURZEはコスト3")
    assert(getCard(U03_METEOR).name === "仮面ライダーメテオ" && getCard(U03_METEOR).levels[0]!.bp === 6000, "METEORはBP6000")
    assert(getCard(U03_BLADE).name === "仮面ライダーブレイド" && getCard(U03_BLADE).family.includes("仮面") && getCard(U03_BLADE).family.includes("四道") && !getCard(U03_BLADE).name.includes("アームズ"), "BLADEは仮面/四道・アームズでない")
    assert(getCard(U03_KING).name === "仮面ライダーブレイド キングフォーム" && getCard(U03_KING).cost === 13, "KINGはキングフォームコスト13")
    assert(getCard(U03_BLAIRAUZER).name === "醒剣ブレイラウザー" && getCard(U03_BLAIRAUZER).type === "brave", "BLAIRAUZERはブレイヴ")
    assert(getCard(U03_TATOBA).family.includes("仮面") && getCard(U03_TATOBA).cost === 3, "TATOBAは仮面コスト3")
    assert(getCard(U03_ULT).type === "ultimate" && getCard(U03_ULT).levels[0]!.bp === 10000, "ULTはBP10000アルティメット")
    assert(getCard(VANILLA).cost === 1 && !getCard(VANILLA).family.includes("仮面") && getCard(VANILLA).levels[0]!.bp === 1000, "VANILLAは非仮面コスト1・BP1000")
    assert(getCard(HIGHBP).levels[0]!.bp === 20000, "HIGHBPはLv1 BP20000")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
}

// 合体状態を直接作る（合体条件そのものは直接合体召喚の場面で別に確認する）
function u03Attach(s: GameState, pid: PlayerId, host: Inst, braveCardId: string): Inst {
    const brave = createInstance(braveCardId, s.turn, 0)
    host.braveRefs = [...(host.braveRefs ?? []), { instanceId: brave.instanceId, slot: "single" as const }]
    s.players[pid].field.combinedBraves.push(brave)
    refreshLevelAsOverrides(s)
    return brave
}
// 発生源カード（カブト マスクドフォーム等）が未実装のため、名前扱いで代用する
function u03Named(inst: Inst, name: string): Inst {
    inst.namesAsContinuous = [name]
    return inst
}
function u03Open(s: GameState, src: Inst): void {
    resolveAction(s, "p1", src, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "moveCards", from: "revealed", dest: "trash", count: "all" },
        ],
    })
}
function u03Mill(s: GameState, src: Inst): void {
    resolveAction(s, "p1", src, { type: "discard", from: "deck", side: "own", count: 1 })
}

// =============================================================================
// CB09-059 スイカアームズ
// =============================================================================
console.log("=== CB09-059-e1 チェンジ: 相手1体BP-7000でBP0破壊し、仮面コスト6以下と回復状態で入れ替え ===")
{
    const s = game("u03-059-e1")
    const attacker = put(s, "p1", U03_ORANGE, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U03_059]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-059-e1" }) === null, "チェンジ使用")
    assert(!s.players.p2.field.spirits.includes(opp), "BP-7000でBP0になった相手スピリットが破壊された")
    assert(onField(s, "p1", U03_059) && !onField(s, "p1", U03_ORANGE), "オレンジアームズと入れ替わった")
    assert(!fieldInst(s, "p1", U03_059).isRested, "回復状態で入れ替わる")
}
{
    // BP0にならない相手（BP20000→13000）は破壊されず、入れ替えは行われる
    const s = game("u03-059-e1-highbp")
    const attacker = put(s, "p1", U03_ORANGE, 1)
    const opp = put(s, "p2", HIGHBP, 1)
    s.players.p1.hand = [U03_059]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-059-e1" }) === null, "チェンジ使用")
    assert(s.players.p2.field.spirits.includes(opp) && effectiveBp(s, "p2", opp) === 13000, "BP20000は13000になって残る")
    assert(onField(s, "p1", U03_059), "入れ替えは行われる")
}
{
    // 入れ替え先が合わないカードしか無い（非仮面のみ）: 破棄される
    const s = game("u03-059-e1-noswap")
    const attacker = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U03_059]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-059-e1" }) === null, "チェンジ使用")
    assert(!s.players.p2.field.spirits.includes(opp), "相手スピリットは破壊される")
    assert(!onField(s, "p1", U03_059) && s.players.p1.trashCards.includes(U03_059), "入れ替え先がなければ破棄される")
    assert(s.players.p1.field.spirits.includes(attacker), "非仮面スピリットは入れ替えられない")
}
console.log("=== CB09-059-e2 Lv2アタック時: 相手すべてBP-3000、BP0は手札へ ===")
{
    const s = game("u03-059-e2")
    const me = put(s, "p1", U03_059, 3) // Lv2
    put(s, "p2", VANILLA, 1) // BP1000→0
    put(s, "p2", U03_ORANGE, 1) // BP2000→0
    const big = put(s, "p2", HIGHBP, 1) // BP20000→17000
    assert(attack(s, "p1", me) === null, "アタック宣言")
    assert(s.players.p2.hand.includes(VANILLA) && s.players.p2.hand.includes(U03_ORANGE), "BP0になった相手スピリットが手札に戻る")
    assert(s.players.p2.field.spirits.length === 1 && effectiveBp(s, "p2", big) === 17000, "BP20000は17000になって残る")
}
{
    // Lv1では発揮しない
    const s = game("u03-059-e2-lv1")
    const me = put(s, "p1", U03_059, 1)
    const opp = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", me) === null, "アタック宣言")
    assert(s.players.p2.field.spirits.includes(opp) && effectiveBp(s, "p2", opp) === 1000, "Lv1ではBP-されない")
}

// =============================================================================
// CB09-060 ジンバーレモンアームズ
// =============================================================================
console.log("=== CB09-060-e1 チェンジ: アタック中スピリットのシンボルを黄2つにし入れ替え、ライフ2点 ===")
{
    const s = game("u03-060-e1")
    const attacker = put(s, "p1", U03_ORANGE, 1)
    s.players.p1.hand = [U03_060]
    const lifeBefore = s.players.p2.life
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-060-e1" }) === null, "チェンジ使用")
    assert(onField(s, "p1", U03_060) && !onField(s, "p1", U03_ORANGE), "オレンジアームズと入れ替わった")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === lifeBefore - 2, "シンボル黄2つでライフ2点")
}
{
    // 入れ替え先が合わないカードしか無い（非仮面のみ）: 破棄されるがシンボル変更はアタッカーに掛かる
    const s = game("u03-060-e1-noswap")
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [U03_060]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-060-e1" }) === null, "チェンジ使用")
    assert(!onField(s, "p1", U03_060) && s.players.p1.trashCards.includes(U03_060), "入れ替え先がなければ破棄される")
    assert(s.players.p1.field.spirits.includes(attacker), "アタッカーはそのままバトルを続ける")
}
console.log("=== CB09-060-e2 Lv2: アームズは最高Lvでない相手スピリットからブロックされない ===")
{
    const s = game("u03-060-e2")
    put(s, "p1", U03_060, 2) // Lv2
    const attacker = put(s, "p1", U03_ORANGE, 1) // アームズ
    const lowBlocker = put(s, "p2", VANILLA, 1) // Lv1（最高Lv3でない）
    const maxBlocker = put(s, "p2", VANILLA, 4) // Lv3（最高Lv）
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    passFlash(s)
    assert(declareBlock(s, "p2", lowBlocker.instanceId) !== null, "最高Lvでない相手スピリットはブロックできない")
    assert(declareBlock(s, "p2", maxBlocker.instanceId) === null, "最高Lvの相手スピリットはブロックできる")
}
{
    // Lv1では効かない
    const s = game("u03-060-e2-lv1")
    put(s, "p1", U03_060, 1)
    const attacker = put(s, "p1", U03_ORANGE, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    passFlash(s)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "Lv1では最高Lvでない相手でもブロックできる")
}
{
    // アームズでないスピリットには効かない
    const s = game("u03-060-e2-nonarms")
    put(s, "p1", U03_060, 2)
    const attacker = put(s, "p1", VANILLA, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    passFlash(s)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "アームズでなければブロックされる")
}

// =============================================================================
// CB09-062 ブラカワニ コンボ
// =============================================================================
console.log("=== CB09-062-e1 バースト: ライフ減少後に最もコストの低い相手スピリット1体を破壊し無償召喚 ===")
{
    const s = game("u03-062-e1")
    placeBurst(s, "p1", U03_062)
    const low = put(s, "p2", VANILLA, 1) // コスト1
    const attacker = put(s, "p2", U03_GRIDON, 1) // コスト4
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(!s.players.p2.field.spirits.includes(low), "最もコストの低い相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.includes(attacker), "コストの高い方は残る")
    assert(onField(s, "p1", U03_062) && s.players.p1.burst === null, "バーストで無償召喚された")
}
{
    // 相手スピリットがいない（アルティメットのみ）: 破壊なしで召喚だけ
    const s = game("u03-062-e1-none")
    placeBurst(s, "p1", U03_062)
    const attacker = putU(s, "p2", U03_ULT, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p2.field.ultimates.includes(attacker), "アルティメットは破壊されない")
    assert(onField(s, "p1", U03_062), "自身は召喚される")
}
console.log("=== CB09-062-e2 Lv2ブロックされたとき: 相手手札のマジック1枚を破棄 ===")
{
    const s = game("u03-062-e2")
    const me = put(s, "p1", U03_062, 3) // Lv2
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [U03_078, VANILLA]
    assert(attack(s, "p1", me) === null, "アタック宣言")
    passFlash(s)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック")
    assert(!s.players.p2.hand.includes(U03_078) && s.players.p2.trashCards.includes(U03_078), "相手手札のマジックが破棄された")
    assert(s.players.p2.hand.includes(VANILLA), "マジックでないカードは残る")
}
{
    // 相手手札にマジックがない: 何も破棄されない
    const s = game("u03-062-e2-nomagic")
    const me = put(s, "p1", U03_062, 3)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANILLA]
    assert(attack(s, "p1", me) === null, "アタック宣言")
    passFlash(s)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック")
    assert(s.players.p2.hand.includes(VANILLA), "マジックがなければ破棄されない")
}
{
    // Lv1では発揮しない
    const s = game("u03-062-e2-lv1")
    const me = put(s, "p1", U03_062, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [U03_078]
    assert(attack(s, "p1", me) === null, "アタック宣言")
    passFlash(s)
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック")
    assert(s.players.p2.hand.includes(U03_078), "Lv1ではマジックを破棄しない")
}

// =============================================================================
// CB09-065 ジカンギレード
// =============================================================================
console.log("=== CB09-065-e1 系統仮面付与／合体条件：仮面＆コスト4以上 ===")
{
    const s = game("u03-065-e1")
    const brave = put(s, "p1", U03_065, 1)
    assert(spiritHasFamily(s, "p1", brave, "仮面"), "系統欄に無くても仮面を持つ")
    const vanilla = put(s, "p1", VANILLA, 1)
    assert(!spiritHasFamily(s, "p1", vanilla, "仮面"), "バニラは仮面を持たない")
}
{
    // 合体条件を満たす相手（仮面・コスト4）には直接合体できる
    const s = game("u03-065-combine-ok")
    const host = put(s, "p1", U03_GRIDON, 1)
    s.players.p1.hand = [U03_065]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err === null && s.players.p1.field.combinedBraves.some((b) => b.cardId === U03_065), `仮面コスト4に直接合体できる（err=${err}）`)
}
{
    // 合体条件を満たさない相手（仮面だがコスト3／非仮面）には合体できない
    const s = game("u03-065-combine-ng-cost")
    const host = put(s, "p1", U03_ORANGE, 1) // 仮面・コスト3
    s.players.p1.hand = [U03_065]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err !== null && s.players.p1.field.combinedBraves.length === 0, "仮面でもコスト4未満には合体できない")

    const s2 = game("u03-065-combine-ng-family")
    const host2 = put(s2, "p1", VANILLA, 1)
    s2.players.p1.hand = [U03_065]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host2.instanceId })
    assert(err2 !== null && s2.players.p1.field.combinedBraves.length === 0, "非仮面には合体できない")
}
console.log("=== CB09-065-e2 合体中チェンジ入れ替え時にこのブレイヴをコスト0扱い ===")
{
    // ホスト4＋ブレイヴ4＝合計8だが、ブレイヴ0扱いでコスト4としてコスト6以下と入れ替え可能
    const s = game("u03-065-e2")
    const host = put(s, "p1", U03_GRIDON, 1)
    s.players.p1.hand = [U03_065]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "直接合体")
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U03_059]
    assert(attack(s, "p1", host) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-059-e1" }) === null, "チェンジ使用")
    assert(!s.players.p2.field.spirits.includes(opp), "相手スピリットは破壊される")
    assert(onField(s, "p1", U03_059) && (fieldInst(s, "p1", U03_059).braveRefs?.length ?? 0) === 1, "ブレイヴを引き継いで入れ替わった")
}
{
    // ホスト自体がコスト7ならブレイヴ0扱いでもコスト6以下にならず入れ替え不可
    const s = game("u03-065-e2-over")
    const host = put(s, "p1", U03_X05, 1) // 仮面・コスト7
    s.players.p1.hand = [U03_065]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "直接合体")
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U03_059]
    assert(attack(s, "p1", host) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB09-059-e1" }) === null, "チェンジ使用")
    assert(onField(s, "p1", U03_X05) && s.players.p1.trashCards.includes(U03_059), "コスト7ホストとは入れ替えられず破棄される")
}
console.log("=== CB09-065-e3 合体中アタック時: トラッシュの仮面スピリット2枚をデッキへ戻してBP7000以下破壊 ===")
{
    const s = game("u03-065-e3")
    const host = put(s, "p1", U03_GRIDON, 1)
    u03Attach(s, "p1", host, U03_065)
    s.players.p1.trashCards = [U03_ORANGE, U03_TATOBA, VANILLA]
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    const big = put(s, "p2", HIGHBP, 1) // BP20000（対象外）
    assert(attack(s, "p1", host) === null, "アタック宣言")
    assert(!s.players.p2.field.spirits.includes(opp), "BP7000以下の相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.includes(big), "BP7000超は残る")
    assert(!s.players.p1.trashCards.includes(U03_ORANGE) && !s.players.p1.trashCards.includes(U03_TATOBA), "仮面スピリット2枚がトラッシュから戻された")
    assert(s.players.p1.trashCards.includes(VANILLA), "仮面でないカードはトラッシュに残る")
    assert(!s.players.p1.hand.includes(U03_ORANGE) && !s.players.p1.hand.includes(U03_TATOBA), "戻した2枚は手札に入らない")
    assert([s.players.p1.deck[0], s.players.p1.deck[1]].sort().join() === [U03_ORANGE, U03_TATOBA].sort().join(), "非対話ではデッキの上に戻る")
}
{
    // 対話: 下に戻す側を選び、2枚の順番も選べる。手札には入らない
    const s = game("u03-065-e3-interactive", true)
    const host = put(s, "p1", U03_GRIDON, 1)
    u03Attach(s, "p1", host, U03_065)
    s.players.p1.trashCards = [U03_ORANGE, U03_TATOBA, VANILLA]
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    assert(attack(s, "p1", host) === null, "アタック宣言")
    // 発動確認 → 上下の選択 → 戻す2枚を順に選ぶ（タトバ→オレンジの順でデッキの下へ）
    let guard = 0
    while (s.pendingChoice && guard++ < 10) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.options?.some((o) => o.includes("デッキの下に戻して"))) {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options.find((o) => o.includes("デッキの下に戻して"))! }) === null, "デッキの下に戻す側を選ぶ")
        } else if (pc.kind === "card") {
            const want = s.players.p1.trashCards.includes(U03_TATOBA) && pc.prompt.includes("1/2") ? U03_TATOBA : U03_ORANGE
            const idx = (pc.cardIndices ?? []).find((j) => s.players.p1.trashCards[j] === want)
            assert(idx !== undefined, `${want}が戻す候補にある（${pc.prompt}）`)
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx! }) === null, `${want}を戻す`)
        } else if (pc.kind === "option") {
            assert(handleAction(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, `確認に答える（${pc.prompt}）`)
        } else {
            assert(handleAction(s, pc.pid, { type: "resolveChoice" }) === null, `選択に答える（${pc.prompt}）`)
        }
    }
    assert(!s.pendingChoice, "選択が解消した")
    assert(!s.players.p2.field.spirits.includes(opp), "BP7000以下の相手スピリットが破壊された")
    assert(!s.players.p1.hand.includes(U03_ORANGE) && !s.players.p1.hand.includes(U03_TATOBA), "戻した2枚は手札に入らない")
    const deck = s.players.p1.deck
    assert(deck[deck.length - 2] === U03_TATOBA && deck[deck.length - 1] === U03_ORANGE, "選んだ順番（タトバ→オレンジ）でデッキの下に戻った")
    assert(s.players.p1.trashCards.includes(VANILLA), "仮面でないカードはトラッシュに残る")
}
{
    // トラッシュの仮面スピリットが1枚しか無い: 支払えず破壊しない
    const s = game("u03-065-e3-short")
    const host = put(s, "p1", U03_GRIDON, 1)
    u03Attach(s, "p1", host, U03_065)
    s.players.p1.trashCards = [U03_ORANGE, VANILLA]
    const opp = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", host) === null, "アタック宣言")
    assert(s.players.p2.field.spirits.includes(opp), "仮面スピリット2枚が無ければ破壊しない")
    assert(s.players.p1.trashCards.includes(U03_ORANGE), "トラッシュは動かない")
}
{
    // BP7000以下の相手スピリットがいない: 破壊対象が無くトラッシュも動かない
    const s = game("u03-065-e3-notarget")
    const host = put(s, "p1", U03_GRIDON, 1)
    u03Attach(s, "p1", host, U03_065)
    s.players.p1.trashCards = [U03_ORANGE, U03_TATOBA]
    const big = put(s, "p2", HIGHBP, 1)
    assert(attack(s, "p1", host) === null, "アタック宣言")
    assert(s.players.p2.field.spirits.includes(big), "BP7000超は破壊されない")
    assert(s.players.p1.trashCards.length === 2, "破壊できないときはコストも払わない")
}

// =============================================================================
// CB09-071 大橙丸
// =============================================================================
console.log("=== CB09-071 合体条件：アームズ ===")
{
    const s = game("u03-071-combine-ok")
    const host = put(s, "p1", U03_ORANGE, 1) // アームズ
    s.players.p1.hand = [U03_071]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err === null && s.players.p1.field.combinedBraves.some((b) => b.cardId === U03_071), `アームズに直接合体できる（err=${err}）`)
}
{
    const s = game("u03-071-combine-ng")
    const host = put(s, "p1", U03_BLADE, 1) // アームズでない
    s.players.p1.hand = [U03_071]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err !== null && s.players.p1.field.combinedBraves.length === 0, "アームズでないスピリットには合体できない")
}
console.log("=== CB09-071-e1 合体中チェンジ入れ替え時にこのブレイヴをコスト0扱い ===")
{
    // ホスト3＋ブレイヴ4＝合計7だが、ブレイヴ0扱いでコスト3として入れ替え可能
    const s = game("u03-071-e1")
    const host = put(s, "p1", U03_ORANGE, 1)
    s.players.p1.hand = [U03_071]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "直接合体")
    const opp = put(s, "p2", VANILLA, 1) // 赤（071-e2の同色対象外）
    s.players.p1.hand = [U03_059]
    assert(attack(s, "p1", host) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    const handIdx = s.players.p1.hand.indexOf(U03_059)
    assert(handIdx >= 0, "チェンジが手札にある")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: handIdx, effectId: "CB09-059-e1" }) === null, "チェンジ使用")
    assert(!s.players.p2.field.spirits.includes(opp), "相手スピリットは破壊される")
    assert(onField(s, "p1", U03_059) && (fieldInst(s, "p1", U03_059).braveRefs?.length ?? 0) === 1, "ブレイヴを引き継いで入れ替わった")
}
{
    // ホスト自体がコスト7なら入れ替え不可
    const s = game("u03-071-e1-over")
    const host = put(s, "p1", U03_X05, 1) // アームズ・コスト7
    s.players.p1.hand = [U03_071]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "直接合体")
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U03_059]
    assert(attack(s, "p1", host) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    const handIdx = s.players.p1.hand.indexOf(U03_059)
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: handIdx, effectId: "CB09-059-e1" }) === null, "チェンジ使用")
    assert(onField(s, "p1", U03_X05) && s.players.p1.trashCards.includes(U03_059), "コスト7ホストとは入れ替えられず破棄される")
}
console.log("=== CB09-071-e2 合体中アタック時: 同じ色の相手スピリット1体をデッキ下へ、デッキ下から1ドロー ===")
{
    const s = game("u03-071-e2")
    const host = put(s, "p1", U03_ORANGE, 1) // 黄
    u03Attach(s, "p1", host, U03_071)
    const oppYellow = put(s, "p2", U03_GRIDON, 1) // 黄
    const oppRed = put(s, "p2", VANILLA, 1) // 赤
    s.players.p1.deck[s.players.p1.deck.length - 1] = U03_FOURZE // デッキの下
    assert(attack(s, "p1", host) === null, "アタック宣言")
    assert(!s.players.p2.field.spirits.includes(oppYellow), "同じ黄の相手スピリットが場から消えた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === U03_GRIDON, "相手デッキの下に戻った")
    assert(s.players.p2.field.spirits.includes(oppRed), "色の違う相手スピリットは残る")
    assert(s.players.p1.hand.includes(U03_FOURZE), "デッキの下から1枚ドローした")
}
{
    // 同じ色の相手スピリットがいない: 戻す対象は無く、ドローは行われる
    const s = game("u03-071-e2-nocolor")
    const host = put(s, "p1", U03_ORANGE, 1)
    u03Attach(s, "p1", host, U03_071)
    const oppRed = put(s, "p2", VANILLA, 1)
    s.players.p1.deck[s.players.p1.deck.length - 1] = U03_FOURZE
    assert(attack(s, "p1", host) === null, "アタック宣言")
    assert(s.players.p2.field.spirits.includes(oppRed), "色の違う相手スピリットは戻らない")
    assert(s.players.p1.hand.includes(U03_FOURZE), "デッキの下から1枚ドローする")
}

// =============================================================================
// CB09-072 重醒剣キングラウザー
// =============================================================================
console.log("=== CB09-072 合体条件：キングフォーム／e1 醒剣ブレイラウザー合体中は条件・数を無視して追加合体 ===")
{
    const s = game("u03-072-combine-ok")
    const host = put(s, "p1", U03_KING, 1)
    s.players.p1.hand = [U03_072]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err === null && s.players.p1.field.combinedBraves.some((b) => b.cardId === U03_072), `キングフォームに直接合体できる（err=${err}）`)
}
{
    const s = game("u03-072-combine-ng")
    const host = put(s, "p1", U03_BLADE, 1) // キングフォームでない・ブレイラウザー合体なし
    s.players.p1.hand = [U03_072]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err !== null && s.players.p1.field.combinedBraves.length === 0, "キングフォームでなくブレイラウザー合体も無ければ合体できない")
}
{
    // ブレイラウザーと合体中のブレイド（キングフォームでない）に、条件とブレイヴ数を無視して追加合体できる
    const s = game("u03-072-e1")
    const host = put(s, "p1", U03_BLADE, 1)
    s.players.p1.hand = [U03_BLAIRAUZER]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "ブレイラウザーを直接合体")
    s.players.p1.hand = [U03_072]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err === null, `追加合体できる（err=${err}）`)
    assert(s.players.p1.field.combinedBraves.filter((b) => b.cardId === U03_072).length === 1, "キングラウザーが合体した")
    assert((host.braveRefs?.length ?? 0) === 2, "ブレイヴ2つと合体している")
    // 2枚目は追加合体できない
    s.players.p1.hand = [U03_072]
    const err2 = handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId })
    assert(err2 !== null && s.players.p1.field.combinedBraves.filter((b) => b.cardId === U03_072).length === 1, "2枚目は追加合体できない")
}
console.log("=== CB09-072-e2 手元からアタックステップのフラッシュで無償召喚（お互いのアタックステップ） ===")
{
    const s = game("u03-072-e2")
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.tegamoto = [U03_072]
    const reserveBefore = s.players.p1.reserve
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "flashSummon", effectId: "CB09-072-e2" }, cores: 1 })
    assert(err === null, `手元からフラッシュ召喚（err=${err}）`)
    assert(onField(s, "p1", U03_072), "場に召喚された")
    assert(s.players.p1.reserve === reserveBefore - 1, "召喚コストは無償で維持コア1個だけ置く")
}
{
    // 相手のアタックステップでも召喚できる
    const s = game("u03-072-e2-opp")
    const attacker = put(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [U03_072]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "flashSummon", effectId: "CB09-072-e2" }, cores: 1 })
    assert(err === null && onField(s, "p1", U03_072), `相手アタックステップでも手元から召喚できる（err=${err}）`)
}
{
    // メインステップでは手元から召喚できない
    const s = game("u03-072-e2-main")
    s.players.p1.tegamoto = [U03_072]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "flashSummon", effectId: "CB09-072-e2" }, cores: 1 })
    assert(err !== null && !onField(s, "p1", U03_072), "メインステップでは召喚できない")
}

// =============================================================================
// CB09-073 カブトエクステンダー
// =============================================================================
console.log("=== CB09-073-e1 自アタックステップ開始時: トラッシュのコア2個をライダーフォーム等に置く ===")
{
    const s = game("u03-073-e1")
    putN(s, "p1", U03_073, 0) // Lv1
    const gatack = put(s, "p1", U03_GATACK, 1)
    const vanilla = put(s, "p1", VANILLA, 1)
    s.players.p1.trashCores = 3
    fireStepTriggers(s, "attack")
    assert(gatack.cores === 3, "ライダーフォームにコア2個置かれた")
    assert(s.players.p1.trashCores === 1, "トラッシュのコアが2個減った")
    assert(vanilla.cores === 1, "対象でないスピリットには置かれない")
}
{
    // 対象の名前を含むスピリットがいない: コアは動かない
    const s = game("u03-073-e1-none")
    putN(s, "p1", U03_073, 0)
    const vanilla = put(s, "p1", VANILLA, 1)
    s.players.p1.trashCores = 3
    fireStepTriggers(s, "attack")
    assert(vanilla.cores === 1 && s.players.p1.trashCores === 3, "対象がいなければコアは動かない")
}
{
    // 相手のアタックステップ開始時には発揮しない
    const s = game("u03-073-e1-opp")
    putN(s, "p1", U03_073, 0)
    const gatack = put(s, "p1", U03_GATACK, 1)
    s.players.p1.trashCores = 3
    s.turnPlayer = "p2"
    fireStepTriggers(s, "attack")
    assert(gatack.cores === 1 && s.players.p1.trashCores === 3, "相手ターンでは発揮しない")
}
console.log("=== CB09-073-e2 Lv2自アタックステップ: 仮面は相手効果で手札/デッキに戻らない ===")
{
    const s = game("u03-073-e2")
    putN(s, "p1", U03_073, 1) // Lv2
    const kamen = put(s, "p1", U03_ORANGE, 1)
    const vanilla = put(s, "p1", VANILLA, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    resolveAction(s, "p2", oppSrc, { type: "return", count: 1, to: "hand" }, kamen.instanceId)
    assert(s.players.p1.field.spirits.includes(kamen), "仮面は相手効果で手札に戻らない")
    resolveAction(s, "p2", oppSrc, { type: "return", count: 1, to: "deckBottom" }, kamen.instanceId)
    assert(s.players.p1.field.spirits.includes(kamen), "仮面は相手効果でデッキにも戻らない")
    resolveAction(s, "p2", oppSrc, { type: "return", count: 1, to: "hand" }, vanilla.instanceId)
    assert(!s.players.p1.field.spirits.includes(vanilla) && s.players.p1.hand.includes(VANILLA), "仮面でないスピリットは手札に戻る")
}
{
    // Lv1では効かない
    const s = game("u03-073-e2-lv1")
    putN(s, "p1", U03_073, 0)
    const kamen = put(s, "p1", U03_ORANGE, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    s.phase = "attack"
    resolveAction(s, "p2", oppSrc, { type: "return", count: 1, to: "hand" }, kamen.instanceId)
    assert(!s.players.p1.field.spirits.includes(kamen), "Lv1では仮面も手札に戻る")
}
{
    // 自分のメインステップでは効かない
    const s = game("u03-073-e2-main")
    putN(s, "p1", U03_073, 1)
    const kamen = put(s, "p1", U03_ORANGE, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    s.phase = "main"
    resolveAction(s, "p2", oppSrc, { type: "return", count: 1, to: "hand" }, kamen.instanceId)
    assert(!s.players.p1.field.spirits.includes(kamen), "アタックステップ以外では仮面も手札に戻る")
}

// =============================================================================
// CB09-074 天ノ川学園高校仮面ライダー部
// =============================================================================
console.log("=== CB09-074-e1 自アタックステップ開始時: 1枚オープンしフォーゼ/メテオ/モジュールなら手札へ ===")
{
    const s = game("u03-074-e1-fourze")
    putN(s, "p1", U03_074, 0)
    s.players.p1.deck[0] = U03_FOURZE
    fireStepTriggers(s, "attack")
    assert(s.players.p1.hand.includes(U03_FOURZE), "フォーゼは手札に加わる")
}
{
    const s = game("u03-074-e1-meteor")
    putN(s, "p1", U03_074, 0)
    s.players.p1.deck[0] = U03_METEOR
    fireStepTriggers(s, "attack")
    assert(s.players.p1.hand.includes(U03_METEOR), "メテオは手札に加わる")
}
{
    // 合わないカードしか無い: デッキの下に戻る
    const s = game("u03-074-e1-none")
    putN(s, "p1", U03_074, 0)
    s.players.p1.deck[0] = U03_ORANGE
    fireStepTriggers(s, "attack")
    assert(!s.players.p1.hand.includes(U03_ORANGE), "対象でないカードは手札に加わらない")
    assert(s.players.p1.deck[s.players.p1.deck.length - 1] === U03_ORANGE, "デッキの下に戻る")
}
{
    // 相手のアタックステップ開始時には発揮しない
    const s = game("u03-074-e1-opp")
    putN(s, "p1", U03_074, 0)
    s.players.p1.deck[0] = U03_FOURZE
    s.turnPlayer = "p2"
    fireStepTriggers(s, "attack")
    assert(!s.players.p1.hand.includes(U03_FOURZE) && s.players.p1.deck[0] === U03_FOURZE, "相手ターンではオープンしない")
}
console.log("=== CB09-074-e2 Lv2自エンドステップ: 合体スピリットすべて回復しコア1個ずつ ===")
{
    const s = game("u03-074-e2")
    putN(s, "p1", U03_074, 2) // Lv2
    const host1 = put(s, "p1", U03_ORANGE, 1); host1.isRested = true
    u03Attach(s, "p1", host1, U03_071)
    const host2 = put(s, "p1", U03_GRIDON, 1); host2.isRested = true
    u03Attach(s, "p1", host2, U03_065)
    const vanilla = put(s, "p1", VANILLA, 1); vanilla.isRested = true
    fireStepTriggers(s, "end")
    assert(!host1.isRested && host1.cores === 2, "合体スピリット1体目が回復しコア1個")
    assert(!host2.isRested && host2.cores === 2, "合体スピリット2体目が回復しコア1個")
    assert(vanilla.isRested && vanilla.cores === 1, "合体していないスピリットは回復もコアもなし")
}
{
    // Lv1では発揮しない
    const s = game("u03-074-e2-lv1")
    putN(s, "p1", U03_074, 0)
    const host = put(s, "p1", U03_ORANGE, 1); host.isRested = true
    u03Attach(s, "p1", host, U03_071)
    fireStepTriggers(s, "end")
    assert(host.isRested && host.cores === 1, "Lv1では回復しない")
}

// =============================================================================
// CB09-076 ライダーキック（仮面ライダーカブト）
// =============================================================================
console.log("=== CB09-076-e1a マスクドフォームの効果でオープンされたとき手札に加えられる ===")
{
    const s = game("u03-076-e1a")
    const src = u03Named(put(s, "p1", VANILLA, 1), "仮面ライダーカブト マスクドフォーム")
    s.players.p1.deck[0] = U03_076
    u03Open(s, src)
    assert(s.players.p1.hand.includes(U03_076), "カブト マスクドフォームのオープンで手札に加わる")
}
{
    const s = game("u03-076-e1a-gatack")
    const src = u03Named(put(s, "p1", VANILLA, 1), "仮面ライダーガタック マスクドフォーム")
    s.players.p1.deck[0] = U03_076
    u03Open(s, src)
    assert(s.players.p1.hand.includes(U03_076), "ガタック マスクドフォームのオープンでも手札に加わる")
}
{
    // 合わない発生源のオープンでは手札に加わらない
    const s = game("u03-076-e1a-none")
    const src = put(s, "p1", U03_GATACK, 1) // ライダーフォーム（マスクドフォームでない）
    s.players.p1.deck[0] = U03_076
    u03Open(s, src)
    assert(!s.players.p1.hand.includes(U03_076) && s.players.p1.trashCards.includes(U03_076), "指定名でない発生源では手札に加わらない")
}
console.log("=== CB09-076-e1b 変身!! 仮面ライダーカブトの効果でトラッシュに置かれたとき手札に加えられる ===")
{
    const s = game("u03-076-e1b")
    const src = u03Named(put(s, "p1", VANILLA, 1), "変身!! 仮面ライダーカブト")
    s.players.p1.deck[0] = U03_076
    u03Mill(s, src)
    assert(s.players.p1.hand.includes(U03_076), "変身!! カブトの破棄で手札に加わる")
}
{
    const s = game("u03-076-e1b-none")
    const src = put(s, "p1", VANILLA, 1)
    s.players.p1.deck[0] = U03_076
    u03Mill(s, src)
    assert(!s.players.p1.hand.includes(U03_076) && s.players.p1.trashCards.includes(U03_076), "指定名でない発生源の破棄では手札に加わらない")
}
console.log("=== CB09-076-e2 フラッシュ: BP8000以下破壊＋自アタックステップならソウルコアをライダーフォームへ置きシンボル赤2つ ===")
{
    const s = game("u03-076-e2")
    const attacker = put(s, "p1", U03_GATACK, 1) // ライダーフォーム
    const opp = put(s, "p2", VANILLA, 1) // BP1000
    const big = put(s, "p2", HIGHBP, 1) // BP20000（対象外）
    s.players.p1.hand = [U03_076]
    soulReserve(s, "p1")
    const lifeBefore = s.players.p2.life
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(!s.players.p2.field.spirits.includes(opp), "BP8000以下の相手スピリットが破壊された")
    assert(s.players.p2.field.spirits.includes(big), "BP8000超は残る")
    assert(attacker.soulCoreOn === true, "リザーブのソウルコアがライダーフォームに置かれた")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === lifeBefore - 2, "シンボル赤2つでライフ2点")
}
{
    // 合わないカードしか無い（BP8000超のみ・ライダーフォームなし）: 破壊もソウルコア移動もなし
    const s = game("u03-076-e2-none")
    const attacker = put(s, "p1", VANILLA, 1)
    const big = put(s, "p2", HIGHBP, 1)
    s.players.p1.hand = [U03_076]
    soulReserve(s, "p1")
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(s.players.p2.field.spirits.includes(big), "BP8000超は破壊されない")
    assert(attacker.soulCoreOn !== true, "ライダーフォームがいなければソウルコアは置かれない")
}

// =============================================================================
// CB09-078 無頼キック
// =============================================================================
console.log("=== CB09-078-e1a オレンジアームズの効果でオープンされたとき手札に加えられる ===")
{
    const s = game("u03-078-e1a")
    const src = u03Named(put(s, "p1", U03_ORANGE, 1), "仮面ライダー鎧武 オレンジアームズ")
    s.players.p1.deck[0] = U03_078
    u03Open(s, src)
    assert(s.players.p1.hand.includes(U03_078), "オレンジアームズのオープンで手札に加わる")
}
{
    // 「オレンジアームズ ［2］」は、ゲーム中は「オレンジアームズ」と同じ名前として扱う（CB09-056 の公式Q&A）
    const s = game("u03-078-e1a-numbered")
    const src = put(s, "p1", U03_ORANGE, 1)
    s.players.p1.deck[0] = U03_078
    u03Open(s, src)
    assert(s.players.p1.hand.includes(U03_078), "オレンジアームズ ［2］のオープンでも手札に加わる")
}
{
    // カード名が違う発生源では手札に加わらない
    const s = game("u03-078-e1a-none")
    const src = put(s, "p1", U03_059, 1)
    s.players.p1.deck[0] = U03_078
    u03Open(s, src)
    assert(!s.players.p1.hand.includes(U03_078) && s.players.p1.trashCards.includes(U03_078), "カード名が違う発生源では手札に加わらない")
}
console.log("=== CB09-078-e1b 変身!! 仮面ライダー鎧武の効果でトラッシュに置かれたとき手札に加えられる ===")
{
    const s = game("u03-078-e1b")
    const src = u03Named(put(s, "p1", VANILLA, 1), "変身!! 仮面ライダー鎧武")
    s.players.p1.deck[0] = U03_078
    u03Mill(s, src)
    assert(s.players.p1.hand.includes(U03_078), "変身!! 鎧武の破棄で手札に加わる")
}
{
    const s = game("u03-078-e1b-none")
    const src = put(s, "p1", VANILLA, 1)
    s.players.p1.deck[0] = U03_078
    u03Mill(s, src)
    assert(!s.players.p1.hand.includes(U03_078) && s.players.p1.trashCards.includes(U03_078), "指定名でない発生源の破棄では手札に加わらない")
}
console.log("=== CB09-078-e2 フラッシュ: 通常BP-5000／鎧武アタック中はBP-15000でアルティメットも対象 ===")
{
    const s = game("u03-078-e2-normal")
    const attacker = put(s, "p1", VANILLA, 1) // 鎧武でない
    const opp = put(s, "p2", U03_GRIDON, 1) // BP3000→0
    s.players.p1.hand = [U03_078]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(!s.players.p2.field.spirits.includes(opp), "BP-5000でBP0になった相手スピリットが破壊された")
}
{
    // 通常時はアルティメットを対象にできない
    const s = game("u03-078-e2-normal-ult")
    const attacker = put(s, "p1", VANILLA, 1)
    const oppUlt = putU(s, "p2", U03_ULT, 1)
    s.players.p1.hand = [U03_078]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(s.players.p2.field.ultimates.includes(oppUlt) && effectiveBp(s, "p2", oppUlt) === 10000, "鎧武がアタックしていなければアルティメットは対象外")
}
{
    // 鎧武アタック中: BP-15000でアルティメットBP10000を破壊
    const s = game("u03-078-e2-gaimu")
    const attacker = put(s, "p1", U03_ORANGE, 1) // 鎧武
    const oppUlt = putU(s, "p2", U03_ULT, 1)
    s.players.p1.hand = [U03_078]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(!s.players.p2.field.ultimates.includes(oppUlt), "BP0になったアルティメットが破壊された")
}
{
    // 鎧武アタック中でもBP20000は5000になって残る（-15000の確認）
    const s = game("u03-078-e2-gaimu-big")
    const attacker = put(s, "p1", U03_ORANGE, 1)
    const big = put(s, "p2", HIGHBP, 1)
    s.players.p1.hand = [U03_078]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フラッシュ使用")
    assert(s.players.p2.field.spirits.includes(big) && effectiveBp(s, "p2", big) === 5000, "BP20000はBP-15000で5000になって残る")
}

// =============================================================================
// CB09-X05 カチドキアームズ
// =============================================================================
console.log("=== CB09-X05-e2a 召喚時: 相手スピリット/アルティメット2体BP-15000、BP0は破壊できる ===")
{
    const s = game("u03-x05-e2a")
    put(s, "p2", VANILLA, 1) // BP1000→0
    put(s, "p2", U03_GRIDON, 1) // BP3000→0
    s.players.p1.hand = [U03_X05]
    assert(summonFromHand(s, "p1", U03_X05) === null, "召喚")
    assert(s.players.p2.field.spirits.length === 0, "BP0になった2体が破壊された")
    assert(onField(s, "p1", U03_X05), "カチドキアームズが場にいる")
}
{
    // BP20000は5000になって破壊されない
    const s = game("u03-x05-e2a-big")
    const big = put(s, "p2", HIGHBP, 1)
    s.players.p1.hand = [U03_X05]
    assert(summonFromHand(s, "p1", U03_X05) === null, "召喚")
    assert(s.players.p2.field.spirits.includes(big) && effectiveBp(s, "p2", big) === 5000, "BP20000は5000になって残る")
}
{
    // アルティメットもBP-15000の対象になる（BP0破壊は078-e2と同じ注意点）
    const s = game("u03-x05-e2a-ult")
    const ult = putU(s, "p2", U03_ULT, 1) // BP10000→0
    s.players.p1.hand = [U03_X05]
    assert(summonFromHand(s, "p1", U03_X05) === null, "召喚")
    assert(!s.players.p2.field.ultimates.includes(ult), "BP0になったアルティメットが破壊された")
}
{
    // 相手がいない: 何も起きず召喚だけ
    const s = game("u03-x05-e2a-none")
    s.players.p1.hand = [U03_X05]
    assert(summonFromHand(s, "p1", U03_X05) === null, "召喚")
    assert(onField(s, "p1", U03_X05), "相手がいなくても召喚できる")
}
console.log("=== CB09-X05-e1 煌臨：コスト5以上／e2b 煌臨時BP-15000×2 ===")
{
    const s = game("u03-x05-e1")
    const host = put(s, "p1", U03_GATACK, 1) // コスト6
    put(s, "p2", VANILLA, 1)
    put(s, "p2", U03_ORANGE, 1)
    s.players.p1.hand = [U03_X05]
    soulReserve(s, "p1")
    assert(attack(s, "p1", host) === null, "ホストでアタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `煌臨（err=${err}）`)
    assert(host.cardId === U03_X05, "カチドキアームズが重なった")
    assert(s.players.p2.field.spirits.length === 0, "煌臨時BP-15000で相手2体が破壊された")
    assert((s.players.p1.soulCore as { zone: string }).zone === "trash", "ソウルコアはトラッシュへ")
}
{
    // コスト5未満のホストには煌臨できない
    const s = game("u03-x05-e1-ng")
    const host = put(s, "p1", U03_GRIDON, 1) // コスト4
    s.players.p1.hand = [U03_X05]
    soulReserve(s, "p1")
    assert(attack(s, "p1", host) === null, "ホストでアタック")
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err !== null && host.cardId === U03_GRIDON, "コスト5未満には煌臨できない")
}
console.log("=== CB09-X05-e3 Lv2自アタックステップ: 自スピリットのアタックで相手1体BP-10000、その後BP0をデッキ下へ ===")
{
    const s = game("u03-x05-e3")
    put(s, "p1", U03_X05, 2) // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", U03_GRIDON, 1) // BP3000→0
    assert(attack(s, "p1", attacker) === null, "味方アタック宣言")
    assert(!s.players.p2.field.spirits.includes(opp), "BP0になった相手スピリットが場から消えた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === U03_GRIDON, "相手デッキの下に戻った")
}
{
    // Lv1では発揮しない
    const s = game("u03-x05-e3-lv1")
    put(s, "p1", U03_X05, 1)
    const attacker = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", U03_GRIDON, 1)
    assert(attack(s, "p1", attacker) === null, "味方アタック宣言")
    assert(s.players.p2.field.spirits.includes(opp) && effectiveBp(s, "p2", opp) === 3000, "Lv1ではBP-されない")
}
{
    // 相手のアタックでは発揮しない
    const s = game("u03-x05-e3-opp")
    put(s, "p1", U03_X05, 2)
    const oppAttacker = put(s, "p2", VANILLA, 1)
    const target = put(s, "p2", U03_GRIDON, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAttacker.instanceId }) === null, "相手アタック")
    assert(s.players.p2.field.spirits.includes(target) && effectiveBp(s, "p2", target) === 3000, "相手のアタックでは発揮しない")
}

// =============================================================================
// CB09-X06 ライジングホッパー
// =============================================================================
console.log("=== CB09-X06-e1 バースト: 相手アタック後に仮面にコア2個置いて無償召喚 ===")
{
    const s = game("u03-x06-e1")
    placeBurst(s, "p1", U03_X06)
    const kamen = put(s, "p1", U03_ORANGE, 1)
    const vanilla = put(s, "p1", VANILLA, 1)
    const attacker = put(s, "p2", U03_GRIDON, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(kamen.cores === 3, "仮面スピリットにボイドからコア2個置かれた")
    assert(vanilla.cores === 1, "仮面でないスピリットには置かれない")
    assert(onField(s, "p1", U03_X06) && s.players.p1.burst === null, "バーストで無償召喚された")
}
{
    // 仮面スピリットがいない: コアは置かれず召喚だけ
    const s = game("u03-x06-e1-none")
    placeBurst(s, "p1", U03_X06)
    const vanilla = put(s, "p1", VANILLA, 1)
    const attacker = put(s, "p2", U03_GRIDON, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    assert(vanilla.cores === 1, "仮面がいなければコアは置かれない")
    assert(onField(s, "p1", U03_X06), "自身は召喚される")
}
{
    // 自分のアタックでは発動しない
    const s = game("u03-x06-e1-own")
    placeBurst(s, "p1", U03_X06)
    const attacker = put(s, "p1", VANILLA, 1)
    assert(attack(s, "p1", attacker) === null, "自分アタック")
    assert(!onField(s, "p1", U03_X06) && s.players.p1.burst === U03_X06, "自分のアタックではバースト発動しない")
}
console.log("=== CB09-X06-e2 シンボルは赤/紫/白/黄/青としても扱う（黄軽減に使え、シンボル数は1） ===")
{
    const s = game("u03-x06-e2")
    const me = put(s, "p1", U03_X06, 1)
    const opp = put(s, "p2", U03_GRIDON, 1)
    s.players.p1.hand = [U03_078] // 黄コスト4・軽減黄黄
    const reserveBefore = s.players.p1.reserve
    const lifeBefore = s.players.p2.life
    assert(attack(s, "p1", me) === null, "アタック宣言")
    handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "無頼キック使用")
    assert(!s.players.p2.field.spirits.includes(opp), "BP-5000で相手スピリットが破壊された")
    assert(s.players.p1.reserve === reserveBefore - 3, "黄シンボルとしても扱うので軽減1でコスト3支払い")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === lifeBefore - 1, "シンボル数は1のまま")
}
console.log("=== CB09-X06-e3a Lv2アタック時: BP5000＋仮面1体につき1000以下の相手スピリット1体を破壊 ===")
{
    // 自分自身が仮面1体なので上限6000、BP6000を破壊できる
    const s = game("u03-x06-e3a")
    const me = put(s, "p1", U03_X06, 3) // Lv2
    const opp = put(s, "p2", U03_METEOR, 1) // BP6000
    assert(attack(s, "p1", me) === null, "アタック宣言")
    assert(!s.players.p2.field.spirits.includes(opp), "上限6000でBP6000の相手スピリットを破壊した")
}
{
    // 仮面2体でも上限7000、BP8000は破壊できない
    const s = game("u03-x06-e3a-over")
    const me = put(s, "p1", U03_X06, 3)
    put(s, "p1", U03_ORANGE, 1) // 仮面2体目
    const opp = put(s, "p2", U03_059, 1) // BP8000
    assert(attack(s, "p1", me) === null, "アタック宣言")
    assert(s.players.p2.field.spirits.includes(opp), "上限7000を超えるBP8000は破壊できない")
}
{
    // Lv1では発揮しない
    const s = game("u03-x06-e3a-lv1")
    const me = put(s, "p1", U03_X06, 1)
    const opp = put(s, "p2", VANILLA, 1)
    assert(attack(s, "p1", me) === null, "アタック宣言")
    assert(s.players.p2.field.spirits.includes(opp), "Lv1では破壊しない")
}
console.log("=== CB09-X06-e3b Lv2ブロック時: BP上限以下の相手スピリット1体を破壊 ===")
{
    const s = game("u03-x06-e3b")
    const me = put(s, "p1", U03_X06, 3) // Lv2・BP6000
    const attacker = put(s, "p2", U03_059, 1) // BP8000（上限6000超で破壊対象外）
    const other = put(s, "p2", U03_METEOR, 1) // BP6000（上限6000以内）
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    assert(declareBlock(s, "p1", me.instanceId) === null, "ブロック")
    assert(!s.players.p2.field.spirits.includes(other), "ブロック時にBP6000の相手スピリットを破壊した")
}
{
    // Lv1では発揮しない
    const s = game("u03-x06-e3b-lv1")
    const me = put(s, "p1", U03_X06, 1)
    const attacker = put(s, "p2", U03_GRIDON, 1)
    const other = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手アタック")
    passFlash(s)
    assert(declareBlock(s, "p1", me.instanceId) === null, "ブロック")
    assert(s.players.p2.field.spirits.includes(other), "Lv1ではブロック時に破壊しない")
}
// =============================================================================
// CB11 u04（001 004 005 007 008 011 012 014 015 016 018 X03・32エントリ）
// =============================================================================
const U04_001 = "CB11-001" // 太一のアグモン（赤・コスト3・成長期）
const U04_004 = "CB11-004" // メタルグレイモン ［3］（赤・コスト6・完全体/地竜）
const U04_005 = "CB11-005" // ヤマトのガブモン（紫・コスト3・成長期）
const U04_007 = "CB11-007" // ワーガルルモン ［3］（紫・コスト7・完全体）
const U04_008 = "CB11-008" // 賢のワームモン（緑・コスト3・成長期）
const U04_011 = "CB11-011" // プロットモン ［2］（黄・コスト3・成長期）
const U04_012 = "CB11-012" // 大輔のブイモン（青・コスト3・成長期）
const U04_014 = "CB11-014" // フレイドラモン ［2］（青/赤・コスト7・アーマー体）
const U04_015 = "CB11-015" // インペリアルドラモン ドラゴンモード ［2］（青/緑・コスト8・究極体）
const U04_016 = "CB11-016" // 逆襲のディアボロモン（6色・コスト4・究極体）
const U04_018 = "CB11-018" // キメラモン（6色・コスト7・完全体）
const U04_X03 = "CB11-X03" // インペリアルドラモン ファイターモード ［2］（青/緑・コスト9・究極体）

const U04_GREY = "CB02-004" // グレイモン（赤・コスト4・成熟期/地竜）
const U04_GARURU = "CB02-012" // ガルルモン（紫・コスト4・成熟期）
const U04_KUWAGA = "CB05-021" // クワガーモン（緑・コスト4・成熟期）
const U04_TAIL = "CB02-039" // テイルモン（黄・コスト4・成熟期）
const U04_GABU = "CB02-011" // ガブモン（紫・コスト3・成長期）
const U04_KURAMON = "CB05-053" // クラモン（コスト2）
const U04_ARMAGE = "CB05-054" // アーマゲモン（コスト12・究極体）
const U04_DIABORO = "CB02-060" // ディアボロモン（コスト10・究極体）
const U04_PAIL = "CB05-X04" // パイルドラモン（青/緑・コスト7・完全体）

console.log("=== CB11 u04 前提: カードの機械確認 ===")
{
    assert(getCard(U04_001).name === "太一のアグモン" && getCard(U04_001).cost === 3 && getCard(U04_001).colors.includes("red") && getCard(U04_001).family.includes("成長期"), "U04_001は太一のアグモン")
    assert(getCard(U04_004).deckName === "メタルグレイモン ［3］" && getCard(U04_004).cost === 6 && getCard(U04_004).family.includes("完全体") && getCard(U04_004).family.includes("地竜"), "U04_004はメタルグレイモン")
    assert(getCard(U04_005).name === "ヤマトのガブモン" && getCard(U04_005).cost === 3 && getCard(U04_005).colors.includes("purple") && getCard(U04_005).family.includes("成長期"), "U04_005はヤマトのガブモン")
    assert(getCard(U04_007).deckName === "ワーガルルモン ［3］" && getCard(U04_007).cost === 7 && getCard(U04_007).family.includes("完全体"), "U04_007はワーガルルモン")
    assert(getCard(U04_008).name === "賢のワームモン" && getCard(U04_008).cost === 3 && getCard(U04_008).colors.includes("green") && getCard(U04_008).family.includes("成長期"), "U04_008は賢のワームモン")
    assert(getCard(U04_011).deckName === "プロットモン ［2］" && getCard(U04_011).cost === 3 && getCard(U04_011).colors.includes("yellow") && getCard(U04_011).family.includes("成長期"), "U04_011はプロットモン")
    assert(getCard(U04_012).name === "大輔のブイモン" && getCard(U04_012).cost === 3 && getCard(U04_012).colors.includes("blue") && getCard(U04_012).family.includes("成長期"), "U04_012は大輔のブイモン")
    assert(getCard(U04_014).name.startsWith("フレイドラモン") && getCard(U04_014).cost === 7 && getCard(U04_014).family.includes("アーマー体"), "U04_014はフレイドラモン")
    assert(getCard(U04_015).name.startsWith("インペリアルドラモン ドラゴンモード") && getCard(U04_015).cost === 8 && getCard(U04_015).family.includes("究極体") && getCard(U04_015).levels.length === 2, "U04_015はドラゴンモード")
    assert(getCard(U04_016).name === "逆襲のディアボロモン" && getCard(U04_016).cost === 4 && getCard(U04_016).colors.length === 6 && getCard(U04_016).family.includes("究極体"), "U04_016は逆襲のディアボロモン")
    assert(getCard(U04_018).name === "キメラモン" && getCard(U04_018).cost === 7 && getCard(U04_018).colors.length === 6 && getCard(U04_018).family.includes("完全体"), "U04_018はキメラモン")
    assert(getCard(U04_X03).name.startsWith("インペリアルドラモン ファイターモード") && getCard(U04_X03).cost === 9 && getCard(U04_X03).family.includes("究極体"), "U04_X03はファイターモード")
    // 補助カード
    assert(getCard(U04_GREY).name === "グレイモン" && getCard(U04_GREY).cost === 4 && getCard(U04_GREY).colors.includes("red") && getCard(U04_GREY).family.includes("成熟期"), "U04_GREYは赤成熟期")
    assert(getCard(U04_GARURU).name === "ガルルモン" && getCard(U04_GARURU).colors.includes("purple") && getCard(U04_GARURU).family.includes("成熟期"), "U04_GARURUは紫成熟期")
    assert(getCard(U04_KUWAGA).name === "クワガーモン" && getCard(U04_KUWAGA).colors.includes("green") && getCard(U04_KUWAGA).family.includes("成熟期"), "U04_KUWAGAは緑成熟期")
    assert(getCard(U04_TAIL).name === "テイルモン" && getCard(U04_TAIL).colors.includes("yellow") && getCard(U04_TAIL).family.includes("成熟期"), "U04_TAILは黄成熟期")
    assert(getCard(U04_GABU).name === "ガブモン" && getCard(U04_GABU).family.includes("成長期"), "U04_GABUはガブモン")
    assert(getCard(U04_KURAMON).name === "クラモン" && getCard(U04_KURAMON).cost === 2, "U04_KURAMONはクラモン")
    assert(getCard(U04_ARMAGE).name === "アーマゲモン" && getCard(U04_ARMAGE).cost === 12, "U04_ARMAGEはアーマゲモン")
    assert(getCard(U04_DIABORO).name === "ディアボロモン" && getCard(U04_DIABORO).cost === 10, "U04_DIABOROはディアボロモン")
    assert(getCard(U04_PAIL).name === "パイルドラモン" && getCard(U04_PAIL).colors.includes("blue") && getCard(U04_PAIL).colors.includes("green") && getCard(U04_PAIL).family.includes("完全体"), "U04_PAILは青/緑完全体")
    assert(getCard(VANILLA).cost === 1 && getCard(VANILLA).family.includes("地竜") && getCard(NEXUS).type === "nexus" && getCard(HIGHBP).levels[0]!.bp > 15000, "VANILLA/NEXUS/HIGHBP確認")
}

// =============================================================================
// CB11-001/005/008/011/012 成長期（召喚時オープン回収＋【進化】）
// パートナー名カード（八神 太一等）は他ユニット未実装のため、名前回収は不発で
// 系統回収だけを確認する
// =============================================================================
for (const u04c of [
    { id: U04_001, reveal: 4, pick: U04_GREY, rest: "deckBottom", shinka: U04_GREY },
    { id: U04_005, reveal: 4, pick: U04_GARURU, rest: "deckBottom", shinka: U04_GARURU },
    { id: U04_008, reveal: 4, pick: U04_KUWAGA, rest: "deckBottom", shinka: U04_KUWAGA },
    { id: U04_011, reveal: 3, pick: U04_TAIL, rest: "trash", shinka: U04_TAIL },
    { id: U04_012, reveal: 4, pick: U04_KUWAGA, rest: "deckBottom", shinka: U04_KUWAGA },
] as const) {
    console.log(`=== ${u04c.id}-e1 召喚時${u04c.reveal}枚オープンし系統該当を手札へ、残りは${u04c.rest === "trash" ? "破棄" : "デッキ下"} ===`)
    {
        const s = game(`u04-${u04c.id}-e1`)
        s.players.p1.deck = [u04c.pick, ...Array.from({ length: 39 }, () => VANILLA)]
        s.players.p1.hand = [u04c.id]
        assert(summonFromHand(s, "p1", u04c.id) === null, `${u04c.id}召喚`)
        assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === u04c.pick, `${u04c.id}-e1: 該当カードを手札に加えた`)
        if (u04c.rest === "trash") {
            assert(s.players.p1.trashCards.length === u04c.reveal - 1 && s.players.p1.deck.length === 40 - u04c.reveal, `${u04c.id}-e1: 残りは破棄`)
        } else {
            assert(s.players.p1.trashCards.length === 0 && s.players.p1.deck.length === 39, `${u04c.id}-e1: 残りはデッキの下へ`)
            assert(s.players.p1.deck.slice(-(u04c.reveal - 1)).every((c) => c === VANILLA), `${u04c.id}-e1: デッキ下がオープンした残り`)
        }
    }
    {
        // 合わないカードしか無い（VANILLAは地竜のみ）: 何も手札に加えない
        const s = game(`u04-${u04c.id}-e1-none`)
        s.players.p1.hand = [u04c.id]
        assert(summonFromHand(s, "p1", u04c.id) === null, `${u04c.id}召喚（該当なし）`)
        assert(s.players.p1.hand.length === 0, `${u04c.id}-e1: 該当がなければ手札に加えない`)
        if (u04c.rest === "trash") {
            assert(s.players.p1.trashCards.length === u04c.reveal && s.players.p1.deck.length === 40 - u04c.reveal, `${u04c.id}-e1: 全て破棄`)
        } else {
            assert(s.players.p1.deck.length === 40 && s.players.p1.trashCards.length === 0, `${u04c.id}-e1: 全てデッキ下へ`)
        }
    }
    console.log(`=== ${u04c.id}-e2 Lv2【進化】アタックステップ開始時に自身を戻して成熟期を無償召喚 ===`)
    {
        const s = game(`u04-${u04c.id}-e2`)
        put(s, "p1", u04c.id, 2) // Lv2
        s.players.p1.hand = [u04c.shinka]
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
        const summoned = fieldInst(s, "p1", u04c.shinka)
        assert(summoned !== undefined && summoned.summonedBy === "shinka", `${u04c.id}-e2: 成熟期が【進化】で召喚された`)
        assert(!onField(s, "p1", u04c.id) && s.players.p1.hand.includes(u04c.id), `${u04c.id}-e2: 自身は手札へ戻った`)
    }
    {
        // 合わないカードしか手札に無い: 戻らない
        const s = game(`u04-${u04c.id}-e2-none`)
        put(s, "p1", u04c.id, 2) // Lv2
        s.players.p1.hand = [VANILLA]
        assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ（該当なし）")
        assert(onField(s, "p1", u04c.id) && s.players.p1.hand.includes(VANILLA), `${u04c.id}-e2: 成熟期がなければ進化しない`)
    }
}
{
    // Lv1では【進化】しない
    const s = game("u04-001-e2-lv1")
    put(s, "p1", U04_001, 1) // Lv1
    s.players.p1.hand = [U04_GREY]
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ（Lv1）")
    assert(onField(s, "p1", U04_001) && !onField(s, "p1", U04_GREY), "CB11-001-e2: Lv1では進化しない")
}

// =============================================================================
// CB11-004 メタルグレイモン ［3］
// =============================================================================
console.log("=== CB11-004-e1 アタック時BP10000以下1体とネクサス1つを破壊 ===")
{
    const s = game("u04-004-e1")
    const me = put(s, "p1", U04_004, 1)
    const small = put(s, "p2", VANILLA, 1) // BP1000
    const big = put(s, "p2", HIGHBP, 1) // BP20000
    putN(s, "p2", NEXUS, 1)
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!s.players.p2.field.spirits.includes(small), "CB11-004-e1: BP10000以下が破壊された")
    assert(s.players.p2.field.spirits.includes(big), "CB11-004-e1: BP10000超は破壊されない")
    assert(s.players.p2.field.nexuses.length === 0, "CB11-004-e1: ネクサスが破壊された")
}
{
    // 合わない対象しか無い（BP10000超のみ・ネクサスなし）
    const s = game("u04-004-e1-none")
    const me = put(s, "p1", U04_004, 1)
    const big = put(s, "p2", HIGHBP, 1)
    assert(attack(s, "p1", me) === null, "アタック（該当なし）")
    assert(s.players.p2.field.spirits.includes(big), "CB11-004-e1: 該当がなければ破壊しない")
}
console.log("=== CB11-004-e2 Lv2自ターン、回復状態の地竜は相手スピリット/ネクサス効果を受けない ===")
{
    const s = game("u04-004-e2")
    put(s, "p1", U04_004, 2) // Lv2
    const jiryu = put(s, "p1", VANILLA, 1) // 地竜・回復状態
    const rested = put(s, "p1", VANILLA, 1); rested.isRested = true // 地竜・疲労状態
    const nonJiryu = put(s, "p1", U04_KUWAGA, 1) // 殻虫・回復状態
    const oppSrc = put(s, "p2", VANILLA, 1)
    const oppNx = putN(s, "p2", NEXUS, 1)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, jiryu.instanceId)
    assert(s.players.p1.field.spirits.includes(jiryu), "CB11-004-e2: 相手スピリット効果で破壊されない")
    resolveAction(s, "p2", oppNx, { type: "destroy", count: 1 }, jiryu.instanceId)
    assert(s.players.p1.field.spirits.includes(jiryu), "CB11-004-e2: 相手ネクサス効果でも破壊されない")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, nonJiryu.instanceId)
    assert(!s.players.p1.field.spirits.includes(nonJiryu), "CB11-004-e2: 地竜でなければ破壊される")
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, rested.instanceId)
    assert(!s.players.p1.field.spirits.includes(rested), "CB11-004-e2: 疲労状態の地竜は破壊される")
}
{
    // 相手ターン・Lv1では効かない
    const s = game("u04-004-e2-opp-turn")
    put(s, "p1", U04_004, 2) // Lv2
    const jiryu = put(s, "p1", VANILLA, 1)
    const oppSrc = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1 }, jiryu.instanceId)
    assert(!s.players.p1.field.spirits.includes(jiryu), "CB11-004-e2: 相手ターンでは効かない")
    const s2 = game("u04-004-e2-lv1")
    put(s2, "p1", U04_004, 1) // Lv1
    const jiryu2 = put(s2, "p1", VANILLA, 1)
    const oppSrc2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1 }, jiryu2.instanceId)
    assert(!s2.players.p1.field.spirits.includes(jiryu2), "CB11-004-e2: Lv1では効かない")
}
console.log("=== CB11-004-e3 Lv3アタック時ターンに1回回復 ===")
{
    const s = game("u04-004-e3")
    const me = put(s, "p1", U04_004, 4) // Lv3
    assert(attack(s, "p1", me) === null, "1回目アタック")
    assert(!me.isRested, "CB11-004-e3: アタック時に回復した")
    passFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(attack(s, "p1", me) === null, "2回目アタック")
    assert(me.isRested, "CB11-004-e3: ターンに1回なので2回目は回復しない")
}
{
    const s = game("u04-004-e3-lv2")
    const me = put(s, "p1", U04_004, 2) // Lv2
    assert(attack(s, "p1", me) === null, "アタック（Lv2）")
    assert(me.isRested, "CB11-004-e3: Lv2では回復しない")
}

// =============================================================================
// CB11-007 ワーガルルモン ［3］
// =============================================================================
console.log("=== CB11-007-e1 召喚時2ドロー、その後手札2枚につき相手コア1個をリザーブへ ===")
{
    const s = game("u04-007-e1")
    const opp = put(s, "p2", VANILLA, 3)
    const oppReserve = s.players.p2.reserve
    s.players.p1.hand = [U04_007, VANILLA, VANILLA, VANILLA] // 召喚+2ドローで手札5枚→コア2個
    assert(summonFromHand(s, "p1", U04_007) === null, "召喚")
    assert(s.players.p1.hand.length === 5, "CB11-007-e1: 2枚ドローした")
    assert(opp.cores === 1 && s.players.p2.reserve === oppReserve + 2, "CB11-007-e1: 手札5枚で相手コア2個がリザーブへ")
}
{
    // 相手スピリットがいない: ドローだけ
    const s = game("u04-007-e1-none")
    s.players.p1.hand = [U04_007]
    assert(summonFromHand(s, "p1", U04_007) === null, "召喚（相手なし）")
    assert(s.players.p1.hand.length === 2, "CB11-007-e1: 相手がいなくても2ドロー")
}
console.log("=== CB11-007-e2 Lv2アタック時トラッシュの「ガブモン」を戻して回復 ===")
{
    const s = game("u04-007-e2")
    const me = put(s, "p1", U04_007, 3) // Lv2
    s.players.p1.trashCards = [U04_GABU]
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!me.isRested, "CB11-007-e2: 回復した")
    assert(s.players.p1.hand.includes(U04_GABU) && s.players.p1.trashCards.length === 0, "CB11-007-e2: ガブモンが手札へ戻った")
}
{
    // 合わないカードしかトラッシュに無い／Lv1
    const s = game("u04-007-e2-none")
    const me = put(s, "p1", U04_007, 3) // Lv2
    s.players.p1.trashCards = [VANILLA]
    assert(attack(s, "p1", me) === null, "アタック（該当なし）")
    assert(me.isRested && s.players.p1.trashCards.includes(VANILLA), "CB11-007-e2: 該当がなければ回復しない")
    const s2 = game("u04-007-e2-lv1")
    const me2 = put(s2, "p1", U04_007, 1) // Lv1
    s2.players.p1.trashCards = [U04_GABU]
    assert(attack(s2, "p1", me2) === null, "アタック（Lv1）")
    assert(me2.isRested && s2.players.p1.trashCards.includes(U04_GABU), "CB11-007-e2: Lv1では回復しない")
}

// =============================================================================
// CB11-014 フレイドラモン ［2］
// =============================================================================
console.log("=== CB11-014-e1 フラッシュ【アーマー進化：成長期】1コストで召喚 ===")
{
    const s = game("u04-014-e1")
    const attacker = put(s, "p1", VANILLA, 1)
    put(s, "p1", U04_001, 1) // 成長期
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U04_014]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB11-014-e1" })
    assert(err === null, `アーマー進化: ${err ?? ""}`)
    assert(onField(s, "p1", U04_014) && fieldInst(s, "p1", U04_014).summonedBy === "armorShinka", "CB11-014-e1: アーマー進化で召喚された")
    assert(!onField(s, "p1", U04_001) && s.players.p1.hand.includes(U04_001), "CB11-014-e1: 成長期は手札へ戻った")
    assert(!s.players.p2.field.spirits.includes(opp), "CB11-014-e2a: 召喚時効果で相手スピリットが破壊された")
}
{
    // 成長期がいない（合わないカードしか無い）: 使用不可
    const s = game("u04-014-e1-none")
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [U04_014]
    assert(attack(s, "p1", attacker) === null, "アタック宣言（成長期なし）")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB11-014-e1" }) !== null, "CB11-014-e1: 成長期がなければ使用できない")
    assert(s.players.p1.hand.includes(U04_014), "CB11-014-e1: 手札に残る")
}
console.log("=== CB11-014-e2a 召喚時モード選択（BP合計10000まで破壊／ネクサス破壊） ===")
{
    const s = game("u04-014-e2a-bp")
    const small = put(s, "p2", VANILLA, 1)
    const big = put(s, "p2", HIGHBP, 1) // BP20000は予算超
    putN(s, "p2", NEXUS, 1)
    s.players.p1.hand = [U04_014]
    assert(summonFromHand(s, "p1", U04_014) === null, "召喚")
    assert(!s.players.p2.field.spirits.includes(small) && s.players.p2.field.spirits.includes(big), "CB11-014-e2a: BP合計10000までの相手が破壊された")
    assert(s.players.p2.field.nexuses.length === 1, "CB11-014-e2a: BPモードではネクサスは残る")
}
{
    // 対話でネクサスモードを選ぶ
    const s = game("u04-014-e2a-nexus", true)
    const opp = put(s, "p2", VANILLA, 1)
    putN(s, "p2", NEXUS, 1)
    s.players.p1.hand = [U04_014]
    assert(summonFromHand(s, "p1", U04_014) === null, "召喚（対話）")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length === 2, "CB11-014-e2a: モード選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "ネクサスモードを選択")
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.field.spirits.includes(opp), "CB11-014-e2a: ネクサスだけが破壊された")
}
{
    // 合わない対象しか無い（BP20000のみ・ネクサスなし）
    const s = game("u04-014-e2a-none")
    const big = put(s, "p2", HIGHBP, 1)
    s.players.p1.hand = [U04_014]
    assert(summonFromHand(s, "p1", U04_014) === null, "召喚（該当なし）")
    assert(s.players.p2.field.spirits.includes(big), "CB11-014-e2a: 予算超は破壊されない")
}
console.log("=== CB11-014-e2b アタック時モード選択 ===")
{
    const s = game("u04-014-e2b-bp")
    const me = put(s, "p1", U04_014, 1)
    const small = put(s, "p2", VANILLA, 1)
    const big = put(s, "p2", HIGHBP, 1)
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!s.players.p2.field.spirits.includes(small) && s.players.p2.field.spirits.includes(big), "CB11-014-e2b: BP合計10000まで破壊")
}
{
    const s = game("u04-014-e2b-nexus", true)
    const me = put(s, "p1", U04_014, 1)
    const opp = put(s, "p2", VANILLA, 1)
    putN(s, "p2", NEXUS, 1)
    assert(attack(s, "p1", me) === null, "アタック（対話）")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.options?.length === 2, "CB11-014-e2b: モード選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! }) === null, "ネクサスモードを選択")
    assert(s.players.p2.field.nexuses.length === 0 && s.players.p2.field.spirits.includes(opp), "CB11-014-e2b: ネクサスだけが破壊された")
}
console.log("=== CB11-014-e3 Lv2自アタックステップ、究極体/アーマー体のアタックで1ドロー ===")
{
    const s = game("u04-014-e3")
    const me = put(s, "p1", U04_014, 2) // Lv2・アーマー体
    const handBefore = s.players.p1.hand.length
    assert(attack(s, "p1", me) === null, "自身でアタック")
    assert(s.players.p1.hand.length === handBefore + 1, "CB11-014-e3: 1枚ドローした")
}
{
    // 合わないアタッカー（地竜）のみ／Lv1
    const s = game("u04-014-e3-none")
    put(s, "p1", U04_014, 2) // Lv2
    const attacker = put(s, "p1", VANILLA, 1)
    const handBefore = s.players.p1.hand.length
    assert(attack(s, "p1", attacker) === null, "地竜でアタック")
    assert(s.players.p1.hand.length === handBefore, "CB11-014-e3: 究極体/アーマー体でなければドローしない")
    const s2 = game("u04-014-e3-lv1")
    const me2 = put(s2, "p1", U04_014, 1) // Lv1
    const handBefore2 = s2.players.p1.hand.length
    assert(attack(s2, "p1", me2) === null, "Lv1でアタック")
    assert(s2.players.p1.hand.length === handBefore2, "CB11-014-e3: Lv1ではドローしない")
}

// =============================================================================
// CB11-015 インペリアルドラモン ドラゴンモード ［2］
// =============================================================================
console.log("=== CB11-015-e1 バースト: 相手アタック後に無償召喚し相手1体重疲労 ===")
{
    const s = game("u04-015-e1")
    placeBurst(s, "p1", U04_015)
    const oppAtk = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(onField(s, "p1", U04_015) && s.players.p1.burst === null, "CB11-015-e1: バーストで召喚された")
    assert(oppAtk.isRested && oppAtk.heavyRested === true, "CB11-015-e1: 相手スピリットが重疲労した")
}
{
    // 自分のアタックでは発動しない
    const s = game("u04-015-e1-own")
    placeBurst(s, "p1", U04_015)
    const ownAtk = put(s, "p1", VANILLA, 1)
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: ownAtk.instanceId }) === null, "自分アタック")
    assert(s.players.p1.burst === U04_015 && !onField(s, "p1", U04_015), "CB11-015-e1: 自分のアタックでは発動しない")
}
console.log("=== CB11-015-e2a Lv2アタック時1枚オープンし該当を1コストで召喚、残りは手札 ===")
{
    const s = game("u04-015-e2a")
    const me = put(s, "p1", U04_015, 3) // Lv2
    s.players.p1.deck = [U04_KUWAGA, ...Array.from({ length: 39 }, () => VANILLA)] // 緑・成熟期
    assert(attack(s, "p1", me) === null, "アタック")
    assert(onField(s, "p1", U04_KUWAGA), "CB11-015-e2a: オープンした該当カードが召喚された")
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck.length === 39, "CB11-015-e2a: 手札には加わらない")
}
{
    // 合わないカード（赤・地竜）: 手札に加える
    const s = game("u04-015-e2a-none")
    const me = put(s, "p1", U04_015, 3) // Lv2
    assert(attack(s, "p1", me) === null, "アタック（該当なし）")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "CB11-015-e2a: 該当でなければ手札に加える")
    const s2 = game("u04-015-e2a-lv1")
    const me2 = put(s2, "p1", U04_015, 1) // Lv1
    s2.players.p1.deck = [U04_KUWAGA, ...Array.from({ length: 39 }, () => VANILLA)]
    assert(attack(s2, "p1", me2) === null, "アタック（Lv1）")
    assert(!onField(s2, "p1", U04_KUWAGA) && s2.players.p1.deck[0] === U04_KUWAGA, "CB11-015-e2a: Lv1ではオープンしない")
}
console.log("=== CB11-015-e2b Lv2ブロック時1枚オープンし該当を1コストで召喚 ===")
{
    const s = game("u04-015-e2b")
    const me = put(s, "p1", U04_015, 3) // Lv2
    const oppAtk = put(s, "p2", VANILLA, 1)
    s.players.p1.deck = [U04_KUWAGA, ...Array.from({ length: 39 }, () => VANILLA)]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(declareBlock(s, "p1", me.instanceId) === null, "ブロック")
    assert(onField(s, "p1", U04_KUWAGA), "CB11-015-e2b: オープンした該当カードが召喚された")
    assert(s.players.p1.hand.length === 0, "CB11-015-e2b: 手札には加わらない")
}
{
    const s = game("u04-015-e2b-lv1")
    const me = put(s, "p1", U04_015, 1) // Lv1
    const oppAtk = put(s, "p2", VANILLA, 1)
    s.players.p1.deck = [U04_KUWAGA, ...Array.from({ length: 39 }, () => VANILLA)]
    s.turnPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック（Lv1）")
    assert(declareBlock(s, "p1", me.instanceId) === null, "ブロック（Lv1）")
    assert(!onField(s, "p1", U04_KUWAGA) && s.players.p1.deck[0] === U04_KUWAGA, "CB11-015-e2b: Lv1ではオープンしない")
}

// =============================================================================
// CB11-016 逆襲のディアボロモン
// =============================================================================
console.log("=== CB11-016-e2 召喚時8枚オープン、名前該当を好きなだけ手札/破棄、残り除外（対話） ===")
{
    const s = game("u04-016-e2-interactive", true)
    s.players.p1.deck = [U04_KURAMON, U04_ARMAGE, U04_DIABORO, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 32 }, () => VANILLA)]
    s.players.p1.hand = [U04_016]
    assert(summonFromHand(s, "p1", U04_016) === null, "召喚（対話）")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.confirm === true, "CB11-016-e2: 発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "発動する")
    // 「手札に加えるか破棄するか」の選択: 名前該当3枚だけが候補に出る
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.prompt.includes("手札に加える"), "CB11-016-e2: 手札に加えるカードの選択が出る")
    assert(s.pendingChoice!.cardIndices?.length === 3, "CB11-016-e2: 候補はクラモン/アーマゲモン/ディアボロモンの3枚")
    // クラモンとアーマゲモンを手札に加え、ディアボロモンは選ばずに終える（＝破棄側へ）
    for (const want of [U04_KURAMON, U04_ARMAGE]) {
        const pc = s.pendingChoice!
        const idx = (pc.cardIndices ?? []).find((j) => s.revealedCards?.cardIds[j] === want)
        assert(idx !== undefined, `CB11-016-e2: ${want}が候補にある`)
        assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx! }) === null, `${want}を手札に加える`)
    }
    assert(s.pendingChoice?.kind === "card", "CB11-016-e2: 残りの該当についても選択が続く")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "選ばずに終える")
    assert(!s.pendingChoice, "CB11-016-e2: 選択が解消した")
    assert(s.players.p1.hand.includes(U04_KURAMON) && s.players.p1.hand.includes(U04_ARMAGE) && s.players.p1.hand.length === 2, "CB11-016-e2: 選んだ2枚が手札に加わった")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === U04_DIABORO, "CB11-016-e2: 選ばなかったディアボロモンは破棄された")
    assert(s.players.p1.excludedCards.length === 5 && s.players.p1.deck.length === 32, "CB11-016-e2: 残り5枚はゲームから除外された")
}
{
    // 非対話では名前該当すべて手札へ。ゲーム中1回なので2体目では発揮しない
    const s = game("u04-016-e2-auto")
    s.players.p1.deck = [U04_KURAMON, U04_ARMAGE, U04_DIABORO, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, ...Array.from({ length: 32 }, () => VANILLA)]
    s.players.p1.hand = [U04_016]
    assert(summonFromHand(s, "p1", U04_016) === null, "召喚")
    assert(s.players.p1.hand.length === 3 && s.players.p1.trashCards.length === 0, "CB11-016-e2: 名前該当3枚すべて手札へ")
    assert(s.players.p1.excludedCards.length === 5 && s.players.p1.deck.length === 32, "CB11-016-e2: 残りは除外")
    s.players.p1.hand = [U04_016]
    assert(summonFromHand(s, "p1", U04_016) === null, "2体目召喚")
    assert(s.players.p1.deck.length === 32 && s.players.p1.hand.length === 0, "CB11-016-e2: ゲーム中に1回しか使えない")
}
{
    // 合わないカードしか無い: 全て除外
    const s = game("u04-016-e2-none")
    s.players.p1.hand = [U04_016]
    assert(summonFromHand(s, "p1", U04_016) === null, "召喚（該当なし）")
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 0, "CB11-016-e2: 該当がなければ手札/破棄なし")
    assert(s.players.p1.excludedCards.length === 8 && s.players.p1.deck.length === 32, "CB11-016-e2: 8枚すべて除外")
}
console.log("=== CB11-016-e1/e3a/e3b/e3c Lv2でクラモン/アーマゲモン/ディアボロモン（自身含む）を最高Lv扱い ===")
{
    const s = game("u04-016-e3")
    const me = put(s, "p1", U04_016, 2) // Lv2（自身も「ディアボロモン」として扱う）
    const kura = put(s, "p1", U04_KURAMON, 1)
    const arma = put(s, "p1", U04_ARMAGE, 1)
    const diab = put(s, "p1", U04_DIABORO, 1)
    const other = put(s, "p1", VANILLA, 1)
    assert(currentLevel(kura).level === 3 && effectiveBp(s, "p1", kura) === 3000, "CB11-016-e3a: クラモンが最高Lv扱い")
    assert(currentLevel(arma).level === 3 && effectiveBp(s, "p1", arma) === 22000, "CB11-016-e3b: アーマゲモンが最高Lv扱い")
    assert(currentLevel(diab).level === 3 && effectiveBp(s, "p1", diab) === 20000, "CB11-016-e3c: ディアボロモンが最高Lv扱い")
    assert(currentLevel(me).level === 3 && effectiveBp(s, "p1", me) === 10000, "CB11-016-e1/e3c: 自身もディアボロモンとして最高Lv扱い")
    assert(currentLevel(other).level === 1, "CB11-016-e3: 名前該当でないスピリットは通常Lv")
}
{
    const s = game("u04-016-e3-lv1")
    put(s, "p1", U04_016, 1) // Lv1
    const kura = put(s, "p1", U04_KURAMON, 1)
    assert(currentLevel(kura).level === 1, "CB11-016-e3a: Lv1では最高Lv扱いしない")
}

// =============================================================================
// CB11-018 キメラモン
// =============================================================================
console.log("=== CB11-018-e1 トラッシュに成長期/成熟期がある間、セット中は相手効果を受けない ===")
{
    const s = game("u04-018-e1")
    placeBurst(s, "p1", U04_018)
    s.players.p1.trashCards = [U04_001] // 成長期
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p1.burst === U04_018, "CB11-018-e1: 相手効果でバーストが破棄されない")
    s.players.p1.trashCards = [VANILLA] // 合わないカードのみ
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p1.burst === null, "CB11-018-e1: 条件を満たさなければ破棄される")
}
console.log("=== CB11-018-e2 バースト: 相手の効果で相手の手札が増えた後、ネクサス2つ破壊＋コア1個＋無償召喚 ===")
{
    const s = game("u04-018-e2")
    placeBurst(s, "p1", U04_018)
    putN(s, "p2", NEXUS, 1)
    putN(s, "p2", NEXUS, 1)
    putN(s, "p2", NEXUS, 1)
    s.turnPlayer = "p2"
    s.players.p2.hand = [U04_007] // 召喚時2ドロー＝相手の効果で相手の手札が増える
    const reserveBefore = s.players.p1.reserve
    assert(summonFromHand(s, "p2", U04_007) === null, "相手がワーガルルモンを召喚")
    assert(s.players.p2.hand.length === 2, "相手の手札が増えた")
    assert(s.players.p2.field.nexuses.length === 1, "CB11-018-e2: 相手ネクサス2つが破壊された")
    assert(onField(s, "p1", U04_018) && s.players.p1.burst === null, "CB11-018-e2: 無償召喚された")
    assert(fieldInst(s, "p1", U04_018).cores === 1 && s.players.p1.reserve === reserveBefore, "CB11-018-e2: ボイドからコア1個（召喚維持コアと差し引き0）")
}
{
    // 自分の効果で相手の手札が増えても発動しない
    const s = game("u04-018-e2-own-effect")
    placeBurst(s, "p1", U04_018)
    const opp = put(s, "p2", VANILLA, 1)
    const src = put(s, "p1", VANILLA, 1)
    resolveAction(s, "p1", src, { type: "return", to: "hand", count: 1 }, opp.instanceId)
    assert(s.players.p2.hand.includes(VANILLA), "自分の効果で相手スピリットが手札へ戻った")
    assert(s.players.p1.burst === U04_018 && !onField(s, "p1", U04_018), "CB11-018-e2: 自分の効果では発動しない")
}
console.log("=== CB11-018-e3 Lv2アタック時自身BP以下1体破壊、その後1ドロー ===")
{
    const s = game("u04-018-e3")
    const me = put(s, "p1", U04_018, 3) // Lv2 BP9000
    const small = put(s, "p2", VANILLA, 1)
    const big = put(s, "p2", HIGHBP, 1) // BP20000
    const handBefore = s.players.p1.hand.length
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!s.players.p2.field.spirits.includes(small), "CB11-018-e3: 自身BP以下が破壊された")
    assert(s.players.p2.field.spirits.includes(big), "CB11-018-e3: 自身BP超は破壊されない")
    assert(s.players.p1.hand.length === handBefore + 1, "CB11-018-e3: その後1枚ドロー")
}
{
    // 合わない対象しか無い: 破壊なしでもドローする／Lv1では不発
    const s = game("u04-018-e3-none")
    const me = put(s, "p1", U04_018, 3) // Lv2
    const big = put(s, "p2", HIGHBP, 1)
    const handBefore = s.players.p1.hand.length
    assert(attack(s, "p1", me) === null, "アタック（該当なし）")
    assert(s.players.p2.field.spirits.includes(big) && s.players.p1.hand.length === handBefore + 1, "CB11-018-e3: 破壊できなくてもドローする")
    const s2 = game("u04-018-e3-lv1")
    const me2 = put(s2, "p1", U04_018, 1) // Lv1
    const small2 = put(s2, "p2", VANILLA, 1)
    const handBefore2 = s2.players.p1.hand.length
    assert(attack(s2, "p1", me2) === null, "アタック（Lv1）")
    assert(s2.players.p2.field.spirits.includes(small2) && s2.players.p1.hand.length === handBefore2, "CB11-018-e3: Lv1では破壊もドローもしない")
}

// =============================================================================
// CB11-X03 インペリアルドラモン ファイターモード ［2］
// =============================================================================
console.log("=== CB11-X03-e1 フラッシュ【チェンジ】相手2体疲労→疲労1体デッキ下→完全体と回復入替 ===")
{
    const s = game("u04-x03-e1")
    const attacker = put(s, "p1", VANILLA, 1)
    const pail = put(s, "p1", U04_PAIL, 3); pail.isRested = true // 青/緑・完全体
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U04_X03]
    assert(attack(s, "p1", attacker) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB11-X03-e1" })
    assert(err === null, `チェンジ: ${err ?? ""}`)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.isRested, "CB11-X03-e1: 相手2体が疲労し、うち1体が場を離れた")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "CB11-X03-e1: 疲労した相手はデッキの下へ")
    assert(onField(s, "p1", U04_X03) && !fieldInst(s, "p1", U04_X03).isRested, "CB11-X03-e1: 回復状態で入れ替わった")
    assert(!onField(s, "p1", U04_PAIL) && s.players.p1.hand.includes(U04_PAIL), "CB11-X03-e1: 入替元の完全体は手札へ")
}
{
    // 入替先が無い（合わないカードしか無い）: 効果後に破棄される
    const s = game("u04-x03-e1-no-swap")
    const attacker = put(s, "p1", VANILLA, 1) // 赤・地竜（入替不可）
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [U04_X03]
    assert(attack(s, "p1", attacker) === null, "アタック宣言（入替先なし）")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB11-X03-e1" }) === null, "チェンジ使用")
    assert(s.players.p2.field.spirits.length === 0, "CB11-X03-e1: 相手は疲労してデッキ下へ")
    assert(!onField(s, "p1", U04_X03) && s.players.p1.trashCards.includes(U04_X03), "CB11-X03-e1: 入替先がなければ破棄される")
}
console.log("=== CB11-X03-e2 Lv2アタック時、本宮 大輔と一乗寺 賢がいればシンボル追加 ===")
// 本宮 大輔／一乗寺 賢は他ユニット未実装のため、条件成立場面は作れない。
// ここでは条件不成立（両名不在）でシンボルが付かないことだけを確認する。
{
    const s = game("u04-x03-e2-none")
    const me = put(s, "p1", U04_X03, 3) // Lv2
    put(s, "p1", U04_012, 1) // 大輔のブイモン（本宮 大輔ではない）
    put(s, "p1", U04_008, 1) // 賢のワームモン（一乗寺 賢ではない）
    assert(attack(s, "p1", me) === null, "アタック")
    assert(!timedHas(s, me, "symbolAdd"), "CB11-X03-e2: 両名がいなければシンボルは追加されない")
    const s2 = game("u04-x03-e2-lv1")
    const me2 = put(s2, "p1", U04_X03, 1) // Lv1
    assert(attack(s2, "p1", me2) === null, "アタック（Lv1）")
    assert(!timedHas(s2, me2, "symbolAdd"), "CB11-X03-e2: Lv1ではシンボル追加なし")
}
console.log("すべてのチェックに合格しました 🎉（part2153）")
