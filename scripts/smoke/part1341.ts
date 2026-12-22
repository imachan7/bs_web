// smoke パート1341（BSC18-u06：新部品 F22＝期間つき記録の whileTargetMatches、F23＝TargetFilter.originalFamily。
// あわせて合体中のブレイヴの familyGrant target:"self" をホストへ届ける。issue #1068）
import { act, assert, createGame, createInstance, getCard, giveBp, refreshLevelAsOverrides, runTurnStart, spiritHasFamily } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"

const SANTA = "BSC18-036" // サンタコスチューム（合体条件：詩姫）
const WING = "BSC18-037" // ゴールデンウィングV（合体条件：コスト4以上）
const DIA_CROC = "BSC18-019" // ［レディークロコダイル］ダイヤ・ルーン（詩姫・衣装）
const WENDY = "BSC18-016" // ウェンディ・ケイト（詩姫・私服。Lv1 は効果なし）
const BELL = "BS01-089" // デュアルキャノン・ベル（コスト4・バニラ）
const VANILLA = "BS01-002" // ロクケラトプス（BP1000・バニラ）
const HADES = "BS01-031" // デス・ハーデス（BP4000・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DIA_CROC).family.includes("衣装") && !getCard(DIA_CROC).family.includes("私服"), "レディークロコダイルは元から衣装")
    assert(getCard(WENDY).family.includes("私服") && !getCard(WENDY).family.includes("衣装"), "ウェンディ・ケイトは元から私服で衣装でない")
    assert(getCard(BELL).effect === "" && getCard(BELL).cost === 4, "BELL はコスト4のバニラ")
    assert(getCard(HADES).effect === "" && getCard(HADES).levels[0]!.bp === 4000, "HADES はバニラ（BP4000）")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, host: CardInstance, braveId: string): void {
    attachBrave(s, "p1", host, createInstance(braveId, s.turn, 0))
    refreshLevelAsOverrides(s)
}

const toAttackStep = (s: GameState): void => {
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    refreshLevelAsOverrides(s)
}
const yellowAdded = (inst: CardInstance): number => (inst.symbolsAddedContinuous ?? []).filter((c) => c === "yellow").length

console.log("=== F23 BSC18-036-2 元から衣装のホストは自分のアタックステップに黄シンボル+1／私服のホストは衣装を与えられても増えない（Q20909） ===")
{
    const s = game("santa-costume")
    const croc = put(s, "p1", DIA_CROC)
    combine(s, croc, SANTA)
    assert(yellowAdded(croc) === 0, "メインステップでは追加されない")
    toAttackStep(s)
    assert(yellowAdded(croc) === 1, `元から衣装のホストに黄シンボル1つ（実際: ${yellowAdded(croc)}）`)

    const s2 = game("santa-casual")
    const wendy = put(s2, "p1", WENDY)
    combine(s2, wendy, SANTA)
    toAttackStep(s2)
    assert(spiritHasFamily(s2, "p1", wendy, "衣装"), "私服のホストは衣装を与えられている")
    assert(yellowAdded(wendy) === 0, "与えられた衣装では黄シンボルは追加されない")
}

console.log("=== BSC18-036-3 合体中のブレイヴの familyGrant はホストに届く：私服のホストは自分のアタックステップの間だけ衣装 ===")
{
    const s = game("santa-grant")
    const wendy = put(s, "p1", WENDY)
    combine(s, wendy, SANTA)
    assert(!spiritHasFamily(s, "p1", wendy, "衣装"), "メインステップでは衣装として数えない")
    toAttackStep(s)
    assert(spiritHasFamily(s, "p1", wendy, "衣装") && spiritHasFamily(s, "p1", wendy, "私服"), "アタックステップでは衣装としても数え、私服のまま")
}

console.log("=== F22 BSC18-037-2 BP6000以下を指定してこのターンブロックできない／BP7000 になったらブロックできる（Q20910） ===")
{
    const blockAfterAttack = (seed: string, raise: number): string | null => {
        const s = game(seed)
        const bell = put(s, "p1", BELL)
        combine(s, bell, WING)
        const foe = put(s, "p2", HADES)
        const hand = s.players.p1.hand.length
        toAttackStep(s)
        assert(act(s, "p1", { type: "attack", instanceId: bell.instanceId }) === null, "合体スピリットでアタック")
        assert(s.players.p1.hand.length === hand + 1, "1枚ドローした")
        if (raise > 0) giveBp(s, foe, raise)
        assert(act(s, "p2", { type: "pass" }) === null, "防御側パス")
        assert(act(s, "p1", { type: "pass" }) === null, "攻撃側パス")
        return act(s, "p2", { type: "block", instanceId: foe.instanceId })
    }
    assert(blockAfterAttack("wing-cant", 0) !== null, "BP4000 の指定された相手はブロックできない")
    assert(blockAfterAttack("wing-can", 3000) === null, "指定後に BP7000 になった相手はブロックできる")
}
