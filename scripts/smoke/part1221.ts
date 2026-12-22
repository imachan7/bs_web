// smoke パート1221（【連鎖】の条件無視が、継続効果の【連鎖】にも効く。SD11-X02 ミッドナイト・サン × BS25-X01 エンタープライズ）
import { assert, currentLevel, getCard } from "./helpers"
import { scenario } from "./scenario"

const ENTER = "BS25-X01"
const MIDNIGHT = "SD11-X02" // このスピリットの【連鎖】は、条件を無視して発揮する
const VANILLA = "BS01-002"
assert(getCard(ENTER).name === "甲竜戦艦エンタープライズ" && getCard(MIDNIGHT).name === "白夜の宝剣ミッドナイト・サン" && getCard(VANILLA).name === "ロクケラトプス", "カードの確認")

for (const combined of [true, false]) {
    console.log(`=== 青シンボルが無い盤面：${combined ? "合体していれば【連鎖】が発揮される" : "合体していなければ発揮されない"} ===`)
    scenario({
        name: `rensa-ignore-${combined}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: ENTER, cores: 1, label: "艦", ...(combined ? { brave: { card: MIDNIGHT } } : {}) }] },
            opp: { spirits: [{ card: VANILLA, cores: 1, label: "壁" }] },
        },
        steps(t) {
            const ship = t.state.players[t.me].field.spirits[0]!
            assert(currentLevel(ship).level === (combined ? 3 : 1), `Lv${combined ? 3 : 1}`)
            t.act("me", { type: "attack", instanceId: t.id("艦") })
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            assert(ship.isRested === !combined, combined ? "ブロック時効果がアタック時にも発揮され、回復する" : "ブロック時効果のままなので回復しない")
            assert(t.state.players[t.opp].life === (combined ? 3 : 5), "相手のライフ")
        },
        expect: [],
        ignore: /.*/,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1221）")
