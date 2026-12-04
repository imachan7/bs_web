// smoke パート1217（BS26 u10：皇帝龍カイゼルドラゴン・プロキワン・グリーフィア・ダルク・刃狼ジゲン・猫人剣士バーマン・宝瓶星鎧ブレイヴアクエリアス。新しく足した絞り込み軸・ブレイヴの手札戻しコスト・常時BPの数え方と、処理順を変えた所だけ）
import { answerPayConfirm, assert, createGame, createInstance, effectiveBp, fireStepTriggers, fireSummonTrigger, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { CARD_DB } from "../../server/src/logic/GameState"
import { attachBrave } from "../../server/src/logic/brave"

const KAISER = "BS26-008" // 皇帝龍カイゼルドラゴン（コスト8）
const PROKI = "BS26-019" // プロキワン（コスト3・神速）
const GREEFIA = "BS26-035" // グリーフィア・ダルク（コスト6・系統：詩姫）
const JIGEN = "BS26-042" // 刃狼ジゲン（コスト4）
const BARMAN = "BS26-044" // 猫人剣士バーマン（コスト5）
const AQUARIUS = "BS26-X08" // 宝瓶星鎧ブレイヴアクエリアス（ブレイヴ・コスト5以上と合体）
const VAN = "BS01-002" // ロクケラトプス（赤・Lv1 BP1000・バニラ）
const LOW = "BS01-008" // メタルバーン（Lv1 BP3000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（BP確認のみに使う）
const HIGH = "TEST-U10-HIGH" // 効果の無い高BPスピリット（BP30000）
const ATK_ULT = "TEST-U10-ULT" // 効果の無いアルティメット（攻撃役）
const SOUL = "TEST-U10-SOUL" // 【スピリットソウル】の文言を持つコスト2のスピリット

CARD_DB.set(HIGH, { ...getCard(VAN), cardId: HIGH, name: "効果の無い高BP", effects: [], levels: [{ level: 1, cores: 1, bp: 30000 }] } as never)
CARD_DB.set(ATK_ULT, { ...getCard("SD28-008"), cardId: ATK_ULT, name: "効果の無いU", effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
CARD_DB.set(SOUL, { ...getCard(VAN), cardId: SOUL, name: "ソウル試験", cost: 2, effect: "【スピリットソウル：赤】", effects: [] } as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KAISER).name === "皇帝龍カイゼルドラゴン" && getCard(KAISER).cost === 8, "KAISERはコスト8")
    assert(getCard(PROKI).name === "プロキワン", "PROKI の名前")
    assert(getCard(GREEFIA).name === "［歌姫令嬢］グリーフィア・ダルク" && getCard(JIGEN).name === "刃狼ジゲン", "GREEFIA・JIGEN の名前")
    assert(getCard(BARMAN).name === "猫人剣士バーマン" && getCard(AQUARIUS).type === "brave", "BARMAN・AQUARIUS の名前と種別")
    assert(getCard(VAN).name === "ロクケラトプス", "VAN の名前")
    assert(getCard(LOW).name === "メタルバーン" && getCard(ULT).type === "ultimate", "LOW・ULT の種別")
}

// 選択待ち（任意の確認・対象の選択）は、支払う側の「発動する」で答える
function answerAll(s: GameState, pid: PlayerId): void {
    for (let i = 0; i < 10 && s.pendingChoice; i++) answerPayConfirm(s, pid)
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = Array.from({ length: 40 }, () => VAN)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

const ignore = /.*/

console.log("=== 008-2 動く：BPの低いブロッカーにブロックされたら、相手のライフのコア2個をリザーブへ（lowerBpThanSelf） ===")
for (const [label, blocker, expectLife] of [["低BP", VAN, 3], ["高BP（ブロッカーの方が高い）", HIGH, 5]] as const) {
    scenario({
        name: `u10-008-2-${expectLife}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { spirits: [{ card: KAISER, label: "攻撃役", cores: 3, brave: { card: AQUARIUS, label: "鎧" } }] },
            opp: { spirits: [{ card: blocker, label: "壁" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            assert(t.state.players[t.opp].life === expectLife, `${label}のブロックで相手のライフ（期待 ${expectLife}）`)
        },
        expect: [],
        ignore,
    })
}

console.log("=== 019-2 動く：アタックステップの召喚で、相手のアルティメットとバトルしている自分のスピリットがBP+6000 ===")
{
    const s = game("u10-019-on")
    s.phase = "attack"
    s.turnPlayer = "p2"
    const ally = put(s, "p1", VAN, 1)
    const atk = createInstance(ATK_ULT, s.turn, 1)
    s.players.p2.field.ultimates.push(atk)
    s.battle = { attackerInstanceId: atk.instanceId, blockerInstanceId: ally.instanceId } as never
    refreshLevelAsOverrides(s)
    const before = effectiveBp(s, "p1", ally)
    const prokiInst = createInstance(PROKI, s.turn, 1)
    s.players.p1.field.spirits.push(prokiInst)
    fireSummonTrigger(s, "p1", prokiInst)
    assert(effectiveBp(s, "p1", ally) === before + 6000, "相手のアルティメットとバトルしている自分のスピリットがBP+6000")
}
console.log("=== 019-2 動かない：相手のスピリットとバトルしているだけでは不発 ===")
{
    const s = game("u10-019-off")
    s.phase = "attack"
    s.turnPlayer = "p2"
    const ally = put(s, "p1", VAN, 1)
    const foe = put(s, "p2", LOW, 1)
    s.battle = { attackerInstanceId: foe.instanceId, blockerInstanceId: ally.instanceId } as never
    refreshLevelAsOverrides(s)
    const before = effectiveBp(s, "p1", ally)
    const prokiInst = createInstance(PROKI, s.turn, 1)
    s.players.p1.field.spirits.push(prokiInst)
    fireSummonTrigger(s, "p1", prokiInst)
    assert(effectiveBp(s, "p1", ally) === before, "アルティメットでない相手とのバトルでは増えない")
}

console.log("=== X08-3 動く：自分のエンドステップ、召喚時効果の無いブレイヴ（このブレイヴ自身でも）を戻してボイドからコア1個 ===")
{
    const s = game("u10-x08-on")
    const host = put(s, "p1", BARMAN, 1)
    const brave = createInstance(AQUARIUS, s.turn, 0)
    attachBrave(s, "p1", host, brave)
    refreshLevelAsOverrides(s)
    s.phase = "end"
    s.turnPlayer = "p1"
    const coresBefore = host.cores
    fireStepTriggers(s, "end")
    answerAll(s, "p1")
    assert(s.players.p1.field.combinedBraves.length === 0, "合体していたブレイヴが手札に戻った")
    assert(s.players.p1.hand.some((c) => c === AQUARIUS), "戻ったブレイヴは手札にある")
    assert(host.cores === coresBefore + 1, "ボイドからコア1個がスピリット（ホスト）に置かれた")
}
console.log("=== X08-3 動かない：合体しているブレイヴが無ければ払えず何も起きない ===")
{
    const s = game("u10-x08-off")
    const host = put(s, "p1", BARMAN, 1)
    s.phase = "end"
    s.turnPlayer = "p1"
    const coresBefore = host.cores
    fireStepTriggers(s, "end")
    answerAll(s, "p1")
    assert(host.cores === coresBefore, "合体ブレイヴが無ければコアは置かれない")
}

console.log("=== 042-1 動く：【スピリットソウル】を持つスピリットを、この効果で破壊したらボイドからコア1個をリザーブへ（last＋hasSpiritSoul） ===")
{
    const s = game("u10-042-on")
    const jigen = createInstance(JIGEN, s.turn, 1)
    s.players.p1.field.spirits.push(jigen)
    const soul = put(s, "p2", SOUL, 1)
    refreshLevelAsOverrides(s)
    const reserveBefore = s.players.p1.reserve
    fireSummonTrigger(s, "p1", jigen)
    answerAll(s, "p1")
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== soul.instanceId), "コスト2の相手のスピリットが破壊された")
    assert(s.players.p1.reserve === reserveBefore + 1, "【スピリットソウル】を持つので、ボイドからコア1個がリザーブに置かれた")
}
console.log("=== 042-1 動かない：【スピリットソウル】を持たないスピリットを破壊してもコアは増えない ===")
{
    const s = game("u10-042-off")
    const jigen = createInstance(JIGEN, s.turn, 1)
    s.players.p1.field.spirits.push(jigen)
    const plain = put(s, "p2", VAN, 1)
    refreshLevelAsOverrides(s)
    const reserveBefore = s.players.p1.reserve
    fireSummonTrigger(s, "p1", jigen)
    answerAll(s, "p1")
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== plain.instanceId), "コスト2の相手のスピリットは破壊された")
    assert(s.players.p1.reserve === reserveBefore, "【スピリットソウル】が無いのでコアは増えない")
}

console.log("=== 035-3 動く：両陣営の系統「詩姫」のスピリット数（自分自身を含む）× 1000 のBP+ ===")
scenario({
    name: "u10-035-3-on",
    start: {
        turn: "me",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: GREEFIA, label: "攻撃役", cores: 2 }, { card: GREEFIA, label: "味方詩姫", cores: 1 }] },
        opp: { spirits: [{ card: GREEFIA, label: "相手詩姫", cores: 1 }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        // 詩姫は自分2体＋相手1体＝3体。Lv2の基礎BP6000＋3000
        assert(effectiveBp(t.state, t.me as PlayerId, t.inst("攻撃役")) === 9000, "両陣営の詩姫3体ぶん（自分自身を含む）BP+3000")
    },
    expect: [],
    ignore,
})
console.log("=== 035-3 動かない：系統「詩姫」を持たないスピリットは数えない ===")
scenario({
    name: "u10-035-3-off",
    start: {
        turn: "me",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: GREEFIA, label: "攻撃役", cores: 2 }] },
        opp: { spirits: [{ card: VAN, label: "相手" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        assert(effectiveBp(t.state, t.me as PlayerId, t.inst("攻撃役")) === 7000, "自分自身の1体ぶんだけ（+1000）")
    },
    expect: [],
    ignore,
})

console.log("=== 044-2 動く：疲労状態の自分のアルティメットのBP合計ぶん、このスピリットのBP+（常時で追従） ===")
scenario({
    name: "u10-044-2-on",
    start: {
        turn: "me",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: BARMAN, label: "攻撃役", cores: 3 }], ultimates: [{ card: ATK_ULT, label: "疲労U", rested: true }] },
    },
    steps(t) {
        const ult = t.inst("疲労U")
        const before = effectiveBp(t.state, t.me as PlayerId, t.inst("攻撃役"))
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        assert(effectiveBp(t.state, t.me as PlayerId, t.inst("攻撃役")) === before + effectiveBp(t.state, t.me as PlayerId, ult), "疲労状態のアルティメットのBP合計ぶんBP+")
    },
    expect: [],
    ignore,
})
console.log("=== 044-2 動かない：回復状態のアルティメットは数えない ===")
scenario({
    name: "u10-044-2-off",
    start: {
        turn: "me",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: BARMAN, label: "攻撃役", cores: 3 }], ultimates: [{ card: ATK_ULT, label: "回復U" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        assert(effectiveBp(t.state, t.me as PlayerId, t.inst("攻撃役")) === 7000, "回復状態のアルティメットはBP+0")
    },
    expect: [],
    ignore,
})

for (const counter of [true, false]) {
    console.log(`=== 025-1：${counter ? "【トリガーカウンター】を持つ合体中のブレイヴを手札に戻してBP+5000" : "持たないブレイヴでは払えない"} ===`)
    scenario({
        name: `u10-025-${counter}`,
        start: {
            turn: "opp",
            phase: "attack",
            interactive: true,
            me: { spirits: [{ card: "BS26-025", label: "壁" }, { card: "BS01-025", label: "ホスト", cores: 3, brave: { card: counter ? "BS26-059" : "BS26-058" } }] },
            opp: { spirits: [{ card: "BS01-002", label: "攻撃役" }] },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("me", { type: "block", instanceId: t.id("壁") })
            for (let i = 0; i < 10 && t.state.pendingChoice; i++) {
                const pc = t.state.pendingChoice
                t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", ...(pc.kind === "option" ? { option: pc.options?.[0] ?? "" } : pc.candidates[0] !== undefined ? { instanceId: pc.candidates[0] } : {}) })
            }
            const wall = t.state.players[t.me].field.spirits.find((x) => x.instanceId === t.id("壁"))!
            const base = getCard("BS26-025").levels[0]!.bp
            assert(effectiveBp(t.state, t.me, wall) === base + (counter ? 5000 : 0), "BP")
            assert(t.state.players[t.me].hand.includes("BS26-059") === counter, "手札に戻ったブレイヴ")
        },
        expect: [],
        ignore: /.*/,
    })
}

console.log("=== 025-2：BP3000以下の自分のスピリットは相手のアルティメットの効果を受けない（味方の継続BP+があってもBPの計算が輪にならない） ===")
{
    const AURA = "TEST-U10-AURA"
    CARD_DB.set(AURA, { ...getCard(HIGH), cardId: AURA, name: "味方をBP+1000", effects: [{ id: `${AURA}-e1`, kind: "aura", levels: [1], aura: { type: "bp", target: "ownAll", amount: 1000 } }] } as never)
    for (const lv2 of [true, false]) {
        const s = createGame(`u10-025-2-${lv2}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
        runTurnStart(s)
        const leon = createInstance("BS26-025", s.turn, lv2 ? 3 : 1)
        const van = createInstance(VAN, s.turn, 1)
        const low = createInstance(LOW, s.turn, 1)
        s.players.p1.field.spirits.push(leon, van, low, createInstance(AURA, s.turn, 1))
        const ult = createInstance(ATK_ULT, s.turn, 1)
        s.players.p2.field.ultimates.push(ult)
        refreshLevelAsOverrides(s)
        assert(effectiveBp(s, "p1", van) === 2000 && effectiveBp(s, "p1", low) === 4000, "BP は味方の継続効果込み")
        resolveAction(s, "p2", ult, { type: "destroy", count: 1, all: true })
        assert(s.players.p1.field.spirits.includes(van) === lv2, `BP2000 のスピリットは破壊され${lv2 ? "ない" : "る"}`)
        assert(!s.players.p1.field.spirits.includes(low), "BP4000 になったスピリットは破壊される")
    }
}

console.log("すべてのチェックに合格しました 🎉（part1217）")
