// smoke パート1232（BS27 u03：原因を問わない消滅の出来事（063-2・071-2）・バトル中の無色化と毒刃の残留（071-1）・下のカードの移動（078-2））
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { destroySpirit } from "../../server/src/logic/removal"
import { payCost } from "../../server/src/logic/EffectModules"
import { settleAllDerived } from "../../server/src/logic/derivedSettle"
import { instColors } from "../../shared/rules"

const CAPRI = "BS27-063"
const JUDECCA = "BS27-071"
const POISON = "BS27-078"
const ARIEL = "BS27-010"
const VAN = "BS01-002"
assert(getCard(CAPRI).name === "磨羯星鎧ブレイヴカプリコーン" && getCard(JUDECCA).name === "魂の古都ジュデッカ" && getCard(POISON).name === "ライトニングポイズン" && getCard(ARIEL).name === "堕天騎士アリエル", "カードの確認")

const ignore = /.*/
function answers(t: ScenarioCtx): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}

for (const combined of [true, false]) {
    console.log(`=== 063-2：${combined ? "合体中は相手のスピリットの消滅で1枚引く" : "合体していなければ引かない"} ===`)
    scenario({
        name: `u03-063-2-${combined}`,
        start: {
            me: { spirits: [{ card: VAN, label: "ホスト", ...(combined ? { brave: { card: CAPRI } } : {}) }, { card: VAN, label: "自分の別" }] },
            opp: { spirits: [{ card: VAN, label: "相手ス" }] },
        },
        steps(t) {
            destroySpirit(t.state, t.opp, t.id("相手ス"), "deplete")
            assert(t.state.players[t.me].hand.length === (combined ? 1 : 0), "引いた枚数")
            destroySpirit(t.state, t.me, t.id("自分の別"), "deplete")
            assert(t.state.players[t.me].hand.length === (combined ? 1 : 0), "自分のスピリットの消滅では引かない")
        },
        expect: [],
        ignore,
    })
}

for (const lv2 of [true, false]) {
    console.log(`=== 071-2：${lv2 ? "相手が自分のコスト支払いで消滅させると下のカード1枚につき破棄する" : "Lv1 では働かない"} ===`)
    scenario({
        name: `u03-071-2-${lv2}`,
        start: {
            me: { nexuses: [{ card: JUDECCA, cores: lv2 ? 1 : 0 }] },
            opp: { hand: [VAN, VAN, VAN], spirits: [{ card: VAN, label: "支払い役" }, { card: VAN, label: "維持割れ役" }] },
        },
        steps(t) {
            t.inst("支払い役").underCards = [VAN, VAN]
            t.inst("維持割れ役").underCards = [VAN]
            payCost(t.state, t.opp, 1, [{ instanceId: t.id("支払い役"), count: 1 }])
            settleAllDerived(t.state)
            assert(t.state.players[t.opp].hand.length === (lv2 ? 1 : 3), "支払いで消滅：下の2枚ぶん破棄")
            destroySpirit(t.state, t.opp, t.id("維持割れ役"), "deplete")
            settleAllDerived(t.state)
            assert(t.state.players[t.opp].hand.length === (lv2 ? 1 : 3), "維持コア割れ（誰も消滅させていない）では破棄しない")
        },
        expect: [],
        ignore,
    })
}

for (const nexus of [true, false]) {
    console.log(`=== 071-1：${nexus ? "バトル中は無色になり、BPで負けても疲労状態で残る" : "ネクサスが無ければ破壊される"} ===`)
    scenario({
        name: `u03-071-1-${nexus}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: ARIEL, label: "攻撃役" }], nexuses: nexus ? [{ card: JUDECCA, cores: 0 }] : [] },
            opp: { spirits: [{ card: VAN, label: "壁", cores: 3 }] },
        },
        steps(t) {
            assert(instColors(t.inst("攻撃役")).length === 1, "バトル前は紫")
            t.inst("壁").cores = 3
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            assert((instColors(t.inst("攻撃役")).length === 0) === nexus, "アタック中の色")
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            answers(t)
            const alive = t.state.players[t.me].field.spirits.some((s) => s.instanceId === t.id("攻撃役"))
            assert(alive === nexus, "残ったか")
            if (nexus) assert(t.inst("攻撃役").isRested === true, "疲労状態")
        },
        expect: [],
        ignore,
    })
}

console.log("=== 071-1：ブロックしている毒刃のスピリットも無色になる ===")
scenario({
    name: "u03-071-1-blocker",
    start: {
        turn: "opp",
        phase: "attack",
        me: { spirits: [{ card: ARIEL, label: "壁" }], nexuses: [{ card: JUDECCA, cores: 0 }] },
        opp: { spirits: [{ card: VAN, label: "攻撃役" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("壁") })
        assert(instColors(t.inst("壁")).length === 0, "ブロック中は無色")
    },
    expect: [],
    ignore,
})

for (const ult of [true, false]) {
    console.log(`=== 063-3：${ult ? "合体アタック時に相手のアルティメットのコア1個をリザーブへ" : "相手がスピリットだけなら不発"} ===`)
    scenario({
        name: `u03-063-3-${ult}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: VAN, label: "攻撃役", brave: { card: CAPRI } }] },
            opp: ult ? { ultimates: [{ card: "SD28-008", label: "U", cores: 3 }], spirits: [{ card: VAN, label: "相手ス", cores: 2 }] } : { spirits: [{ card: VAN, label: "相手ス", cores: 2 }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            answers(t)
            assert(t.inst("相手ス").cores === 2, "スピリットのコアは動かない")
            if (ult) assert(t.inst("U").cores === 2, "アルティメットのコアが1個減る")
        },
        expect: [],
        ignore,
    })
}

for (const enough of [true, false]) {
    console.log(`=== 078-2：${enough ? "下に3枚の相手を破壊し、そのカードを他の相手の下へ移す" : "下が2枚しか無い相手しかいなければ使えない"} ===`)
    scenario({
        name: `u03-078-2-${enough}`,
        start: {
            turn: "me",
            phase: "main",
            interactive: true,
            me: { hand: [POISON] },
            opp: { spirits: [{ card: VAN, label: "A" }, { card: VAN, label: "B" }] },
        },
        steps(t) {
            t.inst("A").underCards = enough ? [VAN, VAN, VAN] : [VAN, VAN]
            if (!enough) {
                t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
                return
            }
            const aId = t.id("A")
            const bId = t.id("B")
            t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
            answers(t)
            const field = t.state.players[t.opp].field.spirits
            assert(!field.some((s) => s.instanceId === aId), "Aは破壊された")
            assert((field.find((s) => s.instanceId === bId)?.underCards?.length ?? 0) === 3, "Bの下に3枚")
        },
        expect: [],
        ignore,
    })
}

for (const [kind, card, handAfter] of [["magic", "BS01-117", 1], ["summon", "BS01-030", 0]] as const) {
    console.log(`=== 071-2・063-2：${kind === "magic" ? "マジックの効果を発揮した後（Q22617・Q20429）" : "召喚時効果と同じ列（Q22616・Q20428）"}。2体まとめて消滅してもドローは1回 ===`)
    scenario({
        name: `u03-cost-${kind}`,
        start: {
            turn: "opp",
            phase: "main",
            me: { nexuses: [{ card: JUDECCA, cores: 1 }], spirits: [{ card: VAN, label: "ホスト", brave: { card: CAPRI } }] },
            opp: { hand: [card], reserve: 10, spirits: [{ card: VAN, label: "A" }, { card: VAN, label: "B" }] },
        },
        steps(t) {
            t.inst("A").underCards = [VAN]
            const before = t.state.players[t.me].hand.length
            t.act("opp", { type: kind === "magic" ? "castMagic" : "summon", handIndex: 0, ...(kind === "magic" ? { timing: "main" } : {}), paySources: [{ instanceId: t.id("A"), count: 1 }, { instanceId: t.id("B"), count: 1 }] } as never)
            answers(t)
            assert(t.state.players[t.opp].hand.length === handAfter, `引いた後に1枚破棄 ${t.state.players[t.opp].hand.length}`)
            assert(t.state.players[t.me].hand.length === before + 1, `ドローは1枚 ${t.state.players[t.me].hand.length - before}`)
        },
        expect: [],
        ignore,
    })
}
console.log("すべてのチェックに合格しました 🎉（part1232）")
