// smoke パート2510：CB16 u03（041〜053）・u07（074〜XX01）の効果を、実際の操作（handleAction）で使って確かめる。
// part2495 は部品を直接呼ぶ場面が多く、11の効果が一度も発火していなかったので足した（2027-01-02）
import { assert, createGame, getCard, handleAction, putOnField, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { addCount } from "../../server/src/logic/count"
import { CARD_DB } from "../../server/src/logic/GameState"

const V = "BS01-002" // ロクケラトプス（赤・コスト1）
const MAGIC = "BS01-118" // 手札から使うマジック
CARD_DB.set("T2510-CB", { ...getCard(V), cardId: "T2510-CB", name: "仮CB", family: ["MS", "CB"], cost: 7 })
CARD_DB.set("T2510-KILL", { ...getCard(MAGIC), cardId: "T2510-KILL", name: "仮破壊", cost: 0, reduction: [], effects: [{ id: "T2510-KILL-e1", kind: "magic", timing: "flash", action: { type: "destroy", count: 1 } }] })
CARD_DB.set("T2510-BRAVE", { ...getCard("CB16-051"), cardId: "T2510-BRAVE", name: "仮パイロット", family: ["パイロット"], effects: [] })

function game(phase: "main" | "attack", turn: PlayerId = "p1"): GameState {
    const s = createGame("g2510", { p1: "A", p2: "B" }, { p1: { [V]: 40 }, p2: { [V]: 40 } })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turn
    s.phase = phase
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].reserve = 12
        s.players[pid].life = 5
        s.players[pid].soulCore = null
    }
    return s
}
const act = (s: GameState, pid: PlayerId, a: GameAction): string | null => handleAction(s, pid, a)
function must(s: GameState, pid: PlayerId, a: GameAction, what: string): void {
    const err = act(s, pid, a)
    if (err !== null) throw new Error(`${what}: ${err}`)
}
function drain(s: GameState): void {
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const err = act(s, c.pid, c.options?.length ? { type: "resolveChoice", option: c.options[0]! }
            : c.candidates.length > 0 ? { type: "resolveChoice", instanceId: c.candidates[0]! }
            : { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 })
        if (err !== null) throw new Error(`${c.prompt}: ${err}`)
    }
}
const on = (s: GameState, pid: PlayerId, x: CardInstance): boolean => s.players[pid].field.spirits.includes(x)
const has = (s: GameState, pid: PlayerId, id: string): boolean => s.players[pid].field.spirits.some((x) => x.cardId === id)
// 相手のアタックステップのフラッシュタイミングで p1 が優先権を持つ場面
function flashInOpponentAttack(setup: (s: GameState) => void): GameState {
    const s = game("attack", "p2")
    const atk = putOnField(s, "p2", "T2510-CB", 1)
    setup(s)
    refreshLevelAsOverrides(s)
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "相手のアタック")
    drain(s)
    if (s.priorityPlayer !== "p1") must(s, s.priorityPlayer, { type: "pass" }, "パス")
    return s
}

console.log("=== 043【武力介入】・046・048【トップガン】：フラッシュで手札から召喚する ===")
for (const [id, pay, topGun] of [["CB16-043", 4, false], ["CB16-046", 3, true], ["CB16-048", 4, true]] as const) {
    for (const withSpirit of [false, true]) {
        const s = flashInOpponentAttack((g) => {
            g.players.p1.hand = [id]
            if (withSpirit) putOnField(g, "p1", V, 1) // ブレイヴ以外の自分のスピリット（赤。青の軽減には数えない）
        })
        const before = s.players.p1.reserve
        const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: `${id}-e1` } })
        const ok = !(topGun && withSpirit)
        assert((err === null) === ok && has(s, "p1", id) === ok, `${id}：自分のスピリットが${withSpirit ? "いる" : "いない"}とき、召喚${ok ? "できる" : "できない"}（${err}）`)
        if (ok && !withSpirit) assert(before - s.players.p1.reserve >= pay + 1, `${id}：${pay}コストと維持コアを払う（${before - s.players.p1.reserve}）`)
    }
}

console.log("=== 044：相手にコスト4以下のスピリット/ネクサスがあるときだけ、1コストで召喚できる ===")
for (const [what, put, ok] of [
    ["コスト1のスピリット", (s: GameState) => void putOnField(s, "p2", V, 1), true],
    ["コスト4以下のネクサスだけ", (s: GameState) => void putOnField(s, "p2", "CB16-070", 0), true],
    ["コスト7のスピリットだけ", (s: GameState) => void putOnField(s, "p2", "T2510-CB", 1), false],
] as const) {
    const s = game("main")
    s.players.p1.hand = ["CB16-044"]
    put(s)
    const before = s.players.p1.reserve
    const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "mainStepSelfSummon", effectId: "CB16-044-e1" } })
    drain(s)
    assert((err === null) === ok, `相手に${what}：1コストで召喚${ok ? "できる" : "できない"}（${err}）`)
    if (ok) assert(before - s.players.p1.reserve === 2, "1コスト＋維持コア1個だけを払う")
}

console.log("=== 047：相手のスピリットの召喚に合わせて1コストで召喚／召喚時とアタック時で、ターンに1回を共有 ===")
for (const zone of ["hand", "tegamoto"] as const) {
    const s = game("attack", "p1")
    s.players.p1[zone] = ["CB16-047"]
    const atk = putOnField(s, "p1", "T2510-CB", 1)
    atk.isRested = false
    s.players.p2.hand = ["CB16-043"] // 【武力介入】で、お互いのアタックステップ中に相手が召喚する
    must(s, "p1", { type: "attack", instanceId: atk.instanceId }, "アタック")
    drain(s)
    if (s.priorityPlayer !== "p2") must(s, s.priorityPlayer, { type: "pass" }, "パス")
    must(s, "p2", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: "CB16-043-e1" } }, "相手の召喚")
    drain(s)
    assert(has(s, "p1", "CB16-047"), `${zone === "hand" ? "手札" : "手元"}から、相手の召喚に合わせて召喚できる`)
}
for (const summoned of [true, false]) {
    const s = game("main")
    const foes = [1, 2].map(() => putOnField(s, "p2", V, 1))
    let sera: CardInstance
    if (summoned) {
        s.players.p1.hand = ["CB16-047"]
        must(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "召喚")
        drain(s)
        sera = s.players.p1.field.spirits.find((x) => x.cardId === "CB16-047")!
        assert(foes.filter((f) => on(s, "p2", f)).length === 1, "召喚時に1体を破壊する")
    } else sera = putOnField(s, "p1", "CB16-047", 1)
    s.phase = "attack"
    const left = s.players.p2.field.spirits.length
    must(s, "p1", { type: "attack", instanceId: sera.instanceId }, "アタック")
    drain(s)
    assert(left - s.players.p2.field.spirits.length === (summoned ? 0 : 1), summoned ? "同じターンのアタック時には、もう働かない（Q14652）" : "召喚時に使っていなければ、アタック時に破壊する")
}

console.log("=== 050裏：アタックしている間、相手は手札のマジックを使えない ===")
for (const [attacker, lv, ok] of [["CB16-050_B", 2, false], ["CB16-046", 2, false], ["T2510-CB", 2, true], ["CB16-050_B", 1, true]] as const) {
    const s = game("attack")
    const susanoo = putOnField(s, "p1", "CB16-050_B", lv === 2 ? getCard("CB16-050_B").levels[1]!.cores : 1)
    const atk = attacker === "CB16-050_B" ? susanoo : putOnField(s, "p1", attacker, 1)
    putOnField(s, "p2", V, 1)
    putOnField(s, "p2", V, 3)
    s.players.p2.hand = [MAGIC]
    refreshLevelAsOverrides(s)
    must(s, "p1", { type: "attack", instanceId: atk.instanceId }, "アタック")
    drain(s)
    if (s.priorityPlayer !== "p2") must(s, s.priorityPlayer, { type: "pass" }, "パス")
    const target = s.players.p2.field.spirits[0]
    const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", ...(target ? { targetInstanceId: target.instanceId } : {}) } as GameAction)
    assert((err === null) === ok, `Lv${lv}のマスラオ裏がいて「${getCard(attacker).name}」がアタック：相手のマジックは${ok ? "使える" : "使えない"}（${err}）`)
}

console.log("=== 051：追加の合体・アタックステップ開始時のドロー・ブロックされていない間の耐性 ===")
for (const [pilotFirst, ok] of [[true, true], [false, false]] as const) {
    const s = game("main")
    const host = putOnField(s, "p1", "T2510-CB", 1) // コスト7・MS
    attachBrave(s, "p1", host, putOnField(s, "p1", pilotFirst ? "T2510-BRAVE" : "CB16-051", 0))
    const second = putOnField(s, "p1", pilotFirst ? "CB16-051" : "T2510-BRAVE", 0)
    refreshLevelAsOverrides(s)
    const err = act(s, "p1", { type: "combineBrave", braveInstanceId: second.instanceId, hostInstanceId: host.instanceId })
    assert((err === null) === ok, `${pilotFirst ? "パイロットと合体中に、オードリーを追加で合体できる" : "先にオードリーと合体していると、パイロットは追加できない（Q21179）"}（${err}）`)
}
for (const foe of [true, false]) {
    const s = game("main")
    putOnField(s, "p1", "CB16-051", 0)
    if (foe) putOnField(s, "p2", V, 1)
    const hand = s.players.p1.hand.length
    must(s, "p1", { type: "nextPhase" }, "アタックステップへ")
    drain(s)
    assert(s.players.p1.hand.length - hand === (foe ? 1 : 0), `相手のスピリットが${foe ? "いれば1枚ドローできる" : "いなければドローしない"}`)
}
for (const blocked of [false, true]) {
    const s = game("attack")
    const host = putOnField(s, "p1", "T2510-CB", 3)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-051", 0))
    const blocker = putOnField(s, "p2", V, 1)
    s.players.p2.hand = ["T2510-KILL"]
    refreshLevelAsOverrides(s)
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s)
    if (blocked) {
        for (let i = 0; i < 3 && s.battle?.blockerInstanceId == null; i++) if (act(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null) must(s, s.priorityPlayer, { type: "pass" }, "パス")
        drain(s)
    }
    assert((s.battle?.blockerInstanceId != null) === blocked, blocked ? "ブロックされている" : "まだブロックされていない")
    if (s.priorityPlayer !== "p2") must(s, s.priorityPlayer, { type: "pass" }, "パス")
    const err = act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" } as GameAction)
    assert((err === null) === blocked, blocked ? "ブロックされた後は、対象にできる" : `ブロックされていない間は、相手の破壊の対象にならない（${err}）`)
    drain(s)
    assert(on(s, "p1", host) === !blocked, blocked ? "ブロックされた後は、相手の効果を受けて破壊される" : "ブロックされていない間は、相手の効果を受けない")
}

console.log("=== 076：自分の紫1色の効果でオープンされたら、手札に加えられる ===")
for (const [opener, ok] of [["CB16-066", false], ["CB16-069", true]] as const) {
    // 名瀬・タービン（紫1色）の配置時は3枚オープンして「テイワズ」を加える。もっとよこせは「テイワズ」ではないので、自身の効果でだけ手札に入る
    const s = game("main")
    s.players.p1.hand = [opener]
    s.players.p1.deck = ["CB16-076", V, V, ...Array<string>(20).fill(V)]
    must(s, "p1", { type: "setNexus", handIndex: 0 }, "配置")
    drain(s)
    assert(s.players.p1.hand.includes("CB16-076") === ok, `${getCard(opener).name}：${ok ? "オープンされて手札に加わる" : "オープンしないので加わらない"}`)
}

console.log("=== 079：相手の「ガンダム」が召喚されたとき、トラッシュから手札に戻せる（同名は1枚だけ） ===")
for (const [id, ok] of [["CB16-019", true], [V, false]] as const) {
    const s = game("main", "p2")
    s.players.p1.trashCards = ["CB16-079", "CB16-079"]
    s.players.p2.hand = [id]
    must(s, "p2", { type: "summon", handIndex: 0, cores: 1 }, "相手の召喚")
    drain(s)
    assert(s.players.p1.hand.filter((x) => x === "CB16-079").length === (ok ? 1 : 0), `${getCard(id).name}の召喚：${ok ? "1枚だけ戻る" : "戻らない"}`)
}

console.log("=== X04：相手のアタックステップに、手札・手元からコスト5として召喚し、BP10000以下を手札に戻す ===")
for (const zone of ["hand", "tegamoto"] as const) {
    const s = flashInOpponentAttack((g) => {
        g.players.p1[zone] = ["CB16-X04"]
        putOnField(g, "p2", V, 1)
    })
    const before = s.players.p1.reserve
    const err = act(s, "p1", { type: "summon", handIndex: 0, cores: 1, mode: { kind: "flashSummon", effectId: "CB16-X04-e1b" }, ...(zone === "tegamoto" ? { fromTegamoto: true as const } : {}) })
    assert(err === null, `${zone === "hand" ? "手札" : "手元"}から召喚できる（${err}）`)
    drain(s)
    assert(has(s, "p1", "CB16-X04") && before - s.players.p1.reserve === 6, `コスト5と維持コア1個を払う（${before - s.players.p1.reserve}）`)
    assert(!has(s, "p2", V), "BP10000以下の相手のスピリットが手札に戻る")
}

console.log("=== XX01【チェンジ】：コスト合計10まで破壊し、「ダブルオー」と回復状態で入れ替える ===")
for (const withHost of [true, false]) {
    const s = game("main")
    s.players.p1.hand = ["CB16-XX01"]
    const host = putOnField(s, "p1", withHost ? "CB16-XX01" : V, 1)
    host.isRested = true
    const foes = [putOnField(s, "p2", V, 1), putOnField(s, "p2", "T2510-CB", 1), putOnField(s, "p2", "CB16-X05", 1)] // コスト1・7・9
    refreshLevelAsOverrides(s)
    must(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB16-XX01-e2" }, "チェンジ")
    must(s, "p1", { type: "resolveChoice", instanceId: foes[0]!.instanceId }, "コスト1を選ぶ")
    must(s, "p1", { type: "resolveChoice", instanceId: foes[1]!.instanceId }, "コスト7を選ぶ")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: foes[2]!.instanceId }) !== null, "合計が10を超えるコスト9は、足して選べない")
    must(s, "p1", { type: "resolveChoice" }, "決定")
    drain(s)
    assert(!on(s, "p2", foes[0]!) && !on(s, "p2", foes[1]!) && on(s, "p2", foes[2]!), "コスト1と7を破壊し、合計10を超えるコスト9は残る")
    const swapped = s.players.p1.field.spirits.find((x) => x.cardId === "CB16-XX01")
    assert(withHost ? swapped !== undefined && !swapped.isRested && s.players.p1.hand.includes("CB16-XX01") : swapped === undefined && s.players.p1.trashCards.includes("CB16-XX01"),
        withHost ? "「ダブルオー」と回復状態で入れ替わり、元のカードは手札に戻る" : "「ダブルオー」がいなければ、使ったカードはトラッシュへ")
}

console.log("=== 078：トラッシュの「グラハム」を召喚し、カウントが1以上でも裏返せる（Q26363） ===")
for (const flip of [true, false]) {
    const s = flashInOpponentAttack((g) => {
        g.players.p1.hand = ["CB16-078"]
        g.players.p1.trashCards = ["CB16-065"]
        g.players.p1.reserve = 15
    })
    addCount(s, "p1", 2)
    must(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, "愛と憎しみを超えた宿命")
    for (let i = 0; i < 20 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const isFlip = c.prompt.includes("転醒させますか")
        const err = act(s, c.pid, isFlip && !flip ? { type: "resolveChoice" }
            : c.options?.length ? { type: "resolveChoice", option: c.options[0]! }
            : c.candidates.length > 0 ? { type: "resolveChoice", instanceId: c.candidates[0]! }
            : { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 })
        if (err !== null) throw new Error(`${c.prompt}: ${err}`)
    }
    assert(has(s, "p1", flip ? "CB16-065_B" : "CB16-065"), flip ? "カウント2でも裏返って、ミスター・ブシドーになる" : "裏返さないことも選べる")
}

console.log("すべてのチェックに合格しました 🎉（part2510）")
