// smoke パート2140（BS51 u11：F51-11・F51-14・F51-22 と BS51-024・BS51-060・BS51-RV001。BS51_PLAN_basic.md・Q8102・Q29881・Q8119）
import {
    act,
    assert,
    assertSoulCoreConsistent,
    createGame,
    createInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    spiritHasKeyword,
    takeLifeAndResolve,
    viewFor,
} from "./helpers"
import { hasHeavyArmorAgainst } from "../../shared/rules/armor"
import type { GameState, PlayerId } from "./helpers"

const BS51_024 = "BS51-024" // 冥府貴族ミュジニー夫人（紫・スピリット・コスト5・天渡/無魔）
const BS51_060 = "BS51-060" // クリシュナーガ・ハザール（白・スピリット・コスト10・天渡/甲竜）
const BS51_RV001 = "BS51-RV001" // 冥府三巨頭クイン・メドゥーク（紫・スピリット・コスト8・天渡/無魔/妖蛇）
const MUMA = "BS51-019" // ボーン・ジェヴォーダン（紫・スピリット・コスト3・無魔）
const VANILLA = "BS01-002" // ロクケラトプス（赤・スピリット・コスト1・バニラ）
const NEXUS = "BS01-098" // 燃えさかる戦場（赤・ネクサス・コスト3）
const ULTIMATE = "BS24-058" // アルティメット・ドラグサウルス（赤・アルティメット・コスト4）
const BURST_DRAW = "SD28-014" // 相手の手札増加後バースト
const BURST_SUMMON = "SD06-010" // 相手の召喚時発揮後バースト
const HAND_SELF_IMMUNE = "BS40-X04" // 槍煌神機ヴォーダン（手札にあるこのカードは相手の効果を受けない）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BS51_024).name === "冥府貴族ミュジニー夫人" && getCard(BS51_024).cost === 5, "BS51-024 確認")
    assert(getCard(BS51_060).name === "クリシュナーガ・ハザール" && getCard(BS51_060).cost === 10, "BS51-060 確認")
    assert(getCard(BS51_RV001).name === "冥府三巨頭クイン・メドゥーク" && getCard(BS51_RV001).cost === 8, "BS51-RV001 確認")
    assert(getCard(MUMA).name === "ボーン・ジェヴォーダン" && getCard(MUMA).family.includes("無魔"), "BS51-019 確認")
    assert(getCard(VANILLA).name === "ロクケラトプス" && getCard(VANILLA).cost === 1, "BS01-002 確認")
    assert(getCard(NEXUS).name === "燃えさかる戦場" && getCard(NEXUS).type === "nexus", "BS01-098 確認")
    assert(getCard(ULTIMATE).name === "アルティメット・ドラグサウルス" && getCard(ULTIMATE).type === "ultimate", "BS24-058 確認")
    assert(getCard(BURST_DRAW).type === "magic", "SD28-014 確認")
    assert(getCard(BURST_SUMMON).type === "spirit", "SD06-010 確認")
    assert(getCard(HAND_SELF_IMMUNE).name === "槍煌神機ヴォーダン", "BS40-X04 確認")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "purple", p2: "red" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.turnPlayer = "p1"
    s.phase = "main"
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.hand = []
    s.players.p2.hand = []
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

function passAllFlash(s: GameState): void {
    let guard = 0
    while (s.isFlashTiming && guard < 10) {
        assert(handleAction(s, s.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
        guard++
    }
}

console.log("=== 1. F51-11 & BS51-024-e1（召喚時2ドロー後、手札6枚以下なら相手バースト不可） ===")
{
    // 1a: 召喚前の手札が5枚（本体＋4枚）→召喚で4枚→2ドローで6枚（境界：6枚以下）→相手の手札増加後バースト・召喚時発揮後バーストの両方が発動できない
    for (const [label, burstCard] of [
        ["手札増加後バースト", BURST_DRAW],
        ["召喚時発揮後バースト", BURST_SUMMON],
    ] as const) {
        const s = game(`024-e1-ok-${label}`, true)
        s.players.p1.hand = [BS51_024, VANILLA, VANILLA, VANILLA, VANILLA]
        s.players.p2.burst = burstCard
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.hand.length === 6, `1a(${label}): 2ドロー後の手札が6枚`)
        assert(s.pendingChoice === null, `1a(${label}): 手札6枚以下なので相手バーストは発動できない`)
        assert(s.players.p2.burst === burstCard, `1a(${label}): 相手バーストは伏せたまま`)
    }

    // 1b: 召喚前の手札が6枚（本体＋5枚）→召喚で5枚（ドロー前は6枚以下！）→2ドローで7枚（ドロー後は7枚＞6枚）→相手バーストが発動できる
    for (const [label, burstCard] of [
        ["手札増加後バースト", BURST_DRAW],
        ["召喚時発揮後バースト", BURST_SUMMON],
    ] as const) {
        const s = game(`024-e1-ng-${label}`, true)
        s.players.p1.hand = [BS51_024, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
        s.players.p2.burst = burstCard
        act(s, "p1", { type: "summon", handIndex: 0, cores: 1 })
        assert(s.players.p1.hand.length === 7, `1b(${label}): 2ドロー後の手札が7枚`)
        assert(s.pendingChoice !== null && s.pendingChoice.pid === "p2" && s.pendingChoice.burstActivate !== undefined, `1b(${label}): ドロー後7枚なので相手バーストの発動確認が出る`)
    }
}

console.log("=== 2. BS51-024-e2（Lv3・自分のアタックステップ・無魔スピリットの効果で相手ライフ減少→相手手札3枚以上なら1枚ランダム破棄・重複しない） ===")
{
    // 2a: 働く（Lv3・自分のアタックステップ・無魔スピリットの効果でライフ減少・相手手札3枚）＋2体いても重複しない（1枚だけ破棄）
    const s = game("024-e2-ok")
    s.phase = "attack"
    putSpirit(s, "p1", BS51_024, 6)
    putSpirit(s, "p1", BS51_024, 6)
    const muma = putSpirit(s, "p1", MUMA, 1)
    s.players.p2.hand = [VANILLA, NEXUS, ULTIMATE]
    resolveAction(s, "p1", muma, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(s.players.p2.life === 4, "2a: 相手ライフが1減る")
    assert(s.players.p2.hand.length === 2, "2a: 2体いても重複せず相手手札が1枚だけ破棄される")
    assert(s.players.p2.trashCards.length === 1, "2a: 破棄した1枚がトラッシュへ")

    // 2b: 働かない（無魔スピリットのアタックによるライフ減少＝効果ではない）
    const sAtk = game("024-e2-attack")
    sAtk.phase = "attack"
    const mumaAtk = putSpirit(sAtk, "p1", BS51_024, 6)
    sAtk.players.p2.hand = [VANILLA, NEXUS, ULTIMATE]
    act(sAtk, "p1", { type: "attack", instanceId: mumaAtk.instanceId })
    passAllFlash(sAtk)
    takeLifeAndResolve(sAtk, "p2")
    assert(sAtk.players.p2.life === 4, "2b: アタックでライフ1減少")
    assert(sAtk.players.p2.hand.length === 3, "2b: アタックによるライフ減少では破棄しない")

    // 2c: 働かない（無魔を持たないスピリットの効果）
    const sNonMuma = game("024-e2-nonmuma")
    sNonMuma.phase = "attack"
    putSpirit(sNonMuma, "p1", BS51_024, 6)
    const van = putSpirit(sNonMuma, "p1", VANILLA, 1)
    sNonMuma.players.p2.hand = [VANILLA, NEXUS, ULTIMATE]
    resolveAction(sNonMuma, "p1", van, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sNonMuma.players.p2.hand.length === 3, "2c: 無魔でないスピリットの効果では破棄しない")

    // 2d: 働かない（Lv2・相手手札2枚・相手ターン）
    const sLv2 = game("024-e2-lv2")
    sLv2.phase = "attack"
    putSpirit(sLv2, "p1", BS51_024, 3)
    const mumaLv2 = putSpirit(sLv2, "p1", MUMA, 1)
    sLv2.players.p2.hand = [VANILLA, NEXUS, ULTIMATE]
    resolveAction(sLv2, "p1", mumaLv2, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sLv2.players.p2.hand.length === 3, "2d-lv2: Lv2では発揮しない")

    const sHand2 = game("024-e2-hand2")
    sHand2.phase = "attack"
    putSpirit(sHand2, "p1", BS51_024, 6)
    const mumaH2 = putSpirit(sHand2, "p1", MUMA, 1)
    sHand2.players.p2.hand = [VANILLA, NEXUS]
    resolveAction(sHand2, "p1", mumaH2, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sHand2.players.p2.hand.length === 2, "2d-hand2: 相手手札2枚以下では破棄しない")

    const sOppTurn = game("024-e2-oppturn")
    sOppTurn.turnPlayer = "p2"
    sOppTurn.phase = "attack"
    putSpirit(sOppTurn, "p1", BS51_024, 6)
    const mumaOpp = putSpirit(sOppTurn, "p1", MUMA, 1)
    sOppTurn.players.p2.hand = [VANILLA, NEXUS, ULTIMATE]
    resolveAction(sOppTurn, "p1", mumaOpp, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sOppTurn.players.p2.hand.length === 3, "2d-oppturn: 相手のアタックステップでは発揮しない")
}

console.log("=== 3. F51-14 & BS51-RV001（呪滅撃・相手アタックステップの無魔へ呪滅撃付与・ライフ減少のボイド送りとソウルコア除外） ===")
{
    // 3a: BS51-RV001-e1/e2（呪滅撃）：相手による破壊時に相手ライフ1個をトラッシュ（Lv1なのでボイド振り替え無し）で回復状態で残る／断ると破壊
    const sRev = game("rv001-revive", true)
    const queen = putSpirit(sRev, "p1", BS51_RV001, 1)
    queen.isRested = true
    const opp = putSpirit(sRev, "p2", VANILLA, 1)
    const p2TrashBefore = sRev.players.p2.trashCores
    resolveAction(sRev, "p2", opp, { type: "destroy", count: 1 })
    assert(sRev.pendingChoice?.pid === "p1", "3a: 呪滅撃の選択が出る")
    act(sRev, "p1", { type: "resolveChoice", option: sRev.pendingChoice!.options![0]! })
    assert(sRev.players.p1.field.spirits.some((x) => x.instanceId === queen.instanceId && !x.isRested), "3a: 回復状態で残る")
    assert(sRev.players.p2.life === 4 && sRev.players.p2.trashCores === p2TrashBefore + 1, "3a: Lv1なので相手ライフ1個はトラッシュへ")

    const sDecline = game("rv001-decline", true)
    const queen2 = putSpirit(sDecline, "p1", BS51_RV001, 1)
    const opp2 = putSpirit(sDecline, "p2", VANILLA, 1)
    resolveAction(sDecline, "p2", opp2, { type: "destroy", count: 1 })
    assert(sDecline.pendingChoice?.pid === "p1", "3a-decline: 呪滅撃の選択が出る")
    act(sDecline, "p1", { type: "resolveChoice" })
    assert(!sDecline.players.p1.field.spirits.some((x) => x.instanceId === queen2.instanceId), "3a-decline: 断れば破壊される")
    assert(sDecline.players.p2.life === 5, "3a-decline: 相手ライフは減らない")

    // 3b: BS51-RV001-e3（相手のアタックステップ、無魔すべてに呪滅撃を付与）
    const sGrant = game("rv001-grant")
    sGrant.turnPlayer = "p2"
    sGrant.phase = "attack"
    putSpirit(sGrant, "p1", BS51_RV001, 1)
    const muma = putSpirit(sGrant, "p1", MUMA, 1)
    const nonMuma = putSpirit(sGrant, "p1", VANILLA, 1)
    assert(spiritHasKeyword(sGrant, "p1", muma, "jumetsugeki"), "3b: 相手アタックステップは無魔に呪滅撃が付く")
    assert(!spiritHasKeyword(sGrant, "p1", nonMuma, "jumetsugeki"), "3b: 無魔でないスピリットには付かない")
    // 付与された呪滅撃で実際に残れる
    const opp3 = putSpirit(sGrant, "p2", VANILLA, 1)
    resolveAction(sGrant, "p2", opp3, { type: "destroy", count: 1, filter: { cost: { max: 3 } } })
    assert(sGrant.players.p1.field.spirits.some((x) => x.instanceId === muma.instanceId), "3b: 付与された呪滅撃で無魔が場に残る")
    assert(sGrant.players.p2.life === 4, "3b: 付与された呪滅撃で相手ライフが減る")
    // 自分のアタックステップ・相手のメインステップでは付かない
    sGrant.turnPlayer = "p1"
    sGrant.phase = "attack"
    assert(!spiritHasKeyword(sGrant, "p1", muma, "jumetsugeki"), "3b: 自分のアタックステップでは付かない")
    sGrant.turnPlayer = "p2"
    sGrant.phase = "main"
    assert(!spiritHasKeyword(sGrant, "p1", muma, "jumetsugeki"), "3b: 相手のメインステップでは付かない")

    // 3c: F51-14（Lv2 BS51-RV001-e4）：アタック・効果(reserve)・効果(trash/removeCores & lifeCrush)・呪滅撃コストの通常コアはボイドへ
    // (i) アタック
    const sVoidAtk = game("rv001-void-atk")
    sVoidAtk.phase = "attack"
    const qAtk = putSpirit(sVoidAtk, "p1", BS51_RV001, 3)
    const p2ResBefore = sVoidAtk.players.p2.reserve
    act(sVoidAtk, "p1", { type: "attack", instanceId: qAtk.instanceId })
    passAllFlash(sVoidAtk)
    takeLifeAndResolve(sVoidAtk, "p2")
    assert(sVoidAtk.players.p2.life === 3 && sVoidAtk.players.p2.reserve === p2ResBefore, "3c(i): アタック減少の通常コア(ダブルシンボル2点)はリザーブではなくボイドへ")

    // (ii) 効果（リザーブへ）
    const sVoidRes = game("rv001-void-res")
    const qRes = putSpirit(sVoidRes, "p1", BS51_RV001, 3)
    const p2Res2 = sVoidRes.players.p2.reserve
    resolveAction(sVoidRes, "p1", qRes, { type: "lifeCrush", count: 1, dest: "reserve" })
    assert(sVoidRes.players.p2.life === 4 && sVoidRes.players.p2.reserve === p2Res2, "3c(ii): 効果(reserve)の通常コアもボイドへ")

    // (iii) 効果（トラッシュへ：removeCores と lifeCrush の両方、Q8119）
    const sVoidTrash1 = game("rv001-void-trash-rc")
    const qTr1 = putSpirit(sVoidTrash1, "p1", BS51_RV001, 3)
    const p2Tr1 = sVoidTrash1.players.p2.trashCores
    resolveAction(sVoidTrash1, "p1", qTr1, { type: "removeCores", side: "opponent", from: ["life"], to: "trash", count: 1 })
    assert(sVoidTrash1.players.p2.life === 4 && sVoidTrash1.players.p2.trashCores === p2Tr1, "3c(iii-a): removeCores(life->trash)の通常コアはトラッシュではなくボイドへ")

    const sVoidTrash2 = game("rv001-void-trash-lc")
    const qTr2 = putSpirit(sVoidTrash2, "p1", BS51_RV001, 3)
    const p2Tr2 = sVoidTrash2.players.p2.trashCores
    resolveAction(sVoidTrash2, "p1", qTr2, { type: "lifeCrush", count: 1, dest: "trash" })
    assert(sVoidTrash2.players.p2.life === 4 && sVoidTrash2.players.p2.trashCores === p2Tr2, "3c(iii-b): lifeCrush(dest:trash)の通常コアもボイドへ")

    // (iv) 呪滅撃コスト（Lv2なので通常コアはボイドへ）
    const sVoidJum = game("rv001-void-jum")
    putSpirit(sVoidJum, "p1", BS51_RV001, 3)
    const oppJum = putSpirit(sVoidJum, "p2", VANILLA, 1)
    const p2TrJum = sVoidJum.players.p2.trashCores
    resolveAction(sVoidJum, "p2", oppJum, { type: "destroy", count: 1 })
    assert(sVoidJum.players.p2.life === 4 && sVoidJum.players.p2.trashCores === p2TrJum, "3c(iv): Lv2呪滅撃コストの通常コアもボイドへ")

    // (v) 働かない（呪滅撃を持たないスピリットの効果はボイドにならない）
    const sNonJum = game("rv001-non-jum")
    putSpirit(sNonJum, "p1", BS51_RV001, 3)
    const vanSrc = putSpirit(sNonJum, "p1", VANILLA, 1)
    const p2TrNon = sNonJum.players.p2.trashCores
    resolveAction(sNonJum, "p1", vanSrc, { type: "lifeCrush", count: 1, dest: "trash" })
    assert(sNonJum.players.p2.life === 4 && sNonJum.players.p2.trashCores === p2TrNon + 1, "3c(v): 呪滅撃を持たないスピリットの効果はトラッシュへ置かれる")

    // 3d: F51-14（excludeSoulCore: true）：[ソウルコア]はボイドにならず本来の行き先（リザーブ／トラッシュ）へ置かれる
    const soulZone = (st: GameState, pid: PlayerId): string | undefined => st.players[pid].soulCore?.zone
    // (i) 効果(reserve)＋ライフにソウルコア1個＋通常コア1個 → ソウルコアだけリザーブ、通常コアはボイド
    const sSoulRes = game("rv001-soul-res", true)
    enableSoulCore(sSoulRes)
    sSoulRes.players.p2.life = 2
    sSoulRes.players.p2.soulCore = { zone: "life" }
    const qSr = putSpirit(sSoulRes, "p1", BS51_RV001, 3)
    const p2ResSr = sSoulRes.players.p2.reserve
    resolveAction(sSoulRes, "p1", qSr, { type: "lifeCrush", count: 2, dest: "reserve" })
    assert(sSoulRes.players.p2.life === 0, "3d(i): 2個とも減る")
    assert(sSoulRes.players.p2.reserve === p2ResSr + 1, "3d(i): ソウルコア1個だけリザーブへ、通常コア1個はボイドへ")
    assert(soulZone(sSoulRes, "p2") === "reserve", "3d(i): ソウルコアの位置はリザーブ")
    assert(assertSoulCoreConsistent(sSoulRes) === null, "3d(i): ソウルコア整合")

    // (ii) 効果(trash)＋ライフにソウルコアあり（対話でソウルコアを含める選択）→ ソウルコアはトラッシュへ
    const sSoulTr = game("rv001-soul-trash", true)
    enableSoulCore(sSoulTr)
    sSoulTr.players.p2.life = 3
    sSoulTr.players.p2.soulCore = { zone: "life" }
    const qSt = putSpirit(sSoulTr, "p1", BS51_RV001, 3)
    const p2TrSt = sSoulTr.players.p2.trashCores
    resolveAction(sSoulTr, "p1", qSt, { type: "removeCores", side: "opponent", from: ["life"], to: "trash", count: 1 })
    assert(sSoulTr.pendingChoice?.pid === "p2", "3d(ii): ライフからソウルコアを含めるかの選択が相手に出る")
    // options[1] = ソウルコアを含める（トラッシュへ）
    act(sSoulTr, "p2", { type: "resolveChoice", option: sSoulTr.pendingChoice!.options![1]! })
    assert(sSoulTr.players.p2.life === 2, "3d(ii): ライフ1減少")
    assert(sSoulTr.players.p2.trashCores === p2TrSt + 1, "3d(ii): ソウルコアはボイドではなくトラッシュへ")
    assert(soulZone(sSoulTr, "p2") === "trash", "3d(ii): ソウルコアの位置はトラッシュ")
    assert(assertSoulCoreConsistent(sSoulTr) === null, "3d(ii): ソウルコア整合")

    // (iii) 呪滅撃コスト＋ライフにソウルコアあり（対話でソウルコアを含める選択）→ ソウルコアはトラッシュへ
    const sSoulJum = game("rv001-soul-jum", true)
    enableSoulCore(sSoulJum)
    sSoulJum.players.p2.life = 3
    sSoulJum.players.p2.soulCore = { zone: "life" }
    putSpirit(sSoulJum, "p1", BS51_RV001, 3)
    const oppSj = putSpirit(sSoulJum, "p2", VANILLA, 1)
    const p2TrSj = sSoulJum.players.p2.trashCores
    resolveAction(sSoulJum, "p2", oppSj, { type: "destroy", count: 1 })
    assert(sSoulJum.pendingChoice?.pid === "p1", "3d(iii): 呪滅撃の選択が出る")
    act(sSoulJum, "p1", { type: "resolveChoice", option: sSoulJum.pendingChoice!.options![0]! })
    assert(sSoulJum.pendingChoice?.pid === "p2", "3d(iii): 相手ライフのソウルコアを含めるかの選択が相手に出る")
    act(sSoulJum, "p2", { type: "resolveChoice", option: sSoulJum.pendingChoice!.options![1]! })
    assert(sSoulJum.players.p2.life === 2, "3d(iii): ライフ1減少")
    assert(sSoulJum.players.p2.trashCores === p2TrSj + 1, "3d(iii): 呪滅撃コストでもソウルコアはボイドではなくトラッシュへ")
    assert(soulZone(sSoulJum, "p2") === "trash", "3d(iii): ソウルコアの位置はトラッシュ")
    assert(assertSoulCoreConsistent(sSoulJum) === null, "3d(iii): ソウルコア整合")
}

console.log("=== 4. F51-22 & BS51-060（最大4つバウンス→相手が非公開で手札を4枚以下になるよう好きな順でデッキ下→4枚以上戻したら2点＋重装甲） ===")
{
    // 4a: 対話モード：相手のスピリット/アルティメット/ネクサス計3つを手札に戻す→相手手札が7枚（元4＋戻し3、うち手札耐性カードBS40-X04を含む）→
    // 最低3枚は必須(optional:false)、4枚以下になってからはスキップ可(optional:true)でさらに1枚追加して計4枚戻す→
    // 選んだ順でデッキの下に積まれ、ログ・p1画面・観戦者画面にカード名が漏れず、4枚以上戻したので相手ライフ2個がリザーブへ
    const s = game("060-e1-interactive", true)
    s.phase = "attack"
    const kh = putSpirit(s, "p1", BS51_060, 1)
    const oppSp = putSpirit(s, "p2", VANILLA, 1)
    const oppUlt = putUltimate(s, "p2", ULTIMATE, 1)
    const oppNex = putNexus(s, "p2", NEXUS, 0)
    s.players.p2.hand = [HAND_SELF_IMMUNE, MUMA, BS51_024, BURST_DRAW]
    const p2ResBefore = s.players.p2.reserve
    const logLenBefore = s.log.length

    act(s, "p1", { type: "attack", instanceId: kh.instanceId })
    // まずバウンス対象を選ぶ（3つ全部選んでスキップ）
    for (const id of [oppSp.instanceId, oppUlt.instanceId, oppNex.instanceId]) {
        assert(s.pendingChoice?.pid === "p1", "4a: バウンス対象は攻撃側(p1)が選ぶ")
        act(s, "p1", { type: "resolveChoice", instanceId: id })
    }
    assert(s.players.p2.field.spirits.length === 0 && s.players.p2.field.ultimates.length === 0 && s.players.p2.field.nexuses.length === 0, "4a: スピリット/アルティメット/ネクサス3つすべて手札に戻った")
    assert(s.players.p2.hand.length === 7, "4a: バウンス後の相手手札は7枚")

    // ここから相手(p2)が非公開で手札をデッキの下に戻す（Q8102・Q29881）
    // 選んだ順にデッキ下へ積むため、index 0 (BS40-X04), 1 (MUMA), 2 (BS51_024), 3 (BURST_DRAW) の順に4枚選ぶ
    const chosenOrder = [0, 1, 2, 3]
    const expectedIds = chosenOrder.map((idx) => s.players.p2.hand[idx]!)
    for (let step = 0; step < chosenOrder.length; step++) {
        assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.kind === "card", `4a-step${step}: 選ぶのは相手(p2)`)
        assert(s.pendingChoice?.optional === (step >= 3), `4a-step${step}: 超過中(0..2)は必須、4枚以下(3)からは任意`)
        // 非公開確認：p1視点・観戦者視点に選んだカード番号が漏れない
        const p1Json = JSON.stringify(viewFor(s, { kind: "player", pid: "p1" }))
        const specJson = JSON.stringify(viewFor(s, { kind: "spectator", bottom: "p1", shownHands: [] }))
        assert(!p1Json.includes(HAND_SELF_IMMUNE) && !specJson.includes(HAND_SELF_IMMUNE), `4a-step${step}: 相手・観戦者の画面に非公開手札が漏れない`)
        act(s, "p2", { type: "resolveChoice", cardIndex: chosenOrder[step]! })
    }
    // 4枚選んで残り3枚になったのでスキップして確定
    assert(s.pendingChoice?.pid === "p2" && s.pendingChoice.optional === true, "4a: 4枚選択後も任意選択")
    act(s, "p2", { type: "resolveChoice" })

    assert(s.players.p2.hand.length === 3, "4a: 4枚戻して相手手札は3枚")
    assert(s.players.p2.deck.slice(-4).join(",") === expectedIds.join(","), "4a: 選んだ順番どおり（手札耐性のBS40-X04も含め）デッキの下に置かれる")
    // 4a: バウンスされたスピリット(1コア)＋アルティメット(1コア)の計2コア＋ライフ2コア＝リザーブ+4
    assert(s.players.p2.life === 3 && s.players.p2.reserve === p2ResBefore + 4, "4a: 4枚戻したので相手ライフ2個がリザーブへ（バウンス分2コア込み+4）")
    const addedLogs = s.log.slice(logLenBefore).join("\n")
    assert(!addedLogs.includes(getCard(HAND_SELF_IMMUNE).name) && !addedLogs.includes(getCard(MUMA).name), "4a: ログに戻したカード名が出ない")

    // 4b: 対話モードで3枚だけ戻して確定（4枚未満）→ ライフは減らない
    const s3 = game("060-e1-3cards", true)
    s3.phase = "attack"
    const kh3 = putSpirit(s3, "p1", BS51_060, 1)
    s3.players.p2.hand = [VANILLA, MUMA, BS51_024, BURST_DRAW, NEXUS, ULTIMATE, HAND_SELF_IMMUNE]
    act(s3, "p1", { type: "attack", instanceId: kh3.instanceId })
    for (let i = 0; i < 3; i++) {
        assert(s3.pendingChoice?.pid === "p2" && s3.pendingChoice.optional === false, `4b-step${i}: 3枚までは必須`)
        act(s3, "p2", { type: "resolveChoice", cardIndex: i })
    }
    assert(s3.pendingChoice?.pid === "p2" && s3.pendingChoice.optional === true, "4b: 4枚になったのでスキップ可能")
    act(s3, "p2", { type: "resolveChoice" })
    assert(s3.players.p2.hand.length === 4, "4b: 3枚戻して手札4枚")
    assert(s3.players.p2.life === 5, "4b: 戻したのが3枚なのでライフは減らない")

    // 4c: 最初から手札4枚以下→最初からスキップ可、0枚戻しでライフは減らない
    const s4 = game("060-e1-already4", true)
    s4.phase = "attack"
    const kh4 = putSpirit(s4, "p1", BS51_060, 1)
    s4.players.p2.hand = [VANILLA, MUMA, BS51_024, BURST_DRAW]
    act(s4, "p1", { type: "attack", instanceId: kh4.instanceId })
    assert(s4.pendingChoice?.pid === "p2" && s4.pendingChoice.optional === true, "4c: 既に4枚以下なので最初から任意")
    act(s4, "p2", { type: "resolveChoice" })
    assert(s4.players.p2.hand.length === 4 && s4.players.p2.life === 5, "4c: スキップなら0枚戻し・ライフ減少なし")

    // 4d: 非対話モード（自動）：手札8枚→最小必要4枚戻して2点／手札7枚→3枚戻して0点
    const sAuto8 = game("060-e1-auto8", false)
    sAuto8.phase = "attack"
    const khA8 = putSpirit(sAuto8, "p1", BS51_060, 1)
    sAuto8.players.p2.hand = Array.from({ length: 8 }, () => VANILLA)
    act(sAuto8, "p1", { type: "attack", instanceId: khA8.instanceId })
    assert(sAuto8.players.p2.hand.length === 4 && sAuto8.players.p2.life === 3, "4d-8: 非対話で4枚戻し→2点")

    const sAuto7 = game("060-e1-auto7", false)
    sAuto7.phase = "attack"
    const khA7 = putSpirit(sAuto7, "p1", BS51_060, 1)
    sAuto7.players.p2.hand = Array.from({ length: 7 }, () => VANILLA)
    act(sAuto7, "p1", { type: "attack", instanceId: khA7.instanceId })
    assert(sAuto7.players.p2.hand.length === 4 && sAuto7.players.p2.life === 5, "4d-7: 非対話で3枚戻し→0点")

    // 4e: BS51-060-e2（Lv2・Lv3【重装甲：紫/白/青】）
    const sArmor = game("060-e2-armor")
    const khLv1 = putSpirit(sArmor, "p1", BS51_060, 1)
    assert(!hasHeavyArmorAgainst(khLv1, ["purple"], sArmor), "4e: Lv1では重装甲なし")
    khLv1.cores = 2
    refreshLevelAsOverrides(sArmor)
    assert(hasHeavyArmorAgainst(khLv1, ["purple"], sArmor), "4e: Lv2で紫に対する重装甲あり")
    assert(hasHeavyArmorAgainst(khLv1, ["white"], sArmor), "4e: Lv2で白に対する重装甲あり")
    assert(hasHeavyArmorAgainst(khLv1, ["blue"], sArmor), "4e: Lv2で青に対する重装甲あり")
    assert(!hasHeavyArmorAgainst(khLv1, ["red"], sArmor), "4e: 赤には重装甲なし")
    assert(!hasHeavyArmorAgainst(khLv1, ["green"], sArmor), "4e: 緑には重装甲なし")
    assert(!hasHeavyArmorAgainst(khLv1, ["yellow"], sArmor), "4e: 黄には重装甲なし")
}

console.log("✅ part2140 完了")
