// smoke パート1285（#834：【毒刃】の下のカードを、合体・分離・戻すときにルールQ&Aどおり扱う。Q889〜Q892）
import { assert, getCard } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { attachBrave, detachBraveByEffect } from "../../server/src/logic/brave"
import { destroySpirit } from "../../server/src/logic/removal"
import { returnSpiritToDeckTop, returnSpiritToHand } from "../../server/src/logic/bounce"

const VAN = "BS01-002"
const GEKKO = "BS12-055"
assert(getCard(VAN).name === "ロクケラトプス" && getCard(GEKKO).name === "ゲッコ・グライダー", "カードの確認")

const ignore = /.*/

console.log("=== Q889：下にカードがあるスピリットが手札に戻るとき、下のカードは手札に戻らず表向きでトラッシュへ ===")
scenario({
    name: "q889-hand",
    start: {
        me: { spirits: [{ card: VAN, label: "対象" }] },
    },
    steps(t: ScenarioCtx) {
        t.inst("対象").underCards = [VAN, VAN]
        returnSpiritToHand(t.state, t.me, t.inst("対象"))
        assert(t.state.players[t.me].hand.length === 1, "手札に戻ったのはスピリット1枚だけ")
        assert(t.state.players[t.me].hand[0] === VAN, "手札のカードはスピリット自身")
        assert(t.state.players[t.me].trashCards.length === 2, "下のカード2枚がトラッシュへ")
        assert(t.state.players[t.me].trashCards.every((c) => c === VAN), "トラッシュの下のカード")
    },
    expect: [],
    ignore,
})

console.log("=== Q889：下にカードがあるスピリットがデッキの上に戻るときも、下のカードはトラッシュへ ===")
scenario({
    name: "q889-deck",
    start: {
        me: { spirits: [{ card: VAN, label: "対象" }] },
    },
    steps(t: ScenarioCtx) {
        t.inst("対象").underCards = [VAN, VAN]
        returnSpiritToDeckTop(t.state, t.me, t.inst("対象"))
        assert(t.state.players[t.me].deck[0] === VAN, "デッキの上に戻ったのはスピリット自身")
        assert(t.state.players[t.me].hand.length === 0, "下のカードは手札に戻らない")
        assert(t.state.players[t.me].trashCards.length === 2, "下のカード2枚がトラッシュへ")
    },
    expect: [],
    ignore,
})

console.log("=== Q890：下にカードがあるスピリット状態のブレイヴが合体したら、下のカードは合体したスピリットの下へ ===")
scenario({
    name: "q890-combine",
    start: {
        me: { spirits: [{ card: VAN, label: "ホスト" }, { card: GEKKO, label: "ブレイヴ" }] },
    },
    steps(t: ScenarioCtx) {
        const host = t.inst("ホスト")
        const brave = t.inst("ブレイヴ")
        brave.underCards = [VAN]
        attachBrave(t.state, t.me, host, brave)
        assert((host.underCards ?? []).length === 1, "合体したスピリットの下にカード1枚")
        assert(host.underCards?.[0] === VAN, "移ったカード")
        assert((brave.underCards ?? []).length === 0, "ブレイヴの個体には下のカードが残らない")
        assert(t.state.players[t.me].field.combinedBraves.some((b) => b.instanceId === brave.instanceId), "ブレイヴは合体している")
    },
    expect: [],
    ignore,
})

console.log("=== Q891：下にカードがある合体スピリットが分離したら、下のカードは合体していたスピリットの下に残る ===")
scenario({
    name: "q891-separate",
    start: {
        me: { spirits: [{ card: VAN, label: "ホスト", brave: { card: GEKKO, label: "ブレイヴ" } }] },
    },
    steps(t: ScenarioCtx) {
        const host = t.inst("ホスト")
        const brave = t.inst("ブレイヴ")
        host.underCards = [VAN, VAN]
        detachBraveByEffect(t.state, t.me, host, brave)
        assert((host.underCards ?? []).length === 2, "分離してもホストの下にカード2枚が残る")
        assert((brave.underCards ?? []).length === 0, "分離したブレイヴの下にカードは付かない")
        assert(t.state.players[t.me].field.spirits.some((s) => s.instanceId === brave.instanceId), "ブレイヴはスピリット状態で場に残る")
    },
    expect: [],
    ignore,
})

console.log("=== Q892：下にカードがある合体スピリットが破壊されブレイヴを残すとき、下のカードは破壊されたスピリットと一緒にトラッシュへ ===")
scenario({
    name: "q892-destroy-keep",
    start: {
        me: { spirits: [{ card: VAN, label: "ホスト", brave: { card: GEKKO, label: "ブレイヴ" } }] },
    },
    steps(t: ScenarioCtx) {
        const host = t.inst("ホスト")
        const brave = t.inst("ブレイヴ")
        host.underCards = [VAN]
        destroySpirit(t.state, t.me, host.instanceId)
        assert(t.state.players[t.me].trashCards.length === 2, "破壊されたスピリットと下のカード1枚がトラッシュへ")
        assert(t.state.players[t.me].field.spirits.some((s) => s.instanceId === brave.instanceId), "ブレイヴはスピリット状態で場に残る")
        assert((brave.underCards ?? []).length === 0, "残ったブレイヴの下にカードは残らない")
    },
    expect: [],
    ignore,
})

console.log("すべてのチェックに合格しました 🎉（part1285）")
