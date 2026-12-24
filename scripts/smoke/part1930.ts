// smoke パート1930（BS42 u14：【アクセル】の共通の処理・5枚）
// 対象: BS42-012 / BS42-023 / BS42-026 / BS42-061 / BS42-086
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
import { accelEffectiveColors } from "../../shared/cost"

const PROTEUS = "BS42-012" // 煌星第八使徒プロテウス（赤・コスト8・星竜・Lv1:1/Lv2:3）
const TANZANITE = "BS42-023" // 紫骸旅団タンザナイト・ボーン・ドラゴン（紫・コスト6・死竜/無魔・Lv1:1/Lv2:2）
const ENIGMA = "BS42-026" // 紫骸旅団 白竜エニグマドラゴン（紫・コスト7・死竜/無魔・Lv1:1/Lv2:2）
const HANUSOLEM = "BS42-061" // 不思議の神皇ハヌソレム（黄・コスト7・神皇/四道/想獣・Lv1:1/Lv2:2/Lv3:4）
const MAD_TEA = "BS42-086" // マッドティーパーティー（黄・ネクサス・コスト3・Lv1:0/Lv2:2）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜）
const METEOWURM = "X004" // 龍星神ジーク・メテオヴルム（赤・コスト7・星竜）
const RED_ACCEL_FLASH = "BS37-004" // スピノスレッガー（赤・フラッシュ【アクセル：コスト4(2)】BP+5000）
const RED_ACCEL_MAIN = "BS37-012" // 庚の加速龍タービュランス（赤・メイン【アクセル：コスト4(2)】2ドロー）
const PURPLE_ACCEL_DRAW = "BS37-015" // 美麗鬼アラ（紫・フラッシュ【アクセル：コスト3(2)】1ドロー）
const PURPLE_ACCEL_CORE = "BS37-013" // クルセイダードラゴン（紫・フラッシュ【アクセル：コスト4(2)】相手スピリット1体のコア2個をリザーブへ）
const ARMOR_PURPLE = "BS37-043" // 恐竜機ブラキオックス（白・Lv1･Lv2【超装甲：赤/紫/青】）
const SHIDO_ACCEL_LOW = "BS42-049" // 不思議王国トランプの兵隊（黄・コスト2・四道・フラッシュ【アクセル】）
const SHIDO_ACCEL_HIGH = "BS42-058" // 不思議王国バンダースナッチ（黄・コスト6・四道・フラッシュ【アクセル】）
const HANUMALIN = "BS37-X05" // 申の十二神皇ハヌマーリン（黄・手札のアクセルを不払い使用し手元に置かずに召喚できる）
const NEXUS_BREAKER = "BS37-005" // 壬獣アクセルエッジ（赤・コスト4・召喚時相手ネクサス1つ破壊）
const VOLS = "BS41-RV008" // 機神獣インフェニット・ヴォルス（相手アクセル無効化）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(PROTEUS).name === "煌星第八使徒プロテウス" && getCard(PROTEUS).cost === 8, "BS42-012確認")
    assert(getCard(TANZANITE).name === "紫骸旅団タンザナイト・ボーン・ドラゴン" && getCard(TANZANITE).cost === 6, "BS42-023確認")
    assert(getCard(ENIGMA).name === "紫骸旅団 白竜エニグマドラゴン" && getCard(ENIGMA).cost === 7, "BS42-026確認")
    assert(getCard(HANUSOLEM).name === "不思議の神皇ハヌソレム" && getCard(HANUSOLEM).cost === 7, "BS42-061確認")
    assert(getCard(MAD_TEA).name === "マッドティーパーティー" && getCard(MAD_TEA).type === "nexus", "BS42-086確認")
    assert(getCard(METEOWURM).family.includes("星竜") && getCard(METEOWURM).cost === 7, "X004確認")
    assert(getCard(RED_ACCEL_FLASH).colors.includes("red"), "BS37-004確認")
    assert(getCard(RED_ACCEL_MAIN).colors.includes("red"), "BS37-012確認")
    assert(getCard(PURPLE_ACCEL_DRAW).colors.includes("purple"), "BS37-015確認")
    assert(getCard(PURPLE_ACCEL_CORE).colors.includes("purple"), "BS37-013確認")
    assert(getCard(ARMOR_PURPLE).cardId === ARMOR_PURPLE, "BS37-043確認")
    assert(getCard(SHIDO_ACCEL_LOW).family.includes("四道") && getCard(SHIDO_ACCEL_LOW).cost === 2, "BS42-049確認")
    assert(getCard(SHIDO_ACCEL_HIGH).family.includes("四道") && getCard(SHIDO_ACCEL_HIGH).cost === 6, "BS42-058確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "white" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.reserve = 15
    s.players.p2.reserve = 15
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.tegamoto = []
    s.players.p2.tegamoto = []
    s.players.p1.trashCards = []
    s.players.p2.trashCards = []
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, kourinOrigins?: string[]) {
    const inst = createInstance(cardId, s.turn, cores)
    if (kourinOrigins && kourinOrigins.length > 0) inst.kourinOrigins = [...kourinOrigins]
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterP1Flash(s: GameState, attackerId: string) {
    assert(handleAction(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ p2 パス")
}

function useAccelHand(s: GameState, pid: PlayerId, handIndex: number): string | null {
    const cardId = s.players[pid].hand[handIndex]!
    const card = getCard(cardId)
    const entry = card.effects.find((e) => e.kind === "handActivated")
    return handleAction(s, pid, { type: "useHandAbility", handIndex, effectId: entry!.id })
}

console.log("=== 1. BS42-012：煌臨（星竜&コスト5以上）／煌臨時手元回収／Lv2赤アクセル後ライフ-1 ===")
{
    // 1a: 手札から星竜&コスト5以上に《煌臨》し、煌臨時で手元の赤アクセルスピリットを回収
    const s = game("p1930-012-kourin")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const star = putSpirit(s, "p1", METEOWURM, 2) // 星竜・コスト7
    s.players.p1.hand = [PROTEUS]
    s.players.p1.tegamoto = [PURPLE_ACCEL_DRAW, VANILLA, RED_ACCEL_FLASH]

    enterP1Flash(s, atk.instanceId)
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: atk.instanceId }) !== null,
        "星竜でないスピリットには《煌臨》できない",
    )
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: star.instanceId }) === null,
        "星竜&コスト5以上に《煌臨》成功",
    )
    assert(star.cardId === PROTEUS, "BS42-012が重なった")
    assert(s.players.p1.hand.includes(RED_ACCEL_FLASH), "手元の赤アクセルスピリットを手札に戻した")
    assert(s.players.p1.tegamoto.includes(PURPLE_ACCEL_DRAW) && s.players.p1.tegamoto.includes(VANILLA), "紫アクセルと非アクセルは手元に残る")
}
{
    // 1b: Lv2 自分のアタックステップで赤アクセル使用→相手ライフ-1（リザーブへ）／紫アクセル・Lv1・相手ターンでは不発
    const s = game("p1930-012-e3")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const prot = putSpirit(s, "p1", PROTEUS, 3) // Lv2 (コア3)
    s.players.p1.hand = [PURPLE_ACCEL_DRAW, RED_ACCEL_FLASH]
    const oppResBefore = s.players.p2.reserve

    enterP1Flash(s, atk.instanceId)
    assert(useAccelHand(s, "p1", 0) === null, "紫アクセル使用")
    assert(s.players.p2.life === 5, `紫アクセルでは相手ライフ減らない (got ${s.players.p2.life})`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(useAccelHand(s, "p1", 0) === null, "赤アクセル使用")
    assert(s.players.p2.life === 4, `赤アクセルで相手ライフ-1 (got ${s.players.p2.life})`)
    assert(s.players.p2.reserve === oppResBefore + 1, "相手ライフのコアがリザーブへ")
    // Lv1 に落とすと発火しない
    prot.cores = 1
    refreshLevelAsOverrides(s)
    s.players.p1.hand = [RED_ACCEL_FLASH]
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(useAccelHand(s, "p1", 0) === null, "Lv1で赤アクセル使用")
    assert(s.players.p2.life === 4, `Lv1では発火しない (got ${s.players.p2.life})`)
}
{
    // 1c: 相手のアタックステップでは BS42-012-e3 は発火しない
    const s = game("p1930-012-e3-opp-turn")
    s.turnPlayer = "p2"
    const oppAtk = putSpirit(s, "p2", VANILLA, 1)
    putSpirit(s, "p1", PROTEUS, 3) // Lv2
    s.players.p1.hand = [RED_ACCEL_FLASH]
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "p2 アタック")
    assert(useAccelHand(s, "p1", 0) === null, "相手アタック中に赤アクセル使用")
    assert(s.players.p2.life === 5, `相手のアタックステップでは不発 (got ${s.players.p2.life})`)
}

console.log("=== 2. BS42-023：バースト召喚／召喚時疲労破壊+1ドロー／Lv2紫アクセル後1コスト手元召喚（Q6714・対話選択含む） ===")
{
    // 2a: バースト発動（相手のコア除去による消滅）→召喚→召喚時（疲労相手破壊＋1ドロー）
    const s = game("p1930-023-burst")
    s.turnPlayer = "p2"
    const p1Victim = putSpirit(s, "p1", VANILLA, 1)
    const p2Atk = putSpirit(s, "p2", VANILLA, 1)
    const p2Rested = putSpirit(s, "p2", VANILLA, 1)
    p2Rested.isRested = true
    const p2Fresh = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.burst = TANZANITE
    s.players.p2.hand = [PURPLE_ACCEL_CORE]
    const handBefore = s.players.p1.hand.length

    assert(handleAction(s, "p2", { type: "attack", instanceId: p2Atk.instanceId }) === null, "p2 アタック")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(useAccelHand(s, "p2", 0) === null, "p2 クルセイダードラゴンでp1消滅")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === p1Victim.instanceId), "p1のスピリットが消滅")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === TANZANITE), "バーストでBS42-023が召喚された")
    assert(
        !s.players.p2.field.spirits.some((sp) => sp.instanceId === p2Rested.instanceId) ||
            !s.players.p2.field.spirits.some((sp) => sp.instanceId === p2Atk.instanceId),
        "召喚時で疲労状態の相手スピリット1体を破壊",
    )
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === p2Fresh.instanceId), "回復状態のスピリットは破壊されない")
    assert(s.players.p1.hand.length === handBefore + 1, `召喚時で1ドロー (got ${s.players.p1.hand.length - handBefore})`)
}
{
    // 2b: Lv2 紫アクセル発揮後、1コスト支払いでそのカードを手元から召喚／赤アクセルは不発
    const s = game("p1930-023-e3")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", TANZANITE, 2) // Lv2
    s.players.p1.hand = [PURPLE_ACCEL_DRAW, RED_ACCEL_FLASH]
    enterP1Flash(s, atk.instanceId)

    assert(useAccelHand(s, "p1", 0) === null, "紫アクセル使用")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE_ACCEL_DRAW), "手元から美麗鬼アラが召喚された")
    assert(!s.players.p1.tegamoto.includes(PURPLE_ACCEL_DRAW), "召喚されたカードは手元から消えている")

    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(useAccelHand(s, "p1", 0) === null, "赤アクセル使用")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === RED_ACCEL_FLASH), "赤アクセルはBS42-023-e3で召喚されない")
    assert(s.players.p1.tegamoto.includes(RED_ACCEL_FLASH), "赤アクセルは手元に残る")
}
{
    // 2c: Q6714 BS42-026(Lv2)で紫アクセルを無色として使用しても、本来の色が紫なので BS42-023-e3 で召喚できる
    const s = game("p1930-023-q6714")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", TANZANITE, 2)
    putSpirit(s, "p1", ENIGMA, 2)
    s.players.p1.hand = [PURPLE_ACCEL_DRAW]
    enterP1Flash(s, atk.instanceId)

    assert(useAccelHand(s, "p1", 0) === null, "無色化された紫アクセルを使用")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE_ACCEL_DRAW), "Q6714: 無色化されていてもBS42-023で召喚できる")
}
{
    // 2d: 対話モードで BS42-023-e3 の支払い確認を断る→手元に残る／承諾する→手元から召喚
    for (const accept of [false, true]) {
        const s = game(`p1930-023-interactive-${accept}`, true)
        const atk = putSpirit(s, "p1", VANILLA, 1)
        putSpirit(s, "p1", TANZANITE, 2)
        s.players.p1.hand = [PURPLE_ACCEL_DRAW]
        enterP1Flash(s, atk.instanceId)

        assert(useAccelHand(s, "p1", 0) === null, "紫アクセル使用")
        assert(s.pendingChoice !== null, `支払い確認が出た (accept=${accept})`)
        if (s.pendingChoice?.kind === "option") {
            const yesOpt = s.pendingChoice.options?.[0]
            assert(
                handleAction(s, "p1", accept && yesOpt !== undefined ? { type: "resolveChoice", option: yesOpt } : { type: "resolveChoice" }) === null,
                `option応答 (accept=${accept})`,
            )
        }
        // コア支払い・手元カード選択などが続いたら順に応答
        let guard = 0
        while (s.pendingChoice !== null && guard++ < 6) {
            const pc = s.pendingChoice
            if (pc.kind === "target") {
                const cand = pc.candidates?.[0]
                assert(cand !== undefined, "対象候補がある")
                assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: cand! }) === null, "対象選択")
            } else if (pc.kind === "card") {
                assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "カード選択")
            } else if (pc.kind === "option") {
                const opt = pc.options?.[0]
                assert(opt !== undefined, "オプション候補がある")
                assert(handleAction(s, "p1", { type: "resolveChoice", option: opt! }) === null, "オプション選択")
            } else {
                break
            }
        }
        assert(s.pendingChoice === null, `選択完了 (accept=${accept}, got ${s.pendingChoice?.kind})`)
        if (accept) {
            assert(s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE_ACCEL_DRAW), "承諾で手元から召喚")
        } else {
            assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE_ACCEL_DRAW), "断りで召喚しない")
            assert(s.players.p1.tegamoto.includes(PURPLE_ACCEL_DRAW), "断りで手元に残る")
        }
    }
}
{
    // 2e: 申の十二神皇ハヌマーリンで「手元に置かずに召喚」した直後は、手元に無いので BS42-023-e3 で二重召喚されない
    const s = game("p1930-023-not-in-tegamoto")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", HANUMALIN, 1)
    putSpirit(s, "p1", TANZANITE, 2)
    s.players.p1.hand = [PURPLE_ACCEL_DRAW]
    enterP1Flash(s, atk.instanceId)

    assert(useAccelHand(s, "p1", 0) === null, "ハヌマーリン経由で紫アクセル使用")
    const summonedCount = s.players.p1.field.spirits.filter((sp) => sp.cardId === PURPLE_ACCEL_DRAW).length
    assert(summonedCount === 1, `手元に無いのでBS42-023は空振りし1体のみ (got ${summonedCount})`)
    assert(s.players.p1.tegamoto.length === 0, "手元は空")
}

console.log("=== 3. BS42-026：召喚時トラッシュ紫アクセル発揮（移動しない・Q6716非使用）／Lv2紫アクセル無色化 ===")
{
    // 3a: 召喚時でトラッシュの紫アクセル（1ドロー）を発揮し、トラッシュに残る。BS42-023(Lv2)は誘発しない（使用ではない）
    const s = game("p1930-026-e1")
    s.phase = "main"
    putSpirit(s, "p1", TANZANITE, 2)
    s.players.p1.trashCards = [PURPLE_ACCEL_DRAW]
    s.players.p1.hand = [ENIGMA]
    const handBefore = s.players.p1.hand.length

    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "BS42-026召喚")
    assert(s.players.p1.hand.length === handBefore, `1枚消費して1ドローで手札枚数維持 (got ${s.players.p1.hand.length})`)
    assert(s.players.p1.trashCards.includes(PURPLE_ACCEL_DRAW), "発揮したアクセルはトラッシュから移動しない")
    assert(!s.players.p1.tegamoto.includes(PURPLE_ACCEL_DRAW), "手元に置かれない")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === PURPLE_ACCEL_DRAW), "使用ではないのでBS42-023は誘発しない")
}
{
    // 3b: Q6716 Lv2召喚時でトラッシュの紫アクセル（コア2個除去）を発揮しても「使用」ではないので無色化されず【超装甲：紫】に防がれる
    const s = game("p1930-026-q6716")
    s.phase = "main"
    const oppArmor = putSpirit(s, "p2", ARMOR_PURPLE, 3) // 超装甲：赤/紫/青
    s.players.p1.trashCards = [PURPLE_ACCEL_CORE]
    s.players.p1.hand = [ENIGMA]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "BS42-026をLv2で召喚")
    assert(oppArmor.cores === 3, `Q6716: トラッシュ発揮は使用でないので【超装甲：紫】を貫通しない (got ${oppArmor.cores})`)
    assert(s.players.p1.trashCards.includes(PURPLE_ACCEL_CORE), "トラッシュに残る")
}
{
    // 3c: 対話モードでトラッシュの紫アクセル2種から選択・断り
    for (const decline of [true, false]) {
        const s = game(`p1930-026-interactive-${decline}`, true)
        s.phase = "main"
        s.players.p1.trashCards = [PURPLE_ACCEL_CORE, PURPLE_ACCEL_DRAW]
        s.players.p1.hand = [ENIGMA]
        assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "BS42-026召喚")
        assert(s.pendingChoice?.kind === "option", `任意確認が出た (got ${s.pendingChoice?.kind})`)
        if (decline) {
            assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "断る")
            assert(s.pendingChoice === null, "断り後に選択終了")
            assert(s.players.p1.hand.length === 0, "ドローされていない")
        } else {
            const opt0 = s.pendingChoice?.options?.[0]
            assert(opt0 !== undefined, "選択肢がある")
            assert(handleAction(s, "p1", { type: "resolveChoice", option: opt0! }) === null, "使用する")
            assert(s.pendingChoice?.kind === "card", `トラッシュ選択が出た (got ${s.pendingChoice?.kind})`)
            // index 1 = PURPLE_ACCEL_DRAW を選択
            assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 1 }) === null, "美麗鬼アラを選択")
            assert(s.pendingChoice === null, "選択終了")
            assert(s.players.p1.hand.length === 1, "選んだ美麗鬼アラで1ドロー")
            assert(s.players.p1.trashCards.includes(PURPLE_ACCEL_DRAW), "トラッシュに残ったまま")
        }
    }
}
{
    // 3d: BS42-026-e2（Lv2 お互いのアタックステップで紫アクセル無色化）→【超装甲：紫】を貫通／Lv1やメインでは防がれる
    const s = game("p1930-026-e2")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const enigma = putSpirit(s, "p1", ENIGMA, 2) // Lv2
    const oppArmor = putSpirit(s, "p2", ARMOR_PURPLE, 3) // 超装甲：赤/紫/青
    s.players.p1.hand = [PURPLE_ACCEL_CORE]

    s.phase = "main"
    assert(accelEffectiveColors(s, "p1", getCard(PURPLE_ACCEL_CORE)).includes("purple"), "メインステップでは紫のまま")

    s.phase = "attack"
    assert(accelEffectiveColors(s, "p1", getCard(PURPLE_ACCEL_CORE)).length === 0, "アタックステップLv2で無色化")

    enterP1Flash(s, atk.instanceId)
    assert(useAccelHand(s, "p1", 0) === null, "紫アクセル使用")
    assert(oppArmor.cores === 1, `Lv2無色化で【超装甲：紫】を貫通しコア2個除去 (got ${oppArmor.cores})`)

    enigma.cores = 1
    refreshLevelAsOverrides(s)
    oppArmor.cores = 3
    s.players.p1.hand = [PURPLE_ACCEL_CORE]
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(useAccelHand(s, "p1", 0) === null, "Lv1で紫アクセル使用")
    assert(oppArmor.cores === 3, `Lv1では【超装甲：紫】に防がれる (got ${oppArmor.cores})`)
}

console.log("=== 4. BS42-061：煌臨（四道/想獣&コスト4以上）／煌臨・アタック時オープン使用（Q6762・対話含む）／【煌臨中】アンブロ ===")
{
    // 4a: 煌臨条件（四道コスト6には可、コスト2には不可）＋煌臨時オープンでメイン【アクセル】使用（Q6762）
    const s = game("p1930-061-kourin-main")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    const lowShido = putSpirit(s, "p1", SHIDO_ACCEL_LOW, 1) // 四道・コスト2
    const highShido = putSpirit(s, "p1", SHIDO_ACCEL_HIGH, 2) // 四道・コスト6
    s.players.p1.hand = [HANUSOLEM]
    s.players.p1.deck = [RED_ACCEL_MAIN, VANILLA, VANILLA, VANILLA] // トップは赤メインアクセル（2ドロー）

    enterP1Flash(s, atk.instanceId)
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: lowShido.instanceId }) !== null,
        "コスト4未満の四道には《煌臨》できない",
    )
    assert(
        handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: highShido.instanceId }) === null,
        "四道コスト6に《煌臨》成功",
    )
    assert(highShido.cardId === HANUSOLEM, "BS42-061が重なった")
    assert(s.players.p1.tegamoto.includes(RED_ACCEL_MAIN), "Q6762: アタック中でもメイン【アクセル】を不払い使用して手元へ")
    assert(s.players.p1.hand.length === 2, `2ドローが発揮した (got ${s.players.p1.hand.length})`)
}
{
    // 4b: アタック時オープン→アクセル使用時は手元へ＋【煌臨中】Lv2で相手スピリットからブロックされない
    const s = game("p1930-061-attack-unblockable")
    const hanu = putSpirit(s, "p1", HANUSOLEM, 2, [SHIDO_ACCEL_HIGH]) // 煌臨中・Lv2
    const oppBlocker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.deck = [PURPLE_ACCEL_DRAW, VANILLA, VANILLA]

    assert(handleAction(s, "p1", { type: "attack", instanceId: hanu.instanceId }) === null, "BS42-061アタック")
    assert(s.players.p1.tegamoto.includes(PURPLE_ACCEL_DRAW), "オープンしたアクセルを使用して手元へ")
    assert(s.players.p1.hand.length === 1, "美麗鬼アラで1ドロー")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ p1 パス")
    assert(
        handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }) !== null,
        "【煌臨中】Lv2でアクセル発揮後は相手スピリットからブロックされない",
    )
}
{
    // 4c: 素出し（非煌臨中）ではブロックされる
    const s = game("p1930-061-not-kourin")
    const hanu = putSpirit(s, "p1", HANUSOLEM, 2) // 煌臨元なし
    const oppBlocker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.deck = [PURPLE_ACCEL_DRAW, VANILLA, VANILLA]

    assert(handleAction(s, "p1", { type: "attack", instanceId: hanu.instanceId }) === null, "素出しBS42-061アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "p1 パス")
    assert(
        handleAction(s, "p2", { type: "block", instanceId: oppBlocker.instanceId }) === null,
        "煌臨中でなければブロックできる",
    )
}
{
    // 4d: 対話モードで BS42-061 のオープン後「使用しない」を選ぶと手札に加わる／非アクセルはそのまま手札へ
    const s = game("p1930-061-interactive-decline", true)
    const hanu = putSpirit(s, "p1", HANUSOLEM, 2, [SHIDO_ACCEL_HIGH])
    s.players.p1.deck = [PURPLE_ACCEL_DRAW, VANILLA]

    assert(handleAction(s, "p1", { type: "attack", instanceId: hanu.instanceId }) === null, "アタック")
    assert(s.pendingChoice?.kind === "card", `オープンカードのアクセル使用選択が出た (got ${s.pendingChoice?.kind})`)
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "使用を断る")
    assert(s.pendingChoice === null, "選択終了")
    assert(s.players.p1.hand.includes(PURPLE_ACCEL_DRAW), "断ったアクセルカードは手札に加わる")
    assert(!s.players.p1.tegamoto.includes(PURPLE_ACCEL_DRAW), "手元には置かれない")

    const s2 = game("p1930-061-non-accel", true)
    const hanu2 = putSpirit(s2, "p1", HANUSOLEM, 1)
    s2.players.p1.deck = [VANILLA, VANILLA]
    assert(handleAction(s2, "p1", { type: "attack", instanceId: hanu2.instanceId }) === null, "アタック")
    assert(s2.pendingChoice === null, "非アクセルなら確認なし")
    assert(s2.players.p1.hand.includes(VANILLA), "非アクセルは手札に加わる")
}

console.log("=== 5. BS42-086：四道アクセル後1ドロー（重複しない・アタック限定）／Lv2相手破壊時手元戻しで回復残存 ===")
{
    // 5a: アタックステップに四道スピリットのアクセル使用→2枚並んでいても1ドローのみ／非四道では不発
    const s = game("p1930-086-e1")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    putNexus(s, "p1", MAD_TEA, 0)
    putNexus(s, "p1", MAD_TEA, 0) // 2枚並べる（重複しない）
    s.players.p1.hand = [PURPLE_ACCEL_DRAW, SHIDO_ACCEL_LOW]
    enterP1Flash(s, atk.instanceId)

    assert(useAccelHand(s, "p1", 0) === null, "非四道アクセル使用")
    assert(s.players.p1.hand.length === 2, `美麗鬼アラ自身の1ドローのみ (got ${s.players.p1.hand.length})`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2 パス")
    const handBeforeShido = s.players.p1.hand.length
    assert(useAccelHand(s, "p1", 0) === null, "四道アクセル使用")
    assert(s.players.p1.hand.length === handBeforeShido, `1枚消費＋1ドロー（重複せず） (got ${s.players.p1.hand.length})`)
}
{
    // 5b: Lv2 疲労状態・手元1枚ありで相手の効果（BS37-005召喚時）による破壊→手元を手札に戻し回復状態で残る
    const s = game("p1930-086-e2")
    s.turnPlayer = "p2"
    s.phase = "main"
    const tea = putNexus(s, "p1", MAD_TEA, 2) // Lv2
    tea.isRested = true
    s.players.p1.tegamoto = [RED_ACCEL_FLASH]
    s.players.p2.hand = [NEXUS_BREAKER]

    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2がBS37-005召喚で相手ネクサス破壊")
    assert(s.players.p1.field.nexuses.some((n) => n.instanceId === tea.instanceId), "BS42-086はフィールドに残る")
    assert(!tea.isRested, "回復状態で残る")
    assert(s.players.p1.hand.includes(RED_ACCEL_FLASH), "手元のカードが手札に戻った")
    assert(s.players.p1.tegamoto.length === 0, "手元から減った")

    s.players.p2.hand = [NEXUS_BREAKER]
    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "手元なしで再度破壊")
    assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === tea.instanceId), "手元が無ければ破壊される")
}
{
    // 5c: 対話モードで BS42-086-e2 を断ると破壊される
    const s = game("p1930-086-e2-decline", true)
    s.turnPlayer = "p2"
    s.phase = "main"
    const tea = putNexus(s, "p1", MAD_TEA, 2)
    s.players.p1.tegamoto = [RED_ACCEL_FLASH]
    s.players.p2.hand = [NEXUS_BREAKER]

    assert(handleAction(s, "p2", { type: "summon", handIndex: 0 }) === null, "p2召喚")
    assert(s.pendingChoice?.kind === "option", `残存確認が出た (got ${s.pendingChoice?.kind})`)
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "残存を断る")
    assert(s.pendingChoice === null, "選択終了")
    assert(!s.players.p1.field.nexuses.some((n) => n.instanceId === tea.instanceId), "断ったので破壊された")
    assert(s.players.p1.tegamoto.includes(RED_ACCEL_FLASH), "手元は減っていない")
}

console.log("=== 6. 共通処理回帰：BS42-061のオープン使用に対しても BS41-RV008 の無効化が反応する ===")
{
    const s = game("p1930-vols-negate-open-accel", true)
    const hanu = putSpirit(s, "p1", HANUSOLEM, 2, [SHIDO_ACCEL_HIGH])
    putSpirit(s, "p2", VOLS, 2, [VANILLA]) // 相手アクセル無効化（Lv2・煌臨元1枚）
    s.players.p1.deck = [PURPLE_ACCEL_DRAW, VANILLA]

    assert(handleAction(s, "p1", { type: "attack", instanceId: hanu.instanceId }) === null, "BS42-061アタック")
    assert(s.pendingChoice?.kind === "card", "オープンカード使用選択")
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "アクセル使用を選択")
    assert(s.pendingChoice?.magicNegate?.accel !== undefined, `BS41-RV008の無効化確認が出た`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "無効にする" }) === null, "p2が無効化を承諾")
    assert(s.pendingChoice === null, "解決完了")
    assert(s.players.p1.hand.length === 0, "無効化されたので1ドローしない")
}

console.log("part1930 すべて通過 ✅")
