// smoke パート2491（CB15 u08 8枚：CB15-CP04・X01・X02・X03・X04・X05・X06・XX01、部品 C15B-16〜18）
import { assert, createGame, effectiveCost, getCard, handleAction, putOnField, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const YELLOW = "BS51-062" // 琴古ぬし（黄・効果なし）
const NEXUS = "BS01-106" // 隠されたる賢者の樹
const DOMA_SP = "CB09-008" // ディケイドウィザード（コスト3・仮面/導魔）
const WIZ3 = "CB15-001" // 仮面ライダーウィザード フレイムスタイル（マジック扱い・仮面/導魔）
const WIZ5 = "CB15-003" // 仮面ライダーウィザード フレイムドラゴン（コスト5・軽減は黄としても扱う）
const ZEROONE7 = "CB12-020" // 仮面ライダーゼロワン シャイニングアサルトホッパー ［2］（コスト7）
const ZEROONE3 = "CB10-042" // 仮面ライダーゼロワン（コスト3）
const SUMMON_BURST = "BS55-048" // 【バースト：相手の『召喚時』発揮後】コスト6以下すべてをデッキの下に戻す
const SET_IMMUNE_BURST = "BS52-RV007" // 選ばれし探索者アレックス（セット耐性・ライフ減少後バースト）
const WJOKER = "CB04-033" // 仮面ライダーW サイクロンジョーカー
const WJOKER2 = "CB06-044" // 仮面ライダーW サイクロンジョーカー ［2］
const FLASH_MAGIC = "BS01-141" // フラッシュ：スピリット1体をブロックされないようにする

function mk(phase: "main" | "attack", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("g2491", { p1: "A", p2: "B" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].reserve = 0
        s.players[pid].soulCore = null
    }
    return s
}
function must(s: GameState, pid: PlayerId, a: GameAction, what: string): void {
    const err = handleAction(s, pid, a)
    if (err !== null) throw new Error(`${what}: ${err}`)
}
// prefer に合う選択肢・対象を選びながら、選択が無くなるまで進める。合うものが無ければ先頭
function drain(s: GameState, prefer: (string | RegExp)[] = []): void {
    for (let i = 0; i < 60 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const hit = (xs: readonly string[]): string | undefined => xs.find((x) => prefer.some((p) => (typeof p === "string" ? x === p : p.test(x)))) ?? xs[0]
        const a: GameAction =
            c.kind === "option" && c.options !== undefined && c.options.length > 0
                ? { type: "resolveChoice", option: hit(c.options)! }
                : c.candidates.length > 0 && c.kind !== "card"
                  ? { type: "resolveChoice", instanceId: hit(c.candidates)! }
                  : { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 }
        let err = handleAction(s, c.pid, a)
        if (err?.startsWith("順番を選んで") === true) err = handleAction(s, c.pid, { type: "resolveChoice", order: [...c.candidates] })
        if (err !== null) throw new Error(`選択を進められない: ${err}（${c.kind}・${c.prompt}・${JSON.stringify(c.options ?? c.candidates)}）`)
    }
    if (s.pendingChoice) throw new Error(`選択が終わらない: ${s.pendingChoice.prompt}`)
}
const on = (s: GameState, pid: PlayerId, inst: CardInstance): boolean => s.players[pid].field.spirits.includes(inst)
function nexus(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const n = putOnField(s, pid, cardId, cores)
    refreshLevelAsOverrides(s)
    return n
}

console.log("=== CB15-CP04：【神技：3】と【神域】（C15B-16） ===")
{
    const s = mk("attack")
    const cp = nexus(s, "p1", "CB15-CP04", 3)
    s.players.p1.trashCards = [VANILLA, WIZ3]
    must(s, "p1", { type: "attack", instanceId: putOnField(s, "p1", VANILLA, 1).instanceId }, "アタック")
    drain(s)
    must(s, "p2", { type: "pass" }, "相手パス")
    must(s, "p1", { type: "activateAbility", instanceId: cp.instanceId, effectId: "CB15-CP04-e1" }, "神技")
    drain(s)
    assert(s.players.p1.hand.includes(WIZ3) && cp.cores === 0, "神技：コア3個でマジック扱いの仮面＆導魔を手札に戻す")
    assert(s.players.p1.trashCards.includes(VANILLA), "神技：対象でないカードは残る")

    const c = mk("main")
    const gw = nexus(c, "p1", "CB15-CP04", 2)
    c.players.p1.trashCards = [YELLOW, YELLOW]
    c.players.p1.hand = [WIZ5]
    assert(effectiveCost(c, "p1", getCard(WIZ5)) === 2, `Q23874：召喚は2コスト（実際 ${effectiveCost(c, "p1", getCard(WIZ5))}）`)
    const asMagic = effectiveCost(c, "p1", getCard(WIZ5), false, [], false, true, false, undefined, undefined, true)
    assert(asMagic === 2, `Q23874：マジックとしての使用も2コスト（実際 ${asMagic}）`)
    assert(effectiveCost(c, "p1", getCard(WIZ5), false, [], false, true, false, "tegamoto") === 2, "手元からも2コスト")
    // 「軽減シンボルは黄としても扱う」は置き場を限らないので、場の黄シンボル1つ（このネクサス）では軽減する。トラッシュの黄2つも数えると2になる
    const fromTrash = effectiveCost(c, "p1", getCard(WIZ5), false, [], false, false, false, "trash")
    assert(fromTrash === 4, `トラッシュからはトラッシュのシンボルで軽減しない（場の黄1つだけで4コスト。実際 ${fromTrash}）`)
    const other = getCard("BS14-046")
    const before = effectiveCost(c, "p1", other)
    gw.cores = 1
    refreshLevelAsOverrides(c)
    assert(effectiveCost(c, "p1", getCard(WIZ5)) === 4, "Lv1 では軽減しない")
    assert(effectiveCost(c, "p1", other) === before, "仮面＆導魔でないカードは、Lv2 でも変わらない")
}

console.log("=== CB15-X01：破壊して2枚ドロー・カード名の種類数（C15B-17） ===")
{
    const s = mk("attack")
    const x = putOnField(s, "p1", "CB15-X01", 2)
    const ally = putOnField(s, "p1", VANILLA, 1)
    const foe = putOnField(s, "p2", VANILLA, 6)
    s.players.p1.trashCards = [WJOKER, WJOKER2, YELLOW, NEXUS]
    must(s, "p1", { type: "attack", instanceId: x.instanceId }, "アタック")
    drain(s, [ally.instanceId, /発動する|はい/])
    assert(!on(s, "p1", ally) && on(s, "p1", x), "自分のスピリット1体を破壊した")
    assert(s.players.p1.hand.length === 2, "2枚ドロー")
    // トラッシュ：サイクロンジョーカー（［2］と同じ名前）・琴古ぬし・破壊したロクケラトプス＝3種類。ネクサスは数えない
    assert(s.players.p2.reserve === 3 && foe.cores === 3, `Q14532：3種類ぶんコア3個をリザーブへ（実際 ${s.players.p2.reserve}）`)

    const one = mk("attack")
    const x1 = putOnField(one, "p1", "CB15-X01", 1)
    const foe1 = putOnField(one, "p2", VANILLA, 6)
    one.players.p1.trashCards = [WJOKER, YELLOW]
    must(one, "p1", { type: "attack", instanceId: x1.instanceId }, "アタック")
    must(one, "p1", { type: "resolveChoice" }, "破壊しない")
    drain(one)
    assert(one.players.p1.hand.length === 0 && foe1.cores === 6, "断ればドローせず、Lv1 はコアも外さない")
}

console.log("=== CB15-X02：召喚時の破壊・「滅」「亡」「迅」「雷」がそれぞれ1体以上 ===")
for (const [ark, broken] of [["CB15-069", true], [VANILLA, false]] as const) {
    const s = mk("main")
    putOnField(s, "p1", ark, 1)
    const foes = [1, 3, 3, 2, 4].map((n) => putOnField(s, "p2", VANILLA, n))
    const gw = nexus(s, "p2", "CB12-CP01", 2)
    s.players.p1.hand = ["CB15-X02"]
    s.players.p1.reserve = 20
    must(s, "p1", { type: "summon", handIndex: 0 }, "召喚")
    drain(s)
    assert(foes.filter((f) => on(s, "p2", f)).length === 1 && on(s, "p2", foes[4]!), "コア3個以下の4体を破壊し、コア4個は残る")
    assert(s.players.p2.field.grandwalkers.includes(gw) === !broken, `「アーク」の紫のカードが${broken ? "あれば、創界神ネクサスを破壊する" : "なければ、破壊しない"}`)
}
for (const [allies, hit] of [
    [["CB15-022", "CB15-022"], true], // Q14534：自身（滅）＋「滅亡迅雷」2体では3体。下の3体の場面と比べる
    [["CB15-022", "CB15-022", "CB15-022"], true],
    [[VANILLA, VANILLA, VANILLA], false],
] as const) {
    const want = hit && allies.length >= 3
    const s = mk("attack")
    const x = putOnField(s, "p1", "CB15-X02", 2)
    for (const a of allies) putOnField(s, "p1", a, 1)
    const big = putOnField(s, "p2", VANILLA, 4)
    refreshLevelAsOverrides(s)
    const life = s.players.p2.life
    must(s, "p1", { type: "attack", instanceId: x.instanceId }, "アタック")
    drain(s)
    assert(!on(s, "p2", big), "コア4個以上の1体を破壊する")
    assert(life - s.players.p2.life === (want ? 2 : 0), `自身のほかに${allies.length}体（${getCard(allies[0]).name}）：相手のライフのコアは${want ? "2個ボイドへ（Q14534）" : "減らない"}`)
}

console.log("=== CB15-X03：ゲーム中1回のコア・疲労してデッキの下・フラッシュ封じ（C15B-18） ===")
{
    const s = mk("attack")
    const x = putOnField(s, "p1", "CB15-X03", 2)
    const x2 = putOnField(s, "p1", "CB15-X03", 2)
    nexus(s, "p1", NEXUS, 0)
    const small = putOnField(s, "p2", VANILLA, 5)
    const big = putOnField(s, "p2", VANILLA, 6)
    const nx = nexus(s, "p2", NEXUS, 0)
    must(s, "p1", { type: "attack", instanceId: x.instanceId }, "アタック")
    drain(s)
    assert(x.cores === 5, `スピリット2体＋ネクサス1つでコア3個（実際 ${x.cores}）`)
    assert(!on(s, "p2", small) && !s.players.p2.field.nexuses.includes(nx), "コア5個以下のスピリットとネクサスが疲労し、2つともデッキの下へ")
    assert(on(s, "p2", big) && !big.isRested, "コア6個の相手は疲労しない")
    assert(s.players.p2.deck.slice(-2).includes(NEXUS), "デッキの下に置かれた")
    must(s, "p2", { type: "pass" }, "パス1")
    must(s, "p1", { type: "pass" }, "パス2")
    must(s, "p2", { type: "takeLife" }, "ライフで受ける")
    drain(s)
    must(s, "p1", { type: "attack", instanceId: x2.instanceId }, "2体目のアタック")
    drain(s)
    assert(x2.cores === 2, "Q14536：2体目は、ゲーム中1回のコアを置かない")
}
for (const [cores, life, locked] of [[6, 2, true], [6, 3, false], [2, 2, false]] as const) {
    const s = mk("attack")
    const x = putOnField(s, "p1", "CB15-X03", cores)
    ;(s.players.p1.usedOncePerGameNames ??= []).push(...["CB15-X03-e1", getCard("CB15-X03").name])
    s.players.p2.life = life
    s.players.p2.hand = [FLASH_MAGIC]
    s.players.p2.reserve = 9
    must(s, "p1", { type: "attack", instanceId: x.instanceId }, "アタック")
    drain(s)
    if (cores === 2) x.cores = 2
    refreshLevelAsOverrides(s)
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert((err !== null) === locked, `コア${cores}個・相手のライフ${life}：フラッシュは${locked ? "使えない" : "使える"}（${err ?? "使えた"}）`)
}

console.log("=== CB15-X04：煌臨・「ゼロワン」扱い・重疲労で回復・煌臨中の効果 ===")
{
    for (const [host, ok] of [[ZEROONE7, true], [ZEROONE3, false]] as const) {
        const s = mk("main")
        const h = putOnField(s, "p1", host, 5)
        s.players.p1.hand = ["CB15-X04"]
        s.players.p1.soulCore = { zone: "reserve" }
        s.players.p1.reserve = 1
        const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: h.instanceId })
        assert((err === null) === ok, `コスト${getCard(host).cost}の「ゼロワン」に煌臨${ok ? "できる" : "できない"}（${err ?? "成立"}）`)
    }
    const s = mk("attack")
    const x = putOnField(s, "p1", "CB15-X04", 3)
    x.kourinOrigins = [ZEROONE7]
    const foe = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.trashCores = 3
    must(s, "p1", { type: "attack", instanceId: x.instanceId }, "アタック")
    drain(s, [/発動する|はい/])
    assert(foe.isRested && !x.isRested, "相手1体を重疲労させて回復した")
    must(s, "p2", { type: "pass" }, "相手パス")
    must(s, "p1", { type: "activateAbility", instanceId: x.instanceId, effectId: "CB15-X04-e4" }, "煌臨中の効果")
    console.log("   支払いの聞き方:", s.pendingChoice?.kind, s.pendingChoice?.prompt)
    drain(s)
    assert(!on(s, "p2", foe), "疲労状態の相手がデッキの下に戻った")
    assert(s.players.p1.trashCores + x.cores === 4, `フィールド/トラッシュのコア2個をボイドへ（残り ${s.players.p1.trashCores + x.cores}）`)

    const n = mk("attack")
    const y = putOnField(n, "p1", "CB15-X04", 3)
    putOnField(n, "p2", VANILLA, 1).isRested = true
    n.players.p1.trashCores = 3
    must(n, "p1", { type: "attack", instanceId: y.instanceId }, "アタック")
    drain(n)
    if (!n.pendingChoice) handleAction(n, "p2", { type: "pass" })
    assert(handleAction(n, "p1", { type: "activateAbility", instanceId: y.instanceId, effectId: "CB15-X04-e4" }) !== null, "煌臨していなければ使えない")
}

console.log("=== CB15-X05：手元に置く・相手のバースト効果を止める・マジックで回復・エンドステップ ===")
for (const [who, denied] of [["CB15-X05", true], ["CB15-006", false]] as const) {
    const s = mk("main")
    s.players.p1.hand = [who]
    s.players.p1.reserve = 20
    s.players.p1.trashCards = [WIZ3, VANILLA]
    s.players.p2.burst = SUMMON_BURST
    const ally = putOnField(s, "p1", VANILLA, 1)
    must(s, "p1", { type: "summon", handIndex: 0 }, "召喚")
    drain(s, [/発動する|はい/])
    if (denied) assert(s.players.p1.tegamoto.includes(WIZ3) && s.players.p1.trashCards.includes(VANILLA), "トラッシュの仮面のマジックだけを手元に置く")
    assert(s.players.p2.burst === null, `${getCard(who).name}：バーストは発動できる`)
    assert(on(s, "p1", ally) === denied, `${getCard(who).name}の召喚時の後、バースト効果は${denied ? "発揮できない（Q14542）" : "発揮する"}`)
}
{
    const s = mk("attack")
    const x = putOnField(s, "p1", "CB15-X05", 2)
    s.players.p1.hand = [FLASH_MAGIC]
    s.players.p1.reserve = 9
    must(s, "p1", { type: "attack", instanceId: x.instanceId }, "アタック")
    drain(s)
    must(s, "p2", { type: "pass" }, "相手パス")
    assert(x.isRested, "使う前は疲労している")
    must(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }, "マジック")
    drain(s)
    assert(!x.isRested, "マジックを使うと回復する")
    const e = mk("main")
    putOnField(e, "p1", "CB15-X05", 3)
    e.players.p1.trashCards = [WIZ3]
    must(e, "p1", { type: "nextPhase" }, "アタックステップへ")
    must(e, "p1", { type: "endTurn" }, "ターン終了")
    drain(e, [/発動する|はい/])
    assert(e.players.p1.tegamoto.includes(WIZ3), "Lv3：エンドステップに召喚時効果を発揮できる")
}

console.log("=== CB15-X06：軽減・ドロー（最大3枚・同名ターン1）・3つから選ぶ ===")
{
    const s = mk("main")
    for (let i = 0; i < 4; i++) putOnField(s, "p1", DOMA_SP, 1)
    s.players.p1.hand = ["CB15-X06", "CB15-X06"]
    s.players.p1.reserve = 20
    assert(effectiveCost(s, "p1", getCard("CB15-X06")) === 2, "どの色のシンボルでも軽減する（上限2）")
    must(s, "p1", { type: "summon", handIndex: 0 }, "1体目")
    drain(s)
    assert(s.players.p1.hand.length === 1 + 3, `ほかの仮面4体でも3枚まで（手札 ${s.players.p1.hand.length}）`)
    must(s, "p1", { type: "summon", handIndex: 0 }, "2体目")
    drain(s)
    assert(s.players.p1.hand.length === 3, "Q14543：2体目は引かない")

    for (const label of ["破壊", "手札に戻す", "回復"]) {
        const b = mk("attack")
        const x = putOnField(b, "p1", "CB15-X06", 2)
        const foe = putOnField(b, "p2", VANILLA, 1)
        must(b, "p1", { type: "attack", instanceId: x.instanceId }, "アタック")
        drain(b, [new RegExp(label)])
        const got = [b.players.p2.trashCards.includes(VANILLA), b.players.p2.hand.includes(VANILLA), !x.isRested]
        assert(got[["破壊", "手札に戻す", "回復"].indexOf(label)] === true && got.filter(Boolean).length === 1, `${label}だけが起きる（${got.join("・")}）`)
        assert(on(b, "p2", foe) === (label === "回復"), `${label}：相手のスピリットの行き先`)
    }
}

console.log("=== CB15-XX01：コア3個でバースト効果を止める・「ゼロワン」は残る ===")
for (const pay of [true, false]) {
    const s = mk("attack")
    const gw = nexus(s, "p1", "CB15-XX01", 3)
    const atk = putOnField(s, "p1", DOMA_SP, 1)
    s.players.p2.burst = SET_IMMUNE_BURST
    s.players.p2.reserve = 5
    must(s, "p1", { type: "attack", instanceId: atk.instanceId }, "アタック")
    if (!s.pendingChoice) throw new Error("コアを置くかを聞いていない")
    if (pay) drain(s, [/発動する|はい/])
    else {
        must(s, "p1", { type: "resolveChoice" }, "断る")
        drain(s)
    }
    assert(gw.cores === (pay ? 0 : 3), `コア：${gw.cores}個`)
    must(s, "p2", { type: "pass" }, "パス1")
    must(s, "p1", { type: "pass" }, "パス2")
    must(s, "p2", { type: "takeLife" }, "ライフで受ける")
    drain(s, [/発動する|はい/])
    assert(s.players.p2.field.spirits.some((x) => x.cardId === SET_IMMUNE_BURST) === !pay, `Q23876：バースト効果は${pay ? "発揮できない" : "発揮する"}`)
}
for (const [cores, target, stays] of [[4, ZEROONE3, true], [3, ZEROONE3, false], [4, VANILLA, false], [4, "CB15-X04", true]] as const) {
    const s = mk("attack", "p2")
    nexus(s, "p1", "CB15-XX01", cores)
    const t = putOnField(s, "p1", target, 1)
    const atk = putOnField(s, "p2", "CB15-X06", 2)
    must(s, "p2", { type: "attack", instanceId: atk.instanceId }, "相手のアタック")
    drain(s, [/手札に戻す/, t.instanceId])
    assert(on(s, "p1", t) === stays && (!stays || t.isRested), `イズのコア${cores}個・${getCard(target).name}：相手の効果で手札に戻るとき${stays ? "疲労状態で残る" : "残らない"}`)
}
{
    // デッキからオープンされたとき：仮面のスピリットの効果なら手札に加えられる
    const s = mk("main")
    s.players.p1.hand = [WIZ3]
    s.players.p1.reserve = 9
    s.players.p1.deck = ["CB15-XX01", "CB15-X06", VANILLA, ...s.players.p1.deck]
    must(s, "p1", { type: "summon", handIndex: 0 }, "フレイムスタイル")
    drain(s, [/発動する|はい|加える/])
    assert(s.players.p1.hand.includes("CB15-XX01") && s.players.p1.hand.includes("CB15-X06"), `オープンされたイズとセイバーを手札に加えた（${s.players.p1.hand.join("・")}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2491）")
