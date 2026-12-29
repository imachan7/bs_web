// smoke パート2161（BS49 u05b：F49-1・F49-6・F49-11・F49-21・F49-24・F49-25。BS49-024・055・067・090）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import type { EffectAction } from "../../server/src/type"
import { countSymbols } from "../../shared/rules/symbols"

const BERIOX = "BS49-024" // 魔界騎士ベリオクス（紫・コスト8・煌臨：紫＆コスト6以上）
const TIGERLILY = "BS49-055" // 神華の妖精タイガーリリィ（黄・コスト4）
const KAIEN = "BS49-067" // カイエンハイドラ（青/赤・コスト5・海首）
const ISHVARA = "BS49-090" // イシュバラシュート（紫・マジック・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_HIGH = "BS01-X01" // 龍皇ジークフリード（赤・コスト6・非紫）
const PURPLE_LOW = "BS01-031" // デス・ハーデス（紫・コスト3・呪鬼）
const DESPERADO = "BS01-X02" // 魔界七将デスペラード（紫・コスト8・召喚時コアシュート）
const BEELZEBEAT = "BS06-X22" // 魔界七将ベルゼビート（紫・コスト7・召喚時）
const DESFERMION = "BS45-X02" // 魔界神デスフェルミオン（紫・コスト9・BP10000）
const SUMMON_BURST = "BS14-010" // 相手の『このスピリット/ブレイヴの召喚時』発揮後バースト
const YELLOW_M3 = "BS19-109" // エンジェリックプレッシャー（黄・コスト3・フラッシュ：相手スピリット1体BP-3000）
const YELLOW_M_HIGH = "BS48-095" // 黄・コスト5以上のマジック
const WHITE_M4 = "BS01-144" // サイレントウォール（白・コスト4・フラッシュ）
const KYOKA_STOP = "BS21-053" // Lv2：opponentKyokaSuppressed
const CHIRYU_SP = "BS49-003" // ディモルフォノスケ（赤・コスト3・地竜）
const KAISHU_SP = "BS49-065" // 海爪竜ツバサノジョウ（青・コスト4・海首）
const ULTIMATE_A = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const IMMUNE_ULT = "BS49-075" // エジットの天使シャマエル（黄・アルティメット・相手手元ありで相手効果耐性）
const HEAVY_PURPLE = "BS19-X04" // 【重装甲：赤/紫/白】持ちスピリット

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BERIOX).name === "魔界騎士ベリオクス" && getCard(BERIOX).type === "spirit", "BS49-024確認")
    assert(getCard(TIGERLILY).name === "神華の妖精タイガーリリィ" && getCard(TIGERLILY).type === "spirit", "BS49-055確認")
    assert(getCard(KAIEN).name === "カイエンハイドラ" && getCard(KAIEN).type === "spirit", "BS49-067確認")
    assert(getCard(ISHVARA).name === "イシュバラシュート" && getCard(ISHVARA).type === "magic", "BS49-090確認")
    assert(getCard(RED_HIGH).colors.includes("red") && !getCard(RED_HIGH).colors.includes("purple") && getCard(RED_HIGH).cost >= 6, "BS01-X01は非紫コスト6以上")
    assert(getCard(YELLOW_M3).colors.includes("yellow") && getCard(YELLOW_M3).cost <= 4, "BS19-109はコスト4以下黄マジック")
    assert(getCard(YELLOW_M_HIGH).colors.includes("yellow") && getCard(YELLOW_M_HIGH).cost >= 5, "BS48-095はコスト5以上黄マジック")
    assert(getCard(WHITE_M4).colors.includes("white") && getCard(WHITE_M4).cost <= 4, "BS01-144はコスト4以下白マジック")
    assert(getCard(CHIRYU_SP).family.includes("地竜") && getCard(CHIRYU_SP).type === "spirit", "BS49-003は地竜スピリット")
    assert(getCard(KAISHU_SP).family.includes("海首") && getCard(KAISHU_SP).type === "spirit", "BS49-065は海首スピリット")
    assert(getCard(ULTIMATE_A).type === "ultimate" && getCard(IMMUNE_ULT).type === "ultimate", "アルティメット確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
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

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 3): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function setFlash(s: GameState, pid: PlayerId): void {
    s.phase = "attack"
    s.isFlashTiming = true
    s.priorityPlayer = pid
}

// =============================================================================
// 1. BS49-024 魔界騎士ベリオクス（F49-11）
// =============================================================================
console.log("=== 1-1. BS49-024-e1/e2/e3: 煌臨・1コスト2体召喚・Lv2-3で召喚時効果もバースト抑止 ===")
{
    const s = game("bs49-024-ok")
    setFlash(s, "p1")
    // 煌臨元：紫コスト7（コア2個＝ベリオクスLv2維持）
    const base = putSpirit(s, "p1", BEELZEBEAT, 2)
    s.players.p1.hand = [BERIOX]
    s.players.p1.trashCards = [BEELZEBEAT, DESFERMION, PURPLE_LOW]
    s.players.p1.reserve = 10
    // 相手場にコア2のスピリットと、召喚時発揮後バーストをセット
    putSpirit(s, "p2", VANILLA, 2)
    placeBurst(s, "p2", SUMMON_BURST)

    const err = handleAction(s, "p1", {
        type: "kourin",
        handIndex: 0,
        targetInstanceId: base.instanceId,
    })
    assert(err === null, `BS49-024の煌臨が成功する: ${err ?? ""}`)
    const beriox = s.players.p1.field.spirits.find((sp) => sp.cardId === BERIOX)
    assert(beriox !== undefined, "BS49-024が場に出ている")
    // 魔界七将ベルゼビート・魔界神デスフェルミオンの2体が召喚され、対象外PURPLE_LOWはトラッシュに残る
    const summonedIds = s.players.p1.field.spirits.map((sp) => sp.cardId)
    assert(summonedIds.includes(BEELZEBEAT) && summonedIds.includes(DESFERMION), "魔界七将と魔界神の2体が召喚された")
    assert(s.players.p1.trashCards.includes(PURPLE_LOW), "対象外の紫スピリットは召喚されない")
    // 相手の召喚時発揮後バーストが発動していない（セットされたまま）
    assert(s.players.p2.burst === SUMMON_BURST, "Lv2-3のベリオクスの効果で召喚したスピリットの召喚時効果でも相手バーストは発動しない")
}

console.log("=== 1-2. BS49-024-e3: Lv1のときは召喚したスピリットの召喚時効果に対して相手バーストが発動する ===")
{
    const s = game("bs49-024-lv1")
    setFlash(s, "p1")
    // コア1個（Lv1）の紫コスト7に煌臨 → ベリオクスLv1
    const base = putSpirit(s, "p1", BEELZEBEAT, 1)
    s.players.p1.hand = [BERIOX]
    s.players.p1.trashCards = [DESPERADO]
    s.players.p1.reserve = 5
    putSpirit(s, "p2", VANILLA, 2)
    placeBurst(s, "p2", SUMMON_BURST)

    const err = handleAction(s, "p1", {
        type: "kourin",
        handIndex: 0,
        targetInstanceId: base.instanceId,
    })
    assert(err === null, `Lv1煌臨が成功する: ${err ?? ""}`)
    // Lv1なのでe3は無効 → デスペラードの召喚時効果で相手バーストが発動する
    assert(s.players.p2.burst === null, "Lv1のときは召喚したスピリットの召喚時効果で相手バーストが発動する")
}

console.log("=== 1-3. BS49-024-e1: 煌臨条件（紫＆コスト6以上）の片方だけ満たす場では煌臨できない ===")
{
    const s = game("bs49-024-kourin-ng")
    setFlash(s, "p1")
    const low = putSpirit(s, "p1", PURPLE_LOW, 2)
    const redHigh = putSpirit(s, "p1", RED_HIGH, 2)
    s.players.p1.hand = [BERIOX]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: low.instanceId }) !== null, "コスト5以下の紫スピリットには煌臨できない")
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: redHigh.instanceId }) !== null, "コスト6以上でも紫でないスピリットには煌臨できない")
}

console.log("=== 1-4. BS49-024-e3: 別の手段で召喚したスピリットの召喚時効果はバースト抑止しない ===")
{
    const s = game("bs49-024-other-summon")
    putSpirit(s, "p1", BERIOX, 2) // Lv2で場にいる
    s.players.p1.hand = [DESPERADO]
    s.players.p1.reserve = 10
    putSpirit(s, "p2", VANILLA, 2)
    placeBurst(s, "p2", SUMMON_BURST)
    s.phase = "main"
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `通常召喚成功: ${err ?? ""}`)
    assert(s.players.p2.burst === null, "ベリオクス以外の手段で召喚したスピリットの召喚時効果には相手バーストが発動する")
}

console.log("=== 1-5. BS49-024-e2: 任意召喚を断ったときはトラッシュから召喚しない ===")
{
    const s = game("bs49-024-decline", true)
    setFlash(s, "p1")
    const base = putSpirit(s, "p1", BEELZEBEAT, 2)
    s.players.p1.hand = [BERIOX]
    s.players.p1.trashCards = [DESPERADO]
    s.players.p1.reserve = 5
    const err = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(err === null, `対話あり煌臨成功: ${err ?? ""}`)
    assert(s.pendingChoice !== null && s.pendingChoice.optional, "召喚するかどうかの任意選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "召喚を断る")
    assert(s.players.p1.trashCards.includes(DESPERADO), "断ったときはトラッシュに残る")
}

// =============================================================================
// 2. BS49-055 神華の妖精タイガーリリィ（F49-21・F49-25）
// =============================================================================
console.log("=== 2-1. BS49-055-e1/e2: Lv3アタック時、コスト4以下黄マジック無償使用(BP-3000-5000=-8000)→発揮後1ドロー（対話あり） ===")
{
    const s = game("bs49-055-ok-interactive", true)
    s.phase = "attack"
    const lily = putSpirit(s, "p1", TIGERLILY, 3) // Lv3
    s.players.p1.hand = [YELLOW_M3, YELLOW_M_HIGH, WHITE_M4]
    // 相手スピリット（BP10000）と、相手の【強化】封じ（BS21-053 Lv2）を置く
    const enemy = putSpirit(s, "p2", DESFERMION, 1) // BP10000
    putSpirit(s, "p2", KYOKA_STOP, 3) // Lv2: opponentKyokaSuppressed

    const beforeDeck = s.players.p1.deck.length
    const err = handleAction(s, "p1", { type: "attack", instanceId: lily.instanceId })
    assert(err === null, `アタック宣言成功: ${err ?? ""}`)
    // 1) e1 の任意確認 → 発動する
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.includes("発動する") ?? false), "e1の発動確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    // 2) 使用するマジック選択：候補はコスト4以下黄のBS19-109のみ
    assert(s.pendingChoice?.kind === "option", "無償使用するマジックの選択が出る")
    const magicOpts = (s.pendingChoice?.options ?? []).filter((o) => !o.includes("使わない") && !o.includes("しない"))
    assert(magicOpts.length === 1 && magicOpts[0]!.includes("エンジェリックプレッシャー"), `コスト4以下黄マジックのみ候補に出る: ${JSON.stringify(s.pendingChoice?.options)}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: magicOpts[0]! }) === null, "エンジェリックプレッシャーを選ぶ")
    // 対象選択が出たら enemy を選ぶ
    if (s.pendingChoice?.kind === "target") {
        assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: enemy.instanceId }) === null, "対象にenemyを選ぶ")
    }
    assert(s.pendingChoice === null, `選択がすべて完了した: ${JSON.stringify(s.pendingChoice)}`)
    // BP-3000 + BS49-055-e2(-5000) = -8000 → 10000 - 8000 = 2000（【強化】封じで止まらない）
    assert(effectiveBp(s, "p2", enemy) === 2000, `Lv3アタック中はBP-3000に-5000が上乗せされBP2000になる (実際: ${effectiveBp(s, "p2", enemy)})`)
    // マジック発揮後に1ドローしている
    assert(s.players.p1.deck.length === beforeDeck - 1, `マジック発揮後に1枚ドローした (deck: ${beforeDeck} -> ${s.players.p1.deck.length})`)
}

console.log("=== 2-2. BS49-055-e1: 任意を断ったとき・対象外マジックのみのときはドローしない ===")
{
    const s = game("bs49-055-decline", true)
    s.phase = "attack"
    const lily = putSpirit(s, "p1", TIGERLILY, 1)
    s.players.p1.hand = [YELLOW_M3]
    putSpirit(s, "p2", DESFERMION, 1)
    const beforeDeck = s.players.p1.deck.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: lily.instanceId }) === null, "アタック宣言")
    assert(s.pendingChoice !== null && s.pendingChoice.optional, "任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "使用を断る")
    assert(s.players.p1.deck.length === beforeDeck, "使用を断ったときはドローしない")
    assert(s.players.p1.hand.includes(YELLOW_M3), "マジックは手札に残る")

    // 対象外（コスト5以上黄・コスト4以下白）のみのとき
    const s2 = game("bs49-055-nomatch", false)
    s2.phase = "attack"
    const lily2 = putSpirit(s2, "p1", TIGERLILY, 1)
    s2.players.p1.hand = [YELLOW_M_HIGH, WHITE_M4]
    putSpirit(s2, "p2", DESFERMION, 1)
    const beforeDeck2 = s2.players.p1.deck.length
    assert(handleAction(s2, "p1", { type: "attack", instanceId: lily2.instanceId }) === null, "対象外のみでアタック")
    assert(s2.players.p1.deck.length === beforeDeck2, "対象外マジックのみのときは使用もドローも起きない")
    assert(s2.players.p1.hand.length === 2, "手札のマジックは減らない")
}

console.log("=== 2-2b. 余分のコスト（螺旋の塔）を断ってマジックを使わなければドローしない。払って使えばドローする ===")
for (const pay of [false, true]) {
    const s = game(`lily-tower-${pay}`, true)
    const lily = putSpirit(s, "p1", TIGERLILY, 3)
    const vsp = putSpirit(s, "p2", DESFERMION, 1)
    s.players.p2.field.nexuses.push(createInstance("BS02-086", s.turn, 0))
    s.players.p1.hand = [YELLOW_M3]
    s.phase = "attack"
    s.turnPlayer = "p2" // 螺旋の塔は持ち主のアタックステップだけ働くので、効果を直接解決して場面を作る
    refreshLevelAsOverrides(s)
    const deckBefore = s.players.p1.deck.length
    const e1 = getCard(TIGERLILY).effects[0]!
    resolveAction(s, "p1", lily, (e1 as { action: EffectAction }).action)
    let asked = false
    for (let i = 0; i < 8 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        let err: string | null
        if (pc.effectCostPay) {
            asked = true
            err = handleAction(s, "p1", pay ? { type: "resolveChoice", option: "支払う" } : { type: "resolveChoice" })
        } else if (pc.kind === "target") err = handleAction(s, pc.pid, { type: "resolveChoice", instanceId: vsp.instanceId })
        else if (pc.cardIndices?.length) err = handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0]! })
        else err = handleAction(s, pc.pid, { type: "resolveChoice", option: pc.options![0]! })
        assert(err === null, `選択を進める（${pc.prompt}：${err}）`)
    }
    assert(asked && s.pendingChoice === null, "余分の支払いを聞かれ、選択待ちが残らない")
    assert(s.players.p1.trashCards.includes(YELLOW_M3) === pay, pay ? "払って使った" : "使わず手札に残った")
    assert(s.players.p1.deck.length === deckBefore - (pay ? 1 : 0), pay ? "使ったので1枚ドロー" : "使わなかったのでドローしない")
}

console.log("=== 2-3. BS49-055-e2: Lv1-2やアタックしていないときは-5000が乗らない ===")
{
    // Lv2でアタック中 → 乗らない（BP-3000のみ）
    const s1 = game("bs49-055-lv2", false)
    s1.phase = "attack"
    const lily1 = putSpirit(s1, "p1", TIGERLILY, 2) // Lv2
    s1.players.p1.hand = [YELLOW_M3]
    const enemy1 = putSpirit(s1, "p2", DESFERMION, 1) // BP10000
    assert(handleAction(s1, "p1", { type: "attack", instanceId: lily1.instanceId }) === null, "Lv2アタック")
    assert(effectiveBp(s1, "p2", enemy1) === 7000, `Lv2アタック中はBP-3000のみ (実際: ${effectiveBp(s1, "p2", enemy1)})`)

    // Lv3だがアタックしていない（別スピリットがアタック中）→ 乗らない
    const s2 = game("bs49-055-not-attacking", false)
    s2.phase = "attack"
    putSpirit(s2, "p1", TIGERLILY, 3) // Lv3（非アタック）
    const other = putSpirit(s2, "p1", VANILLA, 1)
    const enemy2 = putSpirit(s2, "p2", DESFERMION, 1) // BP10000
    assert(handleAction(s2, "p1", { type: "attack", instanceId: other.instanceId }) === null, "別スピリットがアタック")
    resolveAction(s2, "p1", null, { type: "bpMinus", amount: 3000, count: 1 }, enemy2.instanceId, ["yellow"], "magic")
    assert(effectiveBp(s2, "p2", enemy2) === 7000, `非アタック中のLv3タイガーリリィではBP-5000は乗らない (実際: ${effectiveBp(s2, "p2", enemy2)})`)
}

// =============================================================================
// 3. BS49-067 カイエンハイドラ（F49-24）
// =============================================================================
console.log("=== 3-1. BS49-067-e1/e2: 地竜スピリット1枚＋海首スピリット1枚破棄でコア+1（対話あり）＆赤シンボル ===")
{
    const s = game("bs49-067-ok-interactive", true)
    s.phase = "main"
    s.players.p1.hand = [KAIEN]
    // 山札上から3枚：地竜スピリット・海首スピリット・バニラ
    s.players.p1.deck = [CHIRYU_SP, KAISHU_SP, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `カイエンハイドラ召喚成功: ${err ?? ""}`)
    // 1枚目選択：地竜スピリット
    assert(s.pendingChoice?.kind === "card", "1枚目の破棄選択が出る")
    const idx1 = s.players.p1.hand.indexOf(CHIRYU_SP)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx1 }) === null, "1枚目に地竜スピリットを破棄")
    // 2枚目選択：海首スピリット
    assert(s.pendingChoice?.kind === "card", "2枚目の破棄選択が出る")
    const idx2 = s.players.p1.hand.indexOf(KAISHU_SP)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: idx2 }) === null, "2枚目に海首スピリットを破棄")
    assert(s.pendingChoice === null, "選択完了")
    const kaien = s.players.p1.field.spirits.find((sp) => sp.cardId === KAIEN)!
    assert(kaien.cores === 2, `地竜1＋海首1破棄でコアが1→2になる (実際: ${kaien.cores})`)
    // BS49-067-e2：赤シンボルとしても数えられる
    assert(countSymbols(s.players.p1, ["red"]) >= 1 && countSymbols(s.players.p1, ["blue"]) >= 1, "赤としても青としてもシンボルが数えられる")
}

console.log("=== 3-2. BS49-067-e1: 地竜2枚・海首2枚・片方のみ一致ではコアが増えない（Q7835） ===")
{
    // 地竜2枚破棄
    const s1 = game("bs49-067-two-chiryu", true)
    s1.phase = "main"
    s1.players.p1.hand = [KAIEN]
    s1.players.p1.deck = [CHIRYU_SP, CHIRYU_SP, VANILLA, VANILLA]
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0 }) === null, "召喚1")
    assert(handleAction(s1, "p1", { type: "resolveChoice", cardIndex: s1.players.p1.hand.indexOf(CHIRYU_SP) }) === null, "地竜1枚目")
    assert(handleAction(s1, "p1", { type: "resolveChoice", cardIndex: s1.players.p1.hand.indexOf(CHIRYU_SP) }) === null, "地竜2枚目")
    const k1 = s1.players.p1.field.spirits.find((sp) => sp.cardId === KAIEN)!
    assert(k1.cores === 1, `地竜2枚破棄ではコアが増えない (実際: ${k1.cores})`)

    // 海首2枚破棄
    const s2 = game("bs49-067-two-kaishu", true)
    s2.phase = "main"
    s2.players.p1.hand = [KAIEN]
    s2.players.p1.deck = [KAISHU_SP, KAISHU_SP, VANILLA, VANILLA]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0 }) === null, "召喚2")
    assert(handleAction(s2, "p1", { type: "resolveChoice", cardIndex: s2.players.p1.hand.indexOf(KAISHU_SP) }) === null, "海首1枚目")
    assert(handleAction(s2, "p1", { type: "resolveChoice", cardIndex: s2.players.p1.hand.indexOf(KAISHU_SP) }) === null, "海首2枚目")
    const k2 = s2.players.p1.field.spirits.find((sp) => sp.cardId === KAIEN)!
    assert(k2.cores === 1, `海首2枚破棄ではコアが増えない (実際: ${k2.cores})`)

    // 地竜1枚＋対象外1枚
    const s3 = game("bs49-067-one-only", true)
    s3.phase = "main"
    s3.players.p1.hand = [KAIEN]
    s3.players.p1.deck = [CHIRYU_SP, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s3, "p1", { type: "summon", handIndex: 0 }) === null, "召喚3")
    assert(handleAction(s3, "p1", { type: "resolveChoice", cardIndex: s3.players.p1.hand.indexOf(CHIRYU_SP) }) === null, "地竜1枚目")
    assert(handleAction(s3, "p1", { type: "resolveChoice", cardIndex: s3.players.p1.hand.indexOf(VANILLA) }) === null, "バニラ2枚目")
    const k3 = s3.players.p1.field.spirits.find((sp) => sp.cardId === KAIEN)!
    assert(k3.cores === 1, `地竜1枚＋バニラ1枚破棄ではコアが増えない (実際: ${k3.cores})`)
}

// =============================================================================
// 4. BS49-090 イシュバラシュート（F49-1・F49-6）
// =============================================================================
console.log("=== 4-1. BS49-090-e1: トラッシュにある間は一切の効果を受けない ===")
{
    const s = game("bs49-090-trash-immune")
    s.players.p1.trashCards = [ISHVARA]
    resolveAction(s, "p1", null, { type: "moveCards", from: "trash", dest: "hand", count: 1 })
    assert(s.players.p1.trashCards.includes(ISHVARA) && !s.players.p1.hand.includes(ISHVARA), "トラッシュのBS49-090は回収効果を受けない")
}

console.log("=== 4-2. BS49-090-e2: デッキからオープンされたとき、相手アルティメットがいれば手札に加えられる（いないと不可・辞退も可） ===")
{
    // 相手アルティメットあり → 手札に加わる
    const s1 = game("bs49-090-open-ok")
    putUltimate(s1, "p2", ULTIMATE_A, 3)
    s1.players.p1.deck = [ISHVARA, VANILLA]
    resolveAction(s1, "p1", null, { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] })
    assert(s1.players.p1.hand.includes(ISHVARA), "相手アルティメットがいるときオープンされたBS49-090を手札に加える")

    // 相手アルティメットあり（対話ありで辞退） → トラッシュへ行く
    const s2 = game("bs49-090-open-decline", true)
    putUltimate(s2, "p2", ULTIMATE_A, 3)
    s2.players.p1.deck = [ISHVARA, VANILLA]
    resolveAction(s2, "p1", null, { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] })
    assert(s2.pendingChoice?.kind === "option", "手札に加えるかの確認が出る")
    const noOpt = s2.pendingChoice!.options?.find((o) => o.includes("加えない") || o === "いいえ")
    assert(noOpt !== undefined, `辞退の選択肢がある: ${JSON.stringify(s2.pendingChoice?.options)}`)
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: noOpt! }) === null, "手札に加えるのを断る")
    assert(!s2.players.p1.hand.includes(ISHVARA) && s2.players.p1.trashCards.includes(ISHVARA), "辞退すると手札に加えず残りがトラッシュへ行く")

    // 相手アルティメットなし（スピリットのみ） → 手札に加わらない
    const s3 = game("bs49-090-open-no-ult")
    putSpirit(s3, "p2", VANILLA, 1)
    s3.players.p1.deck = [ISHVARA, VANILLA]
    resolveAction(s3, "p1", null, { type: "sequence", actions: [{ type: "revealOpen", count: 1 }, { type: "moveCards", from: "revealed", dest: "trash", count: "all" }] })
    assert(!s3.players.p1.hand.includes(ISHVARA) && s3.players.p1.trashCards.includes(ISHVARA), "相手アルティメットがいないときは手札に加えられない")
}

console.log("=== 4-3. BS49-090-e3: フラッシュ効果（スピリット1体破壊/アルティメット2体破壊・重装甲/超装甲以外では防げない） ===")
{
    // モード1：コア2以下スピリット1体破壊。紫重装甲持ち(BS19-X04)は防ぐ・コア3以上は対象外・通常コア2以下は破壊
    const s1 = game("bs49-090-flash-spirit", true)
    s1.phase = "main"
    s1.players.p1.hand = [ISHVARA]
    const armorSp = putSpirit(s1, "p2", HEAVY_PURPLE, 2) // 重装甲：赤/紫/白（コア2）
    const highCoreSp = putSpirit(s1, "p2", VANILLA, 3) // コア3（対象外）
    const okSp = putSpirit(s1, "p2", PURPLE_LOW, 2) // コア2（対象）
    const err1 = handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err1 === null, `イシュバラシュート使用成功: ${err1 ?? ""}`)
    assert(s1.pendingChoice?.kind === "option", "モード選択が出る")
    assert(handleAction(s1, "p1", { type: "resolveChoice", option: "コア2個以下の相手のスピリット1体を破壊する" }) === null, "モード1を選ぶ")
    // 候補はokSpのみなので即解決（選択が出た場合はokSpを選ぶ）
    if (s1.pendingChoice?.kind === "target") {
        assert(handleAction(s1, "p1", { type: "resolveChoice", instanceId: okSp.instanceId }) === null, "okSpを選ぶ")
    }
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === armorSp.instanceId), "紫の【重装甲】持ちは防げる")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === highCoreSp.instanceId), "コア3以上のスピリットは破壊されない")
    assert(!s1.players.p2.field.spirits.some((sp) => sp.instanceId === okSp.instanceId), "コア2以下の通常スピリットは破壊される")

    // モード2：コア5以下アルティメット2体破壊。完全耐性持ち(BS49-075)も貫通して破壊・コア6以上は対象外
    const s2 = game("bs49-090-flash-ult", true)
    s2.phase = "main"
    s2.players.p1.hand = [ISHVARA]
    s2.players.p1.tegamoto = [VANILLA] // 相手（p2）のBS49-075の「相手の手元にカードがある間、相手の効果を受けない」を満たす
    const immuneUlt = putUltimate(s2, "p2", IMMUNE_ULT, 5) // コア5・Lv5・相手効果完全耐性
    const normalUlt = putUltimate(s2, "p2", ULTIMATE_A, 3) // コア3
    const overUlt = putUltimate(s2, "p2", ULTIMATE_A, 6) // コア6（対象外）
    const err2 = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err2 === null, `イシュバラシュート使用成功2: ${err2 ?? ""}`)
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: "コア5個以下の相手のアルティメット2体を破壊する" }) === null, "モード2を選ぶ")
    while (s2.pendingChoice?.kind === "target") {
        assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: s2.pendingChoice.candidates![0]! }) === null, "対象を選ぶ")
    }
    assert(!s2.players.p2.field.ultimates.some((u) => u.instanceId === immuneUlt.instanceId), "【重装甲】/【超装甲】以外の完全耐性持ちアルティメットは貫通して破壊される（Q25643）")
    assert(!s2.players.p2.field.ultimates.some((u) => u.instanceId === normalUlt.instanceId), "コア5以下のアルティメットも同時に破壊される")
    assert(s2.players.p2.field.ultimates.some((u) => u.instanceId === overUlt.instanceId), "コア6以上のアルティメットは破壊されない")
}

console.log("すべてのチェックに合格しました 🎉（part2161）")
