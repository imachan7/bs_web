// C15B-15（CB15-079 ストライクウィザード）：条件に合う自分のスピリット（合体ブレイヴ含む）の色の中から1色を指定し、このマジックの色をその1色のみとして扱って then を解決する（Q26355・Q26356）
import { instColors, matchesTarget } from "../../../../shared/rules"
import type { ActionHandler, ActionRegistry } from "./types"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import type { Color } from "../../type"
import { log } from "../GameState"
import { requestChoice, resolveAction } from "../EffectModules"

const ALL_COLORS: Color[] = ["red", "purple", "green", "white", "yellow", "blue"]
const COLOR_LABEL: Record<Color, string> = {
    red: "赤",
    purple: "紫",
    green: "緑",
    white: "白",
    yellow: "黄",
    blue: "青",
}

const withChosenSpiritColorHandler: ActionHandler<"withChosenSpiritColor"> = (ctx, action) => {
    const { state, owner, self, sourceName, sourceCardId, srcColors, srcType, chosenOption } = ctx
    const found = new Set<Color>()
    const filter = action.filter ? normalizeFilter(ctx, action) : undefined
    if (filter === SELF_REQUIRED) return
    for (const s of state.players[owner].field.spirits) {
        if (filter && !matchesTarget(state, owner, s, filter, self?.instanceId)) continue
        for (const c of instColors(s)) found.add(c)
    }
    const available = ALL_COLORS.filter((c) => found.has(c))
    if (available.length === 0) {
        // 条件に合う自スピリットがいなければ元の色のまま解決
        resolveAction(state, owner, self, action.then, undefined, srcColors, srcType, undefined, undefined, sourceCardId)
        return
    }
    let picked: Color | undefined
    if (chosenOption !== undefined) {
        picked = available.find((c) => COLOR_LABEL[c] === chosenOption || c === chosenOption)
    } else if (available.length >= 2 && state.interactiveTargets) {
        requestChoice(
            state,
            owner,
            `${sourceName}：このマジックの色として扱う色を選んでください`,
            [],
            false,
            action,
            self,
            "option",
            available.map((c) => COLOR_LABEL[c]),
        )
        return
    } else {
        picked = available[0]
    }
    if (picked === undefined) return
    log(state, `${sourceName}：このマジックの色を${COLOR_LABEL[picked]}として扱う。`)
    // 元の色を含めず指定色1色のみを sourceColors として解決する（Q26356）
    const prevColors = state.currentEffectSource?.colors
    if (state.currentEffectSource) state.currentEffectSource.colors = [picked]
    resolveAction(state, owner, self, action.then, undefined, [picked], srcType, undefined, undefined, sourceCardId)
    if (state.currentEffectSource && state.pendingChoice === null) {
        if (prevColors !== undefined) state.currentEffectSource.colors = prevColors
    }
}

export default {
    withChosenSpiritColor: withChosenSpiritColorHandler,
} satisfies Partial<ActionRegistry>
