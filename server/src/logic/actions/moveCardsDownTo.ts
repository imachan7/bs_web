// F51-22（BS51-060・Q8102・Q29881）：手札が downToOrLess 枚以下になるように、非公開のまま選んだ順でデッキの下に戻す処理
import type { CardInstance, GameState, MoveCardsAction, PlayerId } from "../../type"
import { suspend } from "../GameState"

export interface MoveCardsDownToArgs {
    state: GameState
    owner: PlayerId
    chooser: PlayerId
    zonePid: PlayerId
    zoneLen: number
    self: CardInstance | null
    sourceName: string
    limit: number
    picked: number[]
    chosenCardIndex: number | undefined
    action: MoveCardsAction
    cardZone: "hand" | "trash" | "tegamoto" | "reveal" | "deck" | "burst"
    choosable: (exclude: number[]) => number[]
    withPicked: (next: number[]) => MoveCardsAction
    finish: (indices: number[]) => void
}

export function resolveMoveCardsDownToOrLess(args: MoveCardsDownToArgs): void {
    const { state, owner, chooser, zonePid, zoneLen, self, sourceName, limit, picked, chosenCardIndex, action, cardZone, choosable, withPicked, finish } = args
    const ask = (soFar: number[]): void => {
        const cands = choosable(soFar)
        if (cands.length === 0) {
            finish(soFar)
            return
        }
        const remainingAfter = zoneLen - soFar.length
        const mustPick = remainingAfter > limit
        suspend(state, {
            pid: chooser,
            kind: "card",
            prompt: mustPick
                ? `${sourceName}：手札が${limit}枚以下になるようにデッキの下に戻すカードを選んでください（選んだ順に戻ります。あと最低${remainingAfter - limit}枚）`
                : `${sourceName}：さらにデッキの下に戻すカードを選びますか？（選んだ順に戻ります。現在${soFar.length}枚選択済み）`,
            candidates: [],
            cardZone,
            cardOwner: zonePid,
            cardIndices: cands,
            optional: !mustPick,
            ...(!mustPick ? { resolveOnSkip: true } : {}),
            action: withPicked(soFar),
            selfInstanceId: self ? self.instanceId : null,
            ...(chooser !== owner ? { actorPid: owner } : {}),
        })
    }
    if (state.interactiveTargets) {
        if (chosenCardIndex !== undefined) {
            ask([...picked, chosenCardIndex])
            return
        }
        if ("picked" in action && action.picked !== undefined) {
            finish(picked)
            return
        }
        ask(picked)
        return
    }
    const need = Math.max(0, zoneLen - limit)
    finish([...picked, ...choosable(picked).reverse().slice(0, need)])
}
