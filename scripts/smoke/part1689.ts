// smoke パート1689（BSC28 u01：F1 draw.from:"bottom"・F2 immuneToEffects.sourceTeam・F3 symbolAddGrant.uniqueByName）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules"

const RAY_OVER = "BSC28-001" // ［学園制服］レイ・オーバ（黄・スピリット・コスト4・シャイニーハーツ）
const PHONNINA = "BSC28-013" // ［学園制服］フォンニーナ（黄・スピリット・コスト5・アブソリューツ）
const MARIMO = "BSC28-019" // ［応援大使］マリモ・イーディス（黄・スピリット・コスト9・アブソリューツ）
const CATHY = "BSC28-024" // ［学園制服］キャシー・レイム（黄・スピリット・コスト8・トワイライトゴシック）
const TWILIGHT = "BSC28-023" // ［学園制服］ジャンヌ・ドラニエス（黄・スピリット・トワイライトゴシック）
const SONG_MAGIC = "BSC18-042" // ヒーリングメロディ（黄・マジック・【タイプ：歌】）
const NO_DRAW = "BS08-047" // 豚人チョウハッカイ（青・スピリット・ドローステップ以外でドローできない）
const RED_MAGIC = "BS01-118" // コールオブロスト（赤・マジック）
const TOP_CARD = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BOTTOM_CARD = "BS01-003" // ドラグノ偵察兵（赤・コスト1）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RAY_OVER).name === "［学園制服］レイ・オーバ" && getCard(RAY_OVER).type === "spirit", "BSC28-001はレイ・オーバ")
    assert(getCard(PHONNINA).name === "［学園制服］フォンニーナ" && getCard(PHONNINA).type === "spirit", "BSC28-013はフォンニーナ")
    assert(getCard(MARIMO).name === "［応援大使］マリモ・イーディス" && getCard(MARIMO).type === "spirit", "BSC28-019はマリモ・イーディス")
    assert(getCard(CATHY).name === "［学園制服］キャシー・レイム" && getCard(CATHY).type === "spirit", "BSC28-024はキャシー・レイム")
    assert(getCard(TWILIGHT).team?.includes("トワイライトゴシック") === true, "BSC28-023はトワイライトゴシック")
    assert(getCard(SONG_MAGIC).typeTags?.includes("歌") === true, "BSC18-042は【歌】マジック")
    assert(getCard(NO_DRAW).type === "spirit", "BS08-047はドロー禁止スピリット")
    assert(getCard(RED_MAGIC).type === "magic", "BS01-118はマジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "yellow" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = [TOP_CARD, TOP_CARD, TOP_CARD, BOTTOM_CARD]
    s.players.p2.deck = [TOP_CARD, TOP_CARD, TOP_CARD, BOTTOM_CARD]
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F1 draw.from:'bottom'（BSC28-001 召喚時）：動く ===")
{
    const s = game("f1-001-work")
    s.players.p1.hand = [RAY_OVER]
    const deckBefore = [...s.players.p1.deck]
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === BOTTOM_CARD, `デッキ一番下のカードを引いた（hand=${s.players.p1.hand.join(",")}）`)
    assert(s.players.p1.deck.length === deckBefore.length - 1 && s.players.p1.deck[0] === TOP_CARD, "デッキ上のカードは動いていない")
}

console.log("=== 2. F1 draw.from:'bottom'（BSC28-001 召喚時）：動かない（ドロー禁止中） ===")
{
    const s = game("f1-001-blocked")
    putSpirit(s, "p2", NO_DRAW, 1)
    s.players.p1.hand = [RAY_OVER]
    const deckLenBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(s.players.p1.hand.length === 0, "ドロー禁止中はデッキの下からも引けない")
    assert(s.players.p1.deck.length === deckLenBefore && s.players.p1.deck[deckLenBefore - 1] === BOTTOM_CARD, "デッキ一番下のカードがそのまま残っている")
}

console.log("=== 3. F1 draw.from:'bottom'（BSC28-013 アタック時）：動く／動かない ===")
{
    const s = game("f1-013-work")
    const p = putSpirit(s, "p1", PHONNINA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: p.instanceId })
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === BOTTOM_CARD, "フォンニーナのアタック時にデッキ一番下を引いた")
    assert(s.players.p1.deck[0] === TOP_CARD && s.players.p1.deck.length === 3, "デッキ上は動いていない")

    const s2 = game("f1-013-blocked")
    putSpirit(s2, "p2", NO_DRAW, 1)
    const p2 = putSpirit(s2, "p1", PHONNINA, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: p2.instanceId })
    assert(s2.players.p1.hand.length === 0 && s2.players.p1.deck.length === 4, "ドロー禁止中はアタック時のボトムドローも引けない")
}

console.log("=== 4. F2 immuneToEffects.sourceTeam（BSC28-019 Lv3）：動く（トワイライトゴシック相手スピリットの効果を受けない） ===")
{
    const s = game("f2-019-work")
    const marimo = putSpirit(s, "p1", MARIMO, 3) // Lv3
    const oppTwilight = putSpirit(s, "p2", TWILIGHT, 1)
    resolveAction(s, "p2", oppTwilight, { type: "destroy", count: 1 }, undefined, undefined, "spirit", undefined, undefined, oppTwilight.cardId, undefined, undefined, oppTwilight.instanceId)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === marimo.instanceId), "【トワイライトゴシック】相手スピリットの破壊効果を受けない")
    resolveAction(s, "p2", oppTwilight, { type: "return", to: "hand", count: 1 }, undefined, undefined, "spirit", undefined, undefined, oppTwilight.cardId, undefined, undefined, oppTwilight.instanceId)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === marimo.instanceId), "【トワイライトゴシック】相手スピリットのバウンス効果を受けない")
}

console.log("=== 5. F2 immuneToEffects.sourceTeam（BSC28-019）：動かない（他チーム相手スピリット・相手マジック・Lv2以下） ===")
{
    // 他チーム（シャイニーハーツ）相手スピリットの効果は受ける
    const s1 = game("f2-019-other-team")
    const marimo1 = putSpirit(s1, "p1", MARIMO, 3) // Lv3
    const oppShiny = putSpirit(s1, "p2", RAY_OVER, 1)
    resolveAction(s1, "p2", oppShiny, { type: "destroy", count: 1 }, undefined, undefined, "spirit", undefined, undefined, oppShiny.cardId, undefined, undefined, oppShiny.instanceId)
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === marimo1.instanceId), "【シャイニーハーツ】相手スピリットの破壊効果は受ける")

    // 相手マジックの効果は受ける
    const s2 = game("f2-019-magic")
    const marimo2 = putSpirit(s2, "p1", MARIMO, 3) // Lv3
    resolveAction(s2, "p2", null, { type: "destroy", count: 1 }, undefined, undefined, "magic", undefined, undefined, RED_MAGIC)
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === marimo2.instanceId), "相手マジックの破壊効果は受ける")

    // Lv2以下では【トワイライトゴシック】相手スピリットの効果も受ける
    const s3 = game("f2-019-lv2")
    const marimo3 = putSpirit(s3, "p1", MARIMO, 2) // Lv2
    const oppTwilight3 = putSpirit(s3, "p2", TWILIGHT, 1)
    resolveAction(s3, "p2", oppTwilight3, { type: "destroy", count: 1 }, undefined, undefined, "spirit", undefined, undefined, oppTwilight3.cardId, undefined, undefined, oppTwilight3.instanceId)
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === marimo3.instanceId), "Lv2では【トワイライトゴシック】相手スピリットの破壊効果を受ける")
}

console.log("=== 6. F3 symbolAddGrant.uniqueByName（BSC28-024 Lv2）：動く／動かない ===")
{
    const s = game("f3-024")
    const cathy1 = putSpirit(s, "p1", CATHY, 4) // Lv2（4コア）
    const allyTwilight = putSpirit(s, "p1", TWILIGHT, 1)
    const allyShiny = putSpirit(s, "p1", RAY_OVER, 1)
    // フィールドに【歌】マジックを2枚置く
    s.players.p1.field.magics.push(createInstance(SONG_MAGIC, s.turn, 0))
    s.players.p1.field.magics.push(createInstance(SONG_MAGIC, s.turn, 0))
    refreshLevelAsOverrides(s)

    // メインステップでは増えない
    assert(instanceSymbolCount(cathy1) === 1 && instanceSymbolCount(allyTwilight) === 1, "メインステップではシンボルは増えない（1のまま）")

    // 自分のアタックステップへ
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "前提：自分のアタックステップ")
    assert(instanceSymbolCount(cathy1) === 3, `【歌】2枚＋キャシー1体で自身は1+2=3シンボル（実測=${instanceSymbolCount(cathy1)}）`)
    assert(instanceSymbolCount(allyTwilight) === 3, `【歌】2枚＋キャシー1体で味方トワイライトゴシックも1+2=3シンボル（実測=${instanceSymbolCount(allyTwilight)}）`)
    assert(instanceSymbolCount(allyShiny) === 1, "【トワイライトゴシック】を持たないスピリットは1のまま")

    // キャシー・レイムを2体目（Lv2）並べても重複せず+2のまま（+4にならない）
    const cathy2 = putSpirit(s, "p1", CATHY, 4)
    assert(instanceSymbolCount(cathy1) === 3 && instanceSymbolCount(cathy2) === 3 && instanceSymbolCount(allyTwilight) === 3, `キャシー2体でも重複せず3のまま（実測=${instanceSymbolCount(cathy1)},${instanceSymbolCount(cathy2)},${instanceSymbolCount(allyTwilight)}）`)

    // 相手のアタックステップでは増えない
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(cathy1) === 1 && instanceSymbolCount(allyTwilight) === 1, "相手のアタックステップではシンボルは増えない（1のまま）")
}

console.log("すべてのチェックに合格しました 🎉（part1689）")
