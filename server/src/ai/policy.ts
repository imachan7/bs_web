// 手の選び方の差し替え口。段階2の新旧比較（ai:bench --vs-old）で使う。
import type { GameState, GameView, PlayerId } from "../type"
import { battleSides } from "../../../shared/rules/battleSides"
import type { AiMove } from "./legalMoves"
import { pickBestMove, scoreMove } from "./evaluate"
import { lookaheadPick } from "./lookahead"
import { levelPick, planPick } from "./attackPlan"
import { blockPick } from "./blockPlan"
import { keepGuardPick } from "./keepGuard"
import { isSmartWastedMove, scoreSmartSpell } from "./smartFilter"
import { scoreSmartChoice } from "./choiceEval"
import { pickTacticalBlock, planTacticalAttacks } from "./damageCalc"
import { pickCorePlanMove } from "./corePlan"
import { analyzeDeckPlan, pickStrategicAttack, scoreTacticalMove, type DeckPlan } from "./strategy"

// pickState は先読み用（GameState を要る）。手を返したらそれを使い、null なら pick に任せる。
// pick の入力は GameView のまま（評価に GameState を渡さない原則）
export type AiPolicy = {
    pick(view: GameView, me: PlayerId, moves: AiMove[]): AiMove | null
    pickState?(state: GameState, me: PlayerId, moves: AiMove[]): AiMove | null
}

// 段階1完了時点の選び方。段階2で点を変えても、これは pickBestMove を呼び続ける（新しい点は別関数に足す）
// 旧は、バーストをセットせず、発動確認には（意味がなくても）従来どおり答える。リザーブだけで払う手だけを使う（場のコアを払う手と最低レベルの追加候補は落とす。段階1の手の集合）
export const OLD_POLICY: AiPolicy = {
    pick: (view, me, moves) =>
        pickBestMove(
            view,
            me,
            moves.filter((m) => m.action.type !== "setBurst" && !m.added).map(({ futile: _f, ...m }) => m),
        ),
}

// 旧方針に、先読みで確かな改善が出た手だけを上書きさせる（対象の手の種類は LOOKAHEAD_KINDS）
export const LOOKAHEAD_POLICY: AiPolicy = { pick: pickBestMove, pickState: lookaheadPick }

// バーストをセットし、意味のない発動は断る。場のコアも消滅させない範囲で支払いに使う。ライフ2の局面で旧の約2倍（2026-11-20）
export const BURST_POLICY: AiPolicy = { pick: pickBestMove }

// アタックの計画（attackPlan.ts）：取り切れる盤面だけ全員で行き、それ以外は BP で勝てて守り手が残る個体だけで行く。
// 基準 BURST_POLICY に構築済み 1200局 54.5〜57.9%、色デッキ 525局 57.9%（53.6〜62.2）（2026-11-20）
export const PLAN_POLICY: AiPolicy = { pick: planPick }

// ブロックかライフかを、アタッカーのシンボル数と残りのアタックで決める（blockPlan.ts）＋守っても負けるなら全員で行く。
// PLAN_POLICY に構築済み 4800局 50.8%（49.4〜52.2）・2400局 52.1%、色デッキ 52.0%。勝率の差は小さいが、受けると負けるのにライフで受ける手が消える（2026-11-20 ユーザー指示で採用）
export const BLOCK_POLICY: AiPolicy = { pick: blockPick }

// 無駄撃ちのマジックを撃たない（keepGuard.ts・spellFilter.ts）：守りのマジックを自分のターンに撃たない＋的のいない除去・自分だけ失うお互いの破壊を撃たない。
// BLOCK_POLICY に構築済み 4800局 49.5%（48.0〜50.9）で勝率の差は見えない。手が変わった局は 400局中 53局で、その局の勝率は約 64%（2026-11-20）
export const KEEP_GUARD_POLICY: AiPolicy = { pick: keepGuardPick }

// 相手の召喚の見込みを、相手が次のターンに使えるコア（リザーブ＋トラッシュ＋1＋このターンこちらが取りうるライフ）÷3体まで増やす（下限は従来の2体）。
// 手が変わるのは「相手のコアが多い盤面でアタックを控える」だけで、1600局中 110局。その局の勝率 61.8%（変わらなかった局 48.9%）。全体は 4800局 50.5%（2026-11-21）
export const SUMMON_POLICY: AiPolicy = { pick: (v, m, mv) => keepGuardPick(v, m, mv, { desperate: true, coreSummon: 3 }) }

// アタックステップに入る前に、リザーブとほかのスピリットの余りのコアを1体に移してレベルを上げ、計画（取り切れる・行ける個体の数）を良くする（attackPlan.ts の levelPick）。
// SUMMON_POLICY に構築済み 4800局 52.1%（50.7〜53.5）。手が変わった局は 800局中 約170局で、その局の勝率 56〜57%（2026-11-21）
const summonOpts = { desperate: true, coreSummon: 3 }
export const LEVEL_POLICY: AiPolicy = { pick: (v, m, mv) => levelPick(v, m, mv, (v2, m2, mv2) => keepGuardPick(v2, m2, mv2, summonOpts), summonOpts) }

function smartScoreMove(view: GameView, me: PlayerId, move: AiMove): number {
    if (move.futile) return 0
    if (move.action.type === "resolveChoice") return scoreSmartChoice(view, me, move.action)
    const spell = scoreSmartSpell(view, me, move)
    if (spell !== null) return spell
    return scoreMove(view, me, move)
}

function smartPickBest(view: GameView, me: PlayerId, moves: AiMove[]): AiMove | null {
    let best: AiMove | null = null
    let bestScore = Number.NEGATIVE_INFINITY
    for (const move of moves) {
        const score = smartScoreMove(view, me, move)
        if (score > bestScore) {
            best = move
            bestScore = score
        }
    }
    return best
}

export function smartSpellPick(view: GameView, me: PlayerId, moves: AiMove[]): AiMove | null {
    if (moves.length === 0) return null
    if (view.pendingChoice) return smartPickBest(view, me, moves)
    const filtered = moves.filter((m) => !isSmartWastedMove(view, me, m))
    const baseMoves = filtered.length > 0 ? filtered : moves

    if (view.battle && !view.isFlashTiming && battleSides(view).defenderPid === me) {
        return blockPick(view, me, baseMoves, summonOpts)
    }
    if (!view.battle && view.phase === "attack" && view.turnPlayer === me) {
        return planPick(view, me, baseMoves, summonOpts)
    }
    if (!view.battle && view.phase === "main" && view.turnPlayer === me) {
        return levelPick(view, me, baseMoves, smartPickBest, summonOpts)
    }
    return smartPickBest(view, me, baseMoves)
}

// Step 4: 無駄マジック・無駄起動の抑止＋選択待ち評価＋任意合体評価
export const SMART_SPELL_POLICY: AiPolicy = { pick: smartSpellPick }

function pickTacticalAttack(view: GameView, me: PlayerId, moves: AiMove[]): AiMove | null {
    const attacks = moves.filter((m) => m.action.type === "attack")
    if (attacks.length === 0) return smartPickBest(view, me, moves)
    const attackerIds = [...new Set(attacks.map((m) => (m.action as { instanceId: string }).instanceId))]
    const plan = planTacticalAttacks(view, me, attackerIds)
    const isAllowed = (m: AiMove) =>
        m.action.type !== "attack" || plan.allowed.has((m.action as { instanceId: string }).instanceId)
    const kept = moves.filter(isAllowed)
    if (kept.length === 0) return smartPickBest(view, me, moves)
    const pick = smartPickBest(view, me, kept)
    if (pick && pick.action.type !== "nextPhase" && pick.action.type !== "endTurn") return pick
    return smartPickBest(view, me, attacks.filter(isAllowed)) ?? pick
}

export function damageCorePick(view: GameView, me: PlayerId, moves: AiMove[]): AiMove | null {
    if (moves.length === 0) return null
    if (view.pendingChoice) return smartPickBest(view, me, moves)
    const filtered = moves.filter((m) => !isSmartWastedMove(view, me, m))
    const baseMoves = filtered.length > 0 ? filtered : moves

    if (view.battle && !view.isFlashTiming && battleSides(view).defenderPid === me) {
        return pickTacticalBlock(view, me, baseMoves) ?? smartPickBest(view, me, baseMoves)
    }
    if (!view.battle && view.phase === "attack" && view.turnPlayer === me) {
        return pickTacticalAttack(view, me, baseMoves)
    }
    if (!view.battle && view.phase === "main" && view.turnPlayer === me) {
        return pickCorePlanMove(view, me, baseMoves, smartPickBest(view, me, baseMoves))
    }
    return smartPickBest(view, me, baseMoves)
}

// Step 5: 厳密な戦闘BP・二部マッチング打点・Lv効果解禁の純粋コア配分
export const DAMAGE_CORE_POLICY: AiPolicy = { pick: damageCorePick }

function tacticalScoreMove(view: GameView, me: PlayerId, move: AiMove, plan: DeckPlan, allMoves: AiMove[]): number {
    if (move.futile) return 0
    if (move.action.type === "resolveChoice") return scoreSmartChoice(view, me, move.action)
    const tactical = scoreTacticalMove(view, me, move, plan, allMoves)
    if (tactical !== null) return tactical
    const spell = scoreSmartSpell(view, me, move)
    if (spell !== null) return spell
    return scoreMove(view, me, move)
}

function tacticalPickBest(view: GameView, me: PlayerId, moves: AiMove[], plan: DeckPlan): AiMove | null {
    let best: AiMove | null = null
    let bestScore = Number.NEGATIVE_INFINITY
    for (const move of moves) {
        const score = tacticalScoreMove(view, me, move, plan, moves)
        if (score > bestScore) {
            best = move
            bestScore = score
        }
    }
    return best
}

export function tacticalPick(view: GameView, me: PlayerId, moves: AiMove[]): AiMove | null {
    if (moves.length === 0) return null
    const plan = analyzeDeckPlan(view, me)
    if (view.pendingChoice) return tacticalPickBest(view, me, moves, plan)
    const filtered = moves.filter((m) => !isSmartWastedMove(view, me, m))
    const baseMoves = filtered.length > 0 ? filtered : moves

    if (view.battle && !view.isFlashTiming && battleSides(view).defenderPid === me) {
        return pickTacticalBlock(view, me, baseMoves) ?? tacticalPickBest(view, me, baseMoves, plan)
    }
    if (!view.battle && view.phase === "attack" && view.turnPlayer === me) {
        const atk = pickStrategicAttack(view, me, baseMoves, plan)
        if (atk) return atk
        const nonAttacks = baseMoves.filter((m) => m.action.type !== "attack")
        return tacticalPickBest(view, me, nonAttacks.length > 0 ? nonAttacks : baseMoves, plan)
    }
    if (!view.battle && view.phase === "main" && view.turnPlayer === me) {
        return pickCorePlanMove(view, me, baseMoves, tacticalPickBest(view, me, baseMoves, plan))
    }
    return tacticalPickBest(view, me, baseMoves, plan)
}

// Step 6: デッキ・カード役割別の戦術判断＋軽減連鎖展開＋【覚醒】＋アタック順序最適化
export const TACTICAL_POLICY: AiPolicy = { pick: tacticalPick }

// 本番の既定（旧基準との比較は ai:bench --vs-old で BS_AI_OLD=level または BS_AI_OLD=main を使う）
export const DEFAULT_POLICY: AiPolicy = TACTICAL_POLICY

// ai:bench --vs-old の新側（試す案）。基準を動かさないため、案は既存の pick 関数を書き換えず、新しい関数で手を足し引きしてここに差す
export const CANDIDATE_POLICY: AiPolicy = TACTICAL_POLICY
