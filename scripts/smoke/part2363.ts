// smoke パート2363（#2599：「シンボルは◯としても扱う」はシンボルだけを足し、カードの色は足さない。Q18137）
// 候補のスピリットは印刷色にその色を含むものばかりで、色が足されたかどうかは盤面では見分けられない。
// そのためスピリットは「シンボルの色で数えられること」とデータの symbolOnly を、
// 創界神ネクサスは他色の創界神へ付与される場面（BS46-X09 → BS46-X11）で色が足されないことを見る
import { assert, createGame, getCard, putOnField, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { instColors, instHasColor } from "../../shared/rules/level"
import { countSymbols, instanceSymbolUnits, ownSymbolColorCount } from "../../shared/rules/symbols"

const HYDRA = "BS49-067" // カイエンハイドラ（青/赤・シンボル青、シンボルは赤としても扱う）
const ZEUS = "BS46-X09" // 創界神ゼウス（赤・オリン、オリン創界神すべてのシンボルは赤としても扱う）
const ATHENA = "BS46-X11" // 創界神アテナ（白・オリン、シンボルは白としても扱う）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(HYDRA).name === "カイエンハイドラ" && getCard(HYDRA).type === "spirit", "HYDRAはカイエンハイドラ")
    assert(getCard(ZEUS).name === "創界神ゼウス" && getCard(ATHENA).name === "創界神アテナ", "ZEUS/ATHENAは創界神")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    const hydraEntry = getCard(HYDRA).effects.find((e) => e.id === "BS49-067-e2")
    assert(hydraEntry?.kind === "colorAs" && hydraEntry.symbolOnly === true, "BS49-067-e2 は symbolOnly:true")
    const zeusEntry = getCard(ZEUS).effects.find((e) => e.id === "BS46-X09-e1")
    assert(zeusEntry?.kind === "colorAs" && zeusEntry.symbolOnly === true, "BS46-X09-e1 は symbolOnly:true")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. スピリット: シンボルは赤としても数え、色は印刷色のまま ===")
{
    const s = game("spirit")
    const hydra = putOnField(s, "p1", HYDRA, 1)
    assert(countSymbols(s.players.p1, ["red"]) === 1, "赤のシンボルとして数えられる（軽減・連鎖の入口）")
    assert(countSymbols(s.players.p1, ["blue"]) === 1, "元の青のシンボルとしても数えられる")
    assert(instanceSymbolUnits(hydra).length === 1, "シンボルの数は1つのまま増えない")
    assert(JSON.stringify(instColors(hydra)) === JSON.stringify(["blue", "red"]), "カードの色は印刷色（青/赤）のまま")
    assert(hydra.symbolColorsAsContinuous?.includes("red") === true, "付与はシンボル側の枠に入っている")
    assert(hydra.colorsAsContinuous === undefined, "色側の枠には入っていない")
}

console.log("=== 2. 創界神ネクサス: 他色の創界神のシンボルは赤としても数えるが、カードは赤にならない ===")
{
    const s = game("grandwalker")
    putOnField(s, "p1", ZEUS, 1)
    const athena = putOnField(s, "p1", ATHENA, 1)
    assert(countSymbols(s.players.p1, ["red"]) === 2, "ゼウスとアテナの両方が赤のシンボルとして数えられる")
    assert(countSymbols(s.players.p1, ["white"]) === 1, "アテナは白のシンボルとしても数えられる")
    assert(ownSymbolColorCount(s.players.p1) === 2, "シンボルの色は赤と白の2色として数えられる")
    assert(instHasColor(athena, "white") && !instHasColor(athena, "red"), "アテナのカードの色は白のままで赤にならない")
    assert(JSON.stringify(instColors(athena)) === JSON.stringify(["white"]), "アテナの色一覧は白だけ")
}

console.log("=== 3. ゼウスがいなければアテナのシンボルは赤として数えない ===")
{
    const s = game("no-zeus")
    const athena = putOnField(s, "p1", ATHENA, 1)
    assert(countSymbols(s.players.p1, ["red"]) === 0, "赤のシンボルは無い")
    assert(countSymbols(s.players.p1, ["white"]) === 1, "白のシンボルはある")
    assert(!instHasColor(athena, "red"), "アテナは赤のカードではない")
}

console.log("すべてのチェックに合格しました 🎉（part2363）")
