// smoke パート1233（BS27 u04：「ヒットするたび」の札ごとの繰り返し・ネクサスをスピリットとして数える召喚条件・合体条件を無視できないブレイヴ・コストNとして扱う）
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { summonConditionMet } from "../../server/src/logic/summonGate"
import { instBaseCost, matchesBraveCondition } from "../../shared/rules"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const NEXUS = "BS27-074"
const MAGIC = "BS27-080"
const X07 = "BS27-X07"
const X05 = "BS27-X05"
const VAN = "BS01-002"
const IGNORER = "BS13-X05" // 合体条件を無視して合体できる
const mkUlt = (id: string, color: string, family: string[], effects: unknown[] = [], cost = 6) =>
    CARD_DB.set(id, { ...getCard("SD28-008"), cardId: id, name: id, colors: [color], reduction: [color], family, cost, effects, levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
const WU = (id: string) => [{ id: `${id}-e1`, kind: "triggered", trigger: "onAttack", levels: [3], optional: false, action: { type: "uTrigger", count: 2, hit: [] } }]
const ULT_Y = "TEST-U04-ULT-Y"
const ULT_B = "TEST-U04-ULT-B"
const ULT_NEXT = "TEST-U04-NEXT"
const ULT_OTHER = "TEST-U04-OTHER"
mkUlt(ULT_Y, "yellow", ["新生"], WU(ULT_Y))
mkUlt(ULT_B, "blue", ["新生"], WU(ULT_B))
mkUlt(ULT_NEXT, "white", ["次代"], [], 4)
mkUlt(ULT_OTHER, "white", ["新生"], [], 4)
const X07_UNLOCKED = "TEST-U04-X07-FREE"
CARD_DB.set(X07_UNLOCKED, { ...getCard(X07), cardId: X07_UNLOCKED, effects: [] } as never)
const COST8 = "TEST-U04-COST8"
CARD_DB.set(COST8, { ...getCard(VAN), cardId: COST8, cost: 8, effects: [] } as never)
const NEED_RED = "TEST-U04-REDCOND"
CARD_DB.set(NEED_RED, { ...getCard(X05), cardId: NEED_RED, summonCondition: { count: { ownSpirits: { color: "red" } }, atLeast: 2 } } as never)
assert(getCard(NEXUS).name === "星見の観測所" && getCard(MAGIC).name === "セブンスフォース" && getCard(X07).name === "獅子星鎧レオブレイヴ" && getCard(IGNORER).name === "麒麟星獣リーン", "カードの確認")

function answers(t: ScenarioCtx): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const ignore = /.*/

for (const [ult, expected] of [[ULT_Y, 2], [ULT_B, 0]] as const) {
    console.log(`=== 074-2：${ult === ULT_Y ? "黄のアルティメットのWUで2枚ヒットすると2枚引く（札ごと）" : "青のアルティメットでは引かない"} ===`)
    scenario({
        name: `u04-074-2-${ult}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { ultimates: [{ card: ult, label: "攻撃役" }], nexuses: [{ card: NEXUS, label: "観測所", cores: 1 }] },
            opp: {},
        },
        steps(t) {
            const before = t.state.players[t.me].hand.length
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            answers(t)
            assert(t.state.players[t.me].hand.length - before === expected, `引いた枚数 ${t.state.players[t.me].hand.length - before}`)
        },
        expect: [],
        ignore,
    })
}

console.log("=== 074-1：ネクサスだけで「黄スピリット2体以上」を満たす（赤の条件・アタックステップでは満たさない） ===")
scenario({
    name: "u04-074-1",
    start: { turn: "me", phase: "main", me: { nexuses: [{ card: NEXUS, label: "観測所", cores: 1 }] }, opp: {} },
    steps(t) {
        const check = (id: string) => summonConditionMet(t.state, t.me, getCard(id))
        assert(check(X05) === true, "黄2体以上を満たす")
        assert(check(NEED_RED) === false, "赤の条件には数えない")
        t.state.phase = "attack"
        assert(check(X05) === false, "メインステップ以外では数えない")
    },
    expect: [],
    ignore,
})

console.log("=== X07-1：合体条件を無視できるホストでも X07 は合体条件を満たす必要がある ===")
scenario({
    name: "u04-x07-1",
    start: { turn: "me", phase: "main", me: { spirits: [{ card: IGNORER, label: "無視役" }, { card: COST8, label: "コスト8" }, { card: VAN, label: "低コスト" }] }, opp: {} },
    steps(t) {
        const m = (label: string, brave: string) => matchesBraveCondition(t.state, t.me, t.state.players[t.me].field.spirits.find((s) => s.instanceId === t.id(label))!, brave)
        assert(m("無視役", X07_UNLOCKED) === true, "対照：印の無いブレイヴは無視して合体できる")
        assert(m("無視役", X07) === false, "X07 は無視できない")
        assert(m("コスト8", X07) === true, "コスト8のスピリットとは合体できる")
        assert(m("低コスト", X07) === false, "条件を満たさない")
    },
    expect: [],
    ignore,
})

console.log("=== 080-1：選んだ次代のアルティメット1体がこのターンコスト7になる（次代でないものは変わらない） ===")
scenario({
    name: "u04-080-1",
    start: { turn: "me", phase: "main", interactive: true, me: { hand: [MAGIC], ultimates: [{ card: ULT_OTHER, label: "他" }, { card: ULT_NEXT, label: "次代" }] }, opp: {} },
    steps(t) {
        t.act("me", { type: "castMagic", handIndex: 0, timing: "main" })
        answers(t)
        const cost = (label: string) => instBaseCost(t.state.players[t.me].field.ultimates.find((u) => u.instanceId === t.id(label))!)
        assert(cost("次代") === 7, `次代のコスト ${cost("次代")}`)
        assert(cost("他") === 4, "次代でないものは変わらない")
    },
    expect: [],
    ignore,
})
scenario({
    name: "u04-080-1-対象なし",
    start: { turn: "me", phase: "main", interactive: true, me: { hand: [MAGIC], reserve: 10, ultimates: [{ card: ULT_OTHER, label: "他" }] }, opp: {} },
    steps(t) {
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "main" })
    },
    expect: [],
    ignore,
})
console.log("すべてのチェックに合格しました 🎉（part1233）")
