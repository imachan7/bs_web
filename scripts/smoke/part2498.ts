// smoke パート2498：手札・トラッシュ共通入口（zones/hand.ts・zones/trash.ts）の動作と静的検査
// 1. 相手の手札が減ったとき（BS39-X06 Lv3）：以前は queueHandReduced を呼び忘れていた経路で動くこと
//    (a) 相手がアタックステップのフラッシュで《煌臨》したとき（kourin.ts）
//    (b) 相手がブロックの手札破棄コストを払ったとき（blockDiscardToll.ts）
// 2. 相手の手札が増えた後バースト（BS28-035）：
//    (a) 以前は notifyHandGained を呼び忘れていた trashReturnOnNameSummoned でバーストが開くこと
//    (b) 入れ替え（noGainReason: "swap"）ではバーストが開かないこと（Q1230・Q12302）
// 3. トラッシュが増えたとき（BS52-064 転醒）：
//    以前は notifyTrashGained を呼び忘れていた分身の破壊（removal.ts）で転醒が動くこと
// 4. 静的検査（part906 と同じ形）：server/src/logic/ に直接の hand / trashCards 書き換えが残っていないこと
import * as fs from "node:fs"
import * as path from "node:path"
import { assert, createGame, handleAction, putOnField, summary } from "./helpers"
import type { GameState } from "./helpers"
import { addToHand } from "../../server/src/logic/zones/hand"
import { destroySpirit } from "../../server/src/logic/removal"

const GREEDOG = "BS39-X06" // 戌の十二神皇グリードッグ（Lv3: アタックステップで相手の手札が減ったとき、神皇/十冠1体を回復）
const KOURIN_CARD = "BS39-XX01" // 起源神皇龍ダイオリジン（アタックステップのフラッシュでコスト5以上の十冠に《煌臨》）
const JUKKAN_HOST = "BS35-007" // 庚獣竜ドラリオン（コスト5・十冠）
const HASTURK = "BS23-X06" // 異海双龍ハスターク（Lv1: 自分の異合アタック時、相手はブロックするとき手札1枚を破棄）
const HAND_BURST = "BS28-035" // タンク・モービル・マウス（相手によって相手の手札が増えた後バースト）
const TRASH_RET = "BS23-005" // 流星の剣聖シューティングスター（シャイニング・ドラゴン召喚時にトラッシュから手札へ）
const SHINING = "SD10-X01" // 輝龍シャイニング・ドラゴン
const DEMETER = "BS52-064" // デメテールの魔導神殿（黄/起幻・自分のトラッシュに黄の起幻が増えたとき《転醒》）
const VANILLA = "BS01-001" // ゴラドン（赤・コスト0）

function settle(s: GameState): void {
    for (let i = 0; i < 20 && s.pendingChoice !== null; i++) {
        const ch = s.pendingChoice
        if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            handleAction(s, ch.pid, { type: "resolveChoice", option: ch.options[0]! })
        } else if (ch.kind === "target") {
            handleAction(s, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
        } else if (ch.kind === "card") {
            handleAction(s, ch.pid, { type: "resolveChoice", cardIndex: Number(ch.candidates[0] ?? 0) })
        } else {
            handleAction(s, ch.pid, { type: "resolveChoice" })
        }
    }
}

console.log("=== 1. 相手の手札が減ったとき（BS39-X06 Lv3）：《煌臨》で回復する（kourin.ts） ===")
{
    const s = createGame("24981", { p1: "A", p2: "B" }, { p1: "white", p2: "red" })
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.turn = 2
    const greedog = putOnField(s, "p1", GREEDOG, 4) // Lv3（神皇）
    greedog.isRested = true
    const attacker = putOnField(s, "p1", VANILLA, 1)
    const host = putOnField(s, "p2", JUKKAN_HOST, 2)
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p2.reserve += 1
    s.players.p2.hand = [KOURIN_CARD]

    const a = handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    assert(a === null, `アタック宣言が通る（error=${a}）`)
    settle(s)
    assert(s.battle !== null, "前提：バトル中")
    const r = handleAction(s, "p2", {
        type: "kourin",
        handIndex: 0,
        targetInstanceId: host.instanceId,
    })
    assert(r === null, `《煌臨》が通る（error=${r}）`)
    settle(s)
    assert(!greedog.isRested, "相手の《煌臨》で手札が減り、BS39-X06 Lv3 が発揮して回復した")
}

console.log("=== 2. 相手の手札が減ったとき（BS39-X06 Lv3）：ブロックの手札破棄コストで回復する（blockDiscardToll.ts） ===")
{
    const s = createGame("24982", { p1: "A", p2: "B" }, { p1: "white", p2: "red" })
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.turn = 2
    const greedog = putOnField(s, "p1", GREEDOG, 4) // Lv3
    greedog.isRested = true
    const hasturk = putOnField(s, "p1", HASTURK, 1)
    const blocker = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.hand = [VANILLA]

    handleAction(s, "p1", { type: "attack", instanceId: hasturk.instanceId })
    settle(s)
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    const b = handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    assert(b === null, `ブロック宣言が通る（error=${b}）`)
    settle(s)
    assert(s.players.p2.hand.length === 0, "前提：相手はブロックの手札破棄コストを払った")
    assert(!greedog.isRested, "ブロック破棄コストで手札が減り、BS39-X06 Lv3 が発揮して回復した")
}

console.log("=== 3. 相手の手札が増えた後バースト（BS28-035）：trashReturnOnNameSummoned で開く ===")
{
    const s = createGame("24983", { p1: "A", p2: "B" }, { p1: "red", p2: "white" })
    s.turnPlayer = "p1"
    s.phase = "main"
    s.turn = 2
    s.players.p1.reserve = 10
    s.players.p1.hand = [SHINING]
    s.players.p1.trashCards = [TRASH_RET]
    s.players.p2.burst = HAND_BURST
    s.players.p2.burstSet = true

    const r = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        cores: 1,
    })
    assert(r === null, `シャイニング・ドラゴン召喚が通る（error=${r}）`)
    settle(s)
    assert(s.players.p1.hand.includes(TRASH_RET), "前提：流星の剣聖シューティングスターがトラッシュから手札に戻った")
    assert(
        s.players.p2.field.spirits.some((i) => i.cardId === HAND_BURST),
        "トラッシュから手札へ戻ったことで相手の手札増加バースト（BS28-035）が発動した",
    )
}

console.log("=== 4. 入れ替え（noGainReason: swap）では相手の手札増加バーストが開かない（Q1230・Q12302） ===")
{
    const s = createGame("24984", { p1: "A", p2: "B" }, { p1: "red", p2: "white" })
    s.turnPlayer = "p1"
    s.phase = "main"
    s.turn = 2
    s.players.p1.hand = []
    s.players.p2.burst = HAND_BURST
    s.players.p2.burstSet = true
    addToHand(s, "p1", [VANILLA], { noGainReason: "swap" })
    assert(s.players.p1.hand.includes(VANILLA), "手札には入った")
    assert(s.pendingChoice === null, "入れ替え（swap）では相手の手札増加バースト確認が出ない")
}

console.log("=== 5. トラッシュが増えたとき（BS52-064 転醒）：分身の破壊（removal.ts）で転醒確認が出る ===")
{
    const s = createGame("24985", { p1: "A", p2: "B" }, { p1: "yellow", p2: "red" })
    s.turnPlayer = "p1"
    s.phase = "main"
    s.turn = 2
    const demeter = putOnField(s, "p1", DEMETER, 1)
    const bunshin = putOnField(s, "p1", VANILLA, 1)
    bunshin.bunshinOf = DEMETER // 黄/起幻カードが元のカードの分身スピリット
    destroySpirit(s, "p1", bunshin.instanceId, "destroy")
    assert(s.players.p1.trashCards.includes(DEMETER), "前提：分身の元のカード（黄/起幻）がトラッシュに置かれた")
    assert(
        s.players.p1.count === 1 && s.log.some((l) => l.includes("転醒した")),
        `分身破壊のトラッシュ送りでデメテールの魔導神殿（${demeter.instanceId}）が《転醒》した`,
    )
}

console.log("=== 6. 静的検査：hand / trashCards の直接書き換えが共通入口（zones/hand.ts・zones/trash.ts）以外に残っていない ===")
{
    const root = path.resolve(__dirname, "../..")
    const logicDir = path.join(root, "server/src/logic")
    const badHand: string[] = []
    const badTrash: string[] = []

    const walk = (dir: string): void => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name)
            if (entry.isDirectory()) {
                walk(full)
                continue
            }
            if (!entry.name.endsWith(".ts")) continue
            const rel = path.relative(root, full).replace(/\\/g, "/")
            const lines = fs.readFileSync(full, "utf-8").split("\n")
            for (let i = 0; i < lines.length; i++) {
                const code = lines[i]!.replace(/(^|\s)\/\/.*$/, "")
                if (rel !== "server/src/logic/zones/hand.ts") {
                    if (/\bhand\.(splice|push|pop|shift|unshift)\s*\(/.test(code) || /\.hand\s*=\s*[^=]/.test(code)) {
                        badHand.push(`${rel}:${i + 1}: ${lines[i]!.trim()}`)
                    }
                }
                if (rel !== "server/src/logic/zones/trash.ts") {
                    if (/\.trashCards\.push\s*\(/.test(code)) {
                        badTrash.push(`${rel}:${i + 1}: ${lines[i]!.trim()}`)
                    }
                }
            }
        }
    }
    walk(logicDir)
    assert(badHand.length === 0, `server/src/logic/ に hand の直接書き換えが残っていない（残存: ${badHand.join(" / ")}）`)
    assert(badTrash.length === 0, `server/src/logic/ に trashCards.push が残っていない（残存: ${badTrash.join(" / ")}）`)
}

summary()
