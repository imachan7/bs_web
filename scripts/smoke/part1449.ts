// smoke パート1449（SD31 u03：N1【ソウル神速】SD31-X01・F1 寿命 nextOpponentRefreshEnd SD31-013）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    refreshSpirit,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { enumerateLegalMoves } from "../../server/src/ai/legalMoves"
import { soulCoreInReserve, soulCoreInTrash, soulCoreOnInstance } from "../../server/src/logic/soulCore"

const DOTON = "SD31-013" // 土遁之術（緑・マジック・コスト2）
const KIRIKAGE = "SD31-X01" // 烈風忍者キリカゲ（緑・スピリット・コスト7）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const PASTURE = "BS11-065" // 満天の牧草地（緑・ネクサス・Lv2にsokuSummonOnly）
const GREEN_SBURST = "BS32-023" // 異牙忍ジャガン（緑・Sバースト）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DOTON).name === "土遁之術" && getCard(DOTON).type === "magic" && getCard(DOTON).cost === 2, "SD31-013は土遁之術")
    assert(getCard(KIRIKAGE).name === "烈風忍者キリカゲ" && getCard(KIRIKAGE).type === "spirit" && getCard(KIRIKAGE).cost === 7, "SD31-X01は烈風忍者キリカゲ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(PASTURE).name === "満天の牧草地" && getCard(PASTURE).type === "nexus", "BS11-065は満天の牧草地")
    assert(getCard(GREEN_SBURST).name === "異牙忍ジャガン" && getCard(GREEN_SBURST).colors.includes("green"), "BS32-023は緑のSバースト")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterOppAttackFlash(s: GameState): void {
    // p1がアタックしてp2へフラッシュ優先権を渡す
    const atk = putSpirit(s, "p1", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1がアタック")
    assert(s.isFlashTiming && s.priorityPlayer === "p2", "p2にフラッシュ優先権")
}

console.log("=== 1. N1【ソウル神速】動く：リザーブのソウルコア1個＋通常コアでLv1/Lv2召喚 ===")
{
    const s = game("n1-lv1")
    enterOppAttackFlash(s)
    s.players.p2.hand = [KIRIKAGE]
    s.players.p2.reserve = 2 // ソウルコア1＋通常コア1
    s.players.p2.soulCore = { zone: "reserve" }
    const aiMoves = enumerateLegalMoves(s, "p2")
    assert(aiMoves.some((m) => m.action.type === "summon" && m.action.handIndex === 0), "AIも【ソウル神速】召喚を合法手に列挙する")

    const err = handleAction(s, "p2", { type: "summon", mode: { kind: "soulSoku" }, handIndex: 0, level: 1 })
    assert(err === null, `【ソウル神速】Lv1召喚が成功する: ${err}`)
    const summoned = s.players.p2.field.spirits.find((sp) => sp.cardId === KIRIKAGE)
    assert(summoned !== undefined && summoned.cores === 1, "キリカゲがLv1(1コア)で召喚された")
    assert(summoned?.summonedBy === "soulSoku", "summonedByがsoulSokuになっている")
    assert(soulCoreInTrash(s.players.p2), "支払いに使ったソウルコアはトラッシュへ移動した")
    assert(s.players.p2.reserve === 0 && s.players.p2.trashCores === 1, "リザーブ残0・トラッシュ1（ソウルコア分）")
}
{
    const s = game("n1-lv2")
    enterOppAttackFlash(s)
    s.players.p2.hand = [KIRIKAGE]
    s.players.p2.reserve = 4 // ソウルコア1＋通常コア3
    s.players.p2.soulCore = { zone: "reserve" }
    const err = handleAction(s, "p2", { type: "summon", mode: { kind: "soulSoku" }, handIndex: 0, level: 2 })
    assert(err === null, `【ソウル神速】Lv2召喚が成功する: ${err}`)
    const summoned = s.players.p2.field.spirits.find((sp) => sp.cardId === KIRIKAGE)
    assert(summoned !== undefined && summoned.cores === 3, "キリカゲがLv2(3コア)で召喚された")
    assert(soulCoreInTrash(s.players.p2), "ソウルコアはトラッシュへ")
    assert(s.players.p2.reserve === 0, "リザーブ残0")
}

console.log("=== 2. N1【ソウル神速】動かない：ソウルコア無し・場コア不可・【神速】扱いしない ===")
{
    // Q16765: ソウルコアがリザーブに無ければ、通常コアが10個あっても召喚できない
    const s = game("n1-no-soul")
    enterOppAttackFlash(s)
    s.players.p2.hand = [KIRIKAGE]
    s.players.p2.reserve = 10
    s.players.p2.soulCore = { zone: "trash" }
    s.players.p2.trashCores = 1
    const err = handleAction(s, "p2", { type: "summon", mode: { kind: "soulSoku" }, handIndex: 0, level: 1 })
    assert(err !== null, "リザーブにソウルコアが無いときは通常コアが足りても召喚できない（Q16765）")
}
{
    // 維持コアはリザーブ限定：フィールドのコアは使えない
    const s = game("n1-field-core-denied")
    enterOppAttackFlash(s)
    const ally = putSpirit(s, "p2", VANILLA, 3)
    s.players.p2.hand = [KIRIKAGE]
    s.players.p2.reserve = 1 // ソウルコアのみ（維持コア不足）
    s.players.p2.soulCore = { zone: "reserve" }
    const err = handleAction(s, "p2", { type: "summon", mode: { kind: "soulSoku" }, handIndex: 0, level: 1, paySources: [{ instanceId: ally.instanceId, count: 1 }] })
    assert(err !== null, "【ソウル神速】ではフィールドのコアを維持コアに使えない")
}
{
    // Q16766: 【神速】としては扱わない（BS11-065 満天の牧草地Lv2のsokuSummonOnlyが反応しない）
    const s = game("n1-not-soku")
    const oppTarget = putSpirit(s, "p1", VANILLA, 1) // 回復状態の別スピリット
    enterOppAttackFlash(s)
    putNexus(s, "p2", PASTURE, 2) // Lv2: 【神速】で召喚されたとき相手スピリット1体を疲労
    s.players.p2.hand = [KIRIKAGE]
    s.players.p2.reserve = 2
    s.players.p2.soulCore = { zone: "reserve" }
    const err = handleAction(s, "p2", { type: "summon", mode: { kind: "soulSoku" }, handIndex: 0, level: 1 })
    assert(err === null, `【ソウル神速】召喚成功: ${err}`)
    assert(!oppTarget.isRested, "【神速】扱いしないため満天の牧草地Lv2の疲労効果は発揮しない（Q16766）")
}

console.log("=== 3. SD31-X01-2【起導：緑】と SD31-X01-3 Lv3アタック時疲労 ===")
{
    const s = game("x01-kido-lv3")
    const kiri = putSpirit(s, "p1", KIRIKAGE, 6) // ソウルコアをトラッシュに置いた後もLv3(5コア)を維持
    s.players.p1.soulCore = { zone: "instance", instanceId: kiri.instanceId }
    placeBurst(s, "p1", GREEN_SBURST)
    s.players.p2.hand = Array.from({ length: 5 }, () => VANILLA)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: kiri.instanceId }) === null, "キリカゲLv3アタック")
    assert(soulCoreInTrash(s.players.p1), "【起導：緑】でキリカゲのソウルコアがトラッシュへ")
    assert(s.players.p1.burst === null && s.players.p1.field.spirits.some((sp) => sp.cardId === GREEN_SBURST), "緑Sバーストが条件無視で発動・召喚された")
    assert(oppSp.isRested, "Lv3アタック時効果で相手スピリット1体が疲労した")
}
{
    // Lv1ではX01-3は発揮しない
    const s = game("x01-lv1-no-exhaust")
    const kiri = putSpirit(s, "p1", KIRIKAGE, 1) // Lv1
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: kiri.instanceId }) === null, "キリカゲLv1アタック")
    assert(!oppSp.isRested, "Lv1ではアタック時疲労効果は発揮しない")
}

console.log("=== 4. F1 寿命 nextOpponentRefreshEnd（SD31-013 土遁之術）動く ===")
{
    const s = game("f1-soul-paid")
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DOTON]
    s.players.p1.reserve = 5
    s.players.p1.soulCore = { zone: "reserve" }

    // ソウルコアを支払いに含めて土遁之術を使用（メインステップでフラッシュ効果を使用）
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコア込みで土遁之術を使用できた: ${err}`)
    assert(oppSp.isRested, "相手スピリットが疲労した")
    assert(soulCoreInTrash(s.players.p1), "ソウルコアを支払いに使用した")

    // 1) 直後の効果による回復も防ぐ
    const refreshedBefore = refreshSpirit(s, "p2", oppSp, "magic")
    assert(!refreshedBefore && oppSp.isRested, "相手のリフレッシュステップ前：効果による回復もできない")

    // 2) p1ターン終了 → p2のリフレッシュステップでも回復しない
    endTurn(s)
    assert(s.turnPlayer === "p2" && s.phase === "main", "p2のメインステップに到達")
    assert(oppSp.isRested, "次の相手のリフレッシュステップで回復しなかった")

    // 3) 相手のリフレッシュステップ終了後（p2のメインステップ）なら、効果による回復はできる
    const refreshedAfter = refreshSpirit(s, "p2", oppSp, "magic")
    assert(refreshedAfter && !oppSp.isRested, "相手のリフレッシュステップ終了後は効果で回復できる")
}

console.log("=== 5. F1 寿命 nextOpponentRefreshEnd 動かない：通常コア払い／既に疲労済み ===")
{
    // 通常コアだけで支払ったときは回復禁止が付かない
    const s = game("f1-normal-only")
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DOTON]
    s.players.p1.reserve = 5
    s.players.p1.soulCore = { zone: "reserve" }

    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `通常コアのみで土遁之術を使用できた: ${err}`)
    assert(oppSp.isRested, "相手スピリットが疲労した")
    assert(soulCoreInReserve(s.players.p1), "ソウルコアは使っていない")

    endTurn(s)
    assert(s.turnPlayer === "p2" && s.phase === "main", "p2のメインステップに到達")
    assert(!oppSp.isRested, "通常コアのみで支払ったときは次の相手のリフレッシュステップで回復する")
}
{
    // すでに疲労状態の相手スピリットを選んだときは「この効果で疲労した」に当たらないため回復禁止が付かない
    const s = game("f1-already-rested")
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    oppSp.isRested = true
    s.players.p1.hand = [DOTON]
    s.players.p1.reserve = 5
    s.players.p1.soulCore = { zone: "reserve" }

    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", paySoulCoreFromReserve: true })
    assert(err === null, `疲労済みの相手にも土遁之術は使える: ${err}`)
    assert(!soulCoreOnInstance(s.players.p1, oppSp.instanceId) && soulCoreInTrash(s.players.p1), "ソウルコアは支払った")

    endTurn(s)
    assert(s.turnPlayer === "p2" && s.phase === "main", "p2のメインステップに到達")
    assert(!oppSp.isRested, "すでに疲労状態だった個体は回復禁止が付かず次のリフレッシュステップで回復する")
}

console.log("すべてのチェックに合格しました 🎉（part1449）")
