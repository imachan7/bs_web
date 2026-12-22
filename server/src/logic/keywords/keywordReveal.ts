// の修飾のうち、オープン枚数（C）・残りの行き先（E）・回復状態で召喚（H）。
// 設計は docs/design/TWELVE_GODS.md §4.2。どのキーワードの解決中かは action の欄
// （revealOpen.keyword／moveCards の keyword・summonedBy）で運び、ここは継続効果を読むだけ
import { entryActive} from "../../../../shared/rules/effectStop"
import { cardHasTeam, currentLevel, effectSources} from "../../../../shared/rules"
import { noteCoverage} from "../../../../shared/coverage"
import type { CardInstance, CardType, EffectDef, GameState, Keyword, PlayerId } from "../../type"
import { getCard} from "../GameState"

type RevealCountMod = Extract<EffectDef, { kind: "keywordRevealCount"}>
type RevealRestMod = Extract<EffectDef, { kind: "keywordRevealRest"}>
type SummonRefreshedKeywordMod = Extract<EffectDef, { kind: "keywordSummonRefreshed"; keyword: Keyword }>
type SummonRefreshedAllOwnMod = Extract<EffectDef, { kind: "keywordSummonRefreshed"; scope: "allOwnEffects" }>

// 発生源の持ち主の場で有効な、指定 kind・keyword の継続効果を列挙する。
// sourceOnly（「このスピリットの」）は、キーワードを発揮した個体が発生源自身のときだけ
function* activeMods<K extends RevealCountMod | RevealRestMod | SummonRefreshedKeywordMod>(
    state: GameState,
    owner: PlayerId,
    keyword: Keyword,
    kind: K["kind"],
    keywordSource: CardInstance | null,
): Generator<{ src: CardInstance; effect: K }> {
    for (const src of effectSources(state, owner)) {
        const level = currentLevel(src).level
        for (const effect of getCard(src.cardId).effects) {
            if (effect.kind !== kind) continue
            if (!("keyword" in effect) || effect.keyword !== keyword) continue
            const mod = effect as K
            if ("sourceOnly" in mod && mod.sourceOnly === true && keywordSource?.instanceId !== src.instanceId) continue
            if ("sourceTeam" in mod && mod.sourceTeam !== undefined && (keywordSource === null || !cardHasTeam(getCard(keywordSource.cardId), mod.sourceTeam))) continue
            if (!entryActive(state, owner, src, mod, level)) continue
            if (kind === "keywordRevealCount") noteCoverage(mod, "keywordRevealCount")
            else if (kind === "keywordRevealRest") noteCoverage(mod, "keywordRevealRest")
            else noteCoverage(mod, "keywordSummonRefreshed")
            yield { src, effect: mod }
        }
    }
}

// C：そのキーワードの revealOpen の枚数。mode: "set"（「N枚にする」）があれば
// 印刷の枚数をその値へ置き換え（複数あれば最大。体数分積み上がらない）、
// mode: "add"（「+N枚する」）の delta はその上に足す
export function keywordRevealCount(state: GameState, owner: PlayerId, keyword: Keyword, base: number): number {
    let setTo: number | null = null
    let delta = 0
    for (const { effect } of activeMods<RevealCountMod>(state, owner, keyword, "keywordRevealCount", null)) {
        if (effect.mode === "set") setTo = setTo === null ? effect.count : Math.max(setTo, effect.count)
        else if (effect.mode === "add") delta += effect.delta
        else throw new Error(`keywordRevealCount: 想定外の mode ${JSON.stringify(effect)}`)
    }
    return (setTo ?? base) + delta
}

// E：そのキーワードの「残りを破棄」の置き換え。複数あっても最初に見つかった1つだけ効く
// （「この効果は重複しない」もこれで満たす）。src は thenRepeat の発生源表示に使う
export function keywordRevealRestMod(
state: GameState,
owner: PlayerId,
keyword: Keyword,
keywordSource: CardInstance | null,
): { src: CardInstance; effect: RevealRestMod} | undefined {
for (const found of activeMods<RevealRestMod>(state, owner, keyword, "keywordRevealRest", keywordSource)) return found
return undefined
}

// H：そのキーワードの召喚の exhausted を打ち消して回復状態で召喚するか
export function keywordSummonRefreshed(
    state: GameState,
    owner: PlayerId,
    keyword: Keyword,
    keywordSource: CardInstance | null,
): boolean {
    for (const _ of activeMods<SummonRefreshedKeywordMod>(state, owner, keyword, "keywordSummonRefreshed", keywordSource)) return true
    return false
}

// F13（BSC28-X05-2）：自分の効果で指定種別のカードを召喚するとき、回復状態で召喚するか
export function ownEffectSummonRefreshed(
    state: GameState,
    owner: PlayerId,
    summonedCard: { type: CardType },
    byEffect?: { actorPid: PlayerId },
): boolean {
    if (byEffect === undefined || byEffect.actorPid !== owner) return false
    for (const src of effectSources(state, owner)) {
        const level = currentLevel(src).level
        for (const effect of getCard(src.cardId).effects) {
            if (effect.kind !== "keywordSummonRefreshed") continue
            if (!("scope" in effect) || effect.scope === undefined) continue
            const mod: SummonRefreshedAllOwnMod = effect
            if (mod.scope !== "allOwnEffects") {
                const _exhaustive: never = mod.scope
                throw new Error(`ownEffectSummonRefreshed: 想定外の scope ${JSON.stringify(_exhaustive)}`)
            }
            if (!mod.cardTypes.includes(summonedCard.type)) continue
            if (!entryActive(state, owner, src, mod, level)) continue
            noteCoverage(mod, "keywordSummonRefreshed")
            return true
        }
    }
    return false
}

// moveCards の召喚で実際に疲労状態にするか。summonedBy がキーワード名のときだけ H を読む
export function summonExhaustedAfterMods(
state: GameState,
owner: PlayerId,
keywordSource: CardInstance | null,
summonedBy: string | undefined,
exhausted: true | undefined,
): boolean {
if (!exhausted) return false
if (summonedBy === undefined) return true
return!keywordSummonRefreshed(state, owner, summonedBy as Keyword, keywordSource)
}
