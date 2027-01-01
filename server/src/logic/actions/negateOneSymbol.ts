// F52B-9（BS52-064_B 黄の夢想神。Q23081〜Q23084）：
// 相手のスピリット/創界神ネクサスが持つシンボル1つを選び、このターンの間ないものとして扱う。
// シンボル固定ではなく選んだ1つの由来だけを打ち消すため、後から追加されたシンボルは増え（Q23082）、
// シンボル0の個体は選べず（Q23083）、ブレイヴ分離や追加効果終了で別のシンボルが減ることもない（Q23084）
import { COLOR_LABELS } from "../../../../data/constants"
import { boardResistanceAgainst } from "../../../../shared/rules/resistance"
import { symbolUnitsWithOrigin } from "../../../../shared/rules/symbols"
import { canBeTargeted } from "../../../../shared/rules/waiting"
import type { CardInstance, EffectAction, GameState, PlayerId, SymbolMark, SymbolNegateOrigin } from "../../type"
import { getCard, log, opponentOf } from "../GameState"
import { recordTimed } from "../state/continuous"
import { requestChoice } from "../targeting"
import { attemptOf } from "./filter"
import type { ActionHandler, ActionRegistry } from "./types"

type NegateOneSymbolAction = Extract<EffectAction, { type: "negateOneSymbol" }>

function symbolMarkLabel(m: SymbolMark): string {
    if (m === "ultimate") return "究極"
    if (m === "god") return "神"
    return COLOR_LABELS[m]
}

function entryLabel(index: number, marks: SymbolMark[], origin: SymbolNegateOrigin): string {
    const colorText = marks.map(symbolMarkLabel).join("/")
    const suffix =
        origin.kind === "brave"
            ? "（ブレイヴ）"
            : origin.kind === "continuousAdded" || origin.kind === "timedAdded" || origin.kind === "summonAdded"
              ? "（追加）"
              : ""
    return `${index + 1}: ${colorText}${suffix}`
}

function negatableCandidates(
    state: GameState,
    owner: PlayerId,
    opp: PlayerId,
    action: NegateOneSymbolAction,
    attempt: ReturnType<typeof attemptOf>,
): CardInstance[] {
    const pool: CardInstance[] = []
    if (action.kinds.includes("spirit")) pool.push(...state.players[opp].field.spirits)
    if (action.kinds.includes("grandwalker")) pool.push(...state.players[opp].field.grandwalkers)
    return pool.filter((inst) => {
        if (!canBeTargeted(state, inst)) return false
        if (boardResistanceAgainst(state, opp, inst, attempt) !== null) return false
        return symbolUnitsWithOrigin(inst).entries.length > 0
    })
}

export function hasNegatableSymbolTarget(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    action: NegateOneSymbolAction,
): boolean {
    const opp = opponentOf(owner)
    const src = state.currentEffectSource
    const attempt = {
        op: "other" as const,
        scope: "targeted" as const,
        actorPid: owner,
        ...(src?.type !== undefined ? { sourceType: src.type } : self ? { sourceType: getCard(self.cardId).type } : {}),
        ...(src?.colors !== undefined ? { sourceColors: src.colors } : self ? { sourceColors: getCard(self.cardId).colors } : {}),
        ...(src?.instanceId !== undefined ? { sourceInstanceId: src.instanceId } : self ? { sourceInstanceId: self.instanceId } : {}),
        ...(src?.cardId !== undefined ? { sourceCardId: src.cardId } : self ? { sourceCardId: self.cardId } : {}),
    }
    return negatableCandidates(state, owner, opp, action, attempt).length > 0
}

function choiceSourceExtra(state: GameState, self: CardInstance | null): { sourceCardId?: string; effectDefId?: string } {
    const src = state.currentEffectSource
    const sourceCardId = src?.cardId ?? self?.cardId
    const effectDefId = src?.effectDefId
    return {
        ...(sourceCardId !== undefined ? { sourceCardId } : {}),
        ...(effectDefId !== undefined ? { effectDefId } : {}),
    }
}

const negateOneSymbolHandler: ActionHandler<"negateOneSymbol"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId, chosenOption } = ctx
    const attempt = attemptOf(ctx, "other", "targeted")
    const candidates = negatableCandidates(state, owner, opp, action, attempt)

    let target: CardInstance | undefined
    if (action.chosenInstanceId !== undefined) {
        target = candidates.find((c) => c.instanceId === action.chosenInstanceId)
    } else if (targetInstanceId !== undefined) {
        target = candidates.find((c) => c.instanceId === targetInstanceId)
    } else {
        if (candidates.length === 0) {
            log(state, `${sourceName}：シンボルを持つ対象がいなかった。`)
            return
        }
        if (state.interactiveTargets && candidates.length > 1) {
            requestChoice(
                state,
                owner,
                "シンボルをないものとして扱う相手のスピリット/創界神ネクサスを選んでください",
                candidates.map((c) => c.instanceId),
                false,
                action,
                self,
                "target",
                undefined,
                undefined,
                undefined,
                choiceSourceExtra(state, self),
            )
            return
        }
        target = candidates[0]
    }

    if (target === undefined) {
        log(state, `${sourceName}：シンボルを持つ対象がいなかった。`)
        return
    }

    const entries = symbolUnitsWithOrigin(target).entries
    if (entries.length === 0) {
        log(state, `${sourceName}：${getCard(target.cardId).name}にシンボルがなかった。`)
        return
    }

    const labels = entries.map((e, i) => entryLabel(i, e.marks, e.origin))
    let pickedIdx = 0
    if (entries.length > 1 && state.interactiveTargets) {
        if (chosenOption === undefined) {
            requestChoice(
                state,
                owner,
                `${getCard(target.cardId).name}のどのシンボルをないものとして扱いますか？`,
                [],
                false,
                { ...action, chosenInstanceId: target.instanceId },
                self,
                "option",
                labels,
                undefined,
                undefined,
                choiceSourceExtra(state, self),
            )
            return
        }
        const idx = labels.indexOf(chosenOption)
        if (idx < 0) return
        pickedIdx = idx
    }

    const picked = entries[pickedIdx]!
    recordTimed(state, {
        content: [{ type: "symbolNegateOne", origin: picked.origin }],
        target: { kind: "instance", instanceId: target.instanceId },
        until: action.duration,
        ownerPid: owner,
    })
    log(
        state,
        `${sourceName}：${getCard(target.cardId).name}のシンボル（${picked.marks.map(symbolMarkLabel).join("/")}）1つをこのターンの間ないものとして扱う。`,
    )
}

const handlers: Pick<ActionRegistry, "negateOneSymbol"> = {
    negateOneSymbol: negateOneSymbolHandler,
}

export default handlers
