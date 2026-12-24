// smoke パート1218（BS26 u11：相手のデッキの上を見る（021-1）・破壊されたスピリットのコスト未満をオープンから召喚（067-1））
import { assert, getCard, resolveAction } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { CARD_DB, viewFor } from "../../server/src/logic/GameState"

const PEEK = "BS26-021"
const NEX = "BS26-067"
const GREEN_SPIRIT_3 = "BS01-058" // 緑・コスト3（召喚できる）
const GREEN_SPIRIT_4 = "BS06-032" // 緑・コスト4（破棄される）
const HOST = "TEST-U11-HOST"
const VAN = "BS01-002"
assert(getCard(PEEK).name === "北風の狼ボレアースウルフ" && getCard(NEX).name === "アルバ大草原", "カードの確認")
assert(getCard(GREEN_SPIRIT_3).cost === 3 && getCard(GREEN_SPIRIT_4).cost === 4, "オープンさせるカードのコスト")
// 相手の攻撃役（BP 15000。緑のスピリットは必ずバトルで破壊される）
CARD_DB.set(HOST, { ...getCard(VAN), cardId: HOST, name: "コスト8の効果無し", cost: 8, levels: [{ level: 1, cores: 1, bp: 15000 }] } as never)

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

// 新しい部品：peekOpponentDeckTop（見るだけ・持ち主の PlayerView にだけ返す・デッキが変わったら返さない）
for (const empty of [false, true]) {
    console.log(`=== 021-1の部品：${empty ? "相手のデッキが0枚なら見るものが無い" : "相手のデッキの上は持ち主だけが見え、上が変わると返さない"} ===`)
    scenario({
        name: `u11-peek-${empty}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: {},
            opp: empty ? { deck: [] } : { deck: [GREEN_SPIRIT_3, GREEN_SPIRIT_4] },
        },
        steps(t) {
            resolveAction(t.state, t.me, null, { type: "peekOpponentDeckTop" }, undefined, [], "magic")
            const mine = viewFor(t.state, { kind: "player", pid: t.me }).players[t.me]!
            const theirs = viewFor(t.state, { kind: "player", pid: t.opp }).players[t.opp]!
            if (empty) {
                assert(mine.peekedOpponentDeckTopCardId === undefined, "デッキが0枚なら何も見えない")
                return
            }
            assert(mine.peekedOpponentDeckTopCardId === GREEN_SPIRIT_3, "持ち主には相手のデッキの上が見える")
            assert(theirs.peekedOpponentDeckTopCardId === undefined, "相手には見せない")
            assert(t.state.players[t.opp].deck[0] === GREEN_SPIRIT_3, "見ただけでデッキの並びは変わらない")
            t.state.players[t.opp].deck.shift()
            assert(viewFor(t.state, { kind: "player", pid: t.me }).players[t.me]!.peekedOpponentDeckTopCardId === undefined, "デッキの上が変わったら返さない")
        },
        expect: [],
        ignore,
    })
}

// 処理順を変えた所：sequence の中の moveCards の costVsEventTarget:"lower"（破壊されたスピリットのコスト未満）
for (const lower of [true, false]) {
    console.log(`=== 067-1：${lower ? "コスト3（破壊された4より低い）のスピリットは召喚できる" : "コスト4（同じコスト）は召喚せず破棄する"} ===`)
    const top = lower ? GREEN_SPIRIT_3 : GREEN_SPIRIT_4
    scenario({
        name: `u11-067-1-${lower}`,
        start: {
            turn: "opp",
            phase: "attack",
            interactive: true,
            me: { nexuses: [{ card: NEX, label: "殻" }], spirits: [{ card: PEEK, label: "緑" }], deck: [top] },
            opp: { spirits: [{ card: HOST, label: "攻撃役" }] },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("me", { type: "block", instanceId: t.id("緑") })
            t.closeFlash()
            answers(t)
            const field = t.state.players[t.me].field.spirits.map((s) => s.cardId)
            const trash = t.state.players[t.me].trashCards
            if (lower) {
                assert(field.includes(GREEN_SPIRIT_3), "コスト3は召喚される")
                assert(!trash.includes(GREEN_SPIRIT_3), "召喚したカードはトラッシュに行かない")
                assert(t.state.players[t.me].trashCores > 0, "「コストを支払わずに」と書いていないのでコストを払う")
            } else {
                assert(!field.includes(GREEN_SPIRIT_4), "同じコストは召喚されない")
                assert(trash.includes(GREEN_SPIRIT_4), "召喚しないカードは破棄される")
            }
        },
        expect: [],
        ignore,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1218）")
