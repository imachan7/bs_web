// smoke パート1492（BSC20_24 u13：BSC22-026〜BSC22-033 の動作・非動作とソウルコア場面。docs/design/BSC20_24_PLAN_BSC22_purple.md）
import {
    assert,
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
import { validateDeckCards } from "../../server/src/logic/GameState"

const FOGGER = "BSC22-026" // フォッガー（紫・コスト0・バニラ）
const OLD_FOGGER = "BS01-026" // 旧フォッガー（同名3枚上限確認用）
const WILL_ORB = "BSC22-027" // ウィル・オーブ（紫・コスト1・Lv1強制アタック）
const SKULL_DEVIL = "BSC22-028" // スカルデビル（紫・コスト1・バニラ）
const RIB_REAPER = "BSC22-029" // リブ・リーパー（紫・コスト2・自赤シンボルでBP+8000）
const GRIP_HANDS = "BSC22-030" // グリプ・ハンズ（紫・コスト3・召喚時1ドロー＋ソウルコア支払いでコア1個相手スピリット破壊）
const DEATH_HADES = "BSC22-031" // デス・ハーデス（紫・コスト3・バニラ）
const GAULUM = "BSC22-032" // ガウルム（紫・コスト3・Lv2破壊時相手スピリットコア2個リザーブ＆手札戻り）
const DISASTER = "BSC22-033" // ディザスター（紫・コスト3・Lv2・Lv3強制アタック）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・バニラ）
const RED_NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・赤シンボル）
const RED_ULT = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・究極シンボル）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(FOGGER).name === "フォッガー" && getCard(FOGGER).cost === 0, "BSC22-026はフォッガー")
    assert(getCard(OLD_FOGGER).name === "フォッガー", "BS01-026は同名フォッガー")
    assert(getCard(WILL_ORB).name === "ウィル・オーブ" && getCard(WILL_ORB).cost === 1, "BSC22-027はウィル・オーブ")
    assert(getCard(SKULL_DEVIL).name === "スカルデビル" && getCard(SKULL_DEVIL).cost === 1, "BSC22-028はスカルデビル")
    assert(getCard(RIB_REAPER).name === "リブ・リーパー" && getCard(RIB_REAPER).cost === 2, "BSC22-029はリブ・リーパー")
    assert(getCard(GRIP_HANDS).name === "グリプ・ハンズ" && getCard(GRIP_HANDS).cost === 3, "BSC22-030はグリプ・ハンズ")
    assert(getCard(DEATH_HADES).name === "デス・ハーデス" && getCard(DEATH_HADES).cost === 3, "BSC22-031はデス・ハーデス")
    assert(getCard(GAULUM).name === "ガウルム" && getCard(GAULUM).cost === 3, "BSC22-032はガウルム")
    assert(getCard(DISASTER).name === "ディザスター" && getCard(DISASTER).cost === 3, "BSC22-033はディザスター")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002はロクケラトプス")
    assert(getCard(RED_NEXUS).name === "燃えさかる戦場" && getCard(RED_NEXUS).type === "nexus", "BS01-098は赤ネクサス")
    assert(getCard(RED_ULT).name === "アルティメット・ドラグサウルス" && getCard(RED_ULT).type === "ultimate", "BS24-058は赤アルティメット")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 10
    s.players.p2.reserve = 10
    s.players.p1.deck = Array.from({ length: 40 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 40 }, () => VANILLA)
    return s
}

function putSpirit(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.spirits.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putUltimate(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.ultimates.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 0) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

console.log("=== 1. BSC22-026/028/031: バニラ召喚と同名3枚上限 ===")
{
    const s = game("vanilla")
    s.players.p1.hand = [FOGGER]
    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null && s.players.p1.field.spirits.some((sp) => sp.cardId === FOGGER), "フォッガーはコスト0で召喚できる")

    const err4 = validateDeckCards({ [FOGGER]: 2, [OLD_FOGGER]: 2, [VANILLA]: 3, [SKULL_DEVIL]: 3, [DEATH_HADES]: 3, [WILL_ORB]: 3, [RIB_REAPER]: 3, [GRIP_HANDS]: 3, [GAULUM]: 3, [DISASTER]: 3, "BS01-001": 3, "BS01-003": 3, "BS01-004": 3, "BS01-005": 3 })
    assert(err4 !== null && err4.includes("フォッガー"), "新旧フォッガー合計4枚のデッキは作れない")
}

console.log("=== 2. BSC22-027/033: 強制アタック（該当Lvで動き、非該当Lv・疲労で動かない） ===")
{
    const s1 = game("will_orb_lv1")
    putSpirit(s1, "p1", WILL_ORB, 1)
    assert(handleAction(s1, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s1, "p1", { type: "endTurn" }) !== null, "ウィル・オーブLv1回復状態ではアタックステップを終えられない")

    const s2 = game("will_orb_lv2")
    putSpirit(s2, "p1", WILL_ORB, 3)
    assert(handleAction(s2, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s2, "p1", { type: "endTurn" }) === null, "ウィル・オーブLv2ではアタックせず終えられる")

    const s3 = game("disaster_lv2")
    const d = putSpirit(s3, "p1", DISASTER, 3)
    assert(handleAction(s3, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s3, "p1", { type: "endTurn" }) !== null, "ディザスターLv2回復状態では終えられない")
    d.isRested = true
    assert(handleAction(s3, "p1", { type: "endTurn" }) === null, "ディザスター疲労状態では終えられる")

    const s4 = game("disaster_lv1")
    putSpirit(s4, "p1", DISASTER, 1)
    assert(handleAction(s4, "p1", { type: "nextPhase" }) === null, "アタックステップへ")
    assert(handleAction(s4, "p1", { type: "endTurn" }) === null, "ディザスターLv1では終えられる")
}

console.log("=== 3. BSC22-029: リブ・リーパー（自赤シンボルでBP+8000／非赤シンボル・相手赤シンボルでは不変） ===")
{
    const s = game("rib_reaper")
    const reaper = putSpirit(s, "p1", RIB_REAPER, 1)
    assert(effectiveBp(s, "p1", reaper) === 2000, "赤シンボル無しでは素のBP2000")

    // 相手フィールドの赤シンボルでは上がらない
    putNexus(s, "p2", RED_NEXUS, 0)
    assert(effectiveBp(s, "p1", reaper) === 2000, "相手の赤シンボルでは上がらない")

    // 赤いカードだが究極シンボル（赤シンボルではない）では上がらない
    putUltimate(s, "p1", RED_ULT, 1)
    assert(effectiveBp(s, "p1", reaper) === 2000, "赤アルティメット（究極シンボル）だけでは上がらない")

    // 自分の赤ネクサス（赤シンボル）があればBP+8000
    const nx = putNexus(s, "p1", RED_NEXUS, 0)
    assert(effectiveBp(s, "p1", reaper) === 10000, "自分の赤シンボル持ちネクサスがあるとBP+8000（10000）")

    // ネクサスが場を離れると戻る
    s.players.p1.field.nexuses = s.players.p1.field.nexuses.filter((n) => n.instanceId !== nx.instanceId)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", reaper) === 2000, "赤シンボル持ちが場を離れるとBP2000に戻る")
}

console.log("=== 4. BSC22-030: グリプ・ハンズ（ソウルコア支払いで1ドロー＋コア1個相手スピリット破壊） ===")
{
    // 動く：ソウルコアを含む支払いで召喚→1ドロー＋コア1個相手スピリット破壊（コア2個・アルティメットは残る）
    const s = game("grip_soul")
    enableSoulCore(s)
    s.players.p1.hand = [GRIP_HANDS]
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 2)
    const oppUlt = putUltimate(s, "p2", RED_ULT, 1)
    const deckBefore = s.players.p1.deck.length

    const err = handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: true })
    assert(err === null, "ソウルコア支払いでグリプ・ハンズを召喚できる")
    assert(s.players.p1.deck.length === deckBefore - 1 && s.players.p1.hand.length === 1, "1枚ドローする")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "コア1個の相手スピリットが破壊される")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "コア2個の相手スピリットは破壊されない")
    assert(s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "コア1個の相手アルティメットは破壊されない")

    // 動かない：ソウルコアを使わない召喚では1ドローのみ
    const s2 = game("grip_no_soul")
    enableSoulCore(s2)
    s2.players.p1.hand = [GRIP_HANDS]
    const oppTarget = putSpirit(s2, "p2", VANILLA, 1)
    const err2 = handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1, paySoulCoreFromReserve: false })
    assert(err2 === null, "ソウルコア未使用で召喚できる")
    assert(s2.players.p1.hand.length === 1, "ソウルコア未使用でも1枚ドローはする")
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === oppTarget.instanceId), "ソウルコア未使用ならコア1個の相手スピリットは破壊されない")
}

console.log("=== 5. BSC22-032: ガウルム（Lv2破壊時コア2個リザーブ＆手札戻り／Q11731消滅・ソウルコア選択・Lv1不発） ===")
{
    // 動く：Lv2破壊で相手スピリット2体（1個＋2個）から1個ずつ除去→1個の個体は消滅（Q11731）、ガウルムは手札へ
    const s = game("gaulum_lv2")
    const g = putSpirit(s, "p1", GAULUM, 3) // Lv2
    const opp1 = putSpirit(s, "p2", VANILLA, 1)
    const opp2 = putSpirit(s, "p2", VANILLA, 2)
    const oppUlt = putUltimate(s, "p2", RED_ULT, 2)
    const oppNx = putNexus(s, "p2", RED_NEXUS, 2)
    const oppResBefore = s.players.p2.reserve

    destroySpirit(s, "p1", g.instanceId, "destroy")
    assert(s.players.p1.hand.includes(GAULUM), "Lv2で破壊されたガウルムは自分の手札に戻る")
    assert(!s.players.p1.trashCards.includes(GAULUM), "トラッシュには残らない")
    assert(s.players.p2.reserve === oppResBefore + 2, "相手スピリットからコア2個が相手リザーブへ移る")
    assert(oppUlt.cores === 2 && oppNx.cores === 2, "相手のアルティメット・ネクサスのコアは取られない")
    const remainingCores = (s.players.p2.field.spirits.find((sp) => sp.instanceId === opp1.instanceId)?.cores ?? 0)
        + (s.players.p2.field.spirits.find((sp) => sp.instanceId === opp2.instanceId)?.cores ?? 0)
    assert(remainingCores === 1, "相手スピリットの合計コアが3→1になり、0個になった個体は消滅する（Q11731）")

    // ソウルコア乗せ相手スピリットに対する対話確認（相手がソウルコアを含めるか選ぶ）
    const sSoul = game("gaulum_soul_interactive", true)
    enableSoulCore(sSoul)
    const gSoul = putSpirit(sSoul, "p1", GAULUM, 3)
    const oppSoul = putSpirit(sSoul, "p2", VANILLA, 3)
    sSoul.players.p2.soulCore = { zone: "instance", instanceId: oppSoul.instanceId }
    destroySpirit(sSoul, "p1", gSoul.instanceId, "destroy")
    assert(sSoul.pendingChoice?.kind === "option" && sSoul.pendingChoice.pid === "p2", "ソウルコアの乗った相手スピリットでは相手に含めるか確認する")
    const optNo = sSoul.pendingChoice?.kind === "option" ? sSoul.pendingChoice.options?.find((o) => o.includes("含めない") || o.includes("残す")) ?? sSoul.pendingChoice.options?.[1] : undefined
    assert(optNo !== undefined, "含めない選択肢がある")
    const errAns = handleAction(sSoul, "p2", { type: "resolveChoice", option: optNo ?? "" })
    assert(errAns === null, "相手の選択に答えられる")
    assert(oppSoul.cores === 1 && sSoul.players.p2.soulCore?.zone === "instance" && sSoul.players.p2.soulCore.instanceId === oppSoul.instanceId, "含めないを選べばソウルコアが残り通常コア2個だけ移る")
    assert(sSoul.players.p1.hand.includes(GAULUM), "再開後にガウルムが手札に戻る")

    // 動かない：Lv1破壊では不発でトラッシュへ
    const sLv1 = game("gaulum_lv1")
    const gLv1 = putSpirit(sLv1, "p1", GAULUM, 1) // Lv1
    const oppStay = putSpirit(sLv1, "p2", VANILLA, 2)
    destroySpirit(sLv1, "p1", gLv1.instanceId, "destroy")
    assert(!sLv1.players.p1.hand.includes(GAULUM) && sLv1.players.p1.trashCards.includes(GAULUM), "Lv1破壊では手札に戻らずトラッシュへ")
    assert(oppStay.cores === 2, "Lv1破壊では相手スピリットのコアは動かない")

    // 相手スピリットが0体でもLv2破壊で手札に戻る
    const sEmpty = game("gaulum_empty")
    const gEmpty = putSpirit(sEmpty, "p1", GAULUM, 3)
    destroySpirit(sEmpty, "p1", gEmpty.instanceId, "destroy")
    assert(sEmpty.players.p1.hand.includes(GAULUM), "相手スピリットがいなくてもLv2破壊で手札に戻る")
}

console.log("すべてのチェックに合格しました 🎉（part1492）")
