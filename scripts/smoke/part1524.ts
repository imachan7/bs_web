// smoke パート1524（BSC20_24 u29：F40 moveCards dest:"fieldMagic" と BSC23-017 の zones＋anyZone コスト置換）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { zoneCardCostAs } from "../../shared/cost"
import type { CardData } from "../../server/src/type"

const RIZE_ARMOR = "BSC23-017" // ［鉄壁女王］リゼ・クロムウェル（黄・スピリット・コスト12）
const SEINA = "BSC23-018" // ［黒き女王］セイナ・リューミン（黄・スピリット・コスト3・トワイライトゴシック）
const MUDU = "BSC23-022" // ムドゥーニャ（黄・スピリット・コスト3・トワイライトゴシック）
const SONG1 = "BSC18-042" // ヒーリングメロディ（黄・マジック・【歌】）
const SONG2 = "BSC18-043" // いたずらエンジェル（黄・マジック・【歌】）
const NON_SONG = "BS01-144" // サイレントウォール（白・マジック・【歌】なし）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const TEST_RIZE = "ZTEST1524-RIZE" // テスト専用：カード名「リゼ・クロムウェル」（未実装 BSC23-X02 の代役）

CARD_DB.set(TEST_RIZE, {
    cardId: TEST_RIZE,
    name: "リゼ・クロムウェル",
    type: "spirit",
    colors: ["yellow"],
    cost: 4,
    reduction: [],
    family: ["詩姫", "私服"],
    levels: [{ level: 1, cores: 1, bp: 3000 }],
    symbol: [],
    flash: false,
    rarity: "",
    limited: false,
    effect: "",
    effects: [],
} satisfies CardData)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RIZE_ARMOR).name === "［鉄壁女王］リゼ・クロムウェル" && getCard(RIZE_ARMOR).cost === 12, "BSC23-017はコスト12")
    assert(getCard(SEINA).name === "［黒き女王］セイナ・リューミン" && getCard(SEINA).type === "spirit", "BSC23-018はセイナ")
    assert(getCard(MUDU).name === "ムドゥーニャ" && getCard(MUDU).type === "spirit", "BSC23-022はムドゥーニャ")
    assert(getCard(SONG1).type === "magic" && getCard(SONG1).typeTags?.includes("歌") === true, "SONG1は【歌】マジック")
    assert(getCard(SONG2).type === "magic" && getCard(SONG2).typeTags?.includes("歌") === true, "SONG2は【歌】マジック")
    assert(getCard(NON_SONG).type === "magic" && !getCard(NON_SONG).typeTags?.includes("歌"), "NON_SONGは【歌】でないマジック")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 20 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 20 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function toAttackFlash(s: GameState): void {
    const attacker = put(s, "p1", VANILLA, 1)
    const e1 = handleAction(s, "p1", { type: "nextPhase" })
    const e2 = handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const e3 = handleAction(s, "p2", { type: "pass" })
    assert(e1 === null && e2 === null && e3 === null, `アタック中フラッシュへ遷移できる（${e1}/${e2}/${e3}）`)
}

console.log("=== 1. F40 動く場面：BSC23-018 フラッシュで【歌】をフィールドに置いて BP+3000（非対話） ===")
{
    const s = game("f40-seina-auto")
    const seina = put(s, "p1", SEINA, 1)
    s.players.p1.hand = [SONG1]
    toAttackFlash(s)

    const baseBp = effectiveBp(s, "p1", seina)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: seina.instanceId, effectId: "BSC23-018-e1" })
    assert(err === null, `BSC23-018-e1 が成功する（err=${err}）`)
    assert(s.players.p1.hand.length === 0, "手札の【歌】マジックが消費される")
    assert(s.players.p1.field.magics.length === 1 && s.players.p1.field.magics[0]?.cardId === SONG1, "【歌】マジックが field.magics に置かれる")
    assert(effectiveBp(s, "p1", seina) === baseBp + 3000, "トワイライトゴシック1体が BP+3000 される")
}

console.log("=== 2. F40 動く場面（対話あり）：手札に【歌】2枚で選択待ち→2枚目を選んで再開 ===")
{
    const s = game("f40-seina-interactive", true)
    const seina = put(s, "p1", SEINA, 1)
    s.players.p1.hand = [SONG1, SONG2]
    toAttackFlash(s)

    const baseBp = effectiveBp(s, "p1", seina)
    const err1 = handleAction(s, "p1", { type: "activateAbility", instanceId: seina.instanceId, effectId: "BSC23-018-e1" })
    assert(err1 === null, `対話起動が通る（err=${err1}）`)
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.cardZone === "hand", "手札の【歌】選択で中断する")
    assert(s.pendingChoice?.cardIndices?.length === 2, "候補は手札の【歌】2枚")

    const err2 = handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 })
    assert(err2 === null, `選択の再開が通る（err=${err2}）`)
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p1.field.magics.length === 1 && s.players.p1.field.magics[0]?.cardId === SONG2, "選んだ2枚目が field.magics に置かれる")
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === SONG1, "選ばれなかった1枚目は手札に残る")
    assert(effectiveBp(s, "p1", seina) === baseBp + 3000, "再開後に BP+3000 が解決する")
}

console.log("=== 3. F40 動く場面：BSC23-022 召喚時に【歌】を置いて1枚ドロー ===")
{
    const s = game("f40-mudu-summon")
    s.players.p1.hand = [MUDU, SONG1]
    const deckBefore = s.players.p1.deck.length

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, level: 1 })
    assert(err === null, `BSC23-022 の召喚が通る（err=${err}）`)
    assert(s.players.p1.field.magics.length === 1 && s.players.p1.field.magics[0]?.cardId === SONG1, "召喚時に【歌】が field.magics に置かれる")
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.hand.length === 1, "1枚ドローしている")
}

console.log("=== 4. F40 動かない場面：【歌】でないマジックのみでは使えない／置かれたマジックは使用できない ===")
{
    const s = game("f40-negative")
    const seina = put(s, "p1", SEINA, 1)
    s.players.p1.hand = [NON_SONG]
    toAttackFlash(s)

    const baseBp = effectiveBp(s, "p1", seina)
    handleAction(s, "p1", { type: "activateAbility", instanceId: seina.instanceId, effectId: "BSC23-018-e1" })
    assert(s.players.p1.field.magics.length === 0, "【歌】でないマジックはフィールドに置けない")
    assert(s.players.p1.hand.length === 1, "手札の非【歌】マジックは残る")
    assert(effectiveBp(s, "p1", seina) === baseBp, "コスト不成立のため BP+3000 も起きない")

    // フィールドに置かれた【歌】マジックは手札に無く、castMagic で効果を発揮できない
    s.players.p1.hand = [SONG1]
    handleAction(s, "p1", { type: "activateAbility", instanceId: seina.instanceId, effectId: "BSC23-018-e1" })
    assert(s.players.p1.field.magics.length === 1 && s.players.p1.hand.length === 0, "SONG1 がフィールドに置かれた")
    const castErr = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr !== null, "フィールドに置かれた【歌】マジックはマジックとして使用できない")
}

console.log("=== 5. BSC23-017（zones＋anyZone 小修正）：リゼ・クロムウェルがいる間は手札・トラッシュ・デッキ・手元ともコスト8 ===")
{
    const s = game("rize-cost-8")
    put(s, "p1", TEST_RIZE, 1) // シンボル0なので軽減なし
    const card = getCard(RIZE_ARMOR)

    assert(zoneCardCostAs(s, "p1", card, "hand") === 8, "手札にある間はコスト8として扱う（規則147）")
    assert(zoneCardCostAs(s, "p1", card, "trash") === 8, "トラッシュにある間はコスト8として扱う（規則147）")
    assert(effectiveCost(s, "p1", card, false, [], false, false, false, "deck") === 8, "デッキから召喚するときコスト8")
    assert(effectiveCost(s, "p1", card, false, [], false, false) === 8, "手元など他ゾーン（zone='other'）から召喚するときもコスト8")

    // 実際に手元から召喚して、支払うコストが 8（＋維持コア1＝計9）であることを確かめる
    s.players.p1.tegamoto = [RIZE_ARMOR]
    s.players.p1.reserve = 9
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, level: 1 })
    assert(err === null, `手元からコスト8で召喚できる（err=${err}）`)
    assert(s.players.p1.reserve === 0, "コスト8＋維持コア1＝9消費（元のコスト12では払えない）")
}

console.log("=== 6. BSC23-017 動かない場面：リゼ・クロムウェル不在／自身のみではコスト12のまま ===")
{
    const s = game("rize-cost-12")
    const card = getCard(RIZE_ARMOR)
    assert(zoneCardCostAs(s, "p1", card, "hand") === undefined, "不在時は手札のコスト置換なし")
    assert(effectiveCost(s, "p1", card, false, [], false, false) === 12, "不在時は手元からの召喚もコスト12")

    // ［鉄壁女王］リゼ・クロムウェル自身が場にいても完全一致でないため2枚目のコストは下がらない（Q11808）
    put(s, "p1", RIZE_ARMOR, 1)
    assert(zoneCardCostAs(s, "p1", card, "hand") === undefined, "［鉄壁女王］自身では手札のコスト8にならない（Q11808）")
    assert(effectiveCost(s, "p1", card, false, [], false, false) === 11, "［鉄壁女王］自身ではコスト12のまま（黄軽減1で11。コスト8なら7になる）")
}

console.log("すべてのチェックに合格しました 🎉（part1524）")
