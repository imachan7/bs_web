// smoke パート2368（#2607 PB02-G08 ゴジラ（2004）：F3435-31 トラッシュからライフ減少で召喚／
// F3435-32 相手のスピリット/アルティメットがフィールドを離れるとき赤シンボル追加。Q18279〜Q18281）
import { assert, createGame, endTurn, getCard, handleAction, putOnField, resolveAction, runTurnStart } from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { instanceSymbolCount } from "../../shared/rules/symbols"
import { pumpAiSync } from "../../server/src/ai/runner"

const GODZILLA = "PB02-G08" // ゴジラ（2004）（赤/緑・コスト8・Lv1:1/10000 Lv2:2/15000 Lv3:6/22000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const ULTIMATE = "BS30-044" // ブレイドパンサー（アルティメット・Lv3:1/6000）
const SHAST = "BS50-021" // シャストラドラゴン（Lv2：相手による破壊時、任意で疲労して残る）
const FOX = "BS45-023" // テウメソス・フォックス（任意：ボイドからコア1個を置くことで疲労して残る。戻しでも）
const WALL = "BS49-041" // 障壁のクリシュナーガ・サッタル（非任意：相手の効果で離れるとき疲労して残る）
const KUGA = "CB12-005" // 仮面ライダークウガ タイタンフォーム［2］（任意：手札1枚破棄で疲労して残る。戻しでも）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GODZILLA).name === "ゴジラ（2004）" && getCard(GODZILLA).type === "spirit" && getCard(GODZILLA).cost === 8, "ゴジラ（2004）はコスト8のスピリット")
    assert(getCard(ULTIMATE).type === "ultimate", "ブレイドパンサーはアルティメット")
    assert(getCard(SHAST).name === "シャストラドラゴン", "SHAST")
    assert(getCard(FOX).name === "テウメソス・フォックス" && getCard(WALL).name === "障壁のクリシュナーガ・サッタル", "FOX/WALL")
    assert(getCard(KUGA).name.includes("仮面ライダークウガ"), "KUGA")
    const e1 = getCard(GODZILLA).effects.find((e) => e.id === "PB02-G08-e1")
    assert(e1?.kind === "freeSummonFromHand" && e1.event === "ownLifeLost" && e1.cause === "opponent" && e1.zones.join() === "trash", "e1 はトラッシュ限定・相手起因")
    const e3 = getCard(GODZILLA).effects.find((e) => e.id === "PB02-G08-e3")
    assert(e3?.kind === "fieldEvent" && e3.event === "opponentSpiritLeftField" && e3.phase === "attack" && e3.turn === "own", "e3 は自分のアタックステップ限定")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "attack"
    s.players.p1.reserve = 20
    s.players.p2.reserve = 20
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

// 選択待ちに、文言を含む選択肢で答え続ける（無ければ先頭候補／辞退）
function answer(s: GameState, want: string, max = 16): void {
    for (let i = 0; i < max && s.pendingChoice; i++) {
        const pc = s.pendingChoice
        const option = pc.options?.find((o) => o.includes(want)) ?? pc.options?.find((o) => !/^\d+\./.test(o) && (o.includes("復活させる") || o.includes("フィールドに残る") || o.startsWith("コア1個")))
        if (option !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", option })
        else if (pc.candidates?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0] })
        else if (pc.cardIndices?.[0] !== undefined) handleAction(s, pc.pid, { type: "resolveChoice", cardIndex: pc.cardIndices[0] })
        else handleAction(s, pc.pid, { type: "resolveChoice" })
    }
}

console.log("=== 1. BP比べで相手スピリットが破壊されると赤シンボル+1、ターン終了で戻る ===")
{
    const s = game("bp-destroy")
    const godzilla = putOnField(s, "p1", GODZILLA, 2) // Lv2
    const attacker = putOnField(s, "p1", VANILLA, 3)
    const blocker = putOnField(s, "p2", VANILLA, 1)
    assert(instanceSymbolCount(godzilla) === 1, "前提：シンボル1つ")
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: blocker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    assert(!s.players.p2.field.spirits.includes(blocker), "ブロッカーはBP比べで破壊された")
    assert(instanceSymbolCount(godzilla) === 2, "赤シンボルが1つ追加された")
    endTurn(s)
    assert(instanceSymbolCount(godzilla) === 1, "ターン終了で追加シンボルは消える")
}

console.log("=== 2. 効果破壊・同時破壊は1回・続けて破壊すれば重なる ===")
{
    const s = game("effect-destroy")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", godzilla, { type: "destroy", count: 2, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.length === 0, "前提：2体とも破壊された")
    assert(instanceSymbolCount(godzilla) === 2, "同時破壊では1回だけ追加")
    putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", godzilla, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(instanceSymbolCount(godzilla) === 3, "別の破壊ではもう1つ追加")
}

console.log("=== 3. 消滅で追加・除外される消滅では追加しない（Q18280） ===")
{
    const s = game("vanish")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", godzilla, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", target: "one", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.length === 0, "前提：消滅した")
    assert(instanceSymbolCount(godzilla) === 2, "消滅でも赤シンボル追加")
}
{
    const s = game("vanish-excluded")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", godzilla, { type: "removeCores", side: "opponent", from: ["field"], to: "reserve", target: "one", count: 1, vanishTo: "excluded", filter: { kinds: ["spirit", "ultimate"] } })
    assert(s.players.p2.excludedCards.includes(VANILLA), "前提：除外された")
    assert(instanceSymbolCount(godzilla) === 1, "除外される消滅では追加しない")
}

console.log("=== 4. 手札・デッキ・手元へ戻ると追加、同時戻しは1回 ===")
for (const [label, action] of [
    ["手札", { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } }],
    ["デッキの下", { type: "return", to: "deckBottom", count: 1, filter: { kinds: ["spirit"] } }],
    ["手元", { type: "return", to: "tegamoto", count: 1, filter: { kinds: ["spirit"] } }],
] as const) {
    const s = game(`return-${label}`)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", godzilla, action as never)
    assert(s.players.p2.field.spirits.length === 0, `前提：${label}へ戻った`)
    assert(instanceSymbolCount(godzilla) === 2, `${label}へ戻ると赤シンボル追加`)
}
{
    const s = game("return-two")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    putOnField(s, "p2", VANILLA, 1)
    putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 2, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.length === 0, "前提：2体とも戻った")
    assert(instanceSymbolCount(godzilla) === 2, "同時に戻っても1回だけ追加")
    // アルティメットが戻っても追加する
    putOnField(s, "p2", ULTIMATE, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["ultimate"] } })
    assert(s.players.p2.field.ultimates.length === 0, "前提：アルティメットが戻った")
    assert(instanceSymbolCount(godzilla) === 3, "アルティメットでも追加")
}

console.log("=== 5. 動かない：相手のアタックステップ・Lv1・自分のスピリット ===")
{
    const s = game("opp-attack-step")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    putOnField(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    resolveAction(s, "p1", godzilla, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.length === 0, "前提：破壊された")
    assert(instanceSymbolCount(godzilla) === 1, "相手のアタックステップでは追加しない")
}
{
    const s = game("lv1")
    const godzilla = putOnField(s, "p1", GODZILLA, 1) // Lv1
    putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", godzilla, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    assert(instanceSymbolCount(godzilla) === 1, "Lv1では追加しない")
}
{
    const s = game("own-spirit")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    putOnField(s, "p1", VANILLA, 1)
    resolveAction(s, "p2", null, { type: "destroy", count: 1, filter: { kinds: ["spirit"], excludeSelf: true } })
    assert(instanceSymbolCount(godzilla) === 1, "自分のスピリットが離れても追加しない")
}

console.log("=== 6. Q18281（破壊）：残るを先に解決すれば追加なし、ゴジラを先に解決すれば追加してから残る ===")
for (const stayFirst of [true, false]) {
    const s = game(`q18281-destroy-${stayFirst}`, true)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const shast = putOnField(s, "p2", SHAST, 3) // Lv2
    resolveAction(s, "p1", godzilla, { type: "destroy", count: 1, filter: { kinds: ["spirit"] } })
    // 順番選択（ターンプレイヤー p1）：残る項目かゴジラの項目かを先に選ぶ
    answer(s, stayFirst ? "残る" : "ゴジラ")
    assert(s.players.p2.field.spirits.includes(shast), `前提：シャストラは残った（stayFirst=${stayFirst}）`)
    assert(instanceSymbolCount(godzilla) === (stayFirst ? 1 : 2), stayFirst ? "残るを先に解決したら追加されない" : "ゴジラを先に解決したら追加されてから残る")
}

console.log("=== 7. 指定アタック：疲労したアルティメットを指定でき、コア+1・回復（Q18279） ===")
{
    const s = game("direct-attack", true)
    const godzilla = putOnField(s, "p1", GODZILLA, 1) // Lv1
    const ult = putOnField(s, "p2", ULTIMATE, 1)
    ult.isRested = true
    handleAction(s, "p1", { type: "attack", instanceId: godzilla.instanceId })
    answer(s, "ブレイドパンサー")
    assert(godzilla.cores === 2, "指定したのでボイドからコア1個置かれた")
    assert(godzilla.isRested === false, "指定したので回復した")
}

console.log("=== 8. トラッシュから召喚：相手のアタックでライフが減ると2コスト支払って召喚できる ===")
{
    const s = game("trash-summon-attack", true)
    s.turnPlayer = "p2"
    const attacker = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [GODZILLA]
    s.players.p1.reserve = 10
    const lifeBefore = s.players.p1.life
    handleAction(s, "p2", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p1", { type: "pass" }) // フラッシュ
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "takeLife" }) // ブロックしない
    // ライフ減少後の列：召喚するか聞かれる
    answer(s, "召喚する")
    assert(s.players.p1.life === lifeBefore - 1, "前提：ライフが1減った")
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GODZILLA), "トラッシュから召喚された")
    assert(!s.players.p1.trashCards.includes(GODZILLA), "トラッシュから無くなった")
}
{
    // 相手の効果でライフが減っても召喚できる（非対話は自動で召喚）
    const s = game("trash-summon-effect")
    const src = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.trashCards = [GODZILLA]
    resolveAction(s, "p2", src, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p1.field.spirits.some((x) => x.cardId === GODZILLA), "相手の効果のライフ減少でもトラッシュから召喚")
}
{
    // 手札にあるときは召喚できない
    const s = game("hand-no-summon")
    const src = putOnField(s, "p2", VANILLA, 1)
    s.players.p1.hand = [GODZILLA]
    resolveAction(s, "p2", src, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === GODZILLA) && s.players.p1.hand.includes(GODZILLA), "手札にあるときは召喚できない")
}
{
    // 自分の効果でライフが減っても召喚できない
    const s = game("own-effect-no-summon")
    const src = putOnField(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = [GODZILLA]
    const lifeBefore = s.players.p1.life
    resolveAction(s, "p1", src, { type: "placeCores", from: "life", to: "reserve", count: 1 } as never)
    assert(s.players.p1.life === lifeBefore - 1, "前提：自分の効果でライフが減った")
    assert(!s.players.p1.field.spirits.some((x) => x.cardId === GODZILLA), "自分の効果のライフ減少では召喚できない")
}

console.log("=== 9. Q18281（戻し・任意）：残るを先に解決すれば追加なし、ゴジラを先に解決すれば追加してから残る ===")
for (const stayFirst of [true, false]) {
    const s = game(`q18281-bounce-fox-${stayFirst}`, true)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const fox = putOnField(s, "p2", FOX, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    answer(s, stayFirst ? "残る" : "ゴジラ")
    assert(s.players.p2.field.spirits.includes(fox), `前提：フォックスは残った（stayFirst=${stayFirst}）`)
    assert(instanceSymbolCount(godzilla) === (stayFirst ? 1 : 2), stayFirst ? "残るを先に解決したら追加されない" : "ゴジラを先に解決したら追加されてから残る")
}

console.log("=== 10. Q18281（戻し・非任意）：順番だけ選べて、残ること自体は断れない ===")
for (const stayFirst of [true, false]) {
    const s = game(`q18281-bounce-wall-${stayFirst}`, true)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const wall = putOnField(s, "p2", WALL, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    answer(s, stayFirst ? "残る" : "ゴジラ")
    assert(s.players.p2.field.spirits.includes(wall), `前提：サッタルは残った（stayFirst=${stayFirst}）`)
    assert(wall.isRested === true, "疲労状態で残った")
    assert(instanceSymbolCount(godzilla) === (stayFirst ? 1 : 2), stayFirst ? "残るを先に解決したら追加されない" : "ゴジラを先に解決したら追加されてから残る")
}
{
    // 対話なし：今までどおり残るが先に解決し、追加されない
    const s = game("bounce-wall-noninteractive")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const wall = putOnField(s, "p2", WALL, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.includes(wall) && wall.isRested === true, "対話なしでも疲労して残る")
    assert(instanceSymbolCount(godzilla) === 1, "対話なしでは残るが先で追加されない")
}
{
    // 対話なし・任意：自動で残り、追加されない
    const s = game("bounce-fox-noninteractive")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const fox = putOnField(s, "p2", FOX, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.players.p2.field.spirits.includes(fox), "対話なしでも残る")
    assert(instanceSymbolCount(godzilla) === 1, "対話なしでは追加されない")
}

console.log("=== 11. 残る確認の途中で支払い選択が挟まる（手札破棄） ===")
for (const stayFirst of [true, false]) {
    const s = game(`bounce-kuga-pay-${stayFirst}`, true)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const kuga = putOnField(s, "p2", KUGA, 1)
    s.players.p2.hand = [VANILLA, VANILLA]
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    answer(s, stayFirst ? "残る" : "ゴジラ")
    assert(s.players.p2.field.spirits.includes(kuga), `前提：クウガは残った（stayFirst=${stayFirst}）`)
    assert(s.players.p2.hand.length === 1 && s.players.p2.trashCards.includes(VANILLA), "手札1枚を破棄して支払った")
    assert(instanceSymbolCount(godzilla) === (stayFirst ? 1 : 2), stayFirst ? "残るを先に解決したら追加されない" : "ゴジラを先に解決したら追加されてから残る")
}

console.log("=== 12. 同時戻しで先頭が残っても、次の主体で1回追加する ===")
{
    const s = game("bounce-fox-vanilla", true)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const fox = putOnField(s, "p2", FOX, 1)
    const vanilla = putOnField(s, "p2", VANILLA, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 2, filter: { kinds: ["spirit"] } })
    answer(s, "残る")
    assert(s.players.p2.field.spirits.includes(fox), "前提：フォックスは残った")
    assert(!s.players.p2.field.spirits.includes(vanilla), "前提：バニラは手札に戻った")
    assert(instanceSymbolCount(godzilla) === 2, "残らなかった主体で1回だけ追加")
}

console.log("=== 13. 集まらないときは今までの流れ（ゴジラLv1：順番を聞かず残る） ===")
{
    const s = game("bounce-wall-lv1", true)
    const godzilla = putOnField(s, "p1", GODZILLA, 1) // Lv1：e3 は発揮しない
    const wall = putOnField(s, "p2", WALL, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.pendingChoice === null, "順番選択は出ない")
    assert(s.players.p2.field.spirits.includes(wall) && wall.isRested === true, "非任意の残るがそのまま適用された")
    assert(instanceSymbolCount(godzilla) === 1, "追加されない")
}
{
    const s = game("bounce-fox-lv1", true)
    const godzilla = putOnField(s, "p1", GODZILLA, 1)
    const fox = putOnField(s, "p2", FOX, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    answer(s, "フィールドに残る")
    assert(s.players.p2.field.spirits.includes(fox), "任意の残る確認がそのまま出て残った")
    assert(instanceSymbolCount(godzilla) === 1, "追加されない")
}

console.log("=== 14. AIが順番選択で止まらない ===")
{
    const s = game("bounce-ai-order", true)
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const fox = putOnField(s, "p2", FOX, 1)
    resolveAction(s, "p1", godzilla, { type: "return", to: "hand", count: 1, filter: { kinds: ["spirit"] } })
    assert(s.pendingChoice?.pid === "p1", "前提：順番選択はターンプレイヤー（AI）に出ている")
    const acted = pumpAiSync(s, "p1", 20)
    assert(acted > 0, "AIが手を打った")
    // 残る確認が p2 に残っていれば答える
    answer(s, "フィールドに残る")
    assert(s.pendingChoice === null, "選択待ちが残っていない")
    assert(s.players.p2.field.spirits.includes(fox) || s.players.p2.hand.includes(FOX), "フォックスは残るか手札に戻った")
}

console.log("=== 15. コスト支払いの消滅でも追加する（Q20426） ===")
{
    const s = game("cost-pay-vanish")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const attacker = putOnField(s, "p1", VANILLA, 1)
    const payer = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.hand = ["SD33-013"] // エンペラーフレイム（赤・マジック・コスト4・フラッシュ）
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", paySources: [{ instanceId: payer.instanceId, count: 1 }] })
    assert(err === null, `前提：自分のスピリットから支払ってマジックを使えた（${err}）`)
    assert(!s.players.p2.field.spirits.includes(payer), "前提：支払ったスピリットは消滅した")
    assert(instanceSymbolCount(godzilla) === 2, "コスト支払いの消滅でも赤シンボル追加")
}
{
    // 同時に2体がコスト支払いで消滅しても1回だけ
    const s = game("cost-pay-vanish-two")
    const godzilla = putOnField(s, "p1", GODZILLA, 2)
    const attacker = putOnField(s, "p1", VANILLA, 1)
    const payer1 = putOnField(s, "p2", VANILLA, 1)
    const payer2 = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.hand = ["SD33-013"]
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    const err = handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", paySources: [{ instanceId: payer1.instanceId, count: 1 }, { instanceId: payer2.instanceId, count: 1 }] })
    assert(err === null, `前提：2体から支払えた（${err}）`)
    assert(!s.players.p2.field.spirits.includes(payer1) && !s.players.p2.field.spirits.includes(payer2), "前提：2体とも消滅した")
    assert(instanceSymbolCount(godzilla) === 2, "同時消滅では1回だけ追加")
}
{
    const s = game("cost-pay-vanish-lv1")
    const godzilla = putOnField(s, "p1", GODZILLA, 1) // Lv1
    const attacker = putOnField(s, "p1", VANILLA, 1)
    const payer = putOnField(s, "p2", VANILLA, 1)
    s.players.p2.hand = ["SD33-013"]
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "castMagic", handIndex: 0, timing: "flash", paySources: [{ instanceId: payer.instanceId, count: 1 }] })
    assert(!s.players.p2.field.spirits.includes(payer), "前提：支払ったスピリットは消滅した")
    assert(instanceSymbolCount(godzilla) === 1, "Lv1では追加しない")
}

console.log("すべてのチェックに合格しました 🎉（part2368）")
