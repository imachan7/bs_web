// smoke パート1188（BS25 単位U13：X06 のヒット効果の同時指定（Q19172）・X08 のクリティカルヒット（Q19182）・069 の下のカードでコスト+2（Q22593））
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    act,
    takeLifeAndResolve,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { GameState, PlayerId } from "./helpers"
import { destroyNexus, returnNexusToHand } from "../../server/src/logic/removal"

const X06 = "BS25-X06" // アルティメット・グラン・ウォーデン（白・コスト8）
const X08 = "BS25-X08" // アルティメット・オリハルコン・ゴレム（青・コスト8）
const ORGAN = "BS25-069" // 黄金翼のパイプオルガン（黄・ネクサス・コスト3）
const CASTLE = "BS24-X08" // アルティメット・キャッスルゴレム（青・コスト7。置かれる札用）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X06).name === "アルティメット・グラン・ウォーデン" && getCard(X06).cost === 8 && getCard(X06).type === "ultimate", "X06は白のコスト8アルティメット")
    assert(getCard(X08).name === "アルティメット・オリハルコン・ゴレム" && getCard(X08).cost === 8 && getCard(X08).type === "ultimate", "X08は青のコスト8アルティメット")
    assert(getCard(ORGAN).name === "黄金翼のパイプオルガン" && getCard(ORGAN).cost === 3 && getCard(ORGAN).type === "nexus", "ORGANは黄のコスト3ネクサス")
    assert(getCard(CASTLE).cost === 7, "CASTLEはコスト7（X06のコスト8に対してヒットする札）")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field[fieldZoneOf(inst.cardId)].push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// X06 でアタックし、バトルを完走させる。置かれる札は p2 のデッキの1枚目
function attackWithX06(s: GameState, placed: string): void {
    s.players.p2.deck[0] = placed
    act(s, "p1", { type: "nextPhase" })
    const me = put(s, "p1", X06, 1)
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    takeLifeAndResolve(s, "p2")
}

console.log("=== 1. X06-2・X06-3: コスト3を置いてヒット。3体を残し2体をデッキの下へ、残した3体を手札へ（Q19172） ===")
{
    const s = game("case1")
    for (let i = 0; i < 5; i++) put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p2.hand.length
    const fieldBefore = s.players.p2.field.spirits.length
    attackWithX06(s, ORGAN) // コスト3＜8 でヒット
    assert(s.players.p2.field.spirits.length === 0, "相手の場が空になる（2体はデッキの下・3体は手札）")
    assert(s.players.p2.hand.length === handBefore + 3, "クリティカルヒットで残した3体が手札に戻る")
    assert(s.players.p2.deck.length === 40 - 1 + 2, "置かれた1枚はトラッシュ、デッキの下に2枚戻る")
    assert(s.players.p2.trashCards.includes(ORGAN), "置かれた札はトラッシュにある")
    assert(fieldBefore === 5, "前提: 相手は5体いた")
}

console.log("=== 2. X06-3 動かない: コスト1ではクリティカルヒットが出ない（手札に戻らない） ===")
{
    const s = game("case2")
    for (let i = 0; i < 5; i++) put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p2.hand.length
    attackWithX06(s, VANILLA) // コスト1＜8 でヒットするが3未満
    assert(s.players.p2.field.spirits.length === 1, "コスト1体分だけ残る")
    assert(s.players.p2.hand.length === handBefore, "コスト3未満なので手札に戻らない")
    assert(s.players.p2.deck.length === 40 - 1 + 4, "残り4体はデッキの下に戻る")
}

console.log("=== 3. X06-2 動かない: コスト8を置いてもヒットしない（何も戻らない） ===")
{
    const s = game("case3")
    for (let i = 0; i < 5; i++) put(s, "p2", VANILLA, 1)
    const handBefore = s.players.p2.hand.length
    attackWithX06(s, X06) // コスト8は X06 のコスト8より低くない
    assert(s.players.p2.field.spirits.length === 5, "ヒットしないので場はそのまま")
    assert(s.players.p2.hand.length === handBefore, "ヒットしないので手札も変わらない")
    assert(s.players.p2.deck.length === 40 - 1, "置かれた1枚だけがトラッシュに行く")
}

console.log("=== 4. 069-2: 相手のUトリガーでコスト7が置かれたとき、下のカードを破棄して+2するとヒットしない（Q22593） ===")
{
    const s = game("case4", true)
    const organ = putNexus(s, "p2", ORGAN, 1) // Lv2
    organ.underCards = [VANILLA]
    put(s, "p2", VANILLA, 1)
    s.players.p2.deck[0] = CASTLE // コスト7＜8 で置かれる
    act(s, "p1", { type: "nextPhase" })
    const me = put(s, "p1", X06, 1)
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    const pending = s.pendingChoice
    assert(pending !== null && (pending.options ?? []).includes("破棄してコストを加算する"), "判定の前に持ち主に払いの確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: "破棄してコストを加算する" })
    assert((organ.underCards?.length ?? 0) === 0, "下のカード1枚が破棄される")
    assert(s.players.p2.trashCards.includes(VANILLA) && s.players.p2.trashCards.includes(CASTLE), "破棄した下のカードと置かれた札はトラッシュにある")
    assert(s.players.p2.field.spirits.length === 1, "コスト7+2＝9でヒットしないので、ヒット効果は出ない")
    takeLifeAndResolve(s, "p2")
}

console.log("=== 5. 069-2 動かない: 下のカードが無ければ聞かない（ヒットする） ===")
{
    const s = game("case5", true)
    const organ = putNexus(s, "p2", ORGAN, 1) // Lv2・下のカードなし
    put(s, "p2", VANILLA, 1)
    s.players.p2.deck[0] = CASTLE // コスト7＜8 でヒットする
    act(s, "p1", { type: "nextPhase" })
    const me = put(s, "p1", X06, 1)
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    const pending = s.pendingChoice
    assert(pending === null || !(pending.options ?? []).includes("破棄してコストを加算する"), "下のカードが無ければ払いは聞かれない")
    assert(s.players.p2.field.spirits.length === 0, "ヒット効果で、残す体（コスト7体分＞1体）から3体（全員）が手札に戻る")
    takeLifeAndResolve(s, "p2")
}

console.log("=== 6. 069-1: 配置時に0〜3枚を選んで下に置く（2枚を選ぶ） ===")
{
    const s = game("case6", true)
    const organ = putNexus(s, "p2", ORGAN, 0)
    resolveAction(s, "p2", organ, ((getCard(ORGAN).effects[0] as unknown as { action: never }).action))
    const pending = s.pendingChoice
    assert(pending !== null && (pending.options ?? []).includes("2枚"), "配置時に枚数（0〜3）を選べる")
    handleAction(s, "p2", { type: "resolveChoice", option: "2枚" })
    assert((organ.underCards?.length ?? 0) === 2, "選んだ2枚がネクサスの下に置かれる")
    assert(s.players.p2.deck.length === 38, "デッキは2枚減る")
}

console.log("=== 7. 069-1 動かない: デッキが0枚なら置けない ===")
{
    const s = game("case7", true)
    const organ = putNexus(s, "p2", ORGAN, 0)
    s.players.p2.deck = []
    resolveAction(s, "p2", organ, ((getCard(ORGAN).effects[0] as unknown as { action: never }).action))
    assert((organ.underCards?.length ?? 0) === 0, "デッキが0枚なら何も置かない")
}

console.log("=== 8. X08-3・X08-4: コスト7を置いてヒット。6枚破棄でライフのコア1個がリザーブへ（Q19182） ===")
{
    const s = game("case8")
    act(s, "p1", { type: "nextPhase" })
    const me = put(s, "p1", X08, 3) // Lv4
    // X08 自身にも【粉砕】が付く（Q19181）ので、アタック時の先にデッキの上から4枚（Lv4と同じ枚数）が破棄される。
    // 置かれる札はその後のデッキの1枚目
    s.players.p2.deck[4] = CASTLE // コスト7＜8 でヒット・5以上なのでクリティカルヒット
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 3, "ライフは5→3（6枚破棄で1個＋アタックで1個）")
    assert(s.players.p2.deck.length === 40 - 4 - 1 - 6, "デッキは【粉砕】4枚・置かれた1枚・ヒット効果の6枚で11枚減る")
}

console.log("=== 9. X08-4 動かない: コスト3ではクリティカルヒットが付かない（6枚破棄でもライフは減らない） ===")
{
    const s = game("case9")
    act(s, "p1", { type: "nextPhase" })
    const me = put(s, "p1", X08, 3) // Lv4
    s.players.p2.deck[4] = ORGAN // コスト3＜8 でヒットするが5未満（先の4枚は【粉砕】で破棄される）
    act(s, "p1", { type: "attack", instanceId: me.instanceId })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 4, "ライフは5→4（アタックの1個だけ）")
    assert(s.players.p2.deck.length === 40 - 4 - 1 - 6, "ヒット効果の6枚破棄はコストに関係なく行う")
}

console.log("=== ネクサスが場を離れると下のカードはトラッシュへ（破壊・手札に戻す） ===")
{
    for (const how of ["destroy", "hand"] as const) {
        const s = createGame(`organ-leave-${how}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
        s.interactiveTargets = false
        const organ = createInstance(ORGAN, 1, 0)
        organ.underCards = [VANILLA, VANILLA]
        s.players.p1.field[fieldZoneOf(organ.cardId)].push(organ)
        s.players.p1.trashCards = []
        if (how === "destroy") destroyNexus(s, "p1", organ.instanceId)
        else returnNexusToHand(s, "p1", organ.instanceId)
        const under = s.players.p1.trashCards.filter((c) => c === VANILLA).length
        assert(s.players.p1.field.nexuses.length === 0 && under === 2, `${how}：下のカード2枚がトラッシュへ（${under}枚）`)
    }
}

console.log("すべてのチェックに合格しました 🎉（part1188）")
