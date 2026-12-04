// smoke パート1216（BS26 u09：相手のアルティメットのコストを下げる（X01-2。costDelta の target:"opponentAll"））
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instBaseCost } from "../../shared/rules/level"
import { scenario } from "./scenario"

const SHIRO = "BS26-X01"
const VAN = "BS01-002"
const ULT = "TEST-U09-ULT"
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "コスト7の効果無しU", cost: 7, effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
assert(getCard(SHIRO).name === "殻法師シロカブト" && getCard(VAN).type === "spirit", "カードの確認")

const ignore = /.*/
const NEX = "BS26-071"
const QUEEN = "BS26-016"
const DRAGO = "BS26-002"
const CRAB = "BS26-X07"
const BRAVE = "BS10-063"
const DRAGO_BRAVE = "BS10-077" // 合体条件コスト4以上
const DIRECT_OTHER = "BS24-079"
const HOST = "TEST-U09-HOST"
CARD_DB.set(HOST, { ...getCard(VAN), cardId: HOST, name: "コスト8の効果無し", cost: 8, levels: [{ level: 1, cores: 1, bp: 15000 }] } as never)
assert(getCard(NEX).name === "雷海域" && getCard(QUEEN).name === "クィーン・ナイトメア" && getCard(DRAGO).name === "ドラゴ・スピーダー" && getCard(CRAB).name === "巨蟹星鎧ブレイヴキャンサー", "カードの確認2")

// 相手のアタックステップの間だけ、相手のアルティメットのコストが2下がる。相手のスピリットは下がらない
for (const oppTurn of [true, false]) {
    console.log(`=== X01-2：${oppTurn ? "相手のアタックステップ中は相手のアルティメットのコストが-2" : "自分のアタックステップ中は下がらない"} ===`)
    scenario({
        name: `u09-x01-2-${oppTurn}`,
        start: {
            turn: oppTurn ? "opp" : "me",
            phase: "attack",
            interactive: true,
            me: { spirits: [{ card: SHIRO, label: "殻" }] },
            opp: { ultimates: [{ card: ULT, label: "相手ア" }], spirits: [{ card: VAN, label: "相手ス" }] },
        },
        steps(t) {
            const ult = t.state.players[t.opp].field.ultimates[0]!
            const sp = t.state.players[t.opp].field.spirits[0]!
            assert(instBaseCost(ult) === (oppTurn ? 5 : 7), "相手のアルティメットのコスト")
            assert(instBaseCost(sp) === getCard(VAN).cost, "相手のスピリットのコストは変わらない")
        },
        expect: [],
        ignore,
    })
}

// 071-2：相手のアルティメットのアタックにだけ、Lv2 のこのネクサスごとにリザーブのコア2個を払わせる（Q22609 は合計）
for (const [nexusCount, ultAttacker] of [[1, true], [2, true], [1, false]] as const) {
    console.log(`=== 071-2：ネクサス${nexusCount}つ・${ultAttacker ? "アルティメット" : "スピリット"}のアタック ===`)
    scenario({
        name: `u09-071-2-${nexusCount}-${ultAttacker}`,
        start: {
            turn: "opp",
            phase: "attack",
            me: { nexuses: Array.from({ length: nexusCount }, (_, i) => ({ card: NEX, label: `雷${i}`, cores: 1 })) },
            opp: ultAttacker ? { ultimates: [{ card: ULT, label: "攻撃役" }] } : { spirits: [{ card: VAN, label: "攻撃役" }] },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            assert(t.state.players[t.opp].reserve === 10 - (ultAttacker ? 2 * nexusCount : 0), "払ったコアの数")
        },
        expect: [],
        ignore,
    })
}
console.log("=== 071-2：リザーブが足りなければアルティメットはアタックできない ===")
scenario({
    name: "u09-071-2-short",
    start: { turn: "opp", phase: "attack", me: { nexuses: [{ card: NEX, label: "雷", cores: 1 }] }, opp: { reserve: 1, ultimates: [{ card: ULT, label: "攻撃役" }] } },
    steps(t) {
        t.actRejected("opp", { type: "attack", instanceId: t.id("攻撃役") })
    },
    expect: [],
    ignore,
})

// 002-2：includeUltimate のときだけ、回復状態のアルティメットを指定できる
for (const [rested, own] of [[false, true], [true, true], [false, false]] as const) {
    console.log(`=== 002-2：${own ? "ドラゴ・スピーダー" : "欄の無い既存の指定アタック"}で${rested ? "疲労" : "回復"}状態のアルティメットを指定 ===`)
    scenario({
        name: `u09-002-2-${rested}-${own}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: own ? DRAGO : HOST, label: "攻撃役", cores: 2, brave: { card: own ? DRAGO_BRAVE : DIRECT_OTHER } }] },
            opp: { ultimates: [{ card: ULT, label: "相手ア", rested }] },
        },
        steps(t) {
            const attack = { type: "attack" as const, instanceId: t.id("攻撃役"), targetSpiritInstanceId: t.id("相手ア") }
            if (rested || !own) return t.actRejected("me", attack)
            t.act("me", attack)
            assert(t.state.battle?.blockerInstanceId === t.id("相手ア"), "指定したアルティメットがブロックした扱いになる")
            t.closeFlash()
            assert(t.state.players[t.opp].field.ultimates.length === 0, "指定したアルティメットがバトルして破壊された")
        },
        expect: [],
        ignore,
    })
}

// 016-2：アルティメットがブロックするときだけライフのコア1個をリザーブへ。この支払いのライフ減少ではバーストが発動しない
for (const [kind, life] of [["ult", 5], ["spirit", 5], ["ult", 1]] as const) {
    console.log(`=== 016-2：${kind === "ult" ? "アルティメット" : "スピリット"}がライフ${life}でブロック ===`)
    scenario({
        name: `u09-016-2-${kind}-${life}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: QUEEN, label: "攻撃役", cores: 2, brave: { card: BRAVE } }] },
            opp: { life, burst: "SD06-016", ...(kind === "ult" ? { ultimates: [{ card: ULT, label: "壁" }] } : { spirits: [{ card: VAN, label: "壁" }] }) },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            const opp = t.state.players[t.opp]
            if (kind === "spirit") return assert(opp.life === 5 && opp.reserve === 10, "スピリットは何も払わない")
            assert(opp.life === life - 1 && opp.reserve === 11, "ライフのコア1個がリザーブへ")
            if (life === 1) assert(t.state.winner === t.me, "ライフ1で払うと0になり負ける")
            else assert(opp.burst === "SD06-016" && !t.state.pendingChoice, "この支払いではバーストが発動しない")
        },
        expect: [],
        ignore,
    })
}

// X07-2：スピリット2体か、アルティメット2体。混ぜてそろえることはできない
for (const [blockers, ok] of [[["ult", "ult"], true], [["spirit", "spirit"], true], [["ult", "spirit"], false]] as const) {
    console.log(`=== X07-2：${blockers.join("＋")}でブロック ===`)
    const unit = (k: string, i: number) => ({ card: k === "ult" ? ULT : VAN, label: `壁${i}` })
    scenario({
        name: `u09-x07-2-${blockers.join("-")}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: HOST, label: "攻撃役", brave: { card: CRAB } }] },
            opp: {
                ultimates: blockers.flatMap((k, i) => (k === "ult" ? [unit(k, i)] : [])),
                spirits: blockers.flatMap((k, i) => (k === "spirit" ? [unit(k, i)] : [])),
            },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            // 混ぜた組は、どちらから宣言しても種別ごとの体数がそろわず、1体目から拒否される
            if (!ok) {
                t.actRejected("opp", { type: "block", instanceId: t.id("壁0") })
                return t.actRejected("opp", { type: "block", instanceId: t.id("壁1") })
            }
            t.act("opp", { type: "block", instanceId: t.id("壁0") })
            t.act("opp", { type: "block", instanceId: t.id("壁1") })
            assert(t.state.battle?.blockerInstanceId != null, "2体そろってブロックが成立する")
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1216）")
