// 概念: kind:"braveFreeSummonByCoreTrash"（BS23-X05）。手札/手元のブレイヴを、リザーブのコア1個をトラッシュに置いて無償で召喚する
import { payCoresToTrash } from "./soulCore"
import { effectSources, currentLevel } from "../../../shared/rules"
import { instColors } from "../../../shared/rules/level"
import { entryActive } from "../../../shared/rules/effectStop"
import { noteCoverage } from "../../../shared/coverage"
import type { GameAction, GameState, PlayerId } from "../type"
import { getCard, log, noteBraveHostChoice, summonMinCores, suspend } from "./GameState"
import { summonFreeFromHandIndex } from "./EffectModules"
import { canPayFreeSummonSurcharge } from "./summonSurcharge"
import { summonDenial } from "./summonGate"
import { addToHand } from "./zones/hand"

type SummonAction = Extract<GameAction, { type: "summon" }>

function braveFreeSource(state: GameState, pid: PlayerId) {
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "braveFreeSummonByCoreTrash") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            noteCoverage(effect, "braveFreeSummonByCoreTrash")
            return source
        }
    }
    return null
}

// undefined＝この経路には乗らない（通常の召喚へ進む）。null／文字列＝この経路で処理した結果（文字列は拒否理由）
export function tryBraveFreeSummon(state: GameState, pid: PlayerId, action: SummonAction): string | null | undefined {
    if (action.braveFreeChoice === false) return undefined
    if (state.winner || state.phase !== "main" || state.turnPlayer !== pid || state.isFlashTiming) return undefined
    if (action.substituteInstanceId !== undefined || action.altSummonNexusInstanceIds !== undefined || (action.level ?? 1) > 1) return undefined
    const player = state.players[pid]
    // どの置き場の何番目かを明示して読む（裏向き手元の番号を手札の番号として読み替えない。#2559）
    const origin = action.fromTegamotoFaceDown
        ? ({ zone: "tegamotoFaceDown", index: action.handIndex } as const)
        : action.fromTegamoto
          ? ({ zone: "tegamoto", index: action.handIndex } as const)
          : ({ zone: "hand", index: action.handIndex } as const)
    const cardId = origin.zone === "tegamotoFaceDown" ? player.tegamotoFaceDown[origin.index] : origin.zone === "tegamoto" ? player.tegamoto[origin.index] : player.hand[origin.index]
    if (cardId === undefined || getCard(cardId).type !== "brave") return undefined
    const source = braveFreeSource(state, pid)
    if (source === null) return undefined
    const card = getCard(cardId)
    // 効果による召喚の禁止・1コスト以上支払う縛り（X07。Q4611）はここで弾き、通常の召喚に任せる
    if (summonDenial(state, { pid, cardId, from: "hand", cause: "effect", braveTargetInstanceId: action.braveTargetInstanceId }) !== null) return undefined
    const maintain = action.braveTargetInstanceId !== undefined ? 0 : summonMinCores(state, pid, card)
    player.reserve -= 1
    const affordable = player.reserve >= maintain && canPayFreeSummonSurcharge(state, pid, card, maintain, false, false, undefined, instColors(source), undefined)
    player.reserve += 1
    if (!affordable) return undefined

    if (action.braveFreeChoice === undefined && state.interactiveTargets) {
        suspend(state, {
            pid,
            kind: "option",
            prompt: `${card.name}：リザーブのコア1個をトラッシュに置いて、コストを支払わずに召喚しますか？`,
            candidates: [],
            options: ["コア1個をトラッシュに置き、コストを支払わずに召喚する", "通常どおり召喚する"],
            optional: false,
            sokuFreeChoice: {
                handIndex: action.handIndex,
                braveFree: true,
                ...(origin.zone === "tegamotoFaceDown" ? { fromTegamotoFaceDown: true as const } : origin.zone === "tegamoto" ? { fromTegamoto: true as const } : {}),
                ...(action.level !== undefined ? { level: action.level } : {}),
                ...(action.paySources !== undefined ? { paySources: action.paySources } : {}),
                ...(action.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: action.braveTargetInstanceId } : {}),
            },
            action: { type: "noop" },
            selfInstanceId: null,
        })
        return null
    }

    let handIndex = action.handIndex
    if (origin.zone !== "hand") {
        if (origin.zone === "tegamotoFaceDown") player.tegamotoFaceDown.splice(origin.index, 1)
        else player.tegamoto.splice(origin.index, 1)
        addToHand(state, pid, [cardId], { noGainReason: "tempProxy" })
        handIndex = player.hand.length - 1
    }
    // プレイヤー自身の召喚操作（合体先は画面で決めて braveTargetInstanceId に入ってくる）
    noteBraveHostChoice(pid, cardId)
    payCoresToTrash(player, 1)
    log(state, `${player.name}は${getCard(source.cardId).name}の効果で、リザーブのコア1個をトラッシュに置き、${card.name}をコストを支払わずに召喚する。`)
    summonFreeFromHandIndex(state, pid, getCard(source.cardId).name, handIndex, undefined, {
        skipOnSummon: true,
        ...(action.braveTargetInstanceId !== undefined ? { braveTargetInstanceId: action.braveTargetInstanceId } : {}),
        // プレイヤー自身の召喚操作で合体先は決まっている（#1476）
        braveChoice: action.braveTargetInstanceId !== undefined ? { hostId: action.braveTargetInstanceId } : ("spirit" as const),
    })
    return null
}
