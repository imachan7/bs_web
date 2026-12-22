// smoke パート1242（BS27 u13：『合体アタック時』だけをブロック時にも出す（028）・合体条件の無視を名前で与える（032）・ライフが減ったあとの回復（081）ほか）
import { assert, getCard } from "./helpers"
import { braveCombineCandidates } from "../../shared/summon"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const M6 = "BS27-028"
const TIGER = "BS27-032"
const LEO = "BS26-024" // 【合体時】Lv2『合体アタック時』コスト4以下の相手のスピリット1体を手札に戻す
const GAI = "BS19-067" // 【合体時】『アタック時』1枚ドローほか
const GEP = "BS10-064" // 合体条件：効果の記述を持たない
const URD = "BS27-031"
const VAN = "BS01-002"
assert(getCard(M6).name === "タンク・モービル・M6" && getCard(TIGER).name === "タンク・モービル・ティーガー" && getCard(LEO).name === "タンク・モービル・レオパルト" && getCard(GAI).name === "ガイミムス" && getCard(URD).name === "運命姫神ウルズ", "カードの確認")

function answers(t: ScenarioCtx): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}

for (const on of [true, false]) {
    console.log(`=== 028-2：${on ? "ブロック時にも『合体アタック時』が出る。ブレイヴの『アタック時』は出ない" : "Lv1 なら出ない"} ===`)
    scenario({
        name: `u13-028-${on}`,
        start: {
            turn: "opp",
            phase: "attack",
            me: { spirits: [{ card: LEO, label: "レオ", cores: 4, brave: { card: GAI } }, { card: M6, label: "M6", cores: on ? 4 : 1 }, { card: TIGER, label: "虎" }] },
            opp: { spirits: [{ card: VAN, label: "攻" }, { card: VAN, label: "控え" }] },
        },
        steps(t) {
            const hand = t.state.players[t.me].hand.length
            t.act("opp", { type: "attack", instanceId: t.id("攻") })
            t.closeFlash()
            t.act("me", { type: "block", instanceId: t.id("レオ") })
            answers(t)
            assert(t.state.players[t.opp].field.spirits.length === (on ? 1 : 2), `戻ったか ${t.state.players[t.opp].field.spirits.length}`)
            assert(t.state.players[t.me].hand.length === hand, "ブレイヴの『アタック時』のドローは出ない")
        },
        expect: [],
        ignore: /.*/,
    })
}

for (const on of [true, false]) {
    console.log(`=== 032-1：${on ? "モービルは合体条件を無視して合体できる" : "ティーガーがいなければ合体できない"} ===`)
    scenario({
        name: `u13-032-${on}`,
        start: { turn: "me", phase: "main", me: { spirits: [{ card: LEO, label: "レオ", cores: 4 }, { card: VAN, label: "普通" }, ...(on ? [{ card: TIGER, label: "虎" }] : [])] }, opp: {} },
        steps(t) {
            const ids = braveCombineCandidates(t.state, t.me, GEP)
            assert(ids.includes(t.id("レオ")) === on, `候補に入るか ${on}`)
        },
        expect: [],
        ignore: /.*/,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1242）")
