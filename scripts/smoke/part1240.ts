// smoke パート1240（BS27 u11：BS27-065-2 相手のアルティメット召喚を疲労状態にする）
import { assert, createGame, createInstance, getCard, resolveAction, runTurnStart } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"

const ARIES = "BS27-065"
const VAN = "BS01-002"
const ULT = "TEST-U11-ULT"
const HOST = "TEST-U11-HOST"
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "効果の無いU", cost: 0, reduction: [], summonCondition: undefined, summonConditionText: undefined, effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
CARD_DB.set(HOST, { ...getCard(VAN), cardId: HOST, name: "コスト4の効果無し", cost: 4, effects: [] } as never)
assert(getCard(ARIES).name === "牡羊星鎧アリエスブレイヴ", "カードの確認")

const ignore = /.*/

for (const combined of [true, false]) {
    console.log(`=== 065-2：${combined ? "合体中に相手がアルティメットを召喚すると疲労状態" : "スピリット状態では回復状態"} ===`)
    scenario({
        name: `u11-065-2-combined-${combined}`,
        start: {
            turn: "opp",
            phase: "main",
            me: { spirits: [combined ? { card: HOST, label: "ホスト", brave: { card: ARIES } } : { card: ARIES, label: "単体" }] },
            opp: { hand: [ULT], reserve: 5 },
        },
        steps(t) {
            t.act("opp", { type: "summon", handIndex: 0, level: 3 })
            const summoned = t.state.players[t.opp].field.ultimates[0]!
            assert(summoned.isRested === combined, "相手のアルティメットの疲労状態")
        },
        expect: [],
        ignore,
    })
}

console.log("=== 065-2：相手のスピリット召喚・自分のアルティメット召喚は回復状態 ===")
scenario({
    name: "u11-065-2-not-applied",
    start: {
        turn: "opp",
        phase: "main",
        me: { spirits: [{ card: HOST, label: "ホスト", brave: { card: ARIES } }], hand: [ULT], reserve: 5 },
        opp: { hand: [HOST], reserve: 5 },
    },
    steps(t) {
        t.act("opp", { type: "summon", handIndex: 0, level: 1 })
        const oppSpirit = t.state.players[t.opp].field.spirits[0]!
        assert(oppSpirit.isRested === false, "相手のスピリットは回復状態")

        t.state.turnPlayer = t.me
        t.act("me", { type: "summon", handIndex: 0, level: 3 })
        const ownUlt = t.state.players[t.me].field.ultimates[0]!
        assert(ownUlt.isRested === false, "自分のアルティメットは回復状態")
    },
    expect: [],
    ignore,
})

console.log("=== 疲労状態での召喚は、効果による召喚でも同じ（Q20432。メインステップの BS13-X03 セフィロ・アリエス） ===")
for (const arias of [true, false]) {
    const s = createGame(`u11-free-${arias}`, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    runTurnStart(s)
    s.turnPlayer = "p1"
    s.phase = "main"
    if (arias) s.players.p2.field.spirits.push(createInstance("BS13-X03", s.turn, 1))
    const source = createInstance("BS01-002", s.turn, 1)
    s.players.p1.field.spirits.push(source)
    s.players.p1.hand = ["BS01-002"]
    s.players.p1.reserve = 5
    resolveAction(s, "p1", source, { type: "moveCards", from: "hand", dest: "summon", pay: "free", count: 1, pick: { cardType: "spirit" } })
    const summoned = s.players.p1.field.spirits.find((x) => x.instanceId !== source.instanceId)
    assert(summoned !== undefined && summoned.isRested === arias, `効果で召喚したスピリットは${arias ? "疲労" : "回復"}状態`)
}

console.log("すべてのチェックに合格しました 🎉（part1240）")
