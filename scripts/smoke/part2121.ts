// smoke パート2121（超煌臨編 小さい部品5つ S4〜S8 と8枚。#2302）
// S4 本来のコスト絞り込み / S5 【強化】でないBP-上乗せ / S6 手札+手元比較 /
// S7 相手手元を種類で数える / S8 相手が[ソウルコア]をトラッシュに置けない
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    fireSummonTrigger,
    fireTrigger,
    getCard,
    giveTimed,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    spiritHasFamily,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { summonDenial } from "../../server/src/logic/summonGate"
import { soulCoreToTrashBlocked } from "../../shared/rules/constraints"
import { kourinCheck } from "../../shared/rules/kourin"
import { validatePaySources } from "../../server/src/logic/RuleValidator"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const CLAW_BIRD = "BS10-024" // カモメーヴェ（緑・コスト3・爪鳥・バニラ）
const CLAW_ULT = "BS29-046" // アルティメット・ハシビロウ（緑・爪鳥アルティメット）
const PRINTED6 = "BS02-023" // 双蛇ヒュドラム（紫・本来コスト6・バニラ）
const PRINTED7 = "BS03-068" // フォルトロス（黄・本来コスト7・バニラ）
const COST2 = "BS01-005" // アイバーン（赤・コスト2・バニラ）
const BP13000 = "BS31-035" // エルダームース（緑・Lv1 BP13000）
const KYOKA_SUPPRESS = "BS21-053" // 星喰いのヤシガニド（Lv2 opponentKyokaSuppressed）
const KOURIN = "BS45-008" // 医神龍アイスクラーピウスドラゴン（《煌臨》コスト4以上・ソウルはトラッシュ）
const SEA_CHIEF = "BS15-051" // 虚海獣エメヒドラル（青・海首）

function game(name: string, interactive = false): GameState {
    const s = createGame(name, { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 40 }, p2: { [VANILLA]: 40 } })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 20
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].deck = Array.from({ length: 40 }, () => VANILLA)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    const type = getCard(cardId).type
    if (type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (type === "magic") s.players[pid].field.magics.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function answerOption(s: GameState, pid: PlayerId, includes: string): boolean {
    const pc = s.pendingChoice
    if (!pc || pc.kind !== "option") return false
    const opt = (pc.options ?? []).find((o) => o.includes(includes))
    if (opt === undefined) return false
    return handleAction(s, pid, { type: "resolveChoice", option: opt }) === null
}

function answerTarget(s: GameState, pid: PlayerId, instanceId: string): boolean {
    const pc = s.pendingChoice
    if (!pc || pc.kind !== "target" || !pc.candidates.includes(instanceId)) return false
    return handleAction(s, pid, { type: "resolveChoice", instanceId }) === null
}

function drainOptions(s: GameState, max = 20): void {
    for (let i = 0; i < max && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "card") {
            const idx = pc.cardIndices?.[0]
            if (idx === undefined) break
            if (handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: idx }) !== null) break
        } else if (pc.kind === "option" && pc.optional && pc.prompt.includes("支払って効果を発揮しますか")) {
            // バースト thenPay は断る（フラッシュ側は別場面で見る）
            if (handleAction(s, pc.pid, { type: "resolveChoice" }) !== null) break
        } else if (pc.kind === "option") {
            const opt = (pc.options ?? [])[0]
            if (opt === undefined) break
            if (handleAction(s, pc.pid, { type: "resolveChoice", option: opt }) !== null) break
        } else if (pc.kind === "target") {
            const id = pc.candidates[0]
            if (id === undefined) break
            if (handleAction(s, pc.pid, { type: "resolveChoice", instanceId: id }) !== null) break
        } else break
    }
}

function toAttack(s: GameState): void {
    handleAction(s, "p1", { type: "nextPhase" })
}

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard("BS48-033").name === "ベニテングジカ" && getCard("BS48-033").cost === 3, "BS48-033")
    assert(getCard("BS48-095").name === "ベラドンナフィールド" && getCard("BS48-095").type === "magic", "BS48-095")
    assert(getCard("BS49-073").name === "歴戦の天空勇士アク・ヴァルチャー" && getCard("BS49-073").type === "ultimate", "BS49-073")
    assert(getCard("BS50-041").name === "ヴィシュナーガ・チャンダス", "BS50-041")
    assert(getCard("BS50-043").name === "ヴィシュナーガ・ヴァターラ", "BS50-043")
    assert(getCard("BS50-RV010").name === "冥皇封滅呪" && getCard("BS50-RV010").type === "magic", "BS50-RV010")
    assert(getCard("BS51-075").name === "天霞龍ミカグラハイドラ" && getCard("BS51-075").family.includes("海首"), "BS51-075")
    assert(getCard("BS51-092").name === "リコリスフィールド" && getCard("BS51-092").type === "magic", "BS51-092")
    assert(getCard(VANILLA).family.includes("地竜"), "VANILLAは地竜")
    assert(getCard(CLAW_BIRD).family.includes("爪鳥") && getCard(CLAW_BIRD).effects.length === 0, "CLAW_BIRD")
    assert(getCard(PRINTED6).cost === 6 && getCard(PRINTED7).cost === 7, "本来コスト6/7")
}

console.log("=== S7 BS48-033: 相手手元スピリット2枚以上でライフ追加減少 ===")
{
    const s = game("s7-yes", true)
    const atk = put(s, "p1", "BS48-033", 1)
    s.players.p2.tegamoto = [VANILLA, COST2]
    const reserveBefore = s.players.p2.reserve
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "S7: アタック")
    assert(takeLifeAndResolve(s, "p2") === null, "S7: ライフで受ける")
    drainOptions(s)
    assert(s.players.p2.life === 3, `S7: アタック1+追加1でライフ5→3（実値:${s.players.p2.life}）`)
    assert(s.players.p2.reserve === reserveBefore + 2, `S7: 追加分はリザーブへ（${reserveBefore}→${s.players.p2.reserve} trash:${s.players.p2.trashCores}）`)
}
{
    const s = game("s7-no", true)
    const atk = put(s, "p1", "BS48-033", 1)
    s.players.p2.tegamoto = [VANILLA, "BS48-095"] // スピリット1+マジック1
    assert(s.players.p2.tegamoto.length === 2, "S7前提: 手元2枚だがスピリットは1枚")
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    takeLifeAndResolve(s, "p2")
    drainOptions(s)
    assert(s.players.p2.life === 4, `S7: スピリット1枚では追加なし（実値:${s.players.p2.life}）`)
}
{
    // 別のスピリットのアタックでは働かない（selfOnly）
    const s = game("s7-other", true)
    put(s, "p1", "BS48-033", 1)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.tegamoto = [VANILLA, COST2]
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    takeLifeAndResolve(s, "p2")
    drainOptions(s)
    assert(s.players.p2.life === 4, `S7: 他スピリットのアタックでは追加なし（実値:${s.players.p2.life}）`)
}

console.log("=== S5 BS48-095: フラッシュ自身は上乗せなし、場に残ってから上乗せ ===")
{
    const s = game("s5-095", true)
    const big = put(s, "p2", BP13000, 1) // BP13000
    const small = put(s, "p2", VANILLA, 2) // BP3000
    s.players.p1.hand = ["BS48-095"]
    assert(spiritHasFamily(s, "p1", put(s, "p1", "BS48-095", 0), "楽族"), "S5: 場の華マジックは楽族")
    s.players.p1.field.magics = []
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "S5: 095使用")
    // BP0破壊の任意確認に答える
    drainOptions(s)
    assert(!s.players.p2.field.spirits.includes(small), "S5: BP0になった小さい方は破壊")
    assert(s.players.p2.field.spirits.includes(big), "S5: BP13000-12000=1000残る（自身のフラッシュに+1000なし）")
    assert(effectiveBp(s, "p2", big) === 1000, `S5: 実効BP1000（実値:${effectiveBp(s, "p2", big)}）`)
    assert(s.players.p1.field.magics.some((m) => m.cardId === "BS48-095"), "S5: フィールドに置かれる")
    // 場に残った後は別のBP-効果に+1000
    resolveAction(s, "p1", null, { type: "bpMinus", amount: 500, count: 1, filter: { kinds: ["spirit"] } })
    drainOptions(s)
    assert(effectiveBp(s, "p2", big) === 0, `S5: 500+1000でBP0（実値:${effectiveBp(s, "p2", big)}）`)
}
{
    // opponentKyokaSuppressed でも止まらない
    const s = game("s5-suppress", true)
    put(s, "p1", "BS48-095", 0)
    put(s, "p2", KYOKA_SUPPRESS, 4) // Lv2
    const target = put(s, "p2", VANILLA, 3) // BP4000
    resolveAction(s, "p1", null, { type: "bpMinus", amount: 1000, count: 1, filter: { kinds: ["spirit"] } })
    // 対象選択が出たら target を選ぶ
    if (s.pendingChoice?.kind === "target") answerTarget(s, "p1", target.instanceId)
    drainOptions(s)
    assert(effectiveBp(s, "p2", target) === 2000, `S5: 強化抑制中でも1000+1000（実値:${effectiveBp(s, "p2", target)}）`)
}
{
    // 手札にある間は上乗せしない
    const s = game("s5-hand", true)
    s.players.p1.hand = ["BS48-095"]
    const target = put(s, "p2", VANILLA, 3)
    resolveAction(s, "p1", null, { type: "bpMinus", amount: 1000, count: 1, filter: { kinds: ["spirit"] } })
    drainOptions(s)
    assert(effectiveBp(s, "p2", target) === 3000, `S5: 手札では上乗せなし（実値:${effectiveBp(s, "p2", target)}）`)
}

console.log("=== S5 BS51-092: BP-3000で0になったものだけデッキ下 ===")
{
    const s = game("s5-092", true)
    const a = put(s, "p2", VANILLA, 2) // BP3000 → 0
    const b = put(s, "p2", VANILLA, 3) // BP4000 → 1000
    const c = put(s, "p2", COST2, 1) // BP2000、既にBP0ではない
    giveTimed(s, c, { type: "bp", amount: -2000 }, "turn", "p2")
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p2", c) === 0, "S5前提: cは使用前からBP0")
    s.players.p1.hand = ["BS51-092"]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "S5: 092使用")
    // 対象2体選択
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            const pick = [a, b].find((x) => pc.candidates.includes(x.instanceId) && !(pc.selectedIds ?? []).includes(x.instanceId))
            if (pick) { answerTarget(s, "p1", pick.instanceId); continue }
            handleAction(s, "p1", { type: "resolveChoice" })
        } else drainOptions(s, 1)
    }
    drainOptions(s)
    assert(!s.players.p2.field.spirits.includes(a), "S5: BP0になったaはデッキ下へ")
    assert(s.players.p2.deck[s.players.p2.deck.length - 1] === VANILLA, "S5: デッキ下にある")
    assert(s.players.p2.field.spirits.includes(b), "S5: bは残る")
    assert(s.players.p2.field.spirits.includes(c), "S5: 前からBP0のcは戻らない")
    assert(s.players.p1.field.magics.some((m) => m.cardId === "BS51-092"), "S5: 092は場に残る")
    const magic092 = s.players.p1.field.magics.find((m) => m.cardId === "BS51-092")!
    assert(spiritHasFamily(s, "p1", magic092, "楽族"), "S5: 092も楽族")
    // 場に残った後は別のBP-効果に+1000（b: BP1000 → 500+1000で0）
    resolveAction(s, "p1", null, { type: "bpMinus", amount: 500, count: 1, filter: { kinds: ["spirit"] } })
    if (s.pendingChoice?.kind === "target") answerTarget(s, "p1", b.instanceId)
    drainOptions(s)
    assert(effectiveBp(s, "p2", b) === 0, `S5: 092の上乗せでBP0（実値:${effectiveBp(s, "p2", b)}）`)
}

console.log("=== BS49-073: 召喚条件・オープン無視・回復/疲労 ===")
{
    const s = game("073-cond")
    assert(summonDenial(s, { pid: "p1", cardId: "BS49-073", from: "hand", cause: "normal", paid: true }) !== null, "073: 爪鳥0で通常召喚不可")
    assert(summonDenial(s, { pid: "p1", cardId: "BS49-073", from: "revealed", cause: "effect", paid: true }) === null, "073: オープン召喚は条件無視")
    assert(summonDenial(s, { pid: "p1", cardId: "BS49-073", from: "tegamoto", cause: "normal", paid: true }) !== null, "073: 手元召喚は無視できない")
    put(s, "p1", CLAW_BIRD, 1)
    assert(summonDenial(s, { pid: "p1", cardId: "BS49-073", from: "hand", cause: "normal", paid: true }) === null, "073: 爪鳥ありで召喚可")
}
{
    const s = game("073-attack", true)
    const ult = put(s, "p1", "BS49-073", 3) // Lv4
    const enemy = put(s, "p2", VANILLA, 1)
    toAttack(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId }) === null, "073: アタック")
    drainOptions(s)
    assert(!ult.isRested, "073: アタック時に回復できる")
    assert(enemy.isRested, "073: 相手スピリット1体疲労")
}

{
    // ブロック時も同じ枠で回復+疲労（e5）
    const s = game("073-block", true)
    const ult = put(s, "p1", "BS49-073", 3) // Lv4
    const enemy = put(s, "p2", VANILLA, 1)
    const bystander = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    assert(handleAction(s, "p2", { type: "attack", instanceId: enemy.instanceId }) === null, "073: 相手アタック")
    drainOptions(s)
    // フラッシュを閉じてブロック
    for (let i = 0; i < 6 && s.isFlashTiming && s.battle && !s.pendingChoice; i++) {
        handleAction(s, s.priorityPlayer, { type: "pass" })
    }
    assert(handleAction(s, "p1", { type: "block", instanceId: ult.instanceId }) === null, "073: ブロック")
    drainOptions(s)
    assert(!ult.isRested, "073: ブロック時に回復できる")
    assert(bystander.isRested || enemy.isRested, "073: ブロック時も相手スピリット1体疲労")
}

console.log("=== S6 BS50-041/043: 手札+手元比較はバウンス後 ===")
{
    const s = game("s6-041", true)
    const me = put(s, "p1", "BS50-041", 3) // Lv2
    const enemy = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA]
    s.players.p2.hand = []
    // バウンス後: 自分1、相手1 → 同じでコア+1
    const coresBefore = me.cores
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    if (s.pendingChoice?.kind === "target") answerTarget(s, "p1", enemy.instanceId)
    drainOptions(s)
    assert(s.players.p2.hand.includes(VANILLA), "S6: 相手スピリットは手札へ")
    assert(me.cores === coresBefore + 1, `S6: 同数でコア+1（実値:${me.cores}）`)
}
{
    const s = game("s6-041-no", true)
    const me = put(s, "p1", "BS50-041", 3)
    const enemy = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = [VANILLA, VANILLA, VANILLA]
    s.players.p2.hand = []
    const coresBefore = me.cores
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    if (s.pendingChoice?.kind === "target") answerTarget(s, "p1", enemy.instanceId)
    drainOptions(s)
    assert(me.cores === coresBefore, "S6: 自分の方が多いとコアなし")
}
{
    const s = game("s6-043", true)
    const me = put(s, "p1", "BS50-043", 1)
    const enemy = put(s, "p2", VANILLA, 1)
    s.players.p1.hand = []
    s.players.p2.hand = [VANILLA]
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    if (s.pendingChoice?.kind === "target") answerTarget(s, "p1", enemy.instanceId)
    drainOptions(s)
    assert(!me.isRested, "S6: 043は同数以下で回復")
}

console.log("=== BS50-041 手札起動: メインにコスト4以下を戻して2コスト召喚 ===")
{
    const s = game("041-hand", true)
    const enemy = put(s, "p2", COST2, 1)
    s.players.p1.hand = ["BS50-041"]
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS50-041-e1" }) === null, "041: 手札起動")
    drainOptions(s)
    if (s.pendingChoice?.kind === "target") answerTarget(s, "p1", enemy.instanceId)
    drainOptions(s)
    assert(s.players.p2.hand.includes(COST2), "041: 相手は手札へ")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS50-041"), "041: 召喚されている")
    assert(s.players.p1.reserve < reserveBefore, "041: 2コスト+維持コア支払い")
}
{
    const s = game("041-hand-no", true)
    put(s, "p2", PRINTED7, 1) // コスト7のみ
    s.players.p1.hand = ["BS50-041"]
    const err = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BS50-041-e1" })
    drainOptions(s)
    assert(err !== null || !s.players.p1.field.spirits.some((x) => x.cardId === "BS50-041"), "041: コスト4以下なしでは召喚しない")
}

console.log("=== S4 BS50-RV010 バースト: 本来コスト6以下 / コスト2以下全員 ===")
{
    const s = game("s4-burst", true)
    const p6 = put(s, "p2", PRINTED6, 1)
    p6.isRested = true
    giveTimed(s, p6, { type: "cost", amount: 1 }, "turn", "p2") // 現在コスト7
    const p7 = put(s, "p2", PRINTED7, 1)
    p7.isRested = true
    giveTimed(s, p7, { type: "cost", amount: -1 }, "turn", "p2") // 現在コスト6
    refreshLevelAsOverrides(s)
    placeBurst(s, "p1", "BS50-RV010")
    const atk = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    takeLifeAndResolve(s, "p1")
    // バースト確認→モード選択→対象選択
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.optional && pc.prompt.includes("支払って効果を発揮しますか")) {
            handleAction(s, pc.pid, { type: "resolveChoice" })
        } else if (pc.kind === "option") {
            const opt = (pc.options ?? []).find((o) => o.includes("本来のコスト")) ?? (pc.options ?? [])[0]
            if (opt === undefined) break
            handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
        } else if (pc.kind === "target") {
            assert(pc.candidates.includes(p6.instanceId), "S4: 本来6（現在7）が候補")
            assert(!pc.candidates.includes(p7.instanceId), "S4: 本来7（現在6）は候補でない")
            answerTarget(s, pc.pid, p6.instanceId)
        } else break
    }
    drainOptions(s)
    assert(!s.players.p2.field.spirits.includes(p6), "S4: 本来コスト6以下を破壊")
    assert(s.players.p2.field.spirits.includes(p7), "S4: 本来コスト7は残る")
}
{
    const s = game("s4-burst2", true)
    const a = put(s, "p2", COST2, 4)
    const b = put(s, "p2", VANILLA, 3)
    const c = put(s, "p2", PRINTED6, 3)
    placeBurst(s, "p1", "BS50-RV010")
    const atk = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "attack"
    const reserveBefore = s.players.p2.reserve
    handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    takeLifeAndResolve(s, "p1")
    for (let i = 0; i < 12 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "option" && pc.optional && pc.prompt.includes("支払って効果を発揮しますか")) {
            handleAction(s, pc.pid, { type: "resolveChoice" })
        } else if (pc.kind === "option") {
            const opt = (pc.options ?? []).find((o) => o.includes("コスト2以下")) ?? (pc.options ?? [])[0]
            if (opt === undefined) break
            handleAction(s, pc.pid, { type: "resolveChoice", option: opt })
        } else drainOptions(s, 1)
    }
    drainOptions(s)
    assert(a.cores === 2 && b.cores === 1, `S4: コスト2以下全員コア-2（a:${a.cores} b:${b.cores}）`)
    assert(c.cores === 3, "S4: コスト6は対象外")
    assert(s.players.p2.reserve >= reserveBefore + 4, "S4: コアは相手リザーブへ")
}
{
    // フラッシュ: 相手が選んで破壊、その後自分1体破壊
    const s = game("rv010-flash", true)
    const enemy = put(s, "p2", VANILLA, 1)
    const mine = put(s, "p1", VANILLA, 1)
    s.players.p1.hand = ["BS50-RV010"]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "RV010: フラッシュ使用")
    for (let i = 0; i < 10 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.kind === "target") {
            const id = pc.candidates.includes(enemy.instanceId) ? enemy.instanceId : mine.instanceId
            answerTarget(s, pc.pid, id)
        } else drainOptions(s, 1)
    }
    assert(!s.players.p2.field.spirits.includes(enemy), "RV010: 相手スピリット破壊")
    assert(!s.players.p1.field.spirits.includes(mine), "RV010: 自分スピリットも破壊")
}

console.log("=== BS51-075 召喚時: 地竜1体にコア2個 ===")
{
    const s = game("075-summon", true)
    const dragon = put(s, "p1", VANILLA, 1)
    const other = put(s, "p1", VANILLA, 1)
    const me = put(s, "p1", "BS51-075", 1)
    fireSummonTrigger(s, "p1", me)
    drainOptions(s)
    if (s.pendingChoice?.kind === "target") answerTarget(s, "p1", dragon.instanceId)
    drainOptions(s)
    assert(dragon.cores === 3 && other.cores === 1, `075: 1体に2個（dragon:${dragon.cores} other:${other.cores}）`)
}

console.log("=== S8: アタック中の[ソウルコア]トラッシュ禁止 ===")
function s8Setup(name: string, attackerCard: string, attackerCores: number, sourceCard: string, sourceCores: number) {
    const s = game(name, true)
    const source = put(s, "p1", sourceCard, sourceCores)
    const atk = attackerCard === sourceCard && attackerCores === sourceCores ? source : put(s, "p1", attackerCard, attackerCores)
    s.players.p2.soulCore = { zone: "reserve" }
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    drainOptions(s)
    return { s, source, atk }
}
{
    // BS51-075 Lv2 + 他の地竜アタック → 禁止
    const { s } = s8Setup("s8-075", VANILLA, 1, "BS51-075", 2)
    assert(s.battle !== null, "S8前提: バトル中")
    assert(soulCoreToTrashBlocked(s, "p2"), "S8: 他地竜アタック中は禁止")
    // 通常コスト支払い（リザーブのソウルをコストに）不可
    s.players.p2.hand = [COST2]
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err !== null, `S8: ソウルをコストに召喚不可（err:${err}）`)
    assert(s.players.p2.soulCore?.zone === "reserve", "S8: ソウルはリザーブに残る")
    // 効果移動 moveSoulCore to trash 不可
    resolveAction(s, "p2", null, { type: "moveSoulCore", to: "trash" } as never)
    assert(s.players.p2.soulCore?.zone === "reserve", "S8: 効果でトラッシュへ置けない")
    // removeCores to trash でソウルを含めない
    const victim = put(s, "p2", VANILLA, 1)
    victim.soulCoreOn = true
    s.players.p2.soulCore = { zone: "instance", instanceId: victim.instanceId }
    resolveAction(s, "p1", null, { type: "removeCores", from: ["spirit"], count: 1, to: "trash" } as never)
    drainOptions(s)
    assert(s.players.p2.soulCore?.zone === "instance", "S8: コア除去（トラッシュ行き）でソウルは残る")
}
{
    // BS51-075 自身のアタックでは働かない
    const s = game("s8-075-self", true)
    const me = put(s, "p1", "BS51-075", 2)
    s.players.p2.soulCore = { zone: "reserve" }
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    drainOptions(s)
    assert(s.battle !== null, "S8前提: 自身アタック中")
    assert(!soulCoreToTrashBlocked(s, "p2"), "S8: 自身のアタックでは禁止しない")
}
{
    // BS51-075 Lv1 では働かない
    const { s } = s8Setup("s8-075-lv1", VANILLA, 1, "BS51-075", 1)
    assert(!soulCoreToTrashBlocked(s, "p2"), "S8: Lv1では禁止しない")
}
{
    // BS49-073: 爪鳥アルティメットのアタックで禁止＋バースト不可
    const s = game("s8-073", true)
    const ult = put(s, "p1", "BS49-073", 1) // Lv3
    s.players.p2.soulCore = { zone: "reserve" }
    placeBurst(s, "p2", "BS50-RV010")
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: ult.instanceId })
    drainOptions(s)
    assert(soulCoreToTrashBlocked(s, "p2"), "S8: 爪鳥アルティメットアタック中は禁止")
    takeLifeAndResolve(s, "p2")
    drainOptions(s)
    assert(s.players.p2.burst === "BS50-RV010", "S8/073: 相手バーストは発動できない")
    assert(s.players.p2.life === 4, `073: ライフはアタック分だけ減る（実値:${s.players.p2.life}）`)
}
{
    // BS49-073: 爪鳥でないアタッカーでは禁止しない
    const s = game("s8-073-no", true)
    put(s, "p1", "BS49-073", 1)
    const atk = put(s, "p1", VANILLA, 1)
    s.players.p2.soulCore = { zone: "reserve" }
    toAttack(s)
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    drainOptions(s)
    assert(!soulCoreToTrashBlocked(s, "p2"), "S8: 爪鳥でないアタックでは禁止しない")
}
{
    // 《煌臨》: ソウルをトラッシュへ置く煌臨は不可
    const { s } = s8Setup("s8-kourin", VANILLA, 1, "BS51-075", 2)
    const base = put(s, "p2", PRINTED6, 1) // コスト6
    s.players.p2.hand = [KOURIN]
    const check = kourinCheck(s, "p2", 0, base.instanceId)
    assert(typeof check === "string", `S8: 煌臨候補にならない（check:${typeof check === "string" ? check : "ok"}）`)
    const err = handleAction(s, "p2", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(err !== null, "S8: 煌臨実行も不可")
    assert(s.players.p2.soulCore?.zone === "reserve", "S8: 煌臨でソウルは動かない")
}
{
    // 維持コアとして置くのは可（placeSoulCoreFromReserve）
    const { s } = s8Setup("s8-maintain", VANILLA, 1, "BS51-075", 2)
    s.players.p2.hand = [VANILLA]
    s.players.p2.reserve = 5
    // フラッシュ中は通常召喚できない場合があるため、判定だけ: ソウル維持配置の召喚が
    // 「トラッシュに置けません」で弾かれないことを見る
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, placeSoulCoreFromReserve: true })
    assert(err === null || !err.includes("トラッシュに置けません"), `S8: 維持コア配置は禁止対象外（err:${err}）`)
}

{
    // 支払い判定: 手動でリザーブのソウルをコストにするのは不可、自動計画の維持コア行きは可
    const { s } = s8Setup("s8-pay", VANILLA, 1, "BS51-075", 2)
    assert(soulCoreToTrashBlocked(s, "p2"), "S8前提: 禁止中")
    s.players.p2.reserve = 1 // ソウルだけ
    const manualErr = validatePaySources(s, "p2", 1, [], true, undefined, undefined, true)
    assert(manualErr !== null && manualErr.includes("トラッシュに置けません"), `S8: 手動ソウルコスト不可（err:${manualErr}）`)
    const host = put(s, "p2", VANILLA, 1)
    host.soulCoreOn = true
    s.players.p2.soulCore = { zone: "instance", instanceId: host.instanceId }
    const autoErr = validatePaySources(s, "p2", 1, [{ instanceId: host.instanceId, count: 1, includeSoulCore: true }], false, undefined, undefined, false, true)
    assert(autoErr === null, `S8: 自動計画の維持コア行きは可（err:${autoErr}）`)
    const manualFieldErr = validatePaySources(s, "p2", 1, [{ instanceId: host.instanceId, count: 1, includeSoulCore: true }])
    assert(manualFieldErr !== null && manualFieldErr.includes("トラッシュに置けません"), `S8: 手動フィールドソウルコスト不可（err:${manualFieldErr}）`)
}
{
    // 効果移動 placeCores reserve->trash: 通常コアだけ置き、ソウルは残る
    const { s } = s8Setup("s8-place", VANILLA, 1, "BS51-075", 2)
    s.players.p2.reserve = 2 // 通常1+ソウル1
    s.players.p2.trashCores = 0
    resolveAction(s, "p2", null, { type: "placeCores", from: "reserve", to: "trash", count: 2 } as never)
    drainOptions(s)
    assert(s.players.p2.soulCore?.zone === "reserve", "S8: placeCoresでソウルはリザーブに残る")
    assert(s.players.p2.trashCores === 1, `S8: placeCoresは通常コアだけ（trash:${s.players.p2.trashCores}）`)
}

console.log("すべてのチェックに合格しました 🎉（part2121）")
