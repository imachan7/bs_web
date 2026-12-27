// smoke パート2082（CB05 u04・BSC33 u05：CB05-054・CB05-056・CB05-X01・BSC33-CP02）
import {
    assert,
    createGame as rawCreateGame,
    createInstance as rawCreateInstance,
    getCard,
    handleAction,
    refreshLevelAsOverrides,
    runTurnStart as rawRunTurnStart,
} from "./helpers"
import { toAttackPhase } from "../../server/src/logic/PhaseManager"
import { canBlock } from "../../shared/block"
import { handUsageOptions } from "../../shared/rules/handUsage"
import { effectiveCost } from "../../shared/cost"

const ARMAGEMON = "CB05-054" // アーマゲモン
const D3 = "CB05-056" // D-3
const BWG = "CB05-X01" // ブラックウォーグレイモン
const LILY = "BSC33-CP02" // プロデューサーリリ

const DIABOROMON = "CB02-060" // ディアボロモン（コスト10）
const HAWKMON = "CB05-001" // ホークモン（成長期・Lv2【進化】赤成熟期）
const HORUSMON = "CB05-005" // ホルスモン（【アーマー進化：成長期】）
const GREYMON = "CB02-003" // グレイモン（赤・成熟期）
const VANILLA = "BS01-002" // ロクケラトプス（コスト1・BP1000）
const HIGH_SP = "BS01-X01" // 龍皇ジークフリード（コスト6・BP4000/6000/9000）
const NO_FREE_SP = "BS44-005" // 相手スピリット（noFreeSummonByEffect）
const NO_SUMMON_TRIG_SP = "CB02-049" // 相手スピリット（noSummonTriggerByCost）
const SURCHARGE_SP = "BS46-020" // ゴッドシーカー 司書ドール†レナ†（緑/白/青の効果召喚に+3コスト）
const ZERO_COUNTER = "BS44-085" // シャーマニックドロー（【ゼロカウンター】）
const UTAHIME_ONSTAGE = "BSC33-010" // ［学園制服］オージェリア・ディーン（詩姫・【オンステージ】）
const UTAHIME_COSTUME = "BSC33-011" // ［要塞王子？］オージェリア・ディーン（詩姫・衣装）
const UTAHIME_LOW = "BSC33-041" // ［冬の装い］ペンタンコートのラクェル（詩姫・黄コスト3軽減2）

function createGame() {
    return rawCreateGame("g2082", { p1: "P1", p2: "P2" }, { p1: { [VANILLA]: 30 }, p2: { [VANILLA]: 30 } })
}

function createInstance(cardId: string, cores: number) {
    return rawCreateInstance(cardId, 1, cores)
}

function runTurnStart(state: ReturnType<typeof createGame>, pid: "p1" | "p2") {
    state.turnPlayer = pid
    rawRunTurnStart(state)
}

function enterBattleFlash(state: ReturnType<typeof createGame>, attackerPid: "p1" | "p2", attackerId: string) {
    state.turnPlayer = attackerPid
    toAttackPhase(state)
    const err = handleAction(state, attackerPid, { type: "attack", instanceId: attackerId })
    assert(err === null, `アタック宣言が通ること: ${err}`)
}

function resolveAllChoices(state: ReturnType<typeof createGame>) {
    let guard = 0
    while (state.pendingChoice !== null && guard < 20) {
        const ch = state.pendingChoice
        if (ch.kind === "target") {
            const pickId = ch.candidates[0]!
            const err = handleAction(state, ch.pid, { type: "resolveChoice", instanceId: pickId })
            assert(err === null, `対象選択が通ること: ${err}`)
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            const err = handleAction(state, ch.pid, { type: "resolveChoice", option: ch.options[0]! })
            assert(err === null, `オプション選択が通ること: ${err}`)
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

function hasUsableHandAbility(state: ReturnType<typeof createGame>, pid: "p1" | "p2", handIndex: number, effectId: string) {
    return handUsageOptions(state, pid, handIndex).some((o) => o.kind === "handAbility" && o.effectId === effectId && o.usable)
}

function hasUsableFlashSummon(state: ReturnType<typeof createGame>, pid: "p1" | "p2", handIndex: number) {
    return handUsageOptions(state, pid, handIndex).some((o) => o.kind === "summon" && o.usable)
}

// =========================================================================
// シーン1：CB05-054 アーマゲモン #1（トラッシュ戻しコスト-3召喚・拒否と対話minCount）
// =========================================================================
{
    // 1a: メインステップ・トラッシュ0枚・コア不足では使えない
    const state = createGame()
    runTurnStart(state, "p1")
    state.players.p1.hand = [ARMAGEMON]
    state.players.p1.trashCards = [DIABOROMON, DIABOROMON, DIABOROMON, DIABOROMON]
    state.players.p1.reserve = 10

    assert(!hasUsableHandAbility(state, "p1", 0, "CB05-054-e1"), "メインステップではアーマゲモン#1が使えない")

    const atk = createInstance(VANILLA, 1)
    state.players.p1.field.spirits.push(atk)
    enterBattleFlash(state, "p1", atk.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")
    state.players.p1.trashCards = []
    assert(!hasUsableHandAbility(state, "p1", 0, "CB05-054-e1"), "トラッシュ0枚では使えない")
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-054-e1" }) !== null, "トラッシュ0枚で拒否")

    // トラッシュに1枚（-3→コスト9）だが合計コア8（維持1込み10個に足りない）→ 使えない
    state.players.p1.trashCards = [DIABOROMON]
    state.players.p1.reserve = 7 // atk 1 + reserve 7 = 8 < 10
    assert(!hasUsableHandAbility(state, "p1", 0, "CB05-054-e1"), "最大戻しでもコア不足なら使えない")
}

{
    // 1b: 対話モードで minCount 強制（リザーブ0・atk1コア・ディアボロモン4枚 → 4枚戻すまで途中終了不可）
    const state = createGame()
    state.interactiveTargets = true
    runTurnStart(state, "p1")
    const atk = createInstance(VANILLA, 1)
    state.players.p1.field.spirits.push(atk)
    state.players.p1.hand = [ARMAGEMON]
    state.players.p1.trashCards = [DIABOROMON, DIABOROMON, DIABOROMON, DIABOROMON]
    state.players.p1.reserve = 0
    enterBattleFlash(state, "p1", atk.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")

    assert(hasUsableHandAbility(state, "p1", 0, "CB05-054-e1"), "4枚戻せば召喚できるためアーマゲモン#1が使える")

    const err = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-054-e1" })
    assert(err === null, `アーマゲモン#1発動が通ること: ${err}`)

    // 1〜4枚目を選ぶ間はすべて optional === false
    for (let i = 0; i < 4; i++) {
        assert(state.pendingChoice?.kind === "card", `${i + 1}枚目のカード選択が出ること`)
        assert(state.pendingChoice?.optional === false, `${i + 1}枚目はまだ途中終了不可であること`)
        const idx = state.pendingChoice!.cardIndices![0]!
        const pickErr = handleAction(state, "p1", { type: "resolveChoice", cardIndex: idx })
        assert(pickErr === null, `${i + 1}枚目の選択が通ること: ${pickErr}`)
    }
    resolveAllChoices(state)

    assert(state.players.p1.field.spirits.some((s) => s.cardId === ARMAGEMON), "4枚戻してコスト0でアーマゲモンが召喚される")
    assert(state.players.p1.trashCards.filter((c) => c === DIABOROMON).length === 0, "ディアボロモン4枚がトラッシュから手札へ戻っている")
    assert(state.players.p1.hand.filter((c) => c === DIABOROMON).length === 4, "手札にディアボロモンが4枚戻っている")
}

{
    // 1c: 途中確定（ディアボロモン4枚・合計コア7 → 2枚戻せばコスト6+維持1=7で足りるので2枚選択後に optional=true）
    const state = createGame()
    state.interactiveTargets = true
    runTurnStart(state, "p1")
    const atk = createInstance(VANILLA, 1)
    state.players.p1.field.spirits.push(atk)
    state.players.p1.hand = [ARMAGEMON]
    state.players.p1.trashCards = [DIABOROMON, DIABOROMON, DIABOROMON, DIABOROMON]
    state.players.p1.reserve = 6 // atk 1 + reserve 6 = 7 → 2枚戻し(-6→コスト6)+維持1=7
    enterBattleFlash(state, "p1", atk.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")

    const err = handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-054-e1" })
    assert(err === null, `アーマゲモン#1発動が通ること: ${err}`)

    assert(state.pendingChoice?.kind === "card" && state.pendingChoice.optional === false, "1枚目はまだ途中終了不可")
    assert(handleAction(state, "p1", { type: "resolveChoice", cardIndex: state.pendingChoice!.cardIndices![0]! }) === null, "1枚目選択")
    assert(state.pendingChoice?.kind === "card" && state.pendingChoice.optional === false, "2枚目もまだ途中終了不可")
    assert(handleAction(state, "p1", { type: "resolveChoice", cardIndex: state.pendingChoice!.cardIndices![0]! }) === null, "2枚目選択")
    assert(state.pendingChoice?.kind === "card" && state.pendingChoice.optional === true, "2枚戻した後は途中終了可能")
    assert(handleAction(state, "p1", { type: "resolveChoice" }) === null, "2枚で途中確定できる")
    resolveAllChoices(state)

    assert(state.players.p1.field.spirits.some((s) => s.cardId === ARMAGEMON), "2枚戻しコスト6でアーマゲモンが召喚される")
    assert(state.players.p1.hand.filter((c) => c === DIABOROMON).length === 2, "手札に戻ったのは2枚だけ")
}

// =========================================================================
// シーン2：CB05-054 アーマゲモン #2（召喚/アタック時シンボル2以上破壊）＆ #3（ブロック時破壊要求 Q13232）
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p1")
    const arma = createInstance(ARMAGEMON, 3) // Lv2
    const oppSingle = createInstance(VANILLA, 1) // シンボル1
    const oppDouble = createInstance("BS09-X35", 1) // 超神星龍ジークヴルム・ノヴァ（ダブルシンボル）
    state.players.p1.field.spirits.push(arma)
    state.players.p2.field.spirits.push(oppSingle, oppDouble)

    enterBattleFlash(state, "p1", arma.instanceId)
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppDouble.instanceId), "シンボル2つの相手スピリットが破壊される")
    assert(state.players.p2.field.spirits.some((s) => s.instanceId === oppSingle.instanceId), "シンボル1つの相手スピリットは破壊されない")

    // フラッシュ通過→ブロック宣言のタイミングへ
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(state, "p1", { type: "pass" }) === null, "p1パス")

    // #3 Q13232: 相手の場に1体だけ（oppSingle のみ）では自分自身を破壊できないためブロック不可
    assert(handleAction(state, "p2", { type: "block", instanceId: oppSingle.instanceId }) !== null, "Q13232: 相手スピリットが1体だけではブロック不可")

    // もう1体増やすとブロック可能になり、ブロック時に別の1体が破壊される
    const oppSac = createInstance(VANILLA, 1)
    state.players.p2.field.spirits.push(oppSac)
    assert(canBlock(state, "p2", oppSingle, "p1", arma) === null, "相手スピリットが2体いればブロック可能")

    assert(handleAction(state, "p2", { type: "block", instanceId: oppSingle.instanceId }) === null, "ブロック宣言が通る")
    assert(!state.players.p2.field.spirits.some((s) => s.instanceId === oppSac.instanceId), "ブロックの対価で別の相手スピリットが破壊される")
}

{
    // #3 拒否ケース: アーマゲモン Lv1 のとき／コスト9以下の味方がアタックしたときは要求なし
    const state = createGame()
    runTurnStart(state, "p1")
    const armaLv1 = createInstance(ARMAGEMON, 1) // Lv1
    const oppOnly = createInstance(VANILLA, 1)
    state.players.p1.field.spirits.push(armaLv1)
    state.players.p2.field.spirits.push(oppOnly)

    enterBattleFlash(state, "p1", armaLv1.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(state, "p1", { type: "pass" }) === null, "p1パス")
    assert(canBlock(state, "p2", oppOnly, "p1", armaLv1) === null, "アーマゲモンLv1ではブロック時破壊要求なし")

    const state2 = createGame()
    runTurnStart(state2, "p1")
    const armaLv2 = createInstance(ARMAGEMON, 3)
    const smallAtk2 = createInstance(VANILLA, 1)
    const oppOnly2 = createInstance(VANILLA, 1)
    state2.players.p1.field.spirits.push(armaLv2, smallAtk2)
    state2.players.p2.field.spirits.push(oppOnly2)
    enterBattleFlash(state2, "p1", smallAtk2.instanceId)
    assert(handleAction(state2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(state2, "p1", { type: "pass" }) === null, "p1パス")
    assert(canBlock(state2, "p2", oppOnly2, "p1", smallAtk2) === null, "コスト10未満のアタックにはブロック時破壊要求なし")
}

// =========================================================================
// シーン3：CB05-X01 ブラックウォーグレイモン（#1 BP8000以上フラッシュ召喚・#2 12000以下破壊・#3 指定アタック＋最高BP回復 Q13241）
// =========================================================================
{
    const state = createGame()
    runTurnStart(state, "p2")
    const weakOpp = createInstance(VANILLA, 1) // BP1000
    state.players.p2.field.spirits.push(weakOpp)
    state.players.p1.hand = [BWG]
    state.players.p1.reserve = 5
    enterBattleFlash(state, "p2", weakOpp.instanceId)

    assert(!hasUsableFlashSummon(state, "p1", 0), "相手アタッカーBP8000未満ではフラッシュ召喚不可")

    const state2 = createGame()
    runTurnStart(state2, "p2")
    const strongOpp = createInstance(HIGH_SP, 5) // Lv3 BP9000
    const hugeOpp = createInstance(ARMAGEMON, 1) // Lv1 BP13000（破壊対象外）
    state2.players.p2.field.spirits.push(strongOpp, hugeOpp)
    state2.players.p1.hand = [BWG]
    state2.players.p1.reserve = 2 // 1コスト + 維持1 = 2
    enterBattleFlash(state2, "p2", strongOpp.instanceId)

    assert(hasUsableFlashSummon(state2, "p1", 0), "相手アタッカーBP8000以上でフラッシュ召喚可能")
    assert(
        handleAction(state2, "p1", {
            type: "summon",
            mode: { kind: "flashSummon", effectId: "CB05-X01-e1" },
            handIndex: 0,
            cores: 1,
        }) === null,
        "1コストでフラッシュ召喚できる",
    )
    assert(state2.players.p1.field.spirits.some((s) => s.cardId === BWG), "ブラックウォーグレイモンが召喚されている")
    assert(!state2.players.p2.field.spirits.some((s) => s.instanceId === strongOpp.instanceId), "召喚時効果でBP9000が破壊される")
    assert(state2.players.p2.field.spirits.some((s) => s.instanceId === hugeOpp.instanceId), "BP13000は召喚時効果の対象外で残る")
}

{
    // 3b: #3 指定アタック＋最高BPブロックで回復（同率最高BPでも回復 Q13241・最高BP未満では回復しない）
    const state = createGame()
    runTurnStart(state, "p1")
    const bwg = createInstance(BWG, 2) // Lv2 BP10000
    const oppTie1 = createInstance(HIGH_SP, 5) // Lv3 BP9000
    const oppTie2 = createInstance(HIGH_SP, 5) // Lv3 BP9000（同率最高BP）
    const oppLow = createInstance(VANILLA, 1) // BP1000
    state.players.p1.field.spirits.push(bwg)
    state.players.p2.field.spirits.push(oppTie1, oppTie2, oppLow)
    toAttackPhase(state)

    const err = handleAction(state, "p1", {
        type: "attack",
        instanceId: bwg.instanceId,
        targetSpiritInstanceId: oppTie1.instanceId,
    })
    assert(err === null, `指定アタックが通ること: ${err}`)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(state, "p1", { type: "pass" }) === null, "p1パス")
    if (state.battle && !state.battle.blockerInstanceId) {
        assert(handleAction(state, "p2", { type: "block", instanceId: oppTie1.instanceId }) === null, "指定先でブロック")
    }
    assert(!bwg.isRested, "Q13241: 同率最高BPの相手スピリットを指定アタックしてブロックされたら回復する")

    const state2 = createGame()
    runTurnStart(state2, "p1")
    const bwg2 = createInstance(BWG, 2)
    const oppHigh2 = createInstance(HIGH_SP, 5) // BP9000
    const oppLow2 = createInstance(VANILLA, 1) // BP1000
    state2.players.p1.field.spirits.push(bwg2)
    state2.players.p2.field.spirits.push(oppHigh2, oppLow2)
    toAttackPhase(state2)
    assert(handleAction(state2, "p1", {
        type: "attack",
        instanceId: bwg2.instanceId,
        targetSpiritInstanceId: oppLow2.instanceId,
    }) === null, "低BPへの指定アタックが通ること")
    assert(handleAction(state2, "p2", { type: "pass" }) === null, "p2パス")
    assert(handleAction(state2, "p1", { type: "pass" }) === null, "p1パス")
    if (state2.battle && !state2.battle.blockerInstanceId) {
        assert(handleAction(state2, "p2", { type: "block", instanceId: oppLow2.instanceId }) === null, "低BPでブロック")
    }
    assert(bwg2.isRested, "最高BPでないスピリットにブロックされても回復しない")
}

// =========================================================================
// シーン4：CB05-056 D-3 #1（オープン時手札回収 Q23757）＆ #2（進化時の相手スピリット抑止＋手札使用不可 Q23758–Q23760）
// =========================================================================
{
    // 4a: Q23757 実カードの召喚時オープン効果（BS46-020）でデッキからオープンされた D-3 を任意で手札に加えられる
    const state = createGame()
    state.interactiveTargets = true
    runTurnStart(state, "p1")
    state.players.p1.hand = [SURCHARGE_SP] // BS46-020: 召喚時デッキ上から3枚オープン
    state.players.p1.reserve = 5
    state.players.p1.deck.unshift(D3)
    const sumErr = handleAction(state, "p1", { type: "summon", handIndex: 0, cores: 1 })
    assert(sumErr === null, `BS46-020召喚が通ること: ${sumErr}`)
    // 任意召喚時効果「発揮する」→ D-3「手札に加える」
    let sawD3Prompt = false
    let guard = 0
    while (state.pendingChoice !== null && guard < 15) {
        const ch = state.pendingChoice
        if (ch.prompt.includes("D-3")) sawD3Prompt = true
        if (ch.orderPick) {
            assert(handleAction(state, ch.pid, { type: "resolveChoice", order: [...ch.orderPick.keys] }) === null, "順番選択")
        } else if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            assert(handleAction(state, ch.pid, { type: "resolveChoice", option: ch.options[0]! }) === null, "選択")
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            assert(handleAction(state, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices[0]! }) === null, "カード選択")
        } else {
            break
        }
        guard++
    }
    assert(sawD3Prompt, "オープンされたD-3を手札に加える確認が出ること")
    assert(state.players.p1.hand.includes(D3), "Q23757: オープンされたD-3が手札に加わる")
}

{
    // 4b: Q23758・Q23760 D-3 ありで【進化】→ noFreeSummonByEffect を貫通、ゼロカウンター割り込み不可
    const stateNoD3 = createGame()
    runTurnStart(stateNoD3, "p1")
    const hawk0 = createInstance(HAWKMON, 3) // Lv2（コア3）
    stateNoD3.players.p1.field.spirits.push(hawk0)
    stateNoD3.players.p1.hand = [GREYMON]
    stateNoD3.players.p2.field.spirits.push(createInstance(NO_FREE_SP, 1))
    toAttackPhase(stateNoD3)
    assert(!stateNoD3.players.p1.field.spirits.some((s) => s.cardId === GREYMON), "D-3なしではnoFreeSummonByEffectで進化召喚できない")

    const state = createGame()
    state.interactiveTargets = true
    runTurnStart(state, "p1")
    const d3 = createInstance(D3, 1) // Lv1
    const hawk = createInstance(HAWKMON, 3) // Lv2（コア3）
    state.players.p1.field.nexuses.push(d3)
    state.players.p1.field.spirits.push(hawk)
    state.players.p1.hand = [GREYMON]
    state.players.p1.reserve = 2
    state.players.p2.field.spirits.push(createInstance(NO_FREE_SP, 1), createInstance(NO_SUMMON_TRIG_SP, 1))
    state.players.p2.hand = [ZERO_COUNTER]
    state.players.p2.reserve = 5

    toAttackPhase(state)
    let sawZeroCounter = false
    let guard = 0
    while (state.pendingChoice !== null && guard < 20) {
        const ch = state.pendingChoice
        if (ch.pid === "p2") sawZeroCounter = true
        if (ch.kind === "option" && ch.options && ch.options.length > 0) {
            assert(handleAction(state, ch.pid, { type: "resolveChoice", option: ch.options[0]! }) === null, "選択")
        } else if (ch.kind === "card" && ch.cardIndices && ch.cardIndices.length > 0) {
            const cErr = handleAction(state, ch.pid, { type: "resolveChoice", cardIndex: ch.cardIndices[0]! })
            assert(cErr === null, `カード選択: ${cErr}`)
            if (cErr !== null) break
        } else if (ch.kind === "target" && ch.candidates.length > 0) {
            assert(handleAction(state, ch.pid, { type: "resolveChoice", instanceId: ch.candidates[0]! }) === null, "対象選択")
        } else {
            break
        }
        guard++
    }
    assert(state.players.p1.field.spirits.some((s) => s.cardId === GREYMON), "Q23758: D-3ありなら相手のnoFreeSummonByEffectを抑止して【進化】召喚できる")
    assert(!sawZeroCounter, "Q23760: D-3ありなら【進化】解決中に相手は手札の【ゼロカウンター】を使えない")
    assert((state.effectHandBans ?? []).length === 0, "効果解決後には手札使用不可フラグが解除されている")
}

// =========================================================================
// シーン5：CB05-056 D-3 #3（Lv2 自分アタックステップ 【アーマー進化】手札戻し代替 Q23761）
// =========================================================================
{
    // 5a: 成長期スピリット0体＋Lv2 D-3 回復状態 → D-3 疲労で【アーマー進化】できる（Q23761）
    const state = createGame()
    runTurnStart(state, "p1")
    const d3 = createInstance(D3, 2) // Lv2
    const atk = createInstance(HIGH_SP, 1) // 成長期ではない
    state.players.p1.field.nexuses.push(d3)
    state.players.p1.field.spirits.push(atk)
    state.players.p1.hand = [HORUSMON]
    state.players.p1.reserve = 2 // 1コスト + 維持1 = 2
    enterBattleFlash(state, "p1", atk.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")

    assert(hasUsableHandAbility(state, "p1", 0, "CB05-005-e1"), "Q23761: 成長期0体でもLv2 D-3があればアーマー進化できる")
    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-005-e1" }) === null, "D-3疲労代替でホルスモン召喚")
    assert(d3.isRested, "D-3が疲労している")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === HORUSMON), "ホルスモンが召喚されている")

    // 5b: 拒否ケース（D-3 が Lv1 / 疲労済みでは使えない）
    const stateNg = createGame()
    runTurnStart(stateNg, "p1")
    const d3Lv1 = createInstance(D3, 1) // Lv1
    const atk2 = createInstance(HIGH_SP, 1)
    stateNg.players.p1.field.nexuses.push(d3Lv1)
    stateNg.players.p1.field.spirits.push(atk2)
    stateNg.players.p1.hand = [HORUSMON]
    stateNg.players.p1.reserve = 3
    enterBattleFlash(stateNg, "p1", atk2.instanceId)
    assert(handleAction(stateNg, "p2", { type: "pass" }) === null, "p2パス")
    assert(!hasUsableHandAbility(stateNg, "p1", 0, "CB05-005-e1"), "Lv1 D-3では代替不可")

    d3Lv1.cores = 2
    d3Lv1.isRested = true
    assert(!hasUsableHandAbility(stateNg, "p1", 0, "CB05-005-e1"), "疲労済みD-3では代替不可")
}

{
    // 5c: 対話モードで成長期スピリット＋Lv2 D-3 の両方がいるとき、選択肢が出て D-3 疲労を選べる
    const state = createGame()
    state.interactiveTargets = true
    runTurnStart(state, "p1")
    const d3 = createInstance(D3, 2) // Lv2
    const hawk = createInstance(HAWKMON, 1) // 成長期
    state.players.p1.field.nexuses.push(d3)
    state.players.p1.field.spirits.push(hawk)
    state.players.p1.hand = [HORUSMON]
    state.players.p1.reserve = 2
    enterBattleFlash(state, "p1", hawk.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")

    assert(handleAction(state, "p1", { type: "useHandAbility", handIndex: 0, effectId: "CB05-005-e1" }) === null, "ホルスモン発動")
    assert(state.pendingChoice?.kind === "option" && (state.pendingChoice.options?.length ?? 0) >= 2, "D-3疲労と手札戻しの2択が出る")
    const subOpt = state.pendingChoice!.options!.find((o) => o.includes("D-3"))!
    assert(!!subOpt, "D-3を疲労させる選択肢がある")
    assert(handleAction(state, "p1", { type: "resolveChoice", option: subOpt }) === null, "D-3疲労を選択")
    resolveAllChoices(state)

    assert(d3.isRested, "D-3が疲労している")
    assert(state.players.p1.field.spirits.some((s) => s.instanceId === hawk.instanceId), "成長期スピリットは手札に戻らず場に残る")
    assert(state.players.p1.field.spirits.some((s) => s.cardId === HORUSMON), "ホルスモンが召喚されている")
}

// =========================================================================
// シーン6：BSC33-CP02 プロデューサーリリ（黄シンボル扱い・【神技：2】・【神域】Q23684–Q23685）
// =========================================================================
{
    // 6a: 黄シンボル扱い（colorAs）＆【神技：2】（1ドロー＋詩姫回復・ターン1回制限）
    const state = createGame()
    runTurnStart(state, "p1")
    const lily = createInstance(LILY, 4) // Lv2 コア4
    const diva = createInstance(UTAHIME_LOW, 1)
    diva.isRested = true
    const atk = createInstance(VANILLA, 1)
    state.players.p1.field.grandwalkers.push(lily)
    state.players.p1.field.spirits.push(diva, atk)
    refreshLevelAsOverrides(state)

    // 黄軽減として機能する（UTAHIME_LOW はコスト3・黄軽減2 → リリ1＋diva1でコスト1）
    assert(effectiveCost(state, "p1", getCard(UTAHIME_LOW)) === 1, "プロデューサーリリが黄シンボル軽減として働く")

    enterBattleFlash(state, "p1", atk.instanceId)
    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス")
    const handBefore = state.players.p1.hand.length
    const err = handleAction(state, "p1", { type: "activateAbility", instanceId: lily.instanceId, effectId: "BSC33-CP02-e2" })
    assert(err === null, `【神技：2】発動が通ること: ${err}`)
    assert(lily.cores === 2, "コアが2個ボイドへ置かれた")
    assert(state.players.p1.hand.length === handBefore + 1, "1枚ドローした")
    assert(!diva.isRested, "疲労中の詩姫スピリットが回復した")

    assert(handleAction(state, "p2", { type: "pass" }) === null, "p2パス2")
    const err2 = handleAction(state, "p1", { type: "activateAbility", instanceId: lily.instanceId, effectId: "BSC33-CP02-e2" })
    assert(err2 !== null, "【神技：2】はターンに1回のため2回目は拒否される")
}

{
    // 6b: 【神域】Q23685（相手 BS44-005 の noFreeSummonByEffect を抑止して詩姫【オンステージ】無償召喚）
    const state = createGame()
    runTurnStart(state, "p1")
    const lily = createInstance(LILY, 1) // Lv2（コア1）
    const onstage = createInstance(UTAHIME_ONSTAGE, 1)
    state.players.p1.field.grandwalkers.push(lily)
    state.players.p1.field.spirits.push(onstage)
    state.players.p1.hand = [UTAHIME_COSTUME]
    state.players.p1.reserve = 2
    state.players.p2.field.spirits.push(createInstance(NO_FREE_SP, 1))
    toAttackPhase(state)

    const err = handleAction(state, "p1", { type: "activateAbility", instanceId: onstage.instanceId, effectId: "BSC33-010-e1" })
    assert(err === null, `Q23685: プロデューサーリリLv2ありなら相手のnoFreeSummonByEffectを抑止してオンステージ召喚できる: ${err}`)
    assert(state.players.p1.field.spirits.some((s) => s.cardId === UTAHIME_COSTUME), "衣装の詩姫が無償召喚されている")

    // Q23684: 相手場に BS46-020（青の効果での召喚に+3コスト）がいて、青扱いの詩姫スピリットがオンステージ無償召喚しても+3コストなし
    const stateQ84 = createGame()
    runTurnStart(stateQ84, "p1")
    const lily84 = createInstance(LILY, 1) // Lv2
    const onstage84 = createInstance(UTAHIME_ONSTAGE, 1)
    stateQ84.players.p1.field.grandwalkers.push(lily84)
    stateQ84.players.p1.field.spirits.push(onstage84)
    stateQ84.timedEffects.push({
        target: { kind: "instance", instanceId: onstage84.instanceId },
        ownerPid: "p1",
        until: "turn",
        content: [{ type: "color", color: "blue" }],
    })
    refreshLevelAsOverrides(stateQ84)
    stateQ84.players.p1.hand = [UTAHIME_COSTUME]
    stateQ84.players.p1.reserve = 0
    stateQ84.players.p2.field.spirits.push(createInstance(SURCHARGE_SP, 1))
    toAttackPhase(stateQ84)

    const err84 = handleAction(stateQ84, "p1", { type: "activateAbility", instanceId: onstage84.instanceId, effectId: "BSC33-010-e1" })
    assert(err84 === null, `Q23684: リリLv2ありならBS46-020の+3コストが抑止される: ${err84}`)
    assert(stateQ84.players.p1.field.spirits.some((s) => s.cardId === UTAHIME_COSTUME), "余分コスト0で召喚されている")

    // リリ Lv1（コア0）では【神域】が働かず BS44-005 に止められる（事前チェックで発動拒否）
    const stateLv1 = createGame()
    runTurnStart(stateLv1, "p1")
    const lilyLv1 = createInstance(LILY, 0) // Lv1
    const onstageLv1 = createInstance(UTAHIME_ONSTAGE, 1)
    stateLv1.players.p1.field.grandwalkers.push(lilyLv1)
    stateLv1.players.p1.field.spirits.push(onstageLv1)
    stateLv1.players.p1.hand = [UTAHIME_COSTUME]
    stateLv1.players.p1.reserve = 2
    stateLv1.players.p2.field.spirits.push(createInstance(NO_FREE_SP, 1))
    toAttackPhase(stateLv1)

    const errLv1 = handleAction(stateLv1, "p1", { type: "activateAbility", instanceId: onstageLv1.instanceId, effectId: "BSC33-010-e1" })
    assert(errLv1 !== null, "リリLv1では神域が働かずオンステージ無償召喚が拒否される")
    assert(!stateLv1.players.p1.field.spirits.some((s) => s.cardId === UTAHIME_COSTUME), "リリLv1では無償召喚できない")
}

console.log("✅ smoke パート2082 すべて通過")
