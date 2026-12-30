// smoke パート2311（#2555：BS43-X04 フェンリグのSバーストが相手の裏向きの手元を指定・枚数・デッキ下戻しに入れる。Q650・Q7044・Q7046）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    resolveAction,
    summary,
} from "./helpers"
import type { CardInstance, GameState } from "./helpers"
import { viewFor } from "../../server/src/logic/GameState"

const X04 = "BS43-X04" // 闇輝石六将 機械獣神フェンリグ（白・コスト6・Sバースト）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
const MAJIRO = "BS43-040" // シールドマジロ（白・コスト4・機獣）
const VOLCANO = "BS43-084" // 凍れる火山（白ネクサス）
const SEA_ICE = "BS40-072" // 凍りついた海原（白ネクサス）
const WHITE_BRAVE = "BS42-075" // 煌龍銃剣ガンズ・バルムンク-ガンモード-（白ブレイヴ・コスト6）
const VOUDAN = "BS40-X04" // 槍煌神機ヴォーダン（白）
const SHIELD_KONG = "BS43-038" // 機械戦隊シールドコング（白・機獣）
const X03 = "BS43-X03" // 忍煌龍ジークフリード・児雷也（緑）

function mk(cardId: string, cores = 1): CardInstance {
    return createInstance(cardId, 1, cores)
}

function setupBurstGame(interactive: boolean): GameState {
    const s = createGame("g1", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 10 }, p2: { [VANILLA]: 10 } })
    s.interactiveTargets = interactive
    s.phase = "main"
    s.turnPlayer = "p2"
    s.players.p1.burst = X04
    s.players.p1.reserve = 6
    s.players.p2.reserve = 10
    s.players.p2.hand = []
    s.players.p2.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    return s
}

// 相手が1枚引いて手札6枚になり、Sバーストを実際に発動して「残す4枚」の指定待ちまで進める
function activateBurstToKeepPick(s: GameState): void {
    resolveAction(s, "p2", null, { type: "draw", count: 1 })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "Sバースト発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "Sバースト発動")
    assert(s.pendingChoice !== null && s.pendingChoice.prompt.includes("置くコアの数"), "召喚のコア数選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "コア1個で召喚")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === X04), "フェンリグ召喚")
    assert(s.pendingChoice !== null && s.pendingChoice.keepZonePick !== undefined, "残すカードの指定待ち")
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X04).name === "闇輝石六将 機械獣神フェンリグ", "フェンリグ名前一致")
    assert(getCard(VOUDAN).name === "槍煌神機ヴォーダン", "ヴォーダン名前一致")
    assert(getCard(SHIELD_KONG).name === "機械戦隊シールドコング", "シールドコング名前一致")
    assert(getCard(X03).name === "忍煌龍ジークフリード・児雷也", "児雷也名前一致")
}

console.log("=== 1. 裏向きを指定して残す／指定しなかった裏向きがデッキの下に戻る＋指定段階で中身が見えない ===")
{
    const s = setupBurstGame(true)
    const sp = mk(MAJIRO, 1)
    s.players.p2.field.spirits.push(sp)
    s.players.p2.hand = [VANILLA, MAJIRO, VOLCANO, SEA_ICE, WHITE_BRAVE] // 1枚引いて6枚
    s.players.p2.tegamoto = [VOLCANO]
    s.players.p2.tegamotoFaceDown = [VOUDAN, SHIELD_KONG]

    activateBurstToKeepPick(s)
    assert(s.pendingChoice!.keepZonePick!.tegamotoFaceDownIndices?.length === 2, "裏向きの手元2枚が指定候補に入る")

    // Q7046：指定する段階では裏向きの手元の中身が選ぶ側にも見えない
    const p1View = viewFor(s, { kind: "player", pid: "p1" })
    const viewJson = JSON.stringify({ pendingChoice: p1View.pendingChoice, cardPick: p1View.cardPick })
    assert(!viewJson.includes(VOUDAN) && !viewJson.includes(SHIELD_KONG), "指定段階で裏向きの手元の中身が漏れていない")
    const faceDownCards = (p1View.cardPick?.cards ?? []).filter((c) => c.key.startsWith("tegamotoFaceDown:"))
    assert(faceDownCards.length === 2 && faceDownCards.every((c) => c.cardId === null && c.zone === "oppTegamotoFaceDownHidden"), "裏向きの手元は裏面で並ぶ")

    // 残す4枚：フィールドのスピリット・表向きの手元・裏向きの手元1枚・手札1枚
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "スピリット指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "tegamoto:0" }) === null, "表向きの手元指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "tegamotoFaceDown:0" }) === null, "裏向きの手元指定")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "hand:0" }) === null, "手札指定")

    // 残り（手札5枚＋裏向き1枚）の順番選択。Q7044：この段階では裏向きの中身が見える
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "順番選択待ち")
    const orderKeys = s.pendingChoice!.orderPick!.keys
    assert(orderKeys.includes("tegamotoFaceDown:1"), "指定しなかった裏向きが戻す候補に入る")
    assert(s.pendingChoice!.orderPick!.cardIds[orderKeys.indexOf("tegamotoFaceDown:1")] === SHIELD_KONG, "順番段階では裏向きの中身が見える")
    const chosen = ["tegamotoFaceDown:1", ...orderKeys.filter((k) => k !== "tegamotoFaceDown:1")]
    assert(handleAction(s, "p1", { type: "resolveChoice", order: chosen }) === null, "順番決定")
    assert(s.pendingChoice === null, "解決完了")
    assert(s.players.p2.tegamotoFaceDown.length === 1 && s.players.p2.tegamotoFaceDown[0] === VOUDAN, "指定した裏向きが手元に残った")
    assert(s.players.p2.tegamoto.length === 1 && s.players.p2.tegamoto[0] === VOLCANO, "表向きの手元が残った")
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === VANILLA, "指定した手札が残った")
    assert(s.players.p2.field.spirits.some((i) => i.instanceId === sp.instanceId), "スピリットが残った")
    const deck = s.players.p2.deck
    assert(deck[deck.length - 6] === SHIELD_KONG, "指定しなかった裏向きが選んだ順でデッキの下に戻った")
}

console.log("=== 2. 表向き・裏向き・手札・フィールド混在の並び順がそのまま効く ===")
{
    const s = setupBurstGame(true)
    const sp = mk(MAJIRO, 1)
    s.players.p2.field.spirits.push(sp)
    s.players.p2.hand = [VANILLA, VOLCANO, SEA_ICE, WHITE_BRAVE, X03] // 1枚引いて6枚（末尾はVANILLA）
    s.players.p2.tegamoto = [SHIELD_KONG]
    s.players.p2.tegamotoFaceDown = [VOUDAN]

    activateBurstToKeepPick(s)
    for (const key of ["hand:0", "hand:1", "hand:2", "hand:3"]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: key }) === null, `${key} 指定`)
    }
    assert(s.pendingChoice !== null && s.pendingChoice.orderPick !== undefined, "順番選択待ち")
    const keys = s.pendingChoice!.orderPick!.keys
    assert(keys.length === 5, `戻す5枚が並ぶ（実際=${keys.join(",")}）`)
    const chosen = [`field:${sp.instanceId}`, "tegamotoFaceDown:0", "tegamoto:0", "hand:5", "hand:4"]
    assert(chosen.every((k) => keys.includes(k)), "選んだ順のキーが候補にある")
    assert(handleAction(s, "p1", { type: "resolveChoice", order: chosen }) === null, "順番決定")
    assert(s.pendingChoice === null, "解決完了")
    assert(s.players.p2.tegamotoFaceDown.length === 0 && s.players.p2.tegamoto.length === 0, "手元は表も裏も戻った")
    assert(s.players.p2.field.spirits.length === 0, "スピリットも戻った")
    const tail = s.players.p2.deck.slice(-5)
    assert(JSON.stringify(tail) === JSON.stringify([MAJIRO, VOUDAN, SHIELD_KONG, VANILLA, X03]), `混在の並び順どおりデッキの下に並んだ（実際=${tail.join(",")}）`)
}

console.log("=== 3. 裏向きを足すと5枚になる場面で指定を聞く／非対話の自動指定にも入る ===")
{
    // 手札2＋表向きの手元1＋スピリット1＝4枚に裏向き1枚を足して5枚。4枚以下とみなして全部残ってはいけない
    const s = setupBurstGame(true)
    const sp = mk(MAJIRO, 1)
    s.players.p2.field.spirits.push(sp)
    s.players.p2.hand = [VANILLA, VOLCANO]
    s.players.p2.tegamoto = [SEA_ICE]
    s.players.p2.tegamotoFaceDown = [VOUDAN]
    resolveAction(s, "p1", null, { type: "keepAndReturnRest", side: "opponent", keep: 4, zones: ["hand", "tegamoto", "field"], to: "deckBottom" }, undefined, ["white"], "spirit", undefined, undefined, X04)
    assert(s.pendingChoice !== null && s.pendingChoice.keepZonePick !== undefined, "5枚なので指定を聞く")
    assert(s.pendingChoice!.prompt.includes("あと 4 枚"), `プロンプト確認: ${s.pendingChoice!.prompt}`)
    for (const key of ["hand:0", "hand:1", "tegamoto:0"]) {
        assert(handleAction(s, "p1", { type: "resolveChoice", option: key }) === null, `${key} 指定`)
    }
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: sp.instanceId }) === null, "スピリット指定")
    assert(s.pendingChoice === null, "解決完了")
    assert(s.players.p2.tegamotoFaceDown.length === 0, "指定しなかった裏向きが戻った")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VOUDAN, "裏向きがデッキの一番下へ")
}
{
    // 非対話：フィールド→表向きの手元→裏向きの手元→手札 の順で自動指定する
    const s = setupBurstGame(false)
    const sp = mk(MAJIRO, 1)
    s.players.p2.field.spirits.push(sp)
    s.players.p2.hand = [VANILLA, VOLCANO, SEA_ICE]
    s.players.p2.tegamoto = [WHITE_BRAVE]
    s.players.p2.tegamotoFaceDown = [VOUDAN]
    resolveAction(s, "p1", null, { type: "keepAndReturnRest", side: "opponent", keep: 4, zones: ["hand", "tegamoto", "field"], to: "deckBottom" }, undefined, ["white"], "spirit", undefined, undefined, X04)
    assert(s.players.p2.tegamotoFaceDown.length === 1 && s.players.p2.tegamotoFaceDown[0] === VOUDAN, "非対話でも裏向きが残す側に自動指定された")
    assert(s.players.p2.hand.length === 1 && s.players.p2.hand[0] === VANILLA, "手札は先頭1枚だけ残った")
    const tail = s.players.p2.deck.slice(-2)
    assert(JSON.stringify(tail) === JSON.stringify([VOLCANO, SEA_ICE]), "残りの手札がデッキの下へ")
}

summary()
