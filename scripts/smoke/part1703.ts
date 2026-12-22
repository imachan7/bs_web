// smoke パート1703（BS38 u02 / F1: openedBy sourceName＋砲撃無償召喚、F2: targetKindsGrant kidoBurstOnly、F3: BS38-007 破壊できなかったとき。BS38_QA.md Q6095-Q6108）
import {
    assert,
    createGame,
    createInstance,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const RINGTAIL = "BS38-002" // 丙獣リングテール（赤・コスト3・十冠/皇獣・openedBy リボル・ティーガ）
const HIGAN = "BS38-005" // 起導銃士ヒガン（赤・コスト5・起導者/家臣/武竜・kidoBurstOnly）
const BROS = "BS38-006" // 庚寅獣ブロス・ティーガ（赤・コスト6・十冠/皇獣/機獣・openedBy リボル・ティーガ）
const ZETTO = "BS38-007" // 剣皇武龍ゼットウ・ドラゴン（赤・コスト7・十冠/家臣/武竜・Sバースト）
const REVOL = "BS37-X01" // 寅の十二神皇リボル・ティーガ（赤・コスト7・神皇/皇獣/機獣・【封印】【砲撃】）
const OTHER_OPEN = "BS37-044" // 丁の恐竜機ディノニク・ウォーカー（白・コスト5・召喚時デッキ5枚オープン）
const ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・Lv3 BP6000）
const FORCE_CLOAK = "BS32-079" // フォースクローク（白・マジック・Sバースト：相手スピリット1体バウンス）
const MAOUJIN = "SD32-007" // 魔王刃（白・マジック・Sバースト＋thenPay flash：相手スピリット1体バウンス）
const ARMOR_RED = "BS36-031" // 乙機獣インドコテリウマー（白・Lv1 BP3000・【重装甲：赤/黄】）
const REVIVE = "BS37-053" // 美食の妖精ロゼット（黄・Lv2 BP4000・相手による破壊時にフィールドに残る）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(RINGTAIL).name === "丙獣リングテール" && getCard(RINGTAIL).family.includes("十冠"), "RINGTAILは丙獣リングテール")
    assert(getCard(HIGAN).name === "起導銃士ヒガン" && getCard(HIGAN).colors.includes("red"), "HIGANは起導銃士ヒガン")
    assert(getCard(BROS).name === "庚寅獣ブロス・ティーガ" && getCard(BROS).family.includes("十冠"), "BROSは庚寅獣ブロス・ティーガ")
    assert(getCard(ZETTO).name === "剣皇武龍ゼットウ・ドラゴン" && getCard(ZETTO).colors.includes("red"), "ZETTOは剣皇武龍ゼットウ・ドラゴン")
    assert(getCard(REVOL).name === "寅の十二神皇リボル・ティーガ", "REVOLは寅の十二神皇リボル・ティーガ")
    assert(getCard(OTHER_OPEN).name === "丁の恐竜機ディノニク・ウォーカー", "OTHER_OPENはディノニク・ウォーカー")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT).levels[0]?.bp === 6000, "ULTはLv3 BP6000のアルティメット")
    assert(getCard(FORCE_CLOAK).name === "フォースクローク" && getCard(FORCE_CLOAK).colors.includes("white"), "FORCE_CLOAKは白Sバーストマジック")
    assert(getCard(MAOUJIN).name === "魔王刃" && getCard(MAOUJIN).colors.includes("white"), "MAOUJINは白Sバーストマジック")
    assert(getCard(ARMOR_RED).name === "乙機獣インドコテリウマー", "ARMOR_REDは重装甲赤持ち")
    assert(getCard(REVIVE).name === "美食の妖精ロゼット", "REVIVEは破壊時残留持ち")
}

function game(seed: string, interactive = true): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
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

function answerConfirm(s: GameState, accept: boolean, label: string): void {
    const pending = s.pendingChoice
    assert(pending !== null && pending.kind === "option", `${label}: 確認待ちが出ている（実際: ${pending?.kind}）`)
    if (!pending) return
    const opt = pending.options?.[0]
    const err = handleAction(s, pending.pid, accept && opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" })
    assert(err === null, `${label}: 応答が受理される (${err ?? "ok"})`)
}

console.log("=== 1. F1 動く場面: リボル・ティーガの【砲撃】でオープンしたBS38-002を召喚宣言→ライフ減少後に無償召喚し、辞退したBS38-006は手札へ ===")
{
    const s = game("f1-revol-summon", true)
    const revol = putSpirit(s, "p1", REVOL, 2)
    s.players.p1.soulCore = { zone: "life" }
    s.players.p1.hand = []
    s.players.p1.deck = [RINGTAIL, BROS, VANILLA, VANILLA]
    const oppUlt = putUltimate(s, "p2", ULT, 1) // Lv3 BP6000（デッキから召喚された002の破壊範囲内）

    fireTrigger(s, "p1", revol, "onAttack")

    // ①【砲撃】発揮確認
    answerConfirm(s, true, "砲撃を発揮する")
    // ②1枚目 BS38-002 の無償召喚宣言：承諾
    assert(s.pendingChoice?.prompt.includes("丙獣リングテール") === true, `1枚目の召喚確認は丙獣リングテール（実際: ${s.pendingChoice?.prompt}）`)
    answerConfirm(s, true, "BS38-002を召喚宣言する")
    // ③2枚目 BS38-006 の無償召喚宣言：辞退
    assert(s.pendingChoice?.prompt.includes("庚寅獣ブロス・ティーガ") === true, `2枚目の召喚確認は庚寅獣ブロス・ティーガ（実際: ${s.pendingChoice?.prompt}）`)
    answerConfirm(s, false, "BS38-006は召喚を断る")

    // 召喚時のコア選択が出れば1個置く
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.prompt.includes("コア")) {
        answerConfirm(s, true, "BS38-002に置くコアを選択")
    }
    // 召喚時効果の対象選択が出れば oppUlt を選ぶ
    if (s.pendingChoice?.kind === "target") {
        const err = handleAction(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: oppUlt.instanceId })
        assert(err === null, `BS38-002召喚時効果の対象選択 (${err ?? "ok"})`)
    }

    assert(s.players.p2.life === 3, `十冠2枚で相手ライフが5→3（実際: ${s.players.p2.life}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === RINGTAIL), "BS38-002がコストを支払わずに召喚された")
    assert(!s.players.p1.hand.includes(RINGTAIL), "BS38-002は手札に入っていない")
    assert(s.players.p1.hand.includes(BROS) && !s.players.p1.field.spirits.some((sp) => sp.cardId === BROS), "辞退したBS38-006は手札に加わった")
    assert(s.players.p2.field.ultimates.length === 0, "デッキから召喚されたBS38-002の召喚時効果でBP6000アルティメットを破壊できた")
    assert(s.revealedCards === undefined, "公開ゾーンが空になっている")
}

console.log("=== 2. F1 動かない場面: リボル・ティーガ以外のデッキオープンではBS38-002/006の無償召喚宣言は出ない ===")
{
    const s = game("f1-other-open", true)
    const other = putSpirit(s, "p1", OTHER_OPEN, 1)
    s.players.p1.hand = []
    s.players.p1.deck = [RINGTAIL, BROS, VANILLA, VANILLA, VANILLA, VANILLA]

    fireSummonTrigger(s, "p1", other)
    // ディノニク・ウォーカーの任意召喚時効果を承諾
    answerConfirm(s, true, "ディノニク・ウォーカー召喚時効果を発揮")

    // 召喚宣言は出ず、BS38-002/006は場に出ない（トラッシュへ）
    assert(s.pendingChoice === null, `リボル・ティーガ以外のオープンでは召喚宣言待ちにならない（実際: ${s.pendingChoice?.prompt ?? "なし"}）`)
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === RINGTAIL || sp.cardId === BROS), "BS38-002/006は召喚されない")
    assert(s.players.p1.trashCards.includes(RINGTAIL) && s.players.p1.trashCards.includes(BROS), "オープンされたBS38-002/006はトラッシュへ置かれた")
}

console.log("=== 3. F2 動く場面: ヒガンがいる状態で【起導】発動したSバーストは相手アルティメットも対象にできる ===")
{
    const s = game("f2-kido-hit", false)
    const higan = putSpirit(s, "p1", HIGAN, 3) // Lv2
    s.players.p1.soulCore = { zone: "instance", instanceId: higan.instanceId }
    placeBurst(s, "p1", FORCE_CLOAK)
    putUltimate(s, "p2", ULT, 1) // 相手の場はアルティメットのみ

    fireTrigger(s, "p1", higan, "onAttack")

    assert(s.players.p2.field.ultimates.length === 0, "【起導】で発動したフォースクロークのバースト効果で相手アルティメットを手札に戻せた")
    assert(s.players.p2.hand.includes(ULT), "相手アルティメットが手札に戻っている")
}

console.log("=== 4. F2 動かない場面①: ヒガンがいても通常発動のバーストではアルティメットを対象にできない ===")
{
    const s = game("f2-normal-burst", false)
    putSpirit(s, "p1", HIGAN, 1)
    placeBurst(s, "p1", FORCE_CLOAK)
    putUltimate(s, "p2", ULT, 1)

    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })

    assert(s.players.p2.field.ultimates.length === 1, "通常発動のフォースクロークでは相手アルティメットを手札に戻せない")
    assert(s.players.p1.burst === null, "フォースクローク自体は発動済み")
}

console.log("=== 5. F2 動かない場面②: 【起導】後にコストを支払って発揮するフラッシュ効果ではアルティメットを対象にできない（Q6104） ===")
{
    const s = game("f2-kido-thenpay", true)
    const higan = putSpirit(s, "p1", HIGAN, 3) // Lv2
    s.players.p1.soulCore = { zone: "instance", instanceId: higan.instanceId }
    s.players.p1.reserve = 10
    placeBurst(s, "p1", MAOUJIN)
    putUltimate(s, "p2", ULT, 1) // 相手の場はアルティメットのみ

    fireTrigger(s, "p1", higan, "onAttack")

    // ①【起導】発揮確認
    answerConfirm(s, true, "ヒガンの起導を発揮する")
    // ②コスト支払い・フラッシュ効果発揮の確認をすべて承諾（target 待ちが出ないことを確認）
    let guard = 0
    while (s.pendingChoice !== null && guard++ < 5) {
        assert(s.pendingChoice.kind !== "target", `フラッシュ効果でアルティメット対象待ちにならない（実際: ${s.pendingChoice.prompt}）`)
        if (s.pendingChoice.kind === "option") {
            answerConfirm(s, true, `オプション選択(${guard}): ${s.pendingChoice.prompt}`)
        } else {
            break
        }
    }
    assert(s.pendingChoice === null, `フラッシュ効果解決後に選択待ちが残らない（実際: ${s.pendingChoice?.kind ?? "なし"}）`)
    assert(s.players.p2.field.ultimates.length === 1, "Q6104: 魔王刃のフラッシュ効果では相手アルティメットを手札に戻せない")
}

console.log("=== 6. F3 動く場面①: BS38-007 破壊対象0体なら相手ライフが減り無償召喚される（Q6107） ===")
{
    const s = game("f3-empty", false)
    placeBurst(s, "p1", ZETTO)
    s.players.p2.life = 5

    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })

    assert(s.players.p2.life === 4, `破壊対象なし→相手ライフ5→4（実際: ${s.players.p2.life}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZETTO), "BS38-007が無償召喚された")
}

console.log("=== 7. F3 動く場面②: BS38-007 重装甲赤のみで破壊できなかったとき相手ライフが減り無償召喚される（Q6107） ===")
{
    const s = game("f3-armor", false)
    placeBurst(s, "p1", ZETTO)
    putSpirit(s, "p2", ARMOR_RED, 1) // Lv1 BP3000・重装甲赤
    s.players.p2.life = 5

    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })

    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === ARMOR_RED), "重装甲赤のスピリットは破壊されず残る")
    assert(s.players.p2.life === 4, `重装甲で破壊できなかった→相手ライフ5→4（実際: ${s.players.p2.life}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZETTO), "BS38-007が無償召喚された")
}

console.log("=== 8. F3 動かない場面: BS38-007 破壊後に効果でフィールドに残られたときは相手ライフが減らない（Q6108） ===")
{
    const s = game("f3-revive", false)
    placeBurst(s, "p1", ZETTO)
    putSpirit(s, "p2", REVIVE, 2) // Lv2 BP4000・相手による破壊時にフィールドに残る
    s.players.p2.life = 5

    resolveAction(s, "p2", null, { type: "lifeCrush", count: 1, dest: "reserve" })

    assert(s.players.p2.field.spirits.some((sp) => sp.cardId === REVIVE), "破壊時効果でロゼットはフィールドに残った")
    assert(s.players.p2.life === 5, `Q6108: 破壊後に残られただけなので相手ライフは5のまま減らない（実際: ${s.players.p2.life}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZETTO), "BS38-007が無償召喚された")
}

console.log("part1703 OK")
