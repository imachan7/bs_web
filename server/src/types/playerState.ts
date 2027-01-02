// プレイヤー1人の状態 PlayerState（ライフ・リザーブ・手札・デッキ・フィールド）
import { CardInstance } from "./cardInstance"
import { Keyword } from "./keyword"
import { Color, FamilyFilter, PlayerId, SoulCoreLocation, SymbolMark } from "../type"

// 《神託》の設定
export type OracleMode = "auto" | "ask"

// プレイヤーの状態
export interface PlayerState {
    id: PlayerId
    name: string
    life: number
    count: number // カウントエリアのコア数（転醒編。docs/design/TENSEI.md §5）。読み書きは server/src/logic/count.ts の countOf / addCount だけ
    reserve: number
    trashCores: number
    // 「デッキの横に置く」コア（BS12-078 カシオペアシール）。個々のコアを区別しないので個数だけ持つ。
    // **どのゾーンにも属さない**ので、コストの支払い・コア移動・効果の対象から自然に見えない
    // （「このコアは、この効果以外に使用することはできない」）。持ち主のエンドステップに1個ずつボイドへ戻す。
    // ボイドは残量を持たない無限の供給源として実装しているため、置くときも戻すときもボイド側の増減は無い
    deckSideCores: number
    deckSideToReserveCores?: number // デッキの横に置き、持ち主のエンドステップに1個ずつ自分のリザーブへ移すコア（BS38-RV037 カシオペアシール。Q25494〜Q25498）
    deck: string[] // cardId の配列（先頭がデッキトップ）
    deckFaceUp?: number[] // デッキの中で表向きになっているカードの位置（0始まりの昇順ユニーク。N7・BS33-045）
    hand: string[]
    trashCards: string[]
    excludedCards: string[] // 除外ゾーン（ゲーム外）。《継召》でトラッシュのEXシンボルを除外して軽減したカードなどが入る
    tegamoto: string[] // 公開ゾーン「手元」（cardId配列）。マジックブックの手元配置・ミカファールLv2の無償使用対象・エクリアの破壊効果が参照する。公開ゾーンのためviewForは両者分をそのまま配信する
    tegamotoFaceDown: string[] // 裏向きで置いた手元（cardId配列。BS48・Q648〜Q659）。表向きの tegamoto とは別配列にし、viewFor は持ち主にだけ中身・相手には枚数だけを配信する
    kimeraCards: string[] // オープンしてフィールドに置かれたスピリットカード（SJ19-03 創界神カオス。docs/design/PLACED_SPIRIT_CARDS.md）。field の外に置き、viewFor は公開情報として両者分を配信する
    // 手元のカードのうち「手札にあるときと同様に使用できる」ものの cardId 多重集合
    // （BS06混迷する魔法実験場Lv2 が相手の効果によるデッキ破棄から手元へ置いたぶん）。
    // **tegamoto の並びとは独立に持つ**：同じ cardId ならどれを使っても同じなので、
    // 並び替えやインデックスのズレに強い。使用・破棄のたびに1件ずつ取り除く。
    // マジックブックが置いたカードはここに入らない（あちらはミカファールLv2の無償化がないと使えない）
    field: {
        spirits: CardInstance[]
        ultimates: CardInstance[] // スピリット指定の走査に混ぜないための別置き場（docs/design/ULTIMATE.md §2）
        nexuses: CardInstance[]
        grandwalkers: CardInstance[] // 創界神ネクサス。「ネクサス」を対象にする効果やコアの支払いに混ぜないための別置き場。
        // 数える所・発生源を見る所は shared/rules/grandwalker.ts の関数で足す（どこで足すかは docs/design/GRANDWALKER_SITES.md）
        creationStones: CardInstance[] // 創界石ネクサス（TENSEI_LATTER.md §1）。通常ネクサス・創界神ネクサスのどちらにも混ぜない別置き場（docs/design/CREATION_STONE_SITES.md）
        combinedBraves: CardInstance[] // 合体中のブレイヴの実体置き場（docs/design/BRAVE.md §2.3・§2.4）。
        // **フィールド走査の対象に入れない**（spirits に置くと合体スピリットが2体に数えられ、
        // シンボルの二重計上・destroy{all} の二重ヒット・コア0での維持コア割れ消滅が起きる）
        magics: CardInstance[] // 場に残るマジック（BS19-099 等。使用後にトラッシュへ行かずここへ置かれ、
        // effectSources 経由で中身の継続効果・fieldEvent がそのまま効く。シンボルは持たず、
        // 他の効果の対象にもならない（このプールを触る効果が現時点で無い）。フラッシュ効果は場からは使えない
    }
    tempHandKeywordGrants?: { cardId: string; keyword: Keyword }[] // 手札のカードに一時付与されたキーワード（grantKeywordToHandCard。ターン終了でリセット。ビートプリースト）
    maxAttackSymbolsThisTurn?: number // このターンにアタックしたスピリットのシンボル数の最大。attackOncePerTurnTotalBySymbolCount が読む。ターン終了でリセット
    minAttackCostThisTurn?: number // このターンにアタックしたスピリットのコスト（付与込みの最小値）の最小。globalConstraint "attackOncePerTurnTotalByCost" が読む。ターン終了でリセット
    turnVirtualInstances: CardInstance[] // このターンの間だけ「フィールドにあるもの」として扱う仮想の効果発生源（マジックが貸した継続効果。lendSelfThisTurn）。
    // ターン終了でリセット（PhaseManager.endTurn）。フィールドには実在しないため、シンボル集計（countSymbols / ownFieldSymbolColors）の対象にはならない（TURN_EFFECT_SOURCES.md §1・§2.1）
    peekedOpponentBurstCardId?: string // peekOpponentBurst で見た相手のバーストの cardId。持ち主の PlayerView にだけ返す。
    // 消す処理は持たず、相手の burst がこの cardId と一致している間だけ返す（バーストの出入りはセット箇所が多く、
    // 全部に消去を入れるより、見たカードがいまのバーストと同じかを出す側で比べるほうが漏れない。同じカードが置き直されたときも、見せる中身は正しい）
    peekedOpponentDeckTop?: { cardId: string; deckLength: number } // peekOpponentDeckTop で見た相手のデッキの1番上と、そのときの枚数。持ち主の PlayerView にだけ返す（デッキの上が変わったら返さない）。
    peekedOpponentCardIds?: string[] // 「相手の手札1枚の内容を見る」（peekOpponentHand）で見たカードの cardId。
    // **持ち主の PlayerView にだけ返す**（相手には見せない）。同じカードを二重に見た場合も素直に積む。
    // 見たあとにそのカードが手札から離れても消さない簡略化（何を見たかの記録として残す。BS09-039探偵ペンタン）
    payAssistUsedThisTurn?: string[] // payAssistByExhaust の oncePerTurn を、このターン使った**発生源の instanceId**。ターン終了でリセット
    lifeGuardTurnTotalUsed?: Record<string, number> // lifeGuard per:"turnTotal" 用。キー＝その lifeGuard を持つ効果の id。ターン終了でリセット（BS39-063）
    noRestWhenBlockingUsedThisTurn?: string[] // 「ターンに1回、ブロックしても疲労しない」（constraint の oncePerTurn）を、このターン使った**発生源の instanceId**。ネクサス1枚につき1回なので、同名を2枚置けば2回使える。ターン終了でリセット（BS07ブリシンガメンの首飾りLv2）
    // ⚠️ **廃止予定・もう読まれない**（2026-08-17）。効果ごとに聞く形（askPayToNegateIfNeeded →
    // payNegateDecide → payNegateDecision）へ移したため、この方針は判定に使われない。
    // クライアントがまだトグルを送ってくるので受け皿だけ残してある。
    // UI からトグルが消えたら、この項目と GameAction "setPayToNegate" を一緒に削除すること
    payToNegate?: boolean // 「自分の手札1枚を破棄することで、その効果を受けない」（BS08竜騎集う円卓Lv2）を払うかどうかの方針。
    // **未指定は true（払う）＝従来どおり**。耐性の判定は装甲と同じ同期の述語なので、その場で選択を挟めない。
    // 代わりにこの方針をプレイヤーがあらかじめ切り替えておき（GameAction "setPayToNegate"）、判定はそれを読むだけにする

    gameVirtualInstances: CardInstance[] // 「このゲームの間」版（lendSelfThisGame）。寿命がゲーム終了までなので、どの消去処理にも足さない（debugBoard の盤面差し替えだけ空にする）
    battleVirtualInstances: CardInstance[] // 上の「このバトルの間」版（lendSelfThisBattle）。effectSources が turnVirtualInstances と一緒に返すので、
    // 効果エントリ側（lentOnly / levels:null）の書き方は同じ。違いは寿命だけで、こちらは clearBattle でリセットされる（同じターンの2回目のバトルには効かない）
    onceByNameUsed?: Record<string, number> // 「同名で1回」。キー=名前+効果ID末尾
    uHandUsedThisTurn?: number // 【Uハンド】を発動したターン（state.turn）。全個体・全色で1枠を共有する（Q896〜Q898）
    hadouUsedThisTurn?: number // 【覇導】を使用したターン（state.turn）。プレイヤーごとにあわせてターンに1回（TENSEI_LATTER.md §3・Q25750）
    onceByNameUsedCount?: Record<string, { turn: number; count: number }> // 「同名でターンにN回まで」（activated の maxPerTurn＋onceScope:"name"）。キーは onceByNameUsed と同じ
    extraTurnOnceUsedTurn?: number // extraTurnAfterThis（sameTurn:"once"）で追加ターンを積んだターン番号（state.turn）。同じターンに2回目以降は増やさない（Q6626・Q6627）
    usedOncePerGameNames?: string[] // 〔ゲームに1回：同名〕で発揮済みのカード名（プレイヤーごと）
    reviveOnDestroyGameCounts?: Record<string, number> // kind:"reviveOnDestroy" の limit(per:"game") 用。effect.id -> ゲーム中に復活を成立させた回数（CB06-CP02）
    usedOncePerGameKeywords?: Keyword[] // ゲーム中に1回しか使えないキーワード能力で発揮済みのキーワード（プレイヤーごと。【EXドライブ】Q18059・Q18060）
    burst: string | null // バーストエリアに伏せているカードのcardId（非公開。docs/design/BURST.md）
    // 「セットしているか」の公開情報版（burst !== null と常に一致するよう mutation 側で同期する）。
    // shared/board.ts の BoardPlayer が持つのはこちらだけ（burstはGameViewで相手はnullに隠されるため、
    // 共有ルール層＝クライアントからも呼ばれる判定にburstを使うと相手側の判定が常にfalseになってしまう）
    burstSet: boolean
    // 発動を宣言したバーストの cardId（宣言した時点で公開される。場を離れるまで、相手の画面でも表向き）。新しいカードをセットしたら消す
    burstRevealedCardId?: string
    // 手札・オープンしたカードのバーストを発動している間、よけてあるセット中の札（burstSlot.ts。相手には見せない）
    burstAside?: { cardId: string; revealed?: true }[]
    // バーストがデッキの下へ戻る待機中（cardId のみでインスタンスが無いため、CardInstance.waiting の代わりにここに置く）
    burstWaiting?: { kind: "return"; to: "deckBottom"; rank: number; sourceName?: string; event?: string; resolving?: true }
    oracleMode: OracleMode // 召喚/煌臨での《神託》で、聞かずに置くか毎回聞くか（GRANDWALKER.md §11）。どの画面にも送らない
    burstSetThisTurn: boolean // このターンにセット済みか（ターン終了でリセット。setBurstFromHandはこの制限を受けない）
    // ソウルコア（26系）。公開情報（盤上で区別できる形で置かれるため両者に見える）。初期値はリザーブ
    soulCore: SoulCoreLocation | null
    // 相手の通常ネクサスから借り受けているシンボル（G45-18・BS45-085）。recomputeContinuous が毎回再計算する
    borrowedSymbolsContinuous?: SymbolMark[][]
    // cantUseTegamotoCardsForPid（G45-32・BS45-X03・Q7426）により手元の効果が発揮されないカードID一覧
    tegamotoSymbolBannedIdsContinuous?: string[]
    // F54A-15（BS54-X03・Q8551・Q8554）：このターンの間、条件に合う自分のスピリットの効果ドローを1効果1回だけ+amount枚できる権利のキュー（ターン終了でリセット）
    turnEffectDrawBonuses?: {
        amount: number
        sourceFilter: { family: FamilyFilter; onlyColor: Color }
        sourceType: "spirit"
        oncePerEffect: true
        optional: boolean
        sourceName: string
    }[]
    turnEffectDrawBonusUsedEffectIds?: string[] // このターンに1度適用した effectId（1効果1回の制限：Q8554）
}
