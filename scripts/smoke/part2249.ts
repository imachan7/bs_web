// smoke パート2249（CB10-X04 仮面ライダーゴースト ムゲン魂＋対象耐性の全体効果・期間ルール・BS46-094・貫通。Q13950〜Q13957・Q7597〜Q7603）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"

const X04 = "CB10-X04" // 仮面ライダーゴースト ムゲン魂（紫・コスト9・仮面/魔影）
const HOST = "CB10-035" // 仮面ライダーゴースト グレイトフル魂（紫・コスト7・仮面/魔影）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const STEFANOS = "BS47-045" // 鋼鉄聖機士ステファノス（手元→手札で対象耐性）
const KIJIN = "BS47-050" // 鋼鉄機士フィロガトス（系統：機人）
const KONDRAD = "BS39-RV019" // 大地の狩人コンドラッド（Lv2 疲労で対象耐性・BP5000）
const TUNDRA = "BS46-094" // ツンドラクラッシュ（すべての効果を無効にし1体手札戻し）
const PIERCE_DESTROYER = "BS45-X01" // 皇獣王Z（召喚時 BP20000以下を貫通破壊）
const AURA_MINUS = "BS46-059" // 期間なし継続：相手スピリット/アルティメットすべてBP-2000
const TIMED_MINUS = "BS41-RV009" // アタックステップ開始時：このターンの間相手スピリットすべてBP-5000

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X04).name === "仮面ライダーゴースト ムゲン魂" && getCard(X04).type === "spirit", "X04は仮面ライダーゴースト ムゲン魂")
    assert(getCard(HOST).name === "仮面ライダーゴースト グレイトフル魂" && getCard(HOST).cost === 7, "HOSTは紫・仮面・コスト7")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1バニラ")
    assert(getCard(STEFANOS).name === "鋼鉄聖機士ステファノス", "STEFANOSはBS47-045")
    assert(getCard(KIJIN).family.includes("機人"), "KIJINは機人")
    assert(getCard(KONDRAD).name === "大地の狩人コンドラッド", "KONDRADはBS39-RV019")
    assert(getCard(TUNDRA).name === "ツンドラクラッシュ", "TUNDRAはBS46-094")
    assert(getCard(PIERCE_DESTROYER).cardId === "BS45-X01", "PIERCE_DESTROYERはBS45-X01")
    assert(getCard(AURA_MINUS).cardId === "BS46-059", "AURA_MINUSはBS46-059")
    assert(getCard(TIMED_MINUS).cardId === "BS41-RV009", "TIMED_MINUSはBS41-RV009")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, kourinOrigins?: string[]): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    if (kourinOrigins) inst.kourinOrigins = [...kourinOrigins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function mustAct(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2], label: string): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${label}（err=${err ?? "null"}）`)
}

function toAttackPhase(s: GameState): void {
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.battle = null
}

function runAndSettle(
    s: GameState,
    pid: PlayerId,
    source: ReturnType<typeof createInstance>,
    action: EffectAction,
): void {
    resolveAction(s, pid, source, { type: "sequence", actions: [action, { type: "settleDerived" }] })
}

// ============================================================
// 1. CB10-X04-e1: トラッシュからの《煌臨》（Q13950）と条件外拒否
// ============================================================
console.log("=== 1. CB10-X04-e1: トラッシュ《煌臨》でソウルコアはトラッシュへ（Q13950） ===")
{
    const s = game("x04-kourin-trash", false)
    const host = put(s, "p1", HOST, 3)
    s.players.p1.trashCards.push(X04)
    s.players.p1.soulCore = { zone: "reserve" }
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: host.instanceId }, "HOSTでアタック")
    mustAct(s, "p2", { type: "pass" }, "p2フラッシュパス")
    mustAct(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId, fromTrash: true }, "トラッシュからCB10-X04を煌臨")
    assert(host.cardId === X04, "HOSTの上にCB10-X04が重なった")
    assert((host.kourinOrigins ?? []).includes(HOST), "煌臨元にHOSTが入っている")
    assert((s.players.p1.soulCore as { zone: string } | null)?.zone === "trash", "Q13950: トラッシュから煌臨してもソウルコアはトラッシュに置かれる")
    assert(!s.players.p1.trashCards.includes(X04), "トラッシュからX04が移動している")

    // 条件外のスピリット（赤・コスト1・非仮面）には煌臨できない
    const s2 = game("x04-kourin-ng", false)
    const badHost = put(s2, "p1", VANILLA, 3)
    s2.players.p1.trashCards.push(X04)
    s2.players.p1.soulCore = { zone: "reserve" }
    toAttackPhase(s2)
    mustAct(s2, "p1", { type: "attack", instanceId: badHost.instanceId }, "VANILLAでアタック")
    mustAct(s2, "p2", { type: "pass" }, "p2フラッシュパス")
    const err = handleAction(s2, "p1", { type: "kourin", handIndex: 0, targetInstanceId: badHost.instanceId, fromTrash: true })
    assert(err !== null, "紫＆仮面＆コスト6以上でないスピリットには煌臨できない")
}

// ============================================================
// 2. CB10-X04-e2a / e2b: 煌臨時・アタック時のコア除去＆ブロックされない（Q13951）
// ============================================================
console.log("=== 2. CB10-X04-e2: コア3個除去→消滅しなければアンブロ（相手不在含む Q13951）・消滅すればブロック可 ===")
{
    // 2a. 相手スピリットがコア4個→3個除いて残1個（消滅しない）→ブロックされない
    const s = game("x04-e2-survive", false)
    const x04 = put(s, "p1", X04, 3, [HOST])
    const opp = put(s, "p2", VANILLA, 4)
    toAttackPhase(s)
    mustAct(s, "p1", { type: "attack", instanceId: x04.instanceId }, "X04アタック")
    assert(opp.cores === 1, "相手スピリットからコア3個がリザーブへ（残1個）")
    mustAct(s, "p2", { type: "pass" }, "p2パス")
    mustAct(s, "p1", { type: "pass" }, "p1パス")
    const blkErr = handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
    assert(blkErr !== null, "消滅しなかったためブロックされない")

    // 2b. Q13951: 相手のスピリットがいなくても「消滅しなかったとき」を満たし、ブロックされないが付く
    const s2 = game("x04-e2-no-opp", false)
    const x04b = put(s2, "p1", X04, 3, [HOST])
    toAttackPhase(s2)
    mustAct(s2, "p1", { type: "attack", instanceId: x04b.instanceId }, "相手不在でX04アタック")
    // 後から相手スピリットが出てもこのターンの間ブロックされない
    const lateOpp = put(s2, "p2", VANILLA, 1)
    mustAct(s2, "p2", { type: "pass" }, "p2パス")
    mustAct(s2, "p1", { type: "pass" }, "p1パス")
    const blkErr2 = handleAction(s2, "p2", { type: "block", instanceId: lateOpp.instanceId })
    assert(blkErr2 !== null, "Q13951: 相手スピリット不在でもアンブロが付いてブロックできない")

    // 2c. 相手スピリットがこの効果で消滅したら、ブロックされないは付かない
    const s3 = game("x04-e2-vanish", false)
    const x04c = put(s3, "p1", X04, 3, [HOST])
    const weakOpp = put(s3, "p2", VANILLA, 3)
    const blocker = put(s3, "p2", VANILLA, 5)
    s3.interactiveTargets = true
    toAttackPhase(s3)
    mustAct(s3, "p1", { type: "attack", instanceId: x04c.instanceId }, "X04アタック（対話）")
    assert(s3.pendingChoice?.kind === "target", "コア除去の対象選択が出る")
    mustAct(s3, "p1", { type: "resolveChoice", instanceId: weakOpp.instanceId }, "コア3個の相手を選んで消滅させる")
    assert(!s3.players.p2.field.spirits.some((i) => i.instanceId === weakOpp.instanceId), "weakOppが消滅した")
    mustAct(s3, "p2", { type: "pass" }, "p2パス")
    mustAct(s3, "p1", { type: "pass" }, "p1パス")
    mustAct(s3, "p2", { type: "block", instanceId: blocker.instanceId }, "消滅させたのでアンブロが付かずブロックできる")
}

// ============================================================
// 3. CB10-X04-e3: 【煌臨中】Lv2-3 手札2枚破棄で受けない（対話・途中断り・条件外・Q13952）
// ============================================================
console.log("=== 3. CB10-X04-e3: 手札2枚破棄で受けない（2枚選択・途中断り・手札1枚・非煌臨・Lv1・Q13952） ===")
{
    // 3a. 2枚選んで破棄→破壊を受けない＋別のタイミングでは再び聞かれる（Q13952）
    const s = game("x04-e3-pay2", true)
    const x04 = put(s, "p1", X04, 3, [HOST]) // Lv2・煌臨中
    s.players.p1.hand = [VANILLA, HOST, VANILLA, HOST]
    const opp = put(s, "p2", VANILLA, 1)
    s.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "1枚目の手札破棄確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "1枚目を選択")
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "2枚目の手札破棄確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 1 }, "2枚目を選択")
    assert(s.pendingChoice === null, "2枚選択後に解決完了")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === x04.instanceId), "手札2枚破棄で破壊を受けない")
    assert(s.players.p1.hand.length === 2, "手札が2枚破棄された（4→2）")

    // Q13952: 別のタイミングの相手効果では再び聞かれる
    s.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s, "p2", opp, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "Q13952: 別のタイミングの効果では再び聞かれる")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "2回目: 1枚目")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 1 }, "2回目: 2枚目")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === x04.instanceId), "Q13952: 2回目も手札2枚破棄で受けない")
    assert(s.players.p1.hand.length === 0, "手札が残り0枚")

    // 3b. 1枚目選択後に2枚目を断る→1枚も破棄せず効果を受ける
    const s2 = game("x04-e3-cancel-2nd", true)
    const x04b = put(s2, "p1", X04, 3, [HOST])
    s2.players.p1.hand = [VANILLA, HOST]
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp2.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s2, "p2", opp2, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    mustAct(s2, "p1", { type: "resolveChoice", cardIndex: 0 }, "1枚目選択")
    mustAct(s2, "p1", { type: "resolveChoice" }, "2枚目を断る")
    assert(s2.players.p1.hand.length === 2, "2枚目を断れば手札は1枚も破棄されない")
    assert(!s2.players.p1.field.spirits.some((i) => i.instanceId === x04b.instanceId), "断ったので破壊される")

    // 3c. 手札1枚しかない→聞かれず破壊
    const s3 = game("x04-e3-hand1", true)
    const x04c = put(s3, "p1", X04, 3, [HOST])
    s3.players.p1.hand = [VANILLA]
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp3.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s3, "p2", opp3, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s3.pendingChoice === null, "手札1枚では聞かれない")
    assert(!s3.players.p1.field.spirits.some((i) => i.instanceId === x04c.instanceId), "そのまま破壊される")

    // 3d. 非【煌臨中】→聞かれず破壊
    const s4 = game("x04-e3-not-kourin", true)
    const x04d = put(s4, "p1", X04, 3)
    s4.players.p1.hand = [VANILLA, HOST]
    const opp4 = put(s4, "p2", VANILLA, 1)
    s4.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp4.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s4, "p2", opp4, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s4.pendingChoice === null, "非【煌臨中】では聞かれない")
    assert(!s4.players.p1.field.spirits.some((i) => i.instanceId === x04d.instanceId), "そのまま破壊される")

    // 3e. Lv1（コア1）→聞かれず破壊
    const s5 = game("x04-e3-lv1", true)
    const x04e = put(s5, "p1", X04, 1, [HOST])
    s5.players.p1.hand = [VANILLA, HOST]
    const opp5 = put(s5, "p2", VANILLA, 1)
    s5.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp5.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s5, "p2", opp5, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s5.pendingChoice === null, "Lv1では聞かれない")
    assert(!s5.players.p1.field.spirits.some((i) => i.instanceId === x04e.instanceId), "そのまま破壊される")
}

// ============================================================
// 4. BS46-094 ツンドラクラッシュ（無効化の段で先に聞き、手札戻しの段で改めて聞く：Q13957・Q13952）
// ============================================================
console.log("=== 4. BS46-094: 無効化の前に聞き、バウンスで改めて聞く（Q13957・Q13952） ===")
{
    // 4a. 無効化を払って防ぎ、続くバウンスも払って防ぐ
    const s = game("tundra-pay-both", true)
    const x04 = put(s, "p1", X04, 3, [HOST])
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    const oppAtk = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [TUNDRA]
    s.phase = "attack"
    s.turnPlayer = "p2"
    mustAct(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }, "p2アタック")
    mustAct(s, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }, "p2がツンドラクラッシュ使用")
    // 段1: 無効化に対する支払い確認（Q13957）
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "Q13957: 効果無効の前にp1へ確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "無効化段: 1枚目")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 1 }, "無効化段: 2枚目")
    // 段2: 手札戻しに対する支払い確認（Q13952）
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "Q13952: 無効化を防いだ後、バウンス段で改めて確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "バウンス段: 1枚目")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 1 }, "バウンス段: 2枚目")
    assert(s.pendingChoice === null, "両方防いで解決完了")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === x04.instanceId), "X04は場に残っている")
    assert(s.players.p1.hand.length === 0, "合計4枚破棄した")

    // 4b. 無効化を断る→効果が無効になり、バウンス段では聞かれず手札に戻る
    const s2 = game("tundra-decline-negate", true)
    const x04b = put(s2, "p1", X04, 3, [HOST])
    s2.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    const oppAtk2 = put(s2, "p2", VANILLA, 1)
    s2.players.p2.hand = [TUNDRA]
    s2.phase = "attack"
    s2.turnPlayer = "p2"
    mustAct(s2, "p2", { type: "attack", instanceId: oppAtk2.instanceId }, "p2アタック")
    mustAct(s2, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }, "p2がツンドラクラッシュ使用")
    assert(s2.pendingChoice?.kind === "card" && s2.pendingChoice.pid === "p1", "無効化段で確認が出る")
    mustAct(s2, "p1", { type: "resolveChoice" }, "無効化を断る")
    assert(s2.pendingChoice === null, "効果無効化されたのでバウンス段では聞かれず完了")
    assert(!s2.players.p1.field.spirits.some((i) => i.instanceId === x04b.instanceId), "X04は手札に戻った")
    assert(s2.players.p1.hand.includes(X04), "p1手札にX04が戻っている")

    // 4c. 無効化は払うがバウンスを断る→手札2枚消費してX04は手札に戻る
    const s3 = game("tundra-pay-negate-decline-bounce", true)
    const x04c = put(s3, "p1", X04, 3, [HOST])
    s3.players.p1.hand = [VANILLA, VANILLA, VANILLA, VANILLA]
    const oppAtk3 = put(s3, "p2", VANILLA, 1)
    s3.players.p2.hand = [TUNDRA]
    s3.phase = "attack"
    s3.turnPlayer = "p2"
    mustAct(s3, "p2", { type: "attack", instanceId: oppAtk3.instanceId }, "p2アタック")
    mustAct(s3, "p1", { type: "pass" }, "p1フラッシュパス")
    mustAct(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }, "p2がツンドラクラッシュ使用")
    mustAct(s3, "p1", { type: "resolveChoice", cardIndex: 0 }, "無効化段: 1枚目")
    mustAct(s3, "p1", { type: "resolveChoice", cardIndex: 1 }, "無効化段: 2枚目")
    assert(s3.pendingChoice?.kind === "card" && s3.pendingChoice.pid === "p1", "バウンス段で確認が出る")
    mustAct(s3, "p1", { type: "resolveChoice" }, "バウンス段を断る")
    assert(s3.pendingChoice === null, "解決完了")
    assert(!s3.players.p1.field.spirits.some((i) => i.instanceId === x04c.instanceId), "X04は手札に戻った")
    assert(s3.players.p1.hand.length === 4, "4枚−2枚破棄＋戻ったX04と煌臨元HOST＝4枚")
}

// ============================================================
// 5. 【龍射撃】／耐性貫通（Q13956）: 払えるが破壊を防げない
// ============================================================
console.log("=== 5. Q13956: 耐性貫通破壊に対し手札2枚は破棄できるが、破壊は防げない ===")
{
    const s = game("x04-pierce", true)
    const x04 = put(s, "p1", X04, 3, [HOST]) // BP12000
    s.players.p1.hand = [VANILLA, HOST]
    const z = put(s, "p2", PIERCE_DESTROYER, 1)
    s.currentEffectSource = { pid: "p2", cardId: PIERCE_DESTROYER, instanceId: z.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s, "p2", z, { type: "destroy", count: 1, pierce: { stoppedOnlyBy: [] }, filter: { kinds: ["spirit", "ultimate"], maxBp: 20000 } })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "Q13956: 貫通でも破棄確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "1枚目破棄")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 1 }, "2枚目破棄")
    assert(s.players.p1.hand.length === 0, "Q13956: 手札2枚は破棄された")
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === x04.instanceId), "Q13956: 貫通なので破壊は防げない")
}

// ============================================================
// 6. 全体効果（scope: "area"）× 3種（手札破棄・手元戻し・疲労）
// ============================================================
console.log("=== 6a. 全体破壊（destroy all:true）: 手札破棄・手元戻し・疲労の3種すべてで聞く ===")
{
    // 手札破棄（CB10-X04）＋巻き添えのバニラ
    const s = game("area-destroy-hand", true)
    const x04 = put(s, "p1", X04, 3, [HOST])
    const bystander = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [VANILLA, HOST]
    const opp = put(s, "p2", VANILLA, 1)
    s.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s, "p2", opp, { type: "destroy", count: 1, all: true, filter: { kinds: ["spirit"] } })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "全体破壊でCB10-X04に確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "1枚目")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 1 }, "2枚目")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === x04.instanceId), "CB10-X04は生存")
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === bystander.instanceId), "他のスピリットは破壊された")

    // 手元戻し（BS47-045）
    const s2 = game("area-destroy-tegamoto", true)
    const stef = put(s2, "p1", STEFANOS, 2)
    const bystander2 = put(s2, "p1", VANILLA, 1)
    s2.players.p1.tegamoto.push(KIJIN)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp2.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s2, "p2", opp2, { type: "destroy", count: 1, all: true, filter: { kinds: ["spirit"] } })
    assert(s2.pendingChoice?.kind === "card" && s2.pendingChoice.pid === "p1", "全体破壊でBS47-045に確認が出る")
    mustAct(s2, "p1", { type: "resolveChoice", cardIndex: 0 }, "手元から機人を手札へ")
    assert(s2.players.p1.field.spirits.some((i) => i.instanceId === stef.instanceId), "BS47-045は生存")
    assert(!s2.players.p1.field.spirits.some((i) => i.instanceId === bystander2.instanceId), "他のスピリットは破壊された")

    // 疲労（BS39-RV019）: 払う・断る・払えない（疲労済み）
    const s3 = game("area-destroy-exhaust", true)
    const kon = put(s3, "p1", KONDRAD, 3) // Lv2
    const bystander3 = put(s3, "p1", VANILLA, 1)
    const opp3 = put(s3, "p2", VANILLA, 1)
    s3.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp3.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s3, "p2", opp3, { type: "destroy", count: 1, all: true, filter: { kinds: ["spirit"] } })
    assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.pid === "p1", "全体破壊でBS39-RV019に確認が出る")
    mustAct(s3, "p1", { type: "resolveChoice", option: "疲労させる" }, "自身を疲労させて防ぐ")
    assert(s3.players.p1.field.spirits.some((i) => i.instanceId === kon.instanceId), "BS39-RV019は生存")
    assert(kon.isRested, "BS39-RV019が疲労状態になっている")
    assert(!s3.players.p1.field.spirits.some((i) => i.instanceId === bystander3.instanceId), "他のスピリットは破壊された")

    // 疲労（断る）
    const s3b = game("area-destroy-exhaust-decline", true)
    const konB = put(s3b, "p1", KONDRAD, 3)
    const opp3b = put(s3b, "p2", VANILLA, 1)
    s3b.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp3b.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s3b, "p2", opp3b, { type: "destroy", count: 1, all: true, filter: { kinds: ["spirit"] } })
    mustAct(s3b, "p1", { type: "resolveChoice", option: "効果を受ける" }, "断る")
    assert(!s3b.players.p1.field.spirits.some((i) => i.instanceId === konB.instanceId), "断れば破壊される")

    // 疲労（すでに疲労状態＝払えない）
    const s3c = game("area-destroy-exhaust-rested", true)
    const konC = put(s3c, "p1", KONDRAD, 3)
    konC.isRested = true
    const opp3c = put(s3c, "p2", VANILLA, 1)
    s3c.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp3c.instanceId, colors: ["red"], type: "spirit" }
    runAndSettle(s3c, "p2", opp3c, { type: "destroy", count: 1, all: true, filter: { kinds: ["spirit"] } })
    assert(s3c.pendingChoice === null, "疲労済みで払えないときは聞かれない")
    assert(!s3c.players.p1.field.spirits.some((i) => i.instanceId === konC.instanceId), "そのまま破壊される")
}

console.log("=== 6b. 全体BP−（bpMinus all:true）: 手札破棄・疲労でも防げる ===")
{
    const s = game("area-bpminus-hand", true)
    const x04 = put(s, "p1", X04, 3, [HOST]) // BP12000
    const bystander = put(s, "p1", VANILLA, 1) // BP1000
    s.players.p1.hand = [VANILLA, HOST]
    const opp = put(s, "p2", VANILLA, 1)
    s.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp.instanceId, colors: ["yellow"], type: "spirit" }
    runAndSettle(s, "p2", opp, { type: "bpMinus", all: true, amount: 15000, filter: { kinds: ["spirit"] } })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "全体BP−でCB10-X04に確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "1枚目")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 1 }, "2枚目")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === x04.instanceId), "CB10-X04はBP−を受けず生存")
    assert(effectiveBp(s, "p1", x04) === 12000, "CB10-X04のBPは下がっていない")
    assert(effectiveBp(s, "p1", bystander) === 0, "他のスピリットはBP−を受けてBP0")

    const s2 = game("area-bpminus-exhaust", true)
    const kon = put(s2, "p1", KONDRAD, 3)
    const opp2 = put(s2, "p2", VANILLA, 1)
    s2.currentEffectSource = { pid: "p2", cardId: VANILLA, instanceId: opp2.instanceId, colors: ["yellow"], type: "spirit" }
    runAndSettle(s2, "p2", opp2, { type: "bpMinus", all: true, amount: 15000, filter: { kinds: ["spirit"] } })
    assert(s2.pendingChoice?.kind === "option" && s2.pendingChoice.pid === "p1", "全体BP−でBS39-RV019に確認が出る")
    mustAct(s2, "p1", { type: "resolveChoice", option: "疲労させる" }, "疲労して防ぐ")
    assert(s2.players.p1.field.spirits.some((i) => i.instanceId === kon.instanceId), "BS39-RV019は生存")
    assert(kon.isRested, "疲労している")
}

console.log("=== 6c. 期間のある全体効果（timedEffect all:true bp-5000）：払う・断る・払えない・別個体・後から出た個体（Q13953・Q13954・Q7598・Q7599） ===")
{
    // 1. 払う（CB10-X04）・別個体は受ける・後から出た個体にも効く（Q13954/Q7599）
    const s = game("timed-area-pay", true)
    const x04 = put(s, "p1", X04, 3, [HOST]) // Lv2 BP12000
    const ally = put(s, "p1", HOST, 3) // Lv2 BP8000
    s.players.p1.hand = [VANILLA, HOST]
    const opp = put(s, "p2", TIMED_MINUS, 1)
    s.currentEffectSource = { pid: "p2", cardId: TIMED_MINUS, instanceId: opp.instanceId, colors: ["yellow"], type: "spirit" }
    resolveAction(s, "p2", opp, {
        type: "timedEffect",
        duration: "turn",
        side: "opponent",
        all: true,
        content: [{ type: "bp", amount: -5000 }],
    })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "Q13953: 期間つき全体BP−を置くときに確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "1枚目")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 1 }, "2枚目")
    assert(s.pendingChoice === null, "解決完了")
    assert(effectiveBp(s, "p1", x04) === 12000, "Q13953: 払ったCB10-X04はその期間BP−5000を受けない")
    assert(effectiveBp(s, "p1", ally) === 3000, "他のスピリットはBP−5000を受ける（8000→3000）")

    // Q13954・Q7599: 後から場に出た個体には聞かず、そのままBP−5000を受ける
    const lateX04 = put(s, "p1", X04, 3, [HOST])
    s.players.p1.hand = [VANILLA, HOST]
    assert(s.pendingChoice === null, "Q13954: すでに置かれている期間つき全体効果には聞かない")
    assert(effectiveBp(s, "p1", lateX04) === 7000, "Q13954: 後から出たCB10-X04はBP−5000を受ける（12000→7000）")

    // 2. 断る（BS47-045）→BP−5000を受ける
    const s2 = game("timed-area-decline", true)
    const stef = put(s2, "p1", STEFANOS, 2) // Lv2 BP7000
    s2.players.p1.tegamoto.push(KIJIN)
    const opp2 = put(s2, "p2", TIMED_MINUS, 1)
    s2.currentEffectSource = { pid: "p2", cardId: TIMED_MINUS, instanceId: opp2.instanceId, colors: ["yellow"], type: "spirit" }
    resolveAction(s2, "p2", opp2, {
        type: "timedEffect",
        duration: "turn",
        side: "opponent",
        all: true,
        content: [{ type: "bp", amount: -5000 }],
    })
    assert(s2.pendingChoice?.kind === "card" && s2.pendingChoice.pid === "p1", "Q7598: 期間つき全体BP−でBS47-045に確認が出る")
    mustAct(s2, "p1", { type: "resolveChoice" }, "断る")
    assert(effectiveBp(s2, "p1", stef) === 2000, "断ればBP−5000を受ける（7000→2000）")

    // 3. 払う（BS39-RV019 疲労）→BP−5000を受けない
    const s3 = game("timed-area-exhaust-pay", true)
    const kon = put(s3, "p1", KONDRAD, 3) // Lv2 BP5000
    const opp3 = put(s3, "p2", TIMED_MINUS, 1)
    s3.currentEffectSource = { pid: "p2", cardId: TIMED_MINUS, instanceId: opp3.instanceId, colors: ["yellow"], type: "spirit" }
    resolveAction(s3, "p2", opp3, {
        type: "timedEffect",
        duration: "turn",
        side: "opponent",
        all: true,
        content: [{ type: "bp", amount: -5000 }],
    })
    assert(s3.pendingChoice?.kind === "option" && s3.pendingChoice.pid === "p1", "期間つき全体BP−でBS39-RV019に確認が出る")
    mustAct(s3, "p1", { type: "resolveChoice", option: "疲労させる" }, "疲労して防ぐ")
    assert(kon.isRested, "BS39-RV019が疲労した")
    assert(effectiveBp(s3, "p1", kon) === 5000, "払ったBS39-RV019はBP−5000を受けない")

    // 4. 払えない（手札1枚）→聞かれずBP−5000を受ける
    const s4 = game("timed-area-cant-pay", true)
    const x04d = put(s4, "p1", X04, 3, [HOST])
    s4.players.p1.hand = [VANILLA]
    const opp4 = put(s4, "p2", TIMED_MINUS, 1)
    s4.currentEffectSource = { pid: "p2", cardId: TIMED_MINUS, instanceId: opp4.instanceId, colors: ["yellow"], type: "spirit" }
    resolveAction(s4, "p2", opp4, {
        type: "timedEffect",
        duration: "turn",
        side: "opponent",
        all: true,
        content: [{ type: "bp", amount: -5000 }],
    })
    assert(s4.pendingChoice === null, "払えないときは聞かれない")
    assert(effectiveBp(s4, "p1", x04d) === 7000, "BP−5000を受ける（12000→7000）")
}

console.log("=== 6d. 期間の書かれていない継続効果（aura BP-2000）：聞かれず受ける（Q13955・Q7600・Q7602） ===")
{
    const s = game("aura-no-ask", true)
    const x04 = put(s, "p1", X04, 3, [HOST]) // BP12000
    const stef = put(s, "p1", STEFANOS, 2) // BP7000
    const kon = put(s, "p1", KONDRAD, 3) // BP5000
    s.players.p1.hand = [VANILLA, HOST]
    s.players.p1.tegamoto.push(KIJIN)
    put(s, "p2", AURA_MINUS, 1)
    assert(s.pendingChoice === null, "Q13955/Q7600/Q7602: 期間なしの継続効果には聞かない")
    assert(effectiveBp(s, "p1", x04) === 10000, "CB10-X04はBP-2000を受ける（12000→10000）")
    assert(effectiveBp(s, "p1", stef) === 5000, "BS47-045はBP-2000を受ける（7000→5000）")
    assert(effectiveBp(s, "p1", kon) === 3000, "BS39-RV019はBP-2000を受ける（5000→3000）")
}

console.log("=== 6e. 同時に2回以上対象に選ばれても1回しか聞かれない（Q7601） ===")
{
    const s = game("simultaneous-2x-ask-once", true)
    const stef = put(s, "p1", STEFANOS, 2) // Lv2 BP7000
    s.players.p1.tegamoto.push(KIJIN, KIJIN)
    const oppKourin = put(s, "p2", X04, 1, [HOST]) // topKourinOriginCost = 7（7回対象）
    s.currentEffectSource = { pid: "p2", cardId: X04, instanceId: oppKourin.instanceId, colors: ["purple"], type: "spirit" }
    runAndSettle(s, "p2", oppKourin, {
        type: "bpMinus",
        amount: 3000,
        filter: { kinds: ["spirit"] },
        simultaneousRepeatCounter: "topKourinOriginCost",
    })
    assert(s.pendingChoice?.kind === "card" && s.pendingChoice.pid === "p1", "Q7601: 同時に複数回対象に選ばれたとき確認が出る")
    mustAct(s, "p1", { type: "resolveChoice", cardIndex: 0 }, "1回だけ手元から戻す")
    assert(s.pendingChoice === null, "Q7601: 2回目は聞かれずに解決完了する")
    assert(s.players.p1.field.spirits.some((i) => i.instanceId === stef.instanceId), "Q7601: 1回の支払いでBP−を受けず生存")
    assert(s.players.p1.tegamoto.length === 1, "Q7601: 手元から戻ったのは1枚だけ")
}

console.log("すべてのチェックに合格しました 🎉（part2249）")
