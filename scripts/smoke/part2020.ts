// smoke パート2020（#2125 BSC33-029・044：timedEffect target:"self"＋duration:"nextOwnStart" の免疫。
// docs/design/SDBSC47_PLAN_basic.md 029-2・029-3・044-2・044-3）
import {
    act,
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { timedEffectComboError } from "../../server/src/logic/actions/timedEffect"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）
const WIEZE = "BSC33-029" // ［学園制服］ウィーゼ・Z・サンダー（黄・コスト1・制服）
const ASIA = "BSC33-044" // ［学園制服］アーシア（黄・コスト3・制服）
const SHINKOU = "PX16-01" // 古の神皇 豹のブライガン（系統：神皇）

// 系統：「制服」を持たない「ウィーゼ・Z・サンダー」は未実装なので名前だけ同じテスト用カードで確かめる
const T_WIEZE = "TEST-BSC33U03-WIEZE"
CARD_DB.set(T_WIEZE, {
    ...getCard(VANILLA), cardId: T_WIEZE, name: "［子ウィーゼ］ウィーゼ・Z・サンダー",
    family: ["詩姫", "衣装"], effects: [],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(WIEZE).name === "［学園制服］ウィーゼ・Z・サンダー" && getCard(WIEZE).effects.length === 2, "029 は学園制服ウィーゼ・2エントリ")
    assert(getCard(ASIA).name === "［学園制服］アーシア" && getCard(ASIA).effects.length === 2, "044 は学園制服アーシア・2エントリ")
    assert(getCard(WIEZE).family.includes("制服") && getCard(ASIA).family.includes("制服"), "029・044 は系統：制服")
    assert(getCard(SHINKOU).family.includes("神皇"), "SHINKOU は系統：神皇")
    assert(!getCard(T_WIEZE).family.includes("制服"), "テスト用ウィーゼは制服を持たない")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.tegamoto = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function answerAll(s: GameState, prefer?: string): void {
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = (prefer && pc.options?.find((o) => o.includes(prefer)))
                ?? (prefer === "しない" ? undefined : pc.options?.find((o) => o.includes("発動する")) ?? pc.options?.[0])
            // 任意の確認は選択肢が「発動する」だけの形があり、断るのは option なしの resolveChoice
            act(s, pc.pid, opt === undefined ? { type: "resolveChoice" } : { type: "resolveChoice", option: opt })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
}

const immuneRecord = (s: GameState, inst: CardInstance) =>
    s.timedEffects.some((r) => r.until === "nextOwnStart" && r.target.kind === "instance" &&
        r.target.instanceId === inst.instanceId && r.content.some((c) => c.type === "immune"))

console.log("=== 1. 029-2：召喚時に疲労させることで次の自分のスタートステップまで相手の効果を受けない ===")
{
    const s = game("029a", true)
    s.players.p1.hand = [WIEZE]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, "発動する")
    const me = s.players.p1.field.spirits.find((i) => i.cardId === WIEZE)!
    assert(me.isRested, "029-2: 召喚時に自身を疲労させる")
    assert(immuneRecord(s, me), "029-2: nextOwnStart の免疫記録が個体に付く")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, me.instanceId)
    assert(s.players.p1.field.spirits.includes(me), "029-2: 相手の破壊効果を受けない")
    endTurn(s) // 相手のターン
    assert(s.turnPlayer === "p2" && immuneRecord(s, me), "029-2: 相手のターンでも免疫が続く")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, me.instanceId)
    assert(s.players.p1.field.spirits.includes(me), "029-2: 相手のターンでも破壊されない")
    endTurn(s) // 次の自分のスタートステップ
    assert(s.turnPlayer === "p1" && !immuneRecord(s, me), "029-2: 次の自分のスタートステップで免疫が切れる")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, me.instanceId)
    assert(!s.players.p1.field.spirits.includes(me), "029-2: 切れた後は相手の破壊効果を受ける")
}
{
    // 任意なので断れる
    const s = game("029b", true)
    s.players.p1.hand = [WIEZE]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, "しない")
    const me = s.players.p1.field.spirits.find((i) => i.cardId === WIEZE)!
    assert(!me.isRested && !immuneRecord(s, me), "029-2: 断れば疲労せず免疫も付かない")
}

console.log("=== 2. 044-2：同じ免疫。フィールドを離れたら新しい個体には付かない ===")
{
    const s = game("044a", true)
    s.players.p1.hand = [ASIA]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, "発動する")
    const me = s.players.p1.field.spirits.find((i) => i.cardId === ASIA)!
    assert(me.isRested && immuneRecord(s, me), "044-2: 召喚時に疲労して免疫が付く")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, me.instanceId)
    assert(s.players.p1.field.spirits.includes(me), "044-2: 相手の破壊効果を受けない")
    // 自分の効果で手札に戻して出し直すと、免疫は付いていない
    resolveAction(s, "p1", me, { type: "return", to: "hand", target: "self" })
    assert(!s.players.p1.field.spirits.includes(me) && s.players.p1.hand.includes(ASIA), "044-2: 手札に戻る")
    const idx = s.players.p1.hand.indexOf(ASIA)
    act(s, "p1", { type: "summon", handIndex: idx })
    answerAll(s, "しない")
    const again = s.players.p1.field.spirits.find((i) => i.cardId === ASIA)!
    assert(again.instanceId !== me.instanceId && !immuneRecord(s, again), "044-2: 出し直した個体に免疫は付かない")
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, again.instanceId)
    assert(!s.players.p1.field.spirits.includes(again), "044-2: 出し直した個体は破壊される")
}

console.log("=== 3. 029-3：アタック時に手札に戻すことで制服でないウィーゼを無償召喚 ===")
{
    const s = game("029c", true)
    const me = put(s, "p1", WIEZE, 1)
    s.players.p1.hand = [T_WIEZE]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s, "発動する")
    assert(s.players.p1.hand.includes(WIEZE), "029-3: アタックした自身は手札に戻る")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === T_WIEZE), "029-3: 制服でないウィーゼをコストを支払わずに召喚する")
}
{
    // 手札に制服のウィーゼしか無ければ召喚できない
    const s = game("029d", true)
    const me = put(s, "p1", WIEZE, 1)
    s.players.p1.hand = [WIEZE]
    s.phase = "attack"
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    answerAll(s, "発動する")
    assert(s.players.p1.field.spirits.includes(me), "029-3: 制服のウィーゼしか無ければ手札に戻らない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === WIEZE, "029-3: 手札の制服ウィーゼは召喚されない")
}

console.log("=== 4. 044-3：Lv2･Lv3 制服が相手によって離れるときドロー（重複しない） ===")
{
    const s = game("044b")
    put(s, "p1", ASIA, 2) // Lv2
    put(s, "p1", ASIA, 2) // 2体いても重複しない
    const ally = put(s, "p1", WIEZE, 1)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { cost: { max: 1 } } }, ally.instanceId, undefined, "magic")
    assert(!s.players.p1.field.spirits.includes(ally), "044-3: 制服の味方が相手の効果で破壊される")
    assert(s.players.p1.hand.length === handBefore + 1, "044-3: 2体いてもドローは1枚だけ")
}
{
    // Lv1では発揮しない
    const s = game("044c")
    put(s, "p1", ASIA, 1) // Lv1
    const ally = put(s, "p1", WIEZE, 1)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { cost: { max: 1 } } }, ally.instanceId, undefined, "magic")
    assert(!s.players.p1.field.spirits.includes(ally) && s.players.p1.hand.length === handBefore,
        "044-3: Lv1ではドローしない")
}
{
    // 自分の効果で戻したときは発揮しない
    const s = game("044d")
    put(s, "p1", ASIA, 2)
    const ally = put(s, "p1", WIEZE, 1)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", ally, { type: "return", to: "hand", target: "self" })
    assert(s.players.p1.hand.length === handBefore + 1 && s.players.p1.hand.includes(WIEZE),
        "044-3: 自分の効果で戻したときはドローしない（増えたのは戻ったカードだけ）")
}

console.log("=== 5. 受けられない組み合わせの検査（validate:cards が使う判定） ===")
{
    assert(timedEffectComboError({ duration: "nextOwnStart", target: "self", content: [{ type: "immune" }] }) === null,
        "検査: target:self＋nextOwnStart＋immune は受けられる")
    assert(timedEffectComboError({ duration: "nextRefresh", target: "self", content: [{ type: "immune" }] }) !== null,
        "検査: target:self＋nextRefresh＋immune は落ちる")
    assert(timedEffectComboError({ duration: "nextOwnStart", side: "own", content: [{ type: "immune" }] }) !== null,
        "検査: 1体指定の nextOwnStart＋immune は落ちる")
    assert(timedEffectComboError({ duration: "nextOwnStart", target: "self", content: [{ type: "bp" }] }) !== null,
        "検査: bp の nextOwnStart は落ちる（ターンに化ける）")
    assert(timedEffectComboError({ duration: "battle", side: "own", content: [{ type: "keyword" }] }) !== null,
        "検査: keyword の battle は落ちる（ターン固定）")
    assert(timedEffectComboError({ duration: "turn", side: "own", content: [{ type: "immune" }] }) === null,
        "検査: 1体指定の turn＋immune は受けられる")
}

console.log("=== 6. 同型の既存カード BS36-072：battle＋noBpCompareDestroy が置ける ===")
{
    const s = game("072a")
    const me = put(s, "p1", SHINKOU, 1)
    resolveAction(s, "p1", null, {
        type: "timedEffect", content: [{ type: "noBpCompareDestroy" }],
        duration: "battle", side: "own", count: 1, filter: { family: ["神皇", "十冠"] },
    } as never)
    assert(s.timedEffects.some((r) => r.until === "battle" && r.target.kind === "instance" &&
        r.target.instanceId === me.instanceId && r.content.some((c) => c.type === "noBpCompareDestroy")),
        "BS36-072: このバトルの間BP比べでは破壊されない記録が付く")
}

console.log("すべてのチェックに合格しました 🎉（part2020）")
