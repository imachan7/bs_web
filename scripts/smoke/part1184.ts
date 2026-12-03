// smoke パート1184（BS25 U12・042/059/060/061/080/X06：F13・F16・F17 の新部品と処理順）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    act,
    declareBlock,
    takeLifeAndResolve,
    runTurnStart,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const PENTAN = "BS25-042"
const YGG = "BS25-059"
const SARATI = "BS25-060"
const CU_SITH = "BS25-061"
const POWER_DOWN = "BS25-080"
const WARDEN = "BS25-X06"
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PENTAN).name === "聖騎士ペンタン" && getCard(PENTAN).cost === 12, "PENTANはコスト12")
    assert(getCard(YGG).name === "アルティメット・イグドラシル" && getCard(YGG).type === "ultimate", "YGGはアルティメット")
    assert(getCard(SARATI).cost === 4 && getCard(CU_SITH).cost === 6, "サラティ4・クー・シー6")
    assert(getCard(POWER_DOWN).name === "パワーダウン" && getCard(POWER_DOWN).type === "magic", "POWER_DOWNはマジック")
    assert(getCard(WARDEN).name === "アルティメット・グラン・ウォーデン" && getCard(WARDEN).cost === 8, "WARDENはコスト8")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F13: 080-1 デッキ破棄で置かれたら手札に戻り破棄が止まる ===")
{
    const s = game("f13a")
    s.players.p2.deck = [POWER_DOWN, ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(s.players.p2.hand.includes(POWER_DOWN), "置かれたパワーダウンは手札に戻る")
    assert(!s.players.p2.trashCards.includes(POWER_DOWN), "トラッシュに残らない")
    assert(s.players.p2.deck.length === 39, "破棄は1枚で止まる（このターンの間デッキは破棄されない）")
}
{
    const s = game("f13b")
    s.players.p2.deck = [VANILLA, VANILLA, POWER_DOWN, ...Array.from({ length: 37 }, () => VANILLA)]
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(s.players.p2.hand.includes(POWER_DOWN), "3枚目に置かれたパワーダウンも手札に戻る")
    assert(s.players.p2.deck.length === 37, "そこで破棄は終わる（Q25297）")
}

console.log("=== 2. 042-1/042-2: ペンタンが置かれたら無償召喚・場にいる間は破棄されない ===")
{
    const s = game("p42a")
    s.players.p2.deck = [PENTAN, ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(
        s.players.p2.field.spirits.some((x) => x.cardId === PENTAN),
        "置かれたペンタンはコストを支払わずに召喚される",
    )
    assert(s.players.p2.deck.length === 39, "破棄は1枚で止まる")
}
{
    const s = game("p42b")
    put(s, "p2", PENTAN, 1)
    const trash0 = s.players.p2.trashCards.length
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 })
    assert(s.players.p2.deck.length === 40, "場のペンタンがいる間、相手の効果でデッキは破棄されない")
    assert(s.players.p2.trashCards.length === trash0, "トラッシュも増えない")
}

console.log("=== 3. F13: 080-1 相手のUトリガーで置かれても手札に戻る ===")
{
    const s = game("f13u")
    const warden = putUlt(s, "p1", WARDEN, 1)
    s.players.p2.deck = [POWER_DOWN, ...Array.from({ length: 39 }, () => VANILLA)]
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: warden.instanceId }) === null, "ウォーデンでアタック")
    assert(s.players.p2.hand.includes(POWER_DOWN), "Uトリガーで置かれたパワーダウンは手札に戻る")
    assert(!s.players.p2.trashCards.includes(POWER_DOWN), "トラッシュに残らない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}

console.log("=== 4. F16: 059-3 相手のスピリットがいない間ブロックされない ===")
{
    const s = game("f16a")
    const ygg = putUlt(s, "p1", YGG, 3) // Lv4
    const oppUlt = putUlt(s, "p2", SARATI, 1) // Lv3
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ygg.instanceId }) === null, "イグドラシルでアタック")
    assert(
        declareBlock(s, "p2", oppUlt.instanceId) !== null,
        "相手のスピリットが0体ならアルティメットでもブロックできない（Q19145）",
    )
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(s.players.p2.life === 4, "ライフは1減る")
}
{
    const s = game("f16b")
    const ygg = putUlt(s, "p1", YGG, 3)
    const oppSpirit = put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [WARDEN, ...Array.from({ length: 39 }, () => VANILLA)] // コスト8≥6 でヒットしない
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: ygg.instanceId }) === null, "イグドラシルでアタック")
    assert(declareBlock(s, "p2", oppSpirit.instanceId) === null, "相手のスピリットが1体いればブロックされる")
}

console.log("=== 5. F17: X06-2/X06-3 ヒットで残す体数とクリティカルの手札戻し ===")
{
    // コスト4を置いてヒット：5体のうち4体を残し1体をデッキの下へ、クリティカルで残った4体から3体を手札へ
    const s = game("f17a")
    const warden = putUlt(s, "p1", WARDEN, 1)
    for (let i = 0; i < 5; i++) put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [SARATI, ...Array.from({ length: 39 }, () => VANILLA)]
    const hand0 = s.players.p2.hand.length
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: warden.instanceId }) === null, "ウォーデンでアタック")
    assert(s.players.p2.field.spirits.length === 1, "4体残して1体がデッキの下へ、その後3体が手札へ（場に1体残る）")
    assert(s.players.p2.hand.length === hand0 + 3, "クリティカルヒットで3体手札に戻る")
    assert(s.players.p2.deck.length === 40 && s.players.p2.deck[39] === VANILLA, "デッキの下に戻された1体はデッキの一番下")
    assert(s.players.p2.trashCards.includes(SARATI), "置かれた札はトラッシュへ")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}
{
    // コスト6を置いてヒット：残す6体≥相手5体なのでデッキの下へは戻さない。クリティカルで3体手札へ
    const s = game("f17b")
    const warden = putUlt(s, "p1", WARDEN, 1)
    for (let i = 0; i < 5; i++) put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [YGG, ...Array.from({ length: 39 }, () => VANILLA)]
    const hand0 = s.players.p2.hand.length
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: warden.instanceId }) === null, "ウォーデンでアタック")
    assert(s.players.p2.field.spirits.length === 2, "コスト≥体数ならデッキの下へ戻さない（クリティカルの3体だけ手札へ）")
    assert(s.players.p2.hand.length === hand0 + 3, "クリティカルヒットで3体手札に戻る")
    assert(s.players.p2.deck.length === 39, "デッキの下に戻った札は無い")
}
{
    // コスト8を置いてヒットしなければ何も起きない
    const s = game("f17c")
    const warden = putUlt(s, "p1", WARDEN, 1)
    for (let i = 0; i < 5; i++) put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [WARDEN, ...Array.from({ length: 39 }, () => VANILLA)]
    const hand0 = s.players.p2.hand.length
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: warden.instanceId }) === null, "ウォーデンでアタック")
    assert(s.players.p2.field.spirits.length === 5, "ヒットしなければ残りのスピリットはそのまま")
    assert(s.players.p2.hand.length === hand0, "手札も増えない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}

console.log("=== 6. 061-2: クー・シーのヒットで低いLvからブロックされない ===")
{
    const s = game("c61")
    const cu = putUlt(s, "p1", CU_SITH, 3) // Lv4
    const lowSpirit = put(s, "p2", VANILLA, 1) // Lv1
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)] // コスト1<6 でヒット
    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: cu.instanceId }) === null, "クー・シーでアタック")
    assert(
        declareBlock(s, "p2", lowSpirit.instanceId) !== null,
        "ヒットしたときLv4より低いLvの相手からはブロックされない",
    )
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}

console.log("すべてのチェックに合格しました 🎉（part1184）")
