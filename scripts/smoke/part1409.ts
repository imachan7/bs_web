// smoke パート1409（#1220：スピリット状態のブレイヴにソウルコアを乗せたまま合体すると
// ソウルコアが行方不明になる）。合体でコア数と一緒にポインタと写しもホストへ移ることと、
// 分離・ホストが場を離れる経路でも不変条件が保たれることを確かめる。
import {
    act,
    answerCoreLevel,
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    destroySpirit,
    enableSoulCore,
    getCard,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"
import { moveSoulCore, soulCoreOnInstance } from "../../server/src/logic/soulCore"
import { detachBraveByEffect } from "../../server/src/logic/brave"

const HOST = "BS05-006" // 城塞龍メガロン（コスト5）
const BRAVE = "BS21-055" // ゴルニック・イーグル（合体条件コスト3以上）
const VANILLA = "BS01-002" // ロクケラトプス

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "red" })
    enableSoulCore(s)
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    s.phase = "main"
    s.interactiveTargets = false
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        p.life = 5
        p.reserve = 10
        p.hand = []
        p.trashCards = []
        p.deck = Array.from({ length: 40 }, () => VANILLA)
        p.field.spirits = []
        p.field.nexuses = []
        p.field.combinedBraves = []
        p.burst = null
        p.burstSet = false
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores: number): CardInstance {
    const inst = createInstance(cardId, s.turn - 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

// ホスト（コア2）とスピリット状態のブレイヴ（通常1＋ソウルコア＝2）を合体させた盤面
function combined(seed: string): { s: GameState; host: CardInstance; brave: CardInstance } {
    const s = game(seed)
    const host = put(s, "p1", HOST, 2)
    const brave = put(s, "p1", BRAVE, 1)
    moveSoulCore(s.players.p1, { zone: "instance", instanceId: brave.instanceId })
    assert(brave.cores === 2 && brave.soulCoreOn === true, "準備: ブレイヴに通常1＋ソウルコア")
    const err = act(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId })
    assert(err === null, `準備: 合体できる${err ? `（拒否: ${err}）` : ""}`)
    return { s, host, brave }
}

function checkSoul(s: GameState, label: string): void {
    const problem = assertSoulCoreConsistent(s)
    assert(problem === null, `不変条件（${label}）: ${problem ?? "健全"}`)
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        const p = s.players[pid]
        for (const inst of [...p.field.spirits, ...p.field.nexuses, ...p.field.combinedBraves]) {
            assert((inst.soulCoreOn === true) === soulCoreOnInstance(p, inst.instanceId), `写しとポインタが一致（${label} ${inst.cardId}）`)
        }
    }
}

console.log("=== 前提: カード確認 ===")
{
    assert(getCard(HOST).name === "城塞龍メガロン" && getCard(HOST).cost === 5, "HOST確認")
    assert(getCard(BRAVE).name === "ゴルニック・イーグル", "BRAVE確認")
}

console.log("=== 合体: ソウルコアがホストへ移る ===")
{
    const { s, host, brave } = combined("1220-combine")
    assert(host.cores === 4, "ホストのコアは2+2=4")
    assert(brave.cores === 0, "合体中のブレイヴのコアは0")
    assert(soulCoreOnInstance(s.players.p1, host.instanceId), "ポインタはホストを指す")
    assert(host.soulCoreOn === true, "ホストに写しが立つ")
    assert(brave.soulCoreOn === undefined, "ブレイヴの写しは消える")
    checkSoul(s, "合体後")
}

console.log("=== 効果による分離: ソウルコアはホストに残る ===")
{
    const { s, host, brave } = combined("1220-detach-effect")
    detachBraveByEffect(s, "p1", host, brave)
    assert(s.players.p1.field.spirits.includes(brave), "ブレイヴはスピリット状態に戻る")
    assert(soulCoreOnInstance(s.players.p1, host.instanceId), "ポインタはホストのまま")
    checkSoul(s, "効果分離後")
}

console.log("=== 任意分離: ソウルコアはホストに残る ===")
{
    const { s, host, brave } = combined("1220-detach-voluntary")
    const err = act(s, "p1", { type: "detachBrave", braveInstanceId: brave.instanceId })
    assert(err === null, `任意分離できる${err ? `（拒否: ${err}）` : ""}`)
    assert(s.players.p1.field.spirits.includes(brave) && brave.cores >= 1, "ブレイヴはコアを置いて残る")
    assert(soulCoreOnInstance(s.players.p1, host.instanceId), "ポインタはホストのまま")
    checkSoul(s, "任意分離後")
}

console.log("=== ホスト破壊: ソウルコアはリザーブへ、ブレイヴは残る ===")
{
    const { s, host, brave } = combined("1220-host-destroyed")
    destroySpirit(s, "p1", host.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブへ戻る")
    assert(s.players.p1.field.spirits.includes(brave), "ブレイヴはスピリット状態で残る")
    checkSoul(s, "ホスト破壊後")
}

console.log("=== バースト召喚の直接合体: 維持コア0でソウルコアはリザーブに残る ===")
{
    // ギョクジーグ（BS17-057）: 相手による自分のスピリット破壊後、回復して召喚。
    // 合体条件コスト0/1/2 のホストがいれば直接合体する。直接合体は維持コアを
    // 置かない（control.ts）ので、リザーブのソウルコアがブレイヴに載ることはなく、
    // ポインタもリザーブのまま不変条件が保たれることを確かめる
    const s = game("1220-burst-direct")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.interactiveTargets = true
    const host = put(s, "p1", VANILLA, 2) // コスト1。合体条件を満たす
    const victim = put(s, "p1", VANILLA, 1)
    s.players.p1.burst = "BS17-057"
    s.players.p1.burstSet = true
    assert(s.players.p1.soulCore?.zone === "reserve", "準備: ソウルコアはリザーブ")
    destroySpirit(s, "p1", victim.instanceId, "destroy", { sourcePid: "p2", sourceType: "spirit" })
    assert(s.pendingChoice?.pid === "p1", "バースト発動確認が出る")
    assert(act(s, "p1", { type: "resolveChoice", option: "発動する" }) === null, "発動する")
    // 合体先の選択（#1476）でホストを選ぶ
    assert(s.pendingChoice?.kind === "target", "合体先の選択が出る")
    assert(act(s, "p1", { type: "resolveChoice", instanceId: host.instanceId }) === null, "ホストに合体する")
    answerCoreLevel(s, "p1") // 直接合体でも置くコアを選ぶ（#2358。先頭＝コア0個）
    const brave = s.players.p1.field.combinedBraves.find((b) => b.cardId === "BS17-057")
    assert(brave !== undefined, "ブレイヴは直接合体している")
    assert(brave?.cores === 0 && brave?.soulCoreOn === undefined, "合体中のブレイヴにコアもソウルコアも載っていない")
    assert(host.cores === 2 && host.soulCoreOn === undefined, "ホストのコアは変わらない")
    assert(s.players.p1.soulCore?.zone === "reserve", "ソウルコアはリザーブに残る")
    checkSoul(s, "バースト直接合体後")
}

console.log("すべてのチェックに合格しました 🎉（part1409）")
