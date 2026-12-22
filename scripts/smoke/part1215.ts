// smoke パート1215（BS26 u08：破壊時のコスト欄の追加＝相手のデッキ破棄・相手のアルティメットのコア・種別の複数指定）
import { assert, getCard, resolveAction } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { destroySpirit } from "../../server/src/logic/removal"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const SURVIVOR = "BS26-009" // スモッグシープ（相手の効果で破壊されたとき、相手のアルティメットのコアを払って残る）
const MILL_SURVIVOR = "BS26-040" // 防人ヌビア（相手の効果で破壊されたとき、相手のデッキを5枚破棄して残る）
const PURPLE_SURVIVOR = "BS26-013" // ボーン・リッター（破壊時、デッキの上が紫のスピリット/ブレイヴなら疲労状態で残る）
const PURPLE_BRAVE = "BS26-054" // 魔星鎧フライビート（紫のブレイヴ）
const PURPLE_MAGIC = "BS17-075" // 紫のマジック（残らない側）
const VANILLA = "BS01-008" // 効果の無いスピリット（デッキの中身）
const ULT = "TEST-U08-ULT"
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "コアを払える相手のアルティメット", effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
assert(getCard(SURVIVOR).name === "スモッグシープ" && getCard(MILL_SURVIVOR).name === "防人ヌビア", "カードの確認")
assert(getCard(PURPLE_BRAVE).type === "brave" && getCard(PURPLE_MAGIC).type === "magic", "紫のブレイヴ・紫のマジックの確認")

// 選択待ちには「する」側で答える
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

// 相手の効果で破壊する（DestroyContext の sourcePid が相手）
function destroyByOpponentEffect(t: ScenarioCtx, label: string): void {
    destroySpirit(t.state, t.me, t.id(label), "destroy", { sourcePid: t.opp, sourceType: "spirit" })
    answers(t)
}

// 動く：相手のアルティメットにコアがあれば、そのコア1個を相手のリザーブに置いて残る
scenario({
    name: "u08-009-works",
    start: {
        turn: "opp",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: SURVIVOR, label: "守り" }] },
        opp: { ultimates: [{ card: ULT, label: "相手U", cores: 2 }] },
    },
    steps(t) {
        const oppReserve = t.state.players[t.opp].reserve
        destroyByOpponentEffect(t, "守り")
        const kept = t.state.players[t.me].field.spirits.find((s) => s.instanceId === t.id("守り"))
        assert(kept !== undefined && kept.isRested, "相手のアルティメットのコアを払えば、疲労状態で残る")
        assert(t.state.players[t.opp].field.ultimates[0]!.cores === 1, "払ったコアは相手のアルティメットから1個減る")
        assert(t.state.players[t.opp].reserve === oppReserve + 1, "払ったコアは相手のリザーブに置かれる")
    },
    expect: [],
    ignore,
})

// 動かない：相手のアルティメットがいなければ払えず、破壊される
scenario({
    name: "u08-009-none",
    start: {
        turn: "opp",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: SURVIVOR, label: "守り" }] },
        opp: {},
    },
    steps(t) {
        destroyByOpponentEffect(t, "守り")
        assert(!t.state.players[t.me].field.spirits.some((s) => s.instanceId === t.id("守り")), "相手のアルティメットがいなければ破壊される")
    },
    expect: [],
    ignore,
})

// 動く：相手のデッキを5枚破棄して、同じ状態（回復のまま）で残る
scenario({
    name: "u08-040-works",
    start: {
        turn: "opp",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: MILL_SURVIVOR, label: "守り" }] },
        opp: { deck: Array.from({ length: 5 }, () => VANILLA) },
    },
    steps(t) {
        destroyByOpponentEffect(t, "守り")
        const kept = t.state.players[t.me].field.spirits.find((s) => s.instanceId === t.id("守り"))
        assert(kept !== undefined && !kept.isRested, "相手のデッキ5枚を破棄すれば、同じ状態（回復）で残る")
        assert(t.state.players[t.opp].deck.length === 0, "相手のデッキ5枚が破棄された")
    },
    expect: [],
    ignore,
})

// 動かない：相手のデッキが4枚しか無ければ払えず、破壊される
scenario({
    name: "u08-040-short",
    start: {
        turn: "opp",
        phase: "attack",
        interactive: true,
        me: { spirits: [{ card: MILL_SURVIVOR, label: "守り" }] },
        opp: { deck: Array.from({ length: 4 }, () => VANILLA) },
    },
    steps(t) {
        destroyByOpponentEffect(t, "守り")
        assert(!t.state.players[t.me].field.spirits.some((s) => s.instanceId === t.id("守り")), "相手のデッキが足りなければ破壊される")
        assert(t.state.players[t.opp].deck.length === 4, "足りないときは相手のデッキを破棄しない")
    },
    expect: [],
    ignore,
})

// 紫のブレイヴが1枚目なら残る（種別の複数指定）／紫のマジックなら残らない
for (const top of [PURPLE_BRAVE, PURPLE_MAGIC]) {
    scenario({
        name: `u08-013-${top}`,
        start: {
            turn: "opp",
            phase: "attack",
            interactive: true,
            me: { spirits: [{ card: PURPLE_SURVIVOR, label: "守り" }], deck: [top, VANILLA] },
            opp: {},
        },
        steps(t) {
            destroyByOpponentEffect(t, "守り")
            const alive = t.state.players[t.me].field.spirits.some((s) => s.instanceId === t.id("守り"))
            assert(alive === (top === PURPLE_BRAVE), top === PURPLE_BRAVE ? "紫のブレイヴを破棄すれば残る" : "紫のマジックでは残らない")
        },
        expect: [],
        ignore,
    })
}

const T5 = "TEST-U08-C5"
const T6 = "TEST-U08-C6"
for (const [id, cost] of [[T5, 5], [T6, 6]] as const) CARD_DB.set(id, { ...getCard(VANILLA), cardId: id, name: `闘神コスト${cost}`, cost, family: getCard("BS26-041").family, effects: [] } as never)
for (const lv2 of [true, false]) {
    console.log(`=== 041-2：${lv2 ? "Lv2はコスト5と6を1体ずつ召喚してから自分を破壊する" : "Lv1は1体だけ"} ===`)
    scenario({
        name: `u08-041-${lv2}`,
        start: { turn: "me", phase: "attack", interactive: true, me: { spirits: [{ card: "BS26-041", label: "副船長", cores: lv2 ? 5 : 1 }], hand: [T5, T6, T5] }, opp: {} },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("副船長") })
            t.closeFlash()
            t.act("opp", { type: "takeLife" })
            answers(t)
            const ids = t.state.players[t.me].field.spirits.map((s) => s.cardId)
            assert(ids.filter((id) => id === T5 || id === T6).length === (lv2 ? 2 : 1), `召喚した数（${ids.join("・")}）`)
            assert(!ids.includes("BS26-041"), "最後に副船長は破壊される")
        },
        expect: [],
        ignore,
    })
}

for (const accept of [true, false]) {
    console.log(`=== 070-2：${accept ? "ライフのコア1個を置けば回復状態で残る" : "断れば消滅する"} ===`)
    scenario({
        name: `u08-070-${accept}`,
        start: { turn: "opp", phase: "main", interactive: true, me: { nexuses: [{ card: "BS26-070", cores: 3 }], spirits: [{ card: VANILLA, label: "守り", rested: true }] }, opp: {} },
        steps(t) {
            // 消滅させる効果の発生源はアルティメット（BS24-038 では残れない場合）
            resolveAction(t.state, t.opp, null, { type: "removeCores", from: ["spirit"], target: "one", count: 1 }, t.id("守り"), [], "ultimate")
            for (let i = 0; i < 5 && t.state.pendingChoice; i++) t.act(t.state.pendingChoice.pid === t.me ? "me" : "opp", { type: "resolveChoice", ...(t.state.pendingChoice.kind === "option" ? { option: accept ? "1" : "0" } : { instanceId: t.state.pendingChoice.candidates[0]! }) })
            const kept = t.state.players[t.me].field.spirits[0]
            assert((kept !== undefined && !kept.isRested) === accept, "回復状態で残るか")
            assert(t.state.players[t.me].life === (accept ? 4 : 5), "ライフ")
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1215）")
