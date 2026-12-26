// smoke パート2021（BS47-033 剣獣女王メーディア：F47-4 コア除去効果の対象指定し直し。Q7576〜Q7582）
import {
    act,
    assert,
    destroyTargetsBatch,
    placeBurst,
    resolveMagic,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const MEDEIA = "BS47-033" // 剣獣女王メーディア（緑・スピリット・コスト4・系統：界渡/剣獣）
const SWORD = "BS01-053" // リーヴォルフ（緑・スピリット・コスト2・系統：剣獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const ARMOR_GREEN = "BS21-029" // リシアキリン（白・スピリット・コスト2・【重装甲：赤/緑】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MEDEIA).name === "剣獣女王メーディア" && getCard(MEDEIA).type === "spirit" && getCard(MEDEIA).cost === 4, "MEDEIAは剣獣女王メーディア")
    assert(getCard(SWORD).name === "リーヴォルフ" && getCard(SWORD).family.includes("剣獣"), "SWORDは系統：剣獣")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(ARMOR_GREEN).name === "リシアキリン" && getCard(ARMOR_GREEN).effect.includes("重装甲：赤/緑"), "ARMOR_GREENは【重装甲：赤/緑】")
    const e1 = getCard(MEDEIA).effects.find((e) => e.id === "BS47-033-e1")
    assert(e1?.kind === "targetRedirect" && e1.to === "summonedAndRedesignate", "BS47-033-e1は指定し直しの targetRedirect")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "green" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function chooseOption(s: GameState, pid: PlayerId, part: string): void {
    const pc = s.pendingChoice
    assert(pc?.pid === pid && pc.kind === "option", `${pid}への選択肢が出る（実際: ${pc?.pid}/${pc?.kind} ${pc?.prompt ?? ""}）`)
    const option = pc?.options?.find((o) => o.includes(part))
    assert(option !== undefined, `選択肢に「${part}」がある（実際: ${JSON.stringify(pc?.options)}）`)
    if (option !== undefined) assert(handleAction(s, pid, { type: "resolveChoice", option }) === null, `「${option}」を選ぶ`)
}

function skip(s: GameState, pid: PlayerId): void {
    assert(s.pendingChoice?.pid === pid, `${pid}への確認が出る`)
    assert(handleAction(s, pid, { type: "resolveChoice" }) === null, `${pid}が断る`)
}

function chooseTarget(s: GameState, pid: PlayerId, instanceId: string): void {
    const pc = s.pendingChoice
    assert(pc?.pid === pid && pc.kind === "target", `${pid}への対象選択が出る（実際: ${pc?.pid}/${pc?.kind} ${pc?.prompt ?? ""}）`)
    assert(pc?.candidates.includes(instanceId) === true, `候補に指定先が含まれる（実際: ${JSON.stringify(pc?.candidates)}）`)
    assert(handleAction(s, pid, { type: "resolveChoice", instanceId }) === null, "対象を選ぶ")
}

// 召喚で置くコア数の支払い待ちに答える（keep 個置く選択肢を選ぶ）
function paySummon(s: GameState, pid: PlayerId, keep = 1): void {
    let guard = 0
    while (s.pendingChoice?.pid === pid && s.pendingChoice.effectCostPay && guard++ < 5) {
        const pc = s.pendingChoice
        const idx = pc.effectCostPay?.keepByOption?.indexOf(keep) ?? -1
        const option = pc.options?.[idx >= 0 ? idx : 0]
        assert(option !== undefined, "召喚の支払い選択肢がある")
        if (option === undefined) return
        assert(handleAction(s, pid, { type: "resolveChoice", option }) === null, `召喚コストを払ってコア${keep}個置く`)
    }
}

function summonMedeia(s: GameState, keep = 1): void {
    chooseOption(s, "p2", "剣獣女王メーディア")
    paySummon(s, "p2", keep)
}

console.log("=== 1. 動く: 剣獣が対象→1コスト支払って召喚→相手スピリットに指定し直してそのコアを取り除く（Q7576） ===")
{
    const s = game("medeia-one")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 4)
    s.players.p2.hand = [MEDEIA]
    const reserveBefore = s.players.p2.reserve
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    summonMedeia(s)
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === MEDEIA), "メーディアが召喚されている")
    assert(s.players.p2.reserve === reserveBefore - 2, `1コスト＋維持コア1個を払う（実際: ${s.players.p2.reserve}）`)
    chooseTarget(s, "p2", actorSpirit.instanceId)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(sword.cores === 3, "元の剣獣のコアは減らない")
    assert(actorSpirit.cores === 2, `指定し直した相手スピリットのコア2個が取り除かれる（実際: ${actorSpirit.cores}）`)
}

console.log("=== 2. 動かない: 「スピリットすべて」は変更できず、召喚したメーディアも対象になる（Q7582） ===")
{
    const s = game("medeia-all-both")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "both", from: ["spirit"], to: "trash", target: "all", count: 1,
    })
    summonMedeia(s, 2)
    assert(s.pendingChoice === null, "陣営の指定し直しは聞かれない")
    assert(sword.cores === 2 && actorSpirit.cores === 2, "お互いのスピリットすべてのコア1個ずつが取り除かれる")
    const medeia = s.players.p2.field.spirits.find((sp) => sp.cardId === MEDEIA)
    assert(medeia !== undefined && medeia.cores === 1, `召喚したメーディアも対象になりコアが1個減る（実際: ${medeia?.cores}）`)
}

console.log("=== 3. 動かない: 元の条件に合わない対象・【重装甲：緑】持ちは指定できない（Q7579） ===")
{
    const s = game("medeia-candidates")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    const armor = put(s, "p1", ARMOR_GREEN, 3)
    const highCost = put(s, "p1", MEDEIA, 3) // コスト4（元の条件コスト3以下に合わない）
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1,
        filter: { kinds: ["spirit"], cost: { max: 3 } },
    })
    // 候補はコスト3以下の p2 スピリット＝剣獣だけなので指定は確定し、提示が出る
    summonMedeia(s)
    const pc = s.pendingChoice
    assert(pc?.pid === "p2" && pc.kind === "target", "指定し直しの対象選択が出る")
    assert(pc?.candidates.includes(actorSpirit.instanceId) === true, "条件に合う相手スピリットは指定できる")
    assert(pc?.candidates.includes(sword.instanceId) === true, "元の剣獣も指定できる")
    assert(pc?.candidates.includes(armor.instanceId) !== true, "【重装甲：緑】持ちは指定できない")
    assert(pc?.candidates.includes(highCost.instanceId) !== true, "元の条件（コスト3以下）に合わない対象は指定できない")
    chooseTarget(s, "p2", actorSpirit.instanceId)
    assert(actorSpirit.cores === 2 && sword.cores === 3, "指定し直した対象のコアが取り除かれる")
}

console.log("=== 4. 動く: 手札に2枚あれば2枚とも召喚でき、最後の指定が有効（Q7580） ===")
{
    const s = game("medeia-two")
    const sword = put(s, "p2", SWORD, 3)
    const first = put(s, "p1", VANILLA, 4)
    const second = put(s, "p1", VANILLA, 4)
    s.players.p2.hand = [MEDEIA, MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    summonMedeia(s)
    chooseTarget(s, "p2", first.instanceId)
    // 2枚目の提示が続く
    summonMedeia(s)
    chooseTarget(s, "p2", second.instanceId)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p2.field.spirits.filter((sp) => sp.cardId === MEDEIA).length === 2, "メーディア2枚とも召喚されている")
    assert(first.cores === 4, "1枚目の指定先のコアは減らない")
    assert(second.cores === 2, "最後に召喚された方の指定先のコア2個が取り除かれる")
    assert(sword.cores === 3, "元の剣獣のコアは減らない")
}

console.log("=== 5. 動かない: 断った場合は元の対象のまま ===")
{
    const s = game("medeia-decline")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 4)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    skip(s, "p2")
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(sword.cores === 1, "元の剣獣のコア2個が取り除かれる")
    assert(actorSpirit.cores === 4, "相手スピリットのコアは減らない")
    assert(s.players.p2.hand.includes(MEDEIA), "メーディアは手札に残る")
}

console.log("=== 6. 動く: 「相手のスピリットすべて」は陣営を指定し直せる（Q7581） ===")
{
    const s = game("medeia-all-side")
    const sword = put(s, "p2", SWORD, 3)
    const actorSpirit = put(s, "p1", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["spirit"], to: "trash", target: "all", count: 1,
    })
    summonMedeia(s, 2)
    chooseOption(s, "p2", "アキラのスピリット")
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(actorSpirit.cores === 2, "指定し直した陣営（効果の使用者側）のコアが取り除かれる")
    assert(sword.cores === 3, "元の陣営の剣獣のコアは減らない")
    const medeia = s.players.p2.field.spirits.find((sp) => sp.cardId === MEDEIA)
    assert(medeia !== undefined && medeia.cores === 2, "メーディアのコアは減らない")
}

console.log("=== 7. 動く: 2体指定でも召喚1回で2体とも指定し直せる（Q7577） ===")
{
    const s = game("medeia-two-targets")
    const sword = put(s, "p2", SWORD, 3)
    const other = put(s, "p2", VANILLA, 3)
    const extra = put(s, "p2", VANILLA, 3)
    const actorA = put(s, "p1", VANILLA, 3)
    const actorB = put(s, "p1", VANILLA, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", targets: 2, count: 1,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    chooseTarget(s, "p1", sword.instanceId)
    chooseTarget(s, "p1", other.instanceId)
    summonMedeia(s)
    chooseTarget(s, "p2", actorA.instanceId)
    chooseTarget(s, "p2", actorB.instanceId)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(sword.cores === 3 && other.cores === 3 && extra.cores === 3, "元の2体と指定されなかった個体のコアは減らない")
    assert(actorA.cores === 2 && actorB.cores === 2, "指定し直した2体のコア1個ずつが取り除かれる")
}

console.log("=== 8. 動かない: 非対話では提示しない ===")
{
    const s = game("medeia-noninteractive", false)
    const sword = put(s, "p2", SWORD, 3)
    s.players.p2.hand = [MEDEIA]
    resolveAction(s, "p1", null, {
        type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 2,
        filter: { kinds: ["spirit", "ultimate"] },
    })
    assert(s.pendingChoice === null, "提示は出ない")
    assert(sword.cores === 1, "元の剣獣のコア2個が取り除かれる")
    assert(s.players.p2.hand.includes(MEDEIA), "メーディアは手札に残る")
}


// ===== 以下、021・060・RV001・RV006・RV008 =====
function testCard(id: string, base: string, patch: Record<string, unknown>): string {
    CARD_DB.set(id, { ...getCard(base), cardId: id, effects: [], ...patch } as never)
    return id
}
function game2(seed: string): GameState {
    const s = game(seed, true)
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].trashCards = []
        s.players[pid].excludedCards = []
    }
    return s
}
function put2(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.nexuses].some((i) => i.cardId === cardId)
}
function answerAll(s: GameState, prefer: string[] = ["発動する"]): void {
    for (let i = 0; i < 60 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = prefer.map((p) => pc.options?.find((o) => o.includes(p))).find((o) => o !== undefined)
            if (opt === undefined && prefer.some((p) => p.includes("発動しない"))) {
                act(s, pc.pid, { type: "resolveChoice" })
            } else {
                act(s, pc.pid, { type: "resolveChoice", option: opt ?? pc.options?.[0]! })
            }
        } else if (pc.kind === "card" && pc.orderPick) {
            act(s, pc.pid, { type: "resolveChoice", order: pc.orderPick.keys })
        } else if (pc.kind === "card") {
            act(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
        } else {
            act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        }
    }
    assert(s.pendingChoice === null, "選択待ちが解消された")
}
function attack(s: GameState, pid: PlayerId, inst: CardInstance, prefer: string[] = ["発動する"]): void {
    s.phase = "attack"
    s.turnPlayer = pid
    s.priorityPlayer = pid
    handleAction(s, pid, { type: "attack", instanceId: inst.instanceId })
    answerAll(s, prefer)
}
const SOUJU2 = testCard("TEST-BS47U05-SOUJU", VANILLA, { name: "テスト想獣", family: ["想獣"], cost: 2 })
const COST7 = testCard("TEST-BS47U05-C7", VANILLA, { name: "テストコスト7", cost: 7 })
const COST3 = testCard("TEST-BS47U05-C3", VANILLA, { name: "テストコスト3", cost: 3 })
const BP4000 = testCard("TEST-BS47U05-BP4", VANILLA, { name: "テストBP4000", levels: [{ level: 1, cores: 1, bp: 4000 }] })
const BP9000 = testCard("TEST-BS47U05-BP9", VANILLA, { name: "テストBP9000", levels: [{ level: 1, cores: 1, bp: 9000 }] })
const DESU = testCard("TEST-BS47U05-DESU", VANILLA, { name: "魔界神デスフェルミオン", cost: 9 })
const NEXUS2 = testCard("TEST-BS47U05-NEX", VANILLA, { name: "テストネクサス", type: "nexus" })
const YELLOW2 = testCard("TEST-BS47U05-YEL", VANILLA, { name: "テスト黄", colors: ["yellow"], symbol: ["yellow"] })

console.log("=== BS47-021: 召喚時 オープン→1コスト召喚・残り除外／アタック時 手札から1コストずつ ===")
{
    const s = game2("021a")
    s.players.p1.deck = [VANILLA, DESU, ...Array.from({ length: 38 }, () => VANILLA)]
    s.players.p1.hand = ["BS47-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", DESU), "021-e1: オープンした魔界神デスフェルミオンを1コストで召喚する")
    assert(s.players.p1.excludedCards.filter((c) => c === VANILLA).length === 1, "021-e1: 残り1枚はゲームから除外される")
}
{
    const s = game2("021b")
    s.players.p1.deck = [DESU, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p1.hand = ["BS47-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動しない"])
    assert(!onField(s, "p1", DESU) && s.players.p1.excludedCards.length === 0 && s.players.p1.deck.length === 40, "021-e1: オープンしなければ何も起きない")
}
{
    const s = game2("021c")
    s.players.p1.hand = ["BS47-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.excludedCards.length === 13, `021-e1: 見つからなければ13枚全部除外（${s.players.p1.excludedCards.length}）`)
}
{
    const s = game2("021d")
    s.players.p1.reserve = 7
    s.players.p1.deck = [DESU, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p1.hand = ["BS47-021"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(!onField(s, "p1", DESU) && s.players.p1.excludedCards.includes(DESU), "021-e1: 支払えなければ召喚できずそのカードも除外される")
}
{
    const s = game2("021e")
    const me = put2(s, "p1", "BS47-021", 3)
    s.players.p1.hand = [DESU]
    const before = s.players.p1.reserve
    attack(s, "p1", me)
    assert(onField(s, "p1", DESU), "021-e2: Lv2アタック時 手札の魔界神デスフェルミオンを召喚する")
    assert(before - s.players.p1.reserve === 2, `021-e2: 1コスト+維持コア1（支払い${before - s.players.p1.reserve}）`)
}

console.log("=== BS47-060: 効果召喚時だけコスト2／召喚時 戻して想獣召喚／アタック時 BP-5000×2→0破壊 ===")
{
    const s = game2("060a")
    put2(s, "p1", YELLOW2, 1)
    s.players.p1.hand = ["BS47-060"]
    const before = s.players.p1.reserve
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "cost", pick: { name: "女将神タウレト" } } as never)
    answerAll(s)
    assert(onField(s, "p1", "BS47-060"), "060-e1: 効果で召喚できる")
    assert(before - s.players.p1.reserve === 2, `060-e1: コスト2-軽減1+維持1（支払い${before - s.players.p1.reserve}）`)
}
{
    const s = game2("060b")
    s.players.p1.hand = ["BS47-060"]
    const before = s.players.p1.reserve
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動しない"])
    assert(before - s.players.p1.reserve === 9, `060-e1: 通常召喚はコスト8+維持1（支払い${before - s.players.p1.reserve}）`)
}
{
    const s = game2("060c")
    s.players.p1.hand = ["BS47-060"]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", dest: "summon", count: 1, pay: "cost", pick: { cardType: "spirit", cost: { max: 4 } } } as never)
    answerAll(s)
    assert(!onField(s, "p1", "BS47-060") && s.players.p1.hand.includes("BS47-060"), "060-e1: コスト4以下の対象には選べない")
}
{
    const s = game2("060d")
    put2(s, "p2", VANILLA, 1)
    s.players.p1.hand = ["BS47-060", SOUJU2]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA), "060-e2: 相手スピリット1体を手札に戻す")
    assert(onField(s, "p1", SOUJU2), "060-e2: そうしたとき手札の想獣を召喚できる")
}
{
    const s = game2("060e")
    const me = put2(s, "p1", "BS47-060", 2)
    put2(s, "p2", BP4000, 1)
    put2(s, "p2", BP4000, 1)
    const big = put2(s, "p2", BP9000, 1)
    attack(s, "p1", me)
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0] === big, "060-e3: BP-5000で0になった2体を破壊し、BP9000は残る")
}

console.log("=== F44-9: セット中のバーストを自分で破棄するとき手札に戻せる（RV001・RV006・RV008）===")
{
    const s = game2("f449a")
    placeBurst(s, "p1", "BS47-RV001")
    s.players.p1.hand = ["BS47-RV006"]
    act(s, "p1", { type: "setBurst", handIndex: 0 } as never)
    answerAll(s, ["手札に戻す"])
    assert(s.players.p1.hand.includes("BS47-RV001"), "F44-9: 上書きセットで破棄するときオープンして手札に戻せる")
    assert(s.players.p1.burst === "BS47-RV006", "F44-9: 新しいバーストがセットされる")
}
{
    const s = game2("f449b")
    placeBurst(s, "p1", "BS47-RV006")
    s.players.p1.hand = ["BS47-RV001"]
    act(s, "p1", { type: "setBurst", handIndex: 0 } as never)
    answerAll(s, ["発動しない"])
    assert(!s.players.p1.hand.includes("BS47-RV006") && s.players.p1.trashCards.includes("BS47-RV006"), "F44-9: 戻さなければトラッシュへ行く")
}
{
    const s = game2("f449c")
    placeBurst(s, "p1", "BS44-RV008")
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 } as never)
    answerAll(s, ["手札に戻す"])
    assert(!s.players.p1.hand.includes("BS44-RV008") && s.players.p1.trashCards.includes("BS44-RV008"), "F44-9: 相手の効果で破棄されたときは戻せない")
}
{
    const s = game2("f449d")
    placeBurst(s, "p1", "BS44-RV008")
    resolveAction(s, "p1", null, { type: "discard", from: "burst", side: "own", count: 1 } as never)
    answerAll(s, ["手札に戻す"])
    assert(s.players.p1.hand.includes("BS44-RV008"), "F44-9: 自分の効果で破棄するときは戻せる")
}

console.log("=== BS47-RV001: バースト 相手召喚時発揮後 BP20000以下+ネクサス破壊／フラッシュ ===")
{
    const s = game2("rv001a")
    const foe = put2(s, "p2", BP9000, 1)
    const nexus = put2(s, "p2", NEXUS2, 1)
    placeBurst(s, "p1", "BS47-RV001")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = ["BS47-065"]
    act(s, "p2", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動する", "発動しない"])
    assert(!s.players.p2.field.spirits.includes(foe), "RV001-e2: BP20000以下の相手スピリットを破壊する")
    assert(!s.players.p2.field.nexuses.includes(nexus), "RV001-e2: 相手ネクサス1つを同時に破壊する")
}
{
    const s = game2("rv001b")
    const foe = put2(s, "p2", BP9000, 1)
    resolveMagic(s, "p1", "BS47-RV001", "flash")
    answerAll(s)
    assert(!s.players.p2.field.spirits.includes(foe), "RV001-e3: フラッシュでBP20000以下を破壊する")
}

console.log("=== BS47-RV006: バースト 同時消滅/破壊のコスト合計ぶんデッキ破棄／フラッシュ 回復+Lv+1 ===")
{
    const s = game2("rv006a")
    const a = put2(s, "p1", COST7, 1)
    const b = put2(s, "p1", COST3, 1)
    placeBurst(s, "p1", "BS47-RV006")
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: a.instanceId }, { pid: "p1", instanceId: b.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
    answerAll(s, ["発動する", "発動しない"])
    assert(s.players.p2.deck.length === 30, `RV006-e2: コスト7+3=10枚破棄（相手デッキ${s.players.p2.deck.length}）`)
}
{
    const s = game2("rv006b")
    const a = put2(s, "p1", COST3, 1)
    placeBurst(s, "p1", "BS47-RV006")
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: a.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
    answerAll(s, ["発動する", "発動しない"])
    assert(s.players.p2.deck.length === 37, `RV006-e2: 1体だけならそのコストぶん（相手デッキ${s.players.p2.deck.length}）`)
}
{
    const s = game2("rv006c")
    const me = put2(s, "p1", VANILLA, 1)
    me.isRested = true
    resolveMagic(s, "p1", "BS47-RV006", "flash")
    answerAll(s)
    assert(!me.isRested, "RV006-e3: フラッシュで回復させる")
}

console.log("=== BS44-RV008: バースト ドロー+コア2個トラッシュ／フラッシュ コスト5以下すべて1個ずつ ===")
{
    const s = game2("rv008a")
    const mine = put2(s, "p1", VANILLA, 1)
    const foe = put2(s, "p2", VANILLA, 3)
    placeBurst(s, "p1", "BS44-RV008")
    const handBefore = s.players.p1.hand.length
    destroyTargetsBatch(s, "p2", [{ pid: "p1", instanceId: mine.instanceId }], { sourcePid: "p2", sourceType: "spirit" } as never)
    answerAll(s, ["発動する", "発動しない"])
    assert(s.players.p1.hand.length === handBefore + 1, "RV008-e2: 1枚ドローする")
    assert(foe.cores === 0, `RV008-e2: コア2個をトラッシュへ、thenPayフラッシュでさらに1個（残り${foe.cores}）`)
}
{
    const s = game2("rv008b")
    const low = put2(s, "p2", COST3, 2)
    const high = put2(s, "p2", COST7, 2)
    resolveMagic(s, "p1", "BS44-RV008", "flash")
    answerAll(s)
    assert(low.cores === 1 && high.cores === 2, "RV008-e3: コスト5以下すべてのコア1個ずつをリザーブへ")
}

console.log("すべてのチェックに合格しました 🎉（part2021）")
