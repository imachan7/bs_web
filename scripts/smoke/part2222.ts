// smoke パート2222（BS46-058・BS47-058・BSC33-034「黄/神シンボルしかなければ1枚ドロー」：無色のシンボルと、究極としても扱うシンボルがあれば引けない。Q7494・Q7616・Q12273・Q5481）
import { assert, createGame, createInstance, getCard, giveTimed, handleAction, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"

const KO = "BS46-058" // 子フィンクス（黄・想獣）
const CHU = "BS47-058" // 中フィンクス（黄・想獣）
const IDOL = "BSC33-034" // ［子フィンクスアイドル］コフィーナ
const ISIS = "BS45-X08" // 創界神イシス（シンボルは黄/究極としても扱う）
const VANILLA = "BS01-002" // ロクケラトプス

assert(getCard(KO).name === "子フィンクス" && getCard(CHU).name === "中フィンクス" && getCard(IDOL).name.includes("コフィーナ"), "フィンクス3種")
assert(getCard(ISIS).name === "創界神イシス" && getCard(VANILLA).name === "ロクケラトプス", "イシスとバニラ")

function attackDraws(attackerId: string, setup: (s: GameState) => void): number {
    const s = createGame(`2222-${attackerId}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    const p = s.players.p1
    p.reserve = 15
    p.hand = [KO]
    p.deck = Array.from({ length: 30 }, () => VANILLA)
    const me = createInstance(attackerId, s.turn, 3)
    p.field.spirits.push(me)
    setup(s)
    refreshLevelAsOverrides(s)
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, `${attackerId}：アタックできる`)
    assert(p.field.spirits.filter((x) => x.cardId === KO).length === (attackerId === KO ? 2 : 1), `${attackerId}：手札の子フィンクスを召喚した`)
    return 30 - p.deck.length
}

for (const id of [KO, CHU, IDOL]) {
    console.log(`=== ${getCard(id).name} ===`)
    assert(attackDraws(id, () => {}) === 1, "黄のシンボルだけなら1枚引く")
    assert(attackDraws(id, (s) => {
        s.players.p1.field.grandwalkers.push(createInstance(ISIS, s.turn, 1))
    }) === 0, "イシスがいると引けない")
    assert(attackDraws(id, (s) => {
        const c = createInstance(CHU, s.turn, 1) // 黄。無色にしなければ引ける
        s.players.p1.field.spirits.push(c)
        giveTimed(s, c, { type: "colorless" }, "turn", "p1")
    }) === 0, "無色のシンボルがあると引けない")
}

console.log("すべてのチェックに合格しました 🎉（part2222）")
