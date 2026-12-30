// 効果を発揮させる（ACTION_VOCABULARY §3）：自分のスピリットの『召喚時』『破壊時』効果を、その出来事なしに発揮させる。
// 通常の誘発と同じ経路（fireTrigger）を通すので、条件・「〜できる」・ターンに1回もそのまま見る（2026-09-27 ユーザー確認）
import { entryActive } from "../../../../shared/rules/effectStop"
import { noteCoverage } from "../../../../shared/coverage"
import type { ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, EffectAction, EffectDef, GameState, PlayerId, ResolvedTargetFilter } from "../../type"
import { getCard, log, pushSameEffectContinuation, resolveInOrder, suspend } from "../GameState"
import { fireSummonTrigger, fireTrigger, requestChoice, resolveAction } from "../EffectModules"
import { summonedByBurst } from "../triggers"
import { requestCardChoice, targetableSpirits } from "../targeting"
import { bravesOf, currentLevel, effectActiveAtLevel, headingRewritesOn, matchesTarget, noSummonTriggerByCost } from "../../../../shared/rules"
import { isWaiting } from "../../../../shared/rules/waiting"
import { normalizeFilter, SELF_REQUIRED } from "./filter"
import { fireKeyword, keywordEntries } from "../keywords/keywordRepeat"
import { stripBurstSelfMove } from "../keywords/opponentDiscardedBurst"

type FireEffect = Extract<EffectAction, { type: "fireEffect" }>
type Triggered = Extract<EffectDef, { kind: "triggered" }>

// 「効果1つ」の単位。1つの効果を複数エントリに分けて書いたカード（BS13-048）があるので、
// きっかけ・レベル・条件・任意が同じエントリを1つにまとめる
// ponytail: 見出しが同じ別々の効果が2つあるカードは1つにまとまってしまう。現れたらデータ側に見出しの印を持たせる
function effectGroups(state: GameState, owner: PlayerId, inst: CardInstance, action: FireEffect): string[][] {
    return effectGroupsWithLabel(state, owner, inst, action).map((g) => g.ids)
}

function hasByOpponentDestroyOrVanishCond(e: Triggered): boolean {
    const c = e.condition
    if (typeof c !== "object" || c === null) return false
    if (e.trigger === "onDestroy" && "selfDestroyedByOpponent" in c && c.selfDestroyedByOpponent === true) return true
    if (e.trigger === "onVanish" && "selfVanishedByOpponent" in c && c.selfVanishedByOpponent === true) return true
    return false
}

// 『相手によるこのスピリットの消滅/破壊時』はデータ上 onDestroy(selfDestroyedByOpponent) と
// onVanish(selfVanishedByOpponent) の2エントリに分けて書くカードがある（BS35-012・021）。
// 同じカード内で対になっている onVanish 側を省き、1つの効果として扱う
function byOpponentDestroyOrVanishEntries(state: GameState, owner: PlayerId, src: CardInstance, level: number): Triggered[] {
    const matched = getCard(src.cardId).effects.filter(
        (e): e is Triggered =>
            e.kind === "triggered" &&
            // Q5782：【呪滅撃】は『相手によるこのスピリットの破壊時』でも発揮させられない
            e.keyword !== "jumetsugeki" &&
            hasByOpponentDestroyOrVanishCond(e) &&
            entryActive(state, owner, src, e, level),
    )
    const sig = (e: Triggered): string => {
        const c = typeof e.condition === "object" && e.condition !== null ? { ...(e.condition as Record<string, unknown>) } : e.condition ?? null
        if (typeof c === "object" && c !== null) {
            delete c["selfDestroyedByOpponent"]
            delete c["selfVanishedByOpponent"]
        }
        return JSON.stringify([e.levels, c, e.optional ?? false, e.whileCombined ?? false, e.action])
    }
    const destroySigs = new Set(matched.filter((e) => e.trigger === "onDestroy").map(sig))
    return matched.filter((e) => e.trigger === "onDestroy" || !destroySigs.has(sig(e)))
}

// 選択肢の文言は効果の見出しのレベル（「Lv1･Lv2の効果」）。同じ見出しが重なったら番号を付ける
function effectGroupsWithLabel(state: GameState, owner: PlayerId, inst: CardInstance, action: FireEffect): { ids: string[]; label: string }[] {
    // keyword 枝：今のLvで持つラベル付きエントリだけが候補（Q12055・Q12059）
    if ("keyword" in action) return groupEffects(keywordEntries(state, owner, inst, action.keyword).map((e) => e.effect))
    // burst 枝：場のスピリットが持つバースト効果（バースト条件は見ない。WS-5・BS48-015）
    if ("burst" in action) {
        const list = getCard(inst.cardId).effects.filter((e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst")
        return list.map((e, i) => ({ ids: [e.id], label: list.length > 1 ? `バースト効果${i + 1}` : "バースト効果" }))
    }
    const waitLevel = inst.waiting?.kind === "vanish" ? inst.waiting.levelAtVanish : undefined
    const level = waitLevel ?? currentLevel(inst).level
    if (action.trigger === "onDestroyOrVanishByOpponent") {
        const entries = [inst, ...bravesOf(state.players[owner], inst)].flatMap((src) => byOpponentDestroyOrVanishEntries(state, owner, src, level))
        return groupEffects(entries)
    }
    const entries = [inst, ...bravesOf(state.players[owner], inst)].flatMap((src) =>
        getCard(src.cardId).effects.filter(
            (e): e is Triggered =>
                e.kind === "triggered" &&
                e.trigger === action.trigger &&
                // Q20662：『このスピリットの破壊時』効果には『相手によるこのスピリットの破壊時』は含まない
                !(action.trigger === "onDestroy" && hasByOpponentDestroyOrVanishCond(e)) &&
                // dokubaOnly＝【毒刃】の節だけ（soryoOnly の soryoIds と同じ形の絞り込み。BS28-017・074）
                (action.dokubaOnly !== true || e.keyword === "dokuba") &&
                (action.effectId === undefined || e.id === action.effectId) &&
                entryActive(state, owner, src, e, level),
        ),
    )
    return groupEffects(entries)
}

// 合体中のブレイヴ個体への絞り：braveInSpiritState（スピリット状態のブレイヴ）は合体中の個体では
// 「ブレイヴカードであること」の意味で読む（状態の限定は候補プール側が担う。BS29-032）
function combinedBraveMatches(state: GameState, owner: PlayerId, inst: CardInstance, filter: ResolvedTargetFilter | undefined, selfInstanceId?: string): boolean {
    if (filter?.braveInSpiritState !== true) return matchesTarget(state, owner, inst, filter, selfInstanceId)
    const { braveInSpiritState: _drop, ...rest } = filter
    return matchesTarget(state, owner, inst, rest as ResolvedTargetFilter, selfInstanceId)
}

// 候補判定（マジックの使用可否 targetMissing と共用）：自分のスピリットのうち、この fireEffect で発揮させられる効果を持つものがいるか
export function fireEffectHasCandidate(state: GameState, owner: PlayerId, action: FireEffect): boolean {
    const player = state.players[owner]
    if ("bunshinOnly" in action && action.bunshinOnly) return player.field.spirits.some((s) => bunshinEntries(state, owner, s).length > 0)
    if (action.ofSelf) return true // 発生源自身だけが対象。マジックの使用可否では判定しない
    const filter = action.filter as ResolvedTargetFilter | undefined
    if (player.field.spirits.some((s) => matchesTarget(state, owner, s, filter) && effectGroups(state, owner, s, action).length > 0)) return true
    // includeCombinedBraves：合体中のブレイヴ個体も候補に足す（BS29-032。Q5169）
    return (
        action.includeCombinedBraves === true &&
        player.field.combinedBraves.some((s) => combinedBraveMatches(state, owner, s, filter) && effectGroups(state, owner, s, action).length > 0)
    )
}

export function groupEffects(entries: Triggered[]): { ids: string[]; label: string }[] {
    const groups = new Map<string, { ids: string[]; label: string }>()
    for (const e of entries) {
        const key = JSON.stringify([e.levels, e.condition ?? null, e.optional ?? false, e.whileCombined ?? false])
        const label = e.levels ? `${e.levels.map((l) => `Lv${l}`).join("･")}の効果` : "効果"
        groups.set(key, { ids: [...(groups.get(key)?.ids ?? []), e.id], label })
    }
    const list = [...groups.values()]
    return list.map((g, i) => (list.filter((x) => x.label === g.label).length > 1 ? { ...g, label: `${g.label}${i + 1}` } : g))
}

// 【分身】の節（誘発の種類を問わない。破壊時の【分身】も、条件を見ずに発揮する）。合体中のブレイヴが持つ【分身】も数える
function bunshinEntries(state: GameState, owner: PlayerId, inst: CardInstance): Triggered[] {
    const level = currentLevel(inst).level
    return [inst, ...bravesOf(state.players[owner], inst)].flatMap((src) =>
        getCard(src.cardId).effects.filter((e): e is Triggered => e.kind === "triggered" && e.keyword === "bunshin" && entryActive(state, owner, src, e, level)),
    )
}

const fireBunshinHandler: ActionHandler<"fireEffect"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    const pool = action.ofSelf ? (self ? [self] : []) : state.players[owner].field.spirits
    const candidates = pool.filter((s) => bunshinEntries(state, owner, s).length > 0)
    // すべて：候補の【分身】を発揮する（BS25-023「自分のスピリットすべての【分身】を発揮できる」）。
    // Q4776「はい、同時に発揮するので、ターンプレイヤーが順番を指定して解決してください。」：
    // 2体以上なら解決順をターンプレイヤーが選ぶ（誘発の順番選びと同じ列。1体なら聞かない）
    if (action.all) {
        const ids = action.instanceIds ?? candidates.map((s) => s.instanceId)
        if (ids.length === 0) {
            log(state, `${sourceName}：【分身】を発揮できる自分のスピリットがいなかった。`)
            return
        }
        resolveInOrder(state, ids, {
            skip: (id) => !candidates.some((s) => s.instanceId === id),
            resolve: (id) => {
                const inst = candidates.find((s) => s.instanceId === id)
                if (!inst) return
                log(state, `${sourceName}：${getCard(inst.cardId).name}の【分身】を発揮させる。`)
                for (const e of bunshinEntries(state, owner, inst)) ctx.resolve(e.action)
            },
            frame: (id) => ({ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: { ...action, instanceIds: [id] } }),
            askOrder: { pid: state.turnPlayer, label: (id) => `${getCard(candidates.find((s) => s.instanceId === id)!.cardId).name}の【分身】`, key: (id) => id },
        })
        return
    }
    // targetInstanceId は選択の答えとして戻ってきたとき（awaitingPick）だけ読む：初回の selfMode:"source" の誘発ではイベントの相手（召喚されたブレイヴ等）が入っている
    const chosenId = action.chosenId ?? (action.awaitingPick ? ctx.targetInstanceId : undefined)
    const inst = chosenId !== undefined ? candidates.find((s) => s.instanceId === chosenId) : candidates.length === 1 || !state.interactiveTargets ? candidates[0] : undefined
    if (inst === undefined) {
        if (candidates.length === 0 || chosenId !== undefined) {
            log(state, `${sourceName}：【分身】を発揮できる自分のスピリットがいなかった。`)
            return
        }
        requestChoice(state, owner, `${sourceName}：【分身】を発揮させるスピリットを選んでください`, candidates.map((s) => s.instanceId), false, { ...action, awaitingPick: true }, self)
        return
    }
    log(state, `${sourceName}：${getCard(inst.cardId).name}の【分身】を発揮させる。`)
    ctx.resolve(bunshinEntries(state, owner, inst)[0]!.action)
}

const fireEffectHandler: ActionHandler<"fireEffect"> = (ctx, action) => {
    if ("bunshinOnly" in action && action.bunshinOnly) {
        fireBunshinHandler(ctx, action)
        return
    }
    const { state, owner, self, sourceName, targetInstanceId, chosenOption } = ctx
    const player = state.players[owner]
    const soryoIds = (inst: CardInstance): string[] => getCard(inst.cardId).effects.filter((e) => e.kind === "triggered" && e.keyword === "soryo").map((e) => e.id)
    const fire = (inst: CardInstance, ids?: string[]): void => {
        if ("keyword" in action) {
            fireKeyword(state, owner, inst, action.keyword, sourceName, ids !== undefined ? { entryIds: ids } : {})
            return
        }
        if ("burst" in action) {
            const list = getCard(inst.cardId).effects.filter(
                (e): e is Extract<EffectDef, { kind: "burst" }> => e.kind === "burst" && (ids === undefined || ids.includes(e.id)),
            )
            for (const e of list) {
                noteCoverage(e, "burst")
                log(state, `${sourceName}：${getCard(inst.cardId).name}のバースト効果をこのスピリットの効果として発揮する。`)
                // Q7692：すでに場にいるこのスピリットの効果として発揮するので、from:"burst" の召喚等は無操作にする
                ctx.resolve(stripBurstSelfMove(e.action))
                if (state.winner || state.pendingChoice) return
            }
            return
        }
        if (action.soryoOnly) ids = soryoIds(inst)
        // dokubaOnly＝【毒刃】の節だけに絞る（effectGroupsWithLabel が毒刃だけに絞ったグループの id すべて）
        if (action.dokubaOnly && ids === undefined) ids = effectGroupsWithLabel(state, owner, inst, action).flatMap((g) => g.ids)
        if (action.effectId !== undefined && ids === undefined) ids = [action.effectId]
        if (action.trigger === "onSummon" && action.asAttackEffect === true) {
            log(state, `${sourceName}：『アタック時』効果として${getCard(inst.cardId).name}の『召喚時』効果を発揮させる。`)
            // Q6658：『アタック時』効果として発揮するため、fireSummonTrigger（召喚時封じ・summonEffectSources・resolvingSummonTriggerPid）を通さない
            fireTrigger(state, owner, inst, "onSummon", undefined, undefined, false, undefined, undefined, ids, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, true)
            return
        }
        log(state, `${sourceName}：${getCard(inst.cardId).name}の${{ onSummon: "『召喚時』", onDestroy: "『破壊時』", onDestroyOrVanishByOpponent: "『相手による消滅/破壊時』", onBlock: "『ブロック時』", onBattleStart: "『バトル時』", onKourin: "『煌臨時』" }[action.trigger]}効果を発揮させる。`)
        if (action.trigger === "onSummon") {
            // 場を離れることに関係する誘発が、その中身として自分自身の『召喚時』効果を発揮する場合だけ待機中を通す（CB12-008 Q14042）
            const allowWhileWaiting =
                action.ofSelf === true &&
                isWaiting(inst) &&
                state.waitingEvent !== undefined &&
                inst.waiting?.event === state.waitingEvent
            fireSummonTrigger(state, owner, inst, false, ids, undefined, undefined, undefined, undefined, undefined, undefined, allowWhileWaiting)
        } else if (action.trigger === "onDestroyOrVanishByOpponent") {
            // 相手による消滅/破壊時効果は byOpponent = true で発火し、エントリ自身の trigger（onDestroy / onVanish）を使う
            const allEntries = [inst, ...bravesOf(state.players[owner], inst)].flatMap((src) => getCard(src.cardId).effects)
            const groups = ids !== undefined ? [ids] : effectGroups(state, owner, inst, action)
            for (const g of groups) {
                const entry = allEntries.find((e): e is Triggered => e.kind === "triggered" && g.includes(e.id))
                if (!entry) continue
                fireTrigger(state, owner, inst, entry.trigger, undefined, undefined, undefined, true, undefined, g)
                if (state.winner || state.pendingChoice) return
            }
        } else {
            fireTrigger(state, owner, inst, action.trigger, undefined, undefined, undefined, undefined, undefined, ids)
        }
    }

    // すべて：開始時点の個体を順に。途中で場を離れた個体は飛ばし、選択で中断したら残りを積む
    if (action.all) {
        // filter（excludeSelf 等）は「すべて」でも尊重する（BS25-017「[冥猫蛇アイニ]以外の自分のスピリットすべて」）
        const allFilter = "trigger" in action && action.trigger === "onBlock" ? {} : normalizeFilter(ctx, action)
        if (allFilter === SELF_REQUIRED) return
        const allPool = action.ofSelf ? (self ? [self] : []) : action.includeCombinedBraves === true ? [...player.field.spirits, ...player.field.combinedBraves] : player.field.spirits
        const allMatches = (s: CardInstance): boolean =>
            (player.field.combinedBraves.includes(s) ? combinedBraveMatches(state, owner, s, allFilter, self?.instanceId) : matchesTarget(state, owner, s, allFilter, self?.instanceId)) &&
            effectGroups(state, owner, s, action).length > 0
        let ids = action.instanceIds ?? allPool.filter(allMatches).map((s) => s.instanceId)
        if (ids.length === 0) {
            log(state, `${sourceName}：発揮できる効果を持つ自分のスピリットがいなかった。`)
            return
        }
        // count（BS28-017「自分のスピリット3体の【毒刃】」）：候補が count を超えるときは持ち主が count 体まで選ぶ
        // （対話では destroy の予算トグルと同じ形のトグル選択。非対話では場の並び順で先頭から）
        if (action.count !== undefined && ids.length > action.count) {
            if (!state.interactiveTargets && !action.choosing) {
                ids = ids.slice(0, action.count)
            } else {
                let chosen = [...(action.chosenIds ?? [])]
                if (action.choosing && targetInstanceId !== undefined) {
                    chosen = chosen.includes(targetInstanceId) ? chosen.filter((id) => id !== targetInstanceId) : [...chosen, targetInstanceId]
                }
                chosen = chosen.filter((id) => ids.includes(id))
                // スキップ（＝「これで発揮する」）で戻ってきたときだけ、聞き直さずに確定する
                if (!(action.choosing && targetInstanceId === undefined)) {
                    suspend(state, {
                        pid: owner,
                        kind: "target",
                        prompt: `${sourceName}：効果を発揮させるスピリットを選んでください（${action.count}体まで。選んだものをもう一度押すと外れます）`,
                        candidates: ids.filter((id) => chosen.includes(id) || chosen.length < action.count!),
                        selectedIds: chosen,
                        counter: { label: "選んだスピリット", current: chosen.length, max: action.count },
                        skipLabel: chosen.length > 0 ? `これで発揮する（${chosen.length}体）` : "発揮しない",
                        optional: true,
                        resolveOnSkip: true,
                        action: { ...action, choosing: true as const, chosenIds: chosen },
                        selfInstanceId: self ? self.instanceId : null,
                    })
                    return
                }
                if (chosen.length === 0) {
                    log(state, `${sourceName}：発揮させるスピリットを選ばなかった。`)
                    return
                }
                ids = chosen
            }
        }
        for (let i = 0; i < ids.length; i++) {
            const inst = allPool.find((s) => s.instanceId === ids[i])
            if (inst) fire(inst)
            if (state.winner) return
            if (state.pendingChoice) {
                const rest = ids.slice(i + 1)
                if (rest.length > 0) pushSameEffectContinuation(state, [{ kind: "action", selfInstanceId: self ? self.instanceId : null, actorPid: owner, action: { ...action, instanceIds: rest } }])
                return
            }
        }
        return
    }

    // 『ブロック時』は「このスピリットの」＝与えられた個体自身だけ（選ばない）
    const filter = "trigger" in action && action.trigger === "onBlock" ? {} : normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) return
    const candidates = action.ofSelf
        ? self && effectGroups(state, owner, self, action).length > 0
            ? [self]
            : []
        : "trigger" in action && action.trigger === "onBlock"
          ? self && effectGroups(state, owner, self, action).length > 0
              ? [self]
              : []
          : [
        ...targetableSpirits(
            state,
            owner,
            (s) => matchesTarget(state, owner, s, filter, self?.instanceId) && effectGroups(state, owner, s, action).length > 0 && (!("soryoOnly" in action && action.soryoOnly) || soryoIds(s).length > 0),
        ),
        // includeCombinedBraves：合体中のブレイヴ個体も選べる（BS29-032。Q5169）
        ...(action.includeCombinedBraves === true
            ? player.field.combinedBraves.filter((s) => combinedBraveMatches(state, owner, s, filter, self?.instanceId) && effectGroups(state, owner, s, action).length > 0 && (!("soryoOnly" in action && action.soryoOnly) || soryoIds(s).length > 0))
            : []),
    ]
    // ofSelf は選ばないので、出来事が渡した対象（targetInstanceId）を選んだ個体として読まない
    const chosenId = action.chosenId ?? (action.ofSelf ? undefined : targetInstanceId)
    const inst = chosenId !== undefined ? candidates.find((s) => s.instanceId === chosenId) : candidates.length === 1 || !state.interactiveTargets ? candidates[0] : undefined
    if (inst === undefined) {
        if (candidates.length === 0 || chosenId !== undefined) {
            log(state, `${sourceName}：発揮できる効果を持つ自分のスピリットがいなかった。`)
            return
        }
        requestChoice(state, owner, `${sourceName}：効果を発揮させるスピリットを選んでください`, candidates.map((s) => s.instanceId), false, action, self)
        return
    }
    if (!action.oneEffect) {
        fire(inst)
        return
    }
    const labeled = effectGroupsWithLabel(state, owner, inst, action)
    const labels = labeled.map((g) => g.label)
    const groups = labeled.map((g) => g.ids)
    const picked = chosenOption !== undefined ? groups[labels.indexOf(chosenOption)] : groups.length === 1 || !state.interactiveTargets ? groups[0] : undefined
    if (picked === undefined) {
        requestChoice(state, owner, `${sourceName}：${getCard(inst.cardId).name}のどの効果を発揮させますか`, [], false, { ...action, chosenId: inst.instanceId }, self, "option", labels)
        return
    }
    fire(inst, picked)
}

// Lv は見ない（「破壊時」から呼ぶと個体のコアはもう外れている。発揮するかは呼び出し側の効果の Lv で決まっている）
// standard 版（26系）の語彙（types/standardAction.ts）
const fireSoryoSelfHandler: ActionHandler<"fireSoryoSelf"> = (ctx) => {
    const { state, self, sourceName } = ctx
    const soryo = self
        ? getCard(self.cardId).effects.find((e): e is Triggered => e.kind === "triggered" && e.keyword === "soryo")
        : undefined
    if (!soryo) {
        log(state, `${sourceName}：発揮できる【操霊】がなかった。`)
        return
    }
    log(state, `${sourceName}：【操霊】を発揮する。`)
    ctx.resolve(soryo.action)
}

// 解決者は自分のスピリット1体（「このスピリット」「自分」「相手」はその個体と持ち主から見る）。
// condition・optional・ターン1回は通常の召喚時と同じ fireTrigger の入口で判定する（ターン1回は選んだスピリット側で数える）
const replayOpponentSummonEffectHandler: ActionHandler<"replayOpponentSummonEffect"> = (ctx, action) => {
    const { state, owner, sourceName, targetInstanceId } = ctx
    const rec = state.lastOpponentSummonEffect
    const spirits = state.players[owner].field.spirits
    if (rec === undefined || spirits.length === 0) {
        log(state, `${sourceName}：${rec === undefined ? "再び発揮できる相手の『召喚時』効果がなかった" : "自分のスピリットがいなかった"}。`)
        return
    }
    // 「自分のスピリットが発揮したものとして」発揮するので、自分のスピリットの『召喚時』を
    // 発揮させない効果（SD39-012 など）は、選んだスピリットの値で召喚時経路と同じ判定を通す
    const summonTriggerStopped = (s: CardInstance): boolean =>
        !headingRewritesOn(state, owner, s).summonToAttack && noSummonTriggerByCost(state, s, owner)
    const eligible = spirits.filter((s) => !summonTriggerStopped(s))
    const chosenId = action.chosenId ?? targetInstanceId
    const inst = chosenId !== undefined ? spirits.find((s) => s.instanceId === chosenId) : !state.interactiveTargets ? eligible[0] : undefined
    if (inst === undefined) {
        if (chosenId === undefined && eligible.length > 0) requestChoice(state, owner, `${sourceName}：『召喚時』効果を発揮するスピリットを選んでください`, eligible.map((s) => s.instanceId), true, action, ctx.self)
        else if (chosenId === undefined) log(state, `${sourceName}：自分のスピリットの『召喚時』効果は発揮されなかった。`)
        return
    }
    if (summonTriggerStopped(inst)) {
        log(state, `${getCard(inst.cardId).name}：召喚時効果は発揮されなかった。`)
        return
    }
    log(state, `${sourceName}：${getCard(inst.cardId).name}が${getCard(rec.cardId).name}の『召喚時』効果を発揮した。`)
    fireTrigger(state, owner, inst, "onSummon", undefined, undefined, false, undefined, undefined, undefined, undefined, rec, summonedByBurst(state, owner))
}

// 持ち主のスピリットではなくトラッシュのカードの効果なので、Lv は借りる側（発生源）の今のLvで見る（BS22 計画 §2-5）。
// 候補は『召喚時』を持つものだけ。発揮できる効果が複数あるときは「効果1つ」を選ぶ
const borrowTrashSummonEffectHandler: ActionHandler<"borrowTrashSummonEffect"> = (ctx, action) => {
    const { state, owner, self, sourceName, chosenCardIndex, chosenOption } = ctx
    if (!self) return
    const trash = state.players[owner].trashCards
    const level = currentLevel(self).level
    const summonEffects = (cardId: string): Triggered[] =>
        getCard(cardId).effects.filter((e): e is Triggered => e.kind === "triggered" && e.trigger === "onSummon" && effectActiveAtLevel(e.levels, level))
    const eligible = (i: number): boolean => {
        const card = getCard(trash[i]!)
        return card.type === "spirit" && card.name !== action.nameExcludes && summonEffects(card.cardId).length > 0
    }
    const idx = action.chosenCardIndex ?? chosenCardIndex
    if (idx === undefined) {
        const indices = trash.map((_, i) => i).filter(eligible)
        if (indices.length === 0) {
            log(state, `${sourceName}：借りられる『召喚時』効果を持つスピリットカードがトラッシュになかった。`)
            return
        }
        if (state.interactiveTargets) {
            requestCardChoice(state, owner, `${sourceName}：『召喚時』効果を借りるスピリットカードを選んでください`, "trash", indices, false, action, self)
            return
        }
        ctx.resolve(action, { chosenCardIndex: indices[0] })
        return
    }
    const cardId = trash[idx]
    if (cardId === undefined || !eligible(idx)) return
    const groups = groupEffects(summonEffects(cardId))
    const picked = chosenOption !== undefined ? groups.find((g) => g.label === chosenOption) : groups.length === 1 || !state.interactiveTargets ? groups[0] : undefined
    if (!picked) {
        requestChoice(state, owner, `${sourceName}：${getCard(cardId).name}のどの効果を発揮しますか`, [], false, { ...action, chosenCardIndex: idx }, self, "option", groups.map((g) => g.label))
        return
    }
    log(state, `${sourceName}：${getCard(cardId).name}の『召喚時』効果を、自分の効果として発揮する。`)
    fireTrigger(state, owner, self, "onSummon", undefined, undefined, false, undefined, undefined, picked.ids, undefined, { cardId, level }, summonedByBurst(state, owner))
}

const handlers = {
    borrowTrashSummonEffect: borrowTrashSummonEffectHandler,
    replayOpponentSummonEffect: replayOpponentSummonEffectHandler,
    fireEffect: fireEffectHandler,
    fireSoryoSelf: fireSoryoSelfHandler,
} satisfies Partial<ActionRegistry>

export default handlers
