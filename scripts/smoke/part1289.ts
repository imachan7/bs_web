// smoke パート1289（#869：合体中のホストがバトル中に破壊されてブレイヴを2つ以上残したとき、
// どれでバトルを続けるかを持ち主に聞く。Q19351・Q19352）
//
// 目的：残すブレイヴが決まった後に「どちらでバトルを継続しますか」と直接聞く。
// 今までは最後に「残す」と決めたブレイヴがバトルを続けていた（keepBrave が継続者を置き換えるため）。
// ホストは combineLimit 2 を持つ既存カード BS13-X01 光龍騎神サジット・アポロドラゴン。
// ブレイヴはテスト用2枚（part268 と同じ作り。効果なし・合体条件だけが違う）。
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { destroySpirit } from "../../server/src/logic/removal"
import type { CardData } from "../../server/src/type"

const HOST = "BS13-X01" // 光龍騎神サジット・アポロドラゴン（赤・コスト8・系統「光導」「神星」・Lv1=1コア・ブレイヴ2つまで合体可）

const BRAVE_A = "TEST-BRAVE-CONT-A"
const BRAVE_B = "TEST-BRAVE-CONT-B"
function testBrave(cardId: string, name: string, braveCondition: { minCost?: number; family?: string }): CardData {
    return {
        cardId, name, type: "brave", colors: ["red"], cost: 2,
        reduction: ["red"], family: ["機獣"],
        levels: [{ level: 1, cores: 1, bp: 2000 }, { level: 2, cores: 4, bp: 4000 }],
        braveLevels: [{ level: 1, cores: 0, bp: 3000 }, { level: 2, cores: 3, bp: 5000 }],
        braveCondition,
        symbol: ["red"], flash: false, rarity: "C", limited: false, effect: "（テスト用）", effects: [],
    }
}
CARD_DB.set(BRAVE_A, testBrave(BRAVE_A, "テストブレイヴA（継続選択）", { minCost: 3 }))
CARD_DB.set(BRAVE_B, testBrave(BRAVE_B, "テストブレイヴB（継続選択）", { family: "光導" }))
const NEED = 1 // スピリット状態のLv1維持コスト（どちらも1コア）

// 対話モードで、ホストにブレイヴ2つを合体させた盤面を作る
function combined(): { s: GameState; hostId: string; braveAId: string; braveBId: string } {
    const s = createGame("brave-continue-choice", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    runTurnStart(s)
    s.players.p1.reserve = 30
    s.players.p2.reserve = 20
    const host = createInstance(HOST, s.turn, 1)
    s.players.p1.field.spirits.push(host)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [BRAVE_A, BRAVE_B]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "ブレイヴAを合体して召喚")
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "ブレイヴBを合体して召喚")
    const combinedBraves = s.players.p1.field.combinedBraves
    const braveAId = combinedBraves.find((b) => b.cardId === BRAVE_A)!.instanceId
    const braveBId = combinedBraves.find((b) => b.cardId === BRAVE_B)!.instanceId
    s.interactiveTargets = true // ここから対話モード
    return { s, hostId: host.instanceId, braveAId, braveBId }
}

// アタック中にホストを破壊し、ブレイヴ2つとも「残す」まで進める。戻り値は継続選択の待ち
function destroyAndKeepBoth(): { s: GameState; braveAId: string; braveBId: string } {
    const { s, hostId, braveAId, braveBId } = combined()
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: hostId }) === null, "合体スピリットでアタック")
    assert(s.battle?.attackerInstanceId === hostId, "アタッカーはホスト")
    destroySpirit(s, "p1", hostId, "destroy")
    // 「どのブレイヴから決めるか」（askBraveKeepOrder）は変えない
    const orderPc = s.pendingChoice
    assert(orderPc?.braveKeepOrder !== undefined, "2体待ちなので順番を聞く")
    assert(orderPc!.options?.length === 2, "順番の候補は2つ")
    assert(act(s, "p1", { type: "resolveChoice", option: orderPc!.options![0]! }) === null, "Aから決める")
    assert(s.pendingChoice?.braveKeep?.cardId === BRAVE_A, "Aの「残しますか？」が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "Aを残す")
    assert(s.pendingChoice?.braveKeep?.cardId === BRAVE_B, "Bの「残しますか？」が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "Bを残す")
    return { s, braveAId, braveBId }
}

console.log("=== §A 動く：2つとも残すと「どちらでバトルを継続しますか」と聞かれる ===")
{
    const { s, braveAId, braveBId } = destroyAndKeepBoth()
    // 残す前は最後に残したBが継続者（従来の挙動）。質問はまだ出ていない段階でBになっている
    assert(s.battle?.attackerInstanceId === braveBId, "聞く前は最後に残したBがアタッカー")
    const pc = s.pendingChoice
    assert(pc?.braveBattleContinue !== undefined, "継続者の選択が出る")
    assert(pc!.prompt === "どちらでバトルを継続しますか", "聞き方は仕様どおり")
    assert(pc!.braveBattleContinue?.role === "attacker", "役割はアタッカー")
    assert(pc!.options?.length === 2, "候補は残した2つ")
    assert(pc!.options![0]!.includes("テストブレイヴA"), "1つ目はA")
    assert(pc!.options![1]!.includes("テストブレイヴB"), "2つ目はB")
    // 先に残したAを選ぶ（従来ならBが続けるので、選んだ方がアタッカーになれば質問が効いている）
    assert(act(s, "p1", { type: "resolveChoice", option: pc!.options![0]! }) === null, "Aで継続する")
    assert(s.battle?.attackerInstanceId === braveAId, "選んだAがアタッカーになる")
    assert(s.pendingChoice === null, "確認は解決済み")
    const braveA = s.players.p1.field.spirits.find((sp) => sp.instanceId === braveAId)
    const braveB = s.players.p1.field.spirits.find((sp) => sp.instanceId === braveBId)
    assert(braveA !== undefined && braveB !== undefined, "2つともスピリット状態で場に残る")
    assert(braveA!.cores === NEED && braveB!.cores === NEED, "維持コストが置かれている")
}

console.log("=== §B 動かない：1つだけ残すときは聞かれない ===")
{
    const { s, hostId, braveAId, braveBId } = combined()
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: hostId }) === null, "合体スピリットでアタック")
    destroySpirit(s, "p1", hostId, "destroy")
    const orderPc = s.pendingChoice
    assert(orderPc?.braveKeepOrder !== undefined, "2体待ちなので順番を聞く")
    assert(act(s, "p1", { type: "resolveChoice", option: orderPc!.options![0]! }) === null, "Aから決める")
    assert(act(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "Aだけ残す")
    assert(s.pendingChoice?.braveKeep?.cardId === BRAVE_B, "Bの「残しますか？」が出る")
    assert(act(s, "p1", { type: "resolveChoice" }) === null, "Bは残さない")
    assert(s.pendingChoice === null, "継続者の選択は出ない")
    assert(s.pendingChoice?.braveBattleContinue === undefined, "聞かれない")
    assert(s.battle?.attackerInstanceId === braveAId, "残したAがそのままアタッカー")
    assert(s.players.p1.trashCards.includes(BRAVE_B), "残さなかったBはトラッシュへ")
}

console.log("すべてのチェックに合格しました 🎉（part1289）")
