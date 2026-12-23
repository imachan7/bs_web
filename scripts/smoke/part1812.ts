// smoke パート1812（BSC28 u05：F12 flashSummonFromHand.condition.count／F13 keywordSummonRefreshed scope:"allOwnEffects"／6枚の発火確認）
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
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { createSummoned } from "../../server/src/logic/summonInstance"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { summonModesFor } from "../../shared/rules/summonModes"

const MISTY = "BSC28-X05" // ［ホップステップ］ミスティ・ライルビット（黄・スピリット・コスト5・両チーム）
const BAG = "BSC28-050" // 詩姫学園指定学生鞄（黄・ブレイヴ・コスト5・合体条件コスト4以上）
const SCHOOL = "BSC28-054" // 詩姫学園（黄・ネクサス・コスト4）
const REFRAIN = "BSC28-056" // 魂のリフレイン（黄・マジック・コスト3・歌）
const LOVE_WINDS = "BSC28-058" // ラブウィンズ（黄・マジック・コスト5・歌）
const MIZUNO = "BSC28-CP03" // トイレのミズノさん（黄・スピリット・コスト6・不死：詩姫・Sバースト）

const SHINY = "BSC28-002" // ［学園制服］グリーフィア・ダルク（黄・コスト4・シャイニーハーツ・詩姫）
const PRETTY = "BSC28-035" // ［学園制服］アン（黄・コスト3・プリティアニマルズ・Lv1-3フレンド：2/3/4/5）
const BOTH_TEAM = "BSC28-040" // ［学園制服］ローリア・シープス（黄・コスト3・プリティアニマルズ/シャイニーハーツ・ブロック時フレンド：3/4/5）
const YURIKAMO = "BS35-026" // 癸の使徒ユリカモ（緑・相手が効果で緑以外のスピリットを召喚するとき疲労状態で召喚）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000）
const MID_ENEMY = "BS01-012" // ドラグサウルス（赤・コスト4・BP5000）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(MISTY).name === "［ホップステップ］ミスティ・ライルビット" && getCard(MISTY).cost === 5, "MISTYはコスト5")
    assert(getCard(BAG).name === "詩姫学園指定学生鞄" && getCard(BAG).type === "brave", "BAGはブレイヴ")
    assert(getCard(SCHOOL).name === "詩姫学園" && getCard(SCHOOL).type === "nexus", "SCHOOLはネクサス")
    assert(getCard(REFRAIN).name === "魂のリフレイン" && getCard(REFRAIN).type === "magic", "REFRAINはマジック")
    assert(getCard(LOVE_WINDS).name === "ラブウィンズ" && getCard(LOVE_WINDS).type === "magic", "LOVE_WINDSはマジック")
    assert(getCard(MIZUNO).name === "トイレのミズノさん" && getCard(MIZUNO).type === "spirit", "MIZUNOはスピリット")
    assert(getCard(SHINY).team?.includes("シャイニーハーツ") === true, "SHINYはシャイニーハーツ")
    assert(getCard(PRETTY).team?.includes("プリティアニマルズ") === true, "PRETTYはプリティアニマルズ")
    assert(getCard(BOTH_TEAM).team?.includes("プリティアニマルズ") === true && getCard(BOTH_TEAM).team?.includes("シャイニーハーツ") === true, "BOTH_TEAMは両チーム")
    assert(getCard(YURIKAMO).name === "癸の使徒ユリカモ", "YURIKAMO確認")
    assert(getCard(VANILLA).cost === 1 && getCard(VANILLA).levels[0]?.bp === 1000, "VANILLA確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "yellow", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function put(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterAttackFlash(s: GameState, attackerId: string): void {
    handleAction(s, s.turnPlayer, { type: "nextPhase" })
    handleAction(s, s.turnPlayer, { type: "attack", instanceId: attackerId })
    assert(s.isFlashTiming === true, "アタックフラッシュに入っている")
}

console.log("=== 1. F12 BSC28-X05-1：合計3体以上で手札・手元からコスト3（軽減可）フラッシュ召喚 ===")
{
    // 1a. 動く（手札）：プリティ1＋シャイニー1＋両チーム1＝合計3体、軽減2でコスト3→1（維持1と合わせてリザーブ2消費）
    const s = game("f12_hand")
    const atk = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    put(s, "p1", PRETTY, 1)
    put(s, "p1", SHINY, 1)
    put(s, "p1", BOTH_TEAM, 1)
    s.players.p1.hand = [MISTY]
    s.players.p1.reserve = 5
    enterAttackFlash(s, atk.instanceId)
    assert(s.priorityPlayer === "p1", "防御側p1にフラッシュ優先権")
    const opts = handUsageOptions(s, "p1", 0)
    assert(opts.some((o) => o.kind === "summon" && o.usable && o.mode?.kind === "flashSummon" && o.mode.effectId === "BSC28-X05-e1"), "手札のUI選択肢にflashSummonが出る")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BSC28-X05-e1" } })
    assert(err === null, `手札からフラッシュ召喚成功: ${err ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MISTY), "場に出ている")
    // コスト3 - 軽減2 = 支払1 + 維持コア1 = 合計2消費（残3）
    assert(s.players.p1.reserve === 3, `コスト3軽減2で支払1＋維持1＝残3（実測 ${s.players.p1.reserve}）`)
}

{
    // 1b. 動く（手元）：合計3体で手元からフラッシュ召喚
    const s = game("f12_tegamoto")
    const atk = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    put(s, "p1", PRETTY, 1)
    put(s, "p1", SHINY, 1)
    put(s, "p1", BOTH_TEAM, 1)
    s.players.p1.hand = []
    s.players.p1.tegamoto = [MISTY]
    s.players.p1.reserve = 5
    enterAttackFlash(s, atk.instanceId)
    const modes = summonModesFor(s, "p1", MISTY, "tegamoto")
    assert(modes.some((m) => m.mode.kind === "flashSummon" && m.mode.effectId === "BSC28-X05-e2"), "手元の方式一覧にflashSummonが出る")
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "flashSummon", effectId: "BSC28-X05-e2" } })
    assert(err === null, `手元からフラッシュ召喚成功: ${err ?? ""}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MISTY), "手元から場に出ている")
    assert(s.players.p1.reserve === 3, `手元召喚もコスト3軽減2で残3（実測 ${s.players.p1.reserve}）`)
}

{
    // 1c. 動かない：両チーム持ち2体（重複カウントせず合計2体）のときは手札も手元も召喚不可
    const s = game("f12_not_enough")
    const atk = put(s, "p2", VANILLA, 1)
    s.turnPlayer = "p2"
    put(s, "p1", BOTH_TEAM, 1)
    put(s, "p1", BOTH_TEAM, 1)
    s.players.p1.hand = [MISTY]
    s.players.p1.tegamoto = [MISTY]
    enterAttackFlash(s, atk.instanceId)
    assert(summonModesFor(s, "p1", MISTY, "hand").length === 0, "両チーム2体では手札にflashSummon方式が出ない")
    assert(summonModesFor(s, "p1", MISTY, "tegamoto").length === 0, "両チーム2体では手元にflashSummon方式が出ない")
    const r1 = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "flashSummon", effectId: "BSC28-X05-e1" } })
    const r2 = handleAction(s, "p1", { type: "summon", handIndex: 0, fromTegamoto: true, mode: { kind: "flashSummon", effectId: "BSC28-X05-e2" } })
    assert(r1 !== null && r2 !== null, "合計2体では手札・手元とも召喚拒否")
}

console.log("=== 2. F13 BSC28-X05-2：Lv2-3・自分のアタックステップで自分の効果召喚スピリットが回復状態で出る ===")
{
    // 2a. 動く：【フレンド】の疲労状態召喚が回復状態で出る
    const s = game("f13_friend_refreshed")
    put(s, "p1", MISTY, 2) // Lv2
    const an = put(s, "p1", PRETTY, 1)
    s.players.p1.deck = [SHINY, VANILLA, VANILLA] // コスト4・詩姫（アンのフレンド：2/3/4/5に一致）
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: an.instanceId })
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === SHINY)
    assert(summoned !== undefined, "【フレンド】でグリーフィアが召喚されている")
    assert(summoned?.isRested === false, "X05 Lv2の効果で回復状態で召喚される")
}

{
    // 2b. 動く（読み）：相手の疲労召喚継続効果（ユリカモ）と同時に効いたとき回復状態で出る
    const s = game("f13_vs_yurikamo")
    put(s, "p1", MISTY, 2) // Lv2
    put(s, "p2", YURIKAMO, 1) // 相手が効果で緑以外のスピリットを召喚するとき疲労状態で召喚
    s.phase = "attack"
    s.turnPlayer = "p1"
    const inst = createSummoned(s, "p1", SHINY, 1, "deck", "friend", true, "p1")
    assert(inst.isRested === false, "ユリカモがいてもX05 Lv2の読みどおり回復状態で召喚される")
    // 通常召喚（byEffectActorPid なし）や相手の効果（byEffectActorPid:"p2"）やブレイヴには効かない
    const normalExhausted = createSummoned(s, "p1", SHINY, 1, "hand", "summon", true)
    assert(normalExhausted.isRested === true, "通常召喚にはX05-2は効かない")
    const byOppEffect = createSummoned(s, "p1", SHINY, 1, "deck", undefined, true, "p2")
    assert(byOppEffect.isRested === true, "相手の効果による召喚にはX05-2は効かない")
    const braveByOwn = createSummoned(s, "p1", BAG, 1, "hand", undefined, true, "p1")
    assert(braveByOwn.isRested === true, "スピリット以外のブレイヴ召喚にはX05-2は効かない")
}

{
    // 2c. 動かない：Lv1のときは通常どおり疲労状態で出る
    const s = game("f13_lv1_exhausted")
    put(s, "p1", MISTY, 1) // Lv1（効果未発揮）
    const an = put(s, "p1", PRETTY, 1)
    s.players.p1.deck = [SHINY, VANILLA, VANILLA]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: an.instanceId })
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === SHINY)
    assert(summoned !== undefined && summoned.isRested === true, "X05 Lv1のときはフレンド召喚が疲労状態で出る")
}

{
    // 2d. 動かない：相手のアタックステップ（ブロック時フレンド）では疲労状態で出る
    const s = game("f13_opp_attack_step")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    const oppAtk = put(s, "p2", VANILLA, 1)
    put(s, "p1", MISTY, 2) // Lv2だが相手のアタックステップ
    const loria = put(s, "p1", BOTH_TEAM, 1) // ブロック時フレンド：3/4/5
    s.players.p1.deck = [SHINY, VANILLA, VANILLA]
    handleAction(s, "p2", { type: "nextPhase" })
    handleAction(s, "p2", { type: "attack", instanceId: oppAtk.instanceId })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "pass" })
    const bErr = handleAction(s, "p1", { type: "block", instanceId: loria.instanceId })
    assert(bErr === null, `ブロック成功: ${bErr ?? ""}`)
    const summoned = s.players.p1.field.spirits.find((sp) => sp.cardId === SHINY)
    assert(summoned !== undefined && summoned.isRested === true, "相手のアタックステップではX05-2は効かず疲労状態で出る")
}

console.log("=== 3. BSC28-050 詩姫学園指定学生鞄：合体アタック時バウンス＋詩姫なら手札1枚をデッキトップへ ===")
{
    const s = game("bag_attack")
    const host = put(s, "p1", SHINY, 1) // コスト4・詩姫・BP4000（合体後BP6000）
    const brave = put(s, "p1", BAG, 1)
    handleAction(s, "p1", { type: "combineBrave", braveInstanceId: brave.instanceId, hostInstanceId: host.instanceId })
    const enemy = put(s, "p2", MID_ENEMY, 1) // BP5000 <= 合体後BP6000
    s.players.p1.hand = [REFRAIN]
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy.instanceId), "BP以下の相手スピリットが手札に戻る")
    assert(s.players.p1.deck[0] === REFRAIN, "詩姫ホストなので手札1枚がデッキトップへ戻る")
}

console.log("=== 4. BSC28-054 詩姫学園：エンドステップ3枚オープン戻し＆Lv2フレンド持ち指定アタック ===")
{
    const s = game("school_effects")
    putNexus(s, "p1", SCHOOL, 1) // Lv2
    const an = put(s, "p1", PRETTY, 1) // 【フレンド】持ち
    const enemy = put(s, "p2", VANILLA, 1) // 回復状態
    handleAction(s, "p1", { type: "nextPhase" })
    const err = handleAction(s, "p1", { type: "attack", instanceId: an.instanceId, targetSpiritInstanceId: enemy.instanceId })
    assert(err === null, `Lv2詩姫学園でフレンド持ちが指定アタック成功: ${err ?? ""}`)
    assert(s.battle?.blockerInstanceId === enemy.instanceId, "指定アタック先が設定されている")
    // バトルを終えてエンドステップへ進み、e1（3枚オープン→デッキトップへ戻す）を発火させる
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    handleAction(s, "p2", { type: "block", instanceId: enemy.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })
    s.players.p1.deck = [SHINY, PRETTY, BOTH_TEAM, VANILLA]
    handleAction(s, "p1", { type: "endTurn" })
    assert(s.players.p1.deck.length === 4, "3枚オープンしてすべてデッキの上に戻った")
}

console.log("=== 5. BSC28-056 魂のリフレイン：メイン（1ドロー→手札1枚デッキ上→場へ）＆フラッシュ（BP+3000→場へ） ===")
{
    const s = game("refrain_main_flash")
    const sp = put(s, "p1", VANILLA, 1)
    const bpBefore = effectiveBp(s, "p1", sp)
    s.players.p1.hand = [REFRAIN, SHINY]
    s.players.p1.deck = [PRETTY, BOTH_TEAM]
    const err1 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "main" })
    assert(err1 === null, `メイン使用成功: ${err1 ?? ""}`)
    assert(s.players.p1.field.magics.some((m) => m.cardId === REFRAIN), "メイン後にフィールドに置かれた")
    assert(s.players.p1.deck.length === 2, "1ドロー後に手札1枚をデッキ上へ戻した")

    s.players.p1.hand = [REFRAIN]
    const err2 = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: sp.instanceId })
    assert(err2 === null, `フラッシュ使用成功: ${err2 ?? ""}`)
    assert(effectiveBp(s, "p1", sp) === bpBefore + 3000, "BP+3000されている")
    assert(s.players.p1.field.magics.filter((m) => m.cardId === REFRAIN).length === 2, "フラッシュ後もフィールドに置かれた")
}

console.log("=== 6. BSC28-058 ラブウィンズ：ソウルコアなし全体-3000破壊／あり単体-7000破壊→場へ ===")
{
    // 6a. ソウルコアなし：全体BP-3000→BP1000の2体が破壊されフィールドへ
    const s = game("love_winds_no_soul")
    put(s, "p2", VANILLA, 1) // BP1000
    put(s, "p2", VANILLA, 1) // BP1000
    s.players.p1.hand = [LOVE_WINDS]
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err === null, `ソウルコアなし使用成功: ${err ?? ""}`)
    assert(s.players.p2.field.spirits.length === 0, "BP1000の相手スピリット2体がBP0で破壊された")
    assert(s.players.p1.field.magics.some((m) => m.cardId === LOVE_WINDS), "フィールドに置かれた")
}

{
    // 6b. ソウルコアあり：単体BP-7000→BP5000の1体が破壊され、もう1体は残る＋フィールドへ（Q26183）
    const s = game("love_winds_with_soul")
    const e1 = put(s, "p2", MID_ENEMY, 1) // BP5000
    const e2 = put(s, "p2", VANILLA, 1) // BP1000（単体なので残る）
    s.players.p1.hand = [LOVE_WINDS]
    s.players.p1.soulCore = { zone: "reserve" }
    const err = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: e1.instanceId, paySoulCoreFromReserve: true })
    assert(err === null, `ソウルコアあり使用成功: ${err ?? ""}`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === e1.instanceId), "指定したBP5000がBP0で破壊された")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === e2.instanceId), "他のスピリットは残る")
    assert(s.players.p1.field.magics.some((m) => m.cardId === LOVE_WINDS), "ソウルコア使用時もフィールドに置かれた")
}

console.log("=== 7. BSC28-CP03 トイレのミズノさん：Sバースト無償召喚＆召喚時バウンス＆不死：詩姫 ===")
{
    // 7a. Sバースト（相手による破壊後）→無償召喚→召喚時で相手1体バウンス
    const s = game("mizuno_burst")
    const myDiva = put(s, "p1", SHINY, 1)
    const enemy = put(s, "p2", VANILLA, 1)
    placeBurst(s, "p1", MIZUNO)
    destroySpirit(s, "p1", myDiva.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MIZUNO), "Sバーストで無償召喚された")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === enemy.instanceId), "召喚時効果で相手スピリット1体を手札に戻した")
}

{
    // 7b. 【不死：詩姫】：アタックステップ中に詩姫スピリットが破壊されたときトラッシュから召喚
    const s = game("mizuno_fushi")
    const myDiva = put(s, "p1", SHINY, 1)
    s.players.p1.trashCards = [MIZUNO]
    s.phase = "attack"
    destroySpirit(s, "p1", myDiva.instanceId, "destroy", { sourcePid: "p2", sourceType: "magic" })
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MIZUNO), "【不死：詩姫】でトラッシュから召喚された")
}

console.log("すべてのチェックに合格しました 🎉（part1812）")
