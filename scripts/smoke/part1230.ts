// smoke パート1230（BS27 u01：【毒刃】placeUnder・合体中の枚数補正・下のカードの軸 underCardsMin・opponentUnderCardsTotal）
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const ARIEL = "BS27-010"
const AZAZEL = "BS27-015"
const NEMESIS = "BS27-X01"
const EKU = "BS27-062"
const VAN = "BS01-002"
const ULT = "TEST-U01-ULT"
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "効果の無いU", effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
assert(getCard(ARIEL).name === "堕天騎士アリエル" && getCard(AZAZEL).name === "堕天騎士アザゼル" && getCard(NEMESIS).name === "闇騎神ネメシス" && getCard(EKU).name === "護星鎧エク・レウス", "カードの確認")
const ignore = /.*/

function answers(t: ScenarioCtx, pick: (cands: string[]) => string): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "target") t.act(who, { type: "resolveChoice", instanceId: pick(pc.candidates ?? []) })
        else if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const under = (t: ScenarioCtx, label: string) => t.inst(label).underCards?.length ?? 0

console.log("=== 010-1：アタック時に相手のアルティメットの下へ1枚。デッキが空なら置かない ===")
for (const empty of [false, true]) {
    scenario({
        name: `u01-010-${empty}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: ARIEL, label: "毒" }] },
            opp: { ultimates: [{ card: ULT, label: "U" }], ...(empty ? { deck: [] } : {}) },
        },
        steps(t) {
            const deck0 = t.state.players[t.opp].deck.length
            t.act("me", { type: "attack", instanceId: t.id("毒") })
            assert(under(t, "U") === (empty ? 0 : 1), "下のカードの枚数")
            assert(t.state.players[t.opp].deck.length === (empty ? 0 : deck0 - 1), "相手のデッキから取った")
        },
        expect: [],
        ignore,
    })
}

console.log("=== 015-1・062-4：N=2 は 1体ずつに割り振れる／合体中のブレイヴで +1（010 は 1+1=2 枚） ===")
scenario({
    name: "u01-015-split",
    start: {
        turn: "me",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: AZAZEL, label: "毒" }] },
        opp: { spirits: [{ card: VAN, label: "S" }], ultimates: [{ card: ULT, label: "U" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("毒") })
        const seen: string[] = []
        answers(t, (c) => {
            const rest = c.filter((x) => !seen.includes(x))
            const p = rest[0] ?? c[0]!
            seen.push(p)
            return p
        })
        assert(under(t, "S") === 1 && under(t, "U") === 1, "1体ずつに1枚")
    },
    expect: [],
    ignore,
})
for (const brave of [false, true]) {
    scenario({
        name: `u01-062-bonus-${brave}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: ARIEL, label: "毒", ...(brave ? { brave: { card: EKU } } : {}) }] },
            opp: { ultimates: [{ card: ULT, label: "U" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("毒") })
            assert(under(t, "U") === (brave ? 2 : 1), "合体していれば +1 枚")
        },
        expect: [],
        ignore,
    })
}
scenario({
    name: "u01-062-nonDokuba",
    start: {
        turn: "me",
        phase: "attack",
        me: { spirits: [{ card: VAN, label: "壁", brave: { card: EKU } }] },
        opp: { ultimates: [{ card: ULT, label: "U" }] },
    },
    steps(t) {
        t.act("me", { type: "attack", instanceId: t.id("壁") })
        assert(under(t, "U") === 0, "毒刃を持たないホストは増えない")
    },
    expect: [],
    ignore,
})

console.log("=== 015-2：下に4枚以上の相手だけ破壊できる ===")
for (const four of [true, false]) {
    scenario({
        name: `u01-015-2-${four}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { spirits: [{ card: AZAZEL, label: "毒", cores: 3 }] },
            opp: { spirits: [{ card: VAN, label: "S" }], deck: [] },
        },
        steps(t) {
            t.inst("S").underCards = Array(four ? 4 : 3).fill(VAN)
            t.act("me", { type: "attack", instanceId: t.id("毒") })
            for (let i = 0; i < 5 && t.state.pendingChoice; i++) {
                const pc = t.state.pendingChoice
                if (pc.kind === "option") t.act("me", { type: "resolveChoice", option: pc.options?.[0] ?? "" })
                else if (pc.kind === "target") t.act("me", { type: "resolveChoice", instanceId: pc.candidates![0]! })
                else t.act("me", { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
            }
            assert(t.state.players[t.opp].field.spirits.length === (four ? 0 : 1), "4枚なら破壊、3枚なら不発")
        },
        expect: [],
        ignore,
    })
}

console.log("=== X01-2：ブロックされたとき、相手の下のカード3枚につきライフのコア1個 ===")
for (const [n, lost] of [[3, 1], [0, 0]] as const) {
    scenario({
        name: `u01-x01-2-${n}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: NEMESIS, label: "毒", cores: 3 }] },
            opp: { spirits: [{ card: VAN, label: "壁" }], deck: [] },
        },
        steps(t) {
            t.inst("壁").underCards = Array(n).fill(VAN)
            t.act("me", { type: "attack", instanceId: t.id("毒") })
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            assert(t.state.players[t.opp].life === 5 - lost, `ライフ ${5 - lost}`)
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1230）")
