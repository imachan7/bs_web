// smoke パート1986（CB04-u03：部品 FC4-1〜5 を使う11枚。処理順は docs/design/CB04_PLAN.md）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import type { CardType, Color, EffectAction } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { fireFieldEventTriggers, notifyHandGained } from "../../server/src/logic/fieldEventTriggers"
import { hasHeavyArmorAgainst } from "../../shared/rules/constraints"
import { changeSwapCandidates } from "../../shared/rules/handSwap"
import { isWaiting } from "../../shared/rules/waiting"
import { countSymbols } from "../../shared/rules/symbols"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"

const C = (n: string): string => `CB04-${n}`
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const GREEN4 = "BS05-024" // 用心棒アントマン（緑・コスト4・BP5000/7000）
const PURPLE8 = "BS36-019" // フローライト・ドラゴン（紫・コスト8・BP13000）
const DECADE = "SD42-006" // 仮面ライダーディケイド（赤・コスト4・仮面・BP4000/6000。アタック時なし）
const RED7K = "SD42-CP07" // 仮面ライダー鎧武（赤・コスト7・仮面）
const HAZARD = C("X01") // ラビットタンクハザードフォーム（赤・コスト7・仮面）
const KUUGA3 = C("003") // クウガ マイティフォーム（赤・コスト3・仮面。【チェンジ】はアタック中の自分のスピリットを BP+2000）
const W_JOKER = "SD42-CP09" // 仮面ライダーW ジョーカージョーカー（紫・コスト4・仮面。【チェンジ】は BP6000以下すべてを破壊）
const W_CYCLONE = "SD42-CP10" // 仮面ライダーW サイクロンサイクロン（緑・コスト4・仮面。【チェンジ】は相手のネクサス1つを破壊）
const BUILD3 = "SD42-CP08" // ラビットタンクフォーム（赤青・コスト3・仮面。召喚時に3枚オープンできる）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const EMMA = "BSC31-002" // ［夏休み］エマ・ジーン（場から手札の「衣装」と入れ替え。Lv3）
const EMMA_COSTUME = "BSC28-005" // ［みんなのお姉さん］エマ・ジーン（衣装）
const ZEKUSU = "BS34-016" // 天魔王ゴッド・ゼクス -零ノ型-
const ZEKUSU_END = "BS35-XX02" // 天魔王ゴッド・ゼクス -終ノ型-（手札から場の「ゴッド・ゼクス」と入れ替え）

// スピリット状態のブレイヴと、それを入れ替えられる【チェンジ】
const IMAJIN: [string, string, string][] = [
    [C("059"), C("045"), "仮面ライダー電王 アックスフォーム"],
    [C("060"), C("041"), "仮面ライダー電王 ガンフォーム"],
    [C("061"), C("039"), "仮面ライダー電王 ロッドフォーム"],
    [C("062"), C("040"), "仮面ライダー電王 ウイングフォーム"],
    [C("064"), C("042"), "仮面ライダー電王 ソードフォーム"],
]

console.log("=== 前提: カードの機械確認 ===")
{
    const rows: [string, string, CardType, Color, number][] = [
        [C("009"), "仮面ライダービルド ラビットラビットフォーム", "spirit", "red", 8],
        [C("023"), "ナスカ・ドーパント", "spirit", "purple", 5],
        [C("031"), "仮面ライダーエターナル", "spirit", "green", 5],
        [C("050"), "仮面ライダービルド 海賊レッシャーフォーム", "spirit", "blue", 4],
        [C("059"), "キンタロス", "brave", "white", 3],
        [C("060"), "リュウタロス", "brave", "white", 3],
        [C("061"), "ウラタロス", "brave", "white", 4],
        [C("062"), "ジーク", "brave", "white", 4],
        [C("064"), "モモタロス", "brave", "white", 4],
        [C("069"), "風都タワー", "nexus", "green", 4],
        [C("X03"), "仮面ライダーディケイド 激情態", "spirit", "red", 8],
        [VANILLA, "ロクケラトプス", "spirit", "red", 1],
        [GREEN4, "用心棒アントマン", "spirit", "green", 4],
        [PURPLE8, "フローライト・ドラゴン", "spirit", "purple", 8],
        [DECADE, "仮面ライダーディケイド", "spirit", "red", 4],
        [HAZARD, "仮面ライダービルド ラビットタンクハザードフォーム", "spirit", "red", 7],
        [KUUGA3, "仮面ライダークウガ マイティフォーム", "spirit", "red", 3],
        [W_JOKER, "仮面ライダーW ジョーカージョーカー", "spirit", "purple", 4],
        [W_CYCLONE, "仮面ライダーW サイクロンサイクロン", "spirit", "green", 4],
        [NEXUS, "燃えさかる戦場", "nexus", "red", 4],
    ]
    for (const [id, name, type, color, cost] of rows) {
        const c = getCard(id)
        assert(c.name === name && c.type === type && c.colors[0] === color && (id === NEXUS || c.cost === cost), `${id} は${name}（${c.name}・${c.type}・${c.colors[0]}・${c.cost}）`)
    }
    for (const id of [DECADE, HAZARD, KUUGA3, W_JOKER, W_CYCLONE, BUILD3, RED7K]) assert(getCard(id).family.includes("仮面"), `${id} は仮面`)
    assert(getCard(RED7K).cost === 7 && getCard(EMMA_COSTUME).family.includes("衣装"), "コスト7の仮面・衣装")
    for (const [brave, form, name] of IMAJIN) {
        assert(getCard(form).name === name, `${form} は${name}`)
        assert(getCard(brave).effects.some((e) => e.kind === "constraint" && e.constraint.type === "allowChangeSwapAsBrave" && e.constraint.cardName === name), `${brave} が許すのは${name}`)
    }
}

type Pick = "skip" | { id: string } | { option: string } | { card: number }

function game(seed: string, interactive = false): GameState {
    const s = createGame(`1986-${seed}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 12
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.trashCards = []
        p.soulCore = null
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const type = getCard(cardId).type
    ;(type === "ultimate" ? f.ultimates : type === "nexus" ? f.nexuses : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, host: CardInstance, cardId: string, pid: PlayerId = "p1"): CardInstance {
    const b = createInstance(cardId, s.turn, 0)
    attachBrave(s, pid, host, b, { summoned: true })
    refreshLevelAsOverrides(s)
    return b
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.nexuses].some((x) => x.instanceId === inst.instanceId)

const reds = (s: GameState): number => countSymbols(s.players.p1, ["red"])

function ok(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}（${err ?? "ok"}）`)
}

// 選択待ち1つに答える（pick を省くと先頭の候補）
function answerOne(s: GameState, p?: Pick): void {
    const c = s.pendingChoice!
    const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
    if (p === "skip") {
        if (c.kind === "option" && !c.optional) a.option = c.options!.at(-1)!
    } else if (p) Object.assign(a, "id" in p ? { instanceId: p.id } : "option" in p ? { option: p.option } : { cardIndex: p.card })
    else if (c.orderPick) a.order = [...c.orderPick.keys]
    else if (c.kind === "target") a.instanceId = c.candidates.find((id) => !c.selectedIds?.includes(id))!
    else if (c.kind === "option") a.option = c.options![0]!
    else a.cardIndex = c.cardIndices!.find((i) => !c.selectedCardIndices?.includes(i))!
    const err = handleAction(s, c.pid, a)
    assert(err === null, `選択「${c.prompt}」に答えられる（${err ?? "ok"}）`)
}

function answer(s: GameState, ...picks: Pick[]): void {
    for (let n = 0; s.pendingChoice && n < 30; n++) answerOne(s, picks.shift())
    assert(s.pendingChoice === null, "選択待ちが残らない")
}

function attack(s: GameState, inst: CardInstance, pid: PlayerId = "p1"): void {
    s.turnPlayer = pid
    s.phase = "attack"
    ok(s, pid, { type: "attack", instanceId: inst.instanceId }, `${getCard(inst.cardId).name}でアタックできる`)
}

function closeFlash(s: GameState): void {
    for (let i = 0; i < 8 && s.isFlashTiming && s.battle !== null && !s.pendingChoice; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
}
function hit(s: GameState, defender: PlayerId = "p2"): void {
    closeFlash(s)
    ok(s, defender, { type: "takeLife" }, "ライフで受ける")
}
function block(s: GameState, blocker: CardInstance, pid: PlayerId): void {
    closeFlash(s)
    ok(s, pid, { type: "block", instanceId: blocker.instanceId }, "ブロックできる")
}

// pid のアタック中に、相手がパスした後のフラッシュで【チェンジ】を使う
function change(s: GameState, attacker: CardInstance, id: string, pid: PlayerId = "p1"): void {
    attack(s, attacker, pid)
    answer(s)
    ok(s, pid === "p1" ? "p2" : "p1", { type: "pass" }, "相手がパスする")
    s.players[pid].hand.push(id)
    ok(s, pid, { type: "useHandAbility", handIndex: s.players[pid].hand.length - 1, effectId: `${id}-e1` }, `${getCard(id).name}の【チェンジ】を使う`)
}

const byP2 = (s: GameState, action: EffectAction, color: Color = "purple", type: CardType = "spirit"): void => {
    resolveAction(s, "p2", null, { type: "sequence", actions: [action, { type: "settleDerived" }] }, undefined, [color], type)
}

const SWAP = { family: "仮面", cost: { max: 6 } }
const canSwap = (s: GameState, inst: CardInstance, by: string): boolean =>
    changeSwapCandidates(s, "p1", by, SWAP).some((x) => x.instanceId === inst.instanceId)

console.log("=== FC4-1：059〜062・064 スピリット状態のブレイヴを決まった【チェンジ】で入れ替える ===")
for (const [brave, form, name] of IMAJIN) {
    const s = game(`imajin-${brave}`, true)
    const attacker = put(s, "p1", GREEN4)
    const me = put(s, "p1", brave, 2, true)
    change(s, attacker, form)
    for (let i = 0; i < 5 && s.pendingChoice && !s.pendingChoice.prompt.includes("入れ替える"); i++) answerOne(s)
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.join() === me.instanceId, `${brave}：${name}の入れ替え候補はこのブレイヴだけ`)
    answerOne(s, { id: me.instanceId })
    assert(me.cardId === form && !me.isRested && me.cores === 2 && s.players.p1.hand.join() === brave, `${brave}：回復状態で入れ替わり、ブレイヴは手札に戻る`)

    // 入れ替えずに破棄もできる
    const d = game(`imajin-skip-${brave}`, true)
    const keep = put(d, "p1", brave)
    change(d, put(d, "p1", GREEN4), form)
    for (let i = 0; i < 5 && d.pendingChoice && !d.pendingChoice.prompt.includes("入れ替える"); i++) answerOne(d)
    answerOne(d, "skip")
    assert(keep.cardId === brave && d.players.p1.trashCards.join() === form, `${brave}：断ると【チェンジ】のカードを破棄する`)

    // 別のカード名の【チェンジ】では入れ替えられない
    const n = game(`imajin-ng-${brave}`)
    const other = put(n, "p1", brave)
    assert(canSwap(n, other, form), `${brave}：${name}では候補になる`)
    for (const [, f] of IMAJIN) if (f !== form) assert(!canSwap(n, other, f), `${brave}：${getCard(f).name}では候補にならない`)
    assert(!canSwap(n, other, KUUGA3), `${brave}：クウガの【チェンジ】では候補にならない`)

    // 合体中：ブレイヴ自身は候補にならず、ホストの条件（仮面）も変わらない
    const host = put(n, "p1", PURPLE8)
    const b = combine(n, host, brave)
    const ids = changeSwapCandidates(n, "p1", form, SWAP).map((x) => x.instanceId)
    assert(!ids.includes(b.instanceId) && !ids.includes(host.instanceId), `${brave}：合体中は許可が働かない`)

    // 合体中のコスト0：ディケイド（コスト4）＋ブレイヴでも、コスト6以下として入れ替えられる
    const kamen = put(n, "p1", DECADE)
    combine(n, kamen, brave)
    assert(canSwap(n, kamen, KUUGA3), `${brave}：合体中は入れ替えのコストに数えない`)
    const big = put(n, "p1", RED7K)
    combine(n, big, brave)
    assert(!canSwap(n, big, KUUGA3), `${brave}：ホストのコスト7は超えたまま`)
}
{
    const s = game("deneb")
    const plain = put(s, "p1", "BS15-058")
    for (const [, form] of IMAJIN) assert(!canSwap(s, plain, form), `許可の無いブレイヴは${getCard(form).name}でも入れ替えられない`)
}

console.log("=== 059-3・061-3・062-3・064-3 合体中の効果 ===")
{
    const s = game("059-armor")
    const host = put(s, "p1", PURPLE8)
    const lone = put(s, "p1", C("059"))
    assert(!hasHeavyArmorAgainst(lone, ["purple"], s), "059：スピリット状態では【重装甲】が無い")
    combine(s, host, C("059"))
    assert(hasHeavyArmorAgainst(host, ["purple"], s) && hasHeavyArmorAgainst(host, ["yellow"], s) && !hasHeavyArmorAgainst(host, ["red"], s), "059：合体中は紫と黄だけに【重装甲】")
    byP2(s, { type: "removeCores", from: ["spirit"], to: "reserve", target: "spread", count: 4, filter: { instanceIn: [host.instanceId] } } as EffectAction)
    assert(host.cores === 1, "059：相手の紫のスピリットの効果でコアを外されない")

    const a = game("061", true)
    const h = put(a, "p1", PURPLE8)
    combine(a, h, C("061"))
    put(a, "p2", VANILLA)
    const foe = put(a, "p2", GREEN4)
    attack(a, h)
    answer(a, { id: foe.instanceId })
    assert(!onField(a, "p2", foe) && a.players.p2.hand.join() === GREEN4, "061：合体アタックで選んだ相手1体を手札に戻す")
    const l = game("061-lone")
    const f2 = put(l, "p2", VANILLA)
    attack(l, put(l, "p1", C("061")))
    assert(onField(l, "p2", f2), "061：スピリット状態のアタックでは戻さない")

    for (const [label, foeId, blocking, life] of [["ブロックして勝つ", VANILLA, true, 4], ["ブロックして相打ち", PURPLE8, true, 5], ["アタックして勝つ", VANILLA, false, 5]] as const) {
        const w = game(`062-${label}`)
        const me = put(w, "p1", PURPLE8)
        combine(w, me, C("062"))
        const enemy = put(w, "p2", foeId)
        if (foeId === PURPLE8) combine(w, enemy, C("062"), "p2")
        if (blocking) {
            attack(w, enemy, "p2")
            block(w, me, "p1")
        } else {
            attack(w, me)
            block(w, enemy, "p2")
        }
        closeFlash(w)
        assert(!onField(w, "p2", enemy) && w.players.p2.life === life, `062：${label}と相手のライフは${life}（${w.players.p2.life}）`)
    }

    for (const blocking of [false, true]) {
        const m = game(`064-${blocking}`)
        const me = put(m, "p1", DECADE)
        combine(m, me, C("064"))
        const before = effectiveBp(m, "p1", me)
        if (blocking) {
            attack(m, put(m, "p2", VANILLA), "p2")
            block(m, me, "p1")
        } else attack(m, me)
        const gain = effectiveBp(m, "p1", me) - before
        const levelGain = getCard(DECADE).levels[currentLevel(me).level - 1]!.bp - getCard(DECADE).levels[0]!.bp
        assert(me.cores === 2 && gain === 2000 + levelGain, `064：${blocking ? "ブロック" : "アタック"}時に BP+2000、ボイドからコア1個（BP増分 ${gain}）`)
    }
    const lone64 = game("064-lone")
    const me = put(lone64, "p1", C("064"))
    attack(lone64, me)
    assert(me.cores === 1, "064：スピリット状態ではコアを置かない")
}

console.log("=== FC4-4：023 ナスカ・ドーパント ===")
{
    for (const [cores, removed] of [[1, 2], [getCard(C("023")).levels[1]!.cores, 4], [getCard(C("023")).levels[2]!.cores, 6]] as const) {
        const s = game(`023-${cores}`, true)
        const me = put(s, "p1", C("023"), cores)
        const a = put(s, "p2", PURPLE8, 9)
        const b = put(s, "p2", PURPLE8, 9)
        attack(s, me)
        answer(s, { id: b.instanceId })
        const lv3 = removed === 6
        assert(a.cores === 9 && b.cores === 9 - removed, `023：Lv${removed / 2} は選んだ1体だけからコア${removed}個`)
        assert(s.players.p2.reserve === 12 + (lv3 ? 0 : removed) && s.players.p2.trashCores === (lv3 ? removed : 0), `023：Lv${removed / 2} の行き先は${lv3 ? "トラッシュ" : "リザーブ"}`)
    }
    const TAKE: EffectAction = { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 2 }
    const s = game("023-other")
    const me = put(s, "p1", C("023"), 5)
    const other = put(s, "p1", GREEN4)
    const foe = put(s, "p2", PURPLE8, 9)
    resolveAction(s, "p1", other, TAKE, undefined, ["green"], "spirit")
    assert(foe.cores === 7 && s.players.p2.reserve === 14 && s.players.p2.trashCores === 0, "023：ほかの自分のスピリットの効果ではリザーブのまま")
    resolveAction(s, "p1", null, TAKE, undefined, ["purple"], "magic")
    assert(s.players.p2.reserve === 16 && s.players.p2.trashCores === 0, "023：マジックの効果ではリザーブのまま")
    // 合体スピリットの効果は「このスピリットの効果」
    const brave = combine(s, me, C("060"))
    resolveAction(s, "p1", brave, TAKE, undefined, ["white"], "brave")
    assert(s.players.p2.trashCores === 2 && s.players.p2.reserve === 16, "023：合体しているブレイヴの効果はトラッシュへ")
}

console.log("=== FC4-3：009 ライフを減らした仮面に《煌臨》 ===")
{
    const setup = (seed: string, base: string, interactive = true): { s: GameState; me: CardInstance; pal: CardInstance } => {
        const s = game(seed, interactive)
        const me = put(s, "p1", base) // ハザードは Lv2 だとバトル終了時にもライフを減らす
        const pal = put(s, "p1", HAZARD, 1, true)
        s.players.p1.hand = [C("009")]
        s.players.p1.soulCore = { zone: "reserve" }
        return { s, me, pal }
    }
    // アタックで減らす。ハザードに重ねると全員に赤シンボル
    const { s, me, pal } = setup("009-attack", HAZARD)
    attack(s, me)
    hit(s)
    assert(s.pendingChoice !== null, "009：ライフを減らした後に《煌臨》するかを聞く")
    answerOne(s)
    for (let i = 0; i < 6 && s.pendingChoice; i++) answerOne(s, s.pendingChoice.candidates.includes(pal.instanceId) ? { id: pal.instanceId } : undefined)
    assert(me.cardId === C("009") && s.players.p1.soulCore?.zone === "trash", "009：ライフを減らしたスピリットに重なり、[ソウルコア]はトラッシュへ")
    assert(!pal.isRested, "009：煌臨時、選んだ仮面1体が回復する")
    assert(reds(s) >= 4, `009：「ハザード」に重ねたので自分のスピリットすべてに赤シンボル+1（${reds(s)}）`)

    // 断る
    const no = setup("009-skip", HAZARD)
    attack(no.s, no.me)
    hit(no.s)
    answer(no.s, "skip")
    assert(no.me.cardId === HAZARD && no.s.players.p1.hand.join() === C("009") && no.s.players.p1.soulCore?.zone === "reserve", "009：断れば何も払わない")

    // 効果で減らす。ハザードでないので赤シンボルは増えない
    const e = setup("009-effect", RED7K, false)
    e.s.phase = "main"
    resolveAction(e.s, "p1", e.me, { type: "sequence", actions: [{ type: "lifeCrush", dest: "reserve", count: 1 }, { type: "settleDerived" }] }, undefined, ["red"], "spirit")
    assert(e.me.cardId === C("009"), "009：効果でライフを減らしたときも重ねられる")
    assert(reds(e.s) === 2, `009：「ハザード」以外なら赤シンボルは増えない（${reds(e.s)}）`)

    // 重ねられない場面
    const ng = (label: string, base: string, edit?: (g: GameState) => void): void => {
        const g = setup(`009-ng-${label}`, base, false)
        edit?.(g.s)
        attack(g.s, g.me)
        hit(g.s)
        assert(g.me.cardId === base && g.pal.cardId === HAZARD && g.s.players.p1.hand.includes(C("009")), `009：${label}は重ねられない`)
    }
    ng("コスト5以下の仮面", DECADE)
    ng("仮面でないスピリット", PURPLE8)
    ng("[ソウルコア]がないとき", HAZARD, (g) => { g.players.p1.soulCore = null })

    // 手札からの《煌臨：コスト6以上》
    for (const [base, can] of [[HAZARD, true], [DECADE, false]] as const) {
        const k = setup(`009-kourin-${base}`, base, false)
        attack(k.s, k.me)
        ok(k.s, "p2", { type: "pass" }, "相手がパスする")
        const err = handleAction(k.s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: k.me.instanceId })
        assert((err === null) === can && (k.me.cardId === C("009")) === can, `009：コスト${getCard(base).cost}には手札から《煌臨》${can ? "できる" : "できない"}`)
    }

    // 召喚時：仮面1体を回復。シンボルは増えない
    const m = game("009-summon", true)
    m.phase = "main"
    m.players.p1.reserve = 20
    const rested = put(m, "p1", DECADE, 1, true)
    m.players.p1.hand = [C("009")]
    ok(m, "p1", { type: "summon", handIndex: 0 }, "009を召喚する")
    answer(m, { id: rested.instanceId })
    assert(!rested.isRested && reds(m) === 2, "009：召喚時は回復だけ")
}

console.log("=== FC4-5：031 エターナル ===")
{
    // 【チェンジ】で入れ替わった相手のスピリット
    const s = game("031-change")
    put(s, "p1", C("031"))
    const base = put(s, "p2", DECADE)
    const bystander = put(s, "p2", GREEN4)
    change(s, base, KUUGA3, "p2")
    answer(s)
    assert(base.cardId === KUUGA3 && base.isRested && !bystander.isRested, "031：【チェンジ】で回復状態で入れ替わった1体だけを疲労させる")

    const none = game("031-none")
    const b2 = put(none, "p2", DECADE)
    change(none, b2, KUUGA3, "p2")
    answer(none)
    assert(b2.cardId === KUUGA3 && !b2.isRested, "031がいなければ回復状態のまま")

    // 自分のスピリットの入れ替えでは働かない
    const own = game("031-own")
    put(own, "p1", C("031"))
    const mine = put(own, "p1", DECADE)
    own.interactiveTargets = true
    change(own, mine, KUUGA3)
    answer(own, { id: mine.instanceId }, { id: mine.instanceId })
    assert(mine.cardId === KUUGA3 && !mine.isRested, "031：自分のスピリットの入れ替えでは疲労しない")

    // 手札からの入れ替え（ゴッド・ゼクス）
    const z = game("031-handswap")
    put(z, "p1", C("031"))
    const god = put(z, "p2", ZEKUSU)
    attack(z, put(z, "p2", GREEN4), "p2")
    ok(z, "p1", { type: "pass" }, "相手がパスする")
    z.players.p2.hand = [ZEKUSU_END]
    ok(z, "p2", { type: "handSwapWithField", handIndex: 0, effectId: `${ZEKUSU_END}-e1` }, "手札の終ノ型と入れ替える")
    answer(z)
    assert(god.cardId === ZEKUSU_END && god.isRested, "031：手札からの入れ替えでも疲労する")

    // 場のスピリットからの入れ替え（［夏休み］エマ・ジーン）
    const f = game("031-fieldswap")
    put(f, "p1", C("031"))
    const emma = put(f, "p2", EMMA, 3)
    attack(f, put(f, "p2", GREEN4), "p2")
    ok(f, "p1", { type: "pass" }, "相手がパスする")
    f.players.p2.hand = [EMMA_COSTUME]
    ok(f, "p2", { type: "activateAbility", instanceId: emma.instanceId, effectId: `${EMMA}-e2` }, "場のエマ・ジーンを入れ替える")
    answer(f)
    assert(emma.cardId === EMMA_COSTUME && emma.isRested, "031：場からの入れ替えでも疲労する")

    // 相手の効果による召喚と、通常の召喚
    const FREE: EffectAction = { type: "summon", from: "hand", count: 1 }
    const m = game("031-summon")
    put(m, "p1", C("031"))
    m.turnPlayer = "p2"
    m.phase = "main"
    m.players.p2.hand = [GREEN4]
    byP2(m, FREE, "red", "spirit")
    const summoned = m.players.p2.field.spirits.find((x) => x.cardId === GREEN4)
    assert(summoned?.isRested === true, "031：相手の効果で召喚されたスピリットは疲労する")
    m.players.p2.hand = [VANILLA]
    ok(m, "p2", { type: "summon", handIndex: 0 }, "相手が通常の召喚をする")
    assert(m.players.p2.field.spirits.some((x) => x.cardId === VANILLA && !x.isRested), "031：通常の召喚では疲労しない")
    const mine2 = game("031-own-summon")
    put(mine2, "p1", C("031"))
    mine2.players.p1.hand = [GREEN4]
    resolveAction(mine2, "p1", null, { type: "sequence", actions: [FREE, { type: "settleDerived" }] }, undefined, ["red"], "spirit")
    assert(mine2.players.p1.field.spirits.some((x) => x.cardId === GREEN4 && !x.isRested), "031：自分の効果で召喚した自分のスピリットは疲労しない")

    // 相手の効果で自分のスピリットが召喚されても、「相手のスピリット」ではない
    const given = game("031-given")
    put(given, "p1", C("031"))
    given.currentEffectSource = { pid: "p2", type: "magic", colors: ["purple"] }
    const mineByOpp = put(given, "p1", GREEN4)
    fireFieldEventTriggers(given, "p1", "opponentEffectSummoned", { pid: "p1", inst: mineByOpp })
    assert(!mineByOpp.isRested, "031：相手の効果で召喚された自分のスピリットは疲労しない")

    // Lv2･Lv3 アタック時・Lv3 耐性
    const lv = getCard(C("031")).levels.map((l) => l.cores)
    for (const [i, cores] of lv.entries()) {
        const a = game(`031-atk-${i}`)
        const me = put(a, "p1", C("031"), cores)
        const rested = put(a, "p2", GREEN4, 1, true)
        const fresh = put(a, "p2", VANILLA)
        byP2(a, { type: "exhaust", count: 1, filter: { cost: { min: 5 } } }, "purple", "spirit")
        assert(me.isRested === i < 2, `031：Lv${i + 1} は相手のスピリットの効果を${i < 2 ? "受ける" : "受けない"}`)
        me.isRested = false
        if (i === 2) {
            byP2(a, { type: "exhaust", count: 1, filter: { cost: { min: 5 } } }, "purple", "magic")
            assert(me.isRested, "031：Lv3 でも相手のマジックの効果は受ける")
            me.isRested = false
        }
        attack(a, me)
        answer(a)
        assert(onField(a, "p2", rested) === (i === 0) && onField(a, "p2", fresh), `031：Lv${i + 1} のアタック時、疲労状態の相手だけを${i === 0 ? "戻さない" : "手札に戻す"}`)
    }
}

console.log("=== FC4-2：050 海賊レッシャーフォーム ===")
{
    const c1 = game("050-change", true)
    const base = put(c1, "p1", DECADE)
    put(c1, "p2", VANILLA)
    const foe = put(c1, "p2", GREEN4)
    change(c1, base, C("050"))
    answer(c1, { id: foe.instanceId }, { id: base.instanceId })
    assert(foe.isRested && base.cardId === C("050") && !base.isRested, "050：選んだ相手1体を疲労させ、回復状態で入れ替わる")

    const lv2 = getCard(C("050")).levels[1]!.cores
    const setup = (seed: string, deck: string[], cores = lv2, interactive = true): { s: GameState; me: CardInstance; pal: CardInstance } => {
        const s = game(seed, interactive)
        s.players.p1.deck.unshift(...deck)
        s.players.p1.reserve = 0
        return { s, me: put(s, "p1", C("050"), cores), pal: put(s, "p1", DECADE, 1, true) }
    }
    const { s, me, pal } = setup("050-open", [W_JOKER, KUUGA3, VANILLA])
    const weak = put(s, "p2", VANILLA)
    attack(s, me)
    assert(s.pendingChoice?.kind === "option", "050：オープンするかを聞く")
    answerOne(s)
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardIndices?.join() === "0,1", "050：【チェンジ】を持つスピリットカードだけが候補")
    answerOne(s, { card: 0 })
    assert(s.pendingChoice?.kind === "target" && [...s.players.p1.trashCards].sort().join() === [KUUGA3, VANILLA].sort().join(), "050：入れ替えを選ぶ前に、残り2枚はトラッシュにある（Q13109）")
    assert(!onField(s, "p2", weak), "050：選んだ【チェンジ】の効果が先に発揮される")
    answerOne(s, { id: pal.instanceId })
    assert(pal.cardId === W_JOKER && !pal.isRested && s.players.p1.hand.join() === DECADE, "050：回復状態で入れ替わり、元のスピリットは手札へ")
    assert(s.players.p1.trashCores === 0 && s.pendingChoice === null && !s.magicsInUse?.length && !s.revealedCards, "050：コストを支払わず、使用中・オープン中のカードが残らない")

    const n1 = setup("050-no-open", [W_JOKER, KUUGA3, VANILLA])
    attack(n1.s, n1.me)
    answer(n1.s, "skip")
    assert(n1.s.players.p1.deck.length === 43 && n1.s.players.p1.trashCards.length === 0, "050：オープンしないことを選べる")
    const n2 = setup("050-no-use", [W_JOKER, KUUGA3, VANILLA])
    attack(n2.s, n2.me)
    answerOne(n2.s)
    answer(n2.s, "skip")
    assert(n2.s.players.p1.trashCards.length === 3 && n2.pal.cardId === DECADE, "050：使用しなければ3枚とも破棄する")
    const n3 = setup("050-none", [VANILLA, GREEN4, NEXUS], lv2, false)
    attack(n3.s, n3.me)
    assert(n3.s.players.p1.trashCards.length === 3, "050：【チェンジ】が無ければ3枚とも破棄する")
    const n4 = setup("050-lv1", [W_JOKER, KUUGA3, VANILLA], 1, false)
    attack(n4.s, n4.me)
    assert(n4.s.players.p1.deck.length === 43, "050：Lv1 では働かない")
    const n5 = setup("050-discard", [W_JOKER, KUUGA3, VANILLA])
    attack(n5.s, n5.me)
    answerOne(n5.s)
    answerOne(n5.s, { card: 0 })
    answer(n5.s, "skip")
    assert(n5.s.players.p1.trashCards.length === 3 && n5.pal.cardId === DECADE, "050：入れ替えずに【チェンジ】のカードを破棄できる")
    const n6 = setup("050-auto", [W_JOKER, KUUGA3, VANILLA], lv2, false)
    attack(n6.s, n6.me)
    assert([n6.me, n6.pal].some((x) => x.cardId === W_JOKER) && n6.s.players.p1.trashCards.length === 2, "050：自動選択でも最後まで進む")

    // 本文の派生効果（破壊時）は入れ替えより先。CB04-031 が相手側にいると、入れ替え後の個体は効果の後で疲労する
    const o = setup("050-order", [W_JOKER, VANILLA, VANILLA])
    const guard = put(o.s, "p2", "BS33-067", 2)
    put(o.s, "p2", C("031"))
    o.s.players.p1.deck[0] = W_CYCLONE
    attack(o.s, o.me)
    answerOne(o.s)
    answerOne(o.s, { card: 0 })
    assert(!onField(o.s, "p2", guard) && o.s.players.p2.hand.join() === "BS33-067" && o.s.pendingChoice?.kind === "target", "050：破壊したネクサスの『破壊時』は、入れ替えを選ぶ前に解決する")
    answer(o.s, { id: o.pal.instanceId })
    assert(o.pal.cardId === W_CYCLONE && o.pal.isRested, "050：入れ替わった後に、相手の031で疲労する")
}

console.log("=== 069 風都タワー ===")
{
    const lv2 = getCard(C("069")).levels[1]!.cores
    for (const [label, count, use, hand, reserve] of [["使う", 1, true, 2, 12], ["2つ置いても1回", 2, true, 2, 12], ["使わない", 1, false, 1, 13]] as const) {
        const s = game(`069-core-${label}`, true)
        for (let i = 0; i < count; i++) put(s, "p1", C("069"), 0)
        s.turnPlayer = "p1"
        runTurnStart(s)
        let asked = 0
        for (let i = 0; i < 6 && s.pendingChoice; i++) {
            asked++
            answerOne(s, use ? undefined : "skip")
        }
        assert(asked === 1 && s.players.p1.hand.length === hand && s.players.p1.reserve === reserve, `069：コアステップで${label}（手札${s.players.p1.hand.length}・リザーブ${s.players.p1.reserve}）`)
    }
    const breakIt = (seed: string, cores: number, hand: string[], interactive = true): { s: GameState; pal: CardInstance } => {
        const s = game(seed, interactive)
        const nx = put(s, "p1", C("069"), cores)
        const pal = put(s, "p1", DECADE, 1, true)
        put(s, "p2", VANILLA)
        s.players.p1.hand = hand
        s.phase = "main"
        s.turnPlayer = "p2"
        byP2(s, { type: "destroy", count: 1, nexus: "only" }, "red", "magic")
        assert(!onField(s, "p1", nx) || isWaiting(nx), "069が破壊される（『破壊時』を解決し終えるまでは待機状態）")
        return { s, pal }
    }
    const a = breakIt("069-change", lv2, [KUUGA3, W_JOKER])
    assert(a.s.pendingChoice?.pid === "p1" && a.s.pendingChoice.options?.length === 2, "069：持ち主が2つから選ぶ")
    answerOne(a.s, { option: a.s.pendingChoice!.options![0]! })
    assert(a.s.pendingChoice?.kind === "card" && a.s.pendingChoice.cardIndices?.join() === "1", "069：名前に「W」を含むカードだけが候補")
    answerOne(a.s, { card: 1 })
    assert(a.s.players.p2.field.spirits.length === 0, "069：【チェンジ】の効果を発揮する")
    answer(a.s, { id: a.pal.instanceId })
    assert(a.pal.cardId === W_JOKER && a.s.players.p1.hand.join() === `${KUUGA3},${DECADE}` && a.s.players.p1.trashCores === 0, "069：コストを支払わずに入れ替わる")

    const b = breakIt("069-summon", lv2, [KUUGA3, W_JOKER])
    answerOne(b.s, { option: b.s.pendingChoice!.options![1]! })
    answer(b.s)
    assert(b.s.players.p1.field.spirits.some((x) => x.cardId === W_JOKER) && b.s.players.p1.hand.join() === KUUGA3 && b.s.players.p2.field.spirits.length === 1, "069：「W」のスピリットをコストを支払わずに召喚する")

    for (const mode of [0, 1]) {
        const k = breakIt(`069-skip-${mode}`, lv2, [W_JOKER])
        answerOne(k.s, { option: k.s.pendingChoice!.options![mode]! })
        answer(k.s, "skip")
        assert(k.s.players.p1.hand.join() === W_JOKER && k.pal.cardId === DECADE, `069：${mode === 0 ? "使用" : "召喚"}しないことを選べる`)
    }
    const l1 = breakIt("069-lv1", 0, [W_JOKER])
    assert(l1.s.pendingChoice === null && l1.s.players.p1.hand.length === 1, "069：Lv1 では働かない")
    const no = breakIt("069-noW", lv2, [KUUGA3])
    answer(no.s)
    assert(no.s.players.p1.hand.join() === KUUGA3 && no.pal.cardId === DECADE, "069：「W」が無ければ何も起きない")
}

console.log("=== X03 ディケイド 激情態 ===")
{
    const s = game("X03-burst", true)
    placeBurst(s, "p1", C("X03"))
    put(s, "p2", PURPLE8, 5)
    const foe = put(s, "p2", PURPLE8, 5)
    s.phase = "main"
    s.turnPlayer = "p2"
    byP2(s, { type: "draw", count: 1 }, "purple", "magic")
    for (let i = 0; i < 6 && s.pendingChoice; i++) answerOne(s, s.pendingChoice.candidates.includes(foe.instanceId) ? { id: foe.instanceId } : undefined)
    assert(foe.cores === 2 && s.players.p2.reserve === 15 && s.players.p1.field.spirits.some((x) => x.cardId === C("X03")) && s.players.p1.burst === null, "X03：相手の効果で手札が増えた後、選んだ1体のコア3個をリザーブへ置き、召喚する")
    for (const [label, by] of [["ドローステップ", undefined], ["自分の効果", "p1"]] as const) {
        const n = game(`X03-burst-ng-${label}`, true)
        placeBurst(n, "p1", C("X03"))
        n.players.p2.hand.push(VANILLA)
        notifyHandGained(n, "p2", 1, by)
        assert(n.pendingChoice === null && n.players.p1.burst === C("X03"), `X03：${label}で増えたときは発動できない`)
    }

    const lv = getCard(C("X03")).levels.map((l) => l.cores)
    for (const [i, cores] of lv.entries()) {
        const a = game(`X03-atk-${i}`, true)
        const small = put(a, "p2", GREEN4)
        const big = put(a, "p2", PURPLE8)
        attack(a, put(a, "p1", C("X03"), cores))
        answer(a)
        assert(onField(a, "p2", small) === (i === 0) && onField(a, "p2", big), `X03：Lv${i + 1} のアタック時、BP12000以下を${i === 0 ? "破壊しない" : "破壊する"}（BP13000は残る）`)
    }

    const USE = { type: "activateAbility", effectId: `${C("X03")}-e3` } as const
    const flash = (seed: string, hand: string[], base: string | null, cores = lv[2]!, interactive = true): { g: GameState; me: CardInstance; pal: CardInstance | null } => {
        const g = game(seed, interactive)
        const me = put(g, "p1", C("X03"), cores)
        const pal = base === null ? null : put(g, "p1", base, 1, true)
        attack(g, me)
        answer(g)
        ok(g, "p2", { type: "pass" }, "相手がパスする")
        g.players.p1.hand = hand
        return { g, me, pal }
    }
    const f = flash("X03-summon", [VANILLA, W_JOKER], DECADE)
    const weak = put(f.g, "p2", VANILLA)
    ok(f.g, "p1", { ...USE, instanceId: f.me.instanceId }, "X03：アタック中に使える")
    assert(f.g.pendingChoice?.kind === "card" && f.g.pendingChoice.cardIndices?.join() === "1", "X03：【チェンジ】を持つカードだけが候補")
    answerOne(f.g, { card: 1 })
    assert(!onField(f.g, "p2", weak) && f.g.pendingChoice?.options?.join() === "召喚する,トラッシュに置く", "X03：効果発揮後、召喚か破棄を選ぶ（通常の入れ替えは選べない。Q13136）")
    answer(f.g, { option: "召喚する" })
    assert(f.g.players.p1.field.spirits.some((x) => x.cardId === W_JOKER) && f.pal!.cardId === DECADE && f.pal!.isRested && f.g.players.p1.trashCores === 0, "X03：入れ替えずに、コストを支払わずに召喚する")

    const t = flash("X03-trash", [W_JOKER], DECADE)
    ok(t.g, "p1", { ...USE, instanceId: t.me.instanceId }, "X03：使う")
    answerOne(t.g)
    answer(t.g, { option: "トラッシュに置く" })
    assert(t.g.players.p1.trashCards.join() === W_JOKER && t.g.players.p1.field.spirits.length === 2, "X03：破棄を選べる")

    const z = flash("X03-notarget", [W_JOKER], null)
    ok(z.g, "p1", { ...USE, instanceId: z.me.instanceId }, "X03：使う")
    answer(z.g)
    assert(z.g.players.p1.trashCards.join() === W_JOKER && z.g.players.p1.field.spirits.length === 1, "X03：入れ替えられるスピリットがいなければ破棄だけ（Q13135）")

    const k = flash("X03-skip", [W_JOKER], DECADE)
    ok(k.g, "p1", { ...USE, instanceId: k.me.instanceId }, "X03：使う")
    answer(k.g, "skip")
    assert(k.g.players.p1.hand.join() === W_JOKER, "X03：使用しないことを選べる")

    const au = flash("X03-auto", [W_JOKER], DECADE, lv[2]!, false)
    ok(au.g, "p1", { ...USE, instanceId: au.me.instanceId }, "X03：自動選択で使う")
    assert(au.g.players.p1.field.spirits.some((x) => x.cardId === W_JOKER), "X03：自動選択でも召喚まで進む")

    // 召喚したスピリットの『召喚時』まで続く
    const on = flash("X03-onsummon", [BUILD3], DECADE)
    on.g.players.p1.deck.unshift(DECADE, VANILLA, VANILLA)
    ok(on.g, "p1", { ...USE, instanceId: on.me.instanceId }, "X03：使う")
    answer(on.g)
    assert(on.g.players.p1.hand.includes(DECADE) && on.g.players.p1.trashCards.length === 2, "X03：召喚したスピリットの『召喚時』も発揮する")

    const l2 = flash("X03-lv2", [W_JOKER], DECADE, lv[1]!)
    assert(handleAction(l2.g, "p1", { ...USE, instanceId: l2.me.instanceId }) !== null, "X03：Lv2 では使えない")
    const em = flash("X03-empty", [VANILLA], DECADE)
    const listed = enumerateLegalMoves(em.g, "p1").some((m) => m.action.type === "activateAbility")
    assert(!listed, "X03：使える【チェンジ】が無ければ、CPU は空振りの起動を選ばない")
    ok(em.g, "p1", { ...USE, instanceId: em.me.instanceId }, "X03：人は候補が無くても押せる（何も起きない）")
    assert(em.g.pendingChoice === null && em.g.players.p1.hand.length === 1, "X03：候補が無ければ何も起きない")

    // ブロック中にも使える
    const b = game("X03-block")
    const guard = put(b, "p1", C("X03"), lv[2]!)
    put(b, "p1", DECADE)
    attack(b, put(b, "p2", VANILLA), "p2")
    block(b, guard, "p1")
    b.players.p1.hand = [W_CYCLONE]
    if (b.priorityPlayer !== "p1") ok(b, "p2", { type: "pass" }, "相手がパスする")
    ok(b, "p1", { ...USE, instanceId: guard.instanceId }, "X03：ブロック中にも使える")
    assert(b.players.p1.field.spirits.some((x) => x.cardId === W_CYCLONE), "X03：ブロック中に召喚する")
}

console.log("すべてのチェックに合格しました 🎉（part1986）")
