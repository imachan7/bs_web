// smoke パート2216（BS49-X05 神華霊姫ダリア・ムーンワルツ：手札/手元コスト4以下使用の無効化 W49-22・Q7858〜Q7867）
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
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { runChangeUse } from "../../server/src/logic/keywords/change"

const DAHLIA = "BS49-X05" // 神華霊姫ダリア・ムーンワルツ（黄・天渡/楽族・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const MAGIC4 = "BS38-073" // リアクティブバリア（マジック・コスト4）
const MAGIC5 = "BS01-130" // チェンジングコア（マジック・コスト5）
const ACCEL4 = "BS37-004" // スピノスレッガー（コスト4・【アクセル】）
const ACCEL8 = "BS47-050" // 鋼鉄機士フィロガトス（コスト8・【アクセル：コスト4】）
const KOURIN2 = "BS40-045" // カミチュー（コスト2・《煌臨：コスト2以上》）
const SOKU1 = "BS47-025" // ベリースズメ（コスト1・【神速】）
const HAND_GUARD = "BS47-040" // 聖刻兵トルーパー・アージュ（コスト3・手札破棄ライフガード）
const DISCARD_SELF = "BS15-011" // ミーアバット（コスト3・手札破棄で発揮）
const POSEIDON = "BS47-X09" // 創界神ポセイドン（手札使用無効化・もう1種）

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const c = getCard(cardId)
    if (c.type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (c.type === "nexus" && c.nexusKind === "grandwalker") s.players[pid].field.grandwalkers.push(inst)
    else if (c.type === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagics(s: GameState, pid: PlayerId, cardIds: string[]): void {
    for (const cardId of cardIds) s.players[pid].field.magics.push(createInstance(cardId, s.turn, 0))
    refreshLevelAsOverrides(s)
}

function passTo(s: GameState, pid: PlayerId): void {
    if (s.priorityPlayer !== pid) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `passTo(${pid}) 失敗: ${err}`)
    }
}

// p1 のアタックステップで p2 がフラッシュを使う形まで進める
function attackSetup(s: GameState): void {
    const atk = put(s, "p1", VANILLA, 2)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "attack")
    passTo(s, "p2")
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DAHLIA).name === "神華霊姫ダリア・ムーンワルツ" && getCard(DAHLIA).cost === 8, "BS49-X05")
    assert(getCard(MAGIC4).cost === 4 && getCard(MAGIC5).cost === 5, "マジックのコスト")
    assert(getCard(ACCEL4).cost === 4 && getCard(ACCEL8).cost === 8, "アクセル持ちのコスト")
    assert(getCard(KOURIN2).cost === 2 && getCard(SOKU1).cost === 1 && getCard(HAND_GUARD).cost === 3, "煌臨/神速/ガードのコスト")
    assert(getCard(DISCARD_SELF).cost === 3, "ミーアバットのコスト")
}

console.log("=== 1. 手札マジック（コスト4）無効化：場マジック2枚除外・支払いコスト戻らずトラッシュへ（Q7858・Q7861） ===")
{
    const s = game("x05-magic")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.hand = [MAGIC4]
    attackSetup(s)
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2 magic")
    assert(s.players.p1.field.magics.length === 0 && s.players.p1.excludedCards.length === 2, "場マジック2枚除外")
    assert(s.players.p2.trashCards.includes(MAGIC4), "無効化されたマジックはトラッシュへ")
    assert(s.players.p2.reserve < reserveBefore, "支払ったコストは戻らない")
}

console.log("=== 2. コスト5マジックは無効にできない（maxCardCost） ===")
{
    const s = game("x05-magic5")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.hand = [MAGIC5]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2 magic5")
    assert(s.players.p1.field.magics.length === 2 && s.players.p1.excludedCards.length === 0, "コスト5は無効化対象外")
}

console.log("=== 3. 手元マジックも無効にできる ===")
{
    const s = game("x05-tegamoto-magic")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.tegamoto = [MAGIC4]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", fromTegamoto: true }) === null, "p2 tegamoto magic")
    assert(s.players.p1.excludedCards.length === 2, "手元マジックも無効化")
    assert(s.players.p2.trashCards.includes(MAGIC4), "トラッシュへ")
}

console.log("=== 4. 【アクセル】無効化（カードコスト4）／カードコスト8のアクセルは不可（Q7867） ===")
{
    const s = game("x05-accel")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.hand = [ACCEL4]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS37-004-e1" }) === null, "p2 accel")
    assert(s.players.p1.excludedCards.length === 2, "アクセル無効化")
    assert(s.players.p2.tegamoto.length === 0 && s.players.p2.trashCards.includes(ACCEL4), "手元でなくトラッシュへ")

    const s2 = game("x05-accel8")
    put(s2, "p1", DAHLIA, 1)
    putFieldMagics(s2, "p1", [MAGIC4, MAGIC5])
    s2.players.p2.hand = [ACCEL8]
    attackSetup(s2)
    assert(handleAction(s2, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS47-050-e2" }) === null, "p2 accel8")
    assert(s2.players.p1.excludedCards.length === 0, "Q7867: カードコスト8のアクセルは無効にできない")
}

console.log("=== 5. 《煌臨》無効化：ソウルコアはトラッシュへ行かずカード破棄（Q7865） ===")
{
    const s = game("x05-kourin")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    const base = put(s, "p2", DISCARD_SELF, 1)
    s.players.p2.hand = [KOURIN2]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "p2 kourin")
    assert(s.players.p1.excludedCards.length === 2, "煌臨無効化")
    assert(s.players.p2.soulCore?.zone === "reserve", "Q7865: ソウルコアはトラッシュに置かれない")
    assert(s.players.p2.trashCards.includes(KOURIN2) && base.cardId === DISCARD_SELF, "煌臨カード破棄・重ねられていない")
}

console.log("=== 6. 【神速】無効化：召喚コスト支払い前に止まる（Q7863） ===")
{
    const s = game("x05-soku")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.hand = [SOKU1]
    attackSetup(s)
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0, mode: { kind: "soku" } }) === null, "p2 soku")
    assert(s.players.p1.excludedCards.length === 2, "神速無効化")
    assert(s.players.p2.reserve === reserveBefore, "Q7863: 召喚コスト未払い")
    assert(s.players.p2.trashCards.includes(SOKU1), "神速カードはトラッシュへ")
}

console.log("=== 7. 手札破棄ライフガード無効化（Q7866） ===")
{
    const s = game("x05-guard")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.hand = [HAND_GUARD]
    s.players.p2.life = 5
    toAttackPhase(s)
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["yellow"], "spirit")
    assert(s.players.p1.excludedCards.length === 2, "手札ガード無効化")
    assert(s.players.p2.life === 4, "ライフガード無効でライフ減少")
}

console.log("=== 8. 手札から自身を破棄して発揮する効果の無効化（Q7866・ミーアバット） ===")
{
    const s = game("x05-discard-self")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.hand = [DISCARD_SELF]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "BS15-011-e2" }) === null, "p2 discardSelf")
    assert(s.players.p1.excludedCards.length === 2, "破棄発揮効果を無効化")
    assert(s.players.p2.trashCards.includes(DISCARD_SELF), "カードはトラッシュへ")
}

console.log("=== 9. 場マジックが1枚だけなら無効にできない ===")
{
    const s = game("x05-one-magic")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4])
    s.players.p2.hand = [MAGIC4]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2 magic")
    assert(s.players.p1.field.magics.length === 1 && s.players.p1.excludedCards.length === 0, "場マジック不足では無効化しない")
}

console.log("=== 10. 対話：除外する2枚を持ち主が選ぶ／断れば通常解決 ===")
{
    const s = game("x05-interactive", true)
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5, MAGIC4])
    s.players.p2.hand = [MAGIC4]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2 magic")
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) === 3, `除外ペア3択が出る: ${s.pendingChoice?.options}`)
    // 2番目（1枚目と3枚目）を選ぶ
    const opt = s.pendingChoice!.options![1]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt }) === null, "ペア選択")
    assert(s.players.p1.field.magics.length === 1 && s.players.p1.field.magics[0]!.cardId === MAGIC5, "選んだ2枚だけ除外され残りは場に残る")

    const s2 = game("x05-decline", true)
    put(s2, "p1", DAHLIA, 1)
    putFieldMagics(s2, "p1", [MAGIC4, MAGIC5])
    s2.players.p2.hand = [MAGIC4]
    attackSetup(s2)
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2 magic decline")
    assert(s2.pendingChoice?.kind === "option", "無効化確認が出る")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "無効にしない")
    assert(s2.players.p1.field.magics.length === 2 && s2.pendingChoice === null, "断れば場マジックは残り通常解決")
}

console.log("=== 11. 無効化2種同時：1つ目を断ったら2つ目を聞く（二重無効なし） ===")
{
    const s = game("x05-two-negates", true)
    put(s, "p1", DAHLIA, 1)
    put(s, "p1", POSEIDON, 8)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.hand = [MAGIC4]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p2 magic")
    assert(s.pendingChoice?.kind === "option", "1つ目の無効化確認")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "1つ目を断る")
    assert(s.pendingChoice?.kind === "option", "2つ目の無効化確認が出る")
    const opt = s.pendingChoice!.options![0]!
    assert(handleAction(s, "p1", { type: "resolveChoice", option: opt }) === null, "2つ目で無効にする")
    assert(s.pendingChoice === null, "無効化完了")
    const paid = (s.players.p1.excludedCards.length === 2 ? 1 : 0) + (s.players.p1.field.grandwalkers[0]!.cores === 4 ? 1 : 0)
    assert(paid === 1, `支払いはどちらか1回だけ: excluded=${s.players.p1.excludedCards.length} posCores=${s.players.p1.field.grandwalkers[0]!.cores}`)
}

console.log("=== 12. e2：Lv2アタック時ブロックされない＋バトル終了時楽族回復（黄創界神あり） ===")
{
    const s = game("x05-e2", true)
    const rested = put(s, "p1", DAHLIA, 1)
    rested.isRested = true
    const dahlia = put(s, "p1", DAHLIA, 2) // Lv2
    put(s, "p1", "BS45-X08", 1) // 創界神イシス（黄）
    const blocker = put(s, "p2", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dahlia.instanceId }) === null, "dahlia attack")
    passTo(s, "p2")
    const blockErr = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(blockErr !== null, `ブロックされない: ${blockErr}`)
    // フラッシュを流してバトル解決・終了まで進める（任意確認は発揮側で答える）
    let guard = 0
    while (s.battle !== null && guard < 40) {
        guard++
        if (s.pendingChoice !== null) {
            const pc = s.pendingChoice
            let act: Parameters<typeof handleAction>[2]
            if (pc.candidates?.length) {
                const c = pc.candidates[0] as { instanceId?: string } | string
                act = { type: "resolveChoice", instanceId: typeof c === "string" ? c : c.instanceId! }
            } else if (pc.options?.length) {
                act = { type: "resolveChoice", option: pc.options[0]! }
            } else {
                act = { type: "resolveChoice" }
            }
            const err = handleAction(s, pc.pid, act)
            assert(err === null, `選択への応答（${pc.prompt}）: ${err}`)
        } else if (s.isFlashTiming) {
            const err = handleAction(s, s.priorityPlayer, { type: "pass" })
            assert(err === null, `フラッシュのパス: ${err}`)
        } else {
            const err = handleAction(s, "p2", { type: "takeLife" })
            assert(err === null, `ライフ受け: ${err}`)
        }
    }
    assert(s.battle === null, "バトル終了")
    assert(!rested.isRested, "バトル終了時に楽族スピリットが回復")
}

console.log("=== 13. 相手のアタックステップでは発揮しない（自分のアタックステップのみ） ===")
{
    const s = game("x05-opp-attack")
    put(s, "p2", DAHLIA, 1)
    putFieldMagics(s, "p2", [MAGIC4, MAGIC5])
    s.players.p1.hand = [MAGIC4]
    attackSetup(s) // p1 のアタックステップ。p1 がマジックを使っても p2 のダリアは発揮しない
    passTo(s, "p1")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p1 magic")
    assert(s.players.p2.field.magics.length === 2 && s.players.p2.excludedCards.length === 0, "相手のアタックステップでは無効化しない")
}

console.log("=== 14. e2：黄の創界神ネクサスがなければ回復しない ===")
{
    const s = game("x05-e2-nogw", true)
    const rested = put(s, "p1", DAHLIA, 1)
    rested.isRested = true
    const dahlia = put(s, "p1", DAHLIA, 2)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: dahlia.instanceId }) === null, "dahlia attack")
    let guard = 0
    while (s.battle !== null && guard < 40) {
        guard++
        if (s.pendingChoice !== null) {
            const pc = s.pendingChoice
            let act: Parameters<typeof handleAction>[2]
            if (pc.candidates?.length) {
                const c = pc.candidates[0] as { instanceId?: string } | string
                act = { type: "resolveChoice", instanceId: typeof c === "string" ? c : c.instanceId! }
            } else if (pc.options?.length) {
                act = { type: "resolveChoice", option: pc.options[0]! }
            } else {
                act = { type: "resolveChoice" }
            }
            assert(handleAction(s, pc.pid, act) === null, `選択への応答（${pc.prompt}）`)
        } else if (s.isFlashTiming) {
            assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "pass")
        } else {
            assert(handleAction(s, "p2", { type: "takeLife" }) === null, "takeLife")
        }
    }
    assert(s.battle === null && rested.isRested, "黄創界神なしでは回復しない")
}

const CHANGE3 = "CB04-003" // 仮面ライダークウガ マイティフォーム（コスト3・【チェンジ】）
const CHANGE5 = "CB04-006" // 仮面ライダークウガ タイタンフォーム（コスト5・【チェンジ】）
const KAMEN3 = "CB04-002" // 仮面ライダークウガ グローイングフォーム（仮面・コスト3）
const TEGAMOTO_GUARD = "BS37-049" // レーシングペンタン（コスト2・手元破棄ライフガード）

console.log("=== 15. 【チェンジ】手札から無効化：コスト戻らずトラッシュへ、入れ替えなし（Q7858・Q7861） ===")
{
    const s = game("x05-change-hand")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    put(s, "p2", KAMEN3, 1)
    s.players.p2.hand = [CHANGE3]
    attackSetup(s)
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" }) === null, "p2 change")
    assert(s.players.p1.excludedCards.length === 2, "チェンジ無効化")
    assert(s.players.p2.trashCards.includes(CHANGE3), "無効化されたチェンジはトラッシュへ")
    assert(s.players.p2.reserve < reserveBefore, "支払ったコストは戻らない")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === KAMEN3) && !s.players.p2.hand.includes(KAMEN3), "入れ替えは起きない")
}

console.log("=== 16. 【チェンジ】手元から無効化／コスト5のチェンジは無効にできない ===")
{
    const s = game("x05-change-tegamoto")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    put(s, "p2", KAMEN3, 1)
    s.players.p2.tegamoto = [CHANGE3]
    attackSetup(s)
    // 現行カードの手元【チェンジ】許可（BOARD）はコスト5以上しか無いため、経路確認は runChangeUse を直接呼ぶ
    const changeEffect = getCard(CHANGE3).effects.find((e) => e.id === "CB04-003-e1")!
    if (changeEffect.kind !== "handActivated") throw new Error("change effect")
    runChangeUse(s, "p2", { from: "tegamoto", pay: "printed", swapMode: "normal" }, { cardId: CHANGE3, effect: changeEffect, index: 0 })
    assert(s.players.p1.excludedCards.length === 2, "手元チェンジも無効化")
    assert(s.players.p2.trashCards.includes(CHANGE3) && s.players.p2.tegamoto.length === 0, "トラッシュへ")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === KAMEN3), "入れ替えは起きない")

    const s2 = game("x05-change5")
    put(s2, "p1", DAHLIA, 1)
    putFieldMagics(s2, "p1", [MAGIC4, MAGIC5])
    put(s2, "p2", KAMEN3, 1)
    s2.players.p2.hand = [CHANGE5]
    attackSetup(s2)
    assert(handleAction(s2, "p2", { type: "useHandAbility", handIndex: 0, effectId: "CB04-006-e1" }) === null, "p2 change5")
    assert(s2.players.p1.excludedCards.length === 0, "コスト5のチェンジは無効化対象外")
}

console.log("=== 17. 対話：【チェンジ】の無効化を断ったら普通に入れ替わる ===")
{
    const s = game("x05-change-decline", true)
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    const kamen = put(s, "p2", KAMEN3, 1)
    s.players.p2.hand = [CHANGE3]
    attackSetup(s)
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" }) === null, "p2 change")
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1", "無効化確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "無効にしない")
    assert(s.players.p1.field.magics.length === 2, "場マジックは残る")
    // 入れ替え対象の選択が出たら答える
    let guard = 0
    while (s.pendingChoice !== null && guard < 10) {
        guard++
        const pc = s.pendingChoice
        const act: Parameters<typeof handleAction>[2] = pc.candidates?.length
            ? { type: "resolveChoice", instanceId: kamen.instanceId }
            : pc.options?.length
              ? { type: "resolveChoice", option: pc.options[0]! }
              : { type: "resolveChoice" }
        assert(handleAction(s, pc.pid, act) === null, `選択への応答（${pc.prompt}）`)
    }
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === CHANGE3), "断ったら入れ替わる")
    assert(s.players.p2.hand.includes(KAMEN3), "入れ替えられたスピリットは手札へ")
}

console.log("=== 18. 手元から自身を破棄して守る効果の無効化（Q7866 手元版） ===")
{
    const s = game("x05-tegamoto-guard")
    put(s, "p1", DAHLIA, 1)
    putFieldMagics(s, "p1", [MAGIC4, MAGIC5])
    s.players.p2.tegamoto = [TEGAMOTO_GUARD]
    s.players.p2.life = 5
    toAttackPhase(s)
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" }, undefined, ["yellow"], "spirit")
    assert(s.players.p1.excludedCards.length === 2, "手元ガード無効化")
    assert(s.players.p2.life === 4, "手元ガード無効でライフ減少")
    assert(s.players.p2.trashCards.includes(TEGAMOTO_GUARD), "ガードカードはトラッシュへ")
}

console.log("=== 19. e2：回復を断っても「ターンに1回」を消費しない（2回目のバトル終了時に回復できる） ===")
{
    const s = game("x05-e2-decline-once", true)
    const rested = put(s, "p1", DAHLIA, 1)
    rested.isRested = true
    const dahlia = put(s, "p1", DAHLIA, 2)
    put(s, "p1", "BS45-X08", 1)
    toAttackPhase(s)
    const runBattle = (acceptOptional: boolean): void => {
        let guard = 0
        while (s.battle !== null && guard < 40) {
            guard++
            if (s.pendingChoice !== null) {
                const pc = s.pendingChoice
                let act: Parameters<typeof handleAction>[2]
                if (pc.confirm && !acceptOptional) {
                    act = { type: "resolveChoice" }
                } else if (pc.candidates?.length) {
                    const c = pc.candidates[0] as { instanceId?: string } | string
                    act = { type: "resolveChoice", instanceId: typeof c === "string" ? c : c.instanceId! }
                } else if (pc.options?.length) {
                    act = { type: "resolveChoice", option: pc.options[0]! }
                } else {
                    act = { type: "resolveChoice" }
                }
                assert(handleAction(s, pc.pid, act) === null, `選択への応答（${pc.prompt}）`)
            } else if (s.isFlashTiming) {
                assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "pass")
            } else {
                assert(handleAction(s, "p2", { type: "takeLife" }) === null, "takeLife")
            }
        }
        assert(s.battle === null, "バトル終了")
    }
    assert(handleAction(s, "p1", { type: "attack", instanceId: dahlia.instanceId }) === null, "1回目アタック")
    runBattle(false)
    assert(rested.isRested, "1回目は回復を断った")
    dahlia.isRested = false
    assert(handleAction(s, "p1", { type: "attack", instanceId: dahlia.instanceId }) === null, "2回目アタック")
    runBattle(true)
    assert(!rested.isRested, "2回目のバトル終了時に回復できる")
    rested.isRested = true
    dahlia.isRested = false
    assert(handleAction(s, "p1", { type: "attack", instanceId: dahlia.instanceId }) === null, "3回目アタック")
    runBattle(true)
    assert(rested.isRested, "回復したターンは3回目に回復できない（ターンに1回）")
}
