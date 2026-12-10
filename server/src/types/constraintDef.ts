// 個体に掛かる制約 ConstraintDef（アタック・ブロック・効果の対象などの禁止と強制）
import type { CardPick } from "./effectAction";
import type { CoresProtectedRule } from "./coresProtected";
import { Color, FamilyFilter, ImmuneSource, Keyword, ResolvedTargetFilter } from "../type";

export type ConstraintDef =
    | { type: "cantBlock" } // このスピリットはブロックできない
    | { type: "indestructible" } // このスピリット／アルティメットは原因を問わず破壊されない（BP比べ・相手の効果・自分の効果・コストのどれでも）。消滅・手札に戻す・除外は防がない（Q17914・Q19859）。判定は destroyGate.hasIndestructibleConstraint
    | { type: "canBlockUnblockable" } // このスピリットは、「ブロックされない」効果を持つ相手のスピリットもブロックできる（継続的な制約・ターン限定の印の**どちらも**乗り越える。2026-08-14 ユーザー確認。BS09-049炎蜥蜴クトゥグマ）
    | { type: "cantBlockLowerBp" } // 自分より実効BPが低いアタッカーをブロックできない
    | { type: "unblockableBy"; opponentOnly?: true; noSoulCore?: true; filter?: ResolvedTargetFilter; fromMaxBpSelf?: true; requireOwnFieldColorNexus?: Color; requireOwnCostCountAtLeast?: { cost: number; count: number } } // このスピリットのアタックが、filter に合うスピリットにブロックされない（filter 省略＝すべてにブロックされない）。filter は AND で、self＝アタッカー（maxCostAsSelf 等）。fromMaxBpSelf＝このスピリット（アタッカー）自身の実効BP以下の相手からだけブロックされない（判定のたびにBPを引き直す継続効果用。期間つき unblockable の fromMaxBpSelf とは違い値を固定しない）。require* は持ち主の盤面が条件を満たす間だけ有効（activeConstraints が外す）
    | { type: "untargetableByOpponentMagic" } // 相手のマジックの効果では指定されない（対象指定のみ。範囲効果は届く。26RDB01-049 Lv2 を constraintGrant で付与）
    | { type: "blockPayCost"; count: number; noStackId?: string } // このスピリットをブロックする時、相手はcountコスト支払わなければブロックできない（リザーブ＋フィールドのコアから選んで払う。2026-10-08 ユーザー確認。26RDB01-X06）。noStackId＝〔重複不可〕：同じ値の制約は何体から受けても1回分（2026-10-08 ユーザー確認）
    | { type: "blockReserveToTrash"; count: number } // このスピリットがアタックしている間、相手はブロックする時にリザーブのコアcount個をトラッシュに置かなければブロックできない（リザーブからだけ払う。26RCB01-050）
    | { type: "blockExhaustSpirit" } // このスピリットがアタックしている間、相手はブロックする時にブロックするスピリット以外の自分の回復状態のスピリット1体を疲労させなければブロックできない（疲労させる個体はブロックする側が選ぶ。いなければブロックできない。26RSD06-X01）
    | { type: "blockRequiresCount"; count: number; ultimateCount?: number } // このスピリットのアタックは、相手がスピリットをcount体そろえてブロック宣言しないとブロックできない（BS10-X03巨蟹武神キャンサード＝2体）。
    // ultimateCount 指定時は、アルティメットでブロックするならその体数をそろえる（count はスピリット側。スピリットとアルティメットは混ぜられない。BS26-X07）。省略時はアルティメット1体でブロックできる（Q494）。
    // count体そろえられないときはブロックそのものができない。宣言は BattleState.pendingBlockerIds に貯まり、
    // そろった時点で**アタック側**がどれとバトルするかを選ぶ（PendingChoice.blockBattlePick。「どれか1体とだけバトルする」）
    | { type: "mustBeAttackTarget"; attackerMinCost: number } // 発生源の持ち主の相手の、コスト attackerMinCost 以上のスピリットは、アタックするとき発生源（複数ならそのどれか）を指定したアタックしかできない（ライフへは不可）。発生源が疲労していても指定できる（2026-10-23 ユーザー確認）。shared/rules/constraints.mustBeAttackTargetIds
    | { type: "mustAttack" } // このスピリットはアタックできるとき、必ずアタックしなければならない
    | { type: "protectOwnLifeByBpUpToSelf" } // ブロックされなかったアタッカーの実効BPが**この発生源自身の実効BP以下**のとき、そのアタックでは発生源の持ち主のライフは減らされない（片側のみ。ライフダメージ直前に activeConstraints から発生源ごとのBPを引き直して比較する。BS08空帝竜騎プラチナム）
    | { type: "untargetableByOpponent" } // このスピリットは相手のスピリット/マジックの効果の対象にならない（クイーン・ワルキューレ。「すべて」の効果も防ぐ＝Q1679）
    | { type: "immuneToOpponentSummonEffects" } // このスピリットは、相手のスピリットの『このスピリットの召喚時』効果を受けない（isEffectBlockedがGameState.resolvingSummonTriggerPidを見て判定する。BS05リトルナイト・ランスロットLv3）
    | { type: "immuneToEffects"; from: "opponent" | "own" | "any"; exceptSelf?: true; against?: ImmuneSource | ImmuneSource[]; whileOwnNexusCount?: number } // from＝どちら側の効果を受けないか（own＝自分側の効果、any＝両方）。exceptSelf＝このスピリット自身の効果は受ける（X015）。against 省略時の範囲：from:"opponent" は従来どおりスピリット/マジックだけ、own/any は発生源を問わず一切。継続効果（BP・制約の付与）は own/any でも発生源が自分自身なら通す（自身の定義）。 以下は from:"opponent" の旧説明：from:"opponent"＝相手のスピリット/マジックの効果を受けない（against 省略時）（untargetableByOpponentと異なり範囲効果にも有効。ネクサスの効果・自分の効果は通る。BS04ワルキューレ・ヒルド）。against:"spirit"指定時は相手の**スピリットの**効果のみ（マジックは通る。BS10-091シャボンの湖畔Lv2＝「相手のスピリットの効果を受けない」）。whileOwnNexusCount指定時は「持ち主のフィールドのネクサス数がちょうどこの数の間」だけ有効（BS11-027 海戦機ニヨルド）。against:"brave"指定時は相手の**ブレイヴの**効果のみ（BS11-055 ジャノメ・シールダーの【合体時】＝「相手のブレイヴの効果を受けない」。合体中のブレイヴが発生源のとき srcType は "brave" になる）。against:"magic"指定時は相手の**マジックの**効果のみ（スピリットの効果は通る。BS15共通器：BS15-060バンディット・アームズ【合体時】：「相手がバーストをセットしている間、このスピリットは相手のマジックの効果を受けない」）
    | { type: "canDirectAttack"; firstAttackOfTurnOnly?: true; targetFilter: "rested" | "singleCore" | "recovered" | "hasSummonTrigger" | "any"; targetMinBp?: number; targetMaxBp?: number; targetMinCost?: number; targetMaxCost?: number; targetCombinedOnly?: true; targetHighestBp?: true; mandatory?: true; includeUltimate?: true; ultimateOnly?: true } // includeUltimate指定時は相手のアルティメットも指定できる（省略時はスピリットだけ。ULTIMATE_PLAN B1・B3）。 // mandatory指定時は、指定できる相手のスピリットがいるのに指定せずアタックすることはできない（指定先がいなければ普通のアタック。Q18927「必ず」。Q18926：疲労状態も指定可）。targetCombinedOnly指定時は相手の**合体スピリット**しか指定できない（instIsCombinedで判定。BS11-X02 滅神星龍ダークヴルム・ノヴァ）。// targetMinCost指定時は相手スピリットのコストがこれ以上のもののみ指定できる（instMatchesCostFilterで判定＝道化師クランの付与コストも見る。BS05天焦がす大聖火Lv2：コスト5以上） // 相手スピリット1体を指定してアタックできる（targetFilter: rested=疲労状態のみ、singleCore=コア1個のみ、recovered=回復状態のみ、any=状態条件なし。イリュージョナ／牛霊スモゥグ／オルカリア）。targetMinBp指定時は相手スピリットの実効BPがこれ以上のものだけ指定できる（BS05シンクロニシティ：BP4000以上。BP条件だけで絞りたい場合はtargetFilter:"any"と組み合わせる）。targetMaxBpはその鏡（以下のみ。BS24-079）
    | { type: "cantCombine" } // このスピリットにはブレイヴを合体できない（BS11-X02 滅神星龍ダークヴルム・ノヴァ＝「このスピリットは合体できない」）。判定は shared/summon.ts の braveCombineCandidates（合体先の候補から外す）
    | { type: "combineLimit"; limit: number; extraSlotSymbolless?: true; braveColors?: Color[]; braveNames?: string[]; braveFamilies?: string[]; perColor?: true } // このスピリットに合体できるブレイヴの上限数（既定1）。判定はshared/summon.tsのcombineLimitFor（braveCombineCandidates／RuleValidatorのダイレクトブレイヴ判定が共通で読む。器P。BS13-X01光龍騎神サジット・アポロドラゴン：「ブレイヴ2つまでと合体できる」）。perColor＝1色につき1つまで（多色のブレイヴは持っている色すべてを埋める。Q19415。BS30-X06-2）
    | { type: "ignoreBraveCondition"; braveColor?: Color; braveFamily?: FamilyFilter } // 器BI：このスピリットには、合体条件を満たさないブレイヴも合体できる。braveColor 指定時はその色のブレイヴだけ（多色は1色でも該当。BS23-013。合体できる数は変わらない＝Q4474・Q4475）。braveFamily 指定時はその系統を持つブレイヴだけ（BS29剣聖6色。ブレイヴの静的な系統で見る）（matchesBraveConditionが最初に見る。BS13-X05麒麟星獣リーン：「合体条件を無視して合体できる」）
    | { type: "combinedEffectsUsable" } // この個体は合体していなくても【合体時】効果を使える（BS30-X08-4。Q20532：Lv は無視できず、合体アルティメットとしては扱わない。判定は shared/rules/effectStop.ts の combinedGateOk）
    | { type: "cantSeparate" } // この合体スピリットは分離できない（BS13-005強暴竜ディラノ・レックス：【超覚醒】を持つ自分の合体スピリットすべて）。判定はactiveConstraintsを見る3入口（メインステップの任意分離 validateDetachBrave／効果による自分の分離 detachBraveByEffect／相手の効果による分離 detachBraveByOwnerChoice）すべてで共有する
    | { type: "cantAttack"; whileNoOwnSoulCore?: true; whileNoOwnFamilySpirit?: string; unlessOpponentHasColorSpirit?: Color; whileOwnNexusCount?: number } // このスピリットはアタックできない（カイザレオン大帝Lv1）。whileOwnNexusCount指定時は「持ち主のフィールドのネクサス数がちょうどこの数の間」だけ有効（BS11-027 海戦機ニヨルド＝ネクサスが1つだけある間）。unlessOpponentHasColorSpirit 指定時は「持ち主から見た相手のフィールドに指定色のスピリットがいない間」だけ有効（activeConstraints が判定して外す。BS04鎧装獣ヘイズ・ルーン＝赤）
    | { type: "lifeDamageBonus"; amount: number; ifOwnEffectVanishedOpponentSpirit?: true; ifOwnTrashAtLeast?: { pick: CardPick; count: number } } // このスピリットのアタックで相手のライフが減る量（減るコア）を+amount（シンボル数とは別。ライフ減少の上限は超えない）。ifOwnEffectVanishedOpponentSpirit＝このターンに自分の効果で相手のスピリットが消滅していたときだけ（26RBS01-X06）。ifOwnTrashAtLeast＝自分のトラッシュに pick に合うカードが count 枚以上あるときだけ（26RDB01-X05）
    | { type: "lifeDamageToVoid" } // このスピリットがアタッカーとしてライフダメージを与えるとき、相手のライフから取り除かれるコアはリザーブでなくボイドへ（スライミーLv3）
    | { type: "noRestWhenBlocking"; filter: ResolvedTargetFilter; oncePerTurn?: true } // このスピリットが、filter に合う相手（アタッカー）のスピリットをブロックしたとき疲労しない。filter 内の self 相対の軸（sameCostAsSelf 等）の self＝ブロッカー。oncePerTurn＝ターンに1回で、消費した**発生源**を PlayerState.noRestWhenBlockingUsedThisTurn に記録する（ネクサス1枚につき1回なので、同名を2枚置けば2回使える。2026-08-24）
    | { type: "noRefresh" } // このスピリットはリフレッシュステップで回復しない（スクルディア）
    | ({ type: "coresProtected" } & Pick<CoresProtectedRule, "by" | "causes" | "to" | "leaveAtLeast">) // このスピリットのコアを取り除けない。BS10-X01 は by/causes 省略＝自分の効果・操作・コストも止める（2026-08-25 ユーザー確認）。BS22-021・020 は by:"opponent"・causes:["effect"]（発生源の種別は問わない。26RDB01-025）。leaveAtLeast＝「コアは0個にならない」（BS25-001・003・005）
    | { type: "tenshoCoreSubstitute"; mode?: "rest" | "returnToHand"; familyFilter?: FamilyFilter; costFilter?: number } // このスピリットが【転召】の対象になったとき、疲労していなければ、疲労することでコアすべてを指定場所に置いたものとして扱う（実際にはコアを失わない代替。dumpAllCoresTenshoが判定する。BS05の竜使い6枚）。familyFilter/costFilter指定時は対象スピリットの絞り込み用（自分自身ではなく**他の発生源から宣言**される想定＝BS12-061剣の誕生地。この場合、疲労するのは対象スピリットではなく**宣言した発生源自身**。activeConstraintsWithSourceが familyFilter/costFilter 一致で他の発生源から合流させる）
    // mode:"returnToHand" 指定時は、疲労の代わりに**このスピリットを手札に戻す**ことで同じ扱いにする
    // （SD02-009 獣将軍クジャルタ）。手札に戻る＝通常のバウンスなので**上のコアはリザーブへ行く**
    // （「指定場所に置いたものとして扱う」は【転召】の条件を満たすための扱いで、実際に置くわけではない。
    //  2026-08-16 ユーザー確認）。疲労版と違い、既に疲労していても使える。「疲労させることで」は**任意**なので、interactiveTargets時は「疲労する／コアを置く」の選択を出す（自動時は疲労を選ぶ決定的簡略化）
    | { type: "canBlockWhileRested"; filter?: ResolvedTargetFilter } // 疲労状態でもブロックできる。filter があるときは、それに合うアタッカーに対してだけ（アタッカー不明なら不可）
