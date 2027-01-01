// resolveAction を分割したアクションハンドラの共通型。
//
// 旧実装は 3,000行超・105 case の単一 switch だった。分割にあたり、
// 各 case 本体が参照していた closure ローカル（state / owner / opp / self / sourceName /
// srcColors / srcType / destroyContext / targetInstanceId / chosenOption / chosenCardIndex）を
// このコンテキストオブジェクト1個にまとめ、本体はそのまま移設できるようにしている。
import type {
    CardType,
    CardInstance,
    Color,
    DestroyContext,
    EffectAction,
    GameState,
    IfCond,
    PaySource,
    PlayerId,
} from "../../type"

export interface ActionCtx {
    state: GameState
    owner: PlayerId
    opp: PlayerId
    self: CardInstance | null
    sourceName: string
    srcColors: Color[] | undefined
    srcType: CardType | undefined
    srcExtraTypes: CardType[] | undefined // スピリットカードをマジックとして使用した効果の元の種別（["spirit"]。effectSourceTypeMatches 用。BS32-X05 C）
    sourceCardId: string | undefined // 発生源のカードID。マジックはselfがnullのため、resolveMagicが使用中のカードのcardIdをここに入れる
    // （スピリット/ネクサス発生源はself.cardIdからのフォールバックで自動的に入る）。lendSelfThisTurn専用（TURN_EFFECT_SOURCES.md §3.3）
    // 発生源の個体。fieldEvent では self がイベントの主語（アタックしたスピリット等）で発生源と別になるので、self から導かない（#682）
    srcInstanceId: string | undefined
    destroyContext: DestroyContext
    targetInstanceId: string | undefined
    chosenOption: string | undefined
    chosenCardIndex: number | undefined
    chosenOrder?: string[] | undefined // 順番選択（PendingChoice.orderPick）の答え。keys の並べ替え全体（#1784）
    // 選択の解決時にクライアントが添えてきたコアの支払い元（自分のフィールドのスピリット/ネクサス）。
    // 「コストを支払って召喚する」起動効果（summon{from:"hand"} の payCost）でだけ使う。
    // 通常の召喚と同じく、リザーブで足りないぶんをフィールドのコアから払うための指定
    // （2026-08-23 追加。それまではリザーブからしか払えず、盤面のコアで払えるカードが
    // 候補にすら出なかった＝利用者報告）
    paySources: PaySource[] | undefined
    paySoulCoreFromReserve?: boolean | undefined
    // いま解決中のマジックの使用経路（バーストの thenPay・無償発揮は "burst"）。resolveMagic を通らない経路だけが
    // 入口の引数で運んでここに載る（state.magicUsedVia は resolveMagic の中だけの控え。BS29-078。F11）
    // action "if" の magicUsedVia 条件は、こちらがあれば state より優先して読む
    usedVia: string | undefined
    // 召喚／マジック使用のコスト支払いに[ソウルコア]を使った（部品 C。IfCond {paidWithSoulCore} が読む。
    // state の一時フィールドではなく、召喚手順・マジック使用の引数と再開フレームで運ぶ）
    paidWithSoulCore: boolean | undefined
    // 破壊／消滅の時点で発生源に[ソウルコア]が置かれていた（BS31-021-1。IfCond の selfHasSoulCore の枝だけが読む。paidWithSoulCore と同じ運び方）
    soulCoreAtLeave: boolean | undefined
    // 消滅で発揮しない印（BSC34-X02-2）。removeCores の action から載せ、コア除去の原因（coreCauseOf）で消滅の判定まで運ぶ
    suppressVanishedOwnEffects?: true | undefined
    suppressOpponentBurst?: boolean | undefined
    suppressOpponentBurstAfterCond?: IfCond | undefined
    deferOpponentBursts?: boolean | undefined
    denyBurstEffect?: PlayerId | "both" | undefined
    treatOwnLifeAs?: number | undefined
    burstTrackId?: string | undefined
    unpreventableByOpponent?: true | undefined
    fromGrandwalkerSkill?: string | undefined // 創界神ネクサスの【神技】で解決中（名前。G47-4・G47-6 の revealOpen と、IfCond の fromGrandwalkerSkill が読む）
    // 効果解決中に[ソウルコア]が持ち主のトラッシュへ新たに置かれたとき、一番外側の resolveAction へ通知する（BS34-X03-1）
    notifySoulCoreTrashed?: (pid: PlayerId) => void
    // 効果解決中の再入（同一アクションの繰り返し・別アクションへの委譲）に使う。
    // 旧実装の `resolveAction(state, owner, self, action, ...)` の置き換え。
    // **self だけは省略時に呼び出し元の self を引き継ぎ**（旧実装が常に self を渡していたため）、
    // targetInstanceId / sourceColors / sourceType / chosenOption / chosenCardIndex は
    // **省略すると undefined が渡る**（呼び出し元の値を暗黙に引き継がない）。
    // 引き継ぎたい場合は opts に明示的に渡すこと。移設前の挙動をそのまま保つための設計
    resolve: (action: EffectAction, opts?: ResolveOpts) => void
}

// ctx.resolve の任意引数。旧 resolveAction の第3・5〜9引数に対応する
export interface ResolveOpts {
    // exactOptionalPropertyTypes 下でも ctx の値（undefined を含みうる）をそのまま渡せるよう
    // 明示的に undefined を許容する
    // self のみ「省略時は呼び出し元の self を引き継ぐ」（null を渡せば self なしにできる）
    self?: CardInstance | null | undefined
    targetInstanceId?: string | undefined
    sourceColors?: Color[] | undefined
    sourceType?: CardType | undefined
    sourceCardId?: string | undefined
    chosenOption?: string | undefined
    chosenCardIndex?: number | undefined
    chosenOrder?: string[] | undefined
    usedVia?: string | undefined
    paidWithSoulCore?: boolean | undefined
    soulCoreAtLeave?: boolean | undefined
    suppressOpponentBurst?: boolean | undefined
    suppressOpponentBurstAfterCond?: IfCond | undefined
    deferOpponentBursts?: boolean | undefined
    denyBurstEffect?: PlayerId | "both" | undefined
    treatOwnLifeAs?: number | undefined
    burstTrackId?: string | undefined
    unpreventableByOpponent?: true | undefined
    fromGrandwalkerSkill?: string | undefined
    notifySoulCoreTrashed?: ((pid: PlayerId) => void) | undefined
}

// 単一アクションのハンドラ。action は type で絞り込まれた具体型が渡る
export type ActionHandler<K extends EffectAction["type"]> = (
    ctx: ActionCtx,
    action: Extract<EffectAction, { type: K }>,
) => void

// 両陣営を順に見るとき、ctx.opp === ctx.owner でも同じ側を2回数えないようにする
export function uniquePids(a: PlayerId, b: PlayerId): PlayerId[] {
    return a === b ? [a] : [a, b]
}

// 全 EffectAction.type を網羅するハンドラ表。
// 分割モジュールは Partial<ActionRegistry> を返し、合成結果をこの型に代入することで
// **case の書き漏れをコンパイル時に検出する**（旧 switch が持っていた網羅性チェックの代替）
export type ActionRegistry = {
    [K in EffectAction["type"]]: ActionHandler<K>
}
