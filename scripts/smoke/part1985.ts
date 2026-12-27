// smoke パート1985（CB04-u02：仮面ライダーの緑・白・青・多色27枚。処理順は docs/design/CB04_PLAN.md）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import type { CardType, Color } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { canBlock } from "../../shared/block"
import { hasHeavyArmorAgainst } from "../../shared/rules/constraints"
import { changeSwapCandidates } from "../../shared/rules/handSwap"
import { countSymbols } from "../../shared/rules/symbols"
import { trashSummonableIndices } from "../../server/src/logic/trashSummon"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { canCombineBraveCount } from "../../shared/summon"

const C = (n: string): string => `CB04-${n}`
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000/3000/4000）
const RED2 = "BS01-005" // アイバーン（赤・コスト2・BP2000）
const RED3 = "BS01-008" // メタルバーン（赤・コスト3・BP3000）
const GREEN4 = "BS05-024" // 用心棒アントマン（緑・コスト4・BP5000/7000）
const RED5 = "BS03-009" // 火吹きメルト（赤・コスト5・BP4000。道化のスピリット）
const PURPLE6 = "BS02-023" // 双蛇ヒュドラム（紫・コスト6・BP4000）
const BLUE7 = "BS03-099" // 虎拳士タイガ（青・コスト7・BP5000）
const PURPLE8 = "BS36-019" // フローライト・ドラゴン（紫・コスト8・BP13000）
const WHITE3 = "BS01-084" // ガトリングスタンド（白・コスト3）
const WHITE4 = "BS01-089" // デュアルキャノン・ベル（白・コスト4）
const WHITE5 = "BS19-041" // アザラ・バーグ（白・コスト5）
const RED6 = "BS04-009" // 炎皇クジャラク（赤・コスト6・Lv1コア2）
const RED7K = "SD42-CP07" // 仮面ライダー鎧武（赤・コスト7・仮面）
const DECADE = "SD42-006" // 仮面ライダーディケイド（赤・コスト4・仮面・BP4000/6000。アタック時なし）
const DEN_DECADE = "SD42-007" // ディケイド電王（赤・コスト4・仮面。ディケイドも電王も含む）
const RYUKI = "SD42-002" // ディケイド龍騎（赤・コスト2・仮面）
const BLADE = "SD42-003" // ディケイドブレイド（赤・コスト3・仮面。召喚時にネクサス破壊）
const W_JOKER = "SD42-CP09" // 仮面ライダーW ジョーカージョーカー（紫・コスト4・仮面）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const MAGIC = "BS01-121" // フレイムダンス（赤・マジック・コスト5）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const W_BRAVE = "BS15-058" // ダブル・キャメル（白・ブレイヴ・コスト4・合体条件コスト4以上）
const W_BRAVE2 = "BS10-071" // フェンリルキャノンType-B（白・ブレイヴ・コスト4・合体条件コスト4以上）
const R_BRAVE = "SD42-012" // ライドブッカー（赤・ブレイヴ・コスト4・合体条件コスト4以上）
const R_BRAVE2 = "BS10-062" // 砲凰竜フェニック・キャノン（赤・ブレイヴ・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    const vanillas: [string, string, Color, number][] = [
        [VANILLA, "ロクケラトプス", "red", 1], [RED2, "アイバーン", "red", 2], [RED3, "メタルバーン", "red", 3], [GREEN4, "用心棒アントマン", "green", 4],
        [RED5, "火吹きメルト", "red", 5], [PURPLE6, "双蛇ヒュドラム", "purple", 6], [BLUE7, "虎拳士タイガ", "blue", 7], [PURPLE8, "フローライト・ドラゴン", "purple", 8],
        [WHITE3, "ガトリングスタンド", "white", 3], [WHITE4, "デュアルキャノン・ベル", "white", 4], [WHITE5, "アザラ・バーグ", "white", 5], [RED6, "炎皇クジャラク", "red", 6],
    ]
    for (const [id, name, color, cost] of vanillas) {
        const c = getCard(id)
        assert(c.name === name && c.colors[0] === color && c.cost === cost && c.type === "spirit" && c.effects.length === 0, `${id} は${name}（${color}・コスト${cost}・バニラ）`)
    }
    for (const id of [RED7K, DECADE, DEN_DECADE, RYUKI, BLADE, W_JOKER]) assert(getCard(id).family.includes("仮面"), `${id} は仮面`)
    assert(getCard(DEN_DECADE).name === "ディケイド電王" && getCard(W_JOKER).name.includes("W") && getCard(RED7K).cost === 7, "名前で見る3枚")
    assert(getCard(NEXUS).type === "nexus" && getCard(ULT).type === "ultimate" && getCard(MAGIC).type === "magic", "ネクサス・アルティメット・マジック")
    for (const [id, color] of [[W_BRAVE, "white"], [W_BRAVE2, "white"], [R_BRAVE, "red"], [R_BRAVE2, "red"]] as const) {
        assert(getCard(id).type === "brave" && getCard(id).colors.join() === color, `${id} は${color}のブレイヴ`)
    }
}

type Pick = "skip" | { id: string } | { option: string } | { card: number }

function game(seed: string, interactive = false): GameState {
    const s = createGame(`1985-${seed}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function combine(s: GameState, host: CardInstance, cardId: string): CardInstance {
    const b = createInstance(cardId, s.turn, 0)
    attachBrave(s, "p1", host, b, { summoned: true })
    refreshLevelAsOverrides(s)
    return b
}

const onField = (s: GameState, pid: PlayerId, inst: CardInstance): boolean =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates, ...s.players[pid].field.nexuses].some((x) => x.instanceId === inst.instanceId)

function ok(s: GameState, pid: PlayerId, action: GameAction, label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}（${err ?? "ok"}）`)
}

// 選択待ちに picks を順に答え、尽きたら先頭の候補で答える
function answer(s: GameState, ...picks: Pick[]): void {
    for (let n = 0; s.pendingChoice && n < 60; n++) {
        const c = s.pendingChoice
        const p = picks.shift()
        const a: Extract<GameAction, { type: "resolveChoice" }> = { type: "resolveChoice" }
        if (p === "skip") {
            // 何も付けない＝選ばない
        } else if (p) Object.assign(a, "id" in p ? { instanceId: p.id } : "option" in p ? { option: p.option } : { cardIndex: p.card })
        else if (c.orderPick) a.order = [...c.orderPick.keys]
        else if (c.kind === "target") a.instanceId = c.candidates.find((id) => !c.selectedIds?.includes(id))!
        else if (c.kind === "option") a.option = c.options![0]!
        else a.cardIndex = c.cardIndices!.find((i) => !c.selectedCardIndices?.includes(i))!
        const err = handleAction(s, c.pid, a)
        if (err !== null) {
            assert(false, `選択「${c.prompt}」に答えられる（${err}）`)
            break
        }
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
}

// pid のアタック宣言（『アタック時』の解決まで。対話なら picks で答える）
function attack(s: GameState, inst: CardInstance, picks: Pick[] = [], pid: PlayerId = "p1"): void {
    s.turnPlayer = pid
    s.phase = "attack"
    ok(s, pid, { type: "attack", instanceId: inst.instanceId }, `${getCard(inst.cardId).name}でアタックできる`)
    answer(s, ...picks)
}

function passUntil(s: GameState, done: () => boolean): void {
    for (let i = 0; i < 8 && !done() && !s.pendingChoice; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
}
const closeFlash = (s: GameState): void => passUntil(s, () => !s.isFlashTiming || s.battle === null)

// フラッシュを閉じてブロックせずライフで受ける
function hit(s: GameState, defender: PlayerId = "p2"): void {
    closeFlash(s)
    ok(s, defender, { type: "takeLife" }, "ライフで受ける")
}
function block(s: GameState, blocker: CardInstance, pid: PlayerId = "p2"): void {
    closeFlash(s)
    ok(s, pid, { type: "block", instanceId: blocker.instanceId }, "ブロックできる")
}

// p1 のアタック中のフラッシュで【チェンジ】を使う。base は疲労してアタックしている
function change(s: GameState, base: CardInstance, id: string, ...picks: Pick[]): void {
    attack(s, base)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    s.players.p1.hand.push(id)
    ok(s, "p1", { type: "useHandAbility", handIndex: s.players.p1.hand.length - 1, effectId: `${id}-e1` }, `${getCard(id).name}の【チェンジ】を使う`)
    answer(s, ...picks)
}
function swapped(s: GameState, base: CardInstance, id: string): void {
    assert(base.cardId === id && !base.isRested && s.battle?.attackerInstanceId === base.instanceId, `${id}：回復状態で入れ替わり、アタックを続けている`)
    assert(s.players.p1.hand.includes(DECADE), `${id}：元のスピリットは手札へ`)
}

// p1 の base でアタックし、相手のパスの後に top を《煌臨》する
function kourin(s: GameState, base: CardInstance, top: string, ...picks: Pick[]): string | null {
    s.players.p1.hand.push(top)
    s.players.p1.soulCore = { zone: "reserve" }
    attack(s, base)
    ok(s, "p2", { type: "pass" }, "相手がパスする")
    const err = handleAction(s, "p1", { type: "kourin", handIndex: s.players.p1.hand.length - 1, targetInstanceId: base.instanceId })
    answer(s, ...picks)
    return err
}

const byOpp = (s: GameState, action: EffectAction, target: CardInstance, color: Color = "purple", type: CardType = "spirit"): void => {
    const aimed = { ...action, filter: { ...("filter" in action ? (action.filter as object) : {}), instanceIn: [target.instanceId] } } as EffectAction
    resolveAction(s, "p2", null, { type: "sequence", actions: [aimed, { type: "settleDerived" }] }, target.instanceId, [color], type)
}
const DESTROY: EffectAction = { type: "destroy", count: 1 }

function summonMain(s: GameState, id: string, cores: number, ...picks: Pick[]): CardInstance {
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.hand.push(id)
    ok(s, "p1", { type: "summon", handIndex: s.players.p1.hand.length - 1, cores }, `${getCard(id).name}を召喚する`)
    answer(s, ...picks)
    return s.players.p1.field.spirits.find((x) => x.cardId === id)!
}

console.log("=== 029 アクセル：【神速】・アタック/ブロック時コア ===")
{
    for (const id of [C("029"), C("030")]) {
        const s = game(`soku-${id}`)
        attack(s, put(s, "p1", DECADE))
        handleAction(s, "p2", { type: "pass" })
        s.players.p1.hand = [id]
        const cost = effectiveCost(s, "p1", getCard(id))
        s.players.p1.reserve = cost + 1
        ok(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 }, `${id}：フラッシュに【神速】で召喚する`)
        assert(s.players.p1.reserve === 0 && s.players.p1.field.spirits.some((x) => x.cardId === id), `${id}：リザーブから払って場に出る`)

        const n = game(`soku-ng-${id}`)
        const rich = put(n, "p1", DECADE, 10)
        attack(n, rich)
        handleAction(n, "p2", { type: "pass" })
        n.players.p1.hand = [id]
        n.players.p1.reserve = 1
        assert(handleAction(n, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, paySources: [{ instanceId: rich.instanceId, count: 4 }] }) !== null, `${id}：フィールドのコアでは払えない`)
    }
    const s = game("029-atk")
    attack(s, put(s, "p1", C("029")))
    assert(s.players.p1.reserve === 13, "029：アタック時、リザーブにコア1個")
    const b = game("029-blk")
    const me = put(b, "p1", C("029"))
    attack(b, put(b, "p2", VANILLA), [], "p2")
    block(b, me, "p1")
    assert(b.players.p1.reserve === 13, "029：ブロック時、リザーブにコア1個")
}

console.log("=== 030 アクセルトライアル：コアは0個にならない・コア3個で回復 ===")
{
    const REMOVE: EffectAction = { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 3 }
    for (const phase of ["attack", "main"] as const) {
        for (const turn of ["p1", "p2"] as PlayerId[]) {
            const s = game(`030-e2-${phase}-${turn}`)
            put(s, "p1", C("030"))
            const kamen = put(s, "p1", DECADE, 2)
            const other = put(s, "p1", GREEN4, 2)
            s.phase = phase
            s.turnPlayer = turn
            byOpp(s, REMOVE, kamen)
            byOpp(s, REMOVE, other)
            assert(phase === "attack" ? onField(s, "p1", kamen) && kamen.cores === 1 : !onField(s, "p1", kamen), `030：${phase}（${turn}のターン）、仮面のコアは${phase === "attack" ? "1個残る" : "0個になる"}`)
            assert(!onField(s, "p1", other), "030：仮面でないスピリットは消滅する")
        }
    }
    // Q13070：仮面のコアすべてを使ってマジックのコストは払えない
    const s = game("030-pay")
    put(s, "p1", C("030"))
    const kamen = put(s, "p1", DECADE, 5)
    attack(s, put(s, "p1", GREEN4))
    handleAction(s, "p2", { type: "pass" })
    s.players.p1.hand = [MAGIC]
    put(s, "p2", VANILLA)
    s.players.p1.reserve = 0
    const cost = effectiveCost(s, "p1", getCard(MAGIC))
    kamen.cores = cost
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySources: [{ instanceId: kamen.instanceId, count: cost }] }) !== null, "030：コアすべてでは払えない（Q13070）")
    kamen.cores = cost + 1
    ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySources: [{ instanceId: kamen.instanceId, count: cost }] }, "030：1個残るなら払える")

    for (const [cores, can] of [[4, true], [3, false]] as const) {
        const r = game(`030-e3-${cores}`, true)
        const me = put(r, "p1", C("030"), cores)
        attack(r, me)
        assert(me.isRested === !can && me.cores === (can ? 1 : 3) && r.players.p1.trashCores === (can ? 3 : 0), `030：コア${cores}個なら${can ? "3個払って回復する" : "払えない（1個残るため）"}`)
    }
}

console.log("=== 032 アクセルブースター ===")
{
    const s = game("032")
    const base = put(s, "p1", DECADE, 1)
    const before = s.players.p1.trashCores
    const cost = 4 // 場に緑のシンボルは無い
    change(s, base, C("032"))
    swapped(s, base, C("032"))
    assert(s.players.p1.trashCores === before + cost + 1, "032：支払った4個とは別に、ボイドからトラッシュへ1個")
    for (const [cores, life] of [[3, 3], [1, 4]] as const) {
        const a = game(`032-e2-${cores}`)
        attack(a, put(a, "p1", C("032"), cores))
        hit(a)
        assert(a.players.p2.life === life, `032：コア${cores}個でライフを減らすと残り${life}`)
    }
    const b = game("032-blocked")
    const guard = put(b, "p2", VANILLA)
    attack(b, put(b, "p1", C("032"), 3))
    block(b, guard)
    closeFlash(b)
    assert(b.players.p2.life === 5, "032：ブロックされたらライフは減らない")
}

console.log("=== 033・039 アタックしているスピリットを BP+2000 して入れ替え ===")
for (const [id, bp] of [[C("033"), 4000], [C("039"), 6000]] as const) {
    const s = game(`bp-${id}`, true)
    const base = put(s, "p1", DECADE)
    const other = put(s, "p1", VANILLA)
    change(s, base, id, { id: base.instanceId }, { id: base.instanceId })
    swapped(s, base, id)
    assert(effectiveBp(s, "p1", base) === bp && effectiveBp(s, "p1", other) === 1000, `${id}：入れ替わった後も BP+2000 が残る（${effectiveBp(s, "p1", base)}）`)
}
{
    const s = game("033-e2")
    s.players.p1.reserve = 12
    const cost = effectiveCost(s, "p1", getCard(C("033")))
    summonMain(s, C("033"), 1)
    assert(s.players.p1.reserve === 12 - cost - 1 + 1, "033：召喚時、リザーブにコア1個")
    for (const [cores, gone] of [[2, true], [1, false]] as const) {
        const a = game(`039-e2-${cores}`)
        const nx = put(a, "p2", NEXUS, 0)
        attack(a, put(a, "p1", C("039"), cores))
        assert(!onField(a, "p2", nx) === gone && a.players.p2.hand.includes(NEXUS) === gone, `039：コア${cores}個で相手のネクサスは${gone ? "手札へ" : "残る"}`)
    }
}

console.log("=== 036 プラットフォーム：3枚オープン ===")
{
    const rows: [string, string[], string[], string[]][] = [
        ["1枚ずつ", [DECADE, C("063"), VANILLA], [DECADE, C("063")], [VANILLA]],
        ["仮面は1枚だけ・道化のスピリットは加えない", [DECADE, RYUKI, RED5], [DECADE], [RYUKI, RED5]],
        ["道化のブレイヴも1枚だけ", [C("063"), C("063"), VANILLA], [C("063")], [C("063"), VANILLA]],
    ]
    for (const [label, deck, hand, trash] of rows) {
        for (const interactive of [false, true]) {
            const s = game(`036-${label}-${interactive}`, interactive)
            s.players.p1.deck.unshift(...deck)
            summonMain(s, C("036"), 1)
            assert(s.players.p1.hand.join() === hand.join() && [...s.players.p1.trashCards].sort().join() === [...trash].sort().join(), `036：${label}（手札 ${s.players.p1.hand.join()}／トラッシュ ${s.players.p1.trashCards.join()}）`)
        }
    }
    const s = game("036-skip", true)
    s.players.p1.deck.unshift(DECADE)
    summonMain(s, C("036"), 1, "skip")
    assert(s.players.p1.hand.length === 0 && s.players.p1.deck[0] === DECADE, "036：オープンしないことを選べる")
}

console.log("=== 037 アルタイルフォーム ===")
{
    const s = game("037")
    const me = put(s, "p1", C("037"))
    const c3 = put(s, "p1", RED3)
    const c4 = put(s, "p1", GREEN4)
    assert(hasHeavyArmorAgainst(me, ["purple"]) && hasHeavyArmorAgainst(me, ["white"]) && !hasHeavyArmorAgainst(me, ["red"]), "037：【重装甲：紫/白】は紫を防ぎ、赤は防がない")
    byOpp(s, DESTROY, me, "purple")
    byOpp(s, DESTROY, me, "white")
    assert(onField(s, "p1", me) && !me.isRested, "037：紫・白の効果を受けない（残ったのではないので疲労もしない）")
    byOpp(s, DESTROY, c3)
    byOpp(s, DESTROY, c4)
    assert(onField(s, "p1", c3) && c3.isRested, "037：コスト3は疲労状態で残る")
    assert(!onField(s, "p1", c4), "037：コスト4は残れない")
    byOpp(s, DESTROY, me, "red")
    assert(onField(s, "p1", me) && me.isRested, "037：自身も赤の効果で破壊されたとき疲労状態で残る")
    resolveAction(s, "p1", null, { type: "sequence", actions: [{ type: "destroy", side: "own", count: 1 }, { type: "settleDerived" }] }, c3.instanceId, ["red"], "spirit")
    assert(!onField(s, "p1", c3), "037：自分の効果の破壊では残れない")

    const d = game("037-decline", true)
    put(d, "p1", C("037"))
    const v = put(d, "p1", RED3)
    byOpp(d, DESTROY, v)
    answer(d, "skip")
    assert(!onField(d, "p1", v), "037：残さないことを選べる")
}

console.log("=== 038 ベガフォーム ===")
{
    const s = game("038")
    const base = put(s, "p1", DECADE)
    const lows = [put(s, "p2", RED3), put(s, "p2", VANILLA)]
    const high = put(s, "p2", GREEN4)
    change(s, base, C("038"))
    swapped(s, base, C("038"))
    assert(lows.every((x) => !onField(s, "p2", x)) && s.players.p2.hand.length === 2 && onField(s, "p2", high), "038：コスト3以下だけすべて手札へ")
    for (const [cores, safe] of [[3, true], [1, false]] as const) {
        const g = game(`038-e2-${cores}`)
        const me = put(g, "p1", C("038"), cores)
        const kamen = put(g, "p1", DECADE)
        const other = put(g, "p1", GREEN4)
        for (const t of [kamen, other, me]) byOpp(g, DESTROY, t)
        assert(onField(g, "p1", kamen) === safe && onField(g, "p1", me) === safe && !onField(g, "p1", other), `038：コア${cores}個で仮面は${safe ? "破壊されない" : "破壊される"}・仮面以外は破壊される`)
    }
}

console.log("=== 040 ウイングフォーム ===")
{
    const blockable = (s: GameState, blocker: CardInstance, atk: CardInstance): boolean => {
        s.battle = { ...s.battle!, attackerInstanceId: atk.instanceId }
        return canBlock(s, "p2", blocker, "p1", atk) === null
    }
    for (const swap of [true, false]) {
        const s = game(`040-${swap}`, true)
        const base = put(s, "p1", DECADE)
        const den = put(s, "p1", DEN_DECADE)
        const c6 = put(s, "p2", PURPLE6)
        const c7 = put(s, "p2", BLUE7)
        change(s, base, C("040"), swap ? { id: base.instanceId } : "skip")
        if (swap) swapped(s, base, C("040"))
        else assert(base.cardId === DECADE && base.isRested && s.players.p1.trashCards.includes(C("040")), "040：破棄を選べば入れ替わらない")
        assert(blockable(s, c6, base) === !swap, `040：${swap ? "入れ替わった電王はコスト6にブロックされない" : "電王を含まないディケイドはコスト6がブロックできる"}`)
        assert(blockable(s, c7, base) && blockable(s, c7, den) && !blockable(s, c6, den), "040：場の電王すべてに掛かり、コスト7はブロックできる")
        const late = put(s, "p1", C("039"))
        assert(!blockable(s, c6, late), "040：後から出た電王にも掛かる")
    }
    for (const [cores, on] of [[3, true], [1, false]] as const) {
        const s = game(`040-e2-${cores}`)
        const me = put(s, "p1", C("040"), cores, true)
        const white = put(s, "p1", WHITE4, 1, true)
        const red = put(s, "p1", RED3, 1, true)
        s.phase = "attack"
        ok(s, "p1", { type: "endTurn" }, "ターンを終える")
        assert(me.isRested === !on && white.isRested === !on && red.isRested, `040：コア${cores}個で、エンドステップに白だけ${on ? "回復する" : "（Lv1なので）回復しない"}`)
    }
}

console.log("=== 041 ガンフォーム ===")
{
    const s = game("041")
    const base = put(s, "p1", DECADE)
    const nx = put(s, "p2", NEXUS, 0)
    change(s, base, C("041"))
    swapped(s, base, C("041"))
    assert(!onField(s, "p2", nx) && s.players.p2.deck.at(-1) === NEXUS, "041：相手のネクサスをデッキの下へ")

    for (const mode of ["コア2個", "ソウルコア"]) {
        for (const blocking of [false, true]) {
            const g = game(`041-e2-${mode}-${blocking}`, true)
            const me = put(g, "p1", C("041"), 4)
            g.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
            const foe = put(g, "p2", RED3)
            if (blocking) {
                attack(g, foe, [], "p2")
                block(g, me, "p1")
            } else attack(g, me)
            if (g.priorityPlayer === "p2") handleAction(g, "p2", { type: "pass" })
            ok(g, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB04-041-e2" }, `041：${blocking ? "ブロック" : "アタック"}中に使える`)
            const label = g.pendingChoice?.options?.find((o) => o.includes(mode))
            assert(label !== undefined, `041：「${mode}」を選べる`)
            answer(g, { option: label! })
            assert(!onField(g, "p2", foe) && g.players.p2.hand.includes(RED3), "041：相手のスピリットが手札へ")
            assert(mode === "コア2個" ? me.cores === 2 && g.players.p1.trashCores === 2 : me.cores === 3 && (g.players.p1.soulCore as { zone: string } | null)?.zone === "trash", `041：${mode}をトラッシュに置いた`)
        }
    }
    for (const [label, cores, foe] of [["Lv1", 2, true], ["相手がいない", 4, false]] as const) {
        const g = game(`041-ng-${label}`)
        const me = put(g, "p1", C("041"), cores)
        if (foe) put(g, "p2", RED3)
        attack(g, me)
        handleAction(g, "p2", { type: "pass" })
        handleAction(g, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "CB04-041-e2" })
        assert(me.cores === cores && g.players.p2.hand.length === 0, `041：${label}なら払わない`)
    }
}

console.log("=== 042 ソードフォーム ===")
{
    const s = game("042")
    const base = put(s, "p1", DECADE)
    const c7 = put(s, "p2", BLUE7)
    const c6 = put(s, "p2", PURPLE6)
    change(s, base, C("042"))
    swapped(s, base, C("042"))
    assert(!onField(s, "p2", c6) && s.players.p2.deck.at(-1) === PURPLE6 && onField(s, "p2", c7), "042：コスト6をデッキの下へ。コスト7は選べない")
    for (const [label, burst, pick] of [["破棄する", true, undefined], ["断る", true, "skip"], ["バーストなし", false, undefined]] as const) {
        const g = game(`042-e2-${label}`, true)
        const foe = put(g, "p2", RED3)
        if (burst) placeBurst(g, "p2", "SD42-014")
        attack(g, put(g, "p1", C("042")), pick ? [pick] : [])
        const did = label === "破棄する"
        assert(onField(g, "p2", foe) === !did && (g.players.p2.burst === null) === (did || !burst), `042：${label}（${did ? "手札に戻す" : "戻さない"}）`)
    }
}

console.log("=== 043 G電王 ===")
{
    const s = game("043")
    placeBurst(s, "p1", C("043"))
    const atk = put(s, "p2", VANILLA)
    const foe = put(s, "p2", RED3)
    const reserve = s.players.p1.reserve
    attack(s, atk, [], "p2")
    hit(s, "p1")
    const me = s.players.p1.field.spirits.find((x) => x.cardId === C("043"))
    assert(s.players.p1.burst === null && me !== undefined, "043：ライフ減少後に発動し、コストを払わず召喚される")
    assert(s.players.p2.hand.length === 1 && [atk, foe].filter((x) => onField(s, "p2", x)).length === 1, "043：相手のスピリット1体を手札へ")
    // 減ったライフ1個と、ボイドからの1個。召喚で me の上に置いた分を足し戻す
    assert(s.players.p1.reserve + (me?.cores ?? 0) === reserve + 2, "043：ボイドからリザーブに1個（無償召喚なので支払いは無い）")

    for (const [label, cores, pick, where] of [["Lv2で戻す", 3, undefined, "deck"], ["Lv2で断る", 3, "skip", "trash"], ["Lv1", 1, undefined, "trash"]] as const) {
        const g = game(`043-e2-${label}`, true)
        const x = put(g, "p1", C("043"), cores)
        byOpp(g, DESTROY, x)
        answer(g, ...(pick ? [pick as Pick] : []))
        assert(!onField(g, "p1", x) && (g.players.p1.deck[0] === C("043")) === (where === "deck") && g.players.p1.trashCards.includes(C("043")) === (where === "trash"), `043：${label}→${where}`)
    }
}

console.log("=== 044 ゼロフォーム ===")
{
    const s = game("044")
    const base = put(s, "p1", DECADE)
    put(s, "p2", PURPLE8)
    change(s, base, C("044"))
    swapped(s, base, C("044"))
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.deck[0] === PURPLE8, "044：相手のスピリットをデッキの上へ")

    for (const id of [RED3, ULT]) {
        const g = game(`044-e2-${id}`, true)
        const foe = put(g, "p2", id)
        const guard = put(g, "p2", PURPLE8)
        const me = put(g, "p1", C("044"))
        attack(g, me)
        assert(onField(g, "p2", foe) !== g.players.p2.hand.includes(id), "044：戻したカードは手札にある")
        assert(g.players.p2.hand.length === 1, `044：${getCard(id).type}を選べる場面で1体戻す`)
        assert(!onField(g, "p2", guard) || canBlock(g, "p2", guard, "p1", me) !== null, "044：このターン、ブロックされない")
    }
    // Q13091：既にブロックされなくても戻せる
    const q = game("044-q13091")
    const me = put(q, "p1", C("044"))
    resolveAction(q, "p1", me, { type: "timedEffect", content: [{ type: "unblockable" }], duration: "turn", target: "self" })
    put(q, "p2", RED3)
    attack(q, me)
    assert(q.players.p2.hand.includes(RED3), "044：既にブロックされなくても戻せる（Q13091）")
    // 払えなければブロックされる
    const n = game("044-none")
    const m2 = put(n, "p1", C("044"))
    attack(n, m2)
    assert(canBlock(n, "p2", put(n, "p2", RED3), "p1", m2) === null, "044：戻す相手がいなければ、ブロックされる")
}

console.log("=== 045 アックスフォーム ===")
{
    const s = game("045")
    const base = put(s, "p1", DECADE)
    put(s, "p2", PURPLE8)
    change(s, base, C("045"))
    swapped(s, base, C("045"))
    assert(s.players.p2.hand.includes(PURPLE8), "045：相手のスピリットを手札へ")
    for (const id of [C("045"), DECADE]) {
        const g = game(`045-e2-${id}`)
        const me = put(g, "p1", id, 1, true)
        attack(g, put(g, "p2", VANILLA), [], "p2")
        closeFlash(g)
        assert((handleAction(g, "p1", { type: "block", instanceId: me.instanceId }) === null) === (id === C("045")), `045：疲労状態で${getCard(id).name}が${id === DECADE ? "ブロックできない" : "ブロックできる"}`)
    }
    for (const [cores, color, gone] of [[3, "red", false], [3, "green", false], [3, "white", false], [3, "purple", true], [1, "red", true]] as const) {
        const g = game(`045-e3-${cores}-${color}`)
        const me = put(g, "p1", C("045"), cores)
        byOpp(g, DESTROY, me, color)
        assert(!onField(g, "p1", me) === gone, `045：コア${cores}個で${color}の効果を${gone ? "受ける" : "受けない"}`)
    }
}

console.log("=== 046 ライナーフォーム ===")
{
    for (const [id, can] of [[WHITE4, true], [WHITE3, false], [GREEN4, false]] as const) {
        const s = game(`046-e1-${id}`)
        const base = put(s, "p1", id)
        assert((kourin(s, base, C("046")) === null) === can, `046：${getCard(id).name}に${can ? "重ねられる" : "重ねられない"}`)
    }
    // 煌臨時に払って回復 → 同じターンのアタック時はもう使えない
    const s = game("046-once", true)
    const base = put(s, "p1", WHITE4, 1)
    const a = put(s, "p2", RED3)
    const u = put(s, "p2", ULT)
    assert(kourin(s, base, C("046")) === null && !base.isRested, "046：煌臨時、相手を手札に戻して回復する")
    assert(s.players.p2.hand.length === 1, "046：1体だけ戻した")
    hit(s)
    attack(s, base)
    assert(base.isRested && s.players.p2.hand.length === 1 && [a, u].filter((x) => onField(s, "p2", x)).length === 1, "046：煌臨時に使ったターンは、アタック時にもう戻せない（合わせてターンに1回）")

    // 回復状態なら戻せない（Q13095）。その後のアタック時には使える
    const q = game("046-q13095")
    const idle = put(q, "p1", WHITE4)
    const atk = put(q, "p1", VANILLA)
    put(q, "p2", RED3)
    q.players.p1.hand = [C("046")]
    q.players.p1.soulCore = { zone: "reserve" }
    attack(q, atk)
    handleAction(q, "p2", { type: "pass" })
    ok(q, "p1", { type: "kourin", handIndex: 0, targetInstanceId: idle.instanceId }, "046：回復状態のスピリットに重ねる")
    assert(q.players.p2.hand.length === 0, "046：回復状態のときは戻せない（Q13095）")
    hit(q)
    attack(q, idle)
    assert(q.players.p2.hand.includes(RED3) && !idle.isRested, "046：不発は回数に数えず、アタック時に使える")

    const no = game("046-skip", true)
    const kept = put(no, "p2", RED3)
    const tired = put(no, "p1", C("046"))
    attack(no, tired, ["skip"])
    assert(onField(no, "p2", kept) && tired.isRested, "046：戻さないことを選べる（回復もしない）")

    // アルティメットも戻せる
    const g = game("046-ult")
    put(g, "p2", ULT)
    const me = put(g, "p1", C("046"))
    attack(g, me)
    assert(g.players.p2.hand.includes(ULT) && !me.isRested, "046：アルティメットを戻して回復する")

    for (const [label, cores, brave, type, gone] of [
        ["合体Lv2・スピリットの効果", 2, true, "spirit", false], ["合体Lv2・アルティメットの効果", 2, true, "ultimate", false], ["合体Lv2・マジックの効果", 2, true, "magic", true],
        ["合体Lv1", 1, true, "spirit", true], ["非合体Lv2", 2, false, "spirit", true],
    ] as const) {
        const k = game(`046-e4-${label}`)
        const x = put(k, "p1", C("046"), cores)
        if (brave) combine(k, x, W_BRAVE)
        byOpp(k, DESTROY, x, "purple", type)
        assert(!onField(k, "p1", x) === gone, `046：${label}は${gone ? "受ける" : "受けない"}`)
    }
}

console.log("=== 047 ファングジョーカー ===")
{
    const s = game("047")
    const base = put(s, "p1", DECADE)
    const fresh = put(s, "p2", RED3)
    const rested = put(s, "p2", PURPLE8, 1, true)
    change(s, base, C("047"))
    swapped(s, base, C("047"))
    assert(onField(s, "p2", fresh) && !onField(s, "p2", rested) && s.players.p2.deck.at(-1) === PURPLE8, "047：疲労状態の相手だけデッキの下へ")
    for (const [cores, must] of [[1, true], [3, false]] as const) {
        const g = game(`047-e2-${cores}`)
        const me = put(g, "p1", C("047"), cores)
        const other = put(g, "p1", VANILLA)
        g.phase = "attack"
        g.turnPlayer = "p1"
        attack(g, other)
        hit(g)
        assert((handleAction(g, "p1", { type: "endTurn" }) !== null) === must, `047：コア${cores}個で、ほかが先にアタックしてもよく（Q13099）、アタックしないまま終えることは${must ? "できない" : "できる"}`)
        assert(onField(g, "p1", me), "047：場に残っている")
    }
    for (const [cores, on] of [[3, true], [1, false]] as const) {
        const g = game(`047-e3-${cores}`)
        const r = [put(g, "p2", RED3, 1, true), put(g, "p2", GREEN4, 1, true)]
        const f = put(g, "p2", VANILLA)
        attack(g, put(g, "p1", C("047"), cores))
        assert(r.every((x) => onField(g, "p2", x) === !on) && onField(g, "p2", f), `047：コア${cores}個で疲労状態の相手すべてを${on ? "手札へ" : "戻さない"}`)
    }
}

console.log("=== 048 ルナトリガー ===")
{
    const setup = (seed: string, foe: boolean, trash: string[]): { s: GameState; base: CardInstance; x: CardInstance | null } => {
        const s = game(`048-${seed}`, true)
        s.players.p2.trashCards = [...trash]
        return { s, base: put(s, "p1", DECADE), x: foe ? put(s, "p2", RED3) : null }
    }
    const [EX, OUT] = getCard(C("048")).effects.flatMap((e) => (e.kind === "handActivated" && e.action.type === "change" && e.action.then.type === "chooseActionMode" ? e.action.then.modes.map((m) => m.label) : []))
    const one = setup("exhaust", true, [VANILLA, RED2, RED3])
    change(one.s, one.base, C("048"), { option: EX! })
    swapped(one.s, one.base, C("048"))
    assert(one.x!.isRested && one.s.players.p1.trashCores === 4 + 1 && one.s.players.p2.trashCards.length === 3, "048：疲労させてトラッシュにコア1個（除外はしない）")
    const two = setup("exclude", true, [VANILLA, RED2, RED3])
    change(two.s, two.base, C("048"), { option: OUT! }, { card: 0 }, { card: 2 })
    swapped(two.s, two.base, C("048"))
    assert(!two.x!.isRested && two.s.players.p1.trashCores === 4 && two.s.players.p2.trashCards.length === 1, "048：選んだ2枚を除外（疲労もコアもなし）")
    // できなくても選択肢は両方出る（「または」。2026-08-16 ユーザー確認）。「ことで」でない除外を選べば、0枚でも入れ替えはできる
    const three = setup("only-exclude", false, [VANILLA, RED2])
    change(three.s, three.base, C("048"), { option: OUT! })
    assert(three.s.players.p2.trashCards.length === 0 && three.base.cardId === C("048") && three.s.players.p1.trashCores === 4, "048：疲労させる相手がいなければ除外になる")
    const none = setup("none", false, [])
    change(none.s, none.base, C("048"), { option: OUT! })
    assert(none.base.cardId === C("048") && none.s.players.p1.trashCores === 4, "048：どちらもできなくても入れ替えはできる")

    const g = game("048-e2")
    const foe = put(g, "p2", RED3)
    attack(g, put(g, "p1", C("048")))
    assert(foe.isRested, "048：アタック時、相手1体を疲労させる")
}

console.log("=== 049 タンクタンクフォーム ===")
{
    for (const [id, can] of [[RED6, true], [WHITE5, false]] as const) {
        const s = game(`049-e1-${id}`)
        assert((kourin(s, put(s, "p1", id, 2), C("049")) === null) === can, `049：コスト${getCard(id).cost}に${can ? "重ねられる" : "重ねられない"}`)
    }
    const s = game("049-summon")
    const mine = [put(s, "p1", VANILLA), put(s, "p1", GREEN4)]
    const foe = put(s, "p2", VANILLA)
    s.players.p1.reserve = 20
    const me = summonMain(s, C("049"), 1)
    assert(currentLevel(mine[0]!).level === 3 && currentLevel(mine[1]!).level === 2 && currentLevel(me).level === 2, "049：それぞれの最高Lv（Lv3・Lv2。Q13104）")
    assert(currentLevel(put(s, "p1", VANILLA)).level === 3, "049：後から出たスピリットにも効く")
    assert(currentLevel(foe).level === 1 && onField(s, "p2", foe), "049：相手には掛からず、召喚では破壊しない")

    // 「ハザード」を含むスピリットは CB04-X01（別の単位）だけなので、ここではカード名を一時的に変えて確かめる
    const data = getCard(RED6) as { name: string }
    const original = data.name
    for (const [name, broken] of [["ラビットタンクハザードフォーム", true], [original, false]] as const) {
        data.name = name
        const g = game(`049-e3-${broken}`)
        const ally = put(g, "p1", VANILLA)
        const low = put(g, "p2", RED3)
        const high = put(g, "p2", PURPLE8)
        assert(kourin(g, put(g, "p1", RED6, 2), C("049")) === null, "049：重ねる")
        data.name = original
        assert(currentLevel(ally).level === 3, "049：煌臨時も最高Lvになる")
        assert(onField(g, "p2", low) && !onField(g, "p2", high) === broken, `049：${broken ? "ハザードなら最もコストの高い相手を破壊" : "ハザードでなければ破壊しない"}`)
    }
}

console.log("=== 051 クローズ ===")
{
    const step = (seed: string, trash: number, soul: boolean, picks: (ids: { me: string; ally: string }) => Pick[]): { s: GameState; me: CardInstance; ally: CardInstance; red: CardInstance; weak: CardInstance; strong: CardInstance } => {
        const s = game(`051-${seed}`, true)
        const me = put(s, "p1", C("051"))
        const ally = put(s, "p1", C("037"))
        const red = put(s, "p1", VANILLA)
        const strong = put(s, "p2", PURPLE8)
        const weak = put(s, "p2", GREEN4) // BP5000
        s.players.p1.trashCores = trash
        if (soul) s.players.p1.soulCore = { zone: "trash" }
        s.phase = "main"
        s.turnPlayer = "p1"
        ok(s, "p1", { type: "nextPhase" }, "アタックステップへ")
        answer(s, ...picks({ me: me.instanceId, ally: ally.instanceId }))
        assert(red.cores === 1 && onField(s, "p2", strong), "051：仮面以外には置けず、BP5000を超える相手は破壊しない")
        return { s, me, ally, red, weak, strong }
    }
    const a = step("other-self", 3, false, (i) => [{ id: i.ally }, { id: i.me }])
    assert(a.ally.cores === 2 && a.me.cores === 2 && a.s.players.p1.trashCores === 1, "051：2個を別々に置ける（3個目は置けない）")
    assert(!onField(a.s, "p2", a.weak), "051：ほかのスピリットに置いたので BP5000 を破壊（最後に自身へ置いても）")
    const b = step("self-only", 3, false, (i) => [{ id: i.me }, { id: i.me }])
    assert(b.me.cores === 3 && onField(b.s, "p2", b.weak), "051：自身だけに置いたなら破壊しない")
    const c = step("zero", 3, false, () => ["skip"])
    assert(c.s.players.p1.trashCores === 3 && onField(c.s, "p2", c.weak), "051：置かなければ破壊しない")
    const d = step("soul-only", 1, true, () => [])
    assert(d.s.players.p1.trashCores === 1 && d.s.players.p1.soulCore?.zone === "trash" && onField(d.s, "p2", d.weak), "051：[ソウルコア]しか無ければ置けない")
    const e = step("soul-and-one", 2, true, (i) => [{ id: i.ally }])
    assert(e.ally.cores === 2 && e.s.players.p1.soulCore?.zone === "trash" && !onField(e.s, "p2", e.weak), "051：[ソウルコア]は残して1個だけ置く")

    for (const [cores, n] of [[3, 1], [1, 0]] as const) {
        const g = game(`051-e2-${cores}`)
        attack(g, put(g, "p1", C("051"), cores))
        assert(g.players.p1.hand.length === n, `051：コア${cores}個で${n}枚ドロー`)
    }
}

console.log("=== 052 グリス ===")
{
    const s = game("052-e1")
    put(s, "p1", C("052"))
    for (const color of ["red", "purple", "green", "white", "yellow", "blue"] as Color[]) assert(countSymbols(s.players.p1, [color]) === 1, `052：${color}のシンボルとして1つ`)
    // シンボル1つで減らせるのは1つだけ（Q13115）。052 は6色1つずつの軽減を持つ
    assert(effectiveCost(s, "p1", getCard(C("052"))) === 3, "052：6色の軽減を1つしか満たさない（Q13115）")

    for (const [cores, foeId, foeCores, gone, refreshed] of [
        [3, GREEN4, 1, true, false], [4, GREEN4, 1, true, true], [4, GREEN4, 3, false, false], [1, GREEN4, 1, false, false],
    ] as const) {
        const g = game(`052-e2-${cores}-${foeCores}`)
        const foe = put(g, "p2", foeId, foeCores)
        const me = put(g, "p1", C("052"), cores)
        attack(g, me)
        assert(!onField(g, "p2", foe) === gone && me.isRested === !refreshed, `052：コア${cores}個・相手BP${foeCores === 1 ? 5000 : 7000}→${gone ? "破壊" : "残る"}・${refreshed ? "回復する" : "回復しない"}`)
        if (cores === 4 && !gone) assert(effectiveBp(g, "p2", foe) === 1000, "052：BP7000 は 1000 で残る")
    }
    // BPを比べて破壊しても回復しない
    const g = game("052-battle")
    const me = put(g, "p1", C("052"), 4)
    attack(g, me)
    const guard = put(g, "p2", VANILLA)
    block(g, guard)
    closeFlash(g)
    assert(!onField(g, "p2", guard) && me.isRested, "052：BPを比べた破壊では回復しない")
    // 自分のほかの効果で破壊しても回復しない
    const h = game("052-other")
    const me2 = put(h, "p1", C("052"), 4)
    attack(h, me2)
    const foe = put(h, "p2", VANILLA)
    resolveAction(h, "p1", null, { type: "sequence", actions: [DESTROY, { type: "settleDerived" }] }, foe.instanceId, ["red"], "magic")
    assert(!onField(h, "p2", foe) && me2.isRested, "052：ほかのカードの効果で破壊しても回復しない")
}

console.log("=== 053 ディエンド ===")
{
    for (const leave of [false, true]) {
        const s = game(`053-${leave}`)
        const nx = put(s, "p2", NEXUS, 0)
        const me = put(s, "p1", C("053"))
        s.players.p1.hand = [VANILLA, BLADE]
        attack(s, me)
        const got = s.players.p1.field.spirits.find((x) => x.cardId === BLADE)
        assert(got !== undefined && s.players.p1.hand.join() === VANILLA, "053：手札の仮面を召喚する（仮面以外は出さない）")
        assert(onField(s, "p2", nx), "053：『召喚時』は発揮されない")
        hit(s)
        if (leave) byOpp(s, DESTROY, me)
        ok(s, "p1", { type: "endTurn" }, "ターンを終える")
        assert(!onField(s, "p1", got!) && s.players.p1.hand.includes(BLADE), `053：エンドステップに手札へ戻る（ディエンドが${leave ? "いなくても。Q13119" : "いるとき"}）`)
    }
    const d = game("053-skip", true)
    d.players.p1.hand = [BLADE]
    attack(d, put(d, "p1", C("053")), ["skip"])
    assert(d.players.p1.hand.length === 1, "053：召喚しないことを選べる")
    for (const [cores, gone] of [[3, true], [1, false]] as const) {
        const g = game(`053-e2-${cores}`)
        const weak = put(g, "p2", GREEN4)
        const strong = put(g, "p2", PURPLE8)
        attack(g, put(g, "p1", C("053"), cores))
        assert(!onField(g, "p2", weak) === gone && onField(g, "p2", strong), `053：コア${cores}個で BP5000 以下を${gone ? "破壊" : "破壊しない"}`)
    }
}

console.log("=== 054 ディエンド コンプリートフォーム ===")
{
    const HAND = [RYUKI, RED7K, VANILLA, C("037")]
    const check = (s: GameState, label: string): void => {
        const f = s.players.p1.field.spirits.map((x) => x.cardId)
        assert(f.includes(RYUKI) && f.includes(C("037")) && !f.includes(RED7K) && !f.includes(VANILLA), `054：${label}、仮面のコスト6以下を2体召喚。コスト7と仮面以外は出さない`)
    }
    for (const interactive of [false, true]) {
        const s = game(`054-summon-${interactive}`, interactive)
        s.players.p1.hand = [...HAND]
        s.players.p1.reserve = 20
        summonMain(s, C("054"), 1)
        check(s, "召喚時")
        const k = game(`054-kourin-${interactive}`, interactive)
        k.players.p1.hand = [...HAND]
        assert(kourin(k, put(k, "p1", GREEN4), C("054")) === null, "054：コスト4に重ねられる")
        check(k, "煌臨時")
    }
    const n = game("054-ng")
    assert(kourin(n, put(n, "p1", WHITE3), C("054")) !== null, "054：コスト3には重ねられない")
    for (const [cores, draws] of [[2, 3], [1, 0]] as const) {
        const g = game(`054-e4-${cores}`)
        const me = put(g, "p1", C("054"), cores)
        put(g, "p1", DECADE)
        put(g, "p1", DEN_DECADE) // ディケイドを含む
        put(g, "p1", C("039")) // 電王だけ（数えない）
        put(g, "p2", DECADE) // 相手のスピリット（数えない）
        attack(g, me)
        assert(g.players.p1.hand.length === draws, `054：コア${cores}個で${draws}枚ドロー（自身を含めて数える）`)
    }
}

console.log("=== 063 デネブ ===")
{
    const s = game("063", true)
    const white = put(s, "p1", WHITE4)
    const red = put(s, "p1", GREEN4)
    const foe = put(s, "p2", RED3)
    s.players.p1.hand = [C("063")]
    s.phase = "main"
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 }, "063：召喚する")
    // 合体先を聞かれたら断る（スピリット状態で出す）。残りは対象の選択
    for (let n = 0; s.pendingChoice && n < 10; n++) {
        const c = s.pendingChoice
        const target = c.candidates.includes(foe.instanceId) ? foe : white
        const isHostAsk = c.prompt.includes("合体")
        const err = handleAction(s, c.pid, isHostAsk ? { type: "resolveChoice" } : { type: "resolveChoice", instanceId: target.instanceId })
        assert(err === null, `063：「${c.prompt}」に答えられる（${err ?? "ok"}）`)
        if (err !== null) break
        if (target === white && !isHostAsk) assert(!c.candidates.includes(red.instanceId), "063：コアを置けるのは白だけ")
    }
    assert(!onField(s, "p2", foe) && s.players.p2.hand.includes(RED3) && white.cores === 2 && red.cores === 1, "063：相手を手札に戻し、白のスピリットにコア1個")

    // コスト4のスピリット＋コスト4のブレイヴ＝8。デネブだけコスト0として数える
    for (const [id, can] of [[C("063"), true], [W_BRAVE, false]] as const) {
        const g = game(`063-e2-${id}`)
        const host = put(g, "p1", DECADE)
        combine(g, host, id)
        const found = changeSwapCandidates(g, "p1", C("038"), { family: "仮面", cost: { max: 6 } }).some((x) => x.instanceId === host.instanceId)
        assert(found === can, `063：${getCard(id).name}と合体したコスト4の仮面は【チェンジ】の相手に${can ? "なれる" : "なれない"}`)
        if (can) {
            change(g, host, C("038"))
            assert(host.cardId === C("038") && (host.braveRefs?.length ?? 0) === 1, "063：入れ替え後も合体したまま")
        }
    }
}

console.log("=== 074・075 マジック ===")
{
    const rows: [string, string, number, number][] = [
        [C("074"), W_JOKER, 3, 6], [C("074"), DECADE, 6, 6], [C("075"), DEN_DECADE, 2, 4], [C("075"), C("039"), 1, 3], [C("075"), DECADE, 4, 4], [C("075"), C("038"), 3, 3],
    ]
    for (const [id, atk, during, idle] of rows) {
        const s = game(`cost-${id}-${atk}`)
        const a = put(s, "p1", atk)
        // DEN_DECADE は「白としても扱う」ので白1つ、白のスピリットも白1つ軽減する
        const white = countSymbols(s.players.p1, ["white"]) > 0 && id === C("075") ? 1 : 0
        const base = getCard(id).cost - white
        assert(effectiveCost(s, "p1", getCard(id)) === base, `${id}：アタックしていなければコスト${base}`)
        attack(s, a)
        const set = during < idle || atk === DEN_DECADE
        const want = set ? (id === C("074") ? 3 : 2) - white : base
        assert(effectiveCost(s, "p1", getCard(id)) === want, `${id}：${getCard(atk).name}のアタック中はコスト${want}`)
    }
    // Q26260：コスト3から緑の軽減3つでさらに減る
    const q = game("074-q26260")
    for (let i = 0; i < 3; i++) put(q, "p1", GREEN4)
    attack(q, put(q, "p1", W_JOKER))
    assert(effectiveCost(q, "p1", getCard(C("074"))) === 0, "074：コスト3からさらに緑3つを軽減できる（Q26260）")

    const cast = (seed: string, id: string, atk: string, foes: string[], interactive = false): GameState => {
        const s = game(seed, interactive)
        foes.forEach((f) => put(s, "p2", f))
        attack(s, put(s, "p1", atk))
        handleAction(s, "p2", { type: "pass" })
        s.players.p1.hand = [id]
        ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, `${id}を使う`)
        answer(s)
        return s
    }
    for (const interactive of [false, true]) {
        const a = cast(`074-a-${interactive}`, C("074"), DECADE, [RED3, GREEN4, PURPLE8], interactive)
        assert(a.players.p2.hand.length === 2 && a.players.p2.field.spirits.length === 1 && !a.players.p2.field.spirits[0]!.isRested, "074：2体疲労させ、その2体を手札へ")
    }
    const b = cast("074-b", C("074"), GREEN4, [RED3, GREEN4, PURPLE8])
    assert(b.players.p2.hand.length === 0 && b.players.p2.field.spirits.filter((x) => x.isRested).length === 2, "074：仮面がいなければ疲労だけ")
    const c = cast("075-a", C("075"), DECADE, [PURPLE8])
    assert(c.players.p2.deck.at(-1) === PURPLE8 && c.players.p2.hand.length === 0, "075：仮面がいればデッキの下へ")
    const d = cast("075-b", C("075"), GREEN4, [PURPLE8])
    assert(d.players.p2.hand.join() === PURPLE8, "075：仮面がいなければ手札へ")
}

console.log("=== X06 クライマックスフォーム ===")
{
    for (const [id, can] of [[WHITE5, true], [WHITE4, false], [RED5, false]] as const) {
        const s = game(`X06-e1-${id}`)
        assert((kourin(s, put(s, "p1", id), C("X06")) === null) === can, `X06：${getCard(id).name}に${can ? "重ねられる" : "重ねられない"}`)
    }
    const hasBrave = (s: GameState, id: string): boolean => [...s.players.p1.field.combinedBraves, ...s.players.p1.field.spirits].some((x) => x.cardId === id)
    for (const from of ["hand", "tegamoto"] as const) {
        for (const interactive of [false, true]) {
            const s = game(`X06-e3-${from}-${interactive}`, interactive)
            const me = put(s, "p1", C("X06"))
            s.players.p1[from] = [W_BRAVE]
            attack(s, me)
            assert(hasBrave(s, W_BRAVE) && !me.isRested, `X06：${from === "hand" ? "手札" : "手元"}のブレイヴを召喚して回復する`)
        }
    }
    const k = game("X06-e2")
    const base = put(k, "p1", WHITE5)
    k.players.p1.hand = [W_BRAVE]
    assert(kourin(k, base, C("X06")) === null && hasBrave(k, W_BRAVE) && !base.isRested, "X06：煌臨時もブレイヴを召喚して回復する")
    const n = game("X06-skip", true)
    const me = put(n, "p1", C("X06"))
    n.players.p1.hand = [W_BRAVE]
    attack(n, me, ["skip"])
    assert(!hasBrave(n, W_BRAVE) && me.isRested, "X06：召喚しなければ回復しない")
    const z = game("X06-none")
    const me0 = put(z, "p1", C("X06"))
    z.players.p1.hand = [DECADE]
    attack(z, me0)
    assert(me0.isRested && z.players.p1.hand.length === 1, "X06：ブレイヴが無ければ回復しない")

    // 合体数（Q13142）
    const c = game("X06-e4")
    const host = put(c, "p1", C("X06"))
    for (let i = 0; i < 4; i++) {
        assert(canCombineBraveCount(c, "p1", host, W_BRAVE2), `X06：白のブレイヴ${i + 1}つ目と合体できる`)
        if (i > 0) assert(!canCombineBraveCount(c, "p1", host, R_BRAVE2), "X06：2つ目以降に赤のブレイヴは合体できない")
        combine(c, host, W_BRAVE2)
    }
    assert(!canCombineBraveCount(c, "p1", host, W_BRAVE2), "X06：5つ目は合体できない")
    const r = game("X06-red")
    const host2 = put(r, "p1", C("X06"))
    assert(canCombineBraveCount(r, "p1", host2, R_BRAVE), "X06：1つだけなら赤でもよい")
    combine(r, host2, R_BRAVE)
    assert(!canCombineBraveCount(r, "p1", host2, W_BRAVE2), "X06：赤と合体していると白を足せない（Q13142）")

    for (const [label, cores, brave, foeId, gone] of [["合体Lv2", 2, true, PURPLE8, true], ["合体Lv2・アルティメット", 2, true, ULT, true], ["合体Lv1", 1, true, PURPLE8, false], ["非合体Lv2", 2, false, PURPLE8, false]] as const) {
        const g = game(`X06-e5-${label}`)
        const x = put(g, "p1", C("X06"), cores)
        if (brave) combine(g, x, W_BRAVE)
        const foe = put(g, "p2", foeId)
        attack(g, x)
        assert(!onField(g, "p2", foe) === gone && (g.players.p2.deck.at(-1) === foeId) === gone, `X06：${label}は${gone ? "デッキの下へ戻す" : "戻さない"}`)
    }
}

console.log("=== 034 スカル ===")
{
    // 軽減シンボルなし：コスト5＋上に置くコア1＝6個をリザーブだけで払う
    const setup = (reserve: number, fieldCores: number): { s: GameState; host: CardInstance } => {
        const s = game(`034-${reserve}-${fieldCores}`)
        const atk = put(s, "p2", VANILLA)
        const host = put(s, "p1", RED2, fieldCores)
        s.players.p1.trashCards = [C("034")]
        s.players.p1.reserve = reserve
        s.players.p1.soulCore = null
        s.turnPlayer = "p2"
        s.priorityPlayer = "p2"
        s.phase = "attack"
        ok(s, "p2", { type: "attack", instanceId: atk.instanceId }, "034：相手がアタック")
        return { s, host }
    }
    const summon: GameAction = { type: "summonFromTrash", trashIndex: 0, level: 1 }
    const yes = setup(6, 1).s
    assert(trashSummonableIndices(yes, "p1").join() === "0", "034：相手のアタックステップのフラッシュで、トラッシュの一覧に出る（[ソウルコア]は要らない）")
    assert(enumerateLegalMoves(yes, "p1").some((m) => m.action.type === "summonFromTrash"), "034：AI の手にも出る")
    ok(yes, "p1", summon, "034：リザーブの6個で召喚する")
    assert(yes.players.p1.field.spirits.some((x) => x.cardId === C("034") && x.cores === 1) && yes.players.p1.reserve === 0 && yes.players.p1.trashCards.length === 0, "034：コスト5を払い、コア1個を置いて場に出る")

    const { s: no, host } = setup(5, 6)
    assert(trashSummonableIndices(no, "p1").length === 0 && handleAction(no, "p1", summon) !== null, "034：リザーブが足りなければ、場にコアがあっても召喚できない")
    assert(handleAction(no, "p1", { ...summon, paySources: [{ instanceId: host.instanceId, count: 1 }] }) !== null && host.cores === 6, "034：場のコアは支払いに使えない")

    const main = game("034-main")
    main.players.p1.trashCards = [C("034")]
    assert(trashSummonableIndices(main, "p1").length === 0, "034：メインステップでは、トラッシュから召喚できない")

    for (const [cores, drawn] of [[2, 1], [3, 0]] as const) {
        const g = game(`034-e2-${cores}`)
        const me = put(g, "p1", C("034"))
        const foe = put(g, "p2", VANILLA, cores)
        const hand = g.players.p1.hand.length
        attack(g, me)
        assert(onField(g, "p2", foe) === (drawn === 0) && g.players.p1.hand.length === hand + drawn, `034：コア${cores}個の相手から2個取り、${drawn === 1 ? "消滅したので1枚ドロー" : "消滅しないのでドローしない"}`)
    }
    const b = game("034-e3")
    const blocker = put(b, "p1", C("034"))
    const atk = put(b, "p2", VANILLA, 3)
    b.turnPlayer = "p2"
    b.priorityPlayer = "p2"
    b.phase = "attack"
    attack(b, atk, [], "p2")
    closeFlash(b)
    block(b, blocker, "p1")
    assert(atk.cores === 1, "034：ブロック時も相手のコア2個をリザーブへ置く")
}

console.log("すべてのチェックに合格しました 🎉（part1985）")
