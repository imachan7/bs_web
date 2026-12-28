// smoke パート2188（#2396 1本目 BS48・SD49・SD51 創界神に触れる7枚）
import { assert, autoPickTarget, createGame, createInstance, fireTrigger, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const RED_GW = "SD43-CP01" // 馬神 弾（赤1色の創界神）
const PURPLE_GW = "BS44-X08" // 創界神オシリス（紫1色）
const BLUE_GW = "BS45-X09" // 創界神セト（青1色）
const GREEN_GW = "BS45-X07" // 創界神ヘルメス（緑1色）
const KODO5 = "BS10-X06" // 天蠍神騎スコル・スピア（光導・コスト5）
const SHIRYU6 = "SD34-008" // 水晶龍アメジスト・ドラゴン（死竜・コスト6）
const SEIRYU8 = "BSC24-011" // 宇宙恐竜ハイパーゼットン（星竜・コスト8）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 30
    s.players.p2.reserve = 30
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}
type Inst = ReturnType<typeof createInstance>
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): Inst {
    const inst = createInstance(cardId, s.turn, cores)
    const f = s.players[pid].field
    if (getCard(cardId).type === "ultimate") f.ultimates.push(inst)
    else if (getCard(cardId).nexusKind === "grandwalker") f.grandwalkers.push(inst)
    else if (getCard(cardId).type === "nexus") f.nexuses.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function toAttack(s: GameState): void {
    if (s.phase === "main") handleAction(s, s.turnPlayer, { type: "nextPhase" })
}
function passTo(s: GameState, pid: PlayerId): void {
    let guard = 0
    while (s.isFlashTiming && s.priorityPlayer !== pid && guard++ < 10) {
        if (handleAction(s, s.priorityPlayer, { type: "pass" })) break
    }
}
function answerOptions(s: GameState, pick: (o: string) => boolean): void {
    for (let g = 0; g < 20 && s.pendingChoice; g++) {
        const ch = s.pendingChoice
        const option = ch.options?.find(pick) ?? ch.options?.[0]
        const cand = autoPickTarget(ch)
        const err = handleAction(s, ch.pid, option !== undefined ? { type: "resolveChoice", option } : cand ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" })
        assert(err === null, `選択に答えられる: ${err} ${JSON.stringify(ch.options)}`)
    }
}

console.log("=== 前提 ===")
{
    assert(getCard("BS48-011").name === "手裏剣竜サイガニア" && getCard("BS48-019").name === "ムトゥードラゴン", "011・019")
    assert(getCard("BS48-062").name === "アマハイドラ" && getCard("BS48-X02").name === "破壊神龍ヴァルドラム", "062・X02")
    assert(getCard("BS48-XX02").nexusKind === "grandwalker" && getCard("SD49-X04").nexusKind === "grandwalker", "XX02・SD49-X04 は創界神")
    assert(getCard("SD51-X01").name === "超神星龍ジークヴルム・ノヴァX", "SD51-X01")
    assert(getCard(RED_GW).colors.join() === "red" && getCard(PURPLE_GW).colors.join() === "purple" && getCard(BLUE_GW).colors.join() === "blue" && getCard(GREEN_GW).colors.join() === "green", "1色創界神")
    assert(getCard(KODO5).family.includes("光導") && getCard(KODO5).cost === 5, "光導コスト5")
    assert(getCard(SHIRYU6).family.includes("死竜") && getCard(SHIRYU6).cost === 6, "死竜コスト6")
    assert(getCard(SEIRYU8).family.includes("星竜") && getCard(SEIRYU8).cost === 8, "星竜コスト8")
}

console.log("=== BS48-011 召喚時：創界神の数だけ破壊・赤/青創界神にコア ===")
{
    const s = game("2188-011")
    const gw = put(s, "p1", BLUE_GW, 1)
    put(s, "p1", GREEN_GW, 1)
    put(s, "p2", VANILLA, 1); put(s, "p2", VANILLA, 1); put(s, "p2", VANILLA, 1)
    const me = put(s, "p1", "BS48-011", 1)
    fireTrigger(s, "p1", me, "onSummon")
    assert(s.players.p2.field.spirits.length === 1, `創界神2つで2体破壊（残り${s.players.p2.field.spirits.length}）`)
    assert(gw.cores === 2, "破壊したとき赤/青の創界神にコア1個")
    const s2 = game("2188-011b")
    put(s2, "p2", VANILLA, 1)
    const me2 = put(s2, "p1", "BS48-011", 1)
    fireTrigger(s2, "p1", me2, "onSummon")
    assert(s2.players.p2.field.spirits.length === 1, "創界神が無ければ破壊しない")
    // Lv2疲労状態は相手スピリットの効果を受けない（破壊効果で確かめる）
    const s3 = game("2188-011c")
    const me3 = put(s3, "p1", "BS48-011", 3)
    me3.isRested = true
    const opp = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp, { type: "destroy", count: 1, filter: { maxBp: 99999 } })
    assert(s3.players.p1.field.spirits.some((x) => x.instanceId === me3.instanceId), "Lv2疲労状態は相手スピリットの効果を受けない")
}

console.log("=== BS48-019 召喚時：前半だけ／後半だけ／両方／どちらもなし ===")
for (const mode of ["hand", "gw", "both", "none"] as const) {
    const s = game(`2188-019-${mode}`, true)
    const gw = put(s, "p1", PURPLE_GW, 1)
    s.players.p1.hand = [VANILLA]
    const me = put(s, "p1", "BS48-019", 1)
    fireTrigger(s, "p1", me, "onSummon")
    const want = mode === "hand" ? "手札1枚" : mode === "gw" ? "紫1色" : mode === "both" ? "両方" : "どちらも行わない"
    answerOptions(s, (o) => o.includes(want))
    const draws = mode === "both" ? 2 : mode === "none" ? 0 : 1
    assert(s.players.p1.tegamotoFaceDown.length === (mode === "hand" || mode === "both" ? 1 : 0), `${mode}: 手札を裏向きで手元`)
    assert(gw.cores === (mode === "gw" || mode === "both" ? 0 : 1), `${mode}: 紫創界神のコア`)
    assert(s.players.p1.hand.length === 1 - (mode === "hand" || mode === "both" ? 1 : 0) + draws, `${mode}: ドロー${draws}枚`)
}

console.log("=== BS48-019 死竜が相手の効果で離れるとき：裏向き手元だけ除外して残す ===")
{
    const s = game("2188-019revive")
    put(s, "p1", "BS48-019", 1)
    const a = put(s, "p1", SHIRYU6, 1)
    const b = put(s, "p1", SHIRYU6, 1)
    a.isRested = true
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA]
    s.players.p1.tegamoto = [VANILLA]
    const opp = put(s, "p2", VANILLA, 1)
    resolveAction(s, "p2", opp, { type: "destroy", all: true, filter: { family: "死竜", cost: { min: 6 } } })
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === SHIRYU6).length === 2, "裏向き2枚除外で2体残る")
    assert(s.players.p1.tegamotoFaceDown.length === 0 && s.players.p1.tegamoto.length === 1, "表向き手元は数えない・動かさない")
    assert(s.players.p1.excludedCards.length === 2, "除外した2枚は除外領域へ")
    assert(a.isRested && !b.isRested, "同じ状態で残る")
    // 表向きしか無ければ残せない
    const s2 = game("2188-019revive2")
    put(s2, "p1", "BS48-019", 1)
    put(s2, "p1", SHIRYU6, 1)
    s2.players.p1.tegamoto = [VANILLA, VANILLA]
    const opp2 = put(s2, "p2", VANILLA, 1)
    resolveAction(s2, "p2", opp2, { type: "destroy", count: 1, filter: { family: "死竜" } })
    assert(s2.players.p1.field.spirits.filter((x) => x.cardId === SHIRYU6).length === 0, "表向き手元だけでは残せない")
    assert(s2.players.p1.tegamoto.length === 2 && s2.players.p1.excludedCards.length === 0, "表向きは除外されない")
    // 手札に戻るときも残せる（alsoOnReturn leave）
    const s3 = game("2188-019revive3")
    put(s3, "p1", "BS48-019", 1)
    put(s3, "p1", SHIRYU6, 1)
    s3.players.p1.tegamotoFaceDown = [VANILLA]
    const opp3 = put(s3, "p2", VANILLA, 1)
    resolveAction(s3, "p2", opp3, { type: "return", to: "hand", count: 1, filter: { family: "死竜" } })
    assert(s3.players.p1.field.spirits.filter((x) => x.cardId === SHIRYU6).length === 1, "手札に戻るときも裏向き1枚除外で残る")
}

console.log("=== BS48-062 アタック時破壊＋コア／赤・青創界神疲労で回復 ===")
{
    const s = game("2188-062")
    const me = put(s, "p1", "BS48-062", 4) // Lv2
    put(s, "p2", KODO5, 1) // コスト5
    put(s, "p2", SEIRYU8, 1) // コスト8
    fireTrigger(s, "p1", me, "onAttack")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.cardId === SEIRYU8, "このスピリットのコスト以下の相手スピリット1体を破壊")
    assert(me.cores === 5, "破壊したときボイドからコア1個")
    const s2 = game("2188-062b", true)
    const me2 = put(s2, "p1", "BS48-062", 4)
    me2.isRested = true
    const gw = put(s2, "p1", BLUE_GW, 1)
    fireTrigger(s2, "p1", me2, "onAttack")
    answerOptions(s2, (o) => o.includes("発動") || o.includes("疲労"))
    assert(!me2.isRested && gw.isRested, "青の創界神を疲労させて回復")
    const s3 = game("2188-062c", true)
    const me3 = put(s3, "p1", "BS48-062", 4)
    me3.isRested = true
    const gw3 = put(s3, "p1", GREEN_GW, 1)
    fireTrigger(s3, "p1", me3, "onAttack")
    answerOptions(s3, () => true)
    assert(me3.isRested && !gw3.isRested, "緑の創界神では回復できない")
}

console.log("=== BS48-X02 煌臨時全破壊・裏向き4枚で自分は残る ===")
for (const faceDown of [0, 4]) {
    const s = game(`2188-x02-${faceDown}`)
    const host = put(s, "p1", SHIRYU6, 1)
    const own = put(s, "p1", VANILLA, 1)
    const ownUlt = put(s, "p1", "BS24-062", 1) // アルティメット・ダークウィッチ
    put(s, "p1", "BS01-099", 1) // 通常ネクサス
    put(s, "p2", VANILLA, 1)
    put(s, "p2", "BS01-099", 1)
    put(s, "p2", RED_GW, 1)
    s.players.p1.tegamotoFaceDown = Array.from({ length: faceDown }, () => VANILLA)
    s.players.p1.hand = ["BS48-X02"]
    s.players.p1.soulCore = { zone: "reserve" }
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "ホストアタック")
    passTo(s, "p1")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(err === null, `死竜コスト6以上に神煌臨: ${err}`)
    assert(host.cardId === "BS48-X02", "重なった")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.nexuses.length === 0, "相手のスピリット/ネクサスすべて破壊")
    assert(s.players.p2.field.grandwalkers.length === 1, "創界神ネクサスは破壊されない")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === own.instanceId) === (faceDown >= 4), faceDown >= 4 ? "裏向き4枚で自分のスピリットは残る" : "裏向きが足りなければ自分のスピリットも破壊")
    assert((s.players.p1.field.nexuses.length === 1) === (faceDown >= 4), faceDown >= 4 ? "自分のネクサスも残る" : "自分のネクサスも破壊")
    assert(!s.players.p1.field.ultimates.some((x) => x.instanceId === ownUlt.instanceId), "自分のアルティメットは裏向き枚数によらず破壊される")
}

console.log("=== BS48-X02 アタック中フラッシュ：裏向き4枚除外でライフをトラッシュへ ===")
{
    const s = game("2188-x02flash", true)
    const me = put(s, "p1", "BS48-X02", 3) // Lv2
    s.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA, VANILLA]
    s.players.p1.tegamoto = [VANILLA]
    const lifeBefore = s.players.p2.life
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    passTo(s, "p1")
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS48-X02-e3" })
    assert(err === null, `フラッシュ発揮: ${err}`)
    answerOptions(s, () => true)
    assert(s.players.p2.life === lifeBefore - 1 && s.players.p2.trashCores >= 1, "相手ライフのコア1個をトラッシュへ")
    assert(s.players.p1.tegamotoFaceDown.length === 0 && s.players.p1.tegamoto.length === 1 && s.players.p1.excludedCards.length === 4, "裏向き4枚だけ除外")
    // 表向き4枚＋裏向き3枚では発揮できない（除外もしない）
    const s2 = game("2188-x02flash2", true)
    const me2 = put(s2, "p1", "BS48-X02", 3)
    s2.players.p1.tegamotoFaceDown = [VANILLA, VANILLA, VANILLA]
    s2.players.p1.tegamoto = [VANILLA, VANILLA, VANILLA, VANILLA]
    toAttack(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    passTo(s2, "p1")
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS48-X02-e3" })
    assert(err2 !== null, "裏向き3枚では発揮できない")
    assert(s2.players.p1.excludedCards.length === 0 && s2.players.p1.tegamotoFaceDown.length === 3, "除外もしない")
}

console.log("=== BS48-XX02 神技5：光導コスト5以上1体につき1体デッキ下／0体では発揮できない ===")
{
    const s = game("2188-xx02", true)
    const gw = put(s, "p1", "BS48-XX02", 5)
    put(s, "p1", KODO5, 1); put(s, "p1", KODO5, 1)
    put(s, "p2", VANILLA, 1); put(s, "p2", VANILLA, 1); put(s, "p2", VANILLA, 1)
    const dummy = put(s, "p1", VANILLA, 1)
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: dummy.instanceId })
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS48-XX02-e1" }) === null, "神技5発揮")
    answerOptions(s, () => true)
    assert(s.players.p2.field.spirits.length === 1, `光導2体で2体デッキ下（残り${s.players.p2.field.spirits.length}）`)
    assert(gw.cores === 0, "コア5個ボイド")
    for (const [name, own, opp] of [["own0", 0, 2], ["opp0", 1, 0], ["oppShort", 2, 1]] as const) {
        const g = game(`2188-xx02-${name}`, true)
        const gw2 = put(g, "p1", "BS48-XX02", 5)
        for (let i = 0; i < own; i++) put(g, "p1", KODO5, 1)
        for (let i = 0; i < opp; i++) put(g, "p2", VANILLA, 1)
        const d = put(g, "p1", VANILLA, 1)
        toAttack(g)
        handleAction(g, "p1", { type: "attack", instanceId: d.instanceId })
        passTo(g, "p1")
        const err = handleAction(g, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BS48-XX02-e1" })
        assert(err !== null, `${name}: 発揮できない（${err}）`)
        assert(gw2.cores === 5, `${name}: コアも払わない`)
    }
}

console.log("=== BS48-XX02 神域：ライフ減少で手札/手元の光導を1コスト召喚 ===")
{
    const s = game("2188-xx02domain", true)
    put(s, "p1", "BS48-XX02", 5) // Lv2
    s.players.p1.hand = [KODO5]
    s.players.p1.reserve = 10
    const opp = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    toAttack(s)
    handleAction(s, "p2", { type: "attack", instanceId: opp.instanceId })
    passTo(s, "p2")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" })
    answerOptions(s, (o) => o.includes("スコル") || o.includes("召喚"))
    assert(s.players.p1.field.spirits.some((x) => x.cardId === KODO5), "ライフが減ったとき光導コスト5を召喚")
}

console.log("=== SD49-X04 軽減6色・神技3・神域 ===")
{
    const s = game("2188-sd49x04")
    put(s, "p1", VANILLA, 1) // 赤シンボル
    s.players.p1.hand = ["SD49-X04"]
    s.players.p1.reserve = 10
    const err = handleAction(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(err === null, `赤シンボルで軽減して配置: ${err}`)
    assert(s.players.p1.reserve === 9, `配置コスト2が軽減1で1支払い（リザーブ${s.players.p1.reserve}）`)
    const s2 = game("2188-sd49x04b", true)
    const gw = put(s2, "p1", "SD49-X04", 3)
    put(s2, "p2", VANILLA, 1)
    const dummy = put(s2, "p1", VANILLA, 1)
    const handBefore = s2.players.p1.hand.length
    toAttack(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: dummy.instanceId })
    passTo(s2, "p1")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "SD49-X04-e2" }) === null, "神技3発揮")
    answerOptions(s2, () => true)
    assert(s2.players.p2.field.spirits.length === 0 && s2.players.p1.hand.length === handBefore + 1 && gw.cores === 0, "BP8000以下を破壊して1枚ドロー")
    const s3 = game("2188-sd49x04c")
    put(s3, "p1", "SD49-X04", 6) // Lv2
    const atk = put(s3, "p1", SEIRYU8, 1) // 星竜（対象外）
    const kodo6 = put(s3, "p1", "SD49-004", 1) // 光導コスト6
    const blk = put(s3, "p2", VANILLA, 1)
    toAttack(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: kodo6.instanceId })
    passTo(s3, "p1")
    handleAction(s3, "p1", { type: "pass" })
    handleAction(s3, "p2", { type: "block", instanceId: blk.instanceId })
    assert(!kodo6.isRested, "神域：本来コスト6以上の光導がブロックされたら回復")
    assert(atk.isRested === false, "前提：アタックしていない個体は回復状態のまま")
}

console.log("=== SD51-X01 煌臨時ライフ5・超界放4 ===")
{
    const s = game("2188-sd51x01")
    const host = put(s, "p1", SEIRYU8, 1)
    // 超星の星竜ホストにするため系統を足す代わりに、超星スピリットを別に置いても煌臨元は星竜のまま。
    // ここでは煌臨元が超星でない場合にライフが増えないことを先に確かめる
    s.players.p1.life = 3
    s.players.p1.hand = ["SD51-X01"]
    s.players.p1.soulCore = { zone: "reserve" }
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "星竜コスト6以上に煌臨")
    assert(s.players.p1.life === 3, "煌臨元が超星でなければライフは増えない")
    const s2 = game("2188-sd51x01b", true)
    const me = put(s2, "p1", "SD51-X01", 3) // Lv2
    const gw = put(s2, "p1", RED_GW, 4)
    put(s2, "p2", VANILLA, 1); put(s2, "p2", VANILLA, 1)
    const lifeBefore = s2.players.p2.life
    toAttack(s2)
    handleAction(s2, "p1", { type: "attack", instanceId: me.instanceId })
    answerOptions(s2, (o) => o === "2" || o.includes("発動"))
    assert(s2.players.p2.field.spirits.length === 0, "BP合計15000まで破壊")
    assert(gw.cores === 0 && me.cores >= 7, "赤の創界神のコア4個をこのスピリットに置く")
    assert(s2.players.p2.life === lifeBefore - 2, "相手ライフのコア2個をボイドへ")
    const s3 = game("2188-sd51x01c", true)
    const me3 = put(s3, "p1", "SD51-X01", 3)
    const gw3 = put(s3, "p1", GREEN_GW, 4)
    put(s3, "p2", VANILLA, 1)
    const life3 = s3.players.p2.life
    toAttack(s3)
    handleAction(s3, "p1", { type: "attack", instanceId: me3.instanceId })
    answerOptions(s3, () => true)
    assert(gw3.cores === 4 && s3.players.p2.life === life3, "緑の創界神のコアでは超界放できない")
}

console.log("すべてのチェックに合格しました 🎉（part2188）")
