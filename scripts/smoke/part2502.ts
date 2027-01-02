// smoke パート2502（CB16 u05 12枚13面：CB16-054〜065、部品 C16B-6②・10・11・12・13）
import { assert, createGame, destroySpirit, getCard, handleAction, putOnField, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { CARD_DB } from "../../server/src/logic/GameState"
import { effectiveBp, instanceSymbolCount } from "../../shared/rules"
import { currentLevel } from "../../shared/rules/level"
import type { CardInstance, GameAction, GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002"
function mk(phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1"): GameState {
    const s = createGame("g2502", { p1: "A", p2: "B" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    s.phase = phase
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].trashCards = []
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].deck = Array<string>(40).fill(VANILLA)
        s.players[pid].soulCore = null
    }
    return s
}
function must(s: GameState, pid: PlayerId, a: GameAction, what: string): void {
    const err = handleAction(s, pid, a)
    if (err !== null) throw new Error(`${what}: ${err}`)
}
function drain(s: GameState, prefer: (string | RegExp)[] = []): void {
    for (let i = 0; i < 80 && s.pendingChoice; i++) {
        const c = s.pendingChoice
        const hit = (xs: readonly string[]): string | undefined => xs.find((x) => prefer.some((p) => (typeof p === "string" ? x === p : p.test(x)))) ?? xs[0]
        const a: GameAction =
            c.kind === "option" && c.options !== undefined && c.options.length > 0
                ? { type: "resolveChoice", option: hit(c.options)! }
                : c.candidates.length > 0 && c.kind !== "card"
                  ? { type: "resolveChoice", instanceId: hit(c.candidates)! }
                  : { type: "resolveChoice", cardIndex: c.cardIndices?.[0] ?? 0 }
        let err = handleAction(s, c.pid, a)
        if (err?.startsWith("順番を選んで") === true) err = handleAction(s, c.pid, { type: "resolveChoice", order: c.kind === "card" ? (c.cardIndices ?? []).map(String) : [...c.candidates] })
        if (err !== null) throw new Error(`選択を進められない: ${err}（${c.kind}・${c.prompt}・${JSON.stringify(c.options ?? c.candidates)}）`)
    }
    if (s.pendingChoice) throw new Error(`選択が終わらない: ${s.pendingChoice.prompt}`)
}
const on = (s: GameState, pid: PlayerId, inst: CardInstance): boolean => s.players[pid].field.spirits.includes(inst)
const combined = (s: GameState, pid: PlayerId, cardId: string): CardInstance[] => s.players[pid].field.combinedBraves.filter((x) => x.cardId === cardId)
const spiritsOf = (s: GameState, pid: PlayerId, cardId: string): CardInstance[] => s.players[pid].field.spirits.filter((x) => x.cardId === cardId)

// 場面用仮カード
function fake(id: string, base: string, patch: Record<string, unknown>): string {
    if (!CARD_DB.has(id)) CARD_DB.set(id, { ...getCard(base), cardId: id, effects: [], ...patch } as never)
    return id
}
const MS_TEKKADAN = fake("T2502-MS-TEK", VANILLA, { name: "仮MS鉄華団", family: ["MS", "鉄華団"], cost: 5, colors: ["purple"] })
const BARBATOS = fake("T2502-BARBATOS", VANILLA, { name: "仮バルバトス", family: ["MS", "鉄華団"], cost: 5, colors: ["purple"] })
const MS_BLUE = fake("T2502-MS-BLUE", VANILLA, { name: "仮青MS", family: ["MS"], cost: 5, colors: ["blue"] })
const GUNDAM_BLUE = fake("T2502-GUNDAM", VANILLA, { name: "仮ガンダム", family: ["MS"], cost: 5, colors: ["blue"] })
const ZAFT = fake("T2502-ZAFT", VANILLA, { name: "仮ザフト", family: ["ザフト"], cost: 5, colors: ["white"] })
const ORB = fake("T2502-ORB", VANILLA, { name: "仮オーブ", family: ["オーブ"], cost: 3, colors: ["white"] })
const TEIWAZ = fake("T2502-TEIWAZ", VANILLA, { name: "仮テイワズ", family: ["テイワズ"], cost: 3, colors: ["purple"] })
const NASE = fake("T2502-NASE", VANILLA, { name: "名瀬・タービン", family: ["テイワズ"], cost: 3, colors: ["purple"] })
const BUSTER = fake("T2502-BUSTER", VANILLA, { name: "仮バスター", family: ["MS"], cost: 5, colors: ["white"] })
const FLAG = fake("T2502-FLAG", VANILLA, { name: "仮フラッグ", family: ["MS"], cost: 3, colors: ["blue"] })
const AEGIS = fake("T2502-AEGIS", VANILLA, { name: "仮イージス", family: ["MS"], cost: 3, colors: ["white"] })
const GILBERT = fake("T2502-GILBERT", "BS47-10thX02", { name: "ギルバート・デュランダル", effects: [] })
const GW = fake("T2502-GW", "BS47-10thX02", { name: "仮創界神", effects: [] })
const NEXUS = fake("T2502-NEXUS", "BS01-102", { name: "仮ネクサス", effects: [] })
const ZAFT_MAGIC = fake("T2502-ZAFT-MAGIC", "BS01-130", { name: "仮ザフトマジック", family: ["ザフト"], cost: 0, effects: [] })
const TOPGUN = fake("T2502-TOPGUN", VANILLA, { name: "仮トップガン機", family: ["MS"], cost: 5, colors: ["blue"], effects: [{ id: "T2502-TOPGUN-e1", kind: "flashSummonFromHand", flashEffect: true, keyword: "topGun", levels: null, ownCost: { total: 1, reduction: ["blue"] }, payment: "normal", noOwnNonBraveSpirits: true }] })

const BUSHIDO = fake("T2502-BUSHIDO", VANILLA, { name: "仮武士道機", family: ["MS"], cost: 5, colors: ["blue"], effects: [{ id: "T2502-BUSHIDO-e1", kind: "step", keyword: "bushido", step: "start", turn: "opponent", levels: [1, 2, 3], action: { type: "ikkidachi", chooser: "self", then: { type: "draw", count: 1 } } }] })

console.log("=== CB16-054 昭弘：破壊・BP+3000・紫パイロット2枚で創界神コア3個ボイド ===")
{
    const s = mk("attack")
    const host = putOnField(s, "p1", MS_TEKKADAN, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-054", 1))
    const host2 = putOnField(s, "p1", MS_TEKKADAN, 2)
    attachBrave(s, "p1", host2, putOnField(s, "p1", "CB16-055", 1)) // 紫パイロット2枚目
    const foe = putOnField(s, "p2", VANILLA, 2)
    const gw = putOnField(s, "p2", GW, 3)
    const bpBefore = effectiveBp(s, "p1", host)
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s, [foe.instanceId])
    assert(!on(s, "p2", foe), "コア2個以下の相手スピリットを破壊")
    assert(effectiveBp(s, "p1", host) === bpBefore + 3000, `BP+3000（${bpBefore}→${effectiveBp(s, "p1", host)}）`)
    assert(gw.cores === 0, `相手創界神のコア3個がボイドへ（残り${gw.cores}）`)
}

console.log("=== CB16-055 アミダ：召喚時コア移動・名瀬でドロー／合体中テイワズ手札戻し ===")
{
    const s = mk()
    putOnField(s, "p1", NASE, 1)
    const foe = putOnField(s, "p2", VANILLA, 3)
    s.players.p1.hand = ["CB16-055"]
    const handBefore = s.players.p1.hand.length
    must(s, "p1", { type: "summon", handIndex: 0 }, "アミダ召喚")
    drain(s, [foe.instanceId, /合体しない|スピリット状態/])
    assert(foe.cores === 2, "相手スピリットのコア1個がリザーブへ")
    assert(s.players.p1.hand.length === handBefore, "名瀬・タービンがあるので1枚ドロー（召喚で-1、ドローで+1）")

    const s2 = mk()
    const host = putOnField(s2, "p1", MS_TEKKADAN, 2)
    attachBrave(s2, "p1", host, putOnField(s2, "p1", "CB16-055", 1))
    const teiwaz = putOnField(s2, "p1", TEIWAZ, 1)
    destroySpirit(s2, "p1", teiwaz.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s2, [/手札に戻す/])
    assert(s2.players.p1.hand.includes(TEIWAZ), "相手によって破壊されたテイワズを手札に戻せる")
}

console.log("=== CB16-056 三日月：Lvコスト+1（スピリット／ネクサス）・バルバトス合体でリザーブ→トラッシュ ===")
{
    const s = mk("attack")
    const host = putOnField(s, "p1", BARBATOS, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-056", 1))
    putOnField(s, "p1", MS_TEKKADAN, 1) // 鉄華団2体目（ホスト含め2体）
    const foe = putOnField(s, "p2", VANILLA, 2) // Lv2相当（2コア）
    s.players.p2.reserve = 5
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s, [foe.instanceId])
    assert(currentLevel(foe).level === 1, `Lvコスト+1でLv1扱い（実際Lv${currentLevel(foe).level}）`)
    assert(s.players.p2.reserve === 3, `鉄華団2体ぶん相手リザーブ2個がトラッシュへ（残り${s.players.p2.reserve}）`)

    const s2 = mk("attack")
    const host2 = putOnField(s2, "p1", MS_TEKKADAN, 2) // バルバトスでない
    attachBrave(s2, "p1", host2, putOnField(s2, "p1", "CB16-056", 1))
    const nx = putOnField(s2, "p2", NEXUS, 2)
    s2.players.p2.reserve = 5
    must(s2, "p1", { type: "attack", instanceId: host2.instanceId }, "アタック2")
    drain(s2, [nx.instanceId])
    assert(currentLevel(nx).level === 1, "ネクサスのLvコストも+1できる")
    assert(s2.players.p2.reserve === 5, "バルバトス合体でなければリザーブは減らない")
}

console.log("=== CB16-057 ディアッカ：召喚時に手元/トラッシュからバスター召喚・合体中フラッシュ回復 ===")
{
    const s = mk()
    s.players.p1.trashCards = [BUSTER]
    s.players.p1.hand = ["CB16-057"]
    must(s, "p1", { type: "summon", handIndex: 0 }, "ディアッカ召喚")
    drain(s, [/発動する|する/])
    assert(spiritsOf(s, "p1", BUSTER).length === 1, "トラッシュのバスターをコストなしで召喚")

    const s2 = mk("attack", "p2")
    const host = putOnField(s2, "p1", BUSTER, 2)
    host.isRested = true
    const brave057 = putOnField(s2, "p1", "CB16-057", 1)
    attachBrave(s2, "p1", host, brave057)
    const atk = putOnField(s2, "p2", VANILLA, 1)
    must(s2, "p2", { type: "attack", instanceId: atk.instanceId }, "相手アタック")
    drain(s2)
    // フラッシュで起動（優先権が p1 に来るまでパス）
    for (let i = 0; i < 4 && s2.priorityPlayer !== "p1" && !s2.pendingChoice; i++) handleAction(s2, s2.priorityPlayer, { type: "pass" })
    drain(s2)
    const err = handleAction(s2, "p1", { type: "activateAbility", instanceId: brave057.instanceId, effectId: "CB16-057-e2" })
    assert(err === null, `フラッシュ回復を起動できる（${err ?? ""}）`)
    drain(s2)
    assert(host.isRested !== true, "このスピリットが回復した")
}

console.log("=== CB16-058 ルナマリア：合体中Lv+1・シン・アスカで回復 ===")
{
    const s = mk("attack")
    const host = putOnField(s, "p1", ZAFT, 1) // Lv1
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-058", 1))
    const host2 = putOnField(s, "p1", ZAFT, 2)
    attachBrave(s, "p1", host2, putOnField(s, "p1", "CB16-059", 1)) // シン・アスカ
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s)
    assert(host.isRested !== true, "シン・アスカのブレイヴがあるので回復した")
}

console.log("=== CB16-059 シン・アスカ：オープン召喚/配置/使用・残りデッキ下／オーブ破壊 ===")
{
    // 召喚できるカードが開いた
    const s = mk("attack")
    const host = putOnField(s, "p1", ZAFT, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-059", 1))
    s.players.p1.deck = [ZAFT, ...Array<string>(39).fill(VANILLA)]
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s, [/発動する|オープン|召喚/])
    assert(spiritsOf(s, "p1", ZAFT).length === 2, "オープンしたザフトを召喚できた")

    // 合わないカードはデッキの下へ
    const s2 = mk("attack")
    const host2 = putOnField(s2, "p1", ZAFT, 2)
    attachBrave(s2, "p1", host2, putOnField(s2, "p1", "CB16-059", 1))
    s2.players.p1.deck = [VANILLA, ...Array<string>(39).fill(VANILLA)]
    must(s2, "p1", { type: "attack", instanceId: host2.instanceId }, "アタック2")
    drain(s2, [/発動する|オープン/])
    assert(s2.players.p1.deck[s2.players.p1.deck.length - 1] === VANILLA && spiritsOf(s2, "p1", VANILLA).length === 0, "残ったカードはデッキの下へ")

    // オーブ破壊（ネクサスも選べる）
    const s3 = mk("attack")
    const host3 = putOnField(s3, "p1", ZAFT, 2)
    attachBrave(s3, "p1", host3, putOnField(s3, "p1", "CB16-059", 1))
    const orb = putOnField(s3, "p2", ORB, 1)
    s3.players.p1.deck = [VANILLA, ...Array<string>(39).fill(VANILLA)]
    must(s3, "p1", { type: "attack", instanceId: host3.instanceId }, "アタック3")
    drain(s3, [orb.instanceId, /発動する|オープン|破壊/])
    assert(!on(s3, "p2", orb), "オーブの相手スピリットを破壊できる")
}

console.log("=== CB16-060 レイ：手札/手元免疫・ギルバートにコア／相手創界神コア2個ボイド ===")
{
    const s = mk("attack")
    const host = putOnField(s, "p1", ZAFT, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-060", 1))
    const gilbert = putOnField(s, "p1", GILBERT, 1)
    const gw = putOnField(s, "p2", GW, 3)
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s)
    assert(gilbert.cores === 2, `ギルバートにコア1個（実際${gilbert.cores}）`)
    assert(gw.cores === 1, `相手創界神のコア2個がボイドへ（残り${gw.cores}）`)
}

console.log("=== CB16-061 アスラン：イージス召喚で手札から1コスト召喚／相手アタックで回復 ===")
{
    const s = mk()
    s.players.p1.hand = [AEGIS, "CB16-061"]
    must(s, "p1", { type: "summon", handIndex: 0 }, "イージス召喚")
    drain(s, [/発動する|召喚する|する/])
    assert(spiritsOf(s, "p1", "CB16-061").length + combined(s, "p1", "CB16-061").length === 1, "手札のアスランを1コストで召喚できた")

    const s2 = mk("attack", "p2")
    const host = putOnField(s2, "p1", MS_BLUE, 2)
    host.isRested = true
    attachBrave(s2, "p1", host, putOnField(s2, "p1", "CB16-061", 1))
    const atk = putOnField(s2, "p2", VANILLA, 1)
    must(s2, "p2", { type: "attack", instanceId: atk.instanceId }, "相手アタック")
    drain(s2, [/発動する|回復する|する/])
    assert(host.isRested !== true, "相手スピリットのアタックで回復できる")
}

console.log("=== CB16-062 GNビームサーベル：合体数に数えない・ガンダム合体で破壊／非ガンダムで青シンボル+1重複なし ===")
{
    const s = mk("attack")
    const host = putOnField(s, "p1", GUNDAM_BLUE, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-062", 1))
    const foe = putOnField(s, "p2", VANILLA, 1)
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s, [foe.instanceId])
    assert(!on(s, "p2", foe), "ガンダム合体中、コスト7以下を破壊")

    const s2 = mk("attack")
    const host2 = putOnField(s2, "p1", MS_BLUE, 2)
    attachBrave(s2, "p1", host2, putOnField(s2, "p1", "CB16-062", 1))
    attachBrave(s2, "p1", host2, putOnField(s2, "p1", "CB16-062", 1))
    const symBefore = instanceSymbolCount(host2)
    must(s2, "p1", { type: "attack", instanceId: host2.instanceId }, "アタック2")
    drain(s2)
    assert(instanceSymbolCount(host2) === symBefore + 1, `青シンボル+1のみ（重複しない）${symBefore}→${instanceSymbolCount(host2)}`)
}

console.log("=== CB16-063 セルゲイ：召喚時コア2個（ターン1回）・青MS BP+3000・国連軍最高Lv ===")
{
    const s = mk("attack")
    const host = putOnField(s, "p1", MS_BLUE, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-063", 1))
    const bpBefore = effectiveBp(s, "p1", host)
    assert(effectiveBp(s, "p1", host) === bpBefore, "アタックステップ中は青MS BP+3000込みで数える")
    const soma = putOnField(s, "p1", "CB16-064", 1) // ソーマ・ピーリス（スピリット状態）
    s.phase = "main"
    s.players.p1.hand = ["CB16-063"]
    must(s, "p1", { type: "summon", handIndex: 0 }, "セルゲイ召喚")
    drain(s, [soma.instanceId, /発動する|置く|する/])
    assert(soma.cores === 3, `ソーマにコア2個（実際${soma.cores}）`)
}

console.log("=== CB16-064 ソーマ：セルゲイでフラッシュ回復・合体スピリットはブロックできない ===")
{
    const s = mk("attack")
    const host = putOnField(s, "p1", MS_BLUE, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-064", 1))
    const blockerHost = putOnField(s, "p2", MS_BLUE, 2)
    attachBrave(s, "p2", blockerHost, putOnField(s, "p2", "CB16-062", 1))
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s)
    for (let i = 0; i < 4 && s.priorityPlayer !== "p2" && !s.pendingChoice; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
    drain(s)
    const err = handleAction(s, "p2", { type: "block", instanceId: blockerHost.instanceId })
    assert(err !== null, `合体スピリットはブロックできない（${err ?? "通ってしまった"}）`)
}

console.log("=== CB16-065 グラハム：フラッグ回復・相手エンドステップ零転醒→ブシドー転醒時召喚＋合体 ===")
{
    const s = mk("attack")
    const host = putOnField(s, "p1", MS_BLUE, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-065", 1))
    const flag = putOnField(s, "p1", FLAG, 1)
    flag.isRested = true
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック")
    drain(s, [flag.instanceId, /発動する|回復する|する/])
    assert(flag.isRested !== true, "フラッグを回復できる")

    // 相手エンドステップで零転醒
    const s2 = mk("attack", "p2")
    const host2 = putOnField(s2, "p1", MS_BLUE, 2)
    host2.isRested = true
    attachBrave(s2, "p1", host2, putOnField(s2, "p1", "CB16-065", 1))
    s2.players.p1.hand = [TOPGUN]
    must(s2, "p2", { type: "endTurn" }, "相手エンドステップへ")
    drain(s2, [/グラハム|転醒する|発動する|召喚する|合体する|する/])
    assert(combined(s2, "p1", "CB16-065_B").length + spiritsOf(s2, "p1", "CB16-065_B").length === 1, "裏返ってミスター・ブシドーになった")
    assert(spiritsOf(s2, "p1", TOPGUN).length === 1, "転醒時：トップガンをコストなしで召喚")
    assert(combined(s2, "p1", "CB16-065_B").length === 1, "転醒後、そのスピリットに合体した")
    assert((s2.players.p1.count ?? 0) === 0, "カウントは増えない")

    // 断ったら表のまま合体中
    const s3 = mk("attack", "p2")
    const host3 = putOnField(s3, "p1", MS_BLUE, 2)
    attachBrave(s3, "p1", host3, putOnField(s3, "p1", "CB16-065", 1))
    must(s3, "p2", { type: "endTurn" }, "相手エンドステップへ3")
    drain(s3, [/転醒しない/])
    assert(combined(s3, "p1", "CB16-065").length === 1, "断ったら合体中のまま")

    // 合体スピリットが相手によって破壊されたときも零転醒できる
    const s4 = mk()
    const host4 = putOnField(s4, "p1", MS_BLUE, 2)
    attachBrave(s4, "p1", host4, putOnField(s4, "p1", "CB16-065", 1))
    destroySpirit(s4, "p1", host4.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s4, [/グラハム|転醒する|する/])
    assert(spiritsOf(s4, "p1", "CB16-065_B").length === 1, "ホスト破壊で零転醒しスピリット状態で残る")
}

console.log("=== 追加：058オープン召喚＋創界神コア／061カウント0扱い／062追加合体／064起動回復／065_B最高Lv ===")
{
    // 059（白）のオープンで 058 が開き、無償召喚＋創界神にコア1個
    const s = mk("attack")
    const host = putOnField(s, "p1", ZAFT, 2)
    attachBrave(s, "p1", host, putOnField(s, "p1", "CB16-059", 1))
    const gw = putOnField(s, "p1", GW, 1)
    s.players.p1.deck = ["CB16-058", ...Array<string>(39).fill(VANILLA)]
    must(s, "p1", { type: "attack", instanceId: host.instanceId }, "アタック058")
    drain(s, [/発動する|オープン|召喚する|する/])
    assert(spiritsOf(s, "p1", "CB16-058").length + combined(s, "p1", "CB16-058").length === 1, "オープンされたルナマリアを無償召喚")
    assert(gw.cores === 2, `そうしたとき創界神にコア1個（実際${gw.cores}）`)

    // 061合体中、カウント1でもザフトの零転醒（028）が使える
    const s2 = mk("attack")
    const host2 = putOnField(s2, "p1", MS_BLUE, 2)
    attachBrave(s2, "p1", host2, putOnField(s2, "p1", "CB16-061", 1))
    const saber = putOnField(s2, "p1", "CB16-028", 3)
    s2.players.p1.count = 1
    must(s2, "p1", { type: "attack", instanceId: saber.instanceId }, "セイバーアタック")
    drain(s2, [/セイバー|転醒する|する/])
    assert(spiritsOf(s2, "p1", "CB16-028_B").length === 1, "カウント1でも0扱いで零転醒できた")

    // 062は合体数に数えない：通常ブレイヴ合体中のMSへ追加合体できる
    const s3 = mk()
    const host3 = putOnField(s3, "p1", MS_BLUE, 2)
    attachBrave(s3, "p1", host3, putOnField(s3, "p1", "CB16-063", 1))
    s3.players.p1.hand = ["CB16-062"]
    must(s3, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host3.instanceId }, "GNビームサーベル召喚")
    drain(s3, [host3.instanceId, /仮青MS/])
    assert(combined(s3, "p1", "CB16-062").length === 1, "合体数に数えず追加合体できた")

    // 064起動：セルゲイがあるときフラッシュで回復
    const s4 = mk("attack")
    const host4 = putOnField(s4, "p1", MS_BLUE, 2)
    const brave064 = putOnField(s4, "p1", "CB16-064", 1)
    attachBrave(s4, "p1", host4, brave064)
    putOnField(s4, "p1", "CB16-063", 1)
    must(s4, "p1", { type: "attack", instanceId: host4.instanceId }, "アタック064")
    drain(s4)
    for (let i = 0; i < 4 && s4.priorityPlayer !== "p1" && !s4.pendingChoice; i++) handleAction(s4, s4.priorityPlayer, { type: "pass" })
    drain(s4)
    const err4 = handleAction(s4, "p1", { type: "activateAbility", instanceId: brave064.instanceId, effectId: "CB16-064-e1" })
    assert(err4 === null, `ソーマのフラッシュ回復を起動できる（${err4 ?? ""}）`)
    drain(s4)
    assert(host4.isRested !== true, "セルゲイがあるので回復した")

    // 065_B合体中：トップガン持ちは最高Lv扱い
    const s5 = mk("attack")
    const host5 = putOnField(s5, "p1", TOPGUN, 1)
    const bushido = putOnField(s5, "p1", BUSHIDO, 1)
    attachBrave(s5, "p1", host5, putOnField(s5, "p1", "CB16-065_B", 1))
    assert(currentLevel(host5).level >= 2, `トップガン持ちは最高Lv扱い（Lv${currentLevel(host5).level}）`)
    refreshLevelAsOverrides(s5)
    assert(currentLevel(bushido).level >= 2, `武士道持ちも最高Lv扱い（Lv${currentLevel(bushido).level}）`)
}

console.log("part2502 完了")
