// 疲労の判定（画面とサーバーの共用部）：「疲労しない」「効果で疲労しない」と盤面耐性を1か所に置く
import type { CardInstance, CardType, Color, PlayerId } from "../../server/src/type"
import type { Board } from "../board"
import { hasGlobalConstraint } from "./constraints"
import { braveKindRules } from "./braveKind"
import { boardResistanceAgainst, isExhaustImmuneOnBoard } from "./resistance"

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
    if (cause.kind === "effect" && actorPid !== ownerPid && isExhaustImmuneOnBoard(board, ownerPid, target, sourceType)) {
        return "相手の効果で疲労しない"
    }
    // 効果による疲労だけが対象（アタック・ブロック宣言・コストは通す）
    if (cause.kind === "effect" && hasGlobalConstraint(board, "noExhaustByEffect")) return "効果では疲労しない"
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
    })
    return resisted ? resisted.label : null
}
