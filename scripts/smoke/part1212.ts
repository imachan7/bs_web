// smoke パート1212（BS26 u05：F8 手札の無償召喚を「Uトリガーがガードされたとき」にも使う（003-1）・F23 BP比較に指定したアルティメットのBPを使う（081-1））
import { act, assert, createGame, createInstance, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { scenario } from "./scenario"

const PTERA = "BS26-003"
const CHANGELING = "BS26-081"
const DRAG = "BS24-058" // アルティメット・ドラグサウルス（コスト4）
const SESEL = "BS25-019" // サーベルセセリ（コスト7以下のUトリガーでガード）
const VAN = "BS01-002"
const ULT = "TEST-U05-ULT"
CARD_DB.set(ULT, { ...getCard("SD28-008"), cardId: ULT, name: "BP15000のU", effects: [], levels: [{ level: 1, cores: 1, bp: 15000 }] } as never)
assert(getCard(PTERA).name === "プテラ戦闘機" && getCard(CHANGELING).name === "チェンジリング" && getCard(DRAG).type === "ultimate", "カードの確認")

function game(seed: string, deckTop: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "green" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VAN)
    s.players.p2.deck = [deckTop, ...Array.from({ length: 39 }, () => VAN)]
    s.players.p1.hand = [PTERA]
    s.players.p1.field.ultimates.push(createInstance(DRAG, s.turn, 3))
    refreshLevelAsOverrides(s)
    return s
}
function attackWithUltimate(s: GameState): void {
    toAttackPhase(s)
    assert(act(s, "p1", { type: "attack", instanceId: s.players.p1.field.ultimates[0]!.instanceId }) === null, "アタックできる")
    act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "pass" })
    assert(act(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
}

console.log("=== 003-1 動く：自分のUトリガーがガードされたら、手札のプテラ戦闘機を無償召喚する ===")
{
    const s = game("ptera-guard", SESEL)
    attackWithUltimate(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PTERA) && !s.players.p1.hand.includes(PTERA), "プテラ戦闘機が召喚された")
}

console.log("=== 003-1 動かない：Uトリガーがヒットしてガードされなければ召喚しない ===")
{
    const s = game("ptera-hit", VAN)
    attackWithUltimate(s)
    assert(s.players.p1.hand.includes(PTERA) && s.players.p1.field.spirits.length === 0, "ガードされていないので手札のまま")
}

console.log("=== 081-1 動く：バトル中の自分のスピリットが、指定したBP15000のアルティメットのBPで比べる ===")
const start = (hand: string[], ultimates: { card: string; label: string }[]) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    interactive: true,
    me: { hand, spirits: [{ card: "BS03-071", label: "壁" }], ultimates },
    opp: { spirits: [{ card: "BS03-078", label: "攻撃役" }] },
})
scenario({
    name: "u05-081-works",
    start: start([CHANGELING], [{ card: ULT, label: "大" }]),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("壁") })
        t.act("me", { type: "castMagic", handIndex: 0, timing: "flash" })
        for (let i = 0; i < 10 && t.state.pendingChoice; i++) {
            const pc = t.state.pendingChoice
            t.act(pc.pid === t.me ? "me" : "opp", { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : { option: pc.options?.[0] ?? "" }) })
        }
        t.closeFlash()
        assert(t.state.players[t.me].field.spirits.some((x) => x.instanceId === t.id("壁")), "壁（BP1000）は破壊されない")
        assert(!t.state.players[t.opp].field.spirits.some((x) => x.instanceId === t.id("攻撃役")), "相手のアタッカー（BP3000）が破壊された")
    },
    expect: [],
    ignore: /.*/,
})

console.log("=== 081-1 動かない：自分のアルティメットがいなければ使用できない ===")
scenario({
    name: "u05-081-no-ultimate",
    start: start([CHANGELING], []),
    steps(t) {
        t.act("opp", { type: "attack", instanceId: t.id("攻撃役") })
        t.closeFlash()
        t.act("me", { type: "block", instanceId: t.id("壁") })
        t.actRejected("me", { type: "castMagic", handIndex: 0, timing: "flash" })
    },
    expect: [],
    ignore: /.*/,
})
for (const use of [true, false]) {
    console.log(`=== 080-1：${use ? "使うと、ヒット効果の「相手のスピリット」がアルティメットの持ち主のスピリットになる" : "使わなければ相手のスピリットが破壊される"} ===`)
    scenario({
        name: `u05-080-${use}`,
        start: {
            turn: "opp",
            phase: "attack",
            interactive: true,
            me: { hand: ["BS26-080"], deck: Array.from({ length: 10 }, () => "BS01-002"), spirits: [{ card: "BS01-002", label: "自分ス" }] },
            opp: { ultimates: [{ card: "BS24-058", cores: 5, label: "相手U" }], spirits: [{ card: "BS01-002", label: "相手ス" }] },
        },
        steps(t) {
            t.act("opp", { type: "attack", instanceId: t.id("相手U") })
            for (let i = 0; i < 15 && t.state.pendingChoice; i++) {
                const pc = t.state.pendingChoice
                const who = pc.pid === t.me ? "me" : "opp"
                if (pc.kind === "option") t.act(who, { type: "resolveChoice", option: (pc.options ?? []).find((o) => (o === "使わない") !== use) ?? pc.options?.[0] ?? "" })
                else if (pc.kind === "target") t.act(who, { type: "resolveChoice", ...(pc.candidates?.[0] ? { instanceId: pc.candidates[0] } : {}) })
                else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
            }
            const alive = (pid: "p1" | "p2") => t.state.players[pid].field.spirits.length
            assert(alive(t.me) === (use ? 1 : 0), "自分のスピリット")
            assert(alive(t.opp) === (use ? 0 : 1), "相手（アルティメットの持ち主）のスピリット")
        },
        expect: [],
        ignore: /.*/,
    })
}

console.log("すべてのチェックに合格しました 🎉（part1212）")
