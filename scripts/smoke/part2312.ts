// smoke パート2312（BS50-033 天空勇士シュネア・イーグル：創界神ネクサスを含む重疲労・緑1色の神話ブレイヴの合体条件無視。docs/design/REST_PARTS_gw6.md G50-8〜10）
import { assert, autoPickTarget, createGame, createInstance, getCard, handleAction, placeBurst, refreshLevelAsOverrides, resolveAction, runTurnStart, endTurn } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { braveHostKindMatches } from "../../shared/rules/keywordState"
import { instBaseCost } from "../../shared/rules/level"
import { braveCombineCandidates } from "../../shared/summon"

const SHUNEA = "BS50-033"
const HORUS_EDGE = "BS48-077" // 緑1色の神話ブレイヴ・合体条件はアルティメット
const KAMUI = "BS22-X07" // 緑1色・神話でない・コスト6以上
const ADARA = "BS29-058" // 緑1色・神話でない・アルティメット条件
const GRAND_DEVA = "BS48-X07" // 緑を含む6色の神話ブレイヴ・コスト6以上
const RIEN = "BS13-X05" // 合体条件を無視して合体できる（色の絞りなし）
const GW_A = "BS44-X07" // 創界神アポローン
const ULT = "BS47-082" // コスト4のアルティメット
const VANILLA = "BS01-002"
const LIFE_BURST = "BS15-076" // ライフ減少後バースト（2ドロー）

console.log("=== 前提: カードの機械確認 ===")
{
    const greenOnly = (id: string) => getCard(id).colors.join() === "green"
    assert(getCard(SHUNEA).name === "天空勇士シュネア・イーグル" && getCard(SHUNEA).cost === 5, "033はコスト5")
    assert(greenOnly(HORUS_EDGE) && getCard(HORUS_EDGE).braveKind === "saga", "ホル＝エッジは緑1色の神話")
    assert(greenOnly(KAMUI) && getCard(KAMUI).braveKind === "normal", "カムイ・ハヤテは緑1色で神話でない")
    assert(greenOnly(ADARA) && getCard(ADARA).braveKind === "normal", "アダーラは緑1色で神話でない")
    assert(getCard(GRAND_DEVA).colors.length === 6 && getCard(GRAND_DEVA).braveKind === "saga", "グラン・デーヴァは多色の神話")
    assert(getCard(GW_A).name.startsWith("創界神") && getCard(ULT).type === "ultimate" && getCard("BS20-069").name === "入道雲連峰", "創界神・アルティメット・入道雲連峰")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, zone: "spirits" | "ultimates" | "grandwalkers", cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 選択待ちを先頭の候補で答え切る（任意の確認は option の先頭）
function drain(s: GameState, seen: string[] = [], offered: string[] = []): void {
    for (let i = 0; s.pendingChoice && i < 30; i++) {
        const p = s.pendingChoice
        seen.push(p.prompt)
        offered.push(...p.candidates)
        const id = autoPickTarget(p)
        const action =
            id !== undefined ? { type: "resolveChoice" as const, instanceId: id }
            : p.options?.length ? { type: "resolveChoice" as const, option: p.options[0]! }
            : p.cardIndices?.length ? { type: "resolveChoice" as const, cardIndex: p.cardIndices[0]! }
            : { type: "resolveChoice" as const }
        const err = handleAction(s, p.pid, action)
        if (err !== null) throw new Error(`${p.prompt}: ${err}`)
    }
}

function summonCase(s: GameState, hand: string[]) {
    const oppSp = put(s, "p2", "spirits", VANILLA)
    const oppUlt = put(s, "p2", "ultimates", ULT)
    const oppGw = put(s, "p2", "grandwalkers", GW_A, 4)
    s.players.p1.hand = [SHUNEA, ...hand]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "033を召喚")
    return { oppSp, oppUlt, oppGw }
}

for (const interactive of [false, true]) {
    console.log(`=== 033-1: 神話ブレイヴを無償召喚して3つ重疲労（対話=${interactive}） ===`)
    const s = game(`033-1-${interactive}`, interactive)
    const { oppSp, oppUlt, oppGw } = summonCase(s, [HORUS_EDGE])
    const prompts: string[] = []
    drain(s, prompts)
    assert(!s.players.p1.hand.includes(HORUS_EDGE), "ホル＝エッジを召喚した")
    const all = [oppSp, oppUlt, oppGw]
    assert(all.every((i) => i.isRested && i.heavyRested === true), "スピリット・アルティメット・創界神ネクサスが重疲労")
    endTurn(s)
    assert(all.every((i) => i.isRested && i.heavyRested === undefined), "相手のリフレッシュステップでは3つとも疲労状態まで")
    endTurn(s)
    endTurn(s)
    assert(all.every((i) => !i.isRested), "次の相手のリフレッシュステップで回復する")
}
{
    const s = game("033-1-interactive-choice", true)
    const { oppSp, oppUlt, oppGw } = summonCase(s, [HORUS_EDGE])
    const extraSp = put(s, "p2", "spirits", VANILLA)
    const prompts: string[] = []
    const offered: string[] = []
    drain(s, prompts, offered)
    assert(prompts.some((p) => p.includes("創界神ネクサス")), "候補が4つ以上のときは重疲労の対象を選ぶ欄が出る")
    assert(offered.includes(oppGw.instanceId), "創界神ネクサスが候補に含まれる")
    assert([oppSp, oppUlt, oppGw, extraSp].filter((i) => i.heavyRested === true).length === 3, "4つから3つが重疲労する")
}

console.log("=== 033-1: 動かない場面と2つだけの場面 ===")
{
    const s = game("033-1-nosummon")
    const { oppSp, oppUlt, oppGw } = summonCase(s, [KAMUI])
    drain(s)
    assert(s.players.p1.hand.includes(KAMUI), "神話でないブレイヴは召喚できない")
    assert([oppSp, oppUlt, oppGw].every((i) => !i.isRested), "召喚しなければ重疲労しない")
}
{
    const s = game("033-1-two")
    const sp = put(s, "p2", "spirits", VANILLA)
    const gw = put(s, "p2", "grandwalkers", GW_A, 4)
    gw.isRested = true // 疲労状態の創界神も対象になる
    s.players.p1.hand = [SHUNEA, HORUS_EDGE]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "033を召喚")
    drain(s)
    assert(sp.heavyRested === true && gw.heavyRested === true, "2つしかなければ2つ（疲労状態の創界神も重疲労）")
    resolveAction(s, "p2", gw, { type: "refreshGrandwalkers", pick: { side: "own" }, all: true })
    assert(gw.isRested && gw.heavyRested === undefined, "効果の回復1回では疲労状態まで")
    resolveAction(s, "p2", gw, { type: "refreshGrandwalkers", pick: { side: "own" }, all: true })
    assert(!gw.isRested, "2回目で回復する")
}
{
    const s = game("033-1-already-heavy", true)
    const gw = put(s, "p2", "grandwalkers", GW_A, 4)
    gw.isRested = true
    gw.heavyRested = true
    const sps = [1, 2, 3].map(() => put(s, "p2", "spirits", VANILLA))
    s.players.p1.hand = [SHUNEA, HORUS_EDGE]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "033を召喚")
    const offered: string[] = []
    drain(s, [], offered)
    assert(!offered.includes(gw.instanceId), "重疲労状態の創界神は候補に出ない")
    assert(sps.every((i) => i.heavyRested === true), "スピリット3体が重疲労")
}

// 入道雲連峰 Lv2「自分の効果で相手のスピリットを疲労させたとき、コアを置く」は、創界神ネクサスの重疲労では働かない
for (const [zone, cardId, gain] of [["spirits", VANILLA, 1], ["grandwalkers", GW_A, 0]] as const) {
    const s = game(`033-1-notspirit-${zone}`)
    const cloud = createInstance("BS20-069", s.turn, 5)
    s.players.p1.field.nexuses.push(cloud)
    put(s, "p2", zone, cardId, 4)
    s.players.p1.hand = [SHUNEA, HORUS_EDGE]
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "033を召喚")
    drain(s)
    const cores = s.players.p1.field.spirits.find((i) => i.cardId === SHUNEA)!.cores
    assert(cores === 1 + gain, `${getCard(cardId).name}の重疲労でボイドから増えるコアは${gain}個`)
}

console.log("=== 033-2: 合体できる相手 ===")
{
    const s = game("033-2-combine")
    const me = put(s, "p1", "spirits", SHUNEA)
    const other = put(s, "p1", "spirits", VANILLA)
    assert(braveCombineCandidates(s, "p1", HORUS_EDGE).join() === me.instanceId, "ホル＝エッジは033にだけ合体できる")
    for (const id of [GRAND_DEVA, KAMUI, ADARA]) assert(!braveCombineCandidates(s, "p1", id).includes(me.instanceId), `${getCard(id).name}の条件は無視できない`)
    const brave = put(s, "p1", "spirits", HORUS_EDGE)
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: other.instanceId }) !== null, "ほかのスピリットとは合体できない")
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: me.instanceId }) === null, "033と合体できる")
    assert(instBaseCost(me) === 10, "アルティメット用でもアタック時でないコスト0は働かない")
    for (const e of getCard(HORUS_EDGE).effects) {
        if (e.kind === "globalConstraint" && e.id === "BS48-077-e1") assert(!braveHostKindMatches(s, "p1", brave, e), "e1（コスト0）は当たらない")
        if (e.kind === "fieldEvent") assert(!braveHostKindMatches(s, "p1", brave, e), "創界神ネクサス用の効果は当たらない")
    }
}

// attacker に HORUS_EDGE を合体させてアタックし、相手のライフ減少後バーストが発動したかを返す
function burstAfterAttack(hostId: string): boolean {
    const s = game(`burst-${hostId}`)
    const me = put(s, "p1", "spirits", hostId)
    const br = put(s, "p1", "spirits", HORUS_EDGE, 0)
    s.phase = "main"
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: br.instanceId, hostInstanceId: me.instanceId }) === null, `${getCard(hostId).name}と合体`)
    placeBurst(s, "p2", LIFE_BURST)
    s.phase = "attack"
    const life = s.players.p2.life
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
    for (let i = 0; s.battle && i < 10; i++) {
        if (s.pendingChoice) drain(s)
        else if (s.isFlashTiming) handleAction(s, s.priorityPlayer, { type: "pass" })
        else handleAction(s, "p2", { type: "takeLife" })
    }
    drain(s)
    assert(s.players.p2.life < life, "ライフが減った")
    return s.players.p2.burst !== LIFE_BURST
}

console.log("=== 033-2: 『このアルティメットのアタック時』 ===")
{
    assert(!burstAfterAttack(SHUNEA), "033のアタック中は相手のバーストは発動できない")
    assert(burstAfterAttack(RIEN), "ignoreBraveCondition だけのスピリット（BS13-X05）では働かず、バーストが発動する")
}

console.log("すべてのチェックに合格しました 🎉（part2312）")
