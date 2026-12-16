// 期間つき効果の記録の読み取り（constraints.ts から分割。docs/design/TIMED_EFFECTS.md）
import { cardIsType } from "./magicAs"
import type { CardInstance, Color, Keyword, PlayerId, PlayerRuleDef, TimedContent, TimedRecord } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { checkAuraCondition } from "./bp"
import { bravesOf, battlers } from "./level"
import { whileEntryHolds } from "./effectStop"
import { handIgnoresBan } from "./handImmunity"
import { continuousEffectReaches } from "./resistance"
import { handSizeOf } from "./symbols"
import { matchesTarget } from "./targetFilter"

// この個体にいま掛かっている期間つき効果の内容（docs/design/TIMED_EFFECTS.md）。1体指定と「すべて」の両方を追加順に返す。
// 「すべて」は判定のたびに照合するので、効果の解決後に場に出たスピリットにも効く（2026-09-24 ユーザー確認）
export function hasTimedUnblockable(board: Board, inst: CardInstance): boolean {
    return timedContentsOn(board, inst).some((c) => c.type === "unblockable")
}

export function timedContentsOn(board: Board, inst: CardInstance): TimedContent[] {
    return timedRecordsOn(board, inst).flatMap((r) => r.content)
}

// この個体（アルティメット）に掛かっている uTriggerDestroyBpBonus の合計。destroyBpThresholdBonus の期間つき版（SJ14-27-3）。
// 数値で書かれた上限のときだけ乗る（forUltimate と同じ条件は呼び出し側で見る）
export function uTriggerDestroyBpBonusOn(board: Board, inst: CardInstance | undefined): number {
    if (inst === undefined) return 0
    return timedContentsOn(board, inst).reduce((n, c) => (c.type === "uTriggerDestroyBpBonus" ? n + c.amount : n), 0)
}

// 記録を出した側（ownerPid）が要る判定のために、当たった記録そのものを記録順で返す
// resist：相手の「すべて」の記録を、この個体の【装甲】などで防げるなら外す（バキュームシンボル。2026-11-12）。
// 耐性の判定の内側（付与された【装甲】を読む timedKeywords）は false で呼ぶ（回り続けないため）
// pick：当たり判定（matchesTarget）より前に記録を絞る。キーワードを読む経路（timedKeywords）が
// 当たり判定の中で自分を呼び直して無限に回るのを、キーワードを含まない記録について止める（BSC05-028）
export function timedRecordsOn(
    board: Board,
    inst: CardInstance,
    resist = true,
    pick?: (r: Board["timedEffects"][number]) => boolean,
): Board["timedEffects"] {
    const p1 = board.players.p1.field
    const pid: PlayerId = p1.spirits.includes(inst) || p1.nexuses.includes(inst) || p1.ultimates.includes(inst) ? "p1" : "p2"
    // 「〜のスピリットすべて」の記録はスピリットにだけ当たる（ネクサスは1体指定の記録か、levelCostUp の nexus 指定でだけ受ける）。
    // アルティメットも当たる：kinds の絞り込みは matchesTarget（既定は spirit のみ）が担うので、
    // kinds に ultimate を含まない既存の記録の到達範囲は変わらない（BS29-051-3/051-4 が初の「すべて」＋ultimate 記録）。
    const isSpirit = board.players[pid].field.spirits.includes(inst)
    const isNexus = board.players[pid].field.nexuses.includes(inst)
    const isUltimate = board.players[pid].field.ultimates.includes(inst)
    return board.timedEffects.filter((r) => {
        // N10：その個体への適用だけ無効化された記録は当たらない
        if (r.negatedFor?.some((n) => n.instanceId === inst.instanceId && n.untilTurn === board.turn)) return false
        if (pick && !pick(r)) return false
        if (!whileEntryHolds(board, r)) return false
        if (r.whileCondition !== undefined && !checkAuraCondition(board, r.ownerPid, r.whileCondition)) return false
        const t = r.target
        return t.kind === "instance"
            ? t.instanceId === inst.instanceId
            : t.kind === "braveHost"
              ? bravesOf(board.players[pid], inst).some((b) => b.instanceId === t.braveInstanceId)
              : t.kind === "rule" &&
                (r.content.some((c) => c.type === "levelCostUp" && c.nexus === true) ? isNexus : isSpirit || isUltimate) &&
                (t.pid === undefined || t.pid === pid) &&
                matchesTarget(board, pid, inst, t.filter, t.selfInstanceId) &&
                (!resist || continuousEffectReaches(board, pid, inst, { pid: r.ownerPid, type: r.sourceType, colors: r.sourceColors, ...(r.sourceInstanceId !== undefined ? { instanceId: r.sourceInstanceId } : {}), ...(r.sourceCardId !== undefined ? { cardId: r.sourceCardId } : {}) }))
    })
}

// この個体に期間つき効果で与えられたキーワード（colors＝【装甲】の色）
export function timedKeywords(board: Board, inst: CardInstance): { keyword: Keyword; colors?: Color[]; count?: number }[] {
    return timedRecordsOn(board, inst, false, (r) => r.content.some((c) => c.type === "keyword"))
        .flatMap((r) => r.content)
        .flatMap((c) => (c.type === "keyword" ? [c] : []))
}

// このプレイヤーに掛かっている期間つき効果の記録
// fromHand：手札のカードを使えるかを見るとき true（handIgnoresBan）
export function timedRecordsFor(board: Board, pid: PlayerId, fromHand = false): TimedRecord[] {
    const open = isBeforeBlockWindow(board)
    return board.timedEffects.filter((r) =>
        r.target.kind === "player" && r.target.pid === pid && (r.until !== "beforeBlock" || open) && whileEntryHolds(board, r) && (r.whileCondition === undefined || checkAuraCondition(board, r.ownerPid, r.whileCondition)) && !handIgnoresBan(board, pid, fromHand, r.ownerPid, r.sourceType),
    )
}

// このプレイヤーに掛かっている期間つき効果の内容
// fromHand：手札のカードを使えるかを見るとき true（handIgnoresBan）
export function timedContentsFor(board: Board, pid: PlayerId, fromHand = false): TimedContent[] {
    return timedRecordsFor(board, pid, fromHand).flatMap((r) => r.content)
}

// ブロック宣言前のフラッシュタイミングか。ブロックされずにライフで受ける場合はその場でバトルが終わるので、
// battle があって blockerInstanceId が空の間がそのまま「ブロック前」になる
export function isBeforeBlockWindow(board: Board): boolean {
    return !!board.battle && board.battle.blockerInstanceId === null
}

// 手札のカードを使えない期間つき制約（cantUseHandCardsForPid）に掛かるか。掛かるなら理由、掛からなければ null
export function handCardBanned(board: Board, pid: PlayerId, cardId: string): string | null {
    const data = card(cardId)
    for (const c of timedPlayerRules(board, pid, true)) {
        if (c.type !== "cantUseHandCardsForPid") continue
        if (c.cardType !== undefined && !cardIsType(board, pid, data, c.cardType)) continue
        if (c.minCost !== undefined && data.cost < c.minCost) continue
        if (c.allowedColor !== undefined && data.colors.includes(c.allowedColor)) continue
        // bannedColors は置く時点（timedEffect.ts）で"last"を具体色へ解決済みなので、ここでは配列のみ来る
        if (Array.isArray(c.bannedColors) && !c.bannedColors.some((col) => data.colors.includes(col))) continue
        return "効果により、このカードは使えません"
    }
    return null
}

// useWindow:"beforeBlock" のマジックを、いまの場面で使えるか。使えないなら理由
export function magicUseWindowDenial(board: Board, pid: PlayerId, cardId: string, useTiming: "main" | "flash"): string | null {
    const entries = card(cardId).effects.filter((e) => e.kind === "magic" && e.timing === useTiming)
    if (entries.length === 0 || !entries.every((e) => e.kind === "magic" && e.useWindow === "beforeBlock")) return null
    const attackerId = board.battle?.attackerInstanceId
    const attackerPid = battlers(board.players.p1).some((s) => s.instanceId === attackerId) ? "p1" : "p2"
    if (!isBeforeBlockWindow(board) || attackerPid === pid) return "このマジックは相手のアタックのブロック前のフラッシュタイミングでしか使用できません"
    return null
}

// このプレイヤーに掛かっている「このターンの間」の制約
export function timedPlayerRules(board: Board, pid: PlayerId, fromHand = false): PlayerRuleDef[] {
    return timedContentsFor(board, pid, fromHand).flatMap((c) => (c.type === "playerRule" && (c.activeWhile === undefined || handSizeOf(board.players[pid]) >= c.activeWhile.handAtLeast) ? [c.rule] : []))
}

// このバトルの解決方法（比べるもの・勝敗の逆転）
export function timedBattleContents(board: Board): TimedContent[] {
    return board.timedEffects.flatMap((r) => (r.target.kind === "battle" ? r.content : []))
}

