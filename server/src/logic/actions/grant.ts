// 付与系（キーワード／色／系統／レベル置換など）のアクションハンドラ（旧 resolveAction の switch から移設）。
// 本体は移設元と同一のロジックで、closure ローカルの参照だけを ctx からの分割代入に置き換えている。
import { battlers } from "../../../../shared/rules/level"
import { ownBurstDiscardBlocked } from "../../../../shared/rules/constraints"
import { canSwapWithFieldSpirit } from "../../../../shared/rules/handSwap"
import { isAttacking } from "../../../../shared/rules/battleSides"
import { unknownCondition } from "../../../../shared/unknownCondition"
import { canBeTargeted } from "../../../../shared/rules/waiting"
import { putToTrash, takeFromTrash } from "../zones/trash"
import { swapCardWithFieldSpirit } from "../handSwap"
import { requestActivationConfirm, targetableSpirits, targetableNexuses } from "../targeting"
import { redirectReentryId, settleOne } from "../designation"
import { gatePickedTargets, pickTargets } from "../pickTargets"
import { findMagicInUseById, redirectMagicInUse } from "../magic/inUse"
import { coreRemovalAllowed } from "../coreGate"
import { handGainDenial } from "../handGate"
import type { ActionCtx, ActionHandler, ActionRegistry } from "./types"
import type { CardInstance, Color, EffectAction, GameState, PlayerId } from "../../type"
import { createInstance, currentLevel, findInstanceAnywhere, getCard, log, pushSameEffectContinuation, suspend } from "../GameState"
import {
    bothSidesRedirectKeepPid,
    findSpiritAny,
    getAllFamilies,
    pickAnySideCandidates,
    pickAnySideByBp,
    pickEnemyByBp,
    pickEnemyCandidates,
    exhaustSpirit,
    pickOwnKeywordTarget,
    requestCardChoice,
    requestChoice,
    requestUpToChoice,
    returnSpiritToHand,
    tryInteractiveTargetChoice,
    recordTimed,
    recordPlayerRule,
} from "../EffectModules"
import { KEYWORDS, activeConstraints, canDiscardHand, cardHasAccel, cardHasFamily, effectiveBp, instBaseCost, instHasColor, instHasCost, instIsCombined, instIsVanilla, matchesTarget, spiritHasFamily, spiritHasKeyword } from "../../../../shared/rules"
import { COLOR_LABELS } from "../../../../data/constants"
import { attemptOf, normalizeFilter, SELF_REQUIRED } from "./filter"
import { normalReserveOf, wouldDeplete } from "../soulCore"
import { destroySpirit } from "../removal"
import { gateTargetedApply, placeBurst, placeCoresOnSpirit, summonFreeFromTrashIndex, tryFreeSummonOnHandDiscard } from "../EffectModules"
import { fireFieldEventTriggers, notifyHandDiscardedByEffect } from "../fieldEventTriggers"
import { recordTargets } from "../record"
import { entryActive } from "../../../../shared/rules/effectStop"
import { summonDenial } from "../../../../shared/rules/summonGate"
import { summonMinCores } from "../../../../shared/rules/summonLevelCost"
import { resolveEffectPay, type EffectPay } from "../../../../shared/rules/effectPay"
import { effectSources, timedRecordsOn } from "../../../../shared/rules"
import { refreshLevelAsOverrides } from "../state/continuous"
import { lifeLossAllowed, recordLifeLoss, settleLifeZero } from "../lifeGate"
import { takeLifeCores } from "../lifeCores"
import { fireLifeReducedByEffect } from "../lifeReducedTriggers"
import { vacateBurst } from "../burstSlot"
import { takeFromHand, addToHand } from "../zones/hand"

const grantKeywordToHandCardHandler: ActionHandler<"grantKeywordToHandCard"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // 手札の条件一致カード（all指定時はすべて、それ以外は1枚）に、このターンの間キーワードを付与する
        const player = state.players[owner]
        const label = KEYWORDS[action.keyword].label
        const grant = (cardId: string): void => {
            player.tempHandKeywordGrants = player.tempHandKeywordGrants ?? []
            player.tempHandKeywordGrants.push({ cardId, keyword: action.keyword })
            log(
                state,
                `${player.name}の手札「${getCard(cardId).name}」に【${label}】が与えられた（ターン終了時まで）。`,
            )
        }
        if (chosenCardIndex !== undefined) {
            const cardId = player.hand[chosenCardIndex]
            if (cardId === undefined) {
                log(state, `${sourceName}：対象の手札がなかった。`)
                return
            }
            grant(cardId)
            return
        }
        const indices = player.hand
            .map((_, i) => i)
            .filter((i) => {
                const c = getCard(player.hand[i]!)
                if (action.cardType !== undefined && c.type !== action.cardType) return false
                if (action.familyFilter !== undefined && !cardHasFamily(state, owner, c, action.familyFilter)) return false
                return true
            })
        if (indices.length === 0) {
            log(state, `${sourceName}：対象の手札がなかった。`)
            return
        }
        if (action.all) {
            // BS08ライトニングスピード：選択を挟まず、条件一致する手札カードすべてに付与する。
            // 付与はcardId単位（RuleValidatorがcardId一致で判定）のため、同名重複カードは1回にまとめる
            const uniqueCardIds = new Set(indices.map((i) => player.hand[i]!))
            for (const cardId of uniqueCardIds) grant(cardId)
            return
        }
        if (state.interactiveTargets) {
            requestCardChoice(
                state,
                owner,
                `${sourceName}：【${label}】を与える手札カードを選んでください`,
                "hand",
                indices,
                false,
                action,
                self,
            )
            return
        }
        // 自動時：手札末尾（新しい方）の該当カードを対象にする簡略化
        const idx = indices[indices.length - 1]!
        grant(player.hand[idx]!)
        return
}

const grantFamilyChoiceAllHandler: ActionHandler<"grantFamilyChoiceAll"> = (ctx, action) => {
    const { state, owner, self, sourceCardId, sourceName, chosenOption } = ctx
        if (!self) return
        // 「フィールド、または手札にある系統：X を持つスピリット/スピリットカードすべて」が対象のため、
        // 発動可否は場と手札の両方で見る（付与系統は見ない＝カード静的な系統だけ。音鳥クルーク）
        const onField = state.players[owner].field.spirits.some((s) =>
            getCard(s.cardId).family.includes(action.targetFamily),
        )
        const inHand = state.players[owner].hand.some((cardId) =>
            cardHasFamily(state, owner, getCard(cardId), action.targetFamily),
        )
        if (!onField && !inHand) {
            return
        }
        if (chosenOption === undefined) {
            requestChoice(
                state,
                owner,
                `「${action.targetFamily}」持ちに与える系統を選んでください`,
                [],
                true,
                action,
                self,
                "option",
                getAllFamilies(),
            )
            return
        }
        // 選んだ系統を載せた仮想発生源を積む（lendSelfThisTurn と同じ貸与。以後 kind:"familyGrant" の
        // familyFromChoice エントリが継続付与するので、このターンに召喚したスピリットにも乗る）
        const virtual = pushVirtualSource(state, owner, sourceCardId, "turn", ctx.paidWithSoulCore)
        if (!virtual) return
        virtual.lentChoiceFamily = chosenOption
        log(
            state,
            `${sourceName}：このターンの間、系統「${chosenOption}」を「${action.targetFamily}」持ちすべてに与えた。`,
        )
        return
}

// 26系【レベルアップ】『アタック/ブロック時』: このバトル中、発生源個体（self）を指定レベルとして扱う。
// BPもそのレベルの表になる（currentLevel は timedLevel を読むので timed への書き込みで自然に効く）。
// until:"battle" の記録はバトル終了で自動的に消える
// standard 版（26系）の語彙（types/standardAction.ts）
const levelAsSelfThisBattleHandler: ActionHandler<"levelAsSelfThisBattle"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
        if (!self) return
        recordTimed(
            state,
            {
                content: [{ type: "level", set: action.level, requireLevelExists: true }],
                target: { kind: "instance", instanceId: self.instanceId },
                until: "battle",
                ownerPid: owner,
            },
        )
        log(
            state,
            `${sourceName}は、このバトルの間Lv${action.level}として扱う。`,
        )
        return
}

// 「自分か相手のスピリット1体を指定する」系の対象決定（ダブルハート／ビルドアップ）。
// targetInstanceId 指定時はそれを使う。未指定なら anySide のとき両陣営から、
// そうでなければ自分側だけから候補を作り、interactiveTargets ならプレイヤーに選ばせる。
// choice を立てた場合は "pending" を返す（呼び出し側はそのまま return する）
function pickSingleTarget(
    ctx: ActionCtx,
    action: { anySide?: true },
    prompt: string,
): CardInstance | undefined | "pending" {
    const { state, owner, self, srcColors, srcType, targetInstanceId } = ctx
    if (targetInstanceId) {
        const found = findSpiritAny(state, targetInstanceId)
        return found?.inst
    }
    const candidates = action.anySide
        ? pickAnySideCandidates(state, owner, ctx.opp, () => true, srcColors, srcType)
        : state.players[owner].field.spirits.slice()
    if (state.interactiveTargets && tryInteractiveTargetChoice(state, owner, self, prompt, candidates, action as EffectAction, null)) {
        return "pending"
    }
    // 自動選択は実効BP最大（既存挙動）。両陣営のときは相手側→自分側の順で同値は先勝ち
    return candidates.reduce<CardInstance | undefined>(
        (best: CardInstance | undefined, s: CardInstance) =>
            !best || effectiveBp(state, owner, s) > effectiveBp(state, owner, best) ? s : best,
        undefined,
    )
}

// 26系【激突】付与（飛兵コーンヒーロ『召喚時』／浮岩城塞『配置時』）: 自分のスピリット1体
// （filterで絞り込み）に、このターンの間キーワードを与える。候補0体なら不発。
// 発生源自身も候補に含む（原文に自己除外はなく、『召喚時』のコーンヒーロ自身も赤スピリット。
// 除外したい場合はデータレコードの filter.excludeSelf を使う。2026-10-08 レビュー修正）。
// 対話時は候補2体以上でプレイヤーが選ぶ（選択の再入は targetInstanceId で戻る）。
// 非対話・候補1体は自動選択（先頭＝最も場に出たのが古い個体）
// standard 版（26系）の語彙（types/standardAction.ts）
const grantKeywordThisTurnHandler: ActionHandler<"grantKeywordThisTurn"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId } = ctx
    const filter = normalizeFilter(ctx, action)
    if (filter === SELF_REQUIRED) {
        log(state, `${sourceName}：対象のスピリットがいなかった。`)
        return
    }
    const candidates = targetableSpirits(state, owner, (s) => matchesTarget(state, owner, s, filter, self?.instanceId))
    if (candidates.length === 0) {
        log(state, `${sourceName}：対象のスピリットがいなかった。`)
        return
    }
    if (
        targetInstanceId === undefined &&
        tryInteractiveTargetChoice(
            state,
            owner,
            self,
            `${sourceName}：【${KEYWORDS[action.keyword].label}】を与えるスピリットを選んでください`,
            candidates,
            action,
            null,
        )
    ) {
        return
    }
    const target =
        (targetInstanceId !== undefined ? candidates.find((s) => s.instanceId === targetInstanceId) : undefined) ??
        candidates[0]!
    recordTimed(state, {
        content: [{ type: "keyword", keyword: action.keyword }],
        target: { kind: "instance", instanceId: target.instanceId },
        until: "turn",
        ownerPid: owner,
    })
    log(
        state,
        `${getCard(target.cardId).name}は、このターンの間【${KEYWORDS[action.keyword].label}】を持つ。`,
    )
    return
}

const negateOwnBlockConstraintHandler: ActionHandler<"negateOwnBlockConstraint"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, destroyContext, targetInstanceId, chosenOption, chosenCardIndex } = ctx
        // バーストファイア：『ブロックできない』を受けている自分のスピリットが候補。
        // 誰の効果を消すかはプレイヤーが選ぶ（候補が無ければフィールド全体から選ぶ）
        const mine = state.players[owner].field.spirits
        const blocked = mine.filter((s) =>
            activeConstraints(state, owner, s).some(
                (c) => c.type === "cantBlock" || c.type === "cantBlockLowerBp",
            ),
        )
        const candidates = blocked.length > 0 ? blocked : mine
        if (
            targetInstanceId === undefined &&
            tryInteractiveTargetChoice(
                state,
                owner,
                self,
                `${sourceName}：『ブロックできない』効果を無効にするスピリットを選んでください`,
                candidates,
                action,
                null,
            )
        ) {
            return
        }
        // 非対話（テスト・AI）と候補1体のとき：『ブロックできない』持ちを優先、なければ先頭
        const target =
            (targetInstanceId !== undefined ? mine.find((s) => s.instanceId === targetInstanceId) : undefined) ??
            candidates[0] ??
            null
        if (!target) {
            log(state, `${sourceName}：対象のスピリットがいなかった。`)
            return
        }
        target.blockConstraintNegatedThisTurn = true
        log(
            state,
            `${getCard(target.cardId).name}の『ブロックできない』効果を無効にした。`,
        )
        return
}



const negateOpponentEffectsOnOwnOneHandler: ActionHandler<"negateOpponentEffectsOnOwnOne"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, targetInstanceId } = ctx
    // N10（BSC23-034-2）：自分のスピリット/アルティメット1体を選び、その時点で発揮されている
    // 相手の効果を、その個体についてだけターン終了まで無効にする
    const mine = [...state.players[owner].field.spirits, ...state.players[owner].field.ultimates]
    if (
        targetInstanceId === undefined &&
        tryInteractiveTargetChoice(state, owner, self, `${sourceName}：相手の効果を無効にする自分のスピリット/アルティメットを選んでください`, mine, action, null)
    ) {
        return
    }
    const target = (targetInstanceId !== undefined ? mine.find((s) => s.instanceId === targetInstanceId) : undefined) ?? mine[0] ?? null
    if (!target) {
        log(state, `${sourceName}：対象のスピリット/アルティメットがいなかった。`)
        return
    }
    // 期間つき記録：相手が出した記録のうち今その個体に当たっているものへ、個体単位の無効化を付ける
    for (const r of timedRecordsOn(state, target, false)) {
        if (r.ownerPid !== opp) continue
        if (r.target.kind !== "instance" && r.target.kind !== "rule") continue
        ;(r.negatedFor ??= []).push({ instanceId: target.instanceId, untilTurn: state.turn })
    }
    // 継続効果：今発揮されている相手発生源の継続エントリを記録し、読み側がその個体だけ飛ばす
    const keys: string[] = []
    for (const source of effectSources(state, opp)) {
        for (const effect of getCard(source.cardId).effects) {
            const t = (effect as { target?: string }).target ?? (effect.kind === "aura" ? effect.aura.target : undefined)
            if (t === undefined || !(t.includes("opponent") || t.includes("both") || t === "allUltimates")) continue
            if (!entryActive(state, opp, source, effect as never, currentLevel(source).level)) continue
            keys.push(`${source.instanceId}:${effect.id}`)
        }
    }
    const prev = target.negatedOpponentContinuous
    target.negatedOpponentContinuous = { turn: state.turn, keys: [...new Set([...(prev?.turn === state.turn ? prev.keys : []), ...keys])] }
    refreshLevelAsOverrides(state)
    log(state, `${sourceName}：${getCard(target.cardId).name}に発揮されている相手の効果すべてを、ターン終了まで無効にした。`)
}

const negateLifeDamageFromTargetHandler: ActionHandler<"negateLifeDamageFromTarget"> = (ctx, action) => {
    const { state, owner, opp, self, sourceName, srcColors, srcType, targetInstanceId } = ctx
        // 「相手のスピリット1体を指定する」＝対話中は常に持ち主が選ぶ（非対話は従来どおり自動。2026-10-02 ユーザー確認）
        const filter = normalizeFilter(ctx, action)
        const pool = filter === SELF_REQUIRED ? [] : pickEnemyCandidates(state, opp, owner, Infinity, (s) => matchesTarget(state, owner, s, filter, self?.instanceId), srcColors, srcType)
        if (action.count !== undefined) {
            const candidateIds = pool.map((s) => s.instanceId)
            const pickedIds = state.interactiveTargets
                ? pickTargets(ctx, action, {
                      candidates: candidateIds,
                      count: action.count,
                      upTo: false,
                      prompt: `${sourceName}：ライフを守る相手のスピリットを選んでください`,
                      verb: "指定する",
                  })
                : [...pool]
                      .sort((a, b) => effectiveBp(state, opp, b) - effectiveBp(state, opp, a))
                      .slice(0, action.count)
                      .map((s) => s.instanceId)
            if (pickedIds === null) return
            if (pickedIds.length === 0) {
                log(state, `${sourceName}：対象がいなかった。`)
                return
            }
            const passed = gatePickedTargets(
                ctx,
                action,
                pickedIds,
                candidateIds,
                (id) => findSpiritAny(state, id) ?? undefined,
                attemptOf(ctx, "other", "targeted"),
                (inst, r) => log(state, `${getCard(inst.cardId).name}は${sourceName}の効果を受けなかった（${r.label}）。`),
            )
            if (passed === null) return
            for (const id of passed) {
                const found = findSpiritAny(state, id)
                if (!found) continue
                recordTimed(state, { content: [action.cap !== undefined ? { type: "lifeCap", max: action.cap } : { type: "noLifeDamage", ...(action.includeEffects ? { includeEffects: true } : {}) }], target: { kind: "instance", instanceId: found.inst.instanceId }, until: "turn", ownerPid: owner })
                log(
                    state,
                    action.cap !== undefined
                        ? `${sourceName}：このターン、${state.players[owner].name}のライフは${getCard(found.inst.cardId).name}から${action.cap}しか減らされない。`
                        : `${sourceName}：このターン、${getCard(found.inst.cardId).name}のアタック${action.includeEffects ? "/効果" : ""}では${state.players[owner].name}のライフは減らない。`,
                )
            }
            return
        }
        if (targetInstanceId === undefined && redirectReentryId(action) === undefined && state.interactiveTargets && pool.length > 0) {
            requestChoice(
                state,
                owner,
                `${sourceName}：ライフを守る相手のスピリットを選んでください`,
                pool.map((s) => s.instanceId),
                false,
                action,
                self,
            )
            return
        }
        // ミストカーテン：対象の相手スピリットのアタックでは、このターン使用者のライフが減らない
        const reentry = redirectReentryId(action)
        const found0 = (reentry ?? targetInstanceId)
            ? findSpiritAny(state, (reentry ?? targetInstanceId)!)
            : (() => {
                  const t = action.filter === undefined ? pickEnemyByBp(state, opp, owner, Infinity, undefined, srcColors, srcType) : pool[0]
                  return t ? { pid: opp, inst: t } : null
              })()
        if (!found0) {
            log(state, `${sourceName}：対象がいなかった。`)
            return
        }
        const to = settleOne(ctx, action, found0.inst, pool.map((s) => s.instanceId), attemptOf(ctx, "other", "targeted"))
        if (to === null) return
        const found = { pid: found0.pid, inst: to }
        const resisted = gateTargetedApply(state, found.pid, found.inst, attemptOf(ctx, "other", "targeted"), action, self, sourceName)
        if (resisted === "asked") return
        if (resisted) {
            log(state, `${getCard(found.inst.cardId).name}は${sourceName}の効果を受けなかった（${resisted.label}）。`)
            return
        }
        recordTimed(state, { content: [action.cap !== undefined ? { type: "lifeCap", max: action.cap } : { type: "noLifeDamage", ...(action.includeEffects ? { includeEffects: true } : {}) }], target: { kind: "instance", instanceId: found.inst.instanceId }, until: "turn", ownerPid: owner })
        log(
            state,
            action.cap !== undefined
                ? `${sourceName}：このターン、${state.players[owner].name}のライフは${getCard(found.inst.cardId).name}から${action.cap}しか減らされない。`
                : `${sourceName}：このターン、${getCard(found.inst.cardId).name}のアタック${action.includeEffects ? "/効果" : ""}では${state.players[owner].name}のライフは減らない。`,
        )
        return
}

// 「このターンの間」継続効果を貸す共通処理：仮想発生源を1つ積んで返す（積めなければ null）。
// grantFamilyChoiceAll（選択結果を載せる音鳥クルーク）も同じ器を使う。
// scope:"battle" のときだけ積む先が battleVirtualInstances に変わる（lendSelfThisBattle）。
// 積んだあとの扱い（effectSources に混ざる／isVirtualSource が "virtual-" で判定する）は共通
function pushVirtualSource(
    state: Parameters<ActionHandler<"lendSelfThisTurn">>[0]["state"],
    owner: Parameters<ActionHandler<"lendSelfThisTurn">>[0]["owner"],
    sourceCardId: string | undefined,
    scope: "turn" | "battle" | "game" = "turn",
    // 貸与したマジック等のコスト支払いに[ソウルコア]を使ったか（lentOnly の誘発へ引数で運ぶ。BS31-105-1）
    paidWithSoulCore?: boolean,
): CardInstance | null {
    if (sourceCardId === undefined) {
        log(state, "効果：貸し出す発生源のカードIDが特定できなかった。")
        return null
    }
    const inst = createInstance(sourceCardId, state.turn, 0)
    inst.instanceId = `virtual-${inst.instanceId}`
    if (paidWithSoulCore === true) inst.lentPaidWithSoulCore = true
    if (state.currentEffectSource?.usedVia === "accel") inst.lentFromAccel = true
    const player = state.players[owner]
    if (scope === "battle") player.battleVirtualInstances.push(inst)
    else if (scope === "game") player.gameVirtualInstances.push(inst)
    else player.turnVirtualInstances.push(inst)
    return inst
}

// マジックが「このターンの間」継続効果を貸す機構（TURN_EFFECT_SOURCES.md）。
// マジックのselfは常にnull（resolveMagicがself=nullで呼ぶ）ため、ctx.sourceCardIdを使うこと。
// ここでselfを参照すると（マジックの唯一の用途で）必ずno-opになる罠なので注意（§3.3）
const lendSelfThisTurnHandler: ActionHandler<"lendSelfThisTurn"> = (ctx) => {
    const { state, owner, sourceCardId } = ctx
    if (!pushVirtualSource(state, owner, sourceCardId, "turn", ctx.paidWithSoulCore)) return
    log(
        state,
        `${getCard(sourceCardId!).name}：このターンの間、自分の仮想発生源としてこの効果を貸し出した。`,
    )
}

// BS12-081メロディアスハープ：「スピリット1体は」＝どちらの陣営でもよい1体を選び、
// このターンの間その1体だけへ継続効果を貸す（colorChoiceLendThisTurnの「選ぶもの」を色でなく
// 対象インスタンスにした版。仮想発生源にlentChoiceInstanceIdを載せ、以後は
// kind:"vanillaAsGrant"/"spiritEffectsDisabledGrant"のtarget:"chosenInstance"がそれを読む）
const targetChoiceLendThisTurnHandler: ActionHandler<"targetChoiceLendThisTurn"> = (ctx, action) => {
    const { state, owner, targetInstanceId } = ctx
    // 選択の答えから再開したときは ctx にマジックのカードIDが無いので、選択待ちに持たせた控えを使う
    const sourceCardId = ctx.sourceCardId ?? action.sourceCardId
    if (targetInstanceId === undefined) {
        const filter = normalizeFilter(ctx, action)
        const pred = (s: CardInstance): boolean => filter !== SELF_REQUIRED && matchesTarget(state, owner, s, filter, undefined)
        const candidates =
            action.side === "own"
                ? state.players[owner].field.spirits.filter((s) => canBeTargeted(state, s) && pred(s))
                : pickAnySideCandidates(state, owner, ctx.opp, pred)
        if (candidates.length === 0) {
            log(state, "効果：対象がいなかった。")
            return
        }
        if (state.interactiveTargets && candidates.length >= 2) {
            requestChoice(
                state,
                owner,
                "効果を与えるスピリットを選んでください",
                candidates.map((s) => s.instanceId),
                false,
                { type: "targetChoiceLendThisTurn", ...(sourceCardId !== undefined ? { sourceCardId } : {}), ...(action.filter !== undefined ? { filter: action.filter } : {}), ...(action.side !== undefined ? { side: action.side } : {}) },
                null,
            )
            return
        }
        const found =
            action.filter === undefined && action.side === undefined
                ? pickAnySideByBp(state, owner, ctx.opp, Infinity, () => true)?.inst.instanceId
                : candidates[0]!.instanceId
        if (found === undefined) {
            log(state, "効果：対象がいなかった。")
            return
        }
        doTargetChoiceLendThisTurn(state, owner, sourceCardId, found, ctx.paidWithSoulCore)
        return
    }
    doTargetChoiceLendThisTurn(state, owner, sourceCardId, targetInstanceId, ctx.paidWithSoulCore)
}

function doTargetChoiceLendThisTurn(
    state: GameState,
    owner: PlayerId,
    sourceCardId: string | undefined,
    targetInstanceId: string,
    paidWithSoulCore?: boolean,
): void {
    const virtual = pushVirtualSource(state, owner, sourceCardId, "turn", paidWithSoulCore)
    if (!virtual) return
    virtual.lentChoiceInstanceId = targetInstanceId
    const targetInst =
        state.players.p1.field.spirits.find((s) => s.instanceId === targetInstanceId) ??
        state.players.p2.field.spirits.find((s) => s.instanceId === targetInstanceId)
    log(
        state,
        `${getCard(sourceCardId!).name}：このターンの間、${targetInst ? getCard(targetInst.cardId).name : "対象"}へ効果を与えた。`,
    )
}

// 「このゲームの間」版（GX05・GX20）。積む先が gameVirtualInstances になるだけで、どこでも消さない
const lendSelfThisGameHandler: ActionHandler<"lendSelfThisGame"> = (ctx) => {
    const { state, owner, sourceCardId } = ctx
    if (!pushVirtualSource(state, owner, sourceCardId, "game", ctx.paidWithSoulCore)) return
    log(state, `${getCard(sourceCardId!).name}：このゲームの間、自分の仮想発生源としてこの効果を貸し出した。`)
}

// 上の「このバトルの間」版（BS07ダーティフィスト／ニードルショット／ブルームフルート）。
// バトル外（メインステップ等）で使われた場合、貸与は直後の clearBattle まで残るが、
// これらのカードはいずれもフラッシュ限定なのでバトル中にしか撃てない
const lendSelfThisBattleHandler: ActionHandler<"lendSelfThisBattle"> = (ctx) => {
    const { state, owner, sourceCardId } = ctx
    const virtual = pushVirtualSource(state, owner, sourceCardId, "battle", ctx.paidWithSoulCore)
    if (!virtual) return
    // 同じマジックの直前の効果でBP増加した1体を写しておく（「そのスピリットが〜したとき」の限定に使う。
    // kind:"battleWon" の winnerIsLentBuffTarget が読む。BS07ニードルショット）
    if (state.lastBpBuffTargetId !== undefined) virtual.lentBuffTargetId = state.lastBpBuffTargetId
    log(
        state,
        `${getCard(sourceCardId!).name}：このバトルの間、自分の仮想発生源としてこの効果を貸し出した。`,
    )
}






// BS03ゴーレムクラフト：自分のフィールドのコアが1個以上置かれているネクサスすべてを、
// このターンの間「コスト:1／系統:「造兵」／Lv1コスト:1／Lv1BP:2000／効果の記述なし」のスピリットとして扱う。
//
// **ネクサスをバトルに参加させる仕組みは作らない**。field.nexuses から field.spirits へ
// 同じインスタンスのまま移してしまえば、アタック・ブロック・BP比較・全体破壊・体数カウント・
// 対象選択といったスピリットの器（エンジン内で field.spirits を列挙している数百箇所）がそのまま効く。
// 別カードへの差し替えにしないのも同じ理由で、cardId が変わらないので
// 破壊時は destroySpirit がネクサスのカードをそのままトラッシュへ送る（追加実装が要らない）。
//
// カード側がステータスを全部明記しているため、上書きの中身は effects データから受け取る。
// 対象は解決時点のネクサスに固定される（このあと置かれたネクサスは変換されない）
const treatOwnNexusesAsSpiritsThisTurnHandler: ActionHandler<"treatOwnNexusesAsSpiritsThisTurn"> = (ctx, action) => {
    const { state, owner, self, sourceName } = ctx
    const player = state.players[owner]
    let targets: CardInstance[]
    if (action.target === "self") {
        targets = self && player.field.nexuses.includes(self) ? [self] : []
        if (targets.length === 0) {
            log(state, `${sourceName}：スピリットとして扱う対象のネクサスがフィールドにいなかった。`)
            return
        }
    } else if (action.minCores !== undefined) {
        targets = targetableNexuses(state, owner, (n) => n.cores >= action.minCores)
        if (targets.length === 0) {
            log(state, `${sourceName}：コアが${action.minCores}個以上置かれた自分のネクサスがなかった。`)
            return
        }
    } else {
        unknownCondition("treatOwnNexusesAsSpiritsThisTurn", action as never)
        return
    }
    for (const nexus of targets) {
        const index = player.field.nexuses.indexOf(nexus)
        player.field.nexuses.splice(index, 1)
        nexus.asSpiritThisTurn = {
            cost: action.cost,
            family: [...action.family],
            levels: action.levels.map((l) => ({ ...l })),
        }
        player.field.spirits.push(nexus)
    }
    const familyLabel = action.family.length > 0 ? `系統：「${action.family.join("・")}」の` : ""
    log(
        state,
        `${sourceName}：${player.name}のネクサス${targets.length}つ（${targets.map((n) => getCard(n.cardId).name).join("・")}）は、このターンの間${familyLabel}スピリットとして扱われる。`,
    )
    return
}

// 「自分のネクサス1つを、このステップ中スピリットとして扱う」（26RBS02-066/068/069/086。2026-10-11 ユーザー確認）。
// スピリット扱いの間のコスト・系統はネクサスカードのまま。Lv表は原文の「<コア>Lv BP」。置いたコアも元からあるコアもLvに数える。
// 戻すのはステップの終わり（PhaseManager.endStepScoped）。置く数は選べる（フィールド/リザーブの合計まで）
// standard 版（26系）の語彙（types/standardAction.ts）
const nexusAsSpiritThisStepHandler: ActionHandler<"nexusAsSpiritThisStep"> = (ctx, action) => {
    const { state, owner, self, sourceName, targetInstanceId, chosenOption } = ctx
    const player = state.players[owner]
    let nexus: CardInstance | undefined
    if (action.chosenId !== undefined) nexus = player.field.nexuses.find((n) => n.instanceId === action.chosenId)
    else if (action.target === "self") nexus = self && player.field.nexuses.includes(self) ? self : undefined
    else {
        const filter = normalizeFilter(ctx, action)
        if (filter === SELF_REQUIRED) return
        const open = targetableNexuses(state, owner, (n) => matchesTarget(state, owner, n, filter, self?.instanceId))
        if (targetInstanceId) nexus = open.find((n) => n.instanceId === targetInstanceId)
        else if ((open.length > 1 || (action.upTo && open.length > 0)) && state.interactiveTargets) {
            const prompt = `${sourceName}：スピリットとして扱うネクサスを選んでください`
            if (action.upTo) requestUpToChoice(state, owner, prompt, open.map((n) => n.instanceId), action, self)
            else requestChoice(state, owner, prompt, open.map((n) => n.instanceId), false, action, self)
            return
        } else nexus = open[0]
    }
    if (!nexus) {
        log(state, `${sourceName}：対象のネクサスがいなかった。`)
        return
    }
    if (action.placeCores) {
        const max = normalReserveOf(player) + battlers(player).reduce((k, sp) => k + sp.cores, 0)
        if (max <= 0) {
            log(state, `${sourceName}：置けるコアがなかった。`)
            return
        }
        let n = 1
        if (chosenOption !== undefined) n = Math.max(1, Math.min(max, Number(chosenOption) || 1))
        else if (state.interactiveTargets && max > 1) {
            requestChoice(state, owner, `${sourceName}：${getCard(nexus.cardId).name}に置くコアの数を選んでください`, [], false, { ...action, chosenId: nexus.instanceId }, self, "option", Array.from({ length: max }, (_, i) => String(i + 1)), undefined, true)
            return
        }
        // ponytail: どこから取るかは選ばせず、リザーブ優先→コアの多いスピリットから（payCoresFromFieldOrReserveToTrash と同じ方針）。取り元の選択UIが要るなら足す
        const fromReserve = Math.min(n, normalReserveOf(player))
        player.reserve -= fromReserve
        for (let rest = n - fromReserve; rest > 0; rest--) {
            const richest = battlers(player).filter((sp) => sp.cores > 0 && coreRemovalAllowed(state, { ownerPid: owner, target: sp, amount: sp.cores, cause: "cost", actorPid: owner }) > 0).reduce<CardInstance | undefined>((b, sp) => (b === undefined || sp.cores > b.cores ? sp : b), undefined)
            if (!richest) break
            richest.cores -= 1
            if (wouldDeplete(state, owner, richest)) destroySpirit(state, owner, richest.instanceId, "deplete")
        }
        placeCoresOnSpirit(state, nexus, n, owner, { from: "field", srcType: ctx.srcType, srcExtraTypes: ctx.srcExtraTypes })
        log(state, `${sourceName}：フィールド/リザーブのコア${n}個を${getCard(nexus.cardId).name}に置いた。`)
    }
    const card = getCard(nexus.cardId)
    player.field.nexuses.splice(player.field.nexuses.indexOf(nexus), 1)
    nexus.asSpiritThisTurn = { cost: card.cost, family: [...card.family], levels: action.levels.map((l) => ({ ...l })) }
    nexus.asSpiritAttackStepScoped = true
    if (action.until === "battle" && state.battle) nexus.asSpiritBattleScoped = true
    player.field.spirits.push(nexus)
    recordTargets(state, [nexus.instanceId])
    log(state, `${sourceName}：${card.name}は、${action.until === "battle" ? "このバトル中" : "このステップ中"}スピリットとして扱われる。`)
}

// 使ったマジックを効果発揮後に手札またはデッキの下へ戻す（旧【光芒】と同じ戻し方。ただしバトル終了時ではなく、使用した直後）
const returnLastUsedMagicToHandHandler: ActionHandler<"returnLastUsedMagicToHand"> = (ctx, action) => {
    const { state, owner, sourceName } = ctx
    const used = action.explicitCardId !== undefined ? { pid: owner, cardId: action.explicitCardId } : state.lastMagicUsed
    const player = state.players[owner]
    const dest = action.dest
    // 保留：トラッシュからの戻しを止める禁止は付けていない（使うカードがプールに無い。EFFECT_GATE.md 5a）
    if (dest === "hand" && handGainDenial(state, { pid: owner, from: "other", cause: "effect" })) {
        log(state, `${sourceName}：効果によって手札が増やせないため、マジックはトラッシュに残った。`)
        return
    }
    // 解決中（使用中）なら、解決し終えたときの行き先を変える（magic/inUse.ts）
    if (used?.pid === owner && redirectMagicInUse(state, owner, used.cardId, dest)) return
    const idx = used?.pid === owner ? player.trashCards.lastIndexOf(used.cardId) : -1
    if (!used || idx === -1) {
        log(state, `${sourceName}：戻せるマジックがトラッシュになかった。`)
        return
    }
    if (takeFromTrash(state, owner, idx, { effectOf: owner, sourceCardId: ctx.sourceCardId ?? ctx.self?.cardId ?? null }) === null) return
    if (dest === "deckBottom") {
        player.deck.push(used.cardId)
        log(state, `${sourceName}：${getCard(used.cardId).name}をトラッシュからデッキの下に戻した。`)
        return
    }
    addToHand(state, owner, [used.cardId], { gate: "checked", beforeNotify: () => log(state, `${sourceName}：${getCard(used.cardId).name}をトラッシュから手札に戻した。`) })
}

const grantedTriggerAskInternalHandler: ActionHandler<"grantedTriggerAskInternal"> = (ctx, action) => {
    const { state, owner, self, sourceCardId } = ctx
    if (!state.interactiveTargets || !self) {
        ctx.resolve(action.action)
        return
    }
    requestActivationConfirm(state, owner, `${sourceCardId ? getCard(sourceCardId).name : getCard(self.cardId).name}の効果を発動しますか？`, action.action, self, undefined, { sourceCardId })
}

// F16（BS32-039-1・X05-2）：誘発収集時に結ばれた magicUseId で、直前に使用したそのマジック1枚だけを指し、
// 手元へ置く（039-1）または無償召喚する（X05-2）。
// すでに手札や別の領域へ移ったカードは追わない（2026-12-13 決定）。場に置かれるマジックも includeFieldPlaced で拾う（Q5430）
const redirectUsedMagicHandler: ActionHandler<"redirectUsedMagic"> = (ctx, action) => {
    const { state, owner, self, sourceName, srcType, targetInstanceId, chosenOption, chosenCardIndex } = ctx
    // F47-39（BSC32-036）：使用中のこのマジック自身をバーストとしてセットする。
    // placeBurst はターン1回制限を触らないので、同じターンの2回目のセットもできる（Q26201）
    if (action.to === "burstSet") {
        const player = state.players[owner]
        if (action.magicUseId !== undefined) {
            const found = findMagicInUseById(state, owner, action.magicUseId)
            if (!found) {
                log(state, `${sourceName}：使用したマジックカードはすでに別の領域へ移動していた。`)
                return
            }
            if (player.burstSet && ownBurstDiscardBlocked(state, owner)) {
                log(state, `${sourceName}：${player.name}のバーストは破棄できないためセットできなかった。`)
                return
            }
            found.entry.dest = "burstSet"
            placeBurst(state, owner, found.entry.cardId)
            return
        }
        // バーストの thenPay／無償発揮経由：カードはバーストエリアに残っているので、そのままセットし直す。
        // burstRevealedCardId を消すと finishBurstActivation はトラッシュへ送らない（BS44-045 の再セットと同じ印）
        if (ctx.sourceCardId !== undefined && player.burst === ctx.sourceCardId) {
            player.burstSet = true
            delete player.burstRevealedCardId
            log(state, `${player.name}はバーストをセットした。`)
            fireFieldEventTriggers(state, owner, "ownBurstSet")
            fireFieldEventTriggers(state, ctx.opp, "opponentBurstSet")
            return
        }
        log(state, `${sourceName}：セットするマジックカードが見つからなかった。`)
        return
    }
    if (action.to === "hand") {
        const player = state.players[owner]
        // 通常使用（magicUseId あり）か、バーストの thenPay 経由（magicUseId なし、カードはバーストエリアにある）かを特定する
        const inUse = action.magicUseId !== undefined ? findMagicInUseById(state, owner, action.magicUseId) : null
        if (action.magicUseId !== undefined && (!inUse || inUse.fromField)) {
            if (!inUse) log(state, `${sourceName}：使用したマジックカードはすでに別の領域へ移動していた。`)
            return
        }
        const fromBurst = action.magicUseId === undefined && ctx.sourceCardId !== undefined && player.burst === ctx.sourceCardId && player.burstRevealedCardId === ctx.sourceCardId
        if (!inUse && !fromBurst) {
            log(state, `${sourceName}：対象のマジックカードが見つからなかった。`)
            return
        }
        const cardId = inUse ? inUse.entry.cardId : ctx.sourceCardId!
        const card = getCard(cardId)
        if (action.oncePerTurnByName === true) {
            const onceKey = `${card.name}#redirectUsedMagicHand`
            if (player.onceByNameUsed?.[onceKey] === state.turn) {
                log(state, `${sourceName}：このターンすでに同名カードの手札に戻す効果を発揮しているため、手札に戻らない。`)
                return
            }
        }
        if (handGainDenial(state, { pid: owner, from: "other", cause: "effect" })) {
            log(state, `${sourceName}：手札に加えられない効果により、${card.name}は手札に戻らなかった。`)
            return
        }
        if (action.optional === true) {
            if (chosenOption === undefined && state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：${card.name}を手札に戻しますか？`,
                    [],
                    false,
                    action,
                    self,
                    "option",
                    ["手札に戻す", "トラッシュに置く"],
                    undefined,
                    undefined,
                    { sourceCardId: cardId },
                )
                return
            }
            if (chosenOption === "トラッシュに置く") return
            if (chosenOption !== undefined && chosenOption !== "手札に戻す") {
                unknownCondition("redirectUsedMagic.toHand.option", chosenOption as never)
                return
            }
        }
        if (action.oncePerTurnByName === true) {
            ;(player.onceByNameUsed ??= {})[`${card.name}#redirectUsedMagicHand`] = state.turn
        }
        if (inUse) {
            inUse.entry.dest = "hand"
        } else {
            vacateBurst(player)
            addToHand(state, owner, [cardId], { gate: "checked", beforeNotify: () => log(state, `${card.name}は手札に戻った。`) })
        }
        return
    }
    if (action.magicUseId === undefined) {
        log(state, `${sourceName}：対象のマジックカードが見つからなかった。`)
        return
    }
    const found = findMagicInUseById(state, owner, action.magicUseId, { allowFieldPlaced: "includeFieldPlaced" in action && action.includeFieldPlaced === true })
    if (!found) {
        log(state, `${sourceName}：使用したマジックカードはすでに別の領域へ移動していた。`)
        return
    }
    const { entry, fromField } = found
    const player = state.players[owner]
    const card = getCard(entry.cardId)
    const srcColors = ctx.srcColors ?? card.colors
    // 元の移動先（手元・トラッシュ）に置かずに召喚する共通手順（BS37-X05・BS43-049・BS43-074・BS43-X05・BS45-051）
    // costPaid は「ライフから1コスト支払って召喚」（BS45-051）のように、支払いが召喚入口の外で済んでいる形。
    // pay（固定額）を渡して有償召喚として判定させ、二重に払わないよう costPaid で支払い済みにする。
    // 無償召喚制限（ゴッドシーカー系）は有償召喚を止めない（Q13239）
    const summonInstead = (pay?: Exclude<EffectPay, "free">, costPaid?: true): void => {
        const inUseIdx = state.magicsInUse?.findIndex((e) => e.id === entry.id) ?? -1
        if (inUseIdx >= 0) state.magicsInUse!.splice(inUseIdx, 1)
        if (state.magicsInUse?.length === 0) delete state.magicsInUse
        putToTrash(state, owner, entry.cardId, { noNotifyReason: "tempBypass" })
        summonFreeFromTrashIndex(state, owner, sourceName, player.trashCards.length - 1, { ...(pay !== undefined ? { effectPay: pay } : {}), ...(costPaid === true ? { costPaid: true as const } : {}), effectSourceColors: srcColors })
    }
    const canSummonInstead = (pay?: Exclude<EffectPay, "free">, costPaid?: true): boolean => {
        const minCores = summonMinCores(state, owner, card)
        const availCores = player.reserve + battlers(player).reduce((s, sp) => s + sp.cores, 0)
        const payCost = pay !== undefined && costPaid !== true ? resolveEffectPay(state, owner, card, pay, { fromHand: false, origin: "trash", effectSummon: true, effectSourceColors: srcColors, summonSuppression: undefined }).cost : 0
        return (
            summonDenial(state, { pid: owner, cardId: entry.cardId, from: "trash", cause: "effect", ...(pay !== undefined ? { paid: true as const } : {}) }) === null &&
            availCores >= minCores + payCost
        )
    }
    // BS43-X05（F43-16）：マジック効果発揮後、トラッシュに置かずにコストを支払わずに召喚できる（任意）。
    // 召喚できない・断ったときは何もしない（finishMagicUse が通常どおりトラッシュへ置く）
    if (action.to === "trash") {
        if (action.after.kind === "swapWithOwnSpirit" && !fromField) {
            // C15A-1（CB15-003 等）：マジック効果発揮後、このカードを破棄するか、条件に合う自分のスピリット1体と指定状態で入れ替える（非召喚・元のスピリットは手札へ）
            const filter = normalizeFilter(ctx, { filter: action.after.filter })
            const candidates =
                filter === SELF_REQUIRED
                    ? []
                    : targetableSpirits(state, owner, (s) =>
                          canSwapWithFieldSpirit(state, owner, s, filter, { sourceCardId: entry.cardId, isChange: false, oldDest: "hand" }),
                      )
            if (candidates.length === 0) return
            const doSwap = (target: CardInstance): void => {
                const inUseIdx = state.magicsInUse?.findIndex((e) => e.id === entry.id) ?? -1
                if (inUseIdx >= 0) state.magicsInUse!.splice(inUseIdx, 1)
                if (state.magicsInUse?.length === 0) delete state.magicsInUse
                const fromZone = entry.fromTrash === true ? "trash" : "hand"
                const { oldCardId } = swapCardWithFieldSpirit(state, owner, entry.cardId, target, action.after.kind === "swapWithOwnSpirit" ? action.after.posture : "keep", "hand", fromZone)
                log(state, `${player.name}は${sourceName}の効果で${getCard(oldCardId).name}と${card.name}を入れ替え、${getCard(oldCardId).name}を手札に戻した。`)
            }
            if (action.swapConfirmed === true) {
                const chosen = (targetInstanceId !== undefined ? candidates.find((c) => c.instanceId === targetInstanceId) : undefined) ?? candidates[0]
                if (chosen) doSwap(chosen)
                return
            }
            if (chosenOption === undefined && state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：${card.name}を破棄せず、自分のスピリットと入れ替えますか？`,
                    [],
                    false,
                    action,
                    self,
                    "option",
                    ["入れ替える", "破棄する"],
                )
                return
            }
            if (chosenOption === "入れ替える" || (chosenOption === undefined && !state.interactiveTargets)) {
                if (state.interactiveTargets && candidates.length >= 2) {
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}：${card.name}と入れ替える自分のスピリットを選んでください`,
                        candidates.map((c) => c.instanceId),
                        false,
                        { ...action, swapConfirmed: true },
                        self,
                        "target",
                    )
                    return
                }
                doSwap(candidates[0]!)
                return
            }
            return
        }
        if (action.after.kind === "summonInstead" && !fromField) {
            if ("pay" in action.after) {
                // F51-26（BS51-RV004）：マジック効果発揮後、トラッシュに置かずに pay（固定コスト）を支払って召喚できる（任意）。
                // 断った・払えないときは何もしない（finishMagicUse が通常どおりトラッシュへ置く。ターン1回の使用回数は使用時に消費済み：Q8130）
                const pay = action.after.pay
                const payCost = resolveEffectPay(state, owner, card, pay, { fromHand: false, origin: "trash", effectSummon: true, effectSourceColors: srcColors, summonSuppression: undefined }).cost
                const canSummon = canSummonInstead(pay)
                if (chosenOption === undefined && canSummon && state.interactiveTargets) {
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}：${card.name}をトラッシュに置かずに、${payCost}コスト支払って召喚しますか？`,
                        [],
                        false,
                        action,
                        self,
                        "option",
                        ["召喚する", "トラッシュに置く"],
                    )
                    return
                }
                if (chosenOption === "召喚する" || (chosenOption === undefined && canSummon)) {
                    summonInstead(pay)
                    return
                }
                return
            }
            const req = action.after.require
            const lifeCost = req !== "none" ? req.payLifeCoreToTrash : 0
            const canPay =
                lifeCost === 0 ||
                (player.life >= lifeCost &&
                    lifeLossAllowed(state, { pid: owner, amount: lifeCost, cause: "cost", actorPid: owner, sourceType: "magic" }) >= lifeCost)
            const lifePay = lifeCost > 0 ? { fixed: lifeCost } : undefined
            const canSummon = canPay && canSummonInstead(lifePay, lifeCost > 0 ? true : undefined)
            const acceptLabel = lifeCost > 0 ? `ライフのコア${lifeCost}個をトラッシュに置いて召喚する` : "召喚する"
            if (chosenOption === undefined && canSummon && state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    lifeCost > 0
                        ? `${sourceName}：自分のライフから${lifeCost}コスト支払って、${card.name}をトラッシュに置かずに召喚しますか？`
                        : `${sourceName}：${card.name}をトラッシュに置かずに、コストを支払わずに召喚しますか？`,
                    [],
                    false,
                    action,
                    self,
                    "option",
                    [acceptLabel, "トラッシュに置く"],
                )
                return
            }
            if (chosenOption === acceptLabel || (chosenOption === undefined && canSummon)) {
                if (lifeCost > 0) {
                    const { taken } = takeLifeCores(state, owner, lifeCost, "trash")
                    if (taken < lifeCost) return
                    recordLifeLoss(state, owner, taken, null, "cost", owner)
                    log(state, `${player.name}は${sourceName}の効果で自分のライフのコア${taken}個をトラッシュに置いた。`)
                    if (player.life <= 0 && settleLifeZero(state, owner) === "lost") return
                    fireLifeReducedByEffect(state, owner, owner, taken, "magic", null)
                    if (state.winner) return
                }
                summonInstead(lifePay, lifeCost > 0 ? true : undefined)
                return
            }
        }
        return
    }
    if (action.to === "excluded") {
        if (fromField) return
        entry.dest = "excluded"
        player.excludedCards.push(entry.cardId)
        log(state, `${sourceName}：${player.name}は使用した${card.name}をゲームから除外した。`)
        return
    }
    if (action.to === "tegamoto") {
        // 手札破棄の誘発効果で選択待ちになったあとの再開（BS43-074）：破棄は完了しているため召喚へ進む
        if (action.summonNow === true && cardHasAccel(card) && !fromField) {
            if (canSummonInstead()) {
                summonInstead()
                return
            }
        }
        // BS37-X05 ハヌマーリン：手札の【アクセル】を無償使用したとき、手元に置かずにコストを支払わずに召喚できる（任意）。
        // 召喚できない・召喚を断った場合は通常どおり手元に置く
        if (action.summonInsteadOfTegamoto === true && cardHasAccel(card) && !fromField) {
            const canSummon = canSummonInstead()
            if (chosenOption === undefined && canSummon && state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：${card.name}を手元に置かずに、コストを支払わずに召喚しますか？`,
                    [],
                    false,
                    action,
                    self,
                    "option",
                    ["召喚する", "手元に置く"],
                )
                return
            }
            if (chosenOption === "召喚する" || (chosenOption === undefined && canSummon)) {
                summonInstead()
                return
            }
        }
        // BS43-049・074（F43-16）：【アクセル】発揮後、条件（ownFieldHas）またはコスト（discardHand）を満たせば
        // 手元に置くかわりに召喚できる（pay 省略時は無償、pay 指定時は条件＋有償＝CB07-X05・FCB07-20）。
        // 条件を満たさない・払えない・断ったときは通常どおり手元に置く
        if (action.after?.kind === "summonInstead" && "require" in action.after && cardHasAccel(card) && !fromField) {
            const req = action.after.require
            const pay = action.after.pay
            if ("ownFieldHas" in req) {
                const filter = normalizeFilter(ctx, { filter: req.ownFieldHas })
                const condMet =
                    filter !== SELF_REQUIRED &&
                    [
                        ...((filter.kinds ?? ["spirit"]).includes("spirit") ? player.field.spirits : []),
                        ...((filter.kinds ?? ["spirit"]).includes("ultimate") ? player.field.ultimates : []),
                    ].some((inst) => matchesTarget(state, owner, inst, filter))
                const canSummon = condMet && canSummonInstead(pay)
                if (chosenOption === undefined && canSummon && state.interactiveTargets) {
                    const payText =
                        pay !== undefined
                            ? `${resolveEffectPay(state, owner, card, pay, { fromHand: false, origin: "trash", effectSummon: true, effectSourceColors: card.colors, summonSuppression: undefined }).cost}コスト支払って`
                            : "コストを支払わずに"
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}：${card.name}を手元に置かずに、${payText}召喚しますか？`,
                        [],
                        false,
                        action,
                        self,
                        "option",
                        ["召喚する", "手元に置く"],
                    )
                    return
                }
                if (chosenOption === "召喚する" || (chosenOption === undefined && canSummon)) {
                    summonInstead(pay)
                    return
                }
            } else if ("discardHand" in req) {
                const discardAtAndSummon = (idx: number): void => {
                    const discarded = takeFromHand(state, owner, idx)!
                    putToTrash(state, owner, discarded)
                    log(state, `${player.name}は手札の${getCard(discarded).name}を破棄し、${card.name}を手元に置かずに召喚する。`)
                    notifyHandDiscardedByEffect(state, owner, [discarded], owner, self?.instanceId)
                    tryFreeSummonOnHandDiscard(state, owner, discarded, srcType, owner)
                    if (state.pendingChoice) {
                        pushSameEffectContinuation(state, [
                            {
                                kind: "action",
                                selfInstanceId: self?.instanceId ?? null,
                                actorPid: owner,
                                action: { ...action, summonNow: true, magicUseId: entry.id },
                            },
                        ])
                        return
                    }
                    summonInstead(pay)
                }
                if (action.discardConfirmed === true) {
                    if (chosenCardIndex !== undefined && player.hand[chosenCardIndex] !== undefined) {
                        discardAtAndSummon(chosenCardIndex)
                        return
                    }
                } else {
                    const canPay = canDiscardHand(state, owner) && player.hand.length >= req.discardHand
                    const canSummon = canPay && canSummonInstead()
                    if (chosenOption === undefined && canSummon && state.interactiveTargets) {
                        requestChoice(
                            state,
                            owner,
                            `${sourceName}：手札${req.discardHand}枚を破棄して、${card.name}を手元に置かずにコストを支払わずに召喚しますか？`,
                            [],
                            false,
                            action,
                            self,
                            "option",
                            ["手札を破棄して召喚する", "手元に置く"],
                        )
                        return
                    }
                    if (chosenOption === "手札を破棄して召喚する") {
                        if (state.interactiveTargets && player.hand.length >= 2) {
                            requestCardChoice(
                                state,
                                owner,
                                `${sourceName}：破棄する手札を1枚選んでください`,
                                "hand",
                                player.hand.map((_, i) => i),
                                false,
                                { ...action, discardConfirmed: true },
                                self,
                            )
                            return
                        }
                        if (player.hand.length >= 1) {
                            discardAtAndSummon(player.hand.length - 1)
                            return
                        }
                    } else if (chosenOption === undefined && canSummon && !state.interactiveTargets) {
                        discardAtAndSummon(player.hand.length - 1)
                        return
                    }
                }
            } else {
                unknownCondition("redirectUsedMagic.after.require", req as never)
            }
        } else if (action.after?.kind === "summonInstead" && cardHasAccel(card) && !fromField && "pay" in action.after) {
            // F47-27（SD47-006）：手元に置かずに pay（固定額1）を支払って召喚できる。
            // 召喚条件・維持コア＋支払い分が足りない・断ったときは通常どおり手元に置く
            const pay = action.after.pay
            const payCost = resolveEffectPay(state, owner, card, pay, { fromHand: false, origin: "trash", effectSummon: true, effectSourceColors: card.colors, summonSuppression: undefined }).cost
            const canSummon = canSummonInstead(pay)
            if (chosenOption === undefined && canSummon && state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：${card.name}を手元に置かずに、${payCost}コスト支払って召喚しますか？`,
                    [],
                    false,
                    action,
                    self,
                    "option",
                    ["召喚する", "手元に置く"],
                )
                return
            }
            if (chosenOption === "召喚する" || (chosenOption === undefined && canSummon)) {
                summonInstead(pay)
                return
            }
        }
        // F44-3（BS44-008）：【アクセル】発揮後、手元に置くかわりに条件に合う自分のスピリット等の下に煌臨元カードとして追加できる
        if (action.after?.kind === "stackAsKourinOrigin" && cardHasAccel(card) && !fromField) {
            const filter = normalizeFilter(ctx, { filter: action.after.targetFilter })
            const candidates =
                filter === SELF_REQUIRED
                    ? []
                    : [
                          ...((filter.kinds ?? ["spirit"]).includes("spirit") ? player.field.spirits : []),
                          ...((filter.kinds ?? ["spirit"]).includes("ultimate") ? player.field.ultimates : []),
                      ].filter((inst) => matchesTarget(state, owner, inst, filter))
            const stackOnto = (target: CardInstance): void => {
                const inUseIdx = state.magicsInUse?.findIndex((e) => e.id === entry.id) ?? -1
                if (inUseIdx >= 0) state.magicsInUse!.splice(inUseIdx, 1)
                if (state.magicsInUse?.length === 0) delete state.magicsInUse
                target.kourinOrigins = [...(target.kourinOrigins ?? []), entry.cardId]
                refreshLevelAsOverrides(state)
                log(state, `${sourceName}：${player.name}は使用した${card.name}を${getCard(target.cardId).name}の煌臨元カードとして追加した。`)
            }
            if (action.stackOriginConfirmed === true) {
                const picked = candidates.find((c) => c.instanceId === targetInstanceId) ?? candidates[0]
                if (picked) {
                    stackOnto(picked)
                    return
                }
            } else if (candidates.length > 0) {
                if (chosenOption === undefined && state.interactiveTargets) {
                    requestChoice(
                        state,
                        owner,
                        `${sourceName}：${card.name}を手元に置かずに、煌臨元カードとして追加しますか？`,
                        [],
                        false,
                        action,
                        self,
                        "option",
                        ["煌臨元カードとして追加する", "手元に置く"],
                    )
                    return
                }
                if (chosenOption === "煌臨元カードとして追加する" || (chosenOption === undefined && !state.interactiveTargets)) {
                    if (state.interactiveTargets && candidates.length >= 2) {
                        requestChoice(
                            state,
                            owner,
                            `${sourceName}：${card.name}を煌臨元カードとして追加する対象を選んでください`,
                            candidates.map((c) => c.instanceId),
                            false,
                            { ...action, stackOriginConfirmed: true },
                            self,
                        )
                        return
                    }
                    stackOnto(candidates[0]!)
                    return
                }
            }
        }
        if (fromField && entry.fieldInstanceId !== undefined) {
            const idx = player.field.magics.findIndex((m) => m.instanceId === entry.fieldInstanceId)
            if (idx === -1) {
                log(state, `${sourceName}：フィールドに置かれた${card.name}はすでに場を離れていた。`)
                return
            }
            player.field.magics.splice(idx, 1)
        }
        entry.dest = "tegamoto"
        player.tegamoto.push(entry.cardId)
        log(state, `${sourceName}：${player.name}は使用した${card.name}を手元に置いた。`)
        // アクセルの効果発揮後（#1514）：手元に置かれたときだけ出来事を起こす。「〜することで」を
        // 断った場合はこのアクション自体に到達しないので出ない（Q1006）。マジックの手元置きでも出ない
        if (cardHasAccel(card)) ctx.resolve({ type: "accelActivated", cardId: entry.cardId })
        return
    }
    // トラッシュから使用したマジックの効果発揮後、デッキの下に戻す。
    // orHandIf を満たすときはデッキの下に戻すかわりに手札に戻せる（任意）。手札から使用したときは何もしない（通常のトラッシュ行き）
    if (action.to === "deckBottom") {
        if (action.onlyFromTrash === true && entry.fromTrash !== true) return
        if (action.orHandIf !== undefined) {
            const filter = normalizeFilter(ctx, { filter: action.orHandIf.ownAttackerMatches })
            const attackerOk =
                filter !== SELF_REQUIRED &&
                state.battle !== null &&
                battlers(player).some((inst) => isAttacking(state, inst.instanceId) && matchesTarget(state, owner, inst, filter))
            const canToHand = attackerOk && !handGainDenial(state, { pid: owner, from: "other", cause: "effect" })
            if (chosenOption === undefined && canToHand && state.interactiveTargets) {
                requestChoice(
                    state,
                    owner,
                    `${sourceName}：${card.name}をデッキの下に戻すかわりに、手札に戻しますか？`,
                    [],
                    false,
                    action,
                    self,
                    "option",
                    ["手札に戻す", "デッキの下に戻す"],
                )
                return
            }
            if (chosenOption === "手札に戻す" || (chosenOption === undefined && canToHand)) {
                entry.dest = "hand"
                return
            }
        }
        entry.dest = "deckBottom"
        return
    }
    // to === "summonFree"（BS32-X05-2）：使ったそのカードだけを無償召喚する。
    // 一旦トラッシュ末尾に置き、その正確なインデックスで召喚する（同名カードと取り違えない）。
    // 召喚できない・支払い待ちで断った場合はそのままトラッシュに残り、二重には置かない
    if (fromField) return
    // 使用中一覧から外してからトラッシュに置く（召喚のコア選択待ちの間、二重に数えないため。
    // finishMagicUse は該当エントリが無ければ何もしない）
    const inUseIdx = state.magicsInUse?.findIndex((e) => e.id === entry.id) ?? -1
    if (inUseIdx >= 0) state.magicsInUse!.splice(inUseIdx, 1)
    if (state.magicsInUse?.length === 0) delete state.magicsInUse
    putToTrash(state, owner, entry.cardId, { noNotifyReason: "tempBypass" })
    summonFreeFromTrashIndex(state, owner, sourceName, player.trashCards.length - 1, { declinable: true, effectSourceColors: card.colors })
}

const handlers = {
    returnLastUsedMagicToHand: returnLastUsedMagicToHandHandler,
    redirectUsedMagic: redirectUsedMagicHandler,
    nexusAsSpiritThisStep: nexusAsSpiritThisStepHandler,
    treatOwnNexusesAsSpiritsThisTurn: treatOwnNexusesAsSpiritsThisTurnHandler,
    grantKeywordToHandCard: grantKeywordToHandCardHandler,
    grantFamilyChoiceAll: grantFamilyChoiceAllHandler,
    levelAsSelfThisBattle: levelAsSelfThisBattleHandler,
    grantKeywordThisTurn: grantKeywordThisTurnHandler,
    negateOwnBlockConstraint: negateOwnBlockConstraintHandler,
    negateOpponentEffectsOnOwnOne: negateOpponentEffectsOnOwnOneHandler,
    negateLifeDamageFromTarget: negateLifeDamageFromTargetHandler,
    lendSelfThisTurn: lendSelfThisTurnHandler,
    targetChoiceLendThisTurn: targetChoiceLendThisTurnHandler,
    lendSelfThisBattle: lendSelfThisBattleHandler,
    lendSelfThisGame: lendSelfThisGameHandler,
    grantedTriggerAskInternal: grantedTriggerAskInternalHandler,
} satisfies Partial<ActionRegistry>

export default handlers
