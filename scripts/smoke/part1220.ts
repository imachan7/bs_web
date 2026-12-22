// smoke パート1220（BS26 u13：トラッシュからの配置（063-2）・「疲労するたび」（077）・シンボルの差（CP14-X10））
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const SCORP = "BS26-063"
const WINDS = "BS26-077"
const TAURUS = "CP14-X10"
const VAN = "BS01-002"
const NEX = "BS17-071" // 開かれた岩扉（青ネクサス）
const ULT = "TEST-U13-ULT"
const HOST = "TEST-U13-HOST"
const WALL = "TEST-U13-WALL"
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "効果の無いU", effects: [], levels: [{ level: 3, cores: 1, bp: 1000 }] } as never)
CARD_DB.set(HOST, { ...getCard(VAN), cardId: HOST, name: "コスト8の効果無し", cost: 8, levels: [{ level: 1, cores: 1, bp: 15000 }] } as never)
CARD_DB.set(WALL, { ...getCard(VAN), cardId: WALL, name: "コスト4の効果無し", cost: 4, effects: [] } as never)
assert(getCard(SCORP).name === "天蠍星鎧ブレイヴスコーピオン" && getCard(WINDS).name === "アルティメットウィンド" && getCard(TAURUS).name === "金牛星鎧ブレイヴタウラス", "カードの確認")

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

for (const combined of [false, true]) {
    console.log(`=== 063-2：${combined ? "合体中に破壊されたら配置しない（Q20412）" : "トラッシュに2枚しか無ければ2枚とも配置する"} ===`)
    scenario({
        name: `u13-063-2-${combined}`,
        start: {
            turn: "opp",
            phase: "attack",
            interactive: true,
            me: { spirits: [combined ? { card: WALL, label: "壁", brave: { card: SCORP } } : { card: SCORP, label: "壁" }], trash: [NEX, NEX] },
            opp: { spirits: [{ card: HOST, label: "攻撃役" }] },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("me", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            answers(t)
            assert(t.state.players[t.me].field.nexuses.length === (combined ? 0 : 2), "配置した枚数")
        },
        expect: [],
        ignore,
    })
}

for (const ult of [true, false]) {
    console.log(`=== 077：${ult ? "自分のアルティメットが疲労すると相手のスピリットが疲労する" : "自分のスピリットの疲労には反応しない"} ===`)
    scenario({
        name: `u13-077-${ult}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { hand: [WINDS], ...(ult ? { ultimates: [{ card: ULT, label: "攻撃役" }] } : { spirits: [{ card: VAN, label: "攻撃役" }] }) },
            opp: { spirits: [{ card: VAN, label: "相手ス" }] },
        },
        steps(t) {
            const target = t.state.players[t.opp].field.spirits[0]!
            t.state.phase = "main"
            t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
            answers(t)
            t.state.phase = "attack"
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            answers(t)
            assert(target.isRested === ult, "相手のスピリットの疲労")
        },
        expect: [],
        ignore,
    })
}

for (const ult of [true, false]) {
    console.log(`=== CP14-X10：${ult ? "アルティメットにもブロックさせ、" : ""}シンボルの差だけライフが減る ===`)
    scenario({
        name: `u13-cp14x10-${ult}`,
        start: {
            turn: "me",
            phase: "attack",
            me: { spirits: [{ card: HOST, label: "攻撃役", brave: { card: TAURUS } }] },
            opp: ult ? { ultimates: [{ card: ULT, label: "壁" }] } : { spirits: [{ card: VAN, label: "壁" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.actRejected("opp", { type: "takeLife" })
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            assert(t.state.players[t.opp].life === 4, "シンボル2対1で1つ減る")
            assert(t.state.players[t.me].field.combinedBraves.length === 1, "ブレイヴは合体したまま")
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1220）")
