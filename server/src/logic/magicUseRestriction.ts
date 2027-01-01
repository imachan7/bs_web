// マジックの「使用」を止める効果・カード自身の使用制限の判定（タイミングとコスト以外）
import { FROM_HAND, type UseFrom } from "../../../shared/rules/handCardTax"
import { magicUseTaxDenial } from "./effectTax"
import { effectStoppedFor } from "../../../shared/rules/effectStop"
import type { CardData, Color, GameState, PaySource, PlayerId } from "../type"
import { findSpirit, getCard } from "./GameState"
import { oncePerTurnByNameDenial } from "../../../shared/rules/magicUse"
import { onlyUsableDenial, isMagicCard } from "../../../shared/rules"
import { hasMagicCostLock, hasMagicColorBan, hasMagicBanAll, hasMagicRestriction, oncePerTurnMagicLimitReached, ownFieldSymbolColors } from "../../../shared/cost"
import { magicUseBanKind, timedMagicLocked } from "../../../shared/rules"
import { magicConditionFailure } from "../../../shared/magicCondition"

// マジックの「使用」の制限（タイミング以外）。手札・手元からの使用と、効果による使用（magic/effectUse.ts）が共有する。
// 場の効果の制限・カード自身の「自分のターンでは使えない」「ターンに1回」・使用条件（RULES_BATSPI_WIKI §6。#510）
// taxFrom：使用税を見るときの使うカードの場所（省略時は fromHand が true なら手札）
export function magicUseRestriction(state: GameState, pid: PlayerId, card: CardData, useTiming: "main" | "flash" | "zeroCounter" | "paidZeroCounter", paySources?: PaySource[], fromHand = false, taxFrom?: UseFrom, flashTimingUse = false): string | null {
    const onlyBy = onlyUsableDenial(state, pid, card.cardId)
    if (onlyBy) return onlyBy
    // kind:"effectStop"（BS43-036-3）：手札耐性では防げない（Q6933）ので fromHand の免除を付けない
    if (effectStoppedFor(state, pid, card)) return "効果により、このマジックの効果は発揮されません"
    const player = state.players[pid]
    // battleLock "magic"（BS16-X06）：手札・手元どちらの経路でも「使用」自体を止める。バースト発動は別経路なので掛からない
    if (timedMagicLocked(state, pid, fromHand, card.cardId, taxFrom?.zone)) return "効果により、このバトルの間マジックを使用できません"
    // 色で止まったときは元の文言、コストで止まったときだけ色に触れない文言（#1207 差し戻し3）
    const banKind = magicUseBanKind(state, pid, card.colors, card.cost, fromHand)
    if (banKind === "color") return "効果により、この色のマジックは使用できません"
    if (banKind === "cost") return "効果により、このマジックは使用できません"
    // フィールドに発生源があれば、お互いターンに1回しかマジック（alsoAccel:true なら【アクセル】も合わせて）を使えない（プレイヤー制限：Q12118）
    if (oncePerTurnMagicLimitReached(state, pid, "magic")) {
        return "このターンはすでにマジックの効果を使用しているため使用できません"
    }
    if (hasMagicBanAll(state, pid, "magic", fromHand)) {
        return "効果により、手札のマジックカードを使用できません"
    }
    // 相手フィールドに発生源があれば、相手はターンに1回しかマジックカードを使用できない（バーストの発動は含まない Q19924）
    if (hasMagicRestriction(state, pid, "oncePerTurnOpponent", fromHand) && (state.magicUsedThisTurn[pid] ?? 0) >= 1) {
        return "このターンはすでにマジックカードを使用しているため使用できません"
    }
    // どちらかのフィールドに発生源があれば、お互い（opponentOnly指定時は相手のみ）指定コスト以下のマジックを使用できない
    if (hasMagicCostLock(state, card, fromHand ? pid : undefined, pid)) {
        return "このコストのマジックは、場の効果によって使用できません"
    }
    // どちらかのフィールドに発生源があれば、お互い（opponentOnly指定時は相手のみ）指定色のマジックを使用できない（BS19-066・BS35-065）
    if (hasMagicColorBan(state, card, fromHand ? pid : undefined, pid)) {
        return "この色のマジックは、場の効果によって使用できません"
    }
    // 相手フィールドに発生源があれば、マジックのコストはすべてリザーブから支払う（フィールドのコアを支払い元にできない）
    if (hasMagicRestriction(state, pid, "reserveOnlyOpponent") && (paySources ?? []).length > 0) {
        return "このマジックのコストはすべてリザーブから支払わなくてはなりません"
    }
    // 相手フィールドに発生源があれば、マジックのコストをスピリット上のコアでは支払えない
    // （reserveOnlyOpponentと違いネクサス上のコアは支払える。paySourcesはどちらのinstanceIdも受け付けるためfindSpiritで判定）
    if (
        hasMagicRestriction(state, pid, "noSpiritCoresOpponent") &&
        (paySources ?? []).some((src) => findSpirit(player, src.instanceId) !== undefined)
    ) {
        return "このマジックのコストは、相手のスピリット上のコアでは支払えません"
    }
    // 相手フィールドに発生源があれば、自分のフィールドのシンボル色と一致しない色のマジックは使用できない
    const fieldSymbolColors = ownFieldSymbolColors(state, pid)
    if (
        hasMagicRestriction(state, pid, "colorLockOpponent", fromHand) &&
        !card.colors.some((c) => fieldSymbolColors.has(c))
    ) {
        return "このマジックの色と一致するシンボルが自分のフィールドにないため使用できません"
    }

    // 相手フィールドに発生源があれば、**使用者のトラッシュにあるマジックカード**と同じ色を含むマジックは使用できない
    // （colorLockOpponent の裏返し）
    if (hasMagicRestriction(state, pid, "trashColorLockOpponent", fromHand)) {
        const lockedColors = new Set<Color>()
        for (const trashed of state.players[pid].trashCards) {
            const t = getCard(trashed)
            if (!isMagicCard(t, "trash", state, pid)) continue
            for (const c of t.colors) lockedColors.add(c)
        }
        if (card.colors.some((c) => lockedColors.has(c))) {
            return "自分のトラッシュにある同じ色のマジックがあるため、このマジックは使用できません"
        }
    }

    // ownTurnForbidden：発生源の持ち主のターン中はこのマジックを使用できない（battle/main どちらの経路でも宣言自体を拒否）
    if (
        state.turnPlayer === pid &&
        card.effects.some((e) => e.kind === "magic" && e.timing === useTiming && e.ownTurnForbidden)
    ) {
        return "このマジックは自分のターンでは使用できません"
    }
    // 「この効果は〜ないと使えない」（useCondition）：使う前に見る（2026-09-26 ユーザー確認）。使うことになる timing のエントリで判定する
    for (const e of card.effects) {
        if (e.kind !== "magic" || e.timing !== useTiming || !e.useCondition) continue
        const failure = magicConditionFailure(state, pid, e.useCondition)
        if (failure) return `${failure}ため、このマジックは使用できません`
    }
    // 「〜とき、〜する」（condition）も、そのタイミングの効果がすべて条件を満たさず不発になるなら使用できない
    // （2026-10-29 ユーザー指摘。対象がいないマジックと同じ考え方＝targetRequirement.ts）
    const useEntries = card.effects.filter((e) => e.kind === "magic" && e.timing === useTiming)
    const condFailures = useEntries.map((e) => (e.kind === "magic" && e.condition ? magicConditionFailure(state, pid, e.condition) : null))
    if (condFailures.length > 0 && condFailures.every((f) => f !== null)) return `${condFailures[0]}ため、このマジックは使用できません`
    if (card.effects.some((e) => e.kind === "magic" && e.timing === useTiming && e.oncePerTurnByName)) {
        const onceErr = oncePerTurnByNameDenial(state, pid, card.name, useTiming)
        if (onceErr) return onceErr
    }
    // blocksUse なマジック使用税（BS35-X02-1）：支払えなければマジックカード自体を使用できない（Q5825 の手札耐性は magicUseTaxDenial 内で判定）
    const taxDenial = magicUseTaxDenial(state, pid, taxFrom ?? (fromHand ? FROM_HAND : undefined), flashTimingUse)
    if (taxDenial) return taxDenial
    return null
}
