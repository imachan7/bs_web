// smoke パート1299（#882：brave の triggered/step に hostKinds・
// 056-3 毒蛇鎌アルファルド／057-1 龍弩ラスタバン／058-2 撃爪アダーラ）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    getCard,
    giveBp,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GOL = "BS01-036" // シャ・ズー（赤・コスト3・バニラ）
const WOLF = "BS28-058" // 雷極天サンダー・ウルフ（緑・コスト6・アルティメット。Lv1は召喚時以外なにもしない）
const HYDRA = "BS29-039" // 剣聖海獣ソードハイドラ（青・コスト4・スピリット。Lv1は召喚時以外なにもしない）
const B056 = "BS29-056" // 毒蛇鎌アルファルド
const B057 = "BS29-057" // 龍弩ラスタバン
const B058 = "BS29-058" // 撃爪アダーラ

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function putCombined(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const brave = createInstance(braveCardId, s.turn, 0)
    brave.braveCombined = true
    s.players[pid].field.combinedBraves.push(brave)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: brave.instanceId }]
    refreshLevelAsOverrides(s)
    return brave
}
function attack(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    assert(act(s, pid, { type: "attack", instanceId: inst.instanceId }) === null, "アタック宣言が通る")
}
// ブロックしてバトルを最後まで進める（フラッシュはパス、選択待ちは先頭で答える）
function battleWithBlock(s: GameState, attackerPid: PlayerId, attacker: ReturnType<typeof createInstance>, blockerPid: PlayerId, blocker: ReturnType<typeof createInstance>): void {
    attack(s, attackerPid, attacker)
    assert(declareBlock(s, blockerPid, blocker.instanceId) === null, "ブロック宣言が通る")
    for (let guard = 0; guard < 100 && s.battle; guard++) {
        if (s.pendingChoice) {
            const pc = s.pendingChoice
            if (pc.kind === "target") act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
            else if (pc.kind === "option") act(s, pc.pid, { type: "resolveChoice", option: pc.options?.[0] ?? "" })
            else act(s, pc.pid, { type: "resolveChoice" })
            continue
        }
        const e = act(s, s.priorityPlayer, { type: "pass" })
        if (e) throw new Error(`バトルが進まない: ${e}`)
    }
    assert(!s.battle, "バトルが終わった")
}
function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    const f = s.players[pid].field
    return [...f.spirits, ...f.ultimates, ...f.combinedBraves].some((i) => i.cardId === cardId)
}

console.log("=== 前提: カードとデータの機械確認 ===")
{
    assert(getCard(B056).name === "毒蛇鎌アルファルド", "056は毒蛇鎌アルファルド")
    assert(getCard(B057).name === "龍弩ラスタバン", "057は龍弩ラスタバン")
    assert(getCard(B058).name === "撃爪アダーラ", "058は撃爪アダーラ")
    const e056 = getCard(B056).effects?.find((e) => e.id === "BS29-056-e2")
    assert(e056?.kind === "triggered" && (e056 as any).trigger === "onBattleLose", "056-3は onBattleLose の triggered")
    assert(JSON.stringify((e056 as any).hostKinds) === JSON.stringify(["ultimate"]), "056-3は hostKinds:[\"ultimate\"]")
    const e057 = getCard(B057).effects?.find((e) => e.id === "BS29-057-e2")
    assert(e057?.kind === "triggered" && (e057 as any).trigger === "onSummon", "057-1は onSummon の triggered")
    assert(JSON.stringify((e057 as any).hostKinds) === JSON.stringify(["ultimate"]), "057-1は hostKinds:[\"ultimate\"]")
    const e058 = getCard(B058).effects?.find((e) => e.id === "BS29-058-e2")
    assert(e058?.kind === "triggered" && (e058 as any).trigger === "onBattleWin", "058-2は onBattleWin の triggered")
    assert(JSON.stringify((e058 as any).hostKinds) === JSON.stringify(["ultimate"]), "058-2は hostKinds:[\"ultimate\"]")
    assert((e058 as any).action?.type === "lifeCrush", "058-2の action は素の lifeCrush（if 包みなし）")
}

console.log("=== 058-2 動く：アルティメット合体でバトルに勝つとライフクラッシュ ===")
{
    const s = game("1299-058-ult")
    const host = put(s, "p1", WOLF, 1) // BP9000
    putCombined(s, "p1", host, B058) // 合体BP +1000
    const blocker = put(s, "p2", GOL, 1) // BP2000
    battleWithBlock(s, "p1", host, "p2", blocker)
    assert(!onField(s, "p2", GOL), "ブロッカーは破壊された")
    assert(s.players.p2.life === 4, "相手のライフが 5→4（ライフクラッシュ1）")
    assert(s.players.p2.reserve === 12, "相手のリザーブが 10→12（破壊されたブロッカーのコア1個＋ライフのコア1個）")
}

console.log("=== 058-2 動かない：スピリット合体（剣聖）でバトルに勝ってもライフクラッシュしない ===")
{
    const s = game("1299-058-spi")
    const host = put(s, "p1", HYDRA, 1) // BP4000。剣聖で条件無視の合体ができる
    putCombined(s, "p1", host, B058) // 合体BP +1000
    const blocker = put(s, "p2", GOL, 1) // BP2000
    battleWithBlock(s, "p1", host, "p2", blocker)
    assert(!onField(s, "p2", GOL), "ブロッカーは破壊された")
    assert(s.players.p2.life === 5, "相手のライフは 5のまま（ライフクラッシュしない）")
    assert(s.players.p2.reserve === 11, "相手のリザーブは 10→11（破壊されたブロッカーのコア1個だけ）")
}

console.log("=== 056-3 動く：アルティメット合体がバトルに負けて破壊されると、バトルした相手を破壊する ===")
{
    const s = game("1299-056-ult")
    const host = put(s, "p1", WOLF, 1) // BP9000
    putCombined(s, "p1", host, B056) // 合体BP +1000
    const blocker = put(s, "p2", GOL, 1) // BP2000
    giveBp(s, blocker, 15000) // ブロッカー BP17000 で勝つ
    battleWithBlock(s, "p1", host, "p2", blocker)
    assert(!onField(s, "p1", WOLF), "ホストのアルティメットは破壊された")
    assert(!onField(s, "p2", GOL), "バトルした相手は 056-3 で破壊された")
    assert(s.players.p2.trashCards.includes(GOL), "バトルした相手はトラッシュへ行った")
}

console.log("=== 056-3 動かない：スピリット合体（剣聖）がバトルに負けても、バトルした相手は破壊しない ===")
{
    const s = game("1299-056-spi")
    const host = put(s, "p1", HYDRA, 1) // BP4000。剣聖で条件無視の合体ができる
    putCombined(s, "p1", host, B056) // 合体BP +1000
    const blocker = put(s, "p2", GOL, 1) // BP2000
    giveBp(s, blocker, 15000) // ブロッカー BP17000 で勝つ
    battleWithBlock(s, "p1", host, "p2", blocker)
    assert(!onField(s, "p1", HYDRA), "ホストのスピリットは破壊された")
    assert(onField(s, "p2", GOL), "バトルした相手は場に残る（056-3 は発揮しない）")
}

console.log("=== 056-3 動かない：アルティメット合体がブロック側で負けても、見出しが『合体アタック時』なので発揮しない ===")
{
    const s = game("1299-056-block")
    s.turnPlayer = "p2"
    const host = put(s, "p1", WOLF, 1) // BP9000
    putCombined(s, "p1", host, B056) // 合体BP +1000
    const attacker = put(s, "p2", GOL, 1) // BP2000
    giveBp(s, attacker, 15000) // アタッカー BP17000 で勝つ
    battleWithBlock(s, "p2", attacker, "p1", host)
    assert(!onField(s, "p1", WOLF), "ブロックしたホストのアルティメットは破壊された")
    assert(onField(s, "p2", GOL), "アタッカーは場に残る（056-3 はブロック側では発揮しない）")
}

console.log("=== 057-1 動く：アルティメットに直接合体で召喚すると、相手の合体していない1体のコア1個をリザーブへ ===")
{
    const s = game("1299-057-ult")
    s.phase = "main"
    const host = put(s, "p1", WOLF, 1) // コスト6のアルティメット
    const victim = put(s, "p2", GOL, 1) // コア1個の合体していないスピリット
    s.players.p1.hand = [B057]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "直接合体で召喚できる")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === B057), "057はホストに合体している")
    assert(!onField(s, "p2", GOL), "対象はコア0で消滅した")
    assert(s.players.p2.trashCards.includes(GOL), "消滅した対象はトラッシュへ行った")
    assert(s.players.p2.reserve === 11, "相手のリザーブが 10→11（置いたコア1個）")
    assert(s.players.p1.hand.length === 1, "消滅したので 1枚ドローした")
    assert(s.players.p1.deck.length === 39, "デッキが 40→39（ドロー1枚）")
    void victim
}

console.log("=== 057-1 消滅なし：対象のコアが2個なら、1個置いて消滅せずドローもしない ===")
{
    const s = game("1299-057-ult2")
    s.phase = "main"
    const host = put(s, "p1", WOLF, 1)
    const victim = put(s, "p2", GOL, 2) // コア2個
    s.players.p1.hand = [B057]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "直接合体で召喚できる")
    assert(onField(s, "p2", GOL), "対象はコア1個で場に残る")
    assert(victim.cores === 1, "対象のコアが 2→1")
    assert(s.players.p2.reserve === 11, "相手のリザーブが 10→11（置いたコア1個）")
    assert(s.players.p1.hand.length === 0, "消滅しなかったのでドローしない")
}

console.log("=== 057-1 動かない：スピリットに直接合体で召喚しても発揮しない ===")
{
    const s = game("1299-057-spi")
    s.phase = "main"
    const host = put(s, "p1", GOL, 1) // コスト3のスピリット
    const victim = put(s, "p2", GOL, 1)
    s.players.p1.hand = [B057]
    assert(act(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "スピリットへの直接合体で召喚できる")
    assert(s.players.p1.field.combinedBraves.some((b) => b.cardId === B057), "057はホストに合体している")
    assert(onField(s, "p2", GOL), "対象は場に残る（057-1 は発揮しない）")
    assert(victim.cores === 1, "対象のコアは 1のまま")
    assert(s.players.p2.reserve === 10, "相手のリザーブは 10のまま")
    assert(s.players.p1.hand.length === 0, "ドローしない")
}

console.log("=== 057-1 動かない：合体せずに召喚しても発揮しない ===")
{
    const s = game("1299-057-alone")
    s.phase = "main"
    const victim = put(s, "p2", GOL, 1)
    s.players.p1.hand = [B057]
    assert(act(s, "p1", { type: "summon", handIndex: 0 }) === null, "単体で召喚できる")
    assert(s.players.p1.field.spirits.some((i) => i.cardId === B057), "057はスピリット状態で場に出た")
    assert(onField(s, "p2", GOL), "対象は場に残る（057-1 は発揮しない）")
    assert(victim.cores === 1, "対象のコアは 1のまま")
    assert(s.players.p2.reserve === 10, "相手のリザーブは 10のまま")
    assert(s.players.p1.hand.length === 0, "ドローしない")
}

console.log("すべてのチェックに合格しました 🎉（part1299）")
