// デッキ破棄（mill）の上限とデッキ破棄の実行
import { placeNexusOnField } from "../nexusZone"
import { placeDenial, summonDenial } from "../summonGate"
import { summonPayPlan } from "../summonCores"
import { resolveEffectPay } from "../../../../shared/rules/effectPay"
import { summonMinCores } from "../../../../shared/rules/summonLevelCost"
import { summonVoidToll, voidTollPayable } from "../../../../shared/rules/summonToll"
import { putToTrash, takeFromTrash } from "./trash"
import { notifyCardsPutToTrashByEffect } from "./putToTrash"
import { onDeckRemoveTop } from "./deckFaceUp"
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import { recordDeferredMilled, recordMoved } from "../record"
import { canPayLife, lifeCostQuery, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { fireLifeLostTriggers } from "../lifeReducedTriggers"
import { needsLifeSoulChoice, takeLifeCores } from "../lifeCores"
import type { CardInstance, CardType, Color, EffectAction, PendingChoice, EffectDef, GameState, PlayerId, PlayerRuleDef } from "../../type"
import { createInstance, currentLevel, findInstanceAnywhere, getCard, log, opponentOf, pushSameEffectContinuation, suspend, findBattler } from "../GameState"
import { deckMillHandItems } from "../removal"
import { returnSpiritToDeckBottom } from "../bounce"
import { spiritMillFreeSummonOrConfirm } from "../millFreeSummon"
import { resolveMagicEffects } from "../triggers"
import { fireFieldEventTriggers, fireNexusDeployed, resolveCollected } from "../fieldEventTriggers"
import type { CollectedTrigger } from "../blockDeclared"
import { collectOpponentDeckDiscardedRebirths, resolveWithRebirths } from "../rebirth"
import { randomId } from "../../../../shared/randomId"
import { handGainDenial } from "../handGate"
import { matchesDeckEffectSource, type DeckEffectSourceInfo } from "../deckSourceMatch"
import { checkAuraCondition, effectSourceTypeMatches, effectSources, deckMillBlockedByRule, isEndStepLocked, isMagicCard, timedPlayerRules, trashCardEffectsDisabled, trashFrozen } from "../../../../shared/rules"
import { grandwalkerTakeableCores, matchingGrandwalkers } from "../../../../shared/rules/grandwalker"
import type { GrandwalkerPick } from "../../type"
import { exhaustSpirit } from "../state/exhaust"
import { emitEvent, recordPlayerRule, requestChoice, resolveAction, summonFreeFromTrashIndex } from "../EffectModules"
import { isDeckMillConvertedToExclude } from "../deckMillBonus"
import { placeDetachedMagicOnField } from "./fieldMagic"
import { addToHand } from "./hand"

// デッキから抜いたカードをゲームから除外する共通入口。
// 相手の効果による除外なら onMilledFromDeck（interceptBeforeTrash＋alsoOnExclude＋toFieldMagic）を判定して
// 除外される前にフィールドへ置く（F49-7）。実際に除外されたカード ID だけを返す
export function excludeFromDeckCards(state: GameState, pid: PlayerId, cardIds: readonly string[], byOpponent: boolean): string[] {
    const player = state.players[pid]
    const excluded: string[] = []
    for (const cardId of cardIds) {
        if (byOpponent) {
            const intercept = getCard(cardId).effects.find(
                (e) => e.kind === "onMilledFromDeck" && "interceptBeforeTrash" in e && e.interceptBeforeTrash === true && "alsoOnExclude" in e && e.alsoOnExclude === true,
            )
            if (intercept && intercept.kind === "onMilledFromDeck" && "toFieldMagic" in intercept && intercept.toFieldMagic === true) {
                noteCoverage(intercept, "onMilledFromDeck")
                placeDetachedMagicOnField(state, pid, cardId)
                continue
            }
        }
        player.excludedCards.push(cardId)
        excluded.push(cardId)
    }
    if (byOpponent && excluded.length > 0 && !state.winner) {
        const items: CollectedTrigger[] = []
        collectOpponentDeckDiscardedRebirths(state, pid, items, `deckExcl:${pid}:${randomId()}`)
        if (items.length > 0) resolveCollected(state, items)
    }
    return excluded
}

// デッキの上から count 枚をトラッシュに置く（デッキ破棄ではないので millDeck を通さない。Q614・BS45-X06・Uトリガー・《神託》共通）
// デッキ破棄でなくても「効果によってデッキからトラッシュに置かれた」ことにはなる（Q22870《神託》・Q12216【Uトリガー】）ので、
// 置かれたカード自身の誘発はここで1回拾う。誘発は派生の束に入るため、《神託》のコア配置など呼び出し側の続きの後に解決する
export function placeDeckTopToTrash(state: GameState, targetPid: PlayerId, count: number): string[] {
    const player = state.players[targetPid]
    const n = Math.min(count, player.deck.length)
    if (n <= 0) return []
    const placed = player.deck.splice(0, n)
    onDeckRemoveTop(player, n)
    putToTrash(state, targetPid, placed)
    notifyCardsPutToTrashByEffect(state, targetPid, placed.map((cardId) => ({ cardId, from: "deck" as const })))
    return placed
}

// globalConstraint "millCap"（BS05エターナルシールド）：pid自身のeffectSources（フィールド＋
// このターンの仮想発生源。lendSelfThisTurnで貸与可）を走査し、レベル有効な millCap のうち
// 最も厳しい（小さい）maxCountを返す（無ければInfinity）。ownNexusIndestructibleと同じく
// 発生源の持ち主のみに効く制約のため、両陣営を見るhasGlobalConstraintとは別の専用判定にしている
// 上限に種類の指定があれば、その種類の効果による破棄だけを数える。種類が分からないときは数える側に倒す
function capCoversType(types: CardType[] | undefined, sourceType: CardType | undefined, extraSourceTypes?: CardType[]): boolean {
    return types === undefined || sourceType === undefined || effectSourceTypeMatches(types, sourceType, extraSourceTypes)
}

export function millCapFor(state: GameState, pid: PlayerId, sourceType?: CardType, extraSourceTypes?: CardType[], incomingCount?: number): number {
    let cap = Infinity
    const sources = effectSources(state, pid)
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            // mutualは器AM専用の別集計（mutualMillCapRemainingFor）へ。既存の4行アンカーは崩さない
            if (effect.kind === "globalConstraint" && effect.constraint.type === "millCap" && effect.constraint.mutual) continue
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "millCap") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (!capCoversType(effect.constraint.sourceTypes, sourceType, extraSourceTypes)) continue
            if (effect.constraint.whenAtLeast !== undefined && (incomingCount === undefined || incomingCount < effect.constraint.whenAtLeast)) continue
            noteCoverage(effect, "globalConstraint")
            cap = Math.min(cap, effect.constraint.maxCount)
        }
    }
    // BS15共通器：bothSides指定のエントリは、pidの相手フィールドにあってもpid自身のデッキを守る
    // （BS15-069太陰の宮廷：「お互いのデッキは、相手の…効果では」。mutualと違い、あくまで
    // 「相手の効果によるミル」だけが対象＝呼び出し元のbyOpponentゲートは従来どおり）
    for (const source of effectSources(state, opponentOf(pid))) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "millCap" || effect.constraint.bothSides !== true) continue
            if (!entryActive(state, opponentOf(pid), source, effect, level)) continue
            if (!capCoversType(effect.constraint.sourceTypes, sourceType, extraSourceTypes)) continue
            if (effect.constraint.whenAtLeast !== undefined && (incomingCount === undefined || incomingCount < effect.constraint.whenAtLeast)) continue
            cap = Math.min(cap, effect.constraint.maxCount)
        }
    }
    return cap
}

// 器AM：globalConstraint "millCap" の mutual:true 版（BS13-026キグナ・スワンMk-II）。
// 通常のmillCapFor/millCapPerTurnRemainingと違い**両陣営のeffectSourcesを走査**し（発生源がどちらの
// フィールドにあってもお互いのデッキを守るため）、**発生源の持ち主自身の効果によるミルも含めて**
// state.millCountThisTurnMutualで累計管理する。戻り値はpidのデッキがこのミルで破棄されてよい残り枚数
export function mutualMillCapRemainingFor(state: GameState, pid: PlayerId): number {
    let remaining = Infinity
    const usedSoFar = state.millCountThisTurnMutual[pid] ?? 0
    for (const scanPid of ["p1", "p2"] as PlayerId[]) {
        for (const source of effectSources(state, scanPid)) {
            const level = currentLevel(source).level
            for (const effect of getCard(source.cardId).effects) {
                if (effect.kind !== "globalConstraint") continue
                if (effect.constraint.type !== "millCap" || !effect.constraint.mutual) continue
                if (!entryActive(state, scanPid, source, effect, level)) continue
                remaining = Math.min(remaining, effect.constraint.maxCount - usedSoFar)
            }
        }
    }
    return Math.max(remaining, 0)
}

// globalConstraint "millCap" の perTurn:true 版（BS04侵されざる聖域Lv2）：pidのデッキが
// 相手の効果によって「このターンあと何枚まで」破棄可能かを返す（state.millCountThisTurnで累計管理。
// 無ければInfinity）。millCapForは1回のミル呼び出しあたりの上限（perTurn省略時）を返す既存の判定で、
// 両者は独立に適用する（perTurn:trueのエントリはmillCapForの対象にもなるため、1回のミルでも
// ターン上限を超える枚数は自動的に制限される）
export function millCapPerTurnRemaining(state: GameState, pid: PlayerId, sourceType?: CardType, extraSourceTypes?: CardType[]): number {
    let remaining = Infinity
    // ponytail: 種類ごとの累計はブレイヴだけ分けて持つ（上限の種類の指定がブレイヴを外す形しか無いため）。ほかの種類を外すカードが来たら種類ごとに持つ
    const countedFor = (types: CardType[] | undefined): number =>
        (state.millCountThisTurn[pid] ?? 0) - (types !== undefined && !types.includes("brave") ? state.millCountThisTurnBrave?.[pid] ?? 0 : 0)
    const sources = effectSources(state, pid)
    for (const source of sources) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "millCap") continue
            if (!effect.constraint.perTurn) continue
            if (!entryActive(state, pid, source, effect, level)) continue
            if (!capCoversType(effect.constraint.sourceTypes, sourceType, extraSourceTypes)) continue
            remaining = Math.min(remaining, effect.constraint.maxCount - countedFor(effect.constraint.sourceTypes))
        }
    }
    // BS15共通器：millCapForのbothSidesと同じ考え方（BS15-069太陰の宮廷）
    for (const source of effectSources(state, opponentOf(pid))) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "globalConstraint") continue
            if (effect.constraint.type !== "millCap" || effect.constraint.bothSides !== true) continue
            if (!effect.constraint.perTurn) continue
            if (!entryActive(state, opponentOf(pid), source, effect, level)) continue
            if (!capCoversType(effect.constraint.sourceTypes, sourceType, extraSourceTypes)) continue
            remaining = Math.min(remaining, effect.constraint.maxCount - countedFor(effect.constraint.sourceTypes))
        }
    }
    return Math.max(remaining, 0)
}

// 期間つきの millCap（記録してからの合計）。消費量は記録の中の rule に足していく
function recordedMillCaps(state: GameState, pid: PlayerId, sourceType: CardType | undefined, extraSourceTypes?: CardType[]): Extract<PlayerRuleDef, { type: "millCap" }>[] {
    return timedPlayerRules(state, pid).filter((r): r is Extract<PlayerRuleDef, { type: "millCap" }> => r.type === "millCap" && capCoversType(r.sourceTypes, sourceType, extraSourceTypes))
}

// デッキの破棄の問い合わせ（EFFECT_GATE.md §4 の 5h）：pid のデッキを count 枚破棄してよい枚数（0〜count）。
// 「〜することで」のコストは効果の一部なので、actorPid／sourceType は効果と同じに渡す（10-30）
export function millAllowed(state: GameState, a: { pid: PlayerId; count: number; actorPid?: PlayerId | undefined; sourceType?: CardType | undefined; extraSourceTypes?: CardType[] | undefined; sourceCardId?: string | undefined; sourceInstanceId?: string | undefined }): number {
    const byOpponent = a.actorPid !== undefined && a.actorPid !== a.pid
    if (millBlockReason(state, a.pid, byOpponent, a)) return 0
    let n = a.count
    if (byOpponent) n = Math.min(n, millCapFor(state, a.pid, a.sourceType, a.extraSourceTypes, a.count), millCapPerTurnRemaining(state, a.pid, a.sourceType, a.extraSourceTypes), ...recordedMillCaps(state, a.pid, a.sourceType, a.extraSourceTypes).map((r) => r.maxCount - (r.used ?? 0)))
    return Math.max(0, Math.min(n, mutualMillCapRemainingFor(state, a.pid)))
}

function millBlockReason(
    state: GameState,
    pid: PlayerId,
    byOpponent: boolean,
    a: { actorPid?: PlayerId | undefined; sourceType?: CardType | undefined; extraSourceTypes?: CardType[] | undefined; sourceCardId?: string | undefined; sourceInstanceId?: string | undefined },
): string | null {
    if (isEndStepLocked(state, "deckMill")) return "効果により破棄されない"
    const millSource = {
        ...(a.sourceType !== undefined ? { type: a.sourceType } : {}),
        ...(a.extraSourceTypes !== undefined ? { extraTypes: a.extraSourceTypes } : {}),
        ...(a.sourceCardId !== undefined ? { cardId: a.sourceCardId } : {}),
        ...(a.sourceInstanceId !== undefined ? { instanceId: a.sourceInstanceId } : {}),
        ...(a.actorPid !== undefined ? { ownerPid: a.actorPid } : {}),
    }
    if (deckMillBlockedByRule(state, pid, byOpponent, millSource)) return "デッキは破棄されない"
    return null
}

// 破棄した枚数をターンの累計に足す。millDeck を通らない破棄（効果のコストなど）もここで数える
export function noteMilled(state: GameState, pid: PlayerId, cardIds: string[], actorPid: PlayerId | undefined, sourceType: CardType | undefined): void {
    const n = cardIds.length
    if (n <= 0) return
    // デッキを破棄する経路（効果・コスト・ライフの身代わり）はすべてここを通るので、画面への知らせもここで1回出す
    emitEvent(state, { type: "mill", pid, cardIds: [...cardIds] })
    // F47-28：破棄されたカード自身の「効果によってデッキからトラッシュに置かれたとき」もここで1回拾う
    notifyCardsPutToTrashByEffect(state, pid, cardIds.map((cardId) => ({ cardId, from: "deck" as const })))
    state.millCountThisTurnMutual[pid] = (state.millCountThisTurnMutual[pid] ?? 0) + n
    if (actorPid === undefined || actorPid === pid) return
    for (const r of recordedMillCaps(state, pid, sourceType)) r.used = (r.used ?? 0) + n
    state.millCountThisTurn[pid] = (state.millCountThisTurn[pid] ?? 0) + n
    if (sourceType === "brave") {
        state.millCountThisTurnBrave ??= { p1: 0, p2: 0 }
        state.millCountThisTurnBrave[pid] += n
    }
}

// 「自分のデッキ破棄効果が相手の効果で1枚も破棄できなかったとき」（event:"ownDeckMillPrevented"）。
// 破棄を起こした側（actorPid）のフィールドから発火し、self に破棄を起こした発生源のスピリットを渡す
function fireOwnDeckMillPrevented(state: GameState, actorPid: PlayerId): void {
    const srcId = state.currentEffectSource?.instanceId
    const inst = srcId !== undefined ? findBattler(state.players[actorPid], srcId) : undefined
    fireFieldEventTriggers(state, actorPid, "ownDeckMillPrevented", inst ? { pid: actorPid, inst } : undefined)
}

// 【粉砕】: デッキ上から count 枚を持ち主のトラッシュへ送る（不足時はある分だけ）。
// デッキが0枚になっても敗北にはしない（敗北は既存どおりドロー不能時のみ、drawで判定）。
// actorPid（このミルを引き起こした実行者）を渡すと、actorPid !== pid（相手の効果による）のときのみ
// millCapFor(pid) の上限で count をクランプする（BS05エターナルシールド。自分自身のミル＝粉砕を
// 自分のデッキに向ける等では上限を適用しない。省略時は従来どおり上限なし）。
// 戻り値は実際に破棄した枚数（ownFunsaiMilledの発火判定・repeatPerCountに使う）

// F55C-6（BS55-TX01(B) Lv2）：このスピリットの「相手へのデッキ破棄効果」で破棄するカードすべての効果発揮を抑止するか
function sourceSuppressesMilledCardEffects(
    state: GameState,
    actorPid: PlayerId,
    cause?: { sourceInstanceId?: string },
): boolean {
    if (cause?.sourceInstanceId === undefined) return false
    const srcInst = findInstanceAnywhere(state, cause.sourceInstanceId)
    if (!srcInst) return false
    const level = currentLevel(srcInst).level
    for (const e of getCard(srcInst.cardId).effects) {
        if (e.kind !== "suppressMilledCardEffects" || e.scope !== "self") continue
        if (!entryActive(state, actorPid, srcInst, e, level)) continue
        if (!checkAuraCondition(state, actorPid, e.condition, srcInst)) continue
        noteCoverage(e, "suppressMilledCardEffects")
        return true
    }
    return false
}

export function millDeck(
    state: GameState,
    pid: PlayerId,
    count: number,
    actorPid?: PlayerId,
    // sourceInstanceId：破棄を起こした効果の発生源の個体（【粉砕】のように resolveAction の外で破棄するときは
    // 呼び出し側が渡す。opponentDeckMilled の bySelfEffectOnly や onMilledFromDeck の sourceName が読む）
    cause?: { sourceType?: CardType; extraSourceTypes?: CardType[]; funsai?: true; sourceInstanceId?: string; sourceCardId?: string; sourceColors?: Color[]; uTriggerHit?: true; onAttackEffect?: true },
    // skipNegate: kind:"deckMillNegate" の確認で「無効にしない」が選ばれたあとの破棄。
    // 再び確認待ちへ積んで無限に確認を出すのを防ぐ（destroySpirit の skipRevive と同型）
    // until：このカードを破棄したところで止める（「〜が出るまで破棄する」）
    options?: { skipNegate?: true; until?: (cardId: string) => boolean; deferMilledTriggers?: true },
): number {
    // 破棄できずに抜ける経路でも「破棄したなら」が前の効果の記録を拾わないよう、先に空にする
    recordMoved(state, [])
    const byOpponent = actorPid !== undefined && actorPid !== pid
    // G47-23（BS47-X06）：「相手へのデッキ破棄効果」を「相手へのデッキ除外効果」へ切り替える1か所の入口。
    // デッキ破棄耐性・破棄無効・破棄上限・破棄時誘発はすべて通さない（Q7651〜Q7656）
    if (byOpponent && actorPid !== undefined) {
        const srcInst = cause?.sourceInstanceId !== undefined ? findInstanceAnywhere(state, cause.sourceInstanceId) : undefined
        const millSource = {
            ...(cause?.sourceCardId !== undefined ? { cardId: cause.sourceCardId } : srcInst ? { cardId: srcInst.cardId } : {}),
            ...(srcInst ? { inst: srcInst } : {}),
        }
        if (isDeckMillConvertedToExclude(state, actorPid, millSource)) {
            const player = state.players[pid]
            const excludeCount = Math.min(Math.max(0, count), player.deck.length)
            const excluded = excludeCount > 0 ? player.deck.splice(0, excludeCount) : []
            let actuallyExcluded: string[] = []
            if (excluded.length > 0) {
                onDeckRemoveTop(player, excluded.length)
                actuallyExcluded = excludeFromDeckCards(state, pid, excluded, true)
            }
            state.lastDeckMill = { pid, cardIds: [] }
            log(state, `${player.name}のデッキの上から${actuallyExcluded.length}枚をゲームから除外した。`)
            return 0
        }
    }
    const blocked = millBlockReason(state, pid, byOpponent, {
        actorPid,
        sourceType: cause?.sourceType,
        extraSourceTypes: cause?.extraSourceTypes,
        sourceCardId: cause?.sourceCardId,
        sourceInstanceId: cause?.sourceInstanceId,
    })
    if (blocked) {
        // 破棄が0枚でも直前の破棄の記録を空で上書きする（F7。lastMilledMagic・{ lastMilled } が
        // 前の破棄を数えないため）
        state.lastDeckMill = { pid, cardIds: [] }
        log(state, `${state.players[pid].name}のデッキは破棄されなかった（${blocked}）。`)
        // 破棄を起こした側の「相手の効果で1枚も破棄できなかった」（BS19-X06）。デッキ切れは含まない
        if (byOpponent && actorPid !== undefined) fireOwnDeckMillPrevented(state, actorPid)
        return 0
    }
    // 「コストを払って破棄を無効に**できる**」（BS08鳳翼の聖剣Lv2）。
    // 任意コストなので、ここでは破棄を見送って確認待ちへ積むだけにする（実際の破棄は断られたときに行う）
    if (byOpponent && !options?.skipNegate && trySuspendDeckMillNegate(state, pid, count, actorPid, cause)) {
        return 0
    }
    const effectiveCount = millAllowed(state, { pid, count, actorPid, sourceType: cause?.sourceType, extraSourceTypes: cause?.extraSourceTypes, sourceCardId: cause?.sourceCardId, sourceInstanceId: cause?.sourceInstanceId })
    const player = state.players[pid]
    const suppressMilled = byOpponent && actorPid !== undefined && sourceSuppressesMilledCardEffects(state, actorPid, cause)
    const plannedCount = Math.min(effectiveCount, player.deck.length)
    const milled: string[] = []
    for (let i = 0; i < plannedCount; i++) {
        const cardId = player.deck.shift()
        if (cardId === undefined) break
        onDeckRemoveTop(player, 1)
        // FC2-9（CB02-069-1 グレイソード）：相手の効果で破棄される前にトラッシュへ置かず手札へ加え、
        // このターンの残りの相手によるデッキ破棄を止める（Q26256・Q26257。トラッシュ凍結の影響を受けず、破棄枚数にも数えない）
        if (byOpponent && !suppressMilled) {
            const intercept = getCard(cardId).effects.find(
                (e) => e.kind === "onMilledFromDeck" && "interceptBeforeTrash" in e && e.interceptBeforeTrash === true,
            )
            if (intercept && intercept.kind === "onMilledFromDeck" && "interceptBeforeTrash" in intercept) {
                noteCoverage(intercept, "onMilledFromDeck")
                if ("toFieldMagic" in intercept && intercept.toFieldMagic === true) {
                    placeDetachedMagicOnField(state, pid, cardId)
                    continue
                }
                if (intercept.toHand && handGainDenial(state, { pid, from: "deck", cause: "effect" })) {
                    // 手札を増やせない間は加えられず、破棄される（C-18）
                    putToTrash(state, pid, cardId)
                    milled.push(cardId)
                    log(state, `${player.name}は手札を増やせないため、${getCard(cardId).name}を手札に加えられなかった。`)
                } else if (intercept.toHand) {
                    addToHand(state, pid, [cardId], { gate: "checked", effectPid: pid, beforeNotify: () => log(state, `${player.name}は${getCard(cardId).name}の効果で、破棄されずに手札に加えた。`) })
                }
                if (intercept.preventFurtherMillThisTurn) {
                    recordPlayerRule(state, pid, { type: "noDeckMill", by: "opponent" })
                    log(state, `${player.name}：このターンの間、デッキは相手の効果で破棄されない。`)
                }
                break
            }
        }
        putToTrash(state, pid, cardId)
        milled.push(cardId)
        if (options?.until?.(cardId)) break
        // CB16-041（Q14631）：自身を召喚できる効果と Lv1 のデッキ破棄禁止（noDeckMill）を併せ持つカードは、
        // 破棄された瞬間に即時召喚されるため残りの破棄を止める
        if (!suppressMilled) {
            const trashOff = trashCardEffectsDisabled(state, cardId, pid)
            const usable = getCard(cardId).effects.filter((e) => !trashOff || ("beforeTrash" in e && e.beforeTrash === true))
            const stopsBySummonNoMill =
                usable.some(
                    (e) =>
                        e.kind === "onMilledFromDeck" &&
                        e.then === "summonThisSpiritFree" &&
                        (e.by === "anyEffect" || (byOpponent && e.by !== "ownEffect" && (e.by !== "opponentSpiritEffect" || effectSourceTypeMatches(["spirit"], cause?.sourceType, cause?.extraSourceTypes)))),
                ) &&
                getCard(cardId).effects.some(
                    (e) => e.kind === "globalConstraint" && e.constraint.type === "noDeckMill" && (e.levels === null || e.levels.includes(1)),
                )
            if (stopsBySummonNoMill) break
        }
        // 器BS16：then:"destroyMillSource"（BS16-002パイルドラコ）は**破棄された瞬間**に発揮し、
        // その回の破棄の残りを打ち切る。byOpponentのときだけ判定する（自分自身のミルでは発火しない）
        if (byOpponent && !suppressMilled) {
            // 「破棄されたとき」はトラッシュで発揮するので、トラッシュの効果を使えない間は残りの破棄も止まらない（Q12320）。
            // トラッシュに置かれる前に発揮するもの（beforeTrash）は止まらずに働く（Q6491・Q25546）
            const trashOff = trashCardEffectsDisabled(state, cardId, pid)
            const usable = getCard(cardId).effects.filter((e) => !trashOff || ("beforeTrash" in e && e.beforeTrash === true))
            const stops = usable.some(
                (e) =>
                    e.kind === "onMilledFromDeck" &&
                    e.then === "destroyMillSource" &&
                    (e.by !== "opponentSpiritEffect" || effectSourceTypeMatches(["spirit"], cause?.sourceType, cause?.extraSourceTypes)),
            )
            if (stops) break
            // thenProtectDeckThisTurn（ミノガメン・執事ペンタン）は召喚の成否・確認より先、破棄された瞬間に効く。
            // 残りの破棄はその場で止まる（2026-10-03 ユーザー確認 SEMANTICS_AUDIT §3.22）
            const protectEntry = usable.find(
                (e) =>
                    e.kind === "onMilledFromDeck" &&
                    e.by !== "source" &&
                    (e.thenProtectDeckThisTurn === true || ("thenProtectDeckGame" in e && e.thenProtectDeckGame === true)) &&
                    (e.by !== "opponentSpiritEffect" || effectSourceTypeMatches(["spirit"], cause?.sourceType, cause?.extraSourceTypes)),
            )
            if (protectEntry !== undefined) {
                const untilGame = "thenProtectDeckGame" in protectEntry && protectEntry.thenProtectDeckGame === true
                recordPlayerRule(state, pid, { type: "noDeckMill", by: "opponent" }, untilGame ? "game" : "turn")
                log(state, `${player.name}：この${untilGame ? "ゲーム" : "ターン"}の間、デッキは相手の効果で破棄されない。`)
                break
            }
            const fieldProtects = effectSources(state, pid).some((source) =>
                getCard(source.cardId).effects.some((e) => {
                    if (e.kind !== "deckMillStopOnType" || e.cardType !== getCard(cardId).type) return false
                    if (!entryActive(state, pid, source, e, currentLevel(source).level)) return false
                    noteCoverage(e, "deckMillStopOnType")
                    return true
                }),
            )
            if (fieldProtects) {
                recordPlayerRule(state, pid, { type: "noDeckMill", by: "any" })
                log(state, `${player.name}：このターンの間、デッキは破棄されない。`)
                break
            }
        }
    }
    const actual = milled.length
    // デッキ不足・上限0で0枚のときも空の記録で上書きする（F7。上の blocked と同じ理由）
    if (actual === 0) state.lastDeckMill = { pid, cardIds: [] }
    recordMoved(state, milled)
    // mutual版の累計は誰が引き起こしたかを問わず加算する（既存millCountThisTurnはbyOpponent限定のまま別集計）
    noteMilled(state, pid, milled, actorPid, cause?.sourceType)
    log(state, `${player.name}のデッキを上から${actual}枚トラッシュへ送った。`)
    // 「相手のデッキを一度に◯枚以上破棄したとき」（アリゲイド）：破棄された側の相手のフィールドから発火する。
    // eventCount には実破棄枚数を渡し、minEventCount で閾値判定する
    if (actual > 0 && !state.winner) {
        state.lastDeckMill = { pid, cardIds: [...milled] }
        const millCauseId = cause?.sourceInstanceId ?? state.currentEffectSource?.instanceId
        const rebirths: CollectedTrigger[] = []
        collectOpponentDeckDiscardedRebirths(state, pid, rebirths, `deckMill:${pid}:${randomId()}`)
        resolveWithRebirths(state, "opponentDeckMilled", rebirths, (collect) => fireFieldEventTriggers(state, opponentOf(pid), "opponentDeckMilled", undefined, undefined, undefined, actual, {
            byOwnEffect: byOpponent,
            milledCardIds: [...milled],
            ...(millCauseId !== undefined ? { sourceInstanceId: millCauseId } : {}),
            ...(cause?.uTriggerHit === true ? { byUTriggerHit: true } : {}),
            ...(cause?.onAttackEffect === true || cause?.funsai === true ? { byOnAttackEffect: true } : {}),
        }, undefined, byOpponent && actorPid !== undefined ? deckMillHandItems(state, actorPid, milled) : undefined, undefined, undefined, collect))
        // 自分のアルティメットの「デッキ破棄効果」でマジックが破棄されたとき（BS24-056・BS24-078）。
        // 破棄を起こした発生源がアルティメットのときだけ、破棄した側のフィールドへ発火する
        if (byOpponent && actorPid !== undefined) {
            const srcUlt = millCauseId !== undefined ? state.players[actorPid].field.ultimates.find((u) => u.instanceId === millCauseId) : undefined
            const magicCount = milled.filter((id) => isMagicCard(getCard(id), "trash", state, pid)).length
            if (srcUlt !== undefined && magicCount > 0) {
                fireFieldEventTriggers(state, actorPid, "ownUltimateDeckMilledMagic", undefined, undefined, undefined, magicCount)
            }
        }
        // ownDeckMilledの鏡：破棄された側（pid）のフィールドから発火。byOpponentSpiritEffectOnlyの判定は
        // 既存のbySpiritEffect（相手のスピリットの効果による破棄か）をそのまま使う（BS16-039）
        fireFieldEventTriggers(state, pid, "ownDeckMilled", undefined, undefined, undefined, actual, {
            bySpiritEffect: byOpponent && effectSourceTypeMatches(["spirit"], cause?.sourceType, cause?.extraSourceTypes),
            byOpponentEffect: byOpponent,
        })
    }
    // 破棄されたカード自身の『デッキから破棄されたとき』（kind:"onMilledFromDeck"）。
    // 上のフィールド誘発の**後**に処理する（破棄そのものは先に確定させる）
    if (milled.length > 0 && !state.winner && !suppressMilled && options?.deferMilledTriggers === true) {
        // 破棄されたカード自身の効果は後続の resolveDeferredMilled まで後回し（SD39-X01 Q16872）
        recordDeferredMilled(state, { pid, cardIds: [...milled], byOpponent, ...(cause?.sourceType !== undefined ? { sourceType: cause.sourceType } : {}), ...(cause?.extraSourceTypes !== undefined ? { extraSourceTypes: cause.extraSourceTypes } : {}) })
    } else if (milled.length > 0 && !state.winner) {
        if (!suppressMilled) resolveMilledFromDeck(state, pid, milled, cause, undefined, byOpponent)
        // 破棄されたマジックを手元へ（BS06混迷する魔法実験場Lv2）。
        // カード自身の効果（onMilledFromDeck）の方が優先なので、その解決の**後**に残りを拾う
        if (byOpponent) collectMilledMagicToTegamoto(state, pid, milled)
    }
    return actual
}

// kind:"milledMagicToTegamoto"（BS06混迷する魔法実験場Lv2）：破棄されたマジックカードを
// トラッシュから手元(tegamoto)へ移し、手札同様に使用できるものとして記録する
export function collectMilledMagicToTegamoto(state: GameState, pid: PlayerId, milled: string[]): void {
    const activeSource = effectSources(state, pid).find((source) =>
        getCard(source.cardId).effects.some(
            (e) =>
                e.kind === "milledMagicToTegamoto" &&
                entryActive(state, pid, source, e, currentLevel(source).level),
        ),
    )
    if (!activeSource || trashFrozen(state)) return
    const player = state.players[pid]
    const moved: string[] = []
    for (const cardId of milled) {
        if (!isMagicCard(getCard(cardId), "trash", state, pid)) continue
        const idx = player.trashCards.lastIndexOf(cardId)
        if (idx === -1) continue // onMilledFromDeck が先に取り除いたカード
        if (takeFromTrash(state, pid, idx, { effectOf: pid, sourceCardId: activeSource.cardId }) === null) continue
        noteCoverage(effectSources(state, pid).flatMap((s) => getCard(s.cardId).effects).find((e) => e.kind === "milledMagicToTegamoto"), "milledMagicToTegamoto")
        player.tegamoto.push(cardId)
        moved.push(getCard(cardId).name)
    }
    if (moved.length > 0) {
        log(
            state,
            `${player.name}は、破棄されたマジックカード${moved.length}枚（${moved.join("、")}）をオープンして手元に置いた。`,
        )
    }
}

// kind:"deckMillNegate"（BS08鳳翼の聖剣Lv2）：この破棄を無効にできる発生源を探す。
// 見つかったら [発生源, エントリ] を返す。**支払えないなら候補にしない**（確認を出しても意味がないため）
export function findDeckMillNegate(
    state: GameState,
    pid: PlayerId,
    cause?: { sourceType?: CardType; extraSourceTypes?: CardType[]; funsai?: true },
): { source: CardInstance; effect: Extract<EffectDef, { kind: "deckMillNegate" }> } | null {
    for (const source of effectSources(state, pid)) {
        const level = currentLevel(source).level
        for (const effect of getCard(source.cardId).effects) {
            if (effect.kind !== "deckMillNegate") continue
            if (!entryActive(state, pid, source, effect, level)) continue
            // 「相手の**スピリット**の効果で」。種別が渡っていない呼び出しでは、
            // onMilledFromDeck と同じく限定を緩めない側に倒して発火させない
            if (effect.by === "opponentSpiritEffect" && !effectSourceTypeMatches(["spirit"], cause?.sourceType, cause?.extraSourceTypes)) continue
            // 見出しの『相手のターン』限定（BS15-028／030／042）。自分のターン中の破棄は無効にできない
            if (effect.turn === "opponent" && state.turnPlayer === pid) continue
            // 「【粉砕】以外の」（【粉砕】は resolveFunsai だけが cause.funsai を立てる）
            if (effect.exceptFunsai && cause?.funsai === true) continue
            if ("ownLifeToReserve" in effect.cost) {
                if (state.players[pid].life < effect.cost.ownLifeToReserve) continue
                if (!canPayLife(state, lifeCostQuery(pid, effect.cost.ownLifeToReserve, source))) continue
            } else {
                if (source.isRested) continue
            }
            noteCoverage(effect, "deckMillNegate")
            return { source, effect }
        }
    }
    return null
}

// 破棄を見送って**その場で**確認を出す。出した（＝この破棄を保留した）なら true。
// 非対話（smoke）では確認を出せないので、その場で支払って無効にする（「〜できる」を常に発動する簡略化）。
//
// 以前は GameState.pendingDeckMillNegates へ積み、handleAction の末尾＝「安全な地点」で確認していた。
// 破棄の途中では中断できなかったためだが、再開スタックの導入でここから直接中断できるようになった
// （docs/design/RESUME_STACK.md §7）。millDeck の呼び出し8箇所はいずれも
// 「millDeck の後ろに処理が無い」か「返り値0でスキップされる」ので、呼び出し元の改修は要らない
export function trySuspendDeckMillNegate(
    state: GameState,
    pid: PlayerId,
    count: number,
    actorPid: PlayerId,
    cause?: { sourceType?: CardType; extraSourceTypes?: CardType[]; funsai?: true },
): boolean {
    if (count <= 0 || state.winner) return false
    // すでに別の選択待ちがあるならここでは中断できない。破棄を止めてしまうと
    // 「無効にできたのに聞かれないまま破棄されない」ことになるので、通常どおり破棄させる
    if (state.pendingChoice) return false
    const found = findDeckMillNegate(state, pid, cause)
    if (!found) return false
    // BS15共通器：thenReturnCauseToDeckBottom用。この破棄を起こした発生源インスタンスを、
    // 確認の再入をまたいで持ち回るため今のうちに控える（EFFECT_SOURCE_CONTEXT.md）
    const causingInstanceId = found.effect.thenReturnCauseToDeckBottom ? state.currentEffectSource?.instanceId : undefined
    if (!state.interactiveTargets) {
        payDeckMillNegateCost(state, pid, found.source, found.effect, causingInstanceId, actorPid)
        return true
    }
    const askLifeSoul =
        "ownLifeToReserve" in found.effect.cost &&
        needsLifeSoulChoice(state, pid, found.effect.cost.ownLifeToReserve, "reserve")
    suspend(state, {
        pid,
        kind: "option",
        prompt:
            "ownLifeToReserve" in found.effect.cost
                ? `${getCard(found.source.cardId).name}：ライフのコア${found.effect.cost.ownLifeToReserve}個をリザーブに置いて、デッキの破棄を無効にしますか？`
                : `${getCard(found.source.cardId).name}：このスピリットを疲労させて、デッキの破棄を無効にしますか？`,
        candidates: [],
        options: askLifeSoul
            ? ["無効にする（[ソウルコア]は残す）", "無効にする（[ソウルコア]を含める）"]
            : ["無効にする"],
        optional: true,
        ...(askLifeSoul ? {} : { confirm: true as const }),
        deckMillNegate: {
            pid,
            sourceInstanceId: found.source.instanceId,
            effectId: found.effect.id,
            count,
            actorPid,
            ...(cause?.sourceType ? { sourceType: cause.sourceType } : {}),
            ...(causingInstanceId !== undefined ? { causingInstanceId } : {}),
        },
        action: { type: "noop" },
        selfInstanceId: found.source.instanceId,
    })
    return true
}

// 無効化のコスト（ライフのコアN個を持ち主のリザーブへ）を支払い、無効になった旨をログに出す。
// actorPid＝破棄を起こした側（無効化が成立したときの ownDeckMillPrevented の発火用）
export function payDeckMillNegateCost(
    state: GameState,
    pid: PlayerId,
    source: CardInstance,
    effect: Extract<EffectDef, { kind: "deckMillNegate" }>,
    causingInstanceId?: string,
    actorPid?: PlayerId,
    soulFromLife = false,
): void {
    const player = state.players[pid]
    if ("ownLifeToReserve" in effect.cost) {
        const { taken: paid, soulToReserve } = takeLifeCores(state, pid, effect.cost.ownLifeToReserve, "reserve", { ...(soulFromLife ? { soulFromLife: true } : {}) })
        recordLifeLoss(state, pid, paid, source, "cost")
        player.reserve += paid
        log(
            state,
            `${getCard(source.cardId).name}：${player.name}はライフのコア${paid}個をリザーブに置き、デッキの破棄を無効にした。（残りライフ${player.life}）`,
        )
        if (paid > 0 && settleLifeZero(state, pid) !== "lost") fireLifeLostTriggers(state, pid, { lifeReduced: paid, ...(soulToReserve ? { soulCoreToReserve: true as const } : {}), lifeLossCause: { pid, kind: "cost", sourceInst: source } }, "ownFirst")
    } else {
        exhaustSpirit(state, pid, source, { kind: "cost", actorPid: pid, sourceType: undefined })
        log(state, `${getCard(source.cardId).name}：${player.name}はこのスピリットを疲労させ、デッキの破棄を無効にした。`)
    }
    // BS15共通器：thenReturnCauseToDeckBottom（BS15-042オリンピアの天使アラトロンLv2）
    if (effect.thenReturnCauseToDeckBottom && causingInstanceId !== undefined) {
        const causePid = pid === "p1" ? "p2" : "p1"
        const cause = findBattler(state.players[causePid], causingInstanceId)
        if (cause) {
            returnSpiritToDeckBottom(state, causePid, cause, getCard(source.cardId).name)
        } else {
            log(state, `${getCard(source.cardId).name}：破棄を起こしたスピリットは既に場にいなかった。`)
        }
    }
    if (actorPid !== undefined && !state.winner) fireOwnDeckMillPrevented(state, actorPid)
}

// 保留していた「デッキ破棄の無効化」の確認で、承認されたときの処理。
// 発生源が場を離れている／ライフが足りなくなっているなら無効にできないので、見送っていた破棄を行う
export function applyDeckMillNegate(
    state: GameState,
    entry: NonNullable<PendingChoice["deckMillNegate"]>,
    chosenOption?: string,
): void {
    const source = effectSources(state, entry.pid).find((s) => s.instanceId === entry.sourceInstanceId)
    const effect = source
        ? getCard(source.cardId).effects.find(
              (e): e is Extract<EffectDef, { kind: "deckMillNegate" }> =>
                  e.kind === "deckMillNegate" && e.id === entry.effectId,
          )
        : undefined
    if (!source || !effect) {
        declineDeckMillNegate(state, entry)
        return
    }
    const canPay =
        "ownLifeToReserve" in effect.cost
            ? state.players[entry.pid].life >= effect.cost.ownLifeToReserve &&
              canPayLife(state, lifeCostQuery(entry.pid, effect.cost.ownLifeToReserve, source))
            : !source.isRested
    if (!canPay) {
        declineDeckMillNegate(state, entry)
        return
    }
    payDeckMillNegateCost(state, entry.pid, source, effect, entry.causingInstanceId, entry.actorPid, chosenOption?.includes("[ソウルコア]を含める") === true)
    // 無効化されて破棄が0枚になった場合も空の記録で上書きする（F7）
    state.lastDeckMill = { pid: entry.pid, cardIds: [] }
}

// 同上、断られたときの処理。見送っていた破棄をここで行う（skipNegate で確認の再入を防ぐ）
export function declineDeckMillNegate(
    state: GameState,
    entry: NonNullable<PendingChoice["deckMillNegate"]>,
): void {
    millDeck(
        state,
        entry.pid,
        entry.count,
        entry.actorPid,
        entry.sourceType ? { sourceType: entry.sourceType } : undefined,
        { skipNegate: true },
    )
}

function onMilledByMatches(
    effect: Extract<EffectDef, { kind: "onMilledFromDeck" }>,
    byOpponent: boolean,
    onlyAlsoByUTrigger: true | undefined,
    cause: { sourceType?: CardType; extraSourceTypes?: CardType[] } | undefined,
): boolean {
    const by = effect.by
    switch (by) {
        case "opponentEffect":
            return byOpponent && (onlyAlsoByUTrigger !== true || effect.alsoByOpponentUTrigger === true)
        case "opponentSpiritEffect":
            // 「相手の**スピリット**の効果で」（BS08鳳翼の聖剣）は発生源の種別まで一致を要求する。
            // 種別が渡っていない呼び出しでは、限定を緩めない側に倒して発火させない
            return (
                byOpponent &&
                (onlyAlsoByUTrigger !== true || effect.alsoByOpponentUTrigger === true) &&
                effectSourceTypeMatches(["spirit"], cause?.sourceType, cause?.extraSourceTypes)
            )
        case "opponentUTriggerOnly":
            return onlyAlsoByUTrigger === true
        case "anyEffect":
            return onlyAlsoByUTrigger !== true || effect.alsoByOpponentUTrigger === true
        case "ownEffect":
            return !byOpponent && onlyAlsoByUTrigger !== true
        case "source":
            return false
        default: {
            const _exhaustive: never = by
            throw new Error(`未対応の onMilledFromDeck.by: ${String(_exhaustive)}`)
        }
    }
}

// 破棄されたマジックをコストを支払わずに発揮する（then:"castThisMagicFree"）。
// 「使用」ではなく効果だけが発揮されるので、resolveMagic を通さず効果本体だけを解決する
// （コスト・無効化・使用時誘発を挟まない）。発揮後はトラッシュに残る
export function applyMilledMagicFreeCast(state: GameState, info: NonNullable<PendingChoice["milledMagicFreeCast"]>): void {
    const player = state.players[info.pid]
    const idx = player.trashCards.lastIndexOf(info.cardId)
    if (idx === -1) return
    if (takeFromTrash(state, info.pid, idx, { effectOf: info.pid, sourceCardId: info.cardId, ...(info.beforeTrash ? { beforeTrash: true as const } : {}) }) === null) return
    log(state, `${player.name}の${getCard(info.cardId).name}は、デッキから破棄されたためコストを支払わずに発揮された。`)
    putToTrash(state, info.pid, info.cardId, { noNotifyReason: "returnFromTrash" })
    resolveMagicEffects(state, info.pid, info.cardId, "flash", undefined)
}

// 破棄されたカードのうち kind:"onMilledFromDeck" を持つものを解決する。
// 発火したカードは**トラッシュから取り除いてから**処理する（マジックは即時発揮、ネクサスは無償配置）
export function resolveMilledFromDeck(
    state: GameState,
    pid: PlayerId,
    milled: string[],
    cause?: { sourceType?: CardType; extraSourceTypes?: CardType[]; sourceInstanceId?: string; sourceCardId?: string; sourceColors?: Color[] },
    onlyAlsoByUTrigger?: true,
    byOpponent = true,
): void {
    const player = state.players[pid]
    const actorPid = byOpponent ? opponentOf(pid) : pid
    const sourceCardId =
        cause?.sourceCardId ??
        (cause?.sourceInstanceId !== undefined ? findInstanceAnywhere(state, cause.sourceInstanceId)?.cardId : undefined) ??
        (state.currentEffectSource?.pid === actorPid ? state.currentEffectSource.cardId : undefined)
    for (const cardId of milled) {
        const trashOff = trashCardEffectsDisabled(state, cardId, pid)
        for (const effect of getCard(cardId).effects) {
            if (effect.kind !== "onMilledFromDeck") continue
            // トラッシュに置かれる前に発揮するもの（beforeTrash）は、トラッシュの効果を使えない間も
            // 自身の召喚・発揮までできる（Q6491・Q25546）。「破棄されたとき」型は止まる（Q12320）
            const beforeTrash = "beforeTrash" in effect && effect.beforeTrash === true ? (true as const) : undefined
            if (trashOff && beforeTrash === undefined) continue
            if ("interceptBeforeTrash" in effect && effect.interceptBeforeTrash) continue
            if (effect.by === "source") continue
            if (!onMilledByMatches(effect, byOpponent, onlyAlsoByUTrigger, cause)) continue
            if (effect.sourceName !== undefined && (sourceCardId === undefined || getCard(sourceCardId).name !== effect.sourceName)) continue
            // F8②（BS29-008-1）：thenAction＝then の代わりに解決するアクション（draw count:2）。
            // カードはトラッシュに残したまま。解決の時点は段2・全員の判定の後（呼び出し側のまま）
            if (effect.thenAction !== undefined) {
                noteCoverage(effect, "onMilledFromDeck")
                if (effect.thenReturnThisToHand) {
                    // BS42-093-1：「相手のスピリット1体を手札に戻し、このマジックカードを
                    // 手札に加えることができる」＝全体が任意で、確認は1回だけ。相手
                    // スピリットがいなくてもこのカードは手札に加える（thenAction が
                    // 空振りしても sequence の続きで手札へ移す）。対象選択で中断したら
                    // sequence の継続で手札行きが後から解決する
                    const whole = {
                        type: "sequence" as const,
                        actions: [
                            effect.thenAction,
                            { type: "moveCards" as const, from: "trash" as const, dest: "hand" as const, count: 1, onlyCardIds: [cardId] },
                        ],
                    }
                    if (state.interactiveTargets) {
                        suspend(state, {
                            pid,
                            kind: "option",
                            prompt: `${getCard(cardId).name}の効果を発動しますか？`,
                            candidates: [],
                            options: ["発動する"],
                            optional: true,
                            confirm: true,
                            action: whole,
                            selfInstanceId: null,
                            sourceCardId: cardId,
                            effectDefId: effect.id,
                            effectSource: { type: getCard(cardId).type, colors: getCard(cardId).colors },
                        })
                    } else {
                        resolveAction(state, pid, null, whole, undefined, getCard(cardId).colors, getCard(cardId).type, undefined, undefined, cardId)
                    }
                    break
                }
                resolveAction(state, pid, null, effect.thenAction, undefined, getCard(cardId).colors, "spirit", undefined, undefined, cardId)
                if (effect.thenSummonThisSpiritFree) {
                    if (state.pendingChoice) {
                        pushSameEffectContinuation(state, [
                            {
                                kind: "action",
                                selfInstanceId: null,
                                actorPid: pid,
                                action: { type: "moveCards", from: "trash", dest: "summon", pay: "free", count: 1, ask: true, onlyCardIds: [cardId] },
                            },
                        ])
                    } else {
                        const idx = player.trashCards.lastIndexOf(cardId)
                        if (idx !== -1) spiritMillFreeSummonOrConfirm(state, pid, idx)
                    }
                }
                break
            }
            const idx = player.trashCards.lastIndexOf(cardId)
            if (idx === -1) continue
            // 器AR：summonThisSpiritFree（BS13-034）は「できる」＝任意なので、トラッシュに置いたまま
            // 確認（非対話は自動召喚）に回す。他の2つ（無条件）とは違いここではまだ取り除かない
            if (effect.then === "summonThisSpiritFree") {
                noteCoverage(effect, "onMilledFromDeck")
                spiritMillFreeSummonOrConfirm(state, pid, idx, beforeTrash)
                break
            }
            // 器BS16：destroyMillSource / voidOpponentLife はどちらも**カード自身は破棄されたまま
            // トラッシュに残る**（マジック/ネクサスのように場へ出ないため splice しない）
            if (effect.then === "destroyMillSource") {
                noteCoverage(effect, "onMilledFromDeck")
                const causer = state.currentEffectSource
                const causerInst =
                    causer?.instanceId !== undefined
                        ? findBattler(state.players[opponentOf(pid)], causer.instanceId)
                        : undefined
                if (causerInst) {
                    resolveAction(state, pid, null, { type: "destroy", count: 1 }, causerInst.instanceId, getCard(cardId).colors, "spirit")
                }
                if (effect.thenBlockAllDeckMillThisTurn) {
                    recordPlayerRule(state, pid, { type: "noDeckMill", by: "any" })
                }
                break
            }
            if (effect.then === "voidOpponentLife") {
                noteCoverage(effect, "onMilledFromDeck")
                resolveAction(state, pid, null, { type: "lifeCrush", count: 1, dest: "void" }, undefined, getCard(cardId).colors, "spirit")
                break
            }
            // 器BS25：returnThisToHand（BS25-080）は強制で手札に戻る。Uトリガーで置かれた経路
            // （onlyAlsoByUTrigger）でも同じ形で解決する
            if (effect.then === "returnThisToHand") {
                noteCoverage(effect, "onMilledFromDeck")
                if (handGainDenial(state, { pid, from: "trash", cause: "effect", cardId: cardId })) {
                    log(state, `${player.name}は手札を増やせないため、${getCard(cardId).name}はトラッシュに残った。`)
                } else if (takeFromTrash(state, pid, idx, { effectOf: pid, sourceCardId: cardId }) !== null) {
                    const name = getCard(cardId).name
                    addToHand(state, pid, [cardId], { gate: "checked", beforeNotify: () => log(state, `${player.name}の${name}は、デッキからトラッシュに置かれたため手札に戻った。`) })
                }
                break
            }
            if (effect.then === "deployThisNexusFree" && placeDenial(cardId, false) !== null) break
            // 「発揮できる」（optional）のマジックは、対話では確認を出す。断ればトラッシュに残る
            if (effect.then === "castThisMagicFree" && effect.optional === true && state.interactiveTargets) {
                noteCoverage(effect, "onMilledFromDeck")
                suspend(state, {
                    pid,
                    kind: "option",
                    prompt: `${getCard(cardId).name}：コストを支払わずにフラッシュ効果を発揮しますか？`,
                    candidates: [],
                    options: ["発揮する"],
                    optional: true,
                    confirm: true,
                    milledMagicFreeCast: { pid, cardId, ...(beforeTrash ? { beforeTrash: true as const } : {}) },
                    action: { type: "noop" },
                    selfInstanceId: null,
                    sourceCardId: cardId,
                })
                break
            }
            if (effect.then === "castThisMagicFree") {
                noteCoverage(effect, "onMilledFromDeck")
                applyMilledMagicFreeCast(state, { pid, cardId, ...(beforeTrash ? { beforeTrash: true as const } : {}) })
                break
            }
            if (takeFromTrash(state, pid, idx, { effectOf: pid, sourceCardId: cardId, ...(beforeTrash ? { beforeTrash: true as const } : {}) }) === null) break
            noteCoverage(effect, "onMilledFromDeck")
            const name = getCard(cardId).name
            const inst = createInstance(cardId, state.turn, 0)
            placeNexusOnField(player, inst)
            log(state, `${player.name}の${name}は、デッキから破棄されたためコストを支払わずに配置された。`)
            fireNexusDeployed(state, pid, inst, [])
            break
        }
    }
    if (onlyAlsoByUTrigger !== true && !state.winner) {
        const inst = cause?.sourceInstanceId !== undefined ? (findInstanceAnywhere(state, cause.sourceInstanceId) ?? null) : null
        const fallbackSrc = state.currentEffectSource?.pid === actorPid ? state.currentEffectSource : undefined
        const sourceInfo: DeckEffectSourceInfo = {
            actorPid,
            instance: inst,
            ...(sourceCardId !== undefined ? { cardId: sourceCardId } : {}),
            ...(cause?.sourceColors !== undefined ? { colors: cause.sourceColors } : fallbackSrc?.colors !== undefined ? { colors: fallbackSrc.colors } : {}),
            ...(cause?.sourceType !== undefined ? { type: cause.sourceType } : fallbackSrc?.type !== undefined ? { type: fallbackSrc.type } : {}),
            ...(cause?.extraSourceTypes !== undefined ? { extraTypes: cause.extraSourceTypes } : fallbackSrc?.extraSourceTypes !== undefined ? { extraTypes: fallbackSrc.extraSourceTypes } : {}),
        }
        offerMilledSourceToHand(state, pid, milled, sourceInfo, false, "deck")
    }
}

export type OfferTrashToHandAction = Extract<EffectAction, { type: "offerTrashToHand" }>

function trashToHandAvailable(state: GameState, pid: PlayerId, cardId: string): boolean {
    if (trashFrozen(state)) return false
    if (!state.players[pid].trashCards.includes(cardId)) return false
    return handGainDenial(state, { pid, from: "trash", cause: "effect", cardId: cardId }) === null
}

// PR19-1：手札回収の支払い先（pick に合う自分の創界神ネクサスで、ボイドへ取れるコアがあるもの）
function payGrandwalkerCandidates(state: GameState, pid: PlayerId, pick: GrandwalkerPick): { pid: PlayerId; inst: CardInstance }[] {
    return matchingGrandwalkers(state, pid, pick).filter(
        (m) => grandwalkerTakeableCores(state, m.pid, m.inst, "void", pid, state.currentEffectSource) >= 1,
    )
}

function trashToTegamotoAvailable(state: GameState, pid: PlayerId, cardId: string): boolean {
    if (trashFrozen(state)) return false
    return state.players[pid].trashCards.includes(cardId)
}

function trashSummonAvailable(state: GameState, pid: PlayerId, cardId: string, pay: { fixed: number } | "free"): boolean {
    if (trashFrozen(state) || trashCardEffectsDisabled(state, cardId, pid)) return false
    if (!state.players[pid].trashCards.includes(cardId)) return false
    const isPaid = pay !== "free"
    if (summonDenial(state, { pid, cardId, from: "trash", cause: "effect", ...(isPaid ? { paid: true as const } : {}) }) !== null) return false
    const card = getCard(cardId)
    const cost =
        pay === "free"
            ? 0
            : resolveEffectPay(state, pid, card, pay, { fromHand: false, origin: "trash", effectSummon: true, effectSourceColors: card.colors, summonSuppression: undefined }).cost
    const maintain = summonMinCores(state, pid, card)
    const toll = summonVoidToll(state, card, pid, undefined)
    return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, cost + maintain + toll, false, false, undefined, maintain) !== null
}

function trashPlaceFixedAvailable(state: GameState, pid: PlayerId, cardId: string, fixed: number): boolean {
    if (trashFrozen(state) || trashCardEffectsDisabled(state, cardId, pid)) return false
    if (!state.players[pid].trashCards.includes(cardId)) return false
    const card = getCard(cardId)
    if (card.type !== "nexus" || placeDenial(cardId, true) !== null) return false
    const { cost } = resolveEffectPay(state, pid, card, { fixed }, { fromHand: false, origin: "trash", effectSummon: false, summonSuppression: undefined })
    const maintain = summonMinCores(state, pid, card)
    const toll = summonVoidToll(state, card, pid, undefined)
    return voidTollPayable(state, pid, toll) && summonPayPlan(state, pid, cost + maintain + toll, false, false, undefined, maintain) !== null
}

// 自分の◯◯の効果（《神託》の配置時含む）でトラッシュに置かれたカードのうち、
// onMilledFromDeck (by:"source") に合うものを集めて任意の手札回収・自己召喚・強制回収/配置へ渡す（BS44-086/088/092・BS45-034・BS46-091・BSC32-009等。Q614・Q7353・Q25559・Q25600・Q28146）
// fromZone:"revealed"（オープン後の破棄）は alsoFromRevealed:true、"hand"（手札から破棄された後）は alsoFromHandDiscard:true を持つ効果だけを候補にする（確定規則 Q256）
export function offerMilledSourceToHand(
    state: GameState,
    pid: PlayerId,
    placedCardIds: string[],
    source: DeckEffectSourceInfo,
    fromOracle: boolean,
    fromZone: "deck" | "revealed" | "hand",
): void {
    const items: OfferTrashToHandAction["items"] = []
    for (const cardId of placedCardIds) {
        if (trashCardEffectsDisabled(state, cardId, pid)) continue
        for (const effect of getCard(cardId).effects) {
            if (effect.kind !== "onMilledFromDeck" || effect.by !== "source") continue
            if (fromOracle ? !effect.alsoOracle : "oracleOnly" in effect && effect.oracleOnly === true) continue
            if (fromZone === "revealed" && !("alsoFromRevealed" in effect && effect.alsoFromRevealed === true)) continue
            if (fromZone === "hand" && !("alsoFromHandDiscard" in effect && effect.alsoFromHandDiscard === true)) continue
            if (!matchesDeckEffectSource(state, pid, effect.source, source)) continue
            if (effect.thenAction !== undefined) {
                items.push({
                    pid,
                    cardId,
                    effectId: effect.id,
                    stayInTrashAction: effect.thenAction,
                    stayInTrashOptional: effect.optional,
                })
                break
            }
            if (effect.then === "summonThis") {
                if (!trashSummonAvailable(state, pid, cardId, effect.pay)) continue
                items.push({ pid, cardId, effectId: effect.id, summonPay: effect.pay })
                break
            }
            if ("placePay" in effect && effect.placePay) {
                if (!trashToHandAvailable(state, pid, cardId) && !trashPlaceFixedAvailable(state, pid, cardId, effect.placePay.fixed)) continue
                items.push({ pid, cardId, effectId: effect.id, placePayFixed: effect.placePay.fixed })
                break
            }
            if (effect.then === "placeThisToTegamoto") {
                if (!trashToTegamotoAvailable(state, pid, cardId)) continue
                items.push({
                    pid,
                    cardId,
                    effectId: effect.id,
                    dest: "tegamoto",
                    ...(effect.thenIfAddedFromTrash !== undefined ? { thenAction: effect.thenIfAddedFromTrash } : {}),
                })
                break
            }
            if (!trashToHandAvailable(state, pid, cardId)) continue
            if (effect.payGrandwalkerCore !== undefined && payGrandwalkerCandidates(state, pid, effect.payGrandwalkerCore).length === 0) continue
            items.push({
                pid,
                cardId,
                effectId: effect.id,
                ...(effect.payGrandwalkerCore !== undefined ? { payGrandwalkerPick: effect.payGrandwalkerCore } : {}),
                ...(effect.thenIfAddedFromTrash !== undefined ? { thenAction: effect.thenIfAddedFromTrash } : {}),
            })
            break
        }
    }
    if (items.length === 0) return
    const action: OfferTrashToHandAction = { type: "offerTrashToHand", items, cursor: 0 }
    if (state.pendingChoice) {
        pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: null, actorPid: pid, action }])
        return
    }
    stepOfferTrashToHand(state, pid, action)
}

export function stepOfferTrashToHand(
    state: GameState,
    owner: PlayerId,
    action: OfferTrashToHandAction,
    chosenOption?: string,
    targetInstanceId?: string,
): void {
    const itemAvailable = (item: OfferTrashToHandAction["items"][number]): boolean =>
        item.stayInTrashAction !== undefined
            ? state.players[item.pid].trashCards.includes(item.cardId) && !trashCardEffectsDisabled(state, item.cardId, item.pid)
            : item.summonPay !== undefined
              ? trashSummonAvailable(state, item.pid, item.cardId, item.summonPay)
              : item.placePayFixed !== undefined
                ? trashToHandAvailable(state, item.pid, item.cardId) || trashPlaceFixedAvailable(state, item.pid, item.cardId, item.placePayFixed)
                : item.dest === "tegamoto"
                  ? trashToTegamotoAvailable(state, item.pid, item.cardId)
                  : trashToHandAvailable(state, item.pid, item.cardId) &&
                    (item.payGrandwalkerPick === undefined || payGrandwalkerCandidates(state, item.pid, item.payGrandwalkerPick).length > 0)

    const moveOne = (item: OfferTrashToHandAction["items"][number], mode?: "hand" | "placeNexus", payTargetId?: string): void => {
        const player = state.players[item.pid]
        const idx = player.trashCards.lastIndexOf(item.cardId)
        if (idx === -1) return
        const card = getCard(item.cardId)
        const entry = card.effects.find((e) => e.kind === "onMilledFromDeck" && e.id === item.effectId)
        if (item.stayInTrashAction !== undefined) {
            if (trashCardEffectsDisabled(state, item.cardId, item.pid)) return
            if (entry !== undefined) noteCoverage(entry, "onMilledFromDeck")
            log(state, `${player.name}はトラッシュの${card.name}の効果を発揮した。`)
            resolveAction(state, item.pid, null, item.stayInTrashAction, undefined, card.colors, card.type, undefined, undefined, item.cardId)
            return
        }
        if (item.summonPay !== undefined) {
            if (!trashSummonAvailable(state, item.pid, item.cardId, item.summonPay)) return
            if (entry !== undefined) noteCoverage(entry, "onMilledFromDeck")
            summonFreeFromTrashIndex(
                state,
                item.pid,
                card.name,
                idx,
                item.summonPay === "free"
                    ? { effectSourceColors: card.colors }
                    : { effectPay: item.summonPay, effectSourceColors: card.colors },
            )
            return
        }
        if (item.placePayFixed !== undefined && mode === "placeNexus") {
            if (!trashPlaceFixedAvailable(state, item.pid, item.cardId, item.placePayFixed)) return
            if (takeFromTrash(state, item.pid, idx, { effectOf: item.pid, sourceCardId: item.cardId }) === null) return
            if (entry !== undefined) noteCoverage(entry, "onMilledFromDeck")
            resolveAction(state, item.pid, null, {
                type: "revealApplyOne",
                cardId: item.cardId,
                srcPid: item.pid,
                dest: "placeNexus",
                pay: { fixed: item.placePayFixed },
            })
            return
        }
        if (item.dest === "tegamoto") {
            if (!trashToTegamotoAvailable(state, item.pid, item.cardId)) return
            if (takeFromTrash(state, item.pid, idx, { effectOf: item.pid, sourceCardId: item.cardId }) === null) return
            if (entry !== undefined) noteCoverage(entry, "onMilledFromDeck")
            resolveAction(state, item.pid, null, {
                type: "revealApplyOne",
                cardId: item.cardId,
                srcPid: item.pid,
                dest: "tegamoto",
            })
            if (item.thenAction !== undefined) {
                resolveAction(state, item.pid, null, item.thenAction, undefined, card.colors, card.type, undefined, undefined, item.cardId)
            }
            return
        }
        if (!trashToHandAvailable(state, item.pid, item.cardId)) return
        if (item.payGrandwalkerPick !== undefined) {
            const cands = payGrandwalkerCandidates(state, item.pid, item.payGrandwalkerPick)
            const chosen = cands.find((m) => m.inst.instanceId === payTargetId) ?? cands[0]
            if (chosen === undefined) return
            resolveAction(state, item.pid, null, {
                type: "takeGrandwalkerCores",
                pick: { ...item.payGrandwalkerPick, instanceIn: [chosen.inst.instanceId] },
                to: "void",
                count: 1,
                share: "one",
            }, undefined, card.colors, card.type, undefined, undefined, item.cardId)
            if (state.pendingChoice) return
        }
        if (takeFromTrash(state, item.pid, idx, { effectOf: item.pid, sourceCardId: item.cardId }) === null) return
        if (entry !== undefined) noteCoverage(entry, "onMilledFromDeck")
        addToHand(state, item.pid, [item.cardId], { gate: "checked", effectPid: item.pid, beforeNotify: () => log(state, `${player.name}は${card.name}の効果で、トラッシュから手札に加えた。`) })
        if (item.thenAction !== undefined) {
            resolveAction(state, item.pid, null, item.thenAction, undefined, card.colors, card.type, undefined, undefined, item.cardId)
        }
    }

    if (action.cursor > 0) {
        const prev = action.items[action.cursor - 1]
        if (prev !== undefined) {
            if (prev.placePayFixed !== undefined) {
                const mode = chosenOption === "手札に加える"
                    ? "hand"
                    : chosenOption === `${prev.placePayFixed}コスト支払って配置する`
                      ? "placeNexus"
                      : null
                if (mode !== null) {
                    moveOne(prev, mode)
                    if (state.pendingChoice) {
                        if (action.cursor < action.items.length) {
                            pushSameEffectContinuation(state, [{
                                kind: "action",
                                selfInstanceId: null,
                                actorPid: owner,
                                action: { type: "offerTrashToHand", items: action.items, cursor: action.cursor },
                            }])
                        }
                        return
                    }
                }
            } else {
                const accept =
                    prev.stayInTrashAction !== undefined
                        ? chosenOption === "発揮する"
                        : prev.summonPay !== undefined
                          ? chosenOption === "召喚する"
                          : prev.dest === "tegamoto"
                            ? chosenOption === "手元に置く"
                            : chosenOption === "手札に加える" || (prev.payGrandwalkerPick !== undefined && targetInstanceId !== undefined)
                if (accept) {
                    // 支払い先の創界神が複数あるときは持ち主が選ぶ（PR19-1）
                    if (prev.payGrandwalkerPick !== undefined && targetInstanceId === undefined && state.interactiveTargets) {
                        const cands = payGrandwalkerCandidates(state, prev.pid, prev.payGrandwalkerPick)
                        if (cands.length > 1) {
                            requestChoice(
                                state,
                                prev.pid,
                                `${getCard(prev.cardId).name}：コア1個をボイドに置く自分の創界神ネクサスを選んでください`,
                                cands.map((m) => m.inst.instanceId),
                                false,
                                { type: "offerTrashToHand", items: action.items, cursor: action.cursor },
                                null,
                                "target",
                                undefined,
                                prev.pid,
                                undefined,
                                { sourceCardId: prev.cardId },
                            )
                            return
                        }
                    }
                    moveOne(prev, undefined, targetInstanceId)
                    if (state.pendingChoice) {
                        if (action.cursor < action.items.length) {
                            pushSameEffectContinuation(state, [{
                                kind: "action",
                                selfInstanceId: null,
                                actorPid: owner,
                                action: { type: "offerTrashToHand", items: action.items, cursor: action.cursor },
                            }])
                        }
                        return
                    }
                }
            }
        }
    }

    for (let i = action.cursor; i < action.items.length; i++) {
        const item = action.items[i]!
        if (!itemAvailable(item)) continue
        if (item.placePayFixed !== undefined) {
            const handOk = trashToHandAvailable(state, item.pid, item.cardId)
            const placeOk = trashPlaceFixedAvailable(state, item.pid, item.cardId, item.placePayFixed)
            // Q28146：2コスト支払って配置できないときは強制で手札に加える
            if (!placeOk) {
                if (handOk) moveOne(item, "hand")
                if (state.pendingChoice) {
                    if (i + 1 < action.items.length) {
                        pushSameEffectContinuation(state, [{
                            kind: "action",
                            selfInstanceId: null,
                            actorPid: owner,
                            action: { type: "offerTrashToHand", items: action.items, cursor: i + 1 },
                        }])
                    }
                    return
                }
                continue
            }
            if (state.interactiveTargets) {
                const payLabel = `${item.placePayFixed}コスト支払って配置する`
                requestChoice(
                    state,
                    item.pid,
                    `${getCard(item.cardId).name}：トラッシュに置かれたこのカードを${item.placePayFixed}コスト支払って配置しますか？${handOk ? "（配置しない場合は手札に加えます）" : ""}`,
                    [],
                    false,
                    { type: "offerTrashToHand", items: action.items, cursor: i + 1 },
                    null,
                    "option",
                    handOk ? [payLabel, "手札に加える"] : [payLabel, "配置しない"],
                    item.pid,
                    undefined,
                    { sourceCardId: item.cardId },
                )
                return
            }
            moveOne(item, "placeNexus")
            if (state.pendingChoice) {
                if (i + 1 < action.items.length) {
                    pushSameEffectContinuation(state, [{
                        kind: "action",
                        selfInstanceId: null,
                        actorPid: owner,
                        action: { type: "offerTrashToHand", items: action.items, cursor: i + 1 },
                    }])
                }
                return
            }
            continue
        }
        if (item.stayInTrashAction !== undefined) {
            if (state.interactiveTargets && item.stayInTrashOptional === true) {
                requestChoice(
                    state,
                    item.pid,
                    `${getCard(item.cardId).name}：トラッシュに置かれたこのカードの効果を発揮しますか？`,
                    [],
                    false,
                    { type: "offerTrashToHand", items: action.items, cursor: i + 1 },
                    null,
                    "option",
                    ["発揮する", "発揮しない"],
                    item.pid,
                    undefined,
                    { sourceCardId: item.cardId },
                )
                return
            }
            moveOne(item)
            if (state.pendingChoice) {
                if (i + 1 < action.items.length) {
                    pushSameEffectContinuation(state, [{
                        kind: "action",
                        selfInstanceId: null,
                        actorPid: owner,
                        action: { type: "offerTrashToHand", items: action.items, cursor: i + 1 },
                    }])
                }
                return
            }
            continue
        }
        if (state.interactiveTargets) {
            const isSummon = item.summonPay !== undefined
            const isTegamoto = item.dest === "tegamoto"
            const summonText =
                item.summonPay === "free"
                    ? `${getCard(item.cardId).name}：トラッシュに置かれたこのカードをコストを支払わずに召喚しますか？`
                    : `${getCard(item.cardId).name}：トラッシュに置かれたこのカードを${item.summonPay?.fixed}コスト支払って召喚しますか？`
            requestChoice(
                state,
                item.pid,
                isSummon
                    ? summonText
                    : isTegamoto
                      ? `${getCard(item.cardId).name}：トラッシュに置かれたこのカードを手元に置きますか？`
                      : item.payGrandwalkerPick !== undefined
                        ? `${getCard(item.cardId).name}：自分の創界神ネクサスのコア1個をボイドに置いて、トラッシュに置かれたこのカードを手札に加えますか？`
                        : `${getCard(item.cardId).name}：トラッシュに置かれたこのカードを手札に加えますか？`,
                [],
                false,
                { type: "offerTrashToHand", items: action.items, cursor: i + 1 },
                null,
                "option",
                isSummon ? ["召喚する", "召喚しない"] : isTegamoto ? ["手元に置く", "手元に置かない"] : ["手札に加える", "手札に加えない"],
                item.pid,
                undefined,
                { sourceCardId: item.cardId }, // 聞いているのはこのカード自身の効果。省くと、置いた側（《神託》など）の効果文が出る
            )
            return
        }
        moveOne(item)
        if (state.pendingChoice) {
            if (i + 1 < action.items.length) {
                pushSameEffectContinuation(state, [{
                    kind: "action",
                    selfInstanceId: null,
                    actorPid: owner,
                    action: { type: "offerTrashToHand", items: action.items, cursor: i + 1 },
                }])
            }
            return
        }
    }
}
