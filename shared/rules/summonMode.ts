// 召喚の方式の型だけ（#1756）。一覧と判定は summonModes.ts。
// 型を実装ファイルと分けるのは、server/src/types/ がこの型を読み、
// カードデータの型検査（check-card-types）が type.ts から辿るため。
// 実装ファイル（constraints 等）を引き込むと、検査では Runtime<T> の欄が
// never になり、エンジン側のコードが型エラーとして拾われてしまう。
export type SummonMode =
    | { kind: "normal"; exhausted?: true } // exhausted＝疲労状態で召喚する（kind:"optionalSummonExhausted" を使う選択。省略は通常の召喚）
    | { kind: "soku" } // 【神速】。メインではリザーブだけで払うときだけ（Q5396）
    | { kind: "soulSoku" } // 【ソウル神速】。フラッシュのみ、[ソウルコア]1個＋余分
    | { kind: "flashSummon"; effectId: string; grandwalkerPaySourceId?: string; trashCoreToFieldPay?: true; returnSpiritInstanceId?: string; exhaustNexusInstanceId?: string } // flashSummonFromHand（【神速封印】等）。grandwalkerPaySourceId は創界神ネクサスのコアで払う選択（W49-5・BS49-025）。trashCoreToFieldPay はトラッシュの[ソウルコア]以外のコアを自分のスピリット/創界神ネクサスに置いて召喚コストすべてを支払う選択（F5253-29・BS53-029）。returnSpiritInstanceId は手札に戻す自分のスピリット（F54C-2・BS54-057）。exhaustNexusInstanceId は疲労させる自分のネクサス（C13A-8・CB13-031(A)）
    | { kind: "resshinsoku" } // 【烈神速】。トラッシュのコア5個以上を置く
    | { kind: "soulCoreToTrash" } // フィールド／リザーブの[ソウルコア]をトラッシュに置いてコストを支払わずに召喚（F47-12。BS47-050）
    | { kind: "mainStepSelfSummon"; effectId: string } // 自分のメインステップに固定コストで召喚する効果（F55A-7・BS55-010）

export type SummonModePayment = "normal" | "reserveOnly" | "reserveOrGrandwalker" | "normalWithSoulCore" | "trashCoreToField" | "soulCoreReserve" | "trashCores" | "soulCoreToTrash"

export interface SummonModeDef {
    mode: SummonMode
    label: string
    payment: SummonModePayment
}

// 召喚の手順（fireSummonSequence）へ運ぶ「疲労状態で召喚するか」の答え（kind:"optionalSummonExhausted"）。
// 省略＝まだ聞いていない（ふつうの召喚以外は手順の先頭で聞く）。chosen＝選んだ（「そうしたとき」はこれから）。settled＝済んだ（聞かない・何もしない）
export type SummonExhaustAnswer = "chosen" | "settled"
