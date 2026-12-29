// smoke パート2190（#2398：手札・デッキに戻されるとき、煌臨やライフのコアで「フィールドに残る」が選べない）
import { assert, createGame, createInstance, destroySpirit, enableSoulCore, getCard, handleAction, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"

const CRONUS = "CB08-032" // ゲムデウスクロノス（紫・コスト9）
const SUPER = "CB08-033" // 超ゲムデウス（紫・コスト12）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const LIFE_STAY = "ZTEST2190-LIFE-STAY"

CARD_DB.set(LIFE_STAY, {
    ...getCard(VANILLA),
    cardId: LIFE_STAY,
    name: "テストライフ残存",
    effects: [
        {
            id: `${LIFE_STAY}-e1`,
            kind: "reviveOnDestroy",
            levels: [1, 2, 3],
            scope: "self",
            when: { byOpponent: true },
            alsoOnReturn: "leave",
            optional: true,
            cost: { ownLifeOneToSelf: true, noOwnBurst: true },
            revived: { rested: true },
        },
    ],
} as never)

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CRONUS).name === "ゲムデウスクロノス" && getCard(CRONUS).type === "spirit", "CB08-032はゲムデウスクロノス")
    assert(getCard(SUPER).name === "超ゲムデウス" && getCard(SUPER).type === "spirit", "CB08-033は超ゲムデウス")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p2"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].hand = []
        s.players[pid].deck = Array.from({ length: 25 }, () => VANILLA)
        s.players[pid].life = 5
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// 相手（p2）の効果で p1 のスピリット1体を手札に戻す。対象選択が出たらその個体を選ぶ
function bounceByOpponent(s: GameState, instanceId: string): void {
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1 })
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p2", { type: "resolveChoice", instanceId }) === null, "戻す対象を選ぶ")
    }
}

function answer(s: GameState, option: string): void {
    assert(s.pendingChoice?.kind === "option", `選択待ちが出ること（実際=${s.pendingChoice?.kind ?? "なし"}）`)
    assert((s.pendingChoice?.options ?? []).includes(option), `選択肢に「${option}」があること（実際=${(s.pendingChoice?.options ?? []).join("/")}）`)
    if (s.pendingChoice) assert(handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option }) === null, `「${option}」と答える`)
}

console.log("=== 1. CB08-032：手札の超ゲムデウスを煌臨して残る ===")
{
    const s = game("2190-1")
    enableSoulCore(s)
    const cronus = put(s, "p1", CRONUS, 2) // Lv2
    s.players.p1.hand = [SUPER]
    bounceByOpponent(s, cronus.instanceId)
    answer(s, "フィールドに残る")
    assert(s.pendingChoice === null, "残る確認に答えたら選択待ちが終わる")
    const stayed = s.players.p1.field.spirits.find((x) => x.instanceId === cronus.instanceId)
    assert(stayed?.cardId === SUPER, `超ゲムデウスが煌臨して場に残ること（実際=${stayed?.cardId ?? "場にいない"}）`)
    assert((stayed?.kourinOrigins ?? []).includes(CRONUS), "ゲムデウスクロノスが煌臨元になること")
    assert(!s.players.p1.hand.includes(SUPER) && !s.players.p1.hand.includes(CRONUS), "手札に戻っていないこと")
}

console.log("=== 2. CB08-032：手札に超ゲムデウスが無ければ確認なしで戻る ===")
{
    const s = game("2190-2")
    const cronus = put(s, "p1", CRONUS, 2)
    s.players.p1.hand = [VANILLA]
    bounceByOpponent(s, cronus.instanceId)
    assert(s.pendingChoice === null, "確認が出ないこと")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === cronus.instanceId), "場から離れること")
    assert(s.players.p1.hand.includes(CRONUS), "手札に戻ること")
}

console.log("=== 3. CB08-032：断ったら戻る ===")
{
    const s = game("2190-3")
    enableSoulCore(s)
    const cronus = put(s, "p1", CRONUS, 2)
    s.players.p1.hand = [SUPER]
    bounceByOpponent(s, cronus.instanceId)
    answer(s, "残らない")
    assert(s.pendingChoice === null, "断ったら選択待ちが終わる")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === cronus.instanceId), "場から離れること")
    assert(s.players.p1.hand.includes(CRONUS) && s.players.p1.hand.includes(SUPER), "クロノスが手札に戻り、超ゲムデウスは手札のまま")
}

console.log("=== 4. ownLifeOneToSelf（テスト用カード）：ライフのコアを置いて残る ===")
{
    const s = game("2190-4")
    const inst = put(s, "p1", LIFE_STAY, 1)
    bounceByOpponent(s, inst.instanceId)
    answer(s, "フィールドに残る")
    assert(s.pendingChoice === null, "選択待ちが終わる")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === inst.instanceId), "場に残ること")
    assert(inst.cores === 2 && inst.isRested, `ライフのコア1個が置かれて疲労状態（実際=cores${inst.cores}/rested${inst.isRested}）`)
    assert(s.players.p1.life === 4, `ライフが1減ること（実際=${s.players.p1.life}）`)
}

console.log("=== 5. ownLifeOneToSelf：断ったら戻り、ライフは減らない ===")
{
    const s = game("2190-5")
    const inst = put(s, "p1", LIFE_STAY, 1)
    bounceByOpponent(s, inst.instanceId)
    answer(s, "残らない")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === inst.instanceId), "場から離れること")
    assert(s.players.p1.hand.includes(LIFE_STAY), "手札に戻ること")
    assert(s.players.p1.life === 5, `ライフが減らないこと（実際=${s.players.p1.life}）`)
}

console.log("=== 6. ownLifeOneToSelf：ライフを減らせなければ確認なしで戻る ===")
{
    const s = game("2190-6")
    const inst = put(s, "p1", LIFE_STAY, 1)
    s.players.p1.life = 0
    bounceByOpponent(s, inst.instanceId)
    assert(s.pendingChoice === null, "確認が出ないこと")
    assert(s.players.p1.hand.includes(LIFE_STAY), "手札に戻ること")
}

console.log("=== 7. ownLifeOneToSelf：[ソウルコア]がライフにあるときは含めるか聞く ===")
{
    const s = game("2190-7")
    const inst = put(s, "p1", LIFE_STAY, 1)
    s.players.p1.soulCore = { zone: "life" }
    bounceByOpponent(s, inst.instanceId)
    answer(s, "フィールドに残る")
    answer(s, "[ソウルコア]を含める")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === inst.instanceId), "場に残ること")
    assert(s.players.p1.life === 4, `ライフが1減ること（実際=${s.players.p1.life}）`)
    const soul = s.players.p1.soulCore as { zone: string; instanceId?: string } | null
    assert(soul?.zone === "instance" && soul.instanceId === inst.instanceId, `[ソウルコア]がこのスピリットに置かれること（実際=${JSON.stringify(soul)}）`)
}

console.log("=== 8. 破壊経路が従来どおり（CB08-032 煌臨して残る／ownLifeOneToSelf） ===")
{
    const s = game("2190-8a", false)
    enableSoulCore(s)
    const cronus = put(s, "p1", CRONUS, 2)
    s.players.p1.hand = [SUPER]
    destroySpirit(s, "p1", cronus.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    const stayed = s.players.p1.field.spirits.find((x) => x.instanceId === cronus.instanceId)
    assert(stayed?.cardId === SUPER, `破壊されるときも超ゲムデウスを煌臨して残ること（実際=${stayed?.cardId ?? "場にいない"}）`)

    const s2 = game("2190-8b", false)
    const inst = put(s2, "p1", LIFE_STAY, 1)
    destroySpirit(s2, "p1", inst.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s2.players.p1.field.spirits.some((x) => x.instanceId === inst.instanceId), "破壊されるときもライフのコアで残ること")
    assert(inst.cores === 2 && s2.players.p1.life === 4, `コアとライフ（実際=cores${inst.cores}/life${s2.players.p1.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2190）")
