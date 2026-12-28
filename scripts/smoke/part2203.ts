// smoke パート2203（BS49 b03：WSB-1・WSB-2・BS49-022/045/048/050・BS49-015×022 連携）
import {
    assert,
    createGame,
    createInstance,
    effectiveCost,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { zoneCardCostAs } from "../../shared/cost"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"
import { countOwnBraves } from "../../shared/rules/bp"
import { instAllCosts } from "../../shared/rules/level"
import { validateBlock } from "../../server/src/logic/RuleValidator"

const C022 = "BS49-022" // 白姫ドール†アルディラ†（紫・スピリット・コスト6）
const C045 = "BS49-045" // クリシュナーガ・イクサト（白・スピリット・コスト5）
const C048 = "BS49-048" // 聖刻兵スナイパー・ベイク（白・スピリット・コスト6）
const C050 = "BS49-050" // セブンシスターズ アルキュオネー（白・スピリット・コスト8）
const C015 = "BS49-015" // 不気味なぬいぐるみオドール（紫・スピリット・コスト2）
const HERA = "BS46-X10" // 創界神ヘラ（紫・創界神ネクサス・コスト2）
const SAGA_PURPLE = "BS48-076" // 神魔爪ゴッドネイル（紫1色・神話ブレイヴ・コスト5）
const SAGA_WHITE = "BS48-080" // 神剛槍ゴッドランス（白1色・神話ブレイヴ・コスト5）
const SAGA_RED = "SD48-011" // 神拳甲ガンドレット（赤1色・神話ブレイヴ・コスト4）
const NON_SAGA_PURPLE = "BS10-064" // 骸戦車ゲパルバート（紫・非神話ブレイヴ・コスト3）
const ULTIMATE = "BS49-077" // 砂海商人チンチープ（黄・アルティメット）
const GILGAMESH = "BS48-RV006" // 古の獣王ギルガメシュ（青・ブロック時リザーブ→トラッシュ2個）
const SUMMON_BURST = "BS15-082" // 相手の召喚時発揮後バースト
const VANILLA1 = "BS01-002" // ロクケラトプス（赤・コスト1）
const VANILLA3 = "BS01-007" // ドラグノ祈祷師（赤・コスト3）
const VANILLA4 = "BS01-011" // 龍人リザードマン（赤・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C022).name === "白姫ドール†アルディラ†" && getCard(C022).cost === 6, "BS49-022確認")
    assert(getCard(C045).name === "クリシュナーガ・イクサト" && getCard(C045).cost === 5, "BS49-045確認")
    assert(getCard(C048).name === "聖刻兵スナイパー・ベイク" && getCard(C048).cost === 6, "BS49-048確認")
    assert(getCard(C050).name === "セブンシスターズ アルキュオネー" && getCard(C050).cost === 8, "BS49-050確認")
    assert(getCard(C015).name === "不気味なぬいぐるみオドール" && getCard(C015).cost === 2, "BS49-015確認")
    assert(getCard(HERA).name === "創界神ヘラ" && getCard(HERA).type === "nexus", "BS46-X10確認")
    assert(getCard(SAGA_PURPLE).braveKind === "saga" && getCard(SAGA_PURPLE).colors.length === 1 && getCard(SAGA_PURPLE).colors[0] === "purple", "紫1色神話ブレイヴ確認")
    assert(getCard(SAGA_WHITE).braveKind === "saga" && getCard(SAGA_WHITE).colors.length === 1 && getCard(SAGA_WHITE).colors[0] === "white", "白1色神話ブレイヴ確認")
    assert(getCard(NON_SAGA_PURPLE).type === "brave" && getCard(NON_SAGA_PURPLE).braveKind !== "saga", "非神話ブレイヴ確認")
    assert(getCard(ULTIMATE).type === "ultimate", "アルティメット確認")
    assert(getCard(GILGAMESH).name === "古の獣王ギルガメシュ", "BS48-RV006確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA1)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA1)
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

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 3) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombinedBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const b = createInstance(braveCardId, s.turn, 0)
    b.braveCombined = true
    s.players[pid].field.combinedBraves.push(b)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: b.instanceId }]
    refreshLevelAsOverrides(s)
    return b
}

function addColorTimed(s: GameState, pid: PlayerId, targetId: string, color: "red" | "purple" | "green" | "white" | "yellow" | "blue") {
    s.timedEffects.push({
        content: [{ type: "color", color }],
        target: { kind: "instance", instanceId: targetId },
        until: "turn",
        ownerPid: pid,
    })
    refreshLevelAsOverrides(s)
}

function toAttackAndDeclare(s: GameState, attackerId: string) {
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: attackerId }) === null, "アタック宣言")
}

function closeFlash(s: GameState) {
    for (let i = 0; i < 10 && s.isFlashTiming && !s.pendingChoice; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        if (err !== null) break
    }
}

console.log("=== 1. WSB-1: countOwnBraves（スピリット状態/合体中/2色/相手/非神話） ===")
{
    const s = game("wsb1")
    // スピリット状態・スピリット合体中・アルティメット合体中・創界神ネクサス合体中をすべて数える
    putSpirit(s, "p1", SAGA_PURPLE, 1)
    const spHost = putSpirit(s, "p1", C022, 1)
    putCombinedBrave(s, "p1", spHost, SAGA_PURPLE)
    const ultHost = putUltimate(s, "p1", ULTIMATE, 1)
    putCombinedBrave(s, "p1", ultHost, SAGA_WHITE)
    const gwHost = putGrandwalker(s, "p1", HERA, 2)
    putCombinedBrave(s, "p1", gwHost, SAGA_RED)
    // 非神話ブレイヴと相手の神話ブレイヴは数えない
    putSpirit(s, "p1", NON_SAGA_PURPLE, 1)
    putSpirit(s, "p2", SAGA_PURPLE, 1)

    assert(countOwnBraves(s, "p1", { sagaOnly: true }) === 4, "神話ブレイヴ合計4（スピリット状態＋3種ホスト合体）")
    assert(countOwnBraves(s, "p1", { sagaOnly: true, onlyColor: "purple" }) === 2, "紫1色神話ブレイヴ2つ")
    assert(countOwnBraves(s, "p1", { sagaOnly: true, onlyColor: "white" }) === 1, "白1色神話ブレイヴ1つ")
    assert(countOwnBraves(s, "p2", { sagaOnly: true, onlyColor: "purple" }) === 1, "相手側は自分の1つのみ")

    // 2色になった神話ブレイヴは color では数えるが onlyColor では数えない
    const twoColor = putSpirit(s, "p1", SAGA_PURPLE, 1)
    twoColor.colorOnlyAsContinuous = ["red"]
    assert(countOwnBraves(s, "p1", { sagaOnly: true, color: "purple" }) === 3, "2色神話ブレイヴも color:purple で数える")
    assert(countOwnBraves(s, "p1", { sagaOnly: true, onlyColor: "purple" }) === 2, "2色神話ブレイヴは onlyColor:purple で数えない")
}

console.log("=== 2. BS49-022 e1: アタック時 疲労破壊＋創界神ヘラ→相手ライフトラッシュ ===")
{
    // 2-1: 創界神ヘラあり＋疲労スピリットあり → 破壊＋ヘラのコア1個ボイド＋相手ライフ1個トラッシュ
    const s = game("c022-e1-ok")
    const atk = putSpirit(s, "p1", C022, 1)
    const hera = putGrandwalker(s, "p1", HERA, 2)
    putSpirit(s, "p2", VANILLA1, 1, true)
    const lifeBefore = s.players.p2.life
    const trashBefore = s.players.p2.trashCores
    const reserveBefore = s.players.p2.reserve
    toAttackAndDeclare(s, atk.instanceId)
    assert(s.players.p2.field.spirits.length === 0, "疲労スピリットを破壊")
    assert(hera.cores === 1, "創界神ヘラのコア1個をボイドへ")
    assert(s.players.p2.life === lifeBefore - 1, "相手ライフ-1")
    assert(s.players.p2.trashCores === trashBefore + 1, "相手ライフのコア1個が相手トラッシュへ")
    assert(s.players.p2.reserve === reserveBefore + 1, "破壊スピリットのコア1個のみリザーブへ（ライフ分はリザーブに行かない）")
}
{
    // 2-2: 創界神ヘラが無くても疲労アルティメットを破壊できる
    const s = game("c022-e1-no-hera")
    const atk = putSpirit(s, "p1", C022, 1)
    putUltimate(s, "p2", ULTIMATE, 1, true)
    const lifeBefore = s.players.p2.life
    toAttackAndDeclare(s, atk.instanceId)
    assert(s.players.p2.field.ultimates.length === 0, "ヘラ無しでも疲労アルティメットを破壊")
    assert(s.players.p2.life === lifeBefore, "ヘラ無しなのでライフは減らない")
}
{
    // 2-3: 回復状態の相手しかいない → 破壊できずヘラのコアも動かない
    const s = game("c022-e1-ready")
    const atk = putSpirit(s, "p1", C022, 1)
    const hera = putGrandwalker(s, "p1", HERA, 2)
    putSpirit(s, "p2", VANILLA1, 1, false)
    const lifeBefore = s.players.p2.life
    toAttackAndDeclare(s, atk.instanceId)
    assert(s.players.p2.field.spirits.length === 1, "回復状態は破壊されない")
    assert(hera.cores === 2 && s.players.p2.life === lifeBefore, "破壊していないのでヘラ・ライフ不変")
}
{
    // 2-4: 任意効果（断ったときは破壊しない）
    const s = game("c022-e1-decline", true)
    const atk = putSpirit(s, "p1", C022, 1)
    const hera = putGrandwalker(s, "p1", HERA, 2)
    putSpirit(s, "p2", VANILLA1, 1, true)
    toAttackAndDeclare(s, atk.instanceId)
    assert(s.pendingChoice?.kind === "option", "e1 任意確認が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice" }) === null, "任意を断る")
    assert(s.players.p2.field.spirits.length === 1 && hera.cores === 2, "断ったので破壊も支払いも無し")
}

console.log("=== 3. WSB-2 & BS49-022 e2: リザーブ2個ボイドでブロック可否（UI・サーバー一致＆ソウルコア） ===")
{
    // 3-1: 通常コア2個 → ブロック可・ボイドへ（トラッシュ増えない）。「ドール」を含む別スピリット(BS49-015)でも働く
    const s = game("c022-e2-doll-ok")
    putSpirit(s, "p1", C022, 3) // Lv2
    putSpirit(s, "p1", SAGA_PURPLE, 1)
    const doll = putSpirit(s, "p1", C015, 1)
    const blocker = putSpirit(s, "p2", VANILLA1, 1)
    s.players.p2.reserve = 2
    s.players.p2.soulCore = { zone: "trash" }
    const trashBefore = s.players.p2.trashCores
    toAttackAndDeclare(s, doll.instanceId)
    closeFlash(s)
    assert(canBlock(s, "p2", blocker, "p1", doll) === null, "画面判定：通常コア2個でブロック可")
    assert(validateBlock(s, "p2", blocker.instanceId) === null, "サーバー判定：通常コア2個でブロック可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ブロック実行")
    assert(s.players.p2.reserve === 0 && s.players.p2.trashCores === trashBefore, "リザーブ2個はボイドへ（トラッシュ不変）")
}
{
    // 3-2: リザーブ1個 → ブロック不可（画面・サーバー一致）
    const s = game("c022-e2-short")
    putSpirit(s, "p1", C022, 3)
    putSpirit(s, "p1", SAGA_PURPLE, 1)
    const doll = putSpirit(s, "p1", C015, 1)
    const blocker = putSpirit(s, "p2", VANILLA1, 1)
    s.players.p2.reserve = 1
    s.players.p2.soulCore = { zone: "trash" }
    toAttackAndDeclare(s, doll.instanceId)
    closeFlash(s)
    assert(canBlock(s, "p2", blocker, "p1", doll) !== null, "画面判定：リザーブ1個はブロック不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "サーバー判定：リザーブ1個はブロック不可")
}
{
    // 3-3: リザーブ2個のうち1個がソウルコア → ボイドに置けずブロック不可（画面・サーバー一致）
    const s = game("c022-e2-soul-short")
    putSpirit(s, "p1", C022, 3)
    putSpirit(s, "p1", SAGA_PURPLE, 1)
    const doll = putSpirit(s, "p1", C015, 1)
    const blocker = putSpirit(s, "p2", VANILLA1, 1)
    s.players.p2.reserve = 2
    s.players.p2.soulCore = { zone: "reserve" }
    toAttackAndDeclare(s, doll.instanceId)
    closeFlash(s)
    assert(canBlock(s, "p2", blocker, "p1", doll) !== null, "画面判定：ソウルコア込み2個はボイド不可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) !== null, "サーバー判定：ソウルコア込み2個はボイド不可")
}
{
    // 3-4: リザーブ3個のうち1個がソウルコア → 通常2個をボイドへ、ソウルコアはリザーブに残る
    const s = game("c022-e2-soul-ok")
    putSpirit(s, "p1", C022, 3)
    putSpirit(s, "p1", SAGA_PURPLE, 1)
    const doll = putSpirit(s, "p1", C015, 1)
    const blocker = putSpirit(s, "p2", VANILLA1, 1)
    s.players.p2.reserve = 3
    s.players.p2.soulCore = { zone: "reserve" }
    toAttackAndDeclare(s, doll.instanceId)
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "ソウルコア＋通常2個ならブロック可")
    assert(s.players.p2.reserve === 1 && s.players.p2.soulCore?.zone === "reserve", "ソウルコアはリザーブに残る")
}
{
    // 3-5: 「ドール」を含まないスピリットのアタックでは働かない／2色神話ブレイヴでも働かない
    const s = game("c022-e2-non-doll")
    putSpirit(s, "p1", C022, 3)
    putSpirit(s, "p1", SAGA_PURPLE, 1)
    const other = putSpirit(s, "p1", VANILLA1, 1)
    const blocker = putSpirit(s, "p2", VANILLA1, 1)
    s.players.p2.reserve = 0
    toAttackAndDeclare(s, other.instanceId)
    closeFlash(s)
    assert(canBlock(s, "p2", blocker, "p1", other) === null, "ドールを含まないスピリットはリザーブ0でもブロック可")

    const s2 = game("c022-e2-twocolor")
    putSpirit(s2, "p1", C022, 3)
    const two = putSpirit(s2, "p1", SAGA_PURPLE, 1)
    addColorTimed(s2, "p1", two.instanceId, "red")
    const doll2 = putSpirit(s2, "p1", C015, 1)
    const blocker2 = putSpirit(s2, "p2", VANILLA1, 1)
    s2.players.p2.reserve = 0
    toAttackAndDeclare(s2, doll2.instanceId)
    closeFlash(s2)
    assert(canBlock(s2, "p2", blocker2, "p1", doll2) === null, "2色神話ブレイヴでは働かない")
}
{
    // 3-6: 既存の trash（BS48-RV006）はソウルコア込み2個でトラッシュへ置けるまま
    const s = game("wsb2-trash-unchanged")
    const g = putSpirit(s, "p1", GILGAMESH, 3) // Lv2
    const blocker = putSpirit(s, "p2", VANILLA1, 1)
    s.players.p2.reserve = 2
    s.players.p2.soulCore = { zone: "reserve" }
    const trashBefore = s.players.p2.trashCores
    toAttackAndDeclare(s, g.instanceId)
    closeFlash(s)
    assert(canBlock(s, "p2", blocker, "p1", g) === null, "既存trashはソウルコア込み2個でブロック可")
    assert(handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId }) === null, "既存trashブロック実行")
    assert(s.players.p2.reserve === 0 && s.players.p2.trashCores === trashBefore + 2, "既存trashはトラッシュ+2")
}

console.log("=== 4. BS49-045 クリシュナーガ・イクサト（e1コスト3・e2召喚時・e3アタック/ブロック時） ===")
{
    // 4-1: e1 相手の手札+手元が6枚以上で手札コスト3、5枚なら元コスト5、場に出た後は印刷コスト5
    const s = game("c045-e1")
    s.players.p1.hand = [C045]
    s.players.p2.hand = [VANILLA1, VANILLA1, VANILLA1]
    s.players.p2.tegamoto = [VANILLA1, VANILLA1]
    assert(effectiveCost(s, "p1", getCard(C045)) === 5, "相手手札3+手元2=5枚では元コスト5")
    s.players.p2.hand.push(VANILLA1)
    assert(effectiveCost(s, "p1", getCard(C045)) === 3, "相手手札4+手元2=6枚で手札コスト3")
    const res = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(res === null, "コスト3で召喚成功")
    const onField = s.players.p1.field.spirits.find((sp) => sp.cardId === C045)!
    assert(instAllCosts(onField).includes(5) && !instAllCosts(onField).includes(3), "場に出た後のコストは印刷の5")
}
{
    // 4-2: e2 召喚時（バースト破棄＋手札の白神話ブレイヴ無料召喚。バースト無しでも召喚可）
    const s = game("c045-e2-burst")
    placeBurst(s, "p2", SUMMON_BURST)
    s.players.p1.hand = [C045, SAGA_WHITE]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "045召喚")
    assert(!s.players.p2.burstSet, "相手バースト破棄")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === SAGA_WHITE) || s.players.p1.field.combinedBraves.some((b) => b.cardId === SAGA_WHITE), "白神話ブレイヴ無料召喚")

    const s2 = game("c045-e2-noburst")
    s2.players.p1.hand = [C045, SAGA_WHITE]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "バースト無しで045召喚")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === SAGA_WHITE) || s2.players.p1.field.combinedBraves.some((b) => b.cardId === SAGA_WHITE), "バースト無しでも白神話ブレイヴ召喚可")
}
{
    // 4-3: e3 Lv2 アタック時（手札/デッキ下を自分が選ぶ・個体ごとターン1・神話ブレイヴ無しのときは回数を消費しない）
    const s = game("c045-e3-choose", true)
    const sp = putSpirit(s, "p1", C045, 2) // Lv2
    const oppSp = putSpirit(s, "p2", VANILLA4, 1)
    // 最初は神話ブレイヴ無し → 発揮せず回数も消費しない
    toAttackAndDeclare(s, sp.instanceId)
    assert(s.pendingChoice === null && s.players.p2.field.spirits.length === 1, "神話ブレイヴ無しは不発")
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    // 回復して神話ブレイヴを置いたあとの2回目アタック → 枠が残っているので発揮！デッキの下を選ぶ
    sp.isRested = false
    putSpirit(s, "p1", SAGA_RED, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "神話ブレイヴ出現後の再アタック")
    assert(s.pendingChoice?.kind === "option", "手札/デッキ下の選択が出る")
    const optBottom = s.pendingChoice?.kind === "option" ? s.pendingChoice.options?.[1] ?? "" : ""
    assert(handleAction(s, "p1", { type: "resolveChoice", option: optBottom }) === null, "デッキの下を選ぶ")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA4, "相手スピリットをデッキの下へ")
    // 同じ個体の3回目アタック → すでに使用済みなので不発
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    sp.isRested = false
    putSpirit(s, "p2", VANILLA3, 1)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp.instanceId }) === null, "同個体3回目アタック")
    assert(s.pendingChoice === null && s.players.p2.field.spirits.length === 1, "同個体ターン2回目は不発")
    // 別個体の BS49-045 は個体ごとなので発揮し、手札に戻すを選べる
    closeFlash(s)
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    const sp2 = putSpirit(s, "p1", C045, 2)
    assert(handleAction(s, "p1", { type: "attack", instanceId: sp2.instanceId }) === null, "別個体アタック")
    assert(s.pendingChoice?.kind === "option", "別個体は個体ごとで発揮")
    const optHand = s.pendingChoice?.kind === "option" ? s.pendingChoice.options?.[0] ?? "" : ""
    assert(handleAction(s, "p1", { type: "resolveChoice", option: optHand }) === null, "手札に戻すを選ぶ")
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.hand.includes(VANILLA3), "別個体で相手を手札へ")
    assert(oppSp.cardId === VANILLA4, "参照確認")
}

console.log("=== 5. BS49-048 聖刻兵スナイパー・ベイク（e1最高コストデッキ下・e2重装甲） ===")
{
    // 5-1: e1 バースト破棄＋最もコストの高い相手が2体いるときは自分が選ぶ（バースト無しでも戻す）
    const s = game("c048-e1-tie", true)
    placeBurst(s, "p2", SUMMON_BURST)
    putSpirit(s, "p2", VANILLA1, 1)
    const high1 = putSpirit(s, "p2", VANILLA4, 1)
    const high2 = putSpirit(s, "p2", VANILLA4, 1)
    s.players.p1.hand = [C048]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "048召喚")
    assert(!s.players.p2.burstSet, "相手バースト破棄")
    assert(s.pendingChoice?.kind === "target", "最高コスト同率が2体なので選択待ち")
    if (s.pendingChoice?.kind === "target") {
        assert(s.pendingChoice.candidates.length === 2 && s.pendingChoice.candidates.includes(high1.instanceId) && s.pendingChoice.candidates.includes(high2.instanceId), "候補はコスト4の2体のみ")
    }
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: high2.instanceId }) === null, "high2を選択")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === high1.instanceId) && !s.players.p2.field.spirits.some((sp) => sp.instanceId === high2.instanceId), "選んだhigh2だけがデッキ下へ")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA4, "デッキ下確認")

    // バースト無しでも戻す
    const s2 = game("c048-e1-noburst")
    putSpirit(s2, "p2", VANILLA4, 1)
    s2.players.p1.hand = [C048]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "バースト無し048召喚")
    assert(s2.players.p2.field.spirits.length === 0, "バースト無しでも最高コストをデッキ下へ")
}
{
    // 5-2: e2 Lv2 神話ブレイヴがある間【重装甲：赤/紫/黄】
    const s = game("c048-e2")
    const sp = putSpirit(s, "p1", C048, 2) // Lv2
    assert(!hasHeavyArmorAgainst(sp, ["red"], s), "神話ブレイヴ無しでは重装甲なし")
    putSpirit(s, "p1", SAGA_RED, 1)
    assert(hasHeavyArmorAgainst(sp, ["red"], s), "赤に重装甲あり")
    assert(hasHeavyArmorAgainst(sp, ["purple"], s), "紫に重装甲あり")
    assert(hasHeavyArmorAgainst(sp, ["yellow"], s), "黄に重装甲あり")
    assert(!hasHeavyArmorAgainst(sp, ["white"], s), "白には重装甲なし")
    // Lv1 に落とすと重装甲なし
    sp.cores = 1
    refreshLevelAsOverrides(s)
    assert(!hasHeavyArmorAgainst(sp, ["red"], s), "Lv1では重装甲なし")
}

console.log("=== 6. BS49-050 セブンシスターズ アルキュオネー（e1コスト5・e2/e3シンボル数デッキ下） ===")
{
    // 6-1: e1 白1色の神話ブレイヴがある間、手札コスト5（2色や他色や相手では置換なし=元コスト8のまま、場に出たら8）
    const s = game("c050-e1")
    s.players.p1.hand = [C050]
    assert(zoneCardCostAs(s, "p1", getCard(C050), "hand") === undefined, "神話ブレイヴ無しは置換なし（コスト8）")
    putSpirit(s, "p1", SAGA_PURPLE, 1)
    assert(zoneCardCostAs(s, "p1", getCard(C050), "hand") === undefined, "紫神話ブレイヴでは置換なし（コスト8）")
    const twoWhite = putSpirit(s, "p1", SAGA_WHITE, 1)
    addColorTimed(s, "p1", twoWhite.instanceId, "red")
    assert(zoneCardCostAs(s, "p1", getCard(C050), "hand") === undefined, "白赤2色の神話ブレイヴでは置換なし（コスト8）")
    putSpirit(s, "p2", SAGA_WHITE, 1)
    assert(zoneCardCostAs(s, "p1", getCard(C050), "hand") === undefined, "相手の白1色神話ブレイヴでは置換なし（コスト8）")
    putSpirit(s, "p1", SAGA_WHITE, 1)
    assert(zoneCardCostAs(s, "p1", getCard(C050), "hand") === 5, "自分の白1色神話ブレイヴでコスト5")
    assert(effectiveCost(s, "p1", getCard(C050)) === 3, "コスト5から白軽減2（白2体）で支払コスト3")
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "コスト5で召喚")
    const onField = s.players.p1.field.spirits.find((sp) => sp.cardId === C050)!
    assert(instAllCosts(onField).includes(8) && !instAllCosts(onField).includes(5), "場に出た後のコストは印刷の8")
}
{
    // 6-2: e2/e3 Lv1はシンボル1つで1体、Lv2は白シンボル+1後の2つで2体、戻す順番を自分が選ぶ
    const s1 = game("c050-lv1")
    const sp1 = putSpirit(s1, "p1", C050, 1) // Lv1
    putSpirit(s1, "p2", VANILLA1, 1)
    putSpirit(s1, "p2", VANILLA3, 1)
    toAttackAndDeclare(s1, sp1.instanceId)
    assert(s1.players.p2.field.spirits.length === 1, "Lv1はシンボル1つで1体だけ戻す")

    const s2 = game("c050-lv2", true)
    const sp2 = putSpirit(s2, "p1", C050, 2) // Lv2
    const eA = putSpirit(s2, "p2", VANILLA1, 1)
    const eB = putSpirit(s2, "p2", VANILLA3, 1)
    const eC = putSpirit(s2, "p2", VANILLA4, 1)
    toAttackAndDeclare(s2, sp2.instanceId)
    // 対象2体を1体ずつ選び、戻す順番を自分が選ぶ
    assert(s2.pendingChoice?.kind === "target", "Lv2はシンボル2つで対象選択1体目")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: eB.instanceId }) === null, "1体目eB選択")
    assert(s2.pendingChoice?.kind === "target", "2体目選択")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: eC.instanceId }) === null, "2体目eC選択")
    if (s2.pendingChoice?.kind === "card") {
        assert(handleAction(s2, "p1", { type: "resolveChoice", order: [VANILLA4, VANILLA3] }) === null, "戻す順番を選択")
    }
    assert(s2.players.p2.field.spirits.length === 1 && s2.players.p2.field.spirits[0]!.instanceId === eA.instanceId, "2体戻してeAだけ残る")
    const deck = s2.players.p2.deck
    assert(
        (deck[deck.length - 2] === VANILLA4 && deck[deck.length - 1] === VANILLA3) ||
            (deck[deck.length - 2] === VANILLA3 && deck[deck.length - 1] === VANILLA4),
        "選んだ2体がデッキ下へ",
    )
}

console.log("=== 7. BS49-015 × BS49-022 連携（トラッシュ回収・オープン2枚・バースト封じ） ===")
{
    // 7-1: BS49-022 を召喚するとトラッシュの BS49-015 が手札に戻る
    const s = game("c015-return")
    s.players.p1.trashCards.push(C015)
    s.players.p1.hand = [C022]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "022召喚")
    assert(s.players.p1.hand.includes(C015) && !s.players.p1.trashCards.includes(C015), "トラッシュの015が手札に戻る")
}
{
    // 7-2: BS49-022 がいるときの BS49-015 召喚時（オープン2枚から022＋紫1色神話ブレイヴ回収・相手バースト発動不可）
    const s = game("c015-with-022")
    putSpirit(s, "p1", C022, 1)
    placeBurst(s, "p2", SUMMON_BURST)
    s.players.p1.deck.unshift(C022, SAGA_PURPLE) // 先頭が山札の上（2枚オープンで C022 と SAGA_PURPLE）
    s.players.p1.hand = [C015]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "022ありで015召喚")
    assert(s.players.p1.hand.includes(C022) && s.players.p1.hand.includes(SAGA_PURPLE), "022と紫1色神話ブレイヴを手札に加える")
    assert(s.players.p2.burstSet && s.pendingChoice === null, "022がいるので相手の召喚時バーストは発動できない")
}
{
    // 7-3: BS49-022 がいないときの BS49-015 召喚時 → 相手の召喚時バーストが発動できる
    const s = game("c015-without-022", true)
    placeBurst(s, "p2", SUMMON_BURST)
    s.players.p1.deck.unshift(VANILLA1, VANILLA1)
    s.players.p1.hand = [C015]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "022無しで015召喚")
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p1") {
        const acceptOpt = s.pendingChoice.options?.[0] ?? ""
        assert(handleAction(s, "p1", { type: "resolveChoice", option: acceptOpt }) === null, "015のオープンを承諾")
    }
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "022がいないので相手バースト発動確認が出る")
}

console.log("すべてのチェックに合格しました 🎉（part2203）")
