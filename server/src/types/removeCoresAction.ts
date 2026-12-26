// removeCores アクションの型（コアを「取り除く」器。docs/design/CORE_UNIFY_REMOVE.md §3）。
// effectAction.ts のサイズ上限のため切り出した。lifeTriggersByCaller は内部用（lifeDamageReplace の置き換え先。
// ライフ減少の誘発は呼び出し側の settle がアタックとして発火するので、ここでは発火しない。#1886）。
// declareBeforeRedirect＝配分を宣言してから場の分だけ付け替え確認を挟む（Q19433）。spreadPlan/spreadExec は内部用。
// soulChoiceTarget＝[ソウルコア]を含めるかを持ち主に聞いている個体、soulAnswers＝個体ごとの答え（どちらも再入用の内部欄）。
// floorPayTarget/floorPayAnswers は coreFloorByPay の確認の答え（"paid"＝見せるコストの支払い済み）。
// floorPayRevealPick＝見せる手札を選ぶ選択待ち。vanishPayTarget/vanishPayAnswers は vanishSaveByPay（BS24-038）の確認の答え。
// lifeAsEffect は内部用（count:"any" で選んだ自分のライフ置きはコストでなく効果として置く。BS29-X08）。
// kyokaSettled は内部用（【強化】の加算対象でない内部派生）。reserveOnly＝リザーブだけから払う（pay.ts の isReserveToll が外す）。
// spreadRemaining/excludeIds/anyMax/spreadBodiesUsed/spreadPicked は内部用。target:"spread" のとき targets は選べる体数の上限。
// count:"any"＝好きなだけ。to:"life"＝持ち主のライフへ置く。既定は[ソウルコア]を含めない。
// coreRedirect は BS47-033（F47-4）の対象指定し直しの途中経過（内部用）
import type { CardType, Color, EffectCounter, PlayerId, TargetFilter } from "../type"
import type { CoreRemoveRedirectProgress } from "./choice"
import type { PickedTargets, Runtime } from "./effectAction"

export type RemoveCoresAction = ({ type: "removeCores"; picked?: Runtime<PickedTargets>; side?: "opponent" | "own" | "any" | "both"; from: ("spirit" | "nexus" | "field" | "reserve" | "trash" | "life")[]; to?: "reserve" | "trash" | "void" | "life"; target?: "one" | "spread" | "all" | "self" | "event"; targets?: number; filter?: TargetFilter; anyMax?: number; countCounter?: EffectCounter; targetsCounter?: EffectCounter; leaveAtLeast?: number; downTo?: number | "equalize"; chooser?: "owner"; declareBeforeRedirect?: true; spreadPlan?: Runtime<Record<string, number>>; spreadExec?: Runtime<{ id: string; count: number }[]>; spreadRemaining?: Runtime<number>; spreadBodiesUsed?: Runtime<string[]>; spreadPicked?: Runtime<Record<string, number>>; emptiedSoFar?: Runtime<number>; vanishedSoFar?: Runtime<string[]>; movedSoulCoreToTrashSoFar?: Runtime<boolean>; excludeIds?: Runtime<string[]>; reserveOnly?: true; kyokaSettled?: Runtime<true>; soulChoiceTarget?: Runtime<string>; soulAnswers?: Runtime<Record<string, boolean>>; floorPayTarget?: Runtime<string>; floorPayAnswers?: Runtime<Record<string, boolean | "paid">>; floorPayRevealPick?: Runtime<true>; vanishPayTarget?: Runtime<string>; vanishPayAnswers?: Runtime<Record<string, number>>; vanishPaySoulAnswers?: Runtime<Record<string, boolean>>; lifeAsEffect?: Runtime<true>; recordMovedTargets?: true; soulCore?: { exclude: true } | { nonSoulTo: "reserve" | "trash" | "void" }; movedTargetsSoFar?: Runtime<string[]>; tegamotoGuardDecided?: Runtime<true>; lifeGuardCap?: Runtime<number>; lifeTriggersByCaller?: Runtime<true>; taxSource?: Runtime<{ colors: Color[]; type: CardType }>; coreRedirect?: Runtime<CoreRemoveRedirectProgress> } & ({ count: "all"; minCount?: number } | { count: number | "toLowerLevel" | "any"; minCount?: never }))
