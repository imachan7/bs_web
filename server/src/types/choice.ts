// 選択待ち（PendingChoice）と、中断した処理の再開情報（ResumeFrame）。2026-09-28 に type.ts から切り出した（type.ts が re-export）。

import type { CardInstance, CardType, Color, DestroyContext, FamilyFilter, GameState, Keyword, MagicEntryDef, PaySource, PlayerId, RebirthDef, ResolvedTargetFilter, SymbolMark } from "../type"
import type { EffectAction } from "./effectAction"
import type { EffectPay } from "./effectPay"
import type { GameAction } from "./gameAction"
import type { SummonEffectRef } from "./summonEffectRef"
import type { FieldEvent } from "./fieldEvent"
import type { HandSummonBeforeResolved } from "./handSummonBefore"

// バースト判定1回ぶん（fireBurstOnEvent の引数そのまま。再開スタックに載せるので実体参照を持たない）
// マジック使用時の誘発（ownMagicUsed／opponentMagicUsed）で、コストを払った時点に決めた発生源と効果。
// 効果の解決後に、これだけを処理する（決めた後に場に出たものは入らない）
export type MagicUsedDecision = {
    own: { key: string; label: string; frame: Extract<ResumeFrame, { kind: "action" }> }[]
    opponent: { key: string; label: string; frame: Extract<ResumeFrame, { kind: "action" }> }[]
}

export type PresentedHandCard = { cardId: string; count: number }

// 手札/トラッシュのカード自身による召喚の確認待ち1枚分（PendingChoice.handFreeSummon と、
// 中断をまたぐ再開フレーム attackEndedZoneFreeSummonInternal が共有する。#1343）
// pay で支払い方法を明示する（SHINKOURIN_PARTS §2）。
// returnCostPaid＝アタッカーを手札に戻すコストを払い済み（先の候補の召喚が失敗しても、
// 次の候補では戻し直さない。#1343）
export type HandFreeSummonInfo = {
    pid: PlayerId
    cardId: string
    zone?: "hand" | "trash" | "tegamoto" | "tegamotoFaceDown"
    trashCardId?: string // 手札（cardId）とトラッシュ（これ）のどちらから召喚するかを選ぶ待ち（BSC31-X03-1）
    pay: EffectPay
    then?: EffectAction
    thenTargetInstanceId?: string
    destroyBraveInstanceId?: string
    returnOpponentSpiritAsCost?: true
    beforeSummon?: HandSummonBeforeResolved // 転醒編の手札誘発召喚の、召喚前に付く処理・条件（handSummonBefore.ts）
    returnOpponentSpiritId?: string
    attackerInstanceId?: string
    returnAttackerAsCost?: true
    returnCostPaid?: true
    oncePerEvent?: true
    oncePerTurnByName?: true // 同名カードにつきターンに1回（CB07-051・FCB07-12）
    onceEffectId?: string // oncePerTurn.ts の onceByNameUsed（カード名＋効果ID）でターン1回を数える（trashSummonAtStep の onceScope:"name"。CB10-016）
    summonedBy?: string // 召喚した個体の summonedBy に記録する値（「このスピリットの効果で召喚していたとき」の区別。BS51-021-2）
    ignoreSummonCondition?: true // 召喚条件を無視して召喚する（WSB-7・BS49-078-e1）
    // 同じ出来事で候補すべてを順に提示する（ライフ減少時の手札無償召喚。BSC24-003-1）。
    // 召喚できても辞退しても残り候補へ進む（辞退は declineHandFreeSummon、召喚後は applyHandFreeSummon が続ける）
    summonAllCandidates?: true
    // 断った・召喚できなかったときに、相手の効果での破棄をそのまま実行する（zone:"tegamotoFaceDown"。zones/tegamotoLeave.ts）
    discardOnDecline?: { effectOwnerPid: PlayerId; sourceName: string; srcColors?: Color[]; srcType?: CardType }
    remainingZoneCandidates?: Omit<HandFreeSummonInfo, "remainingZoneCandidates">[]
}

// アタック時・ブロック時の効果を1つ解決するたびに集め直す（#1090。確定規則：先の効果で Lv が
// 上がって新しく条件を満たした効果も、残りと一緒に順番の候補に入る。一度出た効果は二度出ない）。
// 集め直しに要るのは「どの宣言の列か」と「すでに出た効果」だけなので、個体の実体参照は持たず
// instanceId で運び、集め直す時点で場から引き直す（場を離れていたら集め直さない）
export type TriggerRecollect = {
    kind: "attack" | "block"
    attackerPid: PlayerId
    attackerInstanceId: string
    coAttackerInstanceIds?: string[] // attack のとき。同時アタックの2体目以降（BS49-X08・BS50-X03）
    blockerPid?: PlayerId // block のとき。ブロッカーの持ち主（強制ブロックではアタッカー側のこともある）
    blockerInstanceId?: string // block のとき。ブロッカー無しで確定した場合は無い
    blockerInstanceIds?: string[] // block のとき。【連刃】の2体を含むブロッカー全員（1体が場を離れても集め直しを止めない）
    directed: boolean // 指定アタック（『バトル時』の集め方が変わる）
    attackerNotExhausted?: true // 無限刃の指定アタック等、アタック宣言時に疲労しなかった
    coAttackerNotExhaustedIds?: string[] // 同時アタックの2体目以降でアタック宣言時に疲労しなかった個体
    exhaustedInstanceIds?: string[] // block のとき。ブロック宣言で疲労した個体（追加ブロッカーを含む）
    // すでに出た効果の識別子（発生源の instanceId と効果エントリ id の組＝CollectedTrigger.firedKey）。
    // グループ化の key はカード単位なので別に持つ
    firedKeys: string[]
    // 宣言の時点でフィールドにあった instanceId（両プレイヤー、合体中のブレイヴはブレイヴ自身）。
    // 集め直しで足すのはこの中のカードの効果だけ。宣言後にフィールド外から出たカード
    // （直接合体させたブレイヴ等）の『アタック時』『ブロック時』効果はそのアタックでは出ない
    // （2026-12-12 ユーザー提供の裁定）
    presentAtDeclare: string[]
    // 1グループ以上解決し終えた後の再開かどうか。宣言直後の最初の再開では集め直さない
    // （まだ何も解決しておらず、新しく条件を満たすものは無い）
    afterResolve?: true
}

export type BurstDestroyedMember = { type: CardType; colors: Color[]; cost: number; families: string[]; name: string; namesAs?: string[] }
export type BurstDestroyedCond = { colors?: Color[]; minCost?: number; family?: FamilyFilter; nameContains?: string }

export type EventBurstCheck = {
    pid: PlayerId
    event: FieldEvent
    subject?: { pid: PlayerId; cardId?: string }
    colors?: Color[]
    targetInstanceId?: string
    info?: { gainerPid?: PlayerId; summonSourceType?: CardType; fromKourin?: true; trashCountAtDeclare?: number; count?: number; countAfter?: number; lifeReduced?: number; byOpponentEffect?: boolean; vanishedByOpponentEffect?: boolean; destroyedBp?: number; costs?: number[]; members?: BurstDestroyedMember[]; lifeLossByNoOwnBurst?: boolean; destroyBurstForbiddenBy?: PlayerId; burstForbiddenFor?: PlayerId; burstEffectDeniedFor?: PlayerId | "both"; destroyedCardIds?: string[]; summonedInstanceId?: string; summonedByEffectId?: string; byEffect?: true | undefined; sourceInstanceId?: string; destroyedOwnerPid?: PlayerId; destroyer?: { pid: PlayerId; sourceType: CardType; families: string[] }; attacker?: { kind: CardType; families: string[]; names?: string[] } } // vanishedByOpponentEffect＝この出来事に相手による消滅が含まれる（alsoOnVanishByOpponent のバーストだけが読む。BSC15-005）
    // 確認を後回しにしたとき、条件を満たした時点でセットされていたカード（null＝セットなし）。確認の時点で違えば発動しない
    // （条件の後にセットしたバーストは、その条件では発動できない。BURST.md §1.4）
    setCardId?: string | null
    // この判定で見るバーストの出所（省略＝セット済みと手札の両方。resolveInOrder の askOrder で
    // 選ばれた側だけを再開するときに付ける。両方をもう一度集め直さないための印）
    source?: "set" | "hand" | "tegamotoFaceDown" | "trash"
    // 手札のバースト（Uハンド）の候補を絞った残り（確認で断られた分を除く）。省略時は手札全体から集め直す
    handCardIds?: string[]
    // 裏向き手元のバースト（BS49-023）の候補を絞った残り（確認で断られた分を除く）。省略時は裏向き手元全体から集め直す
    tegamotoFaceDownCardIds?: string[]
    // トラッシュのバースト（CB10-029）の候補を絞った残り（確認で断られた分を除く）。省略時はトラッシュ全体から集め直す
    trashCardIds?: string[]
}

// バーストのカードの出どころ。thenPay・発動コストの「手札にあるカード」のコスト増減（BS18-060）は
// hand のときだけ効くので、出どころなしを許さず必ず運ぶ（#1626）
export type BurstOrigin = "set" | "uHand" | "hand" | "trash" | "revealed" | "tegamotoFaceDown" // uHand＝【Uハンド】宣言（スロットに触れない）、hand＝手札からバーストエリア経由の直接発動、tegamotoFaceDown＝裏向き手元からの宣言（BS49-023）
// burstFinish フレームの経路。宣言の適用（uHand・trash・tegamotoFaceDown はスロットに触れない）と直接発動（エリア経由で後始末する）と
// 手札のバースト効果の発揮（発動ではない）で後始末が違うので、経路ごとに出どころを持つ
export type BurstFinishOrigin =
    | { route: "declared"; origin: "set" | "uHand" | "hand" | "trash" | "tegamotoFaceDown" }
    | { route: "direct"; origin: BurstOrigin }
    | { route: "handUse" }

// 発動を宣言したバースト（BURST.md §1.4「宣言と適用は別の時点」）。適用は applyDeclaredBursts が、以降に解決する効果が無くなってから行う。
// 効果の条件・発揮できない・税は適用の時点で判定するので、ここには出来事の情報だけを持つ
export type DeclaredBurst = {
    pid: PlayerId
    cardId: string
    event: FieldEvent // 一致したバースト効果の event
    origin: "set" | "uHand" | "hand" | "trash" | "tegamotoFaceDown" // uHand＝【Uハンド】で手札から、hand＝条件無視の遅延発動で手札から（BS38-X06）、trash＝破棄されたセット中のバースト（BS28・BS34-054-3）、tegamotoFaceDown＝裏向き手元から（BS49-023）。いずれも適用・後始末はスロットを見ない
    ignoreCondition?: true // 条件無視で宣言したバースト（BS38-X06。適用時に出来事の情報を読まない）
    cardOwnerPid?: PlayerId // 発動者（pid）とカードの持ち主が異なる場合の持ち主（BS34-054-3）。省略時は pid
    ownTrashActivation?: true // トラッシュにあるカード自身の効果（burst.allowFromTrash）で宣言した。origin:"trash" は別のカードの効果での発動とも共用なので分ける
    stayInTrash?: true // 発動したカードをトラッシュから移動させない（自己移動・thenPay・手札戻しを抑止。Q5714・Q5716・Q5717）
    targetInstanceId?: string
    destroyedCardId?: string // destroyedAsTarget：破壊されたスピリットの cardId（トラッシュには cardId でしか残らない）
    destroyedCardIds?: string[] // destroyedAsTarget で同時に2体以上破壊されたとき、その全員の cardId（戻す1枚は持ち主が選ぶ。SD23_PLAN 013-1）
    alsoDraw?: true // alsoDrawIfDestroyedColor を宣言の時点の色で判定した結果
    eventCost?: number // GameState.burstEventCost へ、適用の直前に立てる
    eventColors?: Color[]
    lifeDamagerId?: string
    members?: BurstDestroyedMember[]
    eventCount?: number // opponentHandAdded：増えた枚数。適用の直前に placeCores.countCounter:"burstEventCount" の count へ置き換える
    maxEventCount?: number // opponentHandAdded：1度に増えた最大枚数（別々の効果で1枚ずつ増えた分は足さない Q7058。withBurstEventCount が burstEventCountAtLeast を真偽へ解決する）
    lifeReduced: number // 自分のライフ減少後バーストで減ったライフの数（それ以外・ignoreCondition は 0）。適用の直前に withLifeReducedCount で展開する（BS40-088）
    destroyedBp?: number // 破壊後バーストの出来事で破壊されたスピリットの BP（同時破壊は最大値）。destroyedMinBp を適用時に見るため値で運ぶ
    summonSourceType?: CardType // opponentSummonEffectResolved：発揮されていた『召喚時』効果の発生源の種別（BSC17-006-2。適用の直前に if 条件へ解決する。F6）
    summonedInstanceIds?: string[] // opponentEffectSummoned：その効果で召喚されたスピリット/ブレイヴの個体ID（BS39-009。適用の直前に filter.eventTargets へ束縛する）
    summonedByEffectId?: string // opponentEffectSummoned：同じ効果の解決で複数体召喚された分だけを summonedInstanceIds へ合流させるための effectId（派生召喚は別 effectId なので混ざらない。Q6224）
    alsoOnSource?: {
        addedEvent: "ownLifeDamaged" | "ownSpiritDestroyedOrVanishByOpponent" | "opponentAttacked" | "opponentSpiritSummonEffectResolved"
        recheckOnApply?: true
        selfSetImmune?: true
        lifeAs?: { name: string; life: number }
    } // ownSetBurstAlsoOn や burst.alsoOnWhileSetImmune で追加された条件により宣言したときの情報（解決直前の生存再検証・lifeAs に使用。BS38-CP06・CB10-030）
    effectDenied?: true // denyBurstEffect（CB12-018 Q14058）：発動はできるがバースト効果を発揮できない（カードはトラッシュへ行き発動後誘発は起きる）
}

// 効果コストの支払い待ちを断ったとき（#1118：払う欄の「やめる」＝発動しない）の後始末。
// 支払い待ちを立てる前に付けた印や、ゾーンから出したマジックを、断った時点で戻すために明示で運ぶ。
// 相手視点では effectCostPay ごとマスクする（view.ts）
export type CostPayDecline = {
    revertOnce?: { instanceId: string; effectId: string; oncePerGameName?: { pid: PlayerId; name: string }; oncePerGameKeyword?: { pid: PlayerId; keyword: Keyword } } // 「ターンに1回」の消費（pay の onceRevert）
    kyoshu?: { instanceId: string; used: number; keyword?: "kyoshu" | "daikyoshu" } // 【強襲】/【大強襲】の使用回数を支払い待ち前の値へ戻す
    assistNexusInstanceId?: string // 肩代わりで疲労させたネクサスを回復状態へ戻す
    restoreSummonEffectInstanceId?: string // markSummonEffectResolved で付けた resolved を外す発生源
    magicReturn?: {
        cardId: string
        to: "hand" | "trash" | "tegamoto" | "deck" | "revealedFail" // revealedFail＝公開マジックの払えなかったときの行き先（revealAction の failDest と同じ）
        srcPid?: PlayerId // tegamoto の持ち主（省略＝支払うプレイヤー）
        orHand?: true
        fromDeck?: true
    }
    magicFreeUseInstanceId?: string // 無償使用の回数（magicFreeUseCount）を1戻す
    restoreUTriggerHitter?: string // 【Uトリガー】の打撃者を戻す（ガードで消した分）
    drawnSeedEffectId?: string // payThenResolve が先に置いた effectDrawnByUse の種を消す
    magicNegateDecline?: NonNullable<PendingChoice["magicNegate"]> // F5253-38（BS53-072）：手札からのコスト支払い無効化を支払い待ちでやめたとき、無効化せず相手のマジックを続ける
}

// 効果解決中のプレイヤー選択（v1は対象選択のみ）。resolveAction が候補2件以上のときに
// requestChoice 経由でセットし、GameAction "resolveChoice" で消費される。
// queue は、選択待ち中に中断された「同一トリガー内の残りエントリ」を直列化したもの
// （fireTrigger / resolveMagic のエントリループが積む。selfInstanceId から self を復元して再開する）。
// 選択肢に並べるカードの置き場（札の見出しに出す）
export type OptionCardZone = "hand" | "trash" | "tegamoto" | "tegamotoFaceDown" | "field" | "kourinOrigin" | "burst" | "reveal"
// 転醒候補1枚ごとに画面へ渡す情報（裏のカード・転醒名・コア移動後のLv/BP・コア移動・支払い・消滅するか・個体ID）
export interface RebirthOptionInfo {
    backCardId: string
    rebirthName: RebirthDef["name"]
    afterLevel: number
    afterBp: number | null
    coresText: string
    payText: string | null
    willDeplete: boolean
    instanceId: string
}
// note は、カード名だけでは区別できないときに置き場の代わりに出す短い文字（「コア3個」「コスト-1」など）
// effectNote は、カードを押したときの効果欄の先頭に1行添える注意書き（今の Lv で働かない効果の案内など）
export type OptionCard = { cardId: string; zone: OptionCardZone; note?: string; effectNote?: string; rebirth?: RebirthOptionInfo }

// 相手のバーストの発動を無効にするかの待ち（BS21-052 の異合破壊／magicNegate alsoBurst の確認／BS49-019-2 の裏向き手元除外破棄／FW1-24 の手札召喚）。
// 断ったとき・破棄できなかったときは resume で本来の発動を（確認済みとして）続ける
export type BurstNegateResume =
    | { kind: "confirm"; original: PendingChoice; option: string }
    | { kind: "card"; origin: BurstOrigin; ignoreCondition: boolean; via?: "kido"; viaSourceType?: CardType; targetAll?: true; treatOwnLifeAs?: number; burstTrackId?: string; suppressionId?: string; unpreventableByOpponent?: true }
    | { kind: "declare"; record: DeclaredBurst }

export interface BurstNegateInfo {
    burstPid: PlayerId
    cardId: string
    magicNegateSourceId?: string // magicNegate(alsoBurst:true) の確認待ちのときだけ発生源 instanceId を持つ（BS36-XX01）
    excludeTegamotoFaceDown?: { effectId: string; remaining: number; pickedIndices: number[]; origin: BurstOrigin } // F49-9（BS49-019-2）：裏向き手元から除外する枚数選択待ち
    handSummon?: { effectId: string; cardId: string; origin: BurstOrigin } // FW1-24（SD51-X03）：手札から固定コストで召喚して宣言バーストを破棄するかの確認待ち。cardId は召喚する手札のカード
    resume: BurstNegateResume
}

export type FlashTaxTarget =
    | { kind: "declared"; declared: Extract<ResumeFrame, { kind: "declaredFlashUse" }> }
    | {
          kind: "effect"
          pid: PlayerId
          again: EffectAction
          selfInstanceId: string | null
          sourceCardId?: string
          needAfterCores?: number // 払った後に残す・さらに払う使用コスト（写しで canPayMagicCost を確かめる）
          onDecline?: EffectAction // やめたときの後始末（オープンしたカードの不発先など）
      }

export interface PendingChoice {
    pid: PlayerId // 選択するプレイヤー
    recordScope?: string
    waitingEvent?: string // 中断した時点の GameState.waitingEvent（再開で戻す）
    effectId?: string // 中断した効果の id（再開で GameState.resumeEffectId へ戻す）
    effectDefId?: string // 中断した効果の、カードの効果の番号（EffectDef.id。effectId は解決1回ごとの番号で、これとは別）。画面が効果文の節を引く
    burst?: { pid: PlayerId; cardId: string } // 中断した効果がバースト効果そのものだったか（再開時に GameState.resumeBurst へ戻す）
    alreadyActivated?: true // 予約の解決中の中断（resumeAlreadyActivated へ戻す）
    flashEffect?: true // 中断した効果がフラッシュ効果だったか（再開時に GameState.flashEffect へ戻す）
    confirmTargetInstanceId?: string // confirm を承認したら resolveAction に渡す効果の対象（イベント対象）
    sourceCardId?: string // 画面で「どのカードの効果か」を出して効果文を見られるようにするため（選ぶ本人にだけ送る。2026-11-12 ユーザー要望）
    effectSource?: { type?: CardType; extraSourceTypes?: CardType[]; colors?: Color[]; instanceId?: string; usedVia?: string; paidWithSoulCore?: true; soulCoreAtLeave?: true; treatOwnLifeAs?: number; burstTrackId?: string; fromGrandwalkerSkill?: string; denyBurstEffect?: PlayerId | "both"; unpreventableByOpponent?: true } // 中断した効果の発生源の種別・色・個体（個体は fieldEvent で self と別になる。#682）。再開時に渡し直す（渡さないとマジックの効果が種別なしで続き、耐性や封印された魔導書が効かない）。usedVia＝バースト thenPay の使用経路（支払い待ちを挟んでも if の magicUsedVia 判定が読めるように運ぶ。BS29-078）
    kind: "target" | "option" | "card" // target=フィールド上のインスタンスから選択／option=固定の選択肢ラベルから選択／card=自分の手札かトラッシュのカードから選択
    prompt: string // クライアント表示用の説明文（日本語）
    candidates: string[] // kind:"target" のとき使用する候補instanceId（kind:"option"/"card"のときは空配列）
    options?: string[] // kind:"option" のとき選択肢ラベル一覧（表示ラベル＝そのまま値として使う）
    leadOptions?: number // kind:"option" で候補が多いとき、最初に出す先頭の件数（残りは「ほかの候補から選ぶ」で絞り込み一覧に切り替える）。相手視点ではマスクする
    optionCards?: (OptionCard | null)[] // 選択肢がカードのときは必ず付ける（名前だけでは効果が分からない）。options と同じ並び・同じ数で、カードの付かない選択肢（「配置しない」など）は null（相手視点ではマスクする）
    cardZone?: "hand" | "trash" | "tegamoto" | "reveal" | "deck" | "burst" // kind:"card" のとき必須：どのゾーンから選ぶか（reveal=GameState.revealedCards の公開ゾーン）
    cardOwner?: PlayerId // kind:"card" のとき必須：ゾーンの持ち主（今回は常に pid 自身のゾーン＝pidと同値）
    cardIndices?: number[] // kind:"card" のとき必須：cardZone配列内の選択可能インデックス
    // （cardZone:"reveal" のときは GameState.revealedCards.cardIds のインデックス）
    cardIds?: string[] // cardZone:"deck" のとき cardIndices に対応するカード（viewFor が選ぶ本人の view にだけ付ける。相手には渡らない）
    orderPick?: { keys: string[]; cardIds: string[] } // デッキへ戻す順番の選択（#1784）。keys は instanceId か手札・公開ゾーン・デッキの位置を文字列にしたもの、cardIds は表示用で keys と同じ並び。この欄の有無が画面の並べ替え欄の唯一の合図で、答えは resolveChoice の order で1回に全部返す。cardIds が空文字のものは伏せたバーストで、画面は裏面と「バースト」の名前だけ出す。相手視点ではマスクする（手札・デッキの中身が漏れるため）
    keepZonePick?: { handIndices: number[]; selectedHandIndices: number[]; tegamotoIndices: number[]; selectedTegamotoIndices: number[]; tegamotoFaceDownIndices: number[]; selectedTegamotoFaceDownIndices: number[]; kimeraIndices: number[]; selectedKimeraIndices: number[]; ownerPid: PlayerId } // keepAndReturnRest（BS43-X04）：盤面の対象選択と並行して相手の手札・裏向きの手元（どちらも裏向き・カードIDは送らない Q7046）・表向きの手元・フィールドに置かれたスピリットカード（kimeraCards）を選ぶ欄。相手視点ではマスクする
    optional: boolean // true ならスキップ（選ばない）可
    selectedCardIndices?: number[] // kind:"card" のトグル選択で「いま選ばれている」手札のインデックス（cardIndices にも入れておき、もう一度選ぶと外れる。相手視点ではマスクする）
    selectedIds?: string[] // kind:"target" のトグル選択で「いま選ばれている」候補（クライアントが選択済みとして描く）。
    // 候補（candidates）には選択済みのものも入れておき、もう一度クリックすると選択が外れる。
    // 相手視点ではマスクする（maskPendingChoiceForOpponent）
    counter?: { label: string; current: number; max: number } // トグル選択の「選んだ量／上限」。クライアントが選択バーに目立つ表示で出す（prompt の文章には埋め込まない）。例：{ label: "BP合計", current: 3000, max: 10000 }・{ label: "戻す", current: 1, max: 2 }。相手視点ではマスクする
    skipLabel?: string // 「選ばない」ボタンの文言の差し替え。トグル選択の「これで破壊する」のように、
    // スキップが**中止ではなく確定**を意味するときに使う（未指定なら「選ばない」）
    stepper?: true // kind:"option" 限定：選択肢を**ボタンの列ではなく −／＋ の増減表示**で選ばせる
    // （options は "0"〜"N" のような数値ラベルの昇順で渡す）。個数を決めるだけで「どれを選ぶか」に
    // 意味が無く、候補数が多くなりうるものに使う（BS10-103グロウイングソード＝トラッシュに置くコアの数）。
    // 送られてくる値は従来どおり options のラベルそのものなので、サーバー側の解決は kind:"option" のまま
    resolveOnSkip?: true // kind:"card" / kind:"target"：スキップされたときも action を（選択なしで）解決する。
    // 「手札を好きなだけ破棄する」のように、**選び終わってから後処理がある**効果で使う。
    // 既定（未指定）はスキップ＝何もせず終了（従来どおり。BS08堕天使ミカファール）
    declineAction?: EffectAction // 断ったとき（option 未選択）に代わりに解く効果。confirm と組む（seimeiReplace）
    lifeDamageReplace?: true // lifeDamageReplace（ライフを動かさない置換）の発動確認の印。「発動する」を選んだら、答えを lifeDamageResolve フレームの settle.executed へ載せる（F12①）
    confirm?: true // 「〜できる」効果の発動確認（kind:"option" 限定）。選択肢は1つだけで、
    // **選んだラベルを chosenOption として action に渡さない**（渡すと選択肢を解釈するアクションが誤動作する）。
    // スキップ＝発動しない。EffectDef.triggered.optional が true のときに fireTrigger が立てる
    magicNegate?: {
        // マジックの無効化（kind:"magicNegate"）の確認待ち。**これが立っているときは action を解決しない**。
        // 「無効にする」を選べばコストを払ってマジックの効果を捨て、選ばなければ中断していた解決を続ける
        // （doResolveChoice が resolveMagicEffects を呼び直す）。BS02鏡の回廊Lv2／今後の【氷壁】
        casterPid: PlayerId // マジックの使用者
        cardId: string
        timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter"
        targetInstanceId: string | undefined
        eventTargetInstanceId?: string // 【トリガーカウンター】の出来事の主語（timedEffect target:"event" 用）。確認を挟んでも失わないよう再開側へ運ぶ
        // 無効化する側。場＝コストの支払い元の個体、手札＝割り込み【アクセル】（BS37-X03。確認後に手札のこのカードを再検証して使う）
        source: { from: "field"; instanceId: string; effectId: string } | { from: "hand"; handIndex: number; cardId: string; effectId: string } | { from: "handNegate"; handIndex: number; cardId: string; effectId: string } | { from: "handKourin"; cardId: string; effectId: string } // handKourin＝手札のこのカードを《煌臨》で重ねて無効にする（BS43-RVX06-2。選択肢は重ねる先ごと）／handNegate＝magicNegate(fromHand) で手札からオープンして無効にする（BS50-X03）
        paidCost: boolean // 使用者が「コストを支払って」使用したか（BS11-X05 魔導双神ジェミナイズ用。中断をまたいで持ち回す）
        paidWithSoulCore?: true // 使用コストの支払いに[ソウルコア]を使った（部品 C）
        soulCoreTrashed?: true // 使用コストの支払いで[ソウルコア]がトラッシュに置かれた（BS34-X03-1）
        triggers: MagicUsedDecision
        hitCardId?: string // 【トリガーカウンター】が参照するヒットしたカード
        isUse?: true // 【分散】の印（「使用」から来たときだけ立つ）。確認を挟んでも失わないよう、再開側へこの欄で運ぶ
        magicEntries?: MagicEntryDef[] // 使用決定時点で捕捉した効果エントリの一覧（選んだ側だけ。BS32-X05-1・#1213）
        useZone?: "hand" | "tegamoto" // 使用したカードの出どころ（handUseNegate の範囲判定・無効時の破棄先。BS49-X05）
        taxFrom?: import("./useFrom").UseFrom // 使用税を見る場所。useZone と違い、手元の表向き・裏向きを分ける（BS50-080）
        declinedNegateKeys?: string[] // すでに「無効にしない」と答えた発生源（instanceId:effectId）。次の無効化候補を出すために運ぶ
        accel?: { effectId: string; magicUseId: string; summonInsteadOfTegamoto?: true; repeatSourceId?: string; passFlash?: true } // 【アクセル】使用への割り込み無効化（BS41-RV008-3。Q6617）
        handUse?:
            | { kind: "kourin"; targetInstanceId: string; mode: import("../type").KourinMode; passFlash: boolean }
            | {
                  kind: "shinsoku"
                  handIndex: number
                  paySources?: PaySource[]
                  level?: number
                  substituteInstanceId?: string
                  discardHandIndices?: number[]
                  braveTargetInstanceId?: string
                  altSummonNexusInstanceIds?: string[]
                  shinsokuAssistInstanceIds?: string[]
                  exReductionTrashIndices?: number[]
                  paySoulCoreFromReserve?: boolean
                  placeSoulCoreFromReserve?: boolean
                  sokuFreeChoice?: boolean
                  extraDiscardHandIndices?: number[]
                  extraExcludeTrashIndices?: number[]
                  payOffInstanceId?: string
                  fromTegamoto?: boolean
                  cores?: number
                  millDeckCount?: number
                  oppReserveCores?: number
                  useOptionalCost?: number
                  modeArg?: import("../../../shared/rules/summonMode").SummonMode
                  flashTrashExcludeIndices?: number[]
              }
            | { kind: "handFreeSummon"; info: HandFreeSummonInfo }
            | { kind: "handDiscardSelf"; effectId: string; handIndex: number; passFlash: boolean }
            | { kind: "change"; effectId: string; from: "hand" | "tegamoto"; swapMode: import("./effectActionChange").ChangeSwapMode; magicUseId: string; passFlash: boolean; outerEffectId?: string }
            | {
                  kind: "tegamotoLifeGuard"
                  cause: "effect" | "attack"
                  effectAction?: Extract<EffectAction, { tegamotoGuardDecided?: true }>
                  actorPid?: PlayerId
                  selfInstanceId?: string | null
                  attackerPid?: PlayerId
                  attackerInstanceId?: string
                  usedExcludeRecordIds: number[]
                  candidateLabel: string
              }
    }
    actionTaxNegate?: {
        // 特定動作への割り込み税・無効化（kind:"actionTaxNegate"）の確認待ち。action は解決しない（N4）
        defenderPid: PlayerId
        sourceInstanceId: string
        effectId: string
        casterPid: PlayerId
        casterSelfInstanceId: string | null
        casterSourceCardId?: string
        casterSourceColors?: Color[]
        casterSourceType?: CardType
        casterSourceInstanceId?: string
        action: Extract<EffectAction, { type: "endAttackStep" | "endAttackStepAfterBattle" | "endCurrentStep" }>
        checkedIds: string[]
    }
    // 手札/トラッシュのカード自身による召喚の確認待ち（kind:"freeSummonFromHand" 等）。
    // **action は解決しない**。選べばそのカードを召喚する
    handFreeSummon?: HandFreeSummonInfo
    trashFreeSummon?: {
        // 手札から破棄されてトラッシュに置かれたカード自身による召喚
        // （kind:"freeSummonFromHandOnDiscarded"）の確認待ち。**action は解決しない**。
        // 選べばトラッシュのそのカードを pay の方法で召喚する（BS09-025・BS14-040・BS36-056・BS45-032）
        pid: PlayerId
        cardId: string
        trashIndex: number
        pay: EffectPay
        then?: EffectAction
        oncePerTurnByName?: true // 召喚すると答えたときに、同名のターン1回を使ったことにする（BS55-059）
    }
    reviveNexusConfirm?: {
        // ネクサス版 reviveOnDestroy（scope:"ownNexus"）の確認待ち。action は解決しない。
        // 選べば発生源ネクサスを疲労させて破壊待機中のネクサスを疲労状態で場に残し、
        // 選ばなければ見送っていた破壊が destroyNexusCommit の再開で行われる
        pid: PlayerId
        instanceId: string
        sourceInstanceId: string
        effectId: string
    }
    revivePickMany?: {
        // reviveOnDestroy.pickMany の選択待ち（action は解決しない）。bodies＝戻す体のトグル、cards＝破棄する手札のトグル、core＝支払うコア1個。
        // bodies を確定したあと cards の chosenIds に選んだ体を持ち越す。mode:"bounce" はバウンス／手元／除外の同時離脱用
        pid: PlayerId
        sourceInstanceId: string
        effectId: string
        phase: "bodies" | "cards" | "confirm" | "core"
        chosenIds?: string[]
        context?: DestroyContext
        mode?: "destroy" | "bounce"
        declined?: string[]
        order?: string[]
        queueEvent?: string // 誘発の列の中の項目として選んでいる（F3435-32・#2607②）。終わっても flushBounces へ戻らない
    }
    reviveLifeDistribute?: {
        // reviveOnDestroy.cost.ownLifeAnyToLeaving（FC2-5b・CB02-X06-2）のライフコア配分選択待ち（action は解決しない）
        pid: PlayerId
        sourceInstanceId: string
        sourceCardId: string
        effectId: string
        mode: "destroy" | "bounce"
        placedIds: string[]
        placedTotal: number
        declined?: string[]
        order?: string[]
        context?: DestroyContext
        queueEvent?: string // 誘発の列の中の項目として配分している（F3435-32・#2607②）。終わっても flushBounces へ戻らない
    }
    activateCostPick?: {
        // 起動能力（kind:"activated"）の選択式コスト（疲労させる自分のスピリット／破棄する手札1枚）の選択待ち。
        // **action は解決しない**。答えを持って doActivateAbility をやり直す（コストも「ターンに1回」の消費も
        // まだ済んでいないので、選び直しで二重に払うことはない。#1269）
        instanceId: string // 起動能力を持つ個体
        effectId: string
    }
    reviveCostPick?: {
        // 「フィールドに残る」のコストの「使う1体／1つ／1枚」の選択待ち（action は解決しない）。
        // 復活の確認（reviveConfirm）に「復活させる」と答えたあとに立つ。選んだ対象でコストを払って復活が確定する
        pid: PlayerId
        instanceId: string
        effectId: string
        sourceInstanceId: string
        context?: DestroyContext
        costOptions?: { label: string; cardId?: string; soulFromLife?: boolean; kourinOriginKey?: string; replaceVoidCoreWithDraw?: boolean; afterCostPaid?: true }[] // alsoFromTegamoto の破棄元選び／ライフの[ソウルコア]選択／ボイドコア増加のドロー置換選択（kind:"option"）。soulFromLife あり＝ライフの[ソウルコア]選択、replaceVoidCoreWithDraw あり＝F52A-6 任意ドロー置換選択、cardId なし＝手札から、あり＝手元のそのマジック
        pickedCardIndices?: number[] // trashCardsToHand（count: number）・handDiscardMany で複数枚選ぶ途中の選択済みインデックス
    }
    reviveDestination?: {
        // 復活で手札に入ったカードの行き先の選択（action は解決しない）。options は["手札に残す","デッキの上に置く"]
        pid: PlayerId
        cardId: string
        bounceRedirect?: true // 手札を選ぶと opponentBounceToDeckBottom でデッキの下へ戻る（場を離れる前に判定して運ぶ）
    }
    bounceStayChoice?: {
        // 手札・デッキに戻る予定の個体を、任意の reviveOnDestroy（alsoOnReturn＋optional）で残すかの確認（action は解決しない）
        pid: PlayerId
        instanceId: string
        sourceInstanceId: string
        sourceCardId: string
        effectId: string
        declined: string[] // この回の戻しで既に断った `${instanceId}:${sourceInstanceId}:${effectId}`
        order?: string[]
        soulChoice?: true // 「残る」に答えたあとの、ライフの[ソウルコア]を含めるかの選択待ち（cost.ownLifeOneToSelf。#2398）
        queueEvent?: string // 誘発の列の中の項目として確認している（F3435-32・#2607②）。答えたあとは flushBounces へ戻らず、列の残り（再開スタック）が続く
    }
    bounceRedirectChoice?: {
        // 手札に戻る予定の個体をコスト支払い等でデッキの上/下/除外へ振り替えるかの確認（globalConstraint bounceRedirect。action は解決しない）
        pid: PlayerId
        sourceInstanceId: string
        sourceCardId: string
        effectId: string
        targetIds: string[]
        to: ("deckTop" | "deckBottom" | "excluded")[]
        cost?: EffectAction
        order?: string[]
    }
    bounceRedirectOrder?: {
        // 手札行きがデッキの上/下へ振り替わった複数体の順番選択（action は解決しない）。
        // 「戻ったとき」系の誘発より前に、選ぶ人とデッキの持ち主の組ごとに1体ずつ聞く。
        // sequence は順番選択前の移動順（既に決まっている順番を含む）で、選び終えた組をここへ差し込む
        freshIds: string[] // 同時に戻す待機の全個体（集めた順。誘発を集める順）
        sequence: string[]
        groups: { chooser: PlayerId; ownerPid: PlayerId; to?: "deckTop" | "deckBottom"; ids: string[] }[] // まだ聞いていない組（聞く順）
        current: { chooser: PlayerId; ownerPid: PlayerId; to?: "deckTop" | "deckBottom"; remaining: string[]; picked: string[] }
        completed: { ownerPid: PlayerId; ids: string[] }[] // 選び終えた組（聞いた順）
    }
    returnMoveOrder?: {
        // 待機時誘発の解決後に、場に残らなかったカード（スピリット・アルティメット・ネクサス）を戻す順番の選択（Q29480）。action は解決しない
        event: string
        chooser: PlayerId
        remaining: string[]
        picked: string[]
        baseOrder?: string[]
    }
    reviveConfirm?: {
        // 「破壊される代わりに復活できる」の確認待ち。magicNegate と同じく **action は解決しない**。
        // 選べばコストを払って復活が確定し、選ばなければその場で破壊する
        pid: PlayerId
        instanceId: string
        effectId: string
        sourceInstanceId: string
        context?: DestroyContext
    }
    meisaiPay?: {
        // 【迷彩：N】の支払い待ち（26系。2026-10-08 ユーザー確定: 支払い元はリザーブ＋フィールドのコア、[ソウルコア]を使うかは選ぶ）。
        // 選ぶのは指定する側。options の1つを選び paySources／paySoulCoreFromReserve を付けて答えると
        // need コストを払ってから action（指定を含む元の効果）を解決し直す。支払いは必須（払える場合だけ聞く）
        pid: PlayerId
        targetInstanceId: string
        targetCardId: string
        need: number
    }
    // フラッシュ効果の代価の支払い待ち。宣言した操作／効果の再開先を持ったまま聞き、払い終えるまで何も動かさない
    flashTax?: {
        target: FlashTaxTarget
        cores: number
        exhaust: number
        exhaustIds: string[] // ここまでに選んだ疲労させるスピリット
    }
    effectCostPay?: {
        // 効果の「Nコスト支払う」（pay の cost）の支払い待ち。支払い元はリザーブ＋フィールドのコア、[ソウルコア]を使うかは選ぶ。
        // options の1つを選び paySources／paySoulCoreFromReserve を付けて答えると need コストを払ってから action（pay の then）を解決する。
        // 肩代わり（effectCostExhaustDiscount）を済ませた後の残りが need。リザーブだけで払えて選ぶものが無いときは立てない
        pid: PlayerId
        need: number
        sourceCardId: string
        targetInstanceId?: string // then に渡すイベント対象（「そのスピリット」）
        keepByOption?: number[] // 置くコアの数（Lv）を選ばせる待ち。options と同じ並びで、選ばれた位置の値が keep になる
        suggestByOption?: PaySource[][] // おまかせの払い方（summonPayPlan）のフィールドの支払い元。画面はこれを割り当て済みにして開く
        tollKeep?: number // ボイドの通行料（リザーブから後で払う）のぶん。選ばれた置くコアの数に足して keep にする
        keep?: number // 払ったあとリザーブに残さなければならない数（余分のあと召喚で置くコア）。支払いはこれを割り込めない
        reserveOnly?: true // フィールドのコアを支払い元にできない（paySources 付きの答えは拒否する）
        fieldCapByOption?: number[] // フィールドのコアを使える上限（options と同じ並び。【音速】の再支払いで置くコア＋余分コストまで。#2538）
        sourceKeep?: { instanceId: string; keepCores: number } // 発生源自身からは keepCores 個を下回って取れない（summon の sourceKeepLevel。シートの上限とサーバーの拒否の両方に使う）
        requireSoulCore?: true // 支払いに[ソウルコア]を含めることが必須（F55：BSC24-043-2 等）
        surcharge?: true // 召喚の余分（転召の祭壇など。logic/summonSurcharge.ts）の支払い。ログの文面だけが変わる
        decline?: CostPayDecline // 断ったときの後始末（#1118）
        announceBurstMagicEffect?: { pid: PlayerId; cardId: string; timing: "main" | "flash" } // バースト thenPay の発揮通知は払えた時点で出す（断ったら出さない）
    }
    braveKeep?: {
        // 合体スピリットが場を離れたとき、「ブレイヴをスピリット状態で残しますか？」の確認待ち
        // （docs/design/BRAVE.md §6.3）。**action は解決しない**。
        // 選べば need 個のコアを置いて field.spirits へ戻し、選ばなければトラッシュへ置く。
        // 確認中のブレイヴは GameState.pendingBraveKeeps に「コアを乗せずに分けて置いた」状態でいる
        // （場のどのゾーンにも属さないので、クライアントへはこの cardId で見せる）
        pid: PlayerId
        instanceId: string
        cardId: string
        need: number // スピリット状態の Lv1 維持コスト（braveKeepCores）
    }
    braveKeepOrder?: {
        // 同じ持ち主のブレイヴが2体以上「残しますか？」待ちのとき、どれから決めるかを持ち主に選ばせる（BRAVE.md §6.3.2）。
        // options[i] が pendingBraveKeeps の instanceIds[i] に対応する。**action は解決しない**
        pid: PlayerId
        instanceIds: string[]
    }
    braveOverLimitDetach?: {
        // 合体数の上限を超えたとき、どのブレイヴを分離するか持ち主に選ばせる（FP18-20・Q18782）。
        // options[i] が braveInstanceIds[i] に対応する。**action は解決しない**
        hostInstanceId: string
        braveInstanceIds: string[]
    }
    braveBattleContinue?: {
        // 合体中のホストがバトル中に破壊され、ブレイヴを2つ以上残したとき、どれでバトルを継続するかを聞く（#869。Q19351・Q19352）。
        // options[i] が instanceIds[i] に対応する。**action は解決しない**。
        // 選んだブレイヴをバトルのアタッカー／ブロッカーに据える
        pid: PlayerId
        instanceIds: string[]
        role: "attacker" | "coAttacker" | "blocker" | "coBlocker" // coAttacker＝2体同時アタックの2体目、coBlocker＝【連刃】の2体目
    }
    coreDestination?: {
        // 破壊されたスピリットのコアの行き先選び（destroyedCoresToSelf。BS20-X01）。**action は解決しない**。
        // options（PendingChoice 側）の各選択肢が destOptions の同じ添字の行き先に対応する
        ownerPid: PlayerId
        cores: number
        destOptions: string[]
    }
    blockBattlePick?: {
        // 複数体ブロック（blockRequiresCount）で宣言がそろったあと、**アタック側**が
        // どのブロッカーとバトルするかを選ぶ待ち。**action は解決しない**。
        // 選ばれなかったブロッカーは BattleState.extraBlockerIds に入り、バトルには参加しない
        blockerPid: PlayerId
    }
    renjinSecondBlocker?: {
        // 【連刃】で1体目を宣言したあと、2体目を選ぶ（または1体で確定する）待ち。**action は解決しない**。
        // optional＝1体で確定してよいときだけ true（義務を受ける個体が宣言済みの1体だけ、または誰も受けない。Q940・Q941）
        blockerPid: PlayerId
        firstBlockerInstanceId: string
    }
    blockerDesignate?: {
        // BS31-004-1：アタック側が相手のブロッカーを指定する待ち。**action は解決しない**。
        // optional＝「指定しない」を選べる。連刃で1体目を選んだら、候補が残る限り2体目の待ちを続けて立てる
        defenderPid: PlayerId
        count: number // 指定する体数（真・激突1・連刃2）
        pickedIds: string[] // すでに選んだ指定個体
        sourceInstanceId: string // 付与の発生源（2体目の候補を同じ耐性判定で絞るため）
    }
    blockExhaustPick?: {
        // 制約 blockExhaustSpirit：ブロック宣言のコストとして、ブロックする側が疲労させる自分のスピリットを選ぶ待ち。
        // **action は解決しない**。選ばれたら疲労させて宣言の続き（continueBlockDeclaration）へ進む
        blockerPid: PlayerId
        blockerInstanceId: string
        destroyTollIndex?: number // 疲労でなく破壊（blockCost destroyOwnSpirit）。blockDestroyTolls の何番目の破壊か
        heavyTollIndex?: number // 疲労でなく重疲労（blockCost heavyExhaustOwnSpirit）。blockHeavyExhaustTolls の何番目の重疲労か
        spiritCoreTollIndex?: number // 疲労でなくコアすべてをトラッシュへ（制約 blockSpiritAllCoresToTrash）。blockSpiritCoreTolls の何番目の支払いか
        spiritCoreMoveTollIndex?: number // 疲労でなくスピリットのコアをボイド／トラッシュへ（blockCost spiritCoreToVoid・spiritCoreToTrash）。blockSpiritCoreMoveTolls の何個目の支払いか
    }
    coreCapSoulPick?: {
        // 継続効果 coreCap（【虚空域】BS43-X02）で上限を超えたスピリットに[ソウルコア]が乗っているとき、
        // [ソウルコア]を残すかリザーブに置くかを持ち主に聞く待ち。**action は解決しない**。
        // 回答後に超過コアをリザーブへ戻し、settleRuleProcessing の続きを実行する
        ownerPid: PlayerId
        instanceId: string
        max: number
    }
    summonConditionExhaustPick?: {
        // 召喚条件を疲労で無視できる発生源が2つ以上あるとき、どれを疲労させるかの選択待ち
        // （SD36-005。2026-12-20 ユーザー確認）。**action は解決しない**。
        // resume はクライアントから届いた召喚操作そのもの。答え（選んだ発生源）を
        // conditionExhaustSourceId に載せて同じ操作をやり直す。引数を写して並べ直す形に
        // しない（召喚に欄が増えたとき足し忘れても型検査で気づけず黙って抜けるため）
        resume: Extract<GameAction, { type: "summon" } | { type: "summonFromTrash" }>
    }
    summonLifeTollConfirm?: {
        // globalConstraint "lifeToll"（gate:"summon"：SD40-001）の支払い確認待ち。
        // **action は解決しない**。承諾なら lifeTollPaid:true を付けて同じ召喚操作をやり直し、
        // 辞退なら手札に残したままコストを払わず終了する
        resume: Extract<GameAction, { type: "summon" } | { type: "summonFromTrash" }>
    }
    summonTakeover?: {
        // 相手の『召喚時』効果を手札のカードで引き取るかの確認待ち（P17-17。logic/summonEffectTakeover.ts）。
        // **action は解決しない**。断ったら original（止めていた元の効果）をそのまま解決する
        cardId: string
        ref: SummonEffectRef
        original: Extract<ResumeFrame, { kind: "action" }>
        payAllByOption?: Record<string, number> // F47-33：選択肢の文言→「その額で召喚コストすべてを支払う」の額
    }
    spiritTriggerNegate?: {
        // F52B-13（BS52-TX03(A)-3・Q23105〜Q23107）：相手のスピリットの『召喚/煌臨/転醒時』効果の対象確認後・解決前に
        // 自分のスピリット1体を疲労させて無効にするかの選択待ち。**action は解決しない**。
        // 選んだらそのスピリットを疲労させて効果を無効化（summonEffectSources.resolved は立てない）、断ったら original を解決する
        negateSourceInstanceId: string
        negateSourceCardId: string
        negateEffectId: string
        targetSourceCardId: string
        trigger: "onSummon" | "onKourin" | "onFlip"
        token: string
        effectId?: string
        original: Extract<ResumeFrame, { kind: "action" }>
        replay?: {
            chosenOption?: string
            chosenCardIndex?: number
            paySources?: PaySource[]
            chosenOrder?: string[]
            paySoulCoreFromReserve?: boolean
            suppressOpponentBurst?: boolean
        }
    }
    blockLifeSoulPick?: {
        // ブロックの追加コスト（blockCost lifeCoreToReserve。BS26-016）でライフの[ソウルコア]を含めるかの選択待ち。
        // **action は解決しない**。答えを soulAnswers に足して finishBlockDeclaration をやり直す
        blockerPid: PlayerId
        instanceId: string
        directed: boolean
        coBlockerInstanceId?: string
        soulAnswers: boolean[]
    }
    attackDiscardPick?: {
        // F31-9：アタック／アタックするかわりの起動能力の宣言に要る手札破棄（attackRequiresHandDiscard）で破棄する手札を選ぶ待ち。
        // **action は解決しない**。選んだ手札を pickedHandIndices に足して、attack なら doAttack、
        // activate なら doActivateAbility をやり直す（どちらも破棄済みの枚数分だけ要求が減る形で渡す）
        attackerPid: PlayerId
        instanceId: string
        coAttackerInstanceIds?: string[]
        mode: "attack" | "activate"
        effectId?: string
        targetSpiritInstanceId?: string
        paySources?: PaySource[]
        paySoulCoreFromReserve?: boolean
        allowRested?: boolean
        pickedHandIndices: number[]
    }
    blockDiscardPick?: {
        // ブロックの追加コスト（blockCost discardHand／discardMagic。BS13-047・BS26-015ほか）で破棄する手札を選ぶ待ち。
        // **action は解決しない**。選んだ手札を pickedHandIndices に足して finishBlockDeclaration をやり直す
        blockerPid: PlayerId
        instanceId: string
        directed: boolean
        coBlockerInstanceId?: string
        soulAnswers: boolean[]
        pickedHandIndices: number[]
    }
    attackEffectsToll?: {
        // BS20-072 Lv2：アタックした側がリザーブのコア1個をトラッシュに置くかの確認待ち。**action は解決しない**。
        // 応答後に resolveAttackDeclared をやり直す（2026-11-05 ユーザー確認：アタッカーの『アタック時』より先に聞く）
        attackerPid: PlayerId
        attackerInstanceId: string
        directed: boolean
        attackerNotExhausted?: true
    }
    fushiSummon?: {
        // 【不死】：トラッシュにあるこのカードを、コストを支払って召喚するかの確認待ち。
        // reviveConfirm と同じく **action は解決しない**（BS09。docs/design/BS09_PLAN.md §3）
        pid: PlayerId
        cardId: string
        trashIndex: number // 同名カードが複数あるときにどれを出したかを固定する
        // kind:"fushiFreeByExhaust"（BS15-064冥府へ続く魔門Lv2）：このネクサスを疲労させることで
        // コストを支払わずに召喚できるとき、その候補のinstanceId。option文言で通常/無償のどちらが
        // 選ばれたかを判定し、無償なら applyFushiSummon がこのネクサスを疲労させ召喚時効果を発揮させない
        freeNexusInstanceId?: string
    }
    spiritMillFreeSummon?: {
        // 器AR：BS13-034ミノガメン「相手のデッキ破棄効果で破棄されたこのカードは、コストを支払わずに
        // 召喚できる」の確認待ち。fushiSummonと同じく**action は解決しない**
        pid: PlayerId
        cardId: string
        trashIndex: number // resolveMilledFromDeck が splice する前のトラッシュ内位置
        beforeTrash?: true // トラッシュに置くかわりに召喚する（BS41 の4枚。Q6491。トラッシュ凍結では止めない）
    }
    milledMagicFreeCast?: {
        // BS41-092「トラッシュに置かれる前に、コストを支払わずにフラッシュ効果を発揮できる」の確認待ち。
        // spiritMillFreeSummon と同じく**action は解決しない**。断ればトラッシュに残る
        pid: PlayerId
        cardId: string
        beforeTrash?: true // トラッシュに置かれる前に発揮する（Q25546。トラッシュ凍結では止めない）
    }
    triggerOrder?: {
        // 同時に発揮する**誘発**のうち「どれから解決するか」の選択待ち。
        // **action は解決しない**。選ぶのは常にターンプレイヤーで、選ばれた番号は
        // GameState.triggerOrderPick に記録され、誘発バッチ（ResumeFrame の triggerBatch）が
        // その1件を取り出して解決し、残りが2件以上ならまた聞く。
        // 同時発揮の一般則（docs/design/TIMING_CHART.md §0-3）の実装
        count: number // 候補の件数（PendingChoice.options と同順）
        // 選択肢ごとの発生源のカードと効果。画面で効果文を出すため
        cards?: ({ cardId: string; effectId?: string; targetCardId?: string; ownerPid?: PlayerId } | null)[]
    }
    extraStepChoice?: {
        // アタックステップ終了後に行うステップの選択・任意確認・解決順選択（BS15-X04・BSC23-024・BSC23-025）。action は解決しない。
        // mode 省略時／"pickStep" は「ドローステップ／リフレッシュステップ／メインステップ」（断れない）
        sourceInstanceId: string
        effectId?: string
        mode?: "pickStep" | "confirm" | "pickOrder"
        excludedKeys?: string[]
        orderCandidates?: { sourceInstanceId: string; effectId: string; key: string; label: string }[]
    }
    distributeCores?: {
        // 【烈神速】：トラッシュのコアを1個ずつ好きな場所へ置く待ち（BS16-X03）。action は解決しない。
        // destinations は options と同順の置き先トークン："reserve"／自分のスピリット・アルティメット・
        // ネクサスの instanceId／一括用の "reserve_all"。召喚するカード自身は置き先に含まない（Q19299）
        remaining: number // まだ置いていないコアの残数
        destinations: string[]
        handIndex: number
        cardId: string
    }
    coreSpread?: {
        // removeCores の target:"spread"（合計N個を好きな場所から1個ずつ取り除く）の進捗表示（#927）。
        // 通常の kind:"target" 選択に進捗だけを添えるもので、解決の仕方は従来どおり1個ずつ。
        // クライアントはこれを見て内訳ドック（ui/coreSpreadDock.ts）を描く。相手視点ではマスクする
        total: number | null // 全体で取り除く個数。null＝count:"all"（上限なし）
        remaining: number | null // この選択の時点で残っている個数（取り除ける総数までに抑えた値。total が null のときは null）
        to: "reserve" | "trash" | "void" | "life" | "instance" // 行き先（表示用）
        toName?: string // to:"instance" のとき、置き先のカード名（例：「太陽神星龍アポロヴルム」）
        picked: { id: string; count: number }[] // ここまでに取り除いた取り元（候補 id＝instanceId か coreZoneChoiceId）と個数
        caps: { id: string; max: number; spirit?: true; used?: true }[] // 候補ごとにあと何個まで取れるか（床・ソウルコアの行き先制限込み。#1222 レビュー対応。ドックの予定を実行可能な組み合わせだけに限る）。spirit＝分散の体数上限の対象、used＝既に取った体（上限の新規枠を消費しない）
        newBodyLimit: number | null // 分散の体数上限のうち新規に選べる体の残り枠。null＝上限なし
    }
    provocationUse?: {
        // 「相手のメインステップ終了時に使用できる」（BS15-079）または「相手のアタックステップ開始時に使用できる」（BS35-094）マジックの使用確認待ち。
        // action は解決しない。選べばコストを払って使用し、選ばなければ何もせず先へ進む
        pid: PlayerId
        cardId: string
        // メインから直接ターン終了した経路。使わなければアタックステップを経てそのままターンを終える。
        // 使ったらアタックステップで止めてターンプレイヤーへ返す（指定したスピリットがアタックするため）
        endTurnIfDeclined?: true
        // 相手のアタックステップ開始時（toAttackPhase の fireStepTriggers 内）の確認。既にアタックステップへ入っているため toAttackPhase を再実行しない
        atAttackStart?: true
    }
    deckMillNegate?: {
        // 「デッキの破棄を、コストを払って無効にできる」の確認待ち。reviveConfirm と同じく **action は解決しない**。
        // 選べばコストを払って破棄が無効になり、選ばなければ見送っていた破棄をここで行う
        pid: PlayerId
        sourceInstanceId: string
        effectId: string
        count: number
        actorPid: PlayerId
        sourceType?: CardType
        causingInstanceId?: string // BS15共通器：kind:"deckMillNegate".thenReturnCauseToDeckBottom用。破棄を起こした発生源インスタンスID（GameState.currentEffectSource.instanceIdから確認の時点で控える。BS15-042オリンピアの天使アラトロンLv2）
    }
    magicSideChoice?: {
        // 封印された魔導書Lv1（kind:"targetRedirect"（includes:"bothSides"））の対象変更の確認待ち。
        // magicNegate と同じく **action は解決しない**（答えを GameState.magicSideDecision に
        // 記録してからマジックの解決へ進む）。選ぶのは**魔導書の持ち主**で、マジックの使用者とは限らない
        casterPid: PlayerId
        cardId: string
        timing: "main" | "flash"
        targetInstanceId: string | undefined
        eventTargetInstanceId?: string // magicNegate と同じ（【トリガーカウンター】の出来事の主語）
        sourceInstanceId: string // 魔導書＝確認を出す側の発生源
        ownerPid: PlayerId // 魔導書の持ち主（＝選ぶ人）
        paidCost: boolean // magicNegate と同じ（BS11-X05 用）
        paidWithSoulCore?: true // magicNegate と同じ（部品 C）
        soulCoreTrashed?: true // 使用コストの支払いで[ソウルコア]がトラッシュに置かれた（BS34-X03-1）
        triggers: MagicUsedDecision
        hitCardId?: string // 【トリガーカウンター】が参照するヒットしたカード
        taxFrom?: import("./useFrom").UseFrom // magicNegate と同じ
        isUse?: true // magicNegate と同じ【分散】の印
        magicEntries?: MagicEntryDef[] // 使用決定時点で捕捉した効果エントリの一覧（選んだ側だけ。BS32-X05-1・#1213）
    }
    magicRepeat?: {
        // 「マジックの効果発揮後、同じ効果をもう1度だけ発揮できる」（kind:"magicRepeatGrant"）の確認待ち。
        // **action は解決しない**（選べば2周目を走らせ、選ばなければマジック使用時の誘発へ進む）。
        // 1周目が解決しきってから聞く（『効果発揮後』なので順序が決まっている）
        casterPid: PlayerId
        cardId: string
        timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter"
        targetInstanceId: string | undefined
        eventTargetInstanceId?: string // magicNegate と同じ（【トリガーカウンター】の出来事の主語）
        sourceInstanceId: string // 再発揮を与えている発生源
        sourceCardId?: string // 発生源が場を離れていてもカード名を出せるように保持（G51-22・BS51-10thX02-4）
        paidCost: boolean // magicNegate と同じ（BS11-X05 用）
        paidWithSoulCore?: true // magicNegate と同じ（部品 C）
        soulCoreTrashed?: true // 使用コストの支払いで[ソウルコア]がトラッシュに置かれた（BS34-X03-1）
        triggers: MagicUsedDecision
        hitCardId?: string // 【トリガーカウンター】が参照するヒットしたカード
        magicEntries?: MagicEntryDef[] // 使用決定時点で捕捉した効果エントリの一覧（選んだ側だけ。BS32-X05-1・#1213）
        presentedHand?: PresentedHandCard[] // 派生効果の解決前に提示した手札のカード一覧（Q5582）
        presentedOppSoulCoreHand?: PresentedHandCard[] // 派生効果の解決前に提示した相手側の手札（BS34-X03-1・Q5740）
        fromHand?: true // 手札から使用したマジックか（F3435-7）
        taxFrom?: import("./useFrom").UseFrom // magicNegate と同じ（再発揮の使用税）
    }
    magicFreeChoice?: {
        // 「マジックをコストを支払わずに使用できる」（kind:"magicFreeGrant"）の使用時確認。
        // **action は解決しない**（答えを持って doCastMagic をやり直す）。
        // 無償化の枠が1枚きりのカード（大天使イスフィール）で枠を温存できるようにするため、
        // 無償で使えるときも「あえてコストを払う」を選べる（2026-08-15 ユーザー確認）
        handIndex: number
        targetInstanceId?: string
        paySources?: PaySource[]
        fromTegamoto?: boolean
        fromTegamotoFaceDown?: true
        fromTrash?: true
        // 《継召》：確認をはさんでも選択が消えないよう、やり直しの doCastMagic へ運ぶ
        exReductionTrashIndices?: number[]
        // リザーブの[ソウルコア]での支払いも同じく引き継ぐ
        paySoulCoreFromReserve?: boolean
        timing?: "main" | "flash"
    }
    magicEntryChoice?: {
        // 同じタイミングにカード自身のマジック効果と magicAsGrant の仮想効果の両方があるとき、
        // どちらとして使うかの選択待ち（BS32-X05-1 の続き、#1213。雪ガール・琵琶剣士ぼくぼく）。
        // **action は解決しない**。options は [自身の効果, 付与の効果] で、alternatives の同じ添字が
        // 選んだときに解決まで運ぶ効果エントリの一覧。continuation は使用を決めた経路ごとの続きで、
        // 答えを持ってその経路をやり直す（支払いはまだ済んでいない経路では、答えの後に支払う）
        alternatives: [MagicEntryDef[], MagicEntryDef[]]
        continuation:
            | {
                  kind: "cast"
                  handIndex: number
                  targetInstanceId?: string
                  paySources?: PaySource[]
                  fromTegamoto?: boolean
                  fromTegamotoFaceDown?: true
                  fromTrash?: true
                  freeChoice?: boolean
                  exReductionTrashIndices?: number[]
                  paySoulCoreFromReserve?: boolean
                  useSoulCoreOnly?: boolean
                  timing?: "main" | "flash"
              }
            | {
                  kind: "effectUse"
                  cardId: string
                  timing: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter"
                  paidCost: boolean
                  usedVia?: "majutsu" | "mainStepStart"
                  inUse?: true
                  hitCardId?: string
                  ultimateInstanceId?: string
                  fromHand?: true
              }
            | {
                  kind: "payThenResolve"
                  cardId: string
                  cost: number
                  action: EffectAction
                  drawnSeed?: number
                  usedVia?: string
                  colorless?: true
                  decline?: CostPayDecline
                  announceBurstMagicEffect?: { pid: PlayerId; cardId: string; timing: "main" | "flash" }
              }
    }
    sokuFreeChoice?: {
        // 「【神速】でコストを支払わずに召喚できる」（kind:"sokuFreeSummon"）の使用時確認。
        // **action は解決しない**（答えを持って doSummon をやり直す。magicFreeChoice と同じ形）
        handIndex: number
        mode?: import("../../../shared/rules/summonMode").SummonMode
        fromTegamoto?: true // 手元のカードの召喚：handIndex は手元の添字。答えが来るまでカードは手元に置いたまま
        fromTegamotoFaceDown?: true // 裏向きの手元のカードの召喚
        level?: number
        cores?: number
        paySources?: PaySource[]
        braveTargetInstanceId?: string
        exReductionTrashIndices?: number[]
        paySoulCoreFromReserve?: boolean
        placeSoulCoreFromReserve?: true
        preludeTargets?: import("./gameAction").SummonPreludeTarget[]
        braveFree?: true // kind:"braveFreeSummonByCoreTrash" の確認（0=コアをトラッシュに置いて無償で召喚／1=通常どおり）。他のフィールドは sokuFreeChoice と同じ意味
    }
    // バーストの発動（宣言）の確認待ち。承認されたら declareBurst が記録を積む（BURST.md §1.4）。
    // eventCostOptions：同時破壊でコストが割れているとき、発動者が選ぶ候補（pending.options と同じ並び）
    burstActivate?: DeclaredBurst & { eventCostOptions?: number[] }
    burstSetSummon?: {
        // セット中カード自身の「アタックしたとき、Nコスト支払って召喚できる」の宣言確認待ち（burstSetSummonOnAttack。SD46-005-1）。
        // 「使う」と宣言するまでカード名・番号は持ち主のみ（burstActivate と同じ秘匿。sourceCardId は渡さない）。
        // 答えは再開スタックの attackDeclared フレームの burstSetSummon.declared へ載せる（choice.ts）
        pid: PlayerId
        cardId: string
        effectId: string
    }
    burstNegate?: BurstNegateInfo
    burstNegateChecked?: true
    burstThenPay?: {
        // burstActivate の thenPay：解決後にコストを支払って本来のメイン/フラッシュ効果を追加発揮するかの確認待ち。
        // 承認されたら pid のリザーブから cost を払ってから action を解決する（resolveMagicは経由しない）
        pid: PlayerId
        cost: number
        cardId: string // 解決時に色と種別（マジック）を渡すため（【装甲】などの効果耐性。BURST.md §7）
        timing: "main" | "flash" // 払って発揮するのがメイン効果かフラッシュ効果か（画面が確認と一緒にその効果文を出す）
        drawn?: number // バースト効果そのもので pid が引いた枚数（Q22650：thenPay との合算上限の元になる。最外のバーストは effectDrawnByUse のそのバーストの effectId の分から、入れ子のバーストは burstFinish フレームの drawBaseline の差分から算出）
        colorless?: true
    }
    revertTriggered?: {
        // 「〜できる」の確認を断ったとき、triggered / fieldEvent の「ターンに1回」や「ゲームに1回：同名」の消費を巻き戻す対象
        // （revertActivated の誘発版。2026-09-16）
        instanceId: string
        effectId: string
        oncePerGameName?: { pid: PlayerId; name: string }
        oncePerGameKeyword?: { pid: PlayerId; keyword: Keyword }
    }
    revertActivated?: {
        // 起動能力（kind:"activated"）から出た選択を**やめた**ときに、「ターンに1回」の消費を
        // 巻き戻す先。起動ボタンを押してから対象を見てやめられるようにするためのもので、
        // やめた場合は「そもそも効果を発揮しなかった」扱いにして同じターンにもう一度起動できる
        // （2026-08-21 ユーザー確定。対象は timing:"main" の起動能力のみ＝BS08帝竜騎サイクル）。
        // doActivateAbility が resolveAction 後に立て、doResolveChoice がスキップ時に消す
        instanceId: string
        effectId: string
    }
    action: EffectAction // 選択後に resolveAction する本体
    zeroCounter?: {
        // 【ゼロカウンター】の提示・追加提示・解決順の選択待ち（action は解決しない）。提示前は相手画面に手札有無を見せない
        stage: "present" | "addMore" | "order"
        responderPid: PlayerId
        actorPid: PlayerId
        subjects: { instanceId: string; ownerPid: PlayerId; cardType: "spirit" | "ultimate" | "brave"; freeByEffect?: boolean; paidZero?: boolean }[]
        presented: string[]
        candidates: string[]
        ordered?: string[]
        remaining?: string[]
    }
    kagemusha?: KagemushaResume // 場の付け替え＋手札の【影武者】の確認・追加提示・順番決定の選択待ち（action は解決しない）
    coreRemoveRedirect?: CoreRemoveRedirectResume // コア除去の対象指定し直し（targetRedirect to:"summonedAndRedesignate"。BS47-033 F47-4）の召喚確認・指定し直しの選択待ち（action は解決しない）
    targetProtect?: TargetProtectResume // 対象保護召喚（kind:"targetProtectSummon"。FCB07-11・CB07-050 グラニ）の召喚確認・保護対象選択の選択待ち（action は解決しない）
    actorPid?: PlayerId // action を「誰の効果として」解決するか。省略時は pid（選択者自身）。
    // **選択者と実行者が別**のケースで使う（BS02-012 ケンドラゴス：相手に色を選ばせて、破壊は発生源の持ち主の効果として行う）
    selfInstanceId: string | null // 発生源スピリット（self の復元用）
    // 中断された残りの処理は **GameState.resumeStack** が持つ（pendingChoice からは独立）。
    // かつてここに queue: EffectAction[] を持っていたが、EffectAction の列しか運べず、
    // 破壊ループの奥などからは中断できなかった。docs/design/RESUME_STACK.md §1
}

// 待っている側（相手視点）に送る選択待ち。送ってよい欄だけを列挙する（allowlist 方式）。
// ここに無い欄（action・options・handFreeSummon・effectCostPay・triggerOrder 等）は相手へ届かない
export interface OpponentPendingChoice {
    pid: PlayerId
    kind: "target" | "option" | "card"
    prompt: string
    candidates: []
    selfInstanceId: string | null
    sourceCardId?: string
    effectDefId?: string // sourceCardId を送るときだけ
    effectSource?: { instanceId: string }
}

// 中断した処理の再開情報（GameState.resumeStack の要素）。
// **pendingChoice から独立している**のが要点：選択待ちの内側に継続を持つと、
// 選択待ちを立てられない深い場所では継続も保存できない。docs/design/RESUME_STACK.md §2
export type ResumeFrame =
    | {
          kind: "declaredFlashUse" // 代価を払ったあとに実行する、宣言したフラッシュ効果の操作
          pid: PlayerId
          action: GameAction
      }
    | {
          kind: "action" // 効果アクションを1つ解決し直す
          selfInstanceId: string | null // 発生源（self の復元用）
          action: EffectAction
          actorPid?: PlayerId // 省略時は再開を駆動している側の pid として解決する
          recordScope?: string
          fallbackLastTargets?: string[] // pay の cost が recordTargets を呼ばなかったとき、外側の recordScope から引き継ぐ lastTargets（BS45-RV010）
          // この効果を誘発した待機の出来事（GameState.waitingEvent へ戻す）。null＝誘発の入口が「無し」と明示した／未指定＝pushResumeFrames が積む時点の state から写す
          waitingEvent?: string | null
          burst?: { pid: PlayerId; cardId: string } // 積んだ時点でバースト効果そのものを解決中だった
          alreadyActivated?: true // 積んだ時点で予約を解決中だった
          effectDefId?: string // 積んだ時点で解決中だった効果の、カードの効果の番号（PendingChoice.effectDefId と同じ）
          effectId?: string // 積んだ時点で解決中だった効果の id。同じ id のフレームが残るあいだは、その効果の派生を解決しない（derivedSettle）
          // ここから下は fieldEvent 誘発の残りを積むときに使う（2026-08-17）。
          // fieldEvent は「self＝イベント対象／発生源＝エントリを持つカード」がずれることがあり、
          // 発生源の色・種別を渡さないと装甲やマジック効果耐性の判定が self 側から導出されて誤る
          // 「〜できる」（optional）の誘発の残りを積むときに入れる。再開時は**発動確認から始める**。
          // 入れないと2枚目以降が確認なしで自動発動してしまう（同名ネクサスを並べたときに出る）
          confirmPrompt?: string
          // 解決の直前に出すログ（ステップ誘発の「〜の効果が発動した」を再開経路でも残すため）
          logText?: string
          // この instanceId が**破壊待機状態でなければ何もしない**（docs/design/TIMING_CHART.md）。
          // 破壊で誘発した効果を1列に並べたとき、途中で「フィールドに残る／戻る」が解決すると
          // その破壊は無かったことになり、列の残りは空振りする。
          // ⚠️ 再開スタックからフレームを**消さない**のが要点。resolveInOrder の「残りは必ず積む」保証は
          // 積み忘れで実バグ4件を出して作られたものなので穴を開けず、消化時に無効化する
          requiresPendingDestructionOf?: string
          requiresPendingLeaveOf?: string // この instanceId が場を離れる待機（破壊・消滅・戻し）でなければ何もしない（BS52-X05-1）
          requiresAnyPendingLeaveOf?: string[] // requiresPendingLeaveOf の複数主体版。どれか1体でも相手によって戻す待機なら発揮し、全員が「残る」等で待機でなくなれば空振り（BS52-X05-1 の同時戻し）
          groupOnce?: string // 同時破壊につき1回の項目（destroyGroup.used の鍵）。解決する時点で消費し、使用済みなら空振りする
          requiresSourceAtLevels?: { instanceId: string; levels: number[] } // 起導の後続（「そのバースト発動後、〜」）。解決する時点で発生源が場にいて（消滅・破壊の待機中は不可。Q952）現在のLvが levels に入っていなければ空振りさせる（Q954）
          requiresRestStateOf?: { instanceId: string; rested: boolean } // 『疲労したとき』『回復したとき』の続き。解決する時点でこの個体の疲労状態が rested と違えば空振りさせる（公式Q230。#537・#567）
          requiresReturnWaitingOf?: string // 「手札に戻るとき／戻ったとき」の続き。解決する時点でこのカードが戻す待機でなければ空振りさせる（破壊されて待機が変わった。PENDING_STATE §3 C4）
          requiresActiveOnFieldOf?: string // 【超進化】を持つスピリットの残りのアタック時・ブロック時効果。解決時点でそのスピリットが場にいないか戻す待機に入っていれば発揮しない（Q1124・CB02_PARTS 決まったこと #2）
          requiresUnsuppressedSelf?: string // 途中の効果で発生源自身の効果が発揮できなくなったとき（Q17285）、残りの手順を解決しない
          requiresUnsuppressedBurstSummoned?: true // バースト召喚直後にそのスピリットが effectStoppedFor 等で発揮不可になったとき（Q23200）、「その後」以降を解決しない
          uTriggerSimultaneousOf?: string // Uトリガーのヒット効果と同時発揮の追加ヒットを束ねる effectId（【天魔・影武者】②でまとめて「相手」→「自分」にする。Q17281・Q17282）
          requiresVanishWaitingOf?: string // 同時消滅の続き。解決する時点でこの消滅の出来事（vanishEvent）の消滅待機が1体でも残っていなければ空振りさせる（CONFIRMED_RULES 2026-11-26。BS30-013-1）。バッチの後に解決する遅らせた誘発（COST_PAYMENT hold。BS27-071 ジュデッカ）には付けない（遅らせる側が skipVanishGuard で明示する）
          // 名前スコープの「ターンに1回」（onceScope:"name"）や主体ごとの「ターンに1回」（oncePerTurnPerSubject）の効果。消化時に枠を取り、取れなければ何もしない
          onceClaim?: { instanceId: string; effectId: string; key?: string }
          // 積む時点で消費済みにした「ターンに1回」を、発動確認で断ったときに戻す先。得た効果・貸し出された異魔神の効果はカードデータから引けないので onceClaim は使えない
          onceRevert?: { instanceId: string; effectId: string; oncePerGameName?: { pid: PlayerId; name: string }; oncePerGameKeyword?: { pid: PlayerId; keyword: Keyword } } // oncePerGameName があるときは消化時に「ゲームに1回：同名」の枠を取り、取れなければ空振り、確認で断ったら戻す（step の oncePerGameByName。CB09-CP03）
          // effectGrant の付与エントリ id（付与の「ターンに1回」の記録のキー）。列の再開で発動確認を
          // 断ったとき、この id で記録を戻す。受け手のカードデータには付与エントリが無いので、
          // カードデータを引き直す onceClaim の形は使えない（BS29-X01。フレームに入れて運ぶ）
          grantId?: string
          // 同時発揮の列で後回しにした誘発：消化時の Lv でも levels を満たすか見直す（logic/levelRecheck.ts。Q2717）
          levelRecheck?: { instanceId: string; effectId: string; lateLevel?: true }
          // F55B-10（BS55-068・Q25732）：解決直前に破壊した自分のスピリットが場にいて条件を満たすか再確認する
          killerRecheck?: { pid: PlayerId; killerInstanceId: string; filter: ResolvedTargetFilter; sourceInstanceId?: string }
          notice?: true // 解決の直前に、levelRecheck の発生源・効果の通知（effect イベント）を出す。決めた時点で集めた誘発が、通知なしになるのを防ぐ
          targetInstanceId?: string // 効果の対象（イベント対象を引き継ぐ）
          sourceColors?: Color[] // 発生源の色（self とずれるとき）
          sourceColorsBound?: true // 発揮時点で束縛した色をそのまま使い、再開時に個体の今の色で上書きしない（Q19432）
          sourceInstanceId?: string // 発生源の個体。再開時はこの個体の今の色で判定する（集めた時点の色を焼き付けない。#579）。見つからないときだけ sourceColors を使う
          sourceType?: CardType // 発生源の種別（同上）
          sourceCardId?: string // 発生源のカード（同上。名前と召喚時効果の印・「〜の効果で」の記録に使う）
          paidWithSoulCore?: true // 召喚／マジックのコスト支払いに[ソウルコア]を使った（部品 C。選択待ちをまたいで IfCond が読む）
          soulCoreAtLeave?: true // 破壊／消滅の時点で[ソウルコア]が置かれていた（BS31-021-1。選択待ちをまたいで IfCond の selfHasSoulCore が読む）
          fromGrandwalkerSkill?: string // 創界神ネクサスの【神技】で解決中（G47-4・G47-6。revealOpen へ運ぶ）
          denyBurstEffect?: PlayerId | "both" // denyBurstEffect の解決中（CB12-018 Q14058。中断・再開をまたいで運ぶ）
          unpreventableByOpponent?: true // FTS-4（SD56-TX01(B) Q17254〜Q17258）：相手の効果では防げないバースト効果の解決中（バースト自身のフレームだけ）
          treatOwnLifeAs?: number // 発動したバーストの解決中だけ自分のライフをこの値として扱う（BS34-006-1。バースト自身のフレームだけ）
          burstTrackId?: string // 起導で発動したバースト効果の追跡 id（バースト自身のフレームだけ）
          clearBurstTrackId?: string // 起導の then フレームに付け、解決後・空振り時に state.kidoBurstRemovedCounts[id] を消す（BSC21-X01-2）
          usedVia?: string // 割り込み再開時に元の使用経路（"burst" 等）を引き継ぐ
          millInterruptChecked?: true // magicBeforeOpponentMill の確認を済ませた再開フレーム（同じ効果で二重に聞かない）
      }
    | {
          // セット中バーストのフラッシュ発動（flashActivate。G51-4・BS51-027）で、発動コストの支払いが
          // 選択待ち（創界神コアの振り分け等）で中断したときの続き。支払いが終わったら条件無視で発動する。
          // 宣言した時点でカードはオープン済み（Q8063）なので、cardId を運んでも相手への漏れにはならない
          kind: "activateSetBurst"
          pid: PlayerId
          cardId: string
      }
    | {
          // 宣言のあとのバースト判定（アタック後バースト等。TIMING_CHART ＞１-3）。同時発揮の列が選択待ちで中断しても、
          // 列を解決し終えてから判定するために、列の後ろへ積む
          kind: "eventBursts"
          checks: EventBurstCheck[]
      }
    | {
          kind: "triggerBatch" // 同時に発揮する誘発の束。1グループずつ解決し、2グループ以上残っていれば
          // そのたびにターンプレイヤーへ解決順を聞く（docs/design/TIMING_CHART.md §0-3）
          askPid: PlayerId // 解決順を決める側（＝ターンプレイヤー）
          // **グループは「カード単位」**。同じカードの複数エントリは「ドロー後、〜する」のように
          // テキストで順序が決まっているので、まとめて1つの選択肢として扱い、中は元の順で解決する
          groups: { label: string; frames: ResumeFrame[] }[]
          // アタック時・ブロック時の列だけ付く（#1090）。1グループ解決するたびに集め直すための材料。
          // 既存の欄（groups の frames）からは「どのアタック／ブロックの列か」「すでに出た効果はどれか」を
          // 復元できない（frames は解決用に変換済みで、条件を満たさず出なかった効果の情報を持たない）ため、
          // この欄で運ぶ
          recollect?: TriggerRecollect
      }
    | {
          // 【転召】の対象選択で中断した召喚の続き。
          // 手順（docs/design/RESUME_STACK.md §6）は
          // 「コストを支払う → 転召 → 維持コアを置く → 召喚完了 → 召喚時効果」なので、
          // 転召が選択待ちになった時点で**スピリットはまだ場に出ていない**。
          // 選択が解決したらここで場に出し、召喚時効果へ進む（2026-08-20）
          kind: "placeSummon"
          pid: PlayerId
          inst: CardInstance // まだ場に出していないインスタンス（維持コアは載っている）
          reserveDelta: number // 場に出すときリザーブから引く数（フィールドのコアで賄えた分を差し引いた残り）
          logText: string // 「〜を召喚した」のログ（場に出た時点で出す）
          cardName: string // クライアント演出用イベントに載せる名前
          braveTargetInstanceId?: string // ダイレクトブレイヴのとき、合体先スピリットの instanceId（BRAVE.md §5.2）
          placeSoul?: true // [ソウルコア]を維持コアとして置く（doSummon の placeSoulCoreFromReserve。2026-10-06）
          paidWithSoulCore?: true // 召喚コストの支払いに[ソウルコア]を使った（部品 C）
          soulCoreTrashed?: true // 召喚コストの支払いで[ソウルコア]がトラッシュに置かれた（BS34-X03-1）
          bySokuAction?: true // 【神速】の追加 action を発揮する召喚（F8）
          flashSummonEffectId?: string // flashSummonFromHand の then を発揮する召喚（【神速封印】等）
          paidOriginalCost?: true // 軽減・無償・コスト変更なしで本来のコストを支払って召喚した（BS37-XX01。Q6084）
          exhaust?: import("../../../shared/rules/summonMode").SummonExhaustAnswer // 疲労状態で召喚するかの答え（ふつうの召喚で選んだもの）
      }
    | {
          kind: "endTurn" // ターン終了の途中で誘発が選択待ちになったときの続き（PhaseManager.endTurn を from の区切りから再開する）
          from: "start" | "afterAutoAttackEnter" | "afterAttackEnd" | "afterEndStep" | "afterTurnEndActions"
      }
    | {
          kind: "opponentAttackStartMagic" // 相手のアタックステップ開始時に手札から使用できるマジック（usableAtOpponentAttackStart）の確認
          pid: PlayerId
          cardId: string
      }
    | {
          kind: "attackDeclared" // アタック宣言の列より先に「ただちに」発動するバースト（burst.immediateOn）が選択待ちになったときの続き
          attackerPid: PlayerId
          attackerInstanceId: string
          directed: boolean
          exhausted: boolean
          // セット中カードの召喚宣言（burstSetSummonOnAttack）の確認を済ませた記録。無い＝まだ聞いていない
          // （immediateOn の続きではここから聞く）。declared:false＝断った／宣言しなかった
          burstSetSummon?: { cardId: string; effectId: string; declared: boolean }
          // トラッシュからの相手アタック時バースト（allowFromTrashOnOpponentAttack）の残り候補。
          // undefined＝まだ聞いていない／[]＝すべて確認済み
          trashBurstRemaining?: string[]
      }
    | {
          kind: "turnStart" // ターン開始処理（start→core→draw前→ドロー→refresh→main）の続き。
          // ステップ誘発が選択待ちを立てたときに、次のステップ番号を積む
          step: number
          until?: number // 指定時はこの区間までで止める（BS15-X04 のアタックステップ後に行う1ステップ）
          afterExtraStep?: { mode: "attack" } | { mode: "continueExtraStep"; excludedKeys: string[] } | { mode: "resumeTurnStep"; nextStep: "start" | "core" | "draw" | "refresh" | "main" | "attack" | "end" }
      }
    | {
          // 複数体をまとめて破壊する処理の続き。1体ごとに「破壊される代わりに復活**できる**」の
          // 確認で中断しうるので、**どこまで進んだか（index）と実際に破壊できた数（destroyed）**を持ち回る。
          // 数を持ち回るのは「この効果で破壊したスピリット1体につき」を中断をまたいで正しく数えるため
          // （docs/design/RESUME_STACK.md §7 ①）
          kind: "destroyBatch"
          ownerPid: PlayerId // after を解決する側（効果の持ち主）
          // context を対象ごとに変えられる（省略時はバッチ共通の context）。
          // バトルの相打ちは「ブロッカーを破壊したのはアタッカー／アタッカーを破壊したのはブロッカー」と
          // 破壊元が対象ごとに違うため、1つの同時破壊の中で使い分ける必要がある
          targets: { pid: PlayerId; instanceId: string; context?: DestroyContext }[]
          // start＝これから全員を待機にして列を解決する（pickMany の選択の後）／finish＝列を解決し終えた後の確定と後処理
          phase: "start" | "finish"
          oppBursts?: EventBurstCheck[] // 列の後で宣言する、相手側の「相手のスピリット破壊後」バーストの判定材料
          context?: DestroyContext
          // このバッチが始まる前の state.destroyGroup（入れ子の破壊があっても正しく戻すため。
          // 完了時に state.destroyGroup へ書き戻す）
          prevGroup?: GameState["destroyGroup"]
          settle?: true // 効果の出口での列の解決（derivedSettle）。破壊した数は効果の中で数え済みなので、確定時に数え直さない
          separateAfterCommit?: true // 効果の出口の settleDerived での列：破壊の確定の直後に合体条件・合体数上限の分離を行う（#885）。区切りの settleDerived（効果の途中）では立てない
          recordTo?: string // 区切りの action（settleDerived）からの列：確定した数を、この記録の枠（元の効果の枠）へ書く。列が選択待ちで止まっても再開後に書かれる
          soulToReservePids?: PlayerId[] // コア除去などで消滅と同時にリザーブへ[ソウルコア]が移った側。消滅確定後に1回だけ ownSoulCoreToReserve を聞く
          deferBurst?: true // バトルの破壊。破壊後バーストはバトル解決の step 5 で発動する（#536）
          after?: {
              // 全体を破壊し終えたあとの処理（破壊できた数を使うもの）
              drawPerDestroyed?: number
              memberDrawPerDestroyed?: { ids: string[]; count: number }[] // simultaneous のメンバーごとの drawPerDestroyed：各メンバーの ids のうち実際に破壊できた体数×count を引く（PX15-07）
              millPerDestroyed?: { count: number; sourceCardId?: string; sourceInstanceId?: string } // 発生源は deckMillBonus の絞り込み（カード名・系統）が読む
              voidCoreToSelfPerDestroyed?: true
              selfInstanceId?: string // voidCoreToSelfPerDestroyed の置き先
              thenDrawFixed?: number // destroy.thenDrawFixed：破壊できた数によらず固定枚数ドロー（「その後」。BS14-010）
              addToSelf?: { bp?: number; symbols: (SymbolMark | { anyOf: Color[] })[]; selfInstanceId: string } // destroy.addToSelf（bp は "bpAndSymbols" のときだけ）：破壊した時点のBPとシンボルの内訳を引数で運び、実際に破壊できたときだけ self へこのバトルの間追加する（SJ15-09-1）
          }
      }
    | {
          // 破壊待機状態の続き（＞６）。破壊時の誘発が中断したときに、
          // **カードを破壊待機状態のまま**残して、残りの処理を後へ送るために積む。
          // step:1＝フィールドイベント誘発から／step:2＝破壊の確定（トラッシュ行き）だけ。
          // docs/design/TIMING_CHART.md §1.5
          kind: "destroyCommit"
          pid: PlayerId
          instanceId: string
          step: number
          byBattle: boolean // 誘発の絞り込み（byBattleOnly）用。破壊時の DestroyContext から取る
          wasAttacker: boolean // 同上（attackerOnly）。バトルが終わると判定できないので破壊時に控える
          bySpiritEffect: boolean // 同上（byOpponentSpiritEffectOnly）。相手のスピリットの効果による破壊だったか
          byOpponentEffect: boolean // 同上（byOpponentEffectOnly）。相手によって破壊された（効果 or バトル敗北）か。BS12-005星角獣ユニゴーント
          sourceInstanceId?: string // 同上。その効果を発揮したスピリットのインスタンスID（DestroyContext.sourceInstanceId）
      }
    // trashBefore＝発動開始時点の持ち主のトラッシュ（trashReturnOnOwnBurstActivated 用。BSC15-003）。
    // origin は必須（handUse＝手札のバースト効果を発揮する操作で、発動ではない）。trashReturnOnly は
    // 場の『自分のバースト発動後』誘発の選択待ちで後回しにしたトラッシュ戻しだけを行う再開で、thenPay も後始末も無い
    | { kind: "burstFinish"; stage: "finish" | "settle" | "handFollow" | "notify"; pid: PlayerId; cardId: string; actionType: EffectAction["type"]; origin: BurstFinishOrigin; thenPay?: "main" | "flash"; colorless?: true; toHand?: true; cardOwnerPid?: PlayerId; stayInTrash?: true; via?: "kido"; viaSourceType?: CardType; conditionFailed?: true; drawBaseline?: number; burstEffectId?: string; settleEffectId?: string; presentedHand?: PresentedHandCard[]; before: string[]; trashBefore?: string[]; handFollowCards?: string[]; suppressionId?: string; trashReturnOnly?: never }
    | { kind: "burstFinish"; stage: "notify"; pid: PlayerId; cardId: string; actionType: EffectAction["type"]; before: string[]; trashBefore: string[]; trashReturnOnly: true }
    | { kind: "clearBurstSuppression"; suppressionId: string }
    | {
          // 戻す待機のカードを移した後の通知（バーストとしてセットした）の続き。移動はすでに済んでいる
          kind: "bounceFlush"
          moved: { pid: PlayerId; inst: CardInstance; to: "hand" | "deckTop" | "deckBottom" | "burst" | "tegamoto" | "excluded" | "trash"; byOpponent?: true; suppressLeaveEffects?: true; soulCoreToReserve?: true; leftSpiritFamilies?: string[]; tenseiLeftFamilies?: string[]; redirectThen?: { pid: PlayerId; sourceInstanceId: string; sourceCardId: string; effectId: string; action: EffectAction } }[]
          index: number
      }
    | {
          // 合体中のブレイヴだけの破壊の続き。triggers＝「そのブレイヴ」を選んだ後に列を解決する／commit＝列を解決し終えた後、
          // この出来事でまだ破壊待機のブレイヴをトラッシュへ置く
          kind: "braveDestroy"
          ownerPid: PlayerId
          event: string // CardInstance.waiting.event
          phase: "triggers" | "commit"
      }
    | {
          // 戻す待機の誘発の列が選択待ちで止まったときの続き。列を解決し終えたら、この出来事でまだ戻す待機のカードを移す
          kind: "returnMove"
          event: string // CardInstance.waiting.event
          order?: string[] // 移す順（instanceId）。好きな順番でデッキに戻す効果
      }
    | {
          // デッキの下へ振り替わった複数体の順番や、戻し時の任意残留を聞く時点で別の選択待ちが立っていたときの続き。
          // その答えの後に flushBounces を呼び直す（確定規則285行目）
          kind: "bounceRedirectFlush"
          order?: string[] // 既に決まっている移す順（instanceId）
          declined?: string[] // この回の戻しで既に断った任意残留の鍵
      }
    | {
          // ネクサスの破壊処理（＞６）の続き。誘発が中断したときに、
          // **ネクサスを破壊待機状態のまま**残して残りを後へ送る。docs/design/TIMING_CHART.md §1.5
          kind: "destroyNexusCommit"
          pid: PlayerId
          instanceId: string
          byOpponentEffect: boolean // 破壊後のバースト判定に渡す材料
          after?: { actorPid: PlayerId; action: EffectAction } // 破壊がコミットで確定したときだけ解決する（destroyNexus の after）
          destroyer?: { pid: PlayerId; sourceType: CardType; families: string[] } // F55A-6：破壊した効果の発生源（BS55-009）
      }
    | {
          // バトル解決（＞５のBP比較が終わった後 〜 ＞７のバトル終了宣言）の続き。
          // 破壊処理・各誘発・【呪撃】・【光芒】のどこでも選択待ちが立ちうるので、
          // **1ステップ＝中断しうる呼び出し1つ**に割って step で再入する。
          // docs/design/TIMING_CHART.md（＞５〜＞７）／RESUME_STACK.md §7
          kind: "battleResolve"
          step: number // 次に実行するステップ番号（BATTLE_STEPS の並び）
          attackerPid: PlayerId
          defenderPid?: PlayerId // アタックされているプレイヤー。省略＝ターンプレイヤーの相手
          attackerInstanceId: string
          blockerInstanceId: string
          blockerPid?: PlayerId // 省略＝防御側。強制ブロックでアタッカーと同じ陣営のとき attackerPid が入る
          outcome: "attackerWins" | "blockerWins" | "mutual" | "none" // ＞５のBP比較の結果（＞６以降で覆らない）。none＝器AV（BS13-082）でBP比較自体を飛ばした
          attackerColors: Color[]
          blockerColors: Color[]
          attackerLevel: number
          blockerLevel: number
          attackerJugeki?: boolean // バトル開始時に【呪撃】を持っていたか（合体中のブレイヴの【呪撃】も含む。BP比較で破壊されて合体が解けても発動するので開始時に控える）
          attackerBp: number
          blockerBp: number
          // 破壊された個体は場から消えるが、『相手のスピリットに破壊されたとき』（onBattleLose）や
          // ログのカード名は破壊後にも参照する。中断をまたぐと元の参照が失われるので、
          // ＞６に入る直前の写しを持ち回る（coresAtDestruction は destroySpirit と同じく破壊直前のコア数）
          attackerSnapshot: CardInstance
          blockerSnapshot: CardInstance
          // 【連刃】の2体目（無いバトルは現行どおり）。outcome はアタッカー対1体目の結果で、
          // coOutcome がアタッカー対2体目の結果。破壊は最大3体を同時バッチで処理する
          coBlockerInstanceId?: string
          coOutcome?: "attackerWins" | "blockerWins" | "mutual" | "none"
          coBlockerColors?: Color[]
          coBlockerLevel?: number
          coBlockerBp?: number
          coBlockerSnapshot?: CardInstance
          renjin?: true // 【連刃】が立っていたバトル（1体ブロックでも X01-3 の集計が要る）
      }
    | {
          // 「バトル解決時」誘発（resolveBattle の BP 比較の前）の列が中断したあと、BP 比較へ進む続き。
          // 続きは state.battle の2体から読み直すので値は持たない
          kind: "battleResolveStart"
      }
    | {
          // 最後まで進まなかったバトルの終わり方の続き（battleFinish.ts）
          kind: "battleFinish"
          step: "participants" | "reserved" | "marked" | "kobo" | "clear"
          attackerPid: PlayerId
          participants: { pid: PlayerId; id: string; role: "attacker" | "blocker"; opponentId?: string }[] // まだ『バトル終了時』を見ていない参加者
      }
    | {
          // ライフで受けたバトルの、ライフが減ったあと 〜 ＞７のバトル終了宣言の続き。
          // ライフ減少後バースト（＞５ ２Ｌ）はバトル中に解決するので、その確認で中断してもバトルを終わらせない。
          // 終わらせると「このバトルが終了したとき」を指定する効果（絶甲氷盾）が空振りする（2026-09-28 発覚）
          kind: "lifeDamageResolve"
          step: number
          attackerPid: PlayerId
          defenderPid?: PlayerId // アタックされているプレイヤー。省略＝ターンプレイヤーの相手
          attackerSnapshot: CardInstance
          dealt: number
          lifeTriggers: boolean // 「ライフが減ったとき」系を発火するか（ライフ0で敗北が決まったときは発火しない）
          soulCoreToReserve?: true // このライフ減少で[ソウルコア]がリザーブに置かれた（CB09-037-1）
          loserPid?: PlayerId // ライフを減らされた側（省略時は defenderPid。BS42-092 の相手への振り替え時は attackerPid）
          // lifeDamageReplace の確認・解決の続き。ライフが lifeBefore より減っていれば置換が成立、減っていなければ通常のライフ減少をする
          // noLifeReduction＝ライフを動かさない置換（F12①）。実行したかは executed（確認の答え・非対話の解決が明示的に載せる）だけで見る
          settle?: { lifeBefore: number; noLifeReduction?: true; executed?: boolean }
          // 1体がブロックされた2体同時アタックで、ブロックされなかった側のライフ減少だけをステップ5内で解決し、終わったら compareBattle へ戻る（Q23002・Q23007）
          coAttackerLifeOnly?: true
      }
    | {
          // 【影武者】で提示した手札のカードの召喚を1枚ずつ進め、最後に元の効果の対象を召喚したスピリットへ付け替えて再入する（Q959）
          kind: "kagemushaStep"
          holder: PlayerId
          actorPid: PlayerId
          selfInstanceId: string | null
          originalIds: string[]
          action: EffectAction
          queue: string[] // これから召喚する影武者の cardId（handIndex は持たず使う直前に引き直す）
          currentTargetId?: string // 直前に召喚したスピリットの instanceId（次の影武者の条件判定と最終的な付け替え先）
          beforeSpiritIds?: string[] // 直前の召喚前の holder の field.spirits の instanceId 一覧
          tenmaCardId?: string // 直前に召喚した【天魔・影武者】の cardId（召喚の後に①②の選択段へ進む）
          tenmaResolved?: true // 【天魔・影武者】の①または②を解決済み（2枚目以降は使えず手札に戻る。Q17279）
          opponentIsSelf?: true // 【天魔・影武者】の②を選んだ（元の効果に opponentIsSelf:true を付けて再入する）
          kourinSource?: { instanceId: string; effectId: string } // 【煌空蝉】（summonFrom:"kourinOrigin"）の発生源。召喚後も Lv2 以上で有効かを判定する（Q7038）
          effectId?: string
          effectDefId?: string
          burst?: { pid: PlayerId; cardId: string }
          flashEffect?: true
          sourceCardId?: string
          effectSource?: PendingChoice["effectSource"]
          recordScope?: string
          waitingEvent?: string
      }
    | {
          // コア除去の対象指定し直し（BS47-033 F47-4）：手札のカードの召喚が終わったら、指定し直しの確認へ進む
          kind: "coreRemoveRedirectStep"
          resume: CoreRemoveRedirectResume
          beforeSpiritIds: string[] // 召喚前の holder の field.spirits の instanceId 一覧（召喚した個体を見つけるため）
          summonedCardId: string
      }
    | {
          // 対象保護召喚（FCB07-11・CB07-050 グラニ）：手札からの召喚が終わったら、守るスピリット1体を選んで耐性を付与し元の効果へ再入する
          kind: "targetProtectStep"
          resume: TargetProtectResume
          cardId: string
          effectId: string
          beforeFieldCount: number // 召喚前の holder の spirits+combinedBraves 数（召喚が成立したかを確認する）
      }

// 場の付け替え＋手札の【影武者】の選択待ち（TARGET_REDIRECT.md §1・Q959）。
// choose＝場の付け替えと手札の影武者を1回の確認に並べて選ぶ／addMore＝影武者の追加提示／order＝複数枚提示時のターンプレイヤーによる順番決定／freePay＝天守ドッグ等の疲労による無償召喚の確認。
// 提示したカードは handIndex ではなく cardId で持つ（1枚目の召喚で手札の番号がずれるため）
export type KagemushaResume = {
    holder: PlayerId
    actorPid: PlayerId
    selfInstanceId: string | null
    originalIds: string[]
    action: EffectAction
    stage: "choose" | "addMore" | "order" | "freePay" | "tenmaMode"
    fieldOptions?: { label: string; instanceId: string }[]
    handOptions?: { label: string; cardId: string }[]
    kourinOptions?: { label: string; sourceInstanceId: string; effectId: string; cardId: string; originIndex: number }[]
    freePay?: {
        cardId: string
        nexusOptions: { label: string; instanceId: string }[]
        canPay: boolean
        queue: string[]
        currentTargetId?: string
    }
    tenmaMode?: {
        cardId: string
        summonedInstanceId?: string
        queue: string[]
        currentTargetId?: string
    }
    presented: string[]
    ordered?: string[]
    remaining?: string[]
    effectId?: string
    effectDefId?: string
    burst?: { pid: PlayerId; cardId: string }
    flashEffect?: true
    sourceCardId?: string
    effectSource?: PendingChoice["effectSource"]
    recordScope?: string
    waitingEvent?: string
    tenmaOnly?: true
}

// コア除去の対象指定し直し（targetRedirect to:"summonedAndRedesignate"。BS47-033 F47-4・Q7576〜Q7582）の選択待ち。
// mode: one＝指定された対象を指定し直す／allSide＝「相手のスピリットすべて」の陣営を指定し直す／
// allBoth＝「スピリットすべて」は変更できず召喚だけできる。spread＝合計個数の配分宣言後、場の分の配分を指定し直す。
// summonOnly＝対象は変更できず召喚だけできる（coreDrainAllOthers・removeCores target:"event"。Q7582 と同じ形）。designatedIds は提示時点で固定した元の指定
// （2枚目の提示条件はこれで見る）。currentIds はいま有効な対象（one のみ。最後の指定が有効）。
// offer の確認には場の付け替え・【影武者】の選択肢も並べ、使うものを1回の確認で選ぶ（TARGET_REDIRECT.md §1）
export type CoreRemoveRedirectResume = {
    holder: PlayerId
    actorPid: PlayerId
    selfInstanceId: string | null
    action: EffectAction
    mode: "one" | "allSide" | "allBoth" | "spread" | "summonOnly"
    designatedIds: string[]
    candidateIds: string[] // その指定で取りえた候補（場の付け替え先の範囲）
    currentIds: string[]
    chosenSide?: PlayerId // allSide で最後に指定した陣営
    summonCount: number // すでに召喚した枚数
    summonedInstanceId?: string // 直前に召喚した個体（指定し直しの発生源。重装甲の判定に使う。Q7579）
    targetInstanceId?: string // 元の解決に渡された対象（removeCores target:"event" の対象。再入で渡し直す）
    effectId?: string
    effectDefId?: string
    burst?: { pid: PlayerId; cardId: string }
    flashEffect?: true
    sourceCardId?: string
    effectSource?: PendingChoice["effectSource"]
    recordScope?: string
    waitingEvent?: string
} & (
    | {
          stage: "offer"
          handOptions: { label: string; cardId: string }[]
          fieldOptions: { label: string; instanceId: string }[]
          kagemushaOptions: { label: string; cardId: string }[]
          kourinOptions: { label: string; sourceInstanceId: string; effectId: string; cardId: string; originIndex: number }[]
      }
    | { stage: "redesignate"; chosenIds: string[] } // この回の指定し直しで選んだ分
    | { stage: "side" }
)

// removeCores アクションに載せる指定し直しの途中経過（内部用。カードデータには書かない）
export type CoreRemoveRedirectProgress =
    | { designated: string[] } // 指定を集めている途中（複数体指定）
    | {
          offered: true
          mode: "designated" | "redesignated" // designated＝提示を断った元の指定／redesignated＝指定し直した対象
          queue: string[] // 適用待ちの対象の列
          summonedId?: string
      }
    | { offered: true; allSide?: PlayerId; summonedId?: string }

// 対象保護召喚（kind:"targetProtectSummon"。FCB07-11・CB07-050 グラニ・Q21003〜Q21009）の選択待ち
export type TargetProtectResume = {
    holder: PlayerId
    actorPid: PlayerId
    selfInstanceId: string | null
    originalIds: string[]
    originalTargetInstanceId?: string
    action: EffectAction
    effectId?: string
    effectDefId?: string
    burst?: { pid: PlayerId; cardId: string }
    flashEffect?: true
    sourceCardId?: string
    effectSource?: PendingChoice["effectSource"]
    recordScope?: string
    waitingEvent?: string
    redirectOther?: true // C13A-11（CB13-036）：召喚した自身以外の自分のスピリット1体のみへ対象変更
    beforeSpiritIds?: string[] // redirectOther 時、召喚前の自スピリット一覧（新規召喚された自身を除外するため）
} & (
    | {
          stage: "offer"
          offers: { label: string; cardId: string; effectId: string; matchingTargetIds: string[] }[]
      }
    | {
          stage: "pickTarget"
          cardId: string
          effectId: string
          matchingTargetIds: string[]
      }
)
