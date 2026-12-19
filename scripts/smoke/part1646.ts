// smoke パート1646（#1623 十二神皇編の残り3枚：スピリットの【トリガーカウンター】triggerCounterSummon／
// braveImmuneGrant scope:"matchArmorFamilyColors"／symbolFix designatedColorOnSummon。FUUIN_REMAINING_B.md §1）
import { assert, createGame, createInstance, effectiveCost, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { scenario } from "./scenario"
import type { ScenarioCtx } from "./scenario"
import { SD19_U009, top } from "./sd26red"
import { hasBraveImmuneAgainst } from "../../shared/rules/armor"

const ANDROMEDA = "BS39-RV017" // 妖精神官アンドロメダ（黄スピリット・コスト4）
const TOWER = "BS39-RV033" // 月光集める塔（白ネクサス・コスト3）
const TOWER_OLD = "BS12-067" // 月光集める塔（旧。Lv2は【装甲】だけが対象）
const CLOCK = "BSC29-014" // 神皇の時計台（6色ネクサス・コスト5・緑シンボル）
const SUPER_RED = "BS26-024" // タンク・モービル・レオパルト（【超装甲：赤】Lv1-2）
const YELLOW_HIT = "BS38-X05" // 子の十二神皇マウチュー（黄・コスト2）
const RED_HIT = "BS01-002" // ロクケラトプス（赤・コスト1）
const JYUNISHINOU = "BS37-X05" // 申の十二神皇ハヌマーリン（黄・コスト6・軽減 黄黄黄青）
const VANILLA = "BS01-002"

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ANDROMEDA).name === "妖精神官アンドロメダ" && getCard(ANDROMEDA).type === "spirit" && getCard(ANDROMEDA).cost === 4, "ANDROMEDAは黄スピリット・コスト4")
    assert(getCard(TOWER).name === "月光集める塔" && getCard(TOWER).type === "nexus", "TOWERは月光集める塔")
    assert(getCard(CLOCK).name === "神皇の時計台" && getCard(CLOCK).symbol[0] === "green", "CLOCKは神皇の時計台・緑シンボル")
    assert(getCard(SUPER_RED).effects.some((e) => e.kind === "keyword" && e.keyword === "superArmor" && e.colors?.includes("red")), "SUPER_REDは【超装甲：赤】持ち")
    assert(getCard(YELLOW_HIT).colors.includes("yellow") && getCard(RED_HIT).colors.includes("red"), "ヒット札の色")
    assert(getCard(JYUNISHINOU).name.includes("十二神皇") && getCard(JYUNISHINOU).cost === 6, "JYUNISHINOUは十二神皇・コスト6")
}

// --- 1. スピリットの【トリガーカウンター】（BS39-RV017①） ---
function answers(t: ScenarioCtx): void {
    for (let i = 0; i < 20 && t.state.pendingChoice; i++) {
        const pc = t.state.pendingChoice
        const who = pc.pid === t.me ? "me" : "opp"
        if (pc.kind === "option") {
            const opts = pc.options ?? []
            const option = opts.find((o) => o !== "使わない") ?? opts[0] ?? ""
            t.act(who, { type: "resolveChoice", option })
        } else if (pc.kind === "target") t.act(who, { type: "resolveChoice" })
        else t.act(who, { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 })
    }
}
const setup = (deckTop: string) => ({
    turn: "opp" as const,
    phase: "attack" as const,
    interactive: true,
    me: { hand: [ANDROMEDA], deck: top(deckTop), reserve: 8, trash: [YELLOW_HIT] },
    opp: { ultimates: [{ card: SD19_U009, cores: 1, label: "相手のU" }] },
})
const attack = (t: ScenarioCtx): void => {
    t.act("opp", { type: "attack", instanceId: t.id("相手のU") })
    answers(t)
    if (t.state.phase === "attack" && t.state.battle) t.closeFlash()
}
const onMyField = (t: ScenarioCtx, id: string): boolean => t.state.players[t.me].field.spirits.some((i) => i.cardId === id)

console.log("=== 1a. 動く：黄のカードがヒットしたら召喚してガードし、トラッシュの黄カード1枚を回収する ===")
scenario({
    name: "1623-andromeda-guard",
    start: setup(YELLOW_HIT),
    steps(t) {
        attack(t)
        assert(onMyField(t, ANDROMEDA), "スピリットが召喚された")
        assert(t.state.players[t.me].hand.includes(YELLOW_HIT), "ガードしたのでトラッシュの黄カードを回収した")
        t.act("me", { type: "takeLife" }) // ガード済みなのでブロック義務が無い
    },
    expect: [],
    ignore: /.*/,
})
console.log("=== 1b. 動かない：黄でないカードのヒットではガードにならず回収もしない（召喚は成立） ===")
scenario({
    name: "1623-andromeda-noguard",
    start: setup(RED_HIT),
    steps(t) {
        attack(t)
        assert(onMyField(t, ANDROMEDA), "スピリットは召喚された")
        assert(!t.state.players[t.me].hand.includes(YELLOW_HIT), "ガードしていないので回収しない")
        t.actRejected("me", { type: "takeLife" }) // ヒット効果（ブロック義務）が残っている
    },
    expect: [],
    ignore: /.*/,
})

// --- 2・3. 継続効果の判定 ---
function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "nexus") field.nexuses.push(inst)
    else field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 2a. 動く：《封印時》Lv2【超装甲：赤】持ちは赤の相手ブレイヴの効果を受けない（BS39-RV033②） ===")
{
    const s = game("tower-family")
    put(s, "p1", TOWER, 1) // Lv2
    const spirit = put(s, "p1", SUPER_RED, 1)
    s.players.p1.soulCore = { zone: "life" }
    refreshLevelAsOverrides(s)
    assert(hasBraveImmuneAgainst(spirit, ["red"], s), "【超装甲：赤】の色で相手ブレイヴの効果を受けない")
    assert(!hasBraveImmuneAgainst(spirit, ["blue"], s), "指定されていない色のブレイヴの効果は受ける")
}
console.log("=== 2b. 動かない：《封印時》でなければ効かない／旧・月光集める塔は【超装甲】だけでは効かない ===")
{
    const s = game("tower-noseal")
    put(s, "p1", TOWER, 1)
    const spirit = put(s, "p1", SUPER_RED, 1)
    refreshLevelAsOverrides(s)
    assert(!hasBraveImmuneAgainst(spirit, ["red"], s), "ライフに[ソウルコア]が無ければ効かない")

    const s2 = game("tower-old")
    put(s2, "p1", TOWER_OLD, 2) // Lv2（旧はLv2にコア2個）
    const spirit2 = put(s2, "p1", SUPER_RED, 1)
    refreshLevelAsOverrides(s2)
    assert(!hasBraveImmuneAgainst(spirit2, ["red"], s2), "旧版は【装甲】だけが対象なので【超装甲】だけでは効かない")
}

console.log("=== 3a. 動く：「十二神皇」召喚時は指定色シンボル2つで軽減する（BSC29-014①） ===")
{
    const s = game("clock-designated")
    put(s, "p1", CLOCK, 0)
    // 申の十二神皇ハヌマーリン：コスト6・軽減 黄黄黄青。指定色＝黄2つでコスト4
    assert(effectiveCost(s, "p1", getCard(JYUNISHINOU)) === 4, "指定した黄シンボル2つぶん軽減される")
}
console.log("=== 3b. 動かない：「十二神皇」でない召喚では緑シンボル1つのまま ===")
{
    const s = game("clock-plain")
    put(s, "p1", CLOCK, 0)
    // 妖精神官アンドロメダ：コスト4・軽減 黄黄。緑シンボルでは軽減できない
    assert(effectiveCost(s, "p1", getCard(ANDROMEDA)) === 4, "十二神皇でなければ指定色にならない")
    const s2 = game("clock-none")
    assert(effectiveCost(s2, "p1", getCard(JYUNISHINOU)) === 6, "時計台が無ければ軽減なし")
}

console.log("すべてのチェックに合格しました 🎉（part1646）")
