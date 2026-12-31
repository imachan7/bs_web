// smoke パート2365（SJ19-01 真・十二神皇エグゼ・ゲイル・シード／SJ19-04 転聖剣キャバルシフトオーダー。#2601 u04）
// SJ19-01：封印した同じアタックで【真・走破】指定アタックでき、ブロックされたバトル終了時にだけ
//   シンボル数ぶん相手ライフのコアがトラッシュへ（Q18790〜Q18792）。【真・飛翔】は払えば回復・払わなければ回復しない（Q18794）。
// SJ19-04：合体元自身がちょうど1色の枝だけ発揮（F3435-28。緑ブレイヴ合体中でも赤枝 Q21836、
//   合体元自身が2色なら不発 Q21837）。黄枝はコスト5以下のマジックだけ無償（F3435-29・Q21835）。
import {
    assert,
    createGame,
    effectiveCost,
    getCard,
    handleAction,
    putOnField,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { CardInstance, GameState, PlayerId } from "./helpers"

const GEIL = "SJ19-01" // 真・十二神皇エグゼ・ゲイル・シード（赤・緑／コスト8／シンボル赤・緑）
const SWORD = "SJ19-04" // 転聖剣キャバルシフトオーダー（ブレイヴ・6色／コスト4／合体条件コスト5以上）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_HOST = "BS10-007" // デュアルド（赤1色・コスト5・効果なし）
const PURPLE_HOST = "BS32-015" // 式鬼神ガラン（紫1色・コスト5・効果なし）
const GREEN_HOST = "BS10-028" // マタンゴル（緑1色・コスト5・効果なし）
const WHITE_HOST = "BS31-046" // モロクリザード（白1色・コスト6・効果なし）
const YELLOW_HOST = "BS10-048" // 天使パワー（黄1色・コスト5・効果なし）
const BLUE_HOST = "BS04-072" // ラビラビ（青1色・コスト5・効果なし）
const GREEN_BRAVE = "BS31-077" // ハグルガマ（緑ブレイヴ・合体条件コスト3以上）
const RED_TWO_BRAVES = "BS13-X01" // 光龍騎神サジット・アポロドラゴン（赤1色・コスト8・ブレイヴ2つまで合体できる）
const WHITE_PURPLE = "BSC20-013" // 機巧獣ヨロイファント（白・コスト5・「色とシンボルは紫としても扱う」）
const MAGIC5 = "BS01-128" // カオスドロー（コスト5・フラッシュ：スピリット1体をBP+3000）
const MAGIC6 = "BS01-122" // フレイムテンペスト（コスト6・フラッシュ：BP3000以下すべて破壊）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GEIL).name === "真・十二神皇エグゼ・ゲイル・シード" && getCard(GEIL).colors.join() === "red,green", "GEILは赤・緑")
    assert(getCard(SWORD).name === "転聖剣キャバルシフトオーダー" && getCard(SWORD).type === "brave" && getCard(SWORD).colors.length === 6, "SWORDは6色ブレイヴ")
    for (const [id, color] of [[RED_HOST, "red"], [PURPLE_HOST, "purple"], [GREEN_HOST, "green"], [WHITE_HOST, "white"], [YELLOW_HOST, "yellow"], [BLUE_HOST, "blue"]] as const) {
        assert(getCard(id).colors.join() === color && getCard(id).cost >= 5 && getCard(id).effects.length === 0, `${id}は${color}1色・コスト5以上・効果なし`)
    }
    assert(getCard(GREEN_BRAVE).type === "brave" && getCard(GREEN_BRAVE).colors.join() === "green", "GREEN_BRAVEは緑1色ブレイヴ")
    assert(getCard(RED_TWO_BRAVES).colors.join() === "red" && getCard(RED_TWO_BRAVES).cost >= 5, "RED_TWO_BRAVESは赤1色・コスト5以上")
    assert(getCard(WHITE_PURPLE).colors.join() === "white" && getCard(WHITE_PURPLE).cost >= 5, "WHITE_PURPLEは印刷色白・コスト5以上")
    assert(getCard(MAGIC5).type === "magic" && getCard(MAGIC5).cost === 5, "MAGIC5はコスト5マジック")
    assert(getCard(MAGIC6).type === "magic" && getCard(MAGIC6).cost === 6, "MAGIC6はコスト6マジック")
}

function game(seed: string): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
    s.interactiveTargets = true
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.life = 5
    s.players.p2.life = 5
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

// pendingChoice に答え続ける。decide が false を返したら止める（呼び出し側で状態を見る）
function answerChoices(s: GameState, decide: (prompt: string, options: string[] | undefined, candidates: string[]) => { option?: string; instanceId?: string } | null): void {
    for (let i = 0; i < 20; i++) {
        const p = s.pendingChoice
        if (!p) return
        const a = decide(p.prompt, p.options, p.candidates)
        if (a === null) return
        const err = handleAction(s, p.pid, a.option !== undefined || a.instanceId !== undefined ? { type: "resolveChoice", ...a } : { type: "resolveChoice" })
        assert(err === null, `選択に答えられる（${p.prompt}：${err ?? "成立"}）`)
    }
    assert(false, "選択が20回で終わらない")
}

function closeFlash(s: GameState, decide: Parameters<typeof answerChoices>[1]): void {
    for (let i = 0; i < 20 && s.isFlashTiming; i++) {
        const err = handleAction(s, s.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュをパスできる（${err ?? "成立"}）`)
        answerChoices(s, decide)
    }
    answerChoices(s, decide)
}

// SJ19-01 のアタック。seal＝封印するか、souha＝【真・走破】を発動するか、hishou＝【真・飛翔】を払うか
function geilAttack(seed: string, cores: number, seal: boolean, souha: boolean, hishou: boolean): { s: GameState; me: CardInstance; opp: CardInstance } {
    const s = game(seed)
    const me = putOnField(s, "p1", GEIL, cores)
    s.players.p1.soulCore = { zone: "instance", instanceId: me.instanceId }
    const opp = putOnField(s, "p2", VANILLA, 1)
    opp.isRested = true // 疲労状態でも指定アタックできることの確認を兼ねる
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, `${seed}: アタックステップへ`)
    assert(handleAction(s, "p1", { type: "attack", instanceId: me.instanceId }) === null, `${seed}: アタックできる`)
    const decide: Parameters<typeof answerChoices>[1] = (prompt, options, candidates) => {
        if (prompt.includes("[ソウルコア]を自分のライフに置きますか")) return { option: seal ? options![0]! : options![options!.length - 1]! }
        if (prompt.includes("指定してアタック")) return { instanceId: opp.instanceId }
        if (prompt.includes("コアを取り除く場所")) return { instanceId: "__reserve__p1" }
        if (options?.includes("発動する")) {
            // アタック時（真・走破）とバトル終了時（真・飛翔）の確認は、ブロック成立前後で見分ける
            const activate = s.battle?.blockerInstanceId == null && !s.isFlashTiming ? souha : s.battle?.blockerInstanceId == null ? souha : hishou
            return activate ? { option: "発動する" } : {}
        }
        return options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! }
    }
    answerChoices(s, decide)
    return { s, me, opp }
}

console.log("=== 1. SJ19-01 封印した同じアタックで【真・走破】指定アタック→ブロックされたバトル終了時にライフ2個がトラッシュへ ===")
{
    const { s, me, opp } = geilAttack("geil-souha", 4, true, true, false)
    assert(s.players.p1.soulCore?.zone === "life", "1: 封印した")
    assert(s.battle?.blockerInstanceId === opp.instanceId, "1: 疲労状態の相手を指定して強制ブロック成立")
    closeFlash(s, (prompt, options, candidates) => options?.includes("発動する") ? {} : options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(s.battle === null, "1: バトル終了")
    assert(s.players.p2.life === 3, `1: シンボル2つぶん相手ライフ5→3（実際=${s.players.p2.life}）`)
    assert(s.players.p2.trashCores === 2, `1: ライフのコアは相手のトラッシュへ2個（実際=${s.players.p2.trashCores}）`)
    assert(me.isRested, "1: 【真・飛翔】を払わなければ回復しない")
}

console.log("=== 2. SJ19-01 指定しなければブロックされてもライフは減らない（Q18792） ===")
{
    const { s, opp } = geilAttack("geil-no-souha", 4, true, false, false)
    assert(s.battle?.blockerInstanceId == null, "2: 指定していないのでブロック未成立")
    closeFlash(s, () => ({}))
    assert(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId }) !== null, "2: 疲労状態では通常ブロックできない")
    opp.isRested = false
    assert(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId }) === null, "2: 通常ブロックする")
    closeFlash(s, (prompt, options, candidates) => options?.includes("発動する") ? {} : options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(s.battle === null, "2: バトル終了")
    assert(s.players.p2.life === 5 && s.players.p2.trashCores === 0, `2: 指定アタックしていないのでライフは減らない（実際 life=${s.players.p2.life} trash=${s.players.p2.trashCores}）`)
}

console.log("=== 3. SJ19-01 封印しなければ【真・走破】【真・飛翔】は出ない ===")
{
    const { s, me } = geilAttack("geil-no-seal", 4, false, true, true)
    assert(s.players.p1.soulCore?.zone === "instance", "3: 封印していない")
    assert(s.battle?.blockerInstanceId == null, "3: 指定アタックになっていない")
    closeFlash(s, () => ({}))
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "3: ライフで受ける")
    assert(s.battle === null, "3: バトル終了")
    assert(s.players.p2.life === 3 && s.players.p2.trashCores === 0, "3: 通常のアタックでシンボル2つぶんライフ減少（トラッシュ行きではない）")
    assert(me.isRested, "3: 封印していないので【真・飛翔】で回復しない")
}

console.log("=== 4. SJ19-01 【真・飛翔】はバトル終了時に1コスト払えば回復する（Lv2以上） ===")
{
    const { s, me } = geilAttack("geil-hishou", 4, true, true, true)
    const reserveBefore = s.players.p1.reserve
    closeFlash(s, (prompt, options, candidates) => {
        if (prompt.includes("コアを取り除く場所")) return { instanceId: "__reserve__p1" }
        return options?.includes("発動する") ? { option: "発動する" } : options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! }
    })
    assert(s.battle === null, "4: バトル終了")
    assert(!me.isRested, "4: 1コスト払って回復した")
    assert(s.players.p1.reserve === reserveBefore - 1, `4: リザーブから1コスト支払った（実際=${s.players.p1.reserve}）`)
}

console.log("=== 5. SJ19-01 Lv1では【真・飛翔】は出ない ===")
{
    // コア2個でアタックし封印すると1個＝Lv1。バトル終了時に回復の確認が出ない
    const { s, me } = geilAttack("geil-lv1", 2, true, true, true)
    closeFlash(s, (prompt, options, candidates) => options?.includes("発動する") ? { option: "発動する" } : options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(s.battle === null, "5: バトル終了")
    assert(me.isRested, "5: Lv1では【真・飛翔】が出ず回復しない")
    assert(s.players.p2.life === 3, "5: Lv1でも【真・走破】のライフ減少は出る")
}

console.log("=== 6. SJ19-04 赤枝：緑ブレイヴも合体していても赤1色の枝が出る（Q21836） ===")
{
    const s = game("sword-red")
    const host = putOnField(s, "p1", RED_TWO_BRAVES, 3)
    const braves = [SWORD, GREEN_BRAVE].map((id) => putOnField(s, "p1", id, 1))
    for (const brave of braves) {
        s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brave.instanceId)
        s.players.p1.field.combinedBraves.push(brave)
    }
    host.braveRefs = braves.map((b) => ({ slot: "single" as const, instanceId: b.instanceId }))
    const opp = putOnField(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "6: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "6: アタックできる")
    answerChoices(s, (prompt, options, candidates) => options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    closeFlash(s, () => ({}))
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId }) === null, "6: ブロックする")
    closeFlash(s, () => ({}))
    assert(s.battle === null, "6: バトル終了")
    assert(s.players.p2.life === 4, `6: ブロックされたバトル終了時に相手ライフ5→4（実際=${s.players.p2.life}）`)
    assert(s.players.p2.reserve === reserveBefore + 2, "6: ライフのコア1個と破壊されたブロッカーのコア1個が相手のリザーブへ")
}

console.log("=== 7. SJ19-04 合体元自身が2色ならどの枝も出ない（Q21837） ===")
{
    const s = game("sword-two-colors")
    const host = putOnField(s, "p1", WHITE_PURPLE, 1) // 白＋紫としても扱う（Lv1）
    const brave = putOnField(s, "p1", SWORD, 1)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brave.instanceId)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    const opp = putOnField(s, "p2", VANILLA, 3)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "7: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "7: アタックできる")
    answerChoices(s, (prompt, options, candidates) => options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(opp.cores === 3 && s.players.p2.field.spirits.length === 1, "7: 紫枝・白枝は出ていない")
    closeFlash(s, () => ({}))
    assert(handleAction(s, "p2", { type: "block", instanceId: opp.instanceId }) === null, "7: ブロックする")
    closeFlash(s, () => ({}))
    assert(s.battle === null, "7: バトル終了")
    assert(s.players.p2.life === 5, `7: ライフも減らない（実際=${s.players.p2.life}）`)
}

console.log("=== 8. SJ19-04 紫枝：相手1体のコア2個を相手のリザーブへ ===")
{
    const s = game("sword-purple")
    const host = putOnField(s, "p1", PURPLE_HOST, 3)
    const brave = putOnField(s, "p1", SWORD, 1)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brave.instanceId)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    const opp = putOnField(s, "p2", VANILLA, 3)
    refreshLevelAsOverrides(s)
    const reserveBefore = s.players.p2.reserve
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "8: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "8: アタックできる")
    answerChoices(s, (prompt, options, candidates) => options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(opp.cores === 1, `8: 相手のコア3→1（実際=${opp.cores}）`)
    assert(s.players.p2.reserve === reserveBefore + 2, "8: コア2個は相手のリザーブへ")
}

console.log("=== 9. SJ19-04 緑枝：相手2体を疲労させる ===")
{
    const s = game("sword-green")
    const host = putOnField(s, "p1", GREEN_HOST, 3)
    const brave = putOnField(s, "p1", SWORD, 1)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brave.instanceId)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    const oppA = putOnField(s, "p2", VANILLA, 1)
    const oppB = putOnField(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "9: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "9: アタックできる")
    answerChoices(s, (prompt, options, candidates) => options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(oppA.isRested && oppB.isRested, "9: 相手2体とも疲労した")
}

console.log("=== 10. SJ19-04 白枝：相手1体を手札に戻す ===")
{
    const s = game("sword-white")
    const host = putOnField(s, "p1", WHITE_HOST, 3)
    const brave = putOnField(s, "p1", SWORD, 1)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brave.instanceId)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    putOnField(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    const handBefore = s.players.p2.hand.length
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "10: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "10: アタックできる")
    answerChoices(s, (prompt, options, candidates) => options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(s.players.p2.field.spirits.length === 0, "10: 相手スピリットが場から消えた")
    assert(s.players.p2.hand.length === handBefore + 1, "10: 相手の手札に戻った")
}

console.log("=== 11. SJ19-04 青枝：コスト6以下の相手1体を破壊する ===")
{
    const s = game("sword-blue")
    const host = putOnField(s, "p1", BLUE_HOST, 3)
    const brave = putOnField(s, "p1", SWORD, 1)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brave.instanceId)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    putOnField(s, "p2", VANILLA, 1)
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "11: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "11: アタックできる")
    answerChoices(s, (prompt, options, candidates) => options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(s.players.p2.field.spirits.length === 0, "11: コスト6以下の相手が破壊された")
    assert(s.players.p2.trashCards.includes(VANILLA), "11: 破壊されたカードはトラッシュへ")
}

console.log("=== 12. SJ19-04 黄枝：コスト5以下のマジックだけ無償でフラッシュ使用できる ===")
{
    const s = game("sword-yellow")
    const host = putOnField(s, "p1", YELLOW_HOST, 3)
    const brave = putOnField(s, "p1", SWORD, 1)
    s.players.p1.field.spirits = s.players.p1.field.spirits.filter((x) => x.instanceId !== brave.instanceId)
    s.players.p1.field.combinedBraves.push(brave)
    host.braveRefs = [{ slot: "single", instanceId: brave.instanceId }]
    s.players.p1.hand = [MAGIC5, MAGIC6]
    refreshLevelAsOverrides(s)
    assert(handleAction(s, "p1", { type: "nextPhase" }) === null, "12: アタックステップへ")
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "12: アタックできる")
    answerChoices(s, (prompt, options, candidates) => options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(effectiveCost(s, "p1", getCard(MAGIC5)) === 0, `12: コスト5マジックは無償（実際=${effectiveCost(s, "p1", getCard(MAGIC5))}）`)
    assert(effectiveCost(s, "p1", getCard(MAGIC6)) > 0, `12: コスト6マジックは無償にならない（実際=${effectiveCost(s, "p1", getCard(MAGIC6))}）`)
    if (s.priorityPlayer === "p2") assert(handleAction(s, "p2", { type: "pass" }) === null, "12: 相手がフラッシュをパス")
    const reserveBefore = s.players.p1.reserve
    assert(handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "12: コスト5マジックをフラッシュで使用できる")
    answerChoices(s, (prompt, options, candidates) => options !== undefined ? { option: options[0]! } : { instanceId: candidates[0]! })
    assert(s.players.p1.reserve === reserveBefore, "12: 無償なのでリザーブは減らない")
    assert(!s.players.p1.hand.includes(MAGIC5), "12: 使用したマジックは手札から消えた")
}

console.log("すべてのチェックに合格しました 🎉（part2365）")
