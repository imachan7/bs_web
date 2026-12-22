// smoke パート1496（BSC20_24 u36：F49 同じライフ減少で手札の無償召喚候補を順に提示、
// F50 ownSpiritDestroyed で発生源自身の効果による破壊だけに絞る killerIsSelf。issue #1375）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const AGIRA = "BSC24-003" // カプセル怪獣アギラ
const REDKING = "BSC24-010" // どくろ怪獣レッドキング（Lv2=2コア）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(AGIRA).name === "カプセル怪獣アギラ" && getCard(AGIRA).type === "spirit", "AGIRAはカプセル怪獣アギラ")
    assert(getCard(REDKING).name === "どくろ怪獣レッドキング", "REDKINGはどくろ怪獣レッドキング")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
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

console.log("=== F49 対話: 同じライフ減少で手札の3枚を順に提示し、1枚断っても残り2枚を召喚できる ===")
{
    const s = game("f49-three-copies", true)
    s.turnPlayer = "p2"
    const attacker = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [AGIRA, AGIRA, AGIRA]
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(takeLifeAndResolve(s, "p1") === null, "ライフで受ける")
    // 1枚目を断り、2・3枚目を召喚する
    let prompts = 0
    for (let guard = 0; guard < 12 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if (pc.handFreeSummon) {
            prompts++
            if (prompts === 1) {
                assert(act(s, "p1", { type: "resolveChoice" }) === null, "1枚目を断る")
            } else {
                assert(act(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, `${prompts}枚目を召喚する`)
            }
        } else if (pc.kind === "option" && (pc.options ?? [])[0]?.startsWith("コア")) {
            assert(act(s, "p1", { type: "resolveChoice", option: pc.options![0]! }) === null, "置くコアを選ぶ")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt}`)
            break
        }
    }
    assert(prompts === 3, `3枚とも順に提示された（${prompts}回）`)
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === AGIRA).length === 2, "断らなかった2枚が召喚された")
    assert(s.players.p1.hand.filter((id) => id === AGIRA).length === 1, "断った1枚は手札に残る")
}

console.log("=== F49 動かない: 相手のメインステップに効果でライフが減っても提示されない ===")
{
    const s = game("f49-main-step", true)
    s.turnPlayer = "p2"
    s.phase = "main"
    const opp = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [AGIRA, AGIRA]
    resolveAction(s, "p2", opp, { type: "lifeCrush", dest: "reserve", count: 1 })
    assert(!s.pendingChoice?.handFreeSummon, "相手のメインステップでは提示されない")
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === AGIRA).length === 0, "召喚されない")
}

// レッドキングのアタック中フラッシュで起動効果を使い、指定した個体を破壊する
function redkingFlashDestroy(seed: string, targetSide: PlayerId): { s: GameState; king: ReturnType<typeof createInstance>; victim: ReturnType<typeof createInstance> } {
    const s = game(seed, true)
    s.turnPlayer = "p1"
    const king = put(s, "p1", REDKING, 3) // Lv2
    s.players.p1.soulCore = { zone: "instance", instanceId: king.instanceId }
    king.soulCoreOn = true
    const victim = put(s, targetSide, VANILLA, 1)
    if (targetSide === "p1") put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: king.instanceId }) === null, "レッドキングがアタックする")
    assert(king.isRested, "アタックで疲労した")
    // フラッシュ優先権が自分に来るまでパスする
    for (let guard = 0; guard < 6 && s.isFlashTiming && s.priorityPlayer !== "p1" && !s.pendingChoice; guard++) {
        assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュをパスする")
    }
    assert(act(s, "p1", { type: "activateAbility", instanceId: king.instanceId, effectId: "BSC24-010-e1" }) === null, "フラッシュ起動効果を使う")
    for (let guard = 0; guard < 12 && s.pendingChoice; guard++) {
        const pc = s.pendingChoice
        if ((pc.options ?? []).some((o) => o.includes("ソウルコア"))) {
            const label = pc.options!.find((o) => o.includes("ソウルコア"))!
            assert(act(s, "p1", { type: "resolveChoice", option: label }) === null, "ソウルコアで払う")
        } else if (pc.candidates.includes(victim.instanceId)) {
            assert(act(s, "p1", { type: "resolveChoice", instanceId: victim.instanceId }) === null, "破壊する対象を選ぶ")
        } else if (pc.kind === "option" && (pc.options ?? []).includes("発動する")) {
            assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
        } else {
            assert(false, `想定外の選択待ち: ${pc.prompt} / ${(pc.options ?? []).join("・")}`)
            break
        }
    }
    return { s, king, victim }
}

console.log("=== F50 対話: アタック中に自分のスピリットを自分の効果で破壊したら回復する ===")
{
    const { s, king, victim } = redkingFlashDestroy("f50-own-destroy", "p1")
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === victim.instanceId), "自分のスピリットが破壊された")
    assert(!king.isRested, "レッドキングが回復した")
}

console.log("=== F50 対話: アタック中に相手のスピリットを自分の効果で破壊しても回復する ===")
{
    const { s, king, victim } = redkingFlashDestroy("f50-opp-destroy", "p2")
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === victim.instanceId), "相手のスピリットが破壊された")
    assert(!king.isRested, "レッドキングが回復した")
}

console.log("=== F50 動かない: BP比べで相手を破壊しても回復しない ===")
{
    const s = game("f50-battle", true)
    s.turnPlayer = "p1"
    const king = put(s, "p1", REDKING, 3) // Lv2
    const blocker = put(s, "p2", VANILLA, 1)
    assert(act(s, "p1", { type: "attack", instanceId: king.instanceId }) === null, "アタックする")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "相手がブロックする")
    // フラッシュ②を閉じてBP比べへ
    for (let guard = 0; guard < 10 && s.isFlashTiming && s.battle && !s.pendingChoice; guard++) {
        assert(act(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュをパスする")
    }
    assert(!s.players.p2.field.spirits.some((i) => i.instanceId === blocker.instanceId), "ブロッカーはBP比べで破壊された")
    assert(king.isRested, "BP比べの破壊では回復しない")
}

console.log("すべてのチェックに合格しました 🎉（part1496）")
