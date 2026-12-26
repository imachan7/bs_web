// smoke パート2018（#2118続き BS47 u03 のうち今ある部品で書ける8枚：018・020・059・069・073・RV003・X05・065）
// 書けない9枚（021・RV001・033・051・060・075・086・096・RV006）は JSON に入れていない（PR本文）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    timedHas,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
// 名前・系統だけ必要な相手は、効果なしのテスト用カードで確かめる（part2013 と同じ形）
function testCard(id: string, base: string, patch: Record<string, unknown>): string {
    CARD_DB.set(id, { ...getCard(base), cardId: id, effects: [], ...patch } as never)
    return id
}
const DOLL = testCard("TEST-BS47U03-DOLL", VANILLA, { name: "テストドール" })
const SERAPH = testCard("TEST-BS47U03-SERAPH", VANILLA, { name: "テスト熾天使", colors: ["yellow"], symbol: ["yellow"] })
const SOUJU = testCard("TEST-BS47U03-SOUJU", VANILLA, { name: "テスト想獣", family: ["想獣"], cost: 2 })
const KODO = testCard("TEST-BS47U03-KODO", VANILLA, { name: "テスト光導", family: ["光導"], cost: 2 })
const KENJU = testCard("TEST-BS47U03-KENJU", VANILLA, { name: "テスト剣獣", family: ["剣獣"] })
const OCEAN = testCard("TEST-BS47U03-OCEAN", VANILLA, { name: "神海獣皇グレートオーシャン", colors: ["blue"], symbol: ["blue"], cost: 8 })
const STRONG = testCard("TEST-BS47U03-STRONG", VANILLA, { name: "テスト強敵", cost: 8, levels: [{ level: 1, cores: 1, bp: 9000 }] })
const YELLOW = testCard("TEST-BS47U03-YELLOW", VANILLA, { name: "テスト黄", colors: ["yellow"], symbol: ["yellow"] })

console.log("=== 前提: カードの機械確認 ===")
{
    const names: [string, string, number][] = [
        ["BS47-018", "踊子ドール†ラムレット†", 2], ["BS47-020", "天星12宮 闇星魚ピスケガリオット", 3],
        ["BS47-059", "天使マディエル", 1], ["BS47-069", "神海賊 剛剣士バンディオゲネス", 3],
        ["BS47-073", "神海賊 砲手オキゴンディガス", 3], ["BS47-RV003", "ブルトサリフ", 3],
        ["BS47-X05", "闇輝石六将 幻想獣神キリンクス", 2], ["BS47-065", "神海賊 船医マキス", 2],
    ]
    for (const [id, name, n] of names) {
        assert(getCard(id).name === name, `${id} は ${name}`)
        assert(getCard(id).effects.length === n, `${id} のエントリ数=${n}`)
    }
    assert(getCard("BS44-053").name === "闇輝石の巫女アリス", "BS44-053 は闇輝石の巫女アリス")
    assert(getCard(VANILLA).effects.length === 0, "VANILLA は効果なし")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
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

// 選択待ちを答え続ける。option は pick の希望順（部分一致）で選ぶ（part2013 と同じ形）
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

console.log("=== 1. BS47-018：召喚時 ドール1体を1コストで召喚し1ドロー／Lv2アタック時 手札1枚除外でブロックされない ===")
{
    const s = game("018a", true)
    s.players.p1.hand = ["BS47-018", DOLL, "BS47-018"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", DOLL), "018-e1: 同名以外の「ドール」スピリットを召喚する")
    assert(s.players.p1.hand.length === 2, `018-e1: 召喚できたので1枚ドロー（手札${s.players.p1.hand.length}）`)
}
{
    // 同名しか無い場面：候補に出ず、ドローもしない
    const s = game("018b", true)
    s.players.p1.hand = ["BS47-018", "BS47-018"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動しない"])
    assert(s.players.p1.field.spirits.length === 1, "018-e1: 同名は召喚できない")
    assert(s.players.p1.hand.length === 1, "018-e1: 召喚しなければドローしない")
}
{
    const s = game("018c", true)
    const me = put(s, "p1", "BS47-018", 2) // Lv2
    s.players.p1.hand = [VANILLA]
    attack(s, "p1", me)
    assert(s.players.p1.excludedCards.includes(VANILLA) === true, "018-e2: 手札1枚を除外する")
    assert(timedHas(s, me, "unblockable"), "018-e2: このバトルの間ブロックされない")
}
{
    // Lv1では発揮しない
    const s = game("018d", true)
    const me = put(s, "p1", "BS47-018", 1)
    s.players.p1.hand = [VANILLA]
    attack(s, "p1", me)
    assert(s.players.p1.hand.length === 1 && !timedHas(s, me, "unblockable"), "018-e2: Lv1では発揮しない")
}

console.log("=== 2. BS47-020：軽減は全色／バースト 相手召喚時発揮後 コア12個リザーブ→召喚／Lv2 相手に破壊されたとき光導召喚 ===")
{
    const s = game("020a", true)
    put(s, "p1", VANILLA, 1) // 赤シンボル
    s.players.p1.hand = ["BS47-020"]
    const before = s.players.p1.reserve
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    // コスト6・軽減 god×3。赤シンボル1つが軽減に使えるので支払いは5＋維持コア1
    assert(before - s.players.p1.reserve === 6, `020-e1: 紫以外のシンボルでも軽減できる（支払い${before - s.players.p1.reserve}）`)
}
{
    const s = game("020b", true)
    const big = put(s, "p2", VANILLA, 13)
    placeBurst(s, "p1", "BS47-020")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = ["BS47-065"] // 『召喚時』持ち
    act(s, "p2", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(onField(s, "p1", "BS47-020"), "020-e2: 相手の『召喚時』発揮後にバーストし召喚する")
    assert(big.cores === 1, `020-e2: 相手スピリットのコア12個をリザーブへ（残り${big.cores}）`)
}
{
    // 相手が『召喚時』を発揮しない召喚では発動しない
    const s = game("020c", true)
    placeBurst(s, "p1", "BS47-020")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = [VANILLA]
    act(s, "p2", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.burst === "BS47-020", "020-e2: 『召喚時』発揮が無ければ発動しない")
}
{
    const s = game("020d", true)
    const me = put(s, "p1", "BS47-020", 3) // Lv2
    s.players.p1.trashCards = [KODO]
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    answerAll(s)
    assert(onField(s, "p1", KODO), "020-e3: 相手の効果で破壊されたときトラッシュの光導を召喚する")
}
{
    // 自分の効果での破壊では発揮しない
    const s = game("020e", true)
    const me = put(s, "p1", "BS47-020", 3)
    s.players.p1.trashCards = [KODO]
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    answerAll(s)
    assert(!onField(s, "p1", KODO), "020-e3: 自分の効果での破壊では発揮しない")
}

console.log("=== 3. BS47-059：召喚時 手札の熾天使を1枚につき1コストで好きな枚数召喚 ===")
{
    const s = game("059a", true)
    s.players.p1.hand = ["BS47-059", SERAPH, SERAPH, VANILLA]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    const seraphs = s.players.p1.field.spirits.filter((i) => i.cardId === SERAPH).length
    assert(seraphs === 2, `059-e1: 熾天使2枚を召喚する（${seraphs}）`)
    assert(s.players.p1.hand.includes(VANILLA), "059-e1: 名前に「熾天使」を含まないカードは召喚しない")
}

console.log("=== 4. BS47-069／073：グレートオーシャンのアタック時に固定額で召喚／アタック時 破棄かシンボル0／Lv2 ===")
for (const [cid, pay, a, b] of [["BS47-069", 1, 6, 4], ["BS47-073", 2, 8, 6]] as [string, number, number, number][]) {
    const s = game(`${cid}-a`, true)
    const ocean = put(s, "p1", OCEAN, 1)
    s.players.p1.hand = [cid]
    const before = s.players.p1.reserve
    attack(s, "p1", ocean)
    assert(onField(s, "p1", cid), `${cid}-e1: グレートオーシャンのアタック時に手札から召喚できる`)
    assert(before - s.players.p1.reserve === pay + 1, `${cid}-e1: 固定${pay}コスト＋維持コア1を払う（支払い${before - s.players.p1.reserve}）`)
}
{
    // 別名のアタックでは出ない
    const s = game("069b", true)
    const other = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["BS47-069"]
    attack(s, "p1", other)
    assert(!onField(s, "p1", "BS47-069"), "069-e1: カード名が違うスピリットのアタックでは召喚できない")
}
{
    // ①そのまま破棄
    const s = game("069c", true)
    const me = put(s, "p1", "BS47-069", 1)
    attack(s, "p1", me, ["上から6枚破棄する"])
    assert(s.players.p2.deck.length === 34, `069-e2: ①相手のデッキを6枚破棄（残り${s.players.p2.deck.length}）`)
}
{
    // ②シンボル0にして可能な限り破棄（デッキ3枚）
    const s = game("069d", true)
    const me = put(s, "p1", "BS47-069", 1)
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA]
    attack(s, "p1", me, ["シンボルを0にすることで"])
    assert(s.players.p2.deck.length === 0, "069-e2: ②可能な限り破棄する")
    assert(timedHas(s, me, "symbolSet"), "069-e2: ②このバトルの間シンボル0")
}
{
    // Lv2：アタックしている間BP+5000
    const s = game("069e", true)
    const me = put(s, "p1", "BS47-069", 3)
    const base = effectiveBp(s, "p1", me)
    attack(s, "p1", me, ["上から6枚破棄する"])
    assert(effectiveBp(s, "p1", me) === base + 5000, `069-e3: Lv2アタック中BP+5000（${base}→${effectiveBp(s, "p1", me)}）`)
}
{
    // 073 Lv2：コスト6以下の相手スピリット3体破壊
    const s = game("073c", true)
    const me = put(s, "p1", "BS47-073", 3)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    put(s, "p2", VANILLA, 1)
    attack(s, "p1", me, ["上から8枚破棄する"])
    assert(s.players.p2.field.spirits.length === 0, "073-e3: Lv2アタック時 コスト6以下3体を破壊する")
    assert(s.players.p2.deck.length === 32, `073-e2: ①相手のデッキを8枚破棄（残り${s.players.p2.deck.length}）`)
}

console.log("=== 5. BS47-RV003：エンドステップにトラッシュから手札へ／バースト 重疲労→回復→フラッシュ／フラッシュ 剣獣BP+5000 ===")
{
    const s = game("rv003a", true)
    s.players.p1.trashCards = ["BS47-RV003", "BS47-RV003"]
    handleAction(s, "p1", { type: "endTurn" })
    answerAll(s)
    const back = s.players.p1.hand.filter((c) => c === "BS47-RV003").length
    assert(back === 1, `RV003-e1: 同名2枚でも戻るのは1枚（${back}）`)
}
{
    const s = game("rv003b", true)
    const mine = put(s, "p1", VANILLA, 1)
    mine.isRested = true
    const foe = put(s, "p2", VANILLA, 1)
    const kenju = put(s, "p1", KENJU, 1)
    placeBurst(s, "p1", "BS47-RV003")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.players.p2.hand = ["BS47-065"]
    const bpBefore = effectiveBp(s, "p1", kenju)
    act(s, "p2", { type: "summon", handIndex: 0 })
    answerAll(s, ["発動する", "支払う"])
    assert(foe.heavyRested === true, "RV003-e2: 相手スピリット1体を重疲労させる")
    assert(mine.isRested === false, "RV003-e2: 自分のスピリット1体を回復する")
    assert(effectiveBp(s, "p1", kenju) === bpBefore + 5000, `RV003-e3: コストを払ってフラッシュ効果で剣獣BP+5000（${bpBefore}→${effectiveBp(s, "p1", kenju)}）`)
}

console.log("=== 6. BS47-X05：相手の効果で破壊されるとき残って想獣召喚／Lv2アタック時 闇奥義・地獄 ===")
{
    const s = game("x05a", true)
    const me = put(s, "p1", "BS47-X05", 1)
    s.players.p1.hand = [SOUJU]
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    answerAll(s)
    assert(onField(s, "p1", "BS47-X05"), "X05-e1: 相手の効果で破壊される代わりにフィールドに残る")
    assert(me.isRested, "X05-e1: 疲労状態で残る")
    assert(onField(s, "p1", SOUJU), "X05-e1: その後、手札の想獣をコストを支払って召喚できる")
}
{
    // バトルのBP比較破壊では残れない（byOpponentEffect のみ）
    const s = game("x05b", true)
    const me = put(s, "p1", "BS47-X05", 1)
    const atk = put(s, "p2", STRONG, 1)
    s.phase = "attack"
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    answerAll(s)
    declareBlock(s, "p1", me.instanceId)
    answerAll(s)
    for (let i = 0; i < 8 && s.isFlashTiming && !s.pendingChoice; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
    answerAll(s)
    assert(!onField(s, "p1", "BS47-X05"), "X05-e1: バトルによる破壊では残れない")
}
{
    // 条件成立（フィールド＋トラッシュが黄のみ5枚以上）：手札5枚まで枝が出る
    const s = game("x05c", true)
    const me = put(s, "p1", "BS47-X05", 2) // Lv2・黄
    s.players.p1.trashCards = [YELLOW, YELLOW, YELLOW, YELLOW]
    s.players.p1.hand = [VANILLA]
    attack(s, "p1", me, ["手札が5枚になるまで"])
    assert(s.players.p1.hand.length === 5, `X05-e2: 手札が5枚になるまでドロー（${s.players.p1.hand.length}）`)
}
{
    // 条件不成立（他色が混ざる）：枝が出ず1枚ドローだけ
    const s = game("x05d", true)
    const me = put(s, "p1", "BS47-X05", 2)
    s.players.p1.trashCards = [YELLOW, YELLOW, YELLOW, VANILLA]
    s.players.p1.hand = [VANILLA]
    attack(s, "p1", me, ["手札が5枚になるまで", "1枚ドローする"])
    assert(s.players.p1.hand.length === 2, `X05-e2: 条件不成立では1枚ドローだけ（${s.players.p1.hand.length}）`)
}
{
    // BS44-053 と並べる：条件を無視して発揮するので、条件不成立でも手札5枚まで枝が出る
    const s = game("x05e", true)
    const me = put(s, "p1", "BS47-X05", 2)
    put(s, "p1", "BS44-053", 3) // Lv3で条件無視
    s.players.p1.trashCards = [VANILLA, VANILLA]
    s.players.p1.hand = [VANILLA]
    attack(s, "p1", me, ["手札が5枚になるまで"])
    assert(s.players.p1.hand.length === 5, `X05-e2: BS44-053 がいれば条件無視で手札5枚まで（${s.players.p1.hand.length}）`)
}

console.log("=== 7. BS47-065：召喚時 相手ライフ5以上で2ドロー1破棄／粉砕 ===")
{
    const s = game("065a", true)
    s.players.p2.life = 5
    s.players.p1.hand = ["BS47-065"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.hand.length === 1, `065-e1: 2枚ドローして1枚破棄（手札${s.players.p1.hand.length}）`)
    assert(s.players.p1.trashCards.length === 1, "065-e1: 破棄した1枚はトラッシュへ")
}
{
    const s = game("065b", true)
    s.players.p2.life = 4
    s.players.p1.hand = ["BS47-065"]
    act(s, "p1", { type: "summon", handIndex: 0 })
    answerAll(s)
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 0,
        "065-e1: 相手のライフが4以下ではドローも破棄もしない")
}
{
    // 粉砕：Lv2でアタックが通ると相手デッキを2枚破棄
    const s = game("065c", true)
    const me = put(s, "p1", "BS47-065", 3) // Lv2
    attack(s, "p1", me)
    handleAction(s, "p2", { type: "pass" })
    answerAll(s)
    handleAction(s, "p1", { type: "pass" })
    answerAll(s)
    assert(s.players.p2.deck.length <= 38, `065-e2: 粉砕で相手のデッキを破棄する（残り${s.players.p2.deck.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2018）")
