// smoke part2268（BS50 gw03：091-e1・10thX01-e1・e3・RV003-e1・e3・X08-e2・X09-e2・X12-e2・e3・RV009-e2 の場面）
import {
    act,
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { CardInstance } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolCount, nexusKindRules } from "../../shared/rules"
import { canBlock } from "../../shared/block"

const NON_CHIRYU_LOW = "BS01-001" // ゴラドン（赤・コスト0・BP1000）
const LIFE_1 = "BS01-005" // アイバーン（赤・コスト2・シンボル1）
const COST3 = "BS17-030" // トドール（白・コスト3・シンボル1）
const TENTH = "BS50-10thX01"
const DAN = "BS47-10thX02" // 創界神ダン（6色）
const BLUE_4 = ["BS17-046", "BS16-046", "BS07-046", "BS17-046"] // 青1シンボルの1コスト
const RV003 = "BS50-RV003"
const GREEN_SAGA = "BS49-081" // 巨蟹神刀カニキリ（緑の神話ブレイヴ）
const WAZUKA = "BS31-026" // ウズラッキー（爪鳥・緑）
const X08 = "BS50-X08"
const X09 = "BS50-X09"
const X12 = "BS50-X12"
const BRAHMA = "BS48-X08" // 創造の創界神ブラフマー（インディーダ・赤）
const RED_GW = "BS44-X07" // 創界神アポローン（赤）
const KOUROKU = "BS31-046" // モロクリザード（甲竜・白・コスト6）
const KOURYU5 = "SD06-010" // 海皇龍シーマ・クリーク（甲竜・コスト5）
const LIFE_CARD = "BS50-091"
const RV009 = "BS50-RV009"

function game(seed: string, phase: GameState["phase"] = "main", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => NON_CHIRYU_LOW)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.field.magics = []
        p.field.combinedBraves = []
    }
    return s
}
function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    const f = s.players[pid].field
    ;(getCard(cardId).type === "ultimate" ? f.ultimates : f.spirits).push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 3): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function combine(s: GameState, host: CardInstance, braveId: string): CardInstance {
    const b = createInstance(braveId, 1, 0)
    b.braveCombined = true
    s.players.p1.field.combinedBraves.push(b)
    host.braveRefs = [{ slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}
// 自分のアタックを宣言し、相手がパスして自分のフラッシュ優先権を得る
function openFlash(s: GameState): void {
    const atk = putSpirit(s, "p1", LIFE_1, 1)
    assert(act(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "フラッシュを開くためアタック宣言")
    act(s, "p2", { type: "pass" })
}
// 選択待ちに答える（選択肢・対象は先頭を選ぶ。確認は承諾）
function resolveAll(s: GameState, prefer?: string, interactiveCandidate?: string): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const pc = s.pendingChoice
        const pid = pc.pid
        if (pc.kind === "option") {
            const opt = (prefer ? pc.options?.find((o) => JSON.stringify(o).includes(prefer)) : undefined) ?? pc.options?.[0]
            assert(handleAction(s, pid, opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" }) === null, "選択に答える")
        } else if (pc.kind === "target") {
            const cand = (interactiveCandidate && pc.candidates.includes(interactiveCandidate) ? interactiveCandidate : undefined) ?? pc.candidates[0]
            assert(handleAction(s, pid, cand !== undefined ? { type: "resolveChoice", instanceId: cand } : { type: "resolveChoice" }) === null, "対象を選ぶ")
        } else {
            assert(handleAction(s, pid, { type: "resolveChoice" }) === null, "選択に答える（既定）")
        }
    }
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TENTH).name === "光龍騎神サジット・アポロドラゴンX" && getCard(TENTH).type === "spirit", "BS50-10thX01 の名前と種類")
    assert(getCard(X12).name === "維持の創界神ヴィシュヌ" && getCard(X12).type === "nexus", "BS50-X12 の名前と種類")
    assert(getCard(LIFE_CARD).name === "ネリネフィールド", "BS50-091 の名前")
}

console.log("=== 091-e1: コスト2以下のスピリットのアタックでのライフ減少は、ターンに合計1 ===")
{
    const s = game("bs50-091-cost2", "attack")
    s.players.p1.field.magics.push(createInstance(LIFE_CARD, 1, 0))
    refreshLevelAsOverrides(s)
    const a = putSpirit(s, "p1", LIFE_1, 1)
    const b = putSpirit(s, "p1", LIFE_1, 1)
    const life0 = s.players.p2.life
    assert(act(s, "p1", { type: "attack", instanceId: a.instanceId }) === null, "コスト2のアタック宣言")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "1体目のライフを受ける")
    const afterFirst = s.players.p2.life
    assert(life0 - afterFirst === 1, `091-e1: コスト2のアタックは1しか減らない（実測 ${life0 - afterFirst}）`)
    b.isRested = false
    assert(act(s, "p1", { type: "attack", instanceId: b.instanceId }) === null, "2体目のアタック宣言")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "2体目のライフを受ける")
    assert(s.players.p2.life === afterFirst, `091-e1: 同じターンの2体目ではライフが減らない（実測 ${afterFirst - s.players.p2.life}）`)
}
{
    const s = game("bs50-091-cost3", "attack")
    s.players.p1.field.magics.push(createInstance(LIFE_CARD, 1, 0))
    refreshLevelAsOverrides(s)
    const c = putSpirit(s, "p1", COST3, 1)
    const life0 = s.players.p2.life
    assert(act(s, "p1", { type: "attack", instanceId: c.instanceId }) === null, "コスト3のアタック宣言")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "コスト3のライフを受ける")
    assert(life0 - s.players.p2.life === 1, `091-e1 否定: コスト3のアタックは制限されない（実測 ${life0 - s.players.p2.life}）`)
}

console.log("=== 10thX01-e1: 青のシンボルだけの場でも、手札の10thX01の軽減が効く ===")
{
    const s = game("bs50-10thx01-e1")
    for (const id of BLUE_4) putSpirit(s, "p1", id, 1)
    const cost = effectiveCost(s, "p1", getCard(TENTH))
    assert(cost === getCard(TENTH).cost - 4, `10thX01-e1: 青4シンボルで4軽減（実測 ${cost}、基準 ${getCard(TENTH).cost}）`)
}

console.log("=== 10thX01-e3: 破壊後に6色の創界神のコア2個を払い、ライフが減る。相手がいなければ払わない ===")
{
    const s = game("bs50-10thx01-e3", "attack")
    const tenth = putSpirit(s, "p1", TENTH, 5)
    const dan = putGw(s, "p1", DAN, 3)
    putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    assert(act(s, "p1", { type: "attack", instanceId: tenth.instanceId }) === null, "10thX01 でアタック宣言")
    resolveAll(s)
    assert(s.players.p2.field.spirits.length === 0, "10thX01-e3: 相手のスピリットが破壊された")
    assert(dan.cores === 1, `10thX01-e3: 6色の創界神のコア2個が払われた（実測 ${dan.cores}）`)
    assert(s.players.p2.life < 5, `10thX01-e3: 払えたあとライフが減る（実測 ${s.players.p2.life}）`)
}
{
    const s = game("bs50-10thx01-e3-none", "attack")
    const tenth = putSpirit(s, "p1", TENTH, 5)
    const dan = putGw(s, "p1", DAN, 3)
    assert(act(s, "p1", { type: "attack", instanceId: tenth.instanceId }) === null, "相手なし：アタック宣言")
    resolveAll(s)
    assert(dan.cores === 3, `10thX01-e3 否定: 相手がいないとき創界神のコアは払われない（実測 ${dan.cores}）`)
    assert(s.players.p2.life === 5, `10thX01-e3 否定: 相手がいないときライフは減らない（実測 ${s.players.p2.life}）`)
}

{
    const s = game("bs50-10thx01-e3-life", "attack")
    const tenth = putSpirit(s, "p1", TENTH, 5)
    combine(s, tenth, X08)
    const dan = putGw(s, "p1", DAN, 3)
    putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    s.players.p2.life = 1
    assert(act(s, "p1", { type: "attack", instanceId: tenth.instanceId }) === null, "シンボル2・相手のライフ1：アタック宣言")
    resolveAll(s)
    assert(instanceSymbolCount(tenth) === 2, "シンボルは2つ")
    assert(dan.cores === 3, `10thX01-e3 否定: 相手のライフがシンボルの数に足りないとコアを払えない（実測 ${dan.cores}）`)
}

console.log("=== RV003-e1: 緑1色の神話ブレイヴの召喚で、手札のRV003を1コストで召喚 ===")
{
    const s = game("bs50-rv003-e1")
    s.players.p1.hand = [GREEN_SAGA, RV003]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "緑の神話ブレイヴを召喚")
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === RV003), "RV003-e1: 手札から1コストで召喚された")
}

console.log("=== RV003-e3: 別の爪鳥のアタックで、相手のスピリットが重疲労。RV003自身はアタックしない ===")
{
    const s = game("bs50-rv003-e3", "attack")
    putSpirit(s, "p1", RV003, 3)
    const w = putSpirit(s, "p1", WAZUKA, 1)
    const target = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    assert(act(s, "p1", { type: "attack", instanceId: w.instanceId }) === null, "爪鳥のアタック宣言")
    resolveAll(s)
    assert(target.heavyRested === true, "RV003-e3: 相手のスピリットが重疲労になる")
}

console.log("=== X08-e2: 転神の後、合体先の創界神のコアが2個以上なら相手の創界神のコア2個を減らし、デッキから1枚手元へ ===")
{
    const s = game("bs50-x08-e2", "attack")
    const host = putGw(s, "p1", BRAHMA, 4)
    const ox = putGw(s, "p2", RED_GW, 3)
    combine(s, host, X08)
    openFlash(s)
    const tegamo0 = s.players.p1.tegamotoFaceDown.length
    assert(act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BS48-X08-e2" }) === null, "転神を発揮")
    resolveAll(s)
    assert(ox.cores === 1, `X08-e2: 相手の創界神のコアが2個減る（実測 ${ox.cores}）`)
    assert(s.players.p1.tegamotoFaceDown.length === tegamo0 + 1, "X08-e2: デッキから1枚裏向きで手元へ")
}
{
    const s = game("bs50-x08-e2-1", "attack")
    const host = putGw(s, "p1", BRAHMA, 3)
    const ox = putGw(s, "p2", RED_GW, 3)
    combine(s, host, X08)
    openFlash(s)
    assert(act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BS48-X08-e2" }) === null, "転神を発揮（コア残1）")
    resolveAll(s)
    assert(ox.cores === 3, `X08-e2 否定: 転神の後にコアが1個なら発揮しない（相手のコア ${ox.cores}）`)
}

console.log("=== X09-e2: コア4個を払い、甲竜を選ぶと相手はそのスピリットをブロックできない ===")
{
    const s = game("bs50-x09-e2", "attack", true)
    const host = putGw(s, "p1", RED_GW, 4)
    const br = combine(s, host, X09)
    const kou = putSpirit(s, "p1", KOUROKU, 1)
    openFlash(s)
    const r = act(s, "p1", { type: "activateAbility", instanceId: br.instanceId, effectId: "BS50-X09-e2" })
    assert(r === null, `X09-e2 を起動（返り値 ${JSON.stringify(r)}）`)
    resolveAll(s, "甲竜", kou.instanceId)
    assert(host.cores === 0, `X09-e2: コア4個を払った（実測 ${host.cores}）`)
    const blocker = putSpirit(s, "p2", COST3, 1)
    const other = putSpirit(s, "p1", LIFE_1, 1)
    assert(canBlock(s, "p2", blocker, "p1", kou) !== null, "X09-e2: 選んだ甲竜はブロックされない")
    assert(canBlock(s, "p2", blocker, "p1", other) === null, "X09-e2: 選んでいないスピリットはブロックできる")
}
for (const [gw, white] of [[X12, true], [RED_GW, false]] as const) {
    const s = game(`bs50-x09-e2-${gw}`, "attack", true)
    const host = putGw(s, "p1", gw, 7)
    const br = combine(s, host, X09)
    putSpirit(s, "p1", KOUROKU, 1)
    openFlash(s)
    if (gw === X12) {
        assert(act(s, "p1", { type: "activateAbility", instanceId: host.instanceId, effectId: "BS50-X12-e2" }) === null, "先に【転神】する")
        resolveAll(s)
        act(s, "p2", { type: "pass" })
    }
    assert(act(s, "p1", { type: "activateAbility", instanceId: br.instanceId, effectId: "BS50-X09-e2" }) === null, "X09-e2 を起動")
    assert((s.pendingChoice?.options ?? []).some((o) => o.includes("このネクサス")) === white, `X09-e2: 「このネクサス」の選択肢は白1色のときだけ出る（${gw}）`)
    resolveAll(s, "このネクサス")
    const blocker = putSpirit(s, "p2", COST3, 1)
    assert((canBlock(s, "p2", blocker, "p1", host) !== null) === white, `X09-e2: ${white ? "白1色のこのネクサスはブロックされない" : "白1色でないこのネクサスには付かない"}`)
}

console.log("=== X12-e2: 転神でコア3個を払い、BP3000のスピリットとして扱う ===")
{
    const s = game("bs50-x12-e2", "attack")
    const nex = putGw(s, "p1", X12, 3)
    openFlash(s)
    assert(act(s, "p1", { type: "activateAbility", instanceId: nex.instanceId, effectId: "BS50-X12-e2" }) === null, "転神を発揮")
    resolveAll(s)
    assert(nex.cores === 0, `X12-e2: コア3個が払われた（実測 ${nex.cores}）`)
    assert(nex.tenshin?.bp === 3000, "X12-e2: BP3000のスピリットとして扱う")
}

console.log("=== X12-e3: Lv2・自分のターンに、本来のコスト6以上の甲竜とこのネクサスの白シンボルが1つ増える ===")
{
    const s = game("bs50-x12-e3")
    const kou = putSpirit(s, "p1", KOUROKU, 1)
    const base = instanceSymbolCount(kou)
    putGw(s, "p1", X12, 5)
    assert(instanceSymbolCount(kou) === base + 1, `X12-e3: 甲竜コスト6以上に白シンボル1つ（基準 ${base}、実測 ${instanceSymbolCount(kou)}）`)
}
{
    const s = game("bs50-x12-e3-cost5")
    const k5 = putSpirit(s, "p1", KOURYU5, 1)
    const base = instanceSymbolCount(k5)
    putGw(s, "p1", X12, 5)
    assert(instanceSymbolCount(k5) === base, "X12-e3 否定: 本来のコスト5以下の甲竜には増えない")
}
{
    const s = game("bs50-x12-e3-opp", "attack")
    s.turnPlayer = "p2"
    const kou = putSpirit(s, "p1", KOUROKU, 1)
    const base = instanceSymbolCount(kou)
    putGw(s, "p1", X12, 5)
    assert(instanceSymbolCount(kou) === base, "X12-e3 否定: 相手のターンには増えない")
}

console.log("=== RV009-e2: 合体せずに召喚したときは、相手のLv1のスピリットは残る（手札にも戻らない） ===")
{
    const s = game("bs50-rv009-e2")
    putSpirit(s, "p1", KOUROKU, 1)
    const opp = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    s.players.p1.hand = [RV009]
    const hand0 = s.players.p2.hand.length
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "RV009 を召喚（合体せず）")
    resolveAll(s)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId), "RV009-e2 否定: 合体していないときは相手のLv1が場に残る")
    assert(s.players.p2.hand.length === hand0, "RV009-e2 否定: 相手の手札は増えない")
}

{
    const s = game("bs50-rv009-e2-direct")
    const host = putSpirit(s, "p1", KOUROKU, 1)
    const opp = putSpirit(s, "p2", NON_CHIRYU_LOW, 1)
    s.players.p1.hand = [RV009]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "RV009 を合体させて召喚")
    resolveAll(s)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === opp.instanceId) && s.players.p2.hand.length === 1, "RV009-e2: 合体して召喚したときは相手のLv1が手札に戻る")
}

console.log("=== 090・092：対象のカードの効果でオープン／トラッシュに置かれたら手札に加え、創界神ネクサスにコア+1 ===")
{
    // 創界神ツクヨミはまだ入っていないので、名前だけを借りた仮カードで代える
    const TSUKUYOMI = "ZTEST2268-GW-TSUKUYOMI"
    CARD_DB.set(TSUKUYOMI, { ...getCard(X12), cardId: TSUKUYOMI, name: "創界神ツクヨミ", effects: [] })
    for (const [magic, seeker, seekerName, gwId] of [
        ["BS50-090", "BS50-039", "ゴッドシーカー ヴァーマナ", X12],
        ["BS50-092", "BS50-052", "ゴッドシーカー おんみょ～フーリン", TSUKUYOMI],
    ] as const) {
        assert(getCard(seeker).name === seekerName, `前提：${seeker} は${seekerName}`)
        const open = (cardId: string): { s: GameState; gw: CardInstance } => {
            const s = game(`bs50-open-${magic}-${cardId}`)
            const gw = putGw(s, "p1", RED_GW, 0)
            s.players.p1.hand = [cardId]
            s.players.p1.deck.unshift(magic)
            assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, `${magic}：${getCard(cardId).name}を召喚`)
            resolveAll(s)
            assert(s.players.p1.deck[0] !== magic, "前提：デッキをオープンした")
            return { s, gw }
        }
        const hit = open(seeker)
        assert(hit.s.players.p1.hand.includes(magic) && hit.gw.cores === 1, `${magic}-e1：オープンされて手札に加わり、創界神ネクサスにコア+1`)
        const miss = open(seeker === "BS50-039" ? "BS50-052" : "BS50-039")
        assert(!miss.s.players.p1.hand.includes(magic) && miss.gw.cores === 0, `${magic}-e1：別の名前のカードの効果でオープンされても加わらない`)

        const place = (cardId: string): { s: GameState; gw: CardInstance } => {
            const s = game(`bs50-mill-${magic}-${cardId}`)
            s.players.p1.hand = [cardId]
            s.players.p1.deck.unshift(magic)
            assert(act(s, "p1", { type: "setNexus", handIndex: 0 }) === null, `${magic}：${getCard(cardId).name}を配置`)
            resolveAll(s)
            return { s, gw: s.players.p1.field.grandwalkers[0]! }
        }
        const mill = place(gwId)
        assert(mill.s.players.p1.hand.includes(magic) && mill.gw.cores === 1, `${magic}-e2：《神託》でトラッシュに置かれて手札に加わり、創界神ネクサスにコア+1`)
        const other = place(RED_GW)
        assert(!other.s.players.p1.hand.includes(magic) && other.s.players.p1.trashCards.includes(magic), `${magic}-e2：別の創界神ネクサスの《神託》ではトラッシュに残る`)
    }
    CARD_DB.delete(TSUKUYOMI)
}

console.log("すべてのチェックに合格しました 🎉（part2268）")
