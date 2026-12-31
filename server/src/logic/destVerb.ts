// 「何をするか」の言葉。選んだカードの行き先から作る（案内の文に1枚ずつ書かない）。行き先を足したら、ここに書くまで型検査が通らない
import type { MoveCardsAction } from "../type"
import type { MoveKourinOriginFromOriginAction } from "../types/kourinOrigin"

type Dest = MoveCardsAction["dest"] | MoveKourinOriginFromOriginAction["dest"]["to"]

const VERBS: Record<Dest, string> = {
    hand: "手札に戻す",
    deckTop: "デッキの上に戻す",
    deckBottom: "デッキの下に戻す",
    deckTopOrBottom: "デッキの上か下に戻す",
    placeNexus: "配置する",
    summon: "召喚する",
    summonFree: "召喚する",
    summonOrPlace: "召喚／配置する",
    cast: "使用する",
    trash: "破棄する",
    tegamoto: "手元に置く",
    tegamotoFaceDown: "裏向きで手元に置く",
    exMark: "EXシンボルとして扱う",
    fieldMagic: "フィールドに置く",
    kimeraCards: "フィールドに置く",
    excluded: "除外する",
    activateBurst: "発動する",
    kourinOrigin: "下に足す",
}

export function destVerb(dest: Dest, from?: string): string {
    // オープン中・デッキの中からは「戻す」ではない
    return dest === "hand" && (from === "revealed" || from === "deck") ? "手札に加える" : VERBS[dest]
}
