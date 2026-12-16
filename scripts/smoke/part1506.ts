// smoke パート1506（BSC20_24 u15：N6 バトル解決の逆転・F22-A IfCond.ownTurn・F22-B removeCores.recordMovedTargets）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SMOG = "BSC22-044" // 牛霊スモゥグ（紫・スピリット・コスト5・Lv1:1c/3000 Lv2:3c/4000 Lv3:6c/7000）
const SHEIRON = "BSC22-046" // 幻龍シェイロン（紫・スピリット・コスト6）
const NAJA = "BSC22-047" // 魔女ナージャ（紫・スピリット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const TYRANNO = "BS01-003" // テラノセイバー（赤・スピリット・Lv1:1c/4000 Lv2:3c/6000）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス）
const ULT_6000 = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3:1c/6000）
const ULT_7000 = "BS24-071" // アルティメット・コリスタル（黄・アルティメット・Lv3:1c/7000）
const ARMOR_PURPLE = "BS25-033" // 運命姫神ヴェルザンディ（白・スピリット・Lv3:3c/6000・超装甲：赤/紫）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SMOG).name === "牛霊スモゥグ" && getCard(SMOG).type === "spirit", "SMOGは牛霊スモゥグ")
    assert(getCard(SHEIRON).name === "幻龍シェイロン" && getCard(SHEIRON).type === "spirit", "SHEIRONは幻龍シェイロン")
    assert(getCard(NAJA).name === "魔女ナージャ" && getCard(NAJA).type === "spirit", "NAJAは魔女ナージャ")
    assert(getCard(TYRANNO).name === "テラノセイバー" && getCard(TYRANNO).levels[0]!.bp === 4000 && getCard(TYRANNO).levels[1]!.bp === 6000, "TYRANNOは4000/6000")
    assert(getCard(ULT_6000).name === "アルティメット・ドラグサウルス" && getCard(ULT_6000).type === "ultimate" && getCard(ULT_6000).levels[0]!.bp === 6000, "ULT_6000はBP6000アルティメット")
    assert(getCard(ULT_7000).name === "アルティメット・コリスタル" && getCard(ULT_7000).type === "ultimate" && getCard(ULT_7000).levels[0]!.bp === 7000, "ULT_7000はBP7000アルティメット")
    assert(getCard(ARMOR_PURPLE).name === "運命姫神ヴェルザンディ" && getCard(ARMOR_PURPLE).levels[2]!.bp === 6000, "ARMOR_PURPLEは超装甲：紫 BP6000")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 2): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function passFlash(s: GameState): void {
    handleAction(s, s.priorityPlayer, { type: "pass" })
    handleAction(s, s.priorityPlayer, { type: "pass" })
}

function runBlockedBattle(
    s: GameState,
    attackerId: string,
    blockerId: string,
    onFlash1?: () => void,
    onFlash2?: () => void,
): void {
    const atk = s.turnPlayer
    const def = atk === "p1" ? "p2" : "p1"
    handleAction(s, atk, { type: "attack", instanceId: attackerId })
    if (onFlash1) onFlash1()
    passFlash(s)
    handleAction(s, def, { type: "block", instanceId: blockerId })
    if (onFlash2) onFlash2()
    passFlash(s)
}

console.log("=== 1. N6: BSC22-044 牛霊スモゥグ（ソウルコア有・Lv2アタックで高BP相手スピリット破壊） ===")
{
    const s = game("n6-high-spirit")
    const smog = putSpirit(s, "p1", SMOG, 3) // Lv2 BP4000
    s.players.p1.soulCore = { zone: "instance", instanceId: smog.instanceId }
    const blocker = putSpirit(s, "p2", TYRANNO, 3) // Lv2 BP6000
    runBlockedBattle(s, smog.instanceId, blocker.instanceId)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === smog.instanceId), "低BPの牛霊スモゥグが生存する")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "高BPの相手スピリットが破壊される")
}

console.log("=== 2. N6: BSC22-044 超装甲：紫の高BPスピリットにも逆転が効く（Q11739） ===")
{
    const s = game("n6-super-armor")
    const smog = putSpirit(s, "p1", SMOG, 3) // Lv2 BP4000
    s.players.p1.soulCore = { zone: "instance", instanceId: smog.instanceId }
    const blocker = putSpirit(s, "p2", ARMOR_PURPLE, 3) // Lv3 BP6000 超装甲：赤/紫
    runBlockedBattle(s, smog.instanceId, blocker.instanceId)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === smog.instanceId), "牛霊スモゥグが生存する")
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === blocker.instanceId), "超装甲：紫の高BPスピリットが破壊される")
}

console.log("=== 3. N6: BSC22-044 同BPスピリットは両方破壊 ===")
{
    const s = game("n6-same-bp-spirit")
    const smog = putSpirit(s, "p1", SMOG, 3) // Lv2 BP4000
    s.players.p1.soulCore = { zone: "instance", instanceId: smog.instanceId }
    const blocker = putSpirit(s, "p2", VANILLA, 3) // ロクケラトプス Lv2 BP4000（バニラ）
    runBlockedBattle(s, smog.instanceId, blocker.instanceId)
    assert(s.players.p1.field.spirits.length === 0 && s.players.p2.field.spirits.length === 0, "同BPスピリットは相打ちで両方破壊される")
}

console.log("=== 4. N6: BSC22-044 高BP相手アルティメットはどちらも破壊されない（Q11740） ===")
{
    const s = game("n6-high-ult")
    const smog = putSpirit(s, "p1", SMOG, 3) // Lv2 BP4000
    s.players.p1.soulCore = { zone: "instance", instanceId: smog.instanceId }
    const ult = putUltimate(s, "p2", ULT_6000, 1) // Lv3 BP6000
    runBlockedBattle(s, smog.instanceId, ult.instanceId)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === smog.instanceId), "低BPの牛霊スモゥグは破壊されない")
    assert(s.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId), "高BPの相手アルティメットも破壊されない")
}

console.log("=== 5. N6: BSC22-044 低BP・同BP相手アルティメットはこのスピリットだけ破壊（Q11741） ===")
{
    const s1 = game("n6-low-ult")
    const smog1 = putSpirit(s1, "p1", SMOG, 6) // Lv3 BP7000
    s1.players.p1.soulCore = { zone: "instance", instanceId: smog1.instanceId }
    const ult1 = putUltimate(s1, "p2", ULT_6000, 1) // Lv3 BP6000
    runBlockedBattle(s1, smog1.instanceId, ult1.instanceId)
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === smog1.instanceId), "BPが高い牛霊スモゥグが破壊される")
    assert(s1.players.p2.field.ultimates.some((x) => x.instanceId === ult1.instanceId), "低BPの相手アルティメットは破壊されない")

    const s2 = game("n6-same-ult")
    const smog2 = putSpirit(s2, "p1", SMOG, 6) // Lv3 BP7000
    s2.players.p1.soulCore = { zone: "instance", instanceId: smog2.instanceId }
    const ult2 = putUltimate(s2, "p2", ULT_7000, 1) // Lv3 BP7000
    runBlockedBattle(s2, smog2.instanceId, ult2.instanceId)
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === smog2.instanceId), "同BPの牛霊スモゥグが破壊される")
    assert(s2.players.p2.field.ultimates.some((x) => x.instanceId === ult2.instanceId), "同BPの相手アルティメットは破壊されない")
}

console.log("=== 6. N6: BSC22-044 フラッシュ中のソウルコア増減にBP比べ時点で追従 ===")
{
    // 宣言時はソウルコア無し→フラッシュで載せると逆転
    const s1 = game("n6-flash-add")
    const smog1 = putSpirit(s1, "p1", SMOG, 3)
    s1.players.p1.soulCore = { zone: "reserve" }
    const blocker1 = putSpirit(s1, "p2", TYRANNO, 3)
    runBlockedBattle(s1, smog1.instanceId, blocker1.instanceId, () => {
        s1.players.p1.soulCore = { zone: "instance", instanceId: smog1.instanceId }
    })
    assert(s1.players.p1.field.spirits.some((x) => x.instanceId === smog1.instanceId), "宣言後にソウルコアを載せると逆転して生存")
    assert(!s1.players.p2.field.spirits.some((x) => x.instanceId === blocker1.instanceId), "高BP相手スピリットが破壊される")

    // 宣言時はソウルコア有り→フラッシュで外れると通常の比べ方に戻る
    const s2 = game("n6-flash-remove")
    const smog2 = putSpirit(s2, "p1", SMOG, 3)
    s2.players.p1.soulCore = { zone: "instance", instanceId: smog2.instanceId }
    const blocker2 = putSpirit(s2, "p2", TYRANNO, 3)
    runBlockedBattle(s2, smog2.instanceId, blocker2.instanceId, undefined, () => {
        s2.players.p1.soulCore = { zone: "reserve" }
    })
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === smog2.instanceId), "宣言後にソウルコアが外れると通常どおり低BPの自身が破壊")
    assert(s2.players.p2.field.spirits.some((x) => x.instanceId === blocker2.instanceId), "高BP相手スピリットが生存")
}

console.log("=== 7. N6: BSC22-044 動かない場面（ソウルコア無し・Lv1・ブロック時） ===")
{
    // ソウルコア無し
    const s1 = game("n6-no-sc")
    const smog1 = putSpirit(s1, "p1", SMOG, 3)
    s1.players.p1.soulCore = { zone: "reserve" }
    const blocker1 = putSpirit(s1, "p2", TYRANNO, 3)
    runBlockedBattle(s1, smog1.instanceId, blocker1.instanceId)
    assert(!s1.players.p1.field.spirits.some((x) => x.instanceId === smog1.instanceId), "ソウルコア無しでは逆転せず自身が破壊")

    // Lv1
    const s2 = game("n6-lv1")
    const smog2 = putSpirit(s2, "p1", SMOG, 1) // Lv1 BP3000
    s2.players.p1.soulCore = { zone: "instance", instanceId: smog2.instanceId }
    const blocker2 = putSpirit(s2, "p2", TYRANNO, 3)
    runBlockedBattle(s2, smog2.instanceId, blocker2.instanceId)
    assert(!s2.players.p1.field.spirits.some((x) => x.instanceId === smog2.instanceId), "Lv1では逆転せず自身が破壊")

    // ブロック時
    const s3 = game("n6-blocking")
    s3.turnPlayer = "p2"
    const attacker = putSpirit(s3, "p2", TYRANNO, 3) // BP6000
    const smog3 = putSpirit(s3, "p1", SMOG, 3) // Lv2 BP4000
    s3.players.p1.soulCore = { zone: "instance", instanceId: smog3.instanceId }
    runBlockedBattle(s3, attacker.instanceId, smog3.instanceId)
    assert(!s3.players.p1.field.spirits.some((x) => x.instanceId === smog3.instanceId), "ブロック時は逆転せず低BPの牛霊スモゥグが破壊")
    assert(s3.players.p2.field.spirits.some((x) => x.instanceId === attacker.instanceId), "相手アタッカーが生存")
}

console.log("=== 8. F22-A: BSC22-046 幻龍シェイロン（自ターン＋自トラッシュSC有→相手トラッシュ、対話ありSC選択含む） ===")
{
    const s = game("f22a-trash-interactive", true)
    s.turnPlayer = "p1"
    s.players.p1.soulCore = { zone: "trash" }
    const oppSp = putSpirit(s, "p2", TYRANNO, 3)
    s.players.p2.soulCore = { zone: "instance", instanceId: oppSp.instanceId }
    const oppUlt = putUltimate(s, "p2", ULT_6000, 3)
    const oppNx = putNexus(s, "p2", NEXUS, 2)
    const sheiron = putSpirit(s, "p1", SHEIRON, 1)
    const trashBefore = s.players.p2.trashCores
    const reserveBefore = s.players.p2.reserve
    fireSummonTrigger(s, "p1", sheiron)
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "ソウルコアを含めるか相手に聞く")
    handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice!.options![0]! })
    assert(oppSp.cores === 1 && oppUlt.cores === 1, "相手スピリット・アルティメットのコアが1個になる")
    assert(oppNx.cores === 2, "相手ネクサスのコアは減らない")
    assert(s.players.p2.trashCores === trashBefore + 4 && s.players.p2.reserve === reserveBefore, "余り4個が相手トラッシュへ行く")
}

console.log("=== 9. F22-A: BSC22-046 動かない場面（相手ターン召喚・自トラッシュSC無し→相手リザーブ） ===")
{
    // 相手ターン召喚（自トラッシュにSCがあってもリザーブ）
    const s1 = game("f22a-opp-turn")
    s1.turnPlayer = "p2"
    s1.players.p1.soulCore = { zone: "trash" }
    const oppSp1 = putSpirit(s1, "p2", TYRANNO, 3)
    const sheiron1 = putSpirit(s1, "p1", SHEIRON, 1)
    const res1 = s1.players.p2.reserve
    const tr1 = s1.players.p2.trashCores
    fireSummonTrigger(s1, "p1", sheiron1)
    assert(oppSp1.cores === 1 && s1.players.p2.reserve === res1 + 2 && s1.players.p2.trashCores === tr1, "相手ターン召喚では相手リザーブへ行く")

    // 自ターンだが自トラッシュにSC無し
    const s2 = game("f22a-no-sc-trash")
    s2.turnPlayer = "p1"
    s2.players.p1.soulCore = { zone: "reserve" }
    const oppSp2 = putSpirit(s2, "p2", TYRANNO, 3)
    const sheiron2 = putSpirit(s2, "p1", SHEIRON, 1)
    const res2 = s2.players.p2.reserve
    const tr2 = s2.players.p2.trashCores
    fireSummonTrigger(s2, "p1", sheiron2)
    assert(oppSp2.cores === 1 && s2.players.p2.reserve === res2 + 2 && s2.players.p2.trashCores === tr2, "トラッシュにSCが無ければ相手リザーブへ行く")
}

console.log("=== 10. F22-B: BSC22-047 魔女ナージャ（アタック時・対話再開でスピリット＋アルティメット除去→両方疲労） ===")
{
    const s = game("f22b-attack-interactive", true)
    const naja = putSpirit(s, "p1", NAJA, 1)
    const oppSp = putSpirit(s, "p2", TYRANNO, 3)
    const oppSpUntouched = putSpirit(s, "p2", TYRANNO, 3)
    const oppUlt = putUltimate(s, "p2", ULT_6000, 3)
    const oppNx = putNexus(s, "p2", NEXUS, 2)
    handleAction(s, "p1", { type: "attack", instanceId: naja.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "1個目の取り元を対話で選ぶ")
    assert(!s.pendingChoice!.candidates.includes(oppNx.instanceId), "ネクサスは候補に出ない")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId })
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "2個目の取り元を対話で選ぶ")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppUlt.instanceId })
    assert(s.pendingChoice === null, "選択完了で再開して解決し終える")
    assert(oppSp.cores === 2 && oppSp.isRested, "コアが移動した相手スピリットが疲労する")
    assert(oppUlt.cores === 2 && oppUlt.isRested, "コアが移動した相手アルティメットが疲労する")
    assert(oppSpUntouched.cores === 3 && !oppSpUntouched.isRested, "コアが移動していない相手スピリットは疲労しない")
    assert(oppNx.cores === 2 && !oppNx.isRested, "ネクサスは対象外")
}

console.log("=== 11. F22-B: BSC22-047 ブロック時にも発動・動かない場面（超装甲・0個消滅は疲労しない Q11744） ===")
{
    // ブロック時（対話ありで回復状態の相手スピリットから除去して疲労させる）
    const s1 = game("f22b-block", true)
    s1.turnPlayer = "p2"
    const atk1 = putSpirit(s1, "p2", TYRANNO, 3)
    const oppOther = putSpirit(s1, "p2", TYRANNO, 3)
    const naja1 = putSpirit(s1, "p1", NAJA, 1)
    handleAction(s1, "p2", { type: "attack", instanceId: atk1.instanceId })
    passFlash(s1)
    handleAction(s1, "p1", { type: "block", instanceId: naja1.instanceId })
    assert(s1.pendingChoice !== null && s1.pendingChoice.kind === "target", "ブロック時の1個目を選択")
    handleAction(s1, "p1", { type: "resolveChoice", instanceId: oppOther.instanceId })
    assert(s1.pendingChoice !== null && s1.pendingChoice.kind === "target", "ブロック時の2個目を選択")
    handleAction(s1, "p1", { type: "resolveChoice", instanceId: oppOther.instanceId })
    assert(oppOther.cores === 1 && oppOther.isRested, "ブロック時でもコアが移動した相手スピリットが疲労する")

    // 超装甲：紫持ちは除去できず疲労しない
    const s2 = game("f22b-armor")
    const naja2 = putSpirit(s2, "p1", NAJA, 1)
    const armored = putSpirit(s2, "p2", ARMOR_PURPLE, 3)
    handleAction(s2, "p1", { type: "attack", instanceId: naja2.instanceId })
    assert(armored.cores === 3 && !armored.isRested, "超装甲：紫でコア除去を防いだ個体は疲労しない")

    // コア1個→0個で消滅した個体は疲労せず消滅する（Q11744）
    const s3 = game("f22b-vanish")
    const naja3 = putSpirit(s3, "p1", NAJA, 1)
    const oneCore = putSpirit(s3, "p2", TYRANNO, 1)
    handleAction(s3, "p1", { type: "attack", instanceId: naja3.instanceId })
    assert(!s3.players.p2.field.spirits.some((x) => x.instanceId === oneCore.instanceId), "コア0個になった相手スピリットは消滅する")
    assert(s3.players.p2.trashCards.includes(TYRANNO), "消滅した相手スピリットはトラッシュにある")
}

console.log("すべてのチェックに合格しました 🎉（part1506）")
