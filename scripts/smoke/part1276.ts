// smoke パート1276（#823：BS28 u07 — バブリーコンフューズ・アルティメット・シーザー・スワロウテイル）
// 新しく足した部品だけを確認する：N4 redistributeCores、F14 hitOncePerGameByName・uTriggerHitCard（exceptContinuous）。
// 080-2・065-1・065-2・082-2 は既存の部品だけなので、ここでは扱わない
import {
    act,
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    playerHas,
    refreshLevelAsOverrides,
    runTurnStart,
    spiritHasKeyword,
    takeLifeAndResolve,
    timedHas,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { counterCandidates } from "../../server/src/logic/uTriggerCounter"

const BUBBLY = "BS28-080" // バブリーコンフューズ（黄・マジック・コスト4・フラッシュ）
const CAESAR = "BS28-065" // アルティメット・シーザー（青・アルティメット・コスト7）
const SWALLOW = "BS28-082" // スワロウテイル（青・マジック・コスト3・【トリガーカウンター】）
const DRAGSAURUS = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv4 Uトリガー）
const JIGAWASP = "BS24-065" // アルティメット・ジガワスプ（赤・アルティメット・コスト3・【神速】・Lv4 Uトリガー）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const BODY = "BS05-006" // 城塞龍メガロン（赤・コスト5・バニラ・Lv1でBP5000）
const BLUE_HIT = "BS03-072" // 槍兵のジェフリー（青・コスト1・バニラ。Uトリガーの青のヒット札。ドラグサウルスの破壊数がヒット札のコスト=1になる）
const COST6 = "BS02-023" // 双蛇ヒュドラム（紫・コスト6・バニラ。シーザーのヒット札）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BUBBLY).name === "バブリーコンフューズ" && getCard(BUBBLY).type === "magic", "BS28-080はバブリーコンフューズ（マジック）")
    assert(getCard(CAESAR).name === "アルティメット・シーザー" && getCard(CAESAR).type === "ultimate", "BS28-065はアルティメット・シーザー（アルティメット）")
    assert(getCard(SWALLOW).name === "スワロウテイル" && getCard(SWALLOW).type === "magic", "BS28-082はスワロウテイル（マジック）")
    assert(getCard(DRAGSAURUS).name === "アルティメット・ドラグサウルス" && getCard(DRAGSAURUS).type === "ultimate", "BS24-058はアルティメット・ドラグサウルス（アルティメット）")
    assert(getCard(JIGAWASP).name === "アルティメット・ジガワスプ" && getCard(JIGAWASP).type === "ultimate", "BS24-065はアルティメット・ジガワスプ（アルティメット）")
    assert(getCard(BLUE_HIT).name === "槍兵のジェフリー" && getCard(BLUE_HIT).colors.includes("blue") && getCard(BLUE_HIT).cost === 1, "BS03-072は槍兵のジェフリー（青・コスト1）")
    assert(getCard(COST6).name === "双蛇ヒュドラム" && getCard(COST6).cost === 6, "BS02-023は双蛇ヒュドラム（コスト6）")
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// フラッシュタイミングを両者パスで閉じる
function closeFlash(s: GameState): void {
    while (s.isFlashTiming && s.battle) {
        const err = act(s, s.priorityPlayer, { type: "pass" })
        if (err) throw new Error(`フラッシュを閉じるパスに失敗: ${err}`)
    }
}

// 対象の選択待ちへ答える
function answerTarget(s: GameState, pid: PlayerId, instanceId: string): void {
    const pending = s.pendingChoice
    assert(pending !== null && pending.kind === "target", "対象の選択待ちが出ている")
    const err = act(s, pid, { type: "resolveChoice", instanceId })
    assert(err === null, "対象を選べる")
}

// 選択肢の選択待ちへ答える
function answerOption(s: GameState, pid: PlayerId, option: string): void {
    const pending = s.pendingChoice
    assert(pending !== null && pending.kind === "option", "選択肢の選択待ちが出ている")
    const err = act(s, pid, { type: "resolveChoice", option })
    assert(err === null, "選択肢を選べる")
}

console.log("=== 1. BS28-080-e1（N4・動かない：相手のスピリットが1体だけなら置き換わらない） ===")
{
    const s = game("u07-n4-one")
    const only = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BUBBLY]
    const castErr = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr === null, "フラッシュでバブリーコンフューズを使える")
    assert(only.cores === 1, "相手のスピリットが1体だけなら、指定されてもコアは変わらない")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}

console.log("=== 2. BS28-080-e1（N4・動く：4個と1個を指定して3個と2個にする） ===")
{
    const s = game("u07-n4-work")
    s.interactiveTargets = true
    const a = put(s, "p2", BODY, 4)
    const b = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [BUBBLY]
    const castErr = act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(castErr === null, "フラッシュでバブリーコンフューズを使える")
    answerTarget(s, "p1", a.instanceId)
    answerTarget(s, "p1", b.instanceId)
    answerOption(s, "p1", "3個")
    assert(a.cores === 3, "指定した1体目（メガロン）が3個になる")
    assert(b.cores === 2, "指定した2体目（ロクケラトプス）が2個になる")
    assert(s.pendingChoice === null, "選択待ちは残らない")
}

console.log("=== 3. BS28-065-e2（F14・動く：ヒットすれば次の相手のメインステップを飛ばす） ===")
{
    const s = game("u07-caesar-hit")
    const caesar = putUltimate(s, "p1", CAESAR, 4)
    s.players.p2.deck = [COST6, ...Array.from({ length: 39 }, () => VANILLA)]
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: caesar.instanceId })
    assert(err === null, "シーザーでアタックできる")
    assert(playerHas(s, "p2", "skipMainStep"), "ヒットしたので相手に skipMainStep が積まれる")
    closeFlash(s)
    const lifeErr = takeLifeAndResolve(s, "p2")
    assert(lifeErr === null, "相手がライフで受けられる")
    assert(s.players.p2.life === 4, "ライフが5から4になる")
    endTurn(s)
    assert(s.turnPlayer === "p2" && s.phase === "attack", "相手の次のターンはメインステップを行わずアタックステップ")
    assert(!playerHas(s, "p2", "skipMainStep"), "使い切って消える")
}

console.log("=== 4. BS28-065-e2（F14・動かない：2体目の同名アルティメットのヒット効果は発揮しない） ===")
{
    const s = game("u07-caesar-twice")
    const first = putUltimate(s, "p1", CAESAR, 4)
    const second = putUltimate(s, "p1", CAESAR, 4)
    s.players.p2.deck = [COST6, COST6, ...Array.from({ length: 38 }, () => VANILLA)]
    act(s, "p1", { type: "nextPhase" })
    const err1 = act(s, "p1", { type: "attack", instanceId: first.instanceId })
    assert(err1 === null, "1体目のシーザーでアタックできる")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    const err2 = act(s, "p1", { type: "attack", instanceId: second.instanceId })
    assert(err2 === null, "2体目のシーザーでアタックできる")
    const skips = s.timedEffects.filter((r) => r.content.some((c) => c.type === "playerRule" && c.rule.type === "skipMainStep"))
    assert(skips.length === 1, "2回目のヒット効果は発揮しないので skipMainStep は1件のまま")
    assert((s.players.p1.usedOncePerGameNames ?? []).filter((n) => n === "アルティメット・シーザー").length === 1, "同名で1回だけ数える")
    assert(s.players.p2.trashCards.filter((id) => id === COST6).length === 2, "2回目のアタックでもUトリガーのチェックは行われ、2枚とも置かれる")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}

console.log("=== 5. BS28-082-e1（F14・動く：青のカードでヒットすれば、選んだアルティメットのヒット効果が発揮されない） ===")
{
    const s = game("u07-swallow-blue")
    s.interactiveTargets = true
    const drag = putUltimate(s, "p1", DRAGSAURUS, 3)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [BLUE_HIT, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.hand = [SWALLOW]
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: drag.instanceId })
    assert(err === null, "ドラグサウルスでアタックできる")
    answerOption(s, "p2", "発動する")
    assert(s.pendingChoice === null, "対象が1体だけなら聞かずに決まる")
    assert(timedHas(s, drag, "effectsDisabled"), "ドラグサウルスに effectsDisabled が掛かる")
    assert(s.players.p2.trashCards.includes(SWALLOW), "スワロウテイルは使ってトラッシュへ行く")
    assert(s.players.p2.reserve === 7, "スワロウテイルのコスト3を払っている")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.field.spirits.includes(target), "ヒット効果が発揮されないので対象のスピリットが残る")
}

console.log("=== 6. BS28-082-e1（F14・動かない：ヒットしたカードが青でなければ何も起きない） ===")
{
    const s = game("u07-swallow-red")
    s.interactiveTargets = true
    const drag = putUltimate(s, "p1", DRAGSAURUS, 3)
    const target = put(s, "p2", VANILLA, 1)
    s.players.p2.deck = [VANILLA, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.hand = [SWALLOW]
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: drag.instanceId })
    assert(err === null, "ドラグサウルスでアタックできる")
    answerOption(s, "p2", "発動する")
    assert(!timedHas(s, drag, "effectsDisabled"), "青でないので effectsDisabled は掛からない")
    assert(s.players.p2.trashCards.includes(SWALLOW), "マジックは使ったことになるのでトラッシュへ行く")
    // コスト3を払い（10→7）、ヒット効果で破壊されたスピリットのコア1個がリザーブに戻る（→8）
    assert(s.players.p2.reserve === 8, "スワロウテイルのコスト3を払い、破壊されたスピリットのコアがリザーブに戻る")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(!s.players.p2.field.spirits.includes(target), "ヒット効果が発揮されるので対象のスピリットが破壊される")
}

console.log("=== 7. BS28-082-e1（F14・常時効果：選んだアルティメットの誘発は止まるが、キーワードはそのターンも働く） ===")
{
    const s = game("u07-swallow-continuous")
    s.interactiveTargets = true
    const drag = putUltimate(s, "p1", DRAGSAURUS, 3)
    const jiga = putUltimate(s, "p1", JIGAWASP, 3)
    const victims = [put(s, "p2", VANILLA, 1), put(s, "p2", VANILLA, 1), put(s, "p2", VANILLA, 1)]
    s.players.p2.deck = [BLUE_HIT, ...Array.from({ length: 39 }, () => VANILLA)]
    s.players.p2.hand = [SWALLOW]
    act(s, "p1", { type: "nextPhase" })
    const err = act(s, "p1", { type: "attack", instanceId: drag.instanceId })
    assert(err === null, "ドラグサウルスでアタックできる")
    answerOption(s, "p2", "発動する")
    answerTarget(s, "p2", jiga.instanceId)
    assert(timedHas(s, jiga, "effectsDisabled"), "ジガワスプに effectsDisabled が掛かる")
    assert(!timedHas(s, drag, "effectsDisabled"), "ドラグサウルスには掛からない")
    // カウンターの対象でないドラグサウルスのヒット効果（破壊1体）は止まらないので、対象を聞かれる
    const firstVictim = victims[0]!
    answerTarget(s, "p1", firstVictim.instanceId)
    assert(!s.players.p2.field.spirits.includes(firstVictim), "ドラグサウルスのヒット効果は発揮され、選んだスピリットが破壊される")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    const err2 = act(s, "p1", { type: "attack", instanceId: jiga.instanceId })
    assert(err2 === null, "ジガワスプでアタックできる")
    assert(victims.slice(1).every((v) => !v.isRested), "ジガワスプのUトリガー（疲労3体）は発揮しないので相手のスピリットは疲労しない")
    assert(spiritHasKeyword(s, "p1", jiga, "soku"), "【神速】のキーワードはそのターンも働く")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
}

console.log("=== 8. BS28-082-e1（対象なし：相手にアルティメットがいないとき、青でヒットしても使うかを聞かれない） ===")
{
    // カウンターの窓は、攻撃中のアルティメットが場に残っているときにしか開かない（C7）。
    // 窓が開くとき、その攻撃中のアルティメット自体が対象になるため、
    // 「相手にアルティメットがいない」状態は通常の対戦の流れでは作れない。
    // ここでは、窓が開いたときの候補判定だけを直接見る。
    const s = game("u07-swallow-no-target")
    s.players.p2.hand = [SWALLOW]
    assert(!counterCandidates(s, "p2", [BLUE_HIT]).includes(SWALLOW), "相手にアルティメットがいなければ、青でヒットしても候補に入らない")
    // 対照：相手にアルティメットがいれば候補に入る
    putUltimate(s, "p1", DRAGSAURUS, 3)
    assert(counterCandidates(s, "p2", [BLUE_HIT]).includes(SWALLOW), "相手にアルティメットがいれば候補に入る")
    // 対照：ヒットしたカードが青でなくても、対象がいれば候補に入る（使ったことになる）
    assert(counterCandidates(s, "p2", [VANILLA]).includes(SWALLOW), "青でなくても対象がいれば候補に入る")
}

console.log("すべてのチェックに合格しました 🎉（part1276）")
