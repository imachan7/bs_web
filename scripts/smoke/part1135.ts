// smoke パート1135（手元のカードはどの効果で置いても手札と同様に使える。2026-11-29 ユーザー）
import { assert, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const PIXIS = "SD27-001" // ピクシスリザード（Lv2・Lv3：手札にある/手元に置いてある光導のスピリットカードすべてをコスト5にする）
const SAGIT = "BS13-X01" // 光龍騎神サジット・アポロドラゴン（赤・光導・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(PIXIS).name === "ピクシスリザード", "PIXIS はピクシスリザード")
assert(getCard(SAGIT).name === "光龍騎神サジット・アポロドラゴン" && getCard(SAGIT).cost === 8 && getCard(SAGIT).family.includes("光導"), "SAGIT はコスト8の光導")
assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLA はコスト1のバニラ")

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = []
    return s
}

console.log("=== 効果の使用権が無くても、手元のスピリットを召喚できる ===")
{
    const s = game("tegamoto-vanilla")
    s.players.p1.tegamoto = [VANILLA]
    s.players.p1.reserve = 5
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(err === null, `手元のバニラを召喚できる（${err}）`)
    assert(s.players.p1.tegamoto.length === 0, "手元から無くなる")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === VANILLA), "場に出る")
}

console.log("=== ピクシスリザード Lv2 でコスト5になった手元の光導のスピリットを召喚できる ===")
{
    const s = game("tegamoto-pixis")
    s.players.p1.field.spirits.push(createInstance(PIXIS, s.turn, 2))
    s.players.p1.tegamoto = [SAGIT]
    // コスト5（軽減は赤のシンボル1つぶん）＋Lv1 のコア1個。コスト8のままなら足りない
    s.players.p1.reserve = 6
    const before = s.players.p1.reserve
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(err === null, `コスト5で召喚できる（${err}）`)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === SAGIT), "場に出る")
    assert(before - s.players.p1.reserve <= 6, `払ったのはコスト5以下＋置くコア（${before - s.players.p1.reserve}個）`)
}

console.log("=== ピクシスリザードがいなければ、同じリザーブではコスト8を払えない ===")
{
    const s = game("tegamoto-no-pixis")
    s.players.p1.field.spirits.push(createInstance(VANILLA, s.turn, 0))
    s.players.p1.tegamoto = [SAGIT]
    s.players.p1.reserve = 6
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true })
    assert(err !== null, "コスト8は払えない")
    assert(s.players.p1.tegamoto.includes(SAGIT), "手元に残る")
}

console.log("すべてのチェックに合格しました 🎉（part1135）")
