// smoke パート1209（BS26 u02：召喚条件の無視（印刷コスト上限・効果の召喚）・コア置きの拡張（トラッシュ全コアの配分・アルティメット除外・ライフ最大））
import { assert, getCard, resolveAction } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { summonConditionMet } from "../../server/src/logic/summonGate"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const HINOKO = "BS26-046"
const X03 = "BS26-X03"
const MARIKA = "BS26-038"
const FORBIDDEN = "BS26-075"
const RYUJIN = "BS26-007"
const VAN = "BS01-002"
const MAGIC = "BS04-091"
const SD28_ULT = "SD28-007" // 次代・条件はスピリット1体以上
const ANGEL_ULT = "SD23-009" // 天霊・条件は黄スピリット1体以上
const COST7 = "TEST-U02-COST7"
const DRAGON_ULT = "TEST-U02-DRAGON"
const DRAGON_SP = "TEST-U02-DSP"
const HOST = "TEST-U02-HOST"
CARD_DB.set(COST7, { ...getCard(X03), cardId: COST7, name: "コスト7のU", cost: 7, effects: [] } as never)
CARD_DB.set(DRAGON_ULT, { ...getCard("SD28-008"), cardId: DRAGON_ULT, name: "竜人のU", family: ["竜人"], effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
CARD_DB.set(DRAGON_SP, { ...getCard(VAN), cardId: DRAGON_SP, name: "竜人のス", family: ["竜人"], effects: [] } as never)
CARD_DB.set(HOST, { ...getCard(VAN), cardId: HOST, name: "攻撃役", cost: 8, effects: [], levels: [{ level: 1, cores: 1, bp: 15000 }] } as never)
assert(getCard(HINOKO).name === "紅炎竜ヒノコ" && getCard(MARIKA).name === "歌姫撫子マリカ" && getCard(FORBIDDEN).name === "フォビドゥングレイヴ", "カードの確認")

function answers(t: ScenarioCtx): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.orderPick) t.act(who, { type: "resolveChoice", order: [...pc.orderPick.keys] })
        else if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const ignore = /.*/

for (const withHinoko of [true, false]) {
    console.log(`=== F1：${withHinoko ? "印刷コスト7以下は条件を無視でき、8は無視できない" : "ヒノコがいなければ無視できない"} ===`)
    scenario({
        name: `u02-gate-${withHinoko}`,
        start: { turn: "me", phase: "main", me: withHinoko ? { ultimates: [{ card: HINOKO, cores: 3 }] } : {}, opp: {} },
        steps(t) {
            assert(summonConditionMet(t.state, t.me, getCard(COST7)) === withHinoko, "コスト7")
            assert(!summonConditionMet(t.state, t.me, getCard(X03)), "コスト8は無視できない")
            assert(!summonConditionMet(t.state, t.me, getCard(COST7), "burst"), "バーストの召喚には効かない")
        },
        expect: [],
        ignore,
    })
}

for (const hasTarget of [true, false]) {
    console.log(`=== 075-1：${hasTarget ? "トラッシュの次代のアルティメットを条件を見ずに召喚する" : "該当が無ければ使えない"} ===`)
    scenario({
        name: `u02-075-${hasTarget}`,
        start: { turn: "me", phase: "main", me: { hand: [FORBIDDEN], trash: [hasTarget ? SD28_ULT : ANGEL_ULT] }, opp: {} },
        steps(t) {
            if (!hasTarget) {
                t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
                return
            }
            t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
            answers(t)
            const field = t.state.players[t.me].field
            assert(field.ultimates.length === 1 && field.ultimates[0]!.cardId === SD28_ULT, "アルティメットが召喚された")
        },
        expect: [],
        ignore,
    })
}

console.log("=== 038-1：破壊時に5枚オープンし、天霊のアルティメットを条件を見ずに召喚する ===")
scenario({
    name: "u02-038",
    start: {
        turn: "opp",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: MARIKA, label: "壁", cores: 1 }], deck: [MAGIC, ANGEL_ULT, ...Array(38).fill(VAN)] },
        opp: { spirits: [{ card: HOST, label: "攻撃役" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("壁") })
        t.closeFlash()
        answers(t)
        const me = t.state.players[t.me]
        assert(me.hand.includes(MAGIC), "マジックが手札に加わった")
        assert(me.field.ultimates.some((u) => u.cardId === ANGEL_ULT), "天霊のアルティメットが条件を見ずに召喚された")
    },
    expect: [],
    ignore,
})

console.log("=== 007-1：トラッシュのコアすべてを竜人のスピリット/アルティメットだけに置く ===")
scenario({
    name: "u02-007",
    start: {
        turn: "me",
        phase: "main",
        me: { spirits: [{ card: DRAGON_SP, label: "ス", cores: 1 }, { card: VAN, label: "別", cores: 1 }, { card: RYUJIN, label: "本体", cores: 1 }], ultimates: [{ card: DRAGON_ULT, label: "U", cores: 1 }] },
        opp: {},
    },
    steps(t) {
        t.state.players[t.me].trashCores = 5
        t.act("me", { type: "nextPhase" })
        answers(t)
        const p = t.state.players[t.me]
        const dragons = t.inst("ス").cores + t.inst("U").cores + t.inst("本体").cores
        assert(p.trashCores === 0 && dragons === 3 + 5, "トラッシュのコアすべてが竜人に置かれた")
        assert(t.inst("別").cores === 1, "竜人でないスピリットには置かない")
    },
    expect: [],
    ignore,
})

for (const withSpirit of [true, false]) {
    console.log(`=== 034-1：フィールドからライフへ。${withSpirit ? "スピリットのコアから置く" : "アルティメットのコアだけなら置けない"} ===`)
    scenario({
        name: `u02-034-${withSpirit}`,
        start: { turn: "me", phase: "main", me: { life: 3, spirits: withSpirit ? [{ card: VAN, label: "ス", cores: 2 }] : [], ultimates: [{ card: DRAGON_ULT, label: "U", cores: 3 }] }, opp: {} },
        steps(t) {
            resolveAction(t.state, t.me, null, { type: "placeCores", from: ["field"], to: "life", count: 1, excludeUltimate: true })
            assert(t.state.players[t.me].life === (withSpirit ? 4 : 3), "ライフ")
            assert(t.inst("U").cores === 3, "アルティメットのコアは動かない")
        },
        expect: [],
        ignore,
    })
}

for (const life of [4, 5]) {
    console.log(`=== 050-4：ライフ${life}からボイドのコア3個を置く（最大5） ===`)
    scenario({
        name: `u02-maxlife-${life}`,
        start: { turn: "me", phase: "main", me: { life }, opp: {} },
        steps(t) {
            resolveAction(t.state, t.me, null, { type: "placeCores", from: "void", to: "life", count: 3, maxLife: 5 })
            assert(t.state.players[t.me].life === 5, "ライフは5まで")
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1209）")
