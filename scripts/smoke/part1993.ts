// smoke パート1993（創界神ネクサスの《神託》・【神技】・【神域】。docs/design/GRANDWALKER.md §4・§5・§11）
import { act, assert, bpGainOf, createGame, createInstance, currentLevel, destroySpirit, enableSoulCore, getCard, handleAction, refreshLevelAsOverrides, resolveAction, runTurnStart, timedHas, viewFor } from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import type { CardData, Viewer } from "../../server/src/type"
import { CARD_DB } from "../../server/src/logic/GameState"
import { addGrandwalkerCores } from "../../server/src/logic/grandwalker/oracle"
import { fireSummonSequence } from "../../server/src/logic/EffectModules"
import { placeNexusOnField } from "../../server/src/logic/nexusZone"
import { deployWithSummonBatch, flushSummonBatch, startSummonBatch } from "../../server/src/logic/summon"
import { grandwalkerSkillCost, nexusKindRules } from "../../shared/rules/grandwalker"
import { countSymbols, instanceSymbolCount } from "../../shared/rules/symbols"
import { validateCards } from "../validate-cards"

const APOLLON = "BS44-X07" // 《神託》〔星竜/界渡/化神＆コスト3以上〕。Lv2＝コア5個
const OSIRIS = "BS44-X08" // 《神託》〔妖蛇/界渡/化神＆コスト3以上〕。Lv2＝コア4個
const ARTEMIS = "BS44-X09" // 《神託》〔機獣/界渡/化神＆コスト3以上〕。Lv2＝コア5個
const LOLO = "BS44-XX02" // 《神託》〔コスト3以上〕ターンに1回。Lv2＝コア3個
const CHILD = "BS44-CP02" // 幼き創界神ロロ。《神託》は LOLO と同じ。Lv2＝コア1個
const MON = "SD10-006" // モン・ドスーン（星竜・コスト3・バニラ）
const RAY = "BS07-001" // レイニードル（星竜・コスト1・バニラ）
const TODOR = "BS17-030" // トドール（機獣・コスト3・バニラ）
const TIGER = "BS37-008" // 丙獣ブラストタイガー（機獣・コスト5・バニラ）
const BIANCO = "BS10-039" // ビアンコ・ティーガー（機獣・コスト6・バニラ）
const DINO = "BS01-002" // ロクケラトプス（コスト1・バニラ）
const QUICK = "BS20-005" // クイックサンド・ドラゴン（星竜・コスト4。召喚時：BP4000以下の相手のスピリット1体を破壊）
const HYPERION = "BS41-009" // 煌星第七使徒ハイペリオン（星竜・コスト6。《煌臨：赤＆コスト3以上》）
const HEAVY = "BS17-035" // 金剛戦艦ドレッドノーグ（【重装甲：赤/紫】）
const ARENA = "BS04-086" // 古代闘技場（自分のアタックステップ、相手の「BPを+する」効果は発揮されない）

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string][] = [
        [APOLLON, "創界神アポローン"], [OSIRIS, "創界神オシリス"], [ARTEMIS, "創界神アルテミス"], [LOLO, "創界神ロロ"], [CHILD, "幼き創界神ロロ"],
        [MON, "モン・ドスーン"], [RAY, "レイニードル"], [TODOR, "トドール"], [TIGER, "丙獣ブラストタイガー"], [BIANCO, "ビアンコ・ティーガー"], [DINO, "ロクケラトプス"],
        [QUICK, "クイックサンド・ドラゴン"], [HYPERION, "煌星第七使徒ハイペリオン"], [HEAVY, "金剛戦艦ドレッドノーグ"], [ARENA, "古代闘技場"],
    ]
    for (const [id, name] of names) assert(getCard(id).name === name, `${id} は${name}`)
    const lv2 = (id: string): number | undefined => getCard(id).levels.find((l) => l.level === 2)?.cores
    assert(lv2(APOLLON) === 5 && lv2(OSIRIS) === 4 && lv2(ARTEMIS) === 5 && lv2(LOLO) === 3 && lv2(CHILD) === 1, "Lv2 のコアの数")
    assert(getCard(MON).cost === 3 && getCard(MON).family.includes("星竜") && getCard(RAY).cost === 1 && getCard(RAY).family.includes("星竜"), "星竜のコスト3とコスト1")
    assert(getCard(BIANCO).cost === 6 && getCard(BIANCO).family.includes("機獣") && getCard(TIGER).cost === 5 && getCard(TODOR).cost === 3 && getCard(DINO).cost === 1, "機獣のコスト6・5・3、コスト1")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 20 }, () => DINO)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    const card = getCard(cardId)
    if (card.type === "nexus") s.players[pid].field[nexusKindRules(cardId).zone].push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function ok(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${action.type} が通る${err === null ? "" : `（${err}）`}`)
}
// 手札から召喚する（場に置くコアは1個）
function summon(s: GameState, cardId: string): void {
    s.players.p1.hand = [cardId]
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
}
function deploy(s: GameState, cardId: string, deck: string[]): CardInstance | undefined {
    s.players.p1.deck = [...deck, ...Array.from({ length: 10 }, () => DINO)]
    s.players.p1.hand = [cardId]
    const before = new Set(s.players.p1.field.grandwalkers.map((g) => g.instanceId))
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    return s.players.p1.field.grandwalkers.find((g) => !before.has(g.instanceId))
}
const yes = (s: GameState, pid: PlayerId = "p1"): void => ok(s, pid, { type: "resolveChoice", option: s.pendingChoice?.options?.[0] ?? "" })
const no = (s: GameState, pid: PlayerId = "p1"): void => ok(s, pid, { type: "resolveChoice" })
const prompt = (s: GameState): string => s.pendingChoice?.prompt ?? ""
// 印刷に無い形（上限つき・条件〔ネクサス〕など、まだ入れていないカードの形）は、写しを作って見る
function copyCard(base: string, cardId: string, patch: Partial<CardData>): string {
    CARD_DB.set(cardId, { ...structuredClone(getCard(base)), ...patch, cardId } as CardData)
    return cardId
}
// p1 のアタックステップのフラッシュに入る（アタックするのは p1 の DINO）
function toFlash(s: GameState, attackerPid: PlayerId = "p1"): CardInstance {
    s.turnPlayer = attackerPid
    s.phase = "main"
    const atk = put(s, attackerPid, DINO, 1)
    ok(s, attackerPid, { type: "nextPhase" })
    ok(s, attackerPid, { type: "attack", instanceId: atk.instanceId })
    return atk
}

console.log("=== §4 召喚したとき、対象ならコア1個（Q612） ===")
{
    const s = game("oracle-summon")
    const gw = put(s, "p1", APOLLON, 0)
    const foe = put(s, "p2", APOLLON, 0)
    const own = (): number => s.players.p1.reserve + s.players.p1.trashCores + s.players.p1.field.spirits.reduce((n, x) => n + x.cores, 0)
    const total = own()
    summon(s, MON)
    assert(gw.cores === 1 && s.pendingChoice === null, "星竜・コスト3：コア1個を置く")
    assert(own() === total, "置くのはボイドのコア（リザーブ・トラッシュ・スピリットの合計は変わらない）")
    assert(foe.cores === 0, "相手の創界神ネクサスには置かない")
    summon(s, RAY)
    assert(gw.cores === 1, "星竜でもコスト1は対象でない")
    summon(s, TODOR)
    assert(gw.cores === 1, "コスト3でも系統が違えば対象でない")
}
{
    const s = game("oracle-opp-summon")
    const mine = put(s, "p2", APOLLON, 0)
    summon(s, MON)
    assert(mine.cores === 0, "相手の召喚では置かない")
}

console.log("=== §4 煌臨したとき（Q612） ===")
{
    const s = game("oracle-kourin")
    const gw = put(s, "p1", APOLLON, 0)
    const host = put(s, "p1", MON, 1)
    enableSoulCore(s, { zone: "reserve" })
    toFlash(s)
    s.players.p1.hand = [HYPERION]
    ok(s, "p2", { type: "pass" })
    ok(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(host.cardId === HYPERION && gw.cores === 1, `煌臨した星竜で、コア1個を置く（${gw.cores}）`)
}

console.log("=== §4 創界神ネクサスが2つあれば、それぞれに1個（Q615） ===")
{
    const s = game("oracle-two")
    const a = put(s, "p1", APOLLON, 0)
    const b = put(s, "p1", LOLO, 0)
    summon(s, MON)
    assert(a.cores === 1 && b.cores === 1, "アポローンとロロに1個ずつ")
}

console.log("=== §4 同時に2体召喚しても1個（Q627） ===")
for (const interactive of [false, true]) {
    const s = game(`oracle-batch-${interactive}`, interactive)
    const gw = put(s, "p1", APOLLON, 0)
    s.players.p1.hand = [MON, QUICK]
    startSummonBatch(s)
    for (const id of [MON, QUICK]) {
        const inst = put(s, "p1", id, 1)
        fireSummonSequence(s, "p1", inst)
    }
    flushSummonBatch(s, "p1")
    for (let i = 0; s.pendingChoice && i < 10; i++) ok(s, s.pendingChoice.pid, { type: "resolveChoice", ...(s.pendingChoice.options?.[0] !== undefined ? { option: s.pendingChoice.options[0] } : {}) })
    assert(s.pendingChoice === null && gw.cores === 1, `対象2体の同時召喚で1個だけ（対話${interactive ? "あり" : "なし"}。${gw.cores}個）`)
}
{
    // 実際のカードでの同時召喚。オーシャンコールは「手札/トラッシュのバニラ3枚まで」を1枚ずつ場に出す処理なので、まとまり（summonBatch）を通らない
    assert(getCard("BS34-083").name === "オーシャンコール", "BS34-083 はオーシャンコール")
    const s = game("oracle-batch-effect")
    const gw = put(s, "p1", APOLLON, 0)
    s.players.p1.hand = ["BS34-083", MON, MON]
    ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(s.players.p1.field.spirits.length === 2 && gw.cores === 1, `効果で2体を召喚しても1個（${s.players.p1.field.spirits.length}体・${gw.cores}個）`)
    summon(s, MON)
    assert(gw.cores === 2, "次に1体召喚すれば、また1個")
}

console.log("=== §4 配置と同時に召喚されたカードでは置けない（Q626） ===")
{
    const s = game("oracle-together")
    const old = put(s, "p1", OSIRIS, 0)
    CARD_DB.set("part1993-snake", { ...structuredClone(getCard(MON)), cardId: "part1993-snake", family: ["星竜", "妖蛇"] } as CardData)
    startSummonBatch(s)
    const gw = createInstance(APOLLON, s.turn, 0)
    placeNexusOnField(s.players.p1, gw)
    assert(deployWithSummonBatch(s, gw), "まとまりの中の配置は待たせる")
    fireSummonSequence(s, "p1", put(s, "p1", "part1993-snake", 1))
    s.players.p1.deck = [RAY, RAY, RAY]
    flushSummonBatch(s, "p1")
    assert(old.cores === 1, "前からある創界神ネクサスには置ける")
    assert(gw.cores === 0 && s.players.p1.trashCards.length === 3, "同時に配置した側には置けないが、配置したときの3枚は発揮する")
}

console.log("=== §4 配置したとき：デッキの上から3枚（カードの文・Q614） ===")
{
    const s = game("deploy")
    const gw = deploy(s, APOLLON, [MON, RAY, QUICK])
    assert(gw?.cores === 2, `星竜・コスト3以上は2枚なので、コア2個（${gw?.cores}）`)
    assert(s.players.p1.trashCards.join() === [MON, RAY, QUICK].join() && s.players.p1.deck.length === 10, "3枚ともトラッシュに置く")
    assert(!s.log.some((l) => JSON.stringify(l).includes("破棄")), "デッキの破棄として扱わない")
    const again = deploy(s, APOLLON, [MON, MON, MON])
    assert(again?.cores === 0 && s.players.p1.trashCards.length === 3, "同じカード名の創界神ネクサスがあれば、発揮しない")
}
{
    // 「自分のデッキは破棄されない」（BS20-029 サテラット Lv1）があっても止まらない
    assert(getCard("BS20-029").name === "サテラット", "BS20-029 はサテラット")
    const s = game("deploy-mill-guard")
    put(s, "p1", "BS20-029", 1)
    assert(deploy(s, APOLLON, [MON, MON, MON])?.cores === 3, "「デッキは破棄されない」では止まらない（Q614）")
}
{
    const s = game("deploy-short")
    s.players.p1.hand = [APOLLON]
    s.players.p1.deck = [MON]
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(s.players.p1.field.grandwalkers[0]?.cores === 1 && s.players.p1.deck.length === 0, "デッキが3枚より少なければ、あるだけ置く")
}
{
    const s = game("deploy-ask", true)
    deploy(s, APOLLON, [MON, MON, MON])
    assert(s.players.p1.oracleMode === "auto" && prompt(s).includes("3枚をトラッシュに置きますか"), "自動の設定でも、3枚は聞く（§11）")
    no(s)
    assert(s.players.p1.trashCards.length === 0 && s.players.p1.field.grandwalkers[0]!.cores === 0 && s.pendingChoice === null, "断れば何も起きない")
    const s2 = game("deploy-ask-yes", true)
    deploy(s2, APOLLON, [MON, MON, RAY])
    yes(s2)
    assert(s2.players.p1.trashCards.length === 3 && s2.players.p1.field.grandwalkers[0]!.cores === 2, "はいで続きが解決する")
}

console.log("=== §4 同じカード名を2つ同時に配置したら、配置したときの《神託》は無い（Q625） ===")
{
    const s = game("deploy-pair")
    s.players.p1.hand = [APOLLON, APOLLON]
    s.players.p1.deck = [MON, MON, MON, MON, MON, MON]
    resolveAction(s, "p1", null, { type: "deployNexus", from: "hand", count: 2 })
    const g = s.players.p1.field.grandwalkers
    assert(g.length === 2 && g.every((x) => x.cores === 0) && s.players.p1.deck.length === 6, `2つとも発揮しない（${g.length}つ）`)
    const s2 = game("deploy-pair-diff")
    s2.players.p1.hand = [APOLLON, OSIRIS]
    s2.players.p1.deck = [MON, MON, MON, MON, MON, MON]
    resolveAction(s2, "p1", null, { type: "deployNexus", from: "hand", count: 2 })
    assert(s2.players.p1.trashCards.length === 6, "対照：違うカード名なら、それぞれ3枚")
}

console.log("=== §4 召喚/煌臨での神託はターンに1回。配置したときの分は数えない（Q622） ===")
{
    const s = game("once")
    const gw = deploy(s, LOLO, [MON, DINO, DINO])!
    assert(gw.cores === 1, "配置したときに1個")
    summon(s, MON)
    assert(gw.cores === 2, "同じターンの召喚でも置ける")
    summon(s, MON)
    assert(gw.cores === 2, "2回目の召喚では置けない")
    s.turn++
    summon(s, MON)
    assert(gw.cores === 3, "次のターンはまた置ける")
}
{
    // 「神託はステップに1回」の形
    const step = copyCard(LOLO, "part1993-step", { oracle: { targets: [{ cardType: "spirit" }], limit: { per: "step", on: ["summonOrKourin"] } } } as Partial<CardData>)
    const s = game("once-step")
    const gw = put(s, "p1", step, 0)
    summon(s, MON)
    summon(s, MON)
    assert(gw.cores === 1, "同じステップでは1回")
    s.phase = "attack"
    fireSummonSequence(s, "p1", put(s, "p1", MON, 1))
    assert(gw.cores === 2, "次のステップではまた置ける")
}

console.log("=== §4 条件が〔ネクサス〕：創界神ネクサスの配置も、落ちた創界神ネクサスカードも当たる（Q624） ===")
{
    const nx = copyCard(APOLLON, "part1993-nexus", { name: "ネクサス条件の創界神", oracle: { targets: [{ cardType: "nexus" }], limit: { per: "turn", on: ["summonOrKourin", "deploy"] } } } as Partial<CardData>)
    const s = game("nexus-target")
    const gw = deploy(s, nx, [OSIRIS, ARENA, MON])!
    assert(gw.cores === 2, `自身の配置では自分に反応せず、落ちたネクサスカード2枚の分だけ（${gw.cores}）`)
    deploy(s, OSIRIS, [DINO, DINO, DINO])
    assert(gw.cores === 3, "ほかの創界神ネクサスの配置で1個（自身を配置したときの分は回数に数えない）")
    s.players.p1.hand = [ARENA]
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    assert(gw.cores === 3, "「配置での神託はターンに1回」なので、2回目は置けない")
    summon(s, MON)
    assert(gw.cores === 3, "スピリットの召喚は条件に合わない")
}

console.log("=== §4 コアの上限（Q22925）と、増やしたことにならない（Q609・Q610・Q623） ===")
{
    const limited = copyCard(APOLLON, "part1993-limit", { coreLimit: 1 } as Partial<CardData>)
    const s = game("limit")
    const gw = put(s, "p1", limited, 0)
    assert(addGrandwalkerCores(s, gw, 3, "試し", "p1") === 1 && gw.cores === 1, "《神託》以外で3個置いても、上限の1個まで")
    summon(s, MON)
    assert(gw.cores === 1, "《神託》でも上限を超えない")
    gw.cores = 0
    const inDeck = deploy(s, copyCard(APOLLON, "part1993-limit2", { name: "上限つき", coreLimit: 2 } as Partial<CardData>), [MON, MON, MON])
    assert(inDeck?.cores === 2, "配置したときの3個も、上限の2個まで")
}
{
    // 「自分の効果でボイドからコアを増やしたとき」の誘発で確かめる
    const watcher = coreGainWatcher()
    const s = game("not-gain")
    const gw = put(s, "p1", APOLLON, 0)
    put(s, "p1", watcher, 0)
    const hand = (): number => s.players.p1.hand.length
    summon(s, MON)
    assert(gw.cores === 1 && hand() === 0, "《神託》は「ボイドからコアを増やした」ことにならない")
    resolveAction(s, "p1", put(s, "p1", MON, 1), { type: "placeCores", from: "void", to: "reserve", count: 1 })
    assert(hand() === 1, "対照：リザーブに置けば増やしたことになる（Q611）")
}
function coreGainWatcher(): string {
    return copyCard(ARENA, "part1993-watch", {
        name: "見張り",
        effects: [{ id: "part1993-watch-e1", kind: "fieldEvent", event: "coresGainedFromVoid", subjectSide: "own", levels: [1, 2], action: { type: "draw", count: 1 } }],
    } as unknown as Partial<CardData>)
}

console.log("=== §4 『召喚時』と同じ列に並び、ターンプレイヤーが順番を決める（Q24312） ===")
for (const first of ["神託", "召喚時"]) {
    const s = game(`order-${first}`, true)
    const gw = put(s, "p1", APOLLON, 0)
    const foe = put(s, "p2", DINO, 1)
    put(s, "p2", DINO, 1)
    summon(s, QUICK)
    const pc = s.pendingChoice
    const labels = pc?.options ?? []
    assert(pc?.pid === "p1" && labels.length === 2 && labels.some((o) => o.includes("神託")), `順番をターンプレイヤーに聞く（${labels.join("／")}）`)
    const pick = labels.find((o) => o.includes("神託") === (first === "神託"))!
    ok(s, "p1", { type: "resolveChoice", option: pick })
    assert(gw.cores === (first === "神託" ? 1 : 0), `${first}を先に選んだとおりに解決する`)
    if (s.pendingChoice) ok(s, "p1", { type: "resolveChoice", instanceId: foe.instanceId })
    assert(s.pendingChoice === null && gw.cores === 1 && s.players.p2.field.spirits.length === 1, "両方とも解決する")
}

console.log("=== §4 配置したときも1つの列に並ぶ。置いた札は誘発へ渡す（BS45-XX01・BS46-004 の形） ===")
{
    const watch = copyCard(ARENA, "part1993-oraclewatch", {
        name: "神託の見張り",
        effects: [{ id: "part1993-oraclewatch-e1", kind: "fieldEvent", event: "ownOraclePlaced", placedPick: { cardType: "nexus" }, levels: [1, 2], selfMode: "source", action: { type: "draw", count: 1 } }],
    } as unknown as Partial<CardData>)
    const drawn = (deck: string[]): number => {
        const s = game("oracle-placed")
        put(s, "p1", watch, 0)
        deploy(s, APOLLON, deck)
        return s.players.p1.hand.length
    }
    assert(drawn([MON, ARENA, MON]) === 1 && drawn([MON, MON, MON]) === 0, "置いた3枚の中にネクサスカードがあるときだけ反応する")
    const deployed = copyCard(ARENA, "part1993-deploywatch", {
        name: "配置の見張り",
        effects: [{ id: "part1993-deploywatch-e1", kind: "fieldEvent", event: "ownNexusDeployed", levels: [1, 2], action: { type: "draw", count: 1 } }],
    } as unknown as Partial<CardData>)
    const s = game("deploy-order", true)
    put(s, "p1", deployed, 0)
    deploy(s, APOLLON, [MON, MON, MON])
    const labels = s.pendingChoice?.options ?? []
    assert(labels.length === 2 && labels.some((o) => o.includes("神託")), `「配置されたとき」と《神託》の順番を聞く（${labels.join("／")}）`)
    ok(s, "p1", { type: "resolveChoice", option: labels.find((o) => !o.includes("神託"))! })
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === MON && prompt(s).includes("3枚をトラッシュに"), "先に引けば、残りの上から3枚を置く")
    yes(s)
    assert(s.players.p1.trashCards.join() === [MON, MON, DINO].join() && s.players.p1.field.grandwalkers[0]!.cores === 2, "続きから《神託》を解決する")
}

console.log("=== §3 効果を無効にされている間は止まる（Q632・Q633） ===")
{
    const s = game("suppressed")
    const gw = put(s, "p1", APOLLON, 0)
    resolveAction(s, "p1", gw, { type: "timedEffect", target: "self", duration: "turn", content: [{ type: "effectsDisabled" }] })
    summon(s, MON)
    assert(gw.cores === 0, "《神託》が止まる")
}

console.log("=== §11 設定（自動／毎回聞く） ===")
{
    const s = game("mode", true)
    const gw = put(s, "p1", LOLO, 0)
    summon(s, MON)
    assert(s.pendingChoice === null && gw.cores === 1, "既定は自動：聞かずに置く")
    s.turn++
    ok(s, "p1", { type: "setOracleMode", mode: "ask" })
    summon(s, MON)
    assert(prompt(s).includes("コアを置きますか") && gw.cores === 1, "毎回聞く：置く前に聞く")
    const before = JSON.stringify(s.pendingChoice)
    ok(s, "p1", { type: "setOracleMode", mode: "auto" })
    ok(s, "p2", { type: "setOracleMode", mode: "ask" })
    ok(s, "p1", { type: "setOracleMode", mode: "ask" })
    assert(JSON.stringify(s.pendingChoice) === before, "選択待ちの途中に変えても、待ちは壊れない")
    no(s)
    assert(gw.cores === 1 && s.pendingChoice === null, "断れば置かない（Q628）")
    summon(s, MON)
    yes(s)
    assert(gw.cores === 2, "断った分は回数に数えず、次の召喚で置ける")
    assert(handleAction(s, "p1", { type: "setOracleMode", mode: "x" as "ask" }) !== null && s.players.p1.oracleMode === "ask", "知らない値は受け付けない")
    s.interactiveTargets = false
    s.turn++
    summon(s, MON)
    assert(gw.cores === 3 && s.pendingChoice === null, "対話なしは、設定に関わらず自動")
    const viewers: Viewer[] = [{ kind: "player", pid: "p1" }, { kind: "player", pid: "p2" }, { kind: "spectator", bottom: "p1", shownHands: ["p1", "p2"] }]
    for (const viewer of viewers) {
        const json = JSON.stringify(viewFor(s, viewer))
        assert(!json.includes("oracleMode"), `設定の値を送らない（${JSON.stringify(viewer)}）`)
    }
}

console.log("=== §5 【神技】：X08 オシリス（払える・払えない・Lvの境目） ===")
const skill = (s: GameState, pid: PlayerId, gw: CardInstance, effectId: string): string | null => handleAction(s, pid, { type: "activateAbility", instanceId: gw.instanceId, effectId })
// p2 のアタック中に p1 が使う場面。相手（p2）のスピリットは DINO（コア1個）と MON（コア3個）
function osiris(seed: string, cores: number, interactive = false): { s: GameState; gw: CardInstance; atk: CardInstance; mon: CardInstance } {
    const s = game(seed, interactive)
    const gw = put(s, "p1", OSIRIS, cores)
    const mon = put(s, "p2", MON, 3)
    const atk = toFlash(s, "p2")
    return { s, gw, atk, mon }
}
{
    const { s, gw } = osiris("x08-1", 1)
    assert(skill(s, "p1", gw, "BS44-X08-e2") !== null && gw.cores === 1, "コア1個では【神技：2】を使えない（Q616）")
}
{
    const { s, gw, atk, mon } = osiris("x08-3", 3)
    const total = atk.cores + mon.cores
    const reserve = s.players.p2.reserve
    assert(currentLevel(gw).level === 1 && skill(s, "p1", gw, "BS44-X08-e3") !== null, "コア3個は Lv1 なので【神技：4】を使えない")
    assert(skill(s, "p1", gw, "BS44-X08-e2") === null && gw.cores === 1, "【神技：2】でコア2個をボイドに置く")
    assert(s.players.p1.reserve === 20 && s.players.p1.trashCores === 0, "払ったコアはリザーブにもトラッシュにも行かない")
    const left = s.players.p2.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(left === total - 1 && s.players.p2.reserve === reserve + 1, "相手のスピリットのコア1個をリザーブに置く")
}
{
    const { s, gw, atk, mon } = osiris("x08-4", 4)
    const total = atk.cores + mon.cores
    assert(currentLevel(gw).level === 2 && skill(s, "p1", gw, "BS44-X08-e3") === null, "コア4個で Lv2。払って Lv1 に下がっても【神技：4】は発揮できる（Q22843）")
    const left = s.players.p2.field.spirits.reduce((n, x) => n + x.cores, 0)
    assert(gw.cores === 0 && left === total - 2 && s.players.p2.trashCores >= 2, `コア2個をトラッシュに置く（残り${left}）`)
}
{
    // [ソウルコア]はボイドに置けないので、支払いに数えない
    const { s, gw } = osiris("x08-soul", 2)
    s.players.p1.soulCore = { zone: "instance", instanceId: gw.instanceId }
    assert(skill(s, "p1", gw, "BS44-X08-e2") !== null, "通常のコア1個＋[ソウルコア]では払えない")
}
{
    const s = game("x08-heavy")
    const gw = put(s, "p1", OSIRIS, 2)
    const heavy = put(s, "p2", HEAVY, 3)
    toFlash(s, "p2")
    s.players.p2.field.spirits = [heavy]
    const err = skill(s, "p1", gw, "BS44-X08-e2")
    assert(heavy.cores === 3, `【重装甲：赤/紫】は、紫のネクサスの効果として防ぐ（Q603。${err ?? "発揮した"}）`)
    const s2 = game("x08-heavy-off")
    const gw2 = put(s2, "p1", OSIRIS, 2)
    const plain = put(s2, "p2", TIGER, 3)
    toFlash(s2, "p2")
    s2.players.p2.field.spirits = [plain]
    ok(s2, "p1", { type: "activateAbility", instanceId: gw2.instanceId, effectId: "BS44-X08-e2" })
    assert(plain.cores === 2, "対照：【重装甲】が無ければ効く")
}

console.log("=== §5 【神技】：X07 アポローン（対話での中断と再開） ===")
{
    const s = game("x07-skill", true)
    const gw = put(s, "p1", APOLLON, 2)
    const small = put(s, "p2", MON, 1) // BP3000
    const big = put(s, "p2", TIGER, 1) // BP8000
    const other = put(s, "p2", TODOR, 1)
    toFlash(s, "p2")
    const hand = s.players.p1.hand.length
    ok(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-X07-e2" })
    const candidates = s.pendingChoice?.candidates ?? []
    assert(candidates.includes(small.instanceId) && candidates.includes(other.instanceId) && !candidates.includes(big.instanceId), "破壊する相手を選ぶ（BP6000以下だけ）")
    assert(gw.cores === 0 && s.players.p1.hand.length === hand, "コアを払ったあと、破壊の選択で止まる")
    ok(s, "p1", { type: "resolveChoice", instanceId: small.instanceId })
    assert(!s.players.p2.field.spirits.includes(small) && s.players.p1.hand.length === hand + 1 && s.pendingChoice === null, "続きから、破壊して1枚ドローする")
}
{
    const s = game("x07-none")
    const gw = put(s, "p1", APOLLON, 5)
    s.players.p2.field.spirits = []
    toFlash(s, "p1")
    put(s, "p2", TIGER, 1)
    ok(s, "p2", { type: "pass" })
    assert(skill(s, "p1", gw, "BS44-X07-e2") !== null && gw.cores === 5, "破壊できる相手がいなければ発揮できず、コアも払わない")
}

console.log("=== §5 【神域】：X07 アポローン（重複不可・星竜・Lv2） ===")
{
    const battle = (cores: number[], attacker: string): number => {
        const s = game(`x07-battle-${attacker}-${cores.join("-")}`)
        for (const c of cores) put(s, "p1", APOLLON, c)
        const atk = put(s, "p1", attacker, 1)
        const v = put(s, "p2", DINO, 1)
        const life = s.players.p2.life
        const reserve = s.players.p2.reserve
        ok(s, "p1", { type: "nextPhase" })
        ok(s, "p1", { type: "attack", instanceId: atk.instanceId })
        for (let i = 0; i < 4 && s.battle && !s.battle.blockerInstanceId; i++) {
            if (handleAction(s, "p2", { type: "block", instanceId: v.instanceId }) === null) break
            if (handleAction(s, "p2", { type: "pass" }) !== null) handleAction(s, "p1", { type: "pass" })
        }
        for (let i = 0; i < 6 && s.battle; i++) if (handleAction(s, "p2", { type: "pass" }) !== null) handleAction(s, "p1", { type: "pass" })
        assert(!s.players.p2.field.spirits.includes(v), "ブロックしたスピリットを破壊した")
        const lost = life - s.players.p2.life
        assert(s.players.p2.reserve === reserve + 1 + lost, "減ったライフのコアはリザーブに置く")
        return lost
    }
    assert(battle([5], MON) === 1, "星竜のスピリットが破壊したら、相手のライフ1個")
    assert(battle([4], MON) === 0, "Lv1（コア4個）では発揮しない")
    assert(battle([5], TIGER) === 0, "星竜でないスピリットの破壊では発揮しない")
    assert(battle([5, 5], MON) === 1, "〔重複不可〕：2つあっても1個だけ")
}

console.log("=== §5 【神技】【神域】：X09 アルテミス ===")
{
    const s = game("x09-skill")
    const gw = put(s, "p1", ARTEMIS, 3)
    toFlash(s, "p2")
    const life = s.players.p1.life
    ok(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-X09-e2" })
    for (let i = 0; i < 4 && s.battle; i++) {
        if (handleAction(s, "p1", { type: "takeLife" }) === null) break
        if (handleAction(s, "p1", { type: "pass" }) !== null) handleAction(s, "p2", { type: "pass" })
    }
    assert(gw.cores === 0 && s.players.p1.life === life && s.battle === null, "このバトルの間、アタックではライフが減らない")
    const atk = put(s, "p2", MON, 1)
    ok(s, "p2", { type: "attack", instanceId: atk.instanceId })
    for (let i = 0; i < 4 && s.battle; i++) {
        if (handleAction(s, "p1", { type: "takeLife" }) === null) break
        if (handleAction(s, "p1", { type: "pass" }) !== null) handleAction(s, "p2", { type: "pass" })
    }
    assert(s.players.p1.life === life - 1, "次のバトルでは減る")
}
{
    const s = game("x09-own-turn")
    const gw = put(s, "p1", ARTEMIS, 3)
    toFlash(s, "p1")
    ok(s, "p2", { type: "pass" })
    assert(skill(s, "p1", gw, "BS44-X09-e2") !== null && gw.cores === 3, "『相手のアタックステップ』なので、自分のアタックステップでは使えない")
}
{
    const s = game("x09-domain", true)
    put(s, "p1", ARTEMIS, 5)
    const tiger = put(s, "p1", BIANCO, 1)
    const todor = put(s, "p1", TODOR, 1)
    const other = put(s, "p1", BIANCO, 1)
    const symbols = instanceSymbolCount(tiger)
    ok(s, "p1", { type: "nextPhase" })
    yes(s) // 「指定できる」
    assert([...(s.pendingChoice?.candidates ?? [])].sort().join() === [tiger.instanceId, other.instanceId].sort().join(), "コスト6以上の機獣2体から選ぶ（コスト3の機獣は選べない）")
    ok(s, "p1", { type: "resolveChoice", instanceId: tiger.instanceId })
    assert(s.pendingChoice === null && !timedHas(s, todor, "unblockable") && !timedHas(s, other, "unblockable"), "指定は1回だけで、ほかの機獣には付かない")
    assert(timedHas(s, tiger, "unblockable") && instanceSymbolCount(tiger) === symbols + 1, "コスト6以上の機獣に、白シンボル1つと「ブロックされない」")
}

console.log("=== §5 【神技】：XX02 ロロ・CP02 幼き創界神ロロ（ターンに1回・選択・Lv） ===")
{
    const s = game("xx02-skill", true)
    const gw = put(s, "p1", LOLO, 7)
    ok(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-XX02-e1" })
    const options = s.pendingChoice?.options ?? []
    assert(gw.cores === 4 && options.length === 2, `コア3個を払ってから、どちらにするかを選ぶ（${options.join("／")}）`)
    const reserve = s.players.p1.reserve
    ok(s, "p1", { type: "resolveChoice", option: options.find((o) => o.includes("リザーブ"))! })
    assert(s.players.p1.reserve === reserve + 1 && s.players.p1.hand.length === 0 && s.pendingChoice === null, "続きから、コア1個をリザーブに置く（ドローはしない）")
    assert(skill(s, "p1", gw, "BS44-XX02-e1") !== null && gw.cores === 4, "ターンに1回")
    s.turn++
    ok(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-XX02-e1" })
    ok(s, "p1", { type: "resolveChoice", option: options.find((o) => o.includes("ドロー"))! })
    assert(s.players.p1.hand.length === 1 && s.players.p1.reserve === reserve + 1, "ドローを選べば1枚引くだけ")
}
{
    const s = game("cp02-skill")
    const gw = put(s, "p1", CHILD, 6)
    const reserve = s.players.p1.reserve
    ok(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-CP02-e1" })
    assert(gw.cores === 3 && s.players.p1.reserve === reserve + 1, "コア3個を払い、ボイドからコア1個をリザーブに置く")
    assert(skill(s, "p1", gw, "BS44-CP02-e1") !== null, "ターンに1回")
    const s2 = game("cp02-short")
    const gw2 = put(s2, "p1", CHILD, 2)
    assert(skill(s2, "p1", gw2, "BS44-CP02-e1") !== null && gw2.cores === 2, "コア2個では使えない（リザーブのコアでは払えない）")
}

console.log("=== §5 【神域】：XX02（6色のシンボル）・CP02（手札を守る） ===")
{
    const s = game("xx02-domain")
    const gw = put(s, "p1", LOLO, 3)
    const colors = ["red", "purple", "green", "white", "yellow", "blue"] as const
    assert(colors.every((c) => countSymbols(s.players.p1, [c]) === 1), "Lv2・自分のメインステップ：6色のどれとしても数える")
    gw.cores = 2
    refreshLevelAsOverrides(s)
    assert(colors.every((c) => countSymbols(s.players.p1, [c]) === 0) && countSymbols(s.players.p1, ["god"]) === 1, "Lv1 では神だけ")
    gw.cores = 3
    s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(colors.every((c) => countSymbols(s.players.p1, [c]) === 0), "アタックステップでは神だけ")
}
{
    const lost = (cores: number, hand: number): number => {
        const s = game("cp02-domain")
        put(s, "p1", CHILD, cores)
        s.players.p1.hand = Array.from({ length: hand }, () => DINO)
        resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 }, undefined, ["purple"], "magic")
        return hand - s.players.p1.hand.length
    }
    assert(lost(1, 5) === 0, "Lv2・手札5枚：相手の効果で破棄されない")
    assert(lost(1, 6) === 1, "手札6枚では守られない")
    assert(lost(0, 5) === 1, "Lv1 では守られない")
}

console.log("=== §5 【神技】を発揮したことは、解決し終えた後に知らせる ===")
{
    const watch = copyCard(ARENA, "part1993-skillwatch", {
        name: "神技の見張り",
        effects: [{ id: "part1993-skillwatch-e1", kind: "fieldEvent", event: "anyGrandwalkerSkill", subjectSide: "opponent", selfMode: "source", levels: [1, 2], action: { type: "draw", count: 1 } }],
    } as unknown as Partial<CardData>)
    const s = game("skill-event", true)
    const gw = put(s, "p1", LOLO, 7)
    put(s, "p1", watch, 0) // 自分の【神技】には反応しない
    put(s, "p2", watch, 0)
    ok(s, "p1", { type: "activateAbility", instanceId: gw.instanceId, effectId: "BS44-XX02-e1" })
    assert(s.pendingChoice !== null && s.players.p2.hand.length === 0, "解決の途中ではまだ知らせない")
    ok(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![1]! })
    assert(s.players.p2.hand.length === 1 && s.players.p1.hand.length === 0, "解決し終えたら、「相手の【神技】」として相手の側だけが反応する")
    resolveAction(s, "p1", gw, { type: "draw", count: 1 })
    assert(s.players.p2.hand.length === 1, "【神技】でない効果では知らせない")
    assert(grandwalkerSkillCost(s, "p1", gw, 3) === 3, "払う数は1か所で求める")
}

console.log("=== 「BPを+する」効果を止めるカード（BS04-086）は、創界神ネクサスの BP+ にも効く ===")
{
    const gain = (arena: boolean): number => {
        const s = game(`arena-${arena}`)
        const gw = put(s, "p2", APOLLON, 0)
        const ally = put(s, "p2", MON, 1)
        if (arena) put(s, "p1", ARENA, 0)
        s.phase = "attack"
        resolveAction(s, "p2", gw, { type: "timedEffect", content: [{ type: "bp", amount: 3000 }], duration: "turn", side: "own", count: 1 }, undefined, ["red"], "nexus", undefined, undefined, APOLLON)
        return bpGainOf(s, ally)
    }
    assert(gain(false) === 3000 && gain(true) === 0, "古代闘技場があると、創界神ネクサスの BP+ は発揮されない")
}

console.log("=== §8 データの検査 ===")
{
    const issuesOf = (patch: (e: Record<string, unknown>) => void): string[] => {
        const card = structuredClone(getCard(OSIRIS))
        patch(card.effects[1] as unknown as Record<string, unknown>)
        return validateCards([card]).map((i) => i.message)
    }
    assert(!issuesOf(() => {}).some((m) => m.includes("ability") || m.includes("神技")), "正しいデータは通る")
    assert(issuesOf((e) => delete e["ability"]).some((m) => m.includes("ability が無い")), "ability の書き忘れを落とす")
    assert(issuesOf((e) => (e["ability"] = "domain")).some((m) => m.includes("grandwalkerCores")), "支払いと ability の食い違いを落とす")
    assert(issuesOf((e) => ((e["action"] as { cost: { count: number } }).cost.count = 3)).some((m) => m.includes("【神技：3】")), "効果文に無い N を落とす")
}

console.log("すべてのチェックに合格しました 🎉（part1993）")
