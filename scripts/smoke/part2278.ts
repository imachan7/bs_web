// smoke パート2278（BSC35 u04 3枚：BSC35-038・039・A006 と部品 B35-7・B35-8・B35-9。docs/design/BSC35_PLAN.md・BSC35_PARTS.md）
import {
    assert,
    createGame,
    createInstance,
    effectiveBp,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { grandwalkerSkillBlockedFor, hasTimedUnblockable } from "../../shared/rules"
import { presentHandAbilityDenial } from "../../shared/rules/presentHandAbility"

const C038 = "BSC35-038" // ピザシュート（黄マジック・コスト3）
const C039 = "BSC35-039" // ハイファイブ（黄マジック・コスト8）
const A006 = "BSC35-A006" // ［アルメリアプリズムコーデ］大空あかり（黄・コスト4・Lv1:1/Lv2:2/Lv3:3・ルミナス）
const A005 = "BSC35-A005" // ［ライラックプリズムコーデ］氷上スミレ（黄・コスト4・ルミナス）
const A007 = "BSC35-A007" // ［マーガレットプリズムコーデ］新条ひなき（黄・コスト4・ルミナス）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・地竜・バニラ）
const JURA = "BS06-005" // 恐竜姫ジュラ（地竜すべては相手の効果で手札に戻らない）
const FONNINA = "BSC35-003" // ［スターフェス］フォンニーナ（ソウルコアがある間フォンニーナは相手の効果で破壊されない）
const ISIS = "BS45-X08" // 創界神イシス（黄・創界神ネクサス）
const BRAHMA = "BS48-X08" // 創造の創界神ブラフマー（【転神：2】【神技：2】）
const PRISCILLA = "BS22-016" // 魔剣使プリシラ（『召喚時』効果を持つスピリットすべては手札/デッキに戻らない）
const EVOL = "CB06-043" // 仮面ライダーエボル ブラックホールフォーム（相手1体を手札に戻すことで召喚）
const GEIZ = "CB09-022" // 仮面ライダーゲイツリバイブ剛烈（アタック時BP+10000＋戻らない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C038).name === "ピザシュート" && getCard(C038).type === "magic", "038 はピザシュート")
    assert(getCard(C039).name === "ハイファイブ" && getCard(C039).type === "magic", "039 はハイファイブ")
    assert(getCard(A006).name.includes("大空あかり") && getCard(A006).team?.includes("ルミナス") === true, "A006 は大空あかり（ルミナス）")
    assert(getCard(A005).name.includes("氷上スミレ") && getCard(A005).cost === 4, "A005 は氷上スミレ（コスト4）")
    assert(getCard(A007).name.includes("新条ひなき") && getCard(A007).cost === 4, "A007 は新条ひなき（コスト4）")
    assert(getCard(JURA).name === "恐竜姫ジュラ" && getCard(VANILLA).family.includes("地竜"), "ジュラ／ロクケラトプスは地竜")
    assert(getCard(FONNINA).name.includes("フォンニーナ"), "003 はフォンニーナ")
    assert(getCard(ISIS).nexusKind === "grandwalker" && getCard(BRAHMA).nexusKind === "grandwalker", "イシス／ブラフマーは創界神ネクサス")
    assert(getCard(PRISCILLA).name === "魔剣使プリシラ" && getCard(EVOL).name.includes("エボル") && getCard(GEIZ).name.includes("ゲイツリバイブ剛烈"), "プリシラ／エボル／ゲイツ剛烈")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.phase = "attack"
    s.turnPlayer = "p1"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 14
        p.trashCores = 0
        p.hand = []
        p.tegamoto = []
        p.tegamotoFaceDown = []
        p.trashCards = []
        p.excludedCards = []
        p.deck = Array.from({ length: 30 }, () => VANILLA)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.grandwalkers = []
        p.field.magics = []
        p.soulCore = { zone: "reserve" }
    }
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false) {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    inst.soulCoreOn = true
}

function act(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `action ${action.type} failed: ${err ?? ""}`)
}

// アタック宣言してフラッシュ窓を開く（防御側パスで攻撃側へ優先権を戻す）
function openAttackFlash(s: GameState, attackerPid: PlayerId, attackerId: string): void {
    const defender: PlayerId = attackerPid === "p1" ? "p2" : "p1"
    s.phase = "attack"
    s.turnPlayer = attackerPid
    act(s, attackerPid, { type: "attack", instanceId: attackerId })
    if (s.battle && s.isFlashTiming && s.priorityPlayer === defender) {
        act(s, defender, { type: "pass" })
    }
}

console.log("=== 1. BSC35-038 動く：創界神のコアを払うと「戻らない」継続効果だけ止まる（B35-7） ===")
{
    const s = game("038-negate")
    const gw = putGw(s, "p1", ISIS, 2)
    const attacker = putSpirit(s, "p1", A006, 1)
    putSpirit(s, "p2", JURA, 3)
    const weak = putSpirit(s, "p2", VANILLA, 1) // BP1000（BP-3000の対象）
    const roku = putSpirit(s, "p2", VANILLA, 4)
    s.players.p1.hand = [C038]
    openAttackFlash(s, "p1", attacker.instanceId)
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(!s.players.p2.field.spirits.includes(weak), "038: 相手スピリット1体BP-3000し、BP0になったとき破壊する")
    assert(gw.cores === 1, `038: 創界神ネクサスのコア1個をボイドへ (cores=${gw.cores})`)
    assert(s.players.p1.field.magics.some((m) => m.cardId === C038), "038: その後フィールドに置ける")
    // ジュラの「戻らない」が無効化されているので、自分のバウンスで戻せる
    resolveAction(s, "p1", attacker, { type: "return", to: "hand", count: 1, filter: { nameContains: "ロクケラトプス" } })
    assert(!s.players.p2.field.spirits.includes(roku) && s.players.p2.hand.includes(VANILLA), "038: 「戻らない」無効化で手札に戻せる")
}

console.log("=== 2. BSC35-038 動かない：コアを払えなければ無効化は起きない ===")
{
    const s = game("038-nopay")
    putGw(s, "p1", ISIS, 0)
    const attacker = putSpirit(s, "p1", A006, 1)
    putSpirit(s, "p2", JURA, 3)
    putSpirit(s, "p2", VANILLA, 1)
    const roku = putSpirit(s, "p2", VANILLA, 4)
    s.players.p1.hand = [C038]
    openAttackFlash(s, "p1", attacker.instanceId)
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAction(s, "p1", attacker, { type: "return", to: "hand", count: 1, filter: { nameContains: "ロクケラトプス" } })
    assert(s.players.p2.field.spirits.includes(roku), "038: 払わなければ「戻らない」は残る")
}

console.log("=== 3. BSC35-038 動かない：すでに発揮している期間つき「戻らない」は止まらない（Q26220） ===")
{
    const s = game("038-timed")
    putGw(s, "p1", ISIS, 2)
    const attacker = putSpirit(s, "p1", A006, 1)
    putSpirit(s, "p2", JURA, 3)
    putSpirit(s, "p2", VANILLA, 1)
    const roku = putSpirit(s, "p2", VANILLA, 4)
    // 先に期間つき「相手の効果で手札/デッキに戻らない」を発揮しておく
    resolveAction(s, "p2", roku, {
        type: "timedEffect", duration: "turn", target: "self",
        content: [{ type: "effectUnbounceable", by: "opponent", to: ["hand", "deck"] }],
    })
    s.players.p1.hand = [C038]
    openAttackFlash(s, "p1", attacker.instanceId)
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAction(s, "p1", attacker, { type: "return", to: "hand", count: 1, filter: { nameContains: "ロクケラトプス" } })
    assert(s.players.p2.field.spirits.includes(roku), "038: 期間つき分は無効化できず戻らない")
}

console.log("=== 4. BSC35-038 破壊されないは残る ===")
{
    const s = game("038-destroy-immune")
    putGw(s, "p1", ISIS, 2)
    const attacker = putSpirit(s, "p1", A006, 1)
    const fonnina = putSpirit(s, "p2", FONNINA, 3)
    putSoulCoreOn(s, "p2", fonnina)
    putSpirit(s, "p2", JURA, 1)
    const roku = putSpirit(s, "p2", VANILLA, 3)
    s.players.p1.hand = [C038]
    openAttackFlash(s, "p1", attacker.instanceId)
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    resolveAction(s, "p1", attacker, { type: "destroy", count: 1, filter: { nameContains: "フォンニーナ" } })
    assert(s.players.p2.field.spirits.includes(fonnina), "038: 破壊されない効果は止まらない")
    resolveAction(s, "p1", attacker, { type: "return", to: "hand", count: 1, filter: { nameContains: "ロクケラトプス" } })
    assert(!s.players.p2.field.spirits.includes(roku), "038: 同じ場面で「戻らない」だけ止まっている")
}

console.log("=== 5. BSC35-039 動く：詩姫4体ブロックされない＋【神技】だけ止まる（B35-8） ===")
{
    const s = game("039-skill")
    const gw = putGw(s, "p1", ISIS, 2)
    const utahime = [A006, A005, A007, FONNINA, A006].map((id) => putSpirit(s, "p1", id, 1))
    const brahma = putGw(s, "p2", BRAHMA, 6)
    const p2Attacker = putSpirit(s, "p2", VANILLA, 1)
    s.players.p1.hand = [C039]
    // 相手のアタック宣言直後、防御側（p1）のフラッシュとして使う
    s.turnPlayer = "p2"
    act(s, "p2", { type: "attack", instanceId: p2Attacker.instanceId })
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(utahime.filter((u) => hasTimedUnblockable(s, u)).length === 4, "039: 系統：「詩姫」4体はブロックされない")
    assert(gw.cores === 1, `039: 創界神ネクサスのコア1個をボイドへ (cores=${gw.cores})`)
    assert(s.players.p1.field.magics.some((m) => m.cardId === C039), "039: その後フィールドに置ける")
    assert(grandwalkerSkillBlockedFor(s, "p2"), "039: このターンの間、相手の創界神ネクサスすべては【神技】を発揮できない")
    assert(!grandwalkerSkillBlockedFor(s, "p1"), "039: 自分の【神技】は止まらない")
    const skillId = getCard(BRAHMA).effects.find((e) => (e as { ability?: string }).ability === "skill")!.id
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: brahma.instanceId, effectId: skillId }) !== null, "039: 【神技】の起動操作が拒否される")
    // 【転神】は止まらない
    const tenshinId = getCard(BRAHMA).effects.find((e) => (e as { keyword?: string }).keyword === "tenshin")!.id
    assert(handleAction(s, "p2", { type: "activateAbility", instanceId: brahma.instanceId, effectId: tenshinId }) === null, "039: 【転神】は止まらない")
    assert(brahma.cores === 4, `039: 【転神：2】のコアを払えた (cores=${brahma.cores})`)
}

console.log("=== 6. BSC35-A006-e1 アタックしたルミナスにコア1個（重複不可） ===")
{
    const s = game("a006-e1")
    const akari = putSpirit(s, "p1", A006, 1)
    const sumire = putSpirit(s, "p1", A005, 1)
    act(s, "p1", { type: "attack", instanceId: sumire.instanceId })
    assert(sumire.cores === 2, `A006-e1: アタックしたスピリットにコア1個 (cores=${sumire.cores})`)
    assert(akari.cores === 1, "A006-e1: 発生源自身には置かない")
}
{
    const s = game("a006-e1-unique")
    putSpirit(s, "p1", A006, 1)
    putSpirit(s, "p1", A006, 1)
    const sumire = putSpirit(s, "p1", A005, 1)
    act(s, "p1", { type: "attack", instanceId: sumire.instanceId })
    assert(sumire.cores === 2, `A006-e1: 同名2体でも重複不可で1個だけ (cores=${sumire.cores})`)
}

console.log("=== 7. BSC35-A006-e2 Lv3を保てればルミナスすべて回復 ===")
{
    const s = game("a006-e2-refresh")
    const akari = putSpirit(s, "p1", A006, 4)
    putSoulCoreOn(s, "p1", akari)
    const sumire = putSpirit(s, "p1", A005, 1, true)
    const hinaki = putSpirit(s, "p1", A007, 1, true)
    act(s, "p1", { type: "attack", instanceId: akari.instanceId })
    assert(s.players.p1.soulCore?.zone === "trash", "A006-e2: ソウルコアをトラッシュに置いた")
    assert(!sumire.isRested && !hinaki.isRested, "A006-e2: ルミナスを持つ自分のスピリットすべて回復")
}

console.log("=== 8. BSC35-A006-e2 置いてLvが下がったら回復だけできない（Q12405・B35-9） ===")
{
    const s = game("a006-e2-leveldown")
    const akari = putSpirit(s, "p1", A006, 3) // ソウルコア込み3個でLv3
    putSoulCoreOn(s, "p1", akari)
    const sumire = putSpirit(s, "p1", A005, 1, true)
    const hinaki = putSpirit(s, "p1", A007, 1, true)
    const e2 = getCard(A006).effects.find((e) => e.id === "BSC35-A006-e2")!
    resolveAction(s, "p1", akari, (e2 as { action: Parameters<typeof resolveAction>[3] }).action)
    assert(s.players.p1.soulCore?.zone === "trash", "A006-e2: ソウルコアは置ける")
    assert(sumire.isRested && hinaki.isRested, "A006-e2: Lv2に下がったので回復はできない")
}

console.log("=== 9. BSC35-A006-e2 3名がそろっていなければ置く確認も出ない ===")
{
    const s = game("a006-e2-missing")
    const akari = putSpirit(s, "p1", A006, 4)
    putSoulCoreOn(s, "p1", akari)
    putSpirit(s, "p1", A005, 1, true)
    const e2 = getCard(A006).effects.find((e) => e.id === "BSC35-A006-e2")!
    resolveAction(s, "p1", akari, (e2 as { action: Parameters<typeof resolveAction>[3] }).action)
    assert(s.players.p1.soulCore?.zone === "instance", "A006-e2: 新条ひなきがいなければソウルコアは置けない")
}

console.log("=== 10. BSC35-038 手札能力のコスト（相手を戻す）でも無効化が見える ===")
{
    const s = game("038-present-hand")
    putGw(s, "p1", ISIS, 2)
    const attacker = putSpirit(s, "p1", A006, 1)
    putSpirit(s, "p2", PRISCILLA, 1)
    putSpirit(s, "p2", A007, 1)
    const evolEffect = getCard(EVOL).effects.find((e) => e.id === "CB06-043-e1")!
    assert(presentHandAbilityDenial(s, "p1", EVOL, evolEffect as never) !== null, "038: 無効化前は戻せる相手がいないので払えない")
    s.players.p1.hand = [C038, EVOL]
    openAttackFlash(s, "p1", attacker.instanceId)
    act(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(presentHandAbilityDenial(s, "p1", EVOL, evolEffect as never) === null, "038: 無効化後は手札能力のコストを払える")
    if (s.priorityPlayer === "p2") act(s, "p2", { type: "pass" })
    act(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB06-043-e1" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === EVOL), "038: 相手を手札に戻してエボルを召喚できた")
    assert(s.players.p2.hand.length === 1, "038: 戻された相手スピリットが手札にある")
}

console.log("=== 11. BSC35-038 無効化の後に発揮した期間つき「戻らない」は付かない（BP+は付く） ===")
{
    const s = game("038-timed-after")
    putGw(s, "p2", ISIS, 2)
    const attacker = putSpirit(s, "p1", A006, 1)
    const geiz = putSpirit(s, "p1", GEIZ, 1)
    putSpirit(s, "p1", VANILLA, 1)
    const p2sp = putSpirit(s, "p2", VANILLA, 4)
    s.players.p2.hand = [C038]
    // 防御側（p2）が038で p1 のスピリットすべての「戻らない」を無効化してから、ゲイツがアタックする
    act(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    act(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(takeLifeAndResolve(s, "p2") === null && !s.battle, "038: 最初のバトルが終わった")
    const bpBefore = effectiveBp(s, "p1", geiz)
    act(s, "p1", { type: "attack", instanceId: geiz.instanceId })
    assert(effectiveBp(s, "p1", geiz) === bpBefore + 10000, `038: ゲイツのBP+10000は付く (${bpBefore}→${effectiveBp(s, "p1", geiz)})`)
    resolveAction(s, "p2", p2sp, { type: "return", to: "hand", count: 1, filter: { nameContains: "ゲイツリバイブ剛烈" } })
    assert(!s.players.p1.field.spirits.includes(geiz) && s.players.p1.hand.includes(GEIZ), "038: 無効化後の「戻らない」は付かず手札に戻せる")
}

console.log("すべてのチェックに合格しました 🎉（part2278）")
