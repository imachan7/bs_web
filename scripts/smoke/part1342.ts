// smoke パート1342（BSC18-u07：新部品 F25＝2体と数える重みを条件の数え方にも通す、
// F28＝自分のバーストは破棄されない。issue #1080）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { activeConstraints, checkAuraCondition } from "../../shared/rules"
import { burstConditionMet } from "../../server/src/logic/keywords/burst"

const LYRA = "CP14-X21" // 双星の歌姫ライラ姉妹（詩姫・衣装）
const AZILUS = "CP14-X22" // 智剣の歌姫アジルス（詩姫・衣装）
const WENDY = "BSC18-016" // ウェンディ・ケイト（詩姫・私服）
const VANILLA = "BS01-002" // ロクケラトプス（バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(LYRA).family.includes("詩姫") && getCard(AZILUS).family.includes("詩姫") && getCard(WENDY).family.includes("詩姫"), "3枚とも詩姫")
    assert(getCard(VANILLA).effect === "", "VANILLA はバニラ")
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

const immune = (s: GameState, inst: CardInstance): boolean =>
    activeConstraints(s, "p1", inst).some((c) => c.type === "immuneToEffects")

console.log("=== F25 CP14-X22-2 詩姫3体でもライラ姉妹を2体と数えて4体以上になり、自分のスピリットすべてが相手のスピリット/アルティメットの効果を受けない ===")
{
    const s = game("f25-on")
    const azilus = put(s, "p1", AZILUS, 2) // Lv2
    put(s, "p1", LYRA)
    const wendy = put(s, "p1", WENDY)
    refreshLevelAsOverrides(s)
    assert(immune(s, azilus) && immune(s, wendy), "詩姫3体（重み付き4体）で効果を受けない")
}

console.log("=== F25 効かない場面：ライラ姉妹がいなければ詩姫3体では成立しない／ネクサスの効果の数え方では2体と数えない ===")
{
    const s = game("f25-off")
    const azilus = put(s, "p1", AZILUS, 2)
    put(s, "p1", WENDY)
    put(s, "p1", WENDY)
    refreshLevelAsOverrides(s)
    assert(!immune(s, azilus), "詩姫3体（重みなし）では成立しない")

    const s2 = game("f25-nexus")
    put(s2, "p1", AZILUS, 2)
    put(s2, "p1", LYRA)
    put(s2, "p1", WENDY)
    refreshLevelAsOverrides(s2)
    const cond = { ownFamilyCountAtLeast: { family: "詩姫", count: 4 } } as const
    assert(checkAuraCondition(s2, "p1", cond, undefined, "spirit"), "スピリットの効果の数え方では4体以上")
    assert(!checkAuraCondition(s2, "p1", cond, undefined, "nexus"), "ネクサスの効果の数え方では3体のまま")
    assert(!checkAuraCondition(s2, "p1", cond, undefined, "magic"), "マジックの効果の数え方でも3体のまま")
}

console.log("=== F25 効かない場面：マジックのバーストの条件では CP14-X21 を1体と数える ===")
{
    const s = game("f25-burst-magic")
    put(s, "p1", AZILUS, 2)
    put(s, "p1", LYRA)
    put(s, "p1", WENDY)
    refreshLevelAsOverrides(s)
    const cond = { ownFamilyCountAtLeast: { family: "詩姫", count: 4 } } as const
    assert(burstConditionMet(s, "p1", cond, "spirit"), "スピリットのバーストの条件では2体と数えて4体以上")
    assert(!burstConditionMet(s, "p1", cond, "magic"), "マジックのバーストの条件では1体と数えて3体のまま")
}

console.log("=== F28 CP14-X22-3 Lv3・お互いのアタックステップ中、自分のバーストは破棄されない ===")
{
    const s = game("f28-on")
    put(s, "p1", AZILUS, 3) // Lv3
    s.players.p1.burst = VANILLA
    s.players.p1.burstSet = true
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    refreshLevelAsOverrides(s)
    const foe = put(s, "p2", VANILLA)
    resolveAction(s, "p2", foe, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p1.burst === VANILLA && s.players.p1.burstSet, "相手の効果でもバーストは破棄されない")
    resolveAction(s, "p1", s.players.p1.field.spirits[0]!, { type: "discard", from: "burst", side: "own", count: 1 })
    assert(s.players.p1.burst === VANILLA, "自分の効果でもバーストは破棄されない")
}

console.log("=== F28 効かない場面：Lv2 では守られない／メインステップでは守られない／相手のバーストは守られない ===")
{
    const s = game("f28-lv2")
    put(s, "p1", AZILUS, 2) // Lv2
    s.players.p1.burst = VANILLA
    s.players.p1.burstSet = true
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    refreshLevelAsOverrides(s)
    const foe = put(s, "p2", VANILLA)
    resolveAction(s, "p2", foe, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p1.burst === null, "Lv2 ではバーストは破棄される")

    const s2 = game("f28-main")
    put(s2, "p1", AZILUS, 3)
    s2.players.p1.burst = VANILLA
    s2.players.p1.burstSet = true
    s2.players.p2.burst = VANILLA
    s2.players.p2.burstSet = true
    refreshLevelAsOverrides(s2)
    const foe2 = put(s2, "p2", VANILLA)
    resolveAction(s2, "p2", foe2, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s2.players.p1.burst === null, "メインステップではバーストは破棄される")

    const s3 = game("f28-foe")
    put(s3, "p1", AZILUS, 3)
    s3.players.p2.burst = VANILLA
    s3.players.p2.burstSet = true
    assert(act(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    refreshLevelAsOverrides(s3)
    resolveAction(s3, "p1", s3.players.p1.field.spirits[0]!, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s3.players.p2.burst === null, "相手のバーストは守られない")
}

console.log("すべてのチェックに合格しました 🎉")
