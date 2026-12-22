// smoke パート1278（BS28 u09：F17 この効果でBP0になった個体だけの記録・F18 バトル解決時の誘発とアルティメットの onLifeReduced）
// 新しく足した部品だけを確かめる
import { act, assert, createGame, createInstance, currentLevel, declareBlock, effectiveBp, getCard, giveBp, placeBurst, fireBurstOnEvent, refreshLevelAsOverrides, resolveAction, runTurnStart, takeLifeAndResolve} from "./helpers"
import type { GameState, PlayerId} from "./helpers"

const CANON = "BS28-044" // 砲天使カノン（黄・コスト8・スピリット）
const MOON = "BS28-070" // 遥かなる月世界（黄・コスト4・ネクサス）
const LIGER = "BS28-X06" // 次代機獣ブリザ・ライガ（白・コスト8・アルティメット）
const SPIRIT6 = "BS01-058" // ヘラクレス・ジオ（赤・コスト3・バニラ・Lv2でBP6000）
const ULT8 = "BS28-060" // 鋼極天ゴールデン・バッファロー（青・コスト6・アルティメット・Lv3でBP8000）
const BIG12 = "BS04-X16" // 機動要塞キャッスル・ゴレム（青・コスト6・スピリット・Lv2でBP12000）
const ARMOR = "BS05-028" // アーメットクラブ（赤・コスト1・スピリット・Lv1･Lv2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const NOBURST = "BS24-058" // アルティメット・ドラグサウルス（赤・コスト4・アルティメット・バースト効果なし）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CANON).name === "砲天使カノン" && getCard(CANON).type === "spirit", "CANON")
    assert(getCard(MOON).name === "遥かなる月世界" && getCard(MOON).type === "nexus", "MOON")
    assert(getCard(LIGER).name === "次代機獣ブリザ・ライガ" && getCard(LIGER).type === "ultimate", "LIGER")
    assert(getCard(SPIRIT6).levels?.[1]?.bp === 6000, "SPIRIT6 は Lv2 で BP6000")
    assert(getCard(ULT8).levels?.[0]?.bp === 8000, "ULT8 は Lv3 で BP8000")
    assert(getCard(BIG12).levels?.[1]?.bp === 12000, "BIG12 は Lv2 で BP12000")
    assert(getCard(ARMOR).levels?.[0]?.bp === 1000, "ARMOR は Lv1 で BP1000")
    assert(getCard(NOBURST).type === "ultimate" &&!getCard(NOBURST).effects.some((e) => e.kind === "burst"), "NOBURST はバースト効果を持たないアルティメット")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ"}, { p1: "yellow", p2: "red"})
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40}, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40}, () => VANILLA)
    return s
}
function putSpirit(s: GameState, pid: PlayerId, id: string, cores = 1) {
    const inst = createInstance(id, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}
function putUltimate(s: GameState, pid: PlayerId, id: string, cores = 1) {
    const inst = createInstance(id, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    return inst
}
function putNexus(s: GameState, pid: PlayerId, id: string, cores = 0) {
    const inst = createInstance(id, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    return inst
}
// ブロック宣言後に開くフラッシュを閉じ、バトルを解決まで進める
function resolveBattle(s: GameState): void {
    let guard = 0
    while (s.battle && guard++ < 10) {
        if (act(s, s.priorityPlayer, { type: "pass"})!== null) break
    }
}
// LIGER の Uトリガーを外す：相手のデッキの上をコスト8にしてヒットさせない
function missUTrigger(s: GameState): void {
    s.players.p2.deck = Array.from({ length: 40}, () => CANON)
}

console.log("=== F17-1 BS28-044：ライフ3でバースト。BP6000のスピリットとBP8000のアルティメットだけ破壊され、元からBP0は残り、カノンを無償召喚 ===")
{
    const s = game("p1278-f17-1")
    s.players.p2.life = 3
    const spirit6 = putSpirit(s, "p1", SPIRIT6, 3)
    const ult8 = putUltimate(s, "p1", ULT8, 1)
    const zero = putSpirit(s, "p1", VANILLA, 1)
    giveBp(s, zero, -1000)
    assert(effectiveBp(s, "p1", zero) === 0, "前提：VANILLA は元から BP0")
    refreshLevelAsOverrides(s)
    placeBurst(s, "p2", CANON)
    fireBurstOnEvent(s, "p2", "ownLifeDamaged", undefined, undefined, undefined)
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === spirit6.instanceId), "BP6000 のスピリットは破壊される")
    assert(!s.players.p1.field.ultimates.some((x) => x.instanceId === ult8.instanceId), "BP8000 のアルティメットは破壊される")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === zero.instanceId), "元から BP0 のスピリットは破壊されない")
    assert(effectiveBp(s, "p1", zero) === 0, "元から BP0 のスピリットは BP0 のまま残る")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === CANON), "カノンが無償で召喚される")
}

console.log("=== F17-2 BS28-044：ライフ4以上なら BP- も破壊も無く、カノンも召喚されない ===")
{
    const s = game("p1278-f17-2")
    s.players.p2.life = 4
    const spirit6 = putSpirit(s, "p1", SPIRIT6, 3)
    const ult8 = putUltimate(s, "p1", ULT8, 1)
    refreshLevelAsOverrides(s)
    placeBurst(s, "p2", CANON)
    fireBurstOnEvent(s, "p2", "ownLifeDamaged", undefined, undefined, undefined)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === spirit6.instanceId), "ライフ4以上ではスピリットは破壊されない")
    assert(s.players.p1.field.ultimates.some((x) => x.instanceId === ult8.instanceId), "ライフ4以上ではアルティメットは破壊されない")
    assert(effectiveBp(s, "p1", spirit6) === 6000, "ライフ4以上では BP も下がらない")
    assert(effectiveBp(s, "p1", ult8) === 8000, "ライフ4以上ではアルティメットの BP も下がらない")
    assert(!s.players.p2.field.spirits.some((x) => x.cardId === CANON), "ライフ4以上ではカノンは召喚されない")
}

console.log("=== F17-3 BS28-044：BP12000 のスピリットは BP2000 になり破壊されない ===")
{
    const s = game("p1278-f17-3")
    s.players.p2.life = 3
    const big = putSpirit(s, "p1", BIG12, 6)
    refreshLevelAsOverrides(s)
    placeBurst(s, "p2", CANON)
    fireBurstOnEvent(s, "p2", "ownLifeDamaged", undefined, undefined, undefined)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === big.instanceId), "BP12000 のスピリットは破壊されない")
    assert(effectiveBp(s, "p1", big) === 2000, "BP12000 のスピリットは BP2000 になる")
    assert(s.players.p2.field.spirits.some((x) => x.cardId === CANON), "カノンが無償で召喚される")
}

console.log("=== F17-4 BS28-044：持ちは BP も下がらず破壊されない ===")
{
    const s = game("p1278-f17-4")
    s.players.p2.life = 3
    const armor = putSpirit(s, "p1", ARMOR, 1)
    refreshLevelAsOverrides(s)
    placeBurst(s, "p2", CANON)
    fireBurstOnEvent(s, "p2", "ownLifeDamaged", undefined, undefined, undefined)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === armor.instanceId), "持ちは破壊されない")
    assert(effectiveBp(s, "p1", armor) === 1000, "持ちは BP も下がらない")
}

console.log("=== F18a-1 BS28-070：Lv2・自分のアタックステップ。バースト持ちアルティメットがブロックされ、ネクサスを疲労させて BP を比べずライフが減る ===")
{
    const s = game("p1278-f18a-1")
    missUTrigger(s)
    const moon = putNexus(s, "p1", MOON, 2)
    assert(currentLevel(moon).level === 2, "前提：月世界は Lv2")
    const liger = putUltimate(s, "p1", LIGER, 2)
    assert(currentLevel(liger).level === 4, "前提：ライガは Lv4")
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "アタック")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
    resolveBattle(s)
    assert(moon.isRested, "ネクサスを疲労させた")
    assert(s.players.p2.life === 4, "BP を比べずライフが1減る")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "ブロッカーは破壊されない")
    assert(s.players.p1.field.ultimates.some((x) => x.instanceId === liger.instanceId), "アタッカーも破壊されない")
}

console.log("=== F18a-2 BS28-070：バースト効果を持たないアルティメットでは使えない（BP 比べが起きる） ===")
{
    const s = game("p1278-f18a-2")
    putNexus(s, "p1", MOON, 2)
    const noburst = putUltimate(s, "p1", NOBURST, 1)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: noburst.instanceId}) === null, "アタック")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
    resolveBattle(s)
    assert(!s.players.p1.field.nexuses[0]!.isRested, "バーストを持たないのでネクサスは疲労しない")
    assert(s.players.p2.life === 5, "BP 比べが起きてライフは減らない")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "BP 比べでブロッカーは破壊される")
}

console.log("=== F18a-3 BS28-070：ネクサスが疲労状態では払えない（BP 比べが起きる） ===")
{
    const s = game("p1278-f18a-3")
    missUTrigger(s)
    const moon = putNexus(s, "p1", MOON, 2)
    moon.isRested = true
    const liger = putUltimate(s, "p1", LIGER, 2)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "アタック")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
    resolveBattle(s)
    assert(s.players.p2.life === 5, "払えないので BP 比べが起きてライフは減らない")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "BP 比べでブロッカーは破壊される")
}

console.log("=== F18a-4 BS28-070：Lv1 のネクサスでは使えない（BP 比べが起きる） ===")
{
    const s = game("p1278-f18a-4")
    missUTrigger(s)
    putNexus(s, "p1", MOON, 0)
    const liger = putUltimate(s, "p1", LIGER, 2)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "アタック")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
    resolveBattle(s)
    assert(s.players.p2.life === 5, "Lv1 では BP 比べが起きてライフは減らない")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "BP 比べでブロッカーは破壊される")
}

console.log("=== F18b-1 BS28-X06：Lv4 でアタックしてライフが1減り、回復する ===")
{
    const s = game("p1278-f18b-1")
    const liger = putUltimate(s, "p1", LIGER, 2)
    assert(currentLevel(liger).level === 4, "前提：ライガは Lv4")
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    resolveBattle(s)
    assert(s.players.p2.life === 4, "ライフが1減る")
    assert(!liger.isRested, "ライフを減らしたので回復する")
}

// 設計ではセイバーシャーク（BS10-072-e2）を合体させるとあったが、場面にできない。
// ① e2 は『ブロック時』見出しなのでアタックで勝っても発揮しない（Q20008）。付け替え（e1）は
// 「自分のスピリットすべて」のルール記録で、アルティメットのホストには及ばない。
// ② 『アタック時』見出しのウスバカゲロウ（BS19-X07-e3）は、合体条件に kind:"ultimate" が無く
// アルティメットには合体できない（B13）。#707 の分離ゲートが外す。合体できるブレイヴ5枚に lifeCrush 持ちは無い。
// そこで BS20-X06-e2 と同じ形（自分への grantTrigger 付与）で、ライガ自身を発生源とする lifeCrush を置く。
// F18b の条件が読むのは発生源の種別だけなので、付与の経路は同じ
// 回復はヒット効果の一部（#924。Q19307 の前提は「ヒット効果を発揮したとき」）なので、Uトリガーは
// ヒットさせる。ヒットするとスピリットからはブロックされなくなるため、ブロッカーはアルティメットにする
console.log("=== F18b-2 BS28-X06：ヒット後、与えられたライフクラッシュでライフを減らしたときも回復する ===")
{
    const s = game("p1278-f18b-2")
    const liger = putUltimate(s, "p1", LIGER, 2)
    const blocker = putUltimate(s, "p2", ULT8, 1)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", liger, { type: "timedEffect", content: [{ type: "grantTrigger", trigger: "onBattleWin", battleRole: "attacker", action: { type: "lifeCrush", dest: "reserve", count: 1 } }], duration: "battle", target: "self" } as never)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "アタック")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
    resolveBattle(s)
    assert(s.players.p2.life === 4, "与えられたライフクラッシュでライフが1減る")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === blocker.instanceId), "BP 比べでブロッカーは破壊される")
    assert(!liger.isRested, "自分に与えられた効果でライフを減らしたので回復する")
}

console.log("=== F18b-3 BS28-X06：ブロックされてライフが減らないときは回復しない ===")
{
    const s = game("p1278-f18b-3")
    missUTrigger(s)
    const liger = putUltimate(s, "p1", LIGER, 2)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "アタック")
    assert(declareBlock(s, "p2", blocker.instanceId) === null, "ブロック宣言")
    resolveBattle(s)
    assert(s.players.p2.life === 5, "ブロックされてライフは減らない")
    assert(liger.isRested, "ライフを減らしていないので回復しない")
}

console.log("=== F18b-4 BS28-X06：同じターンの2回目のライフ減少では回復しない（ターンに1回）。ブロックされないは2回目のヒットでも発揮する（Q19305） ===")
{
    const s = game("p1278-f18b-4")
    const liger = putUltimate(s, "p1", LIGER, 2)
    const blocker = putSpirit(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "1回目のアタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    resolveBattle(s)
    assert(s.players.p2.life === 4, "1回目でライフが1減る")
    assert(!liger.isRested, "1回目は回復する")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "2回目のアタック")
    assert(declareBlock(s, "p2", blocker.instanceId) !== null, "2回目のヒットでもスピリットからはブロックされない")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    resolveBattle(s)
    assert(s.players.p2.life === 3, "2回目もライフが1減る")
    assert(liger.isRested, "2回目はターンに1回を使い切っているので回復しない")
}

console.log("=== F18b-5 BS28-X06：ほかのスピリットの効果でライフが減っても回復しない ===")
{
    const s = game("p1278-f18b-5")
    const liger = putUltimate(s, "p1", LIGER, 2)
    liger.isRested = true
    const other = putSpirit(s, "p1", VANILLA, 1)
    refreshLevelAsOverrides(s)
    resolveAction(s, "p1", other, { type: "lifeCrush", dest: "reserve", count: 1})
    assert(s.players.p2.life === 4, "ほかのスピリットの効果でライフが1減る")
    assert(liger.isRested, "ほかのスピリットの効果では回復しない")
}

console.log("=== F18b-6 BS28-X06：Lv3 では発揮しない ===")
{
    const s = game("p1278-f18b-6")
    const liger = putUltimate(s, "p1", LIGER, 1)
    assert(currentLevel(liger).level === 3, "前提：ライガは Lv3")
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    resolveBattle(s)
    assert(s.players.p2.life === 4, "ライフが1減る")
    assert(liger.isRested, "Lv3 では回復しない")
}

// #924 の再現：回復はヒット効果の一部なので、Uトリガーが外れたらライフを減らしても回復しない
console.log("=== F18b-7 BS28-X06：Uトリガーが外れたときは、ライフを減らしても回復しない（#924） ===")
{
    const s = game("p1278-f18b-7")
    missUTrigger(s)
    const liger = putUltimate(s, "p1", LIGER, 2)
    assert(currentLevel(liger).level === 4, "前提：ライガは Lv4")
    refreshLevelAsOverrides(s)
    assert(act(s, "p1", { type: "nextPhase"}) === null, "アタックステップへ")
    assert(act(s, "p1", { type: "attack", instanceId: liger.instanceId}) === null, "アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "ライフで受ける")
    resolveBattle(s)
    assert(s.players.p2.life === 4, "ライフが1減る")
    assert(liger.isRested, "ヒットしていないので回復しない")
}
