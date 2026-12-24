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
    ["BSC31-001", "［夏休み］ラビィ・ダーリン", "spirit", 2],
    ["BSC31-004", "［夏休み］ジークフリーダ", "spirit", 4],
    ["BSC31-006", "［サマーフレンド］バンリ・ソラ", "spirit", 5],
    ["BSC31-009", "［学園制服］バンリ・ゼル", "spirit", 6],
    ["BSC31-010", "［歌姫の覇王］バンリ・ゼル", "spirit", 7],
    ["BSC31-011", "［夏休み］フォンニーナ", "spirit", 4],
    ["BSC31-012", "［夏休み］キャンディ・サード", "spirit", 5],
    ["BSC31-013", "［サマーフレンド］ゼクシア・テンマ", "spirit", 4],
    ["BSC31-014", "ジャコミーナ・キット", "spirit", 2],
    ["BSC31-015", "［学園制服］ジャコミーナ・キット", "spirit", 5],
    ["BSC31-016", "［学園制服］ローズ・ベリィ", "spirit", 4],
])

console.log("=== 001 ラビィ・ダーリン ===")
{
    const s = game("001-onstage", "attack")
    const me = put(s, "p1", "BSC31-001", 1)
    s.players.p1.hand = ["BSC16-004"]
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-001-e1" }), "001-e1: オンステージ")
    assert(hasCard(s, "p1", "BSC16-004") && !hasCard(s, "p1", "BSC31-001"), "001-e1: 衣装版を召喚")
    assert(s.players.p1.deck.at(-1) === "BSC31-001" && s.players.p1.hand.length === 1, "001-e1: 自身はデッキの下、1枚ドロー")
    const s2 = game("001-private", "attack")
    const me2 = put(s2, "p1", "BSC31-001", 1)
    s2.players.p1.hand = [PRIV2]
    assert(act(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BSC31-001-e1" }) !== null, "001-e1: 衣装でない同名は候補にならない")
    assert(onField(s2, "p1", me2), "001-e1: 使えなければ戻らない")
}
{
    const s = game("001-partner", "attack")
    const atk = put(s, "p1", "BSC31-004", 2)
    const me = put(s, "p1", "BSC31-001", 2)
    const before = atk.cores + me.cores
    attack(s, "p1", atk, "004でアタックし001を並べる")
    assert(atk.cores + me.cores === before + 1, "001-e2: 並べられたときボイドからコア1個")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    const atk2 = put(s, "p1", "BSC31-034", 1)
    me.isRested = false
    const before2 = atk.cores + me.cores + atk2.cores
    attack(s, "p1", atk2, "別のマイユニットでアタックし001を並べる")
    assert(atk.cores + me.cores + atk2.cores === before2, "001-e2: ターンに1回")
}

console.log("=== 004 ジークフリーダ ===")
{
    const s = game("004-own-nexus")
    put(s, "p1", NEXUS, 0)
    const opp = put(s, "p2", RED1)
    summon(s, "p1", "BSC31-004", "004を召喚")
    assert(s.players.p1.field.nexuses.length === 0 && !onField(s, "p2", opp) && s.players.p2.hand.includes(RED1), "004-e1: 自分のネクサスを戻し相手スピリットも手札へ")
    const s2 = game("004-opp-nexus")
    put(s2, "p2", NEXUS, 0)
    const opp2 = put(s2, "p2", RED1)
    summon(s2, "p1", "BSC31-004", "004を召喚2")
    assert(s2.players.p2.field.nexuses.length === 0 && onField(s2, "p2", opp2), "004-e1: 相手のネクサスではバウンスしない")
    const s3 = game("004-no-nexus")
    const opp3 = put(s3, "p2", RED1)
    summon(s3, "p1", "BSC31-004", "004を召喚3")
    assert(onField(s3, "p2", opp3) && hasCard(s3, "p1", "BSC31-004"), "004-e1: ネクサスが無ければ何も起きない")
    const s4 = game("004-choice", "main", "p1", true)
    put(s4, "p1", NEXUS, 0)
    put(s4, "p2", NEXUS, 0)
    const opp4 = put(s4, "p2", RED1)
    s4.players.p1.hand = ["BSC31-004"]
    ok(act(s4, "p1", { type: "summon", handIndex: 0 }), "004を召喚4")
    answer(s4, "p1", { option: "相手のネクサス" })
    settle(s4, "004-choice")
    assert(s4.players.p2.field.nexuses.length === 0 && s4.players.p1.field.nexuses.length === 1 && onField(s4, "p2", opp4), "004-e1: 対話で相手のネクサスを選べる")
}
{
    const s = game("004-symbol", "attack")
    const me = put(s, "p1", "BSC31-004", 2)
    put(s, "p1", PRIV, 1)
    attack(s, "p1", me, "004 Lv2でアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.life === 3, "004-e2: ブロックされず黄シンボル追加でライフ2減")
    const s2 = game("004-blocked", "attack")
    const me2 = put(s2, "p1", "BSC31-004", 2)
    put(s2, "p1", PRIV, 1)
    const blk = put(s2, "p2", "BS02-074", 1)
    attack(s2, "p1", me2, "004 Lv2でアタック2")
    closeFlash(s2)
    ok(act(s2, "p2", { type: "block", instanceId: blk.instanceId }), "ブロック")
    closeFlash(s2)
    assert(s2.players.p2.life === 5, "004-e2: ブロックされたらシンボルは増えない")
}

console.log("=== 006 バンリ・ソラ ===")
{
    const s = game("006-summon")
    const ally = put(s, "p1", RED1, 1, true)
    s.players.p1.deck = [PRIV, ...Array.from({ length: 38 }, () => RED1), PRIV2]
    summon(s, "p1", "BSC31-006", "006を召喚")
    assert(!ally.isRested && s.players.p1.hand.includes(PRIV) && s.players.p1.hand.includes(PRIV2), "006-e1: 疲労した味方を回復し上下から引く")
    const s2 = game("006-no-rested")
    summon(s2, "p1", "BSC31-006", "006を召喚2")
    assert(s2.players.p1.hand.length === 1, "006-e1: 回復できる味方がいなければ1枚だけ")
}
{
    const s = game("006-attack", "attack")
    const me = put(s, "p1", "BSC31-006", 2)
    s.players.p1.deck = ["BSC31-009", ...s.players.p1.deck]
    attack(s, "p1", me, "006 Lv2でアタック")
    assert(hasCard(s, "p1", "BSC31-009"), "006-e2: 指定名を無償召喚")
    const s2 = game("006-attack-miss", "attack")
    const me2 = put(s2, "p1", "BSC31-006", 2)
    attack(s2, "p1", me2, "006 Lv2でアタック2")
    assert(s2.players.p1.hand.includes(RED1) && fieldCards(s2, "p1").length === 1, "006-e2: 指定外は手札へ")
}

console.log("=== 009 バンリ・ゼル ===")
for (const [cores, rested, label] of [[1, true, "Lv1"], [2, false, "Lv2"]] as const) {
    const s = game(`009-${cores}`, "attack")
    const me = put(s, "p1", "BSC31-009", cores)
    s.players.p1.deck = ["BSC31-020", ...s.players.p1.deck]
    attack(s, "p1", me, `009 ${label}でアタック`)
    const got = s.players.p1.field.spirits.find((x) => x.cardId === "BSC31-020")
    assert(got !== undefined && got.isRested === rested, `009-e1/e2: ${label}では${rested ? "疲労" : "回復"}状態でフレンド召喚`)
}
{
    const s = game("009-miss", "attack")
    const me = put(s, "p1", "BSC31-009", 1)
    s.players.p1.deck = ["BSC28-016", ...s.players.p1.deck]
    attack(s, "p1", me, "009でアタック（コスト9）")
    assert(!hasCard(s, "p1", "BSC28-016") && s.players.p1.trashCards.includes("BSC28-016"), "009-e1: コスト9は破棄")
}

console.log("=== 010 歌姫の覇王バンリ・ゼル ===")
{
    const s = game("010-normal")
    const opp = put(s, "p2", RED1)
    summon(s, "p1", "BSC31-010", "010を通常召喚")
    assert(onField(s, "p2", opp), "010-e1: 通常召喚では破壊しない")
    const s2 = game("010-effect")
    const opp2 = put(s2, "p2", RED1)
    s2.players.p1.hand = ["BSC31-010"]
    resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { nameIncludes: "バンリ・ゼル" } }, undefined, ["yellow"], "spirit")
    assert(hasCard(s2, "p1", "BSC31-010") && !onField(s2, "p2", opp2), "010-e1: 効果召喚で相手を破壊")
}
{
    const s = game("010-kido", "attack")
    const me = put(s, "p1", "BSC31-010", 4)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    me.soulCoreOn = true
    placeBurst(s, "p1", "BSC30-013")
    const reserveBefore = s.players.p2.reserve
    attack(s, "p1", me, "010 Lv3でアタック")
    assert(String(s.players.p1.soulCore?.zone) === "trash", "010-e2: ソウルコアをトラッシュへ")
    assert(s.players.p2.life === 4 && s.players.p2.reserve === reserveBefore + 1, `010-e2: Sバースト後に相手ライフのコアをリザーブへ（life=${s.players.p2.life} reserve=${s.players.p2.reserve}/${reserveBefore} burst=${s.players.p1.burst} field=${fieldCards(s, "p1")} flash=${s.isFlashTiming} pending=${s.pendingChoice?.prompt ?? "なし"}）`)
    const s2 = game("010-no-soul", "attack")
    const me2 = put(s2, "p1", "BSC31-010", 3)
    placeBurst(s2, "p1", "BSC30-013")
    attack(s2, "p1", me2, "010 Lv2でアタック（ソウルなし）")
    assert(s2.players.p2.life === 5 && s2.players.p1.burst === "BSC30-013", "010-e2: ソウルコアが無ければ使えない")
}

console.log("=== 011 フォンニーナ ===")
{
    const s = game("011-myunit", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-011", 1)
    put(s, "p1", PRIV, 1)
    const other = put(s, "p1", PRIV2, 1, true)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "011でアタック")
    for (let i = 0; i < 16 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target" && pc.candidates.includes(other.instanceId)) answer(s, "p1", { instanceId: other.instanceId })
        else if (pc.kind === "option") answer(s, pc.pid, { option: pc.options![0]! })
        else if (pc.kind === "target") answer(s, pc.pid, { instanceId: pc.candidates[0]! })
        else if (pc.kind === "card") answer(s, pc.pid, { cardIndex: pc.cardIndices![0]! })
        else ok(handleAction(s, pc.pid, { type: "resolveChoice" }), "011-myunit: 選択を終える")
    }
    assert(!other.isRested, "011-e1: 同名以外の私服が回復")
    const s2 = game("011-swap", "attack")
    const me2 = put(s2, "p1", "BSC31-011", 2)
    s2.players.p1.hand = ["BSC16-016"]
    attack(s2, "p1", me2, "011 Lv2でアタック")
    assert(hasCard(s2, "p1", "BSC16-016") && !hasCard(s2, "p1", "BSC31-011"), "011-e2: 自身を戻して同名を召喚")
    assert(s2.battle?.attackerInstanceId !== s2.players.p1.field.spirits[0]?.instanceId, "011-e2: 召喚した個体はアタッカーにならない")
    const s3 = game("011-no-hand", "attack")
    const me3 = put(s3, "p1", "BSC31-011", 2)
    attack(s3, "p1", me3, "011 Lv2でアタック（手札なし）")
    assert(onField(s3, "p1", me3), "011-e2: 手札に同名が無ければ払えない")
}

console.log("=== 012 キャンディ・サード ===")
{
    const s = game("012-mixed", "attack")
    const me = put(s, "p1", "BSC31-012", 1)
    put(s, "p1", PRIV, 1)
    const sp = put(s, "p2", RED1)
    const ult = put(s, "p2", ULT, 3)
    attack(s, "p1", me, "012でアタック")
    closeFlash(s)
    assert(act(s, "p2", { type: "block", instanceId: sp.instanceId }) !== null, "012-e1: スピリット1体ではブロックできない")
    assert(act(s, "p2", { type: "block", instanceId: ult.instanceId }) !== null, "012-e1: スピリット1体＋アルティメット1体でもできない（Q12176）")
}
{
    const s = game("012-two", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-012", 1)
    put(s, "p1", PRIV, 1)
    const a = put(s, "p2", RED1)
    const b = put(s, "p2", RED1)
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "012でアタック2")
    settle(s, "012-two-attack")
    closeFlash(s)
    ok(act(s, "p2", { type: "block", instanceId: a.instanceId }), "1体目でブロック")
    ok(act(s, "p2", { type: "block", instanceId: b.instanceId }), "2体目でブロック")
    assert(s.pendingChoice?.pid === "p1", "012-e1: バトルする1体はアタック側が選ぶ（Q12177）")
    answer(s, "p1", { instanceId: b.instanceId })
    assert(onField(s, "p2", a) && a.isRested, "012-e1: 選ばれなかったブロッカーは疲労したまま（Q12178）")
}
{
    const s = game("012-unblocked", "attack")
    const me = put(s, "p1", "BSC31-012", 3)
    s.players.p1.hand = ["BSC28-012"]
    attack(s, "p1", me, "012 Lv2でアタック")
    closeFlash(s)
    takeLifeAndResolve(s, "p2")
    assert(hasCard(s, "p1", "BSC28-012"), "012-e2: ブロックされず同名を召喚できる")
    const s2 = game("012-blocked", "attack")
    const me2 = put(s2, "p1", "BSC31-012", 3)
    s2.players.p1.hand = ["BSC28-012"]
    const blk = put(s2, "p2", "BS02-074", 1)
    attack(s2, "p1", me2, "012 Lv2でアタック2")
    closeFlash(s2)
    ok(act(s2, "p2", { type: "block", instanceId: blk.instanceId }), "ブロック2")
    closeFlash(s2)
    assert(!hasCard(s2, "p1", "BSC28-012"), "012-e2: ブロックされたら召喚しない")
}

console.log("=== 013 ゼクシア・テンマ ===")
{
    const s = game("013-opened", "attack", "p1", true)
    const atk = put(s, "p1", "BSC31-X02", 2)
    s.players.p1.deck = ["BSC31-013", ...s.players.p1.deck]
    ok(act(s, "p1", { type: "attack", instanceId: atk.instanceId }), "フレンド持ちでアタック")
    settle(s, "013-opened")
    const got = s.players.p1.field.spirits.find((x) => x.cardId === "BSC31-013")
    assert(got !== undefined && got.isRested, "013-e1: フレンドでオープンされ疲労召喚できる")
}
{
    const s = game("013-rest", "attack")
    put(s, "p1", "BSC31-013", 1)
    const atk = put(s, "p1", "BSC31-037", 1)
    attack(s, "p1", atk, "別のフレンドでアタック")
    assert(s.players.p1.hand.includes(RED1) && !s.players.p1.trashCards.includes(RED1), "013-e2: 破棄されるカードが手札へ")
}
{
    const s = game("013-swap-top", "attack", "p1", true)
    const me = put(s, "p1", "BSC31-013", 3)
    s.players.p1.hand = ["BSC28-017"]
    ok(act(s, "p1", { type: "attack", instanceId: me.instanceId }), "013 Lv2でアタック")
    answer(s, "p1", { option: "発動する" })
    answer(s, "p1", { option: "デッキの上" })
    settle(s, "013-swap-top")
    assert(hasCard(s, "p1", "BSC28-017") && s.players.p1.deck[0] === "BSC31-013", "013-e3: デッキの上に戻して召喚")
    const s2 = game("013-swap-bottom", "attack", "p1", true)
    const me2 = put(s2, "p1", "BSC31-013", 3)
    s2.players.p1.hand = ["BSC28-017"]
    ok(act(s2, "p1", { type: "attack", instanceId: me2.instanceId }), "013 Lv2でアタック2")
    answer(s2, "p1", { option: "発動する" })
    answer(s2, "p1", { option: "デッキの下" })
    settle(s2, "013-swap-bottom")
    assert(hasCard(s2, "p1", "BSC28-017") && s2.players.p1.deck.at(-1) === "BSC31-013", "013-e3: デッキの下に戻して召喚")
    const s3 = game("013-no-hand", "attack")
    const me3 = put(s3, "p1", "BSC31-013", 3)
    attack(s3, "p1", me3, "013 Lv2でアタック（手札なし）")
    assert(onField(s3, "p1", me3), "013-e3: 手札に同名が無ければ払えない")
}

console.log("=== 014・015 ジャコミーナ・キット ===")
{
    const s = game("014-onstage", "attack")
    const me = put(s, "p1", "BSC31-014", 1)
    s.players.p1.hand = ["P16-17"]
    ok(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BSC31-014-e1" }), "014-e1: オンステージ")
    assert(hasCard(s, "p1", "P16-17") && s.players.p1.hand.length === 1, "014-e1: 衣装版召喚＋ドロー")
}
{
    const s = game("015-summon")
    const opp = put(s, "p2", RED1)
    s.players.p1.deck = ["P16-17", "BSC31-014", RED1, ...s.players.p1.deck]
    summon(s, "p1", "BSC31-015", "015を召喚")
    assert(s.players.p1.hand.includes("P16-17") && s.players.p1.hand.includes("BSC31-014") && s.players.p1.trashCards.includes(RED1), "015-e1: セイクリッドソーズを全部手札へ、残り破棄")
    assert(onField(s, "p2", opp), "015-e1: 通常召喚ではバウンスしない")
    const s2 = game("015-effect")
    const opp2 = put(s2, "p2", RED1)
    s2.players.p1.hand = ["BSC31-015"]
    s2.players.p1.deck = [RED1, RED1, RED1, ...s2.players.p1.deck]
    resolveAction(s2, "p1", null, { type: "moveCards", from: "hand", count: 1, dest: "summon", pay: "free", pick: { nameIncludes: "ジャコミーナ・キット" } }, undefined, ["yellow"], "spirit")
    assert(hasCard(s2, "p1", "BSC31-015") && !onField(s2, "p2", opp2), "015-e1: 効果召喚ならバウンスも起きる")
}
{
    const s = game("015-destroy")
    const me = put(s, "p1", "BSC31-015", 3)
    const ally = put(s, "p1", PRIV, 1, true)
    oppDestroys(s, me)
    assert(!ally.isRested, "015-e2: 相手による破壊で詩姫が回復")
    const s2 = game("015-destroy-own")
    const me2 = put(s2, "p1", "BSC31-015", 3)
    const ally2 = put(s2, "p1", PRIV, 1, true)
    ownDestroys(s2, me2)
    assert(ally2.isRested, "015-e2: 自分の効果の破壊では回復しない")
}

console.log("=== 016 ローズ・ベリィ ===")
{
    const s = game("016-summon")
    summon(s, "p1", "BSC31-016", "016を召喚")
    assert(s.players.p1.hand.length === 1, "016-e1: 召喚時1枚ドロー")
    const s2 = game("016-put")
    put(s2, "p1", "BSC31-016", 1)
    assert(s2.players.p1.hand.length === 0, "016-e1: 場に出ただけでは引かない")
    const s3 = game("016-onstage", "attack")
    const me3 = put(s3, "p1", "BSC31-016", 4)
    s3.players.p1.hand = ["BSC23-012"]
    ok(act(s3, "p1", { type: "activateAbility", instanceId: me3.instanceId, effectId: "BSC31-016-e2" }), "016-e2: Lv3オンステージ")
    assert(hasCard(s3, "p1", "BSC23-012") && s3.players.p1.hand.length === 1, "016-e2: 衣装版召喚＋ドロー")
    const s4 = game("016-lv2", "attack")
    const me4 = put(s4, "p1", "BSC31-016", 2)
    s4.players.p1.hand = ["BSC23-012"]
    assert(act(s4, "p1", { type: "activateAbility", instanceId: me4.instanceId, effectId: "BSC31-016-e2" }) !== null, "016-e2: Lv2では使えない")
}

console.log("すべてのチェックに合格しました 🎉（part1954）")
