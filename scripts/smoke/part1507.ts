// smoke パート1507（BSC20_24 u20：N8 通常バトルの相手離脱の誘発 onBattleOpponentLeft、BSC22-071・BSC22-072）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BOAR = "BSC22-071" // 爆進獣ブランボアー（緑・スピリット・コスト6・Lv1:1/5000, Lv2:4/9000）
const GAU = "BSC22-072" // ガウシルヴィア（緑・スピリット・コスト6・Lv1:1/2000, Lv2:3/4000, Lv3:5/7000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ・Lv1:1/1000）
const ULT = "SD19-008" // アルティメット・ゴラドン（赤・アルティメット・コスト4・Lv3:1/6000）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・マジック・フラッシュ：BP4000以下のスピリット1体破壊）
const POISON_SHOOT = "BS01-129" // ポイズンシュート（紫・マジック・フラッシュ：スピリット1体のコア1個をリザーブへ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BOAR).name === "爆進獣ブランボアー" && getCard(BOAR).type === "spirit", "BOARは爆進獣ブランボアー")
    assert(getCard(GAU).name === "ガウシルヴィア" && getCard(GAU).type === "spirit", "GAUはガウシルヴィア")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(ULT).name === "アルティメット・ゴラドン" && getCard(ULT).type === "ultimate", "ULTはアルティメット")
    assert(getCard(FLAME_DANCE).name === "フレイムダンス" && getCard(FLAME_DANCE).flash === true, "FLAME_DANCEはフラッシュ破壊")
    assert(getCard(POISON_SHOOT).name === "ポイズンシュート" && getCard(POISON_SHOOT).flash === true, "POISON_SHOOTはフラッシュコア除去")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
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

function putUlt(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. N8 動く: ソウルコア付きアタックでBP+5000、ブロックした相手スピリットをフラッシュ破壊で回復 ===")
{
    const s = game("u20-1")
    const boar = putSpirit(s, "p1", BOAR, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: boar.instanceId }
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(FLAME_DANCE)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId })
    assert(effectiveBp(s, "p1", boar) === 10000, "ソウルコア付きアタック時点でBP+5000（5000→10000）")
    assert(boar.isRested === true, "アタック直後は疲労状態")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.indexOf(FLAME_DANCE), targetInstanceId: opp.instanceId })
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== opp.instanceId), "相手ブロッカーが破壊された")
    assert(boar.isRested === false, "バトルしている相手スピリットが破壊されブランボアーが回復した")
}

console.log("=== 2. N8 動く: ブロックした相手スピリットをフラッシュ消滅で回復 ===")
{
    const s = game("u20-2")
    const boar = putSpirit(s, "p1", BOAR, 1)
    const opp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand.push(POISON_SHOOT)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId })
    assert(effectiveBp(s, "p1", boar) === 5000, "ソウルコア無しではBP+5000しない")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: opp.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: s.players.p1.hand.indexOf(POISON_SHOOT), targetInstanceId: opp.instanceId })
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== opp.instanceId), "相手ブロッカーが消滅した")
    assert(boar.isRested === false, "バトルしている相手スピリットが消滅しブランボアーが回復した")
}

console.log("=== 3. N8 動く: ブロック側で相手アタッカーをフラッシュ破壊して回復 ===")
{
    const s = game("u20-3")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const boar = putSpirit(s, "p2", BOAR, 1)
    s.players.p2.hand.push(FLAME_DANCE)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: boar.instanceId })
    assert(boar.isRested === true, "ブロック直後は疲労状態")
    handleAction(s, "p2", { type: "castMagic", handIndex: s.players.p2.hand.indexOf(FLAME_DANCE), targetInstanceId: atk.instanceId })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== atk.instanceId), "相手アタッカーが破壊された")
    assert(boar.isRested === false, "ブロック側でもバトル相手スピリット破壊でブランボアーが回復した")
}

console.log("=== 4. N8 動かない: バトル相手のアルティメットが破壊されても回復しない ===")
{
    const s = game("u20-4")
    const boar = putSpirit(s, "p1", BOAR, 1)
    const oppUlt = putUlt(s, "p2", ULT, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: boar.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId })
    destroySpirit(s, "p2", oppUlt.instanceId)
    assert(boar.isRested === true, "バトル相手がアルティメットなのでブランボアーは回復しない")
}

console.log("=== 5. N8 動かない: 相打ちで自身も破壊されたら回復しない ===")
{
    const s = game("u20-5")
    const boar1 = putSpirit(s, "p1", BOAR, 1) // BP5000
    const boar2 = putSpirit(s, "p2", BOAR, 1) // BP5000（同BPで相打ち）
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: boar1.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: boar2.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(s.players.p1.field.spirits.every((sp) => sp.instanceId !== boar1.instanceId), "相打ちで自身も破壊された")
    assert(s.players.p2.field.spirits.every((sp) => sp.instanceId !== boar2.instanceId), "相手も破壊された")
}

console.log("=== 6. BSC22-072 動く（対話あり）: アタック時に自身コア4個をリザーブへ→相手スピリット2体疲労 ===")
{
    const s = game("u20-6", true)
    const gau = putSpirit(s, "p1", GAU, 5)
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 1)
    const opp3 = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: gau.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "option", "置くコア数の選択待ちが立つ")
    handleAction(s, "p1", { type: "resolveChoice", option: "4" })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1体目の疲労対象を選ぶ")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2体目の疲労対象を選ぶ")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp2.instanceId })
    assert(gau.cores === 1, "自身のコアが5→1になった")
    assert(opp1.isRested === true && opp2.isRested === true && opp3.isRested === false, "相手スピリット2体が疲労し3体目は未疲労")
}

console.log("=== 7. BSC22-072 動かない: 1個だけ置いても疲労しない・相手アルティメットは選べない ===")
{
    const s = game("u20-7", true)
    const gau = putSpirit(s, "p1", GAU, 3)
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: gau.instanceId })
    handleAction(s, "p1", { type: "resolveChoice", option: "1" })
    assert(s.pendingChoice === null, "1個では疲労対象選択は出ない")
    assert(opp1.isRested === false, "1個では相手スピリットは疲労しない")

    const s2 = game("u20-7b", true)
    const gau2 = putSpirit(s2, "p1", GAU, 3)
    const oppUlt = putUlt(s2, "p2", ULT, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: gau2.instanceId })
    handleAction(s2, "p1", { type: "resolveChoice", option: "2" })
    assert(oppUlt.isRested === false, "相手アルティメットは疲労しない")
}

console.log("すべてのチェックに合格しました 🎉（part1507）")
