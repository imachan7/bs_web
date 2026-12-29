// 煌臨元カードを動かす器（N1。docs/design/BS40_UNITS.md §1・KOURIN.md）。
// 「どのカードを（source）・どこへ（dest）」を判別共用体で書き、組み合わせごとに必須の欄を分ける。
// 省略すると意味が変わる欄（pick・count・position）は任意にしない。
// BS41〜43 の「手札/トラッシュ/場/オープンしたカードを、ほかのカードの下に煌臨元カードとして足す」は
// source に from の枝を足して同じ器で書く（dest の kourinOrigin 枝は先に用意した）。
import type { CardPick } from "./cardPick"
import type { Runtime } from "./effectAction"
import type { EffectPay } from "./effectPay"
import type { Keyword, ResolvedTargetFilter } from "../type"

// 何枚動かすか。exact＝ちょうど／upTo＝N枚まで／all＝すべて／any＝好きなだけ
export type KourinOriginCount =
    | { kind: "exact"; count: number }
    | { kind: "upTo"; count: number }
    | { kind: "all" }
    | { kind: "any" }

// だれの下から。self＝発生源自身／ownAll＝自分の【煌臨中】のスピリットすべて／
// anyField＝お互いの【煌臨中】のスピリット/アルティメットすべて（CB06-068 Q13407）／
// eventTarget＝出来事の対象（破壊される個体など。reviveOnDestroy.cost の SD37-007-2）
export type KourinOriginHost = "self" | "ownAll" | "anyField" | "eventTarget"

// 煌臨元カードとして足す先。self＝発生源自身／eventTarget＝出来事の対象／
// choose＝条件に合う自分のスピリット1体を選ぶ／spread＝1枚ごとに足す先を選ぶ（BS41-X06「好きなように」）
export type KourinAddHost =
    | "self"
    | "eventTarget"
    | { choose: ResolvedTargetFilter }
    | { spread: ResolvedTargetFilter }

export type KourinOriginSource = {
    from: "kourinOrigin"
    host: KourinOriginHost
    pick: CardPick // どれを（名前・色・系統・《煌臨》を持つ等。絞り込みが無ければ {}）
    count: KourinOriginCount
    // 位置。choose＝持ち主が選ぶ／top＝一番上から／bottom＝一番下から（指定があるときだけ top/bottom）
    position: "choose" | "top" | "bottom"
}

// 煌臨元カード以外の取り元（KOURIN.md §7.1）。行き先は dest.to:"kourinOrigin" だけに型で絞る
export type KourinOriginAddSource =
    | { from: "self" } // 場にいる発生源自身（破壊・消滅の待機中でもよい）
    | { from: "eventTarget" } // fieldEvent の対象個体（BS42-RV002-2：指定アタックのバトル終了時にそのスピリットを追加）
    | { from: "field"; kinds: ("spirit" | "nexus")[]; filter: ResolvedTargetFilter; count: KourinOriginCount }
    | { from: ("hand" | "trash")[]; pick: CardPick; count: KourinOriginCount }
    | { from: "revealed"; pick: CardPick; count: KourinOriginCount } // オープンしたカードから（BS41-033）
    | { from: "milled"; pick: CardPick; count: KourinOriginCount } // 直前にデッキから破棄したカードから（SD39-008-2）
    | { from: "deckTop"; fillTo: number } // デッキの上から煌臨元カードが fillTo 枚になるように不足分を追加（途中止め不可。FCB08-25・CB08-X05 Q13645）

export type KourinOriginDest =
    | { to: "trash" } // トラッシュへ破棄
    | { to: "hand" } // 持ち主の手札に戻す
    | { to: "deckBottom"; order: "choose" } // 持ち主のデッキの下に戻す（順番は効果を発揮した側が決める。PX17-05）
    | { to: "tegamoto" } // オープンして手元に置く（SJ17-10）
    | { to: "summonFree"; exhausted: boolean; skipOnSummon: boolean } // コストを支払わずに召喚（下から抜けてから場へ出る）。exhausted＝疲労状態で召喚、skipOnSummon＝『召喚時』効果を発揮させない（どちらも省略で既定にしない。F31-11・BSC31-CP04-2）
    | { to: "summon"; pay: EffectPay; exhausted: boolean; skipOnSummon: boolean } // EffectPay で支払って召喚（S1・BS46-036。pay は必須）
    | { to: "kourinOrigin"; host: KourinAddHost } // ほかのカードの下に煌臨元カードとして足す（BS41〜43）

export type MoveKourinOriginFromOriginAction = {
    type: "moveKourinOrigin"
    source: KourinOriginSource
    dest: KourinOriginDest
    asCost?: Runtime<true>
}

export type MoveKourinOriginAddAction = {
    type: "moveKourinOrigin"
    source: KourinOriginAddSource
    dest: { to: "kourinOrigin"; host: KourinAddHost }
    optional?: true // 「〜追加できる」（from:"self" 等で候補が1体でも追加しない選択を出せる）
    asCost?: Runtime<true>
    keyword?: Runtime<Keyword> // 発揮中のキーワード（【大煌海】など。triggers.ts の wrapKeywordResolution が載せ、asNexusDuringKeyword の判定で読む）
}

export type MoveKourinOriginAction = MoveKourinOriginFromOriginAction | MoveKourinOriginAddAction
