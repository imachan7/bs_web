// smoke パート1808（#1812：「ターンに1枚しか召喚できない」が召喚したスピリットが場を離れると効かなくなる）
// 制限を持つカードすべて（grep -l summonLimitBy data/cards/*.json = BS08-053・BS12-071・BS39-RV036）で、
// 1枚目が場を離れた後の2枚目が断られること／制限に合わないカードは数えないこと／次のターンは召喚できることを確かめる
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonDenial } from "../../shared/rules/summonGate"

const SANZO = "BS08-053" // 夢想法師サンゾール（青スピリット・コスト5。Lv2・3：相手はコスト4以下のスピリットをターンに1体しか召喚できない）
const HO_12 = "BS12-071" // 未完成の古代戦艦：帆（青ネクサス・コスト3。Lv2『相手のメインステップ』手札の効果記述ありスピリットはターンに1枚）
const HO_RV = "BS39-RV036" // 未完成の古代戦艦：帆（青ネクサス・コスト3。Lv2『相手のメインステップ』手札/手元の効果記述ありスピリット/アルティメットはターンに1枚）
const VANILLA0 = "BS01-001" // ゴラドン（赤スピリット・コスト0・バニラ）
const PRICEY = "BS16-053" // イルルヤンカッシュ（スピリット・コスト6・バニラ）
const EFFECT_SP = "BS39-002" // 丙の整備士メンテナンスドンキー（赤スピリット・コスト3・効果あり）
const ULT = "BS25-052" // アルティメット・ジークヴルム（赤アルティメット・コスト6・効果あり）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SANZO).name === "夢想法師サンゾール" && getCard(SANZO).type === "spirit", "BS08-053確認")
    assert(getCard(HO_12).name === "未完成の古代戦艦：帆" && getCard(HO_12).type === "nexus", "BS12-071確認")
    assert(getCard(HO_RV).name === "未完成の古代戦艦：帆" && getCard(HO_RV).type === "nexus", "BS39-RV036確認")
    assert(getCard(VANILLA0).cost === 0 && getCard(VANILLA0).effect === "", "ゴラドンはコスト0のバニラ")
    assert(getCard(PRICEY).cost === 6 && getCard(PRICEY).type === "spirit", "イルルヤンカッシュはコスト6のスピリット")
    assert(getCard(EFFECT_SP).effect !== "" && getCard(EFFECT_SP).type === "spirit", "BS39-002は効果ありスピリット")
    assert(getCard(ULT).effect !== "" && getCard(ULT).type === "ultimate", "BS25-052は効果ありアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA0)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA0)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function summoned(s: GameState, pid: PlayerId, cardId: string) {
    const inst = [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].find((i) => i.cardId === cardId)
    assert(inst !== undefined, `${getCard(cardId).name}が場にいる`)
    return inst!
}

function leaveField(s: GameState, pid: PlayerId, cardId: string): void {
    const inst = summoned(s, pid, cardId)
    destroySpirit(s, pid, inst.instanceId, "destroy", { sourcePid: pid === "p1" ? "p2" : "p1", sourceType: "magic" })
    assert(!s.players[pid].field.spirits.some((i) => i.instanceId === inst.instanceId), `${getCard(cardId).name}が場を離れた`)
}

// 次の自分のメインステップまで進める（相手のターンを挟む）
function nextOwnMain(s: GameState): void {
    endTurn(s)
    endTurn(s)
    assert(s.turnPlayer === "p1" && s.phase === "main", "次の自分のメインステップ")
}

console.log("=== 1. BS08-053 夢想法師サンゾール（コスト4以下はターンに1体） ===")
{
    const s = game("sanzo-leave")
    put(s, "p2", SANZO, 2) // Lv2
    s.players.p1.hand = [VANILLA0, VANILLA0, PRICEY]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "1体目のコスト0は召喚できる")
    leaveField(s, "p1", VANILLA0)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "場を離れた後でも2体目のコスト4以下は召喚できない")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 1 }) === null, "コスト5以上は制限を受けない")
    // 画面側（GameView）でも同じ答えになる
    const view = viewFor(s, { kind: "player", pid: "p1" })
    assert(summonDenial(view, { pid: "p1", cardId: VANILLA0, from: "hand", cause: "normal", paid: true }) !== null, "画面側でもコスト4以下は召喚できない")
    nextOwnMain(s)
    s.players.p1.hand = [VANILLA0]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "次のターンはコスト4以下を召喚できる")
}
{
    // 制限に合わないカード（コスト5以上）を先に召喚しても数えない
    const s = game("sanzo-pricey-first")
    put(s, "p2", SANZO, 2)
    s.players.p1.hand = [PRICEY, VANILLA0]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "コスト6を召喚できる")
    leaveField(s, "p1", PRICEY)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "コスト5以上は数えないので、コスト4以下を召喚できる")
}

console.log("=== 2. BS12-071 未完成の古代戦艦：帆（手札の効果記述ありスピリットはターンに1枚） ===")
{
    const s = game("ho12-leave")
    put(s, "p2", HO_12, 3) // Lv2
    s.players.p1.hand = [EFFECT_SP, EFFECT_SP, VANILLA0]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "1枚目の効果記述ありスピリットは召喚できる")
    leaveField(s, "p1", EFFECT_SP)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "場を離れた後でも2枚目の効果記述ありスピリットは召喚できない")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 1 }) === null, "効果の記述を持たないスピリットは制限を受けない")
    const view = viewFor(s, { kind: "player", pid: "p1" })
    assert(summonDenial(view, { pid: "p1", cardId: EFFECT_SP, from: "hand", cause: "normal", paid: true }) !== null, "画面側でも効果記述ありスピリットは召喚できない")
    nextOwnMain(s)
    s.players.p1.hand = [EFFECT_SP]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "次のターンは効果記述ありスピリットを召喚できる")
}
{
    // 制限に合わないカード（バニラ）を先に召喚しても数えない
    const s = game("ho12-vanilla-first")
    put(s, "p2", HO_12, 3)
    s.players.p1.hand = [VANILLA0, EFFECT_SP]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "バニラを召喚できる")
    leaveField(s, "p1", VANILLA0)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "バニラは数えないので、効果記述ありスピリットを召喚できる")
}

console.log("=== 3. BS39-RV036 未完成の古代戦艦：帆（手札/手元の効果記述ありスピリット/アルティメットはターンに1枚） ===")
{
    const s = game("horv-leave")
    put(s, "p2", HO_RV, 3) // Lv2
    put(s, "p1", VANILLA0, 1) // アルティメットの召喚条件（赤スピリット）
    s.players.p1.hand = [EFFECT_SP, VANILLA0]
    s.players.p1.tegamoto = [ULT]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "1枚目の効果記述ありスピリットは手札から召喚できる")
    leaveField(s, "p1", EFFECT_SP)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true }) !== null, "場を離れた後でも、手元から効果記述ありアルティメットは召喚できない")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "効果の記述を持たないスピリットは制限を受けない")
    const view = viewFor(s, { kind: "player", pid: "p1" })
    assert(summonDenial(view, { pid: "p1", cardId: ULT, from: "tegamoto", cause: "normal", paid: true }) !== null, "画面側でも手元の効果記述ありアルティメットは召喚できない")
    nextOwnMain(s)
    s.players.p1.tegamoto = [ULT]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true }) === null, "次のターンは手元から効果記述ありアルティメットを召喚できる")
}
{
    // 制限に合わないカード（バニラ）を先に召喚しても数えない
    const s = game("horv-vanilla-first")
    put(s, "p2", HO_RV, 3)
    s.players.p1.hand = [VANILLA0, EFFECT_SP]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "バニラを召喚できる")
    leaveField(s, "p1", VANILLA0)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "バニラは数えないので、効果記述ありスピリットを召喚できる")
}

console.log("すべてのチェックに合格しました 🎉（part1808）")
