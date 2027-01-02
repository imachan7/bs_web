// smoke パート2441（BS54-u02 12枚：転醒編後半最初の12枚。docs/design/TENSEI_PLAN_BS54C.md）
import { timedPlayerRules } from "../../shared/rules/constraints"
import { act, assert, createGame, effectiveBp, fireTrigger, getCard, handleAction, putOnField, resolveAction, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import type { MagicEntryDef } from "../../server/src/type"
import { attachBrave } from "../../server/src/logic/brave"

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1）
function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.phase = "main"
    s.turnPlayer = "p1"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}
function cast(s: GameState, pid: "p1" | "p2", cardId: string, timing?: "main" | "flash"): string | null {
    s.players[pid].hand = [cardId]
    return handleAction(s, pid, { type: "castMagic", handIndex: 0, ...(timing ? { timing } : {}) })
}
function openFlash(s: GameState): void {
    const attacker = putOnField(s, "p1", VANILLA, 1)
    s.phase = "attack"
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    // フラッシュ窓で優先権が自分に来るまでパスする
    for (let i = 0; i < 4 && s.isFlashTiming && s.priorityPlayer !== "p1"; i++) {
        act(s, s.priorityPlayer, { type: "pass" })
    }
}
const onField = (s: GameState, pid: "p1" | "p2", cardId: string) =>
    s.players[pid].field.spirits.some((x) => x.cardId === cardId)

console.log("=== 前提 ===")
assert(getCard("BS54-058").name === "クロム・ゴレム" && getCard("BS54-X08").name === "真・炎魔神", "対象カード")
assert(getCard("BS52-016").name.includes("竜騎士") && getCard("BS52-029").colors.join() === "white", "補助カード")

console.log("=== 058 召喚/アタック時破壊・転醒ネクサス疲労 ===")
{
    const s = game("058")
    const prey = putOnField(s, "p2", "BS04-009", 1) // コスト6
    const me = putOnField(s, "p1", "BS54-058", 2)
    fireTrigger(s, "p1", me, "onSummon")
    assert(!onField(s, "p2", "BS04-009"), "コスト6相手スピリット破壊")
    assert(prey.cardId === "BS04-009", "前提")
    // 起動：転醒ネクサスを疲労させて回復＋コア1
    me.isRested = true
    const nexus = putOnField(s, "p1", "SD55-010", 0)
    openFlash(s)
    const before = me.cores
    assert(act(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS54-058-e2" }) === null, "058起動")
    assert(!me.isRested && nexus.isRested, "回復しネクサス疲労")
    assert(me.cores + s.players.p1.field.spirits.reduce((a, x) => a + x.cores, 0) >= before, "コア配置")
}
{
    const s = game("058-no")
    putOnField(s, "p2", "BS54-058", 1) // コスト6だが相手側、対象はコスト7以上のみ用意しない
    const me = putOnField(s, "p1", "BS54-058", 1)
    s.players.p2.field.spirits = []
    const big = putOnField(s, "p2", "BS52-007_B", 1) // コスト7
    fireTrigger(s, "p1", me, "onAttack")
    assert(onField(s, "p2", big.cardId), "コスト7は破壊されない")
}

console.log("=== 067 ドロー・BP+ ===")
{
    const s = game("067")
    s.players.p1.count = 2
    const handBefore = s.players.p1.hand.length
    assert(cast(s, "p1", "BS54-067", "main") === null, "067メイン")
    assert(s.players.p1.hand.length === handBefore + 3, "カウント2で3ドロー")
    s.interactiveTargets = true
    const sp = putOnField(s, "p2", "BS04-009", 4)
    const bp = effectiveBp(s, "p2", sp)
    openFlash(s)
    assert(cast(s, "p1", "BS54-067", "flash") === null, "067フラッシュ")
    if (s.pendingChoice) act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: sp.instanceId })
    assert(effectiveBp(s, "p2", sp) === bp + 3000, "相手スピリットもBP+3000")
}
{
    const s = game("067-no")
    s.players.p1.count = 1
    assert(cast(s, "p1", "BS54-067", "main") === null, "067メイン低カウント")
    assert(s.players.p1.hand.length === 2, "カウント1で2ドロー")
}

console.log("=== 069 トラッシュ竜騎士召喚・合体 ===")
{
    const s = game("069")
    s.players.p1.trashCards = ["BS52-016"]
    const brave = putOnField(s, "p1", "BS10-065", 1)
    openFlash(s)
    assert(cast(s, "p1", "BS54-069", "flash") === null, "069使用")
    assert(onField(s, "p1", "BS52-016"), "竜騎士を無償召喚")
    const host = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-016")!
    assert((host.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId), "召喚したスピリットに合体")
}

{
    // 同じターンに召喚した別の「竜騎士」がいても、合体できるのはこの効果で召喚した1体だけ
    const s = game("069-other", true)
    const other = putOnField(s, "p1", "BS52-016", 1)
    other.summonedTurn = s.turn
    s.players.p1.trashCards = ["BS52-016"]
    const brave = putOnField(s, "p1", "BS10-065", 1)
    resolveAction(s, "p1", null, getCard("BS54-069").effects.find((e): e is MagicEntryDef => e.id === "BS54-069-e2" && e.kind === "magic")!.action)
    for (let i = 0; i < 6 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const ids = pc.candidates ?? []
        assert(!ids.includes(other.instanceId), "069：別の「竜騎士」は合体先に出ない")
        act(s, pc.pid, ids.length > 0 ? { type: "resolveChoice", instanceId: ids[0]! } : pc.kind === "card" ? { type: "resolveChoice", cardIndex: pc.cardIndices?.[0] ?? 0 } : { type: "resolveChoice", option: pc.options?.[0] ?? "" })
    }
    const fresh = s.players.p1.field.spirits.find((x) => x.cardId === "BS52-016" && x.instanceId !== other.instanceId)
    assert(fresh !== undefined && (fresh.braveRefs ?? []).some((r) => r.instanceId === brave.instanceId), "069：召喚したその1体に合体する")
    assert((other.braveRefs ?? []).length === 0, "069：別の「竜騎士」には合体しない")
}
console.log("=== 070 コア除去・無色 / 074 デッキ下 ===")
{
    const s = game("070")
    const prey = putOnField(s, "p2", "BS04-009", 3)
    s.players.p1.trashCards = Array.from({ length: 6 }, () => VANILLA)
    openFlash(s)
    assert(cast(s, "p1", "BS54-070", "flash") === null, "070使用")
    assert(prey.cores === 0 || !onField(s, "p2", "BS04-009"), "コア3個除去")
}
{
    const s = game("074")
    putOnField(s, "p2", VANILLA, 1)
    openFlash(s)
    assert(cast(s, "p1", "BS54-074", "flash") === null, "074使用")
    assert(!onField(s, "p2", VANILLA), "デッキの下へ")
}

console.log("=== 071 起幻回復・バースト不可 ===")
{
    const s = game("071")
    const a = putOnField(s, "p1", "BS52-029", 1)
    const b = putOnField(s, "p1", "BS52-032", 1)
    a.isRested = true
    b.isRested = true
    s.players.p1.count = 2
    openFlash(s)
    assert(cast(s, "p1", "BS54-071", "flash") === null, "071使用")
    assert(!a.isRested && !b.isRested, "起幻2体回復")
}
{
    // 起幻のスピリットがアタックしている間だけ、相手はバースト効果を発揮できない。カウント1以下・起幻でないスピリットのアタックでは止まらない
    const blocked = (count: number, attackerId: string): boolean => {
        const s = game(`071-burst-${count}-${attackerId}`)
        s.players.p1.count = count
        const atk = putOnField(s, "p1", attackerId, 1)
        resolveAction(s, "p1", null, getCard("BS54-071").effects.find((e): e is MagicEntryDef => e.id === "BS54-071-e2" && e.kind === "magic")!.action)
        assert(!timedPlayerRules(s, "p2").some((r) => r.type === "noBurstEffectForPid"), `071：アタックしていない間は止まらない（カウント${count}）`)
        s.phase = "attack"
        assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "071：アタックする")
        return timedPlayerRules(s, "p2").some((r) => r.type === "noBurstEffectForPid")
    }
    assert(blocked(2, "BS52-029"), "071：カウント2で起幻がアタックしている間、相手はバースト効果を発揮できない")
    assert(!blocked(1, "BS52-029"), "071：カウント1では止まらない")
    assert(!blocked(2, VANILLA), "071：起幻でないスピリットのアタックでは止まらない")
}

console.log("=== 073 オープン召喚 ===")
{
    const s = game("073")
    s.players.p1.deck = ["BS52-029", VANILLA, ...s.players.p1.deck]
    openFlash(s)
    assert(cast(s, "p1", "BS54-073", "flash") === null, "073使用")
    assert(onField(s, "p1", "BS52-029"), "白1色起幻を召喚")
    assert(s.players.p1.trashCards.includes(VANILLA), "残り破棄")
}

console.log("=== 077 破壊・手札戻し1回 ===")
{
    const s = game("077")
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", "BS04-063", 1)
    s.players.p1.count = 2
    openFlash(s)
    assert(cast(s, "p1", "BS54-077", "flash") === null, "077使用")
    assert(s.players.p1.hand.includes("BS54-077"), "手札に戻る")
    // 2枚目：同ターン戻らない
    putOnField(s, "p2", VANILLA, 1)
    openFlash(s)
    assert(cast(s, "p1", "BS54-077", "flash") === null, "0772回目")
    assert(!s.players.p1.hand.includes("BS54-077"), "同名2枚目は戻らない")
}

console.log("=== 078 ドロー破棄・最安破壊・闘神BP ===")
{
    const s = game("078")
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.count = 2
    s.players.p1.hand = [VANILLA, VANILLA]
    const deckBefore = s.players.p1.deck.length
    s.players.p1.hand = ["BS54-078", VANILLA, VANILLA]
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "078メイン")
    assert(s.players.p1.deck.length === deckBefore - 3, "3ドロー")
    assert(!onField(s, "p2", VANILLA), "最安相手スピリット破壊")
    const toushin = putOnField(s, "p1", "BS04-063", 1)
    const bp = effectiveBp(s, "p1", toushin)
    openFlash(s)
    assert(cast(s, "p1", "BS54-078", "flash") === null, "078フラッシュ")
    assert(effectiveBp(s, "p1", toushin) === bp + 5000, "闘神BP+5000")
}

console.log("=== X08 合体中アタック時・ダブルドライブ ===")
{
    const s = game("x08")
    const left = putOnField(s, "p1", "BS52-007_B", 1) // 起幻・コスト7
    const right = putOnField(s, "p1", "BS52-015_B", 1) // 起幻・コスト7
    const brave = putOnField(s, "p1", "BS54-X08", 0)
    attachBrave(s, "p1", left, brave)
    attachBrave(s, "p1", right, brave)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", "BS29-X05", 1)
    s.players.p1.count = 3
    const lifeBefore = s.players.p2.life
    fireTrigger(s, "p1", brave, "onAttack")
    assert(s.players.p2.life === lifeBefore - 1, "ダブルドライブでライフ-1")
}

console.log("=== XX01 煌臨・破壊・ドロー / XX02 煌臨・オープン・破壊 ===")
{
    const s = game("xx01")
    const host = putOnField(s, "p1", "BS52-007_B", 3) // 赤1色・転醒後
    putOnField(s, "p2", VANILLA, 1)
    s.players.p1.count = 3
    openFlash(s)
    s.players.p1.hand = ["BS54-XX01"]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "XX01煌臨")
    assert(onField(s, "p1", "BS54-XX01"), "XX01が場にいる")
    assert(!onField(s, "p2", VANILLA), "煌臨時破壊")
    const xx01 = s.players.p1.field.spirits.find((x) => x.cardId === "BS54-XX01")!
    const handBefore = s.players.p1.hand.length
    fireTrigger(s, "p1", xx01, "onAttack")
    assert(s.players.p1.hand.length === handBefore + 3, "カウント3で3ドロー")
}
{
    const s = game("xx01-no")
    const host = putOnField(s, "p1", "SD55-011_B", 3) // 6色・転醒後
    openFlash(s)
    s.players.p1.hand = ["BS54-XX01"]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) !== null, "多色転醒後には煌臨不可")
    const front = putOnField(s, "p1", "BS52-007", 3)
    s.players.p1.hand = ["BS54-XX01"]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: front.instanceId }) !== null, "転醒前には煌臨不可")
}
{
    const s = game("xx02")
    const host = putOnField(s, "p1", "BS52-007_B", 3)
    s.players.p1.count = 2
    s.players.p1.deck = ["BS52-029", VANILLA, ...s.players.p1.deck]
    openFlash(s)
    s.players.p1.hand = ["BS54-XX02"]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "XX02煌臨")
    assert(onField(s, "p1", "BS52-029"), "起幻を無償召喚")
    const xx02 = s.players.p1.field.spirits.find((x) => x.cardId === "BS54-XX02")!
    putOnField(s, "p2", VANILLA, 1)
    fireTrigger(s, "p1", xx02, "onAttack")
    assert(!onField(s, "p2", VANILLA), "Lv2アタック時破壊")
}
{
    const s = game("xx02-zero")
    const host = putOnField(s, "p1", "BS52-007_B", 3)
    s.players.p1.count = 0
    openFlash(s)
    s.players.p1.hand = ["BS54-XX02"]
    assert(handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId }) === null, "XX02カウント0煌臨")
    assert(s.pendingChoice == null, "カウント0で空選択を出さない")
}

console.log("=== familyGrant・無償使用提示 ===")
{
    const s = game("family")
    s.players.p1.trashCards = ["BS54-069", "BS54-071", "BS54-073", "BS54-077", "BS54-078"]
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, { type: "draw", count: 1, countCounter: { ownTrashCards: { family: "起幻" } } })
    assert(s.players.p1.hand.length === handBefore + 5, "トラッシュでも起幻を持つ")
}
for (const cardId of ["BS54-070", "BS54-074"]) {
    const s = game(`free-${cardId}`, true)
    const src = putOnField(s, "p1", VANILLA, 1)
    putOnField(s, "p1", "BS04-009", 3)
    s.players.p2.hand = [cardId]
    resolveAction(s, "p1", src, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.pendingChoice?.prompt.includes(getCard(cardId).name) === true, `${cardId}無償使用確認`)
    assert(handleAction(s, "p2", { type: "resolveChoice", option: "使用する" }) === null, `${cardId}無償使用`)
    if (s.pendingChoice) act(s, s.pendingChoice.pid, { type: "resolveChoice", instanceId: s.pendingChoice.candidates?.[0] ?? "" })
    assert(s.players.p2.trashCards.includes(cardId), `${cardId}使用済み`)
}
{
    const s = game("x08-destroy")
    const left = putOnField(s, "p1", "BS52-007_B", 1)
    const right = putOnField(s, "p1", "BS52-015_B", 1)
    const brave = putOnField(s, "p1", "BS54-X08", 1)
    attachBrave(s, "p1", left, brave)
    attachBrave(s, "p1", right, brave)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", "BS29-X05", 1)
    s.interactiveTargets = true
    fireTrigger(s, "p1", brave, "onAttack")
    for (let i = 0; i < 3 && s.pendingChoice?.options; i++) {
        const opts = s.pendingChoice.options
        const pick = opts.find((o) => o.includes("BP10000")) ?? opts.find((o) => o.includes("発動")) ?? opts[0]!
        act(s, s.pendingChoice.pid, { type: "resolveChoice", option: pick })
        if (pick.includes("BP10000")) break
    }
    for (let i = 0; i < 4 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        if (pc.candidates?.length) act(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        else if (pc.options?.length) act(s, pc.pid, { type: "resolveChoice", option: pc.options[0]! })
        else break
    }
    assert(!onField(s, "p2", VANILLA), "X08スピリット破壊")
}
console.log("すべてのチェックに合格しました 🎉（part2441）")
