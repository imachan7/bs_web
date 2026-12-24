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
import { hasGlobalConstraint } from "../../shared/rules"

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
    ["BSC31-034", "［夏休み］ダイヤ・ルーン", "spirit", 3],
    ["BSC31-035", "［夏休み］リオル・ティーダ", "spirit", 3],
    ["BSC31-037", "［学園制服］ドーラ・クルセイル", "spirit", 1],
    ["BSC31-038", "［リトルシスター］ドーラ・クルセイル", "spirit", 1],
    ["BSC31-040", "［アイドルマジシャン］マウ・チュッチュ", "spirit", 2],
    ["BSC31-041", "［学園制服］シシノ・クワトロ", "spirit", 3],
    ["BSC31-042", "［四天童女］シシノ・クワトロ", "spirit", 5],
    ["BSC31-046", "［うきうきペンタンボート］ラクェル", "spirit", 5],
    ["BSC31-047", "［煌く歌天使］ソフィア", "spirit", 6],
])

console.log("=== 034 ダイヤ・ルーン ===")
{
    const s = game("034-attack", "attack")
    const me = put(s, "p1", "BSC31-034", 1)
    put(s, "p1", PRIV, 1)
    const opp = put(s, "p2", RED1, 2)
    attack(s, "p1", me, "034でアタック")
    assert(opp.cores === 1, "034-e1: マイユニットで相手のコア1個をリザーブへ")
    const s2 = game("034-partner", "attack")
    const atk = put(s2, "p1", "BSC31-035", 1)
    put(s2, "p1", "BSC31-034", 2)
    const opp2 = put(s2, "p2", RED1, 3)
    attack(s2, "p1", atk, "035でアタックし034を並べる")
    assert(opp2.cores === 2, "034-e2: 並べられたとき相手のコア1個をリザーブへ")
}

console.log("=== 035 リオル・ティーダ ===")
{
    const s = game("035-attack", "attack")
    const me = put(s, "p1", "BSC31-035", 1)
    put(s, "p1", PRIV, 1)
    attack(s, "p1", me, "035でアタック")
    assert(s.players.p1.hand.length === 1, "035-e1: マイユニットで1枚ドロー")
    const s2 = game("035-partner", "attack")
    const atk = put(s2, "p1", "BSC31-034", 1)
    put(s2, "p1", "BSC31-035", 2)
    const opp = put(s2, "p2", RED1, 1)
    attack(s2, "p1", atk, "034でアタックし035を並べる")
    assert(!onField(s2, "p2", opp), "035-e2: 並べられたときBP5000以下を破壊")
}

console.log("=== 037 ドーラ・クルセイル ===")
{
    const s = game("037-friend", "attack")
    const me = put(s, "p1", "BSC31-037", 1)
    s.players.p1.deck = [PRIV2, ...s.players.p1.deck]
    attack(s, "p1", me, "037でアタック")
    const got = s.players.p1.field.spirits.find((x) => x.cardId === PRIV2)
    assert(got !== undefined && got.isRested, "037-e1: コスト1の詩姫を疲労召喚")
    const s2 = game("037-miss", "attack")
    const me2 = put(s2, "p1", "BSC31-037", 1)
    s2.players.p1.deck = ["BSC16-009", ...s2.players.p1.deck]
    attack(s2, "p1", me2, "037でアタック2")
    assert(s2.players.p1.trashCards.includes("BSC16-009") && !hasCard(s2, "p1", "BSC16-009"), "037-e1: コスト5は破棄")
}

console.log("=== 038 リトルシスター ドーラ ===")
{
    const s = game("038-opened", "attack", "p1", true)
    const atk = put(s, "p1", "BSC31-X02", 2)
    s.players.p1.deck = ["BSC31-038", ...s.players.p1.deck]
    ok(act(s, "p1", { type: "attack", instanceId: atk.instanceId }), "フレンド持ちでアタック")
    settle(s, "038-opened")
    assert(s.players.p1.hand.includes("BSC31-038") && !s.players.p1.trashCards.includes("BSC31-038"), "038-e1: フレンドでオープンされ手札に加えられる")
}
{
    const s = game("038-accel", "attack")
    const atk = put(s, "p1", PRIV, 1)
    const a = put(s, "p2", "BSC31-025", 1)
    const b = put(s, "p2", PRIV, 1)
    const big = put(s, "p2", "BS02-074", 1)
    attack(s, "p1", atk, "私服でアタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.hand = ["BSC31-038"]
    const reserveBefore = s.players.p1.reserve
    ok(act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BSC31-038-e2" }), "038-e2: アクセル")
    assert(!onField(s, "p2", a) && !onField(s, "p2", b) && onField(s, "p2", big), "038-e2: BP-3000で0になった2体を破壊")
    assert(s.players.p1.tegamoto.includes("BSC31-038"), "038-e2: 使用後は手元へ")
    assert(s.players.p1.reserve === reserveBefore - 2, "038-e2: コスト3に黄軽減1")
}

console.log("=== 040 マウ・チュッチュ ===")
{
    const s = game("040-destroy")
    const me = put(s, "p1", "BSC31-040", 1)
    s.players.p1.deck = [PRIV, RED1, RED1, ...s.players.p1.deck]
    oppDestroys(s, me)
    assert(s.players.p1.hand.includes(PRIV) && s.players.p1.trashCards.filter((x) => x === RED1).length === 2, "040-e1: シャイニーハーツ1枚を手札へ、残り破棄")
    const s2 = game("040-destroy-own")
    const me2 = put(s2, "p1", "BSC31-040", 1)
    s2.players.p1.deck = [PRIV, ...s2.players.p1.deck]
    ownDestroys(s2, me2)
    assert(!s2.players.p1.hand.includes(PRIV), "040-e1: 自分の効果の破壊では発揮しない")
}
{
    const s = game("040-name-formula", "attack")
    put(s, "p1", "BSC31-040", 3)
    const me = put(s, "p1", "BSC31-X05", 3)
    const blk = put(s, "p2", RED1, 1)
    attack(s, "p1", me, "X05 Lv2でアタック")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: blk.instanceId }) !== null, "040-e2: Lv3はフォーミュリアとして扱いX05はブロックされない")
    const s2 = game("040-name-lv2", "attack")
    put(s2, "p1", "BSC31-040", 2)
    const me2 = put(s2, "p1", "BSC31-X05", 3)
    const blk2 = put(s2, "p2", RED1, 1)
    attack(s2, "p1", me2, "X05 Lv2でアタック2")
    closeFlash(s2)
    assert(act(s2, "p2", { type: "block", instanceId: blk2.instanceId }) === null, "040-e2: Lv2ではフォーミュリアとして扱わない（Q12193）")
}
{
    const s = game("040-name-gale", "attack")
    put(s, "p1", "BSC31-040", 3)
    const me = put(s, "p1", "BSC31-X04", 1)
    const blk = put(s, "p2", "BS02-074", 1)
    attack(s, "p1", me, "X04でアタック")
    closeFlash(s)
    ok(act(s, "p2", { type: "block", instanceId: blk.instanceId }), "ブロック")
    closeFlash(s)
    assert(s.players.p2.life === 3, "040-e3: Lv3はゲイルとして扱いX04のライフ2減が発揮")
}

console.log("=== 041 シシノ・クワトロ ===")
{
    const s = game("041-friend", "attack")
    const me = put(s, "p1", "BSC31-041", 1)
    s.players.p1.deck = ["BSC16-016", ...s.players.p1.deck]
    attack(s, "p1", me, "041でアタック")
    const got = s.players.p1.field.spirits.find((x) => x.cardId === "BSC16-016")
    assert(got !== undefined && got.isRested, "041-e1: コスト4の詩姫を疲労召喚")
    const s2 = game("041-miss", "attack")
    const me2 = put(s2, "p1", "BSC31-041", 1)
    s2.players.p1.deck = [PRIV, ...s2.players.p1.deck]
    attack(s2, "p1", me2, "041でアタック2")
    assert(s2.players.p1.trashCards.includes(PRIV) && !hasCard(s2, "p1", PRIV), "041-e1: コスト0は破棄")
}

console.log("=== 042 四天童女シシノ ===")
{
    const s = game("042-opened", "attack")
    const atk = put(s, "p1", "BSC31-037", 1)
    const opp = put(s, "p2", RED1, 1)
    s.players.p1.deck = ["BSC31-042", ...s.players.p1.deck]
    attack(s, "p1", atk, "フレンドでアタックし042をオープン")
    assert(hasCard(s, "p1", "BSC31-042"), "042-e1/e2: Sバーストをただちに発動し自身を召喚")
    assert(!onField(s, "p2", opp) && s.players.p2.hand.includes(RED1), "042-e2: BP6000以下を手札へ戻す")
}
{
    const s = game("042-burst", "attack", "p2")
    placeBurst(s, "p1", "BSC31-042")
    const atk = put(s, "p2", RED1, 1)
    attack(s, "p2", atk, "相手がアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p1")
    assert(s.players.p1.life === 4 && hasCard(s, "p1", "BSC31-042"), "042-e2: ライフ減少後に発動し召喚")
    assert(!onField(s, "p2", atk), "042-e2: アタッカーも手札へ戻る")
}
{
    const s = game("042-attack", "attack")
    const me = put(s, "p1", "BSC31-042", 3)
    s.players.p1.hand = ["BSC31-037"]
    attack(s, "p1", me, "042 Lv2でアタック")
    assert(hasCard(s, "p1", "BSC31-037"), "042-e3: フレンド持ちを無償召喚できる")
    const s2 = game("042-attack-lv1", "attack")
    const me2 = put(s2, "p1", "BSC31-042", 1)
    s2.players.p1.hand = ["BSC31-037"]
    attack(s2, "p1", me2, "042 Lv1でアタック")
    assert(!hasCard(s2, "p1", "BSC31-037"), "042-e3: Lv1では召喚しない")
}

console.log("=== 046 ラクェル ===")
{
    const s = game("046-attack", "attack")
    const me = put(s, "p1", "BSC31-046", 1)
    put(s, "p1", "BSC16-023", 1)
    attack(s, "p1", me, "046でアタック")
    assert(!me.isRested, "046-e1: ペンタンを並べて自身が回復")
    const s2 = game("046-no-pentan", "attack")
    const me2 = put(s2, "p1", "BSC31-046", 1)
    put(s2, "p1", PRIV, 1)
    attack(s2, "p1", me2, "046でアタック2")
    assert(me2.isRested, "046-e1: ペンタンがいなければ回復しない")
}

console.log("=== 047 ソフィア ===")
{
    const s = game("047-kourin", "attack")
    const host = put(s, "p1", "BSC31-004", 1)
    const opp = put(s, "p2", RED1, 1)
    attack(s, "p1", host, "コスト4でアタック")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = ["BSC31-047", PRIV2]
    ok(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), "047-e1: コスト3以上に煌臨")
    assert(host.cardId === "BSC31-047" && String(s.players.p1.soulCore?.zone) === "trash", "047-e1: 重なりソウルコアはトラッシュ")
    assert(hasCard(s, "p1", PRIV2), "047-e2: 詩姫コスト6以下を無償召喚できる")
    assert(!onField(s, "p2", opp) && s.players.p2.hand.includes(RED1), "047-e2: 召喚したコスト以下を手札へ戻す")
    const s2 = game("047-host-cost2", "attack")
    const host2 = put(s2, "p1", "BSC31-001", 1)
    attack(s2, "p1", host2, "コスト2でアタック")
    ok(act(s2, "p2", { type: "pass" }), "相手が見送る2")
    s2.players.p1.soulCore = { zone: "reserve" }
    s2.players.p1.hand = ["BSC31-047"]
    assert(act(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) !== null, "047-e1: コスト2には煌臨できない")
}
{
    const s = game("047-no-summon", "attack")
    const host = put(s, "p1", "BSC31-004", 1)
    const opp = put(s, "p2", RED1, 1)
    attack(s, "p1", host, "コスト4でアタック2")
    ok(act(s, "p2", { type: "pass" }), "相手が見送る2")
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p1.hand = ["BSC31-047", RED1]
    ok(act(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }), "047-e1: 煌臨する")
    assert(host.cardId === "BSC31-047" && onField(s, "p2", opp) && !s.players.p2.hand.includes(RED1), "047-e2: 召喚しなかったときは手札へ戻す効果も出ない")
}

console.log("すべてのチェックに合格しました 🎉（part1964）")
