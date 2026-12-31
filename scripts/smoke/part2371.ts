// smoke パート2371（#2607②：得た効果（lentSpiritsOf）の「フィールドに残る」も
// opponentSpiritLeftField と同じ列に並ぶ。Q18281）
import { assert, createGame, getCard, handleAction, putOnField, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"

const GODZILLA = "PB02-G08" // ゴジラ（2004）
const KIMERA = "SJ19-02" // カオティック・キマイラガン（Lv1:1/Lv2:3/Lv3:4）
const VANILLA = "BS01-002" // ロクケラトプス
const RETURN_STAY_AUTO = "BS41-RV009" // 非任意 alsoOnReturn（Lv3のみ）
const RETURN_STAY_OPT = "BS41-030" // 任意 alsoOnReturn（Lv1-2・ボイドからコア1個）
const FOX = "BS45-023" // テウメソス・フォックス（任意：ボイドからコア1個で残る。戻しでも）
const NEXUS = "BS01-098" // 燃えさかる戦場（ネクサス）
const AZALEA = "BS48-049" // 神華の妖精アザレア（楽族・pickMany＋action の group「残る」）
const CORIUS = "BS49-052" // 障壁の神華の妖精コリウス（楽族・非任意の「残る」）
const DOROTHY = "BS04-046" // 妖精ドロシー（楽族）
const MAGIC = "SD33-013" // エンペラーフレイム（マジック）
const ZEPHY = "BS50-060" // 神華の妖精騎士ゼフィランサス（楽族・任意の自己「残る」Lv2-3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GODZILLA).name === "ゴジラ（2004）", "GODZILLA")
    assert(getCard(KIMERA).name === "カオティック・キマイラガン", "KIMERA")
    assert(getCard(RETURN_STAY_AUTO).effects.some((e) => e.kind === "reviveOnDestroy" && e.alsoOnReturn === "leave" && e.optional !== true), "RETURN_STAY_AUTO は非任意")
    assert(getCard(RETURN_STAY_OPT).effects.some((e) => e.kind === "reviveOnDestroy" && e.alsoOnReturn === "leave" && e.optional === true), "RETURN_STAY_OPT は任意")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function answer(s: GameState, want: string, max = 16): void {
    for (let i = 0; i < max && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const option = pc.options?.find((o) => o.includes(want)) ?? pc.options?.find((o) => !/^\d+\./.test(o) && o.includes("フィールドに残る"))
        if (option !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option })
        else if (pc.candidates?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] })
        else if (pc.cardIndices?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
}

console.log("=== 1. 得た任意の「残る」も列に並ぶ（Q18281 両順番） ===")
for (const stayFirst of [true, false]) {
    const s = game(`lent-opt-${stayFirst}`)
    const godzilla = putOnField(s, "p1", GODZILLA, 2) // Lv2
    const kimera = putOnField(s, "p2", KIMERA, 3) // Lv2
    refreshLevelAsOverrides(s)
    s.players.p2.kimeraCards = [RETURN_STAY_OPT]
    resolveAction(s, "p2", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    answer(s, stayFirst ? "残る" : "ゴジラ")
    assert(s.players.p2.field.spirits.includes(kimera), `前提：キマイラガンは残った（stayFirst=${stayFirst}）`)
    assert(instanceSymbolCount(godzilla) === (stayFirst ? 1 : 2), stayFirst ? "残るを先に解決したら追加されない" : "ゴジラを先に解決したら追加されてから残る")
}

console.log("=== 2. 得た非任意の「残る」も列に並ぶ（Q18281 両順番） ===")
for (const stayFirst of [true, false]) {
    const s = game(`lent-auto-${stayFirst}`)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const kimera = putOnField(s, "p2", KIMERA, 4) // Lv3
    refreshLevelAsOverrides(s)
    s.players.p2.kimeraCards = [RETURN_STAY_AUTO]
    resolveAction(s, "p2", kimera, { type: "gainPlacedSpiritEffects", count: 1 })
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    answer(s, stayFirst ? "残る" : "ゴジラ")
    assert(s.players.p2.field.spirits.includes(kimera), `前提：キマイラガンは残った（stayFirst=${stayFirst}）`)
    assert(instanceSymbolCount(godzilla) === (stayFirst ? 1 : 2), stayFirst ? "残るを先に解決したら追加されない" : "ゴジラを先に解決したら追加されてから残る")
}

// 「残らない」と答え続け、確認が出た回数を数える（上限で打ち切るので、終わらない不具合では回数が上限になる）
function declineStays(s: GameState, max = 20): number {
    let confirms = 0
    for (let i = 0; i < max && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.options?.includes("残らない")) {
            confirms++
            handleAction(s, pc.pid, { type: "resolveChoice", option: "残らない" })
        } else if (pc.options?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options[0] })
        else if (pc.candidates?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] })
        else if (pc.cardIndices?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
    return confirms
}

console.log("=== 3. 集まらないとき「残らない」と答えても確認は1体につき1回（ゴジラLv1・自分のアタックステップ） ===")
for (const count of [1, 2]) {
    const s = game(`decline-lv1-${count}`)
    const godzilla = putOnField(s, "p1", GODZILLA, 1) // Lv1：e3 は集まらない
    const foxes = Array.from({ length: count }, () => putOnField(s, "p2", FOX, 1))
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count, filter: { kinds: ["spirit"] } })
    const confirms = declineStays(s)
    assert(confirms === count, `確認は${count}回だけ（実測 ${confirms}）`)
    assert(s.pendingChoice === null, "選択待ちが残っていない")
    for (const fox of foxes) assert(!s.players.p2.field.spirits.includes(fox), "フォックスは場に残っていない")
    assert(s.players.p2.hand.filter((id) => id === FOX).length === count, "フォックスは手札に戻った")
}

console.log("=== 4. 自分のアタックステップ以外・主体がネクサスでも確認は1回 ===")
{
    // 自分のメインステップ（ゴジラLv2でも e3 は集まらない）
    const s = game("decline-main")
    s.phase = "main"
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const fox = putOnField(s, "p2", FOX, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(declineStays(s) === 1, "メインステップでは確認1回")
    assert(!s.players.p2.field.spirits.includes(fox) && s.players.p2.hand.includes(FOX), "フォックスは手札に戻った")
}
{
    // 相手のアタックステップ
    const s = game("decline-opp-attack")
    s.turnPlayer = "p2"
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const fox = putOnField(s, "p2", FOX, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(declineStays(s) === 1, "相手のアタックステップでは確認1回")
    assert(!s.players.p2.field.spirits.includes(fox) && s.players.p2.hand.includes(FOX), "フォックスは手札に戻った")
}
{
    // ゴジラLv2で主体がネクサスだけ：e3 は集まらず、確認も出ずに手札へ戻る
    const s = game("return-nexus-only")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const nexus = putOnField(s, "p2", NEXUS, 0)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, nexus: "only" })
    assert(declineStays(s) === 0, "ネクサスだけなら確認は出ない")
    assert(!s.players.p2.field.nexuses.includes(nexus) && s.players.p2.hand.includes(NEXUS), "ネクサスは手札に戻った")
    assert(instanceSymbolCount(godzilla) === 1, "ネクサスではシンボル追加されない")
}
{
    // ゴジラLv2でネクサスとフォックスが同時に戻る：フォックスの確認は1回だけ
    const s = game("decline-nexus-and-fox")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const nexus = putOnField(s, "p2", NEXUS, 0)
    const fox = putOnField(s, "p2", FOX, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 2, nexus: "also", filter: { kinds: ["spirit"] } })
    assert(declineStays(s) === 1, "ネクサス混じりでも確認1回")
    assert(!s.players.p2.field.nexuses.includes(nexus) && s.players.p2.hand.includes(NEXUS), "ネクサスは手札に戻った")
    assert(!s.players.p2.field.spirits.includes(fox) && s.players.p2.hand.includes(FOX), "フォックスは手札に戻った")
}

console.log("=== 5. group の先頭が別の「残る」で先に残っても、残りの体に確認が出る ===")
{
    const s = game("group-head-stays-first")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const corius = putOnField(s, "p2", CORIUS, 1) // group の先頭（楽族）で、非任意の「残る」も持つ
    const azalea = putOnField(s, "p2", AZALEA, 1)
    const dorothy = putOnField(s, "p2", DOROTHY, 1)
    s.players.p2.hand = [MAGIC, MAGIC]
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 3, filter: { kinds: ["spirit"] } })
    // 順番選択：コリウスの非任意「残る」を先に解決する
    const orderOption = (want: string): string => s.pendingChoice!.options!.find((o) => o.includes(want))!
    handleAction(s, "p1", { type: "resolveChoice", option: orderOption("コリウス（障壁") })
    assert(s.players.p2.field.spirits.includes(corius) && corius.waiting === undefined, "前提：コリウスは先に残った")
    // 次に group（アザレア）の項目を選ぶと、残りの体への確認（残す体の選択）が出る
    handleAction(s, "p1", { type: "resolveChoice", option: orderOption("アザレア") })
    assert(s.pendingChoice?.revivePickMany?.phase === "bodies", "残りの体への確認が出た")
    assert((s.pendingChoice?.candidates ?? []).includes(dorothy.instanceId), "ドロシーが残す候補に入っている")
    handleAction(s, "p2", { type: "resolveChoice", instanceId: dorothy.instanceId })
    handleAction(s, "p2", { type: "resolveChoice" }) // 1体で確定
    answer(s, "エンペラーフレイム")
    assert(s.pendingChoice === null, "選択待ちが残っていない")
    assert(s.players.p2.field.spirits.includes(dorothy), "ドロシーは group の効果で残った")
    assert(!s.players.p2.field.spirits.includes(azalea) && s.players.p2.hand.includes(AZALEA), "選ばなかったアザレアは手札に戻った")
}

{
    // 非対話：group の先頭（ゼフィランサス）が自己の任意「残る」で先に残っても、
    // group の項目が消えず、残りの体がアザレアの効果で残れる
    const s = game("group-head-stays-first-noninteractive")
    s.interactiveTargets = false
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const zephy = putOnField(s, "p2", ZEPHY, 2) // Lv2
    const azalea = putOnField(s, "p2", AZALEA, 1)
    const dorothy = putOnField(s, "p2", DOROTHY, 1)
    s.players.p2.hand = [MAGIC]
    s.players.p2.deck = [DOROTHY, ...Array.from({ length: 39 }, () => VANILLA)]
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 3, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.includes(zephy), "前提：ゼフィランサスは自己の効果で先に残った")
    assert(s.players.p2.field.spirits.includes(azalea) || s.players.p2.field.spirits.includes(dorothy), "残りの体が group の効果で残った")
    assert(!s.players.p2.hand.includes(MAGIC), "group の支払いでマジックを破棄した")
}

console.log("すべてのチェックに合格しました 🎉（part2371）")
