// smoke パート1709（BSC28 u02：F4 noDraw＋nextOpponentTurn / F5 selfToDeckBottom＋byAttackOnly / F6 noLifeDamage.forOpponent / constraint.turn）
import { assert, createGame, createInstance, getCard, handleAction, resolveAction, runTurnStart, takeLifeAndResolve } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const FLAM = "BSC28-032" // ［学園の四魔女］フラム・サンドリア
const LORIA = "BSC28-041" // ［シャイガール］ローリア・シープス
const FLIGHT = "BSC28-055" // ロマンティックフライト（【歌】）
const FRIEDA = "BSC28-015" // ［学園制服］フリーダ・ライファ
const VANILLA = "BS01-002" // ライト・ブレイドラ（相手・ダミー用）
const IMMUNE_SPIRIT = "BS35-X04" // 耐性確認用

function game(name: string, interactive = false): GameState {
    const s = createGame(name, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array(20).fill(VANILLA)
    s.players.p2.deck = Array(20).fill(VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string) {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    return inst
}

console.log("=== 前提: カードの機械確認 ===")
for (const [label, id] of [["FLAM", FLAM], ["LORIA", LORIA], ["FLIGHT", FLIGHT], ["FRIEDA", FRIEDA], ["VANILLA", VANILLA]] as const) {
    assert(getCard(id).cardId === id, label)
}

console.log("=== 1. F4: BSC28-032（noDraw＋nextOpponentTurn）動く場面 ===")
{
    const s = game("f4-active")
    putFieldMagic(s, "p1", FLIGHT)
    putFieldMagic(s, "p1", FLIGHT)
    putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [FLAM]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "フラム召喚成功")
    assert(s.players.p2.field.spirits.length === 0, "【歌】2枚で相手スピリット2体がデッキの下へ戻った")
    assert(s.timedEffects.some((r) => r.until === "nextOpponentTurn"), "nextOpponentTurn の記録が置かれた")

    // 自分のターンの残りの間は、相手はまだドローできる
    const handBeforeOwnTurnDraw = s.players.p2.hand.length
    resolveAction(s, "p2", null, { type: "draw", count: 1 })
    assert(s.players.p2.hand.length === handBeforeOwnTurnDraw + 1, "自分のターン中はまだ相手がドローできる")

    // ターン終了 → 次の相手のターン（p2）
    const handBeforeOppTurn = s.players.p2.hand.length
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "p1ターン終了")
    assert(s.turnPlayer === "p2", "p2のターンに入った")
    assert(s.players.p2.hand.length === handBeforeOppTurn, "次の相手ターンのドローステップでドローできない")

    // 相手ターンの効果ドローも禁止
    resolveAction(s, "p2", null, { type: "draw", count: 2 })
    assert(s.players.p2.hand.length === handBeforeOppTurn, "次の相手ターンの効果ドローもできない")

    // 相手ターン終了で解除される
    assert(handleAction(s, "p2", { type: "endTurn" }) === null, "p2ターン終了")
    assert(!s.timedEffects.some((r) => r.until === "nextOpponentTurn"), "相手ターン終了で nextOpponentTurn 記録が消えた")
    const handAfterClear = s.players.p2.hand.length
    resolveAction(s, "p2", null, { type: "draw", count: 1 })
    assert(s.players.p2.hand.length === handAfterClear + 1, "解除後は通常どおりドローできる")
}

console.log("=== 2. F4: BSC28-032 動かない場面（【歌】0枚／戻らない） ===")
{
    const s = game("f4-no-song")
    putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [FLAM]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "【歌】0枚で召喚成功")
    assert(s.players.p2.field.spirits.length === 1, "【歌】0枚なので戻らない")
    assert(!s.timedEffects.some((r) => r.until === "nextOpponentTurn"), "戻せなかったのでドロー禁止は掛からない")
    const handBefore = s.players.p2.hand.length
    assert(handleAction(s, "p1", { type: "endTurn" }) === null, "p1ターン終了")
    assert(s.players.p2.hand.length === handBefore + 1, "相手は次のターンに通常どおり1枚ドローできる")
}

console.log("=== 3. F5: BSC28-041（selfToDeckBottom＋byAttackOnly）動く場面・Q12068・対話あり ===")
{
    // 3a: 非対話・Q12068（1回目のアタックは防ぐが、2回目のアタックではライフが減る）
    const s = game("f5-attack-q12068")
    s.phase = "attack"
    const atk1 = putSpirit(s, "p1", VANILLA, 1)
    const atk2 = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", LORIA, 1)
    const deckBefore = s.players.p2.deck.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "1体目アタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "1体目ライフ受け")
    assert(s.players.p2.life === 5, "ローリアをデッキの下に戻してライフが減らない")
    assert(s.players.p2.field.spirits.length === 0, "ローリアがフィールドから離れた")
    assert(s.players.p2.deck.length === deckBefore + 1 && s.players.p2.deck[s.players.p2.deck.length - 1] === LORIA, "ローリアがデッキの一番下に戻った")

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "2体目アタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "2体目ライフ受け")
    assert(s.players.p2.life === 4, "Q12068: それ以降のアタックではライフが減る")

    // 3b: 対話あり（使う／断る）
    const sYes = game("f5-interactive-yes", true)
    sYes.phase = "attack"
    const atkYes = putSpirit(sYes, "p1", VANILLA, 1)
    putSpirit(sYes, "p2", LORIA, 1)
    assert(handleAction(sYes, "p1", { type: "attack", instanceId: atkYes.instanceId }) === null, "対話アタック宣言")
    assert(takeLifeAndResolve(sYes, "p2") === null, "対話ライフ受けで選択待ち")
    assert(sYes.pendingChoice?.pid === "p2", "防御側（p2）に確認が出る")
    const optYes = "［シャイガール］ローリア・シープス：このスピリットをデッキの下に戻してライフを守る"
    assert(handleAction(sYes, "p2", { type: "resolveChoice", option: optYes }) === null, "戻す選択成功")
    assert(sYes.players.p2.life === 5 && sYes.players.p2.field.spirits.length === 0, "対話で戻してライフを守った")

    const sNo = game("f5-interactive-no", true)
    sNo.phase = "attack"
    const atkNo = putSpirit(sNo, "p1", VANILLA, 1)
    putSpirit(sNo, "p2", LORIA, 1)
    assert(handleAction(sNo, "p1", { type: "attack", instanceId: atkNo.instanceId }) === null, "対話アタック宣言2")
    assert(takeLifeAndResolve(sNo, "p2") === null, "対話ライフ受けで選択待ち2")
    assert(handleAction(sNo, "p2", { type: "resolveChoice", option: "破棄しない（ライフを減らす）" }) === null, "拒否選択成功")
    assert(sNo.players.p2.life === 4 && sNo.players.p2.field.spirits.length === 1, "断るとライフが減りローリアは場に残る")
}

console.log("=== 4. F5: BSC28-041 動かない場面（相手の効果によるライフ減少） ===")
{
    const s = game("f5-effect-not-guarded")
    s.phase = "attack"
    const src = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", LORIA, 1)
    resolveAction(s, "p1", src, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === 4, "byAttackOnly: 相手の効果によるライフ減少は防がない")
    assert(s.players.p2.field.spirits.length === 1, "ローリアは場に残る")
}

console.log("=== 5. F6: BSC28-055（noLifeDamage.forOpponent）動く場面・動かない場面 ===")
{
    // 5a: 動く場面（ソウルコアありでフラッシュ使用 → ブロック不可＋相手ライフ減らない＋相手1体疲労＋フィールドに置く）
    const s = game("f6-active")
    s.phase = "attack"
    const atk1 = putSpirit(s, "p1", VANILLA, 1)
    const atk2 = putSpirit(s, "p1", VANILLA, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [FLIGHT]
    s.players.p1.reserve = 2
    s.players.p1.soulCore = { zone: "reserve" }

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "atk1アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "防御側フラッシュパス")
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true }) === null, "ソウルコア込みでロマンティックフライト使用")
    assert(oppSp.isRested === true, "ソウルコア使用で相手スピリットが疲労した")
    assert(s.players.p1.field.magics.some((m) => m.cardId === FLIGHT), "フィールドに置かれた")
    assert(atk1.lifeDamageNegatedFor === "p2", "forOpponent: 相手プレイヤーのライフを減らせない印が付いた")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス2")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス3")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.players.p2.life === 5, "forOpponent: このバトルでは相手のライフが減らない")

    // 5b: 動かない場面（次の別スピリットのアタックでは相手のライフが減る）
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "atk2アタック宣言")
    assert(takeLifeAndResolve(s, "p2") === null, "atk2ライフ受け")
    assert(s.players.p2.life === 4, "別スピリットのアタックでは相手のライフが減る")

    // 5c: 動かない場面（ソウルコア無しで使えば相手スピリットは疲労しない）
    const sNoSoul = game("f6-no-soul")
    sNoSoul.phase = "attack"
    const atk3 = putSpirit(sNoSoul, "p1", VANILLA, 1)
    const oppSp3 = putSpirit(sNoSoul, "p2", VANILLA, 1)
    sNoSoul.players.p1.hand = [FLIGHT]
    sNoSoul.players.p1.reserve = 3
    sNoSoul.players.p1.soulCore = { zone: "life" }
    assert(handleAction(sNoSoul, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "atk3アタック宣言")
    assert(handleAction(sNoSoul, "p2", { type: "pass" }) === null, "パス1")
    assert(handleAction(sNoSoul, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: false }) === null, "ソウルコア無しで使用")
    assert(oppSp3.isRested === false, "ソウルコア無しなら相手スピリットは疲労しない")
}

console.log("=== 6. BSC28-015（constraint.turn: opponent）動く場面・動かない場面 ===")
{
    const s = game("frieda-turn")
    const oppSrc = putSpirit(s, "p1", VANILLA, 1)
    const frieda = putSpirit(s, "p2", FRIEDA, 1)
    // p1 のターン（p2 から見て相手のターン）→ 相手のスピリット効果を受けない
    resolveAction(s, "p1", oppSrc, { type: "destroy", count: 1 })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === frieda.instanceId), "相手のターン中は相手のスピリット効果を受けない")

    // p2 のターン（p2 から見て自分のターン）→ 相手のスピリット効果を受ける
    s.turnPlayer = "p2"
    resolveAction(s, "p1", oppSrc, { type: "destroy", count: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === frieda.instanceId), "自分のターン中は耐性が効かず破壊される")
}

console.log("=== 7. BSC28-015-e2：相手のターン、疲労状態の「制服」だけが相手のスピリット効果を受けない ===")
{
    const s = game("frieda-grant")
    const oppSrc = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p2", FRIEDA, 1)
    const restedUniform = putSpirit(s, "p2", "BSC28-024", 1) // ［学園制服］キャシー・レイム（系統：制服）
    restedUniform.isRested = true
    const standingUniform = putSpirit(s, "p2", "BSC28-014", 1) // ［学園制服］デリス・ペルティオ（系統：制服）
    resolveAction(s, "p1", oppSrc, { type: "destroy", count: 1 })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === standingUniform.instanceId), "回復状態の「制服」は耐性が無く破壊される")
    resolveAction(s, "p1", oppSrc, { type: "destroy", count: 1 })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === restedUniform.instanceId), "疲労状態の「制服」は相手のスピリット効果を受けない")
}

console.log("✅ part1709: すべて通過")
