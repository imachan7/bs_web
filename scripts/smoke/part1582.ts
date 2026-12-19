// smoke パート1582（BS39-X01 超・十二神皇エグゼシードF：【超封印】・【炎走破】Q6273〜6281）
import {
    assert,
    createGame,
    createInstance,
    currentLevel,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { spiritHasLabeledKeyword } from "../../shared/rules/keywordState"

const TARGET = "BS39-X01" // 超・十二神皇エグゼシードF（赤・コスト8・神皇/皇獣）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・BP1000）
const NO_EFFECT_DESTROY = "BS25-003" // 生還者ネオ・アーク（赤・コスト3・BP3000・相手の効果で破壊されない）
const REMAIN_ON_DESTROY = "BS25-009" // 冥騎獅アロケイン（紫・コスト1・Lv2 BP2000・破壊時手札の紫スピリット破棄で疲労残存）
const SUPER_ARMOR_RED = "BS25-033" // 運命姫神ヴェルザンディ（白・コスト5・BP4000・【超装甲：赤/紫】）
const FLAME_TEMPEST = "BS01-122" // フレイムテンペスト（赤・フラッシュ：BP3000以下のスピリットすべてを破壊）
const LIFE_CHAIN = "BS02-099" // ライフチェイン（緑・フラッシュ：自分のスピリット1体を破壊）
const IMAJIN = "BS39-054" // 異魔神ブレイヴ（白・ブレイヴ・BP3000・スピリット状態でアタック/ブロック不可）
const BAKU_MAJIN = "BS38-CP03" // 爆魔神（赤・異魔神ブレイヴ・合体アタック時BP5000以下1体破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    const c = getCard(TARGET)
    assert(c.name === "超・十二神皇エグゼシードF" && c.type === "spirit" && c.cost === 8, "TARGETはBS39-X01")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはロクケラトプス")
    assert(getCard(NO_EFFECT_DESTROY).name === "生還者ネオ・アーク", "NO_EFFECT_DESTROYはBS25-003")
    assert(getCard(REMAIN_ON_DESTROY).name === "冥騎獅アロケイン", "REMAIN_ON_DESTROYはBS25-009")
    assert(getCard(SUPER_ARMOR_RED).name === "運命姫神ヴェルザンディ", "SUPER_ARMOR_REDはBS25-033")
    assert(getCard(FLAME_TEMPEST).name === "フレイムテンペスト", "FLAME_TEMPESTはBS01-122")
    assert(getCard(LIFE_CHAIN).name === "ライフチェイン", "LIFE_CHAINはBS02-099")
    assert(getCard(IMAJIN).type === "brave", "IMAJINはブレイヴ")
    assert(getCard(BAKU_MAJIN).name === "爆魔神", "BAKU_MAJINはBS38-CP03")
}

function game(seed: string, interactive = false, sealed = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.soulCore = sealed ? { zone: "life" } : { zone: "reserve" }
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

function closeFlash(s: GameState): void {
    while (s.isFlashTiming) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

function acceptConfirm(s: GameState, pid: PlayerId): void {
    const opt = s.pendingChoice?.options?.[0]
    assert(opt !== undefined, `確認選択肢がある（${pid}）`)
    if (opt === undefined) return
    assert(handleAction(s, pid, { type: "resolveChoice", option: opt }) === null, `確認で「${opt}」を選ぶ`)
}

console.log("=== 0. 【超封印】と【炎走破】ラベルの確認 ===")
{
    const s = game("chou-fuuin", false, false)
    const me = put(s, "p1", TARGET, 2) // Lv1（通常コア1＋ソウルコア1）
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    refreshLevelAsOverrides(s)
    assert(currentLevel(me).level === 1, "アタック前はLv1")
    assert(!spiritHasLabeledKeyword(s, "p1", me, "ensouha"), "Lv1では【炎走破】ラベルを持たない")
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert((s.players.p1.soulCore as { zone: string }).zone === "life", "【超封印】でソウルコアがライフへ移る")
    assert(currentLevel(me).level === 4, "【超封印】で最高Lv（Lv4）扱いになる（Q6271）")
    assert(effectiveBp(s, "p1", me) === 35000, "Lv4なのでBP35000")
    assert(spiritHasLabeledKeyword(s, "p1", me, "ensouha"), "Lv4なので【炎走破】ラベルを持つ")
}

console.log("=== 1. Q6273: 指定アタックしたがブロック前にアタック時効果で指定先が破壊されブロックされなかった→不発 ===")
{
    const s = game("q6273", true, true)
    const me = put(s, "p1", TARGET, 3) // Lv2
    const brave = put(s, "p1", BAKU_MAJIN, 0)
    // メインステップで爆魔神を合体（アタック時に炎走破と同時発揮する破壊効果を持たせる）
    assert(handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: me.instanceId }) === null, "Q6273: 爆魔神を合体")
    if (s.pendingChoice?.kind === "option") acceptConfirm(s, "p1") // 異魔神の左/右合体選択
    const oppA = put(s, "p2", VANILLA, 1)
    const oppB = put(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    // 同時発揮の解決順選択が出たら【炎走破】（BS39-X01）を先に選ぶ
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.some((o) => o.includes("エグゼシード"))) {
        const idx = s.pendingChoice.options.findIndex((o) => o.includes("エグゼシード"))
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[idx]! }) === null, "Q6273: 炎走破を先に解決")
    }
    // 【炎走破】の発揮確認 → はい
    acceptConfirm(s, "p1")
    // 破壊対象選択 → oppA を選ぶ（1体目破壊）
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) === null, "Q6273: oppAを破壊対象に選ぶ")
    // 指定アタック対象選択 → oppB を選ぶ
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }) === null, "Q6273: oppBを指定アタック")
    // 続けて爆魔神の合体アタック時効果が解決し、ブロック確定前に指定先の oppB を破壊する
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }) === null, "Q6273: 爆魔神でoppBを破壊")
    }
    // 指定先が消えたためブロック未成立でフラッシュ①へ
    closeFlash(s)
    assert(s.battle !== null && s.battle.blockerInstanceId === null, "Q6273: ブロック未成立")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "Q6273: ライフで受ける")
    assert(s.battle === null, "Q6273: バトル終了")
    // エグゼシードF(赤2)＋爆魔神(赤1)＝3点のみ減少（5→2）。炎走破が誤発動していればさらに2点減って0になる
    assert(s.players.p2.life === 2, `Q6273: ブロックされていないので炎走破は不発、アタックの3点のみ減少 5→2（実際: ${s.players.p2.life}）`)
}

console.log("=== 2. Q6274: ブロック成立後のフラッシュでブロッカーが破壊された→ライフを減らせる ===")
{
    const s = game("q6274", true, true)
    const me = put(s, "p1", TARGET, 3) // Lv2
    const oppA = put(s, "p2", VANILLA, 1)
    const oppB = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [FLAME_TEMPEST]

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    acceptConfirm(s, "p1")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) // oppA破壊（1体目）
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }) // oppB指定アタック → 即ブロック成立・フラッシュ②へ
    assert(s.battle?.blockerInstanceId === oppB.instanceId, "Q6274: oppBで強制ブロック成立")
    // フラッシュ②で p1 がフレイムテンペストを使い、ブロッカー oppB を破壊（2体目）
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "Q6274: p1がブロッカー破壊")
    closeFlash(s)
    assert(s.battle === null, "Q6274: バトル終了")
    assert(s.players.p2.life === 3, `Q6274: 破壊した2体ぶん相手ライフが減る 5→3（実際: ${s.players.p2.life}）`)
}

console.log("=== 3. Q6275: 自分の効果で自分の別スピリットを破壊した→減らすライフの数が増える ===")
{
    const s = game("q6275", true, true)
    const me = put(s, "p1", TARGET, 3) // Lv2
    const myAlly = put(s, "p1", VANILLA, 1)
    const oppA = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [LIFE_CHAIN]

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    acceptConfirm(s, "p1")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "Q6275: 破壊は0体を選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) === null, "Q6275: oppAを指定アタック")
    assert(s.battle?.blockerInstanceId === oppA.instanceId, "Q6275: oppAでブロック成立")
    // フラッシュ②で p1 がライフチェインで自分の myAlly を破壊（1体目）
    if (s.priorityPlayer === "p2") handleAction(s, "p2", { type: "pass" })
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "Q6275: ライフチェイン使用")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: myAlly.instanceId }) === null, "Q6275: 自スピリットを破壊対象に選ぶ")
    // フラッシュ②を閉じて BP比べで oppA を破壊（2体目）
    closeFlash(s)
    assert(s.battle === null, "Q6275: バトル終了")
    assert(s.players.p2.life === 3, `Q6275: 自分の効果で破壊した自スピリット1＋BP比べ1＝2点減少 5→3（実際: ${s.players.p2.life}）`)
}

console.log("=== 4. Q6276: 相手の効果で自分の別スピリットが破壊された→減らすライフの数は増えない ===")
{
    const s = game("q6276", true, true)
    const me = put(s, "p1", TARGET, 3) // Lv2
    put(s, "p1", VANILLA, 1)
    const oppA = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [FLAME_TEMPEST]

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    acceptConfirm(s, "p1")
    handleAction(s, "p1", { type: "resolveChoice" }) // 0体破壊
    handleAction(s, "p1", { type: "resolveChoice", instanceId: oppA.instanceId }) // oppA指定アタック → 即ブロック成立
    assert(s.battle?.blockerInstanceId === oppA.instanceId, "Q6276: oppAでブロック成立")
    // フラッシュ②で p2 がフレイムテンペストを使用（p2の効果で自スピリットとoppAが両方破壊される）
    assert(handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "Q6276: 相手がフレイムテンペスト使用")
    closeFlash(s)
    assert(s.battle === null, "Q6276: バトル終了")
    assert(s.players.p2.life === 5, `Q6276: 相手の効果による破壊は数えずライフ減らない 5→5（実際: ${s.players.p2.life}）`)
}

console.log("=== 5. Q6277: 【超装甲：赤】しかおらず指定アタック不可→通常ブロックされてもライフ減らない ===")
{
    const s = game("q6277", false, true)
    const me = put(s, "p1", TARGET, 3) // Lv2
    const oppArmor = put(s, "p2", SUPER_ARMOR_RED, 1) // 【超装甲：赤/紫】

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.battle?.directedTargetInstanceId === undefined && s.battle?.blockerInstanceId === null, "Q6277: 超装甲：赤のため指定アタックできない")
    closeFlash(s)
    // 相手が通常ブロックする
    assert(handleAction(s, "p2", { type: "block", instanceId: oppArmor.instanceId }) === null, "Q6277: 相手が通常ブロック")
    closeFlash(s)
    assert(s.battle === null, "Q6277: バトル終了")
    assert(s.players.p2.life === 5, `Q6277: 指定アタックできていないので通常ブロックで破壊してもライフは減らない 5→5（実際: ${s.players.p2.life}）`)
}

console.log("=== 6. Q6279: 効果で破壊されないスピリットのみ→0体破壊＋指定アタックで発揮する ===")
{
    const s = game("q6279", false, true)
    const me = put(s, "p1", TARGET, 3) // Lv2
    const oppGuard = put(s, "p2", NO_EFFECT_DESTROY, 1) // 相手の効果で破壊されない・BP3000
    oppGuard.isRested = true // 疲労状態でも強制ブロック（Q6272）

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    // 指定アタックのブロック確定はアタック時効果の直後に自動で成立する
    assert(s.battle?.blockerInstanceId === oppGuard.instanceId, "Q6272/Q6279: 0体破壊でも疲労状態の相手を指定アタックし強制ブロック成立")
    closeFlash(s)
    assert(s.battle === null, "Q6279: バトル終了")
    assert(s.players.p2.life === 4, `Q6279: BP比べで破壊した1体ぶんライフが減る 5→4（実際: ${s.players.p2.life}）`)
}

console.log("=== 7. Q6281: 破壊されたがフィールドに残ったスピリットは数えない ===")
{
    const s = game("q6281", true, true)
    const me = put(s, "p1", TARGET, 3) // Lv2
    const oppRemain = put(s, "p2", REMAIN_ON_DESTROY, 2) // Lv2: 破壊時手札の紫スピリット破棄で疲労残存
    const oppB = put(s, "p2", VANILLA, 1)
    s.players.p2.hand = [REMAIN_ON_DESTROY] // 紫のスピリットカード（残存コスト用）

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    acceptConfirm(s, "p1")
    // oppRemain を破壊対象に選ぶ（破壊待機に入る）
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppRemain.instanceId }) === null, "Q6281: oppRemainを破壊対象に選ぶ")
    // 同じ効果の続き：指定アタック対象 → oppB を選ぶ
    assert(s.pendingChoice?.kind === "target", "Q6281: 指定アタック対象の選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }) === null, "Q6281: oppBを指定アタック")
    // 効果解決後、破壊待機中の oppRemain の破壊時残存効果が発火 → はい（手札の紫スピリットを破棄してフィールドに残る）
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "Q6281: 残存効果の選択が出る")
    if (s.pendingChoice?.kind === "option") {
        acceptConfirm(s, "p2")
    }
    if (s.pendingChoice?.kind === "card") {
        assert(handleAction(s, "p2", { type: "resolveChoice", cardIndex: 0 }) === null, "Q6281: 紫スピリットを破棄して残存")
    }
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRemain.instanceId), "Q6281: oppRemainはフィールドに残った")
    assert(s.battle?.blockerInstanceId === oppB.instanceId, "Q6281: oppBで強制ブロック成立")
    closeFlash(s)
    assert(s.battle === null, "Q6281: バトル終了")
    assert(s.players.p2.life === 4, `Q6281: フィールドに残ったoppRemainは数えず、BP比べのoppB 1体ぶんのみ減少 5→4（実際: ${s.players.p2.life}）`)
}

console.log("=== 8. Q6278補足: ブレイヴの破壊は数えない ===")
{
    const s = game("q6278-brave", true, true)
    const me = put(s, "p1", TARGET, 3) // Lv2
    const oppBrave = put(s, "p2", IMAJIN, 1) // スピリット状態のブレイヴ（BP3000）
    const oppB = put(s, "p2", VANILLA, 1)

    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    acceptConfirm(s, "p1")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppBrave.instanceId }) === null, "Q6278: ブレイヴを破壊対象に選ぶ")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppB.instanceId }) === null, "Q6278: oppBを指定アタック")
    assert(s.battle?.blockerInstanceId === oppB.instanceId, "Q6278: oppBで強制ブロック成立")
    closeFlash(s)
    assert(s.battle === null, "Q6278: バトル終了")
    assert(s.players.p2.life === 4, `Q6278: ブレイヴは数えず、BP比べのoppB 1体ぶんのみ減少 5→4（実際: ${s.players.p2.life}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1582）")
