// /でオープンされたカード自身の節（openedBy）と、オープン中のコストの扱い
// （keywordRevealCostAs）の判定（docs/design/TWELVE_GODS.md §4.2 A・B。#1563）。
// 判定する場所は revealOpen が keyword つきのエントリから呼ばれたとき（immediate）と、
// キーワードの召喚の選択（moveCards summonedBy が keyword と一致するとき。option・costAs）だけ。
// どのキーワードで開いたかは action（revealOpen.keyword / moveCards.summonedBy）で運ぶ
import { noteCoverage} from "../../../../shared/coverage"
import { matchesPick} from "../../../../shared/rules/cardPick"
import { entryActive} from "../../../../shared/rules/effectStop"
import { cardHasTeam, effectSources, instTeams} from "../../../../shared/rules/level"
import type { CardInstance, EffectDef, GameState, Keyword, PlayerId} from "../../type"
import { currentLevel, getCard} from "../GameState"

export type OpenedByEntry = Extract<EffectDef, { kind: "openedBy" }>
export type OpenedByKeywordEntry = Extract<OpenedByEntry, { keyword: Keyword }>
export type OpenedBySourceEntry = Extract<OpenedByEntry, { sourceName: string }>

// キーワードを発揮した側の材料。ownerPid＝キーワードの持ち主、zonePid＝オープンしたカードの持ち主、
// source＝発揮したスピリット（sameTeam・sourceOnly の判定に使う。無ければその条件は不成立に倒す）
export interface KeywordRevealContext {
    ownerPid: PlayerId
    zonePid: PlayerId
    source: CardInstance | null
}

function openedByMatches(state: GameState, entry: OpenedByKeywordEntry, cardId: string, keyword: Keyword, ctx: KeywordRevealContext): boolean {
    if (entry.keyword !== keyword) return false
    if (entry.ownKeywordOnly === true && ctx.ownerPid !== ctx.zonePid) return false
    if (entry.sameTeam === true) {
        if (ctx.source === null) return false
        const teams = instTeams(state, ctx.ownerPid, ctx.source)
        if (!teams.some((t) => cardHasTeam(getCard(cardId), t))) return false
    }
    return true
}

// オープンしたカードが持つ openedBy のうち、このキーワード・持ち主・チームの条件を満たすもの
export function openedByEntries(state: GameState, cardId: string, keyword: Keyword, ctx: KeywordRevealContext): OpenedByKeywordEntry[] {
    return getCard(cardId).effects.filter(
        (e): e is OpenedByKeywordEntry => e.kind === "openedBy" && "keyword" in e && openedByMatches(state, e, cardId, keyword, ctx),
    )
}

// オープンしたカードが持つ openedBy のうち、発生源のカード名（namesAs を含む）・持ち主の条件を満たすもの（BS38-002・006。Q6095・Q6105）
export function openedBySourceEntries(cardId: string, sourceNames: readonly string[], ctx: KeywordRevealContext): OpenedBySourceEntry[] {
    return getCard(cardId).effects.filter(
        (e): e is OpenedBySourceEntry =>
            e.kind === "openedBy" &&
            "sourceName" in e &&
            sourceNames.includes(e.sourceName) &&
            (e.ownSourceOnly !== true || ctx.ownerPid === ctx.zonePid),
    )
}

// キーワードの条件（cost・costIn）の判定でだけ使う「扱うコスト」。無ければ undefined（印刷コストで判定する）。
// A（openedBy timing:"costAs"＝カード自身の節）と B（keywordRevealCostAs＝フィールドの継続効果）を
// 同じ関数で読む（判定を2か所に書かない）
export function keywordRevealCost(state: GameState, cardId: string, keyword: Keyword, ctx: KeywordRevealContext): number | undefined {
for (const entry of openedByEntries(state, cardId, keyword, ctx)) {
if (entry.timing!== "costAs") continue
noteCoverage(entry, "openedBy")
return entry.cost
}
for (const source of effectSources(state, ctx.ownerPid)) {
const level = currentLevel(source).level
for (const effect of getCard(source.cardId).effects) {
if (effect.kind!== "keywordRevealCostAs" || effect.keyword!== keyword) continue
if (effect.sourceOnly === true && ctx.source?.instanceId!== source.instanceId) continue
if (!entryActive(state, ctx.ownerPid, source, effect, level)) continue
if (!matchesPick(cardId, effect.pick, undefined, source.cardId, state, ctx.zonePid)) continue
noteCoverage(effect, "keywordRevealCostAs")
return effect.cost
}
}
return undefined
}
