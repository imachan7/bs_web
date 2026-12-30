// smoke パート1862（BS40 u15a：BS40-001・002・027・082・083・086・RV003・RV005）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolColors } from "../../shared/rules/symbols"

const DINO = "BS40-001" // ディノラゴン（赤・コスト1・バニラ）
const YUPAL = "BS40-002" // ユーパルランス（赤・コスト2）
const WOOD = "BS40-027" // 勇輝の賢者オールドウッドバッカー（緑・コスト4・輝属）
const RUNE = "BS40-082" // ルーンサモン（紫・マジック・コスト4）
const DESIRE = "BS40-083" // ディザイアレイ（紫・マジック・コスト5）
const HEAL = "BS40-086" // ヒーリングダンス（緑・マジック・コスト5）
const CYCLO = "BS40-RV003" // サイクロ・ワインダー（紫・コスト5・妖蛇）
const ANT = "BS40-RV005" // 兵隊アントマン（緑・コスト3・殻人）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VIPER = "BS01-038" // スケル・バイパー（紫・コスト4・妖蛇・召喚時1ドロー）
const OWL = "BS01-059" // シダフクロウ（緑・コスト3・爪鳥）
const KIZOKU = "BS40-003" // 勇輝ヒートホーンドラゴン（赤・コスト3・輝属）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DINO).name === "ディノラゴン" && getCard(DINO).type === "spirit", "BS40-001")
    assert(getCard(YUPAL).name === "ユーパルランス" && getCard(YUPAL).type === "spirit", "BS40-002")
    assert(getCard(WOOD).name === "勇輝の賢者オールドウッドバッカー" && getCard(WOOD).type === "spirit", "BS40-027")
    assert(getCard(RUNE).name === "ルーンサモン" && getCard(RUNE).type === "magic", "BS40-082")
    assert(getCard(DESIRE).name === "ディザイアレイ" && getCard(DESIRE).type === "magic", "BS40-083")
    assert(getCard(HEAL).name === "ヒーリングダンス" && getCard(HEAL).type === "magic", "BS40-086")
    assert(getCard(CYCLO).name === "サイクロ・ワインダー" && getCard(CYCLO).type === "spirit", "BS40-RV003")
    assert(getCard(ANT).name === "兵隊アントマン" && getCard(ANT).type === "spirit", "BS40-RV005")
    assert(getCard(VIPER).name === "スケル・バイパー" && getCard(VIPER).family.includes("妖蛇"), "BS01-038")
    assert(getCard(OWL).name === "シダフクロウ" && getCard(OWL).family.includes("爪鳥"), "BS01-059")
    assert(getCard(KIZOKU).name === "勇輝ヒートホーンドラゴン" && getCard(KIZOKU).family.includes("輝属"), "BS40-003")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "BS24-058")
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    if (soul) s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS40-002 ユーパルランス: ソウルコアでBP+4000 ===")
{
    const s = game("bs40-002")
    const sp = put(s, "p1", YUPAL, 1, true)
    assert(effectiveBp(s, "p1", sp) === 7000, "ソウルコアありでLv1 BP3000+4000=7000")
    s.players.p1.soulCore = { zone: "reserve" }
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", sp) === 3000, "ソウルコア無しでBP3000に戻る")
}

console.log("=== 2. BS40-027 勇輝の賢者オールドウッドバッカー: アタック時コアブ・輝石十二晶BP+ ===")
{
    const s = game("bs40-027-hit")
    const wood = put(s, "p1", WOOD, 2)
    const ally = put(s, "p1", KIZOKU, 1)
    assert(effectiveBp(s, "p1", wood) === 5000, "輝石十二晶がいないのでLv2 BP5000のまま")
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: wood.instanceId })
    assert(wood.cores === 3 && ally.cores === 2, "自身と他の輝属スピリット1体にボイドから1個ずつ置かれる")

    const s2 = game("bs40-027-alone")
    const wood2 = put(s2, "p1", WOOD, 1)
    const other = put(s2, "p1", VANILLA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: wood2.instanceId })
    assert(wood2.cores === 2 && other.cores === 1, "他に輝属がいなければ自身だけに1個置かれる")
}

console.log("=== 3. BS40-082 ルーンサモン: トラッシュから妖蛇を有償召喚（召喚時不発） ===")
{
    const s = game("bs40-082-hit")
    s.players.p1.hand = [RUNE]
    s.players.p1.trashCards = [VIPER]
    const deckBefore = s.players.p1.deck.length
    const reserveBefore = s.players.p1.reserve
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === VIPER), "トラッシュの妖蛇スピリットが召喚される")
    assert(s.players.p1.deck.length === deckBefore, "召喚時効果（1ドロー）は発揮されない")
    assert(s.players.p1.reserve < reserveBefore - 4, "マジックのコストに加えて召喚コストも支払われる")

    const s2 = game("bs40-082-no-target")
    s2.players.p1.hand = [RUNE]
    s2.players.p1.trashCards = [VANILLA]
    handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s2.players.p1.hand.includes(RUNE), "トラッシュに妖蛇がいなければ使用できない")
}

console.log("=== 4. BS40-083 ディザイアレイ: 紫破壊後バースト（相手選択3個トラッシュ）＆フラッシュ1個トラッシュ ===")
{
    const s = game("bs40-083-burst-purple")
    const ownPurple = put(s, "p1", VIPER, 1)
    const oppUlt = put(s, "p2", ULT, 4)
    placeBurst(s, "p1", DESIRE)
    const oppTrashBefore = s.players.p2.trashCores
    destroySpirit(s, "p1", ownPurple.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
    assert(s.players.p2.trashCores >= oppTrashBefore + 3 && oppUlt.cores <= 1, "紫スピリット破壊後のバーストで相手アルティメットからコア3個がトラッシュへ")

    const s2 = game("bs40-083-burst-red")
    const ownRed = put(s2, "p1", VANILLA, 1)
    const oppUlt2 = put(s2, "p2", ULT, 4)
    s2.players.p1.reserve = 0
    placeBurst(s2, "p1", DESIRE)
    destroySpirit(s2, "p1", ownRed.instanceId, "destroy", { sourceType: "magic", sourcePid: "p2" })
    assert(oppUlt2.cores === 4, "紫以外の破壊ではバースト効果のコア3個トラッシュは不発")

    const s3 = game("bs40-083-flash")
    const oppUlt3 = put(s3, "p2", ULT, 2)
    s3.players.p1.hand = [DESIRE]
    const oppTrash3 = s3.players.p2.trashCores
    handleAction(s3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(oppUlt3.cores === 1 && s3.players.p2.trashCores === oppTrash3 + 1, "フラッシュ効果で相手アルティメットのコア1個を相手トラッシュに置く")
}

console.log("=== 5. BS40-086 ヒーリングダンス: 爪鳥2体回復 ===")
{
    const s = game("bs40-086")
    const owl1 = put(s, "p1", OWL, 1)
    const owl2 = put(s, "p1", OWL, 1)
    const other = put(s, "p1", VANILLA, 1)
    owl1.isRested = true
    owl2.isRested = true
    other.isRested = true
    s.players.p1.hand = [HEAL]
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!owl1.isRested && !owl2.isRested && other.isRested, "系統：爪鳥の自分のスピリット2体だけ回復する")
}

console.log("=== 6. BS40-RV003 サイクロ・ワインダー: コア1個リザーブ＆Lv2手札破棄で紫シンボル+1 ===")
{
    const s = game("bs40-rv003-lv2")
    const cyclo = put(s, "p1", CYCLO, 3)
    const oppSp = put(s, "p2", VANILLA, 2)
    const oppUlt = put(s, "p2", ULT, 2)
    s.players.p1.hand = [VANILLA]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: cyclo.instanceId })
    assert(oppSp.cores === 1 && oppUlt.cores === 2, "相手スピリットから1個リザーブ（アルティメットは対象外）")
    assert(s.players.p1.hand.length === 0, "Lv2アタック時で手札1枚を破棄")
    assert(instanceSymbolColors(cyclo).filter((c) => c === "purple").length === 2, "バトル中、紫シンボルが1つ追加されて2つになる")

    const s2 = game("bs40-rv003-nohand")
    const cyclo2 = put(s2, "p1", CYCLO, 3)
    s2.players.p1.hand = []
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: cyclo2.instanceId })
    assert(instanceSymbolColors(cyclo2).filter((c) => c === "purple").length === 1, "手札0枚なら破棄できず紫シンボル追加は不発")
}

console.log("=== 7. BS40-RV005 兵隊アントマン: アントマン無償召喚＆連鎖[赤]1ドロー ===")
{
    const s = game("bs40-rv005-hit")
    const ant = put(s, "p1", ANT, 1)
    put(s, "p1", VANILLA, 1) // 赤シンボル
    s.players.p1.hand = [ANT]
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ant.instanceId })
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === ANT).length === 2, "手札のアントマンを無償召喚する")
    assert(s.players.p1.deck.length === deckBefore - 1, "赤シンボルがあるので連鎖で1ドロー")

    const s2 = game("bs40-rv005-no-red")
    const ant2 = put(s2, "p1", ANT, 1)
    s2.players.p1.hand = [ANT]
    const deckBefore2 = s2.players.p1.deck.length
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ant2.instanceId })
    assert(s2.players.p1.field.spirits.filter((sp) => sp.cardId === ANT).length === 2, "赤シンボルが無くてもアントマン召喚はできる")
    assert(s2.players.p1.deck.length === deckBefore2, "赤シンボルが無いので連鎖の1ドローは不発")
}

console.log("すべてのチェックに合格しました 🎉（part1862）")
