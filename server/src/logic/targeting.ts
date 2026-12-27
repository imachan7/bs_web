// 効果の対象の選び方（候補の列挙・自動選択）と、プレイヤーへの選択待ち（pendingChoice）の発行
import { nexusInstances } from "../../../shared/rules/grandwalker"
import { canBeTargeted, isTrashWaiting } from "../../../shared/rules/waiting"
import { isResisted, resolveAction } from "./EffectModules"
import type { CardInstance, CardType, Color, EffectAction, GameState, PendingChoice, PlayerId } from "../type"
import { getCard, log, opponentOf, pushSameEffectContinuation, suspend } from "./GameState"
import { applyBothSidesRedirectToCandidates, bothSidesRedirectKeepPid } from "./triggers"
import { markPays, skipUnpayablePay } from "./actions/pay"
import type { EffectAttempt } from "../../../shared/rules"
import { battlers, boardResistanceAgainst, effectiveBp, fieldCandidates } from "../../../shared/rules"

// 効果の解決中、自分側の候補から「自分の効果も受けない」（immuneToEffects from:"own"/"any"）を除く。
// 発生源の持ち主が pid のときだけ見る＝相手側の候補は従来どおり resistanceAgainst（pickEnemy*）が見る
function ownEffectImmune(state: GameState, pid: PlayerId, inst: CardInstance): boolean {
    const src = state.currentEffectSource
    if (src === undefined || src.pid !== pid) return false
    return (
        boardResistanceAgainst(state, pid, inst, {
            op: "other",
            scope: "area",
            actorPid: pid,
            ...(src.type !== undefined ? { sourceType: src.type } : {}),
            ...(src.instanceId !== undefined ? { sourceInstanceId: src.instanceId } : {}),
            ...(src.cardId !== undefined ? { sourceCardId: src.cardId } : {}),
            ...(src.burst === true ? { burst: true as const } : {}),
        }) !== null
    )
}

// 対象の候補にするスピリット・ネクサス。待機中のカードは待機の出来事で誘発した効果の対象にだけなる（waiting.ts canBeTargeted）。
// 数える・条件を見る用途には使わない（待機中も場にいるので数える）。候補を列挙するときは field.spirits.filter を直接書かずここを通す。
// 自分の効果が自分側を選ぶときの効果耐性（ownEffectImmune）もここで除く。「すべて」に効く自分側の処理も、この入口から集める
// filter は候補の置き場（kinds）だけに使う。省略時はスピリットだけ
export function targetableSpirits(state: GameState, pid: PlayerId, pred: (s: CardInstance) => boolean = () => true, filter?: { kinds?: ("spirit" | "ultimate")[] }): CardInstance[] {
    return fieldCandidates(state.players[pid], filter).filter((s) => canBeTargeted(state, s) && !ownEffectImmune(state, pid, s) && pred(s))
}

export function targetableNexuses(state: GameState, pid: PlayerId, pred: (n: CardInstance) => boolean = () => true): CardInstance[] {
    return state.players[pid].field.nexuses.filter((n) => canBeTargeted(state, n) && !ownEffectImmune(state, pid, n) && pred(n))
}

// 相手スピリットから BP <= maxBp かつ extraPredicate を満たすものをすべて集める
// （pickEnemyByBp の自動選択・対象選択式の候補列挙の両方から使う共通フィルタ）。
// 耐性は resistanceAgainst に一本化してある（**個別の述語をここに書き足さないこと**）。
// targetPid はアクターの相手フィールドなので、実行者は opponentOf(targetPid) で確定する。
// scope は常に "targeted"（対象を1体選ぶ経路なので「相手の効果の対象にならない」が効く）。
// op: バウンス耐性・疲労耐性はこれを渡さないと効かない。**戻す／疲労させる効果の候補列挙では必ず渡すこと**
export function pickEnemyCandidates(
    state: GameState,
    targetPid: PlayerId,
    maxBp: number,
    extraPredicate: (s: CardInstance) => boolean = () => true,
    sourceColors?: Color[],
    sourceType?: CardType,
    op: EffectAttempt["op"] = "other",
    filter?: { kinds?: ("spirit" | "ultimate")[] },
    ignoreSuperArmor?: boolean | "allArmor" | "pierceAll", // "allArmor"＝効果名に「装甲」を含む効果すべてを無視（F47-23）。"pierceAll"＝相手の効果で防げない（BS45-X01）
): CardInstance[] {
    const attempt: EffectAttempt = {
        // 「手札に戻らない」(bounceImmune)は対象に選べて解決で戻らないだけ（2026-10-23 ユーザー確認）なので、候補の列挙では bounce を渡さない。
        // 戻す側の適用点（gateTargetedApply）は op:"bounce" で判定するのでここで外すだけでよい
        op: op === "bounce" ? "other" : op,
        scope: "targeted",
        actorPid: opponentOf(targetPid),
        // **候補を数えているだけ**なので probing。コストを払って防ぐ耐性（竜騎集う円卓Lv2）は
        // ここでは成立させない（対象にはなってよく、払うのは実際に適用する1点だけ）
        probing: true,
        ...(sourceType !== undefined ? { sourceType } : {}),
        ...(sourceColors !== undefined ? { sourceColors } : {}),
        ...(ignoreSuperArmor === "pierceAll" ? { pierce: "all" as const } : ignoreSuperArmor === "allArmor" ? { ignoreAllArmor: true as const } : ignoreSuperArmor ? { ignoreSuperArmor: true as const } : {}),
    }
    return targetableSpirits(
        state,
        targetPid,
        (s) =>
            effectiveBp(state, targetPid, s) <= maxBp &&
            !isResisted(state, targetPid, s, attempt) &&
            extraPredicate(s),
        filter,
    )
}

// 「自分か相手のスピリット1体」を対象にする効果（action.anySide）の候補列挙。
// 相手側には装甲・マジック効果耐性・効果ブロックを適用し、**自分側には適用しない**
// （pickEnemyCandidates と同じ非対称ルール。自分の効果は自分のスピリットには免疫が働かない）。
// 並び順は相手側→自分側（自動選択時の同値優先も相手側が先になる）
export function pickAnySideCandidates(
    state: GameState,
    owner: PlayerId,
    matches: (s: CardInstance) => boolean,
    sourceColors?: Color[],
    sourceType?: CardType,
    op: EffectAttempt["op"] = "other",
    filter?: { kinds?: ("spirit" | "ultimate")[] },
    ignoreSuperArmor?: boolean | "allArmor" | "pierceAll", // "allArmor"＝効果名に「装甲」を含む効果すべてを無視（F47-23）
): CardInstance[] {
    const opp = opponentOf(owner)
    // 封印された魔導書Lv1：マジックの効果なら、片側だけに変更する選択が済んでいる場合がある
    return applyBothSidesRedirectToCandidates(state, sourceType, [
        ...pickEnemyCandidates(state, opp, Infinity, matches, sourceColors, sourceType, op, filter, ignoreSuperArmor),
        // 自分側も待機状態は同じ判定
        ...targetableSpirits(state, owner, matches, filter),
    ])
}

// 「自分か相手のスピリット1体」を対象にする効果（action.anySide）の自動選択（非対話時）で使う共通ロジック。
// 相手側は pickEnemyByBp（装甲・マジック効果耐性・効果ブロックを尊重）、自分側は matches のみで候補を集め、
// 実効BPが高い方を選ぶ（同値は相手側を優先。destroyExhaustedのanySide自動選択と同じ非対称ルール）
export function pickAnySideByBp(
    state: GameState,
    owner: PlayerId,
    maxBp: number,
    matches: (s: CardInstance) => boolean,
    sourceColors?: Color[],
    sourceType?: CardType,
    op: EffectAttempt["op"] = "other",
    // 除去（破壊・手札に戻す・コアを取り除く）の自動選択は、BPに関わらず相手のスピリットを先に選ぶ
    preferOpponent = false,
    ignoreSuperArmor?: boolean | "allArmor" | "pierceAll", // "allArmor"＝効果名に「装甲」を含む効果すべてを無視（F47-23）
    filter?: { kinds?: ("spirit" | "ultimate")[] },
): { pid: PlayerId; inst: CardInstance } | null {
    const opp = opponentOf(owner)
    // 封印された魔導書Lv1：片側だけに変更する選択が済んでいれば、その側からしか選ばない
    const keepPid = bothSidesRedirectKeepPid(state, sourceType)
    const oppCandidate =
        keepPid !== null && keepPid !== opp
            ? null
            : pickEnemyByBp(state, opp, maxBp, matches, sourceColors, sourceType, op, filter, ignoreSuperArmor)
    const ownCandidates =
        keepPid !== null && keepPid !== owner
            ? []
            : targetableSpirits(state, owner, (s) => effectiveBp(state, owner, s) <= maxBp && matches(s), filter)
    const ownCandidate =
        ownCandidates.length > 0
            ? ownCandidates.reduce((best, s) =>
                  effectiveBp(state, owner, s) > effectiveBp(state, owner, best) ? s : best,
              )
            : null
    if (oppCandidate && ownCandidate) {
        if (preferOpponent) return { pid: opp, inst: oppCandidate }
        return effectiveBp(state, owner, ownCandidate) > effectiveBp(state, opp, oppCandidate)
            ? { pid: owner, inst: ownCandidate }
            : { pid: opp, inst: oppCandidate }
    }
    if (oppCandidate) return { pid: opp, inst: oppCandidate }
    if (ownCandidate) return { pid: owner, inst: ownCandidate }
    return null
}

// 相手スピリットから BP <= maxBp かつ extraPredicate を満たすものの中で
// 最もBPが高いものを1体選ぶ（疲労状態の絞り込みなどにも使い回す）
export function pickEnemyByBp(
    state: GameState,
    targetPid: PlayerId,
    maxBp: number,
    extraPredicate: (s: CardInstance) => boolean = () => true,
    sourceColors?: Color[],
    sourceType?: CardType,
    op: EffectAttempt["op"] = "other",
    filter?: { kinds?: ("spirit" | "ultimate")[] },
    ignoreSuperArmor?: boolean | "allArmor" | "pierceAll", // "allArmor"＝効果名に「装甲」を含む効果すべてを無視（F47-23）
): CardInstance | null {
    const all = pickEnemyCandidates(state, targetPid, maxBp, extraPredicate, sourceColors, sourceType, op, filter, ignoreSuperArmor)
    // 破壊待機状態の体も対象に取れるが、自動選択（AI・非対話）では、ほかに候補がいれば選ばない
    // （破壊した相手を手札に戻して助ける手になる。勝敗の誘発を破壊待機の列で解決するので、敗者がまだ場にいる。#554）
    const live = all.filter((s) => !isTrashWaiting(s))
    const candidates = live.length > 0 ? live : all
    if (candidates.length === 0) return null
    return candidates.reduce((best, s) =>
        effectiveBp(state, targetPid, s) > effectiveBp(state, targetPid, best) ? s : best,
    )
}

// destroy.lowestCost（BS12-084マーキュリーゴブレット）：相手スピリットからコスト最小のものを1体選ぶ
// （同コストは実効BP最大。pickEnemyByBpのBP最大既定を裏返した版）
export function pickEnemyLowestCost(
    state: GameState,
    targetPid: PlayerId,
    extraPredicate: (s: CardInstance) => boolean = () => true,
    sourceColors?: Color[],
    sourceType?: CardType,
): CardInstance | null {
    const candidates = pickEnemyCandidates(state, targetPid, Infinity, extraPredicate, sourceColors, sourceType, "other")
    if (candidates.length === 0) return null
    return candidates.reduce((best, s) => {
        const sCost = getCard(s.cardId).cost
        const bestCost = getCard(best.cardId).cost
        if (sCost !== bestCost) return sCost < bestCost ? s : best
        return effectiveBp(state, targetPid, s) > effectiveBp(state, targetPid, best) ? s : best
    })
}

// interactiveTargets 有効時、count で複数体を処理するアクション（destroy/exhaust/destroyExhausted/
// returnToHand）の対象選択を requestChoice に委ねる共通ヘルパー。
// candidates が2件以上のときだけ pendingChoice を立てて true を返す（呼び出し側はそのまま return する）。
// 0/1件のときは false を返し、呼び出し側の既存の自動選択ループにフォールバックさせる。
// firstAction は今回1体分（count:1）、remainingAction は残り(count-1)分（無ければ null）。
// 呼び出し側で action の具体的なユニオン枝を保ったまま組み立てて渡す（ジェネリクスにすると
// EffectAction 全体のunionに対する交差型判定でTSエラーになるため、呼び出し側で narrowing する）。
export function tryInteractiveTargetChoice(
    state: GameState,
    owner: PlayerId,
    self: CardInstance | null,
    prompt: string,
    candidates: CardInstance[],
    firstAction: EffectAction,
    remainingAction: EffectAction | null,
    chooserPid?: PlayerId,
): boolean {
    if (!state.interactiveTargets) return false
    if (candidates.length < 2) return false
    // chooserPid 指定時は「選ぶのは chooserPid・効果を解決するのは owner」に分ける
    // （PendingChoice.actorPid。【暴風】＝相手が相手自身のスピリットを選んで疲労させる）
    const chooser = chooserPid ?? owner
    requestChoice(
        state,
        chooser,
        prompt,
        candidates.map((s) => s.instanceId),
        false,
        firstAction,
        self,
    )
    if (state.pendingChoice && chooser !== owner) state.pendingChoice.actorPid = owner
    if (remainingAction && state.pendingChoice) {
        pushSameEffectContinuation(state, [{
            kind: "action",
            selfInstanceId: self ? self.instanceId : null,
            action: remainingAction,
            actorPid: owner,
        }])
    }
    return true
}

// tryInteractiveTargetChoice のカード版：interactiveTargets有効時、count等で複数回に分けて
// 処理するカード選択アクション（discardOpponent/recoverSpiritFromTrash）の選択を
// requestCardChoice に委ねる共通ヘルパー。candidates(インデックス配列)が2件以上のときだけ
// pendingChoice を立てて true を返す（呼び出し側はそのまま return する）。
// 0/1件のときは false を返し、呼び出し側の既存の自動選択にフォールバックさせる。
export function tryInteractiveCardChoice(
    state: GameState,
    pid: PlayerId,
    self: CardInstance | null,
    prompt: string,
    cardZone: "hand" | "trash" | "tegamoto" | "reveal",
    cardIndices: number[],
    firstAction: EffectAction,
    remainingAction: EffectAction | null,
): boolean {
    if (!state.interactiveTargets) return false
    if (cardIndices.length < 2) return false
    requestCardChoice(state, pid, prompt, cardZone, cardIndices, false, firstAction, self)
    if (remainingAction && state.pendingChoice) {
        pushSameEffectContinuation(state, [{
            kind: "action",
            selfInstanceId: self ? self.instanceId : null,
            actorPid: pid,
            action: remainingAction,
        }])
    }
    return true
}

// grantKeyword 共通の対象選択：自分のスピリットのみが対象（targetInstanceId は自分側のみ有効）。
// 対象指定があれば自分フィールドから検索、なければバトル中の自分スピリット優先、
// いなければ自分フィールドの先頭スピリット
export function pickOwnKeywordTarget(
    state: GameState,
    owner: PlayerId,
    targetInstanceId?: string,
): CardInstance | null {
    // アルティメットも対象に取れる（コストを変える効果がアルティメットに当たることは今まで無かったので
    // スピリットだけ探していた。対象指定時しか当たらないので既存の自動選択の順は変わらない）
    const mine = [...state.players[owner].field.spirits, ...state.players[owner].field.ultimates]
    if (targetInstanceId) {
        return mine.find((s) => s.instanceId === targetInstanceId) ?? null
    }
    let target: CardInstance | null = null
    if (state.battle) {
        target =
            mine.find(
                (s) =>
                    s.instanceId === state.battle?.attackerInstanceId ||
                    s.instanceId === state.battle?.blockerInstanceId,
            ) ?? null
    }
    if (!target) target = mine[0] ?? null
    return target
}

// 確認文の最後の動詞とボタンの文字の対応（#2185）。文とボタンを別々に作る呼び出しでずれたら、
// テスト実行時（BS_DEBUG_CHECKS=1）に落とす。本番では確かめない
const CONFIRM_VERBS: [string, string][] = [
    ["発動し", "発動する"],
    ["発揮し", "発動する"],
    ["召喚し", "召喚する"],
    ["配置し", "配置する"],
    ["アタックし", "アタックする"],
    ["ドローし", "ドローする"],
    ["オープンし", "オープンする"],
    ["破棄し", "破棄する"],
    ["破壊し", "破壊する"],
    ["置き", "置く"],
    ["戻し", "戻す"],
    ["支払い", "支払う"],
]

function checkConfirmVerb(prompt: string, accept: string): void {
    if (process.env.BS_DEBUG_CHECKS !== "1") return
    // 末尾の補足（バーストの「（コストNを支払います）」等）を外して、最後の「〜ますか？」を見る
    const core = prompt.replace(/（[^（）]*）$/, "")
    const hit = CONFIRM_VERBS.find(([stem]) => core.endsWith(`${stem}ますか？`))
    if (!hit || hit[1] !== accept) {
        throw new Error(`確認文とボタンの動詞が合っていない: 「${prompt}」のボタンが「${accept}」${hit ? `（「${hit[1]}」のはず）` : "（対応表に無い確認文）"}`)
    }
}

// 「〜できる」（EffectDef.triggered.optional）の発動確認。
// 選択肢は「発動する」1つだけで、スキップ（選ばない）＝発動しない。
// confirm:true により、選んだラベルは chosenOption として action に渡らない
// （渡すと grantColorChoice / grantFamilyChoiceAll のように選択肢を解釈するアクションが誤動作する）
export function requestActivationConfirm(
    state: GameState,
    pid: PlayerId,
    prompt: string,
    action: EffectAction,
    self: CardInstance | null,
    // 断ったときに「ターンに1回」の消費を戻す対象（oncePerTurn を持つ triggered / fieldEvent。2026-09-16）
    revertTriggered?: { instanceId: string; effectId: string },
    // 承認後の解決に渡す対象と発生源（確認を挟むと失われるため。BS13-053 モクバオー）
    carry?: { targetInstanceId?: string | undefined; sourceColors?: Color[] | undefined; sourceType?: CardType | undefined; sourceCardId?: string | undefined; sourceInstanceId?: string | undefined; paidWithSoulCore?: true | undefined; soulCoreAtLeave?: true | undefined; treatOwnLifeAs?: number | undefined; burstTrackId?: string | undefined; fromGrandwalkerSkill?: string | undefined; chooserPid?: PlayerId | undefined; declineAction?: EffectAction | undefined },
    // 断るボタンの文字は、画面がこの動詞の打ち消しにする（declineLabel.ts）
    accept = "発動する",
): void {
    checkConfirmVerb(prompt, accept)
    // 発生源が分からない呼び出し（マジック・バースト）は名前を出せないので従来どおり確認する
    if (self && carry?.declineAction === undefined && skipUnpayablePay(state, pid, self, revertTriggered ? { ...action, onceRevert: revertTriggered } as EffectAction : action, getCard(self.cardId).name)) return
    suspend(state, {
        pid: carry?.chooserPid ?? pid,
        ...(carry?.chooserPid !== undefined && carry.chooserPid !== pid ? { actorPid: pid } : {}),
        kind: "option",
        prompt,
        candidates: [],
        options: [accept],
        optional: true,
        confirm: true,
        action: markPays(action, { confirmed: true, ...(revertTriggered ? { onceRevert: revertTriggered } : {}) }),
        ...(carry?.declineAction !== undefined ? { declineAction: carry.declineAction } : {}),
        selfInstanceId: self ? self.instanceId : null,
        ...(revertTriggered ? { revertTriggered } : {}),
        ...(carry?.targetInstanceId !== undefined ? { confirmTargetInstanceId: carry.targetInstanceId } : {}),
        ...(carry?.sourceColors !== undefined || carry?.sourceType !== undefined || carry?.sourceInstanceId !== undefined || carry?.paidWithSoulCore === true || carry?.soulCoreAtLeave === true || carry?.treatOwnLifeAs !== undefined || carry?.burstTrackId !== undefined || carry?.fromGrandwalkerSkill !== undefined
            ? { effectSource: { ...(carry.sourceType !== undefined ? { type: carry.sourceType } : {}), ...(carry.sourceColors !== undefined ? { colors: carry.sourceColors } : {}), ...(carry.sourceInstanceId !== undefined ? { instanceId: carry.sourceInstanceId } : {}), ...(carry.paidWithSoulCore === true ? { paidWithSoulCore: true as const } : {}), ...(carry.soulCoreAtLeave === true ? { soulCoreAtLeave: true as const } : {}), ...(carry.treatOwnLifeAs !== undefined ? { treatOwnLifeAs: carry.treatOwnLifeAs } : {}), ...(carry.burstTrackId !== undefined ? { burstTrackId: carry.burstTrackId } : {}), ...(carry.fromGrandwalkerSkill !== undefined ? { fromGrandwalkerSkill: carry.fromGrandwalkerSkill } : {}) } }
            : {}),
        // 発生源のカード：持ち回りが無ければ self。suspend が外側の効果のカードで埋めると、承認後の解決で self を発生源と見なせなくなる
        ...(carry?.sourceCardId !== undefined ? { sourceCardId: carry.sourceCardId } : self ? { sourceCardId: self.cardId } : {}),
    })
}

// 選択を要するアクションの共通ヘルパー。候補が0件なら不発、1件なら即座に解決、
// 2件以上なら state.pendingChoice を立てて GameAction "resolveChoice" を待つ
export function requestChoice(
    state: GameState,
    pid: PlayerId,
    prompt: string,
    candidates: string[],
    optional: boolean,
    action: EffectAction,
    self: CardInstance | null,
    kind: "target" | "option" = "target",
    options?: string[],
    // 選ぶのが効果の持ち主ではない場合の選択者（「**相手は**〜する」。BS07ブリシンガメンの首飾り）。
    // 解決自体は発生源の持ち主の効果として行うため、actorPid に owner を残す（tryInteractiveTargetChoice と同じ形）
    chooserPid?: PlayerId,
    // kind:"option" 限定：選択肢を −／＋ の増減表示で出す（BS10-103グロウイングソード）
    stepper?: true,
    // 選択待ちに追加で載せる表示用メタデータ（leadOptions・coreSpread の進捗表示など）
    extra?: Partial<PendingChoice>,
): void {
    if (kind === "option") {
        // 選択肢固定式：意図的な選択を必要とするため候補が1件でも自動選択しない。
        // kind:"target" と同じく chooserPid で「選ぶのは相手／解決は発生源の持ち主」を表せる
        // （doResolveChoice が actorPid を見て resolveAction の owner を決めるので、
        //   装甲・効果耐性の判定が発生源基準のまま保たれる。BS02-094 ブラッディレイン）
        suspend(state, {
            pid: chooserPid ?? pid,
            kind: "option",
            prompt,
            candidates: [],
            options: options ?? [],
            optional,
            action,
            selfInstanceId: self ? self.instanceId : null,
            ...(stepper === true ? { stepper: true as const } : {}),
            ...(extra ?? {}),
            ...(chooserPid !== undefined && chooserPid !== pid ? { actorPid: pid } : {}),
        })
        return
    }
    // 安全網：場の待機中のカードで対象にできないものは候補から落とす（手札・トラッシュの id は場にいないのでそのまま通る）
    const onField = (id: string): CardInstance | undefined =>
        [state.players.p1, state.players.p2].flatMap((p) => [...battlers(p), ...nexusInstances(p)]).find((c) => c.instanceId === id)
    candidates = candidates.filter((id) => canBeTargeted(state, onField(id)))
    if (candidates.length === 0) {
        log(state, `${state.currentEffectSource?.cardId !== undefined ? getCard(state.currentEffectSource.cardId).name : self ? getCard(self.cardId).name : "効果"}：対象がいなかった。`)
        return
    }
    const only = candidates[0]
    if (candidates.length === 1 && only !== undefined) {
        resolveAction(state, pid, self, action, only, undefined, undefined, undefined, undefined, state.currentEffectSource?.cardId)
        return
    }
    suspend(state, {
        pid: chooserPid ?? pid,
        kind: "target",
        prompt,
        candidates,
        optional,
        action,
        selfInstanceId: self ? self.instanceId : null,
        ...(extra ?? {}),
        ...(chooserPid !== undefined && chooserPid !== pid ? { actorPid: pid } : {}),
    })
}

// 「N体まで／Nつまで」（0〜N の好きな数を選べる）用の選択発行。requestChoice と違い、
// 候補が1件でも自動解決しない（0個で終える選択肢を必ず残す）。optional:true 固定で、
// スキップ時は choice.ts が「選ばなかった」ログだけ出して終わる（resolveOnSkip を立てないので
// 残りは処理されない＝ 2026-09-28 決定の「スキップしたらそこで終える」）。
// 呼び出し側（各ハンドラ）が1体処理するたびに count-1 で呼び直す形（再開スタックには積まない）
export function requestUpToChoice(
    state: GameState,
    pid: PlayerId,
    prompt: string,
    candidates: string[],
    action: EffectAction,
    self: CardInstance | null,
    chooserPid?: PlayerId,
): void {
    if (candidates.length === 0) {
        log(state, `${state.currentEffectSource?.cardId !== undefined ? getCard(state.currentEffectSource.cardId).name : self ? getCard(self.cardId).name : "効果"}：対象がいなかった。`)
        return
    }
    suspend(state, {
        pid: chooserPid ?? pid,
        kind: "target",
        prompt,
        candidates,
        optional: true,
        action,
        selfInstanceId: self ? self.instanceId : null,
        ...(chooserPid !== undefined && chooserPid !== pid ? { actorPid: pid } : {}),
    })
}

// requestChoice の kind:"card" 版：自分の手札／トラッシュのカードから選ばせる共通ヘルパー。
// 候補が0件なら不発、1件なら即座に resolveAction（chosenCardIndex渡し）で解決、
// 2件以上なら state.pendingChoice(kind:"card") を立てて GameAction "resolveChoice"（cardIndex）を待つ。
// pid＝選択するプレイヤー＝ゾーンの持ち主（cardOwner）。discardOpponentのように選択者が
// 効果の使用者と異なる場合は、呼び出し側が pid にその選択者を渡す（resolveAction の owner
// 引数と食い違うため、対象特定は action 側に埋め込んで持ち回ること。discardOpponent の
// forcedTargetPid を参照）
export function requestCardChoice(
    state: GameState,
    pid: PlayerId,
    prompt: string,
    cardZone: "hand" | "trash" | "tegamoto" | "reveal",
    cardIndices: number[],
    optional: boolean,
    action: EffectAction,
    self: CardInstance | null,
    // 候補が1枚でも自動解決せず必ず選択を出す。「〜できる」（任意発動）の効果で、
    // 候補が1枚しかないときも「やらない」を選べるようにするために使う（BS05トランスマイグレーション）
    alwaysAsk = false,
    // スキップされたときも action を（cardIndex なしで）解決する。選び終わってから
    // 後処理がある効果で使う（PendingChoice.resolveOnSkip。BS08堕天使ミカファール）
    resolveOnSkip = false,
    // 選ぶのが効果の持ち主ではない場合の選択者（requestChoice の chooserPid と同じ考え方）。
    // 「相手の効果から自分を守るために、**守る側が自分の手札を捨てる**」（BS08竜騎集う円卓Lv2）のように、
    // 選択者・ゾーンの持ち主と、効果の実行者が別人になる場合に使う。
    // 解決自体は元の実行者（pid）の効果として続けるため actorPid に pid を残す
    chooserPid?: PlayerId,
): void {
    if (cardIndices.length === 0) {
        log(state, `${state.currentEffectSource?.cardId !== undefined ? getCard(state.currentEffectSource.cardId).name : self ? getCard(self.cardId).name : "効果"}：対象がいなかった。`)
        return
    }
    const only = cardIndices[0]
    // chooserPid があるときは「選ばない」も意味を持つ選択なので、候補1枚でも自動解決しない
    if (!alwaysAsk && chooserPid === undefined && cardIndices.length === 1 && only !== undefined) {
        resolveAction(state, pid, self, action, undefined, undefined, undefined, undefined, only, state.currentEffectSource?.cardId)
        return
    }
    suspend(state, {
        pid: chooserPid ?? pid,
        kind: "card",
        prompt,
        candidates: [],
        cardZone,
        cardOwner: chooserPid ?? pid,
        cardIndices,
        optional,
        ...(resolveOnSkip ? { resolveOnSkip: true as const } : {}),
        action,
        selfInstanceId: self ? self.instanceId : null,
        ...(chooserPid !== undefined && chooserPid !== pid ? { actorPid: pid } : {}),
    })
}
