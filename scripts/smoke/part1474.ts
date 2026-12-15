// smoke パート1474（BS34-X01 戦国龍皇バーニング・ソウルドラゴン・【真・連刃】の検証）
import {
    assert,
    autoPickTarget,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    currentLevel,
    spiritHasKeyword,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const X01 = "BS34-X01" // 戦国龍皇バーニング・ソウルドラゴン（赤・スピリット・コスト9）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・BP1000）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4・Lv3 BP6000）
const DEADLY = "BS01-125" // デッドリィバランス（紫・マジック・コスト3・お互い1体破壊）
const POISON = "BS01-129" // ポイズンシュート（紫・マジック・コスト5・コア1個リザーブへ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X01).name === "戦国龍皇バーニング・ソウルドラゴン" && getCard(X01).type === "spirit", "X01は戦国龍皇バーニング・ソウルドラゴン")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULT).name === "アルティメット・ドラグサウルス" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(DEADLY).name === "デッドリィバランス" && getCard(DEADLY).type === "magic", "DEADLYはデッドリィバランス")
    assert(getCard(POISON).name === "ポイズンシュート" && getCard(POISON).type === "magic", "POISONはポイズンシュート")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    enableSoulCore(s, { zone: "reserve" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    if (rested) inst.isRested = true
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    if (rested) inst.isRested = true
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, instId: string): void {
    const p = s.players[pid]
    const inst = [...p.field.spirits, ...p.field.ultimates].find((x) => x.instanceId === instId)!
    p.soulCore = { zone: "instance", instanceId: instId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

function drainPending(s: GameState): void {
    let guard = 0
    while (s.pendingChoice && guard++ < 20) {
        const pc = s.pendingChoice
        if (pc.kind === "option") {
            const opt = pc.options?.includes("発動する") ? "発動する" : pc.options?.[0]
            const err = handleAction(s, pc.pid, { type: "resolveChoice", ...(opt !== undefined ? { option: opt } : {}) })
            assert(err === null, `option応答エラーなし: ${err}`)
        } else if (pc.kind === "target") {
            const pick = autoPickTarget(pc)
            const err = handleAction(s, pc.pid, pick ? { type: "resolveChoice", instanceId: pick } : { type: "resolveChoice" })
            assert(err === null, `target応答エラーなし: ${err}`)
        } else {
            break
        }
    }
}

console.log("=== 1. 動く: X01-1 Sバースト（ライフ3で無償召喚＋トラッシュ全コア(ソウルコア含)配置） ===")
{
    const s = game("x01-burst")
    s.players.p1.life = 3
    s.players.p1.trashCores = 3
    s.players.p1.soulCore = { zone: "trash" }
    placeBurst(s, "p1", X01)
    s.phase = "attack"
    s.turnPlayer = "p2"
    const att = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p2", { type: "attack", instanceId: att.instanceId }) === null, "p2アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフ受け（ライフ2へ→バースト発動条件）")
    drainPending(s)
    const x01 = s.players.p1.field.spirits.find((x) => x.cardId === X01)
    assert(x01 !== undefined, "X01が無償召喚された")
    assert(s.players.p1.trashCores === 0, "トラッシュのコアがすべて移動した")
    const sc = s.players.p1.soulCore as { zone: string; instanceId?: string } | null
    assert(sc?.zone === "instance" && sc.instanceId === x01!.instanceId, "トラッシュのソウルコアもX01に置かれた")
}

console.log("=== 2. 動く: X01-2 疲労スピリット＋アルティメット2体指定→両方破壊でライフ2減 ===")
{
    const s = game("x01-shin-renjin-2")
    s.phase = "attack"
    const x01 = putSpirit(s, "p1", X01, 4) // ソウルコア含め4個（支払ってもLv2維持）
    putSoulOn(s, "p1", x01.instanceId)
    const oppSp = putSpirit(s, "p2", VANILLA, 1, true) // 疲労状態のスピリット
    const oppUlt = putUltimate(s, "p2", ULT, 1, false) // アルティメット
    const lifeBefore = s.players.p2.life
    assert(spiritHasKeyword(s, "p1", x01, "shinRenjin"), "Lv2以上で真・連刃を持つ")

    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    drainPending(s)
    assert(s.battle?.blockerInstanceId !== null && s.battle?.coBlockerInstanceId !== undefined, "2体での強制ブロックが成立")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアがトラッシュに置かれた")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュ②パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1フラッシュ②パス")
    drainPending(s)

    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp.instanceId), "相手スピリットが破壊された")
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === oppUlt.instanceId), "相手アルティメットが破壊された")
    assert(s.players.p2.life === lifeBefore - 2, `相手ライフが2減った（${lifeBefore} → ${s.players.p2.life}）`)
}

console.log("=== 3. 動く: X01-2 Q5729 コスト支払い消滅＋マジック効果でX01破壊（破壊待機Lv2+）→ライフ減 ===")
{
    const s = game("x01-q5729")
    s.phase = "attack"
    const x01 = putSpirit(s, "p1", X01, 4)
    putSoulOn(s, "p1", x01.instanceId)
    const oppSp1 = putSpirit(s, "p2", VANILLA, 1, false)
    putSpirit(s, "p2", VANILLA, 1, false)
    s.players.p2.hand.push(DEADLY)
    s.players.p2.reserve = 3 // ソウルコア1＋通常コア2、残り1コアはブロッカー1から払って消滅させる
    const lifeBefore = s.players.p2.life

    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    drainPending(s)
    assert(s.battle?.blockerInstanceId !== null && s.battle?.coBlockerInstanceId !== undefined, "2体強制ブロック成立")
    const err = handleAction(s, "p2", {
        type: "castMagic",
        handIndex: s.players.p2.hand.length - 1,
        timing: "flash",
        paySources: [{ instanceId: oppSp1.instanceId, count: 1 }],
    })
    assert(err === null, `デッドリィバランス使用エラーなし: ${err}`)
    drainPending(s)

    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === oppSp1.instanceId), "コスト支払いでブロッカー1が消滅した")
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === x01.instanceId), "デッドリィバランスでX01が破壊された")
    assert(s.players.p2.life === lifeBefore - 1, `破壊待機Lv2+のX01でライフが1減った（${lifeBefore} → ${s.players.p2.life}）`)
}

console.log("=== 4. 動かない: X01-2 Q5726 支払いでLv1低下→指定アタック・ライフ効果無効 ===")
{
    const s = game("x01-q5726", true)
    s.phase = "attack"
    const x01 = putSpirit(s, "p1", X01, 3) // 3コア（うちソウルコア1個）→支払うと2コアでLv1に下がる
    putSoulOn(s, "p1", x01.instanceId)
    putSpirit(s, "p2", VANILLA, 1, true)
    const lifeBefore = s.players.p2.life

    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.includes("発動する") ?? false), "真・連刃の発揮確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "真・連刃を発揮（ソウルコアをトラッシュへ）")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアはトラッシュへ置かれた")
    assert(currentLevel(x01).level === 1, "Lv1に下がった")
    assert(s.pendingChoice === null, "Lv1に下がったので対象選択は出ずに無効になる")
    assert(s.battle?.directed === false && s.battle?.directedTargetInstanceId === undefined, "指定アタックは無効")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "通常アタックとしてライフ受け")
    assert(s.players.p2.life === lifeBefore - 1, "通常アタックの1点のみ減少")
}

console.log("=== 5. 動かない: X01-2 Q5730 コスト支払い消滅＋マジック効果でX01のLv1低下→ライフ減らない ===")
{
    const s = game("x01-q5730")
    s.phase = "attack"
    const x01 = putSpirit(s, "p1", X01, 4) // 支払い後3コア（Lv2）
    putSoulOn(s, "p1", x01.instanceId)
    const oppSp1 = putSpirit(s, "p2", VANILLA, 1, false)
    s.players.p2.hand.push(POISON)
    s.players.p2.reserve = 5 // ソウルコア1＋通常コア4、残り1コアをブロッカー1から払って消滅させる
    const lifeBefore = s.players.p2.life

    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    drainPending(s)
    assert(s.battle?.blockerInstanceId === oppSp1.instanceId, "強制ブロック成立")
    const err = handleAction(s, "p2", {
        type: "castMagic",
        handIndex: s.players.p2.hand.length - 1,
        timing: "flash",
        paySources: [{ instanceId: oppSp1.instanceId, count: 1 }],
    })
    assert(err === null, `ポイズンシュート使用エラーなし: ${err}`)
    drainPending(s)

    assert(currentLevel(x01).level === 1, "X01がポイズンシュートでLv1に下がった")
    assert(s.players.p2.life === lifeBefore, "Lv1に下がったためライフは減らない")
}

console.log("=== 6. 動かない: X01-2 Q5725 相手対象0体なら真・連刃は不発 ===")
{
    const s = game("x01-q5725", true)
    s.phase = "attack"
    const x01 = putSpirit(s, "p1", X01, 4)
    putSoulOn(s, "p1", x01.instanceId)
    assert(handleAction(s, "p1", { type: "attack", instanceId: x01.instanceId }) === null, "X01アタック")
    assert(s.pendingChoice === null, "対象がいないため確認を出さずに不発")
    assert(s.players.p1.soulCore?.zone === "instance", "ソウルコアは移動していない")
}

console.log("すべてのチェックに合格しました 🎉（part1474）")
