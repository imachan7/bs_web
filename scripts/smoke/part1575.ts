// smoke パート1575（BS39-X02 巳の十二神皇ティアマドー：【封印】・【封印時】【神撃】lifeCoreToVoid。STAGE4_KEYWORDS.md）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { spiritHasLabeledKeyword } from "../../shared/rules/keywordState"

const TARGET = "BS39-X02" // 巳の十二神皇ティアマドー（紫・スピリット・コスト8・系統：神皇/妖蛇）
const SHINOU = "BS38-X05" // 子の十二神皇マウチュー（黄・スピリット・コスト2・系統：神皇）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TARGET).name === "巳の十二神皇ティアマドー" && getCard(TARGET).type === "spirit", "TARGETは巳の十二神皇ティアマドー")
    assert(getCard(SHINOU).name === "子の十二神皇マウチュー" && getCard(SHINOU).type === "spirit", "SHINOUは子の十二神皇マウチュー")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function placeSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    inst.soulCoreOn = true
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
}

function sealOwnLife(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "life" }
}

function closeFlash(s: GameState): void {
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "攻撃フラッシュパス")
}

function settleCores(s: GameState): void {
    for (let i = 0; i < 10 && s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("置くコアの数"); i++) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options![0]! }) === null, "置くコアは最小で答える")
    }
}

console.log("=== 1. ラベルキーワード（【封印】【神撃】【神軍】）の確認 ===")
{
    const s = game("label")
    const me = put(s, "p1", TARGET, 1)
    assert(spiritHasLabeledKeyword(s, "p1", me, "fuuin"), "【封印】ラベルを持つ")
    assert(spiritHasLabeledKeyword(s, "p1", me, "shingeki"), "【神撃】ラベルを持つ")
    assert(!spiritHasLabeledKeyword(s, "p1", me, "shingun"), "Lv1では【神軍】ラベルを持たない")
    me.cores = 2
    refreshLevelAsOverrides(s)
    assert(spiritHasLabeledKeyword(s, "p1", me, "shingun"), "Lv2で【神軍】ラベルを持つ")
    assert(spiritHasKeyword(s, "p1", me, "fuuin") === false || spiritHasLabeledKeyword(s, "p1", me, "fuuin"), "ラベル判定で【封印】が取れる")
}

console.log("=== 2. ①【封印】アタック時：自身のソウルコアをライフへ（実行／対話で断る） ===")
{
    const s = game("fuuin-exec")
    const me = put(s, "p1", TARGET, 2)
    placeSoulOn(s, "p1", me)
    const lifeBefore = s.players.p1.life

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "ティアマドーでアタック")
    assert(s.players.p1.soulCore?.zone === "life", "ソウルコアがライフへ移る")
    assert(s.players.p1.life === lifeBefore + 1, "ライフが1増える")
    assert(me.cores === 1, "ティアマドーのコアが1減る")
}
{
    const s = game("fuuin-decline", true)
    const me = put(s, "p1", TARGET, 2)
    placeSoulOn(s, "p1", me)
    const lifeBefore = s.players.p1.life

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "ティアマドーでアタック（対話）")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "【封印】の確認待ちが出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "【封印】しない" }) === null, "【封印】を断る")
    assert(s.players.p1.soulCore?.zone === "instance", "断ったのでソウルコアは動かない")
    assert(s.players.p1.life === lifeBefore, "ライフは増えない")
}

console.log("=== 3. ②【封印時】【神撃】成立：神皇アタックをブロックすると相手ライフ1個がボイドへ ===")
{
    const s = game("shingeki-ok")
    sealOwnLife(s, "p1")
    put(s, "p1", TARGET, 1)
    const ally = put(s, "p1", SHINOU, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    const oppLifeBefore = s.players.p2.life
    const oppReserveBefore = s.players.p2.reserve

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "神皇スピリットでアタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ライフを払ってブロックできる")
    assert(s.players.p2.life === oppLifeBefore - 1, "相手のライフが1減る")
    assert(s.players.p2.reserve === oppReserveBefore, "ボイドへ置かれるためリザーブは増えない")
}
{
    // 対話あり＋相手ライフにソウルコアと通常コアの両方がある場合：ソウルコアはボイドに置けないため選択待ちにならず通常コアがボイドへ（Q991）
    const s = game("shingeki-interactive-soul", true)
    sealOwnLife(s, "p1")
    put(s, "p1", TARGET, 1)
    const ally = put(s, "p1", SHINOU, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.life = 3
    s.players.p2.soulCore = { zone: "life" }
    const oppReserveBefore = s.players.p2.reserve

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "神皇スピリットでアタック（対話）")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "通常コアをボイドへ置いてブロックできる")
    assert(s.pendingChoice === null, "ソウルコア選択待ちは出ない（Q991）")
    assert(s.players.p2.life === 2 && s.players.p2.soulCore?.zone === "life", "通常コアのみ減りソウルコアはライフに残る")
    assert(s.players.p2.reserve === oppReserveBefore, "リザーブは増えない")
}

console.log("=== 4. ②【封印時】【神撃】払えない場面（通常ライフ0＝ソウルコアのみではブロック不可） ===")
{
    const s = game("shingeki-soul-only")
    sealOwnLife(s, "p1")
    put(s, "p1", TARGET, 1)
    const ally = put(s, "p1", SHINOU, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    // p2 のライフを1個（ソウルコアのみ）にする：ボイドに置けない（Q991）
    s.players.p2.life = 1
    s.players.p2.soulCore = { zone: "life" }

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "神皇スピリットでアタック")
    closeFlash(s)
    const err = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(err !== null && err.includes("ライフ"), `通常コアが無いためブロックできない: ${err}`)
    assert(s.players.p2.life === 1, "ライフは減っていない")
}

console.log("=== 5. ②【封印時】【神撃】通常ライフ1個を払い切ると敗北 ===")
{
    const s = game("shingeki-zero-lose")
    sealOwnLife(s, "p1")
    put(s, "p1", TARGET, 1)
    const ally = put(s, "p1", SHINOU, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    s.players.p2.life = 1
    s.players.p2.soulCore = { zone: "reserve" }

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "神皇スピリットでアタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "残り1ライフを払ってブロック宣言")
    assert(s.players.p2.life === 0, "ライフが0になる")
    assert(s.winner === "p1", "ライフ0になりp1の勝利")
}

console.log("=== 6. ②【封印時】【神撃】不成立（条件外し：未封印／非神皇） ===")
{
    const s = game("shingeki-not-sealed")
    // 未封印（ソウルコアはリザーブ）
    s.players.p1.soulCore = { zone: "reserve" }
    put(s, "p1", TARGET, 1)
    const ally = put(s, "p1", SHINOU, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    const oppLifeBefore = s.players.p2.life

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ally.instanceId }) === null, "未封印で神皇アタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "普通にブロックできる")
    assert(s.players.p2.life === oppLifeBefore, "未封印なのでライフは減らない")
}
{
    const s = game("shingeki-non-shinou")
    sealOwnLife(s, "p1")
    put(s, "p1", TARGET, 1)
    const nonShinou = put(s, "p1", VANILLA, 1)
    const blocker = put(s, "p2", VANILLA, 1)
    const oppLifeBefore = s.players.p2.life

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: nonShinou.instanceId }) === null, "非神皇でアタック")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "普通にブロックできる")
    assert(s.players.p2.life === oppLifeBefore, "非神皇なのでライフは減らない")
}

console.log("=== 7. ③【封印時】Lv2-3【神軍】成立：手札とトラッシュから神皇1枚ずつ同時召喚 ===")
{
    const s = game("shingun-both")
    sealOwnLife(s, "p1")
    const me = put(s, "p1", TARGET, 2)
    s.players.p1.hand = [SHINOU, VANILLA]
    s.players.p1.trashCards = [SHINOU, VANILLA]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "Lv2ティアマドーでアタック")
    const summonedShinou = s.players.p1.field.spirits.filter((sp) => sp.cardId === SHINOU)
    assert(summonedShinou.length === 2, `手札とトラッシュから神皇2体が召喚される（実際: ${summonedShinou.length}）`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === VANILLA, "手札の非神皇だけが残る")
    assert(s.players.p1.trashCards.length === 1 && s.players.p1.trashCards[0] === VANILLA, "トラッシュの非神皇だけが残る")
}

console.log("=== 8. ③【封印時】Lv2-3【神軍】対話：両方選ぶ／トラッシュ側だけ選ぶ／両方飛ばす ===")
{
    const s = game("shingun-both-interactive", true)
    sealOwnLife(s, "p1")
    const me = put(s, "p1", TARGET, 2)
    s.players.p1.hand = [SHINOU]
    s.players.p1.trashCards = [SHINOU]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "Lv2ティアマドーでアタック（対話・両方）")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "hand", "1枠目：手札の選択待ちが出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "1枠目（手札）を選ぶ")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "trash", "2枠目：トラッシュの選択待ちが出る（まだ1体目を出さずに両方先に選ぶ）")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === SHINOU).length === 0, "2枠目の選択前は1体目もまだ召喚されていない")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "2枠目（トラッシュ）を選ぶ")
    settleCores(s)
    assert(s.pendingChoice === null, "対話の両方召喚で選択待ちが残らない")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === SHINOU).length === 2, "対話で手札とトラッシュの2体が召喚される")
    assert(s.players.p1.hand.length === 0 && s.players.p1.trashCards.length === 0, "手札・トラッシュとも空になる")
}
{
    const s = game("shingun-trash-only", true)
    sealOwnLife(s, "p1")
    const me = put(s, "p1", TARGET, 2)
    s.players.p1.hand = [SHINOU]
    s.players.p1.trashCards = [SHINOU]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "Lv2ティアマドーでアタック（対話）")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "hand", "1枠目：手札の選択待ちが出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "1枠目（手札）をスキップ")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "card" && s.pendingChoice.cardZone === "trash", "2枠目：トラッシュの選択待ちが出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "2枠目（トラッシュ）を選ぶ")
    settleCores(s)
    assert(s.pendingChoice === null, "選択待ちが残らない")
    const summonedShinou = s.players.p1.field.spirits.filter((sp) => sp.cardId === SHINOU)
    assert(summonedShinou.length === 1, `トラッシュ側だけ1体召喚される（実際: ${summonedShinou.length}）`)
    assert(s.players.p1.hand.length === 1 && s.players.p1.hand[0] === SHINOU, "手札の神皇は残っている")
    assert(s.players.p1.trashCards.length === 0, "トラッシュの神皇は召喚された")
}
{
    const s = game("shingun-skip-both", true)
    sealOwnLife(s, "p1")
    const me = put(s, "p1", TARGET, 2)
    s.players.p1.hand = [SHINOU]
    s.players.p1.trashCards = [SHINOU]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "Lv2ティアマドーでアタック（対話・両方スキップ）")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "1枠目（手札）をスキップ")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "2枠目（トラッシュ）をスキップ")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === SHINOU).length === 0, "両方スキップなら1体も召喚されない")
    assert(s.players.p1.hand.length === 1 && s.players.p1.trashCards.length === 1, "手札・トラッシュとも減っていない")
}

console.log("=== 9. ③【封印時】Lv2-3【神軍】不成立（条件外し：Lv1／未封印） ===")
{
    const s = game("shingun-lv1")
    sealOwnLife(s, "p1")
    const me = put(s, "p1", TARGET, 1)
    s.players.p1.hand = [SHINOU]
    s.players.p1.trashCards = [SHINOU]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "Lv1ティアマドーでアタック")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === SHINOU).length === 0, "Lv1では【神軍】は発揮しない")
}
{
    const s = game("shingun-unsealed")
    s.players.p1.soulCore = { zone: "reserve" }
    const me = put(s, "p1", TARGET, 2)
    s.players.p1.hand = [SHINOU]
    s.players.p1.trashCards = [SHINOU]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "未封印Lv2ティアマドーでアタック")
    assert(s.players.p1.field.spirits.filter((sp) => sp.cardId === SHINOU).length === 0, "未封印では【神軍】は発揮しない")
}

console.log("すべてのチェックに合格しました 🎉（part1575）")
