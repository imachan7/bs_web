// 煌臨元カードを動かす器（N1。docs/design/BS40_UNITS.md §1・KOURIN.md）。
// 「どのカードを（source）・どこへ（dest）」を判別共用体で書き、組み合わせごとに必須の欄を分ける。
// 省略すると意味が変わる欄（pick・count・position）は任意にしない。
// BS41〜43 の「手札/トラッシュ/場/オープンしたカードを、ほかのカードの下に煌臨元カードとして足す」は
// source に from の枝を足して同じ器で書く（dest の kourinOrigin 枝は先に用意した）。
import type { CardPick } from "./cardPick"
import type { Runtime } from "./effectAction"

// 何枚動かすか。exact＝ちょうど／upTo＝N枚まで／all＝すべて／any＝好きなだけ
export type KourinOriginCount =
    | { kind: "exact"; count: number }
    | { kind: "upTo"; count: number }
    | { kind: "all" }
    | { kind: "any" }

// だれの下から。self＝発生源自身／ownAll＝自分の【煌臨中】のスピリットすべて／
// eventTarget＝出来事の対象（破壊される個体など。reviveOnDestroy.cost の SD37-007-2）
export type KourinOriginHost = "self" | "ownAll" | "eventTarget"

export type KourinOriginSource = {
    from: "kourinOrigin"
    host: KourinOriginHost
    pick: CardPick // どれを（名前・色・系統・《煌臨》を持つ等。絞り込みが無ければ {}）
    count: KourinOriginCount
    // 位置。choose＝持ち主が選ぶ／top＝一番上から／bottom＝一番下から（指定があるときだけ top/bottom）
    position: "choose" | "top" | "bottom"
}

export type KourinOriginDest =
    | { to: "trash" } // トラッシュへ破棄
    | { to: "hand" } // 持ち主の手札に戻す
    | { to: "summonFree" } // コストを支払わずに召喚（下から抜けてから場へ出る）
    | { to: "kourinOrigin"; host: "self" | "eventTarget" } // ほかのカードの下に煌臨元カードとして足す（BS41〜43）

export type MoveKourinOriginAction = {
    type: "moveKourinOrigin"
    source: KourinOriginSource
    dest: KourinOriginDest
    asCost?: Runtime<true>
}
