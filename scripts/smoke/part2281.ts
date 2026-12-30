// smoke パート2281（『アタック時』の「ターンに1回、〜できる」を断っても、1回を消費しない。確定規則「確認を断ったら1回を消費しない」）
// アタック時の列は1つ解決するたびに集め直すので、断って戻した使用記録が集め直しで付き直していた
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { ALL_CARDS } from "../../server/src/logic/GameState"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const APOPIS = "BS45-017" // 蛇神アポピスネーク（Lv3『アタック時』ターンに1回、自分のデッキを6枚破棄できる）
const KOUJU = "BS17-007" // ヴァジュランガ（皇獣・効果なし）
const ZEUS = "BS46-087" // ゼウスの神鳴神殿（皇獣がブロックされたとき、ターンに1回ドローできる）
assert(getCard(VANILLA).name === "ロクケラトプス", "VANILLA")
assert(getCard(APOPIS).name === "蛇神アポピスネーク" && getCard(KOUJU).family.includes("皇獣") && getCard(ZEUS).name === "ゼウスの神鳴神殿", "使うカード")

function board(cardId: string): { s: GameState; me: ReturnType<typeof createInstance> } {
    const s = createGame("p2281", { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    for (const p of ["p1", "p2"] as const) {
        s.players[p].reserve = 10
        s.players[p].hand = [VANILLA, VANILLA]
        s.players[p].deck = Array.from({ length: 40 }, () => VANILLA)
        s.players[p].field.spirits.push(createInstance(VANILLA, 1, 1))
    }
    const me = createInstance(cardId, 1, Math.max(...getCard(cardId).levels.map((l) => l.cores)) + 1)
    s.players.p1.field[getCard(cardId).type === "ultimate" ? "ultimates" : "spirits"].push(me)
    for (const x of s.players.p1.field.spirits) if (x !== me) x.isRested = true
    refreshLevelAsOverrides(s)
    s.phase = "attack"
    return { s, me }
}
const isConfirm = (s: GameState): boolean => s.pendingChoice?.kind === "option" && (s.pendingChoice.prompt ?? "").includes("発動しますか")

console.log("=== 1. 全カード：確認を断ったら、使用記録が残らない ===")
{
    let declined = 0
    const left: string[] = []
    for (const c of ALL_CARDS) {
        if (c.type !== "spirit" && c.type !== "ultimate") continue
        const targets = c.effects.filter((e) => e.kind === "triggered" && e.trigger === "onAttack" && e.oncePerTurn === true && e.optional === true && !e.whileCombined)
        if (targets.length === 0) continue
        const { s, me } = board(c.cardId)
        if (handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) !== null) continue
        let asked = false
        for (let i = 0; i < 10 && s.pendingChoice; i++) {
            if (isConfirm(s) && s.pendingChoice.pid === "p1") asked = true
            // 並べ替えなど断れない選択は先頭を選ぶ
            if (handleAction(s, s.pendingChoice.pid, { type: "resolveChoice" }) !== null) {
                const o = s.pendingChoice.options?.[0]
                if (o === undefined || handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: o }) !== null) break
            }
        }
        if (!asked || s.pendingChoice) continue
        declined++
        for (const e of targets) if (me.triggeredUsedTurn?.[e.id] === s.turn) left.push(e.id)
    }
    console.log(`断れたカード ${declined}枚`)
    assert(declined >= 10, `断る場面を10枚以上で試した（${declined}枚）`)
    assert(left.length === 0, `断ったのに使用記録が残った効果は無い（${left.join("・")}）`)
}

console.log("=== 2. 蛇神アポピスネーク：断れば次のアタックでもう一度聞かれ、使えば聞かれない ===")
for (const use of [false, true]) {
    const { s, me } = board(APOPIS)
    const attack = (): boolean => {
        assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタック")
        return isConfirm(s)
    }
    assert(attack(), "1回目は確認が出る")
    const yes = s.pendingChoice?.options?.[0]
    assert(handleAction(s, "p1", use ? { type: "resolveChoice", option: yes! } : { type: "resolveChoice" }) === null, use ? "使う" : "断る")
    for (let i = 0; i < 10 && s.pendingChoice; i++) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice" })
    for (let i = 0; i < 6 && s.battle; i++) for (const p of ["p2", "p1"] as const) if (handleAction(s, p, { type: "pass" }) !== null) handleAction(s, p, { type: "takeLife" })
    assert(s.battle === null, "1回目のバトルが終わった")
    me.isRested = false
    assert(attack() === !use, use ? "使ったら2回目は聞かれない" : "断ったら2回目も聞かれる")
}

console.log("=== 3. ネクサス（ゼウスの神鳴神殿）：ブロックされたときのドローを断っても、使用記録が残らない ===")
{
    const { s } = board(KOUJU)
    const nexus = createInstance(ZEUS, 1, 0)
    s.players.p1.field.nexuses.push(nexus)
    refreshLevelAsOverrides(s)
    const me = s.players.p1.field.spirits.at(-1)!
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "皇獣でアタック")
    for (let i = 0; i < 10 && s.pendingChoice; i++) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice" })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "block", instanceId: s.players.p2.field.spirits[0]!.instanceId }) === null, "ブロック")
    assert(isConfirm(s), "ドローの確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "断る")
    assert(nexus.triggeredUsedTurn?.[`${ZEUS}-e2`] !== s.turn, "断ったので使用記録は残らない")
}

console.log("すべてのチェックに合格しました 🎉（part2281）")
