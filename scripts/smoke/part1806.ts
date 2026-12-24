// smoke パート1806（#1784：デッキへ戻す順番の選択を1つの部品にし、順番を1回で送る）
// 種類の違う3か所（公開ゾーン・場のスピリット・手札）で order を1回送ると指定順に入ること、
// 並べ替えでない order は拒否されることを確かめる
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN = "BS01-051" // フライングミラージュ（緑・コスト1）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤ネクサス・コスト3）
const MAGIC = "BS01-133" // ワイルドパワー（緑マジック・コスト2）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RED).name === "ロクケラトプス" && getCard(RED).type === "spirit", "REDはロクケラトプス")
    assert(getCard(GREEN).name === "フライングミラージュ" && getCard(GREEN).type === "spirit", "GREENはフライングミラージュ")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "NEXUSは燃えさかる戦場")
    assert(getCard(MAGIC).name === "ワイルドパワー" && getCard(MAGIC).type === "magic", "MAGICはワイルドパワー")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = []
    s.players.p2.deck = []
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.field.spirits = []
    s.players.p2.field.spirits = []
    s.players.p1.field.nexuses = []
    s.players.p2.field.nexuses = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. 公開ゾーン：order 1回で指定順にデッキの下へ ===")
{
    const s = game("order-reveal")
    s.players.p1.deck = [RED, GREEN, NEXUS]
    resolveAction(s, "p1", null, { type: "reveal", count: 3, pick: { cardType: "magic" }, rest: "deckBottom" })
    assert(s.pendingChoice?.orderPick !== undefined, "順番選択（orderPick）が立つ")
    assert(s.pendingChoice?.orderPick?.keys.join(",") === "0,1,2", "keys は公開ゾーンの位置")
    assert(s.pendingChoice?.orderPick?.cardIds.join(",") === [RED, GREEN, NEXUS].join(","), "cardIds は keys と同じ並び")
    // 並べ替えでない order（重複・不足・余分）は拒否され、選択待ちは残る
    assert(handleAction(s, "p1", { type: "resolveChoice", order: ["0", "0", "1"] }) !== null, "重複した order は拒否")
    assert(handleAction(s, "p1", { type: "resolveChoice", order: ["0", "1"] }) !== null, "不足した order は拒否")
    assert(handleAction(s, "p1", { type: "resolveChoice", order: ["0", "1", "9"] }) !== null, "余分な key の order は拒否")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) !== null, "order 無しは拒否（skippable でない）")
    assert(s.pendingChoice?.orderPick !== undefined, "拒否されても選択待ちは残る")
    // 3枚目→1枚目→2枚目の順で1回に送る
    assert(handleAction(s, "p1", { type: "resolveChoice", order: ["2", "0", "1"] }) === null, "order を1回で送る")
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p1.deck.join(",") === [NEXUS, RED, GREEN].join(","), `指定順でデッキの下に並ぶ（実際=${s.players.p1.deck.join(",")}）`)
    assert(s.revealedCards === undefined, "公開ゾーンが片付く")
}

console.log("=== 2. 場のスピリット：order 1回で指定順にデッキの下へ ===")
{
    const s = game("order-field")
    const a = put(s, "p2", RED, 1)
    const b = put(s, "p2", GREEN, 1)
    const c = put(s, "p2", RED, 1)
    s.players.p2.deck = [MAGIC]
    s.bofuExhaustedThisBattle = [
        { pid: "p2", instanceId: a.instanceId },
        { pid: "p2", instanceId: b.instanceId },
        { pid: "p2", instanceId: c.instanceId },
    ]
    resolveAction(s, "p1", null, { type: "return", to: "deckBottom", all: true, filter: { bofuExhausted: "any" } })
    assert(s.pendingChoice?.orderPick !== undefined, "順番選択（orderPick）が立つ")
    assert(s.pendingChoice?.pid === "p1", "選ぶのは発揮した側（p1）")
    assert(handleAction(s, "p1", { type: "resolveChoice", order: [c.instanceId, a.instanceId] }) !== null, "不足した order は拒否")
    assert(
        handleAction(s, "p1", { type: "resolveChoice", order: [c.instanceId, a.instanceId, b.instanceId] }) === null,
        "order を1回で送る",
    )
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p2.field.spirits.length === 0, "3体とも場から消える")
    assert(
        s.players.p2.deck.join(",") === [MAGIC, RED, RED, GREEN].join(","),
        `指定順（c→a→b）でデッキの下に並ぶ（実際=${s.players.p2.deck.join(",")}）`,
    )
}

console.log("=== 3. 手札：order 1回で指定順にデッキの下へ（選ぶのは戻される側） ===")
{
    const s = game("order-hand")
    s.players.p2.hand = [RED, GREEN, NEXUS]
    s.players.p2.deck = [MAGIC]
    resolveAction(s, "p1", null, { type: "returnFieldAndHandToDeckBottom" })
    assert(s.pendingChoice?.orderPick !== undefined, "手札の順番選択（orderPick）が立つ")
    assert(s.pendingChoice?.pid === "p2", "選ぶのは戻される側（p2）")
    assert(handleAction(s, "p2", { type: "resolveChoice", order: ["1", "1", "0"] }) !== null, "重複した order は拒否")
    assert(handleAction(s, "p2", { type: "resolveChoice", order: ["1", "2", "0"] }) === null, "order を1回で送る")
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p2.hand.length === 0, "手札が全部戻る")
    assert(
        s.players.p2.deck.join(",") === [MAGIC, GREEN, NEXUS, RED].join(","),
        `指定順でデッキの下に並ぶ（実際=${s.players.p2.deck.join(",")}）`,
    )
}

console.log("=== 4. 伏せた相手バースト：中身が届かず、順番に含めてデッキの下へ（BS34-079 includeBurst） ===")
{
    const s = game("order-burst")
    const a = put(s, "p2", RED, 1)
    const b = put(s, "p2", GREEN, 1)
    s.players.p2.deck = [NEXUS]
    s.players.p2.burst = MAGIC
    s.players.p2.burstSet = true
    resolveAction(s, "p1", null, {
        type: "return", to: "deckBottom", all: true,
        filter: { kinds: ["spirit", "ultimate"] }, nexus: "also", includeBurst: true,
    })
    assert(s.pendingChoice?.orderPick !== undefined, "順番選択（orderPick）が立つ")
    const keys = s.pendingChoice!.orderPick!.keys
    const burstKey = keys.find((k) => k.startsWith("__burst__"))
    assert(burstKey !== undefined, "バーストの key が含まれる")
    assert(!s.pendingChoice!.orderPick!.cardIds.includes(MAGIC), "orderPick.cardIds に伏せたバーストのIDが無い")
    assert(s.pendingChoice!.orderPick!.cardIds[keys.indexOf(burstKey!)] === "", "バーストの cardIds は空文字")
    const view = viewFor(s, { kind: "player", pid: "p1" })
    assert(!JSON.stringify(view).includes(MAGIC), "選ぶ人の viewFor にバーストのIDが無い")
    assert(
        handleAction(s, "p1", { type: "resolveChoice", order: [burstKey!, b.instanceId, a.instanceId] }) === null,
        "__burst__ を含む順番を1回で送る",
    )
    assert(s.pendingChoice === null, "選択待ちが解消する")
    assert(s.players.p2.burst === null, "バーストが場から消える")
    assert(
        s.players.p2.deck.join(",") === [NEXUS, MAGIC, GREEN, RED].join(","),
        `指定順（バースト→b→a）でデッキの下に並ぶ（実際=${s.players.p2.deck.join(",")}）`,
    )
}

console.log("=== 5. 表向きに公開されたバースト：IDが出る ===")
{
    const s = game("order-burst-revealed")
    put(s, "p2", RED, 1)
    put(s, "p2", GREEN, 1)
    s.players.p2.burst = MAGIC
    s.players.p2.burstSet = true
    s.players.p2.burstRevealedCardId = MAGIC
    resolveAction(s, "p1", null, {
        type: "return", to: "deckBottom", all: true,
        filter: { kinds: ["spirit", "ultimate"] }, nexus: "also", includeBurst: true,
    })
    assert(s.pendingChoice?.orderPick?.cardIds.includes(MAGIC) === true, "公開済みバーストは cardIds にIDが出る")
}

console.log("すべてのチェックに合格しました 🎉（part1806）")
