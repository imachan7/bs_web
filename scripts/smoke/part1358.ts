// smoke パート1358（#1093 段2：アルティメット編までの未実装プロモ27枚で足した部品5つ）
// ①戻し残りの無償形 returnOnly（PX13 共通）②無償召喚禁止の kinds 軸（PX13-04）
// ③timedEffect の all＋cost（LM14-06「自分のアルティメットすべてをコスト6として扱う」）
// ④破壊時残りの trashCardsToHandAll コスト（PX14-05）⑤exhaust 予算の filter（PX14-08）
import { act, assert, createGame, createInstance, effectiveCost, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instHasCost } from "../../shared/rules"

const TIGER = "PX13-01" // 焔聖獣イグニス・ティーガー（相手の効果で戻るとき回復状態で残る）
const LEAN = "PX13-04" // 銀狼公バイ・レアン（お互い、無償でスピリットを召喚できない）
const SABER = "LM14-06" // アルティメット・セイバー・ベビー（召喚時、自分のアルティメットすべてをコスト6として扱う）
const GRIFFY = "PX14-05" // アルティメット・グリフィ・オール（破壊時、トラッシュの黄マジックすべてを手札に戻すことで残る）
const NEED = "PX14-08" // アルティメット・フォン・ニード（召喚時、BP合計20000まで相手のアルティメットを好きなだけ疲労）
const BABY = "CP14-01" // アルティメット・ジークフリード・ベビー（コスト4のアルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const YELLOW_MAGIC = "EX027" // 激翔（白/黄マジック）
const RED_MAGIC = "EX028" // 龍帝（赤/青マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TIGER).name === "焔聖獣イグニス・ティーガー" && getCard(TIGER).type === "spirit", "TIGERはスピリット")
    assert(getCard(LEAN).name === "銀狼公バイ・レアン" && getCard(LEAN).type === "spirit", "LEANはスピリット")
    assert(getCard(SABER).name === "アルティメット・セイバー・ベビー" && getCard(SABER).type === "ultimate", "SABERはアルティメット")
    assert(getCard(GRIFFY).name === "アルティメット・グリフィ・オール" && getCard(GRIFFY).type === "ultimate", "GRIFFYはアルティメット")
    assert(getCard(NEED).name === "アルティメット・フォン・ニード" && getCard(NEED).type === "ultimate", "NEEDはアルティメット")
    assert(getCard(BABY).type === "ultimate" && getCard(BABY).cost === 4, "BABYはコスト4のアルティメット")
    assert(getCard(YELLOW_MAGIC).type === "magic" && getCard(YELLOW_MAGIC).colors.includes("yellow"), "YELLOW_MAGICは黄マジック")
    assert(getCard(RED_MAGIC).type === "magic" && !getCard(RED_MAGIC).colors.includes("yellow"), "RED_MAGICは黄でないマジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== ①returnOnly：相手の効果で手札に戻されるとき、無償で回復状態で残る ===")
{
    const s = game("return-only-stay")
    const tiger = put(s, "p2", TIGER, 1)
    tiger.isRested = true
    resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1 })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tiger.instanceId), "手札に戻らずフィールドに残る")
    assert((tiger.isRested as boolean) === false, "回復状態で残る")
    assert(!s.players.p2.hand.includes(TIGER), "手札には入っていない")
}

console.log("=== ①returnOnly：デッキに戻されるときも残る／破壊されるときは残らない ===")
{
    const s = game("return-only-deck")
    const tiger = put(s, "p2", TIGER, 1)
    resolveAction(s, "p1", null, { type: "return", to: "deckBottom", count: 1 })
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === tiger.instanceId), "デッキに戻らず残る")

    const s2 = game("return-only-destroy")
    const tiger2 = put(s2, "p2", TIGER, 1)
    resolveAction(s2, "p1", null, { type: "destroy", count: 1 })
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === tiger2.instanceId), "破壊されるときは残らない")
}

console.log("=== ②kinds：PX13-04 がいると、効果でスピリットを無償召喚できない ===")
{
    const s = game("kinds-block")
    put(s, "p1", LEAN, 1)
    s.players.p2.hand = [VANILLA]
    resolveAction(s, "p2", null, { type: "summon", from: "hand" })
    assert(s.players.p2.field.spirits.length === 0, "無償召喚できない")
    assert(s.players.p2.hand.includes(VANILLA), "手札に残る")

    const s2 = game("kinds-absent")
    s2.players.p2.hand = [VANILLA]
    resolveAction(s2, "p2", null, { type: "summon", from: "hand" })
    assert(s2.players.p2.field.spirits.some((x) => x.cardId === VANILLA), "PX13-04 がいなければ無償召喚できる")
}

console.log("=== ②kinds：通常の召喚（コストを支払う）は止まらない ===")
{
    const s = game("kinds-normal")
    put(s, "p2", LEAN, 1)
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [VANILLA]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "通常の召喚はできる")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "召喚された")
}

console.log("=== ③timedEffect all+cost：自分のアルティメットすべてをコスト6として扱う ===")
{
    const s = game("timed-all-cost")
    const saber = put(s, "p1", SABER, 1)
    const baby = put(s, "p1", BABY, 1)
    const spirit = put(s, "p1", VANILLA, 1)
    assert(instHasCost(baby, 4) && !instHasCost(baby, 6), "前提: BABYはコスト4")
    resolveAction(s, "p1", saber, {
        type: "timedEffect",
        content: [{ type: "cost", amount: 0, setTo: 6 }],
        duration: "turn",
        side: "own",
        all: true,
        filter: { kinds: ["ultimate"] },
    })
    assert(instHasCost(baby, 6), "ほかのアルティメットもコスト6として扱う")
    assert(instHasCost(saber, 6), "発生源自身もコスト6として扱う")
    assert(instHasCost(spirit, 1) && !instHasCost(spirit, 6), "スピリットは変わらない")
    const late = put(s, "p1", BABY, 1)
    refreshLevelAsOverrides(s)
    assert(instHasCost(late, 6), "あとから場に出たアルティメットもコスト6として扱う")
}

console.log("=== ④trashCardsToHandAll：トラッシュの黄マジックすべてを手札に戻すことで疲労状態で残る ===")
{
    const s = game("trash-all-stay")
    const griffy = put(s, "p2", GRIFFY, 3) // Lv4
    s.players.p2.trashCards = [YELLOW_MAGIC, YELLOW_MAGIC, RED_MAGIC]
    s.players.p2.hand = []
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } })
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === griffy.instanceId), "破壊されずフィールドに残る")
    assert(griffy.isRested === true, "疲労状態で残る")
    assert(s.players.p2.hand.filter((id) => id === YELLOW_MAGIC).length === 2, "黄マジック2枚が手札に戻った")
    assert(s.players.p2.trashCards.includes(RED_MAGIC), "黄でないマジックはトラッシュに残る")
}

console.log("=== ④trashCardsToHandAll：黄マジックがトラッシュに無ければ残れない ===")
{
    const s = game("trash-all-none")
    const griffy = put(s, "p2", GRIFFY, 3) // Lv4
    s.players.p2.trashCards = [RED_MAGIC]
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { kinds: ["ultimate"] } })
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === griffy.instanceId), "最低1枚無いので破壊される")
}

console.log("=== ⑤exhaust予算のfilter：BP合計20000まで相手のアルティメットだけを疲労させる ===")
{
    const s = game("exhaust-budget-filter")
    const need = put(s, "p1", NEED, 1)
    const baby = put(s, "p2", BABY, 1) // Lv3 BP6000
    const spirit = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", need, {
        type: "exhaust",
        count: "any",
        budget: { by: "bp", amount: 20000 },
        filter: { kinds: ["ultimate"] },
    })
    assert(baby.isRested === true, "相手のアルティメットは疲労した")
    assert(spirit.isRested === false, "相手のスピリットは疲労しない")
}

console.log("=== ⑤exhaust予算のfilter：相手にアルティメットがいなければ誰も疲労しない ===")
{
    const s = game("exhaust-budget-none")
    const need = put(s, "p1", NEED, 1)
    const spirit = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", need, {
        type: "exhaust",
        count: "any",
        budget: { by: "bp", amount: 20000 },
        filter: { kinds: ["ultimate"] },
    })
    assert(spirit.isRested === false, "スピリットは疲労しない")
}


console.log("=== カバレッジ場面：PX13 共通の戻し残り（残り4枚） ===")
{
    for (const cardId of ["PX13-02", "PX13-03", "PX13-04", "PX13-05"]) {
        const s = game(`return-only-${cardId}`)
        const inst = put(s, "p2", cardId, 1)
        inst.isRested = true
        resolveAction(s, "p1", null, { type: "return", to: "hand", count: 1 })
        assert(s.players.p2.field.spirits.some((x) => x.instanceId === inst.instanceId) && (inst.isRested as boolean) === false, `${cardId} は回復状態で残る`)
    }
}

console.log("=== カバレッジ場面：PX13-03 スピリットすべての『アタック時』は発揮しない ===")
{
    const s = game("cattleya-suppress")
    put(s, "p2", "PX13-03", 1)
    const attacker = put(s, "p1", "LM14-01", 2) // Lv2『アタック時』1枚ドロー
    const handBefore = s.players.p1.hand.length
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタック")
    assert(s.players.p1.hand.length === handBefore, "『アタック時』ドローは発揮しない")
}

console.log("=== カバレッジ場面：PX14-03 【オンステージ】で召喚されたとき2枚ドロー ===")
{
    const s = game("px14-03-onstage")
    s.players.p1.hand = ["PX14-03"]
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "summon", from: "hand", summonedBy: "onstage" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "PX14-03"), "召喚された")
    assert(s.players.p1.hand.length === handBefore - 1 + 2, "2枚ドローした")
}

console.log("=== カバレッジ場面：PB14-X01 軽減シンボルを赤としても扱う ===")
{
    const s = game("pb14-x01-reduction")
    put(s, "p1", VANILLA, 1) // 赤シンボル1つ
    put(s, "p1", VANILLA, 1) // 赤シンボルもう1つ（黄シンボルは無い）
    assert(effectiveCost(s, "p1", getCard("PB14-X01")) === 2, "赤シンボル2つで軽減されコスト2")
}

console.log("すべてのチェックに合格しました 🎉（part1358）")
