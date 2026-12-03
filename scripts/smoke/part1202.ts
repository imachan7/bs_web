// smoke パート1202（PROMO14 P14-25 リューマン・グランドバスター：相手の効果では手札/デッキに戻らない・三龍神アルティメットのヒットでトラッシュの赤スピリットを戻す。docs/design/PROMO14_PLAN_P14.md）
import { act, assert, createGame, createInstance, fireFieldEventTriggers, getCard, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const BUSTER = "P14-25" // リューマン・グランドバスター（赤）
const SERGEANT = "P14-38" // リューマン・サージェント
const HEAT = "P14-11" // ヒートアンドクール（モード：相手のスピリット1体を手札に戻す）
const VAN = "BS01-002" // ロクケラトプス（赤・バニラ）
const APOLLO = "SD25-X02" // アルティメット・サジット・アポロドラゴン（三龍神）
const DORAG = "BS24-058" // アルティメット・ドラグサウルス（三龍神ではない）
const NONRED = "BS01-087" // メタルディー・バグ（白。赤でないスピリット）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BUSTER).name === "リューマン・グランドバスター", "BUSTER")
    assert(getCard(SERGEANT).name.includes("リューマン"), "SERGEANT はリューマン")
    assert(getCard(HEAT).name === "ヒートアンドクール", "HEAT")
    assert(getCard(APOLLO).type === "ultimate" && getCard(APOLLO).family.includes("三龍神"), "APOLLO は三龍神のアルティメット")
    assert(getCard(DORAG).type === "ultimate" && !getCard(DORAG).family.includes("三龍神"), "DORAG は三龍神でないアルティメット")
    assert(getCard(VAN).type === "spirit" && getCard(VAN).colors.includes("red"), "VAN は赤のスピリット")
    assert(getCard(NONRED).type === "spirit" && !getCard(NONRED).colors.includes("red"), "NONRED は赤でないスピリット")
}

function game(seed: string, turnPlayer: PlayerId = "p2"): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = turnPlayer
    s.priorityPlayer = turnPlayer
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].deck = Array.from({ length: 40 }, () => VAN)
        s.players[pid].hand = []
        s.players[pid].field.spirits = []
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn - 1, cores)
    if (getCard(cardId).type === "ultimate") s.players[pid].field.ultimates.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function bounceBy(s: GameState, pid: PlayerId) {
    s.players[pid].hand = [HEAT]
    assert(act(s, pid, { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ヒートアンドクールを使う")
    assert(act(s, pid, { type: "resolveChoice", option: "相手のスピリット1体を手札に戻す" }) === null, "戻すモードを選ぶ")
}

console.log("=== 25-1 動く：相手の効果ではリューマンは手札に戻らない（自身も含む） ===")
{
    const s = game("buster-self")
    const b = put(s, "p1", BUSTER)
    bounceBy(s, "p2")
    assert(s.players.p1.field.spirits.some((x) => x.instanceId === b.instanceId), "グランドバスター自身は戻らない")
    const t = game("buster-other")
    put(t, "p1", BUSTER)
    const sg = put(t, "p1", SERGEANT)
    t.players.p1.field.spirits = [t.players.p1.field.spirits[1]!, t.players.p1.field.spirits[0]!]
    bounceBy(t, "p2")
    if (t.pendingChoice?.kind === "target") act(t, "p2", { type: "resolveChoice", instanceId: sg.instanceId })
    assert(t.players.p1.field.spirits.some((x) => x.instanceId === sg.instanceId), "名前にリューマンを含む別のスピリットも戻らない")
}

console.log("=== 25-1 動かない：リューマンでないスピリット・グランドバスターがいないときは戻る ===")
{
    const s = game("buster-van")
    put(s, "p1", BUSTER)
    const v = put(s, "p1", VAN)
    bounceBy(s, "p2")
    if (s.pendingChoice?.kind === "target") act(s, "p2", { type: "resolveChoice", instanceId: v.instanceId })
    assert(!s.players.p1.field.spirits.some((x) => x.instanceId === v.instanceId) && s.players.p1.hand.includes(VAN), "リューマンでないスピリットは手札に戻る")
    const t = game("buster-absent")
    const sg = put(t, "p1", SERGEANT)
    bounceBy(t, "p2")
    assert(!t.players.p1.field.spirits.some((x) => x.instanceId === sg.instanceId), "グランドバスターがいなければリューマンでも戻る")
}

console.log("=== 25-2 三龍神アルティメットのUトリガーのヒットでトラッシュの赤スピリットを手札に ===")
{
    const s = game("buster-hit", "p1")
    s.phase = "attack"
    put(s, "p1", BUSTER, 3) // Lv2
    const ult = put(s, "p1", APOLLO, 3)
    s.players.p1.trashCards = [NONRED, VAN]
    fireFieldEventTriggers(s, "p1", "ownUTriggerHit", { pid: "p1", inst: ult }, [])
    assert(s.players.p1.hand.includes(VAN) && !s.players.p1.hand.includes(NONRED), "赤のスピリットだけが手札に戻る")
}
console.log("=== 25-2 動かない：三龍神でない／Lv1／トラッシュに赤が無い ===")
{
    const s = game("buster-nofam", "p1")
    s.phase = "attack"
    put(s, "p1", BUSTER, 3)
    const ult = put(s, "p1", DORAG, 3)
    s.players.p1.trashCards = [VAN]
    fireFieldEventTriggers(s, "p1", "ownUTriggerHit", { pid: "p1", inst: ult }, [])
    assert(s.players.p1.hand.length === 0, "三龍神でないアルティメットのヒットでは戻らない")
    const t = game("buster-lv1", "p1")
    t.phase = "attack"
    put(t, "p1", BUSTER, 1)
    const u2 = put(t, "p1", APOLLO, 3)
    t.players.p1.trashCards = [VAN]
    fireFieldEventTriggers(t, "p1", "ownUTriggerHit", { pid: "p1", inst: u2 }, [])
    assert(t.players.p1.hand.length === 0, "Lv1 では発揮しない")
    const r = game("buster-nored", "p1")
    r.phase = "attack"
    put(r, "p1", BUSTER, 3)
    const u3 = put(r, "p1", APOLLO, 3)
    r.players.p1.trashCards = [NONRED]
    fireFieldEventTriggers(r, "p1", "ownUTriggerHit", { pid: "p1", inst: u3 }, [])
    assert(r.players.p1.hand.length === 0 && r.players.p1.trashCards.length === 1, "トラッシュに赤のスピリットが無ければ不発")
}

console.log("すべてのチェックに合格しました 🎉（part1202）")
