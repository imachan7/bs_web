// smoke パート2087（CB07-u02：CB07-029〜CB07-XX01 の24枚）
import { offerMilledSourceToHand } from "../../server/src/logic/zones/mill"
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    resolveAction,
} from "./helpers"
import { runTurnStart, toAttackPhase } from "../../server/src/logic/PhaseManager"
import { canBlock } from "../../shared/block"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { combinedSpiritSymbolColors, instanceSymbolCount } from "../../shared/rules/symbols"
import { currentLevel, matchesBraveCondition } from "../../shared/rules/level"
import { deckCopyLimit } from "../../shared/deckLimit"

const MONODRAMON = "CB07-029"
const CYBERDRAMON = "CB07-030"
const KUMBIRA = "CB07-031"
const RENAMON = "CB07-032"
const LOPMON = "CB07-033"
const KYUBIMON = "CB07-035"
const WENDIMON = "CB07-036"
const TAOMON = "CB07-037"
const CHERUBIMON = "CB07-038"
const ANTYLAMON = "CB07-039"
const VIKARALA = "CB07-041"
const ADR02 = "CB07-043"
const ADR07 = "CB07-045"
const CULUMON = "CB07-048"
const WHITE_FEATHER = "CB07-052"
const HYPNOS = "CB07-053"
const DMCG = "CB07-054"
const SHAGGAI = "CB07-055"
const FINAL_ELYSION = "CB07-058"
const PETIT_TWISTER = "CB07-060"
const KOYOSETSU = "CB07-061"
const DUKEMON = "CB07-X01"
const SAKUYAMON = "CB07-X06"
const CRIMSON = "CB07-XX01"

// CB07-u01 / 既存カード補助
const GUILMON = "CB07-001" // 赤・成長期・滅龍 コスト3
const GROWMON = "CB07-004" // 赤・成熟期・滅龍 コスト4
const MIHIRAMON = "CB07-005" // 赤・完全体・神皇 コスト5
const ZHUQIAOMON = "CB07-008" // 赤・究極体・神皇 スーツェーモン
const GUARDROMON = "CB07-022" // 白・成熟期 コスト4
const PAJIRAMON = "CB07-024" // 白・完全体 コスト6
const VANILLA = "BS01-002" // 赤コスト1・BP1000・シンボル1
const COST4_SP = "BS01-011" // 赤コスト4スピリット
const NEXUS = "CB07-054" // ネクサス（デジタルモンスターカードゲーム）
const GW = "BS44-X09" // 創界神アポローン
const FLAME_TEMP = "BS01-122" // 赤マジック（BP3000以下全破壊）
const POISON_SHOOT = "BS01-129" // 紫マジック（コア1個リザーブへ）
const DRAW_MAGIC = "BS01-117" // 2ドローマジック（ダブルドロー）
const BURST_CARD = "BS14-090" // ライフ減少後バースト等（相手バースト封じテスト用）
const UNBLOCKABLE_SP = "BS02-048" // ブロックされない持ち（なければ直接テスト）

function createGame() {
    const s = rawCreateGame("g2087", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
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

function declineChoice(state: ReturnType<typeof createGame>) {
    const ch = state.pendingChoice
    assert(ch !== null, "任意確認の選択待ちになっていること")
    const noOpt = ch!.options?.find((o) =>
        o.includes("いいえ") ||
        o.includes("しない") ||
        o.includes("使わない") ||
        o.includes("置かない") ||
        o.includes("加えない") ||
        o.includes("破棄しない") ||
        o.includes("召喚しない") ||
        o.includes("指定しない") ||
        o.includes("戻さない"),
    )
    if (noOpt !== undefined) {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice", option: noOpt })
        assert(err === null, `辞退選択が通ること: ${err}`)
        return
    }
    assert(ch!.optional === true, `辞退できる選択待ちであること（options=${JSON.stringify(ch!.options)}）`)
    const err = handleAction(state, ch!.pid, { type: "resolveChoice" })
    assert(err === null, `スキップ辞退が通ること: ${err}`)
}

function yieldFlashTo(state: ReturnType<typeof createGame>, pid: "p1" | "p2") {
    let guard = 0
    while (state.isFlashTiming && state.priorityPlayer !== pid && guard < 10) {
        assert(handleAction(state, state.priorityPlayer, { type: "pass" }) === null, "相手フラッシュパス")
        guard++
    }
}

function startAttack(state: ReturnType<typeof createGame>, pid: "p1" | "p2", attackerId: string) {
    state.turnPlayer = pid
    toAttackPhase(state)
    const err = handleAction(state, pid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通ること: ${err}`)
}

function finishFlashAndBattle(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.battle !== null && guard < 25) {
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
// 1. CB07-029 モノドラモン（召喚時トラッシュのネクサス回収＋任意辞退／【進化：白/青】／Lv2【超進化：白/青】）
// =========================================================================
{
    // 1a: 召喚時回収（承認）＋Lv1【進化：白/青】
    const state = createGame()
    state.players.p1.reserve = 6
    state.players.p1.trashCards = [NEXUS]
    state.players.p1.hand = [MONODRAMON, GUARDROMON]
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "モノドラモン召喚")
    resolveAll(state)
    assert(state.players.p1.hand.includes(NEXUS), "トラッシュのネクサス1枚を手札に戻すこと")
    assert(!state.players.p1.trashCards.includes(NEXUS), "トラッシュからネクサスが減っていること")

    toAttackPhase(state)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === GUARDROMON && s.summonedBy === "shinka"), "【進化：白/青】で白成熟期を召喚できること")

    // 1b: 召喚時回収（辞退）＋Lv2【超進化：白/青】
    const s2 = createGame()
    s2.players.p1.reserve = 10
    s2.players.p1.trashCards = [NEXUS]
    s2.players.p1.hand = [MONODRAMON, PAJIRAMON]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 4 }) === null, "モノドラモンLv2召喚")
    declineChoice(s2)
    assert(s2.players.p1.trashCards.includes(NEXUS), "辞退した場合はネクサスがトラッシュに残ること")
    const mono2 = s2.players.p1.field.spirits.find((s) => s.cardId === MONODRAMON)!
    startAttack(s2, "p1", mono2.instanceId)
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === PAJIRAMON && s.summonedBy === "choshinka"), "Lv2【超進化：白/青】で白完全体を召喚できること")
}

// =========================================================================
// 2. CB07-030 サイバードラモン（【超装甲：紫/緑/黄】／mustAttack／mustBlock／自アタック終了時回復／Lv2相手エンド時ライフ破壊・重複しない）
// =========================================================================
{
    // 2a: 【超装甲：紫/緑/黄】で紫マジックは防ぐが、赤マジックは通る
    const state = createGame()
    const cyber = inst(CYBERDRAMON, 1) // BP7000
    state.players.p1.field.spirits.push(cyber)
    state.players.p2.reserve = 10
    state.players.p2.hand = [POISON_SHOOT]
    state.turnPlayer = "p2"
    assert(handleAction(state, "p2", { type: "castMagic", handIndex: 0 }) === null, "紫マジック使用")
    resolveAll(state)
    assert(cyber.cores === 1, "【超装甲：紫/緑/黄】で紫マジックのコア除去を受けないこと")

    // 2b: mustAttack と自アタックステップ終了時回復
    const s2 = createGame()
    const cyber2 = inst(CYBERDRAMON, 3) // Lv2
    s2.players.p1.field.spirits.push(cyber2)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "endTurn" }) !== null, "可能ならアタックしなければならないためアタック前にステップ終了できないこと")
    assert(handleAction(s2, "p1", { type: "attack", instanceId: cyber2.instanceId }) === null, "サイバードラモンでアタック")
    finishFlashAndBattle(s2)
    assert(cyber2.isRested === true, "アタック後は疲労状態であること")
    assert(handleAction(s2, "p1", { type: "endTurn" }) === null, "アタックステップ終了")
    assert(cyber2.isRested === false, "自分のアタックステップ終了時に回復すること")

    // 2c: mustBlock（疲労していないならブロックしなければならない）
    const s3 = createGame()
    const cyber3 = inst(CYBERDRAMON, 1)
    const oppAtk = inst(VANILLA, 1)
    s3.players.p1.field.spirits.push(cyber3)
    s3.players.p2.field.spirits.push(oppAtk)
    startAttack(s3, "p2", oppAtk.instanceId)
    yieldFlashTo(s3, "p1")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "takeLife" }) !== null, "ブロック可能なのでライフで受けられないこと")
    assert(handleAction(s3, "p1", { type: "block", instanceId: cyber3.instanceId }) === null, "サイバードラモンでブロックできること")

    // 2d: Lv2 相手のエンドステップ開始時に疲労していなければライフ破壊（2体いても重複しない）
    const s4 = createGame()
    s4.players.p1.field.spirits.push(inst(CYBERDRAMON, 3), inst(CYBERDRAMON, 3))
    s4.turnPlayer = "p2"
    s4.phase = "attack"
    const lifeBefore = s4.players.p2.life
    assert(handleAction(s4, "p2", { type: "endTurn" }) === null, "相手エンドステップへ")
    resolveAll(s4)
    assert(s4.players.p2.life === lifeBefore - 1, "2体いても重複せずライフ1個だけリザーブへ置くこと")

    // 疲労していれば不発
    const s5 = createGame()
    const restedCyber = inst(CYBERDRAMON, 3)
    restedCyber.isRested = true
    s5.players.p1.field.spirits.push(restedCyber)
    s5.turnPlayer = "p2"
    s5.phase = "attack"
    const lifeBefore5 = s5.players.p2.life
    assert(handleAction(s5, "p2", { type: "endTurn" }) === null, "相手エンドステップへ（疲労）")
    resolveAll(s5)
    assert(s5.players.p2.life === lifeBefore5, "疲労しているときは相手エンドステップ開始時効果が不発であること")
}

// =========================================================================
// 3. CB07-031 クンビラモン（完全体の軽減を黄扱い／Lv2アタックステップ相手効果破壊された神皇・スーツェーモンを疲労状態で残す）
// =========================================================================
{
    // 3a: 完全体スピリットの軽減シンボルを黄としても扱う
    const state = createGame()
    state.players.p1.field.spirits.push(inst(KUMBIRA, 1))
    // 白完全体 PAJIRAMON（コスト5・軽減白3）を黄シンボル1つのクンビラモンで1軽減して4コストで召喚
    state.players.p1.reserve = 5 // 4支払い + 召喚コア1
    state.players.p1.hand = [PAJIRAMON]
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "クンビラモンの黄シンボルで白完全体パジラモンを軽減召喚できること")
    assert(state.players.p1.reserve === 0, "軽減1が効いて4コスト支払いになること")

    // 3b: Lv2 お互いのアタックステップ、相手効果破壊されたスーツェーモンを疲労状態で残す（承認／辞退）
    const s2 = createGame()
    s2.players.p1.field.spirits.push(inst(KUMBIRA, 3)) // Lv2
    const zhu = inst(ZHUQIAOMON, 1) // スーツェーモン（BP9000だが直接BP0破壊や汎用破壊でテスト：ここでは破壊対象にしやすいよう別カードも確認）
    // フレイムテンペストはBP3000以下なので、神皇（BP3000以下）として KUMBIRA 自身または他を使う
    // クンビラモン自身は「神皇」でBP3000（Lv1）だがLv2はBP6000。相手効果破壊に CB07-045(完全体破壊) ではなく BP3000以下対象を作るため
    // スーツェーモンに BP-8000 をかけるのではなく、CB07-X01 アタック時（シンボル2以下破壊）で破壊させる！
    s2.players.p1.field.spirits.push(zhu)
    const duke = inst(DUKEMON, 1)
    s2.players.p2.field.spirits.push(duke)
    startAttack(s2, "p2", duke.instanceId)
    // p2のデュークモンアタック時：zhu を指定（選択を zhu にする）
    let guard = 0
    while (s2.pendingChoice !== null && guard < 10) {
        const ch = s2.pendingChoice
        if (ch.kind === "option" && ch.options) {
            assert(handleAction(s2, ch.pid, { type: "resolveChoice", option: ch.options[0]! }) === null, "オプション承認")
        } else if (ch.kind === "target") {
            const pick = ch.candidates.includes(zhu.instanceId) ? zhu.instanceId : ch.candidates[0]!
            assert(handleAction(s2, ch.pid, { type: "resolveChoice", instanceId: pick }) === null, "対象選択")
        }
        guard++
    }
    assert(s2.players.p1.field.spirits.some((s) => s.instanceId === zhu.instanceId && s.isRested), "相手の効果で破壊されたスーツェーモンが疲労状態で場に残ること")
}

// =========================================================================
// 4. CB07-032 レナモン（召喚時4枚オープン＋任意辞退／Lv2-3【進化：黄】）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 8
    state.players.p1.hand = [RENAMON, KYUBIMON]
    state.players.p1.deck = [VANILLA, KYUBIMON, VANILLA, VANILLA, VANILLA]
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "レナモンLv2召喚")
    resolveAll(state)
    assert(state.players.p1.hand.filter((c) => c === KYUBIMON).length === 2, "4枚オープンから妖戒スピリット(キュウビモン)を手札に加えること")
    assert(state.players.p1.deck.length === 4, "残りがデッキ下に戻ること")

    toAttackPhase(state)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === KYUBIMON && s.summonedBy === "shinka"), "Lv2【進化：黄】でキュウビモンを召喚できること")

    // 任意辞退
    const s2 = createGame()
    s2.players.p1.reserve = 5
    s2.players.p1.hand = [RENAMON]
    s2.players.p1.deck = [VANILLA, KYUBIMON, VANILLA, VANILLA]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "レナモン召喚（辞退）")
    declineChoice(s2)
    assert(s2.players.p1.hand.length === 0, "辞退した場合は手札が増えないこと")
}

// =========================================================================
// 5. CB07-033 ロップモン（完全体召喚時ターン1回ドロー・同名重複制限／Lv2【進化：黄】／Lv3【超進化：黄】）
// =========================================================================
{
    const state = createGame()
    state.players.p1.field.spirits.push(inst(LOPMON, 1), inst(LOPMON, 1))
    state.players.p1.reserve = 20
    state.players.p1.hand = [PAJIRAMON, PAJIRAMON]
    const deckBefore = state.players.p1.deck.length
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "1体目の完全体召喚")
    resolveAll(state)
    assert(state.players.p1.deck.length === deckBefore - 1, "同名2体いてもターンに1回1ドローだけ行われること")
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "2体目の完全体召喚")
    resolveAll(state)
    assert(state.players.p1.deck.length === deckBefore - 1, "同じターン2回目の完全体召喚ではドローしないこと")

    // Lv2【進化：黄】と Lv3【超進化：黄】
    const s2 = createGame()
    s2.players.p1.field.spirits.push(inst(LOPMON, 3)) // Lv2
    s2.players.p1.hand = [KYUBIMON]
    toAttackPhase(s2)
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === KYUBIMON && s.summonedBy === "shinka"), "Lv2【進化：黄】が発火すること")

    const s3 = createGame()
    const lop3 = inst(LOPMON, 4) // Lv3
    s3.players.p1.field.spirits.push(lop3)
    s3.players.p1.hand = [TAOMON]
    startAttack(s3, "p1", lop3.instanceId)
    resolveAll(s3)
    assert(s3.players.p1.field.spirits.some((s) => s.cardId === TAOMON && s.summonedBy === "choshinka"), "Lv3【超進化：黄】が発火すること")
}

// =========================================================================
// 6. CB07-035 キュウビモン（召喚時相手全体BP-5000→BP0疲労＋任意辞退／Lv2-3【超進化：黄】）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 10
    state.players.p1.hand = [KYUBIMON, TAOMON]
    const oppWeak = inst(VANILLA, 1) // BP1000 → BP0になり疲労
    const oppStrong = inst(CYBERDRAMON, 2) // BP7000 → BP2000（疲労しない）
    state.players.p2.field.spirits.push(oppWeak, oppStrong)
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "キュウビモンLv2召喚")
    resolveAll(state)
    assert(oppWeak.isRested === true, "BP0になった相手スピリットが疲労すること")
    assert(oppStrong.isRested === false, "BP0にならなかった相手スピリットは疲労しないこと")

    const kyubi = state.players.p1.field.spirits.find((s) => s.cardId === KYUBIMON)!
    startAttack(state, "p1", kyubi.instanceId)
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === TAOMON && s.summonedBy === "choshinka"), "Lv2【超進化：黄】でタオモンを召喚できること")

    // 辞退
    const s2 = createGame()
    s2.players.p1.reserve = 6
    s2.players.p1.hand = [KYUBIMON]
    const oppWeak2 = inst(VANILLA, 1)
    s2.players.p2.field.spirits.push(oppWeak2)
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "キュウビモン召喚（辞退）")
    declineChoice(s2)
    assert(oppWeak2.isRested === false, "辞退した場合は疲労しないこと")
}

// =========================================================================
// 7. CB07-036 ウェンディモン（アタック時相手の創界神1つからコア2個ボイドへ＋1ドロー／Lv2【超進化：黄】）
// =========================================================================
{
    const state = createGame()
    const wendi = inst(WENDIMON, 2) // Lv2
    state.players.p1.field.spirits.push(wendi)
    const oppGw = inst(GW, 3)
    state.players.p2.field.grandwalkers.push(oppGw)
    const handBefore = state.players.p1.hand.length
    startAttack(state, "p1", wendi.instanceId)
    resolveAll(state)
    assert(oppGw.cores === 1, "相手の創界神ネクサスからコア2個をボイドへ置くこと")
    assert(state.players.p1.hand.length === handBefore + 1, "1ドローすること")

    // Lv2【超進化：黄】
    const s2 = createGame()
    const wendi2 = inst(WENDIMON, 2)
    s2.players.p1.field.spirits.push(wendi2)
    s2.players.p1.hand = [TAOMON]
    startAttack(s2, "p1", wendi2.instanceId)
    resolveAll(s2)
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === TAOMON && s.summonedBy === "choshinka"), "Lv2【超進化：黄】でタオモンを召喚できること")
}

// =========================================================================
// 8. CB07-037 タオモン（召喚時相手全体BP-8000→BP0をデッキ下へ／Lv2-3妖戒・魔人に【聖命】付与）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 10
    state.players.p1.hand = [TAOMON]
    const oppLow = inst(VANILLA, 1) // BP1000 → BP0でデッキ下へ
    const oppHigh = inst(DUKEMON, 1) // BP9000 → BP1000で残る
    state.players.p2.field.spirits.push(oppLow, oppHigh)
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "タオモンLv2召喚")
    resolveAll(state)
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppLow.instanceId), "BP0になった相手スピリットがデッキ下に戻ること")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === oppHigh.instanceId), "BPが残った相手スピリットは場に残ること")

    // Lv2【聖命】付与（妖戒のタオモン自身でアタック→ライフ減少で自分のライフ+1）
    const tao = state.players.p1.field.spirits.find((s) => s.cardId === TAOMON)!
    const myLifeBefore = state.players.p1.life
    startAttack(state, "p1", tao.instanceId)
    finishFlashAndBattle(state)
    assert(state.players.p1.life === myLifeBefore + 1, "付与された【聖命】でボイドからライフにコア1個を置くこと")
}

// =========================================================================
// 9. CB07-038 ケルビモン（悪）（相手アタック後バースト召喚／召喚時・アタック時BP-10000→BP0破壊／Lv2-3相手アタック時効果封じ＋対テスト）
// =========================================================================
{
    // 9a: バースト発動＋召喚時BP-10000破壊
    const state = createGame()
    state.players.p1.burst = CHERUBIMON
    state.players.p1.reserve = 5
    const oppAtk = inst(DUKEMON, 1) // BP9000
    state.players.p2.field.spirits.push(oppAtk)
    startAttack(state, "p2", oppAtk.instanceId)
    // p2のデュークモンアタック時は辞退または対象なし→p1のバースト確認へ
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === CHERUBIMON), "相手アタック後にバースト召喚されること")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppAtk.instanceId), "召喚時のBP-10000でBP0になった相手スピリットを破壊すること")

    // 9b: アタック時BP-10000破壊
    const s2 = createGame()
    const cherub = inst(CHERUBIMON, 1)
    s2.players.p1.field.spirits.push(cherub)
    const oppT = inst(DUKEMON, 1) // BP9000
    s2.players.p2.field.spirits.push(oppT)
    startAttack(s2, "p1", cherub.instanceId)
    resolveAll(s2)
    assert(!s2.players.p2.field.spirits.some((s) => s.instanceId === oppT.instanceId), "アタック時のBP-10000で破壊すること")

    // 9c: Lv2-3 相手アタックステップで相手のアタック時効果を発揮させない（＋Lv1では発揮する対テスト）
    const s3 = createGame()
    s3.players.p1.field.spirits.push(inst(CHERUBIMON, 3)) // Lv2
    const oppAdr = inst(ADR07, 1) // アタック時デッキ上4枚破棄
    s3.players.p2.field.spirits.push(oppAdr)
    const p1DeckBefore = s3.players.p1.deck.length
    startAttack(s3, "p2", oppAdr.instanceId)
    resolveAll(s3)
    assert(s3.players.p1.deck.length === p1DeckBefore, "ケルビモンLv2により相手のアタック時効果が発揮されないこと")

    // 条件1つ外し（Lv1にする）→発揮する
    const s4 = createGame()
    s4.players.p1.field.spirits.push(inst(CHERUBIMON, 1)) // Lv1
    const oppAdr2 = inst(ADR07, 1)
    s4.players.p2.field.spirits.push(oppAdr2)
    const p1DeckBefore4 = s4.players.p1.deck.length
    startAttack(s4, "p2", oppAdr2.instanceId)
    resolveAll(s4)
    assert(s4.players.p1.deck.length === p1DeckBefore4 - 4, "Lv1では相手のアタック時効果が通常どおり発揮すること")
}

// =========================================================================
// 10. CB07-039 アンティラモン（デーヴァ）（【神速】／Lv2-3アタック・ブロック時Lv1戻し回復＋ターン1回ライフ+1共有）
// =========================================================================
{
    // 10a: 【神速】
    const state = createGame()
    state.players.p1.hand = [ANTYLAMON]
    state.players.p1.reserve = 10
    const oppAtk = inst(VANILLA, 1)
    state.players.p2.field.spirits.push(oppAtk)
    startAttack(state, "p2", oppAtk.instanceId)
    yieldFlashTo(state, "p1")
    const opts = handUsageOptions(state, "p1", 0)
    assert(opts.some((o) => o.kind === "summon" && o.mode.kind === "soku" && o.usable), "フラッシュで【神速】召喚が可能であること")

    // 10b: Lv2アタック時＋ブロック時（回復は都度、ライフ+1はターンに1回共有）
    const s2 = createGame()
    const anty = inst(ANTYLAMON, 2) // Lv2
    s2.players.p1.field.spirits.push(anty)
    const oppLv1a = inst(VANILLA, 1)
    const oppLv1b = inst(VANILLA, 1)
    s2.players.p2.field.spirits.push(oppLv1a, oppLv1b)
    const lifeBefore = s2.players.p1.life
    startAttack(s2, "p1", anty.instanceId)
    resolveAll(s2)
    assert(anty.isRested === false, "相手のLv1スピリット1体をデッキ下に戻して回復すること")
    assert(s2.players.p1.life === lifeBefore + 1, "1回目の回復でライフ+1されること")
    finishFlashAndBattle(s2)
    // 同じターン中に2回目のアタック
    assert(handleAction(s2, "p1", { type: "attack", instanceId: anty.instanceId }) === null, "2回目のアタック")
    resolveAll(s2)
    assert(anty.isRested === false, "2回目も相手のLv1スピリットを戻して回復すること")
    assert(s2.players.p1.life === lifeBefore + 1, "ライフ+1はターンに1回のみであること")

    // 10c: Lv2ブロック時（CB07-039-e2b）でも回復＋ターン1回ライフ+1
    const s3 = createGame()
    const anty3 = inst(ANTYLAMON, 2) // Lv2
    s3.players.p1.field.spirits.push(anty3)
    const oppAtk3 = inst(VANILLA, 1) // Lv1
    const oppOther3 = inst(VANILLA, 1) // Lv1
    s3.players.p2.field.spirits.push(oppAtk3, oppOther3)
    const lifeBefore3 = s3.players.p1.life
    startAttack(s3, "p2", oppAtk3.instanceId)
    yieldFlashTo(s3, "p1")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "block", instanceId: anty3.instanceId }) === null, "アンティラモンでブロック")
    resolveAll(s3)
    assert(anty3.isRested === false, "ブロック時にも相手のLv1スピリットを戻して回復すること")
    assert(s3.players.p1.life === lifeBefore3 + 1, "ブロック時の回復でもライフ+1されること")
}

// =========================================================================
// 11. CB07-041 ヴィカラーラモン（Lv2自アタックステップ：完全体/究極体がブロックされたとき相手デッキ5枚破棄）
// =========================================================================
{
    const state = createGame()
    state.players.p1.field.spirits.push(inst(VIKARALA, 4)) // Lv2
    const atk = inst(PAJIRAMON, 1) // 完全体
    state.players.p1.field.spirits.push(atk)
    const blk = inst(VANILLA, 1)
    state.players.p2.field.spirits.push(blk)
    const p2DeckBefore = state.players.p2.deck.length
    startAttack(state, "p1", atk.instanceId)
    yieldFlashTo(state, "p2")
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(state, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(state, "p2", { type: "block", instanceId: blk.instanceId }) === null, "相手ブロック")
    resolveAll(state)
    assert(state.players.p2.deck.length === p2DeckBefore - 5, "完全体がブロックされたとき相手デッキ上5枚破棄すること")

    // Lv1では不発
    const s2 = createGame()
    s2.players.p1.field.spirits.push(inst(VIKARALA, 1)) // Lv1
    const atk2 = inst(PAJIRAMON, 1)
    s2.players.p1.field.spirits.push(atk2)
    const blk2 = inst(VANILLA, 1)
    s2.players.p2.field.spirits.push(blk2)
    const p2DeckBefore2 = s2.players.p2.deck.length
    startAttack(s2, "p1", atk2.instanceId)
    yieldFlashTo(s2, "p2")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s2, "p2", { type: "block", instanceId: blk2.instanceId }) === null, "相手ブロック")
    resolveAll(s2)
    assert(s2.players.p2.deck.length === p2DeckBefore2, "Lv1ではデッキ破棄しないこと")

    // 11b: Lv1-2 アタック時 最もコストの高い相手スピリット1体を指定アタック（同値複数ならどちらも指定可）＋ブロック時回復
    const s3 = createGame()
    const vika = inst(VIKARALA, 1) // Lv1
    s3.players.p1.field.spirits.push(vika)
    const low = inst(VANILLA, 1) // コスト1
    const hiA = inst(COST4_SP, 1) // コスト4
    const hiB = inst(COST4_SP, 1) // コスト4（同値）
    s3.players.p2.field.spirits.push(low, hiA, hiB)
    startAttack(s3, "p1", vika.instanceId)
    // optional の確認 → 発揮する
    assert(s3.pendingChoice !== null && s3.pendingChoice.kind === "option", "指定アタックの任意確認が出ること")
    assert(handleAction(s3, "p1", { type: "resolveChoice", option: s3.pendingChoice!.options![0]! }) === null, "指定アタックを発揮")
    assert(s3.pendingChoice !== null && s3.pendingChoice.kind === "target", "指定アタック対象の選択が出ること")
    assert(s3.pendingChoice!.candidates.length === 2, "最高コストの2体だけが候補に出ること")
    assert(!s3.pendingChoice!.candidates.includes(low.instanceId), "コスト1は候補に入らないこと")
    assert(s3.pendingChoice!.candidates.includes(hiA.instanceId) && s3.pendingChoice!.candidates.includes(hiB.instanceId), "最高コスト同値の2体とも指定できること")
    assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: hiB.instanceId }) === null, "2体目の最高コストを指定")
    resolveAll(s3)
    yieldFlashTo(s3, "p2")
    assert(handleAction(s3, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s3, "p1", { type: "pass" }) === null, "p1パス")
    resolveAll(s3)
    assert(vika.isRested === false, "指定アタックしてブロックされたヴィカラーラモンが回復すること")
    finishFlashAndBattle(s3)

    // 11c: 指定アタックを辞退したときはブロックされても回復しない
    const s4 = createGame()
    const vika4 = inst(VIKARALA, 1)
    s4.players.p1.field.spirits.push(vika4)
    const blk4 = inst(COST4_SP, 1)
    s4.players.p2.field.spirits.push(blk4)
    startAttack(s4, "p1", vika4.instanceId)
    declineChoice(s4)
    yieldFlashTo(s4, "p2")
    assert(handleAction(s4, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s4, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s4, "p2", { type: "block", instanceId: blk4.instanceId }) === null, "通常ブロック")
    resolveAll(s4)
    assert(vika4.isRested === true, "指定アタックしなかったときはブロックされても回復しないこと")
}

// =========================================================================
// 12. CB07-043 デ・リーパーADR-02 サーチャー（20枚上限／相手効果手札増加後バースト＋枚数分破棄＋任意バーストセット／Lv2アタック時1枚破棄）
// =========================================================================
{
    assert(deckCopyLimit(getCard(ADR02)) === 20, "デ・リーパーADR-02はデッキに20枚まで入れられること")

    const state = createGame()
    state.players.p1.burst = ADR02
    state.players.p1.hand = [ADR02]
    state.players.p2.reserve = 10
    state.players.p2.hand = [DRAW_MAGIC] // 2ドロー
    state.turnPlayer = "p2"
    const p2DeckBefore = state.players.p2.deck.length
    assert(handleAction(state, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がダブルドローを使用")
    resolveAll(state)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === ADR02), "相手の効果で手札が増えた後にバースト召喚されること")
    // 2ドロー + バーストで2枚破棄 = 合計4枚減少
    assert(state.players.p2.deck.length === p2DeckBefore - 4, "相手が増やした2枚ぶんデッキ上を破棄すること")
    assert(state.players.p1.burst === ADR02, "手札のバースト効果を持つカードを任意でセットできること")

    // Lv2-3 アタック時1枚破棄
    const s2 = createGame()
    const adr = inst(ADR02, 3) // Lv2
    s2.players.p1.field.spirits.push(adr)
    const deckBefore = s2.players.p2.deck.length
    startAttack(s2, "p1", adr.instanceId)
    resolveAll(s2)
    assert(s2.players.p2.deck.length === deckBefore - 1, "Lv2アタック時に相手デッキ上1枚破棄すること")
}

// =========================================================================
// 13. CB07-045 デ・リーパーADR-07 パラティスヘッド（召喚時破壊／アタック時4枚破棄／Lv2リーパーアタック中バースト封じ＋対テスト）
// =========================================================================
{
    const state = createGame()
    state.players.p1.reserve = 10
    state.players.p1.hand = [ADR07]
    const oppTarget = inst(GUILMON, 1) // 成長期
    state.players.p2.field.spirits.push(oppTarget)
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "ADR-07 Lv2召喚")
    resolveAll(state)
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppTarget.instanceId), "召喚時に成長期スピリット1体を破壊すること")

    // アタック時4枚破棄＋リーパーアタック中は相手のバースト(ケルビモン：アタック後)が発動できない
    const adr07 = state.players.p1.field.spirits.find((s) => s.cardId === ADR07)!
    state.players.p2.burst = CHERUBIMON
    const p2DeckBefore = state.players.p2.deck.length
    startAttack(state, "p1", adr07.instanceId)
    resolveAll(state)
    assert(state.players.p2.deck.length === p2DeckBefore - 4, "アタック時に相手デッキ上4枚破棄すること")
    assert(state.players.p2.burst === CHERUBIMON, "Lv2リーパーアタック中は相手がバーストを発動できないこと")

    // 対テスト：リーパーではないスピリットのアタックなら相手のバーストが発動できる
    const s2 = createGame()
    s2.players.p1.field.spirits.push(inst(ADR07, 3))
    const nonReaper = inst(VANILLA, 1)
    s2.players.p1.field.spirits.push(nonReaper)
    s2.players.p2.burst = CHERUBIMON
    s2.players.p2.reserve = 5
    startAttack(s2, "p1", nonReaper.instanceId)
    resolveAll(s2)
    assert(s2.players.p2.field.spirits.some((s) => s.cardId === CHERUBIMON), "リーパー以外のアタックなら相手がバーストを発動できること")
}

// =========================================================================
// 14. CB07-048 クルモン（効果でデッキ破棄されたとき任意回収／メイン【アクセル】2枚オープン→成長期〜究極体手札→手元）
// =========================================================================
{
    // 14a: デッキから効果で破棄されたとき手札に加える
    const state = createGame()
    state.players.p1.deck = [VANILLA, VANILLA, VANILLA, CULUMON]
    const oppAdr = inst(ADR07, 1) // アタック時4枚破棄
    state.players.p2.field.spirits.push(oppAdr)
    startAttack(state, "p2", oppAdr.instanceId)
    resolveAll(state)
    assert(state.players.p1.hand.includes(CULUMON), "効果でデッキから破棄されたクルモンが手札に加わること")

    // 14b: メイン【アクセル】2コスト[神]
    const s2 = createGame()
    s2.players.p1.reserve = 5
    s2.players.p1.field.grandwalkers.push(inst(GW, 1)) // 神シンボル1で1軽減→1コスト
    s2.players.p1.hand = [CULUMON]
    s2.players.p1.deck = [VANILLA, GUILMON] // 上から2枚：GUILMON(成長期)とVANILLA
    const opts = handUsageOptions(s2, "p1", 0)
    assert(opts.some((o) => o.kind === "handAbility" && o.effectId === "CB07-048-e3" && o.usable), "クルモンのメイン【アクセル】が使用可能であること")
    assert(handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-048-e3" }) === null, "クルモン【アクセル】使用")
    resolveAll(s2)
    assert(s2.players.p1.hand.includes(GUILMON), "オープンした成長期を手札に加えること")
    assert(s2.players.p1.trashCards.includes(VANILLA), "残ったカードはトラッシュに置くこと")
    assert(s2.players.p1.tegamoto.includes(CULUMON), "効果発揮後に手元に置かれること")

    // 14c: 手元にある間、【進化】の「コストを支払わずに」を「1コスト支払って」に変更でき、有償召喚扱いになる（オリンの黄金街道を突破）
    const BAN = "BS44-077" // お互いコストを支払わずに召喚できないネクサス
    const s3 = createGame()
    s3.players.p1.tegamoto = [CULUMON]
    s3.players.p1.field.spirits.push(inst(MONODRAMON, 1))
    s3.players.p1.hand = [GUARDROMON] // 白・成熟期
    s3.players.p1.reserve = 3
    s3.players.p2.field.nexuses.push(inst(BAN, 0))
    toAttackPhase(s3)
    resolveAll(s3, (opts) => opts.find((o) => o.includes("1コスト支払って")) ?? opts[0]!)
    assert(s3.players.p1.field.spirits.some((s) => s.cardId === GUARDROMON), "手元のクルモンで1コスト支払いに変更した【進化】は有償召喚扱いとなり黄金街道下でも召喚できること")
    assert(s3.players.p1.reserve < 3, "1コスト支払われていること")

    // 14d: 変更しない（「コストを支払わずに召喚する」）を選んだときは無償召喚のまま（黄金街道で召喚不可）
    const s4 = createGame()
    s4.players.p1.tegamoto = [CULUMON]
    s4.players.p1.field.spirits.push(inst(MONODRAMON, 1))
    s4.players.p1.hand = [GUARDROMON]
    s4.players.p1.reserve = 3
    s4.players.p2.field.nexuses.push(inst(BAN, 0))
    toAttackPhase(s4)
    resolveAll(s4, (opts) => opts.find((o) => o.includes("コストを支払わずに")) ?? opts[0]!)
    assert(!s4.players.p1.field.spirits.some((s) => s.cardId === GUARDROMON), "変更を断ったときは無償召喚のままなので黄金街道下で召喚できないこと")

    // 14e: 手元ではなくフィールドにあるときは変更できない
    const s5 = createGame()
    s5.players.p1.field.spirits.push(inst(CULUMON, 1), inst(MONODRAMON, 1))
    s5.players.p1.hand = [GUARDROMON]
    s5.players.p1.reserve = 3
    s5.players.p2.field.nexuses.push(inst(BAN, 0))
    toAttackPhase(s5)
    resolveAll(s5)
    assert(!s5.players.p1.field.spirits.some((s) => s.cardId === GUARDROMON), "クルモンが場にいるだけでは【進化】の支払い変更が働かないこと")

    // 14f: 【超進化】でも手元のクルモンで1コスト支払って召喚できる
    const s6 = createGame()
    s6.players.p1.tegamoto = [CULUMON]
    const mono6 = inst(MONODRAMON, 4) // Lv2
    s6.players.p1.field.spirits.push(mono6)
    s6.players.p1.hand = [PAJIRAMON] // 白・完全体
    s6.players.p1.reserve = 3
    s6.players.p2.field.nexuses.push(inst(BAN, 0))
    startAttack(s6, "p1", mono6.instanceId)
    let sawChoshinkaRewrite = false
    resolveAll(s6, (opts) => {
        if (opts.some((o) => o.includes("1コスト支払って"))) {
            sawChoshinkaRewrite = true
            return opts.find((o) => o.includes("1コスト支払って"))!
        }
        return opts[0]!
    })
    assert(sawChoshinkaRewrite, "【超進化】でも1コスト支払いに変更する確認が出ること")
    assert(s6.players.p1.field.spirits.some((s) => s.cardId === PAJIRAMON), "【超進化】で1コスト支払って完全体を召喚できること")
}

// =========================================================================
// 15. CB07-052 白い羽（合体条件／【神速】／合体中BP以下アンブロッカブル／合体中アンブロッカブルをブロック可能）
// =========================================================================
{
    // 15a: 合体条件（成長期は可・対象外は不可）
    const state = createGame()
    const guil = inst(GUILMON, 1)
    const van = inst(VANILLA, 1)
    assert(matchesBraveCondition(state, "p1", guil, WHITE_FEATHER), "成長期スピリットに合体できること")
    assert(!matchesBraveCondition(state, "p1", van, WHITE_FEATHER), "成長期〜究極体以外には合体できないこと")

    // 15b: 【神速】
    state.players.p1.hand = [WHITE_FEATHER]
    state.players.p1.reserve = 6
    const oppAtk = inst(VANILLA, 1)
    state.players.p2.field.spirits.push(oppAtk)
    startAttack(state, "p2", oppAtk.instanceId)
    yieldFlashTo(state, "p1")
    assert(handUsageOptions(state, "p1", 0).some((o) => o.kind === "summon" && o.mode.kind === "soku" && o.usable), "白い羽を【神速】召喚できること")

    // 15c: 合体中 BP以下の相手スピリットからブロックされない（BP超過ならブロック可）
    const s2 = createGame()
    const host = inst(GUILMON, 1) // BP3000 + 合体BP2000 = 5000
    const bf2 = inst(WHITE_FEATHER, 1)
    s2.players.p1.field.spirits.push(host, bf2)
    assert(handleAction(s2, "p1", { type: "combineBrave", braveInstanceId: bf2.instanceId, hostInstanceId: host.instanceId }) === null, "白い羽をギルモンに合体")
    const oppSmall = inst(VANILLA, 1) // BP1000 <= 5000 → ブロック不可
    const oppBig = inst(DUKEMON, 1) // BP9000 > 5000 → ブロック可
    s2.players.p2.field.spirits.push(oppSmall, oppBig)
    s2.turnPlayer = "p1"
    s2.phase = "attack"
    assert(canBlock(s2, "p2", oppSmall, "p1", host) !== null, "白い羽合体中のBP以下の相手スピリットはブロックできないこと")
    assert(canBlock(s2, "p2", oppBig, "p1", host) === null, "白い羽合体中のBPより高い相手スピリットはブロックできること")

    // 15d: 合体中 相手アタックステップで「ブロックされない」を持つ相手もブロックできる
    const s3 = createGame()
    const oppUnb = inst(GUILMON, 1)
    const oppBf = inst(WHITE_FEATHER, 1)
    s3.players.p2.field.spirits.push(oppUnb, oppBf)
    s3.turnPlayer = "p2"
    assert(handleAction(s3, "p2", { type: "combineBrave", braveInstanceId: oppBf.instanceId, hostInstanceId: oppUnb.instanceId }) === null, "相手が白い羽を合体")
    const myDef = inst(LOPMON, 1) // BP2000 + 白い羽2000 = 4000 <= 5000（通常はブロック不可だがe3でブロック可能）
    const myBf = inst(WHITE_FEATHER, 1)
    s3.players.p1.field.spirits.push(myDef, myBf)
    s3.turnPlayer = "p1"
    assert(handleAction(s3, "p1", { type: "combineBrave", braveInstanceId: myBf.instanceId, hostInstanceId: myDef.instanceId }) === null, "自分が白い羽を合体")
    s3.turnPlayer = "p2"
    s3.phase = "attack"
    assert(canBlock(s3, "p1", myDef, "p2", oppUnb) === null, "白い羽合体中のスピリットはブロックされない効果を持つ相手もブロックできること")
}

// =========================================================================
// 16. CB07-053 ヒュプノス（Lv1-2召喚・煌臨時ターン1回トラッシュへコア+1・共有＋辞退／Lv2相手アタック時疲労でBP7000以下バウンス）
// =========================================================================
{
    const state = createGame()
    const hyp = inst(HYPNOS, 1) // Lv2
    state.players.p1.field.nexuses.push(hyp)
    state.players.p1.reserve = 10
    state.players.p1.hand = [GUILMON, GUILMON]
    const totalCoresBefore = state.players.p1.reserve + state.players.p1.trashCores + state.players.p1.field.nexuses.reduce((s, n) => s + n.cores, 0)
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "1体目の成長期召喚")
    resolveAll(state)
    const totalCoresAfter1 = state.players.p1.reserve + state.players.p1.trashCores + state.players.p1.field.nexuses.reduce((s, n) => s + n.cores, 0) + state.players.p1.field.spirits.reduce((s, sp) => s + sp.cores, 0)
    assert(totalCoresAfter1 === totalCoresBefore + 1, "成長期召喚時にボイドからコア1個をトラッシュに置くこと")
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "2体目の成長期召喚")
    resolveAll(state)
    const totalCoresAfter2 = state.players.p1.reserve + state.players.p1.trashCores + state.players.p1.field.nexuses.reduce((s, n) => s + n.cores, 0) + state.players.p1.field.spirits.reduce((s, sp) => s + sp.cores, 0)
    assert(totalCoresAfter2 === totalCoresAfter1, `ターンに1回なので2体目では増えないこと（before=${totalCoresBefore}, after1=${totalCoresAfter1}, after2=${totalCoresAfter2}, hyp=${JSON.stringify(hyp.triggeredUsedTurn)}）`)

    // Lv2 相手アタックステップフラッシュ：自身疲労でBP7000以下のアタック中スピリットを手札へ戻す
    const s2 = createGame()
    const hyp2 = inst(HYPNOS, 1) // Lv2
    s2.players.p1.field.nexuses.push(hyp2)
    const oppAtk = inst(VANILLA, 1) // BP1000 <= 7000
    s2.players.p2.field.spirits.push(oppAtk)
    startAttack(s2, "p2", oppAtk.instanceId)
    yieldFlashTo(s2, "p1")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: hyp2.instanceId, effectId: "CB07-053-e2" }) === null, "ヒュプノスLv2フラッシュ起動")
    resolveAll(s2)
    assert(hyp2.isRested === true, "ヒュプノスが疲労すること")
    assert(!s2.players.p2.field.spirits.some((s) => s.instanceId === oppAtk.instanceId), "アタック中の相手スピリットが手札に戻ること")

    // 16c: 煌臨時（CB07-053-e1b）でもボイドからトラッシュにコア+1
    const s3 = createGame()
    const hyp3 = inst(HYPNOS, 0) // Lv1
    const base3 = inst(MIHIRAMON, 1) // 赤コスト5
    s3.players.p1.field.nexuses.push(hyp3)
    s3.players.p1.field.spirits.push(base3)
    s3.players.p1.hand = [DUKEMON]
    s3.players.p1.reserve = 3
    s3.players.p1.soulCore = { zone: "reserve" }
    const coresBefore3 = s3.players.p1.reserve + s3.players.p1.trashCores + base3.cores
    startAttack(s3, "p1", base3.instanceId)
    resolveAll(s3)
    yieldFlashTo(s3, "p1")
    assert(handleAction(s3, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base3.instanceId }) === null, "ヒュプノス下でデュークモン煌臨")
    resolveAll(s3)
    const coresAfter3 = s3.players.p1.reserve + s3.players.p1.trashCores + base3.cores
    assert(coresAfter3 === coresBefore3 + 1, "究極体の《煌臨》時にもボイドからコア1個をトラッシュに置くこと")
}

// =========================================================================
// 17. CB07-054 デジタルモンスターカードゲーム（Lv1-2成長期が相手効果破壊/消滅で手札へ／Lv2バトル破壊時ライフ1個リザーブへ）
// =========================================================================
{
    // 17a: 相手の効果で破壊された成長期を手札へ戻す（承認／辞退）
    const state = createGame()
    state.players.p1.field.nexuses.push(inst(DMCG, 0)) // Lv1
    const guil = inst(GUILMON, 1) // BP3000
    state.players.p1.field.spirits.push(guil)
    state.players.p2.reserve = 10
    state.players.p2.hand = [FLAME_TEMP]
    state.turnPlayer = "p2"
    assert(handleAction(state, "p2", { type: "castMagic", handIndex: 0 }) === null, "相手がフレイムテンペストで成長期破壊")
    resolveAll(state)
    assert(state.players.p1.hand.includes(GUILMON), "相手の効果で破壊された成長期が手札に戻ること")

    // 17b: Lv2 成長期〜究極体がバトルで相手を破壊したときライフ1個リザーブへ
    const s2 = createGame()
    s2.players.p1.field.nexuses.push(inst(DMCG, 2)) // Lv2
    const mySp = inst(CYBERDRAMON, 1) // 完全体 BP7000
    s2.players.p1.field.spirits.push(mySp)
    const oppSp = inst(VANILLA, 1) // BP1000
    s2.players.p2.field.spirits.push(oppSp)
    const p2LifeBefore = s2.players.p2.life
    startAttack(s2, "p1", mySp.instanceId)
    yieldFlashTo(s2, "p2")
    assert(handleAction(s2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(s2, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(s2, "p2", { type: "block", instanceId: oppSp.instanceId }) === null, "相手ブロック")
    finishFlashAndBattle(s2)
    assert(s2.players.p2.life === p2LifeBefore - 1, "バトルで相手スピリットを破壊したとき相手ライフ1個をリザーブへ置くこと")
}

// =========================================================================
// 18. CB07-055 シャッガイ（破壊時コスト合計10まで手札召喚／Lv2召喚時効果封じ＋対テスト／Lv2相手召喚時持ちアタックで自壊）
// =========================================================================
{
    // 18a: Lv2 召喚時効果を発揮させない（＋Lv1にすると発揮する対テスト）
    const state = createGame()
    state.players.p1.field.nexuses.push(inst(SHAGGAI, 1)) // Lv2
    state.players.p1.reserve = 10
    state.players.p1.hand = [RENAMON] // 召喚時4枚オープン
    const deckBefore = state.players.p1.deck.length
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "シャッガイLv2下でレナモン召喚")
    assert(state.pendingChoice === null && state.players.p1.deck.length === deckBefore, "シャッガイLv2中は召喚時効果が発揮されないこと")

    // 条件1つ外し（Lv1にする）→召喚時効果が発揮する
    const s2 = createGame()
    s2.players.p1.field.nexuses.push(inst(SHAGGAI, 0)) // Lv1
    s2.players.p1.reserve = 10
    s2.players.p1.hand = [RENAMON]
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "シャッガイLv1下でレナモン召喚")
    assert(s2.pendingChoice !== null, "シャッガイLv1では召喚時効果が発揮すること")

    // 18b: Lv2 相手の召喚時効果持ちスピリットがアタックしたとき自身を破壊→破壊時効果で手札からコスト合計10まで召喚
    const s3 = createGame()
    const shaggai = inst(SHAGGAI, 1) // Lv2
    s3.players.p1.field.nexuses.push(shaggai)
    s3.players.p1.reserve = 4
    s3.players.p1.hand = [GUILMON, PAJIRAMON] // コスト3 + コスト6 = 9 <= 10
    const oppHasSummon = inst(RENAMON, 1) // 召喚時効果持ち
    s3.players.p2.field.spirits.push(oppHasSummon)
    startAttack(s3, "p2", oppHasSummon.instanceId)
    resolveAll(s3)
    assert(!s3.players.p1.field.nexuses.some((n) => n.instanceId === shaggai.instanceId), "相手の召喚時効果持ちアタック時にシャッガイが自壊すること")
    assert(s3.players.p1.field.spirits.some((s) => s.cardId === GUILMON), "シャッガイ破壊時に手札の成長期/完全体を召喚できること")
}

// =========================================================================
// 19. CB07-058 ファイナル・エリシオン（ギルモンでオープン時回収＋創界神コア+1／フラッシュシンボル1破壊＋次スタートまでコスト3/4/5召喚封じ）
// =========================================================================
{
    // 19a: ギルモン召喚時オープンで手札に加わり、創界神にコア+1
    const state = createGame()
    const gw = inst(GW, 1)
    state.players.p1.field.grandwalkers.push(gw)
    state.players.p1.reserve = 6
    state.players.p1.hand = [GUILMON]
    state.players.p1.deck = [VANILLA, VANILLA, VANILLA, VANILLA, FINAL_ELYSION]
    assert(handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "ギルモン召喚")
    resolveAll(state)
    assert(state.players.p1.hand.includes(FINAL_ELYSION), "ギルモンでオープンされたファイナル・エリシオンが手札に加わること")
    assert(gw.cores === 2, "手札に加えたとき自分の創界神ネクサスにコア+1されること")

    // 19a-2: 本物の「松田 啓人」（CB07-CP01）の配置時《神託》でデッキからトラッシュに置かれたときに手札に加わり、自分の創界神ネクサスにコア+1されること。別の創界神ネクサス（GW）の《神託》では反応しないこと
    {
        const s3 = createGame()
        s3.interactiveTargets = true
        s3.players.p1.reserve = 6
        s3.players.p1.hand = ["CB07-CP01"]
        s3.players.p1.deck = [VANILLA, VANILLA, FINAL_ELYSION]
        assert(handleAction(s3, "p1", { type: "setNexus", handIndex: 0 }) === null, "松田 啓人の配置")
        resolveAll(s3)
        const takato = s3.players.p1.field.grandwalkers.find((g) => g.cardId === "CB07-CP01")
        assert(takato !== undefined, "松田 啓人がフィールドに配置されていること")
        assert(s3.players.p1.hand.includes(FINAL_ELYSION), "松田 啓人の《神託》でトラッシュに置かれたファイナル・エリシオンが手札に加わること")
        if (takato !== undefined) assert(takato.cores === 1, "ファイナル・エリシオンを手札に加えたことで松田 啓人にコア+1されること")

        const s4 = createGame()
        s4.interactiveTargets = true
        s4.players.p1.reserve = 6
        s4.players.p1.hand = [GW]
        s4.players.p1.deck = [VANILLA, VANILLA, FINAL_ELYSION]
        assert(handleAction(s4, "p1", { type: "setNexus", handIndex: 0 }) === null, "別の創界神ネクサスの配置")
        resolveAll(s4)
        assert(!s4.players.p1.hand.includes(FINAL_ELYSION), "松田 啓人以外の創界神ネクサスの《神託》ではファイナル・エリシオンは手札に加わらないこと")
    }

    // 19b: フラッシュ（シンボル1つの相手破壊→次の自スタートまで相手はコスト3/4/5のスピリットを手札から召喚できない）
    const s2 = createGame()
    s2.players.p1.reserve = 10
    s2.players.p1.hand = [FINAL_ELYSION]
    const oppSym1 = inst(VANILLA, 1) // シンボル1
    s2.players.p2.field.spirits.push(oppSym1)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "ファイナル・エリシオン使用")
    resolveAll(s2)
    assert(!s2.players.p2.field.spirits.some((s) => s.instanceId === oppSym1.instanceId), "シンボル1つの相手スピリットを破壊すること")
    // 相手ターンでコスト4スピリットは召喚不可、コスト1スピリットは召喚可能
    s2.turnPlayer = "p2"
    s2.phase = "main"
    s2.players.p2.reserve = 10
    s2.players.p2.hand = [COST4_SP, VANILLA]
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0, cores: 1 }) !== null, "コスト4のスピリットは手札から召喚できないこと")
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 1, cores: 1 }) === null, "コスト1のスピリットは召喚できること")
    // 次の自分のスタートステップ開始で解除
    s2.turnPlayer = "p1"
    runTurnStart(s2)
    s2.turnPlayer = "p2"
    s2.phase = "main"
    assert(handleAction(s2, "p2", { type: "summon", handIndex: 0, cores: 1 }) === null, "次の自分のスタートステップ後はコスト4も召喚できること")
}

// =========================================================================
// 20. CB07-060 プチツイスター（フラッシュ1体バウンス→コスト4以下なら任意で手札へ、コスト5以上ならトラッシュへ）
// =========================================================================
{
    // コスト4以下（VANILLA コスト1）→手札に戻る
    const state = createGame()
    state.players.p1.reserve = 10
    state.players.p1.hand = [PETIT_TWISTER]
    const oppLow = inst(VANILLA, 1)
    state.players.p2.field.spirits.push(oppLow)
    assert(handleAction(state, "p1", { type: "castMagic", handIndex: 0 }) === null, "プチツイスター使用（コスト1対象）")
    resolveAll(state)
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppLow.instanceId), "相手スピリットを手札に戻すこと")
    assert(state.players.p1.hand.includes(PETIT_TWISTER), "コスト4以下を戻したのでプチツイスターが手札に戻ること")

    // コスト5以上（DUKEMON コスト9）→トラッシュへ
    const s2 = createGame()
    s2.players.p1.reserve = 10
    s2.players.p1.hand = [PETIT_TWISTER]
    const oppHigh = inst(DUKEMON, 1)
    s2.players.p2.field.spirits.push(oppHigh)
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "プチツイスター使用（コスト9対象）")
    resolveAll(s2)
    assert(!s2.players.p1.hand.includes(PETIT_TWISTER) && s2.players.p1.trashCards.includes(PETIT_TWISTER), "コスト5以上を戻したときはトラッシュに置かれること")
}

// =========================================================================
// 21. CB07-061 狐葉楔（BP-3000：新たにBP0→デッキ下／BP0にならなかった［元からBP0含む］→任意手札回収／対象なし・耐性→どちらも不発）
// =========================================================================
{
    // 21a: 新たにBP0になった → デッキ下に戻し、狐葉楔はトラッシュへ
    const state = createGame()
    const low = inst(VANILLA, 1) // BP1000
    state.players.p2.field.spirits.push(low)
    state.players.p1.hand = [KOYOSETSU]
    state.players.p1.reserve = 6
    const p2DeckBefore = state.players.p2.deck.length
    assert(handleAction(state, "p1", { type: "castMagic", handIndex: 0 }) === null, "狐葉楔を使用（BP1000対象）")
    resolveAll(state)
    assert(state.players.p2.field.spirits.length === 0, "BP0になったスピリットが場から離れること")
    assert(state.players.p2.deck.length === p2DeckBefore + 1 && state.players.p2.deck[state.players.p2.deck.length - 1] === VANILLA, "デッキの下に戻ること")
    assert(!state.players.p1.hand.includes(KOYOSETSU) && state.players.p1.trashCards.includes(KOYOSETSU), "BP0になったときは狐葉楔は手札に戻らずトラッシュへ行くこと")

    // 21b: BP0にならなかった（BP残存） → 手札に戻せる（任意）
    const s2 = createGame()
    const high = inst(VIKARALA, 1) // BP7000
    s2.players.p2.field.spirits.push(high)
    s2.players.p1.hand = [KOYOSETSU]
    s2.players.p1.reserve = 6
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0 }) === null, "狐葉楔を使用（BP7000対象）")
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "option", "BP0にならなかったときは手札に戻す任意確認が出ること")
    resolveAll(s2)
    assert(s2.players.p2.field.spirits.some((s) => s.instanceId === high.instanceId), "BP残存スピリットは場に残ること")
    assert(s2.players.p1.hand.includes(KOYOSETSU), "BP0にならなかったとき狐葉楔を手札に戻せること")

    // 21c: もともとBP0だったスピリット → 「この効果でBP0になった」に当たらない（notZero側＝手札に戻せる＆デッキ下に戻らない）
    const s3 = createGame()
    const alreadyZero = inst(VANILLA, 1) // BP1000
    s3.players.p2.field.spirits.push(alreadyZero)
    s3.timedEffects.push({ ownerPid: "p1", until: "turn", target: { kind: "instance", instanceId: alreadyZero.instanceId }, content: [{ type: "bp", amount: -1000 }] })
    refreshLevelAsOverrides(s3)
    s3.players.p1.hand = [KOYOSETSU]
    s3.players.p1.reserve = 6
    assert(handleAction(s3, "p1", { type: "castMagic", handIndex: 0 }) === null, "狐葉楔を使用（元からBP0対象）")
    assert(s3.pendingChoice !== null && s3.pendingChoice.kind === "option", "元からBP0のスピリットはnotZero側になり手札回収の確認が出ること")
    resolveAll(s3)
    assert(s3.players.p2.field.spirits.some((s) => s.instanceId === alreadyZero.instanceId), "元からBP0のスピリットはデッキ下に戻らないこと")
    assert(s3.players.p1.hand.includes(KOYOSETSU), "元からBP0のとき狐葉楔を手札に戻せること")

    // 21d: 対象なし／耐性（黄超装甲） → 使用不可、かつ直接解決しても newlyZero・notZero のどちらも起きない
    const koyosetsuAction = (getCard(KOYOSETSU).effects[0] as { action: Parameters<typeof resolveAction>[3] }).action
    const s4 = createGame()
    s4.players.p1.hand = [KOYOSETSU]
    s4.players.p1.reserve = 6
    assert(handleAction(s4, "p1", { type: "castMagic", handIndex: 0 }) !== null, "対象なしのときは狐葉楔を使用できないこと")
    resolveAction(s4, "p1", null, koyosetsuAction, undefined, ["yellow"], "magic", undefined, undefined, KOYOSETSU)
    assert(s4.pendingChoice === null, "対象なしで解決してもnotZeroの任意確認が出ないこと")

    const s5 = createGame()
    const armored = inst(CYBERDRAMON, 1) // 【超装甲：紫/緑/黄】
    s5.players.p2.field.spirits.push(armored)
    s5.players.p1.hand = [KOYOSETSU]
    s5.players.p1.reserve = 6
    assert(handleAction(s5, "p1", { type: "castMagic", handIndex: 0 }) !== null, "黄超装甲持ちのみのときは狐葉楔を使用できないこと")
    resolveAction(s5, "p1", null, koyosetsuAction, armored.instanceId, ["yellow"], "magic", undefined, undefined, KOYOSETSU)
    assert(s5.pendingChoice === null, "耐性で防がれたときはnotZeroの任意確認が出ないこと")
    assert(s5.players.p2.field.spirits.some((s) => s.instanceId === armored.instanceId), "耐性で防がれたスピリットは場に残ること")
}

// =========================================================================
// 22. CB07-X01 デュークモン（《煌臨：赤＆コスト5以上》／アタック時シンボル2以下破壊＋辞退／Lv2-3アタック中フラッシュ滅龍回収回復）
// =========================================================================
{
    const state = createGame()
    const base = inst(MIHIRAMON, 3) // 赤・コスト5
    state.players.p1.field.spirits.push(base)
    state.players.p1.hand = [DUKEMON]
    state.players.p1.trashCards = [GUILMON] // 滅龍スピリット
    state.players.p1.reserve = 3
    state.players.p1.soulCore = { zone: "reserve" }
    const oppTarget = inst(VANILLA, 1) // シンボル1
    state.players.p2.field.spirits.push(oppTarget)

    // 自分のアタックステップ・フラッシュで煌臨
    startAttack(state, "p1", base.instanceId)
    resolveAll(state)
    yieldFlashTo(state, "p1")
    const kourinErr = handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId })
    assert(kourinErr === null, `デュークモン煌臨が通ること: ${kourinErr}`)
    assert(base.cardId === DUKEMON && base.kourinOrigins?.includes(MIHIRAMON) === true, "ミヒラモンの上にデュークモンが煌臨すること")

    // Lv2（3コア）アタック中フラッシュ：トラッシュの滅龍スピリットを手札に戻すことで回復
    yieldFlashTo(state, "p1")
    assert(handleAction(state, "p1", { type: "activateAbility", instanceId: base.instanceId, effectId: "CB07-X01-e3" }) === null, "デュークモンLv2フラッシュ起動")
    resolveAll(state)
    assert(state.players.p1.hand.includes(GUILMON), "トラッシュの滅龍スピリットが手札に戻ること")
    assert(base.isRested === false, "デュークモンが回復すること")
    finishFlashAndBattle(state)

    // アタック時効果（シンボル2以下破壊）
    assert(handleAction(state, "p1", { type: "attack", instanceId: base.instanceId }) === null, "デュークモンでアタック")
    resolveAll(state)
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppTarget.instanceId), "アタック時にシンボル2以下の相手スピリットを破壊すること")

    // 任意辞退
    const s2 = createGame()
    const duke2 = inst(DUKEMON, 1)
    s2.players.p1.field.spirits.push(duke2)
    const opp2 = inst(VANILLA, 1)
    s2.players.p2.field.spirits.push(opp2)
    startAttack(s2, "p1", duke2.instanceId)
    declineChoice(s2)
    assert(s2.players.p2.field.spirits.some((s) => s.instanceId === opp2.instanceId), "辞退した場合は破壊しないこと")
}

// =========================================================================
// 23. CB07-X06 サクヤモン（《煌臨：黄＆コスト6以上》／【煌臨中】Lv3フラッシュ手札1枚破棄で1体回復＋黄シンボル+1）
// =========================================================================
{
    const state = createGame()
    const base = inst(TAOMON, 3) // 黄・コスト7（Lv3＝3コア）
    state.players.p1.field.spirits.push(base)
    state.players.p1.hand = [SAKUYAMON, VANILLA]
    state.players.p1.reserve = 3
    state.players.p1.soulCore = { zone: "reserve" }

    startAttack(state, "p1", base.instanceId)
    yieldFlashTo(state, "p1")
    assert(handleAction(state, "p1", { type: "kourin", handIndex: 0, targetInstanceId: base.instanceId }) === null, "サクヤモン煌臨")
    assert(base.cardId === SAKUYAMON, "タオモンの上にサクヤモンが煌臨すること")

    // 【煌臨中】Lv3フラッシュ起動
    yieldFlashTo(state, "p1")
    const symBefore = combinedSpiritSymbolColors(state, "p1", base).filter((c) => c === "yellow").length
    assert(handleAction(state, "p1", { type: "activateAbility", instanceId: base.instanceId, effectId: "CB07-X06-e3" }) === null, "サクヤモンLv3フラッシュ起動")
    resolveAll(state)
    assert(base.isRested === false, "サクヤモンが回復すること")
    assert(combinedSpiritSymbolColors(state, "p1", base).filter((c) => c === "yellow").length === symBefore + 1, "このバトルの間、黄シンボルが1つ追加されること")

    // 煌臨中でないときは起動できない
    const s2 = createGame()
    const plainSaku = inst(SAKUYAMON, 3) // kourinOrigins 空
    s2.players.p1.field.spirits.push(plainSaku)
    s2.players.p1.hand = [VANILLA]
    startAttack(s2, "p1", plainSaku.instanceId)
    yieldFlashTo(s2, "p1")
    assert(handleAction(s2, "p1", { type: "activateAbility", instanceId: plainSaku.instanceId, effectId: "CB07-X06-e3" }) !== null, "煌臨中でないサクヤモンはLv3フラッシュを起動できないこと")

    // 23b: 煌臨/アタック時 相手スピリット4体をLv1扱い＋このターンの間Lv1相手スピリットすべてはアタック/ブロック不可＆効果無効（後から出たLv1も含む）
    const s3 = createGame()
    const saku = inst(SAKUYAMON, 1)
    s3.players.p1.field.spirits.push(saku)
    const o1 = inst(VIKARALA, 4) // Lv2
    const o2 = inst(VIKARALA, 4) // Lv2
    const o3 = inst(VIKARALA, 4) // Lv2
    const o4 = inst(VIKARALA, 4) // Lv2
    const o5 = inst(VIKARALA, 4) // Lv2（5体目＝選ばれない）
    s3.players.p2.field.spirits.push(o1, o2, o3, o4, o5)
    startAttack(s3, "p1", saku.instanceId)
    // 5体から4体を対話で順に選ぶ
    const pickIds = [o1.instanceId, o2.instanceId, o3.instanceId, o4.instanceId]
    for (let i = 0; i < 4; i++) {
        assert(s3.pendingChoice !== null && s3.pendingChoice.kind === "target", `Lv1対象の選択${i + 1}体目が出ること`)
        assert(s3.pendingChoice!.candidates.length === 5 - i, `${i + 1}体目の候補数が${5 - i}体であること`)
        assert(handleAction(s3, "p1", { type: "resolveChoice", instanceId: pickIds[i]! }) === null, `${i + 1}体目を選択`)
    }
    resolveAll(s3)
    for (const o of [o1, o2, o3, o4]) {
        assert(currentLevel(o).level === 1, "選んだ4体がLv1扱いになること")
        assert(o.timedEffectsDisabled === true, "Lv1扱いの相手スピリットの効果が無効になること")
        assert(canBlock(s3, "p2", o, "p1", saku) !== null, "Lv1扱いの相手スピリットはブロックできないこと")
    }
    assert(currentLevel(o5).level === 2, "選ばれなかった5体目はLv2のままであること")
    assert(canBlock(s3, "p2", o5, "p1", saku) === null, "Lv2のままの5体目はブロックできること")
    // 後から場に出たLv1相手スピリットにも効くこと
    const lateLv1 = inst(VANILLA, 1) // Lv1
    s3.players.p2.field.spirits.push(lateLv1)
    // 継続効果の再計算を通して確認
    assert(canBlock(s3, "p2", lateLv1, "p1", saku) !== null, "後から出たLv1の相手スピリットもブロックできないこと")
}

// =========================================================================
// 24. CB07-XX01 デュークモン クリムゾンモード（Lv2-3アタック時バトル終了時に相手トラッシュのスピリット/アルティメット3枚につきライフ1個リザーブへ）
// =========================================================================
{
    const state = createGame()
    const crimson = inst(CRIMSON, 3) // Lv2
    state.players.p1.field.spirits.push(crimson)
    // 相手トラッシュにスピリット6枚＋ネクサス2枚 → スピリット6枚÷3＝2個リザーブへ
    state.players.p2.trashCards = [VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, VANILLA, NEXUS, NEXUS]
    const oppBlk = inst(VANILLA, 1) // ブロックさせてライフダメージと区別する
    state.players.p2.field.spirits.push(oppBlk)
    const p2LifeBefore = state.players.p2.life
    startAttack(state, "p1", crimson.instanceId)
    yieldFlashTo(state, "p2")
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(state, "p1", { type: "pass" }) === null, "p1パス")
    assert(handleAction(state, "p2", { type: "block", instanceId: oppBlk.instanceId }) === null, "相手ブロック")
    finishFlashAndBattle(state)
    assert(state.players.p2.life === p2LifeBefore - 2, "バトル終了時に相手トラッシュのスピリット6枚ぶんライフ2個をリザーブへ置くこと")

    // 24b: フラッシュ【チェンジ：コスト7[赤][赤][赤][神]】シンボル合計3つまで破壊（合体込み・シンボル0は予算消費なし）＋赤1色コスト7以上と回復入替
    const s2 = createGame()
    const dukeHost = inst(DUKEMON, 1) // 赤1色・コスト9
    dukeHost.isRested = true
    s2.players.p1.field.spirits.push(dukeHost)
    s2.players.p1.hand = [CRIMSON]
    s2.players.p1.reserve = 10
    // 相手場：合体2シンボル（PAJIRAMON + BS10-063）、1シンボル（VANILLA）、0シンボル（BS10-062 スピリット状態）、1シンボル（VANILLA）
    const combinedSp = inst(PAJIRAMON, 1)
    const brave = inst("BS10-063", 0)
    combinedSp.braveRefs = [{ instanceId: brave.instanceId, slot: "single" }]
    s2.players.p2.field.combinedBraves.push(brave)
    const sym1a = inst(VANILLA, 1)
    const sym0 = inst("BS10-062", 1) // シンボル0のブレイヴ（スピリット状態）
    const sym1b = inst(VANILLA, 1)
    s2.players.p2.field.spirits.push(combinedSp, sym1a, sym0, sym1b)
    refreshLevelAsOverrides(s2)
    assert(instanceSymbolCount(combinedSp) === 2, "合体スピリットが2シンボルであること")
    assert(instanceSymbolCount(sym0) === 0, "シンボル0のスピリットであること")

    startAttack(s2, "p2", sym1b.instanceId)
    yieldFlashTo(s2, "p1")
    const chgErr = handleAction(s2, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB07-XX01-e1" })
    assert(chgErr === null, `クリムゾンモードの【チェンジ】使用: ${chgErr}`)
    // 予算3シンボル：2シンボル（合体）→ 1シンボル（sym1a）→ 残り0だがシンボル0のsym0は選べる（sym1bは不可）
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "target", "破壊対象選択が出ること")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: combinedSp.instanceId }) === null, "合体2シンボルを選択")
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "target", "2体目選択")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: sym1a.instanceId }) === null, "1シンボルを選択（計3）")
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "target", "残り0でもシンボル0が候補に残ること")
    assert(s2.pendingChoice!.candidates.includes(sym0.instanceId), "シンボル0のスピリットは予算0で選べること")
    assert(!s2.pendingChoice!.candidates.includes(sym1b.instanceId), "残り予算0なので1シンボルのsym1bは選べないこと")
    assert(handleAction(s2, "p1", { type: "resolveChoice", instanceId: sym0.instanceId }) === null, "シンボル0を選択")
    assert(handleAction(s2, "p1", { type: "resolveChoice" }) === null, "破壊を確定")
    // 入れ替え先の選択：赤1色コスト9のデュークモンと回復状態で入れ替え
    resolveAll(s2)
    assert(!s2.players.p2.field.spirits.some((s) => s.instanceId === combinedSp.instanceId), "合体2シンボルが破壊されたこと")
    assert(!s2.players.p2.field.spirits.some((s) => s.instanceId === sym1a.instanceId), "1シンボルが破壊されたこと")
    assert(!s2.players.p2.field.spirits.some((s) => s.instanceId === sym0.instanceId), "シンボル0も一緒に破壊されたこと")
    assert(s2.players.p2.field.spirits.some((s) => s.instanceId === sym1b.instanceId), "予算外の1シンボルは残ること")
    assert(s2.players.p1.field.spirits.some((s) => s.cardId === CRIMSON && !s.isRested), "赤1色コスト7以上のデュークモンと回復状態で入れ替わったこと")
}

console.log("✅ part2087（CB07-u02 24枚）すべて通過")
