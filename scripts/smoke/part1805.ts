// smoke パート1805（BS39 u13：BS39-075・BS39-RV036・BS39-RVX06・BS39-XX03／F22・F23）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonDenial } from "../../server/src/logic/summonGate"

const CHEERING = "BS39-075" // チアリングサポート（黄マジック・コスト5）
const HO_RV = "BS39-RV036" // 未完成の古代戦艦：帆（青ネクサス・コスト3）
const LIBRA_RV = "BS39-RVX06" // 天秤造神リブラ・ゴレム（青スピリット・コスト8・神皇）
const DESPIAZ = "BS39-XX03" // 邪神皇デスピアズ（全色アルティメット・コスト6）

const VANILLA0 = "BS01-001" // ゴラドン（赤スピリット・コスト0・バニラ）
const VANILLA1 = "BS01-002" // ロクケラトプス（赤スピリット・コスト1・バニラ）
const COST2_SP = "BS01-003" // テラノセイバー（赤スピリット・コスト2）
const COST4_SP = "BS01-012" // トライソードン（赤スピリット・コスト4）
const HAND_IMMUNE_SP = "BS39-002" // 手札耐性（handImmuneForPid includeNexus:true）持ち赤スピリット（効果あり）
const ULT_COST3 = "BS24-065" // アルティメット・ジガワスプ（緑アルティメット・コスト3）
const ULT_COST4 = "BS24-058" // アルティメット・ドラグサウルス（赤アルティメット・コスト4）
const ULT_RED6 = "BS25-052" // アルティメット・ジークヴルム（赤アルティメット・コスト6・召喚時効果なし）
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤マジック）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(CHEERING).name === "チアリングサポート" && getCard(CHEERING).type === "magic", "BS39-075確認")
    assert(getCard(HO_RV).name === "未完成の古代戦艦：帆" && getCard(HO_RV).type === "nexus", "BS39-RV036確認")
    assert(getCard(LIBRA_RV).name === "天秤造神リブラ・ゴレム" && getCard(LIBRA_RV).type === "spirit", "BS39-RVX06確認")
    assert(getCard(DESPIAZ).name === "邪神皇デスピアズ" && getCard(DESPIAZ).type === "ultimate", "BS39-XX03確認")
    assert(getCard(VANILLA0).effects.length === 0 && getCard(VANILLA1).effects.length === 0, "バニラ確認")
    assert(getCard(COST2_SP).cost === 2 && getCard(COST4_SP).cost === 4, "スピリットコスト確認")
    assert(getCard(ULT_COST3).type === "ultimate" && getCard(ULT_COST3).cost === 3, "コスト3アルティメット確認")
    assert(getCard(ULT_COST4).type === "ultimate" && getCard(ULT_COST4).cost === 4, "コスト4アルティメット確認")
    assert(getCard(HAND_IMMUNE_SP).effects.length > 0, "BS39-002効果あり確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA0)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA0)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BS39-075 チアリングサポート（3体以上回復で1ドロー／2体回復ではドローしない） ===")
{
    const s = game("075-draw")
    const s1 = putSpirit(s, "p1", COST2_SP, 1, true)
    const s2 = putSpirit(s, "p1", COST2_SP, 1, true)
    const s3 = putSpirit(s, "p1", COST2_SP, 1, true)
    const other = putSpirit(s, "p1", COST4_SP, 1, true)
    s.players.p1.hand = [CHEERING]
    const handBefore = s.players.p1.hand.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, "チアリングサポートを使用できた")
    assert(!s1.isRested && !s2.isRested && !s3.isRested, "コスト2の3体すべてが回復した")
    assert(other.isRested, "コスト4のスピリットは回復しない")
    assert(s.players.p1.hand.length === handBefore, "1枚使用して1枚ドローし手札枚数が元に戻る")
}
{
    const s = game("075-no-draw")
    const s1 = putSpirit(s, "p1", COST2_SP, 1, true)
    const s2 = putSpirit(s, "p1", COST2_SP, 1, true)
    const alreadyRefreshed = putSpirit(s, "p1", COST2_SP, 1, false)
    s.players.p1.hand = [CHEERING]
    const deckBefore = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, "2体疲労＋1体回復済みでも使用できた")
    assert(!s1.isRested && !s2.isRested && !alreadyRefreshed.isRested, "コスト2の2体が回復した")
    assert(s.players.p1.deck.length === deckBefore, "実際に回復したのは2体だけなのでドローしない")
}

console.log("=== 2. F22: BS39-RV036-1 cantAttackByCost（両陣営のコスト3以下スピリット/アルティメットがアタック不可） ===")
{
    const s = game("rv036-1-both")
    putNexus(s, "p2", HO_RV, 0) // Lv1
    const sp3 = putSpirit(s, "p1", COST2_SP, 1)
    const ult3 = putUltimate(s, "p1", ULT_COST3, 1)
    const sp4 = putSpirit(s, "p1", COST4_SP, 1)
    const ult4 = putUltimate(s, "p1", ULT_COST4, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップに移行")
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp3.instanceId }) !== null, "相手のコスト2スピリットはアタックできない")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ult3.instanceId }) !== null, "相手のコスト3アルティメットはアタックできない")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ult4.instanceId }) === null, "相手のコスト4アルティメットはアタックできる")
    assert(sp4.instanceId.length > 0, "コスト4スピリット確認")
}
{
    // 発生源の持ち主側（自分）のコスト3以下アルティメットもアタックできない（両陣営）
    const s = game("rv036-1-own")
    putNexus(s, "p1", HO_RV, 0)
    const ownUlt3 = putUltimate(s, "p1", ULT_COST3, 1)
    const ownSp4 = putSpirit(s, "p1", COST4_SP, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: ownUlt3.instanceId }) !== null, "自分のコスト3アルティメットもアタックできない")
    assert(handleAction(s, "p1", { type: "attack", instanceId: ownSp4.instanceId }) === null, "自分のコスト4スピリットはアタックできる")
}

console.log("=== 3. F22: BS39-RV036-2 summonLimitByEffectForOpponent（手札/手元・スピリット/アルティメット合算でターン1枚・Q22793） ===")
{
    const s = game("rv036-2-limit")
    putNexus(s, "p2", HO_RV, 3) // Lv2
    putSpirit(s, "p1", HAND_IMMUNE_SP, 1) // 手札耐性（includeNexus:true）があってもプレイヤー制限は防げない（Q22793）
    s.players.p1.hand = [HAND_IMMUNE_SP, VANILLA0]
    s.players.p1.tegamoto = [ULT_COST4]
    // 1枚目：手札から効果持ちスピリットを召喚できる
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "1枚目の効果持ちスピリットは手札から召喚できる")
    // 2枚目：手元から効果持ちアルティメットは召喚できない（手札耐性があっても不可）
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true }) !== null, "2枚目の効果持ちアルティメットは手元から召喚できない（Q22793）")
    // 動かない場面1：バニラスピリットは制限されない
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "効果の記述を持たないスピリットは召喚できる")
    // 動かない場面2：トラッシュからの召喚は制限されない
    assert(summonDenial(s, { pid: "p1", cardId: HAND_IMMUNE_SP, from: "trash", cause: "effect" }) === null, "トラッシュからの召喚は制限されない")
}
{
    // 手元から効果持ちアルティメットを1枚召喚した後、手札から効果持ちスピリットを召喚できない
    const s = game("rv036-2-tegamoto-first")
    putNexus(s, "p2", HO_RV, 3) // Lv2
    putSpirit(s, "p1", VANILLA0, 1) // 赤スピリット（ULT_RED6 の召喚条件）
    s.players.p1.tegamoto = [ULT_RED6]
    s.players.p1.hand = [HAND_IMMUNE_SP]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true }) === null, "1枚目の効果持ちアルティメットを手元から召喚できる")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "その後、手札から効果持ちスピリットは召喚できない")
}
{
    // Lv1 では制限されない
    const s = game("rv036-2-lv1")
    putNexus(s, "p2", HO_RV, 0) // Lv1
    s.players.p1.hand = [HAND_IMMUNE_SP, HAND_IMMUNE_SP]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "Lv1：1枚目召喚可")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "Lv1：2枚目も召喚可")
}

console.log("=== 4. BS39-RVX06 天秤造神リブラ・ゴレム（神皇×3枚破棄・スピリット破棄で回復・回復中ライフ減らせない） ===")
{
    const s = game("rvx06-refresh-and-nolife")
    const libra = putSpirit(s, "p1", LIBRA_RV, 4) // Lv3
    putSpirit(s, "p1", LIBRA_RV, 1) // 神皇2体目
    s.players.p2.deck = [VANILLA0, VANILLA0, VANILLA0, VANILLA0, VANILLA0, VANILLA0, VANILLA0, VANILLA0]
    const deckBefore = s.players.p2.deck.length
    const lifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: libra.instanceId }) === null, "リブラ・ゴレムLv3でアタック")
    assert(s.players.p2.deck.length === deckBefore - 6, "神皇2体×3枚＝6枚を相手デッキから破棄した")
    assert(!libra.isRested, "スピリットカードが破棄されたので神皇1体（自身）が回復した")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける宣言が通った")
    assert(s.battle === null, "バトルが終了した")
    assert(s.players.p2.life === lifeBefore, "回復状態の間は相手のライフを減らせない")
}
{
    // 破棄にスピリットが含まれない（マジックのみ）→ 回復せず、そのままライフを減らせる
    const s = game("rvx06-no-spirit-milled")
    const libra = putSpirit(s, "p1", LIBRA_RV, 4) // Lv3
    s.players.p2.deck = [FLAME_DANCE, FLAME_DANCE, FLAME_DANCE, FLAME_DANCE, FLAME_DANCE]
    const lifeBefore = s.players.p2.life
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: libra.instanceId }) === null, "リブラ・ゴレムLv3でアタック（相手デッキはマジックのみ）")
    assert(libra.isRested, "スピリットカードが破棄されなかったので回復しない")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける宣言が通った")
    assert(s.battle === null, "バトルが終了した")
    assert(s.players.p2.life === lifeBefore - 1, "疲労状態のままなら相手のライフを減らせる")
}

console.log("=== 5. F23: BS39-XX03 邪神皇デスピアズ（召喚条件・keepOne 対話/Q19482・soulCoreOnly アタック/ブロック・Lv4-5全耐性） ===")
{
    // 召喚条件：自分のアルティメット1体以下では召喚できない
    const s = game("xx03-cond-ng")
    putUltimate(s, "p1", ULT_COST4, 1)
    s.players.p1.hand = [DESPIAZ]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) !== null, "アルティメット1体だけでは召喚条件を満たさず召喚できない")
}
{
    // F23 keepOne（対話あり）：相手のスピリット/アルティメット3体から残す1体を選び、残り2体を同時破壊
    const s = game("xx03-keepone-interactive", true)
    putUltimate(s, "p1", ULT_COST4, 1)
    putUltimate(s, "p1", ULT_COST4, 1)
    const foeSp1 = putSpirit(s, "p2", VANILLA0, 1)
    const foeSp2 = putSpirit(s, "p2", VANILLA1, 1)
    const foeUlt = putUltimate(s, "p2", ULT_COST4, 1)
    s.players.p1.hand = [DESPIAZ]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "アルティメット2体以上で召喚できた")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target" && s.pendingChoice.pid === "p1", "残す1体を選ぶ選択待ちが出た（効果の使用者 p1）")
    assert(s.pendingChoice?.candidates.length === 3, "候補は3体（スピリット2＋アルティメット1）")
    // foeUlt を残す1体に選ぶ
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: foeUlt.instanceId }) === null, "残す1体を選択して再開できた")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === foeUlt.instanceId), "選んだ1体（アルティメット）は場に残った")
    assert(s.players.p2.field.spirits.length === 0, "それ以外の2体（スピリット2体）は破壊された")
    assert(foeSp1.instanceId !== foeSp2.instanceId, "破壊された2体のID確認")
}
{
    // Q19482 & Lv4-5全耐性：効果を受けない相手（Lv4デスピアズ）は残す1体の候補に含まれない
    const s = game("xx03-q19482", true)
    putUltimate(s, "p1", ULT_COST4, 1)
    putUltimate(s, "p1", ULT_COST4, 1)
    const immuneFoe = putUltimate(s, "p2", DESPIAZ, 3) // Lv4（相手の効果を受けない）
    const normal1 = putSpirit(s, "p2", VANILLA0, 1)
    const normal2 = putSpirit(s, "p2", VANILLA1, 1)
    s.players.p1.hand = [DESPIAZ]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "デスピアズを召喚")
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "残す1体の選択待ちが出た")
    assert(s.pendingChoice?.candidates.includes(immuneFoe.instanceId) === false, "Q19482：効果を受けない相手は残す1体の候補に含まれない")
    assert(s.pendingChoice?.candidates.length === 2, "候補は効果を受ける通常スピリット2体だけ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: normal1.instanceId }) === null, "通常スピリット1体を残す")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === immuneFoe.instanceId), "効果を受けない相手は残っている")
    assert(s.players.p2.field.spirits.length === 1 && s.players.p2.field.spirits[0]!.instanceId === normal1.instanceId, "選んだ1体が残り、もう1体だけが破壊された")
    assert(normal2.instanceId !== normal1.instanceId, "破壊対象確認")
}
{
    // F23 lifeCrush soulCoreOnly：アタック時（ライフにソウルコアあり→トラッシュへ／聞かずに実行）
    const s = game("xx03-soul-attack", true)
    const despiaz = putUltimate(s, "p1", DESPIAZ, 1) // Lv3
    s.players.p2.life = 5
    Object.assign(s.players.p2, { soulCore: { zone: "life" } })
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: despiaz.instanceId }) === null, "デスピアズでアタック")
    assert(s.pendingChoice === null, "soulCoreOnly は相手にソウルコア選択を聞かずに直接移す")
    assert(s.players.p2.life === 4, "相手ライフが1減った")
    assert(s.players.p2.soulCore?.zone === "trash", "相手のソウルコアが相手のトラッシュへ移動した")
    assert(s.players.p2.trashCores === trashBefore + 1, "相手のトラッシュコアが1増えた")
}
{
    // F23 lifeCrush soulCoreOnly：アタック時（ライフに通常コアのみ→減らない）
    const s = game("xx03-nosoul-attack")
    const despiaz = putUltimate(s, "p1", DESPIAZ, 1) // Lv3
    s.players.p2.life = 5
    s.players.p2.soulCore = { zone: "reserve" }
    const trashBefore = s.players.p2.trashCores
    handleAction(s, "p1", { type: "nextPhase" })
    assert(handleAction(s, "p1", { type: "attack", instanceId: despiaz.instanceId }) === null, "デスピアズでアタック（相手ライフにソウルコアなし）")
    assert(s.players.p2.life === 5, "ライフにソウルコアが無ければライフは減らない")
    assert(s.players.p2.trashCores === trashBefore, "トラッシュコアも増えない")
}
{
    // F23 lifeCrush soulCoreOnly：ブロック時（ライフにソウルコアあり→トラッシュへ）
    const s = game("xx03-soul-block", true)
    const atk = putSpirit(s, "p1", COST4_SP, 1)
    const despiaz = putUltimate(s, "p2", DESPIAZ, 1) // Lv3
    s.players.p1.life = 5
    Object.assign(s.players.p1, { soulCore: { zone: "life" } })
    const trashBefore = s.players.p1.trashCores
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(handleAction(s, "p2", { type: "block", instanceId: despiaz.instanceId }) === null, "デスピアズでブロック")
    assert(s.pendingChoice === null, "ブロック時も聞かずにソウルコアをトラッシュへ移す")
    assert(s.players.p1.life === 4, "アタック側のライフが1減った")
    assert(s.players.p1.soulCore?.zone === "trash", "アタック側のソウルコアがトラッシュへ移動した")
    assert(s.players.p1.trashCores === trashBefore + 1, "アタック側のトラッシュコアが1増えた")
}

console.log("すべてのチェックに合格しました 🎉（part1805）")
