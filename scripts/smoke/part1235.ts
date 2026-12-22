// smoke パート1235（BS27 u06：アルティメットだけの系統条件の levelAs・バウンス耐性の色の配列・配置時効果の停止）
import { assert, getCard } from "./helpers"
import { CARD_DB, currentLevel } from "../../server/src/logic/GameState"
import { refreshLevelAsOverrides } from "../../server/src/logic/state/continuous"
import { hasBounceImmunity, noSummonTriggerByCost } from "../../shared/rules/constraints"
import { scenario } from "./scenario"

const AXE = "BS27-003"
const MUGURI = "BS27-020"
const OSTEA = "BS27-075"
const VAN = "BS01-002"
const ULT_DRAGON = "TEST-U06-ULT-A"
const ULT_OTHER = "TEST-U06-ULT-B"
const base = getCard("SD28-008")
CARD_DB.set(ULT_DRAGON, { ...base, cardId: ULT_DRAGON, name: "三龍神U", family: ["三龍神"], effects: [] } as never)
CARD_DB.set(ULT_OTHER, { ...base, cardId: ULT_OTHER, name: "別系統U", family: ["神皇"], effects: [] } as never)
assert(getCard(AXE).name === "リューマン・ランドアックス" && getCard(MUGURI).name === "甲拳士ムグリ" && getCard(OSTEA).name === "軍港都市オステア", "カードの確認")
const ignore = /.*/

for (const other of [false, true]) {
    console.log(`=== 003-2：${other ? "三龍神でないアルティメットがいれば働かない" : "三龍神のアルティメットだけなら最高Lvとして扱う"} ===`)
    scenario({
        name: `u06-003-2-${other}`,
        start: {
            turn: "me",
            phase: "main",
            me: { spirits: [{ card: AXE, label: "本体", cores: 3 }], ultimates: [{ card: ULT_DRAGON, label: "龍" }, ...(other ? [{ card: ULT_OTHER, label: "他" }] : [])] },
            opp: { spirits: [{ card: VAN, label: "相手ス" }] },
        },
        steps(t) {
            const dragon = t.state.players[t.me].field.ultimates[0]!
            const cores = dragon.cores
            refreshLevelAsOverrides(t.state)
            assert(currentLevel(dragon).level === (other ? 3 : 4), "三龍神アルティメットのLv")
            assert(dragon.cores === cores, "コアは増えない")
        },
        expect: [],
        ignore,
    })
}

console.log("=== 020-1：赤または緑にだけバウンス耐性がある（相手のスピリット/マジックの効果） ===")
scenario({
    name: "u06-020-1",
    start: {
        turn: "me",
        phase: "main",
        me: { spirits: [{ card: MUGURI, label: "ムグリ" }, { card: VAN, label: "赤" }, { card: "BS01-040", label: "青" }] },
        opp: { spirits: [] },
    },
    steps(t) {
        const [muguri, red, other] = t.state.players[t.me].field.spirits
        assert(getCard("BS01-040").colors.every((c) => c !== "red" && c !== "green"), "前提：3体目は赤でも緑でもない")
        assert(hasBounceImmunity(t.state, t.me, red!, "spirit", "deck") === true, "赤はスピリットの効果でデッキにも戻らない")
        assert(hasBounceImmunity(t.state, t.me, muguri!, "magic") === true, "緑（ムグリ自身）はマジックで戻らない")
        assert(hasBounceImmunity(t.state, t.me, red!, "ultimate") === false, "アルティメットの効果では戻る")
        assert(hasBounceImmunity(t.state, t.me, other!, "spirit") === false, "赤緑でなければ戻る")
    },
    expect: [],
    ignore,
})

console.log("=== 075-1：配置時・スピリットの召喚時を止め、アルティメットの召喚時は止めない ===")
scenario({
    name: "u06-075-1",
    start: {
        turn: "me",
        phase: "main",
        me: { spirits: [{ card: VAN, label: "ス" }], ultimates: [{ card: ULT_DRAGON, label: "龍" }], nexuses: [{ card: OSTEA, label: "オステア", cores: 1 }] },
        opp: { spirits: [] },
    },
    steps(t) {
        const me = t.state.players[t.me].field
        assert(noSummonTriggerByCost(t.state, me.spirits[0]!, t.me) === true, "スピリットの召喚時は止まる")
        assert(noSummonTriggerByCost(t.state, me.ultimates[0]!, t.me) === false, "アルティメットの召喚時は止まらない")
        assert(noSummonTriggerByCost(t.state, me.nexuses[0]!, t.me, true) === true, "配置時は止まる")
        me.nexuses.length = 0
        assert(noSummonTriggerByCost(t.state, me.spirits[0]!, t.me) === false, "オステアがいなければ止まらない")
    },
    expect: [],
    ignore,
})
