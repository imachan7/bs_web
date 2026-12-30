// smoke パート2210（BS45-051 ラムディエル：ライフ1コスト支払い召喚と無償召喚制限・BS45-X08 イシス神域 Q22889）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const TENREI = "BS45-049" // エジットの天使ハビエル（天霊・BP3000）
const GODSEEKER = "BS45-047" // ゴッドシーカー エジットの天使メヘトエル（無償召喚制限）
const RAM = "BS45-051" // 神世界紀行 土の熾天使ラムディエル
const ISIS = "BS45-X08" // 創界神イシス

assert(getCard(RAM).name === "神世界紀行 土の熾天使ラムディエル", "RAMはラムディエル")
assert(getCard(GODSEEKER).name === "ゴッドシーカー エジットの天使メヘトエル", "GODSEEKERはメヘトエル")
assert(getCard(ISIS).name === "創界神イシス", "ISISは創界神イシス")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "P1", p2: "P2" }, { p1: "red", p2: "white" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.interactiveTargets = true
    enableSoulCore(s)
    s.players.p1.hand = [RAM]
    s.players.p2.hand = []
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, id: string, cores = 1) {
    const inst = createInstance(id, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, id: string, cores: number) {
    const inst = createInstance(id, 1, cores)
    s.players[pid].field[getCard(id).nexusKind === "grandwalker" ? "grandwalkers" : "nexuses"].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function castRam(s: GameState, targetId: string): void {
    const atk = s.players.p1.field.spirits[0]!
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: targetId })
    // 対象選択が先に立つ場面では対象を選んで召喚確認まで進める
    for (let i = 0; i < 5 && s.pendingChoice?.kind === "target"; i++) {
        const pc = s.pendingChoice
        const pick = pc.candidates.includes(targetId) ? targetId : pc.candidates[0]!
        handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pick })
    }
}

console.log("=== 1. 無償召喚制限下でもライフ1コスト支払って召喚できる ===")
{
    const s = game("ram-restricted")
    put(s, "p1", VANILLA)
    const seeker = put(s, "p2", GODSEEKER)
    const target = put(s, "p2", TENREI)
    castRam(s, target.instanceId)
    const pc = s.pendingChoice
    assert(pc?.kind === "option" && (pc.options ?? []).some((o) => o.includes("召喚")), `制限下でも召喚確認が出る (pending=${pc?.kind} ${pc?.prompt})`)
    if (pc?.options) {
        const hit = pc.options.find((o) => o.includes("召喚"))!
        handleAction(s, "p1", { type: "resolveChoice", option: hit })
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RAM), "ラムディエルが召喚された")
    assert(s.players.p1.life === 4, "ライフ1コストを支払った")
    void seeker
}

console.log("=== 2. イシスLv2神域はラムディエルのライフ支払いでは発揮しない（Q22889） ===")
{
    const s = game("ram-isis")
    put(s, "p1", VANILLA)
    putNexus(s, "p1", ISIS, 5) // Lv2
    const target = put(s, "p2", TENREI)
    castRam(s, target.instanceId)
    const pc = s.pendingChoice
    if (pc?.options) {
        const hit = pc.options.find((o) => o.includes("召喚"))!
        handleAction(s, "p1", { type: "resolveChoice", option: hit })
    }
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RAM), "ラムディエルが召喚された（神域場面）")
    assert(s.players.p1.life === 4, "自分のライフは1減った")
    assert(s.players.p2.life === 5, "相手ライフは減らない（Q22889：フィールドの天霊ではない）")
}

console.log("=== 3. フィールドの天霊の効果で自分のライフが減れば神域は発揮する ===")
{
    const s = game("isis-field-tenrei")
    s.players.p1.hand = []
    putNexus(s, "p1", ISIS, 5) // Lv2
    const tenrei = put(s, "p1", TENREI)
    resolveAction(s, "p1", tenrei, { type: "removeCores", side: "own", from: ["life"], to: "reserve", target: "spread", count: 1, lifeAsEffect: true }, undefined, ["yellow"], "spirit")
    assert(s.players.p1.life === 4, "自分のライフは1減った（フィールドの天霊）")
    assert(s.players.p2.life === 4, "相手ライフも1減る（神域が発揮）")
}

console.log("すべてのチェックに合格しました 🎉（part2210）")
