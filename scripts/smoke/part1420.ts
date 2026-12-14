// smoke パート1420（BS33 u08：BS33-X02 戦国六武将ムドウ・BS33-075 封臨禍斬。F17・F18・F19）
import {
    assert,
    createGame,
    createInstance,
    endTurn,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { coreZoneChoiceId } from "../../shared/rules"
import { moveSoulCore, soulCoreOnInstance } from "../../server/src/logic/soulCore"

const MUDOU = "BS33-X02" // 戦国六武将ムドウ（紫・アルティメット・コスト8）
const FURINKAZAN = "BS33-075" // 封臨禍斬（紫・マジック・コスト5）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const SUPER_ARMOR_PURPLE = "BS32-029" // 機巧犬キシュードッグ（白・スピリット・超装甲：赤/紫/青）
const KAGEMUSHA = "BS32-031" // 機巧武者S23（白・スピリット・コスト3・影武者）
const OPP_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MUDOU).name === "戦国六武将ムドウ" && getCard(MUDOU).type === "ultimate", "MUDOUは戦国六武将ムドウ")
    assert(getCard(FURINKAZAN).name === "封臨禍斬" && getCard(FURINKAZAN).type === "magic", "FURINKAZANは封臨禍斬")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(SUPER_ARMOR_PURPLE).name === "機巧犬キシュードッグ", "SUPER_ARMOR_PURPLEは機巧犬キシュードッグ")
    assert(getCard(KAGEMUSHA).name === "機巧武者S23" && getCard(KAGEMUSHA).cost === 3, "KAGEMUSHAは機巧武者S23")
    assert(getCard(OPP_ULT).name === "アルティメット・ドラグサウルス" && getCard(OPP_ULT).type === "ultimate", "OPP_ULTはアルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "white" })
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function placeSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
}

console.log("=== 1. F17 動く: Lv4ムドウ（4コア・ソウルコアあり）が除外後Lv3になってもLv4の8個・無色で超装甲:紫も貫通（Q19432） ===")
{
    const s = game("f17-lv4-colorless", false)
    const mudou = putUltimate(s, "p1", MUDOU, 3)
    placeSoulOn(s, "p1", mudou) // 通常3+ソウル1=4コア（Lv4）
    const armor = putSpirit(s, "p2", SUPER_ARMOR_PURPLE, 3)
    const normal = putSpirit(s, "p2", VANILLA, 2)
    s.players.p2.trashCores = 5

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mudou.instanceId }) === null, "ムドウがアタック")

    assert(s.players.p1.soulCore?.zone === "removed", "ソウルコアはゲームから除外")
    assert(mudou.cores === 3, "ムドウは除外後3コア（Lv3）")
    const remainingTotal =
        (s.players.p2.field.spirits.find((x) => x.instanceId === armor.instanceId)?.cores ?? 0) +
        (s.players.p2.field.spirits.find((x) => x.instanceId === normal.instanceId)?.cores ?? 0) +
        s.players.p2.trashCores
    assert(remainingTotal === 2, `合計10コアからLv4×2=8個がボイドへ行き残り2個（実際: ${remainingTotal}）`)
    assert(s.players.p2.field.spirits.find((x) => x.instanceId === armor.instanceId) === undefined, "無色束縛により超装甲:紫のスピリットからもコアを置いて消滅")
    assert(s.players.p2.reserve === 10, "X02-2でLv3に下がったため後続のX02-3（Lv4・リザーブ送り）は発揮しない")
}

console.log("=== 2. F17 動かない: Lv3ムドウ（紫のまま）は超装甲:紫から置けず、個数もLv3×2=6個 ===")
{
    const s = game("f17-lv3-purple", false)
    const mudou = putUltimate(s, "p1", MUDOU, 1)
    placeSoulOn(s, "p1", mudou) // 通常1+ソウル1=2コア（Lv3）
    const armor = putSpirit(s, "p2", SUPER_ARMOR_PURPLE, 3)
    s.players.p2.trashCores = 8

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mudou.instanceId }) === null, "Lv3ムドウがアタック")

    assert(s.players.p1.soulCore?.zone === "removed", "ソウルコアは除外")
    assert(armor.cores === 3, "Lv3は紫のままなので超装甲:紫のコアは減らない")
    assert(s.players.p2.trashCores === 2, `トラッシュ8個からLv3×2=6個がボイドへ行き残り2個（実際: ${s.players.p2.trashCores}）`)
}

console.log("=== 3. F17 ソウルコア1個のみで消滅しながら発揮＋相手コア不足でも置ける分だけ置く（Q983・2026-12-14確認） ===")
{
    const s = game("f17-vanish-short", false)
    const mudou = putUltimate(s, "p1", MUDOU, 0)
    placeSoulOn(s, "p1", mudou) // ソウルコア1個のみ（Lv3）
    s.players.p2.trashCores = 3

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mudou.instanceId }) === null, "1コアムドウがアタック")

    assert(s.players.p1.soulCore?.zone === "removed", "ソウルコアは除外")
    assert(s.players.p1.field.ultimates.length === 0, "ムドウはコア0で消滅")
    assert(s.players.p2.trashCores === 0, "相手の置ける通常コア3個すべてボイドに置かれる")
}

console.log("=== 4. F18 動く: 配分宣言後に影武者（ソウルコアのみ）で場の分だけ付け替わり、トラッシュ5個はそのままボイドへ（Q19433） ===")
{
    const s = game("f18-kagemusha-q19433", true)
    const mudou = putUltimate(s, "p1", MUDOU, 3)
    placeSoulOn(s, "p1", mudou) // 4コア（Lv4）
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    placeSoulOn(s, "p2", oppSp) // 通常2+ソウル1=3コア
    const oppUlt = putUltimate(s, "p2", OPP_ULT, 1) // 通常1コア
    s.players.p2.trashCores = 5
    s.players.p2.reserve = 3
    s.players.p2.hand = [KAGEMUSHA]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mudou.instanceId }) === null, "ムドウがアタック")

    // ソウルドライブの発動確認（p1）
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "option", "ソウルドライブの確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "ソウルドライブを発動する")

    // 配分の宣言：スピリットから2個、アルティメットから1個、トラッシュから5個
    const trashId = coreZoneChoiceId("trash", "p2")
    const picks = [oppSp.instanceId, oppSp.instanceId, oppUlt.instanceId, trashId, trashId, trashId, trashId, trashId]
    for (const id of picks) {
        if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "target") {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: id }) === null, `配分選択: ${id}`)
        }
    }

    // 配分宣言の後に影武者の確認が出る（p2）
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "option", "配分宣言の後にp2へ影武者の確認が出る")
    const kageOpt = s.pendingChoice!.options!.find((o) => o.includes("機巧武者S23"))
    assert(kageOpt !== undefined, "影武者で機巧武者S23を召喚する選択肢がある")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: kageOpt! }) === null, "影武者を使う")

    // 影武者の召喚コスト支払い（リザーブ3コアでコスト3を払い、oppSpのソウルコア1個を維持コアとして召喚）
    if (s.pendingChoice?.pid === "p2" && s.pendingChoice.effectCostPay) {
        assert(
            handleAction(s, "p2", {
                type: "resolveChoice",
                option: s.pendingChoice.options![0]!,
                paySources: [{ instanceId: oppSp.instanceId, count: 1, soulCoreToMaintain: true }],
            }) === null,
            "ソウルコア1個だけを置いて影武者を召喚",
        )
    }

    const kageInst = s.players.p2.field.spirits.find((sp) => sp.cardId === KAGEMUSHA)
    assert(kageInst !== undefined, "影武者S23が召喚されている")
    assert(kageInst!.cores === 1 && soulCoreOnInstance(s.players.p2, kageInst!.instanceId), "影武者S23はソウルコア1個のみで減らない")
    assert(oppUlt.cores === 1, "元のアルティメットは1個のまま減らない")
    assert(s.players.p2.trashCores === 3, `トラッシュ5個はボイドへ行き、影武者S23召喚コスト3個がトラッシュに入る（実際: ${s.players.p2.trashCores}）`)
    const p2Total = oppSp.cores + oppUlt.cores + kageInst!.cores + s.players.p2.reserve + s.players.p2.trashCores
    assert(p2Total === 7, `p2の総コア12個のうちボイドへ行ったのはトラッシュの5個のみ（残り合計: ${p2Total}）`)
}

console.log("=== 5. F18 動かない: トラッシュのみから8個宣言すると影武者は誘発しない ===")
{
    const s = game("f18-trash-only-no-kagemusha", true)
    const mudou = putUltimate(s, "p1", MUDOU, 3)
    placeSoulOn(s, "p1", mudou)
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    placeSoulOn(s, "p2", oppSp)
    s.players.p2.trashCores = 8
    s.players.p2.reserve = 5
    s.players.p2.hand = [KAGEMUSHA]

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: mudou.instanceId }) === null, "ムドウがアタック")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice!.options![0]! }) === null, "ソウルドライブを発動する")

    const trashId = coreZoneChoiceId("trash", "p2")
    for (let i = 0; i < 8; i++) {
        if (s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "target") {
            assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: trashId }) === null, "トラッシュから選択")
        }
    }

    assert(s.pendingChoice === null, "場の対象が無いため影武者の確認は出ない")
    assert(s.players.p2.trashCores === 0, "トラッシュの8個がボイドに置かれる")
    assert(oppSp.cores === 3, "相手スピリットはそのまま")
}

console.log("=== 6. F19 動く/動かない: 封臨禍斬のSバースト（アタック・ブロック時のボイド税／ソウルコアのみ・超装甲:紫は不可／次ターン解除） ===")
{
    const s = game("f19-furinkazan", false)
    // p2 が封臨禍斬をSバーストでセット。p1 のアタックで p2 のライフが減りバースト発動
    placeBurst(s, "p2", FURINKAZAN)
    const p1Attacker1 = putSpirit(s, "p1", VANILLA, 2)
    const p1WithSoul = putSpirit(s, "p1", VANILLA, 2)
    placeSoulOn(s, "p1", p1WithSoul) // 通常2+ソウル1=3コア
    const p1SoulOnly = putSpirit(s, "p1", VANILLA, 0)
    const p1Armor = putSpirit(s, "p1", SUPER_ARMOR_PURPLE, 2) // 超装甲:紫（通常2コア）

    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: p1Attacker1.instanceId }) === null, "p1 1回目のアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(takeLifeAndResolve(s, "p2") === null, "p2 ライフで受ける")
    assert(s.timedEffects.length > 0, `封臨禍斬の timedEffect が置かれている（burst=${String(s.players.p2.burst)}, timed=${s.timedEffects.length}, pending=${String(s.pendingChoice?.prompt)}）`)

    // バースト発動済み：p1 のスピリット（通常2+ソウル1）がアタックすると通常コア1個がボイドへ行き、ソウルコアは残る
    assert(handleAction(s, "p1", { type: "attack", instanceId: p1WithSoul.instanceId }) === null, "通常コアありスピリットはアタック可")
    assert(p1WithSoul.cores === 2 && soulCoreOnInstance(s.players.p1, p1WithSoul.instanceId), `通常コア1個がボイドへ行きソウルコアは残る（実際: cores=${p1WithSoul.cores}）`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    takeLifeAndResolve(s, "p2")

    // 超装甲:紫（通常2コア）は効果を受けずコアをボイドに置けないためアタック不可（Q25451）
    assert(handleAction(s, "p1", { type: "attack", instanceId: p1Armor.instanceId }) !== null, "超装甲:紫はアタック不可（Q25451）")

    // ソウルコア1個だけのスピリットもボイドに置ける通常コアが無いためアタック不可
    placeSoulOn(s, "p1", p1SoulOnly) // 1コア（ソウルコアのみ）
    assert(handleAction(s, "p1", { type: "attack", instanceId: p1SoulOnly.instanceId }) !== null, "ソウルコアのみのスピリットはアタック不可")

    // 次のターン（p2のターン）は p1 への税が切れている：p2 のアタックを p1 の超装甲:紫がブロックできる
    endTurn(s)
    const p2Attacker = putSpirit(s, "p2", VANILLA, 2)
    assert(handleAction(s, "p2", { type: "nextPhase" }) === null, "p2 アタックステップへ")
    assert(handleAction(s, "p2", { type: "attack", instanceId: p2Attacker.instanceId }) === null, "p2 アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s, "p1", { type: "block", instanceId: p1Armor.instanceId }) === null, "次のターンは税が切れて超装甲:紫もブロックできる")
    assert(p1Armor.cores === 2, "次のターンはコアがボイドに置かれない")
}

console.log("=== 7. F19 ブロック側: アルティメットのブロックでボイドへ1個／ソウルコアのみ・超装甲:紫はブロック不可 ===")
{
    const s = game("f19-block-side", false)
    // p1 のターン中に p1 のライフが減り、p1 の Sバースト封臨禍斬が発動した場面
    placeBurst(s, "p1", FURINKAZAN)
    const p1Attacker = putSpirit(s, "p1", VANILLA, 3)
    const p2Ult = putUltimate(s, "p2", OPP_ULT, 2) // 通常2コア
    const p2Armor = putSpirit(s, "p2", SUPER_ARMOR_PURPLE, 2)
    const p2SoulOnly = putSpirit(s, "p2", VANILLA, 0)
    placeSoulOn(s, "p2", p2SoulOnly) // ソウルコア1個のみ

    // p1 のライフを減らして封臨禍斬を発動させる（p2 に攻撃・ブロック時のボイド税が掛かる）
    s.players.p1.life -= 1
    // バーストを直接発動する代わりに、p1 のバースト効果の timedEffect を実カード経由で通すため、
    // p2 ターンに p2 アタックで p1 ライフ減少→封臨禍斬発動→p1 ターンではなく同じターン内で確認する
    const s2 = game("f19-block-real", false)
    placeBurst(s2, "p1", FURINKAZAN)
    endTurn(s2) // p2 のターン
    const p2Atk = putSpirit(s2, "p2", VANILLA, 2)
    assert(handleAction(s2, "p2", { type: "nextPhase" }) === null, "p2 アタックステップへ")
    assert(handleAction(s2, "p2", { type: "attack", instanceId: p2Atk.instanceId }) === null, "p2 アタック")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    takeLifeAndResolve(s2, "p1") // p1 の封臨禍斬が発動！p2 にこのターンの間 attackBlockSelfCoreToVoidToll が掛かる
    // 同じターン中に p1 のアタックを p2 がブロックする状況を直接テストするため、s の timedEffects に p1 発動分と同じ記録が乗っていることを確認し、
    // s2 では p2 の2体目のアルティメットのアタックでコアがボイドへ行くことも確認する
    const p2Ult2 = putUltimate(s2, "p2", OPP_ULT, 2)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: p2Ult2.instanceId }) === null, "後から場に出た相手アルティメットにも効き、アタックでコア1個ボイド")
    assert(p2Ult2.cores === 1, "後から出た相手アルティメットのコアが2→1になった")

    // ブロック側の確認：p1 のターンで p1 が p2 に封臨禍斬の playerRule を掛けた状態
    s.timedEffects.push(...s2.timedEffects.map((r) => ({ ...r, until: "turn" as const })))
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "p1 アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: p1Attacker.instanceId }) === null, "p1 アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 フラッシュパス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 フラッシュパス")
    assert(handleAction(s, "p2", { type: "block", instanceId: p2Armor.instanceId }) !== null, "超装甲:紫はブロック不可（Q25451）")
    assert(handleAction(s, "p2", { type: "block", instanceId: p2SoulOnly.instanceId }) !== null, "ソウルコアのみのスピリットはブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: p2Ult.instanceId }) === null, "通常コアありのアルティメットはブロック可")
    assert(p2Ult.cores === 1, "ブロックしたアルティメットのコア1個がボイドに置かれた")
}

console.log("すべてのチェックに合格しました 🎉（part1420）")
