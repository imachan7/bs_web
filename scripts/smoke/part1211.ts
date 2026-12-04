// smoke パート1211（BS26 u04：【トリガーカウンター】のブレイヴ・無償化・マジックの対象確認。BS26_UNITS u04・ULTIMATE_PLAN C6〜C10）
import { triggerCounterFree } from "../../shared/rules/triggerCounterFree"
import { assert, getCard } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { B3, SD19_U009, top, VAN } from "./sd26red"

const [B052, B054, B056, B060, N066, M072, M078, M083, X02, S033] = ["BS26-052", "BS26-054", "BS26-056", "BS26-060", "BS26-066", "BS26-072", "BS26-078", "BS26-083", "BS26-X02", "BS26-033"]
const MAGIC3 = "BS01-135" // パワーオーラ（マジック・コスト3）。スピリットでないヒット札

console.log("=== 前提: カードの機械確認 ===")
for (const [id, name, type] of [[B052, "砲星鎧バルド・リザード", "brave"], [B054, "魔星鎧フライビート", "brave"], [B056, "地星鎧フォックスター", "brave"], [B060, "兎星鎧ラビッタ", "brave"], [N066, "嘆きの街トロメア", "nexus"], [M072, "キャノンボール", "magic"], [M078, "アルティメットイレイザー", "magic"], [M083, "インパクトロア", "magic"], [X02, "幻獣神姫エキドゥナ", "spirit"], [S033, "妖精姫パフューム", "spirit"]] as const) {
    assert(getCard(id).name === name && getCard(id).type === type, `${id}は${name}`)
}
assert(getCard(SD19_U009).cost === 5 && getCard(B3).cost === 3 && getCard(MAGIC3).type === "magic", "相手のUはコスト5・ヒット札はコスト3")

// 相手のアルティメット：Uトリガーを持つ偽カード（SD19-009 の複製）。BP・コストだけ変える
function fakeUlt(id: string, bp: number, cost = 5): string {
    const base = getCard(SD19_U009)
    CARD_DB.set(id, { ...base, cardId: id, name: `偽U${id}`, cost, levels: [{ level: 3, cores: 1, bp }] } as never)
    return id
}
const U_HI = fakeUlt("TEST-U04-HI", 25000)
const U_MID = fakeUlt("TEST-U04-MID", 15000)
const U_C7 = fakeUlt("TEST-U04-C7", 8000, 7)

// 窓・召喚・支払いの確認に答える（ブレイヴの合体先は選ばず単体で召喚。使わない場合は decline）
function answers(t: ScenarioCtx, decline = false): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            const option = opts.includes("使わない") ? (decline ? "使わない" : (opts.find((o) => o !== "使わない") ?? "")) : (opts[0] ?? "")
            t.act(who, { type: "resolveChoice", option })
        } else if (pc.kind === "target") t.act(who, { type: "resolveChoice" })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const field = (t: ScenarioCtx, side: "me" | "opp") => t.state.players[side === "me" ? t.me : t.opp].field
const onMy = (t: ScenarioCtx, id: string): boolean => [...field(t, "me").spirits, ...field(t, "me").combinedBraves].some((i) => i.cardId === id)
const hasHand = (t: ScenarioCtx, id: string): boolean => t.state.players[t.me].hand.includes(id)

const setup = (hand: string[], ult: string, o: { deck?: string[]; reserve?: number; cores?: number; nexuses?: { card: string; cores: number }[]; spirits?: { card: string; cores?: number }[]; trash?: string[] } = {}) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    interactive: true,
    me: { hand, deck: o.deck ?? top(B3), reserve: o.reserve ?? 8, ...(o.nexuses ? { nexuses: o.nexuses } : {}), ...(o.spirits ? { spirits: o.spirits } : {}), ...(o.trash ? { trash: o.trash } : {}) },
    opp: { ultimates: [{ card: ult, cores: o.cores ?? 1, label: "相手のU" }] },
})
const attack = (t: ScenarioCtx, decline = false): void => {
    t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
    answers(t, decline)
    if (t.state.phase === "attack" && t.state.battle) t.closeFlash()
}
const run = (name: string, start: ReturnType<typeof setup>, steps: (t: ScenarioCtx) => void): void => {
    scenario({ name, start, steps, expect: [], ignore: /.*/ })
}

console.log("=== 052-1 動く：ヒットを受けて召喚し、バトルしているBP10000以下の相手のアルティメットを破壊。ヒット効果は出ない ===")
run("u04-052-ok", setup([B052], SD19_U009), (t) => {
    attack(t)
    assert(onMy(t, B052) && !hasHand(t, B052), "ブレイヴが召喚された")
    assert(field(t, "opp").ultimates.length === 0, "BP8000のアルティメットが破壊された")
})
console.log("=== 052-1 動かない：BP10001以上は破壊されず、召喚だけ成立。ヒット効果は出る（ブロック義務で takeLife できない） ===")
run("u04-052-ng", setup([B052], SD19_U009, { cores: 3 }), (t) => {
    attack(t)
    assert(onMy(t, B052), "ブレイヴは召喚された")
    assert(field(t, "opp").ultimates.length === 1, "BP12000のアルティメットは残る")
    t.actRejected("me", { type: "takeLife" })
})
console.log("=== 052-1 動かない：コストを払えなければ使うかを聞かない ===")
run("u04-052-poor", setup([B052], SD19_U009, { reserve: 0 }), (t) => {
    attack(t)
    assert(!onMy(t, B052) && hasHand(t, B052), "召喚されず手札に残る")
    assert(field(t, "opp").ultimates.length === 1, "アルティメットは残る")
})
console.log("=== 052-1 動かない：断れば何も起きない ===")
run("u04-052-decline", setup([B052], SD19_U009), (t) => {
    attack(t, true)
    assert(!onMy(t, B052) && hasHand(t, B052) && field(t, "opp").ultimates.length === 1, "使わなければそのまま")
})
console.log("=== 066-1 動く：無償化のネクサスがあれば、維持コア1個だけで召喚できる ===")
run("u04-066-free", setup([B052], SD19_U009, { reserve: 1, nexuses: [{ card: N066, cores: 0 }] }), (t) => {
    attack(t)
    assert(onMy(t, B052), "コストを払わず召喚された")
    assert(field(t, "opp").ultimates.length === 0, "破壊された")
})
console.log("=== 066-1 動かない：ネクサスが無ければ同じコアでは召喚できない ===")
run("u04-066-none", setup([B052], SD19_U009, { reserve: 1 }), (t) => {
    attack(t)
    assert(!onMy(t, B052) && hasHand(t, B052), "召喚できない")
})
console.log("=== 056-1 動く：ヒット札がスピリットならガード。アルティメットは疲労し、ヒット効果は出ない ===")
run("u04-056-ok", setup([B056], SD19_U009), (t) => {
    attack(t)
    assert(onMy(t, B056), "召喚された")
    assert(field(t, "opp").ultimates[0]!.isRested, "アルティメットが疲労した")
    t.act("me", { type: "takeLife" })
})
console.log("=== 056-1 動かない：ヒット札がスピリットでなければガードにならない（疲労は行う） ===")
run("u04-056-ng", setup([B056], SD19_U009, { deck: top(MAGIC3) }), (t) => {
    attack(t)
    assert(field(t, "opp").ultimates[0]!.isRested, "疲労はする")
    t.actRejected("me", { type: "takeLife" })
})
console.log("=== 060-2 動く：BP15000以下なら効果すべてを失い、ヒット効果が出ない ===")
run("u04-060-ok", setup([B060], SD19_U009), (t) => {
    attack(t)
    assert(onMy(t, B060) && field(t, "opp").ultimates.length === 1, "召喚され、アルティメットは残る")
    t.act("me", { type: "takeLife" })
})
console.log("=== 060-2 動かない：BP15001以上には効かない ===")
run("u04-060-ng", setup([B060], U_HI), (t) => {
    attack(t)
    assert(onMy(t, B060), "召喚された")
    t.actRejected("me", { type: "takeLife" })
})
console.log("=== 054-2 動く：バトルしている相手のアルティメットのコア1個をリザーブへ ===")
run("u04-054-ok", setup([B054], SD19_U009, { cores: 3 }), (t) => {
    const before = field(t, "opp").ultimates[0]!.cores
    attack(t)
    assert(onMy(t, B054), "召喚された")
    assert(field(t, "opp").ultimates[0]!.cores === before - 1, "コアが1個減った")
})
console.log("=== 072-1 動く：BP20000以上のバトル中の相手アルティメットを破壊 ===")
run("u04-072-ok", setup([M072], U_HI), (t) => {
    attack(t)
    assert(field(t, "opp").ultimates.length === 0, "破壊された")
    assert(t.state.players[t.me].hand.length === 0, "メインのドローは起きない（手札0）")
})
console.log("=== 072-1 動かない：BP19999以下なら使用できない（窓に出ない） ===")
run("u04-072-ng", setup([M072], U_MID), (t) => {
    attack(t)
    assert(hasHand(t, M072) && field(t, "opp").ultimates.length === 1, "使われない")
})
console.log("=== 078-1 動く：BP20000以下の相手アルティメットを手札に戻す ===")
run("u04-078-ok", setup([M078], U_MID), (t) => {
    attack(t)
    assert(field(t, "opp").ultimates.length === 0 && t.state.players[t.opp].hand.includes(U_MID), "手札に戻った")
})
console.log("=== 078-1 動かない：BP20001以上は選べず使用できない ===")
run("u04-078-ng", setup([M078], U_HI), (t) => {
    attack(t)
    assert(hasHand(t, M078) && field(t, "opp").ultimates.length === 1, "使われない")
})
console.log("=== 083-1 動く：コスト5のアルティメットは、ヒット札コスト3+3=6以下なので破壊 ===")
run("u04-083-ok", setup([M083], SD19_U009), (t) => {
    attack(t)
    assert(field(t, "opp").ultimates.length === 0, "破壊された")
})
console.log("=== 083-1 動かない：コスト7は 3+3=6 を超えるので使用できない ===")
run("u04-083-ng", setup([M083], U_C7), (t) => {
    attack(t)
    assert(hasHand(t, M083) && field(t, "opp").ultimates.length === 1, "使われない")
})
console.log("=== X02-2 動く：場にいれば、手札のカウンターマジックをコストなしで使える ===")
run("u04-x02-ok", setup([M072], U_HI, { reserve: 0, spirits: [{ card: X02, cores: 1 }] }), (t) => {
    attack(t)
    assert(field(t, "opp").ultimates.length === 0, "コスト0で使用され破壊された")
})
console.log("=== X02-2 動かない：場にいなければコストを払えず使えない ===")
run("u04-x02-none", setup([M072], U_HI, { reserve: 0 }), (t) => {
    attack(t)
    assert(hasHand(t, M072) && field(t, "opp").ultimates.length === 1, "使えない")
})
console.log("=== X02-2 動かない：『お互いのアタックステップ』以外（メインステップの召喚時 Uトリガー）では無償にならない ===")
run("u04-x02-main", setup([M072], U_HI, { reserve: 0, spirits: [{ card: X02, cores: 1 }] }), (t) => {
    assert(triggerCounterFree(t.state, t.me, "magic"), "アタックステップでは無償")
    t.state.phase = "main"
    assert(!triggerCounterFree(t.state, t.me, "magic"), "メインステップでは無償にならない")
})
console.log("=== 052-1 動く：同名が手札に2枚あっても、使うのは1枚だけでカードの選択は出ない ===")
run("u04-052-two", setup([B052, B052], SD19_U009), (t) => {
    t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
    let cardChoices = 0
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        if (pc.cardIndices !== undefined) cardChoices++
        const opt = pc.options?.find((o) => o !== "使わない")
        t.act(pc.pid === t.me ? "me" : "opp", pc.kind === "option" ? { type: "resolveChoice", option: opt ?? "" } : { type: "resolveChoice" })
    }
    assert(cardChoices === 0, "手札のカードを選ばせない")
    assert(onMy(t, B052) && t.state.players[t.me].hand.filter((id) => id === B052).length === 1, "1枚だけ召喚される")
    assert(field(t, "opp").ultimates.length === 0, "■も発揮する")
})
console.log("=== 033-1 動く：相手のアタックステップ開始時、トラッシュの白のカウンターマジックを手札に戻す ===")
scenario({
    name: "u04-033-ok",
    start: { turn: "opp", phase: "main", interactive: true, me: { spirits: [{ card: S033, cores: 1 }], trash: [M078] }, opp: {} },
    steps(t) {
        t.act("opp", { type: "nextPhase" })
        answers(t)
        assert(hasHand(t, M078), "手札に戻った")
    },
    expect: [],
    ignore: /.*/,
})
console.log("=== 033-1 動かない：赤のカウンターマジックは戻さない ===")
scenario({
    name: "u04-033-red",
    start: { turn: "opp", phase: "main", interactive: true, me: { spirits: [{ card: S033, cores: 1 }], trash: [M072] }, opp: {} },
    steps(t) {
        t.act("opp", { type: "nextPhase" })
        answers(t)
        assert(!hasHand(t, M072), "戻らない")
    },
    expect: [],
    ignore: /.*/,
})
void VAN
console.log("すべてのチェックに合格しました 🎉（part1211）")
