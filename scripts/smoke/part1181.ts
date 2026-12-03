// smoke パート1181（BS25 U08 紫：013-2・054-2・055-3・074-1。新しく足した部品の節）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FOKAROORU = "BS25-013" // 冥侯爵フォカロール（紫・コスト4・スピリット）
const BAKURUSU = "BS25-054" // アルティメット・バクルス（紫・コスト5・アルティメット）
const BERITO = "BS25-055" // アルティメット・ベリト（紫・コスト6・アルティメット）
const CREMATION = "BS25-074" // ブレイヴクリメイション（紫・コスト4・マジック）
const BELZEBIT = "BS25-X04" // アルティメット・ベルゼビート（紫・コスト8・アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ASHTARU = "BS07-010" // アシュタル（紫・コスト1・バニラ）
const BARI = "BS10-063" // 飛槍獣バリ・スター（ブレイヴ・コスト5）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FOKAROORU).name === "冥侯爵フォカロール" && getCard(FOKAROORU).type === "spirit", "FOKAROORUはフォカロール")
    assert(getCard(BAKURUSU).type === "ultimate" && getCard(BAKURUSU).cost === 5, "BAKURUSUはコスト5のアルティメット")
    assert(getCard(BERITO).type === "ultimate" && getCard(BERITO).cost === 6, "BERITOはコスト6のアルティメット")
    assert(getCard(CREMATION).type === "magic", "CREMATIONはマジック")
    assert(getCard(BELZEBIT).type === "ultimate" && getCard(BELZEBIT).cost === 8, "BELZEBITはコスト8のアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ASHTARU).colors.includes("purple") && getCard(ASHTARU).cost === 1 && getCard(ASHTARU).effects.length === 0, "ASHTARUは紫コスト1のバニラ")
    assert(getCard(BARI).type === "brave", "BARIはブレイヴ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "purple" })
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
    const card = getCard(cardId)
    if (card.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 013-2: ベルゼビートのUトリガーヒットでトラッシュの紫スピリット2枚まで召喚 ===")
{
    const s = game("u08-013-hit")
    put(s, "p1", FOKAROORU, 3) // Lv2
    const ult = put(s, "p1", BELZEBIT, 1) // Lv3
    s.players.p1.trashCards.push(ASHTARU, ASHTARU)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    const summoned = s.players.p1.field.spirits.filter((x) => x.cardId === ASHTARU).length
    assert(summoned === 2, `アシュタルが2体召喚される（実際: ${summoned}）`)
    assert(!s.players.p1.trashCards.includes(ASHTARU), "トラッシュのアシュタルは消えている")
}

console.log("=== 2. 013-2 動かない: フォカロールがLv1なら1枚だけ ===")
{
    const s = game("u08-013-lv1")
    put(s, "p1", FOKAROORU, 1) // Lv1
    const ult = put(s, "p1", BELZEBIT, 1)
    s.players.p1.trashCards.push(ASHTARU, ASHTARU)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    const summoned = s.players.p1.field.spirits.filter((x) => x.cardId === ASHTARU).length
    assert(summoned === 1, `Lv1では1体だけ（実際: ${summoned}）`)
}

console.log("=== 3. 054-2: 相手のデッキ破棄でアルティメットカードが破棄されたら相手のライフのコア1個をリザーブへ ===")
{
    const s = game("u08-054-mill")
    put(s, "p1", BAKURUSU, 1) // Lv3
    const foe = put(s, "p2", VANILLA, 1)
    s.players.p1.deck = [BAKURUSU, VANILLA, VANILLA, ...Array.from({ length: 37 }, () => VANILLA)]
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    resolveAction(s, "p2", foe, { type: "discard", from: "deck", side: "opponent", count: 3 })
    assert(s.players.p2.life === lifeBefore - 1, `相手のライフが1減る（${lifeBefore} → ${s.players.p2.life}）`)
    assert(s.players.p2.reserve === reserveBefore + 1, "相手のリザーブが1増える")
}

console.log("=== 4. 054-2 動かない: 破棄されたカードにアルティメットが無ければ誘発しない ===")
{
    const s = game("u08-054-noult")
    put(s, "p1", BAKURUSU, 1)
    const foe = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    resolveAction(s, "p2", foe, { type: "discard", from: "deck", side: "opponent", count: 3 })
    assert(s.players.p2.life === lifeBefore, `ライフは減らない（${lifeBefore} → ${s.players.p2.life}）`)
}

console.log("=== 5. 055-3: 破壊時のUトリガーヒットで疲労状態の相手を破壊して手札に戻る ===")
{
    const s = game("u08-055-return")
    const ult = put(s, "p1", BERITO, 2) // Lv4
    const foe = put(s, "p2", VANILLA, 1)
    foe.isRested = true
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", ult.instanceId)
    assert(s.players.p1.hand.includes(BERITO), "ベリトは手札に戻る")
    assert(s.players.p1.hand.length === handBefore + 1, "手札が1枚増える")
    assert(!s.players.p1.trashCards.includes(BERITO), "ベリトはトラッシュに置かれない")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "疲労状態の相手は破壊されている")
}

console.log("=== 6. 055-3 動かない: 疲労状態の相手がいなければ破壊される ===")
{
    const s = game("u08-055-stay")
    const ult = put(s, "p1", BERITO, 2)
    put(s, "p2", VANILLA, 1) // 回復状態
    const handBefore = s.players.p1.hand.length
    destroySpirit(s, "p1", ult.instanceId)
    assert(s.players.p1.trashCards.includes(BERITO), "ベリトはトラッシュに置かれる")
    assert(s.players.p1.hand.length === handBefore, "手札は増えない")
}

console.log("=== 7. 074-1: 合体スピリットを破壊しブレイヴが残ったら2枚ドロー ===")
{
    const s = game("u08-074-keep")
    const host = put(s, "p2", VANILLA, 1)
    const brave = createInstance(BARI, s.turn, 1)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    host.isRested = true
    s.players.p2.field.combinedBraves.push(brave)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { rested: true, combined: true }, ifBraveRemained: { type: "draw", count: 2 } })
    assert(s.players.p1.hand.length === handBefore + 2, `2枚ドロー（${handBefore} → ${s.players.p1.hand.length}）`)
    assert(s.players.p2.trashCards.includes(VANILLA), "合体元はトラッシュへ")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === brave.instanceId), "ブレイヴはスピリット状態で残る")
}

console.log("=== 8. 074-1 動かない: ブレイヴを残さなかったらドローしない ===")
{
    const s = game("u08-074-decline", true)
    const host = put(s, "p2", VANILLA, 1)
    const brave = createInstance(BARI, s.turn, 1)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    host.isRested = true
    s.players.p2.field.combinedBraves.push(brave)
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "destroy", count: 1, filter: { rested: true, combined: true }, ifBraveRemained: { type: "draw", count: 2 } })
    // 破壊対象の選択（候補1体）
    assert(s.pendingChoice !== undefined, "破壊対象の選択で止まる")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId })
    // ブレイヴを残すかの確認（相手）。空の resolveChoice ＝「残さない」
    assert(s.pendingChoice !== undefined, "ブレイヴを残すかの確認で止まる")
    handleAction(s, "p2", { type: "resolveChoice" })
    assert(s.players.p1.hand.length === handBefore, `ドローしない（${handBefore} → ${s.players.p1.hand.length}）`)
    assert(s.players.p2.trashCards.includes(BARI), "ブレイヴもトラッシュへ")
}

console.log("すべてのチェックに合格しました 🎉（part1181）")
