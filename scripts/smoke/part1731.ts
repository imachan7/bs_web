// smoke パート1731（#1731：召喚時【封印】の際にソウルコアが自動でスピリットに置かれて封印できない）
import { assert, createGame, getCard, handleAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const UROVORIAS = "BS36-X02" // 辰の十二神皇ウロヴォリアス（紫・コスト7・召喚時【封印】）
const HANUMARIN = "BS37-X05" // 申の十二神皇ハヌマーリン（緑・コスト6・召喚時【封印】）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(UROVORIAS).name === "辰の十二神皇ウロヴォリアス" && getCard(UROVORIAS).cost === 7 && getCard(UROVORIAS).type === "spirit", "UROVORIASはコスト7のスピリット")
    assert(getCard(HANUMARIN).name === "申の十二神皇ハヌマーリン" && getCard(HANUMARIN).cost === 6 && getCard(HANUMARIN).type === "spirit", "HANUMARINはコスト6のスピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string, card: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = [card]
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

console.log("=== 1. 自動支払いでも封印の確認が出て、選ぶとライフへ置ける ===")
{
    const s = game("case1", UROVORIAS, true)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "召喚できる")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアは自動でスピリットに置かれずリザーブに残る")
    assert(s.pendingChoice?.options?.includes("【封印】する") === true, "【封印】の確認が出る")
    const err2 = handleAction(s, "p1", { type: "resolveChoice", option: "【封印】する" })
    assert(err2 === null, "封印を選べる")
    assert(s.players.p1.soulCore?.zone === "life", "ソウルコアがライフへ置かれる")
}

console.log("=== 2. 明示で置く選択は従来どおりスピリットに載る ===")
{
    const s = game("case2", UROVORIAS, true)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, placeSoulCoreFromReserve: true })
    assert(err === null, "召喚できる")
    assert(s.players.p1.soulCore?.zone === "instance", "明示したのでソウルコアが個体へ移る")
    assert(s.pendingChoice == null, "封印の確認は出ない")
}

console.log("=== 3. 封印でないカードの自動配置は従来どおり ===")
{
    const s = game("case3", VANILLA)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "召喚できる")
    assert(s.players.p1.soulCore?.zone === "instance", "維持コアにソウルコアが優先配置される")
}

console.log("=== 4. ハヌマーリンも非対話で封印できる ===")
{
    const s = game("case4", HANUMARIN)
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, "召喚できる")
    assert(s.players.p1.soulCore?.zone === "life", "ソウルコアがライフへ置かれる")
}

console.log("すべてのチェックに合格しました 🎉（part1731）")
