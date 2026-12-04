// smoke パート1213（BS26 u06：スピリットの BP破壊上限の期間加算（004-2）・最高コスト破壊とライフ（X05-2）・次の相手のアタックステップ開始時まで回復できない（057-1・076-1）・BP破壊／疲労効果の対象変更（053-4・057-3）・ヒットしているバトルのマジック禁止（X05-3））
import { act, assert, createGame, createInstance, endTurn, getCard, lockedFor, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const ARO = "BS26-004"
const SISO = "BS26-053"
const EAGLET = "BS26-057"
const PRESS = "BS26-076"
const RAIO = "BS26-X05"
const V = "BS01-002"
const BP9 = "TEST-U06-BP9"
const C5 = "TEST-U06-C5"
const C8 = "TEST-U06-C8"
const ULT = "TEST-U06-ULT"
const RAIO_OTHER = "TEST-U06-RAIO-OTHER"
CARD_DB.set(BP9, { ...getCard(V), cardId: BP9, name: "BP9000", levels: [{ level: 1, cores: 1, bp: 9000 }], effects: [] } as never)
CARD_DB.set(C5, { ...getCard(V), cardId: C5, name: "コスト5", cost: 5, effects: [] } as never)
CARD_DB.set(C8, { ...getCard(V), cardId: C8, name: "コスト8", cost: 8, effects: [] } as never)
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "効果の無いU", effects: [], levels: [{ level: 3, cores: 1, bp: 3000 }] } as never)
CARD_DB.set(RAIO_OTHER, { ...getCard(RAIO), cardId: RAIO_OTHER, name: "次代を持たないライオドラス", family: ["獣頭"] } as never)
assert(getCard(ARO).name === "アロブレーダー" && getCard(SISO).name === "鳥星鎧シソバード" && getCard(EAGLET).name === "空星鎧イーグレット", "カードの確認")
assert(getCard(PRESS).name === "ハイプレッシャー" && getCard(RAIO).name === "次代獣王ライオドラス", "カードの確認")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => V)
        p.field.spirits = []
        p.field.nexuses = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
const actionOf = (cardId: string, effectId: string): EffectAction => {
    const e = getCard(cardId).effects.find((x) => x.id === effectId)
    if (!e || !("action" in e) || !e.action) throw new Error(`${effectId} に action が無い`)
    return e.action as EffectAction
}
const hasSpirit = (s: GameState, pid: PlayerId, inst: CardInstance) => s.players[pid].field.spirits.includes(inst)

console.log("=== 004-2：スピリット自身の BP破壊効果の上限を期間つきで足す ===")
for (const bonus of [true, false]) {
    const s = game(`aro-${bonus}`)
    const me = put(s, "p1", ARO, 3)
    const foe = put(s, "p2", BP9)
    if (bonus) resolveAction(s, "p1", me, actionOf(ARO, "BS26-004-e2"))
    resolveAction(s, "p1", me, actionOf(ARO, "BS26-004-e1"))
    assert(hasSpirit(s, "p2", foe) === !bonus, `上限+6000の記録が${bonus ? "あれば BP9000 を破壊できる" : "無ければ BP4000 以下だけ（BP9000 は残る）"}`)
}
{
    const s = game("aro-other")
    const me = put(s, "p1", ARO, 3)
    const other = put(s, "p1", V)
    const foe = put(s, "p2", BP9)
    resolveAction(s, "p1", me, actionOf(ARO, "BS26-004-e2"))
    resolveAction(s, "p1", other, { type: "destroy", count: 1, filter: { maxBp: 4000 } })
    assert(hasSpirit(s, "p2", foe), "別のスピリットの BP破壊効果の上限は上がらない")
}

console.log("=== X05-2：最もコストの高い相手のスピリットを破壊し、コスト8以上ならライフのコアをリザーブへ ===")
for (const top of [C8, C5]) {
    const s = game(`raio-${top}`)
    const me = put(s, "p1", V)
    const low = put(s, "p2", V)
    const high = put(s, "p2", top)
    const life = s.players.p2.life
    for (const a of (actionOf(RAIO, "BS26-X05-e1") as Extract<EffectAction, { type: "uTrigger" }>).hit) resolveAction(s, "p1", me, a)
    assert(hasSpirit(s, "p2", low) && !hasSpirit(s, "p2", high), "最もコストの高い1体だけ破壊する")
    assert(s.players.p2.life === life - (top === C8 ? 1 : 0), `コスト${top === C8 ? 8 : 5}を破壊したときのライフ（${s.players.p2.life}）`)
}

console.log("=== 057-1・076-1：次の相手のアタックステップ開始時まで回復できない ===")
{
    const s = game("eaglet-1")
    const me = put(s, "p1", V)
    const foe = put(s, "p2", V)
    resolveAction(s, "p1", me, actionOf(EAGLET, "BS26-057-e1"))
    assert(foe.isRested === true, "疲労した")
    endTurn(s)
    assert(s.turnPlayer === "p2" && foe.isRested === true, "相手のリフレッシュステップでも回復しない")
    assert(act(s, "p2", { type: "nextPhase" }) === null && s.phase === "attack", "相手がアタックステップへ")
    assert(!s.timedEffects.some((r) => r.until === "nextOpponentAttackStep"), "アタックステップ開始時に記録が消える")
}
{
    const s = game("eaglet-self")
    const me = put(s, "p1", V)
    const foe = put(s, "p2", V)
    resolveAction(s, "p1", me, actionOf(EAGLET, "BS26-057-e1"))
    assert(act(s, "p1", { type: "nextPhase" }) === null && s.phase === "attack" && s.timedEffects.some((r) => r.until === "nextOpponentAttackStep"), "自分のアタックステップ開始では消えない")
    assert(foe.isRested === true, "疲労のまま")
}
{
    const s = game("press-1")
    s.turnPlayer = "p2"
    s.phase = "attack"
    const ult = createInstance(ULT, 1, 1)
    s.players.p2.field.ultimates.push(ult)
    s.battle = { attackerInstanceId: ult.instanceId, blockerInstanceId: null } as never
    ult.isRested = true
    resolveAction(s, "p1", null, actionOf(PRESS, "BS26-076-e1"))
    assert(s.timedEffects.some((r) => r.until === "nextOpponentAttackStep" && r.target.kind === "instance" && r.target.instanceId === ult.instanceId), "バトルしている相手のアルティメットに記録が付く")
}

console.log("=== 053-4・057-3：BP破壊効果／疲労効果の対象をアルティメットに変更（効果ごとに確認） ===")
function answers(t: ScenarioCtx, pick: string): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.includes(pick) ? pick : (pc.options?.[0] ?? "") })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
for (const [kind, brave, action] of [
    ["bpDestroy", SISO, { type: "destroy", count: 1, filter: { maxBp: 4000 } }],
    ["exhaust", EAGLET, { type: "exhaust", count: 1 }],
] as const) {
    for (const change of [true, false]) {
        console.log(`  --- ${kind}：${change ? "アルティメットに変更する" : "変更しない"} ---`)
        scenario({
            name: `u06-switch-${kind}-${change}`,
            start: { turn: "me", phase: "main", interactive: true, me: { spirits: [{ card: V, label: "ホスト", brave: { card: brave } }] }, opp: { spirits: [{ card: V, label: "相手ス" }], ultimates: [{ card: ULT, label: "相手U" }] } },
            steps(t) {
                const host = t.inst("ホスト")
                const sp = t.inst("相手ス")
                const ult = t.inst("相手U")
                resolveAction(t.state, t.me, host, actionOf(brave, `${brave}-e2`))
                resolveAction(t.state, t.me, host, action as EffectAction)
                answers(t, change ? "アルティメットに変更する" : "変更しない")
                const hit = (i: CardInstance) => (kind === "exhaust" ? i.isRested === true : !t.state.players[t.opp].field.spirits.includes(i) && !t.state.players[t.opp].field.ultimates.includes(i))
                assert(hit(ult) === change && hit(sp) === !change, `対象は${change ? "アルティメット" : "スピリット"}`)
            },
            expect: [],
            ignore: /.*/,
        })
    }
}
{
    // 記録が無ければ確認は出ない
    const s = game("switch-none")
    s.interactiveTargets = true
    const host = put(s, "p1", V)
    put(s, "p2", V)
    resolveAction(s, "p1", host, { type: "exhaust", count: 1 })
    assert(s.pendingChoice?.kind !== "option" || !s.pendingChoice.options?.includes("アルティメットに変更する"), "記録が無いときは変更の確認を出さない")
}

console.log("=== X05-3：次代のアルティメットの U トリガーがヒットしているバトルの間、相手はマジックを使えない ===")
for (const [label, ultCard, cores, hit, locked] of [
    ["Lv4・次代・ヒット", RAIO, 2, true, true],
    ["ヒットしていない", RAIO, 2, false, false],
    ["Lv3 では効かない", RAIO, 1, true, false],
    ["次代を持たない", RAIO_OTHER, 2, true, false],
] as const) {
    console.log(`  --- ${label} ---`)
    scenario({
        name: `u06-x05-3-${label}`,
        start: { turn: "me", phase: "attack", me: { ultimates: [{ card: ultCard, label: "U", cores }] }, opp: { spirits: [{ card: V, label: "壁" }] } },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("U") })
            t.state.battle!.uTriggerHitters = hit ? [t.id("U")] : [] // 実際のUトリガーはヒットするので、場面ごとに決め直す
            assert(lockedFor(t.state, t.opp, "magic") === locked, `相手のマジック使用禁止（${locked}）`)
            assert(lockedFor(t.state, t.me, "magic") === false, "自分は使える")
        },
        expect: [],
        ignore: /.*/,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1213）")
