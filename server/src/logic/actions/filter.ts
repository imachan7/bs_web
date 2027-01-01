// TargetFilter の解決（直交化 第2段階まで完了）。
//
// 背景: 対象選択の絞り込み軸（色・系統・コスト・レベル・キーワード・バニラ・BP）は、
// 従来アクションごとに個別フィールドとして後付けされてきた（BS01〜BS04 で計28個）。
// 第1段階でこのモジュールが「旧フィールド → ResolvedTargetFilter」の畳み込みを引き受けて
// 経路を新形式へ一本化し、**第2段階（2026-07-30）で cards.json のデータを filter へ移行**して
// 旧フィールドと互換層（legacyToSpec）を削除した（40箇所・35枚。旧→新は同一経路を通るため
// キー付け替えは構成上ふるまいを変えない。移行スクリプトが旧ファイルから期待値を再構成して
// 全箇所を deep-equal で突き合わせ済み）。
//
// 旧フィールドの再発は scripts/validate-cards.ts が検査する（型に無いキーは JSON では
// 無言で無視されてしまうため、データ側の検査が必要）。
import { referencedNexuses } from "../../../../shared/rules/grandwalker"
import type { ResolvedTargetFilter, TargetFilter } from "../../type"
import type { EffectAttempt, Pierce, PierceGrantCategory } from "../../../../shared/rules"
import { combinePierce, effectiveBp, grantedPierceFor, heavyArmorColorsOf, iceWallColorsOf, instAllCosts, instColors, matchesFamilyFilter, matchesTarget, battlers, maxCostAsSelfLimit } from "../../../../shared/rules"
import { currentLevel, findInstanceAnywhere, getCard } from "../GameState"
import type { ActionCtx } from "./types"
import type { ExhaustCause } from "../exhaustGate"
import type { CoreRemovalCause } from "../coreRemoval"
import { countEffectCounter } from "../EffectModules"
import { grantedTargetKinds } from "../targetKindsGrant"
import { lastDestroyedFamiliesOf, lastMovedOf, lastTargetsOf } from "../record"

// 耐性判定（EffectModules.resistanceAgainst / isResisted）へ渡す「何をしようとしているか」を
// ActionCtx から組み立てる。**発生源の色と種別を渡し忘れると装甲やマジック耐性が無言で効かなくなる**ため、
// ハンドラ側で毎回オブジェクトリテラルを書かずにこれを通すこと。
//
// scope は呼び出し側が決める:
//   "targeted" = 1体を選んで作用する（「相手の効果の対象にならない」が効く）
//   "area"     = 条件に合うものすべてに作用する（同上は効かない）
export function attemptOf(
    ctx: ActionCtx,
    op: EffectAttempt["op"],
    scope: EffectAttempt["scope"],
    extra?: { pierce?: Pierce },
): EffectAttempt {
    return {
        op,
        scope,
        actorPid: ctx.owner,
        ...(ctx.srcType !== undefined ? { sourceType: ctx.srcType } : {}),
        ...(ctx.srcColors !== undefined ? { sourceColors: ctx.srcColors } : {}),
        ...(extra?.pierce !== undefined ? { pierce: extra.pierce } : {}),
    }
}

// 継続効果（pierceGrant・WSB-9）で付与された貫通をアクションの pierce と合算する。
// 疲労・重疲労・手札戻しの各ハンドラがここを1か所で読む
export function effectivePierceFor(
    ctx: ActionCtx,
    category: PierceGrantCategory,
    actionPierce: Pierce | null | undefined,
): Pierce | undefined {
    const src = ctx.state.currentEffectSource
    const granted = grantedPierceFor(ctx.state, ctx.owner, category, {
        instanceId: ctx.srcInstanceId ?? ctx.self?.instanceId ?? src?.instanceId,
        burst: src?.burst,
        usedVia: src?.usedVia,
    })
    return combinePierce(actionPierce ?? undefined, granted)
}

// 疲労・コア除去の入口へ渡す原因を ActionCtx から組み立てる（#1641）。
// 発生源の色・種別・個体は ctx が持つものをそのまま運び、currentEffectSource から補完しない。
// scope は attemptOf と同じく呼び出し側が決める
export function exhaustCauseOf(
    ctx: ActionCtx,
    scope: "targeted" | "area",
    extra?: {
        bofu?: { pid: import("../../type").PlayerId; instanceId: string | undefined }
        // 【暴風】のように実行者・発生源種別が ctx と違う経路だけ上書きする
        actorPid?: import("../../type").PlayerId
        sourceType?: import("../../type").CardType
        pierce?: Pierce | null
    },
): ExhaustCause {
    return {
        kind: "effect",
        source: {
            actorPid: extra?.actorPid ?? ctx.owner,
            sourceType: extra?.sourceType ?? ctx.srcType,
            sourceColors: ctx.srcColors,
            sourceInstanceId: ctx.srcInstanceId,
            sourceCardId: ctx.sourceCardId,
            extraSourceTypes: ctx.srcExtraTypes,
            scope,
            pierce: extra?.pierce ?? null,
        },
        ...(extra?.bofu !== undefined ? { bofu: extra.bofu } : {}),
    }
}

export function coreCauseOf(ctx: ActionCtx, scope: "targeted" | "area", extra?: { pierce?: Pierce }): CoreRemovalCause {
    return {
        kind: "effect",
        actorPid: ctx.owner,
        sourceType: ctx.srcType,
        sourceColors: ctx.srcColors,
        sourceInstanceId: ctx.srcInstanceId,
        sourceCardId: ctx.sourceCardId,
        extraSourceTypes: ctx.srcExtraTypes,
        scope,
        ...(extra?.pierce !== undefined ? { pierce: extra.pierce } : {}),
        ...(ctx.suppressVanishedOwnEffects === true ? { suppressVanishedOwnEffects: true as const } : {}),
    }
}

// normalizeFilter に渡せるアクションの形。filter を持つアクションはすべてこれを満たす。
// uTriggerHit：段4 で印を付けた Uトリガーのヒット効果の action（BS29-002-2。targetKindsGrant の uTriggerHitOnly が読む）
// kidoBurst：【起導】で発動したバースト効果の action（BS38-005。targetKindsGrant の kidoBurstOnly が読む）
export interface FilterCarrier {
    filter?: TargetFilter
    uTriggerHit?: true
    kidoBurst?: true
}

// self 相対のBP指定が必要なのに self が不在だったことを表す。
// 呼び出し側は「対象がいなかった」ログを出して no-op にする（旧実装の挙動をそのまま維持）
export const SELF_REQUIRED = Symbol("selfRequired")

// action.filter を ResolvedTargetFilter へ解決する。
// self 相対のBP指定（"selfBp"）はここで数値へ解決するため、
// matchesTarget はインスタンス単位の純粋な述語でいられる
export function normalizeFilter(
    ctx: ActionCtx,
    action: FilterCarrier,
): ResolvedTargetFilter | typeof SELF_REQUIRED {
    const spec: TargetFilter = action.filter ?? {}
    // exactOptionalPropertyTypes 対応：BP系は下で条件付きに代入するため、いったん除いて展開する
    // バトル敗者参照の軸も、ここで既存の color / family 軸へ畳んでから matchesTarget に渡す
    const { maxBp, minBp, exactBp, excludeBattleLoser, onlyBattleLoser, sameColorAsBattleLoser, sameFamilyAsBattleLoser, sameFamilyAsDestroyed, sameFamilyAsLastDestroyed, sameFamilyAsHitCard, sameLevelAsBattleLoser, sameLevelAsSource, sameBpAsBattleLoser, lowerBpThanBattleLoser, sameCostAsEventTarget, maxCostAsEventTarget, sameCostAsLastTarget, sameNameAsLastTarget, maxBpOfPaidDestination, maxCostOfPaidSource, paidDestination, maxBpOfInstance, sameCostAsLast, sameCostAsAnyLast, maxCostAsLast, maxLv1BpOfLast, sameFamilyAsLast, maxCostAsOpenedTotal, maxCostAsBurstEvent, sameCostAsSelf, costNotSameAsSelf, costSameAsOwn, maxCostAsSelf, maxCostAsSelfIgnoringBraves, lowerCostThanSelf, maxCostLastMagic, maxLv1BpOfSelf, maxLv1BpOfLastTarget, maxBpAsLastTarget, sameIceWallColorAs, sameHeavyArmorColorAs, sameColorAsSelf, maxBpPerOwn, maxBpPer, maxCostPer, maxCoresPer, maxCostPerOwn, ...rest } = spec
    const resolved: ResolvedTargetFilter = { ...rest }

    // ソウルコアの置き先／移し元への参照は pay が束縛してから解決する。束縛されずに来たものは対象なし
    if (maxBpOfPaidDestination || maxCostOfPaidSource || paidDestination) return SELF_REQUIRED

    // 直前のバトルで「BPを比べ相手のスピリットだけを破壊した」ときの、破壊された側の色／系統。
    // 記録が空（バトル外での発動など）なら対象なしにしたいので、一致しえない値を入れて空振りさせる
    if (sameColorAsBattleLoser) {
        const colors = ctx.state.lastBattleDestroyedColors
        if (colors.length === 0) return SELF_REQUIRED
        // 多色の敗者は現データに存在しないため先頭色で判定する（色軸は単一色のみ受ける）
        resolved.color = colors[0]!
    }
    if (excludeBattleLoser && ctx.state.lastBattleDestroyedInstanceId !== undefined) resolved.excludeInstanceId = ctx.state.lastBattleDestroyedInstanceId
    if (onlyBattleLoser) {
        if (ctx.state.lastBattleDestroyedInstanceId === undefined) return SELF_REQUIRED
        resolved.onlyInstanceId = ctx.state.lastBattleDestroyedInstanceId
    }
    if (sameFamilyAsBattleLoser) {
        const families = ctx.state.lastBattleDestroyedFamilies
        if (families.length === 0) return SELF_REQUIRED
        resolved.family = families // 配列＝いずれかの系統でOR
    }
    // sameFamilyAsHitCard は uTrigger の withUTriggerHits が family 軸へ解決済みのはず。
    // ここに残っているのは Uトリガーの外で書かれた誤用なので、対象なしにして空振りさせる（BS30-053-3）
    if (sameFamilyAsLastDestroyed) {
        const families = lastDestroyedFamiliesOf(ctx.state)
        if (families.length === 0) return SELF_REQUIRED
        resolved.family = families
    }
    if (sameFamilyAsHitCard) return SELF_REQUIRED
    if (sameFamilyAsDestroyed) {
        // 同時破壊の列の途中は、同時に破壊された相手のスピリット全員の系統（両者のスピリットが同時に破壊されると、直近の記録は片方のぶんしか持たない）
        const families = ctx.state.destroyGroup?.familiesByPid[ctx.owner === "p1" ? "p2" : "p1"] ?? ctx.state.lastOpponentSpiritDestroyedFamilies
        if (families.length === 0) return SELF_REQUIRED
        resolved.family = families
    }
    if (sameLevelAsBattleLoser) {
        const level = ctx.state.lastBattleDestroyedLevel
        if (level === 0) return SELF_REQUIRED
        resolved.level = [level]
    }
    if (sameLevelAsSource) {
        const src = ctx.self
        const onField = src !== null && (battlers(ctx.state.players.p1).includes(src) || battlers(ctx.state.players.p2).includes(src))
        if (!onField) return SELF_REQUIRED
        resolved.level = [currentLevel(src).level]
    }
    // 直前のバトルで破壊された側と同じ実効BP（BS03熾烈極める最前線Lv2）。
    // 記録が0（バトル外での発動など）なら対象なしにする
    if (sameBpAsBattleLoser) {
        const bp = ctx.state.lastBattleDestroyedBp
        if (bp === 0) return SELF_REQUIRED
        resolved.exactBp = bp
    }
    // 直前のバトルで破壊された側より実効BPが低い（BS10-X04月光龍ストライク・ジークヴルム Lv2）。
    // 「未満」はmaxBp軸に無いため、-1して「以下」で表す（BPは常に1000刻みの整数）
    if (lowerBpThanBattleLoser) {
        const bp = ctx.state.lastBattleDestroyedBp
        if (bp === 0) return SELF_REQUIRED
        resolved.maxBp = bp - 1
    }
    // イベント対象として渡ってきたブロッカー（ctx.targetInstanceId）と同じコスト
    // （BS06計画された場外乱闘Lv2：ブロックしたスピリットと同じコストの、他の相手のスピリット）
    // イベント対象と同じコスト。何が「イベント対象」かは誘発で変わる
    // （onBlocked＝ブロッカー／onBlock＝アタックしている相手）
    if (sameCostAsEventTarget) {
        const target = ctx.targetInstanceId ? findInstanceAnywhere(ctx.state, ctx.targetInstanceId) : undefined
        if (!target) return SELF_REQUIRED
        const cost = getCard(target.cardId).cost
        resolved.cost = { min: cost, max: cost }
    }
    if (maxCostAsEventTarget) {
        const target = ctx.targetInstanceId ? findInstanceAnywhere(ctx.state, ctx.targetInstanceId) : undefined
        if (!target) return SELF_REQUIRED
        // 合体スピリットはブレイヴ込みの合計コストで見る（BS43-RV025。maxCostAsSelf と同じ）
        resolved.cost = { ...resolved.cost, max: Math.max(...instAllCosts(target)) }
    }

    if (sameCostAsLast) {
        const first = lastMovedOf(ctx.state)[0]
        if (first === undefined) return SELF_REQUIRED
        const cost = getCard(first).cost
        resolved.cost = { min: cost, max: cost }
    }

    if (sameCostAsAnyLast) {
        const moved = lastMovedOf(ctx.state)
        if (moved.length === 0) return SELF_REQUIRED
        resolved.cost = { in: [...new Set(moved.map((id) => getCard(id).cost))] }
    }

    // オープンしたカードのコスト合計以下（BS36-047）は ownKeywordResolved の発火時に
    // bindEventAction が cost.max へ束縛する。束縛されずに来たものは対象なし
    if (maxCostAsOpenedTotal) return SELF_REQUIRED

    // 発動したバーストのカードのコスト以下（BS38-044-2。F17）は ownBurstActivated の発火時に
    // bindEventAction が cost.max へ束縛する。束縛されずに来たものは対象なし
    if (maxCostAsBurstEvent) return SELF_REQUIRED

    if (maxCostAsLast) {
        const first = lastMovedOf(ctx.state)[0]
        if (first === undefined) return SELF_REQUIRED
        resolved.cost = { ...resolved.cost, max: getCard(first).cost }
    }

    if (maxLv1BpOfLast) {
        const first = lastMovedOf(ctx.state)[0]
        const lv1 = first !== undefined ? getCard(first).levels.find((l) => l.level === 1) : undefined
        if (!lv1) return SELF_REQUIRED
        resolved.maxBp = lv1.bp
    }

    if (sameFamilyAsLast) {
        const first = lastMovedOf(ctx.state)[0]
        const families = first !== undefined ? getCard(first).family : []
        if (families.length === 0) return SELF_REQUIRED
        resolved.family = families
    }

    if (costSameAsOwn !== undefined) {
        const costs = ctx.state.players[ctx.owner].field.spirits
            .filter((s) => matchesFamilyFilter(ctx.state, ctx.owner, s, costSameAsOwn))
            .flatMap((s) => instAllCosts(s))
        if (costs.length === 0) return SELF_REQUIRED
        resolved.cost = { in: [...new Set(costs)] }
    }

    // self と同じコスト（BS09-060緑翼の大樹：召喚された【暴風】持ちと同じコストの相手）。
    // fieldEvent では self にイベント対象（召喚されたスピリット）が入る
    if (sameCostAsSelf) {
        if (!ctx.self) return SELF_REQUIRED
        const cost = getCard(ctx.self.cardId).cost
        resolved.cost = { min: cost, max: cost }
    }

    // self と同じコストでないもの（sameCostAsSelf の否定。BS31-060-1）。
    // アクションの filter に書かれても無言で素通りしないよう、ここでも解決する
    if (costNotSameAsSelf) {
        if (!ctx.self) return SELF_REQUIRED
        resolved.cost = { ...resolved.cost, notIn: [...(resolved.cost?.notIn ?? []), ...instAllCosts(ctx.self)] }
    }

    // self と同じかそれ以下のコスト（sameCostAsSelfの以下版。BS10-X06天蠍神騎スコル・スピア＝
    // 「このスピリットのコスト以下の相手」）
    if (maxCostAsSelf) {
        if (!ctx.self) return SELF_REQUIRED
        // 合体スピリットはブレイヴ込みの合計コストで見る（BS23-052 Q4576。lowerCostThanSelf と同じ）
        resolved.cost = { max: maxCostAsSelfLimit(ctx.self, maxCostAsSelf) }
    }

    // ブレイヴのコストを無視して self のコスト以下（CB02-052-2。決まったこと：自分側は合体ブレイヴ込みの今のコスト、相手側のみブレイヴコスト無視）
    if (maxCostAsSelfIgnoringBraves) {
        if (!ctx.self) return SELF_REQUIRED
        resolved.costIgnoringBraves = { max: Math.max(...instAllCosts(ctx.self)) }
    }

    // self のコストより低い（同じコストは含まない。BS20-061近衛機メッセンジャー【合体時】）。
    // 合体スピリットは instAllCosts でブレイヴ込みのコスト（ホスト＋ブレイヴ）を見る
    if (lowerCostThanSelf) {
        if (!ctx.self) return SELF_REQUIRED
        resolved.cost = { max: Math.max(...instAllCosts(ctx.self)) - 1 }
    }

    if (maxCostLastMagic) {
        const used = ctx.state.lastMagicUsed
        if (!used) return SELF_REQUIRED
        resolved.cost = { max: getCard(used.cardId).cost }
    }

    // self が持つ【氷壁】と同じ色（複数色ならOR。BS16-036氷聖女ジャンヌダルク【合体時】：
    // 「そのスピリットが持つ【氷壁】と同じ色の相手のスピリット」）。fieldEventではselfにイベント対象（アタックしたスピリット）が入る
    if (sameIceWallColorAs) {
        if (!ctx.self) return SELF_REQUIRED
        const colors = iceWallColorsOf(ctx.state, ctx.owner, ctx.self)
        if (colors.length === 0) return SELF_REQUIRED
        resolved.colorAny = colors
    }
    if (sameHeavyArmorColorAs) {
        if (!ctx.self) return SELF_REQUIRED
        const colors = heavyArmorColorsOf(ctx.self, ctx.state)
        if (colors.length === 0) return SELF_REQUIRED
        resolved.colorAny = colors
    }

    if (sameColorAsSelf) {
        if (!ctx.self) return SELF_REQUIRED
        resolved.colorAny = instColors(ctx.self)
    }

    // self のカードのLv1BP以下（実効BPでなく印刷値。fieldEventではselfにイベント対象＝召喚された
    // スピリットが入る＝sameCostAsSelfと同じ理由。BS10-080炎の結晶石Lv2＝「そのスピリットのLv1BP以下の相手」）
    if (maxLv1BpOfSelf) {
        if (!ctx.self) return SELF_REQUIRED
        const lv1 = getCard(ctx.self.cardId).levels.find((l) => l.level === 1)
        if (!lv1) return SELF_REQUIRED
        resolved.maxBp = lv1.bp
    }

    if (sameCostAsLastTarget) {
        const last = findInstanceAnywhere(ctx.state, lastTargetsOf(ctx.state)[0] ?? "")
        if (!last) return SELF_REQUIRED
        const cost = getCard(last.cardId).cost
        resolved.cost = { min: cost, max: cost }
    }

    if (sameNameAsLastTarget) {
        const last = findInstanceAnywhere(ctx.state, lastTargetsOf(ctx.state)[0] ?? "")
        if (!last) return SELF_REQUIRED
        resolved.nameIs = getCard(last.cardId).name
    }

    if (maxLv1BpOfLastTarget) {
        const last = ctx.state.players[ctx.owner].field.spirits.find((s) => s.instanceId === lastTargetsOf(ctx.state)[0])
        const lv1 = last ? getCard(last.cardId).levels.find((l) => l.level === 1) : undefined
        if (!lv1) return SELF_REQUIRED
        resolved.maxBp = lv1.bp
    }

    // self の実効BP。発生源が場にいない文脈（マジック等）では self が null になりうる
    const selfBp = ctx.self ? effectiveBp(ctx.state, ctx.owner, ctx.self) : undefined

    if (maxBp === "selfBp") {
        if (selfBp === undefined) return SELF_REQUIRED
        resolved.maxBp = selfBp
    } else if (maxBp === "subjectBp") {
        // イベント主体（アタックしたスピリット等）の実効BP以下（BS20-X03）。fieldEvent の解決では
        // ctx.self にイベント主体が入るため、ここで解決時点の実効BPを引く。主体が居ない文脈では対象なし
        if (selfBp === undefined) return SELF_REQUIRED
        resolved.maxBp = selfBp
    } else if (maxBp !== undefined) {
        resolved.maxBp = maxBp
    }

    if (maxBpAsLastTarget) {
        const lastId = lastTargetsOf(ctx.state)[0]
        let bp: number | undefined
        for (const pid of ["p1", "p2"] as const) {
            const f = ctx.state.players[pid].field
            const inst = [...f.spirits, ...f.ultimates].find((x) => x.instanceId === lastId)
            if (inst) bp = effectiveBp(ctx.state, pid, inst)
        }
        if (bp === undefined) return SELF_REQUIRED
        resolved.maxBp = resolved.maxBp === undefined ? bp : Math.min(resolved.maxBp, bp)
    }

    // ソウルコアを置いた先の実効BP以下（BS32-062-2）。置き先が場を離れていたら対象なし。
    // 解決時点の実効BPで見る（置いたことで上がったレベル・BPも含む）
    if (maxBpOfInstance !== undefined) {
        let bp: number | undefined
        for (const pid of ["p1", "p2"] as const) {
            const f = ctx.state.players[pid].field
            const inst = [...f.spirits, ...f.ultimates, ...f.nexuses].find((x) => x.instanceId === maxBpOfInstance)
            if (inst) bp = effectiveBp(ctx.state, pid, inst)
        }
        if (bp === undefined) return SELF_REQUIRED
        resolved.maxBp = resolved.maxBp === undefined ? bp : Math.min(resolved.maxBp, bp)
    }

    if (maxBpPerOwn && resolved.maxBp !== undefined) {
        const per = maxBpPerOwn.per as unknown as ResolvedTargetFilter
        const n = ctx.state.players[ctx.owner].field.spirits.filter((s) => matchesTarget(ctx.state, ctx.owner, s, per, ctx.self?.instanceId)).length
        resolved.maxBp += maxBpPerOwn.amount * n
    }

    if (maxBpPer && resolved.maxBp !== undefined) {
        resolved.maxBp += maxBpPer.amount * countEffectCounter(ctx.state, ctx.owner, ctx.opp, ctx.self, maxBpPer.counter, ctx.srcType)
    }

    if (maxCostPer) {
        const delta = maxCostPer.amount * countEffectCounter(ctx.state, ctx.owner, ctx.opp, ctx.self, maxCostPer.counter, ctx.srcType)
        if (resolved.cost?.max !== undefined) resolved.cost = { ...resolved.cost, max: resolved.cost.max + delta }
        if (typeof resolved.costIgnoringBraves === "object" && resolved.costIgnoringBraves.max !== undefined) {
            resolved.costIgnoringBraves = { ...resolved.costIgnoringBraves, max: resolved.costIgnoringBraves.max + delta }
        }
    }

    if (maxCoresPer && resolved.maxCores !== undefined) {
        resolved.maxCores += maxCoresPer.amount * countEffectCounter(ctx.state, ctx.owner, ctx.opp, ctx.self, maxCoresPer.counter, ctx.srcType)
    }

    if (maxCostPerOwn && resolved.cost?.max !== undefined) {
        const per = maxCostPerOwn.per as unknown as ResolvedTargetFilter
        const f = ctx.state.players[ctx.owner].field
        // per.kinds にアルティメットを書いたときだけ field.ultimates も数える（BS24-055「自分のアルティメット1体につき」）
        const pool = [...(maxCostPerOwn.includeNexus ? referencedNexuses(ctx.state.players[ctx.owner]) : []), ...f.spirits, ...(per.kinds?.includes("ultimate") ? f.ultimates : [])]
        const n = pool.filter((s) => matchesTarget(ctx.state, ctx.owner, s, per, ctx.self?.instanceId)).length
        resolved.cost = { ...resolved.cost, max: resolved.cost.max + maxCostPerOwn.amount * n }
    }

    if (minBp === "selfBp") {
        if (selfBp === undefined) return SELF_REQUIRED
        resolved.minBp = selfBp
    } else if (minBp !== undefined) {
        resolved.minBp = minBp
    }

    if (exactBp === "selfBp") {
        if (selfBp === undefined) return SELF_REQUIRED
        resolved.exactBp = selfBp
    }

    // 記録から引いた個体の集合（instanceIn）へ解決する軸。自分側の記録は「相手のスピリット」に当たらないので除く
    if (resolved.bofuExhausted !== undefined) {
        const bofuSpec = resolved.bofuExhausted
        delete resolved.bofuExhausted
        let ids = ctx.state.bofuExhaustedThisBattle.filter((r) => r.pid !== ctx.owner)
        if (bofuSpec === "self") {
            ids = ctx.self ? ids.filter((r) => r.bofuSourceInstanceId === ctx.self!.instanceId) : []
        }
        const instanceIds = ids.map((r) => r.instanceId)
        resolved.instanceIn = resolved.instanceIn === undefined
            ? instanceIds
            : resolved.instanceIn.filter((id) => instanceIds.includes(id))
    }
    if (resolved.damagedOwnLife !== undefined) {
        delete resolved.damagedOwnLife
        const ids = new Set(ctx.state.battle?.lifeDamagers ?? [])
        if (ctx.state.burstEventLifeDamagerId !== undefined) ids.add(ctx.state.burstEventLifeDamagerId)
        const instanceIds = [...ids]
        resolved.instanceIn = resolved.instanceIn === undefined
            ? instanceIds
            : resolved.instanceIn.filter((id) => instanceIds.includes(id))
    }
    if (resolved.lastBpBuffTarget !== undefined) {
        delete resolved.lastBpBuffTarget
        const instanceIds = ctx.state.lastBpBuffTargetId !== undefined ? [ctx.state.lastBpBuffTargetId] : []
        resolved.instanceIn = resolved.instanceIn === undefined
            ? instanceIds
            : resolved.instanceIn.filter((id) => instanceIds.includes(id))
    }
    if (resolved.lastTarget !== undefined) {
        delete resolved.lastTarget
        const instanceIds = lastTargetsOf(ctx.state)
        resolved.instanceIn = resolved.instanceIn === undefined
            ? instanceIds
            : resolved.instanceIn.filter((id) => instanceIds.includes(id))
    }
    // 置き換えられずに残った eventTargets（まとまりを渡さない経路から解決された）は、対象なし
    if ((resolved as { eventTargets?: true }).eventTargets !== undefined) {
        delete (resolved as { eventTargets?: true }).eventTargets
        resolved.instanceIn = []
    }
    if (resolved.instanceIn !== undefined && resolved.instanceIn.length === 0) return SELF_REQUIRED
    if (resolved.instanceIds !== undefined && resolved.instanceIds.length === 0) return SELF_REQUIRED

    if (resolved.kinds === undefined) {
        const alsoKinds = grantedTargetKinds(ctx.state, ctx.owner, ctx.self, action.uTriggerHit === true, false, action.kidoBurst === true)
        if (alsoKinds !== undefined) resolved.alsoKinds = alsoKinds
    } else if (action.uTriggerHit === true || (action.kidoBurst === true && resolved.kinds.includes("spirit"))) {
        // Uトリガーのヒット効果（BS29-002-2。Q5104）および【起導】で発動したバースト効果（BS38-005。Q6103）では、
        // kinds が明示されていても相手のアルティメットを選べる（SD27-005 は kinds 明示のとき広げない従来のまま）
        const alsoKinds = grantedTargetKinds(ctx.state, ctx.owner, ctx.self, action.uTriggerHit === true, true, action.kidoBurst === true)
        if (alsoKinds !== undefined) resolved.alsoKinds = alsoKinds
    }
    return resolved
}
