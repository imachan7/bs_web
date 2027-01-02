// カードを選んで動かす器（moveCards）の型。effectAction.ts の大きさの上限（120KB）のため 2026-12-19 に切り出した。
// 使う側は従来どおり type.ts（effectAction.ts の再 export）から import する
import type { Color, EffectCounter, EffectPay, Keyword, TargetFilter } from "../type"
import type { CardPick } from "./cardPick"
import type { EffectAction, KeywordResolvedRecord, PresentedSummonGrant, Runtime } from "./effectAction"

// moveCards の行き先で読む欄を分ける（#1268 ③の1つ目、#1466）。召喚だけの欄を手札行き等に書いても
// エンジンが読まず無言で消える組み合わせを型で書けなくする。downTo（手札→トラッシュ専用）と
// askAll（一括召喚の確認）は意味に合わせて枝専用にし、入口では読む前に dest で絞る。
// summonOrPlace は召喚の枝（配置側で pay:"fieldCoresOnly" は読まれないが、値を消すのは挙動に関わるので別）。
// upTo は共通（BS26-008 の revealed→hand count:"all" で読まれない件はハンドラの読み漏れとして #1469 で別に扱う）。
export type MoveCardsCommon = {
    type: "moveCards"
    unlessSameNameOnField?: true
    declinable?: true
    side?: "opponent"
    chooserIsTarget?: true
    pick?: CardPick
    upTo?: true
    onlyEventCard?: true
    onlySelfCard?: true // この効果の発生源であるカード自身だけを対象にする（【アーマー進化】・【ジョグレス進化】。doUseHandAbility が onlyCardIds:[cardId] に束縛して解決する）
    onlyCardIds?: Runtime<string[]>
    hitCardOnly?: true
    optional?: true
    ask?: true
    orHand?: true
    requireCandidate?: true
    lastMovedOnly?: true
    fromEvent?: true
    done?: Runtime<string[]>
    doneFrom?: Runtime<("hand" | "trash" | "revealed" | "deck" | "fieldMagic" | "tegamoto" | "tegamotoFaceDown" | "burst")[]> // 内部用。done と同じ並びの出所（alsoFrom で手札/手元が混ざる破棄の通知分け。#2196）
    asked?: Runtime<true>
    alsoFromCandidateKeys?: Runtime<string[]> // 内部用。alsoFrom に手元を含む召喚の統一候補一覧（置き場名つき）の選択再開用（zone:index:cardId）
    keywordResolvedRecord?: Runtime<KeywordResolvedRecord> // 内部用。【フレンド】【増食】の包みが付け、残りをトラッシュに置いた札と召喚した個体を revealRest／revealApplyOne が書く（§4.2 F）
}
// count / countCounter / costBudget の「どれか1つは必須」の交差は両枝に掛ける
export type MoveCardsCount =
    | { count: number | "all"; countCounter?: EffectCounter; costBudget?: number }
    | { costBudget: number; count?: number | "all"; countCounter?: EffectCounter }
    | { countCounter: EffectCounter; count?: number | "all"; costBudget?: number }

// 召喚時に置く維持コアの個数と出どころを限定する指定（FW1-15・BS48-X01【創聖】Q7743：自分のフィールド/赤の創界神ネクサスから1個ずつ）
export type MaintainCoreFrom = {
    count: number
    from: "fieldOrGrandwalker"
    grandwalkerColor?: Color
}

export type MoveCardsSummonAction = MoveCardsCommon & MoveCardsCount & {
    // from:"tegamoto" は pay:{ fixed: N } や skipOracle 等を併用する手元召喚用（G47-10・BS47-048）。
    // alsoFrom:"tegamoto" は「手元/トラッシュにある〜を召喚できる」（BS42-021-2）で、
    // 候補は置き場名つきの同じ一覧で出す
    from: "trash" | "hand" | "revealed" | "deck" | "fieldMagic" | "tegamoto"
    maintainCoreFrom?: MaintainCoreFrom
    orderBy?: never // 戻す順番を決める人は、オープンしたカードをデッキへ戻す枝だけ（下の MoveCardsOtherAction）
    alsoFrom?: "trash" | "tegamoto" | "burst" | ["tegamoto", "trash"] // 配列＝手札/手元/トラッシュの3か所から1枚（BS51-025。picks とは併用しない）。burst＝発動中のバーストのカード自身も候補に含める（C-16。手札の候補と1回の同時召喚。pendingZone:"burst" の候補は発生源カード1枚だけ）
    pendingZone?: Runtime<"hand" | "trash" | "fieldMagic" | "tegamoto" | "burst"> // 内部用。alsoFrom のゾーン決定後に付ける
    dest: "summon" | "summonOrPlace"
    slotPicked?: Runtime<(number | null)[]>
    slotZones?: Runtime<("hand" | "trash" | "tegamoto" | "revealed" | null)[]> // 内部用。alsoFrom つき picks で各枠を選んだ置き場
    slotZonePending?: Runtime<"hand" | "trash" | "tegamoto"> // 内部用。alsoFrom つき picks で置き場確認後に絞る置き場
    slotAsking?: Runtime<true> // 内部用。枠の選択待ちからの再開（スキップ＝chosenCardIndex 無しを、最初の入口と区別する）
    picksQueue?: Runtime<string[]>
    picksQueueZones?: Runtime<("hand" | "trash" | "tegamoto" | "revealed")[]> // 内部用。picksQueue の各カードを取り出す置き場
    askAll?: true
    ignoreSummonCondition?: true
    tensho?: "asIfDone" | "none"
    noSummonEffects?: true
    returnToDeckBottomAtEndStep?: true
    atEndStep?: EffectAction
    lv1CostZeroThisTurn?: true // 「このターンの間Lv1コスト0として召喚」（BS44-026・Q7187）。置くコア0個を許し、召喚直後にこのターンの間 levelCostSet{level:1,value:0} を記録する
    payRequirement?: "soulCore"
    fullReduction?: true
    reserveOnly?: true
    sourceKeepLevel?: number // 発生源自身のコアは、この Lv を維持できる数を下回って支払い・置くコアに使えない（「召喚し、このスピリットを戻す」同時解決。BSC18-028）
    keepOwnSpiritsCoreFloor?: number // C16B-1（CB16-X02）：この召喚のコスト支払い〜完了の間、自分のスピリットすべてのコアが指定数未満にならない（Q14670）
    skipOnSummon?: true
    skipOracle?: true // この効果で召喚した個体では《神託》でコアを置けない（G46-4・BS46-021/024/025/076）
    skipTensho?: true
    summonedBy?: string
    exhausted?: true // 疲労状態で召喚する（【フレンド】#1557）。summonedBy と同じ経路で召喚の入口（createSummoned）まで引数で運ぶ。召喚後の exhaust アクションではない（「疲労させられない」と別物）
    destroyAtBattleEnd?: true
    combineIndex?: Runtime<number>
    noDirectCombineToBatch?: true // 1回の効果で同時召喚するスピリットをブレイヴの直接合体先候補から除外する（Q26623。SD35-014）
    directCombineAllowedHosts?: Runtime<string[]> // 内部用。noDirectCombineToBatch の開始時に場にいたスピリット/アルティメットの instanceId 一覧
    combineToEach?: { filter: TargetFilter }
    combinePairs?: Runtime<{ hostId: string; deckIdx: number }[]>
    combineSkipped?: Runtime<string[]>
    revealCostDeltas?: Runtime<Record<number, number>> // 内部用。keywordRevealCostMod（BSC28-051-3）で確定した公開インデックスごとのコスト増減値
    revealCostModAsking?: Runtime<true> // 内部用。keywordRevealCostMod の選択待ちからの再開を示す
    revealCostModDone?: Runtime<true> // 内部用。keywordRevealCostMod の割り込みを終えたことを示す
    keywordPayRewriteDecided?: Runtime<true> // 内部用。【フレンド】の「コストを支払わずに」を有償に変更するかを決めた印（BSC33-052-1。変更したときは pay が有償の支払いに差し替わり、変更しなかったときは pay:"free" のままこの印だけ付く。未設定＝まだ決めていないので解決の入口で選ぶ前に聞く）
    perCardDests?: ("summon" | "hand" | "trash")[] // FCB06-24（CB06-XX01・Q23779）：オープンした該当カードを1枚ずつ「召喚する／手札に加える／破棄する」から選ぶ
    perCardPicked?: Runtime<{ index: number; dest: "summon" | "hand" | "trash" }[]> // 内部用。perCardDests で選び終わったカードと行き先の組
    presentedSingleCard?: Runtime<true> // 内部用（F0911-27）。【超進化】の提示で確定した1枚を召喚する（手札に同名カードが2枚あっても選び直さない）
    presentedSummonGrants?: Runtime<PresentedSummonGrant[]> // 内部用（F0911-27）。提示時効果で予約した期間つき効果を召喚された個体に場に出た時点で付ける
} & (
    // 召喚の枝では pay を必須にする（省略による無償召喚への既定フォールバックを型で塞ぐ）。
    // 無償召喚を「本来のコストを支払ったものとして」扱う欄（BS36-X01・Q5935）は
    // コスト支払い召喚（pay:"cost"／"fieldCoresOnly"）との併用が矛盾するため判別共用体で塞ぐ
    | { pay: "free"; asPaidOriginalCost?: true }
    | { pay: Exclude<EffectPay, "free">; asPaidOriginalCost?: never }
) & (
    // picks＝枠ごとに異なる絞り込みで1枚ずつ選ぶ。picksOptional＝枠ごとに「選ばない」も選べる
    // （「〜1枚ずつを〜召喚できる」は「できる」が1枚ずつにかかる。BS38-CP08、2026-12-19 ユーザー確認 #1544）。
    // requireAllPicks＝すべての枠に重複なく対象が揃わなければ発揮・支払い自体できない（FCB08-9・CB08-039 Q13568）。
    // picks 無しの picksOptional / requireAllPicks は読まれず無言で消える組み合わせなので書けなくする
    | { picks?: CardPick[]; picksOptional?: never; requireAllPicks?: never }
    | { picks: CardPick[]; picksOptional: true; requireAllPicks?: never }
    | { picks: CardPick[]; picksOptional?: never; requireAllPicks: true }
)

export type MoveCardsAlsoFromZone = "trash" | "tegamoto" | "fieldMagic" | "tegamotoFaceDown"

export type MoveCardsOtherAction = MoveCardsCommon & MoveCardsCount & {
    // from:"tegamoto"／alsoFrom:"tegamoto"＝手元から（「手元かトラッシュにある〜を手札に戻す」BS37-018。#1514）
    // alsoFrom:"fieldMagic"＝フィールドに置かれたマジックも候補に加える（「手札/フィールドにあるマジックカードを破棄」BS48-049）
    // alsoFrom:"tegamotoFaceDown"＝表向き手元の pick 一致カードに加えて、裏向きの手元カードも候補に含めて除外する（BS49-037-3）
    // 配列指定（WSB-3・BS49-028-1）＝トラッシュ＋表向き手元＋裏向き手元など3ゾーン以上を横断して合計 count 枚まで選ぶ。tegamotoFaceDown には pick を当てない
    alsoFrom?: MoveCardsAlsoFromZone | MoveCardsAlsoFromZone[]
    pendingZone?: Runtime<"hand" | "trash" | "fieldMagic" | "tegamoto">
    exact?: true
    minCount?: number // upTo:true と併用して最小枚数を指定する（CB05-054-e1。0枚では払えない upTo）
    exColor?: Color
    downTo?: number
    handDiscardModApplied?: Runtime<true>
    ignoreBurstCondition?: Runtime<true>
    revealed?: Runtime<true>
    picked?: Runtime<number[]>
} & (
    // keyword＝どのキーワードの「残りを破棄」か（§4.2 E の置き換え判定。#1564）。
    // 読むのは from:"revealed" dest:"trash" の枝だけなので、それ以外では書けなくする
    // pay は配置・使用の枝だけ（召喚の枝の "free" は召喚以外の枝に書けない）
    // random は手札→デッキ下の裏向きランダム戻し専用（BS42-X04-2）
    | { from: "revealed"; dest: "trash"; keyword?: Keyword; repeatDone?: Runtime<true>; openedBurstDiscard?: true; pay?: never; random?: never; orderBy?: never } // repeatDone＝もう1度の発揮の中（内部用。keywordRevealRest thenRepeat をさらに起こさない。#1566）。openedBurstDiscard＝オープンした自分のバーストを効果文どおり「破棄する」形（BS14-053。単にトラッシュに置く形では書かない。破棄されたカードが burstReturnToHandOnSelfDiscard を持てば手札に戻せる確認を出す）
    | { from: "tegamotoFaceDown"; dest: "hand"; side?: never; keyword?: never; pay?: never; random?: never; orderBy?: never; picks?: never; picksOptional?: never } // 自分の裏向きの手元を中身を見て選び、手札に戻す（BS50-026-3）。pick は使えない
    | { from: "trash" | "hand" | "tegamoto" | "tegamotoFaceDown" | "revealed" | "deck"; dest: "excluded"; keyword?: never; pay?: never; random?: never; orderBy?: never } // トラッシュ/手札/手元/裏向き手元/オープン中/デッキ上のカードをゲームから除外（PlayerState.excludedCards。BS36-X03-2・BS43-XX01-2・BS47-021-1・G47-19 BS47-CP05・BS49-CP01-2）。from:"tegamotoFaceDown" は裏向きだけ除外（FW1-4 BS48-019・BS48-X02。pick・alsoFrom・side は validate:cards で落とす）
    | {
        from: "trash" | "hand" | "revealed" | "deck" | "fieldMagic" | "tegamoto"
        dest: "placeNexus"
        pay?: Exclude<EffectPay, "free">
        keyword?: never
        picks?: never
        picksOptional?: never
        random?: never
        orderBy?: never
    }
    | {
        from: "trash" | "hand" | "revealed" | "deck" | "fieldMagic" | "tegamoto"
        dest: "cast"
        pay?: "cost" | { fixed: number } // F54B-14（BS54-047）：固定コスト支払いでの即時使用
        castTiming?: "flash" // 指定時はそのタイミングの効果だけを使用する（F54B-14・BS54-047：フラッシュ効果）
        keyword?: never
        picks?: never
        picksOptional?: never
        random?: never
        orderBy?: never
    }
    | {
        from: "hand"
        dest: "deckBottom" | "deckTop"
        random: true
        pay?: never
        keyword?: never
        picks?: never
        picksOptional?: never
        orderBy?: never
    }
    | {
        // オープンしたカードをデッキへ戻す「残り」。orderBy:"deckOwner"＝戻す順番はデッキの持ち主が決める
        // （「オープンしたカードは相手が（好きな順番で）デッキの下に戻す」BSC31-028・029）。
        // 書かないときは今までどおり効果の使用者が決める（#1784）
        from: "revealed"
        dest: "deckTop" | "deckBottom" | "deckTopOrBottom"
        orderBy?: "deckOwner"
        pay?: never
        keyword?: never
        picks?: never
        picksOptional?: never
        random?: never
    }
    | {
        from: "hand" | "deck" | "revealed" // revealed＝オープン中のカードを裏向きで手元に置く（BSC34-006-2）
        dest: "tegamotoFaceDown"
        pay?: never
        keyword?: never
        picks?: never
        picksOptional?: never
        random?: never
        orderBy?: never
    }
    | {
        from: "hand"
        dest: "deckBottom"
        count: "all"
        downToOrLess: number // F51-22（BS51-060・Q8102・Q29881）：手札が downToOrLess 枚以下になるように非公開のまま好きな順番でデッキの下に戻す（0〜downToOrLess 枚を残す。超過中はキャンセル不可、以下になってからスキップ可）
        pay?: never
        keyword?: never
        picks?: never
        picksOptional?: never
        random?: never
        orderBy?: never
        revealed?: never
        downTo?: never
    }
    | {
        // deckTopOrBottom は from:"revealed" の「残り」専用（上の枝）。ここに書けると、デッキに戻したつもりの
        // カードが手札に入る（CB09-065-e3。moveCards の通常経路は deckTop/deckBottom しかデッキへ送らない）
        from: "trash" | "hand" | "deck" | "fieldMagic" | "tegamoto"
        dest: "hand" | "deckTop" | "deckBottom" | "tegamoto" | "activateBurst" | "trash" | "exMark" | "fieldMagic"
        pay?: never
        keyword?: never
        picks?: never
        picksOptional?: never
        random?: never
        orderBy?: never
    }
    | {
        from: "revealed"
        dest: "tegamoto"
        fillTo: number // 自分の手元が fillTo 枚になるまで、対象すべてを手元に置ける（Q26796：空き>=対象枚数なら全置き/全断り、空き<対象枚数なら空き枚数だけ選ぶか全断り。G47-10・BS47-048）
        pay?: never
        keyword?: never
        picks?: never
        picksOptional?: never
        random?: never
        orderBy?: never
    }
    | {
        from: "revealed"
        dest: "hand" | "tegamoto" | "activateBurst" | "trash" | "exMark" | "fieldMagic"
        fillTo?: never
        pay?: never
        keyword?: never
        picks?: never
        picksOptional?: never
        random?: never
        orderBy?: never
    }
    | (
        {
            from: "trash" | "hand" | "revealed" | "deck" | "fieldMagic" | "tegamoto"
            dest: "hand"
            pay?: never
            keyword?: never
            random?: never
            orderBy?: never
            slotPicked?: Runtime<(number | null)[]>
            slotAsking?: Runtime<true>
            picksQueue?: Runtime<string[]>
        } & (
            // dest:"hand" の picks（BS36-CP01・CP02）。枠ごとに別条件で1枚ずつ手札に加える。
            // picks 無しの picksOptional と、hand 以外の dest での picks は型で塞ぐ
            | { picks: CardPick[]; picksOptional?: never }
            | { picks: CardPick[]; picksOptional: true }
        )
    )
)

// 手札のスピリットカード1枚をオープンしてフィールドに置く（SJ19-03 創界神カオス。docs/design/PLACED_SPIRIT_CARDS.md §2）
export type MoveCardsKimeraAction = MoveCardsCommon & {
    from: "hand"
    dest: "kimeraCards"
    count: 1
    countCounter?: never
    costBudget?: never
    side?: never
    alsoFrom?: never
    pendingZone?: never
    minCount?: never
    upTo?: never
    downTo?: never
    pay?: never
    keyword?: never
    picks?: never
    picksOptional?: never
    random?: never
    orderBy?: never
}

export type MoveCardsAction = MoveCardsSummonAction | MoveCardsOtherAction | MoveCardsKimeraAction
