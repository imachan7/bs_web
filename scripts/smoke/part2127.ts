// smoke パート2127（S13 前半：追加ターンの列 GameState.extraTurns / lastRegularTurnPlayer と BS48-067 聖刻妃クイン・セシャト。Q19559・Q19560）
import {
    assert,
    createGame,
    createInstance,
    declareBlock,
    destroySpirit,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SESHAT = "BS48-067" // 聖刻妃クイン・セシャト（白・アルティメット・コスト3・Lv3:1コア/BP4000・Lv4:2コア/BP6000）
const JUDGE = "BS24-X01" // 断罪の滅龍ジャッジメント・ドラゴニス（赤・スピリット・コスト10・Lv3:4コア/BP16000）
const ZEUS = "BS46-X09" // 創界神ゼウス（赤・創界神ネクサス・Lv2:6コア【神技：6】）
const KOJU = "BS01-009" // ヴォルク・バブーン（赤・スピリット・コスト3・皇獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SESHAT).name === "聖刻妃クイン・セシャト" && getCard(SESHAT).type === "ultimate" && getCard(SESHAT).cost === 3, "SESHATは聖刻妃クイン・セシャト")
    assert(getCard(JUDGE).name === "断罪の滅龍ジャッジメント・ドラゴニス" && getCard(JUDGE).type === "spirit" && getCard(JUDGE).cost === 10, "JUDGEはジャッジメント・ドラゴニス")
    assert(getCard(ZEUS).name === "創界神ゼウス" && getCard(ZEUS).type === "nexus", "ZEUSは創界神ゼウス")
    assert(getCard(KOJU).name === "ヴォルク・バブーン" && getCard(KOJU).family.includes("皇獣"), "KOJUは皇獣スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 6): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function endTurnOf(s: GameState, pid: PlayerId): void {
    if (s.phase === "main") assert(handleAction(s, pid, { type: "nextPhase" }) === null, `${pid}: main→attack`)
    assert(handleAction(s, pid, { type: "endTurn" }) === null, `${pid}: endTurn`)
}

console.log("=== 1. BS48-067 Lv4：相手の BS24-X01 で 相手→自分の追加ターン→自分のふつうのターン→相手（Q19560） ===")
{
    const s = game("case1")
    // p1 が相手（BS24-X01 側）、p2 が自分（BS48-067 Lv4 側）
    const judge = putSpirit(s, "p1", JUDGE, 4) // Lv3
    putUltimate(s, "p2", SESHAT, 2) // Lv4

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: judge.instanceId }) === null, "p1 BS24-X01 アタック")
    takeLifeAndResolve(s, "p2")

    assert((s.extraTurns ?? []).length === 1 && s.extraTurns![0]!.pid === "p2", "067 Lv4 で追加ターンの持ち主が p2 へ書き換わって積まれた")
    assert(s.extraTurns![0]!.skipSteps === undefined, "BS24-X01 の追加ターンは skipSteps なし")

    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p2" && s.phase === "main", "相手のターン終了後、p2 の追加ターンが始まる")
    assert(s.lastRegularTurnPlayer === "p1", "追加ターン中は lastRegularTurnPlayer が p1")

    endTurnOf(s, "p2")
    assert(s.turnPlayer === "p2" && s.phase === "main", "Q19560: p2 の追加ターン終了後、次は本来の p2 のターン")
    assert(s.lastRegularTurnPlayer === undefined, "ふつうのターンへ進んだので lastRegularTurnPlayer は消えた")

    endTurnOf(s, "p2")
    assert(s.turnPlayer === "p1" && s.phase === "main", "p2 のふつうのターン終了後は p1 のターン")
}

console.log("=== 2. BS48-067 Lv3：相手がそのまま追加ターンを行う（変わらない） ===")
{
    const s = game("case2")
    const judge = putSpirit(s, "p1", JUDGE, 4) // Lv3
    putUltimate(s, "p2", SESHAT, 1) // Lv3（効果は Lv4 限定）

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: judge.instanceId }) === null, "p1 BS24-X01 アタック")
    takeLifeAndResolve(s, "p2")

    assert((s.extraTurns ?? []).length === 1 && s.extraTurns![0]!.pid === "p1", "Lv3 では書き換わらず p1 の追加ターンが積まれる")

    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p1" && s.phase === "main", "p1 が追加ターンを行う")

    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p2" && s.phase === "main", "p1 の追加ターン終了後は p2 のターン")
}

console.log("=== 3. BS46-X09 の効果を変えたとき、自分の追加ターンにメインステップが無い（Q19559） ===")
{
    const s = game("case3")
    const zeus = putGw(s, "p1", ZEUS, 6) // Lv2（【神技：6】）
    const koju = putSpirit(s, "p1", KOJU, 1)
    const seshat = putUltimate(s, "p2", SESHAT, 2) // Lv4
    seshat.isRested = true

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: koju.instanceId }) === null, "p1 皇獣アタック→ゼウス【神技：6】")
    assert(zeus.cores === 0, "ゼウスのコア6個が消費された")
    assert((s.extraTurns ?? []).length === 1 && s.extraTurns![0]!.pid === "p2" && s.extraTurns![0]!.skipSteps?.includes("main") === true, "p2 に skipSteps:[main] つきで追加ターンが積まれた")

    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "p2 ライフで受ける")

    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p2" && s.phase === "attack", `Q19559: p2 の追加ターンはメインステップを飛ばしてアタックステップへ（phase=${s.phase}）`)
    assert(!seshat.isRested, "追加ターンでもリフレッシュステップは行われ回復している")

    endTurnOf(s, "p2")
    assert(s.turnPlayer === "p2" && s.phase === "main", `Q19560: 追加ターン後の本来の p2 ターンはメインステップを行う（phase=${s.phase}）`)
}

console.log("=== 4. 積んだ後に 067 が場を離れても、自分が行う ===")
{
    const s = game("case4")
    const judge = putSpirit(s, "p1", JUDGE, 4)
    const seshat = putUltimate(s, "p2", SESHAT, 2) // Lv4

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: judge.instanceId }) === null, "p1 BS24-X01 アタック")
    takeLifeAndResolve(s, "p2")
    assert((s.extraTurns ?? []).length === 1 && s.extraTurns![0]!.pid === "p2", "積んだ時点で p2 の追加ターンになっている")

    // 067 を場から取り除く（破壊して残らない状況＝自分の破壊扱い）
    destroySpirit(s, "p2", seshat.instanceId, "destroy", { sourcePid: "p2" })
    assert(s.players.p2.field.ultimates.length === 0, "067 が場を離れた")

    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p2" && s.phase === "main", "067 が場を離れた後でも p2 が追加ターンを行う")

    endTurnOf(s, "p2")
    assert(s.turnPlayer === "p2" && s.phase === "main", "追加ターン後は本来の p2 のターン")
}

console.log("=== 5. 自分の追加ターンを自分の 067 は変えない ===")
{
    const s = game("case5")
    const judge = putSpirit(s, "p1", JUDGE, 4)
    putUltimate(s, "p1", SESHAT, 2) // 自分の場に 067 Lv4

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: judge.instanceId }) === null, "p1 BS24-X01 アタック")
    takeLifeAndResolve(s, "p2")

    assert((s.extraTurns ?? []).length === 1 && s.extraTurns![0]!.pid === "p1", "自分の 067 は自分の追加ターンを変えない")

    endTurnOf(s, "p1")
    assert(s.turnPlayer === "p1" && s.phase === "main", "p1 がそのまま追加ターンを行う")
}

console.log("=== 6. 067-1：召喚条件（ライフ1では召喚できない・ライフ2以上では召喚できる） ===")
{
    const s1 = game("case6-ng")
    s1.players.p1.life = 1
    s1.players.p1.hand = [SESHAT]
    const errNg = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(errNg !== null, "ライフ1では 067 を召喚できない")
    assert(s1.players.p1.field.ultimates.length === 0, "場に出ていない")

    const s2 = game("case6-ok")
    s2.players.p1.life = 2
    s2.players.p1.hand = [SESHAT]
    const errOk = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(errOk === null, `ライフ2なら 067 を召喚できる（err=${errOk}）`)
    assert(s2.players.p1.field.ultimates.some((u) => u.cardId === SESHAT), "場に出た")
}

console.log("=== 7. 067-2：相手の効果での破壊は疲労して残る・BP 比べでの破壊では残らない ===")
{
    // 相手の効果による破壊 → 疲労状態で残る
    const s1 = game("case7-effect")
    const seshat = putUltimate(s1, "p1", SESHAT, 1) // Lv3
    assert(!seshat.isRested, "破壊前は回復状態")
    destroySpirit(s1, "p1", seshat.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s1.players.p1.field.ultimates.some((u) => u.instanceId === seshat.instanceId), "相手の効果での破壊ではフィールドに残る")
    assert(seshat.isRested === true, "疲労状態で残る")

    // BP 比べによる破壊 → 残らずトラッシュへ
    const s2 = game("case7-battle")
    const atk = putSpirit(s2, "p1", JUDGE, 1) // Lv1 BP10000
    const blk = putUltimate(s2, "p2", SESHAT, 2) // Lv4 BP6000
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1 BP10000 でアタック")
    assert(declareBlock(s2, "p2", blk.instanceId) === null, "p2 067 でブロック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "ブロック後パス(p2)")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "ブロック後パス(p1)")
    assert(!s2.players.p2.field.ultimates.some((u) => u.instanceId === blk.instanceId), "BP 比べでの破壊では残らない")
    assert(s2.players.p2.trashCards.includes(SESHAT), "トラッシュへ送られた")
}

console.log("すべてのチェックに合格しました 🎉（part2127）")
