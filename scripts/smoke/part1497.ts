// smoke パート1497（BSC20_24 u31：N9 マイユニットで並べられた状態の記録、N10 相手効果の個体単位の無効化）
import { assert, createGame, createInstance, effectiveBp, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const AN = "BSC23-030"
const AN_IDOL = "BSC23-031"
const SHOKO = "BSC23-032"
const SHOKO_IDOL = "BSC23-033"
const TSURU = "BSC23-034"
const VANILLA = "BS01-002"
const MAGIC = "BS01-106" // 種別確認用ではなく手札のマジックとして使う札は下で探す

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "white" })
    s.interactiveTargets = true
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

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちに先頭（対象は preferId が候補にあればそれ）で答え続ける
function answer(s: GameState, preferId?: string): void {
    for (let i = 0; i < 30 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const targetId = preferId !== undefined && pc.candidates?.includes(preferId) ? preferId : pc.candidates?.[0]
        const res = pc.kind === "target"
            ? { type: "resolveChoice" as const, ...(targetId !== undefined ? { instanceId: targetId } : {}) }
            : pc.kind === "option"
              ? { type: "resolveChoice" as const, ...(pc.options?.[0] !== undefined ? { option: pc.options[0] } : {}) }
              : { type: "resolveChoice" as const, ...(pc.cardIndices?.[0] !== undefined ? { cardIndex: pc.cardIndices[0] } : {}) }
        const err = handleAction(s, pc.pid, res)
        assert(err === null, `選択に応答できる（${err}）`)
    }
}

console.log("=== N9: 並べられたアンLv2がいる間、バトルで破壊されたアタッカーが同じ状態で残る ===")
{
    const s = game("u31-n9-revive")
    const attacker = put(s, "p1", AN_IDOL, 3) // Lv2 BP4000
    const an = put(s, "p1", AN, 2) // Lv2
    const blocker = put(s, "p2", TSURU, 3) // Lv3 BP7000
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    answer(s, an.instanceId) // マイユニット確認＋並べる相手
    assert(an.linedUpUntilAttackEnd === true, "並べられたアンに印が付く")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    answer(s)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    answer(s)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === attacker.instanceId), "破壊されたアタッカーがフィールドに残る")
    assert(attacker.isRested === false, "マイユニットで回復した状態のまま残る")
    assert(an.linedUpUntilAttackEnd === undefined, "アタックが終わると印が消える")
}

console.log("=== N9 動かない: アンLv1では残らない ===")
{
    const s = game("u31-n9-lv1")
    const attacker = put(s, "p1", AN_IDOL, 3)
    const an = put(s, "p1", AN, 1) // Lv1
    const blocker = put(s, "p2", TSURU, 3)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    answer(s, an.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    answer(s)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    answer(s)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === attacker.instanceId), "Lv1ではアタッカーは破壊される")
}

console.log("=== N9: 並べられたショコがいる間、バトル破壊で手札のプリティアニマルズを無償召喚できる ===")
{
    const s = game("u31-n9-shoko")
    const attacker = put(s, "p1", SHOKO_IDOL, 2) // Lv1 BP2000
    const shoko = put(s, "p1", SHOKO, 1)
    const blocker = put(s, "p2", TSURU, 3)
    s.players.p1.hand = [AN] // コスト1・プリティアニマルズ
    s.players.p1.trashCards = [SHOKO] // 033の「トラッシュから手札に戻す」対象（無いと並べること自体をしない）
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    answer(s, shoko.instanceId)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    answer(s)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    answer(s) // 召喚確認＋手札選択
    assert(s.players.p1.field.spirits.some((x) => x.cardId === AN), "手札のアンが無償召喚される")
    assert(!s.players.p1.hand.includes(AN), "手札から出ている")
}

console.log("=== N10: 相手の全体BP-を、選んだ1体だけ無効にする ===")
{
    const s = game("u31-n10")
    const tsuru = put(s, "p1", TSURU, 1) // Lv1 BP3000
    const a = put(s, "p1", VANILLA, 1)
    const b = put(s, "p1", VANILLA, 1)
    const opp = put(s, "p2", VANILLA, 1)
    const bpA = effectiveBp(s, "p1", a)
    // 相手の効果「相手のスピリットすべてをこのターンの間BP-1000」
    resolveAction(s, "p2", opp, { type: "timedEffect", content: [{ type: "bp", amount: -1000 }], duration: "turn", all: true, side: "opponent" })
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", a) === Math.max(0, bpA - 1000), "無効化前はBP-1000を受ける")
    assert(effectiveBp(s, "p1", b) === Math.max(0, bpA - 1000), "もう1体も受ける")
    // フラッシュ起動：手札のマジックを破棄して a を選ぶ
    const magicId = "BS01-114"
    assert(getCard(magicId).type === "magic", "手札に置く札はマジック")
    s.players.p1.hand = [magicId]
    handleAction(s, "p1", { type: "nextPhase" }) // attack
    handleAction(s, "p1", { type: "attack", instanceId: b.instanceId })
    answer(s)
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: tsuru.instanceId, effectId: "BSC23-034-e1" })
    assert(err === null, `フラッシュ起動できる（${err}）`)
    answer(s, a.instanceId)
    assert(effectiveBp(s, "p1", a) === bpA, "選んだ1体だけBPが戻る")
    assert(effectiveBp(s, "p1", b) === Math.max(0, bpA - 1000), "他の個体はBP-1000のまま")
    assert(!s.players.p1.hand.includes(magicId), "手札のマジックを破棄している")
    void MAGIC
}
