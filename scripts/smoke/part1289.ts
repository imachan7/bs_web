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
        braveKind: "normal", braveCondition,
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

// フラッシュの優先権を両者パスで閉じる（バトル解決まで進める）
function closeFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && s.battle && guard++ < 10) {
        assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュをパス")
    }
}

// 対話モードで、指定プレイヤーにホスト＋ブレイヴ2つの合体盤面を直接作る
// （ブロッカー側は相手のターンに召喚できないため、召喚アクションではなく直接配置する）
function makeCombinedHost(s: GameState, pid: "p1" | "p2"): { hostId: string; braveAId: string; braveBId: string } {
    const host = createInstance(HOST, s.turn, 1)
    const bA = createInstance(BRAVE_A, s.turn, 1)
    const bB = createInstance(BRAVE_B, s.turn, 1)
    host.braveRefs = [{ slot: "single", instanceId: bA.instanceId }, { slot: "single", instanceId: bB.instanceId }]
    s.players[pid].field.spirits.push(host)
    s.players[pid].field.combinedBraves.push(bA, bB)
    refreshLevelAsOverrides(s)
    return { hostId: host.instanceId, braveAId: bA.instanceId, braveBId: bB.instanceId }
}

console.log("=== §C 動く：両方の合体スピリットが同時に破壊され、片方が2つ残す → 継続選択に答えた後、もう片方の「残しますか？」が出る ===")
{
    const { s, hostId, braveAId, braveBId } = combined()
    s.players.p2.reserve = 20
    const p2 = makeCombinedHost(s, "p2")
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: hostId }) === null, "合体スピリットでアタック")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: p2.hostId }) === null, "合体スピリットでブロック")
    closeFlash(s)
    // BP が同じなので両方破壊される（相打ちの同時破壊）
    assert(s.players.p1.field.spirits.length === 0 && s.players.p2.field.spirits.length === 0, "両方のホストが破壊された")
    assert((s.pendingBraveKeeps ?? []).length === 4, "両陣営のブレイヴ4体が残す待ち")
    // 両陣営にまたがるときはターンプレイヤー側から決める（BRAVE.md §6.3.2）。
    // バッチの確定中は確認を立てず、確定後に1回だけ flush するので、順番の質問も自分側が先
    const orderP1 = s.pendingChoice
    assert(orderP1?.braveKeepOrder?.pid === "p1", "まず自分側の順番を聞く")
    assert(act(s, "p1", { type: "resolveChoice", option: orderP1!.options![0]! }) === null, "自分側はAから決める")
    assert(s.pendingChoice?.braveKeep?.cardId === BRAVE_A, "Aの「残しますか？」が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "Aを残す")
    assert(s.pendingChoice?.braveKeep?.cardId === BRAVE_B, "Bの「残しますか？」が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "残す" }) === null, "Bを残す")
    const cont = s.pendingChoice
    assert(cont?.braveBattleContinue !== undefined, "自分側の継続選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: cont!.options![0]! }) === null, "Aで継続する")
    assert(s.battle?.attackerInstanceId === braveAId, "選んだAがアタッカーになる")
    // 継続選択に答えた後、相手側の順番の質問が出る（#869 修正1）
    const orderP2 = s.pendingChoice
    assert(orderP2?.braveKeepOrder?.pid === "p2", "相手側の順番を聞く")
    assert(act(s, "p2", { type: "resolveChoice", option: orderP2!.options![0]! }) === null, "相手側はAから決める")
    const keepP2 = s.pendingChoice
    assert(keepP2?.braveKeep !== undefined && keepP2.pid === "p2", "相手側の「残しますか？」が出る")
    assert(keepP2!.braveKeep?.cardId === BRAVE_A, "相手側はAから聞かれる")
    assert(act(s, "p2", { type: "resolveChoice", option: "残す" }) === null, "相手側もAを残す")
    assert(s.pendingChoice?.braveKeep?.cardId === BRAVE_B, "相手側のBの「残しますか？」が出る")
    assert(act(s, "p2", { type: "resolveChoice", option: "残す" }) === null, "相手側もBを残す")
    const contP2 = s.pendingChoice
    assert(contP2?.braveBattleContinue !== undefined && contP2.braveBattleContinue?.role === "blocker", "相手側の継続選択（ブロッカー）も出る")
    assert(act(s, "p2", { type: "resolveChoice", option: contP2!.options![0]! }) === null, "相手側はAで継続する")
    // 相打ちのバトルは継続選択への回答と同時に終わるため、ブロッカーは battle ではなくログで確認する
    assert(s.log.some((l) => l === "ユウキはテストブレイヴA（継続選択）でバトルを継続します。"), "選んだAで継続するとログに出る")
    assert(s.pendingChoice === null, "確認はすべて解決済み")
}

console.log("=== §D 動く：BS25-074 の残したときドローで倍ドローの確認を挟んでも、継続選択が出る ===")
{
    const s = createGame("brave-continue-remained", { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    runTurnStart(s)
    s.players.p1.reserve = 30
    s.players.p2.reserve = 20
    // p1：アタッカー＋ブレイヴクリメイション＋魔導書図書館（Lv2・未疲労）
    const atk = createInstance("BS01-001", s.turn, 1)
    s.players.p1.field.spirits.push(atk)
    const lib = createInstance("BS24-094", s.turn, 1)
    s.players.p1.field.nexuses.push(lib)
    s.players.p1.hand = ["BS25-074"]
    s.players.p1.deck = ["BS01-001", "BS01-001", "BS01-001", "BS01-001", "BS01-001"]
    const p2 = makeCombinedHost(s, "p2")
    refreshLevelAsOverrides(s)
    s.interactiveTargets = true
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "ゴラドンでアタック")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: p2.hostId }) === null, "合体スピリットでブロック")
    // ブロック後のフラッシュで自分に優先権が来るまで相手にパスさせる
    let guard = 0
    while (s.isFlashTiming && s.battle && guard++ < 10) {
        if (s.priorityPlayer === "p1") break
        assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "防御側パス")
    }
    assert(s.priorityPlayer === "p1", "フラッシュの優先権が自分にある")
    assert(act(s, "p1", { type: "castMagic", handIndex: 0, targetInstanceId: p2.hostId }) === null, "ブレイヴクリメイションで合体スピリットを破壊")
    assert(s.players.p2.field.spirits.length === 0, "ブロッカーのホストが破壊された")
    const orderP2 = s.pendingChoice
    assert(orderP2?.braveKeepOrder?.pid === "p2", "相手側の順番を聞く")
    assert(act(s, "p2", { type: "resolveChoice", option: orderP2!.options![0]! }) === null, "相手側はAから決める")
    assert(s.pendingChoice?.braveKeep?.cardId === BRAVE_A, "Aの「残しますか？」が出る")
    assert(act(s, "p2", { type: "resolveChoice", option: "残す" }) === null, "Aを残す")
    // 1体目を残した直後に remainedAction（2枚ドロー）が走り、魔導書図書館の倍ドロー確認が出る
    const dbl = s.pendingChoice
    assert(dbl?.pid === "p1" && (dbl.prompt ?? "").includes("倍にしますか？"), "倍ドローの確認が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "疲労させて倍にする" }) === null, "倍にする")
    assert(lib.isRested, "倍にするために図書館を疲労させた")
    assert(s.players.p1.hand.length === 4, "2枚ドローが倍になって4枚引けた")
    assert(s.pendingChoice?.braveKeep?.cardId === BRAVE_B, "倍ドローの後、Bの「残しますか？」が出る")
    assert(act(s, "p2", { type: "resolveChoice", option: "残す" }) === null, "Bを残す")
    // 倍ドローの選択待ちを挟んでも、継続選択は黙って消えずに出る（#869 修正2）
    const cont = s.pendingChoice
    assert(cont?.braveBattleContinue !== undefined, "継続選択が出る")
    assert(cont!.braveBattleContinue?.role === "blocker", "役割はブロッカー")
    assert(cont!.options?.length === 2, "候補は残した2つ")
    assert(act(s, "p2", { type: "resolveChoice", option: cont!.options![0]! }) === null, "Aで継続する")
    assert(s.battle?.blockerInstanceId === p2.braveAId, "選んだAがブロッカーになる")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === p2.braveAId), "Aはスピリット状態で場に残る")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === p2.braveBId), "Bはスピリット状態で場に残る")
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
