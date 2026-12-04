// smoke パート1214（BS26 u07：この効果で消滅した個体の記録（014-1・074-2・X06-1）・アルティメットに破壊されたとき（012-2）・同時疲労した自アルティメットの回復（011-1））
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const KIL = "BS26-014"
const DRAIN = "BS26-074"
const PISCES = "BS26-X06"
const LYNX = "BS26-012"
const JBACK = "BS26-011"
const VAN = "BS01-002"
const ULT1 = "TEST-U07-ULT1" // 1コアで維持コア割れするアルティメット
const SAMEULT = "TEST-U07-SAMEULT" // リンクスモーカーと同じBP（相打ち）
const BIGULT = "TEST-U07-BIGULT"
const COST5 = "TEST-U07-COST5"
const COST4 = "TEST-U07-COST4"
const EXH = "TEST-U07-EXH"
const HOST = "TEST-U07-HOST"
CARD_DB.set(ULT1, { ...getCard("SD28-008"), cardId: ULT1, name: "効果の無いU", effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
CARD_DB.set(BIGULT, { ...getCard("SD28-008"), cardId: BIGULT, name: "強いU", effects: [], levels: [{ level: 3, cores: 1, bp: 30000 }] } as never)
CARD_DB.set(SAMEULT, { ...getCard("SD28-008"), cardId: SAMEULT, name: "同BPのU", effects: [], levels: [{ level: 3, cores: 1, bp: getCard(LYNX).levels[0]?.bp }] } as never)
CARD_DB.set(COST5, { ...getCard(VAN), cardId: COST5, name: "コスト5", cost: 5, effects: [] } as never)
CARD_DB.set(COST4, { ...getCard(VAN), cardId: COST4, name: "コスト4", cost: 4, effects: [] } as never)
CARD_DB.set(HOST, { ...getCard(VAN), cardId: HOST, name: "BP15000", levels: [{ level: 1, cores: 1, bp: 15000 }], effects: [] } as never)
CARD_DB.set(EXH, { ...getCard("BS26-072"), cardId: EXH, name: "全アルティメット疲労", cost: 1, effects: [{ id: `${EXH}-e1`, kind: "magic", timing: "main", action: { type: "exhaust", all: true, filter: { kinds: ["ultimate"] } } }] } as never)
assert(getCard(KIL).name === "冥騎士キルメデス" && getCard(DRAIN).name === "コアドレイン" && getCard(PISCES).name === "双魚星鎧ブレイヴピスケス" && getCard(LYNX).name === "リンクスモーカー" && getCard(JBACK).name === "ジーバック・アーマー", "カードの確認")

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

for (const vanish of [true, false]) {
    console.log(`=== 014-1：${vanish ? "消滅したスピリットをデッキの上に戻す" : "コアが残れば何も起きない"} ===`)
    scenario({
        name: `u07-014-${vanish}`,
        start: { turn: "me", phase: "main", interactive: true, me: { hand: [KIL] }, opp: { spirits: [{ card: VAN, label: "標的", cores: vanish ? 1 : 2 }] } },
        steps(t) {
            const deckBefore = t.state.players[t.opp].deck.length
            t.act("me", { type: "summon", handIndex: 0 })
            answers(t)
            const p = t.state.players[t.opp]
            assert(p.field.spirits.length === (vanish ? 0 : 1), "標的の在否")
            assert(p.deck.length === deckBefore + (vanish ? 1 : 0), "デッキの上に戻った")
            assert(p.trashCards.length === 0, "トラッシュには行かない")
        },
        expect: [],
        ignore,
    })
}

for (const cost of [5, 4]) {
    console.log(`=== 074-2：コスト${cost}のスピリットが消滅すると${cost >= 5 ? "ライフに置く" : "置かない"} ===`)
    scenario({
        name: `u07-074-${cost}`,
        start: { turn: "me", phase: "main", interactive: true, me: { hand: [DRAIN] }, opp: { spirits: [{ card: cost === 5 ? COST5 : COST4, label: "標的", cores: 1 }] } },
        steps(t) {
            t.state.players[t.me].trashCores = 1
            const life = t.state.players[t.me].life
            t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
            answers(t)
            assert(t.state.players[t.opp].field.spirits.length === 0, "消滅した")
            assert(t.state.players[t.me].life === life + (cost >= 5 ? 1 : 0), "ライフ")
        },
        expect: [],
        ignore,
    })
}

for (const ult of [true, false]) {
    console.log(`=== X06-1：${ult ? "消滅したアルティメットの体数だけ引く" : "スピリットだけの消滅では引かない"} ===`)
    scenario({
        name: `u07-x06-${ult}`,
        start: {
            turn: "me",
            phase: "main",
            interactive: true,
            me: { hand: [PISCES] },
            opp: { spirits: [{ card: VAN, label: "スピリット", cores: 1 }], ...(ult ? { ultimates: [{ card: ULT1, label: "U1" }, { card: ULT1, label: "U2" }] } : {}) },
        },
        steps(t) {
            t.act("me", { type: "summon", handIndex: 0 })
            answers(t)
            const p = t.state.players[t.opp]
            assert(p.field.spirits.length === 0 && p.field.ultimates.length === 0, "全員消滅")
            assert(t.state.players[t.me].hand.length === (ult ? 2 : 0), `引いた枚数（手札${t.state.players[t.me].hand.length}）`)
        },
        expect: [],
        ignore,
    })
}

for (const ult of [BIGULT, SAMEULT, undefined]) {
    console.log(`=== 012-2：${ult ? `相手のアルティメットに破壊されると2枚破棄（${getCard(ult).name}）` : "相手のスピリットなら1枚だけ"} ===`)
    scenario({
        name: `u07-012-${ult}`,
        start: {
            turn: "opp",
            phase: "attack",
            interactive: true,
            me: { spirits: [{ card: LYNX, label: "壁" }] },
            opp: { hand: [VAN, VAN, VAN], ...(ult ? { ultimates: [{ card: ult, label: "攻撃役" }] } : { spirits: [{ card: HOST, label: "攻撃役" }] }) },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("me", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            answers(t)
            assert(t.state.players[t.me].field.spirits.length === 0, "壁が破壊された")
            assert(t.state.players[t.opp].hand.length === (ult ? 1 : 2), `相手の手札（${t.state.players[t.opp].hand.length}）`)
        },
        expect: [],
        ignore,
    })
}

for (const byEffect of [true, false]) {
    console.log(`=== 011-1：${byEffect ? "相手の効果で同時に疲労した2体が1回の支払いで回復する" : "自分のアタックによる疲労では働かない"} ===`)
    scenario({
        name: `u07-011-${byEffect}`,
        start: {
            turn: byEffect ? "opp" : "me",
            phase: byEffect ? "main" : "attack",
            interactive: true,
            me: { spirits: [{ card: JBACK, label: "ジーバック" }], ultimates: [{ card: ULT1, label: "U1" }, { card: ULT1, label: "U2" }] },
            opp: { hand: byEffect ? [EXH] : [], spirits: [{ card: VAN, label: "標的", cores: 3 }] },
        },
        steps(t) {
            const target = t.inst("標的")
            if (byEffect) t.act("opp", { type: "castMagic", handIndex: 0 })
            else t.act("me", { type: "attack", instanceId: t.id("U1") })
            answers(t)
            const ults = t.state.players[t.me].field.ultimates
            if (byEffect) {
                assert(ults.every((u) => !u.isRested), "2体とも回復した")
                assert(target.cores === 2, `標的のコアが1個減った（${target.cores}）`)
            } else {
                assert(ults.find((u) => u.instanceId === t.id("U1"))!.isRested, "アタックで疲労したU1は回復しない")
                assert(target.cores === 3, "標的のコアは減らない")
            }
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1214）")
