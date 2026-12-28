// smoke パート1469（BS34 u19：N8 opponentActivationUseCost・F2コスト破壊上限+2・F32 selfBpAtLeast。BS34-051・BS34-052・BS34-059）
import {
    assert,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    summary,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { effectiveCost } from "../../shared/cost"
import { burstActivationFee } from "../../server/src/logic/burstActivationFee"

const GOMAFU = "BS34-051" // 氷河武者ゴマフ（青・スピリット・コスト2）
const JINBEA = "BS34-052" // 側近衆ジンベア（青・スピリット・コスト2）
const KAIGYU = "BS34-059" // カイギュウ・アームズ（青・ブレイヴ・コスト3）
const TIDAL = "BS33-X06" // 戦国六武将タイダル・ブルー（青・アルティメット・系統:次代/獣頭）
const SEIJURO = "BS33-054" // 潮武者セイジュウロウ（青・スピリット・系統:家臣/獣頭・アタック時コスト4以下破壊）
const MAKKOU = "BS33-059" // マッコウセラス（青・バニラスピリット・コスト9・Lv1 BP16000）
const VANILLA = "BS01-002" // ロクケラトプス（赤・バニラスピリット・コスト1・Lv3 BP4000）
const STYRANO = "BS01-020" // 翼刃竜スティラノドン（赤・スピリット・コスト6）
const GIGA = "BS01-025" // 要塞龍ギガ（赤・スピリット・コスト8）
const SKELETON = "BS01-016" // スケルトン・ジョウ（赤・効果ありスピリット・コスト5）
const NEXUS = "BS01-102" // 燃えさかる戦場（赤・ネクサス）
const SANSATSU = "BS15-074" // 三札之術（赤・マジック・ライフ減少後バースト）
const SILENT_WALL = "BS01-144" // サイレントウォール（白・フラッシュマジック・コスト4）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(GOMAFU).name === "氷河武者ゴマフ" && getCard(GOMAFU).type === "spirit", "GOMAFUは氷河武者ゴマフ")
    assert(getCard(JINBEA).name === "側近衆ジンベア" && getCard(JINBEA).type === "spirit", "JINBEAは側近衆ジンベア")
    assert(getCard(KAIGYU).name === "カイギュウ・アームズ" && getCard(KAIGYU).type === "brave", "KAIGYUはカイギュウ・アームズ")
    assert(getCard(TIDAL).name === "戦国六武将タイダル・ブルー" && getCard(TIDAL).type === "ultimate", "TIDALはタイダル・ブルー")
    assert(getCard(SEIJURO).name === "潮武者セイジュウロウ" && getCard(SEIJURO).family.includes("獣頭"), "SEIJUROは獣頭")
    assert(getCard(MAKKOU).name === "マッコウセラス" && getCard(MAKKOU).effects.length === 0, "MAKKOUはバニラ")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "VANILLAはコスト1のバニラ")
    assert(getCard(STYRANO).name === "翼刃竜スティラノドン" && getCard(STYRANO).cost === 6, "STYRANOはコスト6")
    assert(getCard(GIGA).name === "要塞龍ギガ" && getCard(GIGA).cost === 8, "GIGAはコスト8")
    assert(getCard(SKELETON).name === "スケルトン・ジョウ" && getCard(SKELETON).effects.length > 0, "SKELETONは効果あり")
    assert(getCard(SANSATSU).name === "三札之術", "SANSATSUは三札之術")
    assert(getCard(SILENT_WALL).name === "サイレントウォール" && getCard(SILENT_WALL).cost === 4, "SILENT_WALLはコスト4")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "blue", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulCoreOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    inst.cores += 1
    inst.soulCoreOn = true
    s.players[pid].soulCore = { zone: "instance", instanceId: inst.instanceId }
    refreshLevelAsOverrides(s)
}

console.log("=== 1. BS34-052-1: 戦国六武将アルティメットのソウルコア召喚条件無視 ===")
{
    const s1 = game("u19-052-1-ok")
    enableSoulCore(s1, { zone: "reserve" })
    s1.players.p1.life = 5 // タイダル・ブルーの召喚条件（ライフ3以下）を満たさない
    putSpirit(s1, "p1", JINBEA, 1)
    s1.players.p1.hand = [TIDAL]
    const errOk = handleAction(s1, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: true })
    assert(errOk === null && s1.players.p1.field.ultimates.length === 1, "動く：ソウルコアを支払いに含めればライフ5でもタイダル・ブルーを召喚できる")

    const s2 = game("u19-052-1-ng")
    enableSoulCore(s2, { zone: "reserve" })
    s2.players.p1.life = 5
    putSpirit(s2, "p1", JINBEA, 1)
    s2.players.p1.hand = [TIDAL]
    const errNg = handleAction(s2, "p1", { type: "summon", handIndex: 0, paySoulCoreFromReserve: false })
    assert(errNg !== null && s2.players.p1.field.ultimates.length === 0, "動かない：ソウルコアを含めない支払いでは召喚条件を満たせず召喚できない")
}

console.log("=== 2. N8（BS34-052-2）: 宣言時支払いの固定額3コスト（バースト／マジック・場のタイダル・ブルー条件） ===")
{
    // 動く：自分のアタックステップ・Lv2ジンベア＋タイダル・ブルーで相手バースト宣言時に3コスト払い発動
    const s = game("u19-n8-burst-ok", true)
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    putSpirit(s, "p1", JINBEA, 2) // Lv2
    putUltimate(s, "p1", TIDAL, 1)
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p2.burst = SANSATSU
    s.players.p2.burstSet = true
    s.players.p2.reserve = 5

    assert(burstActivationFee(s, "p2", SANSATSU, "set") === 3, "バースト発動料は3コスト")
    // 選ばれし探索者アレックス。払うのはプレイヤーなので、セットしたカードの「効果を受けない」では防げない（Q7016・Q7965）
    assert(getCard("BS43-071").effects.some((e) => e.kind === "burstSetImmunity") && burstActivationFee(s, "p2", "BS43-071", "set") === 3, "効果を受けないバーストにも3コストが掛かる")
    assert(effectiveCost(s, "p2", getCard(SILENT_WALL)) === 7, "マジック使用コストは4+3=7")

    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック宣言")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス(p1)")
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.burstActivate !== undefined, "バースト発動確認が出る")
    assert(s.pendingChoice?.prompt.includes("コスト3を支払います") === true, "確認文に3コスト支払いが含まれる")
    assert(handleAction(s, "p2", { type: "resolveChoice", option: s.pendingChoice?.options?.[0] ?? "はい" }) === null, "発動を宣言して3コスト支払う")
    assert(s.players.p2.reserve === 3, "ライフ+1（5→6）から宣言時3コスト払いでリザーブ3（6-3=3）")
    assert(s.pendingChoice?.kind === "target" || s.players.p2.burst === null, "バーストが発動して効果の解決に入った")

    // 動く：マジックも3コスト余分に払って使用できる
    const sm = game("u19-n8-magic-ok")
    sm.phase = "attack"
    sm.turnPlayer = "p1"
    sm.priorityPlayer = "p1"
    putSpirit(sm, "p1", JINBEA, 2)
    putUltimate(sm, "p1", TIDAL, 1)
    const atkM = putSpirit(sm, "p1", VANILLA, 1)
    sm.players.p2.hand = [SILENT_WALL]
    sm.players.p2.reserve = 7
    assert(handleAction(sm, "p1", { type: "attack", instanceId: atkM.instanceId }) === null, "マジック確認用アタック")
    assert(handleAction(sm, "p2", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "動く：合計7コスト払ってサイレントウォールを使用できる")
    assert(sm.players.p2.reserve === 0, "7コスト（4+3）が支払われた")

    // 動く：ジンベア2体なら合計6コスト
    const s2x = game("u19-n8-2x")
    s2x.phase = "attack"
    s2x.turnPlayer = "p1"
    putSpirit(s2x, "p1", JINBEA, 2)
    putSpirit(s2x, "p1", JINBEA, 2)
    putUltimate(s2x, "p1", TIDAL, 1)
    assert(burstActivationFee(s2x, "p2", SANSATSU, "set") === 6, "ジンベア2体でバースト発動料+6")
    assert(effectiveCost(s2x, "p2", getCard(SILENT_WALL)) === 10, "ジンベア2体でマジックコスト4+6=10")

    // 動かない：3コスト払えないときはバーストは発動できずセットしたまま残る
    const sNg = game("u19-n8-burst-ng", true)
    sNg.phase = "attack"
    sNg.turnPlayer = "p1"
    sNg.priorityPlayer = "p1"
    putSpirit(sNg, "p1", JINBEA, 2)
    putUltimate(sNg, "p1", TIDAL, 1)
    const atkNg = putSpirit(sNg, "p1", VANILLA, 1)
    sNg.players.p2.burst = SANSATSU
    sNg.players.p2.burstSet = true
    sNg.players.p2.reserve = 1 // ライフ+1で合計2個（3コストに足りない）
    assert(handleAction(sNg, "p1", { type: "attack", instanceId: atkNg.instanceId }) === null, "アタック宣言(払えない側)")
    assert(handleAction(sNg, "p2", { type: "pass" }) === null, "パス1")
    assert(handleAction(sNg, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(sNg, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    assert(sNg.pendingChoice === null, "動かない：3コスト払えないのでバースト確認は出ない")
    assert(sNg.players.p2.burst === SANSATSU && sNg.players.p2.burstSet, "動かない：セットしたまま残る")

    // 動かない：タイダル・ブルー不在／ジンベアLv1／相手アタックステップでは無料
    const sNo = game("u19-n8-cond-off")
    sNo.phase = "attack"
    sNo.turnPlayer = "p1"
    putSpirit(sNo, "p1", JINBEA, 2)
    assert(burstActivationFee(sNo, "p2", SANSATSU, "set") === 0, "タイダル・ブルー不在なら0")
    assert(effectiveCost(sNo, "p2", getCard(SILENT_WALL)) === 4, "タイダル・ブルー不在ならマジックは通常コスト4")
    putUltimate(sNo, "p1", TIDAL, 1)
    sNo.players.p1.field.spirits[0]!.cores = 1 // Lv1に下げる
    refreshLevelAsOverrides(sNo)
    assert(burstActivationFee(sNo, "p2", SANSATSU, "set") === 0, "ジンベアLv1なら0")
    sNo.players.p1.field.spirits[0]!.cores = 2
    refreshLevelAsOverrides(sNo)
    sNo.turnPlayer = "p2" // 相手のアタックステップ
    assert(burstActivationFee(sNo, "p2", SANSATSU, "set") === 0, "相手のアタックステップなら0")
}

console.log("=== 3. F2残り（BS34-051）: 獣頭のスピリット/アルティメットの数値指定コスト破壊上限+2 ===")
{
    // 動く：自分のネクサスにソウルコアがある間、獣頭スピリットのコスト4以下破壊がコスト6まで破壊できる
    const s1 = game("u19-051-spirit-ok")
    enableSoulCore(s1, { zone: "reserve" })
    s1.phase = "attack"
    s1.turnPlayer = "p1"
    s1.priorityPlayer = "p1"
    putSpirit(s1, "p1", GOMAFU, 1)
    const nx = putNexus(s1, "p1", NEXUS, 0)
    putSoulCoreOn(s1, "p1", nx)
    const seijuro = putSpirit(s1, "p1", SEIJURO, 3) // Lv2: コスト4以下破壊
    putSpirit(s1, "p2", STYRANO, 1) // コスト6
    assert(handleAction(s1, "p1", { type: "attack", instanceId: seijuro.instanceId }) === null, "セイジュウロウがアタック")
    assert(s1.players.p2.field.spirits.length === 0, "動く：コスト6のスティラノドンを破壊できた")

    // 動く：獣頭アルティメット（タイダル・ブルー）のコスト7以下破壊もコスト8（+2で9以下）を破壊できる
    const s2 = game("u19-051-ult-ok")
    enableSoulCore(s2, { zone: "reserve" })
    s2.phase = "attack"
    s2.turnPlayer = "p1"
    s2.priorityPlayer = "p1"
    putSpirit(s2, "p1", GOMAFU, 1)
    const nx2 = putNexus(s2, "p1", NEXUS, 0)
    putSoulCoreOn(s2, "p1", nx2)
    const tidal = putUltimate(s2, "p1", TIDAL, 1) // Lv3: コスト7以下破壊
    putSpirit(s2, "p2", GIGA, 1) // コスト8
    assert(handleAction(s2, "p1", { type: "attack", instanceId: tidal.instanceId }) === null, "タイダル・ブルーがアタック")
    assert(s2.players.p2.field.spirits.length === 0, "動く：コスト8の要塞龍ギガを破壊できた")

    // 動かない：ソウルコアがリザーブにあるだけでは+2されない
    const sNg = game("u19-051-reserve-ng")
    enableSoulCore(sNg, { zone: "reserve" })
    sNg.phase = "attack"
    sNg.turnPlayer = "p1"
    sNg.priorityPlayer = "p1"
    putSpirit(sNg, "p1", GOMAFU, 1)
    const seijuroNg = putSpirit(sNg, "p1", SEIJURO, 3)
    putSpirit(sNg, "p2", STYRANO, 1) // コスト6
    assert(handleAction(sNg, "p1", { type: "attack", instanceId: seijuroNg.instanceId }) === null, "ソウルコアがリザーブでアタック")
    assert(sNg.players.p2.field.spirits.length === 1, "動かない：リザーブのみでは+2されずコスト6は破壊できない")

    // 動かない：数値指定でないコスト破壊（「このスピリットのコスト以下」）には+2されない
    const sRel = game("u19-051-relative-ng")
    enableSoulCore(sRel, { zone: "reserve" })
    putSpirit(sRel, "p1", GOMAFU, 1)
    const nxRel = putNexus(sRel, "p1", NEXUS, 0)
    putSoulCoreOn(sRel, "p1", nxRel)
    const relHost = putSpirit(sRel, "p1", VANILLA, 3) // コスト1, BP4000
    sRel.players.p1.hand = [KAIGYU]
    assert(handleAction(sRel, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: relHost.instanceId }) === null, "カイギュウ合体(コスト4)")
    sRel.phase = "attack"
    sRel.turnPlayer = "p1"
    sRel.priorityPlayer = "p1"
    putSpirit(sRel, "p2", SKELETON, 1) // コスト5（4+2=6以下だが、数値指定でないので破壊できない）
    assert(handleAction(sRel, "p1", { type: "attack", instanceId: relHost.instanceId }) === null, "相対コスト破壊でアタック")
    assert(sRel.players.p2.field.spirits.length === 1, "動かない：数値指定でないコスト破壊には+2されない")
}

console.log("=== 4. BS34-059・F32（selfBpAtLeast）: カイギュウ・アームズ ===")
{
    // 動かない：効果を持つスピリットには合体できない
    const sBad = game("u19-059-combine-ng")
    putSpirit(sBad, "p1", SKELETON, 1)
    sBad.players.p1.hand = [KAIGYU]
    const errCombine = handleAction(sBad, "p1", {
        type: "summon",
        handIndex: 0,
        braveTargetInstanceId: sBad.players.p1.field.spirits[0]!.instanceId,
    })
    assert(errCombine !== null, "動かない：効果を持つスピリットには合体できない")

    // 動く：BP22000（マッコウセラス16000+6000）でアタック → コスト以下破壊 + ソウルコア無しスピリット・アルティメットではブロック不可
    const s = game("u19-059-ok", true)
    enableSoulCore(s, { zone: "reserve" })
    const host = putSpirit(s, "p1", MAKKOU, 1)
    s.players.p1.hand = [KAIGYU]
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: host.instanceId }) === null, "カイギュウ・アームズを合体召喚")
    s.phase = "attack"
    s.turnPlayer = "p1"
    s.priorityPlayer = "p1"
    const oppNoSc = putSpirit(s, "p2", VANILLA, 1)
    const oppWithSc = putSpirit(s, "p2", VANILLA, 1)
    putSoulCoreOn(s, "p2", oppWithSc)
    const oppUlt = putUltimate(s, "p2", TIDAL, 1)
    const oppCost8 = putSpirit(s, "p2", GIGA, 1) // コスト8（合体コスト12以下）

    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "カイギュウ合体スピリットがアタック")
    assert(s.pendingChoice?.pid === "p1" && s.pendingChoice.kind === "target", "破壊対象選択が出る")
    assert(handleAction(s, "p1", { type: "resolveChoice", instanceId: oppCost8.instanceId }) === null, "コスト8を破壊する")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュ1パス(p2)")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュ1パス(p1)")

    assert(handleAction(s, "p2", { type: "block", instanceId: oppNoSc.instanceId }) !== null, "動かない：ソウルコアの無いスピリットではブロックできない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppUlt.instanceId }) !== null, "動かない：アルティメットではブロックできない")
    assert(handleAction(s, "p2", { type: "block", instanceId: oppWithSc.instanceId }) === null, "動く：ソウルコアが置かれているスピリットではブロックできる")

    // 動く／動かない：BP10000（ロクケラトプスLv3 BP4000+6000=10000, コスト4）では破壊できるが、BP20000未満なのでソウルコア無しでもブロックできる
    const sLow = game("u19-059-lowbp")
    const lowHost = putSpirit(sLow, "p1", VANILLA, 3) // Lv3 BP4000
    sLow.players.p1.hand = [KAIGYU]
    assert(handleAction(sLow, "p1", { type: "summon", handIndex: 0, braveTargetInstanceId: lowHost.instanceId }) === null, "ロクケラトプスに合体召喚")
    sLow.phase = "attack"
    sLow.turnPlayer = "p1"
    sLow.priorityPlayer = "p1"
    const oppBlocker = putSpirit(sLow, "p2", VANILLA, 1) // コスト1（破壊される側を別に置く）
    putSpirit(sLow, "p2", VANILLA, 1)
    assert(handleAction(sLow, "p1", { type: "attack", instanceId: lowHost.instanceId }) === null, "BP10000合体アタック")
    assert(sLow.players.p2.field.spirits.length === 1, "動く：BP10000なのでコスト4以下を破壊できた")
    assert(handleAction(sLow, "p2", { type: "pass" }) === null, "フラッシュ1パス(p2)")
    assert(handleAction(sLow, "p1", { type: "pass" }) === null, "フラッシュ1パス(p1)")
    const remaining = sLow.players.p2.field.spirits[0]!
    assert(handleAction(sLow, "p2", { type: "block", instanceId: remaining.instanceId }) === null, "動く：BP20000未満ならソウルコア無しでもブロックできる")
    void oppBlocker
}

summary()
console.log("すべてのチェックに合格しました 🎉（part1469）")
