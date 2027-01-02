// smoke パート2051（SDBSC47 F47-28：BSC32-002 紫炎の賢聖デンハム。
// 002-1 手札/手元から通常コストで召喚（Q12215）／002-2 効果によってデッキ/オープン/手札/手元から
// トラッシュに置かれたとき同名以外コスト3以下紫スピリットを2コスト固定で召喚（Q12216、
// コスト破棄も発揮・効果でない移動は不発。#2156）／002-3【アクセル】。設計は #2125「設計：F47-28」）
import * as fs from "node:fs"
import * as path from "node:path"
import { assert, createGame, createInstance, getCard, handleAction, refreshLevelAsOverrides, resolveAction } from "./helpers"
import type { GameState, PlayerId } from "./helpers"

const DENHAM = "BSC32-002" // 紫炎の賢聖デンハム（紫・コスト3）
const PURPLE1 = "BSC22-028" // スカルデビル（紫・コスト1・バニラ）
const PURPLE4 = "BSC22-039" // 怪人ディオネマン（紫・コスト4・バニラ）
const RED1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    const d = getCard(DENHAM)
    assert(d.name === "紫炎の賢聖デンハム" && d.type === "spirit" && d.cost === 3 && d.colors.includes("purple"), "DENHAMは紫炎の賢聖デンハム")
    assert(getCard(PURPLE1).name === "スカルデビル" && getCard(PURPLE1).cost === 1 && getCard(PURPLE1).colors.includes("purple"), "PURPLE1は紫コスト1")
    assert(getCard(PURPLE4).name === "怪人ディオネマン" && getCard(PURPLE4).cost === 4 && getCard(PURPLE4).colors.includes("purple"), "PURPLE4は紫コスト4")
    assert(getCard(RED1).name === "ロクケラトプス" && getCard(RED1).cost === 1 && !getCard(RED1).colors.includes("purple"), "RED1は紫でないコスト1")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    for (const pid of ["p1", "p2"] as PlayerId[]) {
        s.players[pid].reserve = 10
        s.players[pid].life = 5
        s.players[pid].hand = []
        s.players[pid].tegamoto = []
        s.players[pid].trashCards = []
        s.players[pid].trashCores = 0
        s.players[pid].deck = Array.from({ length: 20 }, () => RED1)
    }
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, 1, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function onField(s: GameState, pid: PlayerId, cardId: string): boolean {
    return s.players[pid].field.spirits.some((i) => i.cardId === cardId)
}

// 選択待ちを最後まで答える。候補カードは cardIndices の先頭、選択肢は prefer 優先
function drain(s: GameState, prefer?: (options: string[], prompt: string) => string | undefined): string[] {
    const prompts: string[] = []
    for (let i = 0; i < 40 && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        prompts.push(pc.prompt)
        const options = pc.options ?? []
        const option = prefer?.(options, pc.prompt) ?? options[0]
        const err = handleAction(s, pc.pid, {
            type: "resolveChoice",
            ...(option !== undefined ? { option } : {}),
            ...(pc.candidates.length > 0 ? { instanceId: pc.candidates[0] } : {}),
            ...(pc.cardIndices !== undefined && pc.cardIndices.length > 0 ? { cardIndex: pc.cardIndices[0] } : {}),
        })
        assert(err === null, `選択に答えられる（${pc.prompt} / ${err}）`)
    }
    assert(s.pendingChoice === null, "選択待ちが残らない")
    return prompts
}

console.log("=== 1. 002-2 手札：相手の効果で破棄されたとき、2コスト支払って召喚できる（対話・Q12216） ===")
{
    const s = game("p2051-hand", true)
    s.players.p1.hand = [DENHAM]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    const prompts = drain(s)
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：デンハムはトラッシュに置かれた")
    assert(prompts.some((p) => p.includes("スカルデビル") || p.includes("召喚")), "召喚候補の選択が提示された")
    assert(onField(s, "p1", PURPLE1), "トラッシュの紫コスト1を召喚した")
    assert(s.players.p1.trashCores === 2, `2コスト固定で支払った（実際 ${s.players.p1.trashCores}）`)
}

console.log("=== 2. 002-2 デッキ：自分の効果でデッキから破棄されたときも発揮する ===")
{
    const s = game("p2051-deck")
    s.players.p1.deck = [DENHAM, ...s.players.p1.deck]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p1", null, { type: "discard", from: "deck", side: "own", count: 1 })
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：デンハムはデッキからトラッシュに置かれた")
    assert(onField(s, "p1", PURPLE1), "デッキ破棄でも召喚した")
    assert(s.players.p1.trashCores === 2, `2コスト支払った（実際 ${s.players.p1.trashCores}）`)
}

console.log("=== 3. 002-2 オープン：オープン残りがトラッシュへ行ったときも発揮する ===")
{
    const s = game("p2051-revealed")
    s.players.p1.deck = [DENHAM, ...s.players.p1.deck]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p1", null, {
        type: "sequence",
        actions: [
            { type: "revealOpen", count: 1 },
            { type: "moveCards", from: "revealed", count: "all", dest: "trash" },
        ],
    })
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：オープン残りがトラッシュに置かれた")
    assert(onField(s, "p1", PURPLE1), "オープンからでも召喚した")
}

console.log("=== 4. 002-2 手元：手元から破棄されたときも発揮する ===")
{
    const s = game("p2051-tegamoto")
    s.players.p1.tegamoto = [DENHAM]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p2", null, { type: "discard", from: "tegamoto", side: "opponent", count: 1 })
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：手元からトラッシュに置かれた")
    assert(onField(s, "p1", PURPLE1), "手元からでも召喚した")
}

console.log("=== 5. 002-2 コスト破棄：「〜を破棄することで」の破棄でも発揮する（#2156） ===")
{
    const s = game("p2051-cost-discard")
    s.players.p1.hand = [DENHAM]
    s.players.p1.trashCards = [PURPLE1]
    const handBefore = s.players.p1.hand.length
    resolveAction(s, "p1", null, {
        type: "pay",
        cost: { type: "discard", from: "hand", side: "own", count: 1 },
        then: { type: "draw", count: 1 },
    })
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：コストとして破棄されトラッシュにある")
    assert(s.players.p1.hand.length === handBefore, "コスト破棄後のドローも解決した")
    assert(onField(s, "p1", PURPLE1), "コスト破棄でも召喚した")
}

console.log("=== 6. 002-2 支払い元：2コストはフィールドとリザーブの両方から払える ===")
{
    const s = game("p2051-pay-sources")
    const host = put(s, "p1", RED1, 3) // 維持1を残して2個まで払える
    s.players.p1.reserve = 1 // 固定2＋維持1＝3はリザーブだけでは足りない
    s.players.p1.hand = [DENHAM]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    assert(onField(s, "p1", PURPLE1), "フィールド＋リザーブで払って召喚した")
    assert(s.players.p1.trashCores === 2, `支払いは2コスト（実際 ${s.players.p1.trashCores}）`)
    assert(host.cores < 3 || s.players.p1.reserve < 1, "フィールドかリザーブから実際に払った")
}

console.log("=== 7. 002-2 候補なし：同名・コスト4・紫でないカードだけなら聞かない ===")
{
    const s = game("p2051-no-candidate", true)
    s.players.p1.hand = [DENHAM]
    s.players.p1.trashCards = [DENHAM, PURPLE4, RED1]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    drain(s)
    assert(s.players.p1.trashCards.filter((id) => id === DENHAM).length === 2, "前提：破棄されたデンハムはトラッシュにある")
    assert(!onField(s, "p1", PURPLE4) && !onField(s, "p1", RED1) && !onField(s, "p1", DENHAM), "候補が無いので何も召喚しない")
    assert(s.players.p1.trashCores === 0, "支払いも起きない")
}

console.log("=== 8. 002-2 払えない：2コスト＋維持コアを払えなければ聞かない ===")
{
    const s = game("p2051-cant-pay", true)
    s.players.p1.reserve = 1
    s.players.p1.hand = [DENHAM]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 1 })
    const prompts = drain(s)
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：デンハムはトラッシュに置かれた")
    assert(!prompts.some((p) => p.includes("召喚するカード")), "召喚候補は提示されない")
    assert(!onField(s, "p1", PURPLE1), "払えないので召喚しない")
}

console.log("=== 9. 002-2 2枚同時：同じ効果で2枚置かれたら2回発揮する ===")
{
    const s = game("p2051-two")
    s.players.p1.hand = [DENHAM, DENHAM]
    s.players.p1.trashCards = [PURPLE1, PURPLE1]
    resolveAction(s, "p2", null, { type: "discard", from: "hand", side: "opponent", count: 2 })
    assert(s.players.p1.field.spirits.filter((i) => i.cardId === PURPLE1).length === 2, "2枚ぶん2回召喚した")
    assert(s.players.p1.trashCores === 4, `2コスト×2回支払った（実際 ${s.players.p1.trashCores}）`)
}

console.log("=== 10. 002-3【アクセル】使用後：手元に置かれ、002-2は発揮しない ===")
{
    const s = game("p2051-accel", true)
    const atk = put(s, "p1", PURPLE1, 1)
    const foe = put(s, "p2", RED1, 1)
    s.players.p1.hand = [DENHAM]
    s.players.p1.trashCards = [PURPLE1]
    s.phase = "attack"
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パスで攻撃側フラッシュへ")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "BSC32-002-e3" }) === null, "【アクセル】使用")
    drain(s, (options) => options.find((o) => o.includes("支払")))
    assert(!onField(s, "p2", RED1), "コア3個以下の相手スピリットを破壊した")
    assert(s.players.p1.tegamoto.includes(DENHAM), "前提：発揮後はオープンして手元に置かれた")
    assert(!onField(s, "p1", PURPLE1) || s.players.p1.field.spirits.filter((i) => i.cardId === PURPLE1).length === 1, "002-2では召喚していない")
    void foe
}

console.log("=== 11. 002-2 バースト上書き：出所がバーストエリアなら発揮しない ===")
{
    const s = game("p2051-burst-overwrite")
    s.players.p1.burst = DENHAM
    s.players.p1.burstSet = true
    s.players.p1.hand = ["BS32-023"] // 異牙忍ジャガン（バースト効果を持つ）
    s.players.p1.trashCards = [PURPLE1]
    const err = handleAction(s, "p1", { type: "setBurst", handIndex: 0 })
    assert(err === null, `バーストを上書きセットできる（${err}）`)
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：上書きされたデンハムはトラッシュにある")
    assert(!onField(s, "p1", PURPLE1), "バーストエリアからの移動では発揮しない")
}

console.log("=== 12. 002-1 手札：自分の紫スピリットが破壊されたとき通常コストで召喚できる（対話・Q12215） ===")
{
    const s = game("p2051-002-1-hand", true)
    const purple = put(s, "p1", PURPLE1, 1)
    s.players.p1.hand = [DENHAM]
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    const prompts = drain(s, (options) => options.find((o) => o.includes("召喚する")) ?? options[0])
    assert(!s.players.p1.field.spirits.some((i) => i.instanceId === purple.instanceId), "前提：紫スピリットは破壊された")
    assert(prompts.some((p) => p.includes("コストを支払って召喚")), "通常コスト支払いの確認が出た")
    assert(onField(s, "p1", DENHAM), "手札から召喚した")
    assert(s.players.p1.trashCores > 0, `通常コストを支払った（実際 ${s.players.p1.trashCores}）`)
}

console.log("=== 13. 002-1 手元：手元からも召喚できる ===")
{
    const s = game("p2051-002-1-tegamoto")
    put(s, "p1", PURPLE1, 1)
    s.players.p1.tegamoto = [DENHAM]
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(onField(s, "p1", DENHAM), "手元から召喚した")
    assert(s.players.p1.trashCores > 0, "通常コストを支払った")
}

console.log("=== 14. 002-1 紫でないスピリットの破壊では提示されない ===")
{
    const s = game("p2051-002-1-nonpurple", true)
    const red = put(s, "p1", RED1, 1)
    s.players.p1.hand = [DENHAM]
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    const prompts = drain(s)
    assert(s.players.p1.trashCards.includes(RED1) && !s.players.p1.field.spirits.some((i) => i.instanceId === red.instanceId), "前提：赤スピリットは破壊された")
    assert(!prompts.some((p) => p.includes("デンハム")), "デンハムの召喚は提示されない")
    assert(s.players.p1.hand.includes(DENHAM) && !onField(s, "p1", DENHAM), "召喚していない")
}

console.log("=== 15. 002-1 払えないときは提示されない ===")
{
    const s = game("p2051-002-1-cantpay", true)
    put(s, "p1", PURPLE1, 1)
    s.players.p1.reserve = 0
    s.players.p1.hand = [DENHAM]
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    const prompts = drain(s)
    assert(s.players.p1.trashCards.includes(PURPLE1), "前提：紫スピリットは破壊された")
    assert(!prompts.some((p) => p.includes("デンハム")), "払えないので提示されない")
    assert(!onField(s, "p1", DENHAM), "召喚していない")
}

console.log("=== 16. 002-2 バースト破棄：セット中のバーストが効果で破棄されても発揮しない（出所が列挙外） ===")
{
    const s = game("p2051-burst-discard")
    s.players.p1.burst = DENHAM
    s.players.p1.burstSet = true
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p2", null, { type: "discard", from: "burst", side: "opponent", count: 1 })
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：破棄されたバーストはトラッシュにある")
    assert(!onField(s, "p1", PURPLE1), "バーストエリアからの破棄では発揮しない")
}

console.log("=== 17. 002-2《神託》：配置時の3枚で置かれても発揮する（Q22870、コア配置の後に解決） ===")
{
    const s = game("p2051-oracle")
    const gw = createInstance("BS44-XX02", 1, 0) // 創界神ロロ（神託：コスト3以上のスピリット）
    s.players.p1.field.grandwalkers.push(gw)
    refreshLevelAsOverrides(s)
    s.players.p1.deck = [DENHAM, RED1, RED1, ...s.players.p1.deck]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p1", gw, { type: "oracleDeploy" })
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：《神託》でデンハムはトラッシュに置かれた")
    assert(gw.cores === 1, `前提：《神託》でコアが置かれた（実際 ${gw.cores}）`)
    assert(onField(s, "p1", PURPLE1), "《神託》で置かれても召喚した")
    const coreLog = s.log.findIndex((l) => l.includes("創界神ロロにコア1個を置いた"))
    const summonLog = s.log.findIndex((l) => l.includes("スカルデビル") && l.includes("召喚"))
    assert(coreLog >= 0 && summonLog > coreLog, "コアを置く処理が終わってから解決した")
}

console.log("=== 18. 002-2 デッキ上トラッシュ置き：「デッキの上からN枚をトラッシュに置く」効果でも発揮する ===")
{
    const s = game("p2051-place-deck-top")
    s.players.p1.deck = [DENHAM, ...s.players.p1.deck]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p2", null, { type: "placeDeckTopToTrash", side: "opponent", count: 1 })
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：デッキ上からトラッシュに置かれた")
    assert(onField(s, "p1", PURPLE1), "デッキ破棄でない置き方でも召喚した")
    assert(s.players.p1.trashCores === 2, `2コスト支払った（実際 ${s.players.p1.trashCores}）`)
}

console.log("=== 19. 002-2【Uトリガー】：相手が置かせたときも発揮する（Q12216） ===")
{
    const s = game("p2051-u-trigger")
    const ult = createInstance("BS25-052", 1, 2) // アルティメット・ジークヴルム Lv4（Uトリガー1枚）
    s.players.p2.field.ultimates.push(ult)
    refreshLevelAsOverrides(s)
    s.turnPlayer = "p2"
    s.phase = "attack"
    s.players.p1.deck = [DENHAM, ...s.players.p1.deck]
    s.players.p1.trashCards = [PURPLE1]
    assert(handleAction(s, "p2", { type: "attack", instanceId: ult.instanceId }) === null, "前提：アルティメットがアタックした")
    drain(s)
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：Uトリガーでデンハムはトラッシュに置かれた")
    assert(onField(s, "p1", PURPLE1), "Uトリガーで置かれても召喚した")
}

console.log("=== 20. 002-2 召喚の追加コスト：効果文の「手札を破棄しなければ召喚できない」でも発揮する ===")
{
    const s = game("p2051-extra-discard")
    s.players.p1.hand = ["X13-12", DENHAM] // 裁きの神剣リ・ジェネシス（手札のスピリット1枚破棄が追加コスト）
    s.players.p1.trashCards = [PURPLE1]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, extraDiscardHandIndices: [1] })
    assert(err === null, `前提：追加コストでデンハムを破棄して召喚できる（${err}）`)
    drain(s)
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：デンハムは追加コストでトラッシュに置かれた")
    assert(onField(s, "p1", "X13-12"), "前提：リ・ジェネシスは召喚された")
    assert(onField(s, "p1", PURPLE1), "追加コストの破棄でも召喚した")
}

console.log("=== 21. 002-2 alsoFrom：手札/手元併用で手元から破棄した分は手元として通知する ===")
{
    const s = game("p2051-alsofrom-tegamoto")
    const nexus = createInstance("BS38-065", 1, 0) // No.36 バーチャスアイランド（手札破棄でコアが置かれる）
    s.players.p1.field.nexuses.push(nexus)
    refreshLevelAsOverrides(s)
    s.players.p1.hand = []
    s.players.p1.tegamoto = [DENHAM]
    s.players.p1.trashCards = [PURPLE1]
    resolveAction(s, "p1", null, { type: "moveCards", from: "hand", alsoFrom: "tegamoto", dest: "trash", count: 1 })
    assert(s.players.p1.trashCards.includes(DENHAM), "前提：手元からトラッシュに置かれた")
    assert(onField(s, "p1", PURPLE1), "手元として通知されて召喚した")
    assert(nexus.cores === 0, "手札破棄の出来事としては数えない（ネクサスにコアが置かれない）")
}

console.log("=== 22. 呼び忘れ防止：trashCards.push のファイルごとの数が docs/design/PUT_TO_TRASH_SITES.md の表と合う ===")
{
    const root = path.resolve(__dirname, "../..")
    const now = new Map<string, number>()
    for (const dir of ["shared", "server", "public/src"]) {
        for (const f of fs.readdirSync(path.join(root, dir), { recursive: true, encoding: "utf-8" })) {
            if (!f.endsWith(".ts")) continue
            const file = `${dir}/${f}`
            const code = fs.readFileSync(path.join(root, file), "utf-8").split("\n").map((l) => l.replace(/(^|\s)\/\/.*$/, "")).join("\n")
            const n = file === "server/src/logic/zones/trash.ts" ? 0 : (code.match(/\bputToTrash\s*\(/g)?.length ?? 0)
            if (n > 0) now.set(file, n)
        }
    }
    const section = fs.readFileSync(path.join(root, "docs/design/PUT_TO_TRASH_SITES.md"), "utf-8").split("## ファイルごとの数")[1]!
    const table = new Map([...section.matchAll(/^\| `([^`]+)` \| (\d+) \|/gm)].map((m) => [m[1]!, Number(m[2])]))
    const diff = [...new Set([...now.keys(), ...table.keys()])].filter((f) => now.get(f) !== table.get(f)).map((f) => `${f}: 表${table.get(f) ?? 0}→今${now.get(f) ?? 0}`)
    assert(table.size > 0 && diff.length === 0, `通知するかを決めずに trashCards.push が増減していない（決めたら表の数を直す）${diff.join("・")}`)
}
