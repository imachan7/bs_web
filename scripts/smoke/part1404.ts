// smoke パート1404（支払いの画面のコストが、サーバーの計算と同じになる。手札にある間だけのコスト変更。BS30-020）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import { payingStageNeeds } from "../../public/src/ui/paying"
import { setCardDb } from "../../public/src/renderer"
import { setCardLookup } from "../../shared/cardDb"
import { effectiveCost } from "../../shared/cost"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"

const MAXIMUS = "BS30-020" // 獣殻人マキシムス（緑・コスト8。自分の青のスピリットがいる間、手札から召喚するときコスト3）
const BLUE = "BS03-072" // 槍兵のジェフリー（青・コスト1・青シンボル1つ・バニラ）
const pay = { handIndex: 0, assigned: {}, discardHandIndices: [], millPay: 0, shinsokuAssistInstanceIds: [] }

setCardDb([...CARD_DB.values()])
setCardLookup(getCard) // setCardDb が差し替えた共有層の参照を、ほかのパートのために戻す

console.log("=== 前提: カードの機械確認 ===")
assert(getCard(MAXIMUS).name === "獣殻人マキシムス" && getCard(MAXIMUS).cost === 8, "MAXIMUS はコスト8")
assert(getCard(BLUE).name === "槍兵のジェフリー" && getCard(BLUE).symbol.join() === "blue", "BLUE は青シンボル1つ")

for (const blues of [0, 1, 3]) {
    console.log(`=== 青のスピリット${blues}体 ===`)
    const s = createGame(`t1404-${blues}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.hand = [MAXIMUS]
    for (let i = 0; i < blues; i++) s.players.p1.field.spirits.push(createInstance(BLUE, s.turn, 1))
    refreshLevelAsOverrides(s)
    const want = blues === 0 ? 8 : 3 - blues
    const need = payingStageNeeds(viewFor(s, { kind: "player", pid: "p1" }), { ...pay })
    assert(need.cost === want, `手札から：画面のコストは${want}（実際: ${need.cost}）`)
    assert(need.cost === effectiveCost(s, "p1", getCard(MAXIMUS)), "サーバーの計算と同じ")
    s.players.p1.reserve = need.cost + need.place
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "画面の必要数ちょうどで召喚できる")

    s.players.p1.trashCards = [MAXIMUS]
    const trash = payingStageNeeds(viewFor(s, { kind: "player", pid: "p1" }), { ...pay, fromTrash: true })
    assert(trash.cost === effectiveCost(s, "p1", getCard(MAXIMUS), false, [], false, false, false, "trash"), `トラッシュから：手札限定の効果は効かない（${trash.cost}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1404）")
