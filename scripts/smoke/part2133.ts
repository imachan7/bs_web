// smoke パート2133（超煌臨編 S10：手札・トラッシュからの誘発召喚の出来事5つと7枚。issue #2309）
// opponentBattlerAttacked（BS49-013・BS49-060・BS51-021）／ownLifeLost（BS49-076）／
// ownSpiritDestroyed の reviveOneDestroyedOwn（BS49-038）／ownBurstDiscardedByOpponent（BS50-011）／
// opponentSummonedWithoutPaying（BS51-055。Q8053・Q8093・Q8094・Q8095）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireFieldEventTriggers,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const SENZAN = "BS49-013" // サンダー・Z・センザン（赤・スピリット・コスト7）
const GANZOUM = "BS49-038" // 重殻騎士ガンゾウム（緑/白・スピリット・コスト8）
const AMENOMITSUKUBI = "BS49-060" // アメノミツクビ（青・スピリット・コスト3）
const NECHERIEL = "BS49-076" // エジットの天使ネチェリエル（黄・アルティメット・コスト6）
const MAZAIN = "BS50-011" // 剣舞龍皇マ・ザイン -龍態-（赤・スピリット・コスト8）
const URAMUSASHI = "BS51-021" // 十式戦鬼・裏武蔵（紫・スピリット・コスト4）
const AMENOKOTOYANE = "BS51-055" // 天照機巧・第八位アメノコトヤネ（白・スピリット・コスト5）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・シンボル1）
const COST0 = "BS01-001" // ゴラドン（赤・コスト0・バニラ）
const COST2 = "BS01-005" // アイバーン（赤・コスト2・バニラ）
const COST2_DESTROY = "BS07-012" // プラズバット（コスト2・破壊時：相手スピリットのコア1個をリザーブへ）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const SYMBOL2 = "X001" // 神龍皇ジーク・カタストロフドラゴン（シンボル2つ）
const FUNSAI2 = "BS17-053" // 青玉の海竜シュトロドーム（シンボル2つ・【粉砕】）
const SHELL = "BS02-030" // 兵隊アントマン（緑・コスト3・系統：殻人）
const KIKOU = "BS31-037" // アシガルウォーリアー（白・コスト1・系統：機巧）
const BURYUU = "BS31-003" // ヒエンドラゴン（赤・コスト3・系統：武竜）
const DRAW_ON_SUMMON = "BS01-038" // スケル・バイパー（紫・コスト4・召喚時1ドロー）
const BURST_SPIRIT = "BS14-020" // 紫バースト（自分のライフ減少後、トラッシュに紫4枚以上で召喚）
const PURPLE = "BS01-031" // デス・ハーデス（紫・コスト3）
const YELLOW = "BS02-049" // ピヨン（黄・コスト0）

// 剣舞龍皇マ・ザイン -人態- は未収録のため、名前だけ同じテスト用カードを登録する
const MAZAIN_HUMAN = "TEST-S10-MAZAIN-HUMAN"
CARD_DB.set(MAZAIN_HUMAN, {
    ...getCard(VANILLA),
    cardId: MAZAIN_HUMAN,
    name: "剣舞龍皇マ・ザイン -人態-",
    effects: [],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SENZAN).name === "サンダー・Z・センザン" && getCard(SENZAN).type === "spirit", "SENZAN")
    assert(getCard(GANZOUM).name === "重殻騎士ガンゾウム" && getCard(GANZOUM).colors.length === 2, "GANZOUMは緑/白")
    assert(getCard(AMENOMITSUKUBI).name === "アメノミツクビ" && getCard(AMENOMITSUKUBI).cost === 3, "AMENOMITSUKUBI")
    assert(getCard(NECHERIEL).name === "エジットの天使ネチェリエル" && getCard(NECHERIEL).type === "ultimate", "NECHERIEL")
    assert(getCard(MAZAIN).name === "剣舞龍皇マ・ザイン -龍態-" && getCard(MAZAIN).type === "spirit", "MAZAIN")
    assert(getCard(URAMUSASHI).name === "十式戦鬼・裏武蔵" && getCard(URAMUSASHI).type === "spirit", "URAMUSASHI")
    assert(getCard(AMENOKOTOYANE).name === "天照機巧・第八位アメノコトヤネ" && getCard(AMENOKOTOYANE).type === "spirit", "AMENOKOTOYANE")
    assert(getCard(COST2).cost === 2 && getCard(COST0).cost === 0, "COST2/COST0")
    assert(getCard(ULTIMATE).type === "ultimate", "ULTIMATE")
    assert(getCard(SYMBOL2).symbol.length === 2, "SYMBOL2はシンボル2つ")
    assert(getCard(SHELL).family.includes("殻人"), "SHELLは殻人")
    assert(getCard(KIKOU).family.includes("機巧") && getCard(BURYUU).family.includes("武竜"), "KIKOU/BURYUU")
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
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    return [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((sp) => sp.cardId === cardId)
}

function drainChoices(s: GameState): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options?.[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        else if (ch.candidates[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        else break
    }
}

console.log("=== 1a. BS49-013: 相手アルティメットのアタックで4コスト払って召喚、召喚時破壊＋ライフガード ===")
{
    const s = game("s10-013a")
    const ult = put(s, "p1", ULTIMATE, 1)
    put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [SENZAN]
    const lifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(onField(s, "p2", SENZAN), "センザンが召喚される")
    assert([...s.players.p1.field.spirits, ...s.players.p1.field.ultimates].length === 1, "召喚時効果でBP15000以下の相手1体が破壊される")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === lifeBefore, "相手アタックステップ中はアルティメットのアタックでライフが減らない")
}

console.log("=== 1b. BS49-013: 相手スピリットのアタックでは召喚されない／払えなければ召喚されない ===")
{
    const s = game("s10-013b")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [SENZAN]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(s.battle !== null, "アタック自体は成立している")
    assert(!onField(s, "p2", SENZAN) && s.players.p2.hand.includes(SENZAN), "スピリットのアタックでは出ない")

    const s2 = game("s10-013c")
    const ult = put(s2, "p1", ULTIMATE, 1)
    s2.players.p2.hand = [SENZAN]
    s2.players.p2.reserve = 0
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ult.instanceId })
    assert(!onField(s2, "p2", SENZAN), "4コスト＋維持コアを払えなければ出ない")
}

console.log("=== 2a. BS49-060: コスト2のアタックで召喚し、コスト2を3体破壊（破壊時効果は発揮されない） ===")
{
    const s = game("s10-060a")
    const atk = put(s, "p1", COST2, 1)
    put(s, "p1", COST2, 1)
    put(s, "p1", COST2_DESTROY, 1)
    put(s, "p1", VANILLA, 3) // コスト1は破壊対象外
    const guard = put(s, "p2", VANILLA, 3)
    s.players.p2.hand = [AMENOMITSUKUBI]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(onField(s, "p2", AMENOMITSUKUBI), "アメノミツクビが召喚される")
    assert(s.players.p1.field.spirits.filter((sp) => getCard(sp.cardId).cost === 2).length === 0, "コスト2の相手スピリット3体が破壊される")
    assert(onField(s, "p1", VANILLA), "コスト1は残る")
    assert(guard.cores === 3, "破壊したスピリットの破壊時効果は発揮されない")
}

console.log("=== 2b. BS49-060: コスト2以外のアタックでは出ない／断れる／オープンで手札に加わる／アタック時ドロー ===")
{
    const s = game("s10-060b")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.hand = [AMENOMITSUKUBI]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(!onField(s, "p2", AMENOMITSUKUBI), "コスト1のアタックでは出ない")

    const s2 = game("s10-060c", true)
    const atk2 = put(s2, "p1", COST2, 1)
    s2.players.p2.hand = [AMENOMITSUKUBI]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    assert(s2.pendingChoice?.pid === "p2", "防御側に召喚確認が出る")
    handleAction(s2, "p2", { type: "resolveChoice" }) // 断る
    assert(!onField(s2, "p2", AMENOMITSUKUBI) && s2.players.p2.hand.includes(AMENOMITSUKUBI), "断れば手札に残る")

    const s3 = game("s10-060d")
    s3.players.p1.deck.unshift(AMENOMITSUKUBI)
    resolveAction(s3, "p1", null, { type: "revealOpen", count: 1 })
    assert(s3.players.p1.hand.includes(AMENOMITSUKUBI), "デッキからオープンされたら手札に加えられる")

    const s4 = game("s10-060e")
    const self = put(s4, "p1", AMENOMITSUKUBI, 2) // Lv2
    put(s4, "p1", VANILLA, 1) // 赤シンボル
    const handBefore = s4.players.p1.hand.length
    handleAction(s4, "p1", { type: "nextPhase" })
    handleAction(s4, "p1", { type: "attack", instanceId: self.instanceId })
    assert(s4.players.p1.hand.length === handBefore + 1, "Lv2アタック時、赤シンボルがあれば1ドロー")
}

console.log("=== 3a. BS51-021: シンボル2つのアタックでトラッシュから召喚し、疲労2体を破壊 ===")
{
    const s = game("s10-021a")
    const atk = put(s, "p1", SYMBOL2, 1)
    put(s, "p1", VANILLA, 1, true)
    put(s, "p1", VANILLA, 1, true)
    s.players.p2.trashCards = [URAMUSASHI]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(onField(s, "p2", URAMUSASHI), "裏武蔵がトラッシュから召喚される")
    assert(s.players.p1.field.spirits.length === 1, "疲労状態の相手スピリット2体が破壊される（この効果で召喚した分を含む）")
}

console.log("=== 3b. BS51-021: シンボル1つのアタックでは出ない／【粉砕】で落ちた札は出ない（Q8053）／通常召喚では2体目を破壊しない ===")
{
    const s = game("s10-021b")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.trashCards = [URAMUSASHI]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    assert(!onField(s, "p2", URAMUSASHI), "シンボル1つのアタックでは出ない")

    const s2 = game("s10-021c")
    const funsai = put(s2, "p1", FUNSAI2, 1) // Lv1【粉砕】で防御側デッキ1枚破棄
    s2.players.p2.deck = [URAMUSASHI, ...Array.from({ length: 39 }, () => VANILLA)]
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: funsai.instanceId })
    assert(s2.players.p2.trashCards.includes(URAMUSASHI), "【粉砕】で裏武蔵がトラッシュに落ちている")
    assert(!onField(s2, "p2", URAMUSASHI), "アタック時点でトラッシュに無かった札は召喚されない")

    const s3 = game("s10-021d")
    put(s3, "p2", VANILLA, 1, true)
    put(s3, "p2", VANILLA, 1, true)
    s3.players.p1.hand = [URAMUSASHI]
    handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(onField(s3, "p1", URAMUSASHI), "通常召喚自体はできる")
    assert(s3.players.p2.field.spirits.filter((sp) => sp.cardId === VANILLA).length === 1, "通常召喚では疲労1体だけ破壊される")
}

console.log("=== 3c. BS51-021 Lv2: トラッシュの紫/黄2枚につきBP+1000 ===")
{
    const s = game("s10-021e")
    const self = put(s, "p1", URAMUSASHI, 3) // Lv2 BP5000
    s.players.p1.trashCards = [PURPLE, PURPLE, YELLOW, YELLOW, PURPLE, VANILLA]
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", self) === 5000 + 2000, `紫/黄5枚でBP+2000（実際: ${effectiveBp(s, "p1", self)}）`)
}

console.log("=== 4a. BS49-038: 殻人が相手効果で破壊されたら1コストで召喚し、同じ状態で残す ===")
{
    const s = game("s10-038a")
    const src = put(s, "p1", VANILLA, 1)
    const shell = put(s, "p2", SHELL, 1, true)
    s.players.p2.hand = [GANZOUM]
    resolveAction(s, "p1", src, { type: "destroy", count: 1, filter: { family: "殻人" } })
    assert(onField(s, "p2", GANZOUM), "ガンゾウムが召喚される")
    assert(onField(s, "p2", SHELL) && shell.isRested, "破壊された殻人は疲労状態のままフィールドに残る")
}

console.log("=== 4b. BS49-038: 同時破壊では持ち主が残す1体を選ぶ ===")
{
    const s = game("s10-038b", true)
    const src = put(s, "p1", VANILLA, 1)
    const shell1 = put(s, "p2", SHELL, 1)
    const shell2 = put(s, "p2", SHELL, 1, true)
    s.players.p2.hand = [GANZOUM]
    resolveAction(s, "p1", src, { type: "destroy", count: 2, filter: { family: "殻人" } })
    // 解決順（ターンプレイヤー）→召喚確認（p2）→残す1体の選択（p2）まで進める
    let guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const ch = s.pendingChoice
        if (ch.kind === "target" && ch.prompt.includes("フィールドに残す")) {
            assert(ch.pid === "p2", "残す1体は持ち主が選ぶ")
            handleAction(s, "p2", { type: "resolveChoice", instanceId: shell2.instanceId })
        } else if (ch.kind === "option" && ch.options?.[0] !== undefined) {
            handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options[0] })
        } else if (ch.candidates[0] !== undefined) {
            handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        } else break
    }
    assert(onField(s, "p2", GANZOUM), "ガンゾウムが召喚される")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === shell2.instanceId), "選んだ殻人が残る")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === shell1.instanceId), "選ばなかった殻人は破壊される")
}

console.log("=== 4c. BS49-038: バトル破壊・殻人以外では出ない ===")
{
    const s = game("s10-038c")
    const atk = put(s, "p1", VANILLA, 3) // BP4000
    const shell = put(s, "p2", SHELL, 1) // BP1000
    s.players.p2.hand = [GANZOUM]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: shell.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    drainChoices(s)
    assert(!onField(s, "p2", SHELL), "殻人はバトルで破壊されている")
    assert(!onField(s, "p2", GANZOUM), "バトル破壊ではガンゾウムは出ない")

    const s2 = game("s10-038d")
    const src = put(s2, "p1", VANILLA, 1)
    put(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [GANZOUM]
    resolveAction(s2, "p1", src, { type: "destroy", count: 1 })
    assert(!onField(s2, "p2", GANZOUM), "殻人以外の破壊では出ない")
}

console.log("=== 5a. BS49-076: 相手によってライフ3以下になったらコスト払って召喚、ライフ+1とBP-17000 ===")
{
    const s = game("s10-076a")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.life = 4
    s.players.p2.hand = [NECHERIEL]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(onField(s, "p2", NECHERIEL), "ネチェリエルが召喚される")
    assert(s.players.p2.life === 4, "召喚時効果でリザーブからライフにコア1個置かれる（3→4）")
    assert(!onField(s, "p1", VANILLA), "効果で召喚されていたので相手スピリット1体がBP-17000で破壊される")
}

console.log("=== 5b. BS49-076: ライフ4のまま・自分の起因では出ない ===")
{
    const s = game("s10-076b")
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.life = 5
    s.players.p2.hand = [NECHERIEL]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    assert(s.players.p2.life === 4, "ライフは4になっている")
    assert(!onField(s, "p2", NECHERIEL), "ライフ4では出ない")

    const s2 = game("s10-076c")
    s2.players.p2.life = 3
    s2.players.p2.hand = [NECHERIEL]
    fireFieldEventTriggers(s2, "p2", "ownLifeLost", undefined, undefined, undefined, undefined, {
        lifeReduced: 1,
        lifeLossCause: { pid: "p2", kind: "effect", sourceType: undefined, sourceInst: null },
    })
    assert(!onField(s2, "p2", NECHERIEL), "自分の起因でライフ3以下になっても出ない")
}

console.log("=== 6a. BS50-011: セット中の人態が相手に破棄されたら手札／トラッシュから無償召喚 ===")
{
    const s = game("s10-011a")
    const src = put(s, "p1", VANILLA, 1)
    put(s, "p1", VANILLA, 1)
    placeBurst(s, "p2", MAZAIN_HUMAN)
    s.players.p2.hand = [MAZAIN]
    resolveAction(s, "p1", src, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(onField(s, "p2", MAZAIN), "龍態が手札から召喚される")
    assert(s.players.p1.field.spirits.length === 0, "召喚時効果でBP12000以下の相手2体が破壊される")

    const s2 = game("s10-011b")
    const src2 = put(s2, "p1", VANILLA, 1)
    placeBurst(s2, "p2", MAZAIN_HUMAN)
    s2.players.p2.trashCards = [MAZAIN]
    resolveAction(s2, "p1", src2, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(onField(s2, "p2", MAZAIN), "龍態がトラッシュからも召喚される")
}

console.log("=== 6b. BS50-011: 自分で破棄・別のバーストでは出ない／Lv2アタック時破壊 ===")
{
    const s = game("s10-011c")
    const src = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p2", MAZAIN_HUMAN)
    s.players.p2.hand = [MAZAIN]
    resolveAction(s, "p2", src, { type: "discard", from: "burst", side: "own", count: 1 })
    assert(!onField(s, "p2", MAZAIN), "自分の破棄では出ない")

    const s2 = game("s10-011d")
    const src2 = put(s2, "p1", VANILLA, 1)
    placeBurst(s2, "p2", VANILLA)
    s2.players.p2.hand = [MAZAIN]
    resolveAction(s2, "p1", src2, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(!onField(s2, "p2", MAZAIN), "別のカード名のバースト破棄では出ない")

    const s3 = game("s10-011e")
    const self = put(s3, "p1", MAZAIN, 3) // Lv2
    put(s3, "p2", VANILLA, 1)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: self.instanceId })
    assert(!onField(s3, "p2", VANILLA), "Lv2アタック時、このスピリットのBP以下の相手1体を破壊する")
}

console.log("=== 7a. BS51-055: 0コスト通常召喚で1コスト払って召喚、枠ごとにコア+1、2個置いたらデッキ下へ ===")
{
    const s = game("s10-055a")
    const kikou = put(s, "p2", KIKOU, 1)
    const buryuu = put(s, "p2", BURYUU, 1)
    s.players.p1.hand = [COST0]
    s.players.p2.hand = [AMENOKOTOYANE]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(onField(s, "p2", AMENOKOTOYANE), "アメノコトヤネが召喚される")
    assert(kikou.cores === 2 && buryuu.cores === 2, "機巧1体と武竜1体にコア1個ずつ置かれる")
    assert(!onField(s, "p1", COST0), "コアを2個置いたので相手スピリット1体がデッキの下に戻る")
    // そうしたときの禁止：相手はこのターン、バースト効果以外でコストを支払わずにスピリットを召喚できない
    s.players.p1.hand = [VANILLA]
    resolveAction(s, "p1", null, { type: "summon", from: "hand" })
    assert(!onField(s, "p1", VANILLA), "禁止中は効果でコストを支払わずに召喚できない")
}

console.log("=== 7b. BS51-055: 軽減0の通常召喚でも出る／コストを払った召喚・バースト召喚では出ない ===")
{
    const s = game("s10-055b")
    put(s, "p1", VANILLA, 1) // 赤シンボルで軽減
    s.players.p1.hand = [VANILLA]
    s.players.p2.hand = [AMENOKOTOYANE]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(onField(s, "p2", AMENOKOTOYANE), "軽減で0になった通常召喚でも出る")

    const s2 = game("s10-055c")
    s2.players.p1.hand = [VANILLA]
    s2.players.p2.hand = [AMENOKOTOYANE]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(onField(s2, "p1", VANILLA), "コスト1を払った召喚自体は成立している")
    assert(!onField(s2, "p2", AMENOKOTOYANE), "1コスト払った召喚では出ない")

    const s3 = game("s10-055d")
    const atk = put(s3, "p1", VANILLA, 1)
    s3.players.p1.hand = [AMENOKOTOYANE]
    s3.players.p2.trashCards = [DRAW_ON_SUMMON, DRAW_ON_SUMMON, DRAW_ON_SUMMON, DRAW_ON_SUMMON]
    placeBurst(s3, "p2", BURST_SPIRIT)
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s3, "p2", { type: "pass" })
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "takeLife" })
    assert(onField(s3, "p2", BURST_SPIRIT), "バーストでスピリットが召喚された")
    assert(!onField(s3, "p1", AMENOKOTOYANE), "バースト効果での召喚では出ない")
}

console.log("=== 7c. BS51-055: 召喚時効果と同時でターンプレイヤーが順序を選ぶ（Q8094・Q8095） ===")
{
    const s = game("s10-055e", true)
    put(s, "p2", KIKOU, 1)
    put(s, "p2", BURYUU, 1)
    s.players.p1.hand = [DRAW_ON_SUMMON]
    s.players.p2.hand = [AMENOKOTOYANE]
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "summon", from: "hand" })
    // 順序選択はターンプレイヤー（p1）。アメノコトヤネの召喚を先に選ぶ
    let guard = 0
    while (s.pendingChoice && guard++ < 30) {
        const ch = s.pendingChoice
        const pick = ch.options?.find((o) => o.includes("手札の効果")) ?? ch.options?.[0]
        if (ch.kind === "option" && pick !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", option: pick })
        else if (ch.candidates[0] !== undefined) handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0] })
        else break
    }
    assert(onField(s, "p2", AMENOKOTOYANE), "アメノコトヤネが召喚される")
    assert(!onField(s, "p1", DRAW_ON_SUMMON), "召喚時効果で相手スピリットがデッキの下に戻る")
    assert(s.players.p1.hand.length === handBefore - 1, "デッキ下に戻されたスピリットの召喚時効果（ドロー）は発揮されない")
}

console.log("=== 7d. BS51-055 召喚時: 枠の候補が片方だけなら1個だけ置き、デッキ下に戻さない ===")
{
    const s = game("s10-055f")
    const kikou = put(s, "p1", KIKOU, 1)
    put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) // 手札は空なので何も起きない前提確認用
    s.players.p1.hand = [AMENOKOTOYANE]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(onField(s, "p1", AMENOKOTOYANE), "通常召喚できる")
    assert(kikou.cores === 2, "機巧の枠にコア1個置かれる")
    assert(onField(s, "p2", VANILLA), "コアを1個しか置いていないので相手スピリットは戻らない")
}

console.log("=== 7e. BS51-055 召喚時: 機巧と武竜を両方持つ1体に2枠とも置けない ===")
{
    const BOTH = "TEST-S10-KIKOU-BURYUU"
    CARD_DB.set(BOTH, { ...getCard(KIKOU), cardId: BOTH, name: "機巧武竜テスト", family: ["機巧", "武竜"], effects: [] } as never)
    const s = game("s10-055g")
    const both = put(s, "p1", BOTH, 1)
    put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [AMENOKOTOYANE]
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(both.cores === 2, "同じ個体には1個だけ置かれる")
    assert(onField(s, "p2", VANILLA), "コアを1個しか置いていないので相手スピリットは戻らない")
}

console.log("すべてのチェックに合格しました 🎉（part2133）")
