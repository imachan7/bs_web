// bs_web_standard（26系カード）から持ち込んだ語彙。旧カードは使わない。
// カードに書ける語彙なので EffectAction の union にそのまま入れる（Runtime の印は付けない）。
// validate-cards はこのファイルから種別名を読むので、入れ子で type: "…" と書かないこと
// （書くとその名前も standard 版のものとして読まれる）。

import type { Color, EffectCounter, FamilyFilter, Keyword, LevelDef, TargetFilter } from "../type"
import type { PickedTargets } from "./effectAction"
import type { Pierce } from "../../../shared/rules/pierce"

export type StandardOnlyAction =
 | { type: "spawnToken"; token: string; count: number; upTo?: true } // 召喚ではない（actions/token.ts）。upTo＝「N体まで」
 | { type: "exhaustOwnNexuses"; started?: true } // 自分の回復状態のネクサスを好きなだけ（0個も可）疲労させる。実際に疲労させた数を recordTargets に残す（counter lastTargetCount で数える）。疲労状態のネクサスは候補に出さない。started は内部専用（選び直しの再入で記録を消さない印）
 | { type: "nexusAsSpiritThisStep"; target?: "self"; filter?: TargetFilter; upTo?: true; placeCores?: true; until?: "battle"; levels: LevelDef[]; chosenId?: string } // ネクサス1つ（target:"self"＝自身、省略時は filter に合う1つ）を、このステップの終わりまでスピリットとして扱う（ネクサスの効果は発揮されない）。cost・系統はネクサスカードのまま、Lv表は levels。placeCores＝先に自分のリザーブのコア1個以上をそれに置く（数は使う人が選ぶ。非対話は1個。「フィールドから」は未対応）。同じインスタンスのまま field.nexuses→field.spirits へ移し、ステップの終わりに PhaseManager.endStepScoped が戻す（コア・疲労はそのまま）。upTo＝選ばずに終えられる（対話時は候補が1つでも聞く）。until:"battle"＝戻すのがバトルの終わり（バトル外ならステップの終わり）。chosenId は内部専用
 | { type: "openAwakenMode" } // 【Re覚醒】覚醒モードを開く印。サーバー側は no-op で、覚醒そのものはクライアントが GameAction "awaken" を送る（2026-10-08ユーザー確認）
 | { type: "bpBuffAll"; familyFilter?: FamilyFilter; teamFilter?: string; amount: number } // familyFilter省略時は系統を問わない。配列＝OR
 | { type: "returnOwnNexusToDeckBottom"; filter?: TargetFilter } // 自分のネクサス1つ（filter に合うもの）を持ち主のデッキの下に戻す（破壊ではない。コスト用。選ぶのは持ち主）
 | ({ type: "heavyExhaust"; pierce: Pierce | null; choosing?: true; chosenIds?: string[]; picked?: PickedTargets; filter?: TargetFilter; all?: true; anySide?: true; count?: number; countCounter?: EffectCounter; upTo?: true; escalate?: true; chooserIsTarget?: true; chosenByPlayer?: true; kyokaSettled?: true; started?: true } & ({ alsoGrandwalkers?: never; lockUntil?: never; alsoNexuses?: never; allowAlreadyHeavyExhausted?: never; lockEffects?: never } | { alsoGrandwalkers: true; all?: never; escalate?: never; chooserIsTarget?: never; lockUntil?: never; alsoNexuses?: never; allowAlreadyHeavyExhausted?: never; lockEffects?: never } | { lockUntil: "nextOpponentEndStep"; alsoNexuses: boolean; allowAlreadyHeavyExhausted: boolean; lockEffects: ("cantRefresh" | "effectsDisabled")[]; all?: never; escalate?: never; chooserIsTarget?: never; alsoGrandwalkers?: never })) // 相手のスピリットを重疲労させる。alsoGrandwalkers＝filter に合うスピリット/アルティメットと相手の創界神ネクサス（filter は掛けない）を合わせて count 個（BS50-033）。all＝条件に合う相手のスピリットすべて（範囲効果）。anySide＝自分・相手の両陣営を対象にする（C17A-8・CB17-043、後続の lastTargetCount には重疲労した相手スピリット数だけを残す）。chooserIsTarget＝相手が自分のスピリットから選ぶ（非対話は実効BP最小）。既に重疲労の個体は候補外。escalate＝回復状態なら疲労、疲労状態なら重疲労。count 既定1・upTo＝0〜count。chosenByPlayer は内部フラグ。pierce＝耐性の貫通（S1。LM18-G07・FP18-5。対象にならない／付け替えは防げる）、通常は null。kyokaSettled は内部用（【強化】の体数加算の判断済み。keywords/kyoka.ts）
| { type: "refreshOwnNexus"; colors?: Color[]; upTo?: true; chosenByPlayer?: true } // 自分のネクサス1つを回復させる。colors 指定時はその色を持つネクサスのみ。upTo＝指定そのものが任意（対話時は選ばずに終えられる）。chosenByPlayer は内部フラグ
 | { type: "grantKeywordThisTurn"; keyword: Keyword; filter?: TargetFilter } // 候補0体なら不発、対話時2体以上は選択
 | { type: "levelAsSelfThisBattle"; level: number } // 発生源個体（self）をこのバトルの間 level として扱う（timedLevel への書き込み。BPもそのレベルの表になる。26系【レベルアップ】）
 | { type: "fireSoryoSelf" } // このスピリット自身の【操霊】（keyword:"soryo" の召喚時効果）の中身をそのまま発揮する（26RBS02-023。レベルが合うものだけ）
