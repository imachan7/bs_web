// 疲労の判定（画面とサーバーの共用部）：「疲労しない」「効果で疲労しない」と盤面耐性を1か所に置く
import type { CardInstance, CardType, Color, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { card } from "../cardDb"
import { noteCoverage } from "../coverage"
import { hasGlobalConstraint } from "./constraints"
import { braveKindRules } from "./braveKind"
import { entryActive } from "./effectStop"
import { instKind, currentLevel, effectSources, instColors } from "./level"
import type { Pierce } from "./pierce"
import { pierces } from "./pierce"
import { boardResistanceAgainst, continuousEffectReaches, isExhaustImmuneOnBoard } from "./resistance"

// 効果による疲労の発生源。色・種別が不明な経路（無色マジック等）も undefined を明示して書く
export interface ExhaustEffectSource {
    actorPid: PlayerId
    sourceType: CardType | undefined
    sourceColors: Color[] | undefined
    sourceInstanceId: string | undefined
    sourceCardId: string | undefined
    extraSourceTypes: CardType[] | undefined
    // 対象指定か範囲か。入口では決められないので呼び出し側が必須で渡す
    // （「相手の効果の対象にならない」は範囲効果を防がない）
    scope: "targeted" | "area"
    // 耐性の貫通（S1。LM18-G07・FP18-5）。対象にならない・付け替えは防げる。通常は null
    pierce: Pierce | null
}

export type ExhaustCause =
    // アタック・ブロック宣言。持ち主自身の操作で、相手限定の耐性は効かない
    | { kind: "declaration"; actorPid: PlayerId }
    // コスト支払い（起動コスト・置換コスト・肩代わり等）。発生源種別は疲労イベントの付帯情報用
    | { kind: "cost"; actorPid: PlayerId; sourceType: CardType | undefined; sourceInstanceId?: string | undefined; kyoshu?: true | undefined }
    // ルール処理・置換（の疲労など）。効果でもコストでもない
    | { kind: "rule"; actorPid: PlayerId; sourceType: CardType | undefined }
    | {
        kind: "effect"
        source: ExhaustEffectSource
        // による疲労の持ち主と個体。記録と ownBofuExhausted の発火に使う
        bofu?: { pid: PlayerId; instanceId: string | undefined } | undefined
        kyoshu?: true | undefined
        // exhaustPreventByPay の確認に「払わない」と答えた疲労の実行（再判定しない）
        skipPrevention?: true | undefined
    }

// 原因から疲労イベント・判定が読む実行者と発生源種別を取り出す
export function exhaustCauseActor(cause: ExhaustCause): { actorPid: PlayerId; sourceType: CardType | undefined } {
    return cause.kind === "effect"
        ? { actorPid: cause.source.actorPid, sourceType: cause.source.sourceType }
        : { actorPid: cause.actorPid, sourceType: cause.kind === "declaration" ? undefined : cause.sourceType }
}

// スピリット／アルティメット／ブレイヴの疲労禁止判定（盤面のみで完結する共通部）
export function spiritExhaustDenial(board: Board, ownerPid: PlayerId, target: CardInstance, cause: ExhaustCause): string | null {
    const { actorPid, sourceType } = exhaustCauseActor(cause)
    // 異魔神ブレイヴは疲労しない（効果ではなくルールのため打ち消せない。Q564・Q568・Q571）
    if (!braveKindRules(target.cardId).exhausts) return "異魔神ブレイヴは疲労しない"
    if (cause.kind === "effect" && !pierces(cause.source.pierce, null) && actorPid !== ownerPid && isExhaustImmuneOnBoard(board, ownerPid, target, sourceType, cause.source.pierce)) {
        return "相手の効果で疲労しない"
    }
    // 効果による疲労だけが対象（アタック・ブロック宣言・コストは通す）
    if (cause.kind === "effect" && !pierces(cause.source.pierce, null) && hasGlobalConstraint(board, "noExhaustByEffect")) return "効果では疲労しない"
    return null
}

// 効果による疲労が盤面耐性（装甲系統・効果耐性・対象にならない等）で防がれるなら理由を返す
export function exhaustBoardResistance(board: Board, ownerPid: PlayerId, target: CardInstance, cause: ExhaustCause): string | null {
    if (cause.kind !== "effect") return null
    const s = cause.source
    if (s.actorPid === ownerPid) return null
    const resisted = boardResistanceAgainst(board, ownerPid, target, {
        op: "exhaust",
        scope: s.scope,
        actorPid: s.actorPid,
        ...(s.sourceType !== undefined ? { sourceType: s.sourceType } : {}),
        ...(s.extraSourceTypes !== undefined ? { extraSourceTypes: s.extraSourceTypes } : {}),
        ...(s.sourceColors !== undefined ? { sourceColors: s.sourceColors } : {}),
        ...(s.sourceInstanceId !== undefined ? { sourceInstanceId: s.sourceInstanceId } : {}),
        ...(s.sourceCardId !== undefined ? { sourceCardId: s.sourceCardId } : {}),
        ...(s.pierce !== null ? { pierce: s.pierce } : {}),
    })
    return resisted ? resisted.label : null
}

// 「自分の効果で疲労する相手のスピリットすべてを、重疲労させる」（BSC32-003。Q12224〜Q12228）の置換元。
// 疲労の入口（exhaustSpirit）が1か所で聞く。重疲労化自体は発生源の効果なので、対象がその効果を受けない
// （【重装甲：緑】持ちを緑以外の効果で疲労させた場合。Q12225）なら置換しない。
// 原因は効果のほか、発生源自身の効果のコストとして相手を疲労させる場合（BSC32-003 Lv3 の払い方。Q12229）も含む。
// 宣言（ブロック。Q12228）・ルール処理は含まない。既疲労は入口で止まるのでここへ来ない（Q12224）
export function heavyExhaustConversionSource(
    board: Board,
    ownerPid: PlayerId,
    target: CardInstance,
    cause: ExhaustCause,
): CardInstance | null {
    if (instKind(target) !== "spirit") return null
    const actorPid = cause.kind === "effect" ? cause.source.actorPid : cause.kind === "cost" ? cause.actorPid : null
    if (actorPid === null || actorPid === ownerPid) return null
    for (const source of effectSources(board, actorPid)) {
        if (cause.kind === "cost" && cause.sourceInstanceId !== source.instanceId) continue
        const level = currentLevel(source).level
        for (const effect of card(source.cardId).effects) {
            if (effect.kind !== "globalConstraint" || effect.constraint.type !== "opponentSpiritExhaustBecomesHeavy") continue
            if (!entryActive(board, actorPid, source, effect, level)) continue
            if (
                !continuousEffectReaches(board, ownerPid, target, {
                    pid: actorPid,
                    type: card(source.cardId).type,
                    colors: instColors(source),
                    instanceId: source.instanceId,
                    cardId: source.cardId,
                })
            )
                continue
            noteCoverage(effect, "globalConstraint")
            return source
        }
    }
    return null
}
