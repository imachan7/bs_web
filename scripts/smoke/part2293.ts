// smoke パート2293（#2546：神シンボルを持つブレイヴの合体中シンボルが画面に反映されない）
// エンジンのシンボル数は合体分を含んでいたが、画面表示はホストの印刷シンボルだけ数えていた。
// 表示面の共通入口 instanceSymbolFaces を作り、instanceSymbolCount もその面の数から作る形にした。
// ここでは神・極・色つき・シンボル0のブレイヴ（カードは JSON から機械的に拾う）を
// スピリット／アルティメット／創界神ネクサスに合体させ、「面の数＝instanceSymbolCount」と
// 合体で増えた分が面に出ることを総当たりで確かめる。
import { readFileSync } from "node:fs"
import * as path from "node:path"
import { assert, createGame, getCard, putOnField, refreshLevelAsOverrides, runTurnStart } from "./helpers"
import type { GameState } from "./helpers"
import { attachBrave } from "../../server/src/logic/brave"
import { CARD_DB } from "../../server/src/logic/GameState"
import { instanceSymbolCount, instanceSymbolFaces } from "../../shared/rules/symbols"

const VANILLA = "BS01-002" // ロクケラトプス

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function combine(s: GameState, host: ReturnType<typeof putOnField>, braveId: string) {
    const br = putOnField(s, "p1", braveId, 0)
    attachBrave(s, "p1", host, br)
    refreshLevelAsOverrides(s)
}

function assertFaces(host: ReturnType<typeof putOnField>, label: string) {
    const faces = instanceSymbolFaces(host)
    assert(faces.length === instanceSymbolCount(host), `${label}: 面 ${JSON.stringify(faces)} の数とシンボル数 ${instanceSymbolCount(host)} が一致`)
    return faces
}

// ---- カードを機械的に拾う（これから増える分も自動で入る） ----
const all = [...CARD_DB.values()]
const braves = all.filter((c) => c.type === "brave")
const godBraves = braves.filter((c) => c.symbol.includes("god"))
const ultimateBraves = braves.filter((c) => c.symbol.includes("ultimate"))
const coloredBraves = braves.filter((c) => c.symbol.length > 0 && !c.symbol.includes("god") && !c.symbol.includes("ultimate"))
const symbollessBraves = braves.filter((c) => c.symbol.length === 0)
const spiritHosts = all.filter((c) => c.type === "spirit" && c.symbol.length === 1)
const ultimateHosts = all.filter((c) => c.type === "ultimate" && c.symbol.includes("ultimate"))
const gwHosts = all.filter((c) => c.nexusKind === "grandwalker" && c.symbol.includes("god"))
const gwPlain = gwHosts.filter((c) => !c.effects.some((e) => e.kind === "colorAs"))
const gwColorAs = gwHosts.filter((c) => c.effects.some((e) => e.kind === "colorAs"))

console.log("=== 前提: 機械的に拾ったカードの内訳 ===")
{
    console.log(`  神ブレイヴ ${godBraves.length} 枚 / 極ブレイヴ ${ultimateBraves.length} 枚 / 色つきブレイヴ ${coloredBraves.length} 枚 / シンボル0ブレイヴ ${symbollessBraves.length} 枚`)
    console.log(`  スピリット合体先 ${spiritHosts.length} 枚 / アルティメット合体先 ${ultimateHosts.length} 枚 / 創界神 ${gwHosts.length} 枚（色付与なし ${gwPlain.length} / あり ${gwColorAs.length}）`)
    assert(godBraves.length >= 2, "神シンボルブレイヴが2枚以上ある（BS48-X07・SD49-005）")
    assert(coloredBraves.length > 0 && symbollessBraves.length > 0, "色つき・シンボル0のブレイヴがある")
    assert(spiritHosts.length > 0 && ultimateHosts.length > 0 && gwPlain.length > 0 && gwColorAs.length > 0, "合体先が3種ともある")
}

// 合体先の代表（機械的に拾った先頭。神ブレイヴは全枚、他は代表1枚ずつ）
const hosts: { label: string; cardId: string }[] = [
    { label: `スピリット ${spiritHosts[0]!.cardId}`, cardId: spiritHosts[0]!.cardId },
    { label: `アルティメット ${ultimateHosts[0]!.cardId}`, cardId: ultimateHosts[0]!.cardId },
    { label: `創界神・色付与なし ${gwPlain[0]!.cardId}`, cardId: gwPlain[0]!.cardId },
    { label: `創界神・色付与あり ${gwColorAs[0]!.cardId}`, cardId: gwColorAs[0]!.cardId },
]
const braveSets: { label: string; cardIds: string[] }[] = [
    ...godBraves.map((c) => ({ label: `神ブレイヴ ${c.cardId}`, cardIds: [c.cardId] })),
    ...ultimateBraves.map((c) => ({ label: `極ブレイヴ ${c.cardId}`, cardIds: [c.cardId] })),
    { label: `色つきブレイヴ ${coloredBraves[0]!.cardId}`, cardIds: [coloredBraves[0]!.cardId] },
    { label: `シンボル0ブレイヴ ${symbollessBraves[0]!.cardId}`, cardIds: [symbollessBraves[0]!.cardId] },
    { label: "神ブレイヴ2枚", cardIds: godBraves.slice(0, 2).map((c) => c.cardId) },
    { label: "神＋色つきブレイヴ2枚", cardIds: [godBraves[0]!.cardId, coloredBraves[0]!.cardId] },
]

console.log("=== 1. 合体先×ブレイヴ総当たり: 面の数＝シンボル数、増えた分が面に出る ===")
for (const host of hosts) {
    for (const set of braveSets) {
        const s = game(`2546-${host.cardId}-${set.cardIds.join("-")}`)
        const inst = putOnField(s, "p1", host.cardId, 4)
        const before = assertFaces(inst, `${host.label} 合体前`).length
        for (const braveId of set.cardIds) combine(s, inst, braveId)
        const faces = assertFaces(inst, `${host.label} ＋ ${set.label}`)
        const added = set.cardIds.reduce((n, id) => n + getCard(id).symbol.length, 0)
        assert(faces.length === before + added, `${host.label} ＋ ${set.label}: 面が ${before}→${faces.length}（合体分 +${added}）`)
        if (set.cardIds.some((id) => getCard(id).symbol.includes("god"))) {
            assert(faces.some((u) => u.includes("god")), `${host.label} ＋ ${set.label}: 神の面が出る（実=${JSON.stringify(faces)}）`)
        }
    }
}

console.log("=== 2. 無色化・シンボル0化でも面の数＝シンボル数 ===")
{
    const s = game("2546-colorless")
    const sp = putOnField(s, "p1", spiritHosts[0]!.cardId, 1)
    combine(s, sp, godBraves[0]!.cardId)
    const colored = assertFaces(sp, "無色化前").length
    sp.colorless = true
    const faces = assertFaces(sp, "無色化後")
    assert(faces.length === colored, `無色化しても面の数は変わらない（${colored}→${faces.length}）`)
    assert(faces.some((u) => u.includes("god")) && faces.some((u) => u.length === 0), `神は残り、色シンボルは空の面（実=${JSON.stringify(faces)}）`)
    delete sp.colorless
    sp.symbolsZeroContinuous = true
    assert(assertFaces(sp, "シンボル0化後").length === 0, "シンボル0化で面も0")
}

console.log("=== 3. 画面表示が共通の入口を読む（ホスト印刷分だけ数える形に戻っていない） ===")
{
    const root = path.resolve(__dirname, "../..")
    const fieldCard = readFileSync(path.join(root, "public/src/ui/fieldCard.ts"), "utf8")
    assert(fieldCard.includes("instanceSymbolFaces(inst)"), "fieldCard のシンボル表示は instanceSymbolFaces を読む")
    assert(!fieldCard.includes('m.symbol.filter((s) => s === "god")'), "fieldCard はホストの印刷神シンボルだけを数えない")
    assert(!fieldCard.includes('m.symbol.filter((s) => s === "ultimate")'), "fieldCard はホストの印刷極シンボルだけを数えない")
    const battle = readFileSync(path.join(root, "public/src/ui/vfx/battle.ts"), "utf8")
    assert(battle.includes("instanceSymbolCount(attacker)"), "攻撃リボンのシンボル数は instanceSymbolCount（神・極込み）")
}
