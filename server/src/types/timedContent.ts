// 期間つき効果の中身 TimedContent（timedEffects に積む記録の種類）
import type { EffectAction, Runtime } from "./effectAction"
import type { FamilyFilter } from "../type"
import { TargetFilter } from "./targetFilter"
import { EffectCounter } from "./effectCounter"
import type { AuraCondition } from "./auraCondition"
import type { AuraCounter } from "./auraCounter"
import type { CantRefreshDef } from "./cantRefresh"
import type { CoresProtectedRule } from "./coresProtected"
import { Keyword } from "./keyword"
import { Color, SymbolMark, CardType, ResolvedTargetFilter, TriggerEvent, PlayerRuleDef, ImmuneSource, EffectDef, PlayerId } from "../type"

// 期間つき継続効果（timedEffect）の内容。bp の amountCounter は、全体ルールでは計算のたびに数え直す（ダークパワーの Q&A）。
// countOnce は「〜した回数」のように再計算すると意味が変わるカウンタ（lastFunsaiSpirits 等）用：解決時に固定する（旧 selfBuff と同じ）
type BattleResultTrigger = "onBattleWin" | "onBattleDestroy" | "onBattleLose"

// フラッシュ効果を使うときの代価（shared/rules/flashUseTax.ts）
export type FlashTax = { type: "cores"; count: number } | { type: "exhaustOwnSpirit" }

// 選んだシンボル1つの由来（F52B-9・BS52-064_B Q23081〜Q23084）
export type SymbolNegateOrigin =
    | { kind: "base"; index: number }
    | { kind: "brave"; braveInstanceId: string; index: number }
    | { kind: "continuousAdded"; index: number }
    | { kind: "summonAdded"; index: number }
    | { kind: "timedAdded"; recordSeq: number; index: number }

export type TimedContent =
    | { type: "flashUseTax"; tax: Extract<FlashTax, { type: "exhaustOwnSpirit" }> } // この個体を持つ側の相手が払う
    | CantRefreshDef // 寿命 nextRefresh では by:"step"＝次のリフレッシュステップで回復しない
    | { type: "combineLimitBonus"; amount: number } // 合体できるブレイヴの上限数を増やす（combineLimitFor が読む。期間 battle で、バトル後にあふれた分は separateBravesOverLimit が分離する）
    | { type: "cantAttack" }
    | { type: "effectsDisabled"; exceptContinuous?: true } // 効果を失い、新たに得ることもない（付与されたキーワードも。instEffectsSuppressed が読む）。exceptContinuous＝継続効果（とキーワード）は失わない。誘発・起動・Uトリガーだけを止める（BS28-082）。読むのは entryActive・fireTrigger・uTrigger・fieldEventTriggers（effectSources／keywordState は読まない）
    | { type: "vanillaAs" } // 効果の記述を持たないスピリットとして扱う（instIsVanilla が読む）
    | { type: "countsAsKourin" } // 煌臨元カードが無くても【煌臨中】として扱う（G50-4・BS50-010-2。Q7906。applyTimedCopies が timedCountsAsKourin へ写し、instIsKourin が読む）
    | { type: "mustAttack"; targetSelf?: true; targetInstanceId?: string } // 可能ならば必ずアタックする（期間は turn・firstAttack）。targetSelf＝解決時に発生源（合体スピリットならホスト）を targetInstanceId へ束縛し、その個体への指定アタックを強制する（指定先が場を離れた・指定できない間は強制が消える：BSC21-008-1）
    | { type: "canBlockWhileRested" } // 疲労状態でもブロックできる（期間は turn のみ。1体は自分のスピリットから選ぶ）
    | { type: "canBlockUnblockable" } // 「ブロックされない」効果を受けない（C13B-11・CB13-076。constraint:"canBlockUnblockable" の期間つき版。shared/block.ts が読む）
    | { type: "blockableWhileRested" } // この個体のアタックを、相手は疲労状態のスピリット/アルティメットでもブロックできる（BS35-X03【飛翔】・Q5829・Q5830。「回復状態でないとブロックできない」ルールを変更する効果のため耐性を見ない。期間は battle）
    | { type: "opponentMustBlock"; includeUltimate?: true; shinGekitotsu?: true } // このスピリットのアタックに対し、相手は可能ならば必ずブロックする（アタックする側に掛ける。【激突】を与えるのではないので「【激突】を持つ」には数えない）。includeUltimate＝アルティメットにもブロック義務が掛かる。shinGekitotsu＝真・激突由来（BS31-004-1 の指定はこの印のある記録と連刃だけに付く。「相手は可能ならブロックする」だけの効果には付けない）
    | { type: "mustBlock" } // 可能ならばブロックしなければならない（期間は battle。その個体でブロックできるなら、ライフで受ける・ほかの個体でブロックは検証で拒否する。26RSD03-007）
    | { type: "onDestroyWhileBlocking"; action: EffectAction } // ブロックしているこのスピリット/アルティメットが破壊されたとき（消滅除く）、記録を出した側が action を発揮する。複数回掛かれば重複する（FCB06-20・CB06-076・Q26274〜Q26296）
    | { type: "grantTrigger"; trigger: Exclude<TriggerEvent, BattleResultTrigger>; action: EffectAction; battleRole?: "attacker" | "blocker"; targetFilter?: TargetFilter; optional?: true; oncePerTurn?: true } // 誘発効果を与える（期間は turn、または自分1体に限り battle。1体は自分のスピリットから選ぶ）。targetFilter＝イベントの相手役（onBlocked ならブロッカー）が合うときだけ発火。optional＝「〜できる」：発火したとき持ち主に発動するかを聞く（2026-11-06 ユーザー確認：任意効果の聞き方に揃える）。oncePerTurn＝付与された誘発をターンに1回に制限（G47-20・BS47-CP07）
    // BP比較の結果で働く誘発を与えるときは、相手の種類（スピリットだけか、アルティメットも含むか）を必ず書く。省くとアルティメットに勝ったときも働いていた（2026-12-26、メテオストームなど10枚）
    | { type: "grantTrigger"; trigger: BattleResultTrigger; action: EffectAction; battleRole?: "attacker" | "blocker"; targetFilter: TargetFilter & { kinds: ("spirit" | "ultimate")[] }; optional?: true; oncePerTurn?: true }
    | { type: "grantEntry"; cardId: string; effectId: string } // 別カードの誘発エントリ1つを、この個体の効果として持つ（条件・eventTarget・optional ごと。イリテバンが借りた結果連動型。#505）
    | { type: "grantEntry"; entry: Extract<EffectDef, { kind: "fieldEvent" }> } // 実行時に絞り込みを束縛した fieldEvent エントリを、この個体の効果として持つ
    | { type: "funsaiMillBonusPerSymbol"; color: Color } // この個体の【粉砕】で破棄するカードを、持ち主の color のシンボル1つにつき+1枚する（BSC32-039。シンボル数は【粉砕】の発揮のたびに数え直す。判定は logic/keywords/funsai.ts の funsaiBonusTotal。期間は turn だけ）
    | { type: "uTriggerDestroyBpBonus"; amount: number } // そのアルティメット（BS26-004 はスピリット）自身の効果による「BP◯以下を破壊する」（数値の上限）の上限を足す（destroyBpThresholdBonus の期間つき版。SJ14-27-3。アルティメットの破壊効果はUトリガーのヒット効果だけなので、Uトリガーに絞らず self の数値上限の破壊すべてに乗る）
    | { type: "kindSwitch"; effect: "exhaust" | "bpDestroy" } // このスピリット（合体中のブレイヴ含む）の「相手への疲労効果」「BP破壊効果」の対象をアルティメットに変えられる期間（BS26-053・057。効果ごとの確認は exhaustKindSwitch.ts。「最もBPが高いもの」を破壊する効果は BP破壊効果に入らない：Q20385）
    | { type: "uTriggerHitReversed" } // そのアルティメットのヒット効果に書かれた「相手」を「自分」と読む（BS26-080）
    | { type: "uTriggerSuppressed" } // そのアルティメット自身のUトリガーを行わない（期間は turn。置かず・ヒットも起きない。SD28-015）
    | { type: "suppressTrigger"; trigger: TriggerEvent } // そのスピリット自身の指定トリガーの効果が発揮されない（期間は turn のみ。onAttack は『合体アタック時』も含む）
    | { type: "attackStepEffectsDisabled"; turn: "own" | "opponent" } // そのスピリットの『自分／相手のアタックステップ』（turn で指定）の効果すべてが発揮されない（期間は turn のみ。解決済みの継続効果も止まる＝Q4521。entryActive が読む。BS23-032・BSC16-028-2）
    | { type: "cantBlock" }
    | { type: "braveBpBonusZero" } // 効くのは target.kind:"player" の持ち主の合体スピリット。TimedRecord.sourceInstanceId の発生源が場を離れたら戻る（Q20310・Q20311）
    | { type: "braveCostAs"; value: number } // 合体スピリットのコストに足すブレイヴ分を value として扱う。期間 effect は効果の解決が終わるまで（Q4418・Q4419）
    | { type: "bp"; amount: number; amountCounter?: EffectCounter; countOnce?: true }
    | { type: "keyword"; keyword: Keyword; colors?: Color[]; sourceMaxCost?: number; sourceLevels?: number[]; count?: number } // colors＝【装甲】の色。sourceMaxCost＝【PS装甲】【VPS装甲】【弾幕】の上限コスト。sourceLevels＝【TP装甲】のLv。count＝【強襲：N】の N（省略は1）
    | { type: "playerRule"; rule: PlayerRuleDef; activeWhile?: { handAtLeast: number } | { condition: AuraCondition } } // プレイヤーに掛かる「このターンの間」の制約。効くプレイヤーは timedEffect の side。activeWhile＝制限を受ける側の手札がその枚数以上の間だけ効く（毎回判定）。{ condition } は発生源側基準の AuraCondition（C15B-2・CB15-047 Q14483）
    | { type: "unblockable"; from?: ResolvedTargetFilter; fromMaxBpSelf?: true; fromLowerLevelSelf?: true; fromMaxCostSelf?: true; fromMaxCoresSelf?: true; fromMaxCostCounter?: "uTriggerHitCardCost"; opponentOnly?: true; whileOpponentSpiritsNone?: true; activeWhile?: { count: AuraCounter; atLeast: number } } // 相手のスピリットにブロックされない。from に合う相手からだけ（省くとどの相手からも）。opponentOnly＝効果文が「相手のスピリットに」と陣営を指定している（強制ブロックでアタッカーと同じ陣営の個体には効かない。2026-10-23 ユーザー裁定）。条件つきでも「ブロックされない効果を持つ」に数える（2026-09-25 ユーザー決定）。fromMaxBpSelf＝置く時点の self の実効BP以下の相手からだけ（値は置く時点で固定。26RBS02-X11「そのBP以下の相手のスピリットから」）。fromLowerLevelSelf＝ブロック宣言時点でこの個体より低いLvの相手からだけ。fromMaxCostSelf＝ブロック宣言時点でこの個体のコスト以下の相手からだけ（BSC21-X03-2）。fromMaxCoresSelf＝ブロック宣言時点でこの個体のコア数以下の相手からだけ（コア数増減に追従。BS39-X03 Q6289）。fromMaxCostCounter＝Uトリガーでヒットした札の印刷コスト以下の相手からだけ（uTrigger.ts の withUTriggerHits が置く時点で cost.max へ解決する。BS24-072・073）。whileOpponentSpiritsNone＝アタッカーの持ち主から見た相手のスピリットが1体もいない間だけ（ブロック宣言のたびに見直す「間」。アルティメットは数に入らない。BS25-059）
    | { type: "battleLock"; lock: "flash" | "allFlash" | "flashMagic" | "burst" | "magic"; colors?: Color[] } // colors＝lock:"burst"限定：その色のバーストカードだけ発動できない（BS19-060「相手は白のバーストを発動できない」）。flashMagic＝フラッシュタイミングでのマジックの使用だけを止める（手札のスピリットや【覚醒】は止めない）。allFlash＝プレイヤー対象の「フラッシュ効果を使えない」（手札耐性貫通・場のフラッシュ起動能力・バースト後のフラッシュ効果も止める。BSC22-X03-2・Q11775〜Q11777）
    | { type: "compareBy"; by: "level" | "cores" | "cost" } // このバトルの解決で BP の代わりに比べるもの（期間は battle のみ。複数重なったら level→cores→cost の順で優先）
    | { type: "compareBy"; by: "instanceBp"; instanceId?: string; forPid?: PlayerId } // forPid 側のバトルしている個体のBPのかわりに、instanceId の個体の比べる時点のBPを使う（Q25322。バトルしている個体は変わらない）。instanceId は省略すると直前の指定（lastTargets）の先頭に束縛し、forPid は置いた側になる。Lv・コア・コストの比較があればそちらが優先
    | { type: "restedNexusEffectsDisabled" } // 疲労状態のネクサスすべて（両陣営）の効果が発揮されない（期間は battle のみ、target.kind:"battle"）。ネクサスの疲労は元から効果を止めないので、止める側を内容として持つ
    | { type: "noBpCompareDestroy" } // BP比べでは破壊されない（期間は battle。バトルは成立し、相手側の破壊判定は通常どおり。26RBS03-036）
    | { type: "levelCostUp"; amount: number; nexus?: true } // 「このターンの間、相手のスピリットすべてのLvコストを+N」。nexus＝スピリットでなくネクサスすべてに掛ける（記録の当たり判定は constraints.ts timedRecordsOn）。levelCostMod（継続）の期間つき版。「すべて」の記録としてスピリットに当たり【装甲】で防げる（Q19854）。判定は continuous.ts applyTimedCopies と summonLevelCostBonus
    | { type: "levelCostSet"; level: number; value: number } // 「このターンの間Lv◯コストを◯として扱う」（BS44-026）。applyTimedCopies が inst.levelCostSetContinuous へ写す
    | { type: "indestructible" } // 破壊されない（期間は battle。BP比べ・効果のどちらの破壊も、自分の効果による破壊も防ぐ。Q19092：BS24-071のUトリガーが自身のバトル終了時の破壊を防ぐ）
    | { type: "effectIndestructible"; by: "opponent" | "any" } // 効果で破壊されない（期間つき。by は必須で既定なし。BP比べ・コストの破壊は防がない。判定は destroyDenial の cause:"effect" の所だけ。BS41-067）
    | { type: "effectUnbounceable"; by: "opponent" | "any"; to: ("hand" | "deck")[] } // 効果でフィールドから手札/デッキに戻らない（期間つき。判定は bounceDenial。FCB07-11・CB07-050 グラニ）
    | { type: "swapBattleBp" } // このバトルのBP比較で、バトルしている2体のBPを入れ替える（期間は battle のみ。使用者がバトルに参加していないと不発。compareBy があればそちらが優先）
    | { type: "invertBattleWinner" } // このバトルの解決で値が高い方が破壊される（期間は battle のみ。装甲では防げない）
    | { type: "symbolAdd"; color?: SymbolMark | { anyOf: Color[] }; count?: number; countCounter?: never; liveCounter?: never; declared?: "match"; activeWhile?: AuraCondition } // 持っているシンボルと同じ色のシンボルを1つ追加する。color 指定時は、その色（または究極・{ anyOf } の複数色1シンボル）を count 個（既定1）追加する（自分のスピリット1体を filter で選ぶ。26RBS03-X08）。activeWhile＝発生源側基準の動的有効条件（C15B-3・CB15-047 Q14485）
    | { type: "symbolAdd"; color: SymbolMark; count?: number; countCounter: EffectCounter; countMax?: number; liveCounter?: never; declared?: "match"; activeWhile?: AuraCondition } // countCounter＝置く時点で countedAmount で数えて count に固定する一般の EffectCounter（"uTriggerHits" は uTrigger の withUTriggerHits が先に解決する。BS28-X03／"lastDestroyedSymbols"＝BS34-06-2／{ownSpirits:{family}}＝BS39-RVX01）。countMax＝追加する個数の上限（W49-17・BS49-10thX01・BS49-X04）
    | { type: "symbolAdd"; color: SymbolMark; count?: never; countCounter?: never; liveCounter: EffectCounter; declared?: "match"; activeWhile?: AuraCondition } // liveCounter＝盤面が変わるたびに数え直す動的なシンボル追加（F30-13。BSC30-X01 Q12149・Q12150。continuous.ts の applyLiveTimedSymbolAdds が BP 再計算後に数える）
    | { type: "symbolAddFromOwn"; filter: TargetFilter } // 自分の場の filter に合うスピリットすべてが持つシンボルをすべて追加する（PB16-DD01 光魔神。解決時に色別へ展開して symbolAdd として記録）
    | { type: "symbolSet"; scope: "all"; color?: Color; count: number } // シンボル全体を◯色◯つとして扱う。color 省略時は対象が元々持つシンボルの1色目（kind:"symbolFix" と同じ読み）
    | { type: "symbolSet"; scope: "ultimate"; count: number } // 究極シンボルだけを count 個に固定し、他の色のシンボルは残す（SJ16-13。Q19942：後から究極シンボルを追加しても増えない）
    | { type: "symbolLoss"; color?: Color; symbol?: SymbolMark; anySymbol?: true } // 指定したシンボルを1つ失う。color を省くと使う人が色を選ぶ。anySymbol＝色だけでなく究極・神のシンボルも指定できる（BS33-009-2。Q5511）。選んだシンボルは symbol に焼き込む（god は現プールに持つカードが無く、指定できても失うものが無いだけ）
    | { type: "symbolNegateOne"; origin: SymbolNegateOrigin } // F52B-9（BS52-064_B。Q23081〜Q23084）：選んだ特定のシンボル1つをこのターンの間ないものとして扱う
    | { type: "alsoCost"; cost: number } // 元のコストに加えて、このコストとしても扱う（PX19。tempAlsoCosts へ写す。元のコストは残る）
    | { type: "cost"; amount: number; setTo?: number } // コストを増減する（元のコストは残らない）。setTo 指定時は増減でなく「コストNとして扱う」（amount は 0。Q25339）
    | { type: "triggerSwap"; from: "onAttack" | "onBlock" } // from の効果を、もう片方（アタック時⇔ブロック時）にも発揮する（追加。shared/rules/effectHeading.ts）
    | { type: "color"; color?: Color } // color を省くと使う人が色を選ぶ（対象を選ぶ→色を選ぶ、の2段階）
    | { type: "level"; set?: number; up?: number; upTo?: true; upCounter?: "uTriggerHits"; max?: true; min?: true; requireLevelExists?: true; nexus?: true | "grandwalker" } // nexus＝true は普通のネクサスすべて、"grandwalker" は創界神ネクサスすべて（創界神ネクサスは「ネクサスすべて」の効果を受けない）。upTo＝「Nつまで上のものとして扱う」（BS19-113。対話時は1〜min(up, maxLv-cur)から選ぶ）。upCounter＝uTrigger の withUTriggerHits がヒットした札の数へ解決する（BS28-X08）。min＝そのカードの最低Lv（BS29-051。Q19339）。nexus＝スピリットでなくネクサスすべてに掛ける（all:true 専用。BS02-073）
    | { type: "bpAs"; levels: number[]; amount: number } // Lv◯BP を amount として扱う（ブレイヴの合体時BP+ は含めて置き換わり、BP+ は上に乗る。RULES_BATSPI_WIKI §5.1）
    | { type: "bpSet"; amount: number; priorAuras?: Runtime<{ instanceId: string; effectId: string }[]>; priorBraveIds?: Runtime<string[]> } // Lvを指定せず BP を amount にする（解決時点で働いていたBP+・常時オーラ・合体ブレイヴBP+は乗らず、後から乗る分は加算される。RULES_BATSPI_WIKI §5.1）
    | { type: "countAs"; count: number; sourceTypes?: CardType[] } // 記録を出した側の効果で数えるとき count 体分として数える。sourceTypes＝数える側の発生源の種別の限定
    | { type: "immune"; against?: ImmuneSource[]; whileAttacking?: true; from?: "opponent" | "any" } // 相手のカードの効果を受けない（範囲効果も含む）。against 指定時はその種類の効果だけ。whileAttacking＝その個体が今のアタッカーの間だけ有効。from:"any"＝自分・相手のどちらの効果も受けない（FW1-17・BS48-X10）
    | { type: "attackOwnSide" } // FW1-17（BS48-X10）：アタックステップ開始時の効果解決後、疲労状態でも持ち主自身にアタックし、バトル終了時に生存していれば持ち主のデッキの下に戻る（期間 step）
    | { type: "untargetableByOpponentMagic" } // 相手のマジックの効果では指定されない（constraint 同名の期間つき版。範囲効果は届く。26RBS01-119）
    | { type: "lifeCap"; max: number } // このスピリットがこのターンに記録を出した側のライフを減らせるのは合計maxまで（アタック・効果の両方。lifeDealtThisTurn で判定。2026-10-11 ユーザー確認：26RBS03-079）
    | { type: "noLifeDamage"; includeEffects?: true; forOpponent?: true } // このスピリットのアタックでは、記録を出した側（forOpponent 時は相手側）のライフが減らない。includeEffects＝そのスピリットの**効果**によるライフ減少（lifeCrush 等）も減らない（BS19-106「アタック/効果によって」）
    | { type: "colorless"; keepSymbolColor?: true } // 色とシンボルを無いものとして扱う（keepSymbolColor:true は色だけ無色にしシンボルの色は残す。Q17272）
    | { type: "destroyedCoresTo"; to: "void" | "trash"; soleOnly?: true; byBattle?: true; renjinOnly?: true; designatedBlockerOnly?: true } // このプレイヤーのスピリット/アルティメットが破壊されたとき、コアをリザーブではなく to に置く（void＝ゲームから取り除く。【装甲】では防げない＝RULES_BATSPI_WIKI §6。renjinOnly＝【連刃】が立っていたバトルで発生源個体とBPを比べ破壊された個体だけ＝P15-08。designatedBlockerOnly＝指定アタックの指定先かつブロッカーとしてブロックした個体が破壊されたときだけ。消滅は対象外＝CB06-033 Q13332）
    | { type: "lifeDamageCoresTo"; to: "void" | "trash"; alsoByEffect?: true } // このプレイヤーがアタックで受けるライフ減少のコアを、リザーブではなく to に置く（プレイヤーに掛ける。読むのは battleResolve の applyNormalLifeDamage。alsoByEffect:true のときは効果によるライフ減少にも効く＝G50-30・BS50-10thX02-4）
    | { type: "sourceEffectCoresToTrash"; sourceInstanceId?: Runtime<string>; sourceEffectId?: Runtime<string> } // G50-30（BS50-10thX02-4）：この効果で相手のリザーブに置かれるコアを相手のトラッシュに置く（プレイヤーに掛ける。読むのは coresToOpponentReserveGoToTrash）
    | { type: "trashCoreReturnCap"; max: number } // 次のリフレッシュステップで、トラッシュのコアを max 個までしかリザーブに戻せない（寿命 nextRefresh。重なったら小さい方）
    | { type: "trashCoreReturnMinus"; amount: number } // 次のリフレッシュステップで、トラッシュのコアを amount 個リザーブに戻せない（寿命 nextRefresh。重なったら足し合わせる。BSC33-013）
    | { type: "blockCost"; cost: "reserveCoreToTrash" | "discardMagic" | "discardHand" | "excludeHand" | "destroyOwnSpirit" | "heavyExhaustOwnSpirit" | "fieldCoreToTrash" | "lifeCoreToReserve" | "lifeCoreToVoid" | "lifeCoreToTrash" | "spiritCoreToVoid" | "spiritCoreToTrash"; count: number; ultimateOnly?: true; combinedOnly?: true; includeUltimates?: true; noStackId?: string } // lifeCoreToReserve＝ブロック側のライフのコアを自分のリザーブへ（ライフが足りなければブロックできない。ちょうど払い切って0になれば負ける。この支払いで減ったライフのバーストだけ発動できない。ultimateOnly＝ブロックするのがアルティメットのときだけ払う。Q4851・BS26-016）。lifeCoreToVoid＝ブロック側のライフの通常コアをボイドへ（[ソウルコア]はボイドに置けないため通常コアで足りなければブロックできない。Q991・Q6284）。lifeCoreToTrash＝F55A-14（BS55-023・Q8628〜Q8630）：ブロック側のライフのコアをトラッシュへ（プレイヤー対象・ライフ減少不可ならブロック不可）。excludeHand＝F55A-14（BS55-018・Q8610〜Q8612）：ブロック側の手札をゲームから除外（手札耐性があるカードは除外不可）。noStackId＝〔重複不可〕（同じIDの blockCost は1つだけ適用）。 // destroyOwnSpirit＝ブロックするスピリット以外の自分のスピリット1体を破壊（選ぶのはブロック側。いなければブロックできない。Q4429〜Q4432）。heavyExhaustOwnSpirit＝ブロックするスピリット以外の自分のスピリット1体を重疲労させる（選ぶのはブロック側。重疲労できるスピリットがいなければブロックできない。BS42-034-2）。spiritCoreToVoid＝ブロック側のスピリットの通常コアを合わせて count 個ボイドへ（消滅するスピリットではブロック不可・効果を受けないスピリットのコアでは払えない。BS43-X02・Q7028〜Q7031）。spiritCoreToTrash＝ブロック側のスピリットのコアを合わせて count 個トラッシュへ（ネクサスは不可・消滅するスピリットではブロック不可・効果を受けないスピリットのコアでは払えない。CB02-018・019・Q12917・Q12918）。combinedOnly＝合体しているスピリット/アルティメットだけを破壊できる（X05-2）。includeUltimates＝アルティメットも破壊の候補にする（X05-2）。discardHand＝手札1枚を破棄（Q4615。手札が無い・破棄できないならブロックできない。ponytail: 破棄するカードは選ばせず先頭を自動で捨てる）。fieldCoreToTrash＝自分のフィールド（スピリット・ネクサス・アルティメット）のコアをトラッシュへ（リザーブからは払えない。どの個体から払うかはブロック宣言の paySources で渡す。Q4752「はい、できます。」＝アルティメット上のコアでもよい。BS25-015）
    | ({ type: "coresProtected"; battle: "blocker"; scope?: undefined } & Pick<CoresProtectedRule, "causes">) // このバトルのブロッカー上のコアを取り除けない（target.kind:"battle"。アタック時にはまだブロッカーが決まっていないため）
    | ({ type: "coresProtected"; battle?: undefined; scope?: undefined } & CoresProtectedRule) // 指定した個体上のコアを取り除けない（target.kind:"instance"。CB06-040「次の自分のスタートステップまで〜そのスピリットからコアを取り除けない」Q13347・Q13348）
    | ({ type: "coresProtected"; scope: "allField"; includeNexuses: true; battle?: undefined } & CoresProtectedRule) // G51-21（BS51-10thX01-4）：期間中、場全体のスピリット/アルティメット/通常ネクサスすべてのコアを移動できない（創界神ネクサスは含めない。target.kind:"player"）
    | ({ type: "coresProtected"; scope: "opponentFieldAndGrandwalkers"; onlyOpponentOfSource: true; includeNexuses: true; includeGrandwalkers: true; armorChecked: true; exceptSoulCore: true; battle?: undefined } & Omit<CoresProtectedRule, "by" | "exceptOwnerEffects" | "leaveAtLeast" | "exceptSoulCore">) // F55C-12（BS55-X05・Q8715〜Q8718）：期間中、相手は、相手のフィールド/創界神ネクサスの[ソウルコア]以外のコアを移動できない（発生源側の効果では移動でき、耐性ある個体は対象外。target.kind:"player"）
    | { type: "magicRepeat" } // G51-22（BS51-10thX02-4）：期間中、自分のマジックの効果発揮後、その効果をもう1度だけ発揮できる（target.kind:"player"。読むのは magic/resolve.ts）
    | { type: "refreshWhenBlockedBy"; color: Color }
    | { type: "blockRequiresCount"; spiritCount: number; ultimateCount: number } // この個体のアタックに対し、スピリット spiritCount 体かアルティメット ultimateCount 体でないとブロックできない（混ぜては不可。constraintGrant の同名の期間つき版。BS24-066/067 は 3/1、SJ16-15 は 2/2。Q18721）
    | { type: "grandwalkerDomainTargetCount"; count: number } // このターンの間、この創界神ネクサスの【神域】の対象体数を count 体までにする（BS45-088 アルテミスの泉）
    | { type: "lifeLossDeckExcludeGuard"; count: number; color: Color; sourceCardId: string; recordId?: Runtime<number> } // このターンの間、相手によって自分のライフが減るとき、デッキ上 count 枚をゲームから除外でき、すべて color 1色ならその1回の減少は無効。その後 sourceCardId をフィールドに置ける（BSC33-056。Q26214・Q26215。sourceCardId は置く時点に発生源へ束縛する。recordId は置く時点で採番する記録の番号で、カードデータには書かない。1回の減少で同じ記録をやり直さない判定に使う。判定は tegamotoLifeGuard.ts）
    | { type: "borrowedFlashAttack"; cardId: string; effectId: string } // FCB08-14（CB08-051・CB08-X06：Q13587・Q13655）：借りたカードのフラッシュ『このスピリットのアタック時』起動効果。until:"battle" でそのバトル中のフラッシュタイミングに何回でも起動できる（Lv無視・selfはこのスピリット自身）
    | { type: "noFlashTiming" } // C15A-17（CB15-042(A)）：このバトルの間、お互い、フラッシュタイミングを行えない（target:"battle"・duration:"battle"、耐性持ちも不可：Q14467）
    | { type: "zoneSpiritEffectTax"; cost: number } // G50-22（BS50-072：Q7971・Q7972）：期間中、このプレイヤーが手札/手元/バーストのスピリットカードの効果を発揮するとき、cost コスト支払わなければ発揮できない（重複しない・プレイヤー対象・フィールドのコアからも払える）
    | { type: "nameContainsAs"; zones: ("field" | "trash")[]; family: FamilyFilter; nameContains: string } // C13B-14（CB13-079）：ターン中、指定系統の自分のスピリットと自分のトラッシュのカードすべてをカード名に nameContains を含むものとして扱う
