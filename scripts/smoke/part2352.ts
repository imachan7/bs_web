// smoke パート2352（CB09-064 仮面ライダーオーズ スーパータトバ コンボ：e1 フラッシュ《煌臨》・e2 対象になるとき手札から《煌臨》して効果を受けない。REST_PARTS_gw17.md・CB09_QA.md Q13773〜Q13780）
import {
    assert,
    createGame,
    effectiveBp,
    getCard,
    handleAction,
    putOnField,
    resolveAction,
    runTurnStart,
    viewFor,
} from "./helpers"
import type { GameState } from "./helpers"

const SUPER_TATOBA = "CB09-064" // 仮面ライダーオーズ スーパータトバ コンボ（青・コスト9）
const BURAKAWANI = "CB09-062" // 仮面ライダーオーズ ブラカワニ コンボ（青・コスト6・BP6000）
const TATOBA_COST3 = "CB08-057" // 仮面ライダーオーズ タトバ コンボ ［2］（青・コスト3・BP2000）
const NON_OOO_COST5 = "BS01-070" // 月甲モノケイロス（緑・コスト5）
const RYUKIOS = "BS45-X01" // 龍星の射手リュキオース（【龍射撃】BP20000以下破壊・一切の効果で防げない）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SUPER_TATOBA).name === "仮面ライダーオーズ スーパータトバ コンボ" && getCard(SUPER_TATOBA).type === "spirit", "CB09-064確認")
    assert(getCard(BURAKAWANI).name === "仮面ライダーオーズ ブラカワニ コンボ" && getCard(BURAKAWANI).cost === 6, "CB09-062確認")
    assert(getCard(TATOBA_COST3).deckName === "仮面ライダーオーズ タトバ コンボ ［2］" && getCard(TATOBA_COST3).cost === 3, "CB08-057確認")
    assert(getCard(NON_OOO_COST5).name === "月甲モノケイロス" && getCard(NON_OOO_COST5).cost === 5, "BS01-070確認")
    assert(getCard(RYUKIOS).name === "龍星の射手リュキオース" && getCard(RYUKIOS).type === "spirit", "BS45-X01確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

console.log("=== 0. e1: 通常フラッシュ《煌臨：「オーズ」＆コスト5以上》 ===")
{
    const s = game("e1-normal-kourin")
    const ooo = putOnField(s, "p1", BURAKAWANI, 2)
    s.players.p1.hand = [SUPER_TATOBA]
    s.players.p1.soulCore = { zone: "reserve" }
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: ooo.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手フラッシュパス")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: ooo.instanceId }) === null, "e1 通常《煌臨》成功")
    assert(ooo.cardId === SUPER_TATOBA, "スーパータトバに重ねた")
    const soulZone = (s.players.p1.soulCore as { zone: string } | null)?.zone
    assert(soulZone === "trash", "通常《煌臨》はソウルコアをトラッシュに置く")
}

console.log("=== 1. 対話あり: 対象になったとき手札から重ねて効果を受けない＆手札は相手に見せない ===")
{
    const s = game("interactive-negate", true)
    const ooo = putOnField(s, "p1", BURAKAWANI, 2)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SUPER_TATOBA]
    s.players.p1.soulCore = { zone: "reserve" }
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, ooo.instanceId, ["red"], "spirit")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "守る側（p1）に確認が出る")
    assert(
        Boolean(s.pendingChoice!.options?.includes("煌臨する") && s.pendingChoice!.options?.includes("効果を受ける")),
        "選択肢に煌臨する/効果を受ける",
    )
    // 相手側（p2）のビューには手札が見えず、相手待ち表示になる
    const oppView = viewFor(s, { kind: "player", pid: "p2" })
    assert(oppView.pendingChoice?.pid === "p1" && !oppView.pendingChoice.prompt?.includes("スーパータトバ"), "相手側には待機中表示のみで手札を見せない")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "煌臨する" }) === null, "煌臨するを選択")
    assert(s.pendingChoice === null, "選択完了")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === ooo.instanceId && sp.cardId === SUPER_TATOBA), "重ねて場に残る（破壊されない）")
    assert(ooo.kourinOrigins?.[0] === BURAKAWANI, "ブラカワニが煌臨元にある")
    assert(s.players.p1.soulCore?.zone === "reserve", "treatAsPlaced：ソウルコアは動かさない")
    assert(s.players.p1.hand.length === 0, "手札から消費された")
}

console.log("=== 2. Q13773: 条件（カード名・コスト）を満たさなければ聞かれない ===")
{
    // カード名「オーズ」だがコスト3（コスト5未満）
    const s1 = game("q13773-low-cost", true)
    const lowCostOoo = putOnField(s1, "p1", TATOBA_COST3, 1)
    const oppSrc1 = putOnField(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = [SUPER_TATOBA]
    resolveAction(s1, "p2", oppSrc1, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, lowCostOoo.instanceId, ["red"], "spirit")
    assert(s1.pendingChoice === null, "コスト3のオーズには聞かれない")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.instanceId === lowCostOoo.instanceId), "そのまま破壊される")

    // コスト5以上だがカード名に「オーズ」を含まない
    const s2 = game("q13773-non-ooo", true)
    const nonOoo = putOnField(s2, "p1", NON_OOO_COST5, 1)
    const oppSrc2 = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [SUPER_TATOBA]
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, nonOoo.instanceId, ["red"], "spirit")
    assert(s2.pendingChoice === null, "オーズ以外のコスト5以上には聞かれない")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === nonOoo.instanceId), "そのまま破壊される")
}

console.log("=== 3. Q13774: [ソウルコア]がトラッシュにあってもできる ===")
{
    const s = game("q13774-soul-in-trash", true)
    const ooo = putOnField(s, "p1", BURAKAWANI, 2)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SUPER_TATOBA]
    s.players.p1.soulCore = { zone: "trash" }
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, ooo.instanceId, ["red"], "spirit")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "ソウルコアがトラッシュにあっても確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "煌臨する" }) === null, "煌臨するを選択")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === ooo.instanceId && sp.cardId === SUPER_TATOBA), "重ねて破壊を防いだ")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュのまま")
}

console.log("=== 4. 断れば効果を受ける ===")
{
    const s = game("decline-negate", true)
    const ooo = putOnField(s, "p1", BURAKAWANI, 2)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SUPER_TATOBA]
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, ooo.instanceId, ["red"], "spirit")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "効果を受ける" }) === null, "効果を受けるを選択")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ooo.instanceId), "断ったので破壊される")
    assert(s.players.p1.hand.includes(SUPER_TATOBA), "手札に残っている")
}

console.log("=== 5. Q13775: 3体同時の対象に手札3枚あれば1枚ずつ順に3枚使える ===")
{
    const s = game("q13775-three-targets", true)
    const o1 = putOnField(s, "p1", BURAKAWANI, 2)
    const o2 = putOnField(s, "p1", BURAKAWANI, 2)
    const o3 = putOnField(s, "p1", BURAKAWANI, 2)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SUPER_TATOBA, SUPER_TATOBA, SUPER_TATOBA]
    s.players.p1.soulCore = { zone: "trash" }
    resolveAction(s, "p2", oppSrc, { type: "destroy", all: true, filter: { maxBp: 10000 } }, undefined, ["red"], "spirit")
    for (let i = 1; i <= 3; i++) {
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", `${i}体目の確認が出る`)
        assert(handleAction(s, "p1", { type: "resolveChoice", option: "煌臨する" }) === null, `${i}体目で煌臨する`)
    }
    assert(s.pendingChoice === null, "3体すべて解決完了")
    assert(s.players.p1.field.spirits.length === 3, "3体すべて場に残る")
    assert(s.players.p1.field.spirits.every((sp) => sp.cardId === SUPER_TATOBA), "3体すべてスーパータトバになっている")
    assert(s.players.p1.hand.length === 0, "手札3枚すべて使用")
    void o1; void o2; void o3
}

console.log("=== 6. Q13776: 後のタイミングの指定は別に聞かれる ===")
{
    const s = game("q13776-two-timings", true)
    const ooo = putOnField(s, "p1", BURAKAWANI, 2)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    // 1回目でスーパータトバ（カード名に「オーズ」＆コスト9）に重ね、2回目の指定で2枚目も聞かれることを確認
    s.players.p1.hand = [SUPER_TATOBA, SUPER_TATOBA]
    resolveAction(
        s,
        "p2",
        oppSrc,
        {
            type: "sequence",
            actions: [
                { type: "destroy", count: 1, filter: { maxBp: 10000 } },
                { type: "destroy", count: 1, filter: { maxBp: 20000 } },
            ],
        },
        ooo.instanceId,
        ["red"],
        "spirit",
    )
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "1回目の指定で確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "煌臨する" }) === null, "1回目は煌臨して防ぐ")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "2回目の別タイミングの指定で再度確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "効果を受ける" }) === null, "2回目は断る")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ooo.instanceId), "2回目の指定は1回目で防いだ範囲外なので破壊される")
}

console.log("=== 7. Q13777・Q13778: 「このターンの間」のBP-効果を受けない／すでに発揮している効果には聞かれない ===")
{
    const s = game("q13777-bp-minus-turn", true)
    const o1 = putOnField(s, "p1", BURAKAWANI, 2)
    const o2 = putOnField(s, "p1", BURAKAWANI, 2)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SUPER_TATOBA]
    resolveAction(s, "p2", oppSrc, { type: "bpMinus", all: true, amount: 2000 }, undefined, ["yellow"], "magic")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "1体目の確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "煌臨する" }) === null, "o1に煌臨する")
    assert(s.pendingChoice === null, "手札が尽きたのでo2は聞かれず解決")
    assert(o1.cardId === SUPER_TATOBA, "o1はスーパータトバ")
    // スーパータトバLv1（コア2）のBPは9000のまま（-2000を受けない）、o2は6000→4000
    assert(effectiveBp(s, "p1", o1) === 9000, `o1はこのターンの間BP-2000を受けない (got ${effectiveBp(s, "p1", o1)})`)
    assert(effectiveBp(s, "p1", o2) === 4000, `o2はBP-2000を受ける (got ${effectiveBp(s, "p1", o2)})`)

    // Q13778: すでに発揮している効果（alreadyActivated: true）では聞かれない
    const s2 = game("q13778-already-activated", true)
    const o3 = putOnField(s2, "p1", BURAKAWANI, 2)
    const oppSrc2 = putOnField(s2, "p2", VANILLA, 1)
    s2.players.p1.hand = [SUPER_TATOBA]
    s2.resumeAlreadyActivated = true
    resolveAction(s2, "p2", oppSrc2, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, o3.instanceId, ["red"], "spirit")
    assert(s2.pendingChoice === null, "すでに発揮している効果では聞かれない")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.instanceId === o3.instanceId), "そのまま破壊される")
}

console.log("=== 8. Q13780: 【龍射撃】では《煌臨》できるが、防げず破壊される ===")
{
    const s = game("q13780-dragon-shot", true)
    const ooo = putOnField(s, "p1", BURAKAWANI, 2)
    const ryukios = putOnField(s, "p2", RYUKIOS, 1)
    s.players.p1.hand = [SUPER_TATOBA]
    const shot = getCard(RYUKIOS).effects.find((e) => e.id === "BS45-X01-e2")!
    if (shot.kind !== "triggered") throw new Error("BS45-X01-e2確認")
    resolveAction(s, "p2", ryukios, shot.action, ooo.instanceId, ["red"], "spirit")
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p1", "【龍射撃】でも《煌臨》の確認は出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "煌臨する" }) === null, "煌臨するを選択")
    assert(s.pendingChoice === null, "選択完了")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ooo.instanceId), "【龍射撃】は防げないので破壊される")
    assert(s.players.p1.trashCards.includes(SUPER_TATOBA), "《煌臨》したスーパータトバがトラッシュにある")
    assert(s.players.p1.trashCards.includes(BURAKAWANI), "煌臨元だったブラカワニもトラッシュにある")
}

console.log("=== 9. 手札使用禁止中は聞かれない ===")
{
    const s = game("hand-banned", true)
    const ooo = putOnField(s, "p1", BURAKAWANI, 2)
    const oppSrc = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [SUPER_TATOBA]
    s.timedEffects.push({
        ownerPid: "p2",
        target: { kind: "player", pid: "p1" },
        until: "turn",
        content: [{ type: "playerRule", rule: { type: "cantUseHandCardsForPid" } }],
    })
    resolveAction(s, "p2", oppSrc, { type: "destroy", count: 1, filter: { maxBp: 10000 } }, ooo.instanceId, ["red"], "spirit")
    assert(s.pendingChoice === null, "手札のカードを使えない間は聞かれない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === ooo.instanceId), "そのまま破壊される")
}

console.log("すべてのチェックに合格しました 🎉（part2352）")
