// smoke パート2094（消滅は破壊ではない：「相手のスピリットを破壊したとき」はコアを取り除いた消滅で働かない。CONFIRMED_RULES）
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const VANILLA = "BS01-002"
const CASTLE = "BS14-075" // 焔竜の城塞都市（破壊したスピリット1体につき1枚ドロー）
const PANDEMIUM = "BS04-X14" // 魔界七将パンデミウム（相手のスピリットを破壊したとき1枚ドロー）
const BERIARDO = "BS30-013" // 堕天騎士ベリアルド（カードが下にある相手が消滅/破壊されたときライフ1個）

function field(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.phase = "attack"
    s.turn = 3
    s.turnPlayer = "p1"
    s.players.p1.hand = []
    return s
}
const HOW: Record<"破壊" | "消滅", EffectAction> = { 破壊: { type: "destroy", count: 1 }, 消滅: { type: "removeCores", from: ["spirit"], to: "reserve", target: "one", count: 1 } }

for (const how of ["破壊", "消滅"] as const) {
    for (const src of [CASTLE, PANDEMIUM]) {
        const s = field(`${src}${how}`)
        const isNexus = getCard(src).type === "nexus"
        const me = createInstance(src, 1, 6)
        s.players.p1.field[isNexus ? "nexuses" : "spirits"].push(me)
        const atk = isNexus ? createInstance(VANILLA, 1, 1) : me
        if (isNexus) s.players.p1.field.spirits.push(atk)
        const foe = createInstance(VANILLA, 1, 1)
        s.players.p2.field.spirits.push(foe)
        refreshLevelAsOverrides(s)
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタックできる")
        const before = s.players.p1.hand.length
        resolveAction(s, "p1", atk, HOW[how], foe.instanceId)
        assert(!s.players.p2.field.spirits.includes(foe), `${how}で相手のスピリットがいなくなる`)
        assert(s.players.p1.hand.length - before === (how === "破壊" ? 1 : 0), `${getCard(src).name}：${how}では${how === "破壊" ? "ドローする" : "ドローしない"}`)
    }
    const s = field(`beri${how}`)
    const me = createInstance(BERIARDO, 1, 5)
    const foe = createInstance(VANILLA, 1, 1)
    foe.underCards = [VANILLA]
    s.players.p1.field.spirits.push(me)
    s.players.p2.field.spirits.push(foe)
    refreshLevelAsOverrides(s)
    const life = s.players.p2.life
    resolveAction(s, "p1", me, HOW[how], foe.instanceId)
    assert(s.players.p2.life === life - 1, `${getCard(BERIARDO).name}：「消滅/破壊されたとき」は${how}で働く`)
}
// 自分側：「自分のスピリットが破壊されたとき」も破壊だけ。「消滅/破壊されたとき」は両方
for (const [src, onVanish] of [["BS06-076", false], ["BS10-091", false], ["BS34-068", true]] as const) {
    for (const how of ["破壊", "消滅"] as const) {
        const s = field(`own${src}${how}`)
        s.turnPlayer = "p2"
        s.players.p1.field.nexuses.push(createInstance(src, 1, 6))
        const own = createInstance(src === "BS34-068" ? "BS02-049" : VANILLA, 1, 1)
        const foe = createInstance(VANILLA, 1, 2)
        s.players.p1.field.spirits.push(own)
        s.players.p2.field.spirits.push(foe)
        refreshLevelAsOverrides(s)
        resolveAction(s, "p2", foe, HOW[how], own.instanceId)
        assert(!s.players.p1.field.spirits.includes(own), `${how}で自分のスピリットがいなくなる`)
        const drew = how === "破壊" || onVanish
        assert(s.players.p1.hand.length === (drew ? 1 : 0), `${getCard(src).name}：${how}では${drew ? "ドローする" : "ドローしない"}（実際${s.players.p1.hand.length}枚）`)
    }
}
console.log("すべてのチェックに合格しました 🎉（part2094）")
