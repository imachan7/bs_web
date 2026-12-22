// smoke パート1391（BS32 u02：ソウルコアの置き先の受け渡し F3／自動支払いの paidWithSoulCore F4。issue #1191）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { activateBurstCard } from "../../server/src/logic/keywords/burst"
import { instanceSymbolColors } from "../../shared/rules"
import { unpayablePayReason } from "../../server/src/logic/actions/pay"
import type { EffectAction } from "../../server/src/type"

const MOUNTAIN = "BS32-062" // No.6 マウンテンシェイプ（赤・ネクサス・コスト4・Lv2コア2）
const LONGCAPE = "BS32-067" // No.42 ロングケープ（白・ネクサス・コスト4・Lv2コア2）
const TENKA = "BS32-072" // 天火烈刀斬（赤・マジック・コスト3・軽減赤赤）
const TSUNOBAZUKU = "BS32-003" // ツノバズク（赤・コスト3・Lv1コア1/BP3000・Lv2コア3/BP5000）
const BEAR = "BS32-006" // サンゾック・ベア（赤・コスト5・Lv1コア1/BP4000・Lv2コア3/BP6000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const HIGH_BP = "BS01-X01" // 龍皇ジークフリード（赤・コア3＝Lv2 BP6000）
const SYM2 = "BS18-050" // アウグスドス（青・コスト4・シンボル2つ）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MOUNTAIN).name === "No.6 マウンテンシェイプ" && getCard(MOUNTAIN).type === "nexus", "BS32-062はNo.6 マウンテンシェイプ（ネクサス）")
    assert(getCard(LONGCAPE).name === "No.42 ロングケープ" && getCard(LONGCAPE).type === "nexus", "BS32-067はNo.42 ロングケープ（ネクサス）")
    assert(getCard(TENKA).name === "天火烈刀斬" && getCard(TENKA).type === "magic" && getCard(TENKA).cost === 3, "BS32-072はコスト3の天火烈刀斬")
    assert(getCard(TSUNOBAZUKU).levels[0]!.bp === 3000 && getCard(TSUNOBAZUKU).levels[1]!.bp === 5000, "BS32-003はLv1 BP3000・Lv2 BP5000")
    assert(getCard(BEAR).levels[0]!.bp === 4000, "BS32-006はLv1 BP4000")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002はコスト1のバニラ")
    assert(getCard(SYM2).symbol.length === 2, "BS18-050はシンボル2つ")
    assert(getCard(ULTIMATE).type === "ultimate", "BS24-058はアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    enableSoulCore(s, { zone: "reserve" })
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function soulOn(s: GameState, pid: PlayerId, instanceId: string): boolean {
    const soul = s.players[pid].soulCore
    return soul?.zone === "instance" && soul.instanceId === instanceId
}

function setSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
    refreshLevelAsOverrides(s)
}

// 相手のアタックステップで相手がアタックする（フラッシュ・誘発の入口）
function opponentAttacks(s: GameState, attackerId: string): void {
    s.phase = "attack"
    s.turnPlayer = "p2"
    const err = handleAction(s, "p2", { type: "attack", instanceId: attackerId })
    assert(err === null, `相手のアタック宣言が通る（実際: ${err}）`)
}

console.log("=== 1. BS32-062-2 動く：置いた先の上がったBP以下を破壊する ===")
{
    const s = game("u02-062-ok")
    const nexus = putNexus(s, "p1", MOUNTAIN, 2) // Lv2
    setSoulCoreOn(s, "p1", nexus)
    const dest = putSpirit(s, "p1", BEAR, 2) // Lv1 BP4000。ソウルコアを置くとコア3でLv2 BP6000
    const enemy = putSpirit(s, "p2", HIGH_BP, 2) // Lv2 BP6000（置く前のBP4000より上、置いた後のBP6000以下）
    assert(effectiveBp(s, "p1", dest) === 4000 && effectiveBp(s, "p2", enemy) === 6000, "置く前は置き先BP4000・相手BP6000")
    opponentAttacks(s, enemy.instanceId)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "BS32-062-e2" })
    assert(err === null, `062-2を起動できる（実際: ${err}）`)
    assert(soulOn(s, "p1", dest.instanceId), "ソウルコアは置き先のスピリットへ移った")
    assert(currentLevel(dest).level === 2, "置き先はLv2になった")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "置いた後のBP以下の相手スピリットが破壊された")
}

console.log("=== 2. BS32-062-2 動かない：置いた後のBP以下がいない／判定で盤面が変わらない ===")
{
    const s = game("u02-062-no-target")
    const nexus = putNexus(s, "p1", MOUNTAIN, 2)
    setSoulCoreOn(s, "p1", nexus)
    const dest = putSpirit(s, "p1", BEAR, 2) // 置いてもBP6000
    const enemy = putSpirit(s, "p2", HIGH_BP, 5) // Lv3 BP10000
    const pay = (getCard(MOUNTAIN).effects.find((e) => e.id === "BS32-062-e2") as { action: EffectAction }).action as Extract<EffectAction, { type: "pay" }>
    const before = {
        soul: JSON.stringify(s.players.p1.soulCore),
        nexusCores: nexus.cores,
        destCores: dest.cores,
        destLevel: currentLevel(dest).level,
        destBp: effectiveBp(s, "p1", dest),
        destLevelAs: JSON.stringify(dest.levelAsContinuous ?? null),
        reserve: s.players.p1.reserve,
    }
    const reason = unpayablePayReason(s, "p1", pay, getCard(MOUNTAIN), nexus)
    assert(reason === "破壊する相手のスピリットがいない", `成立しない理由は破壊対象なし（実際: ${reason}）`)
    // 仮に移して判定した後も、ソウルコアの場所・コア数・レベル・BP・上書きが判定前と同じ
    assert(JSON.stringify(s.players.p1.soulCore) === before.soul, "判定後もソウルコアはネクサスの上")
    assert(nexus.cores === before.nexusCores && dest.cores === before.destCores, "判定後もコア数は同じ")
    assert(currentLevel(dest).level === before.destLevel && effectiveBp(s, "p1", dest) === before.destBp, "判定後も置き先のレベル・BPは同じ")
    assert(JSON.stringify(dest.levelAsContinuous ?? null) === before.destLevelAs, "判定後もレベル上書きの写しは同じ")
    assert(s.players.p1.reserve === before.reserve, "判定後もリザーブは同じ")
    opponentAttacks(s, enemy.instanceId)
    const err = handleAction(s, "p1", { type: "activateAbility", instanceId: nexus.instanceId, effectId: "BS32-062-e2" })
    assert(err !== null || soulOn(s, "p1", nexus.instanceId), "対象がいなければソウルコアは移らない")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === enemy.instanceId), "相手スピリットは残る")
}

console.log("=== 3. BS32-062-2 動かない：ソウルコアがネクサスにない／置き先のスピリットがいない ===")
{
    const s1 = game("u02-062-no-soul")
    const nexus1 = putNexus(s1, "p1", MOUNTAIN, 2) // ソウルコアはリザーブ
    putSpirit(s1, "p1", BEAR, 2)
    const enemy1 = putSpirit(s1, "p2", BEAR, 1)
    opponentAttacks(s1, enemy1.instanceId)
    const err1 = handleAction(s1, "p1", { type: "activateAbility", instanceId: nexus1.instanceId, effectId: "BS32-062-e2" })
    assert(err1 !== null || s1.players.p1.soulCore?.zone === "reserve", "ソウルコアがネクサスになければ移らない")
    assert(s1.players.p2.field.spirits.some((x) => x.instanceId === enemy1.instanceId), "相手スピリットは破壊されない（ソウルコアなし）")

    const s2 = game("u02-062-no-dest")
    const nexus2 = putNexus(s2, "p1", MOUNTAIN, 2)
    setSoulCoreOn(s2, "p1", nexus2)
    const enemy2 = putSpirit(s2, "p2", BEAR, 1)
    opponentAttacks(s2, enemy2.instanceId)
    const err2 = handleAction(s2, "p1", { type: "activateAbility", instanceId: nexus2.instanceId, effectId: "BS32-062-e2" })
    assert(err2 !== null || soulOn(s2, "p1", nexus2.instanceId), "置き先の自分のスピリットがいなければ移らない")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === enemy2.instanceId), "相手スピリットは破壊されない（置き先なし）")
}

console.log("=== 4. BS32-067-2 動く：置いた先のスピリットだけが回復する ===")
{
    const s = game("u02-067-ok")
    const nexus = putNexus(s, "p1", LONGCAPE, 2) // Lv2
    setSoulCoreOn(s, "p1", nexus)
    const dest = putSpirit(s, "p1", VANILLA, 1)
    dest.isRested = true
    const other = putSpirit(s, "p1", VANILLA, 1)
    other.isRested = true
    const attacker = putSpirit(s, "p2", VANILLA, 1)
    opponentAttacks(s, attacker.instanceId)
    assert(soulOn(s, "p1", dest.instanceId), "ソウルコアは置き先へ移った")
    assert(!dest.isRested, "置いた先のスピリットが回復した")
    assert(other.isRested === true, "置いていない自分のスピリットは回復しない")
}

console.log("=== 4b. BS32-067-2 動く（対話）：置き先を選ぶと選んだ先だけが回復する ===")
{
    const s = game("u02-067-choice", true)
    const nexus = putNexus(s, "p1", LONGCAPE, 2)
    setSoulCoreOn(s, "p1", nexus)
    const first = putSpirit(s, "p1", VANILLA, 1)
    first.isRested = true
    const second = putSpirit(s, "p1", VANILLA, 1)
    second.isRested = true
    const attacker = putSpirit(s, "p2", VANILLA, 1)
    opponentAttacks(s, attacker.instanceId)
    // 発動確認を受け、置き先の選択では2体目を選ぶ
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            assert(pc.candidates.includes(first.instanceId) && pc.candidates.includes(second.instanceId), "置き先の候補に自分のスピリット2体が出る")
            handleAction(s, "p1", { type: "resolveChoice", instanceId: second.instanceId })
        } else {
            const yes = pc.options?.find((o) => /はい|する/.test(o) && !/しない/.test(o))
            handleAction(s, "p1", { type: "resolveChoice", option: yes ?? pc.options?.[0] ?? "" })
        }
    }
    assert(soulOn(s, "p1", second.instanceId), "ソウルコアは選んだ2体目へ移った")
    assert(!second.isRested && first.isRested, "選んだ2体目だけが回復した")
}

console.log("=== 5. BS32-067-2 動かない：相手アルティメットのアタックでは発揮しない／断ると移らない ===")
{
    const s1 = game("u02-067-ultimate")
    const nexus1 = putNexus(s1, "p1", LONGCAPE, 2)
    setSoulCoreOn(s1, "p1", nexus1)
    const dest1 = putSpirit(s1, "p1", VANILLA, 1)
    dest1.isRested = true
    const ult = putUltimate(s1, "p2", ULTIMATE, 1)
    opponentAttacks(s1, ult.instanceId)
    assert(soulOn(s1, "p1", nexus1.instanceId), "相手アルティメットのアタックではソウルコアは移らない")
    assert(dest1.isRested === true, "自分のスピリットは回復しない（アルティメット）")

    const s2 = game("u02-067-decline", true)
    const nexus2 = putNexus(s2, "p1", LONGCAPE, 2)
    setSoulCoreOn(s2, "p1", nexus2)
    const dest2 = putSpirit(s2, "p1", VANILLA, 1)
    dest2.isRested = true
    const attacker2 = putSpirit(s2, "p2", VANILLA, 1)
    opponentAttacks(s2, attacker2.instanceId)
    // 確認が出たらすべて断る
    for (let i = 0; i < 4 && s2.pendingChoice; i++) {
        handleAction(s2, "p1", { type: "resolveChoice" })
    }
    assert(soulOn(s2, "p1", nexus2.instanceId), "断ったらソウルコアは移らない")
    assert(dest2.isRested === true, "断ったら回復しない")
}

console.log("=== 6. BS32-072-2 動く：thenPay の自動支払いでソウルコアを使うと両方破壊する ===")
{
    const s = game("u02-072-soul")
    putSpirit(s, "p1", VANILLA, 1) // 赤シンボル1つで軽減し、支払いは2コスト
    s.players.p1.reserve = 2 // 通常1＋ソウルコア1。フィールドのコアは維持コアだけなのでソウルコアを使う
    placeBurst(s, "p1", TENKA)
    const attacker = putSpirit(s, "p2", VANILLA, 1)
    const enemyNexus = putNexus(s, "p2", MOUNTAIN, 0)
    const sym2 = putSpirit(s, "p2", SYM2, 1)
    opponentAttacks(s, attacker.instanceId)
    assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === enemyNexus.instanceId), "相手のネクサスが破壊された")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === sym2.instanceId), "シンボル2つの相手スピリットも破壊された（自動支払いのソウルコア）")
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアは支払いでトラッシュへ")
}

console.log("=== 7. BS32-072-2 動かない：通常コアだけの支払いではネクサスだけ破壊する ===")
{
    const s = game("u02-072-normal")
    putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.reserve = 3 // 通常2＋ソウルコア1。2コストは通常コアで払える
    placeBurst(s, "p1", TENKA)
    const attacker = putSpirit(s, "p2", VANILLA, 1)
    const enemyNexus = putNexus(s, "p2", MOUNTAIN, 0)
    const sym2 = putSpirit(s, "p2", SYM2, 1)
    opponentAttacks(s, attacker.instanceId)
    assert(!s.players.p2.field.nexuses.some((x) => x.instanceId === enemyNexus.instanceId), "相手のネクサスが破壊された（通常支払い）")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === sym2.instanceId), "シンボル2つの相手スピリットは残る（通常支払い）")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに残る")
}

console.log("=== 8. BS32-072-1：起導で発動したときだけ、自分のスピリットすべてに赤シンボルを足す ===")
for (const via of ["kido", undefined] as const) {
    const s = game(`case8-${via}`)
    s.players.p1.reserve = 0
    const a = putSpirit(s, "p1", VANILLA)
    const b = putSpirit(s, "p1", VANILLA)
    const enemy = putSpirit(s, "p2", VANILLA)
    activateBurstCard(s, "p1", TENKA, "set", true, false, via)
    const late = putSpirit(s, "p1", VANILLA)
    const red = (inst: typeof a) => instanceSymbolColors(inst).filter((c) => c === "red").length
    const want = via === "kido" ? 2 : 1
    assert(s.players.p1.hand.length === 1, "1枚ドローする")
    assert(red(a) === want && red(b) === want, `自分のスピリット2体とも赤${want}つ（${via ?? "通常"}）`)
    assert(red(late) === want, `後から出たスピリットも同じ（${via ?? "通常"}）`)
    assert(red(enemy) === 1, "相手のスピリットは変わらない")
}

console.log("=== 9. BS32-009-3：ソウルコアが載っている間だけ、自分のアタック時の破壊の上限が+10000される ===")
for (const soul of [true, false]) {
    const s = game(`case9-${soul}`)
    assert(getCard("BS32-009").name === "業炎獣将グレンベルス" && getCard("BS01-X01").name === "龍皇ジークフリード", "009・BS01-X01の確認")
    s.turnPlayer = "p1"
    s.phase = "attack"
    const lv2 = getCard("BS32-009").levels.find((l) => l.level === 2)!.cores
    const me = putSpirit(s, "p1", "BS32-009", lv2)
    if (soul) s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    refreshLevelAsOverrides(s)
    const big = putSpirit(s, "p2", HIGH_BP, 3)
    assert(currentLevel(me).level === 2 && effectiveBp(s, "p2", big) === 6000, "Lv2で、相手はBP6000")
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, "アタックする")
    assert(s.players.p2.field.spirits.length === (soul ? 0 : 1), soul ? "上限15000なのでBP6000を破壊する" : "上限5000なので破壊できない")
}

console.log("すべてのチェックに合格しました 🎉（part1391）")
