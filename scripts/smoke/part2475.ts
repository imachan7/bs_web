// smoke パート2475（CB13 u03 11枚：スローネアイン・GNアーマー2種・アンジェロ・フル・フロンタル・カガリ・イザーク・クルーゼ・ミハエル・ネーナ・プトレマイオス2）
// 設計: docs/design/TENSEI_PLAN_CB13B.md / docs/design/CB13_QA.md
import { act, assert, createGame, createInstance, getCard, placeBurst, putOnField, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState } from "./helpers"
import type { CardInstance, PlayerId } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"
import { effectiveBp } from "../../shared/rules/bp"
import { instanceSymbolCount } from "../../shared/rules"
import { braveCombinableWithHost } from "../../shared/summon"
import { boardResistanceAgainst } from "../../shared/rules/resistance"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1）
const C5 = "BS01-018" // ドラグノ王（赤・コスト5）
const DORAI = "CB13-045" // ガンダムスローネドライ（青・コスト4・MS/CB）
const ZWEI = "CB13-044" // ガンダムスローネツヴァイ（青・コスト4）
const JINKS = "CB13-048" // ジンクス（コスト4・国連軍）
const SODE = "CB13-012" // ギラ・ズール［アンジェロ専用機］（赤・コスト4・袖付き）
const SINA = "CB13-X01" // シナンジュ（赤・コスト6・袖付き）
const ZAFT = "CB13-034" // ゲイツ［クルーゼ専用機］（白・コスト6・ザフト）
const ASTRAY = "CB13-023" // M1アストレイ（白・コスト3・MS）

function game(name: string, turn: PlayerId = "p1", phase: GameState["phase"] = "attack"): GameState {
    const s = createGame(name, { p1: "A", p2: "B" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = turn
    s.priorityPlayer = turn
    s.phase = phase
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.deck = Array.from({ length: 30 }, () => VAN)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
        p.burst = null
        p.burstSet = false
        p.soulCore = null
    }
    return s
}
// 選択に順に答える。pick が undefined を返したら「選ばない」（強制の選択なら失敗する）。上限つき
type Pick = { instanceId?: string; option?: string; cardIndex?: number } | undefined
function drain(s: GameState, pick: (c: NonNullable<GameState["pendingChoice"]>) => Pick, max = 25): string[] {
    const seen: string[] = []
    for (let i = 0; s.pendingChoice; i++) {
        if (i >= max) throw new Error(`選択が終わらない（${max}回）: ${s.pendingChoice.prompt}`)
        const c = s.pendingChoice
        seen.push(c.prompt)
        const err = act(s, c.pid, { type: "resolveChoice", ...(c.orderPick ? { order: [...c.orderPick.keys] } : (pick(c) ?? {})) })
        if (err !== null) throw new Error(`選択に答えられない: ${err}（${c.prompt}）`)
    }
    return seen
}
// 候補の最初を選ぶ（「できる」は使う）。押すと選ぶ／もう一度押すと外れる選択では、まだ選んでいないものを選び、無くなったら終える
const first = (c: NonNullable<GameState["pendingChoice"]>): Pick => {
    const chosen = "chosenIds" in c.action ? ((c.action.chosenIds as string[] | undefined) ?? []) : []
    const next = c.candidates.find((id) => !chosen.includes(id))
    if (c.candidates.length > 0) return next === undefined ? undefined : { instanceId: next }
    if ((c.cardIndices?.length ?? 0) > 0) return { cardIndex: c.cardIndices![0]! }
    return (c.options?.length ?? 0) > 0 ? { option: c.options![0]! } : undefined
}
const combine = (s: GameState, pid: PlayerId, host: CardInstance, braveId: string): CardInstance => {
    const b = createInstance(braveId, 1, 0)
    attachBrave(s, pid, host, b)
    refreshLevelAsOverrides(s)
    return b
}
const attack = (s: GameState, sp: CardInstance) => assert(act(s, s.turnPlayer, { type: "attack", instanceId: sp.instanceId }) === null, `${getCard(sp.cardId).name}でアタック`)
const has = (s: GameState, pid: PlayerId, inst: CardInstance) => s.players[pid].field.spirits.some((x) => x.instanceId === inst.instanceId)
const fire = (s: GameState, pid: PlayerId, self: CardInstance, id: string) => {
    const e = getCard(self.cardId).effects.find((x) => x.id === id) as { action: Parameters<typeof resolveAction>[3] }
    resolveAction(s, pid, self, e.action, undefined, getCard(self.cardId).colors, getCard(self.cardId).type, undefined, undefined, self.cardId, undefined, undefined, self.instanceId)
}

console.log("=== CB13-043 ガンダムスローネアイン ===")
for (const dorai of [false, true]) {
    const s = game(`043-${dorai}`)
    const ein = putOnField(s, "p1", "CB13-043", 1)
    if (dorai) putOnField(s, "p1", DORAI, 1)
    const o1 = putOnField(s, "p2", VAN, 1), o5 = putOnField(s, "p2", C5, 1)
    attack(s, ein)
    drain(s, first)
    assert(!has(s, "p2", o1), "コスト3以下を破壊")
    assert(has(s, "p2", o5) === !dorai, `ドライが${dorai ? "いればコスト6以下も破壊" : "いなければコスト5は残る"}`)
}
{
    // Lv2：「スローネ」のアタック中、相手のマジックのバースト効果だけ出せない。発動はでき、トラッシュへ行く（Q14192）
    // BS32-072 天火烈刀斬（マジック。相手のアタック後：1枚ドローから始まる）
    for (const [lv, attacker, works] of [[2, "CB13-043", false], [1, "CB13-043", true], [2, VAN, true]] as const) {
        const s = game(`043-b-${lv}-${attacker}`)
        const ein = putOnField(s, "p1", "CB13-043", lv)
        const a = attacker === VAN ? putOnField(s, "p1", VAN, 1) : ein
        placeBurst(s, "p2", "BS32-072")
        const deck = s.players.p2.deck.length
        attack(s, a)
        drain(s, first)
        assert(!s.players.p2.burstSet, "バーストは発動できる")
        assert((s.players.p2.deck.length < deck) === works, `Lv${lv}・${getCard(attacker).name}のアタック：マジックのバースト効果が${works ? "出る" : "出ない"}`)
    }
}

{
    // 【武力介入：コスト4(3)】：相手のアタックステップのフラッシュで、青の軽減を使って召喚する（Q14191）
    const s = game("043-flash", "p2")
    putOnField(s, "p1", ZWEI, 1) // 青シンボル1つ → 4-1=3コスト
    s.players.p1.hand = ["CB13-043"]
    const a = putOnField(s, "p2", C5, 1), weak = putOnField(s, "p2", VAN, 1)
    attack(s, a)
    drain(s, first)
    for (let i = 0; i < 4 && s.priorityPlayer !== "p1"; i++) act(s, "p2", { type: "pass" })
    const before = s.players.p1.reserve
    assert(act(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "CB13-043-e1" } }) === null, "【武力介入】で召喚できる")
    drain(s, (c) => (c.candidates.includes(weak.instanceId) ? { instanceId: weak.instanceId } : first(c)))
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB13-043") && before - s.players.p1.reserve === 4, "3コスト＋維持コア1個を払う")
    assert(!has(s, "p2", weak), "召喚時効果も発揮する")
}

console.log("=== CB13-053 GNアーマー TYPE-E ===")
{
    const s = game("053-burst", "p2", "main")
    placeBurst(s, "p1", "CB13-053")
    s.players.p2.hand = ["CB13-043"] // 召喚時効果を持つスピリット
    const victim = putOnField(s, "p1", VAN, 1)
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手が召喚時効果を持つスピリットを召喚")
    drain(s, first)
    const g = s.players.p1.field.spirits.find((x) => x.cardId === "CB13-053")
    assert(g !== undefined && !has(s, "p1", victim), "召喚時効果の後に、バーストで無償召喚")
    const res = (type: "spirit" | "magic") => boardResistanceAgainst(s, "p1", g!, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: type, sourceCardId: type === "spirit" ? VAN : "BS01-121" })
    assert(res("spirit") !== null && res("magic") === null, "相手のスピリットの効果だけ受けない（マジックは受ける）")
}
{
    const s = game("053-attack")
    const g = putOnField(s, "p1", "CB13-053", 2)
    s.players.p1.hand = [ZWEI, JINKS]
    const o5 = putOnField(s, "p2", C5, 1)
    combine(s, "p2", o5, "BS10-063") // ブレイヴ込みならコスト7を超える
    attack(s, g)
    drain(s, (c) => (c.braveKeep ? undefined : first(c)))
    assert(!has(s, "p2", o5), "ブレイヴのコストを無視して、コスト7以下を破壊")
    for (let i = 0; i < 6 && s.battle && !s.pendingChoice; i++) act(s, s.priorityPlayer, s.priorityPlayer === "p2" && !s.isFlashTiming ? { type: "takeLife" } : { type: "pass" })
    const before = s.players.p1.hand.length
    drain(s, (c) => ((c.cardIndices?.length ?? 0) > 0 ? { cardIndex: c.cardIndices![0]! } : first(c)))
    assert(!has(s, "p1", g) && s.players.p1.hand.includes("CB13-053"), "バトル終了時、自身を手札に戻す")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ZWEI) && s.players.p1.hand.length === before, "「CB」のコスト7以下を無償召喚（国連軍のジンクスは候補外）")
}

console.log("=== CB13-054 GNアーマー TYPE-D ===")
{
    const s = game("054-burst", "p2")
    placeBurst(s, "p1", "CB13-054")
    const ship = putOnField(s, "p2", "CB13-071", 0) // クサナギ（コスト3）
    const a = putOnField(s, "p2", C5, 1)
    attack(s, a)
    drain(s, first)
    const isShip = getCard("CB13-071").family.includes("母艦")
    assert(isShip && !s.players.p2.field.nexuses.some((n) => n.instanceId === ship.instanceId), "コスト3以下の「母艦」ネクサスを破壊")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "CB13-054"), "その後、無償召喚")
}
for (const by of ["p2", "p1"] as const) {
    const s = game(`054-destroy-${by}`, "p1", "main")
    const g = putOnField(s, "p1", "CB13-054", 1)
    s.players.p1.trashCards = [ZWEI, JINKS]
    resolveAction(s, by, null, by === "p2" ? { type: "destroy", count: 1 } : { type: "destroy", side: "own", count: 1 }, undefined, ["red"], "magic")
    drain(s, first)
    assert(!has(s, "p1", g), "破壊された")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ZWEI) === (by === "p2"), by === "p2" ? "相手による破壊なら、トラッシュの「CB」コスト5以下を召喚" : "自分の効果での破壊では召喚しない")
}
{
    const s = game("054-budget")
    const g = putOnField(s, "p1", "CB13-054", 3) // Lv2
    const a = putOnField(s, "p2", C5, 1), b = putOnField(s, "p2", VAN, 1), c5b = putOnField(s, "p2", C5, 1)
    attack(s, g)
    assert(s.pendingChoice?.optional === true, "好きなだけ：0体でもやめられる")
    drain(s, first)
    assert([a, b, c5b].filter((x) => !has(s, "p2", x)).length === 2, "コスト合計6まで（5＋1）破壊し、もう1体のコスト5は残る")
}

console.log("=== CB13-055・060：召喚時にオープン ===")
{
    const s = game("055", "p1", "main")
    putOnField(s, "p1", SINA, 1)
    s.players.p1.hand = ["CB13-055"]
    s.players.p1.deck = [VAN, "CB13-057", VAN, VAN, VAN, C5, ...Array(10).fill(VAN)]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "アンジェロをスピリット状態で召喚（コア0）")
    drain(s, (c) => (c.prompt.includes("合体") && c.options?.length ? { option: c.options.at(-1)! } : first(c)))
    const p = s.players.p1
    assert([...p.field.spirits, ...p.field.combinedBraves].some((x) => x.cardId === "CB13-057"), "オープンした5枚から「フル・フロンタル」を無償召喚")
    assert(p.hand.includes(C5) && p.hand.length === 2, "残りはデッキの下へ（召喚されたフル・フロンタルの2枚ドローで、6枚目から引く）")
}
{
    const s = game("060", "p1", "main")
    s.players.p1.hand = ["CB13-060"]
    s.players.p1.deck = [VAN, ZAFT, VAN, C5, ...Array(10).fill(VAN)]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "イザークを召喚")
    drain(s, first)
    assert(s.players.p1.tegamoto.includes(ZAFT) && s.players.p1.deck[0] === C5, "「ザフト」のスピリットカードを手元へ、残りはデッキの下へ")
}

console.log("=== CB13-057 フル・フロンタル ===")
for (const mode of ["destroy", "decline", "none"] as const) {
    const s = game(`057-${mode}`, "p1", "main")
    if (mode !== "none") putOnField(s, "p2", VAN, 1)
    s.players.p1.hand = ["CB13-057"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    const asked: PlayerId[] = []
    drain(s, (c) => { asked.push(c.pid); return c.pid === "p2" && mode === "decline" ? undefined : first(c) })
    assert(asked.includes("p2") === (mode !== "none"), "破壊するかは相手が選ぶ")
    assert(s.players.p1.hand.length === (mode === "destroy" ? 0 : 2), mode === "destroy" ? "相手が破壊したらドローしない" : "破壊しなければ2枚ドロー（Q21121）")
}
{
    const s = game("057-combined")
    const host = putOnField(s, "p1", SINA, 1), ally = putOnField(s, "p1", SODE, 1), other = putOnField(s, "p1", VAN, 1)
    const base = effectiveBp(s, "p1", ally), baseO = effectiveBp(s, "p1", other)
    combine(s, "p1", host, "CB13-057")
    assert(effectiveBp(s, "p1", ally) === base + 5000 && effectiveBp(s, "p1", other) === baseO, "「袖付き」だけBP+5000")
    const rested = putOnField(s, "p2", C5, 1)
    rested.isRested = true
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId }) !== null, "相手のスピリットがいれば、指定しないアタックはできない")
    assert(act(s, "p1", { type: "attack", instanceId: host.instanceId, targetSpiritInstanceId: rested.instanceId }) === null, "疲労している相手も指定できる（Q21122）")
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", ally) === base, "アタックステップの外ではBP+5000されない")
}

console.log("=== CB13-058 カガリ・ユラ・アスハ ===")
{
    const s = game("058")
    const host = putOnField(s, "p1", ASTRAY, 1)
    const only = instanceSymbolCount(host)
    combine(s, "p1", host, "CB13-058")
    assert(instanceSymbolCount(host) === only, "アタックステップの間、このブレイヴのシンボルは0")
    s.phase = "main"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(host) === only + 1, "メインステップでは1つ数える")
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    s.players.p1.deck = [VAN, "CB13-057", "SD52-011", C5, ...Array(10).fill(VAN)]
    attack(s, host)
    drain(s, first)
    assert(s.players.p1.deck[0] === C5, "3枚オープンし、対象が無ければ全部デッキの下へ")
}

console.log("=== CB13-061 ラウ・ル・クルーゼ ===")
{
    const s = game("061")
    const host = putOnField(s, "p1", ZAFT, 1)
    combine(s, "p1", host, "CB13-061")
    for (const use of [false, true]) {
        const s2 = game(`061-${use}`)
        const h = putOnField(s2, "p1", ZAFT, 1)
        combine(s2, "p1", h, "CB13-061")
        s2.players.p1.hand = [ZAFT]
        attack(s2, h)
        drain(s2, (c) => (use ? first(c) : c.triggerOrder ? first(c) : undefined))
        assert(s2.players.p1.tegamoto.length === (use ? 1 : 0) && h.cores === (use ? 2 : 1), use ? "手元に置いたらコア+1" : "置かなければコアは増えない")
    }
    host.isRested = true
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    s.players.p2.hand = [VAN]
    assert(act(s, "p2", { type: "summon", handIndex: 0 }) === null, "相手がスピリットを召喚")
    drain(s, first)
    assert(!host.isRested, "合体スピリットが回復する")
}
for (const color of ["white", "red"] as const) {
    const s = game(`061-open-${color}`, "p1", "main")
    // 白の効果（イザーク）／赤の効果（アンジェロ）でオープンされたとき
    s.players.p1.hand = [color === "white" ? "CB13-060" : "CB13-055"]
    s.players.p1.deck = [VAN, "CB13-061", VAN, VAN, VAN, ...Array(10).fill(VAN)]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    drain(s, first)
    assert(s.players.p1.tegamoto.includes("CB13-061") === (color === "white"), color === "white" ? "自分の白の効果でオープンされたら手元に置ける" : "赤の効果では置けない")
}

console.log("=== CB13-063 ミハエル・トリニティ ===")
for (const draw of [true, false]) {
    const s = game(`063-${draw}`, "p1", "main")
    s.players.p1.hand = ["CB13-063", ZWEI, VAN]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    const deck = s.players.p1.deck.length
    let n = 0
    drain(s, (c) => {
        if (c.pid === "p1" && c.candidates.length === 0 && !(c.cardIndices?.length) && c.optional && n++ === 0) return draw ? first(c) : undefined
        if (c.cardIndices?.length) { const i = c.cardIndices.find((k) => (c.action.type === "discard" ? s.players.p1.hand[k] !== ZWEI : s.players.p1.hand[k] === ZWEI)); return { cardIndex: i ?? c.cardIndices[0]! } }
        return first(c)
    })
    assert(s.players.p1.deck.length === deck - (draw ? 1 : 0), draw ? "1枚ドロー" : "ドローしない")
    assert(s.players.p1.trashCards.length === (draw ? 1 : 0), draw ? "ドローしたら手札1枚を破棄" : "ドローしなければ破棄しない")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === ZWEI), "その後、「スローネ」を1コストで召喚（ドローしなくても）")
}
{
    const s = game("063-attack")
    const host = putOnField(s, "p1", ASTRAY, 1)
    combine(s, "p1", host, "CB13-063")
    const o1 = putOnField(s, "p2", VAN, 1), o5 = putOnField(s, "p2", C5, 1)
    attack(s, host)
    drain(s, (c) => (c.candidates.includes(o1.instanceId) ? { instanceId: o1.instanceId } : first(c)))
    assert(!has(s, "p2", o1) && has(s, "p2", o5), "合体中のアタック時、コスト3以下を破壊（コスト5は残る）")
}

console.log("=== CB13-064 ネーナ・トリニティ ===")
{
    const s = game("064", "p1", "main")
    const h1 = putOnField(s, "p2", SINA, 1), h2 = putOnField(s, "p2", C5, 1)
    const pilot = combine(s, "p2", h1, "CB13-057"), normal = combine(s, "p2", h2, "BS10-063")
    s.players.p2.field.grandwalkers = [createInstance("BS44-X07", 1, 3)]
    s.players.p1.hand = ["CB13-064"]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "召喚")
    drain(s, first)
    const left = s.players.p2.field.combinedBraves.map((b) => b.instanceId)
    assert(!left.includes(normal.instanceId) && left.includes(pilot.instanceId), "「パイロット」を持たないブレイヴだけを破壊")
    assert(s.players.p2.field.grandwalkers[0]!.cores === 1, "創界神ネクサスのコア2個をボイドへ")
}
for (const by of ["effect", "own"] as const) {
    const s = game(`064-stay-${by}`, "p2", "main")
    const host = putOnField(s, "p1", ZWEI, 1)
    combine(s, "p1", host, "CB13-064")
    resolveAction(s, by === "effect" ? "p2" : "p1", null, by === "effect" ? { type: "destroy", count: 1 } : { type: "destroy", side: "own", count: 1 }, undefined, ["red"], "magic")
    drain(s, (c) => (c.braveKeep ? undefined : first(c)))
    assert(has(s, "p1", host) === (by === "effect") && (by === "own" || host.isRested), by === "effect" ? "相手の効果で破壊されたとき、疲労状態で残る" : "自分の効果では残らない")
}

console.log("=== CB13-073 プトレマイオス2 ===")
{
    const s = game("073-deploy", "p1", "main")
    s.players.p1.hand = ["CB13-073"]
    // ダブルオーガンダム（CB13-052。両面・CB）／アリオスガンダム（CB13-046。両面・CB）／ツヴァイ（CB だが両面でない）
    s.players.p1.deck = ["CB13-052", ZWEI, "CB13-046", VAN, C5, ...Array(10).fill(VAN)]
    assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, "配置")
    drain(s, first)
    const p = s.players.p1
    assert(p.hand.includes("CB13-052") && p.hand.includes("CB13-046") && p.hand.length === 2, "「ダブルオー」1枚と「CB」の転醒スピリットカード1枚を手札へ")
    assert(p.trashCards.includes(ZWEI) && p.trashCards.length === 2 && p.deck[0] === C5, "残りは破棄（両面でないツヴァイは加えられない）")
}
for (const type of ["spirit", "magic"] as const) {
    const s = game(`073-destroy-${type}`, "p2", "main")
    const n = putOnField(s, "p1", "CB13-073", 0)
    resolveAction(s, "p2", null, { type: "destroy", nexus: "only", count: 1 }, undefined, ["red"], type)
    drain(s, first)
    assert(s.players.p1.field.nexuses.some((x) => x.instanceId === n.instanceId) === (type === "spirit"), type === "spirit" ? "相手のスピリットの効果では破壊されない" : "相手のマジックでは破壊される")
}
for (const [lv, attacker, works] of [[1, "CB13-052", false], [1, ZWEI, true], [0, "CB13-052", true]] as const) {
    const s = game(`073-b-${lv}-${attacker}`)
    putOnField(s, "p1", "CB13-073", lv) // コア1個で Lv2
    const a = putOnField(s, "p1", attacker, 1)
    placeBurst(s, "p2", "BS32-072")
    const deck = s.players.p2.deck.length
    attack(s, a)
    drain(s, first)
    assert((s.players.p2.deck.length < deck) === works, `ネクサスのコア${lv}個・本来のコスト${getCard(attacker).cost}：マジックのバースト効果が${works ? "出る" : "出ない"}`)
}

console.log("=== 合体条件 ===")
{
    const s = game("cond")
    const ok = (brave: string, host: string) => braveCombinableWithHost(s, "p1", putOnField(s, "p1", host, 1), brave)
    assert(ok("CB13-055", SODE) && !ok("CB13-055", C5), "055：袖付き＆コスト3以上")
    assert(ok("CB13-057", SINA) && !ok("CB13-057", SODE), "057：袖付き＆コスト5以上（コスト4は不可）")
    assert(ok("CB13-058", ASTRAY) && !ok("CB13-058", ZAFT), "058：MS＆コスト5以下（コスト6は不可）")
    assert(ok("CB13-060", ZAFT) && ok("CB13-060", "CB13-028") && !ok("CB13-060", ZWEI), "060：ザフト＆コスト4以上か「デュエル」（Q21134）")
    assert(ok("CB13-063", ASTRAY) && !ok("CB13-063", C5), "063：MS＆コスト3以上")
}
console.log("part2475 OK")
