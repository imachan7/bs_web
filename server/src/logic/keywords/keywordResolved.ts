// の解決完了の出来事（fieldEvent "ownKeywordResolved"。§4.2 F、#1567）。
//
// エントリの解決を keywordResolvedWrap で包み、末尾の keywordResolvedAfter で出来事を起こす。
// 包んだ列は「オープンできる」の確認の内側に入るので、断ったら出来事は起きない
// （発揮していない。2026-12-19 ユーザー確認）。
//
// オープンした札・トラッシュに置かれた札・召喚した個体は、解決の前後の差分では
// 推し量らない。包みが記録（KeywordResolvedRecord）を1つ作り、内側の revealOpen／
// moveCards と末尾の keywordResolvedAfter に同じ参照を渡す。それぞれのハンドラが
// その時点で記録へ書き、keywordResolvedAfter は読むだけ。残りをデッキに戻す修飾
// （§4.2 E）で戻した札もオープンした札に入り、途中で場を離れた個体も数えられる。
// 召喚したスピリットの召喚時効果は効果の出口（派生の列）で解決されるため、この出来事の
// 誘発も同じ列に並び、ターンプレイヤーが順序を決める（Q5920）。
// その解決の途中で場に出た個体は発生源にならない（BS36-X05 がオープンされて召喚されても
// そののトラッシュは戻せない。Q5952）ので、記録の arrivedInstanceIds を除く。
import type { ActionHandler, ActionRegistry } from "../actions/types"
import type { EffectAction, Keyword, KeywordResolvedRecord } from "../../type"
import { findInstanceAnywhere, getCard } from "../GameState"
import { fireFieldEventTriggers } from "../fieldEventTriggers"

// 解決完了の出来事を起こすキーワード。ほかのラベル付きキーワードは解決の包み方
// （オープンした札の記録の仕方）が違うので、ここに足すときは記録の意味をそのキーワードでも確かめる
export function isResolvedKeyword(keyword: Keyword | undefined): keyword is "friend" | "zoushoku" | "hogeki" | "shinka" | "choshinka" {
    return keyword === "friend" || keyword === "zoushoku" || keyword === "hogeki" || keyword === "shinka" || keyword === "choshinka"
}

// キーワードの解決を出来事の判定で包む。通常の誘発・付与誘発のどちらから発揮しても通す
export function wrapKeywordResolved(action: EffectAction, keyword: Keyword, instanceId: string): EffectAction {
    if (!isResolvedKeyword(keyword)) return action
    return { type: "keywordResolvedWrap", keyword, instanceId, action }
}

// 内側の action の複製に記録の参照を付ける。カードデータの action をそのまま触ると
// 記録が次の解決へ残るので、複製してから付ける。付けるのは記録へ書く revealOpen／
// moveCards／summon（オープンされたカード自身の immediate 節の召喚）だけで、
// 入れ子（sequence・if・pay の then 等）の中も辿る
export function withKeywordResolvedRecord(action: EffectAction, record: KeywordResolvedRecord, keyword?: Keyword): EffectAction {
    const copy = structuredClone(action)
    const visit = (node: unknown): void => {
        if (node === null || typeof node !== "object") return
        if (Array.isArray(node)) {
            for (const item of node) visit(item)
            return
        }
        const obj = node as Record<string, unknown>
        if (obj.type === "revealOpen" || obj.type === "moveCards" || obj.type === "summon" || obj.type === "lifeCrush") obj.keywordResolvedRecord = record
        if (obj.type === "pay" && keyword !== undefined) obj.resolvedKeyword = keyword
        for (const value of Object.values(obj)) visit(value)
    }
    visit(copy)
    return copy
}

const keywordResolvedWrapHandler: ActionHandler<"keywordResolvedWrap"> = (ctx, action) => {
    const record: KeywordResolvedRecord = action.record ?? {
        openedCardIds: [],
        trashedCardIds: [],
        summonedInstanceIds: [],
        arrivedInstanceIds: [],
    }
    action.record = record
    ctx.resolve({
        type: "sequence",
        keepScope: true,
        actions: [
            withKeywordResolvedRecord(action.action, record, action.keyword),
            {
                type: "keywordResolvedAfter",
                keyword: action.keyword,
                instanceId: action.instanceId,
                record,
            },
        ],
    })
}

const keywordResolvedAfterHandler: ActionHandler<"keywordResolvedAfter"> = (ctx, action) => {
    const { state, owner } = ctx
    const record = action.record
    // 【進化】【超進化】は pay を断った・不発になった場合は召喚されないので出来事を起こさない（FC2-1a）
    if ((action.keyword === "shinka" || action.keyword === "choshinka") && record.summonedInstanceIds.length === 0) return
    const holder = findInstanceAnywhere(state, action.instanceId)
    if (holder === undefined) return
    fireFieldEventTriggers(
        state,
        owner,
        "ownKeywordResolved",
        { pid: owner, inst: holder },
        undefined,
        undefined,
        undefined,
        {
            keyword: action.keyword,
            keywordSummoned: record.summonedInstanceIds.length > 0,
            keywordLifeReduced: record.lifeReduced === true,
            openedCardIds: [...record.openedCardIds],
            keywordTrashedCardIds: [...record.trashedCardIds],
            openedCostTotal: record.openedCardIds.reduce((n, id) => n + getCard(id).cost, 0),
        },
        undefined,
        undefined,
        // 途中で場に出た個体は発生源にならない（Q5952）
        [...record.arrivedInstanceIds],
    )
}

const handlers = {
    keywordResolvedWrap: keywordResolvedWrapHandler,
    keywordResolvedAfter: keywordResolvedAfterHandler,
} satisfies Partial<ActionRegistry>

export default handlers
