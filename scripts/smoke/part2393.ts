// smoke パート2393（BS5253-u07：BS52-013 ボーン・ドーベル / BS52-017 冥府大魔導エシュゾ / BS52-018 破壊魔龍ラーガ）
// - F5253-4（BS52-013）：トラッシュ除外で相手の効果によるその1回のライフ減少を -1（Q8183・Q8184・アタック不可・対話含む）
// - BS52-017-e1：召喚時デッキ3枚破棄任意→トラッシュに無魔があれば同名以外の紫1枚を手札へ（Q8191）
// - F5253-5（BS52-017-e2）：自分アタックステップ、無魔2体につき相手の手札/手元コスト+1（端数切捨・Q8192手札耐性）
// - F5253-6（BS52-018-e1）：裏向き手元、自分の紫の創界神破壊で無償召喚→相手スピリット1体破壊（表向き/手札/非紫/相手創界神不可・対話含む）
// - BS52-018-e2：Lv2･Lv3アタック時、ターン1回、疲労状態の相手スピリット1体破壊で回復
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { setCardLookup } from "../../shared/cardDb"
import { destroyNexus } from "../../server/src/logic/nexusDestruction"

setCardLookup(getCard)

const BS52_013 = "BS52-013" // ボーン・ドーベル（紫・コスト2・無魔）
const BS52_017 = "BS52-017" // 冥府大魔導エシュゾ（紫・コスト6・天渡/無魔）
const BS52_018 = "BS52-018" // 破壊魔龍ラーガ（紫・コスト7・天渡/死竜）
const PURPLE_GW = "BS44-X08" // 創界神オシリス（紫・創界神ネクサス）
const RED_GW = "BS44-X07" // 創界神アポローン（赤・創界神ネクサス）
const HAND_IMMUNE = "BS12-067" // 自分の手札は相手の効果を受けないネクサス
const VANILLA_RED = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const VANILLA_PURPLE = "BS01-030" // スケルトン・ジョー（紫・コスト1・無魔なし）
const MAGIC = "BS01-117" // ダブルドロー（赤・マジック・コスト4）

function game(id: string, interactive = false): GameState {
    const s = createGame(id, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.life = 5
    s.players.p2.life = 5
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 前提: カード3枚の機械確認 ===")
{
    assert(getCard(BS52_013).name === "ボーン・ドーベル" && getCard(BS52_013).cost === 2, "BS52-013確認")
    assert(getCard(BS52_017).name === "冥府大魔導エシュゾ" && getCard(BS52_017).cost === 6, "BS52-017確認")
    assert(getCard(BS52_018).name === "破壊魔龍ラーガ" && getCard(BS52_018).cost === 7, "BS52-018確認")
}

console.log("=== 1. F5253-4（BS52-013）：トラッシュ除外で相手の効果によるライフ減少 -1（Q8183・Q8184・非対話） ===")
{
    // 1点減少をトラッシュ1枚除外で0にする
    const s = game("f5253-4-basic")
    s.players.p2.trashCards = [BS52_013]
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === 5, "相手の効果1点減少を1枚除外で0にできる")
    assert(s.players.p2.trashCards.length === 0, "除外したカードはトラッシュから消える")
    assert(s.players.p2.excludedCards.includes(BS52_013), "除外領域へ移っている")

    // Q8183：2点減少に1枚除外すると1点だけ減り、次の別の1点減少は減らせない
    const s2 = game("f5253-4-q8183")
    s2.players.p2.trashCards = [BS52_013]
    resolveAction(s2, "p1", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s2.players.p2.life === 4, "Q8183: 2点減少に1枚除外で1点だけ減る(5->4)")
    assert(s2.players.p2.excludedCards.length === 1, "Q8183: 1枚除外済み")
    resolveAction(s2, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s2.players.p2.life === 3, "Q8183: 次の別の効果による1点減少はそのまま減る(4->3)")

    // Q8184：2点減少にトラッシュ2枚を除外して0点にできる
    const s3 = game("f5253-4-q8184")
    s3.players.p2.trashCards = [BS52_013, BS52_013]
    resolveAction(s3, "p1", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s3.players.p2.life === 5, "Q8184: 2点減少を2枚除外で0にできる")
    assert(s3.players.p2.trashCards.length === 0 && s3.players.p2.excludedCards.length === 2, "Q8184: 2枚とも除外された")

    // 手札にあるだけでは使えない
    const s4 = game("f5253-4-hand-no")
    s4.players.p2.hand = [BS52_013]
    resolveAction(s4, "p1", null, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s4.players.p2.life === 4 && s4.players.p2.hand.includes(BS52_013), "手札のBS52-013ではライフ減少を減らせない")

    // 自分の効果で自分のライフが減るときは使えない
    const s5 = game("f5253-4-own-effect-no")
    s5.players.p1.trashCards = [BS52_013]
    resolveAction(s5, "p1", null, { type: "removeCores", side: "own", from: ["life"], to: "reserve", count: 1 })
    assert(s5.players.p1.life === 4 && s5.players.p1.trashCards.includes(BS52_013), "自分の効果のライフ減少では使えない")

    // 相手のアタックによるライフ減少では使えない
    const s6 = game("f5253-4-attack-no")
    const atk = putSpirit(s6, "p1", VANILLA_RED, 1)
    s6.players.p2.trashCards = [BS52_013]
    handleAction(s6, "p1", { type: "nextPhase" })
    handleAction(s6, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s6, "p2", { type: "pass" })
    handleAction(s6, "p1", { type: "pass" })
    handleAction(s6, "p2", { type: "takeLife" })
    assert(s6.players.p2.life === 4 && s6.players.p2.trashCards.includes(BS52_013), "アタックによるライフ減少では使えない")
}

console.log("=== 2. F5253-4（BS52-013）：対話あり（2枚連続除外／1枚除外して2枚目を断る） ===")
{
    // 対話：2点減少→1枚目除外→2枚目も除外→ライフ5のまま
    const s = game("f5253-4-interactive-2", true)
    s.players.p2.trashCards = [BS52_013, BS52_013]
    resolveAction(s, "p1", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "対話1回目: p2に確認が出る")
    const optUse = s.pendingChoice!.options!.find((o) => o.includes("ボーン・ドーベル"))!
    assert(optUse !== undefined, "除外の選択肢がある")
    handleAction(s, "p2", { type: "resolveChoice", option: optUse })
    assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2", "対話2回目: 残り1点なので2枚目の確認が出る")
    handleAction(s, "p2", { type: "resolveChoice", option: optUse })
    assert(s.pendingChoice === null && s.players.p2.life === 5 && s.players.p2.excludedCards.length === 2, "対話2枚除外でライフ減少0")

    // 対話：2点減少→1枚目除外→2枚目を断る→残り1点だけ減る
    const s2 = game("f5253-4-interactive-1-decline", true)
    s2.players.p2.trashCards = [BS52_013, BS52_013]
    resolveAction(s2, "p1", null, { type: "lifeCrush", count: 2, dest: "reserve" })
    const optUse2 = s2.pendingChoice!.options!.find((o) => o.includes("ボーン・ドーベル"))!
    handleAction(s2, "p2", { type: "resolveChoice", option: optUse2 })
    assert(s2.pendingChoice !== null, "1枚目除外後に2枚目の確認が出る")
    const optDecline = s2.pendingChoice!.options!.find((o) => o.includes("使わない"))!
    handleAction(s2, "p2", { type: "resolveChoice", option: optDecline })
    assert(s2.pendingChoice === null && s2.players.p2.life === 4, "1枚除外＋2枚目断りで1点だけ減る(5->4)")
    assert(s2.players.p2.excludedCards.length === 1 && s2.players.p2.trashCards.length === 1, "1枚だけ除外され1枚はトラッシュに残る")
}

console.log("=== 3. BS52-017-e1（冥府大魔導エシュゾ）：召喚時デッキ3枚破棄任意→無魔ありで同名以外の紫1枚回収（Q8191） ===")
{
    // 動く：デッキ3枚破棄で無魔が落ち、同名以外の紫カードを回収
    const s = game("bs52-017-e1-ok")
    s.players.p1.hand = [BS52_017]
    s.players.p1.deck = [BS52_013, VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    s.players.p1.trashCards = [BS52_017, VANILLA_PURPLE] // 同名と紫（無魔なし）
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.deck.length === 2, "デッキ上から3枚破棄された(5->2)")
    assert(s.players.p1.hand.includes(BS52_013) || s.players.p1.hand.includes(VANILLA_PURPLE), "紫カード1枚を手札に戻した")
    assert(!s.players.p1.hand.includes(BS52_017), "同名の冥府大魔導エシュゾは戻せない")

    // Q8191（対話）：デッキ3枚破棄を断っても、トラッシュに無魔があれば紫カード1枚を回収できる
    const s2 = game("bs52-017-e1-q8191", true)
    s2.players.p1.hand = [BS52_017]
    s2.players.p1.deck = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    s2.players.p1.trashCards = [BS52_013, VANILLA_PURPLE]
    handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s2.pendingChoice !== null, "デッキ破棄の任意確認が出る")
    const declineMill = s2.pendingChoice!.options!.find((o) => o.includes("しない") || o.includes("いいえ"))!
    handleAction(s2, "p1", { type: "resolveChoice", option: declineMill })
    assert(s2.players.p1.deck.length === 4, "Q8191: デッキ破棄を断ったので山札4枚のまま")
    assert(s2.pendingChoice !== null, "Q8191: 破棄を断ってもトラッシュ回収の選択が出る")
    assert(s2.pendingChoice!.kind === "card", "Q8191: カード選択が出る")
    const idx = s2.players.p1.trashCards.indexOf(VANILLA_PURPLE)
    handleAction(s2, "p1", { type: "resolveChoice", cardIndex: idx })
    assert(s2.players.p1.hand.includes(VANILLA_PURPLE), "Q8191: デッキ破棄なしでも紫カードを手札に戻せた")

    // 動かない：トラッシュに無魔が無ければ回収できない
    const s3 = game("bs52-017-e1-no-muma")
    s3.players.p1.hand = [BS52_017]
    s3.players.p1.deck = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    s3.players.p1.trashCards = [VANILLA_PURPLE]
    handleAction(s3, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s3.players.p1.hand.length === 0, "トラッシュに無魔が無いため回収されない")

    // 動かない：トラッシュの紫が同名カードだけなら回収できない（同名自身は無魔を持つが回収対象外）
    const s4 = game("bs52-017-e1-same-name-only")
    s4.players.p1.hand = [BS52_017]
    s4.players.p1.deck = [VANILLA_RED, VANILLA_RED, VANILLA_RED, VANILLA_RED]
    s4.players.p1.trashCards = [BS52_017]
    handleAction(s4, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s4.players.p1.hand.length === 0, "同名カードしか紫が無いので回収されない")
}

console.log("=== 4. F5253-5（BS52-017-e2）：無魔2体につき相手の手札/手元コスト+1（端数切捨・Q8192） ===")
{
    const s = game("f5253-5-costmod")
    putSpirit(s, "p1", BS52_017, 1) // 無魔 1体目
    s.players.p2.hand = [MAGIC, VANILLA_RED]
    s.players.p2.tegamoto = [MAGIC]

    // メインステップ：無魔2体いてもアタックステップでないので変化なし
    putSpirit(s, "p1", BS52_013, 1) // 無魔 2体目
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 4, "メインステップは相手手札コスト変化なし(4)")
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 4, "メインステップは相手手元コスト変化なし(4)")

    // 自分のアタックステップへ移行
    handleAction(s, "p1", { type: "nextPhase" })
    // 無魔2体 → +1（手札・手元・スピリットすべて）
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 5, "自分アタックステップ・無魔2体で相手手札マジックコスト+1(5)")
    assert(effectiveCost(s, "p2", getCard(VANILLA_RED)) === 2, "自分アタックステップ・無魔2体で相手手札スピリットコスト+1(2)")
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 5, "自分アタックステップ・無魔2体で相手手元マジックコスト+1(5)")
    // 自分の手札・手元には効かない
    assert(effectiveCost(s, "p1", getCard(MAGIC)) === 4, "自分の手札には効かない(4)")

    // 無魔3体 → 端数切り捨てで +1 のまま
    putSpirit(s, "p1", BS52_013, 1) // 無魔 3体目
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 5, "無魔3体は端数切り捨てで+1のまま(5)")

    // 無魔4体 → +2
    putSpirit(s, "p1", BS52_013, 1) // 無魔 4体目
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 6, "無魔4体で相手手札コスト+2(6)")
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 6, "無魔4体で相手手元コスト+2(6)")

    // Q8192：相手の手札が効果を受けない間は、手札は+されず手元だけ+される
    s.players.p2.field.nexuses.push(createInstance(HAND_IMMUNE, s.turn, 0))
    refreshLevelAsOverrides(s)
    assert(effectiveCost(s, "p2", getCard(MAGIC)) === 4, "Q8192: 相手手札耐性中は手札コストは上がらない(4)")
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 6, "Q8192: 相手手札耐性中でも手元コストは+2される(6)")

    // 無魔が1体だけに戻ると +0
    s.players.p1.field.spirits = [s.players.p1.field.spirits[0]!]
    assert(effectiveCost(s, "p2", getCard(MAGIC), false, [], false, false, false, "tegamoto") === 4, "無魔1体では+0(4)")
}

console.log("=== 5. F5253-6（BS52-018-e1）：裏向き手元から自分の紫の創界神破壊で無償召喚→相手1体破壊 ===")
{
    // 動く（destroyGrandwalker 経路・非対話）
    const s = game("f5253-6-basic")
    putGrandwalker(s, "p1", PURPLE_GW, 3)
    s.players.p1.tegamotoFaceDown = [BS52_018]
    const oppSp = putSpirit(s, "p2", VANILLA_RED, 1)
    resolveAction(s, "p2", null, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
    assert(s.players.p1.tegamotoFaceDown.length === 0, "裏向き手元からBS52-018が召喚された")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BS52_018), "BS52-018がフィールドに出ている")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppSp.instanceId), "そうしたときで相手のスピリット1体を破壊した")

    // 動く（対話で召喚を断る）
    const s2 = game("f5253-6-decline", true)
    putGrandwalker(s2, "p1", PURPLE_GW, 3)
    s2.players.p1.tegamotoFaceDown = [BS52_018]
    putSpirit(s2, "p2", VANILLA_RED, 1)
    resolveAction(s2, "p2", null, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
    assert(s2.pendingChoice !== null && s2.pendingChoice.pid === "p1", "対話: 召喚確認がp1に出る")
    const noSummon = s2.pendingChoice!.options!.find((o) => o.includes("召喚しない"))!
    handleAction(s2, "p1", { type: "resolveChoice", option: noSummon })
    assert(s2.players.p1.tegamotoFaceDown.includes(BS52_018), "断れば裏向き手元に残る")
    assert(s2.players.p2.field.spirits.length === 1, "召喚しなければ相手スピリットは破壊されない")

    // 動く（nexusDestruction 経路でも誘発する）
    const s3 = game("f5253-6-nexus-destroy")
    const gw3 = putGrandwalker(s3, "p1", PURPLE_GW, 3)
    s3.players.p1.tegamotoFaceDown = [BS52_018]
    putSpirit(s3, "p2", VANILLA_RED, 1)
    destroyNexus(s3, "p1", gw3.instanceId, { sourcePid: "p2", sourceType: "spirit", sourceColors: ["red"] })
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === BS52_018), "destroyNexus経由の紫創界神破壊でも召喚できる")
    assert(s3.players.p2.field.spirits.length === 0, "相手スピリットも破壊された")

    // 動く（BS52-008：ネクサス破壊の候補に創界神ネクサスを加える効果で破壊された場合）
    const s8 = game("f5253-6-wise-dragon")
    putGrandwalker(s8, "p2", PURPLE_GW, 3)
    s8.players.p2.tegamotoFaceDown = [BS52_018]
    s8.players.p1.hand = ["BS52-008"] // ワイズ・ドラゴン
    s8.phase = "main"
    const err8 = handleAction(s8, "p1", { type: "summon", handIndex: 0, level: 2, cores: 2 })
    assert(err8 === null, `BS52-008 を召喚できる（${err8}）`)
    assert(s8.players.p2.field.grandwalkers.length === 0, "BS52-008 の効果で紫の創界神ネクサスが破壊された")
    assert(s8.players.p2.field.spirits.some((sp) => sp.cardId === BS52_018), "BS52-008 による破壊でも裏向き手元から召喚できる")

    // 動かない：表向き手元
    const s4 = game("f5253-6-faceup-no")
    putGrandwalker(s4, "p1", PURPLE_GW, 3)
    s4.players.p1.tegamoto = [BS52_018]
    resolveAction(s4, "p2", null, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
    assert(s4.players.p1.tegamoto.includes(BS52_018) && s4.players.p1.field.spirits.length === 0, "表向き手元では召喚できない")

    // 動かない：手札
    const s5 = game("f5253-6-hand-no")
    putGrandwalker(s5, "p1", PURPLE_GW, 3)
    s5.players.p1.hand = [BS52_018]
    resolveAction(s5, "p2", null, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
    assert(s5.players.p1.hand.includes(BS52_018) && s5.players.p1.field.spirits.length === 0, "手札では召喚できない")

    // 動かない：赤の創界神ネクサス（非紫）
    const s6 = game("f5253-6-red-gw-no")
    putGrandwalker(s6, "p1", RED_GW, 3)
    s6.players.p1.tegamotoFaceDown = [BS52_018]
    resolveAction(s6, "p2", null, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
    assert(s6.players.p1.tegamotoFaceDown.includes(BS52_018) && s6.players.p1.field.spirits.length === 0, "赤の創界神破壊では召喚できない")

    // 動かない：相手の紫の創界神ネクサス
    const s7 = game("f5253-6-opp-gw-no")
    putGrandwalker(s7, "p2", PURPLE_GW, 3)
    s7.players.p1.tegamotoFaceDown = [BS52_018]
    resolveAction(s7, "p1", null, { type: "destroyGrandwalker", side: "opponent", count: 1, filter: { familyExclude: "起幻" } })
    assert(s7.players.p1.tegamotoFaceDown.includes(BS52_018) && s7.players.p1.field.spirits.length === 0, "相手の紫創界神破壊では召喚できない")
}

console.log("=== 6. BS52-018-e2（破壊魔龍ラーガ）：Lv2･Lv3アタック時、ターン1回、疲労状態の相手スピリット破壊で回復 ===")
{
    // 動く：Lv2でアタック、疲労状態の相手スピリット1体を破壊して回復（2回目はターン1回で回復しない）
    const s = game("bs52-018-e2-ok")
    const raga = putSpirit(s, "p1", BS52_018, 3) // Lv2
    const opp1 = putSpirit(s, "p2", VANILLA_RED, 1)
    opp1.isRested = true
    const opp2 = putSpirit(s, "p2", VANILLA_RED, 1)
    opp2.isRested = true
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: raga.instanceId })
    assert(!raga.isRested, "疲労状態の相手スピリット1体を破壊して回復した")
    assert(s.players.p2.field.spirits.length === 1, "相手スピリットが1体破壊された")
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "takeLife" })
    // 2回目のアタック：ターンに1回なので回復しない
    handleAction(s, "p1", { type: "attack", instanceId: raga.instanceId })
    assert(raga.isRested && s.players.p2.field.spirits.length === 1, "ターン1回なので2回目のアタックでは発揮しない")

    // 動かない：Lv1
    const s2 = game("bs52-018-e2-lv1-no")
    const ragaLv1 = putSpirit(s2, "p1", BS52_018, 1) // Lv1
    const opp3 = putSpirit(s2, "p2", VANILLA_RED, 1)
    opp3.isRested = true
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: ragaLv1.instanceId })
    assert(ragaLv1.isRested && s2.players.p2.field.spirits.length === 1, "Lv1では発揮しない")

    // 動かない：回復状態の相手スピリットのみ
    const s3 = game("bs52-018-e2-fresh-no")
    const raga3 = putSpirit(s3, "p1", BS52_018, 3) // Lv2
    putSpirit(s3, "p2", VANILLA_RED, 1) // 回復状態
    handleAction(s3, "p1", { type: "nextPhase" })
    handleAction(s3, "p1", { type: "attack", instanceId: raga3.instanceId })
    assert(raga3.isRested && s3.players.p2.field.spirits.length === 1, "回復状態の相手スピリットは破壊できず回復しない")
}

console.log("✅ part2393 すべて通過")
