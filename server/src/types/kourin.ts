// 《煌臨》の軸（docs/design/KOURIN.md §4.5）。
// 印刷された《煌臨》（kind:"kourin" の soul / onto / filter / window）と、
// その回の重ね方（KourinMode。引数で渡し、state の一時欄に書かない）を分ける。
// 5つの軸（条件・[ソウルコア]・重ねる先・いつ・どこから）は互いに独立で、
// 1つが緩んでもほかは緩まない（§4）。省略時の既定は作らず、全部書いて渡す。
import type { Phase, ResolvedTargetFilter } from "../type"
import type { CardPick } from "./cardPick"
import type { TargetFilter } from "./targetFilter"

// 印刷された[ソウルコア]の払い方。「トラッシュに置くことで」／「ゲームから除外することで」／《超煌臨》の「リザーブ/トラッシュの[ソウルコア]を自分のスピリットに置くことで」
export type KourinSoulPrinted = "trash" | "exclude" | { toOwnSpirit: TargetFilter }

// 印刷された重ねる先の種類。本文「対象の自分のスピリット／アルティメットに手札から重ねる」で決まる。
// 条件（filter）とは別で、「条件を無視」しても広がらない（Q6463）
export type KourinOnto = "spirit" | "ultimate" | "spiritOrUltimate" // スピリットとアルティメットの両方（BSC34-X02-1。両方に重ねられる）

// その回の重ね方。手札から押す《煌臨》も効果による《煌臨》も、全部書いて手順関数へ渡す
export interface KourinMode {
    // どこから重ねるか。手元・トラッシュ・オープンしたカード・バーストは、そう書かれた効果のときだけ（§4.4）
    from: "hand" | "tegamoto" | "trash" | "revealed" | "burst"
    // [ソウルコア]の扱い。asPrinted＝印刷どおり／life＝トラッシュに置くかわりにライフに置く（【煌封印】。
    // 置く時点で持ち主が選ぶので、選んだ結果をここに書く）／keep＝トラッシュに置かずに（動かさない。
    // トラッシュ・除外にあるとできない）／treatAsPlaced＝トラッシュに置いたものとして（動かさない。
    // トラッシュ・除外にあってもできる）。keep と treatAsPlaced は別の値（§4.1）／
    // lifeToVoid＝トラッシュに置くかわりに自分のライフのコア1個をボイドに置く（F1012-16・CB10-048。
    // [ソウルコア]自体は動かさないが、トラッシュに置ける状態でなければ使えない：Q13911）／
    // targetCoreToTrash＝トラッシュに置くかわりに重ねる先スピリットの通常コア1個をトラッシュに置く
    // （F0911-2・CB09-006/010。[ソウルコア]自体は動かさないが、トラッシュに置ける状態でなければ使えない：Q13665・Q13671）
    soul: "asPrinted" | "life" | "keep" | "treatAsPlaced" | "lifeToVoid" | "targetCoreToTrash"
    // 条件の扱い。ignore＝条件を無視（種類・[ソウルコア]・重ねるカードの制限は残る）／
    // replace＝条件そのものを書き換える（もとの条件は残らない。Q22826）
    condition: "asPrinted" | "ignore" | { replace: TargetFilter }
    // いつ。byEffect＝効果で《煌臨》するので、カードに書かれたステップとフラッシュの
    // タイミングを見ない（条件と[ソウルコア]は見る。Q6566・Q6902・Q12121）
    timing: "asPrinted" | "byEffect" | "stepStart"
}

// 通常の手札からの《煌臨》の重ね方（全部印刷どおり）
export const KOURIN_MODE_AS_PRINTED: KourinMode = {
    from: "hand",
    soul: "asPrinted",
    condition: "asPrinted",
    timing: "asPrinted",
}

// 重ねる先の許可（§4.2）。ネクサス・スピリット状態のブレイヴへは、許可が無ければ重ねられない。
// 許可は重ねるカード側（BS41-066）と重ねられる側（BS43-085・BS42-072〜077等）の両方にあり、
// どちらか一方で足りる。効果でスピリットとして扱っているネクサスには、許可があっても
// 重ねられない（Q6597）。判定は shared/rules/kourin.ts の1関数が読む
export type KourinOntoGrant =
    // 重ねるカード側の許可：このカードは、filter に合う自分のネクサスにも重ねられる
    // （BS41-066「コア1個以上の青の自分のネクサスにも」。filter はネクサスへの絞り込み）
    | { onto: "nexus"; filter: TargetFilter }
    // 重ねられる側の許可：このネクサス／スピリット状態のこのブレイヴにも重ねられる。
    // filter は重ねるカードへの絞り込み（BS43-077「黄のカードしか重ねられない」）。
    // 絞り込みが無ければ filter は空で書く（省略しない）。
    // conditionIgnoreWhen は、この個体がその絞り込みに合うとき条件を無視できる形
    // （BS43-085「系統：「武装」なら条件無視」。種類・[ソウルコア]・制限は残る）。
    // phaseTurn / minCores / conditionIgnoreWhen は省略せず、制限が無い形も
    // "any" / 0 / null と書く（書き忘れで無制限にしない。#2007 u08）
    | {
          onto: "self"
          filter: TargetFilter
          phaseTurn: { phase: Phase; turn: "own" | "opponent" | "both" } | "any"
          minCores: number
          conditionIgnoreWhen: TargetFilter | null
          // F0911-10（CB09-040）：カードに書かれたステップ・タイミングのほかに、phaseTurn のこのタイミングでも
          // この個体へ重ねられる（[ソウルコア]・条件は通常どおり。Q13728・Q13729）
          allowTiming?: "main" | "flash"
      }
    // 重ねるカード側の許可：このカードは、自分のリザーブのコア1個以上を自分のフィールドのマジックカード1枚に置くことで、
    // そのカードに《煌臨》できる（F3435-11。BSC34-X05・Q12348・Q12349）。
    // 煌臨条件（色・コスト等）・[ソウルコア]の支払い・手札からのみ（mode.from === "hand"）は残る
    | { onto: "fieldMagic"; requireReserveCore: true }
    // 重ねるカードの制限：このスピリットには、filter に合うカードしか重ねられない
    // （CB02-058「「エテモン」を含むカードしか」。条件を無視する効果でも無視できない。Q13001）
    | { onto: "restrictCard"; filter: TargetFilter }
    // 重ねられる側の条件無視：この個体を煌臨元にするとき、条件（filter）を無視できる
    // （F6。BS40-CP01〜03「煌臨元になるとき条件を無視できる」）。重ねる先の種類・
    // [ソウルコア]・重ねるカードの制限は残る（Q6463）。onto:"self" に空の filter と
    // 条件無視を書いて代用しない（アルティメット専用の《煌臨》がスピリットに重ねられてしまう）。
    // cardFilter は重ねるカードへの絞り込み（BS43-001等「コスト9以下でカード名に
    // 「ジークフリード」を含むカードの煌臨元になるとき」）。制限が無いときも {} と書く（#2007 u08）
    | { onto: "ignoreCondition"; cardFilter: TargetFilter }
    // F0911-2（CB09-006・010）：自分のスピリットすべてが filter に合うカードの煌臨元になるとき、
    // [ソウルコア]のかわりにそのスピリットの通常のコア1個をトラッシュに置くことで《煌臨》できる。
    // [ソウルコア]がトラッシュに置ける状態でなければ使えない（Q13665・Q13671）。phaseTurn は必須
    | {
          onto: "ownAllNormalCorePay"
          filter: TargetFilter
          phaseTurn: { phase: Phase | "any"; turn: "own" | "opponent" | "both" } | "any"
      }

// F0911-7（CB09-030）：《煌臨》の前提として下に重ねるカード1枚の候補・選択結果
export type KourinExtraOriginPick =
    | { zone: "field"; fieldKind: "spirit" | "ultimate" | "nexus" | "magic"; instanceId: string; cardId: string }
    | { zone: "trash" | "hand" | "tegamoto"; index: number; cardId: string }

// 《煌臨》するとき、重ねる先のコストを変えられる（F4。BS40-004等、#2007 u08 で置き換え）。
// その《煌臨》の条件判定の間だけ・持ち主が選ぶ（Q6361）。選ばなければ本来のコストのまま。
// cost は set（コストNとして扱う。併記ではなく置き換え）か add（コスト+Nとして扱う。BS43-087）。
// target は self（このスピリット。BS43-007・RV017・RV002）か ownAll（自分のスピリットすべて。
// BS43-087。発生源はネクサスでもよい）。kourinCardFilter は重ねるカードへの絞り込み
// （色・系統・コスト等。制限が無いときも {} と書く）。
// phaseTurn は効果文のステップ（『自分のアタックステップ』等）、制限が無ければ null。
// whileAttacking は『このスピリットのアタック時』（BS43-RV002。この個体がアタックしている間だけ）。
// どの軸も省略しない（書き忘れで無制限にしない）
// targetFilter は ownAll のコストを変えるスピリットへの絞り込み（制限が無いときも {} と書く。CB04-068）
export type KourinTargetCostAs = {
    cost: { set: number } | { add: number }
    kourinCardFilter: TargetFilter
    phaseTurn: { phase: Phase | "any"; turn: "own" | "opponent" | "both" } | null
    whileAttacking: boolean
} & ({ target: "self" } | { target: "ownAll"; targetFilter: TargetFilter })

// 効果で《煌臨》させるアクション（KOURIN.md §7.2。BS41 u09）。
// timing は常に "byEffect"（ステップ・フラッシュのタイミングを問わない）。
// 重ねる処理本体は doKourinByMode へ渡し、条件・移動の二重実装を作らない
export type KourinByEffectCardSource =
    | { from: ("hand" | "trash" | "tegamoto")[]; pick: CardPick }
    | "thisCard"

export type KourinByEffectTarget =
    | "self"
    | "eventTarget"
    | "lastSummoned"
    | { choose: ResolvedTargetFilter }

export type KourinByEffectAction = {
    type: "kourinByEffect"
    card: KourinByEffectCardSource
    target: KourinByEffectTarget
    soul: KourinMode["soul"]
    condition: KourinMode["condition"]
    optional?: true
}
