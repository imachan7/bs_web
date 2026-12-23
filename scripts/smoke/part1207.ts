// smoke パート1207（ブロック時の BP+ の残り：ブロックしている間ずっと効く。2026-12-04 ユーザー確認。アタック時は part1206）
import { assert, bpGainOf, createGame, createInstance, fireTrigger, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const NEXUS = "BS01-098"
const VANILLA = "BS01-002" // Lv1=1コア・Lv2=2コア・Lv3=3コア
const COST6 = "BS02-023" // コスト6
const FRANCIS = "BS03-092"
const GOLEM = "BS04-068"
const OSELOADER = "BS19-044"
const MISSILIS = "BS20-031"
const NEGA = "BS20-034"
const BISON = "BS22-035"
const ULDEF = "BS25-028"
const VTWIN = "P13-23"
const FENRIR = "BS04-041"
const BUFFALO = "BS18-035"
const CLONE = "SJ14-10"

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [[FRANCIS, "島持ちのフランシス"], [GOLEM, "アイアン・ゴレム"], [OSELOADER, "高速機獣オセローダー"], [MISSILIS, "ミサイリス"], [NEGA, "ネガ・サーベルタイガー"], [BISON, "ダーク・バイソン"], [ULDEF, "生還者ウル・ディフェンダー"], [VTWIN, "ダーク・ライオライダーVツイン"], [FENRIR, "フェンリルキャノンMk-II"], [BUFFALO, "バッファロング・ビル"], [CLONE, "アルティメット・クーロン"], [VANILLA, "ロクケラトプス"], [COST6, "双蛇ヒュドラム"]]
    for (const [id, n] of names) assert(getCard(id).name === n, `${id} は ${n}`)
    assert(getCard(COST6).cost === 6, "双蛇ヒュドラムはコスト6")
    for (const id of [OSELOADER, MISSILIS, NEGA, BISON, ULDEF, VTWIN, FENRIR, BUFFALO, CLONE]) assert(getCard(id).effects.some((e) => e.kind === "aura"), `${id} は BP+ を aura にした`)
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function setCores(s: GameState, inst: CardInstance, n: number): void {
    inst.cores = n
    refreshLevelAsOverrides(s)
}
// p2 のスピリットがアタックし、me がブロックしている
function block(s: GameState, me: CardInstance, attacker: CardInstance): void {
    s.battle = { attackerInstanceId: attacker.instanceId, blockerInstanceId: me.instanceId } as never
}
function declareBlock(s: GameState, me: CardInstance, attacker: CardInstance): void {
    block(s, me, attacker)
    fireTrigger(s, "p1", me, "onBlock", undefined, attacker.instanceId)
}

console.log("=== 1. 「〜することで BP+」：BS03-092・BS04-068 ===")
{
    const s = game("francis")
    s.players.p1.hand = [NEXUS]
    const me = put(s, "p1", FRANCIS, 1)
    const atk = put(s, "p2", VANILLA, 1)
    declareBlock(s, me, atk)
    assert(bpGainOf(s, me) === 5000 && s.players.p1.hand.length === 0, "ネクサスを捨てて BP+5000")
    const s2 = game("francis-nopay")
    s2.players.p1.hand = [VANILLA]
    const me2 = put(s2, "p1", FRANCIS, 1)
    declareBlock(s2, me2, put(s2, "p2", VANILLA, 1))
    assert(bpGainOf(s2, me2) === 0, "ネクサスが無ければ払えず付かない")
    const s3 = game("golem")
    s3.players.p1.hand = [NEXUS]
    const me3 = put(s3, "p1", GOLEM, 3)
    declareBlock(s3, me3, put(s3, "p2", VANILLA, 1))
    assert(bpGainOf(s3, me3) === 4000, "ゴレム：BP+4000")
    s3.battle = null
    s3.timedEffects = s3.timedEffects.filter((r) => r.until !== "battle")
    assert(bpGainOf(s3, me3) === 0, "バトルが終われば消える")
}

console.log("=== 2. 【連鎖】の前半（aura・ブロックしている間）：6枚 ===")
{
    const cases: [string, string, number, number, number][] = [
        // cardId, 名前, Lv条件を満たすコア数, Lv条件を外すコア数（0＝外せない）, 増分
        [OSELOADER, "オセローダー", 2, 1, 4000],
        [MISSILIS, "ミサイリス", 1, 0, 3000],
        [BISON, "バイソン", 1, 0, 4000],
        [ULDEF, "ウル・ディフェンダー", 1, 0, 2000],
        [VTWIN, "Vツイン", 1, 0, 3000],
    ]
    for (const [id, name, ok, ng, gain] of cases) {
        const s = game(id)
        const me = put(s, "p1", id, ok)
        const atk = put(s, "p2", VANILLA, 1)
        assert(bpGainOf(s, me) === 0, `${name}：ブロックしていない間は +0`)
        block(s, me, atk)
        assert(bpGainOf(s, me) === gain, `${name}：ブロックしている間 +${gain}（宣言の処理より前から）`)
        fireTrigger(s, "p1", me, "onBlock", undefined, atk.instanceId)
        assert(bpGainOf(s, me) === gain && s.timedEffects.length === 0, `${name}：誘発しても重ならず、期間つき効果も残さない`)
        s.battle = { attackerInstanceId: me.instanceId } as never
        assert(bpGainOf(s, me) === 0, `${name}：アタック側では +0`)
        if (ng > 0) {
            block(s, me, atk)
            setCores(s, me, ng)
            assert(bpGainOf(s, me) === 0, `${name}：Lv が外れると止まる`)
            setCores(s, me, ok)
            assert(bpGainOf(s, me) === gain, `${name}：Lv に戻ると効く`)
        }
    }
    const s = game("nega")
    const me = put(s, "p1", NEGA, 2)
    block(s, me, put(s, "p2", VANILLA, 1))
    assert(bpGainOf(s, me) === 2000, "ネガ・サーベルタイガー：自分のスピリット1体 → +2000")
    put(s, "p1", VANILLA, 1)
    assert(bpGainOf(s, me) === 4000, "スピリットが増えれば数え直す")
    setCores(s, me, 1)
    assert(bpGainOf(s, me) === 0, "Lv1 では止まる")
}

console.log("=== 3. BS04-041：同じ Lv のスピリットをブロックしているとき ===")
{
    const s = game("fenrir")
    const me = put(s, "p1", FENRIR, 3) // Lv2
    const atk = put(s, "p2", VANILLA, 2) // Lv2
    block(s, me, atk)
    assert(bpGainOf(s, me) === 3000, "同じ Lv2 → +3000")
    setCores(s, atk, 1)
    assert(bpGainOf(s, me) === 0, "相手が Lv1 になると止まる（数え直す）")
    setCores(s, me, 1)
    assert(bpGainOf(s, me) === 3000, "自分も Lv1 なら再び同じ Lv")
    s.battle = { attackerInstanceId: me.instanceId } as never
    assert(bpGainOf(s, me) === 0, "ブロックしていなければ +0")
}

console.log("=== 4. BS18-035：コスト6以上の相手のスピリットをブロックしているとき ===")
{
    const s = game("buffalo")
    const me = put(s, "p1", BUFFALO, 2)
    const big = put(s, "p2", COST6, 1)
    block(s, me, big)
    assert(bpGainOf(s, me) === 10000, "コスト6 → +10000")
    const small = put(s, "p2", VANILLA, 1)
    block(s, me, small)
    assert(bpGainOf(s, me) === 0, "コスト1 の相手なら +0")
    block(s, me, big)
    setCores(s, me, 1)
    assert(bpGainOf(s, me) === 0, "Lv1 では止まる")
}

console.log("=== 5. SJ14-10：Uトリガーがヒットしている間（アルティメット） ===")
{
    const s = game("clone")
    const me = put(s, "p1", CLONE, 1)
    block(s, me, put(s, "p2", VANILLA, 1))
    assert(bpGainOf(s, me) === 0, "ヒット前：+0")
    s.battle!.uTriggerHitters = [me.instanceId]
    assert(bpGainOf(s, me) === 8000, "ヒット後：+8000")
    s.battle = { ...s.battle!, blockerInstanceId: null }
    assert(bpGainOf(s, me) === 0, "ブロックしていなければ +0")
    const e1 = getCard(CLONE).effects.find((e) => e.id === "SJ14-10-e1")
    assert(e1?.kind === "triggered" && JSON.stringify(e1).includes("uTrigger") && !JSON.stringify(e1).includes("8000"), "Uトリガーを行う誘発は残り、BP+ は持たない")
}

console.log("すべてのチェックに合格しました 🎉（part1207）")
