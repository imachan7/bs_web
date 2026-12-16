// smoke パート1502（BSC20_24 u02：F2 opponentHandAdded の byAnyEffectOnly と BSC20-008 バーストの召喚後コア置き）
import { burstActivationForbidden } from "../../shared/rules/constraints"
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const SHOJO = "BSC20-010" // 機巧獣ショウジョウ（白・スピリット・コスト3）
const TACHIKAZE = "BSC20-008" // 異牙忍タチカゼウルフ（緑・スピリット・コスト5）
const TOBIKAGE = "BSC20-009" // 甲蛾忍トビカゲ（緑・スピリット・コスト6）
const WHITE_SP = "BS01-077" // ベビー・ロキ（白・スピリット・コスト2）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1）
const DOUBLE_DRAW = "BS01-117" // ダブルドロー（赤・マジック・コスト4・メイン2ドロー）
const DREAM_RIBBON = "BS01-146" // ドリームリボン（白・マジック・コスト4・フラッシュ1体バウンス）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(SHOJO).name === "機巧獣ショウジョウ" && getCard(SHOJO).type === "spirit" && getCard(SHOJO).colors.includes("white"), "SHOJOは機巧獣ショウジョウ")
    assert(getCard(TACHIKAZE).name === "異牙忍タチカゼウルフ" && getCard(TACHIKAZE).type === "spirit" && getCard(TACHIKAZE).colors.includes("green"), "TACHIKAZEは異牙忍タチカゼウルフ")
    assert(getCard(TOBIKAGE).name === "甲蛾忍トビカゲ" && getCard(TOBIKAGE).type === "spirit" && getCard(TOBIKAGE).colors.includes("green"), "TOBIKAGEは甲蛾忍トビカゲ")
    assert(getCard(WHITE_SP).name === "ベビー・ロキ" && getCard(WHITE_SP).colors.includes("white"), "WHITE_SPは白スピリット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(DOUBLE_DRAW).name === "ダブルドロー" && getCard(DOUBLE_DRAW).type === "magic", "DOUBLE_DRAWはマジック")
    assert(getCard(DREAM_RIBBON).name === "ドリームリボン" && getCard(DREAM_RIBBON).type === "magic", "DREAM_RIBBONはマジック")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "white", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

console.log("=== 1a. BSC20-010 動く: 相手ターンに自分のマジックで相手スピリットを手札に戻す（対話あり・ソウルコアあり） ===")
{
    const s = game("bsc20-010-own-bounce", true)
    s.turnPlayer = "p2"
    s.phase = "attack"
    const shojo = put(s, "p1", SHOJO, 1)
    shojo.isRested = true
    putSoulCoreOn(s, "p1", shojo)
    const ally = put(s, "p1", WHITE_SP, 1)
    ally.isRested = true
    const oppAtk = put(s, "p2", VANILLA, 1)
    const oppTarget = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DREAM_RIBBON]

    // p2 がアタック宣言 → フラッシュ開始（非ターンプレイヤーの p1 が優先権）
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    // p1 がドリームリボンを使用（対象選択で中断）
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(s.pendingChoice?.kind === "target", "ドリームリボンの対象選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppTarget.instanceId })
    // 戻し確定で BSC20-010 が発火 → コア置き先の白スピリット選択待ち
    assert(s.pendingChoice?.kind === "target", "BSC20-010 コア置き先の選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })
    // ソウルコア所持のため、続けて回復先の白スピリット選択待ち
    assert(s.pendingChoice?.kind === "target", "BSC20-010 回復先の選択待ち")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: ally.instanceId })

    assert(s.pendingChoice === null, "選択がすべて完了している")
    assert(ally.cores === 2, `白スピリットにコア1個置かれた（実値: ${ally.cores}）`)
    assert(!ally.isRested, "ソウルコア所持により白スピリット1体が回復した")
    assert(s.players.p2.hand.includes(VANILLA), "相手スピリットが手札に戻っている")
}

console.log("=== 1b. BSC20-010 動く: 相手ターンに相手の効果でドロー（ソウルコアなし） ===")
{
    const s = game("bsc20-010-opp-draw", false)
    s.turnPlayer = "p2"
    s.phase = "main"
    const shojo = put(s, "p1", SHOJO, 1)
    shojo.isRested = true
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.hand = [DOUBLE_DRAW]

    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(shojo.cores === 2, `相手の効果ドローでコア1個置かれた（実値: ${shojo.cores}）`)
    assert(shojo.isRested === true, "ソウルコアが置かれていないので回復しない")
}

console.log("=== 1c. BSC20-010 動かない: 相手のドローステップのドロー（効果によらない増加） ===")
{
    const s = game("bsc20-010-drawstep", false)
    s.turnPlayer = "p2"
    const shojo = put(s, "p1", SHOJO, 1)
    shojo.isRested = true
    putSoulCoreOn(s, "p1", shojo)

    runTurnStart(s)
    assert(shojo.cores === 1, `ドローステップのドローではコアが置かれない（実値: ${shojo.cores}）`)
    assert(shojo.isRested === true, "ドローステップのドローでは回復しない")
}

console.log("=== 1d. BSC20-010 動かない: 自分のターンに相手の手札が増えても発揮しない ===")
{
    const s = game("bsc20-010-own-turn", false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const shojo = put(s, "p1", SHOJO, 1)
    shojo.isRested = true
    putSoulCoreOn(s, "p1", shojo)
    const ownAtk = put(s, "p1", WHITE_SP, 1)
    const oppTarget = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [DREAM_RIBBON]

    handleAction(s, "p1", { type: "attack", instanceId: ownAtk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(shojo.cores === 1, `自分のターンではコアが置かれない（実値: ${shojo.cores}）`)
    assert(shojo.isRested === true, "自分のターンでは回復しない")
}

console.log("=== 2a. BSC20-008 動く: バースト発動で無償召喚＋リザーブSCありでボイドからコア2個 ===")
{
    const s = game("bsc20-008-burst-sc", false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.soulCore = { zone: "reserve" }
    placeBurst(s, "p1", TACHIKAZE)
    const oppAtk = put(s, "p2", VANILLA, 1)

    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    takeLifeAndResolve(s, "p1")

    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === TACHIKAZE)
    assert(summoned !== undefined, "タチカゼウルフがバーストで召喚された")
    assert(summoned?.cores === 3, `維持コア1＋ボイドからコア2＝計3個（実値: ${summoned?.cores}）`)
}

console.log("=== 2b. BSC20-008 動かない: ソウルコアがトラッシュにあるとコア2個は置かない ===")
{
    const s = game("bsc20-008-burst-no-sc", false)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.trashCores = 1
    s.players.p1.soulCore = { zone: "trash" }
    placeBurst(s, "p1", TACHIKAZE)
    const oppAtk = put(s, "p2", VANILLA, 1)

    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    takeLifeAndResolve(s, "p1")

    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === TACHIKAZE)
    assert(summoned !== undefined, "タチカゼウルフがバーストで召喚された")
    assert(summoned?.cores === 1, `リザーブにソウルコアが無いので維持コア1個のみ（実値: ${summoned?.cores}）`)
}

console.log("=== 3a. BSC20-009 動く: Lv2＋SC所持の自アタックステップで条件を問わず相手バーストを発動不可にする ===")
{
    const s = game("bsc20-009-no-burst-sc", false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const tobikage = put(s, "p1", TOBIKAGE, 3) // Lv2
    putSoulCoreOn(s, "p1", tobikage)
    placeBurst(s, "p2", TACHIKAZE)

    // 既存5種以外のバースト条件（ownSpiritSummoned・ownMagicUsed 等）でも発動できない
    assert(burstActivationForbidden(s, "p2", "ownSpiritSummoned" as never), "ownSpiritSummoned 条件の相手バーストも封じる")
    assert(burstActivationForbidden(s, "p2", "ownMagicUsed" as never), "ownMagicUsed 条件の相手バーストも封じる")
    assert(!burstActivationForbidden(s, "p1", "ownLifeDamaged"), "自分のバーストは封じない")

    // 実盤面：アタックでライフ減少しても相手のライフ減少後バーストは発動せずセットされたまま
    handleAction(s, "p1", { type: "attack", instanceId: tobikage.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.burst === TACHIKAZE && s.players.p2.burstSet, "相手バーストは発動せずセットされたまま残る")
}

console.log("=== 3b. BSC20-009 動かない: ソウルコアが置かれていないと相手バーストを発動できる ===")
{
    const s = game("bsc20-009-no-burst-no-sc", false)
    s.turnPlayer = "p1"
    s.phase = "attack"
    const tobikage = put(s, "p1", TOBIKAGE, 3) // Lv2 だがソウルコアなし
    s.players.p1.soulCore = { zone: "reserve" }
    placeBurst(s, "p2", TACHIKAZE)

    assert(!burstActivationForbidden(s, "p2", "ownSpiritSummoned" as never), "SC無しでは ownSpiritSummoned を封じない")
    assert(!burstActivationForbidden(s, "p2", "ownMagicUsed" as never), "SC無しでは ownMagicUsed を封じない")

    handleAction(s, "p1", { type: "attack", instanceId: tobikage.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === TACHIKAZE), "SC無しなので相手バーストが発動して召喚された")
}

console.log("すべてのチェックに合格しました 🎉（part1502）")
