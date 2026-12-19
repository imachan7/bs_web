// の解決完了の出来事（fieldEvent "ownKeywordResolved"。§4.2 F、#1567）。
//
// エントリの解決を keywordResolvedWrap で包み、末尾の keywordResolvedAfter で出来事を起こす。
// 包んだ列は「オープンできる」の確認の内側に入るので、断ったら出来事は起きない
// （発揮していない。2026-12-19 ユーザー確認）。
//
// オープンした札は解決前後の差分で求める：その解決で召喚された個体（summonedBy 一致）と、
// トラッシュ・手札へ増えた札。残りの行き先がトラッシュ以外（手札に戻す修飾）でも拾える形。
// 召喚したスピリットの召喚時効果は効果の出口（派生の列）で解決されるため、この出来事の
// 誘発も同じ列に並び、ターンプレイヤーが順序を決める（Q5920）。
// その解決の途中で場に出た個体は発生源にならない（BS36-X05 がオープンされて召喚されても
// そののトラッシュは戻せない。Q5952）ので、解決前に場にいなかった個体を除く。
import type { ActionHandler, ActionRegistry} from "../actions/types"
import type { EffectAction, GameState, Keyword, PlayerId} from "../../type"
import { findInstanceAnywhere, getCard} from "../GameState"
import { fireFieldEventTriggers} from "../fieldEventTriggers"

// 解決完了の出来事を起こすキーワード。ほかのラベル付きキーワードは解決の包み方
// （オープンした札の求め方）が違うので、ここに足すときは差分の意味をそのキーワードでも確かめる
export function isResolvedKeyword(keyword: Keyword | undefined): keyword is "friend" | "zoushoku" {
return keyword === "friend" || keyword === "zoushoku"
}

// キーワードの解決を出来事の判定で包む。通常の誘発・付与誘発のどちらから発揮しても通す
export function wrapKeywordResolved(action: EffectAction, keyword: Keyword, instanceId: string): EffectAction {
if (!isResolvedKeyword(keyword)) return action
return { type: "keywordResolvedWrap", keyword, instanceId, action}
}

function fieldIds(state: GameState, pid: PlayerId): string[] {
const f = state.players[pid].field
return [...f.spirits,...f.ultimates,...f.nexuses,...f.combinedBraves].map((i) => i.instanceId)
}

// after から before の分を取り除いた残り（同じ cardId が複数あるときは枚数で数える）
function multisetDiff(after: string[], before: string[]): string[] {
const rest = [...before]
const out: string[] = []
for (const id of after) {
const i = rest.indexOf(id)
if (i >= 0) rest.splice(i, 1)
else out.push(id)
}
return out
}

const keywordResolvedWrapHandler: ActionHandler<"keywordResolvedWrap"> = (ctx, action) => {
const { state, owner} = ctx
ctx.resolve({
type: "sequence",
keepScope: true,
actions: [
action.action,
{
type: "keywordResolvedAfter",
keyword: action.keyword,
instanceId: action.instanceId,
beforeFieldIds: fieldIds(state, owner),
beforeTrash: [...state.players[owner].trashCards],
beforeHand: [...state.players[owner].hand],
},
],
})
}

const keywordResolvedAfterHandler: ActionHandler<"keywordResolvedAfter"> = (ctx, action) => {
const { state, owner} = ctx
const player = state.players[owner]
const beforeField = new Set(action.beforeFieldIds)
const f = player.field
// その解決で場に出た個体。召喚されたスピリットは summonedBy で見分ける
const arrived = [...f.spirits,...f.ultimates,...f.nexuses,...f.combinedBraves].filter((i) =>!beforeField.has(i.instanceId))
const summoned = arrived.filter((i) => i.summonedBy === action.keyword)
const trashed = multisetDiff(player.trashCards, action.beforeTrash)
const toHand = multisetDiff(player.hand, action.beforeHand)
const openedCardIds = [...summoned.map((i) => i.cardId),...trashed,...toHand]
const holder = findInstanceAnywhere(state, action.instanceId)
if (holder === undefined) return
fireFieldEventTriggers(
state,
owner,
"ownKeywordResolved",
{ pid: owner, inst: holder},
undefined,
undefined,
undefined,
{
keyword: action.keyword,
keywordSummoned: summoned.length > 0,
openedCardIds,
keywordTrashedCardIds: trashed,
openedCostTotal: openedCardIds.reduce((n, id) => n + getCard(id).cost, 0),
},
undefined,
undefined,
// 途中で場に出た個体は発生源にならない（Q5952）
arrived.map((i) => i.instanceId),
)
}

const handlers = {
keywordResolvedWrap: keywordResolvedWrapHandler,
keywordResolvedAfter: keywordResolvedAfterHandler,
} satisfies Partial<ActionRegistry>

export default handlers
