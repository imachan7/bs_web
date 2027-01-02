// 共有ルール層が読み取る盤面インターフェース。
// サーバーの GameState と、クライアントへ配信される GameView の**両方が満たす**最小の形を定義し、
// ルール判定（BP計算・キーワード判定・コスト計算など）をどちらからも同じ実装で呼べるようにする。
//
// 重要: ここには「隠匿されない情報」だけを置く。GameView は相手の手札やデッキ中身を持たないため、
// それらに依存する判定は共有層に置けない（サーバー専用のまま残す）。
import type {
    BattleState,
    CardInstance,
    CardType,
    Color,
    SymbolMark,
    SoulCoreLocation,
    EndStepLock,
    GameState,
    GameView,
    Keyword,
    Phase,
    PlayerId,
    TimedRecord,
    KourinThisTurnRecord,
    SummonThisTurnRecord,
} from "../server/src/type"
import type { MonthDay } from "./rules/dateRange"

export interface BoardPlayer {
    id: PlayerId
    name: string // 対戦画面のプレイヤー名（CardData.onlyUsableBy が読む）
    life: number
    count?: number // カウントエリアのコア数（公開情報。PlayerState / PlayerView ともに持つ）
    reserve: number
    trashCores: number
    // デッキの枚数（中身は隠匿情報だが枚数は公開情報。PlayerView は常に持つ。
    // サーバーの PlayerState は deck 配列を持つため未指定で、deckCountOf がそちらから求める）
    deckCount?: number
    deckSideCores: number // デッキの横に置かれたコア（BS12-078）。公開情報
    trashCards: string[]
    maxAttackSymbolsThisTurn?: number // attackOncePerTurnTotalBySymbolCount が読む
    minAttackCostThisTurn?: number // このターンにアタックしたスピリットのコストの最小（attackOncePerTurnTotalByCost が読む）
    excludedCards: string[] // 除外ゾーン（ゲーム外）。トラッシュとは別管理で、原則どのゾーンにも戻れない
    // 手札。**相手の手札は隠匿情報なので GameView では null になる**（PlayerView.hand と同じ形）。
    // 共有層でこれを読む関数は「自分の手札についてだけ答える」ものに限り、null は
    // 「判定できない」として扱うこと（canBattleSwapSummon が該当）
    hand: string[] | null
    handCount?: number // 手札の枚数（内容は隠匿されても枚数は公開情報。GameView.PlayerViewは常に持つ。サーバーのPlayerStateは持たないため未指定=hand.lengthから求める（handSizeOfを使うこと。BS08ブラックウガルルムLv2）
    tegamoto: string[]
    tegamotoFaceDown: string[] | null // 裏向きの手元。相手は GameView で null（hand と同じ扱い）
    tegamotoFaceDownCount?: number // 裏向きの手元の枚数（公開情報。tegamotoFaceDownCountOf を使う）
    kimeraCards: string[] // オープンしてフィールドに置かれたスピリットカード（公開情報）
    // combinedBraves は合体中のブレイヴの実体置き場（docs/design/BRAVE.md §2.3）。
    // **spirits/nexuses と違いフィールド走査の対象ではない**。効果発生源としてだけ読む（effectSources）
    field: { spirits: CardInstance[]; ultimates: CardInstance[]; nexuses: CardInstance[]; grandwalkers: CardInstance[]; creationStones: CardInstance[]; combinedBraves: CardInstance[]; magics: CardInstance[] }
    turnVirtualInstances: CardInstance[] // このターンの間だけ有効な仮想の効果発生源（マジックが貸した継続効果）。effectSources() が参照する
    battleVirtualInstances: CardInstance[] // 上のバトル限定版（lendSelfThisBattle）。同じく effectSources() が参照し、clearBattle で消える
    gameVirtualInstances: CardInstance[] // 上の「このゲームの間」版（lendSelfThisGame）。どこでも消さない
    // バーストをセットしているか（docs/design/BURST.md）。**公開情報**（伏せてあるか否かは両者に見える）。
    // カードの中身（PlayerState.burst / PlayerView.burst）は隠匿情報のためここには置かない
    burstSet: boolean
    burstSetThisTurn?: boolean
    onceByNameUsed?: Record<string, number>
    onceByNameUsedCount?: Record<string, { turn: number; count: number }>
    usedOncePerGameKeywords?: Keyword[] // 公開情報（ゲーム中に1回しか使えないキーワード能力の消費記録）
    usedOncePerGameNames?: string[] // 公開情報（ゲーム中に1回しか使えない同名能力の消費記録）
    payAssistUsedThisTurn?: string[] // payAssistByExhaust の oncePerTurn の消費記録（発生源の instanceId）
    lifeGuardTurnTotalUsed?: Record<string, number> // lifeGuard per:"turnTotal" の消費記録（効果の id）
    tempHandKeywordGrants?: { cardId: string; keyword: Keyword }[]
    // ソウルコアの居場所（26系。公開情報。コア数値には含まれない。docs/design/SOULCORE.md）
    soulCore?: SoulCoreLocation | null
    // 相手の通常ネクサスから借り受けているシンボル（G45-18・BS45-085）。recomputeContinuous が毎回再計算する
    borrowedSymbolsContinuous?: SymbolMark[][]
    tegamotoSymbolBannedIdsContinuous?: string[]
}

export interface Board {
    matchDate: MonthDay // 期間つきの効果（dateRange）が読む。サーバーの GameState と画面の GameView が同じ値を持つ
    turn: number
    turnPlayer: PlayerId
    phase: Phase
    attackStepSeq?: number // アタックステップ開始ごとにインクリメントする通し番号（oncePerAttackStep が参照）
    battle: BattleState | null
    isFlashTiming: boolean
    priorityPlayer: PlayerId
    levelCostOrder?: string[] // Lvコストを変える効果が働き始めた順
    timedEffects: TimedRecord[] // 期間つき効果の記録（docs/design/TIMED_EFFECTS.md）
    flashTaxSettled?: PlayerId | undefined // フラッシュ効果の代価を払って、宣言した操作を実行している間だけ
    awakenTaxPaidFor?: string | undefined // 代価を払った【覚醒】の覚醒先。続けて同じスピリットへ移す間は1回の使用
    endStepLocks: EndStepLock[] // エンドステップを数える封印（BS10-108 ルナティックシール）。両陣営に効く
    attacksThisTurn: number
    magicUsedThisTurn: Record<PlayerId, number>
    accelUsedThisTurn: Record<PlayerId, number>
    lifeLostThisTurn?: Partial<Record<PlayerId, true>> // 手札からの召喚条件（flashSummonFromHand.condition）をクライアントも読む
    oppSpiritRemovedByEffectThisTurn?: Partial<Record<PlayerId, string[]>> // AuraCondition.ownEffectVanishedOpponentSpirit（公開情報。GameState と同じ）
    ownSpiritDestroyedByOwnEffectColors?: Partial<Record<PlayerId, Color[]>> // selfSummonCost.condition.ownEffectDestroyedOwnSpirit（破壊は公開情報）
    selfSummonCostUsedNames?: Partial<Record<PlayerId, string[]>> // selfSummonCost.oncePerTurnName：このターンに注記のコストで召喚したカード名
    magicIdsUsedThisTurn?: Partial<Record<PlayerId, string[]>> // selfSummonCost.condition.ownMagicUsedThisTurn をクライアントの軽減計算も読む（使用済みマジックは公開情報）
    summonsThisTurn?: Partial<Record<PlayerId, SummonThisTurnRecord[]>> // このターンに召喚したカードの記録（#1812。ターンに1枚しか召喚できない制限を画面とサーバーで同じに数える）
    kourinsThisTurn?: Partial<Record<PlayerId, KourinThisTurnRecord[]>> // このターンに《煌臨》で重ねたカードの記録（#1914。step 条件 ownKourinThisTurn を画面とサーバーで同じに読む）
    oncePerStepMagicFreeUsed?: string[] // magicFreeGrant.oncePerStep：このステップに無償化を使い切った発生源の instanceId（ステップ終了でリセット）
    keishoExcludedCardIds?: string[] // 直近の召喚・マジック使用の《継召》で除外したカード（除外は公開の出来事。ownKeishoExcludedTeamAtLeast の判定材料。#1529）
    // pay 成立判定（shared/rules/payResolve.ts）が読む公開情報（#1529 PR2）。
    // waitingEvent／resolvingSummonTriggerPid／magicSideDecision は解決中の一時状態だが、
    // 起動能力の宣言時点では未設定で、ボタン表示と validateActivateAbility が同じ undefined を読む。
    // 解決中にサーバーが共有判定を呼ぶときは GameState の現在値がそのまま Board として渡る
    waitingEvent?: string
    resolvingSummonTriggerPid?: PlayerId
    magicSideDecision?: { sourceInstanceId: string; keepPid: PlayerId | null }
    magicEffectsUsedByName?: Partial<Record<PlayerId, string[]>> // このターンに使ったマジック効果の "カード名|timing"（使用済みは公開情報）
    coreGainCountThisTurn?: Record<PlayerId, number> // coreGainCap の累計（置いたコア数は公開の出来事から数えられる）
    coreGainCountByEffect?: Record<string, number> // coreGainCap(perEffect) の効果ごと累計（同上）
    grandwalkerCoreGainThisTurn?: Record<string, number> // grandwalkerCoreGainCap の創界神ネクサスごと累計（同上）
    spiritVanishedThisTurn?: Partial<Record<PlayerId, true>> // symbolWhenSummoning.opponentSpiritVanishedThisTurn をクライアントの軽減計算も読む
    handSwapKeywordUsedThisTurn?: Partial<Record<PlayerId, Partial<Record<Keyword, number>>>> // 【換装】等のプレイヤー別キーワード入れ替え使用回数（Q1220。handSwapCheck が読む）
    handSwapKeywordLimitThisTurn?: Partial<Record<PlayerId, Partial<Record<Keyword, number>>>> // 同上のこのターンの上限（既定1回。SD52-001-2 等）
    handUseDenials?: Record<string, string> // 手札・手元の使い方ごとの、コア支払い以外の使用不可理由（viewFor が本人にだけ載せる）
    effectHandBans?: { ownerPid: PlayerId; targetPid: PlayerId; rootEffectId: string; sourceType: CardType }[] // 解決中の効果が終わるまで相手の手札使用を禁じる記録（CB05-056-e2 Q23760）
    burstEffectSuppressions?: BurstEffectSuppression[] // バースト発動後まで相手の指定種別・コスト以下の効果発揮を止める記録（F5558-3。SD56-CP01 Q24290・Q24291）
    players: Record<PlayerId, BoardPlayer>
}

// バースト発動に紐づく一時的な効果発揮禁止（F5558-3。SD56-CP01 Q24290・Q24291）
export interface BurstEffectSuppression {
    id: string
    stopperPid: PlayerId
    cardTypes: readonly ("spirit" | "nexus")[]
    maxCost: number
    source?: { type: CardType; colors: readonly Color[]; instanceId?: string; cardId: string }
}

// 解決中の効果の発生源（サーバーの GameState.currentEffectSource のうち判定が読む分）。
// Board には無い一時状態なので、必要な判定には引数で明示的に渡す（#1529）。
// 起動能力の宣言時点（ボタン表示・validateActivateAbility）では未設定＝undefined で両者が一致する
export interface EffectSourceContext {
    effectId?: string
    effectDefId?: string
    pid: PlayerId
    type?: CardType
    extraSourceTypes?: CardType[]
    colors?: Color[]
    families?: string[]
    instanceId?: string
    cardId?: string
    burst?: true
    usedVia?: string
    unpreventableByOpponent?: true
}

// デッキの枚数。クライアント（PlayerView）は deckCount、サーバー（PlayerState）は deck 配列から求める
export function deckCountOf(player: BoardPlayer): number {
    return player.deckCount ?? (player as { deck?: string[] }).deck?.length ?? 0
}

// 裏向きの手元の枚数。クライアント（PlayerView）は tegamotoFaceDownCount、サーバー（PlayerState）は配列長から求める
export function tegamotoFaceDownCountOf(player: BoardPlayer): number {
    return player.tegamotoFaceDownCount ?? player.tegamotoFaceDown?.length ?? 0
}

// カウントエリアのコア数（公開情報。PlayerState / PlayerView ともに count を持つ）
export function countOfBoard(player: BoardPlayer): number {
    return player.count ?? 0
}

// コンパイル時の保証: GameState / GameView がどちらも Board を満たしていること。
// どちらかにフィールドを足し忘れると、この行が型エラーになる
type Assert<T extends true> = T
export type _GameStateIsBoard = Assert<GameState extends Board ? true : false>
export type _GameViewIsBoard = Assert<GameView extends Board ? true : false>
