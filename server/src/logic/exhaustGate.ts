// 疲労の問い合わせ：「疲労しない」「疲労させることができない」を1か所に集める（EFFECT_GATE.md §4 の 5d）
//
// 「〜されない／できない」は対象に取られることを防がない（10-30 の一般則）。疲労させる入口
// （exhaustSpirit／exhaustNexus）がここを聞き、コストの候補だけは呼び出し側が先に外す（canExhaustNexus）
//
// 疲労の原因（ExhaustCause）は入口の必須引数（#1641）。「actorPid 省略＝宣言・コスト」で
// 書き忘れと意図して通すが区別できず、装甲判定の漏れ（#1627・#1629）になったため、
// 宣言・コスト・ルール処理と効果を判別共用体で分け、効果は発生源（種別・色・個体・範囲）を
// 必須で持つ。入口は効果のとき盤面耐性（副作用なし）まで見る。迷彩・円卓の支払いは
// 対象確定の関門の仕事で、入口では resistanceAgainst を呼ばない（副作用の二重請求を避ける）
import { boardResistanceAgainst, hasNexusEffectImmunity, isExhaustImmuneOnBoard } from "../../../shared/rules/resistance"
import { hasGlobalConstraint, isImajinBrave } from "../../../shared/rules"
import type { CardInstance, CardType, Color, GameState, PlayerId } from "../type"
import { canExhaustNexus } from "./state/exhaust"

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

export interface ExhaustAttempt {
    ownerPid: PlayerId
    target: CardInstance
    cause: ExhaustCause
}

export function exhaustDenial(state: GameState, a: ExhaustAttempt): string | null {
    const { actorPid, sourceType } = exhaustCauseActor(a.cause)
    if (state.players[a.ownerPid].field.nexuses.includes(a.target)) {
        if (
            a.cause.kind === "effect" &&
            (hasNexusEffectImmunity(state, actorPid, sourceType, a.cause.source.extraSourceTypes, state.currentEffectSource?.burst) ||
                boardResistanceAgainst(state, a.ownerPid, a.target, {
                    op: "other",
                    scope: "area",
                    actorPid,
                    ...(sourceType !== undefined ? { sourceType } : {}),
                    ...(a.cause.source.extraSourceTypes !== undefined ? { extraSourceTypes: a.cause.source.extraSourceTypes } : {}),
                    ...(state.currentEffectSource?.burst === true ? { burst: true } : {}),
                }) !== null)
        ) {
            return "効果を受けない状態"
        }
        return canExhaustNexus(state, a.ownerPid) ? null : "相手のネクサスは疲労させられない"
    }
    // 異魔神ブレイヴは疲労しない（効果ではなくルールのため打ち消せない。Q564・Q568・Q571）
    if (isImajinBrave(a.target.cardId)) return "異魔神ブレイヴは疲労しない"
    if (a.cause.kind === "effect" && actorPid !== a.ownerPid && isExhaustImmuneOnBoard(state, a.ownerPid, a.target, sourceType)) {
        return "相手の効果で疲労しない"
    }
    // 効果による疲労だけが対象（アタック・ブロック宣言・コストは通す）
    if (a.cause.kind === "effect" && hasGlobalConstraint(state, "noExhaustByEffect")) return "効果では疲労しない"
    return null
}

// 入口の最後の砦：効果による疲労が盤面耐性（装甲系統・効果耐性・対象にならない等）で
// 防がれるなら理由を返す。候補側の絞り込みは残す（二重判定）。
// 自分の効果は相手限定の耐性に当たらないため見ない（自分の効果も受けない状態は候補側の既存判定のまま）
export function exhaustBoardResistance(state: GameState, ownerPid: PlayerId, target: CardInstance, cause: ExhaustCause): string | null {
    if (cause.kind !== "effect") return null
    const s = cause.source
    if (s.actorPid === ownerPid) return null
    const resisted = boardResistanceAgainst(state, ownerPid, target, {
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
