// デッキの上のカードを見る・裏向きのスピリットとして置く、手札のカードを手元に置くアクションの型（effectAction.ts から分けた）
import type { CardPick } from "./cardPick"
import type { Runtime } from "./effectAction"

export type DeckTopTegamotoAction =
    | { type: "placeDeckFaceDownAsSpirit"; max: number; profileCardId: string; coreFrom: "trash"; excludeSoulCore: true; coresPerCard: number } // F5253-41（BS53-CP01）：デッキの上から max 枚までを裏向きでフィールドに置き、トラッシュの[ソウルコア]以外のコアを1枚ごとに coresPerCard 個置くことで profileCardId のスピリットにする（召喚扱いではない Q8469）
    | { type: "placeDeckFaceDownAsSpirit"; max: number; profileCardId: string; coreFrom: "reserve"; minCores: number; requireNoFaceDownSpirit?: true; cantCombine?: true; returnToHandAtEachEndStep?: true; faceDownReturnRules?: true; chosenCores?: Runtime<number>; includeSoulCore?: Runtime<boolean> } // C16A-16（CB16-036・Q14618〜Q14625）：自分の裏向きのスピリットがいないとき、デッキの上から裏向きで置きリザーブのコア minCores 個以上を置くことで profileCardId のスピリットにする（非召喚・合体不可・お互いのエンドステップ手札戻り・裏向き離脱規則）
    | { type: "peekOwnDeckTop"; count: number; takeToHand: number; pick?: CardPick; revealToTake?: true; stage?: Runtime<"take" | "bottom" | "top">; taken?: Runtime<number[]>; bottom?: Runtime<number[]>} // 自分のデッキ上を自分だけが見て、takeToHand 枚を手札に加え（0＝加えない。pick 指定時は条件一致カードのみ、revealToTake:true は相手に見せることで手札に加える・見せずに戻すことも選べる：C16A-1 CB16-001 Q14544）、残りを下／上へ振り分ける（BS33-064。Q22701。位置だけ運ぶ）
    | { type: "toTegamoto"; count: number | "any"; upTo?: number; pick?: CardPick; open?: true; placed?: Runtime<string[]>; awaitingSkip?: Runtime<true>; anyMax?: Runtime<number>} // count:"any"＝好きなだけ（0枚も可）。open＝オープンして相手に提示（Q22703）。手元のカードは置いた効果を問わず手札と同様に使える（2026-11-29 ユーザー）。lastMoved に書く。placed／awaitingSkip／anyMax は内部用（anyMax は pay が後半を解決しきれる数として渡す上限）
    | { type: "toTegamoto"; side: "opponent"; count: number; random: true } // F46-11（BS46-033）：相手の手札を内容を見ないでランダムに相手の手元に置き、置いたカードを recordMoved へ残す（手札耐性を通す）
    | { type: "toTegamoto"; side: "opponent" | "both"; count: "all"; open: true } // C13B-17（CB13-X06 ダブルオーライザー）・C16B-19（CB16-XX01）：相手（またはお互い）の手札すべてをオープンして持ち主の手元に置く（手札耐性があるカードは手札に残る）
