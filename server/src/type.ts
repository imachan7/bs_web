// 効果まわりの2つの巨大な型は `types/` に切り出してある（2026-09-12）。
// ここから re-export しているので、利用側の import 文は変更不要。
export * from "./types/effectAction"
export * from "./types/effectDef"
export * from "./types/choice"
export * from "./types/cardPickView"
// re-export は利用側に届くが、このファイル自身のスコープには入らないので明示的に読む
import type { EffectDef } from "./types/effectDef"
import type { MonthDay } from "../../shared/rules/dateRange"
import type { Pierce } from "../../shared/rules/pierce"
import type { CardPick, EffectAction, IfCond } from "./types/effectAction"
import type { EventBurstCheck, PendingChoice, RebirthOptionInfo } from "./types/choice"
import type { CardPickView } from "./types/cardPickView"
import { TargetFilter } from "./types/targetFilter"
import { CardInstance, KourinThisTurnRecord, SummonThisTurnRecord } from "./types/cardInstance"
import { Keyword } from "./types/keyword"
import { TimedContent } from "./types/timedContent"
import type { CantRefreshDef } from "./types/cantRefresh"
import type { BurstEvent, FieldEvent } from "./types/fieldEvent"
import type { AuraCondition } from "./types/auraCondition"
export type { AuraCounter } from "./types/auraCounter"
export type { AuraCondition } from "./types/auraCondition"
export type { PlayerState } from "./types/playerState"
export type { SymbolNegateOrigin, TimedContent } from "./types/timedContent"
export type { CantRefreshDef } from "./types/cantRefresh"
export type { AuraDef } from "./types/auraDef"
export type { GrantableKeyword, Keyword } from "./types/keyword"
export type { GameAction } from "./types/gameAction"
export type { SummonExtraCostAnswer } from "./types/internalAction"
export type { EffectCounter } from "./types/effectCounter"
export type { FieldEvent, BurstEvent } from "./types/fieldEvent"
export type { ConstraintDef } from "./types/constraintDef"
export type { CardInstance, KourinThisTurnRecord, SummonThisTurnRecord } from "./types/cardInstance"
export type { GameState } from "./types/gameState"
export type { GlobalConstraintDef } from "./types/globalConstraint"
export type { LifeGuardDef } from "./types/lifeGuard"
import type { LifeGuardDef } from "./types/lifeGuard"
import type { GlobalConstraintDef } from "./types/globalConstraint"
export type { TargetFilter } from "./types/targetFilter"
export type { KourinExtraOriginPick, KourinMode, KourinOnto, KourinOntoGrant, KourinSoulPrinted, KourinTargetCostAs } from "./types/kourin"
export { KOURIN_MODE_AS_PRINTED } from "./types/kourin"
import type { GrandwalkerPick } from "./types/grandwalkerAction"
export type { GrandwalkerCoreFrom, GrandwalkerCoreShare, GrandwalkerCoreTo, GrandwalkerPick, GrandwalkerSkillDiscount } from "./types/grandwalkerAction"
export type { EffectPay } from "./types/effectPay"
import type { Face, UnsealWhen } from "./types/cardFace"
export type { Face, RebirthCores, RebirthDef, RebirthPay, RebirthWhen, UnsealFrontFilter, UnsealWhen } from "./types/cardFace"

// プレイヤーIDやステップ名を厳格に定義（タイポを防ぎます）
// サーバー・クライアント両方から参照する共有型定義
export type PlayerId = "p1" | "p2"
export type Phase =
    | "start"
    | "core"
    | "draw"
    | "refresh"
    | "main"
    | "attack"
    | "end"

export type Color = "red" | "purple" | "green" | "white" | "yellow" | "blue"
// 極（アルティメット）と神（創界神ネクサス）は色ではない。色を見る所は onlyColors（shared/rules/symbols.ts）で除く
export type ColorlessMark = "ultimate" | "god"
export type SymbolMark = Color | ColorlessMark
// ブレイヴは「カードタイプ」。単体で場に出すとスピリットとして扱われ、
// 合体すると合体元と合わせて**1体のスピリット**になる（docs/design/BRAVE.md §1.1）
export type CardType = "spirit" | "nexus" | "magic" | "brave" | "ultimate"
export type ImmuneSource = "spirit" | "brave" | "magic" | "nexus" | "burst" | "ultimate" // immuneToEffects/immune の against が絞る発生源種別

// **効果の発生源の種別は CardType をそのまま流す**（sourceType / srcType）。
// ⚠️ ブレイヴを "spirit" に丸めないこと（2026-08-25 ユーザー確認。docs/design/BRAVE.md §12）。
// 【装甲：色】の効果文は「相手の**スピリット/ネクサス/マジック**の効果を受けない」でブレイヴを列挙していないため、
// **ブレイヴ自身の効果（単体で場に出たブレイヴの召喚時など）は装甲では防げない**（防げるのは【重装甲】だけ）。
// 丸めると装甲が過剰に効く。一方、合体中にブレイヴがホストへ付与している効果の発生源は
// **合体スピリット＝スピリット**なので、そちらは装甲で防げる

// デッキの指定方法: DECK_RECIPES・TEST_DECK_RECIPES のキー（"sd02"・テスト用の "red" 等）またはカスタムデッキのカードリスト（cardId -> 枚数）
export type DeckSpec = string | Record<string, number>

// スピリット/ネクサスのレベル定義（ネクサスは bp: 0）
export interface LevelDef {
    level: number
    cores: number
    bp: number
    soulCoreRequired?: true // 26系《真界放》。このLvは印刷コア数での維持に加えて[ソウルコア]1個のみでも維持できる（2026-10-07 ユーザー裁定。wikiの『<3>Lv2/真界放』表記。キャッシュ全セットでLv2のみ）。このLvに現在いる個体は「真界放状態」として参照される（コアの内訳は問わない。shared/rules/level.ts の instInShinkaihoState）
}

// ブレイヴの合体条件（docs/design/BRAVE.md §2.2）。読点区切りの複数条件は配列＝OR。
// TargetFilter と軸が似ているが「対象は合体先スピリット1体」で意味が違うため共用しない
export type BraveConditionTerm = {
    kind?: "spirit" | "ultimate" | ("spirit" | "ultimate")[] // 合体先の種類。省略はスピリットだけ（ULTIMATE.md §8・B13）
    family?: string // 系統
    familyAll?: string[] // すべての系統を持つ（AND。CB08-070「仮面＆四道」）
    minCost?: number // コスト◯以上（BS10 の18枚中12枚）
    maxCost?: number // コスト◯以下
    minSymbols?: number // 合体先の場のシンボル数（instanceSymbolCount）がこれ以上
    symbolColor?: Color // 合体先がこの色のシンボルを持つ（instanceSymbolColors。合体中ブレイヴのシンボルも含む）
} & ({ color?: Color; onlyColor?: never } | { onlyColor: Color; color?: never }) & { // color＝その色を持つ（BSC30-019）、onlyColor＝ちょうどその1色だけ（「赤1色」。P18-07。TargetFilter.onlyColor と同判定）
    cardName?: string // カード名指定
    vanilla?: true // **効果の記述を持たない**（BS10 の18枚中6枚。判定は instIsVanilla＝継続付与の「バニラとしても扱う」も見る）
    keyword?: Keyword // このキーワードを持つ（spiritHasKeywordで判定＝一時付与・継続付与も見る。BS15-057カメン・フクロウ：「コスト4以上/【暴風】を持つ」の後半）
}
export type BraveCondition = BraveConditionTerm | BraveConditionTerm[]
export type WhileCombined = true | "left" | "right" // 異魔神ブレイヴの【左合体時】/【右合体時】は【合体時】としても扱う（Q566）

// コスト支払い時に使うコアの割り当て（自分のスピリット上またはネクサス上のコア）
export interface PaySource {
    instanceId: string
    count: number
    // この個体の上の[ソウルコア]を支払い1個ぶんとして含める（コスト→トラッシュ。2026-10-06実装）。
    // docs/design/SOULCORE.md 部品3
    includeSoulCore?: boolean
    // この個体の上の[ソウルコア]を**コストでなく維持コア（置くコア）として**使う（2026-10-06 ユーザー確認）。
    // 召喚/配置のpaySources限定。[ソウルコア]は支払い元の個体から新しい個体の上へ移る。
    // includeSoulCore との同時指定は不可
    soulCoreToMaintain?: true
}

// ---- 効果データ層（data.md 5.2） ----

// 系統フィルタ：単一文字列 or 配列（配列＝いずれかの系統を持てばよいOR条件）。
// bpBuffAll が使う。判定は EffectModules.matchesFamilyFilter に集約する
// （BS04エンジン拡張バッチ1。aura.familyFilter・AuraCounter{ownFamily}・keywordGrant.familyFilter は
// public/src/renderer.ts に同型の client-side ミラーがあり、そちらの型も連動改修が要るため今回は見送り。
// 対象カード（BS04-029/097）はbpBuffAll/timedEffectのみで表現できるため実害なし）
export type FamilyFilter = string | string[]

// normalizeFilter() が self 相対のBP指定（"selfBp"）を数値へ解決した後の形。
// matchesTarget はこちらだけを見るため、インスタンス単位の純粋な述語でいられる
export interface ResolvedTargetFilter extends Omit<TargetFilter, "maxBp" | "minBp" | "exactBp"> {
    maxBp?: number
    minBp?: number
    exactBp?: number
    colorAny?: Color[] // sameIceWallColorAs の解決先。いずれかの色を持てば一致（OR。colorが単色専用なのに対しこちらは複数色）
    alsoKinds?: { pid: PlayerId; kinds: ("spirit" | "ultimate")[] } // targetKindsGrant の解決先。pid 側の候補にだけ kinds を足す
    instanceIn?: string[] // bofuExhausted/damagedOwnLife の解決先（内部専用）。指定時はinstanceIdがこの配列に含まれるものだけ一致
    excludeInstanceIds?: string[] // 期間つき全体ルールで「払って受けない」を払った個体だけを外す（内部専用。Q13953・Q7598）
}

// normalizeFilter() を通らない条件（battleOpponentMatches 等）で maxBp/minBp/exactBp に "selfBp" を書ける形。
// matchesTarget が selfInstanceId の実効BPへ解決する
export type SelfRelativeBpFilter = Omit<ResolvedTargetFilter, "maxBp" | "minBp" | "exactBp"> & {
    maxBp?: number | "selfBp"
    minBp?: number | "selfBp"
    exactBp?: number | "selfBp"
}

 // self の【暴風】の指定数（ブレイヴ合流・ボーナスは見ない）

// 誘発イベント（data.md 5.1 のイベント層）。
// ルール追加時はまず既存イベントで表現できるか検討する。
export type TriggerEvent =
    | "onSummon" // 召喚時（スピリット/ブレイヴの『このスピリットの召喚時』。**ネクサスの『配置時』は含まない**＝onDeploy）
    | "onDeploy" // 『このネクサスの配置時』。onSummon とは**別のカテゴリ**なので分けてある（SEMANTICS_AUDIT.md §3.17。BS10-096 最後の優勝旗／BS12-063 旅団の摩天楼）
    | "onAttack" // アタック時
    | "onDestroy" // 破壊時
    | "onVanish" // 消滅時（維持コア割れ。破壊ではない。消滅の待機は直前の Lv で解決する（waiting.levelAtVanish）。BS25-020）
    | "onBattleWin" // BPを比べ相手のスピリットだけを破壊したとき（勝利時）。『バトル時』という表記のカードでも、効果文に『BPを比べ〜破壊したとき』が付いているものはこちら
    | "onBattleDestroy" // BP比較でバトルの相手のスピリットを破壊したとき。onBattleWin と違い相打ちでも発火し、アタック側・ブロック側のどちらでも発火する（BS22-044）。効果による破壊では発火しない
    | "onBattleStart" // バトルが成立した時点（アタック宣言時またはブロック宣言時）で発火。勝敗を問わない「このスピリットのバトル時」はこちら
    | "onBattleLose" // BP比較で相手のスピリットに破壊されたとき（敗北時）。相打ちでは発火しない
    | "onBlock" // ブロック時
    | "onUnblocked" // 防御側がブロックしないと宣言した時点で、アタック中の自分スピリットに発火（self=アタッカー）。後から「ブロックされなかった」扱いになっても出ない（Q20334・Q20335）
    | "onBlocked" // アタック中の自分スピリットが相手のブロック宣言を受けたとき（self=アタッカー）
    | "onBattleResolve" // バトル解決時（resolveBattle の BP 比較の前。バトルしている2体に発火。ブロックされなかったアタックには来ない）
    | "onBattleEnd" // バトル終了時（GameEngine.resolveBattleの最後。バトル参加者のうちまだ生存している個体に発火。コリスタル）
    | "onLifeDealt" // このスピリットのアタックによって相手のライフを減らしたとき（アタッカー側で発火。老賢樹トレントン）
    | "onLifeReduced" // このスピリットが相手のライフを減らしたとき（アタックでも、このスピリットの効果でも。onLifeDealt の効果版を含む。与える誘発「それが相手のライフを減らした時」用）
    | "onRefreshed" // このスピリットが回復したとき（疲労状態から回復状態になった瞬間。リフレッシュステップ・効果による回復のいずれからも発火。BS07神凰兵フェニックス・ゴレム）
    | "onTenshoTarget" // このスピリットが【転召】の対象（生贄）になったとき（dumpAllCoresTenshoの唯一の解決点から発火。tenshoCoreSubstituteで疲労を選んだ場合も含め必ず発火する。BS08天使オリフィア）
    | "onKourin" // 『このスピリットの煌臨時』（BS39-XX01。KOURIN.md §2：召喚時の経路には乗せない）
    | "onFlip" // 『このスピリット/ネクサスの転醒時』（転醒編。TENSEI.md §3・§4。裏のカードのデータにしか書けない）
    | "onLeaveField" // 「このスピリットがフィールドを離れるとき」（破壊・消滅・バウンス・陣営不問。G46-10・BS46-072）
    | "onBlockerGone" // このスピリットのアタックをブロックしたスピリット/アルティメットが消滅/破壊されたとき、アタックしたスピリットが発揮する（G50-3・BS50-010。Q7901〜Q7903）

 // 自分のスピリットがキーワードラベルを持つ起動効果（kind:"activated"+effect.keyword）を
    // **解決したとき**（doActivateAbility のコスト支払い・効果解決が済んだ後から発火。不発・選択待ちに入った
    // 場合は発火しない。eventInfo.keyword に発揮されたキーワードを載せる。26系【増幅】の「発揮した時」参照用）
// ※ 疲労イベントは EffectModules.exhaustSpirit（疲労の唯一の入口）から発火する。アタック宣言・ブロック宣言・
//    効果による疲労のいずれも通る。すでに疲労している個体を疲労させ直しても発火しない

 // レベルアップ：26系。誘発効果（triggered の onAttack/onBlock）の keyword ラベル専用。
    // 挙動はレコード本体が持つ（このターン最初のアタック/ブロックなら、このバトル中Lv2として扱う）
// ※ 暴風と同じく、seimei / kyoshu / hyoheki も**キーワードエントリ自体は宣言**で、挙動は対になる
//    エントリが持つ（seimei/kyoshu は triggered の onLifeDealt / onAttack、
//    hyoheki は kind:"magicNegate"（cost:{exhaustSelf:true}＋colors＋turn:"opponent"））。宣言があることで
//    「【聖命】を持つ自分のスピリットすべて」のようなキーワード指定の絞り込みが効く
// ⚠️ **上のコメントに書いた挙動が、そのままエンジンに実装されているとは限らない。** kobo / funsai / jugeki 等は
//    エンジンが keyword エントリを直接読んで動く（例: EffectModules.ts が e.keyword === "kobo" を見る）が、
//    宣言だけの4つ（bofu / seimei / kyoshu / hyoheki）は**対になるエントリを書かないと何も起きない**。
//    キーワード持ちを実装するときは、まず `grep -rn '"<キーワード>"' server/src/logic` でエンジン側の実装を確認し、
//    無ければ既存の同キーワード持ちカードのデータを1枚見て、その2件セットの書式を踏襲すること
//    （2026-08-27、BS10-047 で「【聖命】は宣言1件でよい」と誤って指示した。既存9枚は例外なく onLifeDealt を持っていた）

 // 相手フィールドのコスト条件を満たすスピリット数（EffectCounterの同名軸と同じ判定）

 // 自分の指定色のネクサスがcount個以上ある間（効果条件 count.ownNexusColor と同じ数え方。26RBS01-085）

// クライアント演出用のゲームイベント（アクション単位の一時データ）。
// GameEngine.handleAction の冒頭で state.events をクリアし、1アクションで発生した分だけを
// クライアントへ配信する。seq は state.eventSeq の通し番号（クリアしてもリセットしない）で、
// クライアントは前回処理済みの seq より大きいものだけをアニメーション再生する。
export type GameEvent =
    | { seq: number; type: "summon"; pid: PlayerId; cardName: string } // 召喚（神速召喚含む）
    // instanceId＝場を離れた個体。画面が消える位置にエフェクトを出す（急に消えたように見えないため。2026-11-12 ユーザー要望）
    | { seq: number; type: "destroy"; pid: PlayerId; cardName: string; vanish?: true; instanceId?: string } // 破壊。vanish は消滅（維持コア割れ）
    | { seq: number; type: "draw"; pid: PlayerId; count: number } // ドロー
    | { seq: number; type: "mill"; pid: PlayerId; cardIds: string[] } // デッキを上から破棄した（コストの破棄も含む）。破棄したカードはトラッシュに表向きで置かれる公開情報。画面が枚数を1枚ずつ減らし、カードを並べて見せる
    | { seq: number; type: "lifeDamage"; pid: PlayerId; amount: number } // ライフのコアが減った（このpidが被弾した側）
    // logAt（magic・burst）＝出した時点の state.log の行数。画面の効果の通知が、前の効果の中身をここで切る（2026-11-25）
    | { seq: number; type: "magic"; pid: PlayerId; cardName: string; cardId?: string; timing?: "main" | "flash" | "triggerCounter" | "zeroCounter" | "paidZeroCounter"; logAt: number } // マジック使用。画面が使った効果の文面を出す
    // 【Uトリガー】で置いた札と判定。pid＝アルティメットの持ち主。cost は置いた札の印刷コスト、ultimateCost は判定に使った今のコスト。
    // guarded＝【トリガーカウンター】でヒットがガードされた（置いた札の判定は変わらないので、同じ内容でもう一度出る）
    | { seq: number; type: "uTrigger"; pid: PlayerId; ultimateName: string; ultimateCost: number; placed: { cardId: string; cost: number; hit: "hit" | "miss" | "guard" }[]; guarded?: true; logAt: number }
    // スピリット・ネクサス・ブレイヴの効果が解決を始めた（マジック・バーストは上の出来事）。heading は効果文の見出し行（Lv1･Lv2『このスピリットのアタック時』）
    | { seq: number; type: "effect"; pid: PlayerId; cardId: string; cardName: string; instanceId?: string; heading?: string; trigger?: string; logAt: number } // logAt＝出した時点の state.log の行数。画面がこの効果で増えたログの行（発揮した内容）を切り出すのに使う
    | { seq: number; type: "reveal"; pid: PlayerId; cardIds: string[] } // デッキ・バーストのカードをオープンした（pid＝オープンしたカードの持ち主）
    | { seq: number; type: "burst"; pid: PlayerId; cardName: string; cardId?: string; logAt: number }
    // バーストで発動したマジックが、その後のメイン効果・フラッシュ効果を発揮すると決まった（keywords/burstMagicEffect.ts）。画面がその効果文を出す
    | { seq: number; type: "burstMagicEffect"; pid: PlayerId; cardId: string; cardName: string; timing: "main" | "flash"; logAt: number }
    // バウンス／デッキ戻し。
    // pid は**カードの持ち主**（＝戻された側）。sourceName は戻した効果の発生源カード名（分かる場合のみ）
    | { seq: number; type: "returnToHand"; pid: PlayerId; cardName: string; sourceName?: string; instanceId?: string } // フィールドから手札へ戻った（スピリット／ネクサス）
    | { seq: number; type: "returnToDeck"; pid: PlayerId; cardName: string; position: "top" | "bottom"; sourceName?: string; instanceId?: string } // フィールドからデッキへ戻った
    | { seq: number; type: "braveRemained"; pid: PlayerId; cardName: string; instanceId: string } // 合体していたブレイヴをスピリット状態でフィールドに残した（keepBrave）
    // 効果で疲労した。画面は場を見比べて疲労を出すので、同じ更新のうちに場を離れた個体（疲労させてから手札に戻す、など）だけがこれを読む
    | { seq: number; type: "exhaust"; pid: PlayerId; cardName: string; instanceId: string }
    | { seq: number; type: "coreFlow"; pid: PlayerId; reason: "oracle" | "kaihou"; fromInstanceIds: string[] | "trash"; toInstanceId: string; count: number } // 《神託》・【界放】のコアの光の粒
    | { seq: number; type: "kourin"; pid: PlayerId; cardId: string; cardName: string; ontoCardId: string; instanceId: string; from: "hand" | "tegamoto" | "trash" | "other" } // 《煌臨》
    | { seq: number; type: "flip"; pid: PlayerId; cause: FlipCause; fromCardId: string; toCardId: string; cardName: string; instanceId: string; result: "stayed" | "vanished" } // 《転醒》・裏返す効果
    | { seq: number; type: "countUp"; pid: PlayerId; amount: number; total: number; sourceInstanceId: string | null } // カウントが増えた
    | { seq: number; type: "kongenKaiki"; pid: PlayerId; fromCardId: string; toCardId: string; cardName: string; fromInstanceId: string; toInstanceId: string } // 【根幻回帰】

export type FlipCause = { kind: "rebirth"; name: "転醒" | "六天転醒" | "零転醒" } | { kind: "effect" } // effect＝《転醒》ではない「裏返す」効果

// ブロック可否などの制約定義（RuleValidator が参照する宣言的ルール）
// **エンドステップを数える封印**（BS10-108 ルナティックシール）。
// 「『自分のエンドステップ』を3回行うまで、お互い、アタックステップは行えず、デッキは破棄されず、
// ボイド/リザーブからライフにコアを置けない」。
//
// カードは「ボイドからコア3個をデッキの横に置き、『自分のエンドステップ』に1個ずつボイドに置く」と書くが、
// **置かれたコアは以後どこからも参照されない**ため、実体のコアではなく**カウンターとして持つ**
// （2026-08-25 ユーザー確認）。remaining がそのままデッキの横のコア数で、画面にもこれを出す。
export interface EndStepLock {
    pid: PlayerId // 発揮した側。**このプレイヤーのエンドステップ**で remaining が1減る
    remaining: number // 残り回数（＝デッキの横のコア数）。0 になったら解ける
    cardId: string // 表示用。どのカードによる封印か
    locks: ("attackStep" | "deckMill" | "lifeChargeFromVoidOrReserve" | "summonTrigger")[] // 何を止めるか。**両陣営に効く**
}

 // このスピリットは疲労状態でもブロックできる（shared/block.canBlockが判定）。targetMaxCost指定時はアタッカーのコストがこれ以下のときのみ（BS06計画された場外乱闘Lv1-2：コスト1以下）。targetKeywordExclude指定時はアタッカーがそのキーワードを持たないときのみ（spiritHasKeyword判定＝一時付与も見る。BS08一角魚モノケロック：【転召】を持たない相手のスピリット）。
    // 器AL：targetMaxBp指定時はアタッカーの実効BPがこれ以下のときのみ（BS13-029剣馬グラニムLv1-3＝BP6000以下）。targetCombinedOnly指定時はアタッカーが合体スピリット（instIsCombined）のときのみ（BS13-029Lv2-3）

 // 器BV：両陣営それぞれ独立に判定する：アタックしようとしているスピリットの持ち主のフィールドのスピリット数がatMost体以下のときはアタックできない（自分が3体以下なら自分だけアタック不可、相手が3体以下でも自分には効かない＝attackerPid基準の独立判定。1エントリで両陣営を見る。BS13-071巨人港）

// 破壊の発生源コンテキスト（省略可）。復活系効果（reviveOnDestroy）が参照する。
export interface DestroyContext {
    effectId?: string // 破壊を起こした効果の id。あれば待機に入れるだけで、列の解決と確定は効果の出口（derivedSettle.settleDerived）
    sourcePid?: PlayerId // 破壊を引き起こした効果の持ち主（相手の効果による破壊か判定する）
    sourceType?: CardType
    extraSourceTypes?: CardType[] // スピリットカードをマジックとして使用した効果（sourceType:"magic"）の元の種別（["spirit"]）。「スピリットの効果で破壊されたとき」等の判定（effectSourceTypeMatches）が破壊待機を挟んでも読めるよう文脈に載せて運ぶ（BS32-X05 C）
    usedVia?: string // 効果の発揮経路（"accel"＝【アクセル】等。destroyedByOwnEffect の判定が破壊待機を挟んでも読めるよう運ぶ。BS37-016）
    trashedCount?: number // この破壊で実際にトラッシュへ置かれた体数（removal.ts の commitPendingDestruction が数える。手札へ戻った個体・トークンは数えない。BS22-073 Q25205）
    recordScope?: string // 破壊を起こした効果の記録枠。確定時に破壊した個体の系統を lastDestroyedFamilies へ書く（filter.sameFamilyAsLastDestroyed）
    ownerAction?: true // 消滅（deplete）限定：持ち主自身の行動（コストの支払い・コアの手動移動・【転召】）で維持コアを割った。待機に ownerAction として載り、anySpiritVanished の vanishedBy:"ownerAction" が読む
    byAwaken?: true // 消滅（deplete）限定：【覚醒】のコア移動で維持コアを割った（Q5512）
    vanishedByOpponent?: true // 消滅（deplete）限定：相手の効果で消滅待機になった（waiting.byOpponent を列の項目から reviveOnDestroy の判定へ運ぶ。F4。BSC15-007-2）
    levelAtVanish?: number // 消滅（deplete）限定：Lvコスト上昇で維持コア割れしたとき、上昇前のLvを消滅待機へ運ぶ（Q6610）
    suppressOnDestroy?: true
    pierce?: Pierce // 耐性の貫通（S1。BS45-X01・Q7409〜Q7411。破壊時復活は残る）
    suppressOwnEffects?: true | { color: Color } | { maxCost: number } // suppressOnDestroy に加え、破壊された個体自身の「フィールドに残る／戻る」も出さない（BS22-054。【不死】やほかのカードの効果は止めない。2026-11-07 ユーザー確認）。{ color } はその色を含む個体だけ抑止（F54B-2・BS54-008）。{ maxCost } はコスト maxCost 以下だけ抑止（BS55-TCP04）
    braveCantRemain?: true // 合体スピリットが破壊されるとき、ブレイヴを残す確認を出さずトラッシュへ（BS22-016）
    braveRemainedAction?: { actorPid: PlayerId; action: EffectAction; sourceType?: CardType; sourceCardId?: string } // 合体スピリットの破壊でブレイヴがフィールドに残ったときにだけ解決するアクション（destroy の ifBraveRemained。破壊の確定とブレイヴを残すかの確認は効果の出口（derivedSettle）なので、破壊アクションの直後には解決できない）。sourceType／sourceCardId＝発生源（BS25-074 のドローをマジックのドローとして扱い、BS24-094 の倍ドロー確認が出るように。#869）
    forbidOpponentDestroyBurst?: true // この破壊では、効果の持ち主（sourcePid）以外のプレイヤーは破壊後バーストを発動できない（BS24-099）
    destroyRedirect?: { kind: "coresToVoidByLevel" } | { kind: "toDeckBottom" } | { kind: "coresToTrash" } | { kind: "voidNonSoulCoreIfOpponent"; count: number; actorPid: PlayerId } // この破壊に結び付いた確定時の行き先変更（F60：coresToVoidByLevel＝破壊された個体のLv分だけ通常コアをボイドへ、toDeckBottom＝最終行き先をデッキ下へ変更し破壊後バースト記録なし、coresToTrash＝コアすべてをリザーブではなくトラッシュへ、FCB08-24：voidNonSoulCoreIfOpponent＝破壊した相手のスピリットのソウルコア以外のコアN個をボイドへ）
    summonBottomKourinOriginOnLeave?: { cardType: CardType; skipOnSummon: boolean } // この効果で破壊された【煌臨中】スピリットが場を離れるとき、一番下の煌臨元カードが cardType なら無償召喚する（BS40-093。KOURIN.md §5）
    unblockIfBlocker?: true // この破壊でブロッカーを破壊したら、ブロックされなかったものとして扱う（BS51-X09）
    byBpZero?: true // BP0を条件に破壊する効果による破壊（G46-23・BS46-X05 Lv3・Q7536）
    remainRestedIfFilter?: ResolvedTargetFilter // 破壊解決時（確定前）に条件一致の破壊待機個体を疲労状態でフィールドに残す（BS39-068-1）
    sourceColors?: Color[] // 破壊を引き起こした効果の発生源の色（「相手の**赤の**スピリット/マジックの効果では破壊されない」の判定用。SD01-032 機械神の加護）
    sourceCardId?: string // 破壊を引き起こした効果の発生源のカードID（マジックは self が無いので cardId で系統を引く。26RBS01-105）
    sourceFamilies?: string[] // 破壊実行時点での発生源の今の系統（付与・合体込み。場を離れた後でも判定できるよう引数で運ぶ）
    sourceInstanceId?: string // 破壊を引き起こした効果の発生源インスタンスID。
    // fieldEvent.byOpponentSpiritEffectOnly が「その効果を発揮したスピリット」を対象にするために使う（BS10-012アントイーター/BS10-014闇騎士マリス）
    battleWinner?: { pid: PlayerId; instanceId: string; role: "attacker" | "blocker" } // battleLoser の相手（勝者）。勝者側の「BPを比べ相手のスピリットだけを破壊したとき」を同じ列に積む。同じ陣営どうしのバトルでは立てない
    battleOpponent?: { pid: PlayerId; instanceId: string } // バトルで破壊した相手（勝敗・相打ちを問わず立つ。battleWinner は勝者だけ）。reviveOnDestroy の when.killerFilter が「破壊した個体」として読む（F14）。同じ陣営どうしのバトルでは立てない
    battleLoser?: true // BPを比べて片方だけが破壊された敗者（『BPを比べ相手のスピリットに破壊されたとき』を破壊待機の列に積む。相打ちでは立てない）
    renjinDestroyed?: { attackerPid: PlayerId; attackerInstanceId: string; destroyedSpiritIds: string[] } // 【連刃】でBPを比べ破壊した相手スピリット全員（BS31-X01-3）。破壊されたブロッカーの context に載せ、破壊待機の列で perRenjinDestroyedSpirit の battleWon を集める。相打ちでも立つ（Q5330）
    bpCompare?: true // バトルでないBP比べ（一騎打）による破壊。相手の効果による破壊にはしない（Q972・Q973）が、相手起因の破壊（バースト・byOpponent）には数える（Q974）。sourcePid／sourceInstanceId は比べた相手の個体、sourceType は付けない
    byKeyword?: Keyword // C16B-5（CB16-045 Lv2）：【武士道】等のキーワードによる破壊
    byKagemushaEffect?: true // 【影武者】で対象を付け替えられた効果による破壊・消滅（BS33-033-2）。action.picked.redirectedTo と一致する個体にだけ破壊・消滅の入口が立てる
    burstTrackId?: string // 起導で発動したバースト効果の追跡 id。待機に写して確定時に相手スピリットの破壊/消滅数を数える（BSC21-X01-2）
    battle?: { attackerColors: Color[]; attackerLevel?: number; attackerBp?: number; byUltimate?: true; renjin?: true; jugekiBy?: string } // jugekiBy＝【呪撃】を発揮した個体。byUltimate＝破壊した側がアルティメット（相打ちでも立つ）。renjin＝【連刃】が立っていたバトルでアタッカーとBPを比べ破壊されたブロッカー。 バトルによる破壊のときの「破壊した側（勝者）」の色・レベル・実効BP（装甲・reviveOnDestroy判定用。呼び出し側の命名は歴史的にattacker*だが、実際は勝者側の値を渡す）
}

// kind:"magic" エントリ（magicAsGrant の仮想エントリを含む）。使用決定時点で捕捉して解決まで運ぶ形（BS32-X05-1）
export type MagicEntryDef = Extract<EffectDef, { kind: "magic" }>

// 効果定義（kind による判別ユニオン）。
// levels は発動するレベルの配列（null = レベル不問）。
interface CardBase {
    cardId: string
    name: string
    deckName?: string // 「［2］」付きの印刷名。ゲーム中の名前（name）は番号を外した元の名前で、デッキの枚数と画面の表示だけこちらを使う（公式Q&A「同名カードに関して」。splitDeckName が読み込み時に付ける）
    colors: Color[] // カードの色（単色なら要素1。多色は表記順。BS05-X19 聖皇ジークフリーデン＝["red","white"]）
    cost: number
    reduction: SymbolMark[] // 軽減シンボル（色の配列。長さ=軽減数。多色カードは混色になる）
    family: string[] // 系統（日本語のまま）
    team?: string[] // 所属チーム（26系。【チーム：レッドステラ/シャイニーハーツ】＝2要素。effect文言から抽出した
    // カード静的な値で、ゾーンを問わず参照できる。付与系チームは現プールに無く未対応）
    typeTags?: string[] // 【タイプ：X】の X（例 ["歌"]。BSC18-042）。team と同じくカード静的な値で、CardPick.typeTag が読む
    levels: LevelDef[] // magic は空配列
    symbol: SymbolMark[] // magic は空配列
    symbolEx?: boolean // EXシンボル持ちか（wiki の「シンボル：EX赤」等の表記由来）
    flash: boolean // magic のみ: フラッシュタイミングで使用可能か
    rarity: string // C/U/R/M/X など（表示用）
    limited: boolean // 禁止カードか
    limitCount?: number // 制限カード（同名の最大投入数。3枚未満に制限する場合のみ指定。省略時は通常の3枚まで）
    effect: string // 表示用テキスト（原文）
    vanilla?: boolean // 効果を持たないカード（バニラ）かの記録（実行コードは未参照）
    onlyUsableBy?: string[] // 対戦画面のプレイヤー名がどれかと一致するときだけ使える（召喚・使用・配置・バースト。判定は shared/rules/onlyUsableBy.ts）
    effects: EffectDef[] // 構造化された効果（未対応の効果は含まれない）
    // ---- type === "ultimate" のときだけ持つ（ULTIMATE.md §6）----
    summonCondition?: IfCond // 召喚の宣言時と効果による召喚の前に判定する。条件の数え方は IfCond の count と allOf／anyOf
    summonConditionText?: string // 召喚条件の原文テキスト（wiki 取り込み由来）
}

// ブレイヴの種類。種類が共通して持つ決まりは shared/rules/braveKind.ts の表に置き、カードの effects には書かない。
// 系統「異魔神」「神話」「パイロット」からは決めない（系統を書き換えられても種類は変わらない。Q29235・Q29236・Q21648）
export type BraveKind = "normal" | "imajin" | "saga" | "pilot"

// ブレイヴの合体先の種類（効果の hostKinds に書く。【スピリット合体中】＝spirit、【アルティメット合体中】＝ultimate、【ネクサス合体中】＝grandwalker）
export type BraveHostKind = "spirit" | "ultimate" | "grandwalker"

// 種類ごとに要る欄を必須にし、書き忘れ・混在を型検査で止める（2026-12-23：枠の有無で種類を推し量っていて、
// 枠を書き忘れた異魔神3枚が普通のブレイヴとして単体でアタックできた。#1937）
interface BraveBase {
    type: "brave"
    braveLevels: LevelDef[] // 合体状態のレベル表。bp は「合体時BP+」の加算値、cores は**合体スピリット上の**コア数で判定する。
    // Lv1 の cores は 0（合体中のブレイヴはコアを持たないため。これで currentLevel が Lv0 に落ちない）
    braveConditionText?: string // 合体条件の原文テキスト（wiki 取り込み由来。UI は braveCondition から生成）
    nexusBraveConditionText?: string // 創界神ネクサスとの合体条件の原文テキスト（wiki 取り込み由来）
}
interface NormalBrave extends BraveBase {
    braveKind: "normal"
    braveCondition: BraveCondition // 合体条件（満たすスピリットにのみ合体できる）
    braveSlots?: never
    nexusBraveCondition?: never
}
interface ImajinBrave extends BraveBase {
    braveKind: "imajin"
    braveSlots: { left: BraveCondition; right: BraveCondition } // 左右の合体条件
    braveCondition?: never
    nexusBraveCondition?: never
}
interface SagaBrave extends BraveBase {
    braveKind: "saga" // 系統からは推し量らない（Q29236）
    braveCondition: BraveCondition // スピリット/アルティメットとの合体条件
    nexusBraveCondition: GrandwalkerPick // 創界神ネクサスとの合体条件。必須（今ある絞り込みの型を使う）
    braveSlots?: never
}
interface PilotBrave extends BraveBase {
    braveKind: "pilot" // スピリット状態でアタック/ブロックできない（効果ではなく種類の決まり。Q21648・Q21653）
    braveCondition: BraveCondition // 合体条件（満たすスピリットにのみ合体できる）
    braveSlots?: never
    nexusBraveCondition?: never
}
interface NotBrave {
    type: Exclude<CardType, "brave">
    braveKind?: never
    braveLevels?: never
    braveCondition?: never
    braveSlots?: never
    braveConditionText?: never
    nexusBraveCondition?: never
    nexusBraveConditionText?: never
}

// ネクサスの種類。種類が共通して持つ決まりは shared/rules/grandwalker.ts の表に置き、カードの effects には書かない
// （共通の文が印刷されていない創界神ネクサスも、無効にされた創界神ネクサスも同じ決まり。Q599・Q632）。系統「創界神」からは決めない
export type NexusKind = "normal" | "grandwalker" | "creationStone"

interface NexusBase {
    type: "nexus"
}
interface NormalNexus extends NexusBase {
    nexusKind: "normal"
    oracle?: never
    coreLimit?: never
    unseal?: never
}
interface Grandwalker extends NexusBase {
    nexusKind: "grandwalker"
    oracle: Oracle
    coreLimit: number | null // 「このネクサスに置けるコアは最大6個」。効果を無効にされても消えない（Q22925）。制限が無ければ null
    unseal?: never
}
interface CreationStone extends NexusBase {
    nexusKind: "creationStone"
    unseal: UnsealWhen // 《解封》の条件（TENSEI_LATTER.md §1）。創界石ネクサスだけが必須で持つ
    oracle?: never
    coreLimit?: never
}
interface NotNexus {
    type: Exclude<CardType, "nexus">
    nexusKind?: never
    oracle?: never
    coreLimit?: never
    unseal?: never
}
// 《神託》の条件
export interface Oracle {
    targets: CardPick[] // 〔…〕を1つずつ。どれか1つに合えばよい。種類を書かないときはスピリットだけ（Q613）
    // (召喚/煌臨での神託はターンに1回)。このネクサス自身を配置したときの分は数えない（Q622）。無ければ null
    limit: { per: "turn" | "step"; on: ("summonOrKourin" | "deploy" | "magicUse")[] } | null
}
export type CardData = CardBase & (NormalBrave | ImajinBrave | SagaBrave | PilotBrave | NotBrave) & (NormalNexus | Grandwalker | CreationStone | NotNexus) & Face
// 創界神ネクサスの効果。【神技】＝"skill"、【神域】＝"domain"、どちらの見出しも付かない効果（「シンボルは赤としても扱う」）＝null
export type GrandwalkerEffectDef = EffectDef & { ability: "skill" | "domain" | null }
// 神話ブレイヴの効果。【〜合体中】（whileCombined）では hostKinds を必須にし、
// hostKinds に "grandwalker" を含むときは ability（"skill" | "domain" | null）も必須にする（SAGA_BRAVE.md §2・§5・§6.1）
export type SagaBraveEffectDef =
    | (EffectDef & { whileCombined: WhileCombined; hostKinds: ("spirit" | "ultimate")[] })
    | (EffectDef & { whileCombined: WhileCombined; hostKinds: BraveHostKind[]; ability: "skill" | "domain" | null })
    | (EffectDef & { whileCombined?: undefined })
// 裏のカードだけに書ける効果（『このスピリット/ネクサスの転醒時』・【根幻回帰】。TENSEI.md §4・§6）
export type BackFaceEffectDef = EffectDef
type NonBackTriggerEvent = Exclude<TriggerEvent, "onFlip">
type NonBackEffectDef<E> = E extends { kind: "kongenKaiki" }
    ? never
    : E extends { kind: "triggered" }
      ? Omit<E, "trigger"> & { trigger: NonBackTriggerEvent }
      : E
// Omit を共用体の枝ごとに分配する（Face 等の判別共用体を潰さないため）
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
// 両面カードの裏面は reduction: [] のみ許可し、裏以外のカード（通常・表）には裏専用の効果（trigger:"onFlip"）を書けなくする
type EnforceBackFace<T> = T extends { face: "back" }
    ? Omit<T, "reduction"> & { reduction: [] }
    : T extends { effects: (infer E)[] }
      ? Omit<T, "effects"> & { effects: NonBackEffectDef<E>[] }
      : T
// カードの JSON に書く形。創界神ネクサスの効果だけ ability が必須（書き忘れると「【神技】発揮後」などに黙って当たらなくなる）。
// 神話ブレイヴの whileCombined 効果だけ hostKinds が必須。両面カードの裏面は reduction: [] のみ許可、裏以外は trigger:"onFlip" を禁止。
// CardData の側に書くと effects が複数種類の配列の union になり、effects.find(...) の絞り込みが全カードで効かなくなるので、データの検査だけがこの形で見る
export type CardDataSource = EnforceBackFace<
    | Exclude<CardData, { nexusKind: "grandwalker" } | { braveKind: "saga" }>
    | (DistributiveOmit<Extract<CardData, { nexusKind: "grandwalker" }>, "effects"> & { effects: GrandwalkerEffectDef[] })
    | (DistributiveOmit<Extract<CardData, { braveKind: "saga" }>, "effects"> & { effects: SagaBraveEffectDef[] })
>

// ソウルコアの居場所（docs/design/SOULCORE.md）。**コアの数値（reserve/trashCores/inst.cores）には含めない**
// （案A-outside・2026-10-05 ユーザー確定）。通常のコア操作では絶対に動かず、
// ソウルコアを明示的に動かす操作・支払いだけがこのポインタを書き換える。
// 除外（ソウルドライブ）は BS33 で removed を足した。ライフ（【封印】Q988）は #1498 で life を足した
// null＝この対戦でソウルコアなし（旧プール互換・テスト用）。案B-inside: 数値（reserve/trashCores/cores）には[ソウルコア]が含まれ、ポインタは「どのコアが[ソウルコア]か」を示す（2026-10-06 ユーザー確定）
export type SoulCoreLocation =
    | { zone: "reserve" }
    | { zone: "trash" }
    | { zone: "instance"; instanceId: string } // スピリット/ネクサスの上。どの個体かはinstanceIdで特定（2026-10-05 ユーザー確認）
    | { zone: "removed" } // ゲームから除外（ソウルドライブ。BS33・Q981・Q982）。どのゾーンのコア数にも含まれず、ゲーム中は再度使用できない。戻す経路は作らない
    | { zone: "life" } // 自分のライフ（【封印】。Q988）。ライフの数（life）に含まれ、通常のコアは life-1

// バトル（アタック〜解決まで）の状態
// 書き換えは logic/battler.ts の setBattler だけ（種類としてバトルできないものを入れないため）
export interface BattleState {
    readonly attackerInstanceId: string
    readonly coAttackerInstanceIds?: readonly string[] // 創界神アレス【神域】（BS49-X08・BS50-X03）で同時にアタックする2体目以降のアタッカー。ブロックが決まったらブロックされた方を attackerInstanceId に入れ替える
    readonly coAttack?: true // 同時アタックで宣言されたバトル（成立後は条件や発生源が消えても1体しかブロックできない：Q23004・Q23005・Q7995）
    coAttackLifeQueue?: string[] // 2体ともブロックされなかったとき、これからライフを減らす残りのアタッカーの instanceId（Q23001）
    coAttackDeferredLifeBursts?: EventBurstCheck[] // 2体ともブロックされなかったとき、2体目のライフ減少が終わるまで保留する「ライフ減少後」バースト判定（Q23006）
    coAttackerLifeDone?: true // 1体がブロックされたとき、もう1体のライフ減少をステップ5内で解決済みか（Q23002・Q23007）
    readonly attackerPid?: PlayerId // アタックしている個体の持ち主。省略＝ターンプレイヤー（BS48-X10 等で相手側になる）
    readonly defenderPid?: PlayerId // アタックされているプレイヤー。省略＝ターンプレイヤーの相手（BS48-X10 では attackerPid と同じ）
    readonly attackOwnSide?: { sourceName: string } // FW1-17（BS48-X10）：持ち主自身への強制アタック。バトル終了時に生存していれば持ち主のデッキの下に戻す
    readonly blockerInstanceId: string | null // **実際にバトルするブロッカー**。複数体ブロック（blockRequiresCount）でも1体しか入らない
    readonly coBlockerInstanceId?: string // 【連刃】で同時にバトルする2体目のブロッカー（BS31-X01）。無いバトルは1体ブロックで現行どおり
    renjin?: { sourceInstanceId: string; seq: number; sourceColors: Color[]; levels?: number[] } // 【連刃】の義務（action renjin が立てる）。バトル側に持つので、合体アタッカーが破壊されてブレイヴが残っても義務と比較は残る（Q5331）。seq は指定アタックとの後勝ち判定（Q943）。sourceColors は義務を受けない個体（装甲等）の判定用に発揮時の色を控える。levels 指定時は義務判定で発生源の現在Lvと照らす（Q18673）
    designatedBlockerIds?: string[] // BS31-004-1 でアタック側が指定したブロッカー（真・激突なら1体、連刃なら可能な限り2体）。宣言はこの個体に縛られ、疲労状態でもブロックできる。指定個体が全員ブロックできなくなったら指定は無いものとして通常の義務に戻る。防御側の画面にも出す（viewFor は battle をそのまま写す）
    directedSeq?: number // 指定アタックが最後に成立した順序（【連刃】との後勝ち判定 Q943。宣言型はアタック宣言時＝最小）
    directedMustTarget?: { maxBp?: number } // mustBeAttackTarget の mandatoryAttack（BS31-048-3）による指定アタックの印。ブロック確定の直前に、アタッカーの実効BPが maxBp を超えた／指定先からブロックされない状態なら指定アタックは無効になり通常アタックに戻る（Q5309）。canDirectAttack 由来の指定アタックには付けない
    // exhaustAndForceBlock が記録する、ブロック宣言で代わりにブロックする**アタッカー側**のスピリット。
    // ブロック前のフラッシュが閉じた時点で resolveForcedBlock が宣言に変える（成立しなければ消える）
    forcedBlockerInstanceId?: string
    blockerPid?: PlayerId // ブロッカーが防御側のスピリットでないとき（強制ブロックでアタッカーと同じ陣営）だけ入る。省略＝防御側
    pendingBlockerIds?: string[] // 複数体ブロックで、必要数がそろうまで宣言を貯める場所（そろったら空にする）
    extraBlockerIds?: string[] // 複数体ブロックで宣言はしたが**バトルはしない**ブロッカー。
    // 効果文が「どれか1体とだけバトルする」なので、BP比較・破壊・バトル終了の処理は blockerInstanceId だけを見る
    // （既存の処理に手を入れずに済ませるための形。BS10-X03巨蟹武神キャンサード）
    directed: boolean // 指定アタックか（canDirectAttack。通常アタックは false）
    blockedByDirectedTarget?: true // 指定アタックの指定先によるブロックが成立したか（onBattleEnd の condition.blockedByDirectedTarget が読む。BS35-009-1）
    skipPostBlockFlashPending?: true // WS-14（SD49-005-3）：ブロック宣言時の誘発・バーストの完了後、ブロック後フラッシュを開かずにバトル解決へ進む予約
    directedTargetInstanceId?: string // 指定アタックで指定された相手スピリット。**アタック宣言の時点ではまだブロックは確定しない**（アタック時効果と【バースト】をすべて解決した後に確定する。2026-09-06 ユーザー確認）。GameEngine.doPass がフラッシュ①を閉じる時点で finishBlockDeclaration へ渡し、正規のブロック宣言として成立させる（疲労状態でも成立する＝『ブロック時』効果は発揮する）。指定先が場を離れた／耐性を得た／アタッカーが効果を失った場合は何もせず、通常のアタックに戻る
    directedCoTargetInstanceId?: string // 2体まで指定する指定アタック（真・連刃等）の2体目
    directedMinLevel?: number // 指定アタック発揮後にLvがこれを下回ったらブロック確定前に無効になる（Q5726）
    directedOpponentLeftEffectId?: string // 指定アタックがブロック成立したときに battleOpponentLeftTrigger へ渡す効果ID
    directedByEffectIds?: string[] // 指定アタックを付与した canDirectAttack の効果ID一覧（BS42-RV002-2：その効果による指定アタックのバトル終了時のみ発火）
    directedOpponents?: string[] // 指定アタックで成立したバトル相手（スワップがあれば後継も含む）
    directedBlockerIds?: string[] // 指定アタックでブロックが成立した個体の instanceId 列（FCB06-8 designatedBlockerOnly 用）
    battleOpponentLeftTrigger?: { sourceInstanceId: string; effectId: string } // このバトルで消滅/破壊されたバトル相手1体につき解決する効果の発生源と効果ID
    skipBpCompare?: true // 器AV：バトル解決時にBP比較（とその結果の破壊）自体を飛ばす。outcomeが"none"になり、勝敗判定・onBattleWin/onBattleLose・fireBattleWonTriggersは発火しない。【呪撃】・endBattleDestroy等のBP比較に依らない処理はそのまま動く（BS13-082ペガサスフラップ）
    battleEndedFired?: 1 | 2 // fieldEvent:"battleEnded" の1バトル1回ガード（1＝ターン側発火済み、2＝両者発火済み）
    deferredCollectedKeys?: string[] // バトル解決時／終了時に集め直した『アタック時』『ブロック時』の予約型効果（発生源個体:効果エントリ）の記録。集め直しは選択待ちで同じ段を何度も通るため、1バトルで1回だけ出す（#2245）
    usedMagics?: { pid: PlayerId; cardId: string }[] // F55C-4（BS55-TCP08_B）：このバトル中に各プレイヤーが使用したマジックカード（clearBattle でリセット）
    usedMagicCardIds?: { p1: string[]; p2: string[] } // このバトル中に使用されたマジックのcardId（光芒用）
    treatAsUnblocked?: ("blockerDestroyed" | "always" | "blockerLevel1" | "levelAtLeastBlocker" | { blockerMaxBp: number } | { blockerMaxLevel: number } | { blockerMinCost: number } | { blockerBpBelowSelf: true; selfInstanceId: string })[] // バトルの解決で条件を満たせば、BPを比べずブロックされなかったものとして扱う（action treatAsUnblocked）。blockerBpBelowSelf の selfInstanceId は置くときに発生源を埋める
    // oncePerBattle 指定の magicFreeGrant / magicRepeatGrant を、このバトルで既に使い切った発生源のinstanceId
    // （BS07大天使イスフィール＝無償で使えるのは「1枚」だけ）。**無償化と再発揮で別リストに分ける**のは
    // 消費点が違うため: 無償化は resolveMagic の冒頭（コスト判定はその手前で済んでいる）、
    // 再発揮は resolveMagicEffects が repeat を確定させる時点。1つのリストにすると、
    // 1枚目の無償化を記録した時点で同じ1枚目の再発揮まで消えてしまう
    oncePerBattleMagicFreeUsed?: string[]
    oncePerBattleMagicRepeatUsed?: string[]
    // 「バトル終了後に破壊する」の予約（action:"destroyBlockerAfterBattle"）。
    // ＞７（【呪撃】の直後）に、まだ場にいる対象を通常の destroy 経路で破壊する。
    // 発生源が場を離れていても予約は消えない（発揮はコストを払った時点で成立している）ため、
    // 装甲・効果耐性の判定に要る色と種別を予約時の値で持ち回る（BS01-104 千本槍の古戦場Lv2）
    endBattleDestroy?: {
        targetInstanceId: string
        sourceInstanceId: string
        sourcePid: PlayerId
        sourceColors: Color[]
        sourceType?: CardType // 省略時はネクサス（BS01-104）。装甲・効果耐性の判定に使う
    }[]
    lifeDamagers?: string[] // このバトルで相手のライフを減らしたスピリットのinstanceId（アタックで減らすたびに積む）。
    lifeDealtByInstance?: Record<string, Partial<Record<PlayerId, number>>> // このバトルで各スピリットがライフを減らした量（減らされた側ごと。lifeGuard per:"spiritPerAttack" が読む。recordLifeLoss がバトル中だけ書く）
    // event:"ownLifeDamaged"のバースト発動時、GameState.burstEventLifeDamagerIdへ引き継ぐ材料（BS16バッチ0：080用の器）
    // BS20-072 Lv2（attackEffectsToll）の支払い確認をこのアタックで済ませたか。確認→応答→resolveAttackDeclared のやり直しの間に二度聞かないための印
    attackEffectsTollAsked?: true
    // C13B-11（CB13-076）：相手スピリットアタック時の手札マジック割り込み使用（opponentSpiritAttacked）をこのアタックで済ませたか
    opponentSpiritAttackedMagicAsked?: true
    // アタック宣言時点で確定した相手アタック誘発召喚（opponentBattlerAttacked）の候補。
    // 【粉砕】や「ただちに」バーストで手札／トラッシュへ来た札を入れないため宣言時点で写す（Q8053・S10）
    opponentAttackSummonCandidates?: { pid: PlayerId; cardId: string; effectId: string; zone: "hand" | "trash"; occurrence: number }[]
    // BS20-072 Lv2：アタックした側がコアを置かなかったとき、このバトルの間アタッカーの『このスピリットのアタック/バトル時』効果すべて（合体中のブレイヴの『合体アタック時』なども含む）を出さない
    attackEffectsSuppressed?: true
    // アタック宣言後のフラッシュ（＞２〜＞３）が、ブロックされずに閉じた（公式Q22290。2026-11-16 ユーザー確認）。
    // 閉じる前にアタッカーが場を離れてもバトルは終わらない。閉じた後に離れていたらブロック／ライフ受けを出さずに終える
    flashOneClosed?: true
    // このバトル中に【Uトリガー】がヒットしているアルティメットの instanceId。バトル外のUトリガーでは書かない。条件 uTriggerHitting だけが読む
    uTriggerHitters?: string[]
    // アタック宣言時に attackStepEndPrevented ルールの attackerFilter を評価した結果、このバトル中の効果によるアタックステップ終了が禁じられるプレイヤー
    attackStepEndPreventedFor?: PlayerId[]
    // このバトル中に、各プレイヤーの効果またはBP比べで破壊され実際にトラッシュへ置かれたスピリット/アルティメットの総数（ブレイヴ・消滅・手札戻し・場残りは数えない。BS39-X01【炎走破】Q6275〜6281）
    destroyedBattlersBy?: { p1: number; p2: number }
    // 【突進】（BS36-X06。Q5954〜Q5969）。最初の指定ブロック成立で active:true になり、ブロッカー破壊の列で次の指定先（nextTargetId）を控え、タイミング終了後にブロック宣言へ戻す
    tosshin?: { attackerInstanceId: string; sourceColors: Color[]; active: boolean; nextTargetId?: string }
}

// バトル参加者のアタッカー全員（同時アタックの2体目以降を含む）。参加者を読む場所はここを通す
export function battleAttackerIds(battle: BattleState | null | undefined): string[] {
    if (!battle) return []
    return [battle.attackerInstanceId, ...(battle.coAttackerInstanceIds ?? [])].filter((id): id is string => id !== "")
}

// バトル参加者のブロッカー全員（【連刃】の2体目を含む）。参加者を読む場所はここを通す
export function battleBlockerIds(battle: BattleState | null | undefined): string[] {
    if (!battle) return []
    return [battle.blockerInstanceId, battle.coBlockerInstanceId].filter((id): id is string => id !== null && id !== undefined)
}


 // この色のスピリットにブロックされたとき回復する（ブロック宣言の処理の中で回復させる。誘発効果にはしていない） // このスピリットをブロックするには、ブロックする側が cost を count 回払う（払えなければブロックできない） // set＝Lv◯として扱う／up＝いまの Lv から上げる（最大Lvで止める）／max＝各カードの最高Lv

// 期間つき効果の記録（docs/design/TIMED_EFFECTS.md）。追加順に意味がある（後から掛けた方が勝つもの）
export type TimedRecord = {
    content: TimedContent[]
    target:
        | { kind: "instance"; instanceId: string }
        | { kind: "rule"; pid?: PlayerId; filter: ResolvedTargetFilter; selfInstanceId?: string } // 判定のたびに照合＝後から出たスピリットにも効く
        | { kind: "player"; pid: PlayerId } // プレイヤーに掛かるもの（そのプレイヤーの誘発すべてを止める、など）
        | { kind: "battle" } // このバトルの解決方法（比べるもの・勝敗の逆転）。until は "battle"（「このターンの間」なら "turn"＝以後のバトルすべて）
        | { kind: "braveHost"; braveInstanceId: string } // そのブレイヴがいま合体しているホスト。読むたびに引き直す（分離したら誰にも当たらない）
        | { kind: "nextAttack"; pid: PlayerId; filter: ResolvedTargetFilter } // 次にアタックする指定条件の1体に付与する予約（consumeNextAttackTimedEffects が消費する）
    until: "game" | "turn" | "battle" | "attack" | "nextRefresh" | "nextOpponentRefreshEnd" | "nextOpponentAttackStep" | "nextOpponentEndStep" | "nextOwnEndStep" | "nextOwnStart" | "nextOwnMainStep" | "nextOpponentStart" | "nextOpponentTurn" | "step" | "firstAttack" | "firstAttackBattle" | "beforeBlock" | "effect" // effect＝一番外側の効果の解決が終わる（選択待ちで止まっていない）ときに消える（resolveAction）。 firstAttackBattle＝このターンの最初のアタックのバトルの間だけ効き、バトル終了かターン終了で消える（BSC22-134-1）。 beforeBlock＝そのアタックのブロック宣言前のフラッシュの間だけ効く（ブロックが宣言されたら効かなくなり、バトル終了で消える）。 step＝いまのステップの終わりで消える（PhaseManager.endStepScoped）。attack＝対象の個体がアタックしたバトルの終了かターン終了の早い方で消える（「ターンに1回」）。nextRefresh＝ターン終了では消えず、対象のプレイヤー（個体なら持ち主）の次のリフレッシュステップで使って消える。nextOpponentRefreshEnd＝ターン終了では消えず、記録を置いた側（ownerPid）の相手の次のリフレッシュステップ終了時に消える（ステップ回復・効果回復の両方を止める。追加のリフレッシュも1回に数える）。nextOpponentAttackStep＝ターン終了では消えず、記録を置いた側（ownerPid）の相手のアタックステップ開始時に消える。nextOpponentEndStep＝ターン終了では消えず、記録を置いた側（ownerPid）の次の相手のエンドステップ終了時に消える（BS45-045）。nextOwnStart＝ターン終了では消えず、記録を置いた側（ownerPid）の次のスタートステップ開始時に消える（BS39-RVX02）。nextOwnMainStep＝ターン終了では消えず、記録を置いた側（ownerPid）の次のメインステップ開始時に消える（F48-7・BS48-040）。nextOpponentTurn＝記録を置いた側（ownerPid）の次の相手のターンの間だけ効き、その相手のターン終了時に消える（BSC28-032）
    ownerPid: PlayerId
    sourceInstanceId?: string // 発生源が場を離れたら効かなくなる記録だけが付ける（braveBpBonusZero）。blockCost の記録は、コストの破壊を起こした効果の発生源として持つ（GameEngine.destroyBlockToll が DestroyContext へ渡す）
    sourceCardId?: string // 発生源のカードID（immuneToEffects の発生源カード名例外の判定に使う）
    sourceType?: CardType // amountCounter を数え直すとき、数える効果の発生源の種別（スリーカードの sourceTypes 判定に要る）
    levelCostSeq?: number // levelCostUp を持つ記録だけ。働き始めた順（levelCostOrder）の鍵
    symbolAddSeq?: number // symbolAdd を持つ記録だけ。symbolNegateOne（F52B-9）がどの追加記録のシンボルか識別する鍵
    fromAccel?: true // 【アクセル】の効果で置かれた期間つき記録の印（BS46-030 の効果発揮中の【アクセル】/マジック無効化が読む）
    whileEntry?: { sourceInstanceId: string; effectId: string; slot?: number; copyKey?: string } // copyKey＝別のカードから得た効果のとき、どのカードの写しか（写しごとに重なる。gainedTriggers.ts）。 置いた誘発エントリが有効（発生源が場にいて Lv・合体・効果停止を満たす）な間だけ効く記録（whileEntryHolds）。slot はエントリの中のどの手か（#888。重複除去のキーに使う）
    whileTargetMatches?: ResolvedTargetFilter // 対象の個体（target.kind:"instance"）が今この絞りに合う間だけ効く記録（whileEntryHolds。timedEffect の同名の欄から写す）
    whileCondition?: AuraCondition // 記録を置いた側（ownerPid）基準でこの条件が成り立つ間だけ効く記録（timedContentsFor／timedRecordsOn が読むたびに判定。BSC18-032-3「【歌】が自分のフィールドにある間」。timedEffect の同名の欄から写す）
    sourceColors?: Color[] // 「すべて」の Lv の置き換えを計算し直すたびに耐性（装甲を含む）を判定するため
    pierce?: Pierce // 耐性の貫通（G51-31・BS51-X01 Q8134：timedRecordsOn の continuousEffectReaches へ渡す）
    negatedFor?: { instanceId: string; untilTurn: number }[] // N10（BSC23-034-2）：この記録の、その個体への適用だけを untilTurn のターン終了まで止める（他の個体には残る）
    endsOnCardSwap?: true // F51-6（Q8050）：期間の書かれていない効果。《煌臨》・入れ替わりで cardId が差し替わった時点で消える
}

// プレイヤーに掛かる「このターンの間」の制約（期間つき効果の一覧に target.kind:"player" で記録する。効くプレイヤーは timedEffect の side）
export type PlayerRuleDef =
    | CantRefreshDef
    | ({ type: "cantUseHandCardsForPid"; allowedOnlyColor?: Color; bannedColors?: Color[] | "last"; cardType?: CardType } & ({ minCost?: number; costs?: never } | { minCost?: never; costs: number[] })) // minCost＝印刷コストがこれ以上のカードだけ使えない。costs＝指定コストのいずれかのカードだけ使えない（minCost と併用不可。CB05-X05）。手札のカードを使えない（召喚・配置・マジック）。allowedColor＝その色だけ使える、bannedColors＝その色だけ使えない（配列）、cardType＝その種別だけ使えない。"last"は置く時点で直前に動いたカードの色の和集合に解決する（timedEffect.ts）
    | { type: "cantUseTegamotoCardsForPid" } // 手元のカードを使用できず、手元のカードの効果も発揮されない（G45-32。BS45-X03。Q7426）
    | { type: "skipSteps"; steps: ("core" | "draw" | "refresh" | "main")[] } // 寿命 nextRefresh 専用：行わないステップは開始・終了の誘発も発揮されない。リフレッシュを飛ばす場合も含め、メインステップの冒頭で使い切る
    | { type: "skipMainStep" } // 寿命 nextRefresh 専用：次の自分のターンのメインステップを行わずアタックステップへ進む（リフレッシュステップで使い切り、そのターンのメインステップ区間で消費）
    | { type: "handCostSetForPid"; value: number; color?: Color; cardType?: CardType } // 手札にあるカードすべてのコストを value にする（後から手札に入ったカードにも効く。軽減はそのコストから適用。複数なら最小）。color・cardType は絞り込み（BS30-047-3「手札にある白のマジックカードすべてをコスト1として扱う」）
    | { type: "handCostDeltaForPid"; amount: number; cardType?: CardType; cardIds?: string[] } // 解決時に手札にあった該当カードの総コストを増減する（手札は cardId 配列で個体IDを持たないため解決時の cardId 多重集合を cardIds に束縛し、使用時に1枚ずつ消費。同名の2枚目を後から引いて両方手札にある間だけ区別できない簡略化）
    | { type: "summonCostSetOnceForPid"; counter: "ownLife"; nameContains: string; cardType: CardType } // 手札の該当カード**1枚**の召喚コストを counter の値にする。対象は召喚するときに宣言する（Q4458）ので、最初に召喚した該当カードで使い切る（summonCostRules.ts）
    | { type: "summonPayByNexusExhaustForPid" } // このターン、スピリット/ブレイヴ**1枚**の召喚で、回復状態の自分のネクサスを好きなだけ疲労させ、1つにつき1コスト払ったことにできる（Q25253〜Q25255。使ったら使い切り）
    | { type: "armorDisabledForPid" } // スピリットの【装甲】が働かない（持っている分もこのターンに得た分も。2026-08-16 ユーザー判断）
    | { type: "freeFushiSummonForPid" } // このターン最初の【不死】召喚だけコストが0（維持コアは要る）。使ったら記録を消す
    | Extract<GlobalConstraintDef, { type: "millCap" }> // 記録してから合計 maxCount 枚まで（total:true）。相手の効果による破棄だけを数える（BS05-076）
    | LifeGuardDef // ライフを減らす処理への制限（このターンの間の写し。timedEffect の playerRule。守られるのは積まれた側）
    | { type: "bounceToDeckTopForPid" } // このプレイヤーの効果で手札に戻すスピリットは、手札の代わりにデッキの上へ
    | { type: "nexusEffectsDisabledForPid"; includeGrandwalkers?: true } // ネクサスすべての効果が発揮されない（includeGrandwalkers:true で創界神ネクサスの個別効果・《神託》も含む。F55B-13・BS55-075）
    | { type: "handReductionColorAsForPid"; color: Color; cardType: CardType } // 手札にある cardType のカードすべての軽減シンボルを color 一色として扱う（件数は変えない）
    | { type: "handReductionVoidForPid"; cardType?: CardType; keywordExclude?: Keyword } // 手札にある、cardType が一致し keywordExclude を持たないカードすべての軽減シンボルを無いものとして扱う（BS19-078「相手の手札にある【連鎖】を持たないマジックカードすべての軽減シンボルすべてを無いものとして扱う」）
    | { type: "noDeckMill"; by?: "any" | "opponent" } // このターンの間デッキが破棄されない。by:"opponent" は相手の効果による破棄だけ止める（BS13-034）。既定は any
    | { type: "noBurstSpiritSummonForPid" } // バースト効果でスピリットを召喚できない（バーストの発動自体は止めない。ブレイヴは対象外）
    | { type: "noSummonByEffectForPid"; cardTypes: CardType[] } // 効果で指定種別のカードを召喚できない（通常の召喚は止めない。コストを払う効果の召喚も止める。P17-07-3）
    | { type: "cantSummonByCostForPid"; from: "hand" | "trash" | "any"; maxCost?: number; costs?: number[]; cardTypes: CardType[]; exceptBurstSelf?: true } // from＝止める召喚の元（「手札の〜を召喚できない」は hand。BS40-CP01。「トラッシュから〜を召喚できない」は trash。F51-2・BS51-006）。現在のコストが maxCost 以下または costs のいずれかの cardTypes を召喚できない（BS33-004-1・BS44-095。maxCost・costs とも省略時はコストを問わず cardTypes の召喚を禁じる。BS39-RVX02）。exceptBurstSelf＝バースト効果でそのカード自身を召喚する場合を除く（F47-2・BS47-X01・Q7636）。コストは印刷値でなく召喚する時点の値（Q5500・Q5501）。判定は shared/cost.ts の cantSummonByCostDenial、入口は summonGate.summonDenial
    | { type: "noBurstEffectForPid"; cost?: { min: number; max: number }; cardType?: CardType; declared?: "match" } // バースト効果の解決だけが飛ぶ（発動は成立し、カードはトラッシュへ行く。誘発も起きる）。cost は印刷コスト、cardType は種別で比べ、いずれも省略時はすべてのバースト。declared は declare の then の中だけ（cost または cardType に置き換わる。PB18-U02 Q18386〜Q18389）
    | { type: "noBurstEffectUnlessOwnFieldSymbolColor" } // F5253-40（BS53-077・Q25717）：このプレイヤー自身のフィールドにあるシンボルと同じ色を含まないバースト効果を発揮できない（発動宣言自体は成立し、効果を発揮せずトラッシュへ置かれる）
    | { type: "cantUseMagicForPid"; colors?: Color[] | "event" | "paid"; allowColors?: "opponentFieldSymbols"; costs?: number[] | "ownerRestedNexuses"; maxCost?: number; maxCostFromLastDestroyedTarget?: true; declared?: "match" } // allowColors は、掛かった側のフィールドにシンボルを持つ色のマジックだけ使える（使うたびに見る）。costs は印刷コストが一致するマジックを禁じ、"ownerRestedNexuses" は掛けた側の疲労状態のネクサスのコストを使うたびに集める。maxCost は印刷コストがこの値以下のマジックを禁じる（maxCostFromLastDestroyedTarget:true は直前 destroy で破壊対象にした個体の破壊時点コストへ解決し、0体ならルールを積まない。CB01 FC1-5b・Q12856）。declared は declare の then の中だけ（costs に置き換わる）。手札・手元・トラッシュなどどこからでも、その色をいずれか持つマジックを使用できない。"event"は置く時点で、直前に召喚時効果を発揮したカードの色すべてに解く（timedEffect.ts）。"paid"は pay の then の中だけ（bindPaidValues が払った個体の場での色へ置き換える。Q20954）
    | { type: "effectTaxForPid"; on: "magic" | "burst" | "magicOrAccel"; cost: EffectAction; source?: string; blocksUse?: true } // blocksUse＝払えなければ使用自体できない（BS48-088。magicOrAccel と併用） // 課された側が使うマジック／発動するバーストの効果は、cost を支払わなければ発揮できない（使用・発動は成立する。effectTax.ts）。source は確認文に出す税の発生源名で、timedEffect が置くときに埋める（カードデータには書かない）
    | { type: "effectTaxForPid"; on: "handOrTegamotoCard"; cost: EffectAction; blocksUse: true; source?: string; sourceType?: CardType } // F5558-2（SD55-008 Q17226）：期間中、手札/手元のすべてのカードを使用するときに cost を支払わなければ使用できない（source・sourceType は timedEffect が置くときに埋める）
    | { type: "burstPreEffectForPid"; action: EffectAction; source?: string; sourceCardId?: string; sourceInstanceId?: string; sourceColors?: Color[]; sourceType?: CardType } // このプレイヤーがバーストを発動するとき、その効果の解決前に、掛けた側の効果として action を強制で解決する（B35-12・BSC35-X03 Q12434・Q12435。払えなくても可能な限り解決し、バーストは発動する。effectTax と違い発揮を止めない。source 系は timedEffect が置くときに埋める。カードデータには書かない。包みは logic/burstPreEffect.ts）
    | { type: "destroyBpThresholdBonusForPid"; amount: number } // このプレイヤーの「BP破壊効果」（数値指定）の上限を amount 足す。発生源の持ち主が効果で破壊するときだけ（相手の効果には乗らない）。metric が bp の数値指定のみ（Q23817・CB11-019）
    | { type: "ignoreUnblockableForPid" } // このプレイヤーのスピリットは「ブロックされない」効果を持つスピリットもブロックできる
    | { type: "negateOwnBlockConstraintForPid" } // このプレイヤーのスピリットすべての『ブロックできない』効果をこのターンの間無効にする（後から出た個体にも効く。アルティメットは対象外。BSC22-119）
    | { type: "negateOwnBounceImmunityForPid" } // B35-7（BSC35-038）：このプレイヤーのスピリットすべての「相手の効果でフィールドから手札/デッキに戻らない」継続効果をこのターンの間無効にする（後から出た個体にも効く。アルティメットは対象外。すでに発揮している期間つきの分は止めない Q26220。無効化の後に発揮した期間つき分は付ける時点で外す。判定は shared/rules/immunity.ts の ownBounceImmunityNegated）
    | { type: "grandwalkerTenshinCantActivateForPid" } // BS50-094-2：このプレイヤーの創界神ネクサスすべてはこのターンの間【転神】を発揮できない（【神技】・【神域】は止めない。すでに【転神】中のものはそのまま。判定は shared/rules/grandwalker.ts の grandwalkerTenshinBlockedFor）
    | { type: "grandwalkerSkillCantActivateForPid" } // B35-8（BSC35-039）：このプレイヤーの創界神ネクサスすべてはこのターンの間【神技】を発揮できない（【転神】・【神域】は止めない。すでに発揮している持続効果は消えない Q26222。判定は shared/rules/grandwalker.ts の grandwalkerSkillBlockedFor 1か所で、継続効果の opponentGrandwalkerSkillCantActivate と共通）
    | { type: "cantAttackByCostForPid"; costs: number[]; minCost?: number } // このプレイヤーのスピリットのうち、コストが配列のいずれかと一致するものはアタックできない（ブロックは可。globalConstraint opponentCantAttackByCost の期間つき版）
    | { type: "trashCardAsEx"; cardId: string; color: Color } // トラッシュにある cardId の1枚のシンボル1つを color のEXシンボルとして扱う（寿命 step。《継召》の除外候補になる。26RBS03-X04）
    | { type: "noBurstActivation"; byEvent?: BurstEvent; whileOwnAttackerMatches?: ResolvedTargetFilter } // このプレイヤーはバーストを発動できない（セットは残る。判定は burstActivationBlocked）。byEvent＝そのバースト条件（【自分のライフ減少後】等）のバーストだけ。whileOwnAttackerMatches＝記録を置いた側の、フィルタに合うスピリットがアタックしている間だけ（BS37-074 Q20582。発生源が場を離れても記録の寿命の間は効く）
    | { type: "attackBlockSelfCoreToVoidToll"; count?: number; kinds?: ("spirit" | "ultimate")[] } // プレイヤーと個体の両方を対象にし、効果を受けない個体はコアをボイドに置けず宣言不可（Q25451）
    | { type: "attackOrBlockRequiresSelfCoreToll"; count?: number; to: "trash"; blockIfImmune?: true; forbidIfVanish?: true; kinds?: ("spirit" | "ultimate")[] } // C16B-17（CB16-075）：アタック／ブロック宣言時に自身のコアを指定先へ置く税（効果を受けない個体・消滅する個体は宣言不可：Q26358・Q26359）
    | { type: "treatSoulCorePaidToTrashForPid"; nameContains: string } // このターンの間、カード名に nameContains を含む自分のスピリットすべての効果の pay（moveSoulCore to:"trash"）を、実際にソウルコアを動かさずにトラッシュに置いたものとして発揮できる（後から場に出た個体にも効く。Q22713）
    | { type: "attackStepEndPrevented"; byEffectOf: "opponent"; attackerFilter?: ResolvedTargetFilter } // このターンの間、attackerFilter に合うスピリット/アルティメットがアタックしたとき、byEffectOf 側の効果によってアタックステップを終了できない（BS34-070-2）
    | { type: "cantUseAccelForPid"; fromHandOnly: boolean } // このプレイヤーは【アクセル】を使用できない（F15。BS40-064。fromHandOnly: true は手札からのみ）
    | { type: "noHandGain" } // 手札を増やせない（通常ドロー・効果ドロー・手札への戻し・手札への追加すべて。入れ替えは手札が増えないので対象外。判定は shared/rules/handGate.ts の handGainDenial 1か所。期間は timedEffect の duration が持つ。C-18・BSC33-X03。Q12300〜Q12304）
    | { type: "noDraw" } // ドローできない（ドローステップの通常ドローも効果によるドローも不可。ドローステップ自体は飛ばさない。BSC28-032）
    | { type: "noVoidCoreGainByEffectForPid" } // F54C-5（BS54-075・Q25722）：効果によってボイドからコアを増やせない（コアステップは可。プレイヤー対象）
    | { type: "noOracleForPid" } // F54C-5（BS54-075・Q25722）：《神託》を発揮できない（プレイヤー対象）
    | { type: "noEffectDraw" } // 効果でドローできない（ドローステップの通常ドローは引ける。期間は timedEffect の duration が持つ。F31-5・BSC31-024-1）
    | { type: "skipAttackStepNextTurn" } // 次の自分のターンのアタックステップを行えない（期間は timedEffect duration:"nextOpponentTurn"・side:"opponent" で書く。判定は shared の attackStepSkippedFor 1か所。F31-2・BSC31-008-2）
    | { type: "noBurstSetForPid" } // このプレイヤーはバーストを新たにセットできない（F11。BS40-CP03。セット済みのバーストはそのまま。Q6482。判定は shared/rules/setBurst.ts と setBurstFromHand ハンドラ）
    | { type: "noFuuinForPid" } // このプレイヤーは《封印》できない（F33。BS40-XX02。期間はゲーム中＝timedEffect duration:"game"。今ライフにある[ソウルコア]はそのまま。Q6462。判定は logic/keywords/fuuinGate.ts の fuuinDenial 1か所）
    | { type: "redirectAttackLifeDamageToOpponent"; attackerBraveSymbols: number } // このプレイヤーが、シンボル数が attackerBraveSymbols 個のブレイヴと合体している相手のスピリットのアタックによってライフを減らすとき、自分のライフを減らすかわりに相手のライフを減らす（F-Wh2。BS42-092）
    | { type: "nexusDeployByReserveOneCoreForPid" } // このターンの間、自分の手札のネクサスカードをメインステップの配置で、自分のリザーブのコア1個をトラッシュに置くことでコストを支払わずに配置できる（F-B5。BS42-095。Q25551〜Q25553）
    | { type: "spiritEffectLifeLossBonusForPid"; amount: number } // このターンの間、自分のスピリットの効果で相手のライフのコアが減るとき、減らすコアを +amount 個する（F-R8。BS42-CP01-3）
    | { type: "noFreeSummonForPid"; kinds: ("spirit" | "brave")[]; burst: "banned" | "allowed" } // このターンの間、コストを支払わずに kinds のカードを召喚できない（F30-2。BSC30-002-1。軽減で0になった通常の召喚は止めない：Q12112・Q12113）
    | { type: "noSoulCoreFromTrash"; to: ("field" | "reserve")[] } // F53A-5（BS53-021）：期間中、このプレイヤーは自身のトラッシュの[ソウルコア]を to（フィールド／リザーブ）に置けない（リフレッシュステップの回収・効果移動すべて。判定は shared/rules/soulCoreTrashBlock.ts の soulCoreFromTrashBlocked 1か所。Q8328）
    | { type: "deckMillBonus"; amount: number; sourceFilter: { fieldSpiritOnly: true; family?: string }; alsoExclude?: true; uniqueByCardId?: string } // このターンの間、フィールドの自分のスピリット（family 指定時はその系統）の「相手へのデッキ破棄効果」の枚数を +amount する（バースト・【アクセル】は対象外：Q25601）。alsoExclude は常時効果の同名の欄と同じ。uniqueByCardId が同じ記録は重複しない（省略＝重複する）
    | { type: "deckMillToExclude"; sourceFilter: { cardType: "spirit"; family: string[] } } // G47-23（BS47-X06）：このターンの間、指定系統を持つ自分のスピリットの「相手へのデッキ破棄効果」を「相手へのデッキ除外効果」とし、対象のカードをゲームから除外する（Q7651〜Q7656）
    | { type: "forbidSoulCoreKourin" } // G46-31（BS46-XX01）：このターンの間、このプレイヤーは[ソウルコア]を使って《煌臨》できない（Q19523：創界神ネクサスのコアを使った《神煌臨》は可／Q19524：「置かずに」は不可、「置いたものとして」は可）
    | { type: "noSoulCoreToTrash" } // WSB-5（BS49-034-2）：このターンの間、このプレイヤーは[ソウルコア]を自身のトラッシュに置けない（コスト支払い・効果移動・《煌臨》すべて。判定は shared/rules/constraints.ts の soulCoreToTrashBlocked 1か所）
    | { type: "trashCardsImmuneForPid"; exceptOwnCardName: string; pick?: never; disableEffects?: never; exceptCardName?: never } // このゲームの間、このプレイヤーのトラッシュにあるカードすべては、自分の exceptOwnCardName 以外の一切の効果を受けない（自分の効果も受けない。判定は shared/rules/level.ts の isTrashCardProtected 1か所）
    | { type: "trashCardsImmuneForPid"; pick: CardPick; disableEffects: true; exceptCardName: string; exceptOwnCardName?: never } // F5558-10（SD56-RV010）：このゲームの間、このプレイヤーのトラッシュにある pick に合うカードすべては、掛けた側の exceptCardName 以外の一切の効果を受けず（isTrashCardProtected）、その効果も使えない（trashCardEffectsDisabled）
    | { type: "symbolsZeroForPid"; targets: ("spirit" | "nexus" | "grandwalker")[]; onlyInstanceId?: string } // F5253-10（BS52-045）：期間中、このプレイヤーの targets のシンボルをすべて0にする。発生源の効果を受けなくなった個体は refreshLevelAsOverrides で即座に戻る（Q8226）。onlyInstanceId＝【天魔・影武者】①で対象を1体のみにした場合


// ---- クライアントへ送る公開ビュー（相手の手札・デッキ内容は隠す） ----

export interface PlayerView {
    id: PlayerId
    name: string
    life: number
    count: number // カウントエリアのコア数（転醒編。公開情報なので両者分をそのまま配信する）
    reserve: number
    trashCores: number
    deckSideCores: number // デッキの横に置かれたコア（BS12-078）。公開情報なので両者分を配信する
    deckCount: number
    deckTopFaceUpCardId?: string // デッキの1番上が表向きのとき、そのカードID（両者に公開。N7・BS33-045）
    deckFaceUpCards?: { index: number; cardId: string }[] // デッキの中の表向きカードの位置とカードID（両者に公開。N7・BS33-045）
    hand: string[] | null // 自分のみ。相手は null。観戦者には「見せる」と答えた人の分だけ
    handCount: number
    trashCards: string[]
    excludedCards: string[] // 除外ゾーン（ゲーム外）。公開情報のため自分/相手ともに配信する
    tegamoto: string[] // 公開ゾーンのため自分/相手とも常に配信する
    tegamotoFaceDown: string[] | null // 裏向きの手元。自分のみ配列、相手は null
    tegamotoFaceDownCount: number // 裏向きの手元の枚数（公開情報）
    kimeraCards: string[] // オープンしてフィールドに置かれたスピリットカード（公開情報のため自分/相手とも常に配信する）
    field: {
        spirits: CardInstance[]
        ultimates: CardInstance[]
        nexuses: CardInstance[]
        grandwalkers: CardInstance[]
        creationStones: CardInstance[]
        combinedBraves: CardInstance[] // 公開情報のため自分/相手とも常に配信する（合体表示に要る）
        magics: CardInstance[] // 場に残るマジック（BS19-099 等）。公開情報のため両者に配信する
    }
    tempHandKeywordGrants?: { cardId: string; keyword: Keyword }[] // 自分のみ。相手は常に省略（手札内容に紐づくため）
    payToNegate?: boolean // 自分のみ。「手札を破棄して効果を受けない」を払う方針か（UIのトグル表示用。未指定は true 扱い）
    payAssistUsedThisTurn?: string[] // 公開情報（クライアントの支払い候補の判定に使う）
    peekedOpponentBurstCardId?: string // 自分のみ。いま相手がセットしているバーストが、見たカードのままである間だけ入る
    peekedOpponentDeckTopCardId?: string // 自分のみ。peekOpponentDeckTop で見た相手のデッキの1番上。デッキの上が変わったら返さない（BS26-021）
    peekedOpponentCardIds?: string[] // 自分のみ。相手の手札で内容を見たカード（BS09-039探偵ペンタン）。相手には常に省略する
    turnVirtualInstances: CardInstance[] // 公開情報のため自分/相手とも常に配信する（TURN_EFFECT_SOURCES.md §2.1）
    battleVirtualInstances: CardInstance[] // 同上（lendSelfThisBattle で貸した「このバトルの間」の発生源）
    gameVirtualInstances: CardInstance[] // 同上（lendSelfThisGame で貸した「このゲームの間」の発生源）
    burst: string | null // 自分のみ。相手は必ず null（伏せているため内容は見えない。docs/design/BURST.md）
    burstSet: boolean // 両者に見える（伏せてあるか否かは公開情報）
    burstRevealed: boolean // 発動を宣言してから場を離れるまでは公開（相手にも cardId を返す）
    onceByNameUsed?: Record<string, number>
    onceByNameUsedCount?: Record<string, { turn: number; count: number }>
    usedOncePerGameKeywords?: Keyword[] // 公開情報（ゲーム中に1回しか使えないキーワード能力の消費記録）
    usedOncePerGameNames?: string[] // 公開情報（ゲーム中に1回しか使えない同名能力の消費記録）
    burstSetThisTurn: boolean // 両者に見える公開情報（このターンにセット済みか。クライアントがセットボタンのグレーアウトに使う）
    soulCore: SoulCoreLocation | null // 公開情報のため自分/相手ともに配信する（どのコアが[ソウルコア]かの所在。案B-insideなので数値には既に含まれている。docs/design/SOULCORE.md）
}

// 盤面を見る人。観戦者の bottom は画面の下側に出すプレイヤー（並びだけに使う）、
// shownHands は観戦者に手札を見せると答えた対戦者（docs/design/SPECTATE.md）
export type Viewer =
    | { kind: "player"; pid: PlayerId }
    | { kind: "spectator"; bottom: PlayerId; shownHands: readonly PlayerId[] }

export interface GameView {
    gameId: string
    matchDate: MonthDay // GameState と同じ（公開情報）
    turn: number
    turnPlayer: PlayerId
    phase: Phase
    attackStepSeq?: number // GameState と同じ（公開情報。oncePerAttackStep が参照）
    priorityPlayer: PlayerId
    isFlashTiming: boolean
    battle: BattleState | null
    players: Record<PlayerId, PlayerView>
    log: string[]
    logTotal: number // state.log の全行数。log は末尾60行だけなので、GameEvent の logAt と突き合わせるのに要る
    winner: PlayerId | null
    you: PlayerId // 観戦中は下側に出すプレイヤー（操作できる人ではない）
    spectating?: true // 観戦者への配信。操作できるかは、画面ではこの欄だけで決める
    timedEffects: TimedRecord[] // 公開情報
    awakenTaxPaidFor?: string | undefined // shared/board.ts
    levelCostOrder?: string[] // GameState と同じ（これから出すカードの置くコア数が読む）
    extraMainStep?: true // BS15-X04 Lv2 の追加メインステップ中（「アタックステップへ」ボタンを出さない）
    gx08ExtraMain?: true // GX08 の追加メインステップ中（入れ替わりターンでもこの直後は追加アタックステップへ進む）
    inExtraAttackStep?: true // 追加アタックステップ中（入れ替わりターンでもこの直後はエンドステップへ進む）
    swappedStepsPid?: PlayerId | null // 【煌革命】（BS42-X05）でリフレッシュステップとアタックステップが入れ替わっているプレイヤー（公開情報）
    endTurnBlockedReason?: string // 自分のターンで validateEndTurn が拒否する理由（終了ボタンを disabled で出し、理由を近くに出す。#926）
    secondMainStep?: true // 第2メインステップ中（「アタックステップへ」ボタンを出さず、メインのフェーズ表示を「第2メイン」に切り替える）
    endStepLocks: EndStepLock[] // 公開情報。両者に配信する（画面にカウンターとして出す）
    attacksThisTurn: number // このターンに宣言されたアタックの回数（AuraCondition ownAttacksAtLeast がクライアントでも読む）
    lifeLostThisTurn?: Partial<Record<PlayerId, true>> // GameState と同じ（公開情報）
    spiritVanishedThisTurn?: Partial<Record<PlayerId, true>> // GameState と同じ（公開情報）
    magicIdsUsedThisTurn?: Partial<Record<PlayerId, string[]>> // GameState と同じ（公開情報）
    summonsThisTurn?: Partial<Record<PlayerId, SummonThisTurnRecord[]>> // GameState と同じ（公開情報。召喚は公開の出来事）
    kourinsThisTurn?: Partial<Record<PlayerId, KourinThisTurnRecord[]>> // GameState と同じ（公開情報。《煌臨》は公開の出来事）
    oncePerStepMagicFreeUsed?: string[] // GameState と同じ（公開情報）
    keishoExcludedCardIds?: string[] // GameState と同じ（《継召》で除外したカードは公開情報。#1529）
    waitingEvent?: string // GameState と同じ（pay 成立判定の材料。#1529 PR2）
    resolvingSummonTriggerPid?: PlayerId // GameState と同じ（同上）
    magicSideDecision?: { sourceInstanceId: string; keepPid: PlayerId | null } // GameState と同じ（同上）
    magicEffectsUsedByName?: Partial<Record<PlayerId, string[]>> // GameState と同じ（使用済みマジック効果は公開情報。同上）
    coreGainCountThisTurn?: Record<PlayerId, number> // GameState と同じ（coreGainCap の累計。同上）
    coreGainCountByEffect?: Record<string, number> // GameState と同じ（coreGainCap perEffect の効果ごと累計。同上）
    grandwalkerCoreGainThisTurn?: Record<string, number> // GameState と同じ（grandwalkerCoreGainCap の創界神ネクサスごと累計。同上）
    oppSpiritRemovedByEffectThisTurn?: Partial<Record<PlayerId, string[]>> // GameState と同じ（公開情報。AuraCondition.ownEffectVanishedOpponentSpirit が読む）
    ownSpiritDestroyedByOwnEffectColors?: Partial<Record<PlayerId, Color[]>> // GameState と同じ（公開情報。手札のコスト注記の計算に使う）
    selfSummonCostUsedNames?: Partial<Record<PlayerId, string[]>> // GameState と同じ
    magicUsedThisTurn: Record<PlayerId, number> // このターンの各プレイヤーのマジック使用回数（隠匿情報なし。クライアントのmagicRestriction判定に必要＝作戦参謀フォクシン）
    accelUsedThisTurn: Record<PlayerId, number> // このターンの各プレイヤーの手札【アクセル】使用回数（隠匿情報なし。クライアントの handAccelUseDenial 判定に必要＝F15 BS40-064）
    pendingChoice: PendingChoice | null // 相手視点では candidates を空配列・prompt をマスクして配信（viewFor）
    cardPick?: CardPickView // 選択待ちのうち「カードから選ぶ欄」で出すもの。見ているだけの人には、二人に見えているカードのときだけ届く
    events: GameEvent[] // クライアント演出用の一時イベント列（隠匿情報なし。viewForがそのまま渡す）
    trashSummonable?: number[] // 自分のトラッシュのうち、いま召喚できるカードのインデックス（kind:"trashSummonGrant"。F8。本人にだけ返す）
    trashDeployable?: number[] // 自分のトラッシュのうち、いま配置できるネクサスカードのインデックス（kind:"deployFromTrash"。F1012-22。本人にだけ返す）
    rebirthFlash?: { cardId: string; rebirth: RebirthOptionInfo }[] // フラッシュタイミングの《転醒》が使える自分の場のカードと、裏返した後の予告（本人にだけ返す）
    handUseDenials?: Record<string, string> // 自分の手札・手元の使い方ごとの、コア支払い以外の使用不可理由（本人にだけ返す）
    summonConditionRequiresSoulCore?: string[] // 自分の手札のうち、召喚コストに[ソウルコア]を含めることで召喚条件を無視できるカード（BS34-002-1）
    costSpendable?: Record<string, number> // 自分の場の各カードから支払いに使える通常コアの数（コアの下限・[ソウルコア]を除く。coreGate.ts costSpendableOn。#743）
    costRemovalAllowed?: Record<string, number> // 自分の場の各カードから支払いで取り除けるコアの合計（[ソウルコア]込み、コアの下限を除く。coreGate.ts costRemovalAllowedOn。#1279）
    revealedCards?: { pid: PlayerId; cardIds: string[] } // 公開ゾーン（オープンされたカードは両者に見えるためマスクしない）
}

// ---- クライアント → サーバーのアクション ----

 // 降参：相手の勝利としてただちに終了する。手順の外側の操作なので、
    // 自分のターンでなくても、フラッシュ中でも、対象の選択待ち中でも受け付ける
