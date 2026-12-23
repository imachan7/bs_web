// smoke パート1857（BS40 u12a：F24 destroy.budget.by:"bpIgnoringBraves"・BS40-006/023/024/025/094/RV012）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { CARD_DB } from "../../server/src/logic/GameState"
import type { CardData } from "../../server/src/type"
import { instColors } from "../../shared/rules"
import { cantActByTimed } from "../../shared/rules/constraints"
import { deckCopyLimit } from "../../shared/deckLimit"

const C006 = "BS40-006" // 勇輝竜エラス・モーディアス（赤・コスト5・BP4000/7000）
const C023 = "BS40-023" // コツノアントマン（緑・コスト1・BP1000/2000）
const C024 = "BS40-024" // マスクドフウキン（緑・コスト2・BP2000/3000）
const C025 = "BS40-025" // 勇輝コブノハシ（緑・コスト3・BP3000/5000）
const C094 = "BS40-094" // ブレイクチェーン（青・マジック・コスト4）
const RV012 = "BS40-RV012" // 英雄巨人タイタス（青・コスト8・BP8000/12000）

const VANILLA_1 = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const SPIRIT_5 = "BS01-018" // リザードマン（赤・コスト5・Lv2コア2でBP6000）
const BRAVE_5 = "BS10-063" // 飛槍獣バリ・スター（赤・コスト5・合体条件コスト5以上・合体BP+4000）
const KISEKI_ID = "ZTEST1857-KISEKI"

function registerKiseki(): void {
    const c: CardData = {
        cardId: KISEKI_ID,
        name: "輝石十二晶テスト",
        type: "spirit",
        colors: ["red"],
        cost: 1,
        reduction: [],
        family: ["輝石"],
        levels: [{ level: 1, cores: 1, bp: 2000 }],
        symbol: ["red"],
        flash: false,
        rarity: "C",
        limited: false,
        effect: "",
        effects: [],
    }
    CARD_DB.set(KISEKI_ID, c)
}

registerKiseki()

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(C006).name === "勇輝竜エラス・モーディアス" && getCard(C006).type === "spirit", "BS40-006")
    assert(getCard(C023).name === "コツノアントマン" && getCard(C023).type === "spirit", "BS40-023")
    assert(getCard(C024).name === "マスクドフウキン" && getCard(C024).type === "spirit", "BS40-024")
    assert(getCard(C025).name === "勇輝コブノハシ" && getCard(C025).type === "spirit", "BS40-025")
    assert(getCard(C094).name === "ブレイクチェーン" && getCard(C094).type === "magic", "BS40-094")
    assert(getCard(RV012).name === "英雄巨人タイタス" && getCard(RV012).type === "spirit", "BS40-RV012")
    assert(getCard(SPIRIT_5).name === "リザードマン" && getCard(SPIRIT_5).cost === 5, "BS01-018")
    assert(getCard(BRAVE_5).name === "飛槍獣バリ・スター" && getCard(BRAVE_5).type === "brave", "BS10-063")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "blue" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA_1)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA_1)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function combineBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string): ReturnType<typeof createInstance> {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.combinedBraves.push(br)
    host.braveRefs = [...(host.braveRefs ?? []), { slot: "single", instanceId: br.instanceId }]
    refreshLevelAsOverrides(s)
    return br
}

console.log("=== 1. F24・BS40-006-e1: ブレイヴのBP+を無視してBP合計8000まで破壊＋1枚ドロー（自動） ===")
{
    const s = game("006-e1-auto")
    const host = put(s, "p2", SPIRIT_5, 2) // Lv2 BP6000
    combineBrave(s, "p2", host, BRAVE_5) // 合体BP+4000 → 実効BP10000
    assert(effectiveBp(s, "p2", host) === 10000, `合体後の実効BPは10000（実際:${effectiveBp(s, "p2", host)}）`)
    s.players.p1.hand = [C006]
    const handBefore = s.players.p1.hand.length
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS40-006召喚: ${err}`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === host.instanceId), "ブレイヴBP+を除くとBP6000<=8000なので破壊される")
    assert(s.players.p1.hand.length === handBefore - 1 + 1, "破壊した1体につき1枚ドローする")
}

console.log("=== 2. F24・BS40-006-e1: ブレイヴ以外のBP+で8000を超えると破壊できない（動かない場面） ===")
{
    const s = game("006-e1-nonbrave-bp")
    const host = put(s, "p2", SPIRIT_5, 2) // Lv2 BP6000
    resolveAction(s, "p2", null, { type: "timedEffect", duration: "turn", side: "own", count: 1, content: [{ type: "bp", amount: 3000 }] }, host.instanceId) // ブレイヴ以外のBP+ → 9000 > 8000
    assert(effectiveBp(s, "p2", host) === 9000, `ブレイヴ以外のBP+で実効BP9000（実際:${effectiveBp(s, "p2", host)}）`)
    s.players.p1.hand = [C006]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS40-006召喚: ${err}`)
    assert(s.players.p2.field.spirits.some((x) => x.instanceId === host.instanceId), "ブレイヴ以外のBP+は無視しないのでBP9000は破壊されない")
    assert(s.players.p1.hand.length === 0, "破壊できなかったのでドローもしない")
}

console.log("=== 3. F24・BS40-006-e1: 対話ありでブレイヴ合体スピリットを候補から選んで破壊＋ドロー ===")
{
    const s = game("006-e1-interactive", true)
    const host = put(s, "p2", SPIRIT_5, 2) // Lv2 BP6000
    combineBrave(s, "p2", host, BRAVE_5) // 合体BP+4000 → 実効BP10000
    s.players.p1.hand = [C006]
    let err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS40-006召喚開始: ${err}`)
    assert(s.pendingChoice?.kind === "target", `対象選択が出る（実際:${s.pendingChoice?.kind}）`)
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.candidates.includes(host.instanceId), "合体スピリットが候補に含まれる")
    err = handleAction(s, "p1", { type: "resolveChoice", instanceId: host.instanceId })
    assert(err === null, `対象をトグル選択: ${err}`)
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.counter?.current === 6000, "予算カウンタはブレイヴBP+を除いた6000を数える")
    err = handleAction(s, "p1", { type: "resolveChoice" })
    assert(err === null, `これで破壊する: ${err}`)
    assert(!s.players.p2.field.spirits.some((x) => x.instanceId === host.instanceId), "選んだ合体スピリットが破壊される")
    assert(s.players.p1.hand.length === 1, "破壊した1体につき1枚ドローする")
}

console.log("=== 4. BS40-006-e2: Lv2『自分のアタックステップ』輝石十二晶がいる間BP+10000 ===")
{
    const s = game("006-e2-aura")
    const sp = put(s, "p1", C006, 2) // Lv2 BP7000
    const kiseki = put(s, "p1", KISEKI_ID, 1)
    assert(effectiveBp(s, "p1", sp) === 7000, "メインステップではBP+10000されない")
    handleAction(s, "p1", { type: "nextPhase" })
    assert(s.phase === "attack", "アタックステップへ")
    assert(effectiveBp(s, "p1", sp) === 17000, `自分のアタックステップ＋輝石十二晶ありでBP17000（実際:${effectiveBp(s, "p1", sp)}）`)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== kiseki.instanceId)
    assert(effectiveBp(s, "p1", sp) === 7000, "輝石十二晶がいなくなるとBP7000に戻る")
}

console.log("=== 5. BS40-023 コツノアントマン: e1デッキ枚数無制限・e2召喚時・e3破壊時・e4 Lv2赤としても扱う ===")
{
    assert(deckCopyLimit(getCard(C023)) === Infinity, "e1: 何枚でもデッキに入れられる")
    const s = game("023-all")
    s.players.p1.hand = [C023, C023]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `コツノアントマン召喚: ${err}`)
    assert(s.players.p1.field.spirits.filter((x) => x.cardId === C023).length === 2, "e2: 召喚時効果で手札のコツノアントマンを無償召喚する")
    const first = s.players.p1.field.spirits[0]!
    assert(instColors(first).includes("green") && !instColors(first).includes("red"), "Lv1は緑のみ")
    first.cores = 3
    refreshLevelAsOverrides(s)
    assert(instColors(first).includes("green") && instColors(first).includes("red"), "e4: Lv2は緑かつ赤としても扱う")
    s.players.p1.hand = [C023]
    destroySpirit(s, "p1", first.instanceId, "destroy")
    assert(s.players.p1.hand.length === 0 && s.players.p1.field.spirits.filter((x) => x.cardId === C023).length === 2, "e3: 破壊時効果で手札のコツノアントマンを無償召喚する")
}

console.log("=== 6. BS40-024 マスクドフウキン: e1神速・e2 Lv2破壊時に相手1体疲労で手札に戻る ===")
{
    const s = game("024-all")
    const oppSp = put(s, "p2", VANILLA_1, 1)
    s.players.p1.hand = [C024]
    handleAction(s, "p1", { type: "nextPhase" }) // attack step
    const attacker = put(s, "p1", VANILLA_1, 1)
    handleAction(s, "p1", { type: "attack", instanceId: attacker.instanceId })
    handleAction(s, "p2", { type: "pass" })
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" } })
    assert(err === null, `e1: 神速召喚: ${err}`)
    const fukin = s.players.p1.field.spirits.find((x) => x.cardId === C024)!
    assert(fukin !== undefined, "マスクドフウキンが場に出た")
    fukin.cores = 3 // Lv2
    refreshLevelAsOverrides(s)
    destroySpirit(s, "p1", fukin.instanceId, "destroy")
    assert(oppSp.isRested === true, "e2: 相手のスピリット1体を疲労させる")
    assert(s.players.p1.hand.includes(C024), "e2: マスクドフウキンが手札に戻る")
}

console.log("=== 7. BS40-025 勇輝コブノハシ: e1召喚時ボイド+1・e2相手による破壊/消滅で輝石十二晶ありなら手札に戻る ===")
{
    const s = game("025-all")
    put(s, "p1", KISEKI_ID, 1)
    s.players.p1.hand = [C025]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(err === null, `BS40-025召喚: ${err}`)
    const kobu = s.players.p1.field.spirits.find((x) => x.cardId === C025)!
    assert(kobu.cores === 2, `e1: 召喚時にボイドからコア1個が置かれて2個になる（実際:${kobu.cores}）`)
    // 相手による破壊で手札に戻る
    resolveAction(s, "p2", null, { type: "destroy", count: 1 }, kobu.instanceId, ["red"], "magic")
    assert(s.players.p1.hand.includes(C025), "e2: 相手による破壊で手札に戻る")
    // 相手による消滅でも手札に戻る
    const kobu2 = put(s, "p1", C025, 1)
    s.players.p1.hand = []
    resolveAction(s, "p2", null, { type: "removeCores", side: "opponent", from: ["spirit"], to: "reserve", targets: 1, count: 1 }, kobu2.instanceId, ["purple"], "magic")
    assert(s.players.p1.hand.includes(C025), "e2: 相手による消滅でも手札に戻る")
}

console.log("=== 8. BS40-094 ブレイクチェーン: e1バースト（コスト4以下アタック不可＋thenPay）・e2フラッシュ（ブレイヴのコスト無視でコスト4以下破壊） ===")
{
    const s = game("094-all")
    const atk1 = put(s, "p1", VANILLA_1, 1) // コスト1
    const otherLow = put(s, "p1", VANILLA_1, 1) // コスト1
    const highSp = put(s, "p1", SPIRIT_5, 1) // コスト5
    placeBurst(s, "p2", C094)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk1.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    takeLifeAndResolve(s, "p2")
    assert(s.players.p2.burst === null, "e1: ライフ減少後にブレイクチェーンのバーストが発動する")
    assert(cantActByTimed(s, otherLow, "attack"), "e1: コスト4以下の相手スピリットはアタックできない")
    assert(!cantActByTimed(s, highSp, "attack"), "コスト5以上の相手スピリットはアタックできる")

    // e2単独確認: コスト4のスピリット＋ブレイヴ（合計コスト7）をブレイヴのコスト無視で破壊できる
    const s2 = game("094-e2-flash")
    const host4 = put(s2, "p2", "BS01-015", 1) // スピノアックス（コスト4・バニラ）
    combineBrave(s2, "p2", host4, "BS10-061") // 剣鎧竜バスター・ドラゴン（コスト3）→ 合計コスト7
    s2.players.p1.hand = [C094]
    handleAction(s2, "p1", { type: "nextPhase" })
    const myAtk = put(s2, "p1", VANILLA_1, 1)
    handleAction(s2, "p1", { type: "attack", instanceId: myAtk.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    const err = handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `e2: フラッシュ使用: ${err}`)
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === host4.instanceId), `e2: ブレイヴのコストを無視してコスト4の合体スピリットを破壊する（log:${s2.log.slice(-3).join(" / ")}）`)
}

console.log("=== 9. BS40-RV012 英雄巨人タイタス: e1バースト（コスト8以上アタックで10枚破棄／未満は0枚）・e2 Lv2アタック時破壊＋コスト分破棄 ===")
{
    // コスト8のアタックでバースト発動→無償召喚＋相手デッキ10枚破棄
    const s = game("rv012-e1-cost8")
    const atk8 = put(s, "p1", RV012, 1) // コスト8
    placeBurst(s, "p2", RV012)
    const deckBefore = s.players.p1.deck.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk8.instanceId })
    assert(s.players.p2.field.spirits.some((x) => x.cardId === RV012), "e1: バースト発動で英雄巨人タイタスを無償召喚する")
    assert(s.players.p1.deck.length === deckBefore - 10, `e1: コスト8以上のアタック後なので相手デッキを10枚破棄する（残り:${s.players.p1.deck.length}）`)

    // コスト1のアタックでバースト発動→無償召喚のみ（破棄0枚）
    const sLow = game("rv012-e1-cost1")
    const atk1 = put(sLow, "p1", VANILLA_1, 1) // コスト1
    placeBurst(sLow, "p2", RV012)
    const deckBeforeLow = sLow.players.p1.deck.length
    handleAction(sLow, "p1", { type: "nextPhase" })
    handleAction(sLow, "p1", { type: "attack", instanceId: atk1.instanceId })
    assert(sLow.players.p2.field.spirits.some((x) => x.cardId === RV012), "e1: コスト7以下のアタックでも無償召喚はする")
    assert(sLow.players.p1.deck.length === deckBeforeLow, "e1: コスト8未満なのでデッキ破棄は起きない")

    // e2: Lv2アタック時、コスト5の相手スピリットを破壊し5枚破棄
    const s2 = game("rv012-e2")
    const titus = put(s2, "p1", RV012, 4) // Lv2
    const opp5 = put(s2, "p2", SPIRIT_5, 1) // コスト5
    const oppDeckBefore = s2.players.p2.deck.length
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: titus.instanceId })
    assert(!s2.players.p2.field.spirits.some((x) => x.instanceId === opp5.instanceId), "e2: コスト7以下の相手スピリットを破壊する")
    assert(s2.players.p2.deck.length === oppDeckBefore - 5, `e2: 破壊したコスト5のスピリットぶん5枚破棄する（残り:${s2.players.p2.deck.length}）`)
}

console.log("すべてのチェックに合格しました 🎉（part1857）")
