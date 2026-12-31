// smoke パート2205（BS48 u07：BS48-015 サンダー・Z・ビャッコ、BS48-081 美神霊杖バタフライ・エフェクト、SD48-X02 大神剣アラマンディー と WS-4・WS-5・WS-8。docs/design/WAVE1_SAGA_PLAN.md・WAVE1_SAGA_PARTS.md・BS48_QA.md Q7692・Q20671・Q22976・SD48_QA.md Q21645・Q21646）
import {
    assert,
    createGame,
    createInstance,
    destroySpirit,
    getCard,
    handleAction,
    placeBurst,
    refreshLevelAsOverrides,
    resolveAction,
    runTurnStart,
    giveBp,
    giveTimedToPlayer,
} from "./helpers"
import type { GameState, PlayerId } from "./helpers"
import { attachBrave, detachBraveByEffect } from "../../server/src/logic/brave"
import { settleDerived } from "../../server/src/logic/derivedSettle"
import { canBlock } from "../../shared/block"
import { effectiveCost } from "../../shared/cost"
import { braveCombineCandidates } from "../../shared/summon"
import { effectiveBp } from "../../shared/rules/bp"
import { cardHasColor } from "../../shared/rules/level"

const BYAKKO = "BS48-015" // サンダー・Z・ビャッコ（赤・スピリット・コスト8・皇獣）
const BUTTERFLY = "BS48-081" // 美神霊杖バタフライ・エフェクト（黄・神話ブレイヴ・コスト5）
const ALAMANDY = "SD48-X02" // 大神剣アラマンディー（6色・神話ブレイヴ・コスト4）

const SUMMON_TRIGGER_SPIRIT = "BS46-002" // ゴッドシーカー サンダー・Z・ウィゼル（コスト3・召喚時効果持ち）
const DESTROY_BURST = "BS15-017" // 相手による破壊後バースト（手札5枚以上で召喚）
const LIGER = "BS47-011" // 雷獣皇サンダー・Z・ライガー（皇獣スピリット・ライフ減少後バースト：BP7000以上破壊＋召喚）
const YAMATO = "BS47-CP01" // 龍の覇王ジーク・ヤマト・フリード（非皇獣スピリット・バースト2つ持ち）
const NORMAL_BRAVE = "BS10-062" // 砲凰竜フェニック・キャノン（通常ブレイヴ・合体条件コスト3以上）
const APOLLON_GW = "BS44-X07" // 創界神アポローン（赤・オリン・創界神ネクサス）
const OSIRIS_GW = "BS44-X08" // 創界神オシリス（紫・非オリン・創界神ネクサス）
const BELLADONNA = "BS48-095" // ベラドンナフィールド（楽族マジック・フラッシュ：BP-12000→BP0破壊→フィールドに置く＋BP-1000加算）
const MAIKA_DRAW = "BS48-RV011" // 舞華ドロー（楽族マジック・フラッシュ：BP-3000→BP0破壊＆1ドロー→フィールドに置く）
const MAGIC_USED_NEXUS = "BS02-081" // Lv1-2：お互いのアタックステップで自分がマジック使用時ボイドからリザーブにコア+1
const FLAME_DANCE = "BS01-121" // フレイムダンス（赤・非楽族マジック・BP4000以下破壊）
const PURPLE_SPIRIT = "BS01-031" // 紫・コスト3（軽減紫）
const GREEN_SPIRIT = "BS01-056" // 緑・コスト3（軽減緑）
const ULT_4 = "BS47-082" // エジットの天使マイベル（アルティメット・コスト4）
const SPIRIT_6 = "BS47-019" // 剣帝ドール†アンシャンテ†（スピリット・コスト6）
const VANILLA = "BS01-002" // ロクケラトプス（赤・コスト1・BP1000・バニラ）

console.log("=== 前提: カードの機械確認 ===")
{
    assert(getCard(BYAKKO).name === "サンダー・Z・ビャッコ" && getCard(BYAKKO).family.includes("皇獣"), "BYAKKOはサンダー・Z・ビャッコ（皇獣）")
    assert(getCard(BUTTERFLY).name === "美神霊杖バタフライ・エフェクト" && getCard(BUTTERFLY).braveKind === "saga", "BUTTERFLYは美神霊杖バタフライ・エフェクト")
    assert(getCard(ALAMANDY).name === "大神剣アラマンディー" && getCard(ALAMANDY).braveKind === "saga", "ALAMANDYは大神剣アラマンディー")
    assert(getCard(LIGER).family.includes("皇獣") && getCard(LIGER).effects.some((e) => e.kind === "burst"), "LIGERは皇獣バースト持ちスピリット")
    assert(!getCard(YAMATO).family.includes("皇獣") && getCard(YAMATO).effects.filter((e) => e.kind === "burst").length === 2, "YAMATOは非皇獣でバースト2つ持ち")
    assert(getCard(NORMAL_BRAVE).braveKind === "normal", "NORMAL_BRAVEは通常ブレイヴ")
    assert(getCard(APOLLON_GW).family.includes("オリン") && getCard(APOLLON_GW).nexusKind === "grandwalker", "APOLLON_GWはオリン創界神")
    assert(!getCard(OSIRIS_GW).family.includes("オリン") && getCard(OSIRIS_GW).nexusKind === "grandwalker", "OSIRIS_GWは非オリン創界神")
    assert(getCard(BELLADONNA).name === "ベラドンナフィールド", "BELLADONNAはベラドンナフィールド")
    assert(getCard(MAIKA_DRAW).name === "舞華ドロー", "MAIKA_DRAWは舞華ドロー")
    assert(getCard(DESTROY_BURST).effects.some((e) => e.kind === "burst" && e.event === "ownSpiritDestroyed"), "DESTROY_BURSTは相手破壊後バースト")
}

function game(seed: string, interactive = false): GameState {
    const s = createGame(seed, { p1: "アキラ", p2: "ユウキ" }, { p1: "red", p2: "yellow" })
    s.interactiveTargets = interactive
    runTurnStart(s)
    s.turn = 3
    s.players.p1.reserve = 12
    s.players.p2.reserve = 12
    s.players.p1.deck = Array.from({ length: 30 }, () => VANILLA)
    s.players.p2.deck = Array.from({ length: 30 }, () => VANILLA)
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

function putNexus(s: GameState, pid: PlayerId, cardId: string, cores = 1) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.nexuses.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putGw(s: GameState, pid: PlayerId, cardId: string, cores = 4) {
    const inst = createInstance(cardId, s.turn, cores)
    s.players[pid].field.grandwalkers.push(inst)
    refreshLevelAsOverrides(s)
    return inst
}

function putCombinedBrave(s: GameState, pid: PlayerId, host: ReturnType<typeof createInstance>, braveCardId: string) {
    const br = createInstance(braveCardId, s.turn, 0)
    s.players[pid].field.spirits.push(br)
    attachBrave(s, pid, host, br)
    refreshLevelAsOverrides(s)
    return br
}

console.log("=== 1. BS48-015-e1: 召喚時発揮後バースト（破壊＋バースト封じはこの破壊だけ＋破壊できなくても召喚） ===")
{
    // 1a: 相手の召喚時発揮後に発動 → BP15000以下を破壊（相手の破壊後バースト封じ）→ コストを支払わずに召喚
    const s = game("015-e1-destroy")
    s.turnPlayer = "p2"
    s.priorityPlayer = "p2"
    s.phase = "main"
    placeBurst(s, "p1", BYAKKO)
    // p2 に破壊後バースト（手札5枚以上で発動可能）をセット
    placeBurst(s, "p2", DESTROY_BURST)
    s.players.p2.hand = [SUMMON_TRIGGER_SPIRIT, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA]
    const err = handleAction(s, "p2", { type: "summon", handIndex: 0, cores: 1 })
    assert(err === null, `p2の召喚時効果持ち召喚が通る: ${err}`)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === BYAKKO), "BS48-015がバースト効果後に召喚された")
    assert(s.players.p2.field.spirits.length === 0, "BP15000以下の相手スピリットが破壊された")
    assert(s.players.p2.burst === DESTROY_BURST, "この効果での破壊では相手の破壊後バーストが発動できない")

    // 1b: 別の通常破壊では相手の破壊後バーストが発動できる（封じは015-1の破壊だけに掛かる）
    putSpirit(s, "p2", VANILLA, 1)
    const byakkoOnField = s.players.p1.field.spirits.find((sp) => sp.cardId === BYAKKO)!
    resolveAction(s, "p1", byakkoOnField, { type: "destroy", count: 1 })
    settleDerived(s, "smoke-destroy")
    assert(s.players.p2.burst === null && s.players.p2.field.spirits.some((sp) => sp.cardId === DESTROY_BURST), "別の破壊では相手の破壊後バーストが発動する")

    // 1c: BP15000以下の破壊対象がいなくても召喚は行う
    const s2 = game("015-e1-no-target")
    s2.turnPlayer = "p2"
    s2.priorityPlayer = "p2"
    s2.phase = "main"
    placeBurst(s2, "p1", BYAKKO)
    const highBp = putSpirit(s2, "p2", SPIRIT_6, 1)
    giveBp(s2, highBp, 20000)
    const e1 = getCard(BYAKKO).effects.find((e) => e.id === "BS48-015-e1")!
    assert(e1.kind === "burst", "BS48-015-e1はburst")
    if (e1.kind !== "burst") throw new Error("BS48-015-e1 is not burst")
    s2.players.p1.burst = BYAKKO
    s2.players.p1.burstSet = true
    resolveAction(s2, "p1", null, e1.action, BYAKKO)
    assert(s2.players.p2.field.spirits.some((sp) => sp.instanceId === highBp.instanceId), "BP15000超の相手スピリットは破壊されない")
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === BYAKKO), "破壊できなくてもBS48-015はコストを支払わずに召喚される")
}

console.log("=== 2. BS48-015-e2 & WS-5: 皇獣スピリットのバースト効果を発揮（自身・他皇獣・Q7692・バースト封じ貫通・2つ持ち選択・神話ブレイヴ合体回復） ===")
{
    // 2a: Lv1アタックでは不発
    const sLv1 = game("015-e2-lv1")
    sLv1.phase = "attack"
    const byakko1 = putSpirit(sLv1, "p1", BYAKKO, 1) // Lv1
    const opp1 = putSpirit(sLv1, "p2", VANILLA, 1)
    const err1 = handleAction(sLv1, "p1", { type: "attack", instanceId: byakko1.instanceId })
    assert(err1 === null, `Lv1アタック成功: ${err1}`)
    assert(sLv1.players.p2.field.spirits.some((sp) => sp.instanceId === opp1.instanceId), "Lv1アタックではバースト効果発揮しない")

    // 2b: Lv2アタックで自分自身（皇獣）のバースト効果を発揮（Q7692：自身は再度召喚されない）
    const sSelf = game("015-e2-self")
    sSelf.phase = "attack"
    const byakko2 = putSpirit(sSelf, "p1", BYAKKO, 2) // Lv2
    const opp2 = putSpirit(sSelf, "p2", VANILLA, 1)
    const err2 = handleAction(sSelf, "p1", { type: "attack", instanceId: byakko2.instanceId })
    assert(err2 === null, `Lv2アタック成功: ${err2}`)
    assert(!sSelf.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "Lv2アタックで自身のバースト効果が発揮され相手BP15000以下を破壊")
    assert(sSelf.players.p1.field.spirits.filter((sp) => sp.cardId === BYAKKO).length === 1, "Q7692: 召喚効果は無操作で増えない")
    assert(byakko2.cores === 2, "Q7692: 自身のコア数も変わらない")

    // 2c: 対話モードで他の皇獣スピリット（BS47-011 雷獣皇サンダー・Z・ライガー）を選べる・非皇獣（YAMATO）は候補外・バースト封じにも掛からない
    const sOther = game("015-e2-other", true)
    sOther.phase = "attack"
    const byakko3 = putSpirit(sOther, "p1", BYAKKO, 2)
    const liger = putSpirit(sOther, "p1", LIGER, 1)
    const yamato = putSpirit(sOther, "p1", YAMATO, 1) // 非皇獣
    const oppBig = putSpirit(sOther, "p2", SPIRIT_6, 1)
    giveBp(sOther, oppBig, 10000) // BP7000以上（ライガーの対象）
    // バースト発動封じを p1 に掛けておく（バースト発動ではないので貫通する）
    giveTimedToPlayer(sOther, "p1", { type: "battleLock", lock: "burst" }, "turn")
    const err3 = handleAction(sOther, "p1", { type: "attack", instanceId: byakko3.instanceId })
    assert(err3 === null, `対話Lv2アタック成功: ${err3}`)
    assert(sOther.pendingChoice !== null, "皇獣バースト持ち2体（自身とライガー）で選択待ちに入る")
    assert(sOther.pendingChoice!.candidates.includes(byakko3.instanceId), "候補に自分自身が含まれる")
    assert(sOther.pendingChoice!.candidates.includes(liger.instanceId), "候補に他の皇獣スピリットが含まれる")
    assert(!sOther.pendingChoice!.candidates.includes(yamato.instanceId), "非皇獣スピリットは候補に含まれない")
    // ライガーを選ぶ
    const errPick = handleAction(sOther, "p1", { type: "resolveChoice", instanceId: liger.instanceId })
    assert(errPick === null, `ライガー選択成功: ${errPick}`)
    for (let i = 0; i < 10 && sOther.pendingChoice; i++) {
        const pc = sOther.pendingChoice
        const e =
            pc.kind === "option"
                ? handleAction(sOther, pc.pid, { type: "resolveChoice", option: pc.options![pc.options!.length - 1]! })
                : pc.optional
                  ? handleAction(sOther, pc.pid, { type: "resolveChoice" })
                  : handleAction(sOther, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        assert(e === null, `選択再開成功 (kind=${pc.kind}): ${e}`)
        if (e !== null) break
    }
    assert(!sOther.players.p2.field.spirits.some((sp) => sp.instanceId === oppBig.instanceId), "バースト条件無視＆バースト封じ貫通でライガーのバースト効果が発揮され破壊")
    assert(sOther.players.p1.field.spirits.filter((sp) => sp.cardId === LIGER).length === 1 && liger.cores === 1, "Q7692: ライガー自身も動かない")

    // 2d: WS-5 単体でバースト効果2つ持ちスピリット（YAMATO）を対象にするとバースト効果の選択が出る
    const sTwoBurst = game("ws5-two-burst", true)
    const actor = putSpirit(sTwoBurst, "p1", BYAKKO, 2)
    const yamato2 = putSpirit(sTwoBurst, "p1", YAMATO, 1)
    const oppMid = putSpirit(sTwoBurst, "p2", VANILLA, 1)
    resolveAction(sTwoBurst, "p1", actor, {
        type: "fireEffect",
        burst: true,
        oneEffect: true,
        filter: { kinds: ["spirit"], family: "覇皇" },
    })
    assert(sTwoBurst.pendingChoice !== null && sTwoBurst.pendingChoice.kind === "option", "バースト効果2つ持ちスピリットでは効果の選択待ちになる")
    assert(sTwoBurst.pendingChoice!.options!.length === 2, "選択肢が2つ（バースト効果1・2）")
    const errOpt = handleAction(sTwoBurst, "p1", { type: "resolveChoice", option: sTwoBurst.pendingChoice!.options![0]! })
    assert(errOpt === null, `バースト効果1の選択成功: ${errOpt}`)
    for (let i = 0; i < 10 && sTwoBurst.pendingChoice; i++) {
        const pc = sTwoBurst.pendingChoice
        const e = handleAction(sTwoBurst, pc.pid, { type: "resolveChoice", instanceId: pc.candidates[0]! })
        assert(e === null, `ターゲット選択成功 (kind=${pc.kind}): ${e}`)
        if (e !== null) break
    }
    assert(!sTwoBurst.players.p2.field.spirits.some((sp) => sp.instanceId === oppMid.instanceId), "選んだバースト効果1が発揮された")
    assert(sTwoBurst.players.p1.field.spirits.filter((sp) => sp.instanceId === yamato2.instanceId).length === 1, "YAMATO自身は再召喚されない")

    // 2e: 「さらに、神話ブレイヴとの合体中、ターンに1回、このスピリットは回復する」（通常ブレイヴでは回復しない・個体ごとターン1回・バースト不発でも回復）
    const sRefresh = game("015-e2-refresh")
    sRefresh.phase = "attack"
    const bSaga1 = putSpirit(sRefresh, "p1", BYAKKO, 2)
    putCombinedBrave(sRefresh, "p1", bSaga1, ALAMANDY)
    const bSaga2 = putSpirit(sRefresh, "p1", BYAKKO, 2)
    putCombinedBrave(sRefresh, "p1", bSaga2, BUTTERFLY)
    const bNormal = putSpirit(sRefresh, "p1", BYAKKO, 2)
    putCombinedBrave(sRefresh, "p1", bNormal, NORMAL_BRAVE)
    // 1回目アタック（神話ブレイヴ合体1体目）：回復する
    assert(handleAction(sRefresh, "p1", { type: "attack", instanceId: bSaga1.instanceId }) === null, "神話ブレイヴ合体1体目1回目アタック")
    assert(!bSaga1.isRested, "神話ブレイヴ合体中1回目のアタックで回復する（破壊対象なしでも回復）")
    // バトルを終わらせて2回目アタック（同じ個体）：ターン1回なので回復しない
    sRefresh.battle = null
    sRefresh.isFlashTiming = false
    assert(handleAction(sRefresh, "p1", { type: "attack", instanceId: bSaga1.instanceId }) === null, "神話ブレイヴ合体1体目2回目アタック")
    assert(bSaga1.isRested, "同じ個体の2回目アタックでは回復しない（ターンに1回）")
    // 別の個体（神話ブレイヴ合体2体目）：個体ごとなので回復する
    sRefresh.battle = null
    sRefresh.isFlashTiming = false
    assert(handleAction(sRefresh, "p1", { type: "attack", instanceId: bSaga2.instanceId }) === null, "神話ブレイヴ合体2体目アタック")
    assert(!bSaga2.isRested, "別個体のBS48-015は神話ブレイヴ合体中で回復する（個体ごと）")
    // 通常ブレイヴ合体個体：回復しない
    sRefresh.battle = null
    sRefresh.isFlashTiming = false
    assert(handleAction(sRefresh, "p1", { type: "attack", instanceId: bNormal.instanceId }) === null, "通常ブレイヴ合体個体アタック")
    assert(bNormal.isRested, "通常ブレイヴとの合体中では回復しない")
}

console.log("=== 3. BS48-081-e1: スピリット合体中・アタック中マジック使用でアンブロッカブル（自分/相手/別スピリット） ===")
{
    // 3a: 合体スピリットがアタック中、自分がマジック使用 → ブロックされない
    const s = game("081-e1-ok")
    s.phase = "attack"
    const host = putSpirit(s, "p1", SPIRIT_6, 2)
    putCombinedBrave(s, "p1", host, BUTTERFLY)
    const blocker = putSpirit(s, "p2", SPIRIT_6, 2)
    putSpirit(s, "p2", VANILLA, 1) // フレイムダンスの対象用
    s.players.p1.hand = [FLAME_DANCE]
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "合体スピリットアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    const err3a = handleAction(s, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err3a === null, `p1マジック使用: ${err3a}`)
    assert(canBlock(s, "p2", blocker, "p1", host) !== null, "自分のマジック使用後、このバトルの間ブロックされない")

    // 3b: 相手がマジックを使ったときは働かない
    const sOpp = game("081-e1-opp")
    sOpp.phase = "attack"
    const hostOpp = putSpirit(sOpp, "p1", SPIRIT_6, 2)
    putCombinedBrave(sOpp, "p1", hostOpp, BUTTERFLY)
    putSpirit(sOpp, "p1", VANILLA, 1) // 相手のフレイムダンス対象用
    const blockerOpp = putSpirit(sOpp, "p2", SPIRIT_6, 2)
    sOpp.players.p2.hand = [FLAME_DANCE]
    assert(handleAction(sOpp, "p1", { type: "attack", instanceId: hostOpp.instanceId }) === null, "アタック")
    const err3b = handleAction(sOpp, "p2", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err3b === null, `p2がマジック使用: ${err3b}`)
    assert(canBlock(sOpp, "p2", blockerOpp, "p1", hostOpp) === null, "相手がマジックを使ってもアンブロッカブルにならない")

    // 3c: ほかのスピリットがアタック中に自分がマジックを使っても働かない
    const sOther = game("081-e1-other")
    sOther.phase = "attack"
    const holder = putSpirit(sOther, "p1", SPIRIT_6, 2)
    putCombinedBrave(sOther, "p1", holder, BUTTERFLY)
    const otherAttacker = putSpirit(sOther, "p1", VANILLA, 1)
    const blockerOther = putSpirit(sOther, "p2", SPIRIT_6, 2)
    sOther.players.p1.hand = [FLAME_DANCE]
    assert(handleAction(sOther, "p1", { type: "attack", instanceId: otherAttacker.instanceId }) === null, "別スピリットアタック")
    assert(handleAction(sOther, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(sOther, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "p1マジック使用")
    assert(canBlock(sOther, "p2", blockerOther, "p1", otherAttacker) === null, "別スピリットのアタック中はアンブロッカブルにならない")
}

console.log("=== 4. BS48-081-e2 & WS-8: 創界神合体中【神域】楽族マジック再発揮（自分/相手アタック・Q20671・Q22976・対話辞退・不発条件） ===")
{
    // 合体条件：オリン創界神は可、非オリン創界神は不可
    const sCond = game("081-gw-cond")
    const apollon0 = putGw(sCond, "p1", APOLLON_GW, 4)
    const osiris0 = putGw(sCond, "p1", OSIRIS_GW, 4)
    const cands = braveCombineCandidates(sCond, "p1", BUTTERFLY)
    assert(cands.includes(apollon0.instanceId), "BS48-081はオリン創界神に合体可")
    assert(!cands.includes(osiris0.instanceId), "BS48-081は非オリン創界神に合体不可")

    // 4a: 自分のアタックステップ + Q20671（ベラドンナフィールドが1周目でフィールドに置かれ、2周目はフィールドで発揮し自身のBP-1000加算が乗って計BP-25000）+ Q22976（BS02-081の「使用したとき」コア+1は1回だけ）
    const sOwn = game("081-e2-own-q20671-q22976")
    sOwn.phase = "attack"
    const gw1 = putGw(sOwn, "p1", APOLLON_GW, 4)
    putCombinedBrave(sOwn, "p1", gw1, BUTTERFLY)
    putNexus(sOwn, "p1", MAGIC_USED_NEXUS, 0) // Lv1: お互いのアタックステップで自分がマジック使用時コア+1
    const atk1 = putSpirit(sOwn, "p1", VANILLA, 1)
    const oppTank = putSpirit(sOwn, "p2", SPIRIT_6, 1)
    const needBp = 25000 - effectiveBp(sOwn, "p2", oppTank)
    giveBp(sOwn, oppTank, needBp)
    assert(effectiveBp(sOwn, "p2", oppTank) === 25000, "相手スピリットのBPを25000に設定")
    sOwn.players.p1.hand = [BELLADONNA]
    const cost4a = effectiveCost(sOwn, "p1", getCard(BELLADONNA))
    const reserveBefore4a = sOwn.players.p1.reserve
    assert(handleAction(sOwn, "p1", { type: "attack", instanceId: atk1.instanceId }) === null, "アタック")
    assert(handleAction(sOwn, "p2", { type: "pass" }) === null, "p2フラッシュパス")
    assert(handleAction(sOwn, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "ベラドンナフィールド使用")
    assert(!sOwn.players.p2.field.spirits.some((sp) => sp.instanceId === oppTank.instanceId), "Q20671: 1周目BP-12000＋フィールド置き→2周目BP-13000（計-25000）でBP25000の相手を破壊")
    assert(sOwn.players.p1.field.magics.filter((m) => m.cardId === BELLADONNA).length === 1, "Q20671: ベラドンナフィールドはフィールドに1枚だけ置かれ重複しない")
    assert(sOwn.players.p1.reserve === reserveBefore4a - cost4a + 1, `Q22976: マジック使用時効果は1回だけ発火（リザーブ ${sOwn.players.p1.reserve} === ${reserveBefore4a - cost4a + 1}）`)

    // 4b: 相手のアタックステップでも働く
    const sOppAtk = game("081-e2-opp-attack")
    sOppAtk.turnPlayer = "p2"
    sOppAtk.priorityPlayer = "p2"
    sOppAtk.phase = "attack"
    const gw2 = putGw(sOppAtk, "p1", APOLLON_GW, 4)
    putCombinedBrave(sOppAtk, "p1", gw2, BUTTERFLY)
    const oppAtk = putSpirit(sOppAtk, "p2", SPIRIT_6, 1)
    giveBp(sOppAtk, oppAtk, 6000 - effectiveBp(sOppAtk, "p2", oppAtk)) // BP6000（舞華ドロー BP-3000 × 2回 = -6000 で破壊！）
    sOppAtk.players.p1.hand = [MAIKA_DRAW]
    assert(handleAction(sOppAtk, "p2", { type: "attack", instanceId: oppAtk.instanceId }) === null, "相手アタック")
    assert(handleAction(sOppAtk, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "相手アタックステップで舞華ドロー使用")
    assert(!sOppAtk.players.p2.field.spirits.some((sp) => sp.instanceId === oppAtk.instanceId), "相手のアタックステップでも2回発揮しBP6000を破壊")

    // 4c: 対話モードで「発揮しない」を選んで断れる
    const sDecline = game("081-e2-decline", true)
    sDecline.turnPlayer = "p2"
    sDecline.priorityPlayer = "p2"
    sDecline.phase = "attack"
    const gw3 = putGw(sDecline, "p1", APOLLON_GW, 4)
    putCombinedBrave(sDecline, "p1", gw3, BUTTERFLY)
    const oppAtk3 = putSpirit(sDecline, "p2", VANILLA, 1)
    giveBp(sDecline, oppAtk3, 6000 - effectiveBp(sDecline, "p2", oppAtk3))
    sDecline.players.p1.hand = [MAIKA_DRAW]
    assert(handleAction(sDecline, "p2", { type: "attack", instanceId: oppAtk3.instanceId }) === null, "相手アタック")
    const err4c = handleAction(sDecline, "p1", { type: "castMagic", handIndex: 0, timing: "flash" })
    assert(err4c === null, `舞華ドロー使用: ${err4c}`)
    assert(sDecline.pendingChoice !== null && sDecline.pendingChoice.kind === "option" && sDecline.pendingChoice.magicRepeat !== undefined, `再発揮の確認が出る (kind=${sDecline.pendingChoice?.kind})`)
    if (sDecline.pendingChoice?.options) {
        assert(handleAction(sDecline, "p1", { type: "resolveChoice", option: sDecline.pendingChoice.options[1]! }) === null, "再発揮を断る")
    }
    assert(sDecline.players.p2.field.spirits.some((sp) => sp.instanceId === oppAtk3.instanceId), "断れば1回だけでBP3000残り破壊されない")

    // 4d: 不発条件（非楽族マジック／コア3個／メインステップ）
    // 非楽族マジック（フレイムダンス）
    const sNonGaku = game("081-e2-non-gaku")
    sNonGaku.phase = "attack"
    const gw4 = putGw(sNonGaku, "p1", APOLLON_GW, 4)
    putCombinedBrave(sNonGaku, "p1", gw4, BUTTERFLY)
    const atk4 = putSpirit(sNonGaku, "p1", VANILLA, 1)
    putSpirit(sNonGaku, "p2", VANILLA, 1)
    putSpirit(sNonGaku, "p2", VANILLA, 1)
    sNonGaku.players.p1.hand = [FLAME_DANCE]
    assert(handleAction(sNonGaku, "p1", { type: "attack", instanceId: atk4.instanceId }) === null, "アタック")
    assert(handleAction(sNonGaku, "p2", { type: "pass" }) === null, "パス")
    assert(handleAction(sNonGaku, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "フレイムダンス使用")
    assert(sNonGaku.players.p2.field.spirits.length === 1, "非楽族マジックは1回しか発揮せず1体残る")

    // コア3個では不発
    const sCore3 = game("081-e2-core3")
    sCore3.turnPlayer = "p2"
    sCore3.priorityPlayer = "p2"
    sCore3.phase = "attack"
    const gw5 = putGw(sCore3, "p1", APOLLON_GW, 3) // コア3個
    putCombinedBrave(sCore3, "p1", gw5, BUTTERFLY)
    const oppAtk5 = putSpirit(sCore3, "p2", SPIRIT_6, 1)
    giveBp(sCore3, oppAtk5, 6000 - effectiveBp(sCore3, "p2", oppAtk5))
    sCore3.players.p1.hand = [MAIKA_DRAW]
    assert(handleAction(sCore3, "p2", { type: "attack", instanceId: oppAtk5.instanceId }) === null, "相手アタック")
    assert(handleAction(sCore3, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "舞華ドロー使用")
    assert(sCore3.players.p2.field.spirits.some((sp) => sp.instanceId === oppAtk5.instanceId), "コア3個では再発揮しない")

    // メインステップでは不発
    const sMain = game("081-e2-main")
    sMain.phase = "main"
    const gw6 = putGw(sMain, "p1", APOLLON_GW, 4)
    putCombinedBrave(sMain, "p1", gw6, BUTTERFLY)
    const opp6 = putSpirit(sMain, "p2", SPIRIT_6, 1)
    giveBp(sMain, opp6, 6000 - effectiveBp(sMain, "p2", opp6))
    sMain.players.p1.hand = [MAIKA_DRAW]
    assert(handleAction(sMain, "p1", { type: "castMagic", handIndex: 0, timing: "flash" }) === null, "メインステップで舞華ドロー使用")
    assert(sMain.players.p2.field.spirits.some((sp) => sp.instanceId === opp6.instanceId), "メインステップでは再発揮しない")
}

console.log("=== 5. SD48-X02-e1: スピリット合体中アタック時（BP10000以下破壊＋1ドロー、アルティメットも可、対象なしでも1ドロー、非合体不発） ===")
{
    // 合体条件：コスト5以上可・コスト4以下不可
    const sCond = game("x02-cond")
    const sp6 = putSpirit(sCond, "p1", SPIRIT_6, 1)
    const sp1 = putSpirit(sCond, "p1", VANILLA, 1)
    const cands = braveCombineCandidates(sCond, "p1", ALAMANDY)
    assert(cands.includes(sp6.instanceId), "SD48-X02はコスト5以上スピリットに合体可")
    assert(!cands.includes(sp1.instanceId), "SD48-X02はコスト4以下スピリットに合体不可")

    // 5a: 合体中アタックで相手アルティメット（BP10000以下）を破壊＋1ドロー
    const s = game("x02-e1-ok")
    s.phase = "attack"
    const host = putSpirit(s, "p1", SPIRIT_6, 1)
    putCombinedBrave(s, "p1", host, ALAMANDY)
    const oppUlt = putUltimate(s, "p2", ULT_4, 1)
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "attack", instanceId: host.instanceId }) === null, "SD48-X02合体アタック")
    assert(!s.players.p2.field.ultimates.some((u) => u.instanceId === oppUlt.instanceId), "BP10000以下の相手アルティメットを破壊")
    assert(s.players.p1.hand.length === handBefore + 1, "1ドローした")

    // 5b: 破壊対象がいなくても1ドローする
    const sNoTarget = game("x02-e1-nodestroy")
    sNoTarget.phase = "attack"
    const host2 = putSpirit(sNoTarget, "p1", SPIRIT_6, 1)
    putCombinedBrave(sNoTarget, "p1", host2, ALAMANDY)
    const handBefore2 = sNoTarget.players.p1.hand.length
    assert(handleAction(sNoTarget, "p1", { type: "attack", instanceId: host2.instanceId }) === null, "対象なしでSD48-X02合体アタック")
    assert(sNoTarget.players.p1.hand.length === handBefore2 + 1, "破壊対象がいなくても1ドローする")

    // 5c: 非合体状態（スピリット状態のブレイヴ）でアタックしても不発
    const sSolo = game("x02-e1-solo")
    sSolo.phase = "attack"
    const solo = putSpirit(sSolo, "p1", ALAMANDY, 1)
    const oppSolo = putSpirit(sSolo, "p2", VANILLA, 1)
    const handBefore3 = sSolo.players.p1.hand.length
    assert(handleAction(sSolo, "p1", { type: "attack", instanceId: solo.instanceId }) === null, "非合体SD48-X02アタック")
    assert(sSolo.players.p2.field.spirits.some((sp) => sp.instanceId === oppSolo.instanceId), "非合体時は破壊しない")
    assert(sSolo.players.p1.hand.length === handBefore3, "非合体時はドローしない")
}

console.log("=== 6. SD48-X02-e2 & WS-4: 創界神合体中【神域】シンボル6色扱い（ネクサス色は不変・他色カード軽減に実使用・分離で元に戻る・手札6色） ===")
{
    const all6 = ["red", "purple", "green", "white", "yellow", "blue"] as const
    // Q21645・Q21646: 手札でも6色扱い
    for (const c of all6) {
        assert(cardHasColor(getCard(ALAMANDY), c), `SD48-X02はカードとして${c}色を持つ`)
    }

    const s = game("x02-e2-ws4")
    s.phase = "main"
    const gw = putGw(s, "p1", APOLLON_GW, 1)
    const br = putCombinedBrave(s, "p1", gw, ALAMANDY)

    // 【神域】の colorAs はシンボル色だけに載り、ネクサス自体の色変更（colorsAsContinuous / colorOnlyAsContinuous）には入らない
    assert(
        all6.every((c) => gw.symbolColorsAsContinuous?.includes(c)),
        `【神域】で創界神ネクサスのシンボルが6色扱い（${gw.symbolColorsAsContinuous?.join(",")}）`,
    )
    assert(
        (gw.colorsAsContinuous ?? []).every((c) => c === "red") && gw.colorOnlyAsContinuous === undefined,
        `【神域】ではネクサス自体の色に赤以外は付かない（colorsAsContinuous=${gw.colorsAsContinuous?.join(",") ?? "なし"}）`,
    )

    // 別色のカード（紫 BS01-031・緑 BS01-056・黄 BS48-RV011）の軽減に使えることを実コストで確認
    const purpleCard = getCard(PURPLE_SPIRIT)
    const greenCard = getCard(GREEN_SPIRIT)
    const yellowCard = getCard(MAIKA_DRAW)
    assert(effectiveCost(s, "p1", purpleCard) < purpleCard.cost, `紫カードが軽減される（${effectiveCost(s, "p1", purpleCard)} < ${purpleCard.cost}）`)
    assert(effectiveCost(s, "p1", greenCard) < greenCard.cost, `緑カードが軽減される（${effectiveCost(s, "p1", greenCard)} < ${greenCard.cost}）`)
    assert(effectiveCost(s, "p1", yellowCard) < yellowCard.cost, `黄カードが軽減される（${effectiveCost(s, "p1", yellowCard)} < ${yellowCard.cost}）`)

    // 実際に手札から紫スピリットを軽減コストで召喚してリザーブ消費を確認
    s.players.p1.hand = [PURPLE_SPIRIT]
    const reserveBefore = s.players.p1.reserve
    const expectedPay = effectiveCost(s, "p1", purpleCard)
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "紫スピリットを軽減コストで召喚")
    assert(s.players.p1.reserve === reserveBefore - expectedPay - 1, `実際の支払いが軽減後コスト（${expectedPay}）＋召喚コア1`)

    // 召喚した紫スピリットを盤面から除いたうえで分離し、元に戻ることを確認
    s.players.p1.field.spirits = []
    detachBraveByEffect(s, "p1", gw, br)
    // アポローン自身の「シンボルは赤としても扱う」もシンボル側の枠に入る（#2599）ので、分離後は赤だけが残る
    assert(
        (gw.symbolColorsAsContinuous ?? []).every((c) => c === "red") && gw.symbolColorsAsContinuous?.includes("red") === true,
        `分離後はシンボル6色扱いが消えて赤だけ残る（${gw.symbolColorsAsContinuous?.join(",")}）`,
    )
    assert(effectiveCost(s, "p1", purpleCard) === purpleCard.cost, "分離後は紫カードが軽減されない")
    assert(effectiveCost(s, "p1", greenCard) === greenCard.cost, "分離後は緑カードが軽減されない")
    assert(effectiveCost(s, "p1", yellowCard) === yellowCard.cost, "分離後は黄カードが軽減されない")
}

console.log("✅ part2205 完了")
