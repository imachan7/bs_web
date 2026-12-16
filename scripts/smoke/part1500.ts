// smoke パート1500（BSC20_24 u14：BSC22-034〜041。設計: docs/design/BSC20_24_PLAN_BSC22_purple.md）
import {
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    destroySpirit,
    effectiveBp,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { moveSoulCore } from "../../server/src/logic/soulCore"

const BY_PYTHON = "BSC22-034" // バイ・パイソン（紫・妖蛇・コスト3）
const BONE_GLAD = "BSC22-035" // ボーン・グラディエイター（紫・呪鬼・コスト3）
const SHA_ZOO = "BSC22-036" // シャ・ズー（紫・霊獣・コスト3）
const ILLUSIONA = "BSC22-037" // イリュージョナ（紫・霊獣・コスト4）
const SKULL_VIPER = "BSC22-038" // スケル・バイパー（紫・妖蛇・コスト4）
const DIONEMAN = "BSC22-039" // 怪人ディオネマン（紫・無魔・コスト4・バニラ）
const DARK_WITCH = "BSC22-040" // ダークウィッチ（紫・呪鬼・コスト4）
const COBRIGA = "BSC22-041" // コブライガ（紫・妖蛇・コスト4）

const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const GREEN_SP = "BS01-052" // ペリリィフ（緑・スピリット・コスト2）
const WHITE_SP = "BS01-081" // 銀燐竜ニーズホッグ（白・スピリット・コスト3）
const GREEN_ULT = "BS24-065" // アルティメット・ジガワスプ（緑・アルティメット・コスト3）
const REIJU_ULT = "BS24-061" // アルティメット・シャ・ズー（紫・霊獣・アルティメット・コスト4）
const JUKI_ULT = "BS24-062" // アルティメット・ダークウィッチ（紫・呪鬼・アルティメット・コスト5）
const YOJA_ULT = "BS24-064" // アルティメット・ケツァルカトル（紫・妖蛇・アルティメット・コスト7）
const NEXUS = "BS01-101" // 古龍の縄張り（赤・ネクサス・コスト6）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BY_PYTHON).name === "バイ・パイソン" && getCard(BY_PYTHON).type === "spirit", "BSC22-034はバイ・パイソン")
    assert(getCard(BONE_GLAD).name === "ボーン・グラディエイター" && getCard(BONE_GLAD).type === "spirit", "BSC22-035はボーン・グラディエイター")
    assert(getCard(SHA_ZOO).name === "シャ・ズー" && getCard(SHA_ZOO).type === "spirit", "BSC22-036はシャ・ズー")
    assert(getCard(ILLUSIONA).name === "イリュージョナ" && getCard(ILLUSIONA).type === "spirit", "BSC22-037はイリュージョナ")
    assert(getCard(SKULL_VIPER).name === "スケル・バイパー" && getCard(SKULL_VIPER).type === "spirit", "BSC22-038はスケル・バイパー")
    assert(getCard(DIONEMAN).name === "怪人ディオネマン" && getCard(DIONEMAN).effects.length === 0, "BSC22-039は効果なし")
    assert(getCard(DARK_WITCH).name === "ダークウィッチ" && getCard(DARK_WITCH).type === "spirit", "BSC22-040はダークウィッチ")
    assert(getCard(COBRIGA).name === "コブライガ" && getCard(COBRIGA).type === "spirit", "BSC22-041はコブライガ")
    assert(getCard(GREEN_SP).colors.includes("green") && getCard(GREEN_SP).type === "spirit", "GREEN_SPは緑スピリット")
    assert(getCard(WHITE_SP).colors.includes("white") && getCard(WHITE_SP).type === "spirit", "WHITE_SPは白スピリット")
    assert(getCard(GREEN_ULT).colors.includes("green") && getCard(GREEN_ULT).type === "ultimate", "GREEN_ULTは緑アルティメット")
    assert(getCard(REIJU_ULT).family.includes("霊獣") && getCard(REIJU_ULT).type === "ultimate", "REIJU_ULTは霊獣アルティメット")
    assert(getCard(JUKI_ULT).family.includes("呪鬼") && getCard(JUKI_ULT).type === "ultimate", "JUKI_ULTは呪鬼アルティメット")
    assert(getCard(YOJA_ULT).family.includes("妖蛇") && getCard(YOJA_ULT).type === "ultimate", "YOJA_ULTは妖蛇アルティメット")
    assert(getCard(NEXUS).type === "nexus", "NEXUSはネクサス")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "purple" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    enableSoulCore(s)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1, rested = false): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    inst.isRested = rested
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putSoulOn(s: GameState, pid: PlayerId, inst: ReturnType<typeof createInstance>): void {
    moveSoulCore(s.players[pid], { zone: "instance", instanceId: inst.instanceId })
    refreshLevelAsOverrides(s)
}

function putSoulInTrash(s: GameState, pid: PlayerId): void {
    moveSoulCore(s.players[pid], { zone: "trash" })
}

console.log("=== 1. BSC22-034 バイ・パイソン：ソウルコアをトラッシュに置いて2枚ドロー（対話あり・消滅しながら・動かない場面） ===")
{
    // 動く：通常コア1＋ソウルコア1でアタック → 対話で発動を選び2枚ドロー
    const s = game("034_ok", true)
    const me = putSpirit(s, "p1", BY_PYTHON, 1)
    putSoulOn(s, "p1", me)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.pendingChoice?.kind === "option", "034: 発動確認が出る")
    const yes = s.pendingChoice?.kind === "option" ? (s.pendingChoice.options?.[0] ?? "") : ""
    handleAction(s, "p1", { type: "resolveChoice", option: yes })
    assert(s.players.p1.hand.length === handBefore + 2, "034: 2枚ドローする")
    assert(s.players.p1.soulCore?.zone === "trash", "034: ソウルコアがトラッシュに置かれる")
    assert(me.cores === 1, "034: 通常コア1個が残る")
    assert(assertSoulCoreConsistent(s) === null, "034: ソウルコア整合性OK")
}
{
    // 動く：ソウルコア1個だけで消滅しながらでも2枚ドロー
    const s = game("034_vanish", true)
    const me = putSpirit(s, "p1", BY_PYTHON, 0)
    putSoulOn(s, "p1", me)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.pendingChoice?.kind === "option", "034消滅: 発動確認が出る")
    const yes = s.pendingChoice?.kind === "option" ? (s.pendingChoice.options?.[0] ?? "") : ""
    handleAction(s, "p1", { type: "resolveChoice", option: yes })
    assert(s.players.p1.hand.length === handBefore + 2, "034消滅: 消滅しながらでも2枚ドローする")
    assert(s.players.p1.soulCore?.zone === "trash", "034消滅: ソウルコアはトラッシュへ")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === me.instanceId), "034消滅: コア0になり消滅する")
    assert(assertSoulCoreConsistent(s) === null, "034消滅: ソウルコア整合性OK")
}
{
    // 動かない：確認を断る → ソウルコア残り、引かない
    const s = game("034_decline", true)
    const me = putSpirit(s, "p1", BY_PYTHON, 1)
    putSoulOn(s, "p1", me)
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    assert(s.pendingChoice?.kind === "option", "034断る: 発動確認が出る")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(s.players.p1.hand.length === handBefore, "034断る: 引かない")
    assert(s.players.p1.soulCore?.zone === "instance" && s.players.p1.soulCore.instanceId === me.instanceId, "034断る: ソウルコアが残る")
}
{
    // 動かない：ソウルコアが無い／デッキが1枚（COST_MODEL §1）
    const s1 = game("034_nosoul", true)
    const me1 = putSpirit(s1, "p1", BY_PYTHON, 2)
    handleAction(s1, "p1", { type: "nextPhase" })
    handleAction(s1, "p1", { type: "attack", instanceId: me1.instanceId })
    assert(s1.pendingChoice === null, "034ソウル無し: 発動確認が出ない")

    const s2 = game("034_lowdeck", true)
    s2.players.p1.deck = [VANILLA]
    const me2 = putSpirit(s2, "p1", BY_PYTHON, 1)
    putSoulOn(s2, "p1", me2)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: me2.instanceId })
    assert(s2.pendingChoice === null, "034デッキ1枚: COST_MODEL §1により不発（確認が出ない）")
    assert(s2.players.p1.soulCore?.zone === "instance" && s2.players.p1.soulCore.instanceId === me2.instanceId, "034デッキ1枚: ソウルコアが動かない")
}

console.log("=== 2. BSC22-035 ボーン・グラディエイター：緑・白スピリットからブロックされない ===")
{
    const s = game("035_block")
    const atk = putSpirit(s, "p1", BONE_GLAD, 6) // Lv3
    const oppGreen = putSpirit(s, "p2", GREEN_SP, 1)
    const oppWhite = putSpirit(s, "p2", WHITE_SP, 1)
    const oppGreenUlt = putUltimate(s, "p2", GREEN_ULT, 1)
    const oppPurple = putSpirit(s, "p2", DIONEMAN, 1)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId })
    handleAction(s, "p2", { type: "pass" })
    handleAction(s, "p1", { type: "pass" })

    const rGreen = handleAction(s, "p2", { type: "block", instanceId: oppGreen.instanceId })
    assert(rGreen !== null, "035: 緑スピリットはブロックできない")
    const rWhite = handleAction(s, "p2", { type: "block", instanceId: oppWhite.instanceId })
    assert(rWhite !== null, "035: 白スピリットはブロックできない")
    const rUlt = handleAction(s, "p2", { type: "block", instanceId: oppGreenUlt.instanceId })
    assert(rUlt === null, "035: 緑アルティメットはブロックできる")

    // 別ゲームで紫スピリットのブロックも確認
    const s2 = game("035_purple")
    const atk2 = putSpirit(s2, "p1", BONE_GLAD, 1)
    const oppP = putSpirit(s2, "p2", DIONEMAN, 1)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId })
    handleAction(s2, "p2", { type: "pass" })
    handleAction(s2, "p1", { type: "pass" })
    const rPurple = handleAction(s2, "p2", { type: "block", instanceId: oppP.instanceId })
    assert(rPurple === null, "035: 紫スピリットはブロックできる")
    assert(oppPurple.instanceId !== "", "035: 参照確認")
}

console.log("=== 3. BSC22-036 シャ・ズー：破壊時（トラッシュにソウルコア無し＝2体まで疲労／有り＝コア2個除去） ===")
{
    // 動く：トラッシュにソウルコア無し → 2体いる盤面で1体だけ選んで疲労できる（Q11732）
    const s = game("036_exhaust", true)
    const me = putSpirit(s, "p1", SHA_ZOO, 1)
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 1)
    destroySpirit(s, "p1", me.instanceId)
    assert(s.pendingChoice?.kind === "target", "036疲労: 1体目の対象選択が出る")
    handleAction(s, "p1", { type: "resolveChoice", instanceId: opp1.instanceId })
    assert(s.pendingChoice?.kind === "target" && s.pendingChoice.optional === true, "036疲労: 2体目はスキップ可能")
    handleAction(s, "p1", { type: "resolveChoice" })
    assert(opp1.isRested === true && opp2.isRested === false, "036疲労: 相手1体だけ疲労させる（Q11732）")
}
{
    // 動く：トラッシュにソウルコア有り → 代わりに相手スピリットのコア2個をリザーブへ、0個で消滅（Q11733）
    const s = game("036_cores")
    const me = putSpirit(s, "p1", SHA_ZOO, 1)
    putSoulInTrash(s, "p1")
    const opp1 = putSpirit(s, "p2", VANILLA, 2)
    const oppReserveBefore = s.players.p2.reserve
    destroySpirit(s, "p1", me.instanceId)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "036コア: コア0になった相手スピリットが消滅（Q11733）")
    assert(s.players.p2.reserve === oppReserveBefore + 2, "036コア: 相手リザーブにコア2個が置かれる")
}
{
    // 動かない：トラッシュにソウルコア有りで相手スピリット0体 → 疲労に切り替わらない
    const s = game("036_no_fallback")
    const me = putSpirit(s, "p1", SHA_ZOO, 1)
    const ally = putSpirit(s, "p1", VANILLA, 1)
    putSoulInTrash(s, "p1")
    destroySpirit(s, "p1", me.instanceId)
    assert(ally.isRested === false, "036切替なし: 相手スピリットが無くても疲労には戻らない")
}

console.log("=== 4. BSC22-037 イリュージョナ：ソウルコアで霊獣BP+5000＆Lv2指定アタック ===")
{
    const s = game("037_bp")
    const me = putSpirit(s, "p1", ILLUSIONA, 1) // Lv1 BP4000
    const allyReiju = putSpirit(s, "p1", SHA_ZOO, 1) // Lv1 BP2000 霊獣
    const allyUlt = putUltimate(s, "p1", REIJU_ULT, 1) // Lv3 BP4000 霊獣アルティメット
    const oppReiju = putSpirit(s, "p2", SHA_ZOO, 1) // 相手の霊獣
    assert(effectiveBp(s, "p1", me) === 4000, "037: ソウルコア無しはBP4000")
    assert(effectiveBp(s, "p1", allyReiju) === 2000, "037: ソウルコア無しで味方霊獣BP2000")

    putSoulOn(s, "p1", me) // cores=2 (Lv2 BP5000 + 5000 = 10000)
    assert(effectiveBp(s, "p1", me) === 10000, "037: ソウルコア有りで自身もBP+5000（Q11734）")
    assert(effectiveBp(s, "p1", allyReiju) === 7000, "037: 味方霊獣スピリットがBP+5000")
    assert(effectiveBp(s, "p1", allyUlt) === 4000, "037: 自分の霊獣アルティメットは上がらない")
    assert(effectiveBp(s, "p2", oppReiju) === 2000, "037: 相手の霊獣は上がらない")
}
{
    // 節2：指定アタック（Lv2 動く／回復・アルティメット・Lv1 動かない）
    const s = game("037_direct")
    const meLv2 = putSpirit(s, "p1", ILLUSIONA, 2)
    const meLv1 = putSpirit(s, "p1", ILLUSIONA, 1)
    const oppRested = putSpirit(s, "p2", VANILLA, 1, true)
    const oppActive = putSpirit(s, "p2", VANILLA, 1, false)
    const oppRestedUlt = putUltimate(s, "p2", GREEN_ULT, 1, true)
    handleAction(s, "p1", { type: "nextPhase" })

    assert(handleAction(s, "p1", { type: "attack", instanceId: meLv1.instanceId, targetSpiritInstanceId: oppRested.instanceId }) !== null, "037指定: Lv1では指定不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: meLv2.instanceId, targetSpiritInstanceId: oppActive.instanceId }) !== null, "037指定: 回復状態は指定不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: meLv2.instanceId, targetSpiritInstanceId: oppRestedUlt.instanceId }) !== null, "037指定: 疲労アルティメットは指定不可")
    assert(handleAction(s, "p1", { type: "attack", instanceId: meLv2.instanceId, targetSpiritInstanceId: oppRested.instanceId }) === null, "037指定: Lv2で疲労スピリットを指定アタックできる")
}

console.log("=== 5. BSC22-038 スケル・バイパー：召喚時1ドロー＆ソウルコアで妖蛇BP+5000 ===")
{
    const s = game("038_all")
    s.players.p1.hand = [SKULL_VIPER]
    const allyYoja = putSpirit(s, "p1", BY_PYTHON, 1) // 妖蛇 BP2000
    const allyUlt = putUltimate(s, "p1", YOJA_ULT, 1) // 妖蛇アルティメット BP12000
    const handBefore = s.players.p1.hand.length
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(s.players.p1.hand.length === handBefore, "038召喚時: 1枚消費し1枚ドローして手札枚数が同じ")
    const me = s.players.p1.field.spirits.find((sp) => sp.cardId === SKULL_VIPER)!
    // 非対話召喚でソウルコアが自動配置されているため、まず乗った状態を確認し、外してBPが戻ることを確認する
    assert(effectiveBp(s, "p1", me) === 8000, "038: ソウルコア有りで自身BP+5000（Q11735）")
    assert(effectiveBp(s, "p1", allyYoja) === 7000, "038: 味方妖蛇スピリットBP+5000")
    assert(effectiveBp(s, "p1", allyUlt) === 12000, "038: 味方妖蛇アルティメットは上がらない")
    me.cores += 1
    moveSoulCore(s.players.p1, { zone: "reserve" }, me)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", me) === 3000, "038: ソウルコアが外れるとBP3000に戻る")
    assert(effectiveBp(s, "p1", allyYoja) === 2000, "038: ソウルコアが外れると味方妖蛇もBP2000に戻る")
}

console.log("=== 6. BSC22-039 怪人ディオネマン：効果なし ===")
{
    const s = game("039_vanilla")
    s.players.p1.hand = [DIONEMAN]
    const r = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(r === null && s.players.p1.field.spirits.some((sp) => sp.cardId === DIONEMAN), "039: 通常どおり召喚できる")
}

console.log("=== 7. BSC22-040 ダークウィッチ：ソウルコアで呪鬼BP+5000＆Lv2疲労スピリット破壊 ===")
{
    const s = game("040_bp")
    const me = putSpirit(s, "p1", DARK_WITCH, 1) // Lv1 BP1000
    const allyJuki = putSpirit(s, "p1", BONE_GLAD, 1) // 呪鬼 BP2000
    const allyUlt = putUltimate(s, "p1", JUKI_ULT, 1) // 呪鬼アルティメット BP9000
    assert(effectiveBp(s, "p1", me) === 1000, "040: ソウルコア無しはBP1000")
    putSoulOn(s, "p1", me)
    assert(effectiveBp(s, "p1", me) === 6000, "040: ソウルコア有りで自身BP+5000（Q11736）")
    assert(effectiveBp(s, "p1", allyJuki) === 7000, "040: 味方呪鬼スピリットBP+5000")
    assert(effectiveBp(s, "p1", allyUlt) === 9000, "040: 味方呪鬼アルティメットは上がらない")
}
{
    // 節2 動く：Lv2アタック時に相手の疲労スピリット破壊（対話ありで相手を選ぶ）
    const s = game("040_destroy_opp", true)
    const me = putSpirit(s, "p1", DARK_WITCH, 3) // Lv2
    const oppRested = putSpirit(s, "p2", VANILLA, 1, true)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: me.instanceId })
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: oppRested.instanceId })
    }
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "040破壊: 相手の疲労スピリットを破壊する")
}
{
    // 節2 動かない：Lv1では発揮しない／疲労アルティメット・回復スピリットは破壊しない
    const s = game("040_no_destroy")
    const meLv1 = putSpirit(s, "p1", DARK_WITCH, 1)
    const oppRested = putSpirit(s, "p2", VANILLA, 1, true)
    handleAction(s, "p1", { type: "nextPhase" })
    handleAction(s, "p1", { type: "attack", instanceId: meLv1.instanceId })
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppRested.instanceId), "040破壊: Lv1では発揮しない")

    const s2 = game("040_no_ult")
    const meLv2 = putSpirit(s2, "p1", DARK_WITCH, 3)
    const oppActive = putSpirit(s2, "p2", VANILLA, 1, false)
    const oppRestedUlt = putUltimate(s2, "p2", GREEN_ULT, 1, true)
    handleAction(s2, "p1", { type: "nextPhase" })
    handleAction(s2, "p1", { type: "attack", instanceId: meLv2.instanceId })
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppActive.instanceId), "040破壊: 回復スピリットは破壊しない")
    assert(s2.players.p2.field.ultimates.some((u) => u.instanceId === oppRestedUlt.instanceId), "040破壊: 疲労アルティメットは破壊しない")
}

console.log("=== 8. BSC22-041 コブライガ：召喚時に相手のスピリット/アルティメット1体のコアを1個にする ===")
{
    // 動く：コア4個の相手アルティメットを1個にする
    const s = game("041_ult")
    s.players.p1.hand = [COBRIGA]
    const oppUlt = putUltimate(s, "p2", GREEN_ULT, 4)
    const oppReserveBefore = s.players.p2.reserve
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(oppUlt.cores === 1, "041: 相手アルティメットのコアが1個になる")
    assert(s.players.p2.reserve === oppReserveBefore + 3, "041: 取り除いた3個が相手リザーブへ")
}
{
    // 動く（対話あり・ソウルコア）：ソウルコア＋通常コア2個の相手スピリット → 相手が含めないを選ぶとソウルコア1個が残る
    const s = game("041_soul", true)
    s.players.p1.hand = [COBRIGA]
    const oppSp = putSpirit(s, "p2", VANILLA, 2)
    putSoulOn(s, "p2", oppSp) // 計3個（ソウルコア1＋通常2）
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    // 候補1体でも対話ありなら対象選択 or ソウルコア確認が来る
    if (s.pendingChoice?.kind === "target") {
        handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId })
    }
    assert(s.pendingChoice?.kind === "option" && s.pendingChoice.pid === "p2", "041ソウル: 相手がソウルコアを含めるか選ぶ")
    handleAction(s, "p2", { type: "resolveChoice", option: "[ソウルコア]は残す" })
    assert(oppSp.cores === 1, "041ソウル: 相手スピリットのコアが1個になる")
    assert(s.players.p2.soulCore?.zone === "instance" && s.players.p2.soulCore.instanceId === oppSp.instanceId, "041ソウル: ソウルコアだけ残せる")
    assert(assertSoulCoreConsistent(s) === null, "041ソウル: ソウルコア整合性OK")
}
{
    // 動かない：自分スピリット・相手ネクサス・コア1個の相手スピリットは動かない
    const s = game("041_noop")
    s.players.p1.hand = [COBRIGA]
    const ownSp = putSpirit(s, "p1", VANILLA, 3)
    const oppSp1 = putSpirit(s, "p2", VANILLA, 1)
    const oppNexus = createInstance(NEXUS, s.turn, 3)
    s.players.p2.field.nexuses.push(oppNexus)
    handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(ownSp.cores === 3, "041対象外: 自分スピリットは動かない")
    assert(oppSp1.cores === 1, "041対象外: コア1個の相手スピリットは動かない")
    assert(oppNexus.cores === 3, "041対象外: 相手ネクサスは動かない")
}

console.log("すべてのチェックに合格しました 🎉（part1500）")
