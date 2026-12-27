// smoke パート2107（CB08-u04：組3 + FCB08-6/7/9/10/11/25）
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    enableSoulCore,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { effectiveBp } from "../../shared/rules/bp"
import { kourinCheck } from "../../shared/rules/kourin"
import { hasFullEffectImmunity } from "../../shared/rules/resistance"
import { countSymbols, flexibleSymbolUnits, instanceSymbolCount } from "../../shared/rules/symbols"
import { effectiveCost } from "../../shared/cost"

// 対象カード
const CHO_GEMDEUS = "CB08-033" // 超ゲムデウス
const MAD_ROGUE = "CB08-034" // 仮面ライダーマッドローグ
const EXAID_LVX = "CB08-039" // 仮面ライダーエグゼイド ダブルアクションゲーマー レベルX
const GENM_LV1 = "CB08-044" // 仮面ライダーゲンム アクションゲーマー レベル1
const GENM_BILLION = "CB08-045" // 仮面ライダーゲンム ゴッドマキシマムゲーマー レベルビリオン
const ZANVAT = "CB08-069" // 魔皇剣ザンバットソード
const TAJADOL = "CB08-X05" // 仮面ライダーオーズ タジャドル コンボ（最終回ver.）

// 補助カード
const GEMDEUS_CHRONOS = "CB08-032" // ゲムデウスクロノス（カード名に「クロノス」「ゲムデウス」）
const SHIN_KUROTO = "CB06-CP02" // 新檀黎斗（創界神ネクサス）
const ZEUS = "BS46-X09" // 創界神ゼウス（檀黎斗以外の創界神ネクサス）
const SANDY_HOST = "BSC33-040" // ［学園制服］サンディ・Z・レオノーラ（コスト5・Lv2以上で《神煌臨》時に2ドロー）
const SANDY_GOD_KOURIN = "BSC33-X06" // 《神煌臨：「サンディ・Z・レオノーラ」》
const PURPLE_C6_SP = "CB08-034" // 仮面ライダーマッドローグ（紫/白・コスト6）
const EVOLT_MONSTER = "CB08-035" // エボルト（怪人態）（コスト7・【チェンジ】で「エボル」と入れ替え）
const KIVA_FLIGHT = "CB08-031" // 仮面ライダーキバ 飛翔態（コスト9・カード名に「キバ」）
const GAMER_SP = "CB08-044" // 仮面ライダーゲンム アクションゲーマー レベル1（カード名に「ゲーマー」を含む）
const VANILLA = "BS01-002" // 赤・コスト1・BP1000
const COST4_SP = "BS01-011" // 赤・コスト4・BP4000

function createGame() {
    const s = rawCreateGame("g2107", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
    s.turn = 2
    s.phase = "main"
    s.interactiveTargets = true
    s.players.p1.hand = []
    s.players.p2.hand = []
    return s
}

function inst(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function resolveAll(state: ReturnType<typeof createGame>, pickOption?: (opts: string[]) => string) {
    let guard = 0
    while (state.pendingChoice !== null && guard < 40) {
        const ch = state.pendingChoice
        if (ch.orderPick) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", order: ch.orderPick.keys })
            assert(err === null, `順番選択が通ること: ${err}`)
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            const opt = pickOption ? pickOption(ch.options) : ch.options[0]!
            const err = handleAction(state, ch.pid, { type: "resolveChoice", option: opt })
            assert(err === null, `オプション選択が通ること: ${err}`)
        } else if (ch.kind === "target" && ch.candidates.length > 0) {
            if (ch.selectedIds !== undefined) {
                const nextId = ch.candidates.find((id) => !ch.selectedIds!.includes(id))
                const err = nextId !== undefined
                    ? handleAction(state, ch.pid, { type: "resolveChoice", instanceId: nextId })
                    : handleAction(state, ch.pid, { type: "resolveChoice" })
                assert(err === null, `複数対象選択が通ること: ${err}`)
            } else {
                const err = handleAction(state, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! })
                assert(err === null, `対象選択が通ること: ${err}`)
            }
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices[0]! })
            assert(err === null, `カード選択が通ること: ${err}`)
        } else {
            assert(false, `想定外の pendingChoice: ${ch.kind}`)
            break
        }
        guard++
    }
}

// ---------------------------------------------------------------------------
// 1. CB08-045（FCB08-11《檀黎斗神煌臨》）
// ---------------------------------------------------------------------------
{
    // 1-a. 檀黎斗以外の創界神ネクサス（創界神ゼウス）のコアでは《檀黎斗神煌臨》できない
    const s = createGame()
    enableSoulCore(s, { zone: "trash" })
    const host = inst(PURPLE_C6_SP, 2)
    const zeus = inst(ZEUS, 2)
    s.players.p1.field.spirits.push(host)
    s.players.p1.field.grandwalkers.push(zeus)
    s.players.p1.hand.push(GENM_BILLION)
    toAttackPhase(s)
    s.isFlashTiming = true
    s.priorityPlayer = "p1"
    const res = kourinCheck(s, "p1", 0, host.instanceId)
    assert(typeof res === "string" && res.includes("檀黎斗神煌臨"), `ゼウスのコアでは檀黎斗神煌臨できないこと: ${JSON.stringify(res)}`)
}
{
    // 1-b. 「新檀黎斗」のコア1個を相手スピリットに置いて《檀黎斗神煌臨》でき、煌臨時効果で相手スピリットをデッキ下に戻し紫シンボル+1
    const s = createGame()
    enableSoulCore(s, { zone: "trash" })
    const host = inst(PURPLE_C6_SP, 2)
    const kuroto = inst(SHIN_KUROTO, 2)
    const oppSp = inst(COST4_SP, 2)
    s.players.p1.field.spirits.push(host)
    s.players.p1.field.grandwalkers.push(kuroto)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p1.hand.push(GENM_BILLION)
    toAttackPhase(s)
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: host.instanceId })
    assert(atkErr === null, `アタック宣言が通ること: ${atkErr}`)
    const passErr = handleAction(s, "p2", { type: "pass" })
    assert(passErr === null, `相手パスが通ること: ${passErr}`)
    const kErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kErr === null, `新檀黎斗コアで檀黎斗神煌臨できること: ${kErr}`)
    // コア置き先選択で相手スピリットを選ぶ → その後煌臨時で相手スピリットをデッキ下に戻す
    assert(s.pendingChoice !== null && s.pendingChoice.kind === "target", "コア置き先スピリットの選択待ちになること")
    assert(s.pendingChoice!.candidates.includes(oppSp.instanceId), "相手スピリットもコア置き先候補に含まれること")
    const pickDestErr = handleAction(s, "p1", { type: "resolveChoice", instanceId: oppSp.instanceId })
    assert(pickDestErr === null, `相手スピリットへコアを置けること: ${pickDestErr}`)
    resolveAll(s)
    assert(host.cardId === GENM_BILLION, `ゲンムが重なっていること: ${host.cardId}`)
    assert(s.players.p2.field.spirits.length === 0, "煌臨時効果で相手スピリットがデッキ下に戻ること")
    assert(instanceSymbolCount(host) === 2, `戻したので総シンボルが2（白1＋紫1）になること: ${instanceSymbolCount(host)}`)
    assert(countSymbols(s.players.p1, ["purple"]) === 1, `紫シンボルが1追加されること: ${countSymbols(s.players.p1, ["purple"])}`)
    assert(countSymbols(s.players.p1, ["white"]) === 1, `本来の白シンボル1が残ること: ${countSymbols(s.players.p1, ["white"])}`)
}
{
    // 1-c. Q13576：《神煌臨》を条件にする BSC33-040 は《神煌臨》では2ドローするが、《檀黎斗神煌臨》ではドローしない
    const sGod = createGame()
    enableSoulCore(sGod, { zone: "reserve" })
    const sandy1 = inst(SANDY_HOST, 2) // Lv2
    sGod.players.p1.field.spirits.push(sandy1)
    sGod.players.p1.hand.push(SANDY_GOD_KOURIN)
    toAttackPhase(sGod)
    sGod.isFlashTiming = true
    sGod.priorityPlayer = "p1"
    const handBeforeGod = sGod.players.p1.hand.length
    const gErr = handleAction(sGod, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sandy1.instanceId })
    assert(gErr === null, `通常の神煌臨が通ること: ${gErr}`)
    resolveAll(sGod)
    assert(sGod.players.p1.hand.length === handBeforeGod - 1 + 2, `通常の神煌臨ではBSC33-040が2ドローすること: ${sGod.players.p1.hand.length}`)

    const sKuroto = createGame()
    enableSoulCore(sKuroto, { zone: "reserve" })
    const sandy2 = inst(SANDY_HOST, 2) // Lv2
    // 紫/白＆コスト5以上の条件を満たすため紫の色を時限付与
    sKuroto.timedEffects.push({
        ownerPid: "p1",
        target: { kind: "instance", instanceId: sandy2.instanceId },
        until: "turn",
        content: [{ type: "color", color: "purple" }],
    })
    sKuroto.players.p1.field.spirits.push(sandy2)
    refreshLevelAsOverrides(sKuroto)
    sKuroto.players.p1.hand.push(GENM_BILLION)
    toAttackPhase(sKuroto)
    sKuroto.isFlashTiming = true
    sKuroto.priorityPlayer = "p1"
    const handBeforeK = sKuroto.players.p1.hand.length
    const kErr = handleAction(sKuroto, "p1", { type: "kourin", handIndex: 0, targetInstanceId: sandy2.instanceId })
    assert(kErr === null, `檀黎斗神煌臨が通ること: ${kErr}`)
    resolveAll(sKuroto)
    assert(sandy2.cardId === GENM_BILLION, "檀黎斗神煌臨で重なっていること")
    assert(sKuroto.players.p1.hand.length === handBeforeK - 1, `Q13576：檀黎斗神煌臨ではBSC33-040の神煌臨条件が反応しないこと: ${sKuroto.players.p1.hand.length}`)
}
{
    // 1-d. CB08-045 e2b（アタック時：相手不在で戻せなかったときシンボル追加されない）＋ e3（Lv2フラッシュでトラッシュからゲーマーを2コスト召喚、Lv1では不可）
    const s = createGame()
    const genm = inst(GENM_BILLION, 1) // Lv1
    s.players.p1.field.spirits.push(genm)
    s.players.p1.reserve = 5
    s.players.p1.trashCards.push(GAMER_SP)
    toAttackPhase(s)
    const atkErr = handleAction(s, "p1", { type: "attack", instanceId: genm.instanceId })
    assert(atkErr === null, `アタック宣言が通ること: ${atkErr}`)
    resolveAll(s)
    assert(countSymbols(s.players.p1, ["purple"]) === 0, "相手スピリットを戻していないので紫シンボルが追加されないこと")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    // Lv1 では e3 は起動不可
    const lv1Err = handleAction(s, "p1", { type: "activateAbility", instanceId: genm.instanceId, effectId: "CB08-045-e3" })
    assert(lv1Err !== null, "Lv1ではCB08-045-e3を起動できないこと")
    // Lv2 に上げて e3 を起動：トラッシュのゲーマーを固定2コストで召喚
    genm.cores = 3
    refreshLevelAsOverrides(s)
    const lv2Err = handleAction(s, "p1", { type: "activateAbility", instanceId: genm.instanceId, effectId: "CB08-045-e3" })
    assert(lv2Err === null, `Lv2でCB08-045-e3を起動できること: ${lv2Err}`)
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === GAMER_SP), "トラッシュからゲーマーが召喚されていること")
    assert(!s.players.p1.trashCards.includes(GAMER_SP), "トラッシュからゲーマーが減っていること")
    assert(s.players.p1.reserve === 2, `固定2コスト＋召喚維持1コア＝3コア消費してリザーブ2になること: ${s.players.p1.reserve}`)
}

// ---------------------------------------------------------------------------
// 2. CB08-034（仮面ライダーマッドローグ）＆ CB08-069（魔皇剣ザンバットソード）
// ---------------------------------------------------------------------------
{
    // 2-a. CB08-034 e1a（重複不可：エボル召喚で手札+トラッシュの2枚から1枚だけ無償召喚）＋ e2（召喚時2ドロー）
    const s = createGame()
    s.players.p1.reserve = 12
    s.players.p1.hand.push(EVOLT_MONSTER, MAD_ROGUE)
    s.players.p1.trashCards.push(MAD_ROGUE)
    const sumErr = handleAction(s, "p1", { type: "summon", handIndex: 0, paySources: [] })
    assert(sumErr === null, `エボルト召喚が通ること: ${sumErr}`)
    resolveAll(s)
    const madCount = s.players.p1.field.spirits.filter((sp) => sp.cardId === MAD_ROGUE).length
    assert(madCount === 1, `重複不可によりマッドローグは1体だけ召喚されること: ${madCount}`)
    assert(s.players.p1.hand.length === 2, `召喚時効果で2ドローしていること: ${s.players.p1.hand.length}`)
}
{
    // 2-b. CB08-034 e1b ＆ CB08-069 e1（エボルト【チェンジ】でコスト7の「エボル」が手札から入れ替わったとき、トラッシュのマッドローグ無償召喚＆トラッシュのザンバットソード1コスト召喚）
    const s = createGame()
    s.players.p1.reserve = 12
    const evoltOnField = inst(EVOLT_MONSTER, 2)
    s.players.p1.field.spirits.push(evoltOnField)
    s.players.p1.hand.push(EVOLT_MONSTER)
    s.players.p1.trashCards.push(MAD_ROGUE, ZANVAT)
    const chErr = handleAction(s, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-035-e1", paySources: [] })
    assert(chErr === null, `エボルトのチェンジ使用が通ること: ${chErr}`)
    resolveAll(s)
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === MAD_ROGUE), "入れ替わりでトラッシュのマッドローグが無償召喚されること")
    assert(s.players.p1.field.spirits.some((sp) => sp.cardId === ZANVAT), "コスト6以上の入れ替わりでトラッシュのザンバットソードが1コスト召喚されること")
}
{
    // 2-c. CB08-034 e3a/e3b（Lv2以上でアタック時、相手は他スピリット1体を破壊しなければブロック不可。Lv1では通常ブロック可）
    const s = createGame()
    const mad = inst(MAD_ROGUE, 3) // Lv2
    const oppOnly = inst(COST4_SP, 2)
    s.players.p1.field.spirits.push(mad)
    s.players.p2.field.spirits.push(oppOnly)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: mad.instanceId }) === null, "マッドローグLv2アタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "フラッシュパス1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "フラッシュパス2")
    // 相手はスピリット1体しかいないのでブロック不可（Q13559）
    const blkErr = handleAction(s, "p2", { type: "block", instanceId: oppOnly.instanceId })
    assert(blkErr !== null, "相手スピリット1体のみではマッドローグLv2をブロックできないこと")

    // 相手スピリットが2体なら他1体破壊でブロック可、またエボルがアタックしても e3b が働く
    const s2 = createGame()
    const mad2 = inst(MAD_ROGUE, 3) // Lv2
    const evolt2 = inst(EVOLT_MONSTER, 1)
    const opp1 = inst(COST4_SP, 2)
    const opp2 = inst(VANILLA, 1)
    s2.players.p1.field.spirits.push(mad2, evolt2)
    s2.players.p2.field.spirits.push(opp1, opp2)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: evolt2.instanceId }) === null, "エボルアタック")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "パス1")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "パス2")
    const blk2Err = handleAction(s2, "p2", { type: "block", instanceId: opp1.instanceId })
    assert(blk2Err === null, `他スピリットがいればブロック宣言できること: ${blk2Err}`)
    resolveAll(s2)
    assert(!s2.players.p2.field.spirits.some((sp) => sp.instanceId === opp2.instanceId), "ブロックの対価で他スピリットが破壊されていること")

    // Lv1 のときは制約が働かず1体でもブロックできる
    const s3 = createGame()
    const madLv1 = inst(MAD_ROGUE, 1) // Lv1
    const oppSolo = inst(COST4_SP, 2)
    s3.players.p1.field.spirits.push(madLv1)
    s3.players.p2.field.spirits.push(oppSolo)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: madLv1.instanceId }) === null, "マッドローグLv1アタック")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "パス1")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "パス2")
    const blk3Err = handleAction(s3, "p2", { type: "block", instanceId: oppSolo.instanceId })
    assert(blk3Err === null, `Lv1では1体でもブロックできること: ${blk3Err}`)
}
{
    // 2-d. CB08-069 e2（合体中アタック時フラッシュ：デッキ上3枚除外でBP+3000）＆ e3（相手破壊バトル終了時ライフ1リザーブ）
    const s = createGame()
    const kiva = inst(KIVA_FLIGHT, 2)
    const zanvat = inst(ZANVAT, 0)
    zanvat.braveCombined = true
    kiva.braveRefs = [{ slot: "single", instanceId: zanvat.instanceId }]
    s.players.p1.field.combinedBraves.push(zanvat)
    const oppWeak = inst(VANILLA, 1) // BP1000
    s.players.p1.field.spirits.push(kiva)
    s.players.p2.field.spirits.push(oppWeak)
    refreshLevelAsOverrides(s)
    const bpBefore = effectiveBp(s, "p1", kiva)
    const deckBefore = s.players.p1.deck.length
    const lifeBefore = s.players.p2.life
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kiva.instanceId }) === null, "合体キバアタック")
    resolveAll(s)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    const actErr = handleAction(s, "p1", { type: "activateAbility", instanceId: zanvat.instanceId, effectId: "CB08-069-e2" })
    assert(actErr === null, `ザンバットソードe2起動が通ること: ${actErr}`)
    resolveAll(s)
    assert(s.players.p1.deck.length === deckBefore - 3, "デッキから3枚除外されたこと")
    assert(s.players.p1.excludedCards.length === 3, "除外領域に3枚置かれたこと")
    assert(effectiveBp(s, "p1", kiva) === bpBefore + 3000, `BPが+3000されていること: ${effectiveBp(s, "p1", kiva)} vs ${bpBefore + 3000}`)
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス3")
    // 相手がブロック → ブロック後フラッシュパス → BP負け破壊 → バトル終了時に相手ライフ1をリザーブへ
    assert(handleAction(s, "p2", { type: "block", instanceId: oppWeak.instanceId }) === null, "相手ブロック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "ブロック後パス1")
    assert(handleAction(s, "p1", { type: "pass" }) === null, "ブロック後パス2")
    resolveAll(s)
    assert(s.players.p2.field.spirits.length === 0, "相手スピリットがバトルで破壊されたこと")
    assert(s.players.p2.life === lifeBefore - 1, `バトル終了時に相手ライフが1減ること: ${s.players.p2.life} vs ${lifeBefore - 1}`)
}

console.log("=== 3. CB08-033 超ゲムデウス（FCB08-6: exceptSourceFilter＋コスト1アタックコア除去＋紫シンボル追加） ===")
{
    // 3-a. 《煌臨：「クロノス」/「ゲムデウス」》と【煌臨中】の耐性例外（コスト1相手スピリットのみ貫通）
    const s = createGame()
    enableSoulCore(s, { zone: "reserve" })
    const hostChronos = inst(GEMDEUS_CHRONOS, 3)
    const nonTarget = inst(VANILLA, 2)
    s.players.p1.field.spirits.push(hostChronos, nonTarget)
    s.players.p1.hand.push(CHO_GEMDEUS)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: hostChronos.instanceId }) === null, "クロノスアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    assert(kourinCheck(s, "p1", 0, nonTarget.instanceId) !== null, "非対象スピリットには煌臨できないこと")
    const kChk = kourinCheck(s, "p1", 0, hostChronos.instanceId)
    assert(typeof kChk !== "string", `クロノスには煌臨できること: ${JSON.stringify(kChk)}`)
    const kErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: hostChronos.instanceId })
    assert(kErr === null, `超ゲムデウス煌臨が通ること: ${kErr}`)
    resolveAll(s)
    const cho = s.players.p1.field.spirits.find((sp) => sp.cardId === CHO_GEMDEUS)!
    assert(cho !== undefined && (cho.kourinOrigins?.length ?? 0) >= 1, "超ゲムデウスが煌臨中であること")

    const oppCost1 = inst(VANILLA, 1) // コスト1
    const oppCost4 = inst(COST4_SP, 2) // コスト4
    s.players.p2.field.spirits.push(oppCost1, oppCost4)
    refreshLevelAsOverrides(s)
    assert(hasFullEffectImmunity(s, "p1", cho, "spirit", "opponent", oppCost1.instanceId) === false, "コスト1相手スピリットの効果は受けること")
    assert(hasFullEffectImmunity(s, "p1", cho, "spirit", "opponent", oppCost4.instanceId) === true, "コスト4相手スピリットの効果は受けないこと")
    assert(hasFullEffectImmunity(s, "p1", cho, "magic", "opponent") === true, "相手マジックの効果は受けないこと")
    assert(hasFullEffectImmunity(s, "p1", cho, "nexus", "opponent") === true, "相手ネクサスの効果は受けないこと")

    // 非煌臨中なら耐性が働かないこと
    const sPlain = createGame()
    const choPlain = inst(CHO_GEMDEUS, 3)
    const opp4 = inst(COST4_SP, 2)
    sPlain.players.p1.field.spirits.push(choPlain)
    sPlain.players.p2.field.spirits.push(opp4)
    refreshLevelAsOverrides(sPlain)
    assert(hasFullEffectImmunity(sPlain, "p1", choPlain, "spirit", "opponent", opp4.instanceId) === false, "非煌臨中は相手効果への耐性がないこと")
}
{
    // 3-b. 【煌臨中】コスト1相手スピリットのアタック時に自身のコア2個をリザーブへ（コスト4では不発）
    const s = createGame()
    const cho = inst(CHO_GEMDEUS, 4)
    cho.kourinOrigins = [GEMDEUS_CHRONOS]
    const oppCost1 = inst(VANILLA, 1)
    const oppCost4 = inst(COST4_SP, 1)
    s.players.p1.field.spirits.push(cho)
    s.players.p2.field.spirits.push(oppCost1, oppCost4)
    s.turnPlayer = "p2"
    toAttackPhase(s)
    const coresBefore = cho.cores
    const resBefore = s.players.p1.reserve
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppCost4.instanceId }) === null, "コスト4アタック")
    resolveAll(s)
    assert(cho.cores === coresBefore, "コスト4アタックではコアが抜かれないこと")
    // バトルを流してコスト1でアタック
    assert(handleAction(s, "p1", { type: "pass" }) === null, "パス1")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "パス2")
    assert(handleAction(s, "p1", { type: "takeLife" }) === null, "ライフで受ける")
    resolveAll(s)
    const resBeforeCost1 = s.players.p1.reserve
    assert(handleAction(s, "p2", { type: "attack", instanceId: oppCost1.instanceId }) === null, "コスト1アタック")
    resolveAll(s)
    assert(cho.cores === coresBefore - 2, `コスト1アタックでコアが2個減ること: ${cho.cores} vs ${coresBefore - 2}`)
    assert(s.players.p1.reserve === resBeforeCost1 + 2, `リザーブが2個増えること: ${s.players.p1.reserve} vs ${resBeforeCost1 + 2}`)
}
{
    // 3-c. Lv2・Lv3『自分のアタックステップ』紫シンボル+1（クロノス等には乗る、非対象・メインステップ・Lv1では乗らない）
    const s = createGame()
    const cho = inst(CHO_GEMDEUS, 3) // Lv2
    const chronos = inst(GEMDEUS_CHRONOS, 1)
    const other = inst(VANILLA, 1)
    s.players.p1.field.spirits.push(cho, chronos, other)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(chronos) === 1, "メインステップではシンボルが増えないこと")
    toAttackPhase(s)
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(chronos) === 2, `自アタックステップLv2でクロノスに紫シンボル+1: ${instanceSymbolCount(chronos)}`)
    assert(instanceSymbolCount(other) === 1, "対象外スピリットにはシンボルが増えないこと")
    cho.cores = 1 // Lv1へ下げる
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(chronos) === 1, "Lv1ではシンボルが増えないこと")
}

console.log("=== 4. CB08-044 仮面ライダーゲンム アクションゲーマー レベル1（FCB08-10: alsoGodSymbol） ===")
{
    // 4-a. 召喚時：2コスト支払ってデッキ上3枚オープン→「檀黎斗」ネクサス1枚を手札へ、残り破棄
    const s = createGame()
    s.interactiveTargets = false
    s.players.p1.reserve = 5
    s.players.p1.hand.push(GENM_LV1)
    s.players.p1.deck.unshift(VANILLA, SHIN_KUROTO, VANILLA) // 先頭がデッキ上
    const trashBefore = s.players.p1.trashCards.length
    const sErr = handleAction(s, "p1", { type: "summon", handIndex: 0 })
    assert(sErr === null, `ゲンムLv1召喚が通ること: ${sErr}`)
    resolveAll(s)
    assert(s.players.p1.hand.includes(SHIN_KUROTO), "新檀黎斗が手札に加わっていること")
    assert(s.players.p1.trashCards.length === trashBefore + 2, `残り2枚がトラッシュに破棄されていること: ${s.players.p1.trashCards.length - trashBefore}`)

    // 4-b. Lv2・Lv3：白シンボルを紫/神としても扱う（総シンボル数は1のまま・Lv1では白のみ）
    const genm = s.players.p1.field.spirits.find((sp) => sp.cardId === GENM_LV1)!
    genm.cores = 1 // Lv1
    refreshLevelAsOverrides(s)
    assert(countSymbols(s.players.p1, ["white"]) === 1, "Lv1で白シンボル1")
    assert(countSymbols(s.players.p1, ["purple"]) === 0, "Lv1では紫シンボルとして扱われないこと")
    assert(countSymbols(s.players.p1, ["god"]) === 0, "Lv1では神シンボルとして扱われないこと")

    genm.cores = 2 // Lv2
    refreshLevelAsOverrides(s)
    assert(instanceSymbolCount(genm) === 1, "Lv2でも総シンボル数は1のまま")
    assert(countSymbols(s.players.p1, ["white"]) === 1, "Lv2で白シンボル1")
    assert(countSymbols(s.players.p1, ["purple"]) === 1, "Lv2で紫シンボルとしても扱うこと")
    assert(countSymbols(s.players.p1, ["god"]) === 1, "Lv2で神シンボルとしても扱うこと")
    assert(flexibleSymbolUnits(s.players.p1).length === 1, "flexibleSymbolUnitsが1単位（白/紫/神）であること")
    // 軽減確認：ゲンムLv1単体では紫/白/神すべてに軽減を持つゲンムビリオン(コスト8)のコストは1だけ下がる（7）
    const billionCost = effectiveCost(s, "p1", getCard(GENM_BILLION))
    assert(billionCost === 7, `1シンボルで3軽減を多重消化せずコスト7になること: ${billionCost}`)
    // 神軽減しか持たないカード（CB08-039: コスト3、軽減[白, 神] → 1軽減で2）
    const exaidCost = effectiveCost(s, "p1", getCard(EXAID_LVX))
    assert(exaidCost === 2, `白/神の1シンボルで軽減1（コスト2）になること: ${exaidCost}`)
}

console.log("=== 5. CB08-039 仮面ライダーエグゼイド ダブルアクションゲーマー レベルX（FCB08-9: requireAllPicks） ===")
{
    const EXAID_R = "CB08-041"
    const EXAID_L = "CB08-042"
    // 5-a. 召喚時：デッキ上3枚オープン→「ゲーマー」スピリット1枚を手札へ、残り破棄
    const s = createGame()
    s.players.p1.reserve = 5
    s.players.p1.hand.push(EXAID_LVX)
    s.players.p1.deck.unshift(VANILLA, GAMER_SP, VANILLA)
    const trashBefore = s.players.p1.trashCards.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0 }) === null, "エグゼイドLvX召喚")
    resolveAll(s)
    assert(s.players.p1.hand.includes(GAMER_SP), "ゲーマーが手札に加わっていること")
    assert(s.players.p1.trashCards.length === trashBefore + 2, `残り2枚が破棄されていること: ${s.players.p1.trashCards.length - trashBefore}`)

    // 5-b. Q13568：Lのみ（Rなし）ではフラッシュ効果を発揮できないこと
    const sOnlyL = createGame()
    const lvx1 = inst(EXAID_LVX, 1)
    sOnlyL.players.p1.field.spirits.push(lvx1)
    sOnlyL.players.p1.hand.push(EXAID_L)
    sOnlyL.players.p1.reserve = 5
    toAttackPhase(sOnlyL)
    assert(handleAction(sOnlyL, "p1", { type: "attack", instanceId: lvx1.instanceId }) === null, "アタック")
    assert(handleAction(sOnlyL, "p2", { type: "pass" }) === null, "相手パス")
    const onlyLErr = handleAction(sOnlyL, "p1", { type: "activateAbility", instanceId: lvx1.instanceId, effectId: "CB08-039-e2" })
    assert(onlyLErr !== null, `Q13568：Lだけでは発揮できないこと: ${onlyLErr}`)

    // 5-c. Lが手札・Rがトラッシュに揃っていれば、自身を手札に戻して両方1枚ずつ無償召喚できること
    const sBoth = createGame()
    const lvx2 = inst(EXAID_LVX, 2)
    sBoth.players.p1.field.spirits.push(lvx2)
    sBoth.players.p1.hand.push(EXAID_L)
    sBoth.players.p1.trashCards.push(EXAID_R)
    sBoth.players.p1.reserve = 5
    toAttackPhase(sBoth)
    assert(handleAction(sBoth, "p1", { type: "attack", instanceId: lvx2.instanceId }) === null, "アタック")
    assert(handleAction(sBoth, "p2", { type: "pass" }) === null, "相手パス")
    const bothErr = handleAction(sBoth, "p1", { type: "activateAbility", instanceId: lvx2.instanceId, effectId: "CB08-039-e2" })
    assert(bothErr === null, `L(手札)+R(トラッシュ)が揃えば発揮できること: ${bothErr}`)
    resolveAll(sBoth)
    assert(sBoth.players.p1.hand.includes(EXAID_LVX), "レベルXが手札に戻っていること")
    assert(sBoth.players.p1.field.spirits.some((sp) => sp.cardId === EXAID_L), "レベルXX Lが召喚されていること")
    assert(sBoth.players.p1.field.spirits.some((sp) => sp.cardId === EXAID_R), "レベルXX Rが召喚されていること")
}

console.log("=== 6. CB08-X05 仮面ライダーオーズ タジャドル コンボ（最終回ver.）（FCB08-25: deckTop fillTo＋ownBraves.color＋lastCost破壊） ===")
{
    const OOO_HOST = "CB08-066" // 青・コスト8スピリット
    const ANKH_BRAVE = "CB08-071" // 青/紫ブレイヴ（アンク）
    // 6-a. 煌臨時：デッキ上から7枚になるように追加（Q13645）＋青ブレイヴありで追加カードのコスト合計まで相手破壊（Q13647）
    const s = createGame()
    s.interactiveTargets = false
    enableSoulCore(s, { zone: "reserve" })
    const host = inst(OOO_HOST, 3)
    const ankh = inst(ANKH_BRAVE, 1) // スピリット状態の青ブレイヴ
    const oppA = inst(COST4_SP, 1) // コスト4
    const oppB = inst(VANILLA, 1) // コスト1
    const oppC = inst(OOO_HOST, 1) // コスト8（合計6では破壊できない）
    s.players.p1.field.spirits.push(host, ankh)
    s.players.p2.field.spirits.push(oppA, oppB, oppC)
    s.players.p1.hand.push(TAJADOL)
    // デッキ上6枚をすべてコスト1（VANILLA）→ 追加6枚（煌臨元計7枚）、コスト合計6 → コスト4＋コスト1＝5を破壊、コスト8は残る
    s.players.p1.deck.unshift(VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA)
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: ankh.instanceId }) === null, "アンクアタック")
    assert(handleAction(s, "p2", { type: "pass" }) === null, "相手パス")
    const kErr = handleAction(s, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host.instanceId })
    assert(kErr === null, `タジャドル煌臨が通ること: ${kErr}`)
    resolveAll(s)
    const taj = s.players.p1.field.spirits.find((sp) => sp.cardId === TAJADOL)!
    assert(taj !== undefined, "タジャドルが場にいること")
    assert((taj.kourinOrigins?.length ?? 0) === 7, `Q13645：煌臨元が7枚になるまで追加されること: ${taj.kourinOrigins?.length}`)
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppA.instanceId), "Q13647：コスト4の相手が破壊されること")
    assert(!s.players.p2.field.spirits.some((sp) => sp.instanceId === oppB.instanceId), "Q13647：コスト1の相手も合計6以内で破壊されること")
    assert(s.players.p2.field.spirits.some((sp) => sp.instanceId === oppC.instanceId), "Q13647：コスト8の相手は合計6超過で残ること")

    // 6-b. Q13646：青以外のブレイヴ（紫ブレイヴ）が青スピリットに合体していても「青のブレイヴ」には数えず破壊しないこと
    const sNoBlue = createGame()
    sNoBlue.interactiveTargets = false
    enableSoulCore(sNoBlue, { zone: "reserve" })
    const atk2 = inst(VANILLA, 1)
    const host2 = inst(OOO_HOST, 3)
    const purpleBrave = inst(ZANVAT, 0)
    purpleBrave.braveCombined = true
    host2.braveRefs = [{ slot: "single", instanceId: purpleBrave.instanceId }]
    sNoBlue.players.p1.field.combinedBraves.push(purpleBrave)
    const oppLow = inst(VANILLA, 1)
    sNoBlue.players.p1.field.spirits.push(atk2, host2)
    sNoBlue.players.p2.field.spirits.push(oppLow)
    sNoBlue.players.p1.hand.push(TAJADOL)
    toAttackPhase(sNoBlue)
    assert(handleAction(sNoBlue, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "アタック2")
    assert(handleAction(sNoBlue, "p2", { type: "pass" }) === null, "相手パス")
    assert(handleAction(sNoBlue, "p1", { type: "kourin", handIndex: 0, targetInstanceId: host2.instanceId }) === null, "タジャドル煌臨2")
    resolveAll(sNoBlue)
    assert(sNoBlue.players.p2.field.spirits.some((sp) => sp.instanceId === oppLow.instanceId), "Q13646：青スピリット合体中の紫ブレイヴでは破壊が起きないこと")

    // 6-c. Lv2・Lv3アタック時：バトル終了時に煌臨元1枚を破棄して回復
    const sAtk = createGame()
    sAtk.interactiveTargets = false
    const tajAtk = inst(TAJADOL, 3) // Lv2
    tajAtk.kourinOrigins = [OOO_HOST, VANILLA]
    sAtk.players.p1.field.spirits.push(tajAtk)
    toAttackPhase(sAtk)
    assert(handleAction(sAtk, "p1", { type: "attack", instanceId: tajAtk.instanceId }) === null, "タジャドルアタック")
    assert(handleAction(sAtk, "p2", { type: "pass" }) === null, "パス1")
    assert(handleAction(sAtk, "p1", { type: "pass" }) === null, "パス2")
    assert(handleAction(sAtk, "p2", { type: "takeLife" }) === null, "ライフ受け")
    resolveAll(sAtk)
    assert(tajAtk.isRested === false, "バトル終了時に煌臨元1枚破棄して回復していること")
    assert((tajAtk.kourinOrigins?.length ?? 0) === 1, `煌臨元が2→1枚に減っていること: ${tajAtk.kourinOrigins?.length}`)
}

console.log("✅ part2107 全チェック通過")
