// smoke パート2253（CB09-014・038・039・042 ＋ F0911-4・F0911-9・F0911-12。docs/design/CB0911_PLAN_basic.md）
import {
    assert,
    createGame,
    createInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart,
    takeLifeAndResolve,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { countAuraCounter } from "../../shared/rules/bp"

const DECADE_GHOST = "CB09-014" // ディケイドゴースト（赤・コスト4・軽減赤2紫1）
const KAZARI_FULL = "CB09-038" // カザリ（完全体）（紫・コスト6）
const MEZOOL_FULL = "CB09-039" // メズール（完全体）（紫・コスト6）
const UVA_FULL = "CB09-042" // ウヴァ（完全体）（紫・コスト7）
const KAZARI = "CB08-024" // カザリ（紫・コスト5・Lv2アタック時回収あり）
const MEZOOL = "CB08-022" // メズール（紫・コスト5）
const UVA = "CB08-028" // ウヴァ（紫・コスト6）
const CELL_MEDAL = "CB08-077" // セルメダル（紫・マジック）
const CHANGE_SHAUTA = "CB08-060" // 仮面ライダーオーズ シャウタ コンボ（【チェンジ：コスト4[青][青]】・CB08-060-e1）
const CHANGE3 = "CB04-003" // コスト3【チェンジ】（CB04-003-e1）
const DAHLIA = "BS49-X05" // 神華霊姫ダリア・ムーンワルツ（手札/手元コスト4以下使用の無効化）
const MAGIC4 = "BS38-073" // リアクティブバリア（マジック・コスト4）
const MAGIC5 = "BS01-130" // チェンジングコア（マジック・コスト5）
const ARMOR_PURPLE = "BS02-045" // 装甲機竜ファーブニル（白・Lv1【装甲：紫】）
const GRANDWALKER = "SD51-CP01" // ヴィオレ魔ゐ -魔族side-（創界神ネクサス）
const NEXUS = "BS01-104" // 千本槍の古戦場（赤・ネクサス）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(DECADE_GHOST).name === "ディケイドゴースト" && getCard(DECADE_GHOST).cost === 4, "CB09-014")
    assert(getCard(KAZARI_FULL).name === "カザリ（完全体）" && getCard(KAZARI_FULL).type === "spirit", "CB09-038")
    assert(getCard(MEZOOL_FULL).name === "メズール（完全体）" && getCard(MEZOOL_FULL).type === "spirit", "CB09-039")
    assert(getCard(UVA_FULL).name === "ウヴァ（完全体）" && getCard(UVA_FULL).type === "spirit", "CB09-042")
    assert(getCard(KAZARI).name === "カザリ", "CB08-024")
    assert(getCard(MEZOOL).name === "メズール", "CB08-022")
    assert(getCard(UVA).name === "ウヴァ", "CB08-028")
    assert(getCard(CELL_MEDAL).name === "セルメダル" && getCard(CELL_MEDAL).type === "magic", "CB08-077")
    assert(getCard(ARMOR_PURPLE).name === "装甲機竜ファーブニル", "BS02-045")
    assert(getCard(GRANDWALKER).name === "ヴィオレ魔ゐ -魔族side-" && getCard(GRANDWALKER).nexusKind === "grandwalker", "SD51-CP01")
    assert(getCard(NEXUS).name === "千本槍の古戦場" && getCard(NEXUS).type === "nexus", "BS01-104")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "BS24-058")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "purple" })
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGrandwalker(s: GameState, pid: PlayerId, cardId: string, cores = 0): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putFieldMagic(s: GameState, pid: PlayerId, cardId: string): ReturnType<typeof createInstance> {
    const inst = createInstance(cardId, s.turn, 0)
    s.players[pid].field.magics.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. F0911-4（CB09-014-1）：自分の【チェンジ】後・軽減あり通常コストでトラッシュから召喚（対話あり） ===")
{
    const s = game("014-own-change-interactive", true)
    // 赤シンボル2つ（軽減2 → コスト4-2=2）＋維持1コア＝合計3コアで召喚できる
    const red1 = putSpirit(s, "p1", VANILLA, 1)
    putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = [DECADE_GHOST]
    s.players.p1.hand = [CHANGE_SHAUTA]
    // チェンジコスト4＋召喚コスト2＋維持1＝7コア
    s.players.p1.reserve = 7
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: red1.instanceId }) === null, "赤1でアタック")
    // フラッシュは防御側（p2）から。p2パスでp1へ
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-060-e1" }) === null, "p1チェンジ使用")
    // シャウタコンボは2ドロー→手札1枚破棄→入れ替え対象なしで破棄
    assert(s.pendingChoice?.kind === "card", `シャウタの手札破棄選択: ${s.pendingChoice?.kind}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", cardIndex: 0 }) === null, "手札1枚破棄")
    // 【チェンジ】効果発揮後、トラッシュの CB09-014 召喚確認が出る
    assert(s.pendingChoice?.handFreeSummon?.cardId === DECADE_GHOST && s.pendingChoice.handFreeSummon.zone === "trash", `014確認: ${s.pendingChoice?.prompt}`)
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "014を召喚する")
    // 対話ありの召喚では、支払う/置くコア数の確認が入るので答える
    while (s.pendingChoice !== null && s.pendingChoice.pid === "p1") {
        const prompt = s.pendingChoice.prompt
        const opt = s.pendingChoice.options?.[0]
        assert(handleAction(s, "p1", opt !== undefined ? { type: "resolveChoice", option: opt } : { type: "resolveChoice" }) === null, `召喚の続き: ${prompt}`)
    }
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DECADE_GHOST), "トラッシュからCB09-014が召喚された")
    assert(!s.players.p1.trashCards.includes(DECADE_GHOST), "トラッシュから減った")
    // チェンジ4コア＋召喚コスト2コア＋維持1コア＝7コア消費 → リザーブ0
    assert(s.players.p1.reserve === 0, `軽減あり通常コスト(2)＋維持(1)を支払った: reserve=${s.players.p1.reserve}`)
}

console.log("=== 2. F0911-4（CB09-014-1）：相手の【チェンジ】後でも召喚できる ===")
{
    const s = game("014-opp-change")
    const atk = putSpirit(s, "p1", VANILLA, 1)
    s.players.p1.trashCards = [DECADE_GHOST]
    s.players.p2.hand = [CHANGE3]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "p1アタック")
    assert(handleAction(s, "p2", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" }) === null, "p2チェンジ使用")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === DECADE_GHOST), "相手のチェンジ後でもp1のトラッシュからCB09-014が召喚された")
}

console.log("=== 3. F0911-4（CB09-014-1）：不発条件（コスト不足・メインステップ・無効化されたチェンジ・手札） ===")
{
    // 3a: コスト不足（軽減なし赤0・コスト4＋維持1＝5必要、リザーブ4では出ない）
    const s1 = game("014-no-cores")
    const atk = putSpirit(s1, "p1", KAZARI, 1) // 紫シンボル1 → コスト4-1=3、維持1＝4必要
    s1.players.p1.trashCards = [DECADE_GHOST]
    s1.players.p1.reserve = 2 // 盤面コア1＋リザーブ2＝3コア < 4コア
    s1.players.p2.hand = [CHANGE3]
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    assert(handleAction(s1, "p2", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" }) === null, "p2チェンジ")
    assert(!s1.players.p1.field.spirits.some((sp) => sp.cardId === DECADE_GHOST), "コスト不足なら召喚されない")
    assert(s1.players.p1.trashCards.includes(DECADE_GHOST), "トラッシュに残る")

    // 3b: アタックステップの外（メインステップ）では出ない
    const s2 = game("014-main-step")
    s2.players.p1.trashCards = [DECADE_GHOST]
    s2.players.p1.hand = [CHANGE_SHAUTA]
    assert(s2.phase === "main", "メインステップ")
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-060-e1" }) === null, "メインステップでチェンジ")
    assert(!s2.players.p1.field.spirits.some((sp) => sp.cardId === DECADE_GHOST), "メインステップではCB09-014は出ない")

    // 3c: 【チェンジ】を無効にされたときは出ない
    const s3 = game("014-negated-change")
    putSpirit(s3, "p1", DAHLIA, 1)
    putFieldMagic(s3, "p1", MAGIC4)
    putFieldMagic(s3, "p1", MAGIC5)
    const atk3 = putSpirit(s3, "p1", VANILLA, 1)
    s3.players.p1.trashCards = [DECADE_GHOST]
    s3.players.p2.hand = [CHANGE3]
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: atk3.instanceId }) === null, "アタック")
    assert(handleAction(s3, "p2", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" }) === null, "p2チェンジ（ダリアで無効化）")
    assert(s3.players.p1.excludedCards.length === 2, "ダリアでチェンジを無効化")
    assert(!s3.players.p1.field.spirits.some((sp) => sp.cardId === DECADE_GHOST), "無効にされたチェンジ後ではCB09-014は出ない")

    // 3d: 手札にある CB09-014 は出ない（zones: ["trash"] のみ）
    const s4 = game("014-hand-ignored")
    const atk4 = putSpirit(s4, "p1", VANILLA, 1)
    s4.players.p1.hand = [DECADE_GHOST]
    s4.players.p2.hand = [CHANGE3]
    toAttackPhase(s4)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "アタック")
    assert(handleAction(s4, "p2", { type: "useHandAbility", handIndex: 0, effectId: "CB04-003-e1" }) === null, "p2チェンジ")
    assert(!s4.players.p1.field.spirits.some((sp) => sp.cardId === DECADE_GHOST), "手札のCB09-014は召喚されない")
}

console.log("=== 4. CB09-014-2：Lv2アタック時1ドロー（Lv1ではドローしない） ===")
{
    const s = game("014-e2-lv2")
    const lv2 = putSpirit(s, "p1", DECADE_GHOST, 3)
    const handBefore = s.players.p1.hand.length
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: lv2.instanceId }) === null, "Lv2アタック")
    assert(s.players.p1.hand.length === handBefore + 1, "Lv2で1ドロー")

    const s2 = game("014-e2-lv1")
    const lv1 = putSpirit(s2, "p1", DECADE_GHOST, 1)
    const handBefore2 = s2.players.p1.hand.length
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: lv1.instanceId }) === null, "Lv1アタック")
    assert(s2.players.p1.hand.length === handBefore2, "Lv1ではドローしない")
}

console.log("=== 5. F0911-9（CB09-038-1）：「カザリ」アタック時に戻して無償召喚・コアは戻すスピリットからも払える・アタック引き継がない ===")
{
    const s = game("038-return-attacker-cores")
    const kazari = putSpirit(s, "p1", KAZARI, 1)
    s.players.p1.reserve = 0 // リザーブ0・戻すカザリのコア1のみで召喚できる（Q13720/Q13733）
    s.players.p1.hand = [KAZARI_FULL]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kazari.instanceId }) === null, "カザリでアタック")
    const full = s.players.p1.field.spirits.find((sp) => sp.cardId === KAZARI_FULL)
    assert(full !== undefined && full.cores === 1, "カザリ（完全体）がカザリのコア1で無償召喚された")
    assert(s.players.p1.hand.includes(KAZARI), "カザリは手札に戻った")
    assert(s.battle !== null && s.battle.attackerInstanceId !== full?.instanceId, "召喚したスピリットはアタックしていない（Q13722/Q13735）")
    assert(!s.players.p1.field.spirits.some((sp) => sp.instanceId === s.battle?.attackerInstanceId), "アタック中のスピリットがいないままバトルが続く")
}

console.log("=== 6. F0911-9（CB09-038-1）：対話で解決順選択・先に解決するとアタック時が出ない（Q13721/Q13734）＆不一致名では出ない ===")
{
    const s = game("038-order-first", true)
    // カザリLv2はアタック時にトラッシュの冥主を回収できる
    const kazari = putSpirit(s, "p1", KAZARI, 2)
    s.players.p1.trashCards = [UVA]
    s.players.p1.hand = [KAZARI_FULL]
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kazari.instanceId }) === null, "カザリLv2アタック")
    // ターンプレイヤーに解決順を聞く
    assert(s.pendingChoice?.kind === "option" && (s.pendingChoice.options?.length ?? 0) >= 2, `解決順の選択: ${s.pendingChoice?.options?.join(" / ")}`)
    const summonOpt = s.pendingChoice!.options!.find((o) => o.includes("カザリ（完全体）"))
    assert(summonOpt !== undefined, "選択肢にカザリ（完全体）がある")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: summonOpt! }) === null, "先にカザリ（完全体）を選ぶ")
    assert(s.pendingChoice?.handFreeSummon?.cardId === KAZARI_FULL && s.pendingChoice.handFreeSummon.returnAttackerAsCost === true, "戻して召喚の確認")
    assert(handleAction(s, "p1", { type: "resolveChoice", option: "召喚する" }) === null, "召喚する")
    // 対話ありの無償召喚は置くコア数の確認が入るので答える
    if (s.pendingChoice?.kind === "option" && s.pendingChoice.options?.[0] !== undefined) {
        const prompt = s.pendingChoice.prompt
        assert(handleAction(s, "p1", { type: "resolveChoice", option: s.pendingChoice.options[0] }) === null, `コア置き確認: ${prompt}`)
    }
    // 先に解決したので、手札に戻ったカザリのアタック時効果は出ず、トラッシュのウヴァは回収されない
    assert(s.pendingChoice === null, `カザリのアタック時効果はスキップされた: ${s.pendingChoice?.prompt}`)
    assert(s.players.p1.trashCards.includes(UVA), "カザリのアタック時は発揮せずウヴァはトラッシュのまま")

    // 不一致名：「カザリ（完全体）」のアタックでは手札の「カザリ（完全体）」は出ない
    const s2 = game("038-wrong-name")
    const atkFull = putSpirit(s2, "p1", KAZARI_FULL, 1)
    s2.players.p1.hand = [KAZARI_FULL]
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atkFull.instanceId }) === null, "カザリ（完全体）でアタック")
    assert(s2.players.p1.field.spirits.length === 1 && s2.players.p1.hand.includes(KAZARI_FULL), "名前が完全一致しないので2枚目は出ない")
}

console.log("=== 7. F0911-9（CB09-038-1）：アタック時効果で手札に加わったカードは発揮できない（Q13723/Q13736） ===")
{
    const s = game("038-added-during-attack")
    // カザリLv2はアタック時にトラッシュの系統「冥主」スピリット1体を手札に戻せる
    const kazari = putSpirit(s, "p1", KAZARI, 2)
    s.players.p1.trashCards = [KAZARI_FULL] // 宣言時点では手札に無くトラッシュにある
    s.players.p1.hand = []
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kazari.instanceId }) === null, "カザリLv2アタック")
    assert(s.players.p1.hand.includes(KAZARI_FULL), "アタック時効果でカザリ（完全体）が手札に加わった")
    assert(!s.players.p1.field.spirits.some((sp) => sp.cardId === KAZARI_FULL), "アタック時で手札に加わったカードは発揮できない")
    assert(s.players.p1.field.spirits.some((sp) => sp.instanceId === kazari.instanceId), "カザリは場に残る")
}

console.log("=== 8. CB09-038-2・038-3：相手全スピリットコア1個残し／コア2以下破壊＆回復 ===")
{
    const s = game("038-e2-e3")
    const full = putSpirit(s, "p1", KAZARI_FULL, 4) // Lv2
    const oppA = putSpirit(s, "p2", VANILLA, 3)
    const oppB = putSpirit(s, "p2", VANILLA, 1)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: full.instanceId }) === null, "Lv2カザリ（完全体）アタック")
    // e2でoppAは3→1、oppBは1のまま。e3でコア2以下1体破壊し回復
    assert(s.players.p2.field.spirits.length === 1, "e3で相手1体が破壊された")
    assert(s.players.p2.field.spirits[0]!.cores === 1, "残った相手スピリットはコア1個")
    assert(!full.isRested, "破壊したので回復した")

    // 不発：Lv1では e3 が発揮しない（破壊も回復もしない）
    const s2 = game("038-e2-lv1")
    const lv1 = putSpirit(s2, "p1", KAZARI_FULL, 1)
    const oppC = putSpirit(s2, "p2", VANILLA, 4)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: lv1.instanceId }) === null, "Lv1アタック")
    assert(oppC.cores === 1, "Lv1でもe2でコア1個になる")
    assert(lv1.isRested, "Lv1ではe3は発揮せず回復しない")
}

console.log("=== 9. CB09-039-1・039-2・039-3：メズール戻し召喚・ライフ減少でランダムハンデス・コア3以下からブロックされない ===")
{
    // 9a: メズール戻し召喚
    const s1 = game("039-e1")
    const mezool = putSpirit(s1, "p1", MEZOOL, 1)
    s1.players.p1.hand = [MEZOOL_FULL]
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: mezool.instanceId }) === null, "メズールでアタック")
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === MEZOOL_FULL) && s1.players.p1.hand.includes(MEZOOL), "メズール戻してメズール（完全体）召喚")

    // 9b: 039-3 コア3以下のスピリット/アルティメットからブロック不可・コア4からはブロック可
    const s2 = game("039-e3-block")
    const lv2 = putSpirit(s2, "p1", MEZOOL_FULL, 3) // Lv2
    const oppSp3 = putSpirit(s2, "p2", VANILLA, 3)
    const oppUlt3 = createInstance(ULTIMATE, s2.turn, 3)
    s2.players.p2.field.ultimates.push(oppUlt3)
    const oppSp4 = putSpirit(s2, "p2", VANILLA, 4)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: lv2.instanceId }) === null, "Lv2メズール（完全体）アタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppSp3.instanceId }) !== null, "コア3スピリットはブロック不可")
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppUlt3.instanceId }) !== null, "コア3アルティメットもブロック不可")
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppSp4.instanceId }) === null, "コア4スピリットはブロック可能")

    // 9c: 039-2 アタックでライフを減らしたとき相手手札1枚破棄
    const s3 = game("039-e2-life")
    const lv1 = putSpirit(s3, "p1", MEZOOL_FULL, 1)
    s3.players.p2.hand = [VANILLA, NEXUS]
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: lv1.instanceId }) === null, "メズール（完全体）アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s3, "p2", { type: "takeLife" }) === null, "p2ライフで受ける")
    assert(s3.players.p2.hand.length === 1, `ライフ減少で相手手札1枚破棄: hand=${s3.players.p2.hand.length}`)
}

console.log("=== 10. F0911-9 & F0911-12（CB09-042-1・042-2・042-3）：ウヴァ戻し召喚・セルメダル枚数以下コア破壊・Lv2お互いのスピリット/ネクサス数え＆耐性・創界神除外（Q13737） ===")
{
    // 10a: ウヴァ戻し召喚
    const s0 = game("042-e1")
    const uva = putSpirit(s0, "p1", UVA, 1)
    s0.players.p1.hand = [UVA_FULL]
    toAttackPhase(s0)
    assert(handleAction(s0, "p1", { type: "attack", instanceId: uva.instanceId }) === null, "ウヴァでアタック")
    assert(s0.players.p1.field.spirits.some((sp) => sp.cardId === UVA_FULL) && s0.players.p1.hand.includes(UVA), "ウヴァ戻してウヴァ（完全体）召喚")

    // 10b: Lv1でセルメダル0枚 → コア1個の相手スピリットも破壊できない
    const s1 = game("042-lv1-zero")
    const lv1 = putSpirit(s1, "p1", UVA_FULL, 1) // Lv1（042-3は無効）
    putNexus(s1, "p1", NEXUS, 0)
    const opp1 = putSpirit(s1, "p2", VANILLA, 1)
    assert(countAuraCounter(s1, "p1", { ownFieldName: "セルメダル" }, lv1) === 0, "Lv1ではセルメダル0枚")
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: lv1.instanceId }) === null, "Lv1アタック")
    assert(s1.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "0枚なのでコア1個のスピリットも破壊できない")

    // 10c: Lv1でも実際の「セルメダル」2枚があればコア2個以下を破壊できる（コア3個は破壊できない）
    const s2 = game("042-lv1-real-medals")
    const lv1b = putSpirit(s2, "p1", UVA_FULL, 1)
    putFieldMagic(s2, "p1", CELL_MEDAL)
    putFieldMagic(s2, "p1", CELL_MEDAL)
    const opp3 = putSpirit(s2, "p2", VANILLA, 3)
    const opp2 = putSpirit(s2, "p2", VANILLA, 2)
    assert(countAuraCounter(s2, "p1", { ownFieldName: "セルメダル" }, lv1b) === 2, "実セルメダル2枚")
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: lv1b.instanceId }) === null, "Lv1アタック（実メダル2枚）")
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "コア2個は破壊された")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp3.instanceId), "コア3個は破壊されない")

    // 10d: Lv2で、お互いのスピリット/ネクサスすべてを数えるが、装甲：紫の相手スピリットと相手創界神は数えない（Q13737）
    const s3 = game("042-lv2-count-and-immunity")
    const lv2 = putSpirit(s3, "p1", UVA_FULL, 3) // Lv2（自分スピリット1）
    putNexus(s3, "p1", NEXUS, 0) // 自分ネクサス1
    const oppTarget4 = putSpirit(s3, "p2", VANILLA, 4) // 相手スピリット1（コア4）
    putNexus(s3, "p2", NEXUS, 0) // 相手ネクサス1
    // ここまで合計4枚（lv2 + 自ネク + 相手スピ + 相手ネク）。以下2つは効果を受けないので数えない：
    putSpirit(s3, "p2", ARMOR_PURPLE, 1) // Lv1【装甲：紫】→ 数えない
    putGrandwalker(s3, "p2", GRANDWALKER, 2) // 創界神ネクサス → 数えない
    // コア5個のスピリット（装甲・創界神が数に入っていれば5以上になって破壊されてしまう）
    const oppTarget5 = putSpirit(s3, "p2", VANILLA, 5)
    // 実際は lv2(1) + 自ネク(1) + oppTarget4(1) + oppTarget5(1) + 相手ネク(1) = 5枚になるので、oppTarget5ではなくコア6で確認する
    const oppTarget6 = putSpirit(s3, "p2", VANILLA, 6)
    // lv2(1) + 自ネク(1) + oppTarget4(1) + oppTarget5(1) + oppTarget6(1) + 相手ネク(1) = 6枚
    // 装甲(1) + 創界神(1) が除外されていることを確認（入っていれば8枚になる）
    const count = countAuraCounter(s3, "p1", { ownFieldName: "セルメダル" }, lv2)
    assert(count === 6, `耐性持ち・創界神を除いた6枚だけ数える（AuraCounter共用確認）: count=${count}`)
    // コア7個を置くと合計7枚になるため、装甲・創界神抜きでちょうど7枚・コア8は破壊不可を確認
    const oppTarget8 = putSpirit(s3, "p2", VANILLA, 8)
    assert(countAuraCounter(s3, "p1", { ownFieldName: "セルメダル" }, lv2) === 7, "7枚（装甲・創界神は依然除外）")
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: lv2.instanceId }) === null, "Lv2アタック")
    // oppTarget8（コア8）は破壊されず残る（もし装甲・創界神が数に入っていれば9枚になって破壊されてしまう）
    assert(s3.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget8.instanceId), "耐性・創界神が数に入らないためコア8は破壊されない")
    // 7以下の誰か1体が破壊された
    const survivors = [oppTarget4, oppTarget5, oppTarget6].filter((sp) => s3.players.p2.field.spirits.some((x) => x.instanceId === sp.instanceId))
    assert(survivors.length === 2, `コア7以下の相手スピリット1体が破壊された: survivors=${survivors.length}`)
}

console.log("すべてのチェックに合格しました 🎉（part2253）")
