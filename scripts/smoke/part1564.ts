// smoke パート1564（#1540 レビュー差し戻し：BS36-077 後から召喚した爆蒼にも効く／BS38-RV015 印刷どおりの順番で召喚数だけコア）
import { act, assert, createGame, createInstance, declareBlock, getCard, placeBurst, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardInstance, EffectAction } from "../../server/src/type"

const WILD = "BS36-077" // ワイルドクラッシュ（青マジック・コスト3・フラッシュ）
const BAKUSO = "BS38-043" // 辛の爆獣カルネージ・レッドボア（青・コスト4・系統：爆蒼）
const HOGERU = "BS38-RV015" // 空母鯨ホーゲール（白・コスト7・Sバースト）
const JUKAN = "BS35-036" // 乙機兵メェーシア（コスト3・系統：十冠）
const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const HOST = "SD01-007" // スティラホーン（赤・コスト5・効果なし）
const PANDA = "BS21-063" // ぐるみパンダ（黄ブレイヴ・コスト4）
const BLOCKER = "BS02-014" // ファンタズマ（Lv1 BP2000・効果なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WILD).name === "ワイルドクラッシュ" && getCard(WILD).type === "magic", "BS36-077はワイルドクラッシュ（マジック）")
    assert(getCard(BAKUSO).family.includes("爆蒼") && getCard(BAKUSO).type === "spirit", "BS38-043は系統：爆蒼のスピリット")
    assert(getCard(HOGERU).name === "空母鯨ホーゲール" && getCard(HOGERU).type === "spirit", "BS38-RV015は空母鯨ホーゲール（スピリット）")
    assert(getCard(JUKAN).family.includes("十冠") && getCard(JUKAN).cost <= 6, "BS35-036は系統：十冠・コスト6以下")
    assert(getCard(PANDA).type === "brave", "BS21-063はブレイヴ")
}

function game(seed: string, soulInLife: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p1.soulCore = soulInLife ? { zone: "life" } : { zone: "reserve" }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 相手（p2）の合体スピリット
function hostWithBrave(s: GameState): void {
    const h = put(s, "p2", HOST, 3)
    const brave = createInstance(PANDA, s.turn - 1, 0)
    brave.braveCombined = true
    s.players.p2.field.combinedBraves.push(brave)
    h.braveRefs = [{ slot: "single", instanceId: brave.instanceId } as never]
    refreshLevelAsOverrides(s)
}

const wildAction = (): EffectAction => (getCard(WILD).effects!.find((e) => e.id === "BS36-077-e1") as { action: EffectAction }).action

console.log("=== 1. BS36-077《封印時》：使用後に召喚した爆蒼がブロックされても相手デッキ3枚破棄 ===")
{
    const s = game("wild-late-bakuso", true)
    hostWithBrave(s)
    const blocker = put(s, "p2", BLOCKER)
    // 爆蒼はまだ場にいない時点で使う
    resolveAction(s, "p1", null, wildAction(), undefined, ["blue"], "magic", undefined, undefined, WILD)
    assert(s.players.p2.field.combinedBraves.length === 0, "相手の合体ブレイヴは破壊された")
    assert(s.players.p1.turnVirtualInstances.length === 1, "このターンの間プレイヤー側に貸与されている")
    // 使用後に爆蒼を召喚する
    s.players.p1.hand = [BAKUSO]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "後から爆蒼を召喚")
    const bakuso = s.players.p1.field.spirits.find((x) => x.cardId === BAKUSO)!
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: bakuso.instanceId }) === null, "爆蒼でアタック")
    const deckBefore = s.players.p2.deck.length
    const trashBefore = s.players.p2.trashCards.length
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手がブロック")
    assert(s.players.p2.deck.length === deckBefore - 3, "相手のデッキが上から3枚破棄された")
    assert(s.players.p2.trashCards.length === trashBefore + 3, "破棄された3枚が相手のトラッシュにある")
}

console.log("=== 2. BS36-077《封印時》でない：貸与されず、後から召喚した爆蒼がブロックされても破棄しない ===")
{
    const s = game("wild-no-seal", false)
    hostWithBrave(s)
    const blocker = put(s, "p2", BLOCKER)
    resolveAction(s, "p1", null, wildAction(), undefined, ["blue"], "magic", undefined, undefined, WILD)
    assert(s.players.p2.field.combinedBraves.length === 0, "相手の合体ブレイヴは破壊された")
    assert(s.players.p1.turnVirtualInstances.length === 0, "封印時でなければ貸与されない")
    s.players.p1.hand = [BAKUSO]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "後から爆蒼を召喚")
    const bakuso = s.players.p1.field.spirits.find((x) => x.cardId === BAKUSO)!
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: bakuso.instanceId }) === null, "爆蒼でアタック")
    const deckBefore = s.players.p2.deck.length
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手がブロック")
    assert(s.players.p2.deck.length === deckBefore, "相手のデッキは破棄されない")
}

console.log("=== 3. BS38-RV015：召喚→残りを破棄→《封印時》召喚した数（1体）だけコア→自身を召喚 ===")
{
    const s = game("hogeru-order", true)
    put(s, "p1", VAN)
    placeBurst(s, "p1", HOGERU)
    // オープン3枚：十冠1枚＋残り2枚（破棄される側が2枚でもコアは召喚した1体ぶんだけ）
    s.players.p1.deck = [JUKAN, VAN, VAN, ...Array.from({ length: 37 }, () => VAN)]
    const action = (getCard(HOGERU).effects!.find((e) => e.id === "BS38-RV015-e1") as { action: EffectAction }).action
    resolveAction(s, "p1", null, action, undefined, ["white"], "spirit", undefined, undefined, HOGERU)
    const field = s.players.p1.field.spirits
    assert(field.some((x) => x.cardId === JUKAN), "十冠が召喚されている")
    assert(field.some((x) => x.cardId === HOGERU), "ホーゲール自身も召喚されている")
    assert(s.players.p1.trashCards.filter((id) => id === VAN).length === 2, "残り2枚は破棄されている")
    // 場のコア合計：元のバニラ1＋十冠の召喚時1＋《封印時》1（召喚した1体ぶん）＋ホーゲールの召喚時1
    const totalCores = field.reduce((n, x) => n + x.cores, 0)
    assert(totalCores === 4, `場のコア合計は4（実際 ${totalCores}。破棄した2枚ぶん置かれると5になる）`)
    const logText = s.log.join("\n")
    const trashAt = logText.indexOf("残り2枚をトラッシュに置いた")
    const coreAt = logText.indexOf("ボイドからコア1個を")
    const selfAt = logText.indexOf("バーストとして空母鯨ホーゲールを召喚した")
    assert(trashAt >= 0 && trashAt < coreAt && coreAt < selfAt, "順番は残りを破棄→コアを置く→自身を召喚（印刷どおり）")
    assert(s.pendingChoice === null, "選択待ちは残っていない")
}

console.log("すべてのチェックに合格しました 🎉（part1564）")
