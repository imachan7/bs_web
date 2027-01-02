// smoke パート2346（CB12-023 仮面ライダー電王 ライナーフォーム ［2］：F1012-30 手元のブレイヴとの入れ替えによる対象効果無効化・召喚/アタック時）
// 設計: docs/design/REST_PARTS_gw14.md / Q&A: Q14072〜Q14083
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    putOnField,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const DENO = "CB12-023" // 仮面ライダー電王 ライナーフォーム ［2］（白・コスト8）
const BRAVE_URA = "CB12-026" // ウラタロス（白・系統「道化」・召喚時効果あり・合体条件：電王＆コスト4以上）
const BRAVE_KIN = "CB12-027" // キンタロス ［2］（白・系統「道化」・合体条件：電王＆コスト5以上）
const BRAVE_NOFIT = "BS44-10thX01" // 断罪ノ滅刃ジャッジメント・ドラゴン・ソード（合体条件：コスト9以上＝電王コスト8に合体不可）
const RYUKIOS = "BS45-X01" // 龍星の射手リュキオース（【龍射撃】：BP20000以下破壊・一切の効果で防げない）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DENO).deckName === "仮面ライダー電王 ライナーフォーム ［2］" && getCard(DENO).cost === 8, "DENOはライナーフォーム［2］")
    assert(getCard(BRAVE_URA).type === "brave" && getCard(BRAVE_URA).family.includes("道化"), "BRAVE_URAは道化ブレイヴ")
    assert(getCard(BRAVE_KIN).type === "brave" && getCard(BRAVE_KIN).family.includes("道化"), "BRAVE_KINは道化ブレイヴ")
    assert(getCard(BRAVE_NOFIT).type === "brave", "BRAVE_NOFITはコスト9以上合体条件ブレイヴ")
    assert(getCard(RYUKIOS).name === "龍星の射手リュキオース", "RYUKIOSは【龍射撃】持ち")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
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

function attachToHost(s: GameState, pid: "p1" | "p2", host: ReturnType<typeof putOnField>, braveCardId: string) {
    const br = createInstance(braveCardId, s.turn, 0)
    attachBrave(s, pid, host, br)
    return br
}

console.log("=== 1. バースト（ライフ減少後召喚）＋召喚時（トラッシュの道化ブレイヴを手元へ→相手スピリットをデッキ下） ===")
{
    const s = game("deno-burst-summon", false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.trashCards = [BRAVE_KIN]
    const oppSp = putOnField(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", DENO)
    const deckBefore = s.players.p2.deck.length
    handleAction(s, "p2", { type: "attack", instanceId: oppSp.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DENO), "バーストで電王が召喚された")
    assert(s.players.p1.tegamoto.includes(BRAVE_KIN), "召喚時でトラッシュの道化ブレイヴが手元に置かれた")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "相手スピリットがデッキ下に戻された")
    assert(s.players.p2.deck.length === deckBefore + 1, "相手デッキ枚数が1増えた")
}

console.log("=== 2. 合体中Lv2：1コスト払って手元のブレイヴと入れ替え、対象効果を受けない（召喚時不発・コア増えない・2回目も使える） ===")
{
    const s = game("deno-swap-negate", true)
    const deno = putOnField(s, "p1", DENO, 2) // Lv2
    const oldBr = attachToHost(s, "p1", deno, BRAVE_KIN)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [BRAVE_URA] // 召喚時効果あり（デッキ4枚オープン）
    const reserveBefore = s.players.p1.reserve
    const deckBefore = s.players.p1.deck.length
    // 相手の破壊効果の対象にする
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { onlyInstanceId: deno.instanceId } })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "p1に入れ替え確認が立つ")
    // 入れ替えるブレイヴ（BRAVE_URA）を選ぶ
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
    assert(s.pendingChoice === null, "入れ替え完了")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === deno.instanceId), "電王は破壊されなかった")
    assert(s.players.p1.reserve === reserveBefore - 1, "1コスト支払った")
    assert(s.players.p1.tegamoto.includes(BRAVE_KIN) && !s.players.p1.tegamoto.includes(BRAVE_URA), "手元と合体ブレイヴが入れ替わった")
    const newBr = s.players.p1.field.combinedBraves.find((b) => b.cardId === BRAVE_URA)
    assert(newBr !== undefined && newBr.cores === 0, "Q14083：入れ替えたブレイヴにコアは置かれない")
    assert(s.players.p1.deck.length === deckBefore, "Q14082：入れ替えたブレイヴの召喚時効果は発揮しない")
    assert(!s.players.p1.field.combinedBraves.some((b) => b.instanceId === oldBr.instanceId), "元のブレイヴは合体から外れた")

    // Q14074：もう一度相手の効果の対象になったときも再度入れ替えて防げる
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { onlyInstanceId: deno.instanceId } })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "2回目も入れ替え確認が立つ")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === deno.instanceId), "2回目も破壊されなかった")
    assert(s.players.p1.tegamoto.includes(BRAVE_URA), "再び入れ替わった")
}

console.log("=== 2b. リザーブが空でも、維持コアを残して払えるスピリットがいればそちらから払い、消滅させない ===")
{
    const s = game("deno-swap-pay", true)
    const thin = putOnField(s, "p1", VANILLA, 1)
    const deno = putOnField(s, "p1", DENO, 4) // Lv2。コア3個は維持に要らない
    attachToHost(s, "p1", deno, BRAVE_KIN)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.reserve = 0
    s.players.p1.soulCore = null
    s.players.p1.tegamoto = [BRAVE_URA]
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { onlyInstanceId: deno.instanceId } })
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
    assert(thin.cores === 1 && s.players.p1.field.spirits.some((x) => x.instanceId === thin.instanceId), "コア1個のスピリットは消滅しない")
    assert(deno.cores === 3 && s.players.p1.field.spirits.some((x) => x.instanceId === deno.instanceId), "余っているコアから払い、破壊されない")
}

console.log("=== 3. 任意を断るとそのまま効果を受ける ===")
{
    const s = game("deno-decline", true)
    const deno = putOnField(s, "p1", DENO, 2)
    attachToHost(s, "p1", deno, BRAVE_KIN)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [BRAVE_URA]
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { onlyInstanceId: deno.instanceId } })
    assert(s.pendingChoice !== null && s.pendingChoice.optional === true, "任意の確認が立つ")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === deno.instanceId), "断ると電王は破壊される")
}

console.log("=== 4. Q14078：合体条件を満たさないブレイヴしか手元になければ聞かれない ===")
{
    const s = game("deno-nofit", true)
    const deno = putOnField(s, "p1", DENO, 2)
    attachToHost(s, "p1", deno, BRAVE_KIN)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [BRAVE_NOFIT] // コスト9以上なのでコスト8の電王に合体不可
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { onlyInstanceId: deno.instanceId } })
    assert(s.pendingChoice === null || s.pendingChoice.kind !== "card", "合体不可ブレイヴのみでは入れ替え確認が立たない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === deno.instanceId), "そのまま破壊される")
}

console.log("=== 5. Lv1ではLv2-3効果を使えず聞かれない ===")
{
    const s = game("deno-lv1", true)
    const deno = putOnField(s, "p1", DENO, 1) // Lv1
    attachToHost(s, "p1", deno, BRAVE_KIN)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.tegamoto = [BRAVE_URA]
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { onlyInstanceId: deno.instanceId } })
    assert(s.pendingChoice === null || s.pendingChoice.kind !== "card", "Lv1では効果を使えず入れ替え確認が立たない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === deno.instanceId), "そのまま破壊される")
}

console.log("=== 6. Q14080：【龍射撃】に対して入れ替えは選べるが、防げずに破壊される ===")
{
    const s = game("deno-ryushageki", true)
    const deno = putOnField(s, "p1", DENO, 2) // Lv2 BP10000 + ブレイヴBP5000 = 15000 <= 20000
    attachToHost(s, "p1", deno, BRAVE_KIN)
    s.players.p1.tegamoto = [BRAVE_URA]
    const ryu = putOnField(s, "p2", RYUKIOS, 1)
    const eff = getCard(RYUKIOS).effects.find((e) => e.id === "BS45-X01-e2")!
    if (eff.kind === "triggered") {
        resolveAction(s, "p2", ryu, eff.action)
    }
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "【龍射撃】でも入れ替えの選択肢は提示される")
    handleAction(s, "p1", { type: "resolveChoice", cardIndex: s.pendingChoice!.cardIndices![0]! })
    assert(s.players.p1.tegamoto.includes(BRAVE_KIN), "入れ替え自体は成立した")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === deno.instanceId), "Q14080：防げない効果なので入れ替えても破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part2346）")
