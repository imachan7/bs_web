// smoke パート1545（#1473：連刃の「破壊した数だけ」renjinDestroyedCount が、
// 1回目で相手バースト確認の選択待ちが立っても残り回数を落とさない）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const X01 = "BS31-X01" // 戦国龍ソウルドラゴン（赤・Lv2 BP10000、連刃＋破壊した数だけライフ-1）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・Lv1 BP1000）
const BURST = "BS14-X04" // 氷の覇王ミブロック・バラガン（バースト：ライフ減少後に召喚、条件なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X01).name === "戦国龍ソウルドラゴン" && getCard(X01).type === "spirit", "X01は戦国龍ソウルドラゴン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(BURST).name === "氷の覇王ミブロック・バラガン", "BURSTは氷の覇王ミブロック・バラガン")
}

function game(seed: string, interactive: boolean): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, soul = false) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    if (soul) moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId})
    return inst
}

// で2体ブロックさせ、フラッシュを閉じて BP 比較まで進める
function renjinBattle(s: GameState): void {
    const atk = put(s, "p1", X01, 3, true) // 合計4コア、支払い後3コア Lv2 BP10000
    const b1 = put(s, "p2", VANILLA, 1)
    const b2 = put(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    if (s.pendingChoice?.options?.includes("発動する")) handleAction(s, "p1", { type: "resolveChoice", option: "発動する" })
    declareBlock(s, "p2", b1.instanceId)
    handleAction(s, "p2", { type: "resolveChoice", instanceId: b2.instanceId})
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
}

console.log("=== 1. 1回目の減少でバースト確認が立っても、答えるまで2回目は解決しない ===")
{
    const s = game("renjin-count-burst", true)
    placeBurst(s, "p2", BURST)
    renjinBattle(s)
    assert(s.pendingChoice?.prompt?.includes("バーストを発動しますか") === true, "1回目の減少で相手バースト確認が立つ")
    assert(s.players.p2.life === 4, `バースト確認に答える前はライフ4のはず（実際 ${s.players.p2.life}）`)
    // 発動しない → 残り1回が再開してライフ3、2回目ぶんの確認が立つ
    handleAction(s, "p2", { type: "resolveChoice" })
    assert(s.players.p2.life === 3, `確認を断った後に2回目が解決してライフ3（実際 ${s.players.p2.life}）`)
    assert(s.pendingChoice?.prompt?.includes("バーストを発動しますか") === true, "2回目の減少でもバースト確認が立つ")
    handleAction(s, "p2", { type: "resolveChoice" })
    assert(s.players.p2.life === 3, "2回目の確認を断ってもライフは3のまま")
    assert(s.pendingChoice === null, "選択待ちが残らない")
}

console.log("=== 2. バーストが無ければ従来どおり2体ぶん減る ===")
{
    const s = game("renjin-count-plain", true)
    renjinBattle(s)
    assert(s.players.p2.life === 3, `破壊した2体ぶんライフ-2（実際 ${s.players.p2.life}）`)
}

console.log("=== 3. 1回目で勝敗が決まったら残りは解決しない ===")
{
    const s = game("renjin-count-winner", true)
    s.players.p2.life = 1
    renjinBattle(s)
    assert(s.winner === "p1", "ライフ0で p1 の勝ち")
    assert(s.players.p2.life === 0, `残り回数でライフが負にならない（実際 ${s.players.p2.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1545）")
