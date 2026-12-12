// smoke パート1384（issue #1133：マジックの「何も起きないなら使用できない」判定で、
// removeCores の target:"all"／"spread" も見る。BS31-101-1・BS31-102-1。
// filter.kinds がある removeCores は解決側でもネクサスを候補にしない）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { magicTargetMissing } from "../../server/src/logic/magic/targetRequirement"

const ALL_NEXUS = "BS31-101" // 呪葬流転掌（紫マジック・コスト4。メイン：相手のネクサスすべてのコアすべてを相手のトラッシュに置く）
const SPREAD = "BS31-102" // ソウルシュート（紫マジック・コスト5。フラッシュ：相手のスピリット/アルティメットのコア合計2個（ソウルコアで払えば）／1個をリザーブに置く）
const BOTH_NEXUS = "BS03-122" // フォールダウン（紫マジック・コスト3。メイン：お互いのネクサスすべてのコアすべてをトラッシュに置く）
const COUNTED = "BS17-076" // ラウンドテーブルナイツ（紫マジック・コスト5。フラッシュ：自分の「闇騎士」1体につき相手のスピリットのコア合計1個をリザーブに置く）
const KNIGHT = "BS11-010" // 闇騎士ガヘリス（紫スピリット・コスト2）
const ARMOR = "BS02-045" // 装甲機竜ファーブニル（白スピリット・コスト6。Lv1【装甲：紫】）
const NEXUS = "BS07-056" // 隕石落下地点（赤ネクサス・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SNOW = "P13-04" // ダーク・スノパルド（白スピリット。【連鎖：緑】スピリットすべてのコアの数はLv1コストより少なくならない）
const GREEN = "BS17-019" // テリムック（緑・コスト0・バニラ。緑シンボル要員）
const REMOVE = "BS17-075" // ストラングルフォッグ（紫マジック・フラッシュ：相手のスピリットのコア1個を相手のリザーブへ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(ALL_NEXUS).name === "呪葬流転掌" && getCard(ALL_NEXUS).type === "magic" && getCard(ALL_NEXUS).cost === 4, "ALL_NEXUSは呪葬流転掌")
    assert(getCard(SPREAD).name === "ソウルシュート" && getCard(SPREAD).type === "magic" && getCard(SPREAD).cost === 5, "SPREADはソウルシュート")
    assert(getCard(BOTH_NEXUS).name === "フォールダウン" && getCard(BOTH_NEXUS).type === "magic", "BOTH_NEXUSはフォールダウン")
    assert(getCard(COUNTED).name === "ラウンドテーブルナイツ" && getCard(COUNTED).type === "magic", "COUNTEDはラウンドテーブルナイツ")
    assert(getCard(KNIGHT).name === "闇騎士ガヘリス" && getCard(KNIGHT).type === "spirit", "KNIGHTは闇騎士ガヘリス")
    assert(getCard(ARMOR).name === "装甲機竜ファーブニル" && getCard(ARMOR).type === "spirit", "ARMORは装甲機竜ファーブニル")
    assert(getCard(NEXUS).name === "隕石落下地点" && getCard(NEXUS).type === "nexus", "NEXUSは隕石落下地点")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(SNOW).name === "ダーク・スノパルド" && getCard(GREEN).name === "テリムック", "SNOWとGREENは床の場面のカード")
    assert(getCard(REMOVE).name === "ストラングルフォッグ" && getCard(REMOVE).type === "magic", "REMOVEはストラングルフォッグ")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = false
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    const t = getCard(cardId).type
    if (t === "ultimate") s.players[pid].field.ultimates.push(inst)
    else if (t === "nexus") s.players[pid].field.nexuses.push(inst)
    else s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. target:\"all\"（BS31-101-1）：相手のネクサスに取れるコアが無ければ使用できない ===")
{
    const s = game("all1")
    put(s, "p2", NEXUS, 3)
    assert(magicTargetMissing(s, "p1", getCard(ALL_NEXUS), "main") === false, "相手のネクサスにコアがあれば使用できる")

    const t = game("all2")
    put(t, "p2", NEXUS, 0)
    assert(magicTargetMissing(t, "p1", getCard(ALL_NEXUS), "main") === true, "相手のネクサスのコアが0個なら使用できない")

    const u = game("all3")
    put(u, "p2", VANILLA, 2)
    assert(magicTargetMissing(u, "p1", getCard(ALL_NEXUS), "main") === true, "相手のネクサスが無ければ使用できない（スピリットのコアは取らない）")
}

console.log("=== 2. target:\"spread\"（BS31-102-1）：取れる相手がいなければ使用できない ===")
{
    const s = game("spread1")
    put(s, "p2", VANILLA, 2)
    assert(magicTargetMissing(s, "p1", getCard(SPREAD), "flash") === false, "相手のスピリットにコアがあれば使用できる")

    const t = game("spread2")
    put(t, "p2", ARMOR, 1) // Lv1【装甲：紫】。紫マジックの対象にできない
    assert(magicTargetMissing(t, "p1", getCard(SPREAD), "flash") === true, "【装甲：紫】のスピリットしかいなければ使用できない")

    const u = game("spread3")
    put(u, "p2", VANILLA, 0)
    assert(magicTargetMissing(u, "p1", getCard(SPREAD), "flash") === true, "相手のスピリットのコアが0個なら使用できない")

    const v = game("spread4")
    assert(magicTargetMissing(v, "p1", getCard(SPREAD), "flash") === true, "相手の場に何もいなければ使用できない")

    const w = game("spread5")
    put(w, "p2", NEXUS, 3)
    assert(magicTargetMissing(w, "p1", getCard(SPREAD), "flash") === true, "相手がネクサスだけなら使用できない（filter.kinds にネクサスは入らない）")

    const x = game("spread6")
    const spirit = put(x, "p2", VANILLA, 4)
    const nexus = put(x, "p2", NEXUS, 1)
    assert(magicTargetMissing(x, "p1", getCard(SPREAD), "flash") === false, "相手のスピリットにコアがあればネクサスがあっても使用できる")
    const reserveBefore = x.players.p2.reserve
    const action = getCard(SPREAD).effects.find((e) => e.kind === "magic")!.action
    resolveAction(x, "p1", null, action, undefined, getCard(SPREAD).colors, "magic", undefined, undefined, SPREAD)
    assert(spirit.cores === 3, "解決では相手のスピリットのコアが1個減る")
    assert(nexus.cores === 1, "解決でも相手のネクサスのコアは減らない")
    assert(x.players.p2.reserve === reserveBefore + 1, "取り除いたコアは相手のリザーブに置かれる")
}

console.log("=== 3. side:\"both\" の target:\"all\"（BS03-122）：どちらか一方でも取れれば使用できる ===")
{
    const s = game("both1")
    put(s, "p1", NEXUS, 2)
    assert(magicTargetMissing(s, "p1", getCard(BOTH_NEXUS), "main") === false, "自分のネクサスにだけコアがあっても使用できる")

    const t = game("both2")
    put(t, "p1", NEXUS, 0)
    put(t, "p2", NEXUS, 0)
    assert(magicTargetMissing(t, "p1", getCard(BOTH_NEXUS), "main") === true, "お互いのネクサスのコアがどちらも0個なら使用できない")
}

console.log("=== 4. 数える数が0の target:\"spread\"（BS17-076）：何も起きないので使用できない ===")
{
    const s = game("counted1")
    put(s, "p2", VANILLA, 2)
    assert(magicTargetMissing(s, "p1", getCard(COUNTED), "flash") === true, "自分の闇騎士がいなければ使用できない")

    const t = game("counted2")
    put(t, "p1", KNIGHT, 1)
    put(t, "p2", VANILLA, 2)
    assert(magicTargetMissing(t, "p1", getCard(COUNTED), "flash") === false, "自分の闇騎士と相手のスピリットがいれば使用できる")
}

console.log("=== 5. コアの床で止まる相手だけ（P13-04＋BS17-075）：対象にはできるので使用できる ===")
{
    const s = game("floor1")
    put(s, "p2", SNOW, 1)
    put(s, "p2", GREEN, 1)
    put(s, "p2", VANILLA, 1) // Lv1コスト1。緑シンボルがあるのでコア1個から減らない
    assert(magicTargetMissing(s, "p1", getCard(REMOVE), "flash") === false, "床でコアが減らない相手だけでも使用できる")
}

console.log("すべてのチェックに合格しました 🎉（part1384）")
