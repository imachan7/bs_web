// smoke パート1239（BS27 u10：nextAttack 予約（059-3）・合体スピリット破壊判定 lastCombined（060-3））
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const CHEEDAS = "BS27-059"
const COUGAR = "BS27-049" // 次代・コスト4
const PHOENIX = "BS27-060"
const NON_JIDAI_ULT = "TEST-U10-NON-JIDAI"
const COST3 = "BS01-002" // コスト3
const COST5 = "TEST-U10-COST5"
const VAN = "BS01-002"
const BRAVE = "BS04-063" // コスト4ブレイヴ

CARD_DB.set(NON_JIDAI_ULT, { ...getCard(COUGAR), cardId: NON_JIDAI_ULT, name: "非次代U", family: ["古竜"], cost: 4 } as never)
CARD_DB.set(COST5, { ...getCard(VAN), cardId: COST5, name: "コスト5", cost: 5 } as never)
assert(getCard(CHEEDAS).name === "獣将チーダス" && getCard(PHOENIX).name === "アルティメット・フェニックス・ゴレム", "カードの確認")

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

console.log("=== 059-3 動く：ヒット後、次にアタックする次代アルティメットが+2でコスト5にヒット（Q19247） ===")
scenario({
    name: "u10-059-3-hit",
    start: {
        turn: "me",
        phase: "attack",
        interactive: true,
        me: {
            ultimates: [
                { card: CHEEDAS, cores: 3, label: "チーダス" },
                { card: COUGAR, cores: 3, label: "クーガー" },
            ],
        },
        // 先頭がデッキの上：1枚目（チーダス用）COST3、2枚目（クーガー用）COST5
        opp: { deck: [COST3, COST5] },
    },
    steps(t) {
        const handBefore = t.state.players[t.me].hand.length
        t.act("me", { type: "attack", instanceId: t.id("チーダス") })
        answers(t)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        // 2回目のアタック：クーガー（元コスト4 → +2で6、コスト5にヒットして2ドロー）
        t.act("me", { type: "attack", instanceId: t.id("クーガー") })
        answers(t)
        assert(t.state.players[t.me].hand.length === handBefore + 2, "コスト+2がアタック時Uトリガー判定より前に効いて2ドロー")
    },
    expect: [],
    ignore,
})

console.log("=== 059-3 動かない：次代でないアルティメットがアタックしてもコスト+2されない ===")
scenario({
    name: "u10-059-3-non-jidai",
    start: {
        turn: "me",
        phase: "attack",
        interactive: true,
        me: {
            ultimates: [
                { card: CHEEDAS, cores: 3, label: "チーダス" },
                { card: NON_JIDAI_ULT, cores: 3, label: "非次代" },
            ],
        },
        opp: { deck: [COST3, COST5] },
    },
    steps(t) {
        const handBefore = t.state.players[t.me].hand.length
        t.act("me", { type: "attack", instanceId: t.id("チーダス") })
        answers(t)
        t.closeFlash()
        t.act("opp", { type: "takeLife" })
        t.act("me", { type: "attack", instanceId: t.id("非次代") })
        answers(t)
        assert(t.state.players[t.me].hand.length === handBefore, "次代でないため+2されずコスト5でヒットしない")
    },
    expect: [],
    ignore,
})

for (const combined of [true, false]) {
    console.log(`=== 060-3：${combined ? "合体スピリット破壊でライフ1減" : "非合体スピリット破壊ではライフ減らず"} ===`)
    scenario({
        name: `u10-060-3-${combined}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { ultimates: [{ card: PHOENIX, cores: 3, label: "フェニックス" }] },
            opp: {
                deck: [COST3],
                spirits: [combined ? { card: VAN, brave: { card: BRAVE }, label: "的" } : { card: VAN, label: "的" }],
            },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("フェニックス") })
            answers(t)
            assert(t.state.players[t.opp].life === (combined ? 4 : 5), "合体時のみライフ減少")
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1239）")
