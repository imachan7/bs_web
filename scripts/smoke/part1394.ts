// smoke パート1394（BS32 u05：F8【神速】追加action・F9 handKeywordGrant条件・F10 opponentFieldColorsWithUltimates）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { opponentFieldColorCount } from "../../shared/rules"

const TOGEANT = "BS32-019" // トゲアント（緑・スピリット・コスト1）
const SASAKUNAI = "BS32-021" // 風魔ササクナイ（緑・スピリット・コスト3・【神速】追加action）
const GRAYKNIGHT = "BS32-022" // 風魔グレイナイト（緑・スピリット・コスト4・handKeywordGrant）
const KANGARU = "BS32-025" // 異牙忍カンガル（緑・スピリット・コスト5・忍風・バニラ）
const OOSHIO = "BS32-026" // 甲蛾忍オオシオ（緑・スピリット・コスト6・Sバースト）
const PASTURE = "BS11-065" // 満天の牧草地（緑・ネクサス・Lv2コア2・sokuSummonOnly）
const ULT_RED = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(TOGEANT).name === "トゲアント" && getCard(TOGEANT).colors.includes("green"), "TOGEANTは緑のトゲアント")
    assert(getCard(SASAKUNAI).name === "風魔ササクナイ" && getCard(SASAKUNAI).cost === 3, "SASAKUNAIはコスト3の風魔ササクナイ")
    assert(getCard(GRAYKNIGHT).name === "風魔グレイナイト" && getCard(GRAYKNIGHT).type === "spirit", "GRAYKNIGHTは風魔グレイナイト")
    assert(getCard(KANGARU).name === "異牙忍カンガル" && getCard(KANGARU).family.includes("忍風"), "KANGARUは忍風の異牙忍カンガル")
    assert(getCard(OOSHIO).name === "甲蛾忍オオシオ" && getCard(OOSHIO).type === "spirit", "OOSHIOは甲蛾忍オオシオ")
    assert(getCard(PASTURE).name === "満天の牧草地" && getCard(PASTURE).type === "nexus", "PASTUREは満天の牧草地")
    assert(getCard(ULT_RED).name === "アルティメット・ドラグサウルス" && getCard(ULT_RED).type === "ultimate" && getCard(ULT_RED).colors.includes("red"), "ULT_REDは赤のアルティメット")
    assert(getCard(VANILLA).name === "ロクケラトプス" && !getCard(VANILLA).family.includes("忍風"), "VANILLAは忍風でないスピリット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "green", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.soulCore = { zone: "reserve" }
    s.players.p2.soulCore = { zone: "reserve" }
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 2): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function enterOppAttackFlash(s: GameState): void {
    s.turnPlayer = "p2"
    s.phase = "attack"
    const atk = putSpirit(s, "p2", VANILLA, 1)
    const err = handleAction(s, "p2", { type: "attack", instanceId: atk.instanceId })
    assert(err === null, `アタック宣言が通る（${err ?? "ok"}）`)
    assert(s.isFlashTiming === true, "フラッシュタイミングに入っている")
}

console.log("=== 1. F8 動く：フラッシュの【神速】でソウルコアを召喚コストに使用 ===")
{
    const s = game("f8-flash-ok")
    s.players.p1.hand = [SASAKUNAI]
    enterOppAttackFlash(s)
    const before = s.players.p1.reserve
    // コスト3＋維持1＝4個をリザーブから払い、ボイドから1個増える → reserve = before - 4 + 1
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, paySoulCoreFromReserve: true })
    assert(err === null, `フラッシュ神速召喚が通る（${err ?? "ok"}）`)
    assert(s.players.p1.reserve === before - 4 + 1, `ボイドからコア1個がリザーブに置かれる（${s.players.p1.reserve}）`)
    assert(s.players.p1.soulCore?.zone === "trash", "ソウルコアは召喚コストとしてトラッシュへ")
}

console.log("=== 2. F8 動く：メインステップで「神速で召喚する」を選んでソウルコア支払い ===")
{
    const s = game("f8-main-ok")
    s.players.p1.hand = [SASAKUNAI]
    const before = s.players.p1.reserve
    // 方式は操作に明示する（#1756）。リザーブだけで払っても通常召喚では【神速】扱いにならない
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, mode: { kind: "soku" }, paySoulCoreFromReserve: true })
    assert(err === null, `メインステップ神速召喚が通る（${err ?? "ok"}）`)
    assert(s.players.p1.reserve === before - 4 + 1, `メインでも神速を選べばボイドからコア1個が置かれる（${s.players.p1.reserve}）`)
}

console.log("=== 3. F8 動かない：メインステップでフィールドのコアを含めて支払い ===")
{
    const s = game("f8-main-field-ng")
    const ally = putSpirit(s, "p1", VANILLA, 3)
    s.players.p1.soulCore = { zone: "instance", instanceId: ally.instanceId }
    s.players.p1.hand = [SASAKUNAI]
    const before = s.players.p1.reserve
    // コスト3のうち2個（ソウルコア込み）をフィールドから、残り1＋維持1＝2個をリザーブから払う
    const err = handleAction(s, "p1", {
        type: "summon",
        handIndex: 0,
        paySources: [{ instanceId: ally.instanceId, count: 2, includeSoulCore: true }],
    })
    assert(err === null, `フィールド込み召喚が通る（${err ?? "ok"}）`)
    assert(s.players.p1.reserve === before - 2, `フィールドのコアを使ったのでボイドから増えない（${s.players.p1.reserve}）`)
}

console.log("=== 4. F8 動かない：フラッシュ／メインでソウルコアを維持コアに回しただけ ===")
{
    const s1 = game("f8-flash-maintain-only")
    s1.players.p1.hand = [SASAKUNAI]
    enterOppAttackFlash(s1)
    const before1 = s1.players.p1.reserve
    const err1 = handleAction(s1, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, placeSoulCoreFromReserve: true })
    assert(err1 === null, `フラッシュ維持コア配置が通る（${err1 ?? "ok"}）`)
    assert(s1.players.p1.reserve === before1 - 4, `フラッシュで維持コアに回しただけなら増えない（${s1.players.p1.reserve}）`)

    const s2 = game("f8-main-maintain-only")
    s2.players.p1.hand = [SASAKUNAI]
    const before2 = s2.players.p1.reserve
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, placeSoulCoreFromReserve: true })
    assert(err2 === null, `メイン維持コア配置が通る（${err2 ?? "ok"}）`)
    assert(s2.players.p1.reserve === before2 - 4, `メインで維持コアに回しただけなら増えない（${s2.players.p1.reserve}）`)
}

console.log("=== 5. F8 既存挙動：BS11-065 と相手の『召喚時』発揮後バースト ===")
{
    // BS11-065 満天の牧草地 Lv2：フラッシュの【神速】召喚で相手スピリットが疲労する
    const s1 = game("f8-bs11-065")
    putNexus(s1, "p1", PASTURE, 2)
    const oppSp = putSpirit(s1, "p2", VANILLA, 1)
    s1.players.p1.hand = [SASAKUNAI]
    enterOppAttackFlash(s1)
    const err1 = handleAction(s1, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0, paySoulCoreFromReserve: true })
    assert(err1 === null, `牧草地ありのフラッシュ神速召喚が通る（${err1 ?? "ok"}）`)
    assert(oppSp.isRested === true, "BS11-065 Lv2 が反応して相手のスピリットが疲労する")

    // 相手の『召喚時』発揮後バースト：BS32-021 の【神速】追加効果では発動しない
    const s2 = game("f8-no-summon-burst", true)
    placeBurst(s2, "p2", OOSHIO)
    s2.players.p1.hand = [SASAKUNAI]
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(err2 === null, `相手バーストありでササクナイ召喚が通る（${err2 ?? "ok"}）`)
    assert(s2.pendingChoice === null, "『召喚時』効果ではないため相手のバースト発動確認が出ない")
    assert(s2.players.p2.burst === OOSHIO && s2.players.p2.burstSet === true, "相手の『召喚時』発揮後バーストはセットされたまま")
}

console.log("=== 6. F9 動く：ソウルコアが置かれている間、手札の忍風スピリットを神速召喚できる ===")
{
    const s = game("f9-ok")
    const gk = putSpirit(s, "p1", GRAYKNIGHT, 1)
    s.players.p1.soulCore = { zone: "instance", instanceId: gk.instanceId }
    s.players.p1.hand = [KANGARU]
    enterOppAttackFlash(s)
    const err = handleAction(s, "p1", { type: "summon", mode: { kind: "soku" }, handIndex: 0 })
    assert(err === null, `ソウルコアありで手札の忍風スピリットをフラッシュ召喚できる（${err ?? "ok"}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === KANGARU), "異牙忍カンガルが場に出た")
}

console.log("=== 7. F9 動かない：ソウルコア無し・忍風でないスピリットは神速召喚できない ===")
{
    const s1 = game("f9-no-soul")
    putSpirit(s1, "p1", GRAYKNIGHT, 1)
    // ソウルコアはリザーブのまま
    s1.players.p1.hand = [KANGARU]
    enterOppAttackFlash(s1)
    const err1 = handleAction(s1, "p1", { type: "summon", handIndex: 0 })
    assert(err1 !== null, "ソウルコアが乗っていない間は手札の忍風スピリットをフラッシュ召喚できない")

    const s2 = game("f9-non-ninpu")
    const gk2 = putSpirit(s2, "p1", GRAYKNIGHT, 1)
    s2.players.p1.soulCore = { zone: "instance", instanceId: gk2.instanceId }
    s2.players.p1.hand = [VANILLA]
    enterOppAttackFlash(s2)
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0 })
    assert(err2 !== null, "忍風でないスピリットには神速が与えられない")
}

console.log("=== 8. F10 動く：相手の緑スピリット＋赤アルティメットで2色以上と数え全疲労 ===")
{
    const s = game("f10-ok")
    const oppSp = putSpirit(s, "p2", TOGEANT, 1)
    const oppUlt = putUltimate(s, "p2", ULT_RED, 1)
    assert(opponentFieldColorCount(s, "p1") === 1, "既存の opponentFieldColorCount はアルティメットを数えず1色")
    assert(opponentFieldColorCount(s, "p1", false, true) === 2, "includeUltimates=true で緑+赤の2色になる")

    placeBurst(s, "p1", OOSHIO)
    const burstEntry = getCard(OOSHIO).effects.find((e) => e.kind === "burst")!
    assert(burstEntry.kind === "burst", "オオシオはバーストエントリを持つ")
    resolveAction(s, "p1", null, burstEntry.action)
    assert(oppSp.isRested === true && oppUlt.isRested === true, "2色以上なので相手のスピリットとアルティメットすべてが疲労する")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === OOSHIO), "効果発揮後にオオシオが召喚される")
}

console.log("=== 9. F10 動かない：相手の緑スピリット2体（1色のみ）なら1体だけ疲労 ===")
{
    const s = game("f10-ng")
    const oppSp1 = putSpirit(s, "p2", TOGEANT, 1)
    const oppSp2 = putSpirit(s, "p2", TOGEANT, 1)
    assert(opponentFieldColorCount(s, "p1", false, true) === 1, "緑のみなら1色")

    placeBurst(s, "p1", OOSHIO)
    const burstEntry = getCard(OOSHIO).effects.find((e) => e.kind === "burst")!
    assert(burstEntry.kind === "burst", "オオシオはバーストエントリを持つ")
    resolveAction(s, "p1", null, burstEntry.action)
    const restedCount = [oppSp1, oppSp2].filter((sp) => sp.isRested).length
    assert(restedCount === 1, `1色のみなので相手のスピリット1体だけ疲労する（疲労数=${restedCount}）`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === OOSHIO), "効果発揮後にオオシオが召喚される")
}

console.log("すべてのチェックに合格しました 🎉（part1394）")
