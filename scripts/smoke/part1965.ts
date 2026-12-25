// smoke パート1954（BSC31 u01：001・004・006・009〜016 の11枚。処理順は docs/design/BSC31_PLAN.md）
import {
    act,
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { hasGlobalConstraint, instBaseCost } from "../../shared/rules"

const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PRIV = "BSC16-001" // ラン・ブレイセア（黄・コスト0・詩姫/私服）
const PRIV2 = "BSC16-003" // ラビィ・ダーリン（黄・コスト1・詩姫/私服）
const SONG = "BSC28-055" // ロマンティックフライト（黄・コスト2・歌マジック）
const NEXUS = "BS29-070" // リズミック音楽堂（黄・ネクサス）
const ULT = "BS40-XX02" // 邪神皇デスピアズ・ゾーク（アルティメット・コスト9）

function game(seed: string, phase: "main" | "attack" = "main", turnPlayer: PlayerId = "p1", interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.phase = phase
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 20
        p.hand = []
        p.trashCards = []
        p.trashCores = 0
        p.deck = Array.from({ length: 40 }, () => RED1)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    inst.isRested = rested
    const f = s.players[pid].field
    const t = getCard(cardId).type
    if (t === "ultimate") f.ultimates.push(inst)
    else if (t === "nexus") f.nexuses.push(inst)
    else if (t === "magic") f.magics.push(inst)
    else f.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combine(s: GameState, pid: PlayerId, hostId: string, cores: number, braveId: string) {
    const host = put(s, pid, hostId, cores)
    attachBrave(s, pid, host, createInstance(braveId, s.turn - 1, 0))
    refreshLevelAsOverrides(s)
    return host
}

const onField = (s: GameState, pid: PlayerId, inst: { instanceId: string }) =>
    [...s.players[pid].field.spirits, ...s.players[pid].field.ultimates].some((x) => x.instanceId === inst.instanceId)
const hasCard = (s: GameState, pid: PlayerId, cardId: string) => s.players[pid].field.spirits.some((x) => x.cardId === cardId)
const fieldCards = (s: GameState, pid: PlayerId) => s.players[pid].field.spirits.map((x) => x.cardId)

function ok(err: string | null, label: string) {
    assert(err === null, `${label}${err === null ? "" : `（${err}）`}`)
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 8 && s.isFlashTiming && !s.pendingChoice; i++) handleAction(s, s.priorityPlayer, { type: "pass" })
}

function answer(s: GameState, pid: PlayerId, a: { option?: string; instanceId?: string; cardIndex?: number }) {
    const pc = s.pendingChoice
    assert(pc?.pid === pid, `${pid} の選択待ち（${pc?.prompt ?? "なし"}）`)
    const option = a.option !== undefined ? pc?.options?.find((o) => o.includes(a.option!)) ?? a.option : undefined
    ok(handleAction(s, pid, { type: "resolveChoice", ...a, ...(option !== undefined ? { option } : {}) }), `選択に答える：${JSON.stringify(a)}`)
}

function settle(s: GameState, label: string) {
    for (let i = 0; i < 16 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option") ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }), `${label}: 選択（${pc.prompt}）`)
        else if (pc.kind === "target") ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! }), `${label}: 対象選択`)
        else if (pc.kind === "card") ok(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }), `${label}: カード選択`)
        else ok(handleAction(s, pc.pid, { type: "resolveChoice" }), `${label}: 選択を終える`)
    }
    assert(s.pendingChoice === null, `${label}: 選択待ちが残らない`)
}

function summon(s: GameState, pid: PlayerId, cardId: string, label: string) {
    s.players[pid].hand = [cardId, ...s.players[pid].hand]
    ok(act(s, pid, { type: "summon", handIndex: 0 }), label)
}

function attack(s: GameState, pid: PlayerId, inst: { instanceId: string }, label: string) {
    ok(act(s, pid, { type: "attack", instanceId: inst.instanceId }), label)
}

const oppDestroys = (s: GameState, victim: { instanceId: string }) =>
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
const ownDestroys = (s: GameState, victim: { instanceId: string }) =>
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })

function premise(rows: [string, string, string, number][]) {
    console.log("=== 前提: カードの機械確認 ===")
    for (const [id, name, type, cost] of rows) {
        const c = getCard(id)
        assert(c.name === name && c.type === type && c.cost === cost, `${id} は ${name}（${type}・コスト${cost}）`)
    }
    assert(getCard(RED1).name === "ロクケラトプス" && getCard(PRIV).family.includes("私服") && getCard(SONG).type === "magic", "補助カードの確認")
}

premise([
    ["BSC31-048", "波に踊る浮き輪", "brave", 3],
    ["BSC31-049", "ラブリーウォーターガン", "brave", 4],
    ["BSC31-050", "ドリーミングビーチボール", "brave", 5],
    ["BSC31-051", "真夏の学園 ～南国プライベートビーチ～", "nexus", 3],
    ["BSC31-053", "ビーチでBBQ", "nexus", 4],
    ["BSC31-054", "二つの水上コテージ", "nexus", 4],
    ["BSC31-055", "キラキラ軌跡", "magic", 3],
    ["BSC31-056", "私のグリモワール", "magic", 3],
    ["BSC31-057", "おしおきぱ～んちっ！", "magic", 4],
    ["BSC31-CP01", "極炎の新入生リリカ・レム", "spirit", 5],
    ["BSC31-CP03", "聡明叡智ブレイン雪", "spirit", 5],
    ["BSC31-X01", "［夏休み］レイ・オーバ", "spirit", 3],
    ["BSC31-X02", "［学園制服］リューネ・マト", "spirit", 8],
    ["BSC31-X04", "［サマードライブ］フォーミュリア・エグゼシータ", "spirit", 8],
    ["BSC31-X05", "［サマードライブ］ゲイル・フェニーク", "spirit", 7],
    ["BSC31-X06", "［夏休み］トリックスター", "spirit", 4],
])

console.log("=== 048 波に踊る浮き輪 ===")
{
    const s = game("048-summon")
    summon(s, "p1", "BSC31-048", "048を召喚")
    assert(s.players.p1.hand.length === 1, "048-e1: 召喚時1枚ドロー")
    const s2 = game("048-combine", "attack")
    const host = combine(s2, "p1", PRIV, 1, "BSC31-048")
    assert(instBaseCost(host) === getCard(PRIV).cost, "048-e2: 合体時コスト0で合体先のコストは増えない（Q20971）")
    attack(s2, "p1", host, "合体スピリットでアタック")
    assert(!host.isRested, "048-e3: アタック時ターンに1回回復")
}

console.log("=== 049 ラブリーウォーターガン ===")
{
    const s = game("049-opened", "attack", "p1", true)
    const atk = put(s, "p1", "BSC31-X02", 2)
    s.players.p1.deck = ["BSC31-049", ...s.players.p1.deck]
    ok(act(s, "p1", { type: "attack", instanceId: atk.instanceId }), "フレンド持ちでアタック")
    settle(s, "049-opened")
    assert(s.players.p1.hand.includes("BSC31-049"), "049-e1: フレンドでオープンされ手札に加えられる")
}
{
    const s = game("049-combine", "attack")
    const host = combine(s, "p1", "BSC31-004", 1, "BSC31-049")
    assert(instBaseCost(host) === 4, "049-e2: 合体中コスト0（Q20972）")
    const opp = put(s, "p2", RED1, 1)
    attack(s, "p1", host, "合体スピリットでアタック")
    assert(s.players.p1.hand.length === 1 && opp.isRested, "049-e3: ドローし相手1体を疲労")
}

console.log("=== 050 ドリーミングビーチボール ===")
{
    const s = game("050-summon")
    const opp = put(s, "p2", RED1, 1)
    summon(s, "p1", "BSC31-050", "050を召喚")
    assert(!onField(s, "p2", opp) && s.players.p2.hand.includes(RED1), "050-e1: 相手1体を手札へ")
    const s2 = game("050-combine", "attack")
    const host = combine(s2, "p1", PRIV, 1, "BSC31-050")
    assert(instBaseCost(host) === getCard(PRIV).cost, "050-e2: 合体時コスト0（Q20973）")
    const small = put(s2, "p2", "BSC31-025", 1)
    attack(s2, "p1", host, "合体スピリットでアタック")
    assert(!onField(s2, "p2", small), "050-e3: アタック時BP-3000で0になり破壊")
}
{
    const s = game("050-block", "attack", "p2")
    const host = combine(s, "p1", "BS02-074", 1, "BSC31-050")
    const atk = put(s, "p2", RED1, 1)
    const small = put(s, "p2", "BSC31-025", 1)
    attack(s, "p2", atk, "相手がアタック")
    closeFlash(s)
    ok(act(s, "p1", { type: "block", instanceId: host.instanceId }), "合体スピリットでブロック")
    assert(!onField(s, "p2", small), "050-e4: ブロック時BP-3000で0になり破壊")
}

console.log("=== 051 真夏の学園 ===")
{
    const s = game("051-draw", "main", "p2")
    put(s, "p1", "BSC31-051", 0)
    s.players.p1.deck = [PRIV, RED1, ...s.players.p1.deck]
    ok(act(s, "p2", { type: "endTurn" }), "相手ターン終了")
    assert(s.players.p1.hand.includes(PRIV), "051-e1: ドローするかわりに私服を手札へ")
    assert(!s.players.p1.hand.includes(RED1) && s.players.p1.deck.at(-1) === RED1, "051-e1: 残りはデッキの下、通常ドローはしない")
}
{
    const s = game("051-attack", "attack")
    put(s, "p1", "BSC31-051", 2)
    const atk = put(s, "p1", PRIV, 1)
    attack(s, "p1", atk, "私服でアタック")
    assert(s.players.p1.hand.length === 1, "051-e2: 私服のアタックでドロー")
    const s2 = game("051-attack-lv1", "attack")
    put(s2, "p1", "BSC31-051", 0)
    const atk2 = put(s2, "p1", PRIV, 1)
    attack(s2, "p1", atk2, "私服でアタック2")
    assert(s2.players.p1.hand.length === 0, "051-e2: Lv1では引かない")
}

console.log("=== 053 ビーチでBBQ ===")
{
    const s = game("053-opened", "attack", "p1", true)
    const atk = put(s, "p1", "BSC31-X02", 2)
    s.players.p1.deck = ["BSC31-053", ...s.players.p1.deck]
    ok(act(s, "p1", { type: "attack", instanceId: atk.instanceId }), "フレンド持ちでアタック")
    settle(s, "053-opened")
    assert(s.players.p1.field.nexuses.some((x) => x.cardId === "BSC31-053"), "053-e1: フレンドでオープンされ無償配置できる")
}
{
    const s = game("053-aura", "attack")
    put(s, "p1", "BSC31-053", 0)
    const me = put(s, "p1", PRIV, 1)
    assert(effectiveBp(s, "p1", me) === 3000, "053-e2: 詩姫すべてBP+2000")
    const s2 = game("053-aura-main", "main")
    put(s2, "p1", "BSC31-053", 0)
    const me2 = put(s2, "p1", PRIV, 1)
    assert(effectiveBp(s2, "p1", me2) === 1000, "053-e2: メインでは上がらない")
}
{
    const s = game("053-flash", "attack")
    const nx = put(s, "p1", "BSC31-053", 2)
    const friend = put(s, "p1", "BSC31-037", 1, true)
    const atk = put(s, "p1", RED1, 1)
    attack(s, "p1", atk, "アタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    ok(act(s, "p1", { type: "activateAbility", instanceId: nx.instanceId, effectId: "BSC31-053-e3" }), "053-e3: フラッシュ起動")
    assert(nx.isRested && !friend.isRested, "053-e3: ネクサスを疲労させフレンド持ちを回復")
}

console.log("=== 054 二つの水上コテージ ===")
{
    const s = game("054-summon")
    put(s, "p1", "BSC31-054", 0)
    summon(s, "p1", "BSC31-040", "衣装コスト2を召喚")
    assert(s.players.p1.hand.length === 1, "054-e1: 衣装コスト2の召喚でドロー")
    const s2 = game("054-summon-cost5")
    put(s2, "p1", "BSC31-054", 0)
    summon(s2, "p1", "BSC31-015", "衣装コスト5を召喚")
    assert(s2.players.p1.hand.filter((x) => x === RED1).length === 0, "054-e1: コスト5では引かない")
}
{
    const s = game("054-immune")
    put(s, "p1", "BSC31-054", 2)
    const me = put(s, "p1", "BSC31-X04", 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(onField(s, "p1", me), "054-e2: フォーミュリアは相手効果で手札に戻らない")
    const s2 = game("054-immune-lv1")
    put(s2, "p1", "BSC31-054", 0)
    const me2 = put(s2, "p1", "BSC31-X04", 1)
    resolveAction(s2, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(!onField(s2, "p1", me2), "054-e2: Lv1では戻る")
}

console.log("=== 055 キラキラ軌跡 ===")
{
    const s = game("055-magic", "attack")
    const atk = put(s, "p1", RED1, 1)
    const ally = put(s, "p1", PRIV2, 1, true)
    attack(s, "p1", atk, "アタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.deck = [PRIV, ...s.players.p1.deck]
    s.players.p1.hand = ["BSC31-055"]
    ok(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "055を使用")
    assert(!ally.isRested && s.players.p1.hand.includes(PRIV), "055-e1: 私服がオープンされ詩姫が回復、カードは手札へ")
    assert(s.players.p1.field.magics.some((x) => x.cardId === "BSC31-055"), "055-e1: フィールドに置ける")
    const s2 = game("055-miss", "attack")
    const atk2 = put(s2, "p1", PRIV, 1)
    const ally2 = put(s2, "p1", PRIV2, 1, true)
    attack(s2, "p1", atk2, "アタック2")
    ok(act(s2, "p2", { type: "pass" }), "相手が見送る2")
    s2.players.p1.hand = ["BSC31-055"]
    ok(act(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "055を使用2")
    assert(ally2.isRested && s2.players.p1.hand.includes(RED1), "055-e1: 私服でなければ回復しない")
}

console.log("=== 056 私のグリモワール ===")
{
    const s = game("056-burst", "attack", "p2")
    placeBurst(s, "p1", "BSC31-056")
    s.players.p1.hand = [PRIV2]
    const atk = put(s, "p2", RED1, 1)
    attack(s, "p2", atk, "相手がアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(hasCard(s, "p1", PRIV2), "056-e1: ライフ減少後に詩姫コスト4以下を召喚できる")
    assert(s.players.p1.field.magics.some((x) => x.cardId === "BSC31-056"), "056-e1: フィールドに置ける")
}
{
    const s = game("056-magic", "attack")
    const atk = put(s, "p1", PRIV, 1)
    const opp = put(s, "p2", RED1, 1)
    attack(s, "p1", atk, "アタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.hand = ["BSC31-056"]
    ok(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "056を使用")
    assert(s.players.p1.field.magics.some((x) => x.cardId === "BSC31-056"), "056-e2: フィールドに置ける")
    assert(JSON.stringify(opp).includes("symbolSet") || JSON.stringify(s.timedEffects).includes("symbolSet"), "056-e2: 相手1体のシンボルを0にする")
}

console.log("=== 057 おしおきぱ～んちっ！ ===")
{
    const s = game("057-burst", "attack", "p2")
    placeBurst(s, "p1", "BSC31-057")
    const victim = put(s, "p1", RED1, 1)
    const ally = put(s, "p1", PRIV, 1, true)
    const opp = put(s, "p2", RED1, 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, undefined, ["red"], "spirit")
    assert(!onField(s, "p1", victim) && !onField(s, "p2", opp) && !ally.isRested, "057-e1: 破壊後に相手を戻し詩姫を回復")
    assert(s.players.p1.field.magics.some((x) => x.cardId === "BSC31-057"), "057-e1: フィールドに置ける")
}
{
    const s = game("057-magic", "attack")
    const atk = put(s, "p1", PRIV, 1)
    const opp = put(s, "p2", RED1, 1)
    attack(s, "p1", atk, "アタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.hand = ["BSC31-057"]
    ok(act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }), "057を使用")
    assert(!onField(s, "p2", opp) && s.players.p1.field.magics.some((x) => x.cardId === "BSC31-057"), "057-e2: 相手を戻してフィールドに置ける")
}

console.log("=== CP01 リリカ・レム ===")
{
    const s = game("cp01-accel", "attack")
    const atk = put(s, "p1", PRIV, 1)
    const small = put(s, "p2", "BSC31-025", 1)
    const big = put(s, "p2", "BS02-074", 1)
    attack(s, "p1", atk, "アタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.hand = ["BSC31-CP01"]
    ok(act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BSC31-CP01-e1" }), "CP01-e1: アクセル")
    assert(!onField(s, "p2", small) && onField(s, "p2", big), "CP01-e1: BP3000以下すべてデッキの下へ")
    assert(s.players.p1.hand.length === 1 && s.players.p1.tegamoto.includes("BSC31-CP01"), "CP01-e1: ドローして手元へ")
}
{
    const s = game("cp01-mill")
    put(s, "p1", "BSC31-CP01", 1)
    assert(hasGlobalConstraint(s, "millCap"), "CP01-e2: 破棄上限の制約が有効")
    const deckBefore = s.players.p2.deck.length
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "opponent", count: 5 }, undefined, ["yellow"], "spirit")
    assert(deckBefore - s.players.p2.deck.length === 2, "CP01-e2: デッキ破棄はターンに2枚まで")
}
{
    const s = game("cp01-attack", "attack")
    const host = combine(s, "p1", "BSC31-CP01", 2, "BSC31-049")
    attack(s, "p1", host, "合体中Lv2でアタック")
    assert(effectiveBp(s, "p1", host) >= 17000, "CP01-e3: 合体中BP+10000")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 2, "CP01-e4: ブロックされず黄シンボル追加（合体ブレイヴの黄と合わせて3減）")
}
{
    const s = game("cp01-aura", "attack")
    const host = put(s, "p1", "BSC31-CP01", 2)
    assert(effectiveBp(s, "p1", host) < 17000, "CP01-e3: アタック前はBP+10000しない")
    attack(s, "p1", host, "未合体Lv2でアタック")
    attachBrave(s, "p1", host, createInstance("BSC31-049", s.turn - 1, 0))
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", host) >= 17000, "CP01-e3: アタック中に合体してもBP+10000する（期間の書いていないアタック時はアタック中ずっと）")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 2, "CP01-e4: ブロックされなかったとき黄シンボル1つを追加（合体ブレイヴの黄と合わせて3減）")
}

console.log("=== CP03 ブレイン雪 ===")
{
    const s = game("cp03-free")
    const victim = put(s, "p1", PRIV2, 1)
    s.players.p1.hand = ["BSC31-CP03", "BSC31-CP03", "BSC31-CP03"]
    s.players.p2.deck = [SONG, RED1, RED1, ...s.players.p2.deck]
    const opp = put(s, "p2", RED1, 1)
    oppDestroys(s, victim)
    assert(fieldCards(s, "p1").filter((x) => x === "BSC31-CP03").length === 3, "CP03-e1: 手札3枚すべて無償召喚できる（Q12209）")
    assert(!onField(s, "p2", opp), "CP03-e2: マジック1枚ぶん相手を手札へ")
    const s2 = game("cp03-own")
    const victim2 = put(s2, "p1", PRIV2, 1)
    s2.players.p1.hand = ["BSC31-CP03"]
    ownDestroys(s2, victim2)
    assert(!hasCard(s2, "p1", "BSC31-CP03"), "CP03-e1: 自分の効果の破壊では召喚しない")
}

console.log("=== X01 レイ・オーバ ===")
{
    const s = game("x01-summon")
    s.players.p1.hand = ["BSC31-048", "BSC23-010"]
    summon(s, "p1", "BSC31-X01", "X01を召喚")
    assert(hasCard(s, "p1", "BSC23-010"), "X01-e1: 私服ブレイヴの後にレイ・オーバを召喚できる")
    assert(s.players.p1.field.combinedBraves.some((x) => x.cardId === "BSC31-048") || hasCard(s, "p1", "BSC31-048"), "X01-e1: 私服ブレイヴを無償召喚")
    const s2 = game("x01-no-brave")
    s2.players.p1.hand = ["BSC23-010"]
    summon(s2, "p1", "BSC31-X01", "X01を召喚2")
    assert(!hasCard(s2, "p1", "BSC23-010"), "X01-e1: ブレイヴを召喚しなければ次も召喚しない")
}
{
    const s = game("x01-immune")
    put(s, "p1", "BSC31-X01", 2)
    const me = put(s, "p1", PRIV, 1)
    resolveAction(s, "p2", null, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }, undefined, ["red"], "spirit")
    assert(onField(s, "p1", me), "X01-e2: Lv2で私服は相手効果で手札に戻らない")
}

console.log("=== X02 リューネ・マト ===")
{
    const s = game("x02-opened", "main", "p1", true)
    s.players.p1.deck = ["BSC31-X02", RED1, ...s.players.p1.deck]
    resolveAction(s, "p1", null, { type: "sequence", keepScope: true, actions: [{ type: "revealOpen", count: 2 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] }, undefined, ["yellow"], "spirit")
    settle(s, "x02-opened")
    assert(s.players.p1.hand.includes("BSC31-X02"), "X02-e1: オープンされ手札に加えられる")
}
{
    const s = game("x02-burst", "attack", "p2")
    placeBurst(s, "p1", "BSC31-X02")
    const atk = put(s, "p2", RED1, 1)
    attack(s, "p2", atk, "相手がアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(hasCard(s, "p1", "BSC31-X02") && !onField(s, "p2", atk), "X02-e2: BP15000以下をデッキの下へ戻し自身を召喚")
}
{
    const s = game("x02-friend", "attack")
    const me = put(s, "p1", "BSC31-X02", 2)
    s.players.p1.deck = ["BSC31-020", ...s.players.p1.deck]
    attack(s, "p1", me, "X02 Lv2でアタック")
    const got = s.players.p1.field.spirits.find((x) => x.cardId === "BSC31-020")
    assert(got !== undefined && got.isRested, "X02-e3: コスト5以上の詩姫を疲労召喚")
}

console.log("=== X04 フォーミュリア ===")
{
    const s = game("x04-direct", "attack")
    const me = put(s, "p1", "BSC31-X04", 1)
    const target = put(s, "p2", RED1, 1, true)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: target.instanceId }), "X04-e1: 疲労状態を指定してアタック（Q12206）")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: target.instanceId }) !== null, "X04-e1: 疲労状態の指定先はブロックできない")
    assert(!onField(s, "p2", target) && s.players.p2.life === 5, "X04-e1: 指定した疲労スピリットとバトルして破壊する")
}
{
    const s = game("x04-life", "attack")
    put(s, "p1", "BSC31-X05", 1)
    const me = put(s, "p1", "BSC31-X04", 2)
    const blk = put(s, "p2", "BS02-074", 1)
    attack(s, "p1", me, "X04 Lv2でアタック")
    assert(s.players.p1.hand.length === 1, "X04-e4: アタック時ドロー")
    closeFlash(s)
    ok(act(s, "p2", { type: "block", instanceId: blk.instanceId }), "ブロック")
    closeFlash(s)
    assert(s.players.p2.life === 3, "X04-e2: ブロッカーが戻ってもバトル終了時にライフ2減（Q12207）")
}

console.log("=== X05 ゲイル・フェニーク ===")
{
    const s = game("x05-summon")
    const ally = put(s, "p1", "BSC31-X04", 1)
    summon(s, "p1", "BSC31-X05", "X05を召喚")
    const me = s.players.p1.field.spirits.find((x) => x.cardId === "BSC31-X05")!
    assert(ally.cores === 2 && me.cores === 2, "X05-e1: ダブルビビッドすべてにコア1個ずつ")
}
{
    const s = game("x05-battle-end", "attack")
    const me = put(s, "p1", "BSC31-X05", 3)
    const blk = put(s, "p2", "BS02-074", 1)
    const reserveBefore = s.players.p1.reserve
    attack(s, "p1", me, "X05 Lv2でアタック")
    closeFlash(s)
    ok(act(s, "p2", { type: "block", instanceId: blk.instanceId }), "ブロック")
    closeFlash(s)
    assert(!me.isRested && s.players.p1.reserve === reserveBefore - 2, "X05-e2: バトル終了時に2コスト払って回復")
}
{
    const s = game("x05-field-pay", "attack", "p1", true)
    const ally = put(s, "p1", PRIV, 2)
    const me = put(s, "p1", "BSC31-X05", 3)
    const blk = put(s, "p2", "BS02-074", 1)
    s.players.p1.reserve = 1
    const coresBefore = s.players.p1.reserve + ally.cores + me.cores
    const trashBefore = s.players.p1.trashCores
    attack(s, "p1", me, "X05 Lv2でアタック（リザーブ1個）")
    closeFlash(s)
    ok(act(s, "p2", { type: "block", instanceId: blk.instanceId }), "ブロック")
    closeFlash(s)
    // 支払いは spread（フィールド＋リザーブから選ぶ）なので、フィールドの味方も支払い先の候補に出る
    let sawFieldCandidate = false
    for (let i = 0; i < 16 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.candidates.includes(ally.instanceId)) sawFieldCandidate = true
        if (pc.kind === "option") ok(handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! }), `X05-e2: 選択（${pc.prompt}）`)
        else if (pc.kind === "target") ok(handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates.includes(ally.instanceId) ? ally.instanceId : pc.candidates[0]! }), "X05-e2: 支払い先選択")
        else if (pc.kind === "card") ok(handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices![0]! }), "X05-e2: カード選択")
        else ok(handleAction(s, pc.pid, { type: "resolveChoice" }), "X05-e2: 選択を終える")
    }
    assert(sawFieldCandidate, "X05-e2: フィールドのコアも支払い先に選べる")
    assert(s.pendingChoice === null && !me.isRested && s.players.p1.reserve + ally.cores + me.cores === coresBefore - 2 && s.players.p1.trashCores === trashBefore + 2, "X05-e2: 2コストはフィールドのコアからも払える")
}
{
    const s = game("x05-unblockable", "attack")
    put(s, "p1", "BSC31-X04", 1)
    const me = put(s, "p1", "BSC31-X05", 3)
    const blk = put(s, "p2", RED1, 1)
    attack(s, "p1", me, "X05 Lv2でアタック2")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "X05-e3: フォーミュリアがいる間ブロックされない")
}

console.log("=== X06 トリックスター ===")
{
    const s = game("x06-summon")
    s.players.p1.trashCards = [PRIV, PRIV2, "BSC16-005", "BSC31-X06"]
    summon(s, "p1", "BSC31-X06", "X06を召喚")
    assert(hasCard(s, "p1", PRIV) && hasCard(s, "p1", PRIV2) && hasCard(s, "p1", "BSC16-005"), "X06-e1: トラッシュの私服3枚まで無償召喚")
    assert(fieldCards(s, "p1").filter((x) => x === "BSC31-X06").length === 1, "X06-e1: 同名カードは召喚しない")
}
{
    const s = game("x06-unblocked", "attack")
    put(s, "p1", "BSC31-X06", 2)
    const atk = put(s, "p1", PRIV, 1)
    const blk = put(s, "p2", "BS02-074", 1)
    s.players.p1.hand = [RED1]
    attack(s, "p1", atk, "私服でアタック")
    closeFlash(s)
    ok(act(s, "p2", { type: "block", instanceId: blk.instanceId }), "ブロック")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 4 && s.players.p1.hand.length === 0, "X06-e2: 手札を破棄しブロックされなかったものとして扱う")
    assert(onField(s, "p1", atk), "X06-e2: BPを比べないのでアタッカーは残る")
}

console.log("すべてのチェックに合格しました 🎉（part1965）")
