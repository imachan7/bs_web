// 起動能力（kind:"activated"）の発動：コスト支払い（選択式コストは持ち主に選ばせる。#1269）と効果解決の枠組み
import { borrowedFlashAttackEntry } from "../../../shared/rules/activation"
import { isGrandwalkerSkillEntry, nexusInstances } from "../../../shared/rules/grandwalker"
import { noteCoverage } from "../../../shared/coverage"
import type { CardData, CardInstance, GameState, PlayerId } from "../type"
import { findBattler, getCard, log, suspend } from "./GameState"
import { cardHasColor, cardHasFamily, costExhaustLocked, hasKeyword, hostsForWhileCombined, lentSpiritsOf, matchesFamilyFilter } from "../../../shared/rules"
import { effectiveBp, exhaustSpirit, notifyHandDiscardedByEffect, resolveAction } from "./EffectModules"
import { validateActivateAbility } from "./RuleValidator"
import { markGrandwalkerCoresTreatedAsPaid, markPayConfirmed } from "./actions/pay"
import { bindEntry } from "./entryBinding"
import { tryOnstageSubstitute } from "./keywords/onstage"
import { swapWithHandCheck } from "../../../shared/rules/handSwap"
import { doSwapWithHand } from "./handSwap"
import { markNameUsedOnceThisTurn, markOncePerBattleUsed, markOnceUsed, markUsedOnceThisTurn, revertOncePerBattleUsed, revertOnceUsed } from "./oncePerTurn"
import { passFlashPriority } from "./GameEngine"
import { applyAttackDiscardToll, askAttackDiscardIfNeeded } from "./attackDiscardToll"
import { takeFromHand } from "./zones/hand"
import { putToTrash } from "./zones/trash"

// 起動能力の「ターンに1回」の消費を取り消す（対象を見てからやめたとき／対象がいなかったとき）。
// 記録が消えるので、同じターンにもう一度起動ボタンを押せる（2026-08-21 ユーザー確定）
export function revertActivatedUse(state: GameState, inst: CardInstance, effectId: string): void {
    revertOnceUsed(state, inst, effectId, "activatedUsedTurn")
    revertOncePerBattleUsed(state, inst, effectId)
    if (inst.triggeredUsedAttackStep) delete inst.triggeredUsedAttackStep[effectId]
    const effect = getCard(inst.cardId).effects.find((e) => e.kind === "activated" && e.id === effectId)
    if (effect?.kind === "activated" && (effect.oncePerGameByKeyword !== undefined || effect.oncePerGameByName === true)) {
        const ownerPid: PlayerId | undefined = (["p1", "p2"] as const).find((p) => {
            const f = state.players[p].field
            return [...f.spirits, ...f.ultimates, ...nexusInstances(state.players[p]), ...f.combinedBraves, ...state.players[p].turnVirtualInstances].some((x) => x.instanceId === inst.instanceId)
        })
        if (ownerPid !== undefined) {
            if (effect.oncePerGameByKeyword !== undefined) {
                const used = state.players[ownerPid].usedOncePerGameKeywords
                if (used) {
                    const next = used.filter((k) => k !== effect.oncePerGameByKeyword)
                    if (next.length === 0) delete state.players[ownerPid].usedOncePerGameKeywords
                    else state.players[ownerPid].usedOncePerGameKeywords = next
                }
            }
            if (effect.oncePerGameByName === true) {
                const used = state.players[ownerPid].usedOncePerGameNames
                if (used) {
                    const name = getCard(inst.cardId).name
                    const next = used.filter((n) => n !== name)
                    if (next.length === 0) delete state.players[ownerPid].usedOncePerGameNames
                    else state.players[ownerPid].usedOncePerGameNames = next
                }
            }
        }
    }
}

// 起動能力（kind: "activated"）。個別の効果は effect.action に載っており、この関数はコスト支払いと発動の枠組みのみを担う。
// chosenCost は選択式コストの選択待ち（activateCostPick）に答えたあとの再入でだけ渡る（#1269）
export function doActivateAbility(
    state: GameState,
    pid: PlayerId,
    instanceId: string,
    effectId: string,
    chosenCost?: { instanceId?: string; cardIndex?: number },
    pickedHandIndices: number[] = [],
): string | null {
    const error = validateActivateAbility(state, pid, instanceId, effectId)
    if (error) return error

    const player = state.players[pid]
    // ネクサスの起動能力と、【合体時】の起動能力を持つ合体中のブレイヴ・得たスピリット効果も通す
    const brave = player.field.combinedBraves.find((b) => b.instanceId === instanceId)
    const lent = player.turnVirtualInstances.find((v) => v.lentSpiritHostId !== undefined && v.instanceId === instanceId)
    const inst =
        findBattler(player, instanceId) ??
        nexusInstances(player).find((n) => n.instanceId === instanceId) ??
        brave ??
        lent
    if (!inst) return "対象のカードが見つかりません"
    // 場のスピリットから始める入れ替え（kind:"swapWithHand"・F31-1）。判定は共通の swapWithHandCheck、
    // 入れ替え本体は【チェンジ】等と共用の swapCardWithFieldSpirit（logic/handSwap.ts）
    const swapEffect = [inst, ...lentSpiritsOf(player, inst)].some((src) =>
        getCard(src.cardId).effects.some((e) => e.kind === "swapWithHand" && e.id === effectId),
    )
    if (swapEffect) {
        const checked = swapWithHandCheck(state, pid, inst, effectId)
        if (typeof checked === "string") return checked
        log(state, `${player.name}の${getCard(inst.cardId).name}の効果を発動した。`)
        const result = doSwapWithHand(state, pid, inst, checked.effect, checked.handIndices, (act, targetInst, sourceCardId) => {
            resolveAction(state, pid, targetInst, act, undefined, getCard(sourceCardId).colors, "spirit", undefined, undefined, sourceCardId, undefined, undefined, targetInst.instanceId)
        })
        if (result !== null && result !== "asked") {
            resolveAction(state, pid, result.inst, result.then, undefined, getCard(result.sourceCardId).colors, "spirit", undefined, undefined, result.sourceCardId, undefined, undefined, result.inst.instanceId)
        }
        if (state.battle) passFlashPriority(state, pid)
        return null
    }
    const borrowed = borrowedFlashAttackEntry(state, inst, effectId)
    const effect =
        borrowed?.effect ??
        getCard(inst.cardId).effects.find(
            (e) => e.kind === "activated" && e.id === effectId,
        )
    if (!effect || effect.kind !== "activated") return "起動能力が見つかりません"
    // 効果文の「このスピリット」は合体スピリット／得た効果のホストを指すので、self にはホストを渡す
    const host = brave && !borrowed
        ? hostsForWhileCombined(player, brave, effect.whileCombined)[0]
        : lent !== undefined
            ? player.field.spirits.find((s) => s.instanceId === lent.lentSpiritHostId)
            : inst
    if (!host) return "合体先のスピリットが見つかりません"

    // F31-9：アタックするかわりの起動能力にも手札破棄が要る（Q26951）。
    // コスト支払い・「ターンに1回」消費の前に聞き、答えを持って入り直す
    if (effect.timing === "attackInstead") {
        if (askAttackDiscardIfNeeded(state, pid, host, { mode: "activate", effectId }, pickedHandIndices)) return null
        applyAttackDiscardToll(state, pid, host, pickedHandIndices)
    }

    // 選択式コスト（疲労させる自分のスピリット／破棄する手札1枚）の候補。
    // 対話モードで候補2つ以上なら持ち主に選ばせる（COST_MODEL.md §2。#1269）。
    // 候補1つは即確定、非対話（smoke・AIの自動応答）は従来の自動選択（実効BP最小／コスト最大／末尾）を残す。
    // 選択待ちを立てる時点ではコストも「ターンに1回」の消費も済んでいないので、答えを持って入り直しても二重に払わない
    const handIndices = (match: (cardId: string) => boolean): number[] =>
        player.hand.map((_, i) => i).filter((i) => match(player.hand[i]!))
    const discardPrompt = `${getCard(inst.cardId).name}：破棄する手札1枚を選んでください`
    let costPick: { kind: "target"; candidates: CardInstance[]; prompt: string } | { kind: "card"; indices: number[]; prompt: string } | undefined
    const cost = effect.cost
    if (cost !== undefined && "exhaustOwnFamilyOne" in cost) {
        costPick = {
            kind: "target",
            // 効果では疲労しない（costExhaustLocked。Q22553）個体はコストとして疲労させられないので候補から外す
            candidates: player.field.spirits.filter(
                (s) => !s.isRested && !costExhaustLocked(state, pid, s) && matchesFamilyFilter(state, pid, s, cost.exhaustOwnFamilyOne),
            ),
            prompt: `${getCard(inst.cardId).name}：疲労させる自分のスピリットを選んでください`,
        }
    } else if (cost !== undefined && "discardHandFamily" in cost) {
        costPick = {
            kind: "card",
            indices: handIndices((cardId) => getCard(cardId).type === "spirit" && cardHasFamily(state, pid, getCard(cardId), cost.discardHandFamily)),
            prompt: discardPrompt,
        }
    } else if (cost !== undefined && "discardHandColor" in cost) {
        costPick = { kind: "card", indices: handIndices((cardId) => cardHasColor(getCard(cardId), cost.discardHandColor, "hand")), prompt: discardPrompt }
    } else if (cost !== undefined && "discardHandKeyword" in cost) {
        costPick = {
            kind: "card",
            indices: handIndices((cardId) => getCard(cardId).type === "spirit" && hasKeyword(cardId, cost.discardHandKeyword)),
            prompt: discardPrompt,
        }
    } else if (cost !== undefined && "discardHandOne" in cost) {
        costPick = { kind: "card", indices: player.hand.map((_, i) => i), prompt: discardPrompt }
    }
    if (costPick !== undefined && chosenCost === undefined && state.interactiveTargets) {
        const count = costPick.kind === "target" ? costPick.candidates.length : costPick.indices.length
        if (count >= 2) {
            suspend(state, {
                pid,
                kind: costPick.kind,
                prompt: costPick.prompt,
                candidates: costPick.kind === "target" ? costPick.candidates.map((s) => s.instanceId) : [],
                ...(costPick.kind === "card" ? { cardZone: "hand" as const, cardOwner: pid, cardIndices: costPick.indices } : {}),
                optional: false,
                activateCostPick: { instanceId, effectId },
                action: { type: "noop" },
                selfInstanceId: host.instanceId,
                sourceCardId: inst.cardId,
            })
            return null
        }
    }
    if (costPick !== undefined && chosenCost !== undefined) {
        const ok =
            costPick.kind === "target"
                ? chosenCost.instanceId !== undefined && costPick.candidates.some((s) => s.instanceId === chosenCost.instanceId)
                : chosenCost.cardIndex !== undefined && costPick.indices.includes(chosenCost.cardIndex)
        if (!ok) return "選択できない対象です"
    }

    // 「Nコスト支払う」は常に pay に任せる（フィールドのコアからも払える・疲労で肩代わりできるネクサスがあれば聞く）
    const reserveTollViaPay = effect.cost !== undefined && "reserveToTrash" in effect.cost
    // cost 省略時は追加コストなし（「ターンに1回、〜できる」だけの効果）
    if (effect.cost === undefined) {
        log(state, `${player.name}の${getCard(inst.cardId).name}の効果を発動した。`)
    } else if ("exhaustSelf" in effect.cost) {
        exhaustSpirit(state, pid, host, { kind: "cost", actorPid: pid, sourceType: undefined })
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}の効果を発動した。（このスピリットを疲労）`,
        )
    } else if ("selfCoresToTrash" in effect.cost) {
        const n = effect.cost.selfCoresToTrash
        host.cores -= n
        player.trashCores += n
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}の効果を発動した。（このカードの上のコア${n}個をトラッシュ）`,
        )
    } else if ("discardHandFamily" in effect.cost) {
        // 候補2枚以上なら対話モードでは持ち主が選ぶ（上の costPick）。非対話はコスト最大の1枚を自動選択する
        const indices = costPick?.kind === "card" ? costPick.indices : []
        let bestIdx = chosenCost?.cardIndex ?? indices[0]!
        if (chosenCost?.cardIndex === undefined) {
            for (const i of indices) {
                if (getCard(player.hand[i]!).cost > getCard(player.hand[bestIdx]!).cost) bestIdx = i
            }
        }
        const cardId = takeFromHand(state, pid, bestIdx)!
        putToTrash(state, pid, cardId)
        notifyHandDiscardedByEffect(state, pid, [cardId], null, inst.instanceId)
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}の効果を発動した。（手札の${getCard(cardId).name}を破棄）`,
        )
    } else if ("discardHandColor" in effect.cost) {
        // 手札の指定色のカード（種別を問わない）1枚を破棄する。discardHandFamily と同じく対話モードでは持ち主が選ぶ
        const indices = costPick?.kind === "card" ? costPick.indices : []
        let bestIdx = chosenCost?.cardIndex ?? indices[0]!
        if (chosenCost?.cardIndex === undefined) {
            for (const i of indices) {
                if (getCard(player.hand[i]!).cost > getCard(player.hand[bestIdx]!).cost) bestIdx = i
            }
        }
        const cardId = takeFromHand(state, pid, bestIdx)!
        putToTrash(state, pid, cardId)
        notifyHandDiscardedByEffect(state, pid, [cardId], null, inst.instanceId)
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}の効果を発動した。（手札の${getCard(cardId).name}を破棄）`,
        )
    } else if ("exhaustOwnFamilyOne" in effect.cost) {
        // 指定系統の回復状態スピリット1体を疲労させる。候補2体以上は対話モードでは持ち主が選び、非対話は実効BP最小を自動選択する
        const candidates = costPick?.kind === "target" ? costPick.candidates : []
        const chosen =
            candidates.find((s) => s.instanceId === chosenCost?.instanceId) ??
            candidates.reduce((min, s) => (effectiveBp(state, pid, s) < effectiveBp(state, pid, min) ? s : min))
        exhaustSpirit(state, pid, chosen, { kind: "cost", actorPid: pid, sourceType: undefined })
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}の効果を発動した。（${getCard(chosen.cardId).name}を疲労）`,
        )
    } else if ("discardHandOne" in effect.cost) {
        // 手札1枚を破棄し、このスピリット自身を疲労させる。対話モードでは破棄する1枚を持ち主が選び、非対話は末尾
        const cardId = takeFromHand(state, pid, chosenCost?.cardIndex ?? player.hand.length - 1)!
        putToTrash(state, pid, cardId)
        notifyHandDiscardedByEffect(state, pid, [cardId], null, inst.instanceId)
        exhaustSpirit(state, pid, host, { kind: "cost", actorPid: pid, sourceType: undefined })
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}の効果を発動した。（手札の${getCard(cardId).name}を破棄し、このスピリットを疲労）`,
        )
    } else if ("discardHandKeyword" in effect.cost) {
        // 指定キーワード持ちのスピリットカード1枚を破棄する。対話モードでは持ち主が選び、非対話はコスト最大を自動選択する
        const indices = costPick?.kind === "card" ? costPick.indices : []
        let bestIdx = chosenCost?.cardIndex ?? indices[0]!
        if (chosenCost?.cardIndex === undefined) {
            for (const i of indices) {
                if (getCard(player.hand[i]!).cost > getCard(player.hand[bestIdx]!).cost) bestIdx = i
            }
        }
        const cardId = takeFromHand(state, pid, bestIdx)!
        putToTrash(state, pid, cardId)
        notifyHandDiscardedByEffect(state, pid, [cardId], null, inst.instanceId)
        log(
            state,
            `${player.name}の${getCard(inst.cardId).name}の効果を発動した。（手札の${getCard(cardId).name}を破棄）`,
        )
    } else {
        // 払いは pay に任せる（持ち主に聞く・非対話は自動で払う。resolveAction 側）
        log(state, `${player.name}の${getCard(inst.cardId).name}の効果を発動した。`)
    }

    executeActivatedEffect(state, pid, inst, host, effect, { reserveTollViaPay })
    if (state.battle) passFlashPriority(state, pid)
    return null
}

// 起動能力（kind:"activated"）の回数記録・解決・取り消しの共通入口。
// 通常の起動（doActivateAbility）と、ほかのカードから【神技】を発揮する処理（useGrandwalkerSkill）の両方がここを通る
export function executeActivatedEffect(
    state: GameState,
    pid: PlayerId,
    inst: CardInstance,
    host: CardInstance,
    effect: Extract<CardData["effects"][number], { kind: "activated" }>,
    opts?: { reserveTollViaPay?: boolean; grandwalkerCoresTreatedAsPaid?: true },
): void {
    const player = state.players[pid]
    const effectId = effect.id
    const instanceId = inst.instanceId
    const reserveTollViaPay = opts?.reserveTollViaPay === true
    // 「ターンに1回」の消費は、コスト支払い後・効果解決前に記録する（解決中に中断が入ってもこのターンの再発動を防ぐ）
    if (effect.oncePerTurn) {
        markOnceUsed(state, pid, inst, effect, "activatedUsedTurn")
    }
    // 「ターンにN回まで」も同じ位置で数える。不発・中断でも消費は戻さない（oncePerTurn の cancelable 巻き戻しと同じ簡略化）
    if (effect.maxPerTurn !== undefined) {
        if (effect.onceScope === "name") markNameUsedOnceThisTurn(state, pid, inst.cardId, effect.id)
        else markUsedOnceThisTurn(state, inst, effect.id)
    }
    // 〔バトル1回〕も同じ位置で記録する（バトル単位。clearBattle で消える）
    if (effect.oncePerBattle) {
        markOncePerBattleUsed(state, inst, effect.id)
    }
    // 「ステップに1回」（oncePerAttackStep）：triggered と記録（triggeredUsedAttackStep）を共用する（F50-11・BS50-046）
    if (effect.oncePerAttackStep === true) {
        ;(inst.triggeredUsedAttackStep ??= {})[effect.id] = state.attackStepSeq ?? 0
    }
    // ゲーム中に1回しか使えないキーワード能力（プレイヤーごと。【EXドライブ】Q18059・Q18060）
    if (effect.oncePerGameByKeyword !== undefined) {
        const list = player.usedOncePerGameKeywords ?? (player.usedOncePerGameKeywords = [])
        if (!list.includes(effect.oncePerGameByKeyword)) list.push(effect.oncePerGameByKeyword)
    }
    // ゲーム中に1回しか使えない同名能力（プレイヤー・カード名ごと。SD54-014・Q24275）
    if (effect.oncePerGameByName === true) {
        const name = getCard(inst.cardId).name
        const list = player.usedOncePerGameNames ?? (player.usedOncePerGameNames = [])
        if (!list.includes(name)) list.push(name)
    }
    noteCoverage(effect, "activated")

    // 対象を見てからやめられる起動能力か（いまは summon{from:"hand"}.cancelable）。「起動 → 対象を選ぶ → やめる」を効果を発揮しなかった扱いにする軸
    const cancelable = "cancelable" in effect.action && effect.action.cancelable === true
    delete state.effectFizzled
    const prevFlash = state.flashEffect
    if (effect.timing === "flash" || effect.timing === "flashBattle") state.flashEffect = true
    try {
        // whileEntry:true を持つ起動効果（【雷飛翔】Q6290 等）は発生源・エントリに束縛してから解決する
        const boundEffect = bindEntry(effect, inst)
        const baseAction = reserveTollViaPay
            ? {
                  type: "pay" as const,
                  cost: {
                      type: "removeCores" as const,
                      side: "own" as const,
                      from: ["reserve" as const],
                      to: "trash" as const,
                      count: (boundEffect.cost as { reserveToTrash: number }).reserveToTrash,
                      ...((boundEffect.cost as { reserveOnly?: true }).reserveOnly ? { reserveOnly: true as const } : {}),
                  },
                  then: boundEffect.action,
                  costOnly: true as const,
              }
            : boundEffect.action
        const markedAction = opts?.grandwalkerCoresTreatedAsPaid === true ? markGrandwalkerCoresTreatedAsPaid(baseAction) : markPayConfirmed(baseAction)
        // キーワードラベルを持つ起動効果は、解決完了後に ownKeywordActivated を1回出す。
        // 選択待ちに入っても再開スタック経由で末尾まで届くよう、sequence の末尾に内部 action を積む
        // （以前は選択待ちに入った場合・再開した解決では発火しない簡略化で、オンステージの
        // 召喚カード選択で通常選択待ちに入るため実際には発火しなかった。BSC23-001-3）。
        // 派生効果まで解き終えてから出す（ソウルドライブの pay と同じ settleDerived の区切り）
        const after = effect.keyword !== undefined
            ? [{ type: "settleDerived" as const }, { type: "keywordActivatedInternal" as const, keyword: effect.keyword, source: structuredClone(host), effectId }]
            : []
        // 【オンステージ】の戻しをネクサスの疲労で代えられるなら、払う前に聞く（BSC18-039-1）。
        // 肩代わり側は then だけを解決するので、完了の印は then／full の両方の末尾に付けて渡す
        if (!tryOnstageSubstitute(state, pid, host, effect, markedAction, after)) {
            // self はホストでも発生源はエントリの持ち主（合体中ブレイヴならブレイヴ。通知・名前は発生源で出す。#1113）
            const action = after.length > 0 ? { type: "sequence" as const, actions: [markedAction, ...after] } : markedAction
            state.resumeEffectDefId = effectId
            const gwSkillName = isGrandwalkerSkillEntry(state.players[pid], host, inst, effectId) ? getCard(host.cardId).name : undefined
            resolveAction(state, pid, host, action, undefined, undefined, undefined, undefined, undefined, inst.cardId, undefined, undefined, inst.instanceId, gwSkillName !== undefined ? "grandwalkerSkill" : undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, gwSkillName)
        }
    } finally {
        if (prevFlash) state.flashEffect = true
        else delete state.flashEffect
    }
    // 効果の途中で出る確認を断っても使用済みのまま。戻すのは、先頭のコストで「発動しますか？」と聞く形だけ
    const confirmsFirst = effect.action.type === "pay" && effect.action.confirmAtResolve === true
    const hasOnceRevert = Boolean(effect.oncePerTurn || effect.oncePerBattle || effect.oncePerAttackStep || effect.oncePerGameByKeyword !== undefined || effect.oncePerGameByName === true)
    if (effect.oncePerTurn && cancelable && state.effectFizzled) {
        revertActivatedUse(state, inst, effectId)
    } else if (hasOnceRevert && state.pendingChoice && (cancelable || (state.pendingChoice.effectCostPay && state.pendingChoice.optional === true) || (confirmsFirst && state.pendingChoice.confirm === true && state.pendingChoice.optional === true))) {
        // 効果コストの支払い待ち・発動確認を断ったときも使用回数を戻す（#1118・【EXドライブ】）
        state.pendingChoice.revertActivated = { instanceId, effectId }
    }
    delete state.effectFizzled
}
