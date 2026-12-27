// smoke パート2103（CB08-u03：11枚 + FCB08-3/5/16/17 + CB08-075 #1）
import { deckCopyLimit } from "../../shared/deckLimit"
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
import { endTurn, toAttackPhase } from "../../server/src/logic/PhaseManager"
import { effectiveCost, handAbilityEffectiveCost, trashCardCostAs } from "../../shared/cost"
import { effectiveBp } from "../../shared/rules/bp"
import { instanceSymbolCount } from "../../shared/rules/symbols"

// 対象11枚
const SNAKE_ORPHNOCH = "CB08-017" // スネークオルフェノク
const MEZOOL = "CB08-022" // メズール
const GAMEL = "CB08-023" // ガメル
const KAZARI = "CB08-024" // カザリ
const UVA = "CB08-028" // ウヴァ
const KYORYU_GREED = "CB08-030" // 恐竜グリード
const BIRTH_DAY = "CB08-064" // バース・デイ
const TAJADOR = "CB08-065" // 仮面ライダーオーズ タジャドル コンボ
const ANKH_GREED = "CB08-067" // アンク グリード態
const CELL_MEDAL = "CB08-077" // セルメダル
const RIDEVENDOR = "CB08-075" // ライドベンダー

// 補助カード
const FAIZ_BLASTER = "CB08-013" // 仮面ライダーファイズ ブラスターフォーム ［2］（コスト8・軽減赤赤紫・チェンジ6赤赤紫）
const ANKH_BRAVE = "CB08-071" // アンク（ブレイヴ・コスト4・軽減青青）
const ZIO = "CB08-001" // 仮面ライダージオウ ［2］（コスト3・系統:仮面）
const BIRTH = "CB08-058" // 仮面ライダーバース（コスト4・系統:仮面）
const VANILLA = "BS01-002" // 赤・コスト1・BP1000
const COST4_SP = "BS01-011" // 赤・コスト4・BP4000
const CANT_BLOCK_C2 = "BS01-003" // 赤・コスト2・Lv1ブロック不可
const BLUE_IMMUNE_C6 = "BS14-042" // 白・コスト6・【重装甲：緑/青】
const ULTIMATE_C4 = "BS24-058" // 赤・アルティメット・コスト4
const COST9_SP = "CB08-031" // 紫・コスト9・スピリット
const POISON_SHOOT = "BS01-129" // 紫マジック（相手のスピリット1体のコア1個をリザーブへ）

function createGame() {
    const s = rawCreateGame("g2103", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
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
        o.includes("戻さない") ||
        o.includes("指定しない"),
    )
    if (noOpt !== undefined) {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice", option: noOpt })
        assert(err === null, `辞退が通ること: ${err}`)
    } else {
        const err = handleAction(state, ch!.pid, { type: "resolveChoice" })
        assert(err === null, `スキップが通ること: ${err}`)
    }
}

function passAllFlash(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.isFlashTiming && guard < 10) {
        const err = handleAction(state, state.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュパスが通ること: ${err}`)
        guard++
    }
}

function yieldFlashTo(state: ReturnType<typeof createGame>, targetPid: "p1" | "p2") {
    let guard = 0
    while (state.isFlashTiming && state.priorityPlayer !== targetPid && guard < 10) {
        const err = handleAction(state, state.priorityPlayer, { type: "pass" })
        assert(err === null, `フラッシュ優先権渡しが通ること: ${err}`)
        guard++
    }
}

function placeCellMedals(state: ReturnType<typeof createGame>, pid: "p1" | "p2", count: number) {
    for (let i = 0; i < count; i++) {
        state.players[pid].field.magics.push(inst(CELL_MEDAL, 0))
    }
}

// =========================================================================
// 1. CB08-017 スネークオルフェノク（FCB08-3：召喚＋チェンジで赤と紫を1つずつ追加）
// =========================================================================
{
    const s = createGame()
    s.players.p1.hand = [SNAKE_ORPHNOCH, FAIZ_BLASTER, VANILLA]
    s.players.p1.reserve = 10
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "CB08-017 召喚")
    resolveAll(s)
    // e1: 召喚時1ドロー（手札1枚消費＋1ドローで枚数同じ）
    assert(s.players.p1.hand.length === handBefore, "CB08-017 e1: 召喚時に1枚ドローしたこと")

    // e2（FCB08-3）: ファイズ召喚時、スネークオルフェノク（紫1）に赤1・紫1追加 → 軽減[赤,赤,紫]のうち赤1紫1で2軽減（コスト8→6）
    const faizCard = getCard(FAIZ_BLASTER)!
    const summonCostWithSnake = effectiveCost(s, "p1", faizCard)
    assert(summonCostWithSnake === 6, `CB08-017 e2: ファイズ召喚コストが2軽減で6になること（実際:${summonCostWithSnake}）`)

    // e2（FCB08-3）: ファイズの【チェンジ】使用時（コスト6[赤][赤][紫]）も赤1・紫1追加 → 2軽減で4
    const changeCostWithSnake = handAbilityEffectiveCost(s, "p1", 6, ["red", "red", "purple"], faizCard, "hand", "change")
    assert(changeCostWithSnake === 4, `CB08-017 e2: ファイズの【チェンジ】コストが2軽減で4になること（実際:${changeCostWithSnake}）`)

    // e2 非動作: 対象外スピリット召喚（コスト1軽減なし）や対象外カードの【チェンジ】（タジャドル コスト3[青]）には効かない
    const tajadorCard = getCard(TAJADOR)!
    const nonMatchChange = handAbilityEffectiveCost(s, "p1", 3, ["blue"], tajadorCard, "hand", "change")
    assert(nonMatchChange === 3, `CB08-017 e2 非動作: ファイズ以外の【チェンジ】には軽減追加しないこと（実際:${nonMatchChange}）`)
    const redCard = getCard(COST4_SP)!
    const nonMatchSummon = effectiveCost(s, "p1", redCard)
    assert(nonMatchSummon === redCard.cost, `CB08-017 e2 非動作: 対象外スピリット召喚には追加シンボルが効かないこと（実際:${nonMatchSummon}）`)
}

// =========================================================================
// 2. FCB08-5 共通検証（CB08-022/023/024/028/030/067：セルメダル有無で手札/トラッシュのコスト変更＋軽減可 Q13625）
// =========================================================================
{
    const targets: { cardId: string; orig: number; setTo: number; withOnePurple: number }[] = [
        { cardId: MEZOOL, orig: 4, setTo: 3, withOnePurple: 2 },
        { cardId: GAMEL, orig: 5, setTo: 3, withOnePurple: 2 },
        { cardId: KAZARI, orig: 5, setTo: 3, withOnePurple: 2 },
        { cardId: UVA, orig: 6, setTo: 4, withOnePurple: 3 },
        { cardId: KYORYU_GREED, orig: 8, setTo: 5, withOnePurple: 4 },
        { cardId: ANKH_GREED, orig: 8, setTo: 5, withOnePurple: 4 },
    ]
    for (const t of targets) {
        const s = createGame()
        const c = getCard(t.cardId)!
        // セルメダルなし → 元のコスト
        assert(effectiveCost(s, "p1", c) === t.orig, `${t.cardId} e1 非動作: セルメダル無しは元コスト${t.orig}`)
        assert(trashCardCostAs(s, "p1", c) === undefined, `${t.cardId} e1 非動作: セルメダル無しはトラッシュ変更なし`)

        // セルメダルあり → 手札・トラッシュとも setTo になる
        placeCellMedals(s, "p1", 1)
        assert(effectiveCost(s, "p1", c) === t.setTo, `${t.cardId} e1: セルメダル有りで手札コストが${t.setTo}になること`)
        assert(trashCardCostAs(s, "p1", c) === t.setTo, `${t.cardId} e1: セルメダル有りでトラッシュコストが${t.setTo}になること`)

        // Q13625: コスト変更後も軽減シンボルでさらに軽減できる
        s.players.p1.field.spirits.push(inst(SNAKE_ORPHNOCH, 1)) // 紫シンボル1
        assert(
            effectiveCost(s, "p1", c) === t.withOnePurple,
            `${t.cardId} e1 Q13625: 紫シンボル1つでさらに軽減され${t.withOnePurple}になること`,
        )
    }
}

// =========================================================================
// 3. CB08-022 メズール（e2 召喚時3枚オープン回収＆破棄、e3 アタック時セルメダル破棄で疲労相手破壊）
// =========================================================================
{
    // e2 発火: デッキ上3枚に「セルメダル」「冥主スピリット」「対象外」→ 2枚手札、1枚トラッシュ
    const s1 = createGame()
    s1.players.p1.deck = [VANILLA, CELL_MEDAL, KAZARI, VANILLA] // 末尾がトップ
    s1.players.p1.hand = [MEZOOL]
    s1.players.p1.reserve = 6
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "メズール召喚")
    resolveAll(s1)
    assert(s1.players.p1.hand.includes(CELL_MEDAL), "CB08-022 e2: セルメダルを手札に加えたこと")
    assert(s1.players.p1.hand.includes(KAZARI), "CB08-022 e2: 系統「冥主」スピリットを手札に加えたこと")
    assert(s1.players.p1.trashCards.includes(VANILLA), "CB08-022 e2: 残ったカードを破棄したこと")

    // e2 辞退（任意）
    const s2 = createGame()
    s2.players.p1.deck = [VANILLA, CELL_MEDAL, KAZARI, VANILLA]
    s2.players.p1.hand = [MEZOOL]
    s2.players.p1.reserve = 6
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "メズール召喚(辞退)")
    declineChoice(s2)
    assert(s2.players.p1.deck.length === 4 && s2.players.p1.trashCards.length === 0, "CB08-022 e2 非動作: 任意辞退でオープンしないこと")

    // e3 発火: Lv2アタック時 セルメダル1枚破棄→疲労相手スピリット1体破壊
    const s3 = createGame()
    const mezool = inst(MEZOOL, 3) // Lv2
    const oppRested = inst(VANILLA, 1)
    oppRested.isRested = true
    const oppRefreshed = inst(COST4_SP, 1)
    s3.players.p1.field.spirits.push(mezool)
    placeCellMedals(s3, "p1", 1)
    s3.players.p2.field.spirits.push(oppRested, oppRefreshed)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: mezool.instanceId }) === null, "メズールLv2アタック")
    resolveAll(s3)
    assert(s3.players.p1.field.magics.length === 0 && s3.players.p1.trashCards.includes(CELL_MEDAL), "CB08-022 e3: セルメダルを破棄したこと")
    assert(s3.players.p2.field.spirits.length === 1 && s3.players.p2.field.spirits[0]!.cardId === COST4_SP, "CB08-022 e3: 疲労状態の相手のみ破壊したこと")

    // e3 非動作: セルメダルなし → 破壊しない
    const s4 = createGame()
    const mezool4 = inst(MEZOOL, 3)
    const oppRested4 = inst(VANILLA, 1)
    oppRested4.isRested = true
    s4.players.p1.field.spirits.push(mezool4)
    s4.players.p2.field.spirits.push(oppRested4)
    toAttackPhase(s4)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: mezool4.instanceId }) === null, "メズールLv2アタック(メダルなし)")
    resolveAll(s4)
    assert(s4.players.p2.field.spirits.length === 1, "CB08-022 e3 非動作: セルメダルが無ければ破壊しないこと")
}

// =========================================================================
// 4. CB08-023 ガメル（e2 メズール存在でBP+10000、e3 Lv2-3アタック時BP10000につき紫シンボル+1）
// =========================================================================
{
    const s = createGame()
    const gamel = inst(GAMEL, 3) // Lv2: BP6000
    s.players.p1.field.spirits.push(gamel)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", gamel) === 6000, "CB08-023 e2 非動作: メズール無しならBP6000")

    // メズールを場に出すと BP+10000 → BP16000
    const mezool = inst(MEZOOL, 1)
    s.players.p1.field.spirits.push(mezool)
    refreshLevelAsOverrides(s)
    assert(effectiveBp(s, "p1", gamel) === 16000, "CB08-023 e2: メズールがいる間BP+10000で16000になること")

    // e3: Lv2アタック時 BP16000 → 10000につき+1 → 紫シンボル1+1=2
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: gamel.instanceId }) === null, "ガメルLv2アタック")
    resolveAll(s)
    assert(instanceSymbolCount(gamel) === 2, `CB08-023 e3: BP16000でシンボル2になること（実際:${instanceSymbolCount(gamel)}）`)
    // バトル中にライフで受けると2点減る
    passAllFlash(s)
    const lifeBefore = s.players.p2.life
    assert(handleAction(s, "p2", { type: "takeLife" }) === null, "ライフで受ける")
    resolveAll(s)
    assert(s.players.p2.life === lifeBefore - 2, "CB08-023 e3: 追加シンボル分の2点ライフが減ること")

    // e3 非動作: Lv1アタック時（BP14000でもLv2未満なので追加なし）
    const s2 = createGame()
    const gamelLv1 = inst(GAMEL, 1) // Lv1
    s2.players.p1.field.spirits.push(gamelLv1, inst(MEZOOL, 1))
    refreshLevelAsOverrides(s2)
    assert(effectiveBp(s2, "p1", gamelLv1) === 14000, "CB08-023 e2: Lv1でもメズールでBP14000")
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: gamelLv1.instanceId }) === null, "ガメルLv1アタック")
    resolveAll(s2)
    assert(instanceSymbolCount(gamelLv1) === 1, "CB08-023 e3 非動作: Lv1ではシンボル追加しないこと")
}

// =========================================================================
// 5. CB08-024 カザリ（e2 召喚時他自スピリット破壊→相手が自身を破壊、e3 Lv2-3アタック時冥主回収）
// =========================================================================
{
    // e2 発火
    const s1 = createGame()
    const ownFodder = inst(VANILLA, 1)
    const oppSp1 = inst(VANILLA, 1)
    const oppSp2 = inst(COST4_SP, 1)
    s1.players.p1.field.spirits.push(ownFodder)
    s1.players.p2.field.spirits.push(oppSp1, oppSp2)
    s1.players.p1.hand = [KAZARI]
    s1.players.p1.reserve = 6
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "カザリ召喚")
    // 任意発動 → はい → 自分のスピリット選択 → 相手(p2)が自分のスピリットを選択
    resolveAll(s1)
    assert(!s1.players.p1.field.spirits.some((sp) => sp.instanceId === ownFodder.instanceId), "CB08-024 e2: 他の自分のスピリットを破壊したこと")
    assert(s1.players.p2.field.spirits.length === 1, "CB08-024 e2: 相手のスピリット1体を相手が破壊したこと")

    // e2 非動作: 任意辞退 → 誰も破壊されない
    const s2 = createGame()
    s2.players.p1.field.spirits.push(inst(VANILLA, 1))
    s2.players.p2.field.spirits.push(inst(VANILLA, 1))
    s2.players.p1.hand = [KAZARI]
    s2.players.p1.reserve = 6
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 1 }) === null, "カザリ召喚(辞退)")
    declineChoice(s2)
    assert(s2.players.p1.field.spirits.length === 2 && s2.players.p2.field.spirits.length === 1, "CB08-024 e2 非動作: 辞退で破壊しないこと")

    // e3 発火: Lv2アタック時 トラッシュの系統「冥主」スピリット1枚回収（非冥主は回収不可）
    const s3 = createGame()
    const kazari3 = inst(KAZARI, 2) // Lv2
    s3.players.p1.field.spirits.push(kazari3)
    s3.players.p1.trashCards = [VANILLA, MEZOOL]
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: kazari3.instanceId }) === null, "カザリLv2アタック")
    resolveAll(s3)
    assert(s3.players.p1.hand.includes(MEZOOL) && s3.players.p1.trashCards.includes(VANILLA), "CB08-024 e3: 冥主スピリットのみ手札に戻したこと")
}

// =========================================================================
// 6. CB08-028 ウヴァ（e2 召喚時2ドロー、e3 Lv2-3アタック時 1+セルメダル枚数 コア除去）
// =========================================================================
{
    const s = createGame()
    s.players.p1.hand = [UVA]
    s.players.p1.reserve = 10
    const handBefore = s.players.p1.hand.length
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "ウヴァ召喚(Lv2)")
    resolveAll(s)
    // 手札1枚消費＋2ドロー → +1
    assert(s.players.p1.hand.length === handBefore + 1, "CB08-028 e2: 召喚時に2枚ドローしたこと")

    // e3: セルメダル2枚あり → 1+2=3個除去
    placeCellMedals(s, "p1", 2)
    const oppSp = inst(COST4_SP, 5)
    s.players.p2.field.spirits.push(oppSp)
    const oppResBefore = s.players.p2.reserve
    const uva = s.players.p1.field.spirits.find((sp) => sp.cardId === UVA)!
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: uva.instanceId }) === null, "ウヴァLv2アタック")
    resolveAll(s)
    assert(oppSp.cores === 2 && s.players.p2.reserve === oppResBefore + 3, `CB08-028 e3: セルメダル2枚でコア3個除去（残コア:${oppSp.cores}）`)

    // e3 非動作(0枚時): セルメダル0枚なら1個のみ除去
    const s2 = createGame()
    const uva2 = inst(UVA, 3)
    const oppSp2 = inst(COST4_SP, 5)
    s2.players.p1.field.spirits.push(uva2)
    s2.players.p2.field.spirits.push(oppSp2)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: uva2.instanceId }) === null, "ウヴァLv2アタック(メダル0)")
    resolveAll(s2)
    assert(oppSp2.cores === 4, `CB08-028 e3: セルメダル0枚なら1個のみ除去（残コア:${oppSp2.cores}）`)
}

// =========================================================================
// 7. CB08-030 恐竜グリード（e2 召喚時 2+セルメダル*2 コア除去、e3 Lv2-3アタック時メダル3枚破棄で紫シンボル3）
// =========================================================================
{
    const s = createGame()
    placeCellMedals(s, "p1", 2) // 2 + 2*2 = 6個除去
    const oppSp = inst(COST4_SP, 7)
    s.players.p2.field.spirits.push(oppSp)
    s.players.p1.hand = [KYORYU_GREED]
    s.players.p1.reserve = 10
    assert(handleAction(s, "p1", { type: "summon", handIndex: 0, cores: 3 }) === null, "恐竜グリード召喚(Lv2)")
    resolveAll(s)
    assert(oppSp.cores === 1, `CB08-030 e2: セルメダル2枚で6個除去（残コア:${oppSp.cores}）`)

    // e3 発火: メダルを3枚にしてアタック → 3枚破棄し紫シンボル3つ
    placeCellMedals(s, "p1", 1) // 合計3枚
    const kg = s.players.p1.field.spirits.find((sp) => sp.cardId === KYORYU_GREED)!
    toAttackPhase(s)
    assert(handleAction(s, "p1", { type: "attack", instanceId: kg.instanceId }) === null, "恐竜グリードLv2アタック")
    resolveAll(s)
    assert(s.players.p1.field.magics.length === 0, "CB08-030 e3: セルメダル3枚を破棄したこと")
    assert(instanceSymbolCount(kg) === 3, `CB08-030 e3: シンボルが3つになること（実際:${instanceSymbolCount(kg)}）`)

    // e3 非動作: メダル2枚以下では破棄できずシンボル1のまま
    const s2 = createGame()
    placeCellMedals(s2, "p1", 2)
    const kg2 = inst(KYORYU_GREED, 3)
    s2.players.p1.field.spirits.push(kg2)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: kg2.instanceId }) === null, "恐竜グリードLv2アタック(メダル不足)")
    resolveAll(s2)
    assert(s2.players.p1.field.magics.length === 2 && instanceSymbolCount(kg2) === 1, "CB08-030 e3 非動作: メダル不足で破棄せずシンボル1のまま")
}

// =========================================================================
// 8. CB08-064 バース・デイ（FCB08-16 トラッシュ回収＋Q13616ターン1回、e2 消滅/破壊バースト＋2モード＋ブレイヴコスト無視）
// =========================================================================
{
    // e1（FCB08-16 + Q13616）: トラッシュにバース・デイ2枚、セルメダル使用でフィールドに置くと1枚だけ手札に戻せる（ターン1回）
    const s1 = createGame()
    s1.players.p1.trashCards = [BIRTH_DAY, BIRTH_DAY]
    s1.players.p1.hand = [CELL_MEDAL, CELL_MEDAL]
    s1.players.p1.reserve = 5
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "セルメダル1枚目使用")
    resolveAll(s1)
    assert(s1.players.p1.hand.filter((id) => id === BIRTH_DAY).length === 1, "CB08-064 e1 Q13616: トラッシュに2枚あっても1枚だけ手札に戻ること")
    assert(s1.players.p1.trashCards.filter((id) => id === BIRTH_DAY).length === 1, "CB08-064 e1 Q13616: 2枚目はトラッシュに残ること")

    // 同じターンに2枚目のセルメダルを置いても、同名ターン1回のため戻せない
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "セルメダル2枚目使用")
    resolveAll(s1)
    assert(s1.players.p1.hand.filter((id) => id === BIRTH_DAY).length === 1, "CB08-064 e1 Q13616: 同一ターン2回目は戻せないこと")

    // ターンをまたげば再び戻せる
    endTurn(s1)
    endTurn(s1)
    s1.phase = "main"
    s1.players.p1.hand.push(CELL_MEDAL)
    const idx = s1.players.p1.hand.lastIndexOf(CELL_MEDAL)
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: idx, timing: "main" }) === null, "次ターンにセルメダル使用")
    resolveAll(s1)
    assert(s1.players.p1.hand.filter((id) => id === BIRTH_DAY).length === 2, "CB08-064 e1: 次ターンには2枚目も戻せること")

    // e2 モード1（消滅トリガー＋ブレイヴコスト無視＋アルティメット対象）
    const s2 = createGame()
    s2.turnPlayer = "p2"
    const p1Victim = inst(VANILLA, 1)
    s2.players.p1.field.spirits.push(p1Victim)
    s2.players.p1.burst = BIRTH_DAY
    s2.players.p1.burstSet = true
    // 相手にコスト6(オーズ)+ブレイヴ(アンク・コスト3)=合体コスト9のスピリットとコスト4アルティメットを置く
    const oppCombined = inst(TAJADOR, 2)
    const oppBrave = inst(ANKH_BRAVE, 0)
    oppCombined.braveRefs = [{ slot: "single", instanceId: oppBrave.instanceId }]
    s2.players.p2.field.combinedBraves.push(oppBrave)
    const oppUlt = inst(ULTIMATE_C4, 1)
    s2.players.p2.field.spirits.push(oppCombined)
    s2.players.p2.field.ultimates.push(oppUlt)
    s2.players.p2.hand = [POISON_SHOOT]
    s2.players.p2.reserve = 10
    // 相手がポイズンシュートでp1Victimのコア1を除去 → 相手による消滅でバースト発動
    assert(
        handleAction(s2, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: p1Victim.instanceId }) === null,
        "相手がポイズンシュートで消滅させる",
    )
    resolveAll(s2, (opts) => opts.find((o) => o.includes("発動") || o.includes("コスト6以下") || o.includes("トラッシュ") || o.includes("残さない")) ?? opts[0]!)
    assert(
        s2.players.p2.trashCards.includes(TAJADOR) &&
            s2.players.p2.trashCards.includes(ULTIMATE_C4) &&
            s2.players.p2.field.ultimates.length === 0,
        "CB08-064 e2 モード1: 消滅後バースト発動し、ブレイヴコスト無視で合体コスト9(本体6)＋アルティメットを破壊したこと",
    )
    assert(s2.players.p1.field.spirits.some((sp) => sp.cardId === BIRTH_DAY), "CB08-064 e2: 効果発揮後に無償召喚されたこと")

    // e2 モード2（セルメダル6枚破棄でコスト9以下すべて破壊）
    const s3 = createGame()
    s3.turnPlayer = "p2"
    const p1Victim3 = inst(VANILLA, 1)
    s3.players.p1.field.spirits.push(p1Victim3)
    placeCellMedals(s3, "p1", 6)
    s3.players.p1.burst = BIRTH_DAY
    s3.players.p1.burstSet = true
    s3.players.p2.field.spirits.push(inst(FAIZ_BLASTER, 1), inst(KYORYU_GREED, 1)) // コスト8, 8
    s3.players.p2.field.ultimates.push(inst(ULTIMATE_C4, 1)) // コスト4
    s3.players.p2.hand = [POISON_SHOOT]
    s3.players.p2.reserve = 5
    assert(
        handleAction(s3, "p2", { type: "castMagic", handIndex: 0, timing: "flash", targetInstanceId: p1Victim3.instanceId }) === null,
        "相手が消滅させる(モード2)",
    )
    resolveAll(s3, (opts) => opts.find((o) => o.includes("発動") || o.includes("6枚")) ?? opts[0]!)
    assert(s3.players.p1.field.magics.length === 0, "CB08-064 e2 モード2: セルメダル6枚を破棄したこと")
    assert(
        s3.players.p2.field.spirits.length === 0 && s3.players.p2.field.ultimates.length === 0,
        "CB08-064 e2 モード2: コスト9以下3体すべて破壊したこと",
    )
    assert(s3.players.p1.field.spirits.some((sp) => sp.cardId === BIRTH_DAY), "CB08-064 e2 モード2: 効果発揮後に無償召喚されたこと")
}

// =========================================================================
// 9. CB08-065 仮面ライダーオーズ タジャドル コンボ（e1 チェンジでトラッシュからアンク召喚＋入替、e2 FCB08-17 最低コスト指定アタック Q13618/Q13619＋ブロック時回復）
// =========================================================================
{
    // e1: フラッシュ【チェンジ】でトラッシュの「アンク」を召喚し、系統「仮面」コスト6以下と回復状態で入れ替える
    const s1 = createGame()
    const zio = inst(ZIO, 2) // コスト3・系統:仮面
    s1.players.p1.field.spirits.push(zio)
    s1.players.p1.trashCards = [ANKH_BRAVE]
    s1.players.p1.hand = [TAJADOR]
    s1.players.p1.reserve = 10
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: zio.instanceId }) === null, "ジオウでアタック")
    resolveAll(s1)
    yieldFlashTo(s1, "p1")
    assert(
        handleAction(s1, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB08-065-e1" }) === null,
        "CB08-065 e1 【チェンジ】使用",
    )
    resolveAll(s1, (opts) => opts.find((o) => o.includes("入れ替える") || o.includes("召喚")) ?? opts[0]!)
    assert(s1.players.p1.field.spirits.some((sp) => sp.cardId === ANKH_BRAVE), "CB08-065 e1: トラッシュのアンクを召喚したこと")
    const tajadorOnField = s1.players.p1.field.spirits.find((sp) => sp.cardId === TAJADOR)
    assert(tajadorOnField !== undefined && !tajadorOnField.isRested, "CB08-065 e1: ジオウと回復状態で入れ替わったこと")
    assert(s1.players.p1.hand.includes(ZIO), "CB08-065 e1: 元のジオウが手札に戻ったこと")

    // e2（FCB08-17 + Q13618 + Q13619）: ブロック不可(コスト2)と青耐性(コスト6)を除いて、疲労状態のコスト8(唯一の適格最小)を指定アタック＆ブロックされて回復
    const s2 = createGame()
    const tajador = inst(TAJADOR, 3) // Lv2: BP10000
    const oppCantBlock = inst(CANT_BLOCK_C2, 1) // コスト2・Lv1ブロック不可
    const oppImmune = inst(BLUE_IMMUNE_C6, 1) // コスト6・重装甲青
    const oppEligible = inst(FAIZ_BLASTER, 1) // コスト8・BP8000（疲労状態でも指定可能 Q13618）
    const oppHigher = inst(COST9_SP, 1) // コスト9（最低コストではないため候補外）
    oppEligible.isRested = true
    s2.players.p1.field.spirits.push(tajador)
    s2.players.p2.field.spirits.push(oppCantBlock, oppImmune, oppEligible, oppHigher)
    refreshLevelAsOverrides(s2)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: tajador.instanceId }) === null, "タジャドルLv2アタック")
    // 任意効果の発動確認を承認し、候補が oppEligible のみであること（Q13619）を確認
    assert(s2.pendingChoice !== null && s2.pendingChoice.kind === "option", "CB08-065 e2: 任意効果の発動確認が出ること")
    assert(handleAction(s2, "p1", { type: "resolveChoice", option: s2.pendingChoice!.options![0]! }) === null, "CB08-065 e2: 発動承認")
    assert(
        s2.pendingChoice !== null &&
            s2.pendingChoice.candidates.length === 1 &&
            s2.pendingChoice.candidates[0] === oppEligible.instanceId,
        `CB08-065 e2 Q13619: ブロック不可と耐性持ちを除き疲労コスト8のみが候補であること（候補:${s2.pendingChoice?.candidates.join(",")}）`,
    )
    resolveAll(s2)
    assert(
        s2.battle?.directed === true &&
            s2.battle?.blockedByDirectedTarget === true &&
            s2.battle?.blockerInstanceId === oppEligible.instanceId,
        `CB08-065 e2 Q13618/Q13619: 疲労コスト8を指定し、指定先が強制ブロックしたこと（blocker:${s2.battle?.blockerInstanceId}）`,
    )
    assert(!tajador.isRested, "CB08-065 e2: 指定アタックでブロックされたため回復したこと")

    // e2 非動作: 任意辞退なら指定アタックせずブロックされても回復しない
    const s3 = createGame()
    const tajador3 = inst(TAJADOR, 3)
    const opp3 = inst(COST4_SP, 1)
    s3.players.p1.field.spirits.push(tajador3)
    s3.players.p2.field.spirits.push(opp3)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: tajador3.instanceId }) === null, "タジャドルLv2アタック(指定辞退)")
    declineChoice(s3)
    assert(s3.battle?.directedTargetInstanceId === undefined, "CB08-065 e2 非動作: 辞退で指定なし")
    passAllFlash(s3)
    assert(handleAction(s3, "p2", { type: "block", instanceId: opp3.instanceId }) === null, "通常ブロック")
    resolveAll(s3)
    assert(tajador3.isRested, "CB08-065 e2 非動作: 指定しなかったためブロックされても回復しないこと")
}

// =========================================================================
// 10. CB08-067 アンク グリード態（e2 召喚時コスト合計8まで破壊→2ドロー、e3 Lv2-3アタック時非SC1個ライフへ→ライフ4以上で2コア除去）
// =========================================================================
{
    // e2 発火: コスト4スピリット＋コスト4アルティメット＝合計8破壊 → 2ドロー
    const s1 = createGame()
    s1.players.p2.field.spirits.push(inst(COST4_SP, 1))
    s1.players.p2.field.ultimates.push(inst(ULTIMATE_C4, 1))
    s1.players.p1.hand = [ANKH_GREED]
    s1.players.p1.reserve = 10
    const handBefore = s1.players.p1.hand.length
    assert(handleAction(s1, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "アンク グリード態召喚(Lv2)")
    resolveAll(s1)
    assert(
        s1.players.p2.field.spirits.length === 0 && s1.players.p2.field.ultimates.length === 0,
        "CB08-067 e2: コスト合計8まで2体破壊したこと",
    )
    assert(s1.players.p1.hand.length === handBefore + 1, "CB08-067 e2: 破壊できたので2ドローしたこと")

    // e2 非動作: 破壊0体 → ドローしない
    const s2 = createGame()
    s2.players.p1.hand = [ANKH_GREED]
    s2.players.p1.reserve = 10
    const handBefore2 = s2.players.p1.hand.length
    assert(handleAction(s2, "p1", { type: "summon", handIndex: 0, cores: 2 }) === null, "アンク グリード態召喚(相手空)")
    resolveAll(s2)
    assert(s2.players.p1.hand.length === handBefore2 - 1, "CB08-067 e2 非動作: 破壊できなければドローしないこと")

    // e3 発火: リザーブに通常コア＋SCがある状態でライフ3→4になり、相手アルティメットから2コア除去
    const s3 = createGame()
    enableSoulCore(s3)
    const ag3 = inst(ANKH_GREED, 2) // Lv2
    const oppUlt3 = inst(ULTIMATE_C4, 3)
    s3.players.p1.field.spirits.push(ag3)
    s3.players.p1.life = 3
    s3.players.p1.reserve = 2
    s3.players.p1.soulCore = { zone: "reserve" }
    s3.players.p2.field.ultimates.push(oppUlt3)
    toAttackPhase(s3)
    assert(handleAction(s3, "p1", { type: "attack", instanceId: ag3.instanceId }) === null, "アンク グリード態Lv2アタック")
    resolveAll(s3)
    assert(s3.players.p1.life === 4 && s3.players.p1.soulCore?.zone === "reserve", "CB08-067 e3: ソウルコア以外の1個をライフに置いたこと")
    assert(oppUlt3.cores === 1, `CB08-067 e3: ライフ4以上で相手アルティメットのコア2個を除去したこと（残コア:${oppUlt3.cores}）`)

    // e3 非動作: リザーブにソウルコアのみ（1個）→ ライフに置けず、ライフ3のままなので2コア除去も不発
    const s4 = createGame()
    enableSoulCore(s4)
    const ag4 = inst(ANKH_GREED, 2)
    const oppUlt4 = inst(ULTIMATE_C4, 3)
    s4.players.p1.field.spirits.push(ag4)
    s4.players.p1.life = 3
    s4.players.p1.reserve = 1
    s4.players.p1.soulCore = { zone: "reserve" }
    s4.players.p2.field.ultimates.push(oppUlt4)
    toAttackPhase(s4)
    assert(handleAction(s4, "p1", { type: "attack", instanceId: ag4.instanceId }) === null, "アンク グリード態Lv2アタック(SCのみ)")
    resolveAll(s4)
    assert(s4.players.p1.life === 3 && s4.players.p1.soulCore?.zone === "reserve", "CB08-067 e3 非動作: ソウルコアはライフに置けないこと")
    assert(oppUlt4.cores === 3, "CB08-067 e3 非動作: ライフ3以下なのでコア除去しないこと")
}

// =========================================================================
// 11. CB08-077 セルメダル（e1 何枚でも投入可、e2 メイン設置＋冥主/オーズ/バース1コアトラッシュで1ドロー、e3 フラッシュ設置＋BP+2000、Q26292/Q26293）
// =========================================================================
{
    // e1: deckRule anyCopies 確認
    const cellCard = getCard(CELL_MEDAL)!
    assert(deckCopyLimit(cellCard) === Infinity, "CB08-077 e1: デッキに何枚でも入れられる")

    // e2 発火: メイン使用→フィールドに置かれ、バースのコア1個をトラッシュへ置いて1ドロー
    const s1 = createGame()
    const birthSp = inst(BIRTH, 2)
    s1.players.p1.field.spirits.push(birthSp)
    s1.players.p1.hand = [CELL_MEDAL, CELL_MEDAL]
    s1.players.p1.reserve = 4
    const handBefore = s1.players.p1.hand.length
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "セルメダル メイン使用")
    resolveAll(s1)
    assert(s1.players.p1.field.magics.length === 1 && s1.players.p1.field.magics[0]!.cardId === CELL_MEDAL, "CB08-077 e2: フィールドに置かれたこと")
    assert(birthSp.cores === 1 && s1.players.p1.hand.length === handBefore, "CB08-077 e2: バースのコア1個をトラッシュに置き1ドローしたこと")

    // Q26292: 2枚目もフィールドに何枚でも置ける（フラッシュ使用でBP+2000も検証）
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: birthSp.instanceId }) === null, "バースアタック")
    yieldFlashTo(s1, "p1")
    const bpBefore = effectiveBp(s1, "p1", birthSp)
    const idxFlash = s1.players.p1.hand.indexOf(CELL_MEDAL)
    assert(handleAction(s1, "p1", { type: "castMagic", handIndex: idxFlash, timing: "flash" }) === null, "セルメダル フラッシュ使用")
    resolveAll(s1)
    assert(s1.players.p1.field.magics.length === 2, "CB08-077 e3 Q26292: 2枚目もフィールドに置けること")
    assert(effectiveBp(s1, "p1", birthSp) === bpBefore + 2000, "CB08-077 e3: フラッシュでスピリット1体をBP+2000したこと")

    // e2 非動作: 対象外スピリットしかいない場合はフィールドに置かれるがドローしない
    const s2 = createGame()
    const vanillaSp = inst(VANILLA, 2)
    s2.players.p1.field.spirits.push(vanillaSp)
    s2.players.p1.hand = [CELL_MEDAL]
    s2.players.p1.reserve = 4
    assert(handleAction(s2, "p1", { type: "castMagic", handIndex: 0, timing: "main" }) === null, "セルメダル メイン使用(対象外のみ)")
    resolveAll(s2)
    assert(s2.players.p1.field.magics.length === 1, "CB08-077 e2: 対象外のみでもフィールドには置かれること")
    assert(vanillaSp.cores === 2 && s2.players.p1.hand.length === 0, "CB08-077 e2 非動作: 対象外からは支払えずドローしないこと")
}

// =========================================================================
// 12. CB08-075 ライドベンダー #1（フラッシュ セルメダル1枚破棄で相手のバースト1つの内容を見る Q23796）
// =========================================================================
{
    const s1 = createGame()
    const rv = inst(RIDEVENDOR, 1) // Lv1
    s1.players.p1.field.nexuses.push(rv)
    placeCellMedals(s1, "p1", 1)
    s1.players.p2.burst = BIRTH_DAY
    s1.players.p2.burstSet = true
    const atk = inst(VANILLA, 1)
    s1.players.p1.field.spirits.push(atk)
    toAttackPhase(s1)
    assert(handleAction(s1, "p1", { type: "attack", instanceId: atk.instanceId }) === null, "アタック")
    yieldFlashTo(s1, "p1")
    assert(
        handleAction(s1, "p1", { type: "activateAbility", instanceId: rv.instanceId, effectId: "CB08-075-e1" }) === null,
        "CB08-075 e1 起動",
    )
    resolveAll(s1)
    assert(s1.players.p1.field.magics.length === 0, "CB08-075 e1: セルメダル1枚を破棄したこと")
    assert(s1.players.p1.peekedOpponentBurstCardId === BIRTH_DAY, "CB08-075 e1: 相手のバースト内容を確認できたこと")
    assert(s1.players.p2.burstSet && s1.players.p2.burst === BIRTH_DAY, "CB08-075 e1 Q23796: バーストは裏向きセットのまま残ること")

    // 非動作: 相手のバーストが無いときは起動できない
    const s2 = createGame()
    const rv2 = inst(RIDEVENDOR, 1)
    s2.players.p1.field.nexuses.push(rv2)
    placeCellMedals(s2, "p1", 1)
    const atk2 = inst(VANILLA, 1)
    s2.players.p1.field.spirits.push(atk2)
    toAttackPhase(s2)
    assert(handleAction(s2, "p1", { type: "attack", instanceId: atk2.instanceId }) === null, "アタック2")
    yieldFlashTo(s2, "p1")
    const err = handleAction(s2, "p1", { type: "activateAbility", instanceId: rv2.instanceId, effectId: "CB08-075-e1" })
    assert(err !== null && s2.players.p1.field.magics.length === 1, "CB08-075 e1 非動作: 相手のバーストが無ければ起動できずメダルも消費しないこと")
}

console.log("part2103 OK")
