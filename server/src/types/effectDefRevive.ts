// 破壊・手札戻しなどでフィールドを離れるときに残る／戻る効果（reviveOnDestroy）の定義と、scope ごとに読まれる軸の表
import type { EffectPay } from "./effectPay"
import type { BraveHostKind, CardPick, CardType, Color, EffectAction, FamilyFilter, Keyword, Phase, ResolvedTargetFilter, TargetFilter, WhileCombined } from "../type"
import type { IfCond } from "./ifCond"
import type { MoveKourinOriginFromOriginAction } from "./kourinOrigin"
import type { KourinMode } from "./kourin"
import type { GrandwalkerPick } from "./grandwalkerAction"
import type { SoulCoreZoneCond } from "./soulCoreCond"
import type { AuraCondition } from "./auraCondition"
import type { DateRange } from "../../../shared/rules/dateRange"

// reviveOnDestroy 固有の条件（AuraCondition と共通の条件は AuraCondition 側で受ける。F52A-5）
export type ReviveOnlyCondition =
    | { opponentFieldSymbolColorsAtMost: number }
    | { ownBurstSet: boolean }
    | { ownHandAtLeast: number }
    | { ownSpiritMatches: ResolvedTargetFilter }
    | { selfHasSoulCore: boolean }
    | { selfLinedUp: true }
    | { dateRange: DateRange }
    | { count: "ownCount"; in: number[] } // 「自分のカウント1/3/5/7で」（BS53-050）

export type EffectDefRevive =
    | ({
          id: string
          kind: "reviveOnDestroy" // 破壊される代わりに場に留まる
          levels: number[] | null
          scope: "self" | "ownAll" | "opponentAll" | "ownNexus" | "chosenInstance" // opponentAll＝発生源の持ち主の相手のスピリットが破壊されるとき（PB12-03。コスト・optional は持たせない）。 self＝このスピリット自身／ownAll＝発生源の持ち主のスピリットすべて／ownNexus＝発生源の持ち主のネクサスが破壊されるとき、そのネクサスを場に残す（発生源はネクサス。発生源自身が破壊されたときは発揮できない＝破壊待機状態では疲労できずコストが払えない。STARTER_PLAN §2.2 の2）／chosenInstance＝targetChoiceLendThisTurn で選んだ1体だけ（発生源は仮想発生源）
          perDestroyed?: true // scope:"ownAll" 限定。同時破壊でも破壊された体数ぶん確認する（省略時は同時破壊グループにつき1回。Q22359）
          pickMany?: true // scope:"ownAll" 限定。同時に破壊された対象のうち**戻す体を持ち主が複数選ぶ**（トグル選択）。誘発は同時破壊グループにつき1回（Q22359）。cost（handDiscardOne）は選んだ体数ぶん払う（「破棄した1枚につき1体」。BS13-038・BS10-046。2026-11-10）。perDestroyed とは併用しない
          reviveGroupAll?: true | "allOwnSpirits" // scope:"ownAll" 限定。同時に破壊された該当スピリットすべてを1回のコストで復活させる（Q5323。BS31-065-1）。"allOwnSpirits" は該当スピリットが1体でも含まれれば同時に離れる自分のスピリットすべてを残す（FP18-13。PB18-U07。Q24462）。pickMany・perDestroyed とは併用しない
          whileCombined?: WhileCombined // scope:"self" 専用
          hostKinds?: BraveHostKind[] // ブレイヴ側のエントリ用（scope:"ownAll" の【ネクサス合体中】。合体先の種別がこれに含まれるときだけ。読みは entryActive の combinedGateOk）
          whileKourin?: true
          lentOnly?: boolean // 仮想発生源（lendSelfThisTurn でこのターンだけ貸した効果）からのみ有効
          optional?: true // 承認でコスト支払い＋復活確定、断ればその場で破壊（非対話は即時確定）。省略時は必ず戻る
          filter?: ResolvedTargetFilter // 復活させる（破壊される）スピリットの絞り込み。scope:"self" でも自身に掛かる
          includeSelf?: true // scope:"ownAll" 用。filter に関わらず発生源自身も対象に含める（G45-9・BS45-046）
          includeGrandwalker?: true // C15B-13（CB15-071 衛星ゼア）：scope:"ownAll" 用。自分の創界神ネクサスが破壊されるときも対象に含める
          keywordFilter?: Keyword | Keyword[] // scope:"ownAll" 用。filter.keyword に寄せなかった残り（【激突】。matchesTarget は付与込みで見ないため。BS08-056）
          minFamilies?: number // scope:"ownAll" 用。カード静的な family 配列の要素数。TargetFilter に対応する軸が無い
          requireOwnFieldHasName?: string // 持ち主のフィールドにこのカード名の個体が1体以上いるときのみ
          when: {
              byEffect?: boolean // 自分・相手を問わず効果による破壊のみ（バトル／一騎打のBP比べによる破壊は除く。C-5・BSC32-017）
              byOpponentEffect?: boolean // 相手の効果による破壊のみ
              opponentEffectSourceTypes?: CardType[] // byOpponentEffect をさらに発生源の種類で絞る（「相手のスピリットの効果で」＝["spirit"]。fieldEvent の同名の軸と同じ）
              byOpponent?: boolean // 相手の効果による破壊 または バトルのBP比較による破壊（2026-09-07確認）
              // 自分の効果で自分のスピリットを破壊した場合は含まない。byOpponentEffect より広い
              byBattleVsArmorColor?: boolean // 【装甲】で指定した色の相手とのBP比較による破壊のみ
              byBattleVsHeavyArmorColor?: boolean // 【重装甲】で指定した色の相手とのBP比較による破壊のみ
              byBattle?: boolean
              byBattleKillerLevel?: number // 破壊した側（勝者）の currentLevel
              byBattleKillerMaxBp?: number // 破壊した側（勝者）の実効BP
              byBattleKillerMinBp?: number // byBattleKillerMaxBp の対
              byBattleKillerKinds?: ("spirit" | "ultimate")[] // 破壊した側（勝者）の種別。BPを比べた破壊だけが対象（効果による破壊は成立しない）
              killerFilter?: ResolvedTargetFilter // 破壊した個体そのものの絞り込み（F14。バトル＝バトルの相手（相打ち含む）、効果＝発生源の個体。相手の個体でなければ当たらず、マジック・ネクサスの効果による破壊は発生源の個体が無いので当たらない。合体しているかは破壊解決時点で見る。BS29-060）
              refreshedAtDestroy?: boolean // 破壊された時点で回復状態のときのみ（BS24-033）
          }
          phaseTurn?: { phase?: Phase; turn: "own" | "opponent" | "both" } // 発動できるステップ条件
          revived: { rested: boolean } | { keepState: true } | { toHand: true; braveStay?: "rested" | "refreshed" } | { handOrDeckTop: true; braveStay?: "rested" | "refreshed" } | { toBurst: true } | { toTegamoto: true } | { toTrash: true } // keepState＝破壊時の疲労・回復の状態のまま場に残す（BSC05-011 Lv3「同じ状態で」。待機を解くのは stayOnFieldRevived）。handOrDeckTop＝toHand と同じく場に残らず（コアはリザーブへ）、行き先を持ち主が手札かデッキの上から選ぶ（非対話は手札。選択は handleAction の末尾で出す＝pendingReviveDestinations。braveStay も toHand と同じ）。toBurst の Q3469（解決中は発動不可）は未実装（簡略化）。toTegamoto＝トラッシュではなくオープンして手元に置く（BS42-087-1。Q22819・Q22820）。toTrash＝手札/デッキに戻らずトラッシュに置く（F51-24・BS51-063-1）
          then?: EffectAction // 復活が成立した後に解決するアクション（BS19-X05「フィールドに残り、1枚ドローする」）
          thenOnlyIfSourceOnField?: true // F31-8（BSC31-045-1・Q12200）：then の解決直前に発生源が場に残っているときだけ then を解決する（発生源自身が手札へ戻ったときはドローしない）
          thenOnlyIfSourceSelf?: true // F46-20（BS46-077）：復活・手札戻しの対象が発生源自身であるときだけ then を解決する
          // false＝回復／true＝疲労。toHand＝場に残らず手札へ（コアはリザーブへ）。braveStay 指定時は合体していたブレイヴを確認なしで指定状態のまま残す。省略時は detachBravesOnLeave へ
          cost?: {
              returnSelfToHand?: true // 発生源自身を手札に戻すことがコスト。発生源が破壊待機中（同時破壊）でも払える（Q2814）。同時に破壊された2体目以降は1回しか払えない（groupOnce）
              returnCombinedBraveToHand?: true // 発生源のブレイヴ（このホストと合体中）を手札に戻すことがコスト（BS30-063【合体時】）。発生源は合体中ブレイヴの走査から引数で渡る。合体が解けていれば支払い不可＝不発
              exhaustSelf?: true // 疲労済みなら支払えず不発
              sourceCoresToTrash?: number // 足りなければ支払い不可＝不発
              keepOneCoreRestToTrash?: boolean // 自身のコアを1個だけ残し、残りをトラッシュへ
              oneCoreToVoid?: boolean // コア1個の個体は支払い不可＝不発
              oneCoreToTrash?: boolean // コア1個の個体でも支払う（2026-08-14確認。破壊待機中はコアが乗ったままなので成立し、待機解除の後に維持コア割れで消滅する）
              reserveCoresToTrash?: number // 自分のリザーブのコアN個をトラッシュへ（F19・SD38-001）
              fieldOrReserveOneToTrash?: boolean // リザーブに無ければ自分のフィールドから（発生源自身を除く）
              handDiscardOne?: boolean // 手札1枚を破棄。対話では持ち主が選ぶ（2026-11-05 ユーザー確認）、非対話は末尾。払えなければ不発
              handDiscardMany?: number // 手札を指定枚数（2以上）破棄する（BS41-X02-3）。候補が足りなければ不発。対話では持ち主が1枚ずつ選び、選び終わってからまとめて破棄する
              alsoFromTegamoto?: true // handDiscardOne の破棄元に手元のマジックも加える（手札か手元かは持ち主が選ぶ）。pickMany とは併用しない
              handDiscardCardType?: CardType // 手札を末尾からその種別に絞って探す
              handDiscardColor?: Color // handDiscardOne で破棄する手札の色を絞る（BS39-037-2：黄のスピリットカード）
              // デッキを上から1枚破棄し、その1枚が条件に合うときだけ成立する。deck＝どちらのデッキか（opponent は P16-06）
              millOneMatching?: { deck: "own"; color: Color; cardType: CardType | CardType[]; thenHandIfNameIncludes?: string } | { deck: "opponent"; cardType: CardType | CardType[] } // cardType の配列＝どれかの種別（BS26-013「紫のスピリット/ブレイヴ」） // 成立可否と独立に、thenHandIfNameIncludes に名前が一致すれば手札へ
              exhaustOwnFamilyOne?: FamilyFilter // 疲労させる1体。exhaustOwnOne の系統だけを書く省略形（データの書き換えはせず両方を読む）
              exhaustOwnOne?: ResolvedTargetFilter // 疲労させる1体をこの絞り込みで選ぶ。対話モードでは持ち主が選ぶ（候補1体なら選ばせない。2026-11-05 ユーザー確認）。非対話は実効BP最小を自動選択
              exhaustOpponentOne?: ResolvedTargetFilter // 疲労させる1体を相手のフィールドからこの絞り込みで選ぶ（BS24-040）。耐性で疲労させられなければ支払い不可＝不発
              exhaustAnyOne?: ResolvedTargetFilter // 自分・相手どちらかのフィールドから（自身以外）回復状態のスピリット1体を疲労させることがコスト（CB02-025-2 Q12930）
              returnOpponentOne?: ResolvedTargetFilter // 手札に戻す1体を相手のフィールドからこの絞り込みで選ぶ（BS41-CP07）。耐性等で戻せなければ支払い不可＝不発
              destroyOwnNexusOne?: true | { nameContains: string } // 破壊する1つ。対話モードでは持ち主が選ぶ（候補1つなら選ばせない。2026-11-05 ユーザー確認）。非対話は先頭を自動選択。nameContains 指定時はその文字列をカード名に含むネクサスのみ（BS42-065-2）
              ownLifeOneToVoid?: boolean // リザーブへは戻らない。ライフ0なら不発。結果0になればそのまま勝敗が決まる
              ownLifeOneToReserve?: boolean // 自分のライフのコア1個を自分のリザーブへ。ライフ0なら不発
              millSelfCount?: number // 自分のデッキを上からこの枚数だけ無条件に破棄
              opponentMillCount?: number // 相手のデッキを上からこの枚数だけ破棄する（相手のデッキが足りなければ払えない。BS26-040）
              opponentUltimateCoreOneToReserve?: true // 相手のアルティメット1体（コアのあるもの）のコア1個を相手のリザーブに置く（持ち主が選ぶ。BS26-009）
              opponentHandDiscardRandomOne?: true // 相手の手札1枚を内容を見ないで選んで破棄する（BS30-035）。相手の手札が無い・破棄できない・手札が効果を受けないなら支払い不可＝不発
              exhaustOwnSameFamilyOne?: true // このスピリット自身の系統と一致する、自身以外の持ち主のフィールドの回復状態スピリット1体
              opponentLifeOneToTrash?: true // 相手のライフが0なら不発。結果0になれば持ち主の勝利が決まる
              opponentLifeOneToVoid?: true // 相手のライフの通常コア1個をボイドに置く（[ソウルコア]はボイドに置けないため対象外。CB06-041 Q13351）
              discardOwnBurst?: true // 自分のバースト1つを破棄することがコスト
              discardOpponentBurst?: true // 相手のバースト1つを破棄することがコスト（破棄できないバーストなら払えない。BSC30-012）
              discardUnderOne?: true // このスピリットの下のカード1枚を破棄することがコスト（BS19-X02）。無ければ不発
              moveKourinOrigin?: MoveKourinOriginFromOriginAction // 煌臨元カードを動かすことがコスト（N1。BS40-CP04等 dest:trash／SD38-006 dest:hand。host:"eventTarget" は破壊される個体）
              trashCardsToHand?: { pick: CardPick; count: "all"; min: number } | { pick: CardPick; count: number } // 自分のトラッシュにある pick に合うカードを手札に戻すことがコスト（count:"all" はすべて戻す PX14-05、数値は枚数指定 BS41-018。候補が足りなければ不発）
              destroySelf?: true // 発生源自身を破壊することがコスト（BS25-047）。破壊されない状態・破壊待機中なら支払い不可＝不発
              exhaustOwnNexusOne?: true // コア最少の個体を選ぶ簡略化。候補が無い・相手のconstraintで疲労させられないなら不発
              voidOneToSelf?: true // F4（BSC15-007-2）：ボイドからコア1個をこのスピリット自身に置くことがコスト。ボイドからコアを増やせない制限（coreGainCap）で置けなければ支払い不可＝不発
              voidOneToLife?: true // BS44-052-2：ボイドからコア1個を自分のライフに置くことがコスト。ボイドからライフにコアを置けない制限で置けなければ支払い不可＝不発
              trashNonSoulOneToLife?: true // F46-8（BS46-018-2）：自分のトラッシュの[ソウルコア]以外のコア1個を自分のライフに置くことがコスト。通常コアが無い・ライフに置けない制限があれば支払い不可＝不発
              ownLifeOneToSelf?: true // F29（BS33-046-1）：自分のライフのコア1個をこのスピリット自身に置くことがコスト。ライフ0なら不発
              ownLifeOneToTrash?: true // F5253-14（BS52-055）：自分のライフのコア1個を自分のトラッシュに置くことがコスト。ライフ0なら不発
              reserveOneToSelf?: true // 自分のリザーブのコア1個をこのスピリット自身に置くことがコスト（BSC35-A002-1）。リザーブ0なら不発
              coresToLeaving?: {
                  from: "ownLife" | "ownReserve" | "selfNexus" | { grandwalker: GrandwalkerPick }
                  perTarget: "any" | number
                  stayKinds: ("spirit" | "ultimate" | "brave" | "nexus")[]
              } // FC2-5b（CB02-X06-2）・BS46-056・G47-5（BS47-032-2）・F47-7（BS47-038）・FCB07-16（CB07-CP02）・F0911-22（CB09-075）：ライフ・リザーブ・発生源の通常ネクサス自身または創界神ネクサスから今回フィールドを離れる対象群へコアを配分し、コアを置いたうち stayKinds に合う個体だけを revived 状態で残す
              actionStaysIf?: IfCond // action を解決し終えた後に見て、成り立たなければ「残る」を断ったのと同じく元の行き先へ動かす（コストは払ったまま。BS50-060-2）
              noOwnBurst?: true // F29：ライフを減らすコストによる減少で、自分のバーストを発動できない
              denyBurstEffect?: true // F5253-31（BS53-046 Q8379）：ライフを減らすコストによる減少で、バーストは発動できるがバースト効果を発揮できない（noOwnBurst とは併用不可）
              revealHandCard?: CardPick // 手札の条件に合うカード1枚を相手に見せる（Q5553：見せ続けず手札のまま）
              summonBraveFromHand?: { family: FamilyFilter } // 自分の手札にある指定系統のブレイヴカード1枚をコストを支払わずに召喚することがコスト（破壊待機中の対象への直接合体も可。対象が消滅するコア移動は不可。F6・BS39-RV002・Q6316・Q6317）
              summonSpiritFromHand?: { family: FamilyFilter; cost?: number; pay: EffectPay } // F45-17（BS45-X04）・G45-8（BS45-035）：自分の手札にある指定系統（・指定コスト）のスピリットカード1枚を pay（1〜2コスト等）支払って召喚することがコスト
              action?: EffectAction // G45-3（BS45-009）・G45-9（BS45-046）：pay 経由で支払うコストのアクション（takeGrandwalkerCores・removeCores 等）。確認承諾後に pay(confirmed:true, cost:action, then:reviveFinishInternal) で解決し、プレイヤーが支払い元を選べる
              kourinStack?: KourinMode & { pick?: CardPick } // このスピリットに《煌臨》でカードを重ねることがコスト（N5・BS40-052、BS42-025-2）。その回の重ね方を全部書く（KOURIN.md §4.5）。pick は重ねるカードへの絞り込み（省略時は制限なし）。残ったあと『煌臨時』も「《煌臨》したとき」も起きる
              drawOwn?: number // 自分のデッキからN枚ドローすることがコスト（BS41-073-2）。デッキがN枚未満またはドローできない効果を受けているときは払えない
          }
          condition?: ReviveOnlyCondition | AuraCondition // selfLinedUp＝発生源自身がマイユニットで並べられている間（N9・BSC23-030-2）。AtMost＝相手シンボル色数（重複除く）がこの値以下／ownBurstSet＝セット中(true)/未(false)／selfHasSoulCore＝発生源自身に[ソウルコア]が置かれている間(true)／置かれていない間(false)（F28・F26）／count＝if の count 条件と同型（BS41-025-2）。それ以外の条件（anyOf・allOf 等）は AuraCondition として checkAuraCondition で評価する（F52A-5）
          alsoVoidCoreToReserve?: number // 復活の成立とセットで、ボイドからリザーブに置くコアの数
          alsoVoidCoreToSelf?: number // F45-17（BS45-X04）：復活の成立とセットで、ボイドからこのスピリット自身に置くコアの数（置けない制限下でも破壊・バウンスなら残れるが消滅は残れない。Q7429・Q7431）
          alsoVoidCoreToRevived?: number // F47-25（SD47-003-2）：残した各個体にボイドから置くコアの数（scope:\"ownAll\"／\"chosenInstance\" 専用。scope:\"self\" は alsoVoidCoreToSelf を使う。revived が場に残る形（rested／keepState）だけ。validate-cards が検査。置けない制限下ではコアは置かれず、消滅で残した個体は維持コア割れで消滅する）
          alsoOnReturn?: "leave" | "handOrDeck" | "hand" // when の条件で戻るときも、同じコストで revived の状態で場に残る。leave＝「フィールドを離れるとき」（手札・手元・デッキ・除外。Q17032）、handOrDeck＝「手札かデッキに戻るとき」（手元・除外は含まない。BS19-X02・PX13）、hand＝「手札に戻るとき」限定（BS51-003）。cost が無ければ無償で残る
          returnOnly?: true // alsoOnReturn と併用。戻るときだけ残り、破壊・消滅では残らない（PX13 共通・BS51-003）
          onVanishByOpponent?: true // F4（BSC15-007-2）：破壊ではなく、相手の効果による消滅（消滅待機）のときにだけ場に残る。破壊待機では発揮しない（when は使わない）
          alsoOnVanishByOpponent?: true // F17（BS39-037-2）：when に一致する破壊に加えて、相手の効果による消滅（消滅待機）のときも発動する（onVanishByOpponent・thenOnlyOnVanishByOpponent とは併用しない）
          thenOnlyOnVanishByOpponent?: true // BS41-RV009-3（Q6619）：相手の効果による消滅（消滅待機）のとき、場には残さず then だけを解決する（alsoOnVanishByOpponent・onVanishByOpponent とは併用しない。排他は validate-cards.ts が検査）
          immuneToOpponentEffect?: true // W49-2（BS49-007 Q7763）：この効果は相手の効果を受けない（破壊時・離脱時の効果無効や発揮されないを貫通する）
      } & (
          | {
                oncePerTurn?: boolean // 発生源1つにつきターン1回
                onceScope?: "name" // oncePerTurn と併用。プレイヤー・カード名ごとにターン1回（BS43-X05-3 Q7062）
                limit?: never
            }
          | {
                limit: { per: "turn" | "game"; count: number } // 発生源1つにつきターンに count 回まで（CB06-019・CB06-041）、またはゲーム中に count 回まで（CB06-CP02）
                oncePerTurn?: never
                onceScope?: never
            }
      ))

// ── reviveOnDestroy の scope×軸 許可表（#1268 項目10）──────────────────
// 読み手（logic/revive.ts）は scope ごとに経路が分かれ、読む軸集合が違う。
// 対象外 scope に軸を書いても型（1つの optional 袋）は通ってしまい、
// 制限が無言で消えて発火する（fail-open）か、軸自体が無視される。
// JSON データは型検査の外なので、scripts/validate-cards.ts がこの表を import して落とす。
// 許可集合は読み手由来（各経路が実際に読む軸だけ）。
export type ReviveOnDestroyScope = "self" | "ownAll" | "opponentAll" | "ownNexus" | "chosenInstance"

// scope ごとに読まれる軸（id/kind/levels/scope/when/cost/revived を除く）
export const REVIVE_ON_DESTROY_SCOPE_AXES: Record<ReviveOnDestroyScope, readonly string[]> = {
    // 自身の経路：keywordFilter/minFamilies/perDestroyed/pickMany/reviveGroupAll/lentOnly は読まれない
    self: [
        "whileCombined", "hostKinds", "whileKourin", "optional", "filter", "requireOwnFieldHasName", "phaseTurn", "then", "thenOnlyIfSourceOnField",
        "oncePerTurn", "onceScope", "limit", "condition", "alsoVoidCoreToReserve", "alsoVoidCoreToSelf", "alsoOnReturn", "returnOnly", "onVanishByOpponent", "alsoOnVanishByOpponent", "thenOnlyOnVanishByOpponent", "immuneToOpponentEffect",
    ],
    // 他の発生源の経路：requireOwnFieldHasName は読まれない
    // （alsoOnReturn・returnOnly は bounceStayChoice が scope:"ownAll" も見る）
    ownAll: [
        "ability", "perDestroyed", "pickMany", "reviveGroupAll", "whileCombined", "hostKinds", "whileKourin", "lentOnly", "optional", "filter", "includeSelf", "includeGrandwalker",
        "keywordFilter", "minFamilies", "phaseTurn", "then", "thenOnlyIfSourceOnField", "thenOnlyIfSourceSelf", "oncePerTurn", "limit", "condition",
        "alsoVoidCoreToReserve", "alsoVoidCoreToRevived", "alsoOnReturn", "returnOnly", "onVanishByOpponent", "alsoOnVanishByOpponent",
    ],
    // ownAll と同じ経路だが対象は選んだ1体だけ（C15B-8：戻し経路 bounceStayChoice・bounceGate も chosenInstance を見る）
    chosenInstance: [
        "perDestroyed", "pickMany", "reviveGroupAll", "whileCombined", "whileKourin", "lentOnly", "optional", "filter",
        "keywordFilter", "minFamilies", "phaseTurn", "then", "thenOnlyIfSourceOnField", "thenOnlyIfSourceSelf", "oncePerTurn", "limit", "condition",
        "alsoVoidCoreToReserve", "alsoVoidCoreToRevived", "alsoOnReturn", "returnOnly", "onVanishByOpponent", "alsoOnVanishByOpponent",
    ],
    // 相手側の発生源の経路。確認・コスト支払い・then・alsoVoidCoreToReserve は
    // 破壊された側の持ち主に対して解決されるため、書くと支払者・受益者が逆になる。
    // perDestroyed/pickMany/reviveGroupAll の選択も破壊された側に出るため書けない
    opponentAll: [
        "whileCombined", "whileKourin", "lentOnly", "filter", "keywordFilter", "minFamilies", "phaseTurn", "condition",
        "onVanishByOpponent", "alsoOnVanishByOpponent",
    ],
    // ネクサス版は固定実装（tryNexusReviveOnDestroy）：発生源の疲労（cost.exhaustSelf）で
    // 疲労状態で残るだけ。when/revived/then 等は読まれない（when は空、revived は {rested:true} のみ）
    ownNexus: ["filter", "optional"],
}

// when の軸（matchesWhen が読むもの。未知の軸は条件が無言で消える）
export const REVIVE_ON_DESTROY_WHEN_AXES = [
    "byEffect", "byOpponentEffect", "opponentEffectSourceTypes", "byOpponent", "byBattleVsArmorColor",
    "byBattleVsHeavyArmorColor", "byBattle", "byBattleKillerLevel", "byBattleKillerMaxBp",
    "byBattleKillerMinBp", "byBattleKillerKinds", "killerFilter", "refreshedAtDestroy",
] as const

// cost の本軸。applyCost は if 連鎖で先頭の1つだけ払うため、本軸は最大1つ
// （exhaustOwn* の3表記は同じ「自分の1体を疲労」スロットで、合わせて1つと数える。
// exhaustOwnOne と系統表記の併用は候補の絞り込みとして両方読まれる）
export const REVIVE_ON_DESTROY_COST_AXES = [
    "returnSelfToHand", "returnCombinedBraveToHand", "exhaustSelf", "sourceCoresToTrash",
    "keepOneCoreRestToTrash", "oneCoreToVoid", "oneCoreToTrash", "reserveCoresToTrash",
    "fieldOrReserveOneToTrash", "handDiscardOne", "handDiscardMany", "millOneMatching", "exhaustOwnFamilyOne",
    "exhaustOwnOne", "exhaustOpponentOne", "exhaustAnyOne", "returnOpponentOne", "destroyOwnNexusOne", "ownLifeOneToVoid",
    "ownLifeOneToReserve", "millSelfCount", "opponentMillCount", "opponentUltimateCoreOneToReserve",
    "opponentHandDiscardRandomOne", "exhaustOwnSameFamilyOne", "opponentLifeOneToTrash", "opponentLifeOneToVoid",
    "discardOwnBurst", "discardOpponentBurst", "discardUnderOne", "moveKourinOrigin", "trashCardsToHand", "destroySelf",
    "exhaustOwnNexusOne", "voidOneToSelf", "voidOneToLife", "trashNonSoulOneToLife", "ownLifeOneToSelf", "ownLifeOneToTrash", "reserveOneToSelf", "coresToLeaving", "revealHandCard", "summonBraveFromHand", "summonSpiritFromHand",
    "action", "kourinStack", "drawOwn",
] as const

// cost の修飾軸→併用必須の本軸（単独で書くと読まれない）
export const REVIVE_ON_DESTROY_COST_MODIFIERS: Readonly<Record<string, string | readonly string[]>> = {
    alsoFromTegamoto: "handDiscardOne",
    handDiscardCardType: "handDiscardOne",
    handDiscardColor: "handDiscardOne",
    noOwnBurst: ["ownLifeOneToSelf", "ownLifeOneToTrash"],
    denyBurstEffect: "ownLifeOneToSelf",
    actionStaysIf: "action",
}

// revived の軸（braveStay は toHand/handOrDeckTop の修飾）
export const REVIVE_ON_DESTROY_REVIVED_AXES = [
    "rested", "keepState", "toHand", "handOrDeckTop", "toBurst", "toTegamoto", "toTrash", "braveStay",
] as const
