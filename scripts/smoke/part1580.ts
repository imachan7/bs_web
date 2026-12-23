// smoke パート1580（BS37-X01 寅の十二神皇リボル・ティーガ・BS37-003 甲獣キャノン・ピューマ：【砲撃】とオープン枚数+1。STAGE4_KEYWORDS.md・BS37_QA.md Q5980-Q5981・Q6063）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireTrigger,
    getCard,
    handleAction,
    hasKeyword,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instColors } from "../../shared/rules"

const X01 = "BS37-X01" // 寅の十二神皇リボル・ティーガ（赤・スピリット・コスト7・神皇/皇獣/機獣）
const PUMA = "BS37-003" // 甲獣キャノン・ピューマ（赤・スピリット・コスト3・十冠/皇獣/機獣）
const SHINOU = "BS38-X05" // 子の十二神皇マウチュー（黄・スピリット・コスト2・神皇）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(X01).name === "寅の十二神皇リボル・ティーガ" && getCard(X01).type === "spirit", "X01は寅の十二神皇リボル・ティーガ")
    assert(getCard(PUMA).name === "甲獣キャノン・ピューマ" && getCard(PUMA).type === "spirit", "PUMAは甲獣キャノン・ピューマ")
    assert(getCard(SHINOU).name === "子の十二神皇マウチュー" && getCard(SHINOU).family.includes("神皇"), "SHINOUは系統：神皇")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(hasKeyword(X01, "fuuin"), "X01は【封印】を持つ")
    assert(hasKeyword(X01, "hogeki"), "X01は【砲撃】を持つ")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function answerConfirm(s: GameState, accept: boolean): void {
    assert(s.pendingChoice?.kind === "option", `確認待ちが出ている（実際: ${s.pendingChoice?.kind}）`)
    const choice = s.pendingChoice!
    const opt = choice.options?.[0]
    handleAction(s, choice.pid, accept && opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
}

console.log("=== 1. X01 ①【封印】アタック時：自身のソウルコアをライフへ置ける／断れる ===")
{
    const s = game("x01-fuuin-yes", false)
    const x01 = put(s, "p1", X01, 2)
    s.players.p1.life = 5
    s.players.p1.soulCore = { zone: "instance", instanceId: x01.instanceId }
    fireTrigger(s, "p1", x01, "onAttack")
    assert((s.players.p1.soulCore as { zone: string }).zone === "life", "アタック時【封印】でソウルコアがライフへ移る")
    assert(s.players.p1.life === 6 && x01.cores === 1, "ライフ+1・X01上のコア-1")

    const s2 = game("x01-fuuin-no", true)
    const x01b = put(s2, "p1", X01, 2)
    s2.players.p1.life = 5
    s2.players.p1.soulCore = { zone: "instance", instanceId: x01b.instanceId }
    fireTrigger(s2, "p1", x01b, "onAttack")
    answerConfirm(s2, false)
    assert(s2.players.p1.soulCore.zone === "instance", "【封印】を断るとソウルコアはスピリット上に残る")
    assert(s2.players.p1.life === 5 && x01b.cores === 2, "ライフ・コア変化なし")
}

console.log("=== 2. X01 ②【封印中】【砲撃】神皇/十冠2枚で2点減り、オープンした2枚が手札に入る ===")
{
    const s = game("hogeki-hit2", false)
    const x01 = put(s, "p1", X01, 3) // Lv2 (BP 17000)
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.hand = []
    s.players.p1.deck = [SHINOU, PUMA, VANILLA, VANILLA]
    s.players.p2.life = 5
    s.players.p2.reserve = 4
    s.players.p2.soulCore = { zone: "reserve" }

    fireTrigger(s, "p1", x01, "onAttack")

    assert(s.players.p2.life === 3, "神皇1枚＋十冠1枚の計2枚で相手ライフが5→3（2点減少）")
    assert(s.players.p2.reserve === 6, "相手リザーブに2個置かれた（4→6）")
    assert(s.players.p1.hand.length === 2 && s.players.p1.hand.includes(SHINOU) && s.players.p1.hand.includes(PUMA), "オープンした2枚がすべて手札に入った")
    assert(s.revealedCards === undefined, "公開ゾーンは空になっている")
    assert(effectiveBp(s, "p1", x01) === 17000, "ライフが減ったので③のBP+10000は発動しない")
}

console.log("=== 3. X01 ②＋③ 0枚なら減らず③で赤すべて+10000／Lv1では付かない／未封印・辞退は不発 ===")
{
    // Lv2・封印中・0枚ヒット → 赤すべて+10000（黄には付かない）
    const s = game("hogeki-miss-lv2", false)
    const x01 = put(s, "p1", X01, 3) // Lv2 (BP 17000)
    const redAlly = put(s, "p1", VANILLA, 1) // 赤 (BP 1000)
    const yellowAlly = put(s, "p1", SHINOU, 1) // 黄 (BP 2000)
    const redBase = effectiveBp(s, "p1", redAlly)
    const yellowBase = effectiveBp(s, "p1", yellowAlly)
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.hand = []
    s.players.p1.deck = [VANILLA, VANILLA, SHINOU]
    s.players.p2.life = 5

    fireTrigger(s, "p1", x01, "onAttack")

    assert(s.players.p2.life === 5, "神皇/十冠0枚なので相手ライフは減らない")
    assert(s.players.p1.hand.length === 2, "0枚ヒットでもオープンした2枚は手札に入る")
    assert(effectiveBp(s, "p1", x01) === 27000, "③Lv2: 自身（赤）がBP+10000（17000→27000）")
    assert(effectiveBp(s, "p1", redAlly) === redBase + 10000, "③Lv2: 他の赤スピリットもBP+10000")
    assert(effectiveBp(s, "p1", yellowAlly) === yellowBase, "③Lv2: 赤以外のスピリットにはBP+10000は付かない")

    // Lv1・封印中・0枚ヒット → ③は付かない
    const s2 = game("hogeki-miss-lv1", false)
    const x01Lv1 = put(s2, "p1", X01, 1) // Lv1 (BP 10000)
    s2.players.p1.soulCore = { zone: "life" }
    s2.players.p1.hand = []
    s2.players.p1.deck = [VANILLA, VANILLA]
    s2.players.p2.life = 5

    fireTrigger(s2, "p1", x01Lv1, "onAttack")

    assert(s2.players.p2.life === 5, "Lv1でも0枚なら相手ライフは減らない")
    assert(s2.players.p1.hand.length === 2, "オープンした2枚は手札に入る")
    assert(effectiveBp(s2, "p1", x01Lv1) === 10000, "Lv1では③のBP+10000は付かない")

    // 未封印 → 【砲撃】自体が発動しない
    const s3 = game("hogeki-unsealed", false)
    const x01Unsealed = put(s3, "p1", X01, 3)
    s3.players.p1.soulCore = { zone: "reserve" }
    s3.players.p1.hand = []
    s3.players.p1.deck = [SHINOU, SHINOU, VANILLA]
    s3.players.p2.life = 5

    fireTrigger(s3, "p1", x01Unsealed, "onAttack")

    assert(s3.players.p2.life === 5 && s3.players.p1.hand.length === 0, "未封印では【砲撃】は発動しない")
    assert(effectiveBp(s3, "p1", x01Unsealed) === 17000, "未封印では③も発動しない")

    // 任意辞退 → 【砲撃】を断ればオープンも③も起きない
    const s4 = game("hogeki-decline", true)
    const x01Dec = put(s4, "p1", X01, 3)
    s4.players.p1.soulCore = { zone: "life" }
    s4.players.p1.hand = []
    s4.players.p1.deck = [VANILLA, VANILLA]
    s4.players.p2.life = 5

    fireTrigger(s4, "p1", x01Dec, "onAttack")
    answerConfirm(s4, false)

    assert(s4.players.p1.hand.length === 0 && s4.players.p1.deck.length === 2, "【砲撃】を断るとオープンしない")
    assert(effectiveBp(s4, "p1", x01Dec) === 17000, "【砲撃】を断ると③のBP+10000も発動しない")
}

console.log("=== 4. BS37-003 甲獣キャノン・ピューマ：①白扱い・②アタック/ブロック時ドロー・③【砲撃】3枚オープン ===")
{
    // ① 白としても扱う（Q5980）＆ ② アタック/ブロック時1ドロー
    const s = game("puma-basic", false)
    const puma = put(s, "p1", PUMA, 1)
    const colors = instColors(puma)
    assert(colors.includes("red") && colors.includes("white"), "Q5980: キャノン・ピューマは赤であると同時に白としても扱う")

    const handBefore = s.players.p1.hand.length
    fireTrigger(s, "p1", puma, "onAttack")
    assert(s.players.p1.hand.length === handBefore + 1, "アタック時に1枚ドローする")
    fireTrigger(s, "p1", puma, "onBlock")
    assert(s.players.p1.hand.length === handBefore + 2, "ブロック時に1枚ドローする")

    // ③ 封印時 Lv2 で場にいると【砲撃】が3枚オープンになる
    const s2 = game("puma-hogeki3", false)
    const x01 = put(s2, "p1", X01, 3)
    put(s2, "p1", PUMA, 2) // Lv2
    s2.players.p1.soulCore = { zone: "life" }
    s2.players.p1.hand = []
    s2.players.p1.deck = [SHINOU, PUMA, X01, VANILLA]
    s2.players.p2.life = 5
    s2.players.p2.soulCore = { zone: "reserve" }
    s2.phase = "attack" // 3枚にする効果は『自分のアタックステップ』限定

    fireTrigger(s2, "p1", x01, "onAttack")

    assert(s2.players.p1.hand.length === 3, "BS37-003(Lv2・封印時)が場にいるので3枚オープンして3枚とも手札に入る")
    assert(s2.players.p2.life === 2, "3枚とも神皇/十冠なので相手ライフが5→2（3点減少）")

    // ③ Lv1 のキャノン・ピューマでは2枚のまま
    const s3 = game("puma-lv1", false)
    const x01b = put(s3, "p1", X01, 3)
    put(s3, "p1", PUMA, 1) // Lv1
    s3.players.p1.soulCore = { zone: "life" }
    s3.players.p1.hand = []
    s3.players.p1.deck = [SHINOU, PUMA, X01, VANILLA]
    s3.players.p2.life = 5
    s3.players.p2.soulCore = { zone: "reserve" }

    fireTrigger(s3, "p1", x01b, "onAttack")

    assert(s3.players.p1.hand.length === 2, "BS37-003がLv1なら2枚オープンのまま")
    assert(s3.players.p2.life === 3, "2枚なので相手ライフは5→3（2点減少）")
}

console.log("すべてのチェックに合格しました 🎉（part1580）")
