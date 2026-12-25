// smoke パート1999（BS45 u01：006・079・011・017・080・086・RV008・019・020・021・023・026・028・029・RV006。#2100）
import {
    act,
    assert,
    autoPickTarget,
    createGame,
    createInstance,
    destroySpirit,
    fireFieldEventTriggers,
    getCard,
    handleAction,
    lockedFor,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { canBlock } from "../../shared/block"
import { attachBrave } from "../../server/src/logic/brave"
import { boardResistanceAgainst } from "../../shared/rules/resistance"
import { effectiveCost } from "../../shared/cost"
import { braveCostAsFor } from "../../shared/rules/constraints"

const VAN = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ・シンボル1）
const NEXUS = "BS04-086" // 古代闘技場（ネクサス）
const SYM2 = "BSC22-043" // ドラキュリウス（紫・コスト5・シンボル2）
const SNAKE = "BS01-034" // バイ・パイソン（妖蛇・コスト3）
const ULT = "SD22-010" // アルティメット・ジェン・フー（コスト6・剣獣・Lv3=コア1）
const MAKAI7B = "BS42-RV003" // 魔界七将ベルドゴール（紫・コスト3）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(VAN).name === "ロクケラトプス" && getCard(VAN).symbol.length === 1, "VAN はシンボル1のバニラ")
    assert(getCard(SYM2).name === "ドラキュリウス" && getCard(SYM2).symbol.length === 2, "SYM2 はシンボル2")
    assert(getCard(SNAKE).family.includes("妖蛇"), "SNAKE は妖蛇")
    assert(getCard(ULT).type === "ultimate" && getCard(ULT).cost === 6 && getCard(ULT).family.includes("剣獣"), "ULT はコスト6の剣獣アルティメット")
    assert(getCard(MAKAI7B).name.includes("魔界七将") && getCard(MAKAI7B).type === "spirit", "MAKAI7B は魔界七将のスピリット")
    const names: Record<string, string> = {
        "BS45-006": "エイニオ・ドリザウラー", "BS45-079": "星竜魔神", "BS45-011": "魔界司祭シューグラウス",
        "BS45-017": "蛇神アポピスネーク", "BS45-080": "妖蛇魔神", "BS45-086": "魔界の聖杯",
        "BS45-RV008": "ソウルクラッシュ", "BS45-019": "タケノコッカースパニエル", "BS45-020": "ユキセミ",
        "BS45-021": "トロイオンの勇士 小アイアース", "BS45-023": "テウメソス・フォックス",
        "BS45-026": "トロイオンの勇士ピロクテテス", "BS45-028": "トロイオンの勇士ディオメデス",
        "BS45-029": "カクタスイーグル", "BS45-RV006": "地球神剣ガイアノホコ",
    }
    for (const [id, name] of Object.entries(names)) assert(getCard(id).name === name, `${id} は${name}`)
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.reserve = 20
        p.trashCores = 0
        p.life = 5
        p.hand = []
        p.trashCards = []
        p.burst = null
        p.deck = Array.from({ length: 40 }, () => VAN)
        p.field.spirits = []
        p.field.ultimates = []
        p.field.nexuses = []
        p.field.combinedBraves = []
    }
    return s
}
function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): CardInstance {
    const inst = createInstance(cardId, 1, cores)
    const t = getCard(cardId).type
    if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}
function ok(s: GameState, pid: PlayerId, action: Parameters<typeof handleAction>[2]): void {
    const err = handleAction(s, pid, action)
    assert(err === null, `${action.type} が通る${err === null ? "" : `（${err}）`}`)
}
// 選択待ちを「はい／先頭」で進める
function drain(s: GameState, max = 40): void {
    for (let i = 0; i < max && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const response: Record<string, unknown> = { type: "resolveChoice" }
        if (pc.orderPick) response["order"] = [...pc.orderPick.keys]
        else if (pc.kind === "target") response["instanceId"] = autoPickTarget(pc)
        else if (pc.kind === "option") response["option"] = pc.options?.[0]
        else if (pc.cardIndices?.length) response["cardIndex"] = pc.cardIndices[0]
        const err = act(s, pc.pid, response as Parameters<typeof handleAction>[2])
        if (err !== null) break
    }
}
function passTo(s: GameState, pid: PlayerId): void {
    for (let i = 0; i < 6 && s.priorityPlayer !== pid && s.battle; i++) {
        if (act(s, s.priorityPlayer!, { type: "pass" }) !== null) break
        drain(s)
    }
}
function isImmune(s: GameState, ownerPid: PlayerId, target: CardInstance, sourceType: "spirit" | "brave" | "magic"): boolean {
    return boardResistanceAgainst(s, ownerPid, target, {
        op: "destroy",
        scope: "targeted",
        actorPid: ownerPid === "p1" ? "p2" : "p1",
        sourceType,
        sourceColors: ["red"],
    }) !== null
}
function summon(s: GameState, pid: PlayerId, cardId: string, cores = 1): void {
    s.players[pid].hand = [cardId]
    ok(s, pid, { type: "summon", handIndex: 0, cores })
    drain(s)
}
function attack(s: GameState, pid: PlayerId, inst: CardInstance): void {
    s.turnPlayer = pid
    s.phase = "attack"
    ok(s, pid, { type: "attack", instanceId: inst.instanceId })
    drain(s)
}

console.log("=== BS45-006 バースト：相手による自分のスピリット破壊後、1枚ドロー＋相手ネクサス3つ破壊＋無償召喚 ===")
{
    const s = game("006-burst")
    placeBurst(s, "p1", "BS45-006")
    const mine = put(s, "p1", VAN, 1)
    put(s, "p2", NEXUS, 0); put(s, "p2", NEXUS, 0); put(s, "p2", NEXUS, 0); put(s, "p2", NEXUS, 0)
    const hand0 = s.players.p1.hand.length
    fireFieldEventTriggers(s, "p1", "ownSpiritDestroyed", { pid: "p1", inst: mine }, undefined, undefined, undefined, { byOpponentEffect: true })
    drain(s)
    assert(s.players.p2.field.nexuses.length === 1, `相手のネクサス3つが破壊される（残り${s.players.p2.field.nexuses.length}）`)
    assert(s.players.p1.hand.length === hand0 + 1, "1枚ドローする")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS45-006"), "このカードがコストを支払わずに召喚される")
}
console.log("=== BS45-006 セット中を相手に破棄されると条件無視で発動できる／自分の破棄では発動しない ===")
{
    const s = game("006-discarded")
    placeBurst(s, "p1", "BS45-006")
    put(s, "p2", NEXUS, 0)
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    drain(s)
    assert(s.players.p1.field.spirits.some((x) => x.cardId === "BS45-006"), "相手に破棄されると発動して召喚される")
    assert(s.players.p2.field.nexuses.length === 0, "相手のネクサス1つ（ある分）が破壊される")
    const s2 = game("006-self-discard")
    placeBurst(s2, "p1", "BS45-006")
    put(s2, "p2", NEXUS, 0)
    resolveAction(s2, "p1", null, { type: "discard", from: "burst", side: "own", count: 1 })
    drain(s2)
    assert(!s2.players.p1.field.spirits.some((x) => x.cardId === "BS45-006") && s2.players.p2.field.nexuses.length === 1, "自分の効果で破棄しても発動しない")
}
console.log("=== BS45-006 Lv2：疲労状態なら相手のスピリット/ブレイヴの効果を受けない（Lv1・回復状態では受ける） ===")
{
    const s = game("006-immune")
    const me = put(s, "p1", "BS45-006", 3) // Lv2
    me.isRested = true
    refreshLevelAsOverrides(s)
    assert(isImmune(s, "p1", me, "spirit") && isImmune(s, "p1", me, "brave") && !isImmune(s, "p1", me, "magic"), "Lv2・疲労状態：相手のスピリット/ブレイヴの効果を受けない")
    me.isRested = false
    refreshLevelAsOverrides(s)
    assert(!isImmune(s, "p1", me, "spirit"), "回復状態では受ける")
    me.cores = 1; me.isRested = true // Lv1
    refreshLevelAsOverrides(s)
    assert(!isImmune(s, "p1", me, "spirit"), "Lv1では受ける")
}

console.log("=== BS45-079 左合体中アタック時：シンボル2つ以上の相手スピリット/アルティメット1体を破壊（シンボル1つは対象外） ===")
{
    const s = game("079-attack")
    const host = put(s, "p1", "BS45-029", 1) // コスト6
    const brave = put(s, "p1", "BS45-079", 0)
    attachBrave(s, "p1", host, brave, { slot: "left" })
    const sym2 = put(s, "p2", SYM2, 1)
    const sym1 = put(s, "p2", VAN, 1)
    attack(s, "p1", host)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === sym2.instanceId), "シンボル2つの相手スピリットが破壊される")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === sym1.instanceId), "シンボル1つは破壊されない")
    assert(brave.isRested === false, "異魔神ブレイヴは疲労しない")
}

console.log("=== BS45-011 魔界の召喚で相手スピリットのコア1個をリザーブへ／魔界でない召喚・自身の召喚では出ない ===")
{
    const s = game("011-summon")
    put(s, "p1", "BS45-011", 1)
    const foe = put(s, "p2", VAN, 3)
    const res0 = s.players.p2.reserve
    summon(s, "p1", "BS45-011", 1) // 魔界を含む（2枚目）
    assert(foe.cores === 2 && s.players.p2.reserve === res0 + 1, "相手のスピリットのコア1個が相手のリザーブへ")
    summon(s, "p1", VAN, 1)
    assert(foe.cores === 2, "魔界を含まないスピリットの召喚では出ない")
}
console.log("=== BS45-011 Lv2：魔界の自分のスピリットが相手によって破壊されたとき1枚ドロー（Lv1では出ない） ===")
{
    const s = game("011-destroy", true)
    put(s, "p1", "BS45-011", 3) // Lv2
    const ally = put(s, "p1", "BS45-011", 1)
    const hand0 = s.players.p1.hand.length
    destroySpirit(s, "p1", ally.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s)
    assert(s.players.p1.hand.length === hand0 + 1, "Lv2：1枚ドローする")
    const s2 = game("011-destroy-lv1", true)
    put(s2, "p1", "BS45-011", 1) // Lv1
    const ally2 = put(s2, "p1", "BS45-011", 1)
    const hand2 = s2.players.p1.hand.length
    destroySpirit(s2, "p1", ally2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s2)
    assert(s2.players.p1.hand.length === hand2, "Lv1ではドローしない")
}

console.log("=== BS45-017 召喚時：相手3体のコアをそれぞれ1個になるようトラッシュへ ===")
{
    const s = game("017-summon")
    const a = put(s, "p2", VAN, 4)
    const b = put(s, "p2", VAN, 2)
    const c = put(s, "p2", ULT, 3)
    const d = put(s, "p2", VAN, 4)
    summon(s, "p1", "BS45-017", 1)
    const cores = [a.cores, b.cores, c.cores, d.cores]
    assert(cores.filter((x) => x === 1).length === 3, `選んだ3体が1個になる（${cores.join()}）`)
    assert(s.players.p2.trashCores === 13 - cores.reduce((n, x) => n + x, 0), "余分は相手のトラッシュへ")
}
console.log("=== BS45-017 Lv2・自分のアタックステップ：妖蛇はコア1個の相手からブロックされない（コア2個・Lv1・相手ターンではされる） ===")
{
    const s = game("017-unblockable")
    put(s, "p1", "BS45-017", 2) // Lv2
    const snake = put(s, "p1", SNAKE, 1)
    const blocker1 = put(s, "p2", VAN, 1)
    const blocker2 = put(s, "p2", VAN, 2)
    s.turnPlayer = "p1"; s.phase = "attack"
    refreshLevelAsOverrides(s)
    assert(canBlock(s, "p2", blocker1, "p1", snake) !== null, "コア1個の相手スピリットは妖蛇をブロックできない")
    assert(canBlock(s, "p2", blocker2, "p1", snake) === null, "コア2個ならブロックできる")
    s.turnPlayer = "p2"
    refreshLevelAsOverrides(s)
    assert(canBlock(s, "p2", blocker1, "p1", snake) === null, "相手のターンでは効かない")
}
console.log("=== BS45-017 Lv3アタック時：デッキ6枚破棄で回復（対話で断る／デッキ不足では回復しない） ===")
{
    const s = game("017-mill", true)
    const me = put(s, "p1", "BS45-017", 4) // Lv3
    attack(s, "p1", me)
    assert(s.players.p1.trashCards.length === 6, `デッキを上から6枚破棄する（${s.players.p1.trashCards.length}枚）`)
    assert(me.isRested === false, "6枚破棄したので回復する")
    const s2 = game("017-mill-short", true)
    s2.players.p1.deck = [VAN, VAN, VAN]
    const me2 = put(s2, "p1", "BS45-017", 4)
    attack(s2, "p1", me2)
    assert(s2.players.p1.trashCards.length === 3 && me2.isRested === true, "デッキが6枚未満ならある分だけ破棄して回復しない")
}

console.log("=== BS45-080 右合体中アタック時：相手のスピリットのコア1個を相手のリザーブへ ===")
{
    const s = game("080-attack")
    const host = put(s, "p1", "BS45-029", 1)
    const brave = put(s, "p1", "BS45-080", 0)
    attachBrave(s, "p1", host, brave, { slot: "right" })
    const foe = put(s, "p2", VAN, 3)
    const res0 = s.players.p2.reserve
    attack(s, "p1", host)
    assert(foe.cores === 2 && s.players.p2.reserve === res0 + 1, "相手のスピリットのコア1個が相手のリザーブへ")
}

console.log("=== BS45-086 配置時：手札の魔界2枚まで破棄し枚数分ドロー（対話） ===")
{
    const s = game("086-deploy", true)
    s.players.p1.hand = ["BS45-086", "BS45-011", "BS45-011", VAN]
    ok(s, "p1", { type: "setNexus", handIndex: 0 })
    drain(s)
    assert(s.players.p1.trashCards.filter((c) => c === "BS45-011").length === 2, `魔界を含む手札2枚を破棄する（トラッシュ:${s.players.p1.trashCards.join()} 手札:${s.players.p1.hand.join()}）`)
    assert(s.players.p1.hand.includes(VAN) && s.players.p1.hand.length === 3, `破棄した2枚分ドローする（手札${s.players.p1.hand.length}枚）`)
}
console.log("=== BS45-086 Lv2・自分のメインステップ：魔界のスピリット召喚時にシンボルが紫2つ（軽減） ===")
{
    const s = game("086-symbol")
    put(s, "p1", "BS45-086", 1) // Lv2
    s.phase = "main"; s.turnPlayer = "p1"
    refreshLevelAsOverrides(s)
    // BS45-011（コスト4・紫軽減2）：聖杯の紫2つで実質コスト2
    assert(effectiveCost(s, "p1", getCard("BS45-011")) === 2, `魔界のスピリットは紫2つ分軽減される（実質${effectiveCost(s, "p1", getCard("BS45-011"))}）`)
    assert(effectiveCost(s, "p1", getCard(VAN)) === 1, "魔界でないスピリットには効かない")
}

console.log("=== BS45-RV008 メイン：このターン、魔界七将の召喚で魔界七将の体数分、疲労状態の相手スピリットを破壊 ===")
{
    const s = game("rv008-main", true)
    put(s, "p1", MAKAI7B, 1) // すでに魔界七将1体
    const rested1 = put(s, "p2", VAN, 1); rested1.isRested = true
    const rested2 = put(s, "p2", VAN, 1); rested2.isRested = true
    const fresh = put(s, "p2", VAN, 1)
    s.players.p1.hand = ["BS45-RV008"]
    ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    drain(s)
    summon(s, "p1", MAKAI7B, 1) // 魔界七将が2体になる
    const left = s.players.p2.field.spirits.map((x) => x.instanceId)
    assert(!left.includes(rested1.instanceId) && !left.includes(rested2.instanceId), "魔界七将2体分、疲労状態の相手スピリット2体を破壊する")
    assert(left.includes(fresh.instanceId), "回復状態の相手スピリットは破壊されない")
}
console.log("=== BS45-RV008 フラッシュ：相手のスピリット1体のコア1個を相手のリザーブへ ===")
{
    const s = game("rv008-flash")
    const atk = put(s, "p1", VAN, 1)
    const foe = put(s, "p2", VAN, 3)
    attack(s, "p1", atk)
    passTo(s, "p1")
    const res0 = s.players.p2.reserve
    s.players.p1.hand = ["BS45-RV008"]
    ok(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    drain(s)
    assert(foe.cores === 2 && s.players.p2.reserve === res0 + 1, "相手のスピリット1体のコア1個が相手のリザーブへ")
}

console.log("=== BS45-019 【神速】フラッシュで手札から召喚できる ===")
{
    const s = game("019-soku", true)
    const atk = put(s, "p2", VAN, 1)
    s.turnPlayer = "p2"; s.phase = "attack"
    ok(s, "p2", { type: "attack", instanceId: atk.instanceId })
    drain(s)
    s.players.p1.hand = ["BS45-019"]
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, cores: 1 })
    drain(s)
    assert(err === null && s.players.p1.field.spirits.some((x) => x.cardId === "BS45-019"), `相手のアタックステップのフラッシュで神速召喚できる（${err ?? "ok"}）`)
}
console.log("=== BS45-019 Lv2・相手のアタックステップ：剣獣は「ブロックされない」相手スピリットをブロックできる ===")
{
    const s = game("019-block")
    put(s, "p1", "BS45-019", 2) // Lv2・剣獣
    const ally = put(s, "p1", "BS45-021", 1) // 剣獣
    const unblockable = put(s, "p2", "BS45-017", 2) // Lv2（妖蛇のブロック不可の発生源）
    put(s, "p2", SNAKE, 1)
    const snakeAtk = s.players.p2.field.spirits.find((x) => x.cardId === SNAKE)!
    s.turnPlayer = "p2"; s.phase = "attack"
    refreshLevelAsOverrides(s)
    // 相手（p2）の妖蛇はコア1個の p1 スピリットからブロックされないはずだが、剣獣はブロックできる
    assert(canBlock(s, "p1", ally, "p2", snakeAtk) === null, "剣獣は「ブロックされない」相手の妖蛇をブロックできる")
    void unblockable
}

console.log("=== BS45-020 相手による破壊時：ボイドからコア1個をリザーブへ＋ライフ4以上なら手札に戻れる ===")
{
    const s = game("020-destroy", true)
    const me = put(s, "p1", "BS45-020", 1)
    s.players.p1.life = 5
    const res0 = s.players.p1.reserve
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s)
    assert(s.players.p1.reserve >= res0 + 1, "ボイドからコア1個がリザーブへ")
    assert(s.players.p1.hand.includes("BS45-020"), "ライフ4以上なので手札に戻る（任意を承諾）")
    const s2 = game("020-life3", true)
    const me2 = put(s2, "p1", "BS45-020", 1)
    s2.players.p1.life = 3
    destroySpirit(s2, "p1", me2.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s2)
    assert(!s2.players.p1.hand.includes("BS45-020") && s2.players.p1.trashCards.includes("BS45-020"), "ライフ3以下では手札に戻らない")
    const s3 = game("020-own", true)
    const me3 = put(s3, "p1", "BS45-020", 1)
    const res3 = s3.players.p1.reserve
    destroySpirit(s3, "p1", me3.instanceId, "destroy", { sourcePid: "p1", sourceType: "spirit" })
    drain(s3)
    assert(s3.players.p1.reserve === res3 + 1 && !s3.players.p1.hand.includes("BS45-020"), "自分の効果による破壊では発揮しない（コアはリザーブへ戻る分だけ）")
}

console.log("=== BS45-021 手札にある間、相手の効果を受けない／召喚時：自分のスピリットと剣獣にコア1個ずつ ===")
{
    for (const id of ["BS45-021", "BS45-026", "BS45-028"]) {
        const sh = game(`hand-immune-${id}`)
        sh.players.p1.hand = [id]
        resolveAction(sh, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
        drain(sh)
        assert(sh.players.p1.hand.includes(id), `${id}：手札にある間、相手の効果で破棄されない`)
    }
    const s2 = game("021-summon")
    const ally = put(s2, "p1", "BS45-019", 1) // 剣獣
    const ult = put(s2, "p1", ULT, 1) // 剣獣アルティメット
    summon(s2, "p1", "BS45-021", 1)
    const me = s2.players.p1.field.spirits.find((x) => x.cardId === "BS45-021")!
    const gained = (ally.cores - 1) + (ult.cores - 1) + (me.cores - 1)
    assert(gained === 2, `ボイドからコア2個が自分のスピリットと剣獣に置かれる（+${gained}）`)
    assert(ally.cores + ult.cores >= 3, "2個目はこのスピリット以外の剣獣へ")
}

console.log("=== BS45-023 相手の効果で離れるとき、ボイドからコア1個を置いて疲労状態で残る ===")
{
    const s = game("023-revive", true)
    const me = put(s, "p1", "BS45-023", 1)
    destroySpirit(s, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s)
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === me.instanceId), "フィールドに残る")
    assert(me.isRested === true && me.cores === 2, `疲労状態で、ボイドからコア1個が置かれる（コア${me.cores}）`)
}
console.log("=== BS45-023 Lv2アタック時：疲労状態の相手アルティメット1体を手札へ＋相手はバースト発動不可 ===")
{
    const s = game("023-attack", true)
    const me = put(s, "p1", "BS45-023", 3) // Lv2
    const ult = put(s, "p2", ULT, 1); ult.isRested = true
    const restedSpirit = put(s, "p2", VAN, 1); restedSpirit.isRested = true
    attack(s, "p1", me)
    assert(!s.players.p2.field.ultimates.some((x) => x.instanceId === ult.instanceId) && s.players.p2.hand.includes(ULT), "疲労状態の相手アルティメットが手札に戻る")
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === restedSpirit.instanceId), "相手のスピリットは対象外")
    assert(lockedFor(s, "p2", "burst"), "アタックの間、相手はバーストを発動できない")
}

console.log("=== BS45-026 アタック時：疲労状態の相手1体を手札へ戻し、そうしたときコア2個（対象なしでは置かない） ===")
{
    const s = game("026-attack", true)
    const me = put(s, "p1", "BS45-026", 1)
    const foe = put(s, "p2", VAN, 1); foe.isRested = true
    attack(s, "p1", me)
    assert(s.players.p2.hand.includes(VAN) && !s.players.p2.field.spirits.some((x) => x.instanceId === foe.instanceId), "疲労状態の相手スピリットが手札に戻る")
    assert(me.cores === 3, `そうしたときボイドからコア2個が置かれる（コア${me.cores}）`)
    const s2 = game("026-no-target", true)
    const me2 = put(s2, "p1", "BS45-026", 1)
    put(s2, "p2", VAN, 1) // 回復状態のみ
    attack(s2, "p1", me2)
    assert(me2.cores === 1, "戻せなかったときはコアを置かない")
}
console.log("=== BS45-026 Lv2フラッシュ起動：2コスト支払って相手1体を疲労させる（Lv1では使えない） ===")
{
    const s = game("026-activated", true)
    const me = put(s, "p1", "BS45-026", 3) // Lv2
    const foe = put(s, "p2", ULT, 1)
    const atk = put(s, "p1", VAN, 1)
    attack(s, "p1", atk)
    passTo(s, "p1")
    const trash0 = s.players.p1.trashCores
    ok(s, "p1", { type: "activateAbility", instanceId: me.instanceId, effectId: "BS45-026-e3" })
    drain(s)
    assert(foe.isRested === true, "相手のアルティメット1体が疲労する")
    assert(s.players.p1.trashCores === trash0 + 2, "2コスト支払う")
    const s2 = game("026-activated-lv1", true)
    const me2 = put(s2, "p1", "BS45-026", 1) // Lv1
    put(s2, "p2", VAN, 1)
    const atk2 = put(s2, "p1", VAN, 1)
    attack(s2, "p1", atk2)
    passTo(s2, "p1")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: me2.instanceId, effectId: "BS45-026-e3" }) !== null, "Lv1では起動できない")
}

console.log("=== BS45-028 アタック時：コア1個＋相手トラッシュすべてを除外／Lv2：剣獣バトル中バースト封じ ===")
{
    const s = game("028-attack", true)
    const me = put(s, "p1", "BS45-028", 3) // Lv2
    s.players.p2.trashCards = [VAN, VAN, NEXUS]
    attack(s, "p1", me)
    assert(me.cores === 4, "ボイドからコア1個が置かれる")
    assert(s.players.p2.trashCards.length === 0, "相手のトラッシュにあるカードすべてがゲームから除外される")
    assert(lockedFor(s, "p2", "burst"), "Lv2・剣獣がバトルしている間、相手はバーストを発動できない")
    const s2 = game("028-lv1", true)
    const me2 = put(s2, "p1", "BS45-028", 1) // Lv1
    attack(s2, "p1", me2)
    assert(!lockedFor(s2, "p2", "burst"), "Lv1ではバーストを封じない")
}

console.log("=== BS45-029 召喚/破壊時：相手3体を疲労させる ===")
{
    const s = game("029-summon")
    const foes = [put(s, "p2", VAN, 1), put(s, "p2", VAN, 1), put(s, "p2", ULT, 1), put(s, "p2", VAN, 1)]
    summon(s, "p1", "BS45-029", 1)
    assert(foes.filter((f) => f.isRested).length === 3, "召喚時：相手のスピリット/アルティメット3体が疲労する")
    const s2 = game("029-destroy", true)
    const me = put(s2, "p1", "BS45-029", 1)
    const foes2 = [put(s2, "p2", VAN, 1), put(s2, "p2", VAN, 1), put(s2, "p2", VAN, 1)]
    destroySpirit(s2, "p1", me.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    drain(s2)
    assert(foes2.every((f) => f.isRested), "破壊時：相手3体が疲労する")
}
console.log("=== BS45-029 Lv2アタックでライフを減らしたとき、相手ライフのコア1個をトラッシュへ（追加） ===")
{
    const s = game("029-life", true)
    const me = put(s, "p1", "BS45-029", 3) // Lv2
    attack(s, "p1", me)
    takeLifeAndResolve(s, "p2")
    drain(s)
    assert(s.players.p2.life === 3, `アタックで1＋追加で1、ライフが2減る（残り${s.players.p2.life}）`)
    assert(s.players.p2.trashCores >= 1, "追加のコアは相手のトラッシュへ")
    const s2 = game("029-life-lv1", true)
    const me2 = put(s2, "p1", "BS45-029", 1) // Lv1
    attack(s2, "p1", me2)
    takeLifeAndResolve(s2, "p2")
    drain(s2)
    assert(s2.players.p2.life === 4, "Lv1では追加で減らない")
}

console.log("=== BS45-RV006 自分のアルティメット召喚時、1コスト支払って手札から召喚できる ===")
{
    const s = game("rv006-summon", true)
    put(s, "p1", "BS45-019", 1) // 緑スピリット（アルティメットの召喚条件）
    s.players.p1.hand = [ULT, "BS45-RV006"]
    const res0 = s.players.p1.reserve
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    drain(s)
    const onField = [...s.players.p1.field.spirits, ...s.players.p1.field.combinedBraves]
    assert(onField.some((x) => x.cardId === "BS45-RV006"), "1コスト支払って召喚される（合体かスピリット状態）")
    assert(s.players.p1.reserve < res0, "コストを支払っている")
}
console.log("=== BS45-RV006 合体中：XUトリガーなしアルティメットとの合体中コスト0／バースト封じ ===")
{
    const s = game("rv006-combined", true)
    const ult = put(s, "p1", ULT, 1) // Lv3・XUトリガーなし
    const brave = put(s, "p1", "BS45-RV006", 0)
    attachBrave(s, "p1", ult, brave, { slot: "single" })
    refreshLevelAsOverrides(s)
    assert(braveCostAsFor(s, "p1", brave, ult) === 0, "XUトリガーを持たないアルティメットとの合体中、このブレイヴをコスト0にする")
    attack(s, "p1", ult)
    assert(lockedFor(s, "p2", "burst"), "合体中アルティメットのアタック時、相手はバーストを発動できない")
    placeBurst(s, "p2", "BS45-006")
    takeLifeAndResolve(s, "p2")
    drain(s)
    assert(s.players.p2.burst !== null, "ライフが減っても相手のバーストは発動できない")
}

console.log("=== 対話選択と途中再開：BS45-017召喚時の対象選択に答えて再開する ===")
{
    const s = game("interactive-017", true)
    const a = put(s, "p2", VAN, 4)
    const b = put(s, "p2", VAN, 4)
    put(s, "p2", VAN, 4)
    put(s, "p2", VAN, 4)
    s.players.p1.hand = ["BS45-017"]
    ok(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.pendingChoice !== null, "対象選択で止まる")
    drain(s)
    assert(s.pendingChoice === null && [a, b].filter((x) => x.cores === 1).length >= 1, "選択に答えると再開して選んだ相手が1個になる")
}

console.log("すべてのチェックに合格しました 🎉（part1999）")
