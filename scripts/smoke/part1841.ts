// smoke パート1841（PROMO16 u03：古の神皇6枚・12宮アルティメット3枚。部品 F3 anyFuuin バースト／F5 blockRequiresCount アルティメット軸／F6 symbolSet scope:"ultimate"）
import {
    act,
    assert,
    createGame,
    createInstance,
    declareBlock,
    effectiveBp,
    enableSoulCore,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolMarks } from "../../shared/rules"
import { summonConditionMet } from "../../server/src/logic/summonGate"

const PX01 = "PX16-01" // 古の神皇 豹のブライガン（赤・コスト8）
const PX02 = "PX16-02" // 古の神皇 鯨のエルダレイオ（紫・コスト8）
const PX03 = "PX16-03" // 古の神皇 神鳥のガルダーラ（緑・コスト8）
const PX04 = "PX16-04" // 古の神皇 山羊のマークォール（白・コスト8）
const PX05 = "PX16-05" // 古の神皇 鼬のツイタチ（黄・コスト8）
const PX06 = "PX16-06" // 古の神皇 水牛のエンシェント・バッファ（青・コスト8）
const SJ13 = "SJ16-13" // アルティメット・ストライクヴルム・レオ（白・コスト8）
const SJ14 = "SJ16-14" // アルティメット・ドラゴニック・タウラス（赤・コスト8）
const SJ15 = "SJ16-15" // アルティメット・キャンサード（緑・コスト8）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ACCEL = "BS37-004" // スピノスレッガー（赤・コスト4・フラッシュ【アクセル】）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PX01).name === "古の神皇 豹のブライガン" && getCard(PX01).cost === 8, "PX01はブライガン")
    assert(getCard(PX02).name === "古の神皇 鯨のエルダレイオ", "PX02はエルダレイオ")
    assert(getCard(PX03).name === "古の神皇 神鳥のガルダーラ", "PX03はガルダーラ")
    assert(getCard(PX04).name === "古の神皇 山羊のマークォール", "PX04はマークォール")
    assert(getCard(PX05).name === "古の神皇 鼬のツイタチ", "PX05はツイタチ")
    assert(getCard(PX06).name === "古の神皇 水牛のエンシェント・バッファ", "PX06はバッファ")
    assert(getCard(SJ13).name === "アルティメット・ストライクヴルム・レオ" && getCard(SJ13).type === "ultimate", "SJ13はレオ")
    assert(getCard(SJ14).name === "アルティメット・ドラゴニック・タウラス" && getCard(SJ14).type === "ultimate", "SJ14はタウラス")
    assert(getCard(SJ15).name === "アルティメット・キャンサード" && getCard(SJ15).type === "ultimate", "SJ15はキャンサード")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1")
    assert(getCard(ACCEL).name === "スピノスレッガー", "ACCELはスピノスレッガー")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s)
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1, withSoul = false) {
    const inst = createInstance(cardId, s.turn, cores)
    const field = s.players[pid].field
    if (getCard(cardId).type === "ultimate") field.ultimates.push(inst)
    else field.spirits.push(inst)
    if (withSoul) {
        s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
        inst.soulCoreOn = true
    }
    refreshLevelAsOverrides(s)
    return inst
}

function soulToLife(s: GameState, pid: PlayerId): void {
    s.players[pid].soulCore = { zone: "life" }
    s.players[pid].life += 1
    refreshLevelAsOverrides(s)
}

function passFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard++ < 20) act(s, s.priorityPlayer, { type: "pass" })
}

console.log("=== 1. F3: 相手の《封印》でも自分のSバーストが発動して召喚される ===")
{
    const s = game("f3-opponent")
    s.players.p1.burst = PX01
    s.players.p1.burstSet = true
    const enemy = put(s, "p2", VANILLA, 3, true)
    resolveAction(s, "p2", enemy, { type: "moveSoulCore", from: "field", to: "life", optional: true })
    assert(s.players.p2.soulCore?.zone === "life", "相手が封印した")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PX01), "相手の封印で自分のPX01が召喚される")
}

console.log("=== 2. F3: 自分の《封印》でも自分のSバーストが発動する ===")
{
    const s = game("f3-own")
    s.players.p1.burst = PX03
    s.players.p1.burstSet = true
    const me = put(s, "p1", VANILLA, 3, true)
    resolveAction(s, "p1", me, { type: "moveSoulCore", from: "field", to: "life", optional: true })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === PX03), "自分の封印で自分のPX03が召喚される")
}

console.log("=== 3. F3: 《封印》を断ったとき・通常コアをライフに置いたときは発動しない ===")
{
    const s = game("f3-decline", true)
    s.players.p1.burst = PX01
    s.players.p1.burstSet = true
    const enemy = put(s, "p2", VANILLA, 3, true)
    resolveAction(s, "p2", enemy, { type: "moveSoulCore", from: "field", to: "life", optional: true })
    assert(s.pendingChoice !== null, "封印するかの確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: "【封印】しない" })
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === PX01), "断ったらバーストは発動しない")
    assert(s.players.p1.burst === PX01, "バーストはセットされたまま")
}
{
    const s = game("f3-normal-life")
    s.players.p1.burst = PX01
    s.players.p1.burstSet = true
    resolveAction(s, "p2", null, { type: "placeCores", from: "reserve", to: "life", count: 1 })
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === PX01), "通常コアのライフ置きでは発動しない")
}

console.log("=== 4. PX01 召喚時: ソウルコアの無い相手スピリットを破壊できる／アタック時ドロー＋封印時回復（ターン1回） ===")
{
    const s = game("px01-summon")
    const me = put(s, "p1", PX01, 1)
    const enemy = put(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", me)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "ソウルコアの無い相手を破壊する")
}
{
    const s = game("px01-attack")
    const me = put(s, "p1", PX01, 3) // Lv2
    soulToLife(s, "p1")
    const handBefore = s.players.p1.hand.length
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(s.players.p1.hand.length === handBefore + 1, "アタック時1枚ドロー")
    assert(!me.isRested, "封印時はアタック後に回復する")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    // 2回目のアタックでは回復しない（ターンに1回）
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "2回目もアタックできる")
    assert(me.isRested, "ターンに1回なので2回目は回復しない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}

console.log("=== 5. PX02 召喚時: コア3個をリザーブへ、消滅したら3枚ドロー／消滅しなければドローしない ===")
{
    const s = game("px02-vanish")
    const me = put(s, "p1", PX02, 1)
    const enemy = put(s, "p2", VANILLA, 3)
    const handBefore = s.players.p1.hand.length
    fireSummonTrigger(s, "p1", me)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "コア3個を取られて消滅する")
    assert(s.players.p1.hand.length === handBefore + 3, "消滅したので3枚ドロー")
}
{
    const s = game("px02-survive")
    const me = put(s, "p1", PX02, 1)
    const enemy = put(s, "p2", VANILLA, 5)
    const handBefore = s.players.p1.hand.length
    fireSummonTrigger(s, "p1", me)
    assert(enemy.cores === 2, "コアが3個減る")
    assert(s.players.p1.hand.length === handBefore, "消滅しなければドローしない")
}

console.log("=== 6. PX02 アタック時: コア3個以上を指定アタックでき、封印時はBP+10000 ===")
{
    const s = game("px02-attack")
    const me = put(s, "p1", PX02, 3) // Lv2 BP12000
    soulToLife(s, "p1")
    const target = put(s, "p2", VANILLA, 3)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId, targetSpiritInstanceId: target.instanceId }) === null, "コア3個の相手を指定してアタックできる")
    assert(effectiveBp(s, "p1", me) === 21000, `封印時BP+10000（実際=${effectiveBp(s, "p1", me)}）`)
    passFlash(s)
}

console.log("=== 7. PX03 召喚時: ボイドからコア3個を神皇スピリットへ／封印中バトル終了時にライフを削って回復 ===")
{
    const s = game("px03-summon")
    const me = put(s, "p1", PX03, 1)
    fireSummonTrigger(s, "p1", me)
    assert(me.cores === 4, `自分（神皇）にコア3個が置かれる（実際=${me.cores}）`)
}
{
    const s = game("px03-battle-end", true)
    const me = put(s, "p1", PX03, 5) // Lv3
    soulToLife(s, "p1")
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(takeLifeAndResolve(s, "p2") === null, "ブロックなしでライフで受ける")
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 10) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("発動する") || o.includes("支払う") || o === "する")
        if (opt !== undefined) handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", option: opt })
        else break
    }
    assert(s.players.p2.life === 3, `ライフダメージ1＋封印中の支払い1で相手ライフ3（実際=${s.players.p2.life}）`)
    assert(!me.isRested, "バトル終了時に回復する")
}

console.log("=== 8. PX04 召喚時: 神皇の数だけ手札に戻す／封印時 神皇すべて疲労ブロック可 ===")
{
    const s = game("px04-summon")
    put(s, "p1", PX01, 1)
    const me = put(s, "p1", PX04, 1)
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    const c = put(s, "p2", VANILLA, 1)
    fireSummonTrigger(s, "p1", me)
    const left = s.players.p2.field.spirits.filter((x) => [a, b, c].some((y) => y.instanceId === x.instanceId)).length
    assert(left === 1, `神皇2体ぶん2体が手札に戻る（残り=${left}）`)
}
{
    const s = game("px04-block")
    const me = put(s, "p1", PX04, 3) // Lv2
    soulToLife(s, "p1")
    me.isRested = true
    refreshLevelAsOverrides(s)
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    act(s, "p2", { type: "nextPhase" })
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(declareBlock(s, "p1", me.instanceId) === null, "封印時は疲労状態でもブロックできる")
    passFlash(s)
}

console.log("=== 9. PX05 召喚時: トラッシュのコア3個までをライフへ（ソウルコアは除く） ===")
{
    const s = game("px05-summon")
    s.players.p1.trashCores = 5
    const me = put(s, "p1", PX05, 1)
    fireSummonTrigger(s, "p1", me)
    assert(s.players.p1.life === 8, `ライフに3個置かれる（実際=${s.players.p1.life}）`)
    assert(s.players.p1.trashCores === 2, "トラッシュのコアが3個減る")
}

console.log("=== 10. PX05 封印中: 自分の【アクセル】発揮後に神皇1体を回復させる ===")
{
    const s = game("px05-accel")
    const me = put(s, "p1", PX05, 3) // Lv2
    soulToLife(s, "p1")
    const friend = put(s, "p1", PX01, 1)
    friend.isRested = true
    const attacker = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = [ACCEL]
    refreshLevelAsOverrides(s)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "アタックしてフラッシュタイミングを作る")
    act(s, s.priorityPlayer, { type: "pass" }) // 相手のフラッシュ優先権を渡す
    const accelEid = getCard(ACCEL).effects.find((e) => e.kind === "handActivated")!.id
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: accelEid })
    assert(err === null, `アクセルを使える（実際: ${String(err)}）`)
    assert(!friend.isRested, "アクセル発揮後に神皇が回復する")
    passFlash(s)
}

console.log("=== 11. PX06 召喚時: コスト7以上の相手アルティメットを破壊／封印時 爆蒼がブロックされたら5枚破棄 ===")
{
    const s = game("px06-summon")
    const me = put(s, "p1", PX06, 1)
    const enemyUlt = put(s, "p2", SJ13, 1)
    fireSummonTrigger(s, "p1", me)
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === enemyUlt.instanceId), "コスト8の相手アルティメットを破壊する")
}
{
    const s = game("px06-blocked")
    put(s, "p1", PX06, 3) // Lv2
    soulToLife(s, "p1")
    const attacker = put(s, "p1", PX06, 1) // 爆蒼
    const blocker = put(s, "p2", VANILLA, 1)
    const deckBefore = s.players.p2.deck.length
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: attacker.instanceId }) === null, "爆蒼がアタックする")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロックされる")
    assert(s.players.p2.deck.length === deckBefore - 5, `相手デッキを5枚破棄（実際=${deckBefore - s.players.p2.deck.length}）`)
    passFlash(s)
}

console.log("=== 12. SJ13 召喚条件とヒット: 究極シンボルだけ2つに固定し他の色は残る、追加しても増えない ===")
{
    const s = game("sj13-condition")
    assert(!summonConditionMet(s, "p1", getCard(SJ13)), "白スピリット0体では召喚条件を満たさない")
    put(s, "p1", PX04, 1) // 白
    assert(summonConditionMet(s, "p1", getCard(SJ13)), "白スピリット1体で条件を満たす")
}
{
    const s = game("sj13-hit", true)
    const me = put(s, "p1", SJ13, 1) // Lv3
    const other = put(s, "p1", SJ14, 1)
    // 先に白シンボルを追加しておく（固定で消えないことの確認用）
    resolveAction(s, "p1", me, { type: "timedEffect", content: [{ type: "symbolAdd", color: "white", count: 1 }], duration: "turn", target: "self" })
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    // 対象選択（自分のアルティメット1体）が出たら自分を選ぶ
    if (s.pendingChoice !== null) {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: me.instanceId })
    }
    const marks = instanceSymbolMarks(me)
    assert(marks.filter((m) => m === "ultimate").length === 2, `究極シンボルが2つ（実際=${marks.join(",")}）`)
    assert(marks.includes("white"), "白シンボルは残る")
    assert(instanceSymbolMarks(other).filter((m) => m === "ultimate").length === 1, "選ばなかったアルティメットは1つのまま")
    // 後から究極シンボルを追加しても2つのまま（Q19942）
    resolveAction(s, "p1", me, { type: "timedEffect", content: [{ type: "symbolAdd", color: "ultimate", count: 1 }], duration: "battle", target: "self" })
    refreshLevelAsOverrides(s)
    assert(instanceSymbolMarks(me).filter((m) => m === "ultimate").length === 2, "追加しても究極シンボルは2つのまま")
    passFlash(s)
}

console.log("=== 13. SJ13 ガードでは固定されず、ブロック時にもヒットすれば固定される ===")
{
    const s = game("sj13-guard")
    const me = put(s, "p1", SJ13, 1)
    s.players.p2.deck[0] = PX01 // コスト8＝ヒットしない
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(instanceSymbolMarks(me).filter((m) => m === "ultimate").length === 1, "ヒットしなければ究極シンボルは1つのまま")
    passFlash(s)
}
{
    const s = game("sj13-block")
    const me = put(s, "p1", SJ13, 1)
    const attacker = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    act(s, "p2", { type: "nextPhase" })
    assert(act(s, "p2", { type: "attack", instanceId: attacker.instanceId }) === null, "相手がアタックする")
    assert(declareBlock(s, "p1", me.instanceId) === null, "SJ13でブロックする")
    assert(instanceSymbolMarks(me).filter((m) => m === "ultimate").length === 2, "ブロック時のヒットでも究極シンボルが2つになる")
    passFlash(s)
}

console.log("=== 14. SJ13 XU: ライフ3以下でXUを行い、ヒットでターンに1回だけ回復させる ===")
{
    const s = game("sj13-xu")
    const me = put(s, "p1", SJ13, 1)
    s.players.p1.life = 3
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(!me.isRested, "XUヒットで回復する")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "2回目もアタックできる")
    assert(me.isRested, "ターンに1回なので2回目は回復しない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
}

console.log("=== 15. SJ14 ダブルヒット: 赤シンボル+2。指定アタックをしなければ、ブロックされてもシンボル差は働かない（Q18708 と同じ形） ===")
{
    const s = game("sj14-nodesignate", true)
    const me = put(s, "p1", SJ14, 1) // Lv3 究極1
    const blocker = put(s, "p2", VANILLA, 1) // 赤1
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    const marks = instanceSymbolMarks(me)
    assert(marks.filter((m) => m === "red").length === 2, `ヒット2回で赤シンボル2つ追加（実際=${marks.join(",")}）`)
    // 指定アタックの確認が出たら指定しない
    if (s.pendingChoice !== null) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("しない") || o.includes("通常"))
        if (opt !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: opt })
        else handleAction(s, "p1", { type: "resolveChoice" })
    }
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "スピリットでブロックする")
    assert(s.players.p2.life === lifeBefore && s.players.p2.reserve === reserveBefore, `指定しなければライフは減らない（実際=${lifeBefore - s.players.p2.life}）`)
    passFlash(s)
}

console.log("=== 16. SJ14 指定アタックをするとシンボル差が働き、アルティメットにブロックされたら働かない ===")
{
    const s = game("sj14-designate", true)
    const me = put(s, "p1", SJ14, 1)
    const target = put(s, "p2", VANILLA, 1)
    const lifeBefore = s.players.p2.life
    const reserveBefore = s.players.p2.reserve
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    if (s.pendingChoice !== null) {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: target.instanceId })
    }
    // 自分3（究極1+赤2）−相手1＝2個
    assert(s.players.p2.reserve === reserveBefore + 2, "削ったコアは相手のリザーブへ")
    assert(s.players.p2.life === lifeBefore - 2, `指定先にブロックされシンボル差2でライフ-2（実際=${lifeBefore - s.players.p2.life}）`)
    passFlash(s)
}
{
    const s = game("sj14-ultblock", true)
    const me = put(s, "p1", SJ14, 1)
    const ultBlocker = put(s, "p2", SJ13, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    if (s.pendingChoice !== null) {
        const opt = s.pendingChoice.options?.find((o) => o.includes("しない") || o.includes("通常"))
        if (opt !== undefined) handleAction(s, "p1", { type: "resolveChoice", option: opt })
    }
    const lifeBefore = s.players.p2.life
    assert(declareBlock(s, "p2", ultBlocker.instanceId) === null, "アルティメットでブロックする")
    assert(s.players.p2.life === lifeBefore, "アルティメットにブロックされたらシンボル差は働かない")
    passFlash(s)
}

console.log("=== 17. F5 SJ15 ヒット: スピリット2体かアルティメット2体でないとブロックできず、混ぜられない ===")
{
    const s = game("sj15-mixed")
    const me = put(s, "p1", SJ15, 1) // Lv3
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    put(s, "p2", SJ13, 1)
    const ult = s.players.p2.field.ultimates[0]!
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(declareBlock(s, "p2", a.instanceId) === null, "スピリット1体目の宣言は貯まる")
    const err = declareBlock(s, "p2", ult.instanceId)
    assert(err !== null, `スピリット＋アルティメットではブロックできない（実際: ${String(err)}）`)
    assert(declareBlock(s, "p2", b.instanceId) === null, "スピリット2体目でブロック成立")
    passFlash(s)
}
{
    const s = game("sj15-two-spirits")
    const me = put(s, "p1", SJ15, 1)
    const a = put(s, "p2", VANILLA, 1)
    const b = put(s, "p2", VANILLA, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(declareBlock(s, "p2", a.instanceId) === null, "1体目")
    assert(s.battle?.blockerInstanceId == null, "1体ではバトルが始まらない")
    assert(declareBlock(s, "p2", b.instanceId) === null, "2体目でブロック成立")
    assert(s.battle?.blockerInstanceId !== undefined, "スピリット2体でバトルが成立する")
    passFlash(s)
}
{
    const s = game("sj15-two-ults")
    const me = put(s, "p1", SJ15, 1)
    const u1 = put(s, "p2", SJ13, 1)
    const u2 = put(s, "p2", SJ14, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(declareBlock(s, "p2", u1.instanceId) === null, "アルティメット1体目")
    assert(s.battle?.blockerInstanceId == null, "アルティメット1体ではバトルが始まらない")
    assert(declareBlock(s, "p2", u2.instanceId) === null, "アルティメット2体目でブロック成立")
    assert(s.battle?.blockerInstanceId !== undefined, "アルティメット2体でバトルが成立する")
    passFlash(s)
}

console.log("=== 18. SJ15 クリティカルヒット: ライフを減らしたらさらに2個リザーブへ ===")
{
    const s = game("sj15-critical")
    const me = put(s, "p1", SJ15, 1)
    act(s, "p1", { type: "nextPhase" })
    assert(act(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックできる")
    assert(takeLifeAndResolve(s, "p2") === null, "ブロックなしでライフで受ける")
    assert(s.players.p2.life === 2, `ライフ5→2（実際=${s.players.p2.life}）`)
}
