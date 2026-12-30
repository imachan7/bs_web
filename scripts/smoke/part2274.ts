// smoke パート2274（リザーブの残りが[ソウルコア]だけのときの支払いで、[ソウルコア]も一緒に動く。#2496 の再発防止）
import { assert, assertSoulCoreConsistent, createGame, createInstance, getCard, handleAction, runTurnStart } from "./helpers"
import { destroySpirit } from "../../server/src/logic/removal"

const IDS: Record<string, string> = {
    "BS01-002": "ロクケラトプス",
    "BS13-043": "鳥人イカロッシュ", // コスト3以下のアタックに、リザーブのコア1個
    "BS16-067": "氷聖女の塔", // Lv2：相手のバーストのセットに、リザーブのコア2個
    "BS20-072": "海の主の大口", // Lv2：相手のアタック時効果に、リザーブのコア1個
    "BS07-022": "ブラックカラカロッサム", // コスト3のアタッカー
    "BS09-063": "花の宮殿", // 破壊された楽族の上のコア1個を払って戻す
    "BS36-042": "美食の妖精サンデー", // 系統：楽族
    "BS14-096": "冥皇封滅呪", // バースト効果を持つカード
}
for (const [id, name] of Object.entries(IDS)) assert(getCard(id).name === name, `${id} は${getCard(id).name}`)

function game(seed: string, reserve: number) {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    const p = s.players.p1
    p.reserve = reserve
    p.trashCores = 0
    p.soulCore = { zone: "reserve" }
    return { s, p, opp: s.players.p2 }
}
type G = ReturnType<typeof game>
function paidWithSoul({ s, p }: G, trash: number, what: string): void {
    assert(p.soulCore?.zone === "trash" && p.reserve === 0 && p.trashCores === trash, `${what}：[ソウルコア]もトラッシュへ行く（所在${JSON.stringify(p.soulCore)}・リザーブ${p.reserve}・トラッシュ${p.trashCores}）`)
    assert(assertSoulCoreConsistent(s) === null, `${what}：[ソウルコア]の所在と数が合う`)
}
const ROKU = "BS01-002"
const attack = (g: G) => {
    g.s.phase = "attack"
    const sp = createInstance(ROKU, 0, 1)
    g.p.field.spirits.push(sp)
    return handleAction(g.s, "p1", { type: "attack", instanceId: sp.instanceId })
}

console.log("=== 1. アタックの通行料 ===")
{
    const g = game("attack-toll", 1)
    g.opp.field.spirits.push(createInstance("BS13-043", 0, 1))
    assert(attack(g) === null, "アタックできる")
    paidWithSoul(g, 1, "アタックの通行料")

    const n = game("attack-toll-normal", 2)
    n.opp.field.spirits.push(createInstance("BS13-043", 0, 1))
    assert(attack(n) === null && n.p.soulCore?.zone === "reserve" && n.p.reserve === 1, "通常コアがあれば、[ソウルコア]はリザーブに残る")
}

console.log("=== 2. バーストのセットに要るコア ===")
{
    const g = game("burst-toll", 2)
    g.opp.field.nexuses.push(createInstance("BS16-067", 0, 2))
    g.s.phase = "main"
    g.p.hand = ["BS14-096"]
    const err = handleAction(g.s, "p1", { type: "setBurst", handIndex: 0 })
    assert(err === null, `セットできる（${err}）`)
    paidWithSoul(g, 2, "バーストのセット")
}

console.log("=== 3. 『アタック/バトル時』効果を発揮するためのコア ===")
{
    const g = game("attack-effects-toll", 1)
    g.opp.field.nexuses.push(createInstance("BS20-072", 0, 1))
    g.s.phase = "attack"
    const sp = createInstance("BS07-022", 0, 1) // コスト3（コスト2以下はアタックできない）
    g.p.field.spirits.push(sp)
    assert(handleAction(g.s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "アタックできる")
    assert(g.s.pendingChoice?.options?.includes("置く") === true, "置くかを聞かれる")
    assert(handleAction(g.s, "p1", { type: "resolveChoice", option: "置く" }) === null, "置く")
    paidWithSoul(g, 1, "アタック時効果の支払い")
}

console.log("=== 4. スピリットの上のコアで払うとき、そのコアが[ソウルコア]だけ ===")
{
    const g = game("revive-toll", 0)
    const { s, p } = g
    s.interactiveTargets = false
    s.turnPlayer = "p2"
    const sp = createInstance("BS36-042", 0, 1)
    sp.soulCoreOn = true
    p.soulCore = { zone: "instance", instanceId: sp.instanceId }
    p.field.spirits.push(sp)
    p.field.nexuses.push(createInstance("BS09-063", 0, 0))
    destroySpirit(s, "p1", sp.instanceId)
    paidWithSoul(g, 1, "花の宮殿")
}

console.log("すべてのチェックに合格しました 🎉（part2274）")
