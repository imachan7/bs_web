// smoke パート1302（#889 効果の中で使ったマジックも、その解決の後・誘発の前に合体ブレイヴの分離を判定する。
// 2026-12-09 ユーザー決定。docs/design/BRAVE.md）
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import type { GameState, PlayerId } from "./helpers"

const KENGO = "BS20-020" // ケンゴーキジ（コスト2・Lv2=3コア・Lv2のみ【強化】。合体コストは 2+3=5 でゾロの上限内）
const FESKINA = "BS19-077" // フェスキーナ・アームズ（ブレイヴ・コスト3・合体条件を持つ）
const SHADOW = "BS04-014" // シャドウジャグラー（破壊時ドロー1。Lv1・Lv2）
const VAN = "BS01-002" // ロクケラトプス（コスト1・効果なし）
const LAND = "BS03-109" // 極光の大地（自分のスピリットのコアが相手の効果で外れたとき、ボイドからコア1個をリザーブに置く）
const ZORO = "BS18-075" // マーク・オブ・ゾロ（フラッシュ：コスト5以下の相手のスピリットすべてのコア1個をリザーブに置く。対象 all なのでピック不要）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(KENGO).name === "ケンゴーキジ" && getCard(KENGO).cost === 2, "KENGO はケンゴーキジ（コスト2）")
    assert(JSON.stringify(getCard(FESKINA).braveCondition).includes("kyoka"), "FESKINAの合体条件は")
    assert(getCard(SHADOW).name === "シャドウジャグラー", "SHADOW はシャドウジャグラー")
    assert(getCard(LAND).name === "極光の大地", "LAND は極光の大地")
    assert(getCard(ZORO).name === "マーク・オブ・ゾロ", "ZORO はマーク・オブ・ゾロ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = true
    for (const pid of ["p1", "p2"] as const) {
        const p = s.players[pid]
        p.reserve = 20
        p.trashCores = 0
        p.life = 5
        p.burst = null
        p.hand = []
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.trashCards = []
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function combine(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveId: string) {
    const brave = createInstance(braveId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
const holds = (host: ReturnType<typeof createInstance>) => (host.braveRefs ?? []).length

// 分離が A の残りの手（ジャグラーの破壊）・マジックの誘発（大地）・A の誘発（ジャグラーの破壊時ドロー）の
// すべてより先に来る（#889 の決定の順番。A の残りの手より先であることが、直しを戻すと落ちる判定点）
function checkSeparationFirst(s: GameState, label: string) {
    const sepIdx = s.log.findIndex((l) => l.includes("分離させられた"))
    const destroyIdx = s.log.findIndex((l) => l.includes("シャドウジャグラーは破壊された"))
    const landIdx = s.log.findIndex((l) => l.includes("極光の大地：ボイドからコア1個を自分のリザーブに置いた"))
    const drawIdx = s.log.findIndex((l) => l.includes("ユウキは1枚ドローした"))
    assert(sepIdx !== -1 && destroyIdx !== -1 && landIdx !== -1 && drawIdx !== -1, `${label}：分離・破壊・大地・ジャグラーのドローがすべてログにある`)
    assert(sepIdx < destroyIdx, `${label}：分離が A の残りの手（ジャグラーの破壊）より先`)
    assert(sepIdx < landIdx, `${label}：分離がマジックの誘発（大地）より先`)
    assert(sepIdx < drawIdx, `${label}：分離が A の誘発（ジャグラーの破壊時ドロー）より先`)
}

// 同時発揮の順番選択が出たら、大地（マジックの誘発）から解決する答えをする
function answerTriggerOrderLandFirst(s: GameState) {
    const pc = s.pendingChoice
    if (pc?.triggerOrder !== undefined) {
        const landOption = (pc.options ?? []).find((o) => o.includes("極光の大地"))
        assert(landOption !== undefined, "同時発揮の順番選択に大地がある")
        act(s, pc.pid, { type: "resolveChoice", option: landOption! })
    }
}

console.log("=== 1. 効果 A の中でマジックを使い、そのマジックで合体条件が崩れたら、マジックの終わりで分離し、その後でマジックの誘発・A の誘発が解決する（#889） ===")
for (const interactive of [true, false]) {
    const s = game(`nested-${interactive}`)
    s.interactiveTargets = interactive
    const host = put(s, "p1", KENGO, 3) // Lv2 で
    const brave = combine(s, "p1", host, FESKINA)
    const land = createInstance(LAND, s.turn, 0)
    s.players.p1.field.nexuses.push(land)
    put(s, "p2", SHADOW, 1) // 破壊時ドロー1
    const src = put(s, "p2", VAN, 1)
    const reserve0 = s.players.p1.reserve // 20
    const hand0 = s.players.p2.hand.length
    // A（p2 の効果）：ゾロでホストのコアを 1 個外し、その後で自分のジャグラーを破壊する
    const seq = { type: "sequence", actions: [{ type: "useMagicCard", cardId: ZORO, timing: "flash", paidCost: true }, { type: "destroy", count: 1, side: "own", filter: { cost: { min: 3, max: 3 } } }] } as EffectAction
    resolveAction(s, "p2", src, seq)
    if (interactive) {
        // ゾロは対象 all なのでピックは出ず、マジックの終わりで分離の確認が出る
        assert(s.pendingChoice?.braveKeep?.instanceId === brave.instanceId, "対話：マジックの終わりで分離の確認が出る")
        assert(!s.log.some((l) => l.includes("シャドウジャグラーは破壊された")), "対話：分離の確認の前には、A の残りの手（ジャグラーの破壊）はまだ解決していない")
        assert(s.players.p1.reserve === reserve0 + 1, "対話：分離の確認の前には、大地の誘発はまだ解決していない（外れたコアぶんだけ）")
        assert(s.players.p2.hand.length === hand0, "対話：分離の確認の前には、ジャグラーの破壊時ドローもまだ解決していない")
        act(s, "p1", { type: "resolveChoice", option: "残す" })
        answerTriggerOrderLandFirst(s)
    }
    checkSeparationFirst(s, interactive ? "対話" : "非対話")
    // 外れたコア +1、大地 +1、残す支払い -1 で、最終的には +1
    assert(s.players.p1.reserve === reserve0 + 1, `${interactive ? "対話" : "非対話"}：リザーブは外れたコア＋大地−残す支払い`)
    assert(s.players.p2.hand.length === hand0 + 1, `${interactive ? "対話" : "非対話"}：ジャグラーの破壊時ドローで 1 枚ドローした`)
    assert(holds(host) === 0 && s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), `${interactive ? "対話" : "非対話"}：分離してスピリット状態で残る`)
    assert(s.players.p2.trashCards.includes(SHADOW), `${interactive ? "対話" : "非対話"}：ジャグラーはトラッシュへ`)
}

console.log("=== 2. コストを払ってトラッシュのマジックを使う経路（再開フレーム経由）でも、結果は同じ順番になる（#889。経路は今のまま） ===")
for (const interactive of [true, false]) {
    const s = game(`cast-${interactive}`)
    s.interactiveTargets = interactive
    const host = put(s, "p1", KENGO, 3) // Lv2 で
    const brave = combine(s, "p1", host, FESKINA)
    const land = createInstance(LAND, s.turn, 0)
    s.players.p1.field.nexuses.push(land)
    put(s, "p2", SHADOW, 1) // 破壊時ドロー1
    const src = put(s, "p2", VAN, 3) // 余剰コアを置き、対話でコストの支払い確認が出るようにする
    s.players.p2.trashCards = [ZORO]
    const reserve0 = s.players.p1.reserve // 20
    const reserveP2 = s.players.p2.reserve // 20
    const hand0 = s.players.p2.hand.length
    // A（p2 の効果）：トラッシュのゾロをコストを払って使い、その後で自分のジャグラーを破壊する
    const seq = { type: "sequence", actions: [{ type: "moveCards", from: "trash", count: 1, dest: "cast", pay: "cost", pick: { cardType: "magic" } }, { type: "destroy", count: 1, side: "own", filter: { cost: { min: 3, max: 3 } } }] } as EffectAction
    resolveAction(s, "p2", src, seq)
    if (interactive) {
        // まず使うカードの選択が出る
        assert(s.pendingChoice?.kind === "card", "対話：まず使うカードの選択が出る")
        act(s, "p2", { type: "resolveChoice", cardIndex: 0 })
        // 次にコストの支払い確認が出る
        assert(s.pendingChoice?.effectCostPay !== undefined, "対話：次にコストの支払い確認が出る")
        act(s, "p2", { type: "resolveChoice", option: "支払う" })
        // ゾロは対象 all なのでピックは出ず、マジックの終わりで分離の確認が出る
        assert(s.pendingChoice?.braveKeep?.instanceId === brave.instanceId, "対話：マジックの終わりで分離の確認が出る")
        assert(!s.log.some((l) => l.includes("シャドウジャグラーは破壊された")), "対話：分離の確認の前には、A の残りの手（ジャグラーの破壊）はまだ解決していない")
        assert(s.players.p1.reserve === reserve0 + 1, "対話：分離の確認の前には、大地の誘発はまだ解決していない（外れたコアぶんだけ）")
        assert(s.players.p2.hand.length === hand0, "対話：分離の確認の前には、ジャグラーの破壊時ドローもまだ解決していない")
        act(s, "p1", { type: "resolveChoice", option: "残す" })
        answerTriggerOrderLandFirst(s)
    }
    checkSeparationFirst(s, interactive ? "対話" : "非対話")
    assert(s.log.some((l) => l.includes("マーク・オブ・ゾロ") && l.includes("コスト") && l.includes("支払った")), `${interactive ? "対話" : "非対話"}：ゾロのコストを払った`)
    assert(s.players.p2.reserve < reserveP2, `${interactive ? "対話" : "非対話"}：コストぶんリザーブが減った`)
    // 外れたコア +1、大地 +1、残す支払い -1 で、最終的には +1
    assert(s.players.p1.reserve === reserve0 + 1, `${interactive ? "対話" : "非対話"}：リザーブは外れたコア＋大地−残す支払い`)
    assert(s.players.p2.hand.length === hand0 + 1, `${interactive ? "対話" : "非対話"}：ジャグラーの破壊時ドローで 1 枚ドローした`)
    assert(holds(host) === 0 && s.players.p1.field.spirits.some((x) => x.instanceId === brave.instanceId), `${interactive ? "対話" : "非対話"}：分離してスピリット状態で残る`)
    assert(s.players.p2.trashCards.includes(SHADOW), `${interactive ? "対話" : "非対話"}：ジャグラーはトラッシュへ`)
}

console.log("すべてのチェックに合格しました 🎉（part1302）")
