// ゲームエンジンの簡易動作確認スクリプト（npm run smoke で実行）
// ソケットを介さず、エンジンを直接叩いて一連の流れを検証する
import { takeLedger } from "../../server/src/logic/zoneLedger"
import { takeBattleLeftovers } from "../../server/src/logic/battleLeftovers"
import { nexusInstances } from "../../shared/rules/grandwalker"
import { isBackFace } from "../../shared/rules/cardFace"
import {
    createGame as engineCreateGame,
    createInstance,
    currentLevel,
    draw,
    getCard,
    minLevelCores,
    takeMutationAfterSuspend,
    soulCoreMismatch as assertSoulCoreConsistent,
    takeNegativeCores,
    takeLostLookups,
    takeMissedBraveHostAsks,
    takeMissedPayAsks,
    validateDeckCards,
    viewFor,
} from "../../server/src/logic/GameState"
import { runTurnStart as engineRunTurnStart, endTurn as engineEndTurn } from "../../server/src/logic/PhaseManager"
// 色判定は必ず述語経由にする（多色カード対応。MULTICOLOR.md）
import { battleLockedByConstraint, canAwaken, cardHasColor, costCantAct, effectSources, hasArmorAgainst, instHasCost, instMinLevelCores, timedBattleContents, timedContentsFor, timedContentsOn, timedPlayerRules, timedRuleBp } from "../../shared/rules"

// テスト用ラッパー: 1ターン目固有ルール（コアステップなし・アタック不可）の影響を受けずに
// 既存テストを動かすため、ターン数を3（先攻の2ターン目相当）へ進めて通常ターンとして処理する。
// 既存テストの期待値（初回はコア+1・ドローなしの状態から開始）を保つため、
// 初回呼び出しのときだけ通常ドローの1枚をデッキへ戻して打ち消す。
// 1ターン目そのものを検証するテストは engineRunTurnStart を直接使う
function runTurnStart(s: GameState): void {
    const firstCall = s.turn === 1
    if (firstCall) s.turn = 3
    engineRunTurnStart(s)
    if (firstCall) {
        const pid = s.turnPlayer
        const drawn = s.players[pid].hand.pop()
        if (drawn !== undefined) s.players[pid].deck.unshift(drawn)
    }
    s.turn = 3
}
import { handleAction as engineHandleAction } from "../../server/src/logic/GameEngine"
import {
    applyDeclaredBursts,
    destroyNexus as engineDestroyNexus,
    destroySpirit as engineDestroySpirit,
    effectiveBp,
    fireFieldEventTriggers as engineFireFieldEventTriggers,
    fireStepTriggers,
    fireSummonTrigger as engineFireSummonTrigger,
    fireTrigger as engineFireTrigger,
    hasKeyword,
    placeBurst,
    recordBp,
    recordTimed,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveAction as engineResolveAction,
    resolveFunsai as engineResolveFunsai,
    spiritHasFamily,
    spiritHasKeyword,
} from "../../server/src/logic/EffectModules"
import { migrateMoves, type LegacyMoveAction } from "../../server/src/logic/actions/legacyMoves"
import { destroyTargetsBatch as engineDestroyTargetsBatch } from "../../server/src/logic/removal"
import { fireBurstOnEvent as engineFireBurstOnEvent } from "../../server/src/logic/keywords/burst"
import { resolveMagic as engineResolveMagic } from "../../server/src/logic/triggers"
import { effectiveCost } from "../../server/src/logic/RuleValidator"

// エンジンの関数を直接呼ぶテスト用。宣言されたバーストは、本番では handleAction の末尾（以降に解決する効果が無くなった時点）で
// 適用する（BURST.md §1.4）。直接呼ぶテストにはその末尾が無いので、呼び出しの後に適用する。
// 適用の時点そのものを確かめるテストは、これを通さず handleAction（act）経由で書くこと
function settling<F extends (state: GameState, ...rest: never[]) => unknown>(fn: F): F {
    return ((state: GameState, ...rest: never[]) => {
        const result = fn(state, ...rest)
        applyDeclaredBursts(state)
        return result
    }) as F
}
const destroyNexus = settling(engineDestroyNexus)
const destroySpirit = settling(engineDestroySpirit)
const fireFieldEventTriggers = settling(engineFireFieldEventTriggers)
const fireSummonTrigger = settling(engineFireSummonTrigger)
const fireTrigger = settling(engineFireTrigger)
const resolveFunsai = settling(engineResolveFunsai)

const handleAction = engineHandleAction

export { applyDeclaredBursts }
export const destroyTargetsBatch = settling(engineDestroyTargetsBatch)
export const fireBurstOnEvent = settling(engineFireBurstOnEvent)
export const resolveMagic = settling(engineResolveMagic)

// 旧「選ぶ＋送る」の形で書いた action を新しい形にする（入れ子の中に書くとき用）
export function legacy(a: EffectAction | LegacyMoveAction): EffectAction {
    return migrateMoves(a) as EffectAction
}

// テストは旧「選ぶ＋送る」の形（toHand・reveal など）でも書ける。データと同じ変換を通してからエンジンへ渡す
export function resolveAction(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: EffectAction | LegacyMoveAction,
    ...rest: Parameters<typeof engineResolveAction> extends [unknown, unknown, unknown, unknown, ...infer R] ? R : never
): void {
    // 5番目は対象の個体の id。説明の文を渡すと「存在しない対象」になり、何も試さずに合格する（BS45-007-e2。2026-12-26）
    if (rest[0] !== undefined && /[ぁ-んァ-ヶ一-龠]/.test(rest[0])) throw new Error(`resolveAction の対象の個体に説明の文が渡されている: ${rest[0]}`)
    engineResolveAction(state, owner, self, migrateMoves(action) as EffectAction, ...rest)
    applyDeclaredBursts(state)
}
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import type { CardInstance, EffectAction, GameAction, GameState, PlayerId, TimedContent } from "../../server/src/type"
import { countCards } from "./countCards"
import { DECK_RECIPES, DECK_MIN_SIZE, DECK_SIZE } from "../../data/constants"

let failed = 0
let passed = 0

// --quiet（または SMOKE_QUIET=1）で成功行を抑制し、失敗と最終集計のみ表示する。
// トークン節約用: 全 ✅ 行（約600行）を出さず、結論だけを残す。
const QUIET =
    process.argv.includes("--quiet") || process.env.SMOKE_QUIET === "1"

// quiet 時は装飾出力（セクション見出し ===／---、空行、拒否ノート （…））も抑制し、
// 成功時は最終集計のみを残す。失敗（❌）は console.error なので常に表示される。
if (QUIET) {
    const realLog = console.log.bind(console)
    console.log = ((...args: unknown[]): void => {
        const head = String(args[0] ?? "").trimStart()
        if (
            head === "" ||
            head.startsWith("===") ||
            head.startsWith("---") ||
            head.startsWith("（")
        ) {
            return
        }
        realLog(...args)
    }) as typeof console.log
}

// ── 対話モード（SMOKE_INTERACTIVE=1）────────────────────────────────────────
// 実サーバーは常に interactiveTargets = true だが、smoke は既定 false で走るため
// **中断・再開の経路が178パート中30本ほどしか通っていない**。そこで createGame と act に
// 薄いドライバを噛ませ、既存パートをそのまま「割り込まれる側」のテストとして再実行する。
//
// このモードで見るのは**アサーションの合否ではない**（自動選択と選択結果が変わるため、
// 期待値が落ちるのは正常）。見るのは次の3つ:
//   1. 例外を投げずに走り切るか
//   2. 応答しても pendingChoice が解消しない（＝再開が壊れている）状態にならないか
//   3. 中断中に盤面が変更されないか（後述の変更検出ガード。段階2で追加）
const INTERACTIVE =
    process.argv.includes("--interactive") || process.env.SMOKE_INTERACTIVE === "1"

// 対話モードで検出した異常（アサーション失敗とは別に数える）
let interactiveAnomalies = 0
// 1回の act で消化する選択の上限。これを超えたら再開の無限ループとみなす
const MAX_CHOICES_PER_ACTION = 200

// createGame のラッパー: 対話モードでは実サーバーと同じ interactiveTargets = true で開始する
function createGame(...args: Parameters<typeof engineCreateGame>): GameState {
    const state = engineCreateGame(...args)
    // 旧プール（ソウルコア0枚）時代の挙動を保存するため、smokeではソウルコアを外して
    // 初期リザーブを「通常4（ソウルなし）」に戻す（docs/design/SOULCORE.md 案A-outsideのため
    // 数値側の意味は「通常コアのみ」で不変。ソウルコアを試すテストは enableSoulCore で戻す）
    disableSoulCore(state)
    if (INTERACTIVE) state.interactiveTargets = true
    return state
}

// smokeのゲームを旧構成（ソウルコアなし・通常4コア）にする。createGameが自動で呼ぶ
function disableSoulCore(state: GameState): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        if (p.soulCore === null) continue
        p.soulCore = null
        // 案B-inside: 数値に[ソウルコア]が含まれているため、外すときは読み替え（±0）でよい。
        // （通常4コアの従来前提はそのまま。初期リザーブ4のうち1個がただのコアになる）
    }
}

// ソウルコアありの構成に戻す（26系のルールどおり: 通常3＋ソウル1＝数値4）。loc指定時はそこへ置く
// enable後は assertSoulCoreConsistent が自動で掛かる（checkInvariants 経由）
export function enableSoulCore(state: GameState, loc?: { zone: "reserve" } | { zone: "trash" }): void {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        if (p.soulCore !== null) continue
        if (loc && loc.zone === "trash") {
            // trash指定: リザーブから1個持ってトラッシュへ（案B-inside: 数値も動かす）
            p.soulCore = { zone: "trash" }
            p.reserve = Math.max(0, p.reserve - 1)
            p.trashCores += 1
        } else {
            // reserve指定（既定）: 数値は不変。リザーブの通常コアのうち1個を[ソウルコア]とする
            p.soulCore = { zone: "reserve" }
        }
    }
}

// 立っている pendingChoice に「候補の先頭」で自動応答し、解消するまで繰り返す。
// 先頭を選ぶのは、スキップより多くの解決経路を通すため（スキップだと非対話時と同じ道になりやすい）。
// 自動応答が kind:"target" の選択待ちへ返す候補。
//
// トグル選択（PendingChoice.selectedIds。予算内で好きなだけ破壊する）は
// **選択済みも候補に残る**ため、candidates[0] をそのまま押すと選択と解除を往復して終わらない。
// まだ選んでいないものを1つずつ足していき、足せるものが無くなったらスキップ＝確定させる
export function autoPickTarget(pending: { candidates: string[]; selectedIds?: string[] }): string | undefined {
    const selected = pending.selectedIds
    if (selected) return pending.candidates.find((id) => !selected.includes(id))
    return pending.candidates[0]
}

function drainPendingChoices(state: GameState, label: string): void {
    let n = 0
    while (state.pendingChoice && !state.winner) {
        if (++n > MAX_CHOICES_PER_ACTION) {
            interactiveAnomalies++
            console.error(`  ❌ [対話] 選択が${MAX_CHOICES_PER_ACTION}回を超えても解消しない（${label}）`)
            state.pendingChoice = null
            return
        }
        const pending = state.pendingChoice
        const response: GameAction = { type: "resolveChoice" }
        if (pending.orderPick) {
            response.order = [...pending.orderPick.keys]
        } else if (pending.kind === "target") {
            const first = autoPickTarget(pending)
            if (first !== undefined) response.instanceId = first
        } else if (pending.kind === "option") {
            // confirm:true は選択肢1つの発動確認。ラベルは渡さない仕様だが、
            // 応答としては option を送れば発動する（送らない＝スキップ＝発動しない）
            const first = pending.options?.[0]
            if (first !== undefined) response.option = first
        } else {
            const first = pending.cardIndices?.[0]
            if (first !== undefined) response.cardIndex = first
        }
        const before = pending
        const error = handleAction(state, pending.pid, response)
        if (error) {
            interactiveAnomalies++
            console.error(`  ❌ [対話] 選択への応答が拒否された: ${error}（${label}）`)
            state.pendingChoice = null
            return
        }
        // 同一の選択待ちが解消されないまま残っている＝再開が進んでいない
        if (state.pendingChoice === before) {
            interactiveAnomalies++
            console.error(`  ❌ [対話] 応答しても同じ選択待ちが残り続けている（${label}）`)
            state.pendingChoice = null
            return
        }
    }
}

function assert(cond: boolean, label: string): void {
    if (cond) {
        passed++
        if (!QUIET) console.log(`  ✅ ${label}`)
    } else {
        failed++
        console.error(`  ❌ ${label}`)
    }
}

// 非同期の part は asyncPart(main()) と書く。ランナーは終わるまで待ってから次へ進む
// （待たないと、確認が集計の後に走り、落ちても緑のままになる。2026-12-27 に6本見つかった）
let runningPart: Promise<void> = Promise.resolve()
export function asyncPart(run: Promise<void>): void {
    runningPart = run
}
export function waitAsyncPart(): Promise<void> {
    return runningPart
}

// part が確認を1件もしていなければ失敗にする（「単独で起動したときだけ動く」書き方で全テストを素通りした。2026-12-27 part2069）
let countedBefore = 0
export function reportEmptyPart(label: string): void {
    if (passed + failed === countedBefore) {
        failed++
        console.error(`  ❌ ${label} は確認を1件もしていない（関数の中に書いただけで呼んでいない、など）`)
    }
    countedBefore = passed + failed
}

// ── 保存則の検査 ────────────────────────────────────────────────────────────
// 数え方は countCards.ts（fuzz と共用）

// コアの健全性（負値・非整数がないか）。違反があれば説明文字列を返す
function checkCoreSanity(state: GameState): string | null {
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        for (const [name, v] of [
            ["ライフ", p.life],
            ["リザーブ", p.reserve],
            ["トラッシュのコア", p.trashCores],
        ] as [string, number][]) {
            if (!Number.isInteger(v) || v < 0) return `${pid}の${name}が不正: ${v}`
        }
        for (const inst of [...p.field.spirits, ...nexusInstances(p), ...p.field.combinedBraves]) {
            if (!Number.isInteger(inst.cores) || inst.cores < 0) {
                return `${pid}の${inst.instanceId}のコアが不正: ${inst.cores}`
            }
        }
    }
    return null
}

// 保存則の違反件数（アサーション失敗とは別に数え、対話・非対話どちらでも落とす）
let invariantViolations = 0

// 発生源の見失い（エンジン側 GameState.findInstanceAnywhere が記録したもの）。
// act を通らないテスト（発火関数の直接呼び出し）のぶんは、次の act か最終集計で拾う
function reportLostLookups(label: string): void {
    for (const problem of new Set(takeLostLookups())) {
        invariantViolations++
        console.error(`  ❌ [見失い] ${problem}（${label}）`)
    }
}

function reportMissedPayAsks(label: string): void {
    for (const problem of new Set(takeMissedPayAsks())) {
        invariantViolations++
        console.error(`  ❌ [払う確認の聞き漏れ] ${problem}（${label}）`)
    }
}

// ブレイヴ召喚の合体先選択の聞き漏れ（エンジン側 summonPlacement が記録したもの）
function reportMissedBraveHostAsks(label: string): void {
    for (const problem of new Set(takeMissedBraveHostAsks())) {
        invariantViolations++
        console.error(`  ❌ [合体先選択の聞き漏れ] ${problem}（${label}）`)
    }
}

// 中断中の盤面変更ガード（エンジン側 GameState.checkNoMutationAfterSuspend が記録したもの）。
// handleAction を直接呼ぶ part では checkInvariants を通らないので、ランナーが part ごとにも呼ぶ（次の part の違反に見えたり、最後の part だと消えたりした）
export function reportMutationAfterSuspend(label: string): void {
    for (const problem of takeMutationAfterSuspend()) {
        invariantViolations++
        console.error(`  ❌ [中断ガード] ${problem}（${label}）`)
    }
    // バトルが終わったのに残っているもの（battleLeftovers.ts）。同じ場所で報告する
    for (const problem of new Set(takeLedger())) {
        invariantViolations++
        console.error(`  ❌ [帳簿] ${problem}（${label}）`)
    }
    for (const problem of new Set(takeBattleLeftovers())) {
        invariantViolations++
        console.error(`  ❌ [バトルの残り物] ${problem}（${label}）`)
    }
}

// コア数が負になった記録（エンジン側 GameState.clampNegativeCores が記録したもの）。
// 本番では0に戻すが、smoke では直さずここで落とす（#2399）
export function reportNegativeCores(label: string): void {
    for (const problem of takeNegativeCores()) {
        invariantViolations++
        console.error(`  ❌ [コア数] ${problem}（${label}）`)
    }
}

// part を1本だけ動かしたときも、落ちたら終了コードを 1 にする（0 のままだと、終了コードで見た確認が素通りする。2026-12-28 に part1908 を見逃した）
process.on("exit", () => {
    if (failed > 0 && !(INTERACTIVE)) process.exitCode = 1
})

// part を1本だけ動かしたときは、上のランナーの報告が無いので、終わるときに残りを出す（全体を回したときは空）
if (process.env.BS_DEBUG_CHECKS === "1") {
    process.on("exit", () => {
        const before = invariantViolations
        reportMutationAfterSuspend("終了時")
        reportNegativeCores("終了時")
        if (invariantViolations > before) process.exitCode = 1
    })
}

// 場の外の置き場に裏の面のカード番号が入っていないか（転醒編 Q1262・Q1293）
export function checkNoBackFaceOffField(state: GameState): string | null {
    const isBack = (id: string): boolean => {
        try {
            return isBackFace(getCard(id))
        } catch {
            return false
        }
    }
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = state.players[pid]
        const arrays: [string, readonly string[]][] = [
            ["デッキ", p.deck],
            ["手札", p.hand],
            ["トラッシュ", p.trashCards],
            ["除外", p.excludedCards],
            ["手元", p.tegamoto],
            ["裏向き手元", p.tegamotoFaceDown],
            ["フィールドに置かれたカード", p.kimeraCards],
        ]
        for (const [zoneName, list] of arrays) {
            for (const id of list) {
                if (isBack(id)) return `${pid}の${zoneName}に裏の面のカード番号がある: ${id}`
            }
        }
        if (p.burst !== null && isBack(p.burst)) {
            return `${pid}のバーストに裏の面のカード番号がある: ${p.burst}`
        }
        const fieldInsts = [
            ...p.field.spirits,
            ...p.field.ultimates,
            ...nexusInstances(p),
            ...p.field.combinedBraves,
            ...p.field.magics,
        ]
        for (const inst of fieldInsts) {
            for (const id of inst.kourinOrigins ?? []) {
                if (isBack(id)) return `${pid}の${inst.instanceId}の煌臨元に裏の面のカード番号がある: ${id}`
            }
            for (const id of inst.underCards ?? []) {
                if (isBack(id)) return `${pid}の${inst.instanceId}の下に裏の面のカード番号がある: ${id}`
            }
        }
    }
    for (const d of state.pendingReviveDestinations ?? []) {
        if (isBack(d.cardId)) return `${d.pid}の復活行き先待ちに裏の面のカード番号がある: ${d.cardId}`
    }
    if (state.pendingChoice?.reviveDestination && isBack(state.pendingChoice.reviveDestination.cardId)) {
        return `復活行き先選択に裏の面のカード番号がある: ${state.pendingChoice.reviveDestination.cardId}`
    }
    return null
}

function checkInvariants(state: GameState, before: number, label: string): void {
    reportMutationAfterSuspend(label)
    reportNegativeCores(label)
    reportLostLookups(label)
    reportMissedPayAsks(label)
    reportMissedBraveHostAsks(label)
    const after = countCards(state)
    if (after !== before) {
        invariantViolations++
        console.error(
            `  ❌ [保存則] カード総数が ${before} → ${after}（差${after - before}）に変化した（${label}）`,
        )
    }
    const coreProblem = checkCoreSanity(state)
    if (coreProblem) {
        invariantViolations++
        console.error(`  ❌ [保存則] ${coreProblem}（${label}）`)
    }
    const soulProblem = assertSoulCoreConsistent(state)
    if (soulProblem) {
        invariantViolations++
        console.error(`  ❌ [ソウルコア] ${soulProblem}（${label}）`)
    }
    const backFaceProblem = checkNoBackFaceOffField(state)
    if (backFaceProblem) {
        invariantViolations++
        console.error(`  ❌ [場の外の裏面] ${backFaceProblem}（${label}）`)
    }
}

// アクションの結果 第2メインステップに入っていたら（endTurn 直接・サイレントウォールの強制終了・
// BS15-X04 の追加ステップ後など）自動で抜けてターンを完走させる。テストはカード効果の検証が主で、
// 第2メインであえて止まりたいテストは engineEndTurn（PhaseManager から直接）を使う。
// （2026-10-06 ルール改訂。第2メインであえて止まりたいテストは engineEndTurn / handleAction を直接使う。
//  中間で pendingChoice が立ったら従来どおり呼び出し側で解決する）
function throughSecondMain(state: GameState): void {
    while (state.secondMainStep === true && state.pendingChoice === null && !state.winner) {
        // 強制終了は対戦相手のアクションから起きることもあるため、第2メインを抜けるのはターンプレイヤー。
        // 万が一エラーが出たら無限ループにならないよう抜ける
        if (handleAction(state, state.turnPlayer, { type: "endTurn" }) !== null) break
    }
}

function act(state: GameState, pid: PlayerId, action: GameAction): string | null {
    const label = `${pid}: ${action.type}`
    const before = countCards(state)
    // 聞き漏れの検査は handleAction を通った経路だけを見る。耐性の述語を直接呼ぶ単体テストの記録はここで捨てる
    takeMissedPayAsks()
    takeMissedBraveHostAsks()
    if (INTERACTIVE) {
        // 対話モードでは例外で走行を止めない（1件の異常で残り全パートが走らなくなるため）。
        // 例外そのものを異常として数え、次のアクションへ進む
        try {
            const error = handleAction(state, pid, action)
            throughSecondMain(state)
            if (error) console.log(`  （${label} → ${error}）`)
            drainPendingChoices(state, label)
            checkInvariants(state, before, label)
            return error
        } catch (e) {
            interactiveAnomalies++
            console.error(`  ❌ [対話] 例外: ${label} → ${(e as Error).message}`)
            state.pendingChoice = null
            return null
        }
    }
    const error = handleAction(state, pid, action)
    throughSecondMain(state)
    if (error) console.log(`  （${label} → ${error}）`)
    checkInvariants(state, before, label)
    return error
}

// フラッシュタイミング中はblock/takeLifeを宣言できない（実プレイの手順：アタック宣言→フラッシュ①→
// ブロック/ライフ受け宣言→フラッシュ②→解決）ため、isFlashTiming中は両者が連続パスするまで
// state.priorityPlayer側からpassを送って閉じる共通ヘルパー。エラーが出たらそのまま返す
function closeFlashTiming(state: GameState): string | null {
    while (state.isFlashTiming && state.battle) {
        const passError = act(state, state.priorityPlayer, { type: "pass" })
        if (passError) return passError
    }
    return null
}

// declareBlock は「フラッシュタイミング①を閉じてからブロックを宣言する」ヘルパー。
// isFlashTiming中ならまずpassを送って①を閉じ、そのうえでblockを実行する。
// エラーが出た場合はそのアクションのエラーをそのまま返す（actと同じ戻り値の形なので assert(... === null, ...) のまま使える）
function declareBlock(state: GameState, pid: PlayerId, instanceId: string): string | null {
    const closeError = closeFlashTiming(state)
    if (closeError) return closeError
    return act(state, pid, { type: "block", instanceId })
}

// ライフで受けるのはフラッシュ①終了後にのみ宣言でき、宣言した場でそのまま解決する
// （ブロックと違いフラッシュ②は開かない）。フラッシュ①を閉じてからtakeLifeを宣言するラッパー。
// エラーが出た場合はそのアクションのエラーをそのまま返す（actと同じ戻り値の形なので assert(... === null, ...) のまま使える）
function takeLifeAndResolve(state: GameState, pid: PlayerId): string | null {
    const closeError = closeFlashTiming(state)
    if (closeError) return closeError
    return act(state, pid, { type: "takeLife" })
}


// 対話モードで**テスト本体**が投げた例外（期待した位置にカードが無い等）。
// エンジンの異常（interactiveAnomalies）とは別に数える：こちらは選択結果が変わったことによる
// テストコードの前提崩れで、原則として想定内
let harnessErrors: string[] = []
export function noteHarnessError(partName: string, e: Error): void {
    harnessErrors.push(`${partName}: ${e.message}`)
}

// 全パート実行後にランナー（scripts/smoke.ts）から呼ぶ最終集計。
// 末尾で呼ぶ part もあるので、落ちていてもここで process.exit しない（残りの part が回らず、CI 1回で失敗が1つずつしか分からなかった。2026-12-28）
// 対話モードでは合否の基準が変わる（アサーション失敗は想定内。異常だけを落とす）
export function summary(): void {
    reportLostLookups("最終集計")
    takeMissedPayAsks() // act を通らない直接呼び出しの記録（実際の経路ではない）
    takeMissedBraveHostAsks()
    console.log("")
    if (INTERACTIVE) {
        console.log(
            `[対話モード] アサーション: 合格${passed}件 / 失敗${failed}件（選択結果が変わるため失敗は想定内）`,
        )
        console.log(`[対話モード] テスト本体の例外: ${harnessErrors.length}件（前提崩れ。想定内）`)
        for (const h of harnessErrors) console.log(`    - ${h}`)
        console.log(`[対話モード] 保存則違反: ${invariantViolations}件`)
        if (interactiveAnomalies > 0 || invariantViolations > 0) {
            console.error(
                `[対話モード] 異常${interactiveAnomalies}件（例外・再開不能・応答拒否）／保存則違反${invariantViolations}件`,
            )
            process.exitCode = 1
            return
        }
        console.log("[対話モード] 異常0件（例外なし・すべての選択待ちが解消・保存則を維持）")
        return
    }
    if (invariantViolations > 0) {
        console.error(`保存則違反が${invariantViolations}件あります（合格${passed}件／失敗${failed}件）`)
        process.exitCode = 1
        return
    }
    if (failed > 0) {
        console.error(`${failed}件の失敗があります（合格${passed}件）`)
        process.exitCode = 1
        return
    }
    console.log(`すべてのチェックに合格しました 🎉（${passed}件）`)
}

// 場にカードを置く。置き場（スピリット・アルティメット・ネクサス・創界神ネクサス）はカードの種類で決まる。
// 置き場を手で書くと、間違えても効かない効果に気づけない（BS50-066。2026-12-30）
export function putOnField(state: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, state.turn, cores)
    state.players[pid].field[fieldZoneOf(cardId)].push(inst)
    refreshLevelAsOverrides(state)
    return inst
}

// ターンを完走させる endTurn（2026-10-06 第2メインステップ導入にともなうラップ）。
// エンジンの endTurn はアタックステップ終了後、第2メインステップでプレイヤーへ返す。
// テストはカード効果の検証が主で、第2メインであえて止まる必要がある場合は engineEndTurn（PhaseManager から直接）を使う。
// 第2メイン開始のステップ誘発は通常どおり発火する（pendingChoice が立ったら従来どおり呼び出し側で解決する）
export function endTurn(state: GameState): void {
    engineEndTurn(state)
    while (state.secondMainStep === true && state.pendingChoice === null && !state.winner) engineEndTurn(state)
}

export {
    createGame,
    createInstance,
    currentLevel,
    draw,
    getCard,
    minLevelCores,
    validateDeckCards,
    viewFor,
    engineRunTurnStart,
    effectSources,
    instHasCost,
    instMinLevelCores,
    handleAction,
    destroyNexus,
    destroySpirit,
    effectiveBp,
    fireFieldEventTriggers,
    fireStepTriggers,
    fireSummonTrigger,
    fireTrigger,
    hasKeyword,
    placeBurst,
    refreshLevelAsOverrides,
    refreshSpirit,
    resolveFunsai,
    spiritHasFamily,
    spiritHasKeyword,
    effectiveCost,
    cardHasColor,
    canAwaken,
    costCantAct,
    hasArmorAgainst,
    DECK_RECIPES,
    DECK_SIZE,
    DECK_MIN_SIZE,
    assert,
    act,
    declareBlock,
    takeLifeAndResolve,
    takeMissedBraveHostAsks,
    runTurnStart,
    assertSoulCoreConsistent,
}
// 基礎BP（Lv の BP）に対する今の実効BPの増分。期間つき効果に加えて、常時効果（アタック／ブロックしている間の BP+ など）も含む
export function bpGainOf(state: GameState, inst: CardInstance): number {
    const pid = state.players.p1.field.spirits.includes(inst) ? "p1" : "p2"
    return effectiveBp(state, pid, inst) - (currentLevel(inst).bp - inst.tempBpBuff - (inst.battleBpBuff ?? 0))
}
// その個体に乗っている期間つきの BP+（ターン終了時まで・バトルの間の両方）。量が可変の BP+ は個体ではなくルールとして持つので足す
export function bpBuffOf(state: GameState, inst: CardInstance): number {
    const pid = state.players.p1.field.spirits.includes(inst) ? "p1" : "p2"
    return inst.tempBpBuff + (inst.battleBpBuff ?? 0) + timedRuleBp(state, pid, inst)
}
// その個体に期間つき効果の内容が掛かっているか（state.timedEffects。置き場に依存しないよう、テストはこれで確かめる）
export function timedHas(state: GameState, inst: CardInstance, type: TimedContent["type"], trigger?: string): boolean {
    return timedContentsOn(state, inst).some((c) => c.type === type && (trigger === undefined || ("trigger" in c && c.trigger === trigger)))
}
// テスト用：1体をこのターンの間 BP+ する（写しの tempBpBuff を直接書くと、作り直しで消える）
export function giveBp(state: GameState, inst: CardInstance, amount: number): void {
    recordBp(state, "p1", inst, amount, "turn")
}
// テスト用：1体に期間つき効果を記録する（写しを直接書くと、作り直しで消える）
export function giveTimed(state: GameState, inst: CardInstance, content: TimedContent, until: "turn" | "battle" = "turn", ownerPid: PlayerId = "p1"): void {
    recordTimed(state, { content: [content], target: { kind: "instance", instanceId: inst.instanceId }, until, ownerPid })
}
// テスト用：プレイヤーに期間つき効果を記録する（battleLock等、対象が個体でないもの用）
export function giveTimedToPlayer(state: GameState, pid: PlayerId, content: TimedContent, until: "turn" | "battle" = "battle"): void {
    recordTimed(state, { content: [content], target: { kind: "player", pid }, until, ownerPid: pid })
}
// テスト用：1体に掛かっている一定量の BP+ の記録を消す
export function clearBp(state: GameState, inst: CardInstance): void {
    state.timedEffects = state.timedEffects.filter(
        (r) => !(r.target.kind === "instance" && r.target.instanceId === inst.instanceId && r.content.some((c) => c.type === "bp")),
    )
    refreshLevelAsOverrides(state)
}
// このバトルに掛かっている内容（比べるもの・勝敗の逆転）
export function battleHas(state: GameState, type: "compareBy" | "invertBattleWinner" | "coresProtected", by?: "level" | "cores" | "cost"): boolean {
    return timedBattleContents(state).some((c) => c.type === type && (by === undefined || ("by" in c && c.by === by)))
}
// pid にこのターンの間の制約（playerRule）が掛かっているか
export function playerHas(state: GameState, pid: PlayerId, type: string): boolean {
    return timedPlayerRules(state, pid).some((c) => c.type === type)
}
// pid がこのバトルの間、フラッシュで手札を使えない／フラッシュ効果を使えない／バーストを発動できないか
export function lockedFor(state: GameState, pid: PlayerId, lock: "flash" | "allFlash" | "flashMagic" | "burst" | "magic"): boolean {
    if (lock === "allFlash" || lock === "flashMagic") return timedContentsFor(state, pid).some((c) => c.type === "battleLock" && c.lock === lock)
    return timedContentsFor(state, pid).some((c) => c.type === "battleLock" && c.lock === lock) || battleLockedByConstraint(state, pid, lock)
}
export type { CardInstance, GameAction, GameState, PlayerId }

// 効果召喚の「置くコアの数（Lv）」の待ちが出ていたら options[0]（Lv1）で答える。答えたら true
export function answerCoreLevel(state: GameState, pid: PlayerId): boolean {
    const pc = state.pendingChoice
    if (pc && pc.kind === "option" && (pc.options ?? [])[0]?.startsWith("コア")) {
        const err = act(state, pid, { type: "resolveChoice", option: pc.options![0]! })
        if (err) throw new Error(`置くコアの数への応答に失敗: ${err}`)
        return true
    }
    return false
}

// 「〜することで〜する」(pay)の払う確認が出ていたら承認で答える（出ていなければ何もしない）。
// ボタンの動詞はプロンプトに合わせて変わる（「オープンする」「戻す」等。#2185）ので、confirm の単一選択肢で答える。
// 相手の確認（鏡の回廊の「無効にする」等）まで拾わないよう、待ちの持ち主が pid のときだけ答える
export function answerPayConfirm(state: GameState, pid: PlayerId): void {
    const pc = state.pendingChoice
    if (pc && pc.pid === pid && pc.kind === "option" && pc.confirm === true && (pc.options ?? []).length === 1) {
        const err = act(state, pid, { type: "resolveChoice", option: pc.options![0]! })
        if (err) throw new Error(`払う確認への応答に失敗: ${err}`)
    }
}
