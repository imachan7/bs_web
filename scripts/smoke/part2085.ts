// smoke パート2085（CB07-u01：CB07-001〜CB07-028 の25枚）
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    effectiveBp,
    handleAction,
    refreshLevelAsOverrides,
} from "./helpers"
import { fieldZoneOf } from "../../server/src/logic/state/fieldZoneCheck"
import { runTurnStart, toAttackPhase } from "../../server/src/logic/PhaseManager"
import { canBlock } from "../../shared/block"
import { instCantAttack } from "../../shared/rules/attack"
import { handUsageOptions } from "../../shared/rules/handUsage"

const GUILMON = "CB07-001"
const LEOMON = "CB07-002"
const DARKTYRANNO = "CB07-003"
const GROWMON = "CB07-004"
const MIHIRAMON = "CB07-005"
const INDARAMON = "CB07-006"
const MEGALOGROW = "CB07-007"
const ZHUQIAOMON = "CB07-008"
const MEGIDRAMON = "CB07-009"
const IMPMON = "CB07-010"
const GOBLIMON = "CB07-011"
const ICEDEVIMON = "CB07-012"
const DEVIDRAMON = "CB07-013"
const SANDIRAMON = "CB07-015"
const MAJIRAMON = "CB07-017"
const GULFMON = "CB07-018"
const SINDURAMON = "CB07-019"
const XUANWUMON = "CB07-020"
const TERRIERMON = "CB07-021"
const GUARDROMON = "CB07-022"
const GARGOMON = "CB07-023"
const PAJIRAMON = "CB07-024"
const VAJRAMON = "CB07-026"
const RAPIDMON = "CB07-027"
const BAIHUMON = "CB07-028"

const VANILLA = "BS01-002" // 赤コスト1・BP1000
const NEXUS = "BS01-098" // 燃えさかる戦場（赤の通常ネクサス）
const BRAVE = "BS10-062" // 赤ブレイヴ
const GW = "BS44-X09" // 創界神アポローン
const FLAME_TEMP = "BS01-122" // 赤マジック（BP3000以下全破壊）
const POISON_SHOOT = "BS01-129" // 紫マジック（コア1個リザーブへ）
const DREAM_CHEST = "BS01-147" // 白マジック（相手1体デッキ上へ）

function createGame() {
    const s = rawCreateGame("g2085", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
    s.turn = 2
    s.phase = "main"
    s.interactiveTargets = true
    return s
}

function inst(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function resolveAll(state: ReturnType<typeof createGame>, pickOption?: (opts: string[]) => string) {
    let guard = 0
    while (state.pendingChoice !== null && guard < 25) {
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

function passAllFlash(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.isFlashTiming && guard < 10) {
        assert(handleAction(state, state.priorityPlayer, { type: "pass" }) === null, "フラッシュパス")
        guard++
    }
}

function yieldFlashTo(state: ReturnType<typeof createGame>, pid: "p1" | "p2") {
    let guard = 0
    while (state.isFlashTiming && state.priorityPlayer !== pid && guard < 10) {
        assert(handleAction(state, state.priorityPlayer, { type: "pass" }) === null, "相手フラッシュパス")
        guard++
    }
}

function declineChoice(state: ReturnType<typeof createGame>) {
    const ch = state.pendingChoice
    assert(ch !== null, "任意確認の選択待ちになっていること")
    const noOpt = ch!.options?.find((o) => o.includes("いいえ") || o.includes("しない") || o.includes("使わない") || o.includes("置かない") || o.includes("加えない") || o.includes("破棄しない") || o.includes("召喚しない") || o.includes("指定しない") || o.includes("戻さない"))
    if (noOpt !== undefined) {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice", option: noOpt })
        assert(err === null, `辞退選択が通ること: ${err}`)
        return
    }
    assert(ch!.optional === true, `辞退できる選択待ちであること（options=${JSON.stringify(ch!.options)}）`)
    const err = handleAction(state, ch!.pid, { type: "resolveChoice" })
    assert(err === null, `スキップ辞退が通ること: ${err}`)
}

function startAttack(state: ReturnType<typeof createGame>, pid: "p1" | "p2", attackerId: string) {
    state.turnPlayer = pid
    toAttackPhase(state)
    const err = handleAction(state, pid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通ること: ${err}`)
}

function finishFlashAndBattle(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.battle !== null && guard < 20) {
        if (state.pendingChoice !== null) {
            resolveAll(state)
            guard++
            continue
        }
        if (state.isFlashTiming) {
            const err = handleAction(state, state.priorityPlayer, { type: "pass" })
            assert(err === null, `フラッシュパスが通ること: ${err}`)
            guard++
            continue
        }
        const defender = state.turnPlayer === "p1" ? "p2" : "p1"
        const err = handleAction(state, defender, { type: "takeLife" })
        assert(err === null, `ライフ減少が通ること: ${err}`)
        guard++
    }
}

// =========================================================================
// 1. CB07-001 ギルモン（召喚時5枚オープン＋任意辞退／Lv2【進化：赤】）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 6
    state.players.p1.hand = [GUILMON, GROWMON]
    state.players.p1.deck = [VANILLA, VANILLA, VANILLA, GROWMON, VANILLA]
    const err = handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 2 })
    assert(err === null, `ギルモン召喚が通ること: ${err}`)
    resolveAll(state)
    assert(state.players.p1.hand.includes(GROWMON), "滅龍スピリットを手札に加えること")
    assert(state.players.p1.deck.length === 4, "残った4枚がデッキの下に戻ること")

    // Lv2【進化：赤】
    toAttackPhase(state)
    resolveAll(state)
    const summoned = state.players.p1.field.spirits.find((s) => s.cardId === GROWMON)
    assert(summoned !== undefined && summoned.summonedBy === "shinka", "【進化：赤】でグラウモンが召喚されること")
    assert(state.players.p1.hand.includes(GUILMON), "ギルモンが手札に戻ること")

    // 召喚時の任意辞退
    const s2 = createGame()
    s2.players.p1.reserve = 6
    s2.players.p1.hand = [GUILMON]
    s2.players.p1.deck = [GROWMON, VANILLA, VANILLA, VANILLA, VANILLA]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ギルモン召喚")
    declineChoice(s2)
    assert(s2.players.p1.deck.length === 5, "辞退時はオープンしないこと")
}

// =========================================================================
// 2. CB07-002 レオモン（テイマーズ）（破壊時・消滅時・アタック時1ドロー・Lv3【超進化：赤】）
// =========================================================================
{
    const state = createGame()
    const leo = inst(LEOMON, 1)
    state.players.p1.field[fieldZoneOf(leo.cardId)].push(leo)
    state.players.p1.hand = [ZHUQIAOMON, GULFMON]
    state.players.p1.reserve = 3
    state.players.p2.reserve = 6
    state.players.p2.hand = [FLAME_TEMP]
    state.turnPlayer = "p2"
    assert(handleAction(state, "p2", { type: "castMagic", handIndex: 0 }) === null, "フレイムテンペスト使用")
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === ZHUQIAOMON), "破壊時に赤1色究極体スーツェーモンを1コスト召喚できること")
    assert(!state.players.p1.field.spirits.some((s) => s.cardId === GULFMON), "紫の究極体は対象外であること")

    // 消滅時
    const s2 = createGame()
    s2.players.p1.field.spirits.push(inst(LEOMON, 1))
    s2.players.p1.hand = [ZHUQIAOMON]
    s2.players.p1.reserve = 3
    s2.players.p2.reserve = 6
    s2.players.p2.hand = [POISON_SHOOT]
    s2.turnPlayer = "p2"
    assert(handleAction(s2, "p2", { type: "castMagic", handIndex: 0 }) === null, "ポイズンシュート使用")
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === ZHUQIAOMON), "消滅時にも赤1色究極体を1コスト召喚できること")

    // Lv2アタック時1ドロー＆Lv3【超進化：赤】
    const s3 = createGame()
    const leo3 = inst(LEOMON, 4)
    s3.players.p1.field[fieldZoneOf(leo3.cardId)].push(leo3)
    s3.players.p1.hand = [MIHIRAMON]
    const handBefore = s3.players.p1.hand.length
    startAttack(s3, "p1", leo3.instanceId)
    resolveAll(s3)
    assert(s3.players.p1.field.spirits.some((s) => s.cardId === MIHIRAMON && s.summonedBy === "choshinka"), "Lv3【超進化：赤】でミヒラモンを召喚できること")
    assert(s3.players.p1.hand.length >= handBefore + 1, "アタック時1ドロー＋レオモン戻しで手札が増えること")
}

// =========================================================================
// 3. CB07-003 ダークティラノモン（アタック時BP+3000・【真・激突】・Lv2【超進化：赤/紫】）
// =========================================================================
{
    const state = createGame()
    const dt = inst(DARKTYRANNO, 3)
    const opp = inst(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(dt.cardId)].push(dt)
    state.players.p1.hand = [SANDIRAMON]
    state.players.p2.field[fieldZoneOf(opp.cardId)].push(opp)
    startAttack(state, "p1", dt.instanceId)
    resolveAll(state, (opts) => opts.find((o) => o.includes("戻さない") || o.includes("しない")) ?? opts[0]!)
    assert(effectiveBp(state, "p1", dt) === 9000, `アタック時BP+3000で9000になること（実際=${effectiveBp(state, "p1", dt)}）`)
    passAllFlash(state)
    const passErr = handleAction(state, "p2", { type: "takeLife" })
    assert(passErr !== null, "【真・激突】によりライフ受けできないこと")

    const s2 = createGame()
    const dt2 = inst(DARKTYRANNO, 3)
    s2.players.p1.field[fieldZoneOf(dt2.cardId)].push(dt2)
    s2.players.p1.hand = [SANDIRAMON]
    startAttack(s2, "p1", dt2.instanceId)
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === SANDIRAMON && s.summonedBy === "choshinka"), "【超進化：赤/紫】で紫完全体を召喚できること")
}

// =========================================================================
// 4. CB07-004 グラウモン（コア除去耐性・アタック時モード2種・Lv2【超進化：赤】）
// =========================================================================
{
    const state = createGame()
    const gr = inst(GROWMON, 2)
    state.players.p1.field[fieldZoneOf(gr.cardId)].push(gr)
    state.players.p2.reserve = 5
    state.players.p2.hand = [POISON_SHOOT]
    state.turnPlayer = "p2"
    assert(handleAction(state, "p2", { type: "castMagic", handIndex: 0 }) === null, "ポイズンシュート使用")
    resolveAll(state)
    assert(gr.cores === 2, "相手はグラウモンのコアを取り除けないこと")

    const s2 = createGame()
    const gr2 = inst(GROWMON, 2)
    s2.players.p1.field[fieldZoneOf(gr2.cardId)].push(gr2)
    s2.players.p1.hand = [MIHIRAMON]
    s2.players.p2.field.spirits.push(inst(VANILLA, 1))
    s2.players.p2.field.nexuses.push(inst(NEXUS, 0))
    startAttack(s2, "p1", gr2.instanceId)
    resolveAll(s2)
    assert(s2.players.p2.field.spirits.length === 0, "BP7000以下破壊モードで相手スピリットを破壊すること")
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === MIHIRAMON && s.summonedBy === "choshinka"), "【超進化：赤】でミヒラモンを召喚できること")

    const s3 = createGame()
    const gr3 = inst(GROWMON, 1)
    s3.players.p1.field[fieldZoneOf(gr3.cardId)].push(gr3)
    s3.players.p2.field.nexuses.push(inst(NEXUS, 0))
    startAttack(s3, "p1", gr3.instanceId)
    resolveAll(s3, (opts) => opts.find((o) => o.includes("ネクサス")) ?? opts[0]!)
    assert(s3.players.p2.field.nexuses.length === 0, "ネクサス破壊モードで相手ネクサスを破壊すること")
}

// =========================================================================
// 5. CB07-005 ミヒラモン（召喚時ネクサス2破壊・Lv2アタック時1枚オープン）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 10
    state.players.p1.hand = [MIHIRAMON]
    state.players.p2.field.nexuses.push(inst(NEXUS, 0), inst(NEXUS, 0))
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "ミヒラモン召喚")
    resolveAll(state)
    assert(state.players.p2.field.nexuses.length === 0, "召喚時で相手ネクサス2つを破壊すること")

    const mihira = state.players.p1.field.spirits[0]!
    state.players.p1.deck = [INDARAMON]
    state.players.p2.field.spirits.push(inst(VANILLA, 1), inst(VANILLA, 1), inst(VANILLA, 1))
    startAttack(state, "p1", mihira.instanceId)
    resolveAll(state)
    assert(state.players.p2.field.spirits.length === 0, "完全体ヒットで相手スピリット3体を破壊すること")
    assert(state.players.p1.hand.includes(INDARAMON), "オープンしたカードを手札に加えること")
}

// =========================================================================
// 6. CB07-006 インダラモン（完全体/究極体に強制ブロック＋ブロック時ライフ1点付与・Lv2相手BP5000以下アタック時破壊）
// =========================================================================
{
    const state = createGame()
    const indara = inst(INDARAMON, 3)
    const oppBlock = inst(VANILLA, 1)
    state.players.p1.field[fieldZoneOf(indara.cardId)].push(indara)
    state.players.p2.field[fieldZoneOf(oppBlock.cardId)].push(oppBlock)
    const lifeBefore = state.players.p2.life
    startAttack(state, "p1", indara.instanceId)
    passAllFlash(state)
    assert(handleAction(state, "p2", { type: "takeLife" }) !== null, "付与効果によりブロック強制されること")
    assert(handleAction(state, "p2", { type: "block", instanceId: oppBlock.instanceId }) === null, "ブロック宣言")
    finishFlashAndBattle(state)
    assert(state.players.p2.life === lifeBefore - 1, "ブロックされたバトル終了時に相手ライフが1減ること")

    const s2 = createGame()
    s2.players.p1.field.spirits.push(inst(INDARAMON, 3))
    const small = inst(VANILLA, 1)
    s2.players.p2.field[fieldZoneOf(small.cardId)].push(small)
    startAttack(s2, "p2", small.instanceId)
    resolveAll(s2)
    assert(s2.players.p2.field.spirits.length === 0, "BP5000以下の相手アタック時にそのスピリットを破壊すること")
}

// =========================================================================
// 7. CB07-007 メガログラウモン（滅龍コア保護・アタック時ブレイヴ破壊＋2ドロー・Lv2シンボル1体破壊）
// =========================================================================
{
    const state = createGame()
    const mega = inst(MEGALOGROW, 3)
    const guil = inst(GUILMON, 1)
    state.players.p1.field.spirits.push(mega, guil)
    state.players.p2.reserve = 5
    state.players.p2.hand = [POISON_SHOOT]
    state.turnPlayer = "p2"
    assert(handleAction(state, "p2", { type: "castMagic", handIndex: 0 }) === null, "ポイズンシュート使用")
    resolveAll(state)
    assert(guil.cores === 1, "他の滅龍スピリット（ギルモン）のコアも相手が取り除けないこと")

    const s2 = createGame()
    const mega2 = inst(MEGALOGROW, 3)
    s2.players.p1.field[fieldZoneOf(mega2.cardId)].push(mega2)
    const oppHost = inst(VANILLA, 1)
    const oppBrave = inst(BRAVE, 0)
    s2.players.p2.field.combinedBraves.push(oppBrave)
    oppHost.braveRefs = [{ slot: "single", instanceId: oppBrave.instanceId }]
    s2.players.p2.field[fieldZoneOf(oppHost.cardId)].push(oppHost)
    const handBefore = s2.players.p1.hand.length
    startAttack(s2, "p1", mega2.instanceId)
    resolveAll(s2)
    assert(s2.players.p1.hand.length === handBefore + 2, "アタック時で2枚ドローすること")
    assert(s2.players.p2.field.combinedBraves.length === 0 && s2.players.p2.field.spirits.length === 0, "合体ブレイヴとシンボル1スピリットを両方破壊すること")
}

// =========================================================================
// 8. CB07-008 スーツェーモン（《煌臨：完全体》・煌臨時7枚オープン召喚・Lv2アタック時体数分破壊）
// =========================================================================
{
    const state = createGame()
    const mihira = inst(MIHIRAMON, 1)
    state.players.p1.field[fieldZoneOf(mihira.cardId)].push(mihira)
    state.players.p1.hand = [ZHUQIAOMON]
    state.players.p1.reserve = 3
    state.players.p1.soulCore = { zone: "reserve" }
    state.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, INDARAMON, VANILLA]
    state.players.p2.field.spirits.push(inst(VANILLA, 1), inst(VANILLA, 1))
    startAttack(state, "p1", mihira.instanceId)
    resolveAll(state)
    yieldFlashTo(state, "p1")
    const kourinErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: mihira.instanceId })
    assert(kourinErr === null, `スーツェーモン煌臨が通ること: ${kourinErr}`)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === ZHUQIAOMON), "スーツェーモンが煌臨していること")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === INDARAMON), "煌臨時7枚オープンで神皇インダラモンを無償召喚すること")
    finishFlashAndBattle(state)

    const zhu = state.players.p1.field.spirits.find((s) => s.cardId === ZHUQIAOMON)!
    zhu.isRested = false
    zhu.cores = 3
    startAttack(state, "p1", zhu.instanceId)
    resolveAll(state)
    assert(state.players.p2.field.spirits.length === 0, "究極体/神皇2体分で相手スピリット2体を破壊すること")
}

// =========================================================================
// 9. CB07-009 メギドラモン（セット中耐性・バーストBP合計15000破壊効果発揮不可→召喚・Lv2アタック時自BP以下破壊）
// =========================================================================
{
    const state = createGame()
    state.players.p1.burst = MEGIDRAMON
    state.players.p1.burstSet = true
    state.players.p1.trashCards.push(GUILMON)
    const gargo = inst(GARGOMON, 2)
    state.players.p2.field[fieldZoneOf(gargo.cardId)].push(gargo)
    startAttack(state, "p2", gargo.instanceId)
    resolveAll(state)
    assert(state.players.p1.burst === MEGIDRAMON, "滅龍がトラッシュにある間はセット中メギドラモンが相手効果で破棄されないこと")

    const s2 = createGame()
    s2.players.p1.burst = MEGIDRAMON
    s2.players.p1.burstSet = true
    s2.players.p1.reserve = 3
    s2.players.p2.reserve = 8
    s2.players.p2.hand = [MIHIRAMON, ZHUQIAOMON]
    s2.players.p2.field.spirits.push(inst(LEOMON, 1))
    s2.turnPlayer = "p2"
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "相手ミヒラモン召喚")
    resolveAll(s2)
    const megi = s2.players.p1.field.spirits.find((s) => s.cardId === MEGIDRAMON)
    assert(megi !== undefined, "バースト発動後にメギドラモンが無償召喚されること")
    assert(s2.players.p2.field.spirits.length === 0, "BP合計15000までの相手スピリットを破壊し、レオモンの破壊時効果も発揮させないこと")

    megi!.cores = 3
    s2.players.p2.field.spirits.push(inst(MIHIRAMON, 2))
    startAttack(s2, "p1", megi!.instanceId)
    resolveAll(s2)
    assert(s2.players.p2.field.spirits.length === 0, "メギドラモンLv2アタック時でBP以下の相手を破壊すること")
}

// =========================================================================
// 10. CB07-010 インプモン（召喚時3枚オープン破棄・Lv2ライフダメージをボイドへ）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 8
    state.players.p1.hand = [IMPMON]
    state.players.p1.deck = [VANILLA, GULFMON, VANILLA]
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 4 }) === null, "インプモン召喚")
    resolveAll(state)
    assert(state.players.p1.hand.includes(GULFMON), "究極体/呪鬼スピリットを手札に加えること")
    assert(state.players.p1.trashCards.length === 2, "残った2枚が破棄されること")

    const imp = state.players.p1.field.spirits[0]!
    const oppResBefore = state.players.p2.reserve
    const oppLifeBefore = state.players.p2.life
    startAttack(state, "p1", imp.instanceId)
    finishFlashAndBattle(state)
    assert(state.players.p2.life === oppLifeBefore - 1, "相手ライフが1減ること")
    assert(state.players.p2.reserve === oppResBefore, "減少したライフのコアがリザーブではなくボイドへ置かれること")
}

// =========================================================================
// 11. CB07-011 ゴブリモン（召喚時疲労コスト4以下破壊・Lv2【進化：紫】）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 6
    state.players.p1.hand = [GOBLIMON, ICEDEVIMON]
    const restedLow = inst(VANILLA, 1)
    restedLow.isRested = true
    state.players.p2.field[fieldZoneOf(restedLow.cardId)].push(restedLow)
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "ゴブリモン召喚")
    resolveAll(state)
    assert(state.players.p2.field.spirits.length === 0, "疲労状態のコスト4以下を破壊すること")

    toAttackPhase(state)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === ICEDEVIMON && s.summonedBy === "shinka"), "Lv2【進化：紫】でアイスデビモンを召喚できること")
}

// =========================================================================
// 12. CB07-012 アイスデビモン（【超進化：紫】・Lv2アタック時コア1トラッシュ→消滅時創界神コア+1）
// =========================================================================
{
    const state = createGame()
    const ice = inst(ICEDEVIMON, 3)
    const gw = inst(GW, 1)
    state.players.p1.field[fieldZoneOf(ice.cardId)].push(ice)
    state.players.p1.field.grandwalkers.push(gw)
    state.players.p2.field.spirits.push(inst(VANILLA, 1))
    startAttack(state, "p1", ice.instanceId)
    resolveAll(state)
    assert(state.players.p2.field.spirits.length === 0, "相手スピリットのコア1個をトラッシュに置き消滅させること")
    assert(gw.cores === 2, "消滅時に自分の創界神ネクサスにボイドからコア+1されること")

    const s2 = createGame()
    const ice2 = inst(ICEDEVIMON, 1)
    s2.players.p1.field[fieldZoneOf(ice2.cardId)].push(ice2)
    s2.players.p1.hand = [SANDIRAMON]
    startAttack(s2, "p1", ice2.instanceId)
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === SANDIRAMON && s.summonedBy === "choshinka"), "【超進化：紫】でサンティラモンを召喚できること")
}

// =========================================================================
// 13. CB07-013 デビドラモン（アタック時コア1リザーブで1ドロー・Lv2【超進化：赤/紫】）
// =========================================================================
{
    const state = createGame()
    const devi = inst(DEVIDRAMON, 3)
    state.players.p1.field[fieldZoneOf(devi.cardId)].push(devi)
    state.players.p1.hand = [MIHIRAMON]
    const opp = inst(VANILLA, 2)
    state.players.p2.field[fieldZoneOf(opp.cardId)].push(opp)
    const handBefore = state.players.p1.hand.length
    startAttack(state, "p1", devi.instanceId)
    resolveAll(state)
    assert(opp.cores === 1, "相手スピリットのコア1個をリザーブに置くこと")
    assert(state.players.p1.hand.length >= handBefore + 1, "1ドロー＋デビドラモン戻しで手札が増えること")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === MIHIRAMON && s.summonedBy === "choshinka"), "【超進化：赤/紫】で赤完全体を召喚できること")
}

// =========================================================================
// 14. CB07-015 サンティラモン（相手効果破壊時トラッシュ神皇1コスト召喚・Lv2アタック時コア2個リザーブ）
// =========================================================================
{
    const state = createGame()
    const sandi = inst(SANDIRAMON, 3)
    const target = inst(INDARAMON, 1)
    state.players.p1.field.spirits.push(sandi, target)
    state.players.p1.trashCards.push(SANDIRAMON, MAJIRAMON)
    state.players.p1.reserve = 3
    const megi = inst(MEGIDRAMON, 3)
    state.players.p2.field[fieldZoneOf(megi.cardId)].push(megi)
    startAttack(state, "p2", megi.instanceId)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === MAJIRAMON), "相手効果で完全体が破壊されたときトラッシュから同名以外の神皇を1コスト召喚すること")

    const s2 = createGame()
    const sandi2 = inst(SANDIRAMON, 3)
    const opp = inst(VANILLA, 3)
    s2.players.p1.field[fieldZoneOf(sandi2.cardId)].push(sandi2)
    s2.players.p2.field[fieldZoneOf(opp.cardId)].push(opp)
    startAttack(s2, "p1", sandi2.instanceId)
    resolveAll(s2)
    assert(opp.cores === 1, "相手スピリットのコア2個をリザーブに置くこと")
}

// =========================================================================
// 15. CB07-017 マジラモン（相手メイン開始時コア1トラッシュ・Lv2自ターン破壊時ライフ1点重複不可）
// =========================================================================
{
    const state = createGame()
    state.players.p1.field.spirits.push(inst(MAJIRAMON, 3), inst(MAJIRAMON, 3))
    state.players.p2.reserve = 3
    state.turnPlayer = "p2"
    runTurnStart(state)
    resolveAll(state)
    assert(state.players.p2.trashCores >= 1, "相手メインステップ開始時にコア1個をトラッシュへ置けること")

    const s2 = createGame()
    s2.players.p1.field.spirits.push(inst(MAJIRAMON, 3), inst(MAJIRAMON, 3))
    const victim = inst(MIHIRAMON, 1)
    s2.players.p1.field[fieldZoneOf(victim.cardId)].push(victim)
    s2.players.p2.field.spirits.push(inst(ZHUQIAOMON, 3))
    const lifeBefore = s2.players.p2.life
    startAttack(s2, "p1", victim.instanceId)
    passAllFlash(s2)
    assert(handleAction(s2, "p2", { type: "block", instanceId: s2.players.p2.field.spirits[0]!.instanceId }) === null, "相手ブロック")
    finishFlashAndBattle(s2)
    assert(s2.players.p2.life === lifeBefore - 1, `マジラモン2体いても重複せずライフ-1であること（実際=${lifeBefore - s2.players.p2.life}）`)
}

// =========================================================================
// 16. CB07-018 ガルフモン（《煌臨：紫＆完全体》・煌臨時疲労ドロー＆全破壊・Lv2アタック時3体コア1個ずつ）
// =========================================================================
{
    const state = createGame()
    const base = inst(SANDIRAMON, 1)
    state.players.p1.field[fieldZoneOf(base.cardId)].push(base)
    state.players.p1.hand = [GULFMON]
    state.players.p1.reserve = 3
    state.players.p1.soulCore = { zone: "reserve" }
    const e1 = inst(VANILLA, 2)
    const e2 = inst(VANILLA, 2)
    e1.isRested = true
    e2.isRested = true
    state.players.p2.field.spirits.push(e1, e2)
    const handBefore = state.players.p1.hand.length
    startAttack(state, "p1", base.instanceId)
    resolveAll(state)
    yieldFlashTo(state, "p1")
    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "ガルフモン煌臨")
    resolveAll(state)
    assert(state.players.p1.hand.length === handBefore - 1 + 2, "疲労状態の相手2体分で2枚ドローすること")
    assert(state.players.p2.field.spirits.length === 0, "疲労状態の相手スピリットすべてを破壊すること")
    finishFlashAndBattle(state)

    const gulf = state.players.p1.field.spirits.find((s) => s.cardId === GULFMON)!
    gulf.isRested = false
    gulf.cores = 3
    const t1 = inst(VANILLA, 2)
    const t2 = inst(VANILLA, 2)
    const t3 = inst(VANILLA, 2)
    state.players.p2.field.spirits.push(t1, t2, t3)
    startAttack(state, "p1", gulf.instanceId)
    resolveAll(state)
    assert(t1.cores === 1 && t2.cores === 1 && t3.cores === 1, "相手スピリット3体のコア1個ずつをリザーブに置くこと")
}

// =========================================================================
// 17. CB07-019 シンドゥーラモン（召喚時コア加速・お互いのリザーブBP+1000・Lv2ターン1回3コスト回復）
// =========================================================================
{
    const state = createGame()
    const other = inst(MIHIRAMON, 1)
    state.players.p1.field[fieldZoneOf(other.cardId)].push(other)
    state.players.p1.reserve = 8
    state.players.p1.hand = [SINDURAMON]
    state.players.p2.reserve = 2
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "シンドゥーラモン召喚")
    resolveAll(state)
    assert(state.players.p1.reserve === 2, "ボイドからリザーブにコア2個置かれること")
    assert(other.cores === 2, "自身以外の完全体スピリットにコア1個置かれること")

    const sindu = state.players.p1.field.spirits.find((s) => s.cardId === SINDURAMON)!
    const bpBefore = effectiveBp(state, "p1", sindu)
    assert(bpBefore === 7000 + (2 + 2) * 1000, `Lv2基礎7000＋お互いのリザーブ4個で11000（実際=${bpBefore}）`)
    state.players.p2.reserve += 3
    const bpAfter = effectiveBp(state, "p1", sindu)
    assert(bpAfter === bpBefore + 3000, `相手のリザーブが3増えたらBPも+3000されること（${bpBefore} -> ${bpAfter}）`)

    state.players.p1.reserve = 6
    const trashBefore = state.players.p1.trashCores
    startAttack(state, "p1", sindu.instanceId)
    resolveAll(state)
    assert(!sindu.isRested, "3コスト支払いで回復すること")
    assert(state.players.p1.trashCores === trashBefore + 3, "3コスト支払われていること")
    finishFlashAndBattle(state)
    startAttack(state, "p1", sindu.instanceId)
    assert(state.pendingChoice === null, "ターン1回済みのため2回目は聞かれないこと")
    assert(sindu.isRested, "2回目は回復しないこと")
}

// =========================================================================
// 18. CB07-020 シェンウーモン（バースト相手効果召喚後・【旋風：2】アタック/ブロック・Lv3相手コア除去不可）
// =========================================================================
{
    const state = createGame()
    state.players.p1.burst = XUANWUMON
    state.players.p1.burstSet = true
    state.players.p1.reserve = 4
    const guil = inst(GUILMON, 2)
    state.players.p2.field.spirits.push(guil, inst(VANILLA, 1), inst(VANILLA, 1))
    state.players.p2.hand = [GROWMON]
    state.turnPlayer = "p2"
    toAttackPhase(state)
    resolveAll(state)
    const xuan = state.players.p1.field.spirits.find((s) => s.cardId === XUANWUMON)
    assert(xuan !== undefined, "相手の効果召喚後にバースト発動してシェンウーモンを召喚すること")
    assert(state.players.p2.field.spirits.filter((s) => s.isRested).length >= 2, "相手スピリット2体を疲労させること")

    const s2 = createGame()
    const x2 = inst(XUANWUMON, 4)
    s2.players.p1.field[fieldZoneOf(x2.cardId)].push(x2)
    const o1 = inst(VANILLA, 1)
    const o2 = inst(VANILLA, 1)
    s2.players.p2.field.spirits.push(o1, o2)
    startAttack(s2, "p1", x2.instanceId)
    resolveAll(s2)
    assert(Boolean(o1.heavyRested && o2.heavyRested), "アタック時【旋風：2】で2体を重疲労させること")
    finishFlashAndBattle(s2)

    x2.isRested = false
    const a1 = inst(VANILLA, 1)
    const a2 = inst(VANILLA, 1)
    const a3 = inst(VANILLA, 1)
    s2.players.p2.field.spirits = [a1, a2, a3]
    startAttack(s2, "p2", a1.instanceId)
    passAllFlash(s2)
    assert(handleAction(s2, "p1", { type: "block", instanceId: x2.instanceId }) === null, "シェンウーモンでブロック")
    resolveAll(s2)
    assert(s2.players.p2.field.spirits.filter((s) => s.heavyRested).length >= 2, "ブロック時【旋風：2】で2体を重疲労させること")

    // Lv3：究極体/樹魔が4体以上いる間だけ、相手はコアを動かせない（3体なら動かせる）
    for (const [n, blocked] of [[3, true], [2, false]] as const) {
        const s3 = createGame()
        s3.players.p1.field.spirits.push(inst(XUANWUMON, 4), ...[ZHUQIAOMON, MEGIDRAMON, GULFMON].slice(0, n).map((id) => inst(id, 1)))
        const oppSp = inst(VANILLA, 3)
        s3.players.p2.field[fieldZoneOf(oppSp.cardId)].push(oppSp)
        s3.turnPlayer = "p2"
        s3.priorityPlayer = "p2"
        refreshLevelAsOverrides(s3)
        const err = handleAction(s3, "p2", { type: "moveCore", instanceId: oppSp.instanceId, direction: "remove" })
        assert((err !== null) === blocked && oppSp.cores === (blocked ? 3 : 2), `Lv3・${n + 1}体：相手は自分のスピリットのコアを${blocked ? "取り除けない" : "取り除ける"}（${err}・コア${oppSp.cores}）`)
    }
}

// =========================================================================
// 19. CB07-021 テリアモン（召喚時3枚オープン・Lv2【進化：白】）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 6
    state.players.p1.hand = [TERRIERMON, GUARDROMON]
    state.players.p1.deck = [VANILLA, GARGOMON, VANILLA]
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "テリアモン召喚")
    resolveAll(state)
    assert(state.players.p1.hand.includes(GARGOMON), "漂精/機人スピリットを手札に加えること")
    assert(state.players.p1.deck.length === 2, "残り2枚がデッキの下に戻ること")

    toAttackPhase(state)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === GUARDROMON && s.summonedBy === "shinka"), "Lv2【進化：白】で白成熟期を召喚できること")
}

// =========================================================================
// 20. CB07-022 ガードロモン（白の成熟期/完全体にスピリット/ネクサス耐性・Lv3【超進化：白】）
// =========================================================================
{
    const state = createGame()
    const guardro = inst(GUARDROMON, 4)
    const gargo = inst(GARGOMON, 1)
    state.players.p1.field.spirits.push(guardro, gargo)
    state.players.p1.hand = [PAJIRAMON]
    const megi = inst(MEGIDRAMON, 3)
    state.players.p2.field[fieldZoneOf(megi.cardId)].push(megi)
    startAttack(state, "p2", megi.instanceId)
    resolveAll(state)
    assert(state.players.p1.field.spirits.length === 2, "相手のスピリット効果を受けないこと")
    finishFlashAndBattle(state)

    startAttack(state, "p1", guardro.instanceId)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === PAJIRAMON && s.summonedBy === "choshinka"), "Lv3【超進化：白】で白完全体を召喚できること")
}

// =========================================================================
// 21. CB07-023 ガルゴモン（【超進化：白】・Lv2アタック時相手バースト破棄／失敗時コア+1）
// =========================================================================
{
    const state = createGame()
    const gargo = inst(GARGOMON, 2)
    state.players.p1.field[fieldZoneOf(gargo.cardId)].push(gargo)
    state.players.p2.burst = VAJRAMON
    state.players.p2.burstSet = true
    startAttack(state, "p1", gargo.instanceId)
    resolveAll(state)
    assert(state.players.p2.burst === null, "相手のバースト1つを破棄すること")
    assert(gargo.cores === 2, "破棄できたときはコアが増えないこと")

    const s2 = createGame()
    const gargo2 = inst(GARGOMON, 2)
    s2.players.p1.field[fieldZoneOf(gargo2.cardId)].push(gargo2)
    startAttack(s2, "p1", gargo2.instanceId)
    resolveAll(s2)
    assert(gargo2.cores === 3, "破棄できなかったときボイドからコア+1されること")

    const s3 = createGame()
    const gargo3 = inst(GARGOMON, 1)
    s3.players.p1.field[fieldZoneOf(gargo3.cardId)].push(gargo3)
    s3.players.p1.hand = [PAJIRAMON]
    startAttack(s3, "p1", gargo3.instanceId)
    resolveAll(s3)
    assert(s3.players.p1.field.spirits.some((s) => s.cardId === PAJIRAMON && s.summonedBy === "choshinka"), "【超進化：白】で白完全体を召喚できること")
}

// =========================================================================
// 22. CB07-024 パジラモン（相手アタックステップスピリット耐性・開始時強制指定アタック・完全体疲労ブロック）
// =========================================================================
{
    const state = createGame()
    const paji = inst(PAJIRAMON, 2)
    state.players.p1.field[fieldZoneOf(paji.cardId)].push(paji)
    const opp1 = inst(MEGIDRAMON, 3)
    const opp2 = inst(VANILLA, 1)
    state.players.p2.field.spirits.push(opp1, opp2)
    state.turnPlayer = "p2"
    state.phase = "main"
    assert(handleAction(state, "p2", { type: "nextPhase" }) === null, "p2がアタックステップへ進む")
    resolveAll(state)
    const hasMustAttack = state.timedEffects.some(
        (r) => r.until === "firstAttack" && r.target.kind === "instance" && r.target.instanceId === opp1.instanceId && r.content.some((c) => c.type === "mustAttack" && c.targetInstanceId === paji.instanceId),
    )
    assert(hasMustAttack, "相手アタックステップ開始時に指定した相手スピリットへパジラモン宛の強制アタック（firstAttack）が付与されること")
    assert(handleAction(state, "p2", { type: "attack", instanceId: opp2.instanceId }) !== null, "指定されていないスピリットは、先にアタックできない")
    assert(handleAction(state, "p2", { type: "attack", instanceId: opp1.instanceId }) !== null, "指定されたスピリットは、パジラモンを指定せずにアタックできない（自分の耐性で、自分の指定が消えない）")
    const directed = handleAction(state, "p2", { type: "attack", instanceId: opp1.instanceId, targetSpiritInstanceId: paji.instanceId })
    assert(directed === null, `パジラモンを指定してアタックできる（${directed}）`)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.instanceId === paji.instanceId), "相手アタックステップ中は相手スピリットの効果を受けないこと")

    const s2 = createGame()
    const paji2 = inst(PAJIRAMON, 2)
    paji2.isRested = true
    s2.players.p1.field[fieldZoneOf(paji2.cardId)].push(paji2)
    const att = inst(VANILLA, 1)
    s2.players.p2.field[fieldZoneOf(att.cardId)].push(att)
    s2.turnPlayer = "p2"
    toAttackPhase(s2)
    declineChoice(s2)
    assert(handleAction(s2, "p2", { type: "attack", instanceId: att.instanceId }) === null, "相手アタック宣言")
    passAllFlash(s2)
    assert(handleAction(s2, "p1", { type: "block", instanceId: paji2.instanceId }) === null, "完全体は相手アタックステップに疲労状態でブロックできること")
}

// =========================================================================
// 23. CB07-026 ヴァジラモン（ライフ減少後バースト召喚・召喚時デッキ下戻し・Lv2回復完全体ネクサス/マジック耐性）
// =========================================================================
{
    const state = createGame()
    state.players.p1.burst = VAJRAMON
    state.players.p1.burstSet = true
    state.players.p1.reserve = 3
    const attacker = inst(VANILLA, 1)
    const other = inst(VANILLA, 1)
    state.players.p2.field.spirits.push(attacker, other)
    startAttack(state, "p2", attacker.instanceId)
    finishFlashAndBattle(state)
    const vajra = state.players.p1.field.spirits.find((s) => s.cardId === VAJRAMON)
    assert(vajra !== undefined, "ライフ減少後にバースト発動してヴァジラモンを無償召喚すること")
    assert(state.players.p2.field.spirits.length === 1, "召喚時で相手スピリット1体をデッキの下に戻すこと")

    vajra!.cores = 3
    vajra!.isRested = false
    state.players.p2.reserve = 5
    state.players.p2.hand = [DREAM_CHEST]
    startAttack(state, "p2", state.players.p2.field.spirits[0]!.instanceId)
    yieldFlashTo(state, "p2")
    assert(handleAction(state, "p2", { type: "castMagic", handIndex: 0 }) === null, "ドリームチェスト使用")
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === VAJRAMON), "回復状態の完全体は相手マジックの効果を受けないこと")
}

// =========================================================================
// 24. CB07-027 ラピッドモン（テイマーズ）（【重装甲：赤/緑/白】・アタック時2体手札戻し・Lv2紫/黄/青ブロック不可）
// =========================================================================
{
    const state = createGame()
    const rapid = inst(RAPIDMON, 3)
    state.players.p1.field[fieldZoneOf(rapid.cardId)].push(rapid)
    state.players.p2.reserve = 6
    state.players.p2.hand = [FLAME_TEMP]
    state.turnPlayer = "p2"
    assert(handleAction(state, "p2", { type: "castMagic", handIndex: 0 }) === null, "赤マジック使用")
    resolveAll(state)
    assert(state.players.p1.field.spirits.length === 1, "【重装甲：赤】でフレイムテンペストを受けないこと")

    const purpleBlocker = inst(IMPMON, 1)
    const redBlocker = inst(VANILLA, 1)
    const redB2 = inst(VANILLA, 1)
    state.players.p2.field.spirits.push(purpleBlocker, redBlocker, redB2)
    startAttack(state, "p1", rapid.instanceId)
    resolveAll(state)
    assert(state.players.p2.field.spirits.length === 1, "アタック時で相手2体を手札に戻すこと")
    passAllFlash(state)
    const remaining = state.players.p2.field.spirits[0]!
    if (remaining.cardId === IMPMON) {
        assert(handleAction(state, "p2", { type: "block", instanceId: remaining.instanceId }) !== null, "紫のスピリットからブロックされないこと")
    } else {
        const s2 = createGame()
        const r2 = inst(RAPIDMON, 3)
        const purp = inst(IMPMON, 1)
        s2.players.p1.field[fieldZoneOf(r2.cardId)].push(r2)
        s2.players.p2.field[fieldZoneOf(purp.cardId)].push(purp)
        startAttack(s2, "p1", r2.instanceId)
        resolveAll(s2)
        s2.players.p2.field.spirits.push(inst(IMPMON, 1))
        assert(canBlock(s2, "p2", s2.players.p2.field.spirits[0]!, "p1", r2) !== null, "紫のスピリットからブロックされないこと")
    }
}

// =========================================================================
// 25. CB07-028 バイフーモン（アクセル→手元→手元から《煌臨》・Lv2【煌臨中】相手アタック開始時アタック不可）
// =========================================================================
{
    // 25a: 煌臨していないときは相手アタックステップ開始時に聞かれない
    const sNoKourin = createGame()
    sNoKourin.players.p1.field.spirits.push(inst(BAIHUMON, 3))
    const enemy = inst(VANILLA, 1)
    sNoKourin.players.p2.field[fieldZoneOf(enemy.cardId)].push(enemy)
    sNoKourin.turnPlayer = "p2"
    toAttackPhase(sNoKourin)
    assert(sNoKourin.pendingChoice === null, "煌臨していないバイフーモンLv2は相手アタックステップ開始時に聞かれないこと")
    assert(handleAction(sNoKourin, "p2", { type: "attack", instanceId: enemy.instanceId }) === null, "相手スピリットがアタックできること")

    // 25b: 手札から【アクセル】→BP合計12000まで手札戻し→手元へ→手元から完全体へ《煌臨》→Lv2【煌臨中】で相手1体アタック不可
    const state = createGame()
    const base = inst(PAJIRAMON, 3)
    state.players.p1.field[fieldZoneOf(base.cardId)].push(base)
    state.players.p1.hand = [BAIHUMON]
    state.players.p1.reserve = 6
    state.players.p1.soulCore = { zone: "reserve" }
    const t1 = inst(VANILLA, 1)
    const t2 = inst(MIHIRAMON, 1)
    state.players.p2.field.spirits.push(t1, t2)
    startAttack(state, "p1", base.instanceId)
    yieldFlashTo(state, "p1")
    const opts = handUsageOptions(state, "p1", 0)
    assert(opts.some((o) => o.kind === "handAbility" && o.effectId === "CB07-028-e2" && o.usable), "【アクセル】が使用可能であること")
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-028-e2" }) === null, "バイフーモンのアクセル使用")
    resolveAll(state)
    assert(state.players.p1.tegamoto.includes(BAIHUMON), "アクセル発揮後に手元に置かれること")
    assert(state.players.p2.field.spirits.length === 0, "BP合計12000までの相手スピリット2体を手札に戻すこと")

    yieldFlashTo(state, "p1")
    const kourinErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId, fromTegamoto: true })
    assert(kourinErr === null, `手元からバイフーモン煌臨が通ること: ${kourinErr}`)
    finishFlashAndBattle(state)

    const oppSp = inst(VANILLA, 1)
    state.players.p2.field[fieldZoneOf(oppSp.cardId)].push(oppSp)
    state.turnPlayer = "p2"
    toAttackPhase(state)
    assert(state.pendingChoice !== null, "煌臨中のバイフーモンLv2は相手アタックステップ開始時に確認が出ること")
    resolveAll(state)
    assert(handleAction(state, "p2", { type: "attack", instanceId: oppSp.instanceId }) !== null, "指定された相手スピリットがこのターンアタックできないこと")

    // 25c: 煌臨中Lv2で辞退したら何も起きない
    const sDecline = createGame()
    const bai = inst(BAIHUMON, 3)
    bai.kourinOrigins = [PAJIRAMON]
    sDecline.players.p1.field[fieldZoneOf(bai.cardId)].push(bai)
    const oppSp2 = inst(VANILLA, 1)
    sDecline.players.p2.field[fieldZoneOf(oppSp2.cardId)].push(oppSp2)
    sDecline.turnPlayer = "p2"
    toAttackPhase(sDecline)
    declineChoice(sDecline)
    assert(handleAction(sDecline, "p2", { type: "attack", instanceId: oppSp2.instanceId }) === null, "辞退した場合はアタック不可にならないこと")
}

console.log("✅ part2085（CB07-u01 25枚）すべて通過")
