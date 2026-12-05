// smoke パート1234（BS27 u05：【強襲】由来のネクサス疲労（048-2）・【招雷】の召喚元にトラッシュ（045-1）・手札マジックへの【トリガーカウンター】付与（037-2））
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"

const CEPH = "BS27-048"
const BARB = "BS27-045"
const ROME = "BS27-037"
const TERRY = "BS25-045" // 見習い海賊テリー（闘神・【招雷：コスト3/4】）
const ISAAC = "BS26-039" // 操舵手アイザック（闘神・コスト3）
const VAN = "BS01-002"
const NEX = "BS17-071" // 開かれた岩扉（青ネクサス）
const UOPP = "SD19-009" // ドラグノ究極兵（Uトリガー、コスト5）
const CHUN = "BS02-051" // チュンポポ（黄・コスト1）
const RED3 = "BS01-008" // メタルバーン（赤・コスト3）
const WALL = "TEST-U05-WALL"
const TCMAGIC = "TEST-U05-MAGIC"
CARD_DB.set(WALL, { ...getCard(VAN), cardId: WALL, name: "弱い壁", effects: [], levels: [{ level: 1, cores: 1, bp: 1000 }] } as never)
CARD_DB.set(TCMAGIC, { ...getCard("SD26-015"), cardId: TCMAGIC, name: "ただのマジック", cost: 1, effects: [{ id: "TEST-e1", kind: "magic", timing: "flash", action: { type: "draw", count: 1 } }] } as never)
assert(getCard(CEPH).name === "巨神ケフェウス" && getCard(BARB).name === "赤髭巨人バルバロス" && getCard(ROME).name === "小聖女ロメーダ", "カードの確認")
assert(getCard(TERRY).name === "見習い海賊テリー" && getCard(ISAAC).name === "操舵手アイザック" && getCard(ISAAC).cost === 3, "招雷の役")
assert(getCard(UOPP).type === "ultimate" && getCard(CHUN).colors[0] === "yellow" && getCard(RED3).colors[0] === "red", "Uトリガーの役")

// 選択待ちには先頭の答えで答える（option は options[opt]）
function answers(t: ScenarioCtx, opt = 0): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: pc.options?.[opt] ?? pc.options?.[0] ?? "" })
        else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const ignore = /.*/

// ---- 048-2：【強襲】のネクサス疲労で、相手のネクサスを破壊する ----
for (const cores of [2, 1]) {
    console.log(`=== 048-2：${cores === 2 ? "Lv2 で【強襲】のコストとして自分のネクサスを疲労させると相手のネクサスを破壊する" : "Lv1 では破壊しない"} ===`)
    scenario({
        name: `u05-048-2-lv${cores}`,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { spirits: [{ card: CEPH, label: "攻撃役", cores, rested: false }], nexuses: [{ card: NEX, label: "自ネクサス" }] },
            opp: { nexuses: [{ card: NEX, label: "敵ネクサス" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            answers(t)
            assert(t.state.players[t.me].field.nexuses[0]!.isRested === true, "自分のネクサスが疲労した")
            assert(t.state.players[t.opp].field.nexuses.length === (cores === 2 ? 0 : 1), "相手のネクサスの枚数")
        },
        expect: [],
        ignore,
    })
}

// ---- 045-1：【招雷】でトラッシュのスピリットを召喚できる ----
function shorai(name: string, opts: { barb: boolean; hand?: string[]; trash: string[]; opt?: number; check: (t: ScenarioCtx) => void }): void {
    scenario({
        name,
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { hand: opts.hand ?? [], trash: opts.trash, spirits: [{ card: TERRY, label: "攻撃役", cores: 1 }, ...(opts.barb ? [{ card: BARB, label: "バルバロス", cores: 2 }] : [])] },
            opp: { spirits: [{ card: WALL, label: "壁" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            answers(t, opts.opt ?? 0)
            opts.check(t)
        },
        expect: [],
        ignore,
    })
}
const onField = (t: ScenarioCtx, card: string): boolean => t.state.players[t.me].field.spirits.some((s) => s.cardId === card)
console.log("=== 045-1 動く：手札に候補が無くても、トラッシュの同系統コスト3のスピリットを【招雷】で召喚できる ===")
shorai("u05-045-1-trash", { barb: true, trash: [ISAAC], check: (t) => assert(onField(t, ISAAC) && !t.state.players[t.me].trashCards.includes(ISAAC), "トラッシュから召喚した") })
console.log("=== 045-1 動く：手札にも候補があれば「トラッシュから」を選べる（手札は残る） ===")
shorai("u05-045-1-choose-trash", { barb: true, hand: [VAN, ISAAC], trash: [ISAAC], opt: 1, check: (t) => assert(onField(t, ISAAC) && t.state.players[t.me].hand.includes(ISAAC), "トラッシュから召喚して手札は残る") })
console.log("=== 045-1 動かない：バルバロスがいなければトラッシュからは召喚できない ===")
shorai("u05-045-1-nobarb", { barb: false, trash: [ISAAC], check: (t) => assert(!onField(t, ISAAC) && onField(t, TERRY), "召喚されず、テリーも破壊されない") })
console.log("=== 045-1 動かない：コストが合わないスピリットはトラッシュにあっても召喚できない ===")
shorai("u05-045-1-cost", { barb: true, trash: [BARB], check: (t) => assert(!t.state.players[t.me].field.spirits.some((s) => s.cardId === BARB && s.instanceId !== t.id("バルバロス")) && onField(t, TERRY), "召喚されない") })
console.log("=== 045-1 動かない：同名のバルバロスが2体いても、同じターンのトラッシュからの召喚は1回 ===")
{
    scenario({
        name: "u05-045-1-twice",
        start: {
            turn: "me",
            phase: "attack",
            interactive: true,
            me: { trash: [ISAAC, ISAAC], spirits: [{ card: TERRY, label: "攻撃役" }, { card: TERRY, label: "もう1体" }, { card: BARB, label: "バルバロス", cores: 2 }, { card: BARB, label: "バルバロス2", cores: 2 }] },
            opp: { spirits: [{ card: WALL, label: "壁" }] },
        },
        steps(t) {
            t.act("me", { type: "attack", instanceId: t.id("攻撃役") })
            t.closeFlash()
            t.act("opp", { type: "block", instanceId: t.id("壁") })
            t.closeFlash()
            answers(t)
            const me = t.state.players[t.me]
            assert(me.field.spirits.filter((s) => s.cardId === ISAAC).length === 1, "1体だけ召喚した")
            const other = t.inst("もう1体")
            assert(me.trashCards.filter((c) => c === ISAAC).length === 1 && !!other, "もう1枚はトラッシュに残る")
        },
        expect: [],
        ignore,
    })
}

// ---- 037-2：手札のマジックに【トリガーカウンター】を与える ----
for (const hit of [CHUN, RED3]) {
    const yellow = hit === CHUN
    console.log(`=== 037-2：Lv3 のロメーダがいると、手札のマジックを使って、ヒットした札が${yellow ? "黄なのでガードにできる" : "黄でないのでガードにならない"} ===`)
    scenario({
        name: `u05-037-2-${yellow ? "yellow" : "red"}`,
        start: {
            turn: "opp",
            phase: "attack",
            interactive: true,
            me: { hand: [TCMAGIC], deck: [hit, ...Array.from({ length: 39 }, () => VAN)], spirits: [{ card: ROME, label: "ロメーダ", cores: 3 }, { card: WALL, label: "ブロッカー" }] },
            opp: { ultimates: [{ card: UOPP, cores: 1, label: "相手のU" }] },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
            answers(t)
            t.closeFlash()
            const me = t.state.players[t.me]
            assert(me.trashCards.includes(TCMAGIC) && !me.hand.includes(TCMAGIC), "マジックを使ってトラッシュへ")
            if (yellow) t.act("me", { type: "takeLife" })
            else t.actRejected("me", { type: "takeLife" })
        },
        expect: [],
        ignore,
    })
}
console.log("=== 037-2 動かない：Lv2 のロメーダでは与えない（使うかを聞かれない） ===")
scenario({
    name: "u05-037-2-lv2",
    start: {
        turn: "opp",
        phase: "attack",
        interactive: true,
        me: { hand: [TCMAGIC], deck: [CHUN, ...Array.from({ length: 39 }, () => VAN)], spirits: [{ card: ROME, label: "ロメーダ", cores: 2 }, { card: WALL, label: "ブロッカー" }] },
        opp: { ultimates: [{ card: UOPP, cores: 1, label: "相手のU" }] },
    },
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
        answers(t)
        t.closeFlash()
        assert(t.state.players[t.me].hand.includes(TCMAGIC), "マジックは手札のまま")
    },
    expect: [],
    ignore,
})
console.log("すべてのチェックに合格しました 🎉（part1234）")
