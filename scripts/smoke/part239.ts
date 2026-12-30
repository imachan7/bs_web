// smoke パート239（BS10 で新しく要る3つの仕組み。2026-08-25 ユーザー確認）
//
//   §A 【超覚醒】       ＝【覚醒】＋「コアを置いたとき回復する」。**別枠のキーワード**だが
//                        「【覚醒】を持つ〜」の参照には引っかかる
//   §B コアを取り除けない ＝ 効果でもプレイヤー操作でも取り除けない（お互い）
//   §C Lvの相対シフト     ＝「Lvを1つ上のものとして扱う」。最高Lvで頭打ち
//
// 対象カード（BS10-X01 幻羅星龍ガイ・アスラ／BS10-094 未完成の古代戦艦：竜骨）は
// まだ data/cards に入っていないので、テスト用の合成カードで確かめる。
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { coreProtectedBy } from "../../server/src/logic/coreGate"
import { millDeck } from "../../server/src/logic/EffectModules"
import { validateAwaken } from "../../server/src/logic/keywords/awaken"
import { validateMoveCore } from "../../server/src/logic/manualCoreMove"
import { boardResistanceAgainst, canAwaken, currentLevel, spiritHasKeyword } from "../../shared/rules"
import type { CardData } from "../../server/src/type"

const BASE_SPIRIT = "BS01-001" // ゴラドン（赤・コスト0・Lv1=1コア/Lv2=3コア）
const baseCard = getCard(BASE_SPIRIT)

function make(cardId: string, over: Partial<CardData>): string {
    CARD_DB.set(cardId, { ...baseCard, cardId, name: `テスト${cardId}`, effects: [], ...over } as never)
    return cardId
}
function game(): GameState {
    const s = createGame("bs10-mechanisms", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores: number): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== §A 【超覚醒】は別枠。ただし【覚醒】の参照には引っかかる ===")
{
    const SUPER = make("TEST-SUPERAWAKEN", {
        effects: [{ id: "TEST-SUPERAWAKEN-e1", kind: "keyword", keyword: "superAwaken", levels: null }],
    })
    const PLAIN = make("TEST-AWAKEN", {
        effects: [{ id: "TEST-AWAKEN-e1", kind: "keyword", keyword: "awaken", levels: null }],
    })
    const s = game()
    const sup = put(s, "p1", SUPER, 1)
    const plain = put(s, "p1", PLAIN, 1)

    assert(spiritHasKeyword(s, "p1", sup, "superAwaken"), "超覚醒持ちは【超覚醒】を持つ")
    assert(spiritHasKeyword(s, "p1", sup, "awaken"), "超覚醒持ちは【覚醒】の参照にも引っかかる（包含）")
    assert(!spiritHasKeyword(s, "p1", plain, "superAwaken"), "覚醒だけの個体は【超覚醒】には引っかからない（逆向きは効かない）")
    assert(canAwaken(s, "p1", sup), "超覚醒持ちはコアを集められる")

    // 疲労していても、コアを置いたときに回復する（これが【覚醒】との唯一の違い）
    const donor = put(s, "p1", BASE_SPIRIT, 3)
    sup.isRested = true
    s.isFlashTiming = true
    assert(act(s, "p1", { type: "awaken", instanceId: sup.instanceId, fromInstanceId: donor.instanceId, count: 1 }) === null,
        "超覚醒でコアを移せる")
    assert(!sup.isRested, "【超覚醒】はコアを置いたときに回復する")

    // 【覚醒】だけの個体は回復しない
    const s2 = game()
    const p = put(s2, "p1", PLAIN, 1)
    const donor2 = put(s2, "p1", BASE_SPIRIT, 3)
    p.isRested = true
    s2.isFlashTiming = true
    assert(act(s2, "p1", { type: "awaken", instanceId: p.instanceId, fromInstanceId: donor2.instanceId, count: 1 }) === null,
        "覚醒でコアを移せる")
    assert(p.isRested, "【覚醒】だけなら疲労したまま")
}

console.log("=== §B コアを取り除けない（効果でもプレイヤー操作でも。お互い） ===")
{
    const LOCKED = make("TEST-CORELOCK", {
        effects: [{ id: "TEST-CORELOCK-e1", kind: "constraint", levels: null, constraint: { type: "coresProtected" } }],
    })
    const s = game()
    const locked = put(s, "p1", LOCKED, 3)
    const normal = put(s, "p1", BASE_SPIRIT, 3)
    assert(coreProtectedBy(s, { ownerPid: "p1", target: locked, amount: 1, cause: "cost", actorPid: "p1" }), "コアロックが効いている")
    assert(!coreProtectedBy(s, { ownerPid: "p1", target: normal, amount: 1, cause: "cost", actorPid: "p1" }), "普通のスピリットは効いていない")

    // ① 効果による取り除き（**相手の効果も自分の効果も**止まる）
    const attempt = (actorPid: PlayerId) =>
        boardResistanceAgainst(s, "p1", locked, { op: "coreRemove", scope: "targeted", actorPid, sourceType: "spirit" })
    assert(attempt("p2") === null, "取り除けなくても対象には取れる（取り除く時点で coreGate が止める。10-30）")
    assert(attempt("p1") === null, "自分の効果でも対象には取れる")
    // 他の操作は止めない
    const destroyTry = boardResistanceAgainst(s, "p1", locked, { op: "destroy", scope: "targeted", actorPid: "p2", sourceType: "spirit" })
    assert(destroyTry === null, "コアの取り除き以外（破壊）は止めない")

    // ② プレイヤーによる手動のコア移動
    assert(validateMoveCore(s, "p1", locked.instanceId, "remove") !== null, "手動でもコアを取り除けない")
    assert(validateMoveCore(s, "p1", locked.instanceId, "add") === null, "置く方向は通る")
    assert(validateMoveCore(s, "p1", normal.instanceId, "remove") === null, "普通のスピリットは取り除ける")

    // ③ 【覚醒】の移動元にもできない
    const SUPER = "TEST-SUPERAWAKEN"
    const sup = put(s, "p1", SUPER, 1)
    s.isFlashTiming = true
    assert(validateAwaken(s, "p1", sup.instanceId, locked.instanceId, 1) !== null, "【覚醒】の移動元にもできない")
    assert(validateAwaken(s, "p1", sup.instanceId, normal.instanceId, 1) === null, "普通のスピリットからは移せる")
}

console.log("=== §C Lvの相対シフト（「Lvを1つ上のものとして扱う」。最高Lvで頭打ち） ===")
{
    // 自分自身のLvを1つ上として扱うテスト用スピリット
    const SHIFT = make("TEST-LEVELSHIFT", {
        effects: [{ id: "TEST-LEVELSHIFT-e1", kind: "levelAs", levels: null, target: "self", treatAs: { plus: 1 } }],
    })
    const s = game()
    const lv1 = put(s, "p1", SHIFT, 1) // コア1個 → 本来 Lv1
    assert(currentLevel(lv1).level === 2, "Lv1の個体は1つ上のLv2として扱われる")
    assert(currentLevel(lv1).bp === baseCard.levels[1]!.bp, "BPもLv2のものになる")

    const lv2 = put(s, "p1", SHIFT, 3) // コア3個 → 本来 Lv2（このカードの最高Lv）
    refreshLevelAsOverrides(s)
    const maxLevel = baseCard.levels.reduce((m, l) => Math.max(m, l.level), 0)
    assert(currentLevel(lv2).level === maxLevel,
        `最高Lv（Lv${maxLevel}）の個体は頭打ち＝そのまま（レベル表に無い値を入れると置き換えが無言で消えるため）`)
}

console.log("=== §D 追加アタックステップ（BS10-008 火星神龍アレス・ドラグーン） ===")
{
    const s = game()
    // 先攻1ターン目はアタック禁止なので、2ターン目以降で見る
    act(s, "p1", { type: "endTurn" })
    act(s, "p2", { type: "endTurn" })
    assert(s.turnPlayer === "p1" && s.phase === "main", "p1 のメインステップに戻った")

    assert(act(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(s.phase === "attack", "アタックステップにいる")
    // このステップの途中で「もう1回ずつ行う」が発揮された状況を作る
    s.extraAttackStepPending = true
    const turnBefore = s.turn
    assert(act(s, "p1", { type: "endTurn" }) === null, "ターンを終了しようとする")
    assert(s.turnPlayer === "p1", "ターンプレイヤーは交代しない")
    assert(s.turn === turnBefore, "ターン番号も進まない")
    assert(s.phase === "attack", "アタックステップに戻っている")
    assert(s.extraAttackStepPending === undefined, "フラグは1回使ったら消える（何度も戻らない）")

    // 2回目のターン終了では普通に終わる
    assert(act(s, "p1", { type: "endTurn" }) === null, "もう一度ターンを終了する")
    assert(s.turnPlayer === "p2", "今度はターンプレイヤーが交代する")
}

console.log("=== §E エンドステップを数える封印（BS10-108 ルナティックシール） ===")
{
    const s = game()
    s.endStepLocks.push({ pid: "p1", remaining: 3, cardId: BASE_SPIRIT, locks: ["attackStep", "deckMill", "lifeChargeFromVoidOrReserve"] })

    // ① アタックステップに入れない（両陣営）
    assert(act(s, "p1", { type: "nextPhase" }) !== null, "封印中はアタックステップに入れない")
    // ② デッキは破棄されない（自分の効果でも）
    const deckBefore = s.players.p1.deck.length
    assert(millDeck(s, "p1", 3) === 0, "封印中はデッキが破棄されない")
    assert(s.players.p1.deck.length === deckBefore, "デッキの枚数が変わらない")
    // ③ ボイド/リザーブからライフにコアを置けない
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", null, { type: "placeCores", from: "void", to: "life", count: 1 })
    assert(s.players.p1.life === lifeBefore, "封印中はボイドからライフにコアを置けない")

    // ④ **発揮した側のエンドステップだけ**数える
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1 がターンを終了（1回目）")
    assert(s.endStepLocks[0]?.remaining === 2, "p1 のエンドステップで1減る（残り2）")
    assert(act(s, "p2", { type: "endTurn" }) === null, "p2 がターンを終了")
    assert(s.endStepLocks[0]?.remaining === 2, "相手のエンドステップでは減らない")
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1 がターンを終了（2回目）")
    assert(s.endStepLocks[0]?.remaining === 1, "残り1")
    act(s, "p2", { type: "endTurn" })
    assert(act(s, "p1", { type: "endTurn" }) === null, "p1 がターンを終了（3回目）")
    assert(s.endStepLocks.length === 0, "3回数え終わったら封印が解ける")

    // 解けたらアタックできる
    act(s, "p2", { type: "endTurn" })
    assert(act(s, "p1", { type: "nextPhase" }) === null, "封印が解ければアタックステップに入れる")
}
